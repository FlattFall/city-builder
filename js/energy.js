// Settore dell'energia disegnato con molti più dettagli (richiesta dell'utente del 08/12, dopo agroalimentare, legno,
// tessile, petrolio e rifiuti): centrale a carbone, centrale solare, centrale eolica, carbonaia, sottostazione.
// Segue docs/come-disegnare-edifici.md (agSet + un solo drawParts2, pezzi disegnati a mano dove una scatola non basta).

// linea con spessore vero (aline ha prima la trasparenza e poi lo spessore)
function enLn(p, q, col, w = 0.6, a = 1) { aline(R_C, p, q, col, a, w); }
const enQ = k => Math.round(k * 20) / 20;   // gradini del chiaroscuro (shadeC ha la memoria: niente colori infiniti)

// Cumulo (carbone, terra della carbonaia): anelli ellittici da terra alla cima, facce ordinate da dietro in avanti e
// colorate secondo da che parte guardano (luce da sinistra). rings = [[scala, quota 0..1]...]
function enHeap(cu, cv, ru, rv, h, col, rings, z0 = 0, n = 14, wob = 0.06) {
  const c = R_C, pts = rings.map(([s, f], ri) => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const t = k / n * Math.PI * 2, w = 1 + (ri < rings.length - 1 ? wob * Math.sin(t * 3 + ri * 1.7 + cu * 5) : 0);
      out.push(agP(cu + Math.cos(t) * ru * s * w, cv + Math.sin(t) * rv * s * w, z0 + h * f));
    }
    return out;
  });
  const ctr = agP(cu, cv, z0), rx = Math.max(1, ru * TW * 0.7071), faces = [];
  for (let ri = 0; ri < pts.length - 1; ri++) for (let k = 0; k < n; k++) {
    const a = pts[ri][k], b = pts[ri][(k + 1) % n], d = pts[ri + 1][(k + 1) % n], e = pts[ri + 1][k];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1] + d[1] + e[1]) / 4;
    const lit = -(mx - ctr[0]) / rx * 0.22 + (ri + 1) / pts.length * 0.12;   // a sinistra e in alto più chiaro
    faces.push({ q: [a, b, d, e], y: (a[1] + b[1]) / 2, k: enQ(Math.max(-0.3, Math.min(0.3, lit))) });
  }
  faces.sort((p, q) => p.y - q.y);
  for (const f of faces) { sbFill(c, f.q, shadeC(col, f.k)); if (DETAIL) { c.strokeStyle = shadeC(col, f.k); c.lineWidth = 0.4; c.stroke(); } }
  const last = pts[pts.length - 1];
  if (rings[rings.length - 1][0] > 0) sbFill(c, last, shadeC(col, 0.2));
  return last;
}

// vapore bianco che sale dalla torre di raffreddamento (animato)
function enSteam(p, rr, k = 0) {
  if (!DETAIL) return;
  animSeen = true;
  const c = R_C;
  for (let i = 0; i < 5; i++) {
    const t = (animT * 0.11 + i / 5 + k) % 1;
    c.fillStyle = 'rgba(246,247,249,' + (0.75 * (1 - t) * (1 - t)).toFixed(2) + ')';
    c.beginPath(); c.arc(p[0] + t * 9 + Math.sin(t * 5 + i) * 1.5, p[1] - 2 - t * 26, rr * (0.55 + t * 0.9), 0, Math.PI * 2); c.fill();
  }
}

// trasformatore: cassa verde scuro con i radiatori a lamelle sui fianchi, il conservatore sopra e tre isolatori marroni
function enTransformer(B, h = 7, z = 0) {
  const [u0, v0, u1, v1] = B, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, along = (u1 - u0) >= (v1 - v0);
  const body = hflat('#7d8a80', '#5f6b62', '#93a096');
  const ins = k => {   // isolatore passante: fusto marrone con i dischi
    const u = along ? u0 + (u1 - u0) * k : cu, v = along ? cv : v0 + (v1 - v0) * k;
    return { box: [u - 0.014, v - 0.014, u + 0.014, v + 0.014], h: 3.5, z: z + h + 1, cyl: true, col: { l: '#b5643a', r: '#8f4a2a', t: '#d6d9dc' }, after(bx, top) {   // stessa quota del conservatore: nel gruppo si ordinano per profondità
      if (!DETAIL) return; const p = agP(u, v, z + h), q = agP(u, v, z + h + 4.5);
      for (let f = 0.2; f < 0.95; f += 0.2) { const y = p[1] + (q[1] - p[1]) * f; R_C.fillStyle = '#c97a4e'; R_C.beginPath(); R_C.ellipse(p[0], y, 1.0, 0.5, 0, 0, Math.PI * 2); R_C.fill(); }
    } };
  };
  return { group: [
    { box: [u0 - 0.03, v0 - 0.03, u1 + 0.03, v1 + 0.03], h: 1, z, col: AGC.concrete },
    { box: B, h, z: z + 1, col: body, after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) {   // radiatori: lamelle verticali chiare e scure
        if (!sbSeen(f)) continue;
        const [a, b] = agFaceSpan(f, B), m = (b - a) * 0.15;
        for (let t = a + m; t < b - m; t += 0.022) { enLn(agFacePt(f, B, t, z + 2), agFacePt(f, B, t, z + h - 0.5), '#4c5750', 0.5); enLn(agFacePt(f, B, t + 0.009, z + 2), agFacePt(f, B, t + 0.009, z + h - 0.5), '#a6b3a9', 0.3); }
      }
    } },
    { box: along ? [u0 + 0.02, v0 + 0.01, u0 + (u1 - u0) * 0.4, v0 + (v1 - v0) * 0.4] : [u0 + 0.01, v0 + 0.02, u0 + (u1 - u0) * 0.4, v0 + (v1 - v0) * 0.4], h: 2.5, z: z + h + 1, col: body },   // conservatore
    ins(0.55), ins(0.72), ins(0.89),
  ] };
}

// staccionata a rete metallica: i lati dietro prima dei pezzi, quelli davanti dopo (come gli allevamenti)
function enFence(segs, W, h = 6) {
  const c = R_C, r = SB_R, R = segs.map(([a, b]) => [rotUV(...a, r), rotUV(...b, r)]);
  const isFront = ([a, b]) => (Math.abs(a[0] - W) < 1e-6 && Math.abs(b[0] - W) < 1e-6) || (Math.abs(a[1] - W) < 1e-6 && Math.abs(b[1] - W) < 1e-6);
  const P = (u, v, z) => iso(SB_X, SB_Y, u, v, SB_B + z / STEP);
  const one = ([a, b]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len * 4));
    if (DETAIL) {   // la rete: velo grigio chiaro
      c.globalAlpha = 0.12; sbFill(c, [P(a[0], a[1], 0.5), P(b[0], b[1], 0.5), P(b[0], b[1], h), P(a[0], a[1], h)], '#c8cdd2'); c.globalAlpha = 1;
      for (let i = 0; i < n * 2; i++) { const f = i / (n * 2), g = (i + 1) / (n * 2), u = a[0] + (b[0] - a[0]) * f, v = a[1] + (b[1] - a[1]) * f, u2 = a[0] + (b[0] - a[0]) * g, v2 = a[1] + (b[1] - a[1]) * g;
        enLn(P(u, v, 0.5), P(u2, v2, h), '#9aa1a9', 0.2, 0.35); enLn(P(u2, v2, 0.5), P(u, v, h), '#9aa1a9', 0.2, 0.35); }
    }
    enLn(P(a[0], a[1], h), P(b[0], b[1], h), '#6b7077', 0.6);
    for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n; enLn(P(u, v, 0), P(u, v, h + 0.5), '#5b6068', 0.8); }
  };
  return { back: () => R.filter(s => !isFront(s)).forEach(one), front: () => R.filter(isFront).forEach(one) };
}

// cartello giallo di pericolo con il fulmine (punto dello schermo)
function enDanger(p, k = 1) {
  const c = R_C;
  c.fillStyle = '#2b2b30'; c.beginPath(); c.moveTo(p[0], p[1] - 3 * k); c.lineTo(p[0] + 2.7 * k, p[1] + 1.6 * k); c.lineTo(p[0] - 2.7 * k, p[1] + 1.6 * k); c.closePath(); c.fill();
  c.fillStyle = '#ffd34d'; c.beginPath(); c.moveTo(p[0], p[1] - 2.3 * k); c.lineTo(p[0] + 2.1 * k, p[1] + 1.2 * k); c.lineTo(p[0] - 2.1 * k, p[1] + 1.2 * k); c.closePath(); c.fill();
  if (DETAIL) { c.fillStyle = '#2b2b30'; c.beginPath(); c.moveTo(p[0] + 0.3 * k, p[1] - 1.3 * k); c.lineTo(p[0] - 0.6 * k, p[1] + 0.2 * k); c.lineTo(p[0] + 0.1 * k, p[1] + 0.1 * k); c.lineTo(p[0] - 0.3 * k, p[1] + 1.0 * k); c.lineTo(p[0] + 0.6 * k, p[1] - 0.3 * k); c.lineTo(p[0] - 0.1 * k, p[1] - 0.2 * k); c.closePath(); c.fill(); }
}
// fulmine dipinto su una faccia: fn(du, dz) = punto sulla faccia
function enBolt(fn, s, col = '#ffd34d') {
  const pts = [[0.35, 3], [-0.55, -0.1], [0.05, -0.1], [-0.35, -3], [0.6, 0.4], [0, 0.4]].map(([a, b]) => fn(a * s, b * s));
  sbFill(R_C, pts, col);
}

