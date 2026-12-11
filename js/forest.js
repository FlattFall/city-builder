// ---------- Azienda forestale: taglio degli alberi e ricrescita (richiesta dell'utente) ----------
// Quando l'azienda lavora, ogni tanto un boscaiolo taglia un albero nella sua zona: l'albero si piega e
// cade, resta il ceppo con il tronco a terra, poi ricresce un alberello che diventa grande. È solo
// grafica: il tile resta bosco e conta per la produzione (più bosco nella zona = più legno, `forestRatio`).
// I tagli non si salvano (dopo un caricamento gli alberi sono tutti in piedi).
const FOREST_CUT = { every: 6, fall: 7, stump: 22, grow: 40, maxActive: 2, maxRatio: 1.5 };

function forestCuts() {
  if (!game.treeCuts || game.treeCuts.map !== game.map) { game.treeCuts = new Map(); game.treeCuts.map = game.map; game.forestT = 0; }
  return game.treeCuts;
}
// produzione dell'azienda in base agli alberi nella zona: 100% con L.trees tile di bosco, fino a +50% con più bosco
function forestRatio(b, L) { return Math.min(FOREST_CUT.maxRatio, (b.trees || 0) / L.trees); }

// Chiamata da updateLivestock mentre l'azienda lavora
function forestTick(b, L, dt, working) {
  const cuts = forestCuts();
  if (!working) return;
  b.cutTimer = (b.cutTimer || FOREST_CUT.every * Math.random()) - dt;
  if (b.cutTimer > 0) return;
  b.cutTimer = FOREST_CUT.every * (0.7 + Math.random() * 0.6);
  let active = 0;
  for (const c of cuts.values()) if (c.by === b.id && game.forestT - c.t0 < FOREST_CUT.fall + FOREST_CUT.stump) active++;
  if (active >= FOREST_CUT.maxActive) return;
  const d = BUILDINGS[b.kind], R = L.radius, cand = [];
  for (let y = b.ay - R; y < b.ay + d.h + R; y++) for (let x = b.ax - R; x < b.ax + d.w + R; x++) {
    if (!inMap(x, y) || game.map[y][x].type !== T.FOREST || game.map[y][x].building) continue;
    if (cuts.has(y * game.size + x)) continue;
    cand.push(y * game.size + x);
  }
  if (!cand.length) return;
  cuts.set(cand[Math.floor(Math.random() * cand.length)], { t0: game.forestT, by: b.id });
}
// Stato del taglio di un tile: null = albero normale; { phase: 'fall'|'stump'|'grow', f: 0..1 }
function treeCutState(x, y) {
  const cuts = game.treeCuts;
  if (!cuts || !cuts.size || cuts.map !== game.map) return null;
  const k = y * game.size + x, c = cuts.get(k);
  if (!c) return null;
  const e = (game.forestT || 0) - c.t0, F = FOREST_CUT;
  if (e < F.fall) return { phase: 'fall', f: e / F.fall };
  if (e < F.fall + F.stump) return { phase: 'stump', f: (e - F.fall) / F.stump };
  if (e < F.fall + F.stump + F.grow) return { phase: 'grow', f: (e - F.fall - F.stump) / F.grow };
  cuts.delete(k);
  return null;
}
// per la vista da lontano (farcache): cambia quando cambia la fase
function treeCutSig(x, y) {
  const s = treeCutState(x, y);
  if (!s) return 0;
  return s.phase === 'fall' ? 1 : s.phase === 'stump' ? 2 : 3 + Math.floor(s.f * 4);
}

