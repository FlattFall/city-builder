// Animazioni nei dettagli (10/12, richiesta dell'utente): chi esce di casa apre la porta e la porta si richiude
// dietro di lui (rispettando cosa sta davanti e cosa dietro); le auto che vanno al supermercato entrano nel
// parcheggio e parcheggiano, la gente scende, fa la spesa, torna e l'auto riparte (seconda parte del file).

// =====================================================================================================
// PORTE DELLE CASE
// =====================================================================================================
// Dove sono le porte: si disegna la casa una volta su una tela finta con DOOR_COLLECT acceso; drawDoor (render.js)
// segna ogni porta vera (anche sui lati che non si vedono) e drawPart2 i muri. Tutto in coordinate della mappa.
//   b._hd = { sig, doors: [{ cx, cy, hw, n, zb, z1, vis, color }], boxes, obst, walks }
// Da ogni porta a ogni strada accanto alla casa c'è un giro a piedi (homeWalks): fuori dalla porta, lungo i muri
// (mai attraverso), fino al marciapiede. I passanti lo fanno all'uscita (p.lotOut) e all'arrivo (p.lotIn).
// Finché sono nel lotto li disegna la casa (LOT_PEDS -> lotBegin -> LOT_CUR): quelli dentro il vano della porta
// insieme alla porta aperta, gli altri come pezzi di drawParts2, così muri, alberi e siepi li coprono se stanno davanti.
const DOOR = { open: 0.45, close: 0.55, hold: 0.35, angle: 1.5, thick: 0.014, inside: 0.1, out: 0.1, step: 0.07, frameLine: 0.55, frameIn: 0, frameTop: 0 };
DOOR.frameIn = DOOR.frameLine * 0.85 / (TW / 2); DOOR.frameTop = DOOR.frameLine * 0.9;   // la riga della cornice (con il bordo di poly), in tile e in px: misurati sulla porta chiusa
const LOT_PEDS = new Map();        // id della casa -> passanti nel suo lotto (rifatta a ogni fotogramma da vehiclesByTile)
const DOOR_BLDS = new Set();       // case con una porta che si muove
let HD_CTX = null;

function homeDoors(b) {
  const sig = [b.kind, b.rot | 0, b.look | 0, b.variant | 0, b.hlevel | 0, b.ax, b.ay].join('|');
  if (b._hd && b._hd.sig === sig) return b._hd;
  const D = dimsOf(b), hd = b._hd = { sig, doors: [], boxes: [], obst: null, walks: null, pv: -1, lot: [b.ax, b.ay, b.ax + D.w, b.ay + D.h] };
  if (!isHome(b)) return hd;
  if (!HD_CTX) { const cv = document.createElement('canvas'); cv.width = cv.height = 2; HD_CTX = cv.getContext('2d'); }
  const sv = [DETAIL, FINE, animSeen, waterSeen, LOT_CUR];
  DOOR_COLLECT = { doors: [], boxes: [], soft: [] }; DETAIL = true; FINE = true; LOT_CUR = null;
  let got = null;
  try { drawBuildingOn0(HD_CTX, b.ax + D.w - 1, b.ay + D.h - 1, b); got = DOOR_COLLECT; } catch (e) { got = null; }
  finally { DOOR_COLLECT = null; [DETAIL, FINE, animSeen, waterSeen, LOT_CUR] = sv; }
  if (!got) return hd;
  hd.boxes = got.boxes;
  for (const d of got.doors) {
    const cx = (d.x0 + d.x1) / 2, cy = (d.y0 + d.y1) / 2;
    hd.doors.push({ cx, cy, hw: Math.hypot(d.x1 - d.x0, d.y1 - d.y0) / 2, n: d.n, zb: d.zb, z1: d.z1, th: d.th || 0, color: d.color, slide: !!d.slide, vis: (d.n[0] === 0 && d.n[1] === 1) || (d.n[0] === 1 && d.n[1] === 0) });
  }
  // ostacolo = il riquadro di tutti i muri grandi (casa e garage insieme): intorno si cammina
  const big = hd.boxes.filter(r => (r[2] - r[0]) * (r[3] - r[1]) >= 0.1 && (r[4] || 9) >= 8);
  if (big.length) hd.obst = [Math.min(...big.map(r => r[0])), Math.min(...big.map(r => r[1])), Math.max(...big.map(r => r[2])), Math.max(...big.map(r => r[3]))];
  // cose del giardino da aggirare: non quelle dentro i muri, non i tappeti grandi (prati, piazzali disegnati a mano)
  const O = hd.obst, lotA = D.w * D.h;
  hd.soft = got.soft.filter(r => (r[2] - r[0]) * (r[3] - r[1]) < 0.3 * lotA && r[2] - r[0] > 0.01 && r[3] - r[1] > 0.01
    && !(O && r[0] >= O[0] - 0.01 && r[1] >= O[1] - 0.01 && r[2] <= O[2] + 0.01 && r[3] <= O[3] + 0.01));
  return hd;
}

