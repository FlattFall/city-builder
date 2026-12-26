// ---------- Acqua (richiesta dell'utente) ----------
// Tubi sotto TUTTE le strade (anche quelle di terra; non i binari): case e attività con una strada
// su un lato sono collegate. L'acqua arriva da:
//  - pozzo dell'acqua (1x1, sulle falde: zone azzurre con il pozzo in mano), 1 lavoratore
//  - depuratore dell'acqua di mare (2x2, il retro sul mare come il porto), 3 lavoratori
// Le acque sporche vanno allo scarico (1x1, sull'acqua accanto a una strada, senza lavoratori):
// intorno l'acqua diventa marrone. Senza acqua (o senza scarico) le case si riempiono solo a metà
// (WATER.dryHouse) e le attività lavorano più piano (WATER.drySpeed).

// falde acquifere: rumore dal seed della mappa (più facili da trovare del petrolio)
function groundwaterAt(x, y) {
  if (!inMap(x, y) || game.map[y][x].type === T.WATER) return 0;
  const v = fbm(x / 14, y / 14, (game.seed || 0) * 5 + 77);
  return Math.max(0, Math.min(1, (v - 0.5) / 0.15));
}
function pipePath(t) { return !!t.path && netOf(t.path) === 'road'; }
function hasPipe(t) { return pipePath(t) || !!t.pipe; }   // strada (tubo sotto) o tubo messo a mano
function isWaterUser(b) { const d = BUILDINGS[b.kind]; return !d.infra && !d.water && !POWER[b.kind] && b.kind !== 'waterWell' && b.kind !== 'waterPlant'; }
function waterDemand(b, law = lawFx('water')) { return (isHome(b) ? (b.residents || 0) * WATER.perResident : WATER.perBusiness * (BUILDINGS[b.kind].useW || BUILDINGS[b.kind].use || 1)) * law; }   // risparmio idrico (laws.js)
function houseCap(h) { if (h.build) return 0;   // casa in costruzione: nessuno ci abita ancora
  const full = typeof houseLevelCap === 'function' ? houseLevelCap(h) : HOUSE_CAPACITY; return !WATER.required || (h.watered || 0) >= 0.5 ? full : Math.max(WATER.dryHouse, Math.floor(full / 2)); }   // intero: con 5 / 2 = 2,5 arrivavano mezze famiglie
function waterFactor(b) { return WATER.required && isWaterUser(b) && (b.watered || 0) < 0.5 ? WATER.drySpeed : 1; }

function buildWaterNets() {
  const N = game.size, par = new Map();
  const find = k => { let r = k; while (par.has(r) && par.get(r) !== r) r = par.get(r); par.set(k, r); return r; };
  const unite = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) par.set(ra, rb); };
  const ok = (x, y) => inMap(x, y) && hasPipe(game.map[y][x]);
  for (const k of [...game.pathKeys, ...(game.pipes || [])]) {
    const x = k % N, y = (k - x) / N;
    if (!ok(x, y)) continue;
    find(k);
    if (ok(x + 1, y)) unite(k, k + 1);
    if (ok(x, y + 1)) unite(k, k + N);
  }
  for (let br of game.bridges.values()) {   // ponti e tunnel: i tubi passano da una testa all'altra
    if (br.open) continue;
    const [x1, y1] = bridgeTile(br, br.n), R0 = bridgeRoot(br); if (R0 !== br) br = { x0: R0.x0, y0: R0.y0 };   // ponte che gira per aria: dalla prima testa a terra
    if (ok(br.x0, br.y0) && ok(x1, y1)) unite(br.y0 * N + br.x0, y1 * N + x1);
  }
  for (const [x0, y0, x1, y1] of (typeof rampEnds === 'function' ? rampEnds() : [])) if (ok(x0, y0) && ok(x1, y1)) unite(y0 * N + x0, y1 * N + x1);   // curve e rampe (ramps.js)
  for (const b of game.buildings.values()) {
    b.wnet = null;
    const d = dimsOf(b);
    if (BUILDINGS[b.kind].water || b.kind === 'pylon' || b.kind === 'pole') continue;
    for (let y = b.ay - 1; y <= b.ay + d.h && b.wnet == null; y++) for (let x = b.ax - 1; x <= b.ax + d.w; x++) {
      const side = (y === b.ay - 1 || y === b.ay + d.h) !== (x === b.ax - 1 || x === b.ax + d.w);
      if (side && ok(x, y)) { b.wnet = y * N + x; break; }
    }
    if (b.wnet == null) for (const p of footprint(b.kind, b.ax, b.ay, b.rot)) if (ok(p.x, p.y)) { b.wnet = p.y * N + p.x; break; }   // tubo che passa sotto
  }
  for (const b of game.buildings.values()) if (b.wnet != null) b.wnet = find(b.wnet);
  game.water = { ver: game.elecVer || 0, timer: 2, nets: new Map(), stain: new Map() };
}

