// PROVA "3 stili" (10/12, richiesta dell'utente: casa, fattoria e supermercato in tre stili diversi, belli e attraenti).
// Non è nel gioco: si carica sopra la pagina solo per fare le foto (tools/dev/style3-proposal.js).
//   A = Mediterraneo (muri chiari, cotto, archi, persiane, bouganville, ulivi)
//   B = Moderno (bianco, legno, vetro, tetti piani con il verde e i pannelli)
//   C = Alpino (travi a vista, chalet di legno, tetti ripidi, gerani)
// Casa 1x1 (withRotSize(1)), fattoria e supermercato 2x2. Davanti = +v.

// ---------------- aiuti comuni ----------------
const S3_PX = 19.6;   // px verticali che valgono un tile in orizzontale (per gli archi tondi sul muro)
const s3h = (l, r, t) => ({ l, r, t: t || l, plain: true });
// disegno a mano su una faccia: P(fa, fz) = punto sulla faccia (fa 0..1 lungo la faccia, fz 0..1 in altezza)
const pnt = (face, a, b, z0, z1, fn) => ({ face, a, b, z0, z1, over: true, color: 'rgba(0,0,0,0)', paint: fn });
const s3len = (P, f0, f1) => Math.hypot(P(f1, 0)[0] - P(f0, 0)[0], P(f1, 0)[1] - P(f0, 0)[1]);
const s3hgt = P => Math.abs(P(0, 1)[1] - P(0, 0)[1]);
// travi a vista (graticcio): cornice, montanti, traverso in mezzo e saette nelle campate di testa
function s3Timber(col = '#5a3a24', w = 1) {
  return (c, P) => {
    const n = Math.max(2, Math.round(s3len(P, 0, 1) / 6.5)), L = (a, b) => enLn(P(...a), P(...b), col, w);
    L([0, 0], [1, 0]); L([0, 1], [1, 1]); L([0, 0.5], [1, 0.5]);
    for (let k = 0; k <= n; k++) L([k / n, 0], [k / n, 1]);
    L([0, 0.5], [1 / n, 1]); L([1, 0.5], [1 - 1 / n, 1]);          // saette in alto
    if (n > 3) { L([1 / n, 0], [2 / n, 0.5]); L([1 - 1 / n, 0], [1 - 2 / n, 0.5]); }   // e a croce di Sant'Andrea in basso
  };
}
// assi orizzontali (legno) o doghe verticali
function s3Planks(col, alpha = 0.35, vertical = false, step = 1.6) {
  return (c, P) => {
    if (vertical) { const n = Math.round(s3len(P, 0, 1) / step); for (let k = 1; k < n; k++) aline(c, P(k / n, 0), P(k / n, 1), col, alpha, 0.6); }
    else { const n = Math.round(s3hgt(P) / step); for (let k = 1; k < n; k++) aline(c, P(0, k / n), P(1, k / n), col, alpha, 0.6); }
  };
}
// apertura ad arco tondo (porta, finestra, arcata): fill = dentro, frame = cornice di pietra
function s3Arch(face, a, b, z0, zTop, fill, frame, inner) {
  const rpx = (b - a) / 2 * S3_PX, H = zTop - z0, fzs = Math.max(0.05, (H - rpx) / H);
  return pnt(face, a, b, z0, zTop, (c, P, q) => {
    const pts = [P(0, 0), P(0, fzs)];
    for (let k = 1; k < 12; k++) { const t = Math.PI - k / 12 * Math.PI; pts.push(P(0.5 + 0.5 * Math.cos(t), fzs + (1 - fzs) * Math.sin(t))); }
    pts.push(P(1, fzs), P(1, 0));
    sbFill(c, pts, fill);
    if (inner) inner(c, P, fzs);
    if (frame) { c.strokeStyle = frame; c.lineWidth = 0.9; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
      const k0 = P(0.5, 1); c.fillStyle = frame; c.fillRect(k0[0] - 0.7, k0[1] - 0.4, 1.4, 1.4); }   // chiave dell'arco
  });
}
// fiori rampicanti (bouganville / gerani) sparsi su una zona della faccia
function s3Flowers(cols, n = 40, seed = 1, leaves = '#3f7f36') {
  return (c, P) => {
    for (let i = 0; i < n; i++) {
      const fa = hash(seed, i, 3), fz = Math.pow(hash(i, seed, 7), 0.7), p = P(fa, fz);
      c.fillStyle = i % 3 ? cols[i % cols.length] : leaves; c.beginPath(); c.arc(p[0], p[1], i % 3 ? 0.75 : 0.9, 0, Math.PI * 2); c.fill();
    }
  };
}
// tetto a piramide (torri, lanternini): falde dietro prima, poi quelle davanti, più chiare a sinistra
function s3Pyramid(u0, v0, u1, v1, z0, rh, col, edge) {
  const c = R_C, A = agP(u0, v0, z0), B = agP(u1, v0, z0), C = agP(u1, v1, z0), D = agP(u0, v1, z0), T = agP((u0 + u1) / 2, (v0 + v1) / 2, z0 + rh);
  const f = { '-v': [A, B], '+u': [B, C], '+v': [C, D], '-u': [D, A] }, order = ['-v', '-u', '+u', '+v'].sort((x, y) => sbSeen(x) - sbSeen(y));
  for (const k of order) { const [p, q] = f[k]; sbFill(c, [p, q, T], shadeC(col, sbSeen(k) ? (k[1] === 'u' ? -0.12 : 0.06) : -0.2)); if (DETAIL && edge) aline(c, p, q, edge, 0.8, 0.6); }
  if (DETAIL) { aline(c, T, [T[0], T[1] - 2.5], '#3a3a40', 1, 0.6); }
}
// albero in vaso o piccolo: limone, ulivo, alberello potato, erbe alte (moderno)
function s3Plant(kind, u, v, z = 0) {
  const big = kind === 'olive', R = big ? 0.13 : 0.05;
  return { box: [u - R, v - R, u + R, v + R], h: big ? 15 : 9, z, draw() {
    const c = R_C, p = agP(u, v, z);
    if (kind === 'grass') {   // erbe ornamentali in una fioriera di cemento
      for (let i = 0; i < 14; i++) { const a = (i / 13 - 0.5) * 1.6, l = 4 + hash(i, u * 50, 3) * 3; aline(c, [p[0] + a * 1.2, p[1] - 0.5], [p[0] + a * 3.2, p[1] - l], i % 2 ? '#8ab04a' : '#c8b46a', 1, 0.6); }
      return;
    }
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0] + 1, p[1] + 0.4, big ? 6 : 2.4, big ? 2.4 : 1.1, 0, 0, Math.PI * 2); c.fill();
    if (!big) {   // vaso di cotto
      c.fillStyle = '#b5652f'; c.beginPath(); c.moveTo(p[0] - 1.6, p[1] - 3); c.lineTo(p[0] + 1.6, p[1] - 3); c.lineTo(p[0] + 1.2, p[1]); c.lineTo(p[0] - 1.2, p[1]); c.fill();
      c.fillStyle = '#d98a52'; c.fillRect(p[0] - 1.9, p[1] - 3.5, 3.8, 0.8);
    }
    const t0 = big ? 0 : 3.2, th = big ? 6 : 4;
    c.strokeStyle = big ? '#6e5a44' : '#6b4a2a'; c.lineWidth = big ? 1.6 : 0.8; c.beginPath(); c.moveTo(p[0], p[1] - t0);
    if (big) { c.bezierCurveTo(p[0] - 2, p[1] - 2, p[0] + 2, p[1] - 4, p[0] - 0.5, p[1] - th); } else c.lineTo(p[0], p[1] - t0 - th);
    c.stroke();
    const cy = p[1] - t0 - th - (big ? 3 : 2), rr = big ? 5.5 : 2.6;
    const cols = kind === 'olive' ? ['#7d9660', '#97ad78', '#b4c69a', '#66804c'] : kind === 'topiary' ? ['#3f7f36', '#4f9a40', '#62ad4c', '#2f6a2c'] : ['#3f8a3a', '#56a046', '#6dba52', '#2f6a2c'];
    for (let i = 0; i < (big ? 16 : 9); i++) {
      const a = hash(i, u * 31, 5) * Math.PI * 2, d = Math.sqrt(hash(u * 17, i, 9)) * rr * 0.75;
      c.fillStyle = cols[i % 4]; c.beginPath(); c.arc(p[0] + Math.cos(a) * d * 1.25, cy + Math.sin(a) * d * 0.8, big ? 2.2 : 1.3, 0, Math.PI * 2); c.fill();
    }
    if (kind === 'lemon') for (let i = 0; i < 5; i++) { c.fillStyle = '#f6d23a'; c.fillRect(p[0] - 2 + hash(i, 3, u * 9) * 4, cy - 1.5 + hash(i, 7, v * 9) * 3, 0.9, 0.9); }
  } };
}
// staccionata a punta (bianca) da a a b lungo u o v, sottile
function s3Picket(u0, v0, u1, v1, col = '#f6f3ea') {
  return { box: [Math.min(u0, u1) - 0.01, Math.min(v0, v1) - 0.01, Math.max(u0, u1) + 0.01, Math.max(v0, v1) + 0.01], h: 4, draw() {
    const c = R_C, n = Math.max(2, Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.045));
    for (const z of [1.2, 2.8]) enLn(agP(u0, v0, z), agP(u1, v1, z), shadeC(col, -0.12), 0.6);
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, v = v0 + (v1 - v0) * i / n, a = agP(u, v, 0), b = agP(u, v, 3.8);
      enLn(a, b, col, 0.9); c.fillStyle = col; c.beginPath(); c.moveTo(b[0] - 0.45, b[1]); c.lineTo(b[0], b[1] - 0.8); c.lineTo(b[0] + 0.45, b[1]); c.fill(); }
  } };
}
// pergola di legno con la vite sopra (u0..u1, v0..v1)
function s3Pergola(u0, v0, u1, v1, h = 10, vine = true) {
  const W = s3h('#c9a06a', '#a8804e', '#d8b07a'), posts = [[u0, v0], [u1 - 0.02, v0], [u0, v1 - 0.02], [u1 - 0.02, v1 - 0.02]];
  return { group: [
    ...posts.map(([u, v]) => ({ box: [u, v, u + 0.02, v + 0.02], h, col: W })),
    { box: [u0, v0, u1, v1], h: 0.1, z: h, col: s3h('rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)'), draw() {
      const c = R_C;
      for (const v of [v0 + 0.015, v1 - 0.015]) enLn(agP(u0, v, h), agP(u1, v, h), '#8a5e34', 1.2);
      for (let u = u0 + 0.02; u < u1; u += 0.05) enLn(agP(u, v0, h + 0.6), agP(u, v1, h + 0.6), '#a8784a', 0.8);
      if (!vine || !DETAIL) return;
      for (let i = 0; i < 90; i++) { const p = agP(u0 + hash(i, 1, 41) * (u1 - u0), v0 + hash(2, i, 43) * (v1 - v0), h + 1.2);
        c.fillStyle = ['#3f7f36', '#56a046', '#6dba52', '#2f6a2c'][i % 4]; c.fillRect(p[0] - 0.8, p[1] - 0.6, 1.6, 1.2);
        if (i % 11 === 0) { c.fillStyle = '#6a2a6a'; c.fillRect(p[0] - 0.4, p[1] + 0.4, 0.8, 1.4); } }
    } },
  ] };
}
// pavimento a lastre / cotto / ciottoli (righe di fuga)
function s3Paving(c, ax, ay, base, r, B, col, grout, step = 0.1) {
  groundRect(c, ax, ay, base, B, r, col);
  if (!DETAIL) return;
  for (let u = B[0] + step; u < B[2] - 0.01; u += step) groundLine(c, ax, ay, base, r, [[u, B[1]], [u, B[3]]], grout, 0.4);
  for (let v = B[1] + step; v < B[3] - 0.01; v += step) groundLine(c, ax, ay, base, r, [[B[0], v], [B[2], v]], grout, 0.4);
}

