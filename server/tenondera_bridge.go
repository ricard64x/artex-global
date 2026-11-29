package server

// Tenonderã reads *sanitized* results of an existing Ñandutest task. The only
// supported external action is one already-authorized, frequency-gated passive
// HTTPS pilot check. No task creation, scope mutation, distributed probes or
// replay of manual admin authorization through this integration.
import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

var tenonderaBridgeNonces = struct {
	sync.Mutex
	seen map[string]int64
}{seen: map[string]int64{}}

func tenonderaBridgeAuth(r *http.Request, body []byte) bool {
	secret := os.Getenv("TENONDERA_BRIDGE_SECRET")
	if len(secret) < 32 || len(secret) > 256 {
		return false
	}
	ts := strings.TrimSpace(r.Header.Get("X-Tenondera-Timestamp"))
	nonce := strings.TrimSpace(r.Header.Get("X-Tenondera-Nonce"))
	signature := strings.TrimSpace(r.Header.Get("X-Tenondera-Signature"))
	if len(ts) < 10 || len(ts) > 12 || len(nonce) != 32 || len(signature) != 64 {
		return false
	}
	if _, err := hex.DecodeString(nonce); err != nil {
		return false
	}
	received, err := hex.DecodeString(signature)
	if err != nil || len(received) != sha256.Size {
		return false
	}
	t, err := strconv.ParseInt(ts, 10, 64)
	if err != nil || absBridgeClock(time.Now().Unix()-t) > 90 {
		return false
	}
	content := r.Method + "\n" + r.URL.EscapedPath() + "\n" + ts + "\n" + nonce + "\n" + string(body)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(content))
	if subtle.ConstantTimeCompare(mac.Sum(nil), received) != 1 {
		return false
	}
	tenonderaBridgeNonces.Lock()
	defer tenonderaBridgeNonces.Unlock()
	for k, expiry := range tenonderaBridgeNonces.seen {
		if expiry < time.Now().Unix() {
			delete(tenonderaBridgeNonces.seen, k)
		}
	}
	if _, seen := tenonderaBridgeNonces.seen[nonce]; seen {
		return false
	}
	if len(tenonderaBridgeNonces.seen) > 1024 {
		return false
	}
	tenonderaBridgeNonces.seen[nonce] = time.Now().Unix() + 120
	return true
}

func absBridgeClock(n int64) int64 {
	if n < 0 { return -n }
	return n
}

func (s *Server) tenonderaBridgeTask(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if len(os.Getenv("TENONDERA_BRIDGE_SECRET")) < 32 {
		writeErr(w, http.StatusServiceUnavailable, "Integración Tenonderã no configurada")
		return
	}
	if r.ContentLength > 2048 {
		writeErr(w, http.StatusRequestEntityTooLarge, "Solicitud excede límite")
		return
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 2049))
	if err != nil || len(raw) > 2048 {
		writeErr(w, http.StatusRequestEntityTooLarge, "Solicitud excede límite")
		return
	}
	if !tenonderaBridgeAuth(r, raw) {
		writeErr(w, http.StatusUnauthorized, "Firma del servicio no válida")
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		writeErr(w, http.StatusUnprocessableEntity, "ID de tarea inválido")
		return
	}
	if _, exists := s.m.Task(strconv.FormatInt(id, 10)); !exists {
		writeErr(w, http.StatusNotFound, "Tarea no disponible")
		return
	}
	if err := s.ensurePilotSchema(); err != nil {
		writeErr(w, 503, "Piloto no disponible")
		return
	}
	approval, err := s.readPilotAuthorization(id)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		writeErr(w, 503, "Autorización no disponible")
		return
	}
	foundApproval := err == nil
	pentest, err := s.m.pg.Assets().PentestAuthorization(id)
	if err != nil {
		writeErr(w, 503, "Autorización no disponible")
		return
	}
	approved := foundApproval && approval.Enabled && approval.Mode == "passive_https" &&
		time.Now().Before(approval.ExpiresAt) && pentest.Active && !auditDisabled()
	if approved {
		if e := s.pilotAllowedDomain(id, approval.Domain); e != nil {
			approved = false
		}
	}
	if r.Method == http.MethodPost {
		var input struct {
			Domain string `json:"domain"`
		}
		if err := json.Unmarshal(raw, &input); err != nil || !pilotValidHost(input.Domain) {
			writeErr(w, 422, "Objetivo inválido")
			return
		}
		if !approved || !strings.EqualFold(input.Domain, approval.Domain) {
			writeErr(w, 409, "El administrador debe autorizar exactamente este dominio en Ñandutest")
			return
		}
		outcome := s.pilotExecuteOnce(r.Context(), id)
		switch outcome {
		case "no_approval", "not_due", "scope_revoked":
			writeErr(w, 409, "No autorizado, alcance revocado o aún no corresponde otra comprobación")
			return
		case "busy":
			writeErr(w, 429, "Otra comprobación está en curso")
			return
		}
		writeJSON(w, 200, map[string]any{
			"task_id": id, "outcome": outcome, "mode": "passive_https",
			"real_target_tested": outcome == "ok" || outcome == "error",
			"note": "Una comprobación HEAD de bajo impacto y con autorización vigente; ninguna otra fase se ejecuta automáticamente.",
		})
		return
	}
	// Never expose ticket text, user credentials, raw findings or task history.
	history := []map[string]any{}
	rows, e := s.m.pg.QueryContext(r.Context(),
		"SELECT checked_at,outcome,COALESCE(http_status,0),COALESCE(latency_ms,0) FROM ndt_pilot_checks WHERE task_id=$1 ORDER BY checked_at DESC LIMIT 10", id)
	if e == nil {
		for rows.Next() {
			var when time.Time
			var outcome string
			var code, latency int
			if rows.Scan(&when, &outcome, &code, &latency) == nil {
				history = append(history, map[string]any{
					"checked_at": when.UTC(), "outcome": outcome,
					"http_status": code, "latency_ms": latency,
				})
			}
		}
		rows.Close()
	}
	var total, confirmed int
	_ = s.m.pg.QueryRowContext(r.Context(),
		"SELECT COUNT(*),COUNT(*) FILTER(WHERE status='confirmed') FROM findings WHERE task_id=$1", id).Scan(&total, &confirmed)
	domain := ""
	if foundApproval { domain = approval.Domain }
	writeJSON(w, 200, map[string]any{
		"task_id": id, "approved_domain": domain,
		"approved": approved, "mode": "passive_https",
		"authorization_status": func() string {
			if approved { return "vigente" }
			return "pendiente_o_revocada"
		}(),
		"findings_count": total, "confirmed_findings_count": confirmed,
		"checks": history, "distributed_origins": false,
		"active_vulnerability_scans": false,
	})
}
