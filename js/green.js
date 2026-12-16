// Verde e sport più curati (richiesta dell'utente del 08/12, "ora fai verde e sport"): prende il posto dei pezzi dei
// parchi di city.js (si carica dopo pitch.js): panchine di legno con i fianchi di ghisa, siepi con le foglie e i
// fiori, aiuole con il bordo di pietra, vialetti di ghiaia col bordo, stagni con i sassi, le canne e i cerchi
// nell'acqua, fontane con il bordo e l'acqua che ricade, sabbiere di legno con secchiello e castello, altalene ad A
// che dondolano, scivoli con la scaletta, statue vere, gazebo con la balaustra, barchette coi remi, anatre,
// lampioni e cestini; prato rasato a strisce. Tutti i disegni a mano usano agP: chi li usa chiama prima agSet.

// prato rasato a strisce chiare e scure
function parkLawn(c, ax, ay, base, r, W, H, m = 0.04) {
  if (!DETAIL) return;
  const n = Math.max(2, Math.round((W - 2 * m) / 0.25));
  for (let k = 0; k < n; k += 2) { const u0 = m + k * (W - 2 * m) / n, u1 = m + (k + 1) * (W - 2 * m) / n; groundPoly(c, ax, ay, base, r, [[u0, m], [u1, m], [u1, H - m], [u0, H - m]], '#65b451'); }   // (groundPoly cambia il verde con la stagione)
}
// vialetto di ghiaia con il bordo e i sassolini
function groundPath(c, ax, ay, base, r, pts, w, color) {
  const strip = (ww, col) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L * ww / 2, ny = dx / L * ww / 2;
      groundPoly(c, ax, ay, base, r, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], col);
      groundPoly(c, ax, ay, base, r, ellipsePts(b[0], b[1], ww / 2, ww / 2, 10), col);
      if (i === 0) groundPoly(c, ax, ay, base, r, ellipsePts(a[0], a[1], ww / 2, ww / 2, 10), col);
    }
  };
  if (DETAIL) strip(w + 0.035, shadeC(color, -0.12));
  strip(w, color);
  if (!DETAIL) return;
  for (let i = 0; i + 1 < pts.length; i++) {   // sassolini
    const [a, b] = [pts[i], pts[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, n = Math.round(L * 26);
    for (let k = 0; k < n; k++) {
      const f = hash(i, k, 91), o = (hash(k, i, 93) - 0.5) * w * 0.85;
      const p = rotUV(a[0] + dx * f - dy / L * o, a[1] + dy * f + dx / L * o, r), q = iso(ax, ay, p[0], p[1], base);
      c.fillStyle = k % 3 ? shadeC(color, -0.18) : shadeC(color, 0.1); c.fillRect(q[0] - 0.4, q[1] - 0.3, 0.8, 0.6);
    }
  }
}
// fiore (testa tonda col centro) con le foglie
function gnFlower(c, q, col, k) {
  c.fillStyle = k % 2 ? '#3f8a3a' : '#4f9a3e'; c.beginPath(); c.ellipse(q[0], q[1] - 0.2, 1.1, 0.6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = col; c.beginPath(); c.arc(q[0], q[1] - 1.1, 0.75, 0, Math.PI * 2); c.fill();
  c.fillStyle = col === '#ffd84a' ? '#e07a1a' : '#ffe27a'; c.fillRect(q[0] - 0.25, q[1] - 1.35, 0.5, 0.5);
}
const GN_FLOWERS = ['#ff5a5a', '#ffd84a', '#ff8fd0', '#ffffff', '#b07aff', '#ff9a3a'];
// aiuola rotonda: bordo di pietra, terra, cespuglietti e fiori
function flowerBed(c, ax, ay, base, r, cu, cv, rad, seed) {
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, rad + 0.025, rad + 0.025, 18), '#cfc8b6', '#a89f8a');
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, rad, rad, 16), '#6e5034');
  if (!DETAIL) return;
  const n = Math.max(8, Math.round(rad * 120)), pts = [];
  for (let k = 0; k < n; k++) {
    const a = hash(seed, k, 31) * Math.PI * 2, d = Math.sqrt(hash(seed, k, 37)) * rad * 0.82;
    const p = rotUV(cu + Math.cos(a) * d, cv + Math.sin(a) * d, r); pts.push([iso(ax, ay, p[0], p[1], base), k]);
  }
  pts.sort((a, b) => a[0][1] - b[0][1]);
  for (const [q, k] of pts) gnFlower(c, q, GN_FLOWERS[(seed + k) % GN_FLOWERS.length], k);
}
// aiuola rettangolare con il bordo di legno e i fiori a file
function flowerStrip(c, ax, ay, base, r, u0, v0, u1, v1, seed) {
  groundPoly(c, ax, ay, base, r, [[u0 - 0.02, v0 - 0.02], [u1 + 0.02, v0 - 0.02], [u1 + 0.02, v1 + 0.02], [u0 - 0.02, v1 + 0.02]], '#9a6e3c', '#7d5530');
  groundPoly(c, ax, ay, base, r, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], '#6e5034');
  if (!DETAIL) return;
  const along = (u1 - u0) >= (v1 - v0), n = Math.max(3, Math.round(((along ? u1 - u0 : v1 - v0)) / 0.06)), rows = Math.max(1, Math.round((along ? v1 - v0 : u1 - u0) / 0.06)), pts = [];
  for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n, g = (j + 0.5) / rows;
    const p = rotUV(along ? u0 + (u1 - u0) * f : u0 + (u1 - u0) * g, along ? v0 + (v1 - v0) * g : v0 + (v1 - v0) * f, r);
    pts.push([iso(ax, ay, p[0], p[1], base), j * 7 + k]);
  }
  pts.sort((a, b) => a[0][1] - b[0][1]);
  for (const [q, k] of pts) gnFlower(c, q, GN_FLOWERS[(seed + Math.floor(k / 7)) % GN_FLOWERS.length], k);
}
// specchio d'acqua: riva, acqua più scura in mezzo, sassi, canne, ninfee e cerchi
// (a strati, layers.js: un segmento a parte, così il resto del prato intorno non si ridisegna a ogni fotogramma)
function pond(c, ax, ay, base, r, cu, cv, ru, rv, seed) { layerCut(c); pond0(c, ax, ay, base, r, cu, cv, ru, rv, seed); layerCut(c); }
function pond0(c, ax, ay, base, r, cu, cv, ru, rv, seed) {
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, ru + 0.07, rv + 0.07, 28, 0.06), '#c9b98e');
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, ru, rv, 28, 0.06), PARK_WATER, '#2f7fb0');
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, ru * 0.62, rv * 0.62, 24, 0.08), '#3f96cc');
  if (!DETAIL) return;
  const P = (u, v) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base); };
  const sh = (animT * 0.3) % 1;   // luccichio che scorre
  for (let k = 0; k < 3; k++) { const q = P(cu - ru * 0.5 + ru * ((sh + k / 3) % 1), cv - rv * 0.3 + k * rv * 0.25); aline(c, [q[0] - 2, q[1]], [q[0] + 2, q[1]], '#dff2ff', 0.6); }
  for (let k = 0; k < 2; k++) {   // cerchi che si allargano
    const t = (animT * 0.35 + k * 0.5) % 1, q = P(cu + (hash(seed, k, 7) - 0.5) * ru, cv + (hash(seed, k, 9) - 0.5) * rv);
    c.strokeStyle = 'rgba(230,245,255,' + (0.7 * (1 - t)).toFixed(2) + ')'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(q[0], q[1], 0.6 + t * 3.4, (0.6 + t * 3.4) * 0.5, 0, 0, Math.PI * 2); c.stroke();
  }
  animSeen = true;
  for (let k = 0; k < 5; k++) {   // ninfee col taglio e il fiore
    const q = P(cu + (hash(seed, k, 3) - 0.5) * ru * 1.25, cv + (hash(seed, k, 5) - 0.5) * rv * 1.25);
    c.fillStyle = '#3f9a4a'; c.beginPath(); c.ellipse(q[0], q[1], 1.7, 0.85, 0, 0.5, Math.PI * 2); c.lineTo(q[0], q[1]); c.fill();
    if (k % 2 === 0) { c.fillStyle = '#ffd0e6'; c.beginPath(); c.arc(q[0] + 0.3, q[1] - 0.5, 0.65, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffd84a'; c.fillRect(q[0] + 0.1, q[1] - 0.7, 0.4, 0.4); }
  }
  // sassi sulla riva e canne in due punti (prima quelli dietro, così quelli davanti li coprono)
  const items = [];
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + hash(seed, k, 11) * 0.4; items.push(['s', cu + Math.cos(a) * (ru + 0.04), cv + Math.sin(a) * (rv + 0.04), k]); }
  for (let j = 0; j < 2; j++) { const a = hash(seed, j, 13) * Math.PI * 2; for (let k = 0; k < 5; k++) items.push(['c', cu + Math.cos(a + k * 0.07) * (ru - 0.03), cv + Math.sin(a + k * 0.07) * (rv - 0.03), k]); }
  items.map(it => [it, P(it[1], it[2])]).sort((a, b) => a[1][1] - b[1][1]).forEach(([it, q]) => {
    if (it[0] === 's') { const s = 0.9 + hash(seed, it[3], 17) * 0.8; c.fillStyle = '#8f8a80'; c.beginPath(); c.ellipse(q[0], q[1], s * 1.2, s * 0.75, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#b9b4a8'; c.beginPath(); c.ellipse(q[0] - 0.3, q[1] - 0.3, s * 0.7, s * 0.4, 0, 0, Math.PI * 2); c.fill(); return; }
    const h = 4 + (it[3] % 3) * 1.2, sway = Math.sin(animT * 1.5 + it[3]) * 0.4;
    aline(c, q, [q[0] + sway, q[1] - h], '#4f8a3a', 1, 0.5);
    if (it[3] % 2 === 0) { c.fillStyle = '#7a4f2a'; c.fillRect(q[0] + sway - 0.4, q[1] - h - 0.4, 0.8, 1.6); }
  });
}
// anatre: corpo, coda, testa col becco (le marroni col collo verde)
// (a strati, layers.js: un segmento a parte, così il resto del prato intorno non si ridisegna a ogni fotogramma)
function ducks(c, ax, ay, base, r, cu, cv, ru, rv, n) { layerCut(c); ducks0(c, ax, ay, base, r, cu, cv, ru, rv, n); layerCut(c); }
function ducks0(c, ax, ay, base, r, cu, cv, ru, rv, n) {
  if (!DETAIL) return;
  animSeen = true;
  for (let k = 0; k < n; k++) {
    const t = animT * 0.12 + k * 2.1, p = rotUV(cu + Math.cos(t) * ru * (0.4 + 0.25 * k), cv + Math.sin(t) * rv * (0.4 + 0.25 * k), r);
    const p2 = rotUV(cu + Math.cos(t + 0.1) * ru * (0.4 + 0.25 * k), cv + Math.sin(t + 0.1) * rv * (0.4 + 0.25 * k), r);
    const [x, y] = iso(ax, ay, p[0], p[1], base), q2 = iso(ax, ay, p2[0], p2[1], base), dx = Math.sign(q2[0] - x) || 1;
    c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x - dx * 1.5, y + 0.3); c.lineTo(x - dx * 4, y - 0.4); c.moveTo(x - dx * 1.5, y + 0.6); c.lineTo(x - dx * 4, y + 1.2); c.stroke();
    const body = k % 2 ? '#8a6a4a' : '#f6f6f2', head = k % 2 ? '#2f6b3a' : '#f6f6f2';
    c.fillStyle = 'rgba(0,0,0,0.15)'; c.beginPath(); c.ellipse(x, y + 0.4, 1.9, 0.6, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = body; c.beginPath(); c.ellipse(x, y - 0.5, 1.7, 0.9, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(x - dx * 1.4, y - 0.7); c.lineTo(x - dx * 2.3, y - 1.4); c.lineTo(x - dx * 1.2, y - 0.2); c.fill();   // coda
    c.fillStyle = shadeC(body, -0.15); c.beginPath(); c.ellipse(x - dx * 0.2, y - 0.6, 1, 0.45, 0, 0, Math.PI * 2); c.fill();   // ala
    c.fillStyle = head; c.beginPath(); c.arc(x + dx * 1.2, y - 1.6, 0.7, 0, Math.PI * 2); c.fill();
    if (k % 2) { c.fillStyle = '#ffffff'; c.fillRect(x + dx * 0.9 - 0.4, y - 1.05, 0.8, 0.3); }
    c.fillStyle = '#f2a03a'; c.fillRect(x + dx * 1.7 - (dx < 0 ? 0.9 : 0), y - 1.7, 0.9, 0.4);
    c.fillStyle = '#1a1a1a'; c.fillRect(x + dx * 1.35 - 0.15, y - 1.9, 0.3, 0.3);
  }
}
// panchina di legno: fianchi di ghisa coi braccioli, tre doghe della seduta e due dello schienale (sul lato -v o -u)
function bench(u, v, alongU, z0 = 0) {   // z0 = quota del piano su cui sta (marciapiede rialzato della stazione)
  const L = 0.12, W = 0.04;
  return { box: alongU ? [u - L, v - W, u + L, v + W] : [u - W, v - L, u + W, v + L], h: 3.8, z: z0, draw() {
    const c = R_C, P = (a, b, z) => alongU ? agP(u + a, v + b, z + z0) : agP(u + b, v + a, z + z0);
    const iron = '#2f3338', front = sbSeen(alongU ? '+v' : '+u');
    sbFill(c, [P(-L, -W, 0), P(L, -W, 0), P(L, W + 0.02, 0), P(-L, W + 0.02, 0)], 'rgba(0,0,0,0.16)');
    const ends = () => { for (const a of [-L + 0.012, L - 0.012]) {
      enLn(P(a, W * 0.8, 0), P(a, W * 0.5, 1.6), iron, 0.65); enLn(P(a, -W * 0.8, 0), P(a, -W * 0.6, 1.6), iron, 0.65);
      enLn(P(a, -W * 0.6, 1.6), P(a, -W * 1.05, 4), iron, 0.6); enLn(P(a, W * 0.75, 1.6), P(a, W * 0.75, 2.6), iron, 0.55);
      enLn(P(a, W * 0.75, 2.6), P(a, -W * 0.8, 2.9), iron, 0.55);
    } };
    const seat = () => { for (let k = 0; k < 3; k++) { const b0 = -W * 0.7 + k * W * 0.5, b1 = b0 + W * 0.4;
      sbFill(c, [P(-L, b1, 1.6), P(L, b1, 1.6), P(L, b1, 1.1), P(-L, b1, 1.1)], '#7d5030');
      sbFill(c, [P(-L, b0, 1.6), P(L, b0, 1.6), P(L, b1, 1.6), P(-L, b1, 1.6)], k % 2 ? '#b97d4a' : '#c98d58'); } };
    const back = () => { for (const z of [2.3, 3.3]) { const b = -W * 0.8 - (z - 1.6) * W * 0.12; sbFill(c, [P(-L, b, z), P(L, b, z), P(L, b, z + 0.65), P(-L, b, z + 0.65)], z > 3 ? '#c98d58' : '#b97d4a'); } };
    ends(); if (front) { back(); seat(); } else { seat(); back(); }
  } };
}
// siepe potata con le foglie, il bordo chiaro e qualche fiore
function hedge(u0, v0, u1, v1, h = 3) {
  return { box: [u0, v0, u1, v1], h, col: HEDGE, after() {
    if (!DETAIL) return;
    const c = R_C, A = (u1 - u0) * (v1 - v0), n = Math.round(A * 900) + 6;
    for (let k = 0; k < n; k++) {
      const q = agP(u0 + (u1 - u0) * hash(k, Math.round(u0 * 100), 21), v0 + (v1 - v0) * hash(Math.round(v0 * 100), k, 23), h);
      c.fillStyle = k % 3 === 0 ? '#2f6f2c' : '#74c062'; c.fillRect(q[0] - 0.4, q[1] - 0.3, 0.8, 0.6);
      if (k % 9 === 4) { c.fillStyle = k % 2 ? '#ffffff' : '#ff8fd0'; c.fillRect(q[0] - 0.3, q[1] - 0.6, 0.6, 0.6); }
    }
    for (const f of ['+u', '-u', '+v', '-v']) {
      if (!sbSeen(f)) continue;
      const B = [u0, v0, u1, v1], [a, b] = agFaceSpan(f, B);
      for (let k = 0; k < Math.round((b - a) * 40); k++) { const q = agFacePt(f, B, a + (b - a) * hash(k, 3, 27), h * hash(k, 5, 29)); c.fillStyle = k % 2 ? '#2f6f2c' : '#5aa84c'; c.fillRect(q[0] - 0.4, q[1] - 0.4, 0.8, 0.8); }
    }
  } };
}
// fontana: vasca col bordo di pietra, acqua con i cerchi, colonnina con la seconda vasca e l'acqua che ricade
function fountainPart(c, ax, ay, base, u, v, rad, tiers) {
  const ring = (cu, cv, rr, z, col, w = 0.6) => { const q = []; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; q.push(agP(cu + Math.cos(a) * rr, cv + Math.sin(a) * rr, z)); }
    R_C.strokeStyle = col; R_C.lineWidth = w; R_C.beginPath(); q.forEach((p, i) => i ? R_C.lineTo(p[0], p[1]) : R_C.moveTo(p[0], p[1])); R_C.closePath(); R_C.stroke(); };
  const water = (rr, z) => () => {
    if (!DETAIL) return;
    animSeen = true;
    ring(u, v, rr * 0.92, z, '#f3eee2', 0.9);   // bordo
    for (let k = 0; k < 2; k++) { const t = (animT * 0.5 + k * 0.5) % 1; ring(u, v, rr * (0.2 + 0.6 * t), z - 0.6, 'rgba(235,248,255,' + (0.8 * (1 - t)).toFixed(2) + ')', 0.45); }
  };
  const spray = (rr, z, H) => {
    if (!DETAIL) return;
    const [x, y] = agP(u, v, z);
    for (let k = 0; k < 10; k++) {
      const t = (animT * 0.9 + k / 10) % 1, a = k / 10 * Math.PI * 2;
      const px = x + Math.cos(a) * rr * 14 * t, py = y - H * t + (H + 1) * t * t + Math.sin(a) * rr * 5 * t;
      R_C.fillStyle = 'rgba(220,240,255,' + (0.95 - 0.5 * t).toFixed(2) + ')'; R_C.fillRect(px - 0.5, py - 0.5, 1, 1);
    }
  };
  const basin = { l: '#e6dfcc', r: '#c9c0aa', t: '#d8cfb8', hollow: '#5fb3e0' };
  if (tiers < 2) return { group: [
    { box: [u - rad, v - rad, u + rad, v + rad], h: 2.5, cyl: true, col: basin, after: water(rad, 2.5) },
    { box: [u - rad * 0.12, v - rad * 0.12, u + rad * 0.12, v + rad * 0.12], h: 3.5, z: 2.5, cyl: true, col: STONE_P, after() { spray(rad * 0.7, 6, 4 + rad * 10); } },
  ] };
  const r2 = rad * 0.45;
  return { group: [
    { box: [u - rad, v - rad, u + rad, v + rad], h: 2.5, cyl: true, col: basin, after: water(rad, 2.5) },
    { box: [u - rad * 0.12, v - rad * 0.12, u + rad * 0.12, v + rad * 0.12], h: 4, z: 2.5, cyl: true, col: STONE_P },
    { box: [u - r2, v - r2, u + r2, v + r2], h: 1.5, z: 6.5, cyl: true, col: basin, after() {
      water(r2, 8)();
      if (!DETAIL) return;
      for (let k = 0; k < 14; k++) {   // velo d'acqua che ricade dal bordo della vasca di sopra
        const a = k / 14 * Math.PI * 2, t = (animT * 1.2 + k * 0.37) % 1, uu = u + Math.cos(a) * (r2 + 0.01), vv = v + Math.sin(a) * (r2 + 0.01);
        if (!sbSeen(Math.sin(a) > 0 ? '+v' : '-v') && !sbSeen(Math.cos(a) > 0 ? '+u' : '-u')) continue;
        const p = agP(uu, vv, 7.5 - t * 4.5); R_C.fillStyle = 'rgba(225,244,255,0.8)'; R_C.fillRect(p[0] - 0.3, p[1] - 0.8, 0.6, 1.4);
      }
      R_C.fillStyle = '#e6dfcc'; const tp = agP(u, v, 8); R_C.fillRect(tp[0] - 0.7, tp[1] - 2.5, 1.4, 2.5);
      spray(r2 * 0.9, 10.5, 4 + rad * 8);
    } },
  ] };
}
// tavolo da picnic: due panche, tavolo con la tovaglia a quadretti e il cestino
function picnic(u, v) {
  const W = { l: '#b07a48', r: '#8a5a32', t: '#c99a62', plain: true };
  return { group: [
    { box: [u - 0.13, v - 0.15, u + 0.13, v - 0.09], h: 1.4, col: W },
    { box: [u - 0.13, v + 0.09, u + 0.13, v + 0.15], h: 1.4, col: W },
    { box: [u - 0.02, v - 0.03, u + 0.02, v + 0.03], h: 2.4, col: W },
    { box: [u - 0.15, v - 0.07, u + 0.15, v + 0.07], h: 0.6, z: 2.4, col: W, after() {
      if (!DETAIL) return;
      const c = R_C;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) {
        const u0 = u - 0.1 + i * 0.05, v0 = v - 0.05 + j * 0.05;
        sbFill(c, [agP(u0, v0, 3), agP(u0 + 0.05, v0, 3), agP(u0 + 0.05, v0 + 0.05, 3), agP(u0, v0 + 0.05, 3)], '#e0453a');
      }
      const b = agP(u + 0.08, v, 3); c.fillStyle = '#a07040'; c.fillRect(b[0] - 1.1, b[1] - 1.4, 2.2, 1.4); c.strokeStyle = '#6a4a2a'; c.lineWidth = 0.4; c.beginPath(); c.arc(b[0], b[1] - 1.4, 0.9, Math.PI, 0); c.stroke();
      const g = agP(u - 0.07, v + 0.02, 3); c.fillStyle = '#e8463c'; c.beginPath(); c.arc(g[0], g[1] - 0.5, 0.5, 0, Math.PI * 2); c.fill();
    } },
  ] };
}
// sabbiera: cornice di assi, sabbia, secchiello, paletta e castello
function sandbox(u0, v0, u1, v1) {
  const wood = { l: '#b07a48', r: '#8a5a32', t: '#c99a62', plain: true };
  return { box: [u0, v0, u1, v1], h: 1.4, col: wood, after() {
    const c = R_C, d = 0.025;
    sbFill(c, [agP(u0 + d, v0 + d, 1.4), agP(u1 - d, v0 + d, 1.4), agP(u1 - d, v1 - d, 1.4), agP(u0 + d, v1 - d, 1.4)], '#ecd89a');
    if (!DETAIL) return;
    for (let k = 0; k < 14; k++) { const q = agP(u0 + d + (u1 - u0 - 2 * d) * hash(k, 1, 51), v0 + d + (v1 - v0 - 2 * d) * hash(k, 2, 53), 1.4); c.fillStyle = k % 2 ? '#d9c07a' : '#f6e6b0'; c.fillRect(q[0] - 0.4, q[1] - 0.2, 0.8, 0.5); }
    const cu = u0 + (u1 - u0) * 0.35, cv = v0 + (v1 - v0) * 0.45, q = agP(cu, cv, 1.4);   // castello
    c.fillStyle = '#d9c07a'; c.fillRect(q[0] - 1.5, q[1] - 2.4, 3, 2.4); c.fillStyle = '#c9ad66'; c.fillRect(q[0], q[1] - 2.4, 1.5, 2.4);
    c.fillStyle = '#e6cf8a'; for (const dx of [-1.5, -0.4, 0.7]) c.fillRect(q[0] + dx, q[1] - 3.1, 0.8, 0.7);
    const b = agP(u0 + (u1 - u0) * 0.72, v0 + (v1 - v0) * 0.6, 1.4);   // secchiello
    c.fillStyle = '#3f6fd9'; c.beginPath(); c.moveTo(b[0] - 1, b[1] - 2); c.lineTo(b[0] + 1, b[1] - 2); c.lineTo(b[0] + 0.7, b[1]); c.lineTo(b[0] - 0.7, b[1]); c.closePath(); c.fill();
    c.fillStyle = '#5a86e8'; c.beginPath(); c.ellipse(b[0], b[1] - 2, 1, 0.4, 0, 0, Math.PI * 2); c.fill();
    const s = agP(u0 + (u1 - u0) * 0.75, v0 + (v1 - v0) * 0.25, 1.4); enLn(s, [s[0] + 2, s[1] - 1.5], '#f2c230', 0.5); c.fillStyle = '#f2c230'; c.fillRect(s[0] - 0.6, s[1] - 0.4, 1.2, 0.8);
  } };
}
// altalena: due cavalletti ad A, trave, catene e seggiolini che dondolano piano
function swingSet(c, ax, ay, base, u0, u1, v) {
  const H = 8, vm = v + 0.0125;
  return { box: [u0 - 0.02, v - 0.08, u1 + 0.02, v + 0.1], h: H + 1, draw() {
    const c = R_C, red = '#d8443a', dk = '#a3352d';
    animSeen = true;
    const legs = (u) => { enLn(agP(u, v - 0.08, 0), agP(u, vm, H), dk, 0.9); enLn(agP(u, v + 0.1, 0), agP(u, vm, H), red, 0.9); };
    const front = sbSeen('+v');
    const seats = () => { for (const [f, ph] of [[0.33, 0], [0.67, 1.7]]) {
      const pu = u0 + (u1 - u0) * f, sw = Math.sin(animT * 1.6 + ph) * 0.06;
      const top = agP(pu, vm, H), seat = agP(pu, vm + sw, 2.6 - Math.abs(sw) * 4);
      for (const du of [-0.025, 0.025]) enLn(agP(pu + du, vm, H), [seat[0] + (agP(pu + du, vm, 0)[0] - agP(pu, vm, 0)[0]), seat[1] + (agP(pu + du, vm, 0)[1] - agP(pu, vm, 0)[1])], '#8a9098', 0.35);
      void top;
      const a = agP(pu - 0.035, vm + sw, 2.6), b = agP(pu + 0.035, vm + sw, 2.6);
      c.fillStyle = '#2a2a30'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(b[0], b[1] + 0.8); c.lineTo(a[0], a[1] + 0.8); c.closePath(); c.fill();
    } };
    if (!front) seats();
    legs(u0); legs(u1);
    enLn(agP(u0, vm, H), agP(u1, vm, H), red, 1.3); enLn(agP(u0, vm, H + 0.5), agP(u1, vm, H + 0.5), '#f06a5e', 0.5);
    if (front) seats();
  } };
}
// scivolo: torretta con la scaletta, la ringhiera, il tetto a punta e lo scivolo giallo verso +v
function slide(c, ax, ay, base, r, u, v) {
  return { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 7, col: PLAY_BLUE, after(bx, top) {
    const c = R_C, z = 7, P = (uu, vv, h) => agP(uu, vv, h);
    // scaletta sul retro (-v)
    if (sbSeen('-v')) { enLn(P(u - 0.035, v - 0.07, 7), P(u - 0.035, v - 0.2, 0), '#c9cdd1', 0.6); enLn(P(u + 0.035, v - 0.07, 7), P(u + 0.035, v - 0.2, 0), '#c9cdd1', 0.6);
      for (let k = 1; k < 6; k++) { const f = k / 6; enLn(P(u - 0.035, v - 0.07 - 0.13 * f, 7 - 7 * f), P(u + 0.035, v - 0.07 - 0.13 * f, 7 - 7 * f), '#e8ecef', 0.45); } }
    const s0 = [P(u - 0.045, v + 0.07, z), P(u + 0.045, v + 0.07, z), P(u + 0.045, v + 0.38, 0.3), P(u - 0.045, v + 0.38, 0.3)];
    sbFill(c, s0, '#f2c230');
    if (DETAIL) { enLn(s0[0], s0[3], '#cfa21e', 0.7); enLn(s0[1], s0[2], '#cfa21e', 0.7); enLn(P(u, v + 0.07, z), P(u, v + 0.38, 0.3), '#ffe27a', 0.4); }
    if (!sbSeen('-v')) { enLn(P(u - 0.035, v - 0.07, 7), P(u - 0.035, v - 0.2, 0), '#c9cdd1', 0.6); enLn(P(u + 0.035, v - 0.07, 7), P(u + 0.035, v - 0.2, 0), '#c9cdd1', 0.6); }
    for (const [a, b] of [[[u - 0.07, v - 0.07], [u - 0.07, v + 0.07]], [[u + 0.07, v - 0.07], [u + 0.07, v + 0.07]]]) enLn(P(a[0], a[1], 9.5), P(b[0], b[1], 9.5), '#f2c230', 0.5);   // ringhiera
    for (const [cu, cv] of [[u - 0.07, v - 0.07], [u + 0.07, v - 0.07], [u - 0.07, v + 0.07], [u + 0.07, v + 0.07]]) enLn(P(cu, cv, 7), P(cu, cv, 11), '#2f55b0', 0.5);
    const A = P(u, v, 14), k = [P(u - 0.08, v - 0.08, 11), P(u + 0.08, v - 0.08, 11), P(u + 0.08, v + 0.08, 11), P(u - 0.08, v + 0.08, 11)];
    sbFill(c, [k[0], k[1], A], '#b8362d'); sbFill(c, [k[3], k[0], A], '#b8362d'); sbFill(c, [k[1], k[2], A], '#d8443a'); sbFill(c, [k[2], k[3], A], '#f06a5e');
  } };
}
// statua: zoccolo a gradino, piedistallo con la targa, figura di bronzo col libro alzato
function statue(c, ax, ay, u, v) {
  const bronze = '#7f6a3c', pat = '#5f8a72';
  return { group: [
    { box: [u - 0.1, v - 0.1, u + 0.1, v + 0.1], h: 1.2, col: STONE_P },
    { box: [u - 0.065, v - 0.065, u + 0.065, v + 0.065], h: 5, z: 1.2, col: STONE_P, doors: [...['+v', '-v'].map(f => ({ face: f, a: u - 0.035, b: u + 0.035, z0: 1.5, z1: 3.2, color: '#c9a44a' })), ...['+u', '-u'].map(f => ({ face: f, a: v - 0.035, b: v + 0.035, z0: 1.5, z1: 3.2, color: '#c9a44a' }))] },
    { box: [u - 0.075, v - 0.075, u + 0.075, v + 0.075], h: 0.8, z: 6.2, col: STONE_P, after() {
      const c = R_C, p = agP(u, v, 7);
      c.fillStyle = shadeC(pat, -0.15); c.fillRect(p[0] - 1.1, p[1] - 4, 0.9, 4); c.fillRect(p[0] + 0.2, p[1] - 4, 0.9, 4);   // gambe
      c.fillStyle = bronze; c.beginPath(); c.moveTo(p[0] - 1.6, p[1] - 3); c.lineTo(p[0] + 1.6, p[1] - 3); c.lineTo(p[0] + 1.2, p[1] - 7.5); c.lineTo(p[0] - 1.2, p[1] - 7.5); c.closePath(); c.fill();   // mantello
      c.fillStyle = pat; c.fillRect(p[0], p[1] - 7.5, 1.2, 4.5);
      enLn([p[0] - 1, p[1] - 7], [p[0] - 2.4, p[1] - 9.6], bronze, 0.8);   // braccio alzato col libro
      c.fillStyle = shadeC(bronze, -0.12); c.fillRect(p[0] - 3.2, p[1] - 10.6, 1.6, 1.2);
      c.fillStyle = bronze; c.beginPath(); c.arc(p[0], p[1] - 8.5, 1, 0, Math.PI * 2); c.fill();
      c.fillStyle = pat; c.beginPath(); c.arc(p[0] + 0.3, p[1] - 8.4, 0.6, -1, 1.4); c.fill();
    } },
  ] };
}
// gazebo: pedana coi gradini, colonnine con la balaustra (aperta davanti), soletta con la frangia e tetto a piramide
function gazebo(c, ax, ay, u0, v0, s) {
  const white = { l: '#f8f6f0', r: '#dcd8cc', t: '#ffffff', plain: true };
  const a = u0 + 0.04, b = u0 + s - 0.1, cc = v0 + 0.04, d = v0 + s - 0.1;
  const pyramid = (bx, top) => {
    const c = R_C, z = (top - SB_B) * STEP, cu = u0 + s / 2, cv = v0 + s / 2, A = agP(cu, cv, z + 7);
    const k = [agP(u0, v0, z), agP(u0 + s, v0, z), agP(u0 + s, v0 + s, z), agP(u0, v0 + s, z)];
    const faces = [[0, 1, '-v', '#2f6b4a'], [1, 2, '+u', '#3a7f57'], [2, 3, '+v', '#4f9a6a'], [3, 0, '-u', '#2f6b4a']];
    for (const [i, j, f, col] of faces) if (!sbSeen(f)) sbFill(c, [k[i], k[j], A], col);
    for (const [i, j, f, col] of faces) if (sbSeen(f)) { sbFill(c, [k[i], k[j], A], col); if (DETAIL) for (let t = 1; t < 5; t++) enLn([k[i][0] + (A[0] - k[i][0]) * t / 5, k[i][1] + (A[1] - k[i][1]) * t / 5], [k[j][0] + (A[0] - k[j][0]) * t / 5, k[j][1] + (A[1] - k[j][1]) * t / 5], 'rgba(0,0,0,0.25)', 0.35); }
    if (DETAIL) for (const [i, j, f] of faces) if (sbSeen(f)) for (let t = 0; t < 6; t++) {   // frangia
      const m = [k[i][0] + (k[j][0] - k[i][0]) * (t + 0.5) / 6, k[i][1] + (k[j][1] - k[i][1]) * (t + 0.5) / 6];
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(m[0], m[1] + 0.6, 0.9, 0, Math.PI); c.fill();
    }
    c.fillStyle = '#ffd966'; c.fillRect(A[0] - 0.5, A[1] - 2.5, 1, 2.5); c.beginPath(); c.arc(A[0], A[1] - 2.8, 0.7, 0, Math.PI * 2); c.fill();
  };
  const rail = { box: [u0 + 0.06, v0 + 0.06, u0 + s - 0.06, v0 + s - 0.06], h: 4, z: 1.5, draw() {
    const z = 1.5, sides = [[[a + 0.03, cc + 0.03], [b + 0.03, cc + 0.03]], [[b + 0.03, cc + 0.03], [b + 0.03, d + 0.03]], [[a + 0.03, cc + 0.03], [a + 0.03, d + 0.03]],
      [[a + 0.03, d + 0.03], [a + (b - a) * 0.3 + 0.03, d + 0.03]], [[a + (b - a) * 0.7 + 0.03, d + 0.03], [b + 0.03, d + 0.03]]];
    for (const [p, q] of sides) {
      enLn(agP(p[0], p[1], z + 3), agP(q[0], q[1], z + 3), '#ffffff', 0.7);
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / 0.04);
      for (let k = 1; k < n; k++) { const f = k / n; enLn(agP(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, z), agP(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, z + 3), '#e8e4da', 0.4); }
    }
  } };
  return { group: [
    { box: [u0 + 0.02, v0 + 0.02, u0 + s - 0.02, v0 + s - 0.02], h: 1, col: STONE_P },
    { box: [u0 + 0.04, v0 + 0.04, u0 + s - 0.04, v0 + s - 0.04], h: 0.5, z: 1, col: hflat('#c9a06a', '#a8834f', '#d8b07a') },
    rail,
    ...[[a, cc], [b, cc], [a, d], [b, d]].map(([u, v]) => ({ box: [u, v, u + 0.06, v + 0.06], h: 8, z: 1.5, col: white })),
    { box: [u0, v0, u0 + s, v0 + s], h: 1.2, z: 9.5, col: white, after: pyramid },
  ] };
}
// barchetta coi remi e chi rema
// (a strati, layers.js: un segmento a parte, così il resto del prato intorno non si ridisegna a ogni fotogramma)
function rowboat(c, ax, ay, base, r, cu, cv, ru, rv) { layerCut(c); rowboat0(c, ax, ay, base, r, cu, cv, ru, rv); layerCut(c); }
function rowboat0(c, ax, ay, base, r, cu, cv, ru, rv) {
  if (!DETAIL) return;
  animSeen = true;
  const t = animT * 0.05, p = rotUV(cu + Math.cos(t) * ru, cv + Math.sin(t) * rv, r), [x, y] = iso(ax, ay, p[0], p[1], base);
  const row = Math.sin(animT * 2.4);
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(x - 2, y + 0.6, 3, 1, 0.4, 0, Math.PI); c.stroke();
  c.fillStyle = '#6a4425'; c.beginPath(); c.ellipse(x, y - 0.4, 3.6, 1.5, 0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#e8e4da'; c.beginPath(); c.ellipse(x, y - 0.8, 3.4, 1.3, 0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#c99a62'; c.beginPath(); c.ellipse(x, y - 0.9, 2.7, 0.9, 0.4, 0, Math.PI * 2); c.fill();
  for (const s of [-1, 1]) enLn([x + s * 0.4, y - 1.4], [x + s * 4 + row, y - 0.2 + s * 1.2], '#8a5a32', 0.5);
  c.fillStyle = '#3f6fd9'; c.fillRect(x - 0.7, y - 3, 1.4, 1.8);
  c.fillStyle = '#f1c7a3'; c.beginPath(); c.arc(x, y - 3.6, 0.65, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f2c230'; c.beginPath(); c.arc(x, y - 3.9, 0.7, Math.PI, 0); c.fill();
}
// lampione da parco: base, palo nero, lanterna col vetro acceso e il cappello
function parkLamp(u, v) {
  return { box: [u - 0.025, v - 0.025, u + 0.025, v + 0.025], h: 13, draw() {
    const c = R_C, a = agP(u, v, 0), b = agP(u, v, 10);
    c.fillStyle = '#26292e'; c.fillRect(a[0] - 1, a[1] - 1.5, 2, 1.5);
    enLn([a[0], a[1] - 1.5], b, '#26292e', 0.8);
    c.fillStyle = '#fff1b0'; c.fillRect(b[0] - 1, b[1] - 2.6, 2, 2.4); c.fillStyle = '#26292e';
    c.fillRect(b[0] - 1.2, b[1] - 0.3, 2.4, 0.6); c.fillRect(b[0] - 0.2, b[1] - 2.6, 0.4, 2.4);
    c.beginPath(); c.moveTo(b[0] - 1.5, b[1] - 2.6); c.lineTo(b[0] + 1.5, b[1] - 2.6); c.lineTo(b[0], b[1] - 3.8); c.closePath(); c.fill();
  } };
}
// cestino verde col coperchio
function parkBin(u, v, z0 = 0) {
  return { box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 3, z: z0, cyl: true, col: { l: '#3f7a4a', r: '#2f5f3a', t: '#26292e' } };
}
