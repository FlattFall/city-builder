// Settore tessile disegnato con molti più dettagli (richiesta dell'utente del 07/12, dopo agroalimentare e legno):
// fabbrica tessile, fabbrica di abbigliamento, negozio di abbigliamento. Segue docs/come-disegnare-edifici.md:
// davanti (+v) l'entrata a u 0.5, dietro le cose alte, davanti le cose basse.

// balla di cotone fasciata (bianca con le reggette)
function txBale(u, v, z = 0) {
  return { box: [u - 0.075, v - 0.055, u + 0.075, v + 0.055], h: 4.5, z, col: hflat('#f4f2ea', '#d6d3c8', '#fbfaf6'), after(bx, top) {
    if (!DETAIL) return;
    for (const du of [-0.035, 0.035]) {
      aline(R_C, sbP(u + du, v - 0.055, top), sbP(u + du, v + 0.055, top), '#9a8a6a', 0.5);
      for (const f of ['+v', '-v']) if (sbSeen(f)) aline(R_C, agP(u + du, f === '+v' ? v + 0.055 : v - 0.055, z), agP(u + du, f === '+v' ? v + 0.055 : v - 0.055, z + 4.5), '#9a8a6a', 0.5);
    }
  } };
}
// rocchetto di filo grande (cilindro colorato con le testate di legno)
function txSpool(u, v, col, z = 0) {
  const r = 0.045;
  return { group: [
    { box: [u - r, v - r, u + r, v + r], h: 1, z, cyl: true, col: hflat('#c99a62', '#a87a44', '#dcb27a') },
    { box: [u - r * 0.8, v - r * 0.8, u + r * 0.8, v + r * 0.8], h: 4, z: z + 1, cyl: true, col: hflat(col, shadeC(col, -0.25), shadeC(col, 0.15)) },
    { box: [u - r, v - r, u + r, v + r], h: 1, z: z + 5, cyl: true, col: { l: '#c99a62', r: '#a87a44', t: '#dcb27a', hollow: '#6b4a2a' } },
  ] };
}
// rotolo di stoffa sdraiato lungo u (sui bancali e nelle vetrine)
function txRoll(u0, u1, v, z, col) {
  return { box: [u0, v - 0.03, u1, v + 0.03], h: 3, z, draw() {
    const c = R_C, R = 1.5, zc = z + R, n = 10, pts = (u) => { const a = []; for (let i = 0; i <= n; i++) { const t = Math.PI * i / n; a.push(agP(u, v + Math.cos(t) * 0.03, zc + Math.sin(t) * R)); } return a; };
    const end = sbSeen('+u') ? u1 : u0, oth = end === u1 ? u0 : u1;
    const A = pts(oth), B = pts(end);
    sbFill(c, A.concat(B.slice().reverse()), shadeC(col, -0.1));
    sbFill(c, [A[0], B[0], B[n], A[n]].concat([]), col);
    const e = []; for (let i = 0; i < 16; i++) { const t = Math.PI * 2 * i / 16; e.push(agP(end, v + Math.cos(t) * 0.03, zc + Math.sin(t) * R)); }
    sbFill(c, e, shadeC(col, 0.18));
    if (DETAIL) { const m = agP(end, v, zc); c.fillStyle = '#5a4a3a'; c.fillRect(m[0] - 0.3, m[1] - 0.3, 0.6, 0.6); }
  } };
}

