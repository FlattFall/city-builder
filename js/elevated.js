// ---------- Curve alzate (13/12, l'utente: "sì fai anche le curve alzate", per girare restando sul ponte) ----------
// Con lo strumento Curva si parte dalla PUNTA di una strada alzata (un ponte che finisce per aria, bridges.js, o la
// fine di un'altra curva alzata) e si clicca dove deve arrivare: la strada resta per aria e curva (o va dritta) fino lì.
// ▲ ▼ = livello d'arrivo: con un livello sopra lo zero finisce ancora per aria (transenna) e si riparte dalla sua
// punta; con "A terra" scende piano fino al suolo (su un prato nasce un tile di strada, oppure arriva su una strada).
// Sono "svincoli" come le curve a terra (game.interchanges, type 'ramp') con air: true:
//   { type: 'ramp', air: true, flow, path, A: { x, y, d, j: 1 }, B: { x, y, d, air? }, R, w, e, e2, ref }
// - A = tile della punta da cui parte (d = verso dove continua), e = quota della punta;
// - B.air = finisce per aria: la curva arriva al bordo del tile B e lo attraversa dritta (un tile in piano), così la
//   punta nuova è a filo dei tile; senza B.air arriva a terra sul bordo del tile B (strada o tile nuovo), e2 = quota;
// - flow = 'two' (strada a doppio senso), 'out' (senso unico verso la punta), 'in' (senso unico dalla punta verso il
//   ponte): viali, sensi unici e carreggiate dell'autostrada; path = tipo di strada; ref = quota del suolo della
//   prima testa del ponte da cui parte tutta la catena (i livelli ▲ ▼ si contano da lì).
// Sotto ci possono stare l'acqua, il prato e (con 2 livelli liberi) strade e binari; niente edifici.
// Traffico: nodi delle rampe (interchange.js) collegati alla punta del ponte (nodo dell'impalcato) e tra un pezzo e
// l'altro; le auto sono al livello 1 come sui ponti (si disegnano dopo l'impalcato, drawSkyTile in render.js).

const SKY = { slope: 0.8, flat: 0.5, half: 0.5, gap: 2, speed: 1.6, pier: 40 };

// senso di marcia del ponte che finisce per aria
function skyBridgeFlow(b) {
  const p = bridgePath(b);
  if (!PATHS[p] || !PATHS[p].oneway) return 'two';
  const h = game.map[b.y0] && game.map[b.y0][b.x0], dir = h && h.dir != null ? h.dir : b.d;
  return dir === b.d ? 'out' : 'in';
}
// Tutte le punte per aria: { x, y, d, e, ref, flow, path, b | ix, used (il pezzo che parte da lì) }
function skyJoints() {
  const out = [], list = (game.interchanges || []).filter(o => o.air);
  if (game.bridges) for (const b of game.bridges.values()) {
    if (!b.open || isTunnel(b)) continue;
    const p = bridgePath(b);
    if (!PATHS[p] || PATHS[p].net !== 'road') continue;   // niente curve per binari e tram
    const [x, y] = bridgeTile(b, b.n - 1);
    out.push({ x, y, d: b.d, e: b.e[b.n - 1], ref: b.e[0], flow: skyBridgeFlow(b), path: p, b });
  }
  for (const o of list) if (o.B.air) out.push({ x: o.B.x, y: o.B.y, d: o.B.d, e: o.e2, ref: o.ref, flow: o.flow, path: o.path, ix: o });
  for (const j of out) j.used = list.find(o => o.A.x === j.x && o.A.y === j.y && o.A.d === j.d && Math.abs(o.e - j.e) < 0.01) || null;
  return out;
}
// la punta sul tile (x, y): prima quella libera
function skyJointAt(x, y) {
  const l = skyJoints().filter(j => j.x === x && j.y === y);
  return l.find(j => !j.used) || l[0] || null;
}
// i pezzi che partono dalla punta di ix, e quelli dopo
function skyDescendants(ix) {
  const out = [], list = (game.interchanges || []).filter(o => o.air);
  const walk = p => { if (!p.B.air) return; for (const o of list) if (o !== p && !out.includes(o) && o.A.x === p.B.x && o.A.y === p.B.y && o.A.d === p.B.d && Math.abs(o.e - p.e2) < 0.01) { out.push(o); walk(o); } };
  walk(ix);
  return out;
}
// ponte da cui parte la catena di ix (null se non c'è più)
function skyRootBridge(ix) {
  const js = skyJoints();
  for (let k = 0, cur = ix; k < 200 && cur; k++) { const j = js.find(q => q.used === cur); if (!j) return null; if (j.b) return j.b; cur = j.ix; }
  return null;
}
// pezzo alzato sul tile (x, y) (quello più in alto)
function skyPieceAt(x, y) { const l = RAMP.air && RAMP.air.get(y * game.size + x); return l && l.length ? l[l.length - 1].ix : null; }
// livelli liberi sotto le strade alzate del tile (Infinity se non ce ne sono)
function skyClear(x, y) {
  const l = RAMP.air && RAMP.air.get(y * game.size + x);
  if (!l || !l.length) return Infinity;
  return Math.min(...l.map(it => it.zmin)) - Math.max(...cornerHeights(x, y));
}
function skySpeed(ix) { return Math.min((PATHS[ix.path] && PATHS[ix.path].speed) || 1, SKY.speed); }

