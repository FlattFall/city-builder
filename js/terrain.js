// ---------- Generazione del terreno ----------
// Restituisce una matrice N x N di tile:
// { type, elev, path (null/'road'/'dirt'/'rail'), field, building, rb (rotonda) }
// gen = versione del generatore (salvata nelle partite: le partite di prima si ricreano con quello di prima,
// perché nei salvataggi ci sono solo le differenze dal terreno generato)
const TERRAIN_GEN = 4;
function generateTerrain(seed, N, gen = TERRAIN_GEN) {
  return gen >= 2 ? generateTerrain2(seed, N, gen) : generateTerrain1(seed, N);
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
// Generatore 3 (= 2 con `kinds`; 08/12 sera, l'utente: "non per forza devono essere tutte isole, va bene anche un
// pezzo di terra con dei fiumi"): il seme sceglie il tipo di mappa (`mapKindOf`): isola, costa (terra con il mare
// da una parte sola) o entroterra (quasi tutta terra, laghi); poi i fiumi (`carveRivers`): 0-2 secondo il tipo.
// La versione 2 resta così com'è per le partite salvate con lei.
const MAP_KINDS = ['island', 'coast', 'inland'];
function mapKindOf(seed) { const h = hash(seed, 7, 991); return h < 0.34 ? 'island' : h < 0.67 ? 'coast' : 'inland'; }
// Generatore 4 (08/12 sera, l'utente: "fiumi più grandi, adesso troppo piano: si possono fare montagne anche
// grandi però devono alzarsi poco a poco"): pianure a quota 1-2 e montagne vere (fino a `TERRAIN4.maxH` livelli)
// da un rumore largo; poi le pendenze si limitano (`slopeLimit`): un livello ogni `run` tile al massimo, anche verso
// l'acqua e i fiumi; roccia e neve secondo la quota; fiumi larghi 2-6 tile.
const TERRAIN4 = { maxH: [9, 12, 14, 14], run: [2, 3, 3, 3], rock: 0.5, snow: 0.8 };
function generateTerrain2(seed, N, gen) {
  const C = TERRAIN2, kinds = gen >= 3, g4 = gen >= 4;
  const si = N <= 128 ? 0 : N <= 256 ? 1 : N <= 512 ? 2 : 3, MAXH = TERRAIN4.maxH[si];
  const scale = 0.045 * (64 / N) + 0.02;
  const V = new Float32Array(N * N), E = new Int16Array(N * N);
  const kind = kinds ? mapKindOf(seed) : 'island', side = Math.floor(hash(seed, 3, 517) * 4);   // costa: lato del mare
  const fall = (dx, dy, d2) => {
    if (kind === 'island') return d2 * 0.5;
    if (kind === 'coast') {   // il mare dal lato `side`, la terra arriva fino agli altri bordi
      const a = [-dy, dx, dy, -dx][side];
      return Math.pow(Math.max(0, a + 0.15), 2) * 0.6 + d2 * 0.04 - 0.05;
    }
    return d2 * 0.05 - 0.07;   // entroterra: quasi tutta terra, l'acqua solo nei laghi
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x - N / 2) / (N / 2), dy = (y - N / 2) / (N / 2), d2 = dx * dx + dy * dy, f = fall(dx, dy, d2);
    // forma delle coste come prima (5 ottave), quota da un rumore più liscio
    const shape = fbm(x * scale * 1.6, y * scale * 1.6, seed) * 1.15 - f;
    // la quota: nell'isola come prima; nelle altre mappe si toglie una quantità fissa (come la media dell'isola),
    // altrimenti senza il mare intorno tutto era montagna
    const smooth = fbmSmooth(x * scale * 1.6, y * scale * 1.6, seed) * 1.15 - (kind === 'island' ? f : 0.17 + d2 * 0.04);
    const v = shape < C.sea ? shape : Math.max(C.sea + 0.001, kind === 'island' ? smooth * 0.75 + shape * 0.25 : smooth * 0.85 + (shape + f - (0.17 + d2 * 0.04)) * 0.15);
    V[y * N + x] = shape < C.sea ? -1 : v;
    if (shape < C.sea) { E[y * N + x] = 0; continue; }
    if (g4) {   // pianura 1-2 + montagne da un rumore largo
      const plain = Math.min(1.4, Math.max(0, (smooth - C.sea) / 0.22));
      const m = fbmSmooth(x * scale * 0.7, y * scale * 0.7, seed + 919), M = Math.min(1, Math.max(0, (m - 0.5) / 0.22));
      E[y * N + x] = Math.floor(1 + plain + Math.pow(M, 1.4) * MAXH);
      continue;
    }
    const t = v - C.sea;
    E[y * N + x] = 1 + (t < C.plainTop ? Math.floor(t / C.plainStep) : Math.floor(C.plainTop / C.plainStep) + Math.floor((t - C.plainTop) / C.hillStep));
  }
  const river = kinds ? carveRivers(seed, N, E, kind, side, g4) : null;   // fiumi (generatore 3)
  // via i gradini piccoli
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N) ? -1 : E[y * N + x];
  // generatore 3: niente pozze di 1-4 tile in mezzo al prato (sembravano buchi); diventano prato alla quota intorno
  if (kinds) {
    const seen = new Uint8Array(N * N);
    for (let i0 = 0; i0 < N * N; i0++) {
      if (E[i0] !== 0 || seen[i0]) continue;
      const comp = [i0]; seen[i0] = 1;
      for (let h = 0; h < comp.length && (g4 || comp.length < 6); h++) {   // generatore 3: si fermava a 6 e i tile già visti restavano fuori (pezzi di lago diventavano terra); dal 4 la ricerca è completa
        const i = comp[h], x = i % N, y = (i - x) / N;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) { if (g4) continue; comp.length = 99; break; }
          const j = ny * N + nx; if (E[j] === 0 && !seen[j]) { seen[j] = 1; comp.push(j); }
        }
      }
      if (comp.length >= 5 || comp.some(i => river && river[i])) continue;
      for (const i of comp) {
        const x = i % N, y = (i - x) / N; let lo = 99;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = at(x + ox, y + oy); if (n > 0) lo = Math.min(lo, n); }
        E[i] = lo === 99 ? 1 : lo;
        if (V[i] < 0) V[i] = C.sea + 0.05;
      }
    }
  }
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
  if (kinds) for (let p = 0, changed = 1; p < 10 && changed; p++) {   // generatore 3: alla fine nessun tile da solo più alto o più basso
    changed = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const e = E[y * N + x]; if (e === 0) continue;
      const ns = [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].filter(n => n > 0);
      if (ns.length < 4) continue;
      if (ns.every(n => n < e)) { E[y * N + x] = Math.max(...ns); changed = 1; }
      else if (ns.every(n => n > e)) { E[y * N + x] = Math.min(...ns); changed = 1; }
    }
  }
  if (g4) {   // isolette di 1-5 tile in mezzo all'acqua (lungo i fiumi e sul bordo venivano "uno sì e uno no"): diventano acqua
    const seen = new Uint8Array(N * N);
    for (let i0 = 0; i0 < N * N; i0++) {
      if (E[i0] === 0 || seen[i0]) continue;
      const comp = [i0]; seen[i0] = 1;
      for (let h = 0; h < comp.length; h++) {
        const i = comp[h], x = i % N, y = (i - x) / N;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const j = ny * N + nx; if (E[j] !== 0 && !seen[j]) { seen[j] = 1; comp.push(j); }
        }
      }
      if (comp.length < 6) for (const i of comp) { E[i] = 0; V[i] = -1; }
    }
  }
  if (g4) {   // pendenze dolci: un livello ogni `run` tile al massimo (minimo nella finestra, separabile), poi via i tile soli
    slopeLimit(E, N, TERRAIN4.run[si]);
    for (let p = 0, changed = 1; p < 10 && changed; p++) {
      changed = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const e = E[y * N + x]; if (e === 0) continue;
        const ns = [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].filter(n => n > 0);
        if (ns.length === 4 && ns.every(n => n < e)) { E[y * N + x] = Math.max(...ns); changed = 1; }
      }
    }
  }
  // distanza dall'acqua (fino a 3)
  const D = new Uint8Array(N * N).fill(9), q = [];
  for (let i = 0; i < N * N; i++) if (E[i] === 0) { D[i] = 0; if (!river || !river[i]) q.push(i); }   // lungo i fiumi niente spiagge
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
        if (g4) {   // roccia e neve secondo la quota (il bordo un po' mosso)
          const j = (fbm(x * 0.09, y * 0.09, seed + 313) - 0.5) * 3;
          const rockL = 1 + MAXH * TERRAIN4.rock + j, snowL = 1 + MAXH * TERRAIN4.snow + j;
          if (D[i] <= wide && elev <= 2) type = T.SAND;
          else if (elev < rockL) type = fbm(x * 0.12, y * 0.12, seed + 777) > 0.55 ? T.FOREST : T.GRASS;
          else if (elev < snowL) type = T.ROCK;
          else type = T.SNOW;
        }
        else if (D[i] <= wide && elev <= 2 && v < C.rock) type = T.SAND;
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

