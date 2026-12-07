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
function agVehicle(kind, u, v, alongV, color, len = 0.14) {
  const w = 0.08;
  return { box: alongV ? [u - w, v - len, u + w, v + len] : [u - len, v - w, u + len, v + w], h: kind === 'car' ? 8 : 11, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
    drawVehicle(R_C, { kind, color, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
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

// ============ Animali (con le zampe) ============
const AG_ANIMALS = {
  cowFarm: { body: hflat('#f4f4f2', '#d2d2ce', '#ffffff'), head: '#f4f4f2', snout: '#f0a8b0', leg: '#3a3a40', L: 0.2, W: 0.085, H: 4.2, legH: 2.4, spots: '#2b2b33', horns: true },
  chickenFarm: { body: hflat('#f8f8f4', '#dcdcd4', '#ffffff'), head: '#f8f8f4', comb: '#d94141', beak: '#f2b230', leg: '#e8a030', L: 0.045, W: 0.035, H: 1.8, legH: 0.8 },
  pigFarm: { body: hflat('#f2a6b4', '#d4889a', '#f8bcc8'), head: '#f2a6b4', snout: '#e88a9c', leg: '#d4889a', L: 0.15, W: 0.08, H: 3.2, legH: 1.0 },
  sheepFarm: { body: hflat('#f6f3ea', '#d8d4c8', '#fbf9f2'), head: '#3a3a40', leg: '#3a3a40', L: 0.13, W: 0.085, H: 3.6, legH: 1.4, wool: true },
};
function agAnimal(kind, u, v, alongV, back) {
  const A = AG_ANIMALS[kind], s = back ? -1 : 1;
  // a lungo il corpo, w di lato -> riquadro della mappa
  const R = (a0, w0, a1, w1) => alongV ? [u + Math.min(w0, w1), v + Math.min(a0 * s, a1 * s), u + Math.max(w0, w1), v + Math.max(a0 * s, a1 * s)]
    : [u + Math.min(a0 * s, a1 * s), v + Math.min(w0, w1), u + Math.max(a0 * s, a1 * s), v + Math.max(w0, w1)];
  const L = A.L, W = A.W, lw = Math.max(0.012, W * 0.28), legC = hflat(A.leg, shadeC(A.leg, -0.2), A.leg);
  const g = [];
  for (const a of [-L * 0.7, L * 0.7]) for (const w of [-W * 0.7, W * 0.7]) g.push({ box: R(a - lw / 2, w - lw / 2, a + lw / 2, w + lw / 2), h: A.legH, col: legC });
  g.push({ box: R(-L, -W, L, W), h: A.H - A.legH, z: A.legH, col: A.body, after(bx, top) {
    if (!DETAIL) return;
    if (A.spots) for (const [da, dw, rr] of [[-0.35, -0.3, 0.3], [0.25, 0.35, 0.25]]) {
      const cu = alongV ? u + dw * W : u + da * L * s, cv = alongV ? v + da * L * s : v + dw * W, p = sbP(cu, cv, top);
      R_C.fillStyle = A.spots; R_C.beginPath(); R_C.ellipse(p[0], p[1], rr * 9, rr * 4, 0.3, 0, Math.PI * 2); R_C.fill();
    }
    if (A.wool) { const p = sbP(u, v, top); R_C.fillStyle = '#ffffff'; for (const [dx, dy] of [[-2, 0], [0, -0.6], [2, 0.2], [-0.8, 0.8], [1, 0.9]]) { R_C.beginPath(); R_C.arc(p[0] + dx, p[1] + dy, 1.1, 0, Math.PI * 2); R_C.fill(); } }
  } });
  const hl = kind === 'chickenFarm' ? 0.025 : W * 0.55, hz = A.H - (kind === 'pigFarm' ? 2.2 : 1.6);
  g.push({ box: R(L - 0.01, -hl, L + hl * 1.6, hl), h: kind === 'chickenFarm' ? 1.2 : 2, z: kind === 'chickenFarm' ? A.H - 0.4 : hz, col: hflat(A.head, shadeC(A.head, -0.2), shadeC(A.head, 0.1)), after(bx, top) {
    if (!DETAIL) return;
    const tip = sbP(alongV ? u : u + (L + hl * 1.6) * s, alongV ? v + (L + hl * 1.6) * s : v, top - 1 / STEP);
    if (A.comb) { R_C.fillStyle = A.comb; R_C.fillRect(tip[0] - 1.6, tip[1] - 2.2, 1.2, 1); R_C.fillStyle = A.beak; R_C.fillRect(tip[0] - 0.2, tip[1] - 0.6, 0.9, 0.7); }
    if (A.snout) { R_C.fillStyle = A.snout; R_C.fillRect(tip[0] - 0.8, tip[1] - 0.2, 1.4, 1.1); }
    if (A.horns) { R_C.fillStyle = '#e8e0c8'; const h = sbP(alongV ? u : u + (L + 0.02) * s, alongV ? v + (L + 0.02) * s : v, top); R_C.fillRect(h[0] - 1.8, h[1] - 1.2, 3.6, 0.6); }
  } });
  return { group: g };
}

// ============ Fattoria 2x2 ============
// granaio rosso con le cornici bianche e il fienile, silo di cemento con la cupola, silo di lamiera, casa del
// contadino con il portico e il camino, trattore, balle di fieno, orto, abbeveratoio, alberi
function drawFarm(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const RED = { l: '#b8402f', r: '#913325', t: '#b8402f' }, TRIM = '#f4efe4';
  groundRect(c, ax, ay, base, [0.24, 0.92, 1.12, 2.0], r, '#a8865a');                 // aia di terra
  groundRect(c, ax, ay, base, [1.2, 1.74, 1.94, 1.96], r, '#6b4a2e');                  // orto
  if (DETAIL) for (let i = 0; i < 4; i++) {
    const v = 1.77 + i * 0.05; groundLine(c, ax, ay, base, r, [[1.23, v], [1.9, v]], i % 2 ? '#5fae4c' : '#8ac04a', 1.2);
  }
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
    // trattore verde con le ruote grandi dietro
    { group: [
      { box: [0.56, 1.12, 0.62, 1.16], h: 4, col: AGC.dark }, { box: [0.56, 1.32, 0.62, 1.36], h: 4, col: AGC.dark },          // ruote dietro
      { box: [0.82, 1.15, 0.86, 1.18], h: 2.4, col: AGC.dark }, { box: [0.82, 1.3, 0.86, 1.33], h: 2.4, col: AGC.dark },        // ruote davanti
      { box: [0.6, 1.17, 0.9, 1.31], h: 2.6, z: 1, col: hflat('#3f9a45', '#2f7a35', '#5fb860') },                              // telaio e cofano
      { box: [0.54, 1.18, 0.7, 1.3], h: 4.5, z: 3.6, col: hflat('#bfe3f2', '#9fc8da', '#3f9a45') },                           // cabina di vetro
      { box: [0.53, 1.17, 0.71, 1.31], h: 0.6, z: 8.1, col: hflat('#3f9a45', '#2f7a35', '#5fb860') },                         // tetto
      { box: [0.84, 1.22, 0.86, 1.24], h: 3, z: 3.6, col: AGC.dark },                                                         // marmitta
    ] },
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
    partTree(c, ax, ay, base, 1.9, 1.0, 5), partTree(c, ax, ay, base, 0.1, 1.86, 2),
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
  const drawFence = seg => {
    const [a, b] = seg;
    for (const z of [2, 4]) line(c, P(a[0], a[1], base + z / STEP), P(b[0], b[1], base + z / STEP), '#8a5a32');
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4);
    for (let i = 0; i <= n; i++) {
      const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n;
      line(c, P(u, v, base), P(u, v, base + 5.5 / STEP), '#5e3c20');
    }
  };
  // terra battuta, sentieri e (maiali) la pozza di fango
  groundPoly(c, ax, ay, base, r, ellipsePts(0.6, 0.8, 0.55, 0.22, 20, 0.03), '#9c8a5a');
  groundRect(c, ax, ay, base, [0.24, 1.6, 0.76, 2.0], r, '#a8865a');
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
  // pali del cancello
  if (DETAIL) for (const u of [0.2, 1.0]) { const p = rotUV(u, 2, r); line(c, P(p[0], p[1], base), P(p[0], p[1], base + 8 / STEP), '#5e3c20'); }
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
    agVehicle('van', 1.04, 1.62, true), agForklift(0.88, 1.66),
    agPallet(1.42, 1.58, goods ? 'boxes' : 'sacks', goods ? '#c9a46a' : '#e8dcc0'), agPallet(1.42, 1.78, goods ? 'boxes' : 'sacks', goods ? '#c9a46a' : '#e8dcc0', 5),
    agPallet(1.62, 1.58, goods ? 'boxes' : 'boxes', goods ? '#dcbf8a' : '#a0703f'),
    agVehicle('car', 1.8, 1.78, true, '#8a8f96'), agLamp(0.1, 1.9),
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
function drawSupermarket(c, ax, ay, base, r) {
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
    groundRect(c, ax, ay, base, [1.48, 1.5, 1.64, 1.74], r, '#3f6fd9');        // posto per disabili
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
        { face: '+v', a: 0.88, b: 1.12, z1: 8, color: GLASS }, { face: '+u', a: FV, b: FV + 0.14, z0: 0, z1: 8, color: GLASS }, { face: '-u', a: FV, b: FV + 0.14, z0: 0, z1: 8, color: GLASS },
      ], after() { if (DETAIL && sbSeen('+v')) aline(c, P(1.0, FV + 0.14, 0), P(1.0, FV + 0.14, 8), '#ffffff', 0.9); } },
      { box: [0.76, FV, 1.24, FV + 0.2], h: 1.4, z: 11, col: { l: RED, r: '#a82c26', t: '#e8574e', plain: true } },
    ] },
    sbAwning(0.18, 0.76, FV, 11, [RED, '#f4f1e6'], 0.1),
    sbAwning(1.24, 1.82, FV, 11, [RED, '#f4f1e6'], 0.1),
    agShopWindow(0.2, 0.74, FV), agShopWindow(1.26, 1.8, FV),
    crate(0.26, '#e8613c'), crate(0.38, '#f2c230'), crate(0.5, '#5fae4c'), crate(0.62, '#d93a2e'),
    { box: [1.54, FV + 0.03, 1.8, FV + 0.1], h: 3, col: hflat('#6b8a3c', '#55702e', '#8ab04a'), after(bx, top) {
      if (!DETAIL) return; for (let i = 0; i < 8; i++) { const p = sbP(1.56 + i * 0.03, FV + 0.065, top), col = ['#f06a8a', '#f4d34a', '#ffffff', '#b04ab0'][i % 4]; c.fillStyle = col; c.fillRect(p[0] - 0.6, p[1] - 1.2, 1.2, 1.2); }
    } },
    agPlanter(0.08, 1.33), agPlanter(1.92, 1.33),
    cart(1.34, 1.34), cart(1.4, 1.34), cart(1.46, 1.34),
    agLamp(0.72, 1.89, 16),
    agVehicle('car', 0.21, 1.66, true, '#3f6fd9'), agVehicle('car', 1.79, 1.66, true, '#5fae4c'),
    { box: [1.35, 0.04, 1.85, 0.24], h: 11, draw(b) {
      const mx = ax + (b[0] + b[2]) / 2, my = ay + (b[1] + b[3]) / 2;
      drawVehicle(c, { kind: 'van', pos: { mx, my, h: base }, pts: [[mx, my], [mx + side[0], my + side[1]]], seg: 0 });
    } },
    { box: [0.2, 0.06, 0.34, 0.2], h: 3, col: AGC.wood },
    { box: [0.4, 0.06, 0.54, 0.2], h: 5, col: hflat('#c9b07a', '#a8905e', '#dcc58e') },
    { box: [0.62, 0.06, 0.74, 0.18], h: 3, col: AGC.wood },
  ]);
}
