// Svincolo a quadrifoglio (10/12, l'utente ha visto la prova tools/dev/clover-proposal.js e ha detto "mettilo nella
// versione di test"). Si mette con UN clic sull'incrocio di due autostrade a carreggiate (una passa sopra l'altra
// con il cavalcavia che il gioco fa da solo). Pezzi fissi, a filo dei tile, come SimCity 4: 4 anelli a terra per
// le svolte a sinistra e 4 curve esterne (diagonali a 45 gradi) per quelle a destra. Si esce e si entra sempre a
// destra, come in autostrada.
// game.interchanges = [{ id, cu, cv, e }]: (cu, cv) = punto in mezzo dei 4 tile dell'incrocio (angolo dei tile),
// e = quota del prato dello svincolo. La forma si ricalcola sempre dagli stessi numeri (cloverGeo), così nei
// salvataggi bastano il centro e la quota.
// Traffico: ogni svolta è una catena di nodi "rampa" (livello L >= 2 in nodeKey/nodeOf, vehicles.js): dal tile
// d'autostrada prima dell'uscita si passa al primo nodo, poi uno dopo l'altro fino al tile d'autostrada dopo
// l'immissione. Ogni nodo ha i suoi due punti (in mezzo al tile e sul bordo), come i tile normali in routePoints.

const CLOVER = {
  R: 4,          // raggio degli anelli (centro a 5,5 tile dal centro dello svincolo)
  OUT: 11.5,     // distanza dall'autostrada del tratto dritto delle curve esterne
  RO: 3,         // raggio della curva esterna
  RD: 3,         // raggio delle curvette delle diagonali
  START: 20,     // le curve esterne escono 20 tile prima dell'incrocio
  HALF: 0.42,    // mezza larghezza della rampa
  speed: 1.3,    // velocità sulle rampe (autostrada 2.2)
  tileCost: 120, // per tile di prato occupato
  roadTileCost: 25, // lo stesso per le curve di strada normale (ramps.js, ix.two)
};

let RAMP = { nodes: [], from: new Map(), draw: new Map(), arms: new Map(), air: new Map(), tips: new Set(), ver: 0 };   // air = strade alzate per tile, tips = ponti con una curva attaccata alla punta (elevated.js)
// la strada normale (x, y) ha un braccio verso d perché lì comincia o finisce una rampa (uscita fatta a mano)
function rampArm(x, y, d) { const a = RAMP.arms.size && RAMP.arms.get(y * game.size + x); return !!(a && a[d]); }

// ---------- forma: rettilinei, curve e spostamenti laterali (coordinate relative al centro) ----------
function clTurtle(x, y, a) {
  const pts = [{ x, y, a }], ST = 0.05;
  const T = {
    straight(L) {
      if (L <= 1e-6) return T;
      const n = Math.max(1, Math.ceil(L / ST)), ca = Math.cos(a), sa = Math.sin(a);
      for (let k = 1; k <= n; k++) pts.push({ x: x + ca * L * k / n, y: y + sa * L * k / n, a });
      x += ca * L; y += sa * L; return T;
    },
    turn(deg, R) {   // deg > 0 = a destra
      const s = Math.sign(deg), cx = x - Math.sin(a) * R * s, cy = y + Math.cos(a) * R * s, th0 = a - s * Math.PI / 2, d = deg * Math.PI / 180;
      const n = Math.ceil(Math.abs(d) * R / ST);
      for (let k = 1; k <= n; k++) { const th = th0 + d * k / n; pts.push({ x: cx + Math.cos(th) * R, y: cy + Math.sin(th) * R, a: a + d * k / n }); }
      x = cx + Math.cos(th0 + d) * R; y = cy + Math.sin(th0 + d) * R; a += d; return T;
    },
    scurve(lat, L) {   // spostamento di lato (lat > 0 = a destra) in L tile, morbido
      const ca = Math.cos(a), sa = Math.sin(a), rx = -sa, ry = ca, n = Math.ceil(L / ST);
      for (let k = 1; k <= n; k++) {
        const t = k / n, s = t * t * (3 - 2 * t);
        pts.push({ x: x + ca * L * t + rx * lat * s, y: y + sa * L * t + ry * lat * s, a: a + Math.atan(lat * 6 * t * (1 - t) / L) });
      }
      x += ca * L + rx * lat; y += sa * L + ry * lat; return T;
    },
    get x() { return x; }, get y() { return y; }, pts,
  };
  return T;
}
// svolta a sinistra (da chi va verso +u a chi va verso -v): esce a destra, anello di 270 gradi, entra a destra
function clLoop() { return clTurtle(4, 0.7, 0).scurve(0.8, 1.5).turn(270, CLOVER.R).scurve(-0.8, 1.5).pts; }
// svolta a destra (da +u a +v): esce presto, diagonale a 45 gradi lontano dall'anello, curva, entra a destra
function clOuter() {
  const { RD, OUT, RO } = CLOVER, lat = OUT - 1.5 - 2 * RD * (1 - Math.SQRT1_2);
  const p = clTurtle(-CLOVER.START, 0.7, 0).scurve(0.8, 1.5).turn(45, RD).straight(lat * Math.SQRT2).turn(-45, RD);
  p.straight(-1.5 - RO - p.x).turn(90, RO).scurve(-0.8, 1.5);
  return p.pts;
}
const clDir = a => { const dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a)); return DIRS.findIndex(D => D.dx === dx && D.dy === dy); };

