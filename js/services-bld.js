// Servizi disegnati con molti più dettagli (richiesta dell'utente del 08/12, dopo gli edifici pubblici): presidio e
// caserma dei pompieri, ospedale (ora 4x4: quelli dei salvataggi di prima restano 3x3, `b.small`), cimitero, università.
// Segue docs/come-disegnare-edifici.md. Prende il posto delle funzioni di services.js e city.js (si carica dopo).

const SVB = {
  brick: { l: '#c8443a', r: '#a3352d', t: '#8a3a33' },
  stone: hflat('#efe9dd', '#d3ccbd', '#e2dccf'),
  red: hflat('#e0463c', '#b8362e', '#f06a60'),
  steel: hflat('#d8dce2', '#b4bac2', '#eef0f3'),
  white: { l: '#f4f6f8', r: '#d5dbe2', t: '#b9c1ca' },
  concrete: hflat('#b9b4aa', '#9a958c', '#a8a39a'),
  dark: hflat('#4a4f57', '#3a3f47', '#5a5f67'),
};
// riquadro dipinto su una faccia (t lungo la faccia, z in pixel)
function svRect(face, B, t0, t1, z0, z1, col) {
  sbFill(R_C, [agFacePt(face, B, t0, z0), agFacePt(face, B, t1, z0), agFacePt(face, B, t1, z1), agFacePt(face, B, t0, z1)], col);
}
// croce rossa su un quadrato bianco, dipinta nel piano della faccia (w = mezza larghezza in tile, hz = mezza altezza in px)
function svCross(face, B, t, z, w, hz) {
  svRect(face, B, t - w, t + w, z - hz, z + hz, '#ffffff');
  svRect(face, B, t - w * 0.25, t + w * 0.25, z - hz * 0.72, z + hz * 0.72, '#e0342c');
  svRect(face, B, t - w * 0.72, t + w * 0.72, z - hz * 0.25, z + hz * 0.25, '#e0342c');
}
// stemma dei pompieri (cerchio rosso col bordo dorato e la fiamma) su una faccia
function svEmblem(face, B, t, z, k = 1) {
  if (!DETAIL || !sbSeen(face)) return;
  const c = R_C, p = agFacePt(face, B, t, z);
  c.fillStyle = '#d4af37'; c.beginPath(); c.arc(p[0], p[1], 2.6 * k, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#c8302a'; c.beginPath(); c.arc(p[0], p[1], 2.1 * k, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffcf3a'; c.beginPath(); c.moveTo(p[0], p[1] - 1.7 * k); c.quadraticCurveTo(p[0] + 1.4 * k, p[1] - 0.2 * k, p[0] + 0.8 * k, p[1] + 1.2 * k);
  c.lineTo(p[0] - 0.8 * k, p[1] + 1.2 * k); c.quadraticCurveTo(p[0] - 1.3 * k, p[1] - 0.1 * k, p[0], p[1] - 1.7 * k); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(p[0], p[1] + 0.5 * k, 0.4 * k, 0.6 * k, 0, 0, Math.PI * 2); c.fill();
}
// idrante rosso con il cappello e le bocche
const svHydrant = (u, v) => ({ group: [
  { box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 3.4, cyl: true, col: { l: '#e0463c', r: '#b8362e', t: '#f06a60' } },
  { box: [u - 0.022, v - 0.022, u + 0.022, v + 0.022], h: 1.2, z: 3.4, cyl: true, col: { l: '#f2c230', r: '#c99a1e', t: '#f6d76a' } },
  { box: [u - 0.045, v - 0.012, u + 0.045, v + 0.012], h: 0.8, z: 2.2, col: SVB.red },
] });
// birillo arancione con la fascia bianca
const svCone = (u, v) => ({ box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: 3, draw() {
  const c = R_C, p = agP(u, v, 0), t = agP(u, v, 3.2);
  c.fillStyle = '#3a3f47'; c.fillRect(p[0] - 1.6, p[1] - 0.5, 3.2, 1);
  c.fillStyle = '#ff7a1a'; c.beginPath(); c.moveTo(p[0] - 1.2, p[1]); c.lineTo(p[0] + 1.2, p[1]); c.lineTo(t[0] + 0.25, t[1]); c.lineTo(t[0] - 0.25, t[1]); c.closePath(); c.fill();
  if (DETAIL) { c.fillStyle = '#ffffff'; c.fillRect(p[0] - 0.7, (p[1] + t[1]) / 2 - 0.4, 1.4, 0.8); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(p[0], t[1], 1.2, p[1] - t[1]); }
} });
// pila di copertoni (per le esercitazioni)
const svTires = (u, v, n = 3) => ({ group: Array.from({ length: n }, (_, k) => ({ box: [u - 0.06, v - 0.06, u + 0.06, v + 0.06], h: 1.5, z: k * 1.5, cyl: true,
  col: { l: '#3a3a40', r: '#26262b', t: '#4a4a52', hollow: '#1a1a1e' } })) });
// cespuglio tondo con qualche fiore
const svBush = (u, v, rr) => ({ box: [u - rr, v - rr, u + rr, v + rr], h: 4, draw() {
  const c = R_C, p = agP(u, v, 0), k = rr * 30;
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0], p[1], k * 1.1, k * 0.5, 0, 0, Math.PI * 2); c.fill();
  for (const [dx, dy, s, col] of [[-0.4, -0.6, 0.75, '#3f7f32'], [0.45, -0.7, 0.7, '#3f7f32'], [0, -1.1, 0.85, '#4f9a3e'], [-0.2, -1.5, 0.55, '#62ad4c']]) {
    c.fillStyle = col; c.beginPath(); c.arc(p[0] + dx * k, p[1] + dy * k, s * k, 0, Math.PI * 2); c.fill(); }
  if (DETAIL) for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#ff8fd0' : '#ffffff'; c.fillRect(p[0] + (i - 1.5) * k * 0.5, p[1] - k * (1.1 + (i % 2) * 0.5), 0.9, 0.9); }
} });
// lampione moderno col braccio
function svLamp(u, v, h = 14) {
  return { box: [u - 0.015, v - 0.015, u + 0.015, v + 0.015], h, draw() {
    const c = R_C, a = agP(u, v, 0), b = agP(u, v, h);
    enLn(a, b, '#4a4f57', 0.9); enLn(b, [b[0] + 2.2, b[1] + 0.6], '#4a4f57', 0.7);
    c.fillStyle = '#e8ecef'; c.fillRect(b[0] + 1.2, b[1] + 0.2, 2.2, 1); c.fillStyle = '#fff3b0'; c.fillRect(b[0] + 1.4, b[1] + 1.1, 1.8, 0.5);
  } };
}
// finestre con il telaio (drawHouseWindow) per gli edifici dei servizi
const SVW = (face, list, z0, z1, w = 0.12, frame = '#f4f0e6') => HW(face, list, z0, z1, w, { frame });

