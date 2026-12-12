// Settore dell'acqua disegnato con molti più dettagli (richiesta dell'utente del 08/12, dopo energia e rifiuti):
// pozzo dell'acqua, depuratore dell'acqua di mare, scarico delle acque sporche. Segue docs/come-disegnare-edifici.md.
// (Le funzioni prendono il posto di quelle di water.js: questo file si carica dopo.)

// vasca rotonda (chiarificatore): bordo di cemento, acqua, colonna al centro e ponte raschiatore che gira
function wtBasin(cu, cv, rad, h, water, opt = {}) {
  return { box: [cu - rad, cv - rad, cu + rad, cv + rad], h, cyl: true, col: { l: '#b9b6ae', r: '#97948c', t: water }, after(bx, top) {
    const c = R_C, p = agP(cu, cv, h), rx = rad * TW * 0.7071, ry = rad * TH * 0.7071;
    if (DETAIL) {
      c.strokeStyle = '#d6d3cb'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(p[0], p[1], rx * 0.97, ry * 0.97, 0, 0, Math.PI * 2); c.stroke();   // bordo
      c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(p[0], p[1], rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2); c.stroke();   // canaletta
      if (opt.scum) for (let i = 0; i < 9; i++) { const a = i * 2.4, f = 0.3 + (i % 4) * 0.15; c.fillStyle = 'rgba(90,70,40,0.35)'; c.beginPath(); c.ellipse(p[0] + Math.cos(a) * rx * f, p[1] + Math.sin(a) * ry * f, 1.4, 0.7, 0, 0, Math.PI * 2); c.fill(); }
      if (opt.arm) {   // ponte raschiatore che gira piano, con la ringhiera gialla
        animSeen = true;
        const a = animT * 0.35 + (opt.seed || 0), ex = p[0] + Math.cos(a) * rx * 0.96, ey = p[1] + Math.sin(a) * ry * 0.96;
        enLn([p[0], p[1] - 1.2], [ex, ey - 1.2], '#7a8088', 1.6); enLn([p[0], p[1] - 2.6], [ex, ey - 2.6], '#e8c23a', 0.4);
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(ex, ey, 1.6, 0.8, 0, 0, Math.PI * 2); c.fill();
      }
    }
    c.fillStyle = '#c9c6bd'; c.beginPath(); c.ellipse(p[0], p[1] - 1.2, 1.5, 0.8, 0, 0, Math.PI * 2); c.fill();   // colonna al centro
    if (DETAIL) { c.fillStyle = '#8f8c85'; c.fillRect(p[0] - 1.5, p[1] - 1.2, 3, 1.2); }
  } };
}
// vasca rettangolare d'ossigenazione: acqua che ribolle (bolle animate)
function wtAeration(B, h, water) {
  return { box: B, h, col: { l: '#b9b6ae', r: '#97948c', t: water }, after(bx, top) {
    if (!DETAIL) return;
    const c = R_C; animSeen = true;
    for (let i = 0; i < 14; i++) {
      const u = B[0] + 0.04 + ((i * 0.618) % 1) * (B[2] - B[0] - 0.08), v = B[1] + 0.04 + ((i * 0.377 + 0.2) % 1) * (B[3] - B[1] - 0.08);
      const t = (animT * 0.9 + i * 0.13) % 1, p = agP(u, v, h);
      c.fillStyle = 'rgba(255,255,255,' + (0.6 * (1 - t)).toFixed(2) + ')'; c.beginPath(); c.arc(p[0], p[1], 0.4 + t * 1.1, 0, Math.PI * 2); c.fill();
    }
    for (const f of [0.33, 0.66]) { const v = B[1] + (B[3] - B[1]) * f; enLn(agP(B[0], v, h + 0.1), agP(B[2], v, h + 0.1), '#d6d3cb', 0.8); }   // passerelle
  } };
}
// tubo a terra lungo u o lungo v (sui piedini), con le flange
function wtPipe(a, b, z, col = '#3f6fd9', w = 1.6) {
  const lo = [Math.min(a[0], b[0]), Math.min(a[1], b[1])], hi = [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  return { box: [lo[0] - 0.02, lo[1] - 0.02, hi[0] + 0.02, hi[1] + 0.02], h: z + 2, draw() {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2));
    for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n; enLn(agP(u, v, 0), agP(u, v, z), '#6b7077', 0.6); }
    const p = agP(a[0], a[1], z + w / 2), q = agP(b[0], b[1], z + w / 2);
    enLn(p, q, shadeC(col, -0.25), w + 0.6); enLn(p, q, col, w); if (DETAIL) enLn([p[0], p[1] - w * 0.3], [q[0], q[1] - w * 0.3], shadeC(col, 0.35), w * 0.3);
    if (DETAIL) for (let i = 1; i < n; i++) { const f = i / n, x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f; enLn([x, y - w * 0.7], [x, y + w * 0.7], shadeC(col, -0.35), 0.5); }
  } };
}
// goccia dipinta (insegne)
function wtDrop(p, k, col = '#ffffff') {
  const c = R_C; c.fillStyle = col; c.beginPath(); c.moveTo(p[0], p[1] - 2.2 * k); c.quadraticCurveTo(p[0] + 1.7 * k, p[1] + 0.2 * k, p[0], p[1] + 1.4 * k); c.quadraticCurveTo(p[0] - 1.7 * k, p[1] + 0.2 * k, p[0], p[1] - 2.2 * k); c.fill();
}

