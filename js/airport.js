// ---------- Aeroporto (richiesta dell'utente del 09/12) ----------
// Aeroporto 10x7 con la pista, il piazzale con 4 piazzole, il terminal con 3 porte d'imbarco (pontili), la torre di
// controllo e l'hangar cargo. Gli aerei si comprano nel pannello (passeggeri o cargo) e partono solo quando si mettono
// "in viaggio": spinta indietro dalla piazzola, rullaggio, decollo sulla pista e volo. La destinazione si sceglie nel
// pannello: un altro aeroporto della città (l'aereo vola sopra la mappa con le virate, atterra là, si ferma a una piazzola
// libera, scarica, carica e torna) oppure il giro sopra la città. Non esce MAI dalla mappa (richiesta dell'utente del 10/12).
// Un solo aereo alla volta si muove sulla pista e sul piazzale di un aeroporto (`b._tok`): niente aerei che si scontrano.
//
// Pianta (senza rotazione, il davanti +v è la pista):
//   v 0..1.64  terminal (u 0.4..5.4), torre di controllo (u 5.9..6.7), hangar cargo (u 6.95..9.75)
//   v 1.64..2.4 pontili d'imbarco delle piazzole 1-3 (sul lato -u dell'aereo)
//   v 1.85..4.5 piazzale con le piazzole (muso verso il terminal, a v 1.95)
//   v 4.55..5.15 via di rullaggio (mezzeria a 4.85), raccordi a u 1.1 e u 8.9
//   v 5.43..6.53 pista (mezzeria a 5.98)
// Gli spazi sono misurati sull'apertura alare: un aereo che rulla non passa sopra le code di quelli fermi e sulla pista
// le ali restano dentro l'aeroporto (prima i cartelli delle linee d'attesa, la recinzione e la manica a vento stavano
// sotto le ali e venivano disegnati sopra l'aereo: segnalazione dell'utente del 10/12).
const AIR = {
  W: 10, H: 7, stands: [1.4, 3.6, 5.8, 8.2], gates: 3, noseV: 1.95, taxiV: 4.85, rwV: 5.98, conn: 1.1, exitU: 8.9, lineU: 2.0,
  liftU: 7.0, touchU: 2.6, outU: 46, approachU: -34, cruiseU: 13, cruiseZ: 2.6, appU2: -15,
  taxi: 1.2, push: 0.45, acc: 1.7, vAir: 6, climb: 0.15, glide: 0.12, vApp: 4.6, vTouch: 3.4, brake: 1.3, vCruise: 7.5,
  turn: 12, minLoad: 10, paxRate: 0.0015, maxWait: 400, max: 4, cargoMul: 0.8, freight: 3, legCost: 0.6, holdR: 3, holdMax: 3, patience: 60,
};
// tipi di aereo: L = lunghezza, span = apertura alare, r = raggio della fusoliera (tutto in tile);
// doors = porte sulla fusoliera (tratti in unità del modello, da 0.6 a -0.5 è la parte dritta)
const PLANES = {
  pax:   { name: 'Aereo passeggeri', cost: 20000, cap: 90, ticket: 8, flight: 300, away: 70, L: 1.6, span: 1.6, r: 0.075, zc: 0.12,
           body: '#f2f4f6', belly: '#cfd5dc', livery: '#2a5ca8', wing: '#d6dbe1', engines: 2, windows: true, doors: [[0.58, 0.5], [-0.4, -0.47]] },
  cargo: { name: 'Aereo cargo', cost: 25000, cap: 60, flight: 400, away: 90, L: 1.85, span: 1.8, r: 0.09, zc: 0.135,
           body: '#efefea', belly: '#c6c8c2', livery: '#e2761f', wing: '#d0d3d6', engines: 4, windows: false, doors: [[0.62, 0.42]] },
};
const AIR_RUN = new Map();   // id dell'aereo -> stato in movimento (non salvato: dopo il caricamento gli aerei ripartono dalla piazzola)
const airStandV = type => AIR.noseV + PLANES[type].L / 2;
const airDoorX = (type, i = 0) => { const T = PLANES[type], d = T.doors[i]; return (d[0] + d[1]) / 2 * T.L / 2 / 0.97; };   // centro della porta (modello)
const airDoorV = type => airStandV(type) - airDoorX(type);   // la porta davanti di un aereo fermo alla piazzola
let airFast = false;   // nell'ultimo fotogramma si muoveva un aereo: app.js ridisegna a ogni fotogramma (movimento fluido)

