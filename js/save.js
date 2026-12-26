// ---------- Salvataggi ----------
// Nella versione web le partite stanno nel localStorage di quel browser; nel programma per Windows in file veri,
// uno per partita (desktop.js).
// Formato 3: il terreno si ricrea dal seed e si salvano solo le differenze (terreno
// modificato, percorsi, campi, edifici), così anche le mappe 1024x1024 occupano poco.
const SAVE_KEY = 'citybuilder.saves.v1';

function readSaves() {
  if (DISK) return diskReadSaves();
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || []; } catch (e) { return []; }
}

function writeSaves(list) {
  if (DISK) return diskWriteSaves(list);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}

// (formato 2) "aaaab" -> [["a",4],["b",1]]
function unrle(runs) { return runs.map(([ch, n]) => ch.repeat(n)).join(''); }

const PATH_CODES = { road: 1, dirt: 2, rail: 3, oneway: 4, highway: 5, avenue: 6, motorway: 7, railEl: 8, tram: 9, footpath: 10 };
const PATH_FROM_CODE = { 1: 'road', 2: 'dirt', 3: 'rail', 4: 'oneway', 5: 'highway', 6: 'avenue', 7: 'motorway', 8: 'railEl', 9: 'tram', 10: 'footpath' };

// dati da salvare di un edificio (senza quelli che valgono solo mentre si gioca)
function buildingData(b) {
  const out = {};
  for (const [k, v] of Object.entries(b)) if (k[0] !== '_' && !['incoming', 'van', 'status', 'retry', 'unreachable', 'workers', 'employed', 'expect', 'full', 'noInput', 'empty', 'pullTimer', 'customers'].includes(k)) out[k] = v;
  return out;
}

function serializeGame() {
  const N = game.size, base = game.base;
  const diffs = [], paths = [], fields = [], pipes = [], apaths = [], metro = [], cds = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const t = game.map[y][x], i = y * N + x;
      if (t.type !== base.type[i] || t.elev !== base.elev[i]) diffs.push([x, y, t.type, t.elev]);
      if (t.path) paths.push(PATHS[t.path].oneway ? [x, y, PATH_CODES[t.path], t.main ? 1 : 0, t.dir ?? 1] : [x, y, PATH_CODES[t.path], t.main ? 1 : 0]);
      if (t.field) fields.push([x, y, t.farm || 0]);
      if (t.pipe) pipes.push(i);
      if (t.cds && t.path === 'road') cds.push(i);   // piazzole di fine strada (footpath.js)
      if (t.metro) metro.push(i);   // gallerie della metro (metro.js)
      if (t.ap) apaths.push(i, t.ap);   // vialetti del parco divertimenti (amuse.js)
    }
  return {
    v: 3, seed: game.seed, size: N, tg: game.terrainGen || 1, money: game.money, nextId: game.nextId,
    entries: game.entries, diffs, paths, fields, pipes, apaths: apaths.length ? apaths : undefined, metro: metro.length ? metro : undefined, cds: cds.length ? cds : undefined,
    buildings: [...game.buildings.values()].map(buildingData),
    unlocked: game.unlocked ? [...game.unlocked] : undefined,
    ecap: game.elecCap ? 1 : undefined,   // capacità della rete elettrica (powergrid.js): solo le partite nate dalla 0.63.0
    fp: game.freePeople ? 1 : undefined,   // modalità prova accesa (progress.js)   // assente = tutto sbloccato
    taxRate: game.taxRate ?? undefined,   // tasse scelte nel municipio (city.js)
    orders: game.orders ? ordersSave() : undefined,
    bank: game.bank && game.bank.loan ? { left: game.bank.loan.left, per: game.bank.loan.per, amount: game.bank.loan.amount } : undefined,   // prestito della banca (civic.js)
    jfree: game.justice ? game.justice.free : undefined,   // ladri liberi (justice.js)
    goals: game.goals ? { level: game.goals.level, claimed: game.goals.claimed.slice() } : undefined,   // livelli e obiettivi (goals.js)
    laws: typeof lawsSave === 'function' ? lawsSave() : undefined,   // ordinanze del municipio (laws.js)
    protest: typeof protestSave === 'function' ? protestSave() : undefined,   // malcontento e manifestazioni (protest.js)
    ev: typeof eventsSave === 'function' ? eventsSave() : undefined,   // eventi brutti (events.js)
    wear: typeof wearSave === 'function' ? wearSave() : undefined,   // usura delle strade (roadcare.js)
    day: Math.round(game.dayT || 0), dayN: game.dayN || 0,   // giorno (stagioni, weather.js)
    wx: game.wx ? { k: game.wx.kind, t: Math.round(game.wx.t), d: Math.round(game.wx.dur), s: game.wx.strike > 0 ? Math.round(game.wx.strike) : -1 } : null,   // meteo   // ora del giorno (daynight.js)   // ordini dalle altre città (orders.js)
    bridges: [...game.bridges.values()].map(b => ({ id: b.id, kind: b.kind || 'bridge', x0: b.x0, y0: b.y0, d: b.d, n: b.n, e: b.e, main: b.main || undefined, path: b.path || undefined, open: b.open || undefined, from: b.from || undefined })),
    interchanges: (game.interchanges || []).length ? game.interchanges.map(ixSave) : undefined,   // svincoli (interchange.js)
    trains: (game.trains || []).map(t => ({ id: t.id, num: t.num, depot: t.depot, loco: t.loco, wagons: t.wagons, stops: t.stops, target: t.target || 0, name: t.name, carried: t.carried })),   // trains.js
    cam: view.w ? camSnap() : undefined,   // dove guardava la camera (0.49.0)
    hist: typeof histSave === 'function' ? histSave() : undefined,   // grafici della città (charts.js)
  };
}

