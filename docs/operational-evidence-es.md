# Integridad de evidencias y operación segura

Una tarea finalizada no equivale a una evaluación exitosa. No presentar ausencia de resultados como ausencia de vulnerabilidades.

| Condición | Estado requerido |
|---|---|
| Dependencia ausente | No ejecutado |
| Error del recolector | Fallido |
| Cobertura incompleta | Parcial |
| Sin evidencia verificable | No concluyente |
| Comprobaciones verificadas | Completado con cobertura documentada |

Registrar identificador, alcance autorizado, hora de inicio y fin, estado, errores sanitizados y referencia de evidencia. No registrar credenciales ni secretos. Mantener las pruebas de aceptación en un laboratorio aislado propio sin acceso a objetivos externos.

## Despliegue

La configuración Fly actual selecciona una imagen precompilada; el Dockerfile local no determina esa imagen. Conservar el volumen data en /app/data y la región gru. No cambiar recursos, imagen ni reiniciar producción sin validar primero la configuración y el plan de reversión.

## Criterios de aceptación

- Un fallo de dependencia nunca produce un informe exitoso.
- Una ejecución sin evidencia se identifica como no concluyente.
- El informe distingue cobertura y hallazgos confirmados.
- Los registros no contienen secretos.
- Las pruebas de aceptación no contactan objetivos externos.

Estos criterios son requisitos de implementación y no implican que el backend ya los aplique.
