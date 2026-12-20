// Settore agroalimentare disegnato con molti più dettagli (richiesta dell'utente del 07/12, dopo la prova del
// supermercato): fattoria, allevamenti, magazzino (anche quello delle merci), fabbrica alimentare, caseificio,
// macello, panificio e supermercato. Davanti (v grande) c'è l'entrata; i pezzi sono descritti senza rotazione.
// Usa gli aiuti di shops.js (sbP, sbSeen, sbFill, sbOnFace, sbAwning...) dopo agSet().

function agSet(c, ax, ay, base, r) { SB_R = r; SB_X = ax; SB_Y = ay; SB_B = base; R_C = c; }
const agP = (u, v, z) => sbP(u, v, SB_B + (z || 0) / STEP);
const AGC = {
  concrete: hflat('#c9c6bd', '#a8a59c', '#dcd9d0'),
  steel: hflat('#c8cdd2', '#a3a9af', '#dfe3e6'),
  dark: hflat('#4a4f57', '#3a3f47', '#5a5f67'),
  wood: hflat('#b98a52', '#9a6e3c', '#c99a62'),
  hay: hflat('#e0bc52', '#bf9a36', '#f0d47e'),
  white: hflat('#f1eee6', '#d3cfc5', '#e8e6df'),
};
// punto sulla faccia di un riquadro non girato (t = posizione lungo la faccia)
function agFacePt(face, B, t, z) {
  const u = face === '+u' ? B[2] : face === '-u' ? B[0] : t, v = face === '+v' ? B[3] : face === '-v' ? B[1] : t;
  return agP(u, v, z);
}
const agFaceSpan = (face, B) => face[1] === 'v' ? [B[0], B[2]] : [B[1], B[3]];
// lamiera ondulata: righe verticali sulle facce che si vedono
function agRibs(B, z0, z1, step, col, alpha = 0.35) {
  if (!DETAIL) return;
  for (const f of ['+u', '-u', '+v', '-v']) {
    if (!sbSeen(f)) continue;
    const [a, b] = agFaceSpan(f, B);
    for (let t = a + step; t < b - 0.01; t += step) aline(R_C, agFacePt(f, B, t, z0), agFacePt(f, B, t, z1), col, alpha);
  }
}
// tetto piano con il parapetto chiaro
function agFlatRoof(B, top, col = '#9aa1a9', edge = '#e8e6df') {
  const e = 0.035, T = top, c = R_C;
  col = snowTop(col);   // d'inverno la neve (weather.js)
  sbFill(c, [[B[0] + e, B[1] + e], [B[2] - e, B[1] + e], [B[2] - e, B[3] - e], [B[0] + e, B[3] - e]].map(([u, v]) => sbP(u, v, T)), col);
  if (!DETAIL) return;
  c.strokeStyle = edge; c.lineWidth = 1.1; c.beginPath();
  [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]].forEach(([u, v], i) => { const p = sbP(u, v, T + 1 / STEP); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); });
  c.closePath(); c.stroke();
}
function agSkylight(u0, v0, u1, v1, top) {
  if (!DETAIL) return;
  const pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([a, b]) => sbP(a, b, top + 0.6 / STEP));
  sbFill(R_C, pts, '#bfe3f2'); aline(R_C, pts[0], pts[2], '#ffffff', 0.5); aline(R_C, pts[0], pts[1], '#5b6870', 0.6);
}
// icona di una merce (24x24 di ui.js) dipinta su una faccia: on 'v' = facciata lungo u, 'u' = lungo v
function agGood(g, on, u, v, z, k = 0.3) {
  if (!DETAIL) return;
  sbOnFace(R_C, on, u, v, z, 1, c => { c.scale(k, k); c.translate(-12, -12); drawGoodIcon(c, g); });
}
// insegna piatta sulla facciata +v (o su un'altra faccia) con le icone delle merci e due righe di "scritta"
function agSign(face, B, a, b, z0, z1, bg, goods, ink = '#ffffff') {
  return { face, a, b, z0, z1, color: bg, _sign: { goods, ink, B } };
}
function agSignPaint(B, doors) {
  if (!DETAIL) return;
  for (const d of doors) {
    if (!d._sign || !sbSeen(d.face)) continue;
    const on = d.face[1] === 'v' ? 'v' : 'u', zc = SB_B + ((d.z0 + d.z1) / 2) / STEP, n = d._sign.goods.length;
    const fixed = on === 'v' ? (d.face[0] === '+' ? B[3] : B[1]) : (d.face[0] === '+' ? B[2] : B[0]);
    const span = d.b - d.a, iconW = Math.min(span / (n + 2), 0.14);
    d._sign.goods.forEach((g, i) => {
      const t = d.a + 0.06 + iconW * (i + 0.5);
      on === 'v' ? agGood(g, 'v', t, fixed, zc, 0.24) : agGood(g, 'u', fixed, t, zc, 0.24);
    });
    const t0 = d.a + 0.08 + iconW * n, t1 = d.b - 0.06;
    if (t1 - t0 > 0.05) for (const dz of [0.9, -0.9]) {
      const z = zc + dz / STEP;
      aline(R_C, on === 'v' ? sbP(t0, fixed, z) : sbP(fixed, t0, z), on === 'v' ? sbP(t1 - (dz < 0 ? (t1 - t0) * 0.3 : 0), fixed, z) : sbP(fixed, t1 - (dz < 0 ? (t1 - t0) * 0.3 : 0), z), d._sign.ink, 1.1);
    }
  }
}
// finestre in fila su una faccia
const agWins = (face, list, z0, z1, w = 0.14, color = '#9fd3e8') => list.map(a => ({ face, a, b: a + w, z0, z1, color }));
// veicolo parcheggiato: lungo v (muso verso +v) o lungo u (muso verso +u)
function agVehicle(kind, u, v, alongV, color, len = 0.14, maxL = len + 0.065) {
  const w = 0.08;
  return { box: alongV ? [u - w, v - len, u + w, v + len] : [u - len, v - w, u + len, v + w], h: kind === 'car' ? 8 : 11, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
    let model;
    if (kind === 'car') {   // auto parcheggiate: modello e colore cambiano (parkedCar), a volte il posto è libero
      const pc = parkedCar(SB_X, SB_Y, Math.round(u * 50 + v * 7), maxL); if (!pc) return;
      color = pc.color; model = pc.model;
    }
    drawVehicle(R_C, { kind, color, model, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } };
}
// bancale con sacchi o casse sopra
function agPallet(u, v, load, col, h = 3) {
  return { group: [
    { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 1, col: AGC.wood },
    { box: [u - 0.06, v - 0.06, u + 0.06, v + 0.06], h, z: 1, col: hflat(col, shadeC(col, -0.15), shadeC(col, 0.12)), after(bx, top) {
      if (!DETAIL) return;
      if (load === 'sacks') { aline(R_C, sbP(u - 0.06, v, top), sbP(u + 0.06, v, top), shadeC(col, -0.3), 0.6); aline(R_C, sbP(u, v - 0.06, top), sbP(u, v + 0.06, top), shadeC(col, -0.3), 0.6); }
      else if (load === 'boxes') { aline(R_C, sbP(u - 0.06, v, top), sbP(u + 0.06, v, top), '#8a6a3c', 0.5); for (const f of ['+u', '+v', '-u', '-v']) if (sbSeen(f)) aline(R_C, agFacePt(f, [u - 0.06, v - 0.06, u + 0.06, v + 0.06], f[1] === 'v' ? u : v, 1 + h * 0.5), agFacePt(f, [u - 0.06, v - 0.06, u + 0.06, v + 0.06], f[1] === 'v' ? u : v, 1 + h), '#8a6a3c', 0.5); }
    } },
  ] };
}
// muletto giallo con le forche e il tettuccio
function agForklift(u, v) {
  const Y = hflat('#f2c230', '#c99a1e', '#f6d76a');
  return { group: [
    { box: [u - 0.06, v - 0.04, u + 0.04, v + 0.04], h: 3, z: 0.6, col: Y },
    { box: [u - 0.07, v - 0.035, u - 0.04, v + 0.035], h: 2.5, z: 0.6, col: AGC.dark },               // contrappeso
    { box: [u + 0.04, v - 0.035, u + 0.05, v + 0.035], h: 7, col: AGC.dark },                          // montante
    { box: [u + 0.05, v - 0.03, u + 0.11, v + 0.03], h: 0.5, z: 0.6, col: AGC.dark },                  // forche
    { box: [u - 0.05, v - 0.035, u + 0.03, v + 0.035], h: 0.6, z: 7, col: AGC.dark },                  // tettuccio
    { box: [u + 0.055, v - 0.025, u + 0.105, v + 0.025], h: 2.5, z: 1.1, col: AGC.wood },              // carico
  ] };
}
// lampione
function agLamp(u, v, h = 15) {
  return { box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h, col: AGC.dark, after(bx, top) {
    if (!DETAIL) return; const p = sbP(u, v, top); R_C.fillStyle = '#4a4f57'; R_C.fillRect(p[0] - 2, p[1] - 0.6, 4, 1.2); R_C.fillStyle = '#fff3b0'; R_C.fillRect(p[0] - 1.6, p[1] + 0.5, 3.2, 0.6);
  } };
}
// fumo che sale (animato) da un punto dello schermo
function agSmoke(x, y, k, light) {
  if (!DETAIL) return;
  animSeen = true;
  for (let i = 0; i < 4; i++) {
    const t = (animT * 0.3 + i / 4 + k) % 1;
    R_C.fillStyle = (light ? 'rgba(235,235,240,' : 'rgba(200,200,206,') + (0.6 * (1 - t)).toFixed(2) + ')';
    R_C.beginPath(); R_C.arc(x + t * 6 + Math.sin(t * 6 + k * 9) * 1.2, y - t * 14, 1.5 + t * 3.2, 0, Math.PI * 2); R_C.fill();
  }
}
// cupola sopra un cilindro (silo)
function agDome(B, top, col, hp = 4) {
  const p = sbP((B[0] + B[2]) / 2, (B[1] + B[3]) / 2, top), rr = (B[2] - B[0]) / 2 * TW * 0.7071, ry = rr * TH / TW;
  R_C.fillStyle = col; R_C.beginPath(); R_C.ellipse(p[0], p[1], rr, ry, 0, 0, Math.PI); R_C.ellipse(p[0], p[1] - hp * 0.2, rr, hp * 1.1 + ry, 0, 0, Math.PI, true); R_C.fill();
  if (DETAIL) { R_C.fillStyle = 'rgba(255,255,255,0.35)'; R_C.beginPath(); R_C.ellipse(p[0] - rr * 0.35, p[1] - hp * 0.7, rr * 0.25, hp * 0.4, -0.3, 0, Math.PI * 2); R_C.fill(); }
}
// tetto a cono (silo di lamiera)
function agCone(B, top, col, hp = 5) {
  const p = sbP((B[0] + B[2]) / 2, (B[1] + B[3]) / 2, top), rr = (B[2] - B[0]) / 2 * TW * 0.7071, ry = rr * TH / TW;
  R_C.fillStyle = col; R_C.beginPath(); R_C.moveTo(p[0] - rr, p[1]); R_C.ellipse(p[0], p[1], rr, ry, 0, Math.PI, 0, true); R_C.lineTo(p[0], p[1] - hp); R_C.closePath(); R_C.fill();
  if (DETAIL) { R_C.fillStyle = 'rgba(0,0,0,0.18)'; R_C.beginPath(); R_C.moveTo(p[0], p[1] + ry); R_C.lineTo(p[0] + rr, p[1]); R_C.lineTo(p[0], p[1] - hp); R_C.closePath(); R_C.fill(); }
}
// fasce e scaletta su un cilindro (solo il davanti, sullo schermo)
function agTankLines(B, z0, top, col) {
  if (!DETAIL) return;
  const cu = (B[0] + B[2]) / 2, cv = (B[1] + B[3]) / 2, p0 = sbP(cu, cv, z0), p1 = sbP(cu, cv, top), rr = (B[2] - B[0]) / 2 * TW * 0.7071, ry = rr * TH / TW;
  R_C.strokeStyle = col; R_C.lineWidth = 0.5;
  for (let f = 0.25; f < 0.95; f += 0.25) { const y = p0[1] + (p1[1] - p0[1]) * f; R_C.beginPath(); R_C.ellipse(p0[0], y, rr, ry, 0, 0, Math.PI); R_C.stroke(); }
  const x = p0[0] + rr * 0.45; R_C.strokeStyle = '#5b6068'; R_C.lineWidth = 0.4; R_C.beginPath();   // scaletta
  R_C.moveTo(x, p0[1] + ry * 0.9); R_C.lineTo(x, p1[1] + ry * 0.9); R_C.moveTo(x + 1.4, p0[1] + ry * 0.85); R_C.lineTo(x + 1.4, p1[1] + ry * 0.85);
  for (let y = p0[1] + ry * 0.9 - 1; y > p1[1] + ry; y -= 1.4) { R_C.moveTo(x, y); R_C.lineTo(x + 1.4, y - 0.05); }
  R_C.stroke();
}
// vetrata con gli scaffali e la merce dentro (facciata +v a v = fv), solo se si vede
function agShopWindow(a, b, fv, z0 = 1, z1 = 9) {
  return { box: [a, fv, b, fv + 0.004], h: z1, draw() {
    if (!sbSeen('+v')) return;
    const c = R_C, q = (u, z) => agP(u, fv, z);
    sbFill(c, [q(a, z0), q(b, z0), q(b, z1), q(a, z1)], '#2e4650');
    if (!DETAIL) return;
    const cols = ['#e84a3c', '#f2c230', '#5fae4c', '#3f6fd9', '#f08a2a', '#ffffff', '#8ad04a'];
    for (const z of [z0 + 1.2, z0 + 3.6, z0 + 6]) {
      if (z > z1 - 1) break;
      aline(c, q(a, z), q(b, z), '#c8d2d8', 0.8);
      const n = Math.round((b - a) / 0.03);
      for (let i = 0; i < n; i++) { const u = a + (i + 0.5) * (b - a) / n, p = q(u, z + 0.2), k = (i * 7 + z * 3) | 0; c.fillStyle = cols[k % cols.length]; c.fillRect(p[0] - 0.5, p[1] - 1.6, 1, 1.5); }
    }
    sbFill(c, [q(a, z0), q(b, z0), q(b, z1), q(a, z1)], 'rgba(190,230,245,0.16)');
    sbFill(c, [q(a + (b - a) * 0.15, z1), q(a + (b - a) * 0.3, z1), q(a + (b - a) * 0.05, z0), q(a, z0)], 'rgba(255,255,255,0.18)');
    const n = Math.max(2, Math.round((b - a) / 0.14));
    for (let i = 0; i <= n; i++) aline(c, q(a + (b - a) * i / n, z0), q(a + (b - a) * i / n, z1), '#e8eef2', 1);
    aline(c, q(a, z1), q(b, z1), '#e8eef2', 1); aline(c, q(a, z0), q(b, z0), '#7f8a90', 1);
  } };
}
// portone a doghe (lo disegna l'after del corpo): righe orizzontali
function agRollerLines(face, B, a, b, z0, z1) {
  if (!DETAIL || !sbSeen(face)) return;
  for (let z = z0 + 1; z < z1; z += 1.1) aline(R_C, agFacePt(face, B, a, z), agFacePt(face, B, b, z), '#6e747c', 0.7);
}
// fioriera
const agPlanter = (u, v) => ({ group: [
  { box: [u - 0.06, v - 0.06, u + 0.06, v + 0.06], h: 2.5, col: hflat('#9a9a96', '#7c7c78', '#6b4a2e') },
  { box: [u - 0.05, v - 0.05, u + 0.05, v + 0.05], h: 3, z: 2.5, cyl: true, col: { l: '#4f9a3c', r: '#3c7d2e', t: '#62b04a' }, after(bx, top) {
    if (!DETAIL) return; const p = sbP(u, v, top);
    for (const [dx, dy, col] of [[-1.2, 0, '#f06a8a'], [0.8, -0.6, '#f4d34a'], [0.3, 0.7, '#ffffff']]) { R_C.fillStyle = col; R_C.fillRect(p[0] + dx - 0.5, p[1] + dy - 0.5, 1, 1); }
  } },
] });
// bidone del latte
const agCan = (u, v) => ({ box: [u - 0.025, v - 0.025, u + 0.025, v + 0.025], h: 3, cyl: true, col: { l: '#d5dade', r: '#aab2ba', t: '#8f969d' } });
// balla di fieno tonda (in piedi) con la spirale
const agBale = (u, v, rr = 0.07) => ({ box: [u - rr, v - rr, u + rr, v + rr], h: 4.5, cyl: true, col: { l: '#e0bc52', r: '#bf9a36', t: '#ecd17a' }, after(bx, top) {
  if (!DETAIL) return; const p = sbP(u, v, top), rx = rr * TW * 0.7071, ry = rx * TH / TW;
  R_C.strokeStyle = '#b8952f'; R_C.lineWidth = 0.4; for (const f of [0.66, 0.33]) { R_C.beginPath(); R_C.ellipse(p[0], p[1], rx * f, ry * f, 0, 0, Math.PI * 2); R_C.stroke(); }
} });

// ============ Animali ============
// Disegnati a mano (non con i box, che da vicino sembravano scatole): corpo arrotondato fatto di ellissi
// sovrapposte (più scure sotto, più chiare sopra), zampe, testa con muso/orecchie/occhi, coda. Tutto nel piano
// della mappa a partire da (u, v) e dalla direzione del muso, così gira con l'edificio.
const AG_ANIMALS = {
  cowFarm: { L: 0.16, W: 0.064, legH: 1.9, bodyH: 2.5, col: '#f6f5f0', leg: '#e8e6e0', hoof: '#3a3a40', k: 1,
    head: { a: 0.17, L: 0.05, W: 0.04, z: 2.9, h: 1.9, col: '#f6f5f0' }, spots: '#2b2b33', muzzle: '#f0b0b8', horns: '#e8e0c8', ears: '#f6f5f0', tail: '#2b2b33' },
  chickenFarm: { L: 0.04, W: 0.03, legH: 0.6, bodyH: 1.3, col: '#fbfaf6', leg: '#f0a030', k: 0.4,
    head: { a: 0.034, L: 0.017, W: 0.015, z: 1.5, h: 0.9, col: '#fbfaf6' }, comb: '#e03a3a', beak: '#f2b030', tailUp: '#d8d6cc' },
  pigFarm: { L: 0.13, W: 0.068, legH: 0.9, bodyH: 2.3, col: '#f6b2c0', leg: '#e898aa', k: 0.9,
    head: { a: 0.14, L: 0.045, W: 0.044, z: 1.2, h: 1.8, col: '#f6b2c0' }, snout: '#e888a0', ears: '#e898aa', curl: '#e888a0' },
  sheepFarm: { L: 0.11, W: 0.078, legH: 1.2, bodyH: 2.5, col: '#f8f6ee', leg: '#2e2e34', wool: true, k: 0.85,
    head: { a: 0.12, L: 0.038, W: 0.03, z: 2.4, h: 1.6, col: '#2e2e34' }, ears: '#2e2e34' },
};
function agAnimal(kind, u, v, alongV, back) {
  const A = AG_ANIMALS[kind], sg = back ? -1 : 1;
  const dx = alongV ? 0 : sg, dy = alongV ? sg : 0, sx = -dy, sy = dx;           // muso e lato (non girati)
  const ext = A.L + A.head.a;
  return { box: [u - Math.max(ext, A.W) - 0.01, v - Math.max(ext, A.W) - 0.01, u + Math.max(ext, A.W) + 0.01, v + Math.max(ext, A.W) + 0.01].map((x, i) => i < 2 ? x : x),
    h: A.legH + A.bodyH + 2, draw() {
    const c = R_C;
    const Q = (a, w, z) => sbP(u + dx * a + sx * w, v + dy * a + sy * w, SB_B + z / STEP);
    const ell = (a0, La, Wa, z, n = 18) => { const o = []; for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; o.push(Q(a0 + Math.cos(t) * La, Math.sin(t) * Wa, z)); } return o; };
    // corpo arrotondato: involucro tra l'ellisse di sotto e quella di sopra, con la sfumatura dall'alto (chiaro)
    // al basso (scuro); sopra il dorso più chiaro e il riflesso (prima strati di ellissi: si vedevano le righe)
    const hull = pts => {
      const P2 = pts.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], up = [];
      for (const p of P2) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of P2.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      return lo.slice(0, -1).concat(up.slice(0, -1));
    };
    const blob = (a0, La, Wa, z0, h, col) => {
      const bot = ell(a0, La * 0.82, Wa * 0.82, z0), mid = ell(a0, La, Wa, z0 + h * 0.45), top = ell(a0, La * 0.86, Wa * 0.86, z0 + h);
      const hl = hull(bot.concat(mid, top));
      const ys = hl.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, shadeC(col, 0.08)); g.addColorStop(0.55, col); g.addColorStop(1, shadeC(col, -0.32));
      c.fillStyle = g; c.beginPath(); hl.forEach((p, j) => j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
      if (DETAIL) { c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 0.4; c.stroke(); }
      sbFill(c, ell(a0, La * 0.7, Wa * 0.66, z0 + h + 0.05), shadeC(col, 0.1));
      if (DETAIL) sbFill(c, ell(a0 - La * 0.15, La * 0.38, Wa * 0.28, z0 + h + 0.08), 'rgba(255,255,255,0.4)');
    };
    const dR = rotVec(dx, dy, SB_R), headFront = dR[0] + dR[1] > 0;   // il muso guarda verso lo schermo?
    const sR = rotVec(sx, sy, SB_R), nearW = (sR[0] + sR[1]) > 0 ? 1 : -1;   // lato del corpo verso lo schermo
    // ombra
    sbFill(c, ell(A.head.a * 0.3, A.L * 1.25, A.W * 1.4, 0), 'rgba(0,0,0,0.18)');
    // zampe: prima quelle del lato lontano
    const legs = [];
    for (const a of [-A.L * 0.62, A.L * 0.55]) for (const w of [-A.W * 0.55, A.W * 0.55]) legs.push([a, w]);
    legs.sort((p, q) => (p[1] * nearW) - (q[1] * nearW));
    const legW = Math.max(0.32, A.W * 7);
    const drawLegs = far => { for (const [a, w] of legs) { if ((w * nearW < 0) !== far) continue;
      const p0 = Q(a, w, 0), p1 = Q(a, w, A.legH + 0.6);
      c.strokeStyle = far ? shadeC(A.leg, -0.25) : A.leg; c.lineWidth = legW; c.lineCap = 'round'; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
      if (A.hoof) { c.strokeStyle = A.hoof; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p0[0], p0[1] - 0.5); c.stroke(); }
    } c.lineCap = 'butt'; };
    const H = A.head;
    const drawHead = () => {
      const zc = H.z, a = H.a;
      if (A.ears && kind !== 'chickenFarm') for (const w of [-1, 1]) {   // orecchie ai lati
        const e = Q(a - H.L * 0.3, w * (H.W + 0.012), zc + H.h * (kind === 'pigFarm' ? 0.85 : 0.7));
        c.fillStyle = shadeC(A.ears, w === nearW ? 0 : -0.2); c.beginPath(); c.ellipse(e[0], e[1], (kind === 'pigFarm' ? 1.0 : kind === 'sheepFarm' ? 0.8 : 1.1) * A.k, (kind === 'pigFarm' ? 0.8 : 0.45) * A.k, 0, 0, Math.PI * 2); c.fill();
      }
      if (A.horns) for (const w of [-1, 1]) { const p0 = Q(a - H.L * 0.2, w * H.W * 0.5, zc + H.h), p1 = Q(a - H.L * 0.3, w * (H.W + 0.02), zc + H.h + 0.9); c.strokeStyle = A.horns; c.lineWidth = 0.6; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
      blob(a, H.L, H.W, zc, H.h, H.col);
      if (A.muzzle) sbFill(c, ell(a + H.L * 0.75, H.L * 0.4, H.W * 0.8, zc + H.h * 0.3), A.muzzle);
      if (A.snout) { const p = Q(a + H.L * 1.05, 0, zc + H.h * 0.45); c.fillStyle = A.snout; c.beginPath(); c.ellipse(p[0], p[1], 0.9, 0.75, 0, 0, Math.PI * 2); c.fill();
        if (DETAIL && headFront) { c.fillStyle = '#b05a70'; c.fillRect(p[0] - 0.45, p[1] - 0.15, 0.25, 0.35); c.fillRect(p[0] + 0.2, p[1] - 0.15, 0.25, 0.35); } }
      if (A.comb) { const p = Q(a, 0, zc + H.h + 0.1); c.fillStyle = A.comb; c.beginPath(); c.arc(p[0], p[1] - 0.1, 0.32, 0, Math.PI * 2); c.fill(); const q = Q(a + H.L * 0.6, 0, zc + H.h * 0.1); c.beginPath(); c.arc(q[0], q[1] + 0.15, 0.2, 0, Math.PI * 2); c.fill(); }
      if (A.beak) { const p = Q(a + H.L * 1.3, 0, zc + H.h * 0.55); c.fillStyle = A.beak; c.beginPath(); c.arc(p[0], p[1], 0.24, 0, Math.PI * 2); c.fill(); }
      if (DETAIL) {   // occhi sul lato verso lo schermo
        const p = Q(a + H.L * 0.45, nearW * H.W * 0.75, zc + H.h * 0.7); c.fillStyle = kind === 'sheepFarm' ? '#f4f1e6' : '#1e1e22'; c.beginPath(); c.arc(p[0], p[1], kind === 'chickenFarm' ? 0.13 : kind === 'sheepFarm' ? 0.22 : 0.3, 0, Math.PI * 2); c.fill();
      }
    };
    const drawTail = () => {
      const p0 = Q(-A.L * 0.95, 0, A.legH + A.bodyH * 0.8);
      if (A.tail) { const p1 = Q(-A.L * 1.12, 0, A.legH + 0.6); c.strokeStyle = A.tail; c.lineWidth = 0.45; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); c.fillStyle = A.tail; c.beginPath(); c.arc(p1[0], p1[1], 0.4, 0, Math.PI * 2); c.fill(); }
      if (A.curl) { const p = Q(-A.L * 1.02, 0, A.legH + A.bodyH * 0.7); c.strokeStyle = A.curl; c.lineWidth = 0.45; c.beginPath(); c.arc(p[0], p[1], 0.5, 0, Math.PI * 1.6); c.stroke(); }
      if (A.tailUp) { const a = Q(-A.L * 0.7, -A.W * 0.5, A.legH + A.bodyH * 0.6), b = Q(-A.L * 0.7, A.W * 0.5, A.legH + A.bodyH * 0.6), t = Q(-A.L * 1.05, 0, A.legH + A.bodyH + 0.45); c.fillStyle = A.tailUp; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(t[0], t[1]); c.lineTo(b[0], b[1]); c.closePath(); c.fill(); }
    };
    drawLegs(true);
    if (!headFront) drawHead(); else drawTail();
    drawLegs(false);
    blob(0, A.L, A.W, A.legH, A.bodyH, A.col);
    if (DETAIL && A.spots) for (const [a, w, r] of [[-0.45, -0.25, 0.5], [0.2, 0.4, 0.4], [0.5, -0.5, 0.3], [-0.1, 0.1, 0.3]]) {   // macchie della mucca, sul dorso e sui fianchi
      sbFill(c, ell(a * A.L, A.L * r * 0.6, A.W * r * 0.9, A.legH + A.bodyH + 0.05, 12).map(p => p), A.spots);
      if (w * nearW > 0) { const p = Q(a * A.L, nearW * A.W * 1.02, A.legH + A.bodyH * 0.55); c.fillStyle = A.spots; c.beginPath(); c.ellipse(p[0], p[1], r * 2.2, r * 1.5, 0.2, 0, Math.PI * 2); c.fill(); }
    }
    if (DETAIL && A.wool) for (let i = 0; i < 7; i++) {   // lana a riccioli sul dorso
      const a = (-0.6 + (i % 4) * 0.38) * A.L, w = (i < 4 ? -0.35 : 0.35) * A.W, p = Q(a, w, A.legH + A.bodyH + 0.2);
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p[0], p[1], 0.9, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 0.3; c.stroke();
    }
    if (A.comb) {   // ali della gallina
      const p = Q(-A.L * 0.1, nearW * A.W * 0.9, A.legH + A.bodyH * 0.55); c.fillStyle = '#e6e4da'; c.beginPath(); c.ellipse(p[0], p[1], 0.6, 0.35, -0.2, 0, Math.PI * 2); c.fill();
    }
    if (headFront) drawHead(); else drawTail();
  } };
}