// ================= A. MEDITERRANEO =================
const MA = { wall: s3h('#f4e4c1', '#d9c49b', '#f4e4c1'), ochre: s3h('#eabf73', '#cc9f55', '#eabf73'),
  stone: s3h('#d8c7a4', '#b9a684', '#cdbb98'), roof: { back: '#9a3d26', roof: '#c8603a' }, shut: '#2f7f86', blue: '#3b6fa0', door: '#6b3f22',
  pink: ['#d9408a', '#e8609e', '#c43478', '#f080b0'] };
function sAHouse(c, x, y, base, r) { withRotSize(1, () => {
  agSet(c, x, y, base, r);
  s3Paving(c, x, y, base, r, [0.02, 0.02, 0.98, 0.98], '#dcae82', '#c08a62', 0.12);   // cortile di cotto
  const B = [0.1, 0.1, 0.7, 0.64], sh = MA.shut;
  drawParts2(c, x, y, base, r, [
    { box: B, h: 19, col: MA.wall, roof: { rh: 6, back: MA.roof.back, roof: MA.roof.roof, gable: MA.wall.r }, chimney: { box: [0.56, 0.18, 0.63, 0.25], over: 3, col: s3h('#f4e4c1', '#d9c49b', '#b5652f') }, doors: [
      { face: '+v', a: 0.1, b: 0.7, z0: 0, z1: 1.6, color: '#c9ab7e' }, { face: '+u', a: 0.1, b: 0.64, z0: 0, z1: 1.6, color: '#b89a6e' },
      s3Arch('+v', 0.32, 0.47, 0, 10, MA.door, '#efe2c6', (c, P, fzs) => { aline(c, P(0.5, 0), P(0.5, fzs), '#4a2a14', 0.8, 0.6); }),
      ...HWS('+v', [0.15], 3, 8.5, 0.1, sh), ...HWS('+v', [0.15, 0.35, 0.55], 11.5, 17, 0.1, sh),
      ...HWS('+u', [0.2, 0.44], 11.5, 17, 0.1, sh), ...HWS('+u', [0.3], 3, 8.5, 0.1, sh),
      ...HWS('-u', [0.2, 0.44], 11.5, 17, 0.1, sh), ...HWS('-u', [0.32], 3, 8.5, 0.1, sh),
      ...HWS('-v', [0.2, 0.48], 11.5, 17, 0.1, sh), ...HWS('-v', [0.32], 3, 8.5, 0.1, sh),
      pnt('+v', 0.46, 0.7, 7, 19, s3Flowers(MA.pink, 70, 3)), pnt('+u', 0.48, 0.64, 2, 18, s3Flowers(MA.pink, 50, 5)),   // bouganville
    ] },
    sbBalcony(0.31, 0.5, 0.64, 10.2),
    s3Pergola(0.74, 0.14, 0.96, 0.6, 10),
    { box: [0.79, 0.3, 0.91, 0.44], h: 3.2, col: s3h('#f2efe6', '#d8d4ca', '#f6f3ea') },   // tavolino sotto la pergola
    s3Plant('lemon', 0.88, 0.86), s3Plant('lemon', 0.14, 0.84), sbPot(0.62, 0.82, 0),
  ]);
}); }

// ================= B. MODERNO =================
const MB = { white: s3h('#f4f5f3', '#d6d9d7', '#e3e6e3'), dark: s3h('#41464d', '#33373d', '#4c5259'), wood: s3h('#c48d55', '#a0703e', '#b98450'),
  glass: '#6fa8c8', conc: s3h('#cfccc4', '#b0ada5', '#dcd9d1') };
function sBHouse(c, x, y, base, r) { withRotSize(1, () => {
  agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [0.02, 0.02, 0.98, 0.98], r, '#63b24e');
  s3Paving(c, x, y, base, r, [0.6, 0.12, 0.96, 0.98], '#cfccc4', '#b0ada5', 0.14);   // posto auto e vialetto
  for (const v of [0.7, 0.8, 0.9]) groundRect(c, x, y, base, [0.3, v, 0.44, v + 0.06], r, '#d9d6ce');   // pietre nel prato
  const LO = [0.08, 0.24, 0.6, 0.74], UP = [0.16, 0.1, 0.94, 0.62];
  drawParts2(c, x, y, base, r, [
    { group: [
      { box: LO, h: 9, col: MB.wood, doors: [
        pnt('+v', 0.08, 0.6, 0, 9, s3Planks('#6e4a28', 0.4, true, 1.3)), pnt('-u', 0.24, 0.74, 0, 9, s3Planks('#6e4a28', 0.4, true, 1.3)),
        pnt('-v', 0.08, 0.6, 0, 9, s3Planks('#6e4a28', 0.4, true, 1.3)), pnt('+u', 0.24, 0.74, 0, 9, s3Planks('#6e4a28', 0.4, true, 1.3)),
        { face: '+v', a: 0.12, b: 0.46, z0: 0.6, z1: 8.2, color: '#9fd3e8' }, hDoor('+v', 0.48, 0.57, 8, '#33373d', { lamp: false }),
        ...HW('-u', [0.36], 2.5, 7.5, 0.18, { frame: '#33373d' }), ...HW('-v', [0.2], 2.5, 7.5, 0.22, { frame: '#33373d' }) ] },
      { box: [0.89, 0.56, 0.92, 0.59], h: 9, col: MB.dark },   // pilastrino sotto lo sbalzo
      s3Car(0.77, 0.36, true, '#e8eaec', 1),
      { box: UP, h: 9, z: 9, col: MB.white, doors: [
        { face: '+v', a: 0.2, b: 0.9, z0: 0, z1: 1, color: '#41464d' },
        { face: '+v', a: 0.24, b: 0.86, z0: 2, z1: 7.5, color: '#9fd3e8' }, { face: '+u', a: 0.16, b: 0.5, z0: 2, z1: 7.5, color: '#9fd3e8' },
        ...HW('-u', [0.2, 0.4], 2, 7.5, 0.12, { frame: '#33373d' }), { face: '-v', a: 0.3, b: 0.8, z0: 2.5, z1: 7, color: '#9fd3e8' },
      ], after(bx, top) {
        agFlatRoof(UP, top, '#8f969c', '#41464d');
        hSolar(0.26, 0.16, 0.84, 0.56, 18);
      } },
    ] },
    { box: [0.08, 0.76, 0.2, 0.84], h: 3, col: MB.conc }, s3Plant('grass', 0.14, 0.8, 3),
    { box: [0.46, 0.84, 0.58, 0.92], h: 3, col: MB.conc }, s3Plant('grass', 0.52, 0.88, 3),
    { box: [0.62, 0.9, 0.65, 0.93], h: 4, col: MB.dark, after(bx, top) { if (!DETAIL) return; const p = agP(0.635, 0.915, 3.4); R_C.fillStyle = '#fff1b0'; R_C.fillRect(p[0] - 0.8, p[1] - 0.4, 1.6, 0.8); } },
  ]);
}); }

