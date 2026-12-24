// ---------- Passanti (richiesta dell'utente: gente che si muove per la città) ----------
// Escono dalle case abitate (o dalle attività) e camminano sui marciapiedi fino a un edificio vicino
// raggiungibile a piedi (negozi, lavoro, fermate del bus, altre case), poi ci entrano e spariscono.
// Non si salvano; non contano nell'economia: sono solo per dare vita alle strade.
// Usano gli stessi punti dei veicoli ([mx, my, quota, velocità, livello]) e si disegnano con loro
// (vehiclesByTile), così edifici e terreno davanti li coprono.
const PEDS = {
  perResident: 0.15,  // passanti in giro per abitante
  max: 120,           // al massimo (prestazioni)
  every: 0.35,        // secondi tra un'uscita e l'altra
  range: 16,          // tile di strada al massimo a piedi
  speed: 0.42,        // tile al secondo
  side: 0.38,         // distanza dal centro della strada (sul marciapiede)
};
const PED_SHIRTS = ['#d94141', '#3f6fd9', '#e8c23a', '#3fa34d', '#f2f2f2', '#8e5bd1', '#e07b39', '#2fa3a3', '#e86fa0'];
const PED_PANTS = ['#2b3a5c', '#3a3a40', '#5a4630', '#4a5560', '#1f2a44'];
const PED_SKIN = ['#f1c9a5', '#e0ac85', '#c68a5e', '#8d5a3b', '#f5d6bc'];
const PED_HAIR = ['#2b1d12', '#5a3a1e', '#d9b44a', '#1b1b1b', '#8a4a20', '#b5b5b5'];

let peds = [], pedTimer = 0, pedOrigins = null, pedOriginsTimer = 0;
function clearPeds() { peds = []; pedTimer = 0; pedOrigins = null; }

function pedWalkable(x, y) {
  if (!inMap(x, y)) return false;
  const t = game.map[y][x];
  return !!t.path && (t.path === 'footpath' || (netOf(t.path) === 'road' && t.path !== 'highway' && t.path !== 'motorway'));   // niente pedoni in autostrada; le vie pedonali sì (footpath.js)
}
// tile di strada su un lato dell'edificio (con il tile dell'edificio da cui si esce)
function pedDoors(b) {
  const out = [];
  for (const p of footprint(b.kind, b.ax, b.ay, b.rot)) for (let d = 0; d < 4; d++) {
    const nx = p.x + DIRS[d].dx, ny = p.y + DIRS[d].dy;
    if (pedWalkable(nx, ny) && game.map[ny][nx].building !== b) out.push({ x: nx, y: ny, bx: p.x, by: p.y, d });
  }
  return out;
}
function pedTarget(b) {
  const d = BUILDINGS[b.kind];
  if (b.kind === 'busStop') return 2;
  if (b.kind === 'metroStation') return b._ms ? 4 : 1;   // si scende in metro (metro.js)
  if (b.kind === 'ferryTerminal') return b._fs ? 3 : 1;   // al traghetto (ferry.js)
  if (d.green) return 3;                // a fare una passeggiata nel parco
  if (d.infra || d.water || POWER[b.kind] || b.kind === 'waterWell' || b.kind === 'sewage') return 0;
  if (SHOPS[b.kind]) return 4;          // ai negozi si va più volentieri
  if (SCHOOLS[b.kind]) return 4;        // studenti che vanno a scuola (city.js)
  if (b.kind === 'museum') return 4;    // turisti e abitanti al museo (tourism.js)
  if (typeof isLeisure === 'function' && isLeisure(b)) return 4;   // cinema, teatro, biblioteca, piscina (leisure.js)
  if (b.kind === 'stadium' || b.kind === 'stadiumPro') return b.match > 0 ? 6 : 1;   // allo stadio si va soprattutto quando c'è la partita (mall.js)
  if (b.kind === 'mall') return 4;
  if (b.kind === 'postOffice' || b.kind === 'pharmacy' || b.kind === 'bank') return 2;   // uffici (civic.js)
  if (isHome(b)) return 1;
  return 2;                             // lavoro
}
function rebuildPedOrigins() {
  pedOrigins = [];
  for (const b of game.buildings.values()) {
    const w = isHome(b) ? Math.min(4, b.residents || 0) : b.kind === 'hotel' ? Math.min(4, Math.ceil((b.guests || 0) / 10)) : (b.staff || 0) > 0 || SHOPS[b.kind] ? 1 : 0;   // dall'hotel escono i turisti
    if (!w || !pedTarget(b)) continue;
    const doors = pedDoors(b);
    if (doors.length) for (let i = 0; i < w; i++) pedOrigins.push({ b, doors });
  }
}