// il tratto a-b passa dentro il riquadro R (un po' ristretto)?
function segHitsRect(a, b, R) {
  const e = 0.006, x0 = R[0] + e, y0 = R[1] + e, x1 = R[2] - e, y1 = R[3] - e;
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-4;
}
// Giro a piedi dalla porta `door` al marciapiede della strada `road` ({ x, y, bx, by, d } di pedDoors): il più corto
// che non attraversa i muri (riquadro di tutti i muri grandi) né le cose del giardino (grafo di visibilità tra gli
// angoli degli ostacoli allargati; siepi e staccionate, lunghe e sottili, di meno: i cancelli sono stretti). Se le cose del giardino chiudono ogni passaggio si tolgono prima siepi e
// staccionate (lunghe e sottili), poi tutte: restano i muri.
const LOTW = { pad: 0.07, hit: 0.045, thinPad: 0.045, thinHit: 0.02 };   // un passante è largo: a meno di così da una fioriera sembrava camminarci sopra
function lotPath(hd, door, road, target) {   // target = punto d'arrivo dentro il lotto (l'auto nel vialetto, parking.js) al posto del marciapiede
  const lot = hd.lot, n = door.n, S = target ? null : DIRS[road.d];
  const O = hd.obst || [door.cx - door.hw, door.cy - door.hw, door.cx + door.hw, door.cy + door.hw];
  const mg = g => Math.max(0.026, Math.min(0.1, g / 2));
  const Op = [O[0] - mg(O[0] - lot[0]), O[1] - mg(O[1] - lot[1]), O[2] + mg(lot[2] - O[2]), O[3] + mg(lot[3] - O[3])];
  const pts = [];
  // dentro il vano (porta che si vede) o appena fuori dal muro (porta dietro: da dentro non si vedrebbe comunque)
  pts.push(door.vis ? [door.cx - n[0] * DOOR.inside, door.cy - n[1] * DOOR.inside] : [door.cx + n[0] * 0.03, door.cy + n[1] * 0.03]);
  let p1 = [door.cx + n[0] * DOOR.out, door.cy + n[1] * DOOR.out];
  pts.push(p1);
  // fuori dal riquadro dei muri, dritto davanti alla porta
  const p2 = [n[0] > 0 ? Math.max(p1[0], Op[2]) : n[0] < 0 ? Math.min(p1[0], Op[0]) : p1[0], n[1] > 0 ? Math.max(p1[1], Op[3]) : n[1] < 0 ? Math.min(p1[1], Op[1]) : p1[1]];
  if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 0.02) { pts.push(p2); p1 = p2; }
  // marciapiede: 0,12 dentro il tile di strada dal bordo verso la casa
  const T0 = target || [road.x + 0.5 - S.dx * 0.38, road.y + 0.5 - S.dy * 0.38];
  const len = l => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
  const inR = (p, R, e) => p[0] > R[0] - e && p[0] < R[2] + e && p[1] > R[1] - e && p[1] < R[3] + e;
  // le cose proprio sulla porta (gradini, zerbini, pilastri del portico: i primi passi ci passano dentro) non contano;
  // una cosa vicinissima alla porta (la fontana davanti all'atrio) conta, ma senza il margine intorno
  const startHit = R => { for (let i = 1; i < pts.length; i++) if (segHitsRect(pts[i - 1], pts[i], R)) return true; return inR(p1, R, 0); };
  const softAll = (hd.soft || []).filter(R => !startHit(R));
  const thin = R => Math.min(R[2] - R[0], R[3] - R[1]) <= 0.12 && Math.max(R[2] - R[0], R[3] - R[1]) >= 0.4;
  const grow = R => { const h = thin(R) ? LOTW.thinHit : LOTW.hit, G = [R[0] - h, R[1] - h, R[2] + h, R[3] + h]; return inR(p1, G, 0.004) ? R : G; };
  const solve = (soft, T) => {
    const hard = [O, ...soft.map(grow)];
    const free = (a, b) => { for (const R of hard) if (segHitsRect(a, b, R)) return false; return true; };
    if (free(p1, T)) return [];
    const nodes = [p1, T];
    for (const c of [[Op[0], Op[1]], [Op[2], Op[1]], [Op[2], Op[3]], [Op[0], Op[3]]]) nodes.push(c);
    for (const R of soft) {
      const P = thin(R) ? LOTW.thinPad : LOTW.pad, Q = [Math.max(lot[0] + 0.02, R[0] - P), Math.max(lot[1] + 0.02, R[1] - P), Math.min(lot[2] - 0.02, R[2] + P), Math.min(lot[3] - 0.02, R[3] + P)];
      for (const c of [[Q[0], Q[1]], [Q[2], Q[1]], [Q[2], Q[3]], [Q[0], Q[3]]]) if (!hard.some(H => inR(c, H, -0.004))) nodes.push(c);
    }
    // Dijkstra da p1 (0) a T (1)
    const N = nodes.length, dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
    dist[0] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === 1) break;
      done[u] = true;
      for (let v = 1; v < N; v++) {
        if (done[v]) continue;
        const d = dist[u] + Math.hypot(nodes[v][0] - nodes[u][0], nodes[v][1] - nodes[u][1]);
        if (d < dist[v] && free(nodes[u], nodes[v])) { dist[v] = d; prev[v] = u; }
      }
    }
    if (dist[1] === Infinity) return null;
    const ch = [];
    for (let k = prev[1]; k > 0; k = prev[k]) ch.unshift(nodes[k]);
    return ch;
  };
  const tryT = T => {
    for (const soft of [softAll, softAll.filter(R => !thin(R)), []]) {
      if (inR(T, O, 0)) return target ? [] : null;
      const ch = solve(soft.filter(R => !inR(T, R, LOTW.hit)), T);
      if (ch) return ch;
    }
    return null;
  };
  let T = T0, ch = tryT(T0);
  if (!ch) return null;
  if (target) { pts.push(...ch, T); return { pts, len: len(pts) }; }
  // l'ultimo tratto esce dritto dal lotto se si può (stessa posizione lungo la strada dell'ultimo punto)
  const last = ch.length ? ch[ch.length - 1] : p1;
  const T2 = S.dx ? [T0[0], Math.max(road.y + 0.12, Math.min(road.y + 0.88, last[1]))] : [Math.max(road.x + 0.12, Math.min(road.x + 0.88, last[0])), T0[1]];
  const ch2 = tryT(T2);
  if (ch2 && ch2.length <= ch.length && len([p1, ...ch2, T2]) <= len([p1, ...ch, T0]) + 0.05) { T = T2; ch = ch2; }
  pts.push(...ch, T);
  return { pts, len: len(pts) };
}
function homeWalks(b) {
  const hd = homeDoors(b);
  if (hd.walks && hd.pv === (game.pathVer || 0)) return hd.walks;
  hd.pv = game.pathVer || 0;
  if (!hd.doors.length) return hd.walks = [];
  // (0.60.0) una strada cambiata chissà dove non tocca questi giri: si rifanno solo se cambiano le strade ACCANTO alla
  // casa (prima, dopo ogni strada nuova, tutte le case della città li rifacevano: qualche ms l'una, uno scatto alla volta)
  const roads = pedDoors(b); let rk = '';
  for (const r of roads) rk += r.x + ',' + r.y + ',' + r.d + ';';
  if (hd.walks && hd.rk === rk) return hd.walks;
  hd.rk = rk; hd.walks = [];
  // (0.60.0) due case uguali (stessa pianta: muri, porte, cose del giardino) hanno gli stessi giri, solo spostati: il
  // giro si calcola una volta per pianta, porta e strada (per un condominio erano 10-20 ms a casa, la prima volta)
  const ax = b.ax, ay = b.ay, key = homeShape(hd, b);
  let M = LOT_PATHS.get(key);
  if (!M) { if (LOT_PATHS.size > 400) LOT_PATHS.clear(); LOT_PATHS.set(key, M = new Map()); }
  for (const road of roads) for (let i = 0; i < hd.doors.length; i++) {
    const k2 = i + '|' + (road.x - ax) + '|' + (road.y - ay) + '|' + road.d;
    let w = M.get(k2);
    if (w === undefined) { const r = lotPath(hd, hd.doors[i], road); w = r ? { pts: r.pts.map(q => [q[0] - ax, q[1] - ay]), len: r.len } : null; M.set(k2, w); }
    if (w) hd.walks.push({ door: i, road, pts: w.pts.map(q => [q[0] + ax, q[1] + ay]), len: w.len });
  }
  return hd.walks;
}
const LOT_PATHS = new Map();
// la pianta della casa rispetto al suo tile dietro (arrotondata): case con la stessa chiave hanno gli stessi giri
function homeShape(hd, b) {
  if (hd.shape) return hd.shape;
  const ax = b.ax, ay = b.ay, r = v => Math.round(v * 1e4);
  let s = (hd.lot[2] - hd.lot[0]) + 'x' + (hd.lot[3] - hd.lot[1]);
  if (hd.obst) s += '|O' + r(hd.obst[0] - ax) + ',' + r(hd.obst[1] - ay) + ',' + r(hd.obst[2] - ax) + ',' + r(hd.obst[3] - ay);
  for (const R of hd.soft || []) s += '|' + r(R[0] - ax) + ',' + r(R[1] - ay) + ',' + r(R[2] - ax) + ',' + r(R[3] - ay);
  for (const d of hd.doors) s += '|D' + r(d.cx - ax) + ',' + r(d.cy - ay) + ',' + r(d.hw) + ',' + d.n[0] + ',' + d.n[1] + (d.vis ? 'v' : '');
  return hd.shape = s;
}
// uscita: uno dei giri più corti (se la casa ha più porte, quella più comoda per la strada)
function homeWalkOut(b) {
  const ws = homeWalks(b);
  if (!ws.length) return null;
  const min = Math.min(...ws.map(w => w.len)), good = ws.filter(w => w.len <= min + 0.35);
  return good[Math.floor(Math.random() * good.length)];
}
// arrivo dal tile di strada (x, y): il giro più corto da lì a una porta
function homeWalkIn(b, x, y) {
  let best = null;
  for (const w of homeWalks(b)) if (w.road.x === x && w.road.y === y && (!best || w.len < best.len)) best = w;
  return best;
}

// ---------- la porta: si apre se qualcuno la vuole aperta, poi si richiude da sola ----------
function doorWant(b, i) {
  const m = b._doorsOpen || (b._doorsOpen = {}), s = m[i] || (m[i] = { open: 0, hold: 0 });
  s.hold = DOOR.hold; DOOR_BLDS.add(b);
  return s;
}
function doorsUpdate(dt) {
  for (const b of DOOR_BLDS) {
    let any = false;
    if (b._doorsOpen && game.buildings.get(b.id) === b) for (const k in b._doorsOpen) {
      const s = b._doorsOpen[k];
      if (s.hold > 0) { s.hold -= dt; s.open = Math.min(1, s.open + dt / DOOR.open); } else s.open -= dt / DOOR.close;
      if (s.open <= 0) delete b._doorsOpen[k]; else any = true;
    }
    if (!any) { b._doorsOpen = null; DOOR_BLDS.delete(b); }
  }
  if (DOOR_BLDS.size) requestDraw();
}
// Il passante vicino alla porta: la fa aprire e aspetta che sia aperta. true = fermo per ora
function pedDoorStep(p) {
  if ((p.lotOut && p.lotOut.shop) || (p.lotIn && p.lotIn.shop)) return shopDoorStep(p);
  if (p.lotOut) {
    const L = p.lotOut, b = game.buildings.get(L.b);
    if (!b || p.seg >= L.n) p.lotOut = null;
    else if (L.door < 0) { /* parcheggio: nessuna porta */ }
    else if (p.seg === 0 || (p.seg === 1 && p.s < 0.1)) {
      const s = doorWant(b, L.door);
      if (p.seg === 0 && p.s === 0 && s.open < 0.92) return true;
    }
  }
  if (p.lotIn) {
    const L = p.lotIn, b = game.buildings.get(L.b), last = p.pts.length - 2;   // ultimo tratto: dalla soglia a dentro
    if (!b) p.lotIn = null;
    else if (L.door < 0) { /* parcheggio: nessuna porta */ }
    else if (p.seg === last - 1) {
      const A = p.pts[p.seg], B = p.pts[p.seg + 1];
      if (Math.hypot(B[0] - A[0], B[1] - A[1]) - p.s < 0.3) doorWant(b, L.door);
    } else if (p.seg >= last) {
      const s = doorWant(b, L.door);
      if (p.seg === last && p.s === 0 && s.open < 0.92) return true;
    }
  }
  return false;
}
// ---------- a piedi al supermercato (17/12, l'utente: chi arrivava a piedi spariva in mezzo al parcheggio) ----------
// Punti nel mondo dal marciapiede della strada davanti, sulle strisce pedonali, fino alla soglia e dentro la bussola
// (lì si sparisce piano nel buio, shopInside); null se `rt` non è la strada davanti al parcheggio (allora come prima)
const SHOP_IN = 0.13;
// buio della porta (come le auto nel tunnel): ci si scurisce da SHOP_DARK tile prima della soglia fino a quasi nero dentro
// la bussola, e negli ultimi passi dentro si sparisce. Restituisce [scuro 0..1, trasparenza]
const SHOP_DARK = 0.2;
function shopShade(b, u, v) {
  const D = parkOf(b).door;
  if (!D || Math.abs(u - D[0]) > 0.2) return [0, 1];
  const t = (D[1] + SHOP_DARK - v) / (SHOP_DARK + SHOP_IN);
  if (t <= 0) return [0, 1];
  const a = Math.min(1, t), k = 0.93 * a * a * (3 - 2 * a);
  const g = D[1] - SHOP_IN * 0.4, al = v < g ? Math.max(0, (v - (D[1] - SHOP_IN)) / (SHOP_IN * 0.6)) : 1;
  return [k, al * al * (3 - 2 * al)];
}
function shopDoorWalk(b, rt) {
  const P = PARK[b.kind];
  if (!P || !P.door || P.gates || !rt || typeof lotW !== 'function') return null;
  const c = lotL(b, rt[0] + 0.5, rt[1] + 0.5);
  if (c[1] < P.edge || c[1] > P.edge + 1 || c[0] < 0 || c[0] > BUILDINGS[b.kind].w) return null;
  const u = P.door[0];
  return [[u, P.edge + 0.5 - PEDS.side], [u, P.door[1] + 0.012], [u, P.door[1] - SHOP_IN]].map(q => lotW(b, q[0], q[1]));
}
// chi esce aspetta dentro che le porte scorrevoli si aprano, chi arriva le apre a un passo e aspetta sulla soglia
function shopDoorStep(p) {
  const L = p.lotOut && p.lotOut.shop ? p.lotOut : p.lotIn, b = game.buildings.get(L.b);
  if (!b) { p.lotOut = p.lotIn = null; return false; }
  const Lt = lotOf(b);
  if (L === p.lotOut) {
    if (p.seg >= L.n) { p.lotOut = null; return false; }
    if (p.seg === 0) { Lt.ext = 0.4; return p.s === 0 && Lt.door < 0.9; }
    return false;
  }
  const last = p.pts.length - 2;
  if (p.seg === last - 1) {
    const A = p.pts[p.seg], B = p.pts[p.seg + 1];
    if (Math.hypot(B[0] - A[0], B[1] - A[1]) - p.s < 0.35) Lt.ext = 0.4;
  } else if (p.seg >= last) { Lt.ext = 0.4; return p.seg === last && p.s === 0 && Lt.door < 0.9; }
  return false;
}
// in quale casa sta camminando (dentro il lotto)? La usa vehiclesByTile: quel passante lo disegna la casa
const LOT_EDGE = 0.12;    // mezzo passante: più vicino di così al bordo davanti, il tile dopo gli copre un piede
const LOT_STRIP = 0.17;   // un po' più dell'altezza del marciapiede (SW_UP px) vista sul suolo
function pedLotOf(v, p) {
  for (const L of [v.lotOut && v.seg < v.lotOut.n ? v.lotOut : null, v.lotIn && v.seg >= v.lotIn.from ? v.lotIn : null]) {
    if (!L) continue;
    const b = game.buildings.get(L.b);
    if (!b) continue;
    const D = dimsOf(b), e = 0.03;
    if (p.mx > b.ax - e && p.mx < b.ax + D.w + e && p.my > b.ay - e && p.my < b.ay + D.h + e) {
      // ultimi passi prima del bordo davanti del lotto (il tile dopo si disegna DOPO la casa): il marciapiede rialzato
      // copriva i piedi di chi stava ancora nel lotto, e il prato del tile accanto mezza gamba di chi camminava lungo
      // il bordo; lì il passante si disegna con il tile dopo (se è un altro edificio, con il suo tile più avanti)
      const edge = (x, y, d) => {
        const t = game.map[y] && game.map[y][x];
        if (!t) return null;
        const pv = !!t.path && t.path !== 'dirt' && netOf(t.path) === 'road';
        if (d > (pv ? LOT_STRIP : LOT_EDGE)) return null;
        const nb = t.building;
        if (nb && nb !== b) { const E = dimsOf(nb); return [nb.ax + E.w - 1, nb.ay + E.h - 1]; }
        return nb ? null : [x, y];
      };
      const st = edge(Math.floor(p.mx), b.ay + D.h, b.ay + D.h - p.my) || edge(b.ax + D.w, Math.floor(p.my), b.ax + D.w - p.mx);
      if (st) { v._strip = st; return null; }
      v._lotL = L; return b;
    }
  }
  return null;
}

