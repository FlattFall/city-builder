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
// 11/12 rifatto due volte (l'utente: "c'è ancora quella vecchia", poi "rifallo che è venuto male": nella prima prova
// l'albero cadendo si schiacciava, la chioma spariva in trasparenza, l'ascia colpiva in alto e il taglio era in basso).
// Tutto è di profilo, alla stessa profondità, così si legge bene:
//  fase 'fall' (FOREST_CUT.fall s)
//   0 .. CUT.chop        il boscaiolo, accanto al tronco, carica l'ascia dietro la spalla e colpisce in basso, dove poi
//                        resta il ceppo: a ogni colpo schegge, foglie che cadono, l'albero trema, la tacca si allarga
//   CUT.chop .. creak    fa due passi indietro, l'albero scricchiola e comincia a piegarsi
//   creak .. fall        cade dalla parte opposta girando TUTTO INTERO attorno al taglio (rotazione rigida verso un
//                        punto a terra un po' verso il fondo), poi rimbalza: polvere e foglie
//  fase 'stump' (FOREST_CUT.stump s)
//   il boscaiolo va DIETRO il tronco (si vede di fronte) e con la motosega toglie i rami camminando verso la punta: la
//   chioma sparisce dal taglio in avanti e sotto resta il tronco pulito; poi lo taglia in tre pezzi, che vengono portati
//   via uno alla volta, e se ne va. Resta il ceppo (uguale al piede dell'albero) con gli anelli.
const CUT = { swing: 0.72, hit: 0.74, hits: 6, chop: 0.62, creak: 0.72, fall: 0.86, h: 2.2,
  go: 0.05, limb: 0.3, c1a: 0.335, c1b: 0.4, c2a: 0.435, c2b: 0.5, leave: 0.53, gone: 0.61, logs: [0.57, 0.64, 0.71], logFade: 0.06 };
