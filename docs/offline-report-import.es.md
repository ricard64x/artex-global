# Importación offline de reportes de seguridad

Utilidad independiente de sólo lectura para resumir archivos SARIF 2.1.0 y JSON genérico con un arreglo `findings`. No inicia escáneres, no realiza conexiones de red, no alimenta el agente ni la cola de ejecución y no modifica la base de datos. Los resultados importados no se consideran verificados.

```sh
python3 scripts/offline_report_summary.py archivo.json
python3 -m unittest discover -s scripts -p test_offline_report_summary.py
```

Devuelve SHA-256, cantidad de registros, severidades y errores operativos. El mensaje ENOENT referido a config.json se clasifica como CONFIG_NOT_FOUND, no como vulnerabilidad. No reproduce evidencia, comandos ni instrucciones del reporte. Límite de 10 MiB y 10.000 registros. Las severidades SARIF se traducen a categorías orientativas, no a CVSS.

El esquema JSON genérico no implica compatibilidad nativa comprobada con Shannon: se requiere un archivo de muestra real para validar su formato. La integración no instala ni ejecuta Shannon. No modifica la lógica de tareas, el piloto automático ni los controles de autorización.
