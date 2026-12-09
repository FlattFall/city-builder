// ---------- Bus: fermate e deposito (richiesta dell'utente) ----------
// Una fermata è "servita" se un deposito dei bus con autisti la raggiunge per strada. Gli abitanti
// delle case entro BUS.walk tile da una fermata servita possono lavorare nelle attività entro
// BUS.walk tile da un'altra fermata dello stesso deposito, a qualsiasi distanza (così le case non
// devono stare accanto alle aziende). In più le attività servite lavorano BUS.boost più in fretta
// (`busBoost`): conviene costruirle. I bus si vedono: girano dal deposito per tutte le fermate.
function buildBusNet() {
  const all = [...game.buildings.values()];
  const depots = all.filter(b => b.kind === 'busDepot' && (b.workers || 0) > 0 && accessTiles(b).length);
  const stops = all.filter(b => b.kind === 'busStop');
  const served = new Map();   // fermata -> deposito
  const keysOf = new Map();   // fermata -> linee che ci passano ("deposito:linea", o solo "deposito" senza linee)
  for (const s of stops) { s.depot = null; s.lineKeys = null; }
  for (const d of depots) {
    const lines = busActiveLines(d);
    const reach = s => findRoute(accessTiles(d), accessTiles(s));
    if (lines.length) {
      for (const l of lines) for (const id of l.stops) {
        const s = game.buildings.get(id);
        if (!s || s.kind !== 'busStop' || !reach(s)) continue;
        s.depot = s.depot || d.id; served.set(s.id, d.id);
        if (!keysOf.has(s.id)) keysOf.set(s.id, new Set());
        keysOf.get(s.id).add(d.id + ':' + l.id);
      }
    } else for (const s of stops) {   // deposito senza linee: il bus passa da tutte le fermate che raggiunge (come prima)
      if (s.depot || !reach(s)) continue;
      s.depot = d.id; served.set(s.id, d.id);
      if (!keysOf.has(s.id)) keysOf.set(s.id, new Set());
      keysOf.get(s.id).add(String(d.id));
    }
  }
  const near = new Map();     // edificio -> linee delle fermate vicine
  for (const s of stops) {
    const K = keysOf.get(s.id);
    if (!K) continue;
    for (const b of all) {
      if (b.kind === 'busStop' || b.kind === 'busDepot' || BUILDINGS[b.kind].infra) continue;
      if (distToBuilding(b, s.ax, s.ay) > BUS.walk) continue;
      if (!near.has(b.id)) near.set(b.id, new Set());
      for (const k of K) near.get(b.id).add(k);
    }
  }
  game.bus = { served, near, timer: 5 };
}
// linee di un deposito che hanno almeno una fermata (buslines.js)
function busActiveLines(d) { return (d.lines || []).filter(l => l.stops && l.stops.length); }
function busLinked(h, b) {
  if (typeof trainLinked === 'function' && trainLinked(h, b)) return true;   // anche col treno o col tram (trains.js)
  const N = game.bus && game.bus.near;
  if (!N) return false;
  const a = N.get(h.id), c = N.get(b.id);
  if (!a || !c) return false;
  for (const d of a) if (c.has(d)) return true;
  return false;
}
function busBoost(b) { return game.bus && game.bus.near.has(b.id) && !isHome(b) ? 1 + BUS.boost : 1; }
function busTick(dt) {
  if (!game.bus || (game.bus.timer -= dt) <= 0) buildBusNet();
  if (typeof busLinesOpen === 'function' && busLinesOpen() && (game.busWinT = (game.busWinT || 0) - dt) <= 0) { game.busWinT = 2; renderBusLines(); }   // bus in giro aggiornati
  for (const d of game.buildings.values()) {
    if (d.kind !== 'busDepot' || !(d.workers > 0)) continue;
    const lines = busActiveLines(d);
    const go = (key, timerOwner, max, route, extra) => {
      timerOwner.busTimer = (timerOwner.busTimer ?? 3) - dt;
      if (timerOwner.busTimer > 0) return;
      timerOwner.busTimer = BUS.every;
      if (vehicles.filter(v => v.kind === 'bus' && v.from === d.id && v.line === key).length >= max) return;
      const r = route();
      if (r) spawnVehicle(Object.assign({ kind: 'bus', from: d.id, line: key, tiles: r, pts: routePoints(r, false), speed: BUS.speed, stops: r.stops, nextStop: 0, arrive() {}, cancel() {} }, extra));
    };
    if (!lines.length) { go(null, d, BUS.perDepot, () => busRoute(d)); continue; }   // senza linee: un giro per tutte le fermate
    for (const l of lines) go(l.id, l, Math.max(1, l.buses || 1), () => busTrip(d, l.stops.map(id => game.buildings.get(id)).filter(s => s && s.kind === 'busStop')), { lineColor: l.color });
  }
}
// giro senza linee: deposito -> la fermata più vicina -> la più vicina a quella... -> deposito
function busRoute(d) {
  let todo = [...game.buildings.values()].filter(s => s.kind === 'busStop' && s.depot === d.id);
  if (!todo.length) return null;
  const start = accessTiles(d);
  if (!start.length) return null;
  const order = [];
  let [cx, cy] = start[0];
  while (todo.length) {
    todo.sort((a, b) => Math.hypot(a.ax - cx, a.ay - cy) - Math.hypot(b.ax - cx, b.ay - cy));
    const s = todo.shift(); order.push(s); cx = s.ax; cy = s.ay;
  }
  return busTrip(d, order);
}
// Il bus si ferma solo dalla parte giusta della strada (richiesta dell'utente del 09/12): si guida a destra, quindi
// arriva sul tile davanti alla fermata andando nel verso che la lascia alla sua destra (h). Se viene dall'altra
// parte fa il giro: la strada fino al tile prima (B) non passa dal tile della fermata (S); dopo la fermata prosegue
// dritto (A) e la strada dopo non torna indietro su S (niente inversioni a U). Se non si può, si ferma come prima.
function busStopApproach(s) {
  if (typeof busStopFront !== 'function') return null;
  const S = busStopFront(s);
  if (!inMap(S[0], S[1]) || !game.map[S[1]][S[0]].path || netOf(game.map[S[1]][S[0]].path) !== 'road') return null;
  const side = busBaySide(S[0], S[1]);
  if (side < 0) return null;
  const h = (side + 3) % 4, D = DIRS[h];
  const link = (a, b) => inMap(a[0], a[1]) && driveNeighbors(a[0], a[1], 0).some(([x, y, l]) => x === b[0] && y === b[1] && !l);
  const B = [S[0] - D.dx, S[1] - D.dy], A = [S[0] + D.dx, S[1] + D.dy];
  return { S, h, B: link(B, S) ? B : null, A: link(S, A) ? A : null };
}
function busTrip(d, stops) {
  const start = accessTiles(d);
  if (!start.length || !stops.length) return null;
  let tiles = [[start[0][0], start[0][1], 0]], cur = [tiles[0]], prevS = null;
  const out = [];   // dove si ferma: [x, y, id della fermata] nell'ordine del giro
  const join = leg => { tiles = tiles.concat(leg.slice(1)); cur = [tiles[tiles.length - 1]]; };
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  for (const s of stops) {
    const ap = busStopApproach(s);
    let leg = null, good = false;
    if (ap && ap.B) {
      const kS = nodeKey(ap.S[0], ap.S[1], 0), av = new Set([kS]);
      if (prevS) av.add(prevS);
      const toB = same(cur[0], ap.B) ? [cur[0]] : (findRoute(cur, [ap.B], av) || findRoute(cur, [ap.B], new Set([kS])));
      if (toB) { leg = toB.concat([[ap.S[0], ap.S[1], 0]]); good = true; }
    }
    if (!leg) leg = findRoute(cur, accessTiles(s));
    if (!leg) continue;
    join(leg);
    out.push([cur[0][0], cur[0][1], s.id]);
    prevS = null;
    if (good && ap.A) { tiles.push([ap.A[0], ap.A[1], 0]); cur = [tiles[tiles.length - 1]]; prevS = nodeKey(ap.S[0], ap.S[1], 0); }
    if (tiles.length > 900) break;   // giro troppo lungo: basta così
  }
  const back = findRoute(cur, start, prevS ? new Set([prevS]) : null) || findRoute(cur, start);
  if (back) join(back);
  if (tiles.length < 2 || !out.length) return null;
  tiles.stops = out;
  return tiles;
}

