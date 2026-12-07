// ---------- Rifiuti e riciclaggio (richiesta dell'utente del 04/12) ----------
// Disegni: discarica 4x4 (cumulo che cresce, poi collina verde quando è chiusa), inceneritore 2x2,
// centro di riciclaggio 3x3. Il camion della spazzatura è in drawVehicle (kind 'garbage').

const WS_TRASH = ['#f2f2f2', '#3a6fd0', '#2b2b2b', '#d94141', '#e8c23a', '#6fbf5a', '#c98b4a', '#9aa1aa'];

// strato di un cumulo: ellisse irregolare alla quota z (pixel), con lo spessore scuro sotto
function wsLayer(c, ax, ay, base, r, cu, cv, ru, rv, z, top, side, seed, specks) {
  const pts = [];
  for (let k = 0; k < 22; k++) {
    const t = k / 22 * Math.PI * 2, w = 1 + 0.09 * Math.sin(t * 3 + seed) + 0.06 * Math.sin(t * 5 + seed * 2);
    pts.push([cu + Math.cos(t) * ru * w, cv + Math.sin(t) * rv * w]);
  }
  const P = (u, v, zz) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base + zz / STEP); };
  poly(c, pts.map(([u, v]) => P(u, v, Math.max(0, z - 3))), side);
  poly(c, pts.map(([u, v]) => P(u, v, z)), top);
  if (!DETAIL || !specks) return;
  for (let i = 0; i < specks.n; i++) {   // sacchetti e pezzi colorati (sempre uguali per quel cumulo)
    const a = hash(i, seed * 7 | 0, 11) * Math.PI * 2, d = Math.sqrt(hash(i, seed * 7 | 0, 12)) * 0.82;
    const p = P(cu + Math.cos(a) * ru * d, cv + Math.sin(a) * rv * d, z);
    c.fillStyle = specks.cols[(hash(i, seed * 3 | 0, 13) * specks.cols.length) | 0];
    const s = 0.7 + hash(i, 5, 14) * 0.8;
    c.fillRect(p[0] - s / 2, p[1] - s / 2, s, s * 0.8);
  }
}

// gabbiani che girano sopra la discarica
function wsGulls(c, x, y, n, seed) {
  if (!DETAIL) return;
  animSeen = true;
  c.strokeStyle = '#ffffff'; c.lineWidth = 0.7;
  for (let i = 0; i < n; i++) {
    const t = animT * (0.35 + 0.1 * i) + i * 2.1 + seed, R = 7 + i * 3;
    const gx = x + Math.cos(t) * R, gy = y - 8 - i * 3 + Math.sin(t) * R * 0.4, fl = Math.sin(animT * 9 + i) * 0.8;
    c.beginPath(); c.moveTo(gx - 1.8, gy - fl); c.lineTo(gx, gy + 0.4); c.lineTo(gx + 1.8, gy - fl); c.stroke();
  }
}

// ruspa gialla (box nel riquadro senza rotazione)
function wsDozer(c, ax, ay, base, r, u, v, z) {
  const B = (u0, v0, u1, v1, zz, h, col) => { const b = rotBox([u0, v0, u1, v1], r); box(c, ax, ay, base + zz / STEP, b[0], b[1], b[2], b[3], h, Object.assign({ plain: true }, col)); };
  const yel = { l: '#f2c230', r: '#cf9f1c', t: '#ffd95a' };
  B(u - 0.14, v - 0.1, u + 0.14, v + 0.1, z, 1.6, { l: '#2b2b30', r: '#1e1e22', t: '#3a3a40' });   // cingoli
  B(u - 0.1, v - 0.07, u + 0.08, v + 0.07, z + 1.6, 2.6, yel);
  B(u - 0.1, v - 0.06, u + 0.0, v + 0.06, z + 4.2, 2.4, { l: '#8fc8e2', r: '#6fa6c2', t: yel.t });  // cabina
  B(u + 0.15, v - 0.13, u + 0.19, v + 0.13, z, 2.8, { l: '#b8bec6', r: '#8f959d', t: '#d6dbe0' });  // lama
}