// ---------- percorsi a terra (coordinate dell'aeroporto senza rotazione) ----------
// angoli arrotondati: ogni angolo diventa una curva (Bézier) di raggio `rad`
function airFillet(pts, rad) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], B = pts[i], C = pts[i + 1];
    const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const t = Math.min(rad, l1 / 2, l2 / 2);
    const P1 = [B[0] - (B[0] - A[0]) / l1 * t, B[1] - (B[1] - A[1]) / l1 * t], P2 = [B[0] + (C[0] - B[0]) / l2 * t, B[1] + (C[1] - B[1]) / l2 * t];
    for (let k = 0; k <= 12; k++) { const s = k / 12, a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s; out.push([a * P1[0] + b * B[0] + c * P2[0], a * P1[1] + b * B[1] + c * P2[1]]); }
  }
  out.push(pts[pts.length - 1]);
  const S = [0];
  for (let i = 1; i < out.length; i++) S.push(S[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, S, len: S[S.length - 1] };
}
function airPathAt(path, s) {
  const { pts, S } = path;
  let i = 1; while (i < pts.length - 1 && S[i] < s) i++;
  const a = pts[i - 1], b = pts[i], f = Math.max(0, Math.min(1, (s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1])));
  return { u: a[0] + (b[0] - a[0]) * f, v: a[1] + (b[1] - a[1]) * f, yaw: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
function airLeg(r, pts, rad, vmax, rev) { r.path = airFillet(pts, rad); r.s = 0; r.vmax = vmax; r.rev = !!rev; r.spd = r.spd || 0; }
// avanza sul percorso: accelera piano e frena per fermarsi alla fine; true = arrivato
function airFollow(r, dt) {
  const left = r.path.len - r.s;
  r.spd = Math.min(r.vmax, r.spd + 0.9 * dt, Math.sqrt(2 * 0.9 * Math.max(0, left)) + 0.06);
  r.s = Math.min(r.path.len, r.s + r.spd * dt);
  const p = airPathAt(r.path, r.s);
  r.u = p.u; r.v = p.v; r.yaw = p.yaw + (r.rev ? Math.PI : 0);
  if (r.s >= r.path.len - 1e-4) { r.spd = 0; return true; }
  return false;
}

// ---------- coordinate del mondo (voli da un aeroporto all'altro) ----------
const AIR_LZ = () => STEP / SLOPE_LZ;   // un livello di quota in tile di altezza
function airBase(b) { return game.map[b.ay] && game.map[b.ay][b.ax] ? game.map[b.ay][b.ax].elev : 0; }
// punto dell'aeroporto (u, v senza rotazione) -> tile del mondo
function airToWorld(b, u, v) { const [a, c] = withRotRect(AIR.W, AIR.H, () => rotUV(u, v, b.rot || 0)); return [b.ax + a, b.ay + c]; }
function airDirWorld(b, du, dv) { return rotVec(du, dv, b.rot || 0); }
// tile da fare lungo la pista (sign 1 = verso il decollo, -1 = da dove arriva chi atterra) prima di uscire dalla mappa
function airEdgeDist(b, u, sign) {
  const N = game.map.length, P = airToWorld(b, u, AIR.rwV), h = airDirWorld(b, sign, 0);
  const t = h[0] > 0.5 ? N - P[0] : h[0] < -0.5 ? P[0] : h[1] > 0.5 ? N - P[1] : P[1];
  return Math.max(4, t);
}
// quota in salita e in avvicinamento: sale/scende con la pendenza e si mette in piano a AIR.cruiseZ
function airClimbZ(d) { return d <= 0 ? 0 : airSmin(AIR.climb * d * Math.min(1, d / 1.5 + 0.3), AIR.cruiseZ, 0.35); }
function airGlideZ(left) { return left <= 0 ? 0 : airSmin(AIR.glide * left * Math.min(1, 0.55 + left / 4), AIR.cruiseZ, 0.35); }
// curva del volo: Bézier dal punto di partenza (con la sua direzione) al punto d'inizio dell'avvicinamento
// ---- percorso del volo sopra la mappa (10/12 sera, l'utente: "deve partire dall'aeroporto 1 e arrivare all'aeroporto 2,
// tutto dentro la mappa, come un furgone che fa un viaggio, e virare bene") ----
// Percorsi di Dubins: archi di raggio R e tratti dritti, il più corto tra i 6 tipi (LSL, RSR, LSR, RSL, RLR, LRL), con la
// direzione che non salta mai (virate vere). Si scelgono il tipo e il raggio che restano DENTRO la mappa.
const AIR_TURN = [4.5, 3.5, 2.6];   // raggi di virata provati (tile), dal più largo
const airMod = a => { const t = 2 * Math.PI, m = ((a % t) + t) % t; return m > t - 1e-7 ? 0 : m; };   // quasi 2π = 0 (niente giri interi per errore)
function airDubinsWords(x0, y0, t0, x1, y1, t1, R) {
  const dx = x1 - x0, dy = y1 - y0, D = Math.hypot(dx, dy), d = D / R, th = Math.atan2(dy, dx);
  const a = airMod(t0 - th), b = airMod(t1 - th), sa = Math.sin(a), sb = Math.sin(b), ca = Math.cos(a), cb = Math.cos(b), cab = Math.cos(a - b);
  const out = [];
  let p2, tmp, t, p, q;
  p2 = 2 + d * d - 2 * cab + 2 * d * (sa - sb);
  if (p2 >= 0) { tmp = Math.atan2(cb - ca, d + sa - sb); out.push(['LSL', airMod(-a + tmp), Math.sqrt(p2), airMod(b - tmp)]); }
  p2 = 2 + d * d - 2 * cab + 2 * d * (sb - sa);
  if (p2 >= 0) { tmp = Math.atan2(ca - cb, d - sa + sb); out.push(['RSR', airMod(a - tmp), Math.sqrt(p2), airMod(-b + tmp)]); }
  p2 = -2 + d * d + 2 * cab + 2 * d * (sa + sb);
  if (p2 >= 0) { p = Math.sqrt(p2); tmp = Math.atan2(-ca - cb, d + sa + sb) - Math.atan2(-2, p); out.push(['LSR', airMod(-a + tmp), p, airMod(-airMod(b) + tmp)]); }
  p2 = d * d - 2 + 2 * cab - 2 * d * (sa + sb);
  if (p2 >= 0) { p = Math.sqrt(p2); tmp = Math.atan2(ca + cb, d - sa - sb) - Math.atan2(2, p); out.push(['RSL', airMod(a - tmp), p, airMod(b - tmp)]); }
  tmp = (6 - d * d + 2 * cab + 2 * d * (sa - sb)) / 8;
  if (Math.abs(tmp) <= 1) { p = airMod(2 * Math.PI - Math.acos(tmp)); t = airMod(a - Math.atan2(ca - cb, d - sa + sb) + p / 2); out.push(['RLR', t, p, airMod(a - b - t + p)]); }
  tmp = (6 - d * d + 2 * cab + 2 * d * (-sa + sb)) / 8;
  if (Math.abs(tmp) <= 1) { p = airMod(2 * Math.PI - Math.acos(tmp)); t = airMod(-a - Math.atan2(ca - cb, d + sa - sb) + p / 2); out.push(['LRL', t, p, airMod(b - a - t + p)]); }
  return out;
}
// punti del percorso ogni `step` tile (archi esatti, niente errori che si accumulano)
function airDubinsPts(x, y, th, word, R, step) {
  const pts = [[x, y]];
  for (let k = 0; k < 3; k++) {
    const m = word[0][k], L = word[k + 1] * R, n = Math.max(1, Math.ceil(L / step));
    const x0 = x, y0 = y, t0 = th;
    for (let i = 1; i <= n; i++) {
      const sl = L * i / n;
      if (m === 'S') { x = x0 + Math.cos(t0) * sl; y = y0 + Math.sin(t0) * sl; th = t0; }
      else if (m === 'L') { th = t0 + sl / R; x = x0 + R * (Math.sin(th) - Math.sin(t0)); y = y0 - R * (Math.cos(th) - Math.cos(t0)); }
      else { th = t0 - sl / R; x = x0 - R * (Math.sin(th) - Math.sin(t0)); y = y0 + R * (Math.cos(th) - Math.cos(t0)); }
      const l = pts[pts.length - 1];
      if (Math.hypot(x - l[0], y - l[1]) > 0.02) pts.push([x, y]); else if (k === 2 && i === n) pts[pts.length - 1] = [x, y];   // niente punti doppi (direzione a caso)
    }
  }
  return pts;
}
// quanto del percorso sta fuori dalla mappa (con il margine dell'apertura alare)
function airOutside(pts) {
  const N = game.map.length, m = 1.2;
  let o = 0;
  for (const [x, y] of pts) o += Math.max(0, m - x) + Math.max(0, x - (N - m)) + Math.max(0, m - y) + Math.max(0, y - (N - m));
  return o;
}
// tratto da una posa all'altra: il più corto che resta dentro la mappa (se nessuno ci riesce, quello che esce di meno)
function airLegPts(A, B) {
  let best = null;
  for (const R of AIR_TURN) for (const w of airDubinsWords(A[0], A[1], A[2], B[0], B[1], B[2], R)) {
    const len = (w[1] + w[2] + w[3]) * R, pts = airDubinsPts(A[0], A[1], A[2], w, R, 0.3);
    const score = len + 400 * airOutside(pts) + (R < AIR_TURN[0] ? 2 : 0);   // a parità meglio le virate larghe
    if (!best || score < best.score) best = { score, pts };
  }
  return best ? best.pts : [[A[0], A[1]], [B[0], B[1]]];
}
// poses = [[x, y, direzione], ...]: il percorso passa da tutte, con le virate
function airCruisePath(poses, z0, z1, zc) {
  let pts = [];
  for (let i = 1; i < poses.length; i++) { const leg = airLegPts(poses[i - 1], poses[i]); pts = pts.concat(i > 1 ? leg.slice(1) : leg); }
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = S[S.length - 1];
  // quota: sale come nel decollo, resta in alto, scende come nell'avvicinamento (angoli arrotondati)
  if ((zc - z0) / AIR.climb + (zc - z1) / AIR.glide > L) zc = Math.max(z0, z1, (L + z0 / AIR.climb + z1 / AIR.glide) / (1 / AIR.climb + 1 / AIR.glide));
  return { pts, S, len: L, z0, z1, zc };
}
const airSmin = (a, b, k = 0.05) => { const m = Math.min(a, b); return m - k * Math.log(Math.exp((m - a) / k) + Math.exp((m - b) / k)); };
function airCruiseZ(P, s) {
  const up = P.z0 + AIR.climb * s, down = P.z1 + AIR.glide * (P.len - s);
  return Math.max(Math.min(P.z0, P.z1) - 0.01, airSmin(airSmin(up, P.zc), down));
}
function airCruiseAt(P, s) {
  const p = airPathAt(P, s), z = airCruiseZ(P, s), dz = (airCruiseZ(P, Math.min(P.len, s + 0.2)) - airCruiseZ(P, Math.max(0, s - 0.2))) / 0.4;
  // inclinazione in virata: curvatura media su 2 tile (entra e esce dalla virata piano), l'ala di dentro scende
  const ya = airPathAt(P, Math.max(0, s - 1)).yaw, yb = airPathAt(P, Math.min(P.len, s + 1)).yaw;
  const k = (airMod(yb - ya + Math.PI) - Math.PI) / 2;
  return { u: p.u, v: p.v, z, yaw: p.yaw, pitch: dz > 0 ? Math.atan(dz) : Math.atan(dz) / 3, roll: -Math.max(-0.55, Math.min(0.55, k * 1.9)) };
}

// ---------- simulazione ----------
function airRun(b, p) {
  let r = AIR_RUN.get(p.id);
  if (!r) {
    r = { state: 'parked', t: 2, home: b.id, at: b.id, stand: p.stand, u: AIR.stands[p.stand], v: airStandV(p.type), zt: 0, yaw: -Math.PI / 2, pitch: 0, spd: 0 };
    AIR_RUN.set(p.id, r);
  }
  r.p = p;
  return r;
}
function airportsUpdate(dt) {
  for (const b of game.buildings.values()) if (b.kind === 'airport') airportUpdate(b, dt);
}
// aerei che in questo momento stanno nel disegno di un aeroporto (i suoi e quelli in visita)
function airPlanesAt(b) {
  const out = [];
  for (const p of b.planes || []) { const r = AIR_RUN.get(p.id); if (!r || r.at === b.id) out.push([p, r]); }
  for (const r of AIR_RUN.values()) if (r.at === b.id && r.home !== b.id && r.p) out.push([r.p, r]);
  return out;
}
// piazzola libera per un aereo in visita (le piazzole degli aerei dell'aeroporto restano sempre loro)
function airVisitStand(T, type, pid) {
  const used = new Set((T.planes || []).map(q => q.stand));
  for (const [id, r] of AIR_RUN) if (id !== pid && r.home !== T.id && (r.at === T.id || r.res === T.id) && r.stand != null) used.add(r.stand);
  const order = type === 'cargo' ? [3, 2, 1, 0] : [0, 1, 2];   // i passeggeri solo alle porte d'imbarco
  const s = order.find(i => !used.has(i));
  return s == null ? null : s;
}
// destinazione scelta nel pannello: un altro aeroporto (se non è scelto, il più vicino) oppure 'giro' = giro sopra la
// città e ritorno (anche quando c'è un aeroporto solo). L'aereo non esce mai dalla mappa (null = giro).
function airOthers(b) {
  return [...game.buildings.values()].filter(d => d.kind === 'airport' && d !== b)
    .sort((x, y) => Math.hypot(x.ax - b.ax, x.ay - b.ay) - Math.hypot(y.ax - b.ax, y.ay - b.ay));
}
// percorso dell'aereo (13/12, finestra dell'aeroporto): elenco di destinazioni (id di un aeroporto o 'giro'); a ogni
// partenza da casa va alla prossima (p.ri). Senza percorso vale p.dest come prima.
function airRoute(b, p) {
  return (p.route || []).filter(x => x === 'giro' || (game.buildings.get(x) && game.buildings.get(x).kind === 'airport' && x !== b.id));
}
function airDest(b, p) {
  const R = airRoute(b, p);
  if (R.length) { const x = R[(p.ri || 0) % R.length]; return x === 'giro' ? null : game.buildings.get(x); }
  if (p.dest === 'giro') return null;
  const d = p.dest != null ? game.buildings.get(p.dest) : null;
  if (d && d.kind === 'airport' && d !== b) return d;
  const o = airOthers(b)[0];
  p.dest = o ? o.id : null;
  return o || null;
}
function airportUpdate(b, dt) {
  if (!b.planes) b.planes = [];
  if (!b.outbox) { b.outbox = b.store || {}; b.store = {}; }   // salvataggi del 09/12: la merce dei furgoni stava nel deposito
  const staff = staffOf(b);
  if (staff > 0) b.waiting = Math.min(AIR.maxWait, (b.waiting || 0) + game.population * AIR.paxRate * staff * dt);
  if (b._tok && !airTokOk(b)) b._tok = null;
  for (const p of b.planes) airPlaneUpdate(b, p, airRun(b, p), dt);
}
function airTokOk(b) { const r = AIR_RUN.get(b._tok); return !!r && (r.at === b.id || r.res === b.id); }

function airPlaneUpdate(home, p, r, dt) {
  const T = PLANES[p.type];
  const A = r.at != null ? game.buildings.get(r.at) : null;   // aeroporto in cui si trova (null = in volo sopra la mappa)
  if (r.at != null && (!A || A.kind !== 'airport')) { airLost(r, home); return; }
  switch (r.state) {
    case 'parked': {
      r.t -= dt; r.zt = 0; r.pitch = 0; r.wait = (r.wait || 0) + dt;
      const visiting = A !== home;
      if (!visiting && !p.active) { r.wait = 0; break; }
      if (r.t > 0 || A._tok || staffOf(A) <= 0) break;
      const to = visiting ? home : airDest(home, p);
      const load = p.type === 'pax' ? Math.floor(A.waiting || 0) : sumOf(A.outbox);
      // fuori città si parte solo con un carico; verso un altro aeroporto (e per tornare) dopo un po' si parte lo stesso
      // giro sopra la città: si parte solo quando il volo si ripaga (0.18.0: prima partivano con 10 persone e ci si perdeva)
      const need = to ? AIR.minLoad : p.type === 'pax' ? Math.max(AIR.minLoad, Math.ceil(PLANES.pax.flight / PLANES.pax.ticket) + 5) : Math.max(AIR.minLoad, Math.round(PLANES.cargo.cap / 2));
      if (load < need && !(to && r.wait > AIR.patience)) { r.msg = p.type === 'pax' ? 'pax' : 'cargo'; break; }
      r.msg = null; r.wait = 0;
      airBoard(A, p, T, to);
      if (!visiting && (p.route || []).length) p.ri = ((p.ri || 0) + 1) % 1000;   // la prossima volta la destinazione dopo
      r.to = to ? to.id : A.id; r.giro = !to;   // giro: torna qui
      A._tok = p.id;
      const us = AIR.stands[r.stand];
      airLeg(r, [[us, airStandV(p.type)], [us, AIR.taxiV], [us + 0.7, AIR.taxiV]], 0.7, AIR.push, true);
      r.state = 'push';
      break;
    }
    case 'push':
      if (airFollow(r, dt)) {
        airLeg(r, [[r.u, AIR.taxiV], [AIR.conn, AIR.taxiV], [AIR.conn, AIR.rwV], [AIR.lineU, AIR.rwV]], 0.6, AIR.taxi);
        r.state = 'taxiOut';
      }
      break;
    case 'taxiOut':
      if (airFollow(r, dt)) { r.state = 'roll'; r.spd = 0; r.yaw = 0; }
      break;
    case 'roll':   // corsa di decollo
      r.spd += AIR.acc * dt; r.u += r.spd * dt; r.v = AIR.rwV; r.yaw = 0;
      if (r.u >= AIR.liftU) r.state = 'climb';
      break;
    case 'climb': {
      r.spd = Math.min(AIR.vAir, r.spd + 0.6 * dt); r.u += r.spd * dt;
      const d = r.u - AIR.liftU;
      r.zt = airClimbZ(d);
      r.pitch = Math.atan((airClimbZ(d + 0.1) - airClimbZ(d - 0.1)) / 0.2) * Math.min(1, d / 1.2);
      if (A._tok === p.id && d > 2.5) A._tok = null;   // la pista è libera
      if (r.u >= AIR.W + 0.3) {   // fuori dalla pista: da qui il volo segue il percorso sopra la mappa
        const P0 = airToWorld(A, r.u, r.v), h0 = airDirWorld(A, 1, 0);
        const to = game.buildings.get(r.to) || home;
        airStartCruise(r, P0, h0, r.zt + airBase(A) * AIR_LZ(), to, r.giro);
        p.flights = (p.flights || 0) + 1;
      }
      break;
    }
    case 'cruise': {   // sopra la mappa verso l'altro aeroporto (coordinate del mondo)
      const tgt = r.cruise.len - r.cs < 14 ? AIR.vApp : AIR.vCruise;   // rallenta prima dell'avvicinamento
      r.spd += (tgt - r.spd) * Math.min(1, dt * 0.6);
      r.cs = Math.min(r.cruise.len, r.cs + r.spd * dt);
      const q = airCruiseAt(r.cruise, r.cs);
      r.wu = q.u; r.wv = q.v; r.wz = q.z; r.yaw = q.yaw; r.pitch = q.pitch; r.roll = q.roll;
      if (r.cs >= r.cruise.len - 1e-4) airTryLand(r, home, p, true);
      break;
    }
    case 'hold': {   // giro d'attesa sopra il punto d'inizio dell'avvicinamento
      r.spd += (AIR.vApp - r.spd) * Math.min(1, dt * 0.6);
      const o = r.orb, w = r.spd / o.R;
      o.th += o.dir * w * dt;
      r.wu = o.c[0] + o.R * Math.cos(o.th); r.wv = o.c[1] + o.R * Math.sin(o.th); r.yaw = o.th + o.dir * Math.PI / 2; r.pitch = 0;
      r.roll += (-o.dir * Math.min(0.55, 1.9 / o.R) - r.roll) * Math.min(1, dt * 2);
      if (Math.abs(o.th - o.th0) >= Math.PI * 2) { o.th = o.th0; o.n++; airTryLand(r, home, p, false); }
      break;
    }
    case 'approach': {
      const far = AIR.touchU - r.u > 12;   // da lontano a velocità d'avvicinamento, poi rallenta per toccare
      r.spd += ((far ? AIR.vApp : AIR.vTouch) - r.spd) * Math.min(1, dt * (far ? 0.6 : 0.25));
      r.u += r.spd * dt;
      const left = AIR.touchU - r.u;
      r.zt = airGlideZ(left);   // in piano a quota di crociera, poi la planata; richiamata sulla soglia
      const dz = (airGlideZ(left + 0.1) - airGlideZ(left - 0.1)) / 0.2;   // > 0 = sta scendendo
      r.pitch = left < 3 ? 0.06 * (1 - left / 3) : -0.04 * Math.min(1, dz / AIR.glide);
      if (r.u >= AIR.touchU) { r.zt = 0; r.pitch = 0; r.state = 'landroll'; }
      break;
    }
    case 'landroll':
      r.spd = Math.max(1.0, r.spd - AIR.brake * dt); r.u += r.spd * dt;
      if (r.u >= AIR.exitU - 1.1) {
        const us = AIR.stands[r.stand];
        airLeg(r, [[r.u, AIR.rwV], [AIR.exitU, AIR.rwV], [AIR.exitU, AIR.taxiV], [us, AIR.taxiV], [us, airStandV(p.type)]], 0.7, AIR.taxi);
        r.spd = 1.0; r.state = 'taxiIn';
      }
      break;
    case 'taxiIn':
      if (airFollow(r, dt)) {
        r.state = 'parked'; r.t = AIR.turn; r.yaw = -Math.PI / 2; r.wait = 0; r.res = null;
        if (A._tok === p.id) A._tok = null;
        if (r.giro) { r.giro = false; p.last = 0; } else airUnload(A, p);   // dal giro torna vuoto (venduto alla partenza)
      }
      break;
  }
}
function airStartApproach(r, T, u0, spd) {
  r.at = T.id; r.world = false; r.state = 'approach';
  r.u = u0; r.appU = u0; r.v = AIR.rwV; r.yaw = 0; r.spd = spd; r.zt = airGlideZ(AIR.touchU - u0);
}
// tile di avvicinamento dritto prima della soglia (meno se dietro la pista c'è poco spazio prima del bordo)
function airFinal(T) { return Math.max(3, Math.min(8, airEdgeDist(T, AIR.touchU, -1) - AIR_TURN[0] - 1.5)); }
function airStartCruise(r, P0, h0, z0, T, giro) {
  const F = airFinal(T), P1 = airToWorld(T, AIR.touchU - F, AIR.rwV), h1 = airDirWorld(T, 1, 0);
  const z1 = airGlideZ(F) + airBase(T) * AIR_LZ(), t0 = Math.atan2(h0[1], h0[0]), t1 = Math.atan2(h1[1], h1[0]);
  const poses = [[P0[0], P0[1], t0]];
  if (giro) {   // giro sopra la città: va fino al centro della mappa (al massimo 60 tile), ci gira intorno e torna
    const N = game.map.length, C = [N / 2, N / 2], dx = C[0] - P0[0], dy = C[1] - P0[1], d = Math.hypot(dx, dy) || 1;
    const L = Math.min(60, Math.max(14, d)), W = [P0[0] + dx / d * L, P0[1] + dy / d * L];
    const m = AIR_TURN[0] + 2;
    W[0] = Math.max(m, Math.min(N - m, W[0])); W[1] = Math.max(m, Math.min(N - m, W[1]));
    poses.push([W[0], W[1], Math.atan2(dy, dx) + Math.PI / 2]);   // passa di traverso: il giro è una curva larga
  }
  poses.push([P1[0], P1[1], t1]);
  r.cruise = airCruisePath(poses, z0, z1, Math.max(z0, z1) + AIR.cruiseZ - 0.6);
  r.final = F;
  r.cs = 0; r.to = T.id; r.at = null; r.world = true; r.state = 'cruise'; r.roll = 0;
  r.wu = P0[0]; r.wv = P0[1]; r.wz = z0; r.yaw = t0;   // direzione del mondo già dal primo fotogramma
}
// alla fine del volo: se pista e piazzola sono libere si atterra, altrimenti un giro d'attesa (dopo qualche giro si torna)
function airTryLand(r, home, p, first) {
  const T = game.buildings.get(r.to);
  if (!T || T.kind !== 'airport') { airLost(r, home); return; }
  const stand = T === home ? p.stand : airVisitStand(T, p.type, p.id);
  if (!T._tok && stand != null) {
    T._tok = p.id; r.stand = stand; r.res = T.id;
    airStartApproach(r, T, AIR.touchU - (r.final || airFinal(T)), r.spd); r.roll = 0;
    return;
  }
  if (first) {   // primo giro: cerchio che parte e torna nel punto d'inizio dell'avvicinamento
    // il cerchio va dalla parte con più spazio dentro la mappa
    const h1 = airDirWorld(T, 1, 0), P1 = [r.wu, r.wv], R = AIR.holdR, N = game.map.length;
    const side = sg => { const c = [P1[0] - sg * h1[1] * R, P1[1] + sg * h1[0] * R]; return Math.min(c[0], c[1], N - c[0], N - c[1]); };
    const dir = side(1) >= side(-1) ? 1 : -1, c = [P1[0] - dir * h1[1] * R, P1[1] + dir * h1[0] * R], th0 = Math.atan2(P1[1] - c[1], P1[0] - c[0]);
    r.orb = { c, R, th: th0, th0, n: 0, dir }; r.state = 'hold'; r.wz = r.cruise ? r.cruise.z1 : r.wz; r.roll = r.roll || 0;
    return;
  }
  if (r.orb.n >= AIR.holdMax && T !== home) {   // niente posto: torna a casa
    const h = [Math.cos(r.yaw), Math.sin(r.yaw)];
    airStartCruise(r, [r.wu, r.wv], h, r.wz, home);
  }
}
// l'aeroporto dove stava andando (o dove si trovava) non c'è più: torna a casa
function airLost(r, home) {
  if (!home || !game.buildings.has(home.id)) return;
  let P, h, z;
  if (r.world) { P = [r.wu, r.wv]; h = [Math.cos(r.yaw), Math.sin(r.yaw)]; z = r.wz; }
  else { P = [r.wu ?? home.ax, r.wv ?? home.ay]; h = [1, 0]; z = (r.wz ?? 2) ; }
  r.res = null;
  airStartCruise(r, P, h, Math.max(z, 1.5), home);
}
// imbarco: passeggeri (biglietti) o merce; il volo costa carburante e manutenzione
function airBoard(A, p, T, to) {
  let earn = 0;
  if (p.type === 'pax') {
    const n = Math.min(T.cap, Math.floor(A.waiting || 0));
    A.waiting -= n; p.last = n; p.carried = (p.carried || 0) + n;
    if (typeof taxiNote === 'function') taxiNote(A, n * 0.5);   // una parte di chi parte è arrivata in taxi (taxi.js)
    earn = n * T.ticket;
  } else {
    let room = T.cap; p.last = 0; p.cargo = {};
    const goods = Object.keys(A.outbox || {}).filter(g => GOODS[g] && A.outbox[g] > 0).sort((x, y) => A.outbox[y] - A.outbox[x]);
    for (const g of goods) {
      if (room <= 0) break;
      const q = Math.min(room, A.outbox[g]); addTo(A.outbox, g, -q); room -= q; p.last += q;
      if (to) { addTo(p.cargo, g, q); earn += q * AIR.freight; }   // verso un altro aeroporto: la porta là
      else { earn += Math.round(q * (GOODS[g].price || GOODS[g].value || 2) * AIR.cargoMul); noteSold(g, q); }   // fuori città: venduta
    }
    p.carried = (p.carried || 0) + p.last;
  }
  const net = earn - Math.round(T.flight * (to ? AIR.legCost : 1));
  game.money += net; noteMoney('airport', net);
  p.earned = (p.earned || 0) + net;
}
// arrivato alla piazzola: scendono i passeggeri, la merce va nel deposito dell'aeroporto (i furgoni la portano alle destinazioni)
function airUnload(A, p) {
  if (p.type === 'pax') { A.arrived = (A.arrived || 0) + (p.last || 0); if (typeof taxiNote === 'function') taxiNote(A, p.last || 0); return; }   // chi arriva chiama un taxi (taxi.js)
  A.store = A.store || {};
  for (const [g, q] of Object.entries(p.cargo || {})) {
    if (q <= 0) continue;
    const room = Math.max(0, CAPS.airport.store - sumOf(A.store) - sumOf(A.outbox)), n = Math.min(q, room);
    if (n > 0) addTo(A.store, g, n);
    if (q > n && GOODS[g]) { const e = Math.round((q - n) * (GOODS[g].price || GOODS[g].value || 2)); game.money += e; noteMoney('airport', e); noteSold(g, q - n); }
  }
  p.cargo = {};
}
function airportBuy(b, type) {
  if (!b.planes) b.planes = [];
  if (b.planes.length >= AIR.max) return false;
  const T = PLANES[type];
  if (game.money < T.cost) { toast(TR('Fondi insufficienti')); return false; }
  const used = new Set(b.planes.map(p => p.stand));
  for (const r of AIR_RUN.values()) if (r.home !== b.id && (r.at === b.id || r.res === b.id) && r.stand != null) used.add(r.stand);
  const order = type === 'cargo' ? [3, 2, 1, 0] : [0, 1, 2];
  const stand = order.find(s => !used.has(s));
  if (stand == null) { toast(TR(type === 'pax' ? 'Le porte d\'imbarco sono tutte occupate.' : 'Le piazzole sono tutte occupate.')); return false; }
  game.money -= T.cost;
  b.planeSeq = (b.planeSeq || 0) + 1;
  b.planes.push({ id: b.id + ':' + b.planeSeq, num: b.planeSeq, type, stand, active: false, flights: 0 });
  return true;
}
function airportSell(b, p) {
  const r = AIR_RUN.get(p.id);
  if (r && (r.state !== 'parked' || r.at !== b.id)) return false;
  game.money += Math.round(PLANES[p.type].cost / 2);
  b.planes = b.planes.filter(q => q !== p); AIR_RUN.delete(p.id);
  if (b._tok === p.id) b._tok = null;
  return true;
}
function onAirportRemoved(b) {   // aeroporto demolito: i suoi aerei si vendono a metà prezzo, quelli degli altri tornano a casa
  if (b.kind !== 'airport') return;
  for (const p of b.planes || []) { game.money += Math.round(PLANES[p.type].cost / 2); AIR_RUN.delete(p.id); }
  for (const a of game.buildings.values()) if (a.planes && a !== b) for (const p of a.planes) {   // via dalle destinazioni degli altri aerei
    if (p.dest === b.id) p.dest = null;
    if (p.route && p.route.includes(b.id)) p.route = p.route.filter(id => id !== b.id);
  }
  for (const r of AIR_RUN.values()) {
    const home = game.buildings.get(r.home);
    if (!home || home === b) continue;
    if (r.at === b.id || r.to === b.id || r.res === b.id) {
      if (!r.world && r.at === b.id) {   // era lì: riparte dal suo posto, già in volo
        const P = airToWorld(b, r.u, r.v); r.wu = P[0]; r.wv = P[1]; r.wz = (r.zt || 0) + airBase(b) * AIR_LZ() + 1.2;
        const h = airDirWorld(b, Math.cos(r.yaw), Math.sin(r.yaw)); r.yaw = Math.atan2(h[1], h[0]); r.world = true;
      }
      r.at = null; airLost(r, home);
    }
  }
}
// un aereo si muove nell'aeroporto: niente memoria dell'edificio (si ridisegna a ogni fotogramma)
const AIR_GROUND = new Set(['push', 'taxiOut', 'roll', 'climb', 'approach', 'landroll', 'taxiIn']);
function airportMoving(b) { return airPlanesAt(b).some(([p, r]) => r && AIR_GROUND.has(r.state)); }
function airportSig(b) { return airPlanesAt(b).map(([p, r]) => p.type + (r ? r.stand : p.stand) + (r ? r.state[0] : 'p')).join(','); }
const AIR_STATE = { parked: 'al gate', push: 'spinta indietro', taxiOut: 'in rullaggio', roll: 'decolla', climb: 'decolla', away: 'in volo', inbound: 'in attesa di atterrare',
  approach: 'atterra', landroll: 'atterra', taxiIn: 'in rullaggio', hold: 'in attesa di atterrare' };
function airPlaneText(b, p) {
  const r = AIR_RUN.get(p.id);
  const where = id => { const d = game.buildings.get(id); return d ? buildingName(d) : '?'; };
  if (r && r.state === 'parked' && r.at !== b.id) return TR('{n}: scarica e carica', { n: where(r.at) });
  if (!r || r.state === 'parked') {
    if (!p.active) return TR('fermo al gate');
    if (staffOf(b) <= 0) return TR('al gate: mancano i lavoratori');
    if (r && r.t > 0) return TR(p.type === 'pax' ? 'al gate: imbarco' : 'al gate: carico');
    if (r && r.msg === 'pax') return TR('al gate: aspetta i passeggeri');
    if (r && r.msg === 'cargo') return TR('al gate: aspetta la merce');
    return b._tok && b._tok !== p.id ? TR('al gate: aspetta la pista') : TR('al gate');
  }
  if (r.state === 'away') return TR('in volo (torna tra {s} s)', { s: Math.ceil(r.t) });
  if (r.state === 'cruise') return r.giro ? TR('giro sopra la città') : TR('in volo verso {n}', { n: where(r.to) });
  return TR(AIR_STATE[r.state]);
}

// ---------- disegno dell'aereo: un piccolo motore 3D come le navi ----------
// modello in tile (x avanti, y di lato, z in alto); le facce si vedono se guardano la camera (SHIP_VIEW).
// Ogni pezzo ha un lato (grp: -1 / 0 fusoliera / +1) e un ordine dentro il lato (ord): l'ordine di disegno viene dalla
// forma dell'aereo e non dal centro dei pezzi (10/12, l'utente: "il motore sta sopra l'ala"). Lato lontano (motori,
// ala, piano di coda), poi carrello, fusoliera e deriva, poi lato vicino (motori, ala, piano di coda): i motori stanno
// sotto l'ala e la camera guarda sempre dall'alto, quindi l'ala li copre sempre dove si sovrappongono.
const AIR_MODEL = {};
function airModel(type) {
  if (AIR_MODEL[type]) return AIR_MODEL[type];
  const T = PLANES[type], k = T.L / 1.9, r0 = T.r, zc = T.zc, sx = T.L / 2 / 0.97;
  const parts = [];
  // fusoliera: sezioni dal muso alla coda (x, raggio, quota del centro); le porte hanno le loro sezioni
  const base = [[0.95, 0.006, -0.02], [0.91, 0.03, -0.012], [0.84, 0.06, -0.004], [0.74, 0.08, 0], [0.6, 1, 0], [-0.5, 1, 0], [-0.68, 0.82, 0.012],
    [-0.82, 0.55, 0.03], [-0.92, 0.28, 0.045], [-0.97, 0.1, 0.05]];
  for (const [a, b] of T.doors) base.push([a, 1, 0], [b, 1, 0]);
  base.sort((a, b) => b[0] - a[0]);
  const ST = base.map(([x, f, dz]) => [x * sx, f < 0.1 ? f * r0 / 0.085 : f * r0, zc + dz * k, x]);
  const N = 12, ring = ([x, rr, z]) => { const out = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; out.push([x, Math.cos(a) * rr, z + Math.sin(a) * rr * 1.04]); } return out; };
  const fus = { cen: [0, 0, zc], faces: [], grp: 0, ord: 1 };
  for (let s = 0; s < ST.length - 1; s++) {
    const A = ring(ST[s]), B = ring(ST[s + 1]), xr = (ST[s][3] + ST[s + 1][3]) / 2;   // in unità del modello
    const door = T.doors.findIndex(([a, b]) => xr < a && xr > b);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, sm = Math.sin((i + 0.5) / N * Math.PI * 2), cm = Math.cos((i + 0.5) / N * Math.PI * 2);
      let col = sm < -0.5 ? T.belly : sm < -0.22 ? T.livery : T.body, kind = null;
      if (xr > 0.74 && xr < 0.9 && sm > 0.1 && sm < 0.75) { col = '#26323f'; kind = 'cockpit'; }
      else if (door >= 0 && sm > -0.3 && sm < 0.55 && Math.abs(cm) > 0.6) kind = 'door';
      else if (T.windows && sm > 0.12 && sm < 0.5 && xr > -0.55 && xr < 0.66 && door < 0) kind = 'win';
      fus.faces.push({ pts: [A[i], A[j], B[j], B[i]], col, kind, side: cm < 0 ? -1 : 1, door });
    }
  }
  fus.faces.push({ pts: ring(ST[ST.length - 1]).reverse(), col: T.body });
  parts.push(fus);
  // lastra (ali, piani di coda): pianta a 4 punti [x, y, z] e spessore
  const slab = (P, th, col, extra) => {
    const top = P.map(([x, y, z]) => [x, y, z + th]), faces = [{ pts: top, col }, { pts: P.slice().reverse(), col: shadeC(col, -0.2) }];
    for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; faces.push({ pts: [P[i], P[j], top[j], top[i]], col: shadeC(col, -0.08) }); }
    const cen = P.reduce((a, p) => [a[0] + p[0] / P.length, a[1] + p[1] / P.length, a[2] + p[2] / P.length], [0, 0, th / 2]);
    return Object.assign({ cen, faces }, extra || {});
  };
  const S = T.span / 2, wz = zc - r0 * 0.55, wy = r0 * 0.8, sy0 = r0 * 0.5;   // l'ala parte dal fianco della fusoliera
  for (const sg of [-1, 1]) {
    parts.push(slab([[0.24 * k, sg * wy, wz], [-0.2 * k, sg * wy, wz], [-0.36 * k, sg * S, wz + 0.04 * k], [-0.2 * k, sg * S, wz + 0.04 * k]], 0.016, T.wing, { grp: sg, ord: 1, tip: true }));
    parts.push(slab([[-0.66 * k, sg * sy0, zc + 0.03], [-0.86 * k, sg * sy0, zc + 0.03], [-0.93 * k, sg * 0.34 * k, zc + 0.045], [-0.83 * k, sg * 0.34 * k, zc + 0.045]], 0.01, T.wing, { grp: sg, ord: 2 }));
  }
  // deriva (piano verticale) con il colore della compagnia
  const fin = { cen: [-0.82 * k, 0, zc + 0.2 * k], faces: [], grp: 0, ord: 2 };
  const F = [[-0.58 * k, zc + 0.05], [-0.9 * k, zc + 0.05], [-0.97 * k, zc + 0.38 * k], [-0.82 * k, zc + 0.38 * k]];
  const fl = F.map(([x, z]) => [x, 0.01, z]), fr = F.map(([x, z]) => [x, -0.01, z]);
  fin.faces.push({ pts: fl, col: T.livery, kind: 'fin' }, { pts: fr.slice().reverse(), col: T.livery, kind: 'fin' });
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; fin.faces.push({ pts: [fl[i], fl[j], fr[j], fr[i]], col: shadeC(T.livery, -0.1) }); }
  parts.push(fin);
  // motori sotto le ali (la cima del motore resta sotto l'ala)
  const er = r0 * 0.5;
  const eng = (y, x0, x1, z) => {
    const R = [[x0, er * 0.82], [x0 - 0.03, er], [x1 + 0.04, er * 0.92], [x1, er * 0.6]], part = { cen: [(x0 + x1) / 2, y, z], faces: [], grp: Math.sign(y), ord: 0 };
    const rg = ([x, q]) => { const o = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; o.push([x, y + Math.cos(a) * q, z + Math.sin(a) * q]); } return o; };
    for (let s = 0; s < R.length - 1; s++) { const A = rg(R[s]), B = rg(R[s + 1]); for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; part.faces.push({ pts: [A[i], A[j], B[j], B[i]], col: s === 0 ? T.livery : '#d3d7dc' }); } }
    part.faces.push({ pts: rg(R[0]), col: '#2a2e35', kind: 'intake' }, { pts: rg(R[R.length - 1]).reverse(), col: '#5a5f66' });
    return part;
  };
  const eY = T.engines === 4 ? [0.3, 0.58] : [0.33];
  for (const y of eY) for (const sg of [-1, 1]) parts.push(eng(sg * y * k, (0.28 - y * 0.2) * k, (-0.02 - y * 0.2) * k, wz - er * 1.05));
  // ingombro a terra dei tre gruppi (per l'ordine con gli altri pezzi dell'aeroporto): x avanti, y di lato
  const front = Math.max(0.24 * k, ...eY.map(y => (0.28 - y * 0.2) * k));
  const boxes = { 0: [-T.L / 2, T.L / 2, -r0, r0], 1: [-0.93 * k, front, r0 + 0.002, S], '-1': [-0.93 * k, front, -S, -r0 - 0.002] };
  return (AIR_MODEL[type] = { parts, T, k, boxes, wz });
}
// trasformazione modello -> mondo: pose = { u, v, zt, yaw, pitch } (aeroporto senza rotazione, o mondo con SB_R = 0)
function airXf(pose) {
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw), cp = Math.cos(pose.pitch || 0), sp = Math.sin(pose.pitch || 0);
  const cr = Math.cos(pose.roll || 0), sr = Math.sin(pose.roll || 0);   // inclinazione in virata (attorno all'asse della fusoliera)
  return ([x, y0, z0]) => {
    const y = y0 * cr - z0 * sr, z = y0 * sr + z0 * cr;
    const x1 = x * cp - z * sp, z1 = x * sp + z * cp;
    const lu = pose.u + x1 * cy - y * sy, lv = pose.v + x1 * sy + y * cy;
    const [a, b] = rotUV(lu, lv, SB_R);
    return [a, b, (pose.zt || 0) + z1];
  };
}
// ombra a terra (sotto l'aereo, più chiara e spostata quando vola): si disegna con il suolo dell'aeroporto
function drawPlaneShadow(c, type, pose) {
  const T = PLANES[type], k = T.L / 1.9, cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  const al = Math.max(0.05, 0.2 - (pose.zt || 0) * 0.03), sh = (pose.zt || 0) * 0.5;
  const G = ([x, y]) => { const lu = pose.u + x * cy - y * sy + sh, lv = pose.v + x * sy + y * cy + sh; const [a, b] = rotUV(lu, lv, SB_R); return iso(SB_X, SB_Y, a, b, SB_B); };
  c.fillStyle = `rgba(0,0,0,${al.toFixed(3)})`;
  const L2 = T.L / 2, R = T.r, Sp = T.span / 2;
  for (const poly2 of [[[L2, 0], [L2 * 0.8, R], [-L2 * 0.9, R * 0.6], [-L2, 0], [-L2 * 0.9, -R * 0.6], [L2 * 0.8, -R]],
    [[0.24 * k, 0.05], [-0.36 * k, Sp], [-0.2 * k, Sp], [-0.2 * k, 0.05]], [[0.24 * k, -0.05], [-0.36 * k, -Sp], [-0.2 * k, -Sp], [-0.2 * k, -0.05]],
    [[-0.66 * k, 0], [-0.93 * k, 0.34 * k], [-0.83 * k, 0.34 * k], [-0.86 * k, 0], [-0.83 * k, -0.34 * k], [-0.93 * k, -0.34 * k]]]) {
    const q = poly2.map(G); c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
  }
}
// opt.only = -1 / 0 / 1 disegna un solo gruppo (aereo diviso in tre pezzi nell'ordine dell'aeroporto);
// opt.open = lato con la porta aperta (pontile); opt.lights = luci di navigazione
function drawPlane(c, type, pose, opt = {}) {
  const M = airModel(type), T = M.T, k = M.k, W = airXf(pose);
  const S = w => iso(SB_X, SB_Y, w[0], w[1], SB_B + w[2] * SLOPE_LZ / STEP);
  const V = SHIP_VIEW, dot = w => w[0] * V[0] + w[1] * V[1] + w[2] * V[2];
  const fill = (pts, col, edge) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    if (edge && DETAIL) { c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 0.3; c.stroke(); } };
  const o = W([0, 0, 0]), yw = W([0, 1, 0]);
  const near = (yw[0] - o[0]) * V[0] + (yw[1] - o[1]) * V[1] + (yw[2] - o[2]) * V[2] >= 0 ? 1 : -1;
  const groups = opt.only != null ? [opt.only] : [-near, 0, near];
  const blink = Math.sin(animT * 7 + (opt.seed || 0)) > 0.55;
  if (opt.lights && DETAIL) animSeen = true;
  const light = (pt, col) => {
    if (!opt.lights || !DETAIL || (col === '#ffffff' && !blink)) return;
    const s = S(W(pt));
    c.fillStyle = col; c.beginPath(); c.arc(s[0], s[1], 0.9, 0, Math.PI * 2); c.fill();
    if (blink) { c.fillStyle = col === '#ffffff' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.18)'; c.beginPath(); c.arc(s[0], s[1], 2.4, 0, Math.PI * 2); c.fill(); }
  };
  for (const g of groups) {
    if (g === 0 && (pose.zt || 0) < 0.35) {   // carrello: ruote sotto il muso e sotto la fusoliera (si ritira dopo il decollo)
      for (const [x, y] of [[0.7 * k, 0], [-0.04 * k, T.r * 0.6], [-0.04 * k, -T.r * 0.6]]) {
        const top = S(W([x, y, T.zc - T.r * 0.7])), bot = S(W([x, y, 0.012]));
        c.strokeStyle = '#6a6f76'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(...top); c.lineTo(...bot); c.stroke();
        c.fillStyle = '#23262b'; c.beginPath(); c.ellipse(bot[0], bot[1], 1.1, 0.8, 0, 0, Math.PI * 2); c.fill();
      }
    }
    const list = M.parts.filter(p => p.grp === g).map(p => ({ p, d: dot(W(p.cen)) })).sort((a, b) => a.p.ord - b.p.ord || a.d - b.d);
    for (const { p } of list) {
      const cw = W(p.cen), faces = [];
      for (const f of p.faces) {
        const w = f.pts.map(W);
        let nx = 0, ny = 0, nz = 0, gx = 0, gy = 0, gz = 0;
        for (let i = 0; i < w.length; i++) { const a = w[i], b = w[(i + 1) % w.length];
          nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); gx += a[0]; gy += a[1]; gz += a[2]; }
        const l = Math.hypot(nx, ny, nz) || 1; let n = [nx / l, ny / l, nz / l];
        const gc = [gx / w.length, gy / w.length, gz / w.length];
        if (n[0] * (gc[0] - cw[0]) + n[1] * (gc[1] - cw[1]) + n[2] * (gc[2] - cw[2]) < 0) n = n.map(x => -x);
        if (dot(n) <= 0.005) continue;
        faces.push({ f, w, n, d: dot(gc) });
      }
      faces.sort((a, b) => a.d - b.d);
      for (const { f, w, n } of faces) {
        const q = w.map(S);
        const open = f.kind === 'door' && f.door === 0 && opt.open === f.side;
        fill(q, open ? '#2b3440' : shadeC(f.col, -0.12 + 0.12 * n[1] - 0.16 * n[0] + 0.16 * n[2]), f.kind !== 'win' && f.kind !== 'cockpit' && f.kind !== 'door');
        if (!DETAIL) continue;
        const P = (s, t) => { const a = [q[0][0] + (q[1][0] - q[0][0]) * s, q[0][1] + (q[1][1] - q[0][1]) * s], b = [q[3][0] + (q[2][0] - q[3][0]) * s, q[3][1] + (q[2][1] - q[3][1]) * s]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
        if (f.kind === 'win' && FINE) {   // finestrini: una fila di puntini scuri lungo la fusoliera
          const len = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), cnt = Math.max(1, Math.round(len / 1.6));
          for (let i = 0; i < cnt; i++) { const t0 = (i + 0.3) / cnt, t1 = (i + 0.7) / cnt; fill([P(0.25, t0), P(0.75, t0), P(0.75, t1), P(0.25, t1)], '#34465a'); }
        } else if (f.kind === 'door' && !open && FINE) {   // porta: contorno sottile sulla fiancata (si vede da dove si entra)
          c.strokeStyle = shadeC(T.body, -0.4); c.lineWidth = 0.4;
          c.beginPath(); c.moveTo(...q[0]); c.lineTo(...q[3]); c.moveTo(...q[1]); c.lineTo(...q[2]); c.stroke();
        } else if (f.kind === 'cockpit') fill([P(0.15, 0.25), P(0.85, 0.25), P(0.85, 0.75), P(0.15, 0.75)], 'rgba(140,190,225,0.55)');
        else if (f.kind === 'fin') {   // marchio sulla deriva: una striscia chiara in diagonale
          fill([P(0.15, 0.35), P(0.55, 0.35), P(0.85, 0.75), P(0.45, 0.75)], type === 'pax' ? '#f4f6f8' : '#fff1dc');
          fill([P(0.25, 0.48), P(0.5, 0.48), P(0.66, 0.66), P(0.41, 0.66)], type === 'pax' ? '#f2c230' : '#3b3f46');
        }
      }
    }
    // luci di navigazione: rossa e verde alle punte delle ali, bianca che lampeggia sulla coda
    // +y è la destra dell'aereo (verde), -y la sinistra (rossa), come sugli aerei veri
    if (g === 1) light([-0.28 * k, T.span / 2, M.wz + 0.04 * k + 0.02], '#4dff7a');
    if (g === -1) light([-0.28 * k, -T.span / 2, M.wz + 0.04 * k + 0.02], '#ff4b3e');
    if (g === 0) light([-0.97 * k, 0, T.zc + 0.39 * k], '#ffffff');
  }
}
// riquadro a terra di un aereo (coordinate dell'aeroporto): per l'ordine con gli altri pezzi
function airGroundBox(type, pose, mb) {   // mb = [x0, x1, y0, y1] nel modello
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw), us = [], vs = [];
  for (const x of [mb[0], mb[1]]) for (const y of [mb[2], mb[3]]) { us.push(pose.u + x * cy - y * sy); vs.push(pose.v + x * sy + y * cy); }
  return [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)];
}
function airPose(b, p, r) {
  if (!r || r.state === 'parked') { const st = r ? r.stand : p.stand; return { u: AIR.stands[st], v: airStandV(p.type), zt: 0, yaw: -Math.PI / 2, pitch: 0, parked: true, stand: st }; }
  if (r.world || r.state === 'away' || r.state === 'inbound') return null;
  return { u: r.u, v: r.v, zt: r.zt || 0, yaw: r.yaw, pitch: r.pitch || 0, moving: true };
}
const airInside = pose => pose.u > 0.2 && pose.u < AIR.W - 0.2 && (pose.zt || 0) < 1.2;
// parti dell'aereo per drawParts2: diritto (fermo o in rettilineo lungo u o v) = tre pezzi con i loro riquadri,
// così pontili, carrelli e aerei vicini si ordinano bene; in curva un pezzo solo (lontano da tutto il resto)
function airPlaneParts(c, p, pose, open) {
  const M = airModel(p.type), T = M.T, zpx = (pose.zt || 0) * SLOPE_LZ, lights = !!pose.moving;
  const straight = Math.abs(Math.sin(2 * pose.yaw)) < 0.02;
  if (!straight) {
    const bx = airGroundBox(p.type, pose, [-T.L / 2, T.L / 2, -T.span / 2, T.span / 2]);
    return [{ box: bx, z: zpx, h: (T.zc + 0.4 * M.k) * SLOPE_LZ, draw: () => drawPlane(c, p.type, pose, { lights, seed: p.num }) }];
  }
  return [-1, 0, 1].map(g => ({ box: airGroundBox(p.type, pose, M.boxes[g]), z: zpx, h: (g ? T.zc + 0.1 : T.zc + 0.4 * M.k) * SLOPE_LZ,
    draw: () => drawPlane(c, p.type, pose, { only: g, lights, seed: p.num, open }) }));
}
// aerei sopra la città: dopo tutti i tile (render.js). Quelli fuori dall'aeroporto (decollo, avvicinamento) e quelli in
// volo da un aeroporto all'altro; da lontano (zoom < 1) tutti, perché la vista da lontano tiene i tile in memoria
function drawAirTraffic(c) {
  const far = zoomLevel() < 1, list = [];
  for (const b of game.buildings.values()) {
    if (b.kind !== 'airport') continue;
    for (const [p, r] of airPlanesAt(b)) {
      const pose = airPose(b, p, r);
      if (!pose) continue;
      if (pose.moving) airFast = true;
      if (pose.moving) animSeen = true;
      if (far || !airInside(pose)) { const w = airToWorld(b, pose.u, pose.v); list.push({ d: w[0] + w[1], b, p, pose }); }
    }
  }
  for (const r of AIR_RUN.values()) if (r.world && r.p && (r.state === 'cruise' || r.state === 'hold')) {
    airFast = true; animSeen = true;
    list.push({ d: r.wu + r.wv, p: r.p, pose: { u: r.wu, v: r.wv, zt: r.wz, yaw: r.yaw, pitch: r.pitch || 0, roll: r.roll || 0, moving: true } });
  }
  if (!list.length) return;
  list.sort((a, b) => a.d - b.d);
  for (const { b, p, pose } of list) {
    if (!b) {   // coordinate del mondo: rotazione 0, origine nel tile (0, 0), quota 0
      // ombra a terra sotto l'aereo (alla quota del terreno sotto di lui), poi l'aereo
      const N = game.map.length, tx = Math.max(0, Math.min(N - 1, Math.floor(pose.u))), ty = Math.max(0, Math.min(N - 1, Math.floor(pose.v)));
      const g = game.map[ty][tx].elev || 0;
      agSet(c, 0, 0, g, 0);
      drawPlaneShadow(c, p.type, Object.assign({}, pose, { zt: Math.max(0, pose.zt - g * AIR_LZ()) }));
      agSet(c, 0, 0, 0, 0);
      drawPlane(c, p.type, pose, { lights: true, seed: p.num });
      continue;
    }
    withRotRect(AIR.W, AIR.H, () => {
      agSet(c, b.ax, b.ay, airBase(b), b.rot || 0);
      const fade = 1;   // gli aerei non escono più dalla mappa: niente dissolvenza
      if (far && airInside(pose) && (pose.zt || 0) < 0.3) drawPlaneShadow(c, p.type, pose);
      c.save(); c.globalAlpha *= fade; drawPlane(c, p.type, pose, { lights: !!pose.moving, seed: p.num, open: pose.parked && p.type === 'pax' && pose.stand < AIR.gates ? -1 : null }); c.restore();
    });
  }
}

