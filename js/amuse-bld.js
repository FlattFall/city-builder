// ---------- Parco divertimenti: disegni (amuse-bld.js, 0.47.0) ----------
// Ingresso con la biglietteria, vialetti, chioschi, servizi e decorazioni. Le giostre sono in amuse-rides.js.
// Regole: docs/come-disegnare-edifici.md. Le cose che si muovono (palloncini, getti, ballerini...) solo quando la
// struttura lavora (b.apRun, nella firma della memoria: bcacheSig/bcacheAnimState) e in pezzi `draw` piccoli.
const AP_PAVE = '#dccfb6';      // vialetto: lastre color sabbia
const AP_GROUND = '#d4c7ad';    // suolo sotto le strutture
const AP_COL = { red: '#e0463c', yellow: '#f2c230', blue: '#2f8fd0', teal: '#2fb3a7', pink: '#e86aa8', purple: '#8a5ad9', orange: '#ff8a3a', green: '#43a85a', white: '#f6f2e8', cream: '#f4e6c4' };
const AP_FUN = [AP_COL.red, AP_COL.yellow, AP_COL.blue, AP_COL.pink, AP_COL.green, AP_COL.purple, AP_COL.orange, AP_COL.teal];
Object.assign(GROUND, { amusePark: '#e2d5bb', apGarden: '#5ead49', apFountain: '#d9ccb2' });
LS_WORDS.amusePark = { it: 'LUNA PARK', en: 'FUN PARK', es: 'PARQUE' };

