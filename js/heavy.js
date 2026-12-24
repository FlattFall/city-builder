// ---------- Industria pesante: miniera, acciaieria, fabbrica di auto, concessionario (0.35.0, 15/12, dalla lista
// "aggiungi tutto": nuove catene) ----------
// Miniera (2x2) sopra un giacimento di minerale (oreAt: più facile in montagna, sulla roccia e la neve): minerale di
// ferro e carbone in proporzione al giacimento. Acciaieria (3x3): 2 minerale + 1 carbone -> acciaio. Fabbrica di auto
// (3x3): 3 acciaio + 1 tessuto (i sedili) -> automobile, 1 acciaio -> bicicletta. Concessionario (2x2): vende auto e bici.

// ---- giacimenti di minerale: 0 = niente, 1 = ricchissimo (sempre uguale per la mappa) ----
function oreAt(x, y) {
  if (!inMap(x, y)) return 0;
  const t = game.map[y][x];
  if (t.type === T.WATER) return 0;
  const v = fbm(x / 9, y / 9, (game.seed || 0) * 13 + 77);
  const thr = t.type === T.ROCK || t.type === T.SNOW ? 0.56 : 0.7;   // in montagna ce n'è di più
  return Math.max(0, Math.min(1, (v - thr) / 0.12));
}
function oreUnder(kind, ax, ay) {
  const fp = footprint(kind, ax, ay);
  return fp.reduce((a, p) => a + oreAt(p.x, p.y), 0) / fp.length;
}
// macchie rossicce sui tile con il minerale (con la miniera in mano)
function drawOreSpot(c, x, y) {
  const o = spotAt(oreAt, x, y);
  if (!o) return;
  const P = surface(x, y);
  c.fillStyle = 'rgba(150,62,30,' + (0.18 + 0.42 * o).toFixed(2) + ')';
  c.beginPath(); c.moveTo(...P(0.08, 0.08)); c.lineTo(...P(0.92, 0.08)); c.lineTo(...P(0.92, 0.92)); c.lineTo(...P(0.08, 0.92)); c.closePath(); c.fill();
  if (DETAIL && o > 0.4) for (const [u, v] of [[0.3, 0.35], [0.62, 0.55], [0.45, 0.72]]) { const p = P(u, v); c.fillStyle = 'rgba(90,40,20,0.7)'; c.fillRect(p[0] - 0.8, p[1] - 0.5, 1.6, 1); }
}

