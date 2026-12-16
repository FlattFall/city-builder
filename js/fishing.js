// ---------- Pesca (0.33.0, 15/12, dalla lista "aggiungi tutto": nuove catene) ----------
// Porto di pesca (2x2, il retro sul mare come il porto): produce pesce fresco in proporzione al mare aperto
// intorno (FISHING in config.js: `need` tile d'acqua entro `radius` = 100%, fino a +30%). Il suo peschereccio
// sta ormeggiato sull'acqua dietro (un veicolo vero, nave ferma con `hold`, così l'ordine di disegno con
// l'acqua è giusto) e ogni tanto esce a pescare: va in mare aperto, gira e torna.
// Conservificio del pesce (2x2): 2 pesce -> pesce in scatola, 1 pesce -> filetti. Tutto si vende al supermercato.

// ---- mare intorno al porto di pesca (ricordato 10 s) ----
function seaNear(b, R) {
  const cx = b.ax + 1, cy = b.ay + 1;
  let n = 0;
  for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
    if (!inMap(x, y) || (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > R * R) continue;
    const t = game.map[y][x];
    if (t.type === T.WATER && !t.building) n++;
  }
  return n;
}
function seaRatio(b, L) { return Math.min(1.3, (b.sea || 0) / L.need); }

// ---- peschereccio ----
const FISH_BOAT = { rest: 30, range: [6, 13], speed: 0.9 };
// grandezza del peschereccio (16/12, con le navi più grandi; prima 1.15): lungo circa 0,85 tile
const FISH_K = 1.7, FISH_HL = 0.25 * FISH_K, FISH_HW = 0.075 * FISH_K;
function fishBoatOf(b) { return vehicles.find(v => v.kind === 'ship' && v.shipType === 'fishing' && v.from === b.id); }
// posto d'ormeggio: sul primo tile d'acqua dietro, accostato alla banchina, parallelo al bordo
function fishMoorPose(b) {
  const D = dockTiles(b);
  if (!D.length) return null;
  const [x, y] = D[D.length > 1 ? 1 : 0], back = rotVec(0, -1, b.rot || 0), along = rotVec(1, 0, b.rot || 0);
  return { x, y, mx: x + 0.5 + back[0] * 0.02, my: y + 0.5 + back[1] * 0.02, dx: along[0], dy: along[1] };
}
function fishMoor(b) {
  const P = fishMoorPose(b);
  if (!P) return null;
  return spawnVehicle({ kind: 'ship', shipType: 'fishing', moored: true, from: b.id, load: 0, hold: 1e9, tiles: [[P.x, P.y]],
    pts: [[P.mx, P.my, 0, 1, 0], [P.mx + P.dx * 0.5, P.my + P.dy * 0.5, 0, 1, 0]], speed: FISH_BOAT.speed, arrive() {}, cancel() {} });
}
// punto di pesca: acqua aperta (lontana dalla riva) a qualche tile dal porto, raggiungibile
function fishSpot(b, from) {
  const seed = (b.id * 7919 + Math.floor((game.simT || 0) / 60)) >>> 0;
  for (const deep of [3, 2, 1]) for (let k = 0; k < 40; k++) {   // prima al largo, poi anche più vicino alla riva
    const a = hash(seed, k, 3) * Math.PI * 2, d = FISH_BOAT.range[0] + hash(seed, k, 5) * (FISH_BOAT.range[1] - FISH_BOAT.range[0]);
    const x = Math.floor(b.ax + 1 + Math.cos(a) * d), y = Math.floor(b.ay + 1 + Math.sin(a) * d);
    if (!inMap(x, y) || game.map[y][x].type !== T.WATER || game.map[y][x].building || waterDepth(x, y) < deep) continue;
    const route = waterRoute([from], [[x, y]]);
    if (route && route.length > 4) return route;
  }
  return null;
}
// il giro: andata, un cerchio dove si pesca (se intorno è tutta acqua) e ritorno
function fishTripPts(route) {
  const out = shipPoints(route), back = shipPoints(route.slice().reverse());
  const [tx, ty] = route[route.length - 1], cx = tx + 0.5, cy = ty + 0.5, loop = [];
  let ok = true;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = tx + dx, y = ty + dy; if (!inMap(x, y) || game.map[y][x].type !== T.WATER) ok = false; }
  if (ok) {
    const L = out[out.length - 1], a0 = Math.atan2(L[1] - cy, L[0] - cx);
    for (let k = 1; k <= 12; k++) { const a = a0 + k / 12 * Math.PI * 2; loop.push([cx + Math.cos(a) * 0.75, cy + Math.sin(a) * 0.75, 0, 1, 0]); }
  }
  return [...out, ...loop, ...back.slice(1)];
}
function fishingTick(b, dt, working) {
  if (!game.started) return;
  let v = fishBoatOf(b);
  if (!v) { b.boatT = 0; fishMoor(b); return; }
  if (!v.moored) return;
  b.boatT = (b.boatT || 0) + dt;
  if (!working || b.boatT < FISH_BOAT.rest) return;
  b.boatT = 0;
  const route = fishSpot(b, v.tiles[0]);
  if (!route) return;
  vehicles = vehicles.filter(o => o !== v);
  const fid = b.id, P = fishMoorPose(b);
  const pts = fishTripPts(route);
  if (P) pts.unshift([P.mx, P.my, 0, 1, 0]);
  spawnVehicle({ kind: 'ship', shipType: 'fishing', from: fid, load: 0, tiles: route, pts, speed: FISH_BOAT.speed,
    arrive() { const f = game.buildings.get(fid); if (f) { f.boatT = 0; fishMoor(f); } }, cancel() {} });
}

