// ---------- Aeroporto (richiesta dell'utente del 09/12) ----------
// Aeroporto 10x7 con la pista, il piazzale con 4 piazzole, il terminal, la torre di controllo e l'hangar cargo.
// Gli aerei si comprano nel pannello (passeggeri o cargo) e partono solo quando si mettono "in viaggio":
// spinta indietro dalla piazzola, rullaggio, decollo sulla pista, volo fuori dalla città; tornano, atterrano,
// rullano fino alla piazzola, scaricano e ripartono. Passeggeri = biglietti (la gente della città che viaggia),
// cargo = la merce che i furgoni portano all'aeroporto viene venduta fuori città.
// Un solo aereo alla volta si muove sulla pista e sul piazzale (`b._tok`): niente aerei che si scontrano.
//
// Pianta (senza rotazione, il davanti +v è la pista):
//   v 0..1.9  terminal (u 0.4..5.4), torre di controllo (u 5.9..6.7), hangar cargo (u 6.9..9.7)
//   v 1.9..4.4 piazzale con le piazzole (muso verso il terminal)
//   v 4.45..5.05 via di rullaggio, raccordi a u 1.0 e u 8.9
//   v 5.4..6.6 pista (u 0.15..9.85)
const AIR = {
  W: 10, H: 7, stands: [1.4, 3.6, 5.8, 8.2], noseV: 2.0, taxiV: 4.75, rwV: 6.0, conn: 1.0, exitU: 8.9, lineU: 1.9,
  liftU: 7.0, touchU: 2.6, outU: 46, approachU: -34,
  taxi: 1.2, push: 0.45, acc: 1.7, vAir: 6, climb: 0.15, glide: 0.12, vApp: 4.6, vTouch: 3.4, brake: 1.3,
  turn: 12, minLoad: 10, paxRate: 0.004, maxWait: 400, max: 4, cargoMul: 1.2,
};
// tipi di aereo: L = lunghezza, span = apertura alare, r = raggio della fusoliera (tutto in tile)
const PLANES = {
  pax:   { name: 'Aereo passeggeri', cost: 20000, cap: 90, ticket: 18, flight: 300, away: 70, L: 1.9, span: 1.8, r: 0.085, zc: 0.13,
           body: '#f2f4f6', belly: '#cfd5dc', livery: '#2a5ca8', wing: '#d6dbe1', engines: 2, windows: true },
  cargo: { name: 'Aereo cargo', cost: 25000, cap: 60, flight: 400, away: 90, L: 2.2, span: 2.1, r: 0.105, zc: 0.15,
           body: '#efefea', belly: '#c6c8c2', livery: '#e2761f', wing: '#d0d3d6', engines: 4, windows: false },
};
const AIR_RUN = new Map();   // id dell'aereo -> stato in movimento (non salvato: dopo il caricamento gli aerei ripartono dalla piazzola)
const airStandV = type => AIR.noseV + PLANES[type].L / 2;

// ---------- percorsi a terra (coordinate dell'aeroporto senza rotazione) ----------
// angoli arrotondati: ogni angolo diventa una curva (Bézier) di raggio `rad`
function airFillet(pts, rad) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], B = pts[i], C = pts[i + 1];
    const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]);
    const t = Math.min(rad, l1 / 2, l2 / 2);
    const P1 = [B[0] - (B[0] - A[0]) / l1 * t, B[1] - (B[1] - A[1]) / l1 * t], P2 = [B[0] + (C[0] - B[0]) / l2 * t, B[1] + (C[1] - B[1]) / l2 * t];
    for (let k = 0; k <= 8; k++) { const s = k / 8, a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s; out.push([a * P1[0] + b * B[0] + c * P2[0], a * P1[1] + b * B[1] + c * P2[1]]); }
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