// Salva la partita: se viene da un salvataggio lo sovrascrive, altrimenti ne crea uno nuovo
// name = nome scelto dal giocatore (richiesta dell'utente); asNew = salva come nuova partita
function currentSaveName() {
  const e = game.saveId && readSaves().find(s => s.id === game.saveId);
  return e ? e.name : TR('Città {n}', { n: game.seed });
}
function saveGame(name, asNew) {
  const list = readSaves();
  const now = new Date();
  let entry = !asNew && game.saveId && list.find(s => s.id === game.saveId);
  if (!entry) {
    entry = { id: 's' + now.getTime(), name: TR('Città {n}', { n: game.seed }) };
    list.unshift(entry);
  }
  if (name && name.trim()) entry.name = name.trim().slice(0, 40);
  entry.date = now.toISOString();
  entry.roads = game.roads;
  entry.houses = game.houses;
  entry.population = game.population;
  entry.size = game.size;
  entry.data = serializeGame();
  if (!writeSaves(list)) {
    // 20/12: spazio pieno (le città grandi occupano quasi 1 MB): il salvataggio a mano conta più di quelli automatici
    // delle altre partite, che si tolgono; quello di questa partita resta
    const trimmed = list.filter(s => !s.auto || s.id === game.autoId);
    if (trimmed.length === list.length || !writeSaves(trimmed)) return false;
  }
  game.saveId = entry.id;
  game.dirty = false;
  // il salvataggio automatico di questa partita ora appartiene a questo salvataggio
  if (game.autoId) { const l2 = readSaves(), a = l2.find(s => s.id === game.autoId); if (a && a.of !== entry.id) { a.of = entry.id; a.name = entry.name; writeSaves(l2); } }
  return true;
}

// ---------- Camera nel salvataggio (0.49.0) ----------
// Si salva il tile al centro dello schermo e lo zoom (cam.x/cam.y dipendono dalla grandezza della finestra)
function camSnap() {
  const z = zoomLevel(), a = (view.w / 2 - cam.x) / z / (TW / 2), b = (view.h / 2 - cam.y) / z / (TH / 2);
  return { x: Math.round((a + b) / 2 * 100) / 100, y: Math.round((b - a) / 2 * 100) / 100, z: cam.zi };
}
function camLook(x, y, zi) {
  if (zi != null) cam.zi = Math.max(0, Math.min(ZOOMS.length - 1, zi | 0));
  const z = zoomLevel();
  cam.x = view.w / 2 - (x - y) * TW / 2 * z;
  cam.y = view.h / 2 - (x + y) * TH / 2 * z;
  clampCamera();
}