// Disegno di un tile di bosco con il taglio: (sx, sy) come drawTree.
// 11/12 rifatto (l'utente: "l'animazione del taglialegna fai meglio, c'è ancora quella vecchia": un omino di 5 px
// e l'albero che girava piatto sullo schermo). Adesso, nella fase 'fall' (FOREST_CUT.fall s):
//   0 .. CUT.chop      il boscaiolo (alto come i passanti, di spalle) carica l'ascia sopra la spalla e colpisce il tronco:
//                      a ogni colpo schegge che volano, l'albero trema e la tacca nel tronco si allarga
//   CUT.chop .. fall0  l'albero scricchiola e si inclina piano
//   fall0 .. fall1     cade come in 3D (si piega verso il fondo, lontano da chi guarda) accelerando, rimbalza, polvere e foglie
// nella fase 'stump': il boscaiolo va accanto al tronco a terra e con la motosega toglie i rami (la chioma sparisce tra
// segatura e foglie), taglia il tronco in tre pezzi che poi vengono portati via, e se ne va; resta il ceppo con gli anelli.
const CUT = { chop: 0.6, fall0: 0.68, fall1: 0.84, swing: 0.8, strike: 0.68, limb: 0.32, split: 0.46, gone: 0.6, leave: 0.56 };
const cutEase = t => t * t * (3 - 2 * t);
function drawForestTile(c, sx, sy, x, y) {
  const s = treeCutState(x, y);
  if (!s) { drawTree(c, sx, sy, x, y); return; }
  animSeen = true;
  const ox = Math.round((hash(x, y, 5) - 0.5) * 10), oy = Math.round((hash(x, y, 9) - 0.5) * 4);
  const bx = Math.round(sx) + ox, by = Math.round(sy) + 8 + oy;   // piede dell'albero (come in drawTree)
  const side = hash(x, y, 77) < 0.5 ? 1 : -1;                     // 1: cade verso il fondo a destra, il boscaiolo sta davanti a sinistra
  const G = [side * 0.92, -0.46];                                 // per ogni px di altezza, dove va la cima a terra (verso il fondo)
  const F = [side, -0.5], fl = Math.hypot(F[0], F[1]); F[0] /= fl; F[1] /= fl;   // il boscaiolo guarda il tronco
  const wx = bx - side * 6, wy = by + 3;                          // dove sta mentre taglia
  const big = 0.85 + hash(x, y, 17) * 0.35;                       // grandezza dell'albero (come drawTree)
  const notchY = by - 1.3;
  if (!DETAIL) {                                                  // da lontano: solo albero o ceppo
    if (s.phase === 'fall' && s.f < CUT.fall0) drawTree(c, sx, sy, x, y);
    else if (s.phase === 'grow') cutGrow(c, sx, sy, x, y, bx, by, s.f);
    else cutStump(c, bx, by, big, 0);
    return;
  }
  const T = game.forestT || 0, e = s.f * (s.phase === 'fall' ? FOREST_CUT.fall : FOREST_CUT.stump);
  // albero girato di 'a' (0 dritto, PI/2 a terra) attorno al piede, verso G; wob = tremolio sullo schermo
  const tilted = (a, wob, alpha, crown) => {
    const sn = Math.sin(a), cs = Math.cos(a);
    c.save(); c.globalAlpha = alpha;
    // il disegno dell'albero: x resta x, il vettore "in giù" (0, 1) diventa -(cs * su + sn * G) = (-sn G0 + wob, cs - sn G1)
    // ruota attorno al taglio (cy = altezza del ceppo): sotto il taglio resta il ceppo, quindi si ritaglia via
    const cy = a > 0 || alpha < 1 ? by - 2.2 : by;
    c.translate(bx, cy); c.transform(1, 0, -sn * G[0] + wob * cs, cs - sn * G[1], 0, 0); c.translate(-bx, -cy);
    if (cy !== by) { c.beginPath(); c.rect(bx - 40, cy - 80, 80, 80); c.clip(); }
    if (crown) crown(); else drawTree(c, sx, sy, x, y);
    c.restore();
  };
  if (s.phase === 'fall') {
    const p = s.f;
    if (p < CUT.fall0) {                                          // in piedi: colpi d'ascia, poi lo scricchiolio
      const chopT = Math.min(e, CUT.chop * FOREST_CUT.fall), k = Math.floor(chopT / CUT.swing), ph = (chopT / CUT.swing) % 1;
      const since = p < CUT.chop ? (ph >= CUT.strike ? (ph - CUT.strike) * CUT.swing : (ph + 1 - CUT.strike) * CUT.swing) : 9;
      const hits = Math.min(k + (ph >= CUT.strike ? 1 : 0), 6);
      let a = 0, wob = 0;
      if (p < CUT.chop) wob = Math.sin(since * 40) * Math.exp(-since * 9) * 0.06 * (k > 0 || ph >= CUT.strike ? 1 : 0);
      else { const q = (p - CUT.chop) / (CUT.fall0 - CUT.chop); a = 0.1 * q * q; wob = Math.sin(e * 30) * 0.015; }
      tilted(a, wob, 1);
      cutNotch(c, bx, notchY, side, hits / 6);
      if (p < CUT.chop && since < 0.5) cutChips(c, bx - side * 0.8, notchY, -side, since, k);
      drawLumberjack(c, wx, wy, F, p < CUT.chop ? 'chop' : 'look', p < CUT.chop ? ph : 0, 1);
      return;
    }
    // cade: accelera, tocca terra, rimbalza un poco
    const q = (p - CUT.fall0) / (CUT.fall1 - CUT.fall0);
    let a;
    if (q < 1) a = 0.1 + (Math.PI / 2 - 0.1) * q * q;
    else { const r = (p - CUT.fall1) / (1 - CUT.fall1); a = Math.PI / 2 - Math.abs(Math.sin(r * Math.PI * 2.2)) * 0.12 * Math.exp(-r * 4); }
    cutStump(c, bx, by, big, 1);
    tilted(a, 0, 1);
    if (q >= 1) cutImpact(c, bx, by, G, big, (p - CUT.fall1) * FOREST_CUT.fall);
    drawLumberjack(c, wx - side * Math.min(1, q) * 1.5, wy + Math.min(1, q) * 0.8, F, 'look', 0, 1);
    return;
  }
  if (s.phase === 'stump') {
    const p = s.f;
    cutStump(c, bx, by, big, 1);
    const L = 17 * big;                                            // lunghezza del tronco a terra (px di altezza)
    const at = d => [bx + G[0] * d, by + G[1] * d];                // punto del tronco a d px dal piede
    if (p < CUT.limb) {                                            // la chioma a terra sparisce mentre si tagliano i rami
      const r = p / CUT.limb;
      cutLog(c, at, 1.2, L * 0.62, big, [], 1);
      tilted(Math.PI / 2, 0, 1 - cutEase(Math.min(1, r * 1.15)), null);
    } else if (p < CUT.gone) {                                     // tronco in pezzi, poi portato via
      const r = Math.max(0, (p - CUT.split) / (CUT.gone - CUT.split));
      const cuts = p < CUT.split ? [Math.min(1, (p - CUT.limb) / (CUT.split - CUT.limb) * 2), Math.min(1, Math.max(0, (p - CUT.limb) / (CUT.split - CUT.limb) * 2 - 1))] : [1, 1];
      cutLog(c, at, 1.2, L * 0.62, big, cuts, 1 - cutEase(r));
    }
    // il boscaiolo: va accanto al tronco, sega, poi se ne va
    const mid = at(L * 0.3), sp = [mid[0] + side * 0.46 * 3.6, mid[1] + 0.92 * 3.6];   // accanto al tronco, dalla parte di chi guarda
    const F2 = [-side, -0.5].map(v => v / Math.hypot(1, 0.5));          // guarda il tronco
    if (p < CUT.leave + 0.1) {
      let pos = sp, pose = 'saw', al = 1, ph = e;
      if (p < 0.05) { const r = cutEase(p / 0.05); pos = [wx + (sp[0] - wx) * r, wy + (sp[1] - wy) * r]; pose = 'walk'; }
      else if (p > CUT.leave) { const r = (p - CUT.leave) / 0.1; pos = [sp[0] + side * r * 6, sp[1] + r * 3]; pose = 'walk'; al = 1 - r; }
      else if (p > CUT.split) pose = 'look';
      const dir = pose === 'walk' && p > CUT.leave ? [side, 0.5] : pose === 'walk' ? [(sp[0] - wx), (sp[1] - wy)] : F2;
      const dl = Math.hypot(dir[0], dir[1]) || 1;
      drawLumberjack(c, pos[0], pos[1], [dir[0] / dl, dir[1] / dl], pose, ph, al);
      if (pose === 'saw') {                                        // segatura e foglie dalla motosega
        const tip = [pos[0] + F2[0] * 4, pos[1] + F2[1] * 4 - 1.6];
        cutDust(c, tip, e, p < CUT.limb ? '#5aae48' : '#e2c48a');
      }
    }
    return;
  }
  cutGrow(c, sx, sy, x, y, bx, by, s.f);
}
// ricrescita: accanto al vecchio ceppo spunta un alberello che diventa grande
function cutGrow(c, sx, sy, x, y, bx, by, f) {
  if (f < 0.5) cutStump(c, bx, by, 0.85 + hash(x, y, 17) * 0.35, 1 - f * 2);
  const g = 0.2 + 0.8 * cutEase(f);
  c.save(); c.translate(bx, by); c.scale(g, g); c.translate(-bx, -by);
  drawTree(c, sx, sy, x, y);
  c.restore();
}
// ceppo: corteccia, taglio chiaro con gli anelli, schegge a terra (alpha = quanto si vede)
function cutStump(c, bx, by, big, alpha) {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha;
  const r = 1.35 * big;
  c.fillStyle = 'rgba(10,30,10,0.22)'; c.beginPath(); c.ellipse(bx + 1.2, by + 0.3, 3.2, 1.3, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#d8b98a';                                         // schegge a terra
  for (let i = 0; i < 6; i++) { const a = i * 1.7 + 0.4, d = 2.2 + (i % 3) * 0.9; c.fillRect(bx + Math.cos(a) * d * 1.3 - 0.3, by + Math.sin(a) * d * 0.5 - 0.2, 0.7, 0.35); }
  c.fillStyle = '#4a2f18'; c.beginPath(); c.moveTo(bx - r - 0.5, by + 0.4); c.lineTo(bx - r * 0.4, by - 0.6); c.lineTo(bx, by + 0.5); c.fill();   // radici
  c.fillStyle = '#3e2714'; c.beginPath(); c.moveTo(bx + r + 0.5, by + 0.5); c.lineTo(bx + r * 0.4, by - 0.6); c.lineTo(bx, by + 0.5); c.fill();
  c.fillStyle = '#5b3a1e'; c.fillRect(bx - r, by - 2.2, r * 2, 2.4);   // corteccia
  c.fillStyle = '#7a5230'; c.fillRect(bx - r, by - 2.2, r * 0.6, 2.4);
  c.fillStyle = '#3e2714'; c.fillRect(bx + r * 0.55, by - 2.2, r * 0.45, 2.4);
  c.fillStyle = '#e6c590'; c.beginPath(); c.ellipse(bx, by - 2.2, r, r * 0.45, 0, 0, Math.PI * 2); c.fill();   // taglio
  c.strokeStyle = 'rgba(140,95,50,0.7)'; c.lineWidth = 0.22;
  for (const k of [0.65, 0.35]) { c.beginPath(); c.ellipse(bx, by - 2.2, r * k, r * 0.45 * k, 0, 0, Math.PI * 2); c.stroke(); }
  c.fillStyle = '#8a5a32'; c.fillRect(bx - 0.2, by - 2.35, 0.4, 0.3);
  c.restore();
}
// tacca dell'ascia nel tronco (dalla parte del boscaiolo), si allarga con i colpi
function cutNotch(c, bx, y, side, f) {
  if (f <= 0) return;
  const w = 0.9 * f, h = 0.5 + 0.7 * f, x0 = bx - side * 1;
  c.fillStyle = '#e6c590'; c.beginPath(); c.moveTo(x0, y - h); c.lineTo(x0 + side * w, y); c.lineTo(x0, y + h * 0.6); c.closePath(); c.fill();
  c.fillStyle = 'rgba(80,50,25,0.6)'; c.beginPath(); c.moveTo(x0, y - h); c.lineTo(x0 + side * w, y); c.lineTo(x0 + side * w * 0.4, y); c.closePath(); c.fill();
}
// schegge che volano dal tronco dopo un colpo (dir = verso dove volano, t = secondi dal colpo, k = numero del colpo)
function cutChips(c, x, y, dir, t, k) {
  for (let i = 0; i < 5; i++) {
    const h1 = hash(k, i, 3), h2 = hash(k, i, 8), vx = dir * (6 + h1 * 9), vy = -(5 + h2 * 8);
    const px = x + vx * t, py = y + vy * t + 30 * t * t;
    if (py > y + 2.5) continue;
    c.globalAlpha = Math.max(0, 1 - t * 2);
    c.fillStyle = i % 2 ? '#e6c590' : '#c49a62';
    c.save(); c.translate(px, py); c.rotate(t * 20 * (h1 - 0.5)); c.fillRect(-0.4, -0.2, 0.8, 0.45); c.restore();
  }
  c.globalAlpha = 1;
}
// l'albero tocca terra: nuvola di polvere e foglie che volano (t = secondi dall'impatto)
function cutImpact(c, bx, by, G, big, t) {
  if (t > 1.2) return;
  const L = 14 * big;
  for (let i = 0; i < 7; i++) {                                    // polvere lungo la chioma
    const d = L * (0.35 + i * 0.1), px = bx + G[0] * d + (hash(i, 2, 4) - 0.5) * 3, py = by + G[1] * d + 0.5;
    const r = 1.2 + t * 4 * (0.6 + hash(i, 3, 4) * 0.6);
    c.fillStyle = `rgba(196,170,120,${Math.max(0, 0.42 * (1 - t / 1.2))})`;
    c.beginPath(); c.ellipse(px, py - t * 1.5, r, r * 0.55, 0, 0, Math.PI * 2); c.fill();
  }
  for (let i = 0; i < 9; i++) {                                    // foglie
    const d = L * (0.5 + hash(i, 5, 6) * 0.5), px0 = bx + G[0] * d, py0 = by + G[1] * d - 2;
    const vx = (hash(i, 7, 6) - 0.5) * 12, vy = -4 - hash(i, 8, 6) * 7;
    const px = px0 + vx * t + Math.sin(t * 9 + i) * 0.8, py = py0 + vy * t + 9 * t * t;
    c.globalAlpha = Math.max(0, 1 - t / 1.2);
    c.fillStyle = ['#45a045', '#66b85c', '#348a3b'][i % 3]; c.fillRect(px - 0.4, py - 0.3, 0.8, 0.6);
  }
  c.globalAlpha = 1;
}
// tronco a terra senza rami: dal piede (d0) per lunghezza len lungo G (at(d) = punto), cuts = quanto sono avanti i due
// tagli che lo dividono in tre (0..1: il solco si apre), alpha = quanto si vede (portato via)
function cutLog(c, at, d0, len, big, cuts, alpha) {
  if (alpha <= 0) return;
  const r = 1.15 * big, A = at(d0), B = at(d0 + len), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
  const gaps = cuts.map((f, i) => ({ d: (i + 1) / 3, w: f >= 1 ? 0.06 : f * 0.03 })).filter(g => g.w > 0);
  const pieces = []; let s0 = 0;
  for (const g of gaps) { pieces.push([s0, g.d - g.w / 2]); s0 = g.d + g.w / 2; }
  pieces.push([s0, 1]);
  c.save(); c.globalAlpha = alpha;
  c.fillStyle = 'rgba(10,30,10,0.2)'; c.beginPath(); c.moveTo(A[0], A[1] + 1); c.lineTo(B[0], B[1] + 1); c.lineTo(B[0] + 1.5, B[1] + 1.6); c.lineTo(A[0] + 1.5, A[1] + 1.6); c.fill();
  for (const [u0, u1] of pieces) {
    const P0 = [A[0] + dx * u0, A[1] + dy * u0], P1 = [A[0] + dx * u1, A[1] + dy * u1];
    const lift = 1.1 * big;                                        // il tronco sta sopra il terreno di mezzo spessore
    const q = (p, o) => [p[0] + nx * o * r * 0.55, p[1] + ny * o * r * 0.55 - lift];
    poly(c, [q(P0, -1), q(P1, -1), q(P1, 1), q(P0, 1)], '#5b3a1e');
    sbFill(c, [q(P0, -1), q(P1, -1), q(P1, -0.25), q(P0, -0.25)], '#7a5230');   // lato al sole
    aline(c, q(P0, 0.1), q(P1, 0.1), '#3e2714', 0.6, 0.25);
    for (const P of [P0, P1]) {                                    // teste con gli anelli
      const cc = q(P, 0);
      c.fillStyle = '#e6c590'; c.beginPath(); c.ellipse(cc[0], cc[1], r * 0.45, r * 0.6, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(140,95,50,0.7)'; c.lineWidth = 0.2; c.beginPath(); c.ellipse(cc[0], cc[1], r * 0.25, r * 0.33, 0, 0, Math.PI * 2); c.stroke();
    }
  }
  c.restore();
}
// segatura (o foglie) che esce dalla motosega
function cutDust(c, p, t, col) {
  c.fillStyle = col;
  for (let i = 0; i < 6; i++) {
    const tt = (t * 2.2 + i / 6) % 1, h1 = hash(i, 4, 9);
    const px = p[0] + (h1 - 0.5) * 5 * tt - 1.2 * tt, py = p[1] - 3 * tt + 7 * tt * tt;
    c.globalAlpha = 1 - tt; c.fillRect(px - 0.3, py - 0.3, 0.6, 0.6);
  }
  c.globalAlpha = 1;
}
// Boscaiolo, alto come i passanti (people.js): scarponi, jeans, camicia a quadri rossa, bretelle, elmetto giallo con
// le cuffie. F = verso dove guarda (sullo schermo), pose 'chop' (ph 0..1 del colpo: carica fino a CUT.strike, poi colpisce),
// 'saw' (motosega), 'walk', 'look' (fermo con l'ascia in mano); alpha per quando se ne va.
function drawLumberjack(c, x0, y0, F, pose, ph, alpha) {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha = alpha; c.lineCap = 'round';
  const [fx, fy] = F, back = fy < 0, sdx = fx >= 0 ? 1 : -1;
  const line = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
  const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const skin = '#e8b890', shirt = '#c8352e', jeans = '#34507a', boot = '#4a3020';
  const step = pose === 'walk' ? (game.forestT || 0) * 9 : 0, sw = Math.sin(step);
  // colpo: angolo dell'ascia (in un piano verticale lungo F): carica lenta fin sopra la spalla, colpo veloce
  let phi = -0.2, lean = 0;
  if (pose === 'chop') {
    if (ph < CUT.strike) { const r = cutEase(ph / CUT.strike); phi = -0.2 + r * 2.4; lean = -0.4 * r; }
    else if (ph < CUT.strike + 0.06) { const r = (ph - CUT.strike) / 0.06; phi = 2.2 - r * 2.45; lean = 0.6 * r; }   // (il colpo arriva un attimo dopo CUT.strike)
    else { const r = (ph - CUT.strike - 0.06) / (1 - CUT.strike - 0.06); phi = -0.25 + r * 0.05; lean = 0.6 * (1 - r); }
  }
  c.fillStyle = 'rgba(0,0,0,0.24)'; c.beginPath(); c.ellipse(x0, y0, 2.1, 0.9, 0, 0, Math.PI * 2); c.fill();
  // gambe (larghe quando colpisce o sega)
  const hipY = y0 - 3.3, spread = pose === 'chop' || pose === 'saw' ? 0.75 : 0.45;
  for (const sd of [-1, 1]) {
    const f = pose === 'walk' ? sd * sw * 1.1 : 0, hx = x0 + sd * 0.45;
    const foot = [x0 + sd * spread + fx * f, y0 - 0.2 + fy * f * 0.5], knee = [(hx + foot[0]) / 2 + fx * 0.15, hipY + 1.6];
    const col = sd < 0 ? shadeC(jeans, -0.18) : jeans;
    line([hx, hipY], knee, col, 1); line(knee, foot, col, 0.95);
    c.fillStyle = boot; c.beginPath(); c.ellipse(foot[0] + fx * 0.25, foot[1], 0.75, 0.42, 0, 0, Math.PI * 2); c.fill();
  }
  const tx = x0 + fx * lean * 0.6, shY = y0 - 6 + Math.abs(lean) * 0.15;   // spalle (il busto si piega un po' sul colpo)
  const tool = () => {
    if (pose === 'chop' || pose === 'look') {                      // ascia: manico dalle mani alla testa
      const pv = [tx + fx * 0.3, shY + 0.6], dir = [fx * Math.cos(phi), fy * Math.cos(phi) * 0.5 - Math.sin(phi)];
      const P = d => [pv[0] + dir[0] * d, pv[1] + dir[1] * d];
      const handle = pose === 'look' ? null : [P(1.2), P(5.2)];
      if (pose === 'look') {                                       // appoggiata a terra accanto ai piedi
        const g = [x0 + sdx * 1.3, y0 - 0.2], tp = [x0 + sdx * 1.0, y0 - 3.6];
        line(g, tp, '#9a6a3a', 0.45);
        c.fillStyle = '#b8bec6'; c.beginPath(); c.moveTo(g[0] - 0.9 * sdx, g[1] - 0.3); c.lineTo(g[0] + 0.5 * sdx, g[1] - 0.8); c.lineTo(g[0] + 0.5 * sdx, g[1] + 0.3); c.closePath(); c.fill();
        return [tp, tp];
      }
      line(handle[0], handle[1], '#9a6a3a', 0.5);
      const h = handle[1], pd = [-dir[1], dir[0]];                 // testa dell'ascia di traverso al manico
      c.fillStyle = '#3a3a40'; c.beginPath(); c.moveTo(h[0] - pd[0] * 0.5, h[1] - pd[1] * 0.5); c.lineTo(h[0] + pd[0] * 0.4, h[1] + pd[1] * 0.4); c.lineTo(h[0] + pd[0] * 0.4 + dir[0] * 0.5, h[1] + pd[1] * 0.4 + dir[1] * 0.5); c.lineTo(h[0] - pd[0] * 0.5 + dir[0] * 0.5, h[1] - pd[1] * 0.5 + dir[1] * 0.5); c.fill();
      c.fillStyle = '#d6dce2'; c.beginPath(); c.moveTo(h[0] + pd[0] * 0.4, h[1] + pd[1] * 0.4); c.lineTo(h[0] + pd[0] * 1.4 - dir[0] * 0.3, h[1] + pd[1] * 1.4 - dir[1] * 0.3); c.lineTo(h[0] + pd[0] * 1.4 + dir[0] * 0.9, h[1] + pd[1] * 1.4 + dir[1] * 0.9); c.lineTo(h[0] + pd[0] * 0.4 + dir[0] * 0.5, h[1] + pd[1] * 0.4 + dir[1] * 0.5); c.fill();
      return [P(1.3), P(2.3)];                                     // le due mani sul manico
    }
    if (pose === 'saw') {                                          // motosega bassa davanti, che vibra
      const v = Math.sin((ph || 0) * 60) * 0.15, b0 = [tx + fx * 1.6, y0 - 2.6 + v], b1 = [b0[0] + fx * 2.6, b0[1] + fy * 1.3 + 0.6];
      line(b0, b1, '#9aa2aa', 0.5);
      c.fillStyle = '#e8762a'; c.fillRect(b0[0] - 0.9, b0[1] - 0.8, 1.8, 1.2);
      c.fillStyle = '#2b2b30'; c.fillRect(b0[0] - 0.9, b0[1] + 0.2, 1.8, 0.3);
      return [[b0[0] - 0.5, b0[1] - 0.7], [b0[0] + 0.6, b0[1] - 0.5]];
    }
    return null;
  };
  // l'attrezzo sta davanti al boscaiolo: se ci dà le spalle è più lontano e si disegna prima del corpo
  let hands = null;
  if (back) hands = tool();
  // busto: camicia a quadri, bretelle
  c.fillStyle = shirt; c.beginPath(); c.moveTo(tx - 1.25, shY); c.quadraticCurveTo(tx, shY - 0.5, tx + 1.25, shY); c.lineTo(x0 + 1, hipY - 0.1); c.lineTo(x0 - 1, hipY - 0.1); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(60,10,10,0.55)'; c.lineWidth = 0.22;
  c.beginPath(); for (const k of [0.25, 0.6]) { c.moveTo(tx - 1.2, shY + (hipY - shY) * k); c.lineTo(tx + 1.2, shY + (hipY - shY) * k); } for (const k of [-0.5, 0.4]) { c.moveTo(tx + k, shY); c.lineTo(x0 + k, hipY); } c.stroke();
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.moveTo(tx + 0.25, shY - 0.2); c.lineTo(tx + 1.25, shY); c.lineTo(x0 + 1, hipY - 0.1); c.lineTo(x0 + 0.25, hipY - 0.1); c.closePath(); c.fill();
  line([tx - 0.6, shY - 0.1], [x0 - 0.5, hipY], '#2b3a5c', 0.35); line([tx + 0.6, shY - 0.1], [x0 + 0.5, hipY], '#2b3a5c', 0.35);   // bretelle
  if (!back) hands = tool();
  // braccia: dalle spalle alle mani sull'attrezzo (o lungo i fianchi)
  for (const sd of [-1, 1]) {
    const sh = [tx + sd * 1.15, shY + 0.35];
    let hd = hands ? hands[sd < 0 ? 0 : 1] : [sh[0] + sd * 0.2 + fx * sw * sd * 0.5, sh[1] + 2.6];
    const el = [(sh[0] + hd[0]) / 2 + sd * 0.45, (sh[1] + hd[1]) / 2 + 0.35];
    const col = sd < 0 ? shadeC(shirt, -0.18) : shirt;
    line(sh, el, col, 0.75); line(el, hd, col, 0.65);
    dot(hd[0], hd[1], 0.42, '#7a5a32');                            // guanti
  }
  // testa con l'elmetto giallo e le cuffie
  const hx = tx + fx * lean * 0.3, hy = shY - 1.7;
  line([tx, shY - 0.2], [hx, shY - 0.7], skin, 0.6);
  dot(hx, hy, 1, skin);
  if (!back) { c.fillStyle = '#8a5a32'; c.beginPath(); c.arc(hx, hy + 0.25, 0.85, 0.15 * Math.PI, 0.85 * Math.PI); c.fill(); c.fillStyle = '#2b2b30'; c.fillRect(hx - 0.45 + fx * 0.3, hy - 0.05, 0.28, 0.28); c.fillRect(hx + 0.2 + fx * 0.3, hy - 0.05, 0.28, 0.28); }   // barba e occhi
  else { dot(hx, hy - 0.05, 0.98, '#6b4a2a'); c.fillStyle = skin; c.fillRect(hx - 0.4, hy + 0.55, 0.8, 0.5); dot(hx + 0.35, hy, 0.5, 'rgba(0,0,0,0.12)'); }   // di spalle: nuca coi capelli e il collo
  dot(hx - 1, hy + 0.1, 0.38, '#e8762a'); dot(hx + 1, hy + 0.1, 0.38, '#e8762a');   // cuffie
  c.fillStyle = '#f2c230'; c.beginPath(); c.arc(hx, hy - 0.2, 1.08, Math.PI, Math.PI * 2); c.fill();   // elmetto
  c.fillStyle = '#d9a820'; c.beginPath(); c.ellipse(hx, hy - 0.15, 1.45, 0.38, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f2c230'; c.beginPath(); c.arc(hx, hy - 0.25, 1.05, Math.PI, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(hx - 0.6, hy - 1.05, 0.5, 0.3);
  c.restore(); c.lineCap = 'butt';
}

// Con l'azienda forestale in mano: quanti alberi ci sono nella zona e quanto produrrebbe (testo sullo schermo)
function drawForestPreview(c, h) {
  if (!inMap(h.x, h.y)) return;
  const L = FORESTRY.forestry, n = treesNear({ kind: 'forestry', ax: h.x, ay: h.y }, L.radius);
  const pct = Math.round(Math.min(FOREST_CUT.maxRatio, n / L.trees) * 100);
  const z = zoomLevel(), p = iso(h.x, h.y, 1, 1, game.map[h.y][h.x].elev);
  const sx = p[0] * z + Math.round(cam.x), sy = p[1] * z + Math.round(cam.y) + 26;
  const text = TR('Alberi nella zona: {n} - produzione {p}%', { n, p: pct });
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = 'bold 13px monospace';
  const w = c.measureText(text).width + 16;
  c.fillStyle = 'rgba(20,24,40,0.85)'; c.fillRect(sx - w / 2, sy - 11, w, 22);
  c.strokeStyle = pct >= 100 ? '#8dff7a' : pct > 0 ? '#ffd966' : '#ff7a6a'; c.lineWidth = 2; c.strokeRect(sx - w / 2, sy - 11, w, 22);
  c.fillStyle = '#f4f4f4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, sx, sy + 1);
  c.restore();
}