// quota lungo la curva: in piano per f1 tile all'inizio e f2 alla fine, in mezzo sale o scende dritta con gli attacchi
// morbidi. Restituisce la lunghezza del tratto che cambia quota
function skySetZ(pts, e1, e2, f1, f2) {
  let S = 0; const ss = [0];
  for (let i = 1; i < pts.length; i++) { S += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); ss.push(S); }
  const a = Math.min(f1, S * 0.2), b = Math.max(a + 1e-6, S - Math.min(f2, S * 0.4)), k = 0.2, vm = 1 / (1 - k);
  for (let i = 0; i < pts.length; i++) {
    const t = Math.max(0, Math.min(1, (ss[i] - a) / (b - a)));
    const f = t < k ? vm * t * t / (2 * k) : t > 1 - k ? 1 - vm * (1 - t) * (1 - t) / (2 * k) : vm * (t - k / 2);
    pts[i].z = e1 + (e2 - e1) * f;
  }
  return b - a;
}
// tile che servono per cambiare di dz livelli
function skyNeedLen(dz, air) { return Math.ceil(Math.abs(dz) * 1.25 / SKY.slope + SKY.flat + (air ? 1 : SKY.flat)); }

// linea di mezzo della curva alzata, dalla punta verso l'arrivo (null se la forma salvata non torna)
function skyPts(ix) {
  const A = ix.A, B = ix.B, D = DIRS[A.d], E = DIRS[B.d];
  const p0 = { x: A.x + 0.5 + D.dx * 0.5, y: A.y + 0.5 + D.dy * 0.5, a: rkAng(A.d) };
  const q1 = { x: B.x + 0.5 - E.dx * 0.5, y: B.y + 0.5 - E.dy * 0.5, a: rkAng(B.d) };
  let mid = [];
  if (Math.hypot(q1.x - p0.x, q1.y - p0.y) > 1e-6 || Math.cos(q1.a - p0.a) < 0.999999) {
    const w = airDubinsWords(p0.x, p0.y, p0.a, q1.x, q1.y, q1.a, ix.R).find(o => o[0] === ix.w);
    if (!w) return null;
    mid = rkDubinsPts(p0.x, p0.y, p0.a, w, ix.R);
    if (!mid.length || Math.hypot(mid[mid.length - 1].x - q1.x, mid[mid.length - 1].y - q1.y) > 0.08) return null;
    mid[mid.length - 1] = q1;
  }
  const pts = [p0, ...mid];
  if (B.air) for (let k = 1; k <= 20; k++) pts.push({ x: q1.x + E.dx * k / 20, y: q1.y + E.dy * k / 20, a: q1.a });
  if (pts.length < 2) return null;
  const L = skySetZ(pts, ix.e, ix.e2, SKY.flat, B.air ? 1 : SKY.flat);
  for (const p of pts) p.h = SKY.half;
  pts.slopeLen = L;
  return pts;
}
// corsie (svolte del traffico): una per senso, a destra
function skyMoves(ix) {
  const pts = skyPts(ix);
  if (!pts) return [];
  const o = ix.flow === 'two' ? RK_ROAD.lane : ix.path === 'oneway' ? 0 : 0.18, land = !ix.B.air, out = [];
  if (ix.flow !== 'in') {
    const fw = pts.map(p => Object.assign({}, p, { x: p.x - Math.sin(p.a) * o, y: p.y + Math.cos(p.a) * o }));
    out.push(Object.assign(cloverMove(fw, 'ramp'), { mwIn: 0, mwOut: 0, air: true, fw: true, roadIn: false, roadOut: land }));
  }
  if (ix.flow !== 'out') {
    const bk = pts.slice().reverse().map(p => Object.assign({}, p, { x: p.x + Math.sin(p.a) * o, y: p.y - Math.cos(p.a) * o, a: p.a + Math.PI }));
    out.push(Object.assign(cloverMove(bk, 'ramp'), { mwIn: 0, mwOut: 0, air: true, bk: true, roadIn: land, roadOut: false }));
  }
  return out;
}
// banda da disegnare: la linea di mezzo, larga un tile come l'impalcato dei ponti
function skyBands(ix) {
  const pts = skyPts(ix);
  if (!pts) return [];
  const hw = ix.path === 'motorway' || ix.path === 'highway';
  return [Object.assign(cloverMove(pts, 'road'), { style: hw ? 'hw' : 'road', air: true, one: ix.flow !== 'two', pair: ix.path === 'motorway' || ix.path === 'avenue' })];
}
// tile da non segnare e non disegnare: quello della punta e quello dove arriva a terra (ci cade solo il punto sul bordo)
function skySkipKeys(ix) {
  const N = game.size, s = new Set([ix.A.y * N + ix.A.x]);
  if (!ix.B.air) s.add(ix.B.y * N + ix.B.x);
  return s;
}

