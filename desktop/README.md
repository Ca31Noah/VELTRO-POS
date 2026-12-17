# VELTRO POS Desktop (Electron)

Shell de escritorio para Windows que carga la misma interfaz web de VELTRO POS.

## Requisitos

- Backend y PostgreSQL en marcha (o el frontend de desarrollo con Vite).

## Ejecutar

```powershell
# Desde la raíz, con el frontend de desarrollo corriendo (npm run dev):
npm run dev -w @veltro/desktop

# O contra el backend que sirve la app compilada:
$env:VELTRO_APP_URL = 'http://localhost:3000'; npm run dev -w @veltro/desktop
```

Por defecto, sin empaquetar, carga `http://localhost:5173`. Una vez empaquetada,
carga `http://localhost:3000` (la app servida por el backend local).

## Seguridad

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Preload mínimo (`preload.js`) sin acceso a Node desde la interfaz.
- Navegación restringida al origen de la aplicación; enlaces externos se abren en el navegador.

## Instalador de Windows

```powershell
npm run desktop:dist   # desde la raíz del repositorio
```

Genera `desktop/release/VELTRO-POS-Setup-0.1.0.exe` (NSIS, x64, instalación por usuario):

- No requiere administrador y permite elegir la carpeta de instalación.
- Crea accesos directos en el escritorio y en el menú de inicio.
- El ejecutable **no está firmado digitalmente**: Windows SmartScreen puede pedir
  confirmación. La firma requiere un certificado de código.

La app empaquetada carga `http://localhost:3000`, por lo que está pensada para el
**equipo principal**, donde corren el backend y PostgreSQL. Los demás equipos de la
red local usan la PWA abriendo `http://IP-DEL-SERVIDOR:3000`. La variable
`VELTRO_APP_URL` permite apuntar a otro servidor al ejecutar desde consola.