// ============ Presidio dei pompieri 1x1 ============
// rimessa aperta davanti con il camion vero, la parete di fondo con le tute e gli elmetti appesi, l'insegna bianca con lo
// stemma e la luce rossa; dietro la palazzina con le finestre vere e il condizionatore; torretta della sirena con le fasce
// di pietra e la sirena sulla punta; manichetta arrotolata sul fianco; piazzale con le strisce, idrante, birilli, lampione
function drawFireSmall1(c, x, y, base, r) {
  agSet(c, x, y, base, r);
  const { brick: BR, stone: ST, red: RED } = SVB;
  groundRect(c, x, y, base, [0.04, 0.36, 0.96, 0.98], r, '#a3a5aa');                   // piazzale
  groundRect(c, x, y, base, [0.14, 0.36, 0.62, 0.8], r, '#76787e');                    // pavimento della rimessa
  groundRect(c, x, y, base, [0.72, 0.56, 0.96, 0.96], r, '#5ead49');                   // aiuola nell'angolo
  if (DETAIL) {
    groundLine(c, x, y, base, r, [[0.14, 0.8], [0.14, 0.96], [0.62, 0.96], [0.62, 0.8]], '#f2d23c', 0.6);
    for (let k = 0; k < 4; k++) groundLine(c, x, y, base, r, [[0.04, 0.42 + k * 0.08], [0.1, 0.46 + k * 0.08]], '#f2d23c', 0.5);
  }
  const OB = [0.08, 0.08, 0.68, 0.34], TB = [0.7, 0.08, 0.92, 0.34];
  const pyramid = (bx, top, h) => {   // tetto a punta della torretta, con la sirena in cima
    const tip = pbPyramid([0.69, 0.07, 0.93, 0.35], (top - base) * STEP, h, '#8a3f37');
    if (!DETAIL) return;
    enLn(tip, [tip[0], tip[1] - 2.5], '#6b7077', 0.6);
    c.fillStyle = '#b4bac2'; c.beginPath(); c.moveTo(tip[0], tip[1] - 3.2); c.lineTo(tip[0] + 2.4, tip[1] - 4.2); c.lineTo(tip[0] + 2.4, tip[1] - 1.8); c.closePath(); c.fill();
    c.fillStyle = '#ff3b30'; c.beginPath(); c.arc(tip[0], tip[1] - 3, 0.7, 0, Math.PI * 2); c.fill();
  };
  drawParts2(c, x, y, base, r, [
    // palazzina dietro (spogliatoio e ufficio); sulla parete di fondo della rimessa le tute e gli elmetti
    { group: [
      { box: OB, h: 18, col: BR, doors: [
        ...SVW('-v', [0.16, 0.44], 3.5, 8.5), ...SVW('-v', [0.16, 0.44], 12, 16), ...SVW('-u', [0.15], 3.5, 8.5, 0.1), ...SVW('-u', [0.15], 12, 16, 0.1),
        ...SVW('+v', [0.2, 0.44], 12, 16),
        ...['-v', '+v'].map(f => ({ face: f, a: 0.08, b: 0.68, z0: 10, z1: 11, color: '#efe9dd' })), { face: '-u', a: 0.08, b: 0.34, z0: 10, z1: 11, color: '#efe9dd' },
        hAC('-v', 0.52, 12.5), hPipe('-u', 0.3, 17),
        { face: '+v', a: 0.17, b: 0.6, z0: 1.5, z1: 8, color: '#8f4a40', paint(cc, P) {   // tute gialle ed elmetti rossi appesi
          for (let k = 0; k < 4; k++) { const f = 0.1 + k * 0.26;
            sbFill(cc, [P(f - 0.07, 0.75), P(f + 0.07, 0.75), P(f + 0.06, 0.15), P(f - 0.06, 0.15)], '#e8b92a');
            aline(cc, P(f - 0.07, 0.45), P(f + 0.07, 0.45), '#d9d9d9', 1, 0.6);
            const h = P(f, 0.88); cc.fillStyle = '#d63a30'; cc.beginPath(); cc.ellipse(h[0], h[1], 1.1, 0.8, 0, 0, Math.PI * 2); cc.fill(); }
        } },
      ] },
      { box: [0.07, 0.07, 0.69, 0.35], h: 1.4, z: 18, col: ST, after(bx, top) {
        agFlatRoof([0.07, 0.07, 0.69, 0.35], top);
        oilPrism(0.14, 0.14, 0.28, 0.26, 19.4, 22, '#d6d9dc', '#e4e6e8');                // condizionatore sul tetto
        if (DETAIL) { const f = agP(0.21, 0.2, 22); c.strokeStyle = '#5b6068'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(f[0], f[1], 1.1, 0.55, 0, 0, Math.PI * 2); c.stroke(); }
      } },
    ] },
    // torretta della sirena: fasce di pietra, finestre, punta con la sirena
    { group: [
      { box: TB, h: 30, col: BR, doors: [
        ...['+v', '-v'].flatMap(f => [...SVW(f, [0.76], 13, 17.5, 0.1), ...SVW(f, [0.76], 21, 26, 0.1)]),
        ...['+u', '-u'].flatMap(f => [...SVW(f, [0.16], 13, 17.5, 0.1), ...SVW(f, [0.16], 21, 26, 0.1)]),
        ...['+v', '-v'].flatMap(f => [{ face: f, a: 0.7, b: 0.92, z0: 10, z1: 11, color: '#efe9dd' }, { face: f, a: 0.7, b: 0.92, z0: 19, z1: 20, color: '#efe9dd' }]),
        ...['+u', '-u'].flatMap(f => [{ face: f, a: 0.08, b: 0.34, z0: 10, z1: 11, color: '#efe9dd' }, { face: f, a: 0.08, b: 0.34, z0: 19, z1: 20, color: '#efe9dd' }]),
        hDoor('+v', 0.75, 0.87, 7, '#7a2e28'),
      ] },
      { box: [0.69, 0.07, 0.93, 0.35], h: 1.2, z: 30, col: ST, after(bx, top) { pyramid(bx, top, 8); } },
    ] },
    // muri della rimessa con gli spigoli di pietra; manichetta arrotolata sul fianco sinistro
    { box: [0.08, 0.36, 0.14, 0.8], h: 15, col: BR, doors: [
      ...SVW('-u', [0.42], 6, 11, 0.14), { face: '+v', a: 0.08, b: 0.14, z0: 0, z1: 15, color: '#e6dfcc' },
      { face: '-u', a: 0.62, b: 0.74, z0: 3.5, z1: 7.5, color: 'rgba(0,0,0,0)', paint(cc, P) {   // naspo con la manichetta arrotolata
        const m = P(0.5, 0.5); cc.fillStyle = '#8a9098'; cc.fillRect(m[0] - 0.3, m[1], 0.6, 2.2);
        cc.fillStyle = '#c8302a'; cc.beginPath(); cc.ellipse(m[0], m[1], 1.3, 1.5, 0, 0, Math.PI * 2); cc.fill();
        cc.strokeStyle = '#8f2520'; cc.lineWidth = 0.35; cc.beginPath(); cc.ellipse(m[0], m[1], 0.8, 1.0, 0, 0, Math.PI * 2); cc.stroke();
        cc.fillStyle = '#d9dde2'; cc.fillRect(m[0] - 0.35, m[1] - 0.35, 0.7, 0.7);
      } },
    ] },
    { box: [0.62, 0.36, 0.68, 0.8], h: 15, col: BR, doors: [...SVW('+u', [0.44], 6, 11, 0.14), { face: '+v', a: 0.62, b: 0.68, z0: 0, z1: 15, color: '#e6dfcc' }] },
    // tetto della rimessa: insegna bianca con lo stemma e la scritta, luce rossa, tetto piano con la barra delle luci
    { box: [0.06, 0.34, 0.7, 0.82], h: 3, z: 15, col: hflat('#f4f0e6', '#d8d2c4', '#c9c3b6'), doors: [
      ...['+v', '-v'].map(f => ({ face: f, a: 0.06, b: 0.7, z0: 0.3, z1: 0.9, color: '#c8443a' })),
      ...['+u', '-u'].map(f => ({ face: f, a: 0.34, b: 0.82, z0: 0.3, z1: 0.9, color: '#c8443a' })),
    ], after(bx, top) {
      agFlatRoof([0.06, 0.34, 0.7, 0.82], top);
      if (!DETAIL) return;
      const B = [0.06, 0.34, 0.7, 0.82];
      for (const f of ['+v', '+u', '-u']) {
        if (!sbSeen(f)) continue;
        const [a, b] = agFaceSpan(f, B), m = (a + b) / 2;
        svEmblem(f, B, a + 0.1, 16.9, 0.55);
        for (let k = 0; k < 6; k++) svRect(f, B, m - 0.12 + k * 0.05, m - 0.09 + k * 0.05, 16.3, 17.6, '#b8362e');   // scritta
      }
      const l = agP(0.62, 0.82, 18.6); c.fillStyle = '#ff4a3c'; c.beginPath(); c.arc(l[0], l[1] - 0.6, 1, 0, Math.PI * 2); c.fill();
    } },
    // il camion nella rimessa, col muso fuori
    pbVeh('fire', 0.38, 0.71, true, 0.27),
    svHydrant(0.86, 0.66), svCone(0.74, 0.46), svCone(0.8, 0.5),
    svBush(0.84, 0.84, 0.07), svLamp(0.94, 0.46, 13),
  ]);
}

// ============ Posto di polizia 1x1 ============
// (richiesta dell'utente del 09/12: piccolo da subito come il presidio dei pompieri, la stazione 2x2 si sblocca)
// palazzina bianca di due piani con le fasce blu e le finestre a nastro, targa blu con la stella, atrio di vetro con la
// pensilina blu, antenna e condizionatore sul tetto; posto auto con la volante vera, paletti, cespuglio e lampione
function drawPoliceSmall(c, x, y, base, r) { withRotSize(1, () => drawPoliceSmall1(c, x, y, base, r)); }
function drawPoliceSmall1(c, x, y, base, r) {
  agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [0.04, 0.04, 0.96, 0.96], r, '#bdbab2');                  // lastre
  groundRect(c, x, y, base, [0.62, 0.5, 0.96, 0.96], r, '#55585f');                   // posto auto
  groundRect(c, x, y, base, [0.04, 0.8, 0.2, 0.96], r, '#5ead49');                    // aiuola
  if (DETAIL) {
    groundLine(c, x, y, base, r, [[0.66, 0.54], [0.66, 0.92]], '#e8e8e8', 0.5);
    groundLine(c, x, y, base, r, [[0.92, 0.54], [0.92, 0.92]], '#e8e8e8', 0.5);
    groundLine(c, x, y, base, r, [[0.62, 0.5], [0.96, 0.5]], '#3f6fd9', 0.8);
    for (let k = 1; k < 4; k++) groundLine(c, x, y, base, r, [[0.04 + k * 0.14, 0.62], [0.04 + k * 0.14, 0.96]], '#a9a69e', 0.35);
  }
  const W = hflat('#f2f4f6', '#cdd3da', '#8a919c'), BLUE = '#2f55b0', GLASS = '#9fc4e0';
  const MB = [0.06, 0.06, 0.58, 0.6];
  const band = (f, z0, z1) => { const [a, b] = f[1] === 'v' ? [MB[0], MB[2]] : [MB[1], MB[3]]; return { face: f, a, b, z0, z1, color: BLUE }; };
  const RIB = { '+v': [0.24, 0.53], '-v': [0.11, 0.53], '+u': [0.12, 0.54], '-u': [0.12, 0.54] };
  const star = (p, R) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * 0.45 : R; c.lineTo(p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr); } c.closePath(); c.fill(); };
  drawParts2(c, x, y, base, r, [
    { group: [
      { box: MB, h: 20, col: W, doors: [
        ...['+v', '-v', '+u', '-u'].flatMap(f => [band(f, 8.5, 9.8), band(f, 18.6, 20)]),
        ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: RIB[f][0], b: RIB[f][1], z0: 11.5, z1: 16.5, color: GLASS })),
        { face: '+v', a: 0.4, b: 0.52, z0: 3, z1: 7.5, color: GLASS }, { face: '-v', a: 0.14, b: 0.5, z0: 3, z1: 7.5, color: GLASS },
        { face: '+u', a: 0.16, b: 0.34, z0: 3, z1: 7.5, color: GLASS }, { face: '-u', a: 0.3, b: 0.52, z0: 3, z1: 7.5, color: GLASS },
        { face: '+v', a: 0.09, b: 0.2, z0: 11.5, z1: 16.5, color: BLUE, paint(cc, P) {   // targa blu con la stella
          cc.fillStyle = '#ffd966'; const m = P(0.5, 0.55); const p = m;
          cc.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.75 : 1.7; cc.lineTo(p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr); } cc.closePath(); cc.fill();
          if (DETAIL) { const l = P(0.2, 0.15), q = P(0.8, 0.15); aline(cc, l, q, '#ffffff', 1, 0.5); }
        } },
      ], after(bx, top) {
        agFlatRoof(MB, top);
        if (!DETAIL) return;   // montanti delle finestre a nastro
        for (const f of ['+u', '-u', '+v', '-v']) { if (!sbSeen(f)) continue; const [a, b] = RIB[f];
          for (let t = a + 0.1; t < b - 0.03; t += 0.1) enLn(agFacePt(f, MB, t, 11.5), agFacePt(f, MB, t, 16.5), '#e4e8ec', 0.5); }
      } },
      { box: [0.14, 0.14, 0.26, 0.24], h: 3, z: 20, col: hflat('#d6d9dc', '#b4b9be', '#e4e6e8'), after() {   // condizionatore
        if (DETAIL) { const p = agP(0.2, 0.19, 23.1); c.strokeStyle = '#5b6068'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(p[0], p[1], 1.1, 0.55, 0, 0, Math.PI * 2); c.stroke(); }
      } },
      // antenna: basamento, palo a traliccio, parabola col braccio, stilo con la luce rossa
      { box: [0.4, 0.14, 0.5, 0.24], h: 1.4, z: 20, col: hflat('#b4b9be', '#8f959b', '#c9cdd1'), after() {
        const z0 = 21.4, z1 = 34, b0 = agP(0.45, 0.19, z0), t0 = agP(0.45, 0.19, z1), hw = 0.8;
        const L = (x0, y0, x1, y1, w = 0.4) => enLn([b0[0] + x0, y0], [b0[0] + x1, y1], '#8a9098', w);
        L(-hw, b0[1], -hw * 0.6, t0[1], 0.55); L(hw, b0[1], hw * 0.6, t0[1], 0.55);
        if (DETAIL) for (let yy = b0[1], k = 0; yy > t0[1] + 1.5; yy -= 2.4, k++) L(k % 2 ? hw * 0.8 : -hw * 0.8, yy, k % 2 ? -hw * 0.7 : hw * 0.7, yy - 2.4, 0.3);
        enLn(t0, [t0[0], t0[1] - 4.5], '#5b6068', 0.4);
        c.fillStyle = Math.sin(animT * 2.5) > 0 ? '#ff3b30' : '#8a2a24'; animSeen = true; c.beginPath(); c.arc(t0[0], t0[1] - 4.5, 0.6, 0, Math.PI * 2); c.fill();
        const d = agP(0.45, 0.19, 29), cx = d[0] + hw + 2;
        enLn([d[0] + hw * 0.7, d[1]], [cx - 0.5, d[1]], '#6b7077', 0.45);
        c.fillStyle = '#c9cdd1'; c.beginPath(); c.ellipse(cx, d[1], 1.2, 1.9, -0.25, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#f2f4f6'; c.beginPath(); c.ellipse(cx + 0.3, d[1], 0.9, 1.5, -0.25, 0, Math.PI * 2); c.fill();
      } },
    ] },
    // atrio di vetro con la pensilina blu e la stella
    { group: [
      { box: [0.14, 0.6, 0.38, 0.73], h: 9, col: hflat('#9fc4e0', '#7fa8c8', '#5f7fa3'), after() {
        if (!DETAIL) return; const Bb = [0.14, 0.6, 0.38, 0.73];
        for (const f of ['+v', '+u', '-u']) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, Bb); for (let t = a + 0.06; t < b - 0.02; t += 0.06) enLn(agFacePt(f, Bb, t, 0), agFacePt(f, Bb, t, 9), '#e4e8ec', 0.5); }
      } },
      { box: [0.11, 0.6, 0.41, 0.8], h: 1.5, z: 9, col: hflat('#3f6fd9', '#2f55b0', '#2f55b0'), after() {
        if (!DETAIL || !sbSeen('+v')) return;
        c.fillStyle = '#ffd966'; star(agP(0.26, 0.8, 9.75), 1.5);
      } },
    ] },
    pbVeh('police', 0.79, 0.73, true, 0.15, '#f4f4f4'),
    ...[0.46, 0.54].map(u => ({ box: [u - 0.015, 0.7, u + 0.015, 0.73], h: 2.5, cyl: true, col: { l: '#4a4f57', r: '#3a3f47', t: '#f2c230' } })),   // paletti
    svBush(0.12, 0.88, 0.06),
  ]);
}