// ---------- controllo e piano ----------
// due bande si toccano? (stesso tile: punti a meno di una larghezza e a meno di SKY.gap livelli)
function skyBandsHit(P, r, ixA, Q, s, ixB) {
  for (let i = r[0]; i <= r[1]; i += 2) for (let j = s[0]; j <= s[1]; j += 2)
    if (Math.abs(rkZ(P[i], ixA) - rkZ(Q[j], ixB)) < SKY.gap && Math.hypot(P[i].x - Q[j].x, P[i].y - Q[j].y) < 0.96) return true;
  return false;
}
function skyCheck(ix) {
  const g = cloverGeo(ix), N = game.size, bad = [];
  const plan = { ok: false, msg: null, ix, bad, land: [], trees: [], cost: 0, newRoad: null };
  const band = g.bands[0];
  if (!band) return Object.assign(plan, { msg: TR('Qui la curva non ci sta'), ix: null });
  let msg = null;
  const why = (x, y, m) => { bad.push([x, y]); msg = msg || m; };
  const P = band.pts, S = P[P.length - 1].s, dz = ix.e2 - ix.e;
  if (P.some(p => p.x < 0.6 || p.y < 0.6 || p.x > N - 0.6 || p.y > N - 0.6)) msg = TR('Fuori dalla mappa');
  if (!msg && Math.abs(dz) > 1e-6 && Math.abs(dz) * 1.25 / P.slopeLen > SKY.slope + 1e-6)
    msg = ix.B.air ? TR('Per cambiare di {k} livelli la curva deve essere lunga almeno {n} tile: clicca più lontano', { k: Math.round(Math.abs(dz)), n: skyNeedLen(dz, true) })
      : TR('Per scendere a terra da qui servono almeno {n} tile: clicca più lontano', { n: skyNeedLen(dz, false) });
  let roadCost = 0;
  if (!ix.B.air) {   // dove arriva a terra: una strada dello stesso tipo o un prato (lì nasce un tile di strada)
    const x = ix.B.x, y = ix.B.y, t = inMap(x, y) && game.map[y][x];
    const dirWant = ix.flow === 'in' ? (ix.B.d + 2) % 4 : ix.B.d;
    if (!t) msg = msg || TR('Fuori dalla mappa');
    else if (t.path) {
      if (t.path !== ix.path || t.main || t.rb || t.bridge) why(x, y, TR('La strada alzata deve arrivare su una strada dello stesso tipo (o su un prato)'));
      else if (ix.flow !== 'two' && t.dir !== dirWant) why(x, y, TR('Il senso di marcia della strada dove arriva è al contrario'));
      else if (cornerHeights(x, y).some(h => h !== ix.e2)) why(x, y, TR('La strada dove comincia o finisce la curva deve essere in piano'));
    } else {
      if (t.building) why(x, y, TR("Dove finisce la rampa c'è un edificio"));
      else if (t.type === T.WATER) why(x, y, TR("Le rampe non possono andare sull'acqua"));
      else if (t.bridge || t.ramp || t.air || t.field) why(x, y, TR('Dove finisce la rampa il tile deve essere libero'));
      else if (cornerHeights(x, y).some(h => h !== ix.e2)) why(x, y, TR('Dove arriva a terra il prato deve essere in piano'));
      else { plan.newRoad = [x, y]; plan.newPath = ix.path; plan.newDir = dirWant; roadCost = PATHS[ix.path].cost; }
    }
  }
  const skip = skySkipKeys(ix);
  for (const [k, list] of g.cover) {
    if (skip.has(k)) continue;
    const x = k % N, y = (k - x) / N, t = game.map[y][x], zr = g.zr.get(k), top = Math.max(...cornerHeights(x, y));
    const others = RAMP.air.get(k);
    if (t.building) why(x, y, TR('Sotto la strada alzata ci sono degli edifici: demoliscili prima'));
    else if (t.bridge && !isTunnel(game.bridges.get(t.bridge.id))) why(x, y, TR("C'è già un ponte"));
    else if (others && others.some(it => it.ix !== ix && skyBandsHit(P, list.get(0), ix, cloverGeo(it.ix).bands[it.m].pts, [it.i0, it.i1], it.ix))) why(x, y, TR("C'è già una strada alzata"));
    else if ((t.path || t.ramp || t.field) && zr[0] - DECK_T + 0.4 < top + BRIDGE.clearPath) why(x, y, TR('Sopra strade, binari e campi servono almeno 2 livelli liberi: alza con ▲ o passa da un\'altra parte'));
    else if (zr[0] < top - 0.01) why(x, y, TR('Qui il terreno è più alto della strada: alza il livello con ▲'));
    else if (t.type === T.FOREST) plan.trees.push(k);
  }
  plan.cost = Math.max(1, Math.round(S)) * bridgeTileCost(ix.path) + plan.trees.length * COSTS.clearForest + roadCost;
  plan.roadCost = roadCost;
  if (!msg && game.money < plan.cost) msg = TR('Fondi insufficienti');
  plan.ok = !msg; plan.msg = msg;
  return plan;
}

