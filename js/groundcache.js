// ---------- Suolo in blocchi (0.39.0, l'utente: "lo zoom 1 è lento") ----------
// A zoom 1 la città sono 3000-5000 tile e quasi tutti si disegnavano dal vivo a ogni fotogramma (un prato da vicino
// è un poligono: copiarne la tela costava di più che disegnarlo). Qui i tile di solo terreno (prato, sabbia, roccia,
// neve: niente strade, edifici, campi, alberi, acqua, ponti) si disegnano una volta in blocchi grandi di GRD.size
// pixel dello schermo e a ogni fotogramma si copiano PRIMA di tutto il resto; nel giro del pittore quei tile si saltano.
// Va bene perché un tile di terreno che non è più alto dei tile dietro di lui non può coprire niente di quello che sta
// dietro (groundSafe): se si disegna per primo, sotto a tutto, il risultato è lo stesso. Quelli che possono coprire
// (scarpate più alte di quello che hanno dietro) restano dal vivo come prima.
// Ogni blocco si ricorda quali tile ha disegnato (b.has): un tile si salta solo se è in tutti i blocchi che tocca e se
// è ancora solo terreno. Se cambia (una strada, un edificio, anche in anteprima) si disegna dal vivo sopra il blocco
// (copre tutto il suo rombo); se torna prato e non è nel blocco, si disegna dal vivo finché il blocco non si rifà.
// Si butta tutto quando cambia il terreno (game.terrVer), la stagione o la mappa; i blocchi di ogni zoom (1, 2, 3) restano
// finché c'è posto. Differenza voluta col disegno di prima: quello che sporge da un tile dietro (il fianco del cordolo, l'ombra
// di un albero, il bordo del piazzale di un edificio) non viene più tagliato dal prato davanti.
// zooms: dove si usa (a zoom 4 e 6 un blocco copre pochi tile e non conviene); max: blocchi in memoria (1 MB l'uno)
const GRD = { on: true, size: 512, zooms: { 1: true, 2: true, 3: true }, max: CACHE_SMALL ? 16 : 36, ms: 8, chunks: new Map(), key: '', safe: null, safeKey: '',
  ramp: null, rampKey: '', stale: new Map(), frame: 0, live: 0, skip: 0, built: 0 };

