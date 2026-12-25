// ---------- Servizi: vigili del fuoco, ospedale, cimitero (richiesta dell'utente del 02/12) ----------
// Disegni nello stesso stile degli altri edifici (drawParts2: pezzi ordinati, porte e finestre su tutte
// le facce, così girandoli non si vede mai una facciata vuota).

const SV_GLASS = '#9fc4e0';
const svWin = (face, list, z0, z1, w = 0.14, color = SV_GLASS) => list.map(a => ({ face, a, b: a + w, z0, z1, color }));
// faccia che, girata di r, guarda verso lo schermo (+u o +v dopo la rotazione)
function svSeen(face, r) {
  const onU = face[1] === 'u', sg = face[0] === '-' ? -1 : 1, n = rotVec(onU ? sg : 0, onU ? 0 : sg, r);
  return (n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0);
}

// Vigili del fuoco 2x2: caserma di mattoni rossi con tre portoni, torre per asciugare le manichette,
// piazzale con il camion pronto a partire
function drawFireStation(c, ax, ay, base, r) {
  const brick = { l: '#c8443a', r: '#a3352d', t: '#8a3a33' };
  const stone = { l: '#efe9dd', r: '#d3ccbd', t: '#e2dccf', plain: true };
  groundRect(c, ax, ay, base, [0.08, 1.22, 1.92, 1.96], r, '#8d8f94');                 // piazzale
  groundLine(c, ax, ay, base, r, [[0.14, 1.9], [1.86, 1.9]], '#f2d23c', 0.8);          // linea gialla davanti
  for (const u of [0.62, 1.04]) groundLine(c, ax, ay, base, r, [[u, 1.26], [u, 1.86]], '#e8e8e8', 0.6);
  const fwd = rotVec(0, 1, r);
  const door = a => ({ face: '+v', a, b: a + 0.34, z1: 11, color: '#e9e5dc' });   // portone a rulli chiaro
  drawParts2(c, ax, ay, base, r, [
    { box: [0.12, 0.16, 1.42, 1.22], h: 18, col: brick, doors: [
      door(0.2), door(0.62), door(1.04),
      { face: '+v', a: 0.14, b: 1.4, z0: 12.5, z1: 15, color: '#f4f0e6' },        // fascia chiara sopra i portoni
      ...svWin('-v', [0.25, 0.55, 0.85, 1.15], 5, 10), ...svWin('-v', [0.25, 0.55, 0.85, 1.15], 12.5, 16),
      ...svWin('+u', [0.3, 0.6, 0.9], 5, 10), ...svWin('+u', [0.3, 0.6, 0.9], 12.5, 16),
      ...svWin('-u', [0.3, 0.6, 0.9], 5, 10), ...svWin('-u', [0.3, 0.6, 0.9], 12.5, 16),
    ] },
    { box: [0.1, 0.14, 1.44, 1.24], h: 1.5, z: 18, col: stone },                       // cornicione
    // torre delle manichette con le feritoie e il tetto a punta
    { group: [
      { box: [1.48, 0.2, 1.86, 0.62], h: 36, col: brick, doors: [
        ...svWin('+v', [1.6], 8, 13, 0.12), ...svWin('+v', [1.6], 18, 23, 0.12), ...svWin('+v', [1.6], 28, 33, 0.12),
        ...svWin('-v', [1.6], 18, 23, 0.12), ...svWin('-v', [1.6], 28, 33, 0.12),
        ...svWin('+u', [0.35], 18, 23, 0.12), ...svWin('+u', [0.35], 28, 33, 0.12),
        ...svWin('-u', [0.35], 18, 23, 0.12), ...svWin('-u', [0.35], 28, 33, 0.12),
        { face: '+v', a: 1.56, b: 1.78, z1: 7, color: '#5a3d2b' },
      ] },
      { box: [1.46, 0.18, 1.88, 0.64], h: 1.5, z: 36, col: stone, after(bx, top) {   // tetto a piramide
        const cu = (bx[0] + bx[2]) / 2, cv = (bx[1] + bx[3]) / 2, tip = iso(ax, ay, cu, cv, top + 8 / STEP);
        const q = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[2], bx[3]], [bx[0], bx[3]]].map(([u, v]) => iso(ax, ay, u, v, top));
        poly(c, [q[3], q[2], tip], '#7d3a33'); poly(c, [q[2], q[1], tip], '#5e2a25'); poly(c, [q[0], q[3], tip], '#8a4038');
        if (DETAIL) { aline(c, q[3], tip, '#000', 0.3); aline(c, q[2], tip, '#000', 0.3); aline(c, q[1], tip, '#000', 0.3); }
      } },
    ] },
    // sirena sul tetto
    { box: [0.62, 0.5, 0.78, 0.66], h: 3, z: 19.5, col: { l: '#d8dce2', r: '#b4bac2', t: '#eef0f3', plain: true }, after(bx, top) {
      if (!DETAIL) return;
      const p = iso(ax, ay, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, top);
      c.fillStyle = '#e8463c'; c.beginPath(); c.arc(p[0], p[1] - 1, 1.3, 0, Math.PI * 2); c.fill();
    } },
    // camion dei pompieri parcheggiato davanti al primo portone, con il muso verso la strada
    { box: [0.22, 1.3, 0.52, 1.86], h: 11, draw(b) {
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2;
      drawVehicle(c, { kind: 'fire', calm: true, pos: { mx, my, h: base }, pts: [[mx, my], [mx + fwd[0], my + fwd[1]]], seg: 0 });
    } },
    // idrante rosso
    { box: [1.7, 1.78, 1.78, 1.86], h: 3, col: { l: '#e0463c', r: '#b8362e', t: '#f06a60', plain: true } },
  ]);
}