// ---- Discarica 4x4 ----
// fill = 0..1 quanto è piena; closed = chiusa e coperta (collina verde con i tubi del biogas)
function drawLandfill(c, ax, ay, base, r, fill, closed) { withRotSize(4, () => drawLandfill4(c, ax, ay, base, r, fill, closed)); }
function drawLandfill4(c, ax, ay, base, r, fill = 0.5, closed = false) {
  const P = (u, v, z) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base + z / STEP); };
  // terreno: terra battuta, strada d'accesso e pesa all'entrata (lato +v)
  groundPoly(c, ax, ay, base, r, [[0.08, 0.08], [3.92, 0.08], [3.92, 3.92], [0.08, 3.92]], closed ? '#6f9a4a' : '#8f7a55');
  if (!closed) {
    groundPoly(c, ax, ay, base, r, ellipsePts(2.0, 1.55, 1.75, 1.3, 26, 0.05), '#5a5048', '#4a4038');   // fossa con il telo
    groundPoly(c, ax, ay, base, r, ellipsePts(3.35, 3.0, 0.42, 0.3, 16, 0.1), '#56633a', '#44502c');     // vasca del percolato
  }
  groundPath(c, ax, ay, base, r, [[1.6, 3.95], [1.6, 3.2], [2.0, 2.75]], 0.42, closed ? '#a89a7a' : '#7a6a4c');
  groundRect(c, ax, ay, base, [1.32, 3.25, 1.88, 3.7], r, '#8d8f94');                       // pesa
  groundLine(c, ax, ay, base, r, [[1.32, 3.25], [1.88, 3.25], [1.88, 3.7], [1.32, 3.7]], '#f2d23c', 0.6, true);
  const fence = (u0, v0, u1, v1) => ({ box: [Math.min(u0, u1) - 0.02, Math.min(v0, v1) - 0.02, Math.max(u0, u1) + 0.02, Math.max(v0, v1) + 0.02], h: 5, draw() {
    const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.35));
    for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n, v = v0 + (v1 - v0) * k / n; aline(c, P(u, v, 0), P(u, v, 5), '#5a5e66', 0.9, 0.7); }
    aline(c, P(u0, v0, 4.6), P(u1, v1, 4.6), '#7a8088', 0.8, 0.5);
    if (DETAIL) for (const z of [1.5, 3]) aline(c, P(u0, v0, z), P(u1, v1, z), '#9aa1aa', 0.35, 0.4);
  } });
  const parts = [
    fence(0.12, 0.12, 3.88, 0.12), fence(0.12, 0.12, 0.12, 3.88), fence(3.88, 0.12, 3.88, 3.88),
    fence(0.12, 3.88, 1.3, 3.88), fence(1.9, 3.88, 3.88, 3.88),
  ];
  // cumulo: strati sempre più piccoli; quanti dipende da quanto è piena
  const H = closed ? 26 : 4 + fill * 24, L = Math.max(1, Math.round(1 + (closed ? 1 : fill) * 5));
  parts.push({ box: [0.35, 0.3, 3.65, 2.8], h: H, draw() {
    let z = 0;
    for (let i = 0; i < L; i++) {
      const k = 1 - i / (L + 0.6);
      z = (i + 1) / L * H;
      if (closed) wsLayer(c, ax, ay, base, r, 2.0, 1.55, 1.6 * k, 1.2 * k, z, i % 2 ? '#7fb455' : '#77ab4e', '#5d8a3c', 3 + i, { n: 14 + i * 3, cols: ['#9fd06a', '#5f9440', '#e8e070'] });
      else wsLayer(c, ax, ay, base, r, 2.0 + 0.05 * i, 1.55 - 0.04 * i, 1.6 * k, 1.2 * k, z, i % 2 ? '#8a8078' : '#958a7e', '#6d635a', 3 + i, { n: 30 + i * 8, cols: WS_TRASH });
    }
    if (closed) {   // tubi del biogas e due alberelli sulla collina
      for (const [u, v] of [[1.5, 1.2], [2.5, 1.4], [2.0, 2.0]]) {
        const zz = z * 0.9, a = P(u, v, zz), b = P(u, v, zz + 6);
        aline(c, a, b, '#c9ced6', 1, 1.1); c.fillStyle = '#e0e4ea'; c.fillRect(b[0] - 1, b[1] - 0.8, 2, 1.2);
      }
    } else if (fill > 0.05) wsDozer(c, ax, ay, base, r, 2.2, 1.5, z);
    else wsDozer(c, ax, ay, base, r, 2.4, 1.9, 0);
    if (!closed && fill > 0.05) { const g = P(2.0, 1.55, z); wsGulls(c, g[0], g[1], 2 + Math.round(fill * 3), ax + ay); }
  } });
  // casetta dell'ufficio con la sbarra
  parts.push({ box: [0.4, 3.15, 1.05, 3.7], h: 10, col: { l: '#e9e1cf', r: '#c9bfa9', t: '#7d8590', plain: true }, doors: [
    { face: '+v', a: 0.55, b: 0.72, z1: 7, color: '#5a3d2b' }, { face: '+v', a: 0.78, b: 0.98, z0: 3.5, z1: 7.5, color: '#9fd3e8' },
    { face: '+u', a: 3.25, b: 3.6, z0: 3.5, z1: 7.5, color: '#9fd3e8' }, { face: '-u', a: 3.25, b: 3.6, z0: 3.5, z1: 7.5, color: '#9fd3e8' },
    { face: '-v', a: 0.55, b: 0.9, z0: 3.5, z1: 7.5, color: '#9fd3e8' },
    { face: '+v', a: 0.4, b: 1.05, z0: 8.5, z1: 10, color: '#3f8f4a' }, { face: '+u', a: 3.15, b: 3.7, z0: 8.5, z1: 10, color: '#3f8f4a' },
  ] });
  parts.push({ box: [1.2, 3.78, 1.9, 3.84], h: 4, draw() {   // sbarra bianca e rossa
    const a = P(1.24, 3.81, 0), b = P(1.24, 3.81, 4); aline(c, a, b, '#5a5e66', 1, 1);
    for (let k = 0; k < 6; k++) aline(c, P(1.24 + k * 0.11, 3.81, 3.6), P(1.24 + (k + 1) * 0.11, 3.81, 3.6), k & 1 ? '#f2f2f2' : '#d94141', 1, 1.1);
  } });
  if (!closed) {   // cassoni pieni vicino all'entrata
    parts.push({ box: [2.35, 3.2, 2.85, 3.6], h: 5, col: { l: '#3f8f4a', r: '#2f6e39', t: '#5a4a3a', plain: true } });
    parts.push({ box: [2.95, 3.2, 3.45, 3.6], h: 5, col: { l: '#3a6fd0', r: '#2c56a6', t: '#5a4a3a', plain: true } });
  } else {
    parts.push(partTree(c, ax, ay, base, 3.4, 3.2, 5), partTree(c, ax, ay, base, 2.7, 3.45, 9));
  }
  parts.push(partTree(c, ax, ay, base, 3.55, 0.45, 2), partTree(c, ax, ay, base, 0.45, 0.5, 7));
  drawParts2(c, ax, ay, base, r, parts);
}

