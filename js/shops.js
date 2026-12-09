// PALAZZI CON LA BOTTEGA (richiesta dell'utente del 03/12, disegni approvati con tools/dev/shopbld-proposal.js):
// `shopHouse` (palazzo con bottega 1x1, 8 abitanti) e `shopCorner` (palazzo d'angolo 2x2, 24 abitanti). Sopra si
// abita (sono case: HOME_KINDS), sotto c'è un'attività scelta dal giocatore: `b.look` = indice in SHOP_ORDER
// (bar, pizzeria, panetteria, alimentari, ristorante; si sceglie con V prima di costruire o nel pannello).
// L'attività è automatica: prende gli ingredienti dal supermercato più vicino (`shopRestock`), dà lavoro
// (`shopJobs`), vende pasti agli abitanti vicini (tasse) e rende più felici le case intorno (fattore `locali`).
const SHOP_ORDER = ['bar', 'pizzeria', 'bakery', 'grocery', 'restaurant'];
// jobs = [1x1, 2x2]; uses = ingredienti presi dal supermercato; price = prezzo di un pasto (le tasse sono una parte);
// icon = merce per l'icona nel pannello
const SHOP_ACTS = {
  bar:        { jobs: [3, 5], uses: ['milk', 'biscuits', 'cakes', 'bread'], price: 6, icon: 'biscuits' },
  pizzeria:   { jobs: [4, 6], uses: ['flour', 'cheese', 'sauce', 'tomato', 'ham'], price: 12, icon: 'cheese' },
  bakery:     { jobs: [3, 4], uses: ['flour', 'butter', 'eggs', 'milk'], price: 8, icon: 'bread' },
  grocery:    { jobs: [3, 4], uses: ['carrot', 'potato', 'tomato', 'cabbage', 'eggs', 'milk', 'cheese', 'pasta', 'bread'], price: 6, icon: 'carrot' },
  restaurant: { jobs: [4, 8], uses: ['freshMeat', 'pasta', 'sauce', 'carrot', 'potato', 'cheese', 'sausages', 'ham'], price: 20, icon: 'freshMeat' },
};
// supply = raggio in tile per il supermercato; serve = raggio dei clienti; tick = secondi tra una vendita e l'altra;
// buyRate = parte dei clienti che mangia a ogni tick; pantry = scorta massima; take = quanto si prende a ogni rifornimento;
// happy = felicità in più per le case entro `near` tile da un locale che lavora
const SHOP_CFG = { supply: 16, serve: 10, tick: 10, buyRate: 0.05, pantry: 24, take: 12, restock: 8, happy: 4, near: 6 };
const isShopHome = b => !!b && (b.kind === 'shopHouse' || b.kind === 'shopCorner');
const shopAct = b => SHOP_ORDER[(b.look | 0) % SHOP_ORDER.length];
function shopJobs(b) { return SHOP_ACTS[shopAct(b)].jobs[b.kind === 'shopCorner' ? 1 : 0]; }

// ---------- disegno ----------
const SB_SHOPS = {
  bar:        { name: 'Bar', front: '#1f5a3c', aw: ['#2f8f5b', '#f4f1e6'], sign: '#1f5a3c', ink: '#f4f1e6', glass: '#f3d9a4', door: '#173f2b' },
  pizzeria:   { name: 'Pizzeria', front: '#a8452f', aw: ['#d0392b', '#f4f1e6'], sign: '#2e7d3a', ink: '#f4f1e6', glass: '#f5c27a', door: '#5a2a1e' },
  bakery:     { name: 'Panetteria', front: '#8a5a32', aw: ['#e8b830', '#f4f1e6'], sign: '#f2e3c0', ink: '#7a4a24', glass: '#f6e2b0', door: '#5e3c20' },
  grocery:    { name: 'Alimentari', front: '#2a5ca8', aw: ['#2f6fc4', '#f4f1e6'], sign: '#f4f1e6', ink: '#2a5ca8', glass: '#d7ecd2', door: '#1f3f73' },
  restaurant: { name: 'Ristorante', front: '#5a1a24', aw: ['#7a1f2b', '#7a1f2b'], sign: '#2a1a14', ink: '#e8c050', glass: '#f0c98a', door: '#2a1a14' },
};
let SB_R = 0, SB_X = 0, SB_Y = 0, SB_B = 0, R_C = null;   // + SB_B = quota del terreno   // rotazione, tile e tela dell'edificio che si sta disegnando
const sbP = (u, v, z) => iso(SB_X, SB_Y, ...rotUV(u, v, SB_R), z);
function sbSeen(face) { const onU = face[1] === 'u', sg = face[0] === '-' ? -1 : 1, n = rotVec(onU ? sg : 0, onU ? 0 : sg, SB_R); return (n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0); }
// riempie senza il bordo (poly ha un bordo di 1 che allarga le righe sottili)
function sbFill(c, pts, col) { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) c.lineTo(q[0], q[1]); c.closePath(); c.fill(); }

