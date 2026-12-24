// Disegni degli edifici dell'energia della 0.63.0 (powergrid.js): centrale geotermica, centrale a gas, batterie
// d'emergenza. Seguono docs/come-disegnare-edifici.md: agSet, terreno, un solo drawParts2; le cose alte dietro, il
// corpo in mezzo, le cose basse davanti; ogni faccia ha qualcosa; le animazioni (vapore, fumo) in pezzi piccoli.

// linea spezzata con spessore tra punti (u, v, z)
function pgPath(pts, col, w) { for (let i = 1; i < pts.length; i++) enLn(agP(...pts[i - 1]), agP(...pts[i]), col, w); }
// tubo su sostegni lungo una spezzata (u, v) alla quota z: prima i sostegni, poi il tubo scuro sotto e chiaro sopra
function pgPipe(pts, z, col, w = 1.5, valve) {
  for (const [u, v] of pts) enLn(agP(u, v, 0), agP(u, v, z), '#6b7077', 0.6);
  const P = pts.map(([u, v]) => [u, v, z + w / 2]);
  pgPath(P, shadeC(col, -0.3), w + 0.7); pgPath(P, col, w);
  if (DETAIL) pgPath(pts.map(([u, v]) => [u, v, z + w]), shadeC(col, 0.35), w * 0.3);
  if (valve && DETAIL) { const p = agP(valve[0], valve[1], z + w + 1.6); R_C.fillStyle = '#c93a30'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.5, 0.8, 0, 0, Math.PI * 2); R_C.fill(); enLn(agP(valve[0], valve[1], z + w), p, '#4a4f57', 0.5); }
}
// fascia colorata in cima a tutte le facce che si vedono di un corpo
function pgBand(B, z0, z1, col) { for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); trRect(f, B, a, b, z0, z1, col); } }
// righe orizzontali (lamelle, doghe) sulle facce che si vedono
function pgLouvres(B, z0, z1, step, col, alpha = 0.3, a0, a1) {
  if (!DETAIL) return;
  for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); for (let z = z0; z <= z1 + 1e-6; z += step) aline(R_C, agFacePt(f, B, a0 ?? a, z), agFacePt(f, B, a1 ?? b, z), col, alpha); }
}
// ventola vista dall'alto: bocca scura con le pale
function pgFan(u, v, z, rad, spin) {
  const p = agP(u, v, z), rr = rad * TW * 0.7071, ry = rr * TH / TW, c = R_C;
  c.fillStyle = '#2b2f36'; c.beginPath(); c.ellipse(p[0], p[1], rr, ry, 0, 0, Math.PI * 2); c.fill();
  if (!DETAIL) return;
  c.strokeStyle = '#8f969e'; c.lineWidth = 0.5;
  for (let k = 0; k < 3; k++) { const a = spin + k * Math.PI * 2 / 3; c.beginPath(); c.moveTo(p[0] - Math.cos(a) * rr * 0.85, p[1] - Math.sin(a) * ry * 0.85); c.lineTo(p[0] + Math.cos(a) * rr * 0.85, p[1] + Math.sin(a) * ry * 0.85); c.stroke(); }
  c.fillStyle = '#b9bec4'; c.beginPath(); c.ellipse(p[0], p[1], rr * 0.2, ry * 0.2, 0, 0, Math.PI * 2); c.fill();
}
// recinzione a rete per lotti rettangolari W x H: i lati dietro prima dei pezzi, quelli davanti dopo
function pgFence(segs, W, H, h = 4) {
  const c = R_C, r = SB_R, R = segs.map(([a, b]) => [rotUV(...a, r), rotUV(...b, r)]);
  const cs = [[0, 0], [W, 0], [W, H], [0, H]].map(p => rotUV(...p, r)), mu = Math.max(...cs.map(p => p[0])), mv = Math.max(...cs.map(p => p[1]));
  const isFront = ([a, b]) => (Math.abs(a[0] - b[0]) < 1e-6 && a[0] > mu - 0.2) || (Math.abs(a[1] - b[1]) < 1e-6 && a[1] > mv - 0.2);
  const P = (u, v, z) => iso(SB_X, SB_Y, u, v, SB_B + z / STEP);
  const one = ([a, b]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len * 3));
    if (DETAIL) {
      c.globalAlpha = 0.08; sbFill(c, [P(a[0], a[1], 0.5), P(b[0], b[1], 0.5), P(b[0], b[1], h), P(a[0], a[1], h)], '#c8cdd2'); c.globalAlpha = 1;
      for (let i = 0; i < n * 2; i++) { const f = i / (n * 2), g = (i + 1) / (n * 2), u = a[0] + (b[0] - a[0]) * f, v = a[1] + (b[1] - a[1]) * f, u2 = a[0] + (b[0] - a[0]) * g, v2 = a[1] + (b[1] - a[1]) * g;
        enLn(P(u, v, 0.5), P(u2, v2, h), '#9aa1a9', 0.2, 0.3); enLn(P(u2, v2, 0.5), P(u, v, h), '#9aa1a9', 0.2, 0.3); }
    }
    enLn(P(a[0], a[1], h), P(b[0], b[1], h), '#7a8088', 0.5);
    for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n; enLn(P(u, v, 0), P(u, v, h + 0.4), '#6b7077', 0.6); }
  };
  return { back: () => R.filter(s => !isFront(s)).forEach(one), front: () => R.filter(isFront).forEach(one) };
}
// insegna su palo con un simbolo disegnato sulle due facce lungo u: paint(P) con P(fa, fz) = punto sulla tabella
function pgTotem(u, v, h, col, paint) {
  return { box: [u - 0.13, v - 0.012, u + 0.13, v + 0.012], h, draw() {
    enLn(agP(u, v, 0), agP(u, v, h - 5.2), '#5b6068', 1);
    const f = sbSeen('+v') ? v + 0.012 : v - 0.012, P = (fa, fz) => agP(u - 0.13 + fa * 0.26, f, h - 5.2 + fz * 5.2);
    sbFill(R_C, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], col);
    if (DETAIL) { R_C.strokeStyle = shadeC(col, -0.3); R_C.lineWidth = 0.4; R_C.stroke(); paint(P); }
  } };
}

