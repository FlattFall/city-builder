// Ponte tra il gioco (js/desktop.js) e il programma (main.js): solo queste funzioni, niente accesso libero al computer.
const { contextBridge, ipcRenderer } = require('electron');
const ask = (name, ...a) => ipcRenderer.sendSync(name, ...a);
contextBridge.exposeInMainWorld('supplyDesktop', {
  readSaves: () => ask('saves-read'),                      // [{ id, txts: [testo, copia di prima] }]
  writeSave: (id, txt) => ask('save-write', id, txt),
  deleteSave: id => ask('save-delete', id),
  getItem: k => ask('store-get', k),
  setItem: (k, v) => ask('store-set', k, String(v)),
  confirm: (msg, cancel) => ask('confirm', msg, cancel),
  isFullscreen: () => ask('full-is'),
  toggleFullscreen: () => ipcRenderer.send('full-toggle'),
  onFullscreen: fn => ipcRenderer.on('full-changed', () => fn()),
  sendReport: body => ipcRenderer.invoke('bug-report', body),
  quit: () => ipcRenderer.send('quit'),
});