// Una svolta nel mondo: punti, tile attraversati (nodi), tile d'autostrada prima (M) e dopo (T)
function cloverMove(pts, kind) {
  let s = 0; pts[0].s = 0;
  for (let i = 1; i < pts.length; i++) { s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); pts[i].s = s; }
  const runs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const tx = Math.floor((pts[i].x + pts[i + 1].x) / 2), ty = Math.floor((pts[i].y + pts[i + 1].y) / 2), last = runs[runs.length - 1];
    if (last && last.x === tx && last.y === ty) { last.i1 = i + 1; continue; }
    if (last && Math.abs(last.x - tx) + Math.abs(last.y - ty) > 1) {   // passa da un angolo: il tile in mezzo più vicino
      const p = pts[i], a = [last.x, ty], b = [tx, last.y];
      const m = Math.hypot(a[0] + 0.5 - p.x, a[1] + 0.5 - p.y) < Math.hypot(b[0] + 0.5 - p.x, b[1] + 0.5 - p.y) ? a : b;
      runs.push({ x: m[0], y: m[1], i0: i, i1: i });
    }
    runs.push({ x: tx, y: ty, i0: i, i1: i + 1 });
  }
  const din = clDir(pts[0].a), dout = clDir(pts[pts.length - 1].a), f = runs[0], l = runs[runs.length - 1];
  return {
    kind, pts, runs, din, dout,
    M: [f.x - DIRS[din].dx, f.y - DIRS[din].dy], T: [l.x + DIRS[dout].dx, l.y + DIRS[dout].dy],
  };
}

// Forma completa di uno svincolo (con la memoria: non cambia mai)
function cloverGeo(ix) {
  if (ix._geo) return ix._geo;
  const mvs = [];
  if (ix.type === 'loop' || ix.type === 'ramp') mvs.push(...rampKitMoves(ix));   // pezzi messi a mano (ramps.js)
  else for (let k = 0; k < 4; k++) for (const [kind, f] of [['loop', clLoop], ['outer', clOuter]]) {
    const pts = f().map(q => {
      let x = q.x, y = q.y; for (let i = 0; i < k; i++) [x, y] = [-y, x];
      return { x: x + ix.cu, y: y + ix.cv, a: q.a + k * Math.PI / 2 };
    });
    mvs.push(cloverMove(pts, kind));
  }
  // tile coperti dall'asfalto (per svolta: primo e ultimo punto che lo toccano, per disegnarlo)
  // bande da disegnare: di solito una per svolta; la strada curva a doppio senso (ramps.js, ix.two) ha due svolte
  // (una corsia per senso) ma UNA banda sola, larga come una strada normale
  const bands = ix.type === 'ramp' && (ix.two || ix.air) ? rampKitBands(ix) : mvs;
  const cover = new Map();   // chiave tile -> Map(banda -> [i0, i1])
  const N = game.size, tz = new Map(), zr = new Map();   // tz: quota del terreno sotto le rampe in salita (ramps.js); zr: quota più bassa e più alta della banda nel tile
  bands.forEach((mv, m) => {
    // strada larga un tile: fino a 0,49 dal centro (con 0,5 un rettilineo lungo i tile "toccava" anche la fila accanto,
    // che restava segnata e bloccata senza motivo)
    const wide = mv.style === 'road' || mv.air ? 0.49 / 0.45 : 1, last = mv.pts.length - 1;
    mv.pts.forEach((p, i) => {
      if (mv.air && (i === 0 || i === last)) return;   // strada alzata: i due punti sui bordi stanno a cavallo di due tile
      for (const o0 of [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45]) {
        const o = o0 * wide;
        const x = Math.floor(p.x - Math.sin(p.a) * o), y = Math.floor(p.y + Math.cos(p.a) * o);
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const k = y * N + x;
        if (p.z != null) { const f = Math.floor(p.z + 1e-6); if (!tz.has(k) || f < tz.get(k)) tz.set(k, f); const r = zr.get(k); if (r) { r[0] = Math.min(r[0], p.z); r[1] = Math.max(r[1], p.z); } else zr.set(k, [p.z, p.z]); }
        if (!cover.has(k)) cover.set(k, new Map());
        const r = cover.get(k).get(m);
        if (r) { r[0] = Math.min(r[0], i); r[1] = Math.max(r[1], i); } else cover.get(k).set(m, [i, i]);
      }
    });
  });
  const extra = [];   // strade normali dove comincia o finisce una rampa fatta a mano: segnate anche loro (non si cambiano)
  for (const mv of mvs) { if (mv.roadIn && inMap(...mv.M)) extra.push(mv.M[1] * N + mv.M[0]); if (mv.roadOut && inMap(...mv.T)) extra.push(mv.T[1] * N + mv.T[0]); }
  ix._geo = { mvs, bands, cover, extra, tz, zr };
  return ix._geo;
}

