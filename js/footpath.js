// ---------- Vie pedonali, ponti pedonali e piazzole di fine strada (0.62.0, 24/12, dalla lista dell'utente dopo il
// confronto con Cities: Skylines II: "piazzole di fine strada, vie pedonali, percorsi e ponti pedonali") ----------
// VIA PEDONALE: percorso `footpath` (rete 'foot': le auto non ci passano, niente cavi né tubi sotto). Si trascina come
// le strade; dove attraversa l'acqua, una strada o un binario diventa da sola un PONTE PEDONALE (i ponti di sempre,
// con l'impalcato di legno: drawRailDeck in trains.js). I passanti ci camminano (pedWalkable, pedLinked) e passano da
// una via pedonale a una strada sullo stesso livello; attraversano a piedi anche i ponti delle strade normali e
// quelli pedonali (planWalk e pedPoints in people.js). Chi abita entro FOOT.near tile da una via pedonale va a piedi più
// lontano (FOOT.walkMul: meno auto in giro, tripsTick in traffic.js) ed è un po' più felice (FOOT.happy, city.js).
// PIAZZOLA DI FINE STRADA: strumento `culdesac` sull'ultimo tile di una strada normale senza uscita (t.cds, salvato come
// `cds`): slargo tondo con l'aiuola in mezzo. Si disegna solo finché la strada lì finisce (cdsLinks === 1).
const FOOT = { near: 2, walkMul: 1.6, happy: 2, side: 0.1 };
// si passa a piedi dal tile (x, y) verso d? Tra due strade vale roadLinked; tra una via pedonale e una strada (o
// un'altra via) basta che il bordo in comune sia alla stessa quota
function pedLinked(x, y, d) {
  if (roadLinked(x, y, d)) return true;
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  if (!inMap(nx, ny)) return false;
  const a = game.map[y][x].path, b = game.map[ny][nx].path;
  if (!(a === 'footpath' || b === 'footpath') || !pedWalkable(x, y) || !pedWalkable(nx, ny)) return false;
  const h = cornerHeights(x, y);
  for (const k of EDGES[d]) if (h[k] !== neighborCornerHeight(x, y, d, k)) return false;
  return true;
}
// ponte che si attraversa a piedi: strade normali e vie pedonali (non autostrade, binari, tunnel, ponti lasciati per aria)
function pedBridge(b) {
  if (!b || isTunnel(b) || b.open) return false;
  const p = bridgePath(b);
  return p === 'footpath' || p === 'road' || p === 'oneway' || p === 'dirt';
}
// quante vie pedonali ci sono (contate una volta per ogni cambio delle strade)
function footCount() {
  const F = game.foot;
  if (F && F.map === game.map && F.v === (game.pathVer || 0)) return F.n;
  let n = 0; const N = game.size;
  for (const k of game.pathKeys) { const x = k % N; if (game.map[(k - x) / N][x].path === 'footpath') n++; }
  game.foot = { map: game.map, v: game.pathVer || 0, n };
  return n;
}
// la casa ha una via pedonale entro FOOT.near tile?
function footNear(h) {
  if (!footCount()) return false;
  const v = game.pathVer || 0;
  if (h._fpv === v && h._fpm === game.map) return h._fpn;
  const D = dimsOf(h), R = FOOT.near, N = game.size; let near = false;
  for (let y = Math.max(0, h.ay - R); y <= Math.min(N - 1, h.ay + D.h - 1 + R) && !near; y++)
    for (let x = Math.max(0, h.ax - R); x <= Math.min(N - 1, h.ax + D.w - 1 + R); x++) if (game.map[y][x].path === 'footpath') { near = true; break; }
  h._fpv = v; h._fpm = game.map; h._fpn = near;
  return near;
}
function footMul(h) { return footNear(h) ? FOOT.walkMul : 1; }