// ============ Miniera 2x2 ============
// castelletto d'acciaio con le due ruote che girano, sala argani di mattoni, binari con i carrelli, cumuli di
// minerale e di carbone, ruspa, lampioni
function drawMine(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#9b8a78');
  groundRect(c, ax, ay, base, [0.03, 1.42, 1.97, 1.97], r, '#86807a');
  if (DETAIL) {   // binari dei carrelli dal pozzo ai cumuli
    for (const w of [-0.035, 0.035]) groundLine(c, ax, ay, base, r, [[0.48 + w, 0.7], [0.48 + w, 1.36]], '#5a5048', 0.6);
    for (let v = 0.74; v < 1.36; v += 0.07) groundLine(c, ax, ay, base, r, [[0.43, v], [0.53, v]], '#6b5a44', 0.5);
  }
  const BRICK = { l: '#b0553a', r: '#8a3f2a', t: '#c06a4a' }, STEELD = hflat('#5b6068', '#4a4f57', '#6b7077');
  const cart = (u, v, load) => ({ box: [u - 0.045, v - 0.06, u + 0.045, v + 0.06], h: 3, draw() {
    oilPrism(u - 0.04, v - 0.055, u + 0.04, v + 0.055, 0.6, 2.8, '#6b6f75');
    if (load) { const p = agP(u, v, 3.2); R_C.fillStyle = load; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.6, 0.9, 0, 0, Math.PI * 2); R_C.fill(); }
    if (DETAIL) for (const dv of [-0.035, 0.035]) { const p = agP(u + (sbSeen('+u') ? 0.042 : -0.042), v + dv, 0.6); R_C.fillStyle = '#2b2b30'; R_C.beginPath(); R_C.arc(p[0], p[1], 0.7, 0, Math.PI * 2); R_C.fill(); }
  } });
  drawParts2(c, ax, ay, base, r, [
    // castelletto: quattro gambe che si stringono, crociere, piattaforma e le due ruote che girano
    { box: [0.28, 0.2, 0.68, 0.6], h: 31.6, draw() {
      const cc = R_C, L = [[0.3, 0.22], [0.66, 0.22], [0.66, 0.58], [0.3, 0.58]], T = [[0.4, 0.32], [0.56, 0.32], [0.56, 0.48], [0.4, 0.48]], H = 30;
      // gambe dietro prima (secondo la rotazione), poi davanti
      const depth = i => { const p = rotUV(L[i][0], L[i][1], SB_R); return p[0] + p[1]; };
      const order = [0, 1, 2, 3].sort((a, b) => depth(a) - depth(b));
      for (const i of order) {
        oilBeam([L[i][0], L[i][1], 0], [T[i][0], T[i][1], H], 2, '#3f6a8a');
        if (DETAIL) { const j = (i + 1) % 4; const at = (k, f) => [L[k][0] + (T[k][0] - L[k][0]) * f, L[k][1] + (T[k][1] - L[k][1]) * f];
        for (const f of [0, 0.2, 0.4, 0.6, 0.8]) { const g = f + 0.2, a = at(i, f), b = at(j, f), a2 = at(i, g), b2 = at(j, g);
          aline(cc, agP(a[0], a[1], H * g), agP(b[0], b[1], H * g), '#4f7a9a', 1, 0.9);
          aline(cc, agP(a[0], a[1], H * f), agP(b2[0], b2[1], H * g), '#5f8aaa', 1, 0.6); aline(cc, agP(b[0], b[1], H * f), agP(a2[0], a2[1], H * g), '#5f8aaa', 1, 0.6); } }
      }
      oilPrism(0.36, 0.28, 0.6, 0.52, H, H + 1.6, '#4f7a9a');
      for (const v of [0.31, 0.49]) oilBeam([0.48, v, H + 1.6], [0.48, v, H + 6], 1.4, '#3f6a8a');
    } },
    { box: [0.36, 0.28, 0.6, 0.52], z: 31.6, h: 11, draw() {   // le due ruote che girano (pezzo a parte: il castelletto resta fermo)
      const cc = R_C, H = 30;
      if (DETAIL) animSeen = true;
      for (const v of [0.34, 0.46]) {   // ruote nel piano u-z, che girano
        const cu = 0.48, z = H + 6.5, R = 0.12, rz = 5.5, a0 = animT * 2.2 + v * 7;
        cc.strokeStyle = '#3a4250'; cc.lineWidth = 1.1; cc.beginPath();
        for (let k = 0; k <= 20; k++) { const t = k / 20 * Math.PI * 2, p = agP(cu + Math.cos(t) * R, v, z + Math.sin(t) * rz); k ? cc.lineTo(...p) : cc.moveTo(...p); }
        cc.stroke();
        if (DETAIL) for (let k = 0; k < 3; k++) { const t = a0 + k * Math.PI / 3; aline(cc, agP(cu - Math.cos(t) * R, v, z - Math.sin(t) * rz), agP(cu + Math.cos(t) * R, v, z + Math.sin(t) * rz), '#59606b', 0.4); }
      }
      for (const v of [0.34, 0.46]) aline(cc, agP(0.6, v, H + 6.5), agP(0.95, v, 14), '#2b2b30', 0.8, 0.5);   // funi verso la sala argani
    } },
    // sala argani di mattoni col tetto scuro
    { box: [0.86, 0.2, 1.62, 0.66], h: 13, col: BRICK, roof: { rh: 5, back: '#3a3f47', roof: '#4a4f57', gable: '#8a3f2a' }, doors: [
      { face: '+v', a: 0.96, b: 1.16, z1: 9, color: '#5b6068' }, ...agWins('+v', [1.26, 1.44], 4.5, 8.5, 0.12, '#bcd6e6'),
      ...agWins('-v', [1.0, 1.3], 4.5, 8.5, 0.14, '#bcd6e6'), ...agWins('+u', [0.3, 0.46], 4.5, 8.5, 0.1, '#bcd6e6'), ...agWins('-u', [0.3, 0.46], 4.5, 8.5, 0.1, '#bcd6e6')],
      after() { agRollerLines('+v', [0.86, 0.2, 1.62, 0.66], 0.96, 1.16, 0, 9); } },
    // ciminiera della sala argani
    { box: [1.66, 0.24, 1.78, 0.36], h: 26, cyl: true, col: Object.assign(hflat('#a85238', '#84402a', '#b86040'), { band: [0.9], bandColor: '#3a3a40' }), after(bx, top) { const p = sbP(1.72, 0.3, top); agSmoke(p[0], p[1], ax * 0.11, false); } },
    // carrelli sui binari
    cart(0.48, 0.86, '#8a4a2a'), cart(0.48, 1.12, '#2b2b30'),
    // cumuli di minerale e carbone
    { box: [0.7, 1.0, 1.9, 1.38], h: 10, draw() {
      enHeap(0.98, 1.18, 0.22, 0.18, 8, '#8a4a2a', [[1, 0], [0.7, 0.45], [0.35, 0.85], [0.1, 1]], 0, 14, 0.08);
      enHeap(1.6, 1.18, 0.2, 0.16, 7, '#2e2d33', [[1, 0], [0.7, 0.45], [0.35, 0.85], [0.1, 1]], 0, 14, 0.08);
    } },
    // ruspa davanti ai cumuli, lampioni
    { box: [1.18, 1.5, 1.52, 1.78], h: 9, draw() { wsDozerDraw(1.35, 1.64, false, 0, 0.8); } },
    agLamp(0.06, 1.94), agLamp(1.94, 0.06),
  ]);
}

