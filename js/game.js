// ---------- Stato e regole del gioco ----------
const game = {
  map: null,
  seed: 0,
  size: MAP_SIZES[0].size,
  maxElev: 0,
  money: START_MONEY,
  tool: 'hand',
  roads: 0,        // strade (asfalto + terra)
  rails: 0,        // binari
  fields: 0,       // campi coltivabili
  houses: 0,
  industries: 0,   // fattorie, magazzini...
  roundabouts: 0,
  hover: null,     // tile sotto il mouse { x, y }
  started: false,  // false finché non si crea o carica una mappa (all'avvio c'è solo il menu)
  dirty: false,    // ci sono modifiche non salvate
  saveId: null,    // salvataggio da cui viene la partita (per sovrascriverlo)
  pathKeys: new Set(), // tile con un percorso (y * size + x): così le rotonde si calcolano in fretta
  population: 0,   // abitanti in città
  entries: [],     // estremità della strada principale sul bordo: da qui arrivano le auto
  buildings: new Map(), // id -> edificio
  nextId: 1,
  fieldMode: null, // id della fattoria a cui si stanno assegnando i campi
  rotation: 0,     // rotazione (0-3) dei prossimi edifici
  pathDir: 1,      // direzione (0-3) della prossima strada a senso unico
  bridges: new Map(), // id -> ponte (vedi bridges.js)
  nextBridgeId: 1,
  bridgePlan: null,   // ponte che si sta trascinando (anteprima)
  levelTarget: null, // quota scelta dallo strumento Livella
  employed: 0,     // abitanti che lavorano
  base: null,      // terreno appena generato { type, elev } per salvare solo le differenze
};

function inMap(x, y) { return x >= 0 && y >= 0 && x < game.size && y < game.size; }
function elevAt(x, y) { return inMap(x, y) ? game.map[y][x].elev : 0; }

// ---------- Percorsi: strade, strade di terra, binari ----------
function pathAt(x, y) { return inMap(x, y) ? game.map[y][x].path : null; }
function netOf(p) { return p ? PATHS[p].net : null; }
function roadAt(x, y) { return netOf(pathAt(x, y)) === 'road'; }
// due tile hanno un percorso della stessa rete (strada con strada, binario con binario)
function sameNet(x, y, nx, ny) {
  const a = netOf(pathAt(x, y));
  return !!a && a === netOf(pathAt(nx, ny));
}

function setPath(x, y, p) {
  const t = game.map[y][x];
  t.path = p;
  game.pathVer = (game.pathVer || 0) + 1;   // gli incroci si ricalcolano (traffic.js)
  if (typeof elecChanged === 'function') elecChanged();   // i cavi della corrente sono sotto le strade
  if (p) { t.main = false; game.pathKeys.add(y * game.size + x); } // "principale" lo segna solo il generatore
  else {
    game.pathKeys.delete(y * game.size + x); t.rb = null; t.main = false; delete t.dir; delete t.cds;
    if (typeof roadWearReset === 'function') roadWearReset(x, y);   // la strada nuova che verrà parte da nuova (roadcare.js)
    if (typeof onRoadRemoved === 'function') onRoadRemoved(x, y);
    // una testa di ponte senza strada: il ponte non serve più
    if (typeof bridgesAtHead === 'function') for (const h of bridgesAtHead(x, y)) removeBridge(h.b);
  }
}

// ---------- Livellamento sotto le strade ----------
// Lungo una strada dritta, un "buco" di 1 o 2 tile tra due tile alla stessa quota viene
// riempito: il terreno sotto si alza e la strada resta in piano. Con 3 o più tile bassi
// non si riempie: la strada scende con una rampa, fa il tratto basso e risale.
function fillDips(x, y) {
  const filled = [];
  const same = (ax, ay) => inMap(ax, ay) && sameNet(x, y, ax, ay);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    for (const len of [3, 4]) {               // finestre di 3 (1 basso) e 4 tile (2 bassi)
      for (let k = -(len - 1); k <= 0; k++) {  // tutte le finestre che contengono (x, y)
        const tiles = [];
        for (let i = 0; i < len; i++) tiles.push([x + (k + i) * dx, y + (k + i) * dy]);
        if (!tiles.every(([tx, ty]) => same(tx, ty))) continue;
        const ends = [tiles[0], tiles[len - 1]].map(([tx, ty]) => game.map[ty][tx].elev);
        if (ends[0] !== ends[1]) continue;
        const mids = tiles.slice(1, -1);
        if (!mids.every(([tx, ty]) => game.map[ty][tx].elev < ends[0])) continue;
        // una strada del giocatore non alza mai la principale (si romperebbero le sue rampe); il generatore sì
        if (!game.map[y][x].main && mids.some(([tx, ty]) => game.map[ty][tx].main)) continue;
        for (const [tx, ty] of mids) { game.map[ty][tx].elev = ends[0]; filled.push([tx, ty]); }
      }
    }
  }
  return filled;
}

// ---------- Curva ai piedi di una salita ----------
// Una rampa sale solo dritta: se la strada gira proprio ai piedi di una salita (o subito dopo una
// discesa), il tile della curva resterebbe piatto e la salita staccata (segnalazione dell'utente:
// "collegare la strada a volte è complicato"). Allora il tile della curva sale di un livello (piccolo
// terrapieno) e la rampa si sposta sul tile dritto prima della curva. Si fa solo se poi tutto è
// collegato davvero, altrimenti si rimette com'era.
function liftCurves(x, y) {
  const lifted = [];
  for (const [qx, qy] of [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
    if (!inMap(qx, qy)) continue;
    const q = game.map[qy][qx];
    if (!q.path || q.main || q.bridge || q.building || q.rb || q.tunnel || q.elev <= 0 || q.elev >= MAX_ELEV) continue;
    if (rampDir(qx, qy) !== -1) continue;
    const ns = [];
    for (let d = 0; d < 4; d++) {
      const nx = qx + DIRS[d].dx, ny = qy + DIRS[d].dy;
      if (inMap(nx, ny) && game.map[ny][nx].path && sameNet(qx, qy, nx, ny)) ns.push(d);
    }
    if (ns.length !== 2 || (ns[0] + 2) % 4 === ns[1]) continue;      // solo una curva (due bracci ad angolo)
    const el = d => game.map[qy + DIRS[d].dy][qx + DIRS[d].dx].elev;
    const up = ns.find(d => el(d) === q.elev + 1), flat = ns.find(d => el(d) === q.elev);
    if (up == null || flat == null || roadLinked(qx, qy, up)) continue;
    const head = (hx, hy) => typeof bridgesAtHead === 'function' && bridgesAtHead(hx, hy).length > 0;   // teste di ponti e tunnel: non si toccano
    if (head(qx, qy) || ns.some(d => head(qx + DIRS[d].dx, qy + DIRS[d].dy))) continue;
    q.elev++;
    if (roadLinked(qx, qy, up) && roadLinked(qx, qy, flat)) { lifted.push([qx, qy]); if (q.elev > game.maxElev) game.maxElev = q.elev; }
    else q.elev--;
  }
  return lifted;
}

// ---------- Strada che arriva su un'altra di un livello più in basso o più in alto ----------
// 21/12 (prova di gioco del tutorial): una strada nuova accanto alla strada principale ma su un terreno più alto di un
// livello non si collegava (la principale non fa mai rampe per le strade laterali, e una strada dritta neanche: ai lati
// ha la strada allo stesso livello), e le case restavano "non collegate". Allora il tile della strada nuova scende (o
// sale) di un livello alla quota della strada a cui arriva: diventa lui la rampa. Si fa solo se poi è collegato davvero
// e nessun collegamento di prima si rompe, altrimenti si rimette com'era.
function matchJunction(x, y) {
  const t = game.map[y][x];
  if (!t.path || t.main || t.bridge || t.building || t.rb || t.ramp || t.air || (PATHS[t.path] && PATHS[t.path].pair)) return false;
  if (typeof bridgesAtHead === 'function' && bridgesAtHead(x, y).length) return false;   // teste di ponti e tunnel: non si toccano
  if (typeof bridgeOver === 'function' && bridgeOver(t)) return false;   // sotto un ponte: la quota resta com'è
  const links = () => {   // collegamenti tra percorsi nei dintorni (5x5)
    const L = new Set();
    for (let yy = y - 2; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + 2; xx++) {
      if (!inMap(xx, yy) || !game.map[yy][xx].path) continue;
      for (const d of [1, 2]) { const nx = xx + DIRS[d].dx, ny = yy + DIRS[d].dy; if (inMap(nx, ny) && game.map[ny][nx].path && roadLinked(xx, yy, d)) L.add(xx + ',' + yy + ',' + d); }
    }
    return L;
  };
  for (let d = 0; d < 4; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (!inMap(nx, ny)) continue;
    const n = game.map[ny][nx];
    if (!n.path || !sameNet(x, y, nx, ny) || roadLinked(x, y, d)) continue;
    if (rampDir(nx, ny) !== -1 || Math.abs(n.elev - t.elev) !== 1) continue;   // solo verso una strada piana a un livello di distanza
    if (n.elev < 1 || n.elev >= MAX_ELEV) continue;
    const before = links(), e0 = t.elev;
    t.elev = n.elev;
    const after = links();
    if (roadLinked(x, y, d) && [...before].every(k => after.has(k))) {
      if (t.elev > game.maxElev) game.maxElev = t.elev;
      game.terrVer = (game.terrVer || 0) + 1;
      return true;
    }
    t.elev = e0;
  }
  return false;
}

// ---------- Salita spezzata da una strada nuova ----------
// 22/12 (prova delle colline: strade, binari, viali trascinati a caso sulle mappe vere): una strada che passa di traverso
// ai piedi di una salita, o accanto a una strada in salita, spiana la rampa (una rampa non può avere strade di lato alla
// stessa quota) e la strada di prima si stacca: succedeva in una linea su dieci. Dopo aver costruito la linea, per ogni
// collegamento perso (e per i tile della linea nuova che non si collegano tra loro) si prova ad alzare di un livello il
// tile basso o ad abbassare quello alto: l'incrocio resta in piano e la rampa si sposta sul tile dopo. Si tiene solo se
// il collegamento torna e non se ne perde nessun altro, altrimenti si rimette com'era.
function roadLinkSet(x0, y0, x1, y1) {
  const L = new Set(), N = game.size;
  for (let y = Math.max(0, y0); y <= Math.min(N - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(N - 1, x1); x++) {
    if (!game.map[y][x].path) continue;
    for (const d of [1, 2]) { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy; if (inMap(nx, ny) && game.map[ny][nx].path && roadLinked(x, y, d)) L.add((y * N + x) * 4 + d); }
  }
  return L;
}
function relinkRoads(box, before, want = []) {
  const N = game.size, [x0, y0, x1, y1] = box, fixed = [];
  const ends = k => { const d = k % 4, i = (k - d) / 4, x = i % N, y = (i - x) / N; return [x, y, x + DIRS[d].dx, y + DIRS[d].dy]; };
  const alive = k => { const [x, y, nx, ny] = ends(k); return inMap(nx, ny) && game.map[y][x].path && game.map[ny][nx].path && sameNet(x, y, nx, ny); };
  const movable = (x, y, de) => {
    const t = game.map[y][x];
    if (!t.path || t.main || t.bridge || t.building || t.rb || t.ramp || t.air) return false;
    if (t.elev + de < 1 || t.elev + de > MAX_ELEV) return false;
    if (typeof bridgesAtHead === 'function' && bridgesAtHead(x, y).length) return false;   // teste di ponti e tunnel
    return true;
  };
  // viale e autostrada a carreggiate: il tile si sposta insieme a quello della fila accanto (stessa quota)
  const group = (x, y) => {
    const t = game.map[y][x], g = [[x, y]];
    if (PATHS[t.path] && PATHS[t.path].pair && typeof pairedSide === 'function')
      for (let d = 0; d < 4; d++) if (pairedSide(x, y, d)) { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy; if (game.map[ny][nx].elev === t.elev) g.push([nx, ny]); }
    return g;
  };
  const targets = [...before, ...want];
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const k of targets) {
      const cur = roadLinkSet(x0, y0, x1, y1);
      if (cur.has(k) || !alive(k)) continue;
      const [ax, ay, bx, by] = ends(k), ea = game.map[ay][ax].elev, eb = game.map[by][bx].elev;
      if (Math.abs(ea - eb) !== 1) continue;
      const [lx, ly, hx, hy] = ea < eb ? [ax, ay, bx, by] : [bx, by, ax, ay];
      for (const [qx, qy, de] of [[lx, ly, 1], [hx, hy, -1]]) {
        const g = group(qx, qy);
        if (!g.every(([gx, gy]) => movable(gx, gy, de))) continue;
        for (const [gx, gy] of g) game.map[gy][gx].elev += de;
        const after = roadLinkSet(x0, y0, x1, y1);
        if (after.has(k) && [...cur].every(j => after.has(j))) {
          for (const [gx, gy] of g) { fixed.push([gx, gy]); if (game.map[gy][gx].elev > game.maxElev) game.maxElev = game.map[gy][gx].elev; }
          changed = true; break;
        }
        for (const [gx, gy] of g) game.map[gy][gx].elev -= de;
      }
    }
    if (!changed) break;
  }
  if (fixed.length) game.terrVer = (game.terrVer || 0) + 1;
  return fixed;
}