const cutEase = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function drawForestTile(c, sx, sy, x, y) {
  const st = treeCutState(x, y);
  if (!st) { drawTree(c, sx, sy, x, y); return; }
  animSeen = true;
  const ox = Math.round((hash(x, y, 5) - 0.5) * 10), oy = Math.round((hash(x, y, 9) - 0.5) * 4);
  const bx = Math.round(sx) + ox, by = Math.round(sy) + 8 + oy;   // piede dell'albero (come in drawTree)
  const big = 0.85 + hash(x, y, 17) * 0.35, pine = hash(x, y, 13) < 0.55;   // come drawTree
  if (!DETAIL || !FINE) {                                         // da lontano: albero, ceppo, alberello
    if (st.phase === 'fall' && st.f < CUT.creak) drawTree(c, sx, sy, x, y);
    else if (st.phase === 'grow') cutGrow(c, sx, sy, x, y, bx, by, st.f);
    else cutStump(c, bx, by, 1);
    return;
  }
  const s = hash(x, y, 77) < 0.5 ? 1 : -1;                        // 1: cade a destra, il boscaiolo sta a sinistra
  const G = [s, -0.29], gl = Math.hypot(G[0], G[1]), g = [G[0] / gl, G[1] / gl], n = [-g[1] * s, g[0] * s];   // G = dove finisce a terra 1 px di altezza; n = di traverso, verso chi guarda
  const cutY = by - CUT.h, Ht = (pine ? 18.6 : 15.2) * big, hc = (pine ? 3.2 : 5) * big;   // altezza dell'albero e dove comincia la chioma
  const at = d => [bx + G[0] * (d - CUT.h), cutY + G[1] * (d - CUT.h)];   // punto del tronco a terra a d px dal piede
  // l'albero girato tutto intero attorno al taglio: a = 0 in piedi, PI/2 a terra; si vede solo sopra il taglio (e, a terra,
  // solo oltre il punto fin dove sono stati tolti i rami: from)
  const tilt = (a, wob, from) => {
    const ax = Math.sin(a) * G[0], ay = -Math.cos(a) + Math.sin(a) * G[1];
    c.save(); c.translate(bx, cutY); c.rotate(Math.atan2(ax, -ay) + wob); c.scale(1, Math.hypot(ax, ay)); c.translate(-bx, -cutY);
    c.beginPath(); c.rect(bx - 40, by - 90, 80, 90 - (from || CUT.h)); c.clip();
    drawTree(c, sx, sy, x, y);
    c.restore();
  };
  const mx = bx - s * 5.6, my = by + 0.5;                         // dove sta il boscaiolo mentre taglia
  if (st.phase === 'fall') {
    const p = st.f, e = p * FOREST_CUT.fall;
    if (p < CUT.chop) {                                           // colpi d'ascia
      const k = Math.floor(e / CUT.swing), ph = (e / CUT.swing) % 1, hits = Math.min(CUT.hits, k + (ph >= CUT.hit ? 1 : 0));
      const since = ph >= CUT.hit ? (ph - CUT.hit) * CUT.swing : k > 0 ? (ph + 1 - CUT.hit) * CUT.swing : 9;
      const wob = since < 0.7 ? Math.sin(since * 36) * Math.exp(-since * 6) * 0.03 * s : 0;
      c.save(); c.translate(bx, by); c.rotate(wob); c.translate(-bx, -by); drawTree(c, sx, sy, x, y); c.restore();
      cutNotch(c, bx, cutY, s, hits / CUT.hits);
      if (since < 1) { cutChips(c, bx - s * 1.1, cutY - 0.3, -s, since, hits); cutLeaves(c, bx, by, big, pine, since, hits); }
      drawLumberjack(c, mx, my, s, 'chop', ph, Math.min(1, e / 0.35), 'axe');
      return;
    }
    cutStump(c, bx, by, 1);
    const back = cutEase((p - CUT.chop) / (CUT.creak - CUT.chop));
    if (p < CUT.creak) {                                          // scricchiola e si piega piano
      const q = (p - CUT.chop) / (CUT.creak - CUT.chop);
      tilt(0.1 * q * q, Math.sin(e * 28) * 0.012 * (1 - q) * s);
      cutNotch(c, bx, cutY, s, 1);
    } else if (p < CUT.fall) {                                    // cade, sempre più veloce
      const q = (p - CUT.creak) / (CUT.fall - CUT.creak);
      tilt(0.1 + (Math.PI / 2 - 0.1) * Math.pow(q, 2.3), 0);
    } else {                                                      // a terra: rimbalza un poco
      const r = (p - CUT.fall) / (1 - CUT.fall);
      tilt(Math.PI / 2 - Math.abs(Math.sin(r * Math.PI * 2.5)) * 0.1 * Math.exp(-r * 5), 0);
      cutImpact(c, at, hc, Ht, n, (p - CUT.fall) * FOREST_CUT.fall);
    }
    drawLumberjack(c, mx - s * 1.8 * back, my, s, back < 1 ? 'walk' : 'idle', back < 1 ? -e : e, 1, 'axe');
    return;
  }
  if (st.phase === 'stump') {
    const p = st.f, e = p * FOREST_CUT.stump;
    const dE = Ht * 0.72, d0 = CUT.h + 0.3;                       // il tronco pulito va dal ceppo fino a dE
    const hl = p < CUT.go ? hc : p < CUT.limb ? hc + (Ht - hc) * (p - CUT.go) / (CUT.limb - CUT.go) : Ht;   // fin dove sono stati tolti i rami
    const B = [-s * 1.9, -1.65];                                  // dietro il tronco (lontano da chi guarda)
    const dA = d0 + (dE - d0) * 2 / 3, dB = d0 + (dE - d0) / 3;   // i due tagli
    cutTwigs(c, at, n, hc, Math.min(hl, Ht * 0.95), x, y, p < 0.5 ? 1 : Math.max(0, 1 - (p - 0.5) / 0.3));
    if (hl < Ht) tilt(Math.PI / 2, 0, hl);                        // la chioma che resta, dal taglio in avanti
    // il boscaiolo: dove sta e cosa fa
    const P = d => { const q = at(d); return [q[0] + B[0], q[1] + B[1]]; };
    const mv = (A, Bp, r) => [A[0] + (Bp[0] - A[0]) * r, A[1] + (Bp[1] - A[1]) * r];
    const start = [mx - s * 1.8, my];
    let pos, pose = 'saw', dir = s, al = 1, sawAt = null;
    if (p < CUT.go) { pos = mv(start, P(hc), cutEase(p / CUT.go)); pose = 'walk'; }
    else if (p < CUT.limb) { pos = P(hl); sawAt = at(hl); }
    else if (p < CUT.c1a) { pos = mv(P(Ht), P(dA), cutEase((p - CUT.limb) / (CUT.c1a - CUT.limb))); pose = 'walk'; dir = -s; }
    else if (p < CUT.c1b) { pos = P(dA); sawAt = at(dA); }
    else if (p < CUT.c2a) { pos = mv(P(dA), P(dB), cutEase((p - CUT.c1b) / (CUT.c2a - CUT.c1b))); pose = 'walk'; dir = -s; }
    else if (p < CUT.c2b) { pos = P(dB); sawAt = at(dB); }
    else if (p < CUT.leave) { pos = P(dB); pose = 'rest'; }
    else if (p < CUT.gone) { const r = (p - CUT.leave) / (CUT.gone - CUT.leave); pos = mv(P(dB), [start[0] - s * 5, start[1] - 1], r); pose = 'walk'; dir = -s; al = 1 - cutEase(Math.max(0, r * 1.6 - 0.6)); }
    if (pos) drawLumberjack(c, pos[0], pos[1], dir, pose, e, al, 'saw');
    cutStump(c, bx, by, 1);
    // il tronco pulito: un pezzo solo mentre si tolgono i rami, poi tre pezzi che vengono portati via dalla punta
    const end = Math.min(Math.max(hl, d0 + 0.5), dE);
    const gapA = p >= CUT.c1b ? 0.7 : 0, gapB = p >= CUT.c2b ? 0.7 : 0;
    const pieces = p < CUT.c1b ? [[d0, end, 0]] : p < CUT.c2b ? [[dA, end, gapA], [d0, dA, 0]] : [[dA, end, gapA + gapB], [dB, dA, gapB], [d0, dB, 0]];
    pieces.forEach(([u0, u1, sh], i) => {
      const k = pieces.length === 3 ? i : -1, t0 = k >= 0 ? CUT.logs[k] : 9;
      const alpha = p < t0 ? 1 : 1 - (p - t0) / CUT.logFade, lift = p < t0 ? 0 : cutEase((p - t0) / CUT.logFade) * 2.5;
      if (alpha <= 0 || u1 - u0 < 0.3) return;
      const A = at(u0), Bq = at(u1);
      cutLog(c, [A[0] + g[0] * sh, A[1] + g[1] * sh - lift], [Bq[0] + g[0] * sh, Bq[1] + g[1] * sh - lift], g, n, alpha);
    });
    if (sawAt) {                                                  // segatura e foglie dove taglia la motosega
      cutDust(c, [sawAt[0], sawAt[1] - 1.6], e, p < CUT.limb ? ['#4fa046', '#6cbd52', '#e2c48a'] : ['#e9cf9a', '#d2b074', '#f3e2b8'], p < CUT.limb ? 9 : 7);
      if (p >= CUT.limb) {                                        // il solco del taglio che scende nel tronco
        const r = p < CUT.c1b ? (p - CUT.c1a) / (CUT.c1b - CUT.c1a) : (p - CUT.c2a) / (CUT.c2b - CUT.c2a);
        const q0 = [sawAt[0] - n[0] * 1.05, sawAt[1] - n[1] * 1.05 - 1], q1 = [q0[0] + n[0] * 2.1 * r, q0[1] + n[1] * 2.1 * r];
        aline(c, q0, q1, '#f3e2b8', 0.95, 0.45);
      }
    }
    return;
  }
  cutGrow(c, sx, sy, x, y, bx, by, st.f);
}
// ricrescita: il ceppo sparisce e spunta un alberello che diventa grande
function cutGrow(c, sx, sy, x, y, bx, by, f) {
  if (f < 0.4) cutStump(c, bx, by, 1 - f / 0.4);
  const gr = 0.18 + 0.82 * cutEase(f);
  c.save(); c.translate(bx, by); c.scale(gr, gr); c.translate(-bx, -by);
  drawTree(c, sx, sy, x, y);
  c.restore();
}
// ceppo = il piede dell'albero di drawTree (stesse radici, stesso tronco) tagliato a CUT.h, con il taglio chiaro e gli anelli
function cutStump(c, bx, by, alpha) {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha *= alpha;
  c.fillStyle = 'rgba(10,30,10,0.2)'; c.beginPath(); c.ellipse(bx + 1, by + 0.3, 3, 1.2, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#e2c48a';                                         // schegge a terra, dalla parte dei colpi
  for (let i = 0; i < 7; i++) { const a = i * 1.9 + 0.6, d = 2.4 + (i % 3) * 0.8; c.fillRect(bx + Math.cos(a) * d * 1.25 - 0.3, by + 0.4 + Math.sin(a) * d * 0.45, 0.7, 0.35); }
  poly(c, [[bx - 1.8, by + 0.4], [bx - 0.9, by - 1], [bx, by + 0.2]], '#4a2f18');     // radici (come drawTree)
  poly(c, [[bx + 1.8, by + 0.5], [bx + 0.9, by - 1], [bx, by + 0.2]], '#3e2714');
  c.fillStyle = '#5b3a1e'; c.fillRect(bx - 1, by - CUT.h, 2, CUT.h + 0.4);
  c.fillStyle = '#7a5230'; c.fillRect(bx - 1, by - CUT.h, 0.75, CUT.h + 0.4);
  c.fillStyle = '#3e2714'; c.fillRect(bx + 0.5, by - CUT.h, 0.5, CUT.h + 0.4);
  c.fillStyle = '#ecd09c'; c.beginPath(); c.ellipse(bx, by - CUT.h, 1.08, 0.5, 0, 0, Math.PI * 2); c.fill();   // taglio
  c.strokeStyle = 'rgba(150,100,50,0.8)'; c.lineWidth = 0.16;
  for (const k of [0.68, 0.36]) { c.beginPath(); c.ellipse(bx, by - CUT.h, 1.08 * k, 0.5 * k, 0, 0, Math.PI * 2); c.stroke(); }
  c.restore();
}
// tacca dell'ascia nel tronco, dalla parte del boscaiolo (side), all'altezza del taglio: si allarga con i colpi
function cutNotch(c, bx, y, side, f) {
  if (f <= 0) return;
  const w = 0.5 + 1.1 * f, h = 0.5 + 0.9 * f, x0 = bx - side * 1.05;
  c.fillStyle = '#ecd09c'; c.beginPath(); c.moveTo(x0, y - h); c.lineTo(x0 + side * w, y); c.lineTo(x0, y + h * 0.5); c.closePath(); c.fill();
  c.fillStyle = 'rgba(110,70,35,0.75)'; c.beginPath(); c.moveTo(x0, y + h * 0.5); c.lineTo(x0 + side * w, y); c.lineTo(x0 + side * w * 0.3, y + h * 0.15); c.closePath(); c.fill();
}
// schegge che volano dal tronco dopo un colpo (dir = verso dove volano, t = secondi dal colpo, k = numero del colpo)
function cutChips(c, x, y, dir, t, k) {
  if (t > 0.6) return;
  c.save();
  for (let i = 0; i < 6; i++) {
    const h1 = hash(k, i, 3), h2 = hash(k, i, 8), vx = dir * (3 + h1 * 9), vy = -(4 + h2 * 9);
    const px = x + vx * t, py = Math.min(y + 2.6, y + vy * t + 34 * t * t);
    c.globalAlpha = Math.max(0, 1 - t / 0.6);
    c.fillStyle = i % 2 ? '#ecd09c' : '#c9a066';
    c.save(); c.translate(px, py); c.rotate(t * 22 * (h1 - 0.5)); c.fillRect(-0.45, -0.22, 0.9, 0.45); c.restore();
  }
  if (t < 0.09) { c.globalAlpha = 0.8 * (1 - t / 0.09); c.fillStyle = '#fff6da'; c.beginPath(); c.arc(x, y, 1.1 + t * 8, 0, Math.PI * 2); c.fill(); }   // lampo del colpo
  c.restore();
}
// a ogni colpo dalla chioma cade qualche foglia
function cutLeaves(c, bx, by, big, pine, t, k) {
  const cy = by - (pine ? 9 : 9.5) * big;
  c.save();
  for (let i = 0; i < 4; i++) {
    const h1 = hash(k, i, 21), h2 = hash(k, i, 27), px = bx + (h1 - 0.5) * 9 * big + Math.sin(t * 7 + i * 2) * 0.9, py = cy + (h2 - 0.3) * 4 * big + t * (6 + h2 * 4);
    c.globalAlpha = Math.max(0, Math.min(1, t * 6) * (1 - t));
    c.fillStyle = pine ? '#348a3b' : ['#57a544', '#7cc25e', '#3f8f3c'][i % 3];
    c.save(); c.translate(px, py); c.rotate(t * 5 + i); c.fillRect(-0.45, -0.25, 0.9, 0.5); c.restore();
  }
  c.restore();
}
// l'albero tocca terra: polvere lungo la chioma e foglie che volano (t = secondi dall'impatto)
function cutImpact(c, at, hc, Ht, n, t) {
  const D = 1.1; if (t > D) return;
  c.save();
  for (let i = 0; i < 8; i++) {                                    // polvere
    const q = at(hc + (Ht - hc) * (0.1 + i * 0.12)), side = i % 2 ? 1 : -1, sp = 2 + hash(i, 3, 4) * 3;
    const px = q[0] + n[0] * side * (1.5 + t * sp * 2), py = q[1] + n[1] * side * (1.5 + t * sp) - t * 2.2;
    const r = 1 + t * 3.2 * (0.6 + hash(i, 5, 4) * 0.6);
    c.fillStyle = `rgba(206,186,140,${Math.max(0, 0.5 * (1 - t / D))})`;
    c.beginPath(); c.ellipse(px, py, r * 1.2, r * 0.7, 0, 0, Math.PI * 2); c.fill();
  }
  for (let i = 0; i < 10; i++) {                                   // foglie
    const q = at(hc + (Ht - hc) * (0.2 + hash(i, 5, 6) * 0.8));
    const vx = (hash(i, 7, 6) - 0.5) * 12, vy = -5 - hash(i, 8, 6) * 8;
    const px = q[0] + vx * t + Math.sin(t * 9 + i) * 0.8, py = q[1] - 2 + vy * t + 11 * t * t;
    c.globalAlpha = Math.max(0, 1 - t / D);
    c.fillStyle = ['#45a045', '#7cc25e', '#348a3b'][i % 3];
    c.save(); c.translate(px, py); c.rotate(t * 8 + i); c.fillRect(-0.45, -0.3, 0.9, 0.6); c.restore();
  }
  c.restore();
}
// rametti e foglie rimasti a terra dove c'era la chioma (da d0 a d1 lungo il tronco)
function cutTwigs(c, at, n, d0, d1, x, y, alpha) {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha *= alpha;
  for (let i = 0; i < 16; i++) {
    const d = d0 + (i + 0.5) / 16 * 14;
    if (d > d1) break;
    const q = at(d), o = (hash(x + i, y, 61) - 0.5) * 7, px = q[0] + n[0] * o, py = q[1] + n[1] * o + 0.4;
    if (i % 3 === 0) { c.strokeStyle = '#6b4428'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(px - 0.9, py + 0.2); c.lineTo(px + 0.9, py - 0.3); c.stroke(); }
    c.fillStyle = ['#3f8f3c', '#57a544', '#2f7432'][i % 3]; c.beginPath(); c.ellipse(px, py, 0.8, 0.4, i, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
// pezzo di tronco a terra da A a B (g = direzione, n = di traverso verso chi guarda): corteccia con la luce sopra e
// l'ombra sotto, la testa tagliata con gli anelli dalla parte di A (quella verso chi guarda)
function cutLog(c, A, B, g, n, alpha) {
  if (alpha <= 0) return;
  const R = 1.05, up = 1;                                          // mezzo spessore; il tronco appoggia a terra
  const q = (P, o) => [P[0] + n[0] * o * R, P[1] + n[1] * o * R - up];
  c.save(); c.globalAlpha *= alpha;
  sbFill(c, [[A[0], A[1] + 0.3], [B[0], B[1] + 0.3], [B[0] + 1, B[1] + 1], [A[0] + 1, A[1] + 1]], 'rgba(10,30,10,0.22)');   // ombra
  sbFill(c, [q(A, -1), q(B, -1), q(B, 1), q(A, 1)], '#5b3a1e');
  sbFill(c, [q(A, -1), q(B, -1), q(B, -0.35), q(A, -0.35)], '#7a5230');                  // sopra, al sole
  sbFill(c, [q(A, 0.5), q(B, 0.5), q(B, 1), q(A, 1)], '#3e2714');                        // sotto, in ombra
  const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
  for (let d = 1.6; d < len - 0.5; d += 2.3) aline(c, q([A[0] + g[0] * d, A[1] + g[1] * d], -0.2), q([A[0] + g[0] * (d + 0.9), A[1] + g[1] * (d + 0.9)], 0), '#2f1e10', 0.5, 0.22);   // corteccia
  const ang = Math.atan2(n[1], n[0]), e = q(B, 0), a0 = q(A, 0);
  c.fillStyle = '#4a2f18'; c.beginPath(); c.ellipse(e[0], e[1], R, R * 0.42, ang, 0, Math.PI * 2); c.fill();   // testa lontana (non si vede il taglio)
  c.fillStyle = '#ecd09c'; c.beginPath(); c.ellipse(a0[0], a0[1], R, R * 0.45, ang, 0, Math.PI * 2); c.fill();   // testa tagliata
  c.strokeStyle = 'rgba(150,100,50,0.8)'; c.lineWidth = 0.16;
  for (const k of [0.66, 0.33]) { c.beginPath(); c.ellipse(a0[0], a0[1], R * k, R * 0.45 * k, ang, 0, Math.PI * 2); c.stroke(); }
  c.restore();
}
// segatura (o foglie) che schizza dalla motosega
function cutDust(c, p, t, cols, nPart) {
  c.save();
  for (let i = 0; i < nPart; i++) {
    const tt = (t * 2.4 + i / nPart) % 1, h1 = hash(i, 4, 9), h2 = hash(i, 6, 9);
    const px = p[0] + (h1 - 0.5) * 9 * tt, py = p[1] - (3 + h2 * 4) * tt + 9 * tt * tt;
    c.globalAlpha = 1 - tt; c.fillStyle = cols[i % cols.length]; c.fillRect(px - 0.35, py - 0.3, 0.7, 0.6);
  }
  c.restore();
}
// Boscaiolo, alto come i passanti (people.js): scarponi, jeans, camicia a quadri rossa con le bretelle, barba, elmetto
// giallo con le cuffie arancioni. (x0, y0) = piedi; s = verso dove guarda (1 destra, -1 sinistra).
//   'chop' di profilo: t = 0..1 del colpo (tira fuori l'ascia, la porta dietro la spalla, colpisce a CUT.hit, resta piantata)
//   'idle' di profilo, fermo, appoggiato all'ascia; 'walk' di profilo, cammina (t = tempo) con l'attrezzo (tool 'axe'/'saw')
//   'saw'  di fronte, piegato in avanti con la motosega che vibra (la barra scende verso s); 'rest' di fronte, dritto
function drawLumberjack(c, x0, y0, s, pose, t, alpha, tool) {
  if (alpha <= 0.01) return;
  c.save(); c.globalAlpha *= alpha; c.lineCap = 'round'; c.lineJoin = 'round';
  const L = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
  const D = (p, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill(); };
  const F = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill(); };
  const skin = '#ecbd95', shirt = '#cf3a32', shirtD = '#a52a25', jeans = '#3d5f92', jeansD = '#2e4a75', boot = '#3a2a1c', glove = '#d2a85e', susp = '#26324a';
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x0, y0 + 0.1, 2.3, 0.9, 0, 0, Math.PI * 2); c.fill();
  const bootAt = (f, d) => { c.fillStyle = boot; c.beginPath(); c.ellipse(f[0] + d * 0.35, f[1] - 0.05, 0.85, 0.45, 0, 0, Math.PI * 2); c.fill(); };
  const helmet = (h, front, d) => {                                // elmetto con la tesa e le cuffie
    if (front) { D([h[0] - 1.02, h[1] + 0.1], 0.42, '#e8762a'); D([h[0] + 1.02, h[1] + 0.1], 0.42, '#e8762a'); }
    c.fillStyle = '#f4c531'; c.beginPath(); c.arc(h[0], h[1] - 0.2, 1.12, Math.PI, Math.PI * 2); c.fill();
    if (front) { c.fillStyle = '#d9a820'; c.beginPath(); c.ellipse(h[0], h[1] - 0.15, 1.5, 0.36, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#f4c531'; c.beginPath(); c.arc(h[0], h[1] - 0.3, 1.06, Math.PI, Math.PI * 2); c.fill(); }
    else { L([h[0] - d * 1.05, h[1] - 0.2], [h[0] + d * 1.65, h[1] - 0.12], '#d9a820', 0.42); D([h[0] - d * 0.1, h[1] + 0.15], 0.45, '#e8762a'); }
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(h[0] - 0.65, h[1] - 1.12, 0.55, 0.3);
  };
  const sawDraw = (b, tip) => {                                    // motosega: barra grigia con la catena, corpo arancione, maniglia
    L(b, tip, '#2b2b30', 0.75); L(b, tip, '#c3cad1', 0.42);
    c.fillStyle = '#ee7a24'; c.fillRect(b[0] - 1.05, b[1] - 0.75, 2.1, 1.35);
    c.fillStyle = '#b85a14'; c.fillRect(b[0] - 1.05, b[1] + 0.25, 2.1, 0.35);
    L([b[0] - 0.8, b[1] - 0.85], [b[0] + 0.7, b[1] - 0.95], '#2b2b30', 0.38);
  };
  if (pose === 'saw' || pose === 'rest') {                         // di fronte
    const work = pose === 'saw', vib = work ? Math.sin(t * 75) * 0.13 : 0, bob = work ? Math.sin(t * 6) * 0.12 : 0, bend = work ? 1 : 0;
    const hipY = y0 - 3.05, shY = y0 - 5.95 + bend * 0.75 + bob;
    for (const k of [-1, 1]) { const f = [x0 + k * 0.95, y0 - 0.1]; L([x0 + k * 0.5, hipY], [x0 + k * 0.8, hipY + 1.5], k < 0 ? jeansD : jeans, 1.05); L([x0 + k * 0.8, hipY + 1.5], f, k < 0 ? jeansD : jeans, 0.95); bootAt(f, k * 0.4); }
    F([[x0 - 1.3, shY + 0.1], [x0 - 0.9, shY - 0.35], [x0 + 0.9, shY - 0.35], [x0 + 1.3, shY + 0.1], [x0 + 1.02, hipY + 0.1], [x0 - 1.02, hipY + 0.1]], shirt);
    F([[x0 + 0.25, shY - 0.35], [x0 + 0.9, shY - 0.35], [x0 + 1.3, shY + 0.1], [x0 + 1.02, hipY + 0.1], [x0 + 0.25, hipY + 0.1]], 'rgba(0,0,0,0.16)');
    c.strokeStyle = 'rgba(90,15,15,0.6)'; c.lineWidth = 0.2; c.beginPath();
    for (const k of [0.35, 0.7]) { c.moveTo(x0 - 1.15, shY + (hipY - shY) * k); c.lineTo(x0 + 1.15, shY + (hipY - shY) * k); }
    c.moveTo(x0 - 0.1, shY - 0.2); c.lineTo(x0 - 0.1, hipY); c.stroke();
    L([x0 - 0.62, shY - 0.2], [x0 - 0.55, hipY], susp, 0.34); L([x0 + 0.62, shY - 0.2], [x0 + 0.55, hipY], susp, 0.34);
    L([x0 - 1, hipY + 0.05], [x0 + 1, hipY + 0.05], '#2b2118', 0.4);   // cintura
    const hd = [x0 + s * 0.2 * bend, shY - 1.25 + bend * 0.45];
    const body = [x0 + s * 0.25 + vib, y0 - 2.35 + bob * 0.5], hands = work ? [[body[0] - 0.75, body[1] - 0.55], [body[0] + 0.75, body[1] - 0.7]] : [[x0 - 1.55, hipY + 0.2], [x0 + 1.55, hipY + 0.2]];
    if (work) sawDraw(body, [body[0] + s * 1.75, body[1] + 2.55]);
    else { const b2 = [x0 + s * 1.7, hipY + 0.9]; sawDraw(b2, [b2[0] + s * 0.3, b2[1] + 2.4]); hands[s > 0 ? 1 : 0] = [b2[0] - s * 0.1, b2[1] - 0.8]; }
    [-1, 1].forEach((k, i) => { const sh = [x0 + k * 1.2, shY + 0.4], h = hands[i], el = [(sh[0] + h[0]) / 2 + k * 0.55, (sh[1] + h[1]) / 2 + 0.3]; const col = k > 0 ? shirtD : shirt; L(sh, el, col, 0.8); L(el, h, col, 0.7); D(h, 0.45, glove); });
    L([x0, shY - 0.2], [hd[0], hd[1] + 0.6], skin, 0.7);
    D(hd, 1, skin);
    c.fillStyle = '#7a4a22'; c.beginPath(); c.arc(hd[0], hd[1] + 0.2, 0.95, 0.08 * Math.PI, 0.92 * Math.PI); c.fill();   // barba
    c.fillStyle = '#2b2b30'; c.fillRect(hd[0] - 0.5, hd[1] - 0.05 + bend * 0.12, 0.3, 0.3); c.fillRect(hd[0] + 0.22, hd[1] - 0.05 + bend * 0.12, 0.3, 0.3);
    helmet(hd, true, s);
    c.restore(); c.lineCap = 'butt'; return;
  }
  // ---- di profilo ----
  const X = v => x0 + s * v;
  let sw = 0, lean = 0.08, crouch = 0, psi = 0, piv = null;
  if (pose === 'chop') {
    // sw: 0 = ascia nel tronco, 1 = caricata dietro la spalla
    if (t < 0.1) sw = 0; else if (t < 0.56) sw = cutEase((t - 0.1) / 0.46); else if (t < 0.63) sw = 1;
    else if (t < CUT.hit) { const r = (t - 0.63) / (CUT.hit - 0.63); sw = 1 - r * r; } else sw = 0;
    const rec = t >= CUT.hit ? Math.sin((t - CUT.hit) * 60) * Math.exp(-(t - CUT.hit) * 22) * 0.12 : 0;   // contraccolpo
    lean = 0.62 - 1.0 * sw + rec; crouch = 0.45 * (1 - sw);
    psi = -1.1 + sw * 3.2 + rec;                                   // manico: in giù verso il piede del tronco -> in su dietro la spalla
    const bow = Math.sin(Math.PI * sw);
    piv = [X(1.9 - 2.4 * sw + 0.8 * bow), y0 - 4.9 - 1.8 * sw - 0.6 * bow + crouch * 0.4];
  }
  const cyc = pose === 'walk' ? t * 9.5 : 0, step = Math.sin(cyc);
  const hip = [X(0.3 * lean), y0 - 3.15 + crouch * 0.55 - (pose === 'walk' ? Math.abs(Math.cos(cyc)) * 0.18 : 0)];
  const neck = [hip[0] + s * (0.12 + lean * 1.25), hip[1] - 2.9 + Math.abs(lean) * 0.3];
  const head = [neck[0] + s * (0.22 + lean * 0.4), neck[1] - 1.3];
  const leg = (f, col, fw) => { const kn = [(hip[0] + f[0]) / 2 + s * (0.42 + crouch * 0.45 + fw), (hip[1] + f[1]) / 2 - 0.05]; L([hip[0], hip[1] - 0.1], kn, col, 1.08); L(kn, f, col, 0.98); bootAt(f, s); };
  const fB = pose === 'walk' ? [X(-step * 1.35), y0 - Math.max(0, Math.cos(cyc)) * 0.55] : [X(-1.2), y0 + 0.05];
  const fF = pose === 'walk' ? [X(step * 1.35), y0 - Math.max(0, -Math.cos(cyc)) * 0.55] : [X(1.25), y0 - 0.1];
  const sh = [neck[0], neck[1] + 0.55];
  const arm = (h, col, w) => { const el = [(sh[0] + h[0]) / 2 - s * 0.25, (sh[1] + h[1]) / 2 + 0.6]; L(sh, el, col, w); L(el, h, col, w - 0.08); D(h, 0.45, glove); };
  const axe = (p0, dir, lead) => {                                 // manico da p0 lungo dir, lama dalla parte di lead
    const E = [p0[0] + dir[0] * 3.7, p0[1] + dir[1] * 3.7];
    L([p0[0] - dir[0] * 0.5, p0[1] - dir[1] * 0.5], E, '#b07c46', 0.52);
    const Q = (a, b) => [E[0] + dir[0] * a + lead[0] * b, E[1] + dir[1] * a + lead[1] * b];
    F([Q(-0.55, -0.5), Q(0.5, -0.5), Q(0.5, 0.2), Q(-0.55, 0.2)], '#4a4f57');
    F([Q(-0.5, 0.2), Q(0.45, 0.2), Q(0.85, 1.55), Q(-0.9, 1.55)], '#d5dbe1');
    L(Q(-0.9, 1.55), Q(0.85, 1.55), '#ffffff', 0.25);
  };
  let hands = null, toolFn = null;
  if (pose === 'chop') {
    // la lama: caricata guarda in avanti e in su; piantata guarda il tronco. Tra le due il manico gira nelle mani
    // (la lama si vede di taglio e poi dall'altra parte), nel primo tratto del colpo e della ricarica
    const tw = -Math.cos(Math.PI * Math.min(1, sw / 0.35));
    const dir = [s * Math.cos(psi), -Math.sin(psi)], lead = [s * Math.sin(psi) * tw, Math.cos(psi) * tw], grip = 1.5 - 0.5 * sw;
    hands = [piv, [piv[0] + dir[0] * grip, piv[1] + dir[1] * grip]];
    toolFn = () => axe(piv, dir, lead);
  } else if (tool === 'saw') {                                     // motosega portata bassa in mano
    const h = [X(0.9 + (pose === 'walk' ? step * 0.25 : 0)), hip[1] + 0.35];
    hands = [[X(-0.5 - (pose === 'walk' ? step * 0.6 : 0)), hip[1] + 0.1], h];
    toolFn = () => sawDraw([h[0] + s * 0.5, h[1] + 0.55], [h[0] + s * 3.1, h[1] + 0.9]);
  } else if (pose === 'idle') {                                    // appoggiato all'ascia, che sta con la testa a terra
    const h = [X(1.35), y0 - 3.5];
    hands = [[X(-0.75), hip[1] + 0.1], h];
    toolFn = () => axe([h[0] + s * 0.02, h[1] - 0.3], [s * 0.06, 0.998], [s, 0]);
  } else {                                                         // cammina con l'ascia in spalla
    const h = [X(1.0), neck[1] + 1.6];
    hands = [[X(-0.5 - step * 0.6), hip[1] + 0.1], h];
    toolFn = () => axe(h, [-s * 0.78, -0.62], [-s * 0.62, 0.78]);
  }
  leg(fB, jeansD, 0);
  arm(hands[0], shirtD, 0.8);                                      // braccio lontano
  if (pose !== 'idle' && tool !== 'saw') toolFn();                 // l'ascia passa dietro la testa quando è caricata
  leg(fF, jeans, 0.05);
  // busto: una capsula inclinata, più scura dalla parte della schiena, quadri, bretella, cintura
  const tb = [hip[0], hip[1] - 0.75], tt = [neck[0], neck[1] + 0.85], ux = tt[0] - tb[0], uy = tt[1] - tb[1], ul = Math.hypot(ux, uy) || 1, px = -uy / ul * s, py = ux / ul * s;   // (px, py) = verso il petto
  L(tb, tt, shirt, 2.25);
  L([tb[0] - px * 0.62, tb[1] - py * 0.62], [tt[0] - px * 0.62, tt[1] - py * 0.62], shirtD, 0.95);
  c.strokeStyle = 'rgba(90,15,15,0.6)'; c.lineWidth = 0.2; c.beginPath();
  for (const k of [0.2, 0.62]) { const m = [tb[0] + ux * k, tb[1] + uy * k]; c.moveTo(m[0] - px * 0.95, m[1] - py * 0.95); c.lineTo(m[0] + px * 0.95, m[1] + py * 0.95); }
  c.moveTo(tb[0] + px * 0.35, tb[1] + py * 0.35); c.lineTo(tt[0] + px * 0.35, tt[1] + py * 0.35); c.stroke();
  L([tb[0] - px * 0.15, tb[1] - py * 0.15 + 0.5], [tt[0] - px * 0.2, tt[1] - py * 0.2 - 0.5], susp, 0.36);
  L([hip[0] - px * 1.0, hip[1] - py * 1.0 - 0.15], [hip[0] + px * 1.0, hip[1] + py * 1.0 - 0.15], '#2b2118', 0.42);
  // testa di profilo: barba e occhio dalla parte dove guarda
  L([neck[0], neck[1] + 0.3], [head[0], head[1] + 0.6], skin, 0.7);
  D(head, 1, skin);
  D([head[0] + s * 0.42, head[1] + 0.48], 0.62, '#7a4a22');
  c.fillStyle = skin; c.fillRect(head[0] + s * 0.95 - 0.25, head[1] - 0.05, 0.5, 0.45);   // naso
  c.fillStyle = '#2b2b30'; c.fillRect(head[0] + s * 0.5 - 0.15, head[1] - 0.25, 0.3, 0.3);
  helmet(head, false, s);
  if (pose === 'idle' || tool === 'saw') toolFn();
  arm(hands[1], shirt, 0.85);                                      // braccio vicino, sopra tutto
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