// ============ Trattore e orto (disegnati a mano) ============
// prisma con le sole facce che si vedono, in coordinate locali (a lungo il mezzo, w di lato) -> Q(a, w, z)
function agHandPrism(Q, a0, a1, w0, w1, z0, z1, col, vis) {
  const c = R_C, wn = vis.nearW > 0 ? w1 : w0, an = vis.frontA ? a1 : a0;
  sbFill(c, [Q(a0, wn, z0), Q(a1, wn, z0), Q(a1, wn, z1), Q(a0, wn, z1)], col.r);
  sbFill(c, [Q(an, w0, z0), Q(an, w1, z0), Q(an, w1, z1), Q(an, w0, z1)], col.l);
  sbFill(c, [Q(a0, w0, z1), Q(a1, w0, z1), Q(a1, w1, z1), Q(a0, w1, z1)], col.t);
  if (DETAIL) { R_C.strokeStyle = 'rgba(0,0,0,0.3)'; R_C.lineWidth = 0.3; for (const q of [[Q(a0, wn, z1), Q(a1, wn, z1)], [Q(an, w0, z1), Q(an, w1, z1)]]) { R_C.beginPath(); R_C.moveTo(q[0][0], q[0][1]); R_C.lineTo(q[1][0], q[1][1]); R_C.stroke(); } }
}
// trattore verde con i cerchioni gialli: ruote grandi dietro con i parafanghi, cofano con la griglia e i fari,
// cabina di vetro con i montanti e il tetto, marmitta. Lungo u, muso verso +u, da u0 (dietro) a u0 + 0.32.
// (07/12, l'utente: "il trattore verde si vede male": prima erano scatole sovrapposte)
function agTractor(u0, v) {
  // trattore disegnato come i veicoli (07/12, richiesta dell'utente: "adesso che fai bene i veicoli rifallo"): usa
  // gli aiuti di vehKit nel sistema del trattore (a = lungo la marcia, verso +u del riquadro; w = di lato, +v).
  // Ruote dietro grandi e larghe con i tasselli e il cerchione giallo, parafanghi curvi, ruote davanti piccole,
  // cofano lungo con la griglia, i fari e la fascia gialla, marmitta, cabina di vetro con i montanti, il sedile e il
  // volante, tetto bianco con i fari da lavoro, gancio dietro.
  const L = 0.16, SC = 1.4, uc = u0 + L * SC;   // un po' più grande della scala dei veicoli (richiesta dell'utente)
  return { box: [u0 - 0.02, v - 0.16, u0 + 2 * L * SC + 0.02, v + 0.16], h: 13, draw() {
    const c = R_C, p = rotUV(uc, v, SB_R), n = rotVec(1, 0, SB_R);
    const d = DIRS.findIndex(q => q.dx === n[0] && q.dy === n[1]);
    const K = vehKit(c, SB_X + p[0], SB_Y + p[1], SB_B, d, SC), { LP, fill, ln, part, front, nearSide, lit } = K;
    const G = '#3f9a42', GD = '#2f7a35', Y = '#f2c230', wn = nearSide;
    const side = col => q => lit(q) ? col : shade(col, -0.2);
    // prisma non simmetrico (da w0 a w1): faccia verso lo schermo, fianco vicino, sopra
    const prism = (a0, a1, w0, w1, z0, z1, col, top) => {
      const ae = front ? a1 : a0, wf = wn > 0 ? w1 : w0, S = side(col);
      fill([LP(ae, w0, z0), LP(ae, w1, z0), LP(ae, w1, z1), LP(ae, w0, z1)], S(K.endN));
      fill([LP(a0, wf, z0), LP(a1, wf, z0), LP(a1, wf, z1), LP(a0, wf, z1)], S(K.sideN));
      fill([LP(a0, w0, z1), LP(a1, w0, z1), LP(a1, w1, z1), LP(a0, w1, z1)], top || shade(col, 0.12));
    };
    const ra = -L + 0.055, fa = L - 0.045;   // assi
    const RW = 2.7, RA = 0.098, FW = 1.45, FA = 0.053, rw0 = 0.062, rw1 = 0.098, fw0 = 0.045, fw1 = 0.065;
    const circ = (a, w, R, A, k = 1, from = 0, to = Math.PI * 2, N = 20) => { const pts = []; for (let i = 0; i <= N; i++) { const t = from + (to - from) * i / N; pts.push(LP(a + Math.cos(t) * A * k, w, R + Math.sin(t) * R * k)); } return pts; };
    // ruota larga: gomma dentro, fascia del battistrada, gomma fuori con i tasselli, cerchione giallo, mozzo
    const wheel = (a, R, A, w0, w1, near) => {
      const s = Math.sign(w1), wi = w0 * s, wo = w1;
      fill(circ(a, wi, R, A), near ? '#141418' : '#2a2a30', false);
      const ci = circ(a, wi, R, A), co = circ(a, wo, R, A);   // battistrada: unione dei due cerchi
      for (let i = 0; i < ci.length - 1; i++) fill([ci[i], ci[i + 1], co[i + 1], co[i]], '#17171b', false);
      fill(co, near ? '#1d1d22' : '#2a2a30', false);
      if (!near || !DETAIL) return;
      for (let k = 0; k < 14; k++) { const t = k / 14 * Math.PI * 2; ln(LP(a + Math.cos(t) * A * 0.78, wo + 0.001 * s, R + Math.sin(t) * R * 0.78), LP(a + Math.cos(t + 0.15) * A * 0.98, wo + 0.001 * s, R + Math.sin(t + 0.15) * R * 0.98), '#3a3a42', 0.4); }   // tasselli
      fill(circ(a, wo + 0.002 * s, R, A, 0.55), Y, false);
      fill(circ(a, wo + 0.003 * s, R, A, 0.42), '#d9a81c', false);
      for (let k = 0; k < 6; k++) { const t = k / 6 * Math.PI * 2; fill(circ(a + Math.cos(t) * A * 0.3, wo + 0.004 * s, R + Math.sin(t) * R * 0.3, A, 0.05, 0, Math.PI * 2, 8), '#8a6a12', false); }   // bulloni
      fill(circ(a, wo + 0.005 * s, R, A, 0.16), '#6b5410', false);
      const hl = LP(a - A * 0.25, wo + 0.005 * s, R + R * 0.32); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(hl[0] - 0.25, hl[1] - 0.25, 0.5, 0.5);
    };
    const fender = (s) => {   // parafango curvo sopra la ruota dietro: fascia di sopra e bordo verso fuori
      const wi = s * (rw0 - 0.004), wo = s * (rw1 + 0.006), a = circ(ra, wi, RW, RA, 1.12, Math.PI * 0.05, Math.PI * 0.95, 12), b = circ(ra, wo, RW, RA, 1.12, Math.PI * 0.05, Math.PI * 0.95, 12);
      for (let i = 0; i < a.length - 1; i++) fill([a[i], a[i + 1], b[i + 1], b[i]], i < 6 === front ? G : shade(G, 0.15), false);
      const o1 = circ(ra, wo, RW, RA, 1.12, Math.PI * 0.05, Math.PI * 0.95, 12), o2 = circ(ra, wo, RW, RA, 1.02, Math.PI * 0.95, Math.PI * 0.05, 12);
      if (s === wn) fill(o1.concat(o2), GD, false);
    };
    K.shadow(L + 0.02, rw1);
    const far = -wn;
    wheel(ra, RW, RA, rw0, far * rw1, false); wheel(fa, FW, FA, fw0, far * fw1, false);
    if (DETAIL) fender(far);
    prism(-L + 0.03, fa + 0.02, -0.03, 0.03, FW * 0.6, FW * 1.4, '#3a3f47');                  // telaio e assale davanti
    for (const s of [-1, 1]) prism(fa - 0.008, fa + 0.008, s < 0 ? -fw0 : 0.03, s < 0 ? -0.03 : fw0, FW - 0.3, FW + 0.3, '#3a3f47');
    prism(-L - 0.02, -L + 0.01, -0.012, 0.012, 1.2, 1.9, '#5b6068');                             // gancio dietro
    const body = () => prism(-L + 0.02, -0.01, -rw0 + 0.004, rw0 - 0.004, 2.0, 3.9, G);           // trasmissione e pedana
    const cab = () => {   // cabina: montanti lontani, sedile e volante, vetri, montanti vicini, tetto bianco
      const a0 = -L + 0.02, a1 = 0.01, hw = 0.058, z0 = 3.9, z1 = 8.3;
      const post = (a, w) => prism(a - 0.005, a + 0.005, w - 0.005, w + 0.005, z0, z1, '#2b2f36');
      const ae = front ? a1 : a0, an = front ? a0 : a1;
      post(an, -wn * hw); post(ae, -wn * hw); post(an, wn * hw);
      if (DETAIL) {
        prism(a0 + 0.02, a0 + 0.045, -0.025, 0.025, z0, z0 + 1.0, '#2b2b30'); prism(a0 + 0.015, a0 + 0.025, -0.025, 0.025, z0 + 1.0, z0 + 2.4, '#2b2b30');   // sedile
        const sw = LP(a1 - 0.025, 0, z0 + 2.0); c.strokeStyle = '#1e1e22'; c.lineWidth = 0.45; c.beginPath(); c.ellipse(sw[0], sw[1], 0.9, 0.5, 0, 0, Math.PI * 2); c.stroke();   // volante
      }
      fill([LP(ae, -hw, z0), LP(ae, hw, z0), LP(ae, hw, z1), LP(ae, -hw, z1)], 'rgba(150,205,230,0.55)', false);          // vetro verso lo schermo
      fill([LP(a0, wn * hw, z0), LP(a1, wn * hw, z0), LP(a1, wn * hw, z1), LP(a0, wn * hw, z1)], 'rgba(170,215,235,0.5)', false);   // vetro del fianco
      if (DETAIL) { ln(LP(a0 + 0.015, wn * hw, z0 + 1.2), LP(a0 + 0.05, wn * hw, z1 - 0.8), 'rgba(255,255,255,0.6)', 0.35); ln(LP(a0, wn * hw, z0 + 2.2), LP(a1, wn * hw, z0 + 2.2), '#2b2f36', 0.3); }
      post(ae, wn * hw);
      part(a0 - 0.01, a1 + 0.012, a0 - 0.006, a1 + 0.008, hw + 0.012, hw + 0.008, z1, z1 + 0.7, n2 => lit(n2) ? '#f2f2f0' : '#d4d4d0', '#ffffff');   // tetto
      if (DETAIL) for (const s of [-1, 1]) { const q = K.E(front ? a1 + 0.012 : -(a0 - 0.01), s * hw * 0.6, z1 + 0.35); c.fillStyle = '#fff6c8'; c.fillRect(q[0] - 0.35, q[1] - 0.25, 0.7, 0.5); }   // fari da lavoro
      prism(a0 + 0.03, a0 + 0.05, -0.012, 0.012, z1 + 0.7, z1 + 1.5, '#f08a1a', '#ffb040');   // lampeggiante arancione
      if (DETAIL) { const m = LP(a1 - 0.005, wn * (hw + 0.022), z0 + 3.2); c.fillStyle = '#2b2f36'; c.fillRect(m[0] - 0.25, m[1] - 0.55, 0.5, 1.1); }   // specchietto
    };
    const ballast = () => {   // zavorre sul muso: in basso davanti al cofano (se il muso è lontano, il cofano le copre)
      prism(L - 0.004, L + 0.02, -0.032, 0.032, 1.6, 3.0, '#33363c', '#4a4f56');
      if (DETAIL && front) for (let k = 1; k < 4; k++) ln(K.E(L + 0.019, -0.03, 1.6 + k * 0.35), K.E(L + 0.019, 0.03, 1.6 + k * 0.35), '#5b6068', 0.3);
    };
    const hood = () => {   // cofano lungo, più stretto, con la griglia e la fascia gialla
      if (!front) ballast();
      part(-0.01, L, -0.01, L - 0.008, 0.04, 0.036, 2.0, 4.6, side(G), shade(G, 0.12));
      if (DETAIL) {
        K.sq(0.0, L - 0.004, wn * 0.0402, 3.7, 4.05, Y);
        for (let k = 0; k < 4; k++) ln(LP(0.03 + k * 0.022, wn * 0.0402, 2.5), LP(0.03 + k * 0.022, wn * 0.0402, 3.4), GD, 0.35);   // feritoie
        if (front) {
          const E = (w, z) => K.E(L, w, z);
          fill([E(-0.03, 2.2), E(0.03, 2.2), E(0.027, 4.3), E(-0.027, 4.3)], '#1e1e22', false);
          for (let k = 1; k < 5; k++) ln(E(-0.028, 2.2 + k * 0.42), E(0.028, 2.2 + k * 0.42), '#4a4f56', 0.3);
          for (const s of [-1, 1]) fill([E(s * 0.031, 3.2), E(s * 0.039, 3.2), E(s * 0.039, 3.9), E(s * 0.031, 3.9)], '#fff6c8', false);
        }
      }
      if (front) ballast();
      // marmitta dritta con il cappelletto, accanto al montante davanti
      const ma = 0.035, mw = -0.026; prism(ma - 0.005, ma + 0.005, mw - 0.005, mw + 0.005, 4.6, 8.6, '#3a3a40');
      if (DETAIL) prism(ma - 0.007, ma + 0.007, mw - 0.007, mw + 0.007, 8.6, 8.9, '#55555c');
    };
    body();
    if (front) { cab(); hood(); } else { hood(); cab(); }
    wheel(fa, FW, FA, fw0, wn * fw1, true);
    wheel(ra, RW, RA, rw0, wn * rw1, true);
    if (DETAIL) { fender(wn); prism(-0.02, 0.005, wn > 0 ? rw0 - 0.004 : -rw0 - 0.006, wn > 0 ? rw0 + 0.006 : -rw0 + 0.004, 1.6, 2.0, '#5b6068'); }   // gradino
  } };
}
// orto con la staccionata bianca: file di cavoli, pomodori sui pali e carote, spaventapasseri
// (07/12, l'utente: davanti alla casa "una parte verde, non si capisce cos'è": erano solo righe verdi)
function agVeggies(u0, v0, u1, v1) {
  return { box: [u0, v0, u1, v1], h: 12, draw() {
    const c = R_C;
    const ctr = rotUV((u0 + u1) / 2, (v0 + v1) / 2, SB_R), edges = [[[u0, v0], [u1, v0]], [[u0, v0], [u0, v1]], [[u1, v0], [u1, v1]], [[u0, v1], [u1, v1]]];
    const front = ([a, b]) => { const m = rotUV((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, SB_R); return m[0] + m[1] > ctr[0] + ctr[1] + 1e-6; };
    const fence = ([a, b]) => {
      for (const z of [1.4, 2.6]) aline(c, agP(a[0], a[1], z), agP(b[0], b[1], z), '#f4f1e6', 0.9);
      const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.06));
      for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n, p0 = agP(u, v, 0), p1 = agP(u, v, 3.2);
        c.strokeStyle = '#f4f1e6'; c.lineWidth = 0.55; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
    };
    edges.filter(e => !front(e)).forEach(fence);
    // piante: tre file lungo u, dal fondo al davanti
    const rows = [[v0 + 0.06, 'cabbage'], [v0 + 0.13, 'tomato'], [v0 + 0.2, 'carrot']];
    const items = [];
    for (const [v, k] of rows) for (let u = u0 + 0.05; u < u1 - 0.04; u += k === 'tomato' ? 0.09 : 0.06) items.push([u, v, k]);
    items.push([u1 - 0.12, v0 + 0.13, 'scarecrow']);
    items.sort((p, q) => { const a = rotUV(p[0], p[1], SB_R), b = rotUV(q[0], q[1], SB_R); return a[0] + a[1] - b[0] - b[1]; });
    for (const [u, v, k] of items) {
      const p = agP(u, v, 0);
      if (k === 'cabbage') { c.fillStyle = '#3f8a3a'; c.beginPath(); c.ellipse(p[0], p[1] - 0.8, 1.5, 1.1, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#8ad06a'; c.beginPath(); c.ellipse(p[0] - 0.2, p[1] - 1.1, 0.8, 0.6, 0, 0, Math.PI * 2); c.fill(); }
      else if (k === 'carrot') { c.strokeStyle = '#5fae4c'; c.lineWidth = 0.4; c.beginPath(); for (const dx of [-0.6, 0, 0.6]) { c.moveTo(p[0], p[1]); c.lineTo(p[0] + dx, p[1] - 1.8); } c.stroke(); c.fillStyle = '#f08a2a'; c.fillRect(p[0] - 0.4, p[1] - 0.3, 0.8, 0.6); }
      else if (k === 'tomato') { const t = agP(u, v, 4.2); c.strokeStyle = '#8a6a3c'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(t[0], t[1]); c.stroke();
        c.fillStyle = '#4c9a3c'; c.beginPath(); c.ellipse(p[0], p[1] - 2.2, 1.2, 1.9, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#e03a2e'; for (const [dx, dy] of [[-0.6, -1.6], [0.5, -2.6], [0.1, -1.0]]) { c.beginPath(); c.arc(p[0] + dx, p[1] + dy, 0.42, 0, Math.PI * 2); c.fill(); } }
      else {   // spaventapasseri: palo, braccia, camicia a quadri rossa, testa di paglia, cappello
        const top = agP(u, v, 9); c.strokeStyle = '#8a6a3c'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(top[0], top[1]); c.stroke();
        c.fillStyle = '#c83232'; c.fillRect(top[0] - 1.1, top[1] + 1.6, 2.2, 2.6); c.strokeStyle = '#c83232'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(top[0] - 2.6, top[1] + 2.2); c.lineTo(top[0] + 2.6, top[1] + 2.2); c.stroke();
        c.fillStyle = '#e8c86a'; c.beginPath(); c.arc(top[0], top[1] + 0.6, 0.9, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#6b4426'; c.fillRect(top[0] - 1.4, top[1] - 0.2, 2.8, 0.4); c.fillRect(top[0] - 0.7, top[1] - 1.0, 1.4, 0.9);
      }
    }
    edges.filter(front).forEach(fence);
  } };
}

// ============ Fattoria 2x2 ============
// granaio rosso con le cornici bianche e il fienile, silo di cemento con la cupola, silo di lamiera, casa del
// contadino con il portico e il camino, trattore, balle di fieno, orto, abbeveratoio, alberi
function drawFarm(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const RED = { l: '#b8402f', r: '#913325', t: '#b8402f' }, TRIM = '#f4efe4';
  groundRect(c, ax, ay, base, [0.24, 0.92, 1.12, 2.0], r, '#a8865a');                 // aia di terra
  groundRect(c, ax, ay, base, [1.2, 1.72, 1.94, 1.97], r, '#7a5434');                  // orto: terra lavorata
  if (DETAIL) for (const v of [1.78, 1.85, 1.92]) groundLine(c, ax, ay, base, r, [[1.23, v], [1.91, v]], '#5e3e24', 1.4);   // solchi
  groundRect(c, ax, ay, base, [1.42, 1.55, 1.56, 1.74], r, '#c9b890');                 // vialetto alla casa
  const barnB = [0.12, 0.14, 1.0, 0.9], houseB = [1.18, 1.0, 1.8, 1.5];
  drawParts2(c, ax, ay, base, r, [
    // granaio
    { box: barnB, h: 14, col: RED, roof: { rh: 9, back: '#4a3a32', roof: '#5e4a3e', gable: '#913325' }, doors: [
      { face: '+v', a: 0.34, b: 0.78, z1: 10.6, color: TRIM }, { face: '+v', a: 0.36, b: 0.76, z1: 10, color: '#7a2a22', cross: true },
      { face: '-v', a: 0.4, b: 0.72, z1: 9, color: '#7a2a22', cross: true },
      ...agWins('+u', [0.3, 0.6], 5, 9, 0.12, '#f4efe4'), ...agWins('-u', [0.3, 0.6], 5, 9, 0.12, '#f4efe4'),
      ...agWins('+v', [0.18, 0.86], 5, 9, 0.08, '#f4efe4'), ...agWins('-v', [0.2, 0.86], 5, 9, 0.08, '#f4efe4'),
    ], after(bx, top) {
      if (!DETAIL) return;
      agRibs(barnB, 0, 14, 0.06, '#7a2a20', 0.35);
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) {   // cornici bianche sugli angoli
        const [a, b] = agFaceSpan(f, barnB); aline(c, agFacePt(f, barnB, a + 0.01, 0), agFacePt(f, barnB, a + 0.01, 14), TRIM, 1); aline(c, agFacePt(f, barnB, b - 0.01, 0), agFacePt(f, barnB, b - 0.01, 14), TRIM, 1);
      }
    } },
    // silo di cemento con la cupola e la scaletta
    { box: [1.26, 0.12, 1.6, 0.46], h: 32, cyl: true, col: { l: '#dcd8cc', r: '#b6b2a6', t: '#cfcbbf' }, after(bx, top) {
      agTankLines([1.26, 0.12, 1.6, 0.46], SB_B, top, '#a6a296'); agDome([1.26, 0.12, 1.6, 0.46], top, '#5f8fb0', 5);
    } },
    // silo di lamiera con il tetto a cono
    { box: [1.66, 0.2, 1.9, 0.44], h: 18, cyl: true, col: { l: '#d6dbe0', r: '#a6aeb6', t: '#c8cdd2' }, after(bx, top) {
      agTankLines([1.66, 0.2, 1.9, 0.44], SB_B, top, '#9aa1a9'); agCone([1.66, 0.2, 1.9, 0.44], top, '#b8bec6', 5);
    } },
    // casa del contadino con il portico
    { box: houseB, h: 10, col: { l: '#efe2c4', r: '#cdbf9e', t: '#efe2c4' }, roof: { rh: 6, back: '#7a2f27', roof: '#9a3a30', gable: '#cdbf9e' },
      chimney: { box: [1.62, 1.12, 1.7, 1.2], over: 3 }, doors: [
        { face: '+v', a: 1.45, b: 1.55, z1: 7, color: '#5a3a22' }, ...agWins('+v', [1.25, 1.64], 3, 7, 0.1), ...agWins('-v', [1.28, 1.6], 3, 7, 0.1),
        ...agWins('+u', [1.1, 1.32], 3, 7, 0.1), ...agWins('-u', [1.1, 1.32], 3, 7, 0.1),
        ...agWins('+v', [1.23, 1.66], 3, 7, 0.02, '#3f7f4a'), ...agWins('+v', [1.37, 1.79], 3, 7, 0.02, '#3f7f4a'),   // persiane
      ] },
    { group: [   // portico: pilastrini e tettoia
      { box: [1.22, 1.6, 1.25, 1.63], h: 7, col: AGC.white }, { box: [1.73, 1.6, 1.76, 1.63], h: 7, col: AGC.white },
      { box: [1.2, 1.5, 1.78, 1.64], h: 0.8, z: 7, col: hflat('#9a3a30', '#7a2f27', '#b04a3c') },
    ] },
    agTractor(0.4, 1.5),
    agVeggies(1.2, 1.72, 1.94, 1.97),
    agBale(0.12, 1.08), agBale(0.12, 1.26), agBale(0.28, 1.17), agBale(0.12, 1.44),
    { group: [   // balle quadrate impilate
      { box: [0.9, 0.96, 1.1, 1.06], h: 3, col: AGC.hay }, { box: [0.9, 1.06, 1.1, 1.16], h: 3, col: AGC.hay }, { box: [0.92, 1.0, 1.08, 1.12], h: 3, z: 3, col: AGC.hay },
    ] },
    { box: [1.0, 1.65, 1.14, 1.72], h: 1.8, col: hflat('#8a8f96', '#6f747a', '#7ab8d8') },   // abbeveratoio
    { group: [   // mulino a vento per l'acqua: traliccio e ruota
      { box: [1.92, 0.68, 1.96, 0.72], h: 20, col: hflat('#9aa1a9', '#7c838b', '#9aa1a9') },
      { box: [1.9, 0.66, 1.98, 0.74], h: 0.1, z: 20, col: hflat('#9aa1a9', '#7c838b', '#9aa1a9'), after(bx, top) {
        if (!DETAIL) return; const p = sbP(1.94, 0.7, top + 1 / STEP); animSeen = true;
        R_C.strokeStyle = '#d8dde2'; R_C.lineWidth = 0.6; R_C.beginPath();
        for (let k = 0; k < 8; k++) { const t = animT * 1.5 + k * Math.PI / 4; R_C.moveTo(p[0], p[1]); R_C.lineTo(p[0] + Math.cos(t) * 4.2, p[1] + Math.sin(t) * 4.2); }
        R_C.stroke(); R_C.fillStyle = '#c0392b'; R_C.fillRect(p[0] - 0.8, p[1] - 0.8, 1.6, 1.6);
      } },
    ] },
    { box: [0.3, 1.86, 0.34, 1.9], h: 4, col: AGC.wood, after(bx, top) {   // cassetta della posta
      if (!DETAIL) return; const p = sbP(0.32, 1.88, top); R_C.fillStyle = '#d23a32'; R_C.fillRect(p[0] - 1.4, p[1] - 1.2, 2.8, 1.6);
    } },
    partTree(c, ax, ay, base, 1.9, 1.0, 5),
  ]);
}

// ============ Allevamenti 2x2 ============
// recinto con il cancello, terra battuta intorno al ricovero e all'abbeveratoio, ricovero diverso per animale
// con le sue cose (mucche: fienile e mangiatoia; polli: pollaio rialzato con la scaletta e il silo del mangime;
// maiali: pozza di fango, casette e trogolo; pecore: balle di fieno, rastrelliera e cane da pastore)
const AG_SHEDS = {
  cowFarm: { box: [0.1, 0.1, 1.0, 0.66], h: 12, col: { l: '#b8402f', r: '#913325', t: '#b8402f' }, roof: { rh: 6, back: '#4a3a32', roof: '#5e4a3e', gable: '#913325' } },
  chickenFarm: { box: [0.1, 0.12, 0.95, 0.52], h: 7, z: 2, col: { l: '#f2f2ee', r: '#cfcfc8', t: '#f2f2ee' }, roof: { rh: 4, back: '#8a2a22', roof: '#b5473a', gable: '#cfcfc8' } },
  pigFarm: { box: [0.1, 0.1, 1.0, 0.56], h: 8, col: { l: '#b08a5a', r: '#8a6a42', t: '#b08a5a' }, roof: { rh: 4, back: '#5a4036', roof: '#7a5a3a', gable: '#8a6a42' } },
  sheepFarm: { box: [0.1, 0.1, 0.9, 0.58], h: 9, col: { l: '#a07c4c', r: '#7d5f38', t: '#a07c4c' }, roof: { rh: 5, back: '#4a3a2a', roof: '#6b5a42', gable: '#7d5f38' } },
};
const AG_HERD = {
  cowFarm: [[0.55, 1.15, 0], [1.3, 1.0, 1], [1.45, 1.55, 0], [0.8, 1.62, 1]],
  chickenFarm: [[0.5, 1.05, 0], [0.72, 1.3, 1], [1.1, 1.05, 0], [1.32, 1.38, 1], [0.95, 1.62, 0], [1.55, 1.15, 1], [1.62, 1.65, 0], [0.4, 1.55, 1], [1.2, 0.85, 0], [0.62, 0.82, 1]],
  pigFarm: [[0.58, 1.22, 0], [1.15, 1.05, 1], [1.42, 1.52, 0], [0.88, 1.62, 1], [1.62, 1.12, 0]],
  sheepFarm: [[0.5, 1.12, 0], [1.0, 1.0, 1], [1.45, 1.25, 0], [0.75, 1.55, 1], [1.25, 1.65, 0], [1.65, 1.6, 1]],
};
function drawLivestock(c, ax, ay, base, r, kind, level = UPGRADE.max) {
  agSet(c, ax, ay, base, r);
  const P = (u, v, h) => iso(ax, ay, u, v, h);
  const fence = [[[0, 0], [2, 0]], [[0, 0], [0, 2]], [[2, 0], [2, 2]], [[1, 2], [2, 2]], [[0, 2], [0.2, 2]]].map(([a, b]) => [rotUV(...a, r), rotUV(...b, r)]);
  const isFront = ([a, b]) => (a[0] === 2 && b[0] === 2) || (a[1] === 2 && b[1] === 2);
  // staccionata: pali spessi con la testa chiara, due traverse con la luce sopra
  const drawFence = seg => {
    const [a, b] = seg, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 5));
    for (const z of [1.8, 3.8]) {
      const p0 = P(a[0], a[1], base + z / STEP), p1 = P(b[0], b[1], base + z / STEP);
      c.strokeStyle = '#7a4e2a'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
      if (DETAIL) aline(c, [p0[0], p0[1] - 0.35], [p1[0], p1[1] - 0.35], '#c08a52', 0.9);
    }
    c.lineWidth = 1.2;
    for (let i = 0; i <= n; i++) {
      const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n, p0 = P(u, v, base), p1 = P(u, v, base + 5 / STEP);
      c.strokeStyle = '#5e3c20'; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
      if (DETAIL) { c.fillStyle = '#a8784a'; c.fillRect(p1[0] - 0.6, p1[1] - 0.3, 1.2, 0.6); }
    }
    c.lineWidth = 1;
  };
  // cancello aperto verso dentro, appeso al palo di destra del varco
  const drawGate = () => {
    const h0 = rotUV(1.0, 2.0, r), h1 = rotUV(0.86, 1.78, r);
    for (const z of [1.5, 2.8, 4.1]) line(c, P(h0[0], h0[1], base + z / STEP), P(h1[0], h1[1], base + z / STEP), '#b08a5a');
    line(c, P(h0[0], h0[1], base + 1.5 / STEP), P(h1[0], h1[1], base + 4.1 / STEP), '#b08a5a');
    for (const p of [h0, h1]) line(c, P(p[0], p[1], base), P(p[0], p[1], base + 4.4 / STEP), '#7a4e2a');
  };
  // ciuffi d'erba sparsi (fissi: dipendono solo dal posto)
  const tufts = () => {
    if (!DETAIL) return;
    c.strokeStyle = '#4c9a3c'; c.lineWidth = 0.45; c.beginPath();
    for (let i = 0; i < 46; i++) {
      const u = 0.08 + ((i * 0.618) % 1) * 1.84, v = 0.08 + ((i * 0.377 + 0.13) % 1) * 1.84, q = rotUV(u, v, r), p = P(q[0], q[1], base);
      c.moveTo(p[0] - 0.7, p[1]); c.lineTo(p[0] - 0.3, p[1] - 1.2); c.moveTo(p[0], p[1]); c.lineTo(p[0], p[1] - 1.5); c.moveTo(p[0] + 0.7, p[1]); c.lineTo(p[0] + 0.4, p[1] - 1.1);
    }
    c.stroke();
  };
  // terra battuta, sentieri e (maiali) la pozza di fango
  groundPoly(c, ax, ay, base, r, ellipsePts(0.6, 0.8, 0.55, 0.22, 20, 0.03), '#9c8a5a');
  tufts();
  { const SBx = AG_SHEDS[kind].box, d0 = SBx[0] + 0.28, d1 = SBx[0] + 0.57;   // sentiero dal cancello alla porta del ricovero
    const dc = (d0 + d1) / 2; groundPoly(c, ax, ay, base, r, [[0.48, 2.0], [0.72, 2.0], [0.66, 1.7], [dc + 0.1, SBx[3] + 0.06], [dc - 0.1, SBx[3] + 0.06], [0.54, 1.7]], '#b0905e'); }
  if (kind === 'pigFarm') { groundPoly(c, ax, ay, base, r, ellipsePts(1.45, 1.3, 0.32, 0.22, 22, 0.04), '#6b4a2e'); groundPoly(c, ax, ay, base, r, ellipsePts(1.42, 1.3, 0.2, 0.12, 18, 0.03), '#5a3c24'); }
  if (kind === 'chickenFarm') for (let i = 0; i < 14; i++) { const p = rotUV(0.3 + (i * 0.37) % 1.4, 0.75 + ((i * 0.53) % 1), r); const q = P(p[0], p[1], base); c.fillStyle = '#e8d8a0'; c.fillRect(q[0], q[1], 0.8, 0.8); }   // mangime per terra
  fence.filter(f => !isFront(f)).forEach(drawFence);
  const S = AG_SHEDS[kind], SB = S.box, extra = [];
  const shed = Object.assign({}, S, { doors: [
    { face: '+v', a: SB[0] + 0.3, b: SB[0] + 0.55, z1: kind === 'chickenFarm' ? 4 : S.h - 3, color: '#5a3a22', cross: kind === 'cowFarm' || kind === 'sheepFarm' },
    ...agWins('+v', [SB[0] + 0.08, SB[2] - 0.2], S.h * 0.4, S.h * 0.8, 0.1, kind === 'chickenFarm' ? '#f2d26a' : '#9fd3e8'),
    ...agWins('-v', [SB[0] + 0.15, SB[0] + 0.45, SB[2] - 0.2], S.h * 0.4, S.h * 0.8, 0.1),
    ...agWins('+u', [SB[1] + 0.1, SB[3] - 0.2], S.h * 0.4, S.h * 0.8, 0.1), ...agWins('-u', [SB[1] + 0.1, SB[3] - 0.2], S.h * 0.4, S.h * 0.8, 0.1),
  ], after(bx, top) { agRibs(SB, S.z || 0, (S.z || 0) + S.h, 0.07, shadeC(S.col.l, -0.25), 0.3); } });
  if (kind === 'chickenFarm') {   // pollaio rialzato: gambe e scaletta
    for (const [u, v] of [[0.14, 0.16], [0.9, 0.16], [0.14, 0.48], [0.9, 0.48]]) extra.push({ box: [u - 0.015, v - 0.015, u + 0.015, v + 0.015], h: 2, col: AGC.wood });
    extra.push({ box: [0.5, 0.52, 0.6, 0.72], h: 0.8, col: AGC.wood, after(bx, top) {   // scaletta
      if (!DETAIL) return; for (let k = 0; k < 4; k++) { const v = 0.55 + k * 0.045; aline(c, sbP(0.5, v, top + (2 - k * 0.5) / STEP), sbP(0.6, v, top + (2 - k * 0.5) / STEP), '#6b4426', 0.6); }
    } });
    extra.push({ box: [1.3, 0.14, 1.5, 0.34], h: 14, z: 3, cyl: true, col: { l: '#e8eaec', r: '#bfc4c9', t: '#d0d4d8' }, after(bx, top) { agCone([1.3, 0.14, 1.5, 0.34], top, '#c0c6cc', 4); } });
    for (const [u, v] of [[1.32, 0.16], [1.48, 0.16], [1.32, 0.32], [1.48, 0.32]]) extra.push({ box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h: 3, col: AGC.steel });
    extra.push({ box: [1.1, 0.7, 1.4, 0.78], h: 1.2, col: hflat('#d23a32', '#a82c26', '#e8d8a0') });   // mangiatoia
  }
  if (kind === 'cowFarm') {
    extra.push({ box: [1.15, 0.14, 1.85, 0.5], h: 7, col: hflat('#9a6e3c', '#7a5530', '#9a6e3c'), roof: { rh: 3, back: '#4a3a32', roof: '#5e4a3e', gable: '#7a5530' } },   // fienile aperto
      { group: [{ box: [1.22, 0.2, 1.42, 0.42], h: 3, col: AGC.hay }, { box: [1.44, 0.2, 1.64, 0.42], h: 3, col: AGC.hay }, { box: [1.3, 0.22, 1.56, 0.4], h: 3, z: 3, col: AGC.hay }] },
      { box: [1.15, 0.66, 1.75, 0.74], h: 2.4, col: AGC.wood, after(bx, top) { if (DETAIL) sbFill(c, [sbP(1.17, 0.68, top), sbP(1.73, 0.68, top), sbP(1.73, 0.72, top), sbP(1.17, 0.72, top)], '#c9a84a'); } },   // mangiatoia col fieno
      { box: [0.18, 1.82, 0.4, 1.9], h: 2, col: hflat('#8a8f96', '#6f747a', '#7ab8d8') });   // abbeveratoio
  }
  if (kind === 'pigFarm') {
    for (const u of [1.25, 1.62]) extra.push({ box: [u - 0.1, 0.18, u + 0.1, 0.42], h: 4, col: hflat('#c9b07a', '#a8905e', '#c9b07a'), roof: { rh: 3, back: '#7a5a3a', roof: '#9a7a4a', gable: '#a8905e' }, doors: [{ face: '+v', a: u - 0.04, b: u + 0.04, z1: 3, color: '#3a2a1a' }] });
    extra.push({ box: [0.2, 1.84, 0.6, 1.92], h: 1.6, col: AGC.concrete, after(bx, top) { if (DETAIL) sbFill(c, [sbP(0.22, 1.86, top), sbP(0.58, 1.86, top), sbP(0.58, 1.9, top), sbP(0.22, 1.9, top)], '#c9a86a'); } });
  }
  if (kind === 'sheepFarm') {
    extra.push(agBale(1.25, 0.25), agBale(1.45, 0.25), agBale(1.35, 0.42),
      { box: [1.6, 0.18, 1.85, 0.3], h: 5, col: AGC.wood, after(bx, top) { if (!DETAIL) return; for (let k = 0; k <= 5; k++) aline(c, sbP(1.6 + k * 0.05, 0.3, SB_B), sbP(1.6 + k * 0.05, 0.3, top), '#6b4426', 0.6); } },   // rastrelliera
      { group: [   // cane da pastore
        { box: [1.72, 1.82, 1.84, 1.86], h: 1.8, z: 0.8, col: hflat('#2b2b30', '#1e1e22', '#2b2b30') },
        { box: [1.84, 1.81, 1.88, 1.87], h: 1.6, z: 1.8, col: hflat('#f4f4f2', '#d2d2ce', '#2b2b30') },
        { box: [1.73, 1.83, 1.75, 1.85], h: 0.8, col: hflat('#2b2b30', '#1e1e22') }, { box: [1.81, 1.83, 1.83, 1.85], h: 0.8, col: hflat('#2b2b30', '#1e1e22') },
      ] });
  }
  const herd = AG_HERD[kind], shown = Math.max(1, Math.ceil(herd.length * (Math.min(level, UPGRADE.max) + 1) / (UPGRADE.max + 1)));
  const animals = herd.slice(0, shown).map(([u, v, o], i) => agAnimal(kind, u, v, !!o, i % 3 === 2));
  drawParts2(c, ax, ay, base, r, [shed, ...extra, ...animals]);
  fence.filter(isFront).forEach(drawFence);
  drawGate();
}

// ============ Magazzino 2x2 (alimenti, o merci con goods = true) ============
// capannone di lamiera con i lucernari e gli sfiati, banchina di carico con i portoni a doghe e il camion
// in retromarcia, palazzina degli uffici, insegna con le merci, muletto e bancali sul piazzale, lampione
function drawWarehouse(c, ax, ay, base, r, goods) {
  agSet(c, ax, ay, base, r);
  const wall = goods ? hflat('#c3cbd6', '#9da6b2', '#8a949e') : hflat('#dcd6c8', '#b6b0a2', '#8a949e');
  const band = goods ? '#e07b39' : '#3fa34d', HB = [0.12, 0.2, 1.6, 1.28];
  groundRect(c, ax, ay, base, [0.04, 1.28, 1.96, 1.98], r, '#8b8e94');                 // piazzale
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.24, 1.98], [0.24, 1.4]], '#f2c230', 0.7); groundLine(c, ax, ay, base, r, [[0.76, 1.98], [0.76, 1.4]], '#f2c230', 0.7);
    for (const u of [1.16, 1.48]) groundLine(c, ax, ay, base, r, [[u - 0.12, 1.42], [u - 0.12, 1.9]], '#eeeeee', 0.5);
  }
  const roller = [[0.3, 0.7], [0.9, 1.15], [1.25, 1.5]];
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: HB, h: 20, col: wall, doors: [
        { face: '+v', a: 0.3, b: 0.7, z1: 11, color: '#7c838b' }, { face: '+v', a: 0.9, b: 1.15, z0: 3, z1: 11, color: '#7c838b' }, { face: '+v', a: 1.25, b: 1.5, z0: 3, z1: 11, color: '#7c838b' },
        { face: '+v', a: 0.12, b: 1.6, z0: 14.5, z1: 15.2, color: band }, { face: '-v', a: 0.12, b: 1.6, z0: 14.5, z1: 15.2, color: band },
        { face: '+u', a: 0.2, b: 1.28, z0: 14.5, z1: 15.2, color: band }, { face: '-u', a: 0.2, b: 1.28, z0: 14.5, z1: 15.2, color: band },
        ...agWins('-u', [0.35, 0.7, 1.05], 16, 18.5, 0.2), ...agWins('+u', [0.35, 0.7, 1.05], 16, 18.5, 0.2), ...agWins('-v', [0.25, 0.65, 1.05, 1.4], 16, 18.5, 0.2),
        { face: '-v', a: 0.4, b: 0.75, z1: 11, color: '#7c838b' }, { face: '-u', a: 0.9, b: 1.05, z1: 7.5, color: '#3c8a4a' },
        agSign('+v', HB, 0.3, 1.5, 16, 19.5, band, goods ? ['planks', 'tables', 'shirts'] : ['wheat', 'carrot', 'milk']),
      ], after(bx, top) {
        agRibs(HB, 0, 14.5, 0.045, '#6b7682', 0.28);
        for (const [a, b] of roller) agRollerLines('+v', HB, a, b, a === 0.3 ? 0 : 3, 11);
        agRollerLines('-v', HB, 0.4, 0.75, 0, 11);
        agFlatRoof(HB, top, '#8e98a2');
        if (DETAIL) for (const u of [0.25, 0.55, 0.85, 1.15]) agSkylight(u, 0.38, u + 0.18, 1.1, top);
        agSignPaint(HB, this.doors);
      } },
      { box: [1.42, 0.3, 1.47, 0.35], h: 4, z: 20, cyl: true, col: { l: '#b8bec6', r: '#8f959d', t: '#5b6068' } },
      { box: [0.18, 0.3, 0.23, 0.35], h: 4, z: 20, cyl: true, col: { l: '#b8bec6', r: '#8f959d', t: '#5b6068' } },
    ] },
    // banchina di carico con i paracolpi
    { box: [0.86, 1.28, 1.56, 1.4], h: 3, col: AGC.concrete, after(bx, top) {
      if (!DETAIL) return; aline(c, sbP(0.86, 1.4, top), sbP(1.56, 1.4, top), '#f2c230', 0.9);
      if (sbSeen('+v')) for (const u of [0.92, 1.12, 1.27, 1.47]) { const p = agP(u, 1.4, 1.2); c.fillStyle = '#1e1e22'; c.fillRect(p[0] - 0.8, p[1] - 1.5, 1.6, 2); }
    } },
    // palazzina degli uffici
    { box: [1.66, 0.24, 1.92, 0.96], h: 14, col: hflat('#eceae4', '#c9c6bd', '#9aa1a9'), doors: [
      { face: '+v', a: 1.72, b: 1.86, z1: 7, color: '#3f6fd9' }, ...agWins('+v', [1.72], 9, 12.5, 0.14),
      ...agWins('+u', [0.32, 0.52, 0.72], 2.5, 6, 0.12), ...agWins('+u', [0.32, 0.52, 0.72], 9, 12.5, 0.12),
      ...agWins('-v', [1.72], 2.5, 6, 0.14), ...agWins('-v', [1.72], 9, 12.5, 0.14),
      { face: '+u', a: 0.24, b: 0.96, z0: 13, z1: 14, color: band }, { face: '+v', a: 1.66, b: 1.92, z0: 13, z1: 14, color: band },
    ], after(bx, top) { agFlatRoof([1.66, 0.24, 1.92, 0.96], top); } },
    { box: [1.7, 0.52, 1.86, 0.7], h: 3, z: 14, col: AGC.steel },   // condizionatore
    // camion in retromarcia alla banchina; bancali e muletto accanto agli uffici, lontani dal camion
    // (prima il muletto e un bancale stavano davanti al camion e in una rotazione non si capiva cos'erano)
    agVehicle('van', 1.04, 1.62, true),
    agPallet(1.5, 1.42, goods ? 'boxes' : 'sacks', goods ? '#c9a46a' : '#e8dcc0'), agPallet(1.68, 1.42, goods ? 'boxes' : 'sacks', goods ? '#c9a46a' : '#e8dcc0', 5),
    agPallet(1.86, 1.42, 'boxes', goods ? '#dcbf8a' : '#a0703f'), agForklift(1.7, 1.72), agLamp(0.08, 1.36),
  ]);
}

