// Disegni degli edifici di salute e istruzione della 0.65.0 (healthedu.js): crematorio, istituto di ricerca sanitaria,
// università tecnica, università di medicina. Seguono docs/come-disegnare-edifici.md: agSet, terreno, un solo
// drawParts2; le cose alte dietro, il corpo in mezzo, le cose basse davanti; ogni faccia ha qualcosa; le animazioni
// (fumo, pale) in pezzi piccoli a parte.
const HE_STONE = hflat('#ece6d8', '#cfc8b8', '#ddd6c6'), HE_WHITE = hflat('#f6f5f1', '#d9d8d2', '#e9e8e3');
const HE_BRICK = { l: '#b9573c', r: '#94432e', t: '#7e3a2a' };
const HE_TEAL = '#1f9a8a', HE_TEAL_D = '#16766a';

// cipresso (come quelli del cimitero)
function heCypress(u, v, k = 1) {
  return { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 22 * k, draw() {
    const c = R_C, p = agP(u, v, 0);
    if (DETAIL) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0], p[1] + 0.5, 3, 1.3, 0, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#5a3d2b'; c.fillRect(p[0] - 0.5, p[1] - 3, 1, 3);
    c.fillStyle = '#2a5228'; c.beginPath(); c.moveTo(p[0], p[1] - 25 * k); c.quadraticCurveTo(p[0] + 4.2, p[1] - 12 * k, p[0] + 2.4, p[1] - 2.5);
    c.lineTo(p[0] - 2.4, p[1] - 2.5); c.quadraticCurveTo(p[0] - 4.2, p[1] - 12 * k, p[0], p[1] - 25 * k); c.fill();
    c.fillStyle = '#3f7a39'; c.beginPath(); c.moveTo(p[0], p[1] - 24 * k); c.quadraticCurveTo(p[0] - 3.8, p[1] - 12 * k, p[0] - 2.2, p[1] - 3); c.lineTo(p[0], p[1] - 3); c.fill();
    if (DETAIL) for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(120,170,90,0.5)'; c.fillRect(p[0] - 2 + (i % 3), p[1] - (20 - i * 3) * k, 1, 0.8); }
  } };
}
// doghe di un portone (paint di una voce di doors)
function heRoller(col = '#9aa0a8', line = '#70767d') {
  return (c, P, q) => { sbFill(c, q, col); if (DETAIL) for (let k = 1; k < 7; k++) aline(c, P(0, k / 7), P(1, k / 7), line, 1, 0.5); };
}
// griglia a lamelle (paint)
function heLouvre(col = '#6f757d') {
  return (c, P, q) => { sbFill(c, q, col); if (DETAIL) for (let k = 1; k < 5; k++) aline(c, P(0.06, k / 5), P(0.94, k / 5), '#2f3338', 0.8, 0.45); };
}

