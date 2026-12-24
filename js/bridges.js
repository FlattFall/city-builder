// ---------- Ponti e tunnel ----------
// Un ponte (o un tunnel) va dritto da una testa all'altra.
// game.bridges: id -> { id, kind ('bridge' | 'tunnel'), x0, y0, d, n, e, main?, path? }
//   path = strada sopra il ponte: 'road' (se manca) o 'highway' (ponte autostrada: auto più veloci)
//   (x0, y0) = prima testa, d = direzione verso l'altra testa, n = distanza tra le teste,
//   e[k] = quota (in livelli) della strada sul bordo tra il tile k e il tile k+1 (k = 0..n-1).
// Le teste (tile 0 e n) sono strade normali a terra; i tile in mezzo hanno t.bridge = { id, i }.
// Ponte: passa sopra a terreno, acqua, strade, binari (e case basse); sale di un livello per
//   tile dalle teste, solo quanto serve.
// Tunnel: passa dentro una collina o una montagna, dritto; l'uscita è il primo tile
//   dall'altra parte che non è più alto dell'entrata.

function bridgeTile(b, i) { return [b.x0 + DIRS[b.d].dx * i, b.y0 + DIRS[b.d].dy * i]; }
function bridgeAt(x, y) {
  const t = inMap(x, y) && game.map[y][x].bridge;
  return t ? game.bridges.get(t.id) : null;
}
function isTunnel(b) { return b && b.kind === 'tunnel'; }
function isBridgeTool(tool) { return tool === 'bridge' || tool === 'hwBridge'; }
function isTunnelTool(tool) { return tool === 'tunnel' || tool === 'railTunnel'; }
function tunnelPath(tool) { return tool === 'railTunnel' ? 'rail' : 'road'; }
function bridgePath(b) { return (b && b.path) || 'road'; }
// sopra il tile c'è un ponte vero (non un tunnel sotto terra)
function bridgeOver(t) { const b = t.bridge && game.bridges.get(t.bridge.id); return b && !isTunnel(b) ? b : null; }

// PONTI CHE GIRANO PER ARIA (0.37.2, 16/12, l'utente: "il ponte sopra l'acqua si deve poter costruire anche senza la
// sponda dall'altra parte, se no non si possono fare curve in mezzo al mare"): dalla punta di un ponte per aria si
// trascina di lato e parte un ponte nuovo girato di 90 gradi (b.from = id del ponte da cui parte). Il suo tile 0 è la
// punta dell'altro (per aria: nessuna testa lì), i suoi tile 1.. sono suoi. La punta diventa un angolo (infra.js:
// strada che gira, parapetto in fondo, niente transenna). Si continua dalla punta nuova (dritto, di lato o a terra).
// Solo strade normali e autostrade a una carreggiata (niente viali/autostrade a carreggiate, sensi unici, binari).
function bridgeRoot(b) { let r = b, k = 0; while (r && r.from && k++ < 200) { const p = game.bridges.get(r.from); if (!p) break; r = p; } return r; }
function bridgeKid(b) { return b && b.id != null && game.bridgeKids ? game.bridgeKids.get(b.id) || null : null; }
function bridgeKids(b) { const out = []; for (let k = bridgeKid(b); k && out.length < 200; k = bridgeKid(k)) out.push(k); return out; }
// Indice delle teste: tile -> [{ d, b }] (d = direzione in cui parte il ponte da quella testa)
function rebuildBridgeIndex() {
  game.bridgeHeads = new Map(); game.bridgeKids = new Map();
  const add = (x, y, d, b) => {
    const k = y * game.size + x;
    if (!game.bridgeHeads.has(k)) game.bridgeHeads.set(k, []);
    game.bridgeHeads.get(k).push({ d, b });
  };
  for (const b of game.bridges.values()) {
    if (b.from) game.bridgeKids.set(b.from, b); else add(b.x0, b.y0, b.d, b);   // il ponte che parte di lato da una punta: lì nessuna testa
    if (b.open) continue;   // ponte che finisce per aria (strada alzata): ha una testa sola
    const [x1, y1] = bridgeTile(b, b.n);
    add(x1, y1, (b.d + 2) % 4, b);
  }
}
function bridgesAtHead(x, y) { return (game.bridgeHeads && game.bridgeHeads.get(y * game.size + x)) || []; }
// Ponte o tunnel che parte dalla testa (x, y) verso la direzione d (o null)
function bridgeFromHead(x, y, d) {
  const h = bridgesAtHead(x, y).find(o => o.d === d);
  return h ? h.b : null;
}

