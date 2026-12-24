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
// Disegno (rifatto in 0.57.0, vedi i commenti sopra "terremoto" e "alluvione"): l'edificio impolverato e crepato (tela
// fatta una volta, come quelli in fiamme: drawDamagedSprite), macerie e nastro bianco e rosso sui lati davanti
// (drawDamage); l'onda del terremoto che si allarga, gli edifici che sobbalzano, la crepa nel terreno; l'acqua
// dell'alluvione che sale dal fiume e copre la terra (drawFloodTile), anche dentro i lotti degli edifici.
// Scheda in alto a sinistra (#event-card, sotto quella delle manifestazioni).
// Si spengono nelle Opzioni ("Eventi brutti"); nelle prove window.__noEvents.
const EVENTS = {
  minPop: 150,
  first: [900, 1500],       // secondi di gioco prima del primo (contano solo da minPop abitanti)
  gap: [1500, 2400],        // tra la fine di un evento e il prossimo
  repair: 240,              // secondi per ripararsi da soli
  repairCost: 0.2,          // riparare subito: parte del costo dell'edificio (almeno 150 €)
  happy: -12,               // casa danneggiata
  quake: { shake: 6, minR: 7, maxR: 15, max: 30 },
  // depth = quanto sale l'acqua sopra la riva (livelli), mud = secondi di fango dopo che si è ritirata
  flood: { warn: 30, rise: 20, peak: 60, fall: 40, R: 7, reach: 5, maxElev: 2, depth: 0.6, mud: 80 },
  drought: { dur: 420, well: 0.45, crop: 0.75 },
  epidemic: { dur: 300, sick: 3 },
};
const EV_SKIP = new Set(['pole', 'pylon', 'busStop', 'tramStop']);   // troppo piccoli: non si danneggiano
// stato del disegno (non si salva): fl = alluvione (floodBuild), q = onda del terremoto, cr = crepe nel terreno, snd = rumore dell'acqua
const EVS = { shake: 0, shakeT: 0, shakeA: 1, card: { shape: '', mini: false, closed: 0, live: [], mode: '' }, fl: null, q: null, cr: null, snd: null };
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
  // il fango dell'alluvione resta ancora un po' dopo la fine dell'evento
  if (EVS.fl && EVS.fl.E !== S.cur) { EVS.fl.E.t += dt; if (EVS.fl.map0 !== game.map || EVS.fl.E.t > floodTotal() + EVENTS.flood.mud) EVS.fl = null; else floodNow(EVS.fl); }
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
  if (E.kind === 'flood') { floodTick(E); if (EVS.fl && EVS.fl.E === E) floodNow(EVS.fl); }
  if (E.kind === 'quake') quakeTick(E);
  if (E.kind === 'drought' || E.kind === 'epidemic') { if (E.t >= E.dur) evEnd(E); return; }
  if (E.kind === 'flood' && E.t < floodTotal()) return;
  if (!evDamaged(E).length) evEnd(E);
}
function evEnd(E) {
  const S = evState();
  S.cur = null;   // (EVS.fl resta: il fango dell'alluvione si asciuga piano, eventsTick)
  const msg = E.kind === 'drought' ? TR('La siccità è finita: i pozzi danno di nuovo tutta l\'acqua.') : E.kind === 'epidemic' ? TR('L\'epidemia è finita.')
    : E.kind === 'blackout' ? TR('Il guasto è riparato: la corrente è tornata.') : TR('Riparazioni finite: la città si è ripresa.');
  toast(msg, null, 'ok');
  if (typeof eventCardTick === 'function') eventCardTick(true);
  if (typeof requestDraw === 'function') requestDraw();
}
// effetti sulle altre parti del gioco
function evWellMul() { const E = game.events && game.events.cur; return E && E.kind === 'drought' ? (typeof rsWellMul === 'function' ? rsWellMul(EVENTS.drought.well) : EVENTS.drought.well) : 1; }   // centro di ricerca geologica: i pozzi perdono la metà (research.js)
function evSickMul() { const E = game.events && game.events.cur; return E && E.kind === 'epidemic' ? EVENTS.epidemic.sick : 1; }
if (typeof cropMul === 'function') {
  const cropMulNoEv = cropMul;
  cropMul = function () { const E = game.events && game.events.cur; return cropMulNoEv() * (E && E.kind === 'drought' ? EVENTS.drought.crop : 1); };
}

