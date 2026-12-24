// ---------- Infrastrutture più curate (richiesta dell'utente del 09/12: "migliora tutto") ----------
// Ponti, bocche dei tunnel, binari (con le curve vere), via del tram, fili della ferrovia elettrificata.
// Questo file si carica dopo render.js e trains.js e prende il posto delle loro funzioni di disegno
// (stessi nomi e stessi parametri, come services-bld.js). Foto: tools/dev/infra-shot.js.

// ===== Ponti =====
const BRG = {
  fasciaL: '#c4c1b9', fasciaR: '#a19e96', coping: '#e6e3dc', drip: '#6f6c66',
  col: { l: '#c3c0b8', r: '#9c9992', t: '#d6d3cc', plain: true },
  cap: { l: '#b5b2aa', r: '#8f8c85', t: '#cfccc5', plain: true },
  foot: { l: '#8e8b84', r: '#74726c', t: '#a3a099', plain: true },
  rail: '#e8ebee', post: '#7e848c', lamp: '#2f4a3c',
};
// picking (pixelHit) disegna su una tela 1x1: lì niente ombra a terra, se no "sotto il ponte" sembrerebbe il ponte
const brgPicking = c => c.canvas && c.canvas.width <= 2;

function drawBridgeSpan(c, x, y, b, i, noFront) {
  if (bridgePath(b) === 'footpath') { drawFootSpan(c, x, y, b, i, noFront); return; }   // ponte pedonale: passerella stretta (footpath.js)
  const h = deckCorners(b, i);
  const P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
  const Pd = (u, v, dz) => iso(x, y, u, v, heightIn(h, u, v) - dz);
  const alongU = DIRS[b.d].dx !== 0;
  const ground = Math.max(...cornerHeights(x, y));
  const under = game.map[y] && game.map[y][x];
  const water = under && under.type === T.WATER;
  const deckLow = heightIn(h, 0.5, 0.5) - DECK_T;
  const free = !(under && (under.path || under.building));
  // ombra dell'impalcato a terra / sull'acqua (un po' spostata verso destra-giù, la luce viene da sinistra)
  if (DETAIL && !brgPicking(c) && deckLow > ground + 0.1) {
    const g = (u, v) => iso(x, y, u, v, ground);
    const pts = alongU ? [g(0, 0.14), g(1, 0.14), g(1, 1), g(0, 1)] : [g(0.14, 0), g(1, 0), g(1, 1), g(0.14, 1)];
    c.fillStyle = water ? 'rgba(8,30,60,0.22)' : 'rgba(10,20,10,0.2)';
    c.beginPath(); pts.forEach((p, k) => k ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill();
  }
  // pila: due colonne con il plinto (in acqua il basamento con l'acqua che ci gira intorno) e il pulvino sotto l'impalcato
  if (deckLow > ground + 0.15 && free) {
    const capH = 3, colTop = (deckLow - ground) * STEP - capH;
    const cols = [0.2, 0.8].map(o => alongU ? [0.44, o - 0.065, 0.56, o + 0.065] : [o - 0.065, 0.44, o + 0.065, 0.56]);
    for (const [u0, v0, u1, v1] of cols) {   // dalla più lontana (indice piccolo) alla più vicina
      const fb = water ? 3 : 1.5;
      box(c, x, y, ground - (water ? 0.15 : 0), u0 - 0.025, v0 - 0.025, u1 + 0.025, v1 + 0.025, fb, BRG.foot);
      box(c, x, y, ground - (water ? 0.15 : 0) + fb / STEP, u0, v0, u1, v1, colTop - fb + (water ? 0.15 * STEP : 0), BRG.col);
      if (water && DETAIL && !brgPicking(c)) {   // anello d'acqua che si muove intorno alla pila
        const p = iso(x, y, (u0 + u1) / 2, (v0 + v1) / 2, ground), k = 1 + 0.15 * Math.sin(animT * 2 + x + y);
        c.strokeStyle = 'rgba(230,245,255,0.35)'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(p[0], p[1] + 0.5, 4.2 * k, 2.1 * k, 0, 0, Math.PI * 2); c.stroke();
        animSeen = true;
      }
    }
    const [cu0, cv0, cu1, cv1] = alongU ? [0.41, 0.07, 0.59, 0.93] : [0.07, 0.41, 0.93, 0.59];
    box(c, x, y, ground + colTop / STEP, cu0, cv0, cu1, cv1, capH, BRG.cap);
  }
  // fianco che si vede: trave di cemento con la copertina chiara in alto, la riga d'ombra e il gocciolatoio sotto
  const face = alongU ? [P(0, 1), P(1, 1), Pd(1, 1, DECK_T), Pd(0, 1, DECK_T)] : [P(1, 0), P(1, 1), Pd(1, 1, DECK_T), Pd(1, 0, DECK_T)];
  poly(c, face, alongU ? BRG.fasciaL : BRG.fasciaR);
  if (DETAIL) {
    const [A, B] = alongU ? [[0, 1], [1, 1]] : [[1, 0], [1, 1]];
    poly(c, [P(...A), P(...B), Pd(...B, 0.09), Pd(...A, 0.09)], BRG.coping);
    aline(c, Pd(...A, 0.12), Pd(...B, 0.12), '#000000', 0.18, 0.8);
    aline(c, Pd(...A, DECK_T), Pd(...B, DECK_T), BRG.drip, 0.8, 1);
    aline(c, Pd(...A, 0.12), Pd(...A, DECK_T), '#000000', 0.12, 0.6);   // giunto tra un tratto e l'altro
  }
  const kid = b.open && i === b.n - 1 ? bridgeKid(b) : null;   // dalla punta parte un ponte di lato: qui l'angolo (bridges.js)
  const bp = bridgePath(b), hw = bp === 'highway' || bp === 'motorway', openEnd = b.open && i === b.n - 1 && !RAMP.tips.has(b.id) && !kid;   // niente transenna se dalla punta parte una curva (elevated.js)
  if (PATHS[bp] && PATHS[bp].net !== 'road') { drawRailDeck(c, x, y, b, P, alongU, bp, noFront); if (openEnd) brgOpenEnd(c, P, Pd, b.d); return; }   // ponte dei binari o del tram
  const pair = PATHS[bp] && PATHS[bp].pair;
  poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], hw ? HW_COLORS[0] : DECK.top);
  const links = [0, 1, 2, 3].map(d => d === b.d || d === (b.d + 2) % 4);
  if (kid) { links[b.d] = false; links[kid.d] = true; }   // la strada gira
  let pairL = -1;
  if (pair) {
    const head = game.map[b.y0] && game.map[b.y0][b.x0];
    const dir = head && head.path === bp && head.dir != null ? head.dir : b.d;
    pairL = (dir + 3) % 4;
    drawPairRoad(c, P, links, { path: bp, dir }, x, y, DETAIL, true);
  } else if (hw) drawHighway(c, P, links, x, y, DETAIL); else drawRoad(c, P, links, x, y, true);
  // parapetto: corrimano e traversa su montanti fitti (l'autostrada ha già il guardrail); un lampione ogni due tile dietro
  const sides = (alongU ? [[[0, 0.03], [1, 0.03], 0], [[0, 0.97], [1, 0.97], 2]] : [[[0.03, 0], [0.03, 1], 3], [[0.97, 0], [0.97, 1], 1]])
    .filter(([, , e]) => (!pair || (e !== pairL && bp !== 'motorway')) && !(kid && e === kid.d));   // niente parapetto dove continua il ponte di lato
  for (const [A, B, e] of sides) brgRailing(c, P(...A), P(...B), e === 0 || e === 3);
  if (DETAIL && !brgPicking(c) && !hw && (i & 1) === 0 && sides.length) {
    const back = sides.find(s => s[2] === 0 || s[2] === 3) || sides[0];
    const [A, B] = back, m = P((A[0] + B[0]) / 2, (A[1] + B[1]) / 2);
    const toC = P(0.5, 0.5), dx = (toC[0] - m[0]) * 0.32, dy = (toC[1] - m[1]) * 0.32;
    aline(c, m, [m[0], m[1] - 15], BRG.lamp, 1, 1.1);
    aline(c, [m[0], m[1] - 15], [m[0] + dx, m[1] - 15 + dy], BRG.lamp, 1, 0.9);
    c.fillStyle = '#fff3b0'; c.fillRect(m[0] + dx - 1.1, m[1] - 15 + dy, 2.2, 0.9);
  }
  if (openEnd) brgOpenEnd(c, P, Pd, b.d);
  if (kid) brgClosedEnd(c, P, Pd, b.d);
}
// punta di un ponte che finisce per aria (strada alzata, bridges.js): la testata dell'impalcato e una transenna
// bianca e rossa, così si capisce che lì la strada non continua ancora
function brgOpenEnd(c, P, Pd, d) {
  const [A, B] = d === 1 ? [[1, 0], [1, 1]] : d === 3 ? [[0, 0], [0, 1]] : d === 2 ? [[0, 1], [1, 1]] : [[0, 0], [1, 0]];
  if (d === 1 || d === 2) poly(c, [P(...A), P(...B), Pd(...B, DECK_T), Pd(...A, DECK_T)], d === 2 ? BRG.fasciaL : BRG.fasciaR);   // la testata, se guarda verso lo schermo
  const a = P(...A), b = P(...B), n = 6, at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (const t of [0.06, 0.5, 0.94]) { const p = at(t); aline(c, p, [p[0], p[1] - 4.4], '#3d4249', 1, 0.9); }
  for (let k = 0; k < n; k++) {
    const p = at(0.04 + 0.92 * k / n), q = at(0.04 + 0.92 * (k + 1) / n);
    c.fillStyle = k % 2 ? '#f4f4ef' : '#d8402f';
    c.beginPath(); c.moveTo(p[0], p[1] - 4.6); c.lineTo(q[0], q[1] - 4.6); c.lineTo(q[0], q[1] - 2.2); c.lineTo(p[0], p[1] - 2.2); c.closePath(); c.fill();
  }
}
// angolo di un ponte che gira per aria: in fondo la testata e il parapetto (al posto della transenna)
function brgClosedEnd(c, P, Pd, d) {
  const [A, B] = d === 1 ? [[1, 0], [1, 1]] : d === 3 ? [[0, 0], [0, 1]] : d === 2 ? [[0, 1], [1, 1]] : [[0, 0], [1, 0]];
  if (d === 1 || d === 2) poly(c, [P(...A), P(...B), Pd(...B, DECK_T), Pd(...A, DECK_T)], d === 2 ? BRG.fasciaL : BRG.fasciaR);
  const k = d === 1 || d === 2 ? 0.97 : 0.03, R = d === 1 || d === 3 ? [[k, 0], [k, 1]] : [[0, k], [1, k]];
  brgRailing(c, P(...R[0]), P(...R[1]), d === 0 || d === 3);
}
// parapetto tra due punti dell'impalcato: montanti scuri, traversa e corrimano chiaro con l'ombra
function brgRailing(c, a, b, back) {
  const up = (p, z) => [p[0], p[1] - z];
  const n = DETAIL ? 8 : 3;
  for (let k = 0; k <= n; k++) {
    const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
    aline(c, q, up(q, 3.6), BRG.post, back ? 0.8 : 1, 0.7);
  }
  if (DETAIL) aline(c, up(a, 1.9), up(b, 1.9), BRG.post, 0.8, 0.5);
  aline(c, up(a, 3.6), up(b, 3.6), BRG.rail, 1, 1);
  if (DETAIL) aline(c, up(a, 3.1), up(b, 3.1), '#000000', 0.25, 0.4);
}
// ringhiera dei ponti dei binari e del tram (stessa dell'impalcato stradale)
function railDeckRailing(c, P, alongU, front) {
  const k = front ? 0.96 : 0.04, A = alongU ? [0, k] : [k, 0], B = alongU ? [1, k] : [k, 1];
  brgRailing(c, P(...A), P(...B), !front);
}

