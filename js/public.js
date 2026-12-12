// Edifici pubblici disegnati con molti più dettagli (richiesta dell'utente del 08/12, dopo energia e acqua):
// municipio, stazione di polizia, scuola elementare, scuola superiore. Segue docs/come-disegnare-edifici.md.
// (Prendono il posto delle funzioni di city.js: questo file si carica dopo.)

// veicolo fermo dentro un edificio (luci spente): kind = 'police', 'bus', 'ambulance'...
function pbVeh(kind, u, v, alongV, len, color) {
  const w = 0.09;
  return { box: alongV ? [u - w, v - len, u + w, v + len] : [u - len, v - w, u + len, v + w], h: kind === 'bus' ? 13 : 9, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
    drawVehicle(R_C, { kind, color, calm: true, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } };
}
// asta con la bandiera che sventola (cols = strisce verticali)
function pbFlag(u, v, h, cols) {
  return { box: [u - 0.015, v - 0.015, u + 0.015, v + 0.015], h, col: { l: '#c8cdd2', r: '#9aa1a9', t: '#e4e8ec', plain: true }, after() {
    const c = R_C, p = agP(u, v, h); c.fillStyle = '#e8c23a'; c.beginPath(); c.arc(p[0], p[1], 0.6, 0, Math.PI * 2); c.fill();
    if (!DETAIL) return; animSeen = true;
    const n = cols.length;
    for (let i = 0; i < n; i++) {
      const x0 = p[0] + 0.3 + i * 6 / n, x1 = x0 + 6 / n, w0 = Math.sin(animT * 3 + i * 0.8) * 0.6, w1 = Math.sin(animT * 3 + (i + 1) * 0.8) * 0.6;
      c.fillStyle = cols[i]; c.beginPath(); c.moveTo(x0, p[1] + 0.8 + w0); c.lineTo(x1, p[1] + 0.8 + w1); c.lineTo(x1, p[1] + 4.6 + w1); c.lineTo(x0, p[1] + 4.6 + w0); c.closePath(); c.fill();
    }
  } };
}
// rastrelliera con le biciclette (lungo u)
function pbBikes(u0, u1, v) {
  return { box: [u0, v - 0.04, u1, v + 0.04], h: 3, draw() {
    const c = R_C, cols = ['#d94141', '#3f6fd9', '#f2c230', '#2f8f4a', '#8a4fd9'];
    enLn(agP(u0, v, 2.2), agP(u1, v, 2.2), '#8a9098', 0.5);
    let k = 0;
    for (let u = u0 + 0.04; u < u1 - 0.02; u += 0.07, k++) {
      const a = agP(u, v - 0.03, 1.2), b = agP(u, v + 0.03, 1.2);
      c.strokeStyle = '#2b2b30'; c.lineWidth = 0.4; for (const q of [a, b]) { c.beginPath(); c.ellipse(q[0], q[1], 1.1, 1.1, 0, 0, Math.PI * 2); c.stroke(); }
      enLn(a, [ (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1.4 ], cols[k % cols.length], 0.6); enLn(b, [ (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1.4 ], cols[k % cols.length], 0.6);
    }
  } };
}
// orologio dipinto nel piano della facciata +v (v = facciata): cornice, quadrante, tacche e lancette; solo se si vede
function pbClock(u, v, z, R, RZ, rim = '#d4af37') {
  if (!DETAIL || !sbSeen('+v')) return;
  const c = R_C, P = (a, dz) => agP(u + a, v + 0.003, z + dz);
  const ring = k => { const out = []; for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; out.push(P(Math.cos(t) * R * k, Math.sin(t) * RZ * k)); } return out; };
  sbFill(c, ring(1.2), rim); sbFill(c, ring(1), '#fbfaf4');
  for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; enLn(P(Math.cos(t) * R * 0.78, Math.sin(t) * RZ * 0.78), P(Math.cos(t) * R * 0.92, Math.sin(t) * RZ * 0.92), '#3a3a40', i % 3 ? 0.3 : 0.6); }
  const t = animT * 0.2, o = P(0, 0); animSeen = true;
  enLn(o, P(Math.cos(t) * R * 0.72, Math.sin(t) * RZ * 0.72), '#3a3a40', 0.45); enLn(o, P(Math.cos(t / 12 + 1) * R * 0.5, Math.sin(t / 12 + 1) * RZ * 0.5), '#3a3a40', 0.7);
}
// tetto a piramide a quattro falde sopra il riquadro B (coordinate senza rotazione), punta alta h
function pbPyramid(B, z, h, col) {
  const c = R_C, cu = (B[0] + B[2]) / 2, cv = (B[1] + B[3]) / 2, tip = agP(cu, cv, z + h);
  const fu = sbSeen('+u') ? B[2] : B[0], fv = sbSeen('+v') ? B[3] : B[1];
  sbFill(c, [agP(fu, B[1], z), agP(fu, B[3], z), tip], shadeC(col, sbSeen('+u') ? -0.22 : -0.08));
  sbFill(c, [agP(B[0], fv, z), agP(B[2], fv, z), tip], shadeC(col, sbSeen('+v') ? 0.06 : -0.14));
  if (DETAIL) { enLn(agP(fu, fv, z), tip, shadeC(col, 0.3), 0.5); }
  return tip;
}
// facce che si vedono, dato un lato senza rotazione
function pbSeen(f) { return sbSeen(f); }

// ============ Municipio 2x2 ============
// palazzo neoclassico color pietra: zoccolo, cornici tra i piani, lesene, finestre con la piattabanda, cornicione con la
// balaustra; portico a sei colonne con i gradini e il frontone; torre dell'orologio con le aperture della campana e la
// cupola verde rame con la bandiera; piazza lastricata con le aiuole, i lampioni, due bandiere e le panchine
function drawTownHall(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#d6d0c2');
  if (DETAIL) for (let v = 1.66; v < 1.96; v += 0.1) groundLine(c, ax, ay, base, r, [[0.5, v], [1.5, v]], '#c2bba9', 0.4);   // lastre
  flowerStrip(c, ax, ay, base, r, 0.1, 1.66, 0.42, 1.9, 3); flowerStrip(c, ax, ay, base, r, 1.58, 1.66, 1.9, 1.9, 7);
  const STONE = { l: '#efe6cf', r: '#d4c8a8', t: '#c9bfa5' }, CREAM = { l: '#f6f0e0', r: '#ddd3bb', t: '#ece4d0', plain: true };
  const WHITE = { l: '#f8f6f0', r: '#dcd8cc', t: '#ffffff', plain: true };
  const B = [0.15, 0.2, 1.85, 1.26];
  const winsF = (f, list, z0, z1, w = 0.13) => list.flatMap(a => [
    { face: f, a, b: a + w, z0, z1, color: '#7fb0cf' },
    { face: f, a: a - 0.015, b: a + w + 0.015, z0: z1 + 0.3, z1: z1 + 1.3, color: '#f6f0e0' },   // piattabanda
  ]);
  const pil = (f, list) => list.map(a => ({ face: f, a, b: a + 0.03, z0: 1.6, z1: 21, color: '#f6f0e0' }));   // lesene
  drawParts2(c, ax, ay, base, r, [
    // corpo, cornicione con la balaustra
    { group: [
      { box: B, h: 22, col: STONE, doors: [
        ...['+v', '-v'].map(f => ({ face: f, a: 0.15, b: 1.85, z0: 0, z1: 1.6, color: '#c9bfa5' })),
        ...['+u', '-u'].map(f => ({ face: f, a: 0.2, b: 1.28, z0: 0, z1: 1.6, color: '#c9bfa5' })),
        ...['+v', '-v'].map(f => ({ face: f, a: 0.15, b: 1.85, z0: 10.6, z1: 11.6, color: '#f6f0e0' })),
        ...['+u', '-u'].map(f => ({ face: f, a: 0.2, b: 1.28, z0: 10.6, z1: 11.6, color: '#f6f0e0' })),
        ...winsF('+v', [0.24, 1.63], 3.5, 8.8), ...winsF('+v', [0.24, 0.52, 1.35, 1.63], 13.5, 18.5),
        ...winsF('-v', [0.24, 0.52, 0.8, 1.08, 1.36, 1.63], 3.5, 8.8), ...winsF('-v', [0.24, 0.52, 0.8, 1.08, 1.36, 1.63], 13.5, 18.5),
        ...winsF('+u', [0.3, 0.62, 0.94], 3.5, 8.8), ...winsF('+u', [0.3, 0.62, 0.94], 13.5, 18.5),
        ...winsF('-u', [0.3, 0.62, 0.94], 3.5, 8.8), ...winsF('-u', [0.3, 0.62, 0.94], 13.5, 18.5),
        ...pil('+v', [0.18, 0.44, 1.52, 1.79]), ...pil('-v', [0.18, 0.44, 0.72, 1.0, 1.28, 1.56, 1.79]),
        ...pil('+u', [0.24, 0.56, 0.88, 1.2]), ...pil('-u', [0.24, 0.56, 0.88, 1.2]),
        { face: '+v', a: 0.86, b: 1.14, z0: 0, z1: 11, color: '#5a3d2b' },   // portone (dietro il portico)
      ] },
      { box: [0.12, 0.17, 1.88, 1.29], h: 1.6, z: 22, col: CREAM },
      { box: [0.14, 0.19, 1.86, 1.27], h: 2.6, z: 23.6, col: STONE, after(bx, top) {   // balaustra: colonnine
        if (!DETAIL) return;
        for (const f of ['+u', '-u', '+v', '-v']) { if (!sbSeen(f)) continue; const Bb = [0.14, 0.19, 1.86, 1.27], [a, b] = agFaceSpan(f, Bb);
          for (let t = a + 0.04; t < b - 0.02; t += 0.05) enLn(agFacePt(f, Bb, t, 24), agFacePt(f, Bb, t, 25.8), '#c9bfa5', 0.5); }
      } },
    // torre dell'orologio al centro del tetto (08/12 rifatta, l'utente: "messa male"): zoccolo che sporge sopra la
    // balaustra, fusto con le lesene d'angolo e l'orologio grande sulla facciata, cornice, cella campanaria con gli
    // archi e la campana, tetto a piramide verde rame con l'asta e la bandiera. Tutto in un gruppo, dal basso in alto.
      { box: [0.7, 0.46, 1.3, 1.02], h: 3.4, z: 26.2, col: CREAM },
      { box: [0.74, 0.5, 1.26, 0.98], h: 13, z: 29.6, col: STONE, doors: [
        ...['+v', '-v'].flatMap(f => [{ face: f, a: 0.74, b: 0.79, z0: 0, z1: 13, color: '#f6f0e0' }, { face: f, a: 1.21, b: 1.26, z0: 0, z1: 13, color: '#f6f0e0' }]),
        ...['+u', '-u'].flatMap(f => [{ face: f, a: 0.5, b: 0.55, z0: 0, z1: 13, color: '#f6f0e0' }, { face: f, a: 0.93, b: 0.98, z0: 0, z1: 13, color: '#f6f0e0' },
          { face: f, a: 0.68, b: 0.8, z0: 3, z1: 9, color: '#7fb0cf' }]),
        { face: '-v', a: 0.94, b: 1.06, z0: 3, z1: 9, color: '#7fb0cf' }], after() { pbClock(1.0, 0.98, 36.2, 0.13, 4); } },
      { box: [0.71, 0.47, 1.29, 1.01], h: 1.4, z: 42.6, col: CREAM },
      { box: [0.77, 0.53, 1.23, 0.95], h: 8, z: 44, col: STONE, doors: [
        ...['+v', '-v'].flatMap(f => [{ face: f, a: 0.82, b: 0.97, z0: 1.2, z1: 6.8, color: '#3a3a40' }, { face: f, a: 1.03, b: 1.18, z0: 1.2, z1: 6.8, color: '#3a3a40' }]),
        ...['+u', '-u'].flatMap(f => [{ face: f, a: 0.58, b: 0.72, z0: 1.2, z1: 6.8, color: '#3a3a40' }, { face: f, a: 0.76, b: 0.9, z0: 1.2, z1: 6.8, color: '#3a3a40' }])], after() {
        if (!DETAIL) return;
        for (const f of ['+u', '-u', '+v', '-v']) { if (!sbSeen(f)) continue; const Bb = [0.77, 0.53, 1.23, 0.95], m = f[1] === 'v' ? 1.0 : 0.74;
          const p = agFacePt(f, Bb, m, 50), q = agFacePt(f, Bb, m, 46.2); enLn(p, q, '#5a4a30', 0.3);   // campana appesa
          R_C.fillStyle = '#d4af37'; R_C.beginPath(); R_C.moveTo(q[0] - 1.3, q[1] + 0.6); R_C.quadraticCurveTo(q[0], q[1] - 3, q[0] + 1.3, q[1] + 0.6); R_C.closePath(); R_C.fill(); }
      } },
      { box: [0.74, 0.5, 1.26, 0.98], h: 1.2, z: 52, col: CREAM, after(bx, top) {
        const tip = pbPyramid([0.74, 0.5, 1.26, 0.98], 53.2, 10, '#5aa88a');
        const t2 = [tip[0], tip[1] - 7]; enLn(tip, t2, '#9aa1a9', 0.6);
        R_C.fillStyle = '#e8c23a'; R_C.beginPath(); R_C.arc(t2[0], t2[1], 0.6, 0, Math.PI * 2); R_C.fill();
        if (!DETAIL) return; animSeen = true;
        for (let i = 0; i < 3; i++) { const x0 = t2[0] + 0.3 + i * 2, w0 = Math.sin(animT * 3 + i * 0.8) * 0.6, w1 = Math.sin(animT * 3 + (i + 1) * 0.8) * 0.6;
          R_C.fillStyle = i === 1 ? '#f2c230' : '#3f6fd9'; R_C.beginPath(); R_C.moveTo(x0, t2[1] + 0.8 + w0); R_C.lineTo(x0 + 2, t2[1] + 0.8 + w1); R_C.lineTo(x0 + 2, t2[1] + 4.2 + w1); R_C.lineTo(x0, t2[1] + 4.2 + w0); R_C.closePath(); R_C.fill(); }
      } },
    ] },
    // portico: gradini, sei colonne, trabeazione e frontone con il medaglione
    { group: [
      { box: [0.46, 1.3, 1.54, 1.62], h: 1, col: CREAM }, { box: [0.5, 1.3, 1.5, 1.56], h: 1, z: 1, col: CREAM }, { box: [0.54, 1.3, 1.46, 1.5], h: 1, z: 2, col: CREAM },
      ...[0.58, 0.73, 0.88, 1.06, 1.21, 1.36].map(u => ({ box: [u, 1.4, u + 0.06, 1.46], h: 14, z: 3, cyl: true, col: WHITE })),
      { box: [0.54, 1.3, 1.46, 1.5], h: 2.4, z: 17, col: CREAM, roof: { rh: 5, back: '#b9ad8e', roof: '#c9bfa5', gable: '#ece4d0' }, after(bx, top) {
        if (!DETAIL || !sbSeen('+v')) return;
        const p = agP(1.0, 1.5, 20.6); c.fillStyle = '#d4af37'; c.beginPath(); c.ellipse(p[0], p[1], 1.6, 1.6, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#3f6fd9'; c.beginPath(); c.ellipse(p[0], p[1], 1, 1, 0, 0, Math.PI * 2); c.fill();
      } },
    ] },
    // bandiere della città (niente bandiere di nazioni: richiesta dell'utente)
    pbFlag(0.18, 1.62, 20, ['#3f6fd9', '#f2c230', '#3f6fd9']), pbFlag(1.82, 1.62, 20, ['#3f6fd9', '#f2c230', '#3f6fd9']),
    agLamp(0.48, 1.9), agLamp(1.52, 1.9),
    bench(0.27, 1.6, true), bench(1.73, 1.6, true),
  ]);
}

// ============ Stazione di polizia 2x2 ============
// palazzina bianca di due piani con le fasce blu, finestre a nastro, atrio di vetro con la pensilina blu e il distintivo,
// rimessa con due portoni a doghe, traliccio delle antenne con la parabola, condizionatori sul tetto, parcheggio con due
// volanti vere, sbarra, bandiera, lampione e paletti
function drawPolice(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#bdbab2');
  groundRect(c, ax, ay, base, [0.96, 1.2, 1.96, 1.96], r, '#55585f');
  if (DETAIL) {
    for (const u of [1.0, 1.36, 1.72]) groundLine(c, ax, ay, base, r, [[u, 1.36], [u, 1.88]], '#e8e8e8', 0.5);
    groundLine(c, ax, ay, base, r, [[1.0, 1.36], [1.9, 1.36]], '#e8e8e8', 0.5);
    groundLine(c, ax, ay, base, r, [[0.96, 1.2], [1.96, 1.2]], '#3f6fd9', 0.8);
  }
  const W = hflat('#f2f4f6', '#cdd3da', '#8a919c'), BLUE = '#2f55b0', GLASS = '#9fc4e0';
  const MB = [0.12, 0.15, 1.3, 1.15], GB = [1.36, 0.15, 1.88, 0.98];
  const band = (f, B, z0, z1) => { const [a, b] = f[1] === 'v' ? [B[0], B[2]] : [B[1], B[3]]; return { face: f, a, b, z0, z1, color: BLUE }; };
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: MB, h: 21, col: W, doors: [
        ...['+v', '-v', '+u', '-u'].flatMap(f => [band(f, MB, 9, 10.6), band(f, MB, 19.4, 21)]),
        ...['+v', '-v'].flatMap(f => [{ face: f, a: 0.88, b: 1.24, z0: 3, z1: 8, color: GLASS }, { face: f, a: 0.18, b: 1.24, z0: 12.5, z1: 17.5, color: GLASS }]),
        { face: '-v', a: 0.18, b: 0.8, z0: 3, z1: 8, color: GLASS },
        ...['+u', '-u'].flatMap(f => [{ face: f, a: 0.22, b: 1.08, z0: 12.5, z1: 17.5, color: GLASS }, { face: f, a: 0.22, b: 0.6, z0: 3, z1: 8, color: GLASS }]),
      ], after(bx, top) {
        agFlatRoof(MB, top);
        if (!DETAIL) return;   // montanti delle finestre a nastro
        for (const f of ['+u', '-u', '+v', '-v']) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, MB);
          for (let t = a + 0.15; t < b - 0.08; t += 0.12) enLn(agFacePt(f, MB, t, 12.5), agFacePt(f, MB, t, 17.5), '#e4e8ec', 0.6); }
      } },
      { box: [0.3, 0.35, 0.5, 0.55], h: 3, z: 21, col: hflat('#d6d9dc', '#b4b9be', '#e4e6e8'), after(bx, top) { if (DETAIL) { const p = agP(0.4, 0.45, 3.1 + 21); c.strokeStyle = '#5b6068'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(p[0], p[1], 1.5, 0.8, 0, 0, Math.PI * 2); c.stroke(); } } },   // condizionatore
      { box: [0.6, 0.35, 0.8, 0.55], h: 3, z: 21, col: hflat('#d6d9dc', '#b4b9be', '#e4e6e8') },
      { box: [0.95, 0.3, 1.2, 0.6], h: 4, z: 21, col: W, doors: [{ face: '+v', a: 1.0, b: 1.1, z0: 0, z1: 3.5, color: '#5b6068' }] },   // uscita della scala
      // antenna (08/12 rifatta, l'utente: "messa male"): basamento sul tetto, palo a traliccio dritto con le crociere,
      // parabola girata verso chi guarda e attaccata con il braccio, pannello, stilo e luce rossa in cima.
      // Nel gruppo del corpo, così il tetto non la copre mai.
      { box: [0.18, 0.86, 0.32, 1.0], h: 1.5, z: 21, col: hflat('#b4b9be', '#8f959b', '#c9cdd1'), after() {
        const c = R_C, z0 = 22.5, z1 = 42, b0 = agP(0.25, 0.93, z0), t0 = agP(0.25, 0.93, z1), hw = 1.1;
        const L = (x0, y0, x1, y1, w = 0.45, col = '#8a9098') => enLn([b0[0] + x0, y0], [b0[0] + x1, y1], col, w);
        L(-hw, b0[1], -hw * 0.6, t0[1], 0.6); L(hw, b0[1], hw * 0.6, t0[1], 0.6);
        if (DETAIL) for (let y = b0[1], k = 0; y > t0[1] + 1.5; y -= 2.6, k++) { const f = (b0[1] - y) / (b0[1] - t0[1]), w0 = hw * (1 - 0.4 * f), w1 = hw * (1 - 0.4 * Math.min(1, f + 2.6 / (b0[1] - t0[1])));
          L(k % 2 ? w0 : -w0, y, k % 2 ? -w1 : w1, y - 2.6, 0.35); L(-w0, y, w0, y, 0.3); }
        // stilo e luce
        enLn(t0, [t0[0], t0[1] - 6], '#5b6068', 0.45);
        c.fillStyle = Math.sin(animT * 2.5) > 0 ? '#ff3b30' : '#8a2a24'; animSeen = true; c.beginPath(); c.arc(t0[0], t0[1] - 6, 0.7, 0, Math.PI * 2); c.fill();
        // pannello (antenna dei telefoni) a sinistra
        const pp = agP(0.25, 0.93, 37); c.fillStyle = '#e4e8ec'; c.fillRect(pp[0] - hw - 1.4, pp[1] - 2.2, 1.1, 4.4); c.fillStyle = '#b4b9be'; c.fillRect(pp[0] - hw - 0.4, pp[1] - 2.2, 0.3, 4.4);
        // parabola a destra, con il braccio
        const d = agP(0.25, 0.93, 31), cx = d[0] + hw + 2.6;
        enLn([d[0] + hw * 0.8, d[1]], [cx - 0.6, d[1]], '#6b7077', 0.5);
        c.fillStyle = '#c9cdd1'; c.beginPath(); c.ellipse(cx, d[1], 1.6, 2.4, -0.25, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#f2f4f6'; c.beginPath(); c.ellipse(cx + 0.4, d[1], 1.2, 2.0, -0.25, 0, Math.PI * 2); c.fill();
        enLn([cx + 0.4, d[1]], [cx + 2.2, d[1] - 0.6], '#6b7077', 0.35);
      } },
    ] },
    // rimessa con i portoni
    { box: GB, h: 12, col: hflat('#cdd3da', '#aab2ba', '#7d848b'), doors: [
      { face: '+v', a: 1.42, b: 1.62, z0: 0, z1: 8.5, color: '#8a9098' }, { face: '+v', a: 1.66, b: 1.84, z0: 0, z1: 8.5, color: '#8a9098' },
      band('+v', GB, 9.5, 11), band('-v', GB, 9.5, 11), band('+u', GB, 9.5, 11), band('-u', GB, 9.5, 11),
      ...agWins('+u', [0.3, 0.6], 3.5, 7.5, 0.16), ...agWins('-v', [1.46, 1.66], 3.5, 7.5, 0.14)], after(bx, top) {
      agFlatRoof(GB, top); agRollerLines('+v', GB, 1.42, 1.62, 0, 8.5); agRollerLines('+v', GB, 1.66, 1.84, 0, 8.5);
    } },
    // atrio di vetro con la pensilina blu e il distintivo
    { group: [
      { box: [0.3, 1.15, 0.84, 1.38], h: 10, col: hflat('#9fc4e0', '#7fa8c8', '#5f7fa3'), after() {
        if (!DETAIL) return; const Bb = [0.3, 1.15, 0.84, 1.38];
        for (const f of ['+v', '+u', '-u']) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, Bb); for (let t = a + 0.09; t < b - 0.02; t += 0.09) enLn(agFacePt(f, Bb, t, 0), agFacePt(f, Bb, t, 10), '#e4e8ec', 0.6); }
        if (sbSeen('+v')) { const dd = agP(0.57, 1.38, 0); void dd; }
      } },
      { box: [0.26, 1.12, 0.88, 1.46], h: 1.6, z: 10, col: hflat('#3f6fd9', '#2f55b0', '#2f55b0'), after() {
        if (!DETAIL) return;
        const face = sbSeen('+v') ? 1.46 : null; if (face === null) return;
        const p = agP(0.57, 1.46, 10.8); c.fillStyle = '#ffd966'; c.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.9 : 2.0; c.lineTo(p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr); }
        c.closePath(); c.fill();
      } },
    ] },
    pbVeh('police', 1.18, 1.62, true, 0.15, '#f4f4f4'), pbVeh('police', 1.54, 1.62, true, 0.15, '#f4f4f4'),
    // sbarra del parcheggio
    { box: [1.88, 1.22, 1.94, 1.28], h: 4, col: hflat('#f2f2ee', '#c9ccc6', '#d94141'), after() {
      if (!DETAIL) return; for (let k = 0; k < 6; k++) { const u = 1.86 - k * 0.07; enLn(agP(u, 1.25, 3.5), agP(u - 0.07, 1.25, 3.5), k % 2 ? '#ffffff' : '#d94141', 1.0); }
    } },
    ...[0.16, 0.3, 0.84, 0.92].map(u => ({ box: [u - 0.015, 1.6, u + 0.015, 1.63], h: 2.5, cyl: true, col: { l: '#4a4f57', r: '#3a3f47', t: '#f2c230' } })),   // paletti
    pbFlag(0.1, 1.9, 22, ['#3f6fd9', '#3f6fd9', '#3f6fd9']),
    agLamp(0.92, 1.92),
  ]);
}

