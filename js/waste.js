// ---------- Rifiuti e riciclaggio (richiesta dell'utente del 04/12) ----------
// Disegni: discarica 4x4 (cumulo che cresce, poi collina verde quando è chiusa), inceneritore 2x2,
// centro di riciclaggio 3x3. Il camion della spazzatura è in drawVehicle (kind 'garbage').

const WS_TRASH = ['#f2f2f2', '#3a6fd0', '#2b2b2b', '#d94141', '#e8c23a', '#6fbf5a', '#c98b4a', '#9aa1aa'];

// strato di un cumulo: ellisse irregolare alla quota z (pixel), con lo spessore scuro sotto
function wsLayer(c, ax, ay, base, r, cu, cv, ru, rv, z, top, side, seed, specks) {
  const pts = [];
  for (let k = 0; k < 22; k++) {
    const t = k / 22 * Math.PI * 2, w = 1 + 0.09 * Math.sin(t * 3 + seed) + 0.06 * Math.sin(t * 5 + seed * 2);
    pts.push([cu + Math.cos(t) * ru * w, cv + Math.sin(t) * rv * w]);
  }
  const P = (u, v, zz) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base + zz / STEP); };
  // 09/12 (controllo dello stile): il fianco era un poligono piatto di un colore solo, senza spigoli. Ora è una parete
  // vera come quelle del terreno e degli edifici: una faccia per tratto, più chiara verso +v e più scura verso +u,
  // con il bordo chiaro in cima e la riga scura alla base
  const zb = Math.max(0, z - 4.5), W = pts.map(([u, v]) => rotUV(u, v, r)), n = pts.length, quads = [];
  for (let k = 0; k < n; k++) {
    const a = W[k], b2 = W[(k + 1) % n], nu = b2[1] - a[1], nv = a[0] - b2[0];   // normale verso fuori (i punti girano in senso orario sullo schermo)
    const L = Math.hypot(nu, nv) || 1, fu = nu / L, fv = nv / L;
    if (fu + fv <= 0.02) continue;
    quads.push({ k, d: (a[0] + b2[0] + a[1] + b2[1]) / 2, t: (fv - fu + 1) / 2 });
  }
  quads.sort((q1, q2) => q1.d - q2.d);
  const Q = k => { const [u0, v0] = pts[k], [u1, v1] = pts[(k + 1) % n]; return [P(u0, v0, zb), P(u1, v1, zb), P(u1, v1, z), P(u0, v0, z)]; };
  for (const q of quads) sbFill(c, Q(q.k), shadeC(side, 0.34 * q.t - 0.14));
  sbFill(c, pts.map(([u, v]) => P(u, v, z)), top);
  if (!DETAIL) return;
  for (const q of quads) { const g = Q(q.k); aline(c, g[3], g[2], '#ffffff', 0.32); aline(c, g[0], g[1], '#000000', 0.3); }
  if (!specks) return;
  for (let i = 0; i < specks.n; i++) {   // sacchetti e pezzi colorati (sempre uguali per quel cumulo)
    const a = hash(i, seed * 7 | 0, 11) * Math.PI * 2, d = Math.sqrt(hash(i, seed * 7 | 0, 12)) * 0.82;
    const p = P(cu + Math.cos(a) * ru * d, cv + Math.sin(a) * rv * d, z);
    c.fillStyle = specks.cols[(hash(i, seed * 3 | 0, 13) * specks.cols.length) | 0];
    const s = 0.7 + hash(i, 5, 14) * 0.8;
    c.fillRect(p[0] - s / 2, p[1] - s / 2, s, s * 0.8);
  }
}

// gabbiani che girano sopra la discarica
function wsGulls(c, x, y, n, seed) {
  if (!DETAIL) return;
  animSeen = true;
  c.strokeStyle = '#ffffff'; c.lineWidth = 0.7;
  for (let i = 0; i < n; i++) {
    const t = animT * (0.35 + 0.1 * i) + i * 2.1 + seed, R = 7 + i * 3;
    const gx = x + Math.cos(t) * R, gy = y - 8 - i * 3 + Math.sin(t) * R * 0.4, fl = Math.sin(animT * 9 + i) * 0.8;
    c.beginPath(); c.moveTo(gx - 1.8, gy - fl); c.lineTo(gx, gy + 0.4); c.lineTo(gx + 1.8, gy - fl); c.stroke();
  }
}

// ---------- Disegni del settore dei rifiuti (rifatti con più dettagli il 08/12, richiesta dell'utente) ----------
// Seguono docs/come-disegnare-edifici.md: agSet + pezzi di drawParts2, davanti (+v) l'entrata, mezzi a mano con vehKitAt.