// ============ Caserma dei vigili del fuoco 3x3 ============
// rimessa di mattoni con quattro portoni (due aperti: i camion sono fuori), cornici di pietra, fascia bianca con lo stemma
// e i numeri, sirena e lucernari sul tetto; palazzina degli uffici con le finestre vere, la porta con la pensilina e la
// bandiera della città; torre delle manichette con le fasce di pietra, le aperture in cima e il tetto a punta; campo delle
// esercitazioni con la torre di cemento, la scala appoggiata, i copertoni, i birilli e la manichetta stesa a terra
function drawFireStation3(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const { brick: BR, stone: ST, red: RED, steel: STEEL } = SVB;
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#5ead49');                  // prato
  groundRect(c, ax, ay, base, [0.06, 1.6, 2.1, 2.96], r, '#a3a5aa');                    // piazzale
  groundRect(c, ax, ay, base, [2.1, 1.62, 2.94, 2.94], r, '#a8503f');                   // campo delle esercitazioni
  groundRect(c, ax, ay, base, [2.06, 0.06, 2.94, 0.86], r, '#b9b4a6');                  // ghiaia dietro
  groundRect(c, ax, ay, base, [2.38, 1.58, 2.6, 2.96], r, '#c9c4b8');                   // vialetto della palazzina
  if (DETAIL) {
    for (let u = 0.5; u < 2.1; u += 0.46) groundLine(c, ax, ay, base, r, [[u, 1.62], [u, 2.94]], '#8f9196', 0.4);   // giunti del cemento
    groundLine(c, ax, ay, base, r, [[0.1, 2.9], [2.06, 2.9]], '#f2d23c', 0.8);
    for (const u of [0.2, 0.66]) groundLine(c, ax, ay, base, r, [[u, 1.62], [u, 2.4], [u + 0.38, 2.4], [u + 0.38, 1.62]], '#f2d23c', 0.5);
    groundLine(c, ax, ay, base, r, [[2.2, 2.6], [2.35, 2.75], [2.55, 2.7], [2.7, 2.85], [2.88, 2.8]], '#d83a30', 1.1);   // manichetta stesa
    groundLine(c, ax, ay, base, r, [[2.12, 1.64], [2.92, 1.64], [2.92, 2.92], [2.12, 2.92]], '#ffffff', 0.5, true);
  }
  const BB = [0.12, 0.18, 2.02, 1.6], OF = [2.14, 0.9, 2.86, 1.58], TW_ = [2.2, 0.2, 2.72, 0.76];
  const DOORS = [0.2, 0.66, 1.12, 1.58], W = 0.38;
  drawParts2(c, ax, ay, base, r, [
    // rimessa
    { group: [
      { box: BB, h: 20, col: BR, doors: [
        ...DOORS.map((a, i) => ({ face: '+v', a: a - 0.03, b: a + W + 0.03, z0: 0, z1: 13, color: '#e6dfcc' })),   // cornici di pietra
        ...DOORS.map((a, i) => i < 2 ? { face: '+v', a, b: a + W, z0: 0, z1: 12, color: '#2e2f34', paint(cc, P) {   // portone aperto: dentro scuro, le doghe tirate su
          sbFill(cc, [P(0, 0.86), P(1, 0.86), P(1, 1), P(0, 1)], '#d9d4c8'); aline(cc, P(0, 0.93), P(1, 0.93), '#a8a296', 1, 0.4);
          sbFill(cc, [P(0.06, 0), P(0.94, 0), P(0.94, 0.12), P(0.06, 0.12)], '#45474d');
        } } : { face: '+v', a, b: a + W, z0: 0, z1: 12, color: '#d43c33', paint(cc, P, q) {   // portone chiuso rosso con le doghe e la fila di vetri
          sbFill(cc, q, '#d43c33'); for (let z = 0.12; z < 1; z += 0.11) aline(cc, P(0, z), P(1, z), '#9a2a24', 1, 0.4);
          for (let k = 0; k < 4; k++) sbFill(cc, [P(0.06 + k * 0.23, 0.6), P(0.24 + k * 0.23, 0.6), P(0.24 + k * 0.23, 0.72), P(0.06 + k * 0.23, 0.72)], '#9fc4e0');
        } }),
        { face: '+v', a: 0.12, b: 2.02, z0: 14, z1: 17.6, color: '#f4f0e6' },
        ...SVW('-v', [0.25, 0.6, 0.95, 1.3, 1.65], 4, 9, 0.14), ...SVW('-v', [0.25, 0.6, 0.95, 1.3, 1.65], 12.5, 17, 0.14),
        ...SVW('-u', [0.35, 0.75, 1.15], 4, 9, 0.14), ...SVW('-u', [0.35, 0.75, 1.15], 12.5, 17, 0.14),
        ...SVW('+u', [0.35, 0.75, 1.15], 12.5, 17, 0.14), hDoor('+u', 0.4, 0.56, 8.5, '#7a2e28'),
        ...['-v', '-u', '+u'].map(f => { const [a, b] = agFaceSpan(f, BB); return { face: f, a, b, z0: 10.2, z1: 11.2, color: '#efe9dd' }; }),
        hPipe('-v', 1.0, 19.5), hPipe('-u', 0.95, 19.5),
      ], after(bx, top) {
        if (!DETAIL || !sbSeen('+v')) return;
        svEmblem('+v', BB, 1.07, 15.8, 0.8);
        for (const [i, a] of DOORS.entries()) {   // numeri rossi sopra i portoni
          const m = a + W / 2; svRect('+v', BB, m - 0.04, m + 0.04, 14.6, 17, '#c8443a'); svRect('+v', BB, m - 0.02, m + 0.02, 15.2, 16.4, '#f4f0e6');
          void i;
        }
      } },
      { box: [0.1, 0.16, 2.04, 1.62], h: 1.5, z: 20, col: ST, after(bx, top) {
        agFlatRoof([0.1, 0.16, 2.04, 1.62], top);
        agSkylight(0.3, 0.5, 0.7, 0.8, top); agSkylight(1.3, 0.5, 1.7, 0.8, top);
        oilPrism(0.35, 1.05, 0.55, 1.25, 21.5, 24.5, '#d6d9dc', '#e4e6e8'); oilPrism(1.45, 1.05, 1.65, 1.25, 21.5, 24.5, '#d6d9dc', '#e4e6e8');
        if (!DETAIL) return;
        for (const u of [0.45, 1.55]) { const f = agP(u, 1.15, 24.5); c.strokeStyle = '#5b6068'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(f[0], f[1], 1.5, 0.75, 0, 0, Math.PI * 2); c.stroke(); }
        const s0 = agP(1.0, 0.75, 21.5), s1 = agP(1.0, 0.75, 29);                          // sirena sul palo
        enLn(s0, s1, '#6b7077', 0.7);
        c.fillStyle = '#b4bac2'; for (const dx of [-1, 1]) { c.beginPath(); c.moveTo(s1[0], s1[1]); c.lineTo(s1[0] + dx * 3, s1[1] - 1.3); c.lineTo(s1[0] + dx * 3, s1[1] + 1.3); c.closePath(); c.fill(); }
        c.fillStyle = '#e8463c'; c.beginPath(); c.arc(s1[0], s1[1] - 1.6, 0.9, 0, Math.PI * 2); c.fill();
      } },
    ] },
    // palazzina degli uffici
    { group: [
      { box: OF, h: 16, col: { l: '#efe7d6', r: '#cfc5b0', t: '#9aa1a8' }, doors: [
        hDoor('+v', 2.42, 2.58, 8, '#7a2e28'), ...SVW('+v', [2.2, 2.68], 3, 7.5, 0.1), ...SVW('+v', [2.2, 2.44, 2.68], 10, 14, 0.1),
        ...SVW('+u', [1.0, 1.32], 3, 7.5, 0.12), ...SVW('+u', [1.0, 1.32], 10, 14, 0.12), ...SVW('-v', [2.25, 2.55], 3, 7.5, 0.12), ...SVW('-v', [2.25, 2.55], 10, 14, 0.12),
        ...SVW('-u', [1.05, 1.3], 10, 14, 0.12),
        ...['+v', '-v'].map(f => ({ face: f, a: 2.14, b: 2.86, z0: 8.6, z1: 9.4, color: '#c8443a' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.9, b: 1.58, z0: 8.6, z1: 9.4, color: '#c8443a' })),
        hAC('-v', 2.68, 4),
      ], after(bx, top) { agFlatRoof(OF, top, '#8a9098'); } },
      { box: [2.36, 1.58, 2.64, 1.74], h: 1, z: 9, col: hflat('#c8443a', '#a3352d', '#e0564c') },   // pensilina sopra la porta
    ] },
    pbFlag(2.9, 1.66, 22, ['#3f6fd9', '#f2c230', '#3f6fd9']),
    // torre delle manichette
    { group: [
      { box: TW_, h: 44, col: BR, doors: [
        ...['+v', '-v'].flatMap(f => [...SVW(f, [2.4], 9, 14, 0.12), ...SVW(f, [2.4], 20, 25, 0.12), ...SVW(f, [2.4], 31, 36, 0.12)]),
        ...['+u', '-u'].flatMap(f => [...SVW(f, [0.42], 20, 25, 0.12), ...SVW(f, [0.42], 31, 36, 0.12)]),
        ...['+v', '-v'].flatMap(f => [17, 28, 39].map(z => ({ face: f, a: 2.2, b: 2.72, z0: z, z1: z + 1.2, color: '#efe9dd' }))),
        ...['+u', '-u'].flatMap(f => [17, 28, 39].map(z => ({ face: f, a: 0.2, b: 0.76, z0: z, z1: z + 1.2, color: '#efe9dd' }))),
        ...['+v', '-v'].map(f => ({ face: f, a: 2.34, b: 2.58, z0: 40.6, z1: 43.4, color: '#2e2f34' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.36, b: 0.6, z0: 40.6, z1: 43.4, color: '#2e2f34' })),
        hDoor('+v', 2.38, 2.54, 7, '#7a2e28'),
      ] },
      { box: [2.18, 0.18, 2.74, 0.78], h: 1.5, z: 44, col: ST, after(bx, top) {
        const tip = pbPyramid([2.18, 0.18, 2.74, 0.78], 45.5, 11, '#8a3f37');
        enLn(tip, [tip[0], tip[1] - 4], '#9aa1a9', 0.5); c.fillStyle = '#e8c23a'; c.beginPath(); c.arc(tip[0], tip[1] - 4, 0.6, 0, Math.PI * 2); c.fill();
      } },
    ] },
    // torre delle esercitazioni con la scala rossa appoggiata
    { group: [
      { box: [2.32, 2.06, 2.76, 2.5], h: 26, col: SVB.concrete, doors: [
        ...['+v', '-v', '+u', '-u'].flatMap(f => { const o = f[1] === 'v' ? 2.32 : 2.06; return [4, 12, 20].map(z => ({ face: f, a: o + 0.13, b: o + 0.31, z0: z, z1: z + 4.5, color: '#3a3a3a' })); }),
        ...['+v', '-v'].map(f => ({ face: f, a: 2.32, b: 2.76, z0: 24.5, z1: 26, color: '#c8443a' })), ...['+u', '-u'].map(f => ({ face: f, a: 2.06, b: 2.5, z0: 24.5, z1: 26, color: '#c8443a' })),
        { face: '-u', a: 2.12, b: 2.2, z0: 0, z1: 24, over: true, color: 'rgba(0,0,0,0)', paint(cc, P) {   // scala sulla faccia
          aline(cc, P(0, 0), P(0, 1), '#d83a30', 1, 0.7); aline(cc, P(1, 0), P(1, 1), '#d83a30', 1, 0.7);
          for (let z = 0.05; z < 1; z += 0.07) aline(cc, P(0, z), P(1, z), '#d83a30', 1, 0.45);
        } },
      ] },
      { box: [2.3, 2.04, 2.78, 2.52], h: 1, z: 26, col: SVB.concrete, after(bx, top) {
        if (!DETAIL) return; const B = [2.3, 2.04, 2.78, 2.52];   // ringhiera sul tetto
        for (const f of ['+u', '+v', '-u', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); enLn(agFacePt(f, B, a, 30), agFacePt(f, B, b, 30), '#d83a30', 0.5); for (let t = a; t <= b + 1e-6; t += 0.12) enLn(agFacePt(f, B, t, 27), agFacePt(f, B, t, 30), '#d83a30', 0.4); }
      } },
    ] },
    pbVeh('fire', 0.39, 2.04, true, 0.3), pbVeh('fire', 0.85, 2.04, true, 0.3),
    svTires(2.24, 2.76), svTires(2.4, 2.84, 2), svCone(2.86, 1.74), svCone(2.86, 1.94), svCone(2.86, 2.14),
    svHydrant(2.02, 2.8), svLamp(0.1, 2.92), svLamp(1.2, 2.92),
    bench(2.25, 1.78, true),
    partTree(c, ax, ay, base, 0.18, 0.14, 3), partTree(c, ax, ay, base, 2.84, 0.94, 8),
  ]);
}