// ============ Pozzo dell'acqua 1x1 ============
// torre di ferro su quattro gambe con le crociere, serbatoio azzurro con le fasce, la goccia, il tetto a cono, la ringhiera e
// la scaletta; tubo che scende alla casetta della pompa (tetto a due falde, porta, quadro elettrico), boccaporto del pozzo
// con la valvola a volantino, contatore. La casetta sta sempre davanti (rotazioni 0 e 1, come prima: r & 1)
function drawWaterWell(c, x, y, base, r) {
  // tutte e 4 le rotazioni (08/12, l'utente: prima solo due posizioni con r & 1)
  withRotSize(1, () => {
    agSet(c, x, y, base, r);
    groundRect(c, x, y, base, [0.04, 0.04, 0.96, 0.96], r, '#a8a59c');
    groundRect(c, x, y, base, [0.1, 0.1, 0.7, 0.7], r, '#bdbab2');
    if (DETAIL) groundLine(c, x, y, base, r, [[0.1, 0.1], [0.7, 0.1], [0.7, 0.7], [0.1, 0.7]], '#8f8c85', 0.4, true);
    const L = 0.21, T = 0.27, Z = 16, cu = 0.4, cv = 0.4;
    const leg = (su, sv, z) => { const k = z / Z, w = L + (T - L) * 0; const d = 0.19 - 0.05 * k; void w; return agP(cu + su * d, cv + sv * d, z); };
    drawParts2(c, x, y, base, r, [
      // torre: gambe, crociere, tubo al centro, serbatoio sopra (tutto un pezzo: si coprono tra loro)
      { box: [0.18, 0.18, 0.62, 0.62], h: 34, draw() {
        const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].sort((a, b) => { const A = rotUV(a[0], a[1], r), B = rotUV(b[0], b[1], r); return (A[0] + A[1]) - (B[0] + B[1]); });
        const face = (a, b, col) => { for (const [z0, z1] of [[1, 8], [8, Z]]) { enLn(leg(...a, z0), leg(...b, z1), col, 0.45); enLn(leg(...b, z0), leg(...a, z1), col, 0.45); enLn(leg(...a, z1), leg(...b, z1), col, 0.6); } };
        // gambe dietro e crociere dietro, poi il tubo, poi crociere e gambe davanti
        const back = legs.slice(0, 2), front = legs.slice(2);
        for (const l of back) enLn(leg(...l, 0), leg(...l, Z), '#5b6068', 1.3);
        if (DETAIL) { face([-1, -1], [1, -1], '#6b7077'); face([-1, -1], [-1, 1], '#6b7077'); }
        enLn(agP(cu, cv, 0.5), agP(cu, cv, Z), '#5f656c', 2.2); enLn(agP(cu, cv, 0.5), agP(cu, cv, Z), '#8a9096', 1.2);
        if (DETAIL) { face([1, -1], [1, 1], '#7a8088'); face([-1, 1], [1, 1], '#7a8088'); }
        for (const l of front) { enLn(leg(...l, 0), leg(...l, Z), '#6b7077', 1.4); enLn(leg(...l, 0), leg(...l, Z), '#9aa0a8', 0.5); }
        for (const l of legs) { const p = leg(...l, 0); c.fillStyle = '#8f8c85'; c.fillRect(p[0] - 1.3, p[1] - 0.8, 2.6, 1.4); }   // piedi di cemento
        // ballatoio sotto il serbatoio
        const g = agP(cu, cv, Z), rr = 0.25 * TW * 0.7071, ry = rr * TH / TW;
        c.fillStyle = '#5b6068'; c.beginPath(); c.ellipse(g[0], g[1], rr * 1.12, ry * 1.12, 0, 0, Math.PI * 2); c.fill();
        // serbatoio
        const q = rotUV(cu, cv, r), top = cyl(c, x, y, base + Z / STEP, q[0], q[1], 0.25, 10, { l: '#5aa8de', r: '#3a7fb5', t: '#7cc0ec', band: [0.2, 0.85], bandColor: '#2f6d9c' });
        const t0 = agP(cu, cv, Z + 5), tp = iso(x, y, q[0], q[1], top), apex = [tp[0], tp[1] - 5];
        if (DETAIL) wtDrop([t0[0] - rr * 0.25, t0[1] + ry * 0.7], 1.1);
        c.fillStyle = '#6cb6e6'; c.beginPath(); c.moveTo(tp[0] - rr, tp[1]); c.lineTo(...apex); c.lineTo(tp[0], tp[1] + ry); c.ellipse(tp[0], tp[1], rr, ry, 0, Math.PI / 2, Math.PI); c.closePath(); c.fill();
        c.fillStyle = '#3a7fb5'; c.beginPath(); c.moveTo(tp[0] + rr, tp[1]); c.lineTo(...apex); c.lineTo(tp[0], tp[1] + ry); c.ellipse(tp[0], tp[1], rr, ry, 0, Math.PI / 2, 0, true); c.closePath(); c.fill();
        c.fillStyle = '#9aa0a8'; c.beginPath(); c.arc(apex[0], apex[1], 0.8, 0, Math.PI * 2); c.fill();
        if (DETAIL) {
          c.strokeStyle = '#e4e8ec'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(g[0], g[1] - 1.8, rr * 1.12, ry * 1.12, 0, 0, Math.PI); c.stroke();   // ringhiera
          for (let k = 0; k <= 6; k++) { const a = Math.PI * k / 6, px = g[0] + Math.cos(a) * rr * 1.12, py = g[1] + Math.sin(a) * ry * 1.12; enLn([px, py], [px, py - 1.8], '#e4e8ec', 0.4); }
          const fl = legs[3], s0 = leg(fl[0], fl[1], 0), s1 = agP(cu + fl[0] * 0.2, cv + fl[1] * 0.2, Z);   // scaletta sulla gamba più avanti (in tutte le rotazioni)
          const xx = s0[0] + 1.2; c.strokeStyle = '#4a4f57'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(xx, s0[1]); c.lineTo(xx, s1[1]); c.moveTo(xx + 1, s0[1]); c.lineTo(xx + 1, s1[1]);
          for (let yy = s0[1] - 1; yy > s1[1]; yy -= 1.3) { c.moveTo(xx, yy); c.lineTo(xx + 1, yy); } c.stroke();
          enLn([tp[0] - rr * 0.6, tp[1] - 1], [apex[0] - 0.5, apex[1] + 1], 'rgba(255,255,255,0.5)', 0.5);
        }
      } },
      // tubo dal piede della torre alla casetta della pompa
      wtPipe([0.47, 0.4], [0.66, 0.4], 1, '#5aa8de', 1.4),
      // casetta della pompa con il tetto a due falde
      { box: [0.66, 0.26, 0.92, 0.6], h: 6.5, col: { l: '#e3dccb', r: '#c2b9a4', t: '#7d8590' }, roof: { rh: 3, back: '#3f6f48', roof: '#4f8a5a', gable: '#c2b9a4' }, doors: [
        { face: '+u', a: 0.36, b: 0.5, z0: 0, z1: 5, color: '#5b6068' }, { face: '+v', a: 0.72, b: 0.86, z0: 2.5, z1: 5, color: '#9fd3e8' },
        { face: '-v', a: 0.72, b: 0.86, z0: 2.5, z1: 5, color: '#9fd3e8' }, { face: '-u', a: 0.34, b: 0.52, z0: 2.5, z1: 5, color: '#9fd3e8' }], after() {
        if (DETAIL && sbSeen('+u')) { const p = agP(0.92, 0.55, 4); wtDrop(p, 0.45, '#3a7fb5'); }
      } },
      // boccaporto del pozzo con il volantino della valvola e il contatore
      { box: [0.18, 0.72, 0.4, 0.9], h: 1.5, col: AGC.concrete, after() {
        if (!DETAIL) return; const p = agP(0.29, 0.81, 1.6);
        c.strokeStyle = '#4a4f57'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(p[0], p[1], 2.4, 1.2, 0, 0, Math.PI * 2); c.stroke();
        enLn(agP(0.29, 0.81, 1.5), agP(0.29, 0.81, 4.5), '#5b6068', 0.7);
        c.strokeStyle = '#d23b32'; c.lineWidth = 0.6; const w = agP(0.29, 0.81, 4.5); c.beginPath(); c.ellipse(w[0], w[1], 1.4, 0.7, 0, 0, Math.PI * 2); c.stroke();
      } },
      { box: [0.52, 0.76, 0.62, 0.86], h: 4.5, col: hflat('#d6d9dc', '#b4b9be', '#e4e6e8'), doors: [{ face: '+v', a: 0.54, b: 0.6, z0: 1.5, z1: 3.8, color: '#8a9098' }, { face: '+u', a: 0.78, b: 0.84, z0: 1.5, z1: 3.8, color: '#8a9098' }] },   // quadro
    ]);
  });
}