// ---------- Fermate vere (richiesta dell'utente: quando passa il bus si deve vedere la gente che scende e va al lavoro) ----------
// Il bus si ferma a ogni fermata del suo giro: chi aspettava sotto la pensilina sale, poi scendono
// uno alla volta i passeggeri, che camminano sul marciapiede fino al posto di lavoro (o a un negozio)
// vicino alla fermata. Restituisce true finché il bus deve restare fermo (simUpdate non lo muove).
function busHold(v, dt) {
  v.speedMul = 1;
  if (v.hold > 0) {
    v.hold -= dt;
    // scendono uno alla volta
    while (v.off && v.off.length && v.off[0].t >= v.hold) { const o = v.off.shift(); busAlight(v, o.stop); }
    if (v.hold <= 0 && peds.some(p => p.board === v)) v.hold = 0.3;   // aspetta chi sta ancora salendo
    if (v.hold <= 0 && v.bm) { const p = vehiclePos(v); v.bm.phase = 'out'; v.bm.start = [p.mx, p.my]; }   // esce dal golfo guidando
    else if (v.hold <= 0) v.bay = null;
    return v.hold > 0;
  }
  // golfo (09/12, l'utente: "deve entrare con il muso come se stesse parcheggiando"): l'entrata e l'uscita sono una
  // curva a S fatta guidando davvero (posizione logica in corsia che avanza, spostamento di lato e muso girato solo nel
  // disegno: busBayPose); entrando rallenta fino a fermarsi, uscendo riparte piano
  if (v.bm && v.bm.phase === 'out') {
    const p = vehiclePos(v), m = v.bm, t = Math.hypot(p.mx - m.start[0], p.my - m.start[1]);   // strada fatta (anche se gira)
    if (t >= BUS_BAY.outLen || !game.buildings.has(m.s)) { v.bm = null; v.bay = null; }
    else v.speedMul = 0.22 + 0.78 * Math.sqrt(Math.max(0, t) / BUS_BAY.outLen);
    return false;
  }
  const st = v.stops && v.stops[v.nextStop];
  if (!st) return false;
  const p = vehiclePos(v);
  const s = game.buildings.get(st[2]);
  const bayOk = !!s && s.kind === 'busStop' && typeof busStopFront === 'function' && busStopFront(s)[0] === st[0] && busStopFront(s)[1] === st[1];
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  const sl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, F = [(b[0] - a[0]) / sl, (b[1] - a[1]) / sl];
  let arrived = false;
  if (bayOk && v.bm && v.bm.phase === 'in' && v.bm.s === s.id && vehicleDir(v) === v.bm.d) {
    const m = v.bm, rem = (m.C[0] - p.mx) * m.F[0] + (m.C[1] - p.my) * m.F[1];
    if (rem > 0.03) { v.speedMul = Math.max(0.16, Math.sqrt(rem / m.E)); return false; }   // frena piano fino al punto giusto
    m.phase = 'stop'; arrived = true;
  } else if (bayOk && v.bm && v.bm.phase === 'in') { v.bm = null; v.bay = null; }   // ha cambiato strada: niente golfo
  if (bayOk && !v.bm) {
    const cx = st[0] + 0.5, cy = st[1] + 0.5, fwd = (cx - p.mx) * F[0] + (cy - p.my) * F[1], lat = Math.abs((cx - p.mx) * F[1] - (cy - p.my) * F[0]);
    const ap = busStopApproach(s), tx = Math.floor(p.mx), ty = Math.floor(p.my);
    const lined = ap && vehicleDir(v) === ap.h && ((tx === st[0] && ty === st[1]) || (ap.B && tx === ap.B[0] && ty === ap.B[1]));   // sulla corsia giusta, nel tile prima o in quello della fermata
    if (lined && fwd > 0.25 && fwd <= BUS_BAY.inLen && lat < 0.45) {   // dritto verso la fermata: comincia a entrare nel golfo
      const C = [p.mx + F[0] * fwd, p.my + F[1] * fwd], q = busBayPoint(s), dq = [q[0] - C[0], q[1] - C[1]], k = dq[0] * F[0] + dq[1] * F[1];
      v.bm = { s: s.id, C, F, Lv: [dq[0] - F[0] * k, dq[1] - F[1] * k], phase: 'in', E: fwd, d: vehicleDir(v) };
      v.bay = s.id; s._bayBus = v;
      v.speedMul = 1;
      return false;
    }
  }
  if (!arrived) {
    if (Math.floor(p.mx) !== st[0] || Math.floor(p.my) !== st[1]) return false;
    const along = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? p.mx - st[0] : p.my - st[1], dirPos = (b[0] - a[0]) + (b[1] - a[1]) >= 0;
    if (dirPos ? along < 0.45 : along > 0.55) return false;   // si ferma a metà del tile, davanti alla fermata
    if (bayOk) {   // arrivato girando (non dritto): entra nel golfo di lato in un attimo, poi esce guidando
      const C = [p.mx, p.my], q = busBayPoint(s), dq = [q[0] - C[0], q[1] - C[1]], k = dq[0] * F[0] + dq[1] * F[1];
      v.bm = { s: s.id, C, F, Lv: [dq[0] - F[0] * k, dq[1] - F[1] * k], phase: 'stop', slide: true, E: 1 };
      v.bay = s.id; s._bayBus = v;
    }
  }
  v.nextStop++;
  if (!s || s.kind !== 'busStop') { v.bm = null; v.bay = null; return false; }
  const bp = bayOk ? busBayPoint(s) : [p.mx, p.my];   // dove sta il bus fermo (nel golfo della fermata)
  // chi aspettava sale: cammina fino al bus e sparisce dentro
  let on = 0;
  for (const w of peds) if (w.waiting === s.id) {
    const q = w.pts[0];
    w.waiting = null; w.board = v; w.seg = 0; w.s = 0; w.speed = PEDS.speed * 1.2;
    w.pts = [q, [bp[0] + (q[0] - bp[0]) * 0.2, bp[1] + (q[1] - bp[1]) * 0.2, p.h, 1, 0]];
    on++;
  }
  // chi scende: quanti dipende da quanti posti di lavoro e negozi ci sono vicino alla fermata
  // (dove ci sono aziende o negozi scendono in 2-5 per andare al lavoro, dove ci sono solo case 1-2 che tornano a casa)
  const near = busTargetsNear(s);
  const n = near.work ? 2 + Math.floor(Math.random() * (BUS.maxOff - 1)) : near.home ? 1 + Math.floor(Math.random() * 2) : 0;
  v.hold = Math.max(on || n ? BUS.stopTime : 1.6, 0.9 + n * 0.45);   // almeno un attimo fermo anche se nessuno sale
  v.off = [];
  if (v.bm && v.bm.slide) v.hold += BUS_BAY.slide;   // entrato di lato: il tempo per spostarsi nel golfo
  for (let i = 0; i < n; i++) v.off.push({ t: v.hold - 0.6 - (v.bm && v.bm.slide ? BUS_BAY.slide : 0) - i * 0.45, stop: s });
  v.bayTot = v.hold;
  return true;
}
// posti dove va chi scende: attività con lavoratori e negozi entro BUS.walk dalla fermata
function busWorkWeight(b) {
  if (!b || isHome(b) || b.kind === 'busStop' || b.kind === 'busDepot' || BUILDINGS[b.kind].infra) return busHomeWeight(b) * 0.15;
  if (jobsOf(b)) return 4;
  return SHOPS[b.kind] ? 1 : 0;
}
function busHomeWeight(b) { return b && isHome(b) && (b.residents || 0) > 0 ? 1 : 0; }
function busTargetsNear(s) {
  const n = { work: 0, home: 0 };
  for (const b of game.buildings.values()) if (distToBuilding(b, s.ax, s.ay) <= BUS.walk) { if (busHomeWeight(b)) n.home++; else if (busWorkWeight(b)) n.work++; }
  return n;
}
// un passeggero scende dal bus e va a piedi al lavoro
function busAlight(v, s) {
  if (!game.buildings.has(s.id)) return;
  const doors = pedDoors(s);
  if (!doors.length) return;
  const walk = planWalk({ b: s, doors }, busWorkWeight, 1);
  if (!walk) return;
  const pts = pedPoints(walk), p0 = vehiclePos(v), bp = v.bay === s.id ? busBayPoint(s) : [p0.mx, p0.my], p = { mx: bp[0], my: bp[1], h: p0.h };
  // parte dal bus (non da dentro la pensilina): dalla portiera sale sul marciapiede dal lato della fermata
  const side = [s.ax + 0.5 - p.mx, s.ay + 0.5 - p.my], L = Math.hypot(side[0], side[1]) || 1;
  pts.splice(0, 2, [p.mx + side[0] / L * 0.12, p.my + side[1] / L * 0.12, p.h, 1, 0], [p.mx + side[0] / L * 0.34, p.my + side[1] / L * 0.34, p.h, 1, 0]);
  const ped = newPed(pts);
  ped.bag = Math.random() < 0.6;   // chi va al lavoro ha spesso la borsa
  peds.push(ped);
}

