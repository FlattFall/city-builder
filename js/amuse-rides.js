// ---------- Parco divertimenti: le giostre (amuse-rides.js, 0.47.0) ----------
// Ogni giostra: base ferma (pezzi normali di drawParts2) e una parte che si muove (pezzi `draw`) solo con b.apRun.
// Montagne russe, bruco e rapide: il percorso (apTrackBuild) è fatto di tratti dritti e curve in coordinate locali;
// il binario è diviso in pezzi corti (apTrackParts) ordinati come gli altri pezzi; i carrelli sono pezzi che si
// spostano e stanno sempre sopra i pezzi di binario che toccano (afterP, render.js partBefore).
function drawApRide(c, b, base, r, run) {
  const ax = b.ax, ay = b.ay;
  switch (b.kind) {
    case 'apCarousel': return withRotSize(2, () => drawApCarousel(c, ax, ay, base, r, run));
    case 'apCups': return withRotSize(2, () => drawApCups(c, ax, ay, base, r, run));
    case 'apSwings': return withRotSize(2, () => drawApSwings(c, ax, ay, base, r, run));
    case 'apSpiral': return withRotSize(2, () => drawApSpiral(c, ax, ay, base, r, run));
    case 'apDrop': return withRotSize(2, () => drawApDrop(c, ax, ay, base, r, run));
    case 'apBumper': return withRotRect(3, 2, () => drawApBumper(c, ax, ay, base, r, run));
    case 'apHaunted': return withRotRect(3, 2, () => drawApHaunted(c, ax, ay, base, r, run));
    case 'apWheel': return withRotRect(3, 2, () => drawApWheel(c, ax, ay, base, r, run));
    case 'apPirate': return withRotRect(3, 2, () => drawApPirate(c, ax, ay, base, r, run));
    case 'apKiddie': return withRotSize(3, () => drawApKiddie(c, ax, ay, base, r, run));
    case 'apFlume': return withRotRect(5, 3, () => drawApFlume(c, ax, ay, base, r, run));
    case 'apCoaster': return withRotRect(6, 4, () => drawApCoaster(c, ax, ay, base, r, run));
  }
}
const APT = { run: false };   // tempo della giostra: animT se lavora, altrimenti fermo
function apT(run) { if (run) { animSeen = true; return animT; } return 0; }
// direzione sullo schermo di un vettore (du, dv) locale
function apScreenDir(du, dv) { const n = rotVec(du, dv, SB_R), sx = (n[0] - n[1]) * TW / 2, sy = (n[0] + n[1]) * TH / 2, L = Math.hypot(sx, sy) || 1; return [sx / L, sy / L]; }
// profondità (davanti/dietro) di un punto locale nella rotazione di adesso
function apDepth(u, v) { const p = rotUV(u, v, SB_R); return p[0] + p[1]; }
// raggio in pixel di un cerchio a terra di raggio rr (tile)
const apRpx = rr => rr * TW * 0.7071;
const AP_PXT = 19.6;
// linee in un colpo solo (una stroke per tutta la lista: i binari sono fatti di tanti pezzetti)
function apPoly(c, pts, col, w) { if (pts.length < 2) return; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
function apLines(c, segs, col, w) { if (!segs.length) return; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const [a, b] of segs) { c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } c.stroke(); }   // pixel in verticale per un tile di lunghezza (camera a 30 gradi, come SLOPE_LZ)

// ---- giostra a cavalli ----
const AP_HORSES = ['#f6f2e8', '#c8955a', '#f6f2e8', '#3a2a22', '#f6f2e8', '#e0c39a', '#f6f2e8', '#8a5a3a'];
function apHorse(c, p, dir, k, gallop, rider) {
  const [sx, sy] = dir, col = AP_HORSES[k % AP_HORSES.length], dark = shadeC(col, -0.25), side = sy * 0.5;
  const at = (a, h) => [p[0] + sx * a, p[1] + sy * a * 0.5 - h];
  c.lineCap = 'round';
  // zampe (galoppo)
  for (const [a, ph] of [[-1.5, 0], [-1.1, 1.5], [1.2, 3], [1.6, 4.5]]) { const sw = Math.sin(gallop + ph) * 0.8, k0 = at(a, 1.4); enLn(k0, [k0[0] + sx * sw, k0[1] + 2.4], dark, 0.55); }
  // corpo, collo e testa
  c.fillStyle = col; c.beginPath(); c.ellipse(p[0], p[1] - 2.2, 2.6, 1.35, Math.atan2(side, sx), 0, Math.PI * 2); c.fill();
  const nb = at(1.9, 2.6), hd = at(3.1, 4.6);
  enLn(nb, hd, col, 1.5);
  c.fillStyle = col; c.beginPath(); c.ellipse(hd[0] + sx * 0.4, hd[1] + 0.3, 1.1, 0.7, Math.atan2(side, sx) + 0.4 * Math.sign(sx || 1), 0, Math.PI * 2); c.fill();
  enLn(at(1.6, 3.6), at(2.9, 5.4), AP_FUN[(k + 3) % AP_FUN.length], 0.6);   // criniera
  enLn(at(-2.4, 2.6), at(-3.2, 1.2 + Math.sin(gallop) * 0.4), AP_FUN[(k + 3) % AP_FUN.length], 0.7);   // coda
  // sella colorata e nappine
  c.fillStyle = AP_FUN[k % AP_FUN.length]; c.beginPath(); c.ellipse(p[0] - sx * 0.2, p[1] - 3.1, 1.2, 0.6, Math.atan2(side, sx), 0, Math.PI * 2); c.fill();
  if (DETAIL) { c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(p[0] - sx * 0.5, p[1] - 2.8, 1.2, 0.45, Math.atan2(side, sx), 0, Math.PI * 2); c.fill(); }
  if (rider) apRider(c, [p[0] - sx * 0.2, p[1] - 3.2], 1, apShirt(k), apSkin(k), false);
  c.lineCap = 'butt';
}
function drawApCarousel(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 2, 2);
  const T = run ? animT : 0, CUP = 1, CV = 1;
  drawParts2(c, ax, ay, base, r, [
    { box: [0.14, 0.14, 1.86, 1.86], h: 3, cyl: true, col: { l: '#f4e6c4', r: '#d6c49a', t: '#e8d6a8', band: [0.45], bandColor: AP_COL.red }, after(bx, top) {
      if (!DETAIL) return;   // pavimento di legno a spicchi
      const c2 = R_C; for (let k = 0; k < 16; k++) { const q = k / 16 * Math.PI * 2; enLn(agP(CUP, CV, 3), agP(CUP + Math.cos(q) * 0.85, CV + Math.sin(q) * 0.85, 3), 'rgba(150,110,60,0.35)', 0.4); }
    } },
    { box: [0.18, 0.18, 1.82, 1.82], z: 3, h: 15, draw() {   // cavalli che girano e salgono e scendono, colonna in mezzo
      const c2 = R_C, th = T * 0.55; if (run) animSeen = true;
      const hs = [];
      for (let k = 0; k < 8; k++) {
        const q = th + k / 8 * Math.PI * 2, rr = k & 1 ? 0.48 : 0.66, u = CUP + Math.cos(q) * rr, v = CV + Math.sin(q) * rr;
        const z = 3 + 4.2 + (run ? Math.sin(T * 2.6 + k * 1.3) * 1.6 : (k & 1 ? 1 : -0.6));
        hs.push({ u, v, z, k, dir: apScreenDir(-Math.sin(q), Math.cos(q)), d: apDepth(u, v) });
      }
      hs.sort((a, b) => a.d - b.d);
      const cd = apDepth(CUP, CV), horse = h => {
        enLn(agP(h.u, h.v, 3), agP(h.u, h.v, 18.5), '#d9b44a', 0.6);
        apHorse(c2, agP(h.u, h.v, h.z), h.dir, h.k, T * 7 + h.k, run && h.k % 3 !== 2);
      };
      for (const h of hs) if (h.d < cd) horse(h);
      // colonna centrale a specchi
      const b0 = agP(CUP, CV, 3), t0 = agP(CUP, CV, 18.5), w = apRpx(0.17);
      c2.fillStyle = '#d9b44a'; c2.fillRect(b0[0] - w, t0[1], w * 2, b0[1] - t0[1]);
      for (let k = 0; k < 6; k++) { const x = Math.sin(th * 2 + k * 1.05) * w * 0.85; if (Math.cos(th * 2 + k * 1.05) < 0) continue; c2.fillStyle = k & 1 ? '#bfe3f2' : '#f6f2e8'; c2.fillRect(b0[0] + x - 0.8, t0[1] + 2, 1.6, b0[1] - t0[1] - 4); }
      c2.fillStyle = 'rgba(0,0,0,0.18)'; c2.fillRect(b0[0], t0[1], w, b0[1] - t0[1]);
      for (const h of hs) if (h.d >= cd) horse(h);
    } },
    { box: [0.08, 0.08, 1.92, 1.92], z: 19, h: 14, draw() {   // tetto a cono a spicchi, frangia con le lampadine, pennacchio
      const c2 = R_C, n = 16, R0 = 0.9, zE = 21, zT = 31, segs = [];
      for (let k = 0; k < n; k++) { const q0 = k / n * Math.PI * 2, q1 = (k + 1) / n * Math.PI * 2, qm = (q0 + q1) / 2; segs.push({ k, q0, q1, d: apDepth(CUP + Math.cos(qm) * R0, CV + Math.sin(qm) * R0) }); }
      segs.sort((a, b) => a.d - b.d);
      const tip = agP(CUP, CV, zT);
      for (const s of segs) {
        const f = rotVec(Math.cos((s.q0 + s.q1) / 2), Math.sin((s.q0 + s.q1) / 2), SB_R), lit = Math.max(0, Math.min(1, 0.45 - 0.3 * f[0] + 0.3 * f[1]));
        sbFill(c2, [agP(CUP + Math.cos(s.q0) * R0, CV + Math.sin(s.q0) * R0, zE), agP(CUP + Math.cos(s.q1) * R0, CV + Math.sin(s.q1) * R0, zE), tip], mixHex(s.k & 1 ? '#ffffff' : AP_COL.red, '#4a2a3a', lit * 0.45));
      }
      // frangia smerlata (solo davanti) e lampadine
      for (const s of segs) {
        const f = rotVec(Math.cos((s.q0 + s.q1) / 2), Math.sin((s.q0 + s.q1) / 2), SB_R);
        if (f[0] + f[1] < 0) continue;
        const a = agP(CUP + Math.cos(s.q0) * R0, CV + Math.sin(s.q0) * R0, zE), b = agP(CUP + Math.cos(s.q1) * R0, CV + Math.sin(s.q1) * R0, zE);
        c2.fillStyle = s.k & 1 ? AP_COL.yellow : AP_COL.blue; c2.beginPath(); c2.moveTo(a[0], a[1]); c2.lineTo(b[0], b[1]); c2.lineTo(b[0], b[1] + 1.4); c2.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 3.4, a[0], a[1] + 1.4); c2.closePath(); c2.fill();
        if (DETAIL) { c2.fillStyle = '#fff3b0'; c2.beginPath(); c2.arc(a[0], a[1] + 0.3, 0.5, 0, Math.PI * 2); c2.fill(); }
      }
      enLn(tip, [tip[0], tip[1] - 4], '#d9b44a', 0.6);
      c2.fillStyle = AP_COL.red; c2.beginPath(); c2.moveTo(tip[0], tip[1] - 4); c2.lineTo(tip[0] + 3.5, tip[1] - 3.2 + (run ? Math.sin(animT * 3) * 0.4 : 0)); c2.lineTo(tip[0], tip[1] - 2.4); c2.fill();
    } },
    apRail(0.06, 1.94, 0.8, 1.94), apRail(1.2, 1.94, 1.94, 1.94), apRail(0.06, 0.06, 1.94, 0.06), apRail(0.06, 0.06, 0.06, 1.94), apRail(1.94, 0.06, 1.94, 1.94),
  ]);
}

