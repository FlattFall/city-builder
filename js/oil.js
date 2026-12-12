// Settore del petrolio disegnato con molti più dettagli (richiesta dell'utente del 07/12, dopo agroalimentare, legno
// e tessile): pozzo petrolifero, piattaforma, porto, raffineria, distributore. Segue docs/come-disegnare-edifici.md.

// pezzo disegnato a mano: prisma (riquadro u0..u1, v0..v1, da z0 a z1) con le sole facce che si vedono
function oilPrism(u0, v0, u1, v1, z0, z1, col, top) {
  const c = R_C, f = (pts, k) => sbFill(c, pts.map(([u, v, z]) => agP(u, v, z)), k);
  const fu = sbSeen('+u') ? u1 : u0, fv = sbSeen('+v') ? v1 : v0;
  f([[fu, v0, z0], [fu, v1, z0], [fu, v1, z1], [fu, v0, z1]], sbSeen('+u') ? shadeC(col, -0.2) : shadeC(col, -0.05));
  f([[u0, fv, z0], [u1, fv, z0], [u1, fv, z1], [u0, fv, z1]], sbSeen('+v') ? col : shadeC(col, -0.12));
  f([[u0, v0, z1], [u1, v0, z1], [u1, v1, z1], [u0, v1, z1]], top || shadeC(col, 0.15));
}
// trave spessa da a a b (punti [u, v, z]): linea scura con il filo chiaro sopra
function oilBeam(a, b, w, col) {
  const p = agP(...a), q = agP(...b);
  aline(R_C, p, q, col, w); if (DETAIL) aline(R_C, [p[0], p[1] - w * 0.3], [q[0], q[1] - w * 0.3], shadeC(col, 0.35), w * 0.3);
}
// fiamma della torcia (animata)
function oilFlame(p, k = 1) {
  if (DETAIL) animSeen = true;
  const c = R_C, fl = (2.6 + Math.sin(animT * 9 + k) * 0.8) * k;
  const g = c.createRadialGradient(p[0], p[1] - fl, 0, p[0], p[1] - fl, fl * 2.2);
  g.addColorStop(0, 'rgba(255,200,90,0.45)'); g.addColorStop(1, 'rgba(255,140,40,0)');
  c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1] - fl, fl * 2.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f2702a'; c.beginPath(); c.ellipse(p[0], p[1] - fl, 1.7 * k, fl, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f9b23a'; c.beginPath(); c.ellipse(p[0], p[1] - fl * 0.8, 1.1 * k, fl * 0.75, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fff1a0'; c.beginPath(); c.ellipse(p[0], p[1] - fl * 0.55, 0.55 * k, fl * 0.45, 0, 0, Math.PI * 2); c.fill();
}
// serbatoio a tetto galleggiante: cilindro bianco con le fasce, scaletta a chiocciola e il bordo del tetto
function oilTank(B, h, col = TANK, z = 0, logo) {
  return { box: B, h, z, cyl: true, col, after(bx, top) {
    agTankLines(B, SB_B + z / STEP, top, '#b8bcb6');
    if (!DETAIL) return;
    const p = sbP((B[0] + B[2]) / 2, (B[1] + B[3]) / 2, top), rr = (B[2] - B[0]) / 2 * TW * 0.7071, ry = rr * TH / TW;
    R_C.strokeStyle = '#a4a8a2'; R_C.lineWidth = 0.5; R_C.beginPath(); R_C.ellipse(p[0], p[1], rr * 0.82, ry * 0.82, 0, 0, Math.PI * 2); R_C.stroke();
    R_C.fillStyle = '#c9ccc6'; R_C.beginPath(); R_C.ellipse(p[0], p[1] + 0.3, rr * 0.8, ry * 0.8, 0, 0, Math.PI * 2); R_C.fill();
    if (logo) { const q = sbP((B[0] + B[2]) / 2, (B[1] + B[3]) / 2, SB_B + (z + h * 0.55) / STEP); R_C.fillStyle = logo; R_C.beginPath(); R_C.ellipse(q[0] + rr * 0.1, q[1] + ry, rr * 0.4, rr * 0.16, 0, 0, Math.PI * 2); R_C.fill(); }
  } };
}
// colonna di distillazione: cilindro alto con le piattaforme ad anello e la ringhiera, scaletta
function oilColumn(B, h, bands) {
  return { box: B, h, cyl: true, col: { l: '#c8cdd2', r: '#9aa1a9', t: '#dfe3e6' }, after(bx, top) {
    if (!DETAIL) return;
    const cu = (B[0] + B[2]) / 2, cv = (B[1] + B[3]) / 2, rr = (B[2] - B[0]) / 2 * TW * 0.7071 * 1.45, ry = rr * TH / TW;
    for (const f of bands) {   // piattaforma ad anello: grigliato scuro e ringhiera gialla
      const p = sbP(cu, cv, SB_B + h * f / STEP);
      R_C.strokeStyle = '#4a4f57'; R_C.lineWidth = 0.9; R_C.beginPath(); R_C.ellipse(p[0], p[1], rr, ry, 0, 0, Math.PI); R_C.stroke();
      R_C.strokeStyle = '#e8c23a'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.ellipse(p[0], p[1] - 1.6, rr, ry, 0, 0, Math.PI); R_C.stroke();
      for (const k of [-0.9, -0.45, 0, 0.45, 0.9]) { const x = p[0] + rr * k, y = p[1] + ry * Math.sqrt(1 - k * k); aline(R_C, [x, y], [x, y - 1.6], '#e8c23a', 0.35); }
    }
    const p0 = sbP(cu, cv, SB_B), p1 = sbP(cu, cv, top), x = p0[0] + rr * 0.3 / 1.45;
    R_C.strokeStyle = '#5b6068'; R_C.lineWidth = 0.35; R_C.beginPath(); R_C.moveTo(x, p0[1] + 1); R_C.lineTo(x, p1[1] + 1); R_C.moveTo(x + 1.2, p0[1] + 1); R_C.lineTo(x + 1.2, p1[1] + 1);
    for (let y = p0[1]; y > p1[1] + 2; y -= 1.3) { R_C.moveTo(x, y); R_C.lineTo(x + 1.2, y); } R_C.stroke();
  } };
}