// ---------- Direzioni, angoli e rampe ----------
// Direzioni dei vicini: 0 = NE (y-1), 1 = SE (x+1), 2 = SW (y+1), 3 = NW (x-1)
const DIRS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
// Angoli del rombo in coordinate (u, v) dentro al tile: 0 = N (in alto), 1 = E, 2 = S, 3 = W
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0]]; // angoli sul lato verso ogni direzione
function cornerIndex(u, v) { return u === 0 ? (v === 0 ? 0 : 3) : (v === 0 ? 1 : 2); }

// Un percorso diventa rampa verso la direzione d se:
//  - il vicino in direzione d è della stessa rete e più alto di 1 livello (e c'è solo un vicino così)
//  - ai lati non ci sono percorsi della stessa rete allo stesso livello (la rampa sale dritta)
// Restituisce la direzione (0-3) oppure -1 se il tile è piatto.
function rampDir(x, y) {
  const t = game.map[y][x];
  if (!t.path) return -1;
  if (t.rb) return t.rb.low ? t.rb.slope : -1; // nelle rotonde decide la rotonda
  const e = t.elev;
  // La strada principale decide le sue rampe guardando solo se stessa: una strada collegata di lato
  // (o un'altra strada accanto alla salita) non deve mai spianarla o romperla (segnalazione dell'utente:
  // collegando una strada prima di una salita o dopo una discesa la principale si spezzava).
  const same0 = t.main ? (nx, ny) => inMap(nx, ny) && game.map[ny][nx].main && sameNet(x, y, nx, ny) : (nx, ny) => sameNet(x, y, nx, ny);
  // viale e autostrada a carreggiate: la fila accanto (che va al contrario) non conta, ogni fila fa le sue rampe
  const pair = PATHS[t.path] && PATHS[t.path].pair && typeof pairedSide === 'function';
  const same = (nx, ny) => same0(nx, ny) && !(pair && pairedSide(x, y, DIRS.findIndex(D => D.dx === nx - x && D.dy === ny - y)));
  let dir = -1;
  for (let i = 0; i < 4; i++) {
    const nx = x + DIRS[i].dx, ny = y + DIRS[i].dy;
    if (same(nx, ny) && game.map[ny][nx].elev === e + 1) {
      if (dir !== -1) return -1;
      dir = i;
    }
  }
  if (dir === -1) return -1;
  // 22/12: una strada di lato alla stessa quota spiana la rampa (è un incrocio), TRANNE se sale anche lei verso dir: due
  // strade una accanto all'altra (o una strada accanto alla principale) salgono insieme come una strada larga. Si guarda
  // tutta la fila di lato: basta uno che non sale (o che non continua dietro: una strada di traverso ai piedi della salita
  // non è una salita), o una fila più larga di RAMP_STRIP, e nessuno fa la rampa; tra le due file di un viale non si passa.
  // Così tutti i tile della fila decidono uguale. Prima le due strade restavano piatte tutte e due e si staccavano.
  let wide = 1;
  for (const side of [(dir + 1) % 4, (dir + 3) % 4]) {
    let sx = x, sy = y;
    for (let k = 0; k < RAMP_STRIP; k++) {
      const nx = sx + DIRS[side].dx, ny = sy + DIRS[side].dy;
      if (!(k ? sameNet(sx, sy, nx, ny) && !(typeof pairedSide === 'function' && pairedSide(sx, sy, side)) : same(nx, ny)) || game.map[ny][nx].elev !== e) break;
      if (!rampClimbs(nx, ny, dir, e)) return -1;
      wide++; sx = nx; sy = ny;
    }
  }
  if (wide > 1 && (wide > RAMP_STRIP || !rampBack(x, y, dir))) return -1;
  return dir;
}
const RAMP_STRIP = 6;
// dietro (dalla parte opposta alla salita) c'è un percorso della stessa rete: il tile fa parte di una strada che sale
function rampBack(x, y, dir) { const b = (dir + 2) % 4; return sameNet(x, y, x + DIRS[b].dx, y + DIRS[b].dy); }
// il tile (x, y), alla quota e, sale verso dir (lì il suo solo vicino della stessa rete più alto di un livello, e dietro
// la strada continua)
function rampClimbs(x, y, dir, e) {
  const t = game.map[y][x];
  if (t.rb || !rampBack(x, y, dir)) return false;
  let up = -1;
  for (let i = 0; i < 4; i++) {
    const nx = x + DIRS[i].dx, ny = y + DIRS[i].dy;
    if (!sameNet(x, y, nx, ny) || (t.main && !game.map[ny][nx].main) || game.map[ny][nx].elev !== e + 1) continue;
    if (up !== -1) return false;
    up = i;
  }
  return up === dir;
}

// Altezza (in livelli) dei 4 angoli del tile: uguali se piatto, due alzati di 1 se è una rampa.
// Una strada piana accanto alla parte inclinata di una rotonda "si piega": gli angoli
// in comune seguono la rotonda, così si collega anche di lato senza aggiungere terreno.
function cornerHeights(x, y) {
  if (!inMap(x, y)) return [0, 0, 0, 0];
  const t = game.map[y][x], e = t.elev;
  const h = [e, e, e, e];
  const d = rampDir(x, y);
  if (d >= 0) {
    const { dx, dy } = DIRS[d];
    for (let i = 0; i < 4; i++) {
      const [u, v] = CORNERS[i];
      if ((dx === 1 && u === 1) || (dx === -1 && u === 0) || (dy === 1 && v === 1) || (dy === -1 && v === 0)) h[i] = e + 1;
    }
    return h;
  }
  if (t.path && !t.rb) {
    for (let i = 0; i < 4; i++) {
      const { dx, dy } = DIRS[i], nx = x + dx, ny = y + dy;
      if (!inMap(nx, ny) || !sameNet(x, y, nx, ny)) continue;
      const n = game.map[ny][nx];
      if (!n.rb || !n.rb.low) continue;
      const nh = cornerHeights(nx, ny); // è una rotonda: non torna qui
      for (const k of EDGES[i]) {
        const [u, v] = CORNERS[k];
        const hv = nh[cornerIndex(u - dx, v - dy)];
        if (Math.abs(hv - e) <= 1) h[k] = hv;
      }
    }
  }
  return h;
}

// Altezza dell'angolo k del tile (x, y) vista dal vicino in direzione d
function neighborCornerHeight(x, y, d, k) {
  const { dx, dy } = DIRS[d];
  const [u, v] = CORNERS[k];
  return cornerHeights(x + dx, y + dy)[cornerIndex(u - dx, v - dy)];
}

// Due percorsi vicini sono collegati se sono della stessa rete e il bordo in comune
// ha la stessa altezza (stesso livello, rampa o strada piegata)
// Durante un passo della simulazione strade e terreno non cambiano: i collegamenti chiesti mille volte dal calcolo dei
// percorsi si ricordano (LINK_MEMO, svuotata a ogni passo da simUpdate; 02/12, era un quarto del tempo della simulazione)
let LINK_MEMO = null;
function roadLinked(x, y, d) {
  if (LINK_MEMO) {
    const k = ((y * game.size + x) << 2) | d, m = LINK_MEMO.get(k);
    if (m !== undefined) return m;
    const r = roadLinked0(x, y, d); LINK_MEMO.set(k, r); return r;
  }
  return roadLinked0(x, y, d);
}
function roadLinked0(x, y, d) {
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  if (!sameNet(x, y, nx, ny)) return false;
  const h = cornerHeights(x, y);
  for (const k of EDGES[d]) if (h[k] !== neighborCornerHeight(x, y, d, k)) return false;
  return true;
}

// Punto più alto del tile (serve per capire cosa c'è sotto il mouse). Con withBuildings conta
// anche l'altezza degli edifici: serve per cliccarli con la Mano o la ruspa, ma quando si
// costruisce si devono poter scegliere anche i tile dietro un edificio.
function topHeightPx(x, y, withBuildings) {
  const t = game.map[y][x];
  const tb = t.building;
  const b = withBuildings && tb ? (tb.kind === 'house' && tb.hlevel >= 3 && typeof apartmentHeightPx === 'function' ? apartmentHeightPx(tb.hlevel === 3 ? 3 : 6) : tb.kind === 'condoLux' && tb.look === 1 ? 60 : (tb.kind === 'house' && tb.look) || tb.kind === 'houseTown' ? 34 : BUILDINGS[tb.kind].height) : 0;
  const over = withBuildings && bridgeOver(t);
  const deck = over ? Math.max(...over.e) * STEP + 3 : 0;
  return Math.max(Math.max(...cornerHeights(x, y)) * STEP + b, deck);
}