// ---- disegno della via pedonale: lastre chiare larghe un terzo di tile, con il bordo e le fughe ----
const FOOT_COL = { top: '#d8d0bd', edge: '#a89f8a', alt: '#c9bfa8', joint: '#b3aa95', wood: '#b08d5c', wood2: '#96764a' };
function drawFootTile(c, P, links, x, y, detail, deck) {
  const W = 0.17, arms = [0, 1, 2, 3].filter(d => links[d]);
  if (deck) {   // ponte pedonale: tavole di legno su tutto l'impalcato
    sbFill(c, [P(0.06, 0.06), P(0.94, 0.06), P(0.94, 0.94), P(0.06, 0.94)], FOOT_COL.wood);
    const alongU = links[1] || links[3];
    if (detail) for (let k = 1; k < 8; k++) { const f = 0.06 + k * 0.11; aline(c, alongU ? P(f, 0.06) : P(0.06, f), alongU ? P(f, 0.94) : P(0.94, f), FOOT_COL.wood2, 0.7, 0.5); }
    return;
  }
  // un braccio dal centro fino al bordo d (rettangolo nel piano del tile)
  const arm = d => {
    const D = DIRS[d], a = [0.5 + D.dx * 0.5, 0.5 + D.dy * 0.5], s = [-D.dy, D.dx];
    return [P(0.5 - s[0] * W, 0.5 - s[1] * W), P(a[0] - s[0] * W, a[1] - s[1] * W), P(a[0] + s[0] * W, a[1] + s[1] * W), P(0.5 + s[0] * W, 0.5 + s[1] * W)];
  };
  const mid = [P(0.5 - W, 0.5 - W), P(0.5 + W, 0.5 - W), P(0.5 + W, 0.5 + W), P(0.5 - W, 0.5 + W)];
  sbFill(c, mid, FOOT_COL.top);
  for (const d of arms) sbFill(c, arm(d), FOOT_COL.top);
  if (!detail) return;
  const H = k => hash(x || 0, y || 0, k);
  // bordo di pietra sui lati liberi e fughe delle lastre
  const edge = (p, q) => aline(c, p, q, FOOT_COL.edge, 0.9, 0.6);
  for (let d = 0; d < 4; d++) {
    const D = DIRS[d], s = [-D.dy, D.dx];
    if (links[d]) {
      const a = [0.5 + D.dx * 0.5, 0.5 + D.dy * 0.5], m = [0.5 + D.dx * W, 0.5 + D.dy * W];
      for (const k of [-1, 1]) edge(P(m[0] + s[0] * W * k, m[1] + s[1] * W * k), P(a[0] + s[0] * W * k, a[1] + s[1] * W * k));
      for (const f of [0.25, 0.5, 0.75]) { const q = [m[0] + (a[0] - m[0]) * f, m[1] + (a[1] - m[1]) * f]; aline(c, P(q[0] - s[0] * W, q[1] - s[1] * W), P(q[0] + s[0] * W, q[1] + s[1] * W), FOOT_COL.joint, 0.6, 0.4); }
    } else { const m = [0.5 + D.dx * W, 0.5 + D.dy * W]; edge(P(m[0] - s[0] * W, m[1] - s[1] * W), P(m[0] + s[0] * W, m[1] + s[1] * W)); }
  }
  if (H(3) < 0.5) sbFill(c, [P(0.5 - W * 0.8, 0.5 - W * 0.8), P(0.5, 0.5 - W * 0.8), P(0.5, 0.5), P(0.5 - W * 0.8, 0.5)], FOOT_COL.alt);
  // ogni tanto un lampioncino basso o un vaso di fiori accanto alla via
  const side = arms.length === 2 && arms[0] % 2 === arms[1] % 2 ? (arms[0] % 2 === 1 ? [0, 1] : [1, 0]) : null;   // via dritta: di lato
  if (side && (x + y) % 3 === 0) {
    const k = H(9) < 0.5 ? -1 : 1, p = P(0.5 + side[0] * k * 0.3, 0.5 + side[1] * k * 0.3);
    if (H(11) < 0.55) { c.fillStyle = '#3a4046'; c.fillRect(p[0] - 0.3, p[1] - 3.2, 0.6, 3.2); c.fillStyle = '#ffe9a0'; c.fillRect(p[0] - 0.6, p[1] - 4.1, 1.2, 0.9); if (typeof nightLamp === 'function') nightLamp(c, [p[0], p[1] - 3.6], [p[0], p[1]], x + y); }
    else { c.fillStyle = '#8a6a4a'; c.fillRect(p[0] - 1, p[1] - 1.1, 2, 1.1); c.fillStyle = ['#e0567a', '#f2c23a', '#ffffff'][Math.floor(H(13) * 3)]; c.fillRect(p[0] - 0.9, p[1] - 1.9, 0.8, 0.8); c.fillRect(p[0] + 0.1, p[1] - 2.1, 0.8, 0.8); c.fillStyle = '#4f9a47'; c.fillRect(p[0] - 0.3, p[1] - 1.5, 0.6, 0.5); }
  }
}