// ================= C. ALPINO =================
const MC = { plaster: s3h('#f6eedd', '#ddd2bc', '#f6eedd'), timber: '#5a3a24', wood: { l: '#b4793f', r: '#91602f', t: '#b4793f' }, woodD: '#6e4422',
  stone: s3h('#b3ab9c', '#958d7e', '#a59d8e'), roof: { back: '#5e2a20', roof: '#8a3528' }, slate: { back: '#3e434c', roof: '#565d68' }, shut: '#2f6a3a',
  red: ['#e0403a', '#f05a4a', '#c8302c', '#ff7a6a'] };
function sCHouse(c, x, y, base, r) { withRotSize(1, () => {
  agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [0.02, 0.02, 0.98, 0.98], r, '#63b24e');
  groundPath(c, x, y, base, r, [[0.51, 0.98], [0.51, 0.78]], 0.12, '#d9cfb8');
  flowerBed(c, x, y, base, r, 0.82, 0.84, 0.09, 4); flowerBed(c, x, y, base, r, 0.2, 0.86, 0.07, 7);
  const G = [0.14, 0.16, 0.86, 0.72], U = [0.11, 0.13, 0.89, 0.75], sh = MC.shut, box = { box: true, frame: '#f6f3ea' };
  drawParts2(c, x, y, base, r, [
    { group: [
      { box: G, h: 9, col: MC.plaster, doors: [
        ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? G[0] : G[1], b: f[1] === 'v' ? G[2] : G[3], z0: 0, z1: 2.2, color: '#a89f8f' })),   // zoccolo di pietra
        ...['+v', '-v'].map(f => pnt(f, G[0], G[2], 2.2, 9, s3Timber(MC.timber, 0.9))), ...['+u', '-u'].map(f => pnt(f, G[1], G[3], 2.2, 9, s3Timber(MC.timber, 0.9))),
        hDoor('+v', 0.44, 0.58, 8, '#7a4a2a'), ...HWS('+v', [0.2, 0.7], 3.5, 7.5, 0.1, sh, box), ...HWS('+u', [0.3, 0.52], 3.5, 7.5, 0.1, sh, box),
        ...HWS('-u', [0.34], 3.5, 7.5, 0.1, sh, box), ...HWS('-v', [0.3, 0.6], 3.5, 7.5, 0.1, sh, box) ] },
      { box: U, h: 9, z: 9, col: MC.plaster, roof: { rh: 13, back: MC.roof.back, roof: MC.roof.roof, gable: '#ddd2bc' }, chimney: { box: [0.68, 0.3, 0.76, 0.38], over: 3, col: s3h('#b3ab9c', '#958d7e', '#6e6658') }, doors: [
        ...['+v', '-v'].map(f => pnt(f, U[0], U[2], 0, 9, s3Timber(MC.timber, 0.9))), ...['+u', '-u'].map(f => pnt(f, U[1], U[3], 0, 9, s3Timber(MC.timber, 0.9))),
        ...HWS('+v', [0.19, 0.45, 0.71], 2.5, 7, 0.1, sh, box), ...HWS('+u', [0.3, 0.52], 2.5, 7, 0.1, sh, box), ...HWS('-u', [0.3, 0.52], 2.5, 7, 0.1, sh, box), ...HWS('-v', [0.3, 0.6], 2.5, 7, 0.1, sh, box) ] },
    ] },
    s3Picket(0.04, 0.95, 0.43, 0.95), s3Picket(0.6, 0.95, 0.68, 0.95), s3Picket(0.04, 0.78, 0.04, 0.95),
    bench(0.3, 0.8, true),
  ]);
}); }

// ---------------- altri aiuti (fattorie e mercati) ----------------
// auto vera sempre presente (agVehicle a volte lascia il posto vuoto)
function s3Car(u, v, alongV, color, model = 0, kind = 'car') {
  const w = 0.08, len = kind === 'car' ? 0.14 : 0.2;
  return { box: alongV ? [u - w, v - len, u + w, v + len] : [u - len, v - w, u + len, v + w], h: kind === 'car' ? 8 : 11, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
    drawVehicle(R_C, { kind, color, model, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } };
}
// filare (vite, ortaggi): pali e cespugli lungo u
function s3Row(u0, u1, v, kind) {
  return { box: [u0, v - 0.03, u1, v + 0.03], h: kind === 'vine' ? 5 : 3, draw() {
    const c = R_C, n = Math.round((u1 - u0) / 0.035);
    if (kind === 'vine') enLn(agP(u0, v, 4.2), agP(u1, v, 4.2), '#7a6a58', 0.4);
    for (let i = 0; i <= n; i++) {
      const u = u0 + (u1 - u0) * i / n, p = agP(u, v, 0);
      if (kind === 'vine') {
        if (i % 4 === 0) enLn(p, agP(u, v, 4.6), '#6b4a2a', 0.7);
        const cols = ['#3f7f36', '#56a046', '#4a8c3a', '#6dba52']; c.fillStyle = cols[i % 4];
        c.beginPath(); c.arc(p[0], p[1] - 3.4, 1.5, 0, Math.PI * 2); c.fill();
        if (i % 3 === 1) { c.fillStyle = '#5a2a6a'; c.fillRect(p[0] - 0.4, p[1] - 2.6, 0.8, 1.2); }
      } else {
        c.fillStyle = ['#4f9a3e', '#62ad4c', '#3f8a3a'][i % 3]; c.beginPath(); c.ellipse(p[0], p[1] - 1.2, 1.5, 1.1, 0, 0, Math.PI * 2); c.fill();
        if (kind === 'tomato' && i % 2) { c.fillStyle = '#e04a3a'; c.fillRect(p[0] - 0.4, p[1] - 1.8, 0.9, 0.9); }
        if (kind === 'flower') { c.fillStyle = ['#ff5a8a', '#ffd84a', '#ffffff'][i % 3]; c.fillRect(p[0] - 0.5, p[1] - 2.3, 1, 1); }
      }
    }
  } };
}
// ombrellone da mercato (tondo, a spicchi) con il banco sotto e le cassette di frutta
function s3Stall(u, v, cols, umbrella = true) {
  const W = AGC.wood;
  return { group: [
    { box: [u - 0.12, v - 0.06, u + 0.12, v + 0.06], h: 3.2, col: W, after(bx, top) {
      if (!DETAIL) return; const fr = ['#e8613c', '#f2c230', '#5fae4c', '#d93a2e', '#f08a2a', '#9a3ab0'];
      for (let i = 0; i < 4; i++) { const cu = u - 0.09 + i * 0.06, q = [agP(cu - 0.025, v - 0.045, 3.2), agP(cu + 0.025, v - 0.045, 3.2), agP(cu + 0.025, v + 0.045, 3.2), agP(cu - 0.025, v + 0.045, 3.2)];
        sbFill(R_C, q, '#a87a48'); for (let k = 0; k < 5; k++) { const p = agP(cu - 0.015 + (k % 3) * 0.015, v - 0.03 + Math.floor(k / 3) * 0.04, 3.4); R_C.fillStyle = fr[(i * 2 + k) % fr.length]; R_C.fillRect(p[0] - 0.6, p[1] - 0.8, 1.3, 1.3); } }
    } },
    { box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h: umbrella ? 11 : 0.1, z: 3.2, col: s3h('#e8e8e8', '#bdbdbd', '#ffffff'), draw() {
      if (!umbrella) return;
      const c = R_C, p = agP(u, v, 3.2), t = agP(u, v, 12), R = 0.2;
      enLn(p, t, '#d8d8d8', 0.7);
      for (let k = 0; k < 8; k++) {   // spicchi: un colore sì e uno no, quelli dietro prima
        const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2;
        sbFill(c, [t, agP(u + Math.cos(a0) * R, v + Math.sin(a0) * R, 10), agP(u + Math.cos(a1) * R, v + Math.sin(a1) * R, 10)], k % 2 ? cols[1] : cols[0]);
      }
      if (DETAIL) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, q = agP(u + Math.cos(a) * R, v + Math.sin(a) * R, 10); R_C.fillStyle = k % 2 ? cols[1] : cols[0]; R_C.fillRect(q[0] - 0.6, q[1], 1.2, 0.9); }
    } },
  ] };
}
// lampione classico a lanterna
function s3Lantern(u, v, col = '#2b2e33') {
  return { box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: 14, draw() {
    const c = R_C, a = agP(u, v, 0), b = agP(u, v, 11);
    c.fillStyle = col; c.fillRect(a[0] - 1.1, a[1] - 1.6, 2.2, 1.6); enLn([a[0], a[1] - 1.5], b, col, 0.9);
    c.fillStyle = '#fff1b0'; c.fillRect(b[0] - 1.2, b[1] - 3, 2.4, 3); c.fillStyle = col;
    c.fillRect(b[0] - 1.4, b[1] - 0.3, 2.8, 0.6); c.beginPath(); c.moveTo(b[0] - 1.7, b[1] - 3); c.lineTo(b[0] + 1.7, b[1] - 3); c.lineTo(b[0], b[1] - 4.4); c.fill();
  } };
}
// botte di legno (vino) o barile con i fiori
function s3Barrel(u, v, flowers) {
  return { box: [u - 0.045, v - 0.045, u + 0.045, v + 0.045], h: 4.4, cyl: true, col: { l: '#a8743f', r: '#835a30', t: '#9a6a38' }, after(bx, top) {
    if (!DETAIL) return; const p0 = agP(u, v, 1.2), p1 = agP(u, v, 3.4);
    for (const p of [p0, p1]) { R_C.strokeStyle = '#4a4f57'; R_C.lineWidth = 0.5; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2, 1, 0, 0, Math.PI); R_C.stroke(); }
    if (flowers) { const t = agP(u, v, 4.6); for (let k = 0; k < 7; k++) { R_C.fillStyle = k % 3 ? '#e0403a' : '#3f8a3a'; R_C.beginPath(); R_C.arc(t[0] - 1.6 + (k % 4) * 1.1, t[1] - 0.8 - (k % 2) * 1.2, 0.9, 0, Math.PI * 2); R_C.fill(); } }
  } };
}
// pannelli solari a terra (file inclinate verso la faccia che si vede)
function s3SolarField(u0, v0, u1, v1) {
  return { box: [u0, v0, u1, v1], h: 3, draw() { hSolar(u0, v0, u1, v1, 0.4); } };
}
// cassone rialzato dell'orto
function s3Bed(u0, v0, u1, v1, kind) {
  return { group: [ { box: [u0, v0, u1, v1], h: 2, col: AGC.wood, after(bx, top) {
    if (!DETAIL) return;
    sbFill(R_C, [agP(u0 + 0.01, v0 + 0.01, 2), agP(u1 - 0.01, v0 + 0.01, 2), agP(u1 - 0.01, v1 - 0.01, 2), agP(u0 + 0.01, v1 - 0.01, 2)], '#6e5034');
    const n = Math.round((u1 - u0) / 0.04);
    for (let i = 0; i < n; i++) for (const v of [v0 + 0.03, v1 - 0.03]) { const p = agP(u0 + 0.02 + i * (u1 - u0 - 0.04) / Math.max(1, n - 1), v, 2);
      R_C.fillStyle = ['#4f9a3e', '#62ad4c', '#3f8a3a'][i % 3]; R_C.beginPath(); R_C.ellipse(p[0], p[1] - 0.8, 1.2, 0.9, 0, 0, Math.PI * 2); R_C.fill();
      if (kind === 'tomato' && i % 2) { R_C.fillStyle = '#e04a3a'; R_C.fillRect(p[0] - 0.4, p[1] - 1.2, 0.8, 0.8); } if (kind === 'carrot') { R_C.fillStyle = '#f08a2a'; R_C.fillRect(p[0] - 0.3, p[1] - 0.2, 0.6, 0.6); } }
  } } ] };
}