// ---------- Rotonde ----------
// Un quadrato 2x2 di strade asfaltate diventa una rotonda. Può essere in piano oppure su un
// gradino (2 tile sopra e 2 sotto, dislivello di 1): in quel caso i 2 tile bassi sono inclinati.
// Restituisce -1 se in piano, la direzione della salita (0-3) se sul gradino, null se non va bene.
function roundaboutSlope(x, y) {
  const a = game.map[y][x].elev, b = game.map[y][x + 1].elev;       // fila dietro (y)
  const c = game.map[y + 1][x].elev, d = game.map[y + 1][x + 1].elev; // fila davanti (y+1)
  if (a === b && b === c && c === d) return -1;
  if (a === c && b === d && b === a + 1) return 1; // sale verso +x (SE)
  if (a === c && b === d && a === b + 1) return 3; // sale verso -x (NW)
  if (a === b && c === d && c === a + 1) return 2; // sale verso +y (SW)
  if (a === b && c === d && a === c + 1) return 0; // sale verso -y (NE)
  return null;
}

// Ricalcola le rotonde (da chiamare quando cambia un percorso).
// Ogni tile di una rotonda riceve t.rb = { ax, ay, slope, low }: angolo del quadrato,
// direzione della salita (-1 se in piano) e se è uno dei tile bassi (inclinati).
// Rotonde tolte (richiesta dell'utente): un 2x2 di strade resta un incrocio normale. Il codice
// resta: con ROUNDABOUTS = true tornano (anche nei salvataggi, si ricalcolano dalle strade).
const ROUNDABOUTS = false;
function updateRoundabouts() {
  const N = game.size;
  const keys = [...game.pathKeys].sort((a, b) => a - b);
  for (const k of keys) game.map[(k / N) | 0][k % N].rb = null;
  let count = 0;
  if (!ROUNDABOUTS) { game.roundabouts = 0; return; }
  for (const k of keys) {
    const x = k % N, y = (k / N) | 0;
    if (x >= N - 1 || y >= N - 1) continue;
    const tiles = [game.map[y][x], game.map[y][x + 1], game.map[y + 1][x], game.map[y + 1][x + 1]];
    if (tiles.some(t => t.path !== 'road' || t.rb)) continue;
    const slope = roundaboutSlope(x, y);
    if (slope === null) continue;
    const low = Math.min(...tiles.map(t => t.elev));
    for (const t of tiles) t.rb = { ax: x, ay: y, slope, low: slope >= 0 && t.elev === low };
    count++;
  }
  game.roundabouts = count;
}

function sameRoundabout(x, y, nx, ny) {
  if (!inMap(x, y) || !inMap(nx, ny)) return false;
  const a = game.map[y][x].rb, b = game.map[ny][nx].rb;
  return !!a && !!b && a.ax === b.ax && a.ay === b.ay;
}

// ---------- Edifici ----------
// Un edificio occupa w x h tile a partire dall'angolo (ax, ay) verso +x e +y.
// Tutti i tile occupati puntano allo stesso oggetto { kind, variant, ax, ay }.
function houseVariant(x, y) { return Math.floor(hash(x, y, 3) * 3); }

// Nome dell'edificio: quello scelto dal giocatore o quello del tipo
// Nome: quello scelto dal giocatore, altrimenti il tipo con il numero (il primo senza: "Fattoria", "Fattoria 2", ...)
function buildingName(b) { return b.name || BUILDINGS[b.kind].name + (b.num > 1 ? ' ' + b.num : ''); }
// Numero libero più basso per un tipo di edificio (demolendo il 2, il prossimo riprende il 2)
function nextBuildingNum(kind) {
  const used = new Set();
  for (const o of game.buildings.values()) if (o.kind === kind && o.num) used.add(o.num);
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

function buildingAt(x, y) { return inMap(x, y) ? game.map[y][x].building : null; }

// distanza (in tile) di un punto dall'impronta di un edificio
function distToBuilding(b, x, y) {
  const d = dimsOf(b);
  const dx = Math.max(b.ax - x, 0, x - (b.ax + d.w - 1));
  const dy = Math.max(b.ay - y, 0, y - (b.ay + d.h - 1));
  return Math.max(dx, dy);
}

// distanza tra un edificio e una casa misurata tra i tile più vicini (prima dal tile d'angolo dietro della casa:
// i condomini 3x3 e le case 2x2 restavano fuori dal raggio di lavoro, negozi, polizia, parchi... dalla parte davanti)
function distHome(b, h) {
  const d = dimsOf(b), e = dimsOf(h);
  const dx = Math.max(b.ax - (h.ax + e.w - 1), 0, h.ax - (b.ax + d.w - 1));
  const dy = Math.max(b.ay - (h.ay + e.h - 1), 0, h.ay - (b.ay + d.h - 1));
  return Math.max(dx, dy);
}

// ---- elenco delle case con una griglia (0.60.0) ----
// Negozi, palazzi con bottega e altri chiedono "le case entro N tile": prima ognuno guardava tutti gli edifici della
// città (e lo rifacevano tutti insieme ogni 5 secondi: uno scatto di 25-35 ms nelle città grandi). L'elenco delle case
// si controlla una volta per passo di simulazione (somma di controllo: id, posto, rotazione); `ver` cambia solo quando
// le case cambiano davvero, e chi ricorda le case vicine le rifà solo allora.
const HOMES_IX = { map: null, t: -1, size: -1, stamp: 0, ver: 0, list: [], grid: [], cell: 16, gw: 1 };
function homesIndex() {
  const H = HOMES_IX, t = game.simT || 0;
  if (H.map === game.map && H.t === t && H.size === game.buildings.size) return H;
  let sum = 0; const list = [];
  for (const h of game.buildings.values()) if (isHome(h)) { list.push(h); sum = (Math.imul(sum, 0x9E3779B1) + h.id * 73 + h.ax * 8191 + h.ay * 131 + (h.rot || 0)) | 0; }
  H.t = t; H.size = game.buildings.size;
  if (H.map === game.map && H.stamp === sum && H.list.length === list.length) return H;
  H.map = game.map; H.stamp = sum; H.list = list; H.ver++;
  const C = H.cell, gw = H.gw = Math.max(1, Math.ceil(game.size / C)), grid = H.grid = new Array(gw * gw);
  for (const h of list) { const k = Math.min(gw - 1, (h.ay / C) | 0) * gw + Math.min(gw - 1, (h.ax / C) | 0); (grid[k] || (grid[k] = [])).push(h); }
  return H;
}
// le case entro `radius` tile da b (distanza tra i tile più vicini, distHome)
function homesWithin(b, radius) {
  const H = homesIndex(), C = H.cell, gw = H.gw, d = dimsOf(b), M = 4;   // M: una casa è ancorata al suo tile dietro e arriva fino a 3 tile più avanti
  const cx0 = Math.max(0, Math.floor((b.ax - radius - M) / C)), cx1 = Math.min(gw - 1, Math.floor((b.ax + d.w - 1 + radius) / C));
  const cy0 = Math.max(0, Math.floor((b.ay - radius - M) / C)), cy1 = Math.min(gw - 1, Math.floor((b.ay + d.h - 1 + radius) / C));
  const out = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const L = H.grid[cy * gw + cx];
    if (L) for (let i = 0; i < L.length; i++) if (distHome(b, L[i]) <= radius) out.push(L[i]);
  }
  return out;
}

// Fattoria a cui assegnare un campo in (x, y): quella in modalità campi, altrimenti la più vicina
function farmForField(x, y) {
  const fm = game.fieldMode && game.buildings.get(game.fieldMode);
  if (fm) return distToBuilding(fm, x, y) <= FARM.fieldRadius ? fm : null;
  let best = null, bd = Infinity;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'farm') continue;
    const d = distToBuilding(b, x, y);
    if (d <= FARM.fieldRadius && d < bd) { best = b; bd = d; }
  }
  return best;
}

function farmFieldCount(farm) {
  let n = 0;
  const R = FARM.fieldRadius, d = BUILDINGS.farm;
  for (let y = farm.ay - R; y < farm.ay + d.h + R; y++)
    for (let x = farm.ax - R; x < farm.ax + d.w + R; x++)
      if (inMap(x, y) && game.map[y][x].field && game.map[y][x].farm === farm.id) n++;
  return n;
}

// ---------- Allevamento ----------
// Mucche, polli e maiali vogliono l'erba; le pecore stanno anche in montagna e sulla sabbia
function grassyFootprint(x, y) { return footprint('livestock', x, y).every(p => inMap(p.x, p.y) && !isMountain(game.map[p.y][p.x]) && game.map[p.y][p.x].type !== T.SAND); }
function defaultAnimal(x, y) { return grassyFootprint(x, y) ? 'cowFarm' : 'sheepFarm'; }
function animalAllowed(b, a) { return !LIVESTOCK[a].grass || grassyFootprint(b.ax, b.ay); }
function setAnimal(b, a) {
  if (!LIVESTOCK[a] || !animalAllowed(b, a)) return false;
  if (b.animal === a) return true;
  b.animal = a; b.growth = 0; b.status = '';
  b.dests = b.dests.filter(id => { const d = game.buildings.get(id); return d && DEST_KINDS[a].includes(d.kind); });
  return true;
}

