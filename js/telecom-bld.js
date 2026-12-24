// Disegni delle telecomunicazioni della 0.67.0 (telecom.js): antenna radio, torre delle telecomunicazioni, server farm.
// Seguono docs/come-disegnare-edifici.md: agSet, terreno, un solo drawParts2; ogni faccia ha qualcosa; le animazioni in
// pezzi piccoli a parte. Il traliccio dell'antenna è come la torre della sonda del centro geologico (facce lontane,
// quello che sta in mezzo, facce vicine). La torre è un solido di rivoluzione: fusto, cestello e antenna si disegnano
// nello spazio dello schermo (tlFrustum: tronco di cono con la luce da sinistra), quindi è uguale da tutti i lati;
// girano solo le parabole del ponte delle antenne. `on` = l'impianto lavora (netLive): luce rossa accesa, led e ventole.
const TLC_RED = '#d8402f', TLC_ORG = '#e07b1a', TLC_BLUE = '#2a6fb5', TLC_CYAN = '#59e0ff';
const TLC_WHITE = hflat('#f1f2f0', '#cfd3d6', '#e3e6e8');
const TLC_PANEL = hflat('#eceeef', '#c6cbd0', '#dfe2e4');

// tronco di cono verticale visto dalla camera del gioco: raggio r0 alla quota z0 (px), r1 alla quota z1; cap = colore del
// piano in cima (se si vede). Il fianco va dal mezzo cerchio davanti in basso al mezzo cerchio davanti in alto.
function tlFrustum(c, cu, cv, r0, z0, r1, z1, col, cap) {
  const p = agP(cu, cv, 0), k = TW * 0.7071, e = TH / TW, a0 = r0 * k, a1 = r1 * k, m = Math.max(a0, a1, 0.5);
  const g = c.createLinearGradient(p[0] - m, 0, p[0] + m, 0);
  g.addColorStop(0, shadeC(col, 0.08)); g.addColorStop(0.3, col); g.addColorStop(1, shadeC(col, -0.26));
  c.fillStyle = g; c.beginPath();
  c.ellipse(p[0], p[1] - z0, a0, a0 * e, 0, Math.PI, 0, true);
  c.ellipse(p[0], p[1] - z1, a1, a1 * e, 0, 0, Math.PI, false);
  c.closePath(); c.fill();
  if (cap) { c.fillStyle = cap; c.beginPath(); c.ellipse(p[0], p[1] - z1, a1, a1 * e, 0, 0, Math.PI * 2); c.fill(); }
}
// la metà davanti di una fascia tonda divisa in n riquadri (da sinistra a destra): per i vetri che di notte si accendono
function tlBandQuads(cu, cv, r, z0, z1, n) {
  const p = agP(cu, cv, 0), rr = r * TW * 0.7071, ry = rr * TH / TW, out = [];
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI - Math.PI * i / n, a1 = Math.PI - Math.PI * (i + 1) / n;
    const x0 = p[0] + Math.cos(a0) * rr, y0 = p[1] + Math.sin(a0) * ry, x1 = p[0] + Math.cos(a1) * rr, y1 = p[1] + Math.sin(a1) * ry;
    out.push([[x0, y0 - z0], [x1, y1 - z0], [x1, y1 - z1], [x0, y0 - z1]]);
  }
  return out;
}
function tlGlassBand(c, cu, cv, r, z0, z1, n, col = '#3f6f8f') {
  const Q = tlBandQuads(cu, cv, r, z0, z1, n);
  Q.forEach((q, i) => { sbFill(c, q, shadeC(col, 0.16 - 0.34 * i / (n - 1))); if (typeof winGlow === 'function') winGlow(c, q); });
  if (DETAIL) { c.strokeStyle = 'rgba(236,243,247,0.75)'; c.lineWidth = 0.3; c.beginPath(); for (const q of Q) { c.moveTo(q[0][0], q[0][1]); c.lineTo(q[3][0], q[3][1]); } c.stroke(); }
}
// traliccio a base quadrata che si stringe, a fasce bianche e rosse; mid() = quello che sta dentro o intorno al traliccio
function tlLattice(cu, cv, hb, ht, H, z0, n, mid) {
  const corner = (i, t) => { const s = hb + (ht - hb) * t, sx = i === 0 || i === 3 ? -1 : 1, sy = i < 2 ? -1 : 1; return agP(cu + sx * s, cv + sy * s, z0 + H * t); };   // 0: -u-v, 1: +u-v, 2: +u+v, 3: -u+v
  const faces = [['-v', 0, 1], ['+u', 1, 2], ['+v', 2, 3], ['-u', 3, 0]];
  const face = ([, a, b], near) => {
    for (let l = 0; l < n; l++) {
      const t0 = l / n, t1 = (l + 1) / n, red = l % 2 === 0;
      const col = red ? (near ? TLC_RED : '#9c2f24') : (near ? '#f4f5f3' : '#b4b8b6'), al = near ? 0.95 : 0.6;
      enLn(corner(a, t0), corner(b, t1), col, 0.32, al); enLn(corner(b, t0), corner(a, t1), col, 0.32, al);
      enLn(corner(a, t1), corner(b, t1), col, 0.42, al);
      enLn(corner(a, t0), corner(a, t1), col, near ? 0.8 : 0.6); enLn(corner(b, t0), corner(b, t1), col, near ? 0.8 : 0.6);
    }
  };
  for (const F of faces) if (!sbSeen(F[0])) face(F, false);
  if (mid) mid();
  for (const F of faces) if (sbSeen(F[0])) face(F, true);
}
// cose appese intorno a un palo (pannelli, parabole): ognuna { a (angolo non girato), rad (tile), z, draw(p, near) };
// near = sta dalla parte di chi guarda. Restituisce le due metà, da disegnare prima e dopo il palo.
function tlAround(cu, cv, items) {
  const far = [], near = [];
  for (const it of items) {
    const n = rotVec(Math.cos(it.a), Math.sin(it.a), SB_R), p = agP(cu + Math.cos(it.a) * it.rad, cv + Math.sin(it.a) * it.rad, it.z), nr = n[0] + n[1] > 0.01;
    (nr ? near : far).push({ it, p, nr, d: n[0] + n[1] });
  }
  far.sort((x, y) => x.d - y.d); near.sort((x, y) => x.d - y.d);
  return [() => far.forEach(o => o.it.draw(o.p, false)), () => near.forEach(o => o.it.draw(o.p, true))];
}
// pannello di un'antenna per i telefoni: una lastra bianca in piedi (w x h pixel), in ombra se guarda dall'altra parte
function tlPanel(c, p, near, w = 1.5, h = 7.5) {
  c.fillStyle = near ? '#f4f5f6' : '#b9bfc5'; c.fillRect(p[0] - w / 2, p[1] - h, w, h);
  c.fillStyle = near ? '#c3c9cf' : '#8f969e'; c.fillRect(p[0] + w / 2 - 0.45, p[1] - h, 0.45, h);
}
// parabola a tamburo dei ponti radio: disco bianco se guarda chi guarda, grigio da dietro
function tlDrum(c, p, near, r = 2.2) {
  c.fillStyle = '#7d8690'; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill();
  c.fillStyle = near ? '#f1f3f5' : '#a9b1b9'; c.beginPath(); c.arc(p[0] + (near ? -0.2 : 0.2), p[1] - 0.15, r - 0.55, 0, Math.PI * 2); c.fill();
  if (near && DETAIL) { c.fillStyle = '#8d96a0'; c.beginPath(); c.arc(p[0] - 0.2, p[1] - 0.15, 0.45, 0, Math.PI * 2); c.fill(); }
}
function tlBeacon(c, x, y, on, r = 1) {
  c.fillStyle = on ? '#ff5a48' : '#6b3a36'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  if (on) { c.fillStyle = 'rgba(255,220,210,0.9)'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.4, 0, Math.PI * 2); c.fill(); }
}