// ---- tazze ----
const AP_CUPS = ['#ff9fc8', '#8fe0c8', '#ffe27a', '#c3a6f0', '#8fc8f2'];
function drawApCups(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 2, 2);
  const T = run ? animT : 0;
  drawParts2(c, ax, ay, base, r, [
    { box: [0.1, 0.1, 1.9, 1.9], h: 2.2, cyl: true, col: { l: '#8fd0e8', r: '#6aaecb', t: '#a8dcef' }, after(bx, top) {
      if (!DETAIL) return;
      groundPoly(R_C, SB_X, SB_Y, SB_B + 2.2 / STEP, SB_R, ellipsePts(1, 1, 0.62, 0.62, 28), '#c8ecf6');
      groundPoly(R_C, SB_X, SB_Y, SB_B + 2.2 / STEP, SB_R, ellipsePts(1, 1, 0.5, 0.5, 28), '#8fd0e8');
    } },
    { box: [0.14, 0.14, 1.86, 1.86], z: 2.2, h: 10, draw() {
      const c2 = R_C, th = T * 0.4; if (run) animSeen = true;
      const cups = [];
      for (let k = 0; k < 5; k++) { const q = th + k / 5 * Math.PI * 2, u = 1 + Math.cos(q) * 0.58, v = 1 + Math.sin(q) * 0.58; cups.push({ u, v, k, d: apDepth(u, v) }); }
      cups.sort((a, b) => a.d - b.d);
      const cd = apDepth(1, 1);
      const cup = (o) => {
        const p = agP(o.u, o.v, 2.2), col = AP_CUPS[o.k], sp = T * 2.2 + o.k * 1.3, rt = 4.3, rb = 2.9, h = 5.2;
        c2.fillStyle = shadeC(col, -0.25); c2.beginPath(); c2.ellipse(p[0], p[1], 5.4, 2.7, 0, 0, Math.PI * 2); c2.fill();   // piattino
        c2.fillStyle = col; c2.beginPath(); c2.ellipse(p[0], p[1] - 0.5, 5, 2.4, 0, 0, Math.PI * 2); c2.fill();
        // corpo della tazza
        c2.fillStyle = col; c2.beginPath(); c2.moveTo(p[0] - rb, p[1] - 1); c2.lineTo(p[0] - rt, p[1] - 1 - h); c2.ellipse(p[0], p[1] - 1 - h, rt, rt / 2, 0, Math.PI, 0, true); c2.lineTo(p[0] + rb, p[1] - 1); c2.ellipse(p[0], p[1] - 1, rb, rb / 2, 0, 0, Math.PI); c2.closePath(); c2.fill();
        c2.fillStyle = 'rgba(0,0,0,0.16)'; c2.beginPath(); c2.moveTo(p[0] + rb * 0.3, p[1] - 0.6); c2.lineTo(p[0] + rt * 0.3, p[1] - 1 - h + rt * 0.45); c2.lineTo(p[0] + rt, p[1] - 1 - h); c2.lineTo(p[0] + rb, p[1] - 1); c2.closePath(); c2.fill();
        if (DETAIL) for (let d = 0; d < 4; d++) { const x = Math.sin(sp + d * 1.57), y = Math.cos(sp + d * 1.57); if (y < 0) continue; c2.fillStyle = '#ffffff'; c2.beginPath(); c2.arc(p[0] + x * rt * 0.75, p[1] - 3.8, 0.55, 0, Math.PI * 2); c2.fill(); }
        // manico (gira con la tazza)
        const hx = Math.sin(sp) * rt, hy = Math.cos(sp);
        if (hy >= 0) { c2.strokeStyle = shadeC(col, -0.15); c2.lineWidth = 0.9; c2.beginPath(); c2.ellipse(p[0] + hx * 1.05, p[1] - 4.2, 1.1, 1.5, 0, 0, Math.PI * 2); c2.stroke(); }
        // interno e la gente seduta
        c2.fillStyle = '#5a3a4a'; c2.beginPath(); c2.ellipse(p[0], p[1] - 1 - h, rt - 0.5, rt / 2 - 0.3, 0, 0, Math.PI * 2); c2.fill();
        if (run) for (let j = 0; j < 2; j++) { const a = sp + j * Math.PI, q = [p[0] + Math.sin(a) * 1.8, p[1] - 1 - h + Math.cos(a) * 0.8 + 0.8]; c2.fillStyle = apShirt(o.k + j); c2.fillRect(q[0] - 0.8, q[1] - 1.6, 1.6, 1.6); c2.fillStyle = apSkin(o.k + j); c2.beginPath(); c2.arc(q[0], q[1] - 2.3, 0.8, 0, Math.PI * 2); c2.fill(); }
        c2.strokeStyle = 'rgba(255,255,255,0.7)'; c2.lineWidth = 0.4; c2.beginPath(); c2.ellipse(p[0], p[1] - 1 - h, rt, rt / 2, 0, Math.PI * 0.95, Math.PI * 1.6); c2.stroke();
      };
      for (const o of cups) if (o.d < cd) cup(o);
      // teiera grande in mezzo
      const p = agP(1, 1, 2.2);
      c2.fillStyle = '#f6f2e8'; c2.beginPath(); c2.ellipse(p[0], p[1] - 4.5, 4.6, 4.2, 0, 0, Math.PI * 2); c2.fill();
      c2.fillStyle = 'rgba(0,0,0,0.12)'; c2.beginPath(); c2.ellipse(p[0] + 1.4, p[1] - 3.8, 3, 3.6, 0, 0, Math.PI * 2); c2.fill();
      c2.strokeStyle = '#f6f2e8'; c2.lineWidth = 1.4; c2.beginPath(); c2.moveTo(p[0] + 3.6, p[1] - 4.4); c2.quadraticCurveTo(p[0] + 6.6, p[1] - 5.2, p[0] + 7, p[1] - 9); c2.stroke();
      c2.lineWidth = 0.9; c2.beginPath(); c2.ellipse(p[0] - 5.2, p[1] - 5, 1.4, 2.1, 0, 0, Math.PI * 2); c2.stroke();
      c2.fillStyle = AP_COL.pink; c2.beginPath(); c2.ellipse(p[0], p[1] - 8.4, 2.8, 1.2, 0, 0, Math.PI * 2); c2.fill();
      c2.beginPath(); c2.arc(p[0], p[1] - 9.6, 0.9, 0, Math.PI * 2); c2.fill();
      if (DETAIL) { c2.fillStyle = AP_COL.blue; for (let k = 0; k < 5; k++) { c2.beginPath(); c2.arc(p[0] - 3 + k * 1.5, p[1] - 4.6 + (k & 1), 0.55, 0, Math.PI * 2); c2.fill(); } c2.fillStyle = 'rgba(255,255,255,0.6)'; c2.beginPath(); c2.ellipse(p[0] - 1.8, p[1] - 6.4, 0.9, 1.5, -0.4, 0, Math.PI * 2); c2.fill(); }
      for (const o of cups) if (o.d >= cd) cup(o);
    } },
    apRail(0.04, 1.96, 0.8, 1.96), apRail(1.2, 1.96, 1.96, 1.96), apRail(0.04, 0.04, 1.96, 0.04), apRail(0.04, 0.04, 0.04, 1.96), apRail(1.96, 0.04, 1.96, 1.96),
  ]);
}

// ---- calcinculo (catene volanti) ----
function drawApSwings(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 2, 2);
  const T = run ? animT : 0;
  drawParts2(c, ax, ay, base, r, [
    { box: [0.12, 0.12, 1.88, 1.88], h: 2, cyl: true, col: { l: '#e8d6f4', r: '#c4acd8', t: '#f0e4f8' }, after() {
      if (DETAIL) groundPoly(R_C, SB_X, SB_Y, SB_B + 2 / STEP, SB_R, ellipsePts(1, 1, 0.3, 0.3, 20), AP_COL.purple);
    } },
    { box: [0.14, 0.14, 1.86, 1.86], z: 2, h: 40, draw() {
      const c2 = R_C; if (run) animSeen = true;
      const spin = run ? 0.6 + 0.4 * Math.sin(T * 0.35) : 0, th = T * 1.4, L = 15, al = spin * 0.95, R0 = 0.5, ZT = 31;
      const chairs = [];
      for (let k = 0; k < 12; k++) {
        const q = th + k / 12 * Math.PI * 2, rr = R0 + L / AP_PXT * Math.sin(al), u = 1 + Math.cos(q) * rr, v = 1 + Math.sin(q) * rr, z = ZT - L * Math.cos(al);
        chairs.push({ k, q, u, v, z, top: [1 + Math.cos(q) * R0, 1 + Math.sin(q) * R0], d: apDepth(u, v) });
      }
      chairs.sort((a, b) => a.d - b.d);
      const cd = apDepth(1, 1), chair = o => {
        const t = agP(o.top[0], o.top[1], ZT), p = agP(o.u, o.v, o.z);
        enLn(t, [p[0] - 0.6, p[1] - 0.4], '#8a9098', 0.4); enLn(t, [p[0] + 0.6, p[1] - 0.4], '#8a9098', 0.4);
        c2.fillStyle = AP_FUN[o.k % AP_FUN.length]; c2.fillRect(p[0] - 1.3, p[1] - 0.6, 2.6, 1.2);
        if (run && o.k % 4 !== 3) { apRider(c2, [p[0], p[1] - 0.4], 0.95, apShirt(o.k), apSkin(o.k), false); enLn([p[0] - 0.4, p[1] + 0.4], [p[0] - 0.4 + Math.sin(T * 6 + o.k), p[1] + 2.2], '#2b3a5c', 0.45); }
      };
      for (const o of chairs) if (o.d < cd) chair(o);
      // torre a righe
      const b0 = agP(1, 1, 2), t0 = agP(1, 1, ZT + 2), w = apRpx(0.11);
      for (let k = 0; k < 8; k++) { const y0 = b0[1] - (b0[1] - t0[1]) * k / 8, y1 = b0[1] - (b0[1] - t0[1]) * (k + 1) / 8; c2.fillStyle = k & 1 ? '#ffffff' : AP_COL.purple; c2.fillRect(b0[0] - w, y1, w * 2, y0 - y1 + 0.3); }
      c2.fillStyle = 'rgba(0,0,0,0.2)'; c2.fillRect(b0[0], t0[1], w, b0[1] - t0[1]);
      // ombrello in cima (gira)
      const n = 12, tip = agP(1, 1, ZT + 8), segs = [];
      for (let k = 0; k < n; k++) { const q0 = th + k / n * Math.PI * 2, q1 = q0 + Math.PI * 2 / n; segs.push({ k, q0, q1, d: apDepth(1 + Math.cos((q0 + q1) / 2) * 0.6, 1 + Math.sin((q0 + q1) / 2) * 0.6) }); }
      segs.sort((a, b) => a.d - b.d);
      for (const s of segs) {
        sbFill(c2, [agP(1 + Math.cos(s.q0) * 0.64, 1 + Math.sin(s.q0) * 0.64, ZT), agP(1 + Math.cos(s.q1) * 0.64, 1 + Math.sin(s.q1) * 0.64, ZT), tip], s.k & 1 ? '#ffffff' : AP_COL.pink);
        const f = rotVec(Math.cos((s.q0 + s.q1) / 2), Math.sin((s.q0 + s.q1) / 2), SB_R);
        if (f[0] + f[1] > 0) { const a = agP(1 + Math.cos(s.q0) * 0.64, 1 + Math.sin(s.q0) * 0.64, ZT), b = agP(1 + Math.cos(s.q1) * 0.64, 1 + Math.sin(s.q1) * 0.64, ZT); c2.fillStyle = AP_COL.yellow; c2.beginPath(); c2.moveTo(a[0], a[1]); c2.lineTo(b[0], b[1]); c2.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2.6, a[0], a[1]); c2.fill(); if (DETAIL) { c2.fillStyle = '#fff3b0'; c2.beginPath(); c2.arc(a[0], a[1], 0.45, 0, Math.PI * 2); c2.fill(); } }
      }
      enLn(tip, [tip[0], tip[1] - 4], '#d9b44a', 0.6); c2.fillStyle = AP_COL.yellow; c2.beginPath(); c2.arc(tip[0], tip[1] - 4.4, 0.9, 0, Math.PI * 2); c2.fill();
      for (const o of chairs) if (o.d >= cd) chair(o);
    } },
    apRail(0.04, 1.96, 0.8, 1.96), apRail(1.2, 1.96, 1.96, 1.96), apRail(0.04, 0.04, 1.96, 0.04), apRail(0.04, 0.04, 0.04, 1.96), apRail(1.96, 0.04, 1.96, 1.96),
  ]);
}

