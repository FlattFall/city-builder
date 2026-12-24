// ---------- Taxi (0.61.0, 24/12, richiesta dell'utente dopo il confronto con Cities: Skylines II: "il deposito dei taxi
// che serve per le persone che vengono dall'aeroporto, o per andare negli hotel, o per andare alla stazione dei treni") ----------
// Deposito dei taxi (2x2, 4 tassisti): fino a TAXI.cars taxi in giro insieme. Servono un AEROPORTO o una STAZIONE dei treni
// entro TAXI.radius tile (i "posti di chiamata", taxiHubs): lì la gente che arriva o parte chiede un taxi (b.taxiQ, che
// cresce con i passeggeri: taxiNote da airport.js e trains.js). Le corse (taxiCall): dal posto di chiamata a un hotel o a
// una casa, e da un hotel o da una casa al posto di chiamata. Un taxi fa tre tratti (taxiRide): dal deposito a chi
// chiama, lì si ferma TAXI.pick secondi (salgono), va a destinazione, si ferma TAXI.drop (scendono e pagano: taxiPay),
// torna al deposito. I taxi in giro si contano dai veicoli veri (taxiOut): niente contatori da tenere in ordine.
// Soldi: corsa = TAXI.base + TAXI.perTile x tile di strada (un po' di più con più persone), manutenzione TAXI.upkeep al
// minuto per deposito che lavora; tutto nella voce 'taxi' della finestra Produzione. Gli hotel serviti (deposito che
// lavora e un posto di chiamata nella sua zona) hanno il TAXI.hotelBoost di ospiti in più (taxiHotelMul, tourism.js).
const TAXI = { radius: 30, cars: 3, every: 4, pick: 3, drop: 2.5, base: 6, perTile: 0.25, upkeep: 9, hotelBoost: 1.15, share: 0.25, qMax: 30, bill: 20 };
const TAXI_YEL = '#f2c21f';
const isTaxiHub = b => (b.kind === 'airport' || b.kind === 'trainStation') && !b.build;
function taxiWorks(d) { return d.kind === 'taxiDepot' && !d.build && !d.fire && !d.dmg && staffOf(d) > 0; }
function taxiDepots() { const L = []; for (const b of game.buildings.values()) if (taxiWorks(b)) L.push(b); return L; }
function taxiOut(d) { let n = 0; for (const v of vehicles) if (v.kind === 'taxi' && v.from === d.id) n++; return n; }
function taxiCovers(d, b) { return distHome(d, b) <= TAXI.radius; }
// aeroporti e stazioni nella zona del deposito (o di un edificio finto { kind, ax, ay, rot }: l'anteprima)
function taxiHubs(d) { const L = []; for (const b of game.buildings.values()) if (isTaxiHub(b) && taxiCovers(d, b)) L.push(b); return L; }
// il deposito che lavora più vicino tra quelli che arrivano a b
function taxiFor(b) {
  let best = null, bd = Infinity;
  for (const d of game.buildings.values()) { if (!taxiWorks(d)) continue; const k = distHome(d, b); if (k <= TAXI.radius && k < bd) { bd = k; best = d; } }
  return best;
}
// hotel servito dai taxi: un deposito che lavora lo copre e nella zona di quel deposito c'è un aeroporto o una stazione
function taxiHotelMul(b) {
  const T = game.taxi;
  if (!T || T.map !== game.map || !T.hotels) return 1;
  return T.hotels.has(b.id) ? TAXI.hotelBoost : 1;
}
function taxiState() {
  if (!game.taxi || game.taxi.map !== game.map) game.taxi = { map: game.map, t: 0, acc: 0, hotels: new Set(), rides: 0, earned: 0 };
  return game.taxi;
}
// passeggeri arrivati (o partiti) da un aeroporto o da una stazione: una parte chiede un taxi
function taxiNote(b, n) { if (n > 0 && isTaxiHub(b)) b.taxiQ = Math.min(TAXI.qMax, (b.taxiQ || 0) + n * TAXI.share); }
function taxiTick(dt) {
  const T = taxiState();
  T.acc += dt;
  if (T.acc >= TAXI.bill) {   // manutenzione
    const n = taxiDepots().length, cost = Math.round(n * TAXI.upkeep * T.acc / 60);
    T.acc = 0;
    if (cost > 0) { game.money -= cost; noteMoney('taxi', -cost); }
  }
  if ((T.t += dt) < TAXI.every) return;
  T.t = 0;
  const deps = taxiDepots(), hotels = new Set();
  for (const d of deps) {
    const hubs = taxiHubs(d).filter(h => accessTiles(h).length);
    d._hubs = hubs.length;
    if (!hubs.length) continue;
    const hs = [];
    for (const b of game.buildings.values()) if (b.kind === 'hotel' && !b.build && taxiCovers(d, b)) { hotels.add(b.id); if ((b.guests || 0) > 0 && accessTiles(b).length) hs.push(b); }
    if (taxiOut(d) >= TAXI.cars) continue;
    const call = taxiCall(d, hubs, hs);
    if (call) taxiRide(d, call.from, call.to, call.n);
  }
  T.hotels = hotels;
}
// la prossima corsa del deposito d: { from, to, n } o null
function taxiCall(d, hubs, hotels) {
  const pick = (L, w) => { let s = 0; for (const x of L) s += w(x); if (!(s > 0)) return null; let r = Math.random() * s; for (const x of L) { r -= w(x); if (r <= 0) return x; } return L[L.length - 1]; };
  const hub = pick(hubs, h => 0.4 + (h.taxiQ || 0));   // dove c'è più gente che aspetta
  if (!hub) return null;
  const waiting = (hub.taxiQ || 0) >= 1;
  const homes = typeof homesWithin === 'function' ? homesWithin(d, TAXI.radius).filter(h => (h.residents || 0) > 0 && !h.build) : [];
  const hotel = pick(hotels, h => h.guests || 0), home = homes.length ? homes[Math.floor(Math.random() * homes.length)] : null;
  // chi arriva va all'hotel (turisti) o a casa; chi parte viene dall'hotel o da casa. Senza nessuno che aspetta, poche corse.
  if (!waiting && Math.random() > (hotel ? 0.5 : 0.2)) return null;
  const other = hotel && (!home || Math.random() < 0.65) ? hotel : home;
  if (!other) return null;
  const n = 1 + Math.floor(Math.random() * 3), out = waiting ? Math.random() < 0.7 : Math.random() < 0.5;
  if (waiting) hub.taxiQ = Math.max(0, hub.taxiQ - n);
  return out ? { from: hub, to: other, n } : { from: other, to: hub, n };
}
function taxiCar(depotId, tiles, extra) {
  spawnVehicle(Object.assign({ kind: 'taxi', from: depotId, tiles, pts: routePoints(tiles, false), speed: CAR_SPEED, arrive() {}, cancel() {} }, extra));
}
// tre tratti: deposito -> chi chiama (fermo: salgono) -> destinazione (fermo: scendono e pagano) -> deposito
function taxiRide(d, A, B, n) {
  const go = findRoute(accessTiles(d), accessTiles(A));
  if (!go) return false;
  const did = d.id, aid = A.id, bid = B.id;
  taxiCar(did, go, { taxiTo: aid, arrive() {
    const b = game.buildings.get(bid), ride = b && game.buildings.get(aid) ? findRoute(go.slice(-1), accessTiles(b)) : null;
    if (!ride) { taxiHome(did, go.slice(-1), 0); return; }
    taxiCar(did, ride, { hold: TAXI.pick, fare: n, taxiTo: bid, arrive() {
      taxiPay(did, bid, n, ride.length);
      taxiHome(did, ride.slice(-1), TAXI.drop);
    } });
  } });
  return true;
}
function taxiHome(depotId, from, hold) {
  const d = game.buildings.get(depotId), back = d ? findRoute(from, accessTiles(d)) : null;
  if (back) taxiCar(depotId, back, { hold, speed: CAR_SPEED * 0.9 });
}
function taxiFare(tiles, n) { return Math.round((TAXI.base + TAXI.perTile * tiles) * (1 + 0.25 * ((n || 1) - 1))); }
function taxiPay(depotId, destId, n, tiles) {
  const d = game.buildings.get(depotId), T = taxiState(), fare = taxiFare(tiles, n);
  game.money += fare; noteMoney('taxi', fare);
  T.rides++; T.earned += fare;
  if (d) { d.rides = (d.rides || 0) + 1; d.earned = (d.earned || 0) + fare; d.carried = (d.carried || 0) + n; }
}