function updateWater(dt) {
  if (!game.water || game.water.ver !== (game.elecVer || 0) || netDue(game.water, dt)) { buildWaterNets(); if (game.buildings.size >= HEAVY_MIN) game.water.stamp = netStamp(); game.waterAcc = null; }
  // come la corrente (13/12): il conto si rifà ogni GRID_EVERY secondi di gioco o subito se cambia qualcosa
  const A = game.waterAcc;
  if (A && A.n === game.buildings.size && A.fp === !!game.freePeople && A.map === game.map && (A.dt += dt) < GRID_EVERY) return;
  dt = A && A.map === game.map ? A.dt : dt;
  game.waterAcc = { n: game.buildings.size, fp: !!game.freePeople, map: game.map, dt: A ? 0 : GRID_EVERY / 2 };   // sfasata di mezzo giro dalla corrente: mai tutte e due nello stesso passo
  const W = game.water, nets = new Map(), lawW = lawFx('water');
  const net = k => { if (!nets.has(k)) nets.set(k, { supply: 0, demand: 0, sewer: 0, outlets: [], cover: 0 }); return nets.get(k); };
  for (const b of game.buildings.values()) {
    if (b.wnet == null) continue;
    const n = net(b.wnet);
    if (b.kind === 'waterWell') {
      if (b.gw === undefined) b.gw = groundwaterAt(b.ax, b.ay);
      b.pumped = Math.round(WATER.well * staffOf(b) * b.gw * upBoost(b) * (typeof evWellMul === 'function' ? evWellMul() : 1));   // siccità (events.js)
      n.supply += b.pumped;
    } else if (b.kind === 'waterPlant') {
      b.pumped = Math.round(WATER.plant * staffOf(b) * upBoost(b));
      n.supply += b.pumped;
    } else if (b.kind === 'sewage') { if (!b.build) { n.sewer += WATER.sewage; n.outlets.push(b); } }
    else if (isWaterUser(b)) n.demand += waterDemand(b, lawW);
  }
  let supply = 0, demand = 0, covered = 0;
  for (const n of nets.values()) {
    n.cover = n.demand ? Math.min(1, n.supply / n.demand, n.sewer / n.demand) : n.supply > 0 && n.sewer > 0 ? 1 : 0;   // nessuno ancora: basta che ci siano fonte e scarico
    n.left = Math.min(n.supply, n.sewer);   // acqua ancora da distribuire (sotto)
    supply += n.supply; demand += n.demand; covered += n.demand * n.cover;
    // acque sporche: ogni scarico ne porta via una parte, l'acqua intorno diventa marrone
    const used = Math.min(n.demand * n.cover, n.sewer);
    for (const o of n.outlets) o.flow = n.outlets.length ? used / n.outlets.length : 0;
  }
  for (const b of game.buildings.values()) {
    if (!isWaterUser(b)) continue;
    const n = b.wnet != null ? nets.get(b.wnet) : null;
    // 26/12 (partite con stili diversi): prima tutta la rete aveva la stessa percentuale e finché era sopra il 50% non si
    // vedeva niente; al 49% restavano a secco TUTTE le case insieme e dopo 90 s se ne andava mezza città. Ora, se l'acqua
    // (o lo scarico) non basta, si serve in ordine di costruzione: restano senza solo le ultime, e si vede subito.
    if (game.freePeople) b.watered = 1;   // modalità prova: acqua ovunque
    else if (!n) b.watered = 0;
    else if (n.cover >= 1) b.watered = 1;
    else if (n.left <= 0) b.watered = 0;
    else { const need = waterDemand(b, lawW); b.watered = need > 0 ? Math.min(1, n.left / need) : 1; n.left -= need; }
  }
  W.nets = nets;
  game.waterSum = { supply, demand, cover: demand ? covered / demand : 0 };
  // macchia marrone intorno agli scarichi (si ricalcola ogni tanto: cambia piano)
  W.stainTimer = (W.stainTimer || 0) - dt;
  if (W.stainTimer <= 0) {
    W.stainTimer = 3;
    W.stain = new Map();
    for (const o of game.buildings.values()) {
      if (o.kind !== 'sewage' || !(o.flow > 0)) continue;
      // la macchia parte dall'uscita del tubo, sul retro (in mare)
      const out = sewageOutlet(o), R = 2 + 3.5 * Math.min(1, (o.flow || 0) / WATER.sewage);
      for (let dy = -Math.ceil(R) - 1; dy <= Math.ceil(R) + 1; dy++) for (let dx = -Math.ceil(R) - 1; dx <= Math.ceil(R) + 1; dx++) {
        const x = Math.floor(out[0]) + dx, y = Math.floor(out[1]) + dy, d = Math.hypot(x + 0.5 - out[0], y + 0.5 - out[1]);
        if (d > R || !inMap(x, y) || game.map[y][x].type !== T.WATER) continue;
        const a = 0.85 * Math.min(1, 1.3 * (1 - d / (R + 0.8))), k = y * game.size + x;
        W.stain.set(k, Math.max(W.stain.get(k) || 0, a));
      }
    }
  }
}
function waterNetOf(b) { return game.water && b.wnet != null ? game.water.nets.get(b.wnet) || null : null; }
// icona "senza acqua" (come quella della corrente)
function waterStatus(b) {
  if (!WATER.required || game.freePeople) return null;
  if (b.kind === 'sewage') return b.wnet == null ? 'noWater' : null;
  if (b.kind === 'waterWell' || b.kind === 'waterPlant') return b.wnet == null ? 'noWater' : null;
  if (!isWaterUser(b)) return null;
  if ((b.watered || 0) >= 0.5) return null;
  // l'acqua c'è ma manca lo scarico (o non basta): un'icona diversa, richiesta dell'utente
  const n = waterNetOf(b);
  if (n && n.supply > 0 && n.sewer < Math.min(n.supply, Math.max(1, n.demand))) return 'noSewage';   // la cosa che manca di più tra le due
  return 'noWater';
}