// Percorso a piedi: BFS sulle strade (con le rampe: roadLinked) fino a un edificio vicino a caso
// weight(edificio) = quanto è probabile come meta (di base pedTarget); minDist = tile minimi di cammino
function planWalk(o, weight = pedTarget, minDist = 2) {
  // da una casa si esce dalla porta (anim.js): il giro dalla porta al marciapiede decide da quale strada si parte
  const out = typeof homeWalkOut === 'function' && isHome(o.b) ? homeWalkOut(o.b) : null;
  const N = game.size, start = out ? out.road : o.doors[Math.floor(Math.random() * o.doors.length)];
  const k0 = start.y * N + start.x, par = new Map([[k0, -1]]), dist = new Map([[k0, 0]]);
  const queue = [k0], goals = [], via = new Map();   // via: tile raggiunto attraversando un ponte a piedi -> il ponte (footpath.js)
  while (queue.length) {
    const k = queue.shift(), x = k % N, y = (k - x) / N, dd = dist.get(k);
    if (dd < PEDS.range) for (const hb of bridgesAtHead(x, y)) {   // ponti pedonali e ponti delle strade normali: dalla testa all'altra testa
      const b = hb.b; if (!pedBridge(b)) continue;
      const [fx, fy] = b.x0 === x && b.y0 === y ? bridgeTile(b, b.n) : [b.x0, b.y0], fk = fy * N + fx;
      if (par.has(fk) || !pedWalkable(fx, fy)) continue;
      par.set(fk, k); dist.set(fk, dd + b.n); via.set(fk, b); queue.push(fk);
    }
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inMap(nx, ny)) continue;
      const nb = game.map[ny][nx].building;
      if (nb && nb !== o.b && dd >= minDist) {
        const w = weight(nb);
        if (w) goals.push({ k, nb, bx: nx, by: ny, w });
      }
      const nk = ny * N + nx;
      if (dd >= PEDS.range || par.has(nk) || !pedWalkable(nx, ny) || !pedLinked(x, y, d)) continue;
      par.set(nk, k); dist.set(nk, dd + 1); queue.push(nk);
    }
  }
  if (!goals.length) return null;
  let tot = 0;
  for (const g of goals) tot += g.w;
  let r = Math.random() * tot, goal = goals[0];
  for (const g of goals) { r -= g.w; if (r <= 0) { goal = g; break; } }
  const tiles = [];
  for (let k = goal.k; k !== -1; k = par.get(k)) {
    const x = k % N, y = (k - x) / N; tiles.push([x, y]);
    const b = via.get(k);
    if (b) {   // i tile dell'impalcato, da questa testa indietro fino all'altra (terzo valore = il ponte)
      const end = b.x0 === x && b.y0 === y ? 0 : b.n;
      for (let j = 1; j < b.n; j++) { const q = bridgeTile(b, end ? b.n - j : j); tiles.push([q[0], q[1], b]); }
    }
  }
  tiles.reverse();
  return { tiles, from: [start.bx, start.by], to: [goal.bx, goal.by], dest: goal.nb, src: o.b, out };
}
// punti sul marciapiede di destra (come routePoints ma più in fuori), con l'uscita dalla porta
// dell'edificio di partenza e l'entrata in quello di arrivo
function pedPoints(walk) {
  const { tiles, from, to } = walk;
  const dirOf = (a, b) => DIRS.findIndex(D => D.dx === b[0] - a[0] && D.dy === b[1] - a[1]);
  const right = d => [-DIRS[d].dy, DIRS[d].dx];
  const n = tiles.length, pts = [], oa = PEDS.side, o = oa * (walk.side || 1);   // side -1 = sul marciapiede di sinistra (dall'auto di casa alla porta senza attraversare, parking.js)
  // br = ponte attraversato a piedi (footpath.js): quota dell'impalcato e livello 1, come i veicoli sui ponti
  const P = (mx, my, br) => pts.push([mx, my, br ? deckHeight(br, mx, my) : surfaceHeight(mx, my), 1, br ? 1 : 0]);
  // sulle vie pedonali (e sui ponti pedonali) si cammina quasi al centro, sulle strade sul marciapiede
  const footAt = q => q[2] ? bridgePath(q[2]) === 'footpath' : game.map[q[1]][q[0]].path === 'footpath';
  const offs = tiles.map(q => footAt(q) ? FOOT.side * (walk.side || 1) : o), oaS = footAt(tiles[0]) ? FOOT.side : oa, oaE = footAt(tiles[n - 1]) ? FOOT.side : oa;
  const dStart = dirOf(from, tiles[0]), dEnd = dirOf(tiles[n - 1], to);
  const S = DIRS[dStart], E = DIRS[dEnd];
  const shopS = walk.src && shopDoorWalk(walk.src, tiles[0]);
  if (walk.out) {   // esce dalla porta di casa e gira intorno ai muri fino al marciapiede (anim.js)
    for (const q of walk.out.pts) P(q[0], q[1]);
    pts.lotOut = { b: walk.src.id, n: walk.out.pts.length - 1, door: walk.out.door };
  } else if (shopS) {   // esce dalle porte scorrevoli del supermercato e attraversa il piazzale sulle strisce (anim.js)
    for (let i = shopS.length - 1; i >= 0; i--) P(shopS[i][0], shopS[i][1]);
    pts.lotOut = { b: walk.src.id, n: shopS.length - 1, door: -1, shop: true };
  } else {
    P(from[0] + 0.5 + S.dx * 0.25, from[1] + 0.5 + S.dy * 0.25);                  // porta (poco dentro l'edificio)
    P(tiles[0][0] + 0.5 - S.dx * oaS, tiles[0][1] + 0.5 - S.dy * oaS);              // marciapiede dal lato della porta
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = tiles[i];
    const dIn = i > 0 ? dirOf(tiles[i - 1], tiles[i]) : dStart;
    const dOut = i < n - 1 ? dirOf(tiles[i], tiles[i + 1]) : dEnd;
    const ri = right(dIn), ro = right(dOut), o = offs[i], br = tiles[i][2];
    if (dIn === dOut) P(x + 0.5 + ro[0] * o, y + 0.5 + ro[1] * o, br);
    else if (dIn !== (dOut + 2) % 4) P(x + 0.5 + (ri[0] + ro[0]) * o, y + 0.5 + (ri[1] + ro[1]) * o);   // angolo
    if (i < n - 1) { const m = MID_UV[dOut], oe = Math.abs(offs[i + 1]) < Math.abs(o) ? offs[i + 1] : o; P(x + m[0] + ro[0] * oe, y + m[1] + ro[1] * oe, br || tiles[i + 1][2]); }
  }
  if (shopS) {   // uscendo dal supermercato: niente angolo del marciapiede oltre le strisce (si tornava indietro)
    const k = shopS.length;
    while (pts.length > k + 1) { const a = pts[k - 1], m = pts[k], z = pts[k + 1]; if ((m[0] - a[0]) * (z[0] - m[0]) + (m[1] - a[1]) * (z[1] - m[1]) < 0) pts.splice(k, 1); else break; }
  }
  const [lx, ly] = tiles[n - 1];
  const inn = typeof homeWalkIn === 'function' && walk.dest && isHome(walk.dest) ? homeWalkIn(walk.dest, lx, ly) : null;
  if (inn) {   // arriva a una casa: dal marciapiede fino alla porta, che si apre (anim.js)
    pts.lotIn = { b: walk.dest.id, from: pts.length, door: inn.door };
    for (let i = inn.pts.length - 1; i >= 0; i--) P(inn.pts[i][0], inn.pts[i][1]);
    return pts;
  }
  const shopE = walk.dest && shopDoorWalk(walk.dest, tiles[n - 1]);
  if (shopE) {   // supermercato (17/12, l'utente: sparivano nel parcheggio): sulle strisce fino alle porte, che si aprono (anim.js)
    // l'angolo del marciapiede dell'ultimo tile può stare oltre le strisce: non si va fino là per poi tornare indietro
    while (pts.length >= 2) { const a = pts[pts.length - 2], m = pts[pts.length - 1]; if ((m[0] - a[0]) * (shopE[0][0] - m[0]) + (m[1] - a[1]) * (shopE[0][1] - m[1]) < 0) pts.pop(); else break; }
    pts.lotIn = { b: walk.dest.id, from: pts.length, door: -1, shop: true };
    for (const q of shopE) P(q[0], q[1]);
    return pts;
  }
  P(lx + 0.5 + E.dx * oaE, ly + 0.5 + E.dy * oaE);                                // marciapiede dal lato dell'arrivo
  P(to[0] + 0.5 - E.dx * 0.25, to[1] + 0.5 - E.dy * 0.25);                         // dentro la porta
  return pts;
}
const PED_DRESS = ['#d94f6b', '#3f8fd9', '#f2b33a', '#7a4fb0', '#2fa37a', '#e8e0d0'];
const PED_JACKETS = ['#3a4a6a', '#6b4a2e', '#2f2f36', '#7a1f2a', '#556b3a', '#c8b48a'];
const PED_SHOES = ['#2b2b30', '#5a3a22', '#f2f2f2', '#3a4a7a'];
const PED_DOGS = ['#c8955a', '#2b2b30', '#f2ead8', '#8a5a32'];
const PED_PACKS = ['#e0453a', '#3f6fd9', '#f2c230', '#43a85a', '#a05ad9', '#ff8a3d'];
function newPed(pts) {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  return { kind: 'ped', pts, seg: 0, s: 0, speed: PEDS.speed * (0.85 + Math.random() * 0.3), lotOut: pts.lotOut || null, lotIn: pts.lotIn || null,
    shirt: pick(PED_SHIRTS), pants: pick(PED_PANTS), skin: pick(PED_SKIN), hair: pick(PED_HAIR),
    step: Math.random() * 6, bag: Math.random() < 0.25, umb: Math.random() < 0.8 ? pick(UMB_COLS) : null,   // ombrello quando piove (weather.js)
    // 08/12 passanti più curati: pettinatura, vestito o pantaloni, giacca, maniche corte, scarpe, a volte il cane
    hairStyle: Math.floor(Math.random() * 6), dress: Math.random() < 0.2 ? pick(PED_DRESS) : null,
    jacket: Math.random() < 0.3 ? pick(PED_JACKETS) : null, short: Math.random() < 0.45, shoes: pick(PED_SHOES),
    cap: pick(PED_SHIRTS), dog: Math.random() < 0.07 ? pick(PED_DOGS) : null };
}
function spawnPed() {
  if (!pedOrigins || !pedOrigins.length) return;
  const o = pedOrigins[Math.floor(Math.random() * pedOrigins.length)];
  if (!game.buildings.has(o.b.id)) return;
  const walk = planWalk(o);
  if (!walk) return;
  const p = newPed(pedPoints(walk));
  if (walk.dest.kind === 'busStop') p.stop = walk.dest.id;   // va a prendere il bus
  if (SCHOOLS[walk.dest.kind] && isHome(o.b)) { p.pack = PED_PACKS[Math.floor(Math.random() * PED_PACKS.length)]; p.bag = false; }   // studente con lo zaino
  peds.push(p);
}
function pedsUpdate(dt) {
  if ((pedOriginsTimer -= dt) <= 0) { pedOriginsTimer = 3; rebuildPedOrigins(); }
  if (typeof doorsUpdate === 'function') doorsUpdate(dt);   // porte che si aprono e si chiudono (anim.js)
  const want = Math.min(PEDS.max, Math.floor((game.population || 0) * PEDS.perResident * pedMul()));   // con la pioggia meno gente a piedi (weather.js)
  if ((pedTimer -= dt) <= 0) { pedTimer = PEDS.every; if (peds.length < want) spawnPed(); }
  if (!peds.length) return;
  const keep = [];
  for (const p of peds) {
    if (p.waiting != null) {   // aspetta il bus sotto la pensilina (bus.js lo fa salire); se la fermata sparisce o il bus non passa più, se ne va
      const s = game.buildings.get(p.waiting);
      if (s && s.depot && (p.waitT -= dt) > 0) keep.push(p);
      continue;
    }
    if (p.board && !vehicles.includes(p.board)) continue;   // il bus non c'è più
    if ((p.lotOut || p.lotIn) && pedDoorStep(p)) { keep.push(p); continue; }   // aspetta che la porta si apra (anim.js)
    p.step += dt * p.speed * 14;
    if (!moveVehicle(p, dt)) { keep.push(p); continue; }
    if (p.onEnd) p.onEnd();   // arrivato all'auto di casa: si parte (parking.js)
    // arrivato a una fermata servita: aspetta lì (al massimo BUS.maxWait persone), fermo, girato verso la strada
    const s = p.stop != null && !p.board ? game.buildings.get(p.stop) : null;
    if (s && s.depot && peds.filter(q => q.waiting === s.id).length < BUS.maxWait) {
      const e = p.pts[p.pts.length - 1], k = (Math.random() - 0.5) * 0.3;
      const along = Math.abs(e[0] - (s.ax + 0.5)) > Math.abs(e[1] - (s.ay + 0.5));   // la porta è su un lato in x: ci si mette in fila lungo y
      const q = [e[0] + (along ? 0 : k), e[1] + (along ? k : 0), e[2], 1, 0];
      p.pts = [q, q]; p.seg = 0; p.s = 0; p.waiting = s.id; p.waitT = 180; p.step = 0;
      keep.push(p);
    }
  }
  peds = keep;
}
// strada tolta sotto i piedi: chi ci passava entra nel primo edificio (sparisce piano, non si vede)
function pedsOnRoadRemoved(x, y) {
  peds = peds.filter(p => !p.pts.some(q => Math.floor(q[0]) === x && Math.floor(q[1]) === y));
}
// un ponte tolto: via chi lo stava attraversando a piedi o doveva passarci (footpath.js)
function pedsOnBridgeRemoved(b) {
  const ks = new Set(); for (let i = 1; i < b.n; i++) { const q = bridgeTile(b, i); ks.add(q[1] * game.size + q[0]); }
  peds = peds.filter(p => !p.pts.some(q => q[4] === 1 && ks.has(Math.floor(q[1]) * game.size + Math.floor(q[0]))));
}

