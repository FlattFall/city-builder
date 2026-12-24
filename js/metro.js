// ---------- Metropolitana (0.53.0, 23/12, richiesta dell'utente: "Metropolitana sì, mettila") ----------
// Gallerie sotto terra (t.metro, game.metros = indici dei tile; si vedono nel sottosuolo, tasto U, o con uno strumento
// della metro in mano), stazioni 1x1 con le scale che scendono accanto a una strada e un deposito 2x2 da cui partono i
// treni. Le linee si fanno come quelle dei bus (d.lines = [{ id, num, color, stops, trains }] salvate con il deposito):
// il treno va avanti e indietro tra la prima e l'ultima stazione fermandosi in ognuna. Le linee che hanno una stazione
// in comune fanno una rete sola (si cambia linea). Chi abita entro METRO.walk tile da una stazione servita va a lavorare,
// a scuola o a fare la spesa vicino a un'altra stazione della stessa rete in metro: niente auto in strada (traffic.js
// tripsTick), biglietto pagato alla città, case più felici (city.js). I treni non si salvano (ripartono dal deposito).
// Le gallerie passano sotto tutto (strade, case, acqua); la ruspa le toglie solo nel sottosuolo.
const METRO = { walk: 9, speed: 3.2, accel: 1.6, stop: 4, ticket: 3, upkeep: 25, maxTrains: 4, tunnelCost: 120,
  every: 14, cars: 3, carL: 0.3, carGap: 0.04, carW: 0.13, carH: 5, happy: 4, track: 0.1, gapT: 1.45 };
const METRO_COLORS = ['#e0453a', '#2f78d8', '#2fa84f', '#f2a81e', '#9b4fd9', '#1fb5b0', '#e05aa8', '#7a5230'];
const METRO_TOOLS = ['metroTunnel', 'metroStation', 'metroDepot'];
const MT_RED = '#d42a2a', MT_RED_D = '#a81f1f';
let ML = null;   // finestra delle linee aperta: { depot, line }
const MR = { map: null, trains: [], spawn: new Map(), cost: 0, seq: 0 };   // treni in movimento (non salvati)

// ---------- Gallerie ----------
function metroEdge(x, y) { const N = game.size; return x <= 0 || y <= 0 || x >= N - 1 || y >= N - 1; }
function metroAt(x, y) { return inMap(x, y) && !!game.map[y][x].metro; }
function metroChanged() { game.metroVer = (game.metroVer || 0) + 1; MDRAW.key = null; ML_ROUTE.key = null; requestDraw(); }
function metroSet(x, y, on) {
  const t = game.map[y][x], k = y * game.size + x;
  if (!game.metros) game.metros = new Set();
  if (on) { t.metro = true; game.metros.add(k); } else { delete t.metro; game.metros.delete(k); }
  metroChanged();
}
// percorso della galleria da a a b: il più corto a 4 direzioni con poche curve, riusa le gallerie che ci sono già
const METRO_ROUTE = { margin: 10, turn: 0.4, have: 0.05 };
function metroRoute(a, b) {
  const N = game.size, M = METRO_ROUTE.margin;
  const x0 = Math.max(1, Math.min(a.x, b.x) - M), y0 = Math.max(1, Math.min(a.y, b.y) - M), x1 = Math.min(N - 2, Math.max(a.x, b.x) + M), y1 = Math.min(N - 2, Math.max(a.y, b.y) + M);
  const dist = new Map(), prev = new Map(), H = [];
  const push = (c, s) => { H.push([c, s]); let i = H.length - 1; while (i) { const j = (i - 1) >> 1; if (H[j][0] <= H[i][0]) break; [H[i], H[j]] = [H[j], H[i]]; i = j; } };
  const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[i], H[m]] = [H[m], H[i]]; i = m; } } return top; };
  const st = (a.y * N + a.x) * 5 + 4; dist.set(st, 0); push(0, st);
  while (H.length) {
    const [cost, s] = pop();
    if (cost > (dist.get(s) ?? Infinity)) continue;
    const k = Math.floor(s / 5), dir = s % 5, x = k % N, y = (k - x) / N;
    if (x === b.x && y === b.y) {
      const path = []; let q = s;
      while (q != null) { const kk = Math.floor(q / 5); path.push({ x: kk % N, y: Math.floor(kk / N) }); q = prev.get(q); }
      path.reverse();
      return { path, add: path.filter(p => !metroAt(p.x, p.y)) };
    }
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
      const c2 = cost + (metroAt(nx, ny) ? METRO_ROUTE.have : 1) + (dir < 4 && dir !== d ? METRO_ROUTE.turn : 0);
      const ns = (ny * N + nx) * 5 + d;
      if (c2 < (dist.get(ns) ?? Infinity)) { dist.set(ns, c2); prev.set(ns, s); push(c2, ns); }
    }
  }
  return null;
}
// piano della galleria (anteprima e costruzione): un clic = un tile, trascinando = fino all'arrivo
function planMetro(a, b) {
  if (!a || !inMap(a.x, a.y)) return null;
  if (metroEdge(a.x, a.y)) return { path: [a], add: [], bad: TR('Troppo vicino al bordo della mappa') };
  if (b && (b.x !== a.x || b.y !== a.y)) {
    if (!inMap(b.x, b.y) || metroEdge(b.x, b.y)) return { path: [a, b], add: [], bad: TR('Troppo vicino al bordo della mappa') };
    return metroRoute(a, b) || { path: [a, b], add: [], bad: TR('La galleria non ci passa') };
  }
  return { path: [a], add: metroAt(a.x, a.y) ? [] : [a] };
}
function metroPlanCost(plan) { return plan ? plan.add.length * METRO.tunnelCost : 0; }
function layMetro(plan) {
  if (!plan || plan.bad) return { ok: false, msg: plan && plan.bad };
  if (typeof toolLocked === 'function' && toolLocked('metroTunnel')) return { ok: false, msg: TR('Bloccato: sbloccalo nei Progressi (P)') };
  if (!plan.add.length) return { ok: false };
  const cost = metroPlanCost(plan);
  if (game.money < cost) return { ok: false, msg: TR('Fondi insufficienti') };
  game.money -= cost;
  for (const p of plan.add) { game.map[p.y][p.x].metro = true; game.metros.add(p.y * game.size + p.x); }
  metroChanged(); game.dirty = true;
  return { ok: true, n: plan.add.length, cost };
}
// edificio della metro costruito: sotto c'è la galleria; con la finestra delle linee aperta la stazione va nella linea
function onMetroBuilt(b) {
  for (const p of footprint(b.kind, b.ax, b.ay, b.rot)) if (inMap(p.x, p.y)) { game.map[p.y][p.x].metro = true; game.metros.add(p.y * game.size + p.x); }
  metroChanged();
  if (b.kind === 'metroStation' && metroLinesOpen()) {
    const d = game.buildings.get(ML.depot), l = metroLineOf(d, ML.line);
    if (l && !l.stops.includes(b.id)) { l.stops.push(b.id); renderMetroLines(); }
  }
}
function onMetroRemoved(b) {
  if (b.kind === 'metroStation') for (const d of game.buildings.values()) if (d.kind === 'metroDepot' && d.lines) for (const l of d.lines) l.stops = l.stops.filter(id => id !== b.id);
  metroChanged();
  if (metroLinesOpen()) renderMetroLines();
}