// ============ Acciaieria 3x3 ============
// altoforno color ruggine col cono e il tubo che scende, tre cowper con la cupola, ciminiera bianca e rossa che fuma,
// capannone della colata con la luce arancione del metallo fuso, travi d'acciaio e bobine sul piazzale, camion
function drawSteelMill(c, ax, ay, base, r) {
  withRotSize(3, () => {
    agSet(c, ax, ay, base, r);
    groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 2.97], r, '#8d8a84');
    groundRect(c, ax, ay, base, [0.03, 2.2, 2.97, 2.97], r, '#7b7f86');
    if (DETAIL) for (const u of [1.25, 1.75]) groundLine(c, ax, ay, base, r, [[u, 2.2], [u, 2.97]], '#f2c230', 0.7);
    const RUST = hflat('#8a5a3a', '#6b4428', '#9a6a46'), GREY = hflat('#b3b8be', '#8f959c', '#c8cdd2');
    const HB = [0.2, 1.0, 2.8, 2.0];
    const stove = u => ({ box: [u, 0.22, u + 0.3, 0.52], h: 36, cyl: true, col: GREY, after(bx, top) { agTankLines([u, 0.22, u + 0.3, 0.52], SB_B, top, '#7a8088'); agDome([u, 0.22, u + 0.3, 0.52], top, '#9aa1a8', 3); } });
    const beams = (u, v, z) => ({ box: [u, v, u + 0.5, v + 0.12], z, h: 2, col: hflat('#5f6f80', '#4a5866', '#7a8a9a') });
    const coil = (u, v) => ({ box: [u - 0.08, v - 0.08, u + 0.08, v + 0.08], h: 5, cyl: true, col: Object.assign(hflat('#aeb6be', '#8a929a', '#c8ced4'), { hollow: '#4a4f57' }) });
    drawParts2(c, ax, ay, base, r, [
      // altoforno
      { box: [0.25, 0.25, 0.75, 0.75], h: 46, cyl: true, col: RUST, after(bx, top) {
        agTankLines([0.25, 0.25, 0.75, 0.75], SB_B, top, '#4a3020');
        agCone([0.3, 0.3, 0.7, 0.7], top, '#6b4428', 8);
        if (DETAIL) oilBeam([0.5, 0.5, 52], [0.95, 0.38, 40], 1.4, '#5a3a26');   // tubo del gas verso i cowper
      } },
      { box: [0.46, 0.46, 0.54, 0.54], z: 54, h: 1, draw() { const p = agP(0.5, 0.5, 54); agSmoke(p[0], p[1], ax * 0.09, false); } },   // fumo a parte: l'altoforno resta fermo (edifici a strati)
      stove(0.9), stove(1.3), stove(1.7),
      // ciminiera
      { box: [2.35, 0.22, 2.6, 0.47], h: 64, cyl: true, col: Object.assign(hflat('#e6e3dc', '#c2beb5', '#f0ede6'), { band: [0.55, 0.62, 0.78, 0.85, 0.94], bandColor: '#c9453a' }) },
      { box: [2.43, 0.3, 2.52, 0.39], z: 64, h: 1, draw() { const p = agP(2.475, 0.345, 64); agSmoke(p[0], p[1] - 1, ax * 0.05 + 0.3, false); agSmoke(p[0] + 2, p[1] - 3, ax * 0.05 + 0.7, false); } },
      // capannone della colata
      { box: HB, h: 20, col: hflat('#7d6a5a', '#5f4f42', '#8a7666'), roof: { rh: 7, back: '#3a3f47', roof: '#4a4f57', gable: '#5f4f42' }, doors: [
        { face: '+v', a: 0.45, b: 1.05, z1: 14, color: '#3a2418' }, { face: '+v', a: 1.95, b: 2.55, z1: 14, color: '#4a4f57' },
        ...agWins('+v', [1.25, 1.55], 9, 15, 0.16, '#d9c08a'),
        { face: '-v', a: 1.0, b: 2.0, z1: 12, color: '#4a4f57' },
        ...agWins('+u', [1.2, 1.5, 1.8], 9, 15, 0.14, '#d9c08a'), ...agWins('-u', [1.2, 1.5, 1.8], 9, 15, 0.14, '#d9c08a')],
        after() {
          agRollerLines('+v', HB, 1.95, 2.55, 0, 14); agRollerLines('-v', HB, 1.0, 2.0, 0, 12);
          agRibs(HB, 0, 20, 0.08, '#4f4238');
        } },
      // luce del metallo fuso nel portone aperto (pezzo a parte: il capannone resta fermo)
      { box: [0.47, 2.0, 1.03, 2.01], h: 12, draw() {
        if (!DETAIL || !sbSeen('+v')) return;
        animSeen = true;
        const fl = 0.75 + 0.25 * Math.sin(animT * 6 + ax), fv = HB[3];
        const g = R_C.createLinearGradient(...agP(0.75, fv, 0), ...agP(0.75, fv, 12));
        g.addColorStop(0, 'rgba(255,170,60,' + (0.95 * fl).toFixed(2) + ')'); g.addColorStop(1, 'rgba(255,90,20,0.05)');
        sbFill(R_C, [agP(0.47, fv, 0.2), agP(1.03, fv, 0.2), agP(1.03, fv, 12), agP(0.47, fv, 12)], g);
        for (let k = 0; k < 5; k++) { const t = (animT * 1.3 + k / 5) % 1, p = agP(0.6 + k * 0.09, fv + 0.02, 2 + t * 6); R_C.fillStyle = 'rgba(255,220,120,' + (1 - t).toFixed(2) + ')'; R_C.fillRect(p[0], p[1], 0.8, 0.8); }
      } },
      // piazzale: travi, bobine, camion, lampioni
      { group: [beams(0.3, 2.35, 0), beams(0.3, 2.35, 2), beams(0.3, 2.35, 4)] },
      { group: [beams(0.3, 2.55, 0), beams(0.3, 2.55, 2)] },
      coil(2.15, 2.45), coil(2.4, 2.45), coil(2.65, 2.45), coil(2.4, 2.72),
      agVehicle('van', 1.0, 2.62, false, '#f4f6f8'),
      agLamp(0.06, 2.18), agLamp(2.94, 2.18),
    ]);
  });
}