// ============ Depuratore dell'acqua di mare 2x2 (il retro, v = 0, sul mare) ============
// dietro le due vasche rotonde con i ponti che girano e il tubo di presa che va in mare; in mezzo l'edificio delle
// membrane bianco con la fascia azzurra e l'insegna con la goccia, e il serbatoio dell'acqua pulita; davanti la sala
// pompe, i tubi azzurri sui piedini, parcheggio e lampione
function drawWaterPlant(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#a8a59c');
  groundRect(c, ax, ay, base, [0.28, 1.5, 0.72, 2.0], r, '#6f7278');
  groundRect(c, ax, ay, base, [1.2, 1.56, 1.94, 1.94], r, '#bdbab2');
  if (DETAIL) groundLine(c, ax, ay, base, r, [[0.5, 1.56], [0.5, 1.96]], '#e8e8e8', 0.4);
  const HALL = [0.1, 0.92, 1.18, 1.46];
  drawParts2(c, ax, ay, base, r, [
    wtBasin(0.42, 0.44, 0.33, 4, '#4fa3d9', { arm: true, seed: 0 }),
    wtBasin(1.18, 0.44, 0.33, 4, '#6fbde6', { arm: true, seed: 2 }),
    // presa dell'acqua di mare: tubo verde che esce dal retro
    { box: [1.66, 0.02, 1.84, 0.3], h: 6, col: AGC.concrete, doors: [{ face: '-v', a: 1.7, b: 1.8, z0: 1, z1: 4, color: '#2f8f4a' }], after() {
      if (!DETAIL) return; const p = agP(1.75, 0.02, 2.5); c.fillStyle = '#2f8f4a'; c.beginPath(); c.ellipse(p[0], p[1], 1.6, 1.6, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#1e5a2e'; c.beginPath(); c.ellipse(p[0], p[1], 1, 1, 0, 0, Math.PI * 2); c.fill();
    } },
    wtPipe([1.75, 0.32], [1.75, 0.86], 1.5, '#2f8f4a', 1.5),
    // edificio delle membrane
    { box: HALL, h: 15, col: hflat('#eef1f4', '#c9cfd6', '#9aa3ad'), doors: [
      { face: '+v', a: 0.3, b: 0.56, z0: 0, z1: 9, color: '#7d848b' }, ...agWins('+v', [0.14, 0.62, 0.8, 0.98], 4, 9, 0.12),
      { face: '+v', a: 0.1, b: 1.18, z0: 11, z1: 13, color: '#3f9fd9' }, { face: '-v', a: 0.1, b: 1.18, z0: 11, z1: 13, color: '#3f9fd9' },
      { face: '+u', a: 0.92, b: 1.46, z0: 11, z1: 13, color: '#3f9fd9' }, { face: '-u', a: 0.92, b: 1.46, z0: 11, z1: 13, color: '#3f9fd9' },
      ...agWins('-v', [0.2, 0.44, 0.68, 0.92], 4, 9, 0.12), ...agWins('+u', [1.0, 1.2], 4, 9, 0.12), ...agWins('-u', [1.0, 1.2], 4, 9, 0.12)], after(bx, top) {
      agFlatRoof(HALL, top); agSkylight(0.2, 1.08, 1.06, 1.3, top);
      agRollerLines('+v', HALL, 0.3, 0.56, 0, 9);
      if (DETAIL && sbSeen('+v')) wtDrop(agP(1.08, 1.46, 12), 0.9);
      if (DETAIL) for (const f of ['+u', '-u']) if (sbSeen(f)) wtDrop(agP(f === '+u' ? 1.18 : 0.1, 1.38, 12), 0.9);
    } },
    // ventole sul tetto
    // serbatoio dell'acqua pulita, azzurro, con la scaletta
    { box: [1.34, 0.92, 1.9, 1.48], h: 20, cyl: true, col: { l: '#5aa8de', r: '#3a7fb5', t: '#7cc0ec', band: [0.3, 0.7], bandColor: '#2f6d9c' }, after(bx, top) {
      agTankLines([1.34, 0.92, 1.9, 1.48], SB_B, top, '#2f6d9c'); agDome([1.34, 0.92, 1.9, 1.48], top, '#7cc0ec', 3);
      if (DETAIL) { const p = agP(1.62, 1.2, 11); wtDrop([p[0] - 3, p[1] + 5], 1.2); }
    } },
    // sala pompe davanti, con i tubi
    { box: [1.24, 1.6, 1.62, 1.9], h: 8, col: hflat('#d8dde2', '#b4bac0', '#8a9198'), doors: [
      { face: '+v', a: 1.3, b: 1.42, z0: 0, z1: 6, color: '#5b6068' }, ...agWins('+v', [1.48], 3, 6, 0.08), ...agWins('-v', [1.32, 1.48], 3, 6, 0.08),
      ...agWins('+u', [1.68], 3, 6, 0.12), ...agWins('-u', [1.68], 3, 6, 0.12)], after(bx, top) { agFlatRoof([1.24, 1.6, 1.62, 1.9], top); } },
    wtPipe([1.7, 1.52], [1.7, 1.9], 1.5, '#3f6fd9', 1.6), wtPipe([1.82, 1.52], [1.82, 1.9], 1.5, '#3f6fd9', 1.6),
    agVehicle('car', 0.16, 1.74, true, '#f2f2ee'), agVehicle('car', 0.86, 1.74, true, '#3f6fd9'),
    agLamp(1.0, 1.94), agLamp(0.08, 1.52),
  ]);
}

// ============ Scarico delle acque sporche 2x2 (in riva al mare, il tubo esce dal retro) ============
// vasca rotonda con l'acqua sporca e il ponte raschiatore, camera di cemento da cui esce il tubo (stessa posizione di
// prima: SEWAGE_PIPE_U), sala pompe col tetto a due falde, vasca d'ossigenazione che ribolle, pozzetto dei tubi con il
// chiusino, griglia dei rifiuti, cartello, staccionata
function drawSewage(c, ax, ay, base, r, flow = 1) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#a8a59c');
  groundRect(c, ax, ay, base, [0.2, 1.4, 0.8, 2.0], r, '#7b7f86');
  if (!sewageBackFront(r)) drawSewagePipe(c, { ax, ay, rot: r, flow }, base);
  const on = flow > 0;
  drawParts2(c, ax, ay, base, r, [
    wtBasin(0.5, 0.72, 0.42, 6, '#6b5536', { arm: on, seed: 1, scum: true }),
    // camera di cemento da cui esce il tubo
    { box: [0.96, 0.04, 1.28, 0.3], h: 9, col: hflat('#8f949a', '#72777d', '#a3a8ae'), doors: [{ face: '+v', a: 1.04, b: 1.2, z0: 0, z1: 6, color: '#5b6068' }, { face: '+u', a: 0.1, b: 0.24, z0: 4, z1: 7, color: '#5b6068' }, { face: '-u', a: 0.1, b: 0.24, z0: 4, z1: 7, color: '#5b6068' }], after(bx, top) {
      agFlatRoof([0.96, 0.04, 1.28, 0.3], top, '#7d848b');
      if (DETAIL) { const p = agP(1.12, 0.17, 9.2); c.strokeStyle = '#4a4f57'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(p[0], p[1], 2, 1, 0, 0, Math.PI * 2); c.stroke(); }
    } },
    // sala pompe con il tetto a due falde, finestre, porta e il quadro
    { box: [1.2, 0.4, 1.86, 1.06], h: 12, col: { l: '#d8cfb8', r: '#b5ac95', t: '#7d8590' }, roof: { rh: 4, back: '#4a4f5a', roof: '#5b616c', gable: '#b5ac95' }, doors: [
      { face: '+v', a: 1.3, b: 1.48, z0: 0, z1: 8, color: '#5b6068' }, ...agWins('+v', [1.56, 1.7], 4, 8, 0.1), ...agWins('-v', [1.32, 1.56], 4, 8, 0.12),
      ...agWins('+u', [0.52, 0.8], 4, 8, 0.12), ...agWins('-u', [0.52, 0.8], 4, 8, 0.12)], after() {
      if (DETAIL && sbSeen('+v')) enDanger(agP(1.52, 1.06, 9.5), 0.6);
    } },
    // tubo di cemento tra la vasca e la camera
    wtPipe([0.92, 0.3], [1.12, 0.3], 1, '#9a978f', 2),
    // vasca d'ossigenazione che ribolle
    wtAeration([1.2, 1.2, 1.9, 1.62], 3, on ? '#7a6a48' : '#8a8470'),
    // pozzetto dove arrivano i tubi della città, con il chiusino
    { box: [0.86, 1.26, 1.12, 1.52], h: 3.5, col: hflat('#7d8288', '#62666c', '#989da3'), after(bx, top) {
      if (!DETAIL) return; const p = agP(0.99, 1.39, 3.6); c.fillStyle = '#4a4f57'; c.beginPath(); c.ellipse(p[0], p[1], 2.2, 1.1, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#7d8288'; c.lineWidth = 0.35; for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(p[0] - 1.8, p[1] + k * 0.45); c.lineTo(p[0] + 1.8, p[1] + k * 0.45); c.stroke(); }
    } },
    // griglia dei rifiuti: canaletta con il pettine e il cassone
    { box: [1.24, 1.7, 1.56, 1.9], h: 2, col: AGC.concrete, after(bx, top) {
      if (!DETAIL) return; for (let u = 1.28; u < 1.54; u += 0.03) enLn(agP(u, 1.74, 2), agP(u, 1.86, 4), '#5b6068', 0.4);
    } },
    { box: [1.62, 1.7, 1.9, 1.92], h: 4, col: hflat('#2f8f4a', '#246f39', '#3a9f56'), after(bx, top) { if (DETAIL) sbFill(c, [agP(1.65, 1.73, 4), agP(1.87, 1.73, 4), agP(1.87, 1.89, 4), agP(1.65, 1.89, 4)], '#5a4630'); } },
    agLamp(0.84, 1.94),
  ]);
}