// Caserma grande 3x3 (04/12, richiesta dell'utente: il disegno della 2x2 portato a 3x3): rimessa di mattoni con
// quattro portoni, torre delle manichette, palazzina degli uffici con la bandiera, piazzale con due camion e
// il castello per le esercitazioni. La 2x2 dei salvataggi di prima (`b.small`) resta con `drawFireStation`.
function drawFireStationBig(c, ax, ay, base, r) { withRotSize(3, () => drawFireStation3(c, ax, ay, base, r)); }
function drawFireStation3(c, ax, ay, base, r) {
  const brick = { l: '#c8443a', r: '#a3352d', t: '#8a3a33' };
  const stone = { l: '#efe9dd', r: '#d3ccbd', t: '#e2dccf', plain: true };
  const steel = { l: '#d8dce2', r: '#b4bac2', t: '#eef0f3', plain: true };
  const red = { l: '#e0463c', r: '#b8362e', t: '#f06a60', plain: true };
  groundRect(c, ax, ay, base, [0.06, 1.62, 2.94, 2.96], r, '#8d8f94');                 // piazzale
  groundLine(c, ax, ay, base, r, [[0.12, 2.9], [2.88, 2.9]], '#f2d23c', 0.8);          // linea gialla davanti
  for (const u of [0.62, 1.1, 1.58]) groundLine(c, ax, ay, base, r, [[u, 1.66], [u, 2.4]], '#e8e8e8', 0.6);
  groundRect(c, ax, ay, base, [2.2, 1.95, 2.9, 2.6], r, '#b04a3a');                    // campo delle esercitazioni (rosso)
  const fwd = rotVec(0, 1, r);
  const door = a => ({ face: '+v', a, b: a + 0.38, z1: 12, color: '#e9e5dc' });
  const truck = (u0, u1) => ({ box: [u0, 1.72, u1, 2.36], h: 11, draw(b) {
    const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2;
    drawVehicle(c, { kind: 'fire', calm: true, pos: { mx, my, h: base }, pts: [[mx, my], [mx + fwd[0], my + fwd[1]]], seg: 0 });
  } });
  drawParts2(c, ax, ay, base, r, [
    // rimessa con quattro portoni
    { box: [0.12, 0.18, 2.02, 1.6], h: 20, col: brick, doors: [
      door(0.2), door(0.66), door(1.12), door(1.58),
      { face: '+v', a: 0.14, b: 2.0, z0: 13.5, z1: 16.5, color: '#f4f0e6' },
      ...svWin('-v', [0.25, 0.6, 0.95, 1.3, 1.65], 5, 10), ...svWin('-v', [0.25, 0.6, 0.95, 1.3, 1.65], 13, 17),
      ...svWin('-u', [0.35, 0.75, 1.15], 5, 10), ...svWin('-u', [0.35, 0.75, 1.15], 13, 17),
      ...svWin('+u', [0.35, 0.75, 1.15], 13, 17),
    ], after(bx, top) {   // numeri sopra i portoni
      if (!DETAIL) return;
      const onV = (u, z) => iso(ax, ay, ...rotUV(u, 1.6, r), z);
      const n = rotVec(0, 1, r); if (!((n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0))) return;
      c.fillStyle = '#c8443a';
      for (const a of [0.39, 0.85, 1.31, 1.77]) { const q = onV(a, base + 14.5 / STEP); c.fillRect(q[0] - 0.8, q[1] - 1.2, 1.6, 1.6); }
    } },
    { box: [0.1, 0.16, 2.04, 1.62], h: 1.5, z: 20, col: stone },
    // palazzina degli uffici con la bandiera
    { box: [2.14, 0.9, 2.86, 1.58], h: 16, col: { l: '#efe7d6', r: '#cfc5b0', t: '#9aa1a8' }, doors: [
      { face: '+v', a: 2.38, b: 2.6, z1: 8, color: '#5a3d2b' }, ...svWin('+v', [2.2, 2.66], 3, 8, 0.12), ...svWin('+v', [2.22, 2.44, 2.66], 10, 14, 0.12),
      ...svWin('+u', [1.0, 1.3], 3, 8, 0.12), ...svWin('+u', [1.0, 1.3], 10, 14, 0.12), ...svWin('-v', [2.25, 2.55], 10, 14, 0.12),
      { face: '+v', a: 2.14, b: 2.86, z0: 14.5, z1: 16, color: '#c8443a' }, { face: '+u', a: 0.9, b: 1.58, z0: 14.5, z1: 16, color: '#c8443a' },
    ] },
    { group: [
      { box: [2.8, 1.5, 2.82, 1.52], h: 14, z: 16, col: steel },
      { box: [2.8, 1.52, 2.82, 1.72], h: 4, z: 26, col: red },
    ] },
    // torre delle manichette con il tetto a punta
    { group: [
      { box: [2.2, 0.2, 2.72, 0.76], h: 44, col: brick, doors: [
        ...svWin('+v', [2.38], 10, 15, 0.14), ...svWin('+v', [2.38], 22, 27, 0.14), ...svWin('+v', [2.38], 34, 39, 0.14),
        ...svWin('-v', [2.38], 22, 27, 0.14), ...svWin('-v', [2.38], 34, 39, 0.14),
        ...svWin('+u', [0.41], 22, 27, 0.14), ...svWin('+u', [0.41], 34, 39, 0.14),
        ...svWin('-u', [0.41], 22, 27, 0.14), ...svWin('-u', [0.41], 34, 39, 0.14),
        { face: '+v', a: 2.34, b: 2.58, z1: 7, color: '#5a3d2b' },
      ] },
      { box: [2.18, 0.18, 2.74, 0.78], h: 1.5, z: 44, col: stone, after(bx, top) {
        const cu = (bx[0] + bx[2]) / 2, cv = (bx[1] + bx[3]) / 2, tip = iso(ax, ay, cu, cv, top + 10 / STEP);
        const q = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[2], bx[3]], [bx[0], bx[3]]].map(([u, v]) => iso(ax, ay, u, v, top));
        poly(c, [q[3], q[2], tip], '#7d3a33'); poly(c, [q[2], q[1], tip], '#5e2a25'); poly(c, [q[0], q[3], tip], '#8a4038');
        if (DETAIL) { aline(c, q[3], tip, '#000', 0.3); aline(c, q[2], tip, '#000', 0.3); aline(c, q[1], tip, '#000', 0.3); }
      } },
    ] },
    // sirena e luci sul tetto della rimessa
    { box: [0.9, 0.7, 1.06, 0.86], h: 3, z: 21.5, col: steel, after(bx, top) {
      if (!DETAIL) return;
      const p = iso(ax, ay, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, top);
      c.fillStyle = '#e8463c'; c.beginPath(); c.arc(p[0], p[1] - 1, 1.4, 0, Math.PI * 2); c.fill();
    } },
    // torre delle esercitazioni: cemento con le finestre aperte su tutti i lati e il bordo rosso in cima
    { box: [2.32, 2.06, 2.76, 2.5], h: 26, col: { l: '#b9b4aa', r: '#9a958c', t: '#a8a39a' }, doors: [
      ...['+v', '-v', '+u', '-u'].flatMap(f => { const o = f[1] === 'v' ? 2.32 : 2.06; return [4, 12, 20].map(z => ({ face: f, a: o + 0.12, b: o + 0.32, z0: z, z1: z + 4.5, color: '#3a3a3a' })); }),
      ...['+v', '-v'].map(f => ({ face: f, a: 2.32, b: 2.76, z0: 24.5, z1: 26, color: '#c8443a' })),
      ...['+u', '-u'].map(f => ({ face: f, a: 2.06, b: 2.5, z0: 24.5, z1: 26, color: '#c8443a' })),
    ] },
    truck(0.24, 0.54), truck(0.7, 1.0),
    { box: [1.9, 2.74, 1.98, 2.82], h: 3, col: red },                                     // idrante
    partTree(c, ax, ay, base, 0.25, 2.72, 3), partTree(c, ax, ay, base, 2.78, 2.8, 8),
  ]);
}

// Presidio dei pompieri 1x1 (04/12, richiesta dell'utente: quello piccolo e conveniente per l'inizio; rifatto lo stesso
// giorno: "il tetto supera la torre e l'entrata è strana, con un camion dentro"): rimessa aperta davanti (due muri
// di mattoni e il tetto con l'insegna) con il camion VERO dentro (`drawVehicle`), dietro la palazzina con la torretta
// della sirena; ogni blocco con il suo tetto in un gruppo, così il tetto non passa sopra la torre
function drawFireSmall(c, x, y, base, r) { withRotSize(1, () => drawFireSmall1(c, x, y, base, r)); }
function drawFireSmall1(c, x, y, base, r) {
  const brick = { l: '#c8443a', r: '#a3352d', t: '#8a3a33' };
  const stone = { l: '#efe9dd', r: '#d3ccbd', t: '#e2dccf', plain: true };
  const red = { l: '#e0463c', r: '#b8362e', t: '#f06a60', plain: true };
  const fwd = rotVec(0, 1, r);
  groundRect(c, x, y, base, [0.04, 0.34, 0.96, 0.98], r, '#8d8f94');                   // piazzale davanti e pavimento della rimessa
  groundLine(c, x, y, base, r, [[0.16, 0.94], [0.6, 0.94]], '#f2d23c', 0.6);
  const pyramid = (bx, top, h) => {
    const cu = (bx[0] + bx[2]) / 2, cv = (bx[1] + bx[3]) / 2, tip = iso(x, y, cu, cv, top + h / STEP);
    const q = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[2], bx[3]], [bx[0], bx[3]]].map(([u, v]) => iso(x, y, u, v, top));
    poly(c, [q[3], q[2], tip], '#7d3a33'); poly(c, [q[2], q[1], tip], '#5e2a25'); poly(c, [q[0], q[3], tip], '#8a4038');
  };
  drawParts2(c, x, y, base, r, [
    // palazzina dietro (spogliatoio e ufficio) con il suo cornicione
    { group: [
      { box: [0.08, 0.08, 0.68, 0.34], h: 17, col: brick, doors: [
        ...svWin('-v', [0.16, 0.42], 5, 10, 0.12), ...svWin('-v', [0.16, 0.42], 12, 15.5, 0.12),
        ...svWin('-u', [0.13], 5, 10, 0.1), ...svWin('-u', [0.13], 12, 15.5, 0.1),
        ...svWin('+v', [0.16, 0.42], 13.5, 16, 0.12),
      ] },
      { box: [0.07, 0.07, 0.69, 0.35], h: 1.2, z: 17, col: stone },
    ] },
    // torretta della sirena: blocco a parte accanto alla palazzina, con il tetto a punta
    { group: [
      { box: [0.7, 0.08, 0.92, 0.34], h: 28, col: brick, doors: [
        ...['+v', '-v'].flatMap(f => svWin(f, [0.76], 14, 18, 0.1)), ...['+v', '-v'].flatMap(f => svWin(f, [0.76], 21, 25, 0.1)),
        ...['+u', '-u'].flatMap(f => svWin(f, [0.16], 14, 18, 0.1)), ...['+u', '-u'].flatMap(f => svWin(f, [0.16], 21, 25, 0.1)),
        { face: '+v', a: 0.75, b: 0.87, z1: 7, color: '#5a3d2b' },
      ] },
      { box: [0.69, 0.07, 0.93, 0.35], h: 1, z: 28, col: stone, after(bx, top) { pyramid(bx, top, 7); } },
    ] },
    // rimessa aperta davanti: due muri, il tetto con la fascia bianca e la scritta, la luce rossa
    { box: [0.08, 0.36, 0.14, 0.8], h: 15, col: brick, doors: [...svWin('-u', [0.48], 5, 10, 0.16)] },
    { box: [0.62, 0.36, 0.68, 0.8], h: 15, col: brick, doors: [...svWin('+u', [0.48], 5, 10, 0.16)] },
    { box: [0.06, 0.34, 0.7, 0.82], h: 2.2, z: 15, col: { l: '#f4f0e6', r: '#d8d2c4', t: '#c9c3b6', plain: true }, after(bx, top) {
      if (!DETAIL) return;
      const n = rotVec(0, 1, r); if (!((n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0))) return;
      const P = (u, z) => iso(x, y, ...rotUV(u, 0.82, r), z);
      c.fillStyle = '#c8443a';
      for (let k = 0; k < 5; k++) { const q = P(0.2 + k * 0.07, base + 16.1 / STEP); c.fillRect(q[0] - 0.7, q[1] - 0.9, 1.4, 1.4); }   // scritta rossa
      const l = P(0.62, base + 17.4 / STEP); c.fillStyle = '#ff4a3c'; c.beginPath(); c.arc(l[0], l[1], 1.1, 0, Math.PI * 2); c.fill();   // luce rossa
    } },
    // il camion dentro la rimessa, con il muso verso l'uscita
    { box: [0.22, 0.44, 0.54, 0.98], h: 11, draw(b) {   // il muso esce un po' dalla rimessa
      const mx = x + (b[0] + b[2]) / 2, my = y + (b[1] + b[3]) / 2;
      drawVehicle(c, { kind: 'fire', calm: true, pos: { mx, my, h: base }, pts: [[mx, my], [mx + fwd[0], my + fwd[1]]], seg: 0 });
    } },
    { box: [0.8, 0.82, 0.87, 0.89], h: 3, col: red },                                    // idrante
  ]);
}