// ============ Crematorio 2x2 ============
// dietro a destra il locale dei forni di mattoni con il camino alto (fuma solo dopo un arrivo); in mezzo a sinistra la
// sala del commiato di pietra chiara con il tetto d'ardesia, le finestre alte ad arco e l'occhio tondo sul frontone; un
// corpo basso li unisce; davanti il portico dell'entrata, il muro delle urne con le nicchie e i fiori, il piazzale con
// il carro funebre, la panchina e i cipressi ai bordi
function drawCrematorium(c, ax, ay, base, r, burn) {
  agSet(c, ax, ay, base, r);
  const pave = '#d9d3c5';
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#5ead49');
  groundRect(c, ax, ay, base, [0.2, 1.25, 1.0, 1.52], r, pave);          // sotto il portico
  groundRect(c, ax, ay, base, [0.38, 1.52, 0.62, 1.98], r, pave);        // vialetto dell'entrata
  groundRect(c, ax, ay, base, [0.62, 1.56, 1.94, 1.94], r, '#8d9096');   // piazzale del carro funebre
  groundRect(c, ax, ay, base, [1.04, 1.22, 1.92, 1.5], r, '#cfc9ba');    // ghiaia del giardino del ricordo
  if (DETAIL) {
    for (let v = 1.6; v < 1.98; v += 0.1) groundLine(c, ax, ay, base, r, [[0.38, v], [0.62, v]], 'rgba(150,140,120,0.35)', 0.4);
    groundLine(c, ax, ay, base, r, [[0.62, 1.56], [1.94, 1.56], [1.94, 1.94], [0.62, 1.94]], 'rgba(255,255,255,0.5)', 0.5);
  }
  flowerStrip(c, ax, ay, base, r, 1.1, 1.4, 1.88, 1.48, 7);
  const HB = [0.2, 0.5, 1.0, 1.25], FB = [1.02, 0.14, 1.74, 0.6], LB = [1.0, 0.6, 1.74, 1.2], CW = [1.1, 1.26, 1.88, 1.34];
  const slate = { rh: 8, back: '#46505a', roof: '#5f6b77', gable: '#ece6d8', cross: true };
  const arch = (f, a, z0 = 3, z1 = 12) => ({ face: f, a, b: a + 0.11, z0, z1, color: '#8fb7cf', paint: lsArch('#8fb7cf', '#f6f2e6', 0.7) });
  const oculus = (f) => { if (!sbSeen(f)) return; const p = agFacePt(f, HB, 0.6, 17.4);
    c.fillStyle = '#f6f2e6'; c.beginPath(); c.arc(p[0], p[1], 2.1, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#8fb7cf'; c.beginPath(); c.arc(p[0], p[1], 1.4, 0, Math.PI * 2); c.fill();
    if (DETAIL) { c.strokeStyle = '#f6f2e6'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(p[0] - 1.4, p[1]); c.lineTo(p[0] + 1.4, p[1]); c.moveTo(p[0], p[1] - 1.4); c.lineTo(p[0], p[1] + 1.4); c.stroke(); } };
  drawParts2(c, ax, ay, base, r, [
    // locale dei forni con il camino
    { group: [
      { box: FB, h: 12, col: HE_BRICK, doors: [
        { face: '-v', a: 1.1, b: 1.34, z0: 3, z1: 8, color: '#6f757d', paint: heLouvre() }, { face: '-v', a: 1.46, b: 1.66, z0: 3, z1: 8, color: '#6f757d', paint: heLouvre() },
        { face: '+u', a: 0.2, b: 0.52, z0: 0, z1: 8.5, color: '#9aa0a8', paint: heRoller() },
        { face: '-u', a: 0.2, b: 0.44, z0: 3.5, z1: 8, color: '#6f757d', paint: heLouvre() },
        ...['-v', '+v'].map(f => ({ face: f, a: FB[0], b: FB[2], z0: 10.4, z1: 11.4, color: '#e6dfcc' })), ...['-u', '+u'].map(f => ({ face: f, a: FB[1], b: FB[3], z0: 10.4, z1: 11.4, color: '#e6dfcc' })),
      ], after(bx, top) { agFlatRoof(FB, top, '#8f8a80', '#e6dfcc'); } },
      { box: [1.3, 0.24, 1.48, 0.42], z: 12, h: 27, col: HE_BRICK, doors: ['+v', '-v', '+u', '-u'].flatMap(f => [12.5, 25.6].map(z => ({ face: f, a: f[1] === 'v' ? 1.3 : 0.24, b: f[1] === 'v' ? 1.48 : 0.42, z0: z, z1: z + 1.1, color: '#e6dfcc' }))) },
      { box: [1.28, 0.22, 1.5, 0.44], z: 39, h: 1.6, col: HE_STONE },
      { box: [1.33, 0.27, 1.45, 0.39], z: 40.6, h: 1.4, col: hflat('#5a5f67', '#3f444b', '#24272c') },
      { box: [1.37, 0.31, 1.41, 0.35], z: 42, h: 0.5, draw() { if (burn) { const p = agP(1.39, 0.33, 42.5); agSmoke(p[0], p[1], 0.2, true); } } },
    ] },
    // sala del commiato
    { box: HB, h: 14, col: HE_STONE, roof: slate, doors: [
      hDoor('+v', 0.5, 0.7, 9.6, '#6b4a33', { lamp: false }), { face: '+v', a: 0.47, b: 0.73, z0: 9.9, z1: 10.9, color: '#f6f2e6' },
      arch('+v', 0.28, 3.5, 10.5), arch('+v', 0.81, 3.5, 10.5),
      arch('-v', 0.34), arch('-v', 0.74),
      arch('-u', 0.6), arch('-u', 0.82), arch('-u', 1.04),
      ...agWins('+u', [0.68, 0.88, 1.06], 10.2, 13, 0.1, '#8fb7cf'),
      ...['+v', '-v'].map(f => ({ face: f, a: HB[0], b: HB[2], z0: 0, z1: 1.4, color: '#c9c1ad' })), ...['+u', '-u'].map(f => ({ face: f, a: HB[1], b: HB[3], z0: 0, z1: 1.4, color: '#c9c1ad' })),
    ], after() { oculus('+v'); oculus('-v'); } },
    // corpo basso tra la sala e i forni: sala d'attesa con le vetrate
    { box: LB, h: 9, col: HE_WHITE, doors: [
      { face: '+v', a: 1.08, b: 1.44, z0: 2, z1: 7, color: '#9fc4e0' }, { face: '+v', a: 1.52, b: 1.66, z1: 7.2, color: '#5d6670', door: true, lamp: false },
      ...agWins('+u', [0.68, 0.88, 1.04], 2.6, 7, 0.12),
    ], after(bx, top) { agFlatRoof(LB, top, '#a39e94', '#f2efe6'); agSkylight(1.16, 0.74, 1.56, 1.02, top); } },
    // portico dell'entrata: quattro pilastri e la lastra
    { group: [
      ...[0.28, 0.46, 0.74, 0.92].map(u => ({ box: [u - 0.022, 1.43, u + 0.022, 1.474], h: 9.4, col: HE_STONE })),
      { box: [0.22, 1.27, 0.98, 1.5], z: 9.4, h: 1.5, col: HE_WHITE },
    ] },
    // muro delle urne: nicchie scure con qualche fiore
    { group: [
      { box: CW, h: 6.4, col: HE_STONE, after() {
        if (!DETAIL) return;
        for (const f of ['+v', '-v']) if (sbSeen(f)) for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
          const t = 1.15 + i * 0.08, z = 1.2 + j * 2.5; trRect(f, CW, t, t + 0.05, z, z + 1.7, '#b5ad99');
          if ((i * 3 + j * 5) % 5 === 0) { const p = agFacePt(f, CW, t + 0.025, z + 0.3); c.fillStyle = (i + j) % 2 ? '#e87aa0' : '#ffffff'; c.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.8); }
        }
      } },
      { box: [CW[0] - 0.02, CW[1] - 0.015, CW[2] + 0.02, CW[3] + 0.015], z: 6.4, h: 0.9, col: HE_WHITE },
    ] },
    agVehicle('hearse', 1.5, 1.75, false, undefined, 0.2),
    bench(0.84, 1.66, true),
    // due cipressi soli, negli angoli di sinistra: in mezzo al lato coprivano le finestre ad arco e il portone dei forni
    heCypress(0.1, 0.2), heCypress(0.1, 1.88, 0.9),
    svBush(0.1, 0.7, 0.05), svBush(0.1, 1.1, 0.05), svBush(1.88, 0.2, 0.07), svBush(1.88, 0.9, 0.06),
    svLamp(0.68, 1.9, 12),
  ]);
}

// ============ Istituto di ricerca sanitaria 3x2 ============
// corpo dei laboratori bianco con due piani di vetro, la fascia verde acqua con la scritta LAB e la fila dei camini delle
// cappe sul tetto; davanti l'atrio di vetro con la pensilina; a sinistra il blocco delle camere pulite (senza finestre,
// con la molecola dipinta) e dietro il serbatoio dell'azoto liquido; sulla piazza la scultura a doppia elica, le
// panchine, le bici, il parcheggio