// ================= A. MEDITERRANEO: fattoria (masseria) e mercato coperto =================
function sAFarm(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.08, 0.76, 1.2, 1.96], r, '#d7bf8d');      // aia di terra chiara
  groundRect(c, ax, ay, base, [1.24, 1.2, 1.96, 1.96], r, '#9a7a50');      // vigna
  s3Paving(c, ax, ay, base, r, [0.12, 0.7, 1.12, 0.82], '#dcae82', '#c08a62', 0.1);   // lastrico sotto la loggia
  const H = [0.12, 0.12, 1.12, 0.7], T = [1.24, 0.12, 1.58, 0.46], S = [1.24, 0.56, 1.9, 1.06], sh = MA.shut;
  const stoneTex = (c, P) => { if (!DETAIL) return; for (let i = 0; i < 40; i++) { const p = P(hash(i, 3, 11), hash(7, i, 13)); c.fillStyle = i % 2 ? 'rgba(90,70,40,0.25)' : 'rgba(255,255,255,0.25)'; c.fillRect(p[0] - 1, p[1] - 0.5, 2, 1); } };
  drawParts2(c, ax, ay, base, r, [
    { box: H, h: 18, col: MA.wall, roof: { rh: 6, back: MA.roof.back, roof: MA.roof.roof, gable: MA.wall.r }, chimney: { box: [0.26, 0.22, 0.34, 0.3], over: 3, col: s3h('#f4e4c1', '#d9c49b', '#b5652f') }, doors: [
      ...[[0.2, 0.42], [0.51, 0.73], [0.82, 1.04]].map(([a, b]) => s3Arch('+v', a, b, 0, 9.5, '#5e4632', '#efe2c6', (c, P) => { aline(c, P(0.5, 0), P(0.5, 0.55), '#3a2a1c', 0.6, 0.6); })),
      ...HWS('+v', [0.25, 0.57, 0.88], 11.5, 16.5, 0.1, sh), ...HWS('-v', [0.25, 0.57, 0.88], 11.5, 16.5, 0.1, sh), ...HWS('-v', [0.4, 0.75], 3, 8, 0.1, sh),
      ...HWS('+u', [0.25, 0.48], 11.5, 16.5, 0.1, sh), ...HWS('+u', [0.36], 3, 8, 0.1, sh), ...HWS('-u', [0.25, 0.48], 11.5, 16.5, 0.1, sh), hDoor('-u', 0.32, 0.44, 8, MA.door),
      pnt('+v', 0.12, 0.2, 2, 17, s3Flowers(MA.pink, 40, 8)), pnt('-u', 0.52, 0.7, 2, 17, s3Flowers(MA.pink, 50, 9)),
    ] },
    // colombaia: torre quadrata con i buchi per i piccioni e il tetto a piramide
    { box: T, h: 31, col: MA.ochre, doors: [
      ...['+v', '-v', '+u', '-u'].map(f => pnt(f, f[1] === 'v' ? T[0] : T[1], f[1] === 'v' ? T[2] : T[3], 24, 29, (c, P) => {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const p = P(0.18 + i * 0.21, 0.3 + j * 0.42); c.fillStyle = '#5a3a24'; c.beginPath(); c.arc(p[0], p[1], 0.5, Math.PI, 0); c.lineTo(p[0] + 0.5, p[1] + 0.5); c.lineTo(p[0] - 0.5, p[1] + 0.5); c.fill(); aline(c, [p[0] - 0.8, p[1] + 0.7], [p[0] + 0.8, p[1] + 0.7], '#fff3d8', 0.9, 0.5); }
        aline(c, P(0, -0.15), P(1, -0.15), '#f4e4c1', 1, 1.2);
      })),
      ...HWS('+v', [1.36], 12, 17, 0.1, sh), ...HWS('+u', [0.24], 12, 17, 0.1, sh), ...HWS('-u', [0.24], 12, 17, 0.1, sh), ...HWS('-v', [1.36], 12, 17, 0.1, sh),
    ], after(bx, top) { s3Pyramid(T[0] - 0.02, T[1] - 0.02, T[2] + 0.02, T[3] + 0.02, 31, 9, MA.roof.roof, '#7a2f1e'); } },
    // stalla di pietra con le arcate e il fieno dentro
    { box: S, h: 12, col: MA.stone, roof: { rh: 5, back: MA.roof.back, roof: MA.roof.roof, gable: MA.stone.r, cross: true }, doors: [
      pnt('+v', S[0], S[2], 0, 12, stoneTex), pnt('-u', S[1], S[3], 0, 12, stoneTex), pnt('+u', S[1], S[3], 0, 12, stoneTex), pnt('-v', S[0], S[2], 0, 12, stoneTex),
      ...[[1.32, 1.52], [1.62, 1.82]].map(([a, b]) => s3Arch('+v', a, b, 0, 9, '#4a3626', '#efe2c6', (c, P) => { sbFill(c, [P(0.1, 0), P(0.9, 0), P(0.9, 0.45), P(0.1, 0.45)], '#e0bc52'); })),
      s3Arch('-u', 0.7, 0.92, 0, 9, '#4a3626', '#efe2c6', (c, P) => { sbFill(c, [P(0.1, 0), P(0.9, 0), P(0.9, 0.4), P(0.1, 0.4)], '#e0bc52'); }),
      s3Arch('+u', 0.72, 0.9, 2, 8, '#4a3626', '#efe2c6'), s3Arch('-v', 1.45, 1.65, 2, 8, '#4a3626', '#efe2c6'),
    ] },
    // pozzo di pietra con l'arco di ferro
    { box: [0.62, 0.98, 0.8, 1.16], h: 4, cyl: true, col: s3h('#d8c7a4', '#b9a684', '#5a7a8a'), after(bx, top) {
      if (!DETAIL) return; const a = agP(0.63, 1.07, 4), b = agP(0.79, 1.07, 4), m = agP(0.71, 1.07, 11);
      R_C.strokeStyle = '#3a3a40'; R_C.lineWidth = 0.7; R_C.beginPath(); R_C.moveTo(a[0], a[1]); R_C.quadraticCurveTo(m[0], m[1] - 3, b[0], b[1]); R_C.stroke();
      R_C.fillStyle = '#8a5e34'; R_C.fillRect(m[0] - 1, m[1] + 1, 2, 2);
    } },
    // carro del fieno con le ruote grandi
    { box: [0.36, 1.38, 0.72, 1.58], h: 9, draw() {
      const c = R_C, wheel = (u, v) => { const p = agP(u, v, 2.3); c.strokeStyle = '#5a3a1c'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(p[0], p[1], 1.6, 2.2, 0, 0, Math.PI * 2); c.stroke();
        c.lineWidth = 0.4; for (let k = 0; k < 4; k++) { const t = k * Math.PI / 4; c.beginPath(); c.moveTo(p[0] - Math.cos(t) * 1.6, p[1] - Math.sin(t) * 2.2); c.lineTo(p[0] + Math.cos(t) * 1.6, p[1] + Math.sin(t) * 2.2); c.stroke(); } };
      const far = sbSeen('+v') ? 1.4 : 1.56, near = sbSeen('+v') ? 1.56 : 1.4;
      wheel(0.54, far);
      oilPrism(0.38, 1.4, 0.7, 1.56, 3.4, 4.4, '#9a6a38');
      oilPrism(0.4, 1.42, 0.68, 1.54, 4.4, 8.4, '#e0bc52', '#f0d47e');
      if (DETAIL) for (let k = 0; k < 18; k++) { const p = agP(0.4 + hash(k, 1, 3) * 0.28, 1.42 + hash(2, k, 5) * 0.12, 8.4); R_C.fillStyle = k % 2 ? '#c9a23e' : '#f6dc8a'; R_C.fillRect(p[0] - 0.8, p[1] - 0.3, 1.6, 0.6); }
      enLn(agP(0.7, 1.48, 3.6), agP(0.86, 1.48, 1.2), '#7a4e2a', 0.8);
      wheel(0.54, near);
    } },
    s3Barrel(1.0, 0.92), s3Barrel(1.1, 0.92), s3Barrel(1.05, 1.0),
    s3Plant('olive', 0.16, 1.86), s3Plant('olive', 0.18, 1.06),
    ...[1.3, 1.44, 1.58, 1.72, 1.86].map(v => s3Row(1.3, 1.9, v, 'vine')),
    { box: [1.92, 1.1, 1.96, 1.14], h: 3, col: s3h('#f4e4c1', '#d9c49b') },
  ]);
}
function sAMarket(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const FV = 1.0, B = [0.12, 0.2, 1.88, FV], sh = MA.shut;
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, 0.18], r, '#8d8f94');
  s3Paving(c, ax, ay, base, r, [0.02, FV, 1.98, 1.98], '#e6d3ad', '#cbb48a', 0.11);   // piazza di pietra
  if (DETAIL) { groundPoly(c, ax, ay, base, r, ellipsePts(1.0, 1.55, 0.26, 0.26, 24), '#d2bd93'); }
  const arches = [0.2, 0.47, 0.74, 1.01, 1.28, 1.55].map(a => [a, a + 0.22]);
  drawParts2(c, ax, ay, base, r, [
    { box: B, h: 20, col: MA.ochre, doors: [
      ...arches.map(([a, b]) => s3Arch('+v', a, b, 0, 11, '#4a3626', '#f4e4c1', (c, P) => {   // dentro: banchi con la frutta
        sbFill(c, [P(0.08, 0), P(0.92, 0), P(0.92, 0.3), P(0.08, 0.3)], '#8a5e34');
        if (DETAIL) for (let k = 0; k < 9; k++) { const p = P(0.14 + (k % 5) * 0.18, 0.36 + Math.floor(k / 5) * 0.1); c.fillStyle = ['#e8613c', '#f2c230', '#5fae4c', '#d93a2e'][k % 4]; c.fillRect(p[0] - 0.8, p[1] - 0.8, 1.6, 1.4); }
      })),
      { face: '+v', a: 0.12, b: 1.88, z0: 12.5, z1: 13.4, color: '#f4e4c1' },
      agSign('+v', B, 0.3, 0.76, 14.5, 18.5, '#2f7f86', ['tomato', 'bread', 'cheese']), agSign('+v', B, 1.24, 1.7, 14.5, 18.5, '#2f7f86', ['carrot', 'milk', 'eggs']),
      ...HWS('+u', [0.32, 0.56, 0.8], 4, 10, 0.1, sh), ...HWS('+u', [0.32, 0.56, 0.8], 13, 18, 0.1, sh), ...HWS('-u', [0.32, 0.56, 0.8], 4, 10, 0.1, sh), ...HWS('-u', [0.32, 0.56, 0.8], 13, 18, 0.1, sh),
      ...HWS('-v', [0.3, 0.6, 1.3, 1.6], 13, 18, 0.1, sh), { face: '-v', a: 0.85, b: 1.15, z0: 0, z1: 9, color: '#8a5e34', cross: true },
      pnt('+u', 0.2, 0.32, 1, 19, s3Flowers(MA.pink, 50, 12)), pnt('-u', 0.88, 1.0, 1, 19, s3Flowers(MA.pink, 50, 13)),
    ], after(bx, top) { agSignPaint(B, this.doors); sbHipRoof(B[0] - 0.03, B[1] - 0.03, B[2] + 0.03, B[3] + 0.03, top, 9); } },
    // frontone con l'orologio sopra l'arcata centrale
    { box: [0.78, FV, 1.22, FV + 0.04], h: 7, z: 19, col: MA.ochre, draw() {
      if (!sbSeen('+v')) return;   // da dietro lo copre il tetto
      const c = R_C, v = FV + 0.04, a = agP(0.78, v, 19), b = agP(1.22, v, 19), t = agP(1.0, v, 30), a2 = agP(0.78, v, 21), b2 = agP(1.22, v, 21);
      sbFill(c, [a, b, b2, t, a2], '#eabf73'); enLn(a2, t, '#f4e4c1', 1.1); enLn(t, b2, '#f4e4c1', 1.1); enLn(a, b, '#f4e4c1', 1);
      const m = agP(1.0, v, 23.5); c.fillStyle = '#f8f4ea'; c.beginPath(); c.arc(m[0], m[1], 2.4, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#3a3a40'; c.lineWidth = 0.5; c.stroke();
      enLn(m, [m[0], m[1] - 1.7], '#2b2b30', 0.4); enLn(m, [m[0] + 1.1, m[1] + 0.3], '#2b2b30', 0.4);
    } },
    s3Stall(0.38, 1.3, ['#2f7f86', '#f4f1e6']), s3Stall(1.62, 1.3, ['#c8603a', '#f4f1e6']), s3Stall(0.38, 1.78, ['#c8603a', '#f4f1e6']), s3Stall(1.62, 1.78, ['#2f7f86', '#f4f1e6']),
    fountainPart(c, ax, ay, base, 1.0, 1.55, 0.13, 2),
    s3Plant('olive', 0.12, 1.12), s3Plant('olive', 1.88, 1.12),
    s3Lantern(0.7, 1.12), s3Lantern(1.3, 1.12),
    s3Car(1.6, 0.1, false, '#f6f6f2', 0, 'van'),
  ]);
}