// ---------- simboli delle attività: disegnati in un piano "locale" (pixel, y in giù, centro 0,0) appoggiato a una faccia ----------
// on: 'v' = faccia lungo u (facciata, v fisso), 'u' = faccia lungo v (insegna a bandiera, u fisso)
function sbOnFace(c, on, u, v, z, k, fn) {
  const O = sbP(u, v, z), d = 1 / Math.hypot(TW / 2, TH / 2), A = on === 'v' ? sbP(u + d, v, z) : sbP(u, v + d, z);
  c.save(); c.transform((A[0] - O[0]) * k, (A[1] - O[1]) * k, 0, k, O[0], O[1]); fn(c); c.restore();
}
const SB_EMBLEM = {
  bar(c) {   // tazzina con il piattino e il fumo
    c.fillStyle = '#f4f1e6'; c.beginPath(); c.moveTo(-1.5, -0.6); c.lineTo(1.1, -0.6); c.lineTo(0.8, 1.3); c.lineTo(-1.2, 1.3); c.closePath(); c.fill();
    c.strokeStyle = '#f4f1e6'; c.lineWidth = 0.45; c.beginPath(); c.arc(1.3, 0.2, 0.55, -1.6, 1.6); c.stroke();
    c.fillRect(-2.1, 1.45, 3.8, 0.45);
    c.lineWidth = 0.32; c.beginPath(); for (const x of [-0.8, 0.2]) { c.moveTo(x, -1.0); c.quadraticCurveTo(x + 0.6, -1.6, x, -2.1); c.quadraticCurveTo(x - 0.5, -2.5, x + 0.1, -3.0); } c.stroke();
  },
  pizzeria(c) {   // fetta di pizza con il salame
    c.fillStyle = '#c98a3e'; c.beginPath(); c.moveTo(-2.2, -1.9); c.quadraticCurveTo(0, -2.7, 2.2, -1.9); c.lineTo(2.0, -1.3); c.lineTo(-2.0, -1.3); c.closePath(); c.fill();
    c.fillStyle = '#f7c948'; c.beginPath(); c.moveTo(-2.0, -1.3); c.lineTo(2.0, -1.3); c.lineTo(0, 2.6); c.closePath(); c.fill();
    c.fillStyle = '#d0392b'; for (const [x, y, r] of [[-0.8, -0.6, 0.45], [0.7, -0.5, 0.45], [0, 0.8, 0.4]]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#3f9a45'; c.beginPath(); c.arc(0.1, -0.1, 0.22, 0, Math.PI * 2); c.fill();
  },
  bakery(c) {   // pagnotta con i tagli
    c.fillStyle = '#c9843a'; c.beginPath(); c.ellipse(0, 0.2, 2.5, 1.5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e0a04a'; c.beginPath(); c.ellipse(0, -0.1, 2.3, 1.15, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f6dca0'; c.lineWidth = 0.35; c.beginPath(); for (const x of [-1.2, 0, 1.2]) { c.moveTo(x - 0.4, 0.5); c.lineTo(x + 0.4, -0.7); } c.stroke();
  },
  grocery(c) {   // mela con la foglia e una pera accanto
    c.fillStyle = '#9ccc4a'; c.beginPath(); c.ellipse(1.4, 0.6, 1.0, 1.3, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(1.4, -0.7, 0.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#d93a2e'; c.beginPath(); c.arc(-0.7, 0.4, 1.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff55'; c.beginPath(); c.arc(-1.2, -0.2, 0.45, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#6b4426'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(-0.7, -1.1); c.lineTo(-0.5, -1.9); c.stroke();
    c.fillStyle = '#3f9a45'; c.beginPath(); c.ellipse(0.0, -1.8, 0.7, 0.3, -0.4, 0, Math.PI * 2); c.fill();
  },
  restaurant(c) {   // forchetta e coltello dorati
    c.strokeStyle = '#e8c050'; c.fillStyle = '#e8c050'; c.lineWidth = 0.42; c.beginPath();
    c.moveTo(-1, -2.4); c.lineTo(-1, 2.4); for (const x of [-1.6, -1, -0.4]) { c.moveTo(x, -2.4); c.lineTo(x, -1.0); } c.moveTo(-1.6, -1.0); c.lineTo(-0.4, -1.0); c.stroke();
    c.beginPath(); c.moveTo(1.0, -2.5); c.quadraticCurveTo(2.0, -1.0, 1.0, 0.2); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(1.0, -2.5); c.lineTo(1.0, 2.4); c.stroke();
  },
};
const sbEmblem = (c, kind, on, u, v, z, k = 1) => sbOnFace(c, on, u, v, z, k, SB_EMBLEM[kind]);

// ---------- pezzi ----------
function sbAwning(a, b, fv, z, cols, deep = 0.13) {
  const [c1, c2] = cols;
  return { group: [
    { box: [a, fv, b, fv + deep], h: 0.6, z, col: hflat(c1, shadeC(c1, -0.15), c1), after(bx, top) {
      if (c1 === c2 || !DETAIL) return;
      const n = Math.max(3, Math.round((b - a) / 0.06)), w = (b - a) / n;
      for (let i = 1; i < n; i += 2) {
        sbFill(R_C, [sbP(a + i * w, fv, top), sbP(a + (i + 1) * w, fv, top), sbP(a + (i + 1) * w, fv + deep, top), sbP(a + i * w, fv + deep, top)], c2);
        if (sbSeen('+v')) sbFill(R_C, [sbP(a + i * w, fv + deep, top), sbP(a + (i + 1) * w, fv + deep, top), sbP(a + (i + 1) * w, fv + deep, top - 1.3 / STEP), sbP(a + i * w, fv + deep, top - 1.3 / STEP)], c2);
      }
    } },
    { box: [a, fv + deep - 0.012, b, fv + deep], h: 1.3, z: z - 1.3, col: hflat(c1, c1, c1) },   // mantovana
  ] };
}
function sbBalcony(a, b, fv, z) {   // lastra di pietra e ringhiera fatta di linee sottili
  return { box: [a, fv, b, fv + 0.07], h: 0.8, z, col: hflat('#f4efe4', '#d8d2c4', '#f4efe4'), after(bx, top) {
    if (!DETAIL) return;
    const c = R_C, H = top + 2.8 / STEP, e = fv + 0.06;
    c.strokeStyle = '#3d4048'; c.lineWidth = 0.28; c.beginPath();
    const n = Math.max(3, Math.round((b - a) / 0.035));
    for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n, p0 = sbP(u, e, top), p1 = sbP(u, e, H); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); }
    for (const [u0, v0, u1, v1] of [[a, fv, a, e], [b, fv, b, e]]) { const p0 = sbP(u0, v0, H), p1 = sbP(u1, v1, H); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); }
    c.stroke(); c.lineWidth = 0.45; c.beginPath(); { const p0 = sbP(a, e, H), p1 = sbP(b, e, H); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); } c.stroke();
  } };
}
const sbChair = (u, v, col = '#5a3a24') => ({ box: [u - 0.018, v - 0.018, u + 0.018, v + 0.018], h: 2.2, col: hflat(col, shadeC(col, -0.2), shadeC(col, 0.1)) });
const sbTable = (u, v, top = '#f4f1e6', umb, chairCol) => ({ group: [
  sbChair(u - 0.065, v, chairCol), sbChair(u + 0.065, v, chairCol),
  { box: [u - 0.008, v - 0.008, u + 0.008, v + 0.008], h: 3, col: hflat('#2b2b30', '#2b2b30') },
  { box: [u - 0.045, v - 0.045, u + 0.045, v + 0.045], h: 0.5, z: 3, cyl: true, col: hflat(top, shadeC(top, -0.15), top) },
  ...(umb ? [{ box: [u - 0.006, v - 0.006, u + 0.006, v + 0.006], h: 6, z: 3.5, col: hflat('#ddd', '#bbb') },
    { box: [u - 0.11, v - 0.11, u + 0.11, v + 0.11], h: 1.2, z: 9.2, cyl: true, col: hflat(umb, shadeC(umb, -0.15), umb) }] : []),
] });
const sbCrate = (u, v, fruit) => ({ group: [
  { box: [u, v, u + 0.1, v + 0.08], h: 2.2, col: hflat('#b98a52', '#9a6f3e', '#c99a62') },
  { box: [u + 0.01, v + 0.01, u + 0.09, v + 0.07], h: 0.7, z: 2.2, col: hflat(fruit, shadeC(fruit, -0.2), fruit) },
] });
const sbPlanter = (u, v, w = 0.1, flower) => ({ group: [
  { box: [u, v, u + w, v + 0.06], h: 2, col: hflat('#8a8f96', '#6f747a', '#9aa0a6') },
  { box: [u + 0.005, v + 0.005, u + w - 0.005, v + 0.055], h: 2.2, z: 2, col: hflat('#4f9a3e', '#3f7f32', flower || '#5fae4c') },
] });
const sbBoard = (u, v) => ({ group: [   // lavagnetta del menù a cavalletto
  { box: [u, v, u + 0.07, v + 0.02], h: 4, col: hflat('#2c2c2c', '#3a3a3a', '#5a4a3a'), after() {
    if (!DETAIL || !sbSeen('+v')) return;
    R_C.strokeStyle = '#e8e8e8'; R_C.lineWidth = 0.22; R_C.beginPath();
    for (const z of [1.2, 2.0, 2.8]) { const p0 = sbP(u + 0.012, v + 0.02, SB_B + z / STEP), p1 = sbP(u + 0.058, v + 0.02, SB_B + z / STEP); R_C.moveTo(p0[0], p0[1]); R_C.lineTo(p1[0], p1[1]); }
    R_C.stroke();
  } }] });
