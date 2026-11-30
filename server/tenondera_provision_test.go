package server

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestTenonderaProvisionValidatedAsExactPassiveMandate(t *testing.T) {
	valid := tenonderaProvisionRequest{
		RequestID: strings.Repeat("a",32), Domain:"procesa.com.py",
		Administrator:strings.Repeat("b",32), Researcher:strings.Repeat("c",32),
		IntervalMinutes:60, ExpiresDays:7, AllowPassive:true,
	}
	if !tenonderaValidProvision(valid) { t.Fatal("valid administrator mandate rejected") }
	for _, tc := range []struct{name string; mutate func(*tenonderaProvisionRequest)}{
		{"non_dns",func(x *tenonderaProvisionRequest){x.Domain="127.0.0.1"}},
		{"internal",func(x *tenonderaProvisionRequest){x.Domain="server.internal"}},
		{"unscoped_wildcard",func(x *tenonderaProvisionRequest){x.Domain="*.procesa.com.py"}},
		{"mixed_case",func(x *tenonderaProvisionRequest){x.Domain="PROCESA.com.py"}},
		{"fast_schedule",func(x *tenonderaProvisionRequest){x.IntervalMinutes=1}},
		{"oversized_lease",func(x *tenonderaProvisionRequest){x.ExpiresDays=30}},
		{"fake_admin",func(x *tenonderaProvisionRequest){x.Administrator="admin"}},
		{"fake_request",func(x *tenonderaProvisionRequest){x.RequestID="123456"}},
	} {
		t.Run(tc.name,func(t *testing.T){
			copy:=valid
			tc.mutate(&copy)
			if tenonderaValidProvision(copy){t.Fatal("unsafe mandate accepted")}
		})
	}
}

func TestTenonderaProvisionRequiresSignedRequestBeforeAnyStorageAccess(t *testing.T) {
	t.Setenv("TENONDERA_BRIDGE_SECRET",strings.Repeat("x",48))
	body,_:=json.Marshal(tenonderaProvisionRequest{
		RequestID: strings.Repeat("a",32), Domain:"procesa.com.py",
		Administrator:strings.Repeat("b",32), Researcher:strings.Repeat("c",32),
		IntervalMinutes:60, ExpiresDays:7, AllowPassive:true,
	})
	// A forged JSON body is not enough to create an internal task.
	req:=httptest.NewRequest(http.MethodPost,"/api/integrations/tenondera/v1/provision",bytes.NewReader(body))
	rec:=httptest.NewRecorder()
	(&Server{}).tenonderaBridgeProvision(rec,req)
	if rec.Code!=401 {t.Fatalf("unsigned request status: %d",rec.Code)}
	// Correct HMAC on invalid payload is parsed but no side effects are reached.
	var data tenonderaProvisionRequest
	if err:=json.Unmarshal(body,&data);err!=nil{t.Fatal(err)}
	data.Domain="127.0.0.1"
	invalid,_:=json.Marshal(data)
	req=httptest.NewRequest(http.MethodPost,"/api/integrations/tenondera/v1/provision",bytes.NewReader(invalid))
	ts:=strconv.FormatInt(time.Now().Unix(),10)
	nonce:=strings.Repeat("d",32)
	content:="POST\n/api/integrations/tenondera/v1/provision\n"+ts+"\n"+nonce+"\n"+string(invalid)
	mac:=hmac.New(sha256.New,[]byte(os.Getenv("TENONDERA_BRIDGE_SECRET")))
	_,_ =mac.Write([]byte(content))
	req.Header.Set("X-Tenondera-Timestamp",ts)
	req.Header.Set("X-Tenondera-Nonce",nonce)
	req.Header.Set("X-Tenondera-Signature",hex.EncodeToString(mac.Sum(nil)))
	rec=httptest.NewRecorder()
	(&Server{}).tenonderaBridgeProvision(rec,req)
	if rec.Code!=422 {t.Fatalf("invalid target status: %d body=%s",rec.Code,rec.Body.String())}
}