// Quota più bassa della strada sopra il tile i
function deckMin(b, i) { return Math.min(b.e[i - 1], b.e[i]); }

// Quota della strada del ponte nel punto (mx, my) della mappa
function deckHeight(b, mx, my) {
  const { dx, dy } = DIRS[b.d];
  const s = (mx - b.x0 - 0.5) * dx + (my - b.y0 - 0.5) * dy;   // 0 = centro della prima testa
  const f = Math.max(0, Math.min(b.n - 1, s - 0.5));
  const k = Math.floor(f);
  return k >= b.n - 1 ? b.e[b.n - 1] : b.e[k] + (b.e[k + 1] - b.e[k]) * (f - k);
}

// Quote dei 4 angoli dell'impalcato sul tile i (come cornerHeights per il terreno)
function deckCorners(b, i) {
  const hin = b.e[i - 1], hout = b.e[i], { dx, dy } = DIRS[b.d];
  return CORNERS.map(([u, v]) => {
    const along = dx ? (dx > 0 ? u : 1 - u) : (dy > 0 ? v : 1 - v);   // 0 = verso la prima testa
    return along ? hout : hin;
  });
}

// Livelli liberi che servono sotto un ponte per un edificio (le case basse ci stanno)
// costo di un tile di ponte secondo quello che ci passa sopra
function bridgeTileCost(path) { return path === 'footpath' ? BRIDGE.footCostPerTile : path === 'highway' || path === 'motorway' || path === 'avenue' ? BRIDGE.hwCostPerTile : PATHS[path] && PATHS[path].net !== 'road' ? BRIDGE.railCostPerTile : BRIDGE.costPerTile; }
function buildingClear(kind) { return Math.ceil((BUILDINGS[kind].height + 3) / STEP); }

// Problemi di una testa (null se va bene). d = direzione verso il ponte/tunnel.
// Restituisce anche la quota del bordo verso il ponte (deve essere in piano).
function headInfo(p, d, net = 'road') {
  const t = game.map[p.y][p.x];
  if (t.building) return { msg: TR("Sulla testa c'è un edificio") };
  if (t.bridge) return { msg: TR("La testa è sopra un altro ponte o tunnel") };
  if (!isBuildable(t)) return { msg: TR("Le teste vanno sulla terraferma, non nell'acqua") };
  if (t.path && netOf(t.path) !== net) return { msg: net === 'road' ? TR('Le teste vanno su una strada, non sui binari') : net === 'foot' ? TR('Il ponte pedonale parte e arriva su una via pedonale o sul prato') : TR('Le teste vanno sui binari, non su una strada') };
  if (t.rb) return { msg: TR('Le teste non possono stare su una rotonda') };
  const h = cornerHeights(p.x, p.y), [k1, k2] = EDGES[d];
  if (t.path && h[k1] !== h[k2]) return { msg: TR('La strada della testa è inclinata di lato') };
  return { e: t.path ? h[k1] : t.elev };
}

function linePlan(kind, a, d, n) {
  const plan = { ok: false, kind, d, n, x0: a.x, y0: a.y, tiles: [] };
  for (let i = 0; i <= n; i++) plan.tiles.push({ x: a.x + DIRS[d].dx * i, y: a.y + DIRS[d].dy * i });
  return plan;
}
function planCost(plan, perTile) {
  const heads = plan.open ? [plan.tiles[0]] : [plan.tiles[0], plan.tiles[plan.n]];
  return (plan.n - 1) * perTile + heads.filter(p => !game.map[p.y][p.x].path).length * PATHS[plan.path || 'road'].cost;
}