const sbLantern = (u, v, z) => ({ group: [{ box: [u, v, u + 0.03, v + 0.03], h: 2, z, col: hflat('#ffe08a', '#e8c060', '#2b2b30') }] });
// insegna a bandiera che sporge dalla facciata (u = dove, fv = facciata, z = altezza): col simbolo su tutti e due i lati
function sbBlade(kind, u, fv, z) {
  const S = SB_SHOPS[kind], L = 0.24, H = 5.5;
  return { group: [
    { box: [u - 0.008, fv, u + 0.008, fv + 0.05], h: 0.6, z: z + H - 0.6, col: hflat('#2b2b30', '#2b2b30') },   // staffa
    { box: [u - 0.012, fv + 0.04, u + 0.012, fv + 0.04 + L], h: H, z, col: hflat(S.sign, shadeC(S.sign, -0.12), '#f4efe4'), after(bx, top) {
      if (!DETAIL) return;
      const z0 = top - H / STEP, mid = z0 + (H / 2) / STEP, vc = fv + 0.04 + L / 2;
      const fu = sbSeen('+u') ? u + 0.012 : u - 0.012;
      sbEmblem(R_C, kind, 'u', fu, vc, mid, 0.95);
    } },
  ] };
}

// facciata del piano terra + insegna + tenda + cose fuori, per una bottega da a a b sulla faccia v = FV
function sbShopFront(kind, a, b, FV, big) {
  const S = SB_SHOPS[kind], doors = [], parts = [];
  const w = b - a, doorA = b - Math.min(0.2, w * 0.25);
  doors.push({ face: '+v', a, b, z1: 12, color: S.front });
  // vetrine con la cornice e la porta
  const winEnd = doorA - 0.05, nW = big ? Math.max(2, Math.round((winEnd - a) / 0.45)) : 1, ww = (winEnd - a - 0.04) / nW;
  for (let i = 0; i < nW; i++) doors.push({ face: '+v', a: a + 0.04 + i * ww + 0.02, b: a + 0.04 + (i + 1) * ww - 0.02, z0: 1.2, z1: 7.6, color: S.glass });
  doors.push({ face: '+v', a: doorA, b: doorA + 0.15, z1: 8, color: S.door }, { face: '+v', a: doorA + 0.02, b: doorA + 0.13, z0: 3.5, z1: 7.2, color: shadeC(S.glass, -0.1) });
  doors.push({ face: '+v', a: a + 0.02, b: b - 0.02, z0: 8.6, z1: 11.6, color: S.sign });   // insegna grande
  parts.push(sbAwning(a + 0.03, winEnd, FV, 8.2, S.aw, big ? 0.15 : 0.13));
  const after = () => {   // simboli sull'insegna grande (uno ogni 0.5 tile) e cose dipinte in vetrina
    if (!DETAIL || !sbSeen('+v')) return;
    const n = big ? Math.max(1, Math.round(w / 0.55)) : 1;
    for (let i = 0; i < n; i++) sbEmblem(R_C, kind, 'v', a + w * (i + 0.5) / n, FV, SB_B + 10.1 / STEP, 0.6);
    if (kind === 'bakery') { R_C.fillStyle = '#c98a3e'; for (let u = a + 0.09; u < winEnd - 0.05; u += 0.11) { const q = sbP(u, FV, SB_B + 3.2 / STEP); R_C.beginPath(); R_C.ellipse(q[0], q[1], 1.5, 0.75, -0.45, 0, Math.PI * 2); R_C.fill(); } }
    if (kind === 'pizzeria') { const q = sbP(a + 0.16, FV, SB_B + 3.6 / STEP); R_C.fillStyle = '#3a2a24'; R_C.beginPath(); R_C.arc(q[0], q[1], 2.0, Math.PI, 0); R_C.fill(); R_C.fillStyle = '#ff7a2a'; R_C.beginPath(); R_C.arc(q[0], q[1], 1.3, Math.PI, 0); R_C.fill(); }
    if (kind === 'grocery') { const cols = ['#e04a3a', '#f2a43a', '#7cc04a', '#f2d23c']; for (let u = a + 0.08, i = 0; u < winEnd - 0.04; u += 0.07, i++) { const q = sbP(u, FV, SB_B + 2.2 / STEP); R_C.fillStyle = cols[i % 4]; R_C.beginPath(); R_C.arc(q[0], q[1], 0.8, 0, Math.PI * 2); R_C.fill(); } }
    if (kind === 'bar') { const q = sbP(a + 0.14, FV, SB_B + 4.2 / STEP); R_C.fillStyle = '#c0c4ca'; R_C.fillRect(q[0] - 1.2, q[1] - 1.6, 2.4, 1.8); }   // macchina del caffè
    if (kind === 'restaurant') { R_C.fillStyle = '#fff0b0'; for (let u = a + 0.1; u < winEnd - 0.04; u += 0.14) { const q = sbP(u, FV, SB_B + 6.6 / STEP); R_C.beginPath(); R_C.arc(q[0], q[1], 0.55, 0, Math.PI * 2); R_C.fill(); } }   // lampadari accesi
  };
  parts.push(sbBlade(kind, doorA + 0.17, FV, 13.5));
  return { doors, parts, after };
}
function sbOutside(kind, a, b, FV, D) {   // cose sul marciapiede davanti (D = profondità del marciapiede)
  const m = FV + D / 2, p = [];
  const fill = (step, f) => { for (let u = a + step / 2 + 0.02; u < b - 0.22; u += step) p.push(f(u)); };
  if (kind === 'bar') { fill(0.24, u => sbTable(u, m, '#f4f1e6', null, '#2f8f5b')); p.push(sbPlanter(b - 0.14, FV + 0.02, 0.1, '#e86a9a')); }
  if (kind === 'pizzeria') { fill(0.3, u => sbTable(u, m, '#e8584a', D > 0.3 ? '#d0392b' : null, '#6b4426')); p.push(sbBoard(b - 0.12, FV + 0.04)); }
  if (kind === 'bakery') { p.push(sbBoard(b - 0.12, FV + 0.04)); fill(0.16, u => ({ group: [{ box: [u, FV + 0.02, u + 0.12, FV + 0.09], h: 2.4, col: hflat('#b98a52', '#9a6f3e', '#c99a62') }, { box: [u + 0.01, FV + 0.03, u + 0.11, FV + 0.08], h: 1, z: 2.4, col: hflat('#e0a04a', '#c9843a', '#e8b060') }] })); }
  if (kind === 'grocery') { const cols = ['#e04a3a', '#f2a43a', '#7cc04a', '#f2d23c', '#9a3a8a']; let i = 0; fill(0.12, u => sbCrate(u, FV + 0.02, cols[i++ % 5])); }
  if (kind === 'restaurant') { p.push(sbPlanter(a + 0.02, FV + 0.02, 0.12, '#e86a9a'), sbPlanter(b - 0.24, FV + 0.02, 0.12, '#e86a9a')); if (D > 0.3) fill(0.45, u => sbTable(u + 0.1, m + 0.05, '#f4f1e6', '#f4f1e6', '#3a2a24')); else p.push(sbBoard(a + 0.2, FV + 0.04)); }
  return p;
}