// ---------- simulazione ----------
function airRun(b, p) {
  let r = AIR_RUN.get(p.id);
  if (!r) {
    r = { state: 'parked', t: 2, u: AIR.stands[p.stand], v: airStandV(p.type), zt: 0, yaw: -Math.PI / 2, pitch: 0, spd: 0, b: b.id };
    AIR_RUN.set(p.id, r);
  }
  return r;
}
function airportsUpdate(dt) {
  for (const b of game.buildings.values()) if (b.kind === 'airport') airportUpdate(b, dt);
}
function airportUpdate(b, dt) {
  if (!b.planes) b.planes = [];
  const staff = staffOf(b);
  if (staff > 0) b.waiting = Math.min(AIR.maxWait, (b.waiting || 0) + game.population * AIR.paxRate * staff * dt);
  if (b._tok && !b.planes.some(p => p.id === b._tok)) b._tok = null;
  for (const p of b.planes) {
    const r = airRun(b, p), T = PLANES[p.type];
    switch (r.state) {
      case 'parked': {
        r.t -= dt; r.zt = 0; r.pitch = 0;
        if (!p.active || r.t > 0 || b._tok || staff <= 0) break;
        const load = p.type === 'pax' ? Math.floor(b.waiting || 0) : sumOf(b.store);
        if (load < AIR.minLoad) { r.msg = p.type === 'pax' ? 'pax' : 'cargo'; break; }
        r.msg = null;
        airBoard(b, p, T);
        b._tok = p.id;
        const us = AIR.stands[p.stand];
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
        r.zt = AIR.climb * d * Math.min(1, d / 1.5 + 0.3);
        r.pitch = Math.atan(AIR.climb) * Math.min(1, d / 1.2);
        if (b._tok === p.id && d > 2.5) b._tok = null;   // la pista è libera
        if (r.u >= AIR.outU) { r.state = 'away'; r.t = T.away; p.flights = (p.flights || 0) + 1; }
        break;
      }
      case 'away':
        r.t -= dt;
        if (r.t <= 0) r.state = 'inbound';
        break;
      case 'inbound':   // aspetta che pista e piazzale siano liberi
        if (!b._tok) {
          b._tok = p.id; r.state = 'approach';
          r.u = AIR.approachU; r.v = AIR.rwV; r.yaw = 0; r.spd = AIR.vApp; r.zt = AIR.glide * (AIR.touchU - r.u);
        }
        break;
      case 'approach': {
        r.spd += (AIR.vTouch - r.spd) * Math.min(1, dt * 0.25);
        r.u += r.spd * dt;
        const left = AIR.touchU - r.u;
        r.zt = Math.max(0, AIR.glide * left * Math.min(1, 0.55 + left / 4));   // richiamata: scende più piano sulla soglia
        r.pitch = left < 3 ? 0.06 * (1 - left / 3) : -0.04;
        if (r.u >= AIR.touchU) { r.zt = 0; r.pitch = 0; r.state = 'landroll'; }
        break;
      }
      case 'landroll':
        r.spd = Math.max(1.0, r.spd - AIR.brake * dt); r.u += r.spd * dt;
        if (r.u >= AIR.exitU - 1.1) {
          const us = AIR.stands[p.stand];
          airLeg(r, [[r.u, AIR.rwV], [AIR.exitU, AIR.rwV], [AIR.exitU, AIR.taxiV], [us, AIR.taxiV], [us, airStandV(p.type)]], 0.7, AIR.taxi);
          r.spd = 1.0; r.state = 'taxiIn';
        }
        break;
      case 'taxiIn':
        if (airFollow(r, dt)) {
          r.state = 'parked'; r.t = AIR.turn; r.yaw = -Math.PI / 2;
          if (b._tok === p.id) b._tok = null;
          if (p.type === 'pax') b.arrived = (b.arrived || 0) + (p.last || 0);
        }
        break;
    }
  }
}
// imbarco: passeggeri (biglietti) o merce (venduta fuori città); il volo costa carburante e manutenzione
function airBoard(b, p, T) {
  let earn = 0;
  if (p.type === 'pax') {
    const n = Math.min(T.cap, Math.floor(b.waiting || 0));
    b.waiting -= n; p.last = n; p.carried = (p.carried || 0) + n;
    earn = n * T.ticket;
  } else {
    let room = T.cap; p.last = 0;
    const goods = Object.keys(b.store).filter(g => GOODS[g] && b.store[g] > 0).sort((x, y) => b.store[y] - b.store[x]);
    for (const g of goods) {
      if (room <= 0) break;
      const q = Math.min(room, b.store[g]); b.store[g] -= q; room -= q; p.last += q;
      earn += Math.round(q * (GOODS[g].price || GOODS[g].value || 2) * AIR.cargoMul);
      noteSold(g, q);
    }
    p.carried = (p.carried || 0) + p.last;
  }
  const net = earn - T.flight;
  game.money += net; noteMoney('airport', net);
  p.earned = (p.earned || 0) + net;
}
function airportBuy(b, type) {
  if (!b.planes) b.planes = [];
  if (b.planes.length >= AIR.max) return false;
  const T = PLANES[type];
  if (game.money < T.cost) { toast(TR('Fondi insufficienti')); return false; }
  const used = new Set(b.planes.map(p => p.stand));
  const order = type === 'cargo' ? [3, 2, 1, 0] : [0, 1, 2, 3];
  const stand = order.find(s => !used.has(s));
  game.money -= T.cost;
  b.planeSeq = (b.planeSeq || 0) + 1;
  b.planes.push({ id: b.id + ':' + b.planeSeq, num: b.planeSeq, type, stand, active: false, flights: 0 });
  return true;
}
function airportSell(b, p) {
  const r = AIR_RUN.get(p.id);
  if (r && r.state !== 'parked') return false;
  game.money += Math.round(PLANES[p.type].cost / 2);
  b.planes = b.planes.filter(q => q !== p); AIR_RUN.delete(p.id);
  if (b._tok === p.id) b._tok = null;
  return true;
}
function onAirportRemoved(b) {   // aeroporto demolito: gli aerei si vendono a metà prezzo
  if (b.kind !== 'airport' || !b.planes) return;
  for (const p of b.planes) { game.money += Math.round(PLANES[p.type].cost / 2); AIR_RUN.delete(p.id); }
}
// un aereo si muove dentro l'aeroporto: niente memoria dell'edificio (si ridisegna a ogni fotogramma)
function airportMoving(b) {
  return (b.planes || []).some(p => { const r = AIR_RUN.get(p.id); return r && r.state !== 'parked' && r.state !== 'away' && r.state !== 'inbound'; });
}
function airportSig(b) { return (b.planes || []).map(p => { const r = AIR_RUN.get(p.id); return p.type + p.stand + (r && (r.state === 'away' || r.state === 'inbound') ? 'x' : ''); }).join(','); }
const AIR_STATE = { parked: 'al gate', push: 'spinta indietro', taxiOut: 'in rullaggio', roll: 'decolla', climb: 'decolla', away: 'in volo', inbound: 'in attesa di atterrare',
  approach: 'atterra', landroll: 'atterra', taxiIn: 'in rullaggio' };