// uscita del tubo dello scarico: in mare, a metà del retro (coordinate della mappa)
const SEWAGE_PIPE_U = 1.12;   // dove esce il tubo sul retro
function sewageOutlet(b) { const p = rotUV(SEWAGE_PIPE_U, -0.55, b.rot || 0); return [b.ax + p[0], b.ay + p[1]]; }
// un edificio ha un tubo (strada o tubo messo a mano) su un lato?
function pipeNextTo(b) {
  const d = dimsOf(b);
  for (let y = b.ay - 1; y <= b.ay + d.h; y++) for (let x = b.ax - 1; x <= b.ax + d.w; x++) {
    const side = (y === b.ay - 1 || y === b.ay + d.h) !== (x === b.ax - 1 || x === b.ax + d.w);
    if (side && inMap(x, y) && hasPipe(game.map[y][x])) return true;
  }
  return footprint(b.kind, b.ax, b.ay, b.rot).some(p => inMap(p.x, p.y) && hasPipe(game.map[p.y][p.x]));
}
// Vista del sottosuolo (tasto U, richiesta dell'utente): la città si scurisce e si vedono tutti i tubi;
// con la ruspa si tolgono i tubi messi per sbaglio (anche sotto case ed edifici)
function pipeViewOn() { return !!game.underground || WATER_TOOLS.includes(game.tool); }
function toggleUnderground() {
  if (!game.started) return;
  game.underground = !game.underground;
  const btn = document.getElementById('under-btn');
  if (btn) btn.classList.toggle('active', game.underground);
  if (typeof toast === 'function') toast(game.underground ? (game.metros && game.metros.size ? TR('Sottosuolo: si vedono i tubi dell\'acqua e le gallerie della metro (con la ruspa si tolgono)') : TR('Sottosuolo: si vedono i tubi dell\'acqua (con la ruspa si tolgono)')) : TR('Sottosuolo nascosto'));
  requestDraw();
}
// ---------- Tubi con il percorso automatico (09/12, l'utente: i tubi erano difficili da mettere, salivano e
// scendevano e se ne mettevano tanti senza senso) ----------
// pipeRoute(partenze, arrivo): percorso più corto a 4 direzioni sulla terra (mai nell'acqua) con poche curve e
// pochi dislivelli; i tubi che ci sono già (anche sotto le strade) costano quasi niente, così si riusano.
// Senza arrivo si va al tubo più vicino. Restituisce { path: tutti i tile, add: quelli dove serve un tubo nuovo }.
const PIPE_ROUTE = { max: 70, turn: 0.35, climb: 0.6, have: 0.05, under: 0.3 };
function pipeRoute(starts, goal, wide) {   // wide = giro largo intorno all'acqua (seconda prova)
  const N = game.size, sk = new Set(starts.map(p => p.y * N + p.x));
  let x0 = N, y0 = N, x1 = 0, y1 = 0;
  for (const p of goal ? [...starts, goal] : starts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const top = wide ? PIPE_ROUTE.max * 3 : PIPE_ROUTE.max, M = goal ? (wide ? 50 : 12) : PIPE_ROUTE.max;
  x0 = Math.max(0, x0 - M); y0 = Math.max(0, y0 - M); x1 = Math.min(N - 1, x1 + M); y1 = Math.min(N - 1, y1 + M);
  const dist = new Map(), prev = new Map(), H = [];
  const push = (c, s) => { H.push([c, s]); let i = H.length - 1; while (i) { const j = (i - 1) >> 1; if (H[j][0] <= H[i][0]) break; [H[i], H[j]] = [H[j], H[i]]; i = j; } };
  const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[i], H[m]] = [H[m], H[i]]; i = m; } } return top; };
  for (const p of starts) { const st = (p.y * N + p.x) * 5 + 4; dist.set(st, 0); push(0, st); }
  while (H.length) {
    const [cost, st] = pop();
    if (cost > (dist.get(st) ?? Infinity) || cost > top) continue;
    const k = Math.floor(st / 5), dir = st % 5, x = k % N, y = (k - x) / N, t = game.map[y][x];
    if (goal ? (x === goal.x && y === goal.y) : (hasPipe(t) && !sk.has(k))) {
      const path = []; let q = st;
      while (q != null) { const kk = Math.floor(q / 5); path.push({ x: kk % N, y: Math.floor(kk / N) }); q = prev.get(q); }
      path.reverse();
      return { path, add: path.filter(p => !hasPipe(game.map[p.y][p.x])) };
    }
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
      const n = game.map[ny][nx];
      if (n.type === T.WATER) continue;
      const c2 = cost + (hasPipe(n) ? PIPE_ROUTE.have : 1 + PIPE_ROUTE.climb * Math.abs(n.elev - t.elev) + (n.building ? PIPE_ROUTE.under : 0)) + (dir < 4 && dir !== d ? PIPE_ROUTE.turn : 0);
      const ns = (ny * N + nx) * 5 + d;
      if (c2 < (dist.get(ns) ?? Infinity)) { dist.set(ns, c2); prev.set(ns, st); push(c2, ns); }
    }
  }
  return null;
}
// piano del tubo (anteprima e costruzione): da a fino a b (trascinando), o solo il tile a (un clic).
// Il tubo lo mette sempre il giocatore (09/12, l'utente: "non deve essere in automatico, lo devi collegare tu").
function planPipe(a, b) {
  if (!a || !inMap(a.x, a.y)) return null;
  const ta = game.map[a.y][a.x];
  if (ta.type === T.WATER) return { path: [a], add: [], bad: TR("I tubi non vanno nell'acqua") };
  if (b && (b.x !== a.x || b.y !== a.y)) {
    if (game.map[b.y][b.x].type === T.WATER) return { path: [a, b], add: [], bad: TR("I tubi non vanno nell'acqua") };
    return pipeRoute([a], b) || pipeRoute([a], b, true) || { path: [a, b], add: [], bad: TR("Il tubo non ci passa: c'è l'acqua in mezzo. Portalo a una strada dalla stessa parte (i tubi passano sotto i ponti delle strade)") };
  }
  return { path: [a], add: hasPipe(ta) ? [] : [a] };
}
function pipeCost(plan) { return plan ? plan.add.length * COSTS.pipe : 0; }
function layPipes(plan) {
  if (!plan || plan.bad) return { ok: false, msg: plan && plan.bad };
  if (!plan.add.length) return { ok: false };
  const cost = pipeCost(plan);
  if (game.money < cost) return { ok: false, msg: TR('Fondi insufficienti') };
  game.money -= cost;
  for (const p of plan.add) { const t = game.map[p.y][p.x]; t.pipe = true; game.pipes.add(p.y * game.size + p.x); }
  if (typeof elecChanged === 'function') elecChanged();
  game.dirty = true;
  return { ok: true, n: plan.add.length, cost };
}
// scarico appena costruito senza tubi accanto: ha già UN pezzo di tubo (gratis) sul lato verso la strada più
// vicina, da lì il giocatore lo collega con il tubo (09/12, l'utente: "un tile con il tubo sotto, però il
// collegamento lo fai tu")
function sewageStub(b) {
  if (pipeNextTo(b)) return null;
  const d = dimsOf(b), N = game.size, sides = [];
  for (let y = b.ay - 1; y <= b.ay + d.h; y++) for (let x = b.ax - 1; x <= b.ax + d.w; x++) {
    const side = (y === b.ay - 1 || y === b.ay + d.h) !== (x === b.ax - 1 || x === b.ax + d.w);
    if (side && inMap(x, y) && game.map[y][x].type !== T.WATER && !game.map[y][x].building) sides.push({ x, y });
  }
  if (!sides.length) return null;
  let best = sides[0], bd = Infinity;
  for (const s of sides) for (const k of [...game.pathKeys, ...(game.pipes || [])]) {
    const x = k % N, y = (k - x) / N, dd = Math.abs(x - s.x) + Math.abs(y - s.y);
    if (dd < bd && hasPipe(game.map[y][x])) { bd = dd; best = s; }
  }
  const t = game.map[best.y][best.x];
  t.pipe = true; game.pipes.add(best.y * N + best.x);
  if (typeof elecChanged === 'function') elecChanged();
  return best;
}
function onSewagePlaced(b) {
  const stub = sewageStub(b);
  if (!stub || typeof setTool !== 'function') return;
  setTool('pipe');
  if (typeof toast === 'function') toast(TR("Lo scarico ha già un pezzo di tubo: trascina il tubo da lì fino a una strada (sotto ogni strada c'è un tubo dell'acqua)"));
}
// anteprima del tubo (con il tubo in mano): la linea che si metterà, verde (rossa se non va), e il costo
function drawPipePlan(c, plan) {
  if (!plan || !plan.path.length || (plan.path.length === 1 && !plan.add.length && !plan.bad)) return;
  const pts = plan.path.map(p => surface(p.x, p.y)(0.5, 0.5));
  const bad = plan.bad || game.money < pipeCost(plan);
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 5; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke();
  c.strokeStyle = bad ? '#ff5a4a' : '#7cf07a'; c.lineWidth = 3; c.setLineDash([5, 3]); c.lineDashOffset = -((typeof animT === 'number' ? animT : 0) * 12);
  c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); c.setLineDash([]);
  for (const p of plan.add) { const q = surface(p.x, p.y)(0.5, 0.5); c.fillStyle = bad ? '#ff5a4a' : '#7cf07a'; c.beginPath(); c.arc(q[0], q[1], 2.2, 0, Math.PI * 2); c.fill(); }
  const e = pts[pts.length - 1], txt = plan.bad || (plan.add.length ? TR('{n} tubi · {m}', { n: plan.add.length, m: money(pipeCost(plan)) }) : TR('Già collegato'));
  const m = c.getTransform(), sx = m.a * e[0] + m.c * e[1] + m.e, sy = m.b * e[0] + m.d * e[1] + m.f;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = 'bold 12px sans-serif'; const w = c.measureText(txt).width + 10;
  c.fillStyle = 'rgba(20,26,36,0.85)'; c.fillRect(sx + 8, sy - 24, w, 18);
  c.fillStyle = bad ? '#ff8a7a' : '#ffffff'; c.fillText(txt, sx + 13, sy - 11);
  c.restore();
  animSeen = true;
}
const WATER_TOOLS = ['pipe', 'sewage', 'waterWell', 'waterPlant'];
// mappa dei tubi (con il tubo o gli edifici dell'acqua in mano): linee azzurre sotto strade e tubi,
// disegnata sopra tutto (si vede anche sotto case ed edifici). Tra due tile a quote diverse il tubo
// scende/sale sul bordo, così si vede che è collegato anche se la strada è più in alto o più in basso.
function drawPipeOverlay(c) {
  const N = game.size;
  if (game.underground) {   // sottosuolo: tutto più scuro, i tubi sopra
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgba(30,22,14,0.55)'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }
  for (const k of new Set([...game.pathKeys, ...(game.pipes || [])])) {
    const x = k % N, y = (k - x) / N;
    if (hasPipe(game.map[y][x])) drawPipeView(c, x, y);
  }
  for (const br of game.bridges.values()) drawBridgePipe(c, br);
  if (game.tool === 'pipe' && game.pipePlan) drawPipePlan(c, game.pipePlan);
}
// Tubo lungo un ponte (sotto l'impalcato, da una testa all'altra) o dentro un tunnel (tratteggiato):
// richiesta dell'utente, l'acqua passa anche sui ponti
function drawBridgePipe(c, br) {
  if (br.open || br.from) return;
  const [x1, y1] = bridgeTile(br, br.n);
  if (!inMap(br.x0, br.y0) || !inMap(x1, y1) || !hasPipe(game.map[br.y0][br.x0]) || !hasPipe(game.map[y1][x1])) return;
  const { dx, dy } = DIRS[br.d], pts = [surface(br.x0, br.y0)(0.5, 0.5)];
  if (isTunnel(br)) pts.push(surface(x1, y1)(0.5, 0.5));
  else {
    for (let s = 1; s <= 2 * br.n - 1; s++) {   // ogni mezzo tile, alla quota dell'impalcato
      const mx = br.x0 + 0.5 + dx * s / 2, my = br.y0 + 0.5 + dy * s / 2;
      pts.push(iso(0, 0, mx, my, deckHeight(br, mx, my)));
    }
    pts.push(surface(x1, y1)(0.5, 0.5));
  }
  c.strokeStyle = 'rgba(79,170,255,0.85)'; c.lineWidth = 2.5; c.lineCap = 'round';
  if (isTunnel(br)) c.setLineDash([4, 3]);
  c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.stroke();
  c.setLineDash([]); c.lineCap = 'butt';
}
function drawPipeView(c, x, y) {
  const t = game.map[y][x];
  const P = surface(x, y), m = P(0.5, 0.5), mine = !!t.pipe;
  c.lineCap = 'round';
  for (const D of DIRS) {
    const nx = x + D.dx, ny = y + D.dy;
    if (!inMap(nx, ny)) continue;
    const n = game.map[ny][nx];
    const toBuilding = n.building && !hasPipe(n) && !BUILDINGS[n.building.kind].water && n.building !== t.building;
    if (!hasPipe(n) && !toBuilding) continue;
    const edge = P(0.5 + D.dx * 0.5, 0.5 + D.dy * 0.5);
    const other = toBuilding ? edge : surface(nx, ny)(0.5 - D.dx * 0.5, 0.5 - D.dy * 0.5);   // stesso bordo visto dal vicino
    c.strokeStyle = mine || toBuilding ? 'rgba(79,170,255,0.95)' : 'rgba(79,170,255,0.65)';
    c.lineWidth = mine || toBuilding ? 3 : 2;
    const mid = Math.abs(other[1] - edge[1]) > 0.5 ? [(edge[0] + other[0]) / 2, (edge[1] + other[1]) / 2] : edge;   // tra due quote il tubo scende in diagonale, niente gradino (09/12)
    c.beginPath(); c.moveTo(...m); c.lineTo(...mid); c.stroke();
    if (toBuilding) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(edge[0], edge[1], 2.2, 0, Math.PI * 2); c.fill(); }   // attacco all'edificio
  }
  c.fillStyle = mine ? '#4faaff' : 'rgba(79,170,255,0.75)';
  c.beginPath(); c.arc(m[0], m[1], mine ? 2.2 : 1.5, 0, Math.PI * 2); c.fill();
  c.lineCap = 'butt';
}