// ---------- 1x1: palazzo con bottega (look = facciata ocra o rosa) (piano terra + 3 piani) ----------
function drawShopHouse(c, x, y, base, r, act, look = 0) { const kind = SHOP_ORDER[act | 0] || 'bar'; withRotSize(1, () => {
  SB_R = r; SB_X = x; SB_Y = y; SB_B = base; R_C = c;
  hWalk(c, x, y, base, r);
  const FV = 0.72;
  const wall = look ? { l: '#e3a9a0', r: '#c48a82', t: '#d6cfc2' } : { l: '#e8c07a', r: '#c9a05c', t: '#d6cfc2' };
  const stone = '#cfc6b4', white = '#f4efe4', shut = look ? '#4a6a8a' : '#3f7f4a';
  const shop = sbShopFront(kind, 0.06, 0.94, FV, false);
  const doors = [{ face: '+u', a: 0.06, b: FV, z1: 12, color: stone }, { face: '-u', a: 0.06, b: FV, z1: 12, color: stone }, ...shop.doors];
  for (const f of ['+v', '+u', '-u']) { const e = f[1] === 'v' ? 0.94 : FV; doors.push({ face: f, a: 0.06, b: e, z0: 12, z1: 12.8, color: white }, { face: f, a: 0.06, b: e, z0: 36.6, z1: 38, color: white }); }
  for (const z of [14.5, 22, 29.5]) {
    doors.push(...HW('+v', [0.44], z, z + 5, 0.14), ...HWS('+v', [0.14, 0.72], z, z + 5, 0.14, shut, { sw: 0.25, box: z === 14.5 }), ...hFaces([0.18, 0.46], z, z + 5, 0.12));   // persiane con le stecche (09/12)
  }
  const roofKit = [
    { group: [[0.08, 0.08, 0.92, 0.11], [0.08, FV - 0.05, 0.92, FV - 0.02], [0.08, 0.11, 0.11, FV - 0.05], [0.89, 0.11, 0.92, FV - 0.05]].map(bx => ({ box: bx, h: 2, z: 38, col: hflat(white, '#d8d2c4', white) })) },
    { box: [0.2, 0.2, 0.4, 0.4], h: 5, z: 38, col: hflat('#d9d2c4', '#bdb6a8', '#c9c2b4') },
  ];
  if (kind === 'pizzeria') roofKit.push({ box: [0.66, 0.18, 0.78, 0.3], h: 9, z: 38, col: { l: '#a8452f', r: '#86372a', t: '#5a2a1e' } });   // camino del forno a legna
  else roofKit.push({ box: [0.6, 0.22, 0.74, 0.36], h: 4, z: 38, cyl: true, col: hflat('#9aa3ad', '#7d858e', '#b5bdc5') });
  drawParts2(c, x, y, base, r, [
    { box: [0.06, 0.06, 0.94, FV], h: 38, col: wall, doors, after(bx, top) {
      shop.after();
      if (!DETAIL) return;   // terrazzo sul tetto: piastrelle di cotto (09/12)
      sbFill(R_C, [sbP(0.11, 0.11, top), sbP(0.89, 0.11, top), sbP(0.89, FV - 0.05, top), sbP(0.11, FV - 0.05, top)], '#c99c7a');
      for (let u = 0.24; u < 0.89; u += 0.13) aline(R_C, sbP(u, 0.11, top), sbP(u, FV - 0.05, top), '#8a5a3a', 0.35, 0.4);
      for (let v = 0.24; v < FV - 0.05; v += 0.13) aline(R_C, sbP(0.11, v, top), sbP(0.89, v, top), '#8a5a3a', 0.35, 0.4);
    } },
    sbBalcony(0.4, 0.62, FV, 21.2), sbBalcony(0.4, 0.62, FV, 28.7),
    { box: [0.74, 0.44, 0.78, 0.48], h: 2, z: 38, draw() {   // antenna della tv
      const p = sbP(0.76, 0.46, SB_B + 38 / STEP), t = [p[0], p[1] - 11];
      aline(R_C, p, t, '#6b7077', 1, 0.6);
      for (const [y, w] of [[2, 3], [4, 2.4], [6, 1.8]]) aline(R_C, [t[0] - w, t[1] + y], [t[0] + w, t[1] + y - 0.8], '#6b7077', 1, 0.45);
    } },
    sbPot(0.3, 0.5, 38), sbPot(0.5, 0.52, 38),
    ...roofKit, ...shop.parts, ...sbOutside(kind, 0.06, 0.94, FV, 0.98 - FV),
  ]);
}); }