// Bordi liberi della rampa (righe bianche e guardrail): non sull'autostrada e non sopra un'altra rampa.
// Si calcolano una volta quando lo svincolo è a posto (l'autostrada non cambia: non si demolisce con lo svincolo)
function cloverEdges(ix) {
  const g = cloverGeo(ix);
  if (g.edges) return g.edges;
  if (ix.air) return g.edges = g.bands.map(mv => mv.pts.map(() => [true, true, true, true]));   // strada alzata: sopra a tutto
  const grid = new Map(), gk = (x, y) => Math.floor(x * 2) + ',' + Math.floor(y * 2);
  g.bands.forEach((mv, m) => mv.pts.forEach(p => { const k = gk(p.x, p.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([p.x, p.y, m]); }));
  const free = (x, y, m) => {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (!inMap(tx, ty) || game.map[ty][tx].path) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = grid.get((Math.floor(x * 2) + i) + ',' + (Math.floor(y * 2) + j)); if (!l) continue;
      for (const [qx, qy, o] of l) if (o !== m && Math.hypot(qx - x, qy - y) < CLOVER.HALF - 0.03) return false;
    }
    return true;
  };
  g.edges = g.bands.map((mv, m) => mv.pts.map(p => {
    const H = p.h || CLOVER.HALF, at = o => [p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o];
    return [free(...at(-H - 0.02), m), free(...at(H + 0.02), m), free(...at(-H + 0.11), m), free(...at(H - 0.11), m)];   // guardrail sx, dx, riga sx, dx
  }));
  return g.edges;
}

// ---------- dove si può mettere ----------
const isMw = (x, y, d) => inMap(x, y) && game.map[y][x].path === 'motorway' && game.map[y][x].dir === d;
// centro dello svincolo vicino al tile (x, y): incrocio di due autostrade a carreggiate, una sopra l'altra
function findCloverCenter(x, y) {
  let best = null, bd = 1e9;
  for (let cv = y - 4; cv <= y + 5; cv++) for (let cu = x - 4; cu <= x + 5; cu++) {
    if (!inMap(cu - 1, cv - 1) || !inMap(cu, cv)) continue;
    // in un tile dell'incrocio c'è un'autostrada a terra e sopra il ponte dell'altra
    const t = game.map[cv - 1][cu - 1], over = bridgeOver(t);
    if (t.path !== 'motorway' || !over || bridgePath(over) !== 'motorway') continue;
    // autostrada lungo x: riga cv-1 verso -x, riga cv verso +x; lungo y: colonna cu-1 verso +y, colonna cu verso -y
    let ok = true;
    for (const o of [-7, 6]) {
      if (!isMw(cu + o, cv - 1, 3) || !isMw(cu + o, cv, 1)) ok = false;
      if (!isMw(cu - 1, cv + o, 2) || !isMw(cu, cv + o, 0)) ok = false;
    }
    if (!ok) continue;
    const d = Math.hypot(cu - 0.5 - x, cv - 0.5 - y);
    if (d < bd) { bd = d; best = { cu, cv }; }
  }
  return best;
}

// Piano dello svincolo per il clic su (tile.x, tile.y). Dal 12/12 (l'utente: "non va, deve essere come l'uscita /
// entrata") è fatto con i pezzi a mano di ramps.js: 4 anelli e 4 curve esterne, ognuno cercato dove ci sta (uscite e
// entrate su tratti dritti e in piano, anche a quote diverse tra un pezzo e l'altro). La forma fissa di prima (21 tile
// dritti e in piano da ogni parte) non andava quasi mai nelle mappe vere; resta solo per gli svincoli già costruiti.
function planClover(tile) {
  if (!tile) return null;
  const c = rkCrossingNear(tile);
  if (!c) return { ok: false, msg: TR("Clicca sull'incrocio di due autostrade a carreggiate (una passa sopra l'altra)") };
  const p = planCloverKit(c);
  if (p.ok && game.money < p.cost) return Object.assign({}, p, { ok: false, msg: TR('Fondi insufficienti') });
  return p;
}