// ---- aiuti ----
// solido con le facce: bot e top = punti sullo schermo (stesso numero, nell'ordine u+ poi v+ come (0,0),(1,0),(1,1),(0,1));
// si disegnano solo le facce che guardano lo schermo (area sullo schermo > 0); luce secondo la direzione della faccia
function apSolid(c, bot, top, col, dark, topCol) {
  const n = bot.length, area = q => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return s; };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, f = [bot[i], bot[j], top[j], top[i]];
    if (area(f) <= 0) continue;
    const dx = bot[j][0] - bot[i][0], dy = bot[j][1] - bot[i][1], L = Math.hypot(dx, dy) || 1;
    sbFill(c, f, mixHex(col, dark || shadeC(col, -0.28), Math.max(0, Math.min(1, 0.5 + 0.5 * dy / L))));
  }
  if (area(top) > 0) sbFill(c, top, topCol || shadeC(col, 0.12));
}
// persona seduta (piccola) sullo schermo: p = sedere; arms = braccia alzate
function apRider(c, p, k, shirt, skin, arms) {
  k = k || 1;
  c.fillStyle = shirt; c.fillRect(p[0] - 0.75 * k, p[1] - 2.2 * k, 1.5 * k, 1.9 * k);
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(p[0], p[1] - 2.2 * k, 0.75 * k, 1.9 * k);
  if (arms) { c.strokeStyle = skin; c.lineWidth = 0.45 * k; c.beginPath(); c.moveTo(p[0] - 0.6 * k, p[1] - 2 * k); c.lineTo(p[0] - 1.2 * k, p[1] - 3.6 * k); c.moveTo(p[0] + 0.6 * k, p[1] - 2 * k); c.lineTo(p[0] + 1.2 * k, p[1] - 3.6 * k); c.stroke(); }
  c.fillStyle = skin; c.beginPath(); c.arc(p[0], p[1] - 2.85 * k, 0.75 * k, 0, Math.PI * 2); c.fill();
}
const apSkin = i => PED_SKIN[i % PED_SKIN.length], apShirt = i => PED_SHIRTS[(i * 3 + 1) % PED_SHIRTS.length];
// lampadine colorate lungo una lista di punti sullo schermo (si accendono di notte: winGlow)
function apBulbs(c, pts, r, cols, on) {
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], col = cols[i % cols.length];
    c.fillStyle = on === false ? shadeC(col, -0.35) : col; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill();
  }
}
// punti lungo un segmento (per le lampadine e le ringhiere)
function apAlong(a, b, n) { const out = []; for (let i = 0; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return out; }
// ringhiera bassa di metallo (fila d'attesa) da (u0,v0) a (u1,v1): pezzo `draw`
function apRail(u0, v0, u1, v1, h = 3.4, col = '#c9ced4') {
  const box = [Math.min(u0, u1) - 0.01, Math.min(v0, v1) - 0.01, Math.max(u0, u1) + 0.01, Math.max(v0, v1) + 0.01];
  return { box, h, draw() {
    const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.12));
    enLn(agP(u0, v0, h), agP(u1, v1, h), col, 0.6);
    if (DETAIL) enLn(agP(u0, v0, h * 0.5), agP(u1, v1, h * 0.5), shadeC(col, -0.15), 0.4);
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, v = v0 + (v1 - v0) * i / n; enLn(agP(u, v, 0), agP(u, v, h), shadeC(col, -0.2), 0.45); }
  } };
}
// staccionata di ferro battuto colorata (bordo del parco)
function apFence(u0, v0, u1, v1, h = 5, col = '#3d4652') {
  const box = [Math.min(u0, u1) - 0.01, Math.min(v0, v1) - 0.01, Math.max(u0, u1) + 0.01, Math.max(v0, v1) + 0.01];
  return { box, h, draw() {
    const c = R_C, n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.05));
    enLn(agP(u0, v0, h), agP(u1, v1, h), col, 0.7); enLn(agP(u0, v0, 1), agP(u1, v1, 1), col, 0.5);
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, v = v0 + (v1 - v0) * i / n, big = i % 5 === 0; enLn(agP(u, v, 0), agP(u, v, h + (big ? 1.4 : 0.6)), col, big ? 0.7 : 0.35); if (big && DETAIL) { const p = agP(u, v, h + 1.6); c.fillStyle = AP_COL.yellow; c.beginPath(); c.arc(p[0], p[1], 0.55, 0, Math.PI * 2); c.fill(); } }
  } };
}
// bandierina a punta (pennant) che sventola
function apPennant(u, v, h, col) {
  return { box: [u - 0.012, v - 0.012, u + 0.012, v + 0.012], h, col: hflat('#e8ecef', '#c3c9cf', '#ffffff'), after() {
    const c = R_C, p = agP(u, v, h);
    if (!DETAIL) return; animSeen = true;
    const w = Math.sin(animT * 3.4 + u * 7) * 0.7;
    c.fillStyle = col; c.beginPath(); c.moveTo(p[0], p[1] + 0.4); c.quadraticCurveTo(p[0] + 3, p[1] + 1 + w, p[0] + 6.2, p[1] + 2 + w * 1.4); c.quadraticCurveTo(p[0] + 3, p[1] + 2.6 + w, p[0], p[1] + 3.6); c.closePath(); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p[0], p[1] - 0.2, 0.55, 0, Math.PI * 2); c.fill();
  } };
}
// lampione del parco: palo verde con la lanterna tonda
function apLampPart(u, v, h = 14) {
  return { box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h, draw() {
    const c = R_C, a = agP(u, v, 0), t = agP(u, v, h);
    enLn(a, t, '#2f4a3a', 0.9);
    if (!DETAIL) return;
    c.fillStyle = '#2f4a3a'; c.fillRect(t[0] - 1.1, t[1] - 0.4, 2.2, 0.8);
    c.fillStyle = '#fff4c8'; c.beginPath(); c.arc(t[0], t[1] - 1.6, 1.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(t[0] - 0.5, t[1] - 2.1, 0.45, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2f4a3a'; c.fillRect(t[0] - 0.5, t[1] - 3.3, 1, 0.5);
  } };
}
// ombrellone a spicchi (sul tavolino)
function apUmbrella(u, v, z, col, r = 0.12) {
  return { box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: z + 3, draw() {
    const c = R_C; enLn(agP(u, v, 0), agP(u, v, z + 2), '#e8e6df', 0.5);
    const n = 8, pts = []; for (let k = 0; k < n; k++) { const q = k / n * Math.PI * 2; pts.push(agP(u + Math.cos(q) * r, v + Math.sin(q) * r, z)); }
    for (let k = 0; k < n; k++) sbFill(c, [agP(u, v, z + 2.2), pts[k], pts[(k + 1) % n]], k & 1 ? '#ffffff' : col);
  } };
}
function apTable(u, v, col) {
  return { group: [
    { box: [u - 0.05, v - 0.05, u + 0.05, v + 0.05], h: 3, cyl: true, col: { l: '#f4f4f0', r: '#d4d4cc', t: '#ffffff' } },
    ...[[-0.1, 0], [0.1, 0], [0, -0.1], [0, 0.1]].map(([du, dv]) => ({ box: [u + du - 0.018, v + dv - 0.018, u + du + 0.018, v + dv + 0.018], h: 1.4, col: hflat(shadeC(col, -0.1), shadeC(col, -0.3), col) })),
  ] };
}
// cestino a strisce
const apBin = (u, v) => ({ box: [u - 0.035, v - 0.035, u + 0.035, v + 0.035], h: 3.4, cyl: true, col: { l: '#2f8f4a', r: '#226c38', t: '#1d3a28', band: [0.35, 0.7], bandColor: '#f2c230' } });

// ---- vialetto (t.ap): lastre, bordo di pietra verso fuori, ogni tanto un mosaico, un lampione o un vaso ----
function drawApTile(c, P, x, y, detail) { drawApTilePaint(c, P, x, y, apTileOpen(x, y), detail); }
function drawApTilePaint(c, P, x, y, open, detail, seed) {
  const h = (k) => hash(x + (seed || 0), y, k);
  if (detail) {
    // lastre: righe di fuga e qualche lastra di un altro colore
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (h(11 + i * 4 + j) < 0.18) sbFill(c, [P(i / 4 + 0.01, j / 4 + 0.01), P((i + 1) / 4 - 0.01, j / 4 + 0.01), P((i + 1) / 4 - 0.01, (j + 1) / 4 - 0.01), P(i / 4 + 0.01, (j + 1) / 4 - 0.01)], h(40 + i + j) < 0.5 ? '#e8dcc4' : '#cfbf9f');
    for (let k = 1; k < 4; k++) { aline(c, P(k / 4, 0), P(k / 4, 1), '#b8a684', 0.5, 0.4); aline(c, P(0, k / 4), P(1, k / 4), '#b8a684', 0.5, 0.4); }
    // mosaico colorato al centro (sui tile aperti da tutte le parti o a caso)
    if (h(5) < 0.2) {
      const col = AP_FUN[Math.floor(h(6) * AP_FUN.length)], pts = [], pts2 = [];
      for (let k = 0; k < 16; k++) { const q = k / 16 * Math.PI * 2; pts.push(P(0.5 + Math.cos(q) * 0.2, 0.5 + Math.sin(q) * 0.2)); pts2.push(P(0.5 + Math.cos(q) * 0.13, 0.5 + Math.sin(q) * 0.13)); }
      sbFill(c, pts, '#f6f2e8'); sbFill(c, pts2, col);
      const st = []; for (let k = 0; k < 10; k++) { const q = k / 10 * Math.PI * 2 - Math.PI / 2, rr = k & 1 ? 0.035 : 0.09; st.push(P(0.5 + Math.cos(q) * rr, 0.5 + Math.sin(q) * rr)); }
      sbFill(c, st, '#ffffff');
    }
  }
  // bordo di pietra dove il vialetto finisce (verso il prato)
  for (let d = 0; d < 4; d++) {
    if (open[d]) continue;
    const D = DIRS[d], [A, B] = edgeOf(D);
    const inw = [-D.dx * 0.08, -D.dy * 0.08];
    sbFill(c, [P(...A), P(...B), P(B[0] + inw[0], B[1] + inw[1]), P(A[0] + inw[0], A[1] + inw[1])], '#a99a7e');
    if (detail) aline(c, P(A[0] + inw[0], A[1] + inw[1]), P(B[0] + inw[0], B[1] + inw[1]), '#f0e6d2', 0.8, 0.5);
  }
  if (!detail) return;
  // lucine a terra lungo il bordo (di giorno due puntini nel cordolo, di notte si accendono: amuse-night.js)
  for (const q of apTileCurbs(open)) { const a = P(q[0], q[1]); c.fillStyle = '#6a6458'; c.fillRect(a[0] - 0.7, a[1] - 0.45, 1.4, 0.9); c.fillStyle = '#fff4d0'; c.fillRect(a[0] - 0.35, a[1] - 0.25, 0.7, 0.45); }
  // lampione su un bordo (uno ogni tanto), o un vaso di fiori, o un arco di lampadine sopra il vialetto
  const pr = apTileProps(x, y, open, seed);
  if (pr.arch) { drawApArch(c, P, pr.arch); return; }
  if (pr.lamp) {
    const a = P(pr.lamp[0], pr.lamp[1]), tp = [a[0], a[1] - 13];
    c.strokeStyle = '#2f4a3a'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(tp[0], tp[1]); c.stroke();
    c.fillStyle = '#2f4a3a'; c.fillRect(tp[0] - 1.1, tp[1] - 0.4, 2.2, 0.8);
    c.fillStyle = '#fff4c8'; c.beginPath(); c.arc(tp[0], tp[1] - 1.6, 1.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(tp[0] - 0.5, tp[1] - 2.1, 0.45, 0, Math.PI * 2); c.fill();
  } else if (pr.vase) {
    const a = P(pr.vase[0], pr.vase[1]), col = pr.vase[2];
    c.fillStyle = '#b5653a'; c.beginPath(); c.moveTo(a[0] - 1.6, a[1] - 2.4); c.lineTo(a[0] + 1.6, a[1] - 2.4); c.lineTo(a[0] + 1.1, a[1]); c.lineTo(a[0] - 1.1, a[1]); c.closePath(); c.fill();
    c.fillStyle = '#3f8f3a'; c.beginPath(); c.arc(a[0], a[1] - 3.2, 1.8, 0, Math.PI * 2); c.fill();
    for (let k = 0; k < 4; k++) { c.fillStyle = col; c.beginPath(); c.arc(a[0] - 1.1 + k * 0.75, a[1] - 3.4 - (k & 1) * 0.8, 0.5, 0, Math.PI * 2); c.fill(); }
  }
}
// lampione, vaso o arco di lampadine di un tile del vialetto: lo usano il disegno e le luci di notte (amuse-night.js).
// 20/12 (l'utente: "molte più luci sparse"): lampioni più fitti (prima 0.12) e gli archi sopra i vialetti dritti
function apTileProps(x, y, open, seed) {
  const h = k => hash(x + (seed || 0), y, k);
  const arch = apTileArch(x, y, open, seed);
  if (arch) return { arch };
  for (let d = 0; d < 4; d++) {
    if (open[d]) continue;
    const D = DIRS[d], [A, B] = edgeOf(D), m = [(A[0] + B[0]) / 2 - D.dx * 0.12, (A[1] + B[1]) / 2 - D.dy * 0.12];
    if (h(70 + d) < 0.26) return { lamp: m };
    if (h(80 + d) < 0.2) return { vase: [m[0], m[1], AP_FUN[Math.floor(h(90 + d) * AP_FUN.length)]] };
  }
  return {};
}
// arco di lampadine: sui tile dove il vialetto va dritto (aperto davanti e dietro, chiuso ai lati), uno ogni tre tile.
// [asse] = 'u' se il vialetto va lungo x (i pali stanno sui bordi v = 0 e v = 1), 'v' se va lungo y
function apTileArch(x, y, open, seed) {
  if (seed) return null;
  const alongU = open[1] && open[3] && !open[0] && !open[2], alongV = open[0] && open[2] && !open[1] && !open[3];   // DIRS: 0 -y, 1 +x, 2 +y, 3 -x
  if (alongU && x % 3 === 0 && hash(x, y, 96) < 0.85) return 'u';
  if (alongV && y % 3 === 0 && hash(x, y, 96) < 0.85) return 'v';
  return null;
}
// punti dell'arco (u, v del tile, z in px): due pali e la curva sopra il vialetto
const AP_ARCH = { H: 13, TOP: 19, N: 9 };
function apArchPts(axis) {
  const out = [], { H, TOP, N } = AP_ARCH;
  for (let i = 0; i <= N; i++) { const t = i / N, w = 0.1 + 0.8 * t, z = H + (TOP - H) * Math.sin(Math.PI * t); out.push(axis === 'u' ? [0.5, w, z] : [w, 0.5, z]); }
  return out;
}
function drawApArch(c, P, axis) {
  const pts = apArchPts(axis), S = q => { const a = P(q[0], q[1]); return [a[0], a[1] - q[2]]; };
  const f0 = pts[0], f1 = pts[pts.length - 1];
  for (const f of [f0, f1]) { const a = P(f[0], f[1]); c.strokeStyle = '#d9d2c2'; c.lineWidth = 1; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(a[0], a[1] - AP_ARCH.H); c.stroke(); c.fillStyle = '#c9a43a'; c.fillRect(a[0] - 0.9, a[1] - 0.9, 1.8, 0.9); }
  const sp = pts.map(S);
  c.strokeStyle = '#f6f2e8'; c.lineWidth = 0.9; c.beginPath(); sp.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke();
  c.strokeStyle = 'rgba(160,130,60,0.7)'; c.lineWidth = 0.35; c.beginPath(); sp.forEach((q, i) => i ? c.lineTo(q[0], q[1] + 0.5) : c.moveTo(q[0], q[1] + 0.5)); c.stroke();
  for (let i = 1; i < sp.length - 1; i++) { c.fillStyle = AP_FUN[i % AP_FUN.length]; c.beginPath(); c.arc(sp[i][0], sp[i][1] + 0.4, 0.6, 0, Math.PI * 2); c.fill(); }
  // stella in cima
  const m = sp[Math.floor(sp.length / 2)]; c.fillStyle = AP_COL.yellow; c.beginPath();
  for (let k = 0; k < 10; k++) { const q = k / 10 * Math.PI * 2 - Math.PI / 2, rr = k & 1 ? 0.8 : 1.9; c.lineTo(m[0] + Math.cos(q) * rr, m[1] - 2.2 + Math.sin(q) * rr); }
  c.closePath(); c.fill();
}
// lucine a terra nel cordolo (due per ogni bordo chiuso): [u, v]
function apTileCurbs(open) {
  const out = [];
  for (let d = 0; d < 4; d++) {
    if (open[d]) continue;
    const D = DIRS[d], [A, B] = edgeOf(D);
    for (const t of [0.25, 0.75]) out.push([A[0] + (B[0] - A[0]) * t - D.dx * 0.05, A[1] + (B[1] - A[1]) * t - D.dy * 0.05]);
  }
  return out;
}
function apTileOpen(x, y) {
  const t = game.map[y][x], open = [];
  for (let d = 0; d < 4; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy, n = inMap(nx, ny) ? game.map[ny][nx] : null;
    open.push(!!n && (n.ap === t.ap || (n.building && (n.building.park === t.ap || n.building.id === t.ap))));
  }
  return open;
}
// i due angoli del lato del tile verso la direzione D (u, v del tile: u = x, v = y)
function edgeOf(D) {
  if (D.dx === 1) return [[1, 0], [1, 1]];
  if (D.dx === -1) return [[0, 0], [0, 1]];
  if (D.dy === 1) return [[0, 1], [1, 1]];
  return [[0, 0], [1, 0]];
}

// ---- ingresso (4x2): davanti (+v) la strada, dietro (v = 0) il parco ----
function drawAmusePark(c, ax, ay, base, r) { withRotRect(4, 2, () => drawAmusePark42(c, ax, ay, base, r)); }
function drawAmusePark42(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const word = lsWord('amusePark');
  groundRect(c, ax, ay, base, [0.04, 0.04, 3.96, 1.96], r, '#e2d5bb');
  groundRect(c, ax, ay, base, [1.5, 0.04, 2.5, 1.96], r, '#c9433a');   // tappeto rosso sotto il cancello
  if (DETAIL) {
    for (let u = 0.2; u < 3.9; u += 0.2) groundLine(c, ax, ay, base, r, [[u, 0.04], [u, 1.96]], 'rgba(150,130,100,0.25)', 0.4);
    groundLine(c, ax, ay, base, r, [[1.5, 0.04], [1.5, 1.96]], '#f2c230', 0.6); groundLine(c, ax, ay, base, r, [[2.5, 0.04], [2.5, 1.96]], '#f2c230', 0.6);
    for (let v = 0.25; v < 1.9; v += 0.3) groundPoly(c, ax, ay, base, r, ellipsePts(2, v, 0.08, 0.05, 10), '#f2c230');
  }
  const TW1 = [1.08, 0.5, 1.5, 1.05], TW2 = [2.5, 0.5, 2.92, 1.05], TH = 26;
  const STR = hflat('#f6f2e8', '#d9d2c2', '#ffffff');
  const tower = (B, cone) => ({ group: [
    { box: B, h: TH, col: STR, doors: [
      ...['+v', '-v', '+u', '-u'].flatMap(f => [0, 1, 2, 3].map(i => ({ face: f, a: f[1] === 'v' ? B[0] : B[1], b: f[1] === 'v' ? B[2] : B[3], z0: 3 + i * 5.5, z1: 5.5 + i * 5.5, color: AP_COL.red }))),
      ...['+v', '-v'].map(f => ({ face: f, a: (B[0] + B[2]) / 2 - 0.07, b: (B[0] + B[2]) / 2 + 0.07, z0: 17, z1: 21, color: '#8fc8ea' }))],
      after(bx, top) {
        if (!DETAIL) return;
        const ps = [[B[0], B[3]], [B[2], B[3]], [B[2], B[1]]].map(([u, v]) => agP(u, v, TH + 0.4));
        apBulbs(R_C, [...apAlong(ps[0], ps[1], 5), ...apAlong(ps[1], ps[2], 5)], 0.5, ['#fff3b0', '#ffd24a']);
      } },
    { box: [B[0] - 0.03, B[1] - 0.03, B[2] + 0.03, B[3] + 0.03], z: TH, h: 1.6, col: hflat(AP_COL.yellow, shadeC(AP_COL.yellow, -0.2), '#ffe27a') },
    { box: [B[0] + 0.02, B[1] + 0.03, B[2] - 0.02, B[3] - 0.03], z: TH + 1.6, h: 13, draw() {   // cupola a cipolla a spicchi
      const c2 = R_C, cu = (B[0] + B[2]) / 2, cv = (B[1] + B[3]) / 2, rr = 0.22, n = 12, z0 = TH + 1.6;
      const prof = [[1, 0], [1.08, 2.5], [0.95, 5.5], [0.6, 8.5], [0.25, 11], [0, 13]];
      for (let s = 0; s < prof.length - 1; s++) for (let k = 0; k < n; k++) {
        const q0 = k / n * Math.PI * 2, q1 = (k + 1) / n * Math.PI * 2, [r0, z1] = prof[s], [r1, z2] = prof[s + 1];
        const pts = [agP(cu + Math.cos(q0) * rr * r0, cv + Math.sin(q0) * rr * r0, z0 + z1), agP(cu + Math.cos(q1) * rr * r0, cv + Math.sin(q1) * rr * r0, z0 + z1), agP(cu + Math.cos(q1) * rr * r1, cv + Math.sin(q1) * rr * r1, z0 + z2), agP(cu + Math.cos(q0) * rr * r1, cv + Math.sin(q0) * rr * r1, z0 + z2)];
        const nx = Math.cos((q0 + q1) / 2), ny = Math.sin((q0 + q1) / 2), facing = rotVec(nx, ny, SB_R);
        if (facing[0] + facing[1] < -0.35) continue;
        sbFill(c2, pts, mixHex(k & 1 ? cone : '#ffffff', '#5a3a60', Math.max(0, 0.15 - 0.25 * facing[0] + 0.25 * facing[1]) * 0.6));
      }
      const tp = agP(cu, cv, z0 + 13); enLn(tp, [tp[0], tp[1] - 4], '#c9a43a', 0.6);
      c2.fillStyle = '#f2c230'; c2.beginPath(); c2.arc(tp[0], tp[1] - 4.5, 0.9, 0, Math.PI * 2); c2.fill();
    } },
  ] });
  const booth = (B, col) => [{ group: [
    { box: B, h: 13, col: hflat(col, shadeC(col, -0.2), shadeC(col, 0.1)), doors: [
      { face: '+v', a: B[0] + 0.1, b: B[2] - 0.1, z0: 4, z1: 10, color: '#2a2a33', paint(c2, P, q) {
        sbFill(c2, q, '#3a3f4a'); if (!DETAIL) return;
        const m = P(0.5, 0.3); apRider(c2, [m[0], m[1] + 1.5], 1.1, '#e0463c', apSkin(2));   // la cassiera
        sbFill(c2, [P(0, 0), P(1, 0), P(1, 0.12), P(0, 0.12)], '#f6f2e8');                   // banco
        enLn(P(0.33, 0), P(0.33, 1), '#f6f2e8', 0.4); enLn(P(0.66, 0), P(0.66, 1), '#f6f2e8', 0.4);
      } },
      ...['-v', '+u', '-u'].map(f => ({ face: f, a: (f[1] === 'v' ? B[0] : B[1]) + 0.12, b: (f[1] === 'v' ? B[2] : B[3]) - 0.12, z0: 5, z1: 9, color: '#8fc8ea' })),
      ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? B[0] : B[1], b: f[1] === 'v' ? B[2] : B[3], z0: 11, z1: 13, color: '#ffffff' }))],
      after(bx, top) { agFlatRoof(B, top, shadeC(col, -0.25), '#ffffff'); } },
    { box: [B[0] + 0.08, B[1] + 0.06, B[2] - 0.08, B[3] - 0.06], z: 13, h: 9, draw() {   // tetto a punta a spicchi bianchi e rossi
      const c2 = R_C, cu = (B[0] + B[2]) / 2, cv = (B[1] + B[3]) / 2, ru = (B[2] - B[0]) / 2 - 0.04, rv = (B[3] - B[1]) / 2 - 0.02, n = 10, tp = agP(cu, cv, 22);
      for (let k = 0; k < n; k++) {
        const q0 = k / n * Math.PI * 2, q1 = (k + 1) / n * Math.PI * 2, f = rotVec(Math.cos((q0 + q1) / 2), Math.sin((q0 + q1) / 2), SB_R);
        if (f[0] + f[1] < -0.5) continue;
        sbFill(c2, [agP(cu + Math.cos(q0) * ru, cv + Math.sin(q0) * rv, 13), agP(cu + Math.cos(q1) * ru, cv + Math.sin(q1) * rv, 13), tp], mixHex(k & 1 ? AP_COL.red : '#ffffff', '#3a2a40', Math.max(0, 0.12 - 0.2 * f[0] + 0.2 * f[1])));
      }
      enLn(tp, [tp[0], tp[1] - 3], '#c9a43a', 0.5);
    } },
  ] }, sbAwning(B[0] + 0.05, B[2] - 0.05, B[3], 10.5, [AP_COL.red, '#ffffff'], 0.12)];   // la tenda fuori dal gruppo: girando l'edificio sta dietro
  const parts = [
    tower(TW1, AP_COL.pink), tower(TW2, AP_COL.blue),
    { box: [1.5, 0.66, 2.5, 0.92], z: 16, h: 5, col: hflat(AP_COL.purple, shadeC(AP_COL.purple, -0.25), shadeC(AP_COL.purple, 0.15)), doors: [
      ...['+v', '-v'].map(f => ({ face: f, a: 1.5, b: 2.5, z0: 0.6, z1: 1.4, color: AP_COL.yellow }))] },   // quote relative al pezzo
    // insegna grande davanti al cancello, con le lampadine
    { box: [1.18, 1.1, 2.82, 1.16], z: 21, h: 9, col: hflat(AP_COL.blue, shadeC(AP_COL.blue, -0.25), '#ffffff'), after(bx, top) {
      if (!DETAIL) return;
      const B = [1.18, 1.1, 2.82, 1.16];
      for (const f of ['+v', '-v']) {
        if (!sbSeen(f)) continue;
        lsQuad(f, B, 1.24, 2.76, 22, 29, '#1f5f9f');
        lsLetters(f, B, 1.32, 2.68, 25.5, 4.2, word, winKeyColor({}) || '#ffe27a');
        const a = agFacePt(f, B, 1.18, 30), b = agFacePt(f, B, 2.82, 30), a2 = agFacePt(f, B, 1.18, 21), b2 = agFacePt(f, B, 2.82, 21);
        apBulbs(R_C, [...apAlong(a, b, 14), ...apAlong(a2, b2, 14)], 0.45, ['#fff3b0', '#ff7a5a', '#ffd24a']);
      }
    } },
    // tornelli sotto l'arco
    ...[1.62, 1.78, 1.94, 2.06, 2.22, 2.38].map(u => ({ box: [u - 0.02, 0.86, u + 0.02, 0.98], h: 4.5, col: hflat('#c9ced4', '#9aa1a9', '#e8ecef') })),
    ...booth([0.18, 0.9, 0.95, 1.42], AP_COL.yellow), ...booth([3.05, 0.9, 3.82, 1.42], AP_COL.teal),
    // file d'attesa davanti alle biglietterie
    apRail(0.18, 1.55, 0.95, 1.55), apRail(0.18, 1.78, 0.95, 1.78), apRail(3.05, 1.55, 3.82, 1.55), apRail(3.05, 1.78, 3.82, 1.78),
    // staccionata del parco dietro, ai lati del cancello
    apFence(0.06, 0.08, 1.06, 0.08), apFence(2.94, 0.08, 3.94, 0.08),
    apFence(0.06, 0.08, 0.06, 0.8), apFence(3.94, 0.08, 3.94, 0.8),
    // aiuole e bandierine
    agPlanter(0.12, 1.9), agPlanter(3.88, 1.9),
    apPennant(1.02, 1.62, 14, AP_COL.pink), apPennant(2.98, 1.62, 14, AP_COL.blue),
    apLampPart(1.25, 1.85), apLampPart(2.75, 1.85),
    apBin(0.98, 1.9),
  ];
  drawParts2(c, ax, ay, base, r, parts);
  // fili di lampadine dalle torri alle biglietterie (sopra a tutto)
  if (DETAIL) {
    for (const [a, b] of [[[1.1, 0.78], [0.55, 1.16]], [[2.9, 0.78], [3.45, 1.16]]]) {
      const A = agP(a[0], a[1], TH - 1), B = agP(b[0], b[1], 21), pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t + Math.sin(Math.PI * t) * 3.2]); }
      for (let i = 0; i < pts.length - 1; i++) enLn(pts[i], pts[i + 1], '#3a3a40', 0.3);
      apBulbs(R_C, pts.slice(1, -1), 0.55, ['#ff5a5a', '#ffe27a', '#6ad0ff', '#7aff8a']);
    }
  }
}