// ---- pannello ----
function taxiSection(box, b) {
  if (b.kind !== 'taxiDepot') {
    if ((isTaxiHub(b) || b.kind === 'hotel') && !b.build) {
      const d = taxiFor(b);
      box.appendChild(el('div', 'pnote', d ? (b.kind === 'hotel' ? (taxiHotelMul(b) > 1 ? TR('🚕 Servito dai taxi ({b}): più ospiti.', { b: buildingName(d) }) : TR('🚕 Deposito dei taxi vicino ({b}), ma nella sua zona non ci sono aeroporti né stazioni.', { b: buildingName(d) }))
        : TR('🚕 Servito dai taxi ({b}).', { b: buildingName(d) })) : TR('🚕 Nessun deposito dei taxi entro {n} tile.', { n: TAXI.radius })));
    }
    return;
  }
  const hubs = taxiHubs(b);
  box.appendChild(el('div', 'plabel', TR('Taxi')));
  box.appendChild(el('div', 'pnote', hubs.length ? TR('Posti di chiamata nella zona: {l}.', { l: hubs.map(buildingName).join(', ') })
    : TR('Nessun aeroporto né stazione dei treni entro {n} tile: i taxi non hanno chi portare.', { n: TAXI.radius })));
  box.appendChild(liveText('div', 'prow', () => TR('Taxi in giro: {a}/{b}', { a: taxiOut(b), b: TAXI.cars })));
  box.appendChild(liveText('div', 'prow', () => TR('Corse fatte: {n} · passeggeri {p} · incassato {m}', { n: b.rides || 0, p: b.carried || 0, m: money(Math.round(b.earned || 0)) })));
  box.appendChild(el('div', 'pnote', TR('Corsa da {a} € più {b} € a tile · manutenzione {m} al minuto. Gli hotel nella zona hanno il {p}% di ospiti in più.', { a: TAXI.base, b: TAXI.perTile, m: money(TAXI.upkeep), p: Math.round((TAXI.hotelBoost - 1) * 100) })));
}