// vaso con la pianta sul terrazzo (z in px)
const sbPot = (u, v, z) => ({ box: [u - 0.04, v - 0.04, u + 0.04, v + 0.04], h: 5, z, draw() {
  const c = R_C, p = sbP(u, v, SB_B + z / STEP);
  c.fillStyle = '#b5652f'; c.fillRect(p[0] - 1.4, p[1] - 2, 2.8, 2.2); c.fillStyle = '#d98a52'; c.fillRect(p[0] - 1.6, p[1] - 2.3, 3.2, 0.6);
  for (const [dx, dy, r, col] of [[-0.8, -3.6, 1.4, '#3f7f32'], [0.9, -3.8, 1.3, '#4f9a3e'], [0, -5, 1.4, '#62ad4c']]) { c.fillStyle = col; c.beginPath(); c.arc(p[0] + dx, p[1] + dy, r, 0, Math.PI * 2); c.fill(); }
} });
// tetto a padiglione di tegole (09/12: prima era una lastra rossa con una punta strana su un fianco):
// quattro falde verso il colmo, solo quelle che si vedono, con le file di tegole e il colmo chiaro
function sbHipRoof(u0, v0, u1, v1, z0, rh) {
  const c = R_C, d = Math.min(u1 - u0, v1 - v0) / 2, zr = z0 + rh / STEP;
  const along = (u1 - u0) >= (v1 - v0), um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  const R1 = along ? sbP(u0 + d, vm, zr) : sbP(um, v0 + d, zr), R2 = along ? sbP(u1 - d, vm, zr) : sbP(um, v1 - d, zr);
  const A = sbP(u0, v0, z0), B = sbP(u1, v0, z0), C = sbP(u1, v1, z0), D = sbP(u0, v1, z0);
  const faces = along ? { '-v': [A, B, R2, R1], '+v': [D, C, R2, R1], '-u': [A, D, R1], '+u': [B, C, R2] }
    : { '-u': [A, D, R2, R1], '+u': [B, C, R2, R1], '-v': [A, B, R1], '+v': [D, C, R2] };
  let k = 0;
  for (const f of ['-v', '-u', '+u', '+v']) {
    if (!sbSeen(f)) continue;
    const q = faces[f], col = k++ === 0 ? '#c4533f' : '#a8432f';
    sbFill(c, q, col);
    if (DETAIL) {   // file di tegole parallele alla gronda
      const e0 = q[0], e1 = q[1], t0 = q[q.length - 1], t1 = q.length === 4 ? q[2] : q[2];
      for (const fz of [0.2, 0.4, 0.6, 0.8]) aline(c, [e0[0] + (t0[0] - e0[0]) * fz, e0[1] + (t0[1] - e0[1]) * fz], [e1[0] + (t1[0] - e1[0]) * fz, e1[1] + (t1[1] - e1[1]) * fz], '#000000', 0.14, 0.5);
      aline(c, e0, e1, '#5a2018', 0.5, 0.8);
    }
  }
  if (DETAIL) { aline(c, R1, R2, '#e8836a', 0.8, 0.9); for (const [p, r] of [[A, R1], [B, R2], [C, R2], [D, R1]]) aline(c, p, r, '#e8836a', 0.35, 0.5); }
}