// Aspetto del prossimo parco di quel tipo: deciso prima, così l'anteprima mostra proprio quello che si
// costruisce (richiesta dell'utente: prima l'anteprima ne faceva vedere uno e poi ne metteva un altro)
function nextParkVariant(kind) {
  if (!game.parkNext) game.parkNext = {};
  if (game.parkNext[kind] == null) game.parkNext[kind] = Math.floor(Math.random() * variantsOf(kind));
  return game.parkNext[kind];
}
// aspetto di un edificio nuovo (anche quello finto dell'anteprima)
function buildVariant(kind, x, y) { return BUILDINGS[kind].green ? nextParkVariant(kind) : houseVariant(x, y); }
// Dati iniziali di un edificio appena costruito
// strumento che costruisce una casa (piccola, media o condominio): il suo livello, altrimenti 0
function houseToolLevel(tool) { return tool === 'house' ? 1 : (BUILDINGS[tool] && BUILDINGS[tool].houseLevel) || 0; }
// aspetto della prossima casa di quel tipo (come i parchi: deciso prima, l'anteprima mostra quello che si costruisce)
function nextLook(kind) {
  if (!HOME_LOOKS[kind]) return undefined;
  if (!game.lookNext) game.lookNext = {};
  if (game.lookNext[kind] == null) game.lookNext[kind] = Math.floor(Math.random() * HOME_LOOKS[kind]);
  return game.lookNext[kind];
}
function newBuilding(kind, x, y) {
  const hl = houseToolLevel(kind);
  const b = { id: game.nextId++, kind, variant: buildVariant(kind, x, y), ax: x, ay: y, rot: game.rotation || 0 };
  if (hl) { b.kind = kind = 'house'; b.hlevel = hl; b.variant = buildVariant('house', x, y); }
  if (kind === 'busStop' && typeof busStopRotation === 'function') b.rot = busStopRotation(x, y, b.rot);
  if (kind === 'metroStation' && typeof metroStationRot === 'function') b.rot = metroStationRot(x, y, b.rot);   // 2x1: si gira di mezzo giro se la strada è dietro (stessa impronta, metro.js)
  if (kind === 'tramStop' && typeof busStopRotation === 'function') b.rot = busStopRotation(x, y, b.rot, 'tram');   // la pensilina guarda i binari del tram   // la pensilina guarda la strada
  if (BUILDINGS[kind].green) { const N = variantsOf(kind); game.parkNext[kind] = (b.variant + 1 + Math.floor(Math.random() * (N - 1))) % N; }   // il prossimo parco avrà un aspetto diverso
  if (isHome(b)) { b.residents = 0; b.incoming = 0; }
  if (kind === 'apartments' || kind === 'condoPop' || kind === 'condoLux') b.hlevel = 4;
  if (kind === 'houseMid') b.hlevel = 2;
  if (HOME_LOOKS[kind]) {   // aspetto scelto prima; il prossimo sarà diverso
    b.look = nextLook(kind);
    const n = HOME_LOOKS[kind];
    game.lookNext[kind] = (b.look + 1 + Math.floor(Math.random() * (n - 1))) % n;
  }
  if (BIGGER.has(kind)) b.big = true;   // 3x4 / 3x3; senza `big` (salvataggi di prima) restano 2x2   // 3x4 (02/12); i depositi senza `big` dei salvataggi di prima restano 2x2
  // 20/12 (partite del bot): il grano non si vende al supermercato e all'inizio la fabbrica è bloccata: chi segue il
  // tutorial metteva la fattoria accanto al supermercato e non vendeva niente. Finché la fabbrica è da sbloccare si
  // parte con le carote (si vendono subito); poi col grano come prima.
  if (kind === 'farm') { b.crop = typeof toolLocked === 'function' && toolLocked('factory') && !cropLocked('carrot') ? 'carrot' : 'wheat'; b.growth = 0; b.fields = 0; }
  if (kind === 'livestock') { b.animal = defaultAnimal(x, y); b.growth = 0; }
  return initEconomy(b);
}

// ---------- Rotazione ed entrata ----------
// Gli edifici 2x2 si disegnano in un riquadro (u, v da 0 a 2); rot (0-3) lo gira di 90° alla volta.
// Gli edifici 3x3 (università) usano un riquadro da 0 a 3: per loro ROT_SIZE = 3 (withRotSize), così
// rotUV, rotBox, drawDoor, groundRect e drawParts2 girano attorno al centro giusto.
// Edifici rettangolari (cimitero 3x4, 02/12): riquadro W x H; girato di 90° diventa H x W (ROT_H).
let ROT_SIZE = 2, ROT_H = null;
function rotUV(u, v, r) {
  const W = ROT_SIZE, H = ROT_H ?? ROT_SIZE;
  switch (r & 3) {
    case 0: return [u, v];
    case 1: return [H - v, u];
    case 2: return [W - u, H - v];
    default: return [v, W - u];
  }
}
function withRotSize(S, fn) { const old = ROT_SIZE, oh = ROT_H; ROT_SIZE = S; ROT_H = null; try { return fn(); } finally { ROT_SIZE = old; ROT_H = oh; } }
function withRotRect(W, H, fn) { const old = ROT_SIZE, oh = ROT_H; ROT_SIZE = W; ROT_H = H; try { return fn(); } finally { ROT_SIZE = old; ROT_H = oh; } }
// Dimensioni dell'impronta di un edificio (o di uno strumento con la rotazione r): i rettangolari girati di 90° scambiano w e h
// edifici ingranditi: quelli dei salvataggi di prima (`small`) restano com'erano (2x2, l'ospedale 3x3)
const BIGGER = new Set(['busDepot', 'fireStation', 'coalPlant', 'hospital', 'metroStation']);
const smallDim = b => b.kind === 'hospital' ? 3 : b.kind === 'metroStation' ? 1 : 2;   // stazione della metro 1x1 di prima (0.56.0: ora 2x1)
// (13/12: si chiede migliaia di volte a fotogramma e a passo; il risultato è un oggetto già pronto per ogni grandezza,
// non uno nuovo ogni volta. NON si modifica: è congelato.)
const DIMS_MEMO = [];
function dimsWH(w, h) { const k = w * 32 + h; return DIMS_MEMO[k] || (DIMS_MEMO[k] = Object.freeze({ w, h })); }
function dimsOf(kind, r) {
  if (typeof kind === 'object') { if (kind.small) { const s = smallDim(kind); return dimsWH(s, s); } r = kind.rot || 0; kind = kind.kind; }   // small = deposito dei bus 2x2 di prima
  const d = BUILDINGS[kind];
  if ((r & 1) && d.w !== d.h) return d._dmR || (d._dmR = dimsWH(d.h, d.w));
  return d._dm || (d._dm = dimsWH(d.w, d.h));   // (0.60.0) l'oggetto pronto sta nella definizione: si chiede milioni di volte
}

// Fattoria e magazzino hanno una sola entrata: il tile dell'impronta da cui si entra e il tile
// fuori (dove deve esserci la strada). Senza rotazione l'entrata è davanti a sinistra.
function entranceOf(b) { return entrancesOf(b)[0] || null; }
// Tutte le entrate: una sola di solito; il supermercato (`wide`) si collega da tutte e due le caselle
// del lato davanti (richiesta dell'utente)
function entrancesOf(b) {
  const def = BUILDINGS[b.kind];
  if (def.w === 1 || def.anySide) return [];   // senza entrata: va bene una strada su qualsiasi lato
  const out = [], S = b.small ? smallDim(b) : def.w, H = b.small ? smallDim(b) : def.h;   // 3x3 e 3x4: entrata al centro del lato davanti
  withRotRect(S, H, () => {
    for (const u of def.ents || (def.wide ? [0.5, 1.5] : S === 3 || S === 4 ? [1.5] : [0.5])) {
      const inn = rotUV(u, H - 0.5, b.rot || 0), o = rotUV(u, H + 0.5, b.rot || 0);
      const x = b.ax + Math.floor(inn[0]), y = b.ay + Math.floor(inn[1]);
      const rx = b.ax + Math.floor(o[0]), ry = b.ay + Math.floor(o[1]);
      out.push({ x, y, rx, ry, d: DIRS.findIndex(D => D.dx === rx - x && D.dy === ry - y) });
    }
  });
  return out;
}

// Porto: le due caselle d'acqua dietro (lato opposto all'entrata) dove attraccano le navi
function dockTiles(b) {
  const out = [], D = BUILDINGS[b.kind] || {}, W = D.w || 2, H = D.h || 2;
  const go = () => { for (let k = 0; k < W; k++) {
    const p = rotUV(k + 0.5, -0.5, b.rot || 0), x = b.ax + Math.floor(p[0]), y = b.ay + Math.floor(p[1]);
    if (inMap(x, y) && game.map[y][x].type === T.WATER && !game.map[y][x].building) out.push([x, y]);
  } };
  if (W === 2 && H === 2) go(); else withRotRect(W, H, go);   // centrale idroelettrica 3x2 (energy.js)
  return out;
}

function footprint(kind, ax, ay, rot = game.rotation || 0) {
  const b = dimsOf(kind, rot), out = [];
  for (let y = ay; y < ay + b.h; y++) for (let x = ax; x < ax + b.w; x++) out.push({ x, y });
  return out;
}

// Dove si può costruire: tutto tranne l'acqua (anche in montagna, su roccia e neve)
function isBuildable(t) { return t.type !== T.WATER; }
function isMountain(t) { return t.type === T.ROCK || t.type === T.SNOW; }

function spend(cost) {
  if (game.money < cost) return false;
  game.money -= cost;
  return true;
}

function newGame(seed, size) {
  game.seed = seed;
  game.size = size || MAP_SIZES[0].size;
  game.terrainGen = TERRAIN_GEN;
  game.map = generateTerrain(seed, game.size);
  game.money = START_MONEY;
  game.grid = null; game.elec = null; game.water = null; game.waterSum = null; game.bus = null; game.stats = null; game.orders = null; game.bank = null; game.justice = null; game.post = null; game.goals = { level: 0, claimed: [] }; game.dayT = DAY.start / 24 * DAY.len; game.dayN = 0; game.wx = null; if (typeof WXS !== 'undefined') WXS.seen = -1;   // si comincia alle 8 (daynight.js)   // ordini dalle altre città (orders.js)
  game.taxRate = null; game.happy = null; game.crime = null; game.freePeople = false; game.protest = null; game.events = null;   // eventi brutti (events.js)   // manifestazioni (protest.js)   // tasse di partenza, felicità e furti (city.js)
  game.undoStack = []; game.undoStroke = null;   // niente da annullare in una mappa nuova
  game.elecCap = true; game.capTip = null;   // mappe nuove: sottostazioni e linee hanno una capacità (powergrid.js); i salvataggi di prima no
  game.interchanges = []; if (typeof rampRebuild === 'function') rampRebuild();   // svincoli (interchange.js)
  game.speed = 1;   // velocità normale
  if (typeof refreshSpeed === 'function') refreshSpeed();
  if (typeof resetUnlocks === 'function') resetUnlocks();   // mappa nuova: si parte con poco (progress.js)
  game.pathKeys = new Set();
  game.pipes = new Set();
  game.metros = new Set(); game.metroVer = (game.metroVer || 0) + 1; game.metroNet = null;   // gallerie della metropolitana (metro.js)
  game.underground = false; { const ub = typeof document !== 'undefined' && document.getElementById('under-btn'); if (ub) ub.classList.remove('active'); }
  game.trafficView = false; game.trafficTip = false; game.junc = null; game.traffic = null; game.trips = null;   // traffico (traffic.js)
  { const tb = typeof document !== 'undefined' && document.getElementById('traffic-btn'); if (tb) tb.classList.remove('active'); }
  game.mapView = null; if (typeof mapViewUi === 'function') mapViewUi();   // mappe a colori (mapviews.js)
  game.buildings = new Map();
  game.nextId = 1;
  game.trains = []; game.nextTrainId = 1; game.trainNet = null;   // treni (trains.js)
  game.fieldMode = null;
  if (game.parkEdit && typeof closeParkEditor === 'function') closeParkEditor(true); game.parkEdit = null;   // editor del parco divertimenti (amuse.js)
  game.dirty = false;
  game.saveId = null; game.autoId = null; game.camSaved = null; if (typeof AS !== 'undefined') AS.last = Date.now();   // salvataggio automatico (save.js)
  if (typeof histReset === 'function') histReset();   // grafici (charts.js)
  game.hover = null;
  resetBridges();
  if (typeof clearVehicles === 'function') clearVehicles();
  rememberBaseTerrain();
  game.entries = generateMainRoad(); // la strada principale fa parte della mappa nuova
  if (typeof generatePowerLine === 'function') generatePowerLine();   // e anche la linea elettrica (roadgen.js)
  recount();
}