// Clinica 1x1 (04/12, richiesta dell'utente: l'ospedale piccolo): palazzina bianca di due piani con la fascia verde
// acqua, la croce rossa sulla facciata e sul tetto, pensilina dell'entrata, aiuola e panchina
function drawClinic(c, x, y, base, r) { withRotSize(1, () => drawClinic1(c, x, y, base, r)); }
function drawClinic1(c, x, y, base, r) {
  const white = { l: '#f4f6f8', r: '#d5dbe2', t: '#b9c1ca' };
  const teal = '#3aa3a0', glass = '#8fc3e0';
  groundRect(c, x, y, base, [0.04, 0.04, 0.96, 0.96], r, '#5ead49');
  groundRect(c, x, y, base, [0.36, 0.66, 0.66, 0.98], r, '#cfc8ba');                   // vialetto
  const seen = f => { const sg = f[0] === '-' ? -1 : 1, n = rotVec(f[1] === 'u' ? sg : 0, f[1] === 'v' ? sg : 0, r); return (n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0); };
  const cross = (face, cu, cv, z, k) => {   // croce rossa dipinta sulla faccia
    const P = face === '+v' ? (du, dz) => iso(x, y, ...rotUV(cu + du, cv, r), base + (z + dz) / STEP)
      : (du, dz) => iso(x, y, ...rotUV(cu, cv + du, r), base + (z + dz) / STEP);
    const sq = (u0, u1, z0, z1, col) => poly(c, [P(u0, z0), P(u1, z0), P(u1, z1), P(u0, z1)], col);
    sq(-0.07 * k, 0.07 * k, -2.6 * k, 2.6 * k, '#ffffff');
    sq(-0.025 * k, 0.025 * k, -1.9 * k, 1.9 * k, '#e0342c'); sq(-0.06 * k, 0.06 * k, -0.7 * k, 0.7 * k, '#e0342c');
  };
  drawParts2(c, x, y, base, r, [
    { box: [0.1, 0.1, 0.9, 0.66], h: 20, col: white, doors: [
      { face: '+v', a: 0.4, b: 0.62, z1: 7.5, color: glass },
      ...svWin('+v', [0.14, 0.7], 3, 7, 0.14, glass), ...svWin('+v', [0.14, 0.42, 0.7], 11, 16, 0.14, glass),
      ...svWin('-v', [0.18, 0.44, 0.7], 3, 7, 0.12, glass), ...svWin('-v', [0.18, 0.44, 0.7], 11, 16, 0.12, glass),
      ...svWin('+u', [0.18, 0.42], 3, 7, 0.12, glass), ...svWin('+u', [0.18, 0.42], 11, 16, 0.12, glass),
      ...svWin('-u', [0.18, 0.42], 3, 7, 0.12, glass), ...svWin('-u', [0.18, 0.42], 11, 16, 0.12, glass),
      ...['+v', '-v'].map(f => ({ face: f, a: 0.1, b: 0.9, z0: 8.5, z1: 10, color: teal })),
      ...['+u', '-u'].map(f => ({ face: f, a: 0.1, b: 0.66, z0: 8.5, z1: 10, color: teal })),
    ], after(bx, top) {
      if (!DETAIL) return;
      if (seen('+u')) cross('+u', 0.9, 0.38, 13.5, 0.8);
      else if (seen('-u')) cross('+u', 0.1, 0.38, 13.5, 0.8);
    } },
    { box: [0.08, 0.08, 0.92, 0.68], h: 1, z: 20, col: { l: '#e8ecf0', r: '#c8ced6', t: '#dfe4ea', plain: true }, after(bx, top) {
      if (!DETAIL) return;
      const p = iso(x, y, ...rotUV(0.5, 0.38, r), top);   // croce rossa sul tetto (dopo la lastra, prima la copriva)
      c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(p[0], p[1], 3.5, 2.0, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e0342c'; c.fillRect(p[0] - 2.2, p[1] - 0.5, 4.4, 1.0); c.fillRect(p[0] - 0.7, p[1] - 1.45, 1.4, 2.9);
      // condizionatore e pannello solare disegnati qui, sopra la lastra (08/12: come pezzi a parte a volte la lastra li copriva)
      agSet(c, x, y, base, r);
      oilPrism(0.1, 0.32, 0.22, 0.44, 21, 23.5, '#d6d9dc', '#e4e6e8');
      const fan = agP(0.16, 0.38, 23.5); c.strokeStyle = '#5b6068'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(fan[0], fan[1], 1.1, 0.55, 0, 0, Math.PI * 2); c.stroke();
      oilPrism(0.78, 0.28, 0.9, 0.48, 21, 22.2, '#2f4a7a', '#3f63a3');
      const a = agP(0.84, 0.28, 22.2), b = agP(0.84, 0.48, 22.2); aline(c, a, b, '#ffffff', 0.4, 0.4);
    } },
    // pensilina dell'entrata con due pilastri
    { group: [
      { box: [0.38, 0.8, 0.41, 0.83], h: 8, col: { l: '#d8dce2', r: '#b4bac2', t: '#eef0f3', plain: true } },
      { box: [0.61, 0.8, 0.64, 0.83], h: 8, col: { l: '#d8dce2', r: '#b4bac2', t: '#eef0f3', plain: true } },
      { box: [0.34, 0.66, 0.68, 0.86], h: 1.2, z: 8, col: { l: teal, r: '#2f8582', t: '#4fb8b5', plain: true } },
    ] },
    { box: [0.08, 0.72, 0.3, 0.92], h: 1.8, col: { l: '#4f9a3e', r: '#3f7f32', t: '#e86a9a', plain: true } },   // aiuola fiorita
    bench(0.78, 0.84, true),
    // lampione (08/12, più dettagli)
    agLampAt(c, x, y, base, r, 0.9, 0.94),
  ]);
}
function agLampAt(c, x, y, base, r, u, v) { return { box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: 12, draw() {
  const P = h => iso(x, y, ...rotUV(u, v, r), base + h / STEP); const a = P(0), b = P(12);
  c.strokeStyle = '#3a3f47'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
  c.fillStyle = '#ffe9a0'; c.fillRect(b[0] - 1, b[1] - 0.6, 2, 1.2);
} }; }

// Ospedale 3x3: palazzo bianco di quattro piani con la fascia verde acqua e l'eliporto sul tetto,
// ala bassa con il pronto soccorso e l'ambulanza, pensilina dell'entrata, parcheggio e alberi
function drawHospitalOld(c, ax, ay, base, r) { withRotSize(3, () => drawHospital3(c, ax, ay, base, r)); }   // 3x3 dei salvataggi di prima (b.small)
function drawHospital3(c, ax, ay, base, r) {
  const white = { l: '#f4f6f8', r: '#d5dbe2', t: '#b9c1ca' };
  const teal = '#3aa3a0', glass = '#8fc3e0';
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#5ead49');                  // prato
  groundRect(c, ax, ay, base, [0.1, 2.12, 1.22, 2.92], r, '#5d6066');                   // parcheggio
  for (const u of [0.38, 0.66, 0.94]) groundLine(c, ax, ay, base, r, [[u, 2.16], [u, 2.5]], '#e8e8e8', 0.6);
  groundRect(c, ax, ay, base, [1.3, 1.9, 1.7, 2.96], r, '#d8d4ca');                     // vialetto all'entrata
  groundRect(c, ax, ay, base, [1.98, 1.95, 2.9, 2.92], r, '#7a7d83');                   // piazzale del pronto soccorso
  groundLine(c, ax, ay, base, r, [[2.02, 2.88], [2.86, 2.88]], '#e84a3c', 0.9);
  const fwd = rotVec(0, 1, r);
  const floors = [[5, 10], [14, 19], [23, 28], [32, 37]];
  const rows = (face, list) => floors.flatMap(([a, b]) => winRow(face, list, a, b, 0.14, glass));
  const car = (u, v, col) => ({ box: [u - 0.08, v - 0.14, u + 0.08, v + 0.14], h: 8, draw(b) {
    const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2, pc = parkedCar(ax, ay, Math.round(u * 50 + v * 7));   // cambiano come negli altri parcheggi
    if (!pc) return;
    drawVehicle(c, { kind: 'car', color: pc.color, model: pc.model, pos: { mx, my, h: base }, pts: [[mx, my], [mx + fwd[0], my + fwd[1]]], seg: 0 });
  } });
  drawParts2(c, ax, ay, base, r, [
    // palazzo principale
    { box: [0.22, 0.2, 2.0, 1.72], h: 42, col: white, doors: [
      ...rows('+v', [0.35, 0.62, 0.89, 1.5, 1.77]), { face: '+v', a: 1.18, b: 1.4, z1: 9, color: '#2f5f7a' },
      { face: '+v', a: 1.18, b: 1.4, z0: 12, z1: 38, color: '#b8dcef' },               // vetrata delle scale
      ...rows('-v', [0.35, 0.62, 0.89, 1.16, 1.43, 1.7]),
      ...rows('+u', [0.35, 0.62, 0.89, 1.16, 1.43]), ...rows('-u', [0.35, 0.62, 0.89, 1.16, 1.43]),
      { face: '+v', a: 0.22, b: 2.0, z0: 39, z1: 41.5, color: teal }, { face: '-v', a: 0.22, b: 2.0, z0: 39, z1: 41.5, color: teal },
      { face: '+u', a: 0.2, b: 1.72, z0: 39, z1: 41.5, color: teal }, { face: '-u', a: 0.2, b: 1.72, z0: 39, z1: 41.5, color: teal },
    ], after(bx, top) {   // eliporto sul tetto: cerchio con la H
      if (!DETAIL) return;
      const cu = (bx[0] + bx[2]) / 2, cv = (bx[1] + bx[3]) / 2, P = (du, dv) => iso(ax, ay, cu + du, cv + dv, top);
      const ring = []; for (let k = 0; k < 24; k++) { const t = k / 24 * Math.PI * 2; ring.push(P(Math.cos(t) * 0.42, Math.sin(t) * 0.42)); }
      poly(c, ring, '#5f646b');
      c.strokeStyle = '#f2d23c'; c.lineWidth = 0.8; c.beginPath(); ring.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke();
      const q = P(0, 0), [a, b2, cc, d] = [[-3, -2.6], [-3, 2.6], [3, -2.6], [3, 2.6]].map(([x, y]) => [q[0] + x, q[1] + y]);   // la H dritta sullo schermo
      c.strokeStyle = '#ffffff'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b2[0], b2[1]); c.moveTo(cc[0], cc[1]); c.lineTo(d[0], d[1]);
      c.moveTo((a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2); c.lineTo((cc[0] + d[0]) / 2, (cc[1] + d[1]) / 2); c.stroke();
    } },
    // insegna con la croce rossa in cima alla facciata
    { box: [0.5, 1.66, 0.9, 1.74], h: 8, z: 42, col: { l: '#ffffff', r: '#e6e9ee', t: '#ffffff', plain: true }, after(bx, top) {
      if (!DETAIL) return;
      const p = iso(ax, ay, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, top - 4 / STEP);
      c.fillStyle = '#e03a3a'; c.fillRect(p[0] - 1, p[1] - 3, 2, 6); c.fillRect(p[0] - 3, p[1] - 1, 6, 2);
    } },
    // ala bassa del pronto soccorso con il portone
    { box: [2.0, 0.4, 2.85, 1.85], h: 18, col: white, doors: [
      { face: '+v', a: 2.15, b: 2.7, z1: 10, color: '#d8dde4' }, { face: '+v', a: 2.0, b: 2.85, z0: 11, z1: 14, color: '#e03a3a' },
      ...svWin('-v', [2.15, 2.45], 5, 10, 0.18, glass), ...svWin('-v', [2.15, 2.45], 12, 16, 0.18, glass),
      ...svWin('+u', [0.6, 0.95, 1.3, 1.6], 5, 10, 0.16, glass), ...svWin('+u', [0.6, 0.95, 1.3, 1.6], 12, 16, 0.16, glass),
      ...svWin('-u', [0.6, 0.95, 1.3, 1.6], 12, 16, 0.16, glass),
    ] },
    // pensilina dell'entrata con due pilastri
    { group: [
      { box: [1.12, 1.95, 1.17, 2.0], h: 9, col: { l: '#e6e9ee', r: '#c3c9d1', t: '#ffffff', plain: true } },
      { box: [1.43, 1.95, 1.48, 2.0], h: 9, col: { l: '#e6e9ee', r: '#c3c9d1', t: '#ffffff', plain: true } },
      { box: [1.08, 1.72, 1.52, 2.04], h: 2, z: 9, col: { l: teal, r: shade(teal, -0.2), t: shade(teal, 0.15), plain: true } },
    ] },
    // ambulanza davanti al pronto soccorso
    { box: [2.3, 2.15, 2.58, 2.72], h: 11, draw(b) {
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2;
      drawVehicle(c, { kind: 'ambulance', calm: true, pos: { mx, my, h: base }, pts: [[mx, my], [mx + fwd[0], my + fwd[1]]], seg: 0 });
    } },
    car(0.24, 2.7, '#3f6fd9'), car(0.8, 2.7, '#e8c23a'), car(1.08, 2.7, '#8a8f96'),
    partTree(c, ax, ay, base, 0.3, 1.92, 3), partTree(c, ax, ay, base, 2.72, 0.2, 8),
  ]);
}

// Cimitero 3x4: muro di pietra con il cancello, viale di ghiaia fino alla cappella, file di lapidi
// e croci, cipressi lungo il muro, due panchine
function drawCemetery(c, ax, ay, base, r) { withRotRect(3, 4, () => drawCemetery34(c, ax, ay, base, r)); }
function drawCemetery34(c, ax, ay, base, r) {
  const wallC = { l: '#cfc8b8', r: '#aba493', t: '#e2dccd' };
  const stoneC = { l: '#c9c9c4', r: '#a3a39e', t: '#dcdcd6', plain: true };
  const darkC = { l: '#8f9196', r: '#6f7176', t: '#a6a8ad', plain: true };
  const gravel = '#d6cdb6';
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 3.96], r, '#5f9e4f');                  // prato
  groundRect(c, ax, ay, base, [1.32, 0.9, 1.68, 3.96], r, gravel);                      // viale dal cancello alla cappella
  groundRect(c, ax, ay, base, [0.18, 2.32, 2.82, 2.56], r, gravel);                     // viale di traverso
  groundRect(c, ax, ay, base, [0.95, 0.85, 2.05, 1.02], r, gravel);                     // sagrato
  // lapidi: file a sinistra e a destra del viale; ogni tanto una croce o una tomba più grande
  const graves = [];
  const rowsV = [1.25, 1.62, 1.98, 2.82, 3.18, 3.54];
  const cols = [[0.32, 0.6, 0.88, 1.12], [1.88, 2.12, 2.4, 2.68]];
  for (const v of rowsV) for (const side of cols) for (const u of side) {
    const k = hash(Math.round(u * 10), Math.round(v * 10), 17);
    if (k < 0.12) continue;                                                             // posto vuoto
    // tumulo d'erba scura davanti alla lapide
    graves.push({ box: [u - 0.07, v + 0.02, u + 0.07, v + 0.2], h: 0.8, col: { l: '#4f8a40', r: '#3f7233', t: '#58974a', plain: true }, after(bx, top) {
      if (!DETAIL || k < 0.55) return;
      const p = iso(ax, ay, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, top);   // fiori
      c.fillStyle = k > 0.8 ? '#e84a6a' : '#f2d23c'; c.fillRect(p[0] - 0.8, p[1] - 0.6, 1.6, 1.1);
    } });
    if (k > 0.86) graves.push({ group: [                                                 // croce
      { box: [u - 0.015, v - 0.03, u + 0.015, v], h: 7, col: darkC },
      { box: [u - 0.06, v - 0.03, u + 0.06, v], h: 1.3, z: 4.2, col: darkC },
    ] });
    else graves.push({ box: [u - 0.06, v - 0.03, u + 0.06, v], h: k > 0.5 ? 4.5 : 3.6, col: k > 0.7 ? darkC : stoneC });
  }
  const cypress = (u, v) => ({ box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 20, draw(b) {   // cipresso: fuso verde scuro
    const p = iso(ax, ay, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, base);
    if (DETAIL) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0], p[1] + 0.5, 3, 1.3, 0, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#5a3d2b'; c.fillRect(p[0] - 0.5, p[1] - 3, 1, 3);
    c.fillStyle = '#2f5a2c'; c.beginPath(); c.moveTo(p[0], p[1] - 24); c.quadraticCurveTo(p[0] + 4, p[1] - 12, p[0] + 2.4, p[1] - 2.5);
    c.lineTo(p[0] - 2.4, p[1] - 2.5); c.quadraticCurveTo(p[0] - 4, p[1] - 12, p[0], p[1] - 24); c.fill();
    c.fillStyle = '#3f7a39'; c.beginPath(); c.moveTo(p[0], p[1] - 23); c.quadraticCurveTo(p[0] - 3.6, p[1] - 12, p[0] - 2.2, p[1] - 3); c.lineTo(p[0], p[1] - 3); c.fill();
  } });
  const W = 0.08;
  drawParts2(c, ax, ay, base, r, [
    // muro di cinta (davanti con l'apertura del cancello)
    { box: [0.04, 0.04, 2.96, 0.04 + W], h: 5, col: wallC },
    { box: [0.04, 0.04 + W, 0.04 + W, 3.96], h: 5, col: wallC },
    { box: [2.96 - W, 0.04 + W, 2.96, 3.96], h: 5, col: wallC },
    { box: [0.04 + W, 3.96 - W, 1.28, 3.96], h: 5, col: wallC },
    { box: [1.72, 3.96 - W, 2.96 - W, 3.96], h: 5, col: wallC },
    // cancello: due pilastri con il cappello e le sbarre di ferro
    { group: [
      { box: [1.2, 3.86, 1.32, 3.98], h: 10, col: wallC }, { box: [1.68, 3.86, 1.8, 3.98], h: 10, col: wallC },
      { box: [1.18, 3.84, 1.34, 4.0], h: 1.3, z: 10, col: stoneC }, { box: [1.66, 3.84, 1.82, 4.0], h: 1.3, z: 10, col: stoneC },
      { box: [1.32, 3.9, 1.68, 3.94], h: 8, col: { l: '#2b2b30', r: '#1f1f24', t: '#3a3a42', plain: true }, after(bx, top) {
        if (!DETAIL) return;   // sbarre: righe chiare sul ferro
        for (let k = 1; k < 7; k++) { const u = bx[0] + (bx[2] - bx[0]) * k / 7; aline(c, iso(ax, ay, u, bx[3], top - 7.5 / STEP), iso(ax, ay, u, bx[3], top), '#6a6a74', 0.4); }
      } },
    ] },
    // cappella in fondo al viale: muri chiari, tetto di coppi, porta e rosone, croce sul colmo
    { box: [1.0, 0.24, 2.0, 0.86], h: 15, col: { l: '#efe7d6', r: '#d4cab4', t: '#e2dac8' },
      roof: { rh: 9, back: '#8a3f2e', roof: '#a9533c', gable: '#efe7d6', cross: true }, doors: [
        { face: '+v', a: 1.38, b: 1.62, z1: 9, color: '#5a3d2b' },
        { face: '+v', a: 1.44, b: 1.56, z0: 10.5, z1: 13.5, color: '#c9a44a' },
        ...svWin('+u', [0.4, 0.62], 5, 11, 0.08, '#c9a44a'), ...svWin('-u', [0.4, 0.62], 5, 11, 0.08, '#c9a44a'),
        { face: '-v', a: 1.44, b: 1.56, z0: 6, z1: 11, color: '#c9a44a' },
      ] },
    { group: [   // croce sul colmo, sopra la facciata
      { box: [1.48, 0.8, 1.52, 0.84], h: 7, z: 24, col: darkC },
      { box: [1.43, 0.8, 1.57, 0.84], h: 1.2, z: 28, col: darkC },
    ] },
    ...graves,
    cypress(0.25, 0.3), cypress(0.25, 0.75), cypress(2.75, 0.3), cypress(2.75, 0.75),
    cypress(0.25, 3.7), cypress(2.75, 3.7),
    bench(0.85, 2.7, true), bench(2.15, 2.7, true),
  ]);
}