// ---------- Rete: linee, stazioni servite, chi ci arriva a piedi ----------
function metroBFS(starts, goal) {
  const N = game.size, gk = goal.y * N + goal.x, prev = new Map(), q = [];
  for (const s of starts) { const k = s.y * N + s.x; if (metroAt(s.x, s.y) && !prev.has(k)) { prev.set(k, -1); q.push(k); } }
  for (let i = 0; i < q.length; i++) {
    const k = q[i];
    if (k === gk) {
      const path = [];
      for (let p = k; p !== -1; p = prev.get(p)) { const x = p % N; path.push({ x, y: (p - x) / N }); }
      return path.reverse();
    }
    const x = k % N, y = (k - x) / N;
    for (const D of DIRS) {
      const nx = x + D.dx, ny = y + D.dy, nk = ny * N + nx;
      if (!metroAt(nx, ny) || prev.has(nk)) continue;
      prev.set(nk, k); q.push(nk);
    }
  }
  return null;
}
// punti del percorso (centri dei tile, bordi, curve arrotondate) e dove stanno le stazioni
function metroPathPts(seq, stIdx) {
  const Z = (x, y) => game.map[y][x].elev, pts = [], center = [];
  const add = p => { const l = pts[pts.length - 1]; if (!l || Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) > 1e-6) pts.push(p); };
  for (let i = 0; i < seq.length; i++) {
    const a = seq[i], p = seq[i - 1], n = seq[i + 1], z = Z(a.x, a.y);
    if (p) add([(a.x + p.x) / 2 + 0.5, (a.y + p.y) / 2 + 0.5, (z + Z(p.x, p.y)) / 2]);
    const di = p && [a.x - p.x, a.y - p.y], dn = n && [n.x - a.x, n.y - a.y];
    if (di && dn && di[0] !== dn[0] && di[1] !== dn[1] && !(di[0] === -dn[0] && di[1] === -dn[1])) {   // curva: arco (Bézier) da bordo a bordo
      const e0 = [a.x + 0.5 - di[0] * 0.5, a.y + 0.5 - di[1] * 0.5], e1 = [a.x + 0.5 + dn[0] * 0.5, a.y + 0.5 + dn[1] * 0.5], cc = [a.x + 0.5, a.y + 0.5];
      for (let k = 1; k <= 5; k++) {
        const f = k / 6, A = (1 - f) * (1 - f), B = 2 * f * (1 - f), C = f * f;
        add([A * e0[0] + B * cc[0] + C * e1[0], A * e0[1] + B * cc[1] + C * e1[1], z]);
        if (k === 3) center[i] = pts.length - 1;
      }
    } else { add([a.x + 0.5, a.y + 0.5, z]); center[i] = pts.length - 1; }
  }
  if (pts.length < 2) pts.push([pts[0][0] + 0.01, pts[0][1], pts[0][2]]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1], stopS: stIdx.map(i => cum[center[i]]), sig: seq.map(p => p.x + ',' + p.y).join(';') };
}
// punto del percorso a distanza s (oltre i capi si prosegue dritto)
function metroSample(L, s) {
  const P = L.pts, C = L.cum, n = P.length;
  let i;
  if (s <= 0) i = 0; else if (s >= L.len) i = n - 2;
  else { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (C[m] <= s) lo = m; else hi = m; } i = lo; }
  const a = P[i], b = P[i + 1], d = C[i + 1] - C[i] || 1e-6, f = (s - C[i]) / d;
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * Math.max(0, Math.min(1, f)), hx: (b[0] - a[0]) / d, hy: (b[1] - a[1]) / d };
}
function metroDepotsOf() { return [...game.buildings.values()].filter(b => b.kind === 'metroDepot'); }
function buildMetroNet() {
  const all = [...game.buildings.values()], stations = all.filter(b => b.kind === 'metroStation');
  for (const s of stations) { s._ms = 0; s._mk = null; }
  const lines = new Map();
  for (const d of all) if (d.kind === 'metroDepot') for (const l of (d.lines || [])) {
    l.stops = l.stops.filter(id => { const s = game.buildings.get(id); return s && s.kind === 'metroStation'; });
    const key = d.id + ':' + l.id, st = l.stops.map(id => game.buildings.get(id)).filter(s => !s.build);
    const info = { key, depot: d.id, line: l, ok: false, why: null, st: st.map(s => s.id) };
    lines.set(key, info);
    if (st.length < 2) { info.why = 'stops'; continue; }
    if (d.build || !(d.workers > 0)) { info.why = 'workers'; continue; }
    if (!metroBFS(footprint(d.kind, d.ax, d.ay, d.rot), { x: st[0].ax, y: st[0].ay })) { info.why = 'depot'; continue; }
    const seq = [{ x: st[0].ax, y: st[0].ay }], stIdx = [0];
    for (let i = 1; i < st.length && !info.why; i++) {
      const p = metroBFS([seq[seq.length - 1]], { x: st[i].ax, y: st[i].ay });
      if (!p) { info.why = 'tunnel'; info.bad = st[i].id; break; }
      seq.push(...p.slice(1)); stIdx.push(seq.length - 1);
    }
    if (info.why) continue;
    Object.assign(info, metroPathPts(seq, stIdx), { ok: true });
  }
  // le linee con una stazione in comune fanno una rete sola (si cambia linea)
  const par = new Map(), find = k => { while (par.get(k) !== k) { par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
  for (const [k, L] of lines) if (L.ok) par.set(k, k);
  const byStation = new Map();
  for (const [k, L] of lines) if (L.ok) for (const id of L.st) { if (!byStation.has(id)) byStation.set(id, []); byStation.get(id).push(k); }
  for (const ks of byStation.values()) for (let i = 1; i < ks.length; i++) par.set(find(ks[i]), find(ks[0]));
  for (const [id, ks] of byStation) { const s = game.buildings.get(id); s._ms = 1; s._mk = new Set(ks.map(find)); }
  for (const L of lines.values()) if (L.ok) L.comp = find(L.key);
  // chi abita (o lavora) vicino a una stazione servita: le reti che raggiunge e la stazione più vicina
  const near = new Map(), nst = new Map(), walk = METRO.walk * lawFx('walk');
  const served = stations.filter(s => s._mk);
  if (served.length) for (const b of all) {
    if (BUILDINGS[b.kind].infra || b.kind === 'metroDepot') continue;
    let set = null, best = Infinity;
    for (const s of served) {
      if (Math.abs(s.ax - b.ax) > walk + 4 || Math.abs(s.ay - b.ay) > walk + 4) continue;
      const dd = distToBuilding(b, s.ax, s.ay);
      if (dd > walk) continue;
      if (!set) set = new Set();
      for (const k of s._mk) set.add(k);
      if (dd < best) { best = dd; nst.set(b.id, s.id); }
    }
    if (set) near.set(b.id, set);
  }
  game.metroNet = { map: game.map, ver: game.metroVer, timer: 5, lines, near, nst };
}
function metroNetNow() {
  const N = game.metroNet;
  if (!N || N.map !== game.map || N.ver !== game.metroVer) buildMetroNet();
  return game.metroNet;
}
// h e b sono collegati dalla metro (stessa rete) e non stanno vicino alla stessa stazione (lì si va a piedi)
function metroLinked(h, b) {
  const N = game.metroNet;
  if (!N || N.map !== game.map) return false;
  const a = N.near.get(h.id), c = a && N.near.get(b.id);
  if (!c || N.nst.get(h.id) === N.nst.get(b.id)) return false;
  for (const k of a) if (c.has(k)) return true;
  return false;
}
function metroNear(b) { const N = game.metroNet; return !!(N && N.map === game.map && N.near.has(b.id)); }
// un viaggio in metro (traffic.js): biglietto alla città, gente che va a piedi alla stazione e che esce all'arrivo
function metroRide(h, dest, people = 1) {
  const N = game.metroNet, s0 = game.buildings.get(N.nst.get(h.id)), s1 = game.buildings.get(N.nst.get(dest.id));
  const earn = METRO.ticket * people * lawFx('fare');
  if (earn) { game.money += earn; noteMoney('metro', earn); }
  if (s0) { s0.mriders = (s0.mriders || 0) + people; s0._mq = Math.min(30, (s0._mq || 0) + people); }
  if (s1) s1._ma = Math.min(12, (s1._ma || 0) + 1);
  // a volte si vede chi va a piedi dalla casa alla stazione
  if (s0 && Math.random() < 0.5 && typeof peds !== 'undefined' && peds.length < PEDS.max) {
    const doors = pedDoors(h);
    const walk = doors.length && planWalk({ b: h, doors }, b => b === s0 ? 1 : 0, 0);
    if (walk) { const p = newPed(pedPoints(walk)); p.bag = Math.random() < 0.5; peds.push(p); }
  }
}
// all'arrivo del treno escono dalla stazione quelli che ci dovevano arrivare (a piedi verso le attività vicine)
function metroAlight(s) {
  const n = Math.min(2, s._ma || 0);
  if (!n || typeof peds === 'undefined') return;
  s._ma -= n;
  const doors = pedDoors(s);
  if (!doors.length) return;
  for (let i = 0; i < n && peds.length < PEDS.max; i++) {
    const walk = planWalk({ b: s, doors }, typeof busWorkWeight === 'function' ? busWorkWeight : pedTarget, 1);
    if (!walk) return;
    const p = newPed(pedPoints(walk)); p.bag = Math.random() < 0.6; peds.push(p);
  }
}

// ---------- Treni ----------
function metroUpdate(dt) {
  if (MR.map !== game.map) { MR.map = game.map; MR.trains = []; MR.spawn = new Map(); MR.cost = 0; }
  if (!game.metros || !game.metros.size) { MR.trains.length = 0; return; }
  const N0 = game.metroNet;
  if (!N0 || N0.map !== game.map || N0.ver !== game.metroVer || ((N0.timer -= dt) <= 0 && heavyTurn())) buildMetroNet();
  const net = game.metroNet;
  MR.trains = MR.trains.filter(t => { const L = net.lines.get(t.key); return L && L.ok; });
  for (const [key, L] of net.lines) {
    if (!L.ok) continue;
    const mine = MR.trains.filter(t => t.key === key), want = Math.max(1, Math.min(METRO.maxTrains, L.line.trains || 1));
    if (mine.length > want) { const drop = new Set(mine.slice(want)); MR.trains = MR.trains.filter(t => !drop.has(t)); }
    else if (mine.length < want) {
      const T = (MR.spawn.get(key) ?? 0) - dt;
      if (T <= 0 && !mine.some(t => Math.abs(t.s - L.stopS[0]) < METRO.gapT)) {
        MR.trains.push({ id: ++MR.seq, key, sig: L.sig, s: L.stopS[0], v: 0, dir: 1, k: 0, state: 'stop', wait: 2, block: 0, color: L.line.color, depot: L.depot });
        MR.spawn.set(key, METRO.every);
      } else MR.spawn.set(key, T);
    }
  }
  for (const t of MR.trains) {
    const L = net.lines.get(t.key), n = L.stopS.length;
    t.color = L.line.color;
    if (t.sig !== L.sig) { t.sig = L.sig; t.k = Math.max(0, Math.min(n - 1, t.k)); t.s = Math.max(0, Math.min(L.len, t.s)); if (t.state === 'stop') t.s = L.stopS[t.k]; }
    if (t.state === 'stop') {
      if ((t.wait -= dt) > 0) continue;
      let nk = t.k + t.dir;
      if (nk < 0 || nk >= n) { t.dir = -t.dir; nk = t.k + t.dir; }
      t.k = nk; t.state = 'run'; t.v = 0; t.block = 0;
      continue;
    }
    const goal = L.stopS[t.k], dist = (goal - t.s) * t.dir;
    let vmax = Math.min(METRO.speed, Math.sqrt(2 * METRO.accel * Math.max(0, dist)) + 0.15);
    if (t.block < 8) for (const o of MR.trains) if (o !== t && o.key === t.key && o.dir === t.dir) {   // treno davanti sullo stesso binario
      const gap = (o.s - t.s) * t.dir;
      if (gap > 0.01 && gap < METRO.gapT) { vmax = 0; break; }
    }
    if (vmax === 0) { t.block += dt; t.v = 0; continue; }
    t.block = 0;
    t.v = vmax < t.v ? vmax : Math.min(vmax, t.v + METRO.accel * dt);
    const step = t.v * dt;
    if (step >= dist) {
      t.s = goal; t.v = 0; t.state = 'stop'; t.wait = METRO.stop;
      const s = game.buildings.get(L.st[t.k]);
      if (s) { s._mq = 0; metroAlight(s); }
    } else t.s += step * t.dir;
  }
  // manutenzione dei treni: ogni minuto METRO.upkeep a treno
  MR.cost += METRO.upkeep / 60 * MR.trains.length * dt;
  if (MR.cost >= 20) { const c = Math.round(MR.cost); MR.cost -= c; game.money -= c; noteMoney('metro', -c); }
}
function metroTrainsOf(d) { return MR.map === game.map ? MR.trains.filter(t => t.depot === d.id) : []; }

// ---------- Linee (come quelle dei bus, buslines.js) ----------
function metroLinesOf(d) { return d.lines || (d.lines = []); }
function metroLineOf(d, id) { return d && metroLinesOf(d).find(l => l.id === id); }
function newMetroLine(d) {
  const lines = metroLinesOf(d), num = lines.reduce((m, l) => Math.max(m, l.num || 0), 0) + 1;
  const l = { id: (d.lineSeq = (d.lineSeq || 0) + 1), num, color: METRO_COLORS[(num - 1) % METRO_COLORS.length], stops: [], trains: 1 };
  lines.push(l);
  return l;
}
function metroLinesChanged() { if (game.metroNet) game.metroNet.ver = -1; ML_ROUTE.key = null; requestDraw(); }
// deposito messo dal giocatore (input.js): Linea 1, finestra delle linee e strumento Stazione
function onMetroDepotPlaced(d) {
  if (!d || d.kind !== 'metroDepot') return;
  const l = metroLinesOf(d).length ? metroLinesOf(d)[0] : newMetroLine(d);
  setTimeout(() => {
    openMetroLines(d, l.id);
    if (typeof setTool === 'function') setTool('metroStation');
    toast(TR('Ora metti le stazioni della {l} accanto alle strade e collegale al deposito con la Galleria della metro: le gallerie passano sotto tutto (si vedono nel sottosuolo).', { l: busLineName(l) }));
  }, 50);
}
function metroLineClick(b) {
  if (!metroLinesOpen() || b.kind !== 'metroStation') return false;
  const d = game.buildings.get(ML.depot), l = metroLineOf(d, ML.line);
  if (!l) return false;
  const i = l.stops.indexOf(b.id);
  if (i >= 0) l.stops.splice(i, 1); else l.stops.push(b.id);
  metroLinesChanged(); renderMetroLines();
  return true;
}
function metroLinesOpen() { const w = document.getElementById('metro-win'); return !!w && !w.hidden && !!ML; }
function closeMetroLines() { const w = document.getElementById('metro-win'); if (w) w.hidden = true; ML = null; requestDraw(); }
function openMetroLines(d, lineId) {
  if (!d) return;
  closeBigWindows('metro');
  const lines = metroLinesOf(d);
  if (!lines.length) newMetroLine(d);
  ML = { depot: d.id, line: lineId ?? (metroLineOf(d, ML && ML.line) ? ML.line : lines[0].id) };
  let w = document.getElementById('metro-win');
  if (!w) {
    w = document.createElement('div'); w.id = 'metro-win';
    w.innerHTML = '<div class="bw-head"><b id="mw-title"></b><button id="mw-close" class="ov-close">✕</button></div><div id="mw-body"></div>';
    document.body.appendChild(w);
    w.querySelector('#mw-close').onclick = closeMetroLines;
    w.addEventListener('mousedown', e => e.stopPropagation());
  }
  w.hidden = false;
  const tb = document.getElementById('topbar');
  if (tb) w.style.top = Math.round(tb.getBoundingClientRect().bottom + 6) + 'px';
  renderMetroLines(); requestDraw();
}
function metroLineProblem(info) {
  if (!info || info.ok) return null;
  if (info.why === 'stops') return TR('Servono almeno 2 stazioni');
  if (info.why === 'workers') return TR('Il deposito non ha ancora macchinisti');
  if (info.why === 'depot') return TR('Il deposito non è collegato alla prima stazione con le gallerie');
  if (info.why === 'tunnel') { const s = game.buildings.get(info.bad); return TR('Manca la galleria fino a {s}', { s: s ? buildingName(s) : '?' }); }
  return null;
}
function renderMetroLines() {
  const w = document.getElementById('metro-win');
  if (!w || w.hidden || !ML) return;
  const d = game.buildings.get(ML.depot);
  if (!d || d.kind !== 'metroDepot') { closeMetroLines(); return; }
  const net = metroNetNow();
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  document.getElementById('mw-title').textContent = '🚇 ' + TR('Linee della metro') + ' · ' + buildingName(d);
  const body = document.getElementById('mw-body');
  body.innerHTML = '';
  if (d.build) body.appendChild(E('div', 'bw-warn', TR('Il deposito è ancora in costruzione.')));
  else if (!(d.workers > 0)) body.appendChild(E('div', 'bw-warn', TR('Il deposito non ha ancora macchinisti: i treni partono quando arrivano i lavoratori.')));
  const list = E('div', 'bw-lines');
  for (const l of metroLinesOf(d)) {
    const info = net.lines.get(d.id + ':' + l.id);
    const row = E('div', 'bw-line' + (l.id === ML.line ? ' on' : ''));
    const sw = E('span', 'bw-sw'); sw.style.background = l.color; row.appendChild(sw);
    const inf = E('div', 'bw-info');
    inf.appendChild(E('b', null, busLineName(l)));
    const nt = MR.trains.filter(t => t.key === d.id + ':' + l.id).length;
    inf.appendChild(E('div', 'small', TR('{s} stazioni · treni in giro {b}/{m}', { s: l.stops.length, b: nt, m: l.trains || 1 })));
    const pb = metroLineProblem(info);
    if (pb && l.stops.length) inf.appendChild(E('div', 'small bw-bad', pb));
    row.appendChild(inf);
    const ctl = E('div', 'bw-ctl');
    const minus = E('button', null, '−'), plus = E('button', null, '+'), del = E('button', 'bw-del', '🗑');
    minus.title = TR('Meno treni'); plus.title = TR('Più treni'); del.title = TR('Togli la linea');
    minus.onclick = e => { e.stopPropagation(); l.trains = Math.max(1, (l.trains || 1) - 1); renderMetroLines(); };
    plus.onclick = e => { e.stopPropagation(); l.trains = Math.min(METRO.maxTrains, (l.trains || 1) + 1); renderMetroLines(); };
    del.onclick = e => { e.stopPropagation(); d.lines = d.lines.filter(o => o !== l); if (!d.lines.length) newMetroLine(d); ML.line = d.lines[0].id; metroLinesChanged(); renderMetroLines(); };
    ctl.append(minus, E('span', 'bw-n', String(l.trains || 1)), plus, del);
    row.appendChild(ctl);
    row.onclick = () => { ML.line = l.id; ML_ROUTE.key = null; renderMetroLines(); requestDraw(); };
    list.appendChild(row);
  }
  const add = E('button', 'bw-btn', TR('+ Nuova linea'));
  add.onclick = () => { const l = newMetroLine(d); ML.line = l.id; metroLinesChanged(); renderMetroLines(); };
  list.appendChild(add);
  body.appendChild(list);
  const l = metroLineOf(d, ML.line);
  if (!l) return;
  const head = E('div', 'bw-lbl');
  const sw = E('span', 'bw-sw'); sw.style.background = l.color; head.append(sw, E('span', null, TR('Stazioni della {l}, in ordine', { l: busLineName(l) })));
  body.appendChild(head);
  const ol = E('ol', 'bw-stops');
  l.stops.forEach((id, i) => {
    const s = game.buildings.get(id);
    if (!s) return;
    const li = E('li');
    const num = E('span', 'bw-num', String(i + 1)); num.style.background = l.color; li.appendChild(num);
    li.appendChild(E('span', 'bw-sname', buildingName(s)));
    const info = net.lines.get(d.id + ':' + l.id);
    if (info && info.why === 'tunnel' && info.bad === id) li.appendChild(E('span', 'bw-bad', TR('non collegata')));
    const up = E('button', null, '↑'), dn = E('button', null, '↓'), x = E('button', null, '✕');
    up.title = TR('Prima'); dn.title = TR('Dopo'); x.title = TR('Togli dalla linea');
    up.disabled = i === 0; dn.disabled = i === l.stops.length - 1;
    up.onclick = () => { [l.stops[i - 1], l.stops[i]] = [l.stops[i], l.stops[i - 1]]; metroLinesChanged(); renderMetroLines(); };
    dn.onclick = () => { [l.stops[i + 1], l.stops[i]] = [l.stops[i], l.stops[i + 1]]; metroLinesChanged(); renderMetroLines(); };
    x.onclick = () => { l.stops.splice(i, 1); metroLinesChanged(); renderMetroLines(); };
    li.append(up, dn, x);
    ol.appendChild(li);
  });
  if (l.stops.length) body.appendChild(ol);
  body.appendChild(E('div', 'small bw-help', l.stops.length
    ? TR('Clic con la Mano su una stazione della mappa per aggiungerla o toglierla. Il treno va avanti e indietro tra la prima e l\'ultima stazione; le linee con una stazione in comune fanno una rete sola.')
    : TR('Nessuna stazione: clic con la Mano sulle stazioni della mappa per aggiungerle, oppure costruiscine di nuove.')));
  const st = E('button', 'bw-btn', TR('🚇 Costruisci stazioni'));
  st.onclick = () => { if (typeof setTool === 'function') setTool('metroStation'); };
  const tu = E('button', 'bw-btn', TR('⛏ Scava gallerie'));
  tu.onclick = () => { if (typeof setTool === 'function') setTool('metroTunnel'); };
  const done = E('button', 'bw-btn', TR('Fatto'));
  done.onclick = () => { closeMetroLines(); if (typeof setTool === 'function') setTool('hand'); };
  const row = E('div', 'bw-row'); row.append(st, tu, done);
  body.appendChild(row);
}
// pannello degli edifici (panel.js)
function metroSection(box, b) {
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  if (b.kind === 'metroStation') {
    const ls = [];
    for (const d of game.buildings.values()) if (d.kind === 'metroDepot' && d.lines) for (const l of d.lines) if (l.stops.includes(b.id)) ls.push(busLineName(l));
    box.appendChild(E('div', 'pnote', ls.length ? TR('Linee che ci passano: {l}', { l: ls.join(', ') }) : TR('Nessuna linea ci passa: aggiungila dalle linee del deposito.')));
    box.appendChild(liveText('div', 'pnote', () => b._ms ? TR('🚇 Servita: chi abita entro {n} tile prende la metro.', { n: METRO.walk }) : TR('Non servita: serve una linea con almeno 2 stazioni collegate al deposito dalle gallerie.')));
    box.appendChild(liveText('div', 'prow', () => TR('Passeggeri partiti da qui: {n}', { n: b.mriders || 0 })));
    return;
  }
  if (b.kind === 'metroDepot') {
    box.appendChild(liveText('div', 'prow', () => TR('Treni in giro: {n}', { n: metroTrainsOf(b).length })));
    const net = metroNetNow();
    for (const l of (b.lines || [])) {
      const pb = metroLineProblem(net.lines.get(b.id + ':' + l.id));
      box.appendChild(E('div', 'pnote', '● ' + busLineName(l) + ' — ' + TR('{s} stazioni · treni in giro {b}/{m}', { s: l.stops.length, b: MR.trains.filter(t => t.key === b.id + ':' + l.id).length, m: l.trains || 1 }) + (pb ? ' · ' + pb : '')));
    }
    box.appendChild(E('div', 'pnote', TR('Manutenzione: {m} al minuto per treno.', { m: money(METRO.upkeep) })));
    const btn = E('button', 'pupgrade', TR('🚇 Linee della metro'));
    btn.onclick = () => openMetroLines(b);
    box.appendChild(btn);
    return;
  }
  if (!BUILDINGS[b.kind].infra && metroNear(b)) box.appendChild(E('div', 'pnote', TR('🚇 Stazione della metro vicina: ci si va a lavorare anche da lontano, senza auto.')));
}

// ---------- Disegno: stazione (1x1) ----------
const MT_STONE = hflat('#d2cdc2', '#b3ada2', '#e4e0d8');
const MT_PGLASS = { l: 'rgba(180,220,238,0.32)', r: 'rgba(150,196,220,0.32)', t: 'rgba(210,236,248,0.5)', plain: true };
const MT_GLASS = { l: MT_RED, r: MT_RED_D, t: 'rgba(196,230,245,0.38)', plain: true };
// la M bianca sul cartello rosso (di notte si accende)
function mtMPaint(c2, P) {
  sbFill(c2, [P(0.16, 0.16), P(0.31, 0.16), P(0.31, 0.58), P(0.5, 0.36), P(0.69, 0.58), P(0.69, 0.16), P(0.84, 0.16), P(0.84, 0.86), P(0.7, 0.86), P(0.5, 0.6), P(0.3, 0.86), P(0.16, 0.86)], winKeyColor({}) || '#ffffff');
}
// cartello: pannello piatto con la M sulle due facce larghe (un cubo con la M su ogni faccia si leggeva "MM")
const mtSign = (B, z, h) => { const fs = B[2] - B[0] >= B[3] - B[1] ? ['+v', '-v'] : ['+u', '-u'];
  return { box: B, h, z, col: { l: MT_RED, r: MT_RED_D, t: '#e24848', plain: true }, doors: fs.map(f => ({ face: f, a: f[1] === 'v' ? B[0] + 0.006 : B[1] + 0.006, b: f[1] === 'v' ? B[2] - 0.006 : B[3] - 0.006, z0: 0.5, z1: h - 0.5, color: '#fff', paint: mtMPaint })) }; };   // quote delle porte relative al pezzo
function drawMetroStation(c, x, y, base, r) { withRotSize(1, () => drawMetroStation1(c, x, y, base, r)); }
function drawMetroStation1(c, x, y, base, r) {
  agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [0.03, 0.03, 0.97, 0.97], r, '#d9d3c5');
  if (DETAIL) {
    for (let k = 1; k < 6; k++) { groundLine(c, x, y, base, r, [[0.03, k * 0.16], [0.97, k * 0.16]], '#c3bdb0', 0.4); groundLine(c, x, y, base, r, [[k * 0.16, 0.03], [k * 0.16, 0.97]], '#c3bdb0', 0.4); }
    groundLine(c, x, y, base, r, [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]], '#aaa494', 0.6, true);
  }
  mtStairs(c, x, y, base, r);
  const rail = B => function (bx, top) {   // corrimano d'acciaio sopra il parapetto
    if (!DETAIL) return;
    const vU = B[2] - B[0] < B[3] - B[1], m = vU ? (B[0] + B[2]) / 2 : (B[1] + B[3]) / 2;
    const a = vU ? agP(m, B[1], 3.8) : agP(B[0], m, 3.8), b2 = vU ? agP(m, B[3], 3.8) : agP(B[2], m, 3.8);
    enLn(a, b2, '#6a7078', 0.8);
    const n = 4; for (let k = 0; k <= n; k++) { const f = k / n, uu = vU ? m : B[0] + (B[2] - B[0]) * f, vv = vU ? B[1] + (B[3] - B[1]) * f : m; enLn(agP(uu, vv, 1.2), agP(uu, vv, 3.8), '#6a7078', 0.45); }
  };
  const PL = [0.27, 0.19, 0.32, 0.86], PR = [0.68, 0.19, 0.73, 0.86], PB = [0.32, 0.19, 0.68, 0.24];
  drawParts2(c, x, y, base, r, [
    // parapetti di pietra intorno alla scala (davanti si entra), con il corrimano
    ...[PL, PR, PB].map(B => ({ group: [{ box: B, h: 1.2, col: MT_STONE }, { box: B, h: 2.6, z: 1.2, col: MT_PGLASS, after: rail(B) }] })),
    // pali e pensilina di vetro col bordo rosso
    ...[[0.215, 0.145], [0.755, 0.145], [0.215, 0.555], [0.755, 0.555]].map(([u, v]) => ({ box: [u, v, u + 0.03, v + 0.03], h: 12, col: TR_STEEL })),
    { box: [0.19, 0.12, 0.81, 0.6], h: 1.3, z: 12, col: MT_GLASS, after() {
      if (!DETAIL) return;
      for (let k = 1; k < 4; k++) enLn(agP(0.19, 0.12 + k * 0.12, 13.3), agP(0.81, 0.12 + k * 0.12, 13.3), '#ffffff', 0.4, 0.7);
      enLn(agP(0.5, 0.12, 13.3), agP(0.5, 0.6, 13.3), '#ffffff', 0.4, 0.7);
    } },
    // totem con la M
    { box: [0.077, 0.802, 0.103, 0.828], h: 14, col: TR_STEEL },
    mtSign([0.03, 0.8, 0.15, 0.83], 14, 7),
    // biglietteria automatica
    { box: [0.84, 0.3, 0.91, 0.4], h: 6.5, col: { l: '#3a4a5c', r: '#2c3a4a', t: '#5a6a7c', plain: true }, doors: [
      ...['+u', '-u'].map(f => ({ face: f, a: 0.32, b: 0.38, z0: 3.4, z1: 5.6, color: '#7fd0ff', paint(c2, P, q) { sbFill(c2, q, '#1d2b3a'); sbFill(c2, [P(0.12, 0.2), P(0.88, 0.2), P(0.88, 0.85), P(0.12, 0.85)], winKeyColor({}) || '#7fd0ff'); } })),
      ...['+v', '-v'].map(f => ({ face: f, a: 0.85, b: 0.9, z0: 1, z1: 2.4, color: MT_RED })) ] },
    // pannello con la mappa delle linee
    { box: [0.84, 0.5, 0.94, 0.53], h: 8.5, col: { l: '#4a4f57', r: '#3a3f47', t: '#5a5f67', plain: true }, doors: ['+v', '-v'].map(f => ({ face: f, a: 0.845, b: 0.935, z0: 3, z1: 8, color: '#fff', paint(c2, P, q) {
      sbFill(c2, q, '#f4f2ec');
      enLn(P(0.1, 0.3), P(0.5, 0.5), '#e0453a', 0.6); enLn(P(0.5, 0.5), P(0.9, 0.55), '#e0453a', 0.6);
      enLn(P(0.2, 0.85), P(0.5, 0.5), '#2f78d8', 0.6); enLn(P(0.5, 0.5), P(0.75, 0.15), '#2f78d8', 0.6);
      c2.fillStyle = '#ffffff'; const m = P(0.5, 0.5); c2.beginPath(); c2.arc(m[0], m[1], 0.7, 0, Math.PI * 2); c2.fill();
    } })) },
    // ascensore di vetro
    { group: [
      { box: [0.825, 0.07, 0.945, 0.19], h: 10, col: TR_GLASS, after() { if (!DETAIL) return; for (const [u, v] of [[0.825, 0.19], [0.945, 0.19], [0.945, 0.07]]) enLn(agP(u, v, 0), agP(u, v, 10), '#5a6068', 0.6); } },
      { box: [0.815, 0.06, 0.955, 0.2], h: 1.4, z: 10, col: TR_STEEL },
    ] },
    bench(0.11, 0.42, false),
    parkBin(0.91, 0.72),
    pbBikes(0.78, 0.97, 0.94),
    sbPlanter(0.04, 0.05, 0.14, '#e05aa8'),
  ]);
}
// la scala che scende: buca vera (ritagliata) con le pareti piastrellate, i gradini e in fondo l'atrio illuminato
function mtStairs(c, x, y, base, r) {
  const O = [0.32, 0.22, 0.68, 0.86], D = 6, n = 6, VL = 0.27, sv = (0.86 - VL) / n;   // poco profonda: con gradini più ripidi della vista non si vedevano
  const P = (u, v, z) => agP(u, v, z);
  c.save();
  c.beginPath(); [[O[0], O[1]], [O[2], O[1]], [O[2], O[3]], [O[0], O[3]]].forEach(([u, v], i) => { const p = P(u, v, 0); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath(); c.clip();
  sbFill(c, [P(O[0], O[1], 0), P(O[2], O[1], 0), P(O[2], O[3], 0), P(O[0], O[3], 0)], '#2b2a2e');
  // pareti (si vede l'interno solo di quelle lontane)
  const walls = [[[O[0], O[1]], [O[0], O[3]], 1, 0], [[O[2], O[3]], [O[2], O[1]], -1, 0], [[O[2], O[1]], [O[0], O[1]], 0, 1], [[O[0], O[3]], [O[2], O[3]], 0, -1]];
  for (const [a, b, nu, nv] of walls) {
    const nn = rotVec(nu, nv, r), seen = (nn[0] === 0 && nn[1] === 1) || (nn[0] === 1 && nn[1] === 0);
    if (!seen) continue;
    const col = nn[1] === 1 ? '#e8e5de' : '#cfcbc2';
    sbFill(c, [P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], b[1], -D), P(a[0], a[1], -D)], col);
    if (DETAIL) {   // fascia rossa e righe delle piastrelle
      sbFill(c, [P(a[0], a[1], -1.5), P(b[0], b[1], -1.5), P(b[0], b[1], -0.7), P(a[0], a[1], -0.7)], MT_RED);
      for (let z = -D + 1.5; z < -1.5; z += 1.5) aline(c, P(a[0], a[1], z), P(b[0], b[1], z), '#000000', 0.1);
    }
    if (nv === 1) {   // in fondo: la porta dell'atrio, illuminata
      const q = [P(0.4, O[1], -D), P(0.6, O[1], -D), P(0.6, O[1], -2), P(0.4, O[1], -2)];
      sbFill(c, q, '#f3dc9a');
      winGlow(c, q, true);
      if (DETAIL) aline(c, P(0.5, O[1], -D), P(0.5, O[1], -2), '#8a7a50', 0.6);
    }
  }
  // pianerottolo in fondo e gradini (dal più lontano al più vicino)
  sbFill(c, [P(O[0], O[1], -D), P(O[2], O[1], -D), P(O[2], VL, -D), P(O[0], VL, -D)], '#8f8b84');
  const steps = [];
  for (let k = 0; k < n; k++) { const vf = 0.86 - k * sv, vb = vf - sv; steps.push({ bx: [O[0], vb, O[2], vf], top: -(k + 1) * D / (n + 1) }); }
  for (const s of steps) { const rb = rotBox(s.bx, r); s.rb = rb; s.depth = rb[0] + rb[1] + rb[2] + rb[3]; }
  steps.sort((a, b) => a.depth - b.depth);
  const SC = [{ l: '#8f8a80', r: '#7e796f', t: '#bfb9ad', plain: true }, { l: '#857f75', r: '#746f66', t: '#aca69a', plain: true }];
  for (const s of steps) box(c, x, y, base - D / STEP, s.rb[0], s.rb[1], s.rb[2], s.rb[3], D + s.top, SC[Math.round(-s.top * (n + 1) / D) & 1]);
  if (DETAIL) for (const s of steps) aline(c, P(O[0], s.bx[3], s.top), P(O[2], s.bx[3], s.top), '#f2c230', 0.6, 0.6);   // bordo giallo dei gradini
  c.restore();
  if (DETAIL) aline(c, P(O[0], O[3], 0), P(O[2], O[3], 0), '#f2c230', 1, 0.9);   // linea gialla all'inizio della scala
}

