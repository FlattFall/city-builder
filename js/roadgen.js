// La strada principale è un'autostrada (scelta dell'utente: le auto vanno più veloci)
const MAIN_PATH = 'highway';
// ---------- Strada principale ----------
// Ogni mappa nuova ha una strada che arriva da un bordo, attraversa l'isola seguendo il
// terreno ed esce dal bordo opposto. Sull'acqua passa su un ponte (dritto) con i pilastri;
// se lì un ponte non si può fare, su un terrapieno di sabbia.
// Da queste due estremità arrivano le auto dei nuovi abitanti.
// Dal 0.59.0 il tracciato lo fa generateMainRoad più in basso ("Tracciato armonioso": terreno sistemato intorno alla
// strada, isolotto e ponte sul mare); quello di qui sotto (generateMainRoadOld) resta come riserva se l'altro non riesce.

// Coda con priorità (min-heap) per la ricerca del percorso
class MinHeap {
  constructor() { this.keys = []; this.vals = []; }
  get size() { return this.vals.length; }
  push(val, key) {
    const k = this.keys, v = this.vals;
    let i = v.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.keys, v = this.vals, top = v[0];
    const lk = k.pop(), lv = v.pop();
    if (v.length) {
      let i = 0;
      const n = v.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

// Quota "di strada" di un tile: l'acqua conta come 1 (il terrapieno)
function roadgenElev(t) { return t.type === T.WATER ? 1 : t.elev; }

// Cerca il percorso migliore dal tile (sx, sy) al bordo opposto.
// Regole (le stesse delle rampe): si sale o si scende di un livello alla volta, si sale
// solo andando dritti e dopo una discesa si prosegue dritti, così ogni rampa funziona.
function mainRoadSearch(sx, sy, horizontal, twin, opt) {
  const CURVE = opt ? opt.curve : 2.5, EDGE = opt ? opt.edge : 0, HW = opt ? opt.hw : 1.2, WATERC = opt ? opt.water : 3;   // regole del tracciato armonioso (MAIN_GRADE)
  // twin (strada a due carreggiate): oltre alle regole di sempre, prima e dopo una curva due tile in piano,
  // altrimenti la rampa di una fila finisce nella curva dell'altra e la strada si spezza.
  // Stato = (tile, direzione, c) con c = 3 * a + f: a = tile dritti dopo l'ultima curva, f = tile in piano
  // dopo l'ultima salita o discesa (tutti e due al massimo 2)
  const N = game.size, C = twin ? 9 : 1, S = N * N * 4 * C;
  const g = new Float32Array(S).fill(Infinity);
  const came = new Int32Array(S).fill(-1);
  const closed = new Uint8Array(S);
  const heap = new MinHeap();
  const h = (x, y) => (horizontal ? N - 1 - x : N - 1 - y);
  const cost = t => (t.type === T.WATER ? WATERC : t.type === T.FOREST ? 1.4 : t.type === T.ROCK ? 3 : 1);
  const d0 = horizontal ? 1 : 2;
  const s0 = ((sy * N + sx) * 4 + d0) * C + (C - 1);
  g[s0] = 0;
  heap.push(s0, h(sx, sy));
  while (heap.size) {
    const s = heap.pop();
    if (closed[s]) continue;
    closed[s] = 1;
    const c = s % C, sd = (s - c) / C, dir = sd & 3, k = sd >> 2, x = k % N, y = (k / N) | 0;
    const ca = (c / 3) | 0, cf = c % 3;
    if (horizontal ? x === N - 1 : y === N - 1) {
      const path = [];
      for (let q = s; q !== -1; q = came[q]) { const kk = Math.floor(q / C) >> 2; path.push([kk % N, (kk / N) | 0]); }
      return path.reverse();
    }
    const e = roadgenElev(game.map[y][x]);
    const wet = game.map[y][x].type === T.WATER;   // sull'acqua si va dritti (diventerà un ponte)
    const px = x - DIRS[dir].dx, py = y - DIRS[dir].dy;
    const cameDown = s !== s0 && inMap(px, py) && roadgenElev(game.map[py][px]) > e;
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (dir + 2) % 4) continue;
      if (cameDown && nd !== dir) continue;      // questo tile sarà una rampa: si va dritti
      if (wet && nd !== dir) continue;
      const nx = x + DIRS[nd].dx, ny = y + DIRS[nd].dy;
      if (!inMap(nx, ny)) continue;
      if (twin && (nx === 0 || ny === 0 || nx === N - 1 || ny === N - 1) && !(horizontal ? nx === N - 1 : ny === N - 1)) continue;   // niente lungo i bordi
      const nt = game.map[ny][nx];
      if (nt.type === T.SNOW) continue;
      const ne = roadgenElev(nt);
      if (Math.abs(ne - e) > 1) continue;
      if (ne > e && nd !== dir) continue;        // si sale solo andando dritti
      if (EDGE && nd !== dir) { const al = horizontal ? x : y; if (al < EDGE || al > N - 1 - EDGE) continue; }   // niente curve appena entrati o prima di uscire
      let nc = 0;
      if (twin) {
        let a = ca, f = cf;
        const chg = ne !== e || (nt.type === T.WATER) !== wet;   // salita, discesa, entrata o uscita dall'acqua
        if (nd !== dir) { if (f < 2 || a < 2 || chg) continue; a = 0; }
        else if (chg) { if (a < 2) continue; a = Math.min(2, a + 1); f = 0; }
        else { a = Math.min(2, a + 1); f = Math.min(2, f + 1); }
        nc = 3 * a + f;
      }
      const ns = ((ny * N + nx) * 4 + nd) * C + nc;
      const ng = g[s] + cost(nt) + (nd !== dir ? CURVE : 0) + (ne !== e ? 1 : 0); // le curve costano: tratti lunghi e dritti
      if (ng < g[ns]) { g[ns] = ng; came[ns] = s; heap.push(ns, ng + HW * h(nx, ny)); }
    }
  }
  return null;
}

// Crea la strada principale e restituisce le sue estremità sul bordo.
// È un'autostrada a carreggiate (richiesta dell'utente del 30/11: quella a una carreggiata non c'è più):
// la fila del percorso va dal primo capo all'ultimo, la fila a sinistra va al contrario.
// Se la seconda fila non ci sta (percorso che si ripiega su se stesso) resta l'autostrada di prima.
function generateMainRoadOld() {
  const N = game.size;
  game.mainPath = null;
  let path = null, twin = null, M = 0;
  const dirOf = (a, b) => DIRS.findIndex(D => D.dx === b[0] - a[0] && D.dy === b[1] - a[1]);
  const dIn = k => (k > 0 ? dirOf(path[k - 1], path[k]) : dirOf(path[0], path[1]));
  const dOut = k => (k < M - 1 ? dirOf(path[k], path[k + 1]) : dIn(k));
  // prova alcune posizioni e direzioni finché trova un percorso: prima tanti tentativi a due carreggiate
  // (con 6 ogni tanto non si trovava e la principale restava a una carreggiata, senza spartitraffico: segnalazione dell'utente)
  const TWIN_TRIES = 18;
  for (let attempt = 0; attempt < TWIN_TRIES + 6 && !path; attempt++) {
    const tw = MAIN_TWIN && attempt < TWIN_TRIES && N <= 1024;   // se a due carreggiate non si trova, a una (e solo nelle grandezze del gioco: memoria)
    const at = tw ? attempt : attempt - TWIN_TRIES;
    const horizontal = hash(game.seed, at, 1) < 0.5;
    const off = Math.floor((hash(game.seed, at, 2) - 0.5) * N / (at < 6 ? 3 : 2));
    const a = Math.max(2, Math.min(N - 3, Math.floor(N / 2) + off));
    path = horizontal ? mainRoadSearch(0, a, true, tw) : mainRoadSearch(a, 0, false, tw);
    if (!path) continue;
    M = path.length;
    twin = tw ? mainTwinRow(path, dIn, dOut) : null;
    if (tw && !twin) path = null;   // la seconda fila non ci sta: si prova da un'altra parte
  }
  if (!path) return [];
  const path2 = MAIN_TWIN && twin ? twin.tiles : null;
  const mainPath = path2 ? 'motorway' : MAIN_PATH;
  // tratti sull'acqua: dal tile di terra prima a quello dopo
  const wet = ([x, y]) => game.map[y][x].type === T.WATER;
  const runs = [];
  for (let i = 0; i < M; i++) {
    if (!wet(path[i])) continue;
    let j = i;
    while (j + 1 < M && wet(path[j + 1])) j++;
    runs.push([i, j]);
    i = j;
  }
  const isBridgeTile = new Set();
  for (const [i, j] of runs) if (i > 0 && j < M - 1) for (let k = i; k <= j; k++) isBridgeTile.add(k);
  const lay = (x, y, dir) => {
    const t = game.map[y][x];
    if (t.type === T.FOREST) t.type = T.GRASS;
    setPath(x, y, mainPath);
    if (path2) t.dir = dir;
    t.main = true;
  };
  // seconda fila: il terreno prende la quota della fila principale accanto (prima, così le rampe vanno uguali)
  if (path2) path2.forEach(([x, y], k) => {
    const src = twin.src[k];
    if (isBridgeTile.has(src)) return;
    const [mx, my] = path[src], m = game.map[my][mx], t = game.map[y][x];
    const e = m.type === T.WATER ? 1 : m.elev;
    if (t.type === T.WATER || t.elev !== e) { t.type = t.type === T.WATER || m.type === T.WATER || m.type === T.SAND ? T.SAND : t.type === T.SNOW ? T.ROCK : t.type; t.elev = e; }
  });
  path.forEach(([x, y], k) => {
    if (isBridgeTile.has(k)) return;   // qui ci va il ponte: l'acqua resta
    const t = game.map[y][x];
    if (t.type === T.WATER) { t.type = T.SAND; t.elev = 1; }  // terrapieno (acqua sul bordo della mappa)
    lay(x, y, dOut(k));
  });
  if (path2) path2.forEach(([x, y], k) => {
    if (isBridgeTile.has(twin.src[k])) return;
    const p = k > 0 ? path2[k - 1] : null, q = path2[k + 1];
    lay(x, y, p ? dirOf([x, y], p) : dirOf(q, [x, y]));
  });
  for (const [x, y] of path) if (game.map[y][x].path) fillDips(x, y);
  if (path2) for (const [x, y] of path2) if (game.map[y][x].path) fillDips(x, y);
  updateRoundabouts();
  for (const [i, j] of runs) {
    if (i === 0 || j === M - 1) continue;
    const a = path[i - 1], b = path[j + 1];
    const plans = [planBridge({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, mainPath)];
    let rows2 = [];
    if (path2) {   // il ponte della seconda fila, parallelo, nel senso contrario
      const L = (dOut(i - 1) + 3) % 4;
      const a2 = [a[0] + DIRS[L].dx, a[1] + DIRS[L].dy], b2 = [b[0] + DIRS[L].dx, b[1] + DIRS[L].dy];
      plans.push(planBridge({ x: b2[0], y: b2[1] }, { x: a2[0], y: a2[1] }, mainPath));
      rows2 = path2.filter((_, k) => twin.src[k] >= i && twin.src[k] <= j);
    }
    if (plans.every(p => p.ok)) { for (const p of plans) buildBridge(p, { free: true, main: true, path: mainPath }); continue; }
    // il ponte non va: terrapieno di sabbia come prima
    for (let k = i; k <= j; k++) { const [x, y] = path[k], t = game.map[y][x]; t.type = T.SAND; t.elev = 1; lay(x, y, dOut(k)); }
    for (const [x, y] of rows2) {
      const t = game.map[y][x]; t.type = T.SAND; t.elev = 1;
      const k = path2.findIndex(p => p[0] === x && p[1] === y), p = path2[k - 1];
      lay(x, y, dirOf([x, y], p));
    }
    updateRoundabouts();
  }
  game.mainPath = path;   // per la linea elettrica già pronta (generatePowerLine)
  const ends = [{ x: path[0][0], y: path[0][1] }, { x: path[M - 1][0], y: path[M - 1][1] }];
  if (path2) ends.push({ x: path2[0][0], y: path2[0][1] }, { x: path2[path2.length - 1][0], y: path2[path2.length - 1][1] });
  return ends;
}

// false = strada principale a una carreggiata (come prima)
const MAIN_TWIN = true;

// Seconda fila della strada principale: i tile a sinistra del percorso, nell'ordine del percorso
// (nelle curve a destra si aggiunge l'angolo di fuori, in quelle a sinistra l'angolo di dentro è uno solo).
// src[k] = indice del tile del percorso accanto. null se non ci sta.
function mainTwinRow(path, dIn, dOut) {
  const N = game.size, M = path.length;
  const onPath = new Set(path.map(([x, y]) => y * N + x));
  const tiles = [], src = [];
  const add = (x, y, k) => {
    if (onPath.has(y * N + x)) return;
    const last = tiles[tiles.length - 1];
    if (last && last[0] === x && last[1] === y) return;
    if (last && Math.abs(last[0] - x) + Math.abs(last[1] - y) === 2) {   // diagonale: l'angolo di fuori
      const c = [[last[0], y], [x, last[1]]].find(([cx, cy]) => !onPath.has(cy * N + cx));
      if (!c) return;
      tiles.push(c); src.push(k);
    }
    tiles.push([x, y]); src.push(k);
  };
  for (let k = 0; k < M; k++) {
    const [x, y] = path[k];
    for (const d of [dIn(k), dOut(k)]) { const L = (d + 3) % 4; add(x + DIRS[L].dx, y + DIRS[L].dy, k); }
  }
  // controlli: tutti dentro la mappa, attaccati uno all'altro, mai due volte lo stesso tile, capi sul bordo
  const seen = new Set();
  for (let k = 0; k < tiles.length; k++) {
    const [x, y] = tiles[k];
    if (!inMap(x, y) || seen.has(y * N + x)) return null;
    seen.add(y * N + x);
    if (k && Math.abs(tiles[k - 1][0] - x) + Math.abs(tiles[k - 1][1] - y) !== 1) return null;
    const t = game.map[y][x];
    if (t.building || t.bridge) return null;
  }
  const border = ([x, y]) => x === 0 || y === 0 || x === N - 1 || y === N - 1;
  if (tiles.length < 2 || !border(tiles[0]) || !border(tiles[tiles.length - 1])) return null;
  return { tiles, src };
}

// Linea elettrica già pronta (richiesta dell'utente del 30/11: come l'autostrada, così non si deve portare
// la corrente da fuori mappa). Seconda versione (richiesta dell'utente: non proprio di fianco alla strada, e a
// volte c'erano tralicci "che non andavano da nessuna parte"): i tralicci corrono a circa POWERLINE.off tile
// dalla strada principale, sempre dallo stesso lato (quello con più terra), uno ogni POWERLINE.step tile di
// strada e mai più lontani di ELEC.pylonRange; sul bordo della mappa ce n'è SOLO uno a ogni capo (= fuori
// mappa: compra e vende). Al giocatore basta una sottostazione vicino a un traliccio.
const POWERLINE = { off: 6, step: 5.5, minRoad: 3, smooth: 6 };
function generatePowerLine() {
  const path = game.mainPath, N = game.size;
  if (!path || path.length < 8) return 0;
  const money = game.money, rot = game.rotation;
  const border = (x, y) => x === 0 || y === 0 || x === N - 1 || y === N - 1;
  const mainSet = new Set(path.map(([x, y]) => y * N + x));
  for (const k of game.pathKeys) { const x = k % N, y = (k - x) / N; if (game.map[y][x].main) mainSet.add(k); }   // anche la seconda fila
  const roadDist = (x, y) => { let best = 99; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (mainSet.has((y + dy) * N + x + dx)) best = Math.min(best, Math.max(Math.abs(dx), Math.abs(dy))); return best; };
  const free = (x, y) => inMap(x, y) && !game.map[y][x].path && !game.map[y][x].building && !game.map[y][x].bridge && checkTool('pylon', x, y) === null;
  const put = (x, y) => { game.money = 1e9; const ok = useTool('pylon', x, y).ok; game.money = money; return ok; };
  // linea di riferimento: la strada spostata di lato di POWERLINE.off e lisciata (niente gomiti nelle curve)
  const M = path.length, W = POWERLINE.smooth;
  const tan = k => { const a = path[Math.max(0, k - W)], b = path[Math.min(M - 1, k + W)]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const lineFor = side => {
    const raw = path.map(([x, y], k) => { const [tx, ty] = tan(k); return [x - ty * side * POWERLINE.off, y + tx * side * POWERLINE.off]; });
    return raw.map((_, k) => { let sx = 0, sy = 0, c = 0; for (let j = Math.max(0, k - W); j <= Math.min(M - 1, k + W); j++) { sx += raw[j][0]; sy += raw[j][1]; c++; } return [sx / c, sy / c]; });
  };
  // lato con più terra libera
  const score = [1, -1].map(side => lineFor(side).filter(([x, y], k) => k % 3 === 0 && free(Math.round(x), Math.round(y))).length);
  const side = score[0] >= score[1] ? 1 : -1, ref = lineFor(side);
  const pts = [];
  // il tile libero più vicino a (tx, ty), entro rad, che resta collegato all'ultimo traliccio
  const near = (tx, ty, rad, last, end) => {
    const c = [];
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) c.push([Math.round(tx) + dx, Math.round(ty) + dy]);
    c.sort((a, b) => Math.hypot(a[0] - tx, a[1] - ty) - Math.hypot(b[0] - tx, b[1] - ty));
    for (const [x, y] of c) {
      if (!free(x, y) || border(x, y) !== !!end) continue;
      if (last && Math.hypot(x - last[0], y - last[1]) > ELEC.pylonRange - 0.3) continue;
      if (!end && roadDist(x, y) < POWERLINE.minRoad) continue;
      if (put(x, y)) return [x, y];
    }
    return null;
  };
  // capo della linea: sul bordo, dove la linea di riferimento esce dalla mappa
  const onBorder = ([x, y], [ex, ey]) => ex === 0 || ex === N - 1 ? [ex, Math.max(0, Math.min(N - 1, Math.round(y)))] : [Math.max(0, Math.min(N - 1, Math.round(x))), ey];
  let last = null;
  const b0 = onBorder(ref[0], path[0]);
  last = near(b0[0], b0[1], 3, null, true);
  if (last) pts.push(last);
  for (let k = 1; k < M; k++) {
    if (!last) { last = near(ref[k][0], ref[k][1], 2, null, false); if (last) pts.push(last); continue; }
    if (Math.hypot(ref[k][0] - last[0], ref[k][1] - last[1]) < POWERLINE.step && k < M - 1) continue;
    let p = null;
    for (let back = 0; back < 6 && !p; back++) {   // se lì non si può, un po' più indietro lungo la linea
      const q = ref[Math.max(1, k - back)];
      if (Math.hypot(q[0] - last[0], q[1] - last[1]) < 3) break;
      p = near(q[0], q[1], 2, last, false);
    }
    if (!p) p = near(ref[k][0], ref[k][1], 3, last, false);
    if (p) { pts.push(p); last = p; }
  }
  const b1 = onBorder(ref[M - 1], path[M - 1]);
  const end = near(b1[0], b1[1], 3, last, true);
  if (end) pts.push(end);
  game.money = money; game.rotation = rot;
  return pts.length;
}

// ---------- Tracciato armonioso della strada principale (0.59.0, 23/12, l'utente: "ogni volta che viene generata
// l'autostrada principale si crea sempre un terreno un po' brutto ... deve essere più armonioso") ----------
// Prima la principale seguiva il terreno com'era: saliva e scendeva a ogni gradino (anche su e giù in pochi tile),
// faceva piccoli zig-zag, la fila accanto prendeva la quota della prima lasciando pareti e buche di fianco, e sul
// mare vicino al bordo passava su una striscia di sabbia lunga anche 40 tile (che tagliava il mare in due: le navi
// non passavano). Adesso, come un'autostrada vera, il terreno si sistema intorno alla strada:
//  1) LINEA: tra le linee che attraversano la mappa (mainRoadLines) si prova prima quella con più terra e meno
//     montagna (con un po' di caso dal seme); nella ricerca le curve costano di più e niente curve vicino ai bordi.
//  2) PROFILO (mainRoadProfile): la quota della strada lungo il percorso è scelta tutta insieme (programmazione
//     dinamica): costa allontanarsi dal terreno (al quadrato: niente trincee profonde), costa ogni rampa, costano
//     molto una salita e una discesa vicine (dossi e buche), niente rampe vicino a curve, ponti e bordi.
//  3) TERRENO (mainRoadBuild): strada e fila accanto alla quota del profilo, una banchina di un tile per lato alla
//     stessa quota (senza alberi), poi un gradino largo due tile e da lì il terreno naturale (MAIN_GRADE.steps).
//  4) MARE AL BORDO: poco mare = la terra arriva fino al bordo (un piccolo capo); tanto mare = un isolotto sul bordo
//     e un ponte vero fino alla costa (le navi ci passano sotto).
// Se alla fine la strada non risulta tutta collegata si rimette il terreno com'era e si usa il generatore di prima
// (generateMainRoadOld). I salvataggi non cambiano: il terreno della strada sta nelle differenze.
var MAIN_GRADE = {
  on: !(typeof window !== 'undefined' && window.__oldMainRoad),   // nelle prove che spianano e costruiscono in posti fissi: window.__oldMainRoad = true (o MAIN_GRADE.on = false prima di newGame) = la mappa di sempre
  curve: 5, edge: 8, hw: 1.2, water: 3,     // ricerca: costo di una curva (prima 2.5) e dell'acqua, niente curve entro `edge` tile dai bordi
  line: { mount: 1, rough: 1, mid: 0.08, rnd: 0.05 },   // scelta della linea: peso di montagna e gradini rispetto all'acqua, centro della mappa, caso
  tries: [8, 4],                   // ricerche al massimo (mappe fino a 256, 512; nelle 1024 una sola: dura più di un secondo)
  tight: 10, straight: 4, retry: 3,   // due curve più vicine di `tight` tile: la stessa linea con le curve `straight` volte più care, poi altre `retry` linee, e si tiene la migliore
  ramp: 5,                         // profilo: costo di una rampa
  hump: 9, humpCost: 3,            // una salita e una discesa (o il contrario) più vicine di `hump` tile
  near: 5, nearCost: 1.5,          // due rampe nello stesso verso più vicine di `near` tile
  bridgeSlope: 6,                  // un ponte con le teste a quote diverse
  islet: 5, cape: 6,               // mare al bordo: fino a `cape` tile si riempie, oltre isolotto di `islet` tile + ponte
  isletW: 4.2,                     // mezza larghezza dell'isolotto sul bordo
  steps: [0, 0, 1, 0, 1, 1], reach: 12,   // ai lati: di quanto il terreno può staccarsi in più a ogni tile dalla strada (banchina in piano, un gradino largo 2, poi libero)
};

// Linee che attraversano la mappa (orizzontali e verticali), dalla migliore: poca acqua, poca montagna, pochi gradini,
// un po' verso il centro, e un po' di caso dal seme (così le mappe non sono tutte uguali).
function mainRoadLines() {
  const N = game.size, out = [], step = Math.max(2, Math.round(N / 48)), W = MAIN_GRADE.line;
  for (const horizontal of [true, false]) for (let a = Math.round(N * 0.2); a <= Math.round(N * 0.8); a += step) {
    let water = 0, rough = 0, mount = 0, prev = -1;
    for (let i = 0; i < N; i++) {
      const t = horizontal ? game.map[a][i] : game.map[i][a];
      if (t.type === T.WATER) { water++; prev = -1; continue; }
      if (t.type === T.ROCK || t.type === T.SNOW) mount++;
      if (prev >= 0 && t.elev !== prev) rough++;
      prev = t.elev;
    }
    const mid = Math.abs(a - N / 2) / N;
    out.push({ horizontal, a, score: water + W.mount * mount + W.rough * rough + N * (W.mid * mid + W.rnd * hash(game.seed, a, horizontal ? 31 : 37)) });
  }
  out.sort((p, q) => p.score - q.score);
  const pick = [];   // non due volte quasi la stessa linea
  for (const L of out) if (pick.every(p => p.horizontal !== L.horizontal || Math.abs(p.a - L.a) >= N / 12)) pick.push(L);
  return pick;
}

// Quota della strada per ogni tile del percorso (null sotto i ponti).
//   sect[k] = [[quota naturale, peso], ...] dei tile di traverso; lock[k] = 1: tra k-1 e k la quota non cambia;
//   deck[k] = 1: tile sotto un ponte (niente terreno).
function mainRoadProfile(M, sect, lock, deck) {
  const G = MAIN_GRADE, EM = MAX_ELEV, GH = G.hump, R = GH + 1, NS = 2 * R, SZ = (EM + 1) * NS;
  const tileCost = (k, e) => { let c = 0; for (const [h, w] of sect[k]) { const d = e - h; c += w * d * d; } return c; };
  let cur = new Float64Array(SZ).fill(Infinity);
  const back = new Array(M).fill(null), order = [];
  for (let k = 0; k < M; k++) if (!deck[k]) order.push(k);
  if (!order.length) return null;
  const k0 = order[0];
  for (let e = 1; e <= EM; e++) cur[e * NS + GH] = tileCost(k0, e);
  for (let oi = 1; oi < order.length; oi++) {
    const k = order[oi], kp = order[oi - 1], nxt = new Float64Array(SZ).fill(Infinity), bk = new Int32Array(SZ).fill(-1);
    const span = k - kp;   // > 1: in mezzo c'è un ponte
    for (let e = 1; e <= EM; e++) for (let s = 0; s < NS; s++) {
      const c0 = cur[e * NS + s];
      if (c0 === Infinity) continue;
      const dir = s >= R ? 1 : 0, r = s % R;
      if (span > 1) {   // ponte da testa a testa: meglio in piano
        const lim = Math.min(2, span - 1);
        for (let d = -lim; d <= lim; d++) {
          const ne = e + d; if (ne < 1 || ne > EM) continue;
          const c = c0 + G.bridgeSlope * Math.abs(d) + tileCost(k, ne), ni = ne * NS + GH;
          if (c < nxt[ni]) { nxt[ni] = c; bk[ni] = e * NS + s; }
        }
        continue;
      }
      for (let d = lock[k] ? 0 : -1; d <= (lock[k] ? 0 : 1); d++) {
        const ne = e + d; if (ne < 1 || ne > EM) continue;
        let c = c0 + tileCost(k, ne), ns;
        if (!d) ns = dir * R + Math.min(GH, r + 1);
        else {
          const nd = d > 0 ? 1 : 0;
          c += G.ramp;
          if (r < GH) c += nd === dir ? G.nearCost * Math.max(0, G.near - r) : G.humpCost * (GH - r);
          ns = nd * R;
        }
        const ni = ne * NS + ns;
        if (c < nxt[ni]) { nxt[ni] = c; bk[ni] = e * NS + s; }
      }
    }
    cur = nxt; back[k] = bk;
  }
  let best = -1, bc = Infinity;
  for (let i = 0; i < SZ; i++) if (cur[i] < bc) { bc = cur[i]; best = i; }
  if (best < 0) return null;
  const E = new Array(M).fill(null);
  for (let oi = order.length - 1; oi >= 0; oi--) {
    const k = order[oi];
    E[k] = (best / NS) | 0;
    if (oi) best = back[k][best];
  }
  return E;
}

// Rimette il terreno com'era appena generato e toglie strade e ponti (se il tracciato nuovo non è riuscito)
function mainRoadUndo() {
  const N = game.size, B = game.base;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = game.map[y][x], i = y * N + x;
    t.type = B.type[i]; t.elev = B.elev[i];
    t.path = null; t.main = false; t.rb = null; delete t.dir; delete t.bridge;
  }
  game.pathKeys = new Set();
  game.pathVer = (game.pathVer || 0) + 1;
  resetBridges();
  game.mainPath = null;
}

function generateMainRoad() {
  if (!MAIN_GRADE.on || !game.base) return generateMainRoadOld();
  game.mainOld = false;
  let found = null;
  try { found = mainRoadFind(); } catch (err) { found = null; }
  // prima con i ponti allungati dove la fila accanto è in acqua, poi senza; se non va, il generatore di prima
  if (found) for (const ext of [true, false]) {
    let ends = null;
    try { ends = mainRoadBuild(found, ext); } catch (err) { if (typeof console !== 'undefined') console.warn('strada principale: ' + err.message); }
    if (ends) return ends;
    mainRoadUndo();
  }
  game.mainOld = true;
  return generateMainRoadOld();
}

// Il percorso (e la fila accanto): prima le linee migliori con le regole nuove, poi come prima
function mainRoadFind() {
  const N = game.size, G = MAIN_GRADE;
  let path = null, twin = null, M = 0;
  const dirOf = (a, b) => DIRS.findIndex(D => D.dx === b[0] - a[0] && D.dy === b[1] - a[1]);
  const dIn = k => (k > 0 ? dirOf(path[k - 1], path[k]) : dirOf(path[0], path[1]));
  const dOut = k => (k < M - 1 ? dirOf(path[k], path[k + 1]) : dIn(k));
  const lines = mainRoadLines();
  const NEW_TRIES = Math.min(10, lines.length), TWIN_TRIES = NEW_TRIES + 8;
  // curve troppo vicine tra loro (zig-zag)
  const tight = () => { let n = 0, last = -99; for (let k = 1; k < M - 1; k++) if (dIn(k) !== dOut(k)) { if (k - last < G.tight) n++; last = k; } return n; };
  let best = null, more = 0, done = 0;
  const maxS = N > 512 ? 1 : N > 256 ? G.tries[1] : G.tries[0];   // quante ricerche al massimo una volta trovato un percorso (a numero, non a tempo: lo stesso seme dà sempre la stessa strada)
  for (let attempt = 0; attempt < TWIN_TRIES + 6; attempt++) {
    if (best && attempt >= NEW_TRIES) break;
    const tw = MAIN_TWIN && attempt < TWIN_TRIES && N <= 1024;
    let horizontal, a, opt = null;
    if (attempt < NEW_TRIES) { horizontal = lines[attempt].horizontal; a = lines[attempt].a; opt = G; }
    else {   // come prima: posizione dal seme, regole di prima
      const at = tw ? attempt - NEW_TRIES : attempt - TWIN_TRIES;
      horizontal = hash(game.seed, at, 1) < 0.5;
      const off = Math.floor((hash(game.seed, at, 2) - 0.5) * N / (at < 6 ? 3 : 2));
      a = Math.floor(N / 2) + off;
    }
    a = Math.max(2, Math.min(N - 3, a));
    // se esce uno zig-zag (un piccolo scarto per girare intorno a uno stagno o a una roccia), la stessa linea con le
    // curve molto più care: va dritta e lo stagno lo passa con un ponte
    for (const mult of !opt ? [1] : N > 512 ? [G.straight] : [1, G.straight]) {   // mappa enorme: una ricerca dura più di un secondo, subito quella dritta
      if (best && done >= maxS) break;
      done++;
      const o = opt && mult !== 1 ? Object.assign({}, opt, { curve: opt.curve * mult }) : opt;
      path = horizontal ? mainRoadSearch(0, a, true, tw, o) : mainRoadSearch(a, 0, false, tw, o);
      if (!path) continue;
      M = path.length;
      twin = tw ? mainTwinRow(path, dIn, dOut) : null;
      if (tw && !twin) continue;
      const sc = opt ? tight() : 0;
      if (!best || sc < best.sc) best = { path, twin, sc };
      if (!sc) break;
    }
    if (best && (!best.sc || ++more > G.retry || done >= maxS)) break;
  }
  if (!best) return null;
  path = best.path; twin = best.twin; M = path.length;
  if (!path || M < 16) return null;
  return { path, twin };
}

// Costruisce terreno, strada e ponti lungo il percorso trovato. ext = i ponti coprono anche i tile dove è in acqua
// solo la fila accanto (se no lì si riempie: un tile di sabbia dentro il fiume). null = non riuscito.
function mainRoadBuild(found, ext) {
  const N = game.size, G = MAIN_GRADE, path = found.path, twin = found.twin, M = path.length;
  game.mainPath = null;
  const dirOf = (a, b) => DIRS.findIndex(D => D.dx === b[0] - a[0] && D.dy === b[1] - a[1]);
  const dIn = k => (k > 0 ? dirOf(path[k - 1], path[k]) : dirOf(path[0], path[1]));
  const dOut = k => (k < M - 1 ? dirOf(path[k], path[k + 1]) : dIn(k));
  const P2 = MAIN_TWIN && twin ? twin.tiles : null, src = twin ? twin.src : null;
  const mainPath = P2 ? 'motorway' : MAIN_PATH;
  const isW = (x, y) => game.map[y][x].type === T.WATER;
  const twinOf = new Array(M).fill(null);
  if (P2) P2.forEach((p, q) => { const k = src[q]; (twinOf[k] || (twinOf[k] = [])).push(p); });
  // ----- acqua lungo il percorso: ponti, isolotti, capi -----
  const curve = new Uint8Array(M);
  for (let k = 1; k < M - 1; k++) if (dIn(k) !== dOut(k)) curve[k] = 1;
  const nearCurve = k => { for (let q = k - 3; q <= k + 3; q++) if (q >= 0 && q < M && curve[q]) return true; return false; };
  const wet = new Uint8Array(M);
  for (let k = 0; k < M; k++) {
    if (isW(path[k][0], path[k][1])) wet[k] = 1;
    else if (ext && twinOf[k] && twinOf[k].length === 1 && isW(twinOf[k][0][0], twinOf[k][0][1]) && !nearCurve(k)) wet[k] = 1;
  }
  const mode = new Uint8Array(M);   // 0 = a terra, 1 = sotto un ponte, 2 = acqua riempita (isolotto o capo)
  const spans = [];                 // ponti: [indice della testa prima, indice della testa dopo]
  const islets = [];                // [indice sul bordo, verso (+1 = dall'inizio, -1 = dalla fine), lunghezza, si restringe]
  for (let i = 0; i < M; i++) {
    if (!wet[i]) continue;
    let j = i;
    while (j + 1 < M && wet[j + 1]) j++;
    const len = j - i + 1;
    if (i === 0 && j === M - 1) return null;
    if (i === 0) {
      if (len <= G.cape) { for (let k = i; k <= j; k++) mode[k] = 2; islets.push([0, 1, len, false]); }
      else { for (let k = 0; k <= j; k++) mode[k] = k < G.islet ? 2 : 1; spans.push([G.islet - 1, j + 1]); islets.push([0, 1, G.islet, true]); }
    } else if (j === M - 1) {
      if (len <= G.cape) { for (let k = i; k <= j; k++) mode[k] = 2; islets.push([M - 1, -1, len, false]); }
      else { for (let k = i; k < M; k++) mode[k] = k >= M - G.islet ? 2 : 1; spans.push([i - 1, M - G.islet]); islets.push([M - 1, -1, G.islet, true]); }
    } else { for (let k = i; k <= j; k++) mode[k] = 1; spans.push([i - 1, j + 1]); }
    i = j;
  }
  // ----- sezione di traverso di ogni tile: quote naturali di strada, fila accanto e banchine -----
  const landE = (x, y) => { if (!inMap(x, y)) return null; const t = game.map[y][x]; return t.type === T.WATER ? null : t.elev; };
  const sect = new Array(M), deck = new Uint8Array(M), lock = new Uint8Array(M);
  for (let k = 0; k < M; k++) {
    const out = [], [x, y] = path[k];
    deck[k] = mode[k] === 1 ? 1 : 0;
    if (mode[k] === 2) out.push([1, 6]);
    else if (mode[k] === 0) {
      const e0 = landE(x, y); if (e0 != null) out.push([e0, 1]);
      for (const [tx, ty] of twinOf[k] || []) { const e = landE(tx, ty); if (e != null) out.push([e, 1]); }
      const d = dOut(k), Rd = DIRS[(d + 1) % 4], Ld = DIRS[(d + 3) % 4], lw = P2 ? 2 : 1;
      for (const [sx, sy] of [[x + Rd.dx, y + Rd.dy], [x + lw * Ld.dx, y + lw * Ld.dy]]) { const e = landE(sx, sy); if (e != null) out.push([e, 0.5]); }
      if (!out.length) out.push([1, 1]);
    }
    sect[k] = out;
  }
  for (let k = 0; k < M; k++) {
    if (k < 3 || k > M - 3 || mode[k] === 2 || (k > 0 && mode[k - 1] === 2)) lock[k] = 1;
    if (curve[k]) for (let q = k - 2; q <= k + 4; q++) if (q >= 0 && q < M) lock[q] = 1;
  }
  for (const [a, b] of spans) for (const q of [a - 1, a, b + 1, b + 2]) if (q > 0 && q < M) lock[q] = 1;
  const E = mainRoadProfile(M, sect, lock, deck);
  if (!E) return null;
  // ----- terreno: strada, banchine e pendii -----
  const filled = new Set();   // tile di strada fatti sull'acqua (e, con -j-1, l'acqua accanto)
  const setE = (x, y, e) => {
    const t = game.map[y][x];
    if (t.type === T.WATER) t.type = e <= 1 ? T.SAND : T.GRASS;
    else if (t.type === T.SAND && e > 2) t.type = T.GRASS;
    else if (t.type === T.SNOW && e < t.elev) t.type = T.ROCK;
    t.elev = e;
  };
  const D = new Int16Array(N * N).fill(-1), LO = new Int8Array(N * N), HI = new Int8Array(N * N);
  let front = [];
  const road = (x, y, e) => {
    const i = y * N + x;
    if (isW(x, y)) filled.add(i);
    setE(x, y, e);
    if (D[i] !== 0) { D[i] = 0; LO[i] = HI[i] = e; front.push(i); }
  };
  path.forEach(([x, y], k) => { if (deck[k]) D[y * N + x] = -2; });
  if (P2) P2.forEach(([x, y], q) => { if (deck[src[q]]) D[y * N + x] = -2; });   // sotto il ponte della fila accanto: non si tocca
  path.forEach(([x, y], k) => { if (!deck[k]) road(x, y, E[k]); });
  if (P2) P2.forEach(([x, y], q) => { if (!deck[src[q]]) road(x, y, E[src[q]]); });
  for (const [k0, sgn, len, taper] of islets) mainRoadIslet(path, k0, sgn, dOut(k0), !!P2, D, len, taper);
  for (let d = 1; d <= G.reach && front.length; d++) {
    const next = [], g = G.steps[Math.min(d, G.steps.length - 1)];
    for (const i of front) {
      const x = i % N, y = (i - x) / N;
      for (let q = 0; q < 4; q++) {
        const nx = x + DIRS[q].dx, ny = y + DIRS[q].dy;
        if (!inMap(nx, ny)) continue;
        const j = ny * N + nx;
        if (D[j] === -1) { D[j] = d; LO[j] = LO[i] - g; HI[j] = HI[i] + g; next.push(j); if (d === 1 && filled.has(i)) filled.add(-j - 1); }
        else if (D[j] === d) { LO[j] = Math.max(LO[j], LO[i] - g); HI[j] = Math.min(HI[j], HI[i] + g); if (d === 1 && filled.has(i)) filled.add(-j - 1); }
      }
    }
    for (const j of next) {
      const x = j % N, y = (j - x) / N, t = game.map[y][x];
      if (LO[j] > HI[j]) LO[j] = HI[j] = Math.round((LO[j] + HI[j]) / 2);
      if (t.type === T.WATER) {
        // intorno alla strada fatta sull'acqua: una spiaggia, più larga qua e là
        if (d === 1 && filled.has(-j - 1)) { t.type = T.SAND; t.elev = 1; LO[j] = HI[j] = 1; filled.add(j); }
        else if (d === 2 && hash(x, y, game.seed + 71) < 0.45) { let f = 0; for (let q = 0; q < 4; q++) { const k2 = (y + DIRS[q].dy) * N + x + DIRS[q].dx; if (D[k2] === 1 && filled.has(k2)) f++; } if (f) { t.type = T.SAND; t.elev = 1; } }
        continue;
      }
      const lo = Math.max(1, LO[j]), hi = Math.max(1, HI[j]);
      const e = Math.max(lo, Math.min(hi, t.elev));
      if (e !== t.elev) setE(x, y, e);
      if (d === 1 && t.type === T.FOREST) t.type = T.GRASS;   // banchina senza alberi
    }
    front = next;
  }
  // ----- strade -----
  const lay = (x, y, dir) => {
    const t = game.map[y][x];
    if (t.type === T.FOREST) t.type = T.GRASS;
    setPath(x, y, mainPath);
    if (P2) t.dir = dir;
    t.main = true;
  };
  path.forEach(([x, y], k) => { if (!deck[k]) lay(x, y, dOut(k)); });
  if (P2) P2.forEach(([x, y], q) => {
    if (deck[src[q]]) return;
    const p = q > 0 ? P2[q - 1] : null, n = P2[q + 1];
    lay(x, y, p ? dirOf([x, y], p) : dirOf(n, [x, y]));
  });
  updateRoundabouts();
  // ----- ponti -----
  for (const [ia, ib] of spans) {
    const a = path[ia], b = path[ib];
    const plans = [planBridge({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, mainPath)];
    if (P2) {   // il ponte della fila accanto, parallelo, nel senso contrario
      const L = (dOut(ia) + 3) % 4;
      const a2 = [a[0] + DIRS[L].dx, a[1] + DIRS[L].dy], b2 = [b[0] + DIRS[L].dx, b[1] + DIRS[L].dy];
      if (!inMap(a2[0], a2[1]) || !inMap(b2[0], b2[1])) return null;
      plans.push(planBridge({ x: b2[0], y: b2[1] }, { x: a2[0], y: a2[1] }, mainPath));
    }
    if (!plans.every(p => p.ok)) return null;
    for (const p of plans) if (!buildBridge(p, { free: true, main: true, path: mainPath }).ok) return null;
  }
  // ----- controllo: tutta collegata, una fila e l'altra -----
  const linked = (A, B) => { const d = dirOf(A, B); return d >= 0 && roadLinked(A[0], A[1], d); };
  for (let k = 0; k < M - 1; k++) if (!deck[k] && !deck[k + 1] && !linked(path[k], path[k + 1])) return null;
  if (P2) for (let q = 0; q < P2.length - 1; q++) if (!deck[src[q]] && !deck[src[q + 1]] && !linked(P2[q], P2[q + 1])) return null;
  game.mainPath = path;
  const ends = [{ x: path[0][0], y: path[0][1] }, { x: path[M - 1][0], y: path[M - 1][1] }];
  if (P2) ends.push({ x: P2[0][0], y: P2[0][1] }, { x: P2[P2.length - 1][0], y: P2[P2.length - 1][1] });
  return ends;
}

// Terra sul bordo della mappa, dove la strada entra dal mare: un isolotto (mezza isola attaccata al bordo, più larga
// sul bordo e stretta verso il ponte) o un capo (taper falso: la costa che arriva fino al bordo), con la spiaggia
// intorno, l'erba in mezzo e qualche albero.
// k0 = indice del tile sul bordo, sgn = verso della strada dal bordo verso l'interno lungo il percorso, d = direzione
// di marcia lì, pair = due file, L = quanti tile di strada. D = distanze del terreno (sotto i ponti, -2, non si tocca).
function mainRoadIslet(path, k0, sgn, d, pair, D, L, taper) {
  const N = game.size, G = MAIN_GRADE, W = G.isletW;
  const [bx, by] = path[k0];
  const ax = DIRS[d].dx * sgn, ay = DIRS[d].dy * sgn;            // dal bordo verso l'interno
  const px = DIRS[(d + 1) % 4].dx, py = DIRS[(d + 1) % 4].dy;    // a destra della marcia; la fila accanto sta a sinistra
  const c0 = pair ? -0.5 : 0;                                    // centro della strada (in mezzo alle due file)
  const land = [];
  for (let t = 0; t < L; t++) {
    const base = taper ? W * Math.sqrt(Math.max(0, 1 - Math.pow((t + 0.35) / L, 2))) : W * 0.7;
    const half = side => Math.max(1.5, base + (pair ? 1 : 0.5) + (hash(bx + t * 7 + side * 3, by + t * 13, game.seed + 91) - 0.5));
    for (let s = -Math.ceil(W) - 3; s <= Math.ceil(W) + 3; s++) {
      if (Math.abs(s - c0) > half(s < c0 ? 0 : 1)) continue;
      const x = bx + ax * t + px * s, y = by + ay * t + py * s;
      if (!inMap(x, y)) continue;
      const i = y * N + x, tl = game.map[y][x];
      if (D[i] === -2 || tl.type !== T.WATER) continue;
      tl.type = T.SAND; tl.elev = 1; land.push([x, y]);
    }
  }
  // dentro (nessun lato sull'acqua): erba e qualche albero
  const inner = land.filter(([x, y]) => DIRS.every(q => { const nx = x + q.dx, ny = y + q.dy; return !inMap(nx, ny) || game.map[ny][nx].type !== T.WATER; }));
  for (const [x, y] of inner) game.map[y][x].type = hash(x, y, game.seed + 93) < 0.3 ? T.FOREST : T.GRASS;
}