// ---------- disegno ----------
// Chiamata da drawBuildingOn per ogni tile di edificio: c'è qualcosa da animare qui? (solo sul tile dove si disegna)
function lotBegin(x, y, b) {
  // (0.60.0) da lontano (zoom 1: un passante è alto 6 pixel, una porta 2) niente gente nel giardino né porte che si
  // aprono: la casa resta l'immagine in memoria e chi esce compare al bordo del lotto, sul marciapiede. Ogni casa con
  // qualcuno nel giardino si ridisegnava a pezzi (250-600 comandi l'una): a zoom 1 in un quartiere erano metà di tutti
  // i poligoni del fotogramma e 5 ms di JavaScript. Da zoom 2 in su tutto come prima.
  if (!FINE) return null;
  const peds = LOT_PEDS.size ? LOT_PEDS.get(b.id) : null;
  if (!peds && !b._doorsOpen) return null;
  const D = dimsOf(b);
  if (x !== b.ax + D.w - 1 || y !== b.ay + D.h - 1) return null;
  const hd = homeDoors(b), lot = { b, hd, out: [], inside: {}, used: false };
  const PK = PARK[b.kind];
  if (PK && PK.door) { const w = lotW(b, PK.door[0], PK.door[1]); lot.sd = { cx: w[0], cy: w[1], n: rotVec(0, 1, b.rot || 0), hw: 0.15 }; }   // porte del supermercato: chi è sulla soglia sta davanti alla bussola
  for (const p of peds || []) {
    const L = p._lotL, d = L && hd.doors[L.door];
    const off = d ? (p.pos.mx - d.cx) * d.n[0] + (p.pos.my - d.cy) * d.n[1] : 1;
    // soglia più alta del suolo (gradino): dentro si sta all'altezza della soglia, fuori si scende in pochi passi
    // (senza, il vano tagliava le gambe di chi era ancora dentro e uscendo comparivano di colpo)
    if (d && d.th > 0 && off < DOOR.step && Math.abs((p.pos.mx - d.cx) * d.n[1] - (p.pos.my - d.cy) * d.n[0]) < d.hw + 0.05)
      p.pos = { ...p.pos, h: p.pos.h + d.th / STEP * Math.min(1, Math.max(0, 1 - off / DOOR.step)) };
    if (d && d.vis && off < 0.015) (lot.inside[L.door] || (lot.inside[L.door] = [])).push(p);   // ancora dentro il vano
    else lot.out.push(p);
  }
  return lot;
}
// passanti rimasti da disegnare (case senza drawParts2): sopra l'edificio
function lotEnd(c, lot) { if (!lot.used) { drawDoorLeaves(c, lot); for (const p of lot.out) drawPed(c, p); } }
// i passanti nel lotto come pezzi di drawParts2 (riquadro piccolo: non deve toccare i muri, se no l'ordine sbaglia)
function lotParts(c, lot, items, ax, ay) {
  lot.used = true;
  const e = 0.02, parts = items.slice();
  for (const p of lot.out) {
    const u = p.pos.mx - ax, v = p.pos.my - ay, b = [u - e, v - e, u + e, v + e];
    // appena fuori dalla porta il riquadro non deve entrare nel muro (se no il muro lo copriva per un fotogramma)
    const L = p._lotL, d = (L && lot.hd.doors[L.door]) || lot.sd;
    if (d && Math.abs((p.pos.mx - d.cx) * d.n[1] - (p.pos.my - d.cy) * d.n[0]) < d.hw + 0.05) {
      const k = 0.002;
      if (d.n[1] > 0) b[1] = Math.max(b[1], d.cy - ay + k); else if (d.n[1] < 0) b[3] = Math.min(b[3], d.cy - ay - k);
      if (d.n[0] > 0) b[0] = Math.max(b[0], d.cx - ax + k); else if (d.n[0] < 0) b[2] = Math.min(b[2], d.cx - ax - k);
      if (b[2] - b[0] < 0.004) { if (d.n[0] > 0) b[2] = b[0] + 0.004; else b[0] = b[2] - 0.004; }
      if (b[3] - b[1] < 0.004) { if (d.n[1] > 0) b[3] = b[1] + 0.004; else b[1] = b[3] - 0.004; }
    }
    // sopra un pezzo basso (gradino, lastre, pedana): si sta SOPRA, quindi si viene disegnati dopo
    let z = 0;
    for (const it of parts) {
      const q = it.p, top = q.h != null ? (q.z || 0) + q.h : null;
      if (top == null || top > 4 || q.draw) continue;
      if (it.b[0] < b[2] && it.b[2] > b[0] && it.b[1] < b[3] && it.b[3] > b[1]) z = Math.max(z, top);
    }
    const sh = lot.sd && lot.b ? (q => shopShade(lot.b, q[0], q[1]))(lotL(lot.b, p.pos.mx, p.pos.my)) : null;   // davanti alla porta del supermercato
    items.push({ p: { z, h: 8, ped: p, draw() { if (sh) drawPedDark(c, p, sh[0], sh[1]); else drawPed(c, p); } }, b, i: items.length, depth: b[2] + b[3] });
  }
  doorLeafItems(c, lot, items, ax, ay);
}
// stato della porta che sta in (wx, wy) nell'edificio che si sta disegnando (null = chiusa)
function lotDoorState(wx, wy) {
  const lot = LOT_CUR, m = lot && lot.b._doorsOpen;
  if (!m) return null;
  for (let i = 0; i < lot.hd.doors.length; i++) {
    const d = lot.hd.doors[i];
    if (m[i] && Math.abs(d.cx - wx) < 0.03 && Math.abs(d.cy - wy) < 0.03) return { open: m[i].open, inside: lot.inside[i] || [] };
  }
  return null;
}
// Porta aperta (da drawHouseDoor): q = vano sullo schermo, P(fa, fz) = punto sul vano, o = { open, inside, ... }
// 11/12 (l'utente: "c'è un marco bianco sulle porte, la porta sta sotto e non fa l'animazione bene"; una prima versione
// con l'anta che girava in dentro non si vedeva: chi esce la copre tutta, "è venuto male"). Adesso:
//  - qui, sul muro, si disegna solo il VANO: buio, pavimento chiaro, lo spessore del muro sul lato lontano, chi è ancora
//    dentro ritagliato sul vano; la cornice (drawHouseDoor) ci passa sopra;
//  - l'ANTA gira IN FUORI ed è un pezzo a parte (doorLeafItems in lotParts, drawDoorLeaves per la casetta), disegnato in
//    ordine con gli altri pezzi DOPO il muro: sta sopra cornice, gradino e fioriere, e chi esce le passa davanti
//    (cardini sul lato più lontano dallo schermo). È una lastra con lo spessore, i pannelli, il vetrino e la maniglia.
function drawDoorOpen(c, q, d, P, o) {
  const farB = q[1][1] < q[0][1], R = (a0, a1) => farB ? [1 - a1, 1 - a0] : [a0, a1];   // a = 0 sul lato lontano
  const band = (a0, a1, z0, z1, col) => { const [x0, x1] = R(a0, a1); sbFill(c, [P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)], col); };
  const k = Math.min(1, o.open * 3);                                             // il buio compare appena l'anta si stacca
  c.save(); c.globalAlpha = k;
  sbFill(c, q, '#1f1610');                                                       // dentro è buio...
  band(0.16, 1, 0, 0.2, '#8a6a44'); band(0.16, 1, 0.2, 0.24, '#3a2a1c');          // ...pavimento dell'ingresso e battiscopa
  band(0.16, 1, 0.24, 1, 'rgba(96,72,48,0.55)');                                 // parete in fondo
  band(0.55, 1, 0.24, 1, 'rgba(0,0,0,0.25)');
  band(0, 0.16, 0, 1, '#cfc6b4'); band(0, 0.16, 0, 0.06, '#a39a88');             // spessore del muro (stipite che si vede)
  c.restore();
  if (o.inside.length) {                                                         // chi è ancora dentro si vede solo attraverso il vano
    c.save(); c.beginPath(); c.moveTo(q[0][0], q[0][1] + 0.6); c.lineTo(q[1][0], q[1][1] + 0.6); c.lineTo(q[2][0], q[2][1]); c.lineTo(q[3][0], q[3][1]); c.closePath(); c.clip();
    for (const p of o.inside) drawPed(c, p);
    c.restore();
  }
  animSeen = true;
}
// L'anta di una porta aperta (d = porta di homeDoors, open 0..1): cardini H sul capo più lontano, capo libero E
function doorLeafGeom(d, open) {
  // grande come la porta chiusa DENTRO la cornice (drawHouseDoor: riga di DOOR.frameLine px sul bordo del vano): prima era più larga e
  // appena la porta si muoveva copriva mezza cornice, e chiusa di colpo tornava piccola (17/12, l'utente: "animazione strana")
  const t = [-d.n[1], d.n[0]], hw = Math.max(0.02, d.hw - DOOR.frameIn);
  let H = [d.cx - t[0] * hw, d.cy - t[1] * hw], N = [d.cx + t[0] * hw, d.cy + t[1] * hw];
  if (H[0] + H[1] > N[0] + N[1]) [H, N] = [N, H];
  const w = hw * 2, al = [(N[0] - H[0]) / w, (N[1] - H[1]) / w];
  const e = open * open * (3 - 2 * open), th = e * DOOR.angle, cs = Math.cos(th), sn = Math.sin(th);   // parte e si ferma piano
  const dir = [al[0] * cs + d.n[0] * sn, al[1] * cs + d.n[1] * sn], nrm = [d.n[0] * cs - al[0] * sn, d.n[1] * cs - al[1] * sn];
  return { H, E: [H[0] + dir[0] * w, H[1] + dir[1] * w], dir, nrm, sn };
}
function drawDoorLeaf(c, d, open) {
  const FW = 2 * d.hw, FH = d.z1 - d.th;   // vano intero (tile, px)
  const g = doorLeafGeom(d, open), T = DOOR.thick, z0 = d.zb + d.th / STEP, z1 = d.zb + (d.z1 - DOOR.frameTop) / STEP;
  const W = (p, z) => iso(0, 0, p[0], p[1], z);
  // la faccia di dentro sta sul piano del muro e lo spessore va in fuori: chiusa, il fianco dell'anta non si vede dentro il muro
  const Hi = g.H, Ei = g.E, Eo = [Ei[0] + g.nrm[0] * T, Ei[1] + g.nrm[1] * T], Ho = [Hi[0] + g.nrm[0] * T, Hi[1] + g.nrm[1] * T];
  const lit = n => -0.2 * Math.max(0, n[0]) / (Math.abs(n[0]) + Math.abs(n[1]) || 1);   // facce verso +u più scure, come i muri
  // ombra a terra
  const sh = [W(Ho, z0), W(Eo, z0)]; sbFill(c, [sh[0], sh[1], [sh[1][0] + 1.6, sh[1][1] + 0.5], [sh[0][0] + 0.4, sh[0][1] + 0.2]], 'rgba(0,0,0,0.2)');
  const faces = [[Ho, Eo, g.nrm, 1], [Eo, Ei, g.dir, 0], [Ei, Hi, [-g.nrm[0], -g.nrm[1]], 2], [Hi, Ho, [-g.dir[0], -g.dir[1]], 0]];
  for (const [A, B, n, big] of faces) {
    if (n[0] + n[1] <= 1e-6) continue;
    const L = [W(A, z0), W(B, z0), W(B, z1), W(A, z1)], col = shadeC(d.color, lit(n));
    if (!big) { sbFill(c, L, shadeC(d.color, 0.22 + lit(n))); continue; }           // spessore dell'anta: legno chiaro
    // fa = 0 ai cardini, 1 al capo libero (la faccia di dentro è percorsa al contrario)
    // fa, fz come sulla porta chiusa (drawHouseDoor: su tutto il vano, cornice compresa): pannelli, vetrino e maniglia
    // restano allo stesso posto quando la porta comincia ad aprirsi
    const Q = (fa0, fz0) => { const fa = Math.min(0.86, (fa0 * FW - DOOR.frameIn) / (FW - 2 * DOOR.frameIn)), fz = fz0 * FH / (FH - DOOR.frameTop), f = big === 1 ? fa : 1 - fa, a = [L[0][0] + (L[1][0] - L[0][0]) * f, L[0][1] + (L[1][1] - L[0][1]) * f], b = [L[3][0] + (L[2][0] - L[3][0]) * f, L[3][1] + (L[2][1] - L[3][1]) * f]; return [a[0] + (b[0] - a[0]) * fz, a[1] + (b[1] - a[1]) * fz]; };
    sbFill(c, L, col);
    for (const [a, b2] of [[0.1, 0.42], [0.5, 0.72]]) {
      sbFill(c, [Q(0.18, a), Q(0.82, a), Q(0.82, b2), Q(0.18, b2)], shadeC(col, -0.14));
      aline(c, Q(0.18, b2), Q(0.82, b2), shadeC(d.color, 0.25), 0.6, 0.4);
    }
    sbFill(c, [Q(0.2, 0.8), Q(0.8, 0.8), Q(0.8, 0.93), Q(0.2, 0.93)], '#bfe3f2');
    const kn = Q(0.68, 0.46); c.fillStyle = '#f2d14a'; c.fillRect(kn[0] - 0.45, kn[1] - 0.45, 0.9, 0.9);
    for (let i = 0; i < 4; i++) aline(c, L[i], L[(i + 1) % 4], '#000000', 0.3, 0.3);
  }
  sbFill(c, [W(Ho, z1), W(Eo, z1), W(Ei, z1), W(Hi, z1)], shadeC(d.color, 0.3));     // testa dell'anta
  animSeen = true;
}
// le ante aperte dell'edificio che si sta disegnando: [porta, quanto è aperta]
function doorLeaves(lot) {
  const m = lot.b._doorsOpen, out = [];
  if (m) for (const k in m) { const d = lot.hd.doors[k]; if (d && d.vis && !d.slide && m[k].open > 0.01) out.push([d, m[k].open]); }
  return out;
}
// casetta (senza drawParts2): le ante dopo la casa, prima di chi cammina davanti
function drawDoorLeaves(c, lot) { for (const [d, o] of doorLeaves(lot)) drawDoorLeaf(c, d, o); }
// le ante come pezzi di drawParts2 (riquadro appena fuori dal muro: il muro si disegna prima, chi esce dopo)
function doorLeafItems(c, lot, items, ax, ay) {
  for (const [d, o] of doorLeaves(lot)) {
    const g = doorLeafGeom(d, o), e = 0.003, k = 0.002;
    const b = [Math.min(g.H[0], g.E[0]) - ax - e, Math.min(g.H[1], g.E[1]) - ay - e, Math.max(g.H[0], g.E[0]) - ax + e, Math.max(g.H[1], g.E[1]) - ay + e];
    if (d.n[1] > 0) b[1] = Math.max(b[1], d.cy - ay + k); else if (d.n[0] > 0) b[0] = Math.max(b[0], d.cx - ax + k);
    if (b[2] - b[0] < 0.004) b[2] = b[0] + 0.004;
    if (b[3] - b[1] < 0.004) b[3] = b[1] + 0.004;
    // i pezzi che contengono il muro dietro la porta (anche un gruppo col portico: il suo riquadro è più grande del muro
    // e l'anta finiva disegnata prima, sotto il muro): l'anta sempre dopo
    const px = d.cx - ax - d.n[0] * 0.03, py = d.cy - ay - d.n[1] * 0.03;
    const after = new Set(items.filter(it => it.b[0] <= px && it.b[2] >= px && it.b[1] <= py && it.b[3] >= py));
    items.push({ p: { z: 0, h: d.z1, draw() { drawDoorLeaf(c, d, o); } }, b, i: items.length, depth: b[2] + b[3], after });
  }
}