// scultura a doppia elica (DNA): due nastri che si avvolgono, con i pioli; il nastro dietro prima di quello davanti
function heHelix(u, v, h = 16) {
  return { box: [u - 0.09, v - 0.09, u + 0.09, v + 0.09], h, draw() {
    const c = R_C, p0 = agP(u, v, 0), R = 2.7, n = 28, z0 = 2.2, turns = 2.2;
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.beginPath(); c.ellipse(p0[0], p0[1] + 0.4, 4.6, 2.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#b9b3a4'; c.beginPath(); c.ellipse(p0[0], p0[1], 4, 2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#d9d4c7'; c.beginPath(); c.ellipse(p0[0], p0[1] - 1.2, 3.4, 1.7, 0, 0, Math.PI * 2); c.fill();
    const P = (i, ph) => { const t = i / n, a = t * turns * Math.PI * 2 + ph; return [p0[0] + Math.sin(a) * R, p0[1] - z0 - t * (h - z0), Math.cos(a)]; };
    const strand = (ph, col, front) => { for (let i = 0; i < n; i++) { const a = P(i, ph), b = P(i + 1, ph); if ((a[2] + b[2] > 0) !== front) continue; enLn(a, b, front ? col : shadeC(col, -0.3), front ? 1.5 : 1.1); } };
    strand(0, HE_TEAL, false); strand(Math.PI, '#e8603c', false);
    if (DETAIL) for (let i = 1; i < n; i += 2) { const a = P(i, 0), b = P(i, Math.PI); enLn(a, b, '#f4f1e8', 0.5, 0.9); }
    strand(0, HE_TEAL, true); strand(Math.PI, '#e8603c', true);
  } };
}
// beuta (fiasca da laboratorio) bianca dipinta su una faccia
function heFlask(f, B, t, z, k = 1) {
  if (!DETAIL || !sbSeen(f)) return;
  const c = R_C, P = (dt, dz) => agFacePt(f, B, t + dt * 0.03 * k, z + dz * k);
  sbFill(c, [P(-1.6, -1.6), P(1.6, -1.6), P(0.45, 0.5), P(0.45, 1.7), P(-0.45, 1.7), P(-0.45, 0.5)], '#ffffff');
  sbFill(c, [P(-1.3, -1.3), P(1.3, -1.3), P(0.75, -0.3), P(-0.75, -0.3)], '#8fe0d2');
}
function drawHealthLab(c, ax, ay, base, r) { withRotRect(3, 2, () => drawHealthLab32(c, ax, ay, base, r)); }
function drawHealthLab32(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const G = { l: '#8fc6cf', r: '#6297a6', hl: '#aad8dd', hr: '#78a9b6' };
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#cfcabd');
  groundRect(c, ax, ay, base, [0.06, 1.42, 2.94, 1.95], r, '#ddd8cc');
  groundRect(c, ax, ay, base, [2.12, 1.5, 2.92, 1.94], r, '#7d8187');
  groundRect(c, ax, ay, base, [0.07, 0.08, 0.6, 0.58], r, '#b3aea2');
  if (DETAIL) {
    for (let k = 1; k < 6; k++) groundLine(c, ax, ay, base, r, [[0.06, 1.42 + k * 0.09], [2.1, 1.42 + k * 0.09]], 'rgba(150,140,120,0.28)', 0.45);
    for (const u of [2.14, 2.4, 2.66, 2.9]) groundLine(c, ax, ay, base, r, [[u, 1.54], [u, 1.93]], 'rgba(255,255,255,0.85)', 0.6);
  }
  groundPoly(c, ax, ay, base, r, ellipsePts(0.55, 1.68, 0.3, 0.22, 20), '#5ead49', '#b9b09a');   // aiuola tonda della scultura
  const MB = [0.62, 0.28, 2.86, 1.14], AB = [1.2, 1.14, 1.8, 1.42], WB = [0.12, 0.62, 0.62, 1.14], HP = 8, HG = 16, TOP = HP + HG;
  const ribs = OF_ALL.flatMap(f => { const [a, b] = agFaceSpan(f, MB); return [1.4, 8.2].map(z => ({ face: f, a: a + 0.05, b: b - 0.05, z0: z, z1: z + 5.2, color: G.l, paint: ofGlass(G) })); });
  const gwin = (f, a, b) => ({ face: f, a, b, z0: 2, z1: 6.6, color: G.l, paint: ofGlass(G) });
  const stack = (u, steam) => ({ box: [u - 0.035, 0.36, u + 0.035, 0.43], z: TOP, h: 7, cyl: true, col: { l: '#d6d9dc', r: '#a9afb5', t: '#3a3f47', hollow: '#22262c' }, after() { if (steam) enSteam(agP(u, 0.395, TOP + 7.4), 2.2, 0.3); } });
  drawParts2(c, ax, ay, base, r, [
    // cortile tecnico: serbatoio dell'azoto liquido (bianco, con la brina in basso), gabbia delle bombole, tubo verso i laboratori
    { group: [
      { box: [0.12, 0.14, 0.4, 0.42], h: 1, col: AGC.concrete },
      { box: [0.15, 0.17, 0.37, 0.39], z: 1, h: 17, cyl: true, col: { l: '#f4f6f8', r: '#c9d0d7', t: '#e2e6ea', band: [0.12], bandColor: '#bfe3f2' }, after(bx, top) { agTankLines([0.15, 0.17, 0.37, 0.39], SB_B + 1 / STEP, top, '#9aa3ab'); agDome([0.15, 0.17, 0.37, 0.39], top, '#eef1f3', 3); } },
    ] },
    { box: [0.44, 0.14, 0.58, 0.3], h: 5.5, col: hflat('#6b7178', '#555a61', '#7d838a'), after(bx, top) {
      if (!DETAIL) return; const cols = ['#e0463c', '#f2c230', '#3f6fd9', '#2f8f4a'];
      for (let i = 0; i < 4; i++) { const p = agP(0.47 + (i % 2) * 0.08, 0.18 + (i >> 1) * 0.08, 5.5); c.fillStyle = cols[i]; c.beginPath(); c.ellipse(p[0], p[1], 1.1, 0.6, 0, 0, Math.PI * 2); c.fill(); }
    } },
    { box: [0.22, 0.42, 0.3, 0.62], h: 7, draw() { pgPipe([[0.26, 0.43], [0.26, 0.53], [0.26, 0.62]], 4.5, '#d6dbe0', 1.3, [0.26, 0.53]); } },
    // camere pulite: blocco bianco senza finestre, con le lamelle, la molecola sulla facciata e le ventole sul tetto
    { group: [
      { box: WB, h: 13, col: HE_WHITE, doors: [
        { face: '-u', a: 0.7, b: 0.9, z0: 3, z1: 8, color: '#6f757d', paint: heLouvre('#8a9098') }, { face: '-u', a: 0.96, b: 1.08, z1: 7, color: '#5d6670', door: true, lamp: false },
        { face: '-v', a: 0.2, b: 0.54, z0: 3, z1: 8, color: '#6f757d', paint: heLouvre('#8a9098') },
        { face: '+v', a: 0.18, b: 0.56, z0: 8.6, z1: 10.2, color: HE_TEAL },
      ], after(bx, top) {
        pgBand(WB, 11, 12.2, HE_TEAL);
        if (DETAIL && sbSeen('+v')) {   // molecola: tre atomi uniti
          const A = [[0.28, 5.6], [0.38, 3.4], [0.48, 5.9]].map(([t, z]) => agFacePt('+v', WB, t, z));
          enLn(A[0], A[1], '#7d8792', 0.7); enLn(A[1], A[2], '#7d8792', 0.7);
          [[A[0], HE_TEAL, 1.5], [A[1], '#e8603c', 1.9], [A[2], '#3f6fd9', 1.4]].forEach(([q, col, rr]) => { c.fillStyle = col; c.beginPath(); c.arc(q[0], q[1], rr, 0, Math.PI * 2); c.fill(); });
        }
        agFlatRoof(WB, top, '#a9b0b8', '#f4f6f8');
        pgFan(0.27, 0.8, 13.4, 0.075, 0.4); pgFan(0.47, 0.96, 13.4, 0.075, 1.3);
      } },
    ] },
    // corpo dei laboratori
    { group: [
      { box: MB, h: HP, col: HE_WHITE, doors: [
        gwin('+v', 0.72, 1.12), gwin('+v', 1.88, 2.76),
        gwin('-v', 0.72, 1.5), { face: '-v', a: 1.6, b: 1.78, z1: 7, color: '#5d6670', door: true, lamp: false }, gwin('-v', 1.9, 2.76),
        gwin('+u', 0.36, 1.06), gwin('-u', 0.34, 0.56),
      ], after() { if (DETAIL) for (const f of OF_ALL) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, MB); enLn(agFacePt(f, MB, a, 7.4), agFacePt(f, MB, b, 7.4), 'rgba(0,0,0,0.16)', 0.5); } } },
      { box: MB, z: HP, h: HG, col: { l: G.l, r: G.r, t: '#8f979e', plain: true }, doors: ribs, after(bx, top) {
        ofBands(MB, ofGaps([1.4, 8.2], 5.2, 13.6, HP), '#f4f6f8', '#d3d9de');
        ofBands(MB, [[HP + 13.6, TOP]], HE_TEAL, HE_TEAL_D);
        ofPiers(MB, HP, HP + 13.6, 0.05, '#f4f6f8', '#d3d9de');
        ofMullions(MB, HP + 1.4, HP + 13.6, 0.2);
        if (DETAIL) for (const f of ['+v', '-v']) { lsLetters(f, MB, 1.6, 1.88, TOP - 1.2, 1.8, 'LAB', '#ffffff'); heFlask(f, MB, f === '+v' ? 1.48 : 2.0, TOP - 1.25, 0.62); }
        for (const f of ['+u', '-u']) heFlask(f, MB, 0.71, TOP - 1.25, 0.62);
        agFlatRoof(MB, top, '#9aa1a9', '#eef1f3');
      } },
      stack(0.86), stack(1.06, true), stack(1.26), stack(1.46), stack(1.66),
      ofHvac([2.04, 0.4, 2.66, 0.7], TOP),
      { box: [2.24, 0.78, 2.62, 1.04], z: TOP, h: 5, col: HE_WHITE, doors: [{ face: '+u', a: 0.84, b: 0.98, z1: 4.2, color: '#5d6670' }, { face: '-u', a: 0.84, b: 0.98, z1: 4.2, color: '#5d6670' }], after(bx, top) { agFlatRoof([2.24, 0.78, 2.62, 1.04], top, '#a9b0b8', '#eef1f3'); } },
    ] },
    // atrio di vetro con la porta scorrevole
    { box: AB, h: 11, col: { l: G.l, r: G.r, t: '#8f979e', plain: true }, doors: [
      { face: '+v', a: 1.23, b: 1.77, z0: 0.5, z1: 9.4, color: '#2c3a42', paint: ofLobby(HE_TEAL) },
      { face: '+v', a: 1.4, b: 1.6, z0: 0, z1: 7.4, color: '#a9d6ec', slide: true, over: true },
      { face: '+u', a: 1.17, b: 1.39, z0: 0.5, z1: 9.4, color: G.l, paint: ofGlass(G) }, { face: '-u', a: 1.17, b: 1.39, z0: 0.5, z1: 9.4, color: G.l, paint: ofGlass(G) },
    ], after(bx, top) { ofBands(AB, [[9.6, 11]], '#f4f6f8', '#d3d9de'); agFlatRoof(AB, top, '#a9b0b8', '#f4f6f8'); } },
    ofCanopy(1.26, 1.42, 1.74, 1.6, 8.8, HE_TEAL),
    heHelix(0.55, 1.68),
    bench(0.98, 1.84, true),
    pbBikes(1.84, 2.06, 1.52),
    agVehicle('car', 2.27, 1.73, true), agVehicle('car', 2.53, 1.73, true), agVehicle('car', 2.78, 1.73, true),
    svBush(1.14, 1.5, 0.055), svBush(0.1, 1.5, 0.06), svBush(0.14, 1.88, 0.06),
    svLamp(0.95, 1.47, 13), svLamp(2.09, 1.46, 13),   // non davanti all'atrio né alla molecola
    parkBin(1.9, 1.86),
  ]);
}