// ============ Ospedale 4x4 ============
// torre bianca di sette piani con le fasce verde acqua, le finestre a nastro coi montanti, il vano scala di vetro e la
// grande croce rossa; sul tetto l'eliporto con le luci, il locale macchine e i condizionatori. Davanti l'atrio di vetro
// con la pensilina e l'insegna, il giro per scendere dall'auto; a sinistra il parcheggio, in mezzo il giardino con la
// fontana e le panchine; a destra il pronto soccorso con la fascia rossa, i due portoni, la tettoia e le ambulanze;
// dietro i serbatoi dell'ossigeno e il generatore
function drawHospital(c, ax, ay, base, r) { withRotSize(4, () => drawHospital4(c, ax, ay, base, r)); }
function drawHospital4(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const TEAL = '#3aa3a0', GLASS = '#8fc3e0', WH = SVB.white;
  groundRect(c, ax, ay, base, [0.04, 0.04, 3.96, 3.96], r, '#5ead49');
  groundRect(c, ax, ay, base, [0.06, 2.66, 1.16, 3.94], r, '#5d6066');                   // parcheggio
  groundRect(c, ax, ay, base, [0.6, 2.2, 2.5, 2.62], r, '#6a6d73');                       // giro davanti all'atrio
  groundRect(c, ax, ay, base, [1.22, 2.6, 1.78, 3.98], r, '#6a6d73');                     // strada d'ingresso
  groundRect(c, ax, ay, base, [2.86, 2.54, 3.94, 3.94], r, '#7a7d83');                    // piazzale del pronto soccorso
  groundRect(c, ax, ay, base, [0.6, 1.98, 2.5, 2.2], r, '#d8d4ca');                       // marciapiede davanti all'atrio
  groundRect(c, ax, ay, base, [0.06, 0.06, 0.32, 2.0], r, '#c9c4b8');                     // area tecnica dietro
  groundPath(c, ax, ay, base, r, [[1.82, 3.0], [2.3, 3.2], [2.82, 3.0]], 0.1, '#dccaa0');   // vialetto del giardino
  if (DETAIL) {
    for (const v of [2.72, 3.36]) for (let u = 0.12; u < 1.16; u += 0.25) groundLine(c, ax, ay, base, r, [[u, v], [u, v + 0.52]], '#e8e8e8', 0.5);
    groundLine(c, ax, ay, base, r, [[1.5, 2.66], [1.5, 3.92]], '#f2d23c', 0.5);
    groundLine(c, ax, ay, base, r, [[2.9, 3.9], [3.9, 3.9], [3.9, 2.58]], '#e84a3c', 0.9);
    for (let k = 0; k < 5; k++) groundLine(c, ax, ay, base, r, [[0.9 + k * 0.12, 2.24], [0.9 + k * 0.12, 2.58]], '#f4f4f4', 0.9);   // strisce pedonali
    groundLine(c, ax, ay, base, r, [[3.2, 3.5], [3.6, 3.5]], '#e84a3c', 0.6);
  }
  flowerStrip(c, ax, ay, base, r, 2.0, 3.6, 2.7, 3.82, 5);
  const TB = [0.4, 0.3, 2.7, 1.6], LB = [0.66, 1.6, 2.44, 1.98], EB = [2.9, 0.5, 3.86, 2.4];
  const FL = [4, 11.5, 19, 26.5, 34, 41.5, 49];
  drawParts2(c, ax, ay, base, r, [
    // torre principale + tetto con l'eliporto (un gruppo: il tetto non resta coperto)
    { group: [
      { box: TB, h: 56, col: WH, doors: [
        ...['+v', '-v', '+u', '-u'].flatMap(f => { const [a, b] = agFaceSpan(f, TB); return FL.flatMap(z => [
          { face: f, a: a + 0.08, b: b - 0.08, z0: z, z1: z + 4.6, color: GLASS },
          { face: f, a, b, z0: z + 5.2, z1: z + 6.2, color: TEAL }]); }),
        { face: '+v', a: 1.38, b: 1.72, z0: 0, z1: 55, color: '#b8dcef' },   // vano scala di vetro
      ], after(bx, top) {
        if (DETAIL) for (const f of ['+u', '-u', '+v', '-v']) {   // montanti delle finestre a nastro
          if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, TB);
          for (let t = a + 0.2; t < b - 0.1; t += 0.16) { if (f === '+v' && t > 1.36 && t < 1.74) continue; for (const z of FL) enLn(agFacePt(f, TB, t, z), agFacePt(f, TB, t, z + 4.6), '#eef2f5', 0.6); }
          if (f === '+v') for (let z = 3; z < 55; z += 3.75) enLn(agFacePt(f, TB, 1.38, z), agFacePt(f, TB, 1.72, z), '#e8f4fa', 0.4);
        }
        // croce rossa grande in alto sulle facce che si vedono
        if (sbSeen('+v')) svCross('+v', TB, 0.85, 50.5, 0.26, 5.5); else if (sbSeen('-v')) svCross('-v', TB, 2.25, 50.5, 0.26, 5.5);
        if (sbSeen('+u')) svCross('+u', TB, 0.7, 50.5, 0.26, 5.5); else if (sbSeen('-u')) svCross('-u', TB, 0.7, 50.5, 0.26, 5.5);
      } },
      { box: [0.38, 0.28, 2.72, 1.62], h: 1.6, z: 56, col: hflat('#e8ecf0', '#c8ced6', '#dfe4ea'), after(bx, top) {
        agFlatRoof([0.38, 0.28, 2.72, 1.62], top, '#a9b0b8');
        const cu = 1.75, cv = 0.95, P = (du, dv) => agP(cu + du, cv + dv, 57.7);
        const ring = (rr, n = 28) => Array.from({ length: n }, (_, k) => { const t = k / n * Math.PI * 2; return P(Math.cos(t) * rr, Math.sin(t) * rr); });
        sbFill(c, ring(0.6), '#4f545b'); sbFill(c, ring(0.5), '#5f646b');
        if (DETAIL) {
          c.strokeStyle = '#f2d23c'; c.lineWidth = 0.9; c.beginPath(); ring(0.5).forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke();
          const H = (a, b, d, e) => enLn(P(a, b), P(d, e), '#ffffff', 1.4);   // la H, nel piano del tetto
          H(-0.16, -0.2, -0.16, 0.2); H(0.16, -0.2, 0.16, 0.2); H(-0.16, 0, 0.16, 0);
          animSeen = true; const on = Math.sin(animT * 3) > 0;
          ring(0.6, 8).forEach(p => { c.fillStyle = on ? '#9dff8a' : '#3f8a3a'; c.fillRect(p[0] - 0.6, p[1] - 0.6, 1.2, 1.2); });
        }
        oilPrism(0.55, 0.42, 0.95, 0.8, 57.6, 63, '#dfe4ea', '#eef1f4');                   // locale macchine
        oilPrism(2.35, 1.2, 2.58, 1.45, 57.6, 60.4, '#d6d9dc', '#e4e6e8'); oilPrism(2.35, 0.45, 2.58, 0.7, 57.6, 60.4, '#d6d9dc', '#e4e6e8');
        if (DETAIL) for (const [u, v] of [[2.465, 1.325], [2.465, 0.575]]) { const f = agP(u, v, 60.4); c.strokeStyle = '#5b6068'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(f[0], f[1], 1.5, 0.75, 0, 0, Math.PI * 2); c.stroke(); }
      } },
    ] },
    // atrio di vetro con l'insegna, pensilina con i pilastri
    { group: [
      { box: LB, h: 12, col: hflat('#9fc4e0', '#7fa8c8', '#5f7fa3'), doors: [
        { face: '+v', a: 1.38, b: 1.62, z0: 0, z1: 8, color: '#5f8fb0' },
        ...['+v', '+u', '-u'].map(f => { const [a, b] = agFaceSpan(f, LB); return { face: f, a, b, z0: 9.4, z1: 12, color: '#f4f6f8' }; }),
      ], after() {
        if (!DETAIL) return;
        for (const f of ['+v', '+u', '-u']) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, LB);
          for (let t = a + 0.12; t < b - 0.02; t += 0.12) enLn(agFacePt(f, LB, t, 0), agFacePt(f, LB, t, 9.4), '#e4e8ec', 0.6);
          enLn(agFacePt(f, LB, a, 4.6), agFacePt(f, LB, b, 4.6), '#e4e8ec', 0.4); }
        if (sbSeen('+v')) { svCross('+v', LB, 0.82, 10.7, 0.07, 1.2); for (let k = 0; k < 7; k++) svRect('+v', LB, 0.94 + k * 0.06, 0.98 + k * 0.06, 10.1, 11.3, '#2f8582'); }
      } },
      { box: [0.64, 1.58, 2.46, 2.0], h: 1, z: 12, col: hflat('#e8ecf0', '#c8ced6', '#dfe4ea'), after(bx, top) { agFlatRoof([0.64, 1.58, 2.46, 2.0], top, '#a9b0b8'); } },
      { box: [1.18, 2.28, 1.22, 2.32], h: 9, col: SVB.steel }, { box: [1.78, 2.28, 1.82, 2.32], h: 9, col: SVB.steel },
      { box: [1.12, 1.98, 1.88, 2.38], h: 1.4, z: 9, col: hflat(TEAL, '#2f8582', '#4fb8b5') },
    ] },
    // pronto soccorso
    { group: [
      { box: EB, h: 18, col: WH, doors: [
        { face: '+v', a: 3.0, b: 3.34, z0: 0, z1: 9, color: '#d8dde4', paint(cc, P, q) { sbFill(cc, q, '#cfd5dc'); for (let z = 0.12; z < 1; z += 0.12) aline(cc, P(0, z), P(1, z), '#9aa1a9', 1, 0.4); } },
        { face: '+v', a: 3.44, b: 3.76, z0: 0, z1: 9, color: '#8fc3e0' },
        ...['+v', '-v'].map(f => ({ face: f, a: 2.9, b: 3.86, z0: 11, z1: 14, color: '#e0342c' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.5, b: 2.4, z0: 11, z1: 14, color: '#e0342c' })),
        ...SVW('+u', [0.65, 1.0, 1.35, 1.7, 2.05], 4, 9, 0.16), ...SVW('+u', [0.65, 1.0, 1.35, 1.7, 2.05], 14.6, 17.2, 0.16),
        ...SVW('-v', [3.05, 3.45], 4, 9, 0.18), ...SVW('-u', [1.7, 2.05], 4, 9, 0.16),
        hAC('-v', 3.65, 14.8),
      ], after(bx, top) {
        agFlatRoof(EB, top);
        if (DETAIL && sbSeen('+v')) { svCross('+v', EB, 3.1, 12.5, 0.07, 1.3); for (let k = 0; k < 8; k++) svRect('+v', EB, 3.2 + k * 0.055, 3.235 + k * 0.055, 11.8, 13.2, '#ffffff'); }
        if (DETAIL && sbSeen('+u')) svCross('+u', EB, 1.45, 12.5, 0.07, 1.3);
      } },
    ] },
    // tettoia delle ambulanze
    { group: [
      { box: [2.96, 2.76, 3.0, 2.8], h: 10, col: SVB.steel }, { box: [3.76, 2.76, 3.8, 2.8], h: 10, col: SVB.steel },
      { box: [2.9, 2.4, 3.86, 2.84], h: 1.4, z: 10, col: hflat('#e0342c', '#b82a24', '#f05a50') },
    ] },
    pbVeh('ambulance', 3.17, 3.3, true, 0.25), pbVeh('ambulance', 3.6, 3.3, true, 0.25),
    // parcheggio: due file di auto
    ...[0.25, 0.5, 0.75, 1.0].flatMap(u => [agVehicle('car', u, 2.98, true), agVehicle('car', u, 3.62, true)]),
    // giardino: fontana, panchine, alberi
    fountainPart(c, ax, ay, base, 2.3, 3.2, 0.16, 1),
    bench(2.0, 3.42, true), bench(2.6, 3.42, true),
    // retro: serbatoi dell'ossigeno con la recinzione, generatore
    ...[0.6, 1.0].map(v => ({ box: [0.1, v - 0.11, 0.3, v + 0.11], h: 18, cyl: true, col: { l: '#f2f4f6', r: '#c9ced4', t: '#e6e9ec', band: [0.25, 0.75], bandColor: '#3a8fd0' } })),
    { box: [0.1, 1.3, 0.3, 1.7], h: 7, col: hflat('#3f8a4a', '#2f6f3a', '#4f9a5a'), doors: [...['+u', '-u'].map(f => ({ face: f, a: 1.36, b: 1.64, z0: 1.5, z1: 5.5, color: '#2a5f34' }))] },
    svLamp(0.62, 2.5), svLamp(2.48, 2.5), svLamp(1.16, 3.9), svLamp(2.86, 3.9),
    partTree(c, ax, ay, base, 0.2, 2.3, 3), partTree(c, ax, ay, base, 3.8, 0.22, 8), partTree(c, ax, ay, base, 2.72, 2.8, 11),
  ]);
}

