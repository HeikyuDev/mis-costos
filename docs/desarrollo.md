# Guía para desarrolladores

Expo, React Native, TypeScript y SQLite. Requiere Node.js 24; para compilar, también JDK 21 y el SDK de Android.

```bash
npm install
npm run android     # compila y abre en un teléfono o emulador
npm run web         # vista previa en el navegador
npm test            # también: npm run typecheck, npm run lint
```

Las pruebas de navegador recorren todas las pantallas. La primera vez, instale el navegador con `npx playwright install chromium`:

```bash
npm run build:web && npm run test:e2e
```

Las decisiones de diseño y la arquitectura están en [design.md](design.md).

Para publicar, actualice `version` en `app.json` (de ahí sale el `versionCode`) y suba una etiqueta como `v1.0.0`. Para ensayar sin publicar, ejecute a mano el flujo **Release** en GitHub Actions. Necesita los secretos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`. Compila el APK, lo firma en un paso aparte, lo prueba en un emulador y recién entonces crea la versión. Si cambian las dependencias, ejecute `npx expo export -p android --source-maps` y `npm run licenses`.

## Comprobar la firma

Todas las versiones usan el mismo certificado. Con `apksigner verify --print-certs mis-costos-v1.0.0.apk` debe aparecer esta huella SHA-256:

```text
02:6A:86:54:00:58:02:9E:11:6E:A6:4C:5A:F6:61:16:BD:97:40:31:46:3C:A0:B8:9B:20:8A:74:70:C9:78:04
```

Junto al APK se publica su SHA-256 para comprobar la descarga.

## Tipografía

[Figtree](https://github.com/erikdkennedy/figtree), bajo la SIL Open Font License 1.1.