// ---------- 2x2: palazzo d'angolo (piano terra + 4 piani, tetto di tegole) ----------
function drawShopCorner(c, x, y, base, r, act) { const kind = SHOP_ORDER[act | 0] || 'restaurant'; withRotSize(2, () => {
  SB_R = r; SB_X = x; SB_Y = y; SB_B = base; R_C = c;
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [1.98, 0.02], [1.98, 1.98], [0.02, 1.98]], '#cfc8ba');
  const S = SB_SHOPS[kind], FV = 1.42;
  const wall = { l: '#e6d3b0', r: '#c7b38f', t: '#d6cfc2' }, stone = '#bfb5a2', white = '#f6f1e6', shut = '#8a4a3a';
  const shop = sbShopFront(kind, 0.08, 1.92, FV, true);
  const doors = [{ face: '-u', a: 0.08, b: FV, z1: 12, color: stone }, { face: '-v', a: 0.08, b: 1.92, z1: 12, color: stone }, ...shop.doors,
    { face: '+u', a: 0.08, b: FV, z1: 12, color: S.front }, { face: '+u', a: 0.86, b: 1.34, z0: 1.2, z1: 7.6, color: S.glass },   // la bottega gira anche sul fianco
    { face: '+u', a: 0.82, b: 1.38, z0: 8.6, z1: 11.6, color: S.sign }, { face: '+u', a: 0.2, b: 0.4, z1: 8, color: '#4a3a2a' }];   // portone del palazzo
  for (const f of ['+v', '+u', '-u', '-v']) { const e = f[1] === 'v' ? 1.92 : FV; doors.push({ face: f, a: 0.08, b: e, z0: 12, z1: 12.8, color: white }, { face: f, a: 0.08, b: e, z0: 44.4, z1: 46, color: white }); }
  for (const z of [14.5, 22, 29.5, 37]) {
    const fl = [0.2, 0.5, 0.8, 1.1, 1.4, 1.66];
    doors.push(...HWS('+v', fl, z, z + 5, 0.12, shut, { sw: 0.25 }), ...HW('-v', fl, z, z + 5, 0.12), ...HWS('+u', [0.2, 0.5, 0.8, 1.1], z, z + 5, 0.12, shut, { sw: 0.25 }), ...HW('-u', [0.2, 0.5, 0.8, 1.1], z, z + 5, 0.12));
  }
  const after = () => { shop.after(); if (DETAIL && sbSeen('+u')) sbEmblem(R_C, kind, 'u', 1.92, 1.1, SB_B + 10.1 / STEP, 0.62); };
  const extra = [];
  if (kind === 'pizzeria') extra.push({ box: [1.5, 0.3, 1.64, 0.44], h: 8, z: 47.6, col: { l: '#a8452f', r: '#86372a', t: '#5a2a1e' } });
  if (kind === 'restaurant') extra.push(sbLantern(0.06, FV + 0.02, 9), sbLantern(1.9, FV + 0.02, 9));
  drawParts2(c, x, y, base, r, [
    { group: [   // corpo, cornicione e tetto insieme (da pezzi separati in due casi il cornicione finiva sopra il tetto)
      { box: [0.08, 0.08, 1.92, FV], h: 46, col: wall, doors, after },
      { box: [0.04, 0.04, 1.96, FV], h: 1.6, z: 46, col: hflat(white, '#d8d2c4', '#e6dfd0') },   // cornicione
      { box: [0.12, 0.12, 1.88, FV - 0.04], h: 2, z: 47.6, col: { l: '#b3563f', r: '#934530', t: '#c4644a' }, after(bx, top) { sbHipRoof(0.12, 0.12, 1.88, FV - 0.04, top, 11); } } ] },
    ...[0.3, 0.78, 1.26].flatMap(a => [sbBalcony(a, a + 0.3, FV, 21.2), sbBalcony(a, a + 0.3, FV, 36.2)]),
    ...shop.parts, ...extra, ...sbOutside(kind, 0.08, 1.92, FV, 1.98 - FV),
  ]);
}); }