// ================= Regole (richiesta dell'utente del 02/12) =================
// INCENDI: ogni tanto (non sempre, come i ladri) un edificio prende fuoco (b.fire). Brucia (fiamme, fumo,
// colori bruciati) e non lavora; se c'è una caserma dei vigili del fuoco con personale entro FIRE.radius
// parte il camion con la sirena, arriva, spegne in FIRE.fight secondi e torna. Senza pompieri l'edificio
// continua a bruciare e ogni FIRE.spreadEvery secondi il fuoco può passare agli edifici attaccati.
// SALUTE: ogni tanto qualcuno sta male in una casa (h.sick): l'ospedale più vicino (entro HEALTH.radius)
// manda l'ambulanza che lo porta in ospedale. Se nessuno arriva in tempo (HEALTH.wait) muore; ogni tanto
// muore anche in ospedale o di vecchiaia. Per ogni morto il cimitero (con personale e posto) manda il carro
// funebre, che lo porta al cimitero (c.buried). Senza cimitero la città è meno felice.
const FIRE = { minPop: 30, every: 45, perResident: 0.002, max: 0.5, stationCut: 0.5, radius: 22, fight: 7, spreadEvery: 30,
  spreadChance: 0.3, trucks: 2, truckSpeed: 2.0, happyNear: 2, happyNone: -6, happyOwn: -25, happyBurning: -8, burnRadius: 4, damage: 150,
  burnOut: 300, repair: 0.25,
  weaken: 0.8, safe: 900 };   // 0.68.1: il fuoco perde forza a ogni passaggio (spreadChance x weaken^passaggi) e un edificio appena bruciato non riprende fuoco per safe s (prima un incendio senza pompieri girava per il quartiere per sempre)
    // senza pompieri dopo burnOut s il fuoco si spegne da solo e si paga la riparazione (parte del costo)
