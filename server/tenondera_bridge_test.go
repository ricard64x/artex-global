package server

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"
)

func signedTenonderaRequest(method, path, body, nonce string) *http.Request {
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	m := hmac.New(sha256.New, []byte(os.Getenv("TENONDERA_BRIDGE_SECRET")))
	m.Write([]byte(method + "\n" + path + "\n" + ts + "\n" + nonce + "\n" + body))
	req.Header.Set("X-Tenondera-Timestamp", ts)
	req.Header.Set("X-Tenondera-Nonce", nonce)
	req.Header.Set("X-Tenondera-Signature", hex.EncodeToString(m.Sum(nil)))
	return req
}

func TestTenonderaBridgeRequiresValidSignatureAndRejectsReplay(t *testing.T) {
	t.Setenv("TENONDERA_BRIDGE_SECRET", strings.Repeat("c", 48))
	nonce := "0123456789abcdef0123456789abcdef"
	req := signedTenonderaRequest("GET", "/api/integrations/tenondera/v1/pilot/5", "", nonce)
	if !tenonderaBridgeAuth(req, nil) {
		t.Fatal("expected valid signed request")
	}
	if tenonderaBridgeAuth(req, nil) {
		t.Fatal("replayed nonce accepted")
	}
	tampered := signedTenonderaRequest("POST", "/api/integrations/tenondera/v1/pilot/5/check", "{\"domain\":\"example.com\"}", "fedcba9876543210fedcba9876543210")
	if tenonderaBridgeAuth(tampered, []byte("{\"domain\":\"attacker.com\"}")) {
		t.Fatal("tampered body was accepted")
	}
	missing := httptest.NewRequest("GET", "/api/integrations/tenondera/v1/pilot/5", nil)
	if tenonderaBridgeAuth(missing, nil) {
		t.Fatal("unsigned request was accepted")
	}
}

func TestTenonderaBridgeDisabledWithoutSecret(t *testing.T) {
	t.Setenv("TENONDERA_BRIDGE_SECRET", "")
	req := signedTenonderaRequest(http.MethodGet, "/api/integrations/tenondera/v1/pilot/5", "", "abcdefabcdefabcdefabcdefabcdefab")
	if tenonderaBridgeAuth(req, nil) { t.Fatal("disabled integration accepted request") }
}