// ---------- Disegno: stazione 2x1 (0.56.0, 23/12, l'utente: "l'entrata della metro è 1x1, falla 1x2") ----------
// una scala lunga che scende lungo u verso l'atrio illuminato in fondo (lato -u); si entra dal capo +u (piazzetta libera
// verso la strada), davanti (+v) c'è la strada. Pensilina di vetro sopra la parte profonda, ascensore in fondo,
// biglietterie e mappa vicino all'entrata, totem con la M nell'angolo verso la strada.
// Le stazioni 1x1 dei salvataggi di prima (`small`) restano col disegno di prima.
function drawMetroStation2(c, ax, ay, base, r) { withRotRect(2, 1, () => drawMetroStation21(c, ax, ay, base, r)); }
function drawMetroStation21(c, x, y, base, r) {
  agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [0.03, 0.03, 1.97, 0.97], r, '#d9d3c5');
  if (DETAIL) {
    for (let k = 1; k < 12; k++) groundLine(c, x, y, base, r, [[k * 0.163, 0.03], [k * 0.163, 0.97]], '#c3bdb0', 0.4);
    for (let k = 1; k < 6; k++) groundLine(c, x, y, base, r, [[0.03, k * 0.16], [1.97, k * 0.16]], '#c3bdb0', 0.4);
    groundLine(c, x, y, base, r, [[0.03, 0.03], [1.97, 0.03], [1.97, 0.97], [0.03, 0.97]], '#aaa494', 0.6, true);
    // percorso tattile giallo dalla strada alla scala
    groundRect(c, x, y, base, [1.74, 0.5, 1.8, 0.97], r, '#e8c548');
    groundRect(c, x, y, base, [1.6, 0.47, 1.8, 0.53], r, '#e8c548');
  }
  mtStairsU(c, x, y, base, r);
  const rail = B => function () {   // corrimano d'acciaio sopra il parapetto
    if (!DETAIL) return;
    const vU = B[2] - B[0] < B[3] - B[1], m = vU ? (B[0] + B[2]) / 2 : (B[1] + B[3]) / 2;
    const a = vU ? agP(m, B[1], 3.8) : agP(B[0], m, 3.8), b2 = vU ? agP(m, B[3], 3.8) : agP(B[2], m, 3.8);
    enLn(a, b2, '#6a7078', 0.8);
    const n = Math.max(3, Math.round(Math.max(B[2] - B[0], B[3] - B[1]) / 0.12));
    for (let k = 0; k <= n; k++) { const f = k / n, uu = vU ? m : B[0] + (B[2] - B[0]) * f, vv = vU ? B[1] + (B[3] - B[1]) * f : m; enLn(agP(uu, vv, 1.2), agP(uu, vv, 3.8), '#6a7078', 0.45); }
  };
  // si toccano solo sui bordi e i lati lunghi sono divisi dove finisce la pensilina (u 1): un parapetto intero sotto e
  // fuori dalla pensilina chiudeva un giro con i pezzi lì vicino (pensilina dopo il parapetto, prima della panchina...)
  const PARA = [[0.42, 0.16, 1.0, 0.22], [1.0, 0.16, 1.58, 0.22], [0.42, 0.78, 1.0, 0.84], [1.0, 0.78, 1.58, 0.84], [0.36, 0.16, 0.42, 0.84]];
  const scr = (c2, P, q) => { sbFill(c2, q, '#1d2b3a'); sbFill(c2, [P(0.12, 0.2), P(0.88, 0.2), P(0.88, 0.85), P(0.12, 0.85)], winKeyColor({}) || '#7fd0ff'); };
  const machine = u => ({ box: [u, 0.07, u + 0.08, 0.15], h: 6.5, col: { l: '#3a4a5c', r: '#2c3a4a', t: '#5a6a7c', plain: true }, doors: [
    ...['+v', '-v'].map(f => ({ face: f, a: u + 0.01, b: u + 0.07, z0: 3.4, z1: 5.6, color: '#7fd0ff', paint: scr })),
    ...['+u', '-u'].map(f => ({ face: f, a: 0.08, b: 0.14, z0: 1, z1: 2.4, color: MT_RED })) ] });
  drawParts2(c, x, y, base, r, [
    // parapetti di pietra e vetro intorno alla scala (si entra dal capo +u), con il corrimano
    ...PARA.map(B => ({ group: [{ box: B, h: 1.2, col: MT_STONE }, { box: B, h: 2.6, z: 1.2, col: MT_PGLASS, after: rail(B) }] })),
    // pali e pensilina di vetro col bordo rosso sopra la parte profonda
    ...[[0.3, 0.1], [0.94, 0.1], [0.3, 0.87], [0.94, 0.87], [0.62, 0.1], [0.62, 0.87]].map(([u, v]) => ({ box: [u, v, u + 0.03, v + 0.03], h: 12, col: TR_STEEL })),
    { box: [0.27, 0.07, 1.0, 0.93], h: 1.3, z: 12, col: MT_GLASS, after() {
      if (!DETAIL) return;
      for (let k = 1; k < 6; k++) enLn(agP(0.27, 0.07 + k * 0.143, 13.3), agP(1.0, 0.07 + k * 0.143, 13.3), '#ffffff', 0.4, 0.7);
      for (const u of [0.513, 0.757]) enLn(agP(u, 0.07, 13.3), agP(u, 0.93, 13.3), '#ffffff', 0.4, 0.7);
    } },
    // totem con la M nell'angolo verso la strada
    { box: [1.865, 0.84, 1.895, 0.87], h: 15, col: TR_STEEL },
    mtSign([1.8, 0.835, 1.96, 0.875], 15, 8),
    // biglietterie automatiche e mappa delle linee vicino all'entrata
    machine(1.62), machine(1.74),
    { box: [1.86, 0.06, 1.96, 0.09], h: 8.5, col: { l: '#4a4f57', r: '#3a3f47', t: '#5a5f67', plain: true }, doors: ['+v', '-v'].map(f => ({ face: f, a: 1.865, b: 1.955, z0: 3, z1: 8, color: '#fff', paint(c2, P, q) {
      sbFill(c2, q, '#f4f2ec');
      enLn(P(0.1, 0.3), P(0.5, 0.5), '#e0453a', 0.6); enLn(P(0.5, 0.5), P(0.9, 0.55), '#e0453a', 0.6);
      enLn(P(0.2, 0.85), P(0.5, 0.5), '#2f78d8', 0.6); enLn(P(0.5, 0.5), P(0.75, 0.15), '#2f78d8', 0.6);
      c2.fillStyle = '#ffffff'; const m = P(0.5, 0.5); c2.beginPath(); c2.arc(m[0], m[1], 0.7, 0, Math.PI * 2); c2.fill();
    } })) },
    // ascensore di vetro in fondo (scende all'atrio)
    { group: [
      { box: [0.07, 0.38, 0.25, 0.62], h: 11, col: TR_GLASS, after() { if (!DETAIL) return; for (const [u, v] of [[0.07, 0.62], [0.25, 0.62], [0.25, 0.38]]) enLn(agP(u, v, 0), agP(u, v, 11), '#5a6068', 0.6); } },
      { box: [0.06, 0.37, 0.26, 0.63], h: 1.4, z: 11, col: TR_STEEL },
    ] },
    bench(0.48, 0.09, true),   // sotto la pensilina: fuori, dietro al parapetto, chiudeva un giro con la pensilina
    parkBin(1.6, 0.9),
    pbBikes(1.04, 1.46, 0.92),
    sbPlanter(0.05, 0.86, 0.14, '#e05aa8'),
    sbPlanter(0.05, 0.08, 0.14, '#f2c230'),
  ]);
}
// la scala lunga della stazione 2x1: buca lungo u (in alto al capo +u, l'atrio in fondo al capo -u)
function mtStairsU(c, x, y, base, r) {
  const O = [0.42, 0.22, 1.58, 0.78], D = 6, n = 8, UL = 0.7, su = (O[2] - UL) / n;
  const P = (u, v, z) => agP(u, v, z);
  c.save();
  c.beginPath(); [[O[0], O[1]], [O[2], O[1]], [O[2], O[3]], [O[0], O[3]]].forEach(([u, v], i) => { const p = P(u, v, 0); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath(); c.clip();
  sbFill(c, [P(O[0], O[1], 0), P(O[2], O[1], 0), P(O[2], O[3], 0), P(O[0], O[3], 0)], '#2b2a2e');
  // pareti: si vede l'interno solo di quelle lontane (normale verso chi guarda)
  const walls = [[[O[0], O[1]], [O[0], O[3]], 1, 0], [[O[2], O[3]], [O[2], O[1]], -1, 0], [[O[2], O[1]], [O[0], O[1]], 0, 1], [[O[0], O[3]], [O[2], O[3]], 0, -1]];
  for (const [a, b, nu, nv] of walls) {
    const nn = rotVec(nu, nv, r), seen = (nn[0] === 0 && nn[1] === 1) || (nn[0] === 1 && nn[1] === 0);
    if (!seen) continue;
    const col = nn[1] === 1 ? '#e8e5de' : '#cfcbc2';
    sbFill(c, [P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], b[1], -D), P(a[0], a[1], -D)], col);
    if (DETAIL) {   // fascia rossa e righe delle piastrelle
      sbFill(c, [P(a[0], a[1], -1.5), P(b[0], b[1], -1.5), P(b[0], b[1], -0.7), P(a[0], a[1], -0.7)], MT_RED);
      for (let z = -D + 1.5; z < -1.5; z += 1.5) aline(c, P(a[0], a[1], z), P(b[0], b[1], z), '#000000', 0.1);
    }
    if (nu === 1) {   // in fondo: le porte dell'atrio, illuminate
      const q = [P(O[0], 0.36, -D), P(O[0], 0.64, -D), P(O[0], 0.64, -1.9), P(O[0], 0.36, -1.9)];
      sbFill(c, q, '#f3dc9a');
      winGlow(c, q, true);
      if (DETAIL) { aline(c, P(O[0], 0.5, -D), P(O[0], 0.5, -1.9), '#8a7a50', 0.6); aline(c, P(O[0], 0.36, -1.9), P(O[0], 0.64, -1.9), '#8a7a50', 0.6); }
    }
  }
  // pianerottolo in fondo e gradini (dal più lontano al più vicino)
  sbFill(c, [P(O[0], O[1], -D), P(UL, O[1], -D), P(UL, O[3], -D), P(O[0], O[3], -D)], '#8f8b84');
  const steps = [];
  for (let k = 0; k < n; k++) { const uf = O[2] - k * su, ub = uf - su; steps.push({ bx: [ub, O[1], uf, O[3]], top: -(k + 1) * D / (n + 1) }); }
  for (const s of steps) { const rb = rotBox(s.bx, r); s.rb = rb; s.depth = rb[0] + rb[1] + rb[2] + rb[3]; }
  steps.sort((a, b) => a.depth - b.depth);
  const SC = [{ l: '#8f8a80', r: '#7e796f', t: '#bfb9ad', plain: true }, { l: '#857f75', r: '#746f66', t: '#aca69a', plain: true }];
  for (const s of steps) box(c, x, y, base - D / STEP, s.rb[0], s.rb[1], s.rb[2], s.rb[3], D + s.top, SC[Math.round(-s.top * (n + 1) / D) & 1]);
  if (DETAIL) for (const s of steps) aline(c, P(s.bx[0], O[1], s.top), P(s.bx[0], O[3], s.top), '#f2c230', 0.6, 0.6);   // bordo giallo dei gradini
  c.restore();
  if (DETAIL) aline(c, P(O[2], O[1], 0), P(O[2], O[3], 0), '#f2c230', 1, 0.9);   // linea gialla all'inizio della scala
}
// gira la stazione 2x1 verso la strada: solo r o r + 2 (la stessa impronta), la parte davanti dove c'è la strada
function metroStationRot(x, y, r) {
  const front = rr => withRotRect(2, 1, () => [[0.5, 1.5], [1.5, 1.5]].some(([u, v]) => {
    const f = rotUV(u, v, rr), nx = x + Math.floor(f[0]), ny = y + Math.floor(f[1]);
    return inMap(nx, ny) && game.map[ny][nx].path && netOf(game.map[ny][nx].path) === 'road';
  }));
  r = (r || 0) & 3;
  return front(r) || !front((r + 2) & 3) ? r : (r + 2) & 3;
}