// ============ Scuola elementare 2x2 ============
// edificio giallo col tetto rosso e il campanile con la campana, cornici colorate alle finestre, portichetto d'entrata
// con il tetto e la scritta a colori, murale di mattoncini colorati; cortile di gomma rossa con il gioco della campana,
// altalena, scivolo, sabbiera, giostra; staccionata colorata, alberi, rastrelliera con le bici, bandiera
function drawSchool(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#79b45a');
  groundRect(c, ax, ay, base, [0.3, 1.1, 0.7, 2.0], r, '#d8d0bc');              // vialetto
  groundRect(c, ax, ay, base, [0.82, 1.12, 1.92, 1.92], r, '#c96f4e');           // cortile di gomma
  groundLine(c, ax, ay, base, r, [[0.88, 1.18], [1.86, 1.18], [1.86, 1.86], [0.88, 1.86]], '#f4e9d8', 0.6, true);
  if (DETAIL) {
    const sq = (u, v, col) => groundPoly(c, ax, ay, base, r, [[u, v], [u + 0.08, v], [u + 0.08, v + 0.08], [u, v + 0.08]], col);
    ['#f2c230', '#3f6fd9', '#2f8f4a', '#f2c230', '#d94141', '#3f6fd9'].forEach((col, i) => sq(0.94 + i * 0.09, 1.26, col));   // campana colorata
    groundPoly(c, ax, ay, base, r, ellipsePts(1.62, 1.66, 0.14, 0.14, 16), '#3f6fd9');
  }
  const WALL = { l: '#f4d36b', r: '#d8b24a', t: '#c9a43e' };
  const frame = (f, list, z0, z1, cols) => list.flatMap((a, i) => [
    { face: f, a: a - 0.02, b: a + 0.18, z0: z0 - 0.8, z1: z1 + 0.8, color: cols[i % cols.length] },
    { face: f, a, b: a + 0.16, z0, z1, color: '#9fd3e8' }]);
  const FR = ['#d94141', '#3f6fd9', '#2f8f4a', '#8a4fd9'];
  drawParts2(c, ax, ay, base, r, [
    { box: [0.12, 0.15, 1.88, 0.95], h: 13, col: WALL, roof: { rh: 8, back: '#9c3b2e', roof: '#c4513d', gable: '#f4d36b' }, doors: [
      ...frame('+v', [0.82, 1.1, 1.38, 1.64], 4, 10, FR), ...frame('-v', [0.24, 0.54, 0.84, 1.14, 1.44], 4, 10, FR),
      ...frame('+u', [0.28, 0.6], 4, 10, FR), ...frame('-u', [0.28, 0.6], 4, 10, FR),
      ...['+v', '-v'].flatMap(f => ['#d94141', '#f2c230', '#3f6fd9', '#2f8f4a', '#8a4fd9', '#f28c28'].map((col, i) => ({ face: f, a: 0.12 + i * 0.29, b: 0.12 + (i + 1) * 0.29, z0: 0, z1: 1.8, color: col }))),
    ], chimney: null },
    // campanile sul colmo, con la campana e il tettuccio
    { box: [0.94, 0.47, 1.06, 0.63], h: 6, z: 19, col: hflat('#f4f0e6', '#d8d2c4', '#c9c3b6'), doors: [
      ...['+v', '-v'].map(f => ({ face: f, a: 0.96, b: 1.04, z0: 1.5, z1: 5, color: '#3a3a40' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.5, b: 0.6, z0: 1.5, z1: 5, color: '#3a3a40' }))], after(bx, top) {
      const p = agP(1.0, 0.55, 22); c.fillStyle = '#d4af37'; c.beginPath(); c.arc(p[0], p[1], 0.9, 0, Math.PI * 2); c.fill();
      agCone([0.92, 0.45, 1.08, 0.65], top, '#c4513d', 4);
    } },
    // portichetto d'entrata col tetto a due falde e la scritta colorata
    { box: [0.3, 0.95, 0.7, 1.16], h: 9, col: WALL, roof: { rh: 4, back: '#9c3b2e', roof: '#c4513d', gable: '#f4d36b', cross: true }, doors: [
      { face: '+v', a: 0.4, b: 0.6, z0: 0, z1: 7, color: '#3f6fd9' }, { face: '+u', a: 0.99, b: 1.12, z0: 3, z1: 6.5, color: '#9fd3e8' }, { face: '-u', a: 0.99, b: 1.12, z0: 3, z1: 6.5, color: '#9fd3e8' }], after() {
      if (!DETAIL || !sbSeen('+v')) return;
      ['#d94141', '#f2c230', '#3f6fd9', '#2f8f4a', '#8a4fd9'].forEach((col, i) => { const p = agP(0.36 + i * 0.07, 1.16, 7.8); c.fillStyle = col; c.fillRect(p[0] - 0.7, p[1] - 0.8, 1.4, 1.5); });
    } },
    swingSet(c, ax, ay, base, 1.2, 1.56, 1.5),
    slide(c, ax, ay, base, r, 1.0, 1.42),
    sandbox(1.7, 1.22, 1.86, 1.42),
    carousel(c, ax, ay, base, 1.62, 1.66, 0.12),
    // staccionata colorata davanti al cortile (lati liberi)
    { box: [0.82, 1.9, 1.92, 1.93], h: 3, draw() {
      for (let u = 0.84, k = 0; u < 1.92; u += 0.06, k++) enLn(agP(u, 1.915, 0), agP(u, 1.915, 3), FR[k % 4], 0.9);
      enLn(agP(0.82, 1.915, 2.2), agP(1.92, 1.915, 2.2), '#f4f0e6', 0.6);
    } },
    pbBikes(0.08, 0.28, 1.2),
    partTree(c, ax, ay, base, 0.16, 1.62, 11),
    bench(1.0, 1.82, true),
  ]);
}