// ============ Centrale geotermica 2x2 ============
// dietro a sinistra i pozzi (teste con le valvole rosse) e il separatore del vapore (cilindro argento con la cupola);
// dietro a destra la torre di raffreddamento bassa con tre ventole che fanno il vapore; in mezzo la sala turbine bianca
// con la fascia arancione e il simbolo del vapore; a destra la pozza d'acqua calda turchese che fuma; davanti il
// trasformatore, il parcheggio, l'insegna
const GEO_ORG = '#e8762a';
function drawGeoPlant(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const SIL = '#c9ced3';
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#b3aea2');
  groundRect(c, ax, ay, base, [0.36, 1.28, 0.64, 1.97], r, '#c9c5ba');     // vialetto dell'entrata
  groundRect(c, ax, ay, base, [0.74, 1.5, 1.26, 1.95], r, '#7d8187');      // parcheggio
  groundRect(c, ax, ay, base, [1.3, 0.68, 1.94, 1.06], r, '#bdb8ab');      // ghiaia del trasformatore
  groundRect(c, ax, ay, base, [0.1, 0.1, 0.34, 0.56], r, '#9a958a');       // platea dei pozzi
  if (DETAIL) for (const u of [0.76, 1.0, 1.24]) groundLine(c, ax, ay, base, r, [[u, 1.54], [u, 1.93]], '#e8e8e8', 0.5);
  // pozza d'acqua calda: crosta chiara di silice, acqua turchese, più chiara al centro (non gela: niente colori di stagione)
  const PC = [1.6, 1.6], pool = (ru, rv, col) => sbFill(c, ellipsePts(PC[0], PC[1], ru, rv, 20, 0.07).map(([u, v]) => agP(u, v, 0)), col);
  pool(0.33, 0.25, '#e6e2d4'); pool(0.29, 0.21, '#4fb3bf'); pool(0.2, 0.14, '#7fd3d6');
  if (DETAIL) { pool(0.09, 0.06, '#b4e8e4'); for (const [u, v] of [[1.3, 1.76], [1.88, 1.46], [1.5, 1.86]]) { const p = agP(u, v, 0); c.fillStyle = '#8e897d'; c.beginPath(); c.ellipse(p[0], p[1], 1.5, 0.9, 0, 0, Math.PI * 2); c.fill(); } }
  const PH = [0.14, 0.62, 1.14, 1.28], CT = [0.9, 0.08, 1.9, 0.46], HZ = 15, CZ = 10.5;
  const stack = (u, k) => ({ box: [u - 0.12, 0.15, u + 0.12, 0.39], z: CZ, h: 4, cyl: true, col: { l: '#d6d9dc', r: '#a9afb5', t: '#3a3f47', hollow: '#22262c' }, after() { enSteam(agP(u, 0.27, CZ + 4.5), 3.4, k); } });
  const well = v => ({ box: [0.17, v - 0.05, 0.27, v + 0.05], h: 7, draw() {
    const p0 = agP(0.22, v, 0), cc = R_C;
    cc.fillStyle = '#6f6a60'; cc.beginPath(); cc.ellipse(p0[0], p0[1], 2.6, 1.4, 0, 0, Math.PI * 2); cc.fill();
    enLn(p0, agP(0.22, v, 6), '#8a9098', 1.6); enLn(agP(0.22, v, 0.5), agP(0.22, v, 5.6), '#c4c9ce', 0.6);
    for (const z of [2.4, 4.6]) { const p = agP(0.22, v, z); cc.fillStyle = '#c93a30'; cc.beginPath(); cc.ellipse(p[0], p[1], 1.9, 1, 0, 0, Math.PI * 2); cc.fill(); if (DETAIL) { cc.fillStyle = '#7a1f19'; cc.fillRect(p[0] - 0.3, p[1] - 0.3, 0.6, 0.6); } }
    const t = agP(0.22, v, 6.4); cc.fillStyle = '#4a4f57'; cc.fillRect(t[0] - 1.1, t[1] - 0.5, 2.2, 1);
  } });
  drawParts2(c, ax, ay, base, r, [
    well(0.2), well(0.44),
    { box: [0.27, 0.18, 0.4, 0.48], h: 6, draw() { pgPipe([[0.27, 0.2], [0.35, 0.2], [0.35, 0.3], [0.4, 0.3]], 3.2, SIL, 1.3); pgPipe([[0.27, 0.44], [0.35, 0.44], [0.35, 0.34]], 3.2, SIL, 1.3); } },
    // separatore del vapore: cilindro argento con la cupola, le fasce e la scaletta
    { group: [
      { box: [0.4, 0.13, 0.68, 0.41], h: 1, col: AGC.concrete },
      { box: [0.42, 0.15, 0.66, 0.39], z: 1, h: 17, cyl: true, col: { l: '#e4e7ea', r: '#aab0b6', t: '#d0d4d8' }, after(bx, top) { agTankLines([0.42, 0.15, 0.66, 0.39], SB_B + 1 / STEP, top, '#8d949b'); agDome([0.42, 0.15, 0.66, 0.39], top, '#dfe3e6', 3.2); } },
    ] },
    // tubo del vapore dal separatore alla sala turbine, e quello dell'acqua dalla sala alla torre
    { box: [0.5, 0.41, 0.58, 0.62], h: 9, draw() { pgPipe([[0.54, 0.43], [0.54, 0.52], [0.54, 0.62]], 6, SIL, 1.8, [0.54, 0.52]); } },
    { box: [0.96, 0.46, 1.04, 0.62], h: 6, draw() { pgPipe([[1.0, 0.47], [1.0, 0.62]], 3.5, '#5f8fc9', 1.4); } },
    // torre di raffreddamento a ventole: cassone a doghe aperto in basso, tre bocche con il vapore
    { group: [
      { box: CT, h: CZ, col: hflat('#d9d3c4', '#b9b3a4', '#c3bdae'), after(bx, top) {
        if (!DETAIL) return;
        for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, CT); trRect(f, CT, a + 0.03, b - 0.03, 0.6, 3.4, '#3d4046'); for (let t = a + 0.08; t < b - 0.05; t += 0.07) enLn(agFacePt(f, CT, t, 0.8), agFacePt(f, CT, t, 3.2), '#8fc3df', 0.3, 0.7); }
        pgLouvres(CT, 4.4, CZ - 0.6, 1.2, '#000000', 0.16);
        agFlatRoof(CT, top, '#aaa497', '#e6e1d3');
      } },
      stack(1.07, 0), stack(1.4, 0.37), stack(1.73, 0.71),
    ] },
    // sala turbine: bianca con la fascia arancione, vetrate, simbolo del vapore sulla facciata
    { group: [
      { box: PH, h: HZ, col: hflat('#efebe2', '#cfcabf', '#dedacf'), doors: [
        { face: '+v', a: 0.42, b: 0.58, z0: 0, z1: 8, color: '#55606c', paint(c2, P, q) { sbFill(c2, q, '#3b434d'); const g = [P(0.1, 0), P(0.9, 0), P(0.9, 0.92), P(0.1, 0.92)]; sbFill(c2, g, '#9fc4e0'); winGlow(c2, g, false); aline(c2, P(0.5, 0), P(0.5, 0.92), '#3b434d', 0.8); } },
        ...agWins('+v', [0.2, 0.66, 0.86], 3, 8.6, 0.15), ...agWins('-v', [0.2, 0.42, 0.72, 0.92], 3, 8.6, 0.15),
        ...agWins('-u', [0.72, 0.92, 1.1], 3, 8.6, 0.12),
        { face: '+u', a: 0.74, b: 1.16, z0: 0, z1: 9.5, color: '#8a9098', paint(c2, P, q) { sbFill(c2, q, '#9aa0a8'); if (DETAIL) for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#70767d', 1, 0.5); } },
      ], after(bx, top) {
        pgBand(PH, 10.6, 13, GEO_ORG);
        if (DETAIL && sbSeen('+v')) {   // simbolo: tre fili di vapore bianchi che salgono
          for (const du of [-0.05, 0, 0.05]) pgPath([[0.5 + du, PH[3], 10.9], [0.5 + du + 0.012, PH[3], 11.5], [0.5 + du - 0.012, PH[3], 12.1], [0.5 + du, PH[3], 12.7]], '#ffffff', 0.55);
        }
        agFlatRoof(PH, top, '#9aa1a9', '#f4f1ea');
        agSkylight(0.26, 0.74, 0.56, 1.14, top);
      } },
      { box: [0.7, 0.76, 0.98, 1.06], z: HZ, h: 3.2, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2'), after() { pgFan(0.84, 0.91, HZ + 3.3, 0.09, 0.6); } },
    ] },
    // scarico dell'acqua calda nella pozza, con il filo di vapore
    { box: [1.14, 1.18, 1.38, 1.44], h: 4, draw() { pgPipe([[1.16, 1.22], [1.34, 1.22], [1.34, 1.42]], 1.6, SIL, 1.3); } },
    { box: [1.58, 1.58, 1.62, 1.62], h: 2, draw() {
      if (!DETAIL) return; animSeen = true;
      for (let i = 0; i < 4; i++) { const t = (animT * 0.16 + i / 4) % 1, p = agP(1.5 + (i % 2) * 0.2, 1.56 + (i >> 1) * 0.08, 0); R_C.fillStyle = 'rgba(250,252,252,' + (0.5 * (1 - t)).toFixed(2) + ')'; R_C.beginPath(); R_C.arc(p[0] + Math.sin(t * 4 + i) * 1.2, p[1] - 1 - t * 9, 1 + t * 1.8, 0, Math.PI * 2); R_C.fill(); }
    } },
    // trasformatore e quadro elettrico con il cartello
    enTransformer([1.36, 0.74, 1.62, 1.0], 7),
    { box: [1.72, 0.74, 1.9, 1.0], h: 6, col: hflat('#b9c0c6', '#959da4', '#cdd3d8'), after() { if (DETAIL) for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, [1.72, 0.74, 1.9, 1.0]); enDanger(agFacePt(f, [1.72, 0.74, 1.9, 1.0], (a + b) / 2, 3.2), 0.7); } } },
    agVehicle('car', 0.88, 1.73, true), agVehicle('car', 1.12, 1.73, true),
    pgTotem(0.17, 1.84, 9, GEO_ORG, P => { for (const fa of [0.3, 0.5, 0.7]) { enLn(P(fa, 0.2), P(fa + 0.06, 0.45), '#ffffff', 0.5); enLn(P(fa + 0.06, 0.45), P(fa - 0.04, 0.65), '#ffffff', 0.5); enLn(P(fa - 0.04, 0.65), P(fa + 0.02, 0.85), '#ffffff', 0.5); } }),
    svBush(0.1, 1.42, 0.06), svBush(0.07, 0.8, 0.05),
    agLamp(1.95, 1.14, 12),
  ]);
}