// ---------- economia: rifornimento dal supermercato e vendita dei pasti ----------
function shopPantryRoom(b) { return SHOP_CFG.pantry - sumOf(b.pantry || {}); }
function shopRestock(b) {
  const A = SHOP_ACTS[shopAct(b)];
  if (!b.pantry) b.pantry = {};
  let room = Math.min(SHOP_CFG.take, shopPantryRoom(b));
  if (room <= 0) return;
  let best = null, bd = Infinity;
  for (const s of game.buildings.values()) {
    if (s.kind !== 'supermarket' || !s.store) continue;
    const d = distToBuilding(s, b.ax, b.ay);
    if (d <= SHOP_CFG.supply && d < bd && A.uses.some(g => s.store[g] > 0)) { bd = d; best = s; }
  }
  b.supplier = best ? best.id : null;
  if (!best) return;
  // a turno tra gli ingredienti che il supermercato ha (prima quelli che mancano di più)
  const goods = A.uses.filter(g => best.store[g] > 0).sort((p, q) => (b.pantry[p] || 0) - (b.pantry[q] || 0));
  let i = 0;
  while (room > 0 && goods.length) {
    const g = goods[i % goods.length];
    if (best.store[g] > 0) { addTo(best.store, g, -1); addTo(b.pantry, g, 1); noteUsed(g, 1); room--; i++; }
    else { goods.splice(i % goods.length, 1); }
  }
}
function updateShopHome(b, dt) {
  if (!b.pantry) b.pantry = {};
  b.restockT = (b.restockT || 0) - dt;
  if (b.restockT <= 0) { b.restockT = SHOP_CFG.restock; if (b.workers) shopRestock(b); }
  b.sellT = (b.sellT || 0) + dt;
  if (b.sellT < SHOP_CFG.tick) return;
  b.sellT -= SHOP_CFG.tick;
  const A = SHOP_ACTS[shopAct(b)], staff = staffOf(b);
  let customers = 0;
  for (const h of game.buildings.values())
    if (isHome(h) && distToBuilding(b, h.ax, h.ay) <= SHOP_CFG.serve) customers += (h.residents || 0) * (h.kind === 'condoLux' ? LUX.buy : 1);
  b.customers = customers;
  let meals = staff > 0 ? Math.ceil(customers * SHOP_CFG.buyRate * staff * (typeof happyBuy === 'function' ? happyBuy() : 1)) : 0;
  const have = Object.keys(b.pantry).filter(g => b.pantry[g] > 0);
  b.noInput = customers > 0 && staff > 0 && !have.length;
  let i = b.cursor || 0;
  b.meals = b.meals || 0; b.taxes = b.taxes || 0;
  while (meals > 0 && sumOf(b.pantry) > 0) {
    const g = have[i++ % have.length];
    if (!b.pantry[g]) continue;
    addTo(b.pantry, g, -1);
    const tax = Math.max(1, Math.round(A.price * taxRate()));
    game.money += tax; b.taxes += tax; b.meals++; meals--; noteMoney('taxes', tax);
  }
  b.cursor = i;
  b.serving = b.meals > 0 && staff > 0 && sumOf(b.pantry) > 0;
}
// icona del palazzo quando la casa va bene: lavoratori che mancano o ingredienti finiti
function shopStatus(b) {
  const need = shopJobs(b);
  if ((b.workers || 0) < need) return b.workers ? 'fewWorkers' : 'noWorkers';
  if (b.noInput) return 'noInput';
  return null;
}
// locali che lavorano (con personale e ingredienti): per la felicità delle case vicine
function workingShops() { return [...game.buildings.values()].filter(b => isShopHome(b) && b.workers > 0 && sumOf(b.pantry || {}) > 0); }

