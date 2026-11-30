// PROPOSTA (non ancora nel gioco): varianti delle case. Si carica sopra il gioco solo per fare le foto
// (tools/dev/house-proposal.js). Se l'utente le approva, queste funzioni vanno in city.js.
const PROP_GLASS = '#9fd3e8';
const W1 = (face, list, z0, z1, w = 0.1) => winRow(face, list, z0, z1, w, PROP_GLASS);
const plain = (l, r, t) => ({ l, r, t: t || l, plain: true });

// ---- casa piccola (1x1) ----
function propSmallBungalow(c, x, y, base, r) { withRotSize(1, () => {   // bungalow di legno con la veranda
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#79c25e');
  groundPath(c, x, y, base, r, [[0.5, 1.0], [0.5, 0.78]], 0.12, '#d9cba8');
  const wood = { l: '#b9814f', r: '#96643c', t: '#7a5033' };
  drawParts2(c, x, y, base, r, [
    { box: [0.14, 0.2, 0.86, 0.62], h: 11, col: wood, roof: { rh: 5, back: '#4c5a3a', roof: '#64764a', gable: '#b9814f' }, doors: [
      { face: '+v', a: 0.44, b: 0.56, z1: 8, color: '#4a3020' }, ...W1('+v', [0.2, 0.68], 3, 7.5, 0.12), ...W1('-v', [0.25, 0.6], 3, 7.5), ...W1('+u', [0.32], 3, 7.5), ...W1('-u', [0.32], 3, 7.5)] },
    { group: [ { box: [0.14, 0.62, 0.86, 0.8], h: 1.2, col: plain('#a0703f', '#80582f', '#b98552') },
      { box: [0.16, 0.76, 0.19, 0.79], h: 7, z: 1.2, col: plain('#a0703f', '#80582f') }, { box: [0.81, 0.76, 0.84, 0.79], h: 7, z: 1.2, col: plain('#a0703f', '#80582f') },
      { box: [0.14, 0.62, 0.86, 0.81], h: 1.2, z: 8.2, col: plain('#64764a', '#4c5a3a') } ] },
    { box: [0.62, 0.82, 0.74, 0.9], h: 2, col: plain('#7a5033', '#5e3e28') },   // panca
    partTree(c, x, y, base, 0.86, 0.14, x + y),
  ]);
}); }
function propSmallBrick(c, x, y, base, r) { withRotSize(1, () => {   // casetta di mattoni rossi con l'orto
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#79c25e');
  flowerStrip(c, x, y, base, r, 0.62, 0.66, 0.94, 0.74, x); flowerStrip(c, x, y, base, r, 0.62, 0.82, 0.94, 0.9, y);
  groundPath(c, x, y, base, r, [[0.32, 1.0], [0.32, 0.66]], 0.1, '#cfc6b4');
  const brick = { l: '#b9573c', r: '#94432e', t: '#7e3a2a' };
  drawParts2(c, x, y, base, r, [
    { box: [0.1, 0.16, 0.56, 0.64], h: 12, col: brick, roof: { rh: 9, back: '#2f3540', roof: '#454d5a', gable: '#b9573c' }, doors: [
      { face: '+v', a: 0.27, b: 0.37, z1: 8, color: '#2f5f8b' }, ...W1('+v', [0.42], 3, 7.5), ...W1('-v', [0.2, 0.4], 3, 7.5), ...W1('+u', [0.25, 0.45], 3, 7.5), ...W1('-u', [0.25, 0.45], 3, 7.5)] },
    { box: [0.4, 0.24, 0.47, 0.31], h: 6, z: 19, col: plain('#9c5b45', '#7d4637', '#5a3a30') },
    { box: [0.62, 0.2, 0.8, 0.4], h: 6, col: plain('#9a7a55', '#7d6244', '#6b5a44'), roof: { rh: 3, back: '#6b5a44', roof: '#8a7356', gable: '#9a7a55' } },   // casetta degli attrezzi
  ]);
}); }
function propSmallChalet(c, x, y, base, r) { withRotSize(1, () => {   // chalet di legno con il tetto ripido
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#79c25e');
  groundPath(c, x, y, base, r, [[0.45, 1.0], [0.45, 0.72]], 0.12, '#d0c4ac');
  const stone = plain('#a8a49a', '#8b877e', '#bdb9ae');
  drawParts2(c, x, y, base, r, [
    { box: [0.2, 0.2, 0.72, 0.72], h: 4, col: stone },
    { box: [0.2, 0.2, 0.72, 0.72], h: 9, z: 4, col: { l: '#c48a52', r: '#a06c3c', t: '#8a5a32' }, roof: { rh: 15, back: '#5a2f26', roof: '#7a3d30', gable: '#c48a52', cross: true }, doors: [
      { face: '+v', a: 0.4, b: 0.5, z0: 0, z1: 7, color: '#4a3020' }, ...W1('+v', [0.25, 0.56], 2, 6.5), ...W1('+u', [0.3, 0.52], 2, 6.5), ...W1('-u', [0.3, 0.52], 2, 6.5), ...W1('-v', [0.3, 0.52], 2, 6.5)] },
    { box: [0.76, 0.3, 0.92, 0.6], h: 6, col: plain('#8a5a32', '#6e4728', '#9a6a40') },   // legnaia
    partTree(c, x, y, base, 0.14, 0.86, x * 3 + y), partTree(c, x, y, base, 0.86, 0.14, x + y * 5),
  ]);
}); }