// Prova a progettare un ponte da a a b (sulla stessa fila o colonna: si raddrizza da solo).
// Restituisce { ok, msg, tiles, x0, y0, d, n, e, cost }
// Ponte che finisce PER ARIA (12/12, l'utente: "devo poter creare un ponte senza ancora la rampa di discesa; se voglio
// la rampa di discesa premo di nuovo sul ponte e abbasso il livello"). Una testa a terra in a, poi sale di un livello
// per tile fino a lift livelli sopra la testa e resta lì fino a b (l'ultimo tile dell'impalcato). È un ponte normale
// con b.open: la seconda testa (tile n) non c'è, i tile dell'impalcato sono 1..n-1 e e[n-1] è la quota della punta.
// Si continua con planBridgeExt (più avanti, più in alto o più in basso, o fino a terra: allora diventa un ponte normale).
function planOpenBridge(a, b, path, lift) {
  path = path || 'road';
  let dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0;
  const m = Math.abs(dx + dy), d = DIRS.findIndex(D => D.dx === Math.sign(dx) && D.dy === Math.sign(dy));
  const plan = linePlan('bridge', a, d, m);
  plan.path = path; plan.open = true; plan.n = m + 1;
  const net = PATHS[path].net, fail = msg => Object.assign(plan, { msg });
  const [vx, vy] = [a.x + DIRS[d].dx * (m + 1), a.y + DIRS[d].dy * (m + 1)];
  if (plan.tiles.some(p => !inMap(p.x, p.y)) || !inMap(vx, vy)) return fail(TR('Fuori dalla mappa'));
  const A = headInfo(plan.tiles[0], d, net);
  if (A.msg) return fail(A.msg);
  const e = [];
  for (let k = 0; k <= m; k++) e.push(A.e + Math.min(k, lift));
  const bad = bridgeDeckBad(plan.tiles, 1, m, e);
  if (bad) return fail(bad);
  return Object.assign(plan, { e, ok: true, msg: '', cost: planCost(plan, bridgeTileCost(path)) });
}
// i tile dell'impalcato da i0 a i1 (indici in tiles e in e) sono liberi e il ponte ci passa sopra? messaggio o null
function bridgeDeckBad(tiles, i0, i1, e) {
  for (let i = i0; i <= i1; i++) {
    const p = tiles[i], t = game.map[p.y][p.x];
    if (t.bridge) return TR("C'è già un ponte o un tunnel");
    if (t.air) return TR("C'è già una strada alzata");
    if (t.building && BUILDINGS[t.building.kind].w > 1) return TR("Sotto il ponte c'è un edificio grande");
    if (t.ramp && !t.path) return TR('Sotto il ponte passa una rampa');
    const top = Math.max(...cornerHeights(p.x, p.y));
    const need = t.building ? t.elev + buildingClear(t.building.kind) : top + (t.path ? BRIDGE.clearPath : 0);
    if (Math.min(e[i - 1], e[i]) < need) return TR('Qui sotto il terreno (o quello che c\'è) è più alto del ponte: alza il livello con ▲');
  }
  return null;
}
// ponte che finisce per aria sul tile (x, y), dello stesso tipo di strada
function openBridgeAt(x, y, path) {
  const t = inMap(x, y) && game.map[y][x], b = t && t.bridge && game.bridges.get(t.bridge.id);
  return b && b.open && !isTunnel(b) && bridgePath(b) === (path || 'road') && !RAMP.tips.has(b.id) && !bridgeKid(b) ? b : null;   // non se dalla punta parte già una curva alzata (elevated.js) o un ponte di lato
}
// clic con una strada in mano vicino alla punta di un ponte per aria (13/12, l'utente: "voglio riprendere da dove l'avevo
// lasciato e non va"): sotto la punta (deck false) o sul prato subito dopo la transenna vale come un clic sulla punta
function openBridgeTipNear(tile, path) {
  if (!tile || !inMap(tile.x, tile.y)) return null;
  const t = game.map[tile.y][tile.x];
  const tipOf = b => ({ x: b.x0 + DIRS[b.d].dx * (b.n - 1), y: b.y0 + DIRS[b.d].dy * (b.n - 1) });
  if (tile.deck === false && t.bridge) {
    const b = openBridgeAt(tile.x, tile.y, path), p = b && tipOf(b);
    if (p && p.x === tile.x && p.y === tile.y) return { x: p.x, y: p.y, deck: true };
  }
  if (t.path || t.bridge || t.building || t.ramp || t.air) return null;
  for (let d = 0; d < 4; d++) {
    const x = tile.x - DIRS[d].dx, y = tile.y - DIRS[d].dy, b = openBridgeAt(x, y, path);
    if (b && b.d === d) { const p = tipOf(b); if (p.x === x && p.y === y) return { x, y, deck: true }; }
  }
  return null;
}
// quanti livelli sopra la prima testa sta la punta
function openBridgeLift(b) { return b.e[b.n - 1] - bridgeRoot(b).e[0]; }   // (dalla prima testa a terra, anche dopo le curve)
// Continua il ponte b dalla punta fino al tile di indice m (lungo il ponte, dalla prima testa): con lift > 0 arriva a
// lift livelli sopra la prima testa (un livello per tile, su o giù) e resta per aria; con lift 0 scende fino a terra.
// Il piano è fatto come quello di un ponte che parte dall'ultimo tile che c'è (tiles[0], non si ridisegna: skip0),
// così l'anteprima lo disegna con le stesse funzioni.
// Dove tocca terra (14/12, l'utente: "il tratto a terra in poi non è un ponte, niente parapetti né transenna") il
// ponte finisce: quel tile (m del piano) è la seconda testa e i tile dopo fino al punto trascinato (tail) sono
// strada normale a terra. Con "A terra" scende SUBITO dalla punta e atterra al primo tile possibile; se lì non si
// può (strade sotto, acqua dopo...) prova più avanti, e all'ultimo come prima (testa dove finisce la linea).
// Con lift > 0 atterra solo se il terreno sale fino all'impalcato. forceK = tile d'atterraggio già scelto (costruzione).
function planBridgeExt(b, m, lift, forceK) {
  const path = bridgePath(b), net = PATHS[path].net, n0 = b.n, land = !(lift > 0);
  const tilesAll = [];
  for (let i = n0 - 1; i <= Math.max(m, n0 - 1); i++) { const [x, y] = bridgeTile(b, i); tilesAll.push({ x, y }); }
  const mk = () => ({ ok: false, kind: 'bridge', ext: b.id, d: b.d, path, skip0: true, open: !land, land, m, tiles: tilesAll, tail: [], n: 0, e: [], newE: [] });
  const plan = mk();
  [plan.x0, plan.y0] = bridgeTile(b, n0 - 1);
  const fail = (P, msg) => Object.assign(P, { msg });
  if (m < n0) return fail(plan, land ? TR('Trascina in avanti dalla punta del ponte: scende a terra dove lasci') : TR('Trascina in avanti dalla punta del ponte (▼ per scendere, ▲ per salire)'));
  if (tilesAll.some(p => !inMap(p.x, p.y))) return fail(plan, TR('Fuori dalla mappa'));
  const h = b.e[n0 - 1];
  // i tile dopo l'atterraggio diventano strada a terra: devono essere terraferma libera
  const groundOk = p => { const t = game.map[p.y][p.x]; return isBuildable(t) && !t.building && !t.bridge && !t.ramp && !t.air && (!t.path || netOf(t.path) === net); };
  // atterra sul tile di indice k (lungo il ponte): e = quote dei bordi dei tile nuovi fino alla testa
  const landAt = (k, e) => {
    const K = k - n0 + 1, P = mk();
    [P.x0, P.y0] = [plan.x0, plan.y0];
    P.land = true; P.open = false; P.m = k; P.tiles = tilesAll.slice(0, K + 1); P.tail = tilesAll.slice(K + 1);
    const Hd = headInfo(P.tiles[K], (b.d + 2) % 4, net);
    if (Hd.msg) return fail(P, Hd.msg);
    const cnt = K - 1;
    if (!e) {
      if (Math.abs(h - Hd.e) > cnt) return fail(P, TR('Per arrivare a terra da qui servono almeno {n} tile: allunga la discesa', { n: Math.abs(h - Hd.e) + 1 }));
      e = [];
      for (let j = 1; j <= cnt; j++) e.push(Math.max(Hd.e - (cnt - j), Math.min(Hd.e + (cnt - j), h)));
    } else if ((cnt ? e[cnt - 1] : h) !== Hd.e) return fail(P, TR('Qui il ponte non tocca terra'));
    else e = e.slice(0, cnt);
    P.e = [h, ...e]; P.newE = e; P.n = K;
    const bad = cnt > 0 ? bridgeDeckBad(P.tiles, 1, cnt, P.e) : null;
    if (bad) return fail(P, bad);
    if (P.tail.some(p => !groundOk(p))) return fail(P, TR('Dopo il ponte la strada non si può fare'));
    const ht = game.map[P.tiles[K].y][P.tiles[K].x];
    P.cost = cnt * bridgeTileCost(path) + (ht && !ht.path ? PATHS[path].cost : 0);
    return Object.assign(P, { ok: true, msg: '' });
  };
  if (land) {
    if (forceK != null) return landAt(forceK);
    let last = null;
    for (let k = n0; k <= m; k++) { const P = landAt(k); if (P.ok) return P; last = P; }
    return last;
  }
  const [vx, vy] = bridgeTile(b, m + 1);
  const K = m - n0 + 1, H = bridgeRoot(b).e[0] + lift, e = [];
  let cur = h;
  for (let j = 1; j <= K; j++) { cur += Math.sign(H - cur); e.push(cur); }
  // il terreno sale fino all'impalcato: lì il ponte tocca terra e finisce
  for (let k = n0; k <= m; k++) {
    if (forceK != null && k !== forceK) continue;
    const q = tilesAll[k - n0 + 1], t = game.map[q.y][q.x];
    if ((t.path && netOf(t.path) !== net) || t.bridge || t.building || !isBuildable(t) || t.elev !== (k === n0 ? h : e[k - n0 - 1]) || cornerHeights(q.x, q.y).some(c => c !== t.elev)) continue;   // (con la strada già messa: la costruzione fa prima i tile a terra)
    const P = landAt(k, e);
    if (P.ok) return P;
  }
  if (!inMap(vx, vy)) return fail(plan, TR('Fuori dalla mappa'));
  plan.e = [h, ...e]; plan.newE = e; plan.n = K + 1;
  const bad = bridgeDeckBad(plan.tiles, 1, K, plan.e);
  if (bad) return fail(plan, bad);
  plan.cost = K * bridgeTileCost(path);
  return Object.assign(plan, { ok: true, msg: '' });
}
function buildBridgeExt(plan) {
  const b = plan && game.bridges.get(plan.ext);
  if (!plan || !plan.ok || !b || !b.open) return { ok: false, msg: plan && plan.msg };
  if (!spend(plan.cost)) return { ok: false, msg: TR('Fondi insufficienti') };
  const n0 = b.n, K = plan.m - n0 + 1, decks = plan.land ? K - 1 : K;
  for (let i = 1; i <= decks; i++) {
    const p = plan.tiles[i], t = game.map[p.y][p.x];
    if (t.type === T.FOREST) t.type = T.GRASS;
    t.bridge = { id: b.id, i: n0 - 1 + i };
  }
  b.e.push(...plan.newE);
  if (plan.land) {   // arrivato a terra: la seconda testa, come un ponte normale
    const p = plan.tiles[K], t = game.map[p.y][p.x];
    if (t.field) { t.field = false; t.farm = null; game.fields--; }
    if (!t.path) { if (t.type === T.FOREST) t.type = T.GRASS; setPath(p.x, p.y, b.path || 'road'); if (PATHS[b.path || 'road'].net === 'road') game.roads++; else game.rails++; }
    b.n = plan.m; delete b.open;
  } else b.n = plan.m + 1;
  rebuildBridgeIndex();
  updateRoundabouts();
  game.pathVer = (game.pathVer || 0) + 1; game.elecVer = (game.elecVer || 0) + 1;
  return { ok: true, bridge: b };
}

