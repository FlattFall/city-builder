// ---------- Eventi brutti (0.56.0, 23/12, l'utente: "facciamo eventi brutti") ----------
// Ogni tanto, da EVENTS.minPop abitanti, succede qualcosa di brutto (uno alla volta, ogni 25-40 minuti di gioco):
//  terremoto : la città trema; intorno a un punto alcuni edifici si danneggiano (polvere, poi crepe e macerie)
//  alluvione : prima l'allerta (EVENTS.flood.warn s), poi l'acqua esce su un pezzo di terra bassa vicino a fiumi,
//              laghi o mare e danneggia gli edifici che tocca; più probabile con la pioggia o il temporale
//  blackout  : una sottostazione (se non ce ne sono, una centrale) si guasta: la sua zona resta senza corrente
//  siccità   : estate soprattutto, mai d'inverno: i pozzi danno meno acqua e i campi rendono meno
//  epidemia  : inverno soprattutto: ci si ammala tre volte di più (ospedali, cliniche e farmacie aiutano)
// Edificio danneggiato: b.dmg = { t (secondi che mancano), c (causa), e (numero dell'evento) }, salvato con l'edificio.
// Non lavora (staffOf 0: niente produzione, corrente, acqua), la sottostazione non passa corrente (substationWorks),
// la casa è scontenta (felicità `damaged`). Si ripara da solo in EVENTS.repair s (il doppio più in fretta con una caserma
// dei pompieri che lo copre) o subito pagando EVENTS.repairCost del costo (pannello o scheda).
// Disegno: l'edificio impolverato e crepato (tela fatta una volta, come quelli in fiamme: drawDamagedSprite), macerie e
// nastro bianco e rosso sui lati davanti (drawDamage); l'acqua dell'alluvione sopra i tile (drawFloodTile); la città che
// trema col terremoto (drawFrame avvolta). Scheda in alto a sinistra (#event-card, sotto quella delle manifestazioni).
// Si spengono nelle Opzioni ("Eventi brutti"); nelle prove window.__noEvents.
const EVENTS = {
  minPop: 150,
  first: [900, 1500],       // secondi di gioco prima del primo (contano solo da minPop abitanti)
  gap: [1500, 2400],        // tra la fine di un evento e il prossimo
  repair: 240,              // secondi per ripararsi da soli
  repairCost: 0.2,          // riparare subito: parte del costo dell'edificio (almeno 150 €)
  happy: -12,               // casa danneggiata
  quake: { shake: 5, minR: 7, maxR: 15, max: 30 },
  flood: { warn: 30, rise: 20, peak: 60, fall: 40, R: 7, reach: 4, maxElev: 2 },
  drought: { dur: 420, well: 0.45, crop: 0.75 },
  epidemic: { dur: 300, sick: 3 },
};
const EV_SKIP = new Set(['pole', 'pylon', 'busStop', 'tramStop']);   // troppo piccoli: non si danneggiano
const EVS = { shake: 0, shakeT: 0, card: { shape: '', mini: false, closed: 0, live: [], mode: '' }, flood: null };
const DMG_SPR = new Map();