// ---- scivolo a spirale (torre a righe) ----
function drawApSpiral(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 2, 2);
  groundPoly(c, ax, ay, base, r, ellipsePts(1.42, 1.66, 0.26, 0.18, 16), '#3f8fd0');   // materasso dove si arriva
  const T = run ? animT : 0, ZT = 40, TURNS = 2.5, Q0 = Math.PI / 2;
  drawParts2(c, ax, ay, base, r, [
    { box: [0.3, 0.3, 1.7, 1.7], h: 54, draw() {
      const c2 = R_C; if (run) animSeen = true;
      const n = 70, segs = [], R1 = 0.3, R2 = 0.55;
      // lo scivolo scende girando: angolo da Q0 per TURNS giri, quota da ZT-2 a 2
      const at = (f) => { const q = Q0 + f * TURNS * Math.PI * 2, z = ZT - 2 - (ZT - 4) * f; return { q, z }; };
      for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n), qm = (a.q + b.q) / 2; segs.push({ a, b, d: apDepth(1 + Math.cos(qm) * 0.42, 1 + Math.sin(qm) * 0.42), z: (a.z + b.z) / 2, i }); }
      // chi scivola: 3 persone sul tappetino
      const people = [];
      if (run) for (let k = 0; k < 3; k++) { const f = ((T * 0.11 + k / 3) % 1), o = at(f), u = 1 + Math.cos(o.q) * 0.43, v = 1 + Math.sin(o.q) * 0.43; people.push({ f, o, u, v, d: apDepth(u, v), z: o.z, k }); }
      const cd = apDepth(1, 1);
      const seg = s => {
        const P = (q, rr, z) => agP(1 + Math.cos(q) * rr, 1 + Math.sin(q) * rr, z);
        sbFill(c2, [P(s.a.q, R1, s.a.z), P(s.b.q, R1, s.b.z), P(s.b.q, R2, s.b.z), P(s.a.q, R2, s.a.z)], s.i & 1 ? '#f2c230' : '#f6d35a');
        const f = rotVec(Math.cos(s.a.q), Math.sin(s.a.q), SB_R);
        if (f[0] + f[1] > -0.2) sbFill(c2, [P(s.a.q, R2, s.a.z), P(s.b.q, R2, s.b.z), P(s.b.q, R2, s.b.z + 1.6), P(s.a.q, R2, s.a.z + 1.6)], '#e0463c');   // bordo
      };
      const person = o => { const p = agP(o.u, o.v, o.z + 0.4); c2.fillStyle = '#8a5a3a'; c2.beginPath(); c2.ellipse(p[0], p[1], 1.6, 0.7, 0, 0, Math.PI * 2); c2.fill(); apRider(c2, p, 0.95, apShirt(o.k), apSkin(o.k), true); };
      const draw = (list) => { list.sort((a, b) => a.z - b.z); for (const o of list) (o.people ? person : seg)(o); };
      const back = segs.filter(s => s.d < cd), front = segs.filter(s => s.d >= cd);
      draw([...back, ...people.filter(p => p.d < cd).map(p => Object.assign(p, { people: true }))]);
      // torre a righe con la porta e le finestrelle
      const b0 = agP(1, 1, 0), t0 = agP(1, 1, ZT), w = apRpx(0.26);
      for (let k = 0; k < 8; k++) { const y0 = b0[1] - (b0[1] - t0[1]) * k / 8, y1 = b0[1] - (b0[1] - t0[1]) * (k + 1) / 8; c2.fillStyle = k & 1 ? '#ffffff' : AP_COL.red; c2.fillRect(b0[0] - w, y1, w * 2, y0 - y1 + 0.3); }
      c2.fillStyle = 'rgba(0,0,0,0.18)'; c2.fillRect(b0[0] + w * 0.15, t0[1], w * 0.85, b0[1] - t0[1]);
      c2.fillStyle = '#3a2a22'; c2.fillRect(b0[0] - 1.4, b0[1] - 6, 2.8, 6);
      if (DETAIL) for (let k = 1; k < 4; k++) { c2.fillStyle = '#8fc8ea'; c2.fillRect(b0[0] - 0.7, b0[1] - k * 9.5 - 4, 1.4, 2); }
      // casetta in cima con il tetto a punta e la bandiera
      const cb = agP(1, 1, ZT), ct = agP(1, 1, ZT + 6), cw = apRpx(0.34);
      c2.fillStyle = '#f6f2e8'; c2.fillRect(cb[0] - cw, ct[1], cw * 2, cb[1] - ct[1]);
      c2.fillStyle = '#8fc8ea'; c2.fillRect(cb[0] - cw + 1, ct[1] + 1.2, cw * 2 - 2, 2.4);
      c2.fillStyle = 'rgba(0,0,0,0.15)'; c2.fillRect(cb[0], ct[1], cw, cb[1] - ct[1]);
      c2.fillStyle = AP_COL.red; c2.beginPath(); c2.moveTo(ct[0] - cw - 1.2, ct[1] + 0.5); c2.lineTo(ct[0] + cw + 1.2, ct[1] + 0.5); c2.lineTo(ct[0], ct[1] - 10); c2.closePath(); c2.fill();
      c2.fillStyle = 'rgba(0,0,0,0.18)'; c2.beginPath(); c2.moveTo(ct[0], ct[1] + 0.5); c2.lineTo(ct[0] + cw + 1.2, ct[1] + 0.5); c2.lineTo(ct[0], ct[1] - 10); c2.closePath(); c2.fill();
      enLn([ct[0], ct[1] - 10], [ct[0], ct[1] - 14], '#d9b44a', 0.5);
      c2.fillStyle = AP_COL.yellow; c2.beginPath(); c2.moveTo(ct[0], ct[1] - 14); c2.lineTo(ct[0] + 3.4, ct[1] - 13 + (run ? Math.sin(animT * 3) * 0.4 : 0)); c2.lineTo(ct[0], ct[1] - 12); c2.fill();
      draw([...front, ...people.filter(p => p.d >= cd).map(p => Object.assign(p, { people: true }))]);
    } },
    apBin(0.2, 1.8), apRail(0.1, 0.1, 1.9, 0.1), apRail(0.1, 0.1, 0.1, 1.9), apRail(1.9, 0.1, 1.9, 1.9),
  ]);
}

// ---- torre a caduta libera ----
function apDropZ(T) {   // quota dell'anello: giù, sale piano, si ferma in cima, cade, frena
  const t = T % 22;
  if (t < 4) return 3;
  if (t < 13) return 3 + 79 * ((t - 4) / 9);
  if (t < 15) return 82;
  if (t < 16.2) { const f = (t - 15) / 1.2; return 82 - 66 * f * f; }
  if (t < 18) { const f = (t - 16.2) / 1.8; return 16 - 13 * (1 - (1 - f) * (1 - f)); }
  return 3;
}
function drawApDrop(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 2, 2);
  const T = run ? animT : 0, TOP = 92;
  drawParts2(c, ax, ay, base, r, [
    { box: [0.2, 0.2, 1.8, 1.8], h: 2, cyl: true, col: { l: '#d6dde4', r: '#b0bac4', t: '#e4eaf0' } },
    { box: [0.24, 0.24, 1.76, 1.76], z: 2, h: TOP + 10, draw() {
      const c2 = R_C; if (run) animSeen = true;
      const z = apDropZ(T), falling = run && (T % 22) > 15 && (T % 22) < 16.4, n = 10, R = 0.4;
      // la torre: traliccio quadrato blu (davanti al sedile dietro, dietro a quelli davanti)
      const tower = () => {
        const b0 = agP(1, 1, 2), t0 = agP(1, 1, TOP), w = apRpx(0.15);
        c2.fillStyle = '#2f6fc4'; c2.fillRect(b0[0] - w, t0[1], w * 2, b0[1] - t0[1]);
        c2.fillStyle = 'rgba(0,0,0,0.25)'; c2.fillRect(b0[0], t0[1], w, b0[1] - t0[1]);
        if (DETAIL) for (let y = t0[1] + 3; y < b0[1] - 2; y += 4) { enLn([b0[0] - w, y], [b0[0] + w, y + 3], 'rgba(255,255,255,0.35)', 0.35); enLn([b0[0] + w, y], [b0[0] - w, y + 3], 'rgba(255,255,255,0.25)', 0.35); }
        // cima con le luci e la scritta di colori
        const c0 = agP(1, 1, TOP), cw = apRpx(0.24);
        c2.fillStyle = AP_COL.yellow; c2.fillRect(c0[0] - cw, c0[1] - 7, cw * 2, 7);
        c2.fillStyle = 'rgba(0,0,0,0.18)'; c2.fillRect(c0[0], c0[1] - 7, cw, 7);
        c2.fillStyle = AP_COL.red; c2.beginPath(); c2.ellipse(c0[0], c0[1] - 7, cw, cw / 2, 0, 0, Math.PI * 2); c2.fill();
        if (DETAIL) for (let k = 0; k < 5; k++) { c2.fillStyle = (k + Math.floor(animT * 4)) & 1 && run ? '#ffffff' : '#ff7a5a'; c2.beginPath(); c2.arc(c0[0] - cw + 1 + k * (cw * 2 - 2) / 4, c0[1] - 3.5, 0.6, 0, Math.PI * 2); c2.fill(); }
        enLn([c0[0], c0[1] - 7], [c0[0], c0[1] - 12], '#c9ced4', 0.5); c2.fillStyle = '#ff3a3a'; c2.beginPath(); c2.arc(c0[0], c0[1] - 12.4, 0.7, 0, Math.PI * 2); c2.fill();
      };
      // l'anello con i sedili intorno alla torre
      const seats = [];
      for (let k = 0; k < n; k++) { const q = k / n * Math.PI * 2, u = 1 + Math.cos(q) * R, v = 1 + Math.sin(q) * R; seats.push({ k, q, u, v, d: apDepth(u, v) }); }
      seats.sort((a, b) => a.d - b.d);
      const cd = apDepth(1, 1);
      const ring = (front) => {
        const pts = []; for (let k = 0; k <= 24; k++) { const q = k / 24 * Math.PI * 2, f = rotVec(Math.cos(q), Math.sin(q), SB_R), fr = f[0] + f[1] >= 0; if (fr === front) pts.push(agP(1 + Math.cos(q) * 0.3, 1 + Math.sin(q) * 0.3, z + 4)); }
        for (let i = 0; i < pts.length - 1; i++) enLn(pts[i], pts[i + 1], '#d0d6dc', 2.2);
      };
      const seat = o => {
        const p = agP(o.u, o.v, z);
        c2.fillStyle = AP_FUN[o.k % AP_FUN.length]; c2.fillRect(p[0] - 1.3, p[1] - 3.6, 2.6, 3.6);
        c2.fillStyle = 'rgba(0,0,0,0.2)'; c2.fillRect(p[0], p[1] - 3.6, 1.3, 3.6);
        if (run && o.k % 3 !== 1) { apRider(c2, [p[0], p[1] - 0.6], 0.95, apShirt(o.k), apSkin(o.k), falling); enLn([p[0] - 0.4, p[1]], [p[0] - 0.4, p[1] + 2], '#2b3a5c', 0.45); enLn([p[0] + 0.4, p[1]], [p[0] + 0.4, p[1] + 2], '#2b3a5c', 0.45); }
      };
      ring(false);
      for (const o of seats) if (o.d < cd) seat(o);
      tower();
      for (const o of seats) if (o.d >= cd) seat(o);
      ring(true);
    } },
    { box: [1.6, 1.6, 1.92, 1.92], h: 7, col: hflat('#f6f2e8', '#d9d2c2', '#ffffff'), doors: [
      ...['+v', '+u', '-v', '-u'].map(f => ({ face: f, a: 1.65, b: 1.87, z0: 3, z1: 5.8, color: '#8fc8ea' }))],
      after(bx, top) { agFlatRoof([1.6, 1.6, 1.92, 1.92], top, AP_COL.blue, '#ffffff'); } },
    apRail(0.12, 1.92, 0.75, 1.92), apRail(0.12, 0.12, 1.92, 0.12), apRail(0.12, 0.12, 0.12, 1.92), apRail(1.92, 0.12, 1.92, 1.35),
  ]);
}