// ---------- terremoto ----------
// 0.57.0 (l'utente: "falle più fighe, più realistiche"): la scossa parte dall'epicentro e si ALLARGA (QUAKE.speed tile al
// secondo): ogni edificio sobbalza quando l'onda gli arriva e quelli colpiti si rompono in quel momento (polvere e
// calcinacci), a terra corre un anello di polvere, nel terreno si apre una crepa lunga con i suoi rami (quakeCracks,
// resta finché non è tutto riparato), sopra la zona resta un polverone per qualche secondo. La città trema con il
// tremito fitto delle prime onde, poi la scossa forte che ondeggia, e dopo 8-12 secondi una scossa di assestamento.
// La gente per strada scappa di corsa; ogni tanto in uno degli edifici colpiti scoppia un incendio (fuga di gas).
const QUAKE = { speed: 7, crack: 5, after: [8, 12], haze: 11, fire: 0.35 };
function quakeStart(E, o) {
  const all = [...game.buildings.values()].filter(evCanDamage);
  if (!all.length) return false;
  let cx = o.x, cy = o.y;
  if (cx == null) { const b = all[Math.floor(Math.random() * all.length)]; cx = b.ax; cy = b.ay; }
  const Q = EVENTS.quake, R = Math.min(Q.maxR, Q.minR + game.population / 300);
  const near = all.map(b => { const D = dimsOf(b); return [b, Math.hypot(b.ax + D.w / 2 - cx - 0.5, b.ay + D.h / 2 - cy - 0.5)]; }).filter(e => e[1] <= R).sort((a, b) => a[1] - b[1]);
  const hit = [];
  const gk = typeof rsQuakeMul === 'function' ? rsQuakeMul() : 1;   // centro di ricerca geologica: allarme in tempo, meno edifici danneggiati (research.js)
  if (gk < 1) E.geo = 1;
  for (const e of near) if (hit.length < Q.max && (!hit.length || Math.random() < (0.12 + 0.48 * (1 - e[1] / R)) * gk)) hit.push(e);
  if (!hit.length) return false;
  const t0 = animT;
  for (const [b, d] of hit) {
    damageBuilding(b, 'quake', E.seq);
    b.dmg.k = Math.round(Math.max(0, Math.min(1, 1.1 - d / R - 0.3 * Math.random())) * 10) / 10;   // quanto è grave (più vicino all'epicentro = peggio)
    b._qd = t0 + d / QUAKE.speed + 0.08 * Math.random();   // la polvere parte quando arriva l'onda (drawQuakeDust)
  }
  Object.assign(E, { x: cx + 0.5, y: cy + 0.5, R: Math.round(R), ids: hit.map(e => e[0].id), n: hit.length, sd: Math.floor(Math.random() * 1e6) });
  EVS.q = { E, R, t0, t1: null, after: t0 + evRand(QUAKE.after), map0: game.map };
  evShake(Q.shake, 1);
  evRumble(5.2, 1.35);
  for (let k = 0; k < Math.min(6, hit.length); k++) evCrash(0.25 + hit[k][1] / QUAKE.speed + 0.2 * Math.random());
  // la gente per strada scappa di corsa
  if (typeof peds !== 'undefined') for (const p of peds) {
    const a = p.pts && p.pts[p.seg];
    if (a && !p.march && !p.apw && !p._run && Math.hypot(a[0] - E.x, a[1] - E.y) <= R * 1.25) { p._run = true; p.speed *= 2.1; }
  }
  // ogni tanto una fuga di gas: dopo qualche secondo un incendio in uno degli edifici colpiti
  if (hit.length >= 3 && Math.random() < QUAKE.fire && typeof igniteBuilding === 'function' && typeof FIRE !== 'undefined' && game.population >= FIRE.minPop) {
    E.fire = hit[Math.floor(Math.random() * hit.length)][0].id; E.fireAt = 4 + Math.random() * 3;
  }
  toast(TR('Terremoto! {n} edifici danneggiati.', { n: hit.length }), 7000);
  return true;
}
function quakeTick(E) {
  if (!E.fire || E.t < E.fireAt) return;
  const b = game.buildings.get(E.fire);
  E.fire = 0;
  if (b && b.dmg && !b.fire) igniteBuilding(b);
}
function evAudio() {
  if (typeof MUSIC === 'undefined' || typeof AMB === 'undefined') return null;
  const ctx = MUSIC.ctx;
  return AMB.ready && ctx && ctx.state === 'running' ? ctx : null;
}
function evRumble(dur = 4.5, vol = 1.3) {   // brontolio lungo e basso (come il tuono, ambience.js)
  const ctx = evAudio();
  if (!ctx) return;
  const t = ctx.currentTime + 0.05;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = AMB.brown; f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(55, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 0.35, t + 0.25); g.gain.linearRampToValueAtTime(vol, t + Math.min(1, dur * 0.25)); g.gain.setValueAtTime(vol * 0.85, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(AMB.wxOut); src.start(t, Math.random() * 2); src.stop(t + dur + 0.1);
}
function evCrash(delay) {   // un muro che cede: colpo sordo e calcinacci
  const ctx = evAudio();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  for (const [buf, type, fr, vol, dur] of [[AMB.brown, 'lowpass', 220, 0.9, 0.55], [AMB.white, 'bandpass', 900 + Math.random() * 900, 0.22, 0.4]]) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = fr; f.Q.value = 0.7;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(AMB.wxOut); src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
  }
}
function evShake(dur, amp) { EVS.shake = dur; EVS.shakeT = performance.now(); EVS.shakeA = amp; }
function shakeOffset() {
  if (EVS.shake <= 0) return null;
  const s = (performance.now() - EVS.shakeT) / 1000, D = EVS.shake;
  if (s >= D || s < 0) { EVS.shake = 0; return null; }
  // il tremito fitto e leggero delle prime onde, poi la scossa forte che ondeggia, poi si spegne piano
  const A = EVS.shakeA || 1, big = A >= 0.9;
  const pre = Math.min(1, s / 0.12) * 0.2, main = big ? Math.max(0, Math.min(1, (s - 0.55) / 0.3)) : 1;
  const dec = Math.pow(Math.max(0, 1 - s / D), 1.25), a = 7 * A * dec;
  const jx = Math.sin(s * 61) * 0.55 + Math.sin(s * 37 + 2) * 0.35, jy = Math.cos(s * 53) * 0.45 + Math.sin(s * 29) * 0.3;   // tremito
  const wx = Math.sin(s * 17 + 1) * 0.85 + Math.sin(s * 9.5) * 0.5, wy = Math.sin(s * 13) * 0.5 + Math.cos(s * 7.5) * 0.3;   // ondeggiare
  return [a * (jx * (pre + main * 0.45) + wx * main * (0.8 + 0.2 * Math.sin(s * 2.3))), a * (jy * (pre + main * 0.45) + wy * main * 0.75)];
}
// sobbalzo di un edificio quando gli arriva l'onda (drawBuildingOn): spostamento in pixel interi del mondo
function quakeJolt(b) {
  const Q = EVS.q;
  if (!Q) return null;
  const D = dimsOf(b), d = Math.hypot(b.ax + D.w / 2 - Q.E.x, b.ay + D.h / 2 - Q.E.y), far = Q.R * 1.4;
  if (d > far) return null;
  let tau = animT - Q.t0 - d / QUAKE.speed, amp = 1;
  if (Q.t1 != null && animT - Q.t1 - d / QUAKE.speed >= 0) { tau = animT - Q.t1 - d / QUAKE.speed; amp = 0.55; }
  if (tau < 0 || tau > 2.6) return null;
  animSeen = true;
  const k = (tau < 0.1 ? tau / 0.1 : Math.exp(-(tau - 0.1) * 1.5)) * amp * (1.15 - 0.45 * d / far);
  const dx = Math.round(Math.sin(tau * 46 + b.id * 1.7) * 1.45 * k), dy = Math.round(Math.cos(tau * 39 + b.id) * 1.05 * k - (tau < 0.22 ? 1.1 * k : 0));
  return dx || dy ? [dx, dy] : null;
}
// la crepa nel terreno: dall'epicentro nei due sensi, a zig-zag, con qualche ramo. tile -> [[u0, v0, u1, v1, largo, distanza]]
function quakeCracks(E) {
  let s = ((E.sd || E.seq * 7919 + 13) >>> 0) || 1;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const N = game.size, m = new Map(), R = E.R || 8, len = Math.min(8.5, 3 + R * 0.45), a0 = rnd() * Math.PI, st = 0.4;
  const walk = (x, y, dir, n, w, d0) => {
    let a = dir;
    for (let i = 0; i < n; i++) {
      a = a * 0.72 + dir * 0.28 + (rnd() - 0.5) * 1.1;
      const nx = x + Math.cos(a) * st, ny = y + Math.sin(a) * st, tx = Math.floor((x + nx) / 2), ty = Math.floor((y + ny) / 2);
      if (!inMap(tx, ty)) return;
      const k = ty * N + tx; let L = m.get(k); if (!L) m.set(k, L = []);
      L.push([x - tx, y - ty, nx - tx, ny - ty, w * (1 - 0.65 * i / n), d0 + i * st]);
      if (w > 1 && i > 1 && rnd() < 0.2) walk(nx, ny, a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6), 3 + Math.floor(rnd() * 4), 0.75, d0 + i * st);
      x = nx; y = ny;
    }
  };
  const n = Math.round(len / st);
  walk(E.x, E.y, a0, n, 1.9, 0); walk(E.x, E.y, a0 + Math.PI, n, 1.9, 0);
  return m;
}
function drawQuakeTile(c, x, y) {
  const C = EVS.cr, L = C && C.map.get(y * game.size + x);
  if (!L || !DETAIL) return;
  const t = game.map[y][x];
  if (t.type === T.WATER || t.type === T.FOREST || t.tree || t.bridge) return;
  const Q = EVS.q && EVS.q.E === C.E ? EVS.q : null, vis = Q ? (animT - Q.t0 - 0.25) * QUAKE.crack : 99;
  if (vis <= 0) return;
  const h = cornerHeights(x, y), P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
  c.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (const [u0, v0, u1, v1, w, d] of L) {
      if (d > vis) continue;
      const a = P(u0, v0), b = P(u1, v1);
      if (!pass) { c.strokeStyle = 'rgba(104,78,50,0.6)'; c.lineWidth = w * 0.6 + 0.7; c.beginPath(); c.moveTo(a[0], a[1] + 0.2); c.lineTo(b[0], b[1] + 0.2); c.stroke(); }   // la terra smossa ai bordi
      else { c.strokeStyle = 'rgba(22,17,12,0.92)'; c.lineWidth = Math.max(0.4, w * 0.4); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }   // il buio dentro
    }
  }
  c.lineCap = 'butt';
}
// sopra tutto, dopo il fotogramma: il polverone sulla zona e l'anello di polvere dell'onda che si allarga
function quakeOverlay() {
  const Q = EVS.q;
  if (!Q) return;
  if (Q.map0 !== game.map) { EVS.q = null; return; }
  const T = animT - Q.t0;
  if (Q.t1 == null && animT >= Q.after && game.started) {   // scossa di assestamento
    Q.t1 = animT;
    evShake(1.9, 0.42); evRumble(2.2, 0.8);
    toast(TR('Scossa di assestamento!'), 3500);
  }
  if (T < 0 || T > Math.max(QUAKE.haze, (Q.t1 == null ? Q.after - Q.t0 : Q.t1 - Q.t0) + 4)) { EVS.q = null; return; }
  if (zoomLevel() < 1) return;
  const E = Q.E, ex = Math.floor(E.x), ey = Math.floor(E.y), e = inMap(ex, ey) ? game.map[ey][ex].elev : 1, z = zoomLevel();
  const c0 = iso(0, 0, E.x, E.y, e), far = Q.R * 1.5;
  animSeen = true;
  ctx.save(); ctx.setTransform(z, 0, 0, z, Math.round(cam.x), Math.round(cam.y));
  const hz = Math.min(1, T / 1.6) * Math.max(0, 1 - T / QUAKE.haze);
  if (hz > 0.01) {   // polverone
    const rx = Q.R * TW / 2 * 1.15;
    ctx.save(); ctx.translate(c0[0], c0[1] - 6); ctx.scale(1, 0.55);
    const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, `rgba(198,184,156,${(0.3 * hz).toFixed(3)})`); g.addColorStop(0.6, `rgba(198,184,156,${(0.16 * hz).toFixed(3)})`); g.addColorStop(1, 'rgba(198,184,156,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const [tw, amp] of [[Q.t0, 1], [Q.t1, 0.5]]) {   // l'onda: sbuffi di polvere a terra lungo un cerchio che si allarga
    if (tw == null) continue;
    const r = (animT - tw) * QUAKE.speed, fade = (1 - r / far) * amp;
    if (r <= 0.2 || fade <= 0.02) continue;
    const n = 44;
    for (let k = 0; k < n; k++) {
      const a = (k + evHash(k, E.seq, 3)) / n * Math.PI * 2, rr = r - 0.9 * evHash(k, E.seq, 4), p = iso(0, 0, E.x + Math.cos(a) * rr, E.y + Math.sin(a) * rr, e);
      ctx.globalAlpha = 0.34 * fade; ctx.fillStyle = k % 3 ? '#d9cdb4' : '#c3b598';
      ctx.beginPath(); ctx.ellipse(p[0], p[1] - 1.5, 3 + 3.5 * evHash(k, E.seq, 5), 1.6 + 1.6 * evHash(k, E.seq, 6), 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 0.3 * fade; ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let k = 0; k <= 48; k++) { const a = k / 48 * Math.PI * 2, p = iso(0, 0, E.x + Math.cos(a) * r, E.y + Math.sin(a) * r, e); if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
    ctx.stroke();
  }
  ctx.restore();
}
// prima di ogni fotogramma: lo stato del disegno degli eventi
function evFrame() {
  if (!game.map) { EVS.fl = EVS.cr = null; return; }
  const S = game.events, E = S && S.cur;
  const X = floodFx();
  if (X) floodNow(X);
  if (E && E.kind === 'quake') { if (!EVS.cr || EVS.cr.E !== E) EVS.cr = { E, map: quakeCracks(E) }; }
  else EVS.cr = null;
}
{
  const drawFrameNoShake = drawFrame;
  drawFrame = function () {
    evFrame();
    const o = shakeOffset();
    if (!o) { const r = drawFrameNoShake(); quakeOverlay(); droughtHaze(); return r; }   // (senza scossa la camera non si tocca: drawFrame la può spostare, clampCamera)
    const x = cam.x, y = cam.y;
    cam.x += o[0]; cam.y += o[1];
    try { const r = drawFrameNoShake(); quakeOverlay(); return r; } finally { cam.x = x; cam.y = y; }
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
  weatherAnimating = function () { return weatherAnimNoEv() || EVS.shake > 0 || !!EVS.q || (!!EVS.fl && EVS.fl.hr > 0.004); };
}

// ---------- alluvione ----------
// Rifatta in 0.57.0 (l'utente: "soprattutto la piena, adesso fa pena"): non più un velo sopra i tile, ma l'ACQUA che sale.
//  - Durante l'allerta arriva il temporale (se il meteo è acceso) e il fiume, il lago o il mare lì vicino si gonfia fino
//    al bordo della riva e diventa torbido; poi esce.
//  - La superficie dell'acqua è una sola, continua, definita sugli ANGOLI dei tile (floodBuild): quota = quota del fiume
//    (floodRiver) - pendenza x distanza dall'acqua (X.dc), mai sopra la terra asciutta accanto (X.cap) e che torna a zero
//    lontano dalla zona (X.fal). Dove è più alta del terreno c'è acqua: il poligono di ogni tile è ritagliato sulla riva
//    (floodPoly), così il fronte avanza piano dentro i tile, con la schiuma sul bordo.
//  - Sopra: riflessi che scorrono con la corrente, cerchi della pioggia, detriti che galleggiano; i veicoli hanno l'acqua
//    alle ruote e vanno piano (floodWade, moveVehicle), i passanti camminano nell'acqua.
//  - Nei lotti degli edifici l'acqua sta DENTRO l'immagine dell'edificio: si disegna prima dei pezzi e i pezzi partono
//    dal pelo dell'acqua (FLOOD_LOT: drawParts2/drawPart2 in render-energy.js, drawHouse in render.js).
//  - Quando si ritira resta il fango con le pozzanghere, anche sui muri (la riga della piena), per EVENTS.flood.mud
//    secondi, anche dopo la fine dell'evento (EVS.fl resta finché serve); gli edifici allagati hanno i sacchi di sabbia.
const FLOOD_G0 = [0, 0, 0, 0];
// acqua torbida: gli stessi azzurri dell'acqua del gioco ma più verdi e spenti (marrone sembrava terra, non acqua)
const FLOOD_COL = { sh: '#93c0b8', dp: '#68a2a6', rv: '#578f9c', hi: '#eef6f4', hi2: '#c4dfdc', mud: 'rgba(120,102,66,' };
window.FLOOD_LOT = null;   // mentre si disegna l'immagine di un edificio allagato: { b, X, done }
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
    if (A.size < 6 || (c.id && !A.has(c.ay * game.size + c.ax))) continue;   // l'acqua deve arrivare davvero fino all'edificio
    const tiles = []; for (const [k, d] of A) tiles.push(k, d);
    Object.assign(E, { x: c.ax + 0.5, y: c.ay + 0.5, L, tiles, name: c.id ? buildingName(c) : TR('questa zona'), ids: [], n: 0 });
    EVS.fl = null;
    toast(TR('Allerta alluvione! Tra poco l\'acqua esce vicino a {b}.', { b: E.name }), 7000);
    return true;
  }
  return false;
}
// tutto quello che serve per disegnare l'alluvione E (rifatto da E.tiles: anche dopo un caricamento)
function floodBuild(E) {
  const F = EVENTS.flood, N = game.size, m = new Map();
  for (let i = 0; i + 1 < E.tiles.length; i += 2) m.set(E.tiles[i], E.tiles[i + 1]);
  let L = E.L;
  if (!L) { L = 1; for (const k of m.keys()) { const x = k % N; L = Math.max(L, game.map[(k - x) / N][x].elev); } L = Math.min(F.maxElev, L); }
  const cx = Math.floor(E.x), cy = Math.floor(E.y), RR = F.R + 8, x0 = cx - RR, y0 = cy - RR, W = RR * 2 + 2;
  const dc = new Float32Array(W * W).fill(-1), cap = new Float32Array(W * W).fill(99), fal = new Float32Array(W * W);
  // 0 = acqua, d = tile dell'alluvione, -1 = terra che resta asciutta, -2 = fuori dalla mappa
  const dOf = (x, y) => { if (!inMap(x, y)) return -2; if (game.map[y][x].type === T.WATER) return 0; const d = m.get(y * N + x); return d == null ? -1 : d; };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {   // l'angolo (X, Y) è quello in alto del tile (X, Y)
    const X = x0 + i, Y = y0 + j, k = j * W + i;
    let best = 99, c = 99;
    for (const [ax, ay] of [[X - 1, Y - 1], [X, Y - 1], [X - 1, Y], [X, Y]]) {
      const d = dOf(ax, ay);
      if (d >= 0) best = Math.min(best, d);
      else if (d === -1) c = Math.min(c, game.map[ay][ax].elev);
    }
    if (best < 99) dc[k] = best < 1 ? best : best + (evHash(X, Y, 9) - 0.5) * 0.8;   // un po' mosso: il fronte dell'acqua non è una riga dritta
    cap[k] = c;
    const r = Math.hypot(X - E.x, Y - E.y);
    fal[k] = r <= F.R + 1.5 ? 1 : r >= F.R + 6.5 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (r - F.R - 1.5) / 5);
  }
  // da che parte scorre l'acqua su ogni tile: via dal fiume (verso i tile più lontani dall'acqua)
  const dir = new Map(), rd = evHash(cx, cy, 5) < 0.5 ? [1, 0] : [0, 1];
  for (const [k, d] of m) {
    const x = k % N, y = (k - x) / N, D = (ax, ay) => { const v = dOf(ax, ay); return v < 0 ? d : v; };
    const gx = D(x + 1, y) - D(x - 1, y), gy = D(x, y + 1) - D(x, y - 1), len = Math.hypot(gx, gy);
    dir.set(k, len ? [gx / len, gy / len] : rd);
  }
  return { E, map: m, map0: game.map, L, x0, y0, W, dc, cap, fal, dir, rd, slope: F.depth / (F.reach + 1), top: L + F.depth, hr: 0, hmax: 0, mudA: 0, flow: 1 };
}
function floodFx() {
  const S = game.events, E = S && S.cur && S.cur.kind === 'flood' ? S.cur : null;
  let X = EVS.fl;
  if (X && (X.map0 !== game.map || (E && X.E !== E))) X = EVS.fl = null;
  if (!X && E && E.tiles) { X = EVS.fl = floodBuild(E); floodNow(X); }
  return X;
}
function floodMap(E) {
  if (!EVS.fl || EVS.fl.E !== E || EVS.fl.map0 !== game.map) { EVS.fl = floodBuild(E); floodNow(EVS.fl); }
  return EVS.fl.map;
}
function floodSmooth(q) { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); }
// quota del fiume (livelli sopra l'acqua di sempre) al tempo t dell'evento: nell'allerta sale fino quasi alla riva, poi
// esce e arriva a X.top (riva + EVENTS.flood.depth), resta lì e alla fine torna giù
function floodRiver(X, t) {
  const F = EVENTS.flood, full = 0.93;
  if (t < F.warn) return full * floodSmooth((t - F.warn * 0.12) / (F.warn * 0.88));
  t -= F.warn;
  if (t < F.rise) { const q = t / F.rise; return full + (X.top - full) * (1 - Math.pow(1 - q, 1.5)); }
  if (t < F.rise + F.peak) return X.top;
  const q = (t - F.rise - F.peak) / F.fall;
  return q >= 1 ? 0 : X.top * (1 - floodSmooth(q));
}
function floodNow(X) {
  const F = EVENTS.flood, t = X.E.t, tot = floodTotal();
  X.hr = floodRiver(X, t);
  X.hmax = t >= F.warn + F.rise ? X.top : X.hr;
  X.mudA = t <= tot ? 1 : Math.max(0, 1 - (t - tot) / F.mud);
  X.flow = t < F.warn + F.rise ? 1 : t < F.warn + F.rise + F.peak ? 0.3 : -0.8;
}
// l'acqua sul tile (x, y) con il fiume a quota hr: null se è asciutto. pts = [[u, v, quota dell'acqua, quota del
// terreno]] (già ritagliato sulla riva), full = tutto il tile, dep = profondità media (livelli), H e g = quote dell'acqua
// e del terreno ai 4 angoli, cut = i due punti della riva dentro il tile
function floodPoly(X, x, y, hr) {
  const i = x - X.x0, j = y - X.y0, W = X.W;
  if (i < 0 || j < 0 || i >= W - 1 || j >= W - 1) return null;
  const g = game.map[y][x].type === T.WATER ? FLOOD_G0 : cornerHeights(x, y);
  const k = j * W + i, K = [k, k + 1, k + W + 1, k + W], H = [0, 0, 0, 0], dl = [0, 0, 0, 0];
  let wet = 0, sum = 0;
  for (let n = 0; n < 4; n++) {
    const q = K[n], d = X.dc[q], h = d < 0 ? -9 : Math.min(X.cap[q], X.fal[q] * (hr - X.slope * d));
    H[n] = h; dl[n] = h - g[n];
    if (dl[n] > 0.004) { wet++; sum += dl[n]; }
  }
  if (!wet) return null;
  if (wet === 4) return { pts: CORNERS.map((c, n) => [c[0], c[1], H[n], g[n]]), full: true, dep: sum / 4, H, g, cut: null };
  const pts = [], cut = [];
  for (let n = 0; n < 4; n++) {
    const m = (n + 1) % 4, a = dl[n] > 0.004, b = dl[m] > 0.004;
    if (a) pts.push([CORNERS[n][0], CORNERS[n][1], H[n], g[n]]);
    if (a !== b) {
      const da = Math.max(-1, dl[n]), db = Math.max(-1, dl[m]), f = Math.max(0, Math.min(1, da / (da - db)));
      const u = CORNERS[n][0] + (CORNERS[m][0] - CORNERS[n][0]) * f, v = CORNERS[n][1] + (CORNERS[m][1] - CORNERS[n][1]) * f, z = g[n] + (g[m] - g[n]) * f;
      pts.push([u, v, z, z]); cut.push([u, v, z]);
    }
  }
  if (pts.length < 3) return null;
  return { pts, full: false, dep: sum / 4, H, g, cut: cut.length === 2 ? cut : null };
}
// profondità dell'acqua (livelli) nel punto (wx, wy) del mondo; <= 0 = asciutto
function floodDepthAt(X, wx, wy, hr) {
  const x = Math.floor(wx), y = Math.floor(wy), i = x - X.x0, j = y - X.y0, W = X.W;
  if (i < 0 || j < 0 || i >= W - 1 || j >= W - 1 || !inMap(x, y)) return -1;
  const g = game.map[y][x].type === T.WATER ? FLOOD_G0 : cornerHeights(x, y), k = j * W + i, K = [k, k + 1, k + W + 1, k + W], H = [0, 0, 0, 0];
  for (let n = 0; n < 4; n++) { const q = K[n], d = X.dc[q]; if (d < 0) return -1; H[n] = Math.max(g[n], Math.min(X.cap[q], X.fal[q] * (hr - X.slope * d))); }
  const u = wx - x, v = wy - y;
  return heightIn(H, u, v) - heightIn(g, u, v);
}
function floodColor(dep) { return dep <= 0.6 ? mixHex(FLOOD_COL.sh, FLOOD_COL.dp, Math.max(0, dep) / 0.6) : mixHex(FLOOD_COL.dp, FLOOD_COL.rv, Math.min(1, (dep - 0.6) / 0.8)); }
function floodTick(E) {
  const F = EVENTS.flood;
  floodStorm(E);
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
// con il meteo acceso l'alluvione porta il temporale (senza fulmini che danno fuoco); verso la fine se ne va da solo
function floodStorm(E) {
  if (typeof weatherOn !== 'function' || !weatherOn() || !game.wx || typeof WX === 'undefined') return;
  if (E.t > floodTotal() - EVENTS.flood.fall * 0.6) return;
  const W = game.wx, keep = (WX.fade || 8) + 3;
  if (W.kind !== 'storm') { game.wx = { kind: 'storm', t: 0, dur: keep * 2 + 4, strike: -1 }; if (typeof requestDraw === 'function') requestDraw(); return; }
  if (W.dur - W.t < keep) W.dur = W.t + keep;
}
// il rumore dell'acqua che corre (ogni mezzo secondo, dalla scheda)
function floodSound() {
  const ctx = evAudio(), X = EVS.fl;
  const on = !!(ctx && X && game.started && game.events && game.events.cur === X.E && X.hr > 0.05);
  if (!EVS.snd) {
    if (!on) return;
    const mk = (buf, type, fr) => { const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = buf; src.loop = true; f.type = type; f.frequency.value = fr; f.Q.value = 0.5; g.gain.value = 0; src.connect(f); f.connect(g); g.connect(AMB.wxOut); src.start(0, Math.random() * 2); return { src, g }; };
    EVS.snd = { a: mk(AMB.brown, 'lowpass', 520), b: mk(AMB.white, 'bandpass', 1500) };
  }
  const S = EVS.snd, k = on ? Math.min(1, X.hr / X.top) : 0, now = (ctx || MUSIC.ctx).currentTime;
  S.a.g.gain.setTargetAtTime(0.2 * k, now, 0.8); S.b.g.gain.setTargetAtTime(0.04 * k, now, 0.8);
  if (!on) { EVS.snd = null; setTimeout(() => { try { S.a.src.stop(); S.b.src.stop(); } catch (e) { /* già fermi */ } }, 5000); }
}

function floodPath(c, x, y, pts, ground, grow) {   // grow: allargato di tanti pixel dal centro (i poligoni trasparenti accostati lasciano una riga)
  let mx = 0, my = 0;
  const P = pts.map(q => { const p = iso(x, y, q[0], q[1], ground ? q[3] : q[2]); mx += p[0]; my += p[1]; return p; });
  mx /= P.length; my /= P.length;
  c.beginPath();
  for (let n = 0; n < P.length; n++) {
    let px = P[n][0], py = P[n][1];
    if (grow) { const dx = px - mx, dy = py - my, l = Math.hypot(dx, dy) || 1; px += dx / l * grow; py += dy / l * grow; }
    if (n) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.closePath();
}
// il fango che resta dove l'acqua è arrivata (sotto l'acqua finché c'è; poi si asciuga piano), con le pozzanghere
function floodMud(c, X, x, y) {
  const p = floodPoly(X, x, y, X.hmax);
  if (!p) return false;
  const t = game.map[y][x];
  if (t.type === T.GRASS && !t.path && !t.field && !t.ap && !t.building && !t.ramp && !t.tree) {
    // sul prato il fango è un colore pieno (prato mescolato al fango): con il velo trasparente tra un tile e l'altro restava una riga
    const col = mixHex(tint(T.GRASS, t.elev, 0), '#7d6238', 0.8 * X.mudA);
    c.fillStyle = col; floodPath(c, x, y, p.pts, true); c.fill();
    if (p.full) { c.strokeStyle = col; c.lineWidth = 0.6; c.stroke(); }
  } else {
    c.fillStyle = `rgba(104,82,52,${(0.6 * X.mudA).toFixed(3)})`;
    floodPath(c, x, y, p.pts, true, 0.12); c.fill();
  }
  if (!DETAIL || !p.full) return true;
  for (let k = 0; k < 2; k++) {
    const r0 = evHash(x, y, 80 + k);
    if (r0 > 0.34) continue;
    const u = 0.2 + 0.6 * evHash(x, y, 82 + k), v = 0.2 + 0.6 * evHash(x, y, 84 + k), q = iso(x, y, u, v, heightIn(p.g, u, v));
    const r = (1.8 + 9 * r0) * (0.35 + 0.65 * X.mudA), a = Math.min(1, X.mudA * 1.6);
    c.fillStyle = `rgba(70,58,40,${(0.5 * a).toFixed(3)})`; c.beginPath(); c.ellipse(q[0], q[1], r + 0.7, (r + 0.7) * 0.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = `rgba(136,128,104,${(0.9 * a).toFixed(3)})`; c.beginPath(); c.ellipse(q[0], q[1], r, r * 0.48, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = `rgba(214,216,204,${(0.55 * a).toFixed(3)})`; c.fillRect(q[0] - r * 0.5, q[1] - r * 0.18, r * 0.55, 0.5);
  }
  return true;
}
// cose che galleggiano: tronchi, casse, rami, un bidone
function floodDebris(c, x, y, Hc, r) {
  const T0 = animT, a = r * 40, u = 0.5 + 0.27 * Math.sin(T0 * 0.23 + a), v = 0.5 + 0.27 * Math.cos(T0 * 0.19 + a * 1.7), zl = heightIn(Hc, u, v);
  const q = iso(x, y, u, v, zl), px = q[0], py = q[1] + Math.sin(T0 * 2.1 + a) * 0.35, kind = Math.floor(r * 5);
  c.strokeStyle = 'rgba(236,230,208,0.55)'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(px, py + 0.5, 4.4 + 0.6 * Math.sin(T0 * 1.7 + a), 2, 0, 0, Math.PI * 2); c.stroke();
  c.lineCap = 'round';
  if (kind === 0 || kind === 3) {   // tronco
    const ang = a + Math.sin(T0 * 0.3 + a) * 0.5, dx = Math.cos(ang) * 3.6, dy = Math.sin(ang) * 1.6;
    c.strokeStyle = '#463220'; c.lineWidth = 2.3; c.beginPath(); c.moveTo(px - dx, py - dy); c.lineTo(px + dx, py + dy); c.stroke();
    c.strokeStyle = '#8c6c46'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(px - dx, py - dy - 0.6); c.lineTo(px + dx, py + dy - 0.6); c.stroke();
    c.fillStyle = '#d0b083'; c.beginPath(); c.arc(px + dx, py + dy, 0.9, 0, Math.PI * 2); c.fill();
  } else if (kind === 1) {   // cassa
    box(c, x, y, zl - 0.05, u - 0.05, v - 0.05, u + 0.05, v + 0.05, 2.2, { l: '#b98a4e', r: '#96703c', t: '#d6ad6c' });
  } else if (kind === 2) {   // ramo con le foglie
    c.strokeStyle = '#5a4026'; c.lineWidth = 1; c.beginPath(); c.moveTo(px - 3.4, py + 0.6); c.lineTo(px + 1, py - 0.6); c.stroke();
    c.fillStyle = '#3c7a32'; c.beginPath(); c.ellipse(px + 1.2, py - 0.9, 2.8, 1.6, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5aa648'; c.beginPath(); c.ellipse(px + 0.6, py - 1.4, 1.7, 1, 0, 0, Math.PI * 2); c.fill();
  } else {   // bidone blu
    c.fillStyle = '#2f5a94'; c.beginPath(); c.ellipse(px, py - 0.3, 2.5, 1.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5b8fd0'; c.beginPath(); c.ellipse(px - 0.2, py - 0.8, 2.1, 1.1, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#dfe8f2'; c.fillRect(px - 1.4, py - 1.2, 1, 0.5);
  }
  c.lineCap = 'butt';
}
// l'acqua sul tile: render.js drawNode dopo il tile (non sotto gli edifici: lì ci pensa l'immagine dell'edificio);
// far = vista da lontano (solo il colore), lot = dentro l'immagine di un edificio (niente che si muove)
function drawFloodTile0(c, x, y, far, lot) {
  const X = EVS.fl;
  if (!X) return false;
  const i = x - X.x0, j = y - X.y0;
  if (i < 0 || j < 0 || i >= X.W - 1 || j >= X.W - 1) return false;
  const t = game.map[y][x], isW = t.type === T.WATER, hr = X.hr;
  const mud = !isW && !far && X.mudA > 0.01 && X.hmax > hr + 0.002 && floodMud(c, X, x, y);
  if (hr <= 0.004) return mud;
  const p = floodPoly(X, x, y, hr);
  if (!p) return mud;
  let col = isW ? mixHex(waterTone(x, y, tint(T.WATER, 0, 0)), FLOOD_COL.rv, Math.min(1, p.dep / 0.6) * 0.9) : floodColor(p.dep);
  if (!far && !lot && DETAIL) {   // cambia tono a onde, come l'acqua di sempre (drawTile)
    const w = Math.sin(animT * 0.8 + x * 0.55 + y * 0.85) + Math.sin(animT * 0.5 - x * 0.3 + y * 0.2) * 0.5;
    col = shadeC(col, Math.round(w * 2) * 0.012);
  }
  // il fiume appena gonfio (e lontano dalla zona, dove torna alla sua quota) si confonde con l'acqua di sempre
  const soft = isW && !far ? Math.min(1, p.dep / 0.22) : 1;
  c.fillStyle = col;
  if (far) c.globalAlpha = t.building ? 0.35 : 0.78;   // da lontano gli edifici stanno già nell'immagine sotto: si devono vedere
  else if (soft < 1) c.globalAlpha = soft;
  floodPath(c, x, y, p.pts, false, soft < 1 ? 0.3 : 0); c.fill();
  if (far) { c.globalAlpha = 1; return true; }
  if (soft < 1) { c.globalAlpha = 1; if (soft < 0.5) return true; }
  else if (p.full) { c.strokeStyle = col; c.lineWidth = 0.6; c.stroke(); }   // niente righe tra un tile e l'altro
  if (far || !DETAIL) return true;
  if (!lot) animSeen = true;
  const T0 = lot ? 7.3 : animT, N = game.size, Hc = p.H, g = p.g, Z = (u, v) => heightIn(Hc, u, v);
  const wetAt = (u, v) => p.full || Z(u, v) - heightIn(g, u, v) > 0.015;
  let fl = isW ? X.rd : X.dir.get(y * N + x) || X.rd;
  const sgn = isW ? 1 : X.flow;
  // strisce di fango portate dalla corrente
  for (let k = 0; k < 2; k++) {
    let s = (T0 * 0.3 * sgn * (0.8 + 0.4 * evHash(x, y, 30 + k)) + evHash(x, y, 33 + k)) % 1;
    if (s < 0) s += 1;
    const off = (evHash(x, y, 36 + k) - 0.5) * 0.6, u = 0.5 + fl[0] * (s - 0.5) * 0.8 - fl[1] * off, v = 0.5 + fl[1] * (s - 0.5) * 0.8 + fl[0] * off;
    if (u < 0.12 || u > 0.88 || v < 0.12 || v > 0.88 || !wetAt(u, v)) continue;
    const L = 0.1 + 0.05 * evHash(x, y, 38 + k), zz = Z(u, v), bend = (evHash(x, y, 39 + k) - 0.5) * 0.08;
    const A = iso(x, y, u - fl[0] * L, v - fl[1] * L, zz), M = iso(x, y, u - fl[1] * bend, v + fl[0] * bend, zz), B = iso(x, y, u + fl[0] * L, v + fl[1] * L, zz);
    c.strokeStyle = FLOOD_COL.mud + (Math.sin(Math.PI * s) * 0.5).toFixed(3) + ')'; c.lineWidth = 1.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(A[0], A[1]); c.quadraticCurveTo(M[0], M[1], B[0], B[1]); c.stroke(); c.lineCap = 'butt';
  }
  // riflessi che scorrono con la corrente
  for (let k = 0; k < 3; k++) {
    let s = (T0 * (isW ? 0.5 : 0.42) * sgn * (0.8 + 0.4 * evHash(x, y, 40 + k)) + evHash(x, y, 43 + k)) % 1;
    if (s < 0) s += 1;
    const off = (evHash(x, y, 46 + k) - 0.5) * 0.72, u = 0.5 + fl[0] * (s - 0.5) * 0.9 - fl[1] * off, v = 0.5 + fl[1] * (s - 0.5) * 0.9 + fl[0] * off;
    if (u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94 || !wetAt(u, v)) continue;
    const L = 0.07 + 0.06 * evHash(x, y, 49 + k), zz = Z(u, v);
    aline(c, iso(x, y, u - fl[0] * L, v - fl[1] * L, zz), iso(x, y, u + fl[0] * L, v + fl[1] * L, zz), k ? FLOOD_COL.hi2 : FLOOD_COL.hi, Math.sin(Math.PI * s) * (k ? 0.6 : 0.85), 0.8);
  }
  // la riva: schiuma dove l'acqua tocca terra, che va e viene
  if (p.cut) {
    const A = p.cut[0], B = p.cut[1];
    let mu = 0, mv = 0; for (const q of p.pts) { mu += q[0]; mv += q[1]; }
    mu = mu / p.pts.length - (A[0] + B[0]) / 2; mv = mv / p.pts.length - (A[1] + B[1]) / 2;
    const ml = Math.hypot(mu, mv) || 1; mu /= ml; mv /= ml;
    const hs = evHash(x, y, 3) * 9;
    for (let row = 0; row < 2; row++) {
      c.strokeStyle = row ? 'rgba(236,229,206,0.55)' : 'rgba(247,243,230,0.95)'; c.lineWidth = row ? 0.7 : 1.3; c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath();
      for (let q = 0; q <= 6; q++) {
        const f = q / 6, in0 = (row ? 0.11 : 0.015) + Math.sin(T0 * 2.6 + q * 1.9 + hs + row) * 0.022;
        const u = A[0] + (B[0] - A[0]) * f + mu * in0, v = A[1] + (B[1] - A[1]) * f + mv * in0, pt = iso(x, y, u, v, Math.max(A[2] + (B[2] - A[2]) * f, Z(u, v)));
        if (q) c.lineTo(pt[0], pt[1]); else c.moveTo(pt[0], pt[1]);
      }
      c.stroke();
    }
    c.lineCap = 'butt';
  }
  if (lot) return true;
  // cerchi delle gocce di pioggia
  const rk = typeof rainK === 'function' ? Math.min(1, rainK()) : 0;
  if (rk > 0.15) for (let k = 0; k < 2; k++) {
    const ph = T0 * 1.5 + evHash(x, y, 60 + k) * 7, cyc = Math.floor(ph), f = ph - cyc;
    const u = 0.1 + 0.8 * evHash(x + cyc * 3, y, 62 + k), v = 0.1 + 0.8 * evHash(x, y + cyc * 5, 64 + k);
    if (!wetAt(u, v)) continue;
    const q = iso(x, y, u, v, Z(u, v));
    c.strokeStyle = `rgba(240,236,220,${((1 - f) * 0.6 * rk).toFixed(3)})`; c.lineWidth = 0.55;
    c.beginPath(); c.ellipse(q[0], q[1], 0.6 + f * 3.4, 0.3 + f * 1.7, 0, 0, Math.PI * 2); c.stroke();
  }
  // detriti
  if (p.full && p.dep * STEP > 1.2) {
    const dh = evHash(x, y, 70 + X.E.seq % 9), lim = isW ? 0.05 : 0.12;
    if (dh < lim && (!isW || p.dep > 0.6)) floodDebris(c, x, y, Hc, dh / lim);
  }
  return true;
}
function drawFloodTile(c, x, y, far, lot) {
  if (!drawFloodTile0(c, x, y, far, lot) || far || lot) return;
  const t = game.map[y][x];   // gli alberi del bosco stanno nell'acqua, non sotto
  if (t.type === T.FOREST && !t.building && typeof drawForestTile === 'function') drawForestTile(c, (x - y) * TW / 2, (x + y) * TH / 2 - t.elev * STEP, x, y);
}
// ---- l'acqua nel lotto di un edificio: dentro la sua immagine (drawDamagedSprite) ----
// com'è messo il lotto adesso (una stringa: cambia = immagine da rifare); null = asciutto e pulito
function floodLotState(X, b) {
  const D = dimsOf(b), i = b.ax - X.x0, j = b.ay - X.y0, W = X.W;
  if (i < 0 || j < 0 || i + D.w >= W - 1 || j + D.h >= W - 1) return null;
  const t0 = game.map[b.ay][b.ax];
  if (t0.type === T.WATER) return null;
  const base = t0.elev, mud = X.mudA > 0.01 && X.hmax > X.hr + 0.002;
  let s = '', wet = false, was = false;
  for (let y = 0; y <= D.h; y++) for (let x = 0; x <= D.w; x++) {
    const k = (j + y) * W + i + x, d = X.dc[k];
    if (d < 0) { s += ','; continue; }
    const c = X.cap[k], f = X.fal[k], h = Math.min(c, f * (X.hr - X.slope * d)) - base;
    if (h > 0.004) { wet = true; s += Math.round(h * 32) + ','; } else s += ',';
    if (mud && Math.min(c, f * (X.hmax - X.slope * d)) - base > 0.004) was = true;
  }
  if (!wet && !(mud && was)) return null;
  return (wet ? 'w' + s : '') + (mud && was ? 'm' + Math.ceil(X.mudA * 6) : '');
}
// chiamata da drawParts2 (e drawHouse) prima dei pezzi: fango e acqua su tutti i tile del lotto
function floodLotDraw(c) {
  const L = window.FLOOD_LOT;
  if (!L || L.done) return;
  L.done = true;
  const D = dimsOf(L.b);
  for (let y = L.b.ay; y < L.b.ay + D.h; y++) for (let x = L.b.ax; x < L.b.ax + D.w; x++) drawFloodTile(c, x, y, false, true);
}
// quanto di un pezzo (riquadro b, già girato) sta sott'acqua, in pixel: 0 = niente, -1 = tutto (non si disegna)
function floodPartCut(ax, ay, b, p) {
  const X = window.FLOOD_LOT.X, d = floodDepthAt(X, ax + (b[0] + b[2]) / 2, ay + (b[1] + b[3]) / 2, X.hr);
  if (d <= 0.01 || p.h == null) return 0;
  const cut = d * STEP - (p.z || 0);
  if (cut <= 0.1) return 0;
  if (p.roof) return Math.max(0, Math.min(cut, p.h - 0.6));
  return cut >= p.h - 0.25 ? -1 : cut;
}
// ritaglio: solo sopra il pelo dell'acqua davanti al pezzo (porte e finestre non si disegnano sott'acqua)
function floodClipAbove(c, ax, ay, b, zb) {
  const l = iso(ax, ay, b[0], b[3], zb), f = iso(ax, ay, b[2], b[3], zb), r = iso(ax, ay, b[2], b[1], zb);
  c.beginPath(); c.moveTo(l[0] - 2, l[1]); c.lineTo(f[0], f[1]); c.lineTo(r[0] + 2, r[1]); c.lineTo(r[0] + 2, r[1] - 600); c.lineTo(l[0] - 2, l[1] - 600); c.closePath(); c.clip();
}
// fascia sui due muri davanti di un pezzo, dal suolo z0 (livelli) per hb pixel
function floodBand(c, ax, ay, b, z0, hb, fill, line) {
  const zt = z0 + hb / STEP;
  const l0 = iso(ax, ay, b[0], b[3], z0), f0 = iso(ax, ay, b[2], b[3], z0), r0 = iso(ax, ay, b[2], b[1], z0), l1 = iso(ax, ay, b[0], b[3], zt), f1 = iso(ax, ay, b[2], b[3], zt), r1 = iso(ax, ay, b[2], b[1], zt);
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(l0[0], l0[1]); c.lineTo(f0[0], f0[1]); c.lineTo(r0[0], r0[1]); c.lineTo(r1[0], r1[1]); c.lineTo(f1[0], f1[1]); c.lineTo(l1[0], l1[1]); c.closePath(); c.fill();
  if (line) { c.strokeStyle = line; c.lineWidth = 0.5; c.beginPath(); c.moveTo(l1[0], l1[1]); c.lineTo(f1[0], f1[1]); c.lineTo(r1[0], r1[1]); c.stroke(); }
}
// la riga della piena: fango sulla parte bassa dei muri dove l'acqua è arrivata (dopo le porte del pezzo)
function floodMudBand(c, ax, ay, b, z0, p) {
  const X = window.FLOOD_LOT.X;
  if (!(X.mudA > 0.02) || p.h == null || p.h < 3 || p.cyl) return;
  const wx = ax + (b[0] + b[2]) / 2, wy = ay + (b[1] + b[3]) / 2;
  if (floodDepthAt(X, wx, wy, X.hr) > 0.01) return;
  const d = floodDepthAt(X, wx, wy, X.hmax);
  if (d <= 0.02) return;
  const hb = Math.min(p.h, d * STEP - (p.z || 0) + 0.8);
  if (hb < 0.8) return;
  floodBand(c, ax, ay, b, z0, hb, `rgba(104,84,56,${(0.5 * X.mudA).toFixed(3)})`, `rgba(70,54,34,${(0.55 * X.mudA).toFixed(3)})`);
}
// la casetta (drawHouse, non usa drawParts2): acqua o fango sui due muri davanti
function floodHouseBand(c, x, y, base, A, B) {
  const X = window.FLOOD_LOT.X, bx = [A, A, B, B], d = floodDepthAt(X, x + 0.5, y + 0.5, X.hr);
  if (d > 0.01) { floodBand(c, x, y, bx, base, d * STEP, floodColor(d), 'rgba(244,240,226,0.8)'); return; }
  floodMudBand(c, x, y, bx, base, { h: 12 });
}
// ---- veicoli e passanti nell'acqua ----
function floodWade(c, v) {
  const X = EVS.fl;
  if (X.hr < 0.9 || v.kind === 'ship' || v.kind === 'railcar' || v.march) return;
  const mx = v.pos.mx, my = v.pos.my, d = floodDepthAt(X, mx, my, X.hr);
  if (d <= 0.04) return;
  const tx = Math.floor(mx), ty = Math.floor(my), gh = heightIn(cornerHeights(tx, ty), mx - tx, my - ty);
  if (Math.abs((v.pos.h == null ? gh : v.pos.h) - gh) > 0.3) return;   // sul ponte
  const col = floodColor(d), T0 = animT;
  if (v.kind === 'ped') {
    const dp = Math.min(d * STEP, 4.2), p = iso(0, 0, mx, my, gh);
    c.fillStyle = col; c.fillRect(p[0] - 2.6, p[1] - dp + 0.4, 5.2, dp + 0.4);
    c.beginPath(); c.ellipse(p[0], p[1] - dp + 0.4, 2.6, 1.2, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(244,240,226,0.75)'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(p[0], p[1] - dp + 0.4, 2.2 + 0.5 * Math.sin(T0 * 5 + mx * 7), 1, 0, 0, Math.PI * 2); c.stroke();
    return;
  }
  const a = v.pts[v.seg], b2 = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  let hx = b2[0] - a[0], hy = b2[1] - a[1]; const hl0 = Math.hypot(hx, hy);
  if (hl0 < 1e-6) { const dd = DIRS[vehicleDir(v)]; hx = dd.dx; hy = dd.dy; } else { hx /= hl0; hy /= hl0; }
  const dp = Math.min(d * STEP, 3.4), hl = halfLen(v) + 0.02, hw = v.kind === 'bus' ? 0.12 : 0.1;
  const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s1, s2]) => [mx + hx * hl * s1 - hy * hw * s2, my + hy * hl * s1 + hx * hw * s2]);
  let fi = 0; for (let k = 1; k < 4; k++) if (cs[k][0] + cs[k][1] > cs[fi][0] + cs[fi][1]) fi = k;
  const P = (q, z) => iso(0, 0, q[0], q[1], gh + z / STEP), L = cs[(fi + 3) % 4], F = cs[fi], R = cs[(fi + 1) % 4];
  c.fillStyle = col;
  c.beginPath(); for (const [q, z] of [[L, -0.3], [F, -0.3], [R, -0.3], [R, dp], [F, dp], [L, dp]]) { const p = P(q, z); c.lineTo(p[0], p[1]); } c.closePath(); c.fill();
  const l1 = P(L, dp), f1 = P(F, dp), r1 = P(R, dp);
  c.strokeStyle = 'rgba(246,242,228,0.85)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(l1[0], l1[1]); c.lineTo(f1[0], f1[1]); c.lineTo(r1[0], r1[1]); c.stroke();
  // spruzzi
  c.fillStyle = 'rgba(248,245,234,0.9)';
  for (let k = 0; k < 5; k++) {
    const ph = (T0 * 2.4 + k * 0.37 + v.pts.length * 0.13) % 1, side = k % 2 ? 1 : -1, bx = mx + hx * hl * (0.3 - 0.6 * evHash(k, 1, 9)) - hy * (hw + 0.03 + ph * 0.07) * side, by = my + hy * hl * (0.3 - 0.6 * evHash(k, 1, 9)) + hx * (hw + 0.03 + ph * 0.07) * side;
    const p = iso(0, 0, bx, by, gh + (dp + Math.sin(ph * Math.PI) * 3.2) / STEP);
    c.globalAlpha = 1 - ph; c.fillRect(p[0] - 0.4, p[1] - 0.4, 0.9, 0.9);
  }
  c.globalAlpha = 1;
}
{
  const drawVehicleNoFlood = drawVehicle;
  drawVehicle = function (c, v) {
    const X = EVS.fl;
    if (X && c === ctx && v.kind === 'ship' && v.pos && X.hr > 0.02) {   // le navi salgono con il fiume gonfio (se no l'acqua davanti le copre)
      const up = floodDepthAt(X, v.pos.mx, v.pos.my, X.hr);
      if (up > 0.02) { c.save(); c.translate(0, -up * STEP); try { drawVehicleNoFlood(c, v); } finally { c.restore(); } return; }
    }
    drawVehicleNoFlood(c, v);
    if (X && c === ctx && v.pos && v.pts && DETAIL) floodWade(c, v);
  };
  const moveVehicleNoFlood = moveVehicle;
  moveVehicle = function (v, dt) {   // nell'acqua si va piano
    const X = EVS.fl;
    if (X && X.hr > 0.9 && v.kind !== 'ship' && v.pts && v.pts[v.seg]) {
      const a = v.pts[v.seg], d = (a[4] || 0) ? 0 : floodDepthAt(X, a[0], a[1], X.hr);
      if (d > 0.05) dt *= d > 0.3 ? 0.35 : 0.55;
    }
    return moveVehicleNoFlood(v, dt);
  };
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

// ---------- disegno degli edifici danneggiati e allagati ----------
// L'edificio com'è adesso in una tela fatta una volta (come quelli in fiamme, render.js) e rifatta solo quando cambia:
//  - danni da terremoto o guasto: impolverato, con le crepe, l'intonaco caduto e qualche buco nel tetto;
//  - alluvione (fs = stato del lotto, floodLotState): l'acqua (o il fango) nel lotto, i pezzi che escono dall'acqua.
function drawDamagedSprite(c, x, y, b, fs) {
  if (window.BCACHE_OFF || !b.id || game.buildings.get(b.id) !== b) return false;
  const Tm = c.getTransform(), s = Tm.a;
  if (s < 1 || s > 6.01 || Tm.b || Tm.c || s !== Math.round(s)) return false;
  const dq = b.dmg && b.dmg.c !== 'flood' ? b.dmg.c : '';
  const base = game.map[b.ay][b.ax].elev, key = b.id * 16 + cacheZk(s), sig = bcacheSig(b) + '|' + base + '|' + dq + '|' + (fs || '');
  let e = DMG_SPR.get(key);
  if (!e || e.sig !== sig) {
    let src;
    if (fs) { window.FLOOD_LOT = { b, X: EVS.fl, done: false }; try { src = bcacheRender(b, x, y, s, base); } finally { window.FLOOD_LOT = null; } }
    else src = bcacheRender(b, x, y, s, base);
    if (!src) return false;
    e = { cv: null, x0: src.x0, y0: src.y0, w: src.w, h: src.h, s, sig };
    if (src.w) {
      const cv = document.createElement('canvas'); cv.width = src.w; cv.height = src.h;
      const g = cv.getContext('2d');
      if (!dq) g.drawImage(src.cv, 0, 0);
      else {
        if ('filter' in g) { g.filter = 'grayscale(0.5) brightness(0.86) sepia(0.16)'; g.drawImage(src.cv, 0, 0); g.filter = 'none'; }
        else g.drawImage(src.cv, 0, 0);
        g.globalCompositeOperation = 'source-atop';   // polvere, crepe e buchi solo dove c'è l'edificio
        g.fillStyle = 'rgba(120,108,92,0.2)'; g.fillRect(0, 0, src.w, src.h);
        const W = src.w, H = src.h, sev = b.dmg.k == null ? 0.5 : b.dmg.k, R = (k, n) => evHash(b.id, k, n);
        const tall = (BUILDINGS[b.kind].height || 0) >= 12 && dq === 'quake';
        g.lineJoin = 'round'; g.lineCap = 'round';
        if (tall) {
          // intonaco caduto: macchie di mattoni a vista
          for (let k = 0; k < 1 + Math.round(sev * 3); k++) {
            const px = W * (0.24 + 0.52 * R(k, 70)), py = H * (0.28 + 0.3 * R(k, 71)), r = (2.2 + 2.6 * R(k, 72)) * s;
            g.fillStyle = 'rgba(150,84,58,0.62)'; g.beginPath();
            for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, rr = r * (0.6 + 0.5 * R(k * 7 + i, 73)); g.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr * 0.8); }
            g.closePath(); g.fill();
            g.strokeStyle = 'rgba(96,52,36,0.55)'; g.lineWidth = Math.max(1, s * 0.35);
            for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(px - r * 0.6, py + i * r * 0.32); g.lineTo(px + r * 0.6, py + i * r * 0.32); g.stroke(); }
          }
          // buchi scuri verso il tetto, con il bordo chiaro sotto
          for (let k = 0; k < Math.round(sev * 2.4); k++) {
            const px = W * (0.3 + 0.4 * R(k, 75)), py = H * (0.1 + 0.2 * R(k, 76)), r = (1.8 + 2 * R(k, 77)) * s;
            const pts = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, rr = r * (0.55 + 0.6 * R(k * 5 + i, 78)); pts.push([px + Math.cos(a) * rr * 1.25, py + Math.sin(a) * rr * 0.6]); }
            g.fillStyle = 'rgba(232,222,204,0.5)'; g.beginPath(); for (const q of pts) g.lineTo(q[0], q[1] + 0.8 * s); g.closePath(); g.fill();
            g.fillStyle = 'rgba(30,24,20,0.86)'; g.beginPath(); for (const q of pts) g.lineTo(q[0], q[1]); g.closePath(); g.fill();
          }
        }
        // crepe a zig-zag con i rami: il lato in luce chiaro, la crepa scura
        const n = 1 + Math.min(5, Math.round(W / (50 * s) + sev * 1.6));
        for (let pass = 0; pass < 2; pass++) for (let k = 0; k < n; k++) {
          let px = W * (0.16 + 0.68 * R(k, 1)), py = H * (0.22 + 0.34 * R(k, 2));
          const o = pass ? 0 : 0.7 * s;
          g.strokeStyle = pass ? 'rgba(34,27,22,0.8)' : 'rgba(255,248,232,0.22)'; g.lineWidth = Math.max(1, s * (pass ? 0.55 : 0.5));
          g.beginPath(); g.moveTo(px + o, py + o * 0.4);
          const steps = 4 + Math.floor(R(k, 3) * 4);
          for (let i = 0; i < steps; i++) {
            px += (R(k * 9 + i, 4) - 0.5) * 7 * s; py += (2.6 + R(k * 9 + i, 5) * 4) * s;
            g.lineTo(px + o, py + o * 0.4);
            if (i === 1 || (i === 3 && sev > 0.5)) { const bx = px + (R(k + i, 6) - 0.5) * 11 * s, by = py + (3 + 2 * R(k + i, 7)) * s; g.lineTo(bx + o, by + o * 0.4); g.moveTo(px + o, py + o * 0.4); }   // ramo
          }
          g.stroke();
        }
        for (let k = 0; k < 3; k++) {   // macchie di polvere
          g.fillStyle = 'rgba(70,60,50,0.1)';
          g.beginPath(); g.ellipse(W * (0.2 + 0.6 * R(k, 8)), H * (0.4 + 0.4 * R(k, 9)), 6 * s, 3.5 * s, 0, 0, Math.PI * 2); g.fill();
        }
      }
      e.cv = cv;
    }
    if (DMG_SPR.size > 80) DMG_SPR.delete(DMG_SPR.keys().next().value);
    DMG_SPR.set(key, e);
  }
  if (e.cv) c.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s);
  return true;
}
// terremoto: nuvola di polvere che sale dall'edificio e si allarga alla base, sassi che cadono dalla facciata
const QDUST = 4;
function drawQuakeDust(c, b) {
  const q = (animT - b._qd) / QDUST;
  if (q >= 1) { delete b._qd; return; }
  animSeen = true;
  if (q < 0) return;
  const D = dimsOf(b), e = game.map[b.ay][b.ax].elev;
  const H = Math.max(10, Math.min(70, topHeightPx(b.ax, b.ay, true) - e * STEP));
  const P = (u, v, z) => iso(b.ax, b.ay, u, v, e + z / STEP), t = q * QDUST;
  c.save();
  // sassi, tegole e calcinacci che cadono nel primo secondo e rimbalzano a terra
  for (let k = 0; k < 10 + D.w * 5; k++) {
    const t0 = 0.7 * evHash(b.id, k, 50), tt = t - t0, fall = 0.5 + 0.4 * evHash(b.id, k, 51);
    if (tt < 0 || tt > fall + 0.35) continue;
    const onU = k % 2 === 0, out = 0.05 + 0.16 * evHash(b.id, k, 56) * Math.min(1, tt / fall);
    const u = onU ? D.w * (0.1 + 0.8 * evHash(b.id, k, 52)) : D.w + out, v = onU ? D.h + out : D.h * (0.1 + 0.8 * evHash(b.id, k, 53));
    const z0 = H * (0.45 + 0.55 * evHash(b.id, k, 54));
    const z = tt <= fall ? z0 * (1 - (tt / fall) * (tt / fall)) : Math.sin((tt - fall) / 0.35 * Math.PI) * 2.2;   // caduta, poi un rimbalzo
    const p = P(u, v, z), s = 1.2 + evHash(b.id, k, 55) * 1.7;
    c.globalAlpha = tt > fall ? 1 - (tt - fall) / 0.35 * 0.4 : 1; c.fillStyle = k % 4 === 0 ? '#a2573f' : k % 3 ? '#8a8174' : '#6e665b';
    c.fillRect(p[0] - s / 2, p[1] - s / 2, s, s * (k % 4 === 0 ? 0.6 : 1));
  }
  // nuvola bassa che si allarga intorno alla base
  const ring = 16;
  for (let k = 0; k < ring; k++) {
    const a = k / ring * Math.PI * 2 + evHash(b.id, k, 56), grow = 0.1 + Math.min(1, q * 1.5) * 0.7;
    const u = D.w / 2 + Math.cos(a) * (D.w / 2 + grow), v = D.h / 2 + Math.sin(a) * (D.h / 2 + grow), p = P(u, v, 2 + q * 4);
    c.globalAlpha = 0.5 * Math.min(1, t * 3) * (1 - q); c.fillStyle = k % 2 ? '#cbbfa8' : '#bfb29a';
    c.beginPath(); c.arc(p[0], p[1], 4 + q * 10, 0, Math.PI * 2); c.fill();
  }
  // sbuffi che salgono dalla facciata e dal tetto
  const n = 12 + D.w * D.h * 5;
  for (let k = 0; k < n; k++) {
    const del = 0.3 * evHash(b.id, k, 57), qq = (q - del) / (1 - del);
    if (qq <= 0) continue;
    const u = D.w * (0.1 + 0.85 * evHash(b.id, k, 58)), v = D.h * (0.1 + 0.85 * evHash(b.id, k, 59));
    const z = H * (0.15 + 0.85 * evHash(b.id, k, 60)) + qq * 18, p = P(u, v, z), r = (4 + 5 * evHash(b.id, k, 61)) * (0.6 + qq * 1.7);
    c.globalAlpha = 0.62 * Math.min(1, qq * 5) * (1 - qq);
    c.fillStyle = k % 3 ? '#d6cbb6' : '#b8aa92';
    c.beginPath(); c.arc(p[0] + (evHash(b.id, k, 62) - 0.5) * 14 * qq, p[1], r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
// macerie e nastro sui lati davanti (dopo l'edificio, sul suo tile più avanti)
const DMG_STONE = [{ l: '#a49c90', r: '#8c857a', t: '#c2bbb0' }, { l: '#9a8b78', r: '#82755f', t: '#b8a994' }, { l: '#8e8f92', r: '#77787b', t: '#adaeb1' }, { l: '#a8644c', r: '#8a4e3a', t: '#c07e62' }];
function drawDamage(c, b) {
  if (b.dmg && b.dmg.c === 'flood') { drawFloodDamage(c, b); return; }
  const D = dimsOf(b), e = game.map[b.ay][b.ax].elev, P = (u, v, z = 0) => iso(b.ax, b.ay, u, v, e + z / STEP);
  const sev = b.dmg && b.dmg.k != null ? b.dmg.k : 0.5;
  // macerie: mucchi di sassi e mattoni lungo i lati davanti
  const piles = Math.max(2, Math.min(6, Math.round((D.w + D.h - 1) * (0.7 + sev * 0.7))));
  for (let k = 0; k < piles; k++) {
    const f = (k + 0.5) / piles, onU = k % 2 === 0;
    const u = onU ? 0.25 + f * (D.w - 0.5) : D.w - 0.2, v = onU ? D.h - 0.2 : 0.25 + f * (D.h - 0.5);
    const g = P(u, v);
    c.fillStyle = 'rgba(110,98,82,0.55)'; c.beginPath(); c.ellipse(g[0], g[1], 6.5, 3.2, 0, 0, Math.PI * 2); c.fill();   // polvere a terra
    if (!DETAIL) continue;
    const st = [], ns = 6 + Math.round(sev * 4);
    for (let i = 0; i < ns; i++) { const du = (evHash(b.id, k * 7 + i, 20) - 0.5) * 0.2, dv = (evHash(b.id, k * 7 + i, 21) - 0.5) * 0.2, sz = 0.022 + 0.03 * evHash(b.id, k * 7 + i, 22); st.push([u + du, v + dv, sz, 1 + 2.4 * evHash(b.id, k * 7 + i, 23), DMG_STONE[(i + k) % 4]]); }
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
// edificio allagato: quando l'acqua se n'è andata, sacchi di sabbia lungo i lati davanti e qualche asse portata dall'acqua
const SANDBAG = [{ l: '#cdbd92', r: '#b3a379', t: '#e3d6ae' }, { l: '#c4b388', r: '#a9996f', t: '#dccfa6' }];
function drawFloodDamage(c, b) {
  const X = EVS.fl, D = dimsOf(b), e = game.map[b.ay][b.ax].elev;
  if (!DETAIL || (X && floodDepthAt(X, b.ax + D.w - 0.1, b.ay + D.h - 0.1, X.hr) > 0.01)) return;   // con l'acqua nel lotto ancora niente
  // un sacco: fianco scuro, sopra chiaro e tondo, la legatura in punta (messo lungo il lato)
  const bag = (u, v, z, alongU, k) => {
    const p = iso(b.ax, b.ay, u, v, e + z / STEP), col = SANDBAG[k % 2], rot = alongU ? 0.4636 : -0.4636;
    c.fillStyle = col.r; c.beginPath(); c.ellipse(p[0], p[1] - 0.5, 2.5, 1.25, rot, 0, Math.PI * 2); c.fill();
    c.fillStyle = col.l; c.beginPath(); c.ellipse(p[0], p[1] - 1.5, 2.5, 1.2, rot, 0, Math.PI * 2); c.fill();
    c.fillStyle = col.t; c.beginPath(); c.ellipse(p[0] - 0.3, p[1] - 1.8, 1.7, 0.7, rot, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#8f8160'; c.fillRect(p[0] + (alongU ? 1.9 : -2.3), p[1] - 1.6 + (alongU ? 0.9 : 0.9), 0.5, 0.5);
  };
  // lato sinistro davanti (v = D.h), poi quello destro (u = D.w): dal fondo verso lo spigolo davanti
  for (const alongU of [true, false]) {
    const len = alongU ? D.w : D.h, n = Math.max(3, Math.round(len / 0.17));
    for (let lay = 0; lay < 2; lay++) for (let i = 0; i < n - lay; i++) {
      const r = evHash(b.id, i + (alongU ? 0 : 50), 90 + lay);
      if (r < (lay ? 0.6 : 0.3)) continue;   // buchi nella fila; sopra solo qualcuno
      const f = (i + 0.5 + lay * 0.5) / n * (len - 0.2) + 0.1, w = (evHash(b.id, i, 97) - 0.5) * 0.03;
      bag(alongU ? f : D.w - 0.06 + w, alongU ? D.h - 0.06 + w : f, lay * 1.4, alongU, i + lay);
    }
  }
  // assi e rami lasciati dall'acqua
  for (let k = 0; k < 2 + Math.min(2, D.w); k++) {
    const onU = k % 2 === 0, f = evHash(b.id, k, 94), u = onU ? 0.2 + f * (D.w - 0.4) : D.w + 0.06, v = onU ? D.h + 0.06 : 0.2 + f * (D.h - 0.4);
    if ((u > D.w || v > D.h) && !inMap(Math.floor(b.ax + u), Math.floor(b.ay + v))) continue;
    const p = iso(b.ax, b.ay, u, v, e), a = evHash(b.id, k, 95) * 3.14, dx = Math.cos(a) * 3.2, dy = Math.sin(a) * 1.4;
    c.lineCap = 'round'; c.strokeStyle = k % 2 ? '#6a4e30' : '#84633c'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(p[0] - dx, p[1] - dy); c.lineTo(p[0] + dx, p[1] + dy); c.stroke(); c.lineCap = 'butt';
  }
}
{
  const drawBuildingOnNoDmg = drawBuildingOn;
  const drawEv = function (c, x, y, b) {
    const X = EVS.fl, plain = b.build || b.fire || b._puff != null;
    if (X && game.map[y][x].type === T.WATER) drawFloodTile(c, x, y);   // edifici sull'acqua (piattaforma, tralicci): l'acqua gonfia sotto di loro
    const D = dimsOf(b), last = (D.w === 1 && D.h === 1) || (x === b.ax + D.w - 1 && y === b.ay + D.h - 1);
    const fs = X && !plain && DETAIL ? floodLotState(X, b) : null;
    if (plain || (!b.dmg && !fs)) {
      if (X && plain && game.map[y][x].type !== T.WATER) drawFloodTile(c, x, y);
      drawBuildingOnNoDmg(c, x, y, b);
      if (b.dmg && !b.build && last) drawDamage(c, b);
      return;
    }
    // terremoto: finché l'onda non arriva (e un attimo dopo) l'edificio è ancora intero, le crepe arrivano sotto la polvere
    if (!fs && b._qd != null && animT - b._qd < 0.8) { drawBuildingOnNoDmg(c, x, y, b); if (last) drawQuakeDust(c, b); return; }
    if (DETAIL && last && drawDamagedSprite(c, x, y, b, fs)) {
      if (b.dmg) drawDamage(c, b);
      if (b._qd != null) drawQuakeDust(c, b);
      if (NIGHT.on || NIGHT.pre) nightBuilding(c, x, y, b);
      return;
    }
    if (fs && !last) return;   // edificio grande allagato: tutto nell'immagine, sul tile più avanti
    if (fs) drawFloodTile(c, x, y);
    drawBuildingOnNoDmg(c, x, y, b);
    if (last && b.dmg) { drawDamage(c, b); if (b._qd != null) drawQuakeDust(c, b); }
  };
  drawBuildingOn = function (c, x, y, b) {
    const j = EVS.q && DETAIL ? quakeJolt(b) : null;
    if (!j) { drawEv(c, x, y, b); return; }
    c.save(); c.translate(j[0], j[1]);
    try { drawEv(c, x, y, b); } finally { c.restore(); }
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
  if (E.kind === 'flood' && !dm && E.t < floodTotal()) return TR('Nessun edificio danneggiato: l\'acqua si ritira da sola.');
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
  if (E.kind === 'quake' && E.geo) box.appendChild(el('div', 'ev-tip', '✓ ' + TR('Il centro di ricerca geologica ha dato l\'allarme in tempo: meno edifici danneggiati.')));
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
setInterval(() => { try { eventCardTick(); } catch (e) { /* riprova tra mezzo secondo */ } try { floodSound(); } catch (e) { /* niente suono */ } }, 500);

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
  game.events = null; EVS.fl = null; EVS.q = null; EVS.cr = null; EVS.shake = 0;
  if (!d) return;
  const S = evState();
  S.next = typeof d.next === 'number' ? d.next : S.next; S.seq = d.seq || 0; S.lastKind = d.last;
  if (d.cur && d.cur.kind) S.cur = d.cur;
}