// ruspa cingolata: cingoli con le maglie e le ruote, motore giallo, cabina di vetro con il tettuccio, lama davanti,
// ripper dietro, marmitta (muso verso +u, o +v con alongV)
function wsDozerDraw(u, v, alongV, z = 0, sc = 1.2) {
  const K = vehKitAt(u, v, alongV, sc, z), { LP, ln, front, nearSide, lit } = K;
  const Y = '#f2c230', L = 0.13, TW = 0.1, TI = 0.06;
  K.shadow(L + 0.04, 0.12);
  const track = s => {   // cingolo: blocco scuro con le maglie e le ruote sul fianco che si vede
    const w0 = s > 0 ? TI : -TW, w1 = s > 0 ? TW : -TI;
    K.prism(-L, L, w0, w1, 0, 2.3, '#2b2b30', '#3a3a40');
    if (!DETAIL || s !== nearSide) return;
    const w = s * TW * 1.01;
    for (let k = 0; k <= 9; k++) { const a = -L + k * 2 * L / 9; ln(LP(a, w, 0.1), LP(a, w, 2.2), '#4a4a52', 0.3); }
    for (const a of [-L * 0.65, -L * 0.2, L * 0.25, L * 0.7]) { const p = LP(a, w + 0.002 * s, 1.1); R_C.fillStyle = '#6b7077'; R_C.beginPath(); R_C.arc(p[0], p[1], 0.7, 0, Math.PI * 2); R_C.fill(); }
  };
  const blade = () => {   // lama: lastra larga leggermente curva con i bracci
    K.prism(L + 0.015, L + 0.04, -0.13, 0.13, 0.2, 3.8, '#c9a42a', '#e8c23a');
    if (DETAIL) { for (const s of [-1, 1]) ln(LP(L * 0.3, s * 0.075, 2.2), LP(L + 0.015, s * 0.08, 1.6), '#3a3a40', 0.6); ln(LP(L + 0.041, -0.12, 0.5), LP(L + 0.041, 0.12, 0.5), '#8a9098', 0.5); }
  };
  const body = () => {
    K.prism(-L, -L * 0.15, -0.065, 0.065, 2.0, 4.0, Y);               // dietro (sotto la cabina)
    K.prism(-L * 0.15, L * 0.8, -0.055, 0.055, 2.0, 4.8, Y);           // cofano del motore
    if (DETAIL) for (let k = 0; k < 3; k++) ln(LP(L * 0.1 + k * 0.025, nearSide * 0.0555, 2.6), LP(L * 0.1 + k * 0.025, nearSide * 0.0555, 4.2), '#b88f18', 0.4);   // griglia sul fianco
    const C = { a0: -L * 0.95, a1: -L * 0.15, t0: -L * 0.9, t1: -L * 0.25 };
    K.part(C.a0, C.a1, C.t0, C.t1, 0.06, 0.055, 4.0, 8.6, n => lit(n) ? '#a9d8ec' : '#86b6cc', Y);   // cabina di vetro
    K.prism(C.t0 - 0.01, C.t1 + 0.01, -0.062, 0.062, 8.6, 9.2, Y, '#ffd95a');                        // tettuccio
    if (DETAIL) { ln(LP((C.a0 + C.a1) / 2, nearSide * 0.06, 4.0), LP((C.t0 + C.t1) / 2, nearSide * 0.055, 8.6), '#3a3a40', 0.5); ln(LP(C.a0 + 0.01, nearSide * 0.06, 5), LP(C.t0 + 0.005, nearSide * 0.055, 8.2), 'rgba(255,255,255,0.5)', 0.35); }
    const ex = LP(L * 0.55, -0.03, 4.8), ex1 = LP(L * 0.55, -0.03, 8.0); ln(ex, ex1, '#2b2b30', 0.7);   // marmitta
    if (DETAIL) for (const s of [-1, 1]) ln(LP(-L, s * 0.04, 2.4), LP(-L - 0.045, s * 0.04, 0.2), '#3a3a40', 0.6);   // ripper
  };
  const far = -nearSide;
  if (!front) blade();
  track(far); body(); track(nearSide);
  if (front) blade();
}
// cassone scarrabile aperto: fondo stretto, testate inclinate, dentro il materiale con i pezzi colorati
function wsSkip(u, v, col, load, alongV = false, z = 0) {
  const lw = 0.17, hw = 0.1, H = 5;
  return { box: alongV ? [u - hw - 0.02, v - lw - 0.04, u + hw + 0.02, v + lw + 0.04] : [u - lw - 0.04, v - hw - 0.02, u + lw + 0.04, v + hw + 0.02], h: H, z, draw() {
    const c = R_C, P = (a, w, zz) => alongV ? agP(u + w, v + a, z + zz) : agP(u + a, v + w, z + zz);
    const along = alongV ? 'v' : 'u', side = alongV ? 'u' : 'v';
    const endF = sbSeen('+' + along) ? 1 : -1, sideF = sbSeen('+' + side) ? 1 : -1;
    const dark = shadeC(col, -0.25);
    // interno: fondo e le due pareti lontane
    sbFill(c, [P(-lw, -hw, 0.6), P(lw, -hw, 0.6), P(lw, hw, 0.6), P(-lw, hw, 0.6)], '#2b2b30');
    sbFill(c, [P(-lw - 0.04, -sideF * hw, H), P(lw + 0.04, -sideF * hw, H), P(lw, -sideF * hw, 0.6), P(-lw, -sideF * hw, 0.6)], dark);
    sbFill(c, [P(-endF * (lw + 0.04), -hw, H), P(-endF * (lw + 0.04), hw, H), P(-endF * lw, hw, 0.6), P(-endF * lw, -hw, 0.6)], shadeC(col, -0.15));
    if (load) {   // materiale: mucchio con i pezzi
      const lz = H - 1.2, pts = [P(-lw, -hw * 0.9, lz), P(lw, -hw * 0.9, lz), P(lw, hw * 0.9, lz), P(-lw, hw * 0.9, lz)];
      sbFill(c, pts, load[0]);
      if (DETAIL) for (let i = 0; i < 16; i++) { const q = P(-lw + 0.02 + hash(i, u * 9 | 0, 31) * (2 * lw - 0.04), -hw * 0.8 + hash(i, v * 9 | 0, 32) * hw * 1.6, lz + 0.4); c.fillStyle = load[1 + (i % (load.length - 1))]; c.fillRect(q[0] - 0.5, q[1] - 0.35, 1, 0.7); }
    }
    // pareti vicine
    sbFill(c, [P(-lw - 0.04, sideF * hw, H), P(lw + 0.04, sideF * hw, H), P(lw, sideF * hw, 0), P(-lw, sideF * hw, 0)], col);
    sbFill(c, [P(endF * (lw + 0.04), -hw, H), P(endF * (lw + 0.04), hw, H), P(endF * lw, hw, 0), P(endF * lw, -hw, 0)], shadeC(col, -0.1));
    if (DETAIL) {
      aline(c, P(-lw - 0.04, sideF * hw, H), P(lw + 0.04, sideF * hw, H), shadeC(col, 0.3), 0.6);
      for (const a of [-lw * 0.5, 0, lw * 0.5]) aline(c, P(a, sideF * hw * 1.01, 0.3), P(a * 1.1, sideF * hw * 1.01, H - 0.3), dark, 0.5);   // nervature
      aline(c, P(endF * (lw + 0.02), -hw * 0.5, H - 1), P(endF * (lw + 0.04), hw * 0.5, H - 1), '#3a3a40', 0.5);   // gancio
    }
  } };
}
// balla pressata con i fili (carta, cartone, plastica, lattine): colori in [base, pezzi...]
function wsBale(u, v, cols, z = 0) {
  return { box: [u - 0.1, v - 0.08, u + 0.1, v + 0.08], h: 4.5, z, col: hflat(cols[0], shadeC(cols[0], -0.18), shadeC(cols[0], 0.1)), after(bx, top) {
    if (!DETAIL) return;
    const B = [u - 0.1, v - 0.08, u + 0.1, v + 0.08];
    for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) {
      const [a, b] = agFaceSpan(f, B);
      for (let i = 0; i < 7; i++) { const t = a + (b - a) * hash(i, u * 50 | 0, 41), zz = z + 0.5 + hash(i, v * 50 | 0, 42) * 3.5, p = agFacePt(f, B, t, zz); R_C.fillStyle = cols[1 + (i % (cols.length - 1))]; R_C.fillRect(p[0] - 0.45, p[1] - 0.3, 0.9, 0.6); }
      for (const t of [a + (b - a) * 0.3, a + (b - a) * 0.7]) aline(R_C, agFacePt(f, B, t, z), agFacePt(f, B, t, z + 4.5), '#2b2b30', 0.4);
    }
    for (const du of [-0.03, 0.03]) aline(R_C, sbP(u + du, v - 0.08, top), sbP(u + du, v + 0.08, top), '#2b2b30', 0.4);
  } };
}
// simbolo del riciclo (tre frecce in cerchio) dipinto su una faccia
function wsRecycleSign(g, col = '#2f8a3f') {
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 3.2, 0, Math.PI * 2); g.fill();
  g.strokeStyle = col; g.lineWidth = 0.75; g.fillStyle = col;
  for (let k = 0; k < 3; k++) {
    const a0 = k * 2.094 - 1.3, a1 = a0 + 1.55;
    g.beginPath(); g.arc(0, 0, 2.0, a0, a1); g.stroke();
    const ex = Math.cos(a1) * 2.0, ey = Math.sin(a1) * 2.0, tx = -Math.sin(a1), ty = Math.cos(a1);
    g.beginPath(); g.moveTo(ex + tx * 0.9, ey + ty * 0.9); g.lineTo(ex - Math.cos(a1) * 0.7, ey - Math.sin(a1) * 0.7); g.lineTo(ex + Math.cos(a1) * 0.7, ey + Math.sin(a1) * 0.7); g.closePath(); g.fill();
  }
}
// gabbiano sul tetto o sui cassoni? no: solo quelli in volo (wsGulls)