// ============ Fabbrica alimentare 2x2 ============
// capannone di mattoni con il tetto a denti di sega (vetri verso il fondo), ciminiera a fasce che fuma,
// due silos della farina con il nastro che porta in fabbrica, uffici con l'insegna, camion, sacchi
function drawFactory(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const brick = { l: '#b0603f', r: '#8a4a30', t: '#7d8590' }, HB = [0.1, 0.22, 1.36, 1.36], H = 16;
  groundRect(c, ax, ay, base, [0.04, 1.36, 1.96, 1.98], r, '#8b8e94');
  if (DETAIL) groundLine(c, ax, ay, base, r, [[0.24, 1.98], [0.24, 1.46], [0.76, 1.46], [0.76, 1.98]], '#f2c230', 0.7);
  const teeth = [0, 1, 2, 3].map(i => [HB[1] + 0.04 + i * 0.28, HB[1] + 0.04 + (i + 1) * 0.28]);
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: HB, h: H, col: brick, doors: [
        { face: '+v', a: 0.3, b: 0.7, z1: 11, color: '#7c838b' },
        ...agWins('+v', [0.82, 1.02], 3, 9, 0.14), ...agWins('-v', [0.2, 0.45, 0.7, 0.95, 1.15], 4, 11, 0.14),
        ...agWins('+u', [0.32, 0.56, 0.8, 1.04], 4, 11, 0.14), ...agWins('-u', [0.32, 0.56, 0.8, 1.04], 4, 11, 0.14),
        { face: '+v', a: 0.1, b: 1.36, z0: 12.5, z1: 13.3, color: '#e8dcc0' }, { face: '+u', a: 0.22, b: 1.36, z0: 12.5, z1: 13.3, color: '#e8dcc0' },
        { face: '-u', a: 0.22, b: 1.36, z0: 12.5, z1: 13.3, color: '#e8dcc0' }, { face: '-v', a: 0.1, b: 1.36, z0: 12.5, z1: 13.3, color: '#e8dcc0' },
      ], after(bx, top) {
        agRollerLines('+v', HB, 0.3, 0.7, 0, 11);
        // denti di sega: per ogni dente falda inclinata verso +v e vetrata verticale verso -v
        const list = teeth.map(([v0, v1]) => ({ v0, v1, d: rotUV(0.7, (v0 + v1) / 2, r) })).sort((a, b) => a.d[0] + a.d[1] - b.d[0] - b.d[1]);
        const T = top, RH = 4 / STEP, u0 = HB[0] + 0.03, u1 = HB[2] - 0.03;
        for (const { v0, v1 } of list) {
          const glass = [sbP(u0, v0, T), sbP(u1, v0, T), sbP(u1, v0, T + RH), sbP(u0, v0, T + RH)];
          const roof = [sbP(u0, v0, T + RH), sbP(u1, v0, T + RH), sbP(u1, v1, T), sbP(u0, v1, T)];
          const sideA = [sbP(u0, v0, T), sbP(u0, v0, T + RH), sbP(u0, v1, T)], sideB = [sbP(u1, v0, T), sbP(u1, v0, T + RH), sbP(u1, v1, T)];
          for (const s of [sideA, sideB]) sbFill(c, s, '#8a4a30');
          sbFill(c, glass, '#7fb0c8'); sbFill(c, roof, '#7d8590');
          if (DETAIL) { aline(c, roof[0], roof[1], '#aab3bc', 0.8); for (let k = 1; k < 8; k++) { const u = u0 + (u1 - u0) * k / 8; aline(c, sbP(u, v0, T), sbP(u, v0, T + RH), '#e8f4fa', 0.5); } }
        }
      } },
      { box: [1.06, 0.3, 1.24, 0.48], h: 44, cyl: true, col: { l: '#b0603f', r: '#8a4a30', t: '#3a2a24', band: [0.82, 0.92], bandColor: '#e8dcc0' }, after(bx, top) {
        const p = sbP(1.15, 0.39, top); agSmoke(p[0], p[1] - 1, 0.2);
      } },
    ] },
    // silos della farina
    { box: [1.48, 0.12, 1.76, 0.4], h: 28, z: 2, cyl: true, col: { l: '#f2f2ee', r: '#cfd1cc', t: '#e4e6e2' }, after(bx, top) { agTankLines([1.48, 0.12, 1.76, 0.4], SB_B + 2 / STEP, top, '#b8bab4'); agCone([1.48, 0.12, 1.76, 0.4], top, '#d8dad6', 4); } },
    { box: [1.48, 0.5, 1.76, 0.78], h: 28, z: 2, cyl: true, col: { l: '#f2f2ee', r: '#cfd1cc', t: '#e4e6e2' }, after(bx, top) { agTankLines([1.48, 0.5, 1.76, 0.78], SB_B + 2 / STEP, top, '#b8bab4'); agCone([1.48, 0.5, 1.76, 0.78], top, '#d8dad6', 4); } },
    ...[[1.5, 0.14], [1.74, 0.14], [1.5, 0.76], [1.74, 0.76]].map(([u, v]) => ({ box: [u - 0.012, v - 0.012, u + 0.012, v + 0.012], h: 2, col: AGC.steel })),
    // nastro coperto dai silos al capannone
    { box: [1.36, 0.42, 1.5, 0.48], h: 2.5, z: 22, col: hflat('#d8dad6', '#b8bab4', '#e4e6e2') },
    { box: [1.52, 0.42, 1.56, 0.48], h: 22, col: AGC.steel },
    // uffici con l'insegna
    { box: [1.46, 0.92, 1.92, 1.36], h: 11, col: hflat('#e8dcc0', '#c4b898', '#9aa1a9'), doors: [
      { face: '+v', a: 1.62, b: 1.76, z1: 7, color: '#3f6fd9' }, ...agWins('+v', [1.5, 1.8], 3, 7, 0.1), ...agWins('+u', [1.0, 1.18], 3, 7, 0.12),
      ...agWins('-u', [1.0, 1.18], 3, 7, 0.12), ...agWins('-v', [1.52, 1.72], 3, 7, 0.14),
      agSign('+v', [1.46, 0.92, 1.92, 1.36], 1.48, 1.9, 8, 10.5, '#2f8f5b', ['pasta', 'sauce']),
      agSign('+u', [1.46, 0.92, 1.92, 1.36], 0.95, 1.33, 8, 10.5, '#2f8f5b', ['chips']),
    ], after(bx, top) { agFlatRoof([1.46, 0.92, 1.92, 1.36], top); agSignPaint([1.46, 0.92, 1.92, 1.36], this.doors); } },
    agVehicle('van', 1.04, 1.64, true), agPallet(1.3, 1.54, 'sacks', '#efe6d0'), agPallet(1.3, 1.74, 'sacks', '#efe6d0', 5),
    agPallet(1.5, 1.6, 'boxes', '#c9a46a'), agLamp(0.1, 1.9), agPlanter(1.88, 1.48),
  ]);
}