// Ponte che parte di LATO dalla punta di b, verso d2, fino al tile m (contato dalla punta): stesse regole di
// planBridgeExt (lift > 0 resta per aria, 0 scende a terra). Il piano ha turn = { from, d2 }.
const TURN_PATHS = { road: 1, highway: 1 };
function planBridgeTurn(b, d2, m, lift, forceK) {
  const [tx, ty] = bridgeTile(b, b.n - 1), path = bridgePath(b);
  const vb = { id: null, kind: 'bridge', x0: tx, y0: ty, d: d2, n: 1, e: [b.e[b.n - 1]], open: true, path: b.path, from: b.id };
  const p = planBridgeExt(vb, Math.max(m, 0), lift, forceK);
  p.turn = { from: b.id, d2 }; p.lift = lift; p.mDrag = m;
  const fail = msg => Object.assign(p, { ok: false, msg });
  if (!TURN_PATHS[path]) return fail(TR('In mezzo al mare si gira solo con la strada e con l\'autostrada a una carreggiata'));
  if (d2 % 2 === b.d % 2) return fail(TR('Trascina di lato dalla punta del ponte per girare'));
  if (b.n >= 2 && b.e[b.n - 2] !== b.e[b.n - 1]) return fail(TR('Per girare la punta del ponte deve essere in piano: allungalo di un tile dritto'));
  if (m < 1) return fail(TR('Trascina di lato dalla punta del ponte per girare'));
  return p;
}
function buildBridgeTurn(plan) {
  const b = plan && plan.turn && game.bridges.get(plan.turn.from);
  if (!plan || !plan.ok || !b || !b.open || bridgeKid(b)) return { ok: false, msg: plan && plan.msg };
  if (game.money < plan.cost) return { ok: false, msg: TR('Fondi insufficienti') };
  const [tx, ty] = bridgeTile(b, b.n - 1);
  const nb = { id: game.nextBridgeId++, kind: 'bridge', x0: tx, y0: ty, d: plan.turn.d2, n: 1, e: [b.e[b.n - 1]], open: true, from: b.id };
  if (b.path) nb.path = b.path;
  game.bridges.set(nb.id, nb);
  rebuildBridgeIndex();
  const r = buildBridgeExt(planBridgeExt(nb, plan.mDrag, plan.lift || 0, plan.land ? plan.m : null));   // stesso punto d'atterraggio dell'anteprima
  if (!r.ok) { game.bridges.delete(nb.id); rebuildBridgeIndex(); }
  return r;
}

