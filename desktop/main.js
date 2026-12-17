const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');

const DEV_URL = 'http://localhost:5173';
const PROD_URL = 'http://localhost:3000';

// En desarrollo Electron carga Vite; empaquetado carga la app servida por el backend local.
const appUrl = process.env.VELTRO_APP_URL || (app.isPackaged ? PROD_URL : DEV_URL);
const allowedOrigin = new URL(appUrl).origin;

function createWindow() {
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#070c16',
    show: false,
    autoHideMenuBar: true,
    title: 'VELTRO POS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  let fallbackShown = false;

  window.once('ready-to-show', () => window.show());

  window.webContents.on('did-fail-load', (_event, errorCode, description) => {
    if (fallbackShown || errorCode === -3) return; // -3: navegación cancelada
    fallbackShown = true;
    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>VELTRO POS</title>
      <style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070c16;color:#e2e8f0;font-family:Segoe UI,system-ui,sans-serif}
      .box{max-width:520px;padding:40px}h1{font-size:22px;margin:0 0 12px}p{color:#94a3b8;line-height:1.6;font-size:14px}
      code{display:block;margin-top:16px;padding:12px;border-radius:8px;background:#0f172a;color:#60a5fa;font-size:13px}</style></head>
      <body><div class="box"><h1>No se pudo conectar con VELTRO POS</h1>
      <p>Inicia el servidor local (backend y PostgreSQL) o el frontend de desarrollo e inténtalo de nuevo.</p>
      <p>${description}</p><code>${appUrl}</code></div></body></html>`;
    window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    try {
      if (new URL(url).origin !== allowedOrigin) event.preventDefault();
    } catch {
      event.preventDefault();
    }
  });

  void window.loadURL(appUrl);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