// ============ Fabbrica di automobili 3x3 ============
// grande capannone bianco con il tetto a denti di sega e la fascia blu, insegna con l'auto, uffici di vetro,
// piazzale con le auto nuove in fila (di tutti i colori)
function drawCarFactory(c, ax, ay, base, r) {
  withRotSize(3, () => {
    agSet(c, ax, ay, base, r);
    groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 2.97], r, '#9a9a92');
    groundRect(c, ax, ay, base, [1.55, 2.0, 2.97, 2.97], r, '#7b7f86');
    if (DETAIL) for (let u = 1.62; u < 2.96; u += 0.27) groundLine(c, ax, ay, base, r, [[u, 2.08], [u, 2.9]], '#e8e6df', 0.5);
    const HB = [0.15, 0.35, 2.85, 1.75], OF = [0.2, 1.9, 1.05, 2.4], BLUE = '#2f55a8';
    const newCar = (u, v, col, model) => ({ box: [u - 0.08, v - 0.14, u + 0.08, v + 0.14], h: 8, draw(b) {
      const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(0, 1, SB_R);
      drawVehicle(R_C, { kind: 'car', color: col, model, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    } });
    const cols = ['#d94141', '#3f6fd9', '#f2f2f2', '#2b2b30', '#e8b22a', '#3fa34d', '#9aa1a8', '#e07b39', '#8e5bd1', '#2f9fa8'];
    const lot = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) lot.push(newCar(1.75 + i * 0.27, 2.28 + j * 0.42, cols[(i * 3 + j * 7) % cols.length], (i + j) % 4));
    drawParts2(c, ax, ay, base, r, [
      { box: HB, h: 22, col: hflat('#eef1f3', '#c6ccd2', '#eef1f3'), doors: [
        agSign('+v', HB, 1.5, 2.6, 15, 19, BLUE, ['cars', 'bikes']),
        { face: '+v', a: 1.65, b: 2.05, z1: 12, color: '#b9c2c9' }, { face: '+v', a: 2.2, b: 2.6, z1: 12, color: '#b9c2c9' },
        { face: '-v', a: 0.4, b: 0.9, z1: 12, color: '#b9c2c9' }, { face: '-v', a: 1.1, b: 1.6, z1: 12, color: '#b9c2c9' },
        ...agWins('+u', [0.5, 0.8, 1.1, 1.4], 7, 11, 0.16), ...agWins('-u', [0.5, 0.8, 1.1, 1.4], 7, 11, 0.16), ...agWins('-v', [1.9, 2.2, 2.5], 7, 11, 0.16),
        ...['+v', '-v'].map(face => ({ face, a: 0.15, b: 2.85, z0: 12.5, z1: 14.5, color: BLUE })),
        ...['+u', '-u'].map(face => ({ face, a: 0.35, b: 1.75, z0: 12.5, z1: 14.5, color: BLUE }))],
        after(bx, top) {
          woodSawtooth(HB, top, 5, '#9fd3e8', '#9aa1a9', '#c6ccd2');
          agSignPaint(HB, this.doors);
          agRollerLines('+v', HB, 1.65, 2.05, 0, 12); agRollerLines('+v', HB, 2.2, 2.6, 0, 12);
          agRollerLines('-v', HB, 0.4, 0.9, 0, 12); agRollerLines('-v', HB, 1.1, 1.6, 0, 12);
        } },
      // uffici di vetro con la pensilina
      { box: OF, h: 13, col: hflat('#7fb6d0', '#5d93ad', '#dfe6ea'), doors: [
        { face: '+v', a: 0.5, b: 0.75, z1: 8, color: '#2e4650' },
        ...['+v', '-v'].map(face => ({ face, a: 0.2, b: 1.05, z0: 4.2, z1: 4.8, color: '#e8eef2' })),
        ...['+u', '-u'].map(face => ({ face, a: 1.9, b: 2.4, z0: 4.2, z1: 4.8, color: '#e8eef2' })), ...['+v', '-v'].map(face => ({ face, a: 0.2, b: 1.05, z0: 8.6, z1: 9.2, color: '#e8eef2' }))],
        after(bx, top) { agFlatRoof(OF, top, '#c8ced4'); } },
      ...lot,
      agLamp(0.06, 2.6), agLamp(2.94, 1.95),
    ]);
  });
}