// ============ Antenna radio 1x1 ============
// traliccio bianco e rosso alto 46 con i tre pannelli per i telefoni, due parabole dei ponti radio, il parafulmine e la
// luce rossa in cima; a terra la cabina degli apparati con il condizionatore, il contatore, la canalina dei cavi e la
// recinzione con il cancelletto davanti.
const TLC_MAST = { cu: 0.4, cv: 0.4, hb: 0.12, ht: 0.034, z0: 1, H: 46, top: 59 };
function drawRadioMast(c, ax, ay, base, r, on) { withRotSize(1, () => drawRadioMast1(c, ax, ay, base, r, on)); }
function drawRadioMast1(c, ax, ay, base, r, on) {
  agSet(c, ax, ay, base, r);
  const M = TLC_MAST, SH = [0.6, 0.56, 0.9, 0.86];
  groundRect(c, ax, ay, base, [0.05, 0.05, 0.95, 0.95], r, '#cbc6b8');                                   // ghiaia
  groundRect(c, ax, ay, base, [M.cu - 0.17, M.cv - 0.17, M.cu + 0.17, M.cv + 0.17], r, '#b4b0a6');        // plinto
  groundRect(c, ax, ay, base, [0.42, 0.86, 0.6, 0.95], r, '#bdb8ab');                                    // soglia del cancello
  if (DETAIL) groundLine(c, ax, ay, base, r, [[0.62, 0.62], [0.5, 0.52], [M.cu + 0.06, M.cv + 0.06]], '#5a5f67', 0.8);   // canalina dei cavi
  const F = pgFence([[[0.06, 0.06], [0.94, 0.06]], [[0.06, 0.06], [0.06, 0.94]], [[0.94, 0.06], [0.94, 0.94]], [[0.06, 0.94], [0.4, 0.94]], [[0.62, 0.94], [0.94, 0.94]]], 1, 1, 3.4);
  F.back();
  drawParts2(c, ax, ay, base, r, [
    { box: [M.cu - M.hb, M.cv - M.hb, M.cu + M.hb, M.cv + M.hb], h: M.top, draw() {
      const cu = M.cu, cv = M.cv, zt = M.z0 + M.H;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = agP(cu + su * M.hb, cv + sv * M.hb, 0); c.fillStyle = '#8f8b82'; c.fillRect(p[0] - 1, p[1] - 1.2, 2, 1.6); }   // piedi di cemento
      const [farP, nearP] = tlAround(cu, cv, [0, 2.094, 4.189].map(a => ({ a: a + 0.5, rad: 0.05, z: zt - 3, draw: (p, nr) => tlPanel(c, p, nr) })));
      const [farD, nearD] = tlAround(cu, cv, [{ a: 0.2, rad: 0.075, z: M.z0 + M.H * 0.7, draw: (p, nr) => tlDrum(c, p, nr, 2.3) }, { a: 3.6, rad: 0.085, z: M.z0 + M.H * 0.56, draw: (p, nr) => tlDrum(c, p, nr, 1.9) }]);
      farD(); farP();
      tlLattice(cu, cv, M.hb, M.ht, M.H, M.z0, 8, () => {
        enLn(agP(cu, cv, M.z0), agP(cu, cv, zt), '#3d4249', 0.45, 0.8);            // il cavo che sale dentro il traliccio
        enLn(agP(cu, cv, zt - 4), agP(cu, cv, M.top - 1.5), '#8d949c', 0.9);       // palo delle antenne e parafulmine
      });
      nearD(); nearP();
      const t = agP(cu, cv, zt); c.fillStyle = '#6b727a'; c.fillRect(t[0] - 1.6, t[1] - 0.5, 3.2, 0.9);   // piattaforma in cima
      const b = agP(cu, cv, M.top - 1); tlBeacon(c, b[0], b[1], on, 1.05);
    } },
    // cabina degli apparati con il condizionatore sul tetto
    { group: [
      { box: SH, h: 6.4, col: TLC_PANEL, doors: [
        { face: '+v', a: 0.66, b: 0.78, z1: 5.2, color: '#5d6670', door: true, lamp: false },
        { face: '+u', a: 0.62, b: 0.8, z0: 1.8, z1: 4.6, color: '#6f757d', paint: heLouvre('#8a9098') },
        { face: '-v', a: 0.66, b: 0.84, z0: 1.8, z1: 4.6, color: '#6f757d', paint: heLouvre('#8a9098') },
        { face: '-u', a: 0.62, b: 0.8, z0: 1.8, z1: 4.6, color: '#6f757d', paint: heLouvre('#8a9098') },
      ], after(bx, top) { pgBand(SH, 5.3, 6, TLC_ORG); agFlatRoof(SH, top, '#a3a9af', '#f4f6f8'); } },
      ofHvac([0.66, 0.62, 0.84, 0.76], 6.4, 2),
    ] },
    // contatore della corrente
    { box: [0.14, 0.68, 0.26, 0.82], h: 4.2, col: hflat('#7d8a80', '#5f6b62', '#93a096'), doors: [{ face: '+v', a: 0.16, b: 0.24, z0: 1, z1: 3.4, color: '#4f5a52' }, { face: '+u', a: 0.7, b: 0.8, z0: 1, z1: 3.4, color: '#4f5a52' }] },
    svBush(0.84, 0.2, 0.045), svBush(0.16, 0.2, 0.04),
  ]);
  F.front();
  if (DETAIL && sbSeen('+v')) enDanger(agP(0.76, 0.94, 2.6), 0.55);   // cartello sulla rete davanti
}