// ---- Inceneritore 2x2: brucia i rifiuti e fa corrente ----
function drawIncinerator(c, ax, ay, base, r) {
  const P = (u, v, z) => iso(ax, ay, u, v, z);
  const wall = { l: '#e7e9ec', r: '#c3c7cd', t: '#8e949c' };
  const steel = { l: '#b8bec6', r: '#8f959d', t: '#d6dbe0', plain: true };
  groundRect(c, ax, ay, base, [0.06, 0.06, 1.94, 1.94], r, '#9a9a96');
  groundLine(c, ax, ay, base, r, [[0.2, 1.9], [1.1, 1.9]], '#f2d23c', 0.6);
  const fwd = rotVec(0, 1, r);
  const win = (f, list, z0, z1) => list.map(a => ({ face: f, a, b: a + 0.12, z0, z1, color: '#9fd3e8' }));
  drawParts2(c, ax, ay, base, r, [
    // forno e caldaia: il blocco alto con la fascia blu
    { box: [0.14, 0.14, 1.3, 1.2], h: 28, col: wall, doors: [
      ...win('+v', [0.3, 0.55, 0.8, 1.05], 16, 21), ...win('-v', [0.3, 0.55, 0.8, 1.05], 16, 21),
      ...win('+u', [0.3, 0.55, 0.8], 16, 21), ...win('-u', [0.3, 0.55, 0.8], 16, 21),
      { face: '+v', a: 0.14, b: 1.3, z0: 23, z1: 25.5, color: '#2f6fb3' }, { face: '+u', a: 0.14, b: 1.2, z0: 23, z1: 25.5, color: '#2f6fb3' },
      { face: '-v', a: 0.14, b: 1.3, z0: 23, z1: 25.5, color: '#2f6fb3' }, { face: '-u', a: 0.14, b: 1.2, z0: 23, z1: 25.5, color: '#2f6fb3' },
    ], after(bx, top) {   // fulmine giallo sulla facciata: fa corrente
      if (!DETAIL) return;
      const n = rotVec(0, 1, r); if (!((n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0))) return;
      const F = (u, z) => { const p = rotUV(u, 1.2, r); return P(p[0], p[1], base + z / STEP); };
      poly(c, [F(1.06, 13), F(0.98, 9.5), F(1.03, 9.5), F(0.97, 6), F(1.1, 10.5), F(1.05, 10.5), F(1.12, 13)], '#f2c230');
    } },
    // bunker dove i camion scaricano
    { box: [0.14, 1.24, 1.12, 1.82], h: 14, col: { l: '#d4d7db', r: '#b0b4ba', t: '#7d838b' }, doors: [
      { face: '+v', a: 0.28, b: 0.62, z1: 10, color: '#2e3036' }, { face: '+v', a: 0.72, b: 1.0, z0: 6, z1: 10, color: '#9fd3e8' },
      { face: '+u', a: 1.35, b: 1.7, z0: 6, z1: 10, color: '#9fd3e8' }, { face: '-u', a: 1.35, b: 1.7, z0: 6, z1: 10, color: '#9fd3e8' },
    ] },
    // ciminiera bianca e rossa che fuma
    { box: [1.46, 0.22, 1.78, 0.54], h: 64, cyl: true, col: { l: '#efefec', r: '#cdcdca', t: '#3a3a40', hollow: '#1a1a1e', band: [0.74, 0.84, 0.94], bandColor: '#d94141' },
      after(b, top) { const p = P((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, top); smokePuff(c, p[0], p[1], 0.2); smokePuff(c, p[0] + 1, p[1] - 3, 0.6); } },
    // filtri dei fumi e il tubo verso la ciminiera
    { box: [1.4, 0.7, 1.66, 0.96], h: 22, cyl: true, col: steel },
    { box: [1.68, 0.72, 1.9, 0.94], h: 18, cyl: true, col: steel },
    { box: [1.3, 0.56, 1.62, 0.66], h: 3, z: 19, col: steel },
    // trasformatore che manda la corrente in rete
    { box: [1.4, 1.3, 1.86, 1.66], h: 7, col: { l: '#6b8f6b', r: '#557555', t: '#88aa88', plain: true }, doors: [
      { face: '+v', a: 1.5, b: 1.76, z0: 2, z1: 5, color: '#f2c230' }] },
    { box: [1.48, 1.74, 1.56, 1.82], h: 10, col: steel }, { box: [1.74, 1.74, 1.82, 1.82], h: 10, col: steel },
  ]);
}

// ---- Centro di riciclaggio 3x3: divide carta, plastica, vetro e metallo ----
function drawRecycling(c, ax, ay, base, r) { withRotSize(3, () => drawRecycling3(c, ax, ay, base, r)); }
function drawRecycling3(c, ax, ay, base, r) {
  const P = (u, v, z) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base + z / STEP); };
  const hall = { l: '#5f9e6e', r: '#4a7f57', t: '#9aa1aa' };
  const steel = { l: '#b8bec6', r: '#8f959d', t: '#d6dbe0', plain: true };
  groundPoly(c, ax, ay, base, r, [[0.06, 0.06], [2.94, 0.06], [2.94, 2.94], [0.06, 2.94]], '#8d8f94');
  groundLine(c, ax, ay, base, r, [[0.15, 2.88], [2.85, 2.88]], '#f2d23c', 0.7);
  for (const u of [0.25, 0.6]) groundLine(c, ax, ay, base, r, [[u, 2.4], [u, 2.85]], '#e8e8e8', 0.5);
  const win = (f, list, z0, z1, w = 0.14) => list.map(a => ({ face: f, a, b: a + w, z0, z1, color: '#9fd3e8' }));
  const bale = (u, v, col, z = 0) => ({ box: [u, v, u + 0.24, v + 0.24], h: 4.5, z, col: Object.assign({ plain: true }, col), after(bx, top) {
    if (!DETAIL) return;   // fili che legano la balla
    const q = (uu, vv) => iso(ax, ay, uu, vv, top);
    aline(c, q(bx[0], (bx[1] + bx[3]) / 2), q(bx[2], (bx[1] + bx[3]) / 2), '#000', 0.3, 0.4);
    aline(c, q((bx[0] + bx[2]) / 2, bx[1]), q((bx[0] + bx[2]) / 2, bx[3]), '#000', 0.3, 0.4);
  } });
  const PAPER = { l: '#e6ebf2', r: '#c3cad6', t: '#f4f6fa' }, PLAST = { l: '#f0c93a', r: '#cfa51f', t: '#f7dc6a' };
  const CARD = { l: '#b8915e', r: '#957347', t: '#c9a574' }, CANS = { l: '#a7adb5', r: '#868c94', t: '#c3c8ce' };
  const skip = (u, col) => ({ box: [u, 1.25, u + 0.36, 1.75], h: 6, col: Object.assign({ plain: true }, col), after(bx, top) {
    if (!DETAIL) return;   // dentro il cassone: il materiale
    const q = [[bx[0] + 0.04, bx[1] + 0.04], [bx[2] - 0.04, bx[1] + 0.04], [bx[2] - 0.04, bx[3] - 0.04], [bx[0] + 0.04, bx[3] - 0.04]].map(([uu, vv]) => iso(ax, ay, uu, vv, top - 0.15));
    poly(c, q, col.fill);
  } });
  drawParts2(c, ax, ay, base, r, [
    // capannone verde con il tetto basso, i portoni e il simbolo del riciclo
    { box: [0.14, 0.14, 1.86, 1.1], h: 20, col: hall, roof: { rh: 6, back: '#737a83', roof: '#8e959e', gable: '#5f9e6e' }, doors: [
      { face: '+v', a: 0.3, b: 0.75, z1: 13, color: '#2e3036' }, { face: '+v', a: 1.2, b: 1.65, z1: 13, color: '#2e3036' },
      ...win('+v', [0.82, 1.02], 9, 13, 0.12), ...win('-v', [0.3, 0.6, 0.9, 1.2, 1.5], 9, 14), ...win('+u', [0.3, 0.6, 0.85], 9, 14), ...win('-u', [0.3, 0.6, 0.85], 9, 14),
    ], after(bx, top) {
      if (!DETAIL) return;
      const n = rotVec(0, 1, r); if (!((n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0))) return;
      const ctr = P(0.97, 1.1, 16.5);   // simbolo: cerchio bianco con le tre frecce verdi
      c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(ctr[0], ctr[1], 2.6, 2.6, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#2f8a3f'; c.lineWidth = 0.7;
      for (let k = 0; k < 3; k++) {
        const a0 = k * 2.094 - 1.4, a1 = a0 + 1.5;
        c.beginPath(); c.arc(ctr[0], ctr[1], 1.6, a0, a1); c.stroke();
        const ex = ctr[0] + Math.cos(a1) * 1.6, ey = ctr[1] + Math.sin(a1) * 1.6;
        c.fillStyle = '#2f8a3f'; c.beginPath(); c.arc(ex, ey, 0.55, 0, Math.PI * 2); c.fill();
      }
    } },
    // cabina della cernita in alto, con il nastro che sale dal capannone
    { group: [
      { box: [2.2, 0.24, 2.26, 0.3], h: 12, col: steel }, { box: [2.74, 0.24, 2.8, 0.3], h: 12, col: steel },
      { box: [2.2, 0.82, 2.26, 0.88], h: 12, col: steel }, { box: [2.74, 0.82, 2.8, 0.88], h: 12, col: steel },
      { box: [2.16, 0.2, 2.84, 0.92], h: 10, z: 12, col: { l: '#dfe3e8', r: '#bcc2ca', t: '#7d838b', plain: true }, doors: [
        ...win('+v', [2.26, 2.48, 2.66], 15, 19, 0.12), ...win('+u', [0.3, 0.55], 15, 19, 0.12), ...win('-u', [0.3, 0.55], 15, 19, 0.12), ...win('-v', [2.3, 2.6], 15, 19, 0.12),
        { face: '+v', a: 2.16, b: 2.84, z0: 20, z1: 21.5, color: '#3f8f4a' }, { face: '+u', a: 0.2, b: 0.92, z0: 20, z1: 21.5, color: '#3f8f4a' }] },
    ] },
    { box: [1.86, 0.48, 2.16, 0.62], h: 2, z: 14, col: { l: '#3a3a40', r: '#2b2b30', t: '#55555c', plain: true } },   // nastro
    { box: [1.98, 0.52, 2.02, 0.58], h: 14, col: steel },
    // cassoni per materiale: carta (blu), plastica (giallo), vetro (verde), metallo (grigio)
    skip(1.98, { l: '#3a6fd0', r: '#2c56a6', t: '#3a6fd0', fill: '#e6ebf2' }),
    skip(2.42, { l: '#e0b42a', r: '#bf961c', t: '#e0b42a', fill: '#f2d870' }),
    { box: [1.98, 1.85, 2.34, 2.35], h: 6, col: { l: '#3f8f4a', r: '#2f6e39', t: '#3f8f4a', plain: true }, after(bx, top) {
      if (!DETAIL) return;   // vetro: cocci verdi e bianchi
      for (let i = 0; i < 14; i++) { const p = iso(ax, ay, bx[0] + 0.06 + hash(i, 1, 3) * (bx[2] - bx[0] - 0.12), bx[1] + 0.06 + hash(i, 2, 3) * (bx[3] - bx[1] - 0.12), top); c.fillStyle = i % 3 ? '#8fd18a' : '#e8f4ee'; c.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.8); }
    } },
    { box: [2.42, 1.85, 2.78, 2.35], h: 6, col: { l: '#7a8088', r: '#5f646b', t: '#7a8088', plain: true }, after(bx, top) {
      if (!DETAIL) return;   // lattine
      for (let i = 0; i < 12; i++) { const p = iso(ax, ay, bx[0] + 0.06 + hash(i, 4, 3) * (bx[2] - bx[0] - 0.12), bx[1] + 0.06 + hash(i, 5, 3) * (bx[3] - bx[1] - 0.12), top); c.fillStyle = i % 2 ? '#d9dde2' : '#d94141'; c.fillRect(p[0] - 0.5, p[1] - 0.4, 1, 0.8); }
    } },
    // balle pronte: carta, cartone, plastica e lattine, su due file
    bale(0.2, 1.3, PAPER), bale(0.48, 1.3, PAPER), bale(0.2, 1.3, PAPER, 4.5),
    bale(0.8, 1.3, CARD), bale(1.08, 1.3, CARD), bale(0.8, 1.3, CARD, 4.5), bale(1.08, 1.3, CARD, 4.5),
    bale(0.2, 1.62, PLAST), bale(0.48, 1.62, PLAST), bale(0.48, 1.62, PLAST, 4.5),
    bale(0.8, 1.62, CANS), bale(1.08, 1.62, CANS),
    // muletto che sposta le balle
    { box: [1.42, 1.4, 1.66, 1.6], h: 6, draw() {
      const B = (u0, v0, u1, v1, z, h, col) => { const b = rotBox([u0, v0, u1, v1], r); box(c, ax, ay, base + z / STEP, b[0], b[1], b[2], b[3], h, Object.assign({ plain: true }, col)); };
      B(1.44, 1.42, 1.6, 1.58, 0, 3, { l: '#f08a24', r: '#c96e16', t: '#f5a95a' });
      B(1.46, 1.44, 1.54, 1.56, 3, 3, { l: '#8fc8e2', r: '#6fa6c2', t: '#3a3a40' });
      B(1.61, 1.44, 1.64, 1.56, 0, 6, steel);
    } },
    { box: [0.98, 2.05, 1.22, 2.55], h: 9, draw() {   // camion della spazzatura che scarica
      const p = rotUV(1.1, 2.3, r), mx = ax + p[0], my = ay + p[1], bk = rotVec(0, -1, r);
      drawVehicle(c, { kind: 'garbage', pos: { mx, my, h: base }, pts: [[mx, my], [mx + bk[0], my + bk[1]]], seg: 0 });
    } },
    partTree(c, ax, ay, base, 2.78, 1.02, 6),
  ]);
}