const HEALTH = { minPop: 20, every: 30, perResident: 0.0035, max: 0.6, radius: 26, wait: 80, dieInHospital: 0.08,
  oldAge: 0.0008, ambSpeed: 2.0, happy: 3, noHospital: -8, pickup: 3, ambulances: 3 };
const CEMETERY = { cap: 300, minPop: 120, noCemetery: -6, hearseSpeed: 1.1, pickup: 3 };
// edifici dei servizi, grandi e piccoli (04/12, richiesta dell'utente: presidio dei pompieri e clinica 1x1 per
// l'inizio, caserma 3x3 e ospedale per dopo): type = fuoco/salute, radius = tile coperti, out = veicoli fuori insieme
const SVC = {
  fireStation: { type: 'fire', radius: FIRE.radius, out: 3 },
  fireSmall:   { type: 'fire', radius: 12, out: 1 },
  hospital:    { type: 'health', radius: HEALTH.radius, out: HEALTH.ambulances },
  clinic:      { type: 'health', radius: 12, out: 1 },
};
const svcRadius = s => SVC[s.kind] ? SVC[s.kind].radius : 0;
const isFireSt = b => !!SVC[b.kind] && SVC[b.kind].type === 'fire';
const isHealthSt = b => !!SVC[b.kind] && SVC[b.kind].type === 'health';
Object.assign(HAPPY_LABELS, { fireSafety: 'Vigili del fuoco', fire: 'Incendio', health: 'Ospedale', cemetery: 'Cimitero' });

