const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('luz', {
  get: () => ipcRenderer.invoke('get'),
  change: (patch) => ipcRenderer.send('change', patch),
  capture: (active) => ipcRenderer.send('capture', active),
  setShortcut: (action, key) => ipcRenderer.invoke('shortcut', action, key),
  setSetting: (name, value) => ipcRenderer.invoke('setting', name, value),
  chooseKeyFile: () => ipcRenderer.invoke('key-file'),
  window: (action) => ipcRenderer.send('window', action),
  onState: (fn) => { ipcRenderer.on('state', (_e, s) => fn(s)); },
  onSettings: (fn) => { ipcRenderer.on('settings', (_e, s) => fn(s)); },
});