// ---- autoscontri ----
function drawApBumper(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 3, 2);
  const T = run ? animT : 0, F = [0.12, 0.12, 2.88, 1.88], ZR = 22;
  const col = { l: '#f2c230', r: '#c89c20', t: '#ffe27a', plain: true };
  const fascia = (B, face) => ({ box: B, z: ZR, h: 4, col: hflat(AP_COL.red, shadeC(AP_COL.red, -0.25), '#ff7a6a'), doors: [{ face, a: face[1] === 'v' ? B[0] : B[1], b: face[1] === 'v' ? B[2] : B[3], z0: 1.3, z1: 2.7, color: AP_COL.yellow }], after(bx, top) {
    if (!DETAIL) return;
    const f2 = sbSeen(face) ? face : null; if (!f2) return;
    const [a, b] = agFaceSpan(face, B), pts = []; for (let t = a + 0.06; t < b; t += 0.12) pts.push(agFacePt(face, B, t, ZR + 2));
    apBulbs(R_C, pts, 0.5, ['#ffffff', '#6ad0ff', '#ffe27a']);
  } });
  drawParts2(c, ax, ay, base, r, [
    { box: F, h: 1.4, col: hflat('#4a4f57', '#3a3f47', '#5a5f68'), after(bx, top) {
      const c2 = R_C;
      if (DETAIL) { for (let u = 0.3; u < 2.8; u += 0.3) enLn(agP(u, 0.2, 1.4), agP(u, 1.8, 1.4), 'rgba(255,255,255,0.08)', 0.5); for (let v = 0.3; v < 1.8; v += 0.3) enLn(agP(0.2, v, 1.4), agP(2.8, v, 1.4), 'rgba(255,255,255,0.08)', 0.5); }
      // bordo di gomma a strisce
      const e = [[0.2, 0.2], [2.8, 0.2], [2.8, 1.8], [0.2, 1.8], [0.2, 0.2]];
      for (let i = 0; i < 4; i++) { const n = 12; for (let k = 0; k < n; k++) { const a = e[i], b = e[i + 1], t0 = k / n, t1 = (k + 1) / n; enLn(agP(a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, 2.2), agP(a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, 2.2), k & 1 ? '#f2c230' : '#2b2b30', 1.6); } }
    } },
    ...[[0.12, 0.12], [2.76, 0.12], [0.12, 1.76], [2.76, 1.76]].map(([u, v]) => ({ box: [u, v, u + 0.12, v + 0.12], h: ZR + 4, col, doors: ['+v', '-v', '+u', '-u'].flatMap(f => [0, 1, 2, 3, 4].map(i => ({ face: f, a: f[1] === 'v' ? u : v, b: (f[1] === 'v' ? u : v) + 0.12, z0: 2 + i * 4, z1: 4 + i * 4, color: '#2b2b30' }))) })),
    { box: [0.3, 0.3, 2.7, 1.7], z: 1.4, h: 20, draw() {   // macchinine con l'asta e le scintille in alto
      const c2 = R_C; if (run) animSeen = true;
      const cars = [];
      for (let k = 0; k < 7; k++) {
        let u, v, hu, hv;
        if (run) { const a = 0.37 + k * 0.11, b2 = 0.53 + k * 0.07, p1 = k * 1.9, p2 = k * 2.7; u = 1.5 + 1.0 * Math.sin(T * a + p1); v = 1 + 0.48 * Math.sin(T * b2 + p2); hu = Math.cos(T * a + p1) * a; hv = 0.48 * Math.cos(T * b2 + p2) * b2; }
        else { u = 0.55 + k * 0.32; v = 0.5; hu = 0; hv = 1; }
        cars.push({ k, u, v, dir: apScreenDir(hu, hv), d: apDepth(u, v) });
      }
      cars.sort((a, b) => a.d - b.d);
      for (const o of cars) {
        const p = agP(o.u, o.v, 1.4), col = AP_FUN[o.k % AP_FUN.length], [sx, sy] = o.dir, ang = Math.atan2(sy * 0.5, sx);
        c2.fillStyle = 'rgba(0,0,0,0.3)'; c2.beginPath(); c2.ellipse(p[0], p[1] + 0.4, 4, 2, 0, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = '#2b2b30'; c2.beginPath(); c2.ellipse(p[0], p[1] - 0.8, 3.8, 1.9, ang, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = col; c2.beginPath(); c2.ellipse(p[0], p[1] - 1.9, 3.3, 1.6, ang, 0, Math.PI * 2); c2.fill();
        c2.fillStyle = shadeC(col, -0.25); c2.beginPath(); c2.ellipse(p[0] - sx * 1.2, p[1] - 2.6 - sy * 0.6, 1.6, 1.2, ang, 0, Math.PI * 2); c2.fill();   // schienale
        if (DETAIL) { c2.fillStyle = 'rgba(255,255,255,0.45)'; c2.beginPath(); c2.ellipse(p[0] + sx * 1.3, p[1] - 2.1 + sy * 0.6, 1, 0.5, ang, 0, Math.PI * 2); c2.fill(); }
        if (run) apRider(c2, [p[0] - sx * 0.3, p[1] - 2.2 - sy * 0.2], 0.95, apShirt(o.k), apSkin(o.k), o.k % 3 === 0);
        const pole = [p[0] - sx * 1.8, p[1] - 2 - sy * 0.9], top = agP(o.u - (o.dir[0] ? 0 : 0), o.v, ZR - 0.5);
        enLn(pole, [pole[0], top[1]], '#9aa1a9', 0.4);
        if (run && DETAIL && Math.sin(T * 13 + o.k * 2.3) > 0.55) { c2.fillStyle = '#fff6a0'; for (let s = 0; s < 3; s++) { c2.beginPath(); c2.arc(pole[0] + Math.sin(T * 20 + s * 2) * 1.6, top[1] + 0.6 + Math.cos(T * 17 + s) * 0.8, 0.45, 0, Math.PI * 2); c2.fill(); } }
      }
    } },
    // rete del soffitto (dopo le macchinine: sta sopra) e il bordo con le luci
    fascia([0.24, 0.12, 2.76, 0.2], '-v'), fascia([0.24, 1.8, 2.76, 1.88], '+v'), fascia([0.12, 0.24, 0.2, 1.76], '-u'), fascia([2.8, 0.24, 2.88, 1.76], '+u'),   // gli angoli sono le colonne (alte fino in cima)
    { box: [0.2, 0.2, 2.8, 1.8], z: ZR + 2, h: 0.6, draw() {
      if (!DETAIL) return;
      for (let u = 0.2; u <= 2.81; u += 0.2) enLn(agP(u, 0.2, ZR + 2.2), agP(u, 1.8, ZR + 2.2), 'rgba(60,64,72,0.55)', 0.35);
      for (let v = 0.2; v <= 1.81; v += 0.2) enLn(agP(0.2, v, ZR + 2.2), agP(2.8, v, ZR + 2.2), 'rgba(60,64,72,0.55)', 0.35);
    } },
  ]);
}

// ---- casa stregata ----
function drawApHaunted(c, ax, ay, base, r, run) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#6a7a4a');   // prato secco
  groundRect(c, ax, ay, base, [1.0, 0.95, 1.4, 1.97], r, '#8a7a62');
  if (DETAIL) { for (const u of [1.13, 1.27]) groundLine(c, ax, ay, base, r, [[u, 0.9], [u, 1.97]], '#5a5f67', 0.8); for (let v = 1.0; v < 1.97; v += 0.08) groundLine(c, ax, ay, base, r, [[1.08, v], [1.32, v]], '#4a3a2a', 0.6); }
  const T = run ? animT : 0, WALL = hflat('#5e5470', '#463e58', '#6e6480'), B = [0.25, 0.2, 2.0, 0.92], TW_ = [2.06, 0.22, 2.62, 0.78];
  const glow = (f, a, b, z0, z1) => ({ face: f, a, b, z0, z1, color: '#ffb347', paint(c2, P, q) { sbFill(c2, q, winKeyColor({}) || '#ffb347'); if (DETAIL) { enLn(P(0, 0.35), P(1, 0.65), '#5a3a22', 0.7); enLn(P(0, 0.75), P(1, 0.45), '#5a3a22', 0.7); } } });
  drawParts2(c, ax, ay, base, r, [
    { box: B, h: 20, col: WALL, roof: { rh: 11, back: '#2e2838', roof: '#3a3346' }, doors: [
      { face: '+v', a: 0.98, b: 1.42, z1: 10, color: '#141018', paint(c2, P, q) {   // la bocca dove entrano i carrelli
        sbFill(c2, q, '#141018'); if (!DETAIL) return;
        sbFill(c2, [P(0.1, 0), P(0.9, 0), P(0.9, 0.2), P(0.1, 0.2)], 'rgba(120,255,140,0.25)');
        for (let k = 0; k < 5; k++) { const a = P(0.1 + k * 0.2, 1), b = P(0.2 + k * 0.2, 0.82); c2.fillStyle = '#f4efe2'; c2.beginPath(); c2.moveTo(a[0] - 0.8, a[1]); c2.lineTo(a[0] + 0.8, a[1]); c2.lineTo(b[0], b[1]); c2.fill(); }
      } },
      glow('+v', 0.42, 0.62, 5, 9), glow('+v', 1.66, 1.86, 5, 9), glow('+v', 0.42, 0.62, 13, 17), glow('+v', 1.05, 1.35, 13, 17), glow('+v', 1.66, 1.86, 13, 17),
      glow('-v', 0.5, 0.7, 6, 10), glow('-v', 1.5, 1.7, 13, 17), glow('+u', 0.35, 0.55, 12, 16), glow('-u', 0.4, 0.6, 6, 10), glow('-u', 0.55, 0.75, 13, 17),
      { face: '+v', a: 1.12, b: 1.28, z0: 11, z1: 13, color: '#f4efe2' }],
      chimney: { box: [0.45, 0.45, 0.6, 0.6], over: 5, col: hflat('#5a4a5a', '#463a46', '#6a5a6a') } },
    { group: [
      { box: TW_, h: 32, col: hflat('#544a66', '#3e3650', '#645a76'), doors: [
        glow('+v', 2.24, 2.44, 22, 27), glow('-v', 2.24, 2.44, 22, 27), glow('+u', 0.4, 0.6, 14, 19), glow('-u', 0.4, 0.6, 22, 27),
        ...['+v', '-v', '+u', '-u'].map(f => ({ face: f, a: f[1] === 'v' ? TW_[0] : TW_[1], b: f[1] === 'v' ? TW_[2] : TW_[3], z0: 30, z1: 32, color: '#2e2838' }))] },
      { box: [TW_[0] + 0.04, TW_[1] + 0.04, TW_[2] - 0.04, TW_[3] - 0.04], z: 32, h: 20, draw() {   // guglia storta
        const c2 = R_C, b0 = agP(TW_[0] - 0.02, TW_[3] + 0.02, 32), b1 = agP(TW_[2] + 0.02, TW_[3] + 0.02, 32), b2 = agP(TW_[2] + 0.02, TW_[1] - 0.02, 32), tp = agP(2.4, 0.46, 50);
        const tip = [tp[0] + 3, tp[1]];
        sbFill(c2, [b0, b1, tip], '#2e2838'); sbFill(c2, [b1, b2, tip], '#221e2a');
        enLn(tip, [tip[0] + 1.5, tip[1] - 3], '#5a5f67', 0.4);
      } },
    ] },
    // fantasma alla finestra della torre (va e viene)
    { box: [2.26, 0.79, 2.42, 0.82], z: 21, h: 8, draw() {
      if (!run || !sbSeen('+v')) return; animSeen = true;
      const c2 = R_C, a = Math.max(0, Math.sin(T * 0.9)), p = agP(2.34, 0.8, 24);
      if (a < 0.05) return;
      c2.fillStyle = 'rgba(240,250,255,' + (0.85 * a).toFixed(2) + ')'; c2.beginPath(); c2.arc(p[0], p[1] - 0.5, 1.6, Math.PI, 0); c2.lineTo(p[0] + 1.6, p[1] + 1.8); for (let k = 0; k < 4; k++) c2.lineTo(p[0] + 1.2 - k * 0.8, p[1] + (k & 1 ? 1.8 : 1.2)); c2.lineTo(p[0] - 1.6, p[1] + 1.8); c2.closePath(); c2.fill();
      c2.fillStyle = 'rgba(20,20,30,' + a.toFixed(2) + ')'; c2.fillRect(p[0] - 0.8, p[1] - 0.8, 0.5, 0.6); c2.fillRect(p[0] + 0.3, p[1] - 0.8, 0.5, 0.6);
    } },
    // pipistrelli sopra il tetto
    { box: [0.6, 0.3, 2.4, 0.8], z: 34, h: 14, draw() {
      if (!run) return; animSeen = true;
      const c2 = R_C;
      for (let k = 0; k < 4; k++) {
        const q = T * (0.8 + k * 0.15) + k * 1.6, p = agP(1.5 + Math.cos(q) * 0.7, 0.55 + Math.sin(q) * 0.25, 38 + Math.sin(T * 2 + k) * 4), f = Math.sin(T * 14 + k) * 1.4;
        c2.fillStyle = '#1a1420'; c2.beginPath(); c2.moveTo(p[0], p[1]); c2.lineTo(p[0] - 2.2, p[1] - 0.6 - f); c2.lineTo(p[0] - 1, p[1] + 0.2); c2.lineTo(p[0], p[1] + 0.6); c2.lineTo(p[0] + 1, p[1] + 0.2); c2.lineTo(p[0] + 2.2, p[1] - 0.6 - f); c2.closePath(); c2.fill();
      }
    } },
    // portico sghembo sopra l'entrata
    { group: [
      ...[[0.95, 1.08], [1.45, 1.08]].map(([u, v]) => ({ box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: 11, col: hflat('#3a3036', '#2a2228', '#4a4046') })),
      { box: [0.9, 0.92, 1.5, 1.12], z: 11, h: 1.2, col: hflat('#3a3346', '#2e2838', '#4a4256') },
    ] },
    // carrello dei visitatori: entra nella casa
    { box: [1.08, 1.0, 1.32, 1.95], h: 8, draw() {
      const c2 = R_C; if (run) animSeen = true;
      const f = run ? (T * 0.16) % 1 : 0.55, v = 1.9 - f * 1.0, p = agP(1.2, v, 0.6);
      if (v < 1.02) return;
      const dir = apScreenDir(0, -1), [sx, sy] = dir;
      c2.fillStyle = '#2b2b30'; c2.beginPath(); c2.ellipse(p[0], p[1], 3.8, 1.8, Math.atan2(sy * 0.5, sx), 0, Math.PI * 2); c2.fill();
      c2.fillStyle = '#8a1a2a'; c2.beginPath(); c2.ellipse(p[0], p[1] - 1.5, 3.6, 1.7, Math.atan2(sy * 0.5, sx), 0, Math.PI * 2); c2.fill();
      c2.fillStyle = '#b02a3a'; c2.beginPath(); c2.ellipse(p[0] + sx * 1.5, p[1] - 2.8 + sy * 0.6, 1.8, 1.4, 0, 0, Math.PI * 2); c2.fill();
      if (run) for (let k = 0; k < 2; k++) apRider(c2, [p[0] - sx * (k - 0.5) * 2.4, p[1] - 2 - sy * (k - 0.5) * 1.1], 0.95, apShirt(k + 3), apSkin(k + 2), k === 0);
    } },
    // cimitero: lapidi, croci e l'albero secco; zucche dall'altra parte
    ...[[0.3, 1.25], [0.55, 1.35], [0.8, 1.22], [0.35, 1.62], [0.65, 1.7]].map(([u, v], i) => ({ box: [u - 0.06, v - 0.02, u + 0.06, v + 0.02], h: i & 1 ? 5 : 4, col: hflat('#9aa0a8', '#7a8088', '#b0b6be'), after(bx, top) {
      if (!DETAIL) return; const p = agP(u, v + 0.02, i & 1 ? 5 : 4); R_C.fillStyle = '#9aa0a8'; R_C.beginPath(); R_C.arc(p[0], p[1], 1.6, Math.PI, 0); R_C.fill();
      if (sbSeen('+v')) enLn(agP(u, v + 0.021, 2), agP(u, v + 0.021, 3.4), '#5a5f67', 0.5);
    } })),
    { box: [0.12, 1.45, 0.24, 1.57], h: 22, draw() {
      const c2 = R_C, b0 = agP(0.18, 1.51, 0), t = [b0[0], b0[1] - 12];
      c2.strokeStyle = '#3a2a22'; c2.lineCap = 'round'; c2.lineWidth = 1.6; c2.beginPath(); c2.moveTo(b0[0], b0[1]); c2.quadraticCurveTo(b0[0] - 1.5, b0[1] - 6, t[0], t[1]); c2.stroke();
      c2.lineWidth = 0.8; c2.beginPath();
      for (const [dx, dy, ex, ey] of [[-5, -5, -7, -8], [4, -3, 6, -7], [-2, -6, 1, -10], [2, -2, 6, -1]]) { c2.moveTo(t[0], t[1] + 2); c2.quadraticCurveTo(t[0] + dx, t[1] + dy + 2, t[0] + ex, t[1] + ey + 2); }
      c2.stroke(); c2.lineCap = 'butt';
    } },
    ...[[1.75, 1.3], [2.05, 1.55], [2.45, 1.35], [2.6, 1.7]].map(([u, v], i) => ({ box: [u - 0.06, v - 0.06, u + 0.06, v + 0.06], h: 3.4, draw() {
      const c2 = R_C, p = agP(u, v, 0); c2.fillStyle = '#ff8a2a'; c2.beginPath(); c2.ellipse(p[0], p[1] - 1.6, 2.2, 1.6, 0, 0, Math.PI * 2); c2.fill();
      c2.fillStyle = 'rgba(0,0,0,0.18)'; c2.beginPath(); c2.ellipse(p[0] + 0.8, p[1] - 1.5, 1.2, 1.5, 0, 0, Math.PI * 2); c2.fill();
      c2.fillStyle = winKeyColor({}) || '#3a2a10'; c2.beginPath(); c2.moveTo(p[0] - 1.1, p[1] - 2); c2.lineTo(p[0] - 0.5, p[1] - 2.6); c2.lineTo(p[0] - 0.2, p[1] - 2); c2.moveTo(p[0] + 0.3, p[1] - 2); c2.lineTo(p[0] + 0.7, p[1] - 2.6); c2.lineTo(p[0] + 1.2, p[1] - 2); c2.fill();
      c2.fillRect(p[0] - 0.9, p[1] - 1.3, 1.8, 0.35); enLn([p[0], p[1] - 3.2], [p[0] + 0.4, p[1] - 4], '#3f7a2a', 0.5);
    } })),
    apFence(0.06, 1.94, 0.94, 1.94, 5, '#2a2a30'), apFence(1.46, 1.94, 2.94, 1.94, 5, '#2a2a30'), apFence(0.06, 1.06, 0.06, 1.94, 5, '#2a2a30'), apFence(2.94, 1.06, 2.94, 1.94, 5, '#2a2a30'),
  ]);
}

