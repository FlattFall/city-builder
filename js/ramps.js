// ---------- Uscite, entrate e anelli dello svincolo fatti a mano (11/12, richiesta dell'utente) ----------
// L'utente ha mandato la foto del quadrifoglio e di un'uscita: vuole costruire gli svincoli da solo, a pezzi.
// - Uscita / entrata (strumento 'mwRamp'): primo clic sull'autostrada a carreggiate dove esce la rampa (sempre a
//   destra), secondo clic dove arriva: un'altra autostrada (la rampa entra a destra), una strada o un prato (lì finisce
//   con un tile di strada da continuare). Al contrario (primo clic su una strada o un prato, secondo sull'autostrada)
//   è un'entrata. La curva la sceglie il gioco: archi e rettilinei (percorsi di Dubins, come gli aerei) col raggio più
//   largo che ci sta senza passare sopra strade, edifici, acqua.
// - Anello dello svincolo (strumento 'cloverLoop'): clic in uno dei 4 angoli dell'incrocio di due autostrade a
//   carreggiate: l'anello esce a destra da una, gira di 270 gradi ed entra a destra nell'altra (svolta a sinistra).
//   Grandezza 3x3 ... 9x9 (tasto V o il pulsante) = raggio delle curve; esce ed entra appena fuori dal cavalcavia.
// Sono svincoli come il quadrifoglio (game.interchanges, type 'ramp' / 'loop'): rampe a terra a una corsia, stessi
// nodi del traffico e stesso disegno (interchange.js). Nei salvataggi ci sono i numeri per rifare la stessa forma.

const RAMPKIT = { radii: [5, 4.5, 4, 3.5, 3, 2.5, 2], sizes: [3, 4, 5, 6, 7, 8, 9], endHalf: 0.34, tries: 90 };

const rkAng = d => Math.atan2(DIRS[d].dy, DIRS[d].dx);
const rkRight = d => DIRS[(d + 1) % 4];

// punti di un percorso di Dubins (stesse formule degli aerei, airport.js) ogni 0,05 tile, con la direzione
function rkDubinsPts(x, y, th, word, R) {
  const pts = [], ST = 0.05;
  for (let k = 0; k < 3; k++) {
    const m = word[0][k], L = word[k + 1] * R;
    if (L < 1e-6) continue;
    const n = Math.max(1, Math.ceil(L / ST)), x0 = x, y0 = y, t0 = th;
    for (let i = 1; i <= n; i++) {
      const sl = L * i / n;
      if (m === 'S') { x = x0 + Math.cos(t0) * sl; y = y0 + Math.sin(t0) * sl; th = t0; }
      else if (m === 'L') { th = t0 + sl / R; x = x0 + R * (Math.sin(th) - Math.sin(t0)); y = y0 - R * (Math.cos(th) - Math.cos(t0)); }
      else { th = t0 - sl / R; x = x0 - R * (Math.sin(th) - Math.sin(t0)); y = y0 + R * (Math.cos(th) - Math.cos(t0)); }
      pts.push({ x, y, a: th });
    }
  }
  return pts;
}

// Inizio della rampa (A = { x, y, d, mw }): dall'autostrada esce dalla corsia di destra (dal bordo dietro del tile,
// spostamento di lato in 1,5 tile come il quadrifoglio); da una strada parte dal bordo del tile verso d
function rkStart(A) {
  const D = DIRS[A.d], Rt = rkRight(A.d), a = rkAng(A.d);
  if (A.mw) return clTurtle(A.x + 0.5 - D.dx * 0.5 + Rt.dx * 0.2, A.y + 0.5 - D.dy * 0.5 + Rt.dy * 0.2, a).scurve(0.8, 1.5).pts;
  return [{ x: A.x + 0.5 + D.dx * 0.5, y: A.y + 0.5 + D.dy * 0.5, a }];
}
// Fine della rampa (B.d = senso di marcia all'arrivo): nell'autostrada entra nella corsia di destra e finisce sul
// bordo davanti del tile; in una strada arriva sul bordo del tile
function rkEnd(B) {
  const D = DIRS[B.d], Rt = rkRight(B.d), a = rkAng(B.d);
  if (B.mw) {
    const ex = B.x + 0.5 + D.dx * 0.5 + Rt.dx * 0.2, ey = B.y + 0.5 + D.dy * 0.5 + Rt.dy * 0.2;
    return clTurtle(ex - D.dx * 1.5 + Rt.dx * 0.8, ey - D.dy * 1.5 + Rt.dy * 0.8, a).scurve(-0.8, 1.5).pts;
  }
  return [{ x: B.x + 0.5 - D.dx * 0.5, y: B.y + 0.5 - D.dy * 0.5, a }];
}