// ---- strutture piccole ----
function drawApBuilding(c, b, base) {
  const r = b.rot || 0, run = !!b.apRun, ax = b.ax, ay = b.ay;
  switch (b.kind) {
    case 'apIce': return withRotSize(1, () => drawApIce(c, ax, ay, base, r, run));
    case 'apCandy': return withRotSize(1, () => drawApCandy(c, ax, ay, base, r, run));
    case 'apGifts': return withRotSize(1, () => drawApGifts(c, ax, ay, base, r, run));
    case 'apWC': return withRotSize(1, () => drawApWC(c, ax, ay, base, r));
    case 'apGarden': return withRotSize(1, () => drawApGarden(c, ax, ay, base, r));
    case 'apFood': return drawApFood(c, ax, ay, base, r, run);
    case 'apFountain': return drawApFountain(c, ax, ay, base, r, run);
    case 'apStage': return withRotRect(3, 2, () => drawApStage(c, ax, ay, base, r, run));
  }
  if (typeof drawApRide === 'function') drawApRide(c, b, base, r, run);
}
function apPad(c, ax, ay, base, r, W, H, col) {   // pavimento della struttura
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, W - 0.03, H - 0.03], r, col || AP_GROUND);
}

// gelati: chiosco rosa con il cono gigante sul tetto
function drawApIce(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 1, 1);
  const B = [0.2, 0.16, 0.8, 0.6], PINK = '#f7b6c8';
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: B, h: 11, col: hflat(PINK, '#d98fa6', '#ffd0dc'), doors: [
        { face: '+v', a: 0.28, b: 0.72, z0: 4, z1: 9, color: '#3a2a30', paint(c2, P, q) {
          sbFill(c2, q, '#4a3238'); if (!DETAIL) return;
          for (let k = 0; k < 5; k++) { const p = P(0.12 + k * 0.19, 0.22); c2.fillStyle = ['#ff8fd0', '#f4f1e6', '#a0522d', '#9ce05a', '#ffd84a'][k]; c2.beginPath(); c2.arc(p[0], p[1] - 0.4, 0.75, 0, Math.PI * 2); c2.fill(); }
          sbFill(c2, [P(0, 0), P(1, 0), P(1, 0.1), P(0, 0.1)], '#ffffff');
        } },
        { face: '-v', a: 0.4, b: 0.6, z1: 8, color: '#8a5a6a' },
        ...['+u', '-u'].map(f => ({ face: f, a: 0.24, b: 0.52, z0: 4, z1: 8.5, color: '#ffffff', paint(c2, P, q) { sbFill(c2, q, '#ffffff'); if (!DETAIL) return; const p = P(0.5, 0.45); c2.fillStyle = '#d9a05a'; c2.beginPath(); c2.moveTo(p[0] - 0.9, p[1] - 0.6); c2.lineTo(p[0] + 0.9, p[1] - 0.6); c2.lineTo(p[0], p[1] + 1.6); c2.closePath(); c2.fill(); c2.fillStyle = '#ff8fd0'; c2.beginPath(); c2.arc(p[0], p[1] - 1.1, 0.9, 0, Math.PI * 2); c2.fill(); } })),
        ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? B[0] : B[1], b: f[1] === 'v' ? B[2] : B[3], z0: 10, z1: 11, color: '#ffffff' }))],
        after(bx, top) { agFlatRoof(B, top, '#e89ab0', '#ffffff'); } },
      { box: [0.4, 0.3, 0.6, 0.46], z: 11, h: 15, draw() {   // cono gigante: cialda e due palline, la ciliegia
        const c2 = R_C, cu = 0.5, cv = 0.38, tip = agP(cu, cv, 11.5), top = agP(cu, cv, 19.5), w = 3.2;
        c2.fillStyle = '#d9a05a'; c2.beginPath(); c2.moveTo(tip[0], tip[1]); c2.lineTo(top[0] - w, top[1]); c2.lineTo(top[0] + w, top[1]); c2.closePath(); c2.fill();
        c2.fillStyle = 'rgba(0,0,0,0.15)'; c2.beginPath(); c2.moveTo(tip[0], tip[1]); c2.lineTo(top[0], top[1]); c2.lineTo(top[0] + w, top[1]); c2.closePath(); c2.fill();
        if (DETAIL) for (let k = 1; k < 4; k++) { const f = k / 4; enLn([tip[0] + (top[0] - w - tip[0]) * f, tip[1] + (top[1] - tip[1]) * f], [tip[0] + (top[0] + w * 0.3 - tip[0]) * f * 1.3, tip[1] + (top[1] - tip[1]) * f * 1.3], '#b07a3a', 0.35); }
        const ball = (y, col, rr) => { c2.fillStyle = col; c2.beginPath(); c2.arc(top[0], y, rr, 0, Math.PI * 2); c2.fill(); c2.fillStyle = 'rgba(255,255,255,0.45)'; c2.beginPath(); c2.arc(top[0] - rr * 0.35, y - rr * 0.35, rr * 0.3, 0, Math.PI * 2); c2.fill(); c2.fillStyle = 'rgba(0,0,0,0.12)'; c2.beginPath(); c2.arc(top[0] + rr * 0.3, y + rr * 0.2, rr * 0.55, 0, Math.PI * 2); c2.fill(); };
        ball(top[1] - 2, '#ff8fd0', 3.4); ball(top[1] - 6.2, '#9ce0b8', 2.9);
        c2.fillStyle = '#d8202a'; c2.beginPath(); c2.arc(top[0] + 0.6, top[1] - 9.4, 0.9, 0, Math.PI * 2); c2.fill();
        enLn([top[0] + 0.6, top[1] - 10.2], [top[0] + 1.6, top[1] - 11.4], '#3f7a2a', 0.35);
      } },
    ] },
    sbAwning(0.22, 0.78, 0.6, 9.5, [AP_COL.yellow, '#ffffff'], 0.11),
    apUmbrella(0.82, 0.84, 8, AP_COL.pink, 0.11), apTable(0.82, 0.84, AP_COL.yellow),
    apBin(0.14, 0.86),
  ]);
}