// Passante (08/12, richiesta dell'utente "modifica i passanti"): più alto e proporzionato, con le scarpe, le
// ginocchia che si piegano, i pantaloni o il vestito, la maglietta con il lato in ombra (a volte la giacca aperta),
// le braccia con le maniche e le mani, il collo, la testa con gli occhi quando viene verso lo schermo e sei
// pettinature (corti, lunghi, coda, chignon, calvo, berretto con la visiera verso dove cammina). Borsa della
// spesa in mano, zaino per gli studenti, a volte un cane al guinzaglio che trotta dietro.
// Passante che entra (o esce) da una porta buia (18/12, l'utente: "come le macchine nel tunnel, ma per la gente che entra
// nel supermercato"): disegnato su una tela piccola, scurito solo nei suoi pixel (k = 0..1) e copiato con la trasparenza
// alpha, così sparisce piano nel buio
const PDARK = { cv: null, g: null };
function drawPedDark(c, v, k, alpha = 1) {
  if (alpha <= 0.01) return;
  if (k <= 0.01 && alpha >= 0.99) { drawPed(c, v); return; }
  const T = c.getTransform(), s = T.a;
  if (T.b || T.c || s !== T.d || !DETAIL) { const ga = c.globalAlpha; c.globalAlpha = ga * alpha; try { drawPed(c, v); } finally { c.globalAlpha = ga; } return; }
  const [x0, y0] = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h), W = Math.ceil(26 * s), H = Math.ceil(28 * s);
  if (!PDARK.cv) { PDARK.cv = document.createElement('canvas'); PDARK.g = PDARK.cv.getContext('2d'); }
  const cv = PDARK.cv, g = PDARK.g;
  if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
  const ox = Math.round(x0 * s + T.e - 13 * s), oy = Math.round(y0 * s + T.f - 23 * s);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
  g.setTransform(s, 0, 0, s, T.e - ox, T.f - oy);
  drawPed(g, v);
  if (k > 0.01) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(14,16,22,' + k.toFixed(3) + ')'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha *= alpha;
  c.drawImage(cv, 0, 0, W, H, ox, oy, W, H);
  c.restore();
}
// ---- Passanti copiati da immagini già pronte (0.60.0) ----
// Un passante sono 25-30 comandi del canvas, a ogni fotogramma: con 80 passanti sullo schermo erano 2000 comandi a zoom 1
// e 700 a zoom 2. Il disegno dipende solo da com'è fatto il passante, da dove guarda e dal momento del passo: l'immagine
// si fa una volta per passante, direzione (16), momento del passo (PSPR.Q) e zoom e poi si copia sui pixel interi dello
// schermo (come i veicoli). Solo i passanti della strada: quelli nei giardini e chi porta cartelli, casse o palloncini
// si disegnano come prima. window.PSPR_OFF = true: come prima.
const PSPR = { map: new Map(), px: 0, max: 2.5e6, Q: 8, seq: 0, W: 18, H: 20, ox: 9, oy: 16 };
function drawPedSprite(c, v) {
  if (window.PSPR_OFF || window.BCACHE_OFF || !DETAIL || v.prot || v.balloon || v.crate) return false;
  const T = c.getTransform(), s = T.a;
  if (T.b || T.c || s !== T.d || s < 1 || s > 6 || s !== Math.round(s)) return false;
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const dq = dx || dy ? (Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) + 16) & 15 : 16;
  const TAU = Math.PI * 2, st = ((v.step % TAU) + TAU) % TAU, q = Math.min(PSPR.Q - 1, Math.floor(st / TAU * PSPR.Q));
  const umb = WX_UMB && v.umb ? 1 : 0, id = v._pid || (v._pid = ++PSPR.seq);
  const key = (((id * 17 + dq) * 8 + q) * 4 + umb + (v.bag ? 2 : 0)) * 8 + s;
  const W = PSPR.W * s, H = PSPR.H * s;
  let cv = PSPR.map.get(key);
  if (!cv) {
    if (PSPR.px + W * H > PSPR.max) for (const [k, e] of PSPR.map) { PSPR.map.delete(k); PSPR.px -= e.width * e.height; if (PSPR.px + W * H <= PSPR.max * 0.8) break; }   // via le più vecchie
    cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), ang = dq * Math.PI / 8;
    const f = Object.assign({}, v, { pos: { mx: 0, my: 0, h: 0 }, pts: dq === 16 ? [[0, 0], [0, 0]] : [[0, 0], [Math.cos(ang), Math.sin(ang)]], seg: 0, step: (q + 0.5) / PSPR.Q * TAU });
    const [fx, fy] = iso(0, 0, 0, 0, 0), as = animSeen;
    g.setTransform(s, 0, 0, s, (PSPR.ox - fx) * s, (PSPR.oy - fy) * s);
    drawPed(g, f);
    animSeen = as;
    PSPR.map.set(key, cv); PSPR.px += W * H;
  } else if (!(CACHE_FRAME - cv._f < 20)) { PSPR.map.delete(key); PSPR.map.set(key, cv); }   // usata da poco: in fondo alla fila (basta ogni tanto)
  cv._f = CACHE_FRAME;
  const [x0, y0] = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h);
  c.drawImage(cv, (Math.round(x0 * s + T.e) - T.e) / s - PSPR.ox, (Math.round(y0 * s + T.f) - T.f) / s - PSPR.oy, PSPR.W, PSPR.H);
  animSeen = true;
  return true;
}
function drawPed(c, v) {
  if (!DETAIL) return;
  const { mx, my, h } = v.pos;
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  const [x0, y0] = iso(0, 0, mx, my, h);
  let sx = ((b[0] - a[0]) - (b[1] - a[1])) * TW / 2, sy = ((b[0] - a[0]) + (b[1] - a[1])) * TH / 2;
  const L = Math.hypot(sx, sy) || 1; sx /= L; sy /= L;
  const sw = Math.sin(v.step), sw2 = Math.cos(v.step), back = sy < 0;
  const skin = v.skin || '#f1c9a5', hair = v.hair || '#2b1d12', shoes = v.shoes || '#2b2b30';
  const line = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
  const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  c.lineCap = 'round';
  // cane al guinzaglio: dietro, di lato, un po' più indietro (disegnato prima se sta verso il fondo)
  const dog = () => {
    const dx = x0 - sx * 3.2 + sy * 1.4, dy = y0 - sy * 1.8 - sx * 0.6, bob = Math.abs(Math.sin(v.step * 2)) * 0.4;
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(dx, dy, 1.6, 0.6, 0, 0, Math.PI * 2); c.fill();
    for (const k of [-1, 1]) for (const e of [-0.7, 0.7]) line([dx + sx * e, dy + sy * e * 0.5 - 1], [dx + sx * e + sx * k * 0.2 * sw, dy + sy * e * 0.5], v.dog, 0.45);
    c.fillStyle = v.dog; c.beginPath(); c.ellipse(dx, dy - 1.3 - bob, 1.3, 0.75, Math.atan2(sy * 0.5, sx), 0, Math.PI * 2); c.fill();
    dot(dx + sx * 1.2, dy + sy * 0.6 - 1.9 - bob, 0.6, v.dog);
    line([dx - sx * 1.2, dy - sy * 0.6 - 1.4 - bob], [dx - sx * 1.8, dy - sy * 0.9 - 2.2 - bob + sw * 0.3], v.dog, 0.4);   // coda
    line([dx + sx * 1.2, dy + sy * 0.6 - 2], [x0 - 1.1 - sx * sw * 0.6, y0 - 3.0], 'rgba(60,40,30,0.8)', 0.25);   // guinzaglio alla mano dal lato del cane
  };
  if (v.dog && back) dog();
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x0, y0, 1.9, 0.85, 0, 0, Math.PI * 2); c.fill();
  // gambe: anca -> ginocchio -> piede; la gamba che va avanti si piega
  const hipY = y0 - 3.1, leg = (side, ph, col) => {
    const f = ph * 1.1, hx = x0 + side * 0.45;
    const foot = [hx + sx * f, y0 - 0.25 + sy * f * 0.5], knee = [hx + sx * f * 0.55 + sx * 0.25 * Math.max(0, ph), hipY + 1.5 + sy * f * 0.25 - Math.max(0, ph) * 0.25];
    line([hx, hipY], knee, col, 0.9); line(knee, foot, v.dress ? skin : col, v.dress ? 0.6 : 0.85);
    c.fillStyle = shoes; c.beginPath(); c.ellipse(foot[0] + sx * 0.3, foot[1] + 0.1, 0.65, 0.35, Math.atan2(sy * 0.5, sx), 0, Math.PI * 2); c.fill();
  };
  const pants = v.dress || v.pants || '#2b3a5c';
  leg(-1, sw, shadeC(pants, -0.18)); leg(1, -sw, pants);
  if (v.dress) {                                                                   // gonna del vestito
    c.fillStyle = v.dress; c.beginPath(); c.moveTo(x0 - 1, hipY - 0.6); c.lineTo(x0 + 1, hipY - 0.6); c.lineTo(x0 + 1.45, hipY + 1.6); c.lineTo(x0 - 1.45, hipY + 1.6); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.beginPath(); c.moveTo(x0, hipY - 0.6); c.lineTo(x0 + 1, hipY - 0.6); c.lineTo(x0 + 1.45, hipY + 1.6); c.lineTo(x0 + 0.2, hipY + 1.6); c.closePath(); c.fill();
  }
  const shY = y0 - 5.6;                                                           // spalle
  const top = v.dress || v.shirt || '#d94141', sleeve = v.jacket || top;
  const arm = (side, ph) => {
    const sh = [x0 + side * 1.05, shY + 0.3], el = [sh[0] + side * 0.15 + sx * ph * 0.55, sh[1] + 1.4 + sy * ph * 0.3], hd = [el[0] + sx * ph * 0.6, el[1] + 1.3 + sy * ph * 0.3];
    line(sh, el, side < 0 ? shadeC(sleeve, -0.15) : sleeve, 0.7);
    line(el, hd, v.jacket || !v.short ? (side < 0 ? shadeC(sleeve, -0.15) : sleeve) : skin, 0.6);
    dot(hd[0], hd[1] + 0.2, 0.38, skin);
    return hd;
  };
  // manifestanti (protest.js): braccio alzato con il cartello, la bandiera o il pugno (k = 0 giù come quando si cammina,
  // 1 alzato sopra la testa), megafono davanti alla bocca, striscione tenuto con tutte e due le mani
  const PI = v.prot && v.prot.item;
  const armUp = (side, k) => {
    const sh = [x0 + side * 1.05, shY + 0.3];
    const ed = [sh[0] + side * 0.15 + sx * sw * 0.55, sh[1] + 1.4 + sy * sw * 0.3], hdd = [ed[0] + sx * sw * 0.6, ed[1] + 1.3 + sy * sw * 0.3];
    const eu = [sh[0] + side * 0.5, sh[1] - 1.0], hu = [sh[0] + side * 0.42, sh[1] - 2.45];
    const eb = [ed[0] + (eu[0] - ed[0]) * k, ed[1] + (eu[1] - ed[1]) * k], hd = [hdd[0] + (hu[0] - hdd[0]) * k, hdd[1] + (hu[1] - hdd[1]) * k];
    const col = side < 0 ? shadeC(sleeve, -0.15) : sleeve;
    line(sh, eb, col, 0.7); line(eb, hd, v.jacket || !v.short ? col : skin, 0.6);
    dot(hd[0], hd[1] + 0.2 * (1 - k), 0.38 + 0.12 * k, skin);
    return hd;
  };
  const armMega = () => {
    const sh = [x0 + 1.05, shY + 0.3], eb = [x0 + 1.4, shY + 0.7], hd = [x0 + 0.6 + sx * 0.45, shY - 1.15 + sy * 0.2];
    line(sh, eb, sleeve, 0.7); line(eb, hd, v.jacket || !v.short ? sleeve : skin, 0.6); dot(hd[0], hd[1], 0.4, skin);
    return hd;
  };
  const pack = () => { const px = x0 - sx * 0.9, py = shY + 0.4 - sy * 0.45; c.fillStyle = v.pack; c.fillRect(px - 0.9, py, 1.8, 2.3); c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(px, py, 0.9, 2.3); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(px - 0.9, py, 1.8, 0.35); };
  if (v.pack && !back) pack();
  // casse in braccio (il fattorino del furgone, anim.js): davanti al petto, dietro la schiena se va via dallo schermo
  const crate = () => {
    const bx = x0 + sx * 1.1, by = shY + 1.6 + sy * 0.55, w = 1.55, hh = 1.5;
    for (let k = 0; k < 2; k++) {
      const y = by - k * hh * 1.05;
      c.fillStyle = '#c8955a'; c.fillRect(bx - w, y - hh, w * 2, hh);
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(bx, y - hh, w, hh);
      c.fillStyle = '#e0b47a'; c.fillRect(bx - w, y - hh, w * 2, 0.35);
      c.fillStyle = 'rgba(80,50,20,0.55)'; c.fillRect(bx - 0.15, y - hh, 0.3, hh);
    }
  };
  if (v.crate && back) crate();
  arm(-1, v.crate || PI === 'hold' ? 0.55 : -sw);
  // busto: un po' più largo sulle spalle, lato destro in ombra, colletto
  c.fillStyle = top; c.beginPath(); c.moveTo(x0 - 1.1, shY); c.quadraticCurveTo(x0, shY - 0.45, x0 + 1.1, shY); c.lineTo(x0 + 0.9, hipY - 0.2); c.lineTo(x0 - 0.9, hipY - 0.2); c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.17)'; c.beginPath(); c.moveTo(x0 + 0.2, shY - 0.2); c.lineTo(x0 + 1.1, shY); c.lineTo(x0 + 0.9, hipY - 0.2); c.lineTo(x0 + 0.2, hipY - 0.2); c.closePath(); c.fill();
  if (v.jacket) {                                                                  // giacca aperta: due falde ai lati
    for (const sd of [-1, 1]) { c.fillStyle = sd < 0 ? v.jacket : shadeC(v.jacket, -0.15); c.beginPath(); c.moveTo(x0 + sd * 1.15, shY); c.lineTo(x0 + sd * (back ? 0.05 : 0.4), shY - 0.1); c.lineTo(x0 + sd * (back ? 0.05 : 0.45), hipY + 0.2); c.lineTo(x0 + sd * 0.98, hipY + 0.2); c.closePath(); c.fill(); }
  } else if (!v.dress) line([x0 - 0.9, hipY - 0.25], [x0 + 0.9, hipY - 0.25], 'rgba(0,0,0,0.35)', 0.35);   // cintura
  if (v.thief) { c.fillStyle = '#f2f2f2'; c.fillRect(x0 - 0.9, shY + 0.7, 1.8, 0.4); c.fillRect(x0 - 0.88, shY + 1.6, 1.76, 0.4); }   // ladro: maglia a righe (city.js)
  const hand = v.crate || PI === 'hold' ? arm(1, 0.55) : PI === 'mega' ? armMega() : PI && PI !== 'none' ? armUp(1, protLift(v)) : arm(1, sw);
  if (v.crate && !back) crate();
  if (v.pack && back) pack();
  if (v.bag) {                                                                    // borsa della spesa in mano, con il manico
    c.fillStyle = '#f2ead8'; c.fillRect(hand[0] - 0.7, hand[1] + 0.4, 1.4, 1.5); c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(hand[0], hand[1] + 0.4, 0.7, 1.5);
    c.fillStyle = '#4f9a40'; c.fillRect(hand[0] - 0.5, hand[1] + 0.1, 0.4, 0.4); c.fillStyle = '#e04a3a'; c.fillRect(hand[0] + 0.1, hand[1] + 0.05, 0.4, 0.4);
  }
  // collo e testa
  line([x0, shY - 0.2], [x0, shY - 0.7], skin, 0.6);
  const hx = x0, hy = shY - 1.6, hs = v.hairStyle | 0;
  if (hs === 1 && !back) { c.fillStyle = hair; c.fillRect(hx - 0.95, hy - 0.2, 1.9, 1.7); }   // capelli lunghi dietro la testa
  dot(hx, hy, 0.95, skin);
  dot(hx + 0.35, hy + 0.15, 0.6, 'rgba(0,0,0,0.08)');
  c.fillStyle = hair; c.beginPath();
  if (hs === 4) { /* calvo */ }
  else if (hs === 5) {                                                            // berretto con la visiera
    c.fillStyle = v.cap || '#3f6fd9'; c.beginPath(); c.arc(hx, hy - 0.1, 1, Math.PI, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(hx + sx * 0.9, hy - 0.05 + sy * 0.3, 0.9, 0.3, Math.atan2(sy * 0.5, sx), 0, Math.PI * 2); c.fill();
  } else {
    if (back) c.arc(hx, hy, 1, 0, Math.PI * 2); else c.arc(hx, hy - 0.15, 1, Math.PI * 1.05, Math.PI * 1.95);
    c.fill();
    if (hs === 1) { c.fillRect(hx - 1, hy - 0.4, 0.45, 2); c.fillRect(hx + 0.55, hy - 0.4, 0.45, 2); }   // lunghi sui lati
    if (hs === 2) dot(hx - sx * 1.1, hy + 0.1, 0.45, hair), line([hx - sx * 1.1, hy + 0.1], [hx - sx * 1.5, hy + 1.4 + Math.abs(sw) * 0.2], hair, 0.55);   // coda
    if (hs === 3) dot(hx - sx * 0.3, hy - 1, 0.55, hair);                             // chignon
  }
  if (!back) { c.fillStyle = '#2b2b30'; c.fillRect(hx - 0.45 + sx * 0.3, hy + 0.05, 0.28, 0.28); c.fillRect(hx + 0.2 + sx * 0.3, hy + 0.05, 0.28, 0.28); }   // occhi
  if (PI && PI !== 'hold' && PI !== 'none' && typeof drawProtItem === 'function') drawProtItem(c, v, hand, x0, y0, sx, sy, back, line);   // cartello, bandiera, megafono
  if (v.dog && !back) dog();
  if (WX_UMB && v.umb) drawUmbrella(c, x0, hy, v, sx);   // piove: l'ombrello aperto (weather.js)
  else if (v.balloon && typeof drawBalloon === 'function') drawBalloon(c, v, hand, back);   // palloncino del parco divertimenti (amuse.js)
  c.lineCap = 'butt';
  animSeen = true;
}