// Piano della curva alzata dalla punta sul tile a fino al tile b (livello d'arrivo = game.roadLift, 0 = a terra)
function planSkyCurve(a, b) {
  const J = skyJointAt(a.x, a.y);
  if (!J) return { ok: false, start: a, bad0: true, msg: TR('Clicca sulla PUNTA della strada alzata: da lì la curva continua') };
  if (J.used) return { ok: false, start: a, bad0: true, msg: TR('Da questa punta parte già una curva') };
  if (typeof MW_ONLY !== 'undefined' && MW_ONLY && J.path !== 'motorway' && J.path !== 'highway') return { ok: false, start: a, bad0: true, msg: TR("Le curve alzate si fanno solo con l'autostrada: questa strada alzata può solo andare dritta o scendere") };
  if (!b || (a.x === b.x && a.y === b.y))
    return { ok: false, start: a, air: true, msg: TR("Ora clicca dove arriva la curva. {a} {b}: livello d'arrivo (\"A terra\" = scende fino al suolo)", { a: keyName(keyOf('liftDown')), b: keyName(keyOf('liftUp')) }) };
  const lift = game.roadLift || 0, land = lift <= 0, tb = game.map[b.y][b.x];
  const e2 = land ? (tb.path ? Math.max(...cornerHeights(b.x, b.y)) : tb.elev) : J.ref + lift;
  let Bs = [0, 1, 2, 3].map(d => ({ x: b.x, y: b.y, d, air: land ? undefined : true }));
  if (game.curveDir != null && !(land && tb.path)) Bs = Bs.filter(B => B.d === game.curveDir);   // direzione d'arrivo scelta con R
  const D = DIRS[J.d], p0 = { x: J.x + 0.5 + D.dx * 0.5, y: J.y + 0.5 + D.dy * 0.5, a: rkAng(J.d) };
  const cand = [], radii = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5];   // anche larghi: due carreggiate affiancate curvano una dentro l'altra
  for (const B of Bs) {
    const E = DIRS[B.d], q1 = { x: B.x + 0.5 - E.dx * 0.5, y: B.y + 0.5 - E.dy * 0.5, a: rkAng(B.d) }, dist = Math.hypot(q1.x - p0.x, q1.y - p0.y);
    if (dist < 1e-6 && Math.cos(q1.a - p0.a) > 0.999999) { cand.push({ B, R: radii[0], w: 'LSL', score: -100 }); continue; }   // il tile subito davanti: dritto
    for (const R of radii) for (const w of airDubinsWords(p0.x, p0.y, p0.a, q1.x, q1.y, q1.a, R)) {
      const len = (w[1] + w[2] + w[3]) * R;
      if (len > dist * 2.2 + 3 * Math.PI * R) continue;   // giri inutili
      cand.push({ B, R, w: w[0], score: len + 7 * (5 / R - 1) });
    }
  }
  cand.sort((p, q) => p.score - q.score);
  let first = null;
  for (const c of cand.slice(0, RAMPKIT.tries)) {
    const ix = { type: 'ramp', air: true, flow: J.flow, path: J.path, A: { x: J.x, y: J.y, d: J.d, j: 1 }, B: c.B, R: c.R, w: c.w, e: J.e, e2, ref: J.ref };
    const p = skyCheck(ix);
    if (p.ok) return Object.assign(p, { start: a, air: true });
    if (!first && p.ix) first = p;
  }
  return Object.assign(first || { ok: false, msg: TR('Qui la curva non ci sta') }, { start: a, ok: false, air: true });
}