// ===== Bocca del tunnel =====
// muro di pietra a conci sul fianco della collina, arco di conci chiari con la chiave, galleria buia
// con le luci arancioni dentro; solo sui lati che si vedono (1 e 2)
function drawPortal(c, x, y, face, floor) {
  if (face !== 1 && face !== 2) return;
  const [k1, k2] = EDGES[face];
  const [u1, v1] = CORNERS[k1], [u2, v2] = CORNERS[k2];
  const at = (f, z) => iso(x, y, u1 + (u2 - u1) * f, v1 + (v2 - v1) * f, floor + z);
  const arch = (f0, f1, zs, zt, n = 10) => { const pts = []; for (let k = 0; k <= n; k++) { const f = f0 + (f1 - f0) * k / n; pts.push(at(f, zs + (zt - zs) * Math.sin(Math.PI * k / n))); } return pts; };
  const hill = Math.max(0.6, game.map[y][x].elev - floor), s = Math.max(0.75, Math.min(1, hill / 1.5));
  const H = Math.max(Math.min(hill, 1.9), 1.65 * s);   // il muro di testa può sporgere sopra il pendio
  const lit = face === 2, wall = lit ? '#c4bdad' : '#a59e8f', dark = lit ? '#a8a091' : '#8b8476';
  poly(c, [at(0.0, 0), at(1.0, 0), at(1.0, H), at(0.0, H)], wall);   // muro
  if (DETAIL) {
    for (let z = 0.25, r = 0; z < H - 0.05; z += 0.25, r++) {          // file di conci
      aline(c, at(0, z), at(1, z), '#000000', 0.12, 0.6);
      for (let f = (r % 2 ? 0.06 : 0); f < 1; f += 0.12) if (f > 0) aline(c, at(f, z - 0.25), at(f, z), '#000000', 0.1, 0.5);
    }
    poly(c, [at(-0.02, H + 0.12), at(1.02, H + 0.12), at(1.02, H), at(-0.02, H)], lit ? '#ddd6c6' : '#bdb6a6');   // copertina
    aline(c, at(-0.02, H + 0.12), at(1.02, H + 0.12), '#ffffff', 0.35, 0.6);
    aline(c, at(0, 0), at(0, H), '#000000', 0.3, 0.6); aline(c, at(1, 0), at(1, H), '#000000', 0.3, 0.6);
  }
  const ring = arch(0.08, 0.92, 0.6 * s, 1.42 * s);
  poly(c, [at(0.08, 0), ...ring, at(0.92, 0)], lit ? '#e2dccd' : '#c4bdae');   // arco di conci
  const hole = arch(0.15, 0.85, 0.52 * s, 1.22 * s);
  poly(c, [at(0.15, 0), ...hole, at(0.85, 0)], '#17181f');
  poly(c, [at(0.24, 0), ...arch(0.24, 0.76, 0.46 * s, 1.0 * s), at(0.76, 0)], '#0b0b10');   // più dentro: più buio
  if (DETAIL) {
    for (let k = 1; k < 10; k++) aline(c, hole[k], ring[k], '#000000', 0.22, 0.5);    // giunti dei conci
    const kt = ring[5], kh = hole[5];                                                // chiave dell'arco
    const kq = [[kh[0] - 1.1, kh[1]], [kh[0] + 1.1, kh[1]], [kt[0] + 1.4, kt[1] - 0.5], [kt[0] - 1.4, kt[1] - 0.5]];
    c.fillStyle = lit ? '#efe9dc' : '#d2cbbc'; c.beginPath(); kq.forEach((p, j) => j ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill();
    c.strokeStyle = dark; c.lineWidth = 0.5; c.stroke();
    for (const f of [0.34, 0.5, 0.66]) { const p = at(f, 0.92 * s); c.fillStyle = '#ffb347'; c.fillRect(p[0] - 0.6, p[1] - 0.3, 1.2, 0.6); }   // luci dentro
    aline(c, at(0.15, 0.02), at(0.85, 0.02), '#2c2c34', 1, 1);
  }
}

// ===== Binari =====
// Massicciata con le scarpate, traversine fitte con la luce, rotaie con l'ombra e il riflesso.
// Nei tile con due bracci ad angolo il binario curva davvero (arco di raggio 0.5 attorno all'angolo, come i treni).
// railSegs(arms) = tratti da disegnare: ognuno è f(s, o) -> [u, v] (s lungo il tratto 0..1, o di lato) e la lunghezza
function railSegs(links) {
  let arms = [0, 1, 2, 3].filter(d => links[d]);
  if (arms.length === 0) arms = [1, 3];
  else if (arms.length === 1) arms.push((arms[0] + 2) % 4);
  if (arms.length === 2 && arms[0] % 2 !== arms[1] % 2) {   // curva
    const [a, b] = arms, C = [0.5 + 0.5 * (DIRS[a].dx + DIRS[b].dx), 0.5 + 0.5 * (DIRS[a].dy + DIRS[b].dy)];
    const A = MID_UV[a], B = MID_UV[b];
    const t0 = Math.atan2(A[1] - C[1], A[0] - C[0]); let t1 = Math.atan2(B[1] - C[1], B[0] - C[0]);
    if (t1 - t0 > Math.PI) t1 -= 2 * Math.PI; if (t0 - t1 > Math.PI) t1 += 2 * Math.PI;
    return [{ len: Math.PI / 4, f: (s, o) => { const t = t0 + (t1 - t0) * s, r = 0.5 + o * Math.sign(t1 - t0); return [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]; } }];
  }
  if (arms.length === 2) {   // dritto da un lato all'altro
    const d = arms[0], D = DIRS[d];
    return [{ len: 1, f: (s, o) => D.dx ? [0.5 + D.dx * (0.5 - s), 0.5 + o] : [0.5 + o, 0.5 + D.dy * (0.5 - s)] }];
  }
  return arms.map(d => { const D = DIRS[d]; return { len: 0.5, f: (s, o) => D.dx ? [0.5 + D.dx * s * 0.5, 0.5 + o] : [0.5 + o, 0.5 + D.dy * s * 0.5] }; });
}
// striscia lungo un tratto tra due scostamenti laterali
function segBand(c, P, seg, o0, o1, col, n) {
  n = n || (seg.len > 0.6 ? 10 : 4);
  const pts = [];
  const S = k => -0.05 + 1.1 * k / n;   // un filo oltre i bordi del tile: niente righe chiare tra un tile e l'altro
  for (let k = 0; k <= n; k++) pts.push(P(...seg.f(S(k), o0)));
  for (let k = n; k >= 0; k--) pts.push(P(...seg.f(S(k), o1)));
  c.fillStyle = col; c.beginPath(); pts.forEach((p, j) => j ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill();   // senza bordo: il bordo copriva la fine delle rotaie del tile prima
}
function segLine(c, P, seg, o, col, alpha, w, n) {
  n = n || (seg.len > 0.6 ? 10 : 3);
  c.save(); c.globalAlpha *= alpha; c.strokeStyle = col; c.lineWidth = w; c.beginPath();
  for (let k = 0; k <= n; k++) { const p = P(...seg.f(-0.05 + 1.1 * k / n, o)); k ? c.lineTo(...p) : c.moveTo(...p); }
  c.stroke(); c.restore();
}
function drawRail(c, P, links) {
  const segs = railSegs(links), many = segs.length > 2;
  for (const sg of segs) segBand(c, P, sg, -0.33, 0.33, '#7a7062');   // scarpata della massicciata
  if (many) poly(c, [P(0.17, 0.17), P(0.83, 0.17), P(0.83, 0.83), P(0.17, 0.83)], '#7a7062');
  for (const sg of segs) segBand(c, P, sg, -0.27, 0.27, BALLAST);
  if (many) poly(c, [P(0.23, 0.23), P(0.77, 0.23), P(0.77, 0.77), P(0.23, 0.77)], BALLAST);
  if (DETAIL) for (let i = 0; i < 14; i++) {   // ghiaia
    const sg = segs[i % segs.length], p = P(...sg.f(((i * 37) % 13) / 13, ((i * 53) % 9) / 9 * 0.5 - 0.25));
    c.fillStyle = i % 3 ? '#a59a8a' : '#625a4e'; c.fillRect(p[0], p[1], 0.6, 0.5);
  }
  for (const sg of segs) {   // traversine
    const n = Math.max(2, Math.round(sg.len * 7));
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) / n, ds = 0.035 / sg.len;
      const q = [P(...sg.f(s - ds, -0.22)), P(...sg.f(s + ds, -0.22)), P(...sg.f(s + ds, 0.22)), P(...sg.f(s - ds, 0.22))];
      if (DETAIL) { c.fillStyle = SLEEPER; c.beginPath(); q.forEach((p, j) => j ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill(); aline(c, q[0], q[3], '#8a6440', 0.8, 0.5); }
      else line(c, P(...sg.f(s, -0.22)), P(...sg.f(s, 0.22)), SLEEPER);
    }
  }
  for (const sg of segs) for (const o of [-0.12, 0.12]) {   // rotaie: ombra, anima scura, testa d'acciaio lucida
    if (DETAIL) segLine(c, P, sg, o + 0.025, '#3a3e44', 0.7, 0.9);
    segLine(c, P, sg, o, '#8c939b', 1, 1);
    if (DETAIL) segLine(c, P, sg, o - 0.012, STEEL, 1, 0.5);
  }
}
// via del tram: lastre di pietra, striscia d'erba tra le rotaie (anche in curva), rotaie a gola
function drawTramTile(c, P, links, x, y, detail, noWire) {
  const segs = railSegs(links);
  const rect = (u0, v0, u1, v1, col) => poly(c, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], col);
  rect(0, 0, 1, 1, '#aca79c');
  if (detail) for (let k = 1; k < 4; k++) { aline(c, P(k / 4, 0), P(k / 4, 1), '#98948a', 0.45, 0.7); aline(c, P(0, k / 4), P(1, k / 4), '#98948a', 0.45, 0.7); }
  if (detail) for (let i = 0; i < 6; i++) { const u = fieldHash(x, y, i), v = fieldHash(y, x, i + 7); const q = P(0.1 + u * 0.8, 0.1 + v * 0.8); c.fillStyle = i % 2 ? '#bab5aa' : '#9d988d'; c.fillRect(q[0], q[1], 1.2, 0.6); }
  for (const sg of segs) segBand(c, P, sg, -0.2, 0.2, '#c2bdb1');           // cordoli chiari lungo i binari
  for (const sg of segs) segBand(c, P, sg, -0.12, 0.12, '#4f8f3c');          // erba
  if (segs.length > 2) rect(0.38, 0.38, 0.62, 0.62, '#4f8f3c');
  if (detail) for (const sg of segs) for (let k = 0; k < 5; k++) {           // ciuffi d'erba più chiari
    const p = P(...sg.f((k + 0.5) / 5, ((k * 7) % 5) / 5 * 0.16 - 0.08)); c.fillStyle = '#6cae4c'; c.fillRect(p[0], p[1] - 0.6, 0.7, 1.2);
  }
  for (const sg of segs) for (const o of [-0.14, 0.14]) {
    if (detail) segLine(c, P, sg, o + 0.02, '#4a4e55', 0.75, 1);             // gola della rotaia
    segLine(c, P, sg, o, STEEL, 1, 0.9);
  }
  for (let d = 0; d < 4; d++) if (!links[d]) { const [A, B] = EDGE_UV[d]; aline(c, P(...A), P(...B), '#d6d2c6', 0.8, 1); }
  if (!noWire) drawWires(c, P, links, x, y, detail);
}
// filo di contatto e fune portante sopra il binario (nelle curve seguono l'arco a tratti, come quelli veri);
// palo a mensola un tile sì e uno no dal lato di dietro, con il plinto, il tirante e gli isolatori
function drawWires(c, P, links, x, y, detail, noPole) {
  const segs = railSegs(links);
  const up = (p, z) => [p[0], p[1] - z];
  const mid = segs.length === 1 && segs[0].len < 1 ? segs[0].f(0.5, 0) : [0.5, 0.5];
  const onTrack = (u, v) => segs.some(sg => { for (let k = 0; k <= 8; k++) { const q = sg.f(k / 8, 0); if (Math.hypot(q[0] - u, q[1] - v) < 0.28) return true; } return false; });
  const arms = wireArms(links);
  if (!noPole && (((x + y) & 1) === 0 || arms.length !== 2 || arms[0] % 2 !== arms[1] % 2)) {
    const spot = [[0.5, 0.05], [0.05, 0.5], [0.06, 0.06], [0.94, 0.06], [0.06, 0.94]].find(([u, v]) => !onTrack(u, v));
    if (spot) {
      const B = P(...spot), T = up(B, WIRE_Z + 6), C = P(...mid);
      if (detail) { c.fillStyle = '#8a8a86'; c.fillRect(B[0] - 1.6, B[1] - 0.9, 3.2, 1.8); c.fillStyle = '#a5a5a0'; c.fillRect(B[0] - 1.6, B[1] - 0.9, 3.2, 0.6); }
      aline(c, B, T, '#58606a', 1, 1.5);
      if (detail) aline(c, [B[0] + 0.45, B[1]], [T[0] + 0.45, T[1]], '#9aa2ab', 0.6, 0.5);
      aline(c, up(B, WIRE_Z + 4.5), up(C, WIRE_Z + 3), '#58606a', 1, 0.9);     // mensola
      aline(c, up(B, WIRE_Z + 0.5), up(C, WIRE_Z + 0.2), '#58606a', 0.8, 0.7);  // tirante
      if (detail) { const a = up(B, WIRE_Z + 4.5), b = up(C, WIRE_Z + 3), q = [a[0] + (b[0] - a[0]) * 0.2, a[1] + (b[1] - a[1]) * 0.2];   // isolatore
        c.fillStyle = '#7f6a5a'; c.fillRect(q[0] - 0.5, q[1] - 0.4, 1, 0.9); }
    }
  }
  for (const sg of segs) {   // fune portante (più su, a catenaria) e filo di contatto, con i pendini
    const n = sg.len > 0.6 ? 6 : 3;
    const W = k => up(P(...sg.f(k / n, 0)), WIRE_Z), Ca = k => up(P(...sg.f(k / n, 0)), WIRE_Z + 2.4 - 0.8 * Math.sin(Math.PI * k / n));
    c.strokeStyle = 'rgba(43,43,48,0.85)'; c.lineWidth = 0.5; c.beginPath(); for (let k = 0; k <= n; k++) { const p = W(k); k ? c.lineTo(...p) : c.moveTo(...p); } c.stroke();
    if (detail) {
      c.strokeStyle = 'rgba(40,42,48,0.45)'; c.lineWidth = 0.4; c.beginPath(); for (let k = 0; k <= n; k++) { const p = Ca(k); k ? c.lineTo(...p) : c.moveTo(...p); } c.stroke();
      for (let k = 1; k < n; k++) aline(c, W(k), Ca(k), '#3a3a40', 0.25, 0.4);
    }
  }
}