function planBridge(a, b, path, lift = 0) {   // lift = livelli sopra le teste che il ponte deve raggiungere (strada alzata con ▲)
  path = path || 'road';
  if (!b || (a.x === b.x && a.y === b.y)) return { ok: false, kind: 'bridge', tiles: [a], msg: TR("Ora clicca (o trascina) fino all'altra sponda") };
  let dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0;   // sempre dritto
  const n = Math.abs(dx + dy);
  const d = DIRS.findIndex(D => D.dx === Math.sign(dx) && D.dy === Math.sign(dy));
  const plan = linePlan('bridge', a, d, n);
  plan.path = path;
  const net = PATHS[path].net;
  const fail = msg => Object.assign(plan, { msg });
  if (plan.tiles.some(p => !inMap(p.x, p.y))) return fail(TR('Fuori dalla mappa'));
  if (n < 2) return fail(TR('Ponte troppo corto: serve almeno un tile in mezzo'));
  const A = headInfo(plan.tiles[0], d, net), B = headInfo(plan.tiles[n], (d + 2) % 4, net);
  if (A.msg || B.msg) return fail(A.msg || B.msg);
  for (let i = 1; i < n; i++) {
    const t = game.map[plan.tiles[i].y][plan.tiles[i].x];
    if (t.bridge) return fail(TR("C'è già un ponte o un tunnel"));
    if (t.air) return fail(TR("C'è già una strada alzata"));
    if (t.building && BUILDINGS[t.building.kind].w > 1) return fail(TR("Sotto il ponte c'è un edificio grande"));
  }
  const eA = A.e, eB = B.e;
  if (Math.abs(eA - eB) > n - 1) return fail(TR('Troppo dislivello tra le due sponde: allunga il ponte'));
  // quota minima sopra ogni tile: il terreno non deve bucare il ponte, sotto le auto e le case ci stanno
  const need = [];
  for (let i = 1; i < n; i++) {
    const p = plan.tiles[i], t = game.map[p.y][p.x];
    const top = Math.max(...cornerHeights(p.x, p.y));
    need[i] = t.building ? t.elev + buildingClear(t.building.kind) : top + (t.path ? BRIDGE.clearPath : 0);
  }
  for (let D = Math.max(eA, eB) + lift; D <= MAX_ELEV + 10 + lift; D++) {
    const e = [];
    for (let k = 0; k < n; k++) e.push(Math.min(D, eA + k, eB + (n - 1 - k)));
    let ok = true;
    for (let i = 1; i < n && ok; i++) if (Math.min(e[i - 1], e[i]) < need[i]) ok = false;
    if (!ok) continue;
    return Object.assign(plan, { e, ok: true, msg: '', cost: planCost(plan, bridgeTileCost(path)) });
  }
  // dove non ci sta: il primo tile troppo vicino alle teste per salire abbastanza
  return fail(TR('Il ponte non fa in tempo a salire sopra quello che c\'è sotto: allungalo di qualche tile'));
}