function airPlaneText(b, p) {
  const r = AIR_RUN.get(p.id);
  if (!r || r.state === 'parked') {
    if (!p.active) return TR('fermo al gate');
    if (staffOf(b) <= 0) return TR('al gate: mancano i lavoratori');
    if (r && r.t > 0) return TR(p.type === 'pax' ? 'al gate: imbarco' : 'al gate: carico');
    if (r && r.msg === 'pax') return TR('al gate: aspetta i passeggeri');
    if (r && r.msg === 'cargo') return TR('al gate: aspetta la merce');
    return b._tok && b._tok !== p.id ? TR('al gate: aspetta la pista') : TR('al gate');
  }
  if (r.state === 'away') return TR('in volo (torna tra {s} s)', { s: Math.ceil(r.t) });
  return TR(AIR_STATE[r.state]);
}

// ---------- disegno dell'aereo: un piccolo motore 3D come le navi ----------
// modello in tile (x avanti, y di lato, z in alto); le facce si vedono se guardano la camera (SHIP_VIEW)
const AIR_MODEL = {};
function airModel(type) {
  if (AIR_MODEL[type]) return AIR_MODEL[type];
  const T = PLANES[type], k = T.L / 1.9, r0 = T.r, zc = T.zc;
  const parts = [];
  // fusoliera: sezioni dal muso alla coda (x, raggio, quota del centro)
  const ST = [[0.95, 0.006, -0.02], [0.91, 0.03, -0.012], [0.84, 0.06, -0.004], [0.74, 0.08, 0], [0.6, 1, 0], [-0.5, 1, 0], [-0.68, 0.82, 0.012],
    [-0.82, 0.55, 0.03], [-0.92, 0.28, 0.045], [-0.97, 0.1, 0.05]].map(([x, f, dz]) => [x * T.L / 2 / 0.97, f < 0.1 ? f * r0 / 0.085 : f * r0, zc + dz * k]);
  const N = 12, ring = ([x, rr, z]) => { const out = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; out.push([x, Math.cos(a) * rr, z + Math.sin(a) * rr * 1.04]); } return out; };
  const fus = { cen: [0, 0, zc], faces: [] };
  for (let s = 0; s < ST.length - 1; s++) {
    const A = ring(ST[s]), B = ring(ST[s + 1]);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, sm = Math.sin((i + 0.5) / N * Math.PI * 2), xm = (ST[s][0] + ST[s + 1][0]) / 2;
      let col = sm < -0.5 ? T.belly : sm < -0.22 ? T.livery : T.body, kind = null;
      if (xm > 0.72 * k && xm < 0.9 * k && sm > 0.1 && sm < 0.75) { col = '#26323f'; kind = 'cockpit'; }
      else if (T.windows && sm > 0.12 && sm < 0.5 && xm > -0.55 * k && xm < 0.66 * k) kind = 'win';
      else if (!T.windows && sm > -0.1 && sm < 0.5 && xm > 0.38 * k && xm < 0.62 * k) kind = 'door';
      fus.faces.push({ pts: [A[i], A[j], B[j], B[i]], col, kind });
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
  const S = T.span / 2, wz = zc - r0 * 0.55;
  for (const sg of [-1, 1]) {
    parts.push(slab([[0.24 * k, sg * 0.06, wz], [-0.2 * k, sg * 0.06, wz], [-0.36 * k, sg * S, wz + 0.04], [-0.2 * k, sg * S, wz + 0.04]], 0.016, T.wing, { tip: [-0.28 * k, sg * S, wz + 0.05], side: sg }));
    parts.push(slab([[-0.66 * k, sg * 0.03, zc + 0.03], [-0.86 * k, sg * 0.03, zc + 0.03], [-0.93 * k, sg * 0.34 * k, zc + 0.045], [-0.83 * k, sg * 0.34 * k, zc + 0.045]], 0.01, T.wing));
  }
  // deriva (piano verticale) con il colore della compagnia
  const fin = { cen: [-0.82 * k, 0, zc + 0.2 * k], faces: [] };
  const F = [[-0.58 * k, zc + 0.05], [-0.9 * k, zc + 0.05], [-0.97 * k, zc + 0.38 * k], [-0.82 * k, zc + 0.38 * k]];
  const fl = F.map(([x, z]) => [x, 0.01, z]), fr = F.map(([x, z]) => [x, -0.01, z]);
  fin.faces.push({ pts: fl, col: T.livery, kind: 'fin' }, { pts: fr.slice().reverse(), col: T.livery, kind: 'fin' });
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; fin.faces.push({ pts: [fl[i], fl[j], fr[j], fr[i]], col: shadeC(T.livery, -0.1) }); }
  parts.push(fin);
  // motori sotto le ali
  const eng = (y, x0, x1, rr, z) => {
    const R = [[x0, rr * 0.82], [x0 - 0.03, rr], [x1 + 0.04, rr * 0.92], [x1, rr * 0.6]], part = { cen: [(x0 + x1) / 2, y, z], faces: [] };
    const rg = ([x, q]) => { const o = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; o.push([x, y + Math.cos(a) * q, z + Math.sin(a) * q]); } return o; };
    for (let s = 0; s < R.length - 1; s++) { const A = rg(R[s]), B = rg(R[s + 1]); for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; part.faces.push({ pts: [A[i], A[j], B[j], B[i]], col: s === 0 ? T.livery : '#d3d7dc' }); } }
    part.faces.push({ pts: rg(R[0]), col: '#2a2e35', kind: 'intake' }, { pts: rg(R[R.length - 1]).reverse(), col: '#5a5f66' });
    return part;
  };
  const eY = T.engines === 4 ? [0.3, 0.58] : [0.33], er = r0 * 0.5;
  for (const y of eY) for (const sg of [-1, 1]) parts.push(eng(sg * y * k, (0.28 - y * 0.2) * k, (-0.02 - y * 0.2) * k, er, wz - er * 0.7));
  return (AIR_MODEL[type] = { parts, T, k });
}
// pose: { u, v, zt, yaw, pitch } nell'aeroporto (senza rotazione); SB_X/SB_Y/SB_B/SB_R e la rotazione del rettangolo già messi
function drawPlane(c, type, pose, opt = {}) {
  const M = airModel(type), T = M.T, k = M.k;
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw), cp = Math.cos(pose.pitch || 0), sp = Math.sin(pose.pitch || 0);
  const W = ([x, y, z]) => {   // modello -> mondo (u, v girati, z in tile)
    const x1 = x * cp - z * sp, z1 = x * sp + z * cp;
    const lu = pose.u + x1 * cy - y * sy, lv = pose.v + x1 * sy + y * cy;
    const [a, b] = rotUV(lu, lv, SB_R);
    return [a, b, (pose.zt || 0) + z1];
  };
  const S = w => iso(SB_X, SB_Y, w[0], w[1], SB_B + w[2] * SLOPE_LZ / STEP);
  const V = SHIP_VIEW, dot = w => w[0] * V[0] + w[1] * V[1] + w[2] * V[2];
  const fill = (pts, col, edge) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    if (edge && DETAIL) { c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 0.3; c.stroke(); } };
  // ombra a terra (sotto l'aereo, più chiara e spostata quando vola)
  if (opt.shadow !== false) {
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
  // carrello: ruote sotto il muso e sotto le ali (si ritira dopo il decollo)
  const gear = (pose.zt || 0) < 0.35;
  const legs = [];
  if (gear) for (const [x, y] of [[0.7 * k, 0], [-0.04 * k, 0.11 * k], [-0.04 * k, -0.11 * k]]) legs.push([x, y]);
  const drawLegs = far => { for (const [x, y] of legs) {
    const top = S(W([x, y, T.zc - T.r * 0.7])), bot = S(W([x, y, 0.012]));
    const isFar = dot(W([x, y, 0])) < dot(W([0, 0, 0])) - 0.02;
    if (isFar !== far) continue;
    c.strokeStyle = '#6a6f76'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(...top); c.lineTo(...bot); c.stroke();
    c.fillStyle = '#23262b'; c.beginPath(); c.ellipse(bot[0], bot[1], 1.1, 0.8, 0, 0, Math.PI * 2); c.fill();
  } };
  if (gear) { drawLegs(true); drawLegs(false); }   // ruote prima della fusoliera e delle ali: da sopra le coprono
  // pezzi dal più lontano al più vicino, dentro ogni pezzo le facce che si vedono dalla più lontana
  const items = M.parts.map(p => ({ p, d: dot(W(p.cen)) })).sort((a, b) => a.d - b.d);
  for (const { p } of items) {
    const cw = W(p.cen), faces = [];
    for (const f of p.faces) {
      const w = f.pts.map(W);
      let nx = 0, ny = 0, nz = 0, gx = 0, gy = 0, gz = 0;
      for (let i = 0; i < w.length; i++) { const a = w[i], b = w[(i + 1) % w.length];
        nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); gx += a[0]; gy += a[1]; gz += a[2]; }
      const l = Math.hypot(nx, ny, nz) || 1; let n = [nx / l, ny / l, nz / l];
      const g = [gx / w.length, gy / w.length, gz / w.length];
      if (n[0] * (g[0] - cw[0]) + n[1] * (g[1] - cw[1]) + n[2] * (g[2] - cw[2]) < 0) n = n.map(x => -x);
      if (dot(n) <= 0.005) continue;
      faces.push({ f, w, n, d: dot(g) });
    }
    faces.sort((a, b) => a.d - b.d);
    for (const { f, w, n } of faces) {
      const q = w.map(S);
      fill(q, shadeC(f.col, -0.12 + 0.12 * n[1] - 0.16 * n[0] + 0.16 * n[2]), f.kind !== 'win' && f.kind !== 'cockpit');
      if (!DETAIL) continue;
      const P = (s, t) => { const a = [q[0][0] + (q[1][0] - q[0][0]) * s, q[0][1] + (q[1][1] - q[0][1]) * s], b = [q[3][0] + (q[2][0] - q[3][0]) * s, q[3][1] + (q[2][1] - q[3][1]) * s]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
      if (f.kind === 'win' && FINE) {   // finestrini: una fila di puntini scuri lungo la fusoliera
        const len = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), cnt = Math.max(1, Math.round(len / 1.6));
        c.fillStyle = '#34465a';
        for (let i = 0; i < cnt; i++) { const t0 = (i + 0.3) / cnt, t1 = (i + 0.7) / cnt; fill([P(0.25, t0), P(0.75, t0), P(0.75, t1), P(0.25, t1)], '#34465a'); }
      } else if (f.kind === 'cockpit') fill([P(0.15, 0.25), P(0.85, 0.25), P(0.85, 0.75), P(0.15, 0.75)], 'rgba(140,190,225,0.55)');
      else if (f.kind === 'door' && FINE) { c.strokeStyle = shadeC(T.body, -0.35); c.lineWidth = 0.35; c.beginPath(); [P(0.1, 0.1), P(0.9, 0.1), P(0.9, 0.9), P(0.1, 0.9)].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke(); }
      else if (f.kind === 'fin') {   // marchio sulla deriva: una striscia chiara in diagonale
        fill([P(0.15, 0.35), P(0.55, 0.35), P(0.85, 0.75), P(0.45, 0.75)], type === 'pax' ? '#f4f6f8' : '#fff1dc');
        fill([P(0.25, 0.48), P(0.5, 0.48), P(0.66, 0.66), P(0.41, 0.66)], type === 'pax' ? '#f2c230' : '#3b3f46');
      }
    }
  }
  // luci di navigazione: rossa e verde alle punte delle ali, bianca che lampeggia sulla coda
  if (DETAIL && opt.lights) {
    animSeen = true;
    const blink = Math.sin(animT * 7 + (opt.seed || 0)) > 0.55;
    for (const [pt, col] of [[[-0.28 * k, T.span / 2, T.zc - T.r * 0.55 + 0.06], '#ff4b3e'], [[-0.28 * k, -T.span / 2, T.zc - T.r * 0.55 + 0.06], '#4dff7a'], [[-0.97 * k, 0, T.zc + 0.39 * k], '#ffffff']]) {
      const s = S(W(pt));
      if (col === '#ffffff' && !blink) continue;
      c.fillStyle = col; c.beginPath(); c.arc(s[0], s[1], 0.9, 0, Math.PI * 2); c.fill();
      if (blink) { c.fillStyle = col === '#ffffff' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.18)'; c.beginPath(); c.arc(s[0], s[1], 2.4, 0, Math.PI * 2); c.fill(); }
    }
  }
}
// riquadro a terra dell'aereo (per l'ordine con gli altri pezzi dell'aeroporto)
function planeBox(type, pose) {
  const T = PLANES[type], L = T.L / 2, S = T.span / 2, cy = Math.abs(Math.cos(pose.yaw)), sy = Math.abs(Math.sin(pose.yaw));
  const hu = L * cy + S * sy, hv = L * sy + S * cy;
  return [pose.u - hu * 0.85, pose.v - hv * 0.85, pose.u + hu * 0.85, pose.v + hv * 0.85];
}
function airPose(b, p) {
  const r = AIR_RUN.get(p.id);
  if (!r || r.state === 'parked') return { u: AIR.stands[p.stand], v: airStandV(p.type), zt: 0, yaw: -Math.PI / 2, pitch: 0, parked: true };
  if (r.state === 'away' || r.state === 'inbound') return null;
  return { u: r.u, v: r.v, zt: r.zt || 0, yaw: r.yaw, pitch: r.pitch || 0, moving: true };
}
const airInside = pose => pose.u > 0.2 && pose.u < AIR.W - 0.2 && (pose.zt || 0) < 1.2;
// aerei in volo fuori dall'aeroporto: sopra la città, dopo tutti i tile (render.js)
function drawAirTraffic(c) {
  const list = [];
  for (const b of game.buildings.values()) {
    if (b.kind !== 'airport' || !b.planes) continue;
    for (const p of b.planes) { const pose = airPose(b, p); if (pose && pose.moving) { animSeen = true; if (!airInside(pose)) list.push([b, p, pose]); } }
  }
  if (!list.length) return;
  list.sort((a, b) => (a[2].u + a[2].v) - (b[2].u + b[2].v));
  for (const [b, p, pose] of list) {
    withRotRect(AIR.W, AIR.H, () => {
      agSet(c, b.ax, b.ay, game.map[b.ay][b.ax].elev, b.rot || 0);
      const fade = pose.u > AIR.outU - 6 ? Math.max(0, (AIR.outU - pose.u) / 6) : pose.u < AIR.approachU + 4 ? Math.max(0, (pose.u - AIR.approachU) / 4) : 1;
      c.save(); c.globalAlpha *= fade; drawPlane(c, p.type, pose, { lights: true, seed: p.num }); c.restore();
    });
  }
}

