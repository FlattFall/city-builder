// ---------- Inquinamento dell'aria (pollution.js, 0.44.0, 19/12, richiesta dell'utente: "Facciamo 1 3 4") ----------
// Fabbriche, centrali, discariche, porto, aeroporto e traffico sporcano l'aria; boschi e parchi la puliscono.
// Ogni POLL.every secondi di gioco: emissioni (POLL_SRC per tipo di edificio x quanto lavora; traffico = livello
// della strada x corsie) su una griglia di celle (1 tile fino alle mappe 256, poi 2 o 4), sfumate con tre passate di
// media su POLL.blur tile (circa una gaussiana di ~4,5 tile), moltiplicate per POLL.k, tolto quello che puliscono gli
// alberi vicini (verde sfumato allo stesso modo) e mescolate con il valore di prima (POLL.keep, così sale e scende piano).
// Valore 0 = aria pulita, 0,15 un po' inquinata, 0,35 inquinata, 0,6 molto inquinata (pollAt, pollOf).
// Effetti: felicità delle case (fattore 'pollution', e 'cleanAir' +2 con aria pulita e alberi vicini), malati (pollSick
// in healthTick), campi che crescono meno (pollCrop in updateFarm), meno turisti negli hotel (hotelAttraction).
// Ordinanze (laws.js): filtri antismog (fx smog) e domeniche a piedi (fx carSmog, walkTrips).
// Si vede con la mappa dell'inquinamento (mapviews.js). Strumento "Pianta alberi" (plantTree, game.js).
const POLL = { every: 5, blur: 4, passes: 3, k: 90, keep: 0.55, traffic: 0.25, treeCut: 0.65, greenMul: 1.6,
  happyFrom: 0.12, happyMul: 18, happyMax: 15, clean: 0.04, cleanGreen: 0.15, cleanHappy: 2, cleanPop: 100,
  sick: 0.8, crop: 0.4, tourism: 0.5 };
// quanto sporca ogni tipo di edificio quando lavora a pieno (in proporzione ai lavoratori)
const POLL_SRC = { coalPlant: 1.4, gasPlant: 0.6, steelMill: 1.2, refinery: 1.1, airport: 1.0, incinerator: 0.7, carFactory: 0.6, mine: 0.6,
  landfill: 0.5, port: 0.5, charcoalKiln: 0.4, textileMill: 0.4, factory: 0.35, sawmill: 0.3, cannery: 0.25, slaughterhouse: 0.25,
  furnitureFactory: 0.25, oilWell: 0.25, recycling: 0.2, trainDepot: 0.2, dairy: 0.15, clothingFactory: 0.15, busDepot: 0.15,
  livestock: 0.15, exportHub: 0.15, crematorium: 0.2, winery: 0.1, gasStation: 0.1, fishery: 0.1, farm: 0.05, forestry: 0.05, warehouse: 0.05, goodsWarehouse: 0.05 };
// verde dei parchi (in tile di bosco per tile del parco)
const POLL_GREEN = { garden: 1.5, park: 2, bigPark: 2.5, pitch: 0.4, cemetery: 0.8, university: 0.3, medUni: 0.3, crematorium: 0.4 };

