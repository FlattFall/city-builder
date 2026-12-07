// Settore del legno disegnato con molti più dettagli (richiesta dell'utente del 07/12, dopo l'agroalimentare):
// azienda forestale, segheria, fabbrica di mobili, mercato dell'arredamento. Fatti seguendo
// docs/come-disegnare-edifici.md e con gli aiuti ag* di agri.js.

const WOOD_C = {
  bark: '#7a4e2a', barkD: '#5a3820', cut: '#e6c890', ring: '#b88a52',
  plank: hflat('#e3c48a', '#c4a46c', '#f0d9a8'), plankD: '#a8844f',
  logWall: { l: '#b07a45', r: '#8a5c32', t: '#b07a45' },
};

// catasta di tronchi sdraiati (lungo u o lungo v), a piramide: file dal basso, disegnati a mano
// (riga spessa = corteccia, tondo chiaro con gli anelli sulla testa che si vede)
function woodLogPile(u0, v0, u1, v1, layers, alongU, rr = 1.6, z0 = 0) {
  return { box: [u0, v0, u1, v1], h: layers * rr * 2, z: z0, draw() {
    const c = R_C, logs = [];
    const across = alongU ? v1 - v0 : u1 - u0, gap = (rr * 2.1) / (TW * 0.7071);   // distanza tra due tronchi in tile
    for (let k = 0; k < layers; k++) {
      const n = Math.max(1, Math.floor(across / gap + 1e-6)) - k; if (n < 1) break;
      const start = (alongU ? v0 : u0) + (across - (n - 1) * gap) / 2;
      for (let i = 0; i < n; i++) logs.push({ w: start + i * gap, z: z0 + rr + k * rr * 1.75 });
    }
    const dirEnd = rotVec(alongU ? 1 : 0, alongU ? 0 : 1, SB_R), endHi = dirEnd[0] + dirEnd[1] > 0;   // quale testa guarda lo schermo
    const side = rotVec(alongU ? 0 : 1, alongU ? 1 : 0, SB_R), sideS = side[0] + side[1];
    logs.sort((a, b) => a.z - b.z || (a.w - b.w) * sideS);
    for (const L of logs) {
      const A = alongU ? agP(u0, L.w, L.z) : agP(L.w, v0, L.z), B = alongU ? agP(u1, L.w, L.z) : agP(L.w, v1, L.z);
      c.lineCap = 'butt'; c.strokeStyle = WOOD_C.barkD; c.lineWidth = rr * 2; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke();
      if (DETAIL) { c.strokeStyle = WOOD_C.bark; c.lineWidth = rr * 1.1; c.beginPath(); c.moveTo(A[0], A[1] - rr * 0.3); c.lineTo(B[0], B[1] - rr * 0.3); c.stroke(); }
      const E = endHi ? B : A;
      c.fillStyle = WOOD_C.cut; c.beginPath(); c.ellipse(E[0], E[1], rr * 0.85, rr, 0, 0, Math.PI * 2); c.fill();
      if (DETAIL) { c.strokeStyle = WOOD_C.ring; c.lineWidth = 0.3; c.beginPath(); c.ellipse(E[0], E[1], rr * 0.45, rr * 0.55, 0, 0, Math.PI * 2); c.stroke(); c.strokeStyle = WOOD_C.barkD; c.lineWidth = 0.4; c.beginPath(); c.ellipse(E[0], E[1], rr * 0.85, rr, 0, 0, Math.PI * 2); c.stroke(); }
    }
  } };
}
// pila di legna da ardere: blocco con le testine dei ciocchi sulle facce che si vedono
function woodFirewood(u0, v0, u1, v1, h) {
  const B = [u0, v0, u1, v1];
  return { box: B, h, col: hflat('#9a6a3c', '#7a5230', '#8a5e34'), after(bx, top) {
    if (!DETAIL) return;
    for (const f of ['+u', '-u', '+v', '-v']) {
      if (!sbSeen(f)) continue;
      const [a, b] = agFaceSpan(f, B), n = Math.max(2, Math.round((b - a) / 0.045)), rows = Math.max(2, Math.round(h / 1.6));
      for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
        const t = a + (i + 0.5 + (j % 2) * 0.3) * (b - a) / n; if (t > b - 0.01) continue;
        const p = agFacePt(f, B, t, (j + 0.5) * h / rows);
        R_C.fillStyle = (i + j) % 3 ? '#d8b47a' : '#c9a066'; R_C.beginPath(); R_C.arc(p[0], p[1], 0.65, 0, Math.PI * 2); R_C.fill();
      }
    }
  } };
}
// pila di assi con i listelli in mezzo (righe scure orizzontali)
function woodPlanks(u0, v0, u1, v1, h, col = '#e3c48a') {
  const B = [u0, v0, u1, v1];
  return { box: B, h, col: hflat(col, shadeC(col, -0.15), shadeC(col, 0.1)), after(bx, top) {
    if (!DETAIL) return;
    for (const f of ['+u', '-u', '+v', '-v']) {
      if (!sbSeen(f)) continue;
      const [a, b] = agFaceSpan(f, B);
      for (let z = 1.4; z < h; z += 1.4) aline(R_C, agFacePt(f, B, a, z), agFacePt(f, B, b, z), '#8a6a3c', 0.7);
      for (const t of [a + (b - a) * 0.15, (a + b) / 2, b - (b - a) * 0.15]) aline(R_C, agFacePt(f, B, t, 0), agFacePt(f, B, t, h), '#7a5a30', 0.25);
    }
  } };
}
// pareti di tronchi: righe orizzontali e le teste dei tronchi agli angoli
function woodLogWalls(B, z0, z1) {
  if (!DETAIL) return;
  for (const f of ['+u', '-u', '+v', '-v']) {
    if (!sbSeen(f)) continue;
    const [a, b] = agFaceSpan(f, B);
    for (let z = z0 + 1.3; z < z1; z += 1.3) aline(R_C, agFacePt(f, B, a, z), agFacePt(f, B, b, z), '#6b4424', 0.6);
    for (let z = z0 + 0.65; z < z1; z += 1.3) for (const t of [a, b]) { const p = agFacePt(f, B, t, z); R_C.fillStyle = WOOD_C.cut; R_C.beginPath(); R_C.arc(p[0], p[1], 0.6, 0, Math.PI * 2); R_C.fill(); }
  }
}
// tetto a denti di sega su un corpo piatto (vetrate verso -v)
function woodSawtooth(B, top, n, glass = '#7fb0c8', roof = '#7d8590', side = '#8a4a30') {
  const c = R_C, T = top, RH = 4 / STEP, u0 = B[0] + 0.03, u1 = B[2] - 0.03, dv = (B[3] - B[1] - 0.06) / n;
  const list = []; for (let i = 0; i < n; i++) { const v0 = B[1] + 0.03 + i * dv; list.push({ v0, v1: v0 + dv, d: rotUV((u0 + u1) / 2, v0 + dv / 2, SB_R) }); }
  list.sort((a, b) => a.d[0] + a.d[1] - b.d[0] - b.d[1]);
  for (const { v0, v1 } of list) {
    const gl = [sbP(u0, v0, T), sbP(u1, v0, T), sbP(u1, v0, T + RH), sbP(u0, v0, T + RH)];
    const rf = [sbP(u0, v0, T + RH), sbP(u1, v0, T + RH), sbP(u1, v1, T), sbP(u0, v1, T)];
    sbFill(c, [sbP(u0, v0, T), sbP(u0, v0, T + RH), sbP(u0, v1, T)], side); sbFill(c, [sbP(u1, v0, T), sbP(u1, v0, T + RH), sbP(u1, v1, T)], side);
    sbFill(c, gl, glass); sbFill(c, rf, roof);
    if (DETAIL) { aline(c, rf[0], rf[1], '#aab3bc', 0.8); for (let k = 1; k < 8; k++) { const u = u0 + (u1 - u0) * k / 8; aline(c, sbP(u, v0, T), sbP(u, v0, T + RH), '#e8f4fa', 0.5); } }
  }
}
// camion del legname, disegnato a mano (prima era fatto di box: i montanti sembravano scatole con il bordo e i
// tronchi non si vedevano): lungo u con il muso verso +u. Pianale scuro, cabina verde con il parabrezza, ruote a
// disco, tre coppie di montanti d'acciaio sottili con la traversa, due file di tronchi tra i montanti.
// Ordine: ruote e montanti del fianco lontano, cassone, tronchi, montanti del fianco vicino, cabina (se sta
// davanti) e ruote del fianco vicino.
function woodLogTruck(u0, v, len = 0.62) {
  const W = 0.075, u1 = u0 + len, cab = 0.15;
  return { box: [u0, v - W - 0.01, u1, v + W + 0.01], h: 9, draw() {
    const c = R_C, Q = (a, w, z) => agP(a, v + w, z);       // a = u lungo il camion, w = di lato
    const vis = (nu, nv) => { const n = rotVec(nu, nv, SB_R); return (n[0] === 1 && n[1] === 0) || (n[0] === 0 && n[1] === 1); };
    const nearW = vis(0, 1) ? 1 : -1, cabFront = vis(1, 0);
    // prisma: facce visibili (fianco vicino, testata che si vede, sopra)
    const prism = (a0, a1, w0, w1, z0, z1, col, front) => {
      const wn = nearW > 0 ? w1 : w0, an = cabFront ? a1 : a0;
      sbFill(c, [Q(a0, wn, z0), Q(a1, wn, z0), Q(a1, wn, z1), Q(a0, wn, z1)], col.r);
      const fc = [Q(an, w0, z0), Q(an, w1, z0), Q(an, w1, z1), Q(an, w0, z1)]; sbFill(c, fc, col.l);
      sbFill(c, [Q(a0, w0, z1), Q(a1, w0, z1), Q(a1, w1, z1), Q(a0, w1, z1)], col.t);
      if (front) front(an, wn);
    };
    const wheel = (a, w) => { const p = Q(a, w, 1.1); c.fillStyle = '#1b1b20'; c.beginPath(); c.ellipse(p[0], p[1], 1.25, 1.15, 0, 0, Math.PI * 2); c.fill();
      if (w * nearW > 0) { c.fillStyle = '#9aa1a9'; c.beginPath(); c.arc(p[0], p[1], 0.5, 0, Math.PI * 2); c.fill(); } };
    const axles = [u0 + 0.07, u0 + 0.2, u1 - 0.08];
    const stakesAt = [u0 + 0.025, (u0 + u1 - cab) / 2, u1 - cab - 0.02];
    const stake = (a, w) => { const p0 = Q(a, w, 2.4), p1 = Q(a, w, 6.6); c.strokeStyle = '#c8cdd2'; c.lineWidth = 0.55; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
      c.strokeStyle = '#6f767e'; c.lineWidth = 0.25; c.beginPath(); c.moveTo(p0[0] + 0.3, p0[1]); c.lineTo(p1[0] + 0.3, p1[1]); c.stroke(); };
    // ombra
    sbFill(c, [Q(u0 - 0.02, -W - 0.03, 0), Q(u1 + 0.02, -W - 0.03, 0), Q(u1 + 0.02, W + 0.03, 0), Q(u0 - 0.02, W + 0.03, 0)], 'rgba(0,0,0,0.2)');
    for (const a of axles) wheel(a, -nearW * W);
    for (const a of stakesAt) stake(a, -nearW * (W - 0.01));
    if (!cabFront) prism(u1 - cab, u1, -W, W, 1.2, 6.2, { l: '#3f7a35', r: '#2f5a2a', t: '#4f8a42' });
    prism(u0, u1 - cab, -W + 0.005, W - 0.005, 1.6, 2.4, { l: '#4a4f57', r: '#3a3f47', t: '#5a5f67' });   // pianale
    // tronchi: 3 sotto e 2 sopra, lungo il pianale, con la testa che si vede ad anelli
    const rr = 1.05, gap = 2 * rr * 1.02 / (TW * 0.7071), endA = vis(1, 0) ? u1 - cab - 0.03 : u0 + 0.01, startA = vis(1, 0) ? u0 + 0.01 : u1 - cab - 0.03;
    const logs = [[-gap, 2.4 + rr], [0, 2.4 + rr], [gap, 2.4 + rr], [-gap / 2, 2.4 + rr * 2.7], [gap / 2, 2.4 + rr * 2.7]];
    logs.sort((p, q) => p[1] - q[1] || (p[0] - q[0]) * nearW);
    for (const [w, z] of logs) {
      const A = Q(startA, w, z), B = Q(endA, w, z);
      c.lineCap = 'butt'; c.strokeStyle = WOOD_C.barkD; c.lineWidth = rr * 2; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke();
      if (DETAIL) { c.strokeStyle = WOOD_C.bark; c.lineWidth = rr; c.beginPath(); c.moveTo(A[0], A[1] - rr * 0.35); c.lineTo(B[0], B[1] - rr * 0.35); c.stroke(); }
      c.fillStyle = WOOD_C.cut; c.beginPath(); c.ellipse(B[0], B[1], rr * 0.85, rr, 0, 0, Math.PI * 2); c.fill();
      if (DETAIL) { c.strokeStyle = WOOD_C.ring; c.lineWidth = 0.25; c.beginPath(); c.ellipse(B[0], B[1], rr * 0.42, rr * 0.5, 0, 0, Math.PI * 2); c.stroke(); }
    }
    for (const a of stakesAt) {   // montanti del fianco vicino e traversa in cima
      stake(a, nearW * (W - 0.01));
      const t0 = Q(a, -(W - 0.01), 6.6), t1 = Q(a, W - 0.01, 6.6); c.strokeStyle = '#9aa1a9'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(t0[0], t0[1]); c.lineTo(t1[0], t1[1]); c.stroke();
    }
    if (cabFront) prism(u1 - cab, u1, -W, W, 1.2, 6.2, { l: '#3f7a35', r: '#2f5a2a', t: '#4f8a42' }, (an, wn) => {
      sbFill(c, [Q(an, -W + 0.015, 3.6), Q(an, W - 0.015, 3.6), Q(an, W - 0.015, 5.6), Q(an, -W + 0.015, 5.6)], '#9fd3e8');              // parabrezza
      sbFill(c, [Q(u1 - cab + 0.02, wn, 3.6), Q(u1 - 0.03, wn, 3.6), Q(u1 - 0.03, wn, 5.6), Q(u1 - cab + 0.02, wn, 5.6)], '#9fd3e8');   // finestrino
      const f = Q(an, nearW * (W - 0.02), 2.2); c.fillStyle = '#fff3b0'; c.fillRect(f[0] - 0.5, f[1] - 0.4, 1, 0.8);                     // faro
    });
    else { const wn = nearW > 0 ? W : -W; sbFill(c, [Q(u1 - cab + 0.02, wn, 3.6), Q(u1 - 0.03, wn, 3.6), Q(u1 - 0.03, wn, 5.6), Q(u1 - cab + 0.02, wn, 5.6)], '#9fd3e8'); }
    for (const a of axles) wheel(a, nearW * W);
  } };
}