// ============ Fabbrica tessile 2x2 ============
// vecchio opificio di mattoni a due piani con il cornicione bianco e le finestre su tutti i lati, ciminiera di mattoni
// che fuma, torre dell'acqua di legno sui pali, magazzino di lamiera con il portone sul fianco; davanti balle di
// cotone, rocchetti giganti, rotoli di stoffa e il muletto
function drawTextileMill(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const FV = 1.25, V0 = 0.36, H = 18, BB = [0.1, V0, 1.42, FV];
  const BRK = hflat('#b5563f', '#8f4230', '#6f5a50');
  groundRect(c, ax, ay, base, [0.02, FV, 1.98, 1.98], r, '#8d8f94');
  groundRect(c, ax, ay, base, [0.3, FV, 0.7, 1.98], r, '#a9a59b');
  groundRect(c, ax, ay, base, [1.44, 0.04, 1.98, FV], r, '#9a958b');
  if (DETAIL) for (const v of [1.4, 1.56, 1.72, 1.88]) groundLine(c, ax, ay, base, r, [[0.32, v], [0.68, v]], '#bdb9af', 0.5);
  const wins = (face, list) => [...agWins(face, list, 2.5, 6.8, 0.12), ...agWins(face, list, 10.5, 14.5, 0.12)];
  const sideW = [0.46, 0.7, 0.94];
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: BB, h: H, col: BRK, roof: { rh: 7, back: '#4a3a34', roof: '#5d4c44', gable: '#8f4230' }, doors: [
        ...wins('+v', [0.14, 0.7, 0.93, 1.16]), ...wins('-v', [0.14, 0.38, 0.62, 0.86, 1.1]),
        ...wins('+u', sideW), ...wins('-u', sideW),
        { face: '+v', a: 0.36, b: 0.64, z1: 10, color: '#5a3a22' },                                    // portone di legno
        { face: '+v', a: 0.1, b: 1.42, z0: 8.4, z1: 9.4, color: '#efe8da' }, { face: '-v', a: 0.1, b: 1.42, z0: 8.4, z1: 9.4, color: '#efe8da' },   // cornicione
        { face: '+u', a: V0, b: FV, z0: 8.4, z1: 9.4, color: '#efe8da' }, { face: '-u', a: V0, b: FV, z0: 8.4, z1: 9.4, color: '#efe8da' },
        { face: '+v', a: 0.1, b: 1.42, z0: 17, z1: 18, color: '#efe8da' }, { face: '-v', a: 0.1, b: 1.42, z0: 17, z1: 18, color: '#efe8da' },
        { face: '+u', a: V0, b: FV, z0: 17, z1: 18, color: '#efe8da' }, { face: '-u', a: V0, b: FV, z0: 17, z1: 18, color: '#efe8da' },
        agSign('+v', BB, 0.3, 0.7, 11, 15.6, '#2f4f7f', ['yarn']),
      ], after(bx, top) {
        if (!DETAIL) return;
        agSignPaint(BB, this.doors);
        if (sbSeen('+v')) for (const u of [0.4, 0.5, 0.6]) aline(c, agP(u, FV, 0.5), agP(u, FV, 9.5), '#3a2414', 0.4);   // assi del portone
        for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) {   // archetti sopra le finestre
          const list = f[1] === 'v' ? (f === '+v' ? [0.14, 0.7, 0.93, 1.16] : [0.14, 0.38, 0.62, 0.86, 1.1]) : sideW;
          for (const a of list) for (const z of [6.8, 14.5]) aline(c, agFacePt(f, BB, a - 0.01, z + 0.6), agFacePt(f, BB, a + 0.13, z + 0.6), '#efe8da', 0.7);
        }
      } },
    ] },
    // ciminiera di mattoni con lo zoccolo e le fasce, fumo
    { group: [
      { box: [1.58, 0.07, 1.86, 0.33], h: 5, col: hflat('#9a8f82', '#7a7064', '#b0a598') },
      { box: [1.62, 0.1, 1.82, 0.3], h: 40, z: 5, cyl: true, col: { l: '#b5563f', r: '#8f4230', t: '#3a2a24', band: [0.82, 0.9], bandColor: '#efe8da', hollow: '#1e1612' }, after(bx, top) {
        agSmoke(...agP(1.72, 0.2, 45), 0.3); } },
    ] },
    // torre dell'acqua: quattro pali, serbatoio di doghe di legno, tetto a cono
    { group: [
      ...[[0.14, 0.06], [0.34, 0.06], [0.14, 0.26], [0.34, 0.26]].map(([u, v]) => ({ box: [u, v, u + 0.025, v + 0.025], h: 24, col: AGC.dark })),
      { box: [0.11, 0.03, 0.39, 0.31], h: 10, z: 24, cyl: true, col: { l: '#b98a52', r: '#9a6e3c', t: '#8a6a3c' }, after(bx, top) {
        const B = [0.11, 0.03, 0.39, 0.31]; agTankLines(B, base + 24 / STEP, top, '#6b4a2a'); agCone(B, top, '#5d4c44', 6);
      } },
    ] },
    // magazzino di lamiera sul fianco con il portone
    { box: [1.48, 0.46, 1.92, 1.16], h: 11, col: hflat('#c9c2b0', '#a8a190', '#9aa1a9'), doors: [
      { face: '+u', a: 0.6, b: 1.0, z1: 9, color: '#7a8088' }, { face: '+v', a: 1.55, b: 1.85, z0: 4, z1: 7, color: '#9fd3e8' },
      { face: '-v', a: 1.55, b: 1.85, z0: 4, z1: 7, color: '#9fd3e8' }], after(bx, top) {
      agRibs([1.48, 0.46, 1.92, 1.16], 0, 11, 0.04, '#8a8478'); agRollerLines('+u', [1.48, 0.46, 1.92, 1.16], 0.6, 1.0, 0, 9); agFlatRoof([1.48, 0.46, 1.92, 1.16], top, '#8f969e');
    } },
    // davanti: balle di cotone impilate, rocchetti giganti, bancale con i rotoli di stoffa, muletto, lampione
    { group: [txBale(1.58, 1.42), txBale(1.76, 1.42), txBale(1.58, 1.56), txBale(1.76, 1.56), txBale(1.67, 1.49, 4.5)] },
    txSpool(0.88, 1.46, '#d94f8a'), txSpool(1.02, 1.46, '#3f6fd9'), txSpool(1.16, 1.46, '#f2c230'),
    { group: [{ box: [0.85, 1.66, 1.2, 1.82], h: 1, col: AGC.wood }, txRoll(0.86, 1.19, 1.7, 1, '#c8483a'), txRoll(0.86, 1.19, 1.78, 1, '#4a7ac8'), txRoll(0.86, 1.19, 1.74, 4, '#e8d8b0')] },
    agForklift(1.6, 1.82),
    agLamp(0.12, 1.36),
    agPlanter(0.16, 1.88),
  ]);
}

