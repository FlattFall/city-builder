// Trasporti disegnati con molti più dettagli (richiesta dell'utente del 08/12, "ora fai i trasporti"): fermata del bus,
// fermata del tram, stazione e deposito dei treni. Prende il posto delle funzioni di bus.js e trains.js (si carica dopo).
// Il lato aperto (+v) delle fermate guarda la strada / la via del tram; il binario della stazione passa fuori dal lato +v.

function trRect(face, B, t0, t1, z0, z1, col) {
  sbFill(R_C, [agFacePt(face, B, t0, z0), agFacePt(face, B, t1, z0), agFacePt(face, B, t1, z1), agFacePt(face, B, t0, z1)], col);
}
// scritta finta: righe di lettere sul piano di una faccia
function trText(face, B, t0, t1, z, h, n, col) {
  const w = (t1 - t0) / n;
  for (let k = 0; k < n; k++) trRect(face, B, t0 + k * w + w * 0.18, t0 + (k + 1) * w - w * 0.18, z - h / 2, z + h / 2, col);
}
const TR_GLASS = { l: 'rgba(170,215,235,0.55)', r: 'rgba(140,190,215,0.55)', t: '#c4e6f5', plain: true };
const TR_STEEL = { l: '#6a7078', r: '#555a62', t: '#8a9098', plain: true };
const TR_PAVE = { l: '#b8b2a6', r: '#9a9488', t: '#cfc9bd', plain: true };
// manifesto pubblicitario dipinto su una faccia (cielo, prodotto, scritta)
function trPoster(k) {
  return (cc, P, q) => {
    sbFill(cc, q, '#f4f6f8');
    const cols = [['#5ab0e8', '#ffd84a', '#e0453a'], ['#f2a6c8', '#ffffff', '#7a4ad9'], ['#7ad98a', '#f2c230', '#2f55b0']][k % 3];
    sbFill(cc, [P(0.08, 0.08), P(0.92, 0.08), P(0.92, 0.92), P(0.08, 0.92)], cols[0]);
    sbFill(cc, [P(0.08, 0.08), P(0.92, 0.08), P(0.92, 0.3), P(0.08, 0.3)], cols[2]);
    const m = P(0.5, 0.6); cc.fillStyle = cols[1]; cc.beginPath(); cc.arc(m[0], m[1], 1.3, 0, Math.PI * 2); cc.fill();
    aline(cc, P(0.2, 0.19), P(0.8, 0.19), '#ffffff', 1, 0.5);
  };
}