// ---- ruota panoramica ----
function drawApWheel(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 3, 2);
  const T = run ? animT : 0, HUB = 31, R = 1.2, VW = 0.9, RZ = R * AP_PXT;
  const STEEL = '#eef0f2', STEELD = '#c4cad0';
  const frame = (v) => ({ box: [0.7, v - 0.05, 2.3, v + 0.05], h: HUB + 2, draw() {
    const top = agP(1.5, v, HUB), l = agP(0.78, v, 0), rr = agP(2.22, v, 0);
    enLn(l, top, STEELD, 2); enLn(rr, top, STEELD, 2); enLn(l, top, STEEL, 1.1); enLn(rr, top, STEEL, 1.1);
    const m1 = agP(1.04, v, HUB * 0.4), m2 = agP(1.96, v, HUB * 0.4); enLn(m1, m2, STEELD, 0.9);
    if (DETAIL) for (let k = 1; k < 5; k++) { const f = k / 5, a = agP(0.78 + 0.72 * f, v, HUB * f), b = agP(2.22 - 0.72 * f, v, HUB * f); enLn(a, b, 'rgba(160,170,180,0.5)', 0.35); }
  } });
  drawParts2(c, ax, ay, base, r, [
    frame(0.62),
    { box: [1.2, 0.72, 1.8, 1.1], h: 3, col: hflat('#d9ccb2', '#b8ab92', '#e8dcc6') },   // pedana sotto la ruota
    { box: [0.25, 0.83, 2.75, 0.97], h: HUB + RZ + 4, draw() {
      const c2 = R_C; if (run) animSeen = true;
      const th = T * 0.12, P = (q, rr, dz = 0) => agP(1.5 + Math.cos(q) * rr, VW, HUB + Math.sin(q) * rr * AP_PXT + dz);
      // cerchi
      for (const [rr, w, col] of [[R, 1.6, '#f6f2e8'], [R * 0.86, 0.8, '#e0e4e8']]) { c2.strokeStyle = col; c2.lineWidth = w; c2.beginPath(); for (let k = 0; k <= 48; k++) { const p = P(k / 48 * Math.PI * 2, rr); k ? c2.lineTo(p[0], p[1]) : c2.moveTo(p[0], p[1]); } c2.stroke(); }
      // raggi (girano)
      for (let k = 0; k < 16; k++) { const q = th + k / 16 * Math.PI * 2; enLn(P(q, 0.08), P(q, R), '#c9ced4', 0.45); if (DETAIL && k & 1) enLn(P(q, R * 0.86), P(q + Math.PI / 8, R), 'rgba(200,205,210,0.6)', 0.35); }
      const hub = P(0, 0); c2.fillStyle = '#9aa1a9'; c2.beginPath(); c2.arc(hub[0], hub[1], 2.2, 0, Math.PI * 2); c2.fill(); c2.fillStyle = AP_COL.red; c2.beginPath(); c2.arc(hub[0], hub[1], 1.1, 0, Math.PI * 2); c2.fill();
      // lampadine sul cerchio
      if (DETAIL) { const pts = []; for (let k = 0; k < 32; k++) pts.push(P(th + k / 32 * Math.PI * 2, R)); apBulbs(c2, pts, 0.5, ['#fff3b0', '#ff7a9a', '#7ad8ff']); }
      // cabine appese (restano dritte)
      for (let k = 0; k < 12; k++) {
        const q = th + k / 12 * Math.PI * 2, h = P(q, R), col = AP_FUN[k % AP_FUN.length];
        enLn(h, [h[0], h[1] + 2], '#8a9098', 0.5);
        const x = h[0], y = h[1] + 2;
        c2.fillStyle = col; c2.beginPath(); c2.moveTo(x - 2.6, y + 0.8); c2.lineTo(x + 2.6, y + 0.8); c2.lineTo(x + 2.2, y + 6.4); c2.quadraticCurveTo(x, y + 7.6, x - 2.2, y + 6.4); c2.closePath(); c2.fill();
        c2.fillStyle = 'rgba(0,0,0,0.18)'; c2.fillRect(x, y + 0.8, 2.4, 5.6);
        c2.fillStyle = '#bfe3f2'; c2.fillRect(x - 1.9, y + 2, 3.8, 2.2);
        if (run && k % 3 !== 2) { c2.fillStyle = apSkin(k); c2.beginPath(); c2.arc(x - 0.8, y + 3.2, 0.65, 0, Math.PI * 2); c2.arc(x + 0.9, y + 3.3, 0.65, 0, Math.PI * 2); c2.fill(); }
        c2.fillStyle = shadeC(col, 0.2); c2.beginPath(); c2.moveTo(x - 2.9, y + 1); c2.quadraticCurveTo(x, y - 1.2, x + 2.9, y + 1); c2.closePath(); c2.fill();
      }
    } },
    frame(1.18),
    // biglietteria e fila davanti
    { box: [2.35, 1.3, 2.8, 1.75], h: 11, col: hflat(AP_COL.teal, shadeC(AP_COL.teal, -0.2), '#5ad0c4'), doors: [
      { face: '+v', a: 2.45, b: 2.7, z0: 4, z1: 8.5, color: '#3a3f4a' }, ...['-v', '+u', '-u'].map(f => ({ face: f, a: (f[1] === 'v' ? 2.35 : 1.3) + 0.1, b: (f[1] === 'v' ? 2.8 : 1.75) - 0.1, z0: 5, z1: 8.5, color: '#8fc8ea' }))],
      after(bx, top) { agFlatRoof([2.35, 1.3, 2.8, 1.75], top, AP_COL.yellow, '#ffffff'); } },
    apRail(1.25, 1.35, 1.25, 1.9), apRail(1.75, 1.35, 1.75, 1.9), apRail(1.25, 1.35, 1.75, 1.35),
    apBin(2.85, 1.88),
  ]);
}

