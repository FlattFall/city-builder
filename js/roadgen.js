// La strada principale è un'autostrada (scelta dell'utente: le auto vanno più veloci)
const MAIN_PATH = 'highway';
// ---------- Strada principale ----------
// Ogni mappa nuova ha una strada che arriva da un bordo, attraversa l'isola seguendo il
// terreno ed esce dal bordo opposto. Sull'acqua passa su un ponte (dritto) con i pilastri;
// se lì un ponte non si può fare, su un terrapieno di sabbia.
// Da queste due estremità arrivano le auto dei nuovi abitanti.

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
function mainRoadSearch(sx, sy, horizontal, twin) {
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
  const cost = t => (t.type === T.WATER ? 3 : t.type === T.FOREST ? 1.4 : t.type === T.ROCK ? 3 : 1);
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
      const ng = g[s] + cost(nt) + (nd !== dir ? 2.5 : 0) + (ne !== e ? 1 : 0); // le curve costano: tratti lunghi e dritti
      if (ng < g[ns]) { g[ns] = ng; came[ns] = s; heap.push(ns, ng + 1.2 * h(nx, ny)); }
    }
  }
  return null;
}

// Crea la strada principale e restituisce le sue estremità sul bordo.
// È un'autostrada a carreggiate (richiesta dell'utente del 30/11: quella a una carreggiata non c'è più):
// la fila del percorso va dal primo capo all'ultimo, la fila a sinistra va al contrario.
// Se la seconda fila non ci sta (percorso che si ripiega su se stesso) resta l'autostrada di prima.
function generateMainRoad() {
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