// Fiumi (generatore 3): percorso più economico da una sorgente a una foce (Dijkstra sui tile: costa di più salire
// e la roccia, un po' di rumore per le anse), largo 1-2 tile, con la valle intorno abbassata a gradini (così le rive
// non sono pareti). Isola: a volte uno, dalle colline al mare; costa: 1-2 dall'interno al mare; entroterra: 1-2 da
// un bordo a quello di fronte. Restituisce i tile del fiume (per non metterci le spiagge).
function carveRivers(seed, N, E, kind, side, big) {
  const R = new Uint8Array(N * N);
  const n = kind === 'island' ? (hash(seed, 11, 77) < 0.5 ? 1 : 0) : 1 + (hash(seed, 12, 78) < 0.5 ? 1 : 0);
  const edgePt = (sd, f) => { const k = Math.max(2, Math.min(N - 3, Math.floor(f * N))); return [[k, 0], [N - 1, k], [k, N - 1], [0, k]][sd]; };
  for (let r = 0; r < n; r++) {
    const rs = seed * 31 + r * 1013, H = k => hash(rs, k, 5);
    let a, b;   // sorgente e foce (in tile, anche fuori dalla terra: il fiume arriva fino al bordo / al mare)
    if (kind === 'inland') {
      const sd = Math.floor(H(1) * 4);
      a = edgePt(sd, 0.2 + H(2) * 0.6); b = edgePt((sd + 2) % 4, 0.2 + H(3) * 0.6);
    } else if (kind === 'coast') {
      a = edgePt((side + 2) % 4, 0.2 + H(2) * 0.6); b = edgePt(side, 0.25 + H(3) * 0.5);   // dall'interno al mare
      if (r === 1) a = [Math.floor(N * (0.3 + H(4) * 0.4)), Math.floor(N * (0.3 + H(5) * 0.4))];   // il secondo nasce in mezzo
    } else {
      const ang = H(6) * Math.PI * 2;
      a = [N / 2 + Math.cos(ang) * N * 0.08, N / 2 + Math.sin(ang) * N * 0.08];
      b = [N / 2 + Math.cos(ang) * N * 0.75, N / 2 + Math.sin(ang) * N * 0.75];
    }
    // linea spezzata: a ogni divisione il punto di mezzo si sposta di lato (anse), poi si arrotonda
    let pts = [a, b];
    for (let lv = 0; lv < 6; lv++) {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0);
        const off = (hash(rs + lv * 97, i, 31) - 0.5) * L * (lv < 2 ? 0.45 : 0.35);
        out.push([(x0 + x1) / 2 - (y1 - y0) / L * off, (y0 + y1) / 2 + (x1 - x0) / L * off], pts[i]);
      }
      pts = out;
    }
    if (big) for (let i = 1; i < pts.length - 1; i++) pts[i] = [Math.max(4, Math.min(N - 5, pts[i][0])), Math.max(4, Math.min(N - 5, pts[i][1]))];   // generatore 4: le anse non vanno lungo il bordo
    for (let k = 0; k < 2; k++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; o.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25], [x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]); } o.push(pts[pts.length - 1]); pts = o; }
    const wide = big ? (N <= 128 ? 2 : N <= 256 ? 3 : 4) + (H(8) < 0.5 ? 1 : 0) + (N >= 512 && H(9) < 0.5 ? 1 : 0)   // generatore 4: fiumi larghi
      : N >= 512 && H(8) < 0.4 ? 3 : H(8) < 0.7 ? 2 : 1;
    const mark = (x, y) => {
      for (let oy = 0; oy < wide; oy++) for (let ox = 0; ox < wide; ox++) {
        const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx; if (E[j] !== 0) R[j] = 1; E[j] = 0;
      }
    };
    let px = -1, py = -1;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);
      for (let k = 0; k <= steps; k++) {
        const x = Math.floor(x0 + (x1 - x0) * k / steps), y = Math.floor(y0 + (y1 - y0) * k / steps);
        if (x === px && y === py) continue;
        if (px >= 0 && x !== px && y !== py) mark(x, py);   // niente passi in diagonale: l'acqua resta unita
        mark(x, y); px = x; py = y;
      }
    }
  }
  // valle: vicino al fiume la terra scende a gradini (1 tile dal fiume = quota 1, 2 tile = al massimo 2...)
  const D = new Uint8Array(N * N).fill(255), q = [];
  for (let i = 0; i < N * N; i++) if (R[i]) { D[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % N, y = (i - x) / N; if (D[i] >= 6) continue;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx; if (D[j] > D[i] + 1) { D[j] = D[i] + 1; q.push(j); }
    }
  }
  for (let i = 0; i < N * N; i++) if (E[i] > 0 && D[i] < 255) E[i] = Math.min(E[i], 1 + Math.floor((D[i] - 1) / 2));
  if (typeof window !== 'undefined') window.__rivers = { N, R };   // per le foto di prova
  return R;
}

// Pendenze (generatore 4): nessun tile più alto di (minimo entro r passi intorno) + 1, ripetuto finché cambia
// qualcosa: così per scendere di k livelli servono almeno k * r tile. I passi alternano il quadrato 3x3 e la croce
// dei 4 vicini, così le montagne vengono tonde (ottagoni) e non quadrate. L'acqua (quota 0) resta com'è.
function slopeLimit(E, N, r) {
  const A = new Int16Array(N * N), B = new Int16Array(N * N);
  for (let it = 0; it < 40; it++) {
    A.set(E);
    for (let k = 0; k < r; k++) {
      const plus = k % 2 === 1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let m = A[y * N + x];
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          if (plus && ox && oy) continue;
          const xx = x + ox, yy = y + oy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          const e = A[yy * N + xx]; if (e < m) m = e;
        }
        B[y * N + x] = m;
      }
      A.set(B);
    }
    let changed = 0;
    for (let i = 0; i < N * N; i++) if (E[i] > 0 && E[i] > A[i] + 1) { E[i] = A[i] + 1; changed = 1; }
    if (!changed) break;
  }
}