// ============ Cimitero 3x4 ============
// muro di pietra con il cappello e i pilastri, cancello di ferro battuto con l'arco; viale di ghiaia con i bordi fino alla
// cappella (campanile a vela con la campana, rosone, scalini, contrafforti); cappelle di famiglia sul fondo, muro dei
// loculi con i fiori, lapidi di forme diverse (dritte, tonde, croci, obelischi, tombe col coperchio), lumini rossi,
// fontanella con gli annaffiatoi, cipressi lungo il muro e panchine
function drawCemetery34(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const wallC = { l: '#cfc8b8', r: '#aba493', t: '#e2dccd' }, capC = hflat('#e6e0d2', '#c4bdac', '#f0ebdf');
  const stoneC = hflat('#c9c9c4', '#a3a39e', '#dcdcd6'), darkC = hflat('#8f9196', '#6f7176', '#a6a8ad'), marbleC = hflat('#f2f0ea', '#d6d3cb', '#fbfaf6');
  const gravel = '#d6cdb6';
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 3.96], r, '#5f9e4f');
  groundRect(c, ax, ay, base, [1.3, 1.0, 1.7, 3.96], r, gravel);
  groundRect(c, ax, ay, base, [0.16, 2.32, 2.84, 2.56], r, gravel);
  groundRect(c, ax, ay, base, [0.92, 0.86, 2.08, 1.06], r, gravel);
  if (DETAIL) {   // bordi di pietra dei viali
    for (const u of [1.3, 1.7]) groundLine(c, ax, ay, base, r, [[u, 1.06], [u, 2.32]], '#b9b09a', 0.5), groundLine(c, ax, ay, base, r, [[u, 2.56], [u, 3.88]], '#b9b09a', 0.5);
    for (const v of [2.32, 2.56]) groundLine(c, ax, ay, base, r, [[0.16, v], [1.3, v]], '#b9b09a', 0.5), groundLine(c, ax, ay, base, r, [[1.7, v], [2.6, v]], '#b9b09a', 0.5);
  }
  const graves = [];
  const rowsV = [1.3, 1.66, 2.02, 2.86, 3.22, 3.58];
  const cols = [[0.34, 0.6, 0.86, 1.12], [1.88, 2.14, 2.4]];
  for (const v of rowsV) for (const side of cols) for (const u of side) {
    const k = hash(Math.round(u * 10), Math.round(v * 10), 17);
    if (k < 0.1) continue;
    const pick = Math.floor(hash(Math.round(u * 10), Math.round(v * 10), 23) * 6);
    // tomba: lastra di pietra (o d'erba) con i fiori e il lumino
    const slab = pick === 5 ? marbleC : pick === 4 ? stoneC : hflat('#4f8a40', '#3f7233', '#58974a');
    graves.push({ box: [u - 0.07, v + 0.02, u + 0.07, v + 0.22], h: pick >= 4 ? 1.6 : 0.8, col: slab, after(bx, top) {
      if (!DETAIL) return;
      const p = agP(u, v + 0.08, (top - base) * STEP), q = agP(u + 0.04, v + 0.15, (top - base) * STEP);
      if (k > 0.35) { c.fillStyle = ['#e84a6a', '#f2d23c', '#ffffff', '#b07aff'][Math.floor(k * 40) % 4]; c.fillRect(p[0] - 1, p[1] - 0.8, 2, 1.2); c.fillStyle = '#3f8a3a'; c.fillRect(p[0] - 0.6, p[1] + 0.2, 1.2, 0.5); }
      if (k > 0.55) { c.fillStyle = '#c8302a'; c.fillRect(q[0] - 0.45, q[1] - 1.4, 0.9, 1.4); c.fillStyle = '#ffd36a'; c.fillRect(q[0] - 0.2, q[1] - 1.9, 0.4, 0.5); }   // lumino
    } });
    if (pick === 0) graves.push({ group: [{ box: [u - 0.015, v - 0.03, u + 0.015, v], h: 7.5, col: darkC }, { box: [u - 0.06, v - 0.03, u + 0.06, v], h: 1.3, z: 4.6, col: darkC }] });   // croce
    else if (pick === 1 && k > 0.6) graves.push({ group: [   // obelisco
      { box: [u - 0.05, v - 0.05, u + 0.05, v + 0.01], h: 1.5, col: stoneC },
      { box: [u - 0.025, v - 0.035, u + 0.025, v - 0.005], h: 7, z: 1.5, col: marbleC, after(bx, top) { const t = agP(u, v - 0.02, (top - base) * STEP + 2), a = agP(u - 0.025, v - 0.005, (top - base) * STEP), b = agP(u + 0.025, v - 0.005, (top - base) * STEP); sbFill(c, [a, b, t], '#e6e3dc'); } },
    ] });
    else graves.push({ box: [u - 0.06, v - 0.03, u + 0.06, v], h: pick === 2 ? 5 : 4, col: pick === 3 ? darkC : pick === 5 ? marbleC : stoneC, after(bx, top) {   // lapide con la cima tonda
      const cu = u, f = sbSeen('+v') ? v : v - 0.03, a = agP(cu - 0.06, f, (top - base) * STEP), b = agP(cu + 0.06, f, (top - base) * STEP), m = agP(cu, f, (top - base) * STEP);
      c.fillStyle = (pick === 3 ? darkC : pick === 5 ? marbleC : stoneC).l; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(m[0], m[1] - 3, b[0], b[1]); c.closePath(); c.fill();
      if (DETAIL && sbSeen('+v')) { const t = agP(cu, v, (top - base) * STEP - 2); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(t[0] - 1, t[1] - 0.3, 2, 0.4); c.fillRect(t[0] - 0.7, t[1] + 0.6, 1.4, 0.4); }   // scritta
    } });
  }
  const cypress = (u, v) => ({ box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 22, draw(b) {
    const p = agP(u, v, 0);
    if (DETAIL) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0], p[1] + 0.5, 3, 1.3, 0, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#5a3d2b'; c.fillRect(p[0] - 0.5, p[1] - 3, 1, 3);
    c.fillStyle = '#2a5228'; c.beginPath(); c.moveTo(p[0], p[1] - 25); c.quadraticCurveTo(p[0] + 4.2, p[1] - 12, p[0] + 2.4, p[1] - 2.5);
    c.lineTo(p[0] - 2.4, p[1] - 2.5); c.quadraticCurveTo(p[0] - 4.2, p[1] - 12, p[0], p[1] - 25); c.fill();
    c.fillStyle = '#3f7a39'; c.beginPath(); c.moveTo(p[0], p[1] - 24); c.quadraticCurveTo(p[0] - 3.8, p[1] - 12, p[0] - 2.2, p[1] - 3); c.lineTo(p[0], p[1] - 3); c.fill();
    if (DETAIL) for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(120,170,90,0.5)'; c.fillRect(p[0] - 2 + (k % 3), p[1] - 20 + k * 3, 1, 0.8); }
  } });
  // muro: corpo, cappello che sporge e pilastri ogni tanto (gruppo per lato)
  const WT = 0.08;
  const wall = (B, along) => ({ group: [
    { box: B, h: 5.5, col: wallC },
    { box: [B[0] - 0.01, B[1] - 0.01, B[2] + 0.01, B[3] + 0.01], h: 1, z: 5.5, col: capC },
    ...(along === 'u' ? svRange(B[0] + 0.45, B[2] - 0.1, 0.7) : svRange(B[1] + 0.45, B[3] - 0.1, 0.7)).map(t => ({ box: along === 'u' ? [t - 0.04, B[1] - 0.02, t + 0.04, B[3] + 0.02] : [B[0] - 0.02, t - 0.04, B[2] + 0.02, t + 0.04], h: 7.5, col: capC })),
  ] });
  // cappella di famiglia: tempietto col frontone, porta di ferro e croce
  const family = (u0, u1) => ({ box: [u0, 0.18, u1, 0.6], h: 8, col: marbleC, roof: { rh: 4, back: '#b9b2a2', roof: '#d6d0c2', gable: '#f2f0ea', cross: true }, doors: [
    { face: '+v', a: (u0 + u1) / 2 - 0.06, b: (u0 + u1) / 2 + 0.06, z1: 5.5, color: '#3a3f47' }, ...['+u', '-u'].map(f => ({ face: f, a: 0.3, b: 0.48, z0: 2.5, z1: 5.5, color: '#8a8f96' })),
    ...['+v'].map(f => ({ face: f, a: u0 + 0.02, b: u0 + 0.05, z0: 0, z1: 8, color: '#ffffff' })), { face: '+v', a: u1 - 0.05, b: u1 - 0.02, z0: 0, z1: 8, color: '#ffffff' },
  ] });
  drawParts2(c, ax, ay, base, r, [
    wall([0.04, 0.04, 2.96, 0.04 + WT], 'u'), wall([0.04, 0.04 + WT, 0.04 + WT, 3.96], 'v'), wall([2.96 - WT, 0.04 + WT, 2.96, 3.96], 'v'),
    wall([0.04 + WT, 3.96 - WT, 1.26, 3.96], 'u'), wall([1.74, 3.96 - WT, 2.96 - WT, 3.96], 'u'),
    // cancello: pilastri con la sfera, ante di ferro battuto e l'arco con la croce
    { group: [
      { box: [1.18, 3.84, 1.3, 3.98], h: 11, col: wallC }, { box: [1.7, 3.84, 1.82, 3.98], h: 11, col: wallC },
      { box: [1.16, 3.82, 1.32, 4.0], h: 1.2, z: 11, col: capC, after(bx, top) { const p = agP(1.24, 3.91, 13); c.fillStyle = '#e6e0d2'; c.beginPath(); c.arc(p[0], p[1], 1.3, 0, Math.PI * 2); c.fill(); } },
      { box: [1.68, 3.82, 1.84, 4.0], h: 1.2, z: 11, col: capC, after(bx, top) { const p = agP(1.76, 3.91, 13); c.fillStyle = '#e6e0d2'; c.beginPath(); c.arc(p[0], p[1], 1.3, 0, Math.PI * 2); c.fill(); } },
      { box: [1.3, 3.89, 1.7, 3.93], h: 11, draw() {
        const P = (u, z) => agP(u, 3.91, z);
        for (let k = 0; k <= 10; k++) { const u = 1.3 + k * 0.04, zt = 8 + Math.sin(k / 10 * Math.PI) * 2.5; enLn(P(u, 0.3), P(u, zt), '#2b2b30', 0.55); }
        enLn(P(1.3, 0.6), P(1.7, 0.6), '#2b2b30', 0.6); enLn(P(1.3, 4.5), P(1.7, 4.5), '#2b2b30', 0.6); enLn(P(1.5, 0.3), P(1.5, 10.5), '#2b2b30', 0.6);
        R_C.strokeStyle = '#2b2b30'; R_C.lineWidth = 0.7; R_C.beginPath(); for (let k = 0; k <= 12; k++) { const u = 1.3 + k * 0.4 / 12, p = P(u, 8 + Math.sin(k / 12 * Math.PI) * 2.5); k ? R_C.lineTo(p[0], p[1]) : R_C.moveTo(p[0], p[1]); } R_C.stroke();
        enLn(P(1.5, 10.5), P(1.5, 13), '#2b2b30', 0.6); enLn(P(1.47, 12), P(1.53, 12), '#2b2b30', 0.6);
        if (DETAIL) for (let k = 0; k < 4; k++) { const p = P(1.36 + k * 0.1, 2.6); R_C.strokeStyle = '#2b2b30'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.arc(p[0], p[1], 0.9, 0, Math.PI * 2); R_C.stroke(); }
      } },
    ] },
    // cappella: scalini, corpo con i contrafforti, campanile a vela con la campana, rosone, croce
    { group: [
      { box: [1.3, 0.86, 1.7, 1.0], h: 1, col: capC }, { box: [1.34, 0.86, 1.66, 0.94], h: 1, z: 1, col: capC },
      { box: [1.0, 0.22, 2.0, 0.86], h: 15, col: { l: '#efe7d6', r: '#d4cab4', t: '#e2dac8' },
        roof: { rh: 9, back: '#8a3f2e', roof: '#a9533c', gable: '#efe7d6', cross: true }, doors: [
          hDoor('+v', 1.4, 1.6, 9, '#5a3d2b', { lamp: false }),
          { face: '+v', a: 1.43, b: 1.57, z0: 11, z1: 14, color: '#c9a44a', paint(cc, P) {   // rosone
            const m = P(0.5, 0.5); cc.fillStyle = '#e6dfcc'; cc.beginPath(); cc.arc(m[0], m[1], 2.1, 0, Math.PI * 2); cc.fill();
            cc.fillStyle = '#4f7fb0'; cc.beginPath(); cc.arc(m[0], m[1], 1.6, 0, Math.PI * 2); cc.fill();
            for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; enLn(m, [m[0] + Math.cos(a) * 1.6, m[1] + Math.sin(a) * 1.6], '#e6dfcc', 0.35); }
            cc.fillStyle = '#c9a44a'; cc.beginPath(); cc.arc(m[0], m[1], 0.5, 0, Math.PI * 2); cc.fill();
          } },
          ...['+u', '-u'].flatMap(f => [0.4, 0.66].map(a => ({ face: f, a, b: a + 0.08, z0: 5, z1: 11.5, color: '#4f7fb0' }))),
          ...['+u', '-u'].flatMap(f => [0.3, 0.55, 0.8].map(a => ({ face: f, a, b: a + 0.03, z0: 0, z1: 13, color: '#d4cab4' }))),   // contrafforti
          { face: '-v', a: 1.45, b: 1.55, z0: 6, z1: 11.5, color: '#4f7fb0' },
        ] },
      { box: [1.4, 0.74, 1.6, 0.86], h: 9, z: 22, col: { l: '#efe7d6', r: '#d4cab4', t: '#e2dac8' }, doors: [
        ...['+v', '-v'].map(f => ({ face: f, a: 1.45, b: 1.55, z0: 2, z1: 6.5, color: '#3a3f47' }))], after(bx, top) {
        if (!DETAIL) return;
        const f = sbSeen('+v') ? 0.86 : 0.74, q = agP(1.5, f, 26.6); c.fillStyle = '#c9a44a';
        c.beginPath(); c.moveTo(q[0] - 1.2, q[1] + 0.6); c.quadraticCurveTo(q[0], q[1] - 2.6, q[0] + 1.2, q[1] + 0.6); c.closePath(); c.fill();
        const t = agP(1.5, 0.8, 31); enLn(t, [t[0], t[1] - 5], '#5a5f67', 0.7); enLn([t[0] - 1.6, t[1] - 3.4], [t[0] + 1.6, t[1] - 3.4], '#5a5f67', 0.7);
      } },
    ] },
    family(0.3, 0.72), family(2.28, 2.7),
    // muro dei loculi a destra, con le lastre, i nomi e i fiori
    { box: [2.62, 1.12, 2.86, 2.22], h: 10, col: marbleC, doors: [
      { face: '-u', a: 1.16, b: 2.18, z0: 0.6, z1: 9.4, color: '#e6e3dc', paint(cc, P) {
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
          const a0 = i / 6 + 0.01, a1 = (i + 1) / 6 - 0.01, z0 = j / 3 + 0.02, z1 = (j + 1) / 3 - 0.02;
          sbFill(cc, [P(a0, z0), P(a1, z0), P(a1, z1), P(a0, z1)], (i + j) % 3 ? '#f4f2ec' : '#dedad0');
          const m = P((a0 + a1) / 2, (z0 + z1) / 2); cc.fillStyle = 'rgba(0,0,0,0.3)'; cc.fillRect(m[0] - 0.8, m[1] - 0.2, 1.6, 0.35);
          if ((i * 3 + j) % 4 === 1) { const f = P((a0 + a1) / 2 + 0.03, z0 + 0.05); cc.fillStyle = '#e84a6a'; cc.fillRect(f[0] - 0.5, f[1] - 0.9, 1, 0.9); }
        }
      } },
      { face: '+u', a: 1.12, b: 2.22, z0: 4, z1: 6, color: '#c9c4b8' }, ...['+v', '-v'].map(f => ({ face: f, a: 2.62, b: 2.86, z0: 8, z1: 10, color: '#d6d3cb' })),
    ], after(bx, top) { agFlatRoof([2.62, 1.12, 2.86, 2.22], top, '#c9c4b8', '#f4f2ec'); } },
    // fontanella con gli annaffiatoi
    { group: [
      { box: [0.2, 2.6, 0.3, 2.7], h: 5, col: stoneC, after(bx, top) { if (DETAIL) { const p = agP(0.3, 2.65, 4); enLn(p, [p[0] + 1.2, p[1] + 0.4], '#6b7077', 0.6); } } },
      { box: [0.18, 2.7, 0.34, 2.8], h: 1.4, col: stoneC },
    ] },
    { box: [0.38, 2.68, 0.42, 2.72], h: 2.2, cyl: true, col: { l: '#3f8a4a', r: '#2f6f3a', t: '#4f9a5a' } },
    { box: [0.44, 2.7, 0.48, 2.74], h: 2.2, cyl: true, col: { l: '#3f6fd9', r: '#2f55b0', t: '#5a86e8' } },
    ...graves,
    cypress(0.22, 0.28), cypress(0.22, 0.78), cypress(2.78, 0.28), cypress(2.78, 0.78),
    cypress(0.22, 3.72), cypress(2.78, 3.72), cypress(0.22, 1.5), cypress(0.22, 3.1),
    bench(0.85, 2.72, true), bench(2.15, 2.72, true),
  ]);
}
function svRange(a, b, step) { const out = []; for (let t = a; t <= b + 1e-9; t += step) out.push(t); return out; }