// ============ Torre delle telecomunicazioni 2x2 ============
// la torre: basamento tondo con la fascia di vetro, fusto di cemento che si assottiglia, cestello a due ponti (sotto la
// sala panoramica vetrata, sopra il ponte delle antenne con le parabole), antenna a tubo bianca e rossa con le luci
// rosse; davanti a sinistra la palazzina degli studi con l'atrio (porta a u 0.5), le parabole sul tetto e la fascia
// arancione; dietro a sinistra la grande parabola per i satelliti; a destra il container dei gruppi e il parcheggio con
// il furgone delle dirette.
const TLC_TOWER = { cu: 1.2, cv: 0.82, rb: 0.4, zb: 6, zs: 96, zp: 119, top: 147 };
function tlTowerPiece(on) {
  const T = TLC_TOWER, cu = T.cu, cv = T.cv;
  return { box: [cu - T.rb, cv - T.rb, cu + T.rb, cv + T.rb], h: T.top + 1, draw() {
    const c = R_C, p = agP(cu, cv, 0), k = TW * 0.7071;
    // basamento: gradino, anello di vetro, tetto
    tlFrustum(c, cu, cv, T.rb + 0.03, 0, T.rb + 0.03, 0.9, '#b9b5ab', '#cfcbc0');
    tlFrustum(c, cu, cv, T.rb, 0.9, T.rb, T.zb, '#e3e0d7');
    tlGlassBand(c, cu, cv, T.rb, 2, 4.8, 9);
    tlFrustum(c, cu, cv, T.rb + 0.02, T.zb - 0.9, T.rb + 0.02, T.zb, '#f1f2f0', '#c9cdd1');
    tlFrustum(c, cu, cv, 0.24, T.zb, 0.2, T.zb + 2.4, '#cfccc3', '#bdb9af');
    // fusto di cemento
    tlFrustum(c, cu, cv, 0.165, T.zb + 2.4, 0.086, T.zs, '#dcd9d0');
    if (DETAIL) {
      c.strokeStyle = 'rgba(70,66,58,0.16)'; c.lineWidth = 0.35;
      for (let z = 20; z < T.zs - 4; z += 11) { const rr = (0.165 + (0.086 - 0.165) * (z - T.zb - 2.4) / (T.zs - T.zb - 2.4)) * k; c.beginPath(); c.ellipse(p[0], p[1] - z, rr, rr * TH / TW, 0, 0, Math.PI); c.stroke(); }   // riprese del getto
      c.fillStyle = '#5f6b74';
      for (let z = 15; z < T.zs - 8; z += 8.5) c.fillRect(p[0] - 1.1, p[1] - z - 2 + 1.6, 0.7, 2);                                                       // feritoie delle scale
    }
    // cestello: sotto a cono, sala panoramica vetrata, cornicione
    tlFrustum(c, cu, cv, 0.086, T.zs - 3, 0.37, T.zs + 4, '#aeb4ba');
    tlFrustum(c, cu, cv, 0.41, T.zs + 4, 0.41, T.zs + 5.6, '#f1f2f0');
    tlFrustum(c, cu, cv, 0.39, T.zs + 5.6, 0.39, T.zs + 10.4, '#34586f');
    tlGlassBand(c, cu, cv, 0.39, T.zs + 5.9, T.zs + 10.1, 10, '#4b83a6');
    tlFrustum(c, cu, cv, 0.43, T.zs + 10.4, 0.43, T.zs + 12, '#f1f2f0', '#d2d6da');
    if (DETAIL) { c.fillStyle = TLC_ORG; const q = tlBandQuads(cu, cv, 0.432, T.zs + 10.8, T.zs + 11.5, 10); for (const g of q) sbFill(c, g, TLC_ORG); }   // filo arancione sul cornicione
    // ponte delle antenne, con le parabole tutto intorno
    const [far, near] = tlAround(cu, cv, [0.6, 2.2, 3.75, 5.3].map((a, i) => ({ a, rad: 0.3, z: T.zs + 15.2, draw: (q, nr) => tlDrum(c, q, nr, i % 2 ? 2 : 2.6) })));
    far();
    tlFrustum(c, cu, cv, 0.27, T.zs + 12, 0.27, T.zs + 17.5, '#c3c8cd', '#aeb4ba');
    if (DETAIL) { c.strokeStyle = '#8d949c'; c.lineWidth = 0.35; const rr = 0.3 * k; c.beginPath(); c.ellipse(p[0], p[1] - T.zs - 19.4, rr, rr * TH / TW, 0, 0, Math.PI * 2); c.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; c.beginPath(); c.moveTo(p[0] + Math.cos(a) * rr, p[1] - T.zs - 17.5 + Math.sin(a) * rr * TH / TW); c.lineTo(p[0] + Math.cos(a) * rr, p[1] - T.zs - 19.4 + Math.sin(a) * rr * TH / TW); c.stroke(); } }   // ringhiera
    near();
    tlFrustum(c, cu, cv, 0.17, T.zs + 17.5, 0.1, T.zp, '#e6e8ea', '#cfd3d6');
    // antenna: tubo a fasce bianche e rosse che si assottiglia, con le antenne ad anello
    const zA = T.zp, zT = T.top - 2, nb = 7;
    for (let i = 0; i < nb; i++) {
      const z0 = zA + (zT - zA) * i / nb, z1 = zA + (zT - zA) * (i + 1) / nb, w0 = (0.05 - 0.028 * i / nb) * k, w1 = (0.05 - 0.028 * (i + 1) / nb) * k, col = i % 2 ? '#f4f5f3' : TLC_RED;
      const g = c.createLinearGradient(p[0] - w0, 0, p[0] + w0, 0); g.addColorStop(0, shadeC(col, 0.06)); g.addColorStop(1, shadeC(col, -0.24));
      c.fillStyle = g; c.beginPath(); c.moveTo(p[0] - w0, p[1] - z0); c.lineTo(p[0] + w0, p[1] - z0); c.lineTo(p[0] + w1, p[1] - z1); c.lineTo(p[0] - w1, p[1] - z1); c.closePath(); c.fill();
    }
    if (DETAIL) { c.strokeStyle = '#6b727a'; c.lineWidth = 0.4; for (const z of [zA + 6, zA + 12.5, zA + 18]) { c.beginPath(); c.moveTo(p[0] - 2.4, p[1] - z); c.lineTo(p[0] + 2.4, p[1] - z); c.stroke(); } }
    c.strokeStyle = '#8d949c'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(p[0], p[1] - zT); c.lineTo(p[0], p[1] - T.top - 1.5); c.stroke();
    tlBeacon(c, p[0], p[1] - T.top, on, 1.2);
    const rp = 0.43 * k; tlBeacon(c, p[0] - rp + 0.4, p[1] - T.zs - 12.2, on, 0.8); tlBeacon(c, p[0] + rp - 0.4, p[1] - T.zs - 12.2, on, 0.8);
  } };
}
function drawTelecomTower(c, ax, ay, base, r, on) {
  agSet(c, ax, ay, base, r);
  const T = TLC_TOWER, G = { l: '#86bfd2', r: '#5c8faa', hl: '#a2d0e0', hr: '#749fb9' };
  const AB = [0.2, 1.28, 0.92, 1.72], CT = [1.6, 0.12, 1.92, 0.4];
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#cfcabd');
  groundPoly(c, ax, ay, base, r, ellipsePts(T.cu, T.cv, 0.62, 0.62, 28), '#bdb8ab', '#a9a497');             // piazza tonda sotto la torre
  groundPoly(c, ax, ay, base, r, ellipsePts(0.42, 0.52, 0.3, 0.3, 20), '#b4b0a6', '#9f9a8e');                // piazzola della parabola
  groundRect(c, ax, ay, base, [1.04, 1.44, 1.94, 1.95], r, '#8d9096');                                       // parcheggio
  groundRect(c, ax, ay, base, [0.3, 1.72, 0.84, 1.97], r, '#d9d5ca');                                        // marciapiede dell'entrata
  groundRect(c, ax, ay, base, [0.06, 0.92, 0.2, 1.9], r, '#5ead49'); groundRect(c, ax, ay, base, [0.06, 0.06, 0.2, 0.2], r, '#5ead49');
  if (DETAIL) {
    for (const u of [1.22, 1.52]) groundLine(c, ax, ay, base, r, [[u, 1.5], [u, 1.92]], 'rgba(255,255,255,0.85)', 0.6);
    groundPoly(c, ax, ay, base, r, ellipsePts(T.cu, T.cv, 0.52, 0.52, 28), 'rgba(0,0,0,0)', 'rgba(120,112,98,0.45)');
    groundLine(c, ax, ay, base, r, [[0.56, 0.72], [0.74, 0.9], [0.84, 0.86]], '#5a5f67', 0.8);              // canalina dalla parabola alla torre
    groundLine(c, ax, ay, base, r, [[1.76, 0.4], [1.62, 0.62], [1.5, 0.7]], '#5a5f67', 0.8);
  }
  drawParts2(c, ax, ay, base, r, [
    tlTowerPiece(on),
    // palazzina degli studi: bianca con la fascia arancione, atrio di vetro, finestre a nastro, parabole e condizionatore sul tetto
    { group: [
      { box: AB, h: 9, col: TLC_WHITE, doors: [
        { face: '+v', a: 0.4, b: 0.62, z0: 0.5, z1: 6.6, color: '#2c3a42', paint: ofLobby(TLC_ORG) },
        { face: '+v', a: 0.24, b: 0.36, z0: 2.6, z1: 6.2, color: G.l, paint: ofGlass(G) }, { face: '+v', a: 0.68, b: 0.88, z0: 2.6, z1: 6.2, color: G.l, paint: ofGlass(G) },
        { face: '-v', a: 0.26, b: 0.86, z0: 3, z1: 6.2, color: G.l, paint: ofGlass(G) },
        { face: '+u', a: 1.34, b: 1.66, z0: 3, z1: 6.2, color: G.l, paint: ofGlass(G) },
        { face: '-u', a: 1.34, b: 1.5, z0: 3, z1: 6.2, color: G.l, paint: ofGlass(G) }, { face: '-u', a: 1.56, b: 1.68, z1: 6.4, color: '#5d6670', door: true, lamp: false },
      ], after(bx, top) { pgBand(AB, 7.2, 8.4, TLC_ORG); agFlatRoof(AB, top, '#a3a9af', '#f4f6f8'); } },
      heDish(0.34, 1.42, 9), heDish(0.52, 1.58, 9),
      ofHvac([0.64, 1.36, 0.86, 1.54], 9, 2.6),
    ] },
    { group: [   // pensilina dell'entrata
      { box: [0.38, 1.72, 0.64, 1.9], z: 6.8, h: 0.9, col: hflat(TLC_ORG, shadeC(TLC_ORG, -0.2), shadeC(TLC_ORG, 0.12)) },
      { box: [0.39, 1.87, 0.41, 1.89], h: 6.8, draw() { enLn(agP(0.4, 1.88, 0), agP(0.4, 1.88, 6.8), '#5a6068', 0.9); } },
      { box: [0.61, 1.87, 0.63, 1.89], h: 6.8, draw() { enLn(agP(0.62, 1.88, 0), agP(0.62, 1.88, 6.8), '#5a6068', 0.9); } },
    ] },
    // parabola per i satelliti sul suo piedistallo
    { group: [
      { box: [0.35, 0.45, 0.49, 0.59], h: 5, cyl: true, col: { l: '#d6dadd', r: '#a9afb5', t: '#c0c5ca' } },
      rsDish([0.42, 0.52, 6.4], 0.38, 0.27, 0.085, { lite: true, ns: 16, nr: 3 }),   // quasi dritta verso il cielo: più inclinata, di taglio sembrava una lama
    ] },
    // container dei gruppi di continuità, con la ventola
    { box: CT, h: 6.2, col: hflat('#5f7186', '#47566a', '#6d8096'), doors: [
      { face: '+v', a: 1.66, b: 1.86, z0: 1.8, z1: 4.8, color: '#3d4a5c', paint: heLouvre('#55657a') }, { face: '-u', a: 0.18, b: 0.34, z0: 1.8, z1: 4.8, color: '#3d4a5c', paint: heLouvre('#55657a') },
      { face: '+u', a: 0.18, b: 0.34, z1: 5.2, color: '#3d4a5c', door: true, lamp: false }, { face: '-v', a: 1.66, b: 1.86, z0: 1.8, z1: 4.8, color: '#3d4a5c', paint: heLouvre('#55657a') },
    ], after() { if (DETAIL) agRibs(CT, 0.6, 5.8, 0.08, '#3d4a5c', 0.22); pgFan(1.76, 0.26, 6.3, 0.07, 0.5); } },
    agVehicle('car', 1.37, 1.72, true),
    agVehicle('van', 1.76, 1.72, true, '#f1f2f0', 0.17),
    typeof bench === 'function' ? bench(0.14, 1.5, false) : null,
    svBush(0.13, 1.02, 0.05), svBush(0.13, 1.82, 0.05), svBush(0.13, 0.13, 0.05), svBush(0.9, 0.12, 0.05), svBush(1.2, 0.1, 0.045),
    svLamp(0.96, 1.9, 11), svLamp(1.9, 1.0, 11),
  ].filter(Boolean));
}