// ============ Caseificio 2x2 ============
// edificio bianco con il tetto azzurro e la fascia blu, tre cisterne d'acciaio unite dai tubi, camion del latte,
// bidoni, forme di formaggio su un bancale, insegna con latte e formaggio, aiuola con l'albero
function drawDairy(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const HB = [0.12, 0.28, 1.3, 1.38], tank = { l: '#e2e6ea', r: '#aab2ba', t: '#eef2f5' }, BLUE = '#3f6fd9';
  groundRect(c, ax, ay, base, [0.04, 1.38, 1.96, 1.98], r, '#8b8e94');
  groundRect(c, ax, ay, base, [1.4, 1.1, 1.96, 1.36], r, '#7b7f86');
  drawParts2(c, ax, ay, base, r, [
    { box: HB, h: 14, col: hflat('#f4f4f0', '#d2d4cc', '#f4f4f0'), roof: { rh: 6, back: '#2f55b0', roof: BLUE, gable: '#d2d4cc' }, doors: [
      { face: '+v', a: 0.3, b: 0.7, z1: 10, color: '#7c838b' }, ...agWins('+v', [0.85, 1.08], 4, 9, 0.14),
      ...agWins('-v', [0.25, 0.55, 0.85, 1.1], 4, 9, 0.14), ...agWins('+u', [0.42, 0.7, 0.98], 4, 9, 0.16), ...agWins('-u', [0.42, 0.7, 0.98], 4, 9, 0.16),
      { face: '+v', a: 0.12, b: 1.3, z0: 11, z1: 12, color: BLUE }, { face: '-v', a: 0.12, b: 1.3, z0: 11, z1: 12, color: BLUE },
      { face: '+u', a: 0.28, b: 1.38, z0: 11, z1: 12, color: BLUE }, { face: '-u', a: 0.28, b: 1.38, z0: 11, z1: 12, color: BLUE },
      agSign('+u', HB, 0.4, 1.25, 1.5, 3.6, BLUE, ['milk', 'cheese', 'butter']),
    ], after(bx, top) { agRollerLines('+v', HB, 0.3, 0.7, 0, 10); agSignPaint(HB, this.doors); } },
    ...[[1.42, 0.14], [1.42, 0.5]].map(([u, v]) => ({ box: [u, v, u + 0.3, v + 0.3], h: 26, z: 2, cyl: true, col: tank, after(bx, top) {
      agTankLines([u, v, u + 0.3, v + 0.3], SB_B + 2 / STEP, top, '#9aa1a9'); agDome([u, v, u + 0.3, v + 0.3], top, '#d0d6dc', 3);
    } })),
    { box: [1.76, 0.86, 1.94, 1.04], h: 16, z: 2, cyl: true, col: tank, after(bx, top) { agDome([1.76, 0.86, 1.94, 1.04], top, '#d0d6dc', 2); } },
    ...[[1.45, 0.17], [1.69, 0.17], [1.45, 0.77], [1.69, 0.77], [1.78, 1.02], [1.92, 1.02]].map(([u, v]) => ({ box: [u - 0.012, v - 0.012, u + 0.012, v + 0.012], h: 2, col: AGC.steel })),
    { box: [1.3, 0.6, 1.42, 0.66], h: 1.5, z: 16, col: AGC.steel }, { box: [1.3, 0.24, 1.42, 0.3], h: 1.5, z: 12, col: AGC.steel },   // tubi
    { box: [1.56, 0.8, 1.62, 1.0], h: 1.5, z: 6, col: AGC.steel },
    agVehicle('van', 1.62, 1.6, true),
    agCan(0.82, 1.46), agCan(0.88, 1.46), agCan(0.85, 1.52),
    { group: [   // forme di formaggio su un bancale
      { box: [1.0, 1.44, 1.2, 1.6], h: 1, col: AGC.wood },
      ...[[1.05, 1.49], [1.15, 1.49], [1.05, 1.56], [1.15, 1.56]].map(([u, v], i) => ({ box: [u - 0.04, v - 0.035, u + 0.04, v + 0.035], h: 1.6, z: 1 + (i > 1 ? 0 : 0), cyl: true, col: { l: '#f2c84a', r: '#d8a830', t: '#f8dc7a' } })),
      { box: [1.06, 1.48, 1.14, 1.56], h: 1.6, z: 2.6, cyl: true, col: { l: '#f2c84a', r: '#d8a830', t: '#f8dc7a' } },
    ] },
    { box: [0.08, 1.84, 0.12, 1.88], h: 9, col: AGC.dark, after(bx, top) {   // cartello col latte
      if (!DETAIL) return; const p = sbP(0.1, 1.86, top); R_C.fillStyle = '#ffffff'; R_C.fillRect(p[0] - 3.5, p[1] - 4, 7, 5); R_C.strokeStyle = BLUE; R_C.lineWidth = 0.6; R_C.strokeRect(p[0] - 3.5, p[1] - 4, 7, 5);
      R_C.save(); R_C.translate(p[0] - 2.2, p[1] - 3.8); R_C.scale(0.19, 0.19); drawGoodIcon(R_C, 'milk'); R_C.restore();
    } },
    partTree(c, ax, ay, base, 1.84, 1.86, 4), agLamp(0.6, 1.92),
  ]);
}