// ---- Discarica 4x4 ----
// fill = 0..1 quanto è piena; closed = chiusa e coperta (collina verde con i pozzi del biogas e la torcia)
function drawLandfill(c, ax, ay, base, r, fill, closed) { withRotSize(4, () => drawLandfill4(c, ax, ay, base, r, fill, closed)); }
function drawLandfill4(c, ax, ay, base, r, fill = 0.5, closed = false) {
  agSet(c, ax, ay, base, r);
  const P = (u, v, z) => agP(u, v, z);
  groundPoly(c, ax, ay, base, r, [[0.08, 0.08], [3.92, 0.08], [3.92, 3.92], [0.08, 3.92]], closed ? '#6f9a4a' : '#8f7a55');
  if (!closed) {
    groundPoly(c, ax, ay, base, r, ellipsePts(2.0, 1.55, 1.78, 1.33, 28, 0.05), '#3a3f47', '#2b2f36');   // telo nero della fossa
    groundPoly(c, ax, ay, base, r, ellipsePts(2.0, 1.55, 1.7, 1.26, 28, 0.05), '#5a5048');
    groundPoly(c, ax, ay, base, r, ellipsePts(3.35, 3.0, 0.42, 0.3, 16, 0.1), '#56633a', '#2b2f36');        // vasca del percolato
    if (DETAIL) groundPoly(c, ax, ay, base, r, ellipsePts(3.3, 2.96, 0.3, 0.2, 14, 0.1), '#6a7a44');
  }
  groundPath(c, ax, ay, base, r, [[1.6, 3.95], [1.6, 3.2], [2.0, 2.75]], 0.42, closed ? '#a89a7a' : '#7a6a4c');
  // pesa: piastra d'acciaio con il bordo a strisce gialle e nere
  groundRect(c, ax, ay, base, [1.32, 3.2, 1.88, 3.74], r, '#6b7077');
  if (DETAIL) {
    for (let k = 0; k < 6; k++) groundLine(c, ax, ay, base, r, [[1.34, 3.24 + k * 0.09], [1.86, 3.24 + k * 0.09]], '#7a8088', 0.4);
    for (let k = 0; k < 7; k++) { const u = 1.32 + k * 0.08; groundLine(c, ax, ay, base, r, [[u, 3.2], [u + 0.04, 3.2]], k % 2 ? '#2b2b30' : '#f2c230', 1.0); groundLine(c, ax, ay, base, r, [[u, 3.74], [u + 0.04, 3.74]], k % 2 ? '#2b2b30' : '#f2c230', 1.0); }
  }
  const fence = (u0, v0, u1, v1, net) => ({ box: [Math.min(u0, u1) - 0.02, Math.min(v0, v1) - 0.02, Math.max(u0, u1) + 0.02, Math.max(v0, v1) + 0.02], h: net ? 11 : 5, draw() {
    const H = net ? 11 : 5, n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.32));
    if (net && DETAIL) {   // rete alta contro le cartacce che vola via
      const q = [P(u0, v0, 1), P(u1, v1, 1), P(u1, v1, H), P(u0, v0, H)];
      sbFill(c, q, 'rgba(60,70,60,0.18)');
      for (let z = 2; z < H; z += 1.5) aline(c, P(u0, v0, z), P(u1, v1, z), 'rgba(40,50,40,0.35)', 0.3);
    }
    for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n, v = v0 + (v1 - v0) * k / n; aline(c, P(u, v, 0), P(u, v, H), '#5a5e66', 0.9); }
    aline(c, P(u0, v0, H - 0.4), P(u1, v1, H - 0.4), '#7a8088', 0.8);
    if (DETAIL && !net) for (const zz of [1.5, 3]) aline(c, P(u0, v0, zz), P(u1, v1, zz), '#9aa1aa', 0.35);
  } });
  const parts = [
    fence(0.12, 0.12, 3.88, 0.12, !closed), fence(0.12, 0.12, 0.12, 3.88), fence(3.88, 0.12, 3.88, 3.88),
    fence(0.12, 3.88, 1.3, 3.88), fence(1.9, 3.88, 3.88, 3.88),
  ];
  // cumulo a strati con la rampa che sale; ruspa, gabbiani e un camion che scarica in cima
  const H = closed ? 26 : 4 + fill * 24, Ls = Math.max(1, Math.round(1 + (closed ? 1 : fill) * 5));
  parts.push({ box: [0.35, 0.3, 3.65, 2.8], h: H, draw() {
    let z = 0;
    for (let i = 0; i < Ls; i++) {
      const k = 1 - i / (Ls + 0.6);
      z = (i + 1) / Ls * H;
      if (closed) wsLayer(c, ax, ay, base, r, 2.0, 1.55, 1.6 * k, 1.2 * k, z, i % 2 ? '#7fb455' : '#77ab4e', '#5d8a3c', 3 + i, { n: 14 + i * 3, cols: ['#9fd06a', '#5f9440', '#e8e070'] });
      else {
        wsLayer(c, ax, ay, base, r, 2.0 + 0.05 * i, 1.55 - 0.04 * i, 1.6 * k, 1.2 * k, z, i % 2 ? '#8a8078' : '#958a7e', '#6d635a', 3 + i, { n: 30 + i * 8, cols: WS_TRASH });
        if (DETAIL && i < Ls - 1) {   // strato di terra di copertura sul bordo (riga chiara)
          const pts = ellipsePts(2.0 + 0.05 * i, 1.55 - 0.04 * i, 1.6 * k * 0.97, 1.2 * k * 0.97, 22).map(([uu, vv]) => P(uu, vv, z));
          R_C.strokeStyle = 'rgba(190,170,120,0.55)'; R_C.lineWidth = 0.7; R_C.beginPath(); pts.forEach((p, j) => j ? R_C.lineTo(p[0], p[1]) : R_C.moveTo(p[0], p[1])); R_C.closePath(); R_C.stroke();
        }
      }
    }
    if (closed) {   // pozzi del biogas con la valvola e la torcia che brucia
      for (const [u, v] of [[1.5, 1.2], [2.5, 1.4], [2.0, 2.0], [1.4, 1.85]]) {
        const zz = z * 0.86, a = P(u, v, zz), b = P(u, v, zz + 5);
        aline(c, a, b, '#c9ced6', 1.1); c.fillStyle = '#e0e4ea'; c.fillRect(b[0] - 1, b[1] - 0.6, 2, 1); c.fillStyle = '#d94141'; c.fillRect(b[0] - 0.5, b[1] + 1.4, 1, 0.8);
      }
    } else if (fill > 0.05) {
      if (fill > 0.3) {   // camion della spazzatura che scarica sulla cima, dietro la ruspa
        const zt = z, p = rotUV(1.55, 1.3, r), bk = rotVec(0, -1, r), mx = ax + p[0], my = ay + p[1];
        drawVehicle(c, { kind: 'garbage', calm: true, pos: { mx, my, h: base + zt / STEP }, pts: [[mx, my], [mx + bk[0], my + bk[1]]], seg: 0 });
      }
      wsDozerDraw(2.3, 1.6, false, z);
    } else wsDozerDraw(2.4, 1.9, false, 0);
    if (!closed && fill > 0.05) { const g = P(2.0, 1.55, z); wsGulls(c, g[0], g[1], 2 + Math.round(fill * 3), ax + ay); }
  } });
  if (closed) parts.push({ box: [3.3, 1.9, 3.4, 2.0], h: 14, col: hflat('#c8cdd2', '#9aa1a9', '#5b6068'), after(bx, top) { oilFlame(P(3.35, 1.95, 15), 0.7); } });   // torcia del biogas
  // ufficio della pesa: casetta col tetto piano, finestre su tutti i lati, insegna verde col simbolo
  const OB = [0.4, 3.12, 1.08, 3.72];
  parts.push({ group: [
    { box: OB, h: 10, col: hflat('#e9e1cf', '#c9bfa9', '#9aa3ad'), doors: [
      { face: '+v', a: 0.52, b: 0.68, z1: 7.2, color: '#5a3d2b' }, ...agWins('+v', [0.76, 0.92], 3.5, 7.5, 0.12), ...agWins('-v', [0.5, 0.8], 3.5, 7.5, 0.16),
      ...agWins('+u', [3.24, 3.48], 3.5, 7.5, 0.14), ...agWins('-u', [3.24, 3.48], 3.5, 7.5, 0.14),
      { face: '+v', a: 0.4, b: 1.08, z0: 8.4, z1: 10, color: '#3f8f4a' }, { face: '+u', a: 3.12, b: 3.72, z0: 8.4, z1: 10, color: '#3f8f4a' },
      { face: '-v', a: 0.4, b: 1.08, z0: 8.4, z1: 10, color: '#3f8f4a' }, { face: '-u', a: 3.12, b: 3.72, z0: 8.4, z1: 10, color: '#3f8f4a' }], after(bx, top) {
      agFlatRoof(OB, top);
      if (DETAIL && sbSeen('+v')) sbOnFace(c, 'v', 0.9, 3.72, SB_B + 9.2 / STEP, 0.32, g => wsRecycleSign(g));
    } },
    { box: [0.6, 3.3, 0.78, 3.46], h: 2, z: 10, col: AGC.steel },
  ] });
  parts.push({ box: [1.2, 3.78, 1.9, 3.84], h: 4, draw() {   // sbarra bianca e rossa
    aline(c, P(1.24, 3.81, 0), P(1.24, 3.81, 4), '#5a5e66', 1);
    for (let k = 0; k < 6; k++) aline(c, P(1.24 + k * 0.11, 3.81, 3.6), P(1.24 + (k + 1) * 0.11, 3.81, 3.6), k & 1 ? '#f2f2f2' : '#d94141', 1.1);
  } });
  if (!closed) {   // cassoni scarrabili pieni e la pompa del percolato
    parts.push(wsSkip(2.6, 3.4, '#3f8f4a', ['#8a8078', ...WS_TRASH]), wsSkip(3.12, 3.4, '#3a6fd0', ['#d8d0bc', '#c9a46a', '#f2f2f2', '#8a6a3c']));
    parts.push({ box: [3.7, 2.82, 3.86, 2.98], h: 5, col: hflat('#7a8088', '#5f646b', '#9aa1a9'), doors: [{ face: '+v', a: 3.74, b: 3.82, z1: 3.5, color: '#3a3f47' }] });
  } else {
    parts.push(partTree(c, ax, ay, base, 3.4, 3.2, 5), partTree(c, ax, ay, base, 2.7, 3.45, 9));
  }
  parts.push(partTree(c, ax, ay, base, 3.55, 0.45, 2), partTree(c, ax, ay, base, 0.45, 0.5, 7));
  drawParts2(c, ax, ay, base, r, parts);
}

