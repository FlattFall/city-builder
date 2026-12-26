// Supplyville come programma (Electron): finestra, schermo intero, salvataggi su file.
// La parte del gioco che lo usa è js/desktop.js (ponte: preload.js). Prova: tools/dev/desktop-test.js.
const { app, BrowserWindow, Menu, shell, ipcMain, dialog, net } = require('electron');
const path = require('path');
const fs = require('fs');

// cartella dei dati: %APPDATA%/Supplyville (Windows), sempre la stessa anche avviando con "npm start"
app.setName('Supplyville');
app.setPath('userData', process.env.SUPPLYVILLE_DATA || path.join(app.getPath('appData'), 'Supplyville'));
// computer portatili con due schede video: si usa quella più potente
app.commandLine.appendSwitch('force_high_performance_gpu');
// il gioco non ha bisogno di internet: niente scaricamenti di componenti del browser all'avvio
app.commandLine.appendSwitch('disable-component-update');

const DATA = app.getPath('userData'), SAVES = path.join(DATA, 'saves'), STORE = path.join(DATA, 'settings.json');
let win = null;

// ---------- file ----------
// Si scrive prima un file nuovo e poi si cambia nome: se il computer si spegne a metà resta quello di prima
function writeSafe(file, txt, bak) {
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, txt); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (bak && fs.existsSync(file)) move(file, file + '.bak');
  move(tmp, file);
}
// su Windows l'antivirus o Steam Cloud possono tenere aperto un file per un attimo: si riprova
function move(a, b) {
  for (let i = 0; ; i++) {
    try { fs.renameSync(a, b); return; } catch (e) { if (i >= 8) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
  }
}
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return null; } };
const goodId = id => typeof id === 'string' && /^[\w-]{1,60}$/.test(id);
const saveFile = id => path.join(SAVES, id + '.json');
function reply(name, fn) { ipcMain.on(name, (e, ...a) => { try { e.returnValue = fn(...a); } catch (err) { console.error(name, err.message); e.returnValue = false; } }); }

let store = null;
function storeGet() { if (!store) { try { store = JSON.parse(read(STORE)) || {}; } catch (e) { store = {}; } } return store; }

reply('saves-read', () => {
  if (!fs.existsSync(SAVES)) return [];
  const ids = new Set(fs.readdirSync(SAVES).map(f => (f.match(/^([\w-]+)\.json(\.bak)?$/) || [])[1]).filter(Boolean));
  return [...ids].map(id => ({ id, txts: [read(saveFile(id)), read(saveFile(id) + '.bak')].filter(Boolean) }));
});
reply('save-write', (id, txt) => { if (!goodId(id)) return false; fs.mkdirSync(SAVES, { recursive: true }); writeSafe(saveFile(id), txt, true); return true; });
reply('save-delete', id => { if (!goodId(id)) return false; for (const f of [saveFile(id), saveFile(id) + '.bak']) fs.rmSync(f, { force: true }); return true; });
reply('store-get', k => { const s = storeGet(); return Object.prototype.hasOwnProperty.call(s, k) ? s[k] : null; });
reply('store-set', (k, v) => { storeGet()[k] = v; fs.mkdirSync(DATA, { recursive: true }); writeSafe(STORE, JSON.stringify(store, null, 1)); return true; });
reply('confirm', (msg, cancel) => dialog.showMessageBoxSync(win, { type: 'question', title: 'Supplyville', message: msg, buttons: ['OK', cancel || 'No'], defaultId: 0, cancelId: 1, noLink: true }) === 0);
reply('full-is', () => !!win && win.isFullScreen());
ipcMain.on('full-toggle', () => toggleFull());
ipcMain.on('quit', () => { if (win) win.close(); });

// Segnalazioni dei bug: FormSubmit non accetta quelle mandate da una pagina aperta come file (vuole un sito): le manda
// il programma, a nome del sito del gioco
ipcMain.handle('bug-report', (e, body) => new Promise(done => {
  const url = (!app.isPackaged && process.env.SUPPLYVILLE_BUG_URL) || 'https://formsubmit.co/ajax/supplyville.game@gmail.com';
  const req = net.request({ method: 'POST', url, referrerPolicy: 'unsafe-url' });   // senza questa scelta Chromium blocca un Referer scritto a mano (ERR_BLOCKED_BY_CLIENT)
  req.setHeader('Content-Type', 'application/json');
  req.setHeader('Accept', 'application/json');
  req.setHeader('Origin', 'https://www.supplyville.com');
  req.setHeader('Referer', 'https://www.supplyville.com/jugar/');
  const t = setTimeout(() => { req.abort(); done({ ok: false, error: 'tempo scaduto' }); }, 20000);
  const end = r => { clearTimeout(t); done(r); };
  req.on('response', res => {
    let txt = '';
    res.on('data', d => { txt += d; });
    res.on('end', () => { let j = {}; try { j = JSON.parse(txt); } catch (err) { /* risposta non JSON */ } end({ ok: res.statusCode < 400 && String(j.success) !== 'false', error: j.message || String(res.statusCode) }); });
    res.on('error', () => end({ ok: false, error: 'rete' }));
  });
  req.on('error', err => end({ ok: false, error: err.message }));
  req.end(String(body).slice(0, 20000));
}));

// ---------- finestra ----------
// La prima volta si apre a schermo intero; poi come l'ultima volta (F11 o il pulsante nella barra in alto)
function toggleFull() { if (win) win.setFullScreen(!win.isFullScreen()); }

function createWindow() {
  Menu.setApplicationMenu(null);
  const full = storeGet().fullscreen !== '0';
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 800, minHeight: 500,
    backgroundColor: '#1a1c2c',
    title: 'Supplyville',
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: false,
    fullscreen: full,
    webPreferences: { contextIsolation: true, spellcheck: false, preload: path.join(__dirname, 'preload.js') },
  });
  win.once('ready-to-show', () => { if (!full) win.maximize(); win.show(); });
  win.on('page-title-updated', e => e.preventDefault());
  const changed = on => { storeGet().fullscreen = on ? '1' : '0'; try { fs.mkdirSync(DATA, { recursive: true }); writeSafe(STORE, JSON.stringify(store, null, 1)); } catch (e) { /* vale solo per questa volta */ } if (win) win.webContents.send('full-changed'); };
  win.on('enter-full-screen', () => changed(true));
  win.on('leave-full-screen', () => { changed(false); if (win && !win.isMaximized()) win.maximize(); });
  win.on('closed', () => { win = null; });
  win.loadFile('index.html');
  // i link esterni si aprono nel browser; la pagina del gioco non può andare altrove
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', e => e.preventDefault());   // es. un file trascinato sopra la finestra
  win.webContents.on('render-process-gone', (e, d) => { if (d.reason !== 'clean-exit' && win) win.reload(); });   // la pagina si è chiusa per un errore: si riapre (c'è il salvataggio automatico)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.key === 'Enter' && input.alt)) { toggleFull(); event.preventDefault(); }
    // F5 ricarica solo quando si lavora sul gioco: nel programma vero faceva perdere la partita a chi lo premeva per sbaglio
    else if (input.key === 'F5' && !app.isPackaged) { win.webContents.reloadIgnoringCache(); event.preventDefault(); }
  });
}

// un solo Supplyville alla volta: due aperti insieme si scriverebbero sopra i salvataggi
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