// ---------- Disegno: deposito (2x2) ----------
// dietro: la bocca della galleria (a sinistra), il piazzale con i binari e un treno fermo, l'officina (a destra);
// davanti verso la strada: la palazzina degli uffici con la M, il parcheggio e il totem
function mtCarBox(u0, u1, v0, v1, color) {
  return { box: [u0, v0, u1, v1], h: 6.5, z: 0.9, col: hflat('#eef0f2', '#cfd3d8', '#dfe3e7'), after(bx, top) {
    if (!DETAIL) return;
    const B = [u0, v0, u1, v1];
    for (const f of ['+v', '-v']) if (sbSeen(f)) {
      trRect(f, B, u0 + 0.01, u1 - 0.01, 2.2, 3.1, color);
      for (let k = 0; k < 4; k++) { const a = u0 + 0.025 + k * (u1 - u0 - 0.05) / 4; trRect(f, B, a + 0.008, a + (u1 - u0 - 0.05) / 4 - 0.008, 3.8, 6.1, '#2c3a4c'); }
    }
    for (const f of ['+u', '-u']) if (sbSeen(f)) { trRect(f, B, v0 + 0.02, v1 - 0.02, 3.8, 6.2, '#2c3a4c'); trRect(f, B, v0 + 0.01, v1 - 0.01, 2.2, 3.1, color); }
    sbFill(R_C, [agP(u0 + 0.01, (v0 + v1) / 2 - 0.012, top), agP(u1 - 0.01, (v0 + v1) / 2 - 0.012, top), agP(u1 - 0.01, (v0 + v1) / 2 + 0.012, top), agP(u0 + 0.01, (v0 + v1) / 2 + 0.012, top)], '#9aa0a6');
  } };
}
function mtTrackGround(c, x, y, base, r, v, u0, u1) {
  groundRect(c, x, y, base, [u0, v - 0.11, u1, v + 0.11], r, '#8d8579');
  if (!DETAIL) return;
  for (let u = u0 + 0.03; u < u1; u += 0.07) groundLine(c, x, y, base, r, [[u, v - 0.08], [u, v + 0.08]], '#6b5a45', 0.9);
  for (const o of [-0.045, 0.045]) groundLine(c, x, y, base, r, [[u0, v + o], [u1, v + o]], '#c9ced3', 0.7);
}
function drawMetroDepot(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#bdb9b0');
  groundRect(c, ax, ay, base, [0.06, 1.18, 1.94, 1.94], r, '#c9c5bc');
  for (const v of [0.38, 0.8]) mtTrackGround(c, ax, ay, base, r, v, 0.5, 1.42);
  if (DETAIL) {
    for (const u of [1.2, 1.42, 1.64]) groundLine(c, ax, ay, base, r, [[u, 1.25], [u, 1.62]], '#ffffff', 0.7);   // posti auto
    groundLine(c, ax, ay, base, r, [[0.98, 1.95], [0.98, 1.18]], '#9a958c', 0.5);
  }
  const portal = [0.06, 0.1, 0.5, 1.08], hall = [1.42, 0.1, 1.94, 1.08], off = [0.08, 1.24, 0.92, 1.86];
  drawParts2(c, ax, ay, base, r, [
    // bocca della galleria: cemento con l'erba sopra, i binari entrano nei due archi
    { box: portal, h: 9, col: { l: '#b8b4aa', r: '#9e9a90', t: seasonGreen('#6fae4e'), plain: true }, after(bx, top) {
      if (!DETAIL) return;
      if (sbSeen('+u')) for (const v of [0.38, 0.8]) {
        const pts = []; for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; pts.push(agP(0.5, v - Math.cos(a) * 0.15, Math.sin(a) * 6.4)); }
        sbFill(R_C, pts, '#15161a');
        for (let k = 0; k < 8; k++) aline(R_C, pts[k], pts[k + 1], '#d9d5cc', 1, 0.9);
      }
      sbFill(R_C, [agP(portal[0], portal[1], top), agP(portal[2], portal[1], top), agP(portal[2], portal[1] + 0.05, top), agP(portal[0], portal[1] + 0.05, top)], '#d0ccc3');
      for (const [u, v] of [[0.16, 0.3], [0.3, 0.62], [0.2, 0.9]]) { const p = agP(u, v, top); R_C.fillStyle = seasonGreen('#4f8f3a'); R_C.beginPath(); R_C.arc(p[0], p[1] - 1.4, 2, 0, Math.PI * 2); R_C.fill(); }
    } },
    // treno della metro fermo sul binario
    mtCarBox(0.53, 0.8, 0.31, 0.45, MT_RED), mtCarBox(0.82, 1.09, 0.31, 0.45, MT_RED), mtCarBox(1.11, 1.38, 0.31, 0.45, MT_RED),
    // officina: due portoni verso i binari, fascia rossa, lucernari
    { box: hall, h: 15, col: hflat('#d6d2c8', '#b8b4aa', '#c7c3ba'), doors: [
      ...[0.38, 0.8].map(v => ({ face: '-u', a: v - 0.13, b: v + 0.13, z1: 10, color: '#4a4f57', paint(c2, P, q) { sbFill(c2, q, '#2f3338'); for (let k = 1; k < 6; k++) aline(c2, P(0, k / 6), P(1, k / 6), '#5a5f66', 0.6); } })),
      ...[0.3, 0.6, 0.9].map(v => ({ face: '+u', a: v - 0.06, b: v + 0.06, z0: 8, z1: 11.5, color: '#9fd3e8' })),
      ...[1.56, 1.8].map(u => ({ face: '+v', a: u - 0.07, b: u + 0.07, z0: 8, z1: 11.5, color: '#9fd3e8' })),
      ...[1.56, 1.8].map(u => ({ face: '-v', a: u - 0.07, b: u + 0.07, z0: 8, z1: 11.5, color: '#9fd3e8' })),
    ], after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, hall); trRect(f, hall, a, b, 12.6, 13.8, MT_RED); }
      agFlatRoof(hall, top, '#8d939a');
      for (const v of [0.3, 0.6, 0.9]) agSkylight(1.5, v - 0.08, 1.86, v + 0.08, top);
    } },
    // muretto tra il piazzale e il davanti
    { box: [0.06, 1.12, 0.92, 1.16], h: 2.6, col: MT_STONE },
    { box: [1.08, 1.12, 1.94, 1.16], h: 2.6, col: MT_STONE },
    // uffici: due piani, finestre, fascia rossa e la M sul tetto
    { box: off, h: 16, col: hflat('#ebe5d8', '#cfc9bc', '#dcd6ca'), doors: [
      ...HW('+v', [0.14, 0.32, 0.62, 0.78], 2.6, 6.6, 0.11), ...HW('+v', [0.14, 0.32, 0.5, 0.66, 0.78], 9.4, 13.4, 0.11),
      ...HW('-v', [0.14, 0.32, 0.5, 0.66, 0.78], 2.6, 6.6, 0.11), ...HW('-v', [0.14, 0.32, 0.5, 0.66, 0.78], 9.4, 13.4, 0.11),
      ...HW('+u', [1.32, 1.5, 1.68], 2.6, 6.6, 0.1), ...HW('+u', [1.32, 1.5, 1.68], 9.4, 13.4, 0.1),
      ...HW('-u', [1.32, 1.5, 1.68], 2.6, 6.6, 0.1), ...HW('-u', [1.32, 1.5, 1.68], 9.4, 13.4, 0.1),
      hDoor('+v', 0.46, 0.58, 7, '#6a7078'),
    ], after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, off); trRect(f, off, a, b, 14.2, 15.4, MT_RED); trRect(f, off, a, b, 7.6, 8.2, '#c9c2b4'); }
      agFlatRoof(off, top, '#9aa1a9');
    } },
    mtSign([0.4, 1.79, 0.62, 1.83], 16, 7),
    { box: [0.4, 1.86, 0.64, 1.92], h: 0.8, z: 7.2, col: TR_STEEL },   // pensilina sopra la porta
    // parcheggio dei macchinisti
    agVehicle('car', 1.31, 1.44, true), agVehicle('car', 1.53, 1.44, true),
    agLamp(1.12, 1.9, 14), agLamp(1.9, 1.24, 14),
    // totem nell'angolo verso la strada
    { box: [1.862, 1.842, 1.888, 1.868], h: 15, col: TR_STEEL },
    mtSign([1.81, 1.84, 1.94, 1.87], 15, 7.5),
  ]);
}