// ============ Fermata del bus 1x1 con il golfo ============
// (09/12, l'utente ha scelto la prova B di tools/dev/busstop-road-proposal.js) Il marciapiede della strada davanti
// rientra: sul tile della strada restano due cunei (sidewalks con `bay`), sul tile della fermata il golfo d'asfalto
// con i cordoli inclinati e la scritta BUS, dietro il marciapiede lastricato con la pensilina. Il bus fermo esce
// dalla corsia ed entra nel golfo: mentre aspetta lo disegna la fermata (busBayState), il veicolo vero è nascosto.
const BUS_BAY = { depth: 0.36, taper: 0.25, busV: 0.86, laneV: 1.3, slide: 0.6, inLen: 1.15, outLen: 1.15, maxYaw: 0.3 };   // maxYaw: con l'angolo vero (35°) in isometria sembrava girato di traverso
BUS_BAY.xe = BUS_BAY.taper * SW / (SW + BUS_BAY.depth);   // dove il cordolo inclinato attraversa il bordo tra strada e fermata
// tile di strada davanti alla fermata (lo stesso punto di busStopRotation)
function busStopFront(b) { const f = rotUV(1, 2.6, b.rot || 0).map(k => k / 2); return [b.ax + Math.floor(f[0]), b.ay + Math.floor(f[1])]; }
// lato del tile di strada (x, y) dove c'è il golfo di una fermata, -1 se non c'è
function busBaySide(x, y) {
  if (x == null || !game.map || !inMap(x, y)) return -1;
  for (let d = 0; d < 4; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (!inMap(nx, ny)) continue;
    const b = game.map[ny][nx].building;
    if (b && b.kind === 'busStop') { const f = busStopFront(b); if (f[0] === x && f[1] === y) return d; }
  }
  return -1;
}
// Bus che entra, aspetta ed esce dal golfo (v.bm, bus.js): posizione e muso per il disegno. La posizione logica resta
// in corsia; di lato si aggiunge Lv x l (l = 0 in corsia ... 1 nel golfo) con una S dolce lungo il cammino, e il muso
// segue la tangente della curva (al massimo maxYaw radianti), così sembra che parcheggi davvero.
function busBayPose(v) {
  const m = v.bm; if (!m) return null;
  const p = vehiclePos(v), Sm = t => t * t * (3 - 2 * t), dS = t => 6 * t * (1 - t);
  let l, dl;
  if (m.phase === 'in') { const x = Math.min(1, Math.max(0, 1 - ((m.C[0] - p.mx) * m.F[0] + (m.C[1] - p.my) * m.F[1]) / m.E)); l = Sm(x); dl = dS(x) / m.E; }
  else if (m.phase === 'stop') { l = m.slide ? Math.min(1, Math.max(0, ((v.bayTot || 0) - v.hold) / BUS_BAY.slide)) : 1; dl = 0; l = Sm(l); }
  else { const t = Math.hypot(p.mx - m.start[0], p.my - m.start[1]), x = Math.min(1, Math.max(0, t / BUS_BAY.outLen)); l = 1 - Sm(x); dl = -dS(x) / BUS_BAY.outLen; }
  const LL = Math.hypot(m.Lv[0], m.Lv[1]) || 1, ln = [m.Lv[0] / LL, m.Lv[1] / LL];
  const D = DIRS[vehicleDir(v)], F = m.phase === 'out' ? [D.dx, D.dy] : m.F;   // uscendo il muso va dove va la strada
  const yaw = Math.max(-BUS_BAY.maxYaw, Math.min(BUS_BAY.maxYaw, Math.atan(dl * LL)));
  const f = [F[0] * Math.cos(yaw) + ln[0] * Math.sin(yaw), F[1] * Math.cos(yaw) + ln[1] * Math.sin(yaw)];
  return { mx: p.mx + m.Lv[0] * l, my: p.my + m.Lv[1] * l, h: p.h, f, l };
}
// la strada sta dietro la fermata (disegnata prima): allora il bus lo disegna la fermata (così la pensilina davanti lo copre);
// se la strada sta davanti il bus resta un veicolo vero spostato nel golfo (vehiclesByTile), altrimenti la strada lo coprirebbe
function busBayRoadBehind(b) { const f = busStopFront(b); return f[0] < b.ax || f[1] < b.ay; }
function busBayState(b) {
  const v = b._bayBus;
  if (!v || !v.bm || v.bm.s !== b.id || !busBayRoadBehind(b) || !vehicles.includes(v)) return null;
  const pose = busBayPose(v);
  return pose.l >= 0.08 ? { v, pose } : null;
}
function busBaySig(b) { const st = busBayState(b); return st ? 'bus' + Math.round(st.pose.mx * 60) + ',' + Math.round(st.pose.my * 60) + ',' + Math.round(st.pose.f[0] * 40) : ''; }
// punto del golfo (in coordinate della mappa), con k come sopra
function busBayPoint(b, k = 1) {
  let q; withRotSize(1, () => { q = rotUV(0.5, BUS_BAY.busV + (1 - k) * (BUS_BAY.laneV - BUS_BAY.busV), b.rot || 0); });
  return [b.ax + q[0], b.ay + q[1]];
}
function drawBusStop(c, x, y, base, r) { withRotSize(1, () => drawBusStop1(c, x, y, base, r)); }
function drawBusStop1(c, x, y, base, r) {
  agSet(c, x, y, base, r);
  const U = SW_UP, xe = BUS_BAY.xe, t = BUS_BAY.taper, cv = 1 - BUS_BAY.depth;
  const F = (pts, col) => sbFill(c, pts, col);
  // asfalto del golfo (a terra)
  F([agP(xe - 0.02, 1.03, 0), agP(t, cv, 0), agP(1 - t, cv, 0), agP(1 - xe + 0.02, 1.03, 0)], '#63636c');   // un filo oltre il bordo: niente riga d'erba
  // fianchi dei cordoli, poi il marciapiede rialzato con le lastre
  const curb = [[xe, 1], [t, cv], [1 - t, cv], [1 - xe, 1]];
  for (let i = 0; i < 3; i++) { const [a0, b0] = curb[i], [a1, b1] = curb[i + 1]; F([agP(a0, b0, 0), agP(a1, b1, 0), agP(a1, b1, U), agP(a0, b0, U)], SIDE_CURB); }
  F([agP(0, 0, U), agP(1, 0, U), agP(1, 1, U), agP(1 - xe, 1, U), agP(1 - t, cv, U), agP(t, cv, U), agP(xe, 1, U), agP(0, 1, U)], SIDEWALK);
  if (DETAIL) {
    for (let k = 1; k < 5; k++) { enLn(agP(k / 5, 0, U), agP(k / 5, k / 5 < t || k / 5 > 1 - t ? 0.9 : cv, U), SIDE_JOINT, 0.4); enLn(agP(0, k * 0.15, U), agP(1, k * 0.15, U), SIDE_JOINT, 0.4); }
    for (let i = 0; i < 3; i++) enLn(agP(...curb[i], U), agP(...curb[i + 1], U), '#d8d4ca', 0.7);
    F([agP(t + 0.02, cv - 0.06, U), agP(1 - t - 0.02, cv - 0.06, U), agP(1 - t - 0.02, cv - 0.03, U), agP(t + 0.02, cv - 0.03, U)], '#f2c230');   // fascia tattile
    for (let k = 0; k < 9; k++) enLn(agP(t + 0.04 + k * 0.05, cv - 0.055, U), agP(t + 0.04 + k * 0.05, cv - 0.035, U), '#d9a81e', 0.5);
    // linea bianca tratteggiata dove il golfo si apre sulla strada
    for (let k = 0; k < 7; k++) { const u0 = xe + 0.02 + k * 0.125; enLn(agP(u0, 0.985, 0), agP(Math.min(u0 + 0.06, 1 - xe), 0.985, 0), '#ffffff', 0.7); }
    // scritta BUS sull'asfalto, girata in modo che si legga da chi guarda
    const ua = agP(1, 0.8, 0)[0] - agP(0, 0.8, 0)[0], vy = agP(0.5, 1, 0)[1] - agP(0.5, 0, 0)[1];
    const h = 0.12, w = 0.07, g = 0.025, th = 0.022, L = 3 * w + 2 * g, u0 = 0.5 - L / 2, v0 = 0.74;
    const fx = q => ua >= 0 ? u0 + q : u0 + L - q, fy = q => vy >= 0 ? v0 + q : v0 + h - q;   // in alto sullo schermo la cima delle lettere
    const R = (x0, y0, x1, y1) => F([agP(fx(x0), fy(y0), 0), agP(fx(x1), fy(y0), 0), agP(fx(x1), fy(y1), 0), agP(fx(x0), fy(y1), 0)], '#f2c230');
    R(0, 0, th, h); R(0, 0, w * 0.85, th); R(0, h / 2 - th / 2, w * 0.85, h / 2 + th / 2); R(0, h - th, w * 0.85, h); R(w * 0.85 - th, 0, w * 0.85, h);
    let o = w + g; R(o, 0, o + th, h); R(o + w - th, 0, o + w, h); R(o, h - th, o + w, h);
    o += w + g; R(o, 0, o + w, th); R(o, 0, o + th, h / 2); R(o, h / 2 - th / 2, o + w, h / 2 + th / 2); R(o + w - th, h / 2, o + w, h); R(o, h - th, o + w, h);
  }
  const RB = [0.13, 0.09, 0.86, 0.56];
  const me = game.map[y] && game.map[y][x] && game.map[y][x].building, st = me && me.kind === 'busStop' ? busBayState(me) : null;
  drawParts2(c, x, y, base, r, [
    // pensilina: pali, vetro dietro, pannello col manifesto, tetto blu
    { group: [
      ...[[0.17, 0.13], [0.8, 0.13], [0.17, 0.5], [0.8, 0.5]].map(([u, v]) => ({ box: [u, v, u + 0.03, v + 0.03], h: 11, z: U, col: TR_STEEL })),
      { box: [0.2, 0.14, 0.8, 0.16], h: 9.5, z: U + 0.8, col: TR_GLASS, after() {
        if (!DETAIL) return;
        enLn(agP(0.2, 0.16, U + 0.8), agP(0.8, 0.16, U + 0.8), '#8a9098', 0.5); enLn(agP(0.2, 0.16, U + 10.3), agP(0.8, 0.16, U + 10.3), '#8a9098', 0.5);
        aline(R_C, agP(0.3, 0.16, U + 3), agP(0.45, 0.16, U + 8), '#ffffff', 0.6, 0.6); aline(R_C, agP(0.55, 0.16, U + 2.5), agP(0.65, 0.16, U + 6), '#ffffff', 0.5, 0.5);
      } },
      { box: [0.17, 0.16, 0.2, 0.5], h: 9.5, z: U + 0.8, col: { l: '#e8ecef', r: '#c9cdd2', t: '#f4f6f8', plain: true }, doors: [
        { face: '+u', a: 0.2, b: 0.46, z0: 0.8, z1: 9, color: '#fff', paint: trPoster(x + y) }, { face: '-u', a: 0.2, b: 0.46, z0: 0.8, z1: 9, color: '#fff', paint: trPoster(x + y + 1) }] },
      { box: RB, h: 1.3, z: U + 11, col: { l: '#2f55b0', r: '#24448e', t: '#dfe4ea', plain: true }, after() {
        if (!DETAIL) return;
        const c = R_C, A = agP(0.17, 0.12, U + 12.3), B = agP(0.82, 0.12, U + 12.3), C = agP(0.82, 0.53, U + 12.3), D = agP(0.17, 0.53, U + 12.3);
        sbFill(c, [A, B, C, D], '#c8cfd8'); enLn(A, C, '#b4bac2', 0.4); enLn(B, D, '#b4bac2', 0.4);
        if (sbSeen('+v')) { trRect('+v', RB, 0.42, 0.56, U + 11.2, U + 12.1, '#ffffff'); trRect('+v', RB, 0.44, 0.54, U + 11.45, U + 11.9, '#2f55b0'); }
      } },
      // tabellone dei minuti appeso sotto il tetto, verso il golfo
      { box: [0.6, 0.5, 0.78, 0.53], h: 2.2, z: U + 8.4, col: { l: '#2a2d33', r: '#1e2126', t: '#3a3e45', plain: true }, after() {
        if (!DETAIL || !sbSeen('+v')) return; const B = [0.6, 0.5, 0.78, 0.53];
        trText('+v', B, 0.62, 0.7, U + 9.9, 0.7, 3, '#ffb020'); trText('+v', B, 0.72, 0.76, U + 9.9, 0.7, 1, '#7aff8a');
      } },
    ] },
    bench(0.48, 0.25, true),
    // palina: palo, tabella degli orari gialla, disco blu col bus
    { box: [0.88, 0.56, 0.91, 0.59], h: 16, z: U, draw() {
      const c = R_C, a = agP(0.895, 0.575, U), b = agP(0.895, 0.575, U + 14);
      enLn(a, b, '#6a7078', 0.9); enLn([a[0] + 0.3, a[1]], [b[0] + 0.3, b[1]], '#9aa0a8', 0.3);
      c.fillStyle = '#ffd34d'; c.fillRect(b[0] - 1.5, b[1] + 3, 3, 4); c.fillStyle = '#2a2d33'; for (let k = 0; k < 3; k++) c.fillRect(b[0] - 1.1, b[1] + 3.7 + k * 1.1, 2.2, 0.4);
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(b[0], b[1] - 1, 2.6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2f55b0'; c.beginPath(); c.arc(b[0], b[1] - 1, 2.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.fillRect(b[0] - 1.3, b[1] - 2.2, 2.6, 1.8); c.fillStyle = '#2f55b0'; c.fillRect(b[0] - 1, b[1] - 1.9, 2, 0.6);
      c.fillStyle = '#ffffff'; c.fillRect(b[0] - 1.1, b[1] - 0.4, 0.6, 0.5); c.fillRect(b[0] + 0.5, b[1] - 0.4, 0.6, 0.5);
    } },
    parkBin(0.07, 0.3),
    // il bus fermo nel golfo (il veicolo vero intanto non si disegna)
    ...(st ? [{ box: [0.1, 0.74, 0.9, 0.99], h: 13, draw() {
      const { mx, my, f } = st.pose, F = st.v.bm.F;
      drawVehicle(R_C, { kind: 'bus', calm: true, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + F[0], my + F[1]]], seg: 0, _f: f, _slope: 0 });
    } }] : []),
  ]);
}