function pollState() {
  const N = game.size;
  if (!game.poll || game.poll.map !== game.map) {
    const C = Math.max(1, (N / 256) | 0), G = Math.ceil(N / C);
    game.poll = { map: game.map, C, G, P: new Float32Array(G * G), green: new Float32Array(G * G), t: 0.5, ver: 0, first: true };
  }
  return game.poll;
}
// quanto sporca adesso un edificio
function pollEmission(b) {
  const e = POLL_SRC[b.kind];
  if (!e || b.build) return 0;
  let a;
  if (b.kind === 'coalPlant') a = ((b.power || 0) > 0 ? 1 : 0.15) * (b.small ? 0.7 : 1);
  else if (b.kind === 'gasPlant') a = (b.power || 0) > 0 ? 1 : 0.15;
  else if (b.kind === 'incinerator') a = b.wasteBurn ? 1 : 0.15;
  else if (b.kind === 'landfill') a = b.closed ? 0.05 : 1;
  else if (b.kind === 'crematorium') a = typeof cremBurning === 'function' && cremBurning(b) ? 1 : 0.1;   // fuma solo dopo un arrivo (healthedu.js)
  else if (b.kind === 'airport') a = (b.planes || []).some(p => p.active) ? 1 : 0.3;
  else { const j = jobsBase(b) || 0; a = j ? 0.2 + 0.8 * Math.min(1, (b.workers || 0) / j) : 1; }
  if (b.fire) a = 0;   // brucia: non lavora (il fumo nero è un'altra cosa)
  return e * a * lawFx('smog');   // filtri antismog (laws.js)
}
const isPolluter = b => !!POLL_SRC[b.kind] && !b.build;
// media su una finestra di 2r+1 (prima le righe poi le colonne), ai bordi conta solo quello che c'è
function pollBlur(a, G, r, tmp) {
  for (let y = 0; y < G; y++) {
    const o = y * G;
    let s = 0, n = 0;
    for (let x = 0; x <= Math.min(G - 1, r); x++) { s += a[o + x]; n++; }
    for (let x = 0; x < G; x++) {
      tmp[o + x] = s / n;
      const add = x + r + 1, sub = x - r;
      if (add < G) { s += a[o + add]; n++; }
      if (sub >= 0) { s -= a[o + sub]; n--; }
    }
  }
  for (let x = 0; x < G; x++) {
    let s = 0, n = 0;
    for (let y = 0; y <= Math.min(G - 1, r); y++) { s += tmp[y * G + x]; n++; }
    for (let y = 0; y < G; y++) {
      a[y * G + x] = s / n;
      const add = y + r + 1, sub = y - r;
      if (add < G) { s += tmp[add * G + x]; n++; }
      if (sub >= 0) { s -= tmp[sub * G + x]; n--; }
    }
  }
}
// (0.60.0) il calcolo è a tappe (raccolta, una passata di media alla volta, risultato): pollUpdate le fa tutte insieme
// come prima; nelle città grandi pollTick ne fa una per passo di simulazione (erano 15-20 ms in un passo solo ogni 5 s)
function pollUpdate() { const R = pollBegin(); while (pollStage(R)); }
function pollBegin() {
  const S = pollState(), G = S.G;
  return { map: game.map, S, k: 0, src: new Float32Array(G * G), green: new Float32Array(G * G), tmp: new Float32Array(G * G) };
}
// una tappa; false quando ha finito
function pollStage(R) {
  const S = R.S, N = game.size, C = S.C, G = S.G, src = R.src, green = R.green, tmp = R.tmp, k = R.k++;
  if (k > 0 && k <= POLL.passes) { const r = Math.max(1, Math.round(POLL.blur / C)); pollBlur(src, G, r, tmp); pollBlur(green, G, r, tmp); return true; }
  if (k > POLL.passes) {
    const area = C * C, keep = S.first ? 0 : POLL.keep;
    for (let i = 0; i < G * G; i++) {
      const g = Math.min(1, green[i] / area * POLL.greenMul);
      const v = src[i] / area * POLL.k * (1 - POLL.treeCut * g);
      S.P[i] = S.P[i] * keep + v * (1 - keep);
      S.green[i] = g;
    }
    S.first = false; S.ver++;
    if (game.mapView === 'pollution') requestDraw();
    return false;
  }
  const cell = (x, y) => ((y / C) | 0) * G + ((x / C) | 0);
  for (const b of game.buildings.values()) {
    const e = pollEmission(b), gr = POLL_GREEN[b.kind] && !b.build ? POLL_GREEN[b.kind] : 0;
    if (!e && !gr) continue;
    const D = dimsOf(b), per = e / (D.w * D.h);
    for (let dy = 0; dy < D.h; dy++) for (let dx = 0; dx < D.w; dx++) {
      const x = b.ax + dx, y = b.ay + dy;
      if (!inMap(x, y)) continue;
      const k = cell(x, y);
      src[k] += per; green[k] += gr;
    }
  }
  const tr = game.traffic && game.traffic.map === game.map ? game.traffic : null;
  if (tr) {
    const m = POLL.traffic * lawFx('carSmog');   // domeniche a piedi (laws.js)
    for (const k of game.pathKeys) {
      const l = tr.lvl[k];
      if (!(l > 0.005)) continue;
      const x = k % N, y = (k - x) / N, t = game.map[y][x];
      if (netOf(t.path) !== 'road') continue;
      src[cell(x, y)] += l * laneCount(t.path) * m;
    }
  }
  // boschi: tile di foresta e alberi
  for (let y = 0; y < N; y++) {
    const row = game.map[y];
    for (let x = 0; x < N; x++) { const t = row[x]; if (t.type === T.FOREST || t.tree) green[cell(x, y)] += 1; }
  }
  return true;
}
function pollTick(dt) {
  const S = pollState();
  if (S.run) { if (S.run.map !== game.map) S.run = null; else if (heavyTurn() && !pollStage(S.run)) S.run = null; return; }   // una tappa per passo, e non insieme a un altro lavoro pesante
  if ((S.t -= dt) > 0 || !heavyTurn()) return;
  S.t = POLL.every;
  if (game.buildings.size < HEAVY_MIN || window.__noHeavyTurn) pollUpdate();
  else { S.run = pollBegin(); pollStage(S.run); }
}
function pollAt(x, y) { const S = pollState(); return S.P[((y / S.C) | 0) * S.G + ((x / S.C) | 0)] || 0; }
function greenAt(x, y) { const S = pollState(); return S.green[((y / S.C) | 0) * S.G + ((x / S.C) | 0)] || 0; }
// media sull'impronta dell'edificio
function pollOf(b) {
  const D = dimsOf(b);
  let s = 0, n = 0;
  for (let dy = 0; dy < D.h; dy++) for (let dx = 0; dx < D.w; dx++) { const x = b.ax + dx, y = b.ay + dy; if (inMap(x, y)) { s += pollAt(x, y); n++; } }
  return n ? s / n : 0;
}
function greenOf(b) { const D = dimsOf(b); return greenAt(Math.min(game.size - 1, b.ax + (D.w >> 1)), Math.min(game.size - 1, b.ay + (D.h >> 1))); }
// livello per le parole e i colori: 0 pulita, 1 un po', 2 inquinata, 3 molto
function pollLevel(p) { return p < 0.15 ? 0 : p < 0.35 ? 1 : p < 0.6 ? 2 : 3; }
const POLL_WORDS = ['Aria pulita', 'Un po\' inquinata', 'Inquinata', 'Molto inquinata'];
// effetti
function pollHappy(h, why) {
  const p = pollOf(h);
  if (p >= POLL.happyFrom) why.pollution = -Math.min(POLL.happyMax, Math.max(1, Math.round((p - POLL.happyFrom * 0.6) * POLL.happyMul)));
  else if (p < POLL.clean && (game.population || 0) >= POLL.cleanPop && greenOf(h) >= POLL.cleanGreen) why.cleanAir = POLL.cleanHappy;
}
function pollSick(h) { return POLL.sick + POLL.sick * Math.min(1, pollOf(h)); }        // 0,8 con aria pulita, fino a 1,6
function pollCrop(f) { return 1 - POLL.crop * Math.min(1, pollOf(f)); }                // i campi crescono meno vicino alle fabbriche
function pollTourism(b) { return 1 - POLL.tourism * Math.min(1, pollOf(b)); }
// città: quanti abitanti respirano aria inquinata
function pollCity() {
  let n = 0, bad = 0, sum = 0;
  for (const h of game.buildings.values()) if (isHome(h) && h.residents > 0) { const p = pollOf(h); n += h.residents; sum += p * h.residents; if (p >= 0.15) bad += h.residents; }
  return { n, bad, avg: n ? sum / n : 0 };
}
// pannello degli edifici che sporcano
function pollPanelNote(box, b) {
  if (!POLL_SRC[b.kind] || POLL_SRC[b.kind] < 0.25) return;
  const f = lawFx('smog');
  box.appendChild(el('div', 'pnote', TR('Inquina l\'aria intorno: le case vicine sono meno felici e si ammalano di più, i campi crescono meno. Gli alberi e i parchi la puliscono.') +
    (f < 1 ? ' ' + TR('Con i filtri antismog inquina la metà.') : '')));
}
Object.assign(HAPPY_LABELS, { pollution: 'Aria inquinata', cleanAir: 'Aria pulita (alberi vicini)' });