// ---------- Disegno ----------
// Fermata: palina con il cartello, pensilina con la panchina
function drawBusStop(c, x, y, base, r) {
  // Ordine fisso (prima i pezzi si mescolavano girando la fermata, segnalazione dell'utente):
  // marciapiede sempre per primo; pensilina (pali, vetro, panchina ordinati tra loro, tettoia per
  // ultima) e palina sono due blocchi separati, ordinati con sortParts.
  const rb = bx => rotBox(bx.map(v => v * 2), r).map(v => v / 2);
  const POST = { l: '#6b7077', r: '#55595f', t: '#8a8f96' };
  const part = (p, b) => {
    const top = box(c, x, y, base + (p.z || 0) / STEP, b[0], b[1], b[2], b[3], p.h, p.col);
    if (p.glass && DETAIL) {   // riflesso sul vetro
      const P = (u, v, h) => iso(x, y, u, v, base + h / STEP);
      aline(c, P(b[0], b[3], 3), P(b[2], b[3], 8), '#ffffff', 0.5, 0.6);
    }
    return top;
  };
  box(c, x, y, base, ...rb([0.08, 0.08, 0.92, 0.5]), 1, { l: '#b4b4ac', r: '#9a9a92', t: '#cfcfc6', plain: true });
  const shelter = [
    { box: [0.14, 0.14, 0.19, 0.2], h: 11, z: 1, col: POST },
    { box: [0.71, 0.14, 0.76, 0.2], h: 11, z: 1, col: POST },
    { box: [0.19, 0.15, 0.71, 0.19], h: 9, z: 2, col: { l: '#a8d8ef', r: '#86b9d3', t: '#c4e6f5' }, glass: true },   // vetro dietro
    { box: [0.14, 0.2, 0.18, 0.36], h: 8, z: 2, col: { l: '#a8d8ef', r: '#86b9d3', t: '#c4e6f5' }, glass: true },    // vetro di lato
    { box: [0.26, 0.24, 0.64, 0.34], h: 1.5, z: 2.5, col: { l: '#8a5a3a', r: '#6b4428', t: '#a06a44' } },             // panchina
  ];
  const roof = { box: [0.1, 0.1, 0.8, 0.44], h: 1.2, z: 12, col: { l: '#2f55b0', r: '#24448e', t: '#3f6fd9' } };
  const sign = [
    { box: [0.82, 0.62, 0.86, 0.66], h: 15, z: 0, col: { l: '#8a8f96', r: '#6b7077', t: '#9aa0a8' } },
    { box: [0.78, 0.61, 0.9, 0.67], h: 4, z: 12, col: { l: '#ffd34d', r: '#e0b02a', t: '#ffe27a' } },
  ];
  const blocks = [
    { b: rb([0.1, 0.1, 0.8, 0.44]), i: 0, draw() {
      const it = shelter.map((p, i) => { const b = rb(p.box); return { p, b, i, depth: b[2] + b[3] }; });
      for (const { p, b } of sortParts(it)) part(p, b);
      part(roof, rb(roof.box));
    } },
    { b: rb([0.78, 0.6, 0.9, 0.68]), i: 1, draw() { for (const p of sign) part(p, rb(p.box)); } },
  ];
  for (const k of blocks) k.depth = k.b[2] + k.b[3];
  for (const k of sortParts(blocks)) k.draw();
}
// la fermata guarda la strada: rotazione con il lato aperto (+v) verso una strada accanto
function busStopRotation(x, y, pref, net = 'road') {
  for (const r of [pref, 0, 1, 2, 3]) {
    const f = rotUV(1, 2.6, r).map(k => k / 2);   // punto davanti alla fermata (v = 1.3)
    const nx = x + Math.floor(f[0]), ny = y + Math.floor(f[1]);
    if (inMap(nx, ny) && game.map[ny][nx].path && netOf(game.map[ny][nx].path) === net) return r;
  }
  return pref;
}
// Deposito: capannone con due grandi portoni e un bus parcheggiato fuori
function drawBusDepot(c, ax, ay, base, r) {
  groundRect(c, ax, ay, base, [0.1, 1.3, 1.9, 2.0], r, '#6f737a');
  drawParts(c, ax, ay, base, r, [
    { box: [0.1, 0.15, 1.9, 1.25], h: 18, col: { l: '#e8dcc0', r: '#c9bc9e', t: '#7d8590' },
      roof: { rh: 5, back: '#4a4f5a', roof: '#5b616c', gable: '#c9bc9e' },
      doors: [{ face: '+v', a: 0.25, b: 0.85, z1: 13, color: '#4a4f5a' }, { face: '+v', a: 1.1, b: 1.7, z1: 13, color: '#4a4f5a' },
        { face: '+v', a: 0.1, b: 1.9, z0: 14, z1: 16.5, color: '#e07b39' }] },
    { box: [1.25, 1.4, 1.85, 1.65], h: 7, col: { l: '#ffcc33', r: '#e0a820', t: '#ffe066' } },   // bus parcheggiato
  ]);
}