// ============ Fermata del tram 1x1 ============
// (09/12, l'utente: "la fermata del tram è fatta male": prima tutta la fermata stava su un blocco alto e la pensilina
// restava dietro una lastra vuota) lastre a terra come la fermata del bus; lungo il lato del tram (+v) un cordolo di
// salita basso col bordo bianco e la fascia tattile; pensilina moderna più indietro: vetro, fianco col manifesto,
// tetto rosso con il bordo bianco e la T, tabellone dei minuti sotto il tetto, panchina; distributore dei biglietti,
// palina con la T rossa, cestino, rastrelliera delle bici
function drawTramStop(c, x, y, base, r) { withRotSize(1, () => drawTramStop1(c, x, y, base, r)); }
function drawTramStop1(c, x, y, base, r) {
  agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [0.04, 0.04, 0.96, 0.96], r, '#d6d1c5');
  if (DETAIL) {
    for (let k = 1; k < 5; k++) { groundLine(c, x, y, base, r, [[0.04, k * 0.19], [0.96, k * 0.19]], '#bfbaae', 0.4); groundLine(c, x, y, base, r, [[k * 0.19, 0.04], [k * 0.19, 0.96]], '#bfbaae', 0.4); }
    groundLine(c, x, y, base, r, [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]], '#a9a496', 0.6, true);
  }
  const K = 1.3, RB = [0.14, 0.14, 0.9, 0.52];
  drawParts2(c, x, y, base, r, [
    // cordolo di salita lungo il tram: basso, col bordo bianco e la fascia tattile gialla
    { box: [0.04, 0.68, 0.96, 0.96], h: K, col: { l: '#bdb7ab', r: '#a39d91', t: '#d6d1c5', plain: true }, after() {
      if (!DETAIL) return;
      for (let k = 1; k < 6; k++) enLn(agP(0.04 + k * 0.153, 0.68, K), agP(0.04 + k * 0.153, 0.96, K), '#bfbaae', 0.35);
      sbFill(R_C, [agP(0.06, 0.82, K), agP(0.94, 0.82, K), agP(0.94, 0.88, K), agP(0.06, 0.88, K)], '#f2c230');
      for (let k = 0; k < 14; k++) enLn(agP(0.08 + k * 0.062, 0.83, K), agP(0.08 + k * 0.062, 0.87, K), '#d9a81e', 0.5);
      enLn(agP(0.04, 0.955, K), agP(0.96, 0.955, K), '#ffffff', 1);
    } },
    // pensilina: pali, vetro dietro, fianco col manifesto, tetto rosso
    { group: [
      ...[[0.18, 0.17], [0.84, 0.17], [0.18, 0.47], [0.84, 0.47]].map(([u, v]) => ({ box: [u, v, u + 0.03, v + 0.03], h: 11, col: TR_STEEL })),
      { box: [0.21, 0.18, 0.84, 0.2], h: 9.5, z: 0.8, col: TR_GLASS, after() {
        if (!DETAIL) return;
        enLn(agP(0.21, 0.2, 0.8), agP(0.84, 0.2, 0.8), '#8a9098', 0.5); enLn(agP(0.21, 0.2, 10.3), agP(0.84, 0.2, 10.3), '#8a9098', 0.5);
        aline(R_C, agP(0.3, 0.2, 3), agP(0.45, 0.2, 8), '#ffffff', 0.6, 0.6); aline(R_C, agP(0.6, 0.2, 2.5), agP(0.7, 0.2, 6), '#ffffff', 0.5, 0.5);
      } },
      { box: [0.18, 0.2, 0.21, 0.47], h: 9.5, z: 0.8, col: { l: '#e8ecef', r: '#c9cdd2', t: '#f4f6f8', plain: true }, doors: [
        { face: '+u', a: 0.23, b: 0.44, z0: 0.8, z1: 9, color: '#fff', paint: trPoster(x * 3 + y) }, { face: '-u', a: 0.23, b: 0.44, z0: 0.8, z1: 9, color: '#fff', paint: trPoster(x + 2 * y) }] },
      { box: RB, h: 1.5, z: 11, col: { l: '#c8102e', r: '#9c0c24', t: '#f2f4f6', plain: true }, after() {
        if (!DETAIL) return;
        sbFill(R_C, [agP(0.18, 0.18, 12.5), agP(0.86, 0.18, 12.5), agP(0.86, 0.48, 12.5), agP(0.18, 0.48, 12.5)], '#dfe3e8');
        if (sbSeen('+v')) {   // bordo bianco e la T sul davanti del tetto
          trRect('+v', RB, 0.14, 0.9, 11.15, 11.45, '#ffffff');
          const m = agFacePt('+v', RB, 0.52, 11.75); R_C.fillStyle = '#ffffff'; R_C.fillRect(m[0] - 1.1, m[1] - 0.5, 2.2, 0.4); R_C.fillRect(m[0] - 0.2, m[1] - 0.5, 0.4, 1.2);
        }
      } },
      // tabellone dei minuti appeso sotto il tetto, verso il tram
      { box: [0.55, 0.47, 0.8, 0.5], h: 2.2, z: 8.6, col: { l: '#2a2d33', r: '#1e2126', t: '#3a3e45', plain: true }, after() {
        if (!DETAIL || !sbSeen('+v')) return; const B = [0.55, 0.47, 0.8, 0.5];
        trText('+v', B, 0.57, 0.68, 10.1, 0.7, 3, '#ffb020'); trText('+v', B, 0.71, 0.77, 10.1, 0.7, 1, '#7aff8a'); trText('+v', B, 0.57, 0.71, 9.2, 0.6, 4, '#ffb020');
      } },
    ] },
    bench(0.52, 0.3, true),
    // distributore dei biglietti, accanto alla pensilina
    { box: [0.05, 0.3, 0.12, 0.38], h: 6.5, col: { l: '#c8102e', r: '#9c0c24', t: '#6a7078', plain: true }, doors: [
      ...['+v', '-v'].map(f => ({ face: f, a: 0.06, b: 0.11, z0: 3.5, z1: 5.5, color: '#2a3a4a' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.32, b: 0.36, z0: 3.5, z1: 5.5, color: '#2a3a4a' }))] },
    parkBin(0.92, 0.3),
    // rastrelliera con una bici
    pbBikes(0.56, 0.86, 0.1),
    // palina con la T rossa sul cordolo, all'inizio della fermata
    { box: [0.08, 0.74, 0.11, 0.77], h: 12, z: K, draw() {
      const c = R_C, a = agP(0.095, 0.755, K), b = agP(0.095, 0.755, K + 11);
      enLn(a, b, '#4a4f56', 0.9);
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(b[0], b[1] - 1.2, 2.1, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c8102e'; c.beginPath(); c.arc(b[0], b[1] - 1.2, 1.75, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.fillRect(b[0] - 1, b[1] - 2.2, 2, 0.5); c.fillRect(b[0] - 0.25, b[1] - 2.2, 0.5, 2.1);
      c.fillStyle = '#2a2d33'; c.fillRect(b[0] - 1.1, b[1] + 1.6, 2.2, 2.6); c.fillStyle = '#f4f6f8'; for (let k = 0; k < 2; k++) c.fillRect(b[0] - 0.8, b[1] + 2.1 + k * 1, 1.6, 0.35);
    } },
  ]);
}