// ---- disegno del peschereccio: stesso metodo delle navi (pezzi solidi con le facce verso la camera) ----
function fishShipKit(c, mx, my, h, f, K) {
  const sd = [-f.dy, f.dx];
  const LP = (a, w, z) => iso(0, 0, mx + (f.dx * a + sd[0] * w) * K, my + (f.dy * a + sd[1] * w) * K, h + z * K / STEP);
  const P3 = (a, w, z) => [(f.dx * a + sd[0] * w) * K, (f.dy * a + sd[1] * w) * K, z * K / SLOPE_LZ];
  const fill = (pts, col, edge) => {
    c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    if (edge && DETAIL) { c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 0.3; c.stroke(); }
  };
  const normal = (pts, cen) => {
    const p = pts.map(q => P3(...q)); let nx = 0, ny = 0, nz = 0, gx = 0, gy = 0, gz = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); gx += a[0]; gy += a[1]; gz += a[2]; }
    const l = Math.hypot(nx, ny, nz) || 1; let n = [nx / l, ny / l, nz / l];
    if (cen) { const C = P3(...cen), o = [gx / p.length - C[0], gy / p.length - C[1], gz / p.length - C[2]]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map(x => -x); }
    return n;
  };
  const seen = n => n[0] * SHIP_VIEW[0] + n[1] * SHIP_VIEW[1] + n[2] * SHIP_VIEW[2] > 0.01;
  const lit = (col, n) => shadeC(col, -0.12 + 0.12 * n[1] - 0.16 * n[0] + 0.16 * n[2]);
  const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const quadAt = q => (s, t) => lerp3(lerp3(q[0], q[1], s), lerp3(q[3], q[2], s), t);
  const onFace = (Q, s0, s1, t0, t1, col) => fill([LP(...Q(s0, t0)), LP(...Q(s1, t0)), LP(...Q(s1, t1)), LP(...Q(s0, t1))], col, false);
  const prism = (base, z0, z1, col, o = {}) => {
    const sc = o.sc || 1, ca = base.reduce((s, p) => s + p[0], 0) / base.length, cw = base.reduce((s, p) => s + p[1], 0) / base.length;
    const top = base.map(([a, w]) => [ca + (a - ca) * sc, cw + (w - cw) * sc]), cen = [ca, cw, (z0 + z1) / 2];
    return { cen, z0, draw() {
      for (let i = 0; i < base.length; i++) {
        const j = (i + 1) % base.length, q = [[...base[i], z0], [...base[j], z0], [...top[j], z1], [...top[i], z1]];
        const n = normal(q, cen); if (!seen(n)) continue;
        fill(q.map(p => LP(...p)), lit(col, n), true);
        const Q = quadAt(q), len = Math.hypot(base[j][0] - base[i][0], base[j][1] - base[i][1]) * K;
        if (o.band && DETAIL) onFace(Q, 0.06, 0.94, o.band[0], o.band[1], o.band[2]);
        if (o.win && DETAIL && len > 0.03) { const cnt = Math.max(1, Math.round(len * 34));
          for (let k = 0; k < cnt; k++) onFace(Q, (k + 0.18) / cnt, (k + 0.82) / cnt, o.win[0], o.win[1], '#24323f'); }
      }
      const tq = top.map(([a, w]) => [a, w, z1]), n = normal(tq, cen);
      if (seen(n)) fill(tq.map(p => LP(...p)), o.top || lit(shadeC(col, 0.1), n), true);
      if (o.after) o.after();
    } };
  };
  const rect = (a0, a1, w0, w1) => [[a0, w0], [a1, w0], [a1, w1], [a0, w1]];
  const box = (a0, a1, w0, w1, z0, z1, col, o) => prism(rect(a0, a1, w0, w1), z0, z1, col, o);
  const ring = (a, w, ra, rw, n = 10) => { const r = []; for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; r.push([a + Math.cos(t) * ra, w + Math.sin(t) * rw]); } return r; };
  return { LP, P3, fill, normal, seen, lit, prism, box, ring, rect };
}
// peschereccio: scafo blu con la fascia rossa e il bordo bianco, prua alta, coperta di legno, timoneria bianca
// a prua, albero con i bracci delle reti, portale arancione a poppa con il verricello e le reti, casse del pesce,
// boe arancioni; quando torna lo seguono i gabbiani
function drawFishBoat(c, v) {
  const { mx, my } = v.pos;
  const f = shipHeading(v);
  const moving = !v.moored;
  const bob = DETAIL ? Math.sin(animT * 2.6 + (v.from || 0)) * 0.02 : 0;
  if (DETAIL) animSeen = true;
  const h = v.pos.h + bob, L = 0.25, W = 0.075, DECK = 2.6, K = FISH_K;
  const S = fishShipKit(c, mx, my, h, f, K), { LP, fill, normal, seen, lit, box, prism, ring } = S;
  if (DETAIL && moving) {   // scia e onde alla prua
    const ph = animT + (v.from || 0) * 0.37;
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.moveTo(...LP(-L + 0.02, -W * 0.8, 0)); c.lineTo(...LP(-L - 0.3, -W * 0.25, 0)); c.lineTo(...LP(-L - 0.3, W * 0.25, 0)); c.lineTo(...LP(-L + 0.02, W * 0.8, 0)); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 0.5;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(...LP(L * 0.95, 0, 0)); c.lineTo(...LP(L * 0.45, s * W * 1.6, 0)); c.stroke(); }
    for (let i = 0; i < 2; i++) {
      const t = (ph * 0.8 + i / 2) % 1, a0 = -L - 0.08 - t * 0.4, r = 0.04 + t * 0.12;
      c.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - t)).toFixed(2) + ')'; c.lineWidth = 0.6; c.beginPath();
      for (let k = 0; k <= 22; k++) { const q = k / 22 * Math.PI * 2, P = LP(a0 + Math.cos(q) * r * 0.7, Math.sin(q) * r * 1.4, 0); k ? c.lineTo(...P) : c.moveTo(...P); }
      c.stroke();
    }
  } else if (DETAIL) {   // ormeggiato: cerchi d'acqua leggeri intorno allo scafo
    const t = (animT * 0.4 + (v.from || 0) * 0.3) % 1;
    c.strokeStyle = 'rgba(255,255,255,' + (0.35 * (1 - t)).toFixed(2) + ')'; c.lineWidth = 0.5; c.beginPath();
    for (let k = 0; k <= 24; k++) { const q = k / 24 * Math.PI * 2, P = LP(Math.cos(q) * (L + 0.03 + t * 0.06), Math.sin(q) * (W + 0.03 + t * 0.06), 0); k ? c.lineTo(...P) : c.moveTo(...P); }
    c.stroke();
  }
  // scafo a sezioni: larghezza in coperta, coperta che sale a prua (e un po' a poppa)
  const ST = [-1, -0.85, -0.5, -0.1, 0.25, 0.5, 0.68, 0.82, 0.92, 1];
  const wDeck = t => t <= 0.3 ? W * (t < -0.9 ? 0.88 : 1) : W * Math.pow(Math.max(0, 1 - Math.pow((t - 0.3) / 0.7, 2)), 0.6);
  const zDeck = t => DECK + (t > 0.2 ? Math.pow((t - 0.2) / 0.8, 2) * 2.2 : t < -0.7 ? (-0.7 - t) * 1.2 : 0);
  const aWl = t => t >= 1 ? L * 0.88 : t <= -1 ? -L + 0.02 : t * L * (t > 0.6 ? 0.93 : 1);
  const sideRing = fn => { const R = []; for (const t of ST) R.push(fn(t, 1)); for (const t of ST.slice().reverse()) if (t < 1) R.push(fn(t, -1)); return R; };
  const deckR = sideRing((t, s) => [t * L, s * wDeck(t), zDeck(t)]);
  const wlR = sideRing((t, s) => [aWl(t), s * wDeck(t) * 0.84, 0]);
  const midR = deckR.map((p, i) => [wlR[i][0] + (p[0] - wlR[i][0]) * 0.25, wlR[i][1] + (p[1] - wlR[i][1]) * 0.25, p[2] * 0.25]);
  const HC = [0, 0, DECK / 2], hullCol = v.hullCol || '#2f6aa0';
  if (DETAIL) fill(sideRing((t, s) => LP(aWl(t) + (t >= 1 ? 0.025 : 0), s * (wDeck(t) * 0.84 + 0.02), 0)), 'rgba(10,30,50,0.25)', false);
  const quads = [];
  for (let i = 0; i < deckR.length; i++) {
    const j = (i + 1) % deckR.length;
    for (const [lo, hi, col] of [[wlR, midR, '#b8483a'], [midR, deckR, hullCol]]) {
      const q = [lo[i], lo[j], hi[j], hi[i]];
      if (Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) < 1e-4 && Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]) < 1e-4) continue;
      const tri = q.filter((p, k) => k === 0 || Math.hypot(p[0] - q[k - 1][0], p[1] - q[k - 1][1], p[2] - q[k - 1][2]) > 1e-4);
      const n = normal(tri, HC); if (seen(n)) quads.push([tri, lit(col, n)]);
    }
  }
  for (const [q, col] of quads) fill(q.map(p => LP(...p)), col, true);
  fill(deckR.map(p => LP(...p)), '#a27b4f', true);   // coperta di legno
  if (DETAIL) {
    c.strokeStyle = '#f2f2ee'; c.lineWidth = 0.6; c.beginPath(); deckR.forEach((p, i) => i ? c.lineTo(...LP(...p)) : c.moveTo(...LP(...p))); c.closePath(); c.stroke();
    if (FINE) { c.strokeStyle = 'rgba(80,55,30,0.45)'; c.lineWidth = 0.25;
      for (const w of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(...LP(-L * 0.9, w * W, DECK + 0.02)); c.lineTo(...LP(L * 0.2, w * W, DECK + 0.02)); c.stroke(); } }
    // numero bianco sul fianco che si vede, vicino alla prua
    for (const s of [-1, 1]) {
      const n = normal([[0.5 * L, s * wDeck(0.5), 0.6], [0.7 * L, s * wDeck(0.7), 0.6], [0.7 * L, s * wDeck(0.7), DECK], [0.5 * L, s * wDeck(0.5), DECK]], HC);
      if (!seen(n)) continue;
      for (const a of [0.54, 0.6, 0.66]) { c.strokeStyle = '#f2f2ee'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(...LP(a * L, s * (wDeck(a) + 0.002), 1.3)); c.lineTo(...LP(a * L, s * (wDeck(a) + 0.002), 2.1)); c.stroke(); }
    }
  }
  const parts = [];
  const seed = (v.from || 0) * 13 + 7;
  // timoneria bianca a prua con i vetri e il tetto grigio, luce sul tetto
  parts.push(box(0.02, 0.12, -W * 0.68, W * 0.68, DECK, DECK + 4.4, '#f3f3ef', { band: [0.55, 0.85, '#24323f'] }));
  parts.push(box(0.01, 0.13, -W * 0.74, W * 0.74, DECK + 4.4, DECK + 4.8, '#9aa1a8'));
  // albero sulla timoneria, con la crocetta, i bracci delle reti alzati e la luce in cima
  parts.push(prism(ring(0.07, 0, 0.006, 0.006, 6), DECK + 4.8, DECK + 10, '#e9e9e4', { after() { if (!DETAIL) return;
    c.strokeStyle = '#e9e9e4'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(...LP(0.07, -0.035, DECK + 8.6)); c.lineTo(...LP(0.07, 0.035, DECK + 8.6)); c.stroke();
    for (const s of [-1, 1]) {   // bracci (tangoni) alzati a V con il cavo
      c.strokeStyle = '#d58a2a'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(...LP(-0.02, s * W * 0.7, DECK + 0.8)); c.lineTo(...LP(-0.03, s * W * 3.2, DECK + 8.5)); c.stroke();
      c.strokeStyle = 'rgba(40,40,40,0.6)'; c.lineWidth = 0.25; c.beginPath(); c.moveTo(...LP(0.07, 0, DECK + 9.6)); c.lineTo(...LP(-0.03, s * W * 3.2, DECK + 8.5)); c.lineTo(...LP(-0.03, s * W * 3.2, DECK + 4)); c.stroke();
    }
    const p = LP(0.07, 0, DECK + 10.3); c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(p[0], p[1], 0.5, 0, Math.PI * 2); c.fill(); } }));
  // casse del pesce in coperta (blu e arancioni) e due boe
  for (const [a0, w0, col] of [[-0.04, -0.045, '#3f78c8'], [-0.04, 0.005, '#e07b39'], [-0.09, -0.02, '#3f78c8']])
    parts.push(box(a0, a0 + 0.04, w0, w0 + 0.04, DECK, DECK + 1, col, { top: shadeC(col, 0.25), after() { if (!DETAIL) return;
      const p = LP(a0 + 0.02, w0 + 0.02, DECK + 1.02); c.fillStyle = '#d8dde2'; c.beginPath(); c.ellipse(p[0], p[1], 1, 0.45, 0, 0, Math.PI * 2); c.fill(); } }));
  for (const [a, w] of [[0.15, -0.045], [0.15, 0.045]]) parts.push(prism(ring(a, w, 0.01, 0.01, 6), DECK + 0.6, DECK + 1.6, '#f07a22'));
  // verricello con la rete arrotolata e portale arancione a poppa
  parts.push(box(-0.17, -0.11, -W * 0.6, W * 0.6, DECK, DECK + 2, '#2f6b4a', { after() { if (!DETAIL) return;
    c.strokeStyle = 'rgba(160,220,170,0.55)'; c.lineWidth = 0.3;
    for (let k = 1; k < 5; k++) { const w = -W * 0.6 + k * W * 0.24; c.beginPath(); c.moveTo(...LP(-0.17, w, DECK + 2.02)); c.lineTo(...LP(-0.11, w, DECK + 2.02)); c.stroke(); } } }));
  parts.push({ cen: [-0.21, 0, DECK + 3], z0: DECK, draw() { if (!DETAIL) return;
    c.strokeStyle = '#ee8a24'; c.lineWidth = 0.9;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(...LP(-0.2, s * W * 0.72, DECK + 0.2)); c.lineTo(...LP(-0.23, s * W * 0.55, DECK + 6.2)); c.stroke(); }
    c.lineWidth = 1; c.beginPath(); c.moveTo(...LP(-0.23, -W * 0.6, DECK + 6.2)); c.lineTo(...LP(-0.23, W * 0.6, DECK + 6.2)); c.stroke();
    c.strokeStyle = 'rgba(40,40,40,0.6)'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(...LP(-0.23, 0, DECK + 6.2)); c.lineTo(...LP(-0.27, 0, DECK + 1.5)); c.stroke();
    const p = LP(-0.27, 0, DECK + 1.2); c.fillStyle = 'rgba(70,120,90,0.85)'; c.beginPath(); c.ellipse(p[0], p[1], 1.3, 1, 0, 0, Math.PI * 2); c.fill();
  } });
  function depthOf(p) { const C = S.P3(...p.cen); return C[0] + C[1]; }
  parts.sort((p, q) => (depthOf(p) - depthOf(q)) || (p.z0 - q.z0));
  for (const p of parts) p.draw();
  if (moving && DETAIL && v.pts && v.seg > (v.pts.length >> 1)) { const p = LP(-0.1, 0, DECK + 6); wsGulls(c, p[0], p[1] + 4, 3, seed); }   // al ritorno i gabbiani lo seguono
}