// Deposito dei bus 3x4 (proposta del 02/12, poi "più dettagliato"): rimessa lunga con tre portoni (uno aperto con il
// muso di un bus dentro), lucernari, sfiati e grondaie; palazzina degli uffici con pensilina dell'entrata e bandiera;
// piazzale con gli stalli, strisce pedonali e i bus; rifornimento con pompe e cisterna; staccionata, rastrelliera delle
// bici, cestini, panchina e alberi
function drawBusDepotBig(c, ax, ay, base, r) { withRotRect(3, 4, () => drawBusDepot34(c, ax, ay, base, r)); }
function drawBusDepot34(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const hall = { l: '#c9d3dc', r: '#a7b2bd', t: '#8f99a4' };
  const office = { l: '#efe7d6', r: '#cfc5b0', t: '#9aa1a8' };
  const steel = { l: '#d8dce2', r: '#b4bac2', t: '#eef0f3', plain: true };
  const dark = { l: '#5b616c', r: '#4a4f58', t: '#6e7580', plain: true };
  const orangeC = { l: '#e07b39', r: '#b85f28', t: '#f39a5e', plain: true };
  const orange = '#e07b39', glass = '#9fc4e0';
  const fwd = rotVec(0, 1, r);
  const seen = face => { const onU = face[1] === 'u', sg = face[0] === '-' ? -1 : 1, n = rotVec(onU ? sg : 0, onU ? 0 : sg, r); return (n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0); };
  // ---- a terra ----
  groundRect(c, ax, ay, base, [0.04, 1.6, 2.96, 3.96], r, '#62666d');                  // piazzale d'asfalto
  groundRect(c, ax, ay, base, [2.02, 1.66, 2.96, 2.98], r, '#b9b4a8');                  // marciapiede degli uffici
  for (const u of [0.2, 0.68, 1.16, 1.64]) groundLine(c, ax, ay, base, r, [[u, 2.05], [u, 3.15]], '#eeeeee', 0.6);   // stalli
  groundLine(c, ax, ay, base, r, [[0.2, 3.15], [1.64, 3.15]], '#eeeeee', 0.6);
  for (const u of [0.44, 0.92, 1.4]) groundLine(c, ax, ay, base, r, [[u - 0.1, 3.08], [u + 0.1, 3.08]], '#f2d23c', 0.9);   // fermaruote
  groundLine(c, ax, ay, base, r, [[0.1, 1.95], [2.0, 1.95]], '#f2d23c', 0.7);       // linea gialla davanti ai portoni
  for (let k = 0; k < 5; k++) { const v = 2.2 + k * 0.12; groundRect(c, ax, ay, base, [1.72, v, 2.0, v + 0.06], r, '#e8e8e8'); }   // strisce pedonali
  groundRect(c, ax, ay, base, [0.04, 3.3, 0.6, 3.96], r, '#69b058');                    // aiuola con gli alberi
    const bus = (u, v, drv) => ({ box: [u - 0.13, v - 0.42, u + 0.13, v + 0.42], h: 14, draw(b) {
    const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2;
    drawVehicle(c, { kind: 'bus', pos: { mx, my, h: base }, pts: [[mx, my], [mx + fwd[0], my + fwd[1]]], seg: 0 });
  } });
  // portoni a rulli (il secondo aperto: dentro è buio e si vede il muso giallo di un bus)
  const door = (face, a, open) => open ? [{ face, a, b: a + 0.66, z1: 19, color: '#2e3238' }] :
    [{ face, a, b: a + 0.66, z1: 19, color: '#8a919b' }, ...[4, 8, 12, 16].map(z => ({ face, a: a + 0.02, b: a + 0.64, z0: z, z1: z + 0.6, color: '#737a84' }))];
  const frame = (face, a) => [{ face, a: a - 0.03, b: a, z1: 20, color: orange }, { face, a: a + 0.66, b: a + 0.69, z1: 20, color: orange }];
  const P = (u, v, z) => iso(ax, ay, ...rotUV(u, v, r), z);
  const fu = (u, v, z, w, h, col) => poly(c, [P(u, v, z), P(u + w, v, z), P(u + w, v, z + h), P(u, v, z + h)], col);   // rettangolo sulla faccia +v
  drawParts2(c, ax, ay, base, r, [
    // rimessa
    { box: [0.1, 0.12, 2.9, 1.62], h: 28, col: hall, roof: { rh: 7, back: '#5b616c', roof: '#6e7580', gable: '#a7b2bd' }, doors: [
      ...door('+v', 0.22), ...door('+v', 1.12, true), ...door('+v', 2.02),
      ...frame('+v', 0.22), ...frame('+v', 1.12), ...frame('+v', 2.02),
      { face: '+v', a: 0.1, b: 2.9, z0: 21, z1: 24, color: orange },
      ...[0.48, 1.38, 2.28].map(a => ({ face: '+v', a, b: a + 0.14, z0: 24.6, z1: 27, color: '#ffffff' })),   // numeri dei portoni
      ...[0.35, 0.8, 1.25, 1.7, 2.15, 2.6].map(a => ({ face: '-v', a, b: a + 0.22, z0: 15, z1: 21, color: glass })),
      ...[0.35, 0.8, 1.25, 1.7, 2.15, 2.6].map(a => ({ face: '-v', a, b: a + 0.22, z0: 5, z1: 11, color: glass })),
      ...[0.3, 0.7, 1.1].map(a => ({ face: '+u', a, b: a + 0.24, z0: 15, z1: 21, color: glass })),
      ...[0.3, 0.7, 1.1].map(a => ({ face: '-u', a, b: a + 0.24, z0: 15, z1: 21, color: glass })),
      ...[0.3, 0.7, 1.1].map(a => ({ face: '-u', a, b: a + 0.24, z0: 5, z1: 11, color: glass })),
      { face: '+u', a: 0.3, b: 0.62, z1: 12, color: '#5b616c' }, { face: '+u', a: 0.8, b: 1.4, z0: 4, z1: 11, color: glass },
      { face: '+u', a: 0.1, b: 1.62, z0: 24.5, z1: 27, color: orange }, { face: '-u', a: 0.1, b: 1.62, z0: 24.5, z1: 27, color: orange },
      { face: '-v', a: 0.1, b: 2.9, z0: 24.5, z1: 27, color: orange },
      ...[0.14, 2.82].map(a => ({ face: '+v', a, b: a + 0.04, z1: 28, color: '#8a919b' })),   // grondaie
    ], after(bx, top) {
      if (!DETAIL || !seen('+v')) return;
      // il bus dentro il portone aperto: muso giallo, parabrezza scuro, fari, numero della linea
      fu(1.3, 1.62, base + 1 / STEP, 0.3, 12 / STEP, '#ffcc33');
      fu(1.32, 1.62, base + 6.5 / STEP, 0.26, 4.5 / STEP, '#2b3a4a');
      fu(1.33, 1.62, base + 11.2 / STEP, 0.24, 1.6 / STEP, '#1a1a1a');
      c.fillStyle = '#f39a5e'; const l1 = P(1.31, 1.62, base + 2 / STEP), l2 = P(1.56, 1.62, base + 2 / STEP);
      c.fillRect(l1[0] - 0.6, l1[1] - 2, 1.6, 1.2); c.fillRect(l2[0] - 1, l2[1] - 2, 1.6, 1.2);
      // lampade sopra i portoni
      c.fillStyle = '#fff3b0';
      for (const a of [0.55, 1.45, 2.35]) { const q = P(a, 1.62, base + 20.2 / STEP); c.fillRect(q[0] - 1, q[1] - 0.6, 2, 1); }
    } },
    // sfiati e lucernari sul colmo
    { group: [
      { box: [0.55, 0.82, 0.71, 0.92], h: 4, z: 34, col: steel },
      { box: [1.45, 0.82, 1.61, 0.92], h: 4, z: 34, col: steel },
      { box: [2.35, 0.82, 2.51, 0.92], h: 4, z: 34, col: steel },
    ] },
    // cartello sul tetto: giallo con il bus bianco
    { group: [
      { box: [1.1, 0.78, 1.16, 0.84], h: 8, z: 35, col: steel }, { box: [1.84, 0.78, 1.9, 0.84], h: 8, z: 35, col: steel },
      { box: [1.04, 0.78, 1.96, 0.84], h: 9, z: 41, col: { l: '#ffcc33', r: '#e0a820', t: '#ffe066', plain: true }, after(bx, top) {
        if (!DETAIL || !seen('+v')) return;
        fu(1.22, 0.84, top - 7.5 / STEP, 0.56, 5.5 / STEP, '#ffffff');
        fu(1.27, 0.84, top - 5.3 / STEP, 0.46, 2 / STEP, '#5b8fd9');
        c.fillStyle = '#333'; for (const a of [1.32, 1.68]) { const q = P(a, 0.84, top - 7.5 / STEP); c.beginPath(); c.arc(q[0], q[1], 0.9, 0, Math.PI * 2); c.fill(); }
      } },
    ] },
    // palazzina degli uffici a due piani, con la pensilina dell'entrata e l'insegna
    { box: [2.1, 1.9, 2.9, 2.9], h: 24, col: office, doors: [
      { face: '+v', a: 2.2, b: 2.38, z1: 9, color: '#5a3d2b' }, { face: '+v', a: 2.22, b: 2.36, z0: 4.5, z1: 8, color: glass },
      ...[2.48, 2.68].map(a => ({ face: '+v', a, b: a + 0.14, z0: 4, z1: 9, color: glass })),
      ...[2.2, 2.44, 2.68].map(a => ({ face: '+v', a, b: a + 0.14, z0: 13, z1: 19, color: glass })),
      ...[2.2, 2.44, 2.68].map(a => ({ face: '-v', a, b: a + 0.14, z0: 13, z1: 19, color: glass })),
      ...[2.2, 2.44, 2.68].map(a => ({ face: '-v', a, b: a + 0.14, z0: 4, z1: 9, color: glass })),
      ...[2.05, 2.3, 2.55].map(a => ({ face: '+u', a, b: a + 0.14, z0: 4, z1: 9, color: glass })),
      ...[2.05, 2.3, 2.55].map(a => ({ face: '+u', a, b: a + 0.14, z0: 13, z1: 19, color: glass })),
      ...[2.05, 2.3, 2.55].map(a => ({ face: '-u', a, b: a + 0.14, z0: 13, z1: 19, color: glass })),
      ...[2.05, 2.3, 2.55].map(a => ({ face: '-u', a, b: a + 0.14, z0: 4, z1: 9, color: glass })),
      { face: '+v', a: 2.1, b: 2.9, z0: 21, z1: 23, color: orange }, { face: '+u', a: 1.9, b: 2.9, z0: 21, z1: 23, color: orange },
      { face: '-u', a: 1.9, b: 2.9, z0: 21, z1: 23, color: orange }, { face: '-v', a: 2.1, b: 2.9, z0: 21, z1: 23, color: orange },
      { face: '+v', a: 2.1, b: 2.9, z0: 10.5, z1: 11.5, color: '#d8cdb6' }, { face: '+u', a: 1.9, b: 2.9, z0: 10.5, z1: 11.5, color: '#d8cdb6' },   // marcapiano
    ] },
    { box: [2.15, 2.9, 2.43, 3.06], h: 1.2, z: 10, col: orangeC },                          // pensilina della porta
    { box: [2.55, 2.12, 2.75, 2.32], h: 4, z: 24, col: steel },                              // condizionatori sul tetto
    { box: [2.25, 2.12, 2.4, 2.27], h: 3, z: 24, col: steel },
    { group: [                                                                                // bandiera
      { box: [2.84, 2.82, 2.86, 2.84], h: 12, z: 24, col: steel },
      { box: [2.84, 2.84, 2.86, 3.02], h: 4, z: 31, col: { l: '#3f7ad9', r: '#2f62b8', t: '#5b8fe9', plain: true } },
    ] },
    // rifornimento: pensilina con due pompe (con la pistola rossa) e la cisterna del gasolio dietro
    { group: [
      ...[[2.18, 3.18], [2.76, 3.18], [2.18, 3.76], [2.76, 3.76]].map(([u, v]) => ({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 14, col: steel })),
      { box: [2.1, 3.1, 2.84, 3.84], h: 2.5, z: 14, col: orangeC },
      { box: [2.1, 3.1, 2.84, 3.84], h: 0.8, z: 16.5, col: { l: '#ffffff', r: '#e6e6e6', t: '#d9dde2', plain: true } },
    ] },
    ...[3.44, 3.66].map(v => ({ group: [
      { box: [2.38, v - 0.06, 2.5, v + 0.06], h: 7, col: { l: '#e8e8ea', r: '#c4c6ca', t: '#ffffff', plain: true } },
      { box: [2.5, v - 0.03, 2.53, v + 0.01], h: 2, z: 3, col: { l: '#d94141', r: '#b03030', t: '#e86060', plain: true } },
    ] })),
    { box: [2.88, 3.2, 2.96, 3.8], h: 6, cyl: false, col: { l: '#4f8a40', r: '#3f7233', t: '#58974a', plain: true } },   // cisterna verde (in basso, dietro le pompe)
    // staccionata grigia sul lato sinistro e dietro
    { box: [0.04, 1.66, 0.07, 3.28], h: 4, col: steel },
    { box: [0.04, 0.04, 2.96, 0.07], h: 4, col: steel },
    // rastrelliera delle bici, cestini, panchina dei conducenti
    { box: [2.92, 1.7, 2.96, 1.86], h: 3, col: dark },
    { box: [1.76, 1.68, 1.84, 1.76], h: 4, cyl: true, col: { l: '#3f8a4a', r: '#2f6a38', t: '#4fa05a' } },
    { box: [2.04, 3.0, 2.1, 3.06], h: 4, cyl: true, col: { l: '#3f8a4a', r: '#2f6a38', t: '#4fa05a' } },
    bench(1.88, 3.12, false),
    bus(0.44, 2.6), bus(0.92, 2.6), bus(1.4, 2.6),
    partTree(c, ax, ay, base, 0.22, 3.75, 4), partTree(c, ax, ay, base, 0.3, 3.45, 9),
  ]);
}
