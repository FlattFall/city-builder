// ---------- Versione per computer (Windows, 0.68.3) ----------
// Si carica per primo. Nel programma (Electron) preload.js mette window.supplyDesktop: salvataggi e impostazioni stanno
// in file veri nella cartella dati del gioco (%APPDATA%/Supplyville: saves/<id>.json, uno per partita, e settings.json)
// invece che nel localStorage del browser. Così non c'è il limite di 5 MB, una partita rovinata non porta via le altre e
// Steam Cloud può copiare quella cartella. Nel browser window.supplyDesktop non c'è e tutto resta come prima.
const DISK = window.supplyDesktop || null;

// impostazioni, lingua, tutorial: stessi nomi di funzioni del localStorage
function gameStore() { return DISK || localStorage; }

// ---------- partite su file ----------
// DSV.map = id -> { head: testo dei dati piccoli (nome, data, abitanti...), data: testo della partita }.
// diskReadSaves dà voci come quelle di prima (readSaves), ma `data` si legge dal testo solo quando serve: aprire il menu
// con venti città grandi non costa niente. diskWriteSaves scrive solo le voci cambiate e cancella i file di quelle tolte.
const DSV = { map: null, order: [] };

// file = { "supplyville": 1, "save": { ...dati piccoli..., "data": {...} } }: lo stesso di "Esporta" (si può importare).
// `data` è sempre l'ultimo campo e dentro un testo JSON le virgolette hanno la barra davanti: il primo ,"data": è quello vero
function diskJoin(v) { return '{"supplyville":1,"save":' + v.head.slice(0, -1) + ',"data":' + v.data + '}}'; }
function diskSplit(txt) {
  const a = txt.indexOf('"save":'), i = txt.indexOf(',"data":');
  if (a > 0 && i > a && txt.endsWith('}}')) {
    try { const head = txt.slice(a + 7, i) + '}'; JSON.parse(head); return { head, data: txt.slice(i + 8, -2) }; } catch (e) { /* fatto a mano: si legge tutto */ }
  }
  const e = JSON.parse(txt).save, d = e.data;
  delete e.data;
  return { head: JSON.stringify(e), data: JSON.stringify(d) };
}
function diskEntry(v) {
  const e = JSON.parse(v.head);
  let val, state = 0;   // 0 = non letta, 1 = letta (forse cambiata), 2 = messa nuova
  Object.defineProperty(e, 'data', { enumerable: true, configurable: true,
    get() { if (!state) { try { val = JSON.parse(v.data); } catch (err) { val = null; } state = 1; } return val; },
    set(x) { val = x; state = 2; } });
  Object.defineProperty(e, '_dataText', { enumerable: false, value: () => state ? JSON.stringify(val) : v.data });
  return e;
}
function diskHead(e) { const h = {}; for (const k of Object.keys(e)) if (k !== 'data') h[k] = e[k]; return JSON.stringify(h); }
function diskLoad() {
  DSV.map = new Map();
  for (const { id, txts } of DISK.readSaves()) {
    for (const txt of txts) {   // il file e la sua copia di prima (.bak): la prima che si legge
      try { const v = diskSplit(txt); if (JSON.parse(v.head).id !== id) continue; DSV.map.set(id, v); break; } catch (e) { /* rovinato: si prova la copia */ }
    }
  }
  // prima volta: le partite della versione 0.2.0 stavano nel localStorage
  if (!DSV.map.size && !DISK.getItem('imported')) {
    let old = []; try { old = JSON.parse(localStorage.getItem('citybuilder.saves.v1')) || []; } catch (e) { /* niente */ }
    for (const e of old) if (e && e.id) { const v = { head: diskHead(e), data: JSON.stringify(e.data) }; if (DISK.writeSave(e.id, diskJoin(v))) DSV.map.set(e.id, v); }
    DISK.setItem('imported', '1');
  }
  const date = id => JSON.parse(DSV.map.get(id).head).date || '';
  DSV.order = [...DSV.map.keys()].sort((a, b) => date(b).localeCompare(date(a)));
}
function diskReadSaves() {
  if (!DSV.map) diskLoad();
  return DSV.order.map(id => diskEntry(DSV.map.get(id)));
}
function diskWriteSaves(list) {
  if (!DSV.map) diskLoad();
  let ok = true;
  const keep = new Set();
  for (const e of list) {
    keep.add(e.id);
    const old = DSV.map.get(e.id), v = { head: diskHead(e), data: e._dataText ? e._dataText() : JSON.stringify(e.data) };
    if (old && old.head === v.head && old.data === v.data) continue;
    if (DISK.writeSave(e.id, diskJoin(v))) DSV.map.set(e.id, v); else ok = false;
  }
  if (!ok) return false;   // disco pieno o cartella bloccata: non si cancella niente
  for (const id of [...DSV.map.keys()]) if (!keep.has(id)) { DISK.deleteSave(id); DSV.map.delete(id); }
  DSV.order = list.map(e => e.id);
  return true;
}

if (DISK) {
  document.documentElement.classList.add('desktop');
  // le finestrelle di conferma del browser su Windows tolgono la tastiera alla pagina (errore vecchio di Electron): si
  // usa quella del programma, con il pulsante Annulla nella lingua del gioco
  window.confirm = msg => DISK.confirm(String(msg), typeof TR === 'function' ? TR('Annulla') : 'No');
}
