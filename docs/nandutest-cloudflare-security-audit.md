# Auditoría de código Cloudflare en Ñandutest

**Fuente oficial:** https://github.com/cloudflare/security-audit-skill

**Commit de origen fijado:** `c1c8a8c1471069fb0e188eeaff69b8e8db6564a8` (MIT; © Cloudflare 2025–2026).

## Invocar desde el chat

Escribir en el chat general o en el chat de una revisión, por ejemplo:

- `Ejecutá security-audit sobre el código de este repositorio.`
- `Hacé una auditoría de seguridad del código fuente adjunto.`
- `Hacé un pentest de este repositorio usando la metodología de Cloudflare.`

El enrutador reconoce solicitudes explícitas de auditoría de código y habilita **solamente durante ese turno** la skill `security-audit` para el agente, sin modificar permisos persistentes en PostgreSQL. El mensaje del sistema instruye cargar `Skill(name="security-audit")` antes de continuar.

En su alcance, el procedimiento cubre reconocimiento, unidades de cobertura, búsqueda y validación independiente de candidatos y reportes. Incluye los validadores locales para `coverage-ledger.json` y `findings.json`. La herramienta **no es un escáner activo de hosts externos**.

## Precondiciones y límites verificables

- El usuario debe proporcionar o identificar un repositorio/código **realmente accesible** desde la sesión de Ñandutest.
- La ejecución de código bajo revisión, fuzzing, pruebas, navegadores o builds requiere el sandbox OS de Cloudflare: sin red externa, entorno depurado, objetivo read-only, scratch aislado y límites CPU/RAM/tiempo. Si falta cualquiera, **no se ejecuta** código objetivo; se realiza lectura estática y se declaran candidatos como `needs_validation`.
- La versión Ñandutest no proporciona automáticamente subagentes aislados ni un nuevo sandbox. Sin ambos, una auditoría completa de seis fases **no debe presentarse como concluida**.
- Una auditoría por chat no amplía reglas allowlist, alcance de red ni autorización administrativa permanente de pentest. Un pedido solo de URL no dispara este skill.
- Un hallazgo requiere comprobación y efecto observable; configuración mejorable no implica vulnerabilidad confirmada.
- Los reportes `REPORT.md`, `FINDINGS-DETAIL.md` y `NEEDS-VALIDATION.md` se generan solo cuando una ejecución realmente lo sustenta, no al instalar la herramienta.

## Despliegue y tests

`Dockerfile.nandutest` incorpora `skills/security-audit/` en `/app/skills/security-audit`, solo lectura.

El pipeline `nandutest-prod-release.yml` se dispara ante cambios de skills y del enrutador; ejecuta Go y frontend, validadores de Cloudflare y controles de autenticación. La comprobación de instalación confirma presencia del skill; **no equivale** a ejecutar un pentest contra el entorno productivo.