// torre di raffreddamento: iperboloide di cemento disegnato a mano con le gambe alla base e il vapore
function enCoolingTower(TB, H, k = 0) {
  return { box: TB, h: H, draw() {
      const c = R_C, cu = (TB[0] + TB[2]) / 2, cv = (TB[1] + TB[3]) / 2, R0 = (TB[2] - TB[0]) / 2 * 0.95, N = 14;
      const rad = t => R0 * (0.6 + 0.4 * Math.pow((t - 0.74) / 0.74, 2));
      const ring = t => { const p = agP(cu, cv, H * t), rr = rad(t); return { x: p[0], y: p[1], rx: rr * TW * 0.7071, ry: rr * TH * 0.7071 }; };
      const R = []; for (let i = 0; i <= N; i++) R.push(ring(i / N));
      const g = c.createLinearGradient(R[0].x - R[0].rx, 0, R[0].x + R[0].rx, 0);
      g.addColorStop(0, '#e9e6dd'); g.addColorStop(0.35, '#d6d3ca'); g.addColorStop(0.75, '#aeaba3'); g.addColorStop(1, '#8f8c85');
      c.fillStyle = g; c.beginPath();
      R.forEach((q, i) => i ? c.lineTo(q.x - q.rx, q.y) : c.moveTo(q.x - q.rx, q.y));
      const T = R[N]; c.ellipse(T.x, T.y, T.rx, T.ry, 0, Math.PI, 0, false);
      for (let i = N; i >= 0; i--) c.lineTo(R[i].x + R[i].rx, R[i].y);
      c.ellipse(R[0].x, R[0].y, R[0].rx, R[0].ry, 0, 0, Math.PI, false); c.closePath(); c.fill();
      // gambe alla base: fascia scura con le colonne a V
      const B0 = R[0], b1 = ring(0.06);
      c.fillStyle = '#4a4741'; c.beginPath(); c.ellipse(B0.x, B0.y, B0.rx, B0.ry, 0, 0, Math.PI, false); c.lineTo(b1.x - b1.rx, b1.y); c.ellipse(b1.x, b1.y, b1.rx, b1.ry, 0, Math.PI, 0, true); c.closePath(); c.fill();
      if (DETAIL) {
        for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12, a2 = Math.PI * (k + 0.5) / 12;
          enLn([B0.x + Math.cos(a) * B0.rx, B0.y + Math.sin(a) * B0.ry], [b1.x + Math.cos(a2) * b1.rx, b1.y + Math.sin(a2) * b1.ry], '#c9c6bd', 0.5);
          enLn([B0.x + Math.cos(a + Math.PI / 12) * B0.rx, B0.y + Math.sin(a + Math.PI / 12) * B0.ry], [b1.x + Math.cos(a2) * b1.rx, b1.y + Math.sin(a2) * b1.ry], '#c9c6bd', 0.5); }
        // linee dei getti e due anelli, solo sul davanti
        for (let k = 1; k < 10; k++) { const a = Math.PI * k / 10; c.beginPath(); for (let i = 1; i <= N; i++) { const q = R[i], x = q.x + Math.cos(a) * q.rx, y = q.y + Math.sin(a) * q.ry; i > 1 ? c.lineTo(x, y) : c.moveTo(x, y); } c.strokeStyle = 'rgba(0,0,0,0.07)'; c.lineWidth = 0.4; c.stroke(); }
        for (const t of [0.35, 0.7]) { const q = ring(t); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(q.x, q.y, q.rx, q.ry, 0, 0, Math.PI); c.stroke(); }
        // macchie scure in cima (il vapore sporca il bordo)
        const q = ring(0.88); c.fillStyle = 'rgba(60,58,52,0.13)'; c.beginPath(); c.ellipse(q.x, q.y, q.rx, q.ry, 0, 0, Math.PI); c.lineTo(T.x - T.rx, T.y); c.ellipse(T.x, T.y, T.rx, T.ry, 0, Math.PI, 0, true); c.closePath(); c.fill();
      }
      // bocca: bordo chiaro, dentro buio
      c.fillStyle = '#d9d6cd'; c.beginPath(); c.ellipse(T.x, T.y, T.rx, T.ry, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3d3b37'; c.beginPath(); c.ellipse(T.x, T.y + 0.2, T.rx * 0.88, T.ry * 0.88, 0, 0, Math.PI * 2); c.fill();
      if (DETAIL) { c.fillStyle = '#5a5751'; c.beginPath(); c.ellipse(T.x, T.y + T.ry * 0.3, T.rx * 0.8, T.ry * 0.5, 0, 0, Math.PI); c.fill(); }
      enSteam([T.x, T.y], T.rx * 0.9, k);
    } };
}
// ciminiera a strisce bianche e rosse con la piattaforma, la scaletta, le luci rosse e il fumo (centro cu, cv; raggio in tile)
function enStack(cu, cv, rad, H) {
  return { box: [cu - rad, cv - rad, cu + rad, cv + rad], h: H, cyl: true, col: { l: '#ebe9e3', r: '#c4c1ba', t: '#3a3a40', hollow: '#1a1a1e', band: [0.78, 0.84, 0.9, 0.96], bandColor: '#d23b32' }, after() {
    const c = R_C, rr = rad * TW * 0.7071 * 1.5, ry = rr * TH / TW;
    if (DETAIL) {
      const p = agP(cu, cv, H * 0.7);
      c.strokeStyle = '#4a4f57'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(p[0], p[1], rr, ry, 0, 0, Math.PI); c.stroke();
      c.strokeStyle = '#e8c23a'; c.lineWidth = 0.4; c.beginPath(); c.ellipse(p[0], p[1] - 1.5, rr, ry, 0, 0, Math.PI); c.stroke();
      const b = agP(cu, cv, 0), x = b[0] + rr * 0.25;   // scaletta
      c.strokeStyle = '#6b7077'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(x, b[1] + 1); c.lineTo(x, p[1] + 1); c.moveTo(x + 1.1, b[1] + 1); c.lineTo(x + 1.1, p[1] + 1);
      for (let y = b[1]; y > p[1] + 2; y -= 1.4) { c.moveTo(x, y); c.lineTo(x + 1.1, y); } c.stroke();
      const blink = (Math.sin(animT * 3) > 0) ? '#ff3b30' : '#9a2a24'; animSeen = true;
      for (const s of [-1, 1]) { const q = agP(cu, cv, H - 2); c.fillStyle = blink; c.beginPath(); c.arc(q[0] + s * rr * 0.6, q[1] + 0.5, 0.7, 0, Math.PI * 2); c.fill(); }
    }
    agSmoke(...agP(cu, cv, H + 1), 0.35, false);
  } };
}

// ============ Centrale a carbone 2x2 (salvataggi di prima: b.small) ============
// dietro la torre di raffreddamento a iperboloide che fa il vapore e la ciminiera a strisce bianche e rosse con le luci;
// in mezzo l'edificio delle caldaie di lamiera con il condotto dei fumi e la sala delle turbine di mattoni con il
// fulmine; a destra il parco del carbone (cumulo con la ruspa sopra) e il nastro coperto che sale alla caldaia;
// davanti il trasformatore, il parcheggio e il lampione
function drawCoalPlant2(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#8f8d86');
  groundRect(c, ax, ay, base, [1.08, 0.94, 1.96, 1.96], r, '#4e4a44');   // piazzale del carbone
  groundRect(c, ax, ay, base, [0.28, 1.42, 0.72, 2.0], r, '#6f7278');
  groundRect(c, ax, ay, base, [0.06, 1.48, 0.26, 1.96], r, '#6f7278');
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.5, 1.5], [0.5, 1.96]], '#e8e8e8', 0.4);
    for (const v of [1.58, 1.76]) groundLine(c, ax, ay, base, r, [[0.06, v], [0.26, v]], '#e8e8e8', 0.4);
    groundLine(c, ax, ay, base, r, [[1.08, 0.94], [1.08, 1.96]], '#e8c23a', 0.8);
  }
  const TB = [1.08, 0.06, 1.94, 0.9], CH = [0.1, 0.1, 0.26, 0.26], BO = [0.1, 0.34, 0.78, 1.02], TU = [0.1, 1.02, 1.0, 1.42];
  const METAL = hflat('#b9c0c6', '#959ca3', '#7d848b');
  drawParts2(c, ax, ay, base, r, [
    enCoolingTower(TB, 44, 0.1),
    enStack(0.18, 0.18, 0.08, 68),
    // caldaie: blocco alto di lamiera con le finestre a nastro, il condotto dei fumi verso la ciminiera, i ventilatori sul tetto
    { group: [
      { box: BO, h: 32, col: METAL, doors: [
        ...agWins('+u', [0.42, 0.6, 0.78], 20, 28, 0.12, '#9fd3e8'), ...agWins('-u', [0.42, 0.6, 0.78], 20, 28, 0.12, '#9fd3e8'),
        { face: '+v', a: 0.16, b: 0.72, z0: 22, z1: 28, color: '#9fd3e8' }, { face: '-v', a: 0.34, b: 0.72, z0: 20, z1: 28, color: '#9fd3e8' },
        { face: '+u', a: 0.38, b: 0.98, z0: 9, z1: 10.5, color: '#3f6fd9' }, { face: '-u', a: 0.38, b: 0.98, z0: 9, z1: 10.5, color: '#3f6fd9' },
        { face: '-v', a: 0.14, b: 0.3, z0: 0, z1: 9, color: '#5b6068' }, { face: '+u', a: 0.5, b: 0.7, z0: 0, z1: 8, color: '#5b6068' }], after(bx, top) {
        agRibs(BO, 0, 31.5, 0.05, '#6b737a', 0.4); agFlatRoof(BO, top, '#8a9198');
      } },
      { box: [0.14, 0.26, 0.22, 0.34], h: 5, z: 24, col: hflat('#7d848b', '#5f666d', '#9aa1a9') },   // condotto dei fumi
      { box: [0.22, 0.52, 0.42, 0.72], h: 4.5, z: 32, cyl: true, col: { l: '#c8cdd2', r: '#9aa1a9', t: '#5b6068', hollow: '#2b2f35' } },
      { box: [0.48, 0.52, 0.68, 0.72], h: 4.5, z: 32, cyl: true, col: { l: '#c8cdd2', r: '#9aa1a9', t: '#5b6068', hollow: '#2b2f35' } },
      { box: [0.2, 0.82, 0.32, 0.94], h: 3, z: 32, col: AGC.steel },
    ] },
    // sala delle turbine: mattoni, portone, finestre alte a nastro, insegna col fulmine
    { box: TU, h: 17, col: { l: '#b4553f', r: '#8e4232', t: '#6f747b' }, doors: [
      { face: '+v', a: 0.36, b: 0.64, z0: 0, z1: 10, color: '#7d848b' }, ...agWins('+v', [0.15, 0.74, 0.86], 3, 8, 0.08),
      { face: '+v', a: 0.12, b: 0.34, z0: 11, z1: 14, color: '#9fd3e8' }, { face: '+v', a: 0.66, b: 0.98, z0: 11, z1: 14, color: '#9fd3e8' },
      { face: '+v', a: 0.4, b: 0.6, z0: 11, z1: 16, color: '#2b3f55' },
      ...agWins('+u', [1.07, 1.19, 1.31], 4, 14, 0.07), ...agWins('-u', [1.07, 1.19, 1.31], 4, 14, 0.07), ...agWins('-v', [0.82, 0.9], 4, 14, 0.06)], after(bx, top) {
      agFlatRoof(TU, top, '#7d848b'); agSkylight(0.2, 1.16, 0.9, 1.28, top);
      agRollerLines('+v', TU, 0.36, 0.64, 0, 10);
      if (DETAIL && sbSeen('+v')) enBolt((du, dz) => agP(0.5 + du * 0.018, 1.42, 13.5 + dz * 0.7), 1);
      if (DETAIL) for (const f of ['+u', '-u']) if (sbSeen(f)) enBolt((du, dz) => agP(f === '+u' ? 1.0 : 0.1, 1.38 + du * 0.016, 12 + dz * 0.6), 1, '#f2c230');
    } },
    // nastro coperto che sale dal parco del carbone alla caldaia, sui cavalletti
    { box: [0.78, 0.8, 1.44, 0.9], h: 31, draw() {
      const A = [1.42, 7], Bq = [0.78, 28], z = u => A[1] + (Bq[1] - A[1]) * (u - A[0]) / (Bq[0] - A[0]);
      for (const u of [1.2, 0.98]) for (const v of (sbSeen('+v') ? [0.81, 0.89] : [0.89, 0.81])) enLn(agP(u, v, 0), agP(u, v, z(u) - 0.5), '#6b7077', 0.9);
      for (const u of [1.2, 0.98]) enLn(agP(u, 0.81, z(u) * 0.5), agP(u, 0.89, z(u) * 0.5), '#6b7077', 0.6);
      const T = 3.5, fv = sbSeen('+v') ? 0.9 : 0.8, H = '#c8cdd2';
      if (sbSeen('+u')) sbFill(c, [agP(A[0], 0.8, A[1]), agP(A[0], 0.9, A[1]), agP(A[0], 0.9, A[1] + T), agP(A[0], 0.8, A[1] + T)], shadeC(H, -0.25));
      sbFill(c, [agP(A[0], fv, A[1]), agP(Bq[0], fv, Bq[1]), agP(Bq[0], fv, Bq[1] + T), agP(A[0], fv, A[1] + T)], sbSeen('+v') ? H : shadeC(H, -0.12));
      sbFill(c, [agP(A[0], 0.8, A[1] + T), agP(Bq[0], 0.8, Bq[1] + T), agP(Bq[0], 0.9, Bq[1] + T), agP(A[0], 0.9, A[1] + T)], shadeC(H, 0.15));
      if (DETAIL) {
        for (let k = 1; k < 8; k++) { const u = A[0] + (Bq[0] - A[0]) * k / 8; enLn(agP(u, fv, z(u) + 0.3), agP(u, fv, z(u) + T - 0.3), '#8a9098', 0.4); }
        enLn(agP(A[0], fv, A[1] + T * 0.5), agP(Bq[0], fv, Bq[1] + T * 0.5), '#9fd3e8', 0.6);
      }
    } },
    // parco del carbone: cumulo nero a facce con i riflessi, ruspa gialla che lo spinge
    { box: [1.14, 0.98, 1.92, 1.84], h: 13, draw() {
      enHeap(1.53, 1.41, 0.36, 0.4, 12, '#34333a', [[1, 0], [0.75, 0.38], [0.45, 0.75], [0.18, 1]], 0, 16, 0.08);
      if (DETAIL) for (let i = 0; i < 26; i++) { const u = 1.53 + Math.cos(i * 2.4) * 0.3 * ((i * 0.37) % 1), v = 1.41 + Math.sin(i * 2.4) * 0.34 * ((i * 0.37) % 1), p = agP(u, v, 12 * (1 - ((i * 0.37) % 1)) * 0.9); c.fillStyle = 'rgba(200,205,215,0.55)'; c.fillRect(p[0], p[1], 0.6, 0.5); }
      wsDozerDraw(1.72, 1.66, false, 2.5, 0.9);
    } },
    // trasformatore davanti, con lo zoccolo e il cartello
    enTransformer([0.84, 1.6, 1.02, 1.8], 7),
    { box: [0.8, 1.9, 0.86, 1.93], h: 4, col: AGC.dark, after(bx, top) { if (DETAIL) enDanger(agP(0.83, 1.93, 4.5), 0.8); } },
    agVehicle('car', 0.16, 1.67, true, '#3f6fd9'),
    agLamp(0.76, 1.5), agLamp(1.94, 1.94),
  ]);
}