// zucchero filato e popcorn: carretto a righe con il tendone
function drawApCandy(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 1, 1);
  const B = [0.24, 0.32, 0.76, 0.6];
  drawParts2(c, ax, ay, base, r, [   // niente gruppo: il tendone lo coprirebbe tutto e le ruote davanti finirebbero sotto
      { box: B, h: 7, z: 1.2, col: hflat('#ffffff', '#d9d2c2', '#f6f2e8'), doors: [
        ...['+v', '-v'].flatMap(f => [0, 1, 2, 3, 4, 5].map(i => ({ face: f, a: 0.24 + i * 0.087 + 0.004, b: 0.24 + i * 0.087 + 0.044, z0: 0.2, z1: 6.8, color: AP_COL.red }))),
        ...['+u', '-u'].flatMap(f => [0, 1, 2].map(i => ({ face: f, a: 0.32 + i * 0.093 + 0.005, b: 0.32 + i * 0.093 + 0.047, z0: 0.2, z1: 6.8, color: AP_COL.red })))] },
      { box: [0.26, 0.32, 0.74, 0.6], z: 8.2, h: 8, draw() {   // pali del tendone, macchina dei popcorn, zucchero filato: in ordine di profondità
        const c2 = R_C, items = [];
        for (const [u, v] of [[0.3, 0.32], [0.7, 0.32], [0.3, 0.6], [0.7, 0.6]]) items.push([apDepth(u, v), () => { enLn(agP(u, v, 8.2), agP(u, v, 16.2), '#c3c9cf', 0.9); enLn(agP(u, v, 8.2), agP(u, v, 16.2), '#ffffff', 0.4); }]);
        items.push([apDepth(0.46, 0.54), () => {
          const P = (u, v, z) => agP(u, v, z), q = [[0.34, 0.38], [0.46, 0.38], [0.46, 0.54], [0.34, 0.54]];
          apSolid(c2, q.map(([u, v]) => P(u, v, 8.2)), q.map(([u, v]) => P(u, v, 13)), '#cfe8f4', '#a9cde0', '#e4f4fb');
          if (DETAIL) for (let k = 0; k < 6; k++) { const p = P(0.36 + (k % 3) * 0.04, 0.42 + Math.floor(k / 3) * 0.07, 9 + (k % 2)); c2.fillStyle = k % 3 ? '#fff3c0' : '#ffe27a'; c2.beginPath(); c2.arc(p[0], p[1], 0.8, 0, Math.PI * 2); c2.fill(); }
          sbFill(c2, q.map(([u, v]) => P(u, v, 13.4)), AP_COL.red);
        }]);
        items.push([apDepth(0.66, 0.5), () => {
          for (const [u, v, col, z] of [[0.58, 0.44, '#ffb3d9', 12], [0.66, 0.46, '#b3d9ff', 13.2], [0.62, 0.5, '#ffe0f0', 11.5]]) {
            const a = agP(u, v, 8.2), t = agP(u, v, z); enLn(a, t, '#f4efe2', 0.4);
            c2.fillStyle = col; c2.beginPath(); c2.arc(t[0], t[1] - 1.5, 1.9, 0, Math.PI * 2); c2.fill();
            c2.fillStyle = 'rgba(255,255,255,0.5)'; c2.beginPath(); c2.arc(t[0] - 0.6, t[1] - 2.2, 0.7, 0, Math.PI * 2); c2.fill();
          }
        }]);
        items.sort((a, b) => a[0] - b[0]); for (const [, f] of items) f();
      } },
      { box: [0.2, 0.28, 0.8, 0.64], z: 16.2, h: 2.4, draw() {   // tendone a righe con il bordo smerlato
        const c2 = R_C, n = 8, z = 16.2;
        for (let i = 0; i < n; i++) {
          const u0 = 0.2 + i * 0.6 / n, u1 = u0 + 0.6 / n;
          sbFill(c2, [agP(u0, 0.28, z), agP(u1, 0.28, z), agP(u1, 0.64, z), agP(u0, 0.64, z)], i & 1 ? '#ffffff' : AP_COL.red);
          if (sbSeen('+v')) { const a = agP(u0, 0.64, z), b = agP(u1, 0.64, z), m = agP((u0 + u1) / 2, 0.64, z - 1.6); c2.fillStyle = i & 1 ? '#ffffff' : AP_COL.red; c2.beginPath(); c2.moveTo(a[0], a[1]); c2.lineTo(b[0], b[1]); c2.quadraticCurveTo(m[0], m[1] + 1, a[0], a[1]); c2.fill(); }
          if (sbSeen('-v')) { const a = agP(u0, 0.28, z), b = agP(u1, 0.28, z), m = agP((u0 + u1) / 2, 0.28, z - 1.6); c2.fillStyle = i & 1 ? '#ffffff' : AP_COL.red; c2.beginPath(); c2.moveTo(a[0], a[1]); c2.lineTo(b[0], b[1]); c2.quadraticCurveTo(m[0], m[1] + 1, a[0], a[1]); c2.fill(); }
        }
        // secchiello di popcorn gigante sopra
        const p = agP(0.5, 0.46, z + 0.6);
        c2.fillStyle = '#ffffff'; c2.beginPath(); c2.moveTo(p[0] - 2.4, p[1] - 6); c2.lineTo(p[0] + 2.4, p[1] - 6); c2.lineTo(p[0] + 1.7, p[1]); c2.lineTo(p[0] - 1.7, p[1]); c2.closePath(); c2.fill();
        c2.fillStyle = AP_COL.red; for (let k = 0; k < 3; k++) { const x0 = p[0] - 2.2 + k * 1.6; c2.beginPath(); c2.moveTo(x0, p[1] - 6); c2.lineTo(x0 + 0.8, p[1] - 6); c2.lineTo(x0 + 0.75 + (k - 1) * 0.15, p[1]); c2.lineTo(x0 + 0.25 + (k - 1) * 0.15, p[1]); c2.closePath(); c2.fill(); }
        for (let k = 0; k < 7; k++) { c2.fillStyle = k & 1 ? '#fff3c0' : '#ffe27a'; c2.beginPath(); c2.arc(p[0] - 2 + k * 0.66, p[1] - 6.4 - (k % 3) * 0.5, 0.95, 0, Math.PI * 2); c2.fill(); }
      } },
    // ruote del carretto: una coppia per fianco (pezzi a parte, così girando stanno davanti o dietro)
    ...[[0.28, 0.32], [0.6, 0.64]].map(([v0, v1]) => ({ box: [0.3, v0, 0.7, v1], h: 3.2, draw() {
      const c2 = R_C, v = (v0 + v1) / 2;
      for (const u of [0.32, 0.68]) { const p = agP(u, v, 1.6); c2.fillStyle = '#2b2b30'; c2.beginPath(); c2.ellipse(p[0], p[1], 1.5, 1.6, 0, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#e8c23a'; c2.beginPath(); c2.arc(p[0], p[1], 0.5, 0, Math.PI * 2); c2.fill(); }
    } })),
    apBin(0.86, 0.86),
  ]);
}

// souvenir: negozietto viola con la vetrina dei pupazzi e il mazzo di palloncini
function drawApGifts(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 1, 1);
  const B = [0.16, 0.16, 0.7, 0.62], PU = '#9b6fd6';
  drawParts2(c, ax, ay, base, r, [
    { box: B, h: 12, col: hflat(PU, '#7a52b0', '#b48fe6'), roof: { rh: 6, back: '#5a3a90', roof: '#f2c230' }, doors: [
      { face: '+v', a: 0.22, b: 0.36, z1: 8.5, color: '#4a2f70' },
      { face: '+v', a: 0.4, b: 0.66, z0: 3, z1: 9, color: '#bfe3f2', paint(c2, P, q) {
        sbFill(c2, q, '#d6eef8'); if (!DETAIL) return;
        sbFill(c2, [P(0, 0), P(1, 0), P(1, 0.12), P(0, 0.12)], '#ffffff');
        const cols = ['#c8955a', '#ff8fd0', '#6ad0ff', '#f2c230', '#9ce05a'];
        for (let k = 0; k < 5; k++) { const p = P(0.12 + k * 0.19, 0.3 + (k & 1) * 0.25); c2.fillStyle = cols[k]; c2.beginPath(); c2.arc(p[0], p[1] - 0.6, 0.85, 0, Math.PI * 2); c2.fill(); c2.beginPath(); c2.arc(p[0] - 0.55, p[1] - 1.4, 0.35, 0, Math.PI * 2); c2.arc(p[0] + 0.55, p[1] - 1.4, 0.35, 0, Math.PI * 2); c2.fill(); }
      } },
      ...['-v', '+u', '-u'].map(f => ({ face: f, a: (f[1] === 'v' ? B[0] : B[1]) + 0.12, b: (f[1] === 'v' ? B[2] : B[3]) - 0.12, z0: 4, z1: 8.5, color: '#bfe3f2' })),
      ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? B[0] : B[1], b: f[1] === 'v' ? B[2] : B[3], z0: 10.4, z1: 11.4, color: '#f2c230' }))] },
    sbAwning(0.38, 0.68, 0.62, 9.8, [AP_COL.teal, '#ffffff'], 0.1),
    // mazzo di palloncini legato al paletto
    { box: [0.78, 0.74, 0.92, 0.88], h: 22, draw() {
      const c2 = R_C, a = agP(0.85, 0.81, 0), k = agP(0.85, 0.81, 6);
      enLn(a, k, '#8a6a4a', 0.7);
      if (run) animSeen = true;
      for (let i = 0; i < 7; i++) {
        const sw = run ? Math.sin(animT * 1.5 + i * 1.3) * 0.9 : 0, q = i / 7 * Math.PI * 2;
        const p = [k[0] + Math.cos(q) * 2.6 + sw, k[1] - 11 - Math.sin(q) * 1.6 - (i % 3) * 1.4];
        c2.strokeStyle = 'rgba(80,80,80,0.6)'; c2.lineWidth = 0.25; c2.beginPath(); c2.moveTo(k[0], k[1]); c2.lineTo(p[0], p[1] + 1.6); c2.stroke();
        c2.fillStyle = AP_FUN[i % AP_FUN.length]; c2.beginPath(); c2.ellipse(p[0], p[1], 1.5, 1.8, 0, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = 'rgba(255,255,255,0.6)'; c2.beginPath(); c2.ellipse(p[0] - 0.5, p[1] - 0.6, 0.35, 0.55, -0.4, 0, Math.PI * 2); c2.fill();
      }
    } },
    agPlanter(0.12, 0.88),
  ]);
}

