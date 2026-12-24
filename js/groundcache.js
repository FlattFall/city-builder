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
  ramp: null, rampKey: '', stale: new Map(), frame: 0, live: 0, skip: 0, built: 0, water: true, baking: false, grid: [], gx: 0, gy: 0, gw: 0, gh: 0, chkS: -1, chkR: -1 };

function groundReset() { GRD.chunks.clear(); GRD.stale.clear(); }
// tile di solo terreno (si disegna uguale finché non cambiano il terreno e i vicini)
function groundPlain(t) {
  return !t.path && !t.ap && !t.building && !t.field && !t.tree && t.type !== T.FOREST && !t.bridge && !t.ramp && !t.air;
}
// (0.68.0) Anche il suolo SOTTO gli edifici sta nei blocchi: è un rombo piatto del colore del lotto (GROUND) o del terreno,
// e prima era una copia in più per ogni tile di ogni edificio a ogni fotogramma (in un quartiere di case metà di tutte
// le copie dello schermo). L'edificio si disegna come sempre nel giro del pittore, sopra. groundCode: -1 = il tile non va
// nei blocchi, 0 = solo terreno, 1 = sotto un edificio senza colore suo, 2+ = sotto un edificio col colore del suo tipo.
// Il blocco ricorda il codice di ogni tile (ch.has): se cambia (edificio messo, tolto, di un altro tipo) il tile si
// disegna dal vivo come prima finché il blocco non si rifà. window.GRD_NOBLD = true: come prima (solo terreno).
const GRD_BK = new Map();
function groundCode(t) {
  if (t.path || t.ap || t.field || t.tree || t.type === T.FOREST || t.bridge || t.ramp || t.air) return -1;
  const b = t.building;
  if (!b) return 0;
  if (t.type === T.WATER || window.GRD_NOBLD) return -1;
  const k = b.kind === 'livestock' ? b.animal : b.kind;
  if (!GROUND[k]) return 1;
  let c = GRD_BK.get(k);
  if (c === undefined) GRD_BK.set(k, c = GRD_BK.size + 2);
  return c;
}
// Acqua nei blocchi (0.58.0, l'utente: girando per la mappa vuota il gioco è pesante; misurato: un tile d'acqua dal vivo
// costava ~25 microsecondi e sul mare erano 700-1700 a fotogramma, metà del tempo). Nel blocco l'acqua è FERMA (colore
// secondo la profondità, passaggi tra le profondità); quello che si muove (tono a onde, increspature, schiuma sulle rive)
// lo disegna groundWaterAnim sopra i blocchi, prima del giro del pittore, tutto insieme in pochi percorsi (decine di
// fill/stroke invece di migliaia). Restano dal vivo come prima: l'acqua con la macchia di uno scarico, quella durante
// un'alluvione (events.js ci disegna sopra l'acqua gonfia) e gli zoom senza blocchi (4 e 6). window.WATER_LIVE = come prima.
function groundWaterOk(x, y) {
  if (!GRD.water || window.WATER_LIVE || EVS.fl) return false;
  const st = game.water && game.water.stain;
  if (st && st.get(y * game.size + x)) return false;
  // Dietro deve esserci solo altra acqua dei blocchi. Se dietro c'è la terra (o un ponte, un traliccio), il fondo della
  // sua parete (il contorno scuro) entra di mezzo pixel in questo tile e l'acqua, disegnata dopo, lo copre: nel blocco
  // (copiato PRIMA della terra) restava una riga scura lungo tutte le rive dietro. Questi tile restano dal vivo.
  return waterBehindPlain(x, y);
}
function waterPlain(x, y) {
  if (x < 0 || y < 0) return true;
  const t = game.map[y][x];
  return t.type === T.WATER && !t.path && !t.building && !t.bridge && !t.ramp && !t.air;
}
function waterBehindPlain(x, y) { return waterPlain(x - 1, y) && waterPlain(x, y - 1) && waterPlain(x - 1, y - 1); }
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
  const N = game.size;
  if (GRD.chkS !== CACHE_FRAME || !GRD.safe || GRD.safe.length !== N * N) {   // la chiave si guarda una volta a fotogramma (prima una stringa nuova per ogni tile)
    const k = (game.terrVer || 0) + ':' + N + ':' + (game.seed || 0);
    if (GRD.safeKey !== k || !GRD.safe || GRD.safe.length !== N * N) { GRD.safe = new Uint8Array(N * N); GRD.safeKey = k; }
    GRD.chkS = CACHE_FRAME;
  }
  const i = y * N + x, v = GRD.safe[i];
  if (v) return v === 1;
  const s = groundSafeCalc(x, y);
  GRD.safe[i] = s ? 1 : 2;
  return s;
}
// un vicino è una rampa (strada in salita): cambia le altezze dei suoi angoli, e quindi la scarpata di questo tile
function groundRampNear(x, y) {
  const N = game.size;
  if (GRD.chkR !== CACHE_FRAME || !GRD.ramp || GRD.ramp.length !== N * N) {
    const k = (game.pathVer || 0) + ':' + (game.terrVer || 0) + ':' + N;
    if (GRD.rampKey !== k || !GRD.ramp || GRD.ramp.length !== N * N) { GRD.ramp = new Uint8Array(N * N); GRD.rampKey = k; }
    GRD.chkR = CACHE_FRAME;
  }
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
  if (groundCode(t) < 0 || !groundSafe(x, y)) return false;
  if (t.type === T.WATER && !groundWaterOk(x, y)) return false;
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
  const R = groundRange(wx0, wy0, wx0 + w, wy0 + w), N = game.size, has = new Map();   // tile -> codice del suolo (groundCode)
  const wat = [], wh = [], shore = [];   // acqua di questo blocco (i tile con il centro qui dentro): per l'animazione
  // in ordine di profondità (x + y), poi da sinistra: come il pittore, tra tile di terreno basta
  GRD.baking = true;   // drawTile: l'acqua senza le parti che si muovono
  const np0 = TILE_NOPROPS; TILE_NOPROPS = true;   // sotto gli edifici solo il suolo (l'edificio lo disegna il giro del pittore)
  try {
    for (let s = Math.max(0, R.sMin); s <= Math.min(2 * N - 2, R.sMax); s++) {
      for (let x = Math.max(0, s - N + 1), xe = Math.min(N - 1, s); x <= xe; x++) {
        const y = s - x, a = x - y;
        if (a < R.aMin || a > R.aMax) continue;
        const t = game.map[y][x];
        if (!groundOkNow(x, y, t)) continue;
        const B = groundBox(x, y);
        if (B[2] < wx0 || B[0] > wx0 + w || B[3] < wy0 || B[1] > wy0 + w) continue;
        drawTile(c, x, y, DETAIL);
        has.set(y * N + x, groundCode(t));
        if (t.type !== T.WATER) continue;
        const mx = (x - y) * TW / 2, my = (x + y + 1) * TH / 2;   // il centro del rombo: ogni tile ha un blocco solo che lo anima
        if (mx < wx0 || mx >= wx0 + w || my < wy0 || my >= wy0 + w) continue;
        wat.push(x, y);
        for (let i = 0; i < 3; i++) wh.push(hash(x, y, 100 + i) * 6.28, hash(x, y, 90 + i), 0.15 + hash(x, y, 95 + i) * 0.7);   // le stesse increspature di waterDetail
        for (let d = 0; d < 4; d++) { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy; if (inMap(nx, ny) && game.map[ny][nx].type !== T.WATER) shore.push(x, y, d); }
      }
    }
  } finally { GRD.baking = false; TILE_NOPROPS = np0; }
  return { cv, has, miss: 0, wat: Int32Array.from(wat), wh: Float32Array.from(wh), shore: Int32Array.from(shore) };
}
// Quello che si muove nell'acqua dei blocchi (vedi groundWaterOk): gli stessi numeri di drawTile e waterDetail, ma i tile
// con lo stesso tono in un solo fill, le increspature e la schiuma raggruppate per trasparenza (a scatti di 0,1) in pochi stroke.
// Tono: shadeC(colore, L x 0.012) = un velo bianco (L > 0) o nero (L < 0) con quella trasparenza.
const GW = { tone: [[], [], [], [], [], [], []], rip: [[], [], [], [], [], [], [], []], f1: [[], [], [], [], [], [], [], [], []], f2: [[], [], [], [], [], [], [], [], []] };
function groundWaterAnim(list) {
  if (!DETAIL || !list.length) return;
  const hw = TW / 2, hh = TH / 2, t = animT, tone = GW.tone, rip = GW.rip, f1 = GW.f1, f2 = GW.f2;
  for (const a of tone) a.length = 0; for (const a of rip) a.length = 0; for (const a of f1) a.length = 0; for (const a of f2) a.length = 0;
  let any = false;
  for (const ch of list) {
    const W = ch.wat, H = ch.wh, S = ch.shore;
    if (!W || !W.length) continue;
    any = true;
    for (let i = 0, j = 0; i < W.length; i += 2, j += 9) {
      const x = W[i], y = W[i + 1];
      const L = Math.round((Math.sin(t * 0.8 + x * 0.55 + y * 0.85) + Math.sin(t * 0.5 - x * 0.3 + y * 0.2) * 0.5) * 2);
      if (L) tone[L + 3].push(x, y);
      for (let k = 0; k < 9; k += 3) {
        const al = 0.35 + 0.45 * Math.max(0, Math.sin(t * 0.9 + H[j + k]));
        if (al < 0.4) continue;
        const u = 0.1 + ((t * 0.06 + H[j + k + 1]) % 1) * 0.6, v = H[j + k + 2];
        rip[Math.min(3, Math.floor((al - 0.4) * 10)) * 2 + (k ? 1 : 0)].push((x + u - y - v) * hw, (x + u + y + v) * hh, (x + u - y - v + 0.2) * hw, (x + u + y + v + 0.12) * hh);
      }
    }
    for (let i = 0; i < S.length; i += 3) {
      const x = S[i], y = S[i + 1], d = S[i + 2], D = DIRS[d], A = EDGE_UV[d][0], B = EDGE_UV[d][1];
      const ph = t * 1.6 + (x + y) * 0.7, q = Math.max(1, Math.min(8, Math.round((0.45 + 0.35 * Math.sin(ph)) * 10)));
      let iu = -D.dx * 0.08, iv = -D.dy * 0.08;
      f1[q].push((x + A[0] + iu - y - A[1] - iv) * hw, (x + A[0] + iu + y + A[1] + iv) * hh, (x + B[0] + iu - y - B[1] - iv) * hw, (x + B[0] + iu + y + B[1] + iv) * hh);
      const k2 = 0.16 + 0.04 * Math.sin(ph + 1.5);
      iu = -D.dx * k2; iv = -D.dy * k2;
      const u0 = A[0] + iu + 0.2 * (B[0] - A[0]), v0 = A[1] + iv + 0.2 * (B[1] - A[1]), u1 = A[0] + iu + 0.8 * (B[0] - A[0]), v1 = A[1] + iv + 0.8 * (B[1] - A[1]);
      f2[q].push((x + u0 - y - v0) * hw, (x + u0 + y + v0) * hh, (x + u1 - y - v1) * hw, (x + u1 + y + v1) * hh);
    }
  }
  if (!any) return;
  waterSeen = true;
  const c = ctx, lines = (a) => { c.beginPath(); for (let i = 0; i < a.length; i += 4) { c.moveTo(a[i], a[i + 1]); c.lineTo(a[i + 2], a[i + 3]); } c.stroke(); };
  c.save();
  for (let L = 0; L < 7; L++) {
    const a = tone[L];
    if (!a.length) continue;
    c.fillStyle = L > 3 ? '#ffffff' : '#000000'; c.globalAlpha = Math.abs(L - 3) * 0.012;
    c.beginPath();
    for (let i = 0; i < a.length; i += 2) { const sx = (a[i] - a[i + 1]) * hw, sy = (a[i] + a[i + 1]) * hh; c.moveTo(sx, sy); c.lineTo(sx + hw, sy + hh); c.lineTo(sx, sy + TH); c.lineTo(sx - hw, sy + hh); c.closePath(); }
    c.fill();
  }
  c.lineWidth = 0.8;
  for (let b = 0; b < 8; b++) { if (!rip[b].length) continue; c.globalAlpha = 0.45 + 0.1 * (b >> 1); c.strokeStyle = b & 1 ? '#7fb6e6' : '#cfe6f8'; lines(rip[b]); }
  for (let q = 1; q <= 8; q++) {
    if (f1[q].length) { c.lineWidth = 0.8; c.globalAlpha = q / 10; c.strokeStyle = '#e4f3fb'; lines(f1[q]); }
    if (f2[q].length) { c.lineWidth = 0.6; c.globalAlpha = q / 10 * 0.6; c.strokeStyle = '#bfe0f4'; lines(f2[q]); }
  }
  c.restore();
}
// prima del giro del pittore: copia i blocchi sullo schermo (e ne fa al massimo GRD.ms millisecondi a fotogramma)
function groundBlit(z) {
  GRD.frame++; GRD.live = 0; GRD.skip = 0;
  if (!GRD.on || window.GROUND_OFF || window.GRD_NOBLOCKS || !GRD.zooms[z]) { GRD.active = false; return; }   // (GRD_NOBLOCKS: per le prove, solo le piastrelle di natura)
  const key = (game.terrVer || 0) + '|' + SEASON_LOOK + '|' + game.size + '|' + (game.seed || 0);   // lo zoom sta nella chiave del blocco
  if (GRD.key !== key || GRD.map !== game.map) { groundReset(); GRD.key = key; GRD.map = game.map; }
  const S = GRD.size, ox = Math.round(cam.x), oy = Math.round(cam.y);
  const cx0 = Math.floor(-ox / S), cx1 = Math.floor((view.w - ox) / S), cy0 = Math.floor(-oy / S), cy1 = Math.floor((view.h - oy) / S);
  const preview = !!(LINE_GHOST || game.roadDrag || game.roadEnd);
  // blocchi con tanti tile tornati prato che non hanno: si rifanno (non mentre si trascina una strada)
  if (!preview) for (const [k, n] of GRD.stale) if (n >= 6) { GRD.chunks.delete(k); GRD.stale.delete(k); }
  GRD.stale.clear();
  const t0 = performance.now(), seen = [];
  // (0.68.0) i blocchi di questo zoom in una tabella (GRD.grid, una colonna e una riga in più intorno allo schermo):
  // groundSkip li trova con due conti, senza fare una stringa e cercarla per ogni tile
  const gw = cx1 - cx0 + 3, gh = cy1 - cy0 + 3, G = GRD.grid.length === gw * gh ? GRD.grid : (GRD.grid = new Array(gw * gh));
  GRD.gx = cx0 - 1; GRD.gy = cy0 - 1; GRD.gw = gw; GRD.gh = gh;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) G[j * gw + i] = GRD.chunks.get(z + ',' + (GRD.gx + i) + ',' + (GRD.gy + j)) || null;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    if (NAT.any && natCovers(cx, cy, false)) continue;   // lì ci sono già le piastrelle di natura intere (sotto)
    const k = z + ',' + cx + ',' + cy;
    let ch = GRD.chunks.get(k);
    if (ch) { GRD.chunks.delete(k); GRD.chunks.set(k, ch); }   // in fondo alla coda: usato da poco
    else if (NAT.pend && natCovers(cx, cy, true)) continue;   // lì stanno arrivando le piastrelle di natura: farne uno sarebbe lavoro buttato
    else if (performance.now() - t0 < GRD.ms) { ch = groundRender(cx, cy, z); GRD.chunks.set(k, ch); GRD.built++; }
    else { requestDraw(); continue; }   // il prossimo fotogramma
    ctx.drawImage(ch.cv, ox + cx * S, oy + cy * S);
    seen.push(ch); G[(cy - GRD.gy) * gw + cx - GRD.gx] = ch;
  }
  ctx.restore();
  groundWaterAnim(seen);   // l'acqua dei blocchi che si muove, sopra i blocchi e sotto tutto il resto
  // (0.58.0) mai meno blocchi di quelli che servono a riempire lo schermo: su uno schermo grande (4K = 54 blocchi) con il
  // limite fisso di 36 si buttavano e rifacevano a ogni fotogramma
  const cap = Math.max(GRD.max, (cx1 - cx0 + 1) * (cy1 - cy0 + 1) + 12);
  while (GRD.chunks.size > cap) GRD.chunks.delete(GRD.chunks.keys().next().value);
  GRD.active = true; GRD.z = z;
}
// nel giro del pittore: questo tile è già nei blocchi copiati?
function groundSkip(x, y) {
  if (!GRD.active) return false;
  const t = game.map[y][x], code = groundCode(t);
  if (code < 0) return false;
  // il riquadro del tile (come groundBox) e i blocchi che tocca, senza creare oggetti
  const N = game.size, e = t.elev, z = GRD.z, S = GRD.size, i = y * N + x;
  let drop = 0;
  if (x + 1 < N) { const d = e - game.map[y][x + 1].elev; if (d > drop) drop = d; }
  if (y + 1 < N) { const d = e - game.map[y + 1][x].elev; if (d > drop) drop = d; }
  const sx = (x - y) * TW / 2, sy = (x + y) * TH / 2 - e * STEP;
  const cx0 = Math.floor((sx - TW / 2 - 1) * z / S), cx1 = Math.floor((sx + TW / 2 + 1) * z / S), cy0 = Math.floor((sy - 1) * z / S), cy1 = Math.floor((sy + TH + drop * STEP + 2) * z / S);
  const G = GRD.grid, gx = GRD.gx, gy = GRD.gy, gw = GRD.gw, gh = GRD.gh;
  let ok = true;
  for (let cy = cy0; cy <= cy1 && ok; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const a = cx - gx, b = cy - gy;
    const ch = a >= 0 && b >= 0 && a < gw && b < gh ? G[b * gw + a] : GRD.chunks.get(z + ',' + cx + ',' + cy);
    if (!ch || ch.has.get(i) !== code) {
      ok = false;
      if (ch && groundOkNow(x, y, t)) { const k = z + ',' + cx + ',' + cy; GRD.stale.set(k, (GRD.stale.get(k) || 0) + 1); }
      break;
    }
  }
  if (!ok || !groundOkNow(x, y, t)) { GRD.live++; return false; }
  GRD.skip++;
  return true;
}