// punti della rampa fatta a mano (null se la forma salvata non torna più)
function rkRampPts(ix) {
  const s = rkStart(ix.A), e = rkEnd(ix.B), p0 = s[s.length - 1], p1 = e[0];
  const w = airDubinsWords(p0.x, p0.y, p0.a, p1.x, p1.y, p1.a, ix.R).find(o => o[0] === ix.w);
  if (!w) return null;
  const mid = rkDubinsPts(p0.x, p0.y, p0.a, w, ix.R);
  if (mid.length && Math.hypot(mid[mid.length - 1].x - p1.x, mid[mid.length - 1].y - p1.y) > 0.08) return null;
  if (mid.length) mid.pop();
  const pts = [...s, ...mid, ...e];
  // dove arriva su una strada normale la rampa si stringe come la strada (niente gradino sul marciapiede)
  const taper = (from, to, step) => { let d = 0; for (let i = from; i !== to; i += step) { if (i !== from) d += Math.hypot(pts[i].x - pts[i - step].x, pts[i].y - pts[i - step].y); if (d >= 1) break; pts[i] = Object.assign({}, pts[i], { h: RAMPKIT.endHalf + (CLOVER.HALF - RAMPKIT.endHalf) * d }); } };
  if (!ix.A.mw) taper(0, pts.length, 1);
  if (!ix.B.mw) taper(pts.length - 1, -1, -1);
  return pts;
}

// anello: nello stesso sistema del quadrifoglio (angolo +x, +y dell'incrocio, poi girato di k quarti). Esce dalla
// corsia di destra s tile dopo il centro, gira a destra di 270 gradi con curve di raggio R (archi e un rettilineo in
// diagonale: con R = 4 e s = 4 è il cerchio del quadrifoglio, più piccolo diventa una goccia, come tanti svincoli veri)
// ed entra nell'altra autostrada s tile prima del centro. s lo sceglie planLoop: il più piccolo fuori dal cavalcavia.
function rkLoopGeom(ix) {
  const { R, s } = ix;
  const a = clTurtle(s, 0.7, 0).scurve(0.8, 1.5).pts, b = clTurtle(1.5, s + 1.5, -Math.PI / 2).scurve(-0.8, 1.5).pts;
  const p0 = a[a.length - 1], p1 = b[0];
  const w = airDubinsWords(p0.x, p0.y, p0.a, p1.x, p1.y, p1.a, R).find(o => o[0] === 'LSL');
  let mid = w ? rkDubinsPts(p0.x, p0.y, p0.a, w, R) : [];
  if (mid.length) mid.pop();
  const loc = [...a, ...mid, ...b];
  const pts = loc.map(q => { let x = q.x, y = q.y; for (let i = 0; i < ix.k; i++) [x, y] = [-y, x]; return { x: x + ix.cu, y: y + ix.cv, a: q.a + ix.k * Math.PI / 2 }; });
  return { pts, L: 1.5 };
}

// svolte dello svincolo fatto a mano (cloverGeo in interchange.js)
function rampKitMoves(ix) {
  if (ix.type === 'loop') {
    const { pts, L } = rkLoopGeom(ix), mv = cloverMove(pts, 'loop');
    mv.mwIn = L; mv.mwOut = L;
    return [mv];
  }
  const pts = rkRampPts(ix);
  if (!pts) return [];
  const mv = cloverMove(pts, 'ramp');
  mv.mwIn = ix.A.mw ? 1.5 : 0; mv.mwOut = ix.B.mw ? 1.5 : 0;
  mv.roadIn = !ix.A.mw; mv.roadOut = !ix.B.mw;
  return [mv];
}

