const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('nexoraDesktop', {
  isDesktop: true,
  platform: process.platform,
});