// ============ Centrale a carbone 3x3 (dal 08/12: la 2x2 era tutta schiacciata) ============
// dietro a destra la torre di raffreddamento grande col vapore, dietro a sinistra la ciminiera alta; in mezzo le caldaie
// di lamiera e due trasformatori; davanti a sinistra la sala delle turbine col fulmine e il parcheggio; a destra il parco
// del carbone: torre di carico col nastro che sale alla caldaia, cumulo nero e la ruspa A TERRA accanto al cumulo
function drawCoalPlant(c, ax, ay, base, r, small) {
  if (small) { drawCoalPlant2(c, ax, ay, base, r); return; }
  withRotSize(3, () => drawCoalPlant3(c, ax, ay, base, r));
}
function drawCoalPlant3(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#8f8d86');
  groundRect(c, ax, ay, base, [1.78, 1.36, 2.96, 2.96], r, '#4e4a44');   // piazzale del carbone
  groundRect(c, ax, ay, base, [1.3, 2.3, 1.72, 3.0], r, '#6f7278');      // strada d'entrata
  groundRect(c, ax, ay, base, [0.08, 2.42, 1.26, 2.96], r, '#6f7278');   // parcheggio
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[1.51, 2.36], [1.51, 2.96]], '#e8e8e8', 0.4);
    for (const u of [0.36, 0.64, 0.92]) groundLine(c, ax, ay, base, r, [[u, 2.48], [u, 2.92]], '#e8e8e8', 0.4);
    groundLine(c, ax, ay, base, r, [[1.78, 1.36], [1.78, 2.96]], '#e8c23a', 0.9);
    groundLine(c, ax, ay, base, r, [[1.78, 1.36], [2.96, 1.36]], '#e8c23a', 0.9);
    for (let i = 0; i < 40; i++) { const u = 1.84 + ((i * 0.618) % 1) * 1.06, v = 2.78 + ((i * 0.377) % 1) * 0.15, q = rotUV(u, v, r), pp = iso(ax, ay, q[0], q[1], base); c.fillStyle = 'rgba(30,28,30,0.7)'; c.fillRect(pp[0], pp[1], 0.8, 0.5); }   // briciole di carbone
  }
  const TB = [1.7, 0.06, 2.94, 1.3], BO = [0.12, 0.52, 1.15, 1.62], TU = [0.12, 1.62, 1.25, 2.3];
  const METAL = hflat('#b9c0c6', '#959ca3', '#7d848b');
  const fan = (u, v) => ({ box: [u - 0.11, v - 0.11, u + 0.11, v + 0.11], h: 5, z: 40, cyl: true, col: { l: '#c8cdd2', r: '#9aa1a9', t: '#5b6068', hollow: '#2b2f35' } });
  drawParts2(c, ax, ay, base, r, [
    enCoolingTower(TB, 58, 0.1),
    enStack(0.26, 0.26, 0.11, 86),
    // caldaie: blocco alto di lamiera con le finestre a nastro, il condotto dei fumi, i ventilatori e la scala sul tetto
    { group: [
      { box: BO, h: 40, col: METAL, doors: [
        ...agWins('+u', [0.62, 0.84, 1.06, 1.28], 26, 35, 0.14), ...agWins('-u', [0.62, 0.84, 1.06, 1.28], 26, 35, 0.14),
        ...agWins('+u', [0.62, 0.84, 1.06, 1.28], 14, 20, 0.14), ...agWins('-u', [0.62, 0.84, 1.06, 1.28], 14, 20, 0.14),
        { face: '+v', a: 0.2, b: 1.07, z0: 27, z1: 35, color: '#9fd3e8' }, { face: '-v', a: 0.5, b: 1.07, z0: 26, z1: 35, color: '#9fd3e8' },
        { face: '-v', a: 0.5, b: 1.07, z0: 14, z1: 20, color: '#9fd3e8' },
        { face: '+u', a: 0.56, b: 1.58, z0: 9, z1: 11, color: '#3f6fd9' }, { face: '-u', a: 0.56, b: 1.58, z0: 9, z1: 11, color: '#3f6fd9' },
        { face: '+v', a: 0.12, b: 1.15, z0: 23, z1: 24.5, color: '#3f6fd9' }, { face: '-v', a: 0.12, b: 1.15, z0: 23, z1: 24.5, color: '#3f6fd9' },
        { face: '-v', a: 0.16, b: 0.36, z0: 0, z1: 10, color: '#5b6068' }, { face: '+u', a: 0.7, b: 0.95, z0: 0, z1: 9, color: '#5b6068' }, { face: '-u', a: 0.7, b: 0.95, z0: 0, z1: 9, color: '#5b6068' }], after(bx, top) {
        agRibs(BO, 0, 39.5, 0.05, '#6b737a', 0.4); agFlatRoof(BO, top, '#8a9198');
        agRollerLines('+u', BO, 0.7, 0.95, 0, 9); agRollerLines('-u', BO, 0.7, 0.95, 0, 9);
      } },
      { box: [0.2, 0.37, 0.32, 0.52], h: 6, z: 30, col: hflat('#7d848b', '#5f666d', '#9aa1a9') },   // condotto dei fumi
      fan(0.38, 0.78), fan(0.72, 0.78), fan(0.38, 1.12), fan(0.72, 1.12),
      { box: [0.96, 0.66, 1.1, 0.86], h: 4, z: 40, col: AGC.steel },
      { box: [0.94, 1.2, 1.1, 1.48], h: 6, z: 40, col: METAL, doors: [{ face: '+u', a: 1.26, b: 1.38, z0: 0, z1: 5, color: '#5b6068' }, { face: '-u', a: 1.26, b: 1.38, z0: 0, z1: 5, color: '#5b6068' }] },   // uscita della scala
    ] },
    // sala delle turbine: mattoni, portone, finestre a nastro, insegna col fulmine
    { box: TU, h: 22, col: { l: '#b4553f', r: '#8e4232', t: '#6f747b' }, doors: [
      { face: '+v', a: 0.5, b: 0.86, z0: 0, z1: 12, color: '#7d848b' }, ...agWins('+v', [0.18, 0.32, 0.96, 1.1], 3, 9, 0.09),
      { face: '+v', a: 0.16, b: 0.46, z0: 13, z1: 17, color: '#9fd3e8' }, { face: '+v', a: 0.9, b: 1.21, z0: 13, z1: 17, color: '#9fd3e8' },
      { face: '+v', a: 0.54, b: 0.82, z0: 13.5, z1: 20, color: '#2b3f55' },
      ...agWins('+u', [1.7, 1.86, 2.02, 2.18], 5, 18, 0.09), ...agWins('-u', [1.7, 1.86, 2.02, 2.18], 5, 18, 0.09), ...agWins('-v', [1.18], 5, 18, 0.05)], after(bx, top) {
      agFlatRoof(TU, top, '#7d848b'); agSkylight(0.24, 1.82, 1.12, 1.98, top); agSkylight(0.24, 2.06, 1.12, 2.16, top);
      agRollerLines('+v', TU, 0.5, 0.86, 0, 12);
      if (DETAIL && sbSeen('+v')) enBolt((du, dz) => agP(0.68 + du * 0.022, 2.3, 16.8 + dz * 0.9), 1);
      if (DETAIL) for (const f of ['+u', '-u']) if (sbSeen(f)) enBolt((du, dz) => agP(f === '+u' ? 1.25 : 0.12, 1.94 + du * 0.02, 19.5 + dz * 0.6), 1, '#f2c230');
    } },
    // due trasformatori tra le caldaie e la torre
    enTransformer([1.26, 0.18, 1.56, 0.46], 9), enTransformer([1.26, 0.64, 1.56, 0.92], 9),
    { box: [1.6, 0.98, 1.66, 1.02], h: 4, col: AGC.dark, after() { if (DETAIL) enDanger(agP(1.63, 1.02, 4.5), 0.8); } },
    // torre di carico del carbone: lamiera sui pali, tramoggia sotto
    { box: [1.82, 1.4, 2.08, 1.64], h: 16, draw() {
      const B = [1.84, 1.42, 2.06, 1.62];
      for (const [u, v] of [[1.85, 1.43], [2.05, 1.43], [1.85, 1.61], [2.05, 1.61]]) enLn(agP(u, v, 0), agP(u, v, 9), '#6b7077', 1.0);
      if (DETAIL) { enLn(agP(1.85, 1.61, 0), agP(2.05, 1.61, 9), '#7a8088', 0.4); enLn(agP(2.05, 1.43, 0), agP(2.05, 1.61, 9), '#7a8088', 0.4); }
      sbFill(c, [agP(1.9, 1.48, 9), agP(2.0, 1.48, 9), agP(2.0, 1.56, 9), agP(1.9, 1.56, 9)], '#3a3f47');
      oilPrism(B[0], B[1], B[2], B[3], 9, 16, '#c8cdd2', '#9aa1a9');
      if (DETAIL) agRibs(B, 9, 16, 0.04, '#8a9098', 0.5);
    } },
    // nastro coperto che sale dalla torre di carico alla caldaia, sui cavalletti
    { box: [1.15, 1.46, 1.84, 1.58], h: 38, draw() {
      const V0 = 1.47, V1 = 1.57, A = [1.84, 14], Bq = [1.15, 36], z = u => A[1] + (Bq[1] - A[1]) * (u - A[0]) / (Bq[0] - A[0]);
      for (const u of [1.62, 1.38]) for (const v of (sbSeen('+v') ? [V0 + 0.01, V1 - 0.01] : [V1 - 0.01, V0 + 0.01])) enLn(agP(u, v, 0), agP(u, v, z(u) - 0.5), '#6b7077', 0.9);
      for (const u of [1.62, 1.38]) enLn(agP(u, V0, z(u) * 0.5), agP(u, V1, z(u) * 0.5), '#6b7077', 0.6);
      const T = 4, fv = sbSeen('+v') ? V1 : V0, H = '#c8cdd2';
      if (sbSeen('+u')) sbFill(c, [agP(A[0], V0, A[1]), agP(A[0], V1, A[1]), agP(A[0], V1, A[1] + T), agP(A[0], V0, A[1] + T)], shadeC(H, -0.25));
      sbFill(c, [agP(A[0], fv, A[1]), agP(Bq[0], fv, Bq[1]), agP(Bq[0], fv, Bq[1] + T), agP(A[0], fv, A[1] + T)], sbSeen('+v') ? H : shadeC(H, -0.12));
      sbFill(c, [agP(A[0], V0, A[1] + T), agP(Bq[0], V0, Bq[1] + T), agP(Bq[0], V1, Bq[1] + T), agP(A[0], V1, A[1] + T)], shadeC(H, 0.15));
      if (DETAIL) {
        for (let k = 1; k < 9; k++) { const u = A[0] + (Bq[0] - A[0]) * k / 9; enLn(agP(u, fv, z(u) + 0.3), agP(u, fv, z(u) + T - 0.3), '#8a9098', 0.4); }
        enLn(agP(A[0], fv, A[1] + T * 0.5), agP(Bq[0], fv, Bq[1] + T * 0.5), '#9fd3e8', 0.6);
      }
    } },
    // cumulo di carbone (nastro corto dalla torre di carico che ci versa sopra)
    { box: [1.86, 1.68, 2.92, 2.72], h: 17, draw() {
      enHeap(2.39, 2.2, 0.5, 0.5, 16, '#34333a', [[1, 0], [0.78, 0.35], [0.5, 0.72], [0.2, 1]], 0, 18, 0.08);
      if (DETAIL) for (let i = 0; i < 40; i++) { const f = (i * 0.37) % 1, u = 2.39 + Math.cos(i * 2.4) * 0.42 * f, v = 2.2 + Math.sin(i * 2.4) * 0.42 * f, p = agP(u, v, 16 * (1 - f) * 0.9); c.fillStyle = 'rgba(200,205,215,0.55)'; c.fillRect(p[0], p[1], 0.6, 0.5); }
    } },
    // ruspa gialla a terra davanti al cumulo, con la lama verso il carbone
    { box: [2.42, 2.76, 2.88, 2.98], h: 10, draw() { wsDozerDraw(2.62, 2.87, false, 0, 1.0); } },
    // auto nel parcheggio e lampioni
    agVehicle('car', 0.22, 2.68, true, '#3f6fd9'), agVehicle('car', 0.5, 2.68, true, '#d94141'), agVehicle('car', 1.06, 2.68, true, '#f2f2ee'),
    agLamp(1.26, 2.96), agLamp(1.76, 2.36), agLamp(0.06, 2.96),
  ]);
}