// ============ Pozzo petrolifero 1x1 ============
// pompa a cavalletto vera: basamento, riduttore con le manovelle e i contrappesi rossi che girano, cavalletto ad A con
// le crociere, bilanciere blu con la testa di cavallo gialla che va su e giù, briglia e testa pozzo con le valvole;
// dietro il serbatoio nero con la scaletta, il motore, il quadro elettrico
function drawOilWell(c, x, y, base, r) {
  withRotSize(1, () => {
    agSet(c, x, y, base, r);
    groundRect(c, x, y, base, [0.03, 0.03, 0.97, 0.97], r, '#b3aa96');
    groundRect(c, x, y, base, [0.06, 0.28, 0.94, 0.72], r, '#c9c6bd');
    if (DETAIL) groundPoly(c, x, y, base, r, ellipsePts(0.14, 0.62, 0.1, 0.07, 12), 'rgba(30,24,18,0.45)');
    const BL = '#2f4f8a', near = sbSeen('+v') ? 1 : -1;
    const th = animT * 1.8, tilt = Math.sin(th) * 2.6;   // angolo della manovella e oscillazione del bilanciere
    if (DETAIL) animSeen = true;
    const crank = (s) => {   // manovella e contrappeso su un lato (s = +1 / -1 lungo v)
      const v = 0.5 + s * 0.085, cu = 0.74, cz = 6;
      const pu = cu + Math.cos(th) * 0.075, pz = cz + Math.sin(th) * 3.4;
      oilBeam([cu, v, cz], [pu, v, pz], 1.1, '#5b6068');
      const cw = (k) => [cu + Math.cos(th + Math.PI) * 0.09 * k, v, cz + Math.sin(th + Math.PI) * 4 * k];
      const q = agP(...cw(1)); c.fillStyle = '#c8382e'; c.beginPath(); c.arc(q[0], q[1], 2.0, 0, Math.PI * 2); c.fill();
      if (DETAIL) { c.fillStyle = '#e86050'; c.beginPath(); c.arc(q[0] - 0.5, q[1] - 0.5, 0.8, 0, Math.PI * 2); c.fill(); }
      oilBeam([cu, v, cz], cw(1), 1.4, '#a83030');
      oilBeam([pu, v, pz], [0.73, v, 15 - tilt * 0.9], 0.6, '#3a3f47');   // biella fino alla coda del bilanciere
      return null;
    };
    drawParts2(c, x, y, base, r, [
      { box: [0.68, 0.04, 0.9, 0.26], h: 10, cyl: true, col: { l: '#3a3a40', r: '#2b2b30', t: '#4a4a52' }, after(bx, top) { agTankLines([0.68, 0.04, 0.9, 0.26], SB_B, top, '#55555c'); } },
      { box: [0.08, 0.06, 0.2, 0.14], h: 6, col: hflat('#d6d8da', '#b0b4b8', '#e6e8ea'), doors: [{ face: '+v', a: 0.1, b: 0.18, z0: 1.5, z1: 5, color: '#9aa1a9' }] },   // quadro elettrico
      { box: [0.1, 0.3, 0.92, 0.7], h: 26, draw() {
        oilPrism(0.2, 0.4, 0.9, 0.6, 0, 1.4, '#4a4f57');                                         // basamento
        if (near < 0) crank(1); else crank(-1);                                                   // manovella lontana
        oilPrism(0.8, 0.44, 0.9, 0.56, 1.4, 4.2, '#5b6068');                                      // motore
        oilPrism(0.66, 0.43, 0.8, 0.57, 1.4, 7.2, '#6b7077');                                     // riduttore
        // cavalletto ad A: due gambe per lato e le crociere
        for (const s of [-near, near]) {
          const v0 = 0.5 + s * 0.09, top = [0.5, 0.5 + s * 0.02, 15];
          oilBeam([0.4, v0, 1.4], top, 1.1, '#5b6068'); oilBeam([0.6, v0, 1.4], top, 1.1, '#5b6068');
          if (DETAIL) { aline(c, agP(0.43, v0 - s * 0.01, 6), agP(0.57, v0 - s * 0.01, 6), '#5b6068', 0.6); aline(c, agP(0.46, v0 - s * 0.015, 10), agP(0.54, v0 - s * 0.015, 10), '#5b6068', 0.6); }
        }
        // testa pozzo con le valvole e la briglia
        oilPrism(0.13, 0.46, 0.19, 0.54, 0, 3.5, '#7a8088');
        if (DETAIL) { const w = agP(0.16, 0.5 + near * 0.05, 2.6); c.strokeStyle = '#c8382e'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(w[0], w[1], 1, 0.6, 0, 0, Math.PI * 2); c.stroke(); }
        const hz = 15 + tilt;   // quota della testa di cavallo
        aline(c, agP(0.16, 0.5, 3.5), agP(0.16, 0.5, hz - 3.2), '#2b2b30', 0.5);               // briglia
        // bilanciere: trave da u 0.2 a 0.74 che gira intorno al perno (0.5, 15)
        oilBeam([0.21, 0.5, hz], [0.74, 0.5, 15 - tilt * 0.9], 1.9, BL);
        const pv = agP(0.5, 0.5, 15.3); c.fillStyle = '#2b2b30'; c.beginPath(); c.arc(pv[0], pv[1], 0.9, 0, Math.PI * 2); c.fill();
        // testa di cavallo: arco giallo davanti alla trave
        const hd = []; for (let k = 0; k <= 8; k++) { const t = -Math.PI / 2 + Math.PI * k / 8; hd.push(agP(0.21 - Math.cos(t) * 0.06, 0.5, hz + Math.sin(t) * 3.2)); }
        hd.push(agP(0.24, 0.5, hz + 3.2)); hd.push(agP(0.24, 0.5, hz - 3.2));
        sbFill(c, hd, '#f2c230');
        if (DETAIL) aline(c, hd[0], hd[8], '#c99a1e', 0.5);
        if (near > 0) crank(1); else crank(-1);                                                   // manovella vicina
      } },
    ]);
  });
}