// ---------- Natura in piastrelle (0.58.0, l'utente: "girando per la mappa vuota il gioco è pesante") ----------
// Dove sullo schermo c'è SOLO natura ferma (prato, sabbia, roccia, neve, bosco, acqua; di giorno anche l'autostrada
// principale, i suoi ponti e i tralicci: natStill), un pezzo di schermo di NAT.size pixel si disegna UNA volta tutto
// intero, con lo stesso giro del pittore del gioco (ogni albero davanti e dietro a quello che deve), e poi si copia: una
// copia al posto di centinaia di tile e alberi. È l'idea della vista da lontano (farcache.js) portata a tutti gli zoom.
// Solo con la Mano e niente disegnato sopra i tile (natOff in render.js: anteprime, zone, mappe a colori, alluvione...),
// e solo se la natura copre gran parte dello schermo (NAT.fracOn / fracOff): se no tutto come prima.
// - natBegin (in drawFrameInner, prima di tutto): per ogni piastrella dello schermo controlla i tile che possono toccarla
//   (natTiles: 2 tile intorno, 260 px sotto per le cose alte) con natScan: -1 = non è natura, se no una firma (tipo,
//   quota, albero, profondità dell'acqua). Le piastrelle "tranquille" (griglia NAT.grid = 1) si copiano; quelle da fare
//   (= 2) si disegnano dal vivo finché non sono pronte, senza fare le immagini dei loro tile (natLazy).
// - il resto dello schermo come prima: il giro del pittore è ritagliato fuori dalle piastrelle tranquille (natClipLive)
//   e salta i tile che stanno tutti dentro (natSkip).
// - quello che si muove sulla natura (navi, auto sull'autostrada) e il contorno sotto il mouse: un rettangolo piccolo
//   intorno resta dal vivo sopra la piastrella (NAT.rects), ritagliato; i tile che lo toccano si ridisegnano in ordine.
// - una piastrella nuova: subito se si vede per un bel pezzo (costa come disegnare quella zona una volta), se no a pezzi,
//   pochi millisecondi per fotogramma (natStep); mentre si scorre si preparano quelle appena fuori dallo schermo.
// - cambio di zoom: intanto le piastrelle di un altro zoom ingrandite o rimpicciolite (natAlt), poi quelle giuste.
// - due strati per piastrella: sotto l'acqua libera (ferma), poi l'acqua che si muove (groundWaterAnim), sopra la terra;
//   dove dietro all'acqua c'è la terra il rombo dell'acqua si cancella dallo strato sopra (come nel giro del pittore,
//   dove l'acqua copre il fondo della riva dietro).
// - quando cambia qualcosa (strade, edifici, terreno, alberi, campi: NAT.ver) ogni piastrella ricontrolla la sua firma
//   la prima volta che serve e si rifà solo se è cambiata; comunque una ogni 12 fotogrammi (alberi tagliati).
// - a camera ferma si preparano le immagini dei tile di natura (natWarm): servono appena si prende uno strumento.
// window.NAT_OFF = true: come prima. Prove (tools/dev): nat-check.js, nat-pan-check.js, nat-vehicle-check.js,
// nat-edit-check.js (pixel contro il giro del pittore), empty-pan.js (millisecondi scorrendo una mappa vuota).
const NAT_RECTS = 16;
const NAT = { on: true, size: 256, zooms: { 1: true, 2: true, 3: true, 4: true, 6: true }, max: CACHE_SMALL ? 48 : 150, ms: 6, msMove: 10, cold: 220, urgent: 0.3, fracOn: 0.6, fracOff: 0.45, act: false, chunks: new Map(), no: new Map(), key: '', map: null, sig: '',
  frame: 0, any: false, pend: false, z: 1, gx0: 0, gy0: 0, gw: 0, gh: 0, grid: null, busy: null, built: 0, infra: false, band: 128, bandW: 256, part: new Map(), cand: new Map(),
  rects: new Float64Array(NAT_RECTS * 4), nr: 0, ahead: !CACHE_SMALL, camX: 0, camY: 0, camZ: 0, dirX: 0, dirY: 0, moved: -1e9, fl: null, zooming: false, ver: 1, warmMs: 10, sc: null };