// ============ Scuola superiore 2x2 ============
// palazzo grigio chiaro di tre piani con le fasce verde acqua e le finestre a nastro, orologio e insegna col libro;
// palestra con il tetto curvo di lamiera e le finestre alte; pensilina d'entrata; campo da basket con i canestri e la
// tribunetta; scuolabus giallo parcheggiato, rastrelliera con le bici, alberi
function drawHighSchool(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#79b45a');
  groundRect(c, ax, ay, base, [0.3, 0.95, 0.7, 2.0], r, '#d8d0bc');
  groundRect(c, ax, ay, base, [0.04, 1.0, 0.28, 1.96], r, '#6f7278');            // sosta dello scuolabus
  groundRect(c, ax, ay, base, [0.84, 1.1, 1.92, 1.92], r, '#c46a3a');            // campo di basket
  groundRect(c, ax, ay, base, [0.9, 1.16, 1.86, 1.86], r, '#3f7fb5');
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.9, 1.16], [1.86, 1.16], [1.86, 1.86], [0.9, 1.86]], '#f2f2f2', 0.6, true);
    groundLine(c, ax, ay, base, r, [[1.38, 1.16], [1.38, 1.86]], '#f2f2f2', 0.6);
    groundLine(c, ax, ay, base, r, ellipsePts(1.38, 1.51, 0.12, 0.12, 16).concat([[1.5, 1.51]]), '#f2f2f2', 0.6);
    for (const [u0, s] of [[0.9, 1], [1.86, -1]]) groundLine(c, ax, ay, base, r, [[u0, 1.36], [u0 + s * 0.2, 1.36], [u0 + s * 0.2, 1.66], [u0, 1.66]], '#f2f2f2', 0.6);
    groundLine(c, ax, ay, base, r, [[0.1, 1.08], [0.1, 1.9]], '#f2c230', 0.6);
  }
  const W = hflat('#eceef0', '#c6ccd2', '#9aa3ad'), TEAL = '#3a8f9a', GLASS = '#9fd3e8';
  const MB = [0.12, 0.12, 1.3, 0.92], GY = [1.36, 0.12, 1.9, 0.92];
  const band = (f, B, z0, z1) => { const [a, b] = f[1] === 'v' ? [B[0], B[2]] : [B[1], B[3]]; return { face: f, a, b, z0, z1, color: TEAL }; };
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: MB, h: 28, col: W, doors: [
        ...['+v', '-v', '+u', '-u'].flatMap(f => [band(f, MB, 8.5, 9.6), band(f, MB, 17.5, 18.6), band(f, MB, 26.4, 28)]),
        ...['+v', '-v'].flatMap(f => [{ face: f, a: 0.18, b: 1.24, z0: 11, z1: 16, color: GLASS }, { face: f, a: 0.18, b: 1.24, z0: 20, z1: 25, color: GLASS }]),
        { face: '+v', a: 0.76, b: 1.24, z0: 2.5, z1: 7, color: GLASS }, { face: '-v', a: 0.18, b: 1.24, z0: 2.5, z1: 7, color: GLASS },
        ...['+u', '-u'].flatMap(f => [11, 20, 2.5].map(z => ({ face: f, a: 0.2, b: 0.84, z0: z, z1: z + (z < 5 ? 4.5 : 5), color: GLASS }))),
        { face: '+v', a: 0.36, b: 0.64, z0: 0, z1: 8, color: '#6f8aa0' },
        { face: '+v', a: 0.35, b: 0.65, z0: 19.2, z1: 25.8, color: '#eceef0' },   // riquadro pieno dell'orologio
      ], after(bx, top) {
        agFlatRoof(MB, top);
        if (!DETAIL) return;
        for (const f of ['+u', '-u', '+v', '-v']) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, MB);
          for (let t = a + 0.18; t < b - 0.08; t += 0.12) for (const z of [11, 20]) if (!(f === '+v' && z === 20 && t > 0.34 && t < 0.66)) enLn(agFacePt(f, MB, t, z), agFacePt(f, MB, t, z + 5), '#f2f4f6', 0.55); }
        pbClock(0.5, 0.92, 22.5, 0.1, 2.6, '#3a8f9a');   // orologio sopra l'entrata, nel piano della facciata
      } },
      { box: [0.22, 0.22, 0.5, 0.5], h: 4, z: 28, col: hflat('#cfd3d8', '#a9afb6', '#8a919c'), doors: [{ face: '+v', a: 0.3, b: 0.42, z0: 0, z1: 3.5, color: '#5b6068' }] },   // vano scale
      { box: [0.7, 0.3, 0.9, 0.5], h: 2.5, z: 28, col: hflat('#d6d9dc', '#b4b9be', '#e4e6e8') }, { box: [0.98, 0.3, 1.18, 0.5], h: 2.5, z: 28, col: hflat('#d6d9dc', '#b4b9be', '#e4e6e8') },
    ] },
    // palestra con il tetto curvo
    { box: GY, h: 15, col: hflat('#d8dde2', '#b4bac0', '#8a9198'), doors: [
      ...['+v', '-v'].map(f => ({ face: f, a: 1.4, b: 1.86, z0: 10, z1: 13.5, color: GLASS })), ...['+u', '-u'].map(f => ({ face: f, a: 0.16, b: 0.88, z0: 10, z1: 13.5, color: GLASS })),
      { face: '+v', a: 1.52, b: 1.72, z0: 0, z1: 7, color: '#6f8aa0' }, band('+v', GY, 7.8, 8.8), band('-v', GY, 7.8, 8.8), band('+u', GY, 7.8, 8.8), band('-u', GY, 7.8, 8.8)], after(bx, top) {
      // volta di lamiera lungo v
      const n = 10, z0 = 15, H = 5, pts = []; for (let i = 0; i <= n; i++) { const t = i / n, u = GY[0] + (GY[2] - GY[0]) * t; pts.push([u, z0 + Math.sin(Math.PI * t) * H]); }
      const fv = sbSeen('+v') ? GY[3] : GY[1], bv = fv === GY[3] ? GY[1] : GY[3];
      for (let i = 0; i < n; i++) {
        const [u0, z0a] = pts[i], [u1, z1a] = pts[i + 1];
        const lit = (z1a - z0a) * (sbSeen('+u') ? -1 : 1);
        sbFill(c, [agP(u0, bv, z0a), agP(u1, bv, z1a), agP(u1, fv, z1a), agP(u0, fv, z0a)], shadeC('#9aa3ad', enQ(lit * 0.06)));
        if (DETAIL) enLn(agP(u0, bv, z0a), agP(u0, fv, z0a), '#7d848b', 0.3);
      }
      sbFill(c, pts.map(([u, z]) => agP(u, fv, z)).concat([agP(GY[2], fv, z0), agP(GY[0], fv, z0)]), '#c6ccd2');   // testata
    } },
    // pensilina d'entrata
    { group: [
      { box: [0.3, 1.1, 0.33, 1.13], h: 8, col: hflat('#d8dce2', '#b4bac2', '#eef0f3') }, { box: [0.67, 1.1, 0.7, 1.13], h: 8, col: hflat('#d8dce2', '#b4bac2', '#eef0f3') },
      { box: [0.26, 0.92, 0.74, 1.16], h: 1.4, z: 8, col: hflat(TEAL, '#2c6f78', '#4fb0bb') },
    ] },
    // canestri e tribunetta
    { box: [0.86, 1.49, 0.89, 1.53], h: 11, col: hflat('#9aa0a8', '#7d838b', '#b4bac2'), after() { if (DETAIL) { const p = agP(0.89, 1.51, 11); c.fillStyle = '#ffffff'; c.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 2.4); c.fillStyle = '#e0602a'; c.fillRect(p[0] - 0.6, p[1] + 0.9, 2, 0.6); } } },
    { box: [1.87, 1.49, 1.9, 1.53], h: 11, col: hflat('#9aa0a8', '#7d838b', '#b4bac2'), after() { if (DETAIL) { const p = agP(1.87, 1.51, 11); c.fillStyle = '#ffffff'; c.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 2.4); c.fillStyle = '#e0602a'; c.fillRect(p[0] - 1.4, p[1] + 0.9, 2, 0.6); } } },
    { group: [0, 1, 2].map(k => ({ box: [1.0, 0.96 + k * 0.04, 1.76, 1.0 + k * 0.04], h: 3.9 - k * 1.3, col: hflat(k % 2 ? '#3f6fd9' : '#2f55b0', '#24448e', '#5a86e8') })) },   // tribunetta: gradoni più alti dietro
    pbVeh('bus', 0.16, 1.48, true, 0.4, '#f2c230'),
    pbBikes(0.76, 0.98, 1.02),
    partTree(c, ax, ay, base, 1.82, 0.98, 5),
  ]);
}