// ---------- disegno dell'aeroporto ----------
const AIR_C = {
  grass: '#5ead49', apron: '#b9b6ad', asphalt: '#55585e', runway: '#43464b', line: '#f2f2ee', yellow: '#f0c330',
  glass: hflat('#8fc2de', '#6fa3c3', '#b4d8ec'), white: hflat('#eef0f2', '#c9cdd3', '#f7f8f9'), conc: hflat('#d6d3ca', '#b4b1a8', '#e4e1d8'),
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
  G([0.1, 1.85, 9.9, 4.42], AIR_C.apron);
  G([0.45, 4.45, 9.55, 5.05], AIR_C.asphalt);
  G([0.45, 4.9, 1.55, 5.5], AIR_C.asphalt); G([8.35, 4.9, 9.45, 5.5], AIR_C.asphalt);
  G([0.15, 5.4, 9.85, 6.6], AIR_C.runway);
  if (DETAIL) {
    for (let k = 1; k < 8; k++) GL([[0.1 + k * 1.225, 1.85], [0.1 + k * 1.225, 4.42]], 'rgba(0,0,0,0.12)', 0.4);   // giunti delle lastre
    GL([[0.1, 1.95], [9.9, 1.95]], '#f4f1e6', 0.5);                                                             // strada di servizio
    AIR.stands.forEach((us, i) => {   // piazzole: linea gialla di entrata, barra di arresto, numero
      const sv = airStandV(i === 3 ? 'cargo' : 'pax');
      GL([[us, AIR.taxiV], [us, AIR.noseV + 0.05]], AIR_C.yellow, 0.8);
      GL([[us - 0.25, AIR.noseV + 0.12], [us + 0.25, AIR.noseV + 0.12]], AIR_C.yellow, 1);
      GL([[us - 1.02, 2.02], [us - 1.02, 4.3]], 'rgba(244,241,230,0.8)', 0.4); GL([[us + 1.02, 2.02], [us + 1.02, 4.3]], 'rgba(244,241,230,0.8)', 0.4);
      void sv;
    });
    GL([[0.7, AIR.taxiV], [AIR.exitU + 0.4, AIR.taxiV]], AIR_C.yellow, 0.7);                               // mezzeria del rullaggio
    GL(airFillet([[AIR.stands[0], AIR.taxiV], [AIR.conn, AIR.taxiV], [AIR.conn, AIR.rwV]], 0.6).pts, AIR_C.yellow, 0.7);
    GL(airFillet([[AIR.exitU - 1, AIR.rwV], [AIR.exitU, AIR.rwV], [AIR.exitU, AIR.taxiV], [AIR.exitU - 1, AIR.taxiV]], 0.7).pts, AIR_C.yellow, 0.7);
    for (const u of [AIR.conn, AIR.exitU]) for (let k = 0; k < 4; k++) GL([[u - 0.42, 5.22 + k * 0.05], [u + 0.42, 5.22 + k * 0.05]], AIR_C.yellow, 0.5);   // linea d'attesa
    // pista: bordi bianchi, strisce della soglia, mezzeria tratteggiata, zone di contatto
    GL([[0.2, 5.48], [9.8, 5.48]], AIR_C.line, 0.6); GL([[0.2, 6.52], [9.8, 6.52]], AIR_C.line, 0.6);
    for (const [ua, dir] of [[0.3, 1], [9.7, -1]]) {
      for (let k = 0; k < 8; k++) { const v = 5.58 + k * 0.118; GP([[ua, v], [ua + dir * 0.55, v], [ua + dir * 0.55, v + 0.07], [ua, v + 0.07]], AIR_C.line); }
      for (const v of [5.68, 6.24]) GP([[ua + dir * 1.25, v], [ua + dir * 1.85, v], [ua + dir * 1.85, v + 0.08], [ua + dir * 1.25, v + 0.08]], AIR_C.line);
      // numeri della pista (09 / 27) a blocchi
      const n0 = ua + dir * 0.75;
      GP([[n0, 5.82], [n0 + dir * 0.32, 5.82], [n0 + dir * 0.32, 5.9], [n0, 5.9]], AIR_C.line);
      GP([[n0, 6.1], [n0 + dir * 0.32, 6.1], [n0 + dir * 0.32, 6.18], [n0, 6.18]], AIR_C.line);
    }
    for (let u = 2.4; u < 7.8; u += 0.55) GL([[u, AIR.rwV], [u + 0.3, AIR.rwV]], AIR_C.line, 0.6);
    // luci della pista e del rullaggio
    for (let u = 0.35; u < 9.8; u += 0.6) for (const v of [5.42, 6.58]) { const p = sbP(u, v, base); c.fillStyle = '#fffbe0'; c.fillRect(p[0] - 0.5, p[1] - 0.5, 1, 1); }
    for (let u = 0.7; u < 9.4; u += 0.7) for (const v of [4.47, 5.03]) { const p = sbP(u, v, base); c.fillStyle = '#4d8dff'; c.fillRect(p[0] - 0.45, p[1] - 0.45, 0.9, 0.9); }
    for (const u of [0.18, 9.82]) for (let v = 5.55; v < 6.5; v += 0.16) { const p = sbP(u, v, base); c.fillStyle = u < 1 ? '#5cff7a' : '#ff5a4e'; c.fillRect(p[0] - 0.5, p[1] - 0.5, 1, 1); }
    // strisce del parcheggio
    for (let u = 6.95; u < 9.8; u += 0.32) GL([[u, 0.02], [u, 0.26]], '#f4f1e6', 0.4);
  }
  // ---- pezzi ----
  // terminal (09/12 sera, l'utente: "l'edificio azzurro sta sopra all'altro"): due ali basse vetrate e in mezzo la sala
  // alta, tre volumi che si toccano senza entrare uno nell'altro (prima la sala attraversava il corpo lungo e i suoi
  // fianchi si vedevano sopra il tetto del terminal)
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
    { box: ac, h: 2.5, z: 15, col: hflat('#8d949c', '#727981', '#a5abb2') },   // impianti sul tetto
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
  const KB = [6.95, 0.36, 9.75, 1.82];
  parts.push({ box: KB, h: 20, col: hflat('#a9b3bd', '#8c96a1', '#bcc5ce'),
    doors: [{ face: '+v', a: 7.2, b: 9.5, z0: 0, z1: 15, color: '#c9ced4' }, { face: '+v', a: 7.0, b: 9.7, z0: 16.5, z1: 19.2, color: '#e2761f' },
      { face: '-v', a: 7.0, b: 9.7, z0: 16.5, z1: 19.2, color: '#e2761f' }, { face: '-v', a: 7.4, b: 7.8, z0: 0, z1: 7, color: '#5d656e' },
      { face: '+u', a: 0.6, b: 1.6, z0: 6, z1: 10, color: '#9fd3e8' }, { face: '-u', a: 0.6, b: 1.6, z0: 6, z1: 10, color: '#9fd3e8' },
      { face: '+u', a: 1.55, b: 1.72, z0: 0, z1: 6.5, color: '#4d5560' }, { face: '-u', a: 1.55, b: 1.72, z0: 0, z1: 6.5, color: '#4d5560' }],
    roof: { rh: 7, roof: '#9aa3ad', back: '#86909a', cross: false },
    after(bx, top) { agRibs(KB, 0, 16, 0.12, '#6c7680', 0.3); if (DETAIL && sbSeen('+v')) for (let a = 7.35; a < 9.5; a += 0.25) aline(c, agP(a, KB[3], 0.5), agP(a, KB[3], 14.5), '#9ea4ab', 0.6); } });
  // container cargo (ULD) e carrello accanto all'hangar
  parts.push({ group: [
    { box: [9.45, 2.0, 9.72, 2.22], h: 6, col: hflat('#c9ccd0', '#a7abb1', '#d9dcdf'), doors: [{ face: '+v', a: 9.48, b: 9.69, z0: 0.6, z1: 5.4, color: '#8d939a' }] },
    { box: [9.47, 2.02, 9.7, 2.2], h: 5, z: 6, col: hflat('#e2761f', '#b85e18', '#ef8a37') },
    { box: [9.45, 2.3, 9.72, 2.52], h: 6, col: hflat('#3f6fa8', '#30588a', '#4d80bb') },
  ] });
  // cartelli gialli e neri delle linee d'attesa (tra il rullaggio e la pista)
  for (const u of [1.75, 8.15]) parts.push({ box: [u - 0.08, 5.18, u + 0.08, 5.22], h: 2.2, z: 0.8, col: hflat('#f2c230', '#c99a1e', '#2a2c30'), after(bx, top) {   // cartellino basso
    if (!DETAIL) return;
    for (const [face, fv] of [['+v', 5.22], ['-v', 5.18]]) if (sbSeen(face)) sbFill(c, [agP(u - 0.07, fv, 1.0), agP(u - 0.01, fv, 1.0), agP(u - 0.01, fv, 2.8), agP(u - 0.07, fv, 2.8)], '#1d1f23');
  } });
  // recinzione lungo il bordo esterno della pista
  parts.push({ box: [0.1, 6.93, 9.9, 6.97], h: 4, draw() {
    if (!DETAIL) return;
    aline(c, agP(0.1, 6.95, 3.5), agP(9.9, 6.95, 3.5), '#8a9098', 0.6); aline(c, agP(0.1, 6.95, 1.8), agP(9.9, 6.95, 1.8), 'rgba(138,144,152,0.6)', 0.4);
    for (let u = 0.1; u <= 9.91; u += 0.5) aline(c, agP(u, 6.95, 0), agP(u, 6.95, 3.8), '#6a7078', 0.6);
  } });
  // lampioni del piazzale e manica a vento
  for (const u of [2.5, 4.7, 7.0]) parts.push(agLamp(u, 1.9, 18));
  parts.push({ box: [4.97, 6.82, 5.03, 6.88], h: 12, draw() {   // manica a vento oltre la pista
    if (!DETAIL) return;
    const p0 = agP(5, 6.85, 0), p1 = agP(5, 6.85, 12); aline(c, p0, p1, '#5a5f66', 0.8);
    const tip = agP(5.32, 6.82, 10.5);
    sbFill(c, [p1, agP(5, 6.85, 10.4), tip, agP(5.32, 6.82, 11.2)], '#f07a2a');
    for (const t of [0.33, 0.66]) aline(c, agP(5 + 0.32 * t, 6.85 - 0.03 * t, 12 - 1.5 * t), agP(5 + 0.32 * t, 6.85 - 0.03 * t, 10.4 + 0.1 * t), '#f4f4f0', 0.9);
  } });
  // aerei a terra (anche quelli che decollano o atterrano sopra la pista dell'aeroporto)
  if (b && b.planes) for (const p of b.planes) {
    const pose = airPose(b, p);
    if (!pose || !airInside(pose)) continue;
    const zpx = (pose.zt || 0) * SLOPE_LZ, fin = (PLANES[p.type].zc + 0.4) * SLOPE_LZ;
    parts.push({ box: planeBox(p.type, pose), z: zpx, h: fin, draw: () => {
      drawPlane(c, p.type, pose, { lights: !!pose.moving, seed: p.num });
      if (pose.parked && DETAIL) airStairs(c, p.type, pose);   // scaletta e carrelli dal lato che si vede: davanti all'aereo
    } });
  }
  drawParts2(c, ax, ay, base, r, parts);
}); }
// scaletta d'imbarco accanto alla porta davanti (aereo fermo al gate)
function airStairs(c, type, pose) {
  const T = PLANES[type], k = T.L / 1.9, cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  const L = (x, y, z) => { const lu = pose.u + x * cy - y * sy, lv = pose.v + x * sy + y * cy; return agP(lu, lv, z * SLOPE_LZ); };
  // la scaletta sta dal lato che si vede (quello più vicino allo schermo)
  const lat = rotVec(-sy, cy, SB_R), side = lat[0] + lat[1] > 0 ? 1 : -1;
  const x0 = 0.5 * k, yb = side * (T.r + 0.02), yf = side * (T.r + 0.3), zt = T.zc + T.r * 0.2;
  // trattorino dei bagagli con due carrelli, dietro l'ala dallo stesso lato (disegnati prima della scaletta)
  const lx = rotVec(cy, sy, SB_R), ly = rotVec(-sy, cy, SB_R);
  const seeX = (lx[0] + lx[1]) > 0 ? 1 : -1, seeY = (ly[0] + ly[1]) > 0 ? 1 : -1;
  const lbox = (xa, xb, ya, yb2, za, zb, col) => {   // scatola nelle coordinate dell'aereo: solo le facce che si vedono
    const fx = seeX > 0 ? xb : xa, fy = seeY > 0 ? Math.max(ya, yb2) : Math.min(ya, yb2), y0 = Math.min(ya, yb2), y1 = Math.max(ya, yb2);
    sbFill(c, [L(fx, y0, za), L(fx, y1, za), L(fx, y1, zb), L(fx, y0, zb)], shadeC(col, -0.18));
    sbFill(c, [L(xa, fy, za), L(xb, fy, za), L(xb, fy, zb), L(xa, fy, zb)], shadeC(col, -0.06));
    sbFill(c, [L(xa, y0, zb), L(xb, y0, zb), L(xb, y1, zb), L(xa, y1, zb)], shadeC(col, 0.12));
  };
  const yc = side * (T.r + 0.24), items = [[-0.56 * k, '#f2c230', 0.07, 0.05], [-0.44 * k, '#9aa0a7', 0.08, 0.045], [-0.32 * k, '#9aa0a7', 0.08, 0.045]];
  const order = seeX > 0 ? items : items.slice().reverse();
  for (const [x, col, len, hh] of order) {
    sbFill(c, [L(x - len / 2, yc - 0.04, 0), L(x + len / 2, yc - 0.04, 0), L(x + len / 2, yc + 0.04, 0), L(x - len / 2, yc + 0.04, 0)], 'rgba(0,0,0,0.16)');
    lbox(x - len / 2, x + len / 2, yc - 0.035, yc + 0.035, 0.008, hh, col);
    if (col !== '#f2c230') lbox(x - len / 2 + 0.01, x + len / 2 - 0.01, yc - 0.028, yc + 0.028, hh, hh + 0.04, ['#3a6fb0', '#c0392b', '#4a8a3a'][Math.abs(Math.round(x * 50)) % 3]);   // valigie
  }
  sbFill(c, [L(x0, yb, 0), L(x0 + 0.1, yb, 0), L(x0 + 0.1, yf, 0), L(x0, yf, 0)], 'rgba(0,0,0,0.18)');
  sbFill(c, [L(x0, yb, zt), L(x0 + 0.1, yb, zt), L(x0 + 0.1, yf, 0.01), L(x0, yf, 0.01)], '#e6e8ea');
  aline(c, L(x0, yb, zt + 0.04), L(x0, yf, 0.05), '#8a9098', 0.5);
}

