// ---------- Traghetti (0.55.0, 23/12, l'utente: "metti anche traghetti") ----------
// Terminal 3x2 in riva all'acqua (il retro sull'acqua, come il porto e l'idroelettrica). Ogni terminal ha una
// destinazione (`b.ferryTo`, salvata; appena costruito sceglie da solo il terminal più vicino raggiungibile via acqua,
// nel pannello si cambia) e un traghetto che fa avanti e indietro: attracca di fianco, resta fermo FERRY.stop s
// mentre la gente sale e scende, e riparte. I terminal collegati fanno una rete: chi abita entro FERRY.walk tile da un
// terminal va a lavorare, a scuola o a fare la spesa vicino a un altro terminal della stessa rete in traghetto
// (biglietto alla città, niente auto), e la casa è un po' più felice. I traghetti non si salvano (ripartono dal
// terminal). Nave disegnata in vehicles.js (drawShip con shipType 'ferry').
const FERRY = { walk: 8, ticket: 4, speed: 1.25, stop: 6, upkeep: 20, happy: 3 };
const FERRY_K = 1.9, FERRY_HL = 0.46 * FERRY_K, FERRY_HW = 0.115 * FERRY_K;
const FR = { map: null, routes: new Map(), cost: 0 };   // rotte via acqua ricordate (da, a, versione del terreno)