// ---------- Disegno: deposito 2x2 ----------
// dietro la rimessa bianca con la fascia a scacchi gialla e nera, due portoni (uno aperto) e gli uffici con la porta di
// vetro; sul tetto l'insegna luminosa TAXI, l'antenna della centrale radio, il condizionatore. Davanti il piazzale: la
// corsia d'uscita a sinistra (davanti all'entrata, u 0.5), tre stalli gialli con due taxi, la colonnina di ricarica,
// la pompa, il totem a scacchi accanto all'uscita (NON nell'angolo davanti agli stalli: in una rotazione copriva i taxi) e un lampione.
function taxiChecker(a, b, z0, z1, face) {
  return { face, a, b, z0, z1, color: TAXI_YEL, paint(c2, P, q) {
    sbFill(c2, q, TAXI_YEL);
    if (!DETAIL) return;
    const n = Math.max(4, Math.round((b - a) * 15));
    for (let k = 0; k < n; k++) { const f0 = k / n, f1 = (k + 1) / n, lo = k % 2 ? 0 : 0.5, hi = lo + 0.5; sbFill(c2, [P(f0, lo), P(f1, lo), P(f1, hi), P(f0, hi)], '#1d1f24'); }
  } };
}
function taxiCarPart(u, v, alongV) {
  const w = 0.08, len = 0.15;
  return { box: alongV ? [u - w, v - len, u + w, v + len] : [u - len, v - w, u + len, v + w], h: 8, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
    drawVehicle(R_C, { kind: 'taxi', pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } };
}
function drawTaxiDepot(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const YEL = TAXI_YEL, BLK = '#1d1f24', WALL = hflat('#eeece4', '#d0ccc1', '#a7a39a');
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#73777e');   // piazzale d'asfalto
  groundRect(c, ax, ay, base, [0.84, 0.98, 1.94, 1.66], r, '#676b72');   // stalli
  if (DETAIL) {
    for (const u of [0.9, 1.22, 1.54, 1.86]) groundLine(c, ax, ay, base, r, [[u, 1.02], [u, 1.62]], 'rgba(242,194,31,0.95)', 0.6);
    groundLine(c, ax, ay, base, r, [[0.9, 1.02], [1.86, 1.02]], 'rgba(242,194,31,0.95)', 0.6);
    for (const u of [0.22, 0.78]) groundLine(c, ax, ay, base, r, [[u, 0.86], [u, 1.96]], 'rgba(255,255,255,0.55)', 0.5);   // corsia d'uscita
    groundLine(c, ax, ay, base, r, [[0.5, 1.2], [0.5, 1.72]], 'rgba(255,255,255,0.7)', 0.7);                              // freccia verso la strada
    groundLine(c, ax, ay, base, r, [[0.4, 1.58], [0.5, 1.74]], 'rgba(255,255,255,0.7)', 0.7); groundLine(c, ax, ay, base, r, [[0.6, 1.58], [0.5, 1.74]], 'rgba(255,255,255,0.7)', 0.7);
  }
  const B = [0.1, 0.12, 1.9, 0.8], H = 15, SG = [0.74, 0.36, 1.26, 0.5];
  const roller = (a, b, open) => ({ face: '+v', a, b, z1: 9.4, color: '#8a9098', paint(c2, P, q) {
    sbFill(c2, q, open ? '#262a31' : '#9aa0a8');
    if (!DETAIL) return;
    if (open) { sbFill(c2, [P(0, 0.82), P(1, 0.82), P(1, 1), P(0, 1)], '#9aa0a8'); sbFill(c2, [P(0.2, 0), P(0.8, 0), P(0.8, 0.34), P(0.2, 0.34)], '#c9a11a'); sbFill(c2, [P(0.26, 0.34), P(0.74, 0.34), P(0.7, 0.52), P(0.3, 0.52)], '#5f7f92'); }   // dentro, il muso di un taxi
    else for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#70767d', 1, 0.5);
  } });
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: B, h: H, col: WALL, doors: [
        roller(0.18, 0.56, true), roller(0.64, 1.02, false),
        { face: '+v', a: 1.36, b: 1.58, z1: 8.2, color: '#8fb7cf', paint(c2, P, q) { sbFill(c2, q, '#39424f'); const g = [P(0.1, 0), P(0.9, 0), P(0.9, 0.9), P(0.1, 0.9)]; sbFill(c2, g, '#9fc4e0'); winGlow(c2, g, false); if (DETAIL) aline(c2, P(0.5, 0), P(0.5, 0.9), '#39424f', 1, 0.6); } },
        ...agWins('+v', [1.2, 1.74], 2.6, 7.4, 0.14, '#9fc4e0'),
        { face: '+v', a: 1.12, b: 1.82, z0: 8.7, z1: 10.9, color: BLK },
        ...agWins('-v', [0.3, 0.55, 0.8, 1.2, 1.45, 1.7], 3, 7.6, 0.12, '#9fc4e0'),
        ...['+u', '-u'].flatMap(face => agWins(face, [0.3, 0.58], 3, 7.6, 0.13, '#9fc4e0')),
        taxiChecker(B[0], B[2], 11.3, 13.9, '+v'), taxiChecker(B[0], B[2], 11.3, 13.9, '-v'), taxiChecker(B[1], B[3], 11.3, 13.9, '+u'), taxiChecker(B[1], B[3], 11.3, 13.9, '-u')],
        after(bx, top) {
          agFlatRoof(B, top, '#9aa1a9', '#efeae0');
          if (DETAIL && sbSeen('+v')) lsLetters('+v', B, 1.27, 1.67, 9.8, 1.9, 'TAXI', YEL);
        } },
      { box: SG, z: H, h: 5.2, col: hflat('#ffd94a', '#e3b82a', '#fff0a8'), doors: ['+v', '-v'].map(face => ({ face, a: SG[0] + 0.02, b: SG[2] - 0.02, z0: 0.6, z1: 4.6, color: '#fff3b0', paint(c2, P, q) { sbFill(c2, q, '#fff3b0'); winGlow(c2, q, true); } })),
        after() { if (DETAIL) for (const f of ['+v', '-v']) if (sbSeen(f)) lsLetters(f, SG, SG[0] + 0.07, SG[2] - 0.07, H + 2.6, 2.6, 'TAXI', BLK); } },   // insegna luminosa
      { box: [0.26, 0.3, 0.5, 0.5], z: H, h: 3, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },   // condizionatore
      { box: [1.62, 0.26, 1.66, 0.3], z: H, h: 13, col: hflat('#5a6068', '#454a51', '#6a7078'), after() {   // antenna della centrale radio
        if (!DETAIL) return;
        for (const z of [H + 6, H + 9, H + 12]) aline(R_C, agP(1.56, 0.28, z), agP(1.72, 0.28, z), '#3f444b', 1, 0.5);
        const p = agP(1.64, 0.28, H + 13.4); R_C.fillStyle = '#e04a3a'; R_C.fillRect(p[0] - 0.5, p[1] - 0.5, 1, 1);
      } },
    ] },
    taxiCarPart(1.06, 1.33, true), taxiCarPart(1.38, 1.33, true),
    typeof pkCharger === 'function' ? pkCharger(1.92, 1.2) : null,
    { box: [0.07, 1.16, 0.15, 1.3], h: 5, col: hflat('#e2e4e6', '#bfc3c8', '#f4f5f6'), doors: [{ face: '+u', a: 1.18, b: 1.28, z0: 2.6, z1: 4.4, color: '#2d3540' }, { face: '+v', a: 0.08, b: 0.14, z0: 0.6, z1: 2.2, color: YEL }] },   // pompa
    { group: [   // totem a scacchi
      { box: [0.1, 1.86, 0.14, 1.9], h: 9, col: hflat('#5a6068', '#454a51', '#6a7078') },
      { box: [0.03, 1.85, 0.21, 1.91], z: 9, h: 4.4, col: hflat('#ffd94a', '#e3b82a', '#fff0a8'), doors: [taxiChecker(0.03, 0.21, 0.5, 3.9, '+v'), taxiChecker(0.03, 0.21, 0.5, 3.9, '-v')] },
    ] },
    agLamp(1.94, 0.92, 12),
  ].filter(Boolean));
}