// ---------- Disegno: sottosuolo (gallerie, stazioni, treni) ----------
function metroViewOn() { return !!(game.metros && (game.metros.size || METRO_TOOLS.includes(game.tool))) && (!!game.underground || METRO_TOOLS.includes(game.tool) || metroLinesOpen()); }
const MDRAW = { key: null, pieces: [], plats: [], depots: [] };
function metroDrawPrep() {
  const key = game.metroVer + '|' + (game.terrVer || 0) + '|' + game.size;
  if (MDRAW.key === key && MDRAW.map === game.map) return MDRAW;
  const N = game.size, Z = (x, y) => game.map[y][x].elev, pieces = [], plats = [], depots = new Set();
  for (const k of game.metros) {
    const x = k % N, y = (k - x) / N, t = game.map[y][x], b = t.building;
    if (b && b.kind === 'metroDepot') { depots.add(b); continue; }
    const z = Z(x, y), c0 = [x + 0.5, y + 0.5, z], arms = [];
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (metroAt(nx, ny)) arms.push(d);
    }
    const edge = d => { const D = DIRS[d]; return [x + 0.5 + D.dx * 0.5, y + 0.5 + D.dy * 0.5, (z + Z(x + D.dx, y + D.dy)) / 2]; };
    const turn = arms.length === 2 && (DIRS[arms[0]].dx !== 0) !== (DIRS[arms[1]].dx !== 0);
    if (!arms.length) pieces.push([c0, [x + 0.51, y + 0.5, z]]);
    else if (turn) {
      const e0 = edge(arms[0]), e1 = edge(arms[1]), pts = [];
      for (let i = 0; i <= 6; i++) { const f = i / 6, A = (1 - f) * (1 - f), B = 2 * f * (1 - f), C = f * f; pts.push([A * e0[0] + B * c0[0] + C * e1[0], A * e0[1] + B * c0[1] + C * e1[1], A * e0[2] + B * z + C * e1[2]]); }
      pieces.push(pts);
    } else if (arms.length === 2 && DIRS[arms[0]].dx === -DIRS[arms[1]].dx && DIRS[arms[0]].dy === -DIRS[arms[1]].dy) pieces.push([edge(arms[0]), c0, edge(arms[1])]);
    else for (const d of arms) pieces.push([c0, edge(d)]);
    if (b && b.kind === 'metroStation') {   // banchine ai lati dei binari, lungo l'asse della galleria
      plats.push({ x, y, z, ax: !(arms.length && arms.every(d => DIRS[d].dx === 0)), b });
    }
  }
  Object.assign(MDRAW, { key, map: game.map, pieces, plats, depots: [...depots] });
  return MDRAW;
}
// linea spostata di lato (nel piano dei tile)
function mtOffset(pts, o) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    out.push([pts[i][0] - ty * o, pts[i][1] + tx * o, pts[i][2]]);
  }
  return out;
}
function drawMetroOverlay(c) {
  if (!game.metros) return;
  const M = metroDrawPrep(), W = (p) => iso(0, 0, p[0], p[1], p[2]);
  if (!game.underground) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = 'rgba(16,20,28,0.42)'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); }
  const tm = c.getTransform(), CW = c.canvas.width, CH = c.canvas.height;
  const onScreen = p => { const q = W(p), sx = tm.a * q[0] + tm.c * q[1] + tm.e, sy = tm.b * q[0] + tm.d * q[1] + tm.f; return sx > -120 && sy > -120 && sx < CW + 120 && sy < CH + 120; };
  const pieces = M.pieces.filter(p => onScreen(p[0]));
  const path = (list, f) => { c.beginPath(); for (const pts of list) { const P = (f ? f(pts) : pts).map(W); c.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) c.lineTo(P[i][0], P[i][1]); } };
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  // deposito: la rimessa sotto terra
  for (const d of M.depots) {
    const fp = footprint(d.kind, d.ax, d.ay, d.rot), x0 = Math.min(...fp.map(p => p.x)), y0 = Math.min(...fp.map(p => p.y)), z = game.map[d.ay][d.ax].elev;
    const q = [[x0 + 0.08, y0 + 0.08], [x0 + 1.92, y0 + 0.08], [x0 + 1.92, y0 + 1.92], [x0 + 0.08, y0 + 1.92]].map(([u, v]) => iso(0, 0, u, v, z));
    c.fillStyle = 'rgba(8,8,12,0.9)'; c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    c.fillStyle = '#6f6a62'; c.strokeStyle = '#2a2826'; c.lineWidth = 2;
    const q2 = [[x0 + 0.18, y0 + 0.18], [x0 + 1.82, y0 + 0.18], [x0 + 1.82, y0 + 1.82], [x0 + 0.18, y0 + 1.82]].map(([u, v]) => iso(0, 0, u, v, z));
    c.beginPath(); q2.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); c.stroke();
    if (DETAIL) for (let k = 0; k < 4; k++) { c.strokeStyle = '#3a3835'; c.lineWidth = 1.2; const a = iso(0, 0, x0 + 0.3 + k * 0.45, y0 + 0.3, z), b = iso(0, 0, x0 + 0.3 + k * 0.45, y0 + 1.7, z); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
  }
  path(pieces); c.strokeStyle = '#17181c'; c.lineWidth = 11.5; c.stroke();
  path(pieces); c.strokeStyle = '#625e58'; c.lineWidth = 9.5; c.stroke();
  // banchine delle stazioni
  for (const P of M.plats) {
    if (!onScreen([P.x + 0.5, P.y + 0.5, P.z])) continue;
    for (const sg of [-1, 1]) {
      const r = P.ax ? [[0.1, 0.5 + sg * 0.17], [0.9, 0.5 + sg * 0.17], [0.9, 0.5 + sg * 0.32], [0.1, 0.5 + sg * 0.32]] : [[0.5 + sg * 0.17, 0.1], [0.5 + sg * 0.17, 0.9], [0.5 + sg * 0.32, 0.9], [0.5 + sg * 0.32, 0.1]];
      const q = r.map(([u, v]) => iso(0, 0, P.x + u, P.y + v, P.z));
      c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
      c.strokeStyle = 'rgba(8,8,12,0.92)'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#d8d1c2'; c.fill();
      c.strokeStyle = '#f2c230'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.lineTo(q[1][0], q[1][1]); c.stroke();
    }
  }
  // binari: traversine e rotaie (due binari, uno per verso)
  if (DETAIL) {
    for (const o of [-METRO.track, METRO.track]) {
      c.beginPath();
      for (const pts of pieces) {
        const T = mtOffset(pts, o);
        for (let i = 1; i < T.length; i++) {
          const a = T[i - 1], b = T[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (!L) continue;
          const tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L;
          for (let s = 0.05; s < L; s += 0.12) { const m = [a[0] + tx * s, a[1] + ty * s, a[2]], p = W([m[0] - ty * 0.06, m[1] + tx * 0.06, m[2]]), q = W([m[0] + ty * 0.06, m[1] - tx * 0.06, m[2]]); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
        }
      }
      c.strokeStyle = '#4a3c30'; c.lineWidth = 1; c.stroke();
      for (const rr of [-0.035, 0.035]) { path(pieces, pts => mtOffset(pts, o + rr)); c.strokeStyle = '#a9afb6'; c.lineWidth = 0.6; c.stroke(); }
    }
  } else for (const o of [-METRO.track, METRO.track]) { path(pieces, pts => mtOffset(pts, o)); c.strokeStyle = '#8d939a'; c.lineWidth = 1.2; c.stroke(); }
  // giro della linea scelta (finestra delle linee aperta)
  const route = metroLinesOpen() ? mlRoute() : null;
  if (route && route.pts) {
    const P = route.pts.map(W);
    c.globalAlpha = 0.85; c.strokeStyle = route.color; c.lineWidth = 3.2; c.setLineDash([6, 4]); c.lineDashOffset = -((typeof animT === 'number' ? animT : 0) * 14);
    c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    animSeen = true;
  }
  // treni
  const cars = [];
  if (MR.map === game.map) for (const t of MR.trains) {
    const L = game.metroNet && game.metroNet.lines.get(t.key);
    if (!L || !L.ok) continue;
    const pitch = METRO.carL + METRO.carGap;
    for (let i = 0; i < METRO.cars; i++) {
      const S = metroSample(L, t.s + t.dir * ((METRO.cars - 1) / 2 - i) * pitch);
      const hx = S.hx * t.dir, hy = S.hy * t.dir;
      cars.push({ x: S.x - hy * METRO.track, y: S.y + hx * METRO.track, z: S.z, hx, hy, color: t.color, front: i === 0, back: i === METRO.cars - 1 });
    }
  }
  cars.sort((a, b) => a.x + a.y - b.x - b.y);
  for (const k of cars) if (onScreen([k.x, k.y, k.z])) drawMetroCar(c, k);
  if (cars.length) animSeen = true;
  c.restore();
  // stazioni: la M (o il numero nella linea scelta) sopra la stazione
  const sel = route && route.stops;
  for (const P of M.plats) {
    const s = P.b, p = iso(s.ax, s.ay, 0.5, 0.5, P.z + 24 / STEP);
    if (!onScreen([s.ax + 0.5, s.ay + 0.5, P.z])) continue;
    const i = sel ? sel.indexOf(s.id) : -1;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(p[0] + 0.6, p[1] + 1, 5.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = sel ? (i >= 0 ? route.color : '#8a8f9a') : (s._ms ? MT_RED : '#8a8f9a'); c.beginPath(); c.arc(p[0], p[1], 5.4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#ffffff'; c.font = 'bold 6.5px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(sel ? (i >= 0 ? String(i + 1) : '+') : 'M', p[0], p[1] + 0.3);
  }
  if (game.tool === 'metroTunnel' && game.metroPlan) drawMetroPlan(c, game.metroPlan);
}
// un vagone: prisma con le facce che si vedono, fascia del colore della linea, finestrini, tetto
function drawMetroCar(c, k) {
  const L = METRO.carL / 2, Wd = METRO.carW / 2, z0 = k.z + 1.2 / STEP, z1 = z0 + METRO.carH / STEP;
  const px = -k.hy, py = k.hx;   // di lato
  const C = (a, b, z) => iso(0, 0, k.x + k.hx * a + px * b, k.y + k.hy * a + py * b, z);
  const faces = [
    { n: [k.hx, k.hy], a: [L, -Wd], b: [L, Wd], end: 'front' }, { n: [-k.hx, -k.hy], a: [-L, Wd], b: [-L, -Wd], end: 'back' },
    { n: [px, py], a: [L, Wd], b: [-L, Wd] }, { n: [-px, -py], a: [-L, -Wd], b: [L, -Wd] },
  ];
  for (const f of faces) {
    if (f.n[0] + f.n[1] <= 0.001) continue;
    const q = [C(f.a[0], f.a[1], z0), C(f.b[0], f.b[1], z0), C(f.b[0], f.b[1], z1), C(f.a[0], f.a[1], z1)];
    const lit = f.n[1] > f.n[0];
    sbFill(c, q, lit ? '#eceef0' : '#c9cdd2');
    const zz = h => z0 + h / STEP, lerp = (p, r, t) => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t];
    const band = (h0, h1, t0, t1, col) => sbFill(c, [lerp(C(f.a[0], f.a[1], zz(h0)), C(f.b[0], f.b[1], zz(h0)), t0), lerp(C(f.a[0], f.a[1], zz(h0)), C(f.b[0], f.b[1], zz(h0)), t1), lerp(C(f.a[0], f.a[1], zz(h1)), C(f.b[0], f.b[1], zz(h1)), t1), lerp(C(f.a[0], f.a[1], zz(h1)), C(f.b[0], f.b[1], zz(h1)), t0)], col);
    band(0.9, 1.8, 0, 1, k.color);
    if (!f.end) { for (let i = 0; i < 4; i++) band(2.4, 4.3, 0.06 + i * 0.235, 0.24 + i * 0.235, '#26323f'); }
    else if ((f.end === 'front' && k.front) || (f.end === 'back' && k.back)) {
      band(2.4, 4.4, 0.18, 0.82, '#1e2a36');
      if (f.end === 'front') { band(0.7, 1.5, 0.1, 0.24, '#fff3b0'); band(0.7, 1.5, 0.76, 0.9, '#fff3b0'); }
      else { band(0.7, 1.4, 0.1, 0.22, '#e0453a'); band(0.7, 1.4, 0.78, 0.9, '#e0453a'); }
    } else band(2.4, 4.3, 0.3, 0.7, '#26323f');
    aline(c, q[0], q[1], '#000000', 0.35, 0.6); aline(c, q[3], q[2], '#ffffff', 0.5, 0.5);
  }
  const top = [C(L, -Wd, z1), C(L, Wd, z1), C(-L, Wd, z1), C(-L, -Wd, z1)];
  sbFill(c, top, '#dfe2e6');
  if (DETAIL) aline(c, C(L * 0.8, 0, z1), C(-L * 0.8, 0, z1), '#9aa0a6', 0.9, 0.9);
}
// anteprima della galleria con lo strumento in mano: linea tratteggiata e costo
function drawMetroPlan(c, plan) {
  if (!plan || !plan.path.length || (plan.path.length === 1 && !plan.add.length && !plan.bad)) return;
  const pts = plan.path.map(p => iso(p.x, p.y, 0.5, 0.5, game.map[p.y][p.x].elev));
  const bad = plan.bad || game.money < metroPlanCost(plan);
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 7; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke();
  c.strokeStyle = bad ? '#ff5a4a' : '#7cf07a'; c.lineWidth = 4; c.setLineDash([6, 4]); c.lineDashOffset = -((typeof animT === 'number' ? animT : 0) * 12);
  c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); c.setLineDash([]);
  const e = pts[pts.length - 1], txt = plan.bad || (plan.add.length ? TR('{n} tratti di galleria · {m}', { n: plan.add.length, m: money(metroPlanCost(plan)) }) : TR('Galleria già scavata'));
  const m = c.getTransform(), sx = m.a * e[0] + m.c * e[1] + m.e, sy = m.b * e[0] + m.d * e[1] + m.f;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = 'bold 12px sans-serif'; const w = c.measureText(txt).width + 10;
  c.fillStyle = 'rgba(20,26,36,0.85)'; c.fillRect(sx + 8, sy - 24, w, 18);
  c.fillStyle = bad ? '#ff8a7a' : '#ffffff'; c.fillText(txt, sx + 13, sy - 11);
  c.restore();
  animSeen = true;
}
const ML_ROUTE = { key: null, pts: null };
function mlRoute() {
  const d = ML && game.buildings.get(ML.depot), l = metroLineOf(d, ML && ML.line);
  if (!l) return null;
  const net = metroNetNow(), info = net.lines.get(d.id + ':' + l.id);
  const key = l.id + '|' + l.stops.join(',') + '|' + game.metroVer + '|' + (info && info.sig);
  if (ML_ROUTE.key !== key) {
    ML_ROUTE.key = key;
    ML_ROUTE.pts = info && info.ok ? info.pts.map(p => [p[0], p[1], p[2] + 3 / STEP]) : null;
  }
  return { pts: ML_ROUTE.pts, color: l.color, stops: l.stops };
}