// ============ Università 3x3 ============
// campus a U (approvato il 18/11, ora con molti più dettagli): palazzo principale color pietra con lo zoccolo, le lesene,
// le finestre vere con la piattabanda, la balaustra e l'orologio no (è del municipio) ma la scritta incisa; colonnato
// con i gradini e il frontone; cupola verde rame sul tamburo; ali di mattoni con gli spigoli di pietra, le finestre
// bianche, gli abbaini e i camini; piazza con la fontana, la statua del fondatore, le panchine e le aiuole; viale con
// le siepi e i lampioni; cancello di mattoni con l'insegna; rastrelliere con le biciclette
function drawUniversity3(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const pave = '#ddd6c4';
  groundRect(c, ax, ay, base, [0.05, 0.05, 2.95, 2.95], r, '#5ead49');
  groundRect(c, ax, ay, base, [0.72, 1.32, 2.28, 2.1], r, pave);
  groundRect(c, ax, ay, base, [1.3, 2.1, 1.7, 3.0], r, pave);
  groundRect(c, ax, ay, base, [0.2, 2.25, 0.62, 2.4], r, pave);
  groundRect(c, ax, ay, base, [2.38, 2.25, 2.8, 2.4], r, pave);
  groundRect(c, ax, ay, base, [0.7, 2.25, 0.72, 2.4], r, pave);
  if (DETAIL) {   // lastre della piazza e cordoli
    for (let u = 0.84; u < 2.28; u += 0.16) groundLine(c, ax, ay, base, r, [[u, 1.32], [u, 2.1]], '#cbc3ae', 0.35);
    for (let v = 1.48; v < 2.1; v += 0.16) groundLine(c, ax, ay, base, r, [[0.72, v], [2.28, v]], '#cbc3ae', 0.35);
    groundLine(c, ax, ay, base, r, [[0.72, 1.32], [2.28, 1.32], [2.28, 2.1], [0.72, 2.1]], '#b9b09a', 0.6, true);
  }
  flowerStrip(c, ax, ay, base, r, 0.76, 1.9, 1.06, 2.06, 4); flowerStrip(c, ax, ay, base, r, 1.94, 1.9, 2.24, 2.06, 9);
  const stone = { l: '#f3ecdb', r: '#d8cfb8', t: '#e6dfcc' }, white = { l: '#fbf9f3', r: '#e0dbcf', t: '#ffffff', plain: true };
  const brick = { l: '#b9573c', r: '#94432e', t: '#7e3a2a' };
  const slate = { rh: 9, back: '#3c4650', roof: '#56626e', gable: '#b9573c', cross: true };
  const wood = '#5a3d2b';
  const UW = (face, list, z0, z1, w = 0.12) => SVW(face, list, z0, z1, w, '#ffffff');
  const quoin = (f, a, b) => [a, b - 0.04].flatMap(t => [0, 4, 8, 12, 16].map(z => ({ face: f, a: t, b: t + 0.04, z0: z, z1: z + 2, color: '#e6dfcc' })));
  // ala di mattoni con gli spigoli di pietra, le finestre bianche, le fasce, il camino e la porta col timpano
  const wing = (u0, u1, inner) => {
    const outer = inner === '+u' ? '-u' : '+u';
    return { box: [u0, 0.25, u1, 2.25], h: 20, col: brick, roof: Object.assign({}, slate), chimney: { box: [u0 + 0.22, 0.6, u0 + 0.34, 0.72], over: 4, col: brick }, doors: [
      ...UW('+v', [u0 + 0.12, u0 + 0.34], 3.5, 8.5), ...UW('+v', [u0 + 0.12, u0 + 0.34], 12, 17),
      ...UW('-v', [u0 + 0.12, u0 + 0.34], 3.5, 8.5), ...UW('-v', [u0 + 0.12, u0 + 0.34], 12, 17),
      ...UW(inner, [0.4, 0.75, 1.1, 1.45], 3.5, 8.5), ...UW(inner, [0.4, 0.75, 1.1, 1.45, 1.8], 12, 17),
      hDoor(inner, 1.8, 1.98, 9, wood, { lamp: false }), { face: inner, a: 1.77, b: 2.01, z0: 9.4, z1: 10.6, color: '#e6dfcc' },
      ...UW(outer, [0.4, 0.75, 1.1, 1.45, 1.8], 3.5, 8.5), ...UW(outer, [0.4, 0.75, 1.1, 1.45, 1.8], 12, 17),
      ...['+v', '-v'].map(f => ({ face: f, a: u0, b: u1, z0: 10, z1: 11, color: '#e6dfcc' })), ...[inner, outer].map(f => ({ face: f, a: 0.25, b: 2.25, z0: 10, z1: 11, color: '#e6dfcc' })),
      ...quoin('+v', u0, u1), ...quoin('-v', u0, u1), ...quoin(inner, 0.25, 2.25), ...quoin(outer, 0.25, 2.25),
      hIvy(outer, 1.2, 1.9, 14),
    ] };
  };
  const dome = (bx, top) => {
    const cu = 1.5, cv = 0.74, rad = 0.34;
    const [x, y] = agP(cu, cv, (top - base) * STEP), rx = rad * TW * 0.7071, ry = rad * TH * 0.7071, hh = rx * 0.95;
    if (DETAIL) for (let k = 1; k < 8; k++) {   // finestrelle e lesene del tamburo
      const a = k / 8 * Math.PI, wx = x + Math.cos(a) * rx * 0.94, wy = y + 7.5 - 5.8 + Math.sin(a) * ry * 0.94;
      c.fillStyle = k % 2 ? '#7d97ab' : '#f6f0e0'; c.fillRect(wx - (k % 2 ? 0.8 : 0.4) * Math.sin(a), wy, (k % 2 ? 1.6 : 0.8) * Math.sin(a), k % 2 ? 3.6 : 5.5);
    }
    // cornice tra tamburo e cupola
    c.fillStyle = '#e6dfcc'; c.beginPath(); c.ellipse(x, y, rx * 1.06, ry * 1.06, 0, 0, Math.PI * 2); c.fill();
    const L = '#73c4a0', R = '#4c9677';
    c.fillStyle = L; c.beginPath(); c.ellipse(x, y, rx, hh, 0, Math.PI, Math.PI * 1.5); c.lineTo(x, y + ry); c.ellipse(x, y, rx, ry, 0, Math.PI / 2, Math.PI); c.closePath(); c.fill();
    c.fillStyle = R; c.beginPath(); c.ellipse(x, y, rx, hh, 0, Math.PI * 1.5, Math.PI * 2); c.ellipse(x, y, rx, ry, 0, 0, Math.PI / 2); c.lineTo(x, y - hh); c.closePath(); c.fill();
    if (DETAIL) {
      c.strokeStyle = 'rgba(30,70,55,0.55)'; c.lineWidth = 0.45;
      for (const f of [0.3, 0.6, 0.85]) for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(x, y, rx * f, hh, 0, sg < 0 ? Math.PI : Math.PI * 1.5, sg < 0 ? Math.PI * 1.5 : Math.PI * 2); c.stroke(); }
      c.beginPath(); c.moveTo(x, y - hh); c.lineTo(x, y + ry); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(x, y, rx, hh, 0, Math.PI, Math.PI * 2); c.ellipse(x, y, rx, ry, 0, 0, Math.PI); c.stroke();
      aline(c, [x - rx * 0.62, y - hh * 0.45], [x - rx * 0.25, y - hh * 0.88], '#ffffff', 0.55);
      for (let k = 1; k < 4; k++) { const a = Math.PI + k * Math.PI / 4; c.fillStyle = '#e6dfcc'; c.fillRect(x + Math.cos(a) * rx * 0.62 - 0.6, y + Math.sin(a) * hh * 0.62 - 0.6, 1.2, 1.6); }   // abbaini sulla cupola
    }
    c.fillStyle = '#f3ecdb'; c.fillRect(x - 1.6, y - hh - 3.6, 3.2, 3.8);
    c.fillStyle = '#d8cfb8'; c.fillRect(x, y - hh - 3.6, 1.6, 3.8);
    c.fillStyle = '#7d97ab'; c.fillRect(x - 0.6, y - hh - 3, 1.2, 2);
    c.fillStyle = '#4c9677'; c.beginPath(); c.moveTo(x - 2.1, y - hh - 3.6); c.lineTo(x + 2.1, y - hh - 3.6); c.lineTo(x, y - hh - 6.4); c.closePath(); c.fill();
    c.fillStyle = '#ffd966'; c.fillRect(x - 0.4, y - hh - 8.4, 0.8, 2.2); c.beginPath(); c.arc(x, y - hh - 8.6, 0.6, 0, Math.PI * 2); c.fill();
  };
  const MB = [0.7, 0.2, 2.3, 1.3];
  const winsP = (f, list, z0, z1) => list.flatMap(a => [...UW(f, [a], z0, z1, 0.13), { face: f, a: a - 0.015, b: a + 0.145, z0: z1 + 0.4, z1: z1 + 1.4, color: '#f6f0e0' }]);
  const pil = (f, list) => list.map(a => ({ face: f, a, b: a + 0.03, z0: 1.6, z1: 21, color: '#f6f0e0' }));
  drawParts2(c, ax, ay, base, r, [
    wing(0.12, 0.7, '+u'), wing(2.3, 2.88, '-u'),
    // palazzo principale
    { group: [
      { box: MB, h: 24, col: stone, doors: [
        ...['+v', '-v'].map(f => ({ face: f, a: 0.7, b: 2.3, z0: 0, z1: 1.6, color: '#c9bfa5' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.2, b: 1.3, z0: 0, z1: 1.6, color: '#c9bfa5' })),
        ...['+v', '-v'].map(f => ({ face: f, a: 0.7, b: 2.3, z0: 11.4, z1: 12.4, color: '#f6f0e0' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.2, b: 1.3, z0: 11.4, z1: 12.4, color: '#f6f0e0' })),
        hDoor('+v', 1.4, 1.6, 12, wood, { lamp: false }),
        ...winsP('+v', [0.78, 1.02, 1.85, 2.09], 3.5, 9.5), ...winsP('+v', [0.78, 1.02, 1.85, 2.09], 14, 19.5),
        ...winsP('-v', [0.78, 1.02, 1.26, 1.61, 1.85, 2.09], 3.5, 9.5), ...winsP('-v', [0.78, 1.02, 1.26, 1.61, 1.85, 2.09], 14, 19.5),
        ...winsP('+u', [0.32, 0.62, 0.92], 3.5, 9.5), ...winsP('+u', [0.32, 0.62, 0.92], 14, 19.5),
        ...winsP('-u', [0.32, 0.62, 0.92], 3.5, 9.5), ...winsP('-u', [0.32, 0.62, 0.92], 14, 19.5),
        ...pil('+v', [0.73, 1.2, 1.75, 2.24]), ...pil('-v', [0.73, 1.2, 1.5, 1.77, 2.24]), ...pil('+u', [0.24, 0.53, 0.83, 1.13]), ...pil('-u', [0.24, 0.53, 0.83, 1.13]),
      ] },
      { box: [0.68, 0.18, 2.32, 1.32], h: 1.6, z: 24, col: hflat('#f6f0e0', '#ddd3bb', '#ece4d0') },
      { box: [0.7, 0.2, 2.3, 1.3], h: 2.6, z: 25.6, col: stone, after(bx, top) {   // balaustra con le colonnine
        if (!DETAIL) return;
        for (const f of ['+u', '-u', '+v', '-v']) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, MB);
          for (let t = a + 0.04; t < b - 0.02; t += 0.05) enLn(agFacePt(f, MB, t, 26), agFacePt(f, MB, t, 27.8), '#c9bfa5', 0.5); }
      } },
      { box: [1.16, 0.4, 1.84, 1.08], h: 8, z: 28.2, cyl: true, col: stone, after: dome },
    ] },
    // colonnato con i gradini, la trabeazione con la scritta e il frontone col medaglione
    { group: [
      { box: [0.94, 1.34, 2.06, 1.58], h: 1, col: hflat('#e6e0d2', '#cbc4b4', '#efeadf') },
      { box: [0.98, 1.34, 2.02, 1.52], h: 1, z: 1, col: hflat('#e6e0d2', '#cbc4b4', '#efeadf') },
      ...[1.02, 1.2, 1.38, 1.55, 1.73, 1.91].map(u => ({ box: [u, 1.4, u + 0.07, 1.47], h: 14.5, z: 2, cyl: true, col: white })),
      { box: [0.98, 1.34, 2.02, 1.5], h: 3, z: 16.5, col: stone, roof: { rh: 6, back: '#cfc6b0', roof: '#e6dfcc', gable: '#f3ecdb', cross: true }, after(bx, top) {
        if (!DETAIL || !sbSeen('+v')) return;
        for (let k = 0; k < 9; k++) svRect('+v', [0.98, 1.34, 2.02, 1.5], 1.2 + k * 0.07, 1.24 + k * 0.07, 17.4, 18.8, '#a89c7e');   // scritta incisa
        const p = agP(1.5, 1.5, 21.6); c.fillStyle = '#d4af37'; c.beginPath(); c.arc(p[0], p[1], 1.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#8a3f2e'; c.beginPath(); c.arc(p[0], p[1], 0.9, 0, Math.PI * 2); c.fill();
      } },
    ] },
    // fontana e statua del fondatore nella piazza
    fountainPart(c, ax, ay, base, 1.5, 1.82, 0.2, 2),
    statue(c, ax, ay, 0.86, 1.62), statue(c, ax, ay, 2.14, 1.62),
    bench(1.0, 2.02, true), bench(2.0, 2.02, true),
    // siepi lungo il viale e lampioni
    { box: [1.14, 2.2, 1.24, 2.82], h: 2.5, col: HEDGE }, { box: [1.76, 2.2, 1.86, 2.82], h: 2.5, col: HEDGE },
    agLamp(1.27, 2.4, 13), agLamp(1.73, 2.4, 13), agLamp(1.27, 2.72, 13), agLamp(1.73, 2.72, 13),
    // cancello di mattoni con l'insegna blu e i cappelli di pietra
    { group: [
      { box: [1.02, 2.86, 1.16, 3.0], h: 12, col: brick }, { box: [1.84, 2.86, 1.98, 3.0], h: 12, col: brick },
      { box: [1.16, 2.9, 1.84, 2.96], h: 2.4, z: 9.6, col: hflat('#2f4f7a', '#24405f', '#3a5f8f'), after() {
        if (!DETAIL || !sbSeen('+v')) return; const B = [1.16, 2.9, 1.84, 2.96];
        for (let k = 0; k < 8; k++) svRect('+v', B, 1.26 + k * 0.065, 1.3 + k * 0.065, 10.3, 11.3, '#f2d23c');
      } },
      { box: [1.0, 2.84, 1.18, 3.02], h: 1.2, z: 12, col: stone }, { box: [1.82, 2.84, 2.0, 3.02], h: 1.2, z: 12, col: stone },
      { box: [1.05, 2.89, 1.13, 2.97], h: 1.6, z: 13.2, cyl: true, col: stone }, { box: [1.87, 2.89, 1.95, 2.97], h: 1.6, z: 13.2, cyl: true, col: stone },
    ] },
    pbBikes(0.22, 0.6, 2.5), pbBikes(2.4, 2.78, 2.5),
    partTree(c, ax, ay, base, 0.4, 2.78, 4), partTree(c, ax, ay, base, 2.6, 2.78, 13),
  ]);
}