// ============ Centrale a gas 3x2 ============
// dietro a sinistra il serbatoio a sfera del gas sulle gambe; dietro le due caldaie a recupero con i camini d'acciaio
// alti (fumo leggero) e a destra il condensatore ad aria sulle gambe; in mezzo la sala turbine con la fascia blu, la
// fiamma del gas e la presa d'aria con le lamelle sul tetto; a sinistra la palazzina di controllo; tubi GIALLI del gas;
// a destra trasformatori e portale dell'alta tensione; davanti la cabina del gas recintata, l'insegna, il parcheggio
const GAS_BLUE = '#2f6fd0', GAS_YEL = '#e8c23a';
function pgFlame(P, k) {   // fiamma del gas: goccia azzurra con il cuore chiaro; P(dx, dz) = punto sul piano
  const q = (pts, col) => sbFill(R_C, pts.map(([a, b]) => P(a * k, b * k)), col);
  q([[0, 1.5], [0.55, 0.5], [0.7, -0.4], [0.4, -1.2], [0, -1.5], [-0.4, -1.2], [-0.7, -0.4], [-0.4, 0.3]], '#ffffff');
  q([[0, 1.15], [0.4, 0.4], [0.5, -0.4], [0.28, -1.0], [0, -1.2], [-0.28, -1.0], [-0.5, -0.4], [-0.28, 0.25]], '#3f8be8');
  q([[0, 0.3], [0.22, -0.3], [0.14, -0.9], [0, -1.0], [-0.14, -0.9], [-0.22, -0.3]], '#bfe0ff');
}
function drawGasPlant(c, ax, ay, base, r) { withRotRect(3, 2, () => drawGasPlant1(c, ax, ay, base, r)); }
function drawGasPlant1(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#aba9a2');
  groundRect(c, ax, ay, base, [1.34, 1.3, 1.66, 1.97], r, '#8a8d92');      // strada d'entrata
  groundRect(c, ax, ay, base, [1.86, 1.48, 2.9, 1.95], r, '#7d8187');      // parcheggio
  groundRect(c, ax, ay, base, [0.1, 1.42, 0.94, 1.92], r, '#c2bdb0');      // ghiaia della cabina del gas
  groundRect(c, ax, ay, base, [2.26, 0.66, 2.94, 1.34], r, '#bdb8ab');     // ghiaia dei trasformatori
  if (DETAIL) { for (const u of [1.9, 2.22, 2.54, 2.86]) groundLine(c, ax, ay, base, r, [[u, 1.52], [u, 1.93]], '#e8e8e8', 0.5); groundLine(c, ax, ay, base, r, [[1.5, 1.34], [1.5, 1.95]], '#e8e8e8', 0.4); }
  const TH0 = [0.9, 0.68, 2.2, 1.3], HZ = 16, CB = [0.12, 0.1, 0.72, 0.58], SC = [0.4, 0.98], SR = 0.29;
  const hrsg = (u0, k) => { const B = [u0, 0.1, u0 + 0.52, 0.58], cu = u0 + 0.26; return { group: [
    { box: B, h: 20, col: hflat('#b7c3cf', '#8e9aa7', '#a5b1bd'), after(bx, top) {
      agRibs(B, 1, 19, 0.065, '#5d6976', 0.3);
      if (DETAIL) { pgBand(B, 17.4, 18.6, '#5d6976'); for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); enLn(agFacePt(f, B, a + 0.04, 9), agFacePt(f, B, b - 0.04, 9), '#f0d466', 0.5); } }
      agFlatRoof(B, top, '#8d98a4', '#d5dbe1');
    } },
    { box: [cu - 0.1, 0.16, cu + 0.1, 0.36], z: 20, h: 36, cyl: true, col: { l: '#dfe3e7', r: '#a4abb3', t: '#3a3f47', hollow: '#1d2025', band: [0.9, 0.95], bandColor: '#c93a30' }, after() {
      if (DETAIL) { const p = agP(cu, 0.26, 44), rr = 0.1 * TW * 0.7071 * 1.22; R_C.strokeStyle = '#59606a'; R_C.lineWidth = 0.9; R_C.beginPath(); R_C.ellipse(p[0], p[1], rr, rr * TH / TW, 0, 0, Math.PI); R_C.stroke(); }
      agSmoke(...agP(cu, 0.26, 57), 0.25 + k * 0.4, true);
    } },
  ] }; };
  drawParts2(c, ax, ay, base, r, [
    // serbatoio a sfera del gas: gambe, sfera bianca sfumata, passerella all'equatore, fiamma azzurra
    { box: [SC[0] - SR, SC[1] - SR, SC[0] + SR, SC[1] + SR], h: 17, draw() {
      const cc = R_C, R = SR * TW * 0.7071, ctr = agP(SC[0], SC[1], 2 + R), legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [SC[0] + a * SR * 0.62, SC[1] + b * SR * 0.62]);
      const sh = agP(SC[0], SC[1], 0); cc.fillStyle = 'rgba(0,0,0,0.16)'; cc.beginPath(); cc.ellipse(sh[0], sh[1], R * 0.95, R * 0.48, 0, 0, Math.PI * 2); cc.fill();
      for (const [u, v] of legs) enLn(agP(u, v, 0), [agP(u, v, 0)[0] * 0.75 + ctr[0] * 0.25, ctr[1] + 1], '#7a8088', 1.1);
      const g = cc.createRadialGradient(ctr[0] - R * 0.35, ctr[1] - R * 0.4, R * 0.1, ctr[0], ctr[1], R * 1.05);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#e6e9ec'); g.addColorStop(1, '#a3aab2');
      cc.fillStyle = g; cc.beginPath(); cc.arc(ctr[0], ctr[1], R, 0, Math.PI * 2); cc.fill();
      cc.strokeStyle = 'rgba(40,46,54,0.45)'; cc.lineWidth = 0.5; cc.stroke();
      if (!DETAIL) return;
      cc.strokeStyle = '#6b7279'; cc.lineWidth = 0.7; cc.beginPath(); cc.ellipse(ctr[0], ctr[1] + 0.4, R, R * 0.34, 0, 0, Math.PI); cc.stroke();   // passerella
      cc.strokeStyle = GAS_YEL; cc.lineWidth = 0.35; cc.beginPath(); cc.ellipse(ctr[0], ctr[1] - 0.8, R * 0.99, R * 0.33, 0, 0.1, Math.PI - 0.1); cc.stroke();
      cc.strokeStyle = 'rgba(40,46,54,0.18)'; cc.lineWidth = 0.35; for (const k of [0.45, -0.45]) { cc.beginPath(); cc.ellipse(ctr[0], ctr[1], R * Math.abs(k), R, 0, k > 0 ? -Math.PI / 2 : Math.PI / 2, k > 0 ? Math.PI / 2 : Math.PI * 1.5); cc.stroke(); }
      pgFlame((dx, dz) => [ctr[0] + dx - R * 0.05, ctr[1] - dz - R * 0.42], 1.7);
      cc.fillStyle = '#5b6068'; cc.fillRect(ctr[0] - 0.7, ctr[1] - R - 1.6, 1.4, 1.8);   // valvola in cima
    } },
    // tubi gialli del gas: dalla cabina alla sfera e dalla sfera alla sala turbine, con la valvola rossa
    { box: [0.7, 0.94, 0.9, 1.02], h: 6, draw() { pgPipe([[0.7, 0.98], [0.8, 0.98], [0.9, 0.98]], 3, GAS_YEL, 1.5, [0.8, 0.98]); } },
    { box: [0.36, 1.28, 0.44, 1.5], h: 5, draw() { pgPipe([[0.4, 1.3], [0.4, 1.5]], 2.4, GAS_YEL, 1.4); } },
    hrsg(0.92, 0), hrsg(1.62, 1),
    // condotti dei fumi tra la sala e le caldaie
    { box: [1.06, 0.58, 1.3, 0.68], h: 12, col: hflat('#aab5c0', '#84909c', '#bcc6d0') }, { box: [1.76, 0.58, 2.0, 0.68], h: 12, col: hflat('#aab5c0', '#84909c', '#bcc6d0') },
    // condensatore ad aria: piano sulle gambe con due ventole
    { group: [
      ...[[2.34, 0.14], [2.88, 0.14], [2.34, 0.54], [2.88, 0.54]].map(([u, v]) => ({ box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: 8, col: AGC.dark })),
      { box: [2.3, 0.1, 2.92, 0.58], z: 8, h: 4, col: hflat('#c8cdd2', '#a3a9af', '#b5bbc1'), after(bx, top) {
        pgLouvres([2.3, 0.1, 2.92, 0.58], 8.8, 11.4, 0.9, '#000000', 0.2);
        const sp = animT * 5; if (DETAIL) animSeen = true;
        pgFan(2.46, 0.34, 12.2, 0.13, sp); pgFan(2.76, 0.34, 12.2, 0.13, sp + 1);
      } },
    ] },
    // sala turbine: fascia blu, fiamma del gas, portone, vetrate; sul tetto la presa d'aria con le lamelle
    { group: [
      { box: TH0, h: HZ, col: hflat('#eceef0', '#c6cacf', '#d9dcdf'), doors: [
        { face: '+v', a: 1.42, b: 1.58, z0: 0, z1: 8, color: '#55606c', paint(c2, P, q) { sbFill(c2, q, '#3b434d'); const g = [P(0.1, 0), P(0.9, 0), P(0.9, 0.92), P(0.1, 0.92)]; sbFill(c2, g, '#9fc4e0'); winGlow(c2, g, false); aline(c2, P(0.5, 0), P(0.5, 0.92), '#3b434d', 0.8); } },
        ...agWins('+v', [1.0, 1.2, 1.7, 1.9], 3, 9, 0.14), ...agWins('-v', [1.36, 1.5], 3, 9, 0.12),
        { face: '+u', a: 0.8, b: 1.2, z0: 0, z1: 10, color: '#8a9098', paint(c2, P, q) { sbFill(c2, q, '#9aa0a8'); if (DETAIL) for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#70767d', 1, 0.5); } },
        ...agWins('-u', [0.72, 1.14], 3, 9, 0.1),
      ], after(bx, top) {
        pgBand(TH0, 11.4, 14, GAS_BLUE);
        if (DETAIL) for (const f of ['+v', '-v']) if (sbSeen(f)) { const v = f === '+v' ? TH0[3] : TH0[1]; pgFlame((dx, dz) => agP(1.5 + dx * 0.09, v, 12.7 + dz * 0.8), 1); }
        agFlatRoof(TH0, top, '#9aa1a9', '#f2f3f4');
      } },
      { box: [1.02, 0.78, 1.5, 1.14], z: HZ, h: 7, col: hflat('#d3d8dd', '#aeb4ba', '#c2c7cc'), after(bx, top) { pgLouvres([1.02, 0.78, 1.5, 1.14], HZ + 1.2, HZ + 6, 0.8, '#3a4048', 0.5); agFlatRoof([1.02, 0.78, 1.5, 1.14], top, '#a8aeb4', '#e6e9ec'); } },
      { box: [1.72, 0.84, 1.98, 1.1], z: HZ, h: 3, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2'), after() { pgFan(1.85, 0.97, HZ + 3.1, 0.09, 0.4); } },
    ] },
    // palazzina di controllo
    { group: [
      { box: CB, h: 10, col: hflat('#e9e4d8', '#c9c4b8', '#d9d4c8'), doors: [
        { face: '+u', a: 0.26, b: 0.38, z0: 0, z1: 7, color: '#4f6f8f' },
        ...agWins('+v', [0.18, 0.36, 0.54], 3, 7.4, 0.12), ...agWins('-v', [0.18, 0.36, 0.54], 3, 7.4, 0.12), ...agWins('+u', [0.43], 3, 7.4, 0.1), ...agWins('-u', [0.18, 0.38], 3, 7.4, 0.12),
      ], after(bx, top) { pgBand(CB, 8.4, 9.4, GAS_BLUE); agFlatRoof(CB, top, '#9aa1a9', '#f1ede3'); } },
      { box: [0.22, 0.2, 0.42, 0.36], z: 10, h: 2.6, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },
      { box: [0.58, 0.42, 0.62, 0.46], z: 10, h: 8, draw() { enLn(agP(0.6, 0.44, 10), agP(0.6, 0.44, 17.5), '#5b6068', 0.6); if (DETAIL) { const q = agP(0.6, 0.44, 18); R_C.fillStyle = '#e04a3f'; R_C.fillRect(q[0] - 0.5, q[1] - 0.5, 1, 1); } } },
    ] },
    // trasformatori e portale dell'alta tensione
    enTransformer([2.3, 0.72, 2.6, 0.96], 8), enTransformer([2.3, 1.04, 2.6, 1.28], 8),
    { box: [2.68, 0.7, 2.92, 1.3], h: 18, draw() {
      for (const v of [0.74, 1.26]) for (const u of [2.72, 2.88]) enLn(agP(u, v, 0), agP(u, v, 18), '#7a8088', 0.9);
      for (const u of [2.72, 2.88]) enLn(agP(u, 0.74, 17), agP(u, 1.26, 17), '#7a8088', 0.9);
      if (DETAIL) for (const v of [0.86, 1.0, 1.14]) { const p = agP(2.8, v, 17); R_C.fillStyle = '#b5643a'; R_C.fillRect(p[0] - 0.5, p[1], 1, 2.6); enLn(agP(2.72, v, 17), agP(2.88, v, 17), '#7a8088', 0.5); }
    } },
    // cabina del gas: tubi gialli che escono da terra con le valvole, armadio grigio
    { box: [0.2, 1.52, 0.6, 1.8], h: 6, draw() {
      pgPipe([[0.24, 1.58], [0.56, 1.58]], 2.4, GAS_YEL, 1.4, [0.4, 1.58]); pgPipe([[0.24, 1.74], [0.56, 1.74]], 2.4, GAS_YEL, 1.4, [0.32, 1.74]);
      for (const [u, v] of [[0.24, 1.58], [0.56, 1.58], [0.24, 1.74], [0.56, 1.74]]) enLn(agP(u, v, 0), agP(u, v, 3.2), GAS_YEL, 1.4);
    } },
    { box: [0.68, 1.54, 0.84, 1.76], h: 6, col: hflat('#b9c0c6', '#959da4', '#cdd3d8'), after() { if (DETAIL) for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, [0.68, 1.54, 0.84, 1.76]); enDanger(agFacePt(f, [0.68, 1.54, 0.84, 1.76], (a + b) / 2, 3.2), 0.7); } } },
    pgTotem(1.14, 1.86, 10, GAS_BLUE, P => pgFlame((dx, dz) => { const m = P(0.5, 0.5), a = P(1, 0.5), b = P(0.5, 1); return [m[0] + (a[0] - m[0]) * dx * 0.36 + (b[0] - m[0]) * dz * 0.56, m[1] + (a[1] - m[1]) * dx * 0.36 + (b[1] - m[1]) * dz * 0.56]; }, 1)),
    agVehicle('car', 2.06, 1.72, true), agVehicle('car', 2.38, 1.72, true), agVehicle('car', 2.7, 1.72, true),
    svBush(0.1, 1.36, 0.06), svBush(1.76, 1.9, 0.05),
    agLamp(2.95, 1.95, 12), agLamp(0.05, 1.95, 12),
  ]);
}

