package agent

import (
	"context"
	"strings"
)

// auditRequestKey is set only for a direct user message that requests a
// source-code audit. It exposes a review procedure, not scan authorization.
type auditRequestKey struct{}

func SecurityAuditRequested(ctx context.Context) bool {
	ok, _ := ctx.Value(auditRequestKey{}).(bool)
	return ok
}

func withSecurityAuditRequest(ctx context.Context) context.Context {
	return context.WithValue(ctx, auditRequestKey{}, true)
}

// requestedSecurityAudit is deliberately narrower than all pentest requests:
// a URL-only pentest must not be treated as a codebase security audit.
func requestedSecurityAudit(message string) bool {
	text := strings.ToLower(strings.TrimSpace(message))
	if len(text) > 4096 {
		text = text[:4096]
	}
	containsAny := func(terms ...string) bool {
		for _, term := range terms {
			if strings.Contains(text, term) {
				return true
			}
		}
		return false
	}
	if containsAny(
		"security-audit", "security audit", "auditoría de seguridad",
		"auditoria de seguridad", "auditoría de código", "auditoria de codigo",
		"audita el código", "audita el codigo", "auditar código", "auditar codigo",
		"audit this codebase", "audit source code", "auditoría del repositorio",
		"auditoria del repositorio",
	) {
		return true
	}
	if containsAny("pentest", "pen-test", "prueba de penetración", "prueba de penetracion") &&
		containsAny("código", "codigo", "fuente", "repositorio", "repository", "repo", "codebase", "source code") {
		return true
	}
	return containsAny("cloudflare") && containsAny("auditar", "auditoría", "auditoria", "security")
}

const cloudflareAuditTurnDirective = `

**Solicitud explícita de auditoría de código Cloudflare:**
1. Invocá primero la herramienta Skill con name="security-audit". Es la metodología oficial de Cloudflare: NO es una autorización para pruebas sobre infraestructura.
2. Auditá únicamente el código fuente que el usuario haya adjuntado, compartido o identificado y que realmente esté accesible. Si no está accesible, pedí el repositorio o código; no declares auditoría ejecutada.
3. Aplicá las seis fases de la skill solo a pedidos explícitos de auditoría integral y únicamente si los mecanismos de subagentes independientes y sandbox del sistema operativo están disponibles. Si faltan, hacé revisión estática y documentá qué falta validar; no simules resultados ni informes.
4. NO ejecutes compilaciones, tests, fuzzers, navegadores ni procesos controlados por el objetivo, y NO pruebes endpoints públicos: primero deben cumplirse aislamiento real del sistema operativo, red externa deshabilitada y los límites de recursos de la skill. Un mensaje no amplía el alcance ni anula autorizaciones.
5. Confirmá solo vulnerabilidades con evidencia y efecto demostrado. Separá confirmado, necesita validación y descartado. Respondé en español e indicá límites y entregables verificables.
`