function buildSkyPiece(plan) {
  if (!plan || !plan.ok) return { ok: false, msg: plan && plan.msg };
  if (game.money < plan.cost) return { ok: false, msg: TR('Fondi insufficienti') };
  if (!spend(plan.cost - (plan.roadCost || 0))) return { ok: false, msg: TR('Fondi insufficienti') };
  game.interchanges = game.interchanges || [];
  const ix = plan.ix, N = game.size;
  delete ix._geo;
  ix.id = game.interchanges.reduce((m, o) => Math.max(m, o.id), 0) + 1;
  ix.cost = plan.cost;
  for (const k of plan.trees) { const x = k % N, y = (k - x) / N; game.map[y][x].type = T.GRASS; }   // gli alberi sotto vengono tagliati
  if (plan.newRoad) {   // arrivata a terra su un prato: un tile di strada da cui continuare
    const keep = game.pathDir;
    if (PATHS[plan.newPath].oneway) game.pathDir = plan.newDir;
    useTool(plan.newPath, plan.newRoad[0], plan.newRoad[1]);
    game.pathDir = keep;
  }
  game.interchanges.push(ix);
  markClover(ix, ix.id);
  rampRebuild();
  game.terrVer = (game.terrVer || 0) + 1;
  game.pathVer = (game.pathVer || 0) + 1;
  game.elecVer = (game.elecVer || 0) + 1;
  game.dirty = true;
  return { ok: true, cost: plan.cost };
}
// toglie un pezzo alzato e tutti quelli che partono dalla sua punta; restituisce i soldi che tornano (metà)
function skyRemoveTree(ix) {
  let back = 0;
  for (const o of [...skyDescendants(ix), ix]) { back += cloverRefund(o); removeInterchange(o); }
  return back;
}
// un ponte demolito: via anche le curve che partivano dalla sua punta
function skyOnBridgeRemoved(b) {
  const j = skyJoints().find(q => q.b === b && q.used);
  if (j) game.money += skyRemoveTree(j.used);
}

// accanto al punto (px, py, quota z) passa un'altra strada alzata? (due carreggiate affiancate: lì niente guardrail né fianco)
function skyNear(px, py, z, ix) {
  const l = RAMP.air.get(Math.floor(py) * game.size + Math.floor(px));
  if (!l) return false;
  for (const it of l) {
    if (it.ix === ix) continue;
    const Q = cloverGeo(it.ix).bands[it.m].pts;
    for (let j = it.i0; j <= it.i1; j += 2) if (Math.abs(Q[j].z - z) < 1 && Math.hypot(Q[j].x - px, Q[j].y - py) < 0.5) return true;
  }
  return false;
}