// ============ Macello e industria della carne 2x2 ============
// capannone a pannelli con la fascia rossa e l'insegna, cella frigorifera bianca con i gruppi frigo che girano,
// recinto d'attesa con gli animali, ciminiera, camion frigorifero
function drawSlaughterhouse(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const HB = [0.12, 0.22, 1.3, 1.34], RED = '#c83232', CB = [1.42, 0.2, 1.9, 1.0];
  groundRect(c, ax, ay, base, [0.04, 1.34, 1.3, 1.98], r, '#8b8e94');
  groundRect(c, ax, ay, base, [1.36, 1.2, 1.96, 1.96], r, '#9c8a5a');                  // recinto d'attesa
  if (DETAIL) groundLine(c, ax, ay, base, r, [[1.36, 1.2], [1.96, 1.2], [1.96, 1.96], [1.36, 1.96], [1.36, 1.2]], '#6b4426', 0.8);
  const P = (u, v, z) => iso(ax, ay, u, v, base + z / STEP);
  // staccionata di linee, un pezzo per lato (così si ordina con l'edificio e gli animali)
  const penPart = (a, b) => ({ box: [Math.min(a[0], b[0]) - 0.01, Math.min(a[1], b[1]) - 0.01, Math.max(a[0], b[0]) + 0.01, Math.max(a[1], b[1]) + 0.01], h: 4.5, draw() {
    const A = rotUV(...a, r), B = rotUV(...b, r);
    for (const z of [1.8, 3.6]) line(c, P(A[0], A[1], z), P(B[0], B[1], z), '#8a5a32');
    const n = Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) * 6);
    for (let i = 0; i <= n; i++) { const u = A[0] + (B[0] - A[0]) * i / n, v = A[1] + (B[1] - A[1]) * i / n; line(c, P(u, v, 0), P(u, v, 4.5), '#5e3c20'); }
  } });
  const pen = [[[1.36, 1.2], [1.96, 1.2]], [[1.36, 1.2], [1.36, 1.96]], [[1.96, 1.2], [1.96, 1.96]], [[1.36, 1.96], [1.96, 1.96]]].map(([a, b]) => penPart(a, b));
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: HB, h: 16, col: hflat('#d0cbbe', '#aba597', '#7d8590'), doors: [
        { face: '+v', a: 0.3, b: 0.7, z1: 10, color: '#7c838b' }, { face: '+v', a: 0.85, b: 1.15, z0: 3, z1: 10, color: '#7c838b' },
        { face: '+v', a: 0.12, b: 1.3, z0: 11.5, z1: 15.5, color: RED }, { face: '-v', a: 0.12, b: 1.3, z0: 11.5, z1: 15.5, color: RED },
        { face: '+u', a: 0.22, b: 1.34, z0: 11.5, z1: 15.5, color: RED }, { face: '-u', a: 0.22, b: 1.34, z0: 11.5, z1: 15.5, color: RED },
        ...agWins('+u', [0.35, 0.6, 0.85, 1.1], 6, 9.5, 0.14), ...agWins('-u', [0.35, 0.6, 0.85, 1.1], 6, 9.5, 0.14), ...agWins('-v', [0.25, 0.5, 0.75, 1.0], 6, 9.5, 0.14),
        agSign('+v', HB, 0.2, 1.22, 11.8, 15.2, RED, ['freshMeat', 'sausages', 'ham']),
        agSign('-u', HB, 0.3, 1.26, 11.8, 15.2, RED, ['packedMeat']),
      ], after(bx, top) {
        agRibs(HB, 0, 11.5, 0.12, '#8a8578', 0.3); agRollerLines('+v', HB, 0.3, 0.7, 0, 10); agRollerLines('+v', HB, 0.85, 1.15, 3, 10);
        agFlatRoof(HB, top, '#7d8590'); agSkylight(0.3, 0.5, 0.6, 1.0, top); agSkylight(0.75, 0.5, 1.05, 1.0, top);
        agSignPaint(HB, this.doors);
      } },
      { box: [1.0, 0.3, 1.14, 0.44], h: 30, cyl: true, col: { l: '#9aa1a9', r: '#6f767e', t: '#3a3f47' }, after(bx, top) { const p = sbP(1.07, 0.37, top); agSmoke(p[0], p[1] - 1, 0.6, true); } },
    ] },
    { box: [0.85, 1.34, 1.15, 1.42], h: 3, col: AGC.concrete },   // banchina
    { group: [
      { box: CB, h: 13, col: hflat('#eef2f5', '#c9d1d8', '#d8dee4'), doors: [
        { face: '+v', a: 1.52, b: 1.8, z1: 9, color: '#9fb0c0' }, { face: '+u', a: 0.4, b: 0.7, z1: 9, color: '#9fb0c0' }, { face: '-v', a: 1.52, b: 1.8, z1: 9, color: '#9fb0c0' },
        { face: '+v', a: 1.42, b: 1.9, z0: 10.5, z1: 11.5, color: '#3f9ad9' }, { face: '+u', a: 0.2, b: 1.0, z0: 10.5, z1: 11.5, color: '#3f9ad9' },
        { face: '-v', a: 1.42, b: 1.9, z0: 10.5, z1: 11.5, color: '#3f9ad9' }, { face: '-u', a: 0.2, b: 1.0, z0: 10.5, z1: 11.5, color: '#3f9ad9' },
      ], after(bx, top) {
        agRibs(CB, 0, 10.5, 0.08, '#aab3bc', 0.35); agFlatRoof(CB, top, '#c9d1d8');
        if (!DETAIL) return; if (sbSeen('+v')) { const p = agP(1.66, 1.0, 6.5); c.fillStyle = '#3f9ad9'; c.beginPath(); c.arc(p[0], p[1], 1.5, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(p[0] - 1, p[1] - 0.2, 2, 0.4); c.fillRect(p[0] - 0.2, p[1] - 1, 0.4, 2); }
      } },
      ...[0.36, 0.7].map(v => ({ box: [1.5, v - 0.1, 1.82, v + 0.1], h: 4, z: 13, col: AGC.steel, after(bx, top) {
        if (!DETAIL) return; animSeen = true;
        for (const du of [0.08, 0.24]) { const p = sbP(1.5 + du, v, top); c.fillStyle = '#5b6068'; c.beginPath(); c.ellipse(p[0], p[1], 2.2, 1.1, 0, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#9aa1a9'; c.lineWidth = 0.4; c.beginPath(); for (let k = 0; k < 3; k++) { const t = animT * 6 + du * 10 + k * 2.1; c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(t) * 2, p[1] + Math.sin(t)); } c.stroke(); }
      } })),
    ] },
    agAnimal('cowFarm', 1.6, 1.4, false, false), agAnimal('pigFarm', 1.56, 1.76, false, true), agAnimal('cowFarm', 1.82, 1.66, true, false),
    agVehicle('van', 1.0, 1.66, true), agVehicle('car', 0.1, 1.66, true, '#c83232'), agLamp(0.84, 1.92), ...pen,
  ]);
}