// ================= B. MODERNO: fattoria tecnologica e supermercato con il tetto verde =================
function sBFarm(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.06, 0.06, 1.94, 1.94], r, '#63b24e');
  s3Paving(c, ax, ay, base, r, [0.1, 0.86, 1.15, 1.16], '#cfccc4', '#b0ada5', 0.15);
  groundRect(c, ax, ay, base, [0.55, 1.16, 0.8, 1.98], r, '#cfccc4');
  const BN = [0.12, 0.12, 1.12, 0.8], GH = [1.2, 0.52, 1.9, 1.08], HS = [1.24, 1.3, 1.88, 1.82];
  drawParts2(c, ax, ay, base, r, [
    { box: BN, h: 15, col: MB.dark, roof: { rh: 6, back: '#2b2e33', roof: '#3d4248', gable: '#33373d' }, doors: [
      { face: '+v', a: 0.12, b: 1.12, z0: 0, z1: 5, color: '#c48d55' }, pnt('+v', 0.12, 1.12, 0, 5, s3Planks('#6e4a28', 0.45, true, 1.2)),
      { face: '+v', a: 0.4, b: 0.88, z0: 0, z1: 11, color: '#c48d55' }, pnt('+v', 0.4, 0.88, 0, 11, s3Planks('#6e4a28', 0.5, true, 1.1)),
      { face: '+v', a: 0.18, b: 0.34, z0: 7, z1: 13, color: '#9fd3e8' }, { face: '+v', a: 0.94, b: 1.06, z0: 7, z1: 13, color: '#9fd3e8' },
      { face: '+u', a: 0.2, b: 0.72, z0: 9, z1: 12.5, color: '#9fd3e8' }, { face: '-u', a: 0.2, b: 0.72, z0: 9, z1: 12.5, color: '#9fd3e8' },
      { face: '-v', a: 0.3, b: 0.9, z0: 0, z1: 10, color: '#c48d55' },
      pnt('+u', 0.12, 0.8, 0, 9, s3Planks('#22262b', 0.5, true, 1.4)), pnt('-u', 0.12, 0.8, 0, 9, s3Planks('#22262b', 0.5, true, 1.4)),
      pnt('+v', 0.14, 0.36, 13.2, 14.6, (c, P) => { const m = P(0.5, 0.5); c.fillStyle = '#8ad04a'; c.beginPath(); c.ellipse(m[0], m[1], 1.6, 0.8, -0.5, 0, Math.PI * 2); c.fill(); }),
    ] },
    { box: [1.24, 0.12, 1.48, 0.36], h: 30, cyl: true, col: { l: '#e3e7eb', r: '#b9c0c7', t: '#d3d8dd' }, after(bx, top) { agTankLines([1.24, 0.12, 1.48, 0.36], SB_B, top, '#a7adb5'); agCone([1.24, 0.12, 1.48, 0.36], top, '#c8cdd2', 5); } },
    { box: [1.58, 0.12, 1.82, 0.36], h: 30, cyl: true, col: { l: '#e3e7eb', r: '#b9c0c7', t: '#d3d8dd' }, after(bx, top) { agTankLines([1.58, 0.12, 1.82, 0.36], SB_B, top, '#a7adb5'); agCone([1.58, 0.12, 1.82, 0.36], top, '#c8cdd2', 5); } },
    // serra di vetro con le piante dentro
    { box: GH, h: 9, col: s3h('#cfe8ef', '#a9cdd8', '#e2f3f7'), roof: { rh: 5, back: '#b9dbe5', roof: '#d8eff5', gable: '#c4e2ea', cross: true }, doors: [
      ...['+v', '-v', '+u', '-u'].map(f => pnt(f, f[1] === 'v' ? GH[0] : GH[1], f[1] === 'v' ? GH[2] : GH[3], 0, 9, (c, P) => {
        const n = Math.round(s3len(P, 0, 1) / 4); for (let k = 0; k <= n; k++) aline(c, P(k / n, 0), P(k / n, 1), '#ffffff', 0.9, 0.6);
        if (DETAIL) for (let k = 0; k < 24; k++) { const p = P(hash(k, 5, 1), 0.1 + hash(5, k, 2) * 0.35); c.fillStyle = ['#4f9a3e', '#62ad4c', '#e04a3a', '#3f8a3a'][k % 4]; c.fillRect(p[0] - 0.7, p[1] - 0.6, 1.4, 1.2); }
      })) ] },
    // casa moderna con il tetto verde
    { box: HS, h: 10, col: MB.white, doors: [
      { face: '+v', a: 1.3, b: 1.66, z0: 0.6, z1: 8.6, color: '#9fd3e8' }, { face: '+v', a: 1.7, b: 1.84, z0: 0, z1: 10, color: '#c48d55' }, pnt('+v', 1.7, 1.84, 0, 10, s3Planks('#6e4a28', 0.45, true, 1)),
      { face: '+u', a: 1.36, b: 1.7, z0: 2.5, z1: 8, color: '#9fd3e8' }, ...HW('-u', [1.4, 1.6], 2.5, 8, 0.12, { frame: '#33373d' }), { face: '-v', a: 1.34, b: 1.78, z0: 2.5, z1: 8, color: '#9fd3e8' },
    ], after(bx, top) { agFlatRoof(HS, top, '#7fae4a', '#41464d'); if (DETAIL) for (let k = 0; k < 30; k++) { const p = agP(1.27 + hash(k, 2, 3) * 0.58, 1.33 + hash(3, k, 4) * 0.46, 10.2); R_C.fillStyle = k % 3 ? '#93c25a' : '#e8d04a'; R_C.fillRect(p[0] - 0.5, p[1] - 0.4, 1, 0.8); } } },
    s3SolarField(0.12, 1.22, 0.5, 1.92),
    s3Bed(0.86, 1.24, 1.14, 1.36, 'tomato'), s3Bed(0.86, 1.46, 1.14, 1.58, 'carrot'), s3Bed(0.86, 1.68, 1.14, 1.8, 'tomato'),
    agTractor(0.2, 0.98),
    s3Car(1.5, 1.92, false, '#3f8a5a', 3),
  ]);
}
function sBMarket(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const FV = 1.16, B = [0.12, 0.24, 1.88, FV];
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, 0.22], r, '#7d8086');
  s3Paving(c, ax, ay, base, r, [0.02, FV, 1.98, 1.42], '#d9d6ce', '#c2bfb7', 0.14);
  groundRect(c, ax, ay, base, [0.02, 1.42, 1.98, 1.98], r, '#4b4f55');
  if (DETAIL) { for (const u of [0.1, 0.36, 0.62, 1.38, 1.64, 1.9]) groundLine(c, ax, ay, base, r, [[u, 1.5], [u, 1.82]], '#eeeeee', 0.6);
    for (const u of [0.1, 0.36, 0.62]) groundRect(c, ax, ay, base, [u + 0.03, 1.74, u + 0.23, 1.8], r, '#3f9a5a');   // posti per le auto elettriche
    for (let i = 0; i < 6; i++) groundRect(c, ax, ay, base, [0.84, 1.46 + i * 0.085, 1.16, 1.5 + i * 0.085], r, '#f2f2f2'); }
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: B, h: 18, col: MB.white, doors: [
        { face: '+v', a: 0.18, b: 1.82, z0: 0.5, z1: 11.5, color: '#9fd3e8' },
        { face: '+v', a: 0.12, b: 1.88, z0: 12, z1: 18, color: '#c48d55' }, pnt('+v', 0.12, 1.88, 12, 18, s3Planks('#6e4a28', 0.5, true, 1.1)),
        { face: '+u', a: 0.24, b: FV, z0: 12, z1: 18, color: '#c48d55' }, pnt('+u', 0.24, FV, 12, 18, s3Planks('#6e4a28', 0.5, true, 1.1)),
        { face: '-u', a: 0.24, b: FV, z0: 12, z1: 18, color: '#c48d55' }, pnt('-u', 0.24, FV, 12, 18, s3Planks('#6e4a28', 0.5, true, 1.1)),
        { face: '+u', a: 0.5, b: 1.0, z0: 2, z1: 9, color: '#9fd3e8' }, { face: '-u', a: 0.5, b: 1.0, z0: 2, z1: 9, color: '#9fd3e8' },
        { face: '-v', a: 0.4, b: 0.75, z0: 0, z1: 9, color: '#a7adb5' }, { face: '-v', a: 0.9, b: 1.25, z0: 0, z1: 9, color: '#a7adb5' }, { face: '-v', a: 0.12, b: 1.88, z0: 12, z1: 18, color: '#c48d55' },
      ], after(bx, top) {
        agFlatRoof(B, top, '#79a84a', '#e8e6df');
        if (DETAIL) for (let k = 0; k < 70; k++) { const p = agP(0.16 + hash(k, 1, 7) * 1.68, 0.28 + hash(7, k, 1) * 0.84, 18.2); R_C.fillStyle = k % 4 ? '#93c25a' : (k % 8 ? '#e8d04a' : '#d878a8'); R_C.fillRect(p[0] - 0.5, p[1] - 0.4, 1, 0.8); }
        hSolar(1.0, 0.32, 1.8, 1.0, 18);
        for (const u of [0.3, 0.62]) agSkylight(u, 0.45, u + 0.2, 0.62, top);
      } },
      // pensilina a sbalzo sopra le vetrate, con tre pilastri sottili
      ...[0.3, 1.0, 1.7].map(u => ({ box: [u - 0.015, FV + 0.2, u + 0.015, FV + 0.23], h: 12, col: MB.dark })),
      { box: [0.12, FV, 1.88, FV + 0.25], h: 1.2, z: 12, col: s3h('#41464d', '#33373d', '#e9ebe8') },
    ] },
    // totem con il marchio (foglia verde)
    { box: [1.9, 1.2, 1.96, 1.34], h: 24, col: MB.white, doors: [
      ...['+v', '-v'].map(f => pnt(f, 1.9, 1.96, 14, 22, (c, P) => { const m = P(0.5, 0.5); c.fillStyle = '#3f9a5a'; c.beginPath(); c.ellipse(m[0], m[1], 1.4, 2.6, 0.5, 0, Math.PI * 2); c.fill(); aline(c, [m[0] - 1, m[1] + 1.8], [m[0] + 1, m[1] - 1.8], '#ffffff', 0.9, 0.4); })),
      ...['+u', '-u'].map(f => pnt(f, 1.2, 1.34, 14, 22, (c, P) => { const m = P(0.5, 0.5); c.fillStyle = '#3f9a5a'; c.beginPath(); c.ellipse(m[0], m[1], 1.8, 2.6, 0.5, 0, Math.PI * 2); c.fill(); aline(c, [m[0] - 1, m[1] + 1.8], [m[0] + 1, m[1] - 1.8], '#ffffff', 0.9, 0.4); })),
    ] },
    ...[0.24, 0.5].map(u => ({ box: [u - 0.02, 1.86, u + 0.02, 1.9], h: 6, col: s3h('#e9ebe8', '#c9cdd1', '#3f9a5a') })),   // colonnine di ricarica
    pbBikes(1.3, 1.6, 1.34),
    s3Car(0.23, 1.62, true, '#e8eaec', 1), s3Car(0.49, 1.62, true, '#3f6fd9', 0), s3Car(1.51, 1.62, true, '#d23a32', 2),
    partTree(c, ax, ay, base, 1.82, 1.82, 3),
    s3Car(0.5, 0.12, false, '#f6f6f2', 0, 'van'),
  ]);
}