// ---------- Disegno ----------
// Zone azzurre delle falde (con il pozzo in mano)
function drawWaterSpot(c, x, y) {
  const o = spotAt(groundwaterAt, x, y);
  if (!o) return;
  const P = surface(x, y);
  c.fillStyle = 'rgba(60,150,230,' + (0.12 + 0.4 * o).toFixed(2) + ')';
  c.beginPath(); c.moveTo(...P(0.08, 0.08)); c.lineTo(...P(0.92, 0.08)); c.lineTo(...P(0.92, 0.92)); c.lineTo(...P(0.08, 0.92)); c.closePath(); c.fill();
}
// acqua marrone vicino agli scarichi
function drawStain(c, x, y, P) {
  const a = game.water && game.water.stain && game.water.stain.get(y * game.size + x);
  if (!a) return;   // il colore marrone è già nel tile (drawTile, mixHex): qui solo la schiuma sporca
  if (DETAIL && a > 0.25) {   // schiuma sporca che si muove
    const t = animT * 0.4 + x * 0.37 + y * 0.61;
    c.fillStyle = 'rgba(160,130,80,' + (a * 0.6).toFixed(2) + ')';
    for (let i = 0; i < 2; i++) { const p = P(0.25 + 0.5 * ((t + i * 0.5) % 1), 0.3 + 0.4 * Math.sin(t * 2 + i)); c.fillRect(p[0] - 1, p[1] - 0.5, 2, 1); }
    animSeen = true;
  }
}
// pozzo, depuratore e scarico: i disegni stanno in water-bld.js (08/12)
function sewageBackFront(r) { const a = rotUV(1, -0.5, r), b = rotUV(1, 1, r); return (a[0] - b[0]) + (a[1] - b[1]) > 0; }