// bagni: casetta piastrellata con due porte e la scritta WC
function drawApWC(c, ax, ay, base, r) {
  apPad(c, ax, ay, base, r, 1, 1);
  const B = [0.14, 0.18, 0.86, 0.66];
  drawParts2(c, ax, ay, base, r, [
    { box: B, h: 10, col: hflat('#eaf4f8', '#c4d6de', '#f4fafc'), doors: [
      { face: '+v', a: 0.22, b: 0.4, z1: 8, color: '#2f6fc4', paint(c2, P, q) { sbFill(c2, q, '#2f6fc4'); if (DETAIL) { const p = P(0.5, 0.75); c2.fillStyle = '#ffffff'; c2.beginPath(); c2.arc(p[0], p[1] - 0.8, 0.5, 0, Math.PI * 2); c2.fill(); c2.fillRect(p[0] - 0.45, p[1] - 0.2, 0.9, 1.4); } } },
      { face: '+v', a: 0.6, b: 0.78, z1: 8, color: '#d9507a', paint(c2, P, q) { sbFill(c2, q, '#d9507a'); if (DETAIL) { const p = P(0.5, 0.75); c2.fillStyle = '#ffffff'; c2.beginPath(); c2.arc(p[0], p[1] - 0.8, 0.5, 0, Math.PI * 2); c2.fill(); c2.beginPath(); c2.moveTo(p[0], p[1] - 0.3); c2.lineTo(p[0] + 0.7, p[1] + 1.2); c2.lineTo(p[0] - 0.7, p[1] + 1.2); c2.fill(); } } },
      ...['-v', '+u', '-u'].map(f => ({ face: f, a: (f[1] === 'v' ? B[0] : B[1]) + 0.15, b: (f[1] === 'v' ? B[2] : B[3]) - 0.15, z0: 6.5, z1: 8.5, color: '#9cc4d6' })),
      ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? B[0] : B[1], b: f[1] === 'v' ? B[2] : B[3], z0: 2, z1: 2.6, color: '#2fb3a7' }))],
      after(bx, top) {
        agFlatRoof(B, top, '#9aa8b0', '#ffffff');
        if (!DETAIL) return;
        for (const f of ['+v', '-v']) { lsQuad(f, B, 0.43, 0.57, 3.5, 7.5, '#2fb3a7'); lsLetters(f, B, 0.445, 0.555, 5.5, 2.6, 'WC', '#ffffff'); }
      } },
    { box: [0.66, 0.36, 0.78, 0.48], z: 10, h: 2.6, col: hflat('#c9ced4', '#9aa1a9', '#e8ecef') },
    hedge(0.08, 0.08, 0.92, 0.14, 3.4),
    { box: [0.08, 0.78, 0.18, 0.88], h: 5, draw() {   // fontanella per bere
      const c2 = R_C, p = agP(0.13, 0.83, 0); c2.fillStyle = '#9aa1a9'; c2.fillRect(p[0] - 0.9, p[1] - 4.5, 1.8, 4.5); c2.fillStyle = 'rgba(0,0,0,0.2)'; c2.fillRect(p[0], p[1] - 4.5, 0.9, 4.5);
      c2.fillStyle = '#c4cad0'; c2.beginPath(); c2.ellipse(p[0], p[1] - 4.6, 1.6, 0.8, 0, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#6ab8e4'; c2.beginPath(); c2.ellipse(p[0], p[1] - 4.6, 1, 0.45, 0, 0, Math.PI * 2); c2.fill();
    } },
  ]);
}