// ================= C. ALPINO: maso di montagna e mercato coperto a graticcio =================
function sCFarm(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.06, 0.06, 1.94, 1.94], r, '#63b24e');
  groundRect(c, ax, ay, base, [0.9, 0.88, 1.92, 1.22], r, '#c9bd9e');   // aia di ghiaia
  groundPath(c, ax, ay, base, r, [[1.4, 1.98], [1.4, 1.66]], 0.12, '#c9bd9e');
  groundRect(c, ax, ay, base, [0.1, 1.62, 0.5, 1.92], r, '#7a5434');   // orto
  const BN = [0.12, 0.12, 1.16, 0.82], CH = [1.3, 0.12, 1.62, 0.36], HS = [1.2, 0.98, 1.88, 1.5];
  const sh = MC.shut, box = { box: true, frame: '#f6f3ea' };
  drawParts2(c, ax, ay, base, r, [
    // fienile di legno sullo zoccolo di pietra
    { box: BN, h: 15, col: MC.wood, roof: { rh: 11, back: MC.slate.back, roof: MC.slate.roof, gable: '#91602f' }, doors: [
      ...['+v', '-v'].map(f => ({ face: f, a: BN[0], b: BN[2], z0: 0, z1: 4, color: '#a59d8e' })), ...['+u', '-u'].map(f => ({ face: f, a: BN[1], b: BN[3], z0: 0, z1: 4, color: '#a59d8e' })),
      ...['+v', '-v'].map(f => pnt(f, BN[0], BN[2], 4, 15, s3Planks('#5a3a1c', 0.45, true, 1.4))), ...['+u', '-u'].map(f => pnt(f, BN[1], BN[3], 4, 15, s3Planks('#5a3a1c', 0.45, true, 1.4))),
      { face: '+v', a: 0.46, b: 0.84, z0: 0, z1: 11, color: '#7a4a24', cross: true },
      { face: '+v', a: 0.2, b: 0.32, z0: 6, z1: 10, color: '#3a2a1c' }, { face: '+v', a: 0.98, b: 1.1, z0: 6, z1: 10, color: '#3a2a1c' },
      ...['+u', '-u'].map(f => ({ face: f, a: 0.36, b: 0.58, z0: 6, z1: 12, color: '#7a4a24', cross: true })), { face: '-v', a: 0.5, b: 0.8, z0: 0, z1: 9, color: '#7a4a24', cross: true },
    ] },
    // cappelletta bianca con il campanile
    { box: CH, h: 11, col: MC.plaster, roof: { rh: 7, back: MC.slate.back, roof: MC.slate.roof, gable: '#ddd2bc', cross: true }, doors: [
      s3Arch('+u', 0.18, 0.3, 2, 8, '#8fc2de', '#c9bfa8'), s3Arch('-u', 0.18, 0.3, 2, 8, '#8fc2de', '#c9bfa8'), s3Arch('-v', 1.41, 1.51, 3, 8, '#8fc2de', '#c9bfa8') ] },
    { box: [1.38, 0.36, 1.54, 0.52], h: 20, col: MC.plaster, doors: [
      s3Arch('+v', 1.41, 1.51, 0, 7, '#6b3f22', '#c9bfa8'),
      ...['+v', '-v', '+u', '-u'].map(f => s3Arch(f, f[1] === 'v' ? 1.42 : 0.4, f[1] === 'v' ? 1.5 : 0.48, 13.5, 18, '#2b2b30', '#c9bfa8', (c, P) => { const p = P(0.5, 0.55); c.fillStyle = '#d9a640'; c.beginPath(); c.arc(p[0], p[1], 0.9, 0, Math.PI * 2); c.fill(); })),
    ], after(bx, top) { s3Pyramid(1.36, 0.34, 1.56, 0.54, 20, 10, MC.slate.roof, '#2b2e33'); } },
    // chalet: piano terra di pietra, sopra legno con il balcone e i gerani
    { group: [
      { box: HS, h: 8, col: MC.stone, doors: [ hDoor('+v', 1.32, 1.44, 7.5, '#6b3f22'), ...HWS('+v', [1.56, 1.72], 2.5, 6.5, 0.1, sh, box), ...HWS('+u', [1.1, 1.3], 2.5, 6.5, 0.1, sh, box), ...HWS('-u', [1.2], 2.5, 6.5, 0.1, sh, box), ...HWS('-v', [1.4, 1.65], 2.5, 6.5, 0.1, sh, box) ] },
      { box: HS, h: 8, z: 8, col: MC.wood, roof: { rh: 8, back: MC.roof.back, roof: MC.roof.roof, gable: '#91602f' }, chimney: { box: [1.7, 1.1, 1.78, 1.18], over: 3, col: s3h('#b3ab9c', '#958d7e', '#6e6658') }, doors: [
        ...['+v', '-v'].map(f => pnt(f, HS[0], HS[2], 0, 8, s3Planks('#5a3a1c', 0.4, false, 1.5))), ...['+u', '-u'].map(f => pnt(f, HS[1], HS[3], 0, 8, s3Planks('#5a3a1c', 0.4, false, 1.5))),
        ...HWS('+v', [1.3, 1.52, 1.72], 1.5, 6, 0.1, sh), ...HWS('+u', [1.1, 1.3], 1.5, 6, 0.1, sh), ...HWS('-u', [1.1, 1.3], 1.5, 6, 0.1, sh), ...HWS('-v', [1.4, 1.65], 1.5, 6, 0.1, sh) ] },
    ] },
    { box: [1.2, 1.5, 1.88, 1.57], h: 0.8, z: 8, col: s3h('#8a5e34', '#6e4a28', '#a8784a'), after(bx, top) {   // balcone di legno con i gerani
      if (!DETAIL) return; const c = R_C, e = 1.56, H = top + 3 / STEP;
      for (let u = 1.21; u < 1.88; u += 0.035) enLn(sbP(u, e, top), sbP(u, e, H), '#7a4e2a', 0.7);
      enLn(sbP(1.2, e, H), sbP(1.88, e, H), '#5a3a1c', 1);
      for (let i = 0; i < 26; i++) { const p = sbP(1.22 + i * 0.025, e, H + 0.3 / STEP); c.fillStyle = i % 4 === 3 ? '#3f8a3a' : MC.red[i % 4]; c.beginPath(); c.arc(p[0], p[1] - 0.4, 1, 0, Math.PI * 2); c.fill(); }
    } },
    woodFirewood(0.92, 0.9, 1.12, 0.98, 6),
    // fontana-abbeveratoio di legno
    { box: [0.56, 1.1, 0.86, 1.2], h: 3.4, col: s3h('#8a5e34', '#6e4a28', '#4f8fb8'), after(bx, top) {
      if (!DETAIL) return; const s = agP(0.58, 1.15, 7), e = agP(0.63, 1.15, 3.4); enLn(agP(0.58, 1.15, 0), s, '#6e4a28', 1.4); R_C.strokeStyle = 'rgba(190,225,245,0.9)'; R_C.lineWidth = 0.6; R_C.beginPath(); R_C.moveTo(s[0], s[1] + 0.6); R_C.quadraticCurveTo(s[0] + 2, s[1], e[0], e[1]); R_C.stroke();
    } },
    agAnimal('cowFarm', 0.4, 1.32, false, false), agAnimal('cowFarm', 0.78, 1.46, true, false),
    ...[1.68, 1.78, 1.88].map(v => s3Row(0.14, 0.46, v, 'tomato')),
    s3Picket(0.08, 1.6, 0.52, 1.6, '#e8dcc4'), s3Picket(0.52, 1.6, 0.52, 1.94, '#e8dcc4'),
    // rastrelliere del fieno
    ...[[0.95, 1.6], [1.0, 1.82]].map(([u, v]) => ({ box: [u - 0.1, v - 0.03, u + 0.1, v + 0.03], h: 7, draw() {
      const c = R_C; enLn(agP(u - 0.09, v, 0), agP(u - 0.09, v, 6.5), '#6e4a28', 0.8); enLn(agP(u + 0.09, v, 0), agP(u + 0.09, v, 6.5), '#6e4a28', 0.8);
      for (const z of [2.5, 4.5]) enLn(agP(u - 0.09, v, z), agP(u + 0.09, v, z), '#6e4a28', 0.6);
      for (let i = 0; i < 10; i++) { const p = agP(u - 0.08 + i * 0.018, v, 4.2); c.fillStyle = i % 2 ? '#d8b450' : '#c9a23e'; c.fillRect(p[0] - 0.8, p[1] - 1.6, 1.6, 3.2); }
    } })),
    partTree(c, ax, ay, base, 0.14, 1.36, 33),
  ]);
}
function sCMarket(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const FV = 1.0, G = [0.14, 0.22, 1.86, FV], U = [0.12, 0.2, 1.88, FV + 0.03];
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, 0.18], r, '#8d8f94');
  s3Paving(c, ax, ay, base, r, [0.02, FV, 1.98, 1.98], '#bdb4a4', '#9e9686', 0.07);   // ciottoli
  const arcs = [0.24, 0.52, 0.8, 1.08, 1.36, 1.64].map(a => [a, a + 0.2]);
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: G, h: 10, col: MC.stone, doors: [
        ...arcs.map(([a, b]) => s3Arch('+v', a, b, 0, 9, '#5a4230', '#d8d0c0', (c, P) => {
          sbFill(c, [P(0.1, 0), P(0.9, 0), P(0.9, 0.3), P(0.1, 0.3)], '#8a5e34');
          if (DETAIL) for (let k = 0; k < 8; k++) { const p = P(0.16 + (k % 4) * 0.22, 0.38 + Math.floor(k / 4) * 0.12); c.fillStyle = ['#f2c230', '#e8613c', '#f6e6b0', '#5fae4c'][k % 4]; c.fillRect(p[0] - 0.8, p[1] - 0.8, 1.6, 1.4); }
        })),
        ...['+u', '-u'].map(f => s3Arch(f, 0.4, 0.62, 0, 9, '#5a4230', '#d8d0c0')), ...['+u', '-u'].map(f => s3Arch(f, 0.66, 0.88, 0, 9, '#5a4230', '#d8d0c0')),
        { face: '-v', a: 0.85, b: 1.15, z0: 0, z1: 9, color: '#7a4a24', cross: true }, ...HW('-v', [0.4, 0.6, 1.3, 1.5], 3, 7, 0.1) ] },
      { box: U, h: 10, z: 10, col: MC.plaster, roof: { rh: 15, back: MC.roof.back, roof: MC.roof.roof, gable: '#ddd2bc' }, doors: [
        ...['+v', '-v'].map(f => pnt(f, U[0], U[2], 0, 10, s3Timber(MC.timber, 1))), ...['+u', '-u'].map(f => pnt(f, U[1], U[3], 0, 10, s3Timber(MC.timber, 1))),
        ...HWS('+v', [0.3, 0.55, 1.35, 1.6], 2.5, 7.5, 0.1, MC.shut, { box: true, frame: '#f6f3ea' }),
        { face: '+v', a: 0.82, b: 1.18, z0: 2, z1: 8, color: '#6e4422' },
        ...HWS('+u', [0.4, 0.7], 2.5, 7.5, 0.1, MC.shut, { box: true, frame: '#f6f3ea' }), ...HWS('-u', [0.4, 0.7], 2.5, 7.5, 0.1, MC.shut, { box: true, frame: '#f6f3ea' }), ...HWS('-v', [0.4, 0.8, 1.2, 1.6], 2.5, 7.5, 0.1, MC.shut),
      ], after(bx, top) {   // insegna di legno sulla facciata: frutta, pane e formaggio
        if (!DETAIL || !sbSeen('+v')) return; const v = FV + 0.03, z = SB_B + 15 / STEP;
        agGood('bread', 'v', 0.9, v, z, 0.24); agGood('cheese', 'v', 1.0, v, z, 0.24); agGood('tomato', 'v', 1.1, v, z, 0.24);
      } },
      // lanternino dell'orologio sul colmo
      { box: [0.92, 0.54, 1.08, 0.7], h: 8, z: 34, col: MC.wood, doors: [
        pnt('+v', 0.92, 1.08, 1.5, 7.5, (c, P) => { const m = P(0.5, 0.5); c.fillStyle = '#f8f4ea'; c.beginPath(); c.arc(m[0], m[1], 2, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#2b2b30'; c.lineWidth = 0.45; c.stroke(); enLn(m, [m[0], m[1] - 1.4], '#2b2b30', 0.4); enLn(m, [m[0] + 1, m[1] + 0.2], '#2b2b30', 0.4); }),
        ...['-v', '+u', '-u'].map(f => pnt(f, f[1] === 'v' ? 0.92 : 0.54, f[1] === 'v' ? 1.08 : 0.7, 2, 7, (c, P) => {   // persiane della cella: un orologio solo, se no sembrano occhi
          sbFill(c, [P(0.25, 0), P(0.75, 0), P(0.75, 1), P(0.25, 1)], '#3a2a1c'); for (let z = 0.15; z < 1; z += 0.18) aline(c, P(0.25, z), P(0.75, z), '#a8784a', 0.9, 0.5); })),
      ],
        after(bx, top) { s3Pyramid(0.9, 0.52, 1.1, 0.72, 42, 9, MC.roof.roof, '#4a1e16'); } },
    ] },
    // banchi di legno con le tende a righe rosse e bianche
    ...[[0.36, 1.32], [1.64, 1.32], [0.36, 1.72], [1.64, 1.72]].map(([u, v]) => ({ group: [
      { box: [u - 0.14, v - 0.07, u + 0.14, v + 0.07], h: 3.4, col: AGC.wood, after(bx, top) {
        if (!DETAIL) return; for (let k = 0; k < 10; k++) { const p = agP(u - 0.11 + (k % 5) * 0.055, v - 0.03 + Math.floor(k / 5) * 0.06, 3.6); R_C.fillStyle = ['#f2c230', '#e8613c', '#f6e6b0', '#5fae4c', '#d93a2e'][k % 5]; R_C.beginPath(); R_C.arc(p[0], p[1] - 0.6, 1, 0, Math.PI * 2); R_C.fill(); } } },
      ...[[u - 0.13, v - 0.06], [u + 0.12, v - 0.06], [u - 0.13, v + 0.05], [u + 0.12, v + 0.05]].map(([pu, pv]) => ({ box: [pu, pv, pu + 0.012, pv + 0.012], h: 9, z: 3.4, col: AGC.wood })),
      { box: [u - 0.16, v - 0.09, u + 0.16, v + 0.09], h: 0.6, z: 12.4, col: s3h('#d23a32', '#a82c26', '#d23a32'), after(bx, top) {
        if (!DETAIL) return; for (let i = 0; i < 8; i += 2) sbFill(R_C, [agP(u - 0.16 + i * 0.04, v - 0.09, 13), agP(u - 0.12 + i * 0.04, v - 0.09, 13), agP(u - 0.12 + i * 0.04, v + 0.09, 13), agP(u - 0.16 + i * 0.04, v + 0.09, 13)], '#f6f1e6');
      } },
    ] })),
    s3Barrel(0.86, 1.1, true), s3Barrel(1.14, 1.1, true), s3Barrel(1.0, 1.9, true),
    s3Lantern(0.7, 1.5, '#2b2e33'), s3Lantern(1.3, 1.5, '#2b2e33'),
    s3Barrel(0.1, 1.9, true), s3Barrel(1.9, 1.9, true),
    s3Car(1.5, 0.1, false, '#3f7f4a', 0, 'van'),
  ]);
}