// ---------- disegno dell'aeroporto ----------
const AIR_C = {
  grass: '#5ead49', apron: '#b9b6ad', asphalt: '#55585e', runway: '#43464b', line: '#f2f2ee', yellow: '#f0c330',
  glass: hflat('#8fc2de', '#6fa3c3', '#b4d8ec'), white: hflat('#eef0f2', '#c9cdd3', '#f7f8f9'), conc: hflat('#d6d3ca', '#b4b1a8', '#e4e1d8'),
  bridge: hflat('#d9dde2', '#b4bac2', '#eceef1'), cab: hflat('#59626c', '#454d56', '#6c757f'), steel: hflat('#8d949c', '#727981', '#a5abb2'),
};
function drawAirport(c, ax, ay, base, r, b) { withRotRect(AIR.W, AIR.H, () => {
  agSet(c, ax, ay, base, r);
  const G = (bx, col) => groundRect(c, ax, ay, base, bx, r, col);
  const GL = (pts, col, w) => groundLine(c, ax, ay, base, r, pts, col, w);
  const GP = (pts, col) => sbFill(c, pts.map(([u, v]) => sbP(u, v, base)), col);   // senza bordo: le strisce sottili restano separate
  G([0, 0, AIR.W, AIR.H], AIR_C.grass);
  // lato città: marciapiede e parcheggio dietro il terminal
  G([0.2, 0, 5.6, 0.38], '#cfcbc1');
  G([6.75, 0, 9.85, 0.28], '#6a6d72');
  // piazzale, via di rullaggio, raccordi, pista
  G([0.1, 1.68, 9.9, 4.5], AIR_C.apron);
  G([0.45, 4.55, 9.55, 5.15], AIR_C.asphalt);
  G([AIR.conn - 0.55, 5.0, AIR.conn + 0.55, 5.5], AIR_C.asphalt); G([AIR.exitU - 0.55, 5.0, AIR.exitU + 0.55, 5.5], AIR_C.asphalt);
  G([0.15, 5.43, 9.85, 6.53], AIR_C.runway);
  if (DETAIL) {
    for (let k = 1; k < 8; k++) GL([[0.1 + k * 1.225, 1.7], [0.1 + k * 1.225, 4.5]], 'rgba(0,0,0,0.12)', 0.4);   // giunti delle lastre
    GL([[0.1, 1.76], [9.9, 1.76]], '#f4f1e6', 0.5);                                                             // strada di servizio
    AIR.stands.forEach((us, i) => {   // piazzole: linea gialla di entrata, barra di arresto, bordi, numero
      GL([[us, AIR.taxiV], [us, AIR.noseV + 0.05]], AIR_C.yellow, 0.8);
      GL([[us - 0.25, AIR.noseV + 0.12], [us + 0.25, AIR.noseV + 0.12]], AIR_C.yellow, 1);
      GL([[us - 1.02, 1.85], [us - 1.02, 4.4]], 'rgba(244,241,230,0.8)', 0.4); GL([[us + 1.02, 1.85], [us + 1.02, 4.4]], 'rgba(244,241,230,0.8)', 0.4);
    });
    GL([[0.7, AIR.taxiV], [AIR.exitU + 0.4, AIR.taxiV]], AIR_C.yellow, 0.7);                               // mezzeria del rullaggio
    GL(airFillet([[AIR.stands[0], AIR.taxiV], [AIR.conn, AIR.taxiV], [AIR.conn, AIR.rwV]], 0.6).pts, AIR_C.yellow, 0.7);
    GL(airFillet([[AIR.exitU - 1, AIR.rwV], [AIR.exitU, AIR.rwV], [AIR.exitU, AIR.taxiV], [AIR.exitU - 1, AIR.taxiV]], 0.7).pts, AIR_C.yellow, 0.7);
    for (const u of [AIR.conn, AIR.exitU]) for (let k = 0; k < 4; k++) GL([[u - 0.42, 5.2 + k * 0.05], [u + 0.42, 5.2 + k * 0.05]], AIR_C.yellow, 0.5);   // linea d'attesa
    // pista: bordi bianchi, strisce della soglia, mezzeria tratteggiata, zone di contatto
    GL([[0.2, 5.51], [9.8, 5.51]], AIR_C.line, 0.6); GL([[0.2, 6.45], [9.8, 6.45]], AIR_C.line, 0.6);
    for (const [ua, dir] of [[0.3, 1], [9.7, -1]]) {
      for (let k = 0; k < 7; k++) { const v = 5.61 + k * 0.118; GP([[ua, v], [ua + dir * 0.55, v], [ua + dir * 0.55, v + 0.07], [ua, v + 0.07]], AIR_C.line); }
      for (const v of [5.68, 6.2]) GP([[ua + dir * 1.25, v], [ua + dir * 1.85, v], [ua + dir * 1.85, v + 0.08], [ua + dir * 1.25, v + 0.08]], AIR_C.line);
      const n0 = ua + dir * 0.75;   // numeri della pista (09 / 27) a blocchi
      GP([[n0, 5.8], [n0 + dir * 0.32, 5.8], [n0 + dir * 0.32, 5.88], [n0, 5.88]], AIR_C.line);
      GP([[n0, 6.08], [n0 + dir * 0.32, 6.08], [n0 + dir * 0.32, 6.16], [n0, 6.16]], AIR_C.line);
    }
    for (let u = 2.4; u < 7.8; u += 0.55) GL([[u, AIR.rwV], [u + 0.3, AIR.rwV]], AIR_C.line, 0.6);
    // luci della pista e del rullaggio (a terra)
    for (let u = 0.35; u < 9.8; u += 0.6) for (const v of [5.45, 6.51]) { const p = sbP(u, v, base); c.fillStyle = '#fffbe0'; c.fillRect(p[0] - 0.5, p[1] - 0.5, 1, 1); }
    for (let u = 0.7; u < 9.4; u += 0.7) for (const v of [4.57, 5.13]) { const p = sbP(u, v, base); c.fillStyle = '#4d8dff'; c.fillRect(p[0] - 0.45, p[1] - 0.45, 0.9, 0.9); }
    for (const u of [0.18, 9.82]) for (let v = 5.55; v < 6.43; v += 0.16) { const p = sbP(u, v, base); c.fillStyle = u < 1 ? '#5cff7a' : '#ff5a4e'; c.fillRect(p[0] - 0.5, p[1] - 0.5, 1, 1); }
    for (let u = 6.95; u < 9.8; u += 0.32) GL([[u, 0.02], [u, 0.26]], '#f4f1e6', 0.4);   // strisce del parcheggio
  }
  const planesHere = b ? airPlanesAt(b) : [];
  const showPlanes = zoomLevel() >= 1;   // da lontano gli aerei li disegna drawAirTraffic (la vista da lontano tiene i tile in memoria)
  const poses = showPlanes ? planesHere.map(([p, rr]) => [p, airPose(b, p, rr)]).filter(([p, pose]) => pose && airInside(pose)) : [];
  for (const [p, pose] of poses) drawPlaneShadow(c, p.type, pose);   // ombre con il suolo: sotto tutti i pezzi
  // ---- pezzi ----
  // terminal: due ali basse vetrate e in mezzo la sala alta, tre volumi che si toccano senza entrare uno nell'altro
  const WL = [0.4, 0.42, 2.1, 1.58], WR = [3.7, 0.42, 5.4, 1.58], HB = [2.1, 0.42, 3.7, 1.64];
  const glassFaces = (B, z0, z1, skip) => [['+v', B[0], B[2]], ['-v', B[0], B[2]], ['+u', B[1], B[3]], ['-u', B[1], B[3]]].filter(([f]) => f !== skip)
    .map(([face, a, bb]) => ({ face, a: a + 0.06, b: bb - 0.06, z0, z1, color: '#9fd3e8' }));
  const parts = [];
  const wing = (B, inner, ac) => ({ group: [
    { box: B, h: 15, col: AIR_C.white, doors: glassFaces(B, 2.5, 12.5, inner), after(bx, top) {
      agFlatRoof(B, top, '#b6bcc4');
      agSkylight(B[0] + 0.2, 0.92, B[2] - 0.2, 1.08, top);   // lucernario lungo il tetto
      if (!DETAIL) return;
      for (const [face, fv] of [['+v', B[3]], ['-v', B[1]]]) if (sbSeen(face)) {   // marcapiano tra i due livelli e cornice
        aline(c, agP(B[0], fv, 7.5), agP(B[2], fv, 7.5), '#e9edf1', 1.2);
        aline(c, agP(B[0], fv, 13.2), agP(B[2], fv, 13.2), '#dfe3e8', 0.9);
      }
      for (const [face, fu] of [['+u', B[2]], ['-u', B[0]]]) if (face !== inner && sbSeen(face)) aline(c, agP(fu, B[1], 7.5), agP(fu, B[3], 7.5), '#e9edf1', 1.2);
    } },
    { box: ac, h: 2.5, z: 15, col: AIR_C.steel },   // impianti sul tetto
  ] });
  parts.push(wing(WL, '+u', [0.8, 0.7, 1.2, 1.0]), wing(WR, '-u', [4.5, 0.8, 5.0, 1.2]));
  // sala centrale alta: vetrata con i montanti, porta dell'entrata sui due lati, insegna blu con l'aereo, tetto a due falde
  parts.push({ box: HB, h: 25, col: AIR_C.glass,
    doors: [{ face: '+v', a: 2.2, b: 3.6, z0: 19.5, z1: 23.5, color: '#1f4f9a' }, { face: '-v', a: 2.2, b: 3.6, z0: 19.5, z1: 23.5, color: '#1f4f9a' },
      { face: '-v', a: 2.55, b: 3.25, z0: 0, z1: 7, color: '#5d8cab' }, { face: '+v', a: 2.55, b: 3.25, z0: 0, z1: 7, color: '#5d8cab' }],
    roof: { rh: 5, roof: '#d9dde2', back: '#c3c8ce' }, after(bx, top) {
      if (!DETAIL) return;
      for (const [face, fv] of [['+v', HB[3]], ['-v', HB[1]]]) {
        if (!sbSeen(face)) continue;
        for (let a = HB[0] + 0.2; a < HB[2] - 0.1; a += 0.2) if (a < 2.5 || a > 3.3) aline(c, agP(a, fv, 1), agP(a, fv, 19), '#e8f4fa', 0.5); else aline(c, agP(a, fv, 7.5), agP(a, fv, 19), '#e8f4fa', 0.5);
        aline(c, agP(HB[0], fv, 15), agP(HB[2], fv, 15), '#e8f4fa', 0.6);
        const Pf = (a, z) => agP(a, fv, z), m = 2.9, zz = 21.5;   // aereo bianco sull'insegna blu
        sbFill(c, [Pf(m - 0.22, zz), Pf(m + 0.24, zz + 0.3), Pf(m + 0.24, zz - 0.3)], '#ffffff');
        sbFill(c, [Pf(m - 0.02, zz), Pf(m + 0.08, zz + 1.6), Pf(m + 0.12, zz + 1.6), Pf(m + 0.1, zz)], '#ffffff');
        sbFill(c, [Pf(m - 0.02, zz), Pf(m + 0.08, zz - 1.6), Pf(m + 0.12, zz - 1.6), Pf(m + 0.1, zz)], '#ffffff');
      }
      for (const [face, fu] of [['+u', HB[2]], ['-u', HB[0]]]) if (sbSeen(face)) for (let a = HB[1] + 0.2; a < HB[3] - 0.1; a += 0.2) aline(c, agP(fu, a, 15), agP(fu, a, 24.5), '#e8f4fa', 0.5);
    } });
  // pensilina dell'entrata (lato città) sui suoi pilastri: un gruppo a parte, davanti alla facciata
  parts.push({ group: [
    ...[1.8, 2.5, 3.3, 4.0].map(u => ({ box: [u - 0.025, 0.22, u + 0.025, 0.26], h: 8, col: hflat('#9aa0a7', '#7d838a') })),
    { box: [1.6, 0.16, 4.2, 0.4], h: 1.5, z: 8, col: AIR_C.white, after(bx, top) { if (DETAIL) aline(c, agP(1.6, 0.16, 8.4), agP(4.2, 0.16, 8.4), '#2a5ca8', 0.9); } },
  ] });
  // lato città: fioriere, auto parcheggiate, cartello con l'aereo
  for (const u of [0.6, 1.3, 4.6, 5.25]) parts.push(agPlanter(u, 0.2));
  for (const u of [7.1, 7.75, 8.4, 9.05, 9.6]) parts.push(agVehicle('car', u, 0.14, true, '#c03a3a', 0.12));
  parts.push({ box: [6.0, 0.08, 6.5, 0.14], h: 9, col: hflat('#2a5ca8', '#204a88', '#3a6cb8'), after(bx, top) {
    if (!DETAIL) return;
    for (const [face, fv] of [['+v', 0.14], ['-v', 0.08]]) if (sbSeen(face)) {
      const Pf = (a, z) => agP(a, fv, z), m = 6.25, zz = 6;
      sbFill(c, [Pf(m - 0.12, zz), Pf(m + 0.12, zz + 0.25), Pf(m + 0.12, zz - 0.25)], '#ffffff');
      sbFill(c, [Pf(m - 0.01, zz), Pf(m + 0.04, zz + 1.4), Pf(m + 0.07, zz + 1.4), Pf(m + 0.05, zz)], '#ffffff');
      sbFill(c, [Pf(m - 0.01, zz), Pf(m + 0.04, zz - 1.4), Pf(m + 0.07, zz - 1.4), Pf(m + 0.05, zz)], '#ffffff');
      aline(c, Pf(6.02, 3.2), Pf(6.48, 3.2), '#f2c230', 0.8);
    }
  } });
  for (const u of [6.03, 6.47]) parts.push({ box: [u - 0.015, 0.1, u + 0.015, 0.12], h: 3, col: hflat('#7d838a', '#62686f') });
  // torre di controllo: fusto tondo, cabina vetrata più larga, tetto con l'antenna e la luce rossa
  parts.push({ group: [
    { box: [6.05, 0.62, 6.55, 1.12], h: 40, cyl: true, col: AIR_C.conc, z: 0 },
    { box: [5.9, 0.47, 6.7, 1.27], h: 3, z: 40, col: AIR_C.conc, after(bx, top) {   // ballatoio con la ringhiera
      if (!DETAIL) return;
      const q = [[5.9, 0.47], [6.7, 0.47], [6.7, 1.27], [5.9, 1.27]];
      for (let i = 0; i < 4; i++) { const [a, b2] = [q[i], q[(i + 1) % 4]]; aline(c, agP(a[0], a[1], 45.5), agP(b2[0], b2[1], 45.5), '#5a5f66', 0.6); }
    } },
    { box: [5.93, 0.5, 6.67, 1.24], h: 7, z: 43, col: hflat('#3d6d8c', '#2f5873', '#4d7d9c'), doors: [['+v'], ['-v'], ['+u'], ['-u']].map(([face]) => ({ face, a: face[1] === 'v' ? 5.97 : 0.54, b: face[1] === 'v' ? 6.63 : 1.2, z0: 0.6, z1: 6.4, color: '#9fd3e8' })) },
    { box: [5.88, 0.45, 6.72, 1.29], h: 1.8, z: 50, col: AIR_C.white, after(bx, top) {
      if (!DETAIL) return;
      const a = agP(6.3, 0.87, 51.8), t = agP(6.3, 0.87, 60);
      aline(c, a, t, '#4a4f57', 0.8);
      const rd = agP(6.5, 0.6, 51.8), rt = agP(6.5, 0.6, 54.5);   // radar: palo e antenna a barra
      aline(c, rd, rt, '#5a5f66', 0.9); aline(c, [rt[0] - 2.6, rt[1] + 0.6], [rt[0] + 2.6, rt[1] - 0.6], '#e8ebee', 1.3); aline(c, [rt[0] - 2.6, rt[1] + 1.2], [rt[0] + 2.6, rt[1]], '#9aa0a7', 0.6);
      c.fillStyle = '#ff4040'; c.beginPath(); c.arc(t[0], t[1], 0.9, 0, Math.PI * 2); c.fill();
    } },
  ] });
  // hangar cargo: capannone di lamiera col tetto curvo, portone grande verso il piazzale e la fascia arancione
  const KB = [6.95, 0.36, 9.75, 1.6];
  parts.push({ box: KB, h: 20, col: hflat('#a9b3bd', '#8c96a1', '#bcc5ce'),
    doors: [{ face: '+v', a: 7.2, b: 9.5, z0: 0, z1: 15, color: '#c9ced4' }, { face: '+v', a: 7.0, b: 9.7, z0: 16.5, z1: 19.2, color: '#e2761f' },
      { face: '-v', a: 7.0, b: 9.7, z0: 16.5, z1: 19.2, color: '#e2761f' }, { face: '-v', a: 7.4, b: 7.8, z0: 0, z1: 7, color: '#5d656e' },
      { face: '+u', a: 0.6, b: 1.4, z0: 6, z1: 10, color: '#9fd3e8' }, { face: '-u', a: 0.6, b: 1.4, z0: 6, z1: 10, color: '#9fd3e8' },
      { face: '+u', a: 1.38, b: 1.52, z0: 0, z1: 6.5, color: '#4d5560' }, { face: '-u', a: 1.38, b: 1.52, z0: 0, z1: 6.5, color: '#4d5560' }],
    roof: { rh: 7, roof: '#9aa3ad', back: '#86909a', cross: false },
    after(bx, top) { agRibs(KB, 0, 16, 0.12, '#6c7680', 0.3); if (DETAIL && sbSeen('+v')) for (let a = 7.35; a < 9.5; a += 0.25) aline(c, agP(a, KB[3], 0.5), agP(a, KB[3], 14.5), '#9ea4ab', 0.6); } });
  // container cargo (ULD) accanto all'hangar
  parts.push({ group: [
    { box: [9.45, 1.95, 9.72, 2.17], h: 6, col: hflat('#c9ccd0', '#a7abb1', '#d9dcdf'), doors: [{ face: '+v', a: 9.48, b: 9.69, z0: 0.6, z1: 5.4, color: '#8d939a' }] },
    { box: [9.47, 1.97, 9.7, 2.15], h: 5, z: 6, col: hflat('#e2761f', '#b85e18', '#ef8a37') },
    { box: [9.45, 2.25, 9.72, 2.47], h: 6, col: hflat('#3f6fa8', '#30588a', '#4d80bb') },
  ] });
  // lampione del piazzale tra la torre e l'hangar (lontano dalle ali e dalla facciata del terminal: davanti agli aerei
  // sembrava un palo nero piantato nell'aereo)
  parts.push(agLamp(7.0, 1.9, 18));
  // manica a vento sull'erba tra il terminal e la torre (lontana dalle strade degli aerei)
  parts.push({ box: [5.62, 0.55, 5.68, 0.61], h: 12, draw() {
    if (!DETAIL) return;
    animSeen = true;
    const sw = Math.sin(animT * 1.3) * 0.03, U = 5.65, V0 = 0.58;
    const p0 = agP(U, V0, 0), p1 = agP(U, V0, 12); aline(c, p0, p1, '#5a5f66', 0.8);
    const tip = agP(U + 0.02 + sw, V0 + 0.3, 10.6);
    sbFill(c, [p1, agP(U, V0, 10.4), tip, agP(U + 0.02 + sw, V0 + 0.3, 11.2)], '#f07a2a');
    for (const t of [0.33, 0.66]) aline(c, agP(U + (0.02 + sw) * t, V0 + 0.3 * t, 12 - 1.4 * t), agP(U + (0.02 + sw) * t, V0 + 0.3 * t, 10.4 + 0.15 * t), '#f4f4f0', 0.9);
  } });
  // porte d'imbarco: pontili dal terminal alla porta dell'aereo (piazzole 1-3)
  const atStand = new Map();
  for (const [p, pose] of poses) if (pose.parked) atStand.set(pose.stand, p);
  for (let g = 0; g < AIR.gates; g++) parts.push(...airBridgeParts(c, g, atStand.get(g)));
  // aereo cargo fermo: piattaforma di carico alla porta e carrelli con i container
  for (const [st, p] of atStand) if (p.type === 'cargo') parts.push(...airLoaderParts(c, st));
  // aerei (anche quelli che decollano o atterrano sopra la pista dell'aeroporto)
  for (const [p, pose] of poses) {
    if (pose.moving) airFast = true;
    parts.push(...airPlaneParts(c, p, pose, pose.parked && p.type === 'pax' && pose.stand < AIR.gates ? -1 : null));
  }
  drawParts2(c, ax, ay, base, r, parts);
}); }
// pontile d'imbarco della piazzola g: corridoio fisso dal terminal alla rotonda, tunnel che si allunga fino alla porta
// davanti a sinistra dell'aereo (lato -u), con la cabina e le ruote; senza aereo passeggeri resta ritirato
function airBridgeParts(c, g, p) {
  const us = AIR.stands[g], uR = us - 0.55, vB = airDoorV('pax'), v0 = g === 1 ? 1.64 : 1.58;
  const zf = 0.085 * SLOPE_LZ, th = 0.095 * SLOPE_LZ, hw = 0.036;
  const docked = p && p.type === 'pax';
  const uCab = docked ? us - PLANES.pax.r - 0.005 - 0.1 : (p ? uR + 0.13 : uR + 0.3);   // inizio della cabina
  const tunnel = (B, col, faces) => ({ box: B, z: zf, h: th, col, after(bx, top) {
    if (!DETAIL) return;
    for (const [face, fv] of faces) if (sbSeen(face)) aline(c, agP(B[0] + 0.01, fv, zf + th * 0.6), agP(B[2] - 0.01, fv, zf + th * 0.6), '#7fa6c0', 0.8);   // finestrini
  } });
  const parts = [];
  parts.push({ group: [   // corridoio fisso sui pilastri, rotonda con la colonna
    { box: [uR - 0.014, (v0 + vB) / 2 - 0.014, uR + 0.014, (v0 + vB) / 2 + 0.014], h: zf, col: AIR_C.steel },
    { box: [uR - 0.03, vB - 0.03, uR + 0.03, vB + 0.03], h: zf, cyl: true, col: AIR_C.steel },
    { box: [uR - hw, v0, uR + hw, vB - 0.06], z: zf, h: th, col: AIR_C.bridge, after(bx, top) {
      if (!DETAIL) return;
      for (const [face, fu] of [['+u', uR + hw], ['-u', uR - hw]]) if (sbSeen(face)) aline(c, agP(fu, v0 + 0.02, zf + th * 0.6), agP(fu, vB - 0.08, zf + th * 0.6), '#7fa6c0', 0.8);
    } },
    { box: [uR - 0.062, vB - 0.062, uR + 0.062, vB + 0.062], z: zf - 0.3, h: th + 0.6, col: AIR_C.bridge, after(bx, top) {   // rotonda con la fascia blu
      if (!DETAIL) return;
      for (const [face, a0, a1, fx] of [['+v', uR - 0.062, uR + 0.062, vB + 0.062], ['-v', uR - 0.062, uR + 0.062, vB - 0.062]]) if (sbSeen(face)) aline(c, agP(a0, fx, zf + th - 0.2), agP(a1, fx, zf + th - 0.2), '#2a5ca8', 0.9);
      for (const [face, fu] of [['+u', uR + 0.062], ['-u', uR - 0.062]]) if (sbSeen(face)) aline(c, agP(fu, vB - 0.062, zf + th - 0.2), agP(fu, vB + 0.062, zf + th - 0.2), '#2a5ca8', 0.9);
    } },
  ] });
  const t0 = uR + 0.062;
  parts.push({ group: [   // tunnel telescopico, gamba con le ruote, cabina a soffietto
    { box: [uCab - 0.05, vB - 0.018, uCab - 0.026, vB + 0.018], h: zf, col: AIR_C.steel },
    { box: [uCab - 0.065, vB - 0.045, uCab - 0.012, vB + 0.045], h: 0.8, col: hflat('#4a4f56', '#3a3e44', '#5d636a') },
    tunnel([t0, vB - hw, uCab, vB + hw], AIR_C.bridge, [['+v', vB + hw], ['-v', vB - hw]]),
    { box: [uCab, vB - hw - 0.012, uCab + 0.1, vB + hw + 0.012], z: zf - 0.2, h: th + 0.4, col: AIR_C.cab, after(bx, top) {
      if (!DETAIL) return;
      for (const [face, fv] of [['+v', vB + hw + 0.012], ['-v', vB - hw - 0.012]]) if (sbSeen(face))
        for (let a = uCab + 0.02; a < uCab + 0.1; a += 0.025) aline(c, agP(a, fv, zf), agP(a, fv, zf + th + 0.1), '#3a4048', 0.5);   // soffietto
    } },
  ] });
  return parts;
}
// piattaforma di carico (alla porta cargo, lato -u) e due carrelli con i container dietro
function airLoaderParts(c, st) {
  const us = AIR.stands[st], T = PLANES.cargo, vD = airDoorV('cargo'), u1 = us - T.r - 0.006, u0 = u1 - 0.17;
  const zs = (T.zc - T.r * 0.3) * SLOPE_LZ;   // soglia della porta
  const uld = (B, col) => ({ box: B, z: zs + 0.4, h: 1.7, col });
  const out = [{ group: [
    { box: [u0, vD - 0.08, u1, vD + 0.08], h: 0.8, col: hflat('#f2c230', '#c99a1e', '#f7d35a') },   // telaio giallo
    { box: [u0 + 0.03, vD - 0.06, u1 - 0.03, vD + 0.06], z: 0.8, h: zs - 0.8, draw(bx, z0) {   // forbici
      if (!DETAIL) return;
      for (const s of [-1, 1]) aline(c, agP(u0 + 0.03, vD + s * 0.055, 0.8), agP(u1 - 0.03, vD + s * 0.055, zs), '#5a5f66', 0.6), aline(c, agP(u1 - 0.03, vD + s * 0.055, 0.8), agP(u0 + 0.03, vD + s * 0.055, zs), '#5a5f66', 0.6);
    } },
    { box: [u0, vD - 0.08, u1, vD + 0.08], z: zs, h: 0.4, col: AIR_C.steel },
    uld([u0 + 0.02, vD - 0.06, u1 - 0.04, vD + 0.06], hflat('#3f6fa8', '#30588a', '#4d80bb')),
  ] }];
  // trattorino e due carrelli con i container, in fila verso il terminal (davanti all'ala)
  const v1 = vD - 0.1;
  out.push({ group: [
    { box: [u0 - 0.02, v1 - 0.12, u0 + 0.1, v1 - 0.01], h: 0.6, col: hflat('#7d838a', '#62686f') },
    { box: [u0 - 0.01, v1 - 0.11, u0 + 0.09, v1 - 0.02], z: 0.6, h: 1.7, col: hflat('#e2761f', '#b85e18', '#ef8a37') },
    { box: [u0 - 0.02, v1 - 0.26, u0 + 0.1, v1 - 0.15], h: 0.6, col: hflat('#7d838a', '#62686f') },
    { box: [u0 - 0.01, v1 - 0.25, u0 + 0.09, v1 - 0.16], z: 0.6, h: 1.7, col: hflat('#c9ccd0', '#a7abb1', '#d9dcdf') },
    { box: [u0 - 0.0, v1 - 0.36, u0 + 0.08, v1 - 0.29], h: 1.3, col: hflat('#f2c230', '#c99a1e', '#f7d35a') },   // trattorino
  ] });
  return out;
}