// Tubo dello scarico: esce dal retro, fa una curva di 90 gradi e scende dritto nel mare (richiesta
// dell'utente: non deve sporgere tanto). Si disegna dopo tutti i tile, così l'acqua non lo copre
// anche quando lo scarico è solo 1 livello sopra il mare.
function drawSewagePipes(c) {
  for (const b of game.buildings.values()) if (b.kind === 'sewage' && sewageBackFront(b.rot || 0)) drawSewagePipe(c, b, game.map[b.ay][b.ax].elev);
}
function drawSewagePipe(c, b, base) {
  {
    const r = b.rot || 0, ax = b.ax, ay = b.ay;
    const P = (u, v, h) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], h); };
    // Due scatole vere (box) nelle coordinate girate: così le facce giuste sono sempre quelle visibili
    // (prima le facce erano disegnate in ordine fisso e in due rotazioni il tubo sembrava rotto e staccato
    // dall'edificio: segnalazione dell'utente). Il tubo esce dalla camera di cemento sul retro.
    const U = SEWAGE_PIPE_U, w = 0.09, end = -0.4;
    const col = { l: '#b4b4ac', r: '#8d8d86', t: '#cfcfc7', plain: true };
    const ring = { l: '#8f8f88', r: '#6f6f69', t: '#a9a9a2', plain: true };
    const bx = (u0, v0, u1, v1, z0, h, k) => { const q = rotBox([u0, v0, u1, v1], r); box(c, ax, ay, z0, q[0], q[1], q[2], q[3], h, k); };
    const zTop = base * STEP + 7.5;   // pixel sopra il mare
    const horiz = () => { bx(U - w, end + w, U + w, 0.04, base + 2.5 / STEP, 5, col); };
    const vert = () => {
      bx(U - w - 0.03, end - w - 0.03, U + w + 0.03, end + w + 0.03, 0, 2, ring);   // collare dove entra in acqua
      bx(U - w, end - w, U + w, end + w, 0, zTop, col);
    };
    if (sewageBackFront(r)) { horiz(); vert(); } else { vert(); horiz(); }
    // getto marrone dove il tubo entra nel mare, con cerchi che si allargano
    if (!(b.flow > 0) || !DETAIL) return;
    animSeen = true;
    const [wx, wy] = P(U, end, 0);
    for (let i = 0; i < 3; i++) {
      const t = (animT * 0.7 + i / 3) % 1;
      c.strokeStyle = 'rgba(150,115,65,' + (0.8 * (1 - t)).toFixed(2) + ')'; c.lineWidth = 1;
      c.beginPath(); c.ellipse(wx, wy, 3 + t * 9, 1.5 + t * 4.5, 0, 0, Math.PI * 2); c.stroke();
    }
    c.fillStyle = 'rgba(120,88,44,0.7)';
    c.beginPath(); c.ellipse(wx, wy, 3.5, 1.8, 0, 0, Math.PI * 2); c.fill();
  }
}