function ferryRoute(a, b) {
  if (FR.map !== game.map) { FR.map = game.map; FR.routes = new Map(); }
  const k = a.id + '>' + b.id + '|' + (game.terrVer || 0) + '|' + (game.bridges ? game.bridges.size : 0);
  if (!FR.routes.has(k)) { const s = dockTiles(a), g = dockTiles(b); FR.routes.set(k, s.length && g.length ? waterRoute(s, g) : null); }
  return FR.routes.get(k);
}
function ferryTerminals() { return [...game.buildings.values()].filter(b => b.kind === 'ferryTerminal' && !b.build); }
function ferryReachable(b) {
  return ferryTerminals().filter(o => o !== b && ferryRoute(b, o)).map(o => [Math.hypot(o.ax - b.ax, o.ay - b.ay), o]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
}
// terminal costruito (game.js useTool): sceglie da solo la destinazione, e la dà anche a chi non ne aveva una
function onFerryBuilt(b) {
  const r = ferryReachable(b);
  if (r.length) { b.ferryTo = r[0].id; if (!game.buildings.get(r[0].ferryTo)) r[0].ferryTo = b.id; }
  ferryChanged();
}
function onFerryRemoved(b) {
  vehicles = vehicles.filter(v => !(v.shipType === 'ferry' && (v.ferry === b.id || v.from === b.id || v.to === b.id)));
  for (const o of game.buildings.values()) if (o.kind === 'ferryTerminal' && o.ferryTo === b.id) { const r = ferryReachable(o).filter(t => t !== b); o.ferryTo = r.length ? r[0].id : null; }
  ferryChanged();
}
function ferryChanged() { game.ferryVer = (game.ferryVer || 0) + 1; }
// destinazione attiva: c'è, è un terminal finito e ci si arriva via acqua
function ferryDest(b) {
  const d = b.ferryTo && game.buildings.get(b.ferryTo);
  return d && d.kind === 'ferryTerminal' && !d.build && d !== b && ferryRoute(b, d) ? d : null;
}
function ferryActive(b) { return !b.build && (b.workers || 0) > 0 && !!ferryDest(b); }
function buildFerryNet() {
  const T = ferryTerminals(), par = new Map(), find = k => { while (par.get(k) !== k) { par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
  for (const t of T) { par.set(t.id, t.id); t._fs = 0; }
  for (const t of T) if (ferryActive(t)) { const d = ferryDest(t); par.set(find(t.id), find(d.id)); t._fs = 1; d._fs = 1; }
  const near = new Map(), nst = new Map(), walk = FERRY.walk * lawFx('walk'), served = T.filter(t => t._fs);
  if (served.length) for (const b of game.buildings.values()) {
    if (BUILDINGS[b.kind].infra || b.kind === 'ferryTerminal') continue;
    let set = null, best = Infinity;
    for (const t of served) {
      if (Math.abs(t.ax - b.ax) > walk + 5 || Math.abs(t.ay - b.ay) > walk + 5) continue;
      const dd = distHome(t, b);
      if (dd > walk) continue;
      (set || (set = new Set())).add(find(t.id));
      if (dd < best) { best = dd; nst.set(b.id, t.id); }
    }
    if (set) near.set(b.id, set);
  }
  game.ferryNet = { map: game.map, ver: game.ferryVer, timer: 5, near, nst };
}
function ferryLinked(h, b) {
  const N = game.ferryNet;
  if (!N || N.map !== game.map) return false;
  const a = N.near.get(h.id), c = a && N.near.get(b.id);
  if (!c || N.nst.get(h.id) === N.nst.get(b.id)) return false;
  for (const k of a) if (c.has(k)) return true;
  return false;
}
function ferryNear(b) { const N = game.ferryNet; return !!(N && N.map === game.map && N.near.has(b.id)); }
// un viaggio in traghetto (traffic.js): biglietto, gente che aspetta al terminal e che scende all'arrivo
function ferryRide(h, dest) {
  const N = game.ferryNet, t0 = game.buildings.get(N.nst.get(h.id)), t1 = game.buildings.get(N.nst.get(dest.id));
  const earn = FERRY.ticket * lawFx('fare');
  if (earn) { game.money += earn; noteMoney('ferry', earn); }
  if (t0) t0.fRiders = (t0.fRiders || 0) + 1;
  if (t1) t1._fa = Math.min(12, (t1._fa || 0) + 1);
}
function ferryAlight(t) {
  const n = Math.min(3, t._fa || 0);
  if (!n || typeof peds === 'undefined') return;
  t._fa -= n;
  const doors = pedDoors(t);
  if (!doors.length) return;
  for (let i = 0; i < n && peds.length < PEDS.max; i++) {
    const walk = planWalk({ b: t, doors }, typeof busWorkWeight === 'function' ? busWorkWeight : pedTarget, 1);
    if (!walk) return;
    const p = newPed(pedPoints(walk)); p.bag = Math.random() < 0.5; peds.push(p);
  }
}
// traghetto da a a b (owner = terminal che lo manda); all'arrivo resta fermo e torna indietro
function spawnFerry(owner, a, b, hold) {
  const route = ferryRoute(a, b);
  if (!route) return null;
  const oid = owner.id, aid = a.id, bid = b.id;
  return spawnVehicle({ kind: 'ship', shipType: 'ferry', ferry: oid, from: aid, to: bid, load: 0, tiles: route, pts: shipPath(a, b, route), speed: FERRY.speed, hold,
    arrive() {
      const B = game.buildings.get(bid), A = game.buildings.get(aid), O = game.buildings.get(oid);
      if (B) ferryAlight(B);
      if (O && A && B && ferryActive(O) && ferryDest(O) === (O === A ? B : A)) spawnFerry(O, B, A, FERRY.stop);
    },
    cancel() {} });
}
// da economyUpdate: rete ogni 5 s, un traghetto per ogni terminal attivo, manutenzione
function ferryUpdate(dt) {
  if (!game.buildings) return;
  const N0 = game.ferryNet;
  if (!N0 || N0.map !== game.map || N0.ver !== game.ferryVer || ((N0.timer -= dt) <= 0 && heavyTurn())) buildFerryNet();
  let n = 0;
  for (const t of game.buildings.values()) {
    if (t.kind !== 'ferryTerminal') continue;
    const mine = vehicles.filter(v => v.shipType === 'ferry' && v.ferry === t.id);
    if (!ferryActive(t)) { if (mine.length) vehicles = vehicles.filter(v => !mine.includes(v)); continue; }
    const d = ferryDest(t);
    for (const v of mine) if (v.from !== d.id && v.to !== d.id) vehicles = vehicles.filter(o => o !== v);   // destinazione cambiata
    if (ferryDest(d) === t && d.id < t.id && ferryActive(d)) { if (mine.length) vehicles = vehicles.filter(v => !mine.includes(v)); continue; }   // A <-> B: basta il traghetto di uno dei due
    if (!vehicles.some(v => v.shipType === 'ferry' && v.ferry === t.id)) spawnFerry(t, t, d, 2);
    n++;
  }
  FR.cost += FERRY.upkeep / 60 * n * dt;
  if (FR.cost >= 20) { const c = Math.round(FR.cost); FR.cost -= c; game.money -= c; noteMoney('ferry', -c); }
}
// pannello del terminal (panel.js)
function ferrySection(box, b) {
  if (b.kind !== 'ferryTerminal') {
    if (!BUILDINGS[b.kind].infra && ferryNear(b)) box.appendChild(el('div', 'pnote', TR('⛴ Terminal dei traghetti vicino: ci si va a lavorare anche dall\'altra parte dell\'acqua.')));
    return;
  }
  const d = ferryDest(b), opts = ferryReachable(b);
  box.appendChild(el('div', 'plabel', TR('Traghetto')));
  box.appendChild(el('div', 'pnote', d ? TR('Destinazione: {b} ({n} tile)', { b: buildingName(d), n: Math.round(Math.hypot(d.ax - b.ax, d.ay - b.ay)) })
    : opts.length ? TR('Nessuna destinazione: scegline una.') : TR('Nessun altro terminal raggiungibile via acqua: costruiscine un altro sulla stessa acqua.')));
  if (opts.length > (d ? 1 : 0)) {
    const btn = el('button', 'pupgrade', d ? TR('⛴ Cambia destinazione') : TR('⛴ Scegli la destinazione'));
    btn.onclick = () => { const i = opts.indexOf(d); b.ferryTo = opts[(i + 1) % opts.length].id; ferryChanged(); game.dirty = true; if (typeof refreshPanel === 'function') refreshPanel(); else openBuildingPanel(b); };
    box.appendChild(btn);
  }
  box.appendChild(liveText('div', 'pnote', () => { const v = vehicles.find(o => o.shipType === 'ferry' && o.ferry === b.id); return v ? (v.hold > 0 ? TR('Il traghetto è attraccato: sale e scende la gente.') : TR('Il traghetto è in viaggio.')) : (b.workers > 0 ? '' : TR('Senza lavoratori il traghetto non parte.')); }));
  box.appendChild(liveText('div', 'prow', () => TR('Passeggeri partiti da qui: {n}', { n: b.fRiders || 0 })));
  box.appendChild(el('div', 'pnote', TR('Biglietto {t} € a viaggio · manutenzione {m} al minuto.', { t: FERRY.ticket, m: money(FERRY.upkeep) })));
}

// ---------- Disegno: terminal 3x2 (retro -v sull'acqua) ----------
// banchina di cemento con il bordo giallo e le bitte, passerella coperta che va dalla sala d'attesa al traghetto,
// sala d'attesa di vetro con il tetto a onda e l'insegna con la nave, biglietteria, panchine, parcheggio
function drawFerryTerminal(c, ax, ay, base, r) { withRotRect(3, 2, () => drawFerryTerminal1(c, ax, ay, base, r)); }
function drawFerryTerminal1(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#d8d2c4');
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 0.36], r, '#b9b4aa');   // banchina
  groundRect(c, ax, ay, base, [2.05, 1.42, 2.95, 1.95], r, '#7d8187');   // parcheggio
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[0.04, 0.06], [2.96, 0.06]], '#f2c230', 1.2);
    for (let u = 0.2; u < 2.95; u += 0.25) groundLine(c, ax, ay, base, r, [[u, 0.06], [u, 0.36]], '#a8a398', 0.4);
    for (const u of [2.35, 2.65]) groundLine(c, ax, ay, base, r, [[u, 1.48], [u, 1.92]], '#e8e8e8', 0.5);
    for (let k = 1; k < 8; k++) groundLine(c, ax, ay, base, r, [[0.04, 0.36 + k * 0.2], [2.0, 0.36 + k * 0.2]], '#c9c2b4', 0.4);
  }
  const HALL = [0.25, 0.62, 1.95, 1.4], TEAL = '#1f8fa8';
  const bitta = u => ({ box: [u - 0.03, 0.1, u + 0.03, 0.16], h: 2, cyl: true, col: { l: '#3a3f47', r: '#2a2f35', t: '#4a4f57' } });
  drawParts2(c, ax, ay, base, r, [
    bitta(0.25), bitta(0.9), bitta(2.1), bitta(2.75),
    // sala d'attesa: vetrate azzurre con i montanti, zoccolo, porte
    { box: HALL, h: 11, col: { l: 'rgba(150,205,228,0.9)', r: 'rgba(120,180,208,0.9)', t: '#e8eef2', plain: true }, doors: [
      { face: '+v', a: 0.95, b: 1.25, z0: 0, z1: 6.5, color: '#2f4f66' },
    ], after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) {
        const [a, b2] = agFaceSpan(f, HALL), n = Math.round((b2 - a) / 0.14);
        winGlow(R_C, [agFacePt(f, HALL, a, 1.2), agFacePt(f, HALL, b2, 1.2), agFacePt(f, HALL, b2, 11), agFacePt(f, HALL, a, 11)]);
        for (let k = 1; k < n; k++) { const t = a + (b2 - a) * k / n; enLn(agFacePt(f, HALL, t, 0), agFacePt(f, HALL, t, 11), '#e8eef2', 0.6); }
        enLn(agFacePt(f, HALL, a, 7.5), agFacePt(f, HALL, b2, 7.5), '#e8eef2', 0.5);
        trRect(f, HALL, a, b2, 0, 1.2, '#c9c4b8');
      }
    } },
    // tetto a onda bianco che sporge, con la fascia verde acqua
    { box: [0.16, 0.54, 2.04, 1.5], h: 2.2, z: 11, draw() {
      const c2 = R_C, U0 = 0.16, U1 = 2.04, V0 = 0.54, V1 = 1.5, n = 12, Z = k => 11 + 1.2 + Math.sin(k / n * Math.PI * 2) * 0.9;
      const P = (u, v, z) => agP(u, v, z);
      for (let k = 0; k < n; k++) {   // spicchi del tetto lungo u
        const u0 = U0 + (U1 - U0) * k / n, u1 = U0 + (U1 - U0) * (k + 1) / n;
        sbFill(c2, [P(u0, V0, Z(k)), P(u1, V0, Z(k + 1)), P(u1, V1, Z(k + 1)), P(u0, V1, Z(k))], Z(k + 1) > Z(k) ? '#f4f6f7' : '#dde3e6');
      }
      for (const v of [V0, V1]) { const seen = v === V1 ? sbSeen('+v') : sbSeen('-v'); if (!seen) continue;
        for (let k = 0; k < n; k++) { const u0 = U0 + (U1 - U0) * k / n, u1 = U0 + (U1 - U0) * (k + 1) / n; sbFill(c2, [P(u0, v, Z(k) - 1.1), P(u1, v, Z(k + 1) - 1.1), P(u1, v, Z(k + 1)), P(u0, v, Z(k))], TEAL); } }
      for (const u of [U0, U1]) { const seen = u === U1 ? sbSeen('+u') : sbSeen('-u'); if (seen) sbFill(c2, [P(u, V0, Z(u === U0 ? 0 : n) - 1.1), P(u, V1, Z(u === U0 ? 0 : n) - 1.1), P(u, V1, Z(u === U0 ? 0 : n)), P(u, V0, Z(u === U0 ? 0 : n))], TEAL); }
    } },
    // insegna con la nave, sopra l'entrata
    { box: [0.92, 1.44, 1.28, 1.47], h: 3.4, z: 14, col: { l: TEAL, r: '#17707f', t: '#2aa5bf', plain: true }, doors: ['+v', '-v'].map(f => ({ face: f, a: 0.93, b: 1.27, z0: 0.3, z1: 3.1, color: '#fff', paint(c2, P) {
      const k = winKeyColor({}) || '#ffffff';
      sbFill(c2, [P(0.12, 0.35), P(0.88, 0.35), P(0.75, 0.12), P(0.25, 0.12)], k);
      sbFill(c2, [P(0.32, 0.35), P(0.68, 0.35), P(0.62, 0.62), P(0.38, 0.62)], k);
      sbFill(c2, [P(0.46, 0.62), P(0.56, 0.62), P(0.56, 0.86), P(0.46, 0.86)], k);
    } })) },
    // passerella coperta sui pali: dal retro della sala alla banchina, a metà del traghetto attraccato (u 1.5)
    { box: [1.33, 0.08, 1.63, 0.62], h: 10, draw() {
      const c2 = R_C, Z0 = 5, Z1 = 9, U0 = 1.33, U1 = 1.63, V0 = 0.08, V1 = 0.62;
      for (const v of [0.14, 0.5]) for (const u of [U0 + 0.03, U1 - 0.03]) enLn(agP(u, v, 0), agP(u, v, Z0), '#6a7078', 0.8);
      sbFill(c2, [agP(U0, V0, Z0), agP(U1, V0, Z0), agP(U1, V1, Z0), agP(U0, V1, Z0)], '#8a9098');
      const fe = sbSeen('-v') ? V0 : null;
      if (fe !== null) sbFill(c2, [agP(U0, fe, Z0), agP(U1, fe, Z0), agP(U1, fe, Z1), agP(U0, fe, Z1)], '#2f4f66');
      for (const fu of [U0, U1]) if (sbSeen(fu === U1 ? '+u' : '-u')) {
        sbFill(c2, [agP(fu, V0, Z0), agP(fu, V1, Z0), agP(fu, V1, Z1), agP(fu, V0, Z1)], fu === U1 ? 'rgba(160,210,230,0.9)' : 'rgba(140,190,215,0.9)');
        if (DETAIL) for (let k = 1; k < 4; k++) { const v = V0 + (V1 - V0) * k / 4; enLn(agP(fu, v, Z0), agP(fu, v, Z1), '#e8eef2', 0.5); }
      }
      sbFill(c2, [agP(U0 - 0.02, V0 - 0.02, Z1), agP(U1 + 0.02, V0 - 0.02, Z1), agP(U1 + 0.02, V1, Z1), agP(U0 - 0.02, V1, Z1)], '#f4f6f7');
      if (DETAIL) for (const fu of [U0 - 0.02, U1 + 0.02]) if (sbSeen(fu > 1.5 ? '+u' : '-u')) enLn(agP(fu, V0 - 0.02, Z1), agP(fu, V1, Z1), TEAL, 0.9);
    } },
    // biglietteria e panchine davanti
    { box: [0.3, 1.55, 0.52, 1.72], h: 6.5, col: { l: '#f4f6f7', r: '#d6dadd', t: '#e3e8ea', plain: true }, doors: [{ face: '+v', a: 0.33, b: 0.49, z0: 3, z1: 5, color: '#9fd3e8' }, { face: '+u', a: 1.58, b: 1.69, z0: 3, z1: 5, color: '#9fd3e8' }], after(bx, top) { if (DETAIL && sbSeen('+v')) trRect('+v', [0.3, 1.55, 0.52, 1.72], 0.3, 0.52, 5.4, 6.3, TEAL); } },
    bench(0.85, 1.62, true), bench(1.5, 1.62, true),
    parkBin(1.85, 1.62),
    agVehicle('car', 2.2, 1.68, true), agVehicle('car', 2.8, 1.68, true, '#3f6fd9'),
    agLamp(2.0, 1.95, 13), agLamp(0.08, 0.5, 13), agLamp(2.92, 0.5, 13),
  ]);
}