// ============ Stazione 4x2 ============
// edificio di mattoni chiari con gli spigoli di pietra: corpo centrale più alto con l'orologio, la porta grande ad arco,
// la pensilina di vetro e l'insegna blu; a sinistra la biglietteria, a destra il bar con la tenda e i tavolini;
// marciapiede rialzato con la riga gialla, le lastre, i lampioni, il tabellone delle partenze, i cartelli col nome,
// le panchine, il distributore delle bibite, il carrello dei bagagli, i cestini e le biciclette
function drawTrainStation42(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  // piazzale (09/12, l'utente: "il suolo è fatto male"): lastre di pietra su tutta l'impronta, cordolo scuro sul bordo,
  // fascia di porfido lungo l'edificio, aiuole con i fiori alle due testate e paletti
  groundPoly(c, ax, ay, base, r, [[0, 0], [4, 0], [4, 2], [0, 2]], '#d3cdbf');
  if (DETAIL) {
    for (let k = 1; k < 16; k++) groundLine(c, ax, ay, base, r, [[k / 4, 0.03], [k / 4, 1.0]], '#c0baac', 0.4);
    for (const v of [0.25, 0.5, 0.75]) groundLine(c, ax, ay, base, r, [[0.03, v], [3.97, v]], '#c0baac', 0.4);
    groundPoly(c, ax, ay, base, r, [[0.14, 0.08], [3.86, 0.08], [3.86, 0.98], [0.14, 0.98]], '#a89a88');   // porfido sotto l'edificio
    groundLine(c, ax, ay, base, r, [[0.02, 0.02], [3.98, 0.02], [3.98, 1.98], [0.02, 1.98]], '#8f887a', 1, true);   // cordolo
    for (const [u0, u1] of [[0.04, 0.17], [3.83, 3.96]]) {
      groundPoly(c, ax, ay, base, r, [[u0, 0.08], [u1, 0.08], [u1, 0.92], [u0, 0.92]], '#5f8f3e', '#8f887a');
      flowerStrip(c, ax, ay, base, r, u0 + 0.02, 0.14, u1 - 0.02, 0.86, ax * 7 + u0 * 13);
    }
  }
  const wall = { l: '#ecdcb8', r: '#cfbc96', t: '#8a5a3a' }, Z = 2.4;
  const roof = rh => ({ rh, back: '#6a3a26', roof: '#9a5a3a', gable: wall.l });
  const W = (f, list, z0, z1, w = 0.16) => SVW(f, list, z0, z1, w, '#ffffff');
  const quoin = (f, a, b, h) => [a, b - 0.05].flatMap(t => { const out = []; for (let z = 0; z < h - 1; z += 3) out.push({ face: f, a: t, b: t + 0.05, z0: z, z1: z + 1.8, color: '#f6efe0' }); return out; });
  const CB = [1.3, 0.12, 2.7, 0.95], LB = [0.2, 0.18, 1.3, 0.92], RB2 = [2.7, 0.18, 3.8, 0.92];
  const lamp = u => ({ box: [u - 0.02, 1.6, u + 0.02, 1.64], h: 12, z: Z, draw() {
    const c = R_C, a = agP(u, 1.62, Z), b = agP(u, 1.62, Z + 11);
    enLn(a, b, '#2f4a3a', 0.9); c.fillStyle = '#2f4a3a'; c.fillRect(a[0] - 0.9, a[1] - 1.2, 1.8, 1.2);
    c.fillStyle = '#fff1b0'; c.beginPath(); c.arc(b[0] - 1.6, b[1] + 0.6, 1, 0, Math.PI * 2); c.arc(b[0] + 1.6, b[1] + 0.6, 1, 0, Math.PI * 2); c.fill();
    enLn([b[0] - 2, b[1] - 0.4], [b[0] + 2, b[1] - 0.4], '#2f4a3a', 0.6);
  } });
  drawParts2(c, ax, ay, base, r, [
    // marciapiede rialzato: lastre, bordo bianco, riga gialla e fascia tattile
    { box: [0.03, 1.0, 3.97, 1.98], h: Z, col: TR_PAVE, after() {
      if (!DETAIL) return;
      for (let k = 1; k < 16; k++) enLn(agP(k / 4, 1.0, Z), agP(k / 4, 1.98, Z), '#bdb7ab', 0.35);
      for (const v of [1.25, 1.5]) enLn(agP(0.03, v, Z), agP(3.97, v, Z), '#bdb7ab', 0.35);
      sbFill(R_C, [agP(0.03, 1.8, Z), agP(3.97, 1.8, Z), agP(3.97, 1.86, Z), agP(0.03, 1.86, Z)], '#f2c230');
      enLn(agP(0.03, 1.97, Z), agP(3.97, 1.97, Z), '#ffffff', 0.9);
    } },
    // corpo centrale con l'orologio, la porta ad arco, l'insegna e la pensilina
    { group: [
      { box: CB, h: 22, col: wall, roof: roof(7), doors: [
        hDoor('+v', 1.84, 2.16, 10, '#5a3d2b', { lamp: false }), ...W('+v', [1.42, 2.42], 3, 9), ...W('+v', [1.47, 1.84, 2.21], 14, 19),
        hDoor('-v', 1.86, 2.14, 9, '#5a3d2b'), ...W('-v', [1.42, 2.42], 3, 9), ...W('-v', [1.47, 1.84, 2.21], 14, 19),
        ...W('+u', [0.3, 0.6], 4, 9), ...W('-u', [0.3, 0.6], 4, 9), ...W('+u', [0.3, 0.6], 14, 19), ...W('-u', [0.3, 0.6], 14, 19),
        ...['+v', '-v'].map(f => ({ face: f, a: 1.3, b: 2.7, z0: 11.5, z1: 12.5, color: '#f6efe0' })), ...['+u', '-u'].map(f => ({ face: f, a: 0.12, b: 0.95, z0: 11.5, z1: 12.5, color: '#f6efe0' })),
        ...quoin('+v', 1.3, 2.7, 22), ...quoin('-v', 1.3, 2.7, 22), ...quoin('+u', 0.12, 0.95, 22), ...quoin('-u', 0.12, 0.95, 22),
      ], after() {
        if (!DETAIL) return;
        pbClock(2.0, 0.95, 25.5, 0.14, 2.4);
        if (sbSeen('+v')) {   // arco sopra la porta e insegna blu
          R_C.strokeStyle = '#f6efe0'; R_C.lineWidth = 0.9; R_C.beginPath();
          for (let k = 0; k <= 10; k++) { const t = k / 10 * Math.PI, p = agP(2 - Math.cos(t) * 0.17, 0.951, 10 + Math.sin(t) * 1.8); k ? R_C.lineTo(p[0], p[1]) : R_C.moveTo(p[0], p[1]); } R_C.stroke();
        }
      } },
    ] },
    // insegna e pensilina di vetro sopra la porta (fuori dal corpo, sul marciapiede: un gruppo a parte, così il corpo resta intero)
    { group: [
      { box: [1.6, 0.95, 2.4, 0.99], h: 2.2, z: 12.6, col: { l: '#2f4f7a', r: '#24405f', t: '#3a5f8f', plain: true }, after() {
        if (DETAIL && sbSeen('+v')) trText('+v', [1.6, 0.95, 2.4, 0.99], 1.66, 2.34, 13.7, 1.1, 8, '#ffffff');
      } },
      { box: [1.75, 0.99, 2.25, 1.3], h: 0.7, z: 10.8, col: TR_GLASS, after() { if (DETAIL) enLn(agP(1.75, 1.3, 11.5), agP(2.25, 1.3, 11.5), '#5a5f67', 0.6); } },
      { box: [1.78, 1.26, 1.8, 1.28], h: 8.4, z: Z, col: TR_STEEL }, { box: [2.2, 1.26, 2.22, 1.28], h: 8.4, z: Z, col: TR_STEEL },
    ] },
    // ala sinistra: biglietteria
    { box: LB, h: 14, col: wall, roof: roof(5), chimney: { box: [0.45, 0.4, 0.55, 0.5], over: 3, col: { l: '#a8503a', r: '#86402e', t: '#5a5e66' } }, doors: [
      hDoor('+v', 0.95, 1.12, 9, '#2f4f7a'), ...W('+v', [0.3, 0.6], 4, 10), { face: '+v', a: 0.25, b: 0.85, z0: 11, z1: 12.6, color: '#2f4f7a' },
      ...W('-v', [0.35, 0.65, 0.95], 4, 10), ...W('-u', [0.3, 0.6], 4, 10), ...W('+u', [0.3, 0.6], 4, 10),
      ...quoin('+v', 0.2, 1.3, 14), ...quoin('-v', 0.2, 1.3, 14),
    ], after() { if (DETAIL && sbSeen('+v')) trText('+v', LB, 0.3, 0.8, 11.8, 0.9, 7, '#ffffff'); } },
    // ala destra: bar con la tenda a righe
    { box: RB2, h: 14, col: wall, roof: roof(5), doors: [
      hDoor('+v', 2.85, 3.0, 9, '#8a3a2a'), { face: '+v', a: 3.08, b: 3.65, z0: 2, z1: 9, color: '#9fd3e8' },
      ...W('-v', [2.85, 3.15, 3.45], 4, 10), ...W('+u', [0.3, 0.6], 4, 10), ...W('-u', [0.3, 0.6], 4, 10),
      ...quoin('+v', 2.7, 3.8, 14), ...quoin('-v', 2.7, 3.8, 14),
    ], after() {
      if (!DETAIL || !sbSeen('+v')) return;
      for (let k = 0; k < 8; k++) sbFill(R_C, [agP(3.05 + k * 0.08, 0.92, 10.5), agP(3.13 + k * 0.08, 0.92, 10.5), agP(3.13 + k * 0.08, 1.1, 8.6), agP(3.05 + k * 0.08, 1.1, 8.6)], k % 2 ? '#ffffff' : '#c8302a');
      trText('+v', RB2, 3.1, 3.6, 11.8, 0.9, 3, '#8a3a2a');
    } },
    // cose sul marciapiede
    ...[0.5, 1.5, 2.5, 3.5].map(lamp),
    bench(0.95, 1.35, true, Z), bench(2.65, 1.35, true, Z),   // sul marciapiede rialzato (a quota 0 l'ordine dei pezzi si incastrava)
    { group: [   // tabellone delle partenze su due pali
      { box: [1.08, 1.55, 1.1, 1.57], h: 7, z: Z, col: TR_STEEL }, { box: [1.4, 1.55, 1.42, 1.57], h: 7, z: Z, col: TR_STEEL },
      { box: [1.04, 1.53, 1.46, 1.59], h: 3.6, z: Z + 7, col: { l: '#2a2d33', r: '#1e2126', t: '#3a3e45', plain: true }, after() {
        if (!DETAIL) return; const f = sbSeen('+v') ? '+v' : '-v', B = [1.04, 1.53, 1.46, 1.59];
        for (let k = 0; k < 3; k++) { trText(f, B, 1.07, 1.25, Z + 10 - k * 1.05, 0.55, 4, '#ffb020'); trText(f, B, 1.3, 1.43, Z + 10 - k * 1.05, 0.55, 2, k ? '#ffb020' : '#7aff8a'); }
      } },
    ] },
    ...[0.2, 3.8].map(u => ({ group: [   // cartelli blu col nome della stazione
      // più bassi (09/12): con l'edificio davanti il cartello dietro spuntava sopra il tetto e sembrava appoggiato lì
      { box: [u - 0.15, 1.9, u - 0.13, 1.92], h: 5, z: Z, col: TR_STEEL }, { box: [u + 0.13, 1.9, u + 0.15, 1.92], h: 5, z: Z, col: TR_STEEL },
      { box: [u - 0.17, 1.89, u + 0.17, 1.93], h: 2.4, z: Z + 4, col: { l: '#2f55b0', r: '#24448e', t: '#3f6fd9', plain: true }, after() {
        if (!DETAIL) return; const f = sbSeen('+v') ? '+v' : '-v'; trRect(f, [u - 0.17, 1.89, u + 0.17, 1.93], u - 0.16, u + 0.16, Z + 4.2, Z + 6.2, '#2f55b0'); trText(f, [u - 0.17, 1.89, u + 0.17, 1.93], u - 0.13, u + 0.13, Z + 5.2, 1, 6, '#ffffff');
      } },
    ] })),
    { box: [3.25, 1.05, 3.4, 1.15], h: 7, z: Z, col: { l: '#d8443a', r: '#a3352d', t: '#f06a5e', plain: true }, doors: [   // distributore delle bibite
      ...['+v', '-v'].map(f => ({ face: f, a: 3.27, b: 3.38, z0: 2.5, z1: 6, color: '#9fd3e8' }))] },
    ...[[3.12, 1.3], [3.55, 1.3]].map(([u, v]) => ({ group: [   // tavolini del bar con l'ombrellone
      { box: [u - 0.06, v - 0.06, u + 0.06, v + 0.06], h: 2.8, z: Z, cyl: true, col: { l: '#f4f6f8', r: '#d5dbe2', t: '#ffffff' } },
      { box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h: 6, z: Z + 2.8, draw() {
        const c = R_C, t = agP(u, v, Z + 9), k = [0, 1, 2, 3, 4, 5].map(i => { const a = i / 6 * Math.PI * 2; return agP(u + Math.cos(a) * 0.12, v + Math.sin(a) * 0.12, Z + 7.5); });
        enLn(agP(u, v, Z + 2.8), t, '#8a9098', 0.4);
        k.forEach((p, i) => sbFill(c, [p, k[(i + 1) % 6], t], i % 2 ? '#ffffff' : '#c8302a'));
      } },
    ] })),
    { box: [0.45, 1.25, 0.7, 1.4], h: 4.5, z: Z, draw() {   // carrello dei bagagli con le valigie
      const c = R_C;
      sbFill(c, [agP(0.45, 1.25, Z + 1.2), agP(0.7, 1.25, Z + 1.2), agP(0.7, 1.4, Z + 1.2), agP(0.45, 1.4, Z + 1.2)], '#6a7078');
      for (const [u, col, h] of [[0.5, '#8a3a2a', 2.2], [0.58, '#2f55b0', 3], [0.66, '#3f8a4a', 1.8]]) {
        const a = agP(u - 0.035, 1.3, Z + 1.2), b = agP(u + 0.035, 1.3, Z + 1.2); c.fillStyle = col; c.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]) - h, Math.abs(b[0] - a[0]) + 1.5, h + 1);
      }
      for (const u of [0.48, 0.67]) { const p = agP(u, 1.4, Z + 0.5); c.fillStyle = '#2a2a30'; c.beginPath(); c.arc(p[0], p[1], 0.6, 0, Math.PI * 2); c.fill(); }
    } },
    parkBin(1.62, 1.12, Z), parkBin(3.0, 1.12, Z),
    pbBikes(0.15, 0.6, 0.06),
  ]);
}