// tile d'autostrada dove la rampa esce o entra: [x, y, senso, deve essere dritta e senza ponti]
function rkMotorTiles(mv) {
  const out = [];
  if (mv.mwIn) {
    out.push([...mv.M, mv.din, false]);
    const f = mv.runs[0], D = DIRS[mv.din];
    for (let j = 0; j < Math.ceil(mv.mwIn - 1e-6); j++) out.push([f.x + D.dx * j, f.y + D.dy * j, mv.din, true]);
  }
  if (mv.mwOut) {
    out.push([...mv.T, mv.dout, false]);
    const l = mv.runs[mv.runs.length - 1], D = DIRS[mv.dout];
    for (let j = 0; j < Math.ceil(mv.mwOut - 1e-6); j++) out.push([l.x - D.dx * j, l.y - D.dy * j, mv.dout, true]);
  }
  return out;
}
function rkMotorOk(ix, mv) {
  return rkMotorTiles(mv).every(([x, y, d, strict]) => {
    const t = inMap(x, y) && game.map[y][x];
    return t && isMw(x, y, d) && t.elev === ix.e && (!strict || (!t.bridge && !bridgesAtHead(x, y).length));
  });
}

// Controllo di un pezzo: { ok, msg, ix, bad, cost, land, newRoad }
function rkCheck(ix) {
  const g = cloverGeo(ix), N = game.size, bad = [], land = [];
  const plan = { ok: false, msg: null, ix, bad, land, cost: 0, newRoad: null };
  const mv = g.mvs[0];
  if (!mv) return Object.assign(plan, { msg: TR('Qui la rampa non ci sta'), ix: null });
  let msg = null;
  const why = (x, y, m) => { bad.push([x, y]); msg = msg || m; };
  if (mv.pts.some(p => p.x < 0.6 || p.y < 0.6 || p.x > N - 0.6 || p.y > N - 0.6)) msg = TR('Fuori dalla mappa');
  const allowed = new Set();
  for (const [x, y, d, strict] of rkMotorTiles(mv)) {
    const t = inMap(x, y) && game.map[y][x];
    if (t) allowed.add(y * N + x);
    if (!(t && isMw(x, y, d) && t.elev === ix.e && (!strict || (!t.bridge && !bridgesAtHead(x, y).length))))
      why(x, y, TR("Dove esce o entra la rampa l'autostrada deve essere dritta, in piano e senza ponti"));
  }
  let roadCost = 0;
  for (const [x, y] of [...(mv.roadIn ? [mv.M] : []), ...(mv.roadOut ? [mv.T] : [])]) {   // strade dove la rampa comincia o finisce
    const t = inMap(x, y) && game.map[y][x];
    if (!t) { msg = msg || TR('Fuori dalla mappa'); continue; }
    allowed.add(y * N + x);
    if (t.path) {
      if (netOf(t.path) !== 'road' || PATHS[t.path].motor || t.path === 'highway' || t.main || t.rb || t.bridge) why(x, y, TR("La rampa deve arrivare su una strada normale, un viale o un prato (o sull'autostrada a carreggiate)"));
      else if (cornerHeights(x, y).some(h => h !== ix.e)) why(x, y, TR("La strada dove arriva la rampa deve essere in piano, alla quota dell'autostrada"));
    } else {
      if (t.building) why(x, y, TR("Dove finisce la rampa c'è un edificio"));
      else if (t.type === T.WATER) why(x, y, TR("Le rampe non possono andare sull'acqua"));
      else if (t.bridge || t.ramp || t.field) why(x, y, TR("Dove finisce la rampa il tile deve essere libero"));
      else { plan.newRoad = [x, y]; roadCost = PATHS.road.cost; land.push(y * N + x); }
    }
  }
  let lev = 0, trees = 0, tiles = 0;
  for (const k of g.cover.keys()) {
    if (allowed.has(k)) continue;
    const x = k % N, y = (k - x) / N, t = game.map[y][x];
    if (t.ramp) why(x, y, TR("C'è già uno svincolo"));
    else if (t.building) why(x, y, TR('Sotto le rampe ci sono degli edifici: demoliscili prima'));
    else if (t.path) why(x, y, TR('Sotto le rampe ci sono delle strade: demoliscile prima'));
    else if (t.field) why(x, y, TR('Sotto le rampe ci sono dei campi: demoliscili prima'));
    else if (t.type === T.WATER) why(x, y, TR("Le rampe non possono andare sull'acqua"));
    else if (t.bridge) why(x, y, TR('Sotto le rampe passa un ponte o un tunnel'));
    else { land.push(k); tiles++; }
  }
  for (const k of land) { const x = k % N, y = (k - x) / N, t = game.map[y][x]; lev += Math.abs(t.elev - ix.e); if (t.type === T.FOREST) trees++; }
  plan.cost = tiles * CLOVER.tileCost + lev * COSTS.terrain + trees * COSTS.clearForest + roadCost;
  plan.roadCost = roadCost;
  if (!msg && game.money < plan.cost) msg = TR('Fondi insufficienti');
  plan.ok = !msg; plan.msg = msg;
  return plan;
}