// ===== Tralicci e pali della luce =====
// Traliccio: plinti di cemento, quattro gambe che si stringono fino alla "vita" e poi salgono dritte, controventi
// a X sulle facce che si vedono, due mensole a traliccio (corrente sopra, a triangolo) con le catene di isolatori
// a dischi che pendono, cimino in cima per la fune di guardia, cartello di pericolo. Stessi punti dei fili di prima
// (pylonArmEnds: PYLON_ARM - 3 = fondo della catena di isolatori).
function drawPylon(c, x, y, base, armV, onWater) {
  if (onWater) {
    box(c, x, y, base - 0.15, 0.2, 0.2, 0.8, 0.8, 0.15 * STEP + 3, { l: '#a3a39b', r: '#86867f', t: '#bcbcb4', plain: true });
    base += 3 / STEP;
  }
  const P = (u, v, h) => iso(x, y, u, v, base + h / STEP);
  const ln = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); };
  const D = '#4a4f57', L = '#9aa1aa', M = '#6c727b', WAIST = 24;
  const half = h => h <= WAIST ? 0.25 - 0.17 * (h / WAIST) : 0.08 - 0.02 * ((h - WAIST) / (PYLON_TOP - WAIST));
  const leg = (su, sv, h) => { const w = half(h); return P(0.5 + su * w, 0.5 + sv * w, h); };
  if (DETAIL) {   // ombra e plinti
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.beginPath();
    for (const [u, v] of [[0.22, 0.22], [0.78, 0.22], [0.86, 0.86], [0.22, 0.78]]) c.lineTo(...P(u, v, 0)); c.closePath(); c.fill();
    if (!onWater) for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const u = 0.5 + su * 0.25, v = 0.5 + sv * 0.25; box(c, x, y, base, u - 0.04, v - 0.04, u + 0.04, v + 0.04, 1.6, { l: '#b8b5ad', r: '#96938c', t: '#cfccc4', plain: true }); }
  }
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  const lv = [0, 8, 16, WAIST, 31, PYLON_ARM, 39, PYLON_TOP];
  const face = (a, b, back) => {   // controventi a X e traversi di una faccia
    for (let i = 0; i < lv.length - 1; i++) {
      ln(leg(...a, lv[i]), leg(...b, lv[i + 1]), back ? '#5c626b' : D, 0.45);
      ln(leg(...b, lv[i]), leg(...a, lv[i + 1]), back ? '#5c626b' : D, 0.45);
      ln(leg(...a, lv[i + 1]), leg(...b, lv[i + 1]), back ? M : L, 0.5);
    }
  };
  if (DETAIL) { face([-1, -1], [1, -1], true); face([-1, -1], [-1, 1], true); }   // facce dietro, più scure
  for (const [su, sv] of legs) {
    const front = su + sv > 0;
    for (let i = 0; i < lv.length - 1; i++) ln(leg(su, sv, lv[i]), leg(su, sv, lv[i + 1]), front ? L : D, DETAIL ? 1.1 : 1.3);
  }
  if (DETAIL) { face([-1, 1], [1, 1], false); face([1, -1], [1, 1], false); }
  // mensole a traliccio: corrente sotto dritto, corrente sopra a triangolo, diagonali; catene di isolatori
  for (const [h, len] of [[PYLON_ARM, 0.42], [PYLON_ARM + 7, 0.3]]) {
    for (const s of [-1, 1]) {
      const tip = armV ? P(0.5, 0.5 + s * len, h) : P(0.5 + s * len, 0.5, h);
      const root = armV ? P(0.5, 0.5 + s * 0.07, h) : P(0.5 + s * 0.07, 0.5, h);
      const rootUp = armV ? P(0.5, 0.5 + s * 0.06, h + 4) : P(0.5 + s * 0.06, 0.5, h + 4);
      ln(root, tip, L, 1.1); ln(rootUp, tip, M, 0.8);
      if (DETAIL) for (const f of [0.33, 0.66]) {
        const q = [root[0] + (tip[0] - root[0]) * f, root[1] + (tip[1] - root[1]) * f], r2 = [rootUp[0] + (tip[0] - rootUp[0]) * f, rootUp[1] + (tip[1] - rootUp[1]) * f];
        ln(q, r2, D, 0.4);
      }
      // catena di isolatori (dischi alternati chiari e azzurrini) e morsetto
      ln(tip, [tip[0], tip[1] + 3.2], '#5c626b', 0.5);
      if (DETAIL) for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#b9d3dc' : '#e8eef1'; c.beginPath(); c.ellipse(tip[0], tip[1] + 0.6 + k * 0.7, 0.9, 0.35, 0, 0, Math.PI * 2); c.fill(); }
      else { c.fillStyle = '#d9dde2'; c.fillRect(tip[0] - 0.7, tip[1], 1.4, 3); }
    }
  }
  ln(P(0.5, 0.5, PYLON_TOP), P(0.5, 0.5, PYLON_TOP + 5), L, 1);   // cimino
  if (DETAIL) {
    const s = P(0.5 + 0.21, 0.5 + 0.21, 5);   // cartello di pericolo sulla gamba davanti
    c.fillStyle = '#f2d23c'; c.fillRect(s[0] - 1.3, s[1] - 1.6, 2.6, 2.2); c.fillStyle = '#c8302a'; c.fillRect(s[0] - 0.3, s[1] - 1.2, 0.6, 1.4);
  }
}