// =====================================================================================================
// PARCHEGGIO DEL SUPERMERCATO
// =====================================================================================================
// Chi va al supermercato in auto (spawnCommute, traffic.js) prenota un posto (lotReserve): l'auto arriva lungo la
// strada, gira nel parcheggio ed entra di muso nel posto. Scendono le persone e vanno a piedi fino alle porte
// scorrevoli; al ritorno (lotCarLeave, da tripsTick) escono con la spesa, salgono, l'auto esce in retromarcia
// sulla strada e riparte verso casa.
// Chi disegna l'auto: sulla strada è un veicolo vero (si ordina con i tile e le altre auto la vedono), dentro il
// parcheggio è un pezzo dell'edificio (drawParts2: si ordina con lampione, fioriere, muri). Il passaggio dipende
// da dove sta la strada: se si disegna DOPO l'edificio (lotFront) il veicolo vero entra finché tocca ancora il tile
// di strada; se si disegna PRIMA tutta la manovra la fa l'auto del parcheggio (che così passa sopra la strada).
// Coordinate del parcheggio = quelle del disegno senza rotazione (u, v da 0 a 2; la strada sta oltre v = 2).
//   b._lot = { cars: [{ id, spot, color, model, people, state, path, s, t }], peds: [...], res: { posto: veicolo }, door }
const PARK = {
  // vanSpot (17/12): l'ultimo posto (u 1.57, quello giallo di carico e scarico) è solo per i furgoni della merce
  supermarket: { spots: [0.21, 0.43, 0.65, 1.35, 1.79, 1.57], vanSpot: 5, sv: 1.65, edge: 2, door: [1.0, 1.38], walk: 1.415 },
  parking: { spots: [0.17, 0.39, 0.61, 0.83, 1.17, 1.39, 1.61, 1.83], sv: 0.5, edge: 1, radius: 7 },   // Parcheggio 2x1 (parking.js): le auto delle case vicine
  // Parcheggio medio 4x2 (parking.js): si entra dal cancello a sinistra (u 0.5), corsia a senso unico verso +u, si esce a
  // destra (u 3.5). Fila A dietro (muso verso -v), fila B davanti (muso verso la strada), passaggio a piedi a u 1.5.
  parkingMid: (() => {
    const A = [0.86, 1.08, 1.3, 1.52, 1.74, 1.96, 2.18, 2.4, 2.62, 2.84, 3.06, 3.28], B = [1.04, 1.26, 1.74, 1.96, 2.18, 2.4, 2.62, 2.84, 3.06];
    return { gates: { in: 0.5, out: 3.5 }, aisle: 0.86, walkU: 1.5, edge: 2, radius: 8, sv: 0.36,
      spots: [...A, ...B], spotV: [...A.map(() => 0.36), ...B.map(() => 1.38)], spotN: [...A.map(() => -1), ...B.map(() => 1)] };
  })(),
  // Parcheggio a più piani 3x3 (parking.js): un solo cancello (u 0.5) che entra sotto i piani; le auto dentro non si
  // vedono (si vedono dalle aperture e sul tetto); la gente esce dalla torre delle scale (door)
  parkingTower: { gates: { in: 0.5, out: 0.5 }, tower: { inside: 1.75, door: [2.6, 2.9] }, edge: 3, radius: 10, sv: 1.75, spots: Array(48).fill(0.5) },
};
// case con il posto auto nel giardino (parking.js): per aspetto, stessi numeri del disegno (city.js)
const HOME_PARK = {
  houseMid: { 0: { spots: [1.62], sv: 1.55, edge: 2 }, 1: { spots: [1.7], sv: 1.55, edge: 2 } },
  condoPop: { 0: { spots: [0.46, 0.78, 1.1, 1.42, 1.74], sv: 2.69, edge: 3 } },
};
// posto i: [u, v, muso u, muso v] (coordinate del parcheggio)
function lotSpotPose(P, i) { return P.spotV ? [P.spots[i], P.spotV[i], 0, P.spotN[i]] : [P.spots[i], P.sv, 0, -1]; }
function parkOf(b) { return PARK[b.kind] || (HOME_PARK[b.kind] && HOME_PARK[b.kind][b.look | 0]) || null; }
const LOT = { carSpeed: 0.8, revSpeed: 0.55, R: 0.3, RF: 0.5, pedSpeed: 0.4, split: 0.3, cl: 0.2, cw: 0.095 };   // split = quanto prima del bordo il veicolo vero lascia l'auto al parcheggio
const LOT_BLDS = new Set();
function lotOf(b) { if (!b._lot) b._lot = { cars: [], peds: [], res: {}, door: 0, seq: 1 }; LOT_BLDS.add(b); return b._lot; }
const lotInv = b => (4 - ((b.rot || 0) & 3)) % 4;
const lotRot = (b, fn) => withRotRect(BUILDINGS[b.kind].w, BUILDINGS[b.kind].h, fn);   // riquadro senza rotazione dell'edificio (2x2 il supermercato, 2x1 il parcheggio, 3x3 il condominio)
function lotW(b, u, v) { let p; lotRot(b, () => { p = rotUV(u, v, b.rot || 0); }); return [b.ax + p[0], b.ay + p[1]]; }
function lotL(b, x, y) {   // dal mondo alle coordinate del parcheggio (il contrario di lotW, anche per i rettangoli)
  const W = BUILDINGS[b.kind].w, H = BUILDINGS[b.kind].h, dx = x - b.ax, dy = y - b.ay;
  switch ((b.rot || 0) & 3) { case 0: return [dx, dy]; case 1: return [dy, H - dx]; case 2: return [W - dx, H - dy]; default: return [W - dy, dx]; }
}
// tile di strada davanti ai posti (da lì si entra e si esce); free = solo davanti ai posti liberi
function lotFrontTiles(b, free) {
  const P = parkOf(b), out = [], seen = new Set();
  if (!P) return out;
  const L = b._lot;
  if (P.gates) {   // parcheggio col cancello: free = dove si entra (se c'è un posto), senza = tutti e due i cancelli
    if (free && L && !P.spots.some((u, i) => i !== P.vanSpot && !L.cars.some(c => c.spot === i) && !(L.res[i] && vehicles.includes(L.res[i])))) return out;
    for (const u of free ? [P.gates.in] : [P.gates.in, P.gates.out]) {
      const w = lotW(b, u, P.edge + 0.5), x = Math.floor(w[0]), y = Math.floor(w[1]), k = x + ',' + y;
      if (!seen.has(k) && inMap(x, y) && roadAt(x, y)) { seen.add(k); out.push([x, y]); }
    }
    return out;
  }
  P.spots.forEach((u, i) => {
    if (free && (i === P.vanSpot || (L && (L.cars.some(c => c.spot === i) || (L.res[i] && vehicles.includes(L.res[i])))))) return;
    const w = lotW(b, u, P.edge + 0.5), x = Math.floor(w[0]), y = Math.floor(w[1]), k = x + ',' + y;
    if (!seen.has(k) && inMap(x, y) && roadAt(x, y)) { seen.add(k); out.push([x, y]); }
  });
  return out;
}
function lotFront(b) { const f = rotVec(0, 1, b.rot || 0); return f[0] + f[1] > 0; }   // la strada davanti al parcheggio si disegna dopo l'edificio
// punti [u, v, hu, hv] (posizione e muso) -> percorso con le lunghezze
function lotPathOf(pts) {
  let s = 0; const out = pts.map(p => p.slice());
  out[0][4] = 0;
  for (let i = 1; i < out.length; i++) { s += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]); out[i][4] = s; }
  out.len = s;
  return out;
}
function lotPose(path, s) {
  if (s <= 0) return path[0];
  if (s >= path.len) return path[path.length - 1];
  let i = 1; while (path[i][4] < s) i++;
  const a = path[i - 1], b = path[i], f = (s - a[4]) / ((b[4] - a[4]) || 1);
  let hu = a[2] + (b[2] - a[2]) * f, hv = a[3] + (b[3] - a[3]) * f; const L = Math.hypot(hu, hv) || 1;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, hu / L, hv / L];
}
// Manovra d'entrata (coordinate del parcheggio): dal punto e con il muso h fino al posto di centro us
function lotApproach(P, e, h, us, tight) {
  const pts = [[e[0], e[1], h[0], h[1]]];
  if (Math.abs(h[0]) > 0.7) {   // arriva lungo la strada: dritto nella corsia, poi un quarto di giro verso il posto
    const hu = Math.sign(h[0]), near = e[1] < P.edge + 0.5;
    let R = near ? e[1] - (P.edge + 0.02) : LOT.RF;
    // tight (12/12): il posto è subito dopo il bordo del tile e si arriva girando l'angolo (vialetto della villa): la curva
    // parte subito, più stretta se serve (prima nessun posto andava bene e l'auto spariva all'arrivo)
    const D = (us - e[0]) * hu;
    if (tight && D - R < 0.02) { if (D < 0.2) return null; R = Math.min(R, D); }
    const A = [us - hu * R, e[1]];
    if ((A[0] - e[0]) * hu < (tight ? -1e-6 : 0.02)) return null;   // troppo vicino: non ci gira
    if ((A[0] - e[0]) * hu > 0.01) pts.push([A[0], A[1], hu, 0]);
    for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2; pts.push([A[0] + hu * R * Math.sin(a), e[1] - R + R * Math.cos(a), hu * Math.cos(a), -Math.sin(a)]); }
  } else {                      // arriva di fronte (strada che finisce davanti al supermercato): una curva morbida
    const G = [us, P.edge + 0.05], d = Math.hypot(G[0] - e[0], G[1] - e[1]), k = d * 0.4;
    const c1 = [e[0] + h[0] * k, e[1] + h[1] * k], c2 = [G[0], G[1] + k];
    let prev = e;
    for (let i = 1; i <= 10; i++) {
      const t = i / 10, m = 1 - t, x = m * m * m * e[0] + 3 * m * m * t * c1[0] + 3 * m * t * t * c2[0] + t * t * t * G[0], y = m * m * m * e[1] + 3 * m * m * t * c1[1] + 3 * m * t * t * c2[1] + t * t * t * G[1];
      const L = Math.hypot(x - prev[0], y - prev[1]) || 1; pts.push([x, y, (x - prev[0]) / L, (y - prev[1]) / L]); prev = [x, y];
    }
  }
  pts.push([us, Math.max(P.sv, P.edge - LOT.split), 0, -1], [us, P.sv, 0, -1]);
  return pts;
}
// Manovra d'uscita in retromarcia: dal posto fino alla corsia, con il muso che alla fine guarda nel senso t (+1 = verso +u)
function lotReverse(P, us, t) {
  const vq = P.edge + 0.5 + 0.18 * t, R = LOT.R, pts = [[us, P.sv, 0, -1], [us, Math.max(P.sv, P.edge - LOT.split), 0, -1], [us, vq - R, 0, -1]];
  for (let k = 1; k <= 8; k++) { const a = k / 8 * Math.PI / 2; pts.push([us - t * R + t * R * Math.cos(a), vq - R + R * Math.sin(a), t * Math.sin(a), -Math.cos(a)]); }
  return pts;
}
const lotWorldPt = (b, p, sp, flag) => { const w = lotW(b, p[0], p[1]); return [w[0], w[1], game.map[b.ay][b.ax].elev, sp, 0, flag]; };