// simbolo dei server dipinto su una faccia: tre cassetti blu uno sopra l'altro, ognuno con la sua lucina
function tlRackSign(f, B, tc, zc, on) {
  if (!sbSeen(f)) return;
  const dir = agFacePt(f, B, tc + 0.1, zc)[0] > agFacePt(f, B, tc, zc)[0] ? 1 : -1;
  for (let i = 0; i < 3; i++) {
    const z = zc - 2.1 + i * 1.5;
    lsQuad(f, B, tc - 0.13, tc + 0.13, z, z + 1.1, TLC_BLUE);
    const t = tc - dir * 0.09; lsQuad(f, B, t - 0.016, t + 0.016, z + 0.3, z + 0.8, on ? TLC_CYAN : '#b9c2ca');
  }
}

// ============ Server farm 4x3 ============
// due sale dei server (capannoni senza finestre di pannelli bianchi, la fascia blu in alto e la riga di led azzurri in
// basso, i condizionatori in fila sul tetto) ai lati della palazzina di vetro del controllo, con l'atrio, la scritta
// DATA, la parabola e l'antenna; a sinistra i gruppi frigoriferi con le ventole (girano quando lavora), a destra i
// generatori diesel con gli scarichi e il serbatoio; davanti il viale con la guardiola e la sbarra, il parcheggio, i
// trasformatori; tutto recintato.
const TLC_HALLS = [[0.5, 0.34, 1.72, 1.72], [2.28, 0.34, 3.5, 1.72]], TLC_HH = 13, TLC_CH = 21;   // le due sale, la loro altezza e quella della palazzina del controllo
function drawServerFarm(c, ax, ay, base, r, on) { withRotRect(4, 3, () => drawServerFarm43(c, ax, ay, base, r, on)); }
function drawServerFarm43(c, ax, ay, base, r, on) {
  agSet(c, ax, ay, base, r);
  const G = { l: '#7fb4cc', r: '#56869f', hl: '#9cc9dc', hr: '#6d99b0' };
  const CB = [1.72, 0.62, 2.28, 1.86], GH = [1.44, 2.5, 1.72, 2.78], HH = TLC_HH, CH = TLC_CH;
  groundRect(c, ax, ay, base, [0.03, 0.03, 3.97, 2.97], r, '#c9c6bd');
  groundRect(c, ax, ay, base, [0.06, 0.06, 3.94, 0.28], r, '#5ead49');                                  // prato dietro
  groundRect(c, ax, ay, base, [1.8, 1.86, 2.2, 2.97], r, '#8d9096');                                    // viale d'ingresso
  groundRect(c, ax, ay, base, [0.3, 2.18, 1.4, 2.9], r, '#8d9096');                                     // parcheggio
  groundRect(c, ax, ay, base, [2.62, 2.14, 3.88, 2.88], r, '#b9b4a6');                                  // ghiaia dei trasformatori
  groundRect(c, ax, ay, base, [0.06, 0.34, 0.46, 1.78], r, '#b4b0a6'); groundRect(c, ax, ay, base, [3.54, 0.34, 3.94, 2.0], r, '#b4b0a6');   // piazzole degli impianti
  groundRect(c, ax, ay, base, [1.5, 1.86, 2.5, 2.1], r, '#dcd8cd');                                     // piazzetta dell'atrio
  if (DETAIL) {
    for (const u of [0.56, 0.84, 1.12]) groundLine(c, ax, ay, base, r, [[u, 2.26], [u, 2.86]], 'rgba(255,255,255,0.85)', 0.6);
    groundLine(c, ax, ay, base, r, [[2, 2.12], [2, 2.95]], 'rgba(255,255,255,0.55)', 0.5);
    for (const v of [0.58, 1.02, 1.46]) groundLine(c, ax, ay, base, r, [[0.42, v], [0.5, v]], '#4f8fc0', 1.1);   // tubi dell'acqua fredda verso la sala
    groundLine(c, ax, ay, base, r, [[3.2, 2.3], [3.2, 1.9], [3.0, 1.74]], '#5a5f67', 0.8);              // cavi dai trasformatori
  }
  const F = pgFence([[[0.06, 0.06], [3.94, 0.06]], [[0.06, 0.06], [0.06, 2.94]], [[3.94, 0.06], [3.94, 2.94]], [[0.06, 2.94], [1.78, 2.94]], [[2.22, 2.94], [3.94, 2.94]]], 4, 3, 4);
  F.back();
  // una sala dei server: corpo a pannelli con la fascia blu e i led, sul tetto sei condizionatori
  const hall = (B, k) => {
    const side = k ? '+u' : '-u', a0 = B[0], a1 = B[2];
    const roof = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const u = B[0] + 0.12 + i * 0.37, v = B[1] + 0.2 + j * 0.56; roof.push(ofHvac([u, v, u + 0.26, v + 0.36], HH, 2.4)); }
    return { group: [
      { box: B, h: HH, col: TLC_PANEL, doors: [
        { face: '+v', a: a0 + 0.14, b: a0 + 0.28, z1: 5.6, color: '#5d6670', door: true, lamp: false },
        { face: '+v', a: a1 - 0.5, b: a1 - 0.14, z1: 7.2, color: '#8a9199', paint: heLouvre('#a3a9b0') },
        { face: '-v', a: a0 + 0.14, b: a0 + 0.42, z0: 3.6, z1: 8, color: '#6f757d', paint: heLouvre('#8a9098') }, { face: '-v', a: a0 + 0.62, b: a0 + 0.9, z0: 3.6, z1: 8, color: '#6f757d', paint: heLouvre('#8a9098') },
        { face: side, a: B[1] + 0.1, b: B[1] + 0.34, z0: 3.6, z1: 8, color: '#6f757d', paint: heLouvre('#8a9098') }, { face: side, a: B[1] + 0.42, b: B[1] + 0.66, z0: 3.6, z1: 8, color: '#6f757d', paint: heLouvre('#8a9098') },
        { face: side, a: B[3] - 0.24, b: B[3] - 0.1, z1: 5.6, color: '#5d6670', door: true, lamp: false },
      ], after(bx, top) {
        if (DETAIL) agRibs(B, 0.8, HH - 3, 0.13, '#aab1b8', 0.28);
        pgBand(B, HH - 2.8, HH - 1.1, TLC_BLUE);
        for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); lsQuad(f, B, a + 0.05, b - 0.05, 1.5, 2.1, on ? TLC_CYAN : '#7f8a92'); }   // riga di led
        if (DETAIL) { tlRackSign('+v', B, (a0 + a1) / 2 - 0.02, 6.4, on); tlRackSign(side, B, B[3] - 0.48, 6.4, on); }
        agFlatRoof(B, top, '#a9afb5', '#f4f6f8');
      } },
      ...roof,
    ] };
  };
  const chill = i => {   // gruppo frigorifero con le due ventole
    const B = [0.12, 0.4 + i * 0.44, 0.42, 0.72 + i * 0.44], cu = 0.27, cv = B[1] + 0.16;
    return { group: [
      { box: B, h: 5.6, col: hflat('#d5d9dc', '#aeb4ba', '#c3c8cd'), after() { pgLouvres(B, 1.4, 4.6, 0.8, '#7f868e', 0.4); } },
      { box: [cu - 0.1, cv - 0.1, cu + 0.1, cv + 0.1], z: 5.6, h: 0.6, draw() { if (on && DETAIL) animSeen = true; const sp = on ? animT * 7 + i : 0.5 + i; pgFan(cu - 0.07, cv, 5.7, 0.058, sp); pgFan(cu + 0.07, cv, 5.7, 0.058, sp + 1); } },
    ] };
  };
  const gen = i => {   // generatore diesel nel suo container, con lo scarico
    const B = [3.6, 0.42 + i * 0.6, 3.9, 0.9 + i * 0.6];
    return { group: [
      { box: B, h: 6.4, col: hflat('#55705f', '#41584a', '#62806d'), doors: [
        { face: '-u', a: B[1] + 0.08, b: B[1] + 0.26, z0: 1.6, z1: 5, color: '#33453a', paint: heLouvre('#496052') }, { face: '+u', a: B[1] + 0.08, b: B[1] + 0.4, z0: 1.6, z1: 5, color: '#33453a', paint: heLouvre('#496052') },
        { face: '+v', a: 3.66, b: 3.84, z1: 5.4, color: '#33453a', door: true, lamp: false }, { face: '-v', a: 3.66, b: 3.84, z0: 1.6, z1: 5, color: '#33453a', paint: heLouvre('#496052') },
      ], after() { if (DETAIL) agRibs(B, 0.6, 6, 0.08, '#33453a', 0.2); } },
      { box: [3.79, B[1] + 0.1, 3.85, B[1] + 0.16], z: 6.4, h: 4.2, cyl: true, col: { l: '#9aa1a9', r: '#6f767e', t: '#3a3f47' } },
    ] };
  };
  drawParts2(c, ax, ay, base, r, [
    hall(TLC_HALLS[0], 0), hall(TLC_HALLS[1], 1),
    // palazzina del controllo: vetro, atrio, fascia blu con la scritta, parabola e antenna sul tetto
    { group: [
      { box: CB, h: CH, col: hflat('#dfe6ea', '#b8c3ca', '#cfd8dd'), doors: [
        { face: '+v', a: 1.82, b: 2.18, z0: 0.5, z1: 6.8, color: '#2c3a42', paint: ofLobby(TLC_BLUE) },
        { face: '+v', a: 1.95, b: 2.05, z0: 0.5, z1: 5.8, color: '#a9d6e6', door: true, slide: true },
        { face: '+v', a: 1.78, b: 2.22, z0: 8, z1: 12, color: G.l, paint: ofGlass(G, 0.11) }, { face: '+v', a: 1.78, b: 2.22, z0: 13.2, z1: 17.4, color: G.l, paint: ofGlass(G, 0.11) },
        { face: '-v', a: 1.78, b: 2.22, z0: 2.4, z1: 6.4, color: G.l, paint: ofGlass(G, 0.11) }, { face: '-v', a: 1.78, b: 2.22, z0: 8, z1: 12, color: G.l, paint: ofGlass(G, 0.11) }, { face: '-v', a: 1.78, b: 2.22, z0: 13.2, z1: 17.4, color: G.l, paint: ofGlass(G, 0.11) },
        { face: '+u', a: 0.72, b: 1.78, z0: 13.8, z1: 17.4, color: G.l, paint: ofGlass(G, 0.11) }, { face: '-u', a: 0.72, b: 1.78, z0: 13.8, z1: 17.4, color: G.l, paint: ofGlass(G, 0.11) },
        { face: '+u', a: 1.74, b: 1.84, z0: 2.4, z1: 6.4, color: G.l }, { face: '-u', a: 1.74, b: 1.84, z0: 2.4, z1: 6.4, color: G.l },
      ], after(bx, top) {
        pgBand(CB, CH - 3, CH - 0.5, TLC_BLUE);
        lsLetters('+v', CB, 1.83, 2.17, CH - 1.75, 1.8, 'DATA', '#ffffff'); lsLetters('-v', CB, 1.83, 2.17, CH - 1.75, 1.8, 'DATA', '#ffffff');
        lsLetters('+u', CB, 1.0, 1.5, CH - 1.75, 1.8, 'DATA', '#ffffff'); lsLetters('-u', CB, 1.0, 1.5, CH - 1.75, 1.8, 'DATA', '#ffffff');
        agFlatRoof(CB, top, '#a3a9af', '#f4f6f8');
      } },
      heDish(1.86, 0.84, CH), ofHvac([1.94, 1.2, 2.18, 1.46], CH, 2.6),
      { box: [2.12, 0.76, 2.18, 0.82], z: CH, h: 11, draw() { const p = agP(2.15, 0.79, CH); enLn(p, [p[0], p[1] - 11], '#6b727a', 0.6); if (DETAIL) for (const y of [5, 7.5, 10]) enLn([p[0] - 1.4, p[1] - y], [p[0] + 1.4, p[1] - y], '#6b727a', 0.4); R_C.fillStyle = on ? '#ff5a48' : '#6b3a36'; R_C.fillRect(p[0] - 0.5, p[1] - 12, 1, 1); } },
    ] },
    { group: [   // pensilina dell'atrio
      { box: [1.84, 1.86, 2.16, 2.06], z: 7, h: 0.9, col: hflat(TLC_BLUE, shadeC(TLC_BLUE, -0.2), shadeC(TLC_BLUE, 0.12)) },
      { box: [1.85, 2.03, 1.87, 2.05], h: 7, draw() { enLn(agP(1.86, 2.04, 0), agP(1.86, 2.04, 7), '#5a6068', 0.9); } },
      { box: [2.13, 2.03, 2.15, 2.05], h: 7, draw() { enLn(agP(2.14, 2.04, 0), agP(2.14, 2.04, 7), '#5a6068', 0.9); } },
    ] },
    chill(0), chill(1), chill(2),
    gen(0), gen(1),
    // serbatoio del gasolio
    { box: [3.62, 1.68, 3.86, 1.92], h: 7, cyl: true, col: { l: '#eef0f1', r: '#c3c8cd', t: '#d9dcdf', band: [0.55, 0.7], bandColor: TLC_RED } },
    // guardiola con la sbarra
    { box: GH, h: 5.6, col: TLC_WHITE, doors: [
      { face: '+u', a: 2.54, b: 2.74, z0: 2.2, z1: 4.6, color: G.l }, { face: '+v', a: 1.48, b: 1.68, z0: 2.2, z1: 4.6, color: G.l },
      { face: '-u', a: 2.54, b: 2.74, z0: 2.2, z1: 4.6, color: G.l }, { face: '-v', a: 1.48, b: 1.56, z1: 4.8, color: '#5d6670', door: true, lamp: false }, { face: '-v', a: 1.6, b: 1.68, z0: 2.2, z1: 4.6, color: G.l },
    ], after(bx, top) { pgBand(GH, 4.7, 5.3, TLC_BLUE); agFlatRoof(GH, top, '#a3a9af', '#f4f6f8'); } },
    { box: [1.74, 2.62, 2.2, 2.66], h: 3.2, draw() {   // sbarra bianca e rossa
      const a = agP(1.76, 2.64, 0), b = agP(1.76, 2.64, 2.8), e = agP(2.18, 2.64, 2.8); enLn(a, b, '#5a6068', 1.2);
      for (let i = 0; i < 6; i++) { const f0 = i / 6, f1 = (i + 1) / 6; enLn([b[0] + (e[0] - b[0]) * f0, b[1] + (e[1] - b[1]) * f0], [b[0] + (e[0] - b[0]) * f1, b[1] + (e[1] - b[1]) * f1], i % 2 ? '#f4f5f3' : TLC_RED, 0.9); }
    } },
    // trasformatori e quadro
    enTransformer([2.74, 2.3, 3.04, 2.56], 6), enTransformer([3.16, 2.3, 3.46, 2.56], 6),
    { box: [3.6, 2.28, 3.8, 2.6], h: 5.4, col: hflat('#7d8a80', '#5f6b62', '#93a096'), doors: [{ face: '+v', a: 3.64, b: 3.76, z1: 4.6, color: '#4f5a52', door: true, lamp: false }, { face: '-u', a: 2.34, b: 2.54, z0: 1.4, z1: 4.2, color: '#4f5a52' }, { face: '+u', a: 2.34, b: 2.54, z0: 1.4, z1: 4.2, color: '#4f5a52' }] },
    // insegna bassa accanto al viale
    { box: [2.3, 2.74, 2.58, 2.8], h: 4.4, col: hflat('#2f3a48', '#232c38', '#3b4858'), after() {
      const B = [2.3, 2.74, 2.58, 2.8];
      for (const f of ['+v', '-v']) if (sbSeen(f)) { lsQuad(f, B, 2.32, 2.56, 0.7, 1.2, TLC_CYAN); lsLetters(f, B, 2.33, 2.55, 2.9, 1.9, 'DATA', '#ffffff'); }
    } },
    agVehicle('car', 0.42, 2.56, true), agVehicle('car', 0.7, 2.56, true), agVehicle('car', 0.98, 2.56, true), agVehicle('car', 1.26, 2.56, true),
    svBush(0.3, 0.17, 0.05), svBush(1.1, 0.17, 0.05), svBush(2.0, 0.17, 0.05), svBush(2.9, 0.17, 0.05), svBush(3.7, 0.17, 0.05),
    svLamp(0.16, 2.86, 11), svLamp(2.36, 2.2, 11), svLamp(3.84, 2.04, 11),
  ]);
  F.front();
}