// ============ Distributore 1x1 ============
// pensilina bianca con la fascia rossa e le luci, due isole con le colonnine (schermo, pistole, tubi), negozietto
// di vetro con l'insegna, totem dei prezzi con le cifre, cestini e compressore dell'aria
function drawGasStation(c, x, y, base, r) {
  withRotSize(1, () => {
    agSet(c, x, y, base, r);
    const RD = '#d63a2f';
    groundRect(c, x, y, base, [0.04, 0.04, 0.96, 0.96], r, '#6f7278');
    groundRect(c, x, y, base, [0.06, 0.06, 0.62, 0.36], r, '#d2ccbf');
    if (DETAIL) for (const u of [0.3, 0.66]) groundLine(c, x, y, base, r, [[u, 0.44], [u, 0.92]], '#e8e8e8', 0.5);
    const pump = (u, v, col) => ({ group: [
      { box: [u - 0.05, v - 0.025, u + 0.05, v + 0.025], h: 0.8, col: AGC.concrete },
      { box: [u - 0.03, v - 0.018, u + 0.03, v + 0.018], h: 5.5, z: 0.8, col: hflat('#f4f4f2', '#d6d6d2', col), doors: [
        { face: '+v', a: u - 0.022, b: u + 0.022, z0: 2.8, z1: 4.2, color: '#2b3f55' }, { face: '-v', a: u - 0.022, b: u + 0.022, z0: 2.8, z1: 4.2, color: '#2b3f55' },
        { face: '+v', a: u - 0.03, b: u + 0.03, z0: 4.7, z1: 5.5, color: col }, { face: '-v', a: u - 0.03, b: u + 0.03, z0: 4.7, z1: 5.5, color: col }], after() {
        if (!DETAIL) return;
        for (const s of [-1, 1]) { const f = s > 0 ? '+u' : '-u'; if (!sbSeen(f)) continue; const p = agP(u + s * 0.031, v, 3.2), q = agP(u + s * 0.05, v + 0.01, 1.2);
          c.strokeStyle = '#2b2b30'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(q[0] + s, q[1] + 1, q[0], q[1]); c.stroke(); c.fillStyle = '#2b2b30'; c.fillRect(p[0] - 0.4, p[1] - 0.6, 0.8, 1.1); }
      } },
    ] });
    drawParts2(c, x, y, base, r, [
      // negozio con la vetrata e l'insegna rossa
      { box: [0.08, 0.08, 0.6, 0.34], h: 8.5, col: hflat('#f2f2ee', '#cfd1cc', '#9aa1aa'), doors: [
        { face: '+v', a: 0.12, b: 0.56, z0: 1, z1: 6, color: '#9fd3e8' }, { face: '+v', a: 0.08, b: 0.6, z0: 6.6, z1: 8.2, color: RD },
        { face: '+u', a: 0.12, b: 0.3, z0: 2, z1: 6, color: '#9fd3e8' }, { face: '-u', a: 0.12, b: 0.3, z0: 2, z1: 6, color: '#9fd3e8' },
        { face: '-v', a: 0.4, b: 0.5, z1: 6, color: '#7a8088' }], after(bx, top) {
        agFlatRoof([0.08, 0.08, 0.6, 0.34], top, '#a4aab2');
        if (DETAIL && sbSeen('+v')) { aline(c, agP(0.34, 0.34, 1), agP(0.34, 0.34, 6), '#5b6068', 0.5); for (const u of [0.2, 0.46]) aline(c, agP(u, 0.34, 1), agP(u, 0.34, 6), '#e8eef2', 0.4); }
      } },
      // totem dei prezzi con la goccia e le cifre
      { box: [0.82, 0.06, 0.9, 0.12], h: 17, col: hflat('#f4f4f2', '#d6d6d2', RD), after(bx, top) {
        if (!DETAIL) return; const f = sbSeen('+v') ? '+v' : '-v', v = f === '+v' ? 0.12 : 0.06;
        const q = (u, z) => agP(u, v, z);
        sbFill(c, [q(0.82, 13), q(0.9, 13), q(0.9, 17), q(0.82, 17)], RD);
        const g = q(0.86, 15); c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(g[0], g[1] - 1.4); c.quadraticCurveTo(g[0] + 1, g[1], g[0], g[1] + 0.8); c.quadraticCurveTo(g[0] - 1, g[1], g[0], g[1] - 1.4); c.fill();
        for (const [z, col] of [[11, '#2bd06a'], [8.8, '#f2c230']]) { sbFill(c, [q(0.825, z - 1.6), q(0.895, z - 1.6), q(0.895, z), q(0.825, z)], '#1e2126'); aline(c, q(0.835, z - 0.8), q(0.885, z - 0.8), col, 0.8); }
      } },
      { box: [0.68, 0.12, 0.76, 0.2], h: 4, col: hflat('#3f6fd9', '#2f55a8', '#5a86e8') },   // aria e acqua
      // isole con le colonnine sotto la pensilina (gruppo: la pensilina sta sopra)
      { group: [
        ...[pump(0.3, 0.58, RD), pump(0.66, 0.58, '#2f8f4a'), pump(0.3, 0.8, RD), pump(0.66, 0.8, '#2f8f4a')].flatMap(p => p.group),
        ...[[0.16, 0.5], [0.84, 0.5], [0.16, 0.88], [0.84, 0.88]].map(([u, v]) => ({ box: [u - 0.015, v - 0.015, u + 0.015, v + 0.015], h: 11, col: hflat('#e6e6e2', '#c4c4c0', '#f0f0ec') })),
        { box: [0.1, 0.44, 0.9, 0.94], h: 2.2, z: 11, col: hflat('#f4f4f2', '#d6d6d2', '#ffffff'), doors: [
          { face: '+v', a: 0.1, b: 0.9, z0: 0.3, z1: 1.9, color: RD }, { face: '-v', a: 0.1, b: 0.9, z0: 0.3, z1: 1.9, color: RD },
          { face: '+u', a: 0.44, b: 0.94, z0: 0.3, z1: 1.9, color: RD }, { face: '-u', a: 0.44, b: 0.94, z0: 0.3, z1: 1.9, color: RD }], after(bx, top) {
          if (!DETAIL) return;
          const f = sbSeen('+v') ? '+v' : '-v', v = f === '+v' ? 0.94 : 0.44, g = agP(0.5, v, 12.1);
          c.fillStyle = '#ffffff'; c.beginPath(); c.arc(g[0], g[1], 0.7, 0, Math.PI * 2); c.fill();   // marchio
          for (const u of [0.3, 0.66]) for (const vv of [0.6, 0.78]) { const p = agP(u, vv, 11); c.fillStyle = 'rgba(255,250,220,0.35)'; c.beginPath(); c.ellipse(p[0], p[1] + 9, 1.6, 0.8, 0, 0, Math.PI * 2); c.fill(); }   // luce a terra
        } },
      ] },
    ]);
  });
}