function buildClover(plan) {
  if (!plan) return { ok: false };
  if (!plan.ok) return { ok: false, msg: plan.msg };
  if (game.money < plan.cost) return { ok: false, msg: TR('Fondi insufficienti') };
  const grp = (game.interchanges || []).reduce((m, o) => Math.max(m, o.id, o.grp || 0), 0) + 1;
  let cost = 0;
  for (const part of plan.parts) {
    const r = buildRampKit(part);
    if (!r.ok) return Object.assign(r, { cost });
    part.ix.grp = grp; cost += r.cost;
  }
  RK_CLOVER_CACHE.key = null;
  return { ok: true, cost };
}
function markClover(ix, id) {
  const N = game.size;
  const g = cloverGeo(ix);
  if (ix.air) {   // strada alzata (elevated.js): sotto resta il terreno com'è, i tile sono segnati t.air
    for (const k of g.cover.keys()) { const x = k % N, y = (k - x) / N; if (id) game.map[y][x].air = id; else delete game.map[y][x].air; }
    for (const k of g.extra || []) { const x = k % N, y = (k - x) / N; if (id) game.map[y][x].ramp = id; else delete game.map[y][x].ramp; }
    return;
  }
  for (const k of [...g.cover.keys(), ...(g.extra || [])]) { const x = k % N, y = (k - x) / N; if (id) game.map[y][x].ramp = id; else delete game.map[y][x].ramp; }
}
function interchangeAt(x, y) { const t = inMap(x, y) && game.map[y][x]; return t && t.ramp ? (game.interchanges || []).find(o => o.id === t.ramp) : null; }
// demolito: le auto sulle rampe spariscono (ci riproveranno), il prato resta
function removeInterchange(ix) {
  const keys = new Set(RAMP.nodes.filter(n => n.ix === ix).map(n => nodeKey(n.x, n.y, n.L)));
  const gone = vehicles.filter(v => v.keys && [...keys].some(k => v.keys.has(k)));
  // anche quelli che passeranno di lì con un altro numero di nodo dopo il ricalcolo: tutti quelli sulle rampe
  for (const v of vehicles) if (!gone.includes(v) && v.tiles && v.tiles.some(t => t[2] >= 2)) gone.push(v);
  vehicles = vehicles.filter(v => !gone.includes(v));
  for (const v of gone) v.cancel && v.cancel();
  markClover(ix, 0);
  game.interchanges = game.interchanges.filter(o => o !== ix);
  for (const o of game.interchanges) markClover(o, o.id);   // tile in comune (non dovrebbero esserci)
  rampRebuild();
  game.elecVer = (game.elecVer || 0) + 1;
  game.dirty = true;
}
const CLOVER_REFUND = 0.5;   // demolito: si riprende metà di quello che era costato
function cloverRefund(ix) { return Math.floor((ix.cost || cloverGeo(ix).cover.size * CLOVER.tileCost) * CLOVER_REFUND); }
// i pezzi di un quadrifoglio (stesso grp) si tolgono insieme
function interchangeGroup(ix) { return ix.grp ? (game.interchanges || []).filter(o => o.grp === ix.grp) : [ix]; }

// ---------- rete delle rampe (vehicles.js la usa in driveNeighbors / nodeOf / routePoints) ----------
function rampRebuild() {
  const nodes = [], from = new Map(), draw = new Map(), arms = new Map(), air = new Map(), tips = new Set(), airMv = [];
  const arm = (x, y, d) => { const k = y * game.size + x; if (!arms.has(k)) arms.set(k, [false, false, false, false]); arms.get(k)[d] = true; };
  const enter = (k, j) => { if (!from.has(k)) from.set(k, []); from.get(k).push([nodes[j].x, nodes[j].y, nodes[j].L]); };
  for (const ix of game.interchanges || []) {
    const g = cloverGeo(ix);
    g.mvs.forEach((mv, m) => {
      const first = nodes.length;
      mv.runs.forEach((r, j) => {
        const mid = mv.pts[Math.round((r.i0 + r.i1) / 2)], ex = mv.pts[j === mv.runs.length - 1 ? mv.pts.length - 1 : r.i1];
        nodes.push({ ix, m, x: r.x, y: r.y, L: nodes.length + 2, air: !!ix.air, speed: ix.air ? skySpeed(ix) : ix.two ? PATHS.road.speed || 1 : CLOVER.speed,
          mid: [mid.x, mid.y, mid.z != null ? mid.z : ix.e], exit: [ex.x, ex.y, ex.z != null ? ex.z : ix.e], next: null });
      });
      for (let j = first; j < nodes.length; j++) nodes[j].next = j < nodes.length - 1 ? [nodes[j + 1].x, nodes[j + 1].y, nodes[j + 1].L] : [mv.T[0], mv.T[1], 0];
      if (mv.roadIn) arm(mv.M[0], mv.M[1], mv.din);   // rampa che parte da una strada normale: lì la strada ha il braccio
      if (mv.roadOut) arm(mv.T[0], mv.T[1], (mv.dout + 2) % 4);
      if (ix.air) {   // strada alzata: i capi per aria si collegano dopo (alla punta del ponte o al pezzo accanto)
        airMv.push({ ix, mv, first, last: nodes.length - 1 });
        if (mv.roadIn) enter(nodeKey(mv.M[0], mv.M[1], 0), first);
        if (!mv.roadOut) nodes[nodes.length - 1].next = null;
        return;
      }
      enter(nodeKey(mv.M[0], mv.M[1], 0), first);
    });
    for (const [k, list] of g.cover) {
      if (ix.air) {
        if (!air.has(k)) air.set(k, []);
        for (const [m, r] of list) { const z = g.zr.get(k); air.get(k).push({ ix, m, i0: r[0], i1: r[1], zmin: z[0], zmax: z[1] }); }
        continue;
      }
      if (!draw.has(k)) draw.set(k, []);
      for (const [m, r] of list) draw.get(k).push({ ix, m, i0: r[0], i1: r[1] });
    }
  }
  for (const l of air.values()) l.sort((a, b) => a.zmin - b.zmin);
  // strade alzate (elevated.js): dalla punta del ponte (nodo dell'impalcato) o dal pezzo prima, e ritorno
  if (airMv.length) {
    const joints = skyJoints();
    for (const o of game.interchanges) if (o.air) o._kid = false;
    for (const r of airMv) {
      const j = joints.find(q => q.used === r.ix);   // la punta da cui parte questo pezzo
      if (!j) { if (r.mv.bk) nodes[r.last].next = null; continue; }
      if (j.b) tips.add(j.b.id); else j.ix._kid = true;
      const p = j.ix ? airMv.find(q => q.ix === j.ix && !!q.mv.fw === !!r.mv.fw) : null;   // la stessa corsia del pezzo prima
      if (r.mv.fw) { if (j.b) enter(nodeKey(j.x, j.y, 1), r.first); else if (p) nodes[p.last].next = [nodes[r.first].x, nodes[r.first].y, nodes[r.first].L]; }
      else nodes[r.last].next = j.b ? [j.x, j.y, 1] : p ? [nodes[p.first].x, nodes[p.first].y, nodes[p.first].L] : null;
    }
  }
  RAMP = { nodes, from, draw, arms, air, tips, airN: (game.interchanges || []).filter(o => o.air).length, ver: RAMP.ver + 1 };
}
// dati da salvare di uno svincolo (senza la forma calcolata)
// capi [x0, y0, x1, y1] di ogni rampa o curva: cavi della corrente e tubi dell'acqua ci passano sotto come sotto un
// ponte (economy.js, water.js), altrimenti dopo una curva le case restavano senza luce e senz'acqua
function rampEnds() {
  const out = [];
  for (const ix of game.interchanges || []) {
    if (ix.air) {   // strada alzata arrivata a terra: dalla testa del ponte da cui parte tutto fino al tile d'arrivo
      const b = ix.B.air ? null : skyRootBridge(ix);
      if (b) out.push([b.x0, b.y0, ix.B.x, ix.B.y]);
      continue;
    }
    for (const mv of cloverGeo(ix).mvs) if (inMap(...mv.M) && inMap(...mv.T)) out.push([mv.M[0], mv.M[1], mv.T[0], mv.T[1]]);
  }
  return out;
}
function ixSave(o) { const r = {}; for (const k in o) if (k[0] !== '_') r[k] = o[k]; return r; }
// rampe ricostruite dopo il caricamento (i tile segnati non si salvano)
function cloverLoaded() {
  game.interchanges = (game.interchanges || []).map(ixSave);
  for (const ix of game.interchanges) markClover(ix, ix.id);
  rampRebuild();
}