// Palo della luce di legno: base catramata, venature, pioli per salire, traversa con tre isolatori di vetro verde,
// ogni tanto il trasformatore grigio (secondo il posto), cavo che scende nel pozzetto se è collegato alla strada
function drawPole(c, x, y, base, armV, feed) {
  const P = (u, v, h) => iso(x, y, u, v, base + h / STEP);
  const ln = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); };
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(...P(0.56, 0.56, 0), 3, 1.5, 0, 0, Math.PI * 2); c.fill();
  if (feed) {
    const u = 0.5 + feed[0] * 0.28, v = 0.5 + feed[1] * 0.28;
    box(c, x, y, base, u - 0.1, v - 0.1, u + 0.1, v + 0.1, 2, { l: '#9a9a92', r: '#7f7f78', t: '#b4b4ac', plain: true });
    if (DETAIL) { const q = P(u, v, 2); c.fillStyle = '#6b6b64'; c.fillRect(q[0] - 1.2, q[1] - 0.4, 2.4, 0.8); }
  }
  const B = P(0.5, 0.5, 0), T = P(0.5, 0.5, POLE_TOP + 2);
  ln(B, T, '#4a3020', 2.8);
  ln([B[0] + 0.3, B[1]], [T[0] + 0.3, T[1]], '#80593a', 1.3);
  if (DETAIL) {
    ln(B, P(0.5, 0.5, 4), '#2a1e16', 2.9);                                     // base catramata
    for (let h = 7; h < POLE_TOP - 2; h += 3) { const p = P(0.5, 0.5, h); ln([p[0] - 1.9, p[1]], [p[0] - 1.1, p[1]], '#8a9098', 0.5); }   // pioli
    ln([B[0] - 0.4, B[1] - 6], [T[0] - 0.4, T[1] + 3], '#5a3b25', 0.4);         // venatura
  }
  const A = armV ? P(0.5, 0.26, POLE_TOP) : P(0.26, 0.5, POLE_TOP), Bb = armV ? P(0.5, 0.74, POLE_TOP) : P(0.74, 0.5, POLE_TOP);
  ln(A, Bb, '#5e3f27', 1.7);
  if (DETAIL) ln([A[0], A[1] - 0.6], [Bb[0], Bb[1] - 0.6], '#8a6440', 0.5);
  const M = P(0.5, 0.5, POLE_TOP + 2);
  for (const p of [A, Bb, M]) {   // isolatori di vetro verde
    c.fillStyle = '#5e8f7a'; c.fillRect(p[0] - 0.8, p[1] - 2.4, 1.6, 2.4);
    if (DETAIL) { c.fillStyle = '#a9d8c4'; c.fillRect(p[0] - 0.8, p[1] - 2.4, 0.6, 2.4); }
  }
  if (DETAIL && fieldHash(x, y, 3) > 0.62) {   // trasformatore sul palo
    const q = P(0.5, 0.5, POLE_TOP - 7), w = 2.2, h = 4.5;
    c.fillStyle = '#8e959c'; c.fillRect(q[0] + 0.8, q[1] - h, w, h);
    c.fillStyle = '#b8bec5'; c.fillRect(q[0] + 0.8, q[1] - h, 0.8, h);
    c.fillStyle = '#5c636a'; c.fillRect(q[0] + 0.6, q[1] - h - 0.6, w + 0.4, 0.7);
  }
  if (feed) {
    const u = 0.5 + feed[0] * 0.28, v = 0.5 + feed[1] * 0.28;
    const top = P(0.5 + feed[0] * 0.05, 0.5 + feed[1] * 0.05, POLE_TOP - 1), mid = P(0.5 + feed[0] * 0.05, 0.5 + feed[1] * 0.05, 3), bot = P(u, v, 2);
    c.strokeStyle = '#1e1e22'; c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(...top); c.lineTo(...mid); c.lineTo(...bot); c.stroke();
  }
}

