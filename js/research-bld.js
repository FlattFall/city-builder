// Disegni dei centri di ricerca della 0.66.0 (research.js): radiotelescopio, centro di ricerca geologica, acceleratore
// di particelle. Seguono docs/come-disegnare-edifici.md: agSet, terreno, un solo drawParts2; le cose alte dietro, il
// corpo in mezzo, le cose basse davanti; ogni faccia ha qualcosa; le animazioni in pezzi piccoli a parte.
// Le forme curve (la parabola del telescopio, l'anello dell'acceleratore) sono piccole maglie 3D disegnate a mano:
// punti NON girati (u, v in tile, quota in tile: 1 tile di quota = SLOPE_LZ pixel, così una sfera resta tonda), girati
// con la rotazione dell'edificio (rs3); una faccia si vede se la sua normale guarda la camera (RS_CAM) e prende la luce
// dalla normale (rsLit: chiaro sopra e verso sinistra, in ombra verso destra, come le scatole del gioco).
const RS_BLUE = '#2f5fae', RS_BLUE_D = '#234a8c', RS_WHITE = hflat('#f6f5f1', '#d9d8d2', '#e9e8e3');
const RS_CAM = [1, 1, 0.816];
// al lavoro (1) o fermo (0): cambia il disegno (bcacheSig e bcacheAnimState in render.js)
function rsLive(b) { return b && !b.build && typeof rsWhy === 'function' && !rsWhy(b) ? 1 : 0; }
// punto 3D: [u girato, v girato, quota in tile, x schermo, y schermo]
function rs3(u, v, zt) { const q = rotUV(u, v, SB_R), p = agP(u, v, zt * SLOPE_LZ); return [q[0], q[1], zt, p[0], p[1]]; }
// normale (in coordinate non girate) -> girata; dice se guarda la camera
function rsNorm(nu, nv, nz) { const q = rotVec(nu, nv, SB_R), L = Math.hypot(nu, nv, nz) || 1; return [q[0] / L, q[1] / L, nz / L]; }
function rsFacing(n) { return n[0] * RS_CAM[0] + n[1] * RS_CAM[1] + n[2] * RS_CAM[2] > 0; }
// colore con la luce della normale (già girata e rivolta verso chi guarda); a passi, per non riempire la memoria dei colori
function rsLit(col, n, k = 1) { return shadeC(col, Math.round((0.15 * n[2] + 0.09 * n[1] - 0.14 * n[0]) * k * 40) / 40); }
function rsPoly(c, P, col, edge) {
  c.fillStyle = col; c.beginPath(); c.moveTo(P[0][3], P[0][4]); for (let i = 1; i < P.length; i++) c.lineTo(P[i][3], P[i][4]); c.closePath(); c.fill();
  if (edge !== false) { c.strokeStyle = edge || col; c.lineWidth = 0.35; c.stroke(); }   // un filo dello stesso colore chiude le fessure tra le facce
}
// vetro disegnato a mano: di notte si accende come una finestra (daynight.js)
function rsGlass(c, P, col) { rsPoly(c, P, col, false); if (typeof winGlow === 'function') winGlow(c, P.map(p => [p[3], p[4]])); }
function rsSeg(c, a, b, col, w = 0.6, al = 1) { aline(c, [a[3], a[4]], [b[3], b[4]], col, al, w); }

// ---- parabola: paraboloide di raggio Rd e profondità dp (tile) con il vertice in V = [u, v, quota px], inclinata di
// th verso +v. Chi guarda da dentro vede i pannelli bianchi, da dietro la struttura grigia con le costole. Una retta
// entra nella conca una volta sola: le facce viste da dentro non si coprono tra loro, quelle viste da fuori neanche, e
// quelle da fuori stanno sempre davanti: quindi dentro, poi i puntoni e lo specchietto, poi fuori. ----
function rsDish(V, th, Rd, dp, o = {}) {
  const NS = o.ns || 24, NR = o.nr || 5, lite = !!o.lite;
  return { box: [V[0] - 0.12, V[1] - 0.12, V[0] + 0.12, V[1] + 0.12], z: V[2] - 1, h: Rd * 30, draw() {
    const c = R_C, s = Math.sin(th), co = Math.cos(th), z0 = V[2] / SLOPE_LZ;
    const at = (x, y, w) => rs3(V[0] + x, V[1] + y * co + w * s, z0 - y * s + w * co);   // x lungo u, y lungo l'altro asse del piatto, w lungo l'asse
    const pt = (rho, phi, off = 0) => at(rho * Math.cos(phi), rho * Math.sin(phi), dp * rho * rho / (Rd * Rd) + off);
    const nin = (rho, phi) => { const k = 2 * dp * rho / (Rd * Rd), x = Math.cos(phi), y = Math.sin(phi); return rsNorm(-k * x, s - k * y * co, co + k * y * s); };   // normale verso dentro la conca
    const f = Rd * Rd / (4 * dp), F = at(0, 0, f * (o.feed || 0.92)), axisIn = rsFacing(rsNorm(0, s, co));
    const ins = [], out = [], seen = [];
    for (let i = 0; i < NR; i++) { seen.push([]); for (let j = 0; j < NS; j++) {
      const r0 = Rd * i / NR, r1 = Rd * (i + 1) / NR, p0 = j / NS * Math.PI * 2, p1 = (j + 1) / NS * Math.PI * 2;
      const n = nin((r0 + r1) / 2, (p0 + p1) / 2), inside = rsFacing(n);
      const P = i ? [pt(r0, p0), pt(r1, p0), pt(r1, p1), pt(r0, p1)] : [pt(0, 0), pt(r1, p0), pt(r1, p1)];
      seen[i].push(inside);
      (inside ? ins : out).push({ P, n: inside ? n : [-n[0], -n[1], -n[2]], i, j });
    } }
    // mozzo e puntoni dietro il piatto: davanti alla struttura se lì si vede il dietro, altrimenti nascosti dal piatto
    const hub = () => { if (lite) return; const H0 = at(0, 0, -0.24), H1 = at(0, 0, -0.01); rsSeg(c, H0, H1, '#7d8690', 3.4); rsSeg(c, H0, H1, '#a9b2bb', 1.6); };
    const back = front => { if (lite) return; for (let k = 0; k < 4; k++) { const phi = Math.PI / 4 + k * Math.PI / 2, i = Math.floor(NR * 0.5), j = Math.floor(phi / (Math.PI * 2) * NS);
      if (!seen[i][j] !== front) continue; rsSeg(c, at(0, 0, -0.22), pt(Rd * 0.55, phi, -0.015), '#6f7882', 0.8); } };
    if (axisIn) hub();
    back(false);
    for (const q of ins) rsPoly(c, q.P, rsLit(o.inCol || '#f1f3f5', q.n, 0.8));
    if (DETAIL && !lite) {   // giunti dei pannelli
      for (const q of ins) { if (q.i) rsSeg(c, q.P[0], q.P[1], '#aab3bc', 0.3, 0.55); if (q.i === 2 || q.i === 4) rsSeg(c, q.P[0], q.P[3], '#aab3bc', 0.3, 0.5); }
    }
    // puntoni del ricevitore e specchietto nel fuoco
    const legs = lite ? [0, 1, 2] : [0, 1, 2, 3];
    for (const k of legs) rsSeg(c, pt(Rd * 0.97, Math.PI / 4 + k * Math.PI * 2 / legs.length), F, '#7d8690', lite ? 0.5 : 0.75);
    const sub = []; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, rr = Rd * (lite ? 0.12 : 0.1); sub.push(at(Math.cos(a) * rr, Math.sin(a) * rr, f * (o.feed || 0.92))); }
    rsPoly(c, sub, axisIn ? '#8d96a0' : '#dfe4e9', '#5f6871');
    if (!lite) { const tip = at(0, 0, f * 0.92 + 0.07); rsSeg(c, F, tip, '#5f6871', 1.1); c.fillStyle = '#e0453a'; c.beginPath(); c.arc(tip[3], tip[4], 0.9, 0, Math.PI * 2); c.fill(); }
    for (const q of out) rsPoly(c, q.P, rsLit(o.outCol || '#9aa4ae', q.n, 1.2));
    if (DETAIL) for (const q of out) {   // costole dietro
      if (q.i && q.j % (lite ? 3 : 2) === 0) rsSeg(c, q.P[0], q.P[1], '#5f6973', 0.5, 0.9);
      if (!lite && (q.i === 1 || q.i === 3)) rsSeg(c, q.P[1], q.P[2], '#5f6973', 0.45, 0.85);
    }
    back(true);
    if (!axisIn) hub();
    // bordo: si vede sempre tutto
    c.strokeStyle = '#ffffff'; c.lineWidth = lite ? 0.5 : 0.7; c.beginPath();
    for (let j = 0; j <= NS; j++) { const p = pt(Rd, j / NS * Math.PI * 2); j ? c.lineTo(p[3], p[4]) : c.moveTo(p[3], p[4]); }
    c.stroke();
  } };
}
// ombra a terra di una parabola (da mettere prima dei pezzi)
function rsDishShadow(c, ax, ay, base, r, V, th, Rd, dp, al = 0.16) {
  const s = Math.sin(th), co = Math.cos(th), pts = [];
  for (let j = 0; j < 20; j++) { const a = j / 20 * Math.PI * 2; pts.push([V[0] + Math.cos(a) * Rd + 0.1, V[1] + Math.sin(a) * Rd * co + dp * s + 0.1]); }
  groundPoly(c, ax, ay, base, r, pts, 'rgba(20,30,20,' + al + ')');
}