// ============ Centrale solare 2x2 ============
// file di pannelli inclinati verso il davanti sui loro cavalletti (da dietro si vede il telaio grigio), corridoi di
// ghiaia, cabina degli inverter bianca con le griglie, trasformatore, palo meteo, recinzione a rete con il cancello
function drawSolarPlant(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, 1.98], r, '#79b45a');
  groundRect(c, ax, ay, base, [0.04, 1.32, 0.84, 1.96], r, '#c4bba5');   // piazzale di ghiaia
  groundRect(c, ax, ay, base, [0.3, 1.66, 0.7, 2.0], r, '#b3a990');
  groundRect(c, ax, ay, base, [0.96, 0.04, 1.04, 1.96], r, '#b3a990');   // corridoio in mezzo
  if (DETAIL) for (let i = 0; i < 40; i++) { const u = 0.08 + ((i * 0.618) % 1) * 1.84, v = 0.08 + ((i * 0.377 + 0.1) % 1) * 1.2, q = rotUV(u, v, r), p = iso(ax, ay, q[0], q[1], base); aline(c, [p[0], p[1]], [p[0] - 0.3, p[1] - 1.1], '#4f8f3c', 1, 0.45); aline(c, [p[0] + 0.5, p[1]], [p[0] + 0.7, p[1] - 0.9], '#4f8f3c', 1, 0.45); }
  const F2 = enFence([[[0, 0], [2, 0]], [[0, 0], [0, 2]], [[2, 0], [2, 2]], [[0, 2], [0.3, 2]], [[0.7, 2], [2, 2]]], 2, 5);
  F2.back();
  // una fila di pannelli: alta dietro (v0) e bassa davanti (v1)
  const row = (u0, u1, v0, v1) => ({ box: [u0, v0, u1, v1], h: 6.5, draw() {
    // i pannelli guardano sempre il lato che si vede (da dietro sarebbero solo una riga grigia)
    const S = sbSeen('+v'), vb = S ? v0 : v1, vf = S ? v1 : v0, sv = S ? 1 : -1;
    const ZH = 4.9, ZL = 2.8, a = agP(u0, vb, ZH), b = agP(u1, vb, ZH), d = agP(u1, vf, ZL), e = agP(u0, vf, ZL);
    const n = Math.max(2, Math.round((u1 - u0) / 0.22));
    // cavalletti (sotto il pannello): alti dietro, bassi davanti, con il puntone
    for (let i = 0; i <= n; i++) { const u = u0 + 0.03 + (u1 - u0 - 0.06) * i / n;
      enLn(agP(u, vb + 0.04 * sv, 0), agP(u, vb + 0.04 * sv, ZH - 0.4), '#7a8088', 0.7); enLn(agP(u, vf - 0.04 * sv, 0), agP(u, vf - 0.04 * sv, ZL - 0.2), '#7a8088', 0.7);
      if (DETAIL) enLn(agP(u, vb + 0.04 * sv, ZH - 0.6), agP(u, vf - 0.04 * sv, 0.3), '#9aa1a9', 0.35); }
    // spessore del pannello sul lato che si vede (basso davanti, alto dietro)
    sbFill(c, [agP(u0, vf, ZL - 0.7), agP(u1, vf, ZL - 0.7), agP(u1, vf, ZL), agP(u0, vf, ZL)], '#1a2a4a');
    for (const f of ['+u', '-u']) if (sbSeen(f)) { const u = f === '+u' ? u1 : u0; sbFill(c, [agP(u, vb, ZH - 0.7), agP(u, vf, ZL - 0.7), agP(u, vf, ZL), agP(u, vb, ZH)], '#3a4250'); }
    sbFill(c, [a, b, d, e], '#24407a');
    if (DETAIL) {
      const cells = Math.round((u1 - u0) / 0.06);
      for (let k = 1; k < cells; k++) { const u = u0 + (u1 - u0) * k / cells; enLn(agP(u, vb, ZH), agP(u, vf, ZL), '#4d6fb0', 0.35); }
      for (let k = 1; k < 3; k++) { const f = k / 3; enLn(agP(u0, vb + (vf - vb) * f, ZH + (ZL - ZH) * f), agP(u1, vb + (vf - vb) * f, ZH + (ZL - ZH) * f), '#4d6fb0', 0.35); }
      c.save(); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.lineTo(...e); c.closePath(); c.clip();   // riflesso del cielo
      const xs = [a[0], b[0], d[0], e[0]], ys = [a[1], b[1], d[1], e[1]], X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
      const g = c.createLinearGradient(X0, Y0, X1, Y1); g.addColorStop(0, 'rgba(190,220,255,0)'); g.addColorStop(0.45, 'rgba(190,220,255,0.3)'); g.addColorStop(0.55, 'rgba(190,220,255,0)');
      c.fillStyle = g; c.fillRect(X0 - 1, Y0 - 1, X1 - X0 + 2, Y1 - Y0 + 2); c.restore();
      c.strokeStyle = '#d6dbe0'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.lineTo(...e); c.closePath(); c.stroke();
    }
  } });
  const rows = [];
  for (const v of [0.1, 0.4, 0.7, 1.0]) rows.push(row(0.1, 0.92, v, v + 0.22), row(1.08, 1.9, v, v + 0.22));
  for (const v of [1.36, 1.66]) rows.push(row(1.08, 1.9, v, v + 0.22));
  drawParts2(c, ax, ay, base, r, [
    ...rows,
    // cabina degli inverter: container bianco di lamiera con le griglie e la porta, fulmine sulla porta
    { box: [0.08, 1.38, 0.46, 1.6], h: 9, col: hflat('#eef0ec', '#c9ccc6', '#b8bcb6'), doors: [
      { face: '+v', a: 0.12, b: 0.2, z0: 0, z1: 7, color: '#7d848b' }, { face: '+v', a: 0.24, b: 0.32, z0: 3, z1: 6, color: '#8a9098' }, { face: '+v', a: 0.35, b: 0.43, z0: 3, z1: 6, color: '#8a9098' },
      { face: '-v', a: 0.14, b: 0.24, z0: 3, z1: 6, color: '#8a9098' }, { face: '-v', a: 0.3, b: 0.4, z0: 3, z1: 6, color: '#8a9098' },
      { face: '+u', a: 1.44, b: 1.54, z0: 3, z1: 6, color: '#8a9098' }, { face: '-u', a: 1.44, b: 1.54, z0: 3, z1: 6, color: '#8a9098' },
      { face: '+v', a: 0.08, b: 0.46, z0: 7.8, z1: 8.6, color: '#2f8f4a' }, { face: '-v', a: 0.08, b: 0.46, z0: 7.8, z1: 8.6, color: '#2f8f4a' }], after(bx, top) {
      agRibs([0.08, 1.38, 0.46, 1.6], 0.2, 7.6, 0.025, '#a6aaa4', 0.5); agFlatRoof([0.08, 1.38, 0.46, 1.6], top, '#d6d9d4', '#f4f4f2');
      if (DETAIL) {
        for (const [a, b] of [[0.24, 0.32], [0.35, 0.43]]) if (sbSeen('+v')) for (let z = 3.6; z < 6; z += 0.8) enLn(agP(a, 1.6, z), agP(b, 1.6, z), '#5b6068', 0.35);
        if (sbSeen('+v')) enDanger(agP(0.16, 1.6, 5.2), 0.55);
      }
    } },
    enTransformer([0.56, 1.42, 0.76, 1.58], 6),
    // palo meteo: palo sottile con il pannellino, l'anemometro e il sensore
    { box: [0.8, 1.84, 0.84, 1.88], h: 16, draw() {
      const b = agP(0.82, 1.86, 0), t = agP(0.82, 1.86, 15);
      enLn(b, t, '#8a9098', 0.8);
      enLn(agP(0.82, 1.86, 9), agP(0.86, 1.82, 9), '#8a9098', 0.5); sbFill(c, [agP(0.84, 1.82, 8.2), agP(0.89, 1.82, 9.6), agP(0.89, 1.8, 10.4), agP(0.84, 1.8, 9)], '#24407a');
      enLn(t, [t[0] + 2.5, t[1]], '#5b6068', 0.4);
      if (DETAIL) { animSeen = true; for (let k = 0; k < 3; k++) { const a = animT * 6 + k * 2.1; c.fillStyle = '#d6dbe0'; c.beginPath(); c.arc(t[0] + 2.5 + Math.cos(a) * 1.3, t[1] - 0.6 + Math.sin(a) * 0.5, 0.45, 0, Math.PI * 2); c.fill(); } }
      c.fillStyle = '#f2f2ee'; c.beginPath(); c.arc(t[0], t[1] - 0.5, 0.8, 0, Math.PI * 2); c.fill();
    } },
    { box: [0.62, 1.76, 0.7, 1.84], h: 2.5, col: AGC.concrete },   // pozzetto dei cavi
  ]);
  F2.front();
  if (DETAIL) {   // cancello aperto
    const P = (u, v, z) => { const q = rotUV(u, v, r); return iso(ax, ay, q[0], q[1], base + z / STEP); };
    for (const z of [0.8, 3, 5]) enLn(P(0.7, 2, z), P(0.62, 1.82, z), '#5b6068', 0.5);
    enLn(P(0.62, 1.82, 0), P(0.62, 1.82, 5), '#5b6068', 0.6);
  }
}