// ============ Panificio 1x1 ============
// bottega color crema con il tetto di coppi, il comignolo del forno che fuma, vetrina col pane, tenda a righe,
// insegna a bandiera, sacchi di farina sul retro, lavagnetta e cesti di pane sul marciapiede
function drawBakery(c, x, y, base, r) {
  withRotSize(1, () => {
    agSet(c, x, y, base, r);
    const FV = 0.74, B = [0.1, 0.1, 0.9, FV];
    groundRect(c, x, y, base, [0.02, FV, 0.98, 0.98], r, '#d2ccbf');
    const shop = sbShopFront('bakery', 0.12, 0.88, FV, false);
    drawParts2(c, x, y, base, r, [
      { box: B, h: 15, col: { l: '#f0dcb4', r: '#cdb890', t: '#f0dcb4' }, roof: { rh: 7, back: '#8a3a22', roof: '#b0502e', gable: '#cdb890' },
        chimney: { box: [0.66, 0.2, 0.78, 0.32], over: 4, col: { l: '#e8d8bc', r: '#c4b498', t: '#5a4a3a' } }, doors: [
          ...shop.doors,
          ...agWins('-v', [0.2, 0.6], 4, 10, 0.18), ...agWins('+u', [0.2, 0.46], 4, 10, 0.16), ...agWins('-u', [0.2, 0.46], 4, 10, 0.16),
          { face: '-v', a: 0.4, b: 0.54, z1: 8, color: '#6b3a24' },
          ...agWins('+u', [0.18, 0.44], 4, 10, 0.03, '#6b8a4a'), ...agWins('+u', [0.35, 0.61], 4, 10, 0.03, '#6b8a4a'),
        ], after(bx, top) {
          shop.after();
          if (DETAIL) { const p = sbP(0.72, 0.26, SB_B + (15 + 7 + 4) / STEP); agSmoke(p[0], p[1], 0.4, true); }
        } },
      ...shop.parts,
      ...sbOutside('bakery', 0.12, 0.88, FV, 0.24),
    ]);
  });
}