function groundReset() { GRD.chunks.clear(); GRD.stale.clear(); }
// tile di solo terreno (si disegna uguale finché non cambiano il terreno e i vicini)
function groundPlain(t) {
  return !t.path && !t.ap && !t.building && !t.field && !t.tree && t.type !== T.FOREST && t.type !== T.WATER && !t.bridge && !t.ramp && !t.air;
}
// il tile non è più alto di quello che ha dietro: disegnato per primo non cambia niente (dipende solo dalle quote)
const GROUND_BEHIND = [[1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2], [3, 0], [0, 3], [2, 2], [3, 1], [1, 3]];
function groundSafeCalc(x, y) {
  const N = game.size, e = game.map[y][x].elev;
  for (const [a, b] of GROUND_BEHIND) {
    const bx = x - a, by = y - b;
    if (bx < 0 || by < 0) continue;
    if (e - game.map[by][bx].elev > Math.max(0, a + b - 2)) return false;
  }
  return x < N && y < N;
}
function groundSafe(x, y) {
  const N = game.size, k = (game.terrVer || 0) + ':' + N + ':' + (game.seed || 0);
  if (GRD.safeKey !== k || !GRD.safe || GRD.safe.length !== N * N) { GRD.safe = new Uint8Array(N * N); GRD.safeKey = k; }
  const i = y * N + x, v = GRD.safe[i];
  if (v) return v === 1;
  const s = groundSafeCalc(x, y);
  GRD.safe[i] = s ? 1 : 2;
  return s;
}
// un vicino è una rampa (strada in salita): cambia le altezze dei suoi angoli, e quindi la scarpata di questo tile
function groundRampNear(x, y) {
  const N = game.size, k = (game.pathVer || 0) + ':' + (game.terrVer || 0) + ':' + N;
  if (GRD.rampKey !== k || !GRD.ramp || GRD.ramp.length !== N * N) { GRD.ramp = new Uint8Array(N * N); GRD.rampKey = k; }
  const i = y * N + x, v = GRD.ramp[i];
  if (v) return v === 1;
  let r = false;
  for (let d = 0; d < 4 && !r; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (!inMap(nx, ny)) continue;
    const n = game.map[ny][nx];
    if (n.path && (n.rb || rampDir(nx, ny) >= 0)) r = true;
  }
  GRD.ramp[i] = r ? 1 : 2;
  return r;
}
// il tile si può prendere dal blocco adesso (stato attuale, anteprima compresa)
function groundOkNow(x, y, t) {
  if (!groundPlain(t) || !groundSafe(x, y)) return false;
  if (LINE_GHOST) {   // strada in anteprima (roadline.js): le sue rampe non sono nella cache delle rampe
    const N = game.size;
    if (LINE_GHOST.has(y * N + x)) return false;
    for (let d = 0; d < 4; d++) { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy; if (inMap(nx, ny) && LINE_GHOST.has(ny * N + nx)) return false; }
  }
  return !groundRampNear(x, y);
}
// riquadro del tile nel mondo (pixel prima dello zoom): rombo, scarpate verso i vicini davanti più bassi
function groundBox(x, y) {
  const t = game.map[y][x], e = t.elev;
  let drop = 0;
  if (x + 1 < game.size) drop = Math.max(drop, e - game.map[y][x + 1].elev);
  if (y + 1 < game.size) drop = Math.max(drop, e - game.map[y + 1][x].elev);
  const sx = (x - y) * TW / 2, sy = (x + y) * TH / 2 - e * STEP;
  return [sx - TW / 2 - 1, sy - 1, sx + TW / 2 + 1, sy + TH + Math.max(0, drop) * STEP + 2];
}
// tile che possono toccare il rettangolo del mondo [wx0, wx1] x [wy0, wy1] (come farRange, senza gli oggetti alti)
function groundRange(wx0, wy0, wx1, wy1) {
  const N = game.size, hw = TW / 2, hh = TH / 2;
  const aMin = Math.floor(wx0 / hw) - 2, aMax = Math.ceil(wx1 / hw) + 2;
  const sMin = Math.floor((wy0 - TH - 4 * STEP) / hh) - 2, sMax = Math.ceil((wy1 + (game.maxElev + 1) * STEP) / hh) + 2;
  return { aMin, aMax, sMin, sMax, y0: Math.max(0, Math.floor((sMin - aMax) / 2)), y1: Math.min(N - 1, Math.ceil((sMax - aMin) / 2)) };
}
function groundRender(cx, cy, z) {
  const S = GRD.size, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.setTransform(z, 0, 0, z, -cx * S, -cy * S);
  const wx0 = cx * S / z, wy0 = cy * S / z, w = S / z;
  const R = groundRange(wx0, wy0, wx0 + w, wy0 + w), N = game.size, has = new Set();
  // in ordine di profondità (x + y), poi da sinistra: come il pittore, tra tile di terreno basta
  for (let s = Math.max(0, R.sMin); s <= Math.min(2 * N - 2, R.sMax); s++) {
    for (let x = Math.max(0, s - N + 1), xe = Math.min(N - 1, s); x <= xe; x++) {
      const y = s - x, a = x - y;
      if (a < R.aMin || a > R.aMax) continue;
      const t = game.map[y][x];
      if (!groundOkNow(x, y, t)) continue;
      const B = groundBox(x, y);
      if (B[2] < wx0 || B[0] > wx0 + w || B[3] < wy0 || B[1] > wy0 + w) continue;
      drawTile(c, x, y, DETAIL);
      has.add(y * N + x);
    }
  }
  return { cv, has, miss: 0 };
}
// prima del giro del pittore: copia i blocchi sullo schermo (e ne fa al massimo GRD.ms millisecondi a fotogramma)
function groundBlit(z) {
  GRD.frame++; GRD.live = 0; GRD.skip = 0;
  if (!GRD.on || window.GROUND_OFF || !GRD.zooms[z]) { GRD.active = false; return; }
  const key = (game.terrVer || 0) + '|' + SEASON_LOOK + '|' + game.size + '|' + (game.seed || 0);   // lo zoom sta nella chiave del blocco
  if (GRD.key !== key || GRD.map !== game.map) { groundReset(); GRD.key = key; GRD.map = game.map; }
  const S = GRD.size, ox = Math.round(cam.x), oy = Math.round(cam.y);
  const cx0 = Math.floor(-ox / S), cx1 = Math.floor((view.w - ox) / S), cy0 = Math.floor(-oy / S), cy1 = Math.floor((view.h - oy) / S);
  const preview = !!(LINE_GHOST || game.roadDrag || game.roadEnd);
  // blocchi con tanti tile tornati prato che non hanno: si rifanno (non mentre si trascina una strada)
  if (!preview) for (const [k, n] of GRD.stale) if (n >= 6) { GRD.chunks.delete(k); GRD.stale.delete(k); }
  GRD.stale.clear();
  const t0 = performance.now();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const k = z + ',' + cx + ',' + cy;
    let ch = GRD.chunks.get(k);
    if (ch) { GRD.chunks.delete(k); GRD.chunks.set(k, ch); }   // in fondo alla coda: usato da poco
    else if (performance.now() - t0 < GRD.ms) { ch = groundRender(cx, cy, z); GRD.chunks.set(k, ch); GRD.built++; }
    else { requestDraw(); continue; }   // il prossimo fotogramma
    ctx.drawImage(ch.cv, ox + cx * S, oy + cy * S);
  }
  ctx.restore();
  while (GRD.chunks.size > GRD.max) GRD.chunks.delete(GRD.chunks.keys().next().value);
  GRD.active = true; GRD.z = z;
}
// nel giro del pittore: questo tile è già nei blocchi copiati?
function groundSkip(x, y) {
  if (!GRD.active) return false;
  const t = game.map[y][x];
  if (!groundPlain(t)) return false;
  const B = groundBox(x, y), z = GRD.z, S = GRD.size, i = y * game.size + x;
  const cx0 = Math.floor(B[0] * z / S), cx1 = Math.floor(B[2] * z / S), cy0 = Math.floor(B[1] * z / S), cy1 = Math.floor(B[3] * z / S);
  let ok = true;
  for (let cy = cy0; cy <= cy1 && ok; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const k = z + ',' + cx + ',' + cy, ch = GRD.chunks.get(k);
    if (!ch || !ch.has.has(i)) { ok = false; if (ch && groundOkNow(x, y, t)) GRD.stale.set(k, (GRD.stale.get(k) || 0) + 1); break; }
  }
  if (!ok || !groundOkNow(x, y, t)) { GRD.live++; return false; }
  GRD.skip++;
  return true;
}