// ---------- pannello: attività al piano terra, ingredienti, clienti ----------
function shopName(k) { return TR({ bar: 'Bar', pizzeria: 'Pizzeria', bakery: 'Panetteria', grocery: 'Alimentari', restaurant: 'Ristorante' }[k]); }
function shopSection(box, b) {
  const act = shopAct(b), A = SHOP_ACTS[act];
  box.appendChild(el('div', 'plabel', TR('Attività al piano terra')));
  const row = el('div', 'picons');
  SHOP_ORDER.forEach((k, i) => {
    const btn = el('button', 'pchoice pshop' + (k === act ? ' active' : ''));
    btn.title = TR('{a}: {n} lavoratori', { a: shopName(k), n: SHOP_ACTS[k].jobs[b.kind === 'shopCorner' ? 1 : 0] });
    btn.append(goodImg(SHOP_ACTS[k].icon), el('span', null, shopName(k)));
    btn.addEventListener('click', () => { if (k === act) return; b.look = i; b.noInput = false; game.dirty = true; renderPanel(); requestDraw(); });
    row.appendChild(btn);
  });
  box.appendChild(row);
  box.appendChild(liveText('div', 'pnote', () => !(b.workers > 0) ? TR('Senza lavoratori il locale è chiuso.')
    : b.supplier ? TR('Prende gli ingredienti dal supermercato più vicino da solo.') : TR('Nessun supermercato vicino (entro {r} tile) con gli ingredienti: il locale non lavora.', { r: SHOP_CFG.supply })));
  box.appendChild(el('div', 'pnote', TR('Usa: {list}', { list: A.uses.map(g => GOODS[g].name.toLowerCase()).join(', ') })));
  box.appendChild(goodsList(() => b.pantry || {}, TR('Niente ingredienti.')));
  box.appendChild(liveText('div', 'pnote', () => TR('Clienti vicini: {c} - pasti serviti: {m} - tasse: {t}', { c: b.customers || 0, m: b.meals || 0, t: money(b.taxes || 0) })));
  box.appendChild(el('div', 'pnote', TR('Rende più felici le case entro {r} tile (+{h}).', { r: SHOP_CFG.near, h: SHOP_CFG.happy })));
}