// ============ Radiotelescopio 3x3 ============
// al centro, un po' indietro, la grande parabola bianca inclinata verso il davanti: basamento di cemento, torre bianca
// con la fascia blu, ralla, forcella, la conca a pannelli con i quattro puntoni e lo specchietto nel fuoco (da dietro
// si vede la struttura con le costole); davanti a sinistra la sala di controllo con le parabole piccole sul tetto, a
// destra la cabina dei ricevitori e il parcheggio; negli angoli dietro un'antenna di controllo e il palo del meteo;
// intorno la rete del silenzio radio
const RS_TEL = { V: [1.5, 1.18, 31], th: 0.52, rd: 1.08, dp: 0.3 };   // vertice della parabola (u, v, quota px), inclinazione, raggio e profondità
function drawRadioTelescope(c, ax, ay, base, r, on) { withRotSize(3, () => drawRadioTelescope3(c, ax, ay, base, r, on)); }
function drawRadioTelescope3(c, ax, ay, base, r, on) {
  agSet(c, ax, ay, base, r);
  const V = RS_TEL.V, TH = RS_TEL.th, RD = RS_TEL.rd, DP = RS_TEL.dp, PU = V[0], PV = V[1];
  const G = { l: '#8fbfd6', r: '#5f90aa', hl: '#aad3e4', hr: '#76a6bd' };
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 2.97], r, '#5ead49');
  groundPoly(c, ax, ay, base, r, ellipsePts(PU, PV, 0.66, 0.66, 28), '#cfc9ba', '#b3ad9f');          // piazzola di ghiaia
  groundRect(c, ax, ay, base, [1.36, 1.78, 1.64, 2.97], r, '#bdb7a8');                                // strada di servizio
  groundRect(c, ax, ay, base, [0.16, 1.96, 1.36, 2.72], r, '#d6d1c4');                                // piazzale della sala di controllo
  groundRect(c, ax, ay, base, [1.64, 2.0, 2.86, 2.94], r, '#8d9096');                                 // parcheggio e cabina
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[1.5, 1.82], [1.5, 2.95]], 'rgba(255,255,255,0.5)', 0.5);
    for (const u of [1.98, 2.3, 2.62]) groundLine(c, ax, ay, base, r, [[u, 2.5], [u, 2.92]], 'rgba(255,255,255,0.85)', 0.6);
    groundLine(c, ax, ay, base, r, [[2.2, 2.08], [2.2, 1.9], [1.9, 1.5]], '#5a5f67', 0.9);            // canalina dei cavi verso la torre
    groundPoly(c, ax, ay, base, r, ellipsePts(PU, PV, 0.5, 0.5, 24), 'rgba(0,0,0,0)', 'rgba(120,112,98,0.5)');
  }
  rsDishShadow(c, ax, ay, base, r, V, TH, RD, DP);
  const CB = [0.24, 2.04, 1.1, 2.6], RX = [1.86, 2.06, 2.5, 2.36];
  const F = pgFence([[[0.06, 0.06], [2.94, 0.06]], [[0.06, 0.06], [0.06, 2.94]], [[2.94, 0.06], [2.94, 2.94]], [[0.06, 2.94], [1.3, 2.94]], [[1.7, 2.94], [2.94, 2.94]]], 3, 3, 4);
  F.back();
  drawParts2(c, ax, ay, base, r, [
    // la parabola sul suo sostegno
    { group: [
      { box: [PU - 0.44, PV - 0.44, PU + 0.44, PV + 0.44], h: 1.6, cyl: true, col: { l: '#d3d0c7', r: '#aeaba2', t: '#c4c1b8' } },
      { box: [PU - 0.21, PV - 0.21, PU + 0.21, PV + 0.21], z: 1.6, h: 20, cyl: true, col: { l: '#f6f5f1', r: '#cfd2d6', t: '#e4e6e8', band: [0.82, 0.9], bandColor: RS_BLUE }, after() {
        if (!DETAIL) return; const p = agP(PU, PV, 1.6), rr = 0.21 * TW * 0.7071;   // porta e scaletta sul davanti della torre
        c.fillStyle = '#5d6670'; c.fillRect(p[0] - 1.3, p[1] + rr * 0.5 - 6.2, 2.6, 6); c.fillStyle = '#8fbfd6'; c.fillRect(p[0] - 0.8, p[1] + rr * 0.5 - 5.6, 1.6, 1.6);
        c.strokeStyle = '#8a9199'; c.lineWidth = 0.35; c.beginPath(); for (const dx of [rr * 0.62, rr * 0.62 + 1.2]) { c.moveTo(p[0] + dx, p[1] + rr * 0.3); c.lineTo(p[0] + dx, p[1] + rr * 0.3 - 19); }
        for (let y = 1; y < 19; y += 1.5) { c.moveTo(p[0] + rr * 0.62, p[1] + rr * 0.3 - y); c.lineTo(p[0] + rr * 0.62 + 1.2, p[1] + rr * 0.3 - y); } c.stroke();
      } },
      { box: [PU - 0.27, PV - 0.27, PU + 0.27, PV + 0.27], z: 21.6, h: 2.4, cyl: true, col: { l: '#aab2ba', r: '#7f8891', t: '#949da6' } },   // ralla
      { box: [PU - 0.3, PV - 0.16, PU + 0.3, PV + 0.16], z: 24, h: 3.6, col: hflat('#dfe3e7', '#b3bac1', '#cdd2d7'), after() {   // forcella, con i perni dell'elevazione sui fianchi
        if (DETAIL) for (const f of ['+u', '-u']) if (sbSeen(f)) { const p = agFacePt(f, [PU - 0.3, PV - 0.16, PU + 0.3, PV + 0.16], PV, 25.8); c.fillStyle = '#5f6871'; c.beginPath(); c.arc(p[0], p[1], 1.2, 0, Math.PI * 2); c.fill(); c.fillStyle = RS_BLUE; c.beginPath(); c.arc(p[0], p[1], 0.6, 0, Math.PI * 2); c.fill(); }
      } },
      rsDish(V, TH, RD, DP),
    ] },
    // sala di controllo: bianca con la fascia blu, la vetrata della sala, le parabole piccole e l'antenna sul tetto
    { group: [
      { box: CB, h: 9, col: RS_WHITE, doors: [
        { face: '+v', a: 0.32, b: 0.7, z0: 2.6, z1: 6.6, color: G.l, paint: ofGlass(G) }, { face: '+v', a: 0.82, b: 0.98, z1: 7, color: '#5d6670', door: true, lamp: false },
        { face: '+u', a: 2.12, b: 2.5, z0: 2.6, z1: 6.6, color: G.l, paint: ofGlass(G) },
        { face: '-u', a: 2.14, b: 2.3, z0: 3, z1: 6.4, color: G.l }, { face: '-u', a: 2.36, b: 2.52, z0: 3, z1: 6.4, color: G.l },
        { face: '-v', a: 0.34, b: 0.58, z0: 3, z1: 6.4, color: '#6f757d', paint: heLouvre('#8a9098') }, { face: '-v', a: 0.72, b: 0.98, z0: 3, z1: 6.4, color: G.l },
      ], after(bx, top) { pgBand(CB, 7.4, 8.5, RS_BLUE); agFlatRoof(CB, top, '#a3a9af', '#f4f6f8'); } },
      heDish(0.42, 2.2, 9), heDish(0.62, 2.44, 9),
      ofHvac([0.76, 2.12, 1.02, 2.32], 9, 2.6),
      { box: [0.3, 2.44, 0.36, 2.5], z: 9, h: 10, draw() { const p = agP(0.33, 2.47, 9); enLn(p, [p[0], p[1] - 10], '#6b727a', 0.6); if (DETAIL) for (const y of [4, 6.5, 9]) enLn([p[0] - 1.4, p[1] - y], [p[0] + 1.4, p[1] - y], '#6b727a', 0.4); } },
    ] },
    // cabina dei ricevitori: container blu con le lamelle e la ventola
    { box: RX, h: 6.4, col: hflat('#3f6fb8', '#2f5591', '#4a7bc6'), doors: [
      { face: '+v', a: 1.92, b: 2.06, z1: 5.4, color: '#27477a', door: true, lamp: false }, { face: '+v', a: 2.16, b: 2.42, z0: 2, z1: 4.8, color: '#6f757d', paint: heLouvre('#8a9098') },
      { face: '+u', a: 2.12, b: 2.3, z0: 2, z1: 4.8, color: '#6f757d', paint: heLouvre('#8a9098') }, { face: '-v', a: 1.96, b: 2.4, z0: 2, z1: 4.8, color: '#6f757d', paint: heLouvre('#8a9098') },
      { face: '-u', a: 2.12, b: 2.3, z0: 2, z1: 4.8, color: '#6f757d', paint: heLouvre('#8a9098') },
    ], after(bx, top) { if (DETAIL) agRibs(RX, 0.6, 6, 0.08, '#27477a', 0.25); pgFan(2.3, 2.21, 6.5, 0.07, 0.5); } },
    // antenna di controllo: parabola piccola sul palo, girata come la grande
    { group: [
      { box: [0.32, 1.26, 0.4, 1.34], h: 9, cyl: true, col: { l: '#d6dadd', r: '#a9afb5', t: '#c0c5ca' } },   // a sinistra, a metà: da nessun lato davanti alla torre
      rsDish([0.36, 1.3, 10], 0.6, 0.3, 0.09, { lite: true, ns: 14, nr: 3 }),
    ] },
    // palo del meteo
    { box: [2.6, 0.34, 2.68, 0.42], h: 13, draw() {
      const p = agP(2.64, 0.38, 0); enLn(p, [p[0], p[1] - 13], '#6b727a', 0.7); enLn([p[0] - 2.2, p[1] - 11.4], [p[0] + 2.2, p[1] - 11.4], '#6b727a', 0.5);
      for (const dx of [-2.2, 2.2]) { c.fillStyle = '#eef1f4'; c.beginPath(); c.arc(p[0] + dx, p[1] - 11.4, 0.8, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#e0453a'; c.fillRect(p[0] - 0.5, p[1] - 14, 1, 1);
      c.fillStyle = '#f4f6f8'; c.fillRect(p[0] - 1.2, p[1] - 6.4, 2.4, 2.2); if (DETAIL) { c.fillStyle = '#9aa1a9'; for (let k = 0; k < 3; k++) c.fillRect(p[0] - 1.2, p[1] - 6.2 + k * 0.7, 2.4, 0.25); }
    } },
    agVehicle('car', 2.14, 2.72, true), agVehicle('car', 2.46, 2.72, true),
    svBush(0.2, 0.2, 0.06), svBush(2.8, 1.2, 0.06), svBush(0.2, 0.7, 0.06), svBush(2.8, 2.8, 0.05),
    svLamp(1.3, 2.86, 11),
  ]);
  F.front();
}

// ============ Centro di ricerca geologica 3x2 ============
// il corpo a due piani: sotto è rivestito a strati di roccia (ardesia, terra rossa, ocra, sabbia: si capisce subito che
// cosa studiano), sopra è bianco con le finestre a nastro e la fascia color terracotta con la scritta GEO e il
// martello da geologo; davanti l'atrio di vetro; dietro a sinistra il cantiere di prova con la torre di perforazione
// (la taglia mobile sale e scende quando il centro lavora), la vasca dei fanghi e la rastrelliera delle aste; davanti
// a sinistra il giardino delle rocce con i cristalli; sulla piazza la scultura della Terra tagliata a spicchio con gli
// strati fino al nucleo; a destra il parcheggio dei fuoristrada e, nell'angolo dietro, la stazione sismica
const RS_TERRA = '#b5562f', RS_TERRA_D = '#8f4324';

// rivestimento a strati di roccia (paint di una voce di doors): dal basso ardesia, terra rossa, ruggine, ocra, sabbia
function rsStrata(seed = 0) {
  const L = [['#5d5148', 0], ['#8a4f33', 0.2], ['#b5653a', 0.38], ['#d6a24a', 0.58], ['#e6cf96', 0.79]];
  const N = 16, wav = (k, t) => L[k][1] + Math.sin(t * 9 + k * 1.7 + seed) * 0.04 + Math.sin(t * 23 + k * 0.9 + seed * 2) * 0.016;
  return (c, P, q) => {
    sbFill(c, q, L[0][0]);
    for (let k = 1; k < L.length; k++) { const pts = []; for (let i = 0; i <= N; i++) pts.push(P(i / N, wav(k, i / N))); pts.push(P(1, 1), P(0, 1)); sbFill(c, pts, L[k][0]); }
    if (!DETAIL) return;
    for (let k = 1; k < L.length; k++) for (let i = 0; i < N; i++) aline(c, P(i / N, wav(k, i / N)), P((i + 1) / N, wav(k, (i + 1) / N)), 'rgba(60,40,25,0.4)', 1, 0.3);
    for (let i = 0; i < 9; i++) { const t = (i * 0.37 + seed * 0.13 + 0.07) % 1, z = 0.06 + ((i * 0.29 + seed) % 1) * 0.5; aline(c, P(t, z), P(Math.min(1, t + 0.05), z + 0.012), 'rgba(40,30,22,0.5)', 1, 0.35); }   // sassi e venature
  };
}
// martello da geologo e piccone incrociati, dipinti su una faccia (k = grandezza)
function rsHammer(f, B, t, z, k = 1, col = '#ffffff') {
  if (!DETAIL || !sbSeen(f)) return;
  const K = 1 / (TW * 0.559), P = (dx, dz) => agFacePt(f, B, t + dx * k * K, z + dz * k);
  enLn(P(-1.5, -1.5), P(1.3, 1.3), col, 0.7 * k); enLn(P(1.5, -1.5), P(-1.3, 1.3), col, 0.7 * k);
  sbFill(R_C, [P(0.7, 1.9), P(2.1, 0.9), P(1.7, 0.5), P(0.6, 1.2)], col);                         // testa del martello
  sbFill(R_C, [P(-2.3, 1.0), P(-1.1, 1.9), P(-0.3, 1.5), P(-1.2, 0.9)], col);                      // punta del piccone
}
// masso con i cristalli in cima (giardino delle rocce): k = grandezza, cry = colore dei cristalli
function rsRock(u, v, k, cry, seed = 0) {
  return { box: [u - 0.07 * k, v - 0.07 * k, u + 0.07 * k, v + 0.07 * k], h: 5 * k, draw() {
    const c = R_C, p = agP(u, v, 0), S = 2.5 * k;
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0] + 0.5, p[1] + 0.5, S * 1.25, S * 0.55, 0, 0, Math.PI * 2); c.fill();
    const pts = [[-1.15, 0.1], [-0.95, -0.85], [-0.35, -1.5], [0.4, -1.65], [1.0, -1.05], [1.2, 0.05], [0.55, 0.42], [-0.5, 0.45]].map(([x, y], i) => [p[0] + (x + Math.sin(seed + i * 2.1) * 0.1) * S, p[1] + (y + Math.cos(seed + i * 1.3) * 0.08) * S]);
    sbFill(c, pts, '#8d877c');
    sbFill(c, [pts[0], pts[1], pts[2], pts[3], [p[0] + 0.05 * S, p[1] - 0.5 * S], pts[7]], '#a9a398');   // lato in luce
    sbFill(c, [pts[2], pts[3], pts[4], [p[0] + 0.05 * S, p[1] - 0.5 * S]], '#c2bcb0');
    if (DETAIL) { c.strokeStyle = 'rgba(60,56,50,0.5)'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(pts[3][0], pts[3][1]); c.lineTo(p[0] + 0.05 * S, p[1] - 0.5 * S); c.lineTo(pts[6][0], pts[6][1]); c.stroke(); }
    for (let i = 0; i < 3; i++) {   // cristalli
      const x = p[0] + (-0.5 + i * 0.5) * S * 0.8, y = p[1] - (1.25 + (i === 1 ? 0.25 : 0)) * S, hh = (1.1 + (i === 1 ? 0.5 : 0)) * k, w = 0.55 * k;
      sbFill(c, [[x - w, y + hh * 0.9], [x, y - hh], [x + w, y + hh * 0.9]], cry);
      sbFill(c, [[x - w, y + hh * 0.9], [x, y - hh], [x, y + hh * 0.9]], shadeC(cry, 0.3));
    }
    if (DETAIL) { c.fillStyle = '#f4f1e8'; c.fillRect(p[0] - 1.2, p[1] + S * 0.5, 2.4, 1.1); c.fillStyle = '#6b6258'; c.fillRect(p[0] - 0.8, p[1] + S * 0.5 + 0.4, 1.6, 0.3); }   // cartellino
  } };
}
// scultura della Terra con uno spicchio tagliato: si vedono la crosta, il mantello e il nucleo
function rsEarth(u, v, R = 4.4) {
  return { box: [u - 0.11, v - 0.11, u + 0.11, v + 0.11], h: 16, draw() {
    const c = R_C, p = agP(u, v, 0), cx = p[0], cy = p[1] - 2.6 - R;
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.beginPath(); c.ellipse(cx, p[1] + 0.4, 5, 2.4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#b9b3a4'; c.beginPath(); c.ellipse(cx, p[1], 4.2, 2.1, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#d9d4c7'; c.beginPath(); c.ellipse(cx, p[1] - 1.3, 3.4, 1.7, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#8f8a80'; c.fillRect(cx - 0.9, p[1] - 3.2, 1.8, 2.2);
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
    const g = c.createRadialGradient(cx - R * 0.4, cy - R * 0.45, 0.5, cx, cy, R * 1.15); g.addColorStop(0, '#6fb2ee'); g.addColorStop(1, '#2a5fae');
    c.fillStyle = g; c.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    c.fillStyle = '#5aa84a';   // continenti
    for (const [x, y, rx, ry, a] of [[-0.45, -0.2, 0.42, 0.3, 0.5], [-0.25, 0.5, 0.3, 0.38, -0.3], [0.2, 0.75, 0.3, 0.16, 0.2], [-0.8, 0.25, 0.16, 0.3, 0]]) { c.beginPath(); c.ellipse(cx + x * R, cy + y * R, rx * R, ry * R, a, 0, Math.PI * 2); c.fill(); }
    c.restore();
    // lo spicchio tagliato (in alto a destra): crosta, mantello, nucleo esterno, nucleo
    const a0 = -Math.PI * 0.52, a1 = Math.PI * 0.06;
    for (const [k, col] of [[1, '#6b4a33'], [0.9, '#d9532a'], [0.6, '#f08a2e'], [0.36, '#f7c648'], [0.16, '#fff3b0']]) { c.fillStyle = col; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R * k, a0, a1); c.closePath(); c.fill(); }
    if (DETAIL) { c.strokeStyle = 'rgba(40,25,15,0.55)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R); c.lineTo(cx, cy); c.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.ellipse(cx - R * 0.42, cy - R * 0.5, R * 0.22, R * 0.14, -0.6, 0, Math.PI * 2); c.fill(); }
  } };
}
// torre di perforazione: traliccio rosso con i traversi chiari, la corona in cima, l'asta al centro e la taglia mobile
// gialla (sale e scende quando si lavora); le facce lontane prima, poi asta e taglia, poi le facce che si vedono
function rsDerrick(cu, cv, hf, H, z0, on) {
  return { box: [cu - hf, cv - hf, cu + hf, cv + hf], z: z0, h: H, draw() {
    const c = R_C, tf = hf * 0.28, LV = 5;
    if (on && DETAIL) animSeen = true;
    const corner = (i, t) => { const s = hf + (tf - hf) * t, sx = i === 0 || i === 3 ? -1 : 1, sy = i < 2 ? -1 : 1; return agP(cu + sx * s, cv + sy * s, z0 + H * t); };   // 0: -u-v, 1: +u-v, 2: +u+v, 3: -u+v
    const faces = [['-v', 0, 1], ['+u', 1, 2], ['+v', 2, 3], ['-u', 3, 0]];
    const face = ([f, a, b], near) => {
      const leg = near ? '#c8452f' : '#8f3324', gir = near ? '#e6e1d5' : '#a9a498', w = near ? 0.8 : 0.6;
      for (let l = 0; l < LV; l++) { const t0 = l / LV, t1 = (l + 1) / LV; enLn(corner(a, t0), corner(b, t1), gir, 0.35, near ? 0.95 : 0.6); enLn(corner(b, t0), corner(a, t1), gir, 0.35, near ? 0.95 : 0.6); enLn(corner(a, t1), corner(b, t1), gir, 0.45); }
      enLn(corner(a, 0), corner(a, 1), leg, w); enLn(corner(b, 0), corner(b, 1), leg, w);
    };
    for (const F of faces) if (!sbSeen(F[0])) face(F, false);
    // asta di perforazione e taglia mobile
    const b0 = agP(cu, cv, z0), top = agP(cu, cv, z0 + H), zb = z0 + H * (on ? 0.5 + 0.26 * Math.sin(animT * 0.9) : 0.62), blk = agP(cu, cv, zb);
    enLn(b0, blk, '#6b727a', 0.9); enLn(blk, top, '#3a3f47', 0.35);
    c.fillStyle = '#e8b23a'; c.fillRect(blk[0] - 1.3, blk[1] - 1.6, 2.6, 2.6); c.fillStyle = '#c48f22'; c.fillRect(blk[0] - 1.3, blk[1] + 0.2, 2.6, 0.8);
    c.fillStyle = '#4a4f57'; c.beginPath(); c.ellipse(b0[0], b0[1], 2.2, 1.1, 0, 0, Math.PI * 2); c.fill();   // tavola rotante
    for (const F of faces) if (sbSeen(F[0])) face(F, true);
    oilPrism(cu - tf - 0.02, cv - tf - 0.02, cu + tf + 0.02, cv + tf + 0.02, z0 + H, z0 + H + 2, '#c8452f');   // corona
    const q = agP(cu, cv, z0 + H + 2); c.fillStyle = '#e0453a'; c.fillRect(q[0] - 0.5, q[1] - 1.6, 1, 1.2);
  } };
}
function drawGeoCenter(c, ax, ay, base, r, on) { withRotRect(3, 2, () => drawGeoCenter32(c, ax, ay, base, r, on)); }
function drawGeoCenter32(c, ax, ay, base, r, on) {
  agSet(c, ax, ay, base, r);
  const G = { l: '#8fbfd6', r: '#5f90aa', hl: '#aad3e4', hr: '#76a6bd' };
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#5ead49');
  groundRect(c, ax, ay, base, [0.92, 0.24, 2.9, 1.2], r, '#cfcabd');                                   // sotto il corpo
  groundRect(c, ax, ay, base, [0.94, 1.2, 2.94, 1.95], r, '#ddd8cc');                                  // piazza
  groundRect(c, ax, ay, base, [0.08, 0.1, 0.9, 0.98], r, '#b9b09a');                                   // cantiere di prova (terra battuta)
  groundRect(c, ax, ay, base, [2.26, 1.42, 2.93, 1.94], r, '#7d8187');                                 // parcheggio
  groundPoly(c, ax, ay, base, r, ellipsePts(0.5, 1.52, 0.44, 0.42, 22, 0.05), '#d3ccb8', '#a9a08a');   // ghiaia del giardino delle rocce
  if (DETAIL) {
    for (let k = 1; k < 8; k++) groundLine(c, ax, ay, base, r, [[0.94, 1.2 + k * 0.095], [2.24, 1.2 + k * 0.095]], 'rgba(150,140,120,0.26)', 0.45);
    for (const u of [2.28, 2.6, 2.92]) groundLine(c, ax, ay, base, r, [[u, 1.46], [u, 1.93]], 'rgba(255,255,255,0.85)', 0.6);
    for (let k = 0; k < 7; k++) groundLine(c, ax, ay, base, r, [[0.14 + k * 0.11, 0.9], [0.2 + k * 0.11, 0.96]], 'rgba(110,98,78,0.5)', 0.5);   // tracce dei mezzi
  }
  const MB = [0.96, 0.3, 2.86, 1.14], AB = [1.26, 1.14, 1.86, 1.42], HS = 8, HG = 8.5, TOP = HS + HG;
  const strata = OF_ALL.map((f, i) => { const [a, b] = agFaceSpan(f, MB); return { face: f, a, b, z0: 0, z1: HS, color: '#b5653a', paint: rsStrata(i * 1.9), over: true }; });
  const win = (f, a, b) => ({ face: f, a, b, z0: 2.4, z1: 6.2, color: G.l, paint: ofGlass(G), over: true });
  const ribbon = OF_ALL.map(f => { const [a, b] = agFaceSpan(f, MB); return { face: f, a: a + 0.06, b: b - 0.06, z0: 1.4, z1: 5.4, color: G.l, paint: ofGlass(G) }; });
  drawParts2(c, ax, ay, base, r, [
    // cantiere di prova: basamento d'acciaio, torre di perforazione, vasca dei fanghi con la pompa, rastrelliera delle aste
    { group: [
      { box: [0.2, 0.2, 0.68, 0.62], h: 1.6, col: hflat('#8f98a2', '#6f7882', '#a3acb5') },
      rsDerrick(0.44, 0.41, 0.15, 30, 1.6, on),
    ] },
    { box: [0.72, 0.18, 0.88, 0.46], h: 4.2, col: hflat('#5f6871', '#4a525a', '#3d342a'), after(bx, top) { if (DETAIL) { const p = agP(0.8, 0.32, 4.3); c.fillStyle = '#7a5f3e'; c.beginPath(); c.ellipse(p[0], p[1], 2.3, 1.2, 0, 0, Math.PI * 2); c.fill(); } } },
    { box: [0.14, 0.7, 0.62, 0.86], h: 2.4, draw() {   // aste di perforazione sulla rastrelliera
      for (const u of [0.19, 0.38, 0.57]) enLn(agP(u, 0.78, 0), agP(u, 0.78, 1.6), '#5f6871', 0.7);
      for (let k = 0; k < 4; k++) { const v = 0.72 + k * 0.04, a = agP(0.15, v, 1.8 + (k & 1) * 0.5), b = agP(0.61, v, 1.8 + (k & 1) * 0.5); enLn(a, b, '#4f575f', 1.5); enLn([a[0], a[1] - 0.35], [b[0], b[1] - 0.35], '#aeb6be', 0.5); }
    } },
    agVehicle('car', 0.78, 0.72, true, '#d9822b', 0.19),   // fuori dai riquadri del basamento, della vasca e della rastrelliera
    // corpo: sotto gli strati di roccia, sopra il piano bianco con le finestre a nastro e la fascia con la scritta
    { group: [
      { box: MB, h: HS, col: { l: '#b5653a', r: '#8a4f33', t: '#9aa1a9', plain: true }, doors: [
        ...strata,
        win('+v', 1.02, 1.2), win('+v', 1.94, 2.3), win('+v', 2.4, 2.76),
        win('-v', 1.06, 1.5), { face: '-v', a: 1.62, b: 1.8, z1: 6.8, color: '#5d6670', door: true, lamp: false, over: true }, win('-v', 1.94, 2.38), win('-v', 2.46, 2.76),
        win('+u', 0.4, 0.74), win('+u', 0.82, 1.06), win('-u', 0.4, 0.62), { face: '-u', a: 0.78, b: 0.98, z0: 0, z1: 7, color: '#8f969e', paint: heRoller('#aab1b9', '#7d848c'), over: true },
      ] },
      { box: MB, z: HS, h: HG, col: RS_WHITE, doors: ribbon, after(bx, top) {
        ofMullions(MB, HS + 1.4, HS + 5.4, 0.19);
        ofBands(MB, [[HS + 6.2, TOP]], RS_TERRA, RS_TERRA_D);
        for (const f of ['+v', '-v']) { lsLetters(f, MB, f === '+v' ? 2.14 : 1.46, f === '+v' ? 2.44 : 1.76, TOP - 1.15, 1.7, 'GEO', '#ffffff'); rsHammer(f, MB, f === '+v' ? 2.02 : 1.9, TOP - 1.15, 0.55); }
        for (const f of ['+u', '-u']) rsHammer(f, MB, 0.72, TOP - 1.15, 0.55);
        agFlatRoof(MB, top, '#9aa1a9', '#eef1f3');
        hSolar(1.08, 0.42, 1.86, 1.02, TOP + 0.5);
      } },
      ofHvac([2.02, 0.42, 2.44, 0.7], TOP, 3),
      heDish(2.6, 0.52, TOP),
      // antenna della rete sismica
      { box: [2.62, 0.94, 2.7, 1.02], z: TOP, h: 11, draw() {
        const p = agP(2.66, 0.98, TOP); enLn(p, [p[0], p[1] - 10.5], '#6b727a', 0.7);
        if (DETAIL) for (const y of [5, 7.4, 9.6]) enLn([p[0] - 1.6, p[1] - y], [p[0] + 1.6, p[1] - y], '#6b727a', 0.4);
        c.fillStyle = '#e0453a'; c.fillRect(p[0] - 0.5, p[1] - 11.6, 1, 1);
      } },
    ] },
    // atrio di vetro con la pensilina color terracotta
    { box: AB, h: 11, col: { l: G.l, r: G.r, t: '#8f979e', plain: true }, doors: [
      { face: '+v', a: 1.29, b: 1.83, z0: 0.5, z1: 9.4, color: '#2c3a42', paint: ofLobby(RS_TERRA) },
      { face: '+v', a: 1.46, b: 1.66, z0: 0, z1: 7.4, color: '#a9d6ec', slide: true, over: true },
      { face: '+u', a: 1.17, b: 1.39, z0: 0.5, z1: 9.4, color: G.l, paint: ofGlass(G) }, { face: '-u', a: 1.17, b: 1.39, z0: 0.5, z1: 9.4, color: G.l, paint: ofGlass(G) },
    ], after(bx, top) { ofBands(AB, [[9.6, 11]], '#f4f6f8', '#d3d9de'); agFlatRoof(AB, top, '#a9b0b8', '#f4f6f8'); } },
    ofCanopy(1.32, 1.42, 1.8, 1.6, 8.8, RS_TERRA),
    // giardino delle rocce
    // giardino delle rocce, con la scultura della Terra in mezzo (a sinistra: da nessun lato davanti all'entrata)
    rsRock(0.2, 1.5, 1.1, '#9b6fd6', 1), rsRock(0.84, 1.52, 0.95, '#f2c230', 2), rsRock(0.3, 1.82, 1.0, '#3fb37a', 3), rsRock(0.7, 1.84, 0.85, '#f4f6f8', 4),
    rsEarth(0.62, 1.2),   // qui da dietro resta nascosta dal corpo (più in là spuntava sopra il tetto come un ornamento)
    // stazione sismica: casetta bianca con il pannello solare e l'antenna
    { group: [
      { box: [2.62, 0.08, 2.84, 0.22], h: 3.4, col: RS_WHITE, doors: [{ face: '+v', a: 2.68, b: 2.78, z1: 2.8, color: '#5d6670' }, { face: '-u', a: 0.1, b: 0.2, z0: 0.8, z1: 2.6, color: '#6f757d', paint: heLouvre('#8a9098') }] },
      { box: [2.64, 0.1, 2.8, 0.2], z: 3.4, h: 0.6, col: hflat('#2c4a7a', '#223a61', '#345a94') },
      { box: [2.8, 0.13, 2.84, 0.17], z: 3.4, h: 6, draw() { const p = agP(2.82, 0.15, 3.4); enLn(p, [p[0], p[1] - 6.5], '#4a4f57', 0.6); R_C.fillStyle = '#e0453a'; R_C.fillRect(p[0] - 0.5, p[1] - 7.4, 1, 1); } },
    ] },
    agVehicle('car', 2.44, 1.7, true), agVehicle('car', 2.76, 1.7, true),
    bench(1.06, 1.84, true),
    svBush(2.1, 1.84, 0.055), svBush(1.94, 1.26, 0.05), svBush(0.1, 1.04, 0.05), svBush(2.9, 0.4, 0.05), svBush(1.4, 0.14, 0.05), svBush(2.1, 0.14, 0.05),
    svLamp(2.2, 1.3, 13), svLamp(1.0, 1.26, 12),
    parkBin(1.22, 1.9),
  ]);
}

// ============ Acceleratore di particelle 6x6 ============
// il grande anello (una ciambella larga quasi cinque tile: muro chiaro con la fascia blu, tetto di lamiera a botte con
// la striscia di vetro in cima, dove di notte e quando lavora si vedono correre i due fasci in senso opposto); lungo
// l'anello quattro sale più alte: il grande rivelatore blu a sinistra (lì i fasci si scontrano), quello arancione
// dietro, la sala di vetro davanti all'entrata e l'iniezione a destra. Nel cortile il centro di controllo tondo con
// la cupola al centro del simbolo dell'atomo disegnato a terra. Davanti il centro visitatori con l'atomo sull'insegna
// e il globo di legno, il parcheggio; a destra l'acceleratore lineare che inietta nell'anello, le celle di
// raffreddamento con le ventole, i serbatoi dell'elio e la cabina elettrica (consuma tantissima corrente).
// L'anello è un pezzo solo disegnato a mano: 72 spicchi ordinati dal più lontano al più vicino insieme al cortile
// e agli alberi degli angoli (dentro il suo riquadro non ci sono altri pezzi: si ordinerebbero male).
const RS_RING = { cu: 2.55, cv: 2.62, ro: 2.4, ri: 1.72, n: 72, hw: 8, hc: 2.4 };
// profilo dello spicchio all'angolo a (gradi): le sale sono spicchi più larghi e più alti
function rsRingProf(a) {
  const R = RS_RING, d = x => Math.abs(((a - x) % 360 + 540) % 360 - 180);
  if (d(180) < 15) return { k: 'A', ri: R.ri - 0.12, ro: R.ro + 0.1, hw: 16, hc: 1.4, wall: '#2f4f8f', roof: '#40609f', band: '#f2c230' };
  if (d(285) < 10) return { k: 'B', ri: R.ri - 0.08, ro: R.ro + 0.09, hw: 13, hc: 1.2, wall: '#e8862e', roof: '#c9ced4', band: '#ffffff' };
  if (d(90) < 10) return { k: 'C', ri: R.ri - 0.06, ro: R.ro + 0.08, hw: 12.5, hc: 1.2, wall: '#8fbfd6', roof: '#c9ced4', band: '#f4f6f8', glass: true };
  if (d(0) < 10) return { k: 'D', ri: R.ri - 0.05, ro: R.ro + 0.07, hw: 11.5, hc: 1, wall: '#8f98a2', roof: '#b3bac1', band: '#e0453a' };
  return { k: '', ri: R.ri, ro: R.ro, hw: R.hw, hc: R.hc, wall: '#e6e9ec', roof: '#cdd2d7', band: RS_BLUE };
}
// simbolo dell'atomo dipinto su una faccia: tre orbite e il nucleo (R in pixel)
function rsAtom(f, B, t, z, R, col, core) {
  if (!sbSeen(f)) return;
  const K = 1 / (TW * 0.559), c = R_C;
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a), pts = [];
    for (let i = 0; i <= 20; i++) { const q = i / 20 * Math.PI * 2, x = Math.cos(q) * R, y = Math.sin(q) * R * 0.36; pts.push(agFacePt(f, B, t + (x * ca - y * sa) * K, z + x * sa + y * ca)); }
    c.strokeStyle = col; c.lineWidth = Math.max(0.35, R * 0.11); c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); }
  const p = agFacePt(f, B, t, z); c.fillStyle = core || col; c.beginPath(); c.arc(p[0], p[1], R * 0.22, 0, Math.PI * 2); c.fill();
}
// tamburo tondo disegnato a mano (centro, raggio in tile, da z0 alto h px)
function rsDrum(c, u, v, rad, z0, h, col) {
  const p0 = agP(u, v, z0), p1 = agP(u, v, z0 + h), rx = rad * TW * 0.7071, ry = rx * TH / TW;
  const g = c.createLinearGradient(p0[0] - rx, 0, p0[0] + rx, 0); g.addColorStop(0, col.l); g.addColorStop(0.55, col.l); g.addColorStop(1, col.r);
  c.fillStyle = g; c.beginPath(); c.moveTo(p1[0] - rx, p1[1]); c.lineTo(p0[0] - rx, p0[1]); c.ellipse(p0[0], p0[1], rx, ry, 0, Math.PI, 0, true); c.lineTo(p1[0] + rx, p1[1]); c.closePath(); c.fill();
  c.fillStyle = col.t; c.beginPath(); c.ellipse(p1[0], p1[1], rx, ry, 0, 0, Math.PI * 2); c.fill();
  return { p0, p1, rx, ry };
}
// l'anello con il cortile e gli alberi degli angoli (un pezzo solo, fermo)
function rsRingPiece(on) {
  const R = RS_RING, half = R.ro + 0.1;   // il riquadro arriva giusto alla sala più larga: gli altri pezzi ne stanno fuori
  return { box: [R.cu - half, R.cv - half, R.cu + half, R.cv + half], h: 11, draw() {
    const c = R_C, N = R.n, da = Math.PI * 2 / N, E = [];
    const P = (rho, a, z) => rs3(R.cu + rho * Math.cos(a), R.cv + rho * Math.sin(a), z / SLOPE_LZ);
    const key = (u, v) => { const q = rotUV(u, v, SB_R); return q[0] + q[1]; };
    const prof = []; for (let i = 0; i < N; i++) prof.push(rsRingProf((i + 0.5) * 360 / N));
    for (let i = 0; i < N; i++) {
      const F = prof[i], a0 = i * da, a1 = a0 + da, am = a0 + da / 2, rm = (F.ri + F.ro) / 2, ca = Math.cos(am), sa = Math.sin(am);
      const prev = prof[(i + N - 1) % N], next = prof[(i + 1) % N];
      E.push({ k: key(R.cu + rm * ca, R.cv + rm * sa), fn() {
        const nOut = rsNorm(ca, sa, 0), nIn = rsNorm(-ca, -sa, 0), sl = (F.hc / SLOPE_LZ) / (F.ro - rm);
        const wall = (rho, n) => {
          rsPoly(c, [P(rho, a0, 0), P(rho, a1, 0), P(rho, a1, F.hw), P(rho, a0, F.hw)], rsLit(F.wall, n, 1.2));
          rsPoly(c, [P(rho, a0, 0), P(rho, a1, 0), P(rho, a1, 1.3), P(rho, a0, 1.3)], rsLit('#aeb3b8', n, 1.2));                         // zoccolo di cemento
          if (F.glass) { for (const [z0, z1] of [[2.2, 5.6], [6.6, 10]]) rsGlass(c, [P(rho, a0 + da * 0.08, z0), P(rho, a1 - da * 0.08, z0), P(rho, a1 - da * 0.08, z1), P(rho, a0 + da * 0.08, z1)], rsLit('#b9e0ee', n, 1.2)); }
          rsPoly(c, [P(rho, a0, F.hw - 3.4), P(rho, a1, F.hw - 3.4), P(rho, a1, F.hw - 1.9), P(rho, a0, F.hw - 1.9)], rsLit(F.band, n, 1.2));   // fascia
          if (DETAIL && !F.k && i % 3 === 1) rsGlass(c, [P(rho, a0 + da * 0.2, 2.2), P(rho, a1 - da * 0.2, 2.2), P(rho, a1 - da * 0.2, 3.9), P(rho, a0 + da * 0.2, 3.9)], rsLit('#8fbfd6', n, 1.2));   // finestrella
          if (DETAIL && F.k === 'A') { const cols = ['#e0453a', '#f2c230', '#3fb37a', '#8fd4ee', '#ffffff', '#f08a2e']; rsPoly(c, [P(rho, a0 + da * 0.15, 3), P(rho, a1 - da * 0.15, 3), P(rho, a1 - da * 0.15, 10.6), P(rho, a0 + da * 0.15, 10.6)], rsLit(cols[i % 6], n, 1), false); }   // il murale del rivelatore: una striscia di colore per spicchio
        };
        if (rsFacing(nIn)) wall(F.ri, nIn);
        if (rsFacing(nOut)) wall(F.ro, nOut);
        const cap = (a, nn, other) => { if (other.k === F.k || !rsFacing(nn)) return; rsPoly(c, [P(F.ri, a, 0), P(F.ri, a, F.hw), P(rm, a, F.hw + F.hc), P(F.ro, a, F.hw), P(F.ro, a, 0)], rsLit(F.wall, nn, 1.2));
          rsPoly(c, [P(F.ri, a, F.hw - 3.4), P(F.ro, a, F.hw - 3.4), P(F.ro, a, F.hw - 1.9), P(F.ri, a, F.hw - 1.9)], rsLit(F.band, nn, 1.2), false); };
        if (F.k) { cap(a0, rsNorm(Math.sin(a0), -Math.cos(a0), 0), prev); cap(a1, rsNorm(-Math.sin(a1), Math.cos(a1), 0), next); }
        // tetto a botte: due falde e la striscia di vetro in cima
        rsPoly(c, [P(F.ri, a0, F.hw), P(F.ri, a1, F.hw), P(rm, a1, F.hw + F.hc), P(rm, a0, F.hw + F.hc)], rsLit(F.roof, rsNorm(-ca * sl, -sa * sl, 1), 1.6));
        rsPoly(c, [P(rm, a0, F.hw + F.hc), P(rm, a1, F.hw + F.hc), P(F.ro, a1, F.hw), P(F.ro, a0, F.hw)], rsLit(F.roof, rsNorm(ca * sl, sa * sl, 1), 1.6));
        const gw = 0.075, gz = F.hw + F.hc * (1 - gw / (F.ro - rm)) + 0.15;
        rsPoly(c, [P(rm - gw, a0, gz), P(rm - gw, a1, gz), P(rm + gw, a1, gz), P(rm + gw, a0, gz)], on ? '#7fdcf6' : '#6fa3bd', false);
        if (DETAIL) {
          if (i % 2 === 0) { rsSeg(c, P(F.ri, a0, F.hw), P(rm - gw, a0, gz), 'rgba(70,80,92,0.35)', 0.3); rsSeg(c, P(rm + gw, a0, gz), P(F.ro, a0, F.hw), 'rgba(70,80,92,0.35)', 0.3); }
          rsSeg(c, P(F.ro, a0, F.hw), P(F.ro, a1, F.hw), 'rgba(255,255,255,0.55)', 0.4); rsSeg(c, P(F.ri, a0, F.hw), P(F.ri, a1, F.hw), 'rgba(255,255,255,0.4)', 0.35);
        }
      } });
    }
    // cortile: il centro di controllo tondo con la fascia di vetro e la cupola blu, l'antenna
    E.push({ k: key(R.cu, R.cv), fn() {
      const d = rsDrum(c, R.cu, R.cv, 0.42, 0, 1.2, { l: '#d3d0c7', r: '#aeaba2', t: '#c4c1b8' });
      const b = rsDrum(c, R.cu, R.cv, 0.34, 1.2, 6.6, { l: '#f4f6f8', r: '#c9d0d7', t: '#dfe3e7' });
      if (DETAIL) { c.fillStyle = '#7fb6cf'; c.beginPath(); c.moveTo(b.p0[0] - b.rx, b.p0[1] - 4.6); c.ellipse(b.p0[0], b.p0[1] - 4.6, b.rx, b.ry, 0, Math.PI, 0, true); c.lineTo(b.p0[0] + b.rx, b.p0[1] - 2.2); c.ellipse(b.p0[0], b.p0[1] - 2.2, b.rx, b.ry, 0, 0, Math.PI, false); c.closePath(); c.fill();
        if (typeof winGlow === 'function') for (let k = 0; k < 8; k++) { const a0 = Math.PI * k / 8, a1 = Math.PI * (k + 1) / 8, x0 = b.p0[0] + Math.cos(a0) * b.rx, y0 = b.p0[1] + Math.sin(a0) * b.ry, x1 = b.p0[0] + Math.cos(a1) * b.rx, y1 = b.p0[1] + Math.sin(a1) * b.ry; winGlow(c, [[x0, y0 - 2.2], [x1, y1 - 2.2], [x1, y1 - 4.6], [x0, y0 - 4.6]]); }
        c.strokeStyle = 'rgba(244,246,248,0.8)'; c.lineWidth = 0.4; c.beginPath(); for (let k = 1; k < 8; k++) { const a = Math.PI * k / 8, x = b.p0[0] + Math.cos(a) * b.rx, y = b.p0[1] + Math.sin(a) * b.ry; c.moveTo(x, y - 2.2); c.lineTo(x, y - 4.6); } c.stroke(); }
      const dp = agP(R.cu, R.cv, 7.8), drx = 0.3 * TW * 0.7071, dry = drx * TH / TW;   // cupola: mezza ellisse sopra la base tonda
      const dg = c.createLinearGradient(dp[0] - drx, 0, dp[0] + drx, 0); dg.addColorStop(0, '#4a7bd0'); dg.addColorStop(0.5, RS_BLUE); dg.addColorStop(1, RS_BLUE_D);
      c.fillStyle = dg; c.beginPath(); c.ellipse(dp[0], dp[1], drx, dry, 0, 0, Math.PI, false); c.ellipse(dp[0], dp[1], drx, 6.2, 0, Math.PI, Math.PI * 2, false); c.closePath(); c.fill();
      if (DETAIL) { c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(dp[0] - drx * 0.38, dp[1] - 3, drx * 0.2, 1.6, -0.3, 0, Math.PI * 2); c.fill(); }
      const t = agP(R.cu, R.cv, 13.6); enLn(t, [t[0], t[1] - 5], '#6b727a', 0.6); c.fillStyle = '#e0453a'; c.fillRect(t[0] - 0.5, t[1] - 6, 1, 1);
    } });
    // alberi negli angoli del riquadro dell'anello (fuori dall'anello, ma dentro il suo riquadro)
    for (const [u, v, sd] of [[0.3, 0.32, 3], [0.62, 0.2, 7], [0.26, 4.86, 11], [4.74, 0.3, 5]]) { const t = partTree(c, SB_X, SB_Y, SB_B, u, v, sd); E.push({ k: key(u, v), fn() { t.draw(rotBox(t.box, SB_R)); } }); }
    E.sort((x, y) => x.k - y.k);
    for (const e of E) e.fn();
  } };
}
// i due fasci che corrono in senso opposto nella striscia di vetro (pezzo piccolo, animato): si incontrano nel grande
// rivelatore (180 gradi) e nell'iniezione (0 gradi); dentro le sale non si vedono
function rsBeams() {
  const R = RS_RING, half = R.ro + 0.1, rm = (R.ri + R.ro) / 2, zc = R.hw + R.hc + 0.5;
  return { box: [R.cu - half, R.cv - half, R.cu + half, R.cv + half], z: 11, h: 1, draw() {
    if (!DETAIL) return;
    animSeen = true;
    const c = R_C, w = animT * 1.15;
    for (const dir of [1, -1]) for (let b = 0; b < 3; b++) for (let k = 0; k < 5; k++) {
      const a = dir * (w + b * Math.PI * 2 / 3) - dir * k * 0.05, deg = ((a * 180 / Math.PI) % 360 + 360) % 360;
      if (rsRingProf(deg).k || rsRingProf(deg + 6).k || rsRingProf(deg - 6).k) continue;
      const p = agP(R.cu + rm * Math.cos(a), R.cv + rm * Math.sin(a), zc);
      c.fillStyle = 'rgba(255,255,255,' + (0.95 - k * 0.19).toFixed(2) + ')'; c.beginPath(); c.arc(p[0], p[1], k ? 0.75 : 1.05, 0, Math.PI * 2); c.fill();
    }
    // lampo sul tetto del rivelatore quando i fasci si scontrano
    const ph = ((w * 3 / Math.PI) % 1 + 1) % 1, fl = ph < 0.18 ? 1 - ph / 0.18 : 0;
    if (fl > 0) { const p = agP(R.cu - rm, R.cv, 18.4); c.fillStyle = 'rgba(255,244,170,' + (0.85 * fl).toFixed(2) + ')'; c.beginPath(); c.arc(p[0], p[1], 1.2 + 2.2 * (1 - fl), 0, Math.PI * 2); c.fill(); }
  } };
}
// globo di legno del centro visitatori (sfera a listelli)
function rsGlobe(u, v, R = 6.4) {
  return { box: [u - 0.3, v - 0.3, u + 0.3, v + 0.3], h: 14, draw() {
    const c = R_C, p = agP(u, v, 0), cx = p[0], cy = p[1] - R * 0.82;
    c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(cx + 1, p[1] + 0.6, R * 1.05, R * 0.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#b9b3a4'; c.beginPath(); c.ellipse(cx, p[1], R * 0.85, R * 0.42, 0, 0, Math.PI * 2); c.fill();
    const g = c.createRadialGradient(cx - R * 0.4, cy - R * 0.45, 0.6, cx, cy, R * 1.1); g.addColorStop(0, '#e0b377'); g.addColorStop(0.6, '#b98a52'); g.addColorStop(1, '#7d5a34');
    c.save(); c.beginPath(); c.ellipse(cx, cy, R, R, 0, 0, Math.PI * 2); c.rect(cx - R - 1, p[1] - 0.2, 2 * R + 2, R); c.clip('evenodd');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    if (DETAIL) { c.strokeStyle = 'rgba(70,46,24,0.45)'; c.lineWidth = 0.35;
      for (let k = -3; k <= 3; k++) { c.beginPath(); c.ellipse(cx, cy, Math.abs(Math.sin(k * 0.42)) * R + 0.01, R, 0, k < 0 ? Math.PI / 2 : -Math.PI / 2, k < 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke(); }
      for (const y of [-0.55, -0.1, 0.4]) { c.beginPath(); c.ellipse(cx, cy + y * R, Math.sqrt(1 - y * y) * R, Math.sqrt(1 - y * y) * R * 0.3, 0, 0, Math.PI); c.stroke(); } }
    c.restore();
    c.fillStyle = '#5d6670'; c.fillRect(cx - 1.3, p[1] - 3.6, 2.6, 3.6); c.fillStyle = '#8fbfd6'; c.fillRect(cx - 0.9, p[1] - 3.2, 1.8, 1.6);
  } };
}
function drawCollider(c, ax, ay, base, r, on) { withRotSize(6, () => drawCollider6(c, ax, ay, base, r, on)); }
function drawCollider6(c, ax, ay, base, r, on) {
  agSet(c, ax, ay, base, r);
  const R = RS_RING, G = { l: '#8fbfd6', r: '#5f90aa', hl: '#aad3e4', hr: '#76a6bd' };
  groundRect(c, ax, ay, base, [0.03, 0.03, 5.97, 5.97], r, '#5ead49');
  groundRect(c, ax, ay, base, [5.06, 0.08, 5.95, 5.95], r, '#b9b4a8');                                                   // zona tecnica a destra
  groundRect(c, ax, ay, base, [0.1, 5.1, 5.06, 5.95], r, '#d6d1c4');                                                     // piazza davanti
  groundRect(c, ax, ay, base, [0.16, 5.16, 1.86, 5.92], r, '#7d8187');                                                   // parcheggio
  groundRect(c, ax, ay, base, [2.6, 5.1, 3.4, 5.95], r, '#e6e1d5');                                                      // viale dell'entrata
  groundPoly(c, ax, ay, base, r, ellipsePts(R.cu, R.cv, R.ro + 0.1, R.ro + 0.1, 48), '#c9c4b6');                         // strada di servizio intorno all'anello
  groundPoly(c, ax, ay, base, r, ellipsePts(R.cu, R.cv, R.ri - 0.02, R.ri - 0.02, 40), '#5ead49');                       // prato del cortile
  groundPoly(c, ax, ay, base, r, ellipsePts(R.cu, R.cv, 0.95, 0.95, 32), '#ddd8cc', '#b9b09a');                           // piazzetta del centro di controllo
  if (DETAIL) {
    for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a), pts = [];   // il simbolo dell'atomo disegnato nel cortile: tre orbite
      for (let i = 0; i <= 36; i++) { const q = i / 36 * Math.PI * 2, x = Math.cos(q) * 1.5, y = Math.sin(q) * 0.52; pts.push([R.cu + x * ca - y * sa, R.cv + x * sa + y * ca]); }
      groundLine(c, ax, ay, base, r, pts, '#f4f1e8', 1.5); groundLine(c, ax, ay, base, r, pts, '#c9c4b6', 0.5); }
    for (const u of [0.2, 0.53, 0.86, 1.19, 1.52, 1.85]) groundLine(c, ax, ay, base, r, [[u, 5.24], [u, 5.9]], 'rgba(255,255,255,0.85)', 0.6);
    groundLine(c, ax, ay, base, r, [[2.6, 5.1], [2.6, 5.95]], RS_BLUE, 0.7, 0.6); groundLine(c, ax, ay, base, r, [[3.4, 5.1], [3.4, 5.95]], RS_BLUE, 0.7, 0.6);
    for (let k = 1; k < 8; k++) groundLine(c, ax, ay, base, r, [[1.9, 5.1 + k * 0.1], [5.04, 5.1 + k * 0.1]], 'rgba(150,140,120,0.2)', 0.45);
  }
  const EB = [2.1, 5.14, 3.9, 5.72], LN = [5.14, 2.8, 5.52, 5.0], KG = [5.56, 3.3, 5.92, 4.9], TL = [5.06, 2.46, 5.52, 2.8], CO = [5.16, 0.22, 5.88, 1.62];
  const fan = (v, k) => [   // bocca delle celle con la ventola (gira e fa vapore solo quando l'acceleratore lavora)
    { box: [5.35, v - 0.17, 5.69, v + 0.17], z: 9, h: 2.4, cyl: true, col: { l: '#d6dadd', r: '#a9afb5', t: '#3a3f47', hollow: '#22262c' } },
    { box: [5.42, v - 0.1, 5.62, v + 0.1], z: 11.4, h: 0.4, draw() { pgFan(5.52, v, 11.5, 0.145, on ? animT * 7 + k : 0.5 + k); if (on && DETAIL) { animSeen = true; enSteam(agP(5.52, v, 12), 2.6, k * 0.31); } } },
  ];
  const F = pgFence([[[5.08, 5.1], [5.94, 5.1]], [[5.08, 5.1], [5.08, 5.94]], [[5.94, 5.1], [5.94, 5.94]], [[5.08, 5.94], [5.94, 5.94]]], 6, 6, 4.5);
  F.back();
  drawParts2(c, ax, ay, base, r, [
    { group: [rsRingPiece(on), ...(on ? [rsBeams()] : [])] },
    // celle di raffreddamento: corpo a lamelle con tre bocche e le ventole
    { group: [{ box: CO, h: 9, col: hflat('#c9ced4', '#a3a9af', '#b3bac1'), doors: [
      ...['+u', '-u'].flatMap(f => [0.3, 0.76, 1.22].map(a => ({ face: f, a, b: a + 0.34, z0: 1.6, z1: 6.6, color: '#6f757d', paint: heLouvre('#8a9098') }))),
      { face: '+v', a: 5.24, b: 5.8, z0: 1.6, z1: 6.6, color: '#6f757d', paint: heLouvre('#8a9098') }, { face: '-v', a: 5.24, b: 5.8, z0: 1.6, z1: 6.6, color: '#6f757d', paint: heLouvre('#8a9098') },
    ], after(bx, top) { pgBand(CO, 7.4, 8.4, RS_BLUE); agFlatRoof(CO, top, '#9aa1a9', '#eef1f3'); } },
      ...fan(0.46, 0), ...fan(0.92, 1.3), ...fan(1.38, 2.1)] },
    // serbatoi dell'elio liquido: bianchi con la brina in basso e la cupola
    ...[5.2, 5.44, 5.68].map(u => ({ group: [
      { box: [u - 0.03, 1.8, u + 0.23, 2.06], h: 0.8, col: AGC.concrete },
      { box: [u, 1.83, u + 0.2, 2.03], z: 0.8, h: 14, cyl: true, col: { l: '#f4f6f8', r: '#c9d0d7', t: '#e2e6ea', band: [0.12], bandColor: '#bfe3f2' }, after(bx, top) { agTankLines([u, 1.83, u + 0.2, 2.03], SB_B + 0.8 / STEP, top, '#9aa3ab'); agDome([u, 1.83, u + 0.2, 2.03], top, '#eef1f3', 2.6); } },
    ] })),
    { box: [5.2, 2.1, 5.3, 2.4], h: 5, draw() { pgPipe([[5.3, 2.08], [5.3, 2.24], [5.16, 2.42]], 4, '#d6dbe0', 1.3, [5.3, 2.24]); } },
    // linea di trasferimento e acceleratore lineare (linac): tubo lungo bianco con la fascia blu, la galleria dei klystron accanto
    { box: TL, h: 6, col: RS_WHITE, doors: [{ face: '+u', a: 2.52, b: 2.74, z0: 1.4, z1: 4.4, color: '#6f757d', paint: heLouvre('#8a9098') }, { face: '-v', a: 5.14, b: 5.44, z0: 1.4, z1: 4.4, color: '#6f757d', paint: heLouvre('#8a9098') }],
      after(bx, top) { pgBand(TL, 4.6, 5.4, '#e0453a'); agFlatRoof(TL, top, '#a3a9af', '#f4f6f8'); } },
    { box: LN, h: 7, col: RS_WHITE, doors: [
      ...agWins('-u', [2.96, 3.36, 3.76, 4.16, 4.56], 2.2, 4.6, 0.2, G.l), { face: '+v', a: 5.22, b: 5.44, z0: 0, z1: 5.6, color: '#8f969e', paint: heRoller('#aab1b9', '#7d848c') },
    ], after(bx, top) { pgBand(LN, 5.4, 6.4, RS_BLUE); agFlatRoof(LN, top, '#a3a9af', '#f4f6f8'); if (DETAIL) for (let v = 3.1; v < 5; v += 0.44) enLn(agP(LN[0] + 0.04, v, 7.1), agP(LN[2] - 0.04, v, 7.1), 'rgba(70,80,92,0.4)', 0.4); } },
    { box: KG, h: 5.4, col: hflat('#b7bfc8', '#929aa3', '#a3abb4'), doors: [
      ...[3.4, 3.8, 4.2, 4.6].map(a => ({ face: '+u', a, b: a + 0.24, z0: 1.2, z1: 4.2, color: '#6f757d', paint: heLouvre('#8a9098') })), { face: '+v', a: 5.64, b: 5.84, z1: 4.6, color: '#5d6670', door: true, lamp: false },
      { face: '-v', a: 5.62, b: 5.86, z0: 1.2, z1: 4.2, color: '#6f757d', paint: heLouvre('#8a9098') },
    ], after(bx, top) { agFlatRoof(KG, top, '#8f979e', '#dfe3e7'); pgFan(5.74, 3.6, 5.5, 0.07, 0.4); pgFan(5.74, 4.5, 5.5, 0.07, 1.2); } },
    // cabina elettrica nell'angolo: due trasformatori dietro la rete
    enTransformer([5.2, 5.24, 5.5, 5.52], 6), enTransformer([5.56, 5.24, 5.86, 5.52], 6),
    { box: [5.2, 5.62, 5.86, 5.84], h: 5, col: hflat('#8a9199', '#6b727a', '#7a8189'), doors: [{ face: '+v', a: 5.3, b: 5.42, z1: 4.2, color: '#4a4f57' }, { face: '+v', a: 5.52, b: 5.64, z1: 4.2, color: '#4a4f57' }, { face: '+v', a: 5.72, b: 5.8, z0: 2.6, z1: 3.8, color: '#f2c230' }] },
    // centro visitatori: bianco e vetro, l'atomo e la scritta sulla fascia blu, l'atrio con la porta scorrevole
    { group: [
      { box: EB, h: 12, col: RS_WHITE, doors: [
        { face: '+v', a: 2.2, b: 2.72, z0: 1.4, z1: 8, color: G.l, paint: ofGlass(G) }, { face: '+v', a: 3.28, b: 3.8, z0: 1.4, z1: 8, color: G.l, paint: ofGlass(G) },
        { face: '+v', a: 2.78, b: 3.22, z0: 0.4, z1: 8.4, color: '#2c3a42', paint: ofLobby(RS_BLUE) }, { face: '+v', a: 2.9, b: 3.1, z0: 0, z1: 7.2, color: '#a9d6ec', slide: true, over: true },
        { face: '-v', a: 2.2, b: 2.8, z0: 1.4, z1: 8, color: G.l, paint: ofGlass(G) }, { face: '-v', a: 2.9, b: 3.08, z1: 7, color: '#5d6670', door: true, lamp: false }, { face: '-v', a: 3.2, b: 3.8, z0: 1.4, z1: 8, color: G.l, paint: ofGlass(G) },
        { face: '+u', a: 5.2, b: 5.66, z0: 1.4, z1: 8, color: G.l, paint: ofGlass(G) }, { face: '-u', a: 5.2, b: 5.66, z0: 1.4, z1: 8, color: G.l, paint: ofGlass(G) },
      ], after(bx, top) {
        ofBands(EB, [[9, 12]], RS_BLUE, RS_BLUE_D);
        for (const f of ['+v', '-v']) for (const t of [2.46, 3.0, 3.54]) rsAtom(f, EB, t, 10.5, t === 3.0 ? 1.4 : 1.0, '#ffffff', '#f2c230');
        for (const f of ['+u', '-u']) rsAtom(f, EB, 5.43, 10.5, 1.25, '#ffffff', '#f2c230');
        agFlatRoof(EB, top, '#9aa1a9', '#eef1f3');
        hSolar(2.26, 5.24, 3.2, 5.62, 12.5);
      } },
      ofHvac([3.36, 5.26, 3.76, 5.56], 12, 2.8),
    ] },
    ofCanopy(2.74, 5.72, 3.26, 5.9, 8.6, RS_BLUE),
    rsGlobe(4.42, 5.5),
    pbFlag(2.0, 5.86, 15, ['#2f6fd0', '#f2c230']), pbFlag(4.0, 5.86, 15, ['#2f6fd0', '#f2c230']),
    ...[0.36, 0.69, 1.02, 1.35, 1.68].map(u => agVehicle('car', u, 5.58, true)),
    pbBikes(3.96, 4.0, 5.3),
    bench(4.8, 5.84, true), bench(1.98, 5.36, false),
    svBush(4.9, 5.24, 0.055),
    svLamp(0.14, 5.92, 13), svLamp(1.9, 5.92, 13), svLamp(4.96, 5.92, 13), svLamp(5.095, 3.9, 12),
    parkBin(3.5, 5.9),
  ]);
  F.front();
}