// ---------- uscita / entrata: piano tra il primo e il secondo clic ----------
function rkIsMw(p) { const t = p && inMap(p.x, p.y) && game.map[p.y][p.x]; return !!(t && t.path === 'motorway'); }
function planRampTool(a, b) {
  if (!a) return null;
  if (!b || (a.x === b.x && a.y === b.y))
    return { ok: false, start: a, msg: rkIsMw(a) ? TR('Ora clicca dove arriva la rampa: un\'altra autostrada, una strada o un prato') : TR("Ora clicca sull'autostrada a carreggiate dove entra la rampa") };
  const mwA = rkIsMw(a), mwB = rkIsMw(b), ta = game.map[a.y][a.x], tb = game.map[b.y][b.x];
  if (!mwA && !mwB) return { ok: false, start: a, msg: TR("Uno dei due clic deve essere su un'autostrada a carreggiate") };
  const e = (mwA ? ta : tb).elev;
  const As = mwA ? [{ x: a.x, y: a.y, d: ta.dir, mw: true }] : [0, 1, 2, 3].map(d => ({ x: a.x, y: a.y, d, mw: false }));
  const Bs = mwB ? [{ x: b.x, y: b.y, d: tb.dir, mw: true }] : [0, 1, 2, 3].map(d => ({ x: b.x, y: b.y, d, mw: false }));
  const cand = [];
  for (const A of As) for (const B of Bs) {
    const s = rkStart(A), en = rkEnd(B), p0 = s[s.length - 1], p1 = en[0], dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    for (const R of RAMPKIT.radii) for (const w of airDubinsWords(p0.x, p0.y, p0.a, p1.x, p1.y, p1.a, R)) {
      const len = (w[1] + w[2] + w[3]) * R;
      if (len > dist * 2.2 + 3 * Math.PI * R) continue;   // giri inutili
      cand.push({ A, B, R, w: w[0], score: len + 7 * (5 / R - 1) });   // curve larghe: più belle e si va più forte
    }
  }
  cand.sort((p, q) => p.score - q.score);
  let first = null;
  for (const c of cand.slice(0, RAMPKIT.tries)) {
    const ix = { type: 'ramp', A: c.A, B: c.B, R: c.R, w: c.w, e };
    const p = rkCheck(ix);
    if (p.ok) return Object.assign(p, { start: a });
    if (!first && p.ix) first = p;
  }
  return Object.assign(first || { ok: false, msg: TR('Qui la rampa non ci sta') }, { start: a, ok: false });
}