// ---- di notte (da nightComposite in daynight.js, somma 'lighter'): le luci rosse in cima all'antenna e alla torre
// (ferme: di notte il gioco fermo non si ridisegna) e la riga di led azzurri delle sale dei server ----
function telecomNightGlow(c, T, z, k, W, H) {
  if (z < 0.5) return;
  let keep = null;
  const red = typeof nightRedSprite === 'function' ? nightRedSprite() : null;
  for (const b of game.buildings.values()) {
    if (!NET_KINDS[b.kind] || b.build || b.fire || b.dmg || !netLive(b)) continue;
    const D = BUILDINGS[b.kind], base = game.map[b.ay][b.ax].elev, d = b.ax + b.ay + D.w + D.h - 2;
    const m = iso(b.ax, b.ay, D.w / 2, D.h / 2, base), cx = m[0] * z + T.e, cy = m[1] * z + T.f;
    if (cx < -120 * z || cx > W + 120 * z || cy < -40 * z || cy > H + 190 * z) continue;
    if (!keep) keep = [SB_R, SB_X, SB_Y, SB_B, R_C];
    const S = q => [q[0] * z + T.e, q[1] * z + T.f];
    const dot = (q, s, a) => { if (!red || nightHidden(q[0], q[1], d)) return; const p = S(q), r = s * z; c.globalAlpha = a * k; c.drawImage(red, p[0] - r, p[1] - r, 2 * r, 2 * r); };
    if (b.kind === 'radioMast') withRotSize(1, () => { agSet(c, b.ax, b.ay, base, b.rot || 0); dot(agP(TLC_MAST.cu, TLC_MAST.cv, TLC_MAST.top - 1), 3.6, 0.95); });
    else if (b.kind === 'telecomTower') {
      agSet(c, b.ax, b.ay, base, b.rot || 0);
      const X = TLC_TOWER, p = agP(X.cu, X.cv, 0), rp = 0.43 * TW * 0.7071;
      dot([p[0], p[1] - X.top], 4.4, 0.95); dot([p[0] - rp + 0.4, p[1] - X.zs - 12.2], 2.8, 0.85); dot([p[0] + rp - 0.4, p[1] - X.zs - 12.2], 2.8, 0.85);
    } else withRotRect(4, 3, () => {
      agSet(c, b.ax, b.ay, base, b.rot || 0);
      c.strokeStyle = '#7fe0ff'; c.lineWidth = Math.max(1, 0.8 * z); c.lineCap = 'butt'; c.globalAlpha = 0.6 * k;
      c.beginPath();
      for (const B of TLC_HALLS) for (const f of ['+v', '-v']) {   // solo davanti e dietro: i fianchi hanno davanti la palazzina del controllo, i gruppi frigoriferi o i generatori
        if (!sbSeen(f)) continue;
        const [a, e0] = agFaceSpan(f, B), e = f !== '+v' ? e0 : B === TLC_HALLS[1] ? Math.min(e0, 2.74) : Math.min(e0, 1.62);   // davanti alla sala di destra ci sono i trasformatori, a quella di sinistra la pensilina
        const q0 = agFacePt(f, B, a + 0.05, 1.8), q1 = agFacePt(f, B, e - 0.05, 1.8);
        if (nightHidden((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2, d)) continue;
        const p0 = S(q0), p1 = S(q1); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]);
      }
      c.stroke();
      dot(agP(2.15, 0.79, TLC_CH + 11.5), 2.6, 0.8);
    });
  }
  if (keep) [SB_R, SB_X, SB_Y, SB_B, R_C] = keep;
  c.globalAlpha = 1; c.lineCap = 'butt';
}
