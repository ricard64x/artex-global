# Imagen versionada de reportes offline

La imagen de la plataforma ARTEX/Ñandutest sigue configurada por separado en fly.toml. Este paquete sólo contiene la utilidad de clasificación de reportes y no incluye el agente, recolectores, piloto automático ni una interfaz web.

GitHub Actions ejecuta las pruebas unitarias y una prueba de contenedor sin red, con filesystem de sólo lectura. Los pushes a main que cambian los archivos relevantes publican una imagen en GHCR con etiqueta sha-<commit>. La ejecución manual en main también publica la imagen. No se cambian los secretos ni la configuración de Fly.io.

Para comprobar el paquete ya publicado, sustituir SHA por el commit y usar un reporte JSON local:

```sh
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  -v "$PWD/report.json:/report.json:ro" \
  ghcr.io/ricard64x/artex-global-reports:sha-SHA /report.json
```

El paquete es una herramienta por lotes, no un reemplazo del servicio HTTP de producción. No debe configurarse como imagen de artex-global-py. La incorporación a la interfaz o a un servicio de informes dedicado requiere integración y pruebas adicionales. No corrige la causa raíz de ENOENT en el recolector.