// ---- casa media (1x1) ----
function propMidModern(c, x, y, base, r) { withRotSize(1, () => {   // villa moderna con la piscina
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#72c05c');
  groundRect(c, x, y, base, [0.08, 0.64, 0.6, 0.92], r, '#e8e4da');
  groundRect(c, x, y, base, [0.12, 0.68, 0.56, 0.88], r, '#4fb4e6');   // piscina
  if (DETAIL) groundLine(c, x, y, base, r, [[0.16, 0.72], [0.52, 0.72]], '#bfe9ff', 0.6);
  const white = { l: '#fbfbf8', r: '#e0e0da', t: '#d8d8d2' }, dark = { l: '#4a4f57', r: '#3a3e45', t: '#5a6068' };
  drawParts2(c, x, y, base, r, [
    { box: [0.1, 0.14, 0.86, 0.58], h: 10, col: white, doors: [ { face: '+v', a: 0.14, b: 0.62, z0: 1, z1: 9, color: PROP_GLASS }, { face: '+v', a: 0.7, b: 0.78, z1: 8, color: '#5a4a3a' },
      ...W1('+u', [0.2, 0.4], 2, 8, 0.14), ...W1('-u', [0.2, 0.4], 2, 8, 0.14), ...W1('-v', [0.2, 0.5], 2, 8, 0.18)] },
    { box: [0.3, 0.14, 0.86, 0.5], h: 9, z: 10, col: dark, doors: [ { face: '+v', a: 0.36, b: 0.8, z0: 1.5, z1: 7.5, color: PROP_GLASS }, ...W1('+u', [0.2], 2, 7.5, 0.2), ...W1('-u', [0.2], 2, 7.5, 0.2), ...W1('-v', [0.4, 0.6], 2, 7.5, 0.14)] },
    { box: [0.66, 0.6, 0.74, 0.68], h: 3, col: plain('#ffffff', '#dddddd') },   // lettino
    partTree(c, x, y, base, 0.88, 0.14, x * 2 + y),
  ]);
}); }
function propMidMediterranean(c, x, y, base, r) { withRotSize(1, () => {   // villa mediterranea con il pergolato
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#8fbf5a');
  groundRect(c, x, y, base, [0.1, 0.62, 0.7, 0.9], r, '#d9b98a');   // terrazza di cotto
  groundPath(c, x, y, base, r, [[0.82, 1.0], [0.82, 0.6]], 0.1, '#e8dcc0');
  const cream = { l: '#f3e3c3', r: '#d9c6a0', t: '#c45a3a' }, terra = { rh: 6, back: '#9a3f2a', roof: '#c45a3a', gable: '#f3e3c3' };
  const beam = plain('#8a5a32', '#6e4728', '#9a6a40');
  drawParts2(c, x, y, base, r, [
    { box: [0.1, 0.12, 0.74, 0.6], h: 19, col: cream, roof: terra, doors: [
      { face: '+v', a: 0.3, b: 0.42, z1: 8, color: '#3f6b4a' }, ...W1('+v', [0.14, 0.52], 2.5, 7.5), ...W1('+v', [0.14, 0.32, 0.52], 11.5, 16.5),
      ...W1('-v', [0.2, 0.5], 2.5, 7.5), ...W1('-v', [0.2, 0.5], 11.5, 16.5), ...W1('+u', [0.25], 2.5, 7.5), ...W1('+u', [0.25], 11.5, 16.5), ...W1('-u', [0.25], 2.5, 7.5), ...W1('-u', [0.25], 11.5, 16.5)] },
    { group: [ { box: [0.12, 0.84, 0.15, 0.87], h: 8, col: beam }, { box: [0.66, 0.84, 0.69, 0.87], h: 8, col: beam },
      { box: [0.1, 0.6, 0.72, 0.88], h: 0.8, z: 8, col: plain('#6fa04a', '#557d38', '#7fb85a') } ] },   // pergolato con la vite
    partTree(c, x, y, base, 0.88, 0.12, x + y * 7),
  ]);
}); }
function propMidCottage(c, x, y, base, r) { withRotSize(1, () => {   // cottage inglese di pietra con le siepi
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#6fbd57');
  groundPath(c, x, y, base, r, [[0.4, 1.0], [0.4, 0.62]], 0.1, '#cfc6b4');
  flowerBed(c, x, y, base, r, 0.18, 0.78, 0.08, x); flowerBed(c, x, y, base, r, 0.64, 0.78, 0.08, y);
  const stone = { l: '#d8d0bf', r: '#b9b09c', t: '#a59c88' };
  drawParts2(c, x, y, base, r, [
    { box: [0.08, 0.14, 0.72, 0.6], h: 17, col: stone, roof: { rh: 10, back: '#3e4a3a', roof: '#566a4c', gable: '#d8d0bf' }, doors: [
      { face: '+v', a: 0.35, b: 0.45, z1: 8, color: '#7a2f2f' }, ...W1('+v', [0.14, 0.55], 2.5, 7.5), ...W1('+v', [0.14, 0.55], 10.5, 15),
      ...W1('-v', [0.2, 0.45], 2.5, 7.5), ...W1('+u', [0.25], 2.5, 7.5), ...W1('+u', [0.25], 10.5, 15), ...W1('-u', [0.25], 2.5, 7.5)] },
    { box: [0.58, 0.2, 0.65, 0.27], h: 7, z: 26, col: plain('#a89c88', '#8a7f6c', '#6a6050') },
    { box: [0.74, 0.3, 0.94, 0.56], h: 9, col: stone, roof: { rh: 5, back: '#3e4a3a', roof: '#566a4c', gable: '#d8d0bf' }, doors: [ ...W1('+v', [0.78], 2.5, 6.5) ] },
    hedge(0.03, 0.93, 0.34, 0.97, 4), hedge(0.46, 0.93, 0.97, 0.97, 4),
  ]);
}); }