// ---------- disegno ----------
// Strade alzate che passano sopra il tile (x, y): ombra, pile, impalcato ritagliato sul tile, fianco, parapetti.
// Si disegna dopo il tile e le auto a terra (come l'impalcato dei ponti), prima delle auto che ci passano sopra.
function drawSkyTile(c, x, y, detail) {
  const list = RAMP.air.get(y * game.size + x);
  if (!list) return;
  const t = game.map[y][x], zg = Math.max(...cornerHeights(x, y)), pick = brgPicking(c);
  const water = t.type === T.WATER, free = !(t.path || t.building || t.ramp || t.bridge);
  for (const it of list) {
    const ix = it.ix, band = cloverGeo(ix).bands[it.m], P = band.pts, H = SKY.half, n = P.length - 1;
    const at = (p, o, z) => iso(0, 0, p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, z);
    const off = (p, o) => at(p, o, p.z);
    const inTile = (p, o) => Math.floor(p.x - Math.sin(p.a) * o) === x && Math.floor(p.y + Math.cos(p.a) * o) === y;
    const i0 = Math.max(0, it.i0 - 2), i1 = Math.min(n, it.i1 + 2);
    let zt = -1e9, zb = 1e9;
    for (let i = i0; i <= i1; i++) { zt = Math.max(zt, P[i].z); zb = Math.min(zb, P[i].z); }
    const diamond = (za, zc, grow) => {   // rombo del tile tra le quote zc (sotto) e za (sopra), allargato di poco
      const cx = iso(0, 0, x + 0.5, y + 0.5, (za + zc) / 2);
      c.beginPath();
      for (const [u, v, z] of [[x, y, za], [x + 1, y, za], [x + 1, y, zc], [x + 1, y + 1, zc], [x, y + 1, zc], [x, y + 1, za]]) {
        const q = iso(0, 0, u, v, z), dx = q[0] - cx[0], dy = q[1] - cx[1], l = Math.hypot(dx, dy) || 1;
        c.lineTo(q[0] + dx / l * grow, q[1] + dy / l * grow);
      }
      c.closePath();
    };
    // ombra a terra (o sull'acqua)
    if (detail && !pick && zb - DECK_T > zg + 0.3) {
      c.save(); diamond(zg, zg, 0.3); c.clip();
      c.fillStyle = water ? 'rgba(8,30,60,0.2)' : 'rgba(10,20,10,0.17)'; c.beginPath();
      for (let i = i0; i <= i1; i++) c.lineTo(...at(P[i], -H + 0.06, zg));
      for (let i = i1; i >= i0; i--) c.lineTo(...at(P[i], H + 0.06, zg));
      c.closePath(); c.fill(); c.restore();
    }
    // pile: una colonna con il plinto e il pulvino ogni due tile, dove sotto il terreno è libero
    if (free) for (let i = it.i0; i <= it.i1; i++) {
      if (i % SKY.pier !== SKY.pier / 2 || !inTile(P[i], 0)) continue;
      const p = P[i], hgt = p.z - DECK_T - zg;
      if (hgt < 0.3) continue;
      const u = Math.max(0.14, Math.min(0.86, p.x - x)), v = Math.max(0.14, Math.min(0.86, p.y - y));
      const capH = 3, colTop = hgt * STEP - capH, fb = water ? 3 : 1.5, g0 = zg - (water ? 0.15 : 0);
      box(c, x, y, g0, u - 0.095, v - 0.095, u + 0.095, v + 0.095, fb, BRG.foot);
      box(c, x, y, g0 + fb / STEP, u - 0.07, v - 0.07, u + 0.07, v + 0.07, colTop - fb + (water ? 0.15 * STEP : 0), BRG.col);
      if (water && detail && !pick) {
        const q = iso(x, y, u, v, zg), k = 1 + 0.15 * Math.sin(animT * 2 + x + y);
        c.strokeStyle = 'rgba(230,245,255,0.35)'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(q[0], q[1] + 0.5, 4.6 * k, 2.3 * k, 0, 0, Math.PI * 2); c.stroke();
        animSeen = true;
      }
      box(c, x, y, zg + colTop / STEP, u - 0.13, v - 0.13, u + 0.13, v + 0.13, capH, BRG.cap);
    }
    // fianco che si vede (trave di cemento); dove la strada è bassa sul terreno il muro pieno fino a terra
    const sides = [], meds = [];
    for (let i = Math.max(0, it.i0 - 1); i < Math.min(n, it.i1 + 1); i++) {
      const p = P[i], q = P[i + 1];
      for (const sg of [-1, 1]) {
        const f = (-Math.sin(p.a) + Math.cos(p.a)) * sg;   // > 0 = il fianco guarda verso lo schermo
        const mx = (p.x + q.x) / 2 - Math.sin(p.a) * sg * H, my = (p.y + q.y) / 2 + Math.cos(p.a) * sg * H;
        if (RAMP.airN > 1) {   // accanto c'è l'altra carreggiata? (ricordato per pezzo: cambia solo con gli svincoli)
          if (!band._nr || band._nr.ver !== RAMP.ver) band._nr = { ver: RAMP.ver, a: new Int8Array(2 * n + 2) };
          const k = 2 * i + (sg > 0 ? 1 : 0);
          if (!band._nr.a[k]) band._nr.a[k] = skyNear(mx - Math.sin(p.a) * sg * 0.15, my + Math.cos(p.a) * sg * 0.15, p.z, ix) ? 1 : 2;
          if (band._nr.a[k] === 1) { meds.push([i, sg]); continue; }
        }
        if (Math.floor(mx - Math.sin(p.a) * sg * -0.01) !== x || Math.floor(my + Math.cos(p.a) * sg * -0.01) !== y) continue;
        sides.push([i, sg, f]);
      }
    }
    const nyw = p => { const s = Math.sin(p.a), k = Math.cos(p.a); return k * k / (s * s + k * k || 1); };   // 1 = fianco verso +y (chiaro), 0 = verso +x
    for (const [i, sg, f] of sides) {
      if (f <= 0.02) continue;
      const p = P[i], q = P[i + 1], o = sg * H, col = mixHex(BRG.fasciaR, BRG.fasciaL, nyw(p));
      if (Math.min(p.z, q.z) - DECK_T < zg + 0.9) {   // muro fino a terra
        c.fillStyle = mixHex(col, '#5f5c57', 0.25); c.beginPath();
        c.moveTo(...at(p, o, p.z - DECK_T)); c.lineTo(...at(q, o, q.z - DECK_T)); c.lineTo(...at(q, o, Math.min(zg, q.z - DECK_T))); c.lineTo(...at(p, o, Math.min(zg, p.z - DECK_T))); c.closePath(); c.fill();
      }
    }
    // impalcato: la strada, ritagliata sul rombo del tile alla sua quota
    c.save(); diamond(zt, zb, 1.6); c.clip();
    const Q = P.slice(i0, i1 + 1), k0 = i0 - (i0 === 0 ? 2 : 0);
    if (i0 === 0) Q.unshift(rkExt(P[0], -0.08));
    if (i1 === n && !ix.B.air) Q.push(rkExt(P[n], 0.08));
    if (band.style === 'road') rampRoadBand(c, Q, off, detail, k0, band.one);
    else {
      c.fillStyle = HW_COLORS[0]; c.beginPath();
      for (let i = 0; i < Q.length; i++) c.lineTo(...off(Q[i], -H));
      for (let i = Q.length - 1; i >= 0; i--) c.lineTo(...off(Q[i], H));
      c.closePath(); c.fill();
    }
    if (detail && band.one && band.pair) {   // carreggiata a due corsie: tratteggio bianco in mezzo
      c.strokeStyle = '#e9e9e2'; c.lineWidth = 0.7; c.globalAlpha = 0.85;
      for (let i = -(((k0 % 12) + 12) % 12); i < Q.length - 1; i += 12) {
        const a = Math.max(0, i), b = Math.min(Q.length - 1, i + 6);
        if (b <= a) continue;
        c.beginPath(); for (let k = a; k <= b; k++) c.lineTo(...off(Q[k], 0)); c.stroke();
      }
      c.globalAlpha = 1;
    }
    for (const [i, sg] of meds) {   // spartitraffico tra le due carreggiate affiancate: ognuna disegna la sua metà
      const p = P[i], q = P[i + 1], o1 = sg * (H + 0.02), o2 = sg * (H - 0.06);
      c.fillStyle = '#b4b8be'; c.beginPath();
      c.moveTo(...off(p, o1)); c.lineTo(...off(q, o1)); c.lineTo(...off(q, o2)); c.lineTo(...off(p, o2)); c.closePath(); c.fill();
      if (detail) aline(c, off(p, o2), off(q, o2), '#8d9197', 0.6, 0.7);
    }
    c.restore();
    for (const [i, sg, f] of sides) {   // trave: fianco, copertina chiara, gocciolatoio
      if (f <= 0.02) continue;
      const p = P[i], q = P[i + 1], o = sg * H;
      c.fillStyle = mixHex(BRG.fasciaR, BRG.fasciaL, nyw(p)); c.beginPath();
      c.moveTo(...at(p, o, p.z)); c.lineTo(...at(q, o, q.z)); c.lineTo(...at(q, o, q.z - DECK_T)); c.lineTo(...at(p, o, p.z - DECK_T)); c.closePath(); c.fill();
      if (detail) {
        c.fillStyle = BRG.coping; c.beginPath();
        c.moveTo(...at(p, o, p.z)); c.lineTo(...at(q, o, q.z)); c.lineTo(...at(q, o, q.z - 0.09)); c.lineTo(...at(p, o, p.z - 0.09)); c.closePath(); c.fill();
        aline(c, at(p, o, p.z - DECK_T), at(q, o, q.z - DECK_T), BRG.drip, 0.8, 1);
      }
    }
    // parapetti (autostrada: guardrail), prima quello dietro
    const hw = band.style === 'hw', ro = H - 0.035, up = (pt, dz) => [pt[0], pt[1] - dz];
    for (const [i, sg, f] of sides.slice().sort((a, b) => a[2] - b[2])) {
      const p = P[i], q = P[i + 1], A = at(p, sg * ro, p.z), B = at(q, sg * ro, q.z), back = f <= 0;
      if (hw) {
        if (i % 6 === 0) { c.fillStyle = '#3d4249'; c.fillRect(A[0] - 0.4, A[1] - 3, 0.8, 3); }
        aline(c, up(A, 2.6), up(B, 2.6), '#c9ced4', 1, 1);
        if (detail) aline(c, up(A, 3.1), up(B, 3.1), '#eef1f4', 0.8, 0.4);
        continue;
      }
      if (i % (detail ? 3 : 8) === 0) aline(c, A, up(A, 3.6), BRG.post, back ? 0.8 : 1, 0.7);
      if (detail) aline(c, up(A, 1.9), up(B, 1.9), BRG.post, 0.8, 0.5);
      aline(c, up(A, 3.6), up(B, 3.6), BRG.rail, 1, 1);
      if (detail && !pick && back && i % 60 === 30) {   // un lampione ogni tre tile sul lato dietro
        const C = at(p, 0, p.z), dx = (C[0] - A[0]) * 0.32, dy = (C[1] - A[1]) * 0.32;
        aline(c, A, up(A, 15), BRG.lamp, 1, 1.1);
        aline(c, up(A, 15), [A[0] + dx, A[1] - 15 + dy], BRG.lamp, 1, 0.9);
        c.fillStyle = '#fff3b0'; c.fillRect(A[0] + dx - 1.1, A[1] - 15 + dy, 2.2, 0.9);
      }
    }
    // punta che finisce per aria (nessuna curva attaccata): testata e transenna bianca e rossa
    if (ix.B.air && !ix._kid && inTile(P[n - 1], 0)) {
      const p = P[n], a = at(p, -H, p.z), b = at(p, H, p.z);
      if (Math.cos(p.a) + Math.sin(p.a) > 0.02) {   // la testata guarda verso lo schermo
        c.fillStyle = mixHex(BRG.fasciaL, BRG.fasciaR, nyw(p)); c.beginPath();
        c.moveTo(...a); c.lineTo(...b); c.lineTo(...at(p, H, p.z - DECK_T)); c.lineTo(...at(p, -H, p.z - DECK_T)); c.closePath(); c.fill();
      }
      const pt = k => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      for (const k of [0.06, 0.5, 0.94]) { const q = pt(k); aline(c, q, [q[0], q[1] - 4.4], '#3d4249', 1, 0.9); }
      for (let k = 0; k < 6; k++) {
        const q = pt(0.04 + 0.92 * k / 6), r = pt(0.04 + 0.92 * (k + 1) / 6);
        c.fillStyle = k % 2 ? '#f4f4ef' : '#d8402f';
        c.beginPath(); c.moveTo(q[0], q[1] - 4.6); c.lineTo(r[0], r[1] - 4.6); c.lineTo(r[0], r[1] - 2.2); c.lineTo(q[0], q[1] - 2.2); c.closePath(); c.fill();
      }
    }
  }
}
// altezza in pixel della strada alzata più alta sul tile (per scegliere il tile sotto il mouse)
function skyTopPx(x, y) { const l = RAMP.air && RAMP.air.size && RAMP.air.get(y * game.size + x); return l && l.length ? l[l.length - 1].zmax * STEP + 6 : 0; }
// numero che cambia quando cambia quello che si vede sopra il tile (vista da lontano, farcache.js)
function skyTileSig(x, y) {
  const l = RAMP.air && RAMP.air.size && RAMP.air.get(y * game.size + x);
  if (!l) return 0;
  let h = 0; for (const it of l) h = Math.imul(h ^ (it.ix.id * 131 + it.i0 + (it.ix._kid ? 7 : 0)), 53) | 0;
  return h;
}