function natReset() { NAT.chunks.clear(); NAT.no.clear(); NAT.part.clear(); NAT.cand.clear(); }
// Un blocco del suolo (GRD.size) copre più piastrelle di natura (NAT.size): la parte che si vede del blocco (cx, cy) è
// tutta su piastrelle tranquille (min 1) o almeno tutte tranquille o in arrivo (min 2 = non serve farne uno nuovo)?
function natCovers(cx, cy, pend) {
  const q = GRD.size / NAT.size, a0 = Math.max(0, cx * q - NAT.gx0), a1 = Math.min(NAT.gw - 1, cx * q + q - 1 - NAT.gx0), b0 = Math.max(0, cy * q - NAT.gy0), b1 = Math.min(NAT.gh - 1, cy * q + q - 1 - NAT.gy0);
  if (a0 > a1 || b0 > b1) return false;
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const g = NAT.grid[b * NAT.gw + a]; if (g !== 1 && !(pend && g === 2)) return false; }
  return true;
}
// i tile che possono toccare un rettangolo del mondo
function natTiles(wx0, wy0, wx1, wy1) {
  const R = farRange(wx0, wy0, wx1, wy1), N = game.size, a = [];
  for (let y = R.y0; y <= R.y1; y++) for (let x = R.rowA(y), xb = R.rowB(y); x <= xb; x++) if (R.visible(x, y)) a.push(y * N + x);
  return Int32Array.from(a);
}
// Oltre alla natura, in una piastrella possono stare le cose ferme che ogni mappa ha già: l'autostrada principale con i
// suoi ponti e i tralicci (interi, non in costruzione). NAT.infra dice se l'ultima natScan ne ha trovate: di notte quelle
// piastrelle restano dal vivo (i lampioni accesi si contano mentre si disegnano, daynight.js).
function natStill(t) {
  if (t.ap || t.field || t.ramp || t.air) return 0;
  let f = 1;
  if (t.path) { if (!t.main) return 0; f = 2; }
  if (t.bridge) { const br = game.bridges.get(t.bridge.id); if (!br || !br.main) return 0; f = 2; }
  if (t.building) { const b = t.building; if (b.kind !== 'pylon' || b.dmg || b.fire || b.build || b._puff) return 0; f = 2; }
  return f;
}
// -1 = lì non c'è solo natura ferma; altrimenti la firma di quello che c'è (tipo di terreno, quota, albero, strada, traliccio)
function natScan(tiles) {
  const N = game.size, map = game.map;
  const st = game.water && game.water.stain && game.water.stain.size ? game.water.stain : null;
  const cuts = !!(game.treeCuts && game.treeCuts.size && typeof treeCutState === 'function');
  let h = 7, infra = false;
  for (let k = 0; k < tiles.length; k++) {
    const i = tiles[k], y = (i / N) | 0, x = i - y * N, t = map[y][x];
    if (t.path || t.ap || t.building || t.field || t.bridge || t.ramp || t.air) {
      if (natStill(t) !== 2) return -1;
      infra = true;
      h = (h + (t.path ? 64 : 0) + (t.building ? 128 : 0) + (t.bridge ? 256 : 0)) | 0;
    }
    if (st && t.type === T.WATER && st.get(i)) return -1;
    if (cuts && t.type === T.FOREST && treeCutState(x, y)) return -1;
    h = (Math.imul(h, 31) + t.type * 32 + t.elev + (t.tree ? 16 : 0) + (t.type === T.WATER ? waterDepth(x, y) * 2048 : 0)) | 0;   // (il colore dell'acqua dipende da quanto è lontana la riva)
  }
  NAT.infra = infra;
  return h >>> 0;
}
// i tile che possono disegnare dentro un rettangolo del mondo (come farRange, con l'altezza degli oggetti a scelta:
// gli alberi arrivano a 56 px, tralicci e ponti a 130)
function natRange(wx0, wy0, wx1, wy1, objH) {
  const N = game.size, hw = TW / 2, hh = TH / 2;
  const aMin = Math.floor(wx0 / hw) - 2, aMax = Math.ceil(wx1 / hw) + 2;
  const sMin = Math.floor((wy0 - TH) / hh) - 2, sMax = Math.ceil((wy1 + (game.maxElev + 1) * STEP + objH) / hh) + 2;
  const y0 = Math.max(0, Math.floor((sMin - aMax) / 2)), y1 = Math.min(N - 1, Math.ceil((sMax - aMin) / 2));
  const rowA = y => Math.max(0, y + aMin, sMin - y), rowB = y => Math.min(N - 1, y + aMax, sMax - y);
  const visible = (x, y) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    const a = x - y, s = x + y;
    if (a < aMin || a > aMax || s < sMin || s > sMax) return false;
    const top = s * hh - game.map[y][x].elev * STEP - objH, bottom = s * hh + TH + 2;
    return bottom >= wy0 && top <= wy1;
  };
  return { y0, y1, rowA, rowB, visible };
}
// Una piastrella ha due strati: sotto (a) l'acqua libera, ferma; sopra (b) tutto il resto, trasparente dove si vede l'acqua.
// A ogni fotogramma: strato sotto, poi l'acqua che si muove (groundWaterAnim), poi lo strato sopra: così terra, alberi e
// ponti coprono le increspature come nel giro del pittore. Una piastrella di sola terra o di solo mare ha uno strato solo.
// Si disegna A PEZZI (NAT.bandW x NAT.band pixel di schermo l'uno, ognuno con il suo giro del pittore ritagliato), uno o
// due per fotogramma (NAT.ms): tutta in un colpo costa 25 ms a zoom 2 e 3 e 70 a zoom 1, uno scatto ogni volta che
// scorrendo ne entrava una nuova. Intanto quella zona si disegna dal vivo. natStep restituisce la piastrella quando è
// finita, se no null. Misura: /tmp/opt/chunkcost.js (fuori dal repository).
function natFlushCtx() {
  if (!NAT.fl) { const cv = document.createElement('canvas'); cv.width = cv.height = 2; NAT.fl = cv.getContext('2d'); }
  return NAT.fl;
}
function natStep(k, cx, cy, z, infra, tEnd, urgent) {
  const S = NAT.size, N = game.size;
  let P = NAT.part.get(k);
  if (!P) {
    if (NAT.part.size >= 4 && !urgent) return null;   // poche alla volta (ognuna tiene due tele)
    const mk = () => { const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; return [cv, c]; };
    const [b, c] = mk();
    // i pezzi da disegnare: [x0, y0, x1, y1] in pixel della piastrella. Urgente = tutta in un colpo (costa meno)
    const rects = [];
    if (urgent) rects.push([0, 0, S, S]);
    else for (let y = 0; y < S; y += NAT.band) for (let x = 0; x < S; x += NAT.bandW) rects.push([x, y, Math.min(S, x + NAT.bandW), Math.min(S, y + NAT.band)]);
    P = { b, c, a: null, cA: null, mk, rects, band: 0, land: 0, wat: [], wh: [], shore: [], f: NAT.frame };
    NAT.part.set(k, P);
  }
  P.f = NAT.frame;
  const objH = infra ? 130 : 58;
  GRD.baking = true;   // l'acqua senza le parti che si muovono
  try {
    while (P.band < P.rects.length) {
      const [px0, py0, px1, py1] = P.rects[P.band];
      const wx0 = (cx * S + px0) / z, wx1 = (cx * S + px1) / z, wy0 = (cy * S + py0) / z, wy1 = (cy * S + py1) / z;
      const R = natRange(wx0, wy0, wx1, wy1, objH), c = P.c;
      const clip = (q) => { q.setTransform(1, 0, 0, 1, 0, 0); q.save(); q.beginPath(); q.rect(px0, py0, px1 - px0, py1 - py0); q.clip(); q.setTransform(z, 0, 0, z, -cx * S, -cy * S); };
      clip(c);
      let cA = null;
      paintTiles(N, R.y0, R.y1, R.rowA, R.rowB, R.visible, new Map(), (x, y) => {
        const t = game.map[y][x];
        // acqua libera: nello strato sotto. Anche l'acqua sotto un traliccio (il suolo sotto, il traliccio sopra): se no
        // lì restava ferma, senza increspature né schiuma
        const wb = t.type === T.WATER && t.building && !t.bridge && !t.path && !t.ramp && !t.air;
        const waterTile = () => {
          if (!cA) { if (!P.a) [P.a, P.cA] = P.mk(); cA = P.cA; clip(cA); }
          if (wb) { TILE_NOPROPS = true; try { drawTile(cA, x, y, DETAIL); } finally { TILE_NOPROPS = false; } }
          else drawTile(cA, x, y, DETAIL);
          // Nel giro del pittore l'acqua copre quello che la terra DIETRO ha disegnato dentro il suo rombo (il fondo delle
          // pareti della riva, le ombre): qui la terra sta nello strato sopra, quindi lì si cancella il rombo (stessa
          // forma di drawTile: pieno + bordo). Quello che viene dopo (la terra davanti) ci ridisegna sopra come sempre.
          if (!waterBehindPlain(x, y)) {
            const h = cornerHeights(x, y), Q = (u, v) => iso(x, y, u, v, heightIn(h, u, v)), pts = [Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)];
            if (P.land) { c.globalCompositeOperation = 'destination-out'; poly(c, pts, '#000'); c.globalCompositeOperation = 'source-over'; }
            // e sotto il bordo sfumato del rombo, lungo i lati dove dietro c'è la terra, l'acqua dev'essere piena (se no
            // lungo la riva traspare lo sfondo scuro)
            const eu = x > 0 && !waterPlain(x - 1, y), ev = y > 0 && !waterPlain(x, y - 1);
            if (eu || ev) {
              cA.globalCompositeOperation = 'destination-over'; cA.strokeStyle = waterTone(x, y, tint(t.type, t.elev, 0)); cA.lineWidth = 3;
              cA.beginPath();
              if (eu) { cA.moveTo(pts[3][0], pts[3][1]); cA.lineTo(pts[0][0], pts[0][1]); if (ev) cA.lineTo(pts[1][0], pts[1][1]); }
              else { cA.moveTo(pts[0][0], pts[0][1]); cA.lineTo(pts[1][0], pts[1][1]); }
              cA.stroke();
              cA.globalCompositeOperation = 'source-over'; cA.lineWidth = 1;
            }
          }
          const mx = (x - y) * TW / 2, my = (x + y + 1) * TH / 2;   // il centro del rombo: la anima una piastrella sola (e una fascia sola)
          if (mx < wx0 || mx >= wx1 || my < wy0 || my >= wy1) return;
          P.wat.push(x, y);
          for (let i = 0; i < 3; i++) P.wh.push(hash(x, y, 100 + i) * 6.28, hash(x, y, 90 + i), 0.15 + hash(x, y, 95 + i) * 0.7);
          for (let d = 0; d < 4; d++) { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy; if (inMap(nx, ny) && game.map[ny][nx].type !== T.WATER) P.shore.push(x, y, d); }
          return;
        };
        if (wb) { waterTile(); P.land++; drawBuildingOn(c, x, y, t.building); return; }
        if (t.type === T.WATER && !t.bridge && !t.building && !t.path) { waterTile(); return; }
        P.land++;
        const signs = JUNC_DEFER = [];   // lampioni e cartelli dell'autostrada: dopo il tile, come nel gioco
        // l'immagine del tile se è già in memoria, se no dal vivo (farla apposta costerebbe di più che disegnarlo una volta)
        if (!(tileCacheReady(x, y, z) && drawTileCached(c, x, y, DETAIL))) drawTile(c, x, y, DETAIL);
        JUNC_DEFER = null;
        if (signs.length) { signs.sort((p, q) => p.depth - q.depth); for (const g of signs) g.draw(); }
        if (t.bridge) {   // ponte (o galleria) dell'autostrada principale, senza veicoli: come nella vista da lontano
          const tb = t.bridge, br = game.bridges.get(tb.id);
          if (!isTunnel(br)) drawBridgeSpan(c, x, y, br, tb.i);
          else if (tb.i === 1) drawPortal(c, x, y, (br.d + 2) % 4, br.e[0]);
          if (isTunnel(br) && tb.i === br.n - 1) drawPortal(c, x, y, br.d, br.e[br.n - 1]);
        }
      });
      c.restore(); if (cA) cA.restore();
      P.band++;
      // Il browser disegna davvero solo quando la tela serve: senza questo tutte le fasce si disegnavano insieme alla
      // prima copia sullo schermo (30-40 ms in un fotogramma). Copiarne un pixel la fa disegnare adesso, fascia per fascia
      if (!urgent) { const f = natFlushCtx(); f.drawImage(P.b, px0, py0, 1, 1, 0, 0, 1, 1); if (cA) f.drawImage(P.a, px0, py0, 1, 1, 0, 0, 1, 1); }
      if (performance.now() > tEnd) break;
    }
  } finally { GRD.baking = false; JUNC_DEFER = null; }
  if (P.band < P.rects.length) return null;
  NAT.part.delete(k);
  return { a: P.a, b: P.land ? P.b : null, wat: Int32Array.from(P.wat), wh: Float32Array.from(P.wh), shore: Int32Array.from(P.shore) };
}
// Per la memoria dei tile (drawTileCached, render.js), quando manca l'immagine di un tile di natura:
// 2 = sta in una piastrella che tra poco sarà copiata tutta intera: si disegna dal vivo e l'immagine non si fa (sarebbe
//     lavoro buttato: fare l'immagine di un albero costa come disegnarlo 8 volte; scorrendo erano scatti di 100-250 ms);
// 0 = tutto il resto: come sempre (anche la natura fuori dalle piastrelle: disegnare gli alberi dal vivo a ogni
//     fotogramma finché l'immagine non c'è costa troppo, provato).
function natLazy(x, y, t) {
  if (t.path || t.ap || t.building || t.field || t.bridge || t.ramp || t.air) return 0;
  if (NAT.pend) {
    const z = NAT.z, S = NAT.size, a = Math.floor((x - y) * TW / 2 * z / S) - NAT.gx0, b = Math.floor(((x + y + 1) * TH / 2 - t.elev * STEP) * z / S) - NAT.gy0;
    if (a >= 0 && b >= 0 && a < NAT.gw && b < NAT.gh && NAT.grid[b * NAT.gw + a] === 2) return 2;
  }
  return 0;
}
// La zona della piastrella (z, cx, cy) presa dalle piastrelle di un altro zoom che ci sono già (tutte): l'elenco dei pezzi
// da copiare [piastrella, sx, sy, sw, sh, dx, dy, dw, dh, ...] (d = pixel dentro la piastrella), o null
const NAT_ALT = { 1: [2, 3], 2: [1, 3], 3: [2, 4, 1], 4: [3, 6, 2], 6: [4, 3] };
function natAlt(z, cx, cy, night) {
  const S = NAT.size, x0 = cx * S / z, y0 = cy * S / z, w = S / z;
  for (const zs of NAT_ALT[z] || []) {
    const q = S / zs, a0 = Math.floor(x0 / q + 1e-6), a1 = Math.floor((x0 + w) / q - 1e-6), b0 = Math.floor(y0 / q + 1e-6), b1 = Math.floor((y0 + w) / q - 1e-6), out = [];
    let ok = true;
    for (let b = b0; b <= b1 && ok; b++) for (let a = a0; a <= a1; a++) {
      const src = NAT.chunks.get(zs + ',' + a + ',' + b);
      if (src && src.ver !== NAT.ver) { if (natScan(src.tiles) !== src.hash) { NAT.chunks.delete(zs + ',' + a + ',' + b); ok = false; break; } src.ver = NAT.ver; }
      if (!src || (src.infra && night)) { ok = false; break; }
      const u0 = Math.max(x0, a * q), u1 = Math.min(x0 + w, a * q + q), v0 = Math.max(y0, b * q), v1 = Math.min(y0 + w, b * q + q);
      out.push(src, (u0 - a * q) * zs, (v0 - b * q) * zs, (u1 - u0) * zs, (v1 - v0) * zs, (u0 - x0) * z, (v0 - y0) * z, (u1 - u0) * z, (v1 - v0) * z);
    }
    if (ok && out.length) return out;
  }
  return null;
}
// off = il gioco sta disegnando qualcosa sopra i tile (anteprime, zone, mappe...): niente piastrelle in questo fotogramma
function natBegin(z, vmap, ha, off) {
  NAT.any = false; NAT.pend = false; NAT.nr = 0; NAT.frame++;
  if (off || !NAT.on || window.NAT_OFF || window.GROUND_OFF || !GRD.on || !NAT.zooms[z] || !DETAIL) return;
  const key = SEASON_LOOK + '|' + game.size + '|' + (game.seed || 0);
  if (NAT.key !== key || NAT.map !== game.map) { natReset(); NAT.key = key; NAT.map = game.map; }
  const S = NAT.size, ox = Math.round(cam.x), oy = Math.round(cam.y);
  const cx0 = Math.floor(-ox / S), cx1 = Math.floor((view.w - ox) / S), cy0 = Math.floor(-oy / S), cy1 = Math.floor((view.h - oy) / S);
  const gw = cx1 - cx0 + 1, gh = cy1 - cy0 + 1, n = gw * gh;
  if (!NAT.grid || NAT.grid.length < n) { NAT.grid = new Uint8Array(n); NAT.busy = new Uint8Array(n); } else { NAT.grid.fill(0); NAT.busy.fill(0); }
  NAT.gx0 = cx0; NAT.gy0 = cy0; NAT.gw = gw; NAT.gh = gh; NAT.z = z;
  const grid = NAT.grid, busy = NAT.busy, night = NIGHT.on, rects = NAT.rects;
  // È cambiato qualcosa (strade, edifici, terreno, alberi piantati o tolti, campi)? Allora ogni piastrella si ricontrolla
  // la prima volta che serve (NAT.ver; la firma dice se è cambiata davvero: solo quelle si rifanno). Il terreno non butta
  // più tutto: tornando alla Mano dopo aver alzato un tile si rifacevano tutte le piastrelle dello schermo.
  const sig = (game.pathVer || 0) + ':' + game.buildings.size + ':' + (game.elecVer || 0) + ':' + (game.treeCuts ? game.treeCuts.size : 0) + ':' + (game.water && game.water.stain ? game.water.stain.size : 0)
    + ':' + (game.terrVer || 0) + ':' + (game.natVer || 0) + ':' + (game.fields || 0);
  const all = NAT.sig !== sig;
  if (all) NAT.ver++;
  NAT.sig = sig;
  if (NAT.no.size > 3000) NAT.no.clear();
  if (NAT.cand.size > 300) NAT.cand.clear();
  // lo spostamento della camera: > 0 = il mondo scorre a sinistra / in su, arriva roba da destra / da sotto
  const mx = NAT.camX - ox, my = NAT.camY - oy;
  NAT.camX = ox; NAT.camY = oy;
  if (NAT.camZ !== z) { NAT.camZ = z; NAT.moved = -1e9; NAT.zooming = true; }
  else if (mx || my) { NAT.moved = NAT.frame; if (Math.abs(mx) < S && Math.abs(my) < S) { NAT.dirX = mx; NAT.dirY = my; } }
  // tempo per le piastrelle nuove in questo fotogramma: di più mentre si scorre (ne servono a ogni passo)
  const ms = NAT.frame - NAT.moved < 45 ? NAT.msMove : NAT.ms;
  const t0 = performance.now(), list = [];
  // È natura? (controllo dei tile, ricordato per qualche fotogramma): i dati per farla, o null
  const check = (k, cx, cy) => {
    const no = NAT.no.get(k);
    if (no && !all && NAT.frame - no < 40) return null;
    let cand = NAT.cand.get(k);
    if (!cand || all || NAT.frame - cand.f > 8) {
      const wx0 = cx * S / z, wy0 = cy * S / z, w = S / z;
      const tiles = cand ? cand.tiles : natTiles(wx0 - 64, wy0 - 40, wx0 + w + 64, wy0 + w + 260), h = natScan(tiles);
      if (h === -1) { NAT.no.set(k, NAT.frame); NAT.part.delete(k); NAT.cand.delete(k); return null; }
      NAT.no.delete(k);
      const P0 = NAT.part.get(k);
      if (P0 && P0.hash !== h) NAT.part.delete(k);   // è cambiata mentre si disegnava: da capo
      cand = { tiles, h, infra: NAT.infra, f: NAT.frame }; NAT.cand.set(k, cand);
    }
    return cand.infra && night ? null : cand;   // (di notte con strade o tralicci no: i lampioni accesi)
  };
  // Si disegna: la piastrella finita, o null = non ancora. urgent = si vede per un bel pezzo: disegnarla dal vivo in
  // questo fotogramma costerebbe come farla tutta, quindi si fa subito (fino a NAT.cold ms in tutto); se no un pezzo
  // per fotogramma (ms)
  const make = (k, cx, cy, cand, urgent) => {
    // (se le immagini dei suoi tile ci sono già, es. tornando alla Mano dopo aver girato con uno strumento, dal vivo
    // costa poco: niente fretta, niente scatto)
    if (urgent && !NAT.part.has(k) && natTilesReady(cand.tiles, z)) urgent = false;
    const lim = urgent ? NAT.cold : ms;
    if (performance.now() - t0 > lim) return null;   // il prossimo fotogramma
    const ch = natStep(k, cx, cy, z, cand.infra, t0 + lim, urgent);
    if (!ch) { const P = NAT.part.get(k); if (P) P.hash = cand.h; return null; }
    NAT.cand.delete(k);
    if (cand.f !== NAT.frame && natScan(cand.tiles) !== cand.h) return null;   // cambiata proprio adesso: si rifà
    ch.tiles = cand.tiles; ch.hash = cand.h; ch.infra = cand.infra; ch.ver = NAT.ver; ch.wi = 0; NAT.built++;
    NAT.chunks.set(k, ch);
    return ch;
  };
  // Primo giro: quali piastrelle dello schermo ci sono già o sono natura da fare
  const have = new Array(n), todo = new Array(n);
  let nat = 0;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const gi = (cy - cy0) * gw + cx - cx0, k = z + ',' + cx + ',' + cy;
    let ch = NAT.chunks.get(k);
    if (ch && (ch.ver !== NAT.ver || ch.infra || (NAT.frame + cx * 3 + cy * 5) % 12 === 0)) {   // (con strade o tralicci: a ogni fotogramma)
      if (natScan(ch.tiles) !== ch.hash) { NAT.chunks.delete(k); ch = null; } else ch.ver = NAT.ver;
    }
    if (ch && ch.infra && night) ch = null;
    have[gi] = ch || null; todo[gi] = ch ? null : check(k, cx, cy);
    if (ch || todo[gi]) nat++;
  }
  // Solo se ne vale la pena: con poca natura sullo schermo (una città con un po' di prato intorno) il ritaglio del resto
  // (una forma fatta di tanti rettangoli: il browser disegna tutto più piano) costa più di quello che si risparmia.
  // Misurato nella città di prova con 4-7 piastrelle su 24: 3-6 ms in più a fotogramma. Si accende da NAT.fracOn dello
  // schermo e si spegne sotto NAT.fracOff (due soglie: non va avanti e indietro)
  NAT.act = nat >= n * (NAT.act ? NAT.fracOff : NAT.fracOn);
  if (!NAT.act) { NAT.zooming = false; return; }
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const gi = (cy - cy0) * gw + cx - cx0, k = z + ',' + cx + ',' + cy;
    let ch = have[gi];
    if (!ch) {
      const cand = todo[gi];
      if (!cand) continue;
      const px = ox + cx * S, py = oy + cy * S;   // quanta se ne vede
      const vis = Math.max(0, Math.min(view.w, px + S) - Math.max(0, px)) * Math.max(0, Math.min(view.h, py + S) - Math.max(0, py)) / (S * S);
      // appena cambiato zoom (NAT.zooming, finché non ci sono tutte quelle giuste): intanto la stessa zona presa dalle
      // piastrelle di un altro zoom, ingrandite o rimpicciolite (come fa la memoria dei tile), e quella giusta si fa con
      // calma: lo zoom non si blocca. Non mentre si scorre: lì un pezzo sgranato sul bordo si noterebbe
      const alt = NAT.zooming ? natAlt(z, cx, cy, night) : null;
      ch = make(k, cx, cy, cand, !alt && vis > NAT.urgent);
      if (!ch) {
        requestDraw();
        if (alt) { grid[gi] = 1; list.push({ alt }, cx, cy, gi); } else { grid[gi] = 2; NAT.pend = true; }
        continue;
      }
    } else { NAT.chunks.delete(k); NAT.chunks.set(k, ch); }   // in fondo alla coda: usata da poco
    grid[gi] = 1; list.push(ch, cx, cy, gi);
  }
  // Quello che si muove sulla natura (navi, auto sull'autostrada, treni) e il contorno sotto il mouse: un rettangolo
  // piccolo intorno resta dal vivo sopra la piastrella copiata (i tile che lo toccano si ridisegnano in ordine, ritagliati
  // sul rettangolo: natClipLive, natSkip). Prima tutta la piastrella tornava dal vivo: col mouse fermo sullo schermo,
  // scorrendo, ogni 512 pixel una piastrella nuova da disegnare tutta. Oltre NAT_RECTS rettangoli: piastrella intera.
  const mark = (wx0, wy0, wx1, wy1) => {
    if (wx1 * z + ox < 0 || wy1 * z + oy < 0 || wx0 * z + ox > view.w || wy0 * z + oy > view.h) return;
    const a0 = Math.max(cx0, Math.floor(wx0 * z / S)), a1 = Math.min(cx1, Math.floor(wx1 * z / S)), b0 = Math.max(cy0, Math.floor(wy0 * z / S)), b1 = Math.min(cy1, Math.floor(wy1 * z / S));
    let hit = false;   // tocca una piastrella tranquilla?
    for (let b = b0; b <= b1 && !hit; b++) for (let a = a0; a <= a1; a++) if (grid[(b - cy0) * gw + a - cx0] === 1) { hit = true; break; }
    if (!hit) return;
    if (NAT.nr < NAT_RECTS) { const i = NAT.nr++ * 4; rects[i] = wx0; rects[i + 1] = wy0; rects[i + 2] = wx1; rects[i + 3] = wy1; }
    else for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const gi = (b - cy0) * gw + a - cx0; if (grid[gi] === 1) { grid[gi] = 0; busy[gi] = 1; } }
  };
  if (list.length) {
    if (ha && game.hover && inMap(ha.x, ha.y)) {   // il contorno: tutta l'impronta dello strumento, con il margine per le rampe
      const h = game.hover, sz = toolSize(game.tool), e = game.map[ha.y][ha.x].elev * STEP;
      mark((h.x - h.y - sz.h) * TW / 2 - 4, (h.x + h.y) * TH / 2 - e - STEP - 6, (h.x + sz.w - h.y) * TW / 2 + 4, (h.x + h.y + sz.w + sz.h) * TH / 2 - e + STEP + 6);
    }
    for (const vl of vmap.values()) for (const v of vl) {
      if (!v.pos) continue;
      const wx = (v.pos.mx - v.pos.my) * TW / 2, wy = (v.pos.mx + v.pos.my) * TH / 2 - (v.pos.h || 0) * STEP;
      if (v.kind === 'ship') mark(wx - 95, wy - 110, wx + 95, wy + 60);   // (con la scia)
      else mark(wx - 48, wy - 64, wx + 48, wy + 36);
    }
  }
  if (NAT.zooming && !NAT.pend && !list.some(o => o && o.alt)) NAT.zooming = false;   // tutte al loro zoom: finito
  const seen = [], at = [], alts = [];
  for (let i = 0; i < list.length; i += 4) if (grid[list[i + 3]] === 1) {
    NAT.any = true;
    if (list[i].alt) alts.push(list[i].alt, ox + list[i + 1] * S, oy + list[i + 2] * S);
    else { seen.push(list[i]); at.push(ox + list[i + 1] * S, oy + list[i + 2] * S); }
  }
  // Mentre si scorre: le piastrelle appena fuori dallo schermo, dalla parte verso cui si va, si preparano prima che
  // entrino (se avanza tempo), così il bordo che arriva è già una copia
  if (NAT.ahead && NAT.frame - NAT.moved < 45 && performance.now() - t0 < ms) {
    const sx = Math.sign(NAT.dirX), sy = Math.sign(NAT.dirY), ring = [];
    const col = () => { if (sx) for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) ring.push(sx > 0 ? cx1 + 1 : cx0 - 1, cy); };
    const row = () => { if (sy) for (let cx = cx0; cx <= cx1; cx++) ring.push(cx, sy > 0 ? cy1 + 1 : cy0 - 1); };
    if (Math.abs(NAT.dirX) >= Math.abs(NAT.dirY)) { col(); row(); } else { row(); col(); }   // prima il lato che arriva prima
    for (let i = 0; i < ring.length && performance.now() - t0 < ms; i += 2) {
      const k = z + ',' + ring[i] + ',' + ring[i + 1];
      if (NAT.chunks.has(k)) continue;
      const cand = check(k, ring[i], ring[i + 1]);
      if (cand && !make(k, ring[i], ring[i + 1], cand, false)) requestDraw();
    }
  }
  // A camera ferma, con tutte le piastrelle fatte: le immagini dei tile di natura che si vedono (memoria dei tile,
  // render.js), poche per fotogramma. Con le piastrelle non servono, ma appena si prende uno strumento (si torna al giro
  // del pittore) servirebbero tutte insieme: senza questo, 300-700 ms fermi ogni volta. Scorrendo non si fanno.
  if (!NAT.pend && !NAT.zooming && NAT.frame - NAT.moved > 20 && !window.TCACHE_OFF) natWarm(list, z);
  const cap = Math.max(NAT.max, (gw + 2) * (gh + 2) + 8);
  while (NAT.chunks.size > cap) NAT.chunks.delete(NAT.chunks.keys().next().value);
  for (const [k, P] of NAT.part) if (NAT.frame - P.f > 20) NAT.part.delete(k);   // lasciate a metà (uscite dallo schermo)
  if (!NAT.any) { NAT.nr = 0; return; }
  // l'acqua ferma, poi quella che si muove, poi sopra la terra con tutto quello che c'è
  const altDraw = (layer) => {   // i pezzi presi da un altro zoom: [piastrella, sx, sy, sw, sh, dx, dy, dw, dh, ...]
    for (let i = 0; i < alts.length; i += 3) { const A = alts[i], X = alts[i + 1], Y = alts[i + 2]; for (let j = 0; j < A.length; j += 9) { const cv = A[j][layer]; if (cv) ctx.drawImage(cv, A[j + 1], A[j + 2], A[j + 3], A[j + 4], X + A[j + 5], Y + A[j + 6], A[j + 7], A[j + 8]); } }
  };
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < seen.length; i++) if (seen[i].a) ctx.drawImage(seen[i].a, at[i * 2], at[i * 2 + 1]);
  altDraw('a');
  ctx.restore();
  groundWaterAnim(seen);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < seen.length; i++) if (seen[i].b) ctx.drawImage(seen[i].b, at[i * 2], at[i * 2 + 1]);
  altDraw('b');
  ctx.restore();
}
// le immagini dei tile di questa zona ci sono quasi tutte? (un assaggio di 12 tile)
function natTilesReady(tiles, z) {
  if (window.TCACHE_OFF || !tiles.length) return false;
  const N = game.size, step = Math.max(1, (tiles.length / 12) | 0);
  let n = 0, ok = 0;
  for (let i = (step / 2) | 0; i < tiles.length; i += step) { const k = tiles[i], y = (k / N) | 0, x = k - y * N; n++; if (tileCacheReady(x, y, z)) ok++; }
  return ok >= n * 0.8;
}
function natWarm(list, z) {
  if (!NAT.sc) { const cv = document.createElement('canvas'); cv.width = cv.height = 2; NAT.sc = cv.getContext('2d'); }
  const sc = NAT.sc, N = game.size, tEnd = performance.now() + NAT.warmMs;
  sc.setTransform(z, 0, 0, z, 0, 0);
  for (let i = 0; i < list.length; i += 4) {
    const ch = list[i];
    if (!ch.tiles || ch.wi >= ch.tiles.length) continue;
    for (; ch.wi < ch.tiles.length; ch.wi++) {
      const k = ch.tiles[ch.wi], y = (k / N) | 0, x = k - y * N, t = game.map[y][x];
      if (t.type === T.WATER || t.path || t.building || t.bridge || tileCacheReady(x, y, z)) continue;
      if (performance.now() > tEnd) { requestDraw(); return; }
      drawTileCached(sc, x, y, DETAIL);
    }
  }
}
// il resto dello schermo: il giro del pittore disegna solo dentro le piastrelle che non sono tranquille e dentro i
// rettangoli dal vivo (chi chiama fa ctx.restore())
function natClipLive() {
  const S = NAT.size, ox = Math.round(cam.x), oy = Math.round(cam.y), T0 = ctx.getTransform(), z = NAT.z, r = NAT.rects;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath();
  for (let b = 0; b < NAT.gh; b++) for (let a = 0; a < NAT.gw; a++) if (NAT.grid[b * NAT.gw + a] !== 1) ctx.rect(ox + (NAT.gx0 + a) * S, oy + (NAT.gy0 + b) * S, S, S);
  for (let i = 0; i < NAT.nr * 4; i += 4) {
    const x0 = Math.floor(r[i] * z) + ox, y0 = Math.floor(r[i + 1] * z) + oy;
    ctx.rect(x0, y0, Math.ceil(r[i + 2] * z) + ox - x0, Math.ceil(r[i + 3] * z) + oy - y0);
  }
  ctx.clip(); ctx.setTransform(T0);
}
// nel giro del pittore: questo tile di natura sta tutto dentro piastrelle tranquille (già copiate) e fuori dai rettangoli dal vivo?
function natSkip(x, y) {
  const t = game.map[y][x];
  let tall = 0;
  if (t.path || t.ap || t.building || t.field || t.bridge || t.ramp || t.air) { if (natStill(t) !== 2) return false; tall = t.building || t.bridge ? 130 : 40; }
  const N = game.size, e = t.elev, z = NAT.z, S = NAT.size;
  let drop = 0;
  if (x + 1 < N) drop = Math.max(drop, e - game.map[y][x + 1].elev);
  if (y + 1 < N) drop = Math.max(drop, e - game.map[y + 1][x].elev);
  const sx = (x - y) * TW / 2, sy = (x + y) * TH / 2 - e * STEP, up = tall || (t.type === T.FOREST || t.tree ? 56 : 3);
  const bx0 = sx - TW / 2 - 6, bx1 = sx + TW / 2 + 6, by0 = sy - up, by1 = sy + TH + drop * STEP + 3;
  const a0 = Math.max(NAT.gx0, Math.floor(bx0 * z / S)), a1 = Math.min(NAT.gx0 + NAT.gw - 1, Math.floor(bx1 * z / S));
  const b0 = Math.max(NAT.gy0, Math.floor(by0 * z / S)), b1 = Math.min(NAT.gy0 + NAT.gh - 1, Math.floor(by1 * z / S));
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (NAT.grid[(b - NAT.gy0) * NAT.gw + a - NAT.gx0] !== 1) return false;
  const r = NAT.rects;
  for (let i = 0; i < NAT.nr * 4; i += 4) if (bx1 >= r[i] - 1 && bx0 <= r[i + 2] + 1 && by1 >= r[i + 1] - 1 && by0 <= r[i + 3] + 1) return false;
  return true;
}