// ============ Centrale eolica 2x2 ============
// due aerogeneratori: torre affusolata con la porta e la cabina del trasformatore alla base, navicella con il
// mozzo e tre pale vere che girano nel loro piano (davanti o dietro alla torre secondo la rotazione), luce rossa;
// piazzole di ghiaia, pista, edificio di controllo con l'insegna
function drawWindPlant(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 1.3, 1.96, 1.46], r, '#bdb39b');   // pista di ghiaia
  for (const u of [0.5, 1.5]) groundPoly(c, ax, ay, base, r, ellipsePts(u, 0.85, 0.24, 0.24, 18), '#c9c0a8');
  groundRect(c, ax, ay, base, [0.78, 1.46, 1.22, 1.96], r, '#c9c0a8');
  if (DETAIL) for (let i = 0; i < 30; i++) { const u = 0.08 + ((i * 0.618) % 1) * 1.84, v = 0.08 + ((i * 0.377 + 0.2) % 1) * 1.84, q = rotUV(u, v, r), p = iso(ax, ay, q[0], q[1], base); aline(c, [p[0], p[1]], [p[0] - 0.3, p[1] - 1.2], '#4f8f3c', 1, 0.45); aline(c, [p[0] + 0.5, p[1]], [p[0] + 0.7, p[1] - 1], '#4f8f3c', 1, 0.45); }
  const H = 66, LB = 0.78;
  if (DETAIL) animSeen = true;
  const turbine = (u, v, seed) => ({ box: [u - 0.12, v - 0.1, u + 0.18, v + 0.1], h: H + 6, draw() {
    const hub = [u + 0.17, v, H + 2.2], hp = agP(...hub);
    const a0 = animT * 1.5 + seed;
    const blades = () => {
      const list = [0, 1, 2].map(k => { const a = a0 + k * Math.PI * 2 / 3; return { a, tip: agP(hub[0], v + Math.cos(a) * LB, hub[2] + Math.sin(a) * LB * TW * 0.7071) }; });
      for (const { tip } of list) {
        const dx = tip[0] - hp[0], dy = tip[1] - hp[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        const at = (f, w) => [hp[0] + dx * f + nx * w, hp[1] + dy * f + ny * w];
        const pts = [at(0.05, 1.1), at(0.25, 1.9), at(0.7, 1.0), at(1, 0.25), at(1, -0.2), at(0.6, -0.7), at(0.2, -0.9), at(0.05, -0.9)];
        sbFill(c, pts, '#f6f7f9');
        if (DETAIL) { sbFill(c, [at(0.05, -0.1), at(0.25, 0.3), at(0.7, 0.2), at(1, 0.02), at(1, -0.2), at(0.6, -0.7), at(0.2, -0.9), at(0.05, -0.9)], '#d5dae0');
          sbFill(c, [at(0.88, 0.45), at(1, 0.25), at(1, -0.2), at(0.9, -0.3)], '#d94141'); }   // punta rossa
      }
      // ogiva
      c.fillStyle = '#e9ecef'; c.beginPath(); c.arc(hp[0], hp[1], 1.9, 0, Math.PI * 2); c.fill();
      if (DETAIL) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(hp[0] - 0.6, hp[1] - 0.6, 0.8, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 0.4; c.beginPath(); c.arc(hp[0], hp[1], 1.9, 0, Math.PI * 2); c.stroke(); }
    };
    const tower = () => {
      // fondazione e porta, cabina del trasformatore accanto
      const b = agP(u, v, 0), rr0 = 0.075 * TW * 0.7071, rr1 = 0.04 * TW * 0.7071, t = agP(u, v, H);
      c.fillStyle = '#b3b0a8'; c.beginPath(); c.ellipse(b[0], b[1], rr0 * 1.9, rr0 * 0.95, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#cfccc4'; c.beginPath(); c.ellipse(b[0], b[1] - 1, rr0 * 1.9, rr0 * 0.95, 0, 0, Math.PI * 2); c.fill();
      const g = c.createLinearGradient(b[0] - rr0, 0, b[0] + rr0, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#eef1f4'); g.addColorStop(1, '#b8bfc7');
      c.fillStyle = g; c.beginPath(); c.moveTo(b[0] - rr0, b[1] - 1); c.lineTo(t[0] - rr1, t[1]); c.lineTo(t[0] + rr1, t[1]); c.lineTo(b[0] + rr0, b[1] - 1); c.ellipse(b[0], b[1] - 1, rr0, rr0 * 0.5, 0, 0, Math.PI); c.closePath(); c.fill();
      if (DETAIL) {
        for (const f of [0.33, 0.66]) { const y = b[1] - 1 + (t[1] - b[1] + 1) * f, w = rr0 + (rr1 - rr0) * f; c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 0.35; c.beginPath(); c.ellipse(b[0], y, w, w * 0.5, 0, 0, Math.PI); c.stroke(); }
        c.fillStyle = '#2f8f4a'; c.beginPath(); c.moveTo(b[0] - rr0, b[1] - 1); c.lineTo(b[0] - rr0 * 0.97, b[1] - 3); c.ellipse(b[0], b[1] - 3, rr0 * 0.97, rr0 * 0.48, 0, Math.PI, 0, true); c.lineTo(b[0] + rr0, b[1] - 1); c.ellipse(b[0], b[1] - 1, rr0, rr0 * 0.5, 0, 0, Math.PI); c.closePath(); c.fill();   // fascia verde alla base
        c.fillStyle = '#7d848b'; c.fillRect(b[0] - 0.7, b[1] - 6.4, 1.4, 3.6);   // porta
      }
    };
    const nacelle = () => {
      const z0 = H - 1.2, z1 = H + 4.4;
      oilPrism(u - 0.13, v - 0.045, u + 0.13, v + 0.045, z0, z1, '#eef1f4', '#ffffff');
      if (DETAIL) {
        const f = sbSeen('+v') ? v + 0.045 : v - 0.045;
        enLn(agP(u - 0.1, f, z0 + 2.6), agP(u + 0.1, f, z0 + 2.6), '#3f6fd9', 0.8);   // fascia del marchio
        enLn(agP(u - 0.12, f, z0 + 0.2), agP(u + 0.12, f, z0 + 0.2), '#aab2ba', 0.4);
        const l = agP(u - 0.08, v, z1 + 0.6); c.fillStyle = (Math.sin(animT * 2.4 + seed) > 0.3) ? '#ff3b30' : '#8a2a24'; c.beginPath(); c.arc(l[0], l[1], 0.6, 0, Math.PI * 2); c.fill();
        enLn(agP(u - 0.1, v, z1), agP(u - 0.1, v, z1 + 2.5), '#6b7077', 0.35);   // anemometro
      }
    };
    if (sbSeen('+u')) { tower(); nacelle(); blades(); }
    else { blades(); tower(); nacelle(); }
  } });
  // cabine dei trasformatori ai piedi delle torri
  const kiosk = (u, v) => ({ box: [u - 0.06, v - 0.05, u + 0.06, v + 0.05], h: 5, col: hflat('#7d8a80', '#5f6b62', '#93a096'), doors: [
    { face: '+v', a: u - 0.04, b: u + 0.04, z0: 0.5, z1: 4, color: '#5f6b62' }, { face: '-v', a: u - 0.04, b: u + 0.04, z0: 0.5, z1: 4, color: '#5f6b62' },
    { face: '+u', a: v - 0.03, b: v + 0.03, z0: 2, z1: 4, color: '#4c5750' }, { face: '-u', a: v - 0.03, b: v + 0.03, z0: 2, z1: 4, color: '#4c5750' }], after(bx, top) {
    if (DETAIL) for (const f of ['+v', '-v']) if (sbSeen(f)) enDanger(agP(u, f === '+v' ? v + 0.05 : v - 0.05, 3), 0.45);
  } });
  drawParts2(c, ax, ay, base, r, [
    turbine(0.5, 0.85, 0), turbine(1.5, 0.85, 1.7),
    kiosk(0.62, 1.16), kiosk(1.62, 1.16),
    // edificio di controllo davanti: intonaco chiaro, tetto piano, porta, finestre e l'insegna col fulmine
    { box: [0.8, 1.54, 1.2, 1.84], h: 9, col: hflat('#ece8dc', '#c9c4b6', '#9aa3ad'), doors: [
      { face: '+v', a: 0.88, b: 0.98, z0: 0, z1: 6.5, color: '#4a4f5a' }, ...agWins('+v', [1.03], 3, 6.5, 0.12), ...agWins('-v', [0.86, 1.04], 3, 6.5, 0.1),
      ...agWins('+u', [1.6, 1.72], 3, 6.5, 0.08), ...agWins('-u', [1.6, 1.72], 3, 6.5, 0.08),
      { face: '+v', a: 0.8, b: 1.2, z0: 7.2, z1: 8.6, color: '#3f6fd9' }, { face: '-v', a: 0.8, b: 1.2, z0: 7.2, z1: 8.6, color: '#3f6fd9' }], after(bx, top) {
      agFlatRoof([0.8, 1.54, 1.2, 1.84], top);
      if (DETAIL) for (const f of ['+v', '-v']) if (sbSeen(f)) enBolt((du, dz) => agP(1.0 + du * 0.014, f === '+v' ? 1.84 : 1.54, 7.9 + dz * 0.22), 1, '#ffffff');
    } },
    { box: [1.06, 1.38, 1.1, 1.42], h: 13, col: AGC.dark, after() {   // antenna sul piazzale
      if (DETAIL) { const p = agP(1.08, 1.4, 13); c.fillStyle = '#d6dbe0'; c.beginPath(); c.ellipse(p[0], p[1], 1.4, 0.8, -0.4, 0, Math.PI * 2); c.fill(); } } },
    agVehicle('van', 1.42, 1.66, true, '#f2f2ee'),
  ]);
}

// ============ Carbonaia 1x1 ============
// la carbonaia vera: cumulo di legna coperto di terra a cupola con gli sfiatatoi che fumano e la scaletta, un forno di
// ferro con il coperchio e il camino, la catasta di legna, i sacchi di carbone sul bancale, la pala nella terra
function drawCharcoalKiln(c, x, y, base, r) {
  withRotSize(1, () => {
    agSet(c, x, y, base, r);
    groundRect(c, x, y, base, [0.04, 0.04, 0.96, 0.96], r, '#8a7a5a');
    groundPoly(c, x, y, base, r, ellipsePts(0.36, 0.42, 0.33, 0.31, 18, 0.05), '#5a5048');   // cenere intorno al cumulo
    if (DETAIL) groundPoly(c, x, y, base, r, ellipsePts(0.8, 0.82, 0.08, 0.06, 10, 0.1), '#3a3632');
    drawParts2(c, x, y, base, r, [
      // cumulo di terra a cupola
      { box: [0.1, 0.16, 0.62, 0.68], h: 13, draw() {
        enHeap(0.36, 0.42, 0.25, 0.24, 12, '#6b5537', [[1, 0], [0.95, 0.3], [0.8, 0.58], [0.55, 0.82], [0.25, 0.96], [0, 1]], 0, 16, 0.05);
        if (DETAIL) {
          for (let i = 0; i < 9; i++) {   // zolle d'erba secca e macchie bruciate
            const t = i * 0.7, f = 0.3 + (i % 3) * 0.22, u = 0.36 + Math.cos(t) * 0.22 * (1 - f * 0.6), v = 0.42 + Math.sin(t) * 0.2 * (1 - f * 0.6), p = agP(u, v, 12 * f);
            c.fillStyle = i % 2 ? 'rgba(40,30,20,0.45)' : 'rgba(140,150,80,0.5)'; c.beginPath(); c.ellipse(p[0], p[1], 1.4, 0.7, 0, 0, Math.PI * 2); c.fill();
          }
          for (let i = 0; i < 5; i++) {   // sfiatatoi davanti (bocca scura con la brace)
            const t = Math.PI * (0.15 + i * 0.17);
            const p = agP(0.36 + Math.cos(t + (r & 3) * Math.PI / 2) * 0.2, 0.42 + Math.sin(t + (r & 3) * Math.PI / 2) * 0.19, 4);
            c.fillStyle = '#1e1a16'; c.beginPath(); c.ellipse(p[0], p[1], 0.9, 0.6, 0, 0, Math.PI * 2); c.fill();
            if (i % 2 === 0) { c.fillStyle = 'rgba(255,140,40,' + (0.5 + 0.4 * Math.sin(animT * 4 + i)).toFixed(2) + ')'; c.beginPath(); c.arc(p[0], p[1] + 0.1, 0.45, 0, Math.PI * 2); c.fill(); animSeen = true; }
          }
        }
        const top = agP(0.36, 0.42, 12.5); c.fillStyle = '#2b241c'; c.beginPath(); c.ellipse(top[0], top[1], 1.6, 0.8, 0, 0, Math.PI * 2); c.fill();
        agSmoke(top[0], top[1] - 0.5, 0.2, false);
        // scaletta di legno appoggiata
        const s0 = agP(0.62, 0.36, 0), s1 = agP(0.44, 0.4, 10.5), s2 = agP(0.62, 0.48, 0), s3 = agP(0.44, 0.48, 10.5);
        enLn(s0, s1, '#8a6a3c', 0.6); enLn(s2, s3, '#8a6a3c', 0.6);
        if (DETAIL) for (let k = 1; k < 6; k++) { const f = k / 6; enLn([s0[0] + (s1[0] - s0[0]) * f, s0[1] + (s1[1] - s0[1]) * f], [s2[0] + (s3[0] - s2[0]) * f, s2[1] + (s3[1] - s2[1]) * f], '#b08a5a', 0.45); }
      } },
      // forno di ferro: cilindro scuro con il coperchio a cono e il camino che fuma
      { group: [
        { box: [0.66, 0.08, 0.92, 0.34], h: 8, cyl: true, col: { l: '#5b6068', r: '#3f444b', t: '#4a4f57', band: [0.3, 0.75], bandColor: '#2b2f35' } },
        { box: [0.66, 0.08, 0.92, 0.34], h: 0.1, z: 8, draw() { agCone([0.66, 0.08, 0.92, 0.34], SB_B + 8 / STEP, '#4a4f57', 3.5); } },
        { box: [0.77, 0.19, 0.81, 0.23], h: 6, z: 10, cyl: true, col: { l: '#3a3f47', r: '#2b2f35', t: '#1e2126', hollow: '#111' }, after() { agSmoke(...agP(0.79, 0.21, 16.5), 0.5, false); } },
      ] },
      // catasta di legna e sacchi di carbone sul bancale
      woodLogPile(0.66, 0.42, 0.94, 0.62, 2, false, 1.25),
      agPallet(0.3, 0.84, 'sacks', '#2b2b30', 3.5),
      agPallet(0.5, 0.84, 'sacks', '#e8e4d8', 3.5),
      { box: [0.7, 0.72, 0.9, 0.9], h: 4, draw() {   // carriola con il carbone
        const P = (u, v, z) => agP(u, v, z);
        sbFill(c, [P(0.72, 0.76, 2), P(0.86, 0.76, 2), P(0.84, 0.86, 3.6), P(0.74, 0.86, 3.6)], '#3f6fd9');
        sbFill(c, [P(0.74, 0.78, 3.4), P(0.84, 0.78, 3.4), P(0.83, 0.85, 4.2), P(0.75, 0.85, 4.2)], '#1e1e22');
        enLn(P(0.72, 0.78, 2.4), P(0.7, 0.9, 1.8), '#8a6a3c', 0.6); enLn(P(0.86, 0.78, 2.4), P(0.88, 0.9, 1.8), '#8a6a3c', 0.6);
        const w = P(0.79, 0.72, 0.8); c.fillStyle = '#2b2b30'; c.beginPath(); c.arc(w[0], w[1], 1.0, 0, Math.PI * 2); c.fill();
      } },
    ]);
  });
}

// ============ Sottostazione 1x1 ============
// piazzale di ghiaia recintato: portale d'acciaio a traliccio dietro (ci arriva l'alta tensione), trasformatore grande
// con i radiatori e gli isolatori collegati al portale, interruttori su cavalletti, casetta di controllo di mattoni
const SUB_TOP = [0.66, 0.2, 17];   // punto del portale dove arrivano i fili del traliccio (non girato)
function substationTop(b, elev) {
  const q = withRotSize(1, () => rotUV(SUB_TOP[0], SUB_TOP[1], b.rot || 0));
  return iso(b.ax, b.ay, q[0], q[1], elev + SUB_TOP[2] / STEP);
}
function drawSubstation(c, x, y, base, r) {
  withRotSize(1, () => {
    agSet(c, x, y, base, r);
    groundRect(c, x, y, base, [0.02, 0.02, 0.98, 0.98], r, '#b9b6ae');
    groundRect(c, x, y, base, [0.4, 0.74, 0.6, 0.98], r, '#a3a39b');
    if (DETAIL) for (let i = 0; i < 30; i++) { const u = 0.06 + ((i * 0.618) % 1) * 0.88, v = 0.06 + ((i * 0.377 + 0.1) % 1) * 0.88, q = rotUV(u, v, r), p = iso(x, y, q[0], q[1], base); c.fillStyle = i % 2 ? '#9a978f' : '#d0cdc5'; c.fillRect(p[0], p[1], 0.6, 0.4); }
    const F = enFence([[[0, 0], [1, 0]], [[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 1], [0.4, 1]], [[0.6, 1], [1, 1]]], 1, 5);
    F.back();
    const steel = hflat('#9aa0a8', '#7a8088', '#b8bec6');
    const lattice = (u, v, h) => ({ box: [u - 0.025, v - 0.025, u + 0.025, v + 0.025], h, draw() {   // palo a traliccio
      const a = agP(u - 0.02, v, 0), b = agP(u + 0.02, v, 0), d = agP(u + 0.015, v, h), e = agP(u - 0.015, v, h);
      enLn(a, e, '#6b7077', 0.7); enLn(b, d, '#8a9098', 0.7);
      if (DETAIL) for (let z = 0; z < h - 2; z += 3) { enLn(agP(u - 0.02, v, z), agP(u + 0.02, v, z + 3), '#7a8088', 0.35); enLn(agP(u + 0.02, v, z), agP(u - 0.02, v, z + 3), '#7a8088', 0.35); }
    } });
    const breaker = (u, v) => ({ group: [
      { box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 4, col: steel },
      { box: [u - 0.014, v - 0.014, u + 0.014, v + 0.014], h: 4, z: 4, cyl: true, col: { l: '#b5643a', r: '#8f4a2a', t: '#d6d9dc' }, after() {
        if (!DETAIL) return; const p = agP(u, v, 4), q = agP(u, v, 8);
        for (let f = 0.2; f < 0.95; f += 0.25) { const yy = p[1] + (q[1] - p[1]) * f; c.fillStyle = '#c97a4e'; c.beginPath(); c.ellipse(p[0], yy, 1.0, 0.5, 0, 0, Math.PI * 2); c.fill(); }
      } },
    ] });
    drawParts2(c, x, y, base, r, [
      // portale: due pali a traliccio con la traversa e gli isolatori appesi
      { group: [lattice(0.48, 0.2, 18), lattice(0.86, 0.2, 18), { box: [0.46, 0.18, 0.88, 0.22], h: 1.4, z: 17, col: steel, after() {
        if (!DETAIL) return;
        for (const u of [0.58, 0.66, 0.76]) { const p = agP(u, 0.2, 17), q = agP(u, 0.2, 14); enLn(p, q, '#b5643a', 1.0); for (let f = 0.25; f < 1; f += 0.3) { const yy = p[1] + (q[1] - p[1]) * f; c.fillStyle = '#c97a4e'; c.beginPath(); c.ellipse(p[0], yy, 0.8, 0.4, 0, 0, Math.PI * 2); c.fill(); } }
      } }] },
      // trasformatore grande
      enTransformer([0.44, 0.34, 0.86, 0.6], 8),
      breaker(0.56, 0.78), breaker(0.7, 0.78), breaker(0.84, 0.78),
      // casetta di controllo di mattoni con la porta, le finestre e il cartello
      { box: [0.08, 0.1, 0.34, 0.54], h: 11, col: { l: '#c26a4a', r: '#9a5238', t: '#6f747b' }, doors: [
        { face: '+v', a: 0.14, b: 0.26, z0: 0, z1: 7.5, color: '#5b6068' }, ...agWins('+u', [0.16, 0.36], 4, 8, 0.1), ...agWins('-u', [0.16, 0.36], 4, 8, 0.1), ...agWins('-v', [0.15], 4, 8, 0.1)], after(bx, top) {
        agFlatRoof([0.08, 0.1, 0.34, 0.54], top);
        if (DETAIL && sbSeen('+v')) enDanger(agP(0.3, 0.54, 6), 0.55);
        if (DETAIL) { const p = agP(0.2, 0.3, 11); enLn(p, [p[0], p[1] - 5], '#5b6068', 0.5); }   // antenna
      } },
      { box: [0.1, 0.66, 0.3, 0.8], h: 5, col: hflat('#d6d9dc', '#b4b9be', '#e4e6e8'), doors: [   // armadio dei quadri
        { face: '+v', a: 0.12, b: 0.19, z0: 0.5, z1: 4.5, color: '#b4b9be' }, { face: '+v', a: 0.21, b: 0.28, z0: 0.5, z1: 4.5, color: '#b4b9be' }, { face: '-v', a: 0.12, b: 0.28, z0: 0.5, z1: 4.5, color: '#b4b9be' }] },
    ]);
    // fili: dagli isolatori del trasformatore al portale e agli interruttori (sopra i pezzi)
    if (DETAIL) {
      c.strokeStyle = 'rgba(40,42,48,0.85)'; c.lineWidth = 0.4;
      [[0.58, 0.67], [0.66, 0.74], [0.76, 0.81]].forEach(([gu, tu]) => {
        const a = agP(gu, 0.2, 14), b = agP(tu, 0.47, 13.5); c.beginPath(); c.moveTo(...a); c.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2, ...b); c.stroke();
      });
      [[0.67, 0.56], [0.74, 0.7], [0.81, 0.84]].forEach(([tu, bu]) => { const a = agP(tu, 0.47, 12), b = agP(bu, 0.78, 8); c.beginPath(); c.moveTo(...a); c.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2, ...b); c.stroke(); });
    }
    F.front();
    if (DETAIL) { const q = rotUV(0.8, 1, r); enDanger(iso(x, y, q[0], q[1], base + 3.5 / STEP), 0.6); }
  });
}