// ============ Deposito dei treni 3x3 ============
// rimessa di mattoni con le lesene, le finestre ad arco, il lanternino sul colmo e i camini che fumano; un portone
// aperto con la locomotiva e uno chiuso di legno con le croci; serbatoio dell'acqua con la scaletta e il braccio;
// cisterna del gasolio, fusti, cataste di traversine, segnale rosso e verde all'uscita, leva dello scambio,
// ufficio con le finestre vere e il condizionatore
function drawTrainDepot3(c, ax, ay, base, r, cars) {
  agSet(c, ax, ay, base, r);
  groundPoly(c, ax, ay, base, r, [[0.05, 0.05], [2.95, 0.05], [2.95, 2.95], [0.05, 2.95]], '#9a9488');
  if (DETAIL) for (let k = 0; k < 80; k++) { const q = agP(0.1 + 2.8 * hash(k, 3, 61), 0.1 + 2.8 * hash(k, 7, 63), 0); c.fillStyle = k % 3 ? '#8a8478' : '#b0aa9e'; c.fillRect(q[0] - 0.5, q[1] - 0.3, 1, 0.6); }
  const track = (pts) => { for (const w of [-0.12, 0.12]) groundLine(c, ax, ay, base, r, pts.map(([u, v]) => [u + w, v]), '#c3c8ce', 1); };
  for (const u of [0.9, 1.5]) groundRect(c, ax, ay, base, [u - 0.22, 1.2, u + 0.22, 2.95], r, '#86807a');
  for (let v = 1.5; v < 3; v += 0.2) for (const u of [0.9, 1.5]) groundLine(c, ax, ay, base, r, [[u - 0.2, v], [u + 0.2, v]], '#6b4a2e', 1.8);
  track([[0.9, 1.2], [0.9, 2.2], [1.5, 2.8], [1.5, 3]]); track([[1.5, 1.2], [1.5, 3]]);
  const brick = { l: '#a8503a', r: '#86402e', t: '#5a5e66' }, stone = '#efe4c4';
  const SB = [0.45, 0.1, 1.95, 1.2];
  const pil = (f, list, h) => list.map(a => ({ face: f, a, b: a + 0.05, z0: 0, z1: h, color: '#96452f' }));
  const arcWin = (f, list) => list.flatMap(a => [{ face: f, a, b: a + 0.14, z0: 5, z1: 11, color: '#9fd3e8', paint(cc, P, q) {
    sbFill(cc, q, '#9fd3e8'); aline(cc, P(0.5, 0), P(0.5, 1), stone, 1, 0.5); for (const z of [0.33, 0.66]) aline(cc, P(0, z), P(1, z), stone, 1, 0.4);
    aline(cc, P(0.1, 0.2), P(0.35, 0.7), '#ffffff', 0.6, 0.5);
  } }, { face: f, a: a - 0.015, b: a + 0.155, z0: 11, z1: 12.2, color: stone }]);
  drawParts2(c, ax, ay, base, r, [
    // rimessa + lanternino sul colmo + camini (un gruppo: le cose sul tetto vengono dopo il corpo)
    { group: [
      { box: SB, h: 18, col: brick, roof: { rh: 6, back: '#4a4f56', roof: '#5f646b', gable: brick.l }, doors: [
        { face: '+v', a: 0.66, b: 1.14, z1: 13, color: '#1e1e22' },
        { face: '+v', a: 1.26, b: 1.74, z1: 13, color: '#6b4424', paint(cc, P, q) {   // portone di legno a due ante con le croci
          sbFill(cc, q, '#7a4f2a'); for (let k = 1; k < 8; k++) aline(cc, P(k / 8, 0), P(k / 8, 1), '#5a3a1e', 1, 0.35);
          aline(cc, P(0.5, 0), P(0.5, 1), '#3a2614', 1, 0.7);
          for (const [a, b] of [[0, 0.5], [0.5, 1]]) { aline(cc, P(a, 0.05), P(b, 0.5), '#5a3a1e', 1, 0.6); aline(cc, P(a, 0.5), P(b, 0.95), '#5a3a1e', 1, 0.6); aline(cc, P(a, 0.5), P(b, 0.5), '#5a3a1e', 1, 0.6); }
          const h = P(0.47, 0.45); cc.fillStyle = '#2a2a30'; cc.fillRect(h[0] - 0.3, h[1] - 0.6, 0.6, 1.2);
        } },
        ...pil('+v', [0.45, 1.175, 1.9], 18), ...pil('-v', [0.45, 0.95, 1.425, 1.9], 18),
        ...arcWin('+u', [0.3, 0.6, 0.9]), ...arcWin('-u', [0.3, 0.6, 0.9]), ...arcWin('-v', [0.6, 1.1, 1.6]),
        ...['+v', '-v'].map(f => ({ face: f, a: 0.45, b: 1.95, z0: 15, z1: 15.8, color: stone })),
      ], after() {
        if (!DETAIL || !sbSeen('+v')) return;
        for (const a of [0.9, 1.5]) { R_C.strokeStyle = stone; R_C.lineWidth = 0.9; R_C.beginPath(); for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI, p = agP(a - Math.cos(t) * 0.25, 1.201, 13 + Math.sin(t) * 1.8); k ? R_C.lineTo(p[0], p[1]) : R_C.moveTo(p[0], p[1]); } R_C.stroke(); }
        trRect('+v', SB, 0.65, 1.75, 16.2, 17.6, stone); trText('+v', SB, 0.75, 1.65, 16.9, 0.9, 8, '#5a3a2a');
      } },
      { box: [0.7, 0.58, 1.7, 0.72], h: 2.6, z: 23.5, col: { l: '#8a9098', r: '#6a7078', t: '#5f646b', plain: true }, roof: { rh: 1.6, back: '#3a3f46', roof: '#4a4f56', gable: '#6a7078' }, doors: [
        ...['+v', '-v'].map(f => ({ face: f, a: 0.72, b: 1.68, z0: 0.4, z1: 2.2, color: '#2a2d33' }))] },
      { box: [0.6, 0.25, 0.7, 0.35], h: 5, z: 22, col: { l: '#8a3a2a', r: '#6a2a1e', t: '#3a3a40', plain: true }, after(bx, top) { const p = agP(0.65, 0.3, 27); agSmoke(p[0], p[1], 0.8, true); } },
      { box: [1.7, 0.25, 1.8, 0.35], h: 5, z: 22, col: { l: '#8a3a2a', r: '#6a2a1e', t: '#3a3a40', plain: true } },
    ] },
    // locomotiva appena uscita dal portone aperto
    { box: [0.78, 1.22, 1.02, 2.12], h: 12, draw() {
      const p = rotUV(0.9, 1.68, r), dv = rotVec(0, 1, r);
      drawRailcar(c, ax + p[0], ay + p[1], base, DIRS.findIndex(D => D.dx === dv[0] && D.dy === dv[1]), (cars && cars[0]) || 'diesel');
    } },
    // serbatoio dell'acqua: gambe con le crociere, botte con le fasce, tetto a cono, braccio e scaletta
    { group: [
      ...[[2.25, 0.35], [2.65, 0.35], [2.25, 0.75], [2.65, 0.75]].map(([u, v]) => ({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 12, col: { l: '#6b4a2e', r: '#553a22', t: '#7a5a3a', plain: true } })),
      { box: [2.22, 0.32, 2.68, 0.78], h: 12, draw() {
        if (!DETAIL) return;
        for (const [a, b] of [[[2.25, 0.35], [2.65, 0.35]], [[2.25, 0.75], [2.65, 0.75]], [[2.25, 0.35], [2.25, 0.75]], [[2.65, 0.35], [2.65, 0.75]]]) {
          enLn(agP(a[0], a[1], 1), agP(b[0], b[1], 11), '#553a22', 0.5); enLn(agP(a[0], a[1], 11), agP(b[0], b[1], 1), '#553a22', 0.5);
        }
      } },
      { box: [2.15, 0.25, 2.75, 0.85], h: 9, z: 12, cyl: true, col: { l: '#8a6a44', r: '#6a4e30', t: '#4a3a2a', band: [0.2, 0.55, 0.9], bandColor: '#3a3a40' }, after() {
        if (!DETAIL) return;
        const c = R_C, A = agP(2.45, 0.55, 26), ring = [];
        for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; ring.push(agP(2.45 + Math.cos(a) * 0.32, 0.55 + Math.sin(a) * 0.32, 21)); }
        ring.forEach((p, k) => sbFill(c, [p, ring[(k + 1) % 16], A], k < 8 ? '#5a4632' : '#6e5840'));
        const s0 = agP(2.45, 0.86, 15), s1 = agP(2.45, 1.15, 13.5); enLn(s0, s1, '#3a3a40', 1.1); enLn(s1, agP(2.45, 1.15, 11), '#3a3a40', 0.6);   // braccio
        enLn(agP(2.76, 0.6, 0), agP(2.76, 0.6, 21), '#9aa0a8', 0.4); enLn(agP(2.76, 0.68, 0), agP(2.76, 0.68, 21), '#9aa0a8', 0.4);
        for (let z = 1; z < 21; z += 1.5) enLn(agP(2.76, 0.6, z), agP(2.76, 0.68, z), '#9aa0a8', 0.3);
      } },
    ] },
    // ufficio del capo deposito
    { box: [2.2, 1.3, 2.85, 1.85], h: 11, col: { l: '#ecdcb8', r: '#cfbc96', t: '#7d8590', plain: true }, roof: { rh: 3.5, back: '#6a3a26', roof: '#9a5a3a', gable: '#ecdcb8' }, doors: [
      hDoor('+v', 2.3, 2.46, 7.5, '#5a3d2b'), ...SVW('+v', [2.6], 3.5, 8, 0.15), ...SVW('-u', [1.5], 3.5, 8, 0.15), ...SVW('+u', [1.5], 3.5, 8, 0.15), ...SVW('-v', [2.45], 3.5, 8, 0.15),
      hAC('-v', 2.7, 4)] },
    // cisterna del gasolio e fusti
    { box: [2.5, 1.95, 2.85, 2.2], h: 6, cyl: true, col: { l: '#d8dce2', r: '#b4bac2', t: '#eef0f3', band: [0.5], bandColor: '#e0453a' } },
    ...[[2.35, 2.35, '#2f55b0'], [2.47, 2.35, '#d8443a'], [2.41, 2.46, '#3f8a4a']].map(([u, v, col]) => ({ box: [u - 0.05, v - 0.05, u + 0.05, v + 0.05], h: 3.2, cyl: true, col: { l: col, r: shadeC(col, -0.2), t: shadeC(col, 0.1) } })),
    // cataste di traversine
    ...[0, 1, 2].map(k => ({ box: [2.3, 2.6, 2.85, 2.72], h: 1.1, z: k * 1.1, col: { l: '#6b4a2e', r: '#553a22', t: '#7a5a3a', plain: true } })),
    // segnale all'uscita: palo, testa nera con la luce rossa e quella verde
    { box: [1.88, 2.66, 1.92, 2.7], h: 14, draw() {
      const c = R_C, a = agP(1.9, 2.68, 0), b = agP(1.9, 2.68, 12);
      enLn(a, b, '#3a3a40', 0.8); c.fillStyle = '#2a2a30'; c.fillRect(b[0] - 1.3, b[1] - 4.6, 2.6, 4.8);
      animSeen = true; const g = Math.sin(animT * 0.5) > 0;
      c.fillStyle = g ? '#5a1a1a' : '#ff3b30'; c.beginPath(); c.arc(b[0], b[1] - 3.4, 0.8, 0, Math.PI * 2); c.fill();
      c.fillStyle = g ? '#5dff6a' : '#1a4a1a'; c.beginPath(); c.arc(b[0], b[1] - 1.3, 0.8, 0, Math.PI * 2); c.fill();
    } },
    { box: [1.12, 2.5, 1.18, 2.56], h: 3, draw() {   // leva dello scambio
      const c = R_C, a = agP(1.15, 2.53, 0); c.fillStyle = '#3a3a40'; c.fillRect(a[0] - 1, a[1] - 1, 2, 1); enLn([a[0], a[1] - 1], [a[0] + 1.5, a[1] - 4], '#3a3a40', 0.6);
      c.fillStyle = '#ffffff'; c.fillRect(a[0] + 1.1, a[1] - 4.6, 0.9, 0.9);
    } },
    partTree(c, ax, ay, base, 0.25, 2.6, 4), partTree(c, ax, ay, base, 0.22, 0.4, 8),
  ]);
}