// ---- piazzola di fine strada ----
function cdsLinks(x, y) { let n = 0; for (let d = 0; d < 4; d++) if (roadLinked(x, y, d) || (typeof bridgeFromHead === 'function' && bridgeFromHead(x, y, d))) n++; return n; }
function cdsCheck(x, y, t) {
  if (t.cds) return { silent: true };
  if (t.path !== 'road' || t.main || t.bridge || t.ramp || t.air || t.rb) return { msg: TR('La piazzola si mette in fondo a una strada normale') };
  if (cdsLinks(x, y) !== 1) return { msg: TR("La piazzola va sull'ultimo tile di una strada senza uscita") };
  const h = cornerHeights(x, y);
  if (Math.max(...h) !== Math.min(...h)) return { msg: TR('La piazzola vuole un tile in piano') };
  return null;
}
// sopra il tile di strada già disegnato (fondo chiuso: marciapiede su tre lati): tutto il tile diventa marciapiede
// rialzato e l'asfalto resta un tondo (con il cordolo che si vede dalla parte lontana), con l'aiuola e un alberello in mezzo
function drawCulDeSac(c, P, links, x, y, detail) {
  const R = 0.43, N = 28, up = typeof SW_UP === 'number' ? SW_UP : 1.1;
  const d0 = links.findIndex(Boolean), D = DIRS[d0 < 0 ? 0 : d0];
  const lift = p => [p[0], p[1] - up];
  sbFill(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)].map(lift), SIDEWALK);
  const ring = []; for (let k = 0; k < N; k++) { const q = k / N * Math.PI * 2; ring.push(P(0.5 + Math.cos(q) * R, 0.5 + Math.sin(q) * R)); }
  if (detail) {   // fughe delle lastre: dal tondo verso gli angoli e i lati
    for (let k = 0; k < 8; k++) { const q = k / 8 * Math.PI * 2 + Math.PI / 8, m = Math.max(Math.abs(Math.cos(q)), Math.abs(Math.sin(q))); aline(c, lift(P(0.5 + Math.cos(q) * R, 0.5 + Math.sin(q) * R)), lift(P(0.5 + Math.cos(q) * 0.5 / m, 0.5 + Math.sin(q) * 0.5 / m)), SIDE_JOINT, 0.7, 0.5); }
  }
  // asfalto: il tondo e la corsia verso la strada. Dalla parte vicina il marciapiede (rialzato) copre il bordo
  // dell'asfalto, da quella lontana si vede il fianco del cordolo
  const s = [-D.dy, D.dx], HW = 0.35, a0 = Math.sqrt(R * R - HW * HW) - 0.02;
  const LP = (al, sd) => P(0.5 + D.dx * al + s[0] * sd, 0.5 + D.dy * al + s[1] * sd);
  const cy = P(0.5, 0.5)[1], gap = [], near = [];
  for (let k = 0; k < N; k++) { const q = k / N * Math.PI * 2, u = Math.cos(q) * R, v = Math.sin(q) * R; gap.push(u * D.dx + v * D.dy > 0 && Math.abs(u * s[0] + v * s[1]) < HW); near.push(ring[k][1] > cy); }
  sbFill(c, ring.map((p, k) => near[k] && !gap[k] ? lift(p) : p), ROAD_COLOR);
  const sn = LP(0.4, HW)[1] > LP(0.4, -HW)[1] ? 1 : -1;   // da che parte sta il bordo vicino della corsia
  const fA = LP(a0, -HW * sn), fB = LP(0.5, -HW * sn), nA = LP(a0, HW * sn), nB = LP(0.5, HW * sn);
  // (la corsia va un po' oltre il bordo del tile: il marciapiede rialzato sporge di SW_UP sopra il tile dietro)
  sbFill(c, [LP(0, -0.3 * sn), fA, LP(0.58, -HW * sn), lift(LP(0.58, HW * sn)), lift(nA), LP(0, 0.3 * sn)], ROAD_COLOR);
  sbFill(c, [fA, fB, lift(fB), lift(fA)], SIDE_CURB);
  for (let k = 0; k < N; k++) {   // fianco del cordolo: un poligono per ogni tratto lontano
    if (near[k] || gap[k]) continue;
    const run = [k]; while (run.length < N && !near[(run[run.length - 1] + 1) % N] && !gap[(run[run.length - 1] + 1) % N]) run.push((run[run.length - 1] + 1) % N);
    if (run.length > 1 && (k === 0 ? (near[N - 1] || gap[N - 1] || run.length === N) : true)) sbFill(c, run.map(j => ring[j]).concat(run.slice().reverse().map(j => lift(ring[j]))), SIDE_CURB);
    if (k + run.length >= N) break; k += run.length - 1;
  }
  if (detail) {   // spigolo chiaro del marciapiede intorno al tondo e lungo la corsia
    c.strokeStyle = SIDE_LIGHT; c.lineWidth = 0.4; c.beginPath();
    for (let k = 0; k < N; k++) { const j = (k + 1) % N; if (gap[k] || gap[j]) continue; const p = lift(ring[k]), q = lift(ring[j]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
    for (const [p, q] of [[fA, fB], [nA, nB]]) { const lp = lift(p), lq = lift(q); c.moveTo(lp[0], lp[1]); c.lineTo(lq[0], lq[1]); }
    c.stroke();
  }
  // aiuola in mezzo con il bordo di pietra e un alberello
  const isl = [], isl2 = []; for (let k = 0; k < 16; k++) { const q = k / 16 * Math.PI * 2; isl.push(P(0.5 + Math.cos(q) * 0.15, 0.5 + Math.sin(q) * 0.15)); isl2.push(lift(P(0.5 + Math.cos(q) * 0.12, 0.5 + Math.sin(q) * 0.12))); }
  sbFill(c, isl, SIDE_CURB); sbFill(c, isl.map(lift), SIDE_LIGHT); sbFill(c, isl2, typeof seasonGreen === 'function' ? seasonGreen('#5ead49') : '#5ead49');
  if (detail) {
    const p = P(0.5, 0.5);
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0] + 0.6, p[1] - up + 0.3, 2.4, 1.1, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6b4a2e'; c.fillRect(p[0] - 0.35, p[1] - up - 3, 0.7, 3);
    c.fillStyle = '#3f8f3c'; c.beginPath(); c.ellipse(p[0], p[1] - up - 4.6, 2.3, 2.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#58ad4e'; c.beginPath(); c.ellipse(p[0] - 0.6, p[1] - up - 5.3, 1.3, 1.3, 0, 0, Math.PI * 2); c.fill();
  }
}

// ---- ponte pedonale: passerella stretta di tavole su una trave d'acciaio verde, pile sottili, ringhiere ----
// (i ponti di sempre, bridges.js, con path 'footpath': drawBridgeSpan di infra.js chiama drawFootSpan; la ringhiera
// davanti si disegna dopo chi ci cammina sopra, drawRailDeckFront in trains.js -> drawFootSpanFront)
const FOOT_BRG = { hw: 0.2, t: 0.2, beamL: '#4f8f7f', beamR: '#3b7466', beamLine: '#2c5a4f', col: { l: '#b9bec4', r: '#959ca4', t: '#cfd4d9', plain: true } };
function footSpanGeo(x, y, b, i) {
  const h = deckCorners(b, i), alongU = DIRS[b.d].dx !== 0;
  // punto lungo il ponte (a da 0 a 1) e di traverso (s: negativo = dietro, positivo = verso lo schermo); dz = livelli più giù
  const Q = (a, s, dz) => alongU ? iso(x, y, a, 0.5 + s, heightIn(h, a, 0.5 + s) - (dz || 0)) : iso(x, y, 0.5 + s, a, heightIn(h, 0.5 + s, a) - (dz || 0));
  return { h, alongU, Q, W: FOOT_BRG.hw };
}
function footRailing(c, G, front) {
  const s = front ? G.W - 0.02 : -G.W + 0.02;
  brgRailing(c, G.Q(0, s), G.Q(1, s), !front);
}
function drawFootSpan(c, x, y, b, i, noFront) {
  const G = footSpanGeo(x, y, b, i), { Q, W, h, alongU } = G, T0 = FOOT_BRG.t;
  const ground = Math.max(...cornerHeights(x, y)), under = game.map[y] && game.map[y][x], water = under && under.type === T.WATER;
  const deckLow = heightIn(h, 0.5, 0.5) - T0, free = !(under && (under.path || under.building));
  const pick = typeof brgPicking === 'function' && brgPicking(c);
  if (DETAIL && !pick && deckLow > ground + 0.1) {   // ombra della passerella a terra o sull'acqua
    const g = (a, s) => alongU ? iso(x, y, a, 0.5 + s, ground) : iso(x, y, 0.5 + s, a, ground);
    const pts = [g(0, -W + 0.1), g(1, -W + 0.1), g(1, W + 0.12), g(0, W + 0.12)];
    c.fillStyle = water ? 'rgba(8,30,60,0.2)' : 'rgba(10,20,10,0.18)';
    c.beginPath(); pts.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
  }
  if (deckLow > ground + 0.15 && free) {   // una pila sottile al centro, con il plinto (in acqua più alto)
    const fb = water ? 3 : 1.5, g0 = ground - (water ? 0.15 : 0), colH = (deckLow - ground) * STEP + (water ? 0.15 * STEP : 0);
    box(c, x, y, g0, 0.43, 0.43, 0.57, 0.57, fb, BRG.foot);
    box(c, x, y, g0 + fb / STEP, 0.465, 0.465, 0.535, 0.535, Math.max(0.5, colH - fb), FOOT_BRG.col);
  }
  // trave d'acciaio (il fianco che si vede) e tavole
  poly(c, [Q(0, W), Q(1, W), Q(1, W, T0), Q(0, W, T0)], alongU ? FOOT_BRG.beamL : FOOT_BRG.beamR);
  if (DETAIL) { aline(c, Q(0, W, T0), Q(1, W, T0), FOOT_BRG.beamLine, 0.9, 0.8); aline(c, Q(0, W, 0.05), Q(1, W, 0.05), '#ffffff', 0.25, 0.6); for (const a of [0.25, 0.5, 0.75]) aline(c, Q(a, W, 0.04), Q(a, W, T0), FOOT_BRG.beamLine, 0.5, 0.5); }
  poly(c, [Q(0, -W), Q(1, -W), Q(1, W), Q(0, W)], FOOT_COL.wood);
  if (DETAIL) for (let k = 1; k < 8; k++) aline(c, Q(k / 8, -W), Q(k / 8, W), FOOT_COL.wood2, 0.7, 0.5);
  footRailing(c, G, false);
  if (!noFront) footRailing(c, G, true);
  if (b.open && i === b.n - 1) {   // punta di una passerella che finisce per aria: transenna bianca e rossa
    const e = DIRS[b.d].dx + DIRS[b.d].dy > 0 ? 1 : 0, a = Q(e, -W), q = Q(e, W);
    for (let k = 0; k < 4; k++) {
      const p0 = [a[0] + (q[0] - a[0]) * k / 4, a[1] + (q[1] - a[1]) * k / 4], p1 = [a[0] + (q[0] - a[0]) * (k + 1) / 4, a[1] + (q[1] - a[1]) * (k + 1) / 4];
      c.fillStyle = k % 2 ? '#f4f4ef' : '#d8402f';
      c.beginPath(); c.moveTo(p0[0], p0[1] - 4.4); c.lineTo(p1[0], p1[1] - 4.4); c.lineTo(p1[0], p1[1] - 2.2); c.lineTo(p0[0], p0[1] - 2.2); c.closePath(); c.fill();
    }
  }
}
function drawFootSpanFront(c, x, y, b, i) { footRailing(c, footSpanGeo(x, y, b, i), true); }