// ---------- Salvataggio automatico (0.49.0, richiesta dell'utente) ----------
// Ogni settings.autosave minuti (3 di base, 0 = spento) e quando la pagina va in secondo piano o si chiude
// (sul telefono quando si cambia app). Un salvataggio automatico per partita (auto: true, of = id del
// salvataggio a cui appartiene), al massimo AUTOSAVE.keep in tutto; non tocca i salvataggi fatti a mano.
const AUTOSAVE = { keep: 3, min: 15 };
const AS = { last: Date.now(), warned: false };
function autosaveMinutes() { return settings.autosave == null ? 3 : settings.autosave; }
function autoSave(force) {
  if (!game.started || !game.map || window.__noAutosave) return false;
  if (!force && !autosaveMinutes()) return false;
  const now = Date.now();
  if (!force && now - AS.last < AUTOSAVE.min * 1000) return false;
  AS.last = now;
  let list = readSaves();
  let e = (game.autoId && list.find(s => s.id === game.autoId)) || (game.saveId && list.find(s => s.auto && s.of === game.saveId));
  if (e) list = list.filter(s => s !== e); else e = { id: 'a' + now, auto: true };
  list.unshift(e);
  e.of = game.saveId || null;
  e.name = currentSaveName();
  e.date = new Date(now).toISOString();
  e.roads = game.roads; e.houses = game.houses; e.population = game.population; e.size = game.size;
  e.data = serializeGame();
  let n = 0; list = list.filter(s => !s.auto || ++n <= AUTOSAVE.keep);
  let ok = writeSaves(list);
  if (!ok) { list = list.filter(s => !s.auto || s === e); ok = writeSaves(list); }   // spazio pieno: via gli altri automatici
  if (ok) { game.autoId = e.id; autosaveNote(); }
  else if (!AS.warned) { AS.warned = true; toast(TR('Salvataggio automatico non riuscito: spazio pieno.')); }
  return ok;
}
function autosaveNote() {
  let el = document.getElementById('autosave-note');
  if (!el) { el = document.createElement('div'); el.id = 'autosave-note'; document.body.appendChild(el); }
  el.textContent = TR('Salvataggio automatico ✓');
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
function autoSaveTick() {
  const m = autosaveMinutes();
  if (m && game.started && Date.now() - AS.last >= m * 60000) autoSave();
}
setInterval(autoSaveTick, 5000);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autoSave(); });
addEventListener('pagehide', () => autoSave());