// ---- nave pirata ----
function drawApPirate(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 3, 2);
  const T = run ? animT : 0, PIV = 38, ARM = 24;
  const frame = (v) => ({ box: [0.62, v - 0.05, 2.38, v + 0.05], h: PIV + 2, draw() {
    const top = agP(1.5, v, PIV), l = agP(0.68, v, 0), rr = agP(2.32, v, 0);
    for (const [w, col] of [[2.4, '#6a4a2a'], [1.4, '#8a6238']]) { enLn(l, top, col, w); enLn(rr, top, col, w); }
    const m1 = agP(1.0, v, PIV * 0.38), m2 = agP(2.0, v, PIV * 0.38); enLn(m1, m2, '#6a4a2a', 1.2);
    const tp = agP(1.5, v, PIV); R_C.fillStyle = '#2b2b30'; R_C.beginPath(); R_C.arc(tp[0], tp[1], 1.6, 0, Math.PI * 2); R_C.fill();
  } });
  drawParts2(c, ax, ay, base, r, [
    frame(0.36),
    { box: [0.55, 0.62, 2.45, 1.38], h: 1.6, col: hflat('#7a6a52', '#5a4a3a', '#8a7a62') },   // pedana
    { box: [0.32, 0.58, 2.68, 1.42], z: 1.6, h: PIV + 18, draw() {
      const c2 = R_C; if (run) animSeen = true;
      const ph = run ? 0.95 * Math.sin(T * 1.05) : 0, cp = Math.cos(ph), sp = Math.sin(ph);
      // punto della nave (a lungo, w di lato, z in px sopra il ponte) -> punto sullo schermo
      const W0 = 1, P = (a, w, z) => { const X = a * AP_PXT, Z = (PIV - ARM) + z - PIV, X2 = X * cp - Z * sp, Z2 = PIV + X * sp + Z * cp; return agP(1.5 + X2 / AP_PXT, W0 + w, Z2); };
      const ws = sbSeen('+v') ? 1 : -1;   // lato della nave che si vede
      // bracci del lato lontano
      for (const a of [-0.25, 0.25]) enLn(agP(1.5, W0 - ws * 0.38, PIV), P(a, -ws * 0.3, 0), '#9aa1a9', 1);
      // ponte con le file di sedili
      const L = 1.05, deck = []; for (let k = 0; k <= 12; k++) { const a = -L + 2 * L * k / 12, w = 0.3 * Math.sqrt(Math.max(0, 1 - Math.pow(a / (L + 0.05), 6))); deck.push([a, w]); }
      sbFill(c2, [...deck.map(([a, w]) => P(a, -w, 0)), ...deck.slice().reverse().map(([a, w]) => P(a, w, 0))], '#a8743e');
      if (DETAIL) for (let k = 1; k < 12; k++) { const [a, w] = deck[k]; enLn(P(a, -w, 0), P(a, w, 0), 'rgba(80,50,20,0.35)', 0.35); }
      // gente seduta in file (alza le braccia in alto quando la nave è inclinata)
      for (let k = -4; k <= 4; k++) { if (k === 0) continue; const a = k * 0.21; for (const w of [-0.12, 0.12]) { const p = P(a, w * ws, 0.5); c2.fillStyle = '#6a3a1a'; c2.fillRect(p[0] - 1, p[1] - 1, 2, 1.2); if (run && (k + (w > 0 ? 1 : 0)) % 3) apRider(c2, [p[0], p[1] - 0.6], 0.9, apShirt(k + 5 + (w > 0 ? 2 : 0)), apSkin(k + 9), Math.abs(sp) > 0.55 && Math.sign(k) === -Math.sign(sp)); } }
      // albero con la vela e la bandiera dei pirati
      const m0 = P(0, 0, 0), m1 = P(0, 0, 22); enLn(m0, m1, '#5a3a20', 1.2);
      const s0 = P(-0.05, 0, 20), s1 = P(0.05, 0, 20), s2 = P(0.05, 0, 8), s3 = P(-0.05, 0, 8);
      const sw = 4.6;
      c2.fillStyle = '#f4efe2'; c2.beginPath(); c2.moveTo(s0[0] - sw, s0[1]); c2.lineTo(s1[0] + sw, s1[1]); c2.quadraticCurveTo(s2[0] + sw + 1.5, (s1[1] + s2[1]) / 2, s2[0] + sw, s2[1]); c2.lineTo(s3[0] - sw, s3[1]); c2.quadraticCurveTo(s3[0] - sw + 1.5, (s0[1] + s3[1]) / 2, s0[0] - sw, s0[1]); c2.closePath(); c2.fill();
      if (DETAIL) { const sk = P(0, 0, 14.5); c2.fillStyle = '#2b2b30'; c2.beginPath(); c2.arc(sk[0], sk[1], 1.6, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#f4efe2'; c2.fillRect(sk[0] - 0.8, sk[1] - 0.5, 0.6, 0.6); c2.fillRect(sk[0] + 0.2, sk[1] - 0.5, 0.6, 0.6); enLn([sk[0] - 2.4, sk[1] + 1.6], [sk[0] + 2.4, sk[1] + 3.6], '#2b2b30', 0.6); enLn([sk[0] + 2.4, sk[1] + 1.6], [sk[0] - 2.4, sk[1] + 3.6], '#2b2b30', 0.6); }
      c2.fillStyle = '#1a1a1e'; c2.beginPath(); c2.moveTo(m1[0], m1[1]); c2.lineTo(m1[0] + 4, m1[1] + 0.8 + (run ? Math.sin(animT * 4) * 0.5 : 0)); c2.lineTo(m1[0], m1[1] + 2.6); c2.fill();
      // fiancata che si vede: legno a corsi, fascia gialla, scudi, prua e poppa alzate
      const side = [], keel = [];
      for (let k = 0; k <= 12; k++) { const [a, w] = deck[k], rise = Math.pow(Math.abs(a) / L, 3) * 6; side.push(P(a, w * ws, rise)); keel.push(P(a * 0.86, 0.05 * ws, -7 + rise * 0.6)); }
      sbFill(c2, [...side, ...keel.slice().reverse()], '#7a4a24');
      if (DETAIL) {
        for (const f of [0.3, 0.6]) { const pts = side.map((p, i) => [p[0] + (keel[i][0] - p[0]) * f, p[1] + (keel[i][1] - p[1]) * f]); for (let i = 0; i < pts.length - 1; i++) enLn(pts[i], pts[i + 1], 'rgba(40,20,10,0.4)', 0.4); }
        const band = side.map((p, i) => [p[0] + (keel[i][0] - p[0]) * 0.15, p[1] + (keel[i][1] - p[1]) * 0.15]); for (let i = 0; i < band.length - 1; i++) enLn(band[i], band[i + 1], '#f2c230', 0.9);
        for (let k = 2; k <= 10; k += 2) { const p = [side[k][0] + (keel[k][0] - side[k][0]) * 0.45, side[k][1] + (keel[k][1] - side[k][1]) * 0.45]; c2.fillStyle = k % 4 ? AP_COL.red : AP_COL.blue; c2.beginPath(); c2.arc(p[0], p[1], 1.3, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#f2c230'; c2.beginPath(); c2.arc(p[0], p[1], 0.45, 0, Math.PI * 2); c2.fill(); }
      }
      // polena (testa di drago) a prua
      const bow = P(L + 0.08, 0, 7.5); c2.fillStyle = '#2f8f4a'; c2.beginPath(); c2.ellipse(bow[0], bow[1], 1.8, 1.2, 0, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#f2c230'; c2.fillRect(bow[0] + 0.2, bow[1] - 0.6, 0.5, 0.5);
      // bracci del lato vicino
      for (const a of [-0.25, 0.25]) enLn(agP(1.5, W0 + ws * 0.38, PIV), P(a, ws * 0.3, 0), '#c9ced4', 1.1);
    } },
    frame(1.64),
    apRail(0.2, 1.88, 1.3, 1.88), apRail(1.7, 1.88, 2.8, 1.88), apRail(0.2, 0.12, 2.8, 0.12),
    apBin(0.12, 1.88),
  ]);
}

// ---- percorsi (montagne russe, bruco, rapide) ----
// comandi: ['S', lunghezza] dritto, ['T', angolo, raggio] curva (angolo > 0 = verso +v partendo da +u); quote: [s, z] (px)
const AP_TRACKS = {};
function apTrackBuild(key, start, h0, cmds, zKeys, step = 0.04) {
  if (AP_TRACKS[key]) return AP_TRACKS[key];
  const P = []; let [u, v] = start, h = h0;
  P.push([u, v, h]);
  for (const c of cmds) {
    if (c[0] === 'S') { const n = Math.max(1, Math.round(c[1] / step)); for (let i = 1; i <= n; i++) P.push([u + Math.cos(h) * c[1] * i / n, v + Math.sin(h) * c[1] * i / n, h]); u += Math.cos(h) * c[1]; v += Math.sin(h) * c[1]; }
    else { const dh = c[1], R = c[2], sg = Math.sign(dh), cu = u + R * Math.cos(h + sg * Math.PI / 2), cv = v + R * Math.sin(h + sg * Math.PI / 2), n = Math.max(2, Math.round(Math.abs(dh) * R / step));
      for (let i = 1; i <= n; i++) { const hh = h + dh * i / n; P.push([cu + R * Math.cos(hh - sg * Math.PI / 2), cv + R * Math.sin(hh - sg * Math.PI / 2), hh]); }
      h += dh; u = P[P.length - 1][0]; v = P[P.length - 1][1]; }
  }
  const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const len = s[s.length - 1];
  const zAt = x => { for (let i = 0; i < zKeys.length - 1; i++) { const [a, za] = zKeys[i], [b, zb] = zKeys[i + 1]; if (x <= b) { const f = (x - a) / Math.max(1e-6, b - a); return za + (zb - za) * (0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, f)))); } } return zKeys[zKeys.length - 1][1]; };
  const pts = P.map((p, i) => ({ u: p[0], v: p[1], h: p[2], s: s[i], z: zAt(s[i] / len * zKeys[zKeys.length - 1][0]) }));
  return (AP_TRACKS[key] = { pts, len, zAt: x => zAt(x / len * zKeys[zKeys.length - 1][0]) });
}
function apTrackAt(T, s) {   // punto del percorso a distanza s (con la direzione)
  const L = T.len; s = ((s % L) + L) % L;
  const P = T.pts; let lo = 0, hi = P.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
  const a = P[lo], b = P[hi], f = (s - a.s) / Math.max(1e-6, b.s - a.s);
  const z = a.z + (b.z - a.z) * f, du = b.u - a.u, dv = b.v - a.v, L2 = Math.hypot(du, dv) || 1;
  return { u: a.u + du * f, v: a.v + dv * f, z, hu: du / L2, hv: dv / L2, slope: (b.z - a.z) / Math.max(1e-6, b.s - a.s) };
}
// pezzi del binario: ogni pezzo è un tratto corto (n punti) con le sue colonne sotto
function apTrackParts(T, style, every = 8) {
  const out = [], P = T.pts, N = P.length;
  for (let i = 0; i < N - 1; i += every) {
    const seg = P.slice(i, Math.min(N, i + every + 1));
    let u0 = 9, v0 = 9, u1 = -9, v1 = -9, z0 = 999, z1 = -999;
    for (const p of seg) { u0 = Math.min(u0, p.u); v0 = Math.min(v0, p.v); u1 = Math.max(u1, p.u); v1 = Math.max(v1, p.v); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const pad = style.w + 0.01;
    out.push({ box: [u0 - pad, v0 - pad, u1 + pad, v1 + pad], z: Math.max(0, z0 - style.under), h: z1 - z0 + style.under + style.over, track: true, zTop: z1, draw() { style.draw(seg); } });
    // colonne (sotto il binario alto)
    const p = seg[0];
    if (style.post && p.z > style.post.min && Math.round(i / every) % style.post.every === 0) out.push(style.post.part(p));
  }
  return out;
}
// orario di un treno: tempo -> s della testa (sosta in stazione, poi il giro con la velocità del tratto)
const AP_TIMES = {};
function apTimetable(key, T, speedAt, dwell, s0) {
  if (AP_TIMES[key]) return AP_TIMES[key];
  const ds = 0.04, ts = [0];
  let t = 0;
  for (let s = ds; s <= T.len + 1e-6; s += ds) { t += ds / Math.max(0.05, speedAt(s0 + s - ds / 2)); ts.push(t); }
  const run = t;
  return (AP_TIMES[key] = { cycle: run + dwell, at(tau) {
    tau = ((tau % (run + dwell)) + run + dwell) % (run + dwell);
    if (tau < dwell) return s0;
    const x = tau - dwell; let lo = 0, hi = ts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ts[m] <= x) lo = m; else hi = m; }
    const f = (x - ts[lo]) / Math.max(1e-6, ts[hi] - ts[lo]);
    return s0 + (lo + f) * ds;
  } });
}
// carrelli: pezzi che si spostano, sempre sopra i pezzi di binario che toccano
function apCarParts(track, parts, heads, gap, n, drawCar, half = 0.13) {
  const out = [], tracks = parts.filter(p => p.track || p.post);
  for (const s0 of heads) for (let k = 0; k < n; k++) {
    const o = apTrackAt(track, s0 - k * gap), box = [o.u - half, o.v - half, o.u + half, o.v + half];
    const after = new Set(tracks.filter(p => p.box[0] < box[2] && p.box[2] > box[0] && p.box[1] < box[3] && p.box[3] > box[1] && (p.z || 0) <= o.z + 1));
    out.push({ box, z: o.z, h: 6, afterP: after, draw() { drawCar(o, k); } });
  }
  return out;
}
// carrello delle montagne russe: prisma orientato lungo il binario, inclinato con la pendenza
function apCoasterCar(o, k, col, run, arms, L = 0.11, Wd = 0.075, H = 3) {
  const c = R_C, nu = -o.hv, nv = o.hu, sl = o.slope;
  const pt = (a, w, dz) => agP(o.u + o.hu * a + nu * w, o.v + o.hv * a + nv * w, o.z + 1 + sl * a + dz);
  const bot = [pt(-L, -Wd, 0), pt(L, -Wd, 0), pt(L, Wd, 0), pt(-L, Wd, 0)], top = [pt(-L, -Wd, H), pt(L * (k === 0 ? 0.6 : 1), -Wd, H), pt(L * (k === 0 ? 0.6 : 1), Wd, H), pt(-L, Wd, H)];
  apSolid(c, bot, top, col, shadeC(col, -0.35), shadeC(col, 0.15));
  if (run) for (const w of [-0.035, 0.035]) { const p = pt(-L * 0.2, w, H - 0.6); apRider(c, p, 0.85, apShirt(k * 2 + (w > 0 ? 1 : 0)), apSkin(k + (w > 0 ? 2 : 0)), arms); }
}