// Chiamata da spawnCommute (traffic.js) per chi va in auto a `b`: prenota un posto e allunga il percorso dell'auto
// fino al parcheggio. pts = punti del percorso (li cambia). Restituisce la prenotazione o null (allora l'auto
// arriva davanti e sparisce come prima).
function lotReserve(b, route, pts, van) {
  const P = parkOf(b);
  if (!P || route.length < 2 || pts.length < 3) return null;
  if (P.gates) return gateReserve(b, route, pts);   // parcheggio medio e a più piani (parking.js)
  const L = lotOf(b);
  const free = P.spots.map((u, i) => i).filter(i => (van ? i === P.vanSpot : i !== P.vanSpot) && !L.cars.some(c => c.spot === i) && !(L.res[i] && vehicles.includes(L.res[i])));   // furgoni: solo il posto di carico
  if (!free.length) return null;
  const ew = pts[pts.length - 2], cw = pts[pts.length - 1], dl = Math.hypot(cw[0] - ew[0], cw[1] - ew[1]) || 1;
  let e = lotL(b, ew[0], ew[1]), drop = 1;
  const h = rotVec((cw[0] - ew[0]) / dl, (cw[1] - ew[1]) / dl, lotInv(b));
  if (e[1] < P.edge - 0.01) return null;   // l'ultimo tile non è la strada davanti al parcheggio
  // il posto: lungo la strada uno abbastanza avanti per girarci (a caso), di fronte il più vicino
  let cand = free.map(i => ({ i, path: lotApproach(P, e, h, P.spots[i]) })).filter(o => o.path);
  // nessun posto abbastanza avanti (il vialetto di una villa sta subito dopo il bordo del tile): la manovra parte un
  // tile prima, se lì la strada arriva dritta
  const n = route.length;
  if (!cand.length && Math.abs(h[0]) > 0.7 && n >= 3 && pts.length >= 5 && route[n - 1][0] - route[n - 2][0] === route[n - 2][0] - route[n - 3][0] && route[n - 1][1] - route[n - 2][1] === route[n - 2][1] - route[n - 3][1] && !route[n - 2][2]) {
    const e2 = pts[pts.length - 4];
    e = lotL(b, e2[0], e2[1]); drop = 3;
    cand = free.map(i => ({ i, path: lotApproach(P, e, h, P.spots[i]) })).filter(o => o.path);
  }
  if (!cand.length && Math.abs(h[0]) > 0.7) {   // ultima prova: dal bordo del tile con la curva subito (vedi lotApproach)
    e = lotL(b, ew[0], ew[1]); drop = 1;
    cand = free.map(i => ({ i, path: lotApproach(P, e, h, P.spots[i], true) })).filter(o => o.path);
  }
  if (!cand.length) return null;
  const pick = Math.abs(h[0]) > 0.7 ? cand[Math.floor(Math.random() * cand.length)] : cand.sort((x, y) => Math.abs(P.spots[x.i] - e[0]) - Math.abs(P.spots[y.i] - e[0]))[0];
  const M = pick.path;
  let cut = 0;                                           // fin dove arriva il veicolo vero
  if (lotFront(b)) { cut = M.length - 2; }               // fino a quando tocca ancora la strada (LOT.split), il resto lo fa il parcheggio
  for (let i = 0; i < drop; i++) pts.pop();              // si arriva dal bordo del tile, non dal suo centro
  for (let i = 1; i <= cut; i++) pts.push(lotWorldPt(b, M[i], i === 1 && drop === 3 ? 0.85 : 0.5, 1));   // il tratto dritto prima della curva più svelto
  // finché il veicolo vero è dentro il parcheggio si disegna con il tile di strada davanti (dopo l'edificio)
  const tw = lotW(b, P.spots[pick.i], P.edge + 0.5);
  return { b: b.id, look: b.look | 0, spot: pick.i, rest: M.slice(cut), tile: cut ? [Math.floor(tw[0]), Math.floor(tw[1])] : null };
}
// L'auto è arrivata dove finisce il veicolo vero: da qui la muove il parcheggio fino al posto
function lotCarIn(res, v) {
  const b = game.buildings.get(res.b);
  if (!b || !parkOf(b) || (res.look != null && (b.look | 0) !== res.look)) return null;   // casa che intanto ha cambiato aspetto (lotDropped)
  const L = lotOf(b);
  delete L.res[res.spot];
  if (L.cars.some(c => c.spot === res.spot)) return null;
  const van = v.kind === 'van' ? { from: v.from, stripe: v.stripe, farm: !!v.farm } : null;
  const rest = res.rest.map(p => p.slice());
  if (van) rest[rest.length - 1][1] += VAN_LOT.off;   // il furgone è più lungo: si ferma un po' prima (la coda non esce sulla strada)
  const car = { id: L.seq++, spot: res.spot, color: v.color, model: van ? 0 : carModel(v), people: v.people || 1, state: 'in', path: lotPathOf(rest), s: 0, t: 0, van };
  L.cars.push(car);
  return car.id;
}
// È ora di tornare a casa (tripsTick): la gente esce con la spesa e torna all'auto
function lotCarLeave(b, r) {
  const L = lotOf(b), car = L.cars.find(c => c.id === r.car);
  if (!car) return false;
  car.back = r;
  if (car.state === 'parked') lotCallBack(b, L, car);
  return true;
}
function lotCallBack(b, L, car) {
  car.state = 'return'; car.t = 0;
  for (let k = 0; k < car.people; k++) L.peds.push(lotPed(b, car, k, true));
}
// passante del parcheggio: dall'auto alle porte (o al contrario, con la borsa della spesa)
function lotPed(b, car, k, out) {
  const P = parkOf(b), us = P.spots[car.spot], sd = k % 2 ? 1 : -1, cu = us + sd * 0.112, dv = P.door[1];
  const pts = [[cu, P.sv + 0.03 - 0.06 * (k >> 1)], [cu, P.walk], [P.door[0] + Math.sign(cu - P.door[0]) * 0.05, P.walk], [P.door[0], dv + 0.01], [P.door[0], dv - 0.09]];
  if (out) pts.reverse();
  let s = 0; const path = pts.map((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return [p[0], p[1], s]; });
  const pd = newPed([[0, 0], [0, 0]]);
  Object.assign(pd, { lot: true, path, len: s, s: 0, wait: 0.3 + k * 0.55, car: car.id, out, bag: !!out, dog: null, pack: null, speed: LOT.pedSpeed * (0.9 + Math.random() * 0.2) });
  if (car.looks && car.looks[k]) Object.assign(pd, car.looks[k]);   // all'uscita le stesse persone di prima
  else (car.looks || (car.looks = []))[k] = { shirt: pd.shirt, pants: pd.pants, skin: pd.skin, hair: pd.hair, hairStyle: pd.hairStyle, dress: pd.dress, jacket: pd.jacket, short: pd.short, shoes: pd.shoes, cap: pd.cap };
  return pd;
}
function lotPedAt(p) {
  const P = p.path; if (p.s <= 0) return [P[0][0], P[0][1], P[1][0] - P[0][0], P[1][1] - P[0][1]];
  let i = 1; while (i < P.length - 1 && P[i][2] < p.s) i++;
  const a = P[i - 1], b = P[i], f = Math.min(1, (p.s - a[2]) / ((b[2] - a[2]) || 1));
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, b[0] - a[0], b[1] - a[1]];
}
function lotClear(b, pts) { const e = game.map[b.ay][b.ax].elev; return pts.every(([u, v, r]) => { const w = lotW(b, u, v); return spotFree([w[0], w[1], e], r); }); }
// L'auto riparte: strada fino a casa (o fuori mappa se la casa non c'è più), retromarcia fino alla corsia
function lotStartOut(b, L, car) {
  if (parkOf(b).gates) return gateStartOut(b, L, car);   // parking.js
  const P = parkOf(b), r = car.back, us = P.spots[car.spot];
  const to = car.van ? game.buildings.get(car.van.from) : r && game.buildings.get(r.to), home = r && game.buildings.get(r.home);   // il furgone torna a chi l'ha mandato
  const starts = lotFrontTiles(b), goals = car.van ? (to ? accessTiles(to) : entryTiles()) : to ? (!car.trip && typeof homeParkGoal === 'function' && homeParkGoal(to) || { goals: accessTiles(to) }).goals : entryTiles();   // verso casa: fino a dove si parcheggia (parking.js)
  const route = starts.length && goals.length ? findRoute(starts, goals) : null;
  if (!route || route.length < 2) return (car.tries = (car.tries || 0) + 1) > 6 ? 'gone' : false;
  const rp = routePoints(route, false, !to), p0 = lotL(b, rp[0][0], rp[0][1]), p1 = lotL(b, rp[1][0], rp[1][1]);
  const du = p1[0] - p0[0], t = Math.abs(du) > 0.2 ? Math.sign(du) : (p0[0] < us ? -1 : 1);
  const M = lotReverse(P, us, t), Q = M[M.length - 1];
  if (car.van) M[0][1] += VAN_LOT.off;
  if (!lotClear(b, [[Q[0], Q[1], 0.75], [us, P.edge + 0.32, 0.6], [us, P.edge + 0.68, 0.45]])) return false;   // qualcuno passa: aspetta
  const tw = lotW(b, us, P.edge + 0.5);
  car.out = { tile: lotFront(b) ? [Math.floor(tw[0]), Math.floor(tw[1])] : null, route, to, home, out: !to, t, skip: (p0[0] - Q[0]) * t > 0.04 || Math.abs(du) <= 0.2 ? 0 : 1 };
  if (lotFront(b)) { car.path = lotPathOf(M.slice(0, 2)); car.out.pre = M.slice(1).map((p, i, a) => lotWorldPt(b, p, 0.45, i === a.length - 1 ? 0 : 2)); }   // il resto della retromarcia è un veicolo vero
  else { car.path = lotPathOf(M); car.out.pre = [lotWorldPt(b, Q, 0.6, 0)]; }
  car.state = 'out'; car.s = 0;
  return true;
}
function lotHandOff(b, car) {
  const o = car.out, opt = { route: o.route, pre: o.pre, skip: o.skip, color: car.color, model: car.model, lotTile: o.tile };
  if (car.van) return vanLotHandOff(b, car, o);
  if (o.out) {   // la casa non c'è più: se ne va fuori dalla mappa
    const pts = routePoints(o.route, false, true);
    spawnVehicle({ kind: 'car', people: car.people, tiles: o.route, pts: [...o.pre, ...pts.slice(o.skip)], ptOff: o.pre.length - o.skip, speed: CAR_SPEED, color: car.color, model: car.model, lotTile: o.tile, arrive() {}, cancel() {} });
  } else if (car.trip) { opt.park = true; if (!spawnCommute(b, o.to, o.home || b, false, car.people, opt)) spawnVehicle({ kind: 'car', people: car.people, tiles: o.route, pts: [...o.pre, ...routePoints(o.route, false).slice(o.skip)], ptOff: o.pre.length - o.skip, speed: CAR_SPEED, color: car.color, model: car.model, lotTile: o.tile, arrive() {}, cancel() {} }); }
  else spawnCommute(b, o.to, o.home || o.to, true, car.people, opt);
}
function lotsUpdate(dt) {
  for (const b of LOT_BLDS) {
    const L = b._lot;
    if (!L || game.buildings.get(b.id) !== b) { if (L) for (const c of L.cars) if (c.van) vanLotGone(c); LOT_BLDS.delete(b); continue; }   // demolito: il furgone fermo torna a casa (il conto dei furgoni)
    const P = parkOf(b);
    if (!P) { LOT_BLDS.delete(b); continue; }
    let doorWanted = false, busy = false;
    if (L.ext > 0) { L.ext -= dt; doorWanted = true; }   // qualcuno a piedi dalla strada (shopDoorStep)
    for (const p of L.peds) {
      if (p.wait > 0) { p.wait -= dt; if (!p.out) continue; }
      if (p.wait > 0) { doorWanted = true; continue; }   // chi esce: prima si aprono le porte
      p.s += p.speed * dt; p.step += dt * p.speed * 14;
      const q = lotPedAt(p);
      if (P.door && Math.hypot(q[0] - P.door[0], q[1] - P.door[1]) < 0.3) doorWanted = true;
      if (p.s >= p.len) p.done = true;
    }
    if (L.peds.some(p => p.done)) { const done = L.peds.filter(p => p.done); L.peds = L.peds.filter(p => !p.done); for (const p of done) if (p.onDone) p.onDone(); }
    L.door = Math.max(0, Math.min(1, L.door + (doorWanted ? dt / 0.3 : -dt / 0.45)));
    for (const car of L.cars) {
      const mine = L.peds.some(p => p.car === car.id);
      if (car.state === 'in') {
        const rem = car.path.len - car.s;
        if (P.gates && gateBlocked(L, car, dt)) { busy = true; continue; }   // un'altra auto davanti nella corsia: aspetta
        car.s += LOT.carSpeed * Math.max(0.3, Math.min(1, rem * 3 + 0.15)) * dt;
        if (car.s >= car.path.len) { car.state = 'stop'; car.t = 0; }
      } else if (car.state === 'stop') {   // fermo: scendono
        if ((car.t += dt) > 0.5) {
          car.state = car.van ? 'unload' : 'parked';
          if (car.van) vanUnload(b, L, car);   // il fattorino porta le casse dentro (sotto)
          else if (P.door) for (let k = 0; k < car.people; k++) L.peds.push(lotPed(b, car, k, false));
          else if (typeof homeLotArrived === 'function') homeLotArrived(b, car);   // auto di casa: la gente va a piedi fino alla porta (parking.js)
        }
      } else if (car.state === 'unload') {   // furgone: aspetta che il fattorino torni
        if (car.unloaded && !mine && (car.t += dt) > 0.8) { car.state = 'ready'; car.t = 0; }
      } else if (car.state === 'parked') {
        if (car.back && !mine && P.door) lotCallBack(b, L, car);   // richiamata mentre stavano ancora entrando
      } else if (car.state === 'return') {
        if (!mine && (car.t += dt) > 0.6) { car.state = 'ready'; car.t = 9; }
      } else if (car.state === 'ready') {   // tutti a bordo: parte appena la strada è libera
        if ((car.t += dt) > 0.5) { car.t = 0; const r = lotStartOut(b, L, car); if (r === 'gone') { car.gone = true; if (car.van) vanLotGone(car); } }
      } else if (car.state === 'out') {
        if (P.gates && gateBlocked(L, car, dt)) { busy = true; continue; }
        car.s += LOT.revSpeed * Math.max(0.35, Math.min(1, car.s * 4 + 0.3)) * dt;
        if (car.s >= car.path.len) { lotHandOff(b, car); car.gone = true; }
      }
      if (car.state !== 'parked') busy = true;
    }
    if (L.cars.some(c => c.gone)) L.cars = L.cars.filter(c => !c.gone);
    if (P.gates && typeof gateArmTick === 'function' && gateArmTick(b, L, P, dt)) busy = true;   // sbarre dei cancelli (parking.js)
    if (busy || L.peds.length || L.door > 0) requestDraw();
    else if (!L.cars.length && !Object.keys(L.res).some(i => vehicles.includes(L.res[i]))) { L.res = {}; LOT_BLDS.delete(b); }
  }
}
// ---------- furgoni della merce al supermercato (17/12, l'utente: "i furgoni per consegnare la merce erano un po' strani":
// si fermavano in mezzo alla strada, sparivano e ne ricompariva uno girato di traverso). Adesso il furgone entra nel posto
// giallo di carico e scarico (vanSpot), il fattorino porta dentro le casse e torna, il furgone esce in retromarcia e torna a
// chi l'ha mandato. Se il posto è occupato o non ci si arriva, come prima.
const VAN_LOT = { off: 0.045, hl: 0.27, hw: 0.105 };
function shopVanReserve(to, route, pts) {
  const P = PARK[to.kind];
  return P && P.door && P.vanSpot != null ? lotReserve(to, route, pts, true) : null;
}
// il furgone è nel posto: chi l'ha mandato riceve il furgone vero quando riparte (vanLotHandOff)
function shopVanIn(res, v) { const id = lotCarIn(res, v); return id != null; }
const VAN_WORKER = { shirt: '#2f5fa8', pants: '#2b3a5c', hairStyle: 5, cap: '#2f5fa8', jacket: null, dress: null, short: true, shoes: '#2b2b30' };
function vanUnload(b, L, car) {
  car.t = 0; car.unloaded = false;
  const w = lotWorker(b, car, false);
  w.onDone = () => {   // dentro: lascia le casse e torna fuori a mani vuote
    const back = lotWorker(b, car, true);
    back.wait = 1.6; back.onDone = () => { car.unloaded = true; };
    L.peds.push(back);
  };
  L.peds.push(w);
}
// il fattorino: dalla portiera del furgone (lato verso le porte) fino dentro il supermercato, con le casse in mano
function lotWorker(b, car, out) {
  const P = parkOf(b), us = P.spots[car.spot], sd = Math.sign(P.door[0] - us) || 1, d0 = P.door[0], dv = P.door[1];
  const pts = [[us + sd * 0.15, P.sv + 0.06], [us + sd * 0.15, P.walk], [d0 + Math.sign(us - d0) * 0.05, P.walk], [d0, dv + 0.012], [d0, dv - SHOP_IN]];
  if (out) pts.reverse();
  let s = 0; const path = pts.map((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return [p[0], p[1], s]; });
  const pd = newPed([[0, 0], [0, 0]]);
  Object.assign(pd, VAN_WORKER, { skin: car.wSkin || (car.wSkin = pd.skin), hair: car.wHair || (car.wHair = pd.hair) },
    { lot: true, path, len: s, s: 0, wait: out ? 0 : 0.5, car: car.id, out, bag: false, crate: !out, dog: null, pack: null, umb: null, speed: LOT.pedSpeed * 0.9 });
  return pd;
}
function vanLotHandOff(b, car, o) {
  const fid = car.van.from, f = game.buildings.get(fid), V = car.van;
  const pts = [...o.pre, ...routePoints(o.route, false, !f).slice(o.skip)];
  spawnVehicle({ kind: 'van', farm: V.farm, from: fid, load: 0, stripe: V.stripe, tiles: o.route, pts, ptOff: o.pre.length - o.skip, speed: VAN_SPEED, lotTile: o.tile,
    arrive() { const ff = game.buildings.get(fid); if (ff) { vanHome(ff); ff.status = ''; } },
    cancel() { const ff = game.buildings.get(fid); if (ff) vanHome(ff); } });
}
function vanLotGone(car) { const f = game.buildings.get(car.van.from); if (f) { vanHome(f); f.status = ''; } }
// auto dei parcheggi col cancello che si muovono (medio e a più piani), come ostacoli per i veicoli veri (vGridBuild)
function lotGhosts() {
  const out = [];
  for (const b of LOT_BLDS) {
    const L = b._lot, P = L && parkOf(b);
    if (!P || !P.gates) continue;
    const e = game.map[b.ay][b.ax].elev;
    for (const c of L.cars) {
      if (c.state !== 'in' && c.state !== 'out') continue;
      const q = lotPose(c.path, c.s), w = lotW(b, q[0], q[1]), f = rotVec(q[2], q[3], b.rot || 0);
      out.push({ kind: 'car', ghost: true, seg: 0, s: 0, pts: [[w[0], w[1], e, 1, 0], [w[0] + f[0] * 0.1, w[1] + f[1] * 0.1, e, 1, 0]], sp: { mx: w[0], my: w[1], h: e } });
    }
  }
  return out;
}
// c'è qualcosa che si muove nel parcheggio? (allora l'edificio si disegna dal vivo)
function lotLive(b) { const L = b._lot; return !!L && (L.peds.length > 0 || L.door > 0 || L.cars.some(c => c.state === 'in' || c.state === 'out') || (!!L.arm && Object.values(L.arm).some(s => s.v > 0))); }
function lotSig(b) { const L = b._lot; return L ? L.cars.map(c => c.spot + c.color + c.model + (c.van ? 'v' + (c.van.stripe || '') + (c.van.farm ? 'f' : '') : '')).join(',') : ''; }
// auto e persone del parcheggio come pezzi di drawParts2 (drawSupermarket, agri.js)
function lotCarParts(b) {
  const L = b._lot, out = [];
  if (!L) return out;
  const P = parkOf(b);
  for (const car of L.cars) {
    const moving = car.state === 'in' || car.state === 'out';
    if (!moving && P.tower) continue;   // nel parcheggio a più piani le auto ferme stanno dentro (si vedono dalle aperture e sul tetto)
    let q = moving ? lotPose(car.path, car.s) : lotSpotPose(P, car.spot);
    if (car.van && !moving) q = [q[0], q[1] + VAN_LOT.off, q[2], q[3]];
    const cl = car.van ? VAN_LOT.hl : LOT.cl, cw = car.van ? VAN_LOT.hw : LOT.cw;
    const hx = Math.abs(q[2]) * cl + Math.abs(q[3]) * cw, hy = Math.abs(q[3]) * cl + Math.abs(q[2]) * cw;
    out.push({ box: [q[0] - hx, q[1] - hy, q[0] + hx, q[1] + hy], h: car.van ? 11 : 8, draw(bx) {
      const mx = SB_X + (bx[0] + bx[2]) / 2, my = SB_Y + (bx[1] + bx[3]) / 2, f = rotVec(q[2], q[3], SB_R);
      const ax = Math.abs(f[0]) >= Math.abs(f[1]) ? [Math.sign(f[0]), 0] : [0, Math.sign(f[1])];
      const v = car.van ? { kind: 'van', stripe: car.van.stripe, farm: car.van.farm, load: car.state === 'in' || (car.state === 'unload' && !car.unloaded) ? 1 : 0 } : { kind: 'car', color: car.color, model: car.model };
      drawVehicle(R_C, Object.assign(v, { pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + ax[0], my + ax[1]]], seg: 0, _f: Math.abs(f[0]) > 0.999 || Math.abs(f[1]) > 0.999 ? null : f }));
    } });
  }
  // persone a piedi del parcheggio (L.peds). Chi è già dentro la bussola (anche chi è arrivato a piedi dalla strada, tolto
  // da LOT_CUR) lo disegna la porta (shopInside), sul buio della porta aperta; gli altri della strada li mette lotParts
  const PD = P.door, inside = [];
  for (const o of shopPedList(b, P)) {
    if (o.world) { if (PD && o.v < PD[1] - 0.004 && Math.abs(o.u - PD[0]) < 0.2) inside.push(o); continue; }
    if (PD && o.v < PD[1] - 0.004 && Math.abs(o.u - PD[0]) < 0.2) { inside.push(o); continue; }
    const e = 0.02, bx = [o.u - e, o.v - e, o.u + e, o.v + e];
    if (PD && Math.abs(o.u - PD[0]) < 0.2 && bx[1] < PD[1] + 0.002) { bx[1] = PD[1] + 0.002; bx[3] = Math.max(bx[3], bx[1] + 0.004); }   // sulla soglia: davanti alla bussola, non dentro
    out.push({ box: bx, h: 8, draw(bb) {
      const mx = SB_X + (bb[0] + bb[2]) / 2, my = SB_Y + (bb[1] + bb[3]) / 2;
      const [k, al] = shopShade(b, o.u, o.v);
      drawPedDark(R_C, shopPedView(o, mx, my, SB_B, SB_R), k, al);
    } });
  }
  b._shopIn = inside;
  return out;
}
function shopPedList(b, P) {
  const out = [], L = b._lot;
  if (L) for (const p of L.peds) { if (p.wait > 0) continue; const q = lotPedAt(p); out.push({ p, u: q[0], v: q[1], du: q[2], dv: q[3] }); }
  if (P.door && LOT_CUR && LOT_CUR.b === b && LOT_CUR.out.length) {
    const inv = lotInv(b);
    const keep = [];
    for (const p of LOT_CUR.out) {
      const q = lotL(b, p.pos.mx, p.pos.my), a = p.pts[p.seg], c = p.pts[Math.min(p.seg + 1, p.pts.length - 1)], d = rotVec(c[0] - a[0], c[1] - a[1], inv);
      const o = { p, u: q[0], v: q[1], du: d[0], dv: d[1], world: true };
      out.push(o);
      if (!(o.v < P.door[1] - 0.004 && Math.abs(o.u - P.door[0]) < 0.2)) keep.push(p);
    }
    LOT_CUR.out = keep;   // gli altri restano a lotParts (in fondo ai pezzi: il disegno a strati conta i pezzi per posizione)
  }
  return out;
}
// copia per il disegno: posizione e direzione qui, il resto (vestiti, passo) dal passante vero, che non si tocca
function shopPedView(o, mx, my, h, r) {
  const d = rotVec(o.du, o.dv, r), v = Object.create(o.p);
  v.pos = { mx, my, h }; v.pts = [[mx, my], [mx + d[0], my + d[1]]]; v.seg = 0;
  return v;
}
// dentro la bussola: ritagliati sul vano della porta aperta e sempre più scuri, così spariscono nel negozio
function shopInside(c, b, q, base) {
  const ins = b._shopIn, PD = parkOf(b).door;
  if (!ins || !ins.length) return;
  c.save(); c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.clip();
  for (const o of ins.slice().sort((x, y) => x.v - y.v)) {
    const w = lotW(b, o.u, o.v);
    const [k, al] = shopShade(b, o.u, o.v);
    drawPedDark(c, shopPedView(o, w[0], w[1], base, b.rot || 0), k, al);
  }
  c.restore();
}