// ============ Energie nuove (0.54.0, 23/12, l'utente: "metti anche energie nuove") ============
// Centrale idroelettrica 3x2 in riva a un fiume o a un lago (il retro sull'acqua, come il porto): fa più corrente in
// primavera (neve che si scioglie) e meno d'estate, di più quando piove. Centrale nucleare 4x4: tanta corrente ma
// costa, consuma combustibile ogni minuto, alle case vicine non piace e si può guastare (ferma e da riparare): con
// tutti i tecnici e una caserma dei pompieri vicina i guasti sono rari.
const HYDRO = { season: [1.3, 0.7, 1.0, 0.85], rain: 0.2 };
function hydroMul() { const k = wxKind(); return HYDRO.season[seasonIdx()] + ((k === 'rain' || k === 'storm') ? HYDRO.rain * wxK() : 0); }
const NUCLEAR = { happyR: 12, happy: -6, fearR: 18, fear: -14, every: 60, risk: 0.015, riskNoFire: 0.06, riskFew: 0.2, down: 180, repair: 8000, fuel: 60 };
function nuclearFireCover(b) { return typeof svcNearest === 'function' && !!svcNearest('fire', b); }
function nuclearRisk(b) { return staffOf(b) < 1 ? NUCLEAR.riskFew : nuclearFireCover(b) ? NUCLEAR.risk : NUCLEAR.riskNoFire; }
// da updatePower (economy.js): combustibile, controlli e guasti; restituisce false se è ferma
function nuclearTick(b, dt) {
  if (!(b.workers > 0)) return true;
  b.nfuel = (b.nfuel || 0) + NUCLEAR.fuel / 60 * dt;
  if (b.nfuel >= 20) { const c = Math.round(b.nfuel); b.nfuel -= c; game.money -= c; noteMoney('nuclear', -c); }
  if (b.nfault > 0) {
    b.nfault -= dt;
    if (b.nfault <= 0) { delete b.nfault; if (typeof toast === 'function') toast(TR('{b} riparata: produce di nuovo corrente.', { b: buildingName(b) }), null, 'ok'); }
    return false;
  }
  b.ncheck = (b.ncheck || 0) + dt;
  if (b.ncheck >= NUCLEAR.every) {
    b.ncheck = 0;
    if (Math.random() < nuclearRisk(b)) {
      b.nfault = NUCLEAR.down; game.money -= NUCLEAR.repair; noteMoney('nuclear', -NUCLEAR.repair);
      if (typeof toast === 'function') toast(TR('Guasto alla {b}: resta ferma per {s} s e la riparazione costa {m}. Con tutti i tecnici e una caserma dei pompieri vicina succede molto meno.', { b: buildingName(b), s: NUCLEAR.down, m: money(NUCLEAR.repair) }), 7000);
      return false;
    }
  }
  return true;
}
// felicità delle case vicine (city.js): la centrale nucleare non piace, e ancora meno quando è guasta
function nuclearHappy(h, list) {
  let v = 0;
  for (const n of list) { const d = distHome(n, h); if (n.nfault > 0 && d <= NUCLEAR.fearR) v = Math.min(v, NUCLEAR.fear); else if (d <= NUCLEAR.happyR) v = Math.min(v, NUCLEAR.happy); }
  return v;
}
// pannello (panel.js): quanto rende l'acqua e come sta la centrale nucleare
function energyPlantSection(box, b) {
  if (b.kind === 'hydroPlant') box.appendChild(liveText('div', 'pnote', () => TR('Acqua del fiume: {p}% (primavera di più, estate di meno, con la pioggia sale).', { p: Math.round(hydroMul() * 100) })));
  if (b.kind !== 'nuclearPlant') return;
  box.appendChild(liveText('div', 'pnote', () => b.nfault > 0 ? TR('⚠ Guasta: ferma ancora {s} s.', { s: Math.ceil(b.nfault) }) : TR('Combustibile: {m} al minuto.', { m: money(NUCLEAR.fuel) })));
  box.appendChild(liveText('div', 'pnote', () => {
    const r = nuclearRisk(b), lv = r <= NUCLEAR.risk ? TR('basso') : r <= NUCLEAR.riskNoFire ? TR('medio') : TR('alto');
    return TR('Rischio di guasto: {l}', { l: lv }) + (nuclearFireCover(b) ? '' : ' · ' + TR('nessuna caserma dei pompieri vicina')) + (staffOf(b) < 1 ? ' · ' + TR('mancano tecnici') : '');
  }));
  box.appendChild(el('div', 'pnote', TR('Alle case entro {n} tile non piace.', { n: NUCLEAR.happyR })));
}