function evOn() { return !window.__noEvents && (typeof settings === 'undefined' || settings.events !== false); }
function evRand(a) { return a[0] + Math.random() * (a[1] - a[0]); }
function evState() {
  if (!game.events) game.events = { next: evRand(EVENTS.first), cur: null, seq: 0, acc: 0 };
  return game.events;
}
function evHash(x, y, k) { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// ---------- edifici danneggiati ----------
function evCanDamage(b) {
  const D = BUILDINGS[b.kind];
  return !!D && !b.build && !b.dmg && !D.green && !D.apark && !EV_SKIP.has(b.kind);
}
function damageBuilding(b, cause, seq) {
  if (!b || b.dmg || b.build) return false;
  b.dmg = { t: EVENTS.repair, c: cause, e: seq || 0 };
  if (b.kind === 'substation' || POWER[b.kind]) game.elecVer = (game.elecVer || 0) + 1;
  return true;
}
function fixBuilding(b) {
  if (!b.dmg) return;
  delete b.dmg;
  for (const k of [...DMG_SPR.keys()]) if (Math.floor(k / 16) === b.id) DMG_SPR.delete(k);
  if (b.kind === 'substation' || POWER[b.kind]) game.elecVer = (game.elecVer || 0) + 1;
  if (typeof requestDraw === 'function') requestDraw();
}
function repairCost(b) { return Math.max(150, Math.round((BUILDINGS[b.kind].cost || 0) * EVENTS.repairCost / 10) * 10); }
// una caserma dei pompieri che copre l'edificio: si ripara il doppio più in fretta
function repairSpeed(b) { return typeof svcNearest === 'function' && svcNearest('fire', b) ? 2 : 1; }
function repairNow(b) {
  if (!b || !b.dmg) return false;
  const c = repairCost(b);
  if (game.money < c) { toast(TR('Fondi insufficienti')); return false; }
  game.money -= c; noteMoney('repairs', -c);
  fixBuilding(b);
  return true;
}
function evDamagedAll() { const out = []; for (const b of game.buildings.values()) if (b.dmg) out.push(b); return out; }
function evDamaged(E) { return (E.ids || []).map(id => game.buildings.get(id)).filter(b => b && b.dmg && b.dmg.e === E.seq); }
function repairAll(list) {
  list = list.filter(b => b.dmg);
  const tot = list.reduce((s, b) => s + repairCost(b), 0);
  if (!list.length) return false;
  if (game.money < tot) { toast(TR('Fondi insufficienti')); return false; }
  for (const b of list) repairNow(b);
  toast(TR('Riparati {n} edifici.', { n: list.length }), null, 'ok');
  return true;
}
function evDmgCause(c) { return TR({ quake: 'terremoto', flood: 'alluvione', power: 'guasto' }[c] || 'danni'); }

// ---------- ogni passo (economyUpdate) ----------
function eventsTick(dt) {
  const S = evState();
  S.acc += dt;
  if (S.acc >= 1) {   // riparazioni: una volta al secondo
    const step = S.acc; S.acc = 0;
    for (const b of game.buildings.values()) if (b.dmg) { b.dmg.t -= step * repairSpeed(b); if (b.dmg.t <= 0) fixBuilding(b); }
  }
  if (S.cur) { evCurTick(S.cur, dt); return; }
  if (!evOn() || game.population < EVENTS.minPop) return;
  S.next -= dt;
  if (S.next > 0) return;
  S.next = evRand(EVENTS.gap);
  const k = evPick();
  if (k) startEvent(k);
}
function evPick() {
  const s = typeof seasonIdx === 'function' ? seasonIdx() : 0, wx = typeof wxKind === 'function' ? wxKind() : 'clear', S = evState(), opts = [];
  opts.push(['quake', 1]);
  if (floodCandidates().length) opts.push(['flood', wx === 'rain' || wx === 'storm' ? 2.2 : 0.5]);
  if (blackoutTargets().length) opts.push(['blackout', 1]);
  if (s !== 3 && [...game.buildings.values()].some(b => b.kind === 'waterWell')) opts.push(['drought', s === 1 ? 1.6 : 0.6]);
  if (game.population >= 250) opts.push(['epidemic', s === 3 ? 1.6 : 0.6]);
  for (const o of opts) if (o[0] === S.lastKind) o[1] *= 0.3;   // di rado lo stesso due volte di fila
  let tot = opts.reduce((a, o) => a + o[1], 0), r = Math.random() * tot;
  for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
  return opts.length ? opts[0][0] : null;
}
// fa partire un evento (anche dalle prove: startEvent('quake', { x, y }))
function startEvent(kind, o = {}) {
  const S = evState();
  if (S.cur) return null;
  const E = { kind, t: 0, seq: (S.seq = (S.seq || 0) + 1) };
  const ok = kind === 'quake' ? quakeStart(E, o) : kind === 'flood' ? floodStart(E, o) : kind === 'blackout' ? blackoutStart(E, o)
    : kind === 'drought' ? Object.assign(E, { dur: EVENTS.drought.dur }) : kind === 'epidemic' ? Object.assign(E, { dur: EVENTS.epidemic.dur }) : false;
  if (!ok) return null;
  S.cur = E; S.lastKind = kind;
  if (kind === 'drought') toast(TR('Siccità! I pozzi danno meno acqua e i campi rendono meno.'), 7000);
  if (kind === 'epidemic') toast(TR('Epidemia di influenza! Ci si ammala molto di più.'), 7000);
  EVS.card.closed = 0;
  if (typeof eventCardTick === 'function') eventCardTick(true);
  return E;
}
function evCurTick(E, dt) {
  E.t += dt;
  if (E.kind === 'flood') floodTick(E);
  if (E.kind === 'drought' || E.kind === 'epidemic') { if (E.t >= E.dur) evEnd(E); return; }
  if (E.kind === 'flood' && E.t < floodTotal()) return;
  if (!evDamaged(E).length) evEnd(E);
}
function evEnd(E) {
  const S = evState();
  S.cur = null; EVS.flood = null;
  const msg = E.kind === 'drought' ? TR('La siccità è finita: i pozzi danno di nuovo tutta l\'acqua.') : E.kind === 'epidemic' ? TR('L\'epidemia è finita.')
    : E.kind === 'blackout' ? TR('Il guasto è riparato: la corrente è tornata.') : TR('Riparazioni finite: la città si è ripresa.');
  toast(msg, null, 'ok');
  if (typeof eventCardTick === 'function') eventCardTick(true);
  if (typeof requestDraw === 'function') requestDraw();
}
// effetti sulle altre parti del gioco
function evWellMul() { const E = game.events && game.events.cur; return E && E.kind === 'drought' ? EVENTS.drought.well : 1; }
function evSickMul() { const E = game.events && game.events.cur; return E && E.kind === 'epidemic' ? EVENTS.epidemic.sick : 1; }
if (typeof cropMul === 'function') {
  const cropMulNoEv = cropMul;
  cropMul = function () { const E = game.events && game.events.cur; return cropMulNoEv() * (E && E.kind === 'drought' ? EVENTS.drought.crop : 1); };
}

// ---------- terremoto ----------
function quakeStart(E, o) {
  const all = [...game.buildings.values()].filter(evCanDamage);
  if (!all.length) return false;
  let cx = o.x, cy = o.y;
  if (cx == null) { const b = all[Math.floor(Math.random() * all.length)]; cx = b.ax; cy = b.ay; }
  const Q = EVENTS.quake, R = Math.min(Q.maxR, Q.minR + game.population / 300);
  const near = all.map(b => { const D = dimsOf(b); return [b, Math.hypot(b.ax + D.w / 2 - cx, b.ay + D.h / 2 - cy)]; }).filter(e => e[1] <= R).sort((a, b) => a[1] - b[1]);
  const hit = [];
  for (const [b, d] of near) if (hit.length < Q.max && (!hit.length || Math.random() < 0.12 + 0.48 * (1 - d / R))) hit.push(b);
  if (!hit.length) return false;
  for (const b of hit) { damageBuilding(b, 'quake', E.seq); b._qd = animT + 0.15 * Math.random(); }   // nuvola di polvere (drawQuakeDust)
  Object.assign(E, { x: cx + 0.5, y: cy + 0.5, R: Math.round(R), ids: hit.map(b => b.id), n: hit.length });
  EVS.shake = Q.shake; EVS.shakeT = performance.now();
  evRumble();
  toast(TR('Terremoto! {n} edifici danneggiati.', { n: hit.length }), 7000);
  return true;
}
function evRumble() {   // brontolio lungo e basso (come il tuono, ambience.js)
  if (typeof MUSIC === 'undefined' || typeof AMB === 'undefined') return;
  const ctx = MUSIC.ctx;
  if (!AMB.ready || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.05, dur = 4.5;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = AMB.brown; f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(60, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.3, t + 0.4); g.gain.setValueAtTime(1.1, t + 2); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(AMB.wxOut); src.start(t, Math.random() * 2); src.stop(t + dur + 0.1);
}
function shakeOffset() {
  if (EVS.shake <= 0) return null;
  const s = (performance.now() - EVS.shakeT) / 1000;
  if (s >= EVS.shake) { EVS.shake = 0; return null; }
  const k = (1 - s / EVS.shake) * Math.min(1, s * 4), a = 5 * k;
  return [Math.sin(s * 47) * a + Math.sin(s * 23) * a * 0.5, Math.cos(s * 41) * a * 0.6 + Math.sin(s * 59) * a * 0.3];
}
{
  const drawFrameNoShake = drawFrame;
  drawFrame = function () {
    const o = shakeOffset();
    if (!o) { const r = drawFrameNoShake(); droughtHaze(); return r; }
    const x = cam.x, y = cam.y;
    cam.x += o[0]; cam.y += o[1];
    try { return drawFrameNoShake(); } finally { cam.x = x; cam.y = y; }
  };
}
// siccità: luce calda e polverosa su tutta la città (sale e scende piano all'inizio e alla fine)
function droughtHaze() {
  const E = game.events && game.events.cur;
  if (!E || E.kind !== 'drought' || !game.started) return;
  const k = Math.min(1, E.t / 20, (E.dur - E.t) / 20);
  if (k <= 0) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(255,205,140,${(0.22 * k).toFixed(3)})`; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}
// si ridisegna sempre mentre la città trema o c'è l'acqua dell'alluvione (anche da lontano)
if (typeof weatherAnimating === 'function') {
  const weatherAnimNoEv = weatherAnimating;
  weatherAnimating = function () { return weatherAnimNoEv() || EVS.shake > 0 || floodLevel() > 0; };
}

// ---------- alluvione ----------
function floodTotal() { const F = EVENTS.flood; return F.warn + F.rise + F.peak + F.fall; }
function floodLevel() {
  const E = game.events && game.events.cur;
  if (!E || E.kind !== 'flood') return 0;
  const F = EVENTS.flood, t = E.t - F.warn;
  if (t <= 0) return 0;
  if (t < F.rise) return t / F.rise;
  if (t < F.rise + F.peak) return 1;
  return Math.max(0, 1 - (t - F.rise - F.peak) / F.fall);
}
function floodCandidates() {
  const F = EVENTS.flood, out = [];
  const W = (x, y) => inMap(x, y) && game.map[y][x].type === T.WATER;
  for (const b of game.buildings.values()) {
    const D = BUILDINGS[b.kind];
    if (!D || D.coast || D.water || D.anyWater || b.build || EV_SKIP.has(b.kind)) continue;
    if (game.map[b.ay][b.ax].elev > F.maxElev) continue;
    let near = false;
    for (let dy = -F.reach; dy <= F.reach && !near; dy++) for (let dx = -F.reach; dx <= F.reach; dx++) if (W(b.ax + dx, b.ay + dy)) { near = true; break; }
    if (near) out.push(b);
  }
  return out;
}
// tile allagati intorno a (cx, cy): dalla riva verso la terra bassa (quota <= L), al massimo `reach` tile dall'acqua
function floodArea(cx, cy, L) {
  const N = game.size, F = EVENTS.flood, out = new Map(), q = [], seen = new Set();
  for (let y = cy - F.R - 1; y <= cy + F.R + 1; y++) for (let x = cx - F.R - 1; x <= cx + F.R + 1; x++)
    if (inMap(x, y) && game.map[y][x].type === T.WATER) { q.push([x, y, 0]); seen.add(y * N + x); }
  for (let i = 0; i < q.length; i++) {
    const [x, y, d] = q[i];
    if (d >= F.reach) continue;
    for (const D of DIRS) {
      const nx = x + D.dx, ny = y + D.dy, k = ny * N + nx;
      if (!inMap(nx, ny) || seen.has(k)) continue;
      seen.add(k);
      if (Math.hypot(nx - cx, ny - cy) > F.R * (0.7 + 0.4 * evHash(nx, ny, 7))) continue;   // bordo mosso, non un quadrato
      const t = game.map[ny][nx];
      if (t.type === T.WATER || t.elev > L || t.bridge) continue;
      out.set(k, d + 1); q.push([nx, ny, d + 1]);
    }
  }
  return out;
}
function floodStart(E, o) {
  const F = EVENTS.flood;
  let cands = floodCandidates();
  if (o.x != null) {   // dalle prove: il candidato più vicino al punto dato (così ha un nome), o il punto stesso
    const near = cands.filter(b => Math.hypot(b.ax - o.x, b.ay - o.y) <= 3).sort((a, b) => Math.hypot(a.ax - o.x, a.ay - o.y) - Math.hypot(b.ax - o.x, b.ay - o.y));
    cands = near.length ? [near[0]] : [{ ax: o.x, ay: o.y }];
  }
  for (let tries = 0; tries < 12 && cands.length; tries++) {
    const i = Math.floor(Math.random() * cands.length), c = cands[i];
    cands = cands.filter((_, j) => j !== i);
    const L = Math.max(1, Math.min(F.maxElev, game.map[c.ay][c.ax].elev));
    const A = floodArea(c.ax, c.ay, L);
    if (A.size < 6) continue;
    const tiles = []; for (const [k, d] of A) tiles.push(k, d);
    Object.assign(E, { x: c.ax + 0.5, y: c.ay + 0.5, tiles, name: c.id ? buildingName(c) : TR('questa zona'), ids: [], n: 0 });
    toast(TR('Allerta alluvione! Tra poco l\'acqua esce vicino a {b}.', { b: E.name }), 7000);
    return true;
  }
  return false;
}
function floodMap(E) {
  if (EVS.flood && EVS.flood.E === E) return EVS.flood.map;
  const m = new Map(); for (let i = 0; i + 1 < E.tiles.length; i += 2) m.set(E.tiles[i], E.tiles[i + 1]);
  EVS.flood = { E, map: m };
  return m;
}
function floodTick(E) {
  const F = EVENTS.flood;
  if (E.hit || E.t < F.warn + F.rise * 0.5) return;
  E.hit = true;
  const m = floodMap(E), N = game.size, seen = new Set();
  for (const k of m.keys()) {
    const x = k % N, y = (k - x) / N, b = game.map[y][x].building;
    if (!b || seen.has(b) || !evCanDamage(b) || BUILDINGS[b.kind].coast || BUILDINGS[b.kind].water) continue;
    seen.add(b);
    if (damageBuilding(b, 'flood', E.seq)) E.ids.push(b.id);
  }
  E.n = E.ids.length;
  toast(E.n ? TR('Alluvione! {n} edifici danneggiati.', { n: E.n }) : TR('Alluvione! Per fortuna nessun edificio danneggiato.'), 7000);
}
// acqua sopra il tile (render.js drawNode, dopo il tile; sotto gli edifici no: quelli stanno nell'acqua)
function drawFloodTile(c, x, y) {
  const E = game.events && game.events.cur;
  if (!E || E.kind !== 'flood') return;
  const lv = floodLevel();
  if (lv <= 0) return;
  const d = floodMap(E).get(y * game.size + x);
  if (d == null) return;
  // l'acqua arriva prima sui tile vicini alla riva e si allarga verso l'interno (e si ritira prima dall'interno)
  const reach = EVENTS.flood.reach, loc = Math.max(0, Math.min(1, lv * (reach + 1) - (d - 1)));
  const a = loc * Math.min(1, (reach + 1.4 - d) / 1.4);   // verso l'interno l'acqua è più bassa e più chiara
  if (a <= 0.02) return;
  const h = cornerHeights(x, y), P = (u, v, z = 0) => iso(x, y, u, v, heightIn(h, u, v) + z / STEP);
  const z = 0.4 + loc * 1.6;
  c.fillStyle = `rgba(84,128,158,${(0.78 * a).toFixed(3)})`;   // acqua un po' torbida
  c.beginPath(); const q = [P(0, 0, z), P(1, 0, z), P(1, 1, z), P(0, 1, z)];
  c.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) c.lineTo(q[i][0], q[i][1]); c.closePath(); c.fill();
  if (!DETAIL) return;
  const t = animT, s = evHash(x, y, 3);
  c.strokeStyle = `rgba(222,238,244,${(0.6 * a).toFixed(3)})`; c.lineWidth = 0.8;
  for (let k = 0; k < 2; k++) {   // increspature che scorrono
    const f = (t * 0.25 + s + k * 0.5) % 1, v = 0.15 + f * 0.7, u0 = 0.15 + 0.3 * evHash(x, y, 11 + k);
    const a0 = P(u0, v, z + 0.1), a1 = P(u0 + 0.25, v - 0.05, z + 0.1), a2 = P(u0 + 0.5, v, z + 0.1);
    c.beginPath(); c.moveTo(a0[0], a0[1]); c.quadraticCurveTo(a1[0], a1[1], a2[0], a2[1]); c.stroke();
  }
}

// ---------- blackout ----------
function blackoutTargets() {
  let ts = [...game.buildings.values()].filter(b => b.kind === 'substation' && !b.build && !b.dmg && substationWorks(b));
  if (!ts.length) ts = [...game.buildings.values()].filter(b => POWER[b.kind] && !b.build && !b.dmg && (b.power || 0) > 0);
  return ts;
}
function blackoutStart(E, o) {
  const ts = o.id ? [game.buildings.get(o.id)].filter(b => b && !b.dmg) : blackoutTargets();
  if (!ts.length) return false;
  const b = ts[Math.floor(Math.random() * ts.length)];
  damageBuilding(b, 'power', E.seq);
  Object.assign(E, { x: b.ax + 0.5, y: b.ay + 0.5, ids: [b.id], n: 1, name: buildingName(b) });
  toast(TR('Blackout! {b} è guasta: la sua zona è senza corrente.', { b: E.name }), 7000);
  return true;
}
function evNoPower() { let n = 0; for (const b of game.buildings.values()) if (isConsumer(b) && !b.build && b.powered != null && b.powered < 0.5) n++; return n; }

// ---------- disegno degli edifici danneggiati ----------
// l'edificio com'è adesso, impolverato e con le crepe, in una tela fatta una volta (come quelli in fiamme, render.js)
function drawDamagedSprite(c, x, y, b) {
  if (window.BCACHE_OFF || !b.id || game.buildings.get(b.id) !== b) return false;
  const Tm = c.getTransform(), s = Tm.a;
  if (s < 1 || s > 6.01 || Tm.b || Tm.c || s !== Math.round(s)) return false;
  const base = game.map[b.ay][b.ax].elev, key = b.id * 16 + cacheZk(s), sig = bcacheSig(b) + '|' + base;
  let e = DMG_SPR.get(key);
  if (!e || e.sig !== sig) {
    const src = bcacheRender(b, x, y, s, base);
    if (!src) return false;
    e = { cv: null, x0: src.x0, y0: src.y0, w: src.w, h: src.h, s, sig };
    if (src.w) {
      const cv = document.createElement('canvas'); cv.width = src.w; cv.height = src.h;
      const g = cv.getContext('2d');
      if ('filter' in g) { g.filter = 'grayscale(0.55) brightness(0.84) sepia(0.18)'; g.drawImage(src.cv, 0, 0); g.filter = 'none'; }
      else g.drawImage(src.cv, 0, 0);
      g.globalCompositeOperation = 'source-atop';   // polvere e crepe solo dove c'è l'edificio
      g.fillStyle = 'rgba(120,108,92,0.22)'; g.fillRect(0, 0, src.w, src.h);
      const W = src.w, H = src.h, n = 1 + Math.min(4, Math.round(W / (55 * s)));
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (let k = 0; k < n; k++) {
        let px = W * (0.18 + 0.64 * evHash(b.id, k, 1)), py = H * (0.3 + 0.3 * evHash(b.id, k, 2));
        g.strokeStyle = 'rgba(38,30,24,0.72)'; g.lineWidth = Math.max(1, s * 0.6);
        g.beginPath(); g.moveTo(px, py);
        const steps = 4 + Math.floor(evHash(b.id, k, 3) * 3);
        for (let i = 0; i < steps; i++) {
          px += (evHash(b.id, k * 9 + i, 4) - 0.5) * 7 * s; py += (3 + evHash(b.id, k * 9 + i, 5) * 4) * s;
          g.lineTo(px, py);
          if (i === 1) { const bx = px + (evHash(b.id, k, 6) - 0.5) * 9 * s, by = py + 4 * s; g.moveTo(bx, by); g.lineTo(px, py); }   // ramo della crepa
        }
        g.stroke();
      }
      for (let k = 0; k < 3; k++) {   // macchie di fuliggine e polvere
        g.fillStyle = 'rgba(70,60,50,0.1)';
        g.beginPath(); g.ellipse(W * (0.2 + 0.6 * evHash(b.id, k, 8)), H * (0.4 + 0.4 * evHash(b.id, k, 9)), 6 * s, 3.5 * s, 0, 0, Math.PI * 2); g.fill();
      }
      e.cv = cv;
    }
    if (DMG_SPR.size > 60) DMG_SPR.delete(DMG_SPR.keys().next().value);
    DMG_SPR.set(key, e);
  }
  if (e.cv) c.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s);
  return true;
}
// terremoto: nuvola di polvere che sale dall'edificio e si allarga alla base, sassi che cadono dalla facciata
const QDUST = 3.6;
function drawQuakeDust(c, b) {
  const q = (animT - b._qd) / QDUST;
  if (q >= 1) { delete b._qd; return; }
  animSeen = true;
  if (q < 0) return;
  const D = dimsOf(b), e = game.map[b.ay][b.ax].elev;
  const H = Math.max(10, Math.min(70, topHeightPx(b.ax, b.ay, true) - e * STEP));
  const P = (u, v, z) => iso(b.ax, b.ay, u, v, e + z / STEP), t = q * QDUST;
  c.save();
  // sassi e calcinacci che cadono nel primo secondo
  for (let k = 0; k < 6 + D.w * 3; k++) {
    const t0 = 0.6 * evHash(b.id, k, 50), tt = t - t0, fall = 0.55 + 0.4 * evHash(b.id, k, 51);
    if (tt < 0 || tt > fall) continue;
    const onU = k % 2 === 0, u = onU ? D.w * (0.15 + 0.7 * evHash(b.id, k, 52)) : D.w + 0.05, v = onU ? D.h + 0.05 : D.h * (0.15 + 0.7 * evHash(b.id, k, 53));
    const z0 = H * (0.4 + 0.5 * evHash(b.id, k, 54)), z = z0 * (1 - (tt / fall) * (tt / fall)), p = P(u, v, z), s = 1.2 + evHash(b.id, k, 55) * 1.4;
    c.globalAlpha = 1; c.fillStyle = k % 3 ? '#8a8174' : '#6e665b'; c.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
  }
  // nuvola bassa che si allarga intorno alla base
  const ring = 14;
  for (let k = 0; k < ring; k++) {
    const a = k / ring * Math.PI * 2 + evHash(b.id, k, 56), grow = 0.1 + Math.min(1, q * 1.6) * 0.55;
    const u = D.w / 2 + Math.cos(a) * (D.w / 2 + grow), v = D.h / 2 + Math.sin(a) * (D.h / 2 + grow), p = P(u, v, 2 + q * 3);
    c.globalAlpha = 0.5 * Math.min(1, t * 3) * (1 - q); c.fillStyle = k % 2 ? '#cbbfa8' : '#bfb29a';
    c.beginPath(); c.arc(p[0], p[1], 4 + q * 9, 0, Math.PI * 2); c.fill();
  }
  // sbuffi che salgono dalla facciata e dal tetto
  const n = 10 + D.w * D.h * 4;
  for (let k = 0; k < n; k++) {
    const del = 0.3 * evHash(b.id, k, 57), qq = (q - del) / (1 - del);
    if (qq <= 0) continue;
    const u = D.w * (0.1 + 0.85 * evHash(b.id, k, 58)), v = D.h * (0.1 + 0.85 * evHash(b.id, k, 59));
    const z = H * (0.15 + 0.85 * evHash(b.id, k, 60)) + qq * 16, p = P(u, v, z), r = (4 + 5 * evHash(b.id, k, 61)) * (0.6 + qq * 1.6);
    c.globalAlpha = 0.65 * Math.min(1, qq * 5) * (1 - qq);
    c.fillStyle = k % 3 ? '#d6cbb6' : '#b8aa92';
    c.beginPath(); c.arc(p[0] + (evHash(b.id, k, 62) - 0.5) * 12 * qq, p[1], r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
// macerie e nastro sui lati davanti (dopo l'edificio, sul suo tile più avanti)
const DMG_STONE = [{ l: '#a49c90', r: '#8c857a', t: '#c2bbb0' }, { l: '#9a8b78', r: '#82755f', t: '#b8a994' }, { l: '#8e8f92', r: '#77787b', t: '#adaeb1' }];
function drawDamage(c, b) {
  const D = dimsOf(b), e = game.map[b.ay][b.ax].elev, P = (u, v, z = 0) => iso(b.ax, b.ay, u, v, e + z / STEP);
  // macerie: mucchi di sassi lungo i lati davanti
  const piles = Math.max(2, Math.min(5, D.w + D.h - 1));
  for (let k = 0; k < piles; k++) {
    const f = (k + 0.5) / piles, onU = k % 2 === 0;
    const u = onU ? 0.25 + f * (D.w - 0.5) : D.w - 0.2, v = onU ? D.h - 0.2 : 0.25 + f * (D.h - 0.5);
    const g = P(u, v);
    c.fillStyle = 'rgba(110,98,82,0.55)'; c.beginPath(); c.ellipse(g[0], g[1], 6, 3, 0, 0, Math.PI * 2); c.fill();   // polvere a terra
    if (!DETAIL) continue;
    const st = [];
    for (let i = 0; i < 6; i++) { const du = (evHash(b.id, k * 7 + i, 20) - 0.5) * 0.18, dv = (evHash(b.id, k * 7 + i, 21) - 0.5) * 0.18, sz = 0.025 + 0.03 * evHash(b.id, k * 7 + i, 22); st.push([u + du, v + dv, sz, 1 + 2.2 * evHash(b.id, k * 7 + i, 23), DMG_STONE[i % 3]]); }
    st.sort((a, c2) => a[0] + a[1] - c2[0] - c2[1]);
    for (const [su, sv, sz, sh, col] of st) box(c, b.ax, b.ay, e, su - sz, sv - sz, su + sz, sv + sz, sh, col);
  }
  if (!DETAIL) return;
  // nastro bianco e rosso su paletti lungo i due lati davanti
  const pts = [[0.04, D.h - 0.04], [D.w - 0.04, D.h - 0.04], [D.w - 0.04, 0.04]];
  for (let s = 0; s < 2; s++) {
    const [a0, a1] = [pts[s], pts[s + 1]], len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), n = Math.max(2, Math.round(len / 0.5));
    for (let i = 0; i <= n; i++) { const f = i / n, u = a0[0] + (a1[0] - a0[0]) * f, v = a0[1] + (a1[1] - a0[1]) * f, p0 = P(u, v, 0), p1 = P(u, v, 3.6); c.strokeStyle = '#5a5e64'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
    const m = Math.max(4, Math.round(len / 0.08));
    for (let i = 0; i < m; i++) {
      const f0 = i / m, f1 = (i + 1) / m, q0 = P(a0[0] + (a1[0] - a0[0]) * f0, a0[1] + (a1[1] - a0[1]) * f0, 3.1), q1 = P(a0[0] + (a1[0] - a0[0]) * f1, a0[1] + (a1[1] - a0[1]) * f1, 3.1);
      c.strokeStyle = i % 2 ? '#f4f4f0' : '#d8332e'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(q0[0], q0[1]); c.lineTo(q1[0], q1[1]); c.stroke();
    }
  }
  // guasto alla corrente: scintille
  if (b.dmg && b.dmg.c === 'power') {
    animSeen = true;
    const t = animT;
    for (let k = 0; k < 3; k++) {
      const ph = (t * 3 + k * 0.37) % 1; if (ph > 0.35) continue;
      const u = D.w * (0.3 + 0.4 * evHash(b.id, k + Math.floor(t * 3), 30)), v = D.h * (0.3 + 0.4 * evHash(b.id, k + Math.floor(t * 3), 31)), p = P(u, v, 12 + 6 * evHash(b.id, k, 32));
      c.strokeStyle = '#fff3a0'; c.lineWidth = 1;
      c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.26 + k; c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(a) * 4, p[1] + Math.sin(a) * 4); } c.stroke();
    }
  }
}
{
  const drawBuildingOnNoDmg = drawBuildingOn;
  drawBuildingOn = function (c, x, y, b) {
    if (!b.dmg || b.build || b.fire || b._puff != null) {
      drawBuildingOnNoDmg(c, x, y, b);
      if (b.dmg && !b.build) { const D = dimsOf(b); if (x === b.ax + D.w - 1 && y === b.ay + D.h - 1) drawDamage(c, b); }
      return;
    }
    const D = dimsOf(b), last = (D.w === 1 && D.h === 1) || (x === b.ax + D.w - 1 && y === b.ay + D.h - 1);
    // terremoto appena cominciato: l'edificio è ancora intero, le crepe arrivano sotto la polvere
    if (b._qd != null && animT - b._qd < 0.8) { drawBuildingOnNoDmg(c, x, y, b); if (last) drawQuakeDust(c, b); return; }
    if (DETAIL && last && drawDamagedSprite(c, x, y, b)) { drawDamage(c, b); if (b._qd != null) drawQuakeDust(c, b); if (NIGHT.on || NIGHT.pre) nightBuilding(c, x, y, b); return; }
    drawBuildingOnNoDmg(c, x, y, b);
    if (last) { drawDamage(c, b); if (b._qd != null) drawQuakeDust(c, b); }
  };
}

// ---------- pannello dell'edificio (panel.js) ----------
function damageSection(box, b) {
  if (!b.dmg) return;
  box.appendChild(liveText('div', 'pwarn', () => b.dmg ? TR('⚠ Danneggiato ({c}): si ripara da solo tra circa {s} s.', { c: evDmgCause(b.dmg.c), s: Math.ceil(b.dmg.t / repairSpeed(b)) }) : TR('Riparato.')));
  if (repairSpeed(b) < 2) box.appendChild(el('div', 'pnote', TR('Con una caserma dei pompieri vicina si ripara il doppio più in fretta.')));
  const btn = el('button', 'pupgrade', TR('Ripara subito ({m})', { m: money(repairCost(b)) }));
  btn.addEventListener('click', () => { if (repairNow(b) && typeof renderPanel === 'function') renderPanel(); });
  box.appendChild(btn);
}

// ---------- scheda in alto a sinistra ----------
function evIcon(kind, size) {
  const cv = document.createElement('canvas'), s = size / 24;
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d'); c.setTransform(s, 0, 0, s, 12 * s, 10 * s);
  drawStatusIcon(c, { quake: 'quake', flood: 'flood', blackout: 'noPower', drought: 'drought', epidemic: 'sick' }[kind] || 'damaged', 0, 0);
  return cv;
}
function evTitle(E) {
  if (E.kind === 'flood') return E.t < EVENTS.flood.warn ? TR('Allerta alluvione') : TR('Alluvione!');
  return TR({ quake: 'Terremoto!', blackout: 'Blackout!', drought: 'Siccità', epidemic: 'Epidemia di influenza' }[E.kind]);
}
function evMinutes(s) { return s < 60 ? TR('meno di un minuto') : TR('circa {m} minuti', { m: Math.ceil(s / 60) }); }
function evRealSec(s) { return s / Math.max(1, game.speed || 1); }
function evDetail(E) {
  const dm = evDamaged(E).length;
  if (E.kind === 'drought') return TR('I pozzi danno il {p}% dell\'acqua e i campi rendono meno. Il depuratore (acqua di mare) non ne risente. Finisce tra {t}.', { p: Math.round(EVENTS.drought.well * 100), t: evMinutes(evRealSec(E.dur - E.t)) });
  if (E.kind === 'epidemic') return TR('Ci si ammala {n} volte di più: ospedali, cliniche e farmacie vicine aiutano. Finisce tra {t}.', { n: EVENTS.epidemic.sick, t: evMinutes(evRealSec(E.dur - E.t)) });
  if (E.kind === 'flood' && E.t < EVENTS.flood.warn) return TR('Tra {s} secondi l\'acqua esce vicino a {b}: gli edifici sulla terra bassa vicino all\'acqua si danneggeranno.', { s: Math.ceil(evRealSec(EVENTS.flood.warn - E.t)), b: E.name });
  if (E.kind === 'blackout') return dm ? TR('{b} è guasta: {n} edifici senza corrente.', { b: E.name, n: evNoPower() }) : TR('Riparata.');
  if (E.kind === 'flood' && !E.hit) return TR('L\'acqua sta salendo...');
  return dm ? TR('{n} edifici danneggiati: non lavorano e le case sono scontente.', { n: dm }) : TR('Riparato.');
}
function eventCardTick(force) {
  const box = document.getElementById('event-card');
  if (!box) return;
  const S = game.events, E = S && S.cur;
  const show = E && game.started && EVS.card.closed !== E.seq && !(typeof menuIsOpen === 'function' && menuIsOpen());
  if (!show) {
    if (!box.hidden) { box.hidden = true; document.body.classList.remove('event-open'); }
    EVS.card.shape = '';
    return;
  }
  if (EVS.card.mode !== E.seq) { EVS.card.mode = E.seq; EVS.card.mini = window.matchMedia && matchMedia('(max-width: 820px), (max-height: 520px)').matches; }
  const dm = evDamaged(E).length;
  const shape = [E.seq, evTitle(E), dm > 0, EVS.card.mini, LANG].join('|');
  if (force || shape !== EVS.card.shape) { EVS.card.shape = shape; renderEventCard(box, E); }
  else for (const f of EVS.card.live) f();
  box.hidden = false;
  document.body.classList.add('event-open');
  // posto: sotto la scheda delle manifestazioni se c'è; in basso con il tutorial o una mappa a colori
  const pr = document.getElementById('protest'), prOn = pr && !pr.hidden;
  const low = document.body.classList.contains('tut-open') || document.body.classList.contains('mapview');
  if (low) { box.style.top = 'auto'; box.style.bottom = (prOn ? pr.offsetHeight + 128 : 120) + 'px'; }
  else { box.style.bottom = ''; box.style.top = prOn ? (pr.getBoundingClientRect().bottom + 8) + 'px' : ''; }
}
function renderEventCard(box, E) {
  box.innerHTML = '';
  box.className = 'ev-' + E.kind + (EVS.card.mini ? ' mini' : '');
  const live = EVS.card.live = [];
  const L = (tag, cls, fn) => { const e = el(tag, cls, fn()); live.push(() => { const t = fn(); if (e.textContent !== t) e.textContent = t; }); return e; };
  if (EVS.card.mini) {
    box.appendChild(evIcon(E.kind, 22));
    box.appendChild(L('span', 'ev-mini', () => evTitle(E)));
    box.title = TR('Clicca per aprire');
    box.onclick = () => { EVS.card.mini = false; eventCardTick(true); };
    return;
  }
  box.onclick = null; box.title = '';
  const head = el('div', 'ev-head');
  head.appendChild(evIcon(E.kind, 30));
  head.appendChild(el('b', null, evTitle(E)));
  const mini = el('button', 'ev-btn-s', '−'); mini.title = TR('Rimpicciolisci');
  mini.addEventListener('click', e => { e.stopPropagation(); EVS.card.mini = true; eventCardTick(true); });
  const x = el('button', 'ev-btn-s', '✕'); x.title = TR('Chiudi');
  x.addEventListener('click', e => { e.stopPropagation(); EVS.card.closed = E.seq; eventCardTick(true); });
  head.append(mini, x);
  box.appendChild(head);
  box.appendChild(L('div', 'ev-detail', () => evDetail(E)));
  const timed = E.kind === 'drought' || E.kind === 'epidemic' || (E.kind === 'flood' && E.t < EVENTS.flood.warn);
  if (timed) {
    const bar = el('div', 'ev-bar'), fill = el('div', 'ev-fill'); bar.appendChild(fill); box.appendChild(bar);
    const upd = () => { const tot = E.kind === 'flood' ? EVENTS.flood.warn : E.dur; fill.style.width = Math.round(Math.max(0, 1 - E.t / tot) * 100) + '%'; };
    upd(); live.push(upd);
  }
  if (E.kind !== 'drought' && E.kind !== 'epidemic' && !(E.kind === 'flood' && E.t < EVENTS.flood.warn)) {
    box.appendChild(L('div', 'ev-time', () => {
      const d = evDamaged(E); if (!d.length) return '';
      const s = Math.max(...d.map(b => b.dmg.t / repairSpeed(b)));
      return d.length === 1 ? TR('Si ripara da solo in {t} (il doppio più in fretta vicino a una caserma dei pompieri), oppure subito pagando.', { t: evMinutes(evRealSec(s)) })
        : TR('Si riparano da soli in {t} (il doppio più in fretta vicino a una caserma dei pompieri), oppure subito pagando.', { t: evMinutes(evRealSec(s)) });
    }));
  }
  const tip = { blackout: 'Con due sottostazioni o una centrale sulla stessa rete la corrente non si ferma del tutto.', drought: 'Un depuratore sul mare non sente la siccità.', epidemic: 'Gli ospedali mandano le ambulanze: costruiscine vicino alle case.', flood: 'Gli edifici sulla terra bassa vicino all\'acqua sono quelli a rischio: costruisci un po\' più in alto.', quake: 'Le caserme dei pompieri aiutano a riparare.' }[E.kind];
  if (tip) box.appendChild(el('div', 'ev-tip', TR(tip)));
  const btns = el('div', 'ev-btns');
  if (E.x != null) { const go = el('button', 'ev-btn', TR('Vai a vedere')); go.addEventListener('click', e => { e.stopPropagation(); if (typeof protestLook === 'function') protestLook(E.x, E.y); requestDraw(); }); btns.appendChild(go); }
  if (evDamaged(E).length) {
    const fix = el('button', 'ev-btn ev-fix', '');
    const upd = () => { const d = evDamaged(E); fix.textContent = TR('Ripara tutto ({m})', { m: money(d.reduce((s, b) => s + repairCost(b), 0)) }); fix.disabled = !d.length; };
    upd(); live.push(upd);
    fix.addEventListener('click', e => { e.stopPropagation(); repairAll(evDamaged(E)); eventCardTick(true); });
    btns.appendChild(fix);
  }
  if (btns.children.length) box.appendChild(btns);
}
setInterval(() => { try { eventCardTick(); } catch (e) { /* riprova tra mezzo secondo */ } }, 500);

// ---------- icone (render.js STATUS_SYMBOLS) ----------
Object.assign(STATUS_TITLE, { damaged: 'Danneggiato' });
Object.assign(STATUS_COLORS, { damaged: '#8a6a4c', quake: '#9a5a2e', flood: '#2f6fb0', drought: '#d9902a' });
Object.assign(STATUS_SYMBOLS, {
  damaged(c, x, y, k, sh) {   // casa con la crepa
    c.fillStyle = k;
    c.beginPath(); c.moveTo(x - 4, y + 4); c.lineTo(x - 4, y - 0.6); c.lineTo(x, y - 4.4); c.lineTo(x + 4, y - 0.6); c.lineTo(x + 4, y + 4); c.closePath(); c.fill();
    if (!sh) { c.strokeStyle = STATUS_COLORS.damaged; c.lineWidth = 1.1; c.lineJoin = 'miter'; c.beginPath(); c.moveTo(x + 0.7, y - 3.3); c.lineTo(x - 1, y - 0.9); c.lineTo(x + 1, y + 0.8); c.lineTo(x - 0.6, y + 2.5); c.lineTo(x + 0.3, y + 4.1); c.stroke(); }
  },
  quake(c, x, y, k) {   // sismografo
    c.strokeStyle = k; c.lineWidth = 1.4; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 5, y + 0.5); c.lineTo(x - 3, y + 0.5); c.lineTo(x - 2, y - 3); c.lineTo(x - 0.6, y + 4); c.lineTo(x + 0.8, y - 4.5); c.lineTo(x + 2.2, y + 3); c.lineTo(x + 3.2, y + 0.5); c.lineTo(x + 5, y + 0.5); c.stroke();
  },
  flood(c, x, y, k, sh) {   // tetto che spunta dalle onde
    c.fillStyle = k;
    c.beginPath(); c.moveTo(x - 3.2, y - 0.4); c.lineTo(x, y - 4.2); c.lineTo(x + 3.2, y - 0.4); c.closePath(); c.fill();
    c.fillRect(x - 2.4, y - 0.6, 4.8, 1.6);
    c.strokeStyle = k; c.lineWidth = 1.2; c.lineCap = 'round';
    for (const dy of [2, 4.2]) { c.beginPath(); c.moveTo(x - 4.6, y + dy); for (let i = 0; i < 4; i++) c.quadraticCurveTo(x - 3.45 + i * 2.3, y + dy - 1.2, x - 2.3 + i * 2.3, y + dy); c.stroke(); }
  },
  drought(c, x, y, k, sh) {   // sole e terra spaccata
    c.fillStyle = k; c.beginPath(); c.arc(x, y - 1.6, 2.2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = k; c.lineWidth = 1; c.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(x + Math.cos(a) * 3, y - 1.6 + Math.sin(a) * 3); c.lineTo(x + Math.cos(a) * 4.2, y - 1.6 + Math.sin(a) * 4.2); c.stroke(); }
    c.beginPath(); c.moveTo(x - 4.5, y + 4); c.lineTo(x - 2, y + 3.2); c.lineTo(x - 1, y + 4.4); c.moveTo(x + 0.6, y + 3.4); c.lineTo(x + 2.4, y + 4.4); c.lineTo(x + 4.5, y + 3.6); c.stroke();
  },
});

try { ICONS.events = evIcon('quake', 48).toDataURL(); } catch (e) { /* niente icona */ }

// ---------- salvataggio ----------
function eventsSave() {
  const S = game.events;
  if (!S) return undefined;
  const E = S.cur;
  return { next: Math.round(S.next), seq: S.seq || 0, last: S.lastKind, cur: E ? Object.assign({}, E) : null };
}
function eventsLoad(d) {
  game.events = null; EVS.flood = null; EVS.shake = 0;
  if (!d) return;
  const S = evState();
  S.next = typeof d.next === 'number' ? d.next : S.next; S.seq = d.seq || 0; S.lastKind = d.last;
  if (d.cur && d.cur.kind) S.cur = d.cur;
}