// ---------- disegno ----------
// Rampe che passano sul tile (x, y): asfalto ritagliato sul rombo del tile, righe bianche, guardrail.
// Chiamata da drawTile dopo il terreno (prato) o dopo l'autostrada (dove la rampa esce e entra).
function drawRampTile(c, x, y, detail) {
  const list = RAMP.draw.get(y * game.size + x);
  if (!list) return;
  const H = CLOVER.HALF, zg = game.map[y][x].elev;
  for (const it of list) {
    const ix = it.ix, mv = cloverGeo(ix).bands[it.m], P = mv.pts, E = detail ? cloverEdges(ix)[it.m] : null;
    const offz = (p, o, z) => iso(0, 0, p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, z);
    const off = (p, o) => offz(p, o, rkZ(p, ix));
    const i0 = Math.max(0, it.i0 - 2), i1 = Math.min(P.length - 1, it.i1 + 2);
    let zt = -1e9; for (let i = i0; i <= i1; i++) zt = Math.max(zt, rkZ(P[i], ix));
    const raised = zt > zg + 0.01;
    c.save();
    // rombo del tile allargato di poco: il bordo (1 px) del prato dei tile disegnati dopo copriva l'asfalto e si
    // vedevano righe verdi a ogni giunta; così ogni tile ripassa anche il filo del vicino. Con la rampa in salita il
    // ritaglio va dal terreno alla quota più alta della rampa nel tile (scarpata compresa)
    const cx = iso(0, 0, x + 0.5, y + 0.5, (zt + zg) / 2), grow = raised ? 2.4 : 1.6;
    c.beginPath();
    for (const [u, v, z] of [[x, y, zt], [x + 1, y, zt], [x + 1, y, zg], [x + 1, y + 1, zg], [x, y + 1, zg], [x, y + 1, zt]]) {
      const q = iso(0, 0, u, v, z), dx = q[0] - cx[0], dy = q[1] - cx[1], l = Math.hypot(dx, dy) || 1;
      c.lineTo(q[0] + dx / l * grow, q[1] + dy / l * grow);
    }
    c.closePath(); c.clip();
    if (raised) {   // scarpata d'erba sotto la rampa in salita
      for (const sg of [-1, 1]) for (let i = i0; i < i1; i++) {
        const p = P[i], q = P[i + 1], za = rkZ(p, ix), zb = rkZ(q, ix);
        if (za <= zg + 0.01 && zb <= zg + 0.01) continue;
        const o = sg * ((p.h || H) + 0.04), lit = (-Math.sin(p.a) + Math.cos(p.a)) * sg > 0;
        c.fillStyle = lit ? '#6f9c47' : '#557f37';
        c.beginPath(); c.moveTo(...offz(p, o, za)); c.lineTo(...offz(q, o, zb)); c.lineTo(...offz(q, o * 1.25, zg)); c.lineTo(...offz(p, o * 1.25, zg)); c.closePath(); c.fill();
      }
    }
    // ai capi la banda va un pelo oltre il bordo del tile: il bordo verde del prato faceva una riga sulla giunta
    const Q = P.slice(i0, i1 + 1), k0 = i0 - (i0 === 0 ? 2 : 0);
    if (i0 === 0) Q.unshift(rkExt(P[0], -0.08));
    if (i1 === P.length - 1) Q.push(rkExt(P[i1], 0.08));
    if (mv.style === 'road') { rampRoadBand(c, Q, off, detail, k0); c.restore(); continue; }   // strada normale curva (ramps.js)
    c.fillStyle = HW_COLORS[0]; c.beginPath();
    for (let i = 0; i < Q.length; i++) c.lineTo(...off(Q[i], -(Q[i].h || H)));
    for (let i = Q.length - 1; i >= 0; i--) c.lineTo(...off(Q[i], Q[i].h || H));
    c.closePath(); c.fill();
    if (detail) {   // righe bianche dei bordi dove la rampa è sul prato
      for (const [sg, f] of [[-1, 2], [1, 3]]) {
        c.strokeStyle = '#e9e9e2'; c.globalAlpha = 0.85; c.lineWidth = 0.7; c.beginPath();
        let on = false;
        for (let i = i0; i <= i1; i++) { if (E[i][f]) { const q = off(P[i], sg * ((P[i].h || H) - 0.11)); on ? c.lineTo(...q) : c.moveTo(...q); on = true; } else on = false; }
        c.stroke(); c.globalAlpha = 1;
      }
    }
    c.restore();
  }
  // guardrail (alti un po': si disegnano senza ritaglio, solo i pezzi che stanno in questo tile)
  for (const it of list) {
    const ix = it.ix, mv = cloverGeo(ix).bands[it.m], P = mv.pts, E = cloverEdges(ix)[it.m];
    if (mv.style === 'road') continue;   // niente guardrail sulle strade normali
    for (const [sgn, f] of [[-1, 0], [1, 1]]) {
      for (let i = Math.max(0, it.i0 - 1); i < Math.min(P.length - 1, it.i1 + 1); i += 2) {
        const p = P[i], q = P[Math.min(P.length - 1, i + 2)], o = sgn * ((p.h || H) + 0.02);
        if (!E[i][f] || !E[Math.min(P.length - 1, i + 2)][f]) continue;
        const ax = p.x - Math.sin(p.a) * o, ay = p.y + Math.cos(p.a) * o, bx = q.x - Math.sin(q.a) * o, by = q.y + Math.cos(q.a) * o;
        if (Math.floor((ax + bx) / 2) !== x || Math.floor((ay + by) / 2) !== y) continue;
        const A = iso(0, 0, ax, ay, rkZ(p, ix)), B = iso(0, 0, bx, by, rkZ(q, ix));
        if (!detail) { aline(c, [A[0], A[1] - 1.5], [B[0], B[1] - 1.5], '#b9bec4', 1, 1); continue; }
        aline(c, A, B, '#3d3d44', 0.6, 0.6);
        if (i % 6 === 0) { c.fillStyle = '#3d4249'; c.fillRect(A[0] - 0.4, A[1] - 3, 0.8, 3); }
        aline(c, [A[0], A[1] - 2.6], [B[0], B[1] - 2.6], '#c9ced4', 1, 1);
        aline(c, [A[0], A[1] - 3.1], [B[0], B[1] - 3.1], '#eef1f4', 0.8, 0.4);
      }
    }
  }
}
// il guardrail dell'autostrada sparisce dove accanto c'è una rampa (uscita e immissione)
// Strada normale curva (a doppio senso): marciapiedi rialzati, asfalto e mezzeria gialla come i tile di strada
// (render.js). Q = punti da disegnare, off(p, o) = punto a o tile dal centro della banda, k0 = indice del primo punto
// lungo la strada (per il tratteggio)
function rampRoadBand(c, Q, off, detail, k0, noMid) {
  const HB = RK_ROAD.half, HA = RK_ROAD.asphalt, n = Q.length - 1, up = detail ? SW_UP : 0;
  const strip = (a, b, col, ya, yb) => {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i <= n; i++) { const q = off(Q[i], a); c.lineTo(q[0], q[1] - (ya || 0)); }
    for (let i = n; i >= 0; i--) { const q = off(Q[i], b); c.lineTo(q[0], q[1] - (yb || 0)); }
    c.closePath(); c.fill();
  };
  const edge = (o, col, w, al, dy) => {
    c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = al; c.beginPath();
    for (let i = 0; i <= n; i++) { const q = off(Q[i], o); c.lineTo(q[0], q[1] - (dy || 0)); }
    c.stroke(); c.globalAlpha = 1;
  };
  strip(-HB, HB, ROAD_COLOR);
  for (const sg of [-1, 1]) {
    if (up) { strip(sg * HA, sg * HA, SIDE_CURB, 0, up); strip(sg * HB, sg * HB, SIDE_CURB, 0, up); }   // fianchi del cordolo (si vede quello verso chi guarda)
    strip(sg * HA, sg * HB, SIDEWALK, up, up);                                                           // piano del marciapiede, rialzato
    if (!detail) continue;
    edge(sg * (HA + (HB - HA) / 2), SIDE_JOINT, 0.4, 0.5, up);
    edge(sg * HA, SIDE_LIGHT, 0.5, 0.8, up);
    edge(sg * HB, SIDE_LIGHT, 0.5, 0.8, up);
  }
  if (!detail || noMid) return;
  c.strokeStyle = '#e8c84a'; c.lineWidth = 0.7; c.globalAlpha = 0.9;   // mezzeria gialla tratteggiata
  for (let i = -(((k0 % 8) + 8) % 8); i < n; i += 8) {
    const a = Math.max(0, i), b = Math.min(n, i + 4);
    if (b <= a) continue;
    c.beginPath(); for (let k = a; k <= b; k++) c.lineTo(...off(Q[k], 0)); c.stroke();
  }
  c.globalAlpha = 1;
}
// un punto della rampa spostato di s tile lungo la marcia (per allungare un po' i capi sotto il bordo del tile vicino)
function rkExt(p, s) { return Object.assign({}, p, { x: p.x + Math.cos(p.a) * s, y: p.y + Math.sin(p.a) * s }); }
function rampBeside(x, y, e) {
  const nx = x + DIRS[e].dx, ny = y + DIRS[e].dy;
  return inMap(nx, ny) && !!game.map[ny][nx].ramp && !game.map[ny][nx].path && !!game.map[y][x].ramp;
}

