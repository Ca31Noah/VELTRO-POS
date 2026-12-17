const { contextBridge } = require('electron');

// Puente mínimo y seguro: la interfaz web no accede a Node ni al sistema.
contextBridge.exposeInMainWorld('veltroDesktop', {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
});
