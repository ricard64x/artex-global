# Servicio web independiente de reportes

Construye un contenedor HTTP de sólo lectura que reutiliza el clasificador TypeScript validado en la interfaz de Ñandutest. El usuario selecciona el archivo localmente; el navegador no lo transmite. No contiene el motor de tareas ni acceso a PostgreSQL o al volumen de producción. No se ejecutan pruebas contra activos.

El workflow valida el contenedor y publica en el paquete GHCR existente artex-global-reports, con etiqueta web-sha-<commit>. El puerto interno es 8080 y el endpoint de disponibilidad es /healthz. No cambia fly.toml de la aplicación principal.

Este contenedor es apto como candidato para un servicio separado, no como sustituto de artex-global-py. Antes de exponerlo en Fly.io deben validarse la imagen publicada, el acceso al registro, los controles de acceso de la organización y el entorno de despliegue. La revisión no modifica ni corrige el recolector ni el piloto automático.
