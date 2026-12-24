// ---------- Impostazioni: tasti e volume (menu Opzioni) ----------
// Tasti: ogni azione ha un tasto che si può cambiare (clic sul tasto, poi premi quello nuovo).
// Frecce, 0-9 ed Esc restano fissi. Il volume si salva già, anche se i suoni non ci sono ancora.
const KEY_ACTIONS = [
  { id: 'up', label: 'Muovi la mappa su', def: 'w' },
  { id: 'left', label: 'Muovi la mappa a sinistra', def: 'a' },
  { id: 'down', label: 'Muovi la mappa giù', def: 's' },
  { id: 'right', label: 'Muovi la mappa a destra', def: 'd' },
  { id: 'rotate', label: 'Ruota edificio', def: 'r' },
  { id: 'look', label: 'Cambia aspetto della casa', def: 'v' },
  { id: 'liftUp', label: 'Alza la strada (ponte)', def: 'e' },
  { id: 'liftDown', label: 'Abbassa la strada', def: 'q' },
  { id: 'pause', label: 'Pausa / riprendi', def: ' ' },
  { id: 'manual', label: 'Manuale', def: 'm' },
  { id: 'progress', label: 'Progressi', def: 'p' },
  { id: 'stats', label: 'Produzione della città', def: 'c' },
  { id: 'orders', label: 'Ordini delle altre città', def: 'o' },
  { id: 'goals', label: 'Livello della città e obiettivi', def: 'g' },
  { id: 'laws', label: 'Ordinanze del municipio', def: 'l' },
  { id: 'underground', label: 'Sottosuolo (tubi)', def: 'u' },
  { id: 'traffic', label: 'Mappe a colori (traffico, inquinamento...)', def: 't' },
];
const SETTINGS_KEY = 'citybuilder.settings';
const settings = { keys: {}, volume: { music: 70, sfx: 80 } };
let keyListening = null;   // azione che aspetta il nuovo tasto

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (s.keys) settings.keys = s.keys;
    if (s.volume) Object.assign(settings.volume, s.volume);
    if (s.musicOn === false) settings.musicOn = false;
    if (s.dayNight === false) settings.dayNight = false;   // giorno e notte spento (daynight.js)
    if (s.weather === false) settings.weather = false;     // meteo e stagioni spenti (weather.js)
    if (s.seasonFilter === false) settings.seasonFilter = false;
    if (s.roadWear === false) settings.roadWear = false;   // strade che si rovinano spente (roadcare.js)
    if (s.elecCap === false) settings.elecCap = false;     // capacità della rete elettrica spenta (powergrid.js)
    if (s.events === false) settings.events = false;   // eventi brutti spenti (events.js)   // filtro dei colori delle stagioni spento (weather.js)
    if (typeof s.autosave === 'number') settings.autosave = s.autosave;   // minuti tra un salvataggio automatico e l'altro (0 = spento, save.js)
  } catch (e) { /* niente memoria: valori di base */ }
}
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* vale solo per questa volta */ }
}
function keyOf(id) { return settings.keys[id] ?? KEY_ACTIONS.find(a => a.id === id).def; }
// quale azione fa questo tasto (e.key in minuscolo)
function actionOfKey(k) { const a = KEY_ACTIONS.find(a => keyOf(a.id) === k); return a ? a.id : null; }
function keyName(k) {
  const names = { ' ': TR('Spazio'), arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', enter: TR('Invio'), tab: 'Tab', shift: 'Shift', control: 'Ctrl', alt: 'Alt', backspace: '⌫' };
  return names[k] || (k.length === 1 ? k.toUpperCase() : k);
}
// spostamento della mappa per un tasto: frecce sempre, più i tasti scelti
function panDir(k) {
  const fixed = { arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [1, 0], arrowright: [-1, 0] };
  if (fixed[k]) return fixed[k];
  return { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[actionOfKey(k)] || null;
}

// Pulsanti e aiuto che mostrano i tasti
function refreshKeyLabels() {
  const set = (id, text) => setTopLabel(id, text);   // icona + scritta (topicons.js)
  set('manual-btn', TR('Manuale') + ' (' + keyName(keyOf('manual')) + ')');
  set('progress-btn', TR('Progressi') + ' (' + keyName(keyOf('progress')) + ')');
  set('stats-btn', TR('Produzione') + ' (' + keyName(keyOf('stats')) + ')');
  set('orders-btn', TR('Ordini') + ' (' + keyName(keyOf('orders')) + ')');
  set('goals-btn', TR('Obiettivi') + ' (' + keyName(keyOf('goals')) + ')');
  set('under-btn', TR('Sottosuolo') + ' (' + keyName(keyOf('underground')) + ')');
  set('traffic-btn', TR('Mappe') + ' (' + keyName(keyOf('traffic')) + ')');
  set('look-btn', '🏠 ' + TR('Aspetto') + ' (' + keyName(keyOf('look')) + ')');
  set('rotate-btn', '↻ ' + TR('Ruota') + ' (' + keyName(keyOf('rotate')) + ')');   // 21/12: con il tasto scelto nelle Opzioni (e tradotto anche sul telefono)
  const help = document.getElementById('help');
  if (help) help.innerHTML = TR('Sinistro: usa lo strumento<br>Mano: trascina la mappa, clic su edificio = info<br>Destro/centrale + trascina: muovi | Rotella: zoom<br>{up}{left}{down}{right}/frecce: muovi | 0-9: strumenti | {r}: ruota | {v}: aspetto casa<br>{m}: manuale | {p}: progressi | Esc: menu<br>{sp}: pausa | ▶ ▶▶ ▶▶▶ in alto: velocità', {
    up: keyName(keyOf('up')), left: keyName(keyOf('left')), down: keyName(keyOf('down')), right: keyName(keyOf('right')),
    r: keyName(keyOf('rotate')), v: keyName(keyOf('look')), m: keyName(keyOf('manual')), p: keyName(keyOf('progress')), sp: keyName(keyOf('pause')) });
}

// ---------- Pagina Opzioni ----------
function renderSettings() {
  const vol = document.getElementById('volume-list');
  if (vol) {
    vol.textContent = '';
    for (const [k, label] of [['music', 'Musica'], ['sfx', 'Effetti sonori']]) {
      const row = document.createElement('label');
      row.className = 'set-row';
      const name = document.createElement('span'); name.textContent = TR(label);
      const r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = settings.volume[k]; r.id = 'vol-' + k;
      const val = document.createElement('b'); val.textContent = settings.volume[k] + '%';
      r.addEventListener('input', () => { settings.volume[k] = +r.value; val.textContent = r.value + '%'; if (k === 'music' && +r.value > 0) settings.musicOn = true; if (typeof musicVolumeChanged === 'function') musicVolumeChanged(); saveSettings(); });
      row.append(name, r, val);
      vol.appendChild(row);
    }
    // giorno e notte (daynight.js): si può spegnere (sempre giorno)
    const row = document.createElement('label'); row.className = 'set-row';
    const name = document.createElement('span'); name.textContent = TR('Giorno e notte');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'set-daynight'; cb.checked = settings.dayNight !== false;
    cb.addEventListener('change', () => { settings.dayNight = cb.checked; saveSettings(); requestDraw(); });
    row.append(name, cb); vol.appendChild(row);
    // meteo e stagioni (weather.js): spento = sempre primavera e sereno
    const row2 = document.createElement('label'); row2.className = 'set-row';
    const name2 = document.createElement('span'); name2.textContent = TR('Meteo e stagioni');
    const cb2 = document.createElement('input'); cb2.type = 'checkbox'; cb2.id = 'set-weather'; cb2.checked = settings.weather !== false;
    cb2.addEventListener('change', () => { settings.weather = cb2.checked; saveSettings(); requestDraw(); });
    row2.append(name2, cb2); vol.appendChild(row2);
    // filtro dei colori delle stagioni (weather.js, SEASON_GRADE)
    const row3 = document.createElement('label'); row3.className = 'set-row';
    const name3 = document.createElement('span'); name3.textContent = TR('Filtro delle stagioni');
    const cb3 = document.createElement('input'); cb3.type = 'checkbox'; cb3.id = 'set-seasonfilter'; cb3.checked = settings.seasonFilter !== false;
    cb3.addEventListener('change', () => { settings.seasonFilter = cb3.checked; saveSettings(); requestDraw(); });
    row3.append(name3, cb3); vol.appendChild(row3);
    // eventi brutti (events.js): terremoti, alluvioni, blackout, siccità, epidemie
    const row5 = document.createElement('label'); row5.className = 'set-row';
    const name5 = document.createElement('span'); name5.textContent = TR('Eventi brutti (terremoti, alluvioni...)');
    const cb5 = document.createElement('input'); cb5.type = 'checkbox'; cb5.id = 'set-events'; cb5.checked = settings.events !== false;
    cb5.addEventListener('change', () => { settings.events = cb5.checked; saveSettings(); });
    row5.append(name5, cb5); vol.appendChild(row5);
    // strade che si rovinano (roadcare.js): crepe, buche, neve sulle strade
    const row6 = document.createElement('label'); row6.className = 'set-row';
    const name6 = document.createElement('span'); name6.textContent = TR('Strade che si rovinano (buche, neve)');
    const cb6 = document.createElement('input'); cb6.type = 'checkbox'; cb6.id = 'set-roadwear'; cb6.checked = settings.roadWear !== false;
    cb6.addEventListener('change', () => { settings.roadWear = cb6.checked; saveSettings(); requestDraw(); });
    row6.append(name6, cb6); vol.appendChild(row6);
    // capacità della rete elettrica (powergrid.js): sottostazioni e linee al limite
    const row7 = document.createElement('label'); row7.className = 'set-row';
    const name7 = document.createElement('span'); name7.textContent = TR('Capacità della rete elettrica (partite nuove)');
    const cb7 = document.createElement('input'); cb7.type = 'checkbox'; cb7.id = 'set-eleccap'; cb7.checked = settings.elecCap !== false;
    cb7.addEventListener('change', () => { settings.elecCap = cb7.checked; saveSettings(); if (typeof game !== 'undefined') game.gridAcc = null; });
    row7.append(name7, cb7); vol.appendChild(row7);
    // salvataggio automatico (save.js): ogni quanti minuti
    const row4 = document.createElement('label'); row4.className = 'set-row';
    const name4 = document.createElement('span'); name4.textContent = TR('Salvataggio automatico');
    const sel = document.createElement('select'); sel.id = 'set-autosave';
    for (const m of [0, 1, 3, 5, 10]) { const o = document.createElement('option'); o.value = m; o.textContent = m ? TR('ogni {n} min', { n: m }) : TR('spento'); sel.appendChild(o); }
    sel.value = String(autosaveMinutes());
    sel.addEventListener('change', () => { settings.autosave = +sel.value; saveSettings(); });
    sel.addEventListener('keydown', e => e.stopPropagation());
    row4.append(name4, sel); vol.appendChild(row4);
  }
  const list = document.getElementById('key-list');
  if (!list) return;
  list.textContent = '';
  for (const a of KEY_ACTIONS) {
    const row = document.createElement('div');
    row.className = 'set-row';
    const name = document.createElement('span'); name.textContent = TR(a.label);
    const btn = document.createElement('button');
    btn.className = 'key-btn' + (keyListening === a.id ? ' listening' : '');
    btn.dataset.action = a.id;
    btn.textContent = keyListening === a.id ? TR('Premi un tasto...') : keyName(keyOf(a.id));
    btn.addEventListener('click', () => { keyListening = keyListening === a.id ? null : a.id; renderSettings(); });
    row.append(name, btn);
    list.appendChild(row);
  }
  for (const [k, label] of [['1 - 9', 'Gruppi della barra'], ['↑ ↓ ← →', 'Muovi la mappa'], ['Esc', 'Menu e chiudi le finestre']]) {
    const row = document.createElement('div');
    row.className = 'set-row fixed';
    const name = document.createElement('span'); name.textContent = TR(label);
    const key = document.createElement('span'); key.className = 'key-fixed'; key.textContent = k;
    row.append(name, key);
    list.appendChild(row);
  }
}
function setKey(id, k) {
  const other = actionOfKey(k);
  if (other && other !== id) settings.keys[other] = keyOf(id);   // il tasto era già usato: si scambiano
  settings.keys[id] = k;
  saveSettings();
  refreshKeyLabels();
}
function resetKeys() { settings.keys = {}; keyListening = null; saveSettings(); refreshKeyLabels(); renderSettings(); }

function initSettings() {
  loadSettings();
  // mentre si aspetta il nuovo tasto: il primo tasto premuto (Esc annulla; 0-9 e frecce non si possono usare)
  addEventListener('keydown', e => {
    if (!keyListening) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const k = e.key.toLowerCase();
    if (k === 'escape') { keyListening = null; renderSettings(); return; }
    if (/^[0-9]$/.test(k) || k.startsWith('arrow')) { toast(TR('Questo tasto è già usato dal gioco')); return; }
    setKey(keyListening, k);
    keyListening = null;
    renderSettings();
  }, true);
  const reset = document.getElementById('keys-reset');
  if (reset) reset.addEventListener('click', resetKeys);
  refreshKeyLabels();
}