// ---------- anello: un clic in un angolo dell'incrocio ----------
// incrocio di due autostrade a carreggiate (una sopra l'altra) vicino a h: { cu, cv } = angolo in mezzo ai 4 tile
function rkCrossingNear(h) {
  let best = null, bd = 1e9;
  const mwX = (x, y) => { const t = inMap(x, y) && game.map[y][x], o = t && bridgeOver(t); return !!(t && t.path === 'motorway' && o && bridgePath(o) === 'motorway'); };
  for (let cv = h.y - 14; cv <= h.y + 15; cv++) for (let cu = h.x - 14; cu <= h.x + 15; cu++) {
    if (!mwX(cu - 1, cv - 1) || !mwX(cu, cv - 1) || !mwX(cu - 1, cv) || !mwX(cu, cv)) continue;
    const d = Math.hypot(cu - 0.5 - h.x, cv - 0.5 - h.y);
    if (d < bd) { bd = d; best = { cu, cv }; }
  }
  return best;
}
function planLoop(h, size) {
  if (!h) return null;
  const c = rkCrossingNear(h);
  if (!c) return { ok: false, msg: TR("Clicca in un angolo dell'incrocio di due autostrade a carreggiate (una passa sopra l'altra)") };
  const qx = h.x + 0.5 - c.cu, qy = h.y + 0.5 - c.cv;
  const k = qx >= 0 ? (qy >= 0 ? 0 : 3) : (qy >= 0 ? 1 : 2);
  const R = (size - 1) / 2;
  for (let s = 1; s <= 14; s++) {
    const ix = { type: 'loop', cu: c.cu, cv: c.cv, k, R, s, e: 0 }, mv = cloverGeo(ix).mvs[0];
    const tM = inMap(mv.M[0], mv.M[1]) && game.map[mv.M[1]][mv.M[0]];
    if (!tM) break;
    ix.e = tM.elev;
    if (rkMotorOk(ix, mv)) return rkCheck(ix);
  }
  return { ok: false, msg: TR("Le autostrade devono continuare dritte e in piano vicino all'incrocio") };
}

// ---------- costruzione (tutti e due i pezzi) ----------
function buildRampKit(plan) {
  if (!plan || !plan.ok) return { ok: false, msg: plan && plan.msg };
  if (game.money < plan.cost) return { ok: false, msg: TR('Fondi insufficienti') };
  if (!spend(plan.cost - (plan.roadCost || 0))) return { ok: false, msg: TR('Fondi insufficienti') };
  game.interchanges = game.interchanges || [];
  const ix = plan.ix;
  delete ix._geo;
  ix.id = game.interchanges.reduce((m, o) => Math.max(m, o.id), 0) + 1;
  ix.cost = plan.cost;
  for (const k of plan.land) {   // prato in piano alla quota dell'autostrada, niente alberi
    const x = k % game.size, y = (k - x) / game.size, t = game.map[y][x];
    if (t.elev !== ix.e) setElevation(x, y, ix.e);
    if (t.type === T.FOREST || t.type === T.SAND || t.type === T.ROCK || t.type === T.SNOW) t.type = T.GRASS;
  }
  if (plan.newRoad) useTool('road', plan.newRoad[0], plan.newRoad[1]);   // dove finisce sul prato: un tile di strada da continuare
  game.interchanges.push(ix);
  markClover(ix, ix.id);
  rampRebuild();
  game.terrVer = (game.terrVer || 0) + 1;
  game.pathVer = (game.pathVer || 0) + 1;
  game.dirty = true;
  return { ok: true, cost: plan.cost };
}

// grandezza dell'anello scelta (tasto V o il pulsante)
function loopSize() { return game.loopSize || 5; }
function cycleLoopSize() {
  const s = RAMPKIT.sizes, i = s.indexOf(loopSize());
  game.loopSize = s[(i + 1) % s.length];
  game.cloverKey = null;
  setTool('cloverLoop');
}

// anteprima: il tile del primo clic (verde) mentre si sceglie il secondo
function drawRampStart(c) {
  const a = game.rampStart;
  if (game.tool !== 'mwRamp' || !a || !inMap(a.x, a.y)) return;
  const P = surface(a.x, a.y), m = 0.06, k = 1 - m;
  c.save(); c.strokeStyle = '#5dff7a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(...P(m, m)); c.lineTo(...P(k, m)); c.lineTo(...P(k, k)); c.lineTo(...P(m, k)); c.closePath(); c.stroke();
  c.restore();
}
