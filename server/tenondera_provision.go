package server

// Automatic *passive* review provisioning from an administrator-approved
// Tenonderã mandate. The HMAC service bridge is trusted ONLY to create a
// narrowly scoped, auditable, frequency-gated HTTPS HEAD review.
// Creation does not launch agents, exploitation, port scans or fuzzers.
import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/Autumn-27/artex/db"
)

var tenonderaProvisionMu sync.Mutex
var tenonderaProvisionRef = regexp.MustCompile("^[a-f0-9]{32}$")

type tenonderaProvisionRequest struct {
	RequestID       string `json:"request_id"`
	Domain          string `json:"domain"`
	Administrator   string `json:"administrator_ref"`
	Researcher      string `json:"researcher_ref"`
	IntervalMinutes int    `json:"interval_minutes"`
	ExpiresDays int `json:"expires_days"`
	AllowPassive bool `json:"allow_passive"`
}

func tenonderaValidProvision(in tenonderaProvisionRequest) bool {
	return tenonderaProvisionRef.MatchString(in.RequestID) &&
		pilotValidHost(in.Domain) && in.Domain == strings.ToLower(strings.TrimSpace(in.Domain)) &&
		in.IntervalMinutes >= pilotMinInterval && in.IntervalMinutes <= pilotMaxInterval &&
		in.ExpiresDays >= 1 && in.ExpiresDays <= pilotMaxDays &&
		tenonderaProvisionRef.MatchString(in.Administrator) &&
		tenonderaProvisionRef.MatchString(in.Researcher)
}

func (s *Server) tenonderaBridgeProvision(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if len(os.Getenv("TENONDERA_BRIDGE_SECRET")) < 32 {
		writeErr(w, 503, "Integración con Tenonderã no configurada")
		return
	}
	if r.ContentLength > 2048 {
		writeErr(w, 413, "Solicitud excesiva")
		return
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 2049))
	if err != nil || len(raw) > 2048 {
		writeErr(w, 413, "Solicitud excesiva")
		return
	}
	if !tenonderaBridgeAuth(r, raw) {
		writeErr(w, 401, "Firma del servicio no válida")
		return
	}
	var in tenonderaProvisionRequest
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&in) != nil || !tenonderaValidProvision(in) {
		writeErr(w, 422, "Revisión pasiva inválida: dominio, referencias o frecuencia fuera de alcance")
		return
	}
	if s.m == nil || s.m.pg == nil {
		writeErr(w, 503, "Almacenamiento no disponible")
		return
	}
	if err := s.ensurePilotSchema(); err != nil {
		writeErr(w, 503, "Registro de auditoría no disponible")
		return
	}
	tenonderaProvisionMu.Lock()
	defer tenonderaProvisionMu.Unlock()

	_, err = s.m.pg.Exec(`CREATE TABLE IF NOT EXISTS ndt_tenondera_provisions (
 request_id CHAR(32) PRIMARY KEY,
 task_id BIGINT NOT NULL UNIQUE,
 domain TEXT NOT NULL,
 administrator_ref CHAR(32) NOT NULL,
 researcher_ref CHAR(32) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`)
	if err != nil {
		writeErr(w, 503, "No se pudo inicializar la auditoría")
		return
	}
	var existing int64
	var domain string
	err = s.m.pg.QueryRow(`SELECT task_id,domain FROM ndt_tenondera_provisions WHERE request_id=$1`, in.RequestID).Scan(&existing, &domain)
	if err == nil {
		if domain != in.Domain {
			writeErr(w, 409, "El identificador ya fue utilizado para otro dominio")
			return
		}
		writeJSON(w, 200, map[string]any{"task_id": existing, "approved_domain": domain, "mode": "passive_https",
			"automatically_provisioned": true, "idempotent": true, "real_target_tested": false})
		return
	}
	// A missing idempotency row is normal; any other SQL error is not.
	if err != nil && !strings.Contains(strings.ToLower(err.Error()), "no rows") {
		writeErr(w, 503, "Auditoría de autorizaciones no disponible")
		return
	}

	coverage := false
	description := "Tenonderã: revisión HTTPS pasiva de " + in.Domain
	goal := "Únicamente HEAD HTTPS para " + in.Domain +
		". No ejecutar agentes, escáneres, explotación, fuzzing, fuerza bruta ni saturación."
	task, err := s.m.CreateTaskWithOptions(description, goal, db.TaskCreateOptions{
		Name: "Tenonderã · " + in.Domain,
		CoverageEnabled: &coverage,
	})
	if err != nil {
		writeErr(w, 503, "No se pudo registrar la tarea interna")
		return
	}
	taskID, err := strconv.ParseInt(task.ID, 10, 64)
	if err != nil || taskID < 1 {
		writeErr(w, 503, "Identificador de tarea interna inválido")
		return
	}
	// Explicit scope is an exact FQDN; it never expands to sibling hosts.
	if _, err := s.m.pg.Assets().AddAgentScope(taskID, "subdomain", in.Domain, "Mandato Tenonderã", "manual"); err != nil {
		writeErr(w, 503, "No se pudo registrar el dominio aprobado")
		return
	}
	// Technical permission is never inferred from a mere researcher grant.
	// When allow_passive=false this task is solely for threat modeling.
	expiry := time.Now().UTC().Add(time.Duration(in.ExpiresDays) * 24 * time.Hour)
	if in.AllowPassive {
		if err := s.m.pg.SetPentestAuthorization(taskID, true, "TENONDERA", "signed-service", false); err != nil {
			writeErr(w, 503, "No se pudo registrar la autorización")
			return
		}
		if err := s.pilotAllowedDomain(taskID, in.Domain); err != nil {
			writeErr(w, 409, "El dominio autorizado está bloqueado por reglas de alcance")
			return
		}
		// Seven-day cap belongs to the passive pilot; a longer Tenonderã
		// researcher mandate does not silently extend this technical lease.
		_, err = s.m.pg.Exec(`INSERT INTO ndt_pilot_authorizations
 (task_id,domain,mode,ticket,enabled,interval_minutes,approved_at,expires_at,next_check)
 VALUES ($1,$2,'passive_https',$3,TRUE,$4,NOW(),$5,NOW())`,
			taskID, in.Domain, fmt.Sprintf("TENONDERA:%s", in.RequestID), in.IntervalMinutes, expiry)
		if err != nil {
			writeErr(w, 503, "No se pudo registrar la revisión pasiva")
			return
		}
	}
	_, err = s.m.pg.Exec(`INSERT INTO ndt_tenondera_provisions
 (request_id,task_id,domain,administrator_ref,researcher_ref) VALUES ($1,$2,$3,$4,$5)`,
		in.RequestID, taskID, in.Domain, in.Administrator, in.Researcher)
	if err != nil {
		writeErr(w, 503, "No se pudo finalizar la bitácora")
		return
	}
	// The existing Nandutest scheduler handles low-impact checks; no agent
	// runtime is launched here. Evidence stays linked to taskID in PostgreSQL.
	writeJSON(w, 201, map[string]any{"task_id": taskID, "approved_domain": in.Domain, "mode": "passive_https",
		"authorization_status": map[bool]string{true:"vigente",false:"solo_modelado"}[in.AllowPassive],
		"approved":in.AllowPassive, "automatically_provisioned": true,
		"expires_at": expiry, "interval_minutes": in.IntervalMinutes, "real_target_tested": false})
}