// Copia del terreno com'era appena generato: nei salvataggi si scrivono solo le differenze
function rememberBaseTerrain() {
  const N = game.size;
  const type = new Uint8Array(N * N), elev = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    type[y * N + x] = game.map[y][x].type;
    elev[y * N + x] = game.map[y][x].elev;
  }
  game.base = { type, elev };
}

// Ricalcola contatori, quota massima e rotonde guardando tutta la mappa
function recount() {
  game.roads = game.rails = game.fields = game.houses = game.industries = 0;
  game.population = 0;
  game.employed = 0;
  game.maxElev = 0;
  game.pathKeys = new Set();
  game.pipes = new Set();
  game.metros = new Set(); game.metroVer = (game.metroVer || 0) + 1; game.metroNet = null;
  game.buildings = new Map();
  const owned = [];   // campi di una fattoria: si controlla dopo che la fattoria c'è ancora
  for (let y = 0; y < game.size; y++)
    for (let x = 0; x < game.size; x++) {
      const t = game.map[y][x];
      if (t.elev > game.maxElev) game.maxElev = t.elev;
      if (t.path) { game.pathKeys.add(y * game.size + x); if (netOf(t.path) !== 'road') game.rails++; else game.roads++; }
      if (t.field) { game.fields++; if (t.farm != null) owned.push(t); }
      if (t.pipe) game.pipes.add(y * game.size + x);
      if (t.metro) game.metros.add(y * game.size + x);
      if (t.building && t.building.ax === x && t.building.ay === y) {
        const b = t.building;
        game.buildings.set(b.id, b);
        if (b.id >= game.nextId) game.nextId = b.id + 1;
        if (isHome(b)) { game.houses++; game.population += b.residents || 0; } else if (!BUILDINGS[b.kind].infra) game.industries++;
      }
    }
  updateRoundabouts();
  // 21/12: campo di una fattoria che non c'è più (Ctrl+Z dopo averla demolita): resta un campo senza fattoria
  for (const t of owned) { const f = game.buildings.get(t.farm); if (!f || f.kind !== 'farm') t.farm = null; }
  for (const b of game.buildings.values()) if (b.kind === 'farm') b.fields = farmFieldCount(b);
  // salvataggi di prima senza numeri: si numerano nell'ordine in cui sono stati costruiti
  for (const b of [...game.buildings.values()].sort((a, c) => a.id - c.id)) if (!b.num) b.num = nextBuildingNum(b.kind);
  updateJobs();
}

// ---------- Lavoro ----------
// Ogni attività prende i lavoratori tra gli abitanti delle case vicine (entro JOB_RADIUS).
// Chi abita in città ma non lavora è disoccupato.
function updateJobs() {
  // 13/12: era il pezzo più lento della simulazione nelle città grandi (ogni azienda guardava la distanza da OGNI casa,
  // anche da quelle dove lavorano già tutti). Stesso risultato di prima, nello stesso ordine: le case si tengono in
  // elenchi di numeri (riquadro e posti liberi) e la distanza si guarda solo se nella casa c'è ancora qualcuno senza lavoro.
  const all = [...game.buildings.values()];
  const houses = [];
  for (const b of all) if (isHome(b)) { b.employed = 0; houses.push(b); }
  const n = houses.length, X0 = new Int16Array(n), Y0 = new Int16Array(n), X1 = new Int16Array(n), Y1 = new Int16Array(n), free = new Int32Array(n), EL = new Int8Array(n);
  const edu = typeof officeEdu === 'function';   // uffici (offices.js): ci lavora solo chi ha studiato
  // 0.60.0: (1) per ogni attività le case entro il raggio si ricordano (JOBS_NEAR: numeri delle case in ordine) finché
  // case e attività restano dove sono (somma di controllo `hsum` + posizione dell'attività): prima ogni secondo ogni
  // attività riguardava tutte le case della città, ed era uno scatto di 10-20 ms nelle città grandi; (2) busLinked si
  // chiede solo se l'attività E la casa stanno vicino a una fermata di qualcosa (transitNets): è falso per forza se no.
  // Stesso risultato e stesso ordine di prima (le case si guardano sempre dal numero più basso).
  let hsum = n | 0, freeLeft = 0;
  for (let i = 0; i < n; i++) { const h = houses[i], e = dimsOf(h); X0[i] = h.ax; Y0[i] = h.ay; X1[i] = h.ax + e.w - 1; Y1[i] = h.ay + e.h - 1; free[i] = h.residents || 0; if (free[i] > 0) freeLeft += free[i]; if (edu) EL[i] = homeEduLevel(h);
    hsum = (Math.imul(hsum, 0x9E3779B1) + h.id * 73 + h.ax * 8191 + h.ay * 131 + e.w * 5 + e.h) | 0; }
  const linked = typeof busLinked === 'function';
  const nets = linked ? transitNets() : null;
  let TH = null;   // case vicine a una fermata (numeri in ordine): solo quelle possono lavorare lontano
  if (nets && nets.length) { const th = []; for (let i = 0; i < n; i++) { const id = houses[i].id; for (const N of nets) if (N.has(id)) { th.push(i); break; } } if (th.length) TH = th; }
  if (JOBS_NEAR.map !== game.map || JOBS_NEAR.sum !== hsum) { JOBS_NEAR.map = game.map; JOBS_NEAR.sum = hsum; JOBS_NEAR.by = new Map(); }
  const nearOf = (b, bx0, by0, bx1, by1, R) => {
    let m = JOBS_NEAR.by.get(b.id);
    if (m && m.x0 === bx0 && m.y0 === by0 && m.x1 === bx1 && m.y1 === by1 && m.R === R) return m.list;
    const L = [];
    for (let i = 0; i < n; i++) { const dx = Math.max(bx0 - X1[i], 0, X0[i] - bx1), dy = Math.max(by0 - Y1[i], 0, Y0[i] - by1); if ((dx > dy ? dx : dy) <= R) L.push(i); }
    JOBS_NEAR.by.set(b.id, { x0: bx0, y0: by0, x1: bx1, y1: by1, R, list: Int32Array.from(L) });
    return JOBS_NEAR.by.get(b.id).list;
  };
  let total = 0;
  let order = all.sort((a, c) => a.id - c.id);
  // 0.45.0: con almeno un ufficio prima le scuole (gli insegnanti: senza, niente posti e niente istruzione), poi gli uffici
  // dal grattacielo in giù (vogliono chi ha studiato), poi tutti gli altri come sempre. Senza uffici l'ordine è quello di prima.
  if (edu && order.some(b => officeEdu(b.kind))) {
    const sch = order.filter(b => SCHOOLS[b.kind]), off = order.filter(b => officeEdu(b.kind)).sort((a, c) => officeEdu(c.kind) - officeEdu(a.kind) || a.id - c.id);
    order = [...sch, ...off, ...order.filter(b => !SCHOOLS[b.kind] && !officeEdu(b.kind))];
  }
  // 26/12: nel primo giro (posti di base) prima l'acqua e la corrente che servono, poi i servizi e gli alimentari, poi le altre
  // attività. Con più posti di lavoro che abitanti (tante fabbriche, poche case) i lavoratori andavano agli edifici più
  // vecchi: pozzi, pompieri e supermercati nuovi restavano vuoti, la gente era scontenta, non arrivava più nessuno e non
  // c'era modo di uscirne neanche con i soldi (partita "sandbox": 18 milioni in cassa e 50 abitanti per 100 minuti).
  const order2 = order, wells = [];
  { const L = [[], [], []]; for (const b of order) { if (b.kind === 'waterWell' || b.kind === 'waterPlant') wells.push(b); L[jobPriority(b)].push(b); } if (L[0].length || L[1].length) order = [...L[0], ...L[1], ...L[2]]; }
  // 0.49.0: due giri, prima i posti di base di tutti (così all'inizio ogni attività lavora a pieno ritmo),
  // poi i posti in più (JOB_EXTRA, config.js) a chi resta senza lavoro
  for (const b of order) if (jobsOf(b)) b.workers = 0;
  const hire = (b, need) => {
    if (!need || b.build || b.workers >= need) return;   // cantiere: nessuno ci lavora ancora (construction.js)
    const d = dimsOf(b), bx0 = b.ax, by0 = b.ay, bx1 = b.ax + d.w - 1, by1 = b.ay + d.h - 1, R = jobRadiusOf(b.kind), req = edu ? officeEdu(b.kind) : 0;
    const near = nearOf(b, bx0, by0, bx1, by1, R), nn = near.length;
    let far = null;   // case lontane che ci arrivano con bus, treno, metro o traghetto (solo se l'attività è vicina a una fermata)
    if (TH) for (const N of nets) if (N.has(b.id)) { far = TH; break; }
    const fn = far ? far.length : 0;
    let p = 0, q = 0;
    while (p < nn || q < fn) {
      if (b.workers >= need) break;
      let i, isNear;
      if (q >= fn || (p < nn && near[p] <= far[q])) { i = near[p++]; isNear = true; if (q < fn && far[q] === i) q++; }
      else { i = far[q++]; isNear = false; }
      if (free[i] <= 0 || (req && EL[i] < req)) continue;
      if (!isNear && !busLinked(houses[i], b)) continue;   // vicino, o con il bus
      const take = Math.min(free[i], need - b.workers);
      free[i] -= take; freeLeft -= take; houses[i].employed += take; b.workers += take; total += take;
    }
  };
  // i pozzi (e i depuratori) che servono: finché l'acqua non è 1,3 volte il consumo della loro rete; gli altri aspettano il loro turno
  if (wells.length) {
    const wn = game.water && game.water.nets, acc = new Map();
    const dry = typeof evWellMul === 'function' ? evWellMul() : 1, wm = b => b.dmg || b.fire ? 0 : b.kind === 'waterWell' ? dry : 1;   // danneggiato o siccità (events.js)
    for (const b of wells) {
      const n = wn && b.wnet != null ? wn.get(b.wnet) : null, a = n ? acc.get(b.wnet) || 0 : 0;
      if (!n || a >= n.demand * 1.3 + 20) continue;
      const need = jobsBase(b); hire(b, need);
      acc.set(b.wnet, a + (b.kind === 'waterPlant' ? WATER.plant : WATER.well * (b.gw === undefined ? groundwaterAt(b.ax, b.ay) : b.gw)) * upBoost(b) * wm(b) * Math.min(1, b.workers / Math.max(1, need)));
    }
  }
  for (let pass = 0; pass < 2; pass++) for (const b of pass ? order2 : order) {
    if (pass && freeLeft <= 0) break;   // nessuno senza lavoro in tutta la città
    hire(b, pass ? jobsOf(b) : jobsBase(b));
  }
  game.employed = total;
}
const JOBS_NEAR = { map: null, sum: 0, by: new Map() };
// chi prende per primo i lavoratori (dopo i pozzi che servono): 0 = centrali delle reti senza collegamento fuori mappa;
// 1 = pompieri, salute, polizia, scuole, rifiuti, cimiteri, supermercati; 2 = tutto il resto (anche i pozzi in più)
function jobPriority(b) {
  const k = b.kind;
  if (POWER[k]) { const s = systemOf(b); return s && !s.outside ? 0 : 2; }
  return SVC[k] || SCHOOLS[k] || FOOD_SHOPS[k] || WASTE_KINDS[k] || k === 'cemetery' || k === 'crematorium' || isPoliceSt(b) ? 1 : 2;
}
// le reti dei trasporti di adesso (edificio -> fermate vicine): chi non sta in nessuna non è collegato a niente (busLinked)
function transitNets() {
  const L = [];
  if (game.bus && game.bus.near) L.push(game.bus.near);
  if (game.trainNet && game.trainNet.near) L.push(game.trainNet.near);
  if (game.metroNet && game.metroNet.map === game.map && game.metroNet.near) L.push(game.metroNet.near);
  if (game.ferryNet && game.ferryNet.map === game.map && game.ferryNet.near) L.push(game.ferryNet.near);
  return L;
}