// ---- di notte (da nightComposite in daynight.js, somma 'lighter'): la striscia di vetro dell'anello che brilla e i
// fasci che corrono quando l'acceleratore lavora; la luce rossa in cima al ricevitore del radiotelescopio ----
function researchNightGlow(c, T, z, k, W, H) {
  if (z < 0.5) return;
  let keep = null;
  for (const b of game.buildings.values()) {
    if ((b.kind !== 'collider' && b.kind !== 'radioTelescope') || b.build || b.fire || b.dmg) continue;
    const col = b.kind === 'collider', n = col ? 6 : 3, base = game.map[b.ay][b.ax].elev, d = b.ax + b.ay + 2 * n - 2;
    const m = iso(b.ax, b.ay, n / 2, n / 2, base), cx = m[0] * z + T.e, cy = m[1] * z + T.f;
    if (cx < -150 * z || cx > W + 150 * z || cy < -130 * z || cy > H + 90 * z) continue;
    if (!keep) keep = [SB_R, SB_X, SB_Y, SB_B, R_C];
    withRotSize(n, () => {
      agSet(c, b.ax, b.ay, base, b.rot || 0);
      const S = q => [q[0] * z + T.e, q[1] * z + T.f];
      if (!col) {   // radiotelescopio: luce rossa sul ricevitore
        const t = RS_TEL, f = t.rd * t.rd / (4 * t.dp), w = f * 0.92 + 0.07, q = agP(t.V[0], t.V[1] + w * Math.sin(t.th), t.V[2] + w * Math.cos(t.th) * SLOPE_LZ);
        const red = typeof nightRedSprite === 'function' ? nightRedSprite() : null;
        if (red && !nightHidden(q[0], q[1], d)) { const p = S(q), s = 3.6 * z; c.globalAlpha = 0.9 * k; c.drawImage(red, p[0] - s, p[1] - s, 2 * s, 2 * s); }
        return;
      }
      const R = RS_RING, rm = (R.ri + R.ro) / 2, on = rsLive(b), N = R.n;
      // la striscia di vetro in cima all'anello (non dentro le sale)
      c.strokeStyle = '#7fe0ff'; c.lineWidth = Math.max(1, 1.5 * z); c.lineCap = 'round'; c.globalAlpha = (on ? 0.6 : 0.22) * k;
      c.beginPath();
      let open = false;
      for (let i = 0; i <= N; i++) {
        const deg = i * 360 / N, a = deg * Math.PI / 180, F = rsRingProf(deg + 0.01), F2 = rsRingProf(deg - 0.01);
        const q = agP(R.cu + rm * Math.cos(a), R.cv + rm * Math.sin(a), R.hw + R.hc + 0.4);
        if (F.k || F2.k || nightHidden(q[0], q[1], d)) { open = false; continue; }
        const p = S(q); if (open) c.lineTo(p[0], p[1]); else { c.moveTo(p[0], p[1]); open = true; }
      }
      c.stroke();
      if (!on) return;
      const bulb = nightBulbSprite('#9fe8ff'), w = animT * 1.15;
      for (const dir of [1, -1]) for (let bn = 0; bn < 3; bn++) {
        const a = dir * (w + bn * Math.PI * 2 / 3), deg = ((a * 180 / Math.PI) % 360 + 360) % 360;
        if (rsRingProf(deg).k || rsRingProf(deg + 6).k || rsRingProf(deg - 6).k) continue;
        const q = agP(R.cu + rm * Math.cos(a), R.cv + rm * Math.sin(a), R.hw + R.hc + 0.5);
        if (nightHidden(q[0], q[1], d)) continue;
        const p = S(q), s = 4.2 * z; c.globalAlpha = 0.95 * k; c.drawImage(bulb, p[0] - s, p[1] - s, 2 * s, 2 * s);
      }
      const ph = ((w * 3 / Math.PI) % 1 + 1) % 1, fl = ph < 0.18 ? 1 - ph / 0.18 : 0;   // lampo nel grande rivelatore
      if (fl > 0) { const q = agP(R.cu - rm, R.cv, 18.4); if (!nightHidden(q[0], q[1], d)) { const p = S(q), s = (5 + 6 * (1 - fl)) * z; c.globalAlpha = 0.9 * fl * k; c.drawImage(nightBulbSprite('#fff0a0'), p[0] - s, p[1] - s, 2 * s, 2 * s); } }
    });
  }
  if (keep) [SB_R, SB_X, SB_Y, SB_B, R_C] = keep;
  c.globalAlpha = 1; c.lineCap = 'butt';
}