// ============ Batterie d'emergenza 2x1 ============
// quattro armadi bianchi delle batterie con la fascia verde, le porte, le griglie e la colonna di tacche che dice
// quanto sono cariche (level 0..5, accese anche di notte); a destra il trasformatore; recinzione a rete aperta davanti,
// cartello di pericolo, insegna con la batteria, lampione
const BAT_GREEN = '#2fae62';
function drawBatteryBank(c, ax, ay, base, r, level) { withRotRect(2, 1, () => drawBatteryBank1(c, ax, ay, base, r, level | 0)); }
function drawBatteryBank1(c, ax, ay, base, r, level) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 0.97], r, '#a9aca8');
  groundRect(c, ax, ay, base, [0.1, 0.14, 1.9, 0.7], r, '#c3c6c2');   // platea di cemento
  if (DETAIL) { groundLine(c, ax, ay, base, r, [[0.14, 0.76], [1.86, 0.76]], 'rgba(242,194,31,0.9)', 0.6); groundLine(c, ax, ay, base, r, [[1.48, 0.42], [1.58, 0.42]], '#5b6068', 1); }
  const F = pgFence([[[0.05, 0.05], [1.95, 0.05]], [[0.05, 0.05], [0.05, 0.95]], [[1.95, 0.05], [1.95, 0.95]], [[0.05, 0.95], [0.4, 0.95]], [[1.56, 0.95], [1.95, 0.95]]], 2, 1, 4);
  F.back();
  const cab = (u, i) => { const B = [u - 0.14, 0.2, u + 0.14, 0.62], H = 9; return { box: B, h: H, col: hflat('#f3f4f2', '#d2d5d2', '#e4e6e3'), doors: [
    { face: '+v', a: B[0] + 0.02, b: B[2] - 0.02, z0: 0.8, z1: 7, color: '#e3e6e3', paint(c2, P, q) {
      sbFill(c2, q, '#e9ebe8');
      if (!DETAIL) return;
      aline(c2, P(0.56, 0), P(0.56, 1), '#9aa09c', 0.9, 0.5); aline(c2, P(0.08, 0), P(0.08, 1), '#b4b9b5', 0.6, 0.4);
      sbFill(c2, [P(0.7, 0.42), P(0.76, 0.42), P(0.76, 0.56), P(0.7, 0.56)], '#6b7279');   // maniglia
      for (let k = 0; k < 5; k++) {   // tacche della carica: dal basso, verdi quelle accese
        const g = [P(0.2, 0.1 + k * 0.17), P(0.42, 0.1 + k * 0.17), P(0.42, 0.22 + k * 0.17), P(0.2, 0.22 + k * 0.17)], on = k < level;
        sbFill(c2, g, on ? (level <= 1 ? '#f0b02a' : '#46d67c') : '#4a5058');
      }
      if (level > 0) winGlow(c2, [P(0.2, 0.1), P(0.42, 0.1), P(0.42, 0.05 + level * 0.17), P(0.2, 0.05 + level * 0.17)], true);   // di notte la colonna accesa brilla
    } },
    { face: '-v', a: B[0] + 0.03, b: B[2] - 0.03, z0: 1.2, z1: 6.6, color: '#c9cdc9', paint(c2, P, q) {   // retro: griglia dell'aria e le stesse tacche
      sbFill(c2, q, '#cfd3cf'); if (!DETAIL) return;
      for (let k = 1; k < 7; k++) aline(c2, P(0.34, k / 7), P(1, k / 7), '#7d837f', 0.7, 0.4);
      for (let k = 0; k < 5; k++) { const g = [P(0.06, 0.06 + k * 0.18), P(0.26, 0.06 + k * 0.18), P(0.26, 0.19 + k * 0.18), P(0.06, 0.19 + k * 0.18)], on = k < level; sbFill(c2, g, on ? (level <= 1 ? '#f0b02a' : '#46d67c') : '#4a5058'); }
      if (level > 0) winGlow(c2, [P(0.06, 0.06), P(0.26, 0.06), P(0.26, 0.01 + level * 0.18), P(0.06, 0.01 + level * 0.18)], true);
    } },
  ], after(bx, top) {
    pgBand(B, 7.6, 8.6, BAT_GREEN);
    if (DETAIL && (i === 0 || i === 3)) { const f = i === 0 ? '-u' : '+u'; if (sbSeen(f)) {   // batteria disegnata sul fianco degli armadi alle due estremità
      const m = (z0, z1, t0, t1, col) => trRect(f, B, t0, t1, z0, z1, col);
      m(2.2, 5.6, 0.3, 0.52, '#3a4048'); m(5.6, 6.2, 0.37, 0.45, '#3a4048'); m(2.7, 3.5, 0.33, 0.49, '#46d67c'); m(3.8, 4.6, 0.33, 0.49, '#46d67c');
    } }
    agFlatRoof(B, top, '#b4b9b5', '#f6f7f5');
    pgFan(u, 0.41, H + 0.3, 0.07, 0.5 + i);
  } }; };
  drawParts2(c, ax, ay, base, r, [
    cab(0.3, 0), cab(0.64, 1), cab(0.98, 2), cab(1.32, 3),
    enTransformer([1.58, 0.28, 1.84, 0.56], 6),
    pgTotem(0.2, 0.86, 9, BAT_GREEN, P => {
      sbFill(R_C, [P(0.22, 0.25), P(0.72, 0.25), P(0.72, 0.75), P(0.22, 0.75)], '#ffffff'); sbFill(R_C, [P(0.72, 0.4), P(0.8, 0.4), P(0.8, 0.6), P(0.72, 0.6)], '#ffffff');
      sbFill(R_C, [P(0.27, 0.32), P(0.52, 0.32), P(0.52, 0.68), P(0.27, 0.68)], BAT_GREEN);
    }),
    { box: [1.72, 0.82, 1.8, 0.86], h: 6, draw() { enLn(agP(1.76, 0.84, 0), agP(1.76, 0.84, 4.2), '#5b6068', 0.8); enDanger(agP(1.76, 0.84, 5.2), 0.9); } },
  ]);
  F.front();
}
