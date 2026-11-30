// PROPOSTA 2 (non ancora nel gioco): case del centro (1x1), case medie 2x2, condomini 3x3 (popolari e di lusso).
// Si carica sopra il gioco solo per fare le foto (tools/dev/house-proposal.js). Se l'utente le approva, vanno in city.js.
const PG = '#9fd3e8';
const Wn = (face, list, z0, z1, w = 0.1) => winRow(face, list, z0, z1, w, PG);
const flat = (l, r, t) => ({ l, r, t: t || l, plain: true });
const allFaces = (list, z0, z1, w, fv, fu) => [...Wn('+v', fv || list, z0, z1, w), ...Wn('-v', fv || list, z0, z1, w), ...Wn('+u', fu || list, z0, z1, w), ...Wn('-u', fu || list, z0, z1, w)];
const lawn = (c, x, y, base, r, S, col) => groundPoly(c, x, y, base, r, [[0.02, 0.02], [S - 0.02, 0.02], [S - 0.02, S - 0.02], [0.02, S - 0.02]], col || '#72c05c');
const sidewalk = (c, x, y, base, r) => { groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#cfc8ba'); };

// ---------- case del centro (1x1): la casa riempie il lotto, marciapiede davanti ----------
function propTown1(c, x, y, base, r) { withRotSize(1, () => {   // casa a schiera colorata con le persiane
  sidewalk(c, x, y, base, r);
  const wall = { l: '#e9b35a', r: '#c9953f', t: '#b8503a' }, sh = '#3f7f4a';
  const shut = (face, a, z0, z1) => [{ face, a: a - 0.04, b: a, z0, z1, color: sh }, { face, a: a + 0.12, b: a + 0.16, z0, z1, color: sh }];
  drawParts2(c, x, y, base, r, [
    { box: [0.06, 0.08, 0.94, 0.82], h: 21, col: wall, roof: { rh: 8, back: '#8f372d', roof: '#c4533f', gable: '#e9b35a' }, doors: [
      { face: '+v', a: 0.44, b: 0.56, z1: 8, color: '#5a3a22' }, ...Wn('+v', [0.16, 0.72], 2.5, 7.5, 0.12), ...Wn('+v', [0.16, 0.44, 0.72], 12, 17, 0.12),
      ...shut('+v', 0.16, 12, 17), ...shut('+v', 0.72, 12, 17), ...allFaces([0.25, 0.55], 12, 17, 0.12, [0.2, 0.5, 0.75]),
      { face: '+v', a: 0.1, b: 0.9, z0: 9.5, z1: 10.2, color: '#f2e6cc' }] },
    { box: [0.12, 0.82, 0.3, 0.9], h: 2.5, col: flat('#8a5a32', '#6e4728', '#4fa046') },   // vaso con i fiori
  ]);
}); }
function propTown2(c, x, y, base, r) { withRotSize(1, () => {   // casa con la bottega al piano terra e la tenda a righe
  sidewalk(c, x, y, base, r);
  const wall = { l: '#d9dfe6', r: '#b7c0ca', t: '#8d939b' };
  drawParts2(c, x, y, base, r, [
    { box: [0.06, 0.08, 0.94, 0.8], h: 27, col: wall, doors: [
      { face: '+v', a: 0.1, b: 0.66, z0: 1, z1: 7.5, color: '#bfe3f2' }, { face: '+v', a: 0.72, b: 0.86, z1: 8, color: '#3a4a5a' },
      ...Wn('+v', [0.14, 0.42, 0.7], 11, 16, 0.14), ...Wn('+v', [0.14, 0.42, 0.7], 19.5, 24.5, 0.14), ...allFaces([0.2, 0.5], 11, 16, 0.12), ...allFaces([0.2, 0.5], 19.5, 24.5, 0.12),
      { face: '+v', a: 0.06, b: 0.94, z0: 25.5, z1: 27, color: '#f4f4f0' }] },
    { group: [ { box: [0.08, 0.8, 0.7, 0.92], h: 0.8, z: 8, col: flat('#d94a3a', '#b03a2c', '#f2f2ee') },   // tenda
      { box: [0.08, 0.9, 0.7, 0.92], h: 1.8, z: 6.2, col: flat('#d94a3a', '#b03a2c') } ] },
    { box: [0.3, 0.3, 0.5, 0.5], h: 4, z: 27, col: flat('#c9ced4', '#a9afb6', '#dadfe4') },
  ]);
}); }
function propTown3(c, x, y, base, r) { withRotSize(1, () => {   // casa stretta di mattoni a tre piani con i balconi di ferro
  sidewalk(c, x, y, base, r);
  const brick = { l: '#b5583e', r: '#924530', t: '#7e3a2a' }, iron = '#2b2b30';
  const doors = [{ face: '+v', a: 0.42, b: 0.58, z1: 8, color: '#2f3a5a' }, ...Wn('+v', [0.16, 0.72], 2.5, 7.5, 0.12)];
  for (const z of [11, 19.5]) { doors.push(...Wn('+v', [0.18, 0.44, 0.7], z, z + 5.5, 0.12), ...allFaces([0.22, 0.5], z, z + 5, 0.12)); doors.push({ face: '+v', a: 0.12, b: 0.88, z0: z - 1.5, z1: z - 0.6, color: iron }); }
  drawParts2(c, x, y, base, r, [
    { box: [0.08, 0.06, 0.92, 0.82], h: 27, col: brick, roof: { rh: 8, back: '#2f3540', roof: '#454d5a', gable: '#b5583e', cross: true }, doors },
    { box: [0.7, 0.16, 0.8, 0.26], h: 7, z: 30, col: flat('#9c5b45', '#7d4637', '#5a3a30') },
  ]);
}); }
function propTown4(c, x, y, base, r) { withRotSize(1, () => {   // casa elegante con il tetto a mansarda e gli abbaini
  sidewalk(c, x, y, base, r);
  const wall = { l: '#f1e8d6', r: '#d6caB1', t: '#3d4652' }, slate = { l: '#4a5562', r: '#3a4450', t: '#5a6674' };
  drawParts2(c, x, y, base, r, [
    { box: [0.06, 0.08, 0.94, 0.8], h: 18, col: wall, doors: [
      { face: '+v', a: 0.42, b: 0.58, z1: 9, color: '#2f4a3a' }, ...Wn('+v', [0.14, 0.72], 2.5, 8, 0.13), ...Wn('+v', [0.14, 0.43, 0.72], 10.5, 16, 0.13), ...allFaces([0.2, 0.5], 10.5, 16, 0.12),
      { face: '+v', a: 0.06, b: 0.94, z0: 9, z1: 9.8, color: '#ffffff' }] },
    { box: [0.12, 0.14, 0.88, 0.74], h: 8, z: 18, col: slate, doors: [ ...Wn('+v', [0.22, 0.6], 2, 6, 0.14), ...Wn('+u', [0.3], 2, 6, 0.14), ...Wn('-u', [0.3], 2, 6, 0.14), ...Wn('-v', [0.3, 0.6], 2, 6, 0.14) ] },
    { box: [0.2, 0.3, 0.28, 0.38], h: 6, z: 26, col: flat('#c9b9a0', '#a8987f', '#8a7a62') }, { box: [0.7, 0.3, 0.78, 0.38], h: 6, z: 26, col: flat('#c9b9a0', '#a8987f', '#8a7a62') },
  ]);
}); }

// ---------- case medie 2x2: villa con il giardino ----------
const fence = (u0, v0, u1, v1) => ({ box: [u0, v0, u1, v1], h: 2.4, col: flat('#fbfbf8', '#e2e2dc', '#ffffff') });
function propMid1(c, x, y, base, r) {   // villetta americana
  lawn(c, x, y, base, r, 2);
  groundRect(c, x, y, base, [1.4, 1.1, 1.85, 2.0], r, '#cfcac0');
  groundPath(c, x, y, base, r, [[0.75, 2.0], [0.75, 1.42]], 0.16, '#d9d2c2');
  flowerBed(c, x, y, base, r, 0.3, 1.5, 0.1, x); flowerBed(c, x, y, base, r, 1.15, 1.5, 0.1, y);
  const s = AMERICAN_STYLES[0], wall = { l: s.l, r: s.r, t: s.roof }, roof = { rh: 10, back: s.back, roof: s.roof, gable: s.l }, white = flat('#fbfbf8', '#e2e2dc', '#ffffff');
  drawParts2(c, x, y, base, r, [
    { box: [0.2, 0.3, 1.3, 1.12], h: 21, col: wall, roof, doors: [ { face: '+v', a: 0.68, b: 0.82, z1: 9, color: s.door },
      ...Wn('+v', [0.3, 1.0], 2.5, 8, 0.16), ...Wn('+v', [0.3, 0.68, 1.0], 12.5, 18, 0.16), ...allFaces([0.45, 0.8], 2.5, 8, 0.16, [0.4, 0.8, 1.1]), ...allFaces([0.45, 0.8], 12.5, 18, 0.16, [0.4, 0.8, 1.1])] },
    { box: [1.0, 0.42, 1.08, 0.5], h: 8, z: 29, col: flat('#9c5b45', '#7d4637', '#5a3a30') },
    { group: [ { box: [0.2, 1.12, 1.3, 1.38], h: 1.2, col: white }, { box: [0.24, 1.33, 0.28, 1.37], h: 8.5, z: 1.2, col: white }, { box: [1.22, 1.33, 1.26, 1.37], h: 8.5, z: 1.2, col: white },
      { box: [0.2, 1.12, 1.3, 1.4], h: 1.4, z: 9.7, col: flat(s.roof, s.back) } ] },
    { box: [1.38, 0.42, 1.9, 1.1], h: 12, col: wall, roof: { rh: 6, back: s.back, roof: s.roof, gable: s.l }, doors: [ { face: '+v', a: 1.44, b: 1.84, z1: 9, color: '#f2f2ee' }, ...Wn('+u', [0.6], 3, 8), ...Wn('-v', [1.6], 3, 8)] },
    fence(0.05, 1.92, 0.65, 1.95), fence(0.85, 1.92, 1.35, 1.95), fence(0.05, 0.05, 0.08, 1.92), fence(0.05, 0.05, 1.95, 0.08),
    { box: [1.25, 1.82, 1.3, 1.87], h: 4.5, col: flat('#3a5a8a', '#2c466c', '#4a6aa0') },
    partTree(c, x, y, base, 0.3, 1.75, x + 2), partTree(c, x, y, base, 1.75, 0.25, y + 3),
  ]);
}
function propMid2(c, x, y, base, r) {   // villa moderna con la piscina
  lawn(c, x, y, base, r, 2);
  groundRect(c, x, y, base, [0.15, 1.15, 1.35, 1.9], r, '#e8e4da');
  groundRect(c, x, y, base, [0.22, 1.22, 1.28, 1.82], r, '#4fb4e6');
  if (DETAIL) groundLine(c, x, y, base, r, [[0.28, 1.3], [1.22, 1.3]], '#bfe9ff', 0.6);
  groundRect(c, x, y, base, [1.5, 1.1, 1.9, 2.0], r, '#bdb8ad');
  const white = { l: '#fbfbf8', r: '#e0e0da', t: '#d8d8d2' }, dark = { l: '#4a4f57', r: '#3a3e45', t: '#5a6068' };
  drawParts2(c, x, y, base, r, [
    { box: [0.15, 0.2, 1.85, 1.1], h: 11, col: white, doors: [ { face: '+v', a: 0.25, b: 1.3, z0: 1, z1: 10, color: PG }, { face: '+v', a: 1.55, b: 1.8, z1: 9, color: '#5a5a5a' },
      ...allFaces([0.3, 0.6], 2, 9, 0.2, [0.3, 0.9, 1.4])] },
    { box: [0.6, 0.2, 1.85, 0.95], h: 10, z: 11, col: dark, doors: [ { face: '+v', a: 0.7, b: 1.75, z0: 1.5, z1: 8.5, color: PG }, ...allFaces([0.3, 0.6], 2, 8.5, 0.2, [0.8, 1.3])] },
    { box: [0.4, 1.0, 0.6, 1.1], h: 0.8, z: 11, col: flat('#4a4f57', '#3a3e45') },
    { box: [0.3, 1.5, 0.42, 1.6], h: 2.5, col: flat('#ffffff', '#dddddd') }, { box: [0.55, 1.5, 0.67, 1.6], h: 2.5, col: flat('#ffffff', '#dddddd') },
    partTree(c, x, y, base, 1.7, 1.35, x * 2), partTree(c, x, y, base, 0.2, 0.15, y * 2),
    hedge(1.42, 1.92, 1.95, 1.97, 3), hedge(0.03, 1.95, 1.42, 1.98, 3),
  ]);
}
function propMid3(c, x, y, base, r) {   // villa mediterranea con il pergolato, gli ulivi e la piscina
  lawn(c, x, y, base, r, 2, '#9cc066');
  groundRect(c, x, y, base, [0.15, 1.05, 1.3, 1.6], r, '#d9b98a');
  groundRect(c, x, y, base, [1.35, 1.1, 1.9, 1.85], r, '#e8dcc0'); groundRect(c, x, y, base, [1.42, 1.18, 1.83, 1.78], r, '#4fb4e6');
  groundPath(c, x, y, base, r, [[0.7, 2.0], [0.7, 1.6]], 0.14, '#e8dcc0');
  const cream = { l: '#f3e3c3', r: '#d9c6a0', t: '#c45a3a' }, terra = { rh: 8, back: '#9a3f2a', roof: '#c45a3a', gable: '#f3e3c3' }, beam = flat('#8a5a32', '#6e4728', '#9a6a40');
  drawParts2(c, x, y, base, r, [
    { box: [0.15, 0.2, 1.3, 1.05], h: 20, col: cream, roof: terra, doors: [ { face: '+v', a: 0.62, b: 0.8, z1: 9, color: '#3f6b4a' },
      ...Wn('+v', [0.25, 1.0], 2.5, 8, 0.16), ...Wn('+v', [0.25, 0.62, 1.0], 12, 17.5, 0.16), ...allFaces([0.35, 0.7], 2.5, 8, 0.15, [0.3, 0.7, 1.0]), ...allFaces([0.35, 0.7], 12, 17.5, 0.15, [0.3, 0.7, 1.0])] },
    { box: [1.35, 0.3, 1.85, 0.9], h: 11, col: cream, roof: { rh: 5, back: '#9a3f2a', roof: '#c45a3a', gable: '#f3e3c3' }, doors: [ ...Wn('+v', [1.5], 3, 8, 0.2), ...Wn('+u', [0.5], 3, 8, 0.15) ] },
    { group: [ { box: [0.18, 1.52, 0.22, 1.56], h: 9, col: beam }, { box: [1.23, 1.52, 1.27, 1.56], h: 9, col: beam }, { box: [0.7, 1.52, 0.74, 1.56], h: 9, col: beam },
      { box: [0.15, 1.05, 1.3, 1.58], h: 0.8, z: 9, col: flat('#6fa04a', '#557d38', '#7fb85a') } ] },
    partTree(c, x, y, base, 0.25, 1.82, x + 7), partTree(c, x, y, base, 1.75, 0.2, y + 9),
    { box: [1.15, 1.75, 1.25, 1.85], h: 3, col: flat('#c4693f', '#a3532f', '#4f9a44') },
  ]);
}
function propMid4(c, x, y, base, r) {   // cottage inglese di pietra con lo stagno e le siepi
  lawn(c, x, y, base, r, 2, '#6fbd57');
  pond(c, x, y, base, r, 1.5, 1.45, 0.3, 0.24, x);
  groundPath(c, x, y, base, r, [[0.7, 2.0], [0.7, 1.15]], 0.12, '#cfc6b4');
  flowerStrip(c, x, y, base, r, 0.15, 1.2, 0.55, 1.32, x); flowerStrip(c, x, y, base, r, 0.15, 1.45, 0.55, 1.57, y);
  const stone = { l: '#d8d0bf', r: '#b9b09c', t: '#a59c88' }, roof = { rh: 11, back: '#3e4a3a', roof: '#566a4c', gable: '#d8d0bf' };
  drawParts2(c, x, y, base, r, [
    { box: [0.15, 0.2, 1.25, 1.05], h: 18, col: stone, roof, doors: [ { face: '+v', a: 0.62, b: 0.78, z1: 9, color: '#7a2f2f' },
      ...Wn('+v', [0.25, 0.95], 2.5, 8, 0.15), ...Wn('+v', [0.25, 0.95], 11, 16, 0.15), ...allFaces([0.4, 0.75], 2.5, 8, 0.15, [0.3, 0.9]), ...allFaces([0.4, 0.75], 11, 16, 0.15, [0.3, 0.9])] },
    { box: [1.05, 0.3, 1.14, 0.39], h: 8, z: 29, col: flat('#a89c88', '#8a7f6c', '#6a6050') },
    { box: [1.35, 0.3, 1.85, 0.85], h: 10, col: stone, roof: { rh: 6, back: '#3e4a3a', roof: '#566a4c', gable: '#d8d0bf' }, doors: [ ...Wn('+v', [1.5], 3, 7, 0.18) ] },
    hedge(0.03, 1.94, 0.6, 1.98, 4), hedge(0.82, 1.94, 1.97, 1.98, 4), hedge(0.03, 0.05, 0.07, 1.94, 4),
    partTree(c, x, y, base, 0.2, 1.8, x + 3), bench(1.55, 1.85, true),
  ]);
}

// ---------- condomini 3x3 (1 e 3 popolari, 2 e 4 di lusso) ----------
function propCondo3(fn) { return (c, x, y, base, r) => withRotSize(3, () => fn(c, x, y, base, r)); }
const propCondo1 = propCondo3((c, ax, ay, base, r) => {   // palazzo popolare: lungo, panni stesi, parcheggio e giochi
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#7fb85a');
  groundRect(c, ax, ay, base, [0.15, 1.65, 1.9, 2.9], r, '#c9c4b8');
  if (DETAIL) for (let u = 0.3; u < 1.9; u += 0.32) groundLine(c, ax, ay, base, r, [[u, 2.5], [u, 2.88]], '#ffffff', 0.6);
  groundRect(c, ax, ay, base, [2.05, 1.8, 2.85, 2.8], r, '#c9a96a');
  const s = { l: '#e6d9bf', r: '#c7b897', t: '#8d8579' }, doors = [];
  const cols = [0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4];
  const laundry = ['#e94e4e', '#4e8ee9', '#f2d14a', '#ffffff'];
  for (let f = 0; f < 6; f++) { const z = 5.5 + f * 9; doors.push(...Wn('+v', cols, z, z + 4.5, 0.12), ...Wn('-v', cols, z, z + 4.5, 0.12), ...Wn('+u', [0.45, 0.9], z, z + 4.5, 0.12), ...Wn('-u', [0.45, 0.9], z, z + 4.5, 0.12));
    if (f) doors.push({ face: '+v', a: 0.25, b: 2.6, z0: z - 2.2, z1: z - 1, color: '#ddd3bd' }, { face: '+v', a: 0.4 + (f % 3) * 0.6, b: 0.6 + (f % 3) * 0.6, z0: z - 1, z1: z + 0.6, color: laundry[f % 4] }); }
  doors.push({ face: '+v', a: 1.38, b: 1.62, z1: 8, color: '#5a3a22' }, { face: '+v', a: 0.15, b: 2.85, z0: 0, z1: 3, color: '#9a6a50' });
  drawParts2(c, ax, ay, base, r, [
    { box: [0.15, 0.25, 2.85, 1.45], h: 58, col: s, doors },
    { box: [0.4, 0.5, 0.7, 0.8], h: 6, z: 58, col: flat('#d6caa8', '#b8ab8a', '#c9bd9c') }, { box: [2.2, 0.5, 2.5, 0.8], h: 6, z: 58, col: flat('#d6caa8', '#b8ab8a', '#c9bd9c') },
    { box: [1.3, 0.6, 1.5, 0.8], h: 9, z: 58, col: flat('#9a9aa2', '#7a7a82', '#b0b0b8') },   // antenne/ cassone
    sandbox(2.15, 1.95, 2.5, 2.3), swingSet(c, ax, ay, base, 2.15, 2.7, 2.55),
    partTree(c, ax, ay, base, 2.75, 1.65, ax), partTree(c, ax, ay, base, 0.2, 1.55, ay),
  ]);
});
const propCondo2 = propCondo3((c, ax, ay, base, r) => {   // torre di vetro di lusso con la piazza e la fontana
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#e2ded5');
  groundRect(c, ax, ay, base, [0.1, 2.1, 0.9, 2.9], r, '#6fbd57'); groundRect(c, ax, ay, base, [2.1, 2.1, 2.9, 2.9], r, '#6fbd57');
  groundRect(c, ax, ay, base, [0.1, 0.1, 0.6, 2.0], r, '#6fbd57'); groundRect(c, ax, ay, base, [2.4, 0.1, 2.9, 2.0], r, '#6fbd57');
  const glass = { l: '#7fb3d0', r: '#5f93b0', t: '#c8d4dc' }, frame = flat('#e8ecef', '#c8ccd0', '#f4f6f8'), H = 120, doors = [];
  for (let z = 7; z < H - 2; z += 8) for (const f of ['+v', '-v', '+u', '-u']) doors.push({ face: f, a: 0.85, b: 2.15, z0: z, z1: z + 0.8, color: '#eef2f5' });
  doors.push({ face: '+v', a: 1.3, b: 1.7, z1: 7, color: '#3a4a5a' });
  drawParts2(c, ax, ay, base, r, [
    { box: [0.85, 0.5, 2.15, 1.75], h: H, col: glass, doors },
    { box: [1.15, 0.8, 1.85, 1.4], h: 10, z: H, col: frame },
    { box: [1.1, 1.75, 1.9, 1.95], h: 1, z: 8, col: frame },
    fountainPart(c, ax, ay, base, 1.5, 2.45, 0.28, 2),
    partTree(c, ax, ay, base, 0.4, 2.5, ax), partTree(c, ax, ay, base, 2.6, 2.5, ay), partTree(c, ax, ay, base, 0.35, 0.7, ax + 1), partTree(c, ax, ay, base, 2.65, 0.7, ay + 1),
    bench(1.0, 2.5, false), bench(2.0, 2.5, false),
  ]);
});
const propCondo4b = propCondo3((c, ax, ay, base, r) => {   // palazzine popolari di mattoni con le scale antincendio e il campetto
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#c9c2b4');
  groundRect(c, ax, ay, base, [0.9, 1.75, 2.85, 2.85], r, '#b35a3a');   // campetto da basket
  groundLine(c, ax, ay, base, r, [[1.0, 1.85], [2.75, 1.85], [2.75, 2.75], [1.0, 2.75]], '#ffffff', 0.6, true);
  groundLine(c, ax, ay, base, r, [[1.875, 1.85], [1.875, 2.75]], '#ffffff', 0.6);
  const iron = '#2b2b30';
  const block = (u0, u1, col, floors) => { const H = floors * 9 + 3, d = [];
    for (let f = 0; f < floors; f++) { const z = 4.5 + f * 9; d.push(...Wn('+v', [u0 + 0.12, u0 + 0.36, u0 + 0.6], z, z + 5, 0.12), ...Wn('-v', [u0 + 0.12, u0 + 0.36, u0 + 0.6], z, z + 5, 0.12), ...Wn('+u', [0.4, 0.75, 1.1], z, z + 5, 0.12), ...Wn('-u', [0.4, 0.75, 1.1], z, z + 5, 0.12));
      if (f) d.push({ face: '+v', a: u0 + 0.08, b: u0 + 0.5, z0: z - 1.6, z1: z - 0.8, color: iron }, { face: '+v', a: u0 + 0.08 + (f % 2) * 0.35, b: u0 + 0.12 + (f % 2) * 0.35, z0: z - 1, z1: z + 6, color: iron }); }
    d.push({ face: '+v', a: u0 + 0.62, b: u0 + 0.76, z1: 7, color: '#3a2a20' });
    return { box: [u0, 0.2, u1, 1.5], h: H, col, doors: d }; };
  drawParts2(c, ax, ay, base, r, [
    block(0.12, 0.98, { l: '#a9533a', r: '#87412c', t: '#6e3a2c' }, 5), block(1.07, 1.93, { l: '#8f6a55', r: '#735443', t: '#5c4538' }, 6), block(2.02, 2.88, { l: '#b8664a', r: '#965238', t: '#7a4232' }, 5),
    { box: [1.3, 0.5, 1.55, 0.75], h: 8, z: 57, col: flat('#6e5a44', '#5a4836', '#7e6a54') },
    { box: [1.02, 2.25, 1.05, 2.3], h: 11, col: flat('#9aa0a8', '#7d838b') }, { box: [2.7, 2.25, 2.73, 2.3], h: 11, col: flat('#9aa0a8', '#7d838b') },
    partTree(c, ax, ay, base, 0.4, 2.3, ax),
  ]);
});
const propCondo4 = propCondo3((c, ax, ay, base, r) => {   // condominio di lusso a gradoni con i tetti verdi e la piscina
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#6fbd57');
  groundRect(c, ax, ay, base, [0.35, 2.15, 1.75, 2.8], r, '#e8e4da'); groundRect(c, ax, ay, base, [0.42, 2.22, 1.68, 2.72], r, '#4fb4e6');
  groundPath(c, ax, ay, base, r, [[2.2, 3.0], [2.2, 1.9]], 0.18, '#e4ded0');
  const wall = { l: '#f4f2ec', r: '#d8d4ca', t: '#7fb85a' };
  const dd = (n, v1) => { const d = []; for (let f = 0; f < n; f++) { const z = f * 9 + 2.5; d.push(...Wn('+v', [0.3, 0.7, 1.1, 1.5, 1.9, 2.3], z, z + 5.5, 0.22), ...Wn('-v', [0.4, 1.2, 2.0], z, z + 5.5, 0.22), ...Wn('+u', [0.4, 0.9, 1.4].filter(a => a < v1 - 0.25), z, z + 5.5, 0.2), ...Wn('-u', [0.4, 0.9, 1.4].filter(a => a < v1 - 0.25), z, z + 5.5, 0.2)); } return d; };
  drawParts2(c, ax, ay, base, r, [
    { box: [0.2, 0.2, 2.8, 1.85], h: 20, col: wall, doors: [...dd(2, 1.85), { face: '+v', a: 2.08, b: 2.32, z1: 9, color: '#5a3a22' }] },
    { box: [0.2, 0.2, 2.8, 1.35], h: 18, z: 20, col: wall, doors: dd(2, 1.35) },
    { box: [0.2, 0.2, 2.8, 0.85], h: 18, z: 38, col: wall, doors: dd(2, 0.85) },
    hedge(0.3, 1.7, 2.7, 1.78, 4.5), hedge(0.3, 1.2, 2.7, 1.28, 4.5),
    { box: [0.5, 1.45, 0.7, 1.65], h: 7, z: 20, col: flat('#4f9a44', '#3f8a3a') }, { box: [2.2, 0.95, 2.4, 1.15], h: 7, z: 38, col: flat('#4f9a44', '#3f8a3a') },
    { box: [0.5, 1.95, 0.62, 2.05], h: 2.5, col: flat('#ffffff', '#dddddd') }, { box: [0.8, 1.95, 0.92, 2.05], h: 2.5, col: flat('#ffffff', '#dddddd') },
    partTree(c, ax, ay, base, 2.65, 2.3, ax), partTree(c, ax, ay, base, 2.65, 2.75, ay + 2),
  ]);
});