// ============ Fabbrica di abbigliamento 2x2 ============
// capannone moderno bianco con la fascia viola e il tetto a denti di sega, entrata di vetro con la pensilina, vetrata
// del laboratorio con le macchine da cucire e la gente al lavoro, banchina dietro con il furgone, bancali di scatoloni
function drawClothingFactory(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const PU = '#7a4fb0', FV = 1.2, V0 = 0.28, H = 16, BB = [0.12, V0, 1.88, FV];
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, V0 + 0.02], r, '#8d8f94');
  groundRect(c, ax, ay, base, [0.02, FV, 1.98, 1.98], r, '#7b7f86');
  groundRect(c, ax, ay, base, [0.28, FV, 0.74, 1.98], r, '#c9c4b8');
  if (DETAIL) for (const v of [1.46, 1.66, 1.86]) groundLine(c, ax, ay, base, r, [[0.04, v], [0.26, v]], '#e6e6e6', 0.6);
  // vetrata del laboratorio: tavoli con le macchine da cucire, gente, stoffe colorate
  const sewWindow = (a, b) => ({ box: [a, FV, b, FV + 0.004], h: 11, draw() {
    if (!sbSeen('+v')) return;
    const q = (u, z) => agP(u, FV, z);
    sbFill(c, [q(a, 3), q(b, 3), q(b, 11), q(a, 11)], '#dfe6ea');
    if (DETAIL) {
      const w = b - a, n = Math.max(2, Math.round(w / 0.16)), cols = ['#d94f8a', '#3f6fd9', '#f2c230', '#5fae4c', '#e07b39'];
      for (let i = 0; i < n; i++) {
        const u = a + w * (i + 0.5) / n;
        const hp = q(u, 7.2); c.fillStyle = '#e8c39a'; c.beginPath(); c.arc(hp[0], hp[1], 0.75, 0, Math.PI * 2); c.fill();          // testa
        sbFill(c, [q(u - 0.025, 4.5), q(u + 0.025, 4.5), q(u + 0.02, 6.5), q(u - 0.02, 6.5)], cols[(i + 2) % 5]);                    // maglia
        sbFill(c, [q(u - 0.06, 4.6), q(u + 0.06, 4.6), q(u + 0.06, 5.2), q(u - 0.06, 5.2)], '#8a6a4a');                            // tavolo
        sbFill(c, [q(u + 0.015, 5.2), q(u + 0.05, 5.2), q(u + 0.05, 6.4), q(u + 0.015, 6.4)], '#f4f4f2');                          // macchina
        sbFill(c, [q(u - 0.055, 5.2), q(u - 0.005, 5.2), q(u - 0.005, 5.6), q(u - 0.055, 5.6)], cols[i % 5]);                      // stoffa
      }
      sbFill(c, [q(a, 3), q(b, 3), q(b, 11), q(a, 11)], 'rgba(190,230,245,0.2)');
      const m = Math.max(2, Math.round(w / 0.12)); for (let i = 0; i <= m; i++) aline(c, q(a + w * i / m, 3), q(a + w * i / m, 11), '#5b6068', 0.7);
      aline(c, q(a, 11), q(b, 11), '#5b6068', 0.9); aline(c, q(a, 3), q(b, 3), '#5b6068', 0.9);
    }
  } });
  const shirt = g => {   // maglietta stilizzata bianca (insegna sul tetto)
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-1.2, -2.2); g.lineTo(-3, -1.2); g.lineTo(-2.2, 0.2); g.lineTo(-1.5, -0.3); g.lineTo(-1.5, 2.4); g.lineTo(1.5, 2.4); g.lineTo(1.5, -0.3);
    g.lineTo(2.2, 0.2); g.lineTo(3, -1.2); g.lineTo(1.2, -2.2); g.quadraticCurveTo(0, -1.2, -1.2, -2.2); g.closePath(); g.fill();
  };
  const sideWins = list => [...agWins('+u', list, 4, 10, 0.18), ...agWins('-u', list, 4, 10, 0.18)];
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: BB, h: H, col: hflat('#eeeaf2', '#cbc4d6', '#9aa3ad'), doors: [
        { face: '+v', a: 0.12, b: 1.88, z0: 12.5, z1: 15, color: PU }, { face: '-v', a: 0.12, b: 1.88, z0: 12.5, z1: 15, color: PU },
        { face: '+u', a: V0, b: FV, z0: 12.5, z1: 15, color: PU }, { face: '-u', a: V0, b: FV, z0: 12.5, z1: 15, color: PU },
        ...sideWins([0.38, 0.62, 0.86]),
        { face: '-v', a: 0.4, b: 0.75, z1: 10, color: '#a7adb5' }, { face: '-v', a: 0.9, b: 1.25, z1: 10, color: '#a7adb5' },
        ...agWins('-v', [1.45, 1.65], 5, 9, 0.14),
        agSign('+u', BB, 0.4, 1.1, 12.7, 14.8, PU, ['shirts', 'jackets', 'shoes']),
      ], after(bx, top) {
        agRollerLines('-v', BB, 0.4, 0.75, 0, 10); agRollerLines('-v', BB, 0.9, 1.25, 0, 10);
        woodSawtooth(BB, top, 5, '#9fd0e6', '#7d8590', '#9a8fb0');
        agSignPaint(BB, this.doors);
      } },
      { box: [0.3, 0.42, 0.6, 0.62], h: 4, z: H + 4, col: AGC.steel },   // condizionatore sopra i denti
    ] },
    // insegna sul tetto con la maglietta
    { box: [0.95, FV, 1.75, FV + 0.05], h: 7, z: H - 3, col: hflat(PU, '#5e3a8a', '#9a72cc'), after(bx, top) {
      if (!DETAIL || !sbSeen('+v')) return;
      const z = top - 3.5 / STEP, v = FV + 0.05;
      sbOnFace(c, 'v', 1.08, v, z, 0.9, shirt);
      sbOnFace(c, 'v', 1.42, v, z, 1, g => { g.fillStyle = '#ffffff'; for (const [y, w] of [[-1.6, 7], [0, 5.5], [1.6, 7]]) g.fillRect(-2.4, y - 0.45, w, 0.9); });
    } },
    // entrata di vetro con la pensilina viola
    { group: [
      { box: [0.32, FV, 0.7, FV + 0.14], h: 11, col: hflat('#bfe3f2', '#9fc8da', '#e6e6e6'), doors: [
        { face: '+v', a: 0.4, b: 0.62, z1: 8, color: '#7fb0c8' }, { face: '+u', a: FV, b: FV + 0.14, z1: 8, color: '#9fd3e8' }, { face: '-u', a: FV, b: FV + 0.14, z1: 8, color: '#9fd3e8' }] },
      { box: [0.26, FV, 0.76, FV + 0.22], h: 1.4, z: 11, col: hflat(PU, '#5e3a8a', '#9a72cc') },
    ] },
    sewWindow(0.82, 1.82),
    // banchina dietro con il furgone che carica
    { box: [1.2, 0.05, 1.7, 0.21], h: 11, draw(b) {
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2, d = rotVec(1, 0, r);
      drawVehicle(c, { kind: 'van', stripe: PU, pos: { mx, my, h: base }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    } },
    // davanti: bancali di scatoloni, rotoli di stoffa, auto dei dipendenti
    agPallet(1.08, 1.42, 'boxes', '#c9a46a', 4), agPallet(1.26, 1.42, 'boxes', '#c9a46a', 6), agPallet(1.08, 1.6, 'boxes', '#c9a46a', 3),
    { group: [{ box: [1.42, 1.36, 1.8, 1.52], h: 1, col: AGC.wood }, txRoll(1.43, 1.79, 1.4, 1, '#7a4fb0'), txRoll(1.43, 1.79, 1.48, 1, '#d94f8a'), txRoll(1.43, 1.79, 1.44, 4, '#f4f1e6')] },
    agVehicle('car', 0.15, 1.56, true, '#3f6fd9'), agVehicle('car', 0.15, 1.82, true, '#d94141'),
    agVehicle('car', 1.6, 1.82, false, '#e8e8e8'),
    agPlanter(0.86, 1.88),
  ]);
}