// ============ Azienda forestale 2x2 ============
// baita di tronchi con il portico, il tetto verde e il camino che fuma; cataste di tronchi, legna da ardere,
// vivaio di alberelli, ceppo con l'ascia, camion del legname, cartello con l'albero
function drawForestry(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const CB = [0.12, 0.12, 0.92, 0.7];
  groundRect(c, ax, ay, base, [0.04, 0.78, 1.96, 1.98], r, '#9a7a4a');                  // piazzale di terra
  groundRect(c, ax, ay, base, [0.04, 1.42, 0.66, 1.98], r, '#6b4a2e');                  // vivaio
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.24, 1.98], [0.24, 1.45]], '#7a5a32', 0.6);
    for (let i = 0; i < 18; i++) { const p = rotUV(0.3 + (i * 0.43) % 1.6, 0.85 + ((i * 0.29) % 1) * 0.5, r), q = iso(ax, ay, p[0], p[1], base); c.fillStyle = '#c9a466'; c.fillRect(q[0], q[1], 0.9, 0.5); }   // trucioli
  }
  const sapling = (u, v) => ({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 4, draw() {
    const p0 = agP(u, v, 0), p1 = agP(u, v, 1.6);
    c.strokeStyle = '#6b4426'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    c.fillStyle = '#3f8a3a'; c.beginPath(); c.moveTo(p1[0] - 1.6, p1[1] + 0.6); c.lineTo(p1[0], p1[1] - 3.2); c.lineTo(p1[0] + 1.6, p1[1] + 0.6); c.closePath(); c.fill();
    if (DETAIL) { c.fillStyle = '#5fae4c'; c.beginPath(); c.moveTo(p1[0] - 0.9, p1[1] - 0.6); c.lineTo(p1[0], p1[1] - 3.2); c.lineTo(p1[0] + 0.2, p1[1] - 0.4); c.closePath(); c.fill(); }
  } });
  const saplings = []; for (const u of [0.14, 0.3, 0.46]) for (const v of [1.52, 1.68, 1.84]) saplings.push(sapling(u + (v > 1.6 && v < 1.7 ? 0.06 : 0), v));
  drawParts2(c, ax, ay, base, r, [
    { box: CB, h: 11, col: WOOD_C.logWall, roof: { rh: 7, back: '#2f5a2a', roof: '#3f7a35', gable: '#8a5c32' },
      chimney: { box: [0.74, 0.22, 0.82, 0.3], over: 3, col: { l: '#9a9a96', r: '#7c7c78', t: '#4a4a4a' } }, doors: [
        { face: '+v', a: 0.42, b: 0.56, z1: 7.5, color: '#4a2f1a' }, ...agWins('+v', [0.2, 0.68], 3, 7, 0.12), ...agWins('+v', [0.17, 0.8], 3, 7, 0.03, '#2f5a2a'), ...agWins('+v', [0.32, 0.65], 3, 7, 0.03, '#2f5a2a'),
        ...agWins('-v', [0.25, 0.6], 3, 7, 0.12), ...agWins('+u', [0.22, 0.45], 3, 7, 0.12), ...agWins('-u', [0.22, 0.45], 3, 7, 0.12),
      ], after(bx, top) {
        woodLogWalls(CB, 0, 11);
        const p = agP(0.78, 0.26, 11 + 7 + 3); agSmoke(p[0], p[1], 0.3, true);
      } },
    { group: [   // portico con i pali e la tettoia
      { box: [0.14, 0.82, 0.17, 0.85], h: 7, col: hflat('#8a5c32', '#6b4424') }, { box: [0.87, 0.82, 0.9, 0.85], h: 7, col: hflat('#8a5c32', '#6b4424') },
      { box: [0.12, 0.7, 0.92, 0.86], h: 0.8, z: 7, col: hflat('#3f7a35', '#2f5a2a', '#5a9a48') },
      { box: [0.12, 0.7, 0.92, 0.86], h: 0.6, col: hflat('#a8784a', '#8a5c32', '#b8885a') },
    ] },
    { box: [0.94, 0.86, 1.1, 0.92], h: 7, col: hflat('#6b4424', '#5a3820'), after(bx, top) {   // cartello con l'albero
      if (!DETAIL) return; const p = agP(1.02, 0.92, 9.5); c.fillStyle = '#e6d2a8'; c.fillRect(p[0] - 3.4, p[1] - 2.6, 6.8, 4.2); c.strokeStyle = '#6b4424'; c.lineWidth = 0.5; c.strokeRect(p[0] - 3.4, p[1] - 2.6, 6.8, 4.2);
      c.fillStyle = '#3f8a3a'; c.beginPath(); c.moveTo(p[0] - 1.6, p[1] + 0.9); c.lineTo(p[0], p[1] - 2.2); c.lineTo(p[0] + 1.6, p[1] + 0.9); c.closePath(); c.fill(); c.fillStyle = '#6b4426'; c.fillRect(p[0] - 0.3, p[1] + 0.9, 0.6, 0.6);
    } },
    woodLogPile(1.05, 0.12, 1.92, 0.52, 3, true), woodLogPile(1.05, 0.6, 1.92, 0.9, 2, true),
    woodFirewood(0.72, 1.48, 0.96, 1.6, 4), woodFirewood(0.72, 1.66, 0.96, 1.78, 3),
    { group: [   // ceppo con l'ascia
      { box: [1.08, 1.2, 1.16, 1.28], h: 2, cyl: true, col: { l: '#8a5c32', r: '#6b4424', t: '#d8b47a' } },
      { box: [1.11, 1.23, 1.13, 1.25], h: 0.1, z: 2, col: AGC.dark, after(bx, top) { if (!DETAIL) return; const p = agP(1.12, 1.24, 2); c.strokeStyle = '#8a5c32'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] + 2.4, p[1] - 2.6); c.stroke(); c.fillStyle = '#9aa1a9'; c.beginPath(); c.moveTo(p[0] - 0.8, p[1] - 0.4); c.lineTo(p[0] + 0.8, p[1] + 0.4); c.lineTo(p[0] + 0.4, p[1] - 0.8); c.closePath(); c.fill(); } },
    ] },
    woodLogTruck(1.12, 1.62, 0.74),
    ...saplings,
  ]);
}