// ============ Porto di pesca 2x2: il retro (v = 0) sul mare, l'entrata davanti (u 0.5) ============
// banchina con il bordo giallo e le bitte, salvagente, gru a bandiera arancione che scarica la rete piena,
// pedana di legno con le reti stese e le casse del pesce, mercato del pesce bianco col tetto verde acqua (banchi
// con il ghiaccio dentro le aperture), fabbrica del ghiaccio azzurra col fiocco di neve e i condensatori,
// rastrelliera con le reti ad asciugare e i galleggianti, furgone frigo e gabbiani
function drawFishery(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#aaa69b');
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 0.16], r, '#8f8a7e');                // bordo della banchina
  groundRect(c, ax, ay, base, [0.06, 0.2, 0.92, 0.5], r, '#a27b4f');                  // pedana di legno
  groundRect(c, ax, ay, base, [0.03, 1.42, 1.97, 1.97], r, '#7d8187');                // piazzale davanti
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.03, 0.16], [1.97, 0.16]], '#f2c230', 1.1);
    for (let u = 0.12; u < 0.9; u += 0.08) groundLine(c, ax, ay, base, r, [[u, 0.2], [u, 0.5]], '#7a5a36', 0.45);   // assi
    for (const u of [1.3, 1.62]) groundLine(c, ax, ay, base, r, [[u, 1.48], [u, 1.92]], '#e8e6df', 0.6);            // stalli
    // rete stesa sulla pedana
    groundPoly(c, ax, ay, base, r, [[0.18, 0.26], [0.56, 0.24], [0.62, 0.44], [0.22, 0.46]], 'rgba(52,104,92,0.85)');
    for (let k = 0; k < 6; k++) groundLine(c, ax, ay, base, r, [[0.2 + k * 0.07, 0.26], [0.23 + k * 0.07, 0.45]], 'rgba(150,210,180,0.6)', 0.3);
  }
  const bitt = hflat('#3a3a40', '#2b2b30', '#5a5a62');
  const crate = (u, v, z, col) => ({ box: [u, v, u + 0.09, v + 0.07], z, h: 2.6, col: hflat(col, shadeC(col, -0.22), shadeC(col, 0.2)), after(bx, top) {
    if (!DETAIL) return; const p = agP(u + 0.045, v + 0.035, z + 2.65); R_C.fillStyle = '#e6ecf0'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.2, 0.6, 0, 0, Math.PI * 2); R_C.fill();
    R_C.fillStyle = '#8fa3b3'; R_C.fillRect(p[0] - 0.8, p[1] - 0.2, 1.6, 0.4); } });
  const HB = [0.12, 0.6, 1.14, 1.3];   // mercato del pesce
  const CB = [1.3, 0.6, 1.86, 1.08];   // fabbrica del ghiaccio
  const ORANGE = hflat('#ee8a24', '#c56d14', '#f5a650');
  drawParts2(c, ax, ay, base, r, [
    // mercato del pesce: muri bianchi, zoccolo azzurro, tetto a due falde verde acqua, due grandi aperture coi banchi
    { box: HB, h: 12, col: hflat('#eef3f4', '#c8d3d8', '#eef3f4'), roof: { rh: 6, back: '#2a5f68', roof: '#3d8590', gable: '#c8d3d8' }, doors: [
      { face: '+v', a: 0.2, b: 0.56, z1: 8, color: '#3a4450' }, { face: '+v', a: 0.7, b: 1.06, z1: 8, color: '#3a4450' },
      agSign('+v', HB, 0.4, 0.86, 8.8, 11.3, '#1f5f8a', ['fish', 'fishFillets']),
      { face: '-v', a: 0.3, b: 0.92, z1: 9, color: '#b9c2c9' },
      ...agWins('+u', [0.75, 1.0], 5, 8.5, 0.16), ...agWins('-u', [0.75, 1.0], 5, 8.5, 0.16),
      { face: '+v', a: 0.12, b: 1.14, z0: 0, z1: 1.6, color: '#5d9cc0' }, { face: '-v', a: 0.12, b: 1.14, z0: 0, z1: 1.6, color: '#5d9cc0' },
      { face: '+u', a: 0.6, b: 1.3, z0: 0, z1: 1.6, color: '#5d9cc0' }, { face: '-u', a: 0.6, b: 1.3, z0: 0, z1: 1.6, color: '#5d9cc0' }],
      after() {
        agSignPaint(HB, this.doors);
        agRollerLines('-v', HB, 0.3, 0.92, 0, 9);
        if (!DETAIL || !sbSeen('+v')) return;
        for (const [a, b] of [[0.2, 0.56], [0.7, 1.06]]) {   // banchi col ghiaccio e il pesce dentro le aperture
          sbFill(R_C, [agP(a + 0.02, HB[3], 0), agP(b - 0.02, HB[3], 0), agP(b - 0.02, HB[3], 3), agP(a + 0.02, HB[3], 3)], '#cfd8de');
          sbFill(R_C, [agP(a + 0.02, HB[3], 3), agP(b - 0.02, HB[3], 3), agP(b - 0.02, HB[3], 3.8), agP(a + 0.02, HB[3], 3.8)], '#f4f8fa');
          for (let t = a + 0.05; t < b - 0.04; t += 0.05) { const p = agP(t, HB[3], 3.9); R_C.fillStyle = (Math.round(t * 100) % 3) ? '#9fb2c0' : '#d28a6e'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.3, 0.5, 0.15, 0, Math.PI * 2); R_C.fill(); }
          aline(R_C, agP(a, HB[3] + 0.01, 8), agP(b, HB[3] + 0.01, 8), '#e8eef0', 0.8);   // architrave
        }
      } },
    // fabbrica del ghiaccio: azzurra, fascia blu, fiocco di neve, tetto piano coi condensatori
    { group: [
      { box: CB, h: 15, col: hflat('#bcd6e6', '#93b2c6', '#d5e6f0'), doors: [
        { face: '+v', a: 1.36, b: 1.5, z1: 8, color: '#f4f6f8' }, ...agWins('+v', [1.62], 5, 8, 0.14),
        { face: '-v', a: 1.4, b: 1.74, z1: 9, color: '#9aa8b4' }, ...agWins('+u', [0.7, 0.88], 5, 8, 0.12), ...agWins('-u', [0.7, 0.88], 5, 8, 0.12),
        ...['+v', '-v'].map(face => ({ face, a: 1.3, b: 1.86, z0: 11.5, z1: 13, color: '#2f6fb0' })),
        ...['+u', '-u'].map(face => ({ face, a: 0.6, b: 1.08, z0: 11.5, z1: 13, color: '#2f6fb0' }))],
        after(bx, top) {
          agFlatRoof(CB, top, '#a7b3bd');
          agRollerLines('-v', CB, 1.4, 1.74, 0, 9);
          if (!DETAIL) return;
          for (const f of ['+v', '+u', '-u']) if (sbSeen(f)) {   // fiocco di neve
            const P = f === '+v' ? agP(1.73, CB[3], 9.2) : agFacePt(f, CB, 0.98, 9.2);
            for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; aline(R_C, [P[0] - Math.cos(a) * 1.8, P[1] - Math.sin(a) * 1.8], [P[0] + Math.cos(a) * 1.8, P[1] + Math.sin(a) * 1.8], '#ffffff', 0.55); }
          }
        } },
      { box: [1.42, 0.66, 1.58, 0.82], z: 15, h: 3, col: AGC.steel, after(bx, top) { if (!DETAIL) return;
        const p = agP(1.5, 0.74, 18.1); R_C.fillStyle = '#3a3f47'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2.4, 1.2, 0, 0, Math.PI * 2); R_C.fill();
        R_C.strokeStyle = '#8a9099'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.moveTo(p[0] - 2, p[1]); R_C.lineTo(p[0] + 2, p[1]); R_C.moveTo(p[0], p[1] - 1); R_C.lineTo(p[0], p[1] + 1); R_C.stroke(); } },
      { box: [1.64, 0.66, 1.8, 0.82], z: 15, h: 3, col: AGC.steel, after(bx, top) { if (!DETAIL) return;
        const p = agP(1.72, 0.74, 18.1); R_C.fillStyle = '#3a3f47'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2.4, 1.2, 0, 0, Math.PI * 2); R_C.fill(); } },
    ] },
    // rastrelliera delle reti ad asciugare con i galleggianti arancioni
    { box: [1.3, 1.2, 1.88, 1.27], h: 8, draw() {
      const c2 = R_C, post = u => { aline(c2, agP(u, 1.235, 0), agP(u, 1.235, 8), '#6b4a2a', 1); };
      for (const u of [1.32, 1.59, 1.86]) post(u);
      aline(c2, agP(1.31, 1.235, 8), agP(1.87, 1.235, 8), '#6b4a2a', 0.8);
      sbFill(c2, [agP(1.33, 1.235, 7.8), agP(1.85, 1.235, 7.8), agP(1.82, 1.235, 1.8), agP(1.36, 1.235, 2.4)], 'rgba(48,98,86,0.8)');
      if (!DETAIL) return;
      for (let k = 1; k < 9; k++) { const t = 1.33 + k * 0.058; aline(c2, agP(t, 1.235, 7.8), agP(t - 0.01, 1.235, 2.1), 'rgba(160,220,190,0.55)', 0.3); }
      for (let z = 3; z < 7.6; z += 1.2) aline(c2, agP(1.34, 1.235, z), agP(1.84, 1.235, z), 'rgba(160,220,190,0.45)', 0.3);
      for (let k = 0; k < 6; k++) { const p = agP(1.36 + k * 0.095, 1.235, 7.6); c2.fillStyle = '#f07a22'; c2.beginPath(); c2.arc(p[0], p[1], 0.9, 0, Math.PI * 2); c2.fill(); }
    } },
    // gru a bandiera arancione sulla banchina: scarica la rete piena dal peschereccio
    { box: [1.52, 0.2, 1.58, 0.26], h: 15, col: ORANGE, after(bx, top) { if (!DETAIL) return;
      oilBeam([1.55, 0.23, 15], [1.55, -0.32, 13.5], 1.1, '#ee8a24');
      aline(R_C, agP(1.55, 0.23, 15.5), agP(1.55, -0.1, 14.2), '#5a5f67', 0.35);
      aline(R_C, agP(1.55, -0.3, 13.5), agP(1.55, -0.3, 6.5), '#2b2b30', 0.4);
      const p = agP(1.55, -0.3, 5.8); R_C.fillStyle = 'rgba(52,104,92,0.95)'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2.2, 1.8, 0, 0, Math.PI * 2); R_C.fill();
      R_C.fillStyle = '#b8c6d0'; for (const [dx, dy] of [[-0.8, -0.3], [0.7, 0.2], [0, 0.8]]) { R_C.beginPath(); R_C.ellipse(p[0] + dx, p[1] + dy, 0.7, 0.35, 0.3, 0, Math.PI * 2); R_C.fill(); }
    } },
    // casse del pesce sulla banchina (anche una sopra l'altra) e bitte
    { group: [crate(1.0, 0.22, 0, '#3f78c8'), crate(1.0, 0.22, 2.6, '#e07b39')] },
    { group: [crate(1.12, 0.22, 0, '#3f78c8'), crate(1.12, 0.22, 2.6, '#3f78c8')] },
    crate(0.68, 0.3, 0, '#e07b39'),
    { box: [0.27, 0.05, 0.33, 0.11], h: 2, col: bitt }, { box: [0.97, 0.05, 1.03, 0.11], h: 2, col: bitt }, { box: [1.77, 0.05, 1.83, 0.11], h: 2, col: bitt },
    // salvagente sul palo
    { box: [1.74, 0.24, 1.78, 0.28], h: 7, col: hflat('#e9e9e4', '#c9c9c2', '#f2f2ee'), after() { if (!DETAIL) return;
      const p = agP(1.76, 0.26, 5); R_C.lineWidth = 1.3; R_C.strokeStyle = '#ee5a2a'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2, 2, 0, 0, Math.PI * 2); R_C.stroke();
      R_C.strokeStyle = '#ffffff'; R_C.lineWidth = 1.35; for (let k = 0; k < 4; k++) { R_C.beginPath(); R_C.ellipse(p[0], p[1], 2, 2, 0, k * Math.PI / 2, k * Math.PI / 2 + 0.45); R_C.stroke(); } } },
    // gabbiani sopra la banchina
    { box: [0.62, 0.36, 0.64, 0.38], h: 1, draw() { const p = agP(0.63, 0.37, 16); wsGulls(R_C, p[0], p[1], 3, ax * 3 + ay); } },
    // piazzale: furgone frigo, bancale di casse, lampioni
    agVehicle('van', 1.46, 1.7, true, '#f4f6f8'),
    agPallet(0.92, 1.58, 'boxes', '#3f78c8'),
    agLamp(0.06, 1.38), agLamp(1.94, 1.38),
  ]);
}