// ============ Raffineria 2x2 ============
// serbatoi a tetto galleggiante nel bacino di contenimento, colonne di distillazione con le piattaforme, forno con
// i camini a strisce, tubazioni su un rack, torcia con la fiamma, sala controllo con l'insegna, autocisterna
function drawRefinery(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#8f8d86');
  groundRect(c, ax, ay, base, [0.04, 0.04, 0.82, 1.3], r, '#a8a49a');   // bacino dei serbatoi
  groundRect(c, ax, ay, base, [0.3, 1.36, 0.7, 1.98], r, '#6f7278');
  if (DETAIL) { groundLine(c, ax, ay, base, r, [[0.04, 0.04], [0.82, 0.04], [0.82, 1.3], [0.04, 1.3]], '#d6d2c6', 1.2, true); }
  const PIPE = ['#c8382e', '#e8c23a', '#3f6fd9', '#8a8f96'];
  drawParts2(c, ax, ay, base, r, [
    oilTank([0.08, 0.08, 0.66, 0.66], 14, { l: '#f2f2ee', r: '#cfd1cc', t: '#e4e6e2', band: [0.62], bandColor: '#2f8f4a' }),
    oilTank([0.1, 0.76, 0.52, 1.18], 11),
    { box: [0.6, 0.86, 0.76, 1.02], h: 6, cyl: true, col: { l: '#e0e2de', r: '#bcc0ba', t: '#eceeea' } },
    oilColumn([0.96, 0.12, 1.14, 0.3], 48, [0.35, 0.62, 0.88]),
    oilColumn([1.24, 0.16, 1.38, 0.3], 38, [0.45, 0.82]),
    oilColumn([1.5, 0.15, 1.62, 0.27], 28, [0.7]),
    // forno: blocco di mattoni refrattari con due camini a strisce bianche e rosse
    { group: [
      { box: [0.94, 0.42, 1.46, 0.74], h: 13, col: hflat('#8a5a48', '#6e4638', '#5b6068'), doors: [
        ...agWins('+v', [1.0, 1.15, 1.3], 3, 5, 0.08, '#f2a33a'), ...agWins('+u', [0.5, 0.62], 3, 5, 0.06, '#f2a33a'), ...agWins('-u', [0.5, 0.62], 3, 5, 0.06, '#f2a33a'), ...agWins('-v', [1.0, 1.15, 1.3], 3, 5, 0.08, '#f2a33a')] },
      { box: [1.02, 0.5, 1.12, 0.6], h: 22, z: 13, cyl: true, col: { l: '#f2f2ee', r: '#cfd1cc', t: '#3a3a40', band: [0.3, 0.65, 0.9], bandColor: '#c8382e', hollow: '#2b2b30' } },
      { box: [1.28, 0.54, 1.38, 0.64], h: 18, z: 13, cyl: true, col: { l: '#f2f2ee', r: '#cfd1cc', t: '#3a3a40', band: [0.4, 0.85], bandColor: '#c8382e', hollow: '#2b2b30' }, after() {
        agSmoke(...agP(1.07, 0.55, 35), 0.2, true); } },
    ] },
    // rack delle tubazioni lungo u, con i portali e quattro tubi colorati
    { box: [0.86, 0.84, 1.92, 0.98], h: 10, draw() {
      const fr = sbSeen('+v') ? [0.98, 0.84] : [0.84, 0.98];
      for (const u of [0.9, 1.2, 1.5, 1.8]) for (const v of fr.slice().reverse()) oilBeam([u, v, 0], [u, v, 8.5], 0.9, '#6b7077');
      for (const u of [0.9, 1.2, 1.5, 1.8]) oilBeam([u, 0.84, 8.5], [u, 0.98, 8.5], 0.8, '#6b7077');
      PIPE.forEach((col, i) => { const v = sbSeen('+v') ? 0.86 + i * 0.035 : 0.965 - i * 0.035; oilBeam([0.88, v, 9.3], [1.9, v, 9.3], 1.1, col); });
    } },
    // torcia dietro a destra con la fiamma
    { box: [1.8, 0.08, 1.9, 0.18], h: 42, col: hflat('#c8cdd2', '#9aa1a9', '#5b6068'), after(bx, top) {
      if (DETAIL) for (let z = 4; z < 40; z += 6) aline(c, agP(1.8, 0.18, z), agP(1.9, 0.18, z + 6), '#7a8088', 0.4);
      oilFlame(agP(1.85, 0.13, 43), 1.1);
    } },
    // sala controllo con l'insegna e le finestre a nastro
    { box: [0.96, 1.16, 1.62, 1.46], h: 10, col: hflat('#ece8dc', '#c9c4b6', '#9aa3ad'), doors: [
      { face: '+v', a: 1.02, b: 1.16, z1: 7.5, color: '#4a4f5a' }, ...agWins('+v', [1.22, 1.38], 3.5, 7.5, 0.14), ...agWins('-v', [1.04, 1.22, 1.4], 3.5, 7.5, 0.14),
      ...agWins('+u', [1.22], 3.5, 7.5, 0.16), ...agWins('-u', [1.22], 3.5, 7.5, 0.16),
      agSign('+v', [0.96, 1.16, 1.62, 1.46], 1.0, 1.58, 8, 9.8, '#2f8f4a', ['gasoline', 'diesel'])], after(bx, top) {
      agFlatRoof([0.96, 1.16, 1.62, 1.46], top); agSignPaint([0.96, 1.16, 1.62, 1.46], this.doors);
    } },
    { box: [1.72, 1.24, 1.86, 1.38], h: 5, col: AGC.steel },
    // autocisterna che carica davanti
    { box: [1.0, 1.62, 1.6, 1.82], h: 11, draw(b) {
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2, d = rotVec(1, 0, r);
      drawVehicle(c, { kind: 'van', stripe: '#2f8f4a', pos: { mx, my, h: base }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    } },
    agLamp(1.92, 1.92), agLamp(0.08, 1.92),
  ]);
}

// ============ Piattaforma petrolifera 2x2 (sull'acqua) ============
// gambe gialle con le crociere, ponte inferiore grigio con il bordo, alloggi a più piani bianchi e arancioni con le
// scialuppe e l'eliporto sopra, torre di trivellazione a traliccio sulla piattaforma di perforazione, gru col braccio,
// serbatoi, braccio della torcia che sporge sul mare con la fiamma
function drawOilPlatform(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const D = 13, Y = '#e8c23a', DK = D + 3;
  // gambe e crociere: da dietro in avanti
  const legs = [[0.28, 0.28], [1.72, 0.28], [0.28, 1.72], [1.72, 1.72]].sort((p, q) => { const a = rotUV(...p, r), b = rotUV(...q, r); return a[0] + a[1] - b[0] - b[1]; });
  for (const [u, v] of legs) {
    oilPrism(u - 0.07, v - 0.07, u + 0.07, v + 0.07, -2, D, Y);
    if (DETAIL) { const w = agP(u, v, -1); c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(w[0], w[1] + 0.5, 4, 1.3, 0, 0, Math.PI * 2); c.fill(); }
  }
  if (DETAIL) for (const [a, b] of [[[0.28, 1.72], [1.72, 1.72]], [[1.72, 0.28], [1.72, 1.72]], [[0.28, 0.28], [0.28, 1.72]], [[0.28, 0.28], [1.72, 0.28]]]) {
    const mid = rotUV((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, r), ctr = rotUV(1, 1, r); if (mid[0] + mid[1] < ctr[0] + ctr[1]) continue;   // solo le facce davanti
    aline(c, agP(a[0], a[1], 1), agP(b[0], b[1], D - 1), '#c9a42a', 0.9); aline(c, agP(b[0], b[1], 1), agP(a[0], a[1], D - 1), '#c9a42a', 0.9);
    aline(c, agP(a[0], a[1], D / 2), agP(b[0], b[1], D / 2), '#c9a42a', 0.7);
  }
  oilPrism(0.08, 0.08, 1.92, 1.92, D, DK, '#6b7077', '#8f959d');   // ponte
  if (DETAIL) { for (const f of ['+u', '+v', '-u', '-v']) if (sbSeen(f)) aline(c, agFacePt(f, [0.08, 0.08, 1.92, 1.92], f[1] === 'v' ? 0.08 : 0.08, DK - 0.6), agFacePt(f, [0.08, 0.08, 1.92, 1.92], 1.92, DK - 0.6), Y, 0.7);
    for (let k = 1; k < 8; k++) aline(c, agP(0.08 + k * 0.23, 0.08, DK), agP(0.08 + k * 0.23, 1.92, DK), 'rgba(0,0,0,0.12)', 0.4); }
  const deck = (p) => Object.assign(p, { z: DK + (p.z || 0) });
  // eliporto sopra gli alloggi: ottagono verde con il cerchio giallo e la H, sostegni
  // eliporto sopra gli alloggi, più in alto del tetto: telaio d'acciaio (pali dritti e crociere che partono dal tetto,
  // non dalle finestre), piano scuro sotto, ottagono verde con il cerchio giallo, la H e la rete di bordo
  const HZ = DK + 16, HD = HZ + 6;
  const heli = { box: [0.1, 1.06, 0.9, 1.86], h: 1, z: HD, draw() {
    const cu = 0.5, cv = 1.46, R = 0.42, pts = []; for (let k = 0; k < 8; k++) { const t = Math.PI / 8 + k * Math.PI / 4; pts.push([cu + Math.cos(t) * R, cv + Math.sin(t) * R]); }
    const posts = [[0.26, 1.18], [0.74, 1.18], [0.74, 1.74], [0.26, 1.74]];
    const order = posts.map(p => { const q = rotUV(...p, r); return { p, d: q[0] + q[1] }; }).sort((a, b) => a.d - b.d).map(o => o.p);
    for (const [u, v] of order) {   // pali dal tetto al piano, con il piede
      oilPrism(u - 0.018, v - 0.018, u + 0.018, v + 0.018, HZ, HD - 0.8, '#6b7077');
    }
    if (DETAIL) for (let i = 0; i < 4; i++) { const [a, b2] = [order[i], order[(i + 1) % 4]]; aline(c, agP(a[0], a[1], HZ + 0.4), agP(b2[0], b2[1], HD - 1), '#8a9098', 0.45); }
    sbFill(c, pts.map(([u, v]) => agP(u, v, HD - 0.9)), '#2b2f36');
    const z = HD;
    sbFill(c, pts.map(([u, v]) => agP(u, v, z)), '#3f8f4a');
    if (!DETAIL) return;
    for (let i = 0; i < 8; i++) { const a = pts[i], b2 = pts[(i + 1) % 8]; sbFill(c, [agP(a[0], a[1], z - 0.9), agP(b2[0], b2[1], z - 0.9), agP(b2[0], b2[1], z), agP(a[0], a[1], z)], 'rgba(30,34,40,0.6)'); }
    const ring = []; for (let k = 0; k < 20; k++) { const t = k / 20 * Math.PI * 2; ring.push(agP(cu + Math.cos(t) * 0.26, cv + Math.sin(t) * 0.26, z)); }
    c.strokeStyle = Y; c.lineWidth = 0.8; c.beginPath(); ring.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.9; c.beginPath();
    for (const [a, b2] of [[[-0.08, -0.11], [-0.08, 0.11]], [[0.08, -0.11], [0.08, 0.11]], [[-0.08, 0], [0.08, 0]]]) { const p = agP(cu + a[0], cv + a[1], z), q = agP(cu + b2[0], cv + b2[1], z); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
    c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.5; c.beginPath(); pts.forEach(([u, v], i) => { const p = agP(u, v, z); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.closePath(); c.stroke();
    for (let i = 0; i < 8; i++) { const [u, v] = pts[i]; aline(c, agP(u, v, z), agP(u, v, z + 1), '#c8cdd2', 0.35); }   // rete di bordo
  } };
  drawParts2(c, ax, ay, base, r, [
    // alloggi: tre piani con le finestre, fascia arancione, scialuppe arancioni sul fianco, eliporto in cima
    { group: [
      deck({ box: [0.2, 1.12, 0.8, 1.8], h: 16, col: hflat('#f2f2ee', '#cfd1cc', '#9aa1a9'), doors: [
        ...[3, 8, 13].flatMap(z => [...agWins('+v', [0.26, 0.42, 0.58], z, z + 2.6, 0.1), ...agWins('-v', [0.26, 0.42, 0.58], z, z + 2.6, 0.1),
          ...agWins('+u', [1.2, 1.38, 1.56], z, z + 2.6, 0.1), ...agWins('-u', [1.2, 1.38, 1.56], z, z + 2.6, 0.1)]),
        { face: '+v', a: 0.2, b: 0.8, z0: 6.2, z1: 7.2, color: '#f08a1a' }, { face: '-v', a: 0.2, b: 0.8, z0: 6.2, z1: 7.2, color: '#f08a1a' },
        { face: '+u', a: 1.12, b: 1.8, z0: 6.2, z1: 7.2, color: '#f08a1a' }, { face: '-u', a: 1.12, b: 1.8, z0: 6.2, z1: 7.2, color: '#f08a1a' }] }),
      heli,
    ] },
    { box: [0.82, 1.2, 0.92, 1.72], h: 3, z: DK + 4, draw() {   // scialuppe di salvataggio sul fianco +u
      for (const v of [1.3, 1.6]) { oilPrism(0.83, v - 0.1, 0.92, v + 0.1, DK + 4, DK + 6.2, '#f08a1a', '#ffb050'); if (DETAIL) aline(c, agP(0.83, v - 0.1, DK + 5.4), agP(0.83, v + 0.1, DK + 5.4), '#ffffff', 0.5); }
    } },
    // piattaforma di perforazione e torre a traliccio rossa e bianca
    { box: [0.98, 0.22, 1.5, 0.74], h: 4, z: DK, col: hflat('#5b6068', '#4a4f57', '#7a8088'), after(bx, top) {
      const H = 36, cu = 1.24, cv = 0.48, feet = [[1.02, 0.26], [1.46, 0.26], [1.46, 0.7], [1.02, 0.7]], z0 = DK + 4;
      const at = (f, z) => { const [fu, fv] = feet[f], s = z / H; return agP(fu + (cu - fu) * s * 0.78, fv + (cv - fv) * s * 0.78, z0 + z); };
      const vis = [0, 1, 2, 3].map(f => rotUV(...feet[f], r)).map(p => p[0] + p[1]);
      const pairs = [[0, 1], [1, 2], [2, 3], [3, 0]].sort((a, b) => (vis[a[0]] + vis[a[1]]) - (vis[b[0]] + vis[b[1]]));
      for (const [f1, f2] of pairs) {
        c.strokeStyle = (vis[f1] + vis[f2]) > (vis[0] + vis[2]) ? '#d94141' : '#a83030'; c.lineWidth = 0.7; c.beginPath();
        for (let z = 0; z < H - 4; z += 6) { c.moveTo(...at(f1, z)); c.lineTo(...at(f2, z + 6)); c.moveTo(...at(f2, z)); c.lineTo(...at(f1, z + 6)); c.moveTo(...at(f1, z + 6)); c.lineTo(...at(f2, z + 6)); }
        c.stroke();
      }
      c.strokeStyle = '#f2f2f2'; c.lineWidth = 1.2; for (let f = 0; f < 4; f++) { c.beginPath(); c.moveTo(...at(f, 0)); c.lineTo(...at(f, H)); c.stroke(); }
      const t = agP(cu, cv, z0 + H + 1.5); c.fillStyle = '#f2f2f2'; c.fillRect(t[0] - 1.8, t[1] - 1, 3.6, 2.6);
      if (DETAIL) { aline(c, t, agP(cu, cv, z0 + 4), '#2b2b30', 0.4); c.fillStyle = '#ff4040'; c.fillRect(t[0] - 0.5, t[1] - 2, 1, 1); }
    } },
    // gru: piedistallo, cabina e braccio giallo che sporge sul mare
    { box: [1.6, 1.24, 1.76, 1.4], h: 9, z: DK, cyl: true, col: { l: '#d6d8da', r: '#a8adb2', t: '#e6e8ea' }, after(bx, top) {
      const tz = 9 + DK;
      oilPrism(1.6, 1.26, 1.76, 1.38, tz, tz + 4, Y);
      if (DETAIL && sbSeen('+u')) sbFill(c, [agP(1.76, 1.28, tz + 1.5), agP(1.76, 1.36, tz + 1.5), agP(1.76, 1.36, tz + 3.4), agP(1.76, 1.28, tz + 3.4)], '#9fd3e8');
      oilBeam([1.7, 1.32, tz + 2], [2.25, 1.75, tz + 14], 1.4, Y);
      if (DETAIL) { aline(c, agP(2.25, 1.75, tz + 14), agP(2.25, 1.75, tz + 2), '#2b2b30', 0.4); const h = agP(2.25, 1.75, tz + 2); c.fillStyle = '#3a3a40'; c.fillRect(h[0] - 0.6, h[1], 1.2, 1); }
    } },
    oilTank([1.5, 1.52, 1.7, 1.72], 7, TANK, DK), oilTank([1.22, 1.52, 1.42, 1.72], 7, TANK, DK),
    { box: [1.05, 1.0, 1.4, 1.2], h: 4, z: DK, col: hflat('#3f6fd9', '#2f55a8', '#5a86e8') },   // container
    // torcia: traliccio alto e sottile nell'angolo con la fiamma in cima
    { box: [1.72, 0.12, 1.86, 0.26], h: 30, z: DK, draw() {
      const feet = [[1.73, 0.13], [1.85, 0.13], [1.85, 0.25], [1.73, 0.25]], H = 30, z0 = DK;
      const at = (i, z) => { const [u, v] = feet[i], s = z / H * 0.6; return agP(u + (1.79 - u) * s, v + (0.19 - v) * s, z0 + z); };
      const vis = feet.map(p => { const q = rotUV(...p, r); return q[0] + q[1]; });
      const order = [0, 1, 2, 3].sort((x, y) => vis[x] - vis[y]);
      for (const i of order) { aline(c, at(i, 0), at(i, H), '#c8cdd2', 0.9); const j = (i + 1) % 4; if (DETAIL) for (let z = 0; z < H; z += 5) aline(c, at(i, z), at(j, z + 5), '#9aa1a9', 0.4); }
      oilFlame(agP(1.79, 0.19, DK + H + 1), 1.2);
    } },
  ]);
}

// ============ Porto 2x2 ============
// banchina sul retro (verso l'acqua) con il bordo giallo, i parabordi e le bitte; gru a portale gialla con la cabina,
// le funi e il container appeso; magazzino portuale di lamiera con i portoni; uffici; pile di container con le
// nervature; serbatoi; muletto e camion
function drawPort(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.02, 1.96, 0.46], r, '#b0aca2');
  groundRect(c, ax, ay, base, [0.04, 0.46, 1.96, 1.98], r, '#8d8f94');
  groundRect(c, ax, ay, base, [0.28, 1.45, 0.72, 1.98], r, '#7b7f86');
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.04, 0.05], [1.96, 0.05]], '#f2c230', 1.2);
    for (const u of [0.5, 1.49]) groundLine(c, ax, ay, base, r, [[u + 0.035, 0.06], [u + 0.035, 0.4]], '#7a7468', 0.7);   // rotaie della gru
  }
  const ctr = col => hflat(col, shadeC(col, -0.25), shadeC(col, 0.15));
  const container = (u0, v0, u1, v1, z, col) => ({ box: [u0, v0, u1, v1], z, h: 5, col: ctr(col), after() {
    if (!DETAIL) return;
    for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) {
      const B = [u0, v0, u1, v1], [a, b] = agFaceSpan(f, B), n = Math.max(2, Math.round((b - a) / 0.04));
      for (let i = 1; i < n; i++) aline(c, agFacePt(f, B, a + (b - a) * i / n, z + 0.3), agFacePt(f, B, a + (b - a) * i / n, z + 4.7), shadeC(col, -0.35), 0.35);
    }
  } });
  const bitt = { l: '#3a3a40', r: '#2b2b30', t: '#5a5a62' };
  drawParts2(c, ax, ay, base, r, [
    // magazzino portuale azzurro con il tetto a due falde e i portoni a doghe
    { box: [0.12, 0.6, 1.0, 1.36], h: 14, col: hflat('#7fa6c9', '#5f86a9', '#7fa6c9'), roof: { rh: 5, back: '#3a4f66', roof: '#4a6280', gable: '#5f86a9' }, doors: [
      { face: '+v', a: 0.2, b: 0.46, z1: 10, color: '#c9ced6' }, { face: '+v', a: 0.62, b: 0.9, z1: 10, color: '#c9ced6' },
      { face: '-v', a: 0.3, b: 0.8, z1: 10, color: '#c9ced6' }, ...agWins('+u', [0.75, 1.05], 6, 9, 0.16), ...agWins('-u', [0.75, 1.05], 6, 9, 0.16),
      { face: '+v', a: 0.48, b: 0.6, z0: 10.5, z1: 13, color: '#f2c230' }], after() {
      agRibs([0.12, 0.6, 1.0, 1.36], 0, 14, 0.05, '#4f6f8f'); agRollerLines('+v', [0.12, 0.6, 1.0, 1.36], 0.2, 0.46, 0, 10); agRollerLines('+v', [0.12, 0.6, 1.0, 1.36], 0.62, 0.9, 0, 10); agRollerLines('-v', [0.12, 0.6, 1.0, 1.36], 0.3, 0.8, 0, 10);
    } },
    // uffici del porto con la bandiera
    { group: [
      { box: [1.48, 1.5, 1.88, 1.8], h: 9, col: hflat('#ece8dc', '#c9c4b6', '#9aa3ad'), doors: [
        { face: '+v', a: 1.54, b: 1.64, z1: 7, color: '#4a4f5a' }, ...agWins('+v', [1.68], 3.5, 7, 0.14), ...agWins('-v', [1.54, 1.7], 3.5, 7, 0.12), ...agWins('+u', [1.56], 3.5, 7, 0.16), ...agWins('-u', [1.56], 3.5, 7, 0.16),
        { face: '+v', a: 1.48, b: 1.88, z0: 7.6, z1: 8.6, color: '#2f55a8' }], after(bx, top) { agFlatRoof([1.48, 1.5, 1.88, 1.8], top); } },
      { box: [1.82, 1.54, 1.84, 1.56], h: 12, z: 9, col: AGC.dark, after(bx, top) { if (!DETAIL) return; const p = agP(1.83, 1.55, 20); c.fillStyle = '#3f6fd9'; c.fillRect(p[0], p[1], 3, 2); c.fillStyle = '#ffffff'; c.fillRect(p[0], p[1] + 0.8, 3, 0.4); } },
    ] },
    // container impilati
    { group: [container(1.12, 0.62, 1.56, 0.82, 0, '#d94141'), container(1.12, 0.62, 1.56, 0.82, 5, '#3f6fd9'), container(1.12, 0.62, 1.56, 0.82, 10, '#f2c230')] },
    { group: [container(1.12, 0.88, 1.56, 1.08, 0, '#2f8f4a'), container(1.12, 0.88, 1.56, 1.08, 5, '#e07b39')] },
    { group: [container(1.62, 0.62, 1.84, 1.06, 0, '#8e5bd1'), container(1.62, 0.62, 1.84, 1.06, 5, '#d94141')] },
    oilTank([1.14, 1.16, 1.38, 1.4], 8), oilTank([1.14, 1.46, 1.38, 1.7], 8),
    agForklift(0.9, 1.6),
    { box: [0.08, 1.52, 0.24, 1.94], h: 11, draw(b) {   // camion fermo ai container
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2, d = rotVec(0, 1, r);
      drawVehicle(c, { kind: 'van', stripe: '#2f55a8', pos: { mx, my, h: base }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    } },
    // gru a portale sulla banchina: gambe, telaio, cabina, braccio sull'acqua, funi e container appeso
    { group: [
      ...[[0.5, 0.06], [1.42, 0.06], [0.5, 0.3], [1.42, 0.3]].map(([u, v]) => ({ box: [u, v, u + 0.07, v + 0.07], h: 24, col: CRANE })),
      ...[[0.5, 0.06], [1.42, 0.06]].map(([u, v]) => ({ box: [u - 0.01, v - 0.01, u + 0.08, v + 0.32], h: 1.5, col: hflat('#5b6068', '#4a4f57', '#6b7077') })),   // carrelli
      { box: [0.5, 0.06, 1.49, 0.37], z: 24, h: 3, col: CRANE },
      { box: [1.3, 0.1, 1.44, 0.3], z: 18, h: 5, col: hflat('#f4f4f2', '#d6d6d2', '#e6e6e2'), after() {
        if (!DETAIL) return; const B = [1.3, 0.1, 1.44, 0.3];
        for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B), m = (b - a) * 0.15; sbFill(c, [agFacePt(f, B, a + m, 19.5), agFacePt(f, B, b - m, 19.5), agFacePt(f, B, b - m, 22.2), agFacePt(f, B, a + m, 22.2)], '#9fd3e8'); }
      } },   // cabina
      { box: [0.93, -0.75, 1.06, 0.37], z: 27, h: 2, col: CRANE, after() {
        if (!DETAIL) return;
        for (const v of [-0.7, -0.2, 0.3]) aline(c, agP(1.0, v, 29), agP(1.0, 0.2, 34), '#5b6068', 0.35);   // tiranti
        const top = agP(1.0, -0.62, 27), bot = agP(1.0, -0.62, 14);
        aline(c, top, bot, '#2b2b30', 0.4); aline(c, agP(0.96, -0.62, 27), agP(0.96, -0.62, 14), '#2b2b30', 0.4);
        const B = [0.86, -0.7, 1.14, -0.54]; oilPrism(B[0], B[1], B[2], B[3], 9, 13.5, '#e07b39');   // container appeso
      } },
      { box: [0.98, 0.18, 1.02, 0.22], z: 30, h: 5, col: CRANE },   // pennone dei tiranti
    ] },
    // bitte e parabordi sul bordo della banchina
    { box: [0.17, 0.05, 0.23, 0.11], h: 2, col: bitt }, { box: [1.72, 0.05, 1.78, 0.11], h: 2, col: bitt }, { box: [1.0, 0.05, 1.06, 0.11], h: 2, col: bitt },
    { box: [0.3, 0.02, 0.4, 0.04], h: 2.4, z: -2, col: hflat('#2b2b30', '#1e1e22', '#3a3a40') }, { box: [1.55, 0.02, 1.65, 0.04], h: 2.4, z: -2, col: hflat('#2b2b30', '#1e1e22', '#3a3a40') },
    agLamp(1.92, 0.5), agLamp(0.08, 0.5),
  ]);
}