// ============ Negozio di abbigliamento 2x2 ============
// boutique a due piani color crema con le cornici scure, vetrine con i manichini vestiti e gli stand, tenda a righe
// rosa, insegna con la gruccia, finestre al primo piano; davanti marciapiede, fioriere e parcheggio
function drawClothingStore(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const PK = '#d94f8a', FV = 1.22, V0 = 0.24, H = 22, BB = [0.12, V0, 1.88, FV];
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, V0 + 0.02], r, '#8d8f94');
  groundRect(c, ax, ay, base, [0.02, FV, 1.98, 1.46], r, '#e0dbd2');
  groundRect(c, ax, ay, base, [0.02, 1.46, 1.98, 1.98], r, '#4f5258');
  if (DETAIL) {
    for (const u of [0.88, 1.2, 1.52, 1.84]) groundLine(c, ax, ay, base, r, [[u, 1.5], [u, 1.86]], '#eeeeee', 0.6);
    for (let i = 0; i < 6; i++) groundRect(c, ax, ay, base, [0.32, 1.5 + i * 0.075, 0.68, 1.535 + i * 0.075], r, '#f2f2f2');   // strisce pedonali
    for (let k = 0; k < 9; k++) groundLine(c, ax, ay, base, r, [[0.02 + k * 0.22, FV], [0.02 + k * 0.22, 1.46]], '#cfc9be', 0.4);
  }
  // vetrina: manichini vestiti, stand con le grucce
  const fashionWindow = (a, b, k) => ({ box: [a, FV, b, FV + 0.004], h: 10, draw() {
    if (!sbSeen('+v')) return;
    const q = (u, z) => agP(u, FV, z);
    sbFill(c, [q(a, 1), q(b, 1), q(b, 10), q(a, 10)], '#f4eee6');
    sbFill(c, [q(a, 1), q(b, 1), q(b, 1.8), q(a, 1.8)], '#c9b8a6');
    if (DETAIL) {
      const w = b - a, dress = [['#d94f8a', '#2b2b33'], ['#3f6fd9', '#e8e8e8'], ['#f2c230', '#5a3a22'], ['#2b2b33', '#d94141']];
      for (let i = 0; i < 3; i++) {
        const u = a + w * (0.18 + i * 0.32), [top, low] = dress[(i + k) % 4];
        aline(c, q(u, 1.8), q(u, 3.4), '#8a8f96', 0.4);                                                         // piedistallo
        sbFill(c, [q(u - 0.03, 3.4), q(u + 0.03, 3.4), q(u + 0.018, 6.0), q(u - 0.018, 6.0)], low);             // gonna / pantaloni
        sbFill(c, [q(u - 0.025, 6.0), q(u + 0.025, 6.0), q(u + 0.032, 8.0), q(u - 0.032, 8.0)], top);           // maglia
        const h = q(u, 8.8); c.fillStyle = '#efe6da'; c.beginPath(); c.arc(h[0], h[1], 0.7, 0, Math.PI * 2); c.fill();   // testa
      }
      aline(c, q(a + w * 0.02, 8.6), q(a + w * 0.1, 8.6), '#5b6068', 0.4);                                        // stand con le grucce
      for (let j = 0; j < 3; j++) sbFill(c, [q(a + w * (0.02 + j * 0.025), 8.6), q(a + w * (0.035 + j * 0.025), 8.6), q(a + w * (0.035 + j * 0.025), 6.4), q(a + w * (0.02 + j * 0.025), 6.4)], ['#5fae4c', '#e07b39', '#8e5bd1'][j]);
      sbFill(c, [q(a, 1), q(b, 1), q(b, 10), q(a, 10)], 'rgba(190,230,245,0.18)');
      aline(c, q(a, 10), q(b, 10), '#2b2b33', 1); aline(c, q(a, 1), q(b, 1), '#2b2b33', 1); aline(c, q(a, 1), q(a, 10), '#2b2b33', 1); aline(c, q(b, 1), q(b, 10), '#2b2b33', 1);
    }
  } });
  const hanger = g => {   // gruccia bianca
    g.strokeStyle = '#ffffff'; g.lineWidth = 0.55; g.beginPath(); g.moveTo(-3, 1.4); g.lineTo(0, -0.6); g.lineTo(3, 1.4); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(0, -0.6); g.lineTo(0, -1.4); g.arc(0.6, -1.4, 0.6, Math.PI, Math.PI * 1.9); g.stroke();
  };
  const upW = [0.22, 0.5, 0.78, 1.06, 1.34, 1.62];
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: BB, h: H, col: hflat('#f3ece0', '#d6ccbb', '#9aa3ad'), doors: [
        ...agWins('+v', upW, 13, 18.5, 0.14, '#b8d8e8'), ...agWins('-v', upW, 13, 18.5, 0.14, '#b8d8e8'),
        ...agWins('+u', [0.36, 0.66, 0.92], 13, 18.5, 0.14, '#b8d8e8'), ...agWins('-u', [0.36, 0.66, 0.92], 13, 18.5, 0.14, '#b8d8e8'),
        ...agWins('+u', [0.36, 0.66, 0.92], 2, 9, 0.2), ...agWins('-u', [0.36, 0.66, 0.92], 2, 9, 0.2),
        { face: '+v', a: 0.12, b: 1.88, z0: 10.6, z1: 11.6, color: '#2b2b33' }, { face: '-v', a: 0.12, b: 1.88, z0: 10.6, z1: 11.6, color: '#2b2b33' },
        { face: '+u', a: V0, b: FV, z0: 10.6, z1: 11.6, color: '#2b2b33' }, { face: '-u', a: V0, b: FV, z0: 10.6, z1: 11.6, color: '#2b2b33' },
        { face: '-v', a: 0.4, b: 0.7, z1: 9, color: '#7a8088' }, { face: '-v', a: 1.3, b: 1.44, z1: 7.5, color: '#5b6068' },
        agSign('+u', BB, 0.36, 1.12, 19.2, 21.4, PK, ['shirts', 'trousers', 'coats']),
      ], after(bx, top) {
        agRollerLines('-v', BB, 0.4, 0.7, 0, 9); agFlatRoof(BB, top, '#a4aab2');
        if (DETAIL) for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) {   // davanzali bianchi
          const list = f[1] === 'v' ? upW : [0.36, 0.66, 0.92];
          for (const a of list) aline(c, agFacePt(f, BB, a - 0.01, 12.8), agFacePt(f, BB, a + 0.15, 12.8), '#ffffff', 0.8);
        }
        agSignPaint(BB, this.doors);
      } },
    ] },
    // insegna con la gruccia sopra le vetrine
    { box: [0.76, FV, 1.8, FV + 0.04], h: 4, z: 15.5, col: hflat(PK, '#a83a6a', '#ef7fac'), after(bx, top) {
      if (!DETAIL || !sbSeen('+v')) return;
      const z = top - 2 / STEP, v = FV + 0.04;
      sbOnFace(c, 'v', 0.9, v, z, 0.55, hanger);
      sbOnFace(c, 'v', 1.3, v, z, 0.8, g => { g.fillStyle = '#ffffff'; for (const [x, w] of [[-5, 2.4], [-2, 2.4], [1, 2.4], [4, 2.4], [7, 2.4]]) g.fillRect(x, -0.9, w - 0.6, 1.8); });
    } },
    sbAwning(0.76, 1.8, FV, 10.4, [PK, '#ffffff'], 0.12),
    fashionWindow(0.78, 1.26, 0), fashionWindow(1.32, 1.8, 1),
    // entrata: porta di vetro a due ante con la pensilina scura
    { group: [
      { box: [0.3, FV, 0.7, FV + 0.012], h: 10, col: hflat('#2b2b33', '#1e1e24', '#2b2b33'), doors: [{ face: '+v', a: 0.34, b: 0.66, z0: 0.3, z1: 9.2, color: '#9fd3e8' }], after() {
        if (DETAIL && sbSeen('+v')) { aline(c, agP(0.5, FV + 0.012, 0.3), agP(0.5, FV + 0.012, 9.2), '#2b2b33', 0.6); for (const u of [0.46, 0.54]) aline(c, agP(u, FV + 0.012, 4), agP(u, FV + 0.012, 6), '#c9ced6', 0.6); }
      } },
      { box: [0.26, FV, 0.74, FV + 0.18], h: 1.2, z: 10.4, col: hflat('#2b2b33', '#1e1e24', '#3a3a42') },
    ] },
    agPlanter(0.16, 1.36), agPlanter(1.86, 1.36),
    { box: [0.2, FV + 0.06, 0.24, FV + 0.1], h: 9, col: AGC.dark, after(bx, top) {   // cavalletto con i saldi
      if (!DETAIL) return; const p = agP(0.22, FV + 0.08, 6); c.fillStyle = PK; c.fillRect(p[0] - 1.6, p[1] - 3, 3.2, 3.4); c.fillStyle = '#ffffff'; c.fillRect(p[0] - 1.1, p[1] - 2, 2.2, 0.5); c.fillRect(p[0] - 1.1, p[1] - 1, 1.4, 0.5);
    } },
    // parcheggio: tre posti larghi (i modelli hanno grandezze diverse), accanto all'entrata solo un'utilitaria
    agVehicle('car', 1.04, 1.68, true, null, 0.2, 0.22), agVehicle('car', 1.36, 1.68, true, null, 0.2, 0.22), agVehicle('car', 1.68, 1.68, true, null, 0.2, 0.22),
    agVehicle('car', 0.15, 1.76, true, null, 0.17, 0.17),
  ]);
}
