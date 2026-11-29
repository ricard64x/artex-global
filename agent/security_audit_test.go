package agent

import (
	"context"
	"testing"
)

func TestRequestedCloudflareSecurityAudit(t *testing.T) {
	cases := []struct {
		message string
		want    bool
	}{
		{"Ejecutar security-audit en mi repositorio", true},
		{"Quiero una auditoría de seguridad de este código", true},
		{"security audit this codebase", true},
		{"Hacé un pentest del repositorio", true},
		{"Cloudflare auditoría de código", true},
		{"¿Cuál es el estado del pentest de https://example.org?", false},
		{"¿Qué opinás del clima?", false},
		{"Verificar disponibilidad del servidor", false},
	}
	for _, tc := range cases {
		if got := requestedSecurityAudit(tc.message); got != tc.want {
			t.Errorf("%q: got %v, want %v", tc.message, got, tc.want)
		}
	}
}

func TestRequestedCloudflareSecurityAuditIsTurnScoped(t *testing.T) {
	base := context.Background()
	if SecurityAuditRequested(base) {
		t.Fatal("audit skill was enabled without a request")
	}
	selected := withSecurityAuditRequest(base)
	if !SecurityAuditRequested(selected) || SecurityAuditRequested(base) {
		t.Fatal("audit availability must remain scoped to the selected context")
	}
}