// ---------- pannello ----------
function airportSection(box, b) {
  // pannello corto (13/12): gli aerei si comprano e si mandano in giro nella finestra dell'aeroporto (airWinOpen)
  if (!b.planes) b.planes = [];
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  box.appendChild(liveText('div', 'pnote', () => TR('Passeggeri in attesa: {n} · merce da spedire: {m}', { n: Math.floor(b.waiting || 0), m: sumOf(b.outbox) })));
  if (!b.planes.length) box.appendChild(E('div', 'pnote', TR('Nessun aereo: apri l\'aeroporto per comprarne uno.')));
  for (const p of b.planes) box.appendChild(liveText('div', 'pnote', () => (p.type === 'pax' ? '✈️ ' : '📦 ') + airPlaneName(p) + ' — ' + airPlaneText(b, p)));
  const btn = E('button', 'pupgrade', TR('✈️ Apri l\'aeroporto (aerei)'));
  btn.onclick = () => openAirWin(b);
  box.appendChild(btn);
}
// ---------- finestra dell'aeroporto (13/12, richiesta dell'utente: "come per i treni": scegli l'aereo e le destinazioni) ----------
let AW = null;   // { ap: id dell'aeroporto, sel: id dell'aereo scelto }
const AIR_ICONS = {};
function airPlaneName(p) { return TR(PLANES[p.type].name) + ' ' + p.num; }
function airIcon(type, w = 150, h = 84, k = 3.1) {
  const key = type + w + 'x' + h;
  if (AIR_ICONS[key]) return AIR_ICONS[key];
  const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2;
  const c = cv.getContext('2d'), keep = [DETAIL, FINE];
  DETAIL = true; FINE = true;
  try {
    c.scale(2, 2); c.translate(w / 2, h * 0.6); c.scale(k, k);
    agSet(c, 0, 0, 0, 0);
    const a = iso(0, 0, 0, 0, 0); c.translate(-a[0], -a[1]);
    drawPlane(c, type, { u: 0, v: 0, zt: 0, yaw: 0, pitch: 0, roll: 0 }, {});
  } catch (e) {} finally { [DETAIL, FINE] = keep; }
  return (AIR_ICONS[key] = cv.toDataURL());
}
function airWinOpen() { const w = document.getElementById('air-win'); return !!w && !w.hidden; }
function closeAirWin() { const w = document.getElementById('air-win'); if (w) w.hidden = true; AW = null; }
function onAirportPlaced(b) { setTimeout(() => openAirWin(b), 50); }
function openAirWin(b, planeId) {
  if (!b) return;
  closeBigWindows('air');
  if (!b.planes) b.planes = [];
  AW = { ap: b.id, sel: planeId != null ? planeId : AW && AW.ap === b.id && b.planes.some(p => p.id === AW.sel) ? AW.sel : b.planes.length ? b.planes[0].id : null };
  let w = document.getElementById('air-win');
  if (!w) {
    w = document.createElement('div'); w.id = 'air-win'; w.className = 'overlay';
    w.innerHTML = '<div class="ov-box wide vw-box"><div class="ov-head"><h2 id="aw-title"></h2><span id="aw-sub" class="ov-sub"></span><button id="aw-close" class="ov-close">✕</button></div><div id="aw-body" class="ov-body"></div></div>';
    document.body.appendChild(w);
    w.querySelector('#aw-close').onclick = closeAirWin;
    w.addEventListener('mousedown', e => { if (e.target === w) closeAirWin(); });
  }
  w.hidden = false;
  renderAirWin();
}
function renderAirWin() {
  const b = AW && game.buildings.get(AW.ap);
  if (!b || b.kind !== 'airport') { closeAirWin(); return; }
  const body = document.getElementById('aw-body');
  document.getElementById('aw-title').textContent = '✈️ ' + buildingName(b);
  vwLive(document.getElementById('aw-sub'), () => TR('Passeggeri in attesa: {n} · merce da spedire: {m}', { n: Math.floor(b.waiting || 0), m: sumOf(b.outbox) }));
  body.innerHTML = '';
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const wrap = E('div', 'vw'), side = E('div', 'vw-side'), main = E('div', 'vw-main');
  wrap.append(side, main); body.appendChild(wrap);
  const again = () => { game.dirty = true; updateHud(); renderAirWin(); requestDraw(); if (typeof renderPanel === 'function' && panelIsOpen()) renderPanel(); };
  // aerei dell'aeroporto
  for (const p of b.planes) {
    const it = E('div', 'vw-item' + (p.id === AW.sel ? ' on' : ''));
    const img = E('img'); img.src = airIcon(p.type); it.appendChild(img);
    const tx = E('div'); tx.appendChild(E('b', null, airPlaneName(p)));
    tx.appendChild(vwLive(E('div', 'small'), () => airPlaneText(b, p)));
    it.appendChild(tx);
    it.onclick = () => { AW.sel = p.id; renderAirWin(); };
    side.appendChild(it);
  }
  if (b.planes.length < AIR.max) for (const type of ['pax', 'cargo']) {
    const nb = E('button', 'vw-new', TR('+ {name} ({c})', { name: TR(PLANES[type].name), c: money(PLANES[type].cost) }));
    nb.title = type === 'pax' ? TR('Fino a {p} passeggeri per volo, biglietto {t} € a testa. Ogni volo costa {a} €.', { p: PLANES.pax.cap, t: PLANES.pax.ticket, a: PLANES.pax.flight })
      : TR('Fino a {q} pezzi di merce per volo (mandala qui con i furgoni). Ogni volo costa {a} €.', { q: PLANES.cargo.cap, a: PLANES.cargo.flight });
    nb.onclick = () => { if (airportBuy(b, type)) { AW.sel = b.planes[b.planes.length - 1].id; again(); } };
    side.appendChild(nb);
  } else side.appendChild(E('div', 'small', TR('Al massimo {n} aerei per aeroporto.', { n: AIR.max })));
  const p = b.planes.find(q => q.id === AW.sel);
  if (!p) {
    main.appendChild(E('div', 'vw-lbl', TR('Come funziona')));
    main.appendChild(E('div', null, TR('1. Compra un aereo (a sinistra). 2. Scegli dove vola. 3. Mettilo in viaggio.')));
    main.appendChild(E('div', 'small', TR('Passeggeri: biglietti da {t} € a persona (fino a {p} per volo). Cargo: manda qui la merce con i furgoni, l\'aereo la porta all\'altro aeroporto o, con il giro sopra la città, la vende (fino a {q} per volo). Ogni volo costa {a} € (passeggeri) o {b} € (cargo).', { t: PLANES.pax.ticket, p: PLANES.pax.cap, q: PLANES.cargo.cap, a: PLANES.pax.flight, b: PLANES.cargo.flight })));
    return;
  }
  // l'aereo scelto
  const T = PLANES[p.type], head = E('div', 'vw-head'), img = E('img'), info = E('div');
  img.src = airIcon(p.type); head.appendChild(img);
  info.appendChild(E('b', null, airPlaneName(p)));
  info.appendChild(vwLive(E('div', 'vw-st'), () => airPlaneText(b, p)));
  info.appendChild(vwLive(E('div', 'small'), () => (p.type === 'pax' ? TR('{p} posti · biglietto {t} € · volo {a} €', { p: T.cap, t: T.ticket, a: T.flight }) : TR('{q} pezzi di merce · volo {a} €', { q: T.cap, a: T.flight }))
    + ' · ' + TR('voli: {n}', { n: p.flights || 0 }) + ' · ' + TR('guadagno: {m}', { m: money(p.earned || 0) })));
  const acts = E('div', 'vw-acts');
  const go = E('button', 'tw-btn' + (p.active ? '' : ' go'), p.active ? TR('⏸ Ferma') : TR('▶ Metti in viaggio'));
  go.onclick = () => { p.active = !p.active; again(); };
  const sell = E('button', 'tw-btn', TR('Vendi ({m})', { m: money(Math.round(T.cost / 2)) }));
  sell.title = TR('Vendi l\'aereo (metà prezzo): solo quando è al gate');
  sell.onclick = () => { if (airportSell(b, p)) { AW.sel = b.planes.length ? b.planes[0].id : null; again(); } else toast(TR('Puoi vendere un aereo solo quando è al gate.')); };
  acts.append(go, sell); info.appendChild(acts);
  head.appendChild(info); main.appendChild(head);
  // destinazioni: percorso in ordine a sinistra, da aggiungere a destra
  if (!p.route) p.route = p.dest != null ? [p.dest] : [];
  const R = airRoute(b, p), nameOf = x => x === 'giro' ? TR('Giro sopra la città') : buildingName(game.buildings.get(x));
  vwRoute(main, {
    title: TR('Destinazioni (una per volo, in ordine; poi torna qui)'),
    empty: airOthers(b).length ? TR('Nessuna scelta: vola all\'aeroporto più vicino. Aggiungile dalla lista a destra.') : TR('Nessuna scelta: fa il giro sopra la città. Con un altro aeroporto può volare fin lì.'),
    list: R.map(x => ({ id: x, name: nameOf(x) })),
    addTitle: TR('Aggiungi'),
    addEmpty: '',
    add: airOthers(b).map(o => ({ id: o.id, name: buildingName(o), note: TR('{n} tile', { n: Math.round(Math.hypot(o.ax - b.ax, o.ay - b.ay)) }) })).concat([{ id: 'giro', name: TR('Giro sopra la città'), note: TR('torna qui') }]),
    set: ids => { p.route = ids; p.ri = 0; p.dest = ids.length ? ids[0] : null; again(); },
  });
  main.appendChild(E('div', 'small', p.type === 'pax' ? TR('Verso un altro aeroporto porta i passeggeri là e torna con quelli che aspettano. Nel giro sopra la città vende i biglietti alla partenza.')
    : TR('Verso un altro aeroporto la merce arriva nel suo deposito, che la manda con i furgoni alle sue destinazioni (scheda Spedizioni). Nel giro sopra la città la merce è venduta alla partenza.')));
}