// ---------- Disegno: centrale idroelettrica 3x2 (retro -v sull'acqua) ----------
// dietro la diga con le paratoie e le gru delle griglie, le condotte forzate che scendono nella sala macchine, a destra
// il canale di scarico con l'acqua che schiuma e torna nel fiume; davanti trasformatori, portale dell'alta tensione,
// parcheggio
function drawHydroPlant(c, ax, ay, base, r) { withRotRect(3, 2, () => drawHydroPlant1(c, ax, ay, base, r)); }
function drawHydroPlant1(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#aeaaa0');
  groundRect(c, ax, ay, base, [0.06, 1.5, 1.5, 1.95], r, '#7d8187');   // parcheggio
  // canale di scarico: acqua che scorre verso il fiume dietro, con la schiuma
  const CH = [2.32, 0.0, 2.9, 1.42];
  groundRect(c, ax, ay, base, CH, r, '#2f6f9e');
  if (DETAIL) {
    for (let k = 0; k < 9; k++) {
      const f = (animT * 0.32 + k / 9) % 1, v = CH[3] - 0.08 - f * (CH[3] - 0.1), w = 0.06 + 0.1 * Math.sin(k * 2.3 + 1);
      groundLine(c, ax, ay, base, r, [[2.38 + (k % 3) * 0.17, v], [2.38 + (k % 3) * 0.17 + w, v - 0.06]], 'rgba(235,245,250,' + (0.75 * (1 - f)).toFixed(2) + ')', 1.1);
    }
    groundLine(c, ax, ay, base, r, [[CH[0], 1.2], [CH[2], 1.2]], '#e8f4fa', 1.4);   // dove esce dalla sala: acqua bianca
    for (const u of [0.42, 0.78, 1.14]) groundLine(c, ax, ay, base, r, [[u, 1.56], [u, 1.92]], '#e8e8e8', 0.5);
    animSeen = true;
  }
  const DAM = [0.04, 0.04, 2.28, 0.3], PH = [0.18, 0.62, 2.22, 1.36], CON = hflat('#cfcac0', '#b2ada3', '#d9d5cc');
  drawParts2(c, ax, ay, base, r, [
    // diga con le paratoie sul lato dell'acqua, il camminamento e la ringhiera
    { box: DAM, h: 15, col: CON, doors: [0.5, 1.15, 1.8].map(u => ({ face: '-v', a: u - 0.2, b: u + 0.2, z0: 1, z1: 11, color: '#3a3f47', paint(c2, P, q) { sbFill(c2, q, '#2f343b'); for (let k = 1; k < 8; k++) aline(c2, P(k / 8, 0), P(k / 8, 1), '#6b7077', 0.5); aline(c2, P(0, 0.35), P(1, 0.35), '#6b7077', 0.6); } })), after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b2] = agFaceSpan(f, DAM); for (let z = 3; z < 15; z += 3) aline(R_C, agFacePt(f, DAM, a, z), agFacePt(f, DAM, b2, z), '#000000', 0.08); }
      enLn(agP(0.06, 0.06, 17), agP(2.26, 0.06, 17), '#6a7078', 0.6); enLn(agP(0.06, 0.28, 17), agP(2.26, 0.28, 17), '#6a7078', 0.6);
    } },
    // casette delle paratoie sulla diga (con il verricello)
    ...[0.5, 1.15, 1.8].map(u => ({ box: [u - 0.12, 0.08, u + 0.12, 0.26], h: 6, z: 15, col: hflat('#e8c23a', '#c9a42a', '#f0d466'), doors: [{ face: '+v', a: u - 0.04, b: u + 0.04, z0: 0, z1: 4, color: '#5b6068' }] })),
    // condotte forzate dalla diga alla sala macchine
    ...[0.62, 1.2, 1.78].map(u => ({ box: [u - 0.08, 0.3, u + 0.08, 0.62], h: 9, col: hflat('#5f7a6a', '#4b6355', '#6f8c7a'), after(bx, top) {
      if (!DETAIL) return; for (const v of [0.4, 0.52]) { enLn(agP(u - 0.08, v, 0), agP(u - 0.08, v, 9), '#3d5045', 0.6); if (sbSeen('+u')) enLn(agP(u + 0.08, v, 0), agP(u + 0.08, v, 9), '#3d5045', 0.6); }
    } })),
    // sala macchine: vetrate alte, fascia blu con la goccia e il fulmine, tetto con i lucernari
    { box: PH, h: 19, col: hflat('#e6e1d6', '#c9c4b8', '#dcd7cc'), doors: [
      ...agWins('+v', [0.3, 0.62, 0.94, 1.26, 1.58, 1.9], 3, 13, 0.2), ...agWins('-v', [0.3, 0.62, 0.94, 1.26, 1.58, 1.9], 6, 13, 0.2),
      ...agWins('+u', [0.75, 1.0], 3, 13, 0.16), ...agWins('-u', [0.75, 1.0], 3, 13, 0.16),
      { face: '+v', a: 1.06, b: 1.34, z0: 0, z1: 8, color: '#6b7077' },
    ], after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b2] = agFaceSpan(f, PH); trRect(f, PH, a, b2, 14.5, 16.5, '#2f78d8'); }
      if (sbSeen('+v')) {   // goccia e fulmine sulla fascia
        const m = agFacePt('+v', PH, 1.2, 15.5);
        R_C.fillStyle = '#ffffff'; R_C.beginPath(); R_C.arc(m[0] - 2, m[1] + 0.3, 0.8, 0, Math.PI * 2); R_C.moveTo(m[0] - 2.8, m[1] + 0.1); R_C.lineTo(m[0] - 2, m[1] - 1.1); R_C.lineTo(m[0] - 1.2, m[1] + 0.1); R_C.fill();
        enBolt((du, dz) => agFacePt('+v', PH, 1.26 + du * 0.02, 15.5 + dz * 0.3), 1, '#ffd34d');
      }
      agFlatRoof(PH, top, '#8d939a');
      for (const u of [0.5, 1.2, 1.9]) agSkylight(u - 0.2, 0.76, u + 0.2, 1.2, top);
    } },
    // muretti del canale
    { box: [2.28, 0.3, 2.32, 1.42], h: 2.5, col: CON }, { box: [2.9, 0.0, 2.95, 1.42], h: 2.5, col: CON },
    // trasformatori e portale dell'alta tensione
    enTransformer([1.62, 1.5, 1.92, 1.74], 8), enTransformer([1.62, 1.76, 1.92, 1.95], 7),
    { box: [2.1, 1.52, 2.88, 1.9], h: 18, draw() {
      for (const u of [2.14, 2.84]) for (const v of [1.56, 1.86]) enLn(agP(u, v, 0), agP(u, v, 18), '#7a8088', 0.9);
      enLn(agP(2.14, 1.56, 17), agP(2.84, 1.56, 17), '#7a8088', 0.9); enLn(agP(2.14, 1.86, 17), agP(2.84, 1.86, 17), '#7a8088', 0.9);
      if (DETAIL) for (const u of [2.3, 2.49, 2.68]) { const p = agP(u, 1.71, 17); R_C.fillStyle = '#b5643a'; R_C.fillRect(p[0] - 0.5, p[1], 1, 2.6); enLn(agP(u, 1.56, 17), agP(u, 1.86, 17), '#7a8088', 0.5); }
    } },
    agVehicle('car', 0.25, 1.73, true), agVehicle('car', 0.6, 1.73, true, '#d94141'),
    agLamp(1.5, 1.95, 13), agLamp(0.06, 0.6, 13),
  ]);
}