// ============ Segheria 2x2 ============
// capannone aperto (tetto su pali, parete di fondo) con la linea di taglio: carrello col tronco, grande sega
// circolare, nastro; ciclone dell'aspirazione, catasta di tronchi, pile di assi con i listelli, segatura, muletto
function drawSawmill(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const SB = [0.78, 0.14, 1.9, 1.18], H = 14;
  groundRect(c, ax, ay, base, [0.04, 1.2, 1.96, 1.98], r, '#9a8a62');
  groundRect(c, ax, ay, base, [SB[0], SB[1], SB[2], SB[3]], r, '#a59a80');              // pavimento del capannone
  if (DETAIL) groundLine(c, ax, ay, base, r, [[0.24, 1.98], [0.24, 1.3], [0.76, 1.3], [0.76, 1.98]], '#f2c230', 0.6);
  const post = (u, v) => ({ box: [u - 0.025, v - 0.025, u + 0.025, v + 0.025], h: H, col: hflat('#8a5c32', '#6b4424', '#8a5c32') });
  const steel = AGC.steel;
  drawParts2(c, ax, ay, base, r, [
    // parete di fondo (v piccolo) e laterale -u, tetto su pali
    { box: [SB[0], SB[1], SB[2], SB[1] + 0.05], h: H, col: hflat('#c9a46a', '#a8854f', '#c9a46a'), doors: [...agWins('-v', [0.95, 1.25, 1.55], 8, 12, 0.18)],
      after(bx, top) { agRibs([SB[0], SB[1], SB[2], SB[1] + 0.05], 0, H, 0.06, '#8a6a3c', 0.3); } },
    post(SB[0] + 0.03, SB[3] - 0.03), post(SB[2] - 0.03, SB[3] - 0.03), post((SB[0] + SB[2]) / 2, SB[3] - 0.03), post(SB[2] - 0.03, (SB[1] + SB[3]) / 2),
    { box: [SB[0] - 0.03, SB[1] - 0.03, SB[2] + 0.03, SB[3] + 0.03], h: 0.6, z: H, col: hflat('#8a96a2', '#6f7a86', '#8a96a2'),
      roof: { rh: 6, back: '#6f7a86', roof: '#8a96a2', gable: '#a8854f', cross: true }, after(bx, top) {
        if (!DETAIL) return;
        // insegna sul frontone che guarda davanti: sega e asse
        if (sbSeen('+v')) { const p = agP(1.34, SB[3] + 0.03, H + 2.5); c.fillStyle = '#e6d2a8'; c.fillRect(p[0] - 4, p[1] - 2, 8, 3.6); c.strokeStyle = '#6b4424'; c.lineWidth = 0.5; c.strokeRect(p[0] - 4, p[1] - 2, 8, 3.6);
          c.fillStyle = '#9aa1a9'; c.beginPath(); c.arc(p[0] - 1.6, p[1] - 0.2, 1.3, 0, Math.PI * 2); c.fill(); c.fillStyle = '#c4a46c'; c.fillRect(p[0] + 0.2, p[1] - 0.8, 3, 1.2); }
      } },
    // linea di taglio: binario del carrello, tronco sul carrello, sega circolare, banco e nastro delle assi
    { box: [0.9, 0.5, 1.8, 0.62], h: 1.2, col: AGC.dark },
    woodLogPile(0.98, 0.5, 1.3, 0.62, 1, true, 1.8, 1.2),
    { box: [1.38, 0.46, 1.5, 0.66], h: 6, col: hflat('#e8c23a', '#c9a42a', '#f2d870'), after(bx, top) {   // sega con la lama che gira
      if (!DETAIL) return; animSeen = true;
      const p = agP(1.44, 0.56, 7.5); c.fillStyle = '#d8dde2'; c.beginPath(); c.arc(p[0], p[1], 3.2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#8f959d'; c.lineWidth = 0.4; c.beginPath(); for (let k = 0; k < 8; k++) { const t = animT * 10 + k * Math.PI / 4; c.moveTo(p[0] + Math.cos(t) * 1, p[1] + Math.sin(t) * 1); c.lineTo(p[0] + Math.cos(t) * 3.2, p[1] + Math.sin(t) * 3.2); } c.stroke();
      c.fillStyle = '#5b6068'; c.beginPath(); c.arc(p[0], p[1], 0.8, 0, Math.PI * 2); c.fill();
    } },
    { box: [1.52, 0.5, 1.84, 0.62], h: 3, col: steel, after(bx, top) { if (DETAIL) for (let k = 0; k < 6; k++) aline(c, agP(1.54 + k * 0.05, 0.5, 3), agP(1.54 + k * 0.05, 0.62, 3), '#5b6068', 0.5); } },
    woodPlanks(1.56, 0.52, 1.8, 0.6, 1.2), // assi appena tagliate sul nastro
    woodPlanks(0.95, 0.8, 1.35, 1.0, 4), woodPlanks(1.45, 0.8, 1.82, 1.0, 6, '#d8b47a'),
    // ciclone dell'aspirazione con il tubo verso il capannone
    { group: [
      { box: [0.56, 0.16, 0.72, 0.32], h: 12, z: 6, cyl: true, col: { l: '#d8dde2', r: '#aab2ba', t: '#c8cdd2' }, after(bx, top) { agCone([0.56, 0.16, 0.72, 0.32], top, '#c8cdd2', 3); } },
      ...[[0.58, 0.18], [0.7, 0.18], [0.58, 0.3], [0.7, 0.3]].map(([u, v]) => ({ box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h: 6, col: steel })),
      { box: [0.72, 0.22, 0.8, 0.26], h: 1.6, z: 15, col: steel },
    ] },
    { box: [0.58, 0.36, 0.72, 0.5], h: 3, draw() {   // mucchio di segatura sotto il ciclone
      const p = agP(0.65, 0.43, 0); c.fillStyle = '#e0c080'; c.beginPath(); c.ellipse(p[0], p[1], 3.4, 1.7, 0, Math.PI, 0); c.quadraticCurveTo(p[0], p[1] - 6.5, p[0] - 3.4, p[1]); c.fill();
      if (DETAIL) { c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(p[0] - 0.8, p[1] - 2.2, 1, 0.6, 0, 0, Math.PI * 2); c.fill(); }
    } },
    // catasta dei tronchi da tagliare
    woodLogPile(0.1, 0.12, 0.5, 1.12, 3, false, 1.7),
    // piazzale: assi pronte con i listelli, muletto, camion che carica
    woodPlanks(1.05, 1.34, 1.4, 1.52, 5), woodPlanks(1.05, 1.6, 1.4, 1.78, 3, '#d8b47a'), woodPlanks(1.55, 1.34, 1.9, 1.52, 4, '#c9a066'),
    agForklift(1.62, 1.72), agVehicle('van', 0.5, 1.62, true), agLamp(1.94, 1.24),
  ]);
}

// ============ Fabbrica di mobili 2x2 ============
// capannone di mattoni con il tetto a denti di sega e le vetrate, insegna con le icone dei mobili, ciclone
// dell'aspirazione e silo dei trucioli, banchina con il furgone, assi in arrivo, mobili imballati, vetrina
function drawFurnitureFactory(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const brick = { l: '#c27a52', r: '#9c5f3e', t: '#7d8590' }, HB = [0.1, 0.2, 1.46, 1.36], H = 15;
  groundRect(c, ax, ay, base, [0.04, 1.36, 1.96, 1.98], r, '#8b8e94');
  if (DETAIL) groundLine(c, ax, ay, base, r, [[0.24, 1.98], [0.24, 1.46], [0.76, 1.46], [0.76, 1.98]], '#f2c230', 0.7);
  const wrapped = (u, v, h, col = '#e8e2d4') => ({ box: [u - 0.06, v - 0.06, u + 0.06, v + 0.06], h, col: hflat(col, shadeC(col, -0.15), shadeC(col, 0.08)), after(bx, top) {
    if (!DETAIL) return; for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const B = [u - 0.06, v - 0.06, u + 0.06, v + 0.06], [a, b] = agFaceSpan(f, B); aline(c, agFacePt(f, B, (a + b) / 2, 0), agFacePt(f, B, (a + b) / 2, h), '#c83232', 0.6); aline(c, agFacePt(f, B, a, h * 0.6), agFacePt(f, B, b, h * 0.6), '#c83232', 0.6); }
  } });
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: HB, h: H, col: brick, doors: [
        { face: '+v', a: 0.3, b: 0.7, z1: 11, color: '#7c838b' }, { face: '+v', a: 0.86, b: 1.36, z0: 2, z1: 9, color: '#9fd3e8' },
        ...agWins('-v', [0.2, 0.45, 0.7, 0.95, 1.2], 4, 10, 0.16), ...agWins('+u', [0.3, 0.55, 0.8, 1.05], 4, 10, 0.16), ...agWins('-u', [0.3, 0.55, 0.8, 1.05], 4, 10, 0.16),
        { face: '+v', a: 0.1, b: 1.46, z0: 11.5, z1: 12.3, color: '#e8dcc0' }, { face: '-v', a: 0.1, b: 1.46, z0: 11.5, z1: 12.3, color: '#e8dcc0' },
        { face: '+u', a: 0.2, b: 1.36, z0: 11.5, z1: 12.3, color: '#e8dcc0' }, { face: '-u', a: 0.2, b: 1.36, z0: 11.5, z1: 12.3, color: '#e8dcc0' },
        agSign('+u', HB, 0.3, 1.25, 12.6, 14.8, '#6b4424', ['tables', 'chairs', 'wardrobes'], '#f0d9a8'),
      ], after(bx, top) {
        agRollerLines('+v', HB, 0.3, 0.7, 0, 11);
        if (DETAIL && sbSeen('+v')) for (const [u, w, h] of [[0.95, 0.12, 3], [1.12, 0.06, 4.5], [1.24, 0.08, 2.4]]) {   // mobili in vetrina
          const p0 = agP(u, HB[3], 2), p1 = agP(u + w, HB[3], 2); c.fillStyle = '#8a5a3a'; c.fillRect(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]) - h, Math.abs(p1[0] - p0[0]) + 0.5, h);
        }
        woodSawtooth(HB, top, 4, '#7fb0c8', '#7d8590', '#9c5f3e');
        agSignPaint(HB, this.doors);
      } },
    ] },
    // insegna grande sulla facciata davanti
    { box: [0.82, HB[3], 1.42, HB[3] + 0.04], h: 4, z: 10.4, col: hflat('#6b4424', '#5a3820', '#8a5c32'), after() {
      if (!DETAIL || !sbSeen('+v')) return; const zc = SB_B + 12.4 / STEP; agGood('chairs', 'v', 0.92, HB[3] + 0.04, zc, 0.24); agGood('beds', 'v', 1.06, HB[3] + 0.04, zc, 0.24);
      aline(c, agP(1.16, HB[3] + 0.04, 13), agP(1.38, HB[3] + 0.04, 13), '#f0d9a8', 1.1); aline(c, agP(1.16, HB[3] + 0.04, 11.6), agP(1.32, HB[3] + 0.04, 11.6), '#f0d9a8', 1.1);
    } },
    // ciclone e silo dei trucioli dietro
    { box: [1.56, 0.14, 1.84, 0.42], h: 22, z: 2, cyl: true, col: { l: '#d8dde2', r: '#aab2ba', t: '#c8cdd2' }, after(bx, top) { agTankLines([1.56, 0.14, 1.84, 0.42], SB_B + 2 / STEP, top, '#9aa1a9'); agCone([1.56, 0.14, 1.84, 0.42], top, '#c8cdd2', 4); } },
    ...[[1.58, 0.16], [1.82, 0.16], [1.58, 0.4], [1.82, 0.4]].map(([u, v]) => ({ box: [u - 0.012, v - 0.012, u + 0.012, v + 0.012], h: 2, col: AGC.steel })),
    { box: [1.46, 0.26, 1.56, 0.32], h: 1.8, z: 17, col: AGC.steel },
    { box: [1.6, 0.54, 1.8, 0.74], h: 9, z: 5, cyl: true, col: { l: '#e8c23a', r: '#c9a42a', t: '#f2d870' }, after(bx, top) { agCone([1.6, 0.54, 1.8, 0.74], top, '#f2d870', 3); } },
    ...[[1.62, 0.56], [1.78, 0.56], [1.62, 0.72], [1.78, 0.72]].map(([u, v]) => ({ box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h: 5, col: AGC.steel })),
    // assi in arrivo e mobili imballati pronti
    woodPlanks(1.56, 0.86, 1.92, 1.02, 4), woodPlanks(1.56, 1.08, 1.92, 1.24, 3, '#d8b47a'),
    wrapped(1.6, 1.5, 6), wrapped(1.76, 1.5, 4, '#d8d0bc'), wrapped(1.88, 1.66, 8, '#e8e2d4'),
    agVehicle('van', 1.04, 1.66, true), agLamp(0.08, 1.4),
  ]);
}