// aiuola con la siepe a forma di elefante e due panchine
function drawApGarden(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 0.97, 0.97], r, '#5ead49');
  groundPoly(c, ax, ay, base, r, ellipsePts(0.5, 0.5, 0.36, 0.36, 24), '#8a6a4a');
  if (DETAIL) for (let k = 0; k < 18; k++) { const q = k / 18 * Math.PI * 2, rr = 0.24 + (k & 1) * 0.08; groundPoly(c, ax, ay, base, r, ellipsePts(0.5 + Math.cos(q) * rr, 0.5 + Math.sin(q) * rr, 0.04, 0.04, 8), AP_FUN[k % AP_FUN.length]); }
  drawParts2(c, ax, ay, base, r, [
    { box: [0.32, 0.36, 0.68, 0.64], h: 13, draw() {   // elefante di siepe (si vede di lato)
      const c2 = R_C, m = agP(0.5, 0.5, 0), G = '#3f8f3a', D = '#2f6f2c';
      for (const dx of [-3.2, -1.2, 1.2, 3.2]) { c2.fillStyle = D; c2.fillRect(m[0] + dx - 0.8, m[1] - 4, 1.6, 4); }
      c2.fillStyle = G; c2.beginPath(); c2.ellipse(m[0], m[1] - 6.5, 5.2, 3.6, 0, 0, Math.PI * 2); c2.fill();
      c2.beginPath(); c2.arc(m[0] + 5, m[1] - 8.5, 2.6, 0, Math.PI * 2); c2.fill();
      c2.strokeStyle = G; c2.lineWidth = 1.4; c2.beginPath(); c2.moveTo(m[0] + 7.2, m[1] - 8); c2.quadraticCurveTo(m[0] + 8.6, m[1] - 5, m[0] + 7.8, m[1] - 3); c2.stroke();
      c2.fillStyle = D; c2.beginPath(); c2.ellipse(m[0] + 3.4, m[1] - 8.2, 1.4, 2, 0.3, 0, Math.PI * 2); c2.fill();
      if (DETAIL) { c2.fillStyle = 'rgba(255,255,255,0.18)'; c2.beginPath(); c2.ellipse(m[0] - 1.5, m[1] - 8.5, 2.6, 1.2, -0.2, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#1d3a1b'; c2.beginPath(); c2.arc(m[0] + 5.6, m[1] - 9.2, 0.35, 0, Math.PI * 2); c2.fill(); }
    } },
    bench(0.5, 0.88, true), bench(0.12, 0.5, false),
  ]);
}

// ristorante del parco: chiosco degli hot dog con l'insegna gigante e la terrazza con i tavoli
function drawApFood(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 2, 2);
  groundRect(c, ax, ay, base, [0.1, 1.12, 1.9, 1.92], r, '#e8dcc6');
  if (DETAIL) for (let u = 0.25; u < 1.9; u += 0.25) groundLine(c, ax, ay, base, r, [[u, 1.12], [u, 1.92]], 'rgba(150,130,100,0.3)', 0.4);
  const B = [0.14, 0.12, 1.34, 1.02], Y = '#f6d35a';
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: B, h: 16, col: hflat(Y, '#d6b440', '#ffe58a'), doors: [
        { face: '+v', a: 0.24, b: 0.44, z1: 10, color: '#7a3a2a' },
        { face: '+v', a: 0.52, b: 1.24, z0: 4, z1: 11, color: '#2a2a33', paint(c2, P, q) {
          sbFill(c2, q, '#3a3f4a'); if (!DETAIL) return;
          sbFill(c2, [P(0, 0), P(1, 0), P(1, 0.12), P(0, 0.12)], '#ffffff');
          for (let k = 0; k < 3; k++) { const p = P(0.18 + k * 0.32, 0.3); apRider(c2, [p[0], p[1] + 1.4], 1.1, k === 1 ? '#ffffff' : AP_COL.red, apSkin(k + 1)); }
        } },
        { face: '+u', a: 0.24, b: 0.9, z0: 4, z1: 11, color: '#3a3f4a', paint(c2, P, q) { sbFill(c2, q, '#3a3f4a'); if (DETAIL) sbFill(c2, [P(0, 0), P(1, 0), P(1, 0.12), P(0, 0.12)], '#ffffff'); } },
        ...['-v', '-u'].map(f => ({ face: f, a: (f[1] === 'v' ? B[0] : B[1]) + 0.2, b: (f[1] === 'v' ? B[2] : B[3]) - 0.2, z0: 5, z1: 10, color: '#8fc8ea' })),
        ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? B[0] : B[1], b: f[1] === 'v' ? B[2] : B[3], z0: 13, z1: 16, color: AP_COL.red }))],
        after(bx, top) {
          agFlatRoof(B, top, '#c9433a', '#ffffff');
          if (!DETAIL) return;
          for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); for (let t = a + 0.08; t < b; t += 0.16) { const p = agFacePt(f, B, t, 14.5); R_C.fillStyle = '#ffffff'; R_C.beginPath(); R_C.arc(p[0], p[1], 0.45, 0, Math.PI * 2); R_C.fill(); } }
        } },
      { box: [0.4, 0.4, 1.08, 0.74], z: 16, h: 12, draw() {   // hot dog gigante sul tetto
        const c2 = R_C, a = agP(0.42, 0.57, 22), b = agP(1.06, 0.57, 22), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
        for (const p of [agP(0.55, 0.57, 16), agP(0.93, 0.57, 16)]) enLn(p, [p[0], p[1] - 5], '#8a9098', 0.8);
        c2.save(); c2.translate(mx, my); c2.rotate(ang);
        c2.fillStyle = '#d9a05a'; c2.beginPath(); c2.ellipse(0, 1.2, L + 0.5, 3.2, 0, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = '#b5773a'; c2.beginPath(); c2.ellipse(0, 2.2, L + 0.2, 2, 0, 0, Math.PI); c2.fill();
        c2.fillStyle = '#c0442a'; c2.beginPath(); c2.ellipse(0, -0.6, L + 2.4, 1.9, 0, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = 'rgba(255,255,255,0.3)'; c2.beginPath(); c2.ellipse(-1, -1.4, L, 0.5, 0, 0, Math.PI * 2); c2.fill();
        c2.strokeStyle = '#f2c230'; c2.lineWidth = 0.7; c2.beginPath(); for (let k = 0; k <= 10; k++) { const x = -L + k * L / 5; c2.lineTo(x, -1 + (k & 1 ? -0.8 : 0.4)); } c2.stroke();
        c2.restore();
      } },
    ] },
    sbAwning(0.5, 1.28, 1.02, 11.5, [AP_COL.red, '#ffffff'], 0.12),
    // terrazza: tavoli e ombrelloni
    ...[[0.45, 1.35, AP_COL.red], [1.0, 1.65, AP_COL.blue], [1.55, 1.35, AP_COL.green], [0.45, 1.75, AP_COL.yellow], [1.6, 1.78, AP_COL.pink]].flatMap(([u, v, col]) => [apTable(u, v, col), apUmbrella(u, v, 9, col, 0.16)]),
    // lavagna del menù
    { box: [1.52, 0.6, 1.62, 0.7], h: 7, draw() {
      const c2 = R_C, p = agP(1.57, 0.65, 0); c2.fillStyle = '#6a4a30'; c2.beginPath(); c2.moveTo(p[0] - 2, p[1]); c2.lineTo(p[0] - 1.6, p[1] - 7); c2.lineTo(p[0] + 1.6, p[1] - 7); c2.lineTo(p[0] + 2, p[1]); c2.closePath(); c2.fill();
      c2.fillStyle = '#2a3a30'; c2.fillRect(p[0] - 1.4, p[1] - 6.5, 2.8, 4);
      if (DETAIL) { c2.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) c2.fillRect(p[0] - 1, p[1] - 6 + k * 1.2, 2 - (k & 1) * 0.6, 0.35); }
    } },
    apBin(1.85, 1.0),
  ]);
}