// ======================= Funzionamento =======================
// Ogni casa (per abitante) e ogni attività (per lavoratore, le fabbriche di più) fa rifiuti (`b.trash`).
// Discarica, inceneritore e centro di riciclaggio con personale mandano i camion: ogni camion fa un giro
// tra gli edifici entro il raggio che hanno più spazzatura (si ferma davanti, carica, riparte) e torna.
//  - discarica: si riempie (`b.fill` fino a `landfillCap`); piena = icona "piena". Si può CHIUDERE (collina
//    verde: niente puzza, le case vicine più felici) o demolire. Le case vicine sentono la puzza.
//  - inceneritore: non si riempie, brucia `burnRate` al secondo e fa corrente (POWER.incinerator).
//  - riciclaggio: non si riempie, divide il 60% in carta, plastica, vetro e metallo e li vende (`recPrice`
//    a unità); gli scarti (40%) vanno in discarica o all'inceneritore con un camion. Senza rifiuti da raccogliere
//    va a riprendere i rifiuti da una discarica vicina e piano piano la svuota.
// Spazzatura che resta: icona `trash` sopra l'edificio e case meno felici.
const WASTE = {
  minPop: 60,              // sotto: niente rifiuti (all'inizio non è un problema)
  perRes: 0.004,           // al secondo per abitante
  perWorker: 0.004, procMul: 2,
  warnBase: 8, warnPerRes: 1,   // icona da qui (casa da 6 = 14, circa 10 minuti senza camion)
  happyDirty: -6, happyFull: -12,
  truckCap: 40, stops: 8, stopTime: 1.2, every: 6, speed: 1.4, pickMin: 3,
  landfillCap: 9000, smell: 6, happySmell: -5, hillRadius: 6, happyHill: 4, closeCost: 1500,
  burnRate: 3, stock: 400, smoke: 4, happySmoke: -3,
  recRate: 2.5, recShare: 0.6, recPrice: 3, residueCap: 200, mineRange: 30,
};
const WASTE_KINDS = { landfill: { radius: 20, trucks: 2 }, incinerator: { radius: 22, trucks: 2 }, recycling: { radius: 18, trucks: 3 } };
const REC_MATS = [['paper', 'Carta', 0.35], ['plastic', 'Plastica', 0.3], ['glass', 'Vetro', 0.2], ['metal', 'Metallo', 0.15]];
const isWasteSite = b => !!WASTE_KINDS[b.kind];
Object.assign(HAPPY_LABELS, { trash: 'Spazzatura non raccolta', landfill: 'Puzza della discarica', incin: 'Fumo dell\'inceneritore', hill: 'Collina verde' });