// ============ Mercato dell'arredamento 2x2 ============
// grande negozio con la fascia arancione, vetrine con i mobili dentro, bussola d'entrata con la pensilina,
// insegna sul tetto con il divano, esposizione di mobili da giardino fuori, parcheggio con le auto, totem
function drawFurnitureStore(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const OR = '#e07b39', FV = 1.22, V0 = 0.22, H = 20, BB = [0.12, V0, 1.88, FV];
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, V0 + 0.02], r, '#8d8f94');
  groundRect(c, ax, ay, base, [0.02, FV, 1.98, 1.44], r, '#d2ccbf');
  groundRect(c, ax, ay, base, [0.02, 1.44, 1.98, 1.98], r, '#4f5258');
  if (DETAIL) {
    for (const u of [0.1, 0.32, 0.54, 0.76, 1.24, 1.46, 1.68, 1.9]) groundLine(c, ax, ay, base, r, [[u, 1.48], [u, 1.8]], '#eeeeee', 0.6);
    for (let i = 0; i < 6; i++) groundRect(c, ax, ay, base, [0.84, 1.48 + i * 0.083, 1.16, 1.52 + i * 0.083], r, '#f2f2f2');
  }
  // vetrina con i mobili (divano, lampada, tavolo, armadio) al posto degli scaffali
  const furnWindow = (a, b) => ({ box: [a, FV, b, FV + 0.004], h: 9, draw() {
    if (!sbSeen('+v')) return;
    const q = (u, z) => agP(u, FV, z);
    sbFill(c, [q(a, 1), q(b, 1), q(b, 9), q(a, 9)], '#d9cbb0');
    sbFill(c, [q(a, 1), q(b, 1), q(b, 2.2), q(a, 2.2)], '#a8845a');   // pavimento di legno
    if (DETAIL) {
      const w = b - a;
      sbFill(c, [q(a + w * 0.08, 2.2), q(a + w * 0.42, 2.2), q(a + w * 0.42, 4.6), q(a + w * 0.08, 4.6)], '#3f6fd9');              // divano
      sbFill(c, [q(a + w * 0.08, 4.6), q(a + w * 0.42, 4.6), q(a + w * 0.42, 5.8), q(a + w * 0.08, 5.8)], '#2f55a8');
      aline(c, q(a + w * 0.52, 2.2), q(a + w * 0.52, 6.4), '#3a3a40', 0.6); sbFill(c, [q(a + w * 0.48, 6.4), q(a + w * 0.56, 6.4), q(a + w * 0.54, 7.6), q(a + w * 0.5, 7.6)], '#f2d26a');   // lampada
      sbFill(c, [q(a + w * 0.62, 3.6), q(a + w * 0.8, 3.6), q(a + w * 0.8, 4.1), q(a + w * 0.62, 4.1)], '#8a5a3a'); aline(c, q(a + w * 0.64, 2.2), q(a + w * 0.64, 3.6), '#6b4424', 0.6); aline(c, q(a + w * 0.78, 2.2), q(a + w * 0.78, 3.6), '#6b4424', 0.6);
      sbFill(c, [q(a + w * 0.84, 2.2), q(a + w * 0.96, 2.2), q(a + w * 0.96, 7.4), q(a + w * 0.84, 7.4)], '#b07a48');           // armadio
      sbFill(c, [q(a, 1), q(b, 1), q(b, 9), q(a, 9)], 'rgba(190,230,245,0.18)');
      const n = Math.max(2, Math.round(w / 0.16)); for (let i = 0; i <= n; i++) aline(c, q(a + w * i / n, 1), q(a + w * i / n, 9), '#e8eef2', 1);
      aline(c, q(a, 9), q(b, 9), '#e8eef2', 1); aline(c, q(a, 1), q(b, 1), '#7f8a90', 1);
    }
  } });
  const sofaSign = g => {   // divano stilizzato bianco
    g.fillStyle = '#ffffff'; g.fillRect(-3.4, -0.6, 6.8, 1.6); g.fillRect(-3.4, -2.2, 1.0, 3.2); g.fillRect(2.4, -2.2, 1.0, 3.2); g.fillRect(-2.6, -2.6, 5.2, 2.0);
    g.fillRect(-3.0, 1.0, 0.5, 0.8); g.fillRect(2.5, 1.0, 0.5, 0.8);
  };
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: BB, h: H, col: hflat('#efe6d6', '#cbc1ae', '#9aa3ad'), doors: [
        { face: '+v', a: 0.12, b: 1.88, z0: 13, z1: 18, color: OR }, { face: '-v', a: 0.12, b: 1.88, z0: 13, z1: 18, color: OR },
        { face: '+u', a: V0, b: FV, z0: 13, z1: 18, color: OR }, { face: '-u', a: V0, b: FV, z0: 13, z1: 18, color: OR },
        ...agWins('+u', [0.35, 0.65, 0.95], 3, 9, 0.2), ...agWins('-u', [0.35, 0.65, 0.95], 3, 9, 0.2),
        { face: '-v', a: 0.4, b: 0.8, z1: 10, color: '#a7adb5' }, { face: '-v', a: 1.4, b: 1.55, z1: 7.5, color: '#5b6068' },
        agSign('+u', BB, 0.35, 1.1, 13.5, 17.5, OR, ['tables', 'beds', 'kitchens']),
      ], after(bx, top) {
        agRollerLines('-v', BB, 0.4, 0.8, 0, 10); agFlatRoof(BB, top);
        for (const u of [0.3, 0.7, 1.1, 1.45]) agSkylight(u, 0.45, u + 0.2, 0.95, top);
        agSignPaint(BB, this.doors);
      } },
      { box: [1.4, 0.36, 1.7, 0.6], h: 4, z: H, col: AGC.steel },
      { box: [0.3, 0.9, 0.48, 1.06], h: 3, z: H, col: AGC.steel },
    ] },
    // insegna sul tetto con il divano
    { box: [0.62, FV, 1.38, FV + 0.05], h: 8, z: H - 2, col: hflat(OR, '#b8602a', '#f09a5a'), after(bx, top) {
      if (!DETAIL || !sbSeen('+v')) return;
      const z = top - 4 / STEP, v = FV + 0.05;
      sbOnFace(c, 'v', 0.8, v, z, 1, sofaSign);
      sbOnFace(c, 'v', 1.12, v, z, 1, g => { g.fillStyle = '#ffffff'; for (const [y, w] of [[-1.6, 5.4], [0, 4.2], [1.6, 5.4]]) g.fillRect(-1.6, y - 0.45, w, 0.9); });
    } },
    // bussola d'entrata
    { group: [
      { box: [0.82, FV, 1.18, FV + 0.14], h: 10, col: hflat('#bfe3f2', '#9fc8da', '#e6e6e6'), doors: [
        { face: '+v', a: 0.88, b: 1.12, z1: 8, color: '#9fd3e8' }, { face: '+u', a: FV, b: FV + 0.14, z1: 8, color: '#9fd3e8' }, { face: '-u', a: FV, b: FV + 0.14, z1: 8, color: '#9fd3e8' }] },
      { box: [0.76, FV, 1.24, FV + 0.2], h: 1.4, z: 10, col: hflat(OR, '#b8602a', '#f09a5a') },
    ] },
    furnWindow(0.18, 0.76), furnWindow(1.24, 1.82),
    // mobili da giardino in esposizione sul marciapiede
    sbTable(0.32, FV + 0.11, '#f4f1e6', OR, '#6b4424'), sbTable(0.6, FV + 0.11, '#f4f1e6', null, '#6b4424'),
    { group: [   // panchina da giardino
      { box: [1.4, FV + 0.06, 1.7, FV + 0.14], h: 1.6, col: hflat('#b07a48', '#8a5c32', '#c99a62') },
      { box: [1.4, FV + 0.04, 1.7, FV + 0.06], h: 3.4, col: hflat('#b07a48', '#8a5c32', '#c99a62') },
    ] },
    agPlanter(0.08, 1.34), agPlanter(1.92, 1.34),
    { box: [1.9, 1.86, 1.94, 1.9], h: 12, col: AGC.dark, after(bx, top) {   // totem del negozio (basso: quando sta dietro lo copre il negozio)
      if (!DETAIL) return; const p = agP(1.92, 1.88, 12); c.fillStyle = OR; c.fillRect(p[0] - 2.4, p[1] - 6, 4.8, 7); c.save(); c.translate(p[0], p[1] - 2.5); c.scale(0.55, 0.55); sofaSign(c); c.restore();
    } },
    agVehicle('car', 0.21, 1.68, true, '#e8c23a'), agVehicle('car', 1.57, 1.68, true, '#8a8f96'),
    { box: [1.35, 0.04, 1.85, 0.2], h: 11, draw(b) {   // furgone delle consegne dietro
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2, d = rotVec(1, 0, r);
      drawVehicle(c, { kind: 'van', pos: { mx, my, h: base }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    } },
  ]);
}
