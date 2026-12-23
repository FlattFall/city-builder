// Misure del terreno lungo la strada principale (gira dentro la pagina del gioco).
window.mrMetrics = function () {
  const N = game.size, B = game.base, P = game.mainPath;
  const out = { size: N, seed: game.seed, kind: typeof mapKindOf === 'function' ? mapKindOf(game.seed) : '', len: P ? P.length : 0, old: !!game.mainOld };
  if (!P) return out;
  const M = P.length;
  const el = (x, y) => { if (!inMap(x, y)) return null; const t = game.map[y][x]; return t.type === T.WATER ? 0 : t.elev; };
  // tile cambiati rispetto al terreno appena generato
  let raised = 0, lowered = 0, big = 0, sand = 0, maxd = 0;
  const chg = new Map();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = game.map[y][x], i = y * N + x, be = B.type[i] === T.WATER ? 0 : B.elev[i], e = t.type === T.WATER ? 0 : t.elev;
    const d = e - be;
    if (d > 0) raised++; else if (d < 0) lowered++;
    if (Math.abs(d) >= 2) big++;
    maxd = Math.max(maxd, Math.abs(d));
    if (t.type === T.SAND && B.type[i] !== T.SAND) sand++;
    if (d || (t.type === T.SAND && B.type[i] !== T.SAND)) chg.set(i, d);
  }
  Object.assign(out, { raised, lowered, big, sand, maxd });
  // lungo il percorso
  const pe = P.map(([x, y]) => { const t = game.map[y][x]; return t.bridge || t.type === T.WATER ? null : t.elev; });
  let ramps = 0, curves = 0, sbend = 0, hump = 0, bridgeT = 0;
  const rampAt = [], curveAt = [];
  let lastSign = 0, lastRampK = -99, lastTurn = 0, lastCurveK = -99;
  for (let k = 1; k < M; k++) {
    if (pe[k] == null) { bridgeT++; continue; }
    if (pe[k - 1] != null && pe[k] !== pe[k - 1]) {
      const s = Math.sign(pe[k] - pe[k - 1]); ramps++; rampAt.push(k);
      if (lastSign && s !== lastSign && k - lastRampK <= 8) hump++;
      lastSign = s; lastRampK = k;
    }
    if (k < M - 1) {
      const ax = P[k][0] - P[k - 1][0], ay = P[k][1] - P[k - 1][1], bx = P[k + 1][0] - P[k][0], by = P[k + 1][1] - P[k][1];
      const cr = ax * by - ay * bx;
      if (cr) { curves++; curveAt.push(k); if (lastTurn && cr !== lastTurn && k - lastCurveK <= 8) sbend++; lastTurn = cr; lastCurveK = k; }
    }
  }
  Object.assign(out, { ramps, curves, sbend, hump, bridgeT, bridges: game.bridges.size });
  // ai lati: tutti i tile della principale, vicini che non sono principale
  let cliff = 0, wallUp = 0, wallDn = 0, sideTot = 0, trench = 0, bank = 0, waterSide = 0, landStep = 0;
  const cliffAt = [];
  const isMain = (x, y) => inMap(x, y) && (game.map[y][x].main || game.map[y][x].bridge);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = game.map[y][x];
    if (!t.main || !t.path) continue;
    const rd = rampDir(x, y);
    let up = 0, dn = 0, sides = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inMap(nx, ny) || isMain(nx, ny)) continue;
      const ne = el(nx, ny), df = ne - t.elev; sideTot++; sides++;
      if (game.map[ny][nx].type === T.WATER) waterSide++;
      else if (rd === -1 && df !== 0 && !game.map[ny][nx].path) landStep++;
      const hi = rd === -1 ? 2 : 3;
      if (df >= hi || df <= -2) { cliff++; cliffAt.push([x, y]); }
      else if (df >= 1 && rd === -1) { wallUp++; up++; }
      else if (df <= -1) { wallDn++; dn++; }
    }
  }
  // trincea / terrapieno: guardando di traverso la coppia di file (tile del percorso + fila accanto)
  for (let k = 1; k < M - 1; k++) {
    if (pe[k] == null) continue;
    const [x, y] = P[k], dx = P[k + 1][0] - x, dy = P[k + 1][1] - y;
    if (P[k - 1][0] + dx !== x || P[k - 1][1] + dy !== y) continue;   // solo nei rettilinei
    if (rampDir(x, y) !== -1) continue;
    // destra = (-dy, dx)... la fila gemella sta a sinistra: fuori a sinistra = 2 tile a sinistra
    const rx = x - dy, ry = y + dx, lx = x + 2 * dy, ly = y - 2 * dx;
    const a = el(rx, ry), b = el(lx, ly);
    if (a == null || b == null) continue;
    const e = pe[k];
    if (a > e && b > e) trench++;
    if (a < e && b < e && game.map[ry][rx].type !== T.WATER && game.map[ly][lx].type !== T.WATER) bank++;
  }
  Object.assign(out, { cliff, wallUp, wallDn, sideTot, trench, bank, waterSide, landStep });
  // punto peggiore per la foto
  let best = -1, bk = Math.floor(M / 2);
  const near = (k, arr) => arr.filter(j => Math.abs(j - k) <= 9).length;
  const chgNear = (x, y) => { let c = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const v = chg.get((y + dy) * N + x + dx); if (v !== undefined) c += 1 + Math.abs(v); } return c; };
  const cliffKey = new Set(cliffAt.map(([x, y]) => y * N + x));
  const cliffNear = (x, y) => { let c = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (cliffKey.has((y + dy) * N + x + dx)) c++; return c; };
  for (let k = 8; k < M - 8; k += 2) {
    const [x, y] = P[k];
    const s = chgNear(x, y) * 1.5 + cliffNear(x, y) * 3 + near(k, rampAt) * 2 + near(k, curveAt) * 2;
    if (s > best) { best = s; bk = k; }
  }
  out.worst = { k: bk, x: P[bk][0], y: P[bk][1], score: best };
  out.per100 = { ramps: +(ramps * 100 / M).toFixed(1), curves: +(curves * 100 / M).toFixed(1), changed: +((raised + lowered) * 100 / M).toFixed(1), cliff: +(cliff * 100 / M).toFixed(1) };
  return out;
};
// Mappa dall'alto: quota a toni, strada, tile cambiati (rosso = alzato, blu = abbassato, giallo = sabbia nuova)
window.mrTop = function (S) {
  const N = game.size, B = game.base, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'), im = c.createImageData(N, N), d = im.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = game.map[y][x], i = y * N + x, o = i * 4;
    let r, g, b; const e = t.elev, k = Math.min(1, e / 12);
    if (t.type === T.WATER) { r = 60; g = 120; b = 200; }
    else if (t.type === T.SAND) { r = 225; g = 205; b = 140; }
    else if (t.type === T.ROCK) { r = 130 + 60 * k; g = 125 + 60 * k; b = 120 + 60 * k; }
    else if (t.type === T.SNOW) { r = g = b = 240; }
    else if (t.type === T.FOREST) { r = 40 + 60 * k; g = 110 + 70 * k; b = 50 + 40 * k; }
    else { r = 90 + 90 * k; g = 160 + 70 * k; b = 70 + 60 * k; }
    const be = B.type[i] === T.WATER ? 0 : B.elev[i], ee = t.type === T.WATER ? 0 : e;
    if (t.main || t.bridge) { r = 40; g = 40; b = 46; }
    else if (ee > be) { r = 230; g = 40; b = 40; }
    else if (ee < be) { r = 40; g = 60; b = 255; }
    else if (t.type === T.SAND && B.type[i] !== T.SAND) { r = 255; g = 235; b = 0; }
    else if (t.building) { r = 250; g = 120; b = 250; }
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  const out = document.createElement('canvas'); out.width = out.height = S; const oc = out.getContext('2d'); oc.imageSmoothingEnabled = false; oc.drawImage(cv, 0, 0, S, S);
  return out.toDataURL('image/png');
};