// ---- condominio (2x2) ----
function propCondoTower(c, ax, ay, base, r) {   // torre moderna di vetro con la piazza
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#d9d5cc');
  groundRect(c, ax, ay, base, [0.1, 1.5, 0.7, 1.9], r, '#6fbd57'); groundRect(c, ax, ay, base, [1.3, 1.5, 1.9, 1.9], r, '#6fbd57');
  const glassC = { l: '#7fb3d0', r: '#5f93b0', t: '#c8d4dc' }, frame = plain('#e8ecef', '#c8ccd0', '#f4f6f8');
  const H = 84, doors = [];
  for (let z = 6; z < H - 2; z += 8) for (const f of ['+v', '-v', '+u', '-u']) doors.push({ face: f, a: 0.3, b: 1.7, z0: z, z1: z + 0.8, color: '#e8ecef' });
  doors.push({ face: '+v', a: 0.8, b: 1.2, z1: 6, color: '#3a4a5a' });
  drawParts2(c, ax, ay, base, r, [
    { box: [0.3, 0.3, 1.7, 1.4], h: H, col: glassC, doors },
    { box: [0.6, 0.5, 1.2, 1.0], h: 8, z: H, col: frame },
    { box: [0.7, 1.4, 1.3, 1.55], h: 1, z: 7, col: frame },
    partTree(c, ax, ay, base, 0.4, 1.7, ax + ay), partTree(c, ax, ay, base, 1.6, 1.7, ax * 3 + ay),
    bench(1.0, 1.75, true),
  ]);
}
function propCondoBrick(c, ax, ay, base, r) {   // palazzine di mattoni stile New York con le scale antincendio
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#cfc8bb');
  const brick = { l: '#a9533a', r: '#87412c', t: '#6e3a2c' }, brick2 = { l: '#8f6a55', r: '#735443', t: '#5c4538' };
  const iron = '#2b2b30';
  const block = (u0, u1, col, floors) => {
    const doors = [], H = floors * 9 + 3;
    for (let f = 0; f < floors; f++) { const z0 = 3 + f * 9 + 1.5; for (const fc of ['+v', '-v']) doors.push(...winRow(fc, [u0 + 0.12, u0 + 0.32, u0 + 0.52], z0, z0 + 5, 0.11, PROP_GLASS)); for (const fc of ['+u', '-u']) doors.push(...winRow(fc, [0.4, 0.7, 1.0], z0, z0 + 5, 0.11, PROP_GLASS));
      if (f > 0) doors.push({ face: '+v', a: u0 + 0.1, b: u0 + 0.45, z0: z0 - 1.5, z1: z0 - 0.7, color: iron }); }
    doors.push({ face: '+v', a: u0 + 0.62, b: u0 + 0.74, z1: 7, color: '#3a2a20' });
    return { box: [u0, 0.3, u1, 1.3], h: H, col, doors, after(b, top) { if (DETAIL) { const P = (u, v, z) => iso(ax, ay, u, v, z); } } };
  };
  drawParts2(c, ax, ay, base, r, [
    block(0.12, 0.98, brick, 5), block(1.02, 1.88, brick2, 6),
    { box: [0.3, 0.5, 0.5, 0.7], h: 7, z: 48, col: plain('#6e5a44', '#5a4836', '#7e6a54') },   // cisterna dell'acqua sul tetto
    partTree(c, ax, ay, base, 0.4, 1.65, ax), partTree(c, ax, ay, base, 1.5, 1.65, ay),
  ]);
}
function propCondoTerraces(c, ax, ay, base, r) {   // condominio a gradoni con i tetti verdi
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#6fbd57');
  groundRect(c, ax, ay, base, [0.88, 1.5, 1.12, 2.0], r, '#e4ded0');
  const wall = { l: '#f1efe9', r: '#d4d0c6', t: '#7fb85a' }, doorsOf = (u0, u1, z0, n) => { const d = []; for (let f = 0; f < n; f++) { const z = z0 + f * 9 + 2; d.push(...winRow('+v', [u0 + 0.1, u0 + 0.4, u0 + 0.7, u0 + 1.0, u0 + 1.3].filter(a => a < u1 - 0.1), z, z + 5, 0.18, PROP_GLASS)); d.push(...winRow('+u', [0.3, 0.6], z, z + 5, 0.16, PROP_GLASS)); d.push(...winRow('-u', [0.3, 0.6], z, z + 5, 0.16, PROP_GLASS)); d.push(...winRow('-v', [u0 + 0.2, u0 + 0.7, u0 + 1.2].filter(a => a < u1 - 0.1), z, z + 5, 0.18, PROP_GLASS)); } return d; };
  drawParts2(c, ax, ay, base, r, [
    { box: [0.12, 0.12, 1.88, 1.45], h: 20, col: wall, doors: [...doorsOf(0.12, 1.88, 0, 2), { face: '+v', a: 0.92, b: 1.08, z1: 8, color: '#5a3a22' }] },
    { box: [0.12, 0.12, 1.88, 1.05], h: 18, z: 20, col: wall, doors: doorsOf(0.12, 1.88, 0, 2) },
    { box: [0.12, 0.12, 1.88, 0.68], h: 18, z: 38, col: wall, doors: doorsOf(0.12, 1.88, 0, 2) },
    { box: [0.3, 1.2, 0.5, 1.4], h: 6, z: 20, col: plain('#4f9a44', '#3f8a3a') }, { box: [1.4, 0.8, 1.6, 1.0], h: 6, z: 38, col: plain('#4f9a44', '#3f8a3a') },   // piante sulle terrazze
    partTree(c, ax, ay, base, 0.35, 1.72, ax + 3), partTree(c, ax, ay, base, 1.65, 1.72, ay + 5),
  ]);
}