function svcState() {
  if (!game.svc || game.svc.map !== game.map) game.svc = { map: game.map, fireT: FIRE.every, sickT: HEALTH.every, fires: 0, put: 0, healed: 0, deaths: 0, buried: 0, spreadT: FIRE.spreadEvery };
  return game.svc;
}
// distanza tra un servizio e un edificio: dal tile più vicino dell'edificio, come la zona colorata (07/12,
// segnalazione dell'utente: prima si misurava solo dal tile d'angolo dietro, e un magazzino 2x2 dentro la
// zona per metà non riceveva i pompieri)
function svcDist(s, b) {
  return distHome(s, b);   // tra i tile più vicini dei due (0.68.0: stesso numero di prima, senza provare ogni tile)
}
// i servizi di quel tipo ('fire' o 'health') che arrivano fin lì (ognuno con il suo raggio), dal più vicino
function svcList(type, b, ok = () => true) {
  const out = [];
  for (const s of game.buildings.values()) {
    const D = SVC[s.kind];
    if (!D || D.type !== type || !(s.workers > 0) || !ok(s)) continue;
    const d = svcDist(s, b);
    if (d <= D.radius) out.push([d, s]);
  }
  return out.sort((a, c) => a[0] - c[0]).map(e => e[1]);
}
function svcNearest(type, b, ok) { return svcList(type, b, ok)[0] || null; }
// manda il veicolo dal primo servizio che ci arriva davvero per strada (prima si provava solo il più vicino:
// se lui non era collegato non partiva nessuno). Restituisce 'ok', 'busy' (tutti fuori), 'noRoad' o 'none'.
function svcDispatch(type, b, vkind, trip) {
  const all = svcList(type, b);
  if (!all.length) return 'none';
  const more = type === 'health' && typeof medAmbulances === 'function' ? medAmbulances() : 0;   // università di medicina: un'ambulanza in più (healthedu.js)
  const free = all.filter(s => svcOut(vkind, s) < SVC[s.kind].out + more);
  for (const s of free) if (trip(s)) return 'ok';
  return free.length ? 'noRoad' : 'busy';
}
function fireStationFor(b, ok) { return svcNearest('fire', b, ok); }
function svcOut(kind, s) { let n = 0; for (const v of vehicles) if (v.kind === kind && v.from === s.id) n++; return n; }
function hospitalFor(b) { return svcNearest('health', b); }
// dove portare chi muore: il più vicino tra i cimiteri con posto e i crematori (0.65.0: prima il primo cimitero della lista)
function cemeteryFree(at) {
  let best = null, bd = Infinity;
  for (const s of game.buildings.values()) {
    if (!(s.workers > 0) || !(s.kind === 'crematorium' || (s.kind === 'cemetery' && (s.buried || 0) < CEMETERY.cap))) continue;
    const d = at ? distHome(s, at) : 0;
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
// il carro funebre è arrivato: al cimitero un posto in meno, al crematorio niente posti (healthedu.js)
function funeralDone(c, n = 1) {
  if (!c) return;
  if (c.kind === 'crematorium') { c.cremated = (c.cremated || 0) + n; c._burn = (game.simT || 0) + (typeof HEDU !== 'undefined' ? HEDU.cremSmoke : 40); }
  else c.buried = (c.buried || 0) + n;
  svcState().buried += n;
}
// un veicolo di servizio va da `from` a `to`; all'arrivo resta fermo `stay` secondi (spegne, carica il malato...),
// poi chiama done() e torna indietro (se si può). Restituisce false se non c'è strada.
// fail = il veicolo non arriva (strada tolta per sempre): senza, vale done (21/12: prima il camion dei pompieri che
// spariva per una strada tolta "spegneva" l'incendio e il malato risultava curato senza ambulanza)
function svcTrip(kind, from, to, speed, stay, onArrive, done, extra = {}, fail) {
  const go = findRoute(accessTiles(from), accessTiles(to));
  if (!go) return false;
  spawnVehicle(Object.assign({ kind, from: from.id, tiles: go, pts: routePoints(go, false), speed,
    arrive() {
      if (onArrive) onArrive();
      const st = game.buildings.get(from.id), back = st && findRoute(go.slice(-1), accessTiles(st));
      if (!back) { if (done) done(); return; }
      spawnVehicle(Object.assign({ kind, from: from.id, tiles: back, pts: routePoints(back, false), speed: speed * 0.75, calm: true,
        hold: stay, onHold: () => { if (done) done(); }, arrive() {}, cancel() {} }, extra));
    },
    cancel() { if (fail) fail(); else if (done) done(); } }, extra));
  return go;   // il percorso (vero = partito): serve per sapere quanto ci mette
}
// secondi di strada di un veicolo di servizio sul percorso (velocità del veicolo x velocità della strada)
function svcRouteTime(go, speed) {
  const pts = routePoints(go, false);
  let t = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; t += Math.hypot(b[0] - a[0], b[1] - a[1]) / (speed * ((a[3] || 1) + (b[3] || 1)) / 2 * WX_DRIVE); }
  return t;
}

// ---- incendi ----
function canBurn(b) { return !BUILDINGS[b.kind].infra && !isFireSt(b) && !BUILDINGS[b.kind].water && b.kind !== 'cemetery' && b.kind !== 'waterWell'; }   // il pozzo non brucia (20/12: un pozzo in fiamme lasciava mezza città senz'acqua per 5 minuti)
// bruciato da poco: per un po' non riprende fuoco
function burntLately(b) { return b._burnt != null && (game.simT || 0) - b._burnt < FIRE.safe && (game.simT || 0) >= b._burnt; }
function igniteBuilding(b, why) {
  if (b.fire || !canBurn(b)) return;
  b.fire = { t: 0 };
  svcState().fires++;
  const r = sendFireTruck(b);
  toast(r === 'ok' || r === 'busy' ? TR('Incendio a {name}: arrivano i vigili del fuoco.', { name: buildingLabel(b) })
    : r === 'noRoad' ? TR('Incendio a {name}! I vigili del fuoco non ci arrivano: manca una strada che colleghi la caserma all\'entrata.', { name: buildingLabel(b) })
    : fireStationsAll(b).length ? TR('Incendio a {name}, fuori dalla zona dei vigili del fuoco! Apri l\'edificio e chiamali: arrivano da lontano.', { name: buildingLabel(b) })
    : TR('Incendio a {name}! Senza vigili del fuoco vicini il fuoco si allarga agli edifici accanto.', { name: buildingLabel(b) }));
}
// camion dei pompieri dalla caserma st all'edificio b: arriva, spegne e torna; b.fire.eta = quando arriva (tempo di gioco)
function fireTrip(st, b) {
  const go = svcTrip('fire', st, b, FIRE.truckSpeed, FIRE.fight, () => { b._fighting = FIRE.fight; if (b.fire) b.fire.eta = null; }, () => {
    b._truck = false; b._fighting = 0;
    if (!game.buildings.get(b.id) || !b.fire) return;
    b.fire = null; b._burnt = game.simT || 0; svcState().put++;
    toast(TR('I vigili del fuoco hanno spento l\'incendio a {name}.', { name: buildingLabel(b) }), null, 'ok');
    game.dirty = true; requestDraw();
  }, {}, () => { b._truck = false; b._fighting = 0; if (b.fire) b.fire.eta = null; });   // non arriva: l'incendio resta e si richiama un camion
  if (go && b.fire) { b.fire.eta = (game.simT || 0) + svcRouteTime(go, FIRE.truckSpeed); b.fire.from = st.id; }
  return go;
}
function sendFireTruck(b) {
  if (!b.fire || b._truck) return 'ok';
  // in automatico solo le caserme che coprono la zona (al massimo SVC.out camion fuori per caserma; se la più vicina
  // non è collegata prova le altre)
  const r = svcDispatch('fire', b, 'fire', st => fireTrip(st, b));
  if (r === 'ok') b._truck = true;
  b.fire.noRoad = r === 'noRoad';   // per il pannello
  return r;
}
// Chiamata a mano (10/12, richiesta dell'utente): se nessuna caserma copre la zona, dal pannello dell'edificio che
// brucia si chiamano i pompieri della caserma più vicina che ci arriva per strada, anche lontana. Non è automatico:
// il camion fa tutta la strada e intanto il fuoco può passare agli edifici accanto.
function fireStationsAll(b) {
  return [...game.buildings.values()].filter(s => isFireSt(s) && s.workers > 0).sort((a, c) => svcDist(a, b) - svcDist(c, b));
}
function sendFireTruckFar(b) {
  if (!b.fire || b._truck) return 'ok';
  const all = fireStationsAll(b);
  if (!all.length) return 'none';
  const free = all.filter(s => svcOut('fire', s) < SVC[s.kind].out);
  if (!free.length) return 'busy';
  for (const s of free) if (fireTrip(s, b)) { b._truck = true; b.fire.noRoad = false; b.fire.far = true; return 'ok'; }
  b.fire.noRoad = true;
  return 'noRoad';
}
// stima per il pannello: da quale caserma partirebbe e quanti secondi di strada (ricalcolata al massimo ogni 2 s)
function fireCallGuess(b) {
  const now = performance.now();
  if (b._fcg && now - b._fcg.at < 2000) return b._fcg;
  let g = { at: now, st: null, t: 0, why: 'none' };
  const all = fireStationsAll(b);
  if (all.length) {
    g.why = 'noRoad';
    const free = all.filter(s => svcOut('fire', s) < SVC[s.kind].out);
    if (!free.length) g.why = 'busy';
    for (const s of free) { const go = findRoute(accessTiles(s), accessTiles(b)); if (go) { g = { at: now, st: s, t: svcRouteTime(go, FIRE.truckSpeed), why: 'ok' }; break; } }
  }
  b._fcg = g;
  return g;
}
// riga nel pannello dell'edificio che brucia: chi sta arrivando, o il pulsante per chiamare i pompieri da lontano
function fireCallSection(box, b) {
  const row = el('div', 'pnote pfire'), txt = el('div'), btn = el('button', 'pupgrade', TR('🚒 Chiama i vigili del fuoco'));
  btn.addEventListener('click', () => {
    const r = sendFireTruckFar(b);
    b._fcg = null;
    if (r === 'ok') toast(TR('I vigili del fuoco sono partiti ({name}): arrivano tra circa {s} s.', { name: buildingLabel(game.buildings.get(b.fire.from)), s: Math.max(1, Math.round(b.fire.eta - (game.simT || 0))) }));
    else if (r === 'busy') toast(TR('Tutti i camion dei pompieri sono già fuori: riprova tra poco.'));
    else if (r === 'noRoad') toast(TR('Nessuna caserma ci arriva per strada: collega l\'entrata con una strada.'));
    else toast(TR('In città non c\'è nessuna caserma dei vigili del fuoco con i pompieri al lavoro.'));
    upd();
  });
  const upd = () => {
    if (!b.fire) { row.hidden = true; return; }
    row.hidden = false;
    let t, show = false;
    if (b._fighting > 0) t = TR('🚒 I vigili del fuoco stanno spegnendo l\'incendio.');
    else if (b._truck) {
      const s = b.fire.eta != null ? Math.max(0, Math.ceil(b.fire.eta - (game.simT || 0))) : null;
      t = s != null ? TR('🚒 I vigili del fuoco stanno arrivando: circa {s} s.', { s }) : TR('🚒 I vigili del fuoco stanno arrivando.');
    } else if (svcList('fire', b).length) t = TR('Una caserma copre questa zona: il camion parte da solo appena ce n\'è uno libero.');
    else {
      const g = fireCallGuess(b);
      show = g.why === 'ok';
      t = g.why === 'ok' ? TR('Nessuna caserma copre questa zona. Puoi chiamare lo stesso i pompieri ({name}): fanno tutta la strada (circa {s} s) e intanto il fuoco può passare agli edifici accanto.', { name: buildingLabel(g.st), s: Math.max(1, Math.round(g.t)) })
        : g.why === 'busy' ? TR('Nessuna caserma copre questa zona e tutti i camion sono fuori: riprova tra poco.')
        : g.why === 'noRoad' ? TR('Nessuna caserma copre questa zona e nessuna ci arriva per strada.')
        : TR('Nessuna caserma copre questa zona: costruisci i vigili del fuoco (servizi pubblici).');
    }
    if (txt.textContent !== t) txt.textContent = t;
    btn.hidden = !show;
  };
  row.append(txt, btn);
  upd(); panelLive.push(upd);
  box.appendChild(row);
}
function fireTick(dt) {
  const S = svcState();
  const burning = [];
  for (const b of game.buildings.values()) if (b.fire) {
    b.fire.t += dt; burning.push(b);
    if (b._fighting > 0) b._fighting -= dt;
  }
  // nessuno arriva: dopo FIRE.burnOut s il fuoco si spegne da solo, l'edificio torna a lavorare ma la riparazione costa
  // (0.18.0: prima bruciava per sempre e restava fermo se la caserma non aveva pompieri)
  for (const b of burning) if (!b._truck && b.fire.t >= FIRE.burnOut) {
    const cost = Math.min(Math.max(0, Math.floor(game.money)), Math.round(buildingCost(b) * FIRE.repair));
    b.fire = null; b._burnt = game.simT || 0; svcState().put++;
    if (cost) { game.money -= cost; noteMoney('fires', -cost); }
    toast(TR('L\'incendio a {name} si è spento da solo: la riparazione costa {m}. Con i vigili del fuoco vicini non succede.', { name: buildingLabel(b), m: money(cost) }));
    game.dirty = true; requestDraw(); updateHud();
  }
  // pompieri costruiti dopo, o camion che non è arrivato: si riprova
  for (const b of burning) if (b.fire && !b._truck && (b._retry = (b._retry || 0) - dt) <= 0) { b._retry = 3; sendFireTruck(b); }   // si riprova ogni 3 s
  // senza pompieri il fuoco passa agli edifici attaccati (poco a poco)
  if ((S.spreadT -= dt) <= 0) {
    S.spreadT = FIRE.spreadEvery * (0.7 + Math.random() * 0.6);
    for (const b of burning) {
      // con i pompieri in arrivo si ferma, ma se li si è chiamati da lontano il fuoco si allarga finché non arrivano
      if (!b.fire || (b._truck && !(b.fire.far && !(b._fighting > 0))) || b.fire.t < FIRE.spreadEvery || Math.random() > FIRE.spreadChance * Math.pow(FIRE.weaken, b.fire.g || 0)) continue;
      const near = [...game.buildings.values()].filter(o => o !== b && !o.fire && canBurn(o) && !burntLately(o) && distToBuilding(o, b.ax, b.ay) <= 1 && distToBuilding(b, o.ax, o.ay) <= 1);
      if (near.length) { const o = near[Math.floor(Math.random() * near.length)]; igniteBuilding(o); if (o.fire) o.fire.g = (b.fire.g || 0) + 1; }
    }
  }
  if ((S.fireT -= dt) > 0) return;
  S.fireT = FIRE.every * (0.7 + Math.random() * 0.6);
  if (game.population < FIRE.minPop) return;
  const all = [...game.buildings.values()].filter(b => canBurn(b) && !b.fire && !burntLately(b) && ((isHome(b) && b.residents > 0) || b.workers > 0));
  if (!all.length) return;
  const t = all[Math.floor(Math.random() * all.length)];
  const chance = Math.min(FIRE.max, game.population * FIRE.perResident) * (fireStationFor(t) ? FIRE.stationCut : 1) * lawFx('fire');   // rilevatori di fumo (laws.js)
  if (Math.random() < chance) igniteBuilding(t);
}

// ---- salute, ambulanze e carri funebri ----
function healthTick(dt) {
  const S = svcState();
  for (const h of game.buildings.values()) if (h.sick) {
    if (h.sick.ride) continue;   // l'ambulanza è già lì o lo sta portando via
    h.sick.t -= dt;
    if (!h.sick.amb && (h._retry = (h._retry || 0) - dt) <= 0) { h._retry = 3; sendAmbulance(h); }
    if (h.sick.t <= 0) { h.sick = null; personDies(h, h); }
  }
  if ((S.sickT -= dt) > 0) return;
  S.sickT = HEALTH.every * (0.7 + Math.random() * 0.6);
  if (game.population < HEALTH.minPop) return;
  const homes = [...game.buildings.values()].filter(h => isHome(h) && h.residents > 0 && !h.sick && !h.fire);
  if (!homes.length) return;
  const h = homes[Math.floor(Math.random() * homes.length)];   // prima la casa: dove l'aria è inquinata ci si ammala di più (pollution.js)
  if (Math.random() < Math.min(HEALTH.max, game.population * HEALTH.perResident) * lawFx('sick') * pollSick(h) * (typeof heSickMul === 'function' ? heSickMul(typeof evSickMul === 'function' ? evSickMul() : 1) : typeof evSickMul === 'function' ? evSickMul() : 1)) {   // epidemia (events.js), istituto di ricerca (healthedu.js)   // prevenzione, divieto di fumo (laws.js)
    if (typeof pharmacyPrevents === 'function' && pharmacyPrevents(h)) return;   // farmacia vicina: si cura da solo
    h.sick = { t: HEALTH.wait };
    sendAmbulance(h);
    if (!h.sick.amb) toast(TR('Qualcuno sta male a {name} e non c\'è un ospedale vicino.', { name: buildingLabel(h) }));
  }
  // vecchiaia: ogni tanto qualcuno muore anche se la città è sana
  if (Math.random() < Math.min(0.5, game.population * HEALTH.oldAge)) personDies(homes[Math.floor(Math.random() * homes.length)], null);
}
function sendAmbulance(h) {
  // come i pompieri: se l'ospedale più vicino non è collegato per strada prova gli altri
  const r = svcDispatch('health', h, 'ambulance', hos => svcTrip('ambulance', hos, h, HEALTH.ambSpeed, HEALTH.pickup, () => { if (h.sick) h.sick.ride = true; }, () => {
    const hb = game.buildings.get(hos.id);
    if (!h.sick) return;
    h.sick = null;
    if (!hb) return;
    if (Math.random() < HEALTH.dieInHospital * (typeof medDieMul === 'function' ? medDieMul() : 1)) personDies(h, hb);   // università di medicina (healthedu.js)
    else { svcState().healed++; hb.healed = (hb.healed || 0) + 1; }
  }, {}, () => { if (h.sick && !h.sick.ride) h.sick.amb = false; }));   // non arriva: si manda un'altra ambulanza
  if (r === 'ok') h.sick.amb = true;
}
// una persona muore: esce dalla casa e il carro funebre la porta dove c'è il cimitero
function personDies(home, place) {
  if (!home || !(home.residents > 0)) return;
  home.residents--; game.population--;
  const S = svcState(); S.deaths++;
  updateHud();
  const at = place || home, cem = cemeteryFree(at);
  if (!cem) return;
  const ok = svcTrip('hearse', cem, at, CEMETERY.hearseSpeed, CEMETERY.pickup, null, () => funeralDone(game.buildings.get(cem.id)));
  if (!ok) funeralDone(cem);   // niente strada: lo si porta lo stesso (non resta in sospeso)
}

// felicità: pezzi in più (chiamata da houseHappiness)
function servicesHappy(h, why, ctx) {
  if (h.fire) why.fire = FIRE.happyOwn;
  else if (ctx.burning.some(b => distHome(b, h) <= FIRE.burnRadius)) why.fire = FIRE.happyBurning;
  if (ctx.fireSt.some(s => svcDist(s, h) <= svcRadius(s))) why.fireSafety = FIRE.happyNear;
  else if (game.population >= FIRE.minPop) why.fireSafety = FIRE.happyNone;   // senza pompieri vicini (0.18.0)
  if (ctx.hospitals.some(s => svcDist(s, h) <= svcRadius(s))) why.health = HEALTH.happy;
  else if (game.population >= HEALTH.minPop * 3) why.health = HEALTH.noHospital;
  if (game.population >= CEMETERY.minPop && !ctx.cemetery) why.cemetery = CEMETERY.noCemetery;
}
function servicesCtx(all) {
  return { burning: all.filter(b => b.fire), fireSt: all.filter(b => isFireSt(b) && b.workers > 0),
    hospitals: all.filter(b => isHealthSt(b) && b.workers > 0), cemetery: all.some(b => b.workers > 0 && (b.kind === 'crematorium' || (b.kind === 'cemetery' && (b.buried || 0) < CEMETERY.cap))) };   // anche il crematorio (healthedu.js)
}
function servicesTick(dt) { fireTick(dt); healthTick(dt); }

// ---- disegno del fuoco: colori bruciati, fiamme che ballano, fumo nero, getto d'acqua dei pompieri ----
function drawBurning(c, b) {
  const d = dimsOf(b), e = game.map[b.ay][b.ax].elev;
  const H = Math.max(10, Math.min(60, topHeightPx(b.ax, b.ay, true) - e * STEP));
  const grow = Math.min(1, 0.45 + b.fire.t / 40), fight = b._fighting > 0;
  animSeen = true;
  const n = Math.max(2, Math.round(d.w * d.h * 1.2));
  for (let i = 0; i < n; i++) {
    const u = 0.25 + hash(b.id, i, 3) * (d.w - 0.5), v = 0.25 + hash(b.id, i, 7) * (d.h - 0.5);
    const [x, y] = iso(b.ax, b.ay, u, v, e + (H * (0.55 + 0.45 * hash(b.id, i, 11))) / STEP);
    const ph = animT * 7 + i * 1.7, s = (fight ? 0.5 : 1) * grow * (3.2 + Math.sin(ph) * 0.8);
    c.fillStyle = 'rgba(255,120,30,0.85)';
    c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x - s * 0.6, y - s * 2.2, x + Math.sin(ph * 1.3) * s * 0.4, y - s * 3.4);
    c.quadraticCurveTo(x + s * 0.6, y - s * 2.2, x + s, y); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,220,80,0.9)';
    c.beginPath(); c.moveTo(x - s * 0.5, y); c.quadraticCurveTo(x - s * 0.3, y - s * 1.4, x, y - s * 2); c.quadraticCurveTo(x + s * 0.3, y - s * 1.4, x + s * 0.5, y); c.closePath(); c.fill();
  }
  // colonna di fumo nero che sale e si allarga
  const [sx, sy] = iso(b.ax, b.ay, d.w / 2, d.h / 2, e + H / STEP);
  for (let k = 0; k < 6; k++) {
    const t = (animT * 0.25 + k / 6) % 1;
    c.fillStyle = `rgba(${fight ? 150 : 40},${fight ? 150 : 40},${fight ? 155 : 44},${(0.55 * (1 - t)).toFixed(2)})`;
    c.beginPath(); c.arc(sx + t * 10 + Math.sin(animT + k) * 2, sy - 6 - t * 34, 3 + t * 8, 0, Math.PI * 2); c.fill();
  }
}
// getto d'acqua dal camion dei pompieri fermo davanti all'edificio: arco dalla lancia sul camion al tetto
// (il tetto si vede da tutti i lati), alone di nebbiolina, getto pieno che si apre e si rompe in gocce,
// spruzzi e vapore dove l'acqua colpisce il fuoco
function drawFireHose(c) {
  if (!DETAIL) return;
  for (const v of vehicles) {
    if (v.kind !== 'fire' || !(v.hold > 0) || !v.pos) continue;
    const t = v.tiles[0], b = [...game.buildings.values()].find(o => o.fire && o._fighting > 0 && distToBuilding(o, t[0], t[1]) <= 1);
    if (!b) continue;
    animSeen = true;
    drawWaterJet(c, v, b);
  }
}
function drawWaterJet(c, v, b) {
  const d = dimsOf(b), e = game.map[b.ay][b.ax].elev;
  const H = Math.max(10, Math.min(60, topHeightPx(b.ax, b.ay, true) - e * STEP));
  // sul tetto, verso il colmo (in alto al centro) un po' spostato verso il camion: lì c'è sempre il tetto
  const nu = Math.max(0.3, Math.min(d.w - 0.3, v.pos.mx - b.ax)), nv = Math.max(0.3, Math.min(d.h - 0.3, v.pos.my - b.ay));
  const cu = d.w / 2 + (nu - d.w / 2) * 0.25, cv = d.h / 2 + (nv - d.h / 2) * 0.25;
  const [x0, y0] = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h + 13 / STEP), [x1, y1] = iso(b.ax, b.ay, cu, cv, e + H * 0.88 / STEP);
  const dist = Math.hypot(x1 - x0, y1 - y0), peak = Math.min(y0, y1) - (5 + dist * 0.12);
  const cx = (x0 + x1) / 2, cy = 2 * peak - (y0 + y1) / 2;   // punto di controllo: il punto più alto dell'arco = peak
  const P = f => { const a = (1 - f) * (1 - f), m = 2 * f * (1 - f), q = f * f; return [a * x0 + m * cx + q * x1, a * y0 + m * cy + q * y1]; };
  const D = f => { const dx = 2 * (1 - f) * (cx - x0) + 2 * f * (x1 - cx), dy = 2 * (1 - f) * (cy - y0) + 2 * f * (y1 - cy), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const seed = v.id || 1, T = animT, wob = f => Math.sin(T * 8 + seed + f * 5) * 0.5 * f;   // la lancia trema un po'
  const Q = f => { const [x, y] = P(f); return [x, y + wob(f)]; };
  const N = 24, END = 0.78;   // fino a END il getto è pieno, poi si rompe in gocce
  const line = (f0, f1) => { c.beginPath(); const [ax, ay] = Q(f0); c.moveTo(ax, ay); for (let i = 1; i <= 4; i++) { const [x, y] = Q(f0 + (f1 - f0) * i / 4); c.lineTo(x, y); } c.stroke(); };
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  // 1) nebbiolina leggera intorno al getto, più larga verso la fine (passate intere: niente giunte che si vedono)
  for (const [f0, w, a] of [[0, 2.4, 0.07], [0.3, 4.2, 0.06], [0.55, 6.5, 0.06]]) {
    c.strokeStyle = `rgba(225,240,255,${a})`; c.lineWidth = w;
    c.beginPath(); for (let i = 0; i <= 20; i++) { const [x, y] = Q(f0 + (1 - f0) * i / 20); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  }
  c.lineCap = 'butt';   // i pezzi del getto si toccano senza sovrapporsi
  // 2) getto: bordo azzurro e anima bianca, sottile, si assottiglia e diventa trasparente verso la fine
  for (let i = 0; i < N * END; i++) {
    const f0 = i / N, f1 = Math.min(END, (i + 1) / N), k = f0 / END;
    c.strokeStyle = `rgba(140,195,245,${(0.8 - 0.35 * k).toFixed(2)})`; c.lineWidth = 2.0 - 0.8 * k;
    line(f0, f1);
  }
  for (let i = 0; i < N * END; i++) {
    const f0 = i / N, f1 = Math.min(END, (i + 1) / N), k = f0 / END;
    c.strokeStyle = `rgba(250,253,255,${(0.9 - 0.5 * k).toFixed(2)})`; c.lineWidth = 0.8 - 0.35 * k;
    line(f0, f1);
  }
  c.lineCap = 'round';
  // 3) perline d'acqua che corrono lungo il getto (si vede che scorre)
  for (let k = 0; k < 9; k++) {
    const f = ((T * 1.5 + k / 9) % 1) * END, [x, y] = Q(f);
    c.fillStyle = `rgba(255,255,255,${(0.7 - 0.4 * f).toFixed(2)})`;
    c.beginPath(); c.arc(x, y, 0.62 - 0.2 * f, 0, Math.PI * 2); c.fill();
  }
  // 4) il getto si rompe in gocce che si allargano a ventaglio
  for (let k = 0; k < 26; k++) {
    const h1 = hash(seed, k, 31), h2 = hash(seed, k, 37);
    const f = END - 0.1 + ((T * 1.7 + h1) % 1) * 0.34;
    if (f > 1) continue;
    const [x, y] = Q(f), [nx, ny] = D(f), spread = Math.max(0, f - END + 0.1) * 34 * (h2 - 0.5);
    c.fillStyle = h2 > 0.5 ? `rgba(240,248,255,${(1 - (f - END + 0.1) * 2).toFixed(2)})` : `rgba(160,208,250,${(0.95 - (f - END + 0.1) * 2).toFixed(2)})`;
    c.beginPath(); c.arc(x - ny * spread, y + nx * spread, 0.35 + hash(seed, k, 41) * 0.4, 0, Math.PI * 2); c.fill();
  }
  // 5) spruzzi dove l'acqua colpisce: gocce che saltano a ventaglio e ricadono
  for (let k = 0; k < 14; k++) {
    const ph = (T * 2.4 + hash(seed, k, 53)) % 1, a = -Math.PI * (0.15 + 0.7 * hash(seed, k, 59));
    const sp = 5 + 6 * hash(seed, k, 61), x = x1 + Math.cos(a) * sp * ph, y = y1 + Math.sin(a) * sp * ph * 0.8 + 10 * ph * ph;
    c.fillStyle = `rgba(235,246,255,${(0.8 * (1 - ph)).toFixed(2)})`;
    c.beginPath(); c.arc(x, y, 0.45 + 0.35 * (1 - ph), 0, Math.PI * 2); c.fill();
  }
  // 6) vapore bianco che sale piano dal fuoco bagnato
  for (let k = 0; k < 4; k++) {
    const ph = (T * 0.4 + k / 4) % 1, sx = x1 + (hash(seed, k, 71) - 0.5) * 8 + Math.sin(T * 1.3 + k) * 2 + ph * 4;
    const sy = y1 - 2 - ph * 20, rr = 2 + ph * 5;
    const g = c.createRadialGradient(sx, sy, 0, sx, sy, rr);
    g.addColorStop(0, `rgba(255,255,255,${(0.38 * (1 - ph)).toFixed(2)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(sx, sy, rr, 0, Math.PI * 2); c.fill();
  }
  // lancia: uscita dell'acqua
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath(); c.arc(x0, y0, 1.0, 0, Math.PI * 2); c.fill();
  c.restore();
}

// ---- pannelli ----
function servicesSection(box, b) {
  const S = svcState();
  if (isFireSt(b)) {
    const R = svcRadius(b), n = () => [...game.buildings.values()].filter(o => canBurn(o) && svcDist(b, o) <= R).length;
    box.appendChild(liveText('div', 'pnote', () => TR('Protegge {n} edifici entro {r} tile.', { n: n(), r: R })));
    box.appendChild(liveText('div', 'pnote', () => TR('Incendi in città: {a}, spenti: {b}', { a: S.fires, b: S.put })));
  } else if (isHealthSt(b)) {
    box.appendChild(liveText('div', 'pnote', () => TR('Le ambulanze vanno a prendere chi sta male entro {r} tile.', { r: svcRadius(b) })));
    box.appendChild(liveText('div', 'pnote', () => TR('Pazienti curati qui: {n}', { n: b.healed || 0 })));
  } else {
    box.appendChild(barWithLabels(() => b.buried || 0, CEMETERY.cap, () => TR('Posti: {a} / {b}', { a: b.buried || 0, b: CEMETERY.cap }), () => ''));
    box.appendChild(liveText('div', 'pnote', () => (b.buried || 0) >= CEMETERY.cap ? TR('Pieno: costruiscine un altro.') : TR('Il carro funebre porta qui chi muore in città.')));
    box.appendChild(liveText('div', 'pnote', () => TR('Morti in città: {n}', { n: S.deaths })));
  }
}