// ===== Semafori e cartelli di stop =====
// Semaforo: palo con la base, cassetta con le tre luci tonde e le visiere; la faccia con le luci guarda chi arriva
// (si vede solo se è girata verso lo schermo, altrimenti si vede il retro scuro con la piastra), la luce accesa fa
// l'alone. Stop: ottagono rosso col bordo bianco e la scritta, dietro grigio. d = senso di marcia di chi arriva.
function drawJunctionSign(c, J, d, base) {
  const facing = d === 0 || d === 3;   // la faccia (verso chi arriva, -d) guarda lo schermo
  const side = d === 0 || d === 2 ? -1 : 1;   // per schiacciare un po' la cassetta nel verso giusto
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(base[0] + 1, base[1] + 0.3, 1.8, 0.8, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#4a4e55'; c.fillRect(base[0] - 0.9, base[1] - 1, 1.8, 1.2);   // base del palo
  if (J.type === 'light') {
    const mine = J.allRed <= 0 && J.phase === d % 2, yellow = mine && J.amber > 0, green = mine && !yellow;
    c.strokeStyle = '#3a3e45'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(base[0], base[1]); c.lineTo(base[0], base[1] - 9.5); c.stroke();
    c.strokeStyle = '#7a8088'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(base[0] + 0.3, base[1]); c.lineTo(base[0] + 0.3, base[1] - 9.5); c.stroke();
    const x0 = base[0] - 1.3, y0 = base[1] - 14.8, w = 2.6, h = 6;
    c.fillStyle = '#121318'; c.fillRect(x0 + side * 0.5, y0 + 0.3, w, h);   // fianco della cassetta
    c.fillStyle = facing ? '#24262e' : '#30333b'; c.fillRect(x0, y0, w, h);
    if (facing) {
      const lamps = [[!mine, '#ff4a3a', '#4a2422'], [yellow, '#ffd23a', '#4a4024'], [green, '#5aff7a', '#1f3a26']];
      lamps.forEach(([on, colOn, colOff], k) => {
        const cy = y0 + 1.1 + k * 1.9;
        if (on && DETAIL) { c.fillStyle = colOn + '55'; c.beginPath(); c.arc(base[0], cy, 1.7, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = on ? colOn : colOff; c.beginPath(); c.arc(base[0], cy, 0.72, 0, Math.PI * 2); c.fill();
        if (DETAIL) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(base[0] - 0.4, cy - 0.5, 0.35, 0.3); c.strokeStyle = '#08090c'; c.lineWidth = 0.35; c.beginPath(); c.arc(base[0], cy, 0.95, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }   // riflesso e visiera
      });
    } else if (DETAIL) { c.fillStyle = '#4a4e57'; c.fillRect(x0 + 0.5, y0 + 0.6, w - 1, h - 1.2); }   // piastra dietro
    c.fillStyle = '#e6c23a'; if (DETAIL && facing) { c.fillRect(x0 - 0.35, y0 - 0.1, 0.35, h + 0.2); c.fillRect(x0 + w, y0 - 0.1, 0.35, h + 0.2); }   // bordo giallo
    animSeen = true;
  } else {
    c.strokeStyle = '#8a9098'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(base[0], base[1]); c.lineTo(base[0], base[1] - 8); c.stroke();
    const cx = base[0], cy = base[1] - 9.6, R = 2.2;
    const oct = r => { c.beginPath(); for (let i = 0; i < 8; i++) { const an = Math.PI / 8 + i * Math.PI / 4; c.lineTo(cx + Math.cos(an) * r * 0.78, cy + Math.sin(an) * r); } c.closePath(); };
    if (facing) {
      c.fillStyle = '#ffffff'; oct(R); c.fill();
      c.fillStyle = '#d32f2f'; oct(R - 0.35); c.fill();
      if (DETAIL) { c.fillStyle = '#ffffff'; for (let k = 0; k < 4; k++) c.fillRect(cx - 1.2 + k * 0.62, cy - 0.35, 0.42, 0.7); }   // STOP
    } else { c.fillStyle = '#9aa0a8'; oct(R); c.fill(); c.fillStyle = '#7d838b'; c.fillRect(cx - 0.25, cy - R + 0.3, 0.5, 2 * R - 0.6); }
  }
}