// ============ Università tecnica 4x3 ============
// in mezzo l'aula magna di vetro con la fascia scura, l'ingranaggio e la scritta TECH, i pannelli solari e il palo del
// meteo sul tetto; davanti l'atrio con la pensilina arancione; a sinistra l'officina di lamiera con il tetto a denti di
// sega e il portone; a destra la palazzina dei laboratori con la parabola e, dietro, l'osservatorio con la cupola;
// sulla piazza il modello di pala eolica che gira, la bandiera della città, le bici, le panchine, il parcheggio

// ingranaggio dipinto su una faccia (R in pixel)
function heGear(f, B, t, z, R, col, hub) {
  if (!sbSeen(f)) return;
  const c = R_C, K = 1 / (TW * 0.559), pts = [], n = 8;
  for (let i = 0; i < n * 4; i++) { const a = (i - 0.5) / (n * 4) * Math.PI * 2, rr = i % 4 < 2 ? R : R * 0.74; pts.push(agFacePt(f, B, t + Math.cos(a) * rr * K, z + Math.sin(a) * rr)); }
  sbFill(c, pts, col);
  const h = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; h.push(agFacePt(f, B, t + Math.cos(a) * R * 0.36 * K, z + Math.sin(a) * R * 0.36)); }
  sbFill(c, h, hub);
}
// modello di pala eolica su un'aiuola tonda (le pale girano: pezzo piccolo a parte)
function heTurbine(u, v, h = 19) {
  return { box: [u - 0.05, v - 0.05, u + 0.05, v + 0.05], h: h + 7, draw() {
    const c = R_C, p = agP(u, v, 0), top = [p[0], p[1] - h];
    animSeen = true;
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.beginPath(); c.ellipse(p[0], p[1] + 0.3, 3, 1.4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#b9b3a4'; c.beginPath(); c.ellipse(p[0], p[1], 2.4, 1.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c9ced3'; c.beginPath(); c.moveTo(p[0] - 0.9, p[1]); c.lineTo(p[0] - 0.45, top[1]); c.lineTo(p[0] + 0.45, top[1]); c.lineTo(p[0] + 0.9, p[1]); c.closePath(); c.fill();
    c.fillStyle = '#f2f4f6'; c.beginPath(); c.moveTo(p[0] - 0.9, p[1]); c.lineTo(p[0] - 0.45, top[1]); c.lineTo(p[0], top[1]); c.lineTo(p[0], p[1]); c.closePath(); c.fill();
    c.fillStyle = '#e8862e'; c.fillRect(p[0] - 0.75, p[1] - 4.2, 1.5, 1);
    c.fillStyle = '#dfe3e7'; c.fillRect(top[0] - 1.4, top[1] - 0.9, 2.8, 1.5);
    for (let i = 0; i < 3; i++) {
      const a = animT * 2.2 + i * Math.PI * 2 / 3, L = 7.2, ex = top[0] + Math.cos(a) * L * 0.82, ey = top[1] - 0.2 + Math.sin(a) * L;
      const nx = -Math.sin(a) * 0.7, ny = Math.cos(a) * 0.7;
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(top[0] - nx, top[1] - 0.2 - ny); c.lineTo(top[0] + nx, top[1] - 0.2 + ny); c.lineTo(ex, ey); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(70,80,92,0.85)'; c.lineWidth = 0.4; c.stroke();   // bordo deciso: sulla piazza chiara le pale bianche non si vedevano
    }
    c.fillStyle = '#e8862e'; c.beginPath(); c.arc(top[0], top[1] - 0.2, 0.9, 0, Math.PI * 2); c.fill();
  } };
}
// parabola su un tetto
function heDish(u, v, z) {
  return { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], z, h: 6, draw() {
    const c = R_C, p = agP(u, v, z);
    c.strokeStyle = '#6b727a'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0], p[1] - 2.6); c.stroke();
    c.fillStyle = '#c3c9cf'; c.beginPath(); c.ellipse(p[0] + 0.5, p[1] - 4.2, 3.3, 2.5, -0.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#eef1f4'; c.beginPath(); c.ellipse(p[0] + 0.1, p[1] - 4.5, 2.8, 2.1, -0.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#6b727a'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(p[0] + 0.1, p[1] - 4.5); c.lineTo(p[0] - 2, p[1] - 6.6); c.stroke();
    c.fillStyle = '#e0453a'; c.fillRect(p[0] - 2.5, p[1] - 7.1, 1, 1);
  } };
}
function drawTechUni(c, ax, ay, base, r) { withRotRect(4, 3, () => drawTechUni43(c, ax, ay, base, r)); }
function drawTechUni43(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const G = { l: '#8fbfd6', r: '#5f90aa', hl: '#aad3e4', hr: '#76a6bd' }, ORG = '#e8862e', ORG_D = '#c26a1c', DARK = '#39424d', DARK_D = '#2b323b';
  const metal = hflat('#b7bfc8', '#929aa3', '#a3abb4');
  groundRect(c, ax, ay, base, [0.03, 0.03, 3.97, 2.97], r, '#5ead49');
  groundRect(c, ax, ay, base, [0.1, 1.86, 3.94, 2.95], r, '#d6d1c4');     // piazza
  groundRect(c, ax, ay, base, [1.0, 0.3, 3.92, 1.9], r, '#cfcabd');       // sotto gli edifici
  groundRect(c, ax, ay, base, [0.1, 0.5, 1.0, 1.9], r, '#b9b4a8');
  groundRect(c, ax, ay, base, [0.22, 1.86, 0.82, 2.2], r, '#9a9da2');     // piazzale dell'officina
  groundRect(c, ax, ay, base, [3.02, 2.2, 3.93, 2.94], r, '#7d8187');     // parcheggio
  groundRect(c, ax, ay, base, [1.55, 1.86, 2.45, 2.95], r, '#e6e1d5');    // viale dell'entrata
  if (DETAIL) {
    for (let k = 1; k < 9; k++) groundLine(c, ax, ay, base, r, [[0.1, 1.86 + k * 0.12], [3.0, 1.86 + k * 0.12]], 'rgba(150,140,120,0.22)', 0.45);
    for (const u of [3.04, 3.33, 3.62, 3.91]) groundLine(c, ax, ay, base, r, [[u, 2.26], [u, 2.92]], 'rgba(255,255,255,0.85)', 0.6);
    groundLine(c, ax, ay, base, r, [[1.55, 1.86], [1.55, 2.95]], ORG, 0.7, 0.6); groundLine(c, ax, ay, base, r, [[2.45, 1.86], [2.45, 2.95]], ORG, 0.7, 0.6);
  }
  groundPoly(c, ax, ay, base, r, ellipsePts(0.42, 2.6, 0.28, 0.24, 20), '#5ead49', '#b9b09a');   // aiuola della pala eolica
  const MB = [1.0, 0.35, 3.0, 1.5], AB = [1.6, 1.5, 2.4, 1.86], WH = [0.14, 0.55, 1.0, 1.86], RB = [3.0, 1.0, 3.86, 1.86], OT = [3.28, 0.42, 3.74, 0.88];
  const HP = 8, HG = 18, TOP = HP + HG;
  const glass = OF_ALL.flatMap(f => { const [a, b] = agFaceSpan(f, MB); return [1.2, 8.4].map(z => ({ face: f, a: a + 0.05, b: b - 0.05, z0: z, z1: z + 5.6, color: G.l, paint: ofGlass(G) })); });
  const gwin = (f, a, b, z0 = 2, z1 = 6.6) => ({ face: f, a, b, z0, z1, color: G.l, paint: ofGlass(G) });
  drawParts2(c, ax, ay, base, r, [
    partTree(c, ax, ay, base, 0.3, 0.26, 5), partTree(c, ax, ay, base, 0.78, 0.24, 9),
    // osservatorio: basamento, torre tonda, cupola bianca con la fenditura
    { group: [
      { box: [3.22, 0.36, 3.8, 0.94], h: 2, col: AGC.concrete },
      { box: OT, z: 2, h: 19, cyl: true, col: { l: '#e9e4d8', r: '#c6c0b2', t: '#d6d0c2', band: [0.3, 0.62, 0.94], bandColor: ORG }, after(bx, top) {
        agDome(OT, top, '#eef1f4', 7);
        const p = agP((OT[0] + OT[2]) / 2, (OT[1] + OT[3]) / 2, 21), rr = (OT[2] - OT[0]) / 2 * TW * 0.7071;
        c.fillStyle = '#39424d'; c.beginPath(); c.moveTo(p[0] - rr * 0.34, p[1] + rr * 0.3); c.quadraticCurveTo(p[0] - rr * 0.5, p[1] - 6, p[0] - rr * 0.06, p[1] - 8.2);
        c.lineTo(p[0] + rr * 0.14, p[1] - 8); c.quadraticCurveTo(p[0] - rr * 0.22, p[1] - 5.4, p[0] - rr * 0.06, p[1] + rr * 0.42); c.closePath(); c.fill();
        if (DETAIL) { c.strokeStyle = '#8a9098'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(p[0] - rr * 0.2, p[1] - 1.5); c.lineTo(p[0] - rr * 0.36, p[1] - 4.8); c.stroke(); }
      } },
    ] },
    // officina: lamiera, fascia arancione, portone, tetto a denti di sega
    { box: WH, h: 13, col: metal, doors: [
      { face: '+v', a: 0.28, b: 0.74, z0: 0, z1: 9.2, color: '#8f969e', paint: heRoller('#aab1b9', '#7d848c') }, { face: '+v', a: 0.82, b: 0.93, z1: 7, color: '#5d6670', door: true, lamp: false },
      ...agWins('-u', [0.68, 0.94, 1.2, 1.46], 5, 9.4, 0.17, G.l), { face: '-u', a: 1.66, b: 1.78, z1: 7, color: '#5d6670', door: true, lamp: false },
      ...agWins('-v', [0.24, 0.5, 0.76], 5, 9.4, 0.17, G.l),
      ...['+v', '-v'].map(f => ({ face: f, a: WH[0], b: WH[2], z0: 10.6, z1: 12.2, color: ORG })), { face: '-u', a: WH[1], b: WH[3], z0: 10.6, z1: 12.2, color: ORG_D },
    ], after(bx, top) { woodSawtooth(WH, top, 4, '#9fd3e8', '#8a929b', '#c6ccd2'); heGear('+v', WH, 0.51, 11.4, 1.5, '#ffffff', ORG); } },
    // aula magna
    { group: [
      { box: MB, h: HP, col: HE_WHITE, doors: [
        gwin('+v', 1.1, 1.5), gwin('+v', 2.5, 2.9),
        gwin('-v', 1.1, 1.8), { face: '-v', a: 1.9, b: 2.1, z1: 7, color: '#5d6670', door: true, lamp: false }, gwin('-v', 2.2, 2.9),
        gwin('-u', 0.4, 0.5), gwin('+u', 0.42, 0.94),
      ] },
      { box: MB, z: HP, h: HG, col: { l: G.l, r: G.r, t: '#8f979e', plain: true }, doors: glass, after(bx, top) {
        ofBands(MB, ofGaps([1.2, 8.4], 5.6, 14.4, HP), '#f4f6f8', '#d3d9de');
        ofBands(MB, [[HP + 14.4, TOP]], DARK, DARK_D);
        ofPiers(MB, HP, HP + 14.4, 0.05, '#f4f6f8', '#d3d9de');
        ofMullions(MB, HP + 1.2, HP + 14.4, 0.2);
        for (const f of ['+v', '-v']) { heGear(f, MB, f === '+v' ? 1.72 : 2.28, TOP - 1.8, 1.5, ORG, DARK); lsLetters(f, MB, 1.84, 2.2, TOP - 1.8, 2, 'TECH', '#ffffff'); }
        for (const f of ['+u', '-u']) heGear(f, MB, 0.92, TOP - 1.8, 1.5, ORG, DARK_D);
        agFlatRoof(MB, top, '#9aa1a9', '#eef1f3');
        hSolar(1.12, 0.5, 2.24, 1.36, TOP + 0.5);
      } },
      ofHvac([2.4, 0.52, 2.86, 0.82], TOP),
      // palo del meteo con l'anemometro
      { box: [2.6, 1.12, 2.68, 1.2], z: TOP, h: 9, draw() {
        const p = agP(2.64, 1.16, TOP); enLn(p, [p[0], p[1] - 8.5], '#6b727a', 0.7);
        enLn([p[0] - 2, p[1] - 7.2], [p[0] + 2, p[1] - 7.2], '#6b727a', 0.5);
        for (const dx of [-2, 2]) { c.fillStyle = '#eef1f4'; c.beginPath(); c.arc(p[0] + dx, p[1] - 7.2, 0.8, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = '#e0453a'; c.fillRect(p[0] - 0.5, p[1] - 9.4, 1, 1);
      } },
    ] },
    // palazzina dei laboratori
    { group: [
      { box: RB, h: 12, col: HE_WHITE, doors: [
        gwin('+v', 3.08, 3.44, 2.2, 5.6), gwin('+v', 3.5, 3.78, 2.2, 5.6), gwin('+v', 3.08, 3.78, 7.4, 10.4),
        gwin('+u', 1.08, 1.5, 2.2, 5.6), { face: '+u', a: 1.6, b: 1.74, z1: 6.6, color: '#5d6670', door: true, lamp: false }, gwin('+u', 1.08, 1.78, 7.4, 10.4),
        gwin('-v', 3.1, 3.2, 7.4, 10.4),
        { face: '+v', a: RB[0], b: RB[2], z0: 6.1, z1: 6.9, color: ORG }, { face: '+u', a: RB[1], b: RB[3], z0: 6.1, z1: 6.9, color: ORG_D },
      ], after(bx, top) { agFlatRoof(RB, top, '#a3a9af', '#eef1f3'); } },
      heDish(3.6, 1.28, 12),
      ofHvac([3.14, 1.46, 3.52, 1.72], 12, 3),
    ] },
    // atrio di vetro
    { box: AB, h: 12, col: { l: G.l, r: G.r, t: '#8f979e', plain: true }, doors: [
      { face: '+v', a: 1.63, b: 2.37, z0: 0.5, z1: 10.2, color: '#2c3a42', paint: ofLobby(ORG) },
      { face: '+v', a: 1.88, b: 2.12, z0: 0, z1: 7.6, color: '#a9d6ec', slide: true, over: true },
      { face: '+u', a: 1.53, b: 1.83, z0: 0.5, z1: 10.2, color: G.l, paint: ofGlass(G) }, { face: '-u', a: 1.53, b: 1.83, z0: 0.5, z1: 10.2, color: G.l, paint: ofGlass(G) },
    ], after(bx, top) { ofBands(AB, [[10.4, 12]], '#f4f6f8', '#d3d9de'); agFlatRoof(AB, top, '#a9b0b8', '#f4f6f8'); } },
    ofCanopy(1.66, 1.86, 2.34, 2.06, 9.2, ORG),
    heTurbine(0.42, 2.6),
    agVehicle('car', 0.52, 2.03, false, ORG, 0.2),
    pbFlag(2.72, 2.0, 17, ['#2f6fd0', '#f2c230']),   // a destra dell'atrio: da nessun lato davanti all'entrata né alla pala
    bench(1.2, 2.72, true), bench(2.78, 2.56, false),
    pbBikes(1.1, 1.44, 1.98),
    agVehicle('car', 3.19, 2.58, true), agVehicle('car', 3.48, 2.58, true), agVehicle('car', 3.77, 2.58, true),
    svBush(1.52, 2.1, 0.055), svBush(2.5, 2.1, 0.055), svBush(0.14, 2.3, 0.06), svBush(3.9, 1.96, 0.05),
    hedge(0.06, 0.6, 0.1, 1.8, 3),
    svLamp(0.12, 2.9, 13), svLamp(2.0, 2.93, 13), svLamp(3.92, 2.08, 13),
    parkBin(1.36, 2.9),
  ]);
}

// ============ Università di medicina 3x3 ============
// dietro il palazzo delle aule, bianco a quattro piani con le fasce verde acqua; al centro la rotonda del teatro
// anatomico con le finestre alte e la cupola di vetro verde; davanti il portichetto dell'entrata con il bastone di
// Asclepio; ai lati due ali basse: a sinistra la biblioteca, a destra il reparto di simulazione con il portone e
// l'ambulanza della scuola; davanti a sinistra l'orto delle piante medicinali con la statua, a destra il parcheggio

// bastone di Asclepio (bastone con il serpente) dipinto su una faccia
function heAsclepius(f, B, t, z, k = 1, col = HE_TEAL) {
  if (!sbSeen(f)) return;
  const K = 1 / (TW * 0.559), P = (dx, dz) => agFacePt(f, B, t + dx * k * K, z + dz * k);
  enLn(P(0, -3.2), P(0, 3.2), '#6b5a3a', 0.9 * k);
  const pts = []; for (let i = 0; i <= 16; i++) { const q = i / 16; pts.push(P(Math.sin(q * Math.PI * 3.2) * 1.5 * (1 - q * 0.25), -2.6 + q * 5)); }
  for (let i = 0; i < 16; i++) enLn(pts[i], pts[i + 1], col, 0.8 * k);
  const h = P(1.1, 2.9); R_C.fillStyle = col; R_C.beginPath(); R_C.arc(h[0], h[1], 0.7 * k, 0, Math.PI * 2); R_C.fill();
}
// finestre alte sul davanti di un cilindro (i cilindri non hanno le aperture dei muri)
function heCylWins(B, z0, z1, n, glass = '#8fc6cf', frame = '#f6f2e6') {
  const c = R_C, p = agP((B[0] + B[2]) / 2, (B[1] + B[3]) / 2, 0), rr = (B[2] - B[0]) / 2 * TW * 0.7071, ry = rr * TH / TW;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.1 + 0.8 * (i + 0.5) / n), x = p[0] + Math.cos(a) * rr, y = p[1] + Math.sin(a) * ry, w = Math.max(0.5, 1.5 * Math.sin(a));
    c.fillStyle = frame; c.fillRect(x - w / 2 - 0.3, y - z1 - 0.3, w + 0.6, z1 - z0 + 0.6);
    c.fillStyle = a > Math.PI / 2 ? glass : shadeC(glass, -0.18); c.fillRect(x - w / 2, y - z1, w, z1 - z0);
    c.fillStyle = frame; c.beginPath(); c.arc(x, y - z1, w / 2 + 0.3, Math.PI, 0); c.fill();
    c.fillStyle = a > Math.PI / 2 ? glass : shadeC(glass, -0.18); c.beginPath(); c.arc(x, y - z1, w / 2, Math.PI, 0); c.fill();
  }
}
function drawMedUni(c, ax, ay, base, r) { withRotSize(3, () => drawMedUni3(c, ax, ay, base, r)); }
function drawMedUni3(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const G = '#8fc6cf', W = HE_WHITE, stone = HE_STONE;
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 2.97], r, '#5ead49');
  groundRect(c, ax, ay, base, [0.26, 0.2, 2.74, 1.86], r, '#cfcabd');
  groundRect(c, ax, ay, base, [1.0, 1.15, 2.0, 2.24], r, '#e0dbcf');         // piazzetta intorno alla rotonda
  groundRect(c, ax, ay, base, [1.3, 2.24, 1.7, 2.98], r, '#e0dbcf');         // viale dell'entrata
  groundRect(c, ax, ay, base, [1.98, 1.8, 2.9, 2.94], r, '#7d8187');         // parcheggio e posto dell'ambulanza
  groundRect(c, ax, ay, base, [0.2, 1.98, 1.14, 2.9], r, '#cdbb96');         // ghiaia dell'orto
  if (DETAIL) {
    for (let k = 1; k < 8; k++) groundLine(c, ax, ay, base, r, [[1.3, 2.2 + k * 0.1], [1.7, 2.2 + k * 0.1]], 'rgba(150,140,120,0.3)', 0.45);
    for (const u of [2.02, 2.31, 2.6, 2.88]) groundLine(c, ax, ay, base, r, [[u, 2.4], [u, 2.92]], 'rgba(255,255,255,0.85)', 0.6);
    groundLine(c, ax, ay, base, r, [[2.04, 1.84], [2.66, 1.84], [2.66, 2.3], [2.04, 2.3], [2.04, 1.84]], '#f2c230', 0.7);   // posto dell'ambulanza
  }
  // orto delle piante medicinali: quattro aiuole con il bordo di legno
  for (const [u0, v0, sd] of [[0.26, 2.04, 3], [0.74, 2.04, 5], [0.26, 2.52, 8], [0.74, 2.52, 11]]) flowerStrip(c, ax, ay, base, r, u0, v0, u0 + 0.34, v0 + 0.3, sd);
  const TS = [0.3, 0.25, 2.7, 1.15], RT = [1.12, 1.2, 1.88, 1.96], WL = [0.3, 1.15, 1.0, 1.82], WR = [2.0, 1.15, 2.7, 1.82], PB = [1.32, 1.98, 1.68, 2.16];
  const HT = 27, floors = [2.2, 9.2, 15.4, 21.6];
  const wins = (f, list, w = 0.16) => floors.flatMap((z, i) => agWins(f, list, z, z + (i ? 4 : 4.6), w, G));
  const bands = (B, zs, col, cold) => { for (const f of OF_ALL) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); for (const z of zs) lsQuad(f, B, a, b, z, z + 0.9, f[1] === 'v' ? col : cold); } };
  drawParts2(c, ax, ay, base, r, [
    partTree(c, ax, ay, base, 0.14, 0.14, 4), partTree(c, ax, ay, base, 2.86, 0.14, 7),
    // palazzo delle aule
    { group: [
      { box: TS, h: HT, col: W, doors: [
        ...wins('-v', [0.42, 0.66, 0.9, 1.14, 1.66, 1.9, 2.14, 2.38]), { face: '-v', a: 1.42, b: 1.58, z1: 7, color: '#5d6670', door: true, lamp: false },
        ...floors.slice(1).flatMap(z => agWins('-v', [1.42], z, z + 4, 0.16, G)),
        ...wins('+v', [0.42, 0.66, 0.9, 1.14, 1.42, 1.66, 1.9, 2.14, 2.38]),
        ...wins('+u', [0.36, 0.62, 0.88]), ...wins('-u', [0.36, 0.62, 0.88]),
      ], after(bx, top) {
        bands(TS, [7.4, 13.6, 19.8], HE_TEAL, HE_TEAL_D); bands(TS, [25.9], '#e3e6ea', '#c9ced4');
        agFlatRoof(TS, top, '#9aa1a9', '#eef1f3');
        hSolar(0.46, 0.4, 1.3, 1.0, HT + 0.5);
      } },
      ofHvac([1.52, 0.42, 2.0, 0.72], HT), ofHvac([2.1, 0.42, 2.56, 0.72], HT),
      { box: [1.6, 0.8, 2.0, 1.04], z: HT, h: 5, col: W, doors: [{ face: '+u', a: 0.86, b: 0.98, z1: 4.2, color: '#5d6670' }, { face: '-u', a: 0.86, b: 0.98, z1: 4.2, color: '#5d6670' }], after(bx, top) { agFlatRoof([1.6, 0.8, 2.0, 1.04], top, '#a9b0b8', '#eef1f3'); } },
    ] },
    // ala sinistra: biblioteca con le finestre alte ad arco
    { box: WL, h: 13, col: stone, doors: [
      ...[0.38, 0.6, 0.82].map(a => ({ face: '+v', a, b: a + 0.12, z0: 2.6, z1: 10.4, color: G, paint: lsArch(G, '#f6f2e6', 0.7) })),
      ...[1.24, 1.46, 1.66].map(a => ({ face: '-u', a, b: a + 0.11, z0: 2.6, z1: 10.4, color: G, paint: lsArch(G, '#f6f2e6', 0.7) })),
      ...agWins('+u', [1.3, 1.56], 3, 9, 0.14, G),
    ], after(bx, top) { bands(WL, [11.3], HE_TEAL, HE_TEAL_D); agFlatRoof(WL, top, '#a39e94', '#f2efe6'); agSkylight(0.42, 1.3, 0.88, 1.66, top); } },
    // ala destra: reparto di simulazione, con il portone dell'ambulanza
    { box: WR, h: 13, col: W, doors: [
      { face: '+v', a: 2.08, b: 2.42, z0: 0, z1: 8.4, color: '#9aa0a8', paint: heRoller('#b3b9c0', '#868c94') }, { face: '+v', a: 2.5, b: 2.62, z1: 7, color: '#5d6670', door: true, lamp: false },
      ...agWins('+u', [1.24, 1.46, 1.66], 3, 9, 0.13, G), ...agWins('-u', [1.3, 1.56], 3, 9, 0.14, G),
    ], after(bx, top) { bands(WR, [9.6, 11.3], HE_TEAL, HE_TEAL_D); agFlatRoof(WR, top, '#a39e94', '#f2efe6'); pgFan(2.22, 1.36, 13.4, 0.075, 0.4); pgFan(2.46, 1.58, 13.4, 0.075, 1.2); } },
    // rotonda del teatro anatomico: tamburo di pietra, finestre alte, cupola di vetro con la lanterna
    { group: [
      { box: RT, h: 1.2, cyl: true, col: { l: '#d9d4c7', r: '#bdb7a8', t: '#cbc5b6' } },
      { box: RT, z: 1.2, h: 14.8, cyl: true, col: { l: '#ece6d8', r: '#cfc8b8', t: '#ddd6c6', band: [0.1, 0.9], bandColor: HE_TEAL }, after(bx, top) {
        heCylWins(RT, 4, 12, 7);
        agDome(RT, top, '#63b9aa', 6.5);
        if (DETAIL) { const p = agP(1.5, 1.58, 16), rr = (RT[2] - RT[0]) / 2 * TW * 0.7071;
          c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.4;
          for (const k of [-0.62, -0.22, 0.22, 0.62]) { c.beginPath(); c.moveTo(p[0] + rr * k, p[1] + rr * 0.5 * Math.sqrt(1 - k * k)); c.quadraticCurveTo(p[0] + rr * k * 0.8, p[1] - 5.5, p[0], p[1] - 8.4); c.stroke(); } }
      } },
      { box: [1.45, 1.53, 1.55, 1.63], z: 23.2, h: 2.4, cyl: true, col: { l: '#f6f2e6', r: '#d9d3c5', t: '#e8862e' }, after(bx, top) { agCone([1.44, 1.52, 1.56, 1.64], top, '#3f8f82', 2.2); } },
    ] },
    // portichetto dell'entrata con l'insegna
    { group: [
      { box: PB, h: 9.6, col: W, doors: [
        { face: '+v', a: 1.4, b: 1.6, z0: 0, z1: 7.4, color: '#a9d6ec', slide: true },
        { face: '+u', a: 2.02, b: 2.12, z0: 2, z1: 7, color: G }, { face: '-u', a: 2.02, b: 2.12, z0: 2, z1: 7, color: G },
      ], after(bx, top) { bands(PB, [8.2], HE_TEAL, HE_TEAL_D); } },
      { box: [1.3, 1.98, 1.7, 2.22], z: 9.6, h: 1, col: hflat(HE_TEAL, HE_TEAL_D, '#3fb3a3') },
      { box: [1.41, 2.04, 1.59, 2.09], z: 10.6, h: 6.4, col: W, after() { for (const f of ['+v', '-v']) heAsclepius(f, [1.41, 2.04, 1.59, 2.09], 1.5, 13.8, 0.78); } },
    ] },
    fountainPart(c, ax, ay, base, 0.67, 2.43, 0.085, 1),   // fontanella bassa in mezzo all'orto (una statua lì copriva l'entrata e spuntava dietro la cupola)
    agVehicle('ambulance', 2.35, 2.07, false, undefined, 0.24),
    agVehicle('car', 2.17, 2.66, true), agVehicle('car', 2.46, 2.66, true), agVehicle('car', 2.74, 2.66, true),
    bench(1.16, 2.7, false), bench(1.84, 2.34, false),
    pbBikes(1.04, 1.28, 2.06),
    hedge(0.1, 0.4, 0.14, 1.8, 3), hedge(2.86, 0.4, 2.9, 1.7, 3),
    svBush(1.24, 2.26, 0.055), svBush(1.76, 2.26, 0.055), svBush(0.16, 2.92, 0.05), svBush(1.2, 2.92, 0.05),
    svLamp(1.22, 2.92, 13), svLamp(1.78, 2.92, 13), svLamp(2.93, 1.86, 13),
  ]);
}