// ---------- Disegno: centrale nucleare 4x4 ----------
// dietro le due grandi torri di raffreddamento col vapore; in mezzo la sala turbine e l'edificio del reattore (cilindro
// con la cupola); davanti a destra i trasformatori, a sinistra la palazzina di controllo, il parcheggio, la portineria
// con la sbarra e la recinzione
function drawNuclearPlant(c, ax, ay, base, r) { withRotSize(4, () => drawNuclearPlant1(c, ax, ay, base, r)); }
function drawNuclearPlant1(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 3.96, 3.96], r, '#b0ada5');
  groundRect(c, ax, ay, base, [0.08, 3.36, 1.6, 3.94], r, '#7d8187');   // parcheggio
  groundRect(c, ax, ay, base, [1.7, 3.1, 2.15, 3.98], r, '#7d8187');    // strada d'entrata
  if (DETAIL) {
    for (const u of [0.38, 0.68, 0.98, 1.28]) groundLine(c, ax, ay, base, r, [[u, 3.42], [u, 3.9]], '#e8e8e8', 0.5);
    groundLine(c, ax, ay, base, r, [[1.92, 3.12], [1.92, 3.96]], '#e8e8e8', 0.4);
  }
  const F = enFence([[[0.04, 0.04], [3.96, 0.04]], [[0.04, 0.04], [0.04, 3.96]], [[3.96, 0.04], [3.96, 3.96]], [[0.04, 3.96], [1.66, 3.96]], [[2.2, 3.96], [3.96, 3.96]]], 4, 5);
  F.back();
  const TH = [0.2, 1.75, 2.1, 2.95], RX = [2.45, 1.75, 3.75, 3.05], CT = [0.25, 3.0, 1.45, 3.3], CB = hflat('#dcd8cf', '#bfbab0', '#cfcbc2');
  drawParts2(c, ax, ay, base, r, [
    enCoolingTower([0.08, 0.06, 1.78, 1.66], 64, 0),
    enCoolingTower([2.08, 0.06, 3.78, 1.66], 64, 0.45),
    // sala turbine: lunga, fascia blu, finestre a nastro, tetto con i lucernari
    { box: TH, h: 24, col: hflat('#e4e0d6', '#c6c1b5', '#d6d2c8'), doors: [
      ...agWins('+v', [0.35, 0.75, 1.15, 1.55], 13, 19, 0.3), ...agWins('-v', [0.35, 0.75, 1.15, 1.55], 13, 19, 0.3),
      ...agWins('+u', [1.95, 2.35, 2.65], 13, 19, 0.2), ...agWins('-u', [1.95, 2.35, 2.65], 13, 19, 0.2),
      { face: '+v', a: 0.9, b: 1.3, z0: 0, z1: 10, color: '#6b7077' },
    ], after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b2] = agFaceSpan(f, TH); trRect(f, TH, a, b2, 20.5, 22.5, '#2f78d8'); }
      agRollerLines('+v', TH, 0.9, 1.3, 0, 10);
      agFlatRoof(TH, top, '#8d939a'); for (const u of [0.55, 1.15, 1.75]) agSkylight(u - 0.2, 1.95, u + 0.2, 2.75, top);
    } },
    // edificio del reattore: cilindro bianco con la fascia, la cupola e le aperture
    { box: RX, h: 30, cyl: true, col: { l: '#f1efe9', r: '#cfcbc2', t: '#e6e3dc', band: [0.12, 0.16], bandColor: '#9aa1a9' }, after(bx, top) {
      agDome(RX, top, '#e4e1da', 8);
      if (!DETAIL) return;
      const cu = (RX[0] + RX[2]) / 2, cv = (RX[1] + RX[3]) / 2, rr = (RX[2] - RX[0]) / 2 * TW * 0.7071, p = agP(cu, cv, 22), q = agP(cu, cv, 6);
      R_C.fillStyle = '#3a3f47'; R_C.fillRect(q[0] - 2.2, q[1] - 7, 4.4, 7);   // porta del reattore (verso lo schermo)
      R_C.fillStyle = '#ffd34d'; R_C.beginPath(); R_C.arc(p[0], p[1] + 2, 3.2, 0, Math.PI * 2); R_C.fill();   // simbolo giallo
      R_C.fillStyle = '#2b2b30';
      for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 3; R_C.beginPath(); R_C.moveTo(p[0], p[1] + 2); R_C.arc(p[0], p[1] + 2, 2.8, a - 0.5, a + 0.5); R_C.closePath(); R_C.fill(); }
      R_C.fillStyle = '#ffd34d'; R_C.beginPath(); R_C.arc(p[0], p[1] + 2, 0.9, 0, Math.PI * 2); R_C.fill(); R_C.fillStyle = '#2b2b30'; R_C.beginPath(); R_C.arc(p[0], p[1] + 2, 0.55, 0, Math.PI * 2); R_C.fill();
      R_C.strokeStyle = 'rgba(0,0,0,0.12)'; R_C.lineWidth = 0.5; for (let z = 8; z < 30; z += 7) { const s = agP(cu, cv, z); R_C.beginPath(); R_C.ellipse(s[0], s[1], rr, rr * TH / TW, 0, 0, Math.PI); R_C.stroke(); }
    } },
    // palazzina di controllo
    { box: CT, h: 12, col: CB, doors: [...agWins('+v', [0.35, 0.6, 0.85, 1.1], 4, 9, 0.16), ...agWins('-v', [0.35, 0.6, 0.85, 1.1], 4, 9, 0.16), { face: '+u', a: 3.08, b: 3.22, z0: 0, z1: 7, color: '#6b7077' }], after(bx, top) { agFlatRoof(CT, top, '#9aa1a9'); if (DETAIL) for (const f of ['+v', '-v']) if (sbSeen(f)) trRect(f, CT, CT[0], CT[2], 10, 11, '#2f78d8'); } },
    // trasformatori e linea
    enTransformer([2.5, 3.2, 2.85, 3.5], 9), enTransformer([3.1, 3.2, 3.45, 3.5], 9),
    { box: [2.45, 3.6, 3.6, 3.85], h: 20, draw() {
      for (const u of [2.5, 3.55]) for (const v of [3.64, 3.82]) enLn(agP(u, v, 0), agP(u, v, 20), '#7a8088', 0.9);
      enLn(agP(2.5, 3.64, 19), agP(3.55, 3.64, 19), '#7a8088', 0.9); enLn(agP(2.5, 3.82, 19), agP(3.55, 3.82, 19), '#7a8088', 0.9);
      if (DETAIL) for (const u of [2.8, 3.02, 3.25]) { const p = agP(u, 3.73, 19); R_C.fillStyle = '#b5643a'; R_C.fillRect(p[0] - 0.5, p[1], 1, 2.6); }
    } },
    // portineria con la sbarra e il cartello
    { box: [2.22, 3.62, 2.42, 3.86], h: 7, col: CB, doors: [{ face: '-u', a: 3.66, b: 3.82, z0: 3, z1: 5.5, color: '#9fd3e8' }, { face: '+v', a: 2.26, b: 2.38, z0: 3, z1: 5.5, color: '#9fd3e8' }], after(bx, top) { agFlatRoof([2.22, 3.62, 2.42, 3.86], top, '#6b7077'); } },
    { box: [1.72, 3.7, 2.2, 3.74], h: 3.4, draw() { enLn(agP(2.2, 3.72, 3), agP(1.74, 3.72, 3), '#e04848', 1.1); if (DETAIL) for (const u of [1.84, 2.02]) enLn(agP(u, 3.72, 3), agP(u + 0.08, 3.72, 3), '#ffffff', 1.1); } },
    { box: [1.6, 3.9, 1.66, 3.94], h: 6, col: AGC.dark, after() { if (DETAIL) enDanger(agP(1.63, 3.94, 6.5), 0.9); } },
    agVehicle('car', 0.53, 3.66, true), agVehicle('car', 0.83, 3.66, true, '#3f6fd9'), agVehicle('car', 1.13, 3.66, true, '#f2f2ee'),
    agLamp(1.66, 3.3, 14), agLamp(0.08, 3.3, 14), agLamp(3.9, 3.0, 14),
  ]);
  F.front();
}