// ============ Concessionario 2x2 ============
// salone di vetro con le auto dentro, tetto bianco con l'insegna e l'auto disegnata, piazzale con le auto in
// vendita in fila e le bandierine colorate tirate tra i pali
function drawCarDealer(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#c9c6bd');
  groundRect(c, ax, ay, base, [0.12, 0.3, 1.88, 1.2], r, '#e8e4dc');   // pavimento lucido del salone
  groundRect(c, ax, ay, base, [0.03, 1.3, 1.97, 1.97], r, '#7d8187');
  const SB = [0.12, 0.3, 1.88, 1.2], H = 13;
  const car = (u, v, col, model, alongU) => ({ box: alongU ? [u - 0.14, v - 0.08, u + 0.14, v + 0.08] : [u - 0.08, v - 0.14, u + 0.08, v + 0.14], h: 8, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongU ? 1 : 0, alongU ? 0 : 1, SB_R);
    drawVehicle(R_C, { kind: 'car', color: col, model, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } });
  const pillar = (u, v) => ({ box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: H, col: hflat('#f2f2ee', '#d6d6d0', '#ffffff') });
  drawParts2(c, ax, ay, base, r, [
    // auto in mostra dentro il salone
    car(0.6, 0.75, '#d94141', 0, true), car(1.35, 0.75, '#2b2b30', 2, true),
    // pilastri e tetto con i vetri
    pillar(0.14, 0.32), pillar(1.86, 0.32), pillar(0.14, 1.18), pillar(1.86, 1.18), pillar(1.0, 1.18),
    { box: [SB[0] - 0.03, SB[1] - 0.03, SB[2] + 0.03, SB[3] + 0.03], z: H, h: 2.2, col: hflat('#f2f2ee', '#d6d6d0', '#e8e6df'), after(bx, top) {
      const RB = [SB[0] - 0.03, SB[1] - 0.03, SB[2] + 0.03, SB[3] + 0.03];
      agFlatRoof(RB, top, '#c9ced4', '#ffffff');
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) {   // fascia blu tutto intorno
        const [a, b] = agFaceSpan(f, RB);
        sbFill(R_C, [agFacePt(f, RB, a, H + 0.4), agFacePt(f, RB, b, H + 0.4), agFacePt(f, RB, b, H + 1.6), agFacePt(f, RB, a, H + 1.6)], '#2f55a8');
      }
      if (!DETAIL) return;
      for (const f of ['+v', '+u']) if (sbSeen(f)) {   // l'auto sulla fascia, in mezzo alla facciata
        const on = f[1] === 'v' ? 'v' : 'u', c0 = f === '+v' ? [1.0, RB[3]] : [RB[2], 0.75];
        sbOnFace(R_C, on, c0[0], c0[1], SB_B + (H + 1) / STEP, 1, cc => { cc.fillStyle = '#ffffff'; cc.fillRect(-7, -2.4, 14, 4.8); cc.scale(0.18, 0.18); cc.translate(-12, -12); drawGoodIcon(cc, 'cars'); });
      }
      // vetrate sulle facce che si vedono (trasparenti: le auto si vedono dentro)
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) {
        const [a, b] = agFaceSpan(f, SB);
        sbFill(R_C, [agFacePt(f, SB, a, 0.3), agFacePt(f, SB, b, 0.3), agFacePt(f, SB, b, H), agFacePt(f, SB, a, H)], 'rgba(170,215,235,0.32)');
        for (let k = 1; k < 6; k++) { const t = a + (b - a) * k / 6; aline(R_C, agFacePt(f, SB, t, 0.3), agFacePt(f, SB, t, H), 'rgba(235,245,250,0.7)', 0.5); }
        sbFill(R_C, [agFacePt(f, SB, a + (b - a) * 0.1, H), agFacePt(f, SB, a + (b - a) * 0.22, H), agFacePt(f, SB, a + (b - a) * 0.04, 0.3), agFacePt(f, SB, a, 0.3)], 'rgba(255,255,255,0.22)');
      }
    } },
    // auto in vendita sul piazzale
    car(0.3, 1.62, '#3f6fd9', 1), car(0.62, 1.62, '#f2f2f2', 0), car(0.94, 1.62, '#e8b22a', 3), car(1.26, 1.62, '#3fa34d', 2), car(1.58, 1.62, '#9aa1a8', 0),
    // pali con le bandierine colorate
    { box: [0.06, 1.3, 1.94, 1.34], h: 12, draw() {
      const cc = R_C, poles = [[0.08, 1.32], [1.0, 1.32], [1.92, 1.32]];
      for (const [u, v] of poles) aline(cc, agP(u, v, 0), agP(u, v, 12), '#c8cdd2', 0.8);
      if (!DETAIL) return;
      const fl = ['#d94141', '#f2c230', '#3f6fd9', '#3fa34d'];
      for (let i = 0; i < 2; i++) {
        const [u0, v0] = poles[i], [u1] = poles[i + 1];
        for (let k = 0; k < 8; k++) { const t = (k + 0.5) / 8, u = u0 + (u1 - u0) * t, z = 11.5 - Math.sin(t * Math.PI) * 2.5, p = agP(u, v0, z);
          cc.fillStyle = fl[(k + i) % 4]; cc.beginPath(); cc.moveTo(p[0] - 1, p[1]); cc.lineTo(p[0] + 1, p[1]); cc.lineTo(p[0], p[1] + 2); cc.closePath(); cc.fill(); }
      }
    } },
    agLamp(0.06, 1.97), agLamp(1.94, 1.97),
  ]);
}