// fontana danzante: vasca tonda con l'anello dei getti e il getto alto in mezzo
function drawApFountain(c, ax, ay, base, r, run) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#d9ccb2');
  groundPoly(c, ax, ay, base, r, ellipsePts(1, 1, 0.92, 0.92, 32), '#cfc2a8');
  if (DETAIL) for (let k = 0; k < 16; k++) { const q = k / 16 * Math.PI * 2; groundLine(c, ax, ay, base, r, [[1 + Math.cos(q) * 0.8, 1 + Math.sin(q) * 0.8], [1 + Math.cos(q) * 0.92, 1 + Math.sin(q) * 0.92]], 'rgba(140,120,90,0.35)', 0.4); }
  layerCut(c);
  groundPoly(c, ax, ay, base, r, ellipsePts(1, 1, 0.7, 0.7, 32), '#4aa8d8');
  groundPoly(c, ax, ay, base, r, ellipsePts(1, 1, 0.5, 0.5, 28), '#5ab8e4');
  if (DETAIL && run) { animSeen = true; for (let k = 0; k < 3; k++) { const t = (animT * 0.35 + k / 3) % 1; groundLine(c, ax, ay, base, r, ellipsePts(1, 1, 0.12 + 0.5 * t, 0.12 + 0.5 * t, 24), 'rgba(255,255,255,' + (0.5 * (1 - t)).toFixed(2) + ')', 0.5, true); } }
  layerCut(c);
  const RIM = { l: '#e8e0cc', r: '#c9bea6', t: '#f4eee0' };
  // bordo della vasca: anello di 16 pezzi (così le cose davanti e dietro si ordinano bene)
  const rim = [];
  for (let k = 0; k < 16; k++) {
    const q0 = k / 16 * Math.PI * 2, q1 = (k + 1) / 16 * Math.PI * 2, u0 = 1 + Math.cos(q0) * 0.72, v0 = 1 + Math.sin(q0) * 0.72, u1 = 1 + Math.cos(q1) * 0.72, v1 = 1 + Math.sin(q1) * 0.72;
    rim.push({ box: [Math.min(u0, u1) - 0.04, Math.min(v0, v1) - 0.04, Math.max(u0, u1) + 0.04, Math.max(v0, v1) + 0.04], h: 2.6, draw() {
      const o0 = 0.78, i0 = 0.68, P = (q, rr, z) => agP(1 + Math.cos(q) * rr, 1 + Math.sin(q) * rr, z);
      const n = rotVec(Math.cos((q0 + q1) / 2), Math.sin((q0 + q1) / 2), SB_R);
      if (n[0] + n[1] > 0) sbFill(R_C, [P(q0, o0, 0), P(q1, o0, 0), P(q1, o0, 2.6), P(q0, o0, 2.6)], mixHex(RIM.l, RIM.r, Math.max(0, Math.min(1, 0.5 + 0.5 * (n[0] - n[1])))));
      sbFill(R_C, [P(q0, i0, 2.6), P(q1, i0, 2.6), P(q1, o0, 2.6), P(q0, o0, 2.6)], RIM.t);
    } });
  }
  // getti: l'anello che danza e quello alto in mezzo (solo quando il parco è aperto); sempre la statua dei delfini
  const jets = { box: [0.3, 0.3, 1.7, 1.7], h: 3, z: 0, draw() {
    const c2 = R_C, n = 12;
    const ped = agP(1, 1, 0);
    // piedistallo e tre delfini stilizzati
    c2.fillStyle = '#cfc6b4'; c2.beginPath(); c2.ellipse(ped[0], ped[1], 3.4, 1.7, 0, 0, Math.PI * 2); c2.fill();
    c2.fillStyle = '#b8ad96'; c2.fillRect(ped[0] - 2.2, ped[1] - 5, 4.4, 5);
    c2.fillStyle = '#e4dccb'; c2.beginPath(); c2.ellipse(ped[0], ped[1] - 5, 2.2, 1.1, 0, 0, Math.PI * 2); c2.fill();
    for (let k = 0; k < 3; k++) { const s = k === 1 ? 0 : k === 0 ? -1 : 1; c2.fillStyle = '#4a7fb0'; c2.beginPath(); c2.ellipse(ped[0] + s * 1.6, ped[1] - 7.5 - (k === 1 ? 1 : 0), 1, 2.4, s * 0.5, 0, Math.PI * 2); c2.fill(); }
    if (!DETAIL || !run) return;
    animSeen = true;
    const jet = (u, v, h, w) => {
      const a = agP(u, v, 1.2), t = [a[0], a[1] - h];
      c2.strokeStyle = 'rgba(220,240,255,0.85)'; c2.lineWidth = w; c2.beginPath(); c2.moveTo(a[0], a[1]); c2.lineTo(t[0], t[1]); c2.stroke();
      c2.fillStyle = 'rgba(235,248,255,0.75)'; c2.beginPath(); c2.arc(t[0], t[1], w * 1.1, 0, Math.PI * 2); c2.fill();
      for (let s = -1; s <= 1; s += 2) { c2.strokeStyle = 'rgba(220,240,255,0.45)'; c2.lineWidth = 0.35; c2.beginPath(); c2.moveTo(t[0], t[1]); c2.quadraticCurveTo(t[0] + s * 1.6, t[1] - 0.5, t[0] + s * 2.4, a[1] - h * 0.25); c2.stroke(); }
    };
    const order = [];
    for (let k = 0; k < n; k++) { const q = k / n * Math.PI * 2; order.push([rotUV(1 + Math.cos(q) * 0.52, 1 + Math.sin(q) * 0.52, SB_R), q, k]); }
    order.sort((x, y) => (x[0][0] + x[0][1]) - (y[0][0] + y[0][1]));
    const P0 = animT * 0.9;
    for (const [, q, k] of order) {
      const h = 4 + 9 * Math.max(0, Math.sin(P0 + k * Math.PI / 6 * (Math.floor(animT / 8) % 2 ? 2 : 1)));
      jet(1 + Math.cos(q) * 0.52, 1 + Math.sin(q) * 0.52, h, 0.9);
    }
    jet(1, 1, 16 + 5 * Math.sin(animT * 1.3), 1.4);
  } };
  drawParts2(c, ax, ay, base, r, [...rim, jets,
    bench(0.3, 1.9, true), bench(1.7, 1.9, true), bench(1.9, 0.3, false), bench(0.1, 0.3, false)]);
}