// ============ Supermercato 2x2 ============
// parcheggio con le auto, marciapiede con frutta, fiori e carrelli, bussola di vetro con la pensilina, tende a
// righe, vetrine con gli scaffali, insegna sul tetto; tetto con parapetto, condizionatore e lucernari;
// dietro la banchina di carico con il furgone (richiesta dell'utente del 07/12, prova approvata)
// b = l'edificio vero: allora nel parcheggio ci sono le auto di chi è venuto a fare la spesa (anim.js)
function drawSupermarket(c, ax, ay, base, r, b) {
  agSet(c, ax, ay, base, r);
  const P = (u, v, z) => sbP(u, v, base + (z || 0) / STEP);
  const fwd = rotVec(0, 1, r), side = rotVec(1, 0, r);
  const RED = '#d23a32', WHITE = { l: '#f1eee6', r: '#d3cfc5', t: '#a9b0b8', plain: true };
  const GLASS = '#9fd3e8', V0 = 0.28, FV = 1.24, H = 24;
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, 0.3], r, '#8d8f94');          // piazzale di carico dietro
  groundRect(c, ax, ay, base, [0.02, FV, 1.98, 1.42], r, '#d2ccbf');           // marciapiede
  groundRect(c, ax, ay, base, [0.02, 1.42, 1.98, 1.98], r, '#4f5258');         // parcheggio
  if (DETAIL) {
    for (const u of [0.1, 0.32, 0.54, 0.76, 1.24, 1.46, 1.68, 1.9]) groundLine(c, ax, ay, base, r, [[u, 1.46], [u, 1.78]], '#eeeeee', 0.6);
    for (const a of [0.1, 1.24]) groundLine(c, ax, ay, base, r, [[a, 1.46], [a + 0.66, 1.46]], '#eeeeee', 0.6);
    for (let i = 0; i < 6; i++) groundRect(c, ax, ay, base, [0.84, 1.46 + i * 0.085, 1.16, 1.5 + i * 0.085], r, '#f2f2f2');   // strisce pedonali
    // posto di carico e scarico dei furgoni (anim.js, vanSpot): riquadro giallo con le righe in diagonale
    groundLine(c, ax, ay, base, r, [[1.485, 1.47], [1.485, 1.95]], '#f2c230', 0.7); groundLine(c, ax, ay, base, r, [[1.655, 1.47], [1.655, 1.95]], '#f2c230', 0.7);
    groundLine(c, ax, ay, base, r, [[1.485, 1.47], [1.655, 1.47]], '#f2c230', 0.7);
    for (let k = 0; k < 6; k++) groundLine(c, ax, ay, base, r, [[1.5, 1.52 + k * 0.075], [1.64, 1.47 + k * 0.075]], '#f2c230', 0.55);
    groundLine(c, ax, ay, base, r, [[0.08, 0.26], [1.92, 0.26]], '#f2c230', 0.8);
  }
  const crate = (u, col) => ({ group: [
    { box: [u - 0.05, FV + 0.03, u + 0.05, FV + 0.11], h: 2.2, col: AGC.wood },
    { box: [u - 0.045, FV + 0.035, u + 0.045, FV + 0.105], h: 0.8, z: 2.2, col: { l: col, r: shadeC(col, -0.2), t: col, plain: true }, after(bx, top) {
      if (!DETAIL) return;
      c.fillStyle = shadeC(col, 0.3);
      for (const [du, dv] of [[-0.02, -0.015], [0.015, 0.01], [0.0, -0.02], [-0.01, 0.02]]) { const p = sbP(u + du, FV + 0.07 + dv, top); c.fillRect(p[0] - 0.4, p[1] - 0.4, 0.9, 0.9); }
    } },
  ] });
  const cart = (u, v) => ({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 3, draw() {
    if (!DETAIL) return;
    const L = 0.045, Wd = 0.025, Q = (a, b, z) => sbP(u + a, v - b, base + z / STEP);
    c.strokeStyle = '#c9ced4'; c.lineWidth = 0.35; c.beginPath();
    const bx = [[-L, -Wd], [L, -Wd], [L, Wd], [-L, Wd]];
    for (const z of [1.2, 3]) bx.forEach(([a, b], i) => { const p = Q(a, b, z); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); });
    for (const [a, b] of bx) { const p0 = Q(a, b, 1.2), p1 = Q(a, b, 3); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); }
    { const p0 = Q(-L, -Wd, 3), p1 = Q(-L - 0.02, -Wd, 3.6), p2 = Q(-L - 0.02, Wd, 3.6), p3 = Q(-L, Wd, 3); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.lineTo(p3[0], p3[1]); }
    c.stroke(); c.strokeStyle = RED; c.lineWidth = 0.5; c.beginPath(); { const p1 = Q(-L - 0.02, -Wd, 3.6), p2 = Q(-L - 0.02, Wd, 3.6); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); } c.stroke();
    c.fillStyle = '#2b2b30'; for (const [a, b] of bx) { const p = Q(a, b, 0.4); c.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.8); }
  } });
  const sideWins = (face, list) => list.map(a => ({ face, a, b: a + 0.16, z0: 3, z1: 8, color: GLASS }));
  drawParts2(c, ax, ay, base, r, [
    // corpo del supermercato con quello che sta sul tetto (gruppo: dal basso in alto)
    { group: [
      { box: [0.12, V0, 1.88, FV], h: H, col: WHITE, doors: [
        { face: '+v', a: 0.12, b: 1.88, z0: 18, z1: 22.5, color: RED }, { face: '-v', a: 0.12, b: 1.88, z0: 18, z1: 22.5, color: RED },
        { face: '+u', a: V0, b: FV, z0: 18, z1: 22.5, color: RED }, { face: '-u', a: V0, b: FV, z0: 18, z1: 22.5, color: RED },
        { face: '+v', a: 0.12, b: 1.88, z0: 16.6, z1: 17.4, color: '#f2c230' }, { face: '+u', a: V0, b: FV, z0: 16.6, z1: 17.4, color: '#f2c230' },
        { face: '-u', a: V0, b: FV, z0: 16.6, z1: 17.4, color: '#f2c230' }, { face: '-v', a: 0.12, b: 1.88, z0: 16.6, z1: 17.4, color: '#f2c230' },
        ...sideWins('+u', [0.42, 0.66]), { face: '+u', a: 0.95, b: 1.1, z1: 8, color: '#3c8a4a' },
        { face: '-u', a: 0.4, b: 0.72, z0: 3, z1: 9, color: '#f2c230' }, { face: '-u', a: 0.78, b: 1.1, z0: 3, z1: 9, color: '#5fae4c' },
        { face: '-u', a: 0.32, b: 0.36, z1: 8, color: '#3c8a4a' },
        { face: '-v', a: 0.35, b: 0.7, z1: 9, color: '#a7adb5' }, { face: '-v', a: 0.85, b: 1.2, z1: 9, color: '#a7adb5' },
        { face: '-v', a: 1.45, b: 1.6, z1: 7.5, color: '#5b6068' },
      ], after(bx, top) {
        if (!DETAIL) return;
        if (sbSeen('-v')) for (const [a, b] of [[0.35, 0.7], [0.85, 1.2]]) for (let z = 1; z < 9; z += 1.1) aline(c, P(a, V0, z), P(b, V0, z), '#6e747c', 0.7);
        if (sbSeen('-u')) for (const [a, b] of [[0.4, 0.72], [0.78, 1.1]]) {
          for (const z of [7.4, 5.6]) aline(c, P(0.12, a + 0.05, z), P(0.12, a + (b - a) * 0.75, z), '#ffffff', 0.9);
          const p = P(0.12, b - 0.07, 4.4); c.fillStyle = RED; c.beginPath(); c.arc(p[0], p[1], 1.4, 0, Math.PI * 2); c.fill();
        }
        agFlatRoof([0.12, V0, 1.88, FV], top);
        for (const u of [0.35, 0.75, 1.15]) agSkylight(u, 0.5, u + 0.22, 0.62, top);
      } },
      { box: [1.4, 0.42, 1.72, 0.66], h: 4, z: H, col: AGC.steel, after(bx, top) {
        if (!DETAIL) return;
        for (const du of [0.08, 0.24]) { const p = sbP(1.4 + du, 0.54, top); c.fillStyle = '#5b6068'; c.beginPath(); c.ellipse(p[0], p[1], 2.2, 1.1, 0, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#9aa1a9'; c.lineWidth = 0.4; c.beginPath(); const a = animT * 6 + du * 10; for (let k = 0; k < 3; k++) { const t = a + k * 2.1; c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(t) * 2, p[1] + Math.sin(t) * 1); } c.stroke(); animSeen = true; }
      } },
      { box: [0.3, 0.8, 0.5, 0.98], h: 3, z: H, col: AGC.steel },
      { box: [0.22, 0.38, 0.27, 0.43], h: 5, z: H, cyl: true, col: { l: '#b8bec6', r: '#8f959d', t: '#6b7078' } },
    ] },
    // insegna sul tetto: carrello bianco e frutta
    { box: [0.62, FV, 1.38, FV + 0.05], h: 8, z: H - 2, col: { l: RED, r: '#a82c26', t: '#e8574e', plain: true }, after(bx, top) {
      if (!DETAIL || !sbSeen('+v')) return;
      const z = top - 4 / STEP, v = FV + 0.05;
      sbOnFace(c, 'v', 0.78, v, z, 1, g => {
        g.strokeStyle = '#ffffff'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-3.4, -2.2); g.lineTo(-2.4, -2.2); g.lineTo(-1.4, 1.2); g.lineTo(2.6, 1.2); g.lineTo(3.2, -1.4); g.lineTo(-2.0, -1.4); g.stroke();
        g.fillStyle = '#ffffff'; for (const x of [-0.8, 2.0]) { g.beginPath(); g.arc(x, 2.3, 0.55, 0, Math.PI * 2); g.fill(); }
      });
      sbOnFace(c, 'v', 1.0, v, z, 1, g => { g.fillStyle = '#ffffff'; for (const [y, w] of [[-1.6, 5.4], [0, 4.2], [1.6, 5.4]]) g.fillRect(-0.4, y - 0.45, w, 0.9); });
      sbOnFace(c, 'v', 1.27, v, z, 0.9, SB_EMBLEM.grocery);
    } },
    // bussola di vetro all'entrata con la pensilina
    { group: [
      { box: [0.82, FV, 1.18, FV + 0.14], h: 11, col: { l: '#bfe3f2', r: '#9fc8da', t: '#e6e6e6', plain: true }, doors: [
        { face: '+v', a: 0.88, b: 1.12, z1: 9.6, color: GLASS }, { face: '+u', a: FV, b: FV + 0.14, z0: 0, z1: 8, color: GLASS }, { face: '-u', a: FV, b: FV + 0.14, z0: 0, z1: 8, color: GLASS },
      ], after() {   // porte scorrevoli: si aprono dal centro quando arriva qualcuno
        if (!DETAIL || !sbSeen('+v')) return;
        const o = (b && b._lot ? b._lot.door : 0) * 0.105, v = FV + 0.14;
        if (o > 0.004) {
          const q = [P(1 - o, v, 0), P(1 + o, v, 0), P(1 + o, v, 9.4), P(1 - o, v, 9.4)];
          sbFill(c, q, '#2a3a44'); sbFill(c, [P(1 - o, v, 0), P(1 + o, v, 0), P(1 + o, v, 2), P(1 - o, v, 2)], 'rgba(170,160,130,0.4)');
          if (b) shopInside(c, b, q, base);   // chi entra o esce sparisce piano nel buio (anim.js)
        }
        for (const u of [1 - o, 1 + o]) aline(c, P(u, v, 0), P(u, v, 9.6), '#ffffff', 0.9);
      } },
    ] },
    // pensilina A PARTE (18/12, l'utente: "quando entravano le persone la tettoia per un secondo passava sopra"): nel
    // gruppo allargava il riquadro della bussola fino a v 1.44, chi stava sulla soglia ci finiva dentro e il gruppo
    // (bussola e pensilina) a volte si disegnava dopo di lui. Da sola sta sopra le teste (z 11) e si disegna dopo
    { box: [0.76, FV, 1.24, FV + 0.2], h: 1.4, z: 11, col: { l: RED, r: '#a82c26', t: '#e8574e', plain: true } },
    sbAwning(0.18, 0.76, FV, 11, [RED, '#f4f1e6'], 0.1),
    sbAwning(1.24, 1.82, FV, 11, [RED, '#f4f1e6'], 0.1),
    agShopWindow(0.2, 0.74, FV), agShopWindow(1.26, 1.8, FV),
    crate(0.26, '#e8613c'), crate(0.38, '#f2c230'), crate(0.5, '#5fae4c'), crate(0.62, '#d93a2e'),
    { box: [1.54, FV + 0.03, 1.8, FV + 0.1], h: 3, col: hflat('#6b8a3c', '#55702e', '#8ab04a'), after(bx, top) {
      if (!DETAIL) return; for (let i = 0; i < 8; i++) { const p = sbP(1.56 + i * 0.03, FV + 0.065, top), col = ['#f06a8a', '#f4d34a', '#ffffff', '#b04ab0'][i % 4]; c.fillStyle = col; c.fillRect(p[0] - 0.6, p[1] - 1.2, 1.2, 1.2); }
    } },
    agPlanter(0.08, 1.33), agPlanter(1.92, 1.33),
    cart(1.34, 1.34), cart(1.4, 1.34), cart(1.46, 1.34),
    agLamp(0.05, 1.86, 16),   // nell'angolo del parcheggio (prima stava davanti alle porte e passava in mezzo alla tettoia)
    ...(b ? lotCarParts(b) : [agVehicle('car', 0.21, 1.66, true, '#3f6fd9'), agVehicle('car', 1.79, 1.66, true, '#5fae4c')]),
    { box: [1.35, 0.04, 1.85, 0.24], h: 11, draw(b) {
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2;
      drawVehicle(c, { kind: 'van', pos: { mx, my, h: base }, pts: [[mx, my], [mx + side[0], my + side[1]]], seg: 0 });
    } },
    { box: [0.2, 0.06, 0.34, 0.2], h: 3, col: AGC.wood },
    { box: [0.4, 0.06, 0.54, 0.2], h: 5, col: hflat('#c9b07a', '#a8905e', '#dcc58e') },
    { box: [0.62, 0.06, 0.74, 0.18], h: 3, col: AGC.wood },
  ]);
}