// Lavoratori che un'attività troverebbe qui (15/12, richiesta dell'utente: si deve capire perché un'attività è senza
// lavoratori). b = edificio vero o finto { kind, ax, ay, rot }; si contano le case entro il raggio e gli abitanti
// che non lavorano ancora (chi va col bus da lontano non si conta qui).
function jobsNear(b) {
  const d = dimsOf(b), R = jobRadiusOf(b.kind), x0 = b.ax, y0 = b.ay, x1 = b.ax + d.w - 1, y1 = b.ay + d.h - 1;
  const req = typeof officeEdu === 'function' ? officeEdu(b.kind) : 0;   // uffici: contano solo le case dove si è studiato abbastanza
  let homes = 0, free = 0, people = 0, eduHomes = 0;
  for (const h of game.buildings.values()) {
    if (!isHome(h) || h === b) continue;
    const e = dimsOf(h), dx = Math.max(x0 - (h.ax + e.w - 1), 0, h.ax - x1), dy = Math.max(y0 - (h.ay + e.h - 1), 0, h.ay - y1);
    if (Math.max(dx, dy) > R) continue;
    homes++;
    if (req && homeEduLevel(h) < req) continue;
    eduHomes++; people += h.residents || 0; free += Math.max(0, (h.residents || 0) - (h.employed || 0));
  }
  return { R, homes, free, people, req, eduHomes };
}

// Viale e autostrada a carreggiate (traffic.js): la fila a sinistra del senso di marcia si costruisce da
// sola e va al contrario. p = tile appena fatto (dopo che il trascinamento ha deciso la sua direzione)
function placePartner(p) {
  if (!p || !inMap(p.x, p.y)) return null;
  const t = game.map[p.y][p.x], P = PATHS[t.path];
  if (!P || !P.pair) return null;
  const L = (t.dir + 3) % 4, x = p.x + DIRS[L].dx, y = p.y + DIRS[L].dy;
  if (!inMap(x, y)) return null;
  const n = game.map[y][x];
  if (n.path === t.path && n.dir === (t.dir + 2) % 4) return { ok: true };
  const keep = game.pathDir, conv = game.convertRoads;
  game.pathDir = (t.dir + 2) % 4; game.convertRoads = true;
  const r = useTool(t.path, x, y);
  game.pathDir = keep; game.convertRoads = conv;
  if (r.ok) game.dirty = true;
  return r;
}

// ---------- Strumenti ----------
// Controlla se lo strumento si può usare: null se sì, altrimenti { msg?, silent? }
function checkTool(tool, x, y) {
  if (!inMap(x, y)) return { silent: true };
  if (typeof toolLocked === 'function' && toolLocked(tool)) return { msg: TR('Bloccato: sbloccalo nei Progressi (P)') };
  const t = game.map[y][x];
  if (typeof apCheck === 'function') { const m = apCheck(tool, x, y, t); if (m !== undefined) return m; }   // parco divertimenti: vialetti e strutture (amuse.js)
  if (tool === 'mwRamp' || tool === 'roadCurve') return null;   // uscita e curva: due clic (ramps.js, input.js)
  if (t.air && tool !== 'demolish' && tool !== 'hand' && tool !== 'pipe' && tool !== 'metroTunnel' && !(PATHS[tool] && !t.ramp && skyClear(x, y) >= BRIDGE.clearPath))   // sotto una strada alzata in curva (elevated.js): solo strade e binari, se ci sono 2 livelli liberi
    return { msg: PATHS[tool] ? TR('Sopra passa una strada alzata troppo bassa: qui sotto non ci sta') : TR('Sopra passa una strada alzata: qui sotto non si costruisce') };
  if (t.ramp && tool !== 'demolish' && tool !== 'hand' && tool !== 'pipe' && tool !== 'metroTunnel')   // sotto e accanto alle rampe dello svincolo non si costruisce
    return { msg: t.path ? (t.path === 'motorway' ? TR("Qui escono le rampe dello svincolo: l'autostrada non si cambia") : TR('Qui arriva una rampa: questa strada non si cambia')) : TR("Qui c'è lo svincolo: demoliscilo prima") };
  if (PATHS[tool]) {
    // senso unico già fatto: ripassandoci sopra si cambia la direzione
    if (t.path === tool) return (PATHS[tool].oneway && t.dir !== game.pathDir && game.convertRoads !== false) ? null : { silent: true };
    if (t.path) {
      // una strada si può trasformare in un'altra (es. strada -> autostrada), ma non in binario
      // binario normale -> elettrificato (o al contrario) passandoci sopra
      if (netOf(t.path) === 'rail' && PATHS[tool].net === 'rail') return game.convertRoads === false ? { silent: true } : null;
      // via pedonale (footpath.js): su una strada si passa a piedi e basta (la strada resta); una strada nuova prende il posto della via
      if (tool === 'footpath' && netOf(t.path) === 'road') return { silent: true };
      if (t.path === 'footpath' && PATHS[tool].net === 'road') return null;
      if (netOf(t.path) !== 'road' || PATHS[tool].net !== 'road') return { msg: netOf(t.path) === 'road' ? TR("C'è già una strada") : netOf(t.path) === 'tram' ? TR("C'è già la via del tram") : t.path === 'footpath' ? TR("C'è già una via pedonale") : TR("C'è già un binario") };
      if (game.convertRoads === false) return { silent: true };   // si passa sopra senza cambiarle
      if (t.main && (t.path === 'highway' || t.path === 'motorway')) return { msg: TR("La strada principale resta un'autostrada") };   // non si cambia (neanche il senso delle carreggiate)
      if (t.main && (PATHS[tool].oneway || tool === 'dirt')) return { msg: TR('La strada principale resta a doppio senso e asfaltata') };
      return null;
    }
    if (bridgeOver(t) && deckMin(bridgeOver(t), t.bridge.i) < t.elev + BRIDGE.clearPath)
      return { msg: TR("Sotto il ponte non c'è abbastanza spazio") };
    if (t.building) return { msg: TR("C'è già un edificio") };
    if (t.field) return { msg: TR("C'è un campo: demolisci prima") };
    if (!isBuildable(t)) return { msg: TR('Qui non si può costruire') };
    return null;
  }
  if (tool === 'culdesac') return cdsCheck(x, y, t);   // piazzola di fine strada (footpath.js)
  if (tool === 'plantTree') {   // pianta alberi (pollution.js: puliscono l'aria)
    if (t.type === T.FOREST || t.tree) return { silent: true };
    if (t.building || t.path || t.field) return { msg: TR('Gli alberi vanno sul prato libero') };
    if (bridgeOver(t)) return { msg: TR("Sopra c'è un ponte") };
    if (t.type !== T.GRASS) return { msg: TR('Gli alberi si piantano solo sul prato') };
    return null;
  }
  if (tool === 'raise' || tool === 'lower' || tool === 'level') {
    if (t.building || t.path) return { msg: TR('Libera il terreno prima di modellarlo') };
    if (t.bridge) return { msg: isTunnel(bridgeAt(x, y)) ? TR("Sotto c'è un tunnel") : TR("Sopra c'è un ponte") };
    if (tool === 'raise' && t.elev >= MAX_ELEV) return { msg: TR('Più in alto non si può') };
    if (tool === 'lower' && t.type === T.WATER) return { msg: TR('Più in basso non si può') };
    if (tool === 'level' && game.levelTarget != null && t.elev === game.levelTarget) return { silent: true };
    return null;
  }
  if (tool === 'metroTunnel') {   // galleria della metropolitana (metro.js): passa sotto tutto, anche sotto l'acqua
    if (metroEdge(x, y)) return { msg: TR('Troppo vicino al bordo della mappa') };
    return t.metro ? { silent: true } : null;
  }
  if (tool === 'pipe') {   // tubo dell'acqua sotto terra: non sull'acqua né sotto gli edifici; sotto le strade c'è già
    if (t.type === T.WATER) return { msg: TR("I tubi non vanno nell'acqua") };
    if (t.pipe || pipePath(t)) return { silent: true };
    return null;   // passa anche sotto case ed edifici (richiesta dell'utente)
  }
  if (tool === 'field') {
    // i campi si mettono solo dalla fattoria (modalità campi)
    if (!game.fieldMode) return { msg: TR('I campi si mettono dalla fattoria') };
    // un campo già fatto ma senza fattoria si può assegnare a una fattoria vicina
    if (t.field) return (!t.farm && farmForField(x, y)) ? null : { silent: true };
    if (game.fieldMode && !farmForField(x, y)) return { msg: TR('Troppo lontano dalla fattoria (max {n} tile)', { n: FARM.fieldRadius }) };
    if (t.path || t.building) return { msg: TR('Tile occupato') };
    if (t.type !== T.GRASS && t.type !== T.FOREST) return { msg: TR('I campi vanno su erba o foresta') };
    return null;
  }
  if (BUILDINGS[tool]) {
    const b = BUILDINGS[tool];
    if (t.building && b.w === 1) return { silent: true };
    if (b.water) {   // piattaforma petrolifera: tutta sull'acqua, sopra un giacimento
      for (const p of footprint(tool, x, y)) {
        if (!inMap(p.x, p.y)) return { msg: TR('Fuori dalla mappa') };
        const q = game.map[p.y][p.x];
        if (q.type !== T.WATER || q.building || q.bridge) return { msg: TR("La piattaforma va costruita sull'acqua libera ({w}x{h})", { w: b.w, h: b.h }) };
      }
      if (!oilUnder(tool, x, y)) return { msg: TR('Qui sotto non c\'è petrolio (scegli una zona scura)') };
      return null;
    }
    if (b.anyWater) {   // traliccio: anche sull'acqua (richiesta dell'utente)
      const q = game.map[y][x];
      if (q.type === T.WATER) return (q.building || q.bridge) ? { msg: TR('Qui non si può costruire') } : null;
    }
    if (b.coast && !dockTiles({ kind: tool, ax: x, ay: y, rot: game.rotation }).length)
      return { msg: tool === 'fishery' ? TR('Il retro del porto di pesca deve dare sull\'acqua (R per ruotarlo): davanti la strada, dietro il mare') : tool === 'port' ? TR('Il retro del porto deve dare sull\'acqua (R per ruotarlo): davanti la strada, dietro il mare')
        : tool === 'sewage' ? TR('Lo scarico va costruito in riva al mare: il retro sull\'acqua (R per ruotarlo)')
        : tool === 'hydroPlant' ? TR('La centrale idroelettrica va in riva a un fiume o a un lago: il retro sull\'acqua (R per ruotarla)')
        : tool === 'ferryTerminal' ? TR('Il terminal dei traghetti va in riva all\'acqua: il retro sull\'acqua, dove attracca il traghetto (R per ruotarlo)')
        : TR('Il retro del depuratore deve dare sul mare (R per ruotarlo): davanti la strada, dietro il mare') };
    if (b.unique && [...game.buildings.values()].some(o => o.kind === tool)) return { msg: TR('Ne puoi costruire uno solo per città') };
    if (b.oil && !oilUnder(tool, x, y)) return { msg: TR('Qui sotto non c\'è petrolio (scegli una zona scura)') };
    if (b.ore && !oreUnder(tool, x, y)) return { msg: TR('Qui sotto non c\'è minerale (scegli una zona rossiccia, di più in montagna)') };
    if (b.geo && !geoUnder(tool, x, y)) return { msg: TR('Qui sotto la terra non è calda (scegli una zona gialla con il vapore)') };
    if (b.groundwater && !groundwaterAt(x, y)) return { msg: TR("Qui sotto non c'è acqua (scegli una zona azzurra)") };

    for (const p of footprint(tool, x, y)) {
      if (!inMap(p.x, p.y)) return { msg: TR('Fuori dalla mappa') };
      const q = game.map[p.y][p.x];
      if (q.air) return { msg: TR('Sopra passa una strada alzata: qui sotto non si costruisce') };
      const over = bridgeOver(q);   // sotto un ponte ci stanno solo le case basse (1x1)
      if (over && (b.w > 1 || deckMin(over, q.bridge.i) < q.elev + buildingClear(tool))) return { msg: TR('Sotto il ponte non c\'è abbastanza spazio') };
      if (q.building || q.path || q.field || !isBuildable(q))
        return { msg: b.w > 1 ? TR('Serve uno spazio libero {w}x{h}', { w: b.w, h: b.h }) : TR('Qui non si può costruire') };
      if (q.elev !== t.elev) return { msg: TR('Serve un terreno piano {w}x{h}', { w: b.w, h: b.h }) };
      if (b.grass && isMountain(q)) return { msg: TR('In montagna fa troppo freddo e non c\'è erba') };
      if (b.grass && q.type === T.SAND) return { msg: TR('Serve erba, non sabbia') };
    }
    return null;
  }
  if (isBridgeTool(tool) || tool === 'tunnel' || tool === 'railTunnel') {
    const want = tool === 'railTunnel' ? 'rail' : 'road';
    if (t.building || t.bridge || !isBuildable(t) || (t.path && netOf(t.path) !== want)) return { msg: tool !== 'bridge' && tool !== 'hwBridge' ? TR('Qui non può partire un tunnel') : TR('Qui non può partire un ponte') };
    return null;
  }
  if (tool === 'demolish') {
    const what = demolishTarget(x, y);
    if (game.underground) return what === 'pipe' || what === 'metro' ? null : { silent: true };   // nel sottosuolo solo i tubi e le gallerie della metro
    if (what === 'bridge') return bridgeOver(t).main ? { msg: TR('La strada principale non si può demolire') } : null;
    if (what === 'tunnel' || what === 'interchange') return null;
    if (t.ramp && t.path && !t.building) return { msg: TR("Qui escono le rampe dello svincolo: demolisci prima lo svincolo") };
    if (!t.building && t.path && t.main) return { msg: TR('La strada principale non si può demolire') };
    if (t.building || t.path || t.ap || t.field || t.type === T.FOREST) return null;
    return { silent: true };
  }
  return { silent: true };
}