// palco degli spettacoli: sipario rosso, travi con le luci, ballerini; davanti le panche
function drawApStage(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 3, 2);
  groundRect(c, ax, ay, base, [0.2, 1.08, 2.8, 1.95], r, '#cbbd9f');
  const WOOD = hflat('#a8743e', '#85592c', '#c89258');
  const back = [0.32, 0.1, 2.68, 0.26];
  drawParts2(c, ax, ay, base, r, [
    { box: [0.32, 0.26, 2.68, 1.0], h: 5, col: WOOD, doors: [
      ...['+v'].map(f => ({ face: f, a: 0.32, b: 2.68, z0: 0, z1: 5, color: '#5a2a2a', paint(c2, P, q) { sbFill(c2, q, '#3a2a2a'); if (DETAIL) for (let k = 0; k < 12; k++) enLn(P(k / 12, 0), P(k / 12, 1), '#5a3a2a', 0.4); } }))],
      after(bx, top) { if (!DETAIL) return; for (let u = 0.4; u < 2.68; u += 0.12) enLn(agP(u, 0.27, 5), agP(u, 0.99, 5), 'rgba(80,50,20,0.35)', 0.35); } },
    { box: back, h: 28, col: hflat('#5a2a3a', '#45202d', '#6a3a4a'), doors: [
      { face: '+v', a: 0.4, b: 2.6, z0: 5, z1: 24, color: '#7a1a2a', paint(c2, P, q) {   // sipario: due tende aperte e il fondale con le stelle
        sbFill(c2, q, '#2a2040'); if (!DETAIL) return;
        for (let k = 0; k < 9; k++) { const p = P(0.2 + (k * 0.37) % 0.6, 0.25 + (k * 0.29) % 0.5); c2.fillStyle = '#ffe27a'; c2.beginPath(); c2.arc(p[0], p[1], 0.55, 0, Math.PI * 2); c2.fill(); }
        for (const [a, b] of [[0, 0.22], [0.78, 1]]) { sbFill(c2, [P(a, 0), P(b, 0), P(b, 1), P(a, 1)], '#b0202c'); for (let t = a + 0.03; t < b; t += 0.045) enLn(P(t, 0), P(t, 1), '#7a1520', 0.5); }
        sbFill(c2, [P(0, 0), P(1, 0), P(1, 0.12), P(0, 0.12)], '#b0202c');
      } },
      ...['-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? back[0] : back[1], b: f[1] === 'v' ? back[2] : back[3], z0: 24, z1: 26, color: '#f2c230' })),
      { face: '-v', a: 0.6, b: 0.8, z1: 9, color: '#2a1a22' },   // dietro: la porta degli artisti e i manifesti
      ...[[1.0, '#e86aa8'], [1.4, '#2f8fd0'], [1.8, '#f2c230'], [2.2, '#43a85a']].map(([a, col]) => ({ face: '-v', a, b: a + 0.28, z0: 8, z1: 18, color: col, paint(c2, P, q) { sbFill(c2, q, col); if (!DETAIL) return; sbFill(c2, [P(0.1, 0.1), P(0.9, 0.1), P(0.9, 0.55), P(0.1, 0.55)], '#ffffff'); const m = P(0.5, 0.75); c2.fillStyle = '#ffffff'; c2.beginPath(); c2.arc(m[0], m[1], 1.2, 0, Math.PI * 2); c2.fill(); } }))] },
    // torri delle casse e travi con i fari
    ...[[0.1, 0.4], [2.6, 2.9]].map(([u0, u1]) => ({ box: [u0, 0.3, u1, 0.62], h: 16, col: hflat('#2b2b30', '#1e1e22', '#3a3a40'), doors: ['+v', '+u', '-u'].flatMap(f => [0, 1].map(i => ({ face: f, a: (f[1] === 'v' ? u0 : 0.3) + 0.06, b: (f[1] === 'v' ? u1 : 0.62) - 0.06, z0: 2 + i * 7, z1: 7.5 + i * 7, color: '#1a1a1e', paint(c2, P, q) { sbFill(c2, q, '#18181c'); if (DETAIL) { const p = P(0.5, 0.5); c2.fillStyle = '#4a4a52'; c2.beginPath(); c2.arc(p[0], p[1], 1.6, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#18181c'; c2.beginPath(); c2.arc(p[0], p[1], 0.8, 0, Math.PI * 2); c2.fill(); } } }))) })),
    { box: [0.2, 0.84, 2.8, 0.92], z: 26, h: 2.4, draw() {   // trave a traliccio davanti con i fari colorati
      const c2 = R_C, a = agP(0.2, 0.88, 26), b = agP(2.8, 0.88, 26), a2 = agP(0.2, 0.88, 28.4), b2 = agP(2.8, 0.88, 28.4);
      enLn(a, b, '#9aa1a9', 0.7); enLn(a2, b2, '#9aa1a9', 0.7);
      for (let k = 0; k <= 16; k++) { const t = k / 16, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q = [a2[0] + (b2[0] - a2[0]) * (t + (k & 1 ? 0.03 : -0.03)), a2[1] + (b2[1] - a2[1]) * (t + (k & 1 ? 0.03 : -0.03))]; enLn(p, q, '#9aa1a9', 0.35); }
      for (const [u0] of [[0.2], [2.8]]) enLn(agP(u0, 0.88, 0), agP(u0, 0.88, 28.4), '#8a9098', 0.8);
      if (run) animSeen = true;
      for (let k = 0; k < 6; k++) {
        const p = agP(0.5 + k * 0.4, 0.88, 25.4), col = AP_FUN[k], on = !run || Math.sin(animT * 3 + k * 1.7) > -0.3;
        c2.fillStyle = '#2b2b30'; c2.fillRect(p[0] - 1, p[1] - 1, 2, 2.2);
        c2.fillStyle = on ? col : shadeC(col, -0.5); c2.beginPath(); c2.arc(p[0], p[1] + 1.1, 0.8, 0, Math.PI * 2); c2.fill();
        if (run && on && DETAIL) { const g = agP(0.5 + k * 0.4 + Math.sin(animT + k) * 0.15, 0.62, 5); c2.fillStyle = 'rgba(255,255,220,0.10)'; c2.beginPath(); c2.moveTo(p[0] - 0.6, p[1] + 1.4); c2.lineTo(p[0] + 0.6, p[1] + 1.4); c2.lineTo(g[0] + 4, g[1]); c2.lineTo(g[0] - 4, g[1]); c2.closePath(); c2.fill(); }
      }
    } },
    // ballerini e la mascotte (solo quando c'è lo spettacolo)
    { box: [0.7, 0.5, 2.3, 0.7], z: 5, h: 10, draw() {
      if (!run) return;
      animSeen = true;
      const c2 = R_C;
      for (let k = 0; k < 4; k++) {
        const u = 0.85 + k * 0.42 + Math.sin(animT * 1.2 + k) * 0.06, p = agP(u, 0.6, 5), hop = Math.abs(Math.sin(animT * 4 + k * 0.8)) * 1.6;
        if (k === 1) {   // mascotte: un orso giallo
          c2.fillStyle = '#e8b030'; c2.beginPath(); c2.ellipse(p[0], p[1] - 3.5 - hop, 2.2, 3, 0, 0, Math.PI * 2); c2.fill();
          c2.beginPath(); c2.arc(p[0], p[1] - 7.6 - hop, 2, 0, Math.PI * 2); c2.fill();
          c2.beginPath(); c2.arc(p[0] - 1.6, p[1] - 9.2 - hop, 0.8, 0, Math.PI * 2); c2.arc(p[0] + 1.6, p[1] - 9.2 - hop, 0.8, 0, Math.PI * 2); c2.fill();
          c2.fillStyle = '#2b2b30'; c2.fillRect(p[0] - 0.8, p[1] - 8 - hop, 0.4, 0.4); c2.fillRect(p[0] + 0.4, p[1] - 8 - hop, 0.4, 0.4);
          continue;
        }
        const col = [AP_COL.pink, AP_COL.teal, AP_COL.purple, AP_COL.yellow][k], arm = Math.sin(animT * 4 + k) * 2;
        enLn([p[0] - 0.4, p[1] - hop], [p[0] - 0.3, p[1] - 3 - hop], '#2b2b30', 0.6); enLn([p[0] + 0.4, p[1] - hop], [p[0] + 0.6 + arm * 0.2, p[1] - 3 - hop], '#2b2b30', 0.6);
        c2.fillStyle = col; c2.beginPath(); c2.moveTo(p[0] - 1.4, p[1] - 2.6 - hop); c2.lineTo(p[0] + 1.4, p[1] - 2.6 - hop); c2.lineTo(p[0] + 0.8, p[1] - 5.8 - hop); c2.lineTo(p[0] - 0.8, p[1] - 5.8 - hop); c2.closePath(); c2.fill();
        enLn([p[0] - 0.8, p[1] - 5.4 - hop], [p[0] - 2, p[1] - 7.5 - hop + arm * 0.3], apSkin(k), 0.45); enLn([p[0] + 0.8, p[1] - 5.4 - hop], [p[0] + 2, p[1] - 7.5 - hop - arm * 0.3], apSkin(k), 0.45);
        c2.fillStyle = apSkin(k); c2.beginPath(); c2.arc(p[0], p[1] - 6.8 - hop, 0.85, 0, Math.PI * 2); c2.fill();
      }
    } },
    // panche del pubblico (con la gente quando c'è lo spettacolo)
    ...[1.3, 1.55, 1.8].flatMap((v, i) => [0.6, 1.5, 2.4].map(u => ({ box: [u - 0.32, v - 0.04, u + 0.32, v + 0.04], h: 2.6, draw() {
      const c2 = R_C;
      sbFill(c2, [agP(u - 0.32, v - 0.04, 2.4), agP(u + 0.32, v - 0.04, 2.4), agP(u + 0.32, v + 0.04, 2.4), agP(u - 0.32, v + 0.04, 2.4)], '#a8743e');
      for (const du of [-0.28, 0.28]) enLn(agP(u + du, v, 0), agP(u + du, v, 2.4), '#5a3a20', 0.6);
      if (!run || !DETAIL) return;
      for (let k = 0; k < 4; k++) if (hash(k, i * 3 + Math.round(u * 3), 7) < 0.75) { const p = agP(u - 0.24 + k * 0.16, v, 2.6); apRider(c2, p, 0.9, apShirt(k + i + Math.round(u * 5)), apSkin(k + i), false); }
    } }))),
  ]);
}