// ============ Conservificio del pesce 2x2 ============
// capannone bianco con la fascia blu e il pesce dipinto, insegna con le scatolette, entrata di vetro; dietro due
// autoclavi d'acciaio con il vapore, ciminiera a strisce, banchina con il camion frigo; a destra la cella
// frigorifera con i condensatori; davanti bancali di scatolette e il parcheggio
function drawCannery(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#a7a59e');
  groundRect(c, ax, ay, base, [0.03, 1.5, 1.97, 1.97], r, '#7d8187');
  groundRect(c, ax, ay, base, [0.9, 0.06, 1.52, 0.5], r, '#8d8f94');
  if (DETAIL) {
    for (const u of [1.0, 1.3, 1.6]) groundLine(c, ax, ay, base, r, [[u, 1.56], [u, 1.94]], '#e8e6df', 0.6);
    groundLine(c, ax, ay, base, r, [[0.9, 0.5], [1.52, 0.5]], '#f2c230', 0.9);
  }
  const HB = [0.1, 0.56, 1.5, 1.4], FB = [1.58, 0.62, 1.9, 1.3];
  const NAVY = '#1f4f8a', STEELC = hflat('#d4d9de', '#a9b0b7', '#e6e9ec');
  const tank = (B, h, steam) => ({ box: B, h, cyl: true, col: STEELC, after(bx, top) {
    agTankLines(B, SB_B, top, '#9aa1a8');
    agDome(B, top, '#c3c9cf', 3);
    if (steam) { const p = sbP((B[0] + B[2]) / 2, (B[1] + B[3]) / 2, top); agSmoke(p[0], p[1] - 4, ax * 0.13 + B[0], true); }
  } });
  const cans = (u, v, col) => ({ group: [
    { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 1, col: AGC.wood },
    { box: [u - 0.06, v - 0.06, u + 0.06, v + 0.06], z: 1, h: 3.4, col: hflat('#cfd5da', '#a7aeb5', '#e3e7ea'), after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const B = [u - 0.06, v - 0.06, u + 0.06, v + 0.06], [a, b] = agFaceSpan(f, B);
        sbFill(R_C, [agFacePt(f, B, a, 2), agFacePt(f, B, b, 2), agFacePt(f, B, b, 3.4), agFacePt(f, B, a, 3.4)], col); }
      R_C.fillStyle = 'rgba(255,255,255,0.35)';
      for (const [du, dv] of [[-0.03, -0.03], [0.03, -0.03], [-0.03, 0.03], [0.03, 0.03]]) { const p = agP(u + du, v + dv, 4.45); R_C.beginPath(); R_C.ellipse(p[0], p[1], 0.9, 0.45, 0, 0, Math.PI * 2); R_C.fill(); }
    } },
  ] });
  drawParts2(c, ax, ay, base, r, [
    // autoclavi a vapore e ciminiera, dietro
    tank([0.16, 0.12, 0.42, 0.38], 22, true), tank([0.5, 0.12, 0.76, 0.38], 22, false),
    { box: [1.64, 0.16, 1.8, 0.32], h: 36, cyl: true, col: Object.assign(hflat('#d9d6cf', '#b3afa6', '#e6e3dc'), { band: [0.66, 0.7, 0.84, 0.88], bandColor: '#c9453a' }), after(bx, top) {
      if (!DETAIL) return;
      const p = sbP(1.72, 0.24, top); agSmoke(p[0], p[1] - 1, ax * 0.07 + 0.4, false);
    } },
    // camion frigo alla banchina dietro
    agVehicle('van', 1.2, 0.3, false, '#f4f6f8'),
    // capannone principale
    { box: HB, h: 16, col: hflat('#eef1f3', '#c6ccd2', '#eef1f3'), doors: [
      { face: '+v', a: 0.24, b: 0.44, z1: 8, color: '#9fd3e8' },
      agSign('+v', HB, 0.54, 1.04, 6, 9.4, NAVY, ['cannedFish', 'fishFillets']),
      ...agWins('+v', [1.16, 1.32], 4.5, 8, 0.12),
      { face: '-v', a: 0.95, b: 1.2, z1: 9.5, color: '#b9c2c9' }, { face: '-v', a: 1.24, b: 1.46, z1: 9.5, color: '#b9c2c9' }, { face: '-v', a: 0.2, b: 0.4, z1: 7, color: '#4a4f5a' },
      ...agWins('+u', [0.68, 0.9, 1.12], 4.5, 8, 0.14), ...agWins('-u', [0.68, 0.9, 1.12], 4.5, 8, 0.14),
      ...['+v', '-v'].map(face => ({ face, a: 0.1, b: 1.5, z0: 11, z1: 13, color: NAVY })),
      ...['+u', '-u'].map(face => ({ face, a: 0.56, b: 1.4, z0: 11, z1: 13, color: NAVY }))],
      after(bx, top) {
        agFlatRoof(HB, top, '#a3aab2');
        agSkylight(0.3, 0.75, 0.6, 0.95, top); agSkylight(0.9, 0.75, 1.2, 0.95, top);
        agSignPaint(HB, this.doors);
        agRollerLines('-v', HB, 0.95, 1.2, 0, 9.5); agRollerLines('-v', HB, 1.24, 1.46, 0, 9.5);
        if (!DETAIL) return;
        // pensilina sopra la porta e il pesce dipinto sulla fascia (sui lati che si vedono)
        if (sbSeen('+v')) sbFill(R_C, [agP(0.21, HB[3], 8.6), agP(0.47, HB[3], 8.6), agP(0.47, HB[3] + 0.08, 8.2), agP(0.21, HB[3] + 0.08, 8.2)], NAVY);
        for (const f of ['+v', '+u', '-u', '-v']) if (sbSeen(f)) {
          const t = f[1] === 'v' ? 1.32 : 0.98, P = agFacePt(f, HB, t, 12), Q = agFacePt(f, HB, t + 0.1, 12), dx = Q[0] - P[0], dy = Q[1] - P[1];
          R_C.fillStyle = '#ffffff'; R_C.beginPath(); R_C.moveTo(P[0], P[1]);
          R_C.quadraticCurveTo(P[0] + dx * 0.5, P[1] + dy * 0.5 - 1.3, P[0] + dx * 0.8, P[1] + dy * 0.8); R_C.lineTo(Q[0], Q[1] - 0.9); R_C.lineTo(Q[0], Q[1] + 0.9); R_C.lineTo(P[0] + dx * 0.8, P[1] + dy * 0.8);
          R_C.quadraticCurveTo(P[0] + dx * 0.5, P[1] + dy * 0.5 + 1.3, P[0], P[1]); R_C.fill();
        }
      } },
    // cella frigorifera con i condensatori sul tetto
    { group: [
      { box: FB, h: 13, col: hflat('#cfe0ea', '#a6bccb', '#e0ecf2'), doors: [
        { face: '+v', a: 1.64, b: 1.84, z1: 8, color: '#e8eef2' }, { face: '-v', a: 1.66, b: 1.82, z1: 8, color: '#e8eef2' },
        ...['+u', '-u'].map(face => ({ face, a: 0.62, b: 1.3, z0: 10, z1: 11.5, color: NAVY }))],
        after(bx, top) { agFlatRoof(FB, top, '#a7b3bd'); } },
      { box: [1.64, 0.72, 1.84, 0.9], z: 13, h: 3, col: AGC.steel, after() { if (!DETAIL) return;
        const p = agP(1.74, 0.81, 16.1); R_C.fillStyle = '#3a3f47'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2.4, 1.2, 0, 0, Math.PI * 2); R_C.fill(); } },
      { box: [1.64, 1.0, 1.84, 1.18], z: 13, h: 3, col: AGC.steel, after() { if (!DETAIL) return;
        const p = agP(1.74, 1.09, 16.1); R_C.fillStyle = '#3a3f47'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2.4, 1.2, 0, 0, Math.PI * 2); R_C.fill(); } },
    ] },
    // bancali di scatolette e parcheggio
    cans(0.76, 1.56, '#c9453a'), cans(0.94, 1.56, '#2f6fb0'),
    agVehicle('car', 1.15, 1.75, true), agVehicle('car', 1.45, 1.75, true), agVehicle('car', 1.75, 1.75, true),
    agLamp(0.06, 1.46), agLamp(1.94, 1.46),
  ]);
}