// Cosa toglierebbe la ruspa su questo tile: 'bridge', 'building', 'path', 'field', 'tree', 'tunnel' o null.
// game.pickDeck === false = il mouse è sotto il ponte (si toglie quello che c'è a terra)
function demolishTarget(x, y) {
  if (!inMap(x, y)) return null;
  const t = game.map[y][x];
  if (game.underground) return t.pipe ? 'pipe' : t.metro && !t.building ? 'metro' : null;   // vista del sottosuolo: la ruspa toglie SOLO i tubi (anche sotto gli edifici), niente in superficie
  if (game.pickAir && t.air) return 'interchange';   // il mouse è su una strada alzata in curva (elevated.js): si toglie quel pezzo
  if (bridgeOver(t) && game.pickDeck !== false) return 'bridge';
  if (t.ramp && !t.path) return 'interchange';   // rampe dello svincolo (interchange.js): si toglie tutto lo svincolo
  if (t.building) return 'building';
  if (t.path) return 'path';
  if (t.ap) return 'apath';   // vialetto del parco divertimenti (amuse.js)
  if (t.field) return 'field';
  if (t.pipe) return 'pipe';
  if (t.type === T.FOREST) return 'tree';
  if (t.bridge) return bridgeOver(t) ? 'bridge' : 'tunnel';
  return null;
}

// Il tile permette l'azione dello strumento? (anteprima verde/rossa)
function canUseTool(tool, x, y) { return tool === 'hand' || !checkTool(tool, x, y); }

const DEMOLISH_REFUND = 0.75;
// quanto è costato l'edificio (le case medie e i condomini costano di più della casa)
function buildingCost(b) {
  if (b.kind === 'house' && (b.hlevel || 1) > 1) { const k = Object.keys(BUILDINGS).find(k => BUILDINGS[k].houseLevel === b.hlevel); if (k) return BUILDINGS[k].cost; }
  return BUILDINGS[b.kind].cost;
}
function toolCost(tool, x, y) {
  const t = game.map[y][x];
  const forest = t.type === T.FOREST ? COSTS.clearForest : 0;
  if (PATHS[tool]) return t.path === tool ? 0 : PATHS[tool].cost + (t.path ? 0 : forest);
  if (tool === 'field') return t.field ? 0 : COSTS.field;
  if (tool === 'apPath') return COSTS.apPath + forest;   // vialetto del parco divertimenti (amuse.js)
  if (tool === 'pipe') return COSTS.pipe;
  if (tool === 'metroTunnel') return METRO.tunnelCost;
  if (tool === 'raise' || tool === 'lower') return COSTS.terrain;
  if (tool === 'plantTree') return COSTS.tree;
  if (tool === 'culdesac') return COSTS.culdesac;
  if (tool === 'level') return COSTS.terrain * Math.abs((game.levelTarget ?? t.elev) - t.elev);
  if (BUILDINGS[tool]) return BUILDINGS[tool].cost;
  if (tool === 'demolish') {
    if (demolishTarget(x, y) === 'bridge') return COSTS.demolishPath * (bridgeOver(t).n - 1);
    if (demolishTarget(x, y) === 'interchange') return 0;
    if (t.building) return 0;   // demolire un edificio non costa: anzi ridà il 75% (DEMOLISH_REFUND)
    if (t.path) return COSTS.demolishPath;
    if (t.bridge && t.type !== T.FOREST && !t.field) return COSTS.demolishPath * (bridgeAt(x, y).n - 1);
    if (t.field) return COSTS.demolishField;
    return COSTS.clearForest;
  }
  return 0;
}