// ---- montagne russe (6x4) ----
function apCoasterTrack() {
  return apTrackBuild('coaster', [1.3, 3.35], 0, [['S', 1.3], ['S', 2.1], ['T', -Math.PI / 2, 0.6], ['S', 1.5], ['T', -Math.PI / 2, 0.6], ['S', 3.4], ['T', -Math.PI / 2, 0.6], ['S', 1.5], ['T', -Math.PI / 2, 0.6]],
    [[0, 3], [1.3, 3], [3.4, 52], [4.34, 52], [4.6, 50], [5.84, 7], [6.78, 7], [8.4, 34], [10.18, 12], [11.12, 12], [11.8, 20], [12.62, 8], [13.57, 3]]);
}
const AP_RAIL = { w: 0.07, under: 2.5, over: 1.5, draw(seg) {
  const c = R_C, L = [], Rr = [], S = [];
  for (const p of seg) { const nu = -Math.sin(p.h), nv = Math.cos(p.h); L.push(agP(p.u + nu * 0.05, p.v + nv * 0.05, p.z)); Rr.push(agP(p.u - nu * 0.05, p.v - nv * 0.05, p.z)); S.push(agP(p.u, p.v, p.z - 2)); }
  apPoly(c, S, '#8a9098', 1.6);
  if (DETAIL) { const ties = []; for (let i = 0; i < L.length; i += 2) ties.push([L[i], Rr[i]]); apLines(c, ties, '#3a3f47', 0.6); }
  for (const R of [L, Rr]) { apPoly(c, R, '#c0302a', 1.1); if (DETAIL) apPoly(c, R.map(q => [q[0], q[1] - 0.35]), 'rgba(255,170,160,0.7)', 0.35); }
}, post: { min: 6, every: 2, part(p) {
  const tall = p.z > 22, nu = -Math.sin(p.h), nv = Math.cos(p.h), w = tall ? 0.12 : 0.02;
  return { box: [p.u - Math.abs(nu) * w - 0.03, p.v - Math.abs(nv) * w - 0.03, p.u + Math.abs(nu) * w + 0.03, p.v + Math.abs(nv) * w + 0.03], h: p.z - 2, post: true, draw() {
    const top = agP(p.u, p.v, p.z - 2);
    if (!tall) { const g = agP(p.u, p.v, 0); apLines(R_C, [[g, top]], '#c9ced4', 1.4); apLines(R_C, [[g, top]], '#eef0f2', 0.6); return; }
    const a = agP(p.u + nu * w, p.v + nv * w, 0), b = agP(p.u - nu * w, p.v - nv * w, 0);
    apLines(R_C, [[a, top], [b, top]], '#c9ced4', 1.3); apLines(R_C, [[a, top], [b, top]], '#eef0f2', 0.5);
    if (DETAIL) { const cr = []; for (let k = 1; k < 4; k++) { const f = k / 4; cr.push([[a[0] + (top[0] - a[0]) * f, a[1] + (top[1] - a[1]) * f], [b[0] + (top[0] - b[0]) * f, b[1] + (top[1] - b[1]) * f]]); } apLines(R_C, cr, 'rgba(200,205,210,0.8)', 0.4); }
  } };
} } };
function drawApCoaster(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 6, 4);
  // dentro l'anello: laghetto con le rocce e i cespugli
  groundPoly(c, ax, ay, base, r, ellipsePts(3.0, 2.0, 1.1, 0.5, 24, 0.06), '#4aa0d0');
  groundPoly(c, ax, ay, base, r, ellipsePts(3.0, 2.0, 0.9, 0.36, 24, 0.06), '#5ab4e0');
  groundRect(c, ax, ay, base, [1.25, 3.5, 2.7, 3.92], r, '#e8dcc6');   // marciapiede della stazione
  const T = apCoasterTrack(), tm = apTimetable('coaster', T, s => {
    const z = T.zAt(s);
    if (s < 1.3) return 0.5; if (s < 3.4) return 0.45;
    if (s > 12.62) return Math.min(1.1, Math.sqrt(0.13 + 0.224 * Math.max(0, 52 - z)));
    return Math.sqrt(0.13 + 0.224 * Math.max(0, 52 - z));
  }, 6, 1.2);
  const parts = apTrackParts(T, AP_RAIL, 7);
  const head = run ? tm.at(animT) : 1.2;
  if (run) animSeen = true;
  const cols = [AP_COL.yellow, AP_COL.blue, AP_COL.blue, AP_COL.blue];
  const cars = apCarParts(T, parts, [head], 0.25, 4, (o, k) => apCoasterCar(o, k, cols[k], run, o.slope < -10), 0.14);
  drawParts2(c, ax, ay, base, r, [...parts, ...cars,
    // stazione: tettoia sul marciapiede (davanti), cancelletti, insegna
    { group: [
      ...[1.3, 2.0, 2.65].map(u => ({ box: [u - 0.025, 3.82, u + 0.025, 3.87], h: 13, col: hflat('#c9ced4', '#9aa1a9', '#e8ecef') })),
      { box: [1.22, 3.45, 2.74, 3.92], z: 13, h: 1.6, col: hflat(AP_COL.red, shadeC(AP_COL.red, -0.25), '#ff7a6a'), after(bx, top) {
        if (!DETAIL) return; for (const f of ['+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, [1.22, 3.45, 2.74, 3.92]); const pts = []; for (let t = a + 0.05; t < b; t += 0.1) pts.push(agFacePt(f, [1.22, 3.45, 2.74, 3.92], t, 13.8)); apBulbs(R_C, pts, 0.45, ['#fff3b0', '#ffd24a']); }
      } },
    ] },
    { box: [1.3, 3.5, 2.7, 3.56], h: 3.4, col: hflat('#e8ecef', '#c3c9cf', '#ffffff') },   // cancelletti d'imbarco
    { box: [0.3, 3.5, 0.95, 3.95], h: 10, col: hflat(AP_COL.purple, shadeC(AP_COL.purple, -0.25), '#a98ae0'), doors: [
      { face: '+v', a: 0.4, b: 0.85, z0: 3.5, z1: 8, color: '#3a3f4a' }, ...['-v', '+u', '-u'].map(f => ({ face: f, a: (f[1] === 'v' ? 0.3 : 3.5) + 0.08, b: (f[1] === 'v' ? 0.95 : 3.95) - 0.08, z0: 4, z1: 8, color: '#8fc8ea' }))],
      after(bx, top) { agFlatRoof([0.3, 3.5, 0.95, 3.95], top, AP_COL.yellow, '#ffffff'); } },
    apRail(2.9, 3.62, 3.9, 3.62), apRail(2.9, 3.86, 3.9, 3.86),
    ...[[2.2, 2.2], [3.9, 1.8], [4.2, 2.35]].map(([u, v], i) => ({ box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 4, draw() { const p = agP(u, v, 0); R_C.fillStyle = i & 1 ? '#3f8f3a' : '#4f9f40'; R_C.beginPath(); R_C.arc(p[0], p[1] - 2, 2.6, 0, Math.PI * 2); R_C.fill(); R_C.fillStyle = '#9aa0a8'; R_C.beginPath(); R_C.ellipse(p[0] + 2.4, p[1] - 0.8, 1.6, 1.1, 0, 0, Math.PI * 2); R_C.fill(); } })),
  ]);
}

// ---- montagne russe per bambini: il bruco intorno alla mela (3x3) ----
function apKiddieTrack() {
  return apTrackBuild('kiddie', [0.9, 2.45], 0, [['S', 1.2], ['T', -Math.PI, 0.75], ['S', 1.2], ['T', -Math.PI, 0.75]],
    [[0, 3], [1.0, 3], [2.4, 11], [3.4, 5], [4.6, 12], [6.2, 5], [7.11, 3]]);
}
const AP_KRAIL = { w: 0.06, under: 1.5, over: 1.5, draw(seg) {
  const c = R_C, L = [], Rr = [];
  for (const p of seg) { const nu = -Math.sin(p.h), nv = Math.cos(p.h); L.push(agP(p.u + nu * 0.045, p.v + nv * 0.045, p.z)); Rr.push(agP(p.u - nu * 0.045, p.v - nv * 0.045, p.z)); }
  if (DETAIL) { const ties = []; for (let i = 0; i < L.length; i += 2) ties.push([L[i], Rr[i]]); apLines(c, ties, '#6a4a2a', 0.7); }
  for (const R of [L, Rr]) apPoly(c, R, '#2f8f4a', 1);
}, post: { min: 4, every: 1, part(p) { return { box: [p.u - 0.03, p.v - 0.03, p.u + 0.03, p.v + 0.03], h: p.z - 1, post: true, draw() { enLn(agP(p.u, p.v, 0), agP(p.u, p.v, p.z - 1), '#e8d6a8', 1.2); } }; } } };
function drawApKiddie(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 3, 3);
  groundPoly(c, ax, ay, base, r, ellipsePts(1.5, 1.7, 0.55, 0.45, 20), '#5ead49');
  groundRect(c, ax, ay, base, [0.75, 2.62, 2.25, 2.95], r, '#e8dcc6');
  const T = apKiddieTrack(), tm = apTimetable('kiddie', T, s => s < 1.0 || s > 6.5 ? 0.45 : 0.75 + 0.06 * Math.max(0, 12 - T.zAt(s)), 5, 0.95);
  const parts = apTrackParts(T, AP_KRAIL, 6), head = run ? tm.at(animT) : 0.95;
  if (run) animSeen = true;
  const cars = apCarParts(T, parts, [head], 0.16, 5, (o, k) => {
    const cc = R_C, p = agP(o.u, o.v, o.z + 1.5);
    cc.fillStyle = k === 0 ? '#5fc24a' : k & 1 ? '#7ad25a' : '#5fc24a'; cc.beginPath(); cc.ellipse(p[0], p[1] - 1.4, 2.6, 2.2, 0, 0, Math.PI * 2); cc.fill();
    cc.fillStyle = 'rgba(0,0,0,0.15)'; cc.beginPath(); cc.ellipse(p[0] + 0.9, p[1] - 1, 1.6, 1.8, 0, 0, Math.PI * 2); cc.fill();
    if (k === 0) {   // la testa con la faccia e le antenne
      const [sx, sy] = apScreenDir(o.hu, o.hv), hd = [p[0] + sx * 1.6, p[1] - 3.6];
      cc.fillStyle = '#8ae06a'; cc.beginPath(); cc.arc(hd[0], hd[1], 2.2, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = '#ffffff'; cc.beginPath(); cc.arc(hd[0] + sx * 0.8 - 0.6, hd[1] - 0.4, 0.6, 0, Math.PI * 2); cc.arc(hd[0] + sx * 0.8 + 0.6, hd[1] - 0.4, 0.6, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = '#2b2b30'; cc.beginPath(); cc.arc(hd[0] + sx * 0.9 - 0.6, hd[1] - 0.4, 0.3, 0, Math.PI * 2); cc.arc(hd[0] + sx * 0.9 + 0.6, hd[1] - 0.4, 0.3, 0, Math.PI * 2); cc.fill();
      enLn([hd[0] - 0.8, hd[1] - 1.8], [hd[0] - 1.6, hd[1] - 3.6], '#2b2b30', 0.4); enLn([hd[0] + 0.8, hd[1] - 1.8], [hd[0] + 1.6, hd[1] - 3.6], '#2b2b30', 0.4);
      cc.fillStyle = AP_COL.red; cc.beginPath(); cc.arc(hd[0] - 1.6, hd[1] - 3.8, 0.5, 0, Math.PI * 2); cc.arc(hd[0] + 1.6, hd[1] - 3.8, 0.5, 0, Math.PI * 2); cc.fill();
    } else if (run) apRider(cc, [p[0], p[1] - 2.2], 0.8, apShirt(k + 7), apSkin(k), o.slope < -4);
  }, 0.1);
  drawParts2(c, ax, ay, base, r, [...parts, ...cars,
    { box: [1.2, 1.4, 1.8, 2.0], h: 22, draw() {   // la mela gigante con la foglia (e una finestrella)
      const cc = R_C, p = agP(1.5, 1.7, 0);
      cc.fillStyle = '#d8302a'; cc.beginPath(); cc.ellipse(p[0] - 3, p[1] - 9, 6, 8.5, 0, 0, Math.PI * 2); cc.ellipse(p[0] + 3, p[1] - 9, 6, 8.5, 0, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = 'rgba(0,0,0,0.18)'; cc.beginPath(); cc.ellipse(p[0] + 4, p[1] - 8.5, 4.2, 7.5, 0, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = 'rgba(255,255,255,0.45)'; cc.beginPath(); cc.ellipse(p[0] - 4.5, p[1] - 12, 1.4, 3, -0.3, 0, Math.PI * 2); cc.fill();
      enLn([p[0], p[1] - 17], [p[0] + 0.6, p[1] - 20], '#5a3a20', 0.9);
      cc.fillStyle = '#4f9f40'; cc.beginPath(); cc.ellipse(p[0] + 2.6, p[1] - 19.5, 2.4, 1.1, -0.4, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = '#3a2a22'; cc.beginPath(); cc.arc(p[0] - 1, p[1] - 3, 2.2, Math.PI, 0); cc.fillRect(p[0] - 3.2, p[1] - 3, 4.4, 3); cc.fill();
      cc.fillStyle = '#ffe27a'; cc.beginPath(); cc.arc(p[0] + 2.5, p[1] - 10, 1.1, 0, Math.PI * 2); cc.fill();
    } },
    { group: [
      ...[0.85, 1.5, 2.15].map(u => ({ box: [u - 0.025, 2.86, u + 0.025, 2.91], h: 10, col: hflat('#c9ced4', '#9aa1a9', '#e8ecef') })),
      { box: [0.78, 2.6, 2.22, 2.94], z: 10, h: 1.4, col: hflat('#5fc24a', '#4a9a3a', '#7ad25a') },
    ] },
    apRail(0.3, 2.95, 0.7, 2.95), apRail(2.3, 2.95, 2.7, 2.95),
  ]);
}

// ---- rapide con i tronchi (5x3) ----
function apFlumeTrack() {
  return apTrackBuild('flume', [1.1, 0.5], 0, [['S', 2.7], ['T', Math.PI / 2, 0.55], ['S', 1.2], ['T', Math.PI / 2, 0.55], ['S', 2.7], ['T', Math.PI / 2, 0.55], ['S', 1.2], ['T', Math.PI / 2, 0.55]],
    [[0, 3], [2.7, 28], [3.56, 28], [3.75, 27], [4.76, 3], [11.26, 3]]);
}
const AP_TROUGH = { w: 0.14, under: 2, over: 3, draw(seg) {
  const c = R_C, L = [], Rr = [], Lt = [], Rt = [], W = [];
  for (const p of seg) { const nu = -Math.sin(p.h), nv = Math.cos(p.h); L.push(agP(p.u + nu * 0.13, p.v + nv * 0.13, p.z)); Rr.push(agP(p.u - nu * 0.13, p.v - nv * 0.13, p.z)); Lt.push(agP(p.u + nu * 0.13, p.v + nv * 0.13, p.z + 2.6)); Rt.push(agP(p.u - nu * 0.13, p.v - nv * 0.13, p.z + 2.6)); W.push(agP(p.u, p.v, p.z + 1.4)); }
  const n = seg.length;
  // fondo e acqua
  sbFill(c, [...L, ...Rr.slice().reverse()], '#6a5a42');
  const Lw = seg.map(p => { const nu = -Math.sin(p.h), nv = Math.cos(p.h); return agP(p.u + nu * 0.1, p.v + nv * 0.1, p.z + 1.4); }), Rw = seg.map(p => { const nu = -Math.sin(p.h), nv = Math.cos(p.h); return agP(p.u - nu * 0.1, p.v - nv * 0.1, p.z + 1.4); });
  sbFill(c, [...Lw, ...Rw.slice().reverse()], '#4a9ad0');
  if (DETAIL) { const sp = []; for (let i = 0; i < n - 1; i += 2) sp.push([W[i], W[i + 1]]); apLines(c, sp, 'rgba(255,255,255,0.45)', 0.4); }
  // sponde di legno: una striscia per lato (dal bordo in basso a quello in alto)
  for (const [B, Tt] of [[L, Lt], [Rr, Rt]]) { sbFill(c, [...B, ...Tt.slice().reverse()], '#b8864a'); apPoly(c, Tt, '#d8a868', 0.6); }
}, post: { min: 5, every: 2, part(p) { return { box: [p.u - 0.05, p.v - 0.05, p.u + 0.05, p.v + 0.05], h: p.z - 1, post: true, draw() { const a = agP(p.u, p.v, 0), t = agP(p.u, p.v, p.z - 1); enLn(a, t, '#6a4a2a', 1.8); enLn(a, t, '#8a6238', 0.8); } }; } } };
function drawApFlume(c, ax, ay, base, r, run) {
  apPad(c, ax, ay, base, r, 5, 3);
  groundPoly(c, ax, ay, base, r, ellipsePts(2.4, 1.6, 1.1, 0.42, 22, 0.08), '#5ead49');
  groundPoly(c, ax, ay, base, r, ellipsePts(4.15, 2.55, 0.62, 0.36, 20), '#4a9ad0');   // vasca dello spruzzo
  const T = apFlumeTrack(), tm = apTimetable('flume', T, s => s < 2.7 ? 0.35 : s < 3.75 ? 0.5 : s < 4.8 ? Math.sqrt(0.25 + 0.25 * Math.max(0, 28 - T.zAt(s))) : 0.6, 4, 9.0);
  const parts = apTrackParts(T, AP_TROUGH, 6);
  const t0 = run ? animT : 0, heads = [0, 1, 2].map(i => run ? tm.at(t0 + i * tm.cycle / 3) : 9.0 - i * 0.4);
  if (run) animSeen = true;
  const logs = apCarParts(T, parts, heads, 0.2, 1, (o) => {
    const cc = R_C, nu = -o.hv, nv = o.hu, pt = (a, w, dz) => agP(o.u + o.hu * a + nu * w, o.v + o.hv * a + nv * w, o.z + 1.4 + o.slope * a + dz);
    apSolid(cc, [pt(-0.16, -0.07, 0), pt(0.16, -0.07, 0), pt(0.16, 0.07, 0), pt(-0.16, 0.07, 0)], [pt(-0.16, -0.07, 2.6), pt(0.16, -0.07, 2.6), pt(0.16, 0.07, 2.6), pt(-0.16, 0.07, 2.6)], '#8a5a30', '#5a3a1e', '#a8743e');
    if (DETAIL) for (const a of [-0.17, 0.17]) { const p = pt(a, 0, 1.3); cc.fillStyle = '#d8a868'; cc.beginPath(); cc.arc(p[0], p[1], 1.2, 0, Math.PI * 2); cc.fill(); cc.strokeStyle = '#8a5a30'; cc.lineWidth = 0.3; cc.beginPath(); cc.arc(p[0], p[1], 0.6, 0, Math.PI * 2); cc.stroke(); }
    if (run) for (const a of [-0.07, 0.06]) apRider(cc, pt(a, 0, 2), 0.85, apShirt(Math.round(o.u * 7 + a * 10)), apSkin(Math.round(o.v * 5)), o.slope < -10);
  }, 0.18);
  // spruzzo quando un tronco arriva in fondo alla discesa
  const splash = { box: [3.6, 2.2, 4.7, 2.9], z: 2, h: 16, draw() {
    if (!run) return; animSeen = true;
    const cc = R_C;
    for (const s of heads) {
      const d = ((s - 4.76) % T.len + T.len) % T.len;
      if (d > 0.9) continue;
      const k = 1 - d / 0.9, p = agP(4.1, 2.5, 2);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, rr = (1 - k) * 8 + 2, h = Math.sin((1 - k) * Math.PI) * (6 + (i % 3) * 3); cc.fillStyle = 'rgba(230,245,255,' + (0.8 * k).toFixed(2) + ')'; cc.beginPath(); cc.arc(p[0] + Math.cos(a) * rr, p[1] - h + Math.sin(a) * rr * 0.4, 1 + k, 0, Math.PI * 2); cc.fill(); }
    }
  } };
  drawParts2(c, ax, ay, base, r, [...parts, ...logs, splash,
    // stazione sul lato (u = 0): tettoia di legno e marciapiede
    { group: [
      ...[1.2, 1.65, 2.1].map(v => ({ box: [0.12, v - 0.025, 0.17, v + 0.025], h: 12, col: hflat('#8a6238', '#6a4a2a', '#a8743e') })),
      { box: [0.06, 1.12, 0.38, 2.18], z: 12, h: 1.6, col: hflat('#2f8f4a', '#226c38', '#43a85a'), roof: { rh: 3, back: '#1d5a2e', roof: '#2f8f4a' } },
    ] },
    { box: [0.85, 1.25, 1.55, 1.75], h: 3, draw() {   // rocce e cespugli in mezzo
      const cc = R_C; for (const [u, v, rr, col] of [[1.0, 1.4, 3.2, '#9aa0a8'], [1.3, 1.6, 4, '#8a9098'], [1.45, 1.35, 2.4, '#3f8f3a']]) { const p = agP(u, v, 0); cc.fillStyle = col; cc.beginPath(); cc.ellipse(p[0], p[1] - rr * 0.5, rr, rr * 0.7, 0, 0, Math.PI * 2); cc.fill(); }
    } },
    apRail(3.4, 2.95, 4.9, 2.95), apRail(4.95, 2.0, 4.95, 2.95),
  ]);
}