// Tunnel dall'entrata a, verso la collina in direzione d: dritto finché il terreno è più alto
function planTunnelDir(a, d, path = 'road') {
  const plan = linePlan('tunnel', a, d, 0);
  plan.path = path;
  const net = PATHS[path].net;
  const fail = msg => Object.assign(plan, { msg });
  const A = headInfo(a, d, net);
  if (A.msg) return fail(A.msg);
  const eA = A.e;
  let i = 1;
  for (;; i++) {
    const x = a.x + DIRS[d].dx * i, y = a.y + DIRS[d].dy * i;
    if (!inMap(x, y)) { Object.assign(plan, linePlan('tunnel', a, d, i - 1)); return fail(TR('La collina continua fino al bordo della mappa')); }
    const t = game.map[y][x];
    if (t.bridge) { Object.assign(plan, linePlan('tunnel', a, d, i)); return fail(TR("C'è già un ponte o un tunnel in mezzo")); }
    if (t.elev <= eA) break;      // qui il terreno torna giù: è l'uscita
  }
  Object.assign(plan, linePlan('tunnel', a, d, i), { d, path });
  if (i < 2) return fail(TR('Qui davanti non c\'è una collina'));
  const out = plan.tiles[i], B = headInfo(out, (d + 2) % 4, net);
  if (B.msg) return fail(TR("All'uscita: {m}", { m: B.msg.charAt(0).toLowerCase() + B.msg.slice(1) }));
  const eB = B.e;
  if (eA - eB > i - 1) return fail(TR("Dall'altra parte il terreno è troppo più basso"));
  const e = [];
  for (let k = 0; k < i; k++) e.push(Math.max(eB, eA - k));   // scende piano piano dentro la collina
  return Object.assign(plan, { e, ok: true, msg: '', cost: planCost(plan, TUNNEL.costPerTile) });
}