// ---------- pannello ----------
function airportSection(box, b) {
  if (!b.planes) b.planes = [];
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  box.appendChild(liveText('div', 'pnote', () => TR('Passeggeri in attesa: {n} · merce da spedire: {m}', { n: Math.floor(b.waiting || 0), m: sumOf(b.store) })));
  if (!b.planes.length) box.appendChild(E('div', 'pnote', TR('Nessun aereo: compra un aereo passeggeri o cargo e mettilo in viaggio.')));
  for (const p of b.planes) {
    const row = E('div', 'pdest-row');
    row.style.flexWrap = 'wrap';   // il testo sopra, i pulsanti sotto
    const name = liveText('span', null, () => (p.type === 'pax' ? '✈️ ' : '📦 ') + TR(PLANES[p.type].name) + ' ' + p.num + ' — ' + airPlaneText(b, p) + ' · ' + TR('voli: {n}', { n: p.flights || 0 }));
    name.style.flex = '1 1 100%'; name.style.marginBottom = '3px';
    row.appendChild(name);
    const go = E('button', 'pbuy', p.active ? TR('⏸ Ferma') : TR('▶ Metti in viaggio'));
    go.onclick = () => { p.active = !p.active; game.dirty = true; renderPanel(); };
    const sell = E('button', 'pbuy', TR('Vendi'));
    sell.title = TR('Vendi l\'aereo (metà prezzo): solo quando è al gate');
    sell.onclick = () => { if (airportSell(b, p)) { updateHud(); renderPanel(); } else toast(TR('Puoi vendere un aereo solo quando è al gate.')); };
    row.append(go, sell);
    box.appendChild(row);
  }
  if (b.planes.length < AIR.max) for (const type of ['pax', 'cargo']) {
    const btn = E('button', 'pupgrade', TR('+ {name} ({c})', { name: TR(PLANES[type].name), c: money(PLANES[type].cost) }));
    btn.onclick = () => { if (airportBuy(b, type)) { updateHud(); renderPanel(); requestDraw(); } };
    box.appendChild(btn);
  }
  box.appendChild(E('div', 'pnote', TR('Passeggeri: biglietti da {t} € a persona (fino a {p} per volo). Cargo: manda qui la merce con i furgoni, l\'aereo la vende fuori città (fino a {q} per volo). Ogni volo costa {a} € (passeggeri) o {b} € (cargo).', { t: PLANES.pax.ticket, p: PLANES.pax.cap, q: PLANES.cargo.cap, a: PLANES.pax.flight, b: PLANES.cargo.flight })));
}