// Anteprima con lo strumento in mano (11/12, l'utente: "come la versione fantasma"): le rampe vere (asfalto, righe
// bianche, guardrail) disegnate su una tela a parte e messe sopra la città trasparenti, come la strada in anteprima
// (roadline.js); bordo sottile verde (si può) o rosso (no), tile rossi dove non si può, freccia del senso di marcia
let RAMP_GHOST = null;
function drawCloverPlan(c, plan) {
  if (plan && plan.parts) {   // quadrifoglio a pezzi: ogni pezzo come il fantasma dell'uscita, poi i tile rossi
    for (const p of plan.parts) drawCloverPlan(c, Object.assign({}, p, { ok: plan.ok, bad: [] }));
    c.save(); c.globalAlpha = 0.5;
    for (const [x, y] of plan.bad || []) { const t = inMap(x, y) && game.map[y][x]; if (t) poly(c, [iso(x, y, 0, 0, t.elev), iso(x, y, 1, 0, t.elev), iso(x, y, 1, 1, t.elev), iso(x, y, 0, 1, t.elev)], '#e0402a'); }
    c.restore();
    return;
  }
  if (!plan || !plan.ix) return;
  const g = cloverGeo(plan.ix), z = plan.ix.e, H = CLOVER.HALF, E = cloverEdges(plan.ix), ixp = plan.ix;
  const W = (u, v, zz) => iso(0, 0, u, v, zz != null ? zz : z);
  const cv = c.canvas;
  if (!RAMP_GHOST) RAMP_GHOST = document.createElement('canvas');
  if (RAMP_GHOST.width !== cv.width || RAMP_GHOST.height !== cv.height) { RAMP_GHOST.width = cv.width; RAMP_GHOST.height = cv.height; }
  const gc = RAMP_GHOST.getContext('2d');
  gc.setTransform(1, 0, 0, 1, 0, 0); gc.clearRect(0, 0, cv.width, cv.height);
  gc.setTransform(c.getTransform());
  if (plan.newRoad) {   // dove la rampa finisce sul prato: il pezzo di strada che verrà messo
    const [x, y] = plan.newRoad, zr = rkEndE(ixp, 1);
    poly(gc, [iso(x, y, 0, 0, zr), iso(x, y, 1, 0, zr), iso(x, y, 1, 1, zr), iso(x, y, 0, 1, zr)], plan.newPath === 'motorway' ? HW_COLORS[0] : ROAD_COLOR);
  }
  g.bands.forEach((mv, m) => {
    const P = mv.pts, Em = E[m], off = (p, o) => W(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, rkZ(p, ixp));
    if (mv.style === 'road') { rampRoadBand(gc, P, off, true, 0, mv.one); return; }
    gc.fillStyle = HW_COLORS[0]; gc.beginPath();
    for (let i = 0; i < P.length; i++) gc.lineTo(...off(P[i], -(P[i].h || H)));
    for (let i = P.length - 1; i >= 0; i--) gc.lineTo(...off(P[i], P[i].h || H));
    gc.closePath(); gc.fill();
    for (const [sg, f] of [[-1, 2], [1, 3]]) {   // righe bianche dei bordi
      gc.strokeStyle = '#e9e9e2'; gc.lineWidth = 0.7; gc.beginPath();
      let on = false;
      for (let i = 0; i < P.length; i++) { if (Em[i][f]) { const q = off(P[i], sg * ((P[i].h || H) - 0.11)); on ? gc.lineTo(...q) : gc.moveTo(...q); on = true; } else on = false; }
      gc.stroke();
    }
    for (const [sg, f] of [[-1, 0], [1, 1]]) {   // guardrail
      for (let i = 0; i < P.length - 1; i += 2) {
        const j = Math.min(P.length - 1, i + 2), p = P[i], q = P[j], o = sg * ((p.h || H) + 0.02);
        if (!Em[i][f] || !Em[j][f]) continue;
        const A = W(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, rkZ(p, ixp)), B = W(q.x - Math.sin(q.a) * o, q.y + Math.cos(q.a) * o, rkZ(q, ixp));
        aline(gc, A, B, '#3d3d44', 0.6, 0.6);
        if (i % 6 === 0) { gc.fillStyle = '#3d4249'; gc.fillRect(A[0] - 0.4, A[1] - 3, 0.8, 3); }
        aline(gc, [A[0], A[1] - 2.6], [B[0], B[1] - 2.6], '#c9ced4', 1, 1);
      }
    }
  });
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = plan.ok ? 0.68 : 0.4;
  c.drawImage(RAMP_GHOST, 0, 0);
  c.restore();
  // contorno (12/12, l'utente: "il fantasma deve vedersi bene"): solo sui bordi liberi della rampa (dove esce/entra
  // dall'autostrada il bordo verso l'autostrada non si disegna: prima faceva ghirigori sopra le corsie), con un
  // alone largo e una riga sottile; frecce che scorrono al centro della corsia nel senso di marcia
  c.save();
  const col = plan.ok ? '#5dff7a' : '#ff5d5d';
  g.bands.forEach((mv, m) => {
    const P = mv.pts, Em = E[m], off = (p, o) => W(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o, rkZ(p, ixp));
    const two = mv.style === 'road' && !mv.one, HB = mv.air ? SKY.half : null;
    if (mv.air) {   // strada alzata: righe tratteggiate fino a terra, così si capisce a che altezza passa
      c.globalAlpha = 0.55; c.strokeStyle = col; c.lineWidth = 0.8; c.setLineDash([2, 2]);
      for (let i = 10; i < P.length; i += 20) {
        const p = P[i], tx = Math.floor(p.x), ty = Math.floor(p.y); if (!inMap(tx, ty)) continue;
        c.beginPath(); c.moveTo(...W(p.x, p.y, p.z)); c.lineTo(...W(p.x, p.y, Math.max(...cornerHeights(tx, ty)))); c.stroke();
      }
      c.setLineDash([]);
    }
    for (const [sg, f, wf] of [[-1, 0, 2], [1, 1, 3]]) {
      const runs = []; let cur = null;
      for (let i = 0; i < P.length; i++) {
        if (Em[i][f] || Em[i][wf]) { if (!cur) runs.push(cur = []); cur.push(off(P[i], sg * ((HB || P[i].h || H) + 0.03))); }
        else cur = null;
      }
      for (const r of runs) {
        if (r.length < 3) continue;
        for (const [w, a] of [[3.2, 0.22], [1, 0.95]]) {
          c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round';
          c.beginPath(); for (const q of r) c.lineTo(...q); c.stroke();
        }
      }
    }
    // frecce a punta (chevron) ogni ~2,2 tile che scorrono piano lungo la rampa
    const step = 44, sh = Math.floor((animT * 18) % step);
    for (const lane of two ? [1, -1] : [0]) for (let i = 12 + (lane < 0 ? step - sh : sh); i < P.length - 12; i += step) {
      const p = P[i], fw = [Math.cos(p.a) * (lane || 1), Math.sin(p.a) * (lane || 1)], sd = [-fw[1], fw[0]], hw = two ? 0.09 : Math.min(0.2, (p.h || H) * 0.6);
      const cx0 = p.x + sd[0] * (two ? RK_ROAD.lane : 0), cy0 = p.y + sd[1] * (two ? RK_ROAD.lane : 0);
      const at = (f, s) => W(cx0 + fw[0] * f + sd[0] * s, cy0 + fw[1] * f + sd[1] * s, rkZ(p, ixp));
      const pts = [at(-0.14, -hw), at(0.12, 0), at(-0.14, hw)];
      for (const [w, cc, a] of [[2.6, 'rgba(20,40,25,0.55)', 1], [1.4, '#ffffff', 0.95]]) {
        c.globalAlpha = a; c.strokeStyle = cc; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round';
        c.beginPath(); for (const q of pts) c.lineTo(...q); c.stroke();
      }
    }
  });
  if (typeof animSeen !== 'undefined') animSeen = true;
  c.globalAlpha = 0.5;
  for (const [x, y] of plan.bad || []) {
    const t = inMap(x, y) && game.map[y][x]; if (!t) continue;
    poly(c, [iso(x, y, 0, 0, t.elev), iso(x, y, 1, 0, t.elev), iso(x, y, 1, 1, t.elev), iso(x, y, 0, 1, t.elev)], '#e0402a');
  }
  c.restore();
}