// 21/12: un file importato sbagliato (un altro .json) faceva fermare il caricamento a metà e la partita aperta restava
// rotta: prima di toccare qualcosa si guarda che il salvataggio abbia quello che serve
function saveDataOk(d) {
  if (!d || typeof d !== 'object' || !Number.isInteger(d.size) || d.size < 16 || d.size > 4096 || typeof d.seed !== 'number') return false;
  if (d.v >= 3) return ['diffs', 'paths', 'fields', 'buildings'].every(k => Array.isArray(d[k])) && d.buildings.every(b => b && typeof b === 'object' && Number.isInteger(b.ax) && Number.isInteger(b.ay));
  if (d.v >= 2) return Array.isArray(d.types);   // formato 2: a pezzi (unrle)
  return (typeof d.types === 'string' || Array.isArray(d.types)) && d.types.length >= d.size * d.size;
}
function loadGame(id) {
  const entry = readSaves().find(s => s.id === id);
  if (!entry || !saveDataOk(entry.data)) return false;
  const d = entry.data;
  clearVehicles();
  game.trafficView = false; game.trafficTip = false; game.junc = null; game.traffic = null; game.trips = null;   // traffico (traffic.js)
  { const tb = document.getElementById('traffic-btn'); if (tb) tb.classList.remove('active'); }
  game.mapView = null; if (typeof mapViewUi === 'function') mapViewUi();   // mappe a colori (mapviews.js)
  game.size = d.size;
  game.seed = d.seed;
  game.money = d.money;
  game.fieldMode = null;
  if (game.parkEdit && typeof closeParkEditor === 'function') closeParkEditor(true); game.parkEdit = null;
  game.selected = null;
  // 21/12: cose della partita di prima che restavano: Ctrl+Z rimetteva il terreno della mappa di prima (e ridava i
  // soldi), il sottosuolo restava acceso, furti e felicità erano quelli dell'altra città
  game.undoStack = []; game.undoStroke = null; game.crime = null; game.happy = null; game.hover = null;
  game.underground = false; { const ub = document.getElementById('under-btn'); if (ub) ub.classList.remove('active'); }
  resetBridges();

  if (d.v >= 3) {
    game.terrainGen = d.tg || 1;   // partite di prima: il terreno si ricrea con il generatore di allora
    game.map = generateTerrain(d.seed, d.size, game.terrainGen);
    rememberBaseTerrain();
    for (const [x, y, type, elev] of d.diffs) { game.map[y][x].type = type; game.map[y][x].elev = elev; }
    for (const [x, y, code, main, dir] of d.paths) {
      const t = game.map[y][x];
      t.path = PATH_FROM_CODE[code]; t.main = !!main;
      if (PATHS[t.path] && PATHS[t.path].oneway) t.dir = dir ?? 1;
    }
    for (const b of d.bridges || []) {
      game.bridges.set(b.id, b);
      for (let i = 1; i < b.n; i++) { const [x, y] = bridgeTile(b, i); if (inMap(x, y)) game.map[y][x].bridge = { id: b.id, i }; }
      if (b.id >= game.nextBridgeId) game.nextBridgeId = b.id + 1;
    }
    rebuildBridgeIndex();
    game.interchanges = d.interchanges || []; cloverLoaded();   // svincoli: si rifanno le rampe (interchange.js)
    for (const [x, y, farm] of d.fields) { game.map[y][x].field = true; game.map[y][x].farm = farm || null; }
    for (const i of d.pipes || []) { const x = i % d.size, y = (i - x) / d.size; if (inMap(x, y)) game.map[y][x].pipe = true; }
    for (const i of d.metro || []) { const x = i % d.size, y = (i - x) / d.size; if (inMap(x, y)) game.map[y][x].metro = true; }
    for (const i of d.cds || []) { const x = i % d.size, y = (i - x) / d.size; if (inMap(x, y) && game.map[y][x].path === 'road') game.map[y][x].cds = true; }   // piazzole (footpath.js)
    const ap = d.apaths || [];   // vialetti del parco divertimenti (amuse.js)
    for (let k = 0; k + 1 < ap.length; k += 2) { const i = ap[k], x = i % d.size, y = (i - x) / d.size; if (inMap(x, y)) game.map[y][x].ap = ap[k + 1]; }
    for (const bd of d.buildings) {
      if (LIVESTOCK[bd.kind]) { bd.animal = bd.kind; bd.kind = 'livestock'; }   // allevamenti separati di prima
      if (!BUILDINGS[bd.kind]) continue;
      if (bd.kind === 'sewage' && game.map[bd.ay] && game.map[bd.ay][bd.ax] && game.map[bd.ay][bd.ax].type === T.WATER) continue;   // vecchio scarico 1x1 sull'acqua: non c'è più
      if (bd.residents % 1) bd.residents = Math.floor(bd.residents);   // 21/12: prima una casa senz'acqua poteva avere mezze famiglie (water.js)
      // 21/12: i veicoli non si salvano: un malato con l'ambulanza in arrivo (o già a bordo) restava così per sempre
      if (bd.sick) bd.sick = { t: Math.max(20, +bd.sick.t || HEALTH.wait) };
      if (BIGGER.has(bd.kind) && !bd.big) bd.small = true;   // deposito dei bus e caserma 2x2 di prima
      // 09/12: le case del centro (casa piccola con un aspetto 1-4) sono la Casa media; la casetta tiene solo 3 abitanti
      if (bd.kind === 'house' && (bd.hlevel || 1) === 1) {
        if (bd.look) { bd.kind = 'houseTown'; bd.look = bd.look - 1; }
        else if ((bd.residents || 0) > HOUSE_CAPACITY) bd.residents = HOUSE_CAPACITY;
      }
      const b = initEconomy(Object.assign({}, bd, isHome(bd) ? { incoming: 0 } : {}));
      for (const p of footprint(b, b.ax, b.ay, b.rot)) if (inMap(p.x, p.y)) game.map[p.y][p.x].building = b;
    }
    game.entries = d.entries || [];
    game.grid = null; game.stats = null;
    game.elec = null; game.water = null; game.waterSum = null; game.bus = null;   // 21/12: reti della partita di prima (la scimmia: i fili dei tralicci della mappa di prima, più grande, facevano fermare il disegno)
    game.unlocked = Array.isArray(d.unlocked) ? new Set(d.unlocked) : null;
    if (game.unlocked && (d.buildings || []).some(b => b.kind === 'fireStation')) game.unlocked.add('fireBig');
    if (game.unlocked && (d.buildings || []).some(b => b.kind === 'police')) game.unlocked.add('policeBig');   // prima la stazione 2x2 era da subito   // prima la caserma era sbloccata da subito
    game.taxRate = typeof d.taxRate === 'number' ? d.taxRate : null;
    game.orders = null; if (d.orders) ordersLoad(d.orders);
    game.bank = { loan: d.bank ? { left: d.bank.left, per: d.bank.per, amount: d.bank.amount } : null, t: 60 }; game.post = null;
    game.justice = null; if (d.jfree) { justiceState().free = d.jfree | 0; }
    game.goals = d.goals ? { level: d.goals.level | 0, claimed: (d.goals.claimed || []).slice() } : { level: -1, claimed: [] };   // -1 = partita di prima: livello preso dagli abitanti senza premio
    game.dayT = typeof d.day === 'number' ? d.day : DAY.start / 24 * DAY.len;
    game.dayN = d.dayN | 0; game.wx = d.wx ? { kind: d.wx.k, t: d.wx.t, dur: d.wx.d, strike: d.wx.s } : null; WXS.seen = -1;   // stagione e meteo (weather.js)
    game.freePeople = !!d.fp;
    game.elecCap = !!d.ecap; game.capTip = null;
    if (typeof lawsLoad === 'function') lawsLoad(d.laws);   // ordinanze del municipio (laws.js)
    game.protest = null; if (typeof protestLoad === 'function') protestLoad(d.protest);
    if (typeof wearLoad === 'function') wearLoad(d.wear);   // usura delle strade (roadcare.js)
    if (typeof eventsLoad === 'function') eventsLoad(d.ev);   // eventi brutti (events.js)   // malcontento e manifestazioni (protest.js)
    game.trains = (d.trains || []).filter(t => LOCOS[t.loco]).map(t => Object.assign({}, t, { wagons: (t.wagons || []).filter(w => WAGONS[w]), stops: t.stops || [] }));   // ripartono dal deposito
    game.nextTrainId = game.trains.reduce((m, t) => Math.max(m, t.id + 1), 1);   // salvataggi di prima: tutto sbloccato
    game.nextId = d.nextId || 1;
  } else {
    // formati 1 e 2 (prime prove): mappa intera in testo, niente strada principale
    const types = d.v >= 2 ? unrle(d.types) : d.types;
    const elev = d.v >= 2 ? unrle(d.elev) : d.elev;
    const paths = d.v >= 2 ? unrle(d.paths) : d.roads;
    const fields = d.v >= 2 ? unrle(d.fields) : '';
    game.terrainGen = 1;
    game.map = generateTerrain(d.seed, d.size, 1);
    rememberBaseTerrain();
    let i = 0;
    for (let y = 0; y < d.size; y++)
      for (let x = 0; x < d.size; x++, i++) {
        const t = game.map[y][x];
        t.type = +types[i]; t.elev = parseInt(elev[i], 36);
        t.path = PATH_FROM_CODE[paths[i]] || null; t.field = fields[i] === '1';
      }
    game.nextId = 1;
    for (const [x, y, kind, variant] of d.buildings) {
      if (!BUILDINGS[kind]) continue;
      const b = newBuilding(kind, x, y);
      b.variant = variant;
      if (BIGGER.has(kind)) { delete b.big; b.small = true; }
      for (const p of footprint(b, x, y, b.rot)) if (inMap(p.x, p.y)) game.map[p.y][p.x].building = b;
    }
    game.entries = [];
    game.trains = [];
  }
  game.trainNet = null; game.elec = null; game.water = null; game.waterSum = null; game.bus = null;
  recount();
  game.hover = null;
  { let sum = 0, n = 0; for (const h of game.buildings.values()) if (isHome(h) && h.residents > 0 && typeof h.happy === 'number') { sum += h.happy * h.residents; n += h.residents; } game.happy = n ? sum / n : null; }   // felicità di questa città subito (non quella della partita di prima)
  if (entry.auto) { game.autoId = id; game.saveId = entry.of && readSaves().some(s => s.id === entry.of) ? entry.of : null; }
  else { game.saveId = id; game.autoId = (readSaves().find(s => s.auto && s.of === id) || {}).id || null; }
  game.camSaved = d.cam || null;   // la camera torna dove guardava (enterGame)
  if (typeof histLoad === 'function') histLoad(d.hist);
  AS.last = Date.now();
  game.dirty = false;
  game.started = true;
  if (typeof seedParkedCars === 'function') seedParkedCars();   // le auto delle case ai loro posti (non si salvano, parking.js)
  return true;
}

function renameSave(id, name) {
  const list = readSaves(), e = list.find(s => s.id === id);
  if (!e || !name || !name.trim()) return false;
  e.name = name.trim().slice(0, 40);
  return writeSaves(list);
}

function deleteSave(id) {
  writeSaves(readSaves().filter(s => s.id !== id));
  if (game.saveId === id) game.saveId = null;
}

// Esporta / importa (01/12): un salvataggio in un file .json, per tenerlo da parte, portarlo su un altro
// computer o mandarlo quando qualcosa non va (così si può provare la città esatta)
function exportSave(id) {
  const e = readSaves().find(s => s.id === id);
  if (!e) return false;
  const blob = new Blob([JSON.stringify({ supplyville: 1, save: e })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (e.name || 'supplyville').replace(/[^\w\- ]+/g, '_').trim() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}
function importSave(txt) {
  let o; try { o = JSON.parse(txt); } catch (err) { return false; }
  const e = o && o.save;
  if (!e || !saveDataOk(e.data)) return false;
  const list = readSaves();
  e.id = 's' + Date.now();
  list.unshift(e);
  return writeSaves(list);
}