// ============ Ipermercato 4x3 (0.49.0, richiesta dell'utente: "un altro supermercato più grande") ============
// Pianta (davanti +v, v = 3): dietro il cortile di carico con i furgoni alle banchine, in mezzo il corpo bianco con la
// fascia blu e la riga gialla, l'atrio di vetro al centro con la pensilina a parte; davanti marciapiede, carrelli e
// parcheggio a due file con il passaggio pedonale dritto fino alla strada; totem nell'angolo davanti a destra.
const HYPER_BLUE = '#2563b8', HYPER_YEL = '#f5c518';
function drawHypermarket(c, ax, ay, base, r) { withRotRect(4, 3, () => drawHyper43(c, ax, ay, base, r)); }
function drawHyper43(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const WALL = hflat('#eeece6', '#cbc8c0', '#b7b4ac'), GLASS = { l: '#8fc2dc', r: '#6fa3c0', t: '#5f8fae' };
  const B = [0.15, 0.42, 3.85, 1.7], H = 26, FV = B[3], word = lsWord('hypermarket');
  const L = (pts, col, w) => groundLine(c, ax, ay, base, r, pts, col, w);
  groundRect(c, ax, ay, base, [0.03, 0.03, 3.97, 2.97], r, '#73777d');                       // asfalto
  groundRect(c, ax, ay, base, [0.08, FV, 3.92, 2.0], r, '#d8d3c6');                          // marciapiede
  groundRect(c, ax, ay, base, [1.82, 2.0, 2.18, 2.97], r, '#cfcabe');                        // passaggio pedonale fino alla strada
  for (const [u0, u1] of [[0.12, 1.6], [2.4, 3.88]]) groundRect(c, ax, ay, base, [u0, 2.48, u1, 2.53], r, '#7fae5a');   // aiuola tra le due file
  if (DETAIL) {
    for (const [u0, u1, n] of [[0.15, 1.55, 6], [2.45, 3.85, 6]]) for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n; L([[u, 2.04], [u, 2.44]], 'rgba(255,255,255,0.75)', 0.45); }
    for (const [u0, u1, n] of [[0.15, 1.28, 5], [2.72, 3.7, 4]]) for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n; L([[u, 2.58], [u, 2.94]], 'rgba(255,255,255,0.75)', 0.45); }
    for (let v = 2.06; v < 2.95; v += 0.08) L([[1.85, v], [2.15, v]], 'rgba(255,255,255,0.8)', 0.6);   // strisce pedonali
    for (const u of [1.5, 2.5]) { L([[u, 2.92], [u, 2.66]], 'rgba(255,255,255,0.85)', 0.6); L([[u - 0.05, 2.72], [u, 2.66], [u + 0.05, 2.72]], 'rgba(255,255,255,0.85)', 0.6); }   // frecce degli ingressi
    L([[0.1, 0.12], [3.9, 0.12]], 'rgba(245,200,60,0.8)', 0.6);
    for (const u of [0.7, 1.9, 3.1]) { L([[u - 0.25, 0.4], [u - 0.25, 0.2]], 'rgba(245,200,60,0.8)', 0.5); L([[u + 0.25, 0.4], [u + 0.25, 0.2]], 'rgba(245,200,60,0.8)', 0.5); }
  }
  const cars = [];
  for (const [u0, u1, n] of [[0.15, 1.55, 6], [2.45, 3.85, 6]]) for (let k = 0; k < n; k++) cars.push(agVehicle('car', u0 + (u1 - u0) * (k + 0.5) / n, 2.24, true, null, 0.13));
  for (const [u0, u1, n] of [[0.15, 1.28, 5], [2.72, 3.7, 4]]) for (let k = 0; k < n; k++) cars.push(agVehicle('car', u0 + (u1 - u0) * (k + 0.5) / n, 2.76, true, null, 0.13));
  const shopWin = a => ({ face: '+v', a: a - 0.17, b: a + 0.17, z0: 0.6, z1: 9, color: '#bfe0f0', paint(c2, P, q) {   // vetrina con gli scaffali e la merce
    sbFill(c2, q, '#3a4048'); const g = [P(0.05, 0), P(0.95, 0), P(0.95, 0.92), P(0.05, 0.92)]; sbFill(c2, g, '#d6ecf6'); winGlow(c2, g);
    if (!DETAIL) return;
    for (const y of [0.28, 0.58]) { sbFill(c2, [P(0.1, y), P(0.9, y), P(0.9, y + 0.05), P(0.1, y + 0.05)], '#8a9098'); for (let i = 0; i < 6; i++) { const p = P(0.14 + i * 0.14, y + 0.06); c2.fillStyle = ['#e0453a', HYPER_YEL, '#5fae4c', '#f2a12a', HYPER_BLUE, '#f4f1e8'][(i + Math.round(a * 9)) % 6]; c2.fillRect(p[0] - 0.6, p[1] - 1.6, 1.2, 1.6); } }
    aline(c2, P(0.08, 0.85), P(0.2, 0.2), 'rgba(255,255,255,0.45)', 1, 0.5);
  } });
  const cartBox = (u0, v0) => ({ box: [u0, v0, u0 + 0.18, v0 + 0.3], h: 7, draw(bx, z0) {   // pensilina dei carrelli: carrelli in fila sotto il tetto
    const Q = (u, v, z) => agP(u, v, z);
    if (DETAIL) { c.strokeStyle = '#c9ced4'; c.lineWidth = 0.4; c.beginPath(); for (let k = 0; k < 6; k++) { const v = v0 + 0.05 + k * 0.035; for (const [a, b] of [[[u0 + 0.04, v, 1.2], [u0 + 0.14, v, 1.2]], [[u0 + 0.04, v, 3], [u0 + 0.14, v, 3]], [[u0 + 0.04, v, 1.2], [u0 + 0.04, v, 3]], [[u0 + 0.14, v, 1.2], [u0 + 0.14, v, 3]]]) { const p = Q(...a), q = Q(...b); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); } } c.stroke(); }
    for (const [u, v] of [[u0 + 0.01, v0 + 0.01], [u0 + 0.17, v0 + 0.01], [u0 + 0.01, v0 + 0.29], [u0 + 0.17, v0 + 0.29]]) enLn(Q(u, v, 0), Q(u, v, 6.4), '#5b6068', 0.7);
    sbFill(c, [Q(u0 - 0.01, v0 - 0.01, 6.6), Q(u0 + 0.19, v0 - 0.01, 6.6), Q(u0 + 0.19, v0 + 0.31, 6.6), Q(u0 - 0.01, v0 + 0.31, 6.6)], HYPER_BLUE);
    sbFill(c, [Q(u0 - 0.01, v0 + 0.31, 6.6), Q(u0 + 0.19, v0 + 0.31, 6.6), Q(u0 + 0.19, v0 + 0.31, 5.6), Q(u0 - 0.01, v0 + 0.31, 5.6)], shadeC(HYPER_BLUE, -0.2));
  } });
  const band = (face, a, b) => [{ face, a, b, z0: 19, z1: 24.4, color: HYPER_BLUE }, { face, a, b, z0: 17.4, z1: 18.3, color: HYPER_YEL }];
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: B, h: H, col: WALL, doors: [
        ...[0.5, 0.9, 1.3, 2.7, 3.1, 3.5].map(shopWin),
        ...band('+v', B[0], B[2]), ...band('-v', B[0], B[2]), ...band('+u', B[1], B[3]), ...band('-u', B[1], B[3]),
        ...[0.7, 1.9, 3.1].map(a => ({ face: '-v', a: a - 0.2, b: a + 0.2, z1: 10, color: '#8a9098', paint(c2, P, q) { sbFill(c2, [P(-0.12, 0), P(1.12, 0), P(1.12, 1.15), P(-0.12, 1.15)], '#2b2e33'); sbFill(c2, q, '#8a9098'); if (DETAIL) for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#6f757c', 1, 0.5); } })),
        { face: '-v', a: 2.55, b: 2.7, z1: 8, color: '#5b6068' },
        // fianchi: a destra il bar con le vetrate, a sinistra il reparto giardino con la porta verde
        ...agWins('+u', [0.6, 0.85, 1.1], 2, 9, 0.2, '#bfe0f0'), { face: '+u', a: 1.42, b: 1.6, z1: 8.5, color: '#2f3a40' },
        ...agWins('+u', [0.55, 0.95, 1.35], 12, 15.5, 0.24, '#9fc4e0'),
        ...agWins('-u', [0.55, 0.95, 1.35], 12, 15.5, 0.24, '#9fc4e0'),
        { face: '-u', a: 0.62, b: 1.2, z0: 1, z1: 9, color: '#5fae4c', paint(c2, P, q) { sbFill(c2, q, '#3c8a4a'); const g = [P(0.04, 0), P(0.96, 0), P(0.96, 0.9), P(0.04, 0.9)]; sbFill(c2, g, '#cfe8c8'); winGlow(c2, g); if (DETAIL) for (let i = 0; i < 5; i++) { const p = P(0.12 + i * 0.19, 0.08); c2.fillStyle = ['#e85a8a', '#f4d34a', '#ffffff', '#b04ab0', '#f2a12a'][i]; c2.beginPath(); c2.arc(p[0], p[1] - 1.2, 1.1, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#4f8f3a'; c2.fillRect(p[0] - 0.3, p[1] - 0.6, 0.6, 1); } } },
        { face: '-u', a: 1.32, b: 1.5, z1: 8.5, color: '#2f6a3a' },
      ], after(bx, top) {
        agFlatRoof(B, top, '#9aa1a9', '#efeae0');
        for (const u of [0.6, 1.4, 2.6, 3.4]) agSkylight(u - 0.22, 0.75, u + 0.22, 1.35, top);
        if (!DETAIL) return;
        // scritta grande sulla fascia blu davanti e dietro, carrello giallo a sinistra
        for (const f of ['+v', '-v']) if (sbSeen(f)) {
          const w = word.length * 0.11;
          lsLetters(f, B, 2 - w / 2, 2 + w / 2, 21.7, 3.6, word, '#ffffff');
          const ca = f === '+v' ? 2 - w / 2 - 0.24 : 2 + w / 2 + 0.24;
          sbOnFace(c, f === '+v' ? 'v' : 'v', ca, f === '+v' ? FV : B[1], 21.7, 1.1, g => {
            g.strokeStyle = HYPER_YEL; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-3.4, -2.2); g.lineTo(-2.4, -2.2); g.lineTo(-1.4, 1.2); g.lineTo(2.6, 1.2); g.lineTo(3.2, -1.4); g.lineTo(-2.0, -1.4); g.stroke();
            g.fillStyle = HYPER_YEL; for (const x of [-0.8, 2.0]) { g.beginPath(); g.arc(x, 2.3, 0.6, 0, Math.PI * 2); g.fill(); }
          });
        }
      } },
      { box: [0.5, 0.6, 1.0, 0.95], z: H, h: 4, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2'), after(bx, top) {
        if (!DETAIL) return;
        for (const u of [0.63, 0.87]) { const p = agP(u, 0.775, H + 4.1); c.fillStyle = '#5b6068'; c.beginPath(); c.ellipse(p[0], p[1], 2.1, 1.05, 0, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#9aa1a9'; c.lineWidth = 0.4; c.beginPath(); const a0 = animT * 6 + u * 10; for (let k = 0; k < 3; k++) { const t = a0 + k * 2.1; c.moveTo(p[0], p[1]); c.lineTo(p[0] + Math.cos(t) * 1.9, p[1] + Math.sin(t) * 0.95); } c.stroke(); animSeen = true; }
      } },
      { box: [3.0, 0.6, 3.5, 0.95], z: H, h: 4, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },
      { box: [1.75, 0.55, 2.25, 0.8], z: H, h: 6, col: hflat('#c9ccd0', '#a7abb1', '#dfe2e5') },
    ] },
    // atrio di vetro con le porte scorrevoli; la pensilina è un pezzo a parte (davanti, più bassa)
    { box: [1.55, FV, 2.45, 1.95], h: 17, col: GLASS, doors: [
      { face: '+v', a: 1.72, b: 2.28, z1: 9, color: '#2f3a40', paint(c2, P, q) { sbFill(c2, q, '#2f3a40'); const g = [P(0.04, 0), P(0.96, 0), P(0.96, 0.94), P(0.04, 0.94)]; sbFill(c2, g, '#bfe0f0'); winGlow(c2, g, true); if (DETAIL) for (const t of [0.26, 0.5, 0.74]) aline(c2, P(t, 0), P(t, 0.94), '#2f3a40', 1, 0.6); } },
      ...['+v', '+u', '-u'].map(face => ({ face, a: face === '+v' ? 1.55 : FV, b: face === '+v' ? 2.45 : 1.95, z0: 13.5, z1: 17, color: HYPER_BLUE })),
    ], after(bx, top) {
      agFlatRoof([1.55, FV, 2.45, 1.95], top, '#5f8fae', '#e8f2f8');
      if (!DETAIL) return;
      for (const f of ['+v', '+u', '-u']) if (sbSeen(f)) { const BB = [1.55, FV, 2.45, 1.95], [a, b] = agFaceSpan(f, BB); for (let t = a + 0.11; t < b - 0.04; t += 0.11) enLn(agFacePt(f, BB, t, 9.5), agFacePt(f, BB, t, 13.5), 'rgba(40,60,70,0.55)', 0.4); }
    } },
    { box: [1.6, 1.95, 2.4, 2.06], z: 9.5, h: 0.9, col: hflat(HYPER_YEL, '#c99f10', '#ffd84a') },   // pensilina
    sbAwning(0.3, 1.5, FV, 10, [HYPER_BLUE, '#f4f1e6'], 0.1), sbAwning(2.5, 3.7, FV, 10, [HYPER_BLUE, '#f4f1e6'], 0.1),
    cartBox(1.58, 2.08), cartBox(2.24, 2.08),
    // totem con la scritta in verticale nell'angolo davanti a destra, vicino alla strada
    { box: [3.82, 2.84, 3.94, 2.95], h: 23, col: hflat('#2f3a40', '#20282c', '#3f4a50'), after() {
      if (!DETAIL) return;
      for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const BB = [3.82, 2.84, 3.94, 2.95], [a, b] = agFaceSpan(f, BB); lsQuad(f, BB, a + 0.01, b - 0.01, 6, 22.2, HYPER_BLUE); lsQuad(f, BB, a + 0.01, b - 0.01, 4.8, 5.6, HYPER_YEL); lsLettersV(f, BB, a + 0.022, b - 0.022, 21.4, 3.4, word, '#ffffff'); winGlow(R_C, [agFacePt(f, BB, a + 0.01, 6), agFacePt(f, BB, b - 0.01, 6), agFacePt(f, BB, b - 0.01, 22.2), agFacePt(f, BB, a + 0.01, 22.2)], true); }
    } },
    ...cars,
    agLamp(0.08, 2.5, 15), agLamp(3.92, 2.5, 15),
    civVan(0.7, 0.21, false, HYPER_BLUE, 'van', 0.16), civVan(3.1, 0.21, false, HYPER_YEL, 'van', 0.16),
    { box: [1.6, 0.1, 1.76, 0.26], h: 3, col: AGC.wood }, { box: [1.82, 0.1, 1.98, 0.26], h: 5, col: hflat('#c9b07a', '#a8905e', '#dcc58e') },
    svBush(0.16, 1.85, 0.08), svBush(3.84, 1.85, 0.08), bench(1.3, 1.86, true), bench(2.7, 1.86, true),
  ]);
}