// Tunnel a partire dal tile a: prova le direzioni dove c'è una collina (prima quella scelta con R)
function planTunnel(a, prefer, path = 'road') {
  let firstFail = null;
  for (let k = 0; k < 4; k++) {
    const d = (prefer + k) % 4, nx = a.x + DIRS[d].dx, ny = a.y + DIRS[d].dy;
    if (!inMap(nx, ny) || game.map[ny][nx].elev <= game.map[a.y][a.x].elev) continue;
    const p = planTunnelDir(a, d, path);
    if (p.ok) return p;
    firstFail = firstFail || p;
  }
  return firstFail || { ok: false, kind: 'tunnel', tiles: [a], msg: TR('Mettilo ai piedi di una collina o di una montagna') };
}

// Costruisce il ponte o il tunnel progettato. opts.free = gratis, opts.main = fa parte della strada principale
function buildBridge(plan, opts) {
  opts = opts || {};
  if (!plan || !plan.ok) return { ok: false, msg: plan && plan.msg };
  if (!opts.free && !spend(plan.cost)) return { ok: false, msg: TR('Fondi insufficienti') };
  const b = { id: game.nextBridgeId++, kind: plan.kind || 'bridge', x0: plan.x0, y0: plan.y0, d: plan.d, n: plan.n, e: plan.e.slice() };
  if (plan.open) b.open = true;
  const heads = plan.open ? [0] : [0, b.n];
  if (opts.main) b.main = true;
  if (opts.main) b.path = opts.path || MAIN_PATH; else if (plan.path && plan.path !== 'road') b.path = plan.path;
  // binari: se una testa è già elettrificata (o è la via del tram) il ponte è uguale
  if (b.path && PATHS[b.path].net !== 'road') for (const i of heads) { const p = plan.tiles[i], q = game.map[p.y][p.x].path; if (q && PATHS[q].net === PATHS[b.path].net && PATHS[q].wire) b.path = q; }
  for (const i of heads) {   // le teste diventano strada se non lo sono già
    const p = plan.tiles[i], t = game.map[p.y][p.x];
    if (t.field) { t.field = false; t.farm = null; game.fields--; }
    if (!t.path) { if (t.type === T.FOREST) t.type = T.GRASS; setPath(p.x, p.y, b.path || 'road'); if (PATHS[b.path || 'road'].net === 'road') game.roads++; else game.rails++; if (opts.main) t.main = true; }
  }
  for (let i = 1; i < b.n; i++) {
    const p = plan.tiles[i], t = game.map[p.y][p.x];
    if (b.kind === 'bridge' && t.type === T.FOREST) t.type = T.GRASS;   // gli alberi sotto il ponte vengono tagliati
    t.bridge = { id: b.id, i };
  }
  game.bridges.set(b.id, b);
  rebuildBridgeIndex();
  updateRoundabouts();
  return { ok: true, bridge: b };
}

function removeBridge(b) {
  for (const k of bridgeKids(b).reverse()) removeBridge(k);   // via anche i ponti che partono di lato dalla punta
  if (b.open && typeof skyOnBridgeRemoved === 'function') skyOnBridgeRemoved(b);   // via anche le curve alzate attaccate alla punta
  for (let i = 1; i < b.n; i++) { const [x, y] = bridgeTile(b, i); game.map[y][x].bridge = null; }
  game.bridges.delete(b.id);
  rebuildBridgeIndex();
  if (typeof onBridgeRemoved === 'function') onBridgeRemoved(b);
}

function resetBridges() {
  game.bridges = new Map();
  game.nextBridgeId = 1;
  rebuildBridgeIndex();
}