function wasteState() {
  if (!game.waste || game.waste.map !== game.map) game.waste = { map: game.map, collected: 0, recycled: 0, burned: 0, earned: 0 };
  return game.waste;
}
function makesWaste(b) {
  const d = BUILDINGS[b.kind];
  if (!d || d.infra || d.green || isWasteSite(b) || d.water) return false;
  return isHome(b) ? (b.residents || 0) > 0 : (b.workers || 0) > 0;
}
function trashWarn(b) { return WASTE.warnBase + WASTE.warnPerRes * (isHome(b) ? (b.residents || 0) : (b.workers || 0) * 2); }
function trashStatus(b) { return (b.trash || 0) >= trashWarn(b) ? 'trash' : null; }
const landfillFull = b => (b.fill || 0) >= WASTE.landfillCap;
// quanto può ancora ricevere un impianto (null = chiuso / non lavora)
function wasteRoom(s) {
  if (!(s.workers > 0) || s.closed || s.fire) return 0;
  if (s.kind === 'landfill') return WASTE.landfillCap - (s.fill || 0);
  if (s.kind === 'recycling' && (s.residue || 0) >= WASTE.residueCap) return 0;
  return WASTE.stock - (s.waste || 0);
}
function wasteTrucksOut(s) { let n = 0; for (const v of vehicles) if (v.kind === 'garbage' && v.from === s.id) n++; return n; }
function deliverWaste(s, q) {
  if (!s || !q) return;
  if (s.kind === 'landfill') { s.fill = Math.min(WASTE.landfillCap, (s.fill || 0) + q); s.fillStep = Math.round(s.fill / WASTE.landfillCap * 8); }
  else s.waste = Math.min(WASTE.stock, (s.waste || 0) + q);
  wasteState().collected += q;
}