// Ogni azione restituisce { ok, msg?, silent? }
function useTool(tool, x, y) {
  // Livella: il primo tile della passata decide la quota per tutti gli altri
  if (tool === 'level' && game.levelTarget == null && inMap(x, y)) { game.levelTarget = game.map[y][x].elev; return { ok: false, silent: true }; }
  const bad = checkTool(tool, x, y);
  if (bad) return { ok: false, msg: bad.msg, silent: bad.silent };
  if (!spend(toolCost(tool, x, y))) return { ok: false, msg: TR('Fondi insufficienti') };
  const t = game.map[y][x];

  if (PATHS[tool]) {
    if (t.path === tool) { t.dir = game.pathDir; game.pathVer = (game.pathVer || 0) + 1; return { ok: true }; }   // senso unico girato
    const replacing = !!t.path, main = t.main;
    if (replacing && netOf(t.path) !== PATHS[tool].net) { game.rails--; game.roads++; }   // una strada al posto di una via pedonale (contata con i binari)
    if (replacing && t.cds && tool !== 'road') delete t.cds;   // la piazzola è solo per la strada normale
    if (t.type === T.FOREST) t.type = T.GRASS; // gli alberi vengono rimossi
    setPath(x, y, tool);
    t.main = main;                              // la strada principale resta principale
    if (PATHS[tool].oneway) t.dir = game.pathDir; else delete t.dir;
    if (!replacing) {
      if (PATHS[tool].net !== 'road') game.rails++; else game.roads++;
      fillDips(x, y);
      liftCurves(x, y);
      matchJunction(x, y);   // arriva su una strada un livello più in alto o più in basso: si adatta
    }
    updateRoundabouts();
  } else if (tool === 'culdesac') {   // piazzola di fine strada (footpath.js)
    t.cds = true; game.pathVer = (game.pathVer || 0) + 1;
  } else if (tool === 'pipe') {
    t.pipe = true; game.pipes.add(y * game.size + x);
    if (typeof elecChanged === 'function') elecChanged();
  } else if (tool === 'metroTunnel') {
    metroSet(x, y, true);
  } else if (tool === 'field') {
    if (t.type === T.FOREST) t.type = T.GRASS;
    if (!t.field) game.fields++;
    t.field = true;
    const farm = farmForField(x, y);
    t.farm = farm ? farm.id : null;
    if (farm) farm.fields = farmFieldCount(farm);
  } else if (tool === 'apPath') {
    apPaint(x, y);   // vialetto del parco divertimenti (amuse.js)
  } else if (BUILDINGS[tool]) {
    const b = newBuilding(tool, x, y);
    b.num = nextBuildingNum(b.kind);
    for (const p of footprint(tool, x, y)) {
      const q = game.map[p.y][p.x];
      if (q.type === T.FOREST) q.type = T.GRASS;
      q.building = b;
    }
    game.buildings.set(b.id, b);
    if (isHome(b)) game.houses++; else if (!BUILDINGS[tool].infra) game.industries++;
    if (typeof elecChanged === 'function') elecChanged();   // la rete elettrica si ricalcola
    if (tool === 'farm' && typeof onFarmPlaced === 'function') onFarmPlaced(b);
    if ((BUILDINGS[tool].apark || tool === 'amusePark') && typeof apOnPlaced === 'function') apOnPlaced(b);   // parco divertimenti (amuse.js)
    if (tool === 'sewage' && typeof onSewagePlaced === 'function') onSewagePlaced(b);   // un pezzo di tubo già messo accanto (water.js)
    if (tool === 'trainDepot' && typeof onDepotPlaced === 'function') onDepotPlaced(b);
    if (tool === 'trainStation' && typeof onStationPlaced === 'function') onStationPlaced(b);
    if (tool === 'busDepot' && typeof onBusDepotPlaced === 'function') onBusDepotPlaced(b);   // Linea 1 e strumento Fermata (buslines.js)
    if (tool === 'busStop' && typeof onBusStopPlaced === 'function') onBusStopPlaced(b);
    if ((tool === 'metroStation' || tool === 'metroDepot') && typeof onMetroBuilt === 'function') onMetroBuilt(b);
    if (tool === 'ferryTerminal' && typeof onFerryBuilt === 'function') onFerryBuilt(b);   // destinazione scelta da sola (ferry.js)   // galleria sotto e linea scelta (metro.js)     // con la finestra delle linee aperta va nella linea   // binario lungo la banchina (trains.js)   // si apre la finestra per comporre il primo treno (trains.js)
  } else if (tool === 'plantTree') {   // il prato diventa bosco (Ctrl+Z lo rimette com'era)
    noteTerrainUndo(x, y, toolCost(tool, x, y));
    t.type = T.FOREST;
  } else if (tool === 'raise' || tool === 'lower' || tool === 'level') {
    const target = tool === 'raise' ? t.elev + 1 : tool === 'lower' ? t.elev - 1 : game.levelTarget;
    noteTerrainUndo(x, y, toolCost(tool, x, y));
    setElevation(x, y, target);
  } else if (tool === 'demolish') {
    // priorità: ponte > edificio > percorso > campo > alberi > tunnel sotto
    const tun = t.bridge && !bridgeOver(t) ? bridgeAt(x, y) : null;
    if (demolishTarget(x, y) === 'pipe' && game.underground) {
      t.pipe = false; game.pipes.delete(y * game.size + x);
      if (typeof elecChanged === 'function') elecChanged();
      return { ok: true };
    }
    if (demolishTarget(x, y) === 'metro' && game.underground) {   // galleria della metro: si riprende metà del costo
      metroSet(x, y, false);
      const back = Math.floor(METRO.tunnelCost / 2); game.money += back;
      return { ok: true, refund: back };
    }
    if (demolishTarget(x, y) === 'interchange') {   // svincolo: si riprende metà di quello che era costato
      const ap = game.pickAir && t.air ? skyPieceAt(x, y) : null;
      if (ap) { const back = skyRemoveTree(ap); game.money += back; return { ok: true, refund: back }; }   // curva alzata e quelle che partono dalla sua punta
      const ix = interchangeAt(x, y);
      if (ix) { let back = 0; for (const o of interchangeGroup(ix)) { back += cloverRefund(o); removeInterchange(o); } game.money += back; return { ok: true, refund: back }; }
    }
    if (demolishTarget(x, y) === 'bridge') removeBridge(bridgeOver(t));
    else if (t.building) {
      const b = t.building, back = Math.floor(buildingCost(b) * DEMOLISH_REFUND);
      removeBuilding(b);
      game.money += back;   // si riprende il 75% di quello che era costato (richiesta dell'utente)
      return { ok: true, refund: back };
    }
    else if (t.path) {
      if (netOf(t.path) !== 'road') game.rails--; else game.roads--;
      setPath(x, y, null);
      updateRoundabouts();
    } else if (t.ap) {   // vialetto del parco divertimenti (amuse.js)
      t.ap = 0; apChanged();
    } else if (demolishTarget(x, y) === 'pipe') {
      t.pipe = false; game.pipes.delete(y * game.size + x);
      if (typeof elecChanged === 'function') elecChanged();
    } else if (t.field) {
      const farm = t.farm && game.buildings.get(t.farm);
      t.field = false; t.farm = null;
      game.fields--;
      if (farm) farm.fields = farmFieldCount(farm);
    } else if (t.type === T.FOREST || !tun) {
      if (t.type === T.FOREST) noteTerrainUndo(x, y, toolCost(tool, x, y));   // anche gli alberi tolti si rimettono con Ctrl+Z
      t.type = t.type === T.FOREST ? T.GRASS : t.type;
    } else removeBridge(tun);
  }
  return { ok: true };
}

// Toglie un edificio: chi ci abitava se ne va, i campi della fattoria restano senza padrone,
// le fattorie che portavano il cibo a un magazzino demolito non hanno più destinazione
function removeBuilding(b) {
  for (const p of footprint(b.kind, b.ax, b.ay, b.rot)) game.map[p.y][p.x].building = null;
  game.buildings.delete(b.id);
  if (isHome(b)) { game.houses--; game.population -= b.residents || 0; } else if (!BUILDINGS[b.kind].infra) game.industries--;
  if (typeof elecChanged === 'function') elecChanged();
  if (b.kind === 'farm') {
    const R = FARM.fieldRadius;
    for (let y = b.ay - R; y < b.ay + 2 + R; y++) for (let x = b.ax - R; x < b.ax + 2 + R; x++)
      if (inMap(x, y) && game.map[y][x].farm === b.id) game.map[y][x].farm = null;
    if (game.fieldMode === b.id) { game.fieldMode = null; const fb = typeof document !== 'undefined' && document.getElementById('fieldbar'); if (fb) fb.hidden = true; }
  }
  // chi mandava merce qui non ha più destinazione
  for (const f of game.buildings.values()) if (f.dests) f.dests = f.dests.filter(id => id !== b.id);
  if (typeof removeVehiclesFor === 'function') removeVehiclesFor(b.id, b);
  if (typeof onBuildingRemoved === 'function') onBuildingRemoved(b);
  if (typeof onTrainBuildingRemoved === 'function') onTrainBuildingRemoved(b);   // treni (trains.js)
  if (typeof onAirportRemoved === 'function') onAirportRemoved(b);   // aerei venduti (airport.js)
  if (typeof apOnRemoved === 'function') apOnRemoved(b);   // parco divertimenti (amuse.js)
  if ((b.kind === 'metroStation' || b.kind === 'metroDepot') && typeof onMetroRemoved === 'function') onMetroRemoved(b);   // metro.js
  if (b.kind === 'ferryTerminal' && typeof onFerryRemoved === 'function') onFerryRemoved(b);   // ferry.js
  // 21/12: finestra aperta sull'edificio demolito (deposito dei treni, aeroporto): si chiude (prima restava e i pulsanti davano errori)
  if (typeof depotIsOpen === 'function' && depotIsOpen() && TC && TC.depot === b.id) closeDepot();
  if (typeof airWinOpen === 'function' && airWinOpen() && AW && AW.ap === b.id) closeAirWin();
}

// Cambia la quota di un tile: sotto il livello del mare diventa acqua, l'acqua alzata diventa sabbia
// ---------- Annulla (Ctrl+Z) per il terreno ----------
// Ogni passata di Alza / Abbassa / Livella è un passo che si può annullare: si ricorda com'era ogni
// tile prima (tipo, quota, campo) e quanto è costato, e Ctrl+Z rimette tutto e ridà i soldi.
// Solo il terreno (richiesta dell'utente); i tile dove nel frattempo c'è una strada o un edificio restano.
const UNDO_MAX = 30;
function startTerrainStroke() { game.undoStroke = null; }
function noteTerrainUndo(x, y, cost) {
  game.natVer = (game.natVer || 0) + 1;   // sta per cambiare un tile (terreno, albero piantato o tolto): le piastrelle di natura si ricontrollano (groundcache.js)
  game.undoStack = game.undoStack || [];
  if (!game.undoStroke) { game.undoStroke = { tiles: new Map(), cost: 0 }; game.undoStack.push(game.undoStroke); if (game.undoStack.length > UNDO_MAX) game.undoStack.shift(); }
  const k = y * game.size + x, t = game.map[y][x];
  if (!game.undoStroke.tiles.has(k)) game.undoStroke.tiles.set(k, { type: t.type, elev: t.elev, field: t.field, farm: t.farm });
  game.undoStroke.cost += cost;
}
function undoTerrain() {
  const st = game.undoStack && game.undoStack.pop();
  game.undoStroke = null;
  if (!st) return false;
  for (const [k, o] of st.tiles) {
    const x = k % game.size, y = (k - x) / game.size, t = game.map[y][x];
    if (t.path || t.building) continue;
    if (o.field && !t.field) game.fields++;
    Object.assign(t, o);
  }
  game.money += st.cost;
  game.terrVer = (game.terrVer || 0) + 1;
  recount();
  return true;
}
function setElevation(x, y, e) {
  const t = game.map[y][x];
  game.terrVer = (game.terrVer || 0) + 1;   // per la profondità dell'acqua (waterDepth in render.js)
  e = Math.max(0, Math.min(MAX_ELEV, e));
  if (e === 0) {
    if (t.field) { const f = t.farm != null && game.buildings.get(t.farm); t.field = false; t.farm = null; game.fields--; if (f) f.fields = farmFieldCount(f); }   // 21/12: la fattoria contava ancora il campo finito sott'acqua
    t.type = T.WATER;
  } else if (t.type === T.WATER) t.type = T.SAND;
  t.elev = e;
  if (e > game.maxElev) game.maxElev = e;
}

// Scorciatoie (usate anche dai test)
function buildRoad(x, y) { return useTool('road', x, y); }
function demolish(x, y) { return useTool('demolish', x, y); }