// ---- Inceneritore 2x2: brucia i rifiuti e fa corrente ----
// edificio della caldaia alto (lamiera bianca, fascia blu, vetrate), sala di scarico con i portoni e il camion che
// entra in retromarcia, ciminiera rossa e bianca con lo zoccolo, la scaletta e la luce in cima, filtri dei fumi con
// le tramogge, ponte dei tubi, cabina elettrica recintata con il trasformatore e il fulmine
function drawIncinerator(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const BL = '#2f6fb3', HB = [0.12, 0.14, 1.24, 1.02], TB = [0.12, 1.02, 1.24, 1.56];
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#9a9a96');
  groundRect(c, ax, ay, base, [0.12, 1.56, 1.24, 1.96], r, '#7b7f86');
  if (DETAIL) { groundLine(c, ax, ay, base, r, [[0.16, 1.92], [1.2, 1.92]], '#f2d23c', 0.7); for (const u of [0.22, 0.68]) groundLine(c, ax, ay, base, r, [[u, 1.6], [u, 1.9]], '#e8e8e8', 0.5); }
  const win = (f, list, z0, z1, w = 0.12) => agWins(f, list, z0, z1, w);
  const bolt = g => { g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(0.6, -3); g.lineTo(-1.4, 0.4); g.lineTo(0, 0.4); g.lineTo(-0.6, 3); g.lineTo(1.4, -0.6); g.lineTo(0, -0.6); g.closePath(); g.fill(); };
  drawParts2(c, ax, ay, base, r, [
    // caldaia: blocco alto con la lamiera, la fascia blu e le vetrate a nastro
    { group: [
      { box: HB, h: 30, col: hflat('#eceef1', '#c3c7cd', '#9aa3ad'), doors: [
        ...win('-v', [0.24, 0.48, 0.72, 0.96], 15, 21, 0.16), ...win('+u', [0.26, 0.5, 0.74], 15, 21, 0.16), ...win('-u', [0.26, 0.5, 0.74], 15, 21, 0.16),
        ...['+v', '-v'].map(f => ({ face: f, a: 0.12, b: 1.24, z0: 24, z1: 27, color: BL })), ...['+u', '-u'].map(f => ({ face: f, a: 0.14, b: 1.02, z0: 24, z1: 27, color: BL })),
        { face: '-v', a: 0.5, b: 0.8, z1: 9, color: '#a7adb5' },
      ], after(bx, top) {
        agRibs(HB, 0, 23.5, 0.05, '#aab0b8'); agFlatRoof(HB, top, '#8f969e'); agRollerLines('-v', HB, 0.5, 0.8, 0, 9);
        if (DETAIL && sbSeen('+v')) sbOnFace(c, 'v', 0.68, 1.02, SB_B + 25.5 / STEP, 0.42, g => { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 3.6, 0, Math.PI * 2); g.fill(); bolt(g); });
      } },
      { box: [0.3, 0.3, 0.6, 0.54], h: 4, z: 30, col: AGC.steel }, { box: [0.8, 0.6, 1.02, 0.84], h: 3, z: 30, col: AGC.steel },
    ] },
    // sala di scarico: più bassa, due portoni a doghe e l'insegna col fulmine
    { box: TB, h: 15, col: hflat('#dadde1', '#b4b9bf', '#8f969e'), doors: [
      { face: '+v', a: 0.2, b: 0.56, z1: 11, color: '#c9ced6' }, { face: '+v', a: 0.72, b: 1.08, z1: 11, color: '#c9ced6' },
      ...win('+u', [1.16, 1.36], 6, 10, 0.12), ...win('-u', [1.16, 1.36], 6, 10, 0.12),
      { face: '+v', a: 0.12, b: 1.24, z0: 12, z1: 14, color: BL }, { face: '+u', a: 1.02, b: 1.56, z0: 12, z1: 14, color: BL }, { face: '-u', a: 1.02, b: 1.56, z0: 12, z1: 14, color: BL }], after(bx, top) {
      agRibs(TB, 0, 11.5, 0.05, '#9aa1a9'); agRollerLines('+v', TB, 0.2, 0.56, 0, 11); agRollerLines('+v', TB, 0.72, 1.08, 0, 11); agFlatRoof(TB, top, '#8f969e');
    } },
    // ciminiera: zoccolo di cemento, fusto bianco con le fasce rosse, scaletta, luce rossa in cima, fumo
    { group: [
      { box: [1.44, 0.18, 1.8, 0.54], h: 5, col: AGC.concrete },
      { box: [1.48, 0.22, 1.76, 0.5], h: 62, z: 5, cyl: true, col: { l: '#efefec', r: '#cdcdca', t: '#3a3a40', hollow: '#1a1a1e', band: [0.72, 0.82, 0.92], bandColor: '#d94141' }, after(bx, top) {
        agTankLines([1.48, 0.22, 1.76, 0.5], SB_B + 5 / STEP, top, 'rgba(0,0,0,0)');
        const p = agP(1.62, 0.36, 67); agSmoke(p[0], p[1], 0.2, true); agSmoke(p[0] + 1, p[1] - 2, 0.7, true);
        if (DETAIL) { c.fillStyle = Math.sin(animT * 3) > 0 ? '#ff3030' : '#801818'; c.fillRect(p[0] - 0.6, p[1] - 0.2, 1.2, 0.9); }
      } },
    ] },
    // filtri dei fumi: due silos d'acciaio con la tramoggia sotto e la cupola
    { box: [1.36, 0.66, 1.64, 0.94], h: 20, z: 4, cyl: true, col: hflat('#c8cdd2', '#9aa1a9', '#dfe3e6'), after(bx, top) { agDome([1.36, 0.66, 1.64, 0.94], top, '#b8bec6', 3); oilBeam([1.5, 0.8, 0], [1.5, 0.8, 4], 2.2, '#6b7077'); } },
    { box: [1.68, 0.68, 1.92, 0.92], h: 16, z: 4, cyl: true, col: hflat('#c8cdd2', '#9aa1a9', '#dfe3e6'), after(bx, top) { agDome([1.68, 0.68, 1.92, 0.92], top, '#b8bec6', 2.5); oilBeam([1.8, 0.8, 0], [1.8, 0.8, 4], 2.0, '#6b7077'); } },
    // ponte dei tubi: dalla caldaia ai filtri e dai filtri alla ciminiera
    { box: [1.24, 0.56, 1.5, 0.66], h: 3, z: 22, draw() { oilBeam([1.24, 0.6, 23], [1.5, 0.6, 23], 2.4, '#8f969e'); oilBeam([1.5, 0.66, 23], [1.6, 0.5, 26], 2.0, '#8f969e'); } },
    // cabina elettrica recintata con il trasformatore e gli isolatori
    { group: [
      { box: [1.4, 1.22, 1.88, 1.64], h: 0.6, col: AGC.concrete },
      { box: [1.48, 1.3, 1.74, 1.52], h: 7, z: 0.6, col: hflat('#6b8f6b', '#557555', '#88aa88'), after(bx, top) {
        agRibs([1.48, 1.3, 1.74, 1.52], 0.6, 7, 0.025, '#4a6a4a');
        if (DETAIL) for (const u of [1.54, 1.61, 1.68]) { const a = agP(u, 1.41, 7.6), b = agP(u, 1.41, 10.5); aline(c, a, b, '#e0e4e8', 1); for (let k = 0; k < 3; k++) { const q = agP(u, 1.41, 8.2 + k * 0.8); c.fillStyle = '#b8c4cc'; c.fillRect(q[0] - 0.7, q[1] - 0.2, 1.4, 0.4); } }
      } },
      { box: [1.4, 1.22, 1.88, 1.64], h: 6, draw() {   // recinzione a maglie con il cartello del pericolo
        if (!DETAIL) return;
        const B = [1.4, 1.22, 1.88, 1.64];
        for (const f of ['+u', '+v']) if (sbSeen(f) || true) {
          const [a, b] = agFaceSpan(f, B); const p0 = agFacePt(f, B, a, 0.6), p1 = agFacePt(f, B, b, 0.6), q0 = agFacePt(f, B, a, 6), q1 = agFacePt(f, B, b, 6);
          if (!sbSeen(f)) continue;
          sbFill(c, [p0, p1, q1, q0], 'rgba(120,130,140,0.18)'); aline(c, q0, q1, '#8a9098', 0.5);
          for (let k = 0; k <= 4; k++) { const t = a + (b - a) * k / 4; aline(c, agFacePt(f, B, t, 0.6), agFacePt(f, B, t, 6), '#8a9098', 0.5); }
          const m = agFacePt(f, B, (a + b) / 2, 3.6); c.fillStyle = '#f2c230'; c.beginPath(); c.moveTo(m[0], m[1] - 1.3); c.lineTo(m[0] + 1.2, m[1] + 0.8); c.lineTo(m[0] - 1.2, m[1] + 0.8); c.closePath(); c.fill();
        }
      } },
    ] },
    // camion della spazzatura che entra in retromarcia nel portone
    { box: [0.24, 1.6, 0.52, 2.0], h: 12, draw() {
      const p = rotUV(0.38, 1.86, r), mx = ax + p[0], my = ay + p[1], d = rotVec(0, 1, r);
      drawVehicle(c, { kind: 'garbage', calm: true, pos: { mx, my, h: base }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    } },
    // container delle ceneri
    wsSkip(0.9, 1.78, '#7a8088', ['#4a4a4e', '#6b6b70', '#3a3a3e']),
  ]);
}

// ---- Centro di riciclaggio 3x3: divide carta, plastica, vetro e metallo ----
// capannone verde di lamiera con il simbolo del riciclo, portoni e lucernari; torre della cernita sui pali con il
// nastro che sale dal capannone; boxes di cemento con i mucchi di vetro e metallo; cassoni scarrabili colorati; balle
// pressate su due file; muletto; camion che scarica
function drawRecycling(c, ax, ay, base, r) { withRotSize(3, () => drawRecycling3(c, ax, ay, base, r)); }
function drawRecycling3(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const GR = '#4f9a62', HB = [0.12, 0.18, 1.86, 1.1], H = 18;
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#8d8f94');
  groundRect(c, ax, ay, base, [1.2, 2.3, 1.8, 2.96], r, '#7b7f86');
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.1, 2.9], [1.15, 2.9]], '#f2d23c', 0.7); groundLine(c, ax, ay, base, r, [[1.85, 2.9], [2.9, 2.9]], '#f2d23c', 0.7);
    for (const u of [0.3, 0.62, 0.94]) groundLine(c, ax, ay, base, r, [[u, 2.42], [u, 2.86]], '#e8e8e8', 0.5);
  }
  const win = (f, list, z0, z1, w = 0.14) => agWins(f, list, z0, z1, w);
  // box di cemento (blocchi tipo lego) con il mucchio di materiale dentro
  const bay = (u0, v0, u1, v1, heap) => ({ group: [
    { box: [u0, v0, u1, v0 + 0.06], h: 5, col: AGC.concrete }, { box: [u0, v0, u0 + 0.06, v1], h: 5, col: AGC.concrete }, { box: [u1 - 0.06, v0, u1, v1], h: 5, col: AGC.concrete },
    { box: [u0 + 0.06, v0 + 0.06, u1 - 0.06, v1], h: 4, draw() {
      wsLayer(c, ax, ay, base, r, (u0 + u1) / 2, (v0 + v1) / 2 + 0.03, (u1 - u0) / 2 - 0.08, (v1 - v0) / 2 - 0.08, 2.4, heap[0], shadeC(heap[0], -0.25), u0 * 7, { n: 22, cols: heap.slice(1) });
      wsLayer(c, ax, ay, base, r, (u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2 - 0.16, (v1 - v0) / 2 - 0.14, 4.2, shadeC(heap[0], 0.08), shadeC(heap[0], -0.2), u0 * 9, { n: 10, cols: heap.slice(1) });
    } },
  ] });
  drawParts2(c, ax, ay, base, r, [
    // capannone verde con i portoni, le finestre, il simbolo e i lucernari
    { group: [
      { box: HB, h: H, col: hflat(GR, '#3f7f50', '#9aa3ad'), roof: { rh: 5, back: '#6b737c', roof: '#8a929b', gable: '#3f7f50' }, doors: [
        { face: '+v', a: 1.24, b: 1.68, z1: 12, color: '#c9ced6' }, ...win('+v', [0.3, 0.56, 0.82], 9.5, 12.5, 0.14), { face: '+v', a: 1.04, b: 1.16, z1: 7, color: '#4a4f5a' },
        ...win('-v', [0.3, 0.6, 0.9, 1.2, 1.5], 8, 13), ...win('+u', [0.32, 0.6, 0.84], 8, 13), ...win('-u', [0.32, 0.6, 0.84], 8, 13),
        { face: '+v', a: 0.12, b: 1.86, z0: 14, z1: 16, color: '#f2f2f2' }, { face: '-v', a: 0.12, b: 1.86, z0: 14, z1: 16, color: '#f2f2f2' },
      ], after(bx, top) {
        agRibs(HB, 0, 13.5, 0.05, '#3f7f50'); agRollerLines('+v', HB, 1.24, 1.68, 0, 12);
        if (DETAIL && sbSeen('+v')) sbOnFace(c, 'v', 1.46, 1.1, SB_B + 14.9 / STEP, 0.62, g => wsRecycleSign(g));
      } },
    ] },
    // torre della cernita sui pali con la cabina vetrata
    { group: [
      ...[[2.14, 0.22], [2.78, 0.22], [2.14, 0.84], [2.78, 0.84]].map(([u, v]) => ({ box: [u, v, u + 0.06, v + 0.06], h: 12, col: AGC.steel })),
      { box: [2.1, 0.18, 2.88, 0.94], h: 10, z: 12, col: hflat('#e6e9ec', '#c3c8ce', '#9aa3ad'), doors: [
        ...win('+v', [2.2, 2.42, 2.64], 3, 7, 0.14), ...win('-v', [2.2, 2.42, 2.64], 3, 7, 0.14), ...win('+u', [0.28, 0.5, 0.72], 3, 7, 0.14), ...win('-u', [0.28, 0.5, 0.72], 3, 7, 0.14),
        ...['+v', '-v'].map(f => ({ face: f, a: 2.1, b: 2.88, z0: 8, z1: 9.6, color: GR })), ...['+u', '-u'].map(f => ({ face: f, a: 0.18, b: 0.94, z0: 8, z1: 9.6, color: GR }))], after(bx, top) { agFlatRoof([2.1, 0.18, 2.88, 0.94], top); } },
      { box: [2.4, 0.46, 2.6, 0.66], h: 3, z: 22, col: AGC.steel },
    ] },
    // nastro trasportatore coperto che sale dal capannone alla torre
    { box: [1.86, 0.48, 2.1, 0.62], h: 18, draw() {
      const a0 = [1.82, 0.55, 12], a1 = [2.12, 0.55, 17];
      oilBeam(a0, a1, 3.2, '#5b6068'); oilBeam([a0[0], a0[1], a0[2] + 1.4], [a1[0], a1[1], a1[2] + 1.4], 1.4, '#9aa1a9');
      oilBeam([2.0, 0.55, 0], [2.0, 0.55, 14.4], 0.9, '#8a9098');
    } },
    // box di cemento: vetro e metallo
    bay(2.06, 1.14, 2.88, 1.6, ['#5fa86a', '#e8f4ee', '#8fd18a', '#3f8f4a', '#b8e0c0']),
    bay(2.06, 1.66, 2.88, 2.12, ['#8a9098', '#d9dde2', '#d94141', '#c8cdd2', '#5b6068']),
    // cassoni scarrabili: carta (blu) e plastica (gialla)
    wsSkip(2.47, 2.42, '#3a6fd0', ['#e6ebf2', '#ffffff', '#c9a46a', '#d8d0bc']),
    wsSkip(2.47, 2.78, '#e0b42a', ['#f2d870', '#3fa3d9', '#d94141', '#f2f2f2', '#5fae4c']),
    // balle pressate su due file (sui bancali) e una sopra l'altra
    { group: [wsBale(0.3, 1.32, ['#e6ebf2', '#3a6fd0', '#ffffff', '#c9a46a']), wsBale(0.54, 1.32, ['#e6ebf2', '#3a6fd0', '#ffffff']), wsBale(0.3, 1.32, ['#e6ebf2', '#3a6fd0', '#ffffff'], 4.5)] },
    { group: [wsBale(0.86, 1.32, ['#b8915e', '#957347', '#d8b88a']), wsBale(1.1, 1.32, ['#b8915e', '#957347']), wsBale(0.86, 1.32, ['#b8915e', '#957347'], 4.5), wsBale(1.1, 1.32, ['#b8915e', '#d8b88a'], 4.5)] },
    { group: [wsBale(0.3, 1.6, ['#f0c93a', '#3fa3d9', '#d94141', '#5fae4c']), wsBale(0.54, 1.6, ['#f0c93a', '#3fa3d9', '#ffffff']), wsBale(0.54, 1.6, ['#f0c93a', '#d94141', '#5fae4c'], 4.5)] },
    { group: [wsBale(0.86, 1.6, ['#a7adb5', '#d94141', '#d9dde2', '#5b6068']), wsBale(1.1, 1.6, ['#a7adb5', '#d9dde2', '#3a6fd0'])] },
    agForklift(1.5, 1.5),
    // camion della spazzatura che scarica davanti al portone
    { box: [1.38, 1.9, 1.62, 2.46], h: 12, draw() {
      const p = rotUV(1.5, 2.16, r), mx = ax + p[0], my = ay + p[1], d = rotVec(0, 1, r);
      drawVehicle(c, { kind: 'garbage', calm: true, pos: { mx, my, h: base }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    } },
    agLamp(0.08, 2.92),
    agVehicle('car', 0.46, 2.64, true, null, 0.2, 0.22), agVehicle('car', 0.78, 2.64, true, null, 0.2, 0.22),
  ]);
}

// ======================= Funzionamento =======================
// Ogni casa (per abitante) e ogni attività (per lavoratore, le fabbriche di più) fa rifiuti (`b.trash`).
// Discarica, inceneritore e centro di riciclaggio con personale mandano i camion: ogni camion fa un giro
// tra gli edifici entro il raggio che hanno più spazzatura (si ferma davanti, carica, riparte) e torna.
//  - discarica: si riempie (`b.fill` fino a `landfillCap`); piena = icona "piena". Si può CHIUDERE (collina
//    verde: niente puzza, le case vicine più felici) o demolire. Le case vicine sentono la puzza.
//  - inceneritore: non si riempie, brucia `burnRate` al secondo e fa corrente (POWER.incinerator).
//  - riciclaggio: non si riempie, divide il 60% in carta, plastica, vetro e metallo e li vende (`recPrice`
//    a unità); gli scarti (40%) vanno in discarica o all'inceneritore con un camion. Senza rifiuti da raccogliere
//    va a riprendere i rifiuti da una discarica vicina e piano piano la svuota.
// Spazzatura che resta: icona `trash` sopra l'edificio e case meno felici.
const WASTE = {
  minPop: 60,              // sotto: niente rifiuti (all'inizio non è un problema)
  perRes: 0.004,           // al secondo per abitante
  perWorker: 0.004, procMul: 2,
  warnBase: 8, warnPerRes: 1,   // icona da qui (casa da 6 = 14, circa 10 minuti senza camion)
  happyDirty: -6, happyFull: -12,
  truckCap: 40, stops: 8, stopTime: 1.2, every: 6, speed: 1.4, pickMin: 3,
  landfillCap: 9000, smell: 6, happySmell: -5, hillRadius: 6, happyHill: 4, closeCost: 1500,
  burnRate: 3, stock: 400, smoke: 4, happySmoke: -3,
  recRate: 2.5, recShare: 0.6, recPrice: 3, residueCap: 200, mineRange: 30,
};
const WASTE_KINDS = { landfill: { radius: 20, trucks: 2 }, incinerator: { radius: 22, trucks: 2 }, recycling: { radius: 18, trucks: 3 } };
const REC_MATS = [['paper', 'Carta', 0.35], ['plastic', 'Plastica', 0.3], ['glass', 'Vetro', 0.2], ['metal', 'Metallo', 0.15]];
const isWasteSite = b => !!WASTE_KINDS[b.kind];
Object.assign(HAPPY_LABELS, { trash: 'Spazzatura non raccolta', landfill: 'Puzza della discarica', incin: 'Fumo dell\'inceneritore', hill: 'Collina verde' });

function wasteState() {
  if (!game.waste || game.waste.map !== game.map) game.waste = { map: game.map, collected: 0, recycled: 0, burned: 0, earned: 0 };
  return game.waste;
}
function makesWaste(b) {
  const d = BUILDINGS[b.kind];
  if (!d || d.infra || d.green || isWasteSite(b) || d.water) return false;
  return isHome(b) ? (b.residents || 0) > 0 : (b.workers || 0) > 0;
}
function trashWarn(b) { return WASTE.warnBase + WASTE.warnPerRes * (isHome(b) ? (b.residents || 0) : (b.workers || 0) * 2); }
function trashStatus(b) { return (b.trash || 0) >= trashWarn(b) ? 'trash' : null; }
const landfillFull = b => (b.fill || 0) >= WASTE.landfillCap;
// quanto può ancora ricevere un impianto (null = chiuso / non lavora)
function wasteRoom(s) {
  if (!(s.workers > 0) || s.closed || s.fire) return 0;
  if (s.kind === 'landfill') return WASTE.landfillCap - (s.fill || 0);
  if (s.kind === 'recycling' && (s.residue || 0) >= WASTE.residueCap) return 0;
  return WASTE.stock - (s.waste || 0);
}
function wasteTrucksOut(s) { let n = 0; for (const v of vehicles) if (v.kind === 'garbage' && v.from === s.id) n++; return n; }
function deliverWaste(s, q) {
  if (!s || !q) return;
  if (s.kind === 'landfill') { s.fill = Math.min(WASTE.landfillCap, (s.fill || 0) + q); s.fillStep = Math.round(s.fill / WASTE.landfillCap * 8); }
  else s.waste = Math.min(WASTE.stock, (s.waste || 0) + q);
  wasteState().collected += q;
}

// giro del camion: dal deposito all'edificio con spazzatura più vicino, poi al più vicino a quello... e ritorno
function garbageRoute(s) {
  const R = WASTE_KINDS[s.kind].radius, now = game.waste._t;
  const start = accessTiles(s);
  if (!start.length) return null;
  let todo = [...game.buildings.values()].filter(b => (b.trash || 0) >= WASTE.pickMin && !(b._wClaim > now) && distHome(b, s) <= R && accessTiles(b).length);
  if (!todo.length) return null;
  // prima quelli più pieni (in proporzione), poi in giro per vicinanza
  todo.sort((a, b) => b.trash / trashWarn(b) - a.trash / trashWarn(a));
  todo = todo.slice(0, WASTE.stops * 2);
  let tiles = [], cur = [start[0]], load = 0;
  const stops = [];
  const add = leg => { if (!leg) return false; tiles = tiles.length ? tiles.concat(leg.slice(1)) : leg; cur = [leg[leg.length - 1]]; return true; };
  while (todo.length && stops.length < WASTE.stops && load < WASTE.truckCap) {
    const [cx, cy] = cur[0];
    todo.sort((a, b) => Math.hypot(a.ax - cx, a.ay - cy) - Math.hypot(b.ax - cx, b.ay - cy));
    const b = todo.shift();
    if (add(findRoute(cur, accessTiles(b)))) { stops.push([cur[0][0], cur[0][1], b.id]); load += b.trash; b._wClaim = now + 90; }
    if (tiles.length > 500) break;
  }
  if (!stops.length || !add(findRoute(cur, start))) { for (const st of stops) { const b = game.buildings.get(st[2]); if (b) b._wClaim = 0; } return null; }
  tiles.stops = stops;
  return tiles;
}
function sendGarbageTruck(s) {
  const route = garbageRoute(s);
  if (!route) return false;
  const sid = s.id;
  spawnVehicle({ kind: 'garbage', from: sid, tiles: route, pts: routePoints(route, false), speed: WASTE.speed, stops: route.stops, nextStop: 0, load: 0,
    arrive() { deliverWaste(game.buildings.get(sid), this.load); this.load = 0; },
    cancel() { deliverWaste(game.buildings.get(sid), this.load); this.load = 0; } });
  return true;
}
// fermata davanti a un edificio: carica la spazzatura (chiamata da simUpdate come busHold)
function garbageHold(v) {
  const st = v.stops && v.stops[v.nextStop];
  if (!st) return false;
  const p = vehiclePos(v);
  if (Math.floor(p.mx) !== st[0] || Math.floor(p.my) !== st[1]) return false;
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  const along = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? p.mx - st[0] : p.my - st[1], dirPos = (b[0] - a[0]) + (b[1] - a[1]) >= 0;
  if (dirPos ? along < 0.45 : along > 0.55) return false;
  v.nextStop++;
  const t = game.buildings.get(st[2]);
  if (!t) return false;
  t._wClaim = 0;
  const q = Math.min(t.trash || 0, Math.max(0, WASTE.truckCap - (v.load || 0)));
  if (q <= 0) return false;
  t.trash -= q; v.load = (v.load || 0) + q;
  v.hold = WASTE.stopTime;
  return true;
}
// un camion porta un carico da un impianto all'altro (scarti del riciclaggio, o rifiuti ripresi dalla discarica)
function wasteHaul(from, to, pick, done) {
  return svcTrip('garbage', from, to, WASTE.speed, WASTE.stopTime * 2, pick, done, {});
}
function nearestDump(s, ok) {
  let best = null, bd = Infinity;
  for (const o of game.buildings.values()) {
    if (o === s || !ok(o)) continue;
    const d = distHome(o, s);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function wasteTick(dt) {
  const W = wasteState();
  W._t = (W._t || 0) + dt;
  const on = game.population >= WASTE.minPop;   // sotto: niente rifiuti nuovi (ma i camion raccolgono quelli rimasti)
  const lawT = lawFx('trash');   // raccolta differenziata (laws.js): uguale per tutti
  for (const b of game.buildings.values()) {
    if (on && makesWaste(b)) {
      const r = isHome(b) ? b.residents * WASTE.perRes : b.workers * WASTE.perWorker * (isProcessor(b) ? WASTE.procMul : 1);
      b.trash = Math.min(trashWarn(b) * 2.5, (b.trash || 0) + r * dt * lawT);
    }
    if (!isWasteSite(b)) continue;
    const staff = staffOf(b);
    if (b.kind === 'landfill') { b.full = !b.closed && landfillFull(b); b.fillStep = Math.round((b.fill || 0) / WASTE.landfillCap * 8); }
    if (b.kind === 'incinerator') {   // brucia e fa corrente (updatePower legge b.wasteBurn)
      const q = Math.min(b.waste || 0, WASTE.burnRate * staff * dt);
      b.waste = (b.waste || 0) - q; b.wasteBurn = q > 0 || (b.waste || 0) > 0.5; W.burned += q;
      b.empty = !(b.waste > 0.5) && staff > 0;
    }
    if (b.kind === 'recycling') {
      const q = Math.min(b.waste || 0, WASTE.recRate * staff * dt);
      if (q > 0) {
        b.waste -= q;
        const good = q * Math.min(1, WASTE.recShare * lawFx('recycle'));
        b.made = b.made || {};
        for (const [k, , share] of REC_MATS) b.made[k] = (b.made[k] || 0) + good * share;
        b.residue = (b.residue || 0) + q - good;
        b.cash = (b.cash || 0) + good * WASTE.recPrice; W.recycled += good;
        if (b.cash >= 10) { const m = Math.floor(b.cash); b.cash -= m; game.money += m; W.earned += m; noteMoney('recycling', m); }
      }
      // scarti: un camion li porta in discarica o all'inceneritore
      if ((b.residue || 0) >= WASTE.truckCap && !b._haul && b.workers > 0) {
        const dump = nearestDump(b, o => (o.kind === 'landfill' || o.kind === 'incinerator') && wasteRoom(o) >= WASTE.truckCap);
        const q2 = WASTE.truckCap;
        if (dump && wasteHaul(b, dump, () => { b.residue = Math.max(0, (b.residue || 0) - q2); deliverWaste(dump, q2); }, () => { b._haul = false; })) b._haul = true;
      }
      // niente da raccogliere: va a riprendere i rifiuti da una discarica vicina (la svuota piano piano)
      if (!b._mine && b.workers > 0 && (b.waste || 0) < WASTE.truckCap && (b.residue || 0) < WASTE.residueCap / 2 && !wasteTrucksOut(b)) {
        const lf = nearestDump(b, o => o.kind === 'landfill' && !o.closed && (o.fill || 0) >= WASTE.truckCap && distHome(o, b) <= WASTE.mineRange);
        if (lf && (W._t - (b._mineT || -99)) > 20) {
          b._mineT = W._t;
          if (svcTrip('garbage', b, lf, WASTE.speed, WASTE.stopTime * 2, () => {
            const take = Math.min(WASTE.truckCap, lf.fill || 0); lf.fill = (lf.fill || 0) - take; b._mineLoad = take;
          }, () => { b.waste = Math.min(WASTE.stock, (b.waste || 0) + (b._mineLoad || 0)); b._mineLoad = 0; b._mine = false; })) b._mine = true;
        }
      }
    }
    // giri di raccolta
    b._wT = (b._wT ?? 2) - dt;
    if (b._wT > 0) continue;
    b._wT = WASTE.every;
    if (!(staff > 0) || b.build) continue;   // senza lavoratori (o in costruzione, in fiamme) niente camion
    if (wasteRoom(b) < WASTE.truckCap / 2) continue;   // anche sotto minPop: prima la spazzatura rimasta restava per sempre (prove del 16/12)
    if (wasteTrucksOut(b) - (b._haul ? 1 : 0) - (b._mine ? 1 : 0) >= WASTE_KINDS[b.kind].trucks) continue;
    sendGarbageTruck(b);
  }
}

// chiudere la discarica: diventa una collina verde (costa WASTE.closeCost)
function closeLandfill(b) {
  if (b.kind !== 'landfill' || b.closed) return { msg: '' };
  if (game.money < WASTE.closeCost) return { msg: TR('Fondi insufficienti') };
  game.money -= WASTE.closeCost; b.closed = true; b.full = false; b.workers = 0;
  for (const v of vehicles) if (v.kind === 'garbage' && v.from === b.id) v.stops = v.stops ? v.stops.slice(0, v.nextStop) : v.stops;
  game.dirty = true; updateHud(); requestDraw();
  return { msg: TR('Discarica chiusa: ora è una collina verde.') };
}

// felicità
function wasteCtx(all) {
  return { dumps: all.filter(b => b.kind === 'landfill' && !b.closed && (b.fill || 0) > 0), hills: all.filter(b => b.kind === 'landfill' && b.closed),
    incin: all.filter(b => b.kind === 'incinerator' && b.wasteBurn) };
}
function wasteHappy(h, why, ctx) {
  const t = h.trash || 0, w = trashWarn(h);
  if (t >= w * 2) why.trash = WASTE.happyFull; else if (t >= w) why.trash = WASTE.happyDirty;
  if (ctx.dumps.some(b => distHome(b, h) <= WASTE.smell)) why.landfill = WASTE.happySmell;
  else if (ctx.hills.some(b => distHome(b, h) <= WASTE.hillRadius)) why.hill = WASTE.happyHill;
  if (ctx.incin.some(b => distHome(b, h) <= WASTE.smoke)) why.incin = WASTE.happySmoke;
}

// stato dei tre impianti (sopra l'edificio)
function wasteSiteStatus(b) {
  if (b.kind === 'landfill') return b.closed ? null : landfillFull(b) ? 'full' : null;
  if (b.kind === 'recycling' && (b.residue || 0) >= WASTE.residueCap) return 'full';
  return null;
}

// pannello
function wasteSection(box, b) {
  const W = wasteState(), K = WASTE_KINDS[b.kind];
  const homes = () => [...game.buildings.values()].filter(o => makesWaste(o) && distHome(b, o) <= K.radius).length;
  if (b.kind === 'landfill') {
    if (b.closed) { box.appendChild(liveText('div', 'pnote', () => TR('Chiusa e coperta: è una collina verde. Le case entro {r} tile sono più felici.', { r: WASTE.hillRadius }))); return; }
    box.appendChild(barWithLabels(() => b.fill || 0, WASTE.landfillCap, () => TR('Riempita: {p}%', { p: Math.round((b.fill || 0) / WASTE.landfillCap * 100) }), () => ''));
    box.appendChild(liveText('div', 'pnote', () => landfillFull(b) ? TR('Piena: chiudila, demoliscila o costruiscine un\'altra.') : TR('I camion raccolgono la spazzatura di {n} edifici entro {r} tile.', { n: homes(), r: K.radius })));
    const btn = document.createElement('button');
    btn.className = 'pupgrade';
    btn.textContent = TR('Chiudi e copri ({c})', { c: money(WASTE.closeCost) });
    btn.onclick = () => { const r = closeLandfill(b); if (r.msg) toast(r.msg); };
    box.appendChild(btn);
    box.appendChild(liveText('div', 'pnote', () => TR('Le case entro {r} tile sentono la puzza.', { r: WASTE.smell })));
  } else if (b.kind === 'incinerator') {
    box.appendChild(liveText('div', 'pnote', () => TR('I camion raccolgono la spazzatura di {n} edifici entro {r} tile.', { n: homes(), r: K.radius })));
    box.appendChild(barWithLabels(() => b.waste || 0, WASTE.stock, () => TR('Da bruciare: {n}', { n: Math.round(b.waste || 0) }), () => ''));
    box.appendChild(liveText('div', 'pnote', () => TR('Corrente prodotta: {n}', { n: b.power || 0 })));
  } else {
    box.appendChild(liveText('div', 'pnote', () => TR('I camion raccolgono la spazzatura di {n} edifici entro {r} tile.', { n: homes(), r: K.radius })));
    box.appendChild(barWithLabels(() => b.waste || 0, WASTE.stock, () => TR('Da dividere: {n}', { n: Math.round(b.waste || 0) }), () => ''));
    box.appendChild(liveText('div', 'pnote', () => REC_MATS.map(([k, name]) => TR(name) + ' ' + Math.round((b.made || {})[k] || 0)).join(' · ')));
    box.appendChild(liveText('div', 'pnote', () => TR('Materiali venduti: {m}', { m: money(Math.round(W.earned)) })));
    box.appendChild(liveText('div', 'pnote', () => (b.residue || 0) >= WASTE.residueCap ? TR('Troppi scarti: serve una discarica o un inceneritore.') : TR('Gli scarti vanno in discarica o all\'inceneritore.')));
  }
}