// giro del camion: dal deposito all'edificio con spazzatura più vicino, poi al più vicino a quello... e ritorno
function garbageRoute(s) {
  const R = WASTE_KINDS[s.kind].radius, now = game.waste._t;
  const start = accessTiles(s);
  if (!start.length) return null;
  let todo = [...game.buildings.values()].filter(b => (b.trash || 0) >= WASTE.pickMin && !(b._wClaim > now) && distToBuilding(b, s.ax, s.ay) <= R && accessTiles(b).length);
  if (!todo.length) return null;
  // prima quelli più pieni (in proporzione), poi in giro per vicinanza
  todo.sort((a, b) => b.trash / trashWarn(b) - a.trash / trashWarn(a));
  todo = todo.slice(0, WASTE.stops * 2);
  let tiles = [], cur = [start[0]], load = 0;
  const stops = [];
  const add = leg => { if (!leg) return false; tiles = tiles.length ? tiles.concat(leg.slice(1)) : leg; cur = [leg[leg.length - 1]]; return true; };
  while (todo.length && stops.length < WASTE.stops && load < WASTE.truckCap) {
    const [cx, cy] = cur[0];
    todo.sort((a, b) => Math.hypot(a.ax - cx, a.ay - cy) - Math.hypot(b.ax - cx, b.ay - cy));
    const b = todo.shift();
    if (add(findRoute(cur, accessTiles(b)))) { stops.push([cur[0][0], cur[0][1], b.id]); load += b.trash; b._wClaim = now + 90; }
    if (tiles.length > 500) break;
  }
  if (!stops.length || !add(findRoute(cur, start))) { for (const st of stops) { const b = game.buildings.get(st[2]); if (b) b._wClaim = 0; } return null; }
  tiles.stops = stops;
  return tiles;
}
function sendGarbageTruck(s) {
  const route = garbageRoute(s);
  if (!route) return false;
  const sid = s.id;
  spawnVehicle({ kind: 'garbage', from: sid, tiles: route, pts: routePoints(route, false), speed: WASTE.speed, stops: route.stops, nextStop: 0, load: 0,
    arrive() { deliverWaste(game.buildings.get(sid), this.load); this.load = 0; },
    cancel() { deliverWaste(game.buildings.get(sid), this.load); this.load = 0; } });
  return true;
}
// fermata davanti a un edificio: carica la spazzatura (chiamata da simUpdate come busHold)
function garbageHold(v) {
  const st = v.stops && v.stops[v.nextStop];
  if (!st) return false;
  const p = vehiclePos(v);
  if (Math.floor(p.mx) !== st[0] || Math.floor(p.my) !== st[1]) return false;
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  const along = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? p.mx - st[0] : p.my - st[1], dirPos = (b[0] - a[0]) + (b[1] - a[1]) >= 0;
  if (dirPos ? along < 0.45 : along > 0.55) return false;
  v.nextStop++;
  const t = game.buildings.get(st[2]);
  if (!t) return false;
  t._wClaim = 0;
  const q = Math.min(t.trash || 0, Math.max(0, WASTE.truckCap - (v.load || 0)));
  if (q <= 0) return false;
  t.trash -= q; v.load = (v.load || 0) + q;
  v.hold = WASTE.stopTime;
  return true;
}
// un camion porta un carico da un impianto all'altro (scarti del riciclaggio, o rifiuti ripresi dalla discarica)
function wasteHaul(from, to, pick, done) {
  return svcTrip('garbage', from, to, WASTE.speed, WASTE.stopTime * 2, pick, done, {});
}
function nearestDump(s, ok) {
  let best = null, bd = Infinity;
  for (const o of game.buildings.values()) {
    if (o === s || !ok(o)) continue;
    const d = distToBuilding(o, s.ax, s.ay);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function wasteTick(dt) {
  const W = wasteState();
  W._t = (W._t || 0) + dt;
  const on = game.population >= WASTE.minPop;
  for (const b of game.buildings.values()) {
    if (on && makesWaste(b)) {
      const r = isHome(b) ? b.residents * WASTE.perRes : b.workers * WASTE.perWorker * (isProcessor(b) ? WASTE.procMul : 1);
      b.trash = Math.min(trashWarn(b) * 2.5, (b.trash || 0) + r * dt);
    }
    if (!isWasteSite(b)) continue;
    const staff = staffOf(b);
    if (b.kind === 'landfill') { b.full = !b.closed && landfillFull(b); b.fillStep = Math.round((b.fill || 0) / WASTE.landfillCap * 8); }
    if (b.kind === 'incinerator') {   // brucia e fa corrente (updatePower legge b.wasteBurn)
      const q = Math.min(b.waste || 0, WASTE.burnRate * staff * dt);
      b.waste = (b.waste || 0) - q; b.wasteBurn = q > 0 || (b.waste || 0) > 0.5; W.burned += q;
      b.empty = !(b.waste > 0.5) && staff > 0;
    }
    if (b.kind === 'recycling') {
      const q = Math.min(b.waste || 0, WASTE.recRate * staff * dt);
      if (q > 0) {
        b.waste -= q;
        const good = q * WASTE.recShare;
        b.made = b.made || {};
        for (const [k, , share] of REC_MATS) b.made[k] = (b.made[k] || 0) + good * share;
        b.residue = (b.residue || 0) + q - good;
        b.cash = (b.cash || 0) + good * WASTE.recPrice; W.recycled += good;
        if (b.cash >= 10) { const m = Math.floor(b.cash); b.cash -= m; game.money += m; W.earned += m; noteMoney('recycling', m); }
      }
      // scarti: un camion li porta in discarica o all'inceneritore
      if ((b.residue || 0) >= WASTE.truckCap && !b._haul && b.workers > 0) {
        const dump = nearestDump(b, o => (o.kind === 'landfill' || o.kind === 'incinerator') && wasteRoom(o) >= WASTE.truckCap);
        const q2 = WASTE.truckCap;
        if (dump && wasteHaul(b, dump, () => { b.residue = Math.max(0, (b.residue || 0) - q2); deliverWaste(dump, q2); }, () => { b._haul = false; })) b._haul = true;
      }
      // niente da raccogliere: va a riprendere i rifiuti da una discarica vicina (la svuota piano piano)
      if (!b._mine && b.workers > 0 && (b.waste || 0) < WASTE.truckCap && (b.residue || 0) < WASTE.residueCap / 2 && !wasteTrucksOut(b)) {
        const lf = nearestDump(b, o => o.kind === 'landfill' && !o.closed && (o.fill || 0) >= WASTE.truckCap && distToBuilding(o, b.ax, b.ay) <= WASTE.mineRange);
        if (lf && (W._t - (b._mineT || -99)) > 20) {
          b._mineT = W._t;
          if (svcTrip('garbage', b, lf, WASTE.speed, WASTE.stopTime * 2, () => {
            const take = Math.min(WASTE.truckCap, lf.fill || 0); lf.fill = (lf.fill || 0) - take; b._mineLoad = take;
          }, () => { b.waste = Math.min(WASTE.stock, (b.waste || 0) + (b._mineLoad || 0)); b._mineLoad = 0; b._mine = false; })) b._mine = true;
        }
      }
    }
    // giri di raccolta
    b._wT = (b._wT ?? 2) - dt;
    if (b._wT > 0) continue;
    b._wT = WASTE.every;
    if (!on || wasteRoom(b) < WASTE.truckCap / 2) continue;
    if (wasteTrucksOut(b) - (b._haul ? 1 : 0) - (b._mine ? 1 : 0) >= WASTE_KINDS[b.kind].trucks) continue;
    sendGarbageTruck(b);
  }
}

// chiudere la discarica: diventa una collina verde (costa WASTE.closeCost)
function closeLandfill(b) {
  if (b.kind !== 'landfill' || b.closed) return { msg: '' };
  if (game.money < WASTE.closeCost) return { msg: TR('Fondi insufficienti') };
  game.money -= WASTE.closeCost; b.closed = true; b.full = false; b.workers = 0;
  for (const v of vehicles) if (v.kind === 'garbage' && v.from === b.id) v.stops = v.stops ? v.stops.slice(0, v.nextStop) : v.stops;
  game.dirty = true; updateHud(); requestDraw();
  return { msg: TR('Discarica chiusa: ora è una collina verde.') };
}

// felicità
function wasteCtx(all) {
  return { dumps: all.filter(b => b.kind === 'landfill' && !b.closed && (b.fill || 0) > 0), hills: all.filter(b => b.kind === 'landfill' && b.closed),
    incin: all.filter(b => b.kind === 'incinerator' && b.wasteBurn) };
}
function wasteHappy(h, why, ctx) {
  const t = h.trash || 0, w = trashWarn(h);
  if (t >= w * 2) why.trash = WASTE.happyFull; else if (t >= w) why.trash = WASTE.happyDirty;
  if (ctx.dumps.some(b => distToBuilding(b, h.ax, h.ay) <= WASTE.smell)) why.landfill = WASTE.happySmell;
  else if (ctx.hills.some(b => distToBuilding(b, h.ax, h.ay) <= WASTE.hillRadius)) why.hill = WASTE.happyHill;
  if (ctx.incin.some(b => distToBuilding(b, h.ax, h.ay) <= WASTE.smoke)) why.incin = WASTE.happySmoke;
}

// stato dei tre impianti (sopra l'edificio)
function wasteSiteStatus(b) {
  if (b.kind === 'landfill') return b.closed ? null : landfillFull(b) ? 'full' : null;
  if (b.kind === 'recycling' && (b.residue || 0) >= WASTE.residueCap) return 'full';
  return null;
}

// pannello
function wasteSection(box, b) {
  const W = wasteState(), K = WASTE_KINDS[b.kind];
  const homes = () => [...game.buildings.values()].filter(o => makesWaste(o) && distToBuilding(b, o.ax, o.ay) <= K.radius).length;
  if (b.kind === 'landfill') {
    if (b.closed) { box.appendChild(liveText('div', 'pnote', () => TR('Chiusa e coperta: è una collina verde. Le case entro {r} tile sono più felici.', { r: WASTE.hillRadius }))); return; }
    box.appendChild(barWithLabels(() => b.fill || 0, WASTE.landfillCap, () => TR('Riempita: {p}%', { p: Math.round((b.fill || 0) / WASTE.landfillCap * 100) }), () => ''));
    box.appendChild(liveText('div', 'pnote', () => landfillFull(b) ? TR('Piena: chiudila, demoliscila o costruiscine un\'altra.') : TR('I camion raccolgono la spazzatura di {n} edifici entro {r} tile.', { n: homes(), r: K.radius })));
    const btn = document.createElement('button');
    btn.className = 'pupgrade';
    btn.textContent = TR('Chiudi e copri ({c})', { c: money(WASTE.closeCost) });
    btn.onclick = () => { const r = closeLandfill(b); if (r.msg) toast(r.msg); };
    box.appendChild(btn);
    box.appendChild(liveText('div', 'pnote', () => TR('Le case entro {r} tile sentono la puzza.', { r: WASTE.smell })));
  } else if (b.kind === 'incinerator') {
    box.appendChild(liveText('div', 'pnote', () => TR('I camion raccolgono la spazzatura di {n} edifici entro {r} tile.', { n: homes(), r: K.radius })));
    box.appendChild(barWithLabels(() => b.waste || 0, WASTE.stock, () => TR('Da bruciare: {n}', { n: Math.round(b.waste || 0) }), () => ''));
    box.appendChild(liveText('div', 'pnote', () => TR('Corrente prodotta: {n}', { n: b.power || 0 })));
  } else {
    box.appendChild(liveText('div', 'pnote', () => TR('I camion raccolgono la spazzatura di {n} edifici entro {r} tile.', { n: homes(), r: K.radius })));
    box.appendChild(barWithLabels(() => b.waste || 0, WASTE.stock, () => TR('Da dividere: {n}', { n: Math.round(b.waste || 0) }), () => ''));
    box.appendChild(liveText('div', 'pnote', () => REC_MATS.map(([k, name]) => TR(name) + ' ' + Math.round((b.made || {})[k] || 0)).join(' · ')));
    box.appendChild(liveText('div', 'pnote', () => TR('Materiali venduti: {m}', { m: money(Math.round(W.earned)) })));
    box.appendChild(liveText('div', 'pnote', () => (b.residue || 0) >= WASTE.residueCap ? TR('Troppi scarti: serve una discarica o un inceneritore.') : TR('Gli scarti vanno in discarica o all\'inceneritore.')));
  }
}
