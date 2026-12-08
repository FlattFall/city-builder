// ---------- Generazione del terreno ----------
// Restituisce una matrice N x N di tile:
// { type, elev, path (null/'road'/'dirt'/'rail'), field, building, rb (rotonda) }
// gen = versione del generatore (salvata nelle partite: le partite di prima si ricreano con quello di prima,
// perché nei salvataggi ci sono solo le differenze dal terreno generato)
const TERRAIN_GEN = 2;
function generateTerrain(seed, N, gen = TERRAIN_GEN) {
  return gen >= 2 ? generateTerrain2(seed, N) : generateTerrain1(seed, N);
}

// Prima versione (salvataggi fino alla 0.9.38)
function generateTerrain1(seed, N) {
  const scale = 0.045 * (64 / N) + 0.02; // le caratteristiche restano grandi anche con mappe grandi
  const map = [];
  for (let y = 0; y < N; y++) {
    const row = [];
    for (let x = 0; x < N; x++) {
      const dx = (x - N / 2) / (N / 2), dy = (y - N / 2) / (N / 2);
      const d = Math.sqrt(dx * dx + dy * dy);
      const v = fbm(x * scale * 1.6, y * scale * 1.6, seed) * 1.15 - d * d * 0.5;
      let type, elev;
      if (v < 0.32) { type = T.WATER; elev = 0; }
      else {
        elev = 1 + Math.floor((v - 0.32) / 0.09);
        if (v < 0.37) type = T.SAND;
        else if (v < 0.62) type = fbm(x * 0.12, y * 0.12, seed + 777) > 0.55 ? T.FOREST : T.GRASS;
        else if (v < 0.75) type = T.ROCK;
        else type = T.SNOW;
      }
      row.push({ type, elev, path: null, main: false, field: false, farm: null, building: null, rb: null });
    }
    map.push(row);
  }
  return map;
}

// Seconda versione (08/12, richiesta dell'utente: troppi dislivelli, si doveva sempre livellare; la sabbia solo
// vicino all'acqua, come una spiaggia o la riva di un lago, e non sempre):
// - la quota viene da un rumore più liscio (3 ottave invece di 5) e la pianura sale piano (un livello ogni 0.15
//   invece di 0.09): grandi pianure larghe; le montagne salgono più in fretta solo dove c'è roccia e neve;
// - poi si tolgono i gradini piccoli: tile alzati o abbassati da soli e pezzetti di quota diversa (filtro della
//   maggioranza, più passate);
// - la sabbia: solo entro 1-2 tile dall'acqua, a quota bassa, e solo dove il rumore delle spiagge lo vuole
//   (altrove la riva è d'erba).
function fbmSmooth(x, y, s) {
  let v = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < 3; i++) { v += noise(x * f, y * f, s + i * 101) * amp; tot += amp; amp /= 2; f *= 2; }
  return v / tot;
}
const TERRAIN2 = { sea: 0.32, plainStep: 0.2, plainTop: 0.3, hillStep: 0.06, rock: 0.62, snow: 0.75, beach: [0.47, 0.6], passes: 4 };
function generateTerrain2(seed, N) {
  const C = TERRAIN2;
  const scale = 0.045 * (64 / N) + 0.02;
  const V = new Float32Array(N * N), E = new Int16Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x - N / 2) / (N / 2), dy = (y - N / 2) / (N / 2), d2 = dx * dx + dy * dy;
    // forma delle coste come prima (5 ottave), quota da un rumore più liscio
    const shape = fbm(x * scale * 1.6, y * scale * 1.6, seed) * 1.15 - d2 * 0.5;
    const smooth = fbmSmooth(x * scale * 1.6, y * scale * 1.6, seed) * 1.15 - d2 * 0.5;
    const v = shape < C.sea ? shape : Math.max(C.sea + 0.001, smooth * 0.75 + shape * 0.25);
    V[y * N + x] = shape < C.sea ? -1 : v;
    if (shape < C.sea) { E[y * N + x] = 0; continue; }
    const t = v - C.sea;
    E[y * N + x] = 1 + (t < C.plainTop ? Math.floor(t / C.plainStep) : Math.floor(C.plainTop / C.plainStep) + Math.floor((t - C.plainTop) / C.hillStep));
  }
  // via i gradini piccoli
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N) ? -1 : E[y * N + x];
  for (let p = 0; p < C.passes; p++) {
    const NE = E.slice();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const e = E[y * N + x]; if (e === 0) continue;
      const cnt = new Map();
      let up = 0, down = 0, land = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const n = at(x + ox, y + oy); if (n <= 0) continue;
        land++; cnt.set(n, (cnt.get(n) || 0) + 1);
        if (!ox || !oy) { if (n > e) up++; else if (n < e) down++; }
      }
      if (!land) continue;
      let best = e, bc = cnt.get(e) || 0;
      for (const [k, c] of cnt) if (c > bc) { best = k; bc = c; }
      // da solo (più alto o più basso di tutti e 4 i vicini) o in minoranza netta: prende la quota dei più
      if (up + down === 4 && (up === 4 || down === 4) || (bc >= 5 && best !== e)) NE[y * N + x] = Math.max(1, best);
    }
    E.set(NE);
  }
  // distanza dall'acqua (fino a 3)
  const D = new Uint8Array(N * N).fill(9), q = [];
  for (let i = 0; i < N * N; i++) if (E[i] === 0) { D[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % N, y = (i - x) / N; if (D[i] >= 3) continue;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx; if (D[j] > D[i] + 1) { D[j] = D[i] + 1; q.push(j); }
    }
  }
  const map = [];
  for (let y = 0; y < N; y++) {
    const row = [];
    for (let x = 0; x < N; x++) {
      const i = y * N + x, v = V[i];
      let type, elev = E[i];
      if (elev === 0) type = T.WATER;
      else {
        const b = fbmSmooth(x * 0.06, y * 0.06, seed + 4242), wide = b > C.beach[1] ? 2 : b > C.beach[0] ? 1 : 0;   // spiaggia larga, stretta o niente
        if (D[i] <= wide && elev <= 2 && v < C.rock) type = T.SAND;
        else if (v < C.rock) type = fbm(x * 0.12, y * 0.12, seed + 777) > 0.55 ? T.FOREST : T.GRASS;
        else if (v < C.snow) type = T.ROCK;
        else type = T.SNOW;
      }
      row.push({ type, elev, path: null, main: false, field: false, farm: null, building: null, rb: null });
    }
    map.push(row);
  }
  // niente pezzetti di sabbia isolati lungo una riva d'erba: una spiaggia è una striscia
  for (let p = 0; p < 2; p++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (map[y][x].type !== T.SAND) continue;
    let n = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if ((ox || oy) && map[y + oy] && map[y + oy][x + ox] && map[y + oy][x + ox].type === T.SAND) n++;
    if (n < 2) map[y][x].type = T.GRASS;
  }
  return map;
}
