// =====================================================================================================
// Auto di casa (10/12, richiesta dell'utente): chi arriva in auto la lascia vicino a casa e la riprende quando parte.
//   1) la casa ha il posto auto nel giardino (HOME_PARK in anim.js: le ville con il vialetto, il palazzo popolare con
//      il parcheggio): l'auto entra lì, come al supermercato;
//   2) c'è un Parcheggio (edificio `parking`) con un posto libero entro STREET.lotRadius tile: va lì;
//   3) altrimenti in strada, lungo il marciapiede: metà sul marciapiede e metà sulla strada, così le altre passano.
// Un'auto parcheggiata in strada NON è un veicolo: è ferma in PK.list e si disegna come un veicolo finto in ordine con
// gli altri (vehiclesByTile); la manovra per entrare e uscire la fa l'auto vera, con i punti in più in fondo o in
// testa al percorso (6° valore 1 = muso lungo la curva). Quelle nei posti di casa e nel Parcheggio sono auto del
// parcheggio (b._lot di anim.js). Niente di questo si salva: dopo un caricamento le auto si rimettono ai loro posti
// (seedParkedCars). Chi scende va a piedi fino alla porta di casa; chi parte esce di casa e va all'auto.
// =====================================================================================================
const STREET = {
  kerb: 0.115,           // centro dell'auto dal bordo del tile (il marciapiede è largo SW = 0,15): con 0,13 chi passava nella corsia la sfiorava
  slots: [0.25, 0.75],   // due posti per lato di ogni tile (in mezzo, a 0,5, può esserci il lampione)
  back: 3, ahead: 2,     // quanti tile prima e dopo l'arrivo si cerca un posto, lungo il rettilineo
  curve: 0.7,            // lunghezza della manovra dalla corsia al marciapiede (con 0,45 l'auto si girava troppo)
  out: 0.55, outShort: 0.3,   // per staccarsi dal marciapiede (corta se davanti c'è un'altra auto)
  speed: 0.5,            // velocità in manovra (per la velocità dell'auto)
  lift: 0.5,             // px: mezza auto sta sul marciapiede rialzato
  walk: 9,               // tile a piedi al massimo tra l'auto e la casa
  pedIn: 0.03,           // i passanti accanto a un'auto parcheggiata camminano rasente al bordo
  lotRadius: 7,          // un Parcheggio si usa se sta entro tanti tile dalla casa
};
// quante auto tiene una casa (le altre spariscono all'arrivo come prima)
const HOME_CARS = { house: 1, houseTown: 1, houseMid: 2, shopHouse: 1, shopCorner: 2, condoPop: 5, condoLux: 4 };
const PK = { map: null };
function pk() {
  if (PK.map !== game.map) Object.assign(PK, { map: game.map, slots: new Map(), tiles: new Map(), homes: new Map(), list: [], seq: 1, kv: -1, kerbs: new Map(), lots: null, lotsT: -1e9, busy: [] });
  return PK;
}
const pkDir = (a, b) => DIRS.findIndex(D => D.dx === b[0] - a[0] && D.dy === b[1] - a[1]);
const pkSmooth = f => f * f * (3 - 2 * f);
const pkEase = f => 0.6 * f + 0.4 * pkSmooth(f);   // spostamento di lato quasi dritto: con la curva morbida l'auto si girava troppo verso il marciapiede

// ---------- dove si può parcheggiare in strada ----------
// Lati di un tile di strada lungo cui si parcheggia: tratto dritto, in piano, senza ponte; non il lato di un'altra
// strada, dello spartitraffico, del golfo di una fermata né dell'entrata di un parcheggio. block[k] = il posto k
// tocca un incrocio (lì ci sono le strisce).
function kerbInfo(x, y) {
  const S = pk(), ver = (game.pathVer || 0) * 100003 + game.buildings.size;
  if (S.kv !== ver) { S.kv = ver; S.kerbs.clear(); }
  const key = y * game.size + x;
  if (S.kerbs.has(key)) return S.kerbs.get(key);
  let out = null;
  const t = inMap(x, y) ? game.map[y][x] : null;
  if (t && !t.bridge && !t.rb && !t.ramp && (t.path === 'road' || t.path === 'oneway' || t.path === 'avenue')) {
    const ch = cornerHeights(x, y);
    if (ch[0] === ch[1] && ch[1] === ch[2] && ch[2] === ch[3]) {
      const links = [0, 1, 2, 3].map(d => roadLinked(x, y, d)), av = t.path === 'avenue', dd = t.dir ?? 1;
      const ok = av ? links[dd] && links[(dd + 2) % 4] && !junctionAt(x, y) : links.filter(Boolean).length === 2 && links[0] === links[2];
      if (ok) {
        const alongU = av ? dd % 2 === 1 : links[1];
        const dv = av ? pairDividers(x, y, t) : null, bay = typeof busBaySide === 'function' ? busBaySide(x, y) : -1;
        const sides = (alongU ? [0, 2] : [1, 3]).filter(d => {
          if (links[d] || (av && dv[d]) || d === bay) return false;
          const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy, nb = inMap(nx, ny) && game.map[ny][nx].building;
          return !(nb && typeof parkOf === 'function' && parkOf(nb) && lotFrontTiles(nb).some(e => e[0] === x && e[1] === y));
        });
        const A = alongU ? DIRS[1] : DIRS[2], jn = (nx, ny) => !inMap(nx, ny) || !!junctionAt(nx, ny) || !roadAt(nx, ny);
        if (sides.length) out = { sides, alongU, oneway: t.path !== 'road', dir: dd, block: [jn(x - A.dx, y - A.dy), jn(x + A.dx, y + A.dy)] };
      }
    }
  }
  S.kerbs.set(key, out);
  return out;
}
const slotKey = (x, y, d, k) => ((y * game.size + x) * 4 + d) * 2 + k;
function slotFree(x, y, d, k) { const c = pk().slots.get(slotKey(x, y, d, k)); return !c || (!!c.res && !vehicles.includes(c.res)); }
// centro dell'auto nel posto e senso in cui guarda: quello della corsia accanto (si tiene la destra)
function slotGeo(x, y, d, k, K) {
  const n = DIRS[d], o = STREET.slots[k] - 0.5, l = 0.5 - STREET.kerb;
  return { mx: x + 0.5 + n.dx * l + (K.alongU ? o : 0), my: y + 0.5 + n.dy * l + (K.alongU ? 0 : o), h: K.oneway ? K.dir : (d + 3) % 4 };
}

// ---------- arrivo: dal percorso al posto in strada ----------
// Cerca un posto libero sul lato DESTRO della marcia nell'ultimo rettilineo del percorso (anche qualche tile prima o
// dopo l'arrivo). Restituisce il piano (con il percorso accorciato o allungato in `tiles`) o null.
function streetPlan(home, route) {
  const n = route.length;
  if (n < 2 || route[n - 1][2]) return null;
  const t = pkDir(route[n - 2], route[n - 1]);
  if (t < 0) return null;
  const T = DIRS[t], cand = [];
  for (let j = n - 1, c = 0; j >= 1 && c <= STREET.back; j--, c++) {
    if (pkDir(route[j - 1], route[j]) !== t || route[j][2]) break;
    cand.push({ tiles: j === n - 1 ? route : route.slice(0, j + 1), ord: c * 2 });
  }
  let ext = route;
  for (let e = 1; e <= STREET.ahead; e++) {
    const [lx, ly] = ext[ext.length - 1], nx = lx + T.dx, ny = ly + T.dy;
    if (!inMap(nx, ny) || !roadLinked(lx, ly, t) || !roadAt(nx, ny) || game.map[ny][nx].bridge || !onewayOk(game.map[ny][nx], t)) break;
    ext = [...ext, [nx, ny, 0]];
    cand.push({ tiles: ext, ord: e * 2 - 1 });
  }
  cand.sort((a, b) => a.ord - b.ord);
  for (const c of cand) {
    const m = c.tiles.length, [x, y] = c.tiles[m - 1], K = kerbInfo(x, y);
    if (!K || (K.oneway && K.dir !== t)) continue;
    const straightPrev = m >= 3 && pkDir(c.tiles[m - 3], c.tiles[m - 2]) === t && !c.tiles[m - 2][2];
    for (const d of K.oneway ? K.sides : K.sides.filter(q => q === (t + 1) % 4)) for (const k of [1, 0]) {
      if (K.block[k] || !slotFree(x, y, d, k)) continue;
      const g = slotGeo(x, y, d, k, K);
      const as = (g.mx - (x + 0.5)) * T.dx + (g.my - (y + 0.5)) * T.dy + 0.5;   // lungo la marcia, dal bordo d'entrata del tile
      if (as - STREET.curve < 0.02 && !straightPrev) continue;                 // non c'è spazio per accostare
      // il posto subito prima deve essere libero: accostando si passerebbe sopra l'auto ferma lì (i posti si riempiono
      // da quello più avanti all'indietro)
      const pv = as > 0.5 ? [x, y, 1 - k] : [x - T.dx, y - T.dy, 1 - k];
      if (!slotFree(pv[0], pv[1], d, pv[2])) continue;
      return { tiles: c.tiles, x, y, d, k, key: slotKey(x, y, d, k), g, as, t, home: home.id };
    }
  }
  return null;
}
// allunga i punti del percorso (fatti con routePoints su plan.tiles) con la manovra fino al posto
function streetApply(sp, pts) {
  const T = DIRS[sp.t], N = DIRS[sp.d], x = sp.x, y = sp.y, e = game.map[y][x].elev;
  const E = pts[pts.length - 2];
  const l0 = (E[0] - (x + 0.5)) * N.dx + (E[1] - (y + 0.5)) * N.dy, l1 = 0.5 - STREET.kerb;
  const pt = (a, l, up) => [x + 0.5 + T.dx * (a - 0.5) + N.dx * l, y + 0.5 + T.dy * (a - 0.5) + N.dy * l, e + up * STREET.lift / STEP, STREET.speed, 0, 1];
  const a0 = sp.as - STREET.curve, Lc = STREET.curve - 0.08;
  pts.pop();                      // non si passa dal centro del tile
  if (a0 < 0.03) pts.pop();       // si accosta già prima del bordo (dal centro del tile prima)
  pts.push(pt(a0, l0, 0));
  for (let i = 1; i <= 8; i++) { const f = i / 8, q = pkEase(f); pts.push(pt(a0 + Lc * f, l0 + (l1 - l0) * q, q)); }
  pts.push(pt(sp.as, l1, 1));
}
function pkRegister(car) {
  const S = pk();
  S.list.push(car);
  const hl = S.homes.get(car.home); if (hl) hl.push(car); else S.homes.set(car.home, [car]);
  if (car.type === 'street') {
    S.slots.set(car.key, car);
    const tk = car.y * game.size + car.x, tl = S.tiles.get(tk); if (tl) tl.push(car); else S.tiles.set(tk, [car]);
  }
  requestDraw();
}
function pkRemove(car) {
  const S = pk();
  car.state = 'gone';
  S.list = S.list.filter(c => c !== car);
  const hl = S.homes.get(car.home); if (hl) { const r = hl.filter(c => c !== car); if (r.length) S.homes.set(car.home, r); else S.homes.delete(car.home); }
  if (car.type === 'street') {
    if (S.slots.get(car.key) === car) S.slots.delete(car.key);
    const tk = car.y * game.size + car.x, tl = S.tiles.get(tk); if (tl) { const r = tl.filter(c => c !== car); if (r.length) S.tiles.set(tk, r); else S.tiles.delete(tk); }
  }
  requestDraw();
}
function streetCar(x, y, d, k, g, home, color, model) {
  const e = game.map[y][x].elev + STREET.lift / STEP, F = DIRS[g.h];
  return { id: pk().seq++, type: 'street', home, x, y, d, k, key: slotKey(x, y, d, k), mx: g.mx, my: g.my, dir: g.h, color, model, state: 'parked', t0: game.simT || 0,
    v: { kind: 'car', parked: true, color, model, pts: [[g.mx, g.my, e, 1, 0], [g.mx + F.dx * 0.01, g.my + F.dy * 0.01, e, 1, 0]], seg: 0, s: 0 } };
}
// l'auto vera è arrivata al posto: diventa un'auto parcheggiata e la gente scende
function streetParked(sp, v, people) {
  const S = pk(), old = S.slots.get(sp.key);
  if (old && !old.res) return null;   // posto preso nel frattempo: sparisce come prima
  const car = streetCar(sp.x, sp.y, sp.d, sp.k, sp.g, sp.home, v.color, carModel(v));
  pkRegister(car);
  if (people > 0) { car.arr = { n: Math.min(people, 4), sent: 0, t: 0.5 }; S.busy.push(car); }
  return car;
}
// auto arrivata in un posto di casa o in un Parcheggio (da lotsUpdate, anim.js): la segna come auto di quella casa
function homeLotArrived(b, lc) {
  if (lc.home == null || !game.buildings.has(lc.home)) return;
  const car = { id: pk().seq++, type: 'lot', home: lc.home, b: b.id, lc, color: lc.color, model: lc.model, state: 'parked' };
  pkRegister(car);
  if (LOT_KINDS.has(b.kind) && !lc.seeded) {   // si paga il parcheggio (14/12): soldi alla città
    const f = lotFee(b);
    if (f > 0) { game.money += f; noteMoney('parking', f); b.paid = (b.paid || 0) + f; }
  }
  if (lc.people > 0 && !lc.seeded) { car.arr = { n: Math.min(lc.people, 4), sent: 0, t: parkOf(b).tower ? 2.4 : 0.3 }; pk().busy.push(car); }   // dal multipiano si esce dalle scale: un po' dopo
}
// le auto di una casa che sono davvero ancora al loro posto
function homeCarList(h) {
  const S = pk(), l = S.homes.get(h.id);
  if (!l) return [];
  for (const c of l.slice()) if (c.type === 'lot') { const b = game.buildings.get(c.b); if (!b || !b._lot || !b._lot.cars.includes(c.lc)) pkRemove(c); }
  return S.homes.get(h.id) || [];
}

// ---------- dove va a parcheggiare chi torna a casa ----------
const LOT_KINDS = new Set(['parking', 'parkingMid', 'parkingTower']);   // edifici parcheggio per le case vicine
const lotRadiusOf = l => (PARK[l.kind] && PARK[l.kind].radius) || STREET.lotRadius;
// Prezzo del parcheggio (14/12, richiesta dell'utente: "si può decidere quanto far pagare il parking"): b.fee euro a
// ogni auto che ci parcheggia. Più è caro, meno gente lo sceglie (le altre auto restano in strada, gratis).
// Fino a `cheap` euro lo prendono tutti; sopra, ogni casa decide (sempre allo stesso modo per quel prezzo: hash) se
// pagare o lasciare l'auto in strada.
const PARK_FEE = { def: 1, cheap: 1, max: 10, step: 1 };
const lotFee = b => (b.fee == null ? PARK_FEE.def : b.fee);
function lotAcceptP(b) { const f = lotFee(b); return f <= PARK_FEE.cheap ? 1 : Math.max(0.05, 1 - (f - PARK_FEE.cheap) / (PARK_FEE.max - PARK_FEE.cheap + 1)); }
function lotAccept(b, h) { return (h ? hash(h.id, b.id, 77) : Math.random()) < lotAcceptP(b); }
// il Parcheggio più vicino alla casa con un posto libero (entro il suo raggio): { type: 'lot', b, goals } o null
function lotGoalFor(h) {
  let best = null, bd = 1e9;
  for (const l of parkingLots()) {
    if (!game.buildings.has(l.id) || l.build) continue;
    const d = distHome(l, h);
    if (d <= lotRadiusOf(l) && d < bd) { const g = lotFrontTiles(l, true); if (g.length) { bd = d; best = { type: 'lot', b: l, goals: g }; } }
  }
  return best;
}
function parkingLots() {
  const S = pk();
  const now = game.simT || 0;   // (simT può non esserci ancora: con undefined l'elenco restava vuoto per sempre)
  if (!S.lots || !(now - S.lotsT <= 2) || now < S.lotsT) { S.lotsT = now; S.lots = [...game.buildings.values()].filter(b => LOT_KINDS.has(b.kind)); }
  return S.lots;
}
// { type: 'own' | 'lot' | 'street', b (dove), goals (tile di strada dove deve arrivare il percorso) } o null (la casa ha
// già tutte le sue auto: quest'auto sparisce all'arrivo come prima)
function homeParkGoal(h) {
  if (!h || !isHome(h) || !game.buildings.has(h.id)) return null;
  let n = homeCarList(h).length;
  for (const v of vehicles) if (v.parkHome === h.id) n++;
  if (n >= (HOME_CARS[h.kind] || 1)) return null;
  if (parkOf(h)) { const g = lotFrontTiles(h, true); if (g.length) return { type: 'own', b: h, goals: g }; }
  const best = lotGoalFor(h);
  return (best && lotAccept(best.b, h)) ? best : { type: 'street', goals: accessTiles(h) };
}
// Chiamata da spawnCommute / spawnResident prima di fare i punti del percorso. route = tile fino a casa (o fino al
// parcheggio). Restituisce { route, apply(pts), arrived(v, people), reserve(v) } o null (niente parcheggio).
function homeParkPlan(h, hp, route) {
  if (!hp || !route || route.length < 2) return null;
  const last = route[route.length - 1];
  if (hp.type !== 'street' && hp.goals.some(g => g[0] === last[0] && g[1] === last[1])) {
    let res = null;
    return { route,
      apply(pts) { res = lotReserve(hp.b, route, pts); return res ? res.tile : null; },
      reserve(v) { if (res) { lotOf(hp.b).res[res.spot] = v; v.parkHome = h.id; } },
      arrived(v) { if (!res) return; const id = lotCarIn(res, v), lc = id != null && hp.b._lot ? hp.b._lot.cars.find(c => c.id === id) : null; if (lc) lc.home = h.id; } };
  }
  const sp = streetPlan(h, route);
  if (!sp) return null;
  return { route: sp.tiles,
    apply(pts) { streetApply(sp, pts); return null; },
    reserve(v) { pk().slots.set(sp.key, { res: v }); v.parkHome = h.id; },
    arrived(v, people) { const S = pk(), r = S.slots.get(sp.key); if (r && r.res === v) S.slots.delete(sp.key); if (game.buildings.has(h.id)) streetParked(sp, v, people); } };
}

// ---------- a piedi tra l'auto e la casa ----------
// tile di strada accanto alla casa da cui parte il giro fino alla porta (con la porta, se la casa ne ha una)
function homeRoadEnds(h) {
  const m = new Map(), N = game.size;
  const ws = typeof homeWalks === 'function' ? homeWalks(h) : [];
  for (const w of ws) { const k = w.road.y * N + w.road.x, o = m.get(k); if (!o || w.len < o.w.len) m.set(k, { x: w.road.x, y: w.road.y, bx: w.road.bx, by: w.road.by, w }); }
  if (!m.size) for (const r of pedDoors(h)) { const k = r.y * N + r.x; if (!m.has(k)) m.set(k, { x: r.x, y: r.y, bx: r.bx, by: r.by, w: null }); }
  return m;
}
// tile a piedi dal tile (sx, sy) fino al più vicino dei `goals` (Map chiave -> oggetto)
function pkWalkTiles(sx, sy, goals, max) {
  const N = game.size, k0 = sy * N + sx;
  if (!inMap(sx, sy) || !pedWalkable(sx, sy)) return null;
  const par = new Map([[k0, -1]]), dist = new Map([[k0, 0]]), q = [k0];
  while (q.length) {
    const k = q.shift(), x = k % N, y = (k - x) / N, dd = dist.get(k);
    if (goals.has(k)) {
      const tiles = [];
      for (let c = k; c !== -1; c = par.get(c)) { const cx = c % N; tiles.push([cx, (c - cx) / N]); }
      return { tiles: tiles.reverse(), goal: goals.get(k) };
    }
    if (dd >= max) continue;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy, nk = ny * N + nx;
      if (!inMap(nx, ny) || par.has(nk) || !pedWalkable(nx, ny) || !roadLinked(x, y, d)) continue;
      par.set(nk, k); dist.set(nk, dd + 1); q.push(nk);
    }
  }
  return null;
}
const pkPt = (x, y) => [x, y, surfaceHeight(x, y), 1, 0];
// su quale marciapiede camminare: se la casa e l'auto stanno dallo stesso lato di una via dritta, quello (1 = destra
// della marcia come sempre, -1 = sinistra), così non si attraversa due volte per fare pochi passi
function pkWalkSide(tiles, na, nb) {
  if (tiles.length < 2 || na[0] !== nb[0] || na[1] !== nb[1]) return 1;
  const d = pkDir(tiles[0], tiles[1]);
  for (let i = 2; i < tiles.length; i++) if (pkDir(tiles[i - 1], tiles[i]) !== d) return 1;
  const D = DIRS[d];
  return -D.dy === na[0] && D.dx === na[1] ? 1 : D.dy === na[0] && -D.dx === na[1] ? -1 : 1;
}
const pkSideOf = g => [g.bx - g.x, g.by - g.y];   // da che parte della strada sta la casa
// punto accanto all'auto in strada, dalla parte del marciapiede (i = quale persona: una davanti, una dietro)
function streetSide(car, i) {
  const N = DIRS[car.d], F = DIRS[car.dir], o = (i % 2 ? -1 : 1) * (0.08 + 0.05 * (i >> 1));
  return pkPt(car.mx + N.dx * 0.09 + F.dx * o, car.my + N.dy * 0.09 + F.dy * o);
}
// punti dentro un parcheggio: accanto all'auto, nella corsia, sul marciapiede della strada davanti
function lotInside(b, lc, i) {
  const P = parkOf(b), us = P.spots[lc.spot], sd = i % 2 ? 1 : -1, cu = us + sd * 0.105, e = game.map[b.ay][b.ax].elev;
  const W = (u, v) => { const w = lotW(b, u, v); return [w[0], w[1], e, 1, 0]; };
  if (P.gates) {   // parcheggio medio: dall'auto alla corsia e lungo il passaggio a piedi; a più piani: dalla porta delle scale
    const wu = P.tower ? P.tower.door[0] + sd * 0.04 : P.walkU, tw = lotW(b, P.tower ? P.tower.door[0] : P.walkU, P.edge + 0.5);
    const pts = P.tower ? [W(wu, P.tower.door[1]), W(wu, P.edge + 0.12)]
      : [W(cu, P.spotV[lc.spot] - P.spotN[lc.spot] * 0.06 * (i >> 1)), W(cu, P.aisle + (P.spotN[lc.spot] > 0 ? 0.12 : -0.12)), W(wu, P.aisle), W(wu, P.edge + 0.12)];
    return { pts, road: [Math.floor(tw[0]), Math.floor(tw[1])], side: pts[0] };
  }
  const tw = lotW(b, us, P.edge + 0.5);
  return { pts: [W(cu, P.sv + 0.04 - 0.07 * (i >> 1)), W(cu, Math.min(P.edge - 0.05, P.sv + 0.3)), W(cu, P.edge + 0.12)], road: [Math.floor(tw[0]), Math.floor(tw[1])], side: W(cu, P.sv) };
}
// tile dell'edificio accanto alla strada (x, y), per pedPoints
function lotBldTile(b, x, y) {
  for (let d = 0; d < 4; d++) { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy; if (inMap(nx, ny) && game.map[ny][nx].building === b) return [nx, ny]; }
  return null;
}
// chi è sceso dall'auto va a casa (i = quale persona)
function pedCarToHome(car, h, i) {
  let pts = null;
  if (car.type === 'lot') {
    const b = game.buildings.get(car.b);
    if (!b) return null;
    const In = lotInside(b, car.lc, i);
    if (b === h) {   // il posto è nel giardino di casa: fino alla porta girando intorno alle cose
      const hd = homeDoors(h);
      let best = null;
      for (const d of hd.doors) { const w = lotPath(hd, d, null, [In.side[0], In.side[1]]); if (w && (!best || w.len < best.w.len)) best = { w, i: hd.doors.indexOf(d) }; }
      if (!best) return null;
      pts = best.w.pts.slice().reverse().map(q => pkPt(q[0], q[1]));
      pts.lotIn = { b: h.id, from: 0, door: best.i };
    } else {         // Parcheggio: fuori dal parcheggio e poi per strada fino a casa
      const r = pkWalkTiles(In.road[0], In.road[1], homeRoadEnds(h), STREET.walk), from = r && lotBldTile(b, In.road[0], In.road[1]);
      if (!r || !from) return null;
      pts = pedPoints({ tiles: r.tiles, from, to: [r.goal.bx, r.goal.by], dest: h, src: b, out: { pts: In.pts, door: -1 }, side: pkWalkSide(r.tiles, [from[0] - In.road[0], from[1] - In.road[1]], pkSideOf(r.goal)) });
    }
  } else {
    const N = DIRS[car.d], r = pkWalkTiles(car.x, car.y, homeRoadEnds(h), STREET.walk);
    if (!r) return null;
    pts = pedPoints({ tiles: r.tiles, from: [car.x + N.dx, car.y + N.dy], to: [r.goal.bx, r.goal.by], dest: h, side: pkWalkSide(r.tiles, [N.dx, N.dy], pkSideOf(r.goal)) });
    pts[0] = streetSide(car, i);
  }
  const p = newPed(pts);
  p.dog = null;
  peds.push(p);
  return p;
}
// chi parte esce di casa e va all'auto; onEnd quando ci arriva
function pedHomeToCar(car, h, i, onEnd) {
  let pts = null;
  if (car.type === 'lot') {
    const b = game.buildings.get(car.b);
    if (!b) return null;
    const In = lotInside(b, car.lc, i);
    if (b === h) {
      const hd = homeDoors(h);
      let best = null;
      for (const d of hd.doors) { const w = lotPath(hd, d, null, [In.side[0], In.side[1]]); if (w && (!best || w.len < best.w.len)) best = { w, i: hd.doors.indexOf(d) }; }
      if (!best) return null;
      pts = best.w.pts.map(q => pkPt(q[0], q[1]));
      pts.lotOut = { b: h.id, n: pts.length - 1, door: best.i };
    } else {
      const ends = homeRoadEnds(h), r = pkWalkTiles(In.road[0], In.road[1], ends, STREET.walk), to = r && lotBldTile(b, In.road[0], In.road[1]);
      if (!r || !to) return null;
      const rt = r.tiles.slice().reverse();
      pts = pedPoints({ tiles: rt, from: [r.goal.bx, r.goal.by], to, dest: null, src: h, out: r.goal.w, side: pkWalkSide(rt, pkSideOf(r.goal), [to[0] - In.road[0], to[1] - In.road[1]]) });
      pts.pop();                                   // non dentro la porta: dentro il parcheggio fino all'auto
      const from = pts.length;
      for (let k = In.pts.length - 1; k >= 0; k--) pts.push(In.pts[k]);
      pts.lotIn = { b: b.id, from, door: -1 };
    }
  } else {
    const N = DIRS[car.d], r = pkWalkTiles(car.x, car.y, homeRoadEnds(h), STREET.walk);
    if (!r) return null;
    const rt = r.tiles.slice().reverse();
    pts = pedPoints({ tiles: rt, from: [r.goal.bx, r.goal.by], to: [car.x + N.dx, car.y + N.dy], dest: null, src: h, out: r.goal.w, side: pkWalkSide(rt, pkSideOf(r.goal), [N.dx, N.dy]) });
    pts[pts.length - 1] = streetSide(car, i);
  }
  const p = newPed(pts);
  p.dog = null; p.bag = false; p.onEnd = onEnd;
  peds.push(p);
  return p;
}

// ---------- partenza ----------
// Qualcuno della casa `h` va in auto a `dest` (tripsTick): se la casa ha un'auto parcheggiata la gente esce, va
// all'auto e parte con quella. false = nessuna auto di casa (allora l'auto compare davanti a casa come prima).
function homeCarTrip(h, dest, people) {
  const mine = homeCarList(h).filter(c => c.state === 'parked' && !c.arr);
  if (!mine.length) return false;
  if (vehicles.length >= Math.min(TRIPS.maxCars, TRIPS.carsBase + (game.population || 0) * TRIPS.carsPerRes)) return false;
  const car = mine[Math.floor(Math.random() * mine.length)];
  car.state = 'call';
  car.call = { to: dest.id, n: people, sent: 0, here: 0, t: 0, age: 0, go: 0, tries: 0 };
  pk().busy.push(car);
  return true;
}
// auto in strada che riparte: si stacca dal marciapiede nella corsia (o fa inversione se deve andare dall'altra parte)
function streetDepart(car, h, dest, people, move) {
  const goals = move ? lotFrontTiles(move.b, true) : accessTiles(dest);
  if (move && !goals.length) return null;
  const route = findRoute([[car.x, car.y]], goals);
  if (!route || route.length < 2) return null;
  const r = pkDir(route[0], route[1]);
  if (r < 0 || r % 2 !== car.dir % 2) return null;
  const rp = routePoints(route, false), F = DIRS[car.dir], N = DIRS[car.d], e = game.map[car.y][car.x].elev;
  const cx = car.x + 0.5, cy = car.y + 0.5;
  const a0 = (car.mx - cx) * F.dx + (car.my - cy) * F.dy + 0.5, l0 = 0.5 - STREET.kerb;
  const l1 = (rp[0][0] - cx) * N.dx + (rp[0][1] - cy) * N.dy;                      // la corsia in cui si entra
  const pt = (a, l, up, flag) => [cx + F.dx * (a - 0.5) + N.dx * l, cy + F.dy * (a - 0.5) + N.dy * l, e + up * STREET.lift / STEP, STREET.speed, 0, flag];
  const pre = [pt(a0, l0, 1, 1)];
  let skip, clear;
  if (r === car.dir) {      // nello stesso senso: si stacca dal marciapiede
    const nx = a0 > 0.5 ? [car.x + F.dx, car.y + F.dy, 1 - car.k] : [car.x, car.y, 1 - car.k];   // il posto subito davanti
    const Lc = slotFree(nx[0], nx[1], car.d, nx[2]) ? STREET.out : STREET.outShort;
    for (let i = 1; i <= 8; i++) { const f = i / 8, q = pkEase(f); pre.push(pt(a0 + Lc * f, l0 + (l1 - l0) * q, 1 - q, i === 8 ? 0 : 1)); }
    const a1 = a0 + Lc;
    skip = a1 < 0.45 ? 0 : a1 < 0.95 ? 1 : 2;
    clear = [[pt(a0 + Lc * 0.6, l1, 0), 0.5], [pt(a0 - 0.25, l1, 0), 0.45]];
  } else {                  // dall'altra parte: inversione, mezzo giro fino alla corsia opposta
    const R = (l0 - l1) / 2, lc = (l0 + l1) / 2;
    if (R < 0.12) return null;
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI; pre.push(pt(a0 + R * Math.sin(a), lc + R * Math.cos(a), 1 - pkSmooth(Math.min(1, i / 5)), i === 12 ? 0 : 1)); }
    skip = 1 - a0 < 0.45 ? 0 : 1;
    clear = [[pt(a0 + R * 0.5, lc, 0), 0.7], [pt(a0 - 0.3, l1, 0), 0.5], [pt(a0 + 0.6, l1, 0), 0.5]];
  }
  if (skip >= rp.length) return null;
  for (const [q, rad] of clear) if (!spotFree(q, rad)) return false;   // passa qualcuno: aspetta
  // move = la macchina va dalla strada al Parcheggio di casa: arriva come chi torna a casa (posto nel parcheggio, poi a piedi)
  if (!spawnCommute(h, dest, h, !!move, people, { route, pre, skip, color: car.color, model: car.model, park: !move, hp: move ? { type: 'lot', b: move.b, goals } : null })) return null;
  pkRemove(car);
  return true;
}
function carDepart(car, h, dest, people, move) {
  if (car.type === 'street') return streetDepart(car, h, dest, people, move);
  const b = game.buildings.get(car.b), lc = car.lc;
  if (!b || !b._lot || !b._lot.cars.includes(lc) || lc.state !== 'parked') return null;
  lc.back = { to: dest.id, home: h.id }; lc.trip = true; lc.people = people; lc.state = 'ready'; lc.t = 9;
  LOT_BLDS.add(b);
  pkRemove(car);
  return true;
}
// gente che scende e va a casa, gente che arriva all'auto e parte (da simUpdate0)
function parkingUpdate(dt) {
  const S = pk(), cv = (game.pathVer || 0) * 100003 + game.buildings.size;
  if (S.cv !== cv) { S.cv = cv; parkingCheck(); }
  parkingMoveTick(dt);
  if (!S.busy.length) return;
  for (const car of S.busy) {
    const h = game.buildings.get(car.home);
    if (car.state === 'gone' || !h) { car.arr = null; car.call = null; continue; }
    if (car.arr) {
      const a = car.arr;
      if ((a.t -= dt) <= 0) { a.t = 0.75; pedCarToHome(car, h, a.sent); if (++a.sent >= a.n) car.arr = null; }
    }
    const c = car.call;
    if (!c) continue;
    const dest = game.buildings.get(c.to);
    c.age += dt;
    if (!dest) { car.call = null; car.state = 'parked'; continue; }
    if (c.sent < c.n) {
      if ((c.t -= dt) <= 0) { c.t = 0.8; const i = c.sent++; if (!pedHomeToCar(car, h, i, () => { c.here++; })) c.here++; }
      continue;
    }
    if (c.here < c.n && c.age < 60) continue;       // stanno ancora arrivando
    if ((c.go -= dt) > 0) continue;
    c.go = 0.4;
    const r = carDepart(car, h, dest, c.n, c.move);
    if (r) { car.call = null; continue; }
    if (r === null || ++c.tries > 40) { car.call = null; car.t0 = game.simT; if (car.state !== 'gone') car.state = 'parked'; }   // non si può partire: resta lì
  }
  S.busy = S.busy.filter(c => c.state !== 'gone' && (c.arr || c.call));
}

// Le auto lasciate in strada (all'inizio non c'era il Parcheggio, o era pieno) dopo un po' vengono spostate nel
// Parcheggio vicino se c'è posto (14/12, richiesta dell'utente): qualcuno esce di casa, va all'auto, la porta nel
// parcheggio e torna a casa a piedi; da lì poi la riprende per i suoi giri (carDepart, tipo 'lot')
const PK_MOVE = { every: 3, wait: 25 };
function parkingMoveTick(dt) {
  const S = pk();
  if ((S.moveT = (S.moveT || 0) - dt) > 0) return;
  S.moveT = PK_MOVE.every;
  if (!parkingLots().length) return;
  if (vehicles.length >= Math.min(TRIPS.maxCars, TRIPS.carsBase + (game.population || 0) * TRIPS.carsPerRes)) return;
  const now = game.simT || 0, cand = S.list.filter(c => c.type === 'street' && c.state === 'parked' && !c.arr && !c.call && now - (c.t0 || 0) > PK_MOVE.wait);
  if (!cand.length) return;
  const car = cand[Math.floor(Math.random() * cand.length)], h = game.buildings.get(car.home);
  if (!h) return;
  car.t0 = now;   // se non va ci si riprova più tardi
  const g = lotGoalFor(h);
  if (!g || !lotAccept(g.b, h)) return;
  car.state = 'call';
  car.call = { to: h.id, move: g, n: 1, sent: 0, here: 0, t: 0, age: 0, go: 0, tries: 0 };
  S.busy.push(car);
}

// ---------- quando cambia la città ----------
function parkingOnRoadRemoved(x, y) {   // strada tolta o cambiata: le auto parcheggiate lì spariscono con lei
  const S = pk(), l = S.tiles.get(y * game.size + x);
  if (l) for (const c of l.slice()) pkRemove(c);
}
function parkingOnBuildingRemoved(b) {   // casa demolita: le sue auto se ne vanno con chi ci abitava
  const S = pk(), l = S.homes.get(b.id);
  if (l) for (const c of l.slice()) pkRemove(c);
  S.lots = null;
}
// 22/12 (scimmia): una villa o un condominio che cambia aspetto perde (o sposta) i posti auto del vialetto e del piazzale
// mentre ci sono auto ferme o gente che va all'auto: prima il gioco si fermava (parkOf null). Le auto di quei posti
// spariscono come quelle di una casa demolita; chi stava arrivando trova i posti nuovi (o lascia l'auto in strada)
function lotDropped(b) {
  const S = pk();
  for (const c of S.list.slice()) if (c.type === 'lot' && c.b === b.id) pkRemove(c);
  if (b._lot) { b._lot.cars = []; b._lot.peds = []; b._lot.res = {}; }
  S.lots = null;
  requestDraw();
}
// i posti in strada non sono più buoni (strada diventata incrocio, fermata nuova): via quelle auto (ogni tanto)
function parkingCheck() {
  const S = pk();
  for (const c of S.list.slice()) if (c.type === 'street') { const K = kerbInfo(c.x, c.y); if (!K || !K.sides.includes(c.d) || K.block[c.k]) pkRemove(c); }
}

// ---------- dopo un caricamento: le auto delle case al loro posto ----------
function seedParkedCars() {
  const S = pk();
  if (S.list.length) return;
  let seed = (game.seed | 0) || 1;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const h of game.buildings.values()) {
    if (!isHome(h) || !(h.residents > 0)) continue;
    const want = Math.min(HOME_CARS[h.kind] || 1, Math.ceil(h.residents / 3));
    let n = 0;
    const put = (b) => {   // un posto libero del parcheggio b
      const P = parkOf(b), L = lotOf(b), free = P.spots.map((u, i) => i).filter(i => !L.cars.some(c => c.spot === i));
      if (!free.length || !lotFrontTiles(b).length) return false;
      const lc = { id: L.seq++, spot: free[Math.floor(rnd() * free.length)], color: CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)], model: Math.floor(rnd() * CAR_PRO.length), people: 1, state: 'parked', path: null, s: 0, t: 0, home: h.id, seeded: true };
      L.cars.push(lc); homeLotArrived(b, lc);
      return true;
    };
    if (parkOf(h)) while (n < want && put(h)) n++;
    for (const l of parkingLots()) { if (n >= want) break; if (distHome(l, h) <= lotRadiusOf(l)) while (n < want && put(l)) n++; }
    if (n >= want) continue;
    // in strada: i tile accanto alla casa e qualcuno più in là lungo la via
    const seen = new Set(), tiles = [];
    for (const [x, y] of accessTiles(h)) for (let o = 0; o <= 2; o++) for (const D of DIRS) {
      const tx = x + D.dx * o, ty = y + D.dy * o, k = ty * game.size + tx;
      if (!seen.has(k) && inMap(tx, ty) && roadAt(tx, ty)) { seen.add(k); tiles.push([tx, ty, o]); }
    }
    tiles.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of tiles) {
      if (n >= want) break;
      const K = kerbInfo(x, y);
      if (!K) continue;
      for (const d of K.sides) for (const k of rnd() < 0.5 ? [0, 1] : [1, 0]) {
        if (n >= want || K.block[k] || !slotFree(x, y, d, k)) continue;
        pkRegister(streetCar(x, y, d, k, slotGeo(x, y, d, k, K), h.id, CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)], Math.floor(rnd() * CAR_PRO.length)));
        n++;
      }
    }
  }
}

// ---------- disegno ----------
// veicoli finti delle auto parcheggiate in strada (vehiclesByTile li mette in ordine con auto e passanti)
function parkedDrawList() { const S = pk(), out = []; for (const c of S.list) if (c.type === 'street') out.push(c.v); return out; }
// un passante accanto a un'auto parcheggiata si sposta verso il bordo: passa tra l'auto e il muro, non dentro l'auto
function pedAroundCars(p) {
  const S = pk(), l = S.tiles.get(Math.floor(p.my) * game.size + Math.floor(p.mx));
  if (!l) return p;
  for (const c of l) {
    const N = DIRS[c.d], F = DIRS[c.dir];
    const lat = (p.mx - c.mx) * N.dx + (p.my - c.my) * N.dy, al = Math.abs((p.mx - c.mx) * F.dx + (p.my - c.my) * F.dy);
    if (lat < -0.12 || lat > 0.13 || al > 0.42) continue;
    const w = pkSmooth(Math.max(0, Math.min(1, (0.42 - al) / 0.14))), want = STREET.kerb - STREET.pedIn;   // dal centro dell'auto verso il bordo
    const sh = (want - lat) * w;
    return { ...p, mx: p.mx + N.dx * sh, my: p.my + N.dy * sh };
  }
  return p;
}
// le auto ferme in strada sono tante e non cambiano: una tela per modello, colore, direzione e zoom
const PARK_SPR = new Map();
function drawParkedSprite(c, v) {
  const T = c.getTransform(), s = T.a;
  if (window.BCACHE_OFF || T.b || T.c || s !== Math.round(s) || s < 1 || s > 16) return false;
  const d = vehicleDir(v), k = v.model + '|' + v.color + '|' + d + '|' + s + (DETAIL ? 'd' : '') + (FINE ? 'f' : '');
  let cv = PARK_SPR.get(k);
  if (!cv) {
    if (PARK_SPR.size > 900) PARK_SPR.clear();
    const F = DIRS[d], o = iso(0, 0, 0, 0, 0);
    cv = document.createElement('canvas'); cv.width = 24 * s; cv.height = 22 * s;
    const g = cv.getContext('2d'); g.setTransform(s, 0, 0, s, (12 - o[0]) * s, (15 - o[1]) * s);
    drawVehicle0(g, { kind: 'car', color: v.color, model: v.model, pos: { mx: 0, my: 0, h: 0 }, pts: [[0, 0], [F.dx, F.dy]], seg: 0 });
    PARK_SPR.set(k, cv);
  }
  const p = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h);
  c.drawImage(cv, p[0] - 12, p[1] - 15, 24, 22);
  return true;
}
// posti auto dentro il disegno di una casa (city.js): le auto vere della casa; nelle icone e nelle prove quelle finte
let BLD_CUR = null;
function ownCarParts(decor) {
  const b = BLD_CUR, P = b && parkOf(b);
  if (!P) return decor;
  if (typeof DOOR_COLLECT !== 'undefined' && DOOR_COLLECT) return P.spots.map(u => ({ box: [u - LOT.cw, P.sv - LOT.cl, u + LOT.cw, P.sv + LOT.cl], h: 8, draw() {} }));   // i posti sono sempre un ostacolo per chi cammina (anim.js)
  return lotCarParts(b);
}

// ---------- Parcheggio (edificio 2x1): otto posti per le auto delle case vicine ----------
function drawParking(c, ax, ay, base, r, b) { withRotRect(2, 1, () => {
  agSet(c, ax, ay, base, r);
  const P = PARK.parking;
  groundRect(c, ax, ay, base, [0.02, 0.02, 1.98, 0.98], r, '#c9c4b8');      // cordolo
  groundRect(c, ax, ay, base, [0.05, 0.16, 1.95, 1.0], r, '#4f5258');       // asfalto fino alla strada
  if (DETAIL) {
    for (const u of [0.06, 0.28, 0.5, 0.72, 0.94, 1.06, 1.28, 1.5, 1.72, 1.94]) groundLine(c, ax, ay, base, r, [[u, 0.28], [u, 0.72]], '#eeeeee', 0.6);
    for (const a of [0.06, 1.06]) groundLine(c, ax, ay, base, r, [[a, 0.28], [a + 0.88, 0.28]], '#eeeeee', 0.6);
    for (let i = 0; i < 5; i++) groundRect(c, ax, ay, base, [0.965, 0.3 + i * 0.14, 1.035, 0.38 + i * 0.14], r, '#f2f2f2');   // passaggio a piedi in mezzo
    groundLine(c, ax, ay, base, r, [[0.05, 0.985], [1.95, 0.985]], '#f2c230', 0.5);                                           // riga gialla sul bordo della strada
  }
  const sign = { box: [0.985, 0.2, 1.015, 0.23], h: 15, draw() {             // cartello blu con la P, sempre girato verso chi guarda
    const g = R_C, a = agP(1.0, 0.215, 0), p = agP(1.0, 0.215, 12);
    enLn(a, p, '#6f757d', 0.7);
    g.fillStyle = '#f4f4f4'; g.fillRect(p[0] - 2.6, p[1] - 2.9, 5.2, 5.2);
    g.fillStyle = '#2f62c9'; g.fillRect(p[0] - 2.2, p[1] - 2.5, 4.4, 4.4);
    g.fillStyle = '#ffffff'; g.fillRect(p[0] - 1.0, p[1] - 1.7, 0.7, 2.9); g.fillRect(p[0] - 1.0, p[1] - 1.7, 2.0, 0.6); g.fillRect(p[0] + 0.5, p[1] - 1.7, 0.6, 1.7); g.fillRect(p[0] - 1.0, p[1] - 0.5, 2.0, 0.6);
  } };
  const cars = b && parkOf(b) ? lotCarParts(b) : [0, 2, 5, 6].map(i => agVehicle('car', P.spots[i], P.sv, true));   // nelle icone e nelle anteprime: qualche auto finta
  drawParts2(c, ax, ay, base, r, [
    hedge(0.05, 0.05, 0.9, 0.13), hedge(1.1, 0.05, 1.95, 0.13),
    parkLamp(0.1, 0.2), parkLamp(1.9, 0.2), sign, parkBin(0.94, 0.2),
    ...cars,
  ]);
}); }
function parkingSection(box, b) {
  const used = () => (b._lot ? b._lot.cars.length : 0), tot = parkOf(b).spots.length, rad = lotRadiusOf(b);
  const homes = () => [...game.buildings.values()].filter(h => isHome(h) && distHome(b, h) <= rad).length;
  box.appendChild(liveText('div', 'pnote', () => TR('Posti occupati: {n} su {t}.', { n: used(), t: tot })));
  box.appendChild(liveText('div', 'pnote', () => TR('Le {n} case entro {r} tile lasciano qui la macchina invece che in strada.', { n: homes(), r: rad })));
  box.appendChild(el('div', 'pnote', TR('Serve la strada davanti; non servono lavoratori. Quando è pieno le altre auto restano lungo il marciapiede.')));
  // prezzo (14/12)
  box.appendChild(el('div', 'plabel', TR('Prezzo del parcheggio')));
  const row = el('div', 'ptax');
  const minus = el('button', 'pstep', '−'), plus = el('button', 'pstep', '+');
  const set = d => { b.fee = Math.max(0, Math.min(PARK_FEE.max, lotFee(b) + d)); game.dirty = true; renderPanel(); };
  minus.addEventListener('click', () => set(-PARK_FEE.step)); plus.addEventListener('click', () => set(PARK_FEE.step));
  row.append(minus, el('b', 'ptax-v', lotFee(b) ? money(lotFee(b)) : TR('Gratis')), plus);
  box.appendChild(row);
  box.appendChild(el('div', 'pnote', TR('Lo sceglie circa {p}% di chi abita vicino: più è caro, più gente lascia l\'auto in strada.', { p: Math.round(lotAcceptP(b) * 100) })));
  box.appendChild(liveText('div', 'pnote', () => TR('Incassato finora: {m}', { m: money(b.paid || 0) })));
}

// ---------- Parcheggi col cancello: medio (4x2) e a più piani (3x3) ----------
// Percorsi nelle coordinate del parcheggio (u lungo la strada, v verso la strada, la strada oltre v = edge).
const GATE = { R: 0.3, look: 0.34, gap: 0.3 };
// polilinea con gli angoli arrotondati: punti [u, v, muso u, muso v]; rev = in retromarcia (il muso guarda indietro)
function lotPoly(c, R, rev) {
  const out = [], dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d, d]; };
  const push = (u, v, du, dv) => out.push([u, v, rev ? -du : du, rev ? -dv : dv]);
  const d0 = dir(c[0], c[1]); push(c[0][0], c[0][1], d0[0], d0[1]);
  for (let i = 1; i < c.length - 1; i++) {
    const a = dir(c[i - 1], c[i]), b = dir(c[i], c[i + 1]), th = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
    if (th < 0.03) { push(c[i][0], c[i][1], b[0], b[1]); continue; }
    const tn = Math.tan(th / 2), t = Math.min(R * tn, a[2] * (i === 1 ? 0.95 : 0.5), b[2] * (i === c.length - 2 ? 0.95 : 0.5)), r = t / tn;
    const sg = Math.sign(a[0] * b[1] - a[1] * b[0]), p0 = [c[i][0] - a[0] * t, c[i][1] - a[1] * t], C = [p0[0] - a[1] * sg * r, p0[1] + a[0] * sg * r];
    const n = Math.max(3, Math.ceil(th / 0.18));
    for (let k = 0; k <= n; k++) {
      const f = sg * th * k / n, cs = Math.cos(f), sn = Math.sin(f), hx = a[0] * cs - a[1] * sn, hy = a[0] * sn + a[1] * cs;
      const rx = a[1] * sg * r, ry = -a[0] * sg * r;      // dal centro al punto d'inizio dell'arco, girato di f
      push(C[0] + rx * cs - ry * sn, C[1] + rx * sn + ry * cs, hx, hy);
    }
  }
  const dl = dir(c[c.length - 2], c[c.length - 1]); push(c[c.length - 1][0], c[c.length - 1][1], dl[0], dl[1]);
  return out;
}
const gateLane = (P, t) => P.edge + 0.5 + 0.18 * t;   // corsia della strada davanti, verso t (+1 = verso +u)
// entrata: da e (muso h, sulla strada) fino al posto i
function gateEntry(P, e, h, i) {
  const gi = P.gates.in, c = [[e[0], e[1]]];
  if (Math.abs(h[0]) > 0.7) { if ((gi - e[0]) * Math.sign(h[0]) < 0.08) return null; c.push([gi, e[1]]); }
  else c.push([gi, P.edge + 0.1]);
  if (P.tower) { c.push([gi, P.tower.inside]); return lotPoly(c, GATE.R, false); }
  if (P.spotN[i] > 0 && P.spots[i] < gi + 0.5) return null;   // fila davanti troppo vicina al cancello: non ci gira
  c.push([gi, P.aisle], [P.spots[i], P.aisle], [P.spots[i], P.spotV[i]]);
  return lotPoly(c, GATE.R, false);
}
// uscita: dal posto i fino alla corsia della strada verso t (in retromarcia fino alla corsia interna, poi avanti)
function gateExit(P, i, t) {
  const go = P.gates.out, lane = gateLane(P, t), end = [[go, lane], [go + t * 0.45, lane]];
  if (P.tower) return lotPoly([[go, P.tower.inside], ...end], GATE.R, false);
  const us = P.spots[i], ue = Math.max(P.gates.in + 0.15, us - 0.4);
  const back = lotPoly([[us, P.spotV[i]], [us, P.aisle], [ue, P.aisle]], GATE.R, true);
  return back.concat(lotPoly([[ue, P.aisle], [go, P.aisle], ...end], GATE.R, false).slice(1));
}
// taglia il percorso dove passa la linea v = lim (il veicolo vero da una parte, l'auto del parcheggio dall'altra)
function gateSplit(M, lim, goingIn) {
  for (let j = 1; j < M.length; j++) {
    const a = M[j - 1], q = M[j];
    if (goingIn ? q[1] < lim : q[1] > lim) {
      const f = (a[1] - lim) / ((a[1] - q[1]) || 1), S = [a[0] + (q[0] - a[0]) * f, lim, q[2], q[3]];
      return [M.slice(0, j).concat([S]), [S, ...M.slice(j)]];
    }
  }
  return [M, [M[M.length - 1]]];
}
function gateFree(P, L) { return P.spots.map((u, i) => i).filter(i => !L.cars.some(c => c.spot === i) && !(L.res[i] && vehicles.includes(L.res[i]))); }
function gateReserve(b, route, pts) {
  const P = parkOf(b), L = lotOf(b), free = gateFree(P, L);
  if (!free.length) return null;
  const g = lotW(b, P.gates.in, P.edge + 0.5), last = route[route.length - 1];
  if (Math.floor(g[0]) !== last[0] || Math.floor(g[1]) !== last[1]) return null;   // non arriva al cancello d'entrata
  const ew = pts[pts.length - 2], cw = pts[pts.length - 1], dl = Math.hypot(cw[0] - ew[0], cw[1] - ew[1]) || 1;
  const h = rotVec((cw[0] - ew[0]) / dl, (cw[1] - ew[1]) / dl, lotInv(b));
  for (let k = free.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [free[k], free[j]] = [free[j], free[k]]; }
  const pick = e => { for (const i of free) { const M = gateEntry(P, e, h, i); if (M) return { i, M }; } return null; };
  let drop = 1, e = lotL(b, ew[0], ew[1]), r = pick(e);
  const n = route.length;   // il cancello sta subito dopo il bordo del tile: la manovra parte un tile prima, se lì la strada è dritta
  if (!r && Math.abs(h[0]) > 0.7 && n >= 3 && pts.length >= 5 && route[n - 1][0] - route[n - 2][0] === route[n - 2][0] - route[n - 3][0] && route[n - 1][1] - route[n - 2][1] === route[n - 2][1] - route[n - 3][1] && !route[n - 2][2]) {
    const e2 = pts[pts.length - 4]; e = lotL(b, e2[0], e2[1]); drop = 3; r = pick(e);
  }
  if (!r) return null;
  let real = [r.M[0]], rest = r.M;
  if (lotFront(b)) [real, rest] = gateSplit(r.M, P.edge - LOT.split, true);   // la strada si disegna dopo: sulla strada guida il veicolo vero
  for (let i = 0; i < drop; i++) pts.pop();
  for (let i = 1; i < real.length; i++) pts.push(lotWorldPt(b, real[i], i === 1 && drop === 3 ? 0.85 : 0.5, 1));
  return { b: b.id, spot: r.i, rest, tile: real.length > 1 ? [Math.floor(g[0]), Math.floor(g[1])] : null };
}
// un'auto del parcheggio che si muove aspetta se davanti (nel verso in cui va, anche in retromarcia) c'è un'altra auto
// che si muove; se si bloccano a vicenda aspetta quella arrivata dopo; dopo 5 s passa comunque
function gateAhead(c) {
  const q = lotPose(c.path, c.s), n = lotPose(c.path, Math.min(c.path.len, c.s + 0.05)), d = Math.hypot(n[0] - q[0], n[1] - q[1]);
  const m = d > 1e-4 ? [(n[0] - q[0]) / d, (n[1] - q[1]) / d] : [0, 0];
  return { q, a: [q[0] + m[0] * GATE.look, q[1] + m[1] * GATE.look] };
}
function gateHits(A, B) { return Math.hypot(B.q[0] - A.a[0], B.q[1] - A.a[1]) < GATE.gap || Math.hypot(B.q[0] - A.q[0], B.q[1] - A.q[1]) < 0.24; }
function gateBlocked(L, car, dt) {
  const me = gateAhead(car);
  for (const o of L.cars) {
    if (o === car || (o.state !== 'in' && o.state !== 'out')) continue;
    const ot = gateAhead(o);
    if (!gateHits(me, ot)) continue;
    if (gateHits(ot, me) && o.id > car.id && (o.wait || 0) < 5) continue;   // si bloccano a vicenda: aspetta l'altra (arrivata dopo)
    car.wait = (car.wait || 0) + dt;
    if (car.wait < 5) return true;
  }
  car.wait = 0;
  return false;
}
function gateStartOut(b, L, car) {
  const P = parkOf(b), r = car.back;
  if (L.cars.some(o => o !== car && (o.state === 'in' || o.state === 'out'))) return false;   // un'auto alla volta nella corsia
  const to = r && game.buildings.get(r.to), home = r && game.buildings.get(r.home);
  const gw = lotW(b, P.gates.out, P.edge + 0.5), start = [Math.floor(gw[0]), Math.floor(gw[1])];
  const goals = to ? (!car.trip && homeParkGoal(to) || { goals: accessTiles(to) }).goals : entryTiles();
  const route = inMap(start[0], start[1]) && roadAt(start[0], start[1]) && goals.length ? findRoute([start], goals) : null;
  if (!route || route.length < 2) return (car.tries = (car.tries || 0) + 1) > 6 ? 'gone' : false;
  const rp = routePoints(route, false, !to), p0 = lotL(b, rp[0][0], rp[0][1]), p1 = lotL(b, rp[1][0], rp[1][1]);
  const du = p1[0] - p0[0], t = Math.abs(du) > 0.2 ? Math.sign(du) : (p0[0] < P.gates.out ? -1 : 1);
  const M = gateExit(P, car.spot, t), Q = M[M.length - 1];
  if (!lotClear(b, [[Q[0], Q[1], 0.75], [P.gates.out, P.edge + 0.32, 0.6], [P.gates.out - t * 0.5, gateLane(P, t), 0.5]])) return false;   // passa qualcuno: aspetta
  let skip = 0;
  while (skip < rp.length - 1) { const q = lotL(b, rp[skip][0], rp[skip][1]); if ((q[0] - Q[0]) * t > 0.04) break; skip++; }
  const front = lotFront(b);
  car.out = { tile: front ? start : null, route, to, home, out: !to, t, skip };
  if (front) { const [mine, road] = gateSplit(M, P.edge - LOT.split, false); car.path = lotPathOf(mine); car.out.pre = road.slice(1).map((p, i, a) => lotWorldPt(b, p, 0.5, i === a.length - 1 ? 0 : 1)); }
  else { car.path = lotPathOf(M); car.out.pre = [lotWorldPt(b, Q, 0.6, 0)]; }
  if (!car.out.pre.length) car.out.pre = [lotWorldPt(b, Q, 0.6, 0)];
  car.state = 'out'; car.s = 0;
  return true;
}
// sbarra del cancello: su se un'auto del parcheggio le passa vicino (o un veicolo vero sul tile davanti sta entrando)
// Sbarre dei cancelli (17/12, l'utente: "la sbarra si apre un poco dopo che la macchina passa"). Prima l'altezza della
// sbarra veniva dalla distanza dell'auto a ogni fotogramma, e solo dell'auto già dentro il parcheggio: l'auto che arrivava
// dalla strada (un veicolo vero) non faceva ridisegnare l'edificio, che restava in memoria con la sbarra giù, e la sbarra
// si alzava quando il muso era già sotto. Adesso ogni sbarra ha il suo stato (L.arm[u] = { v 0..1, hold }): si alza
// PRIMA che arrivi l'auto (veicolo vero entro GATE_ARM.road dalla colonnina, auto del parcheggio entro GATE_ARM.near),
// in GATE_ARM.up s, resta su GATE_ARM.hold s dopo che l'auto è passata e poi scende in GATE_ARM.down s. Finché una
// sbarra non è giù l'edificio si disegna dal vivo (lotLive).
const GATE_ARM = { near: 0.95, road: 1.8, up: 0.4, down: 0.7, hold: 0.6 };
function gateArmUp(b, u) {
  const L = b && b._lot, s = L && L.arm && L.arm[u];
  return s ? s.v : 0;
}
function gateArmTick(b, L, P, dt) {
  const arm = L.arm || (L.arm = {}), gates = P.gates.in === P.gates.out ? [P.gates.in] : [P.gates.in, P.gates.out];
  let moving = false;
  for (const u of gates) {
    let want = false;
    for (const c of L.cars) if (c.state === 'in' || c.state === 'out') {
      const q = lotPose(c.path, c.s);
      if (Math.hypot(q[0] - u, q[1] - (P.edge - 0.2)) < GATE_ARM.near) want = true;
    }
    if (!want && u === P.gates.in) for (const i in L.res) {   // l'auto che arriva dalla strada e ha il posto prenotato
      const v = L.res[i];
      if (!v || !v.lotTile2 || !vehicles.includes(v)) continue;
      const p = v.sp || vehiclePos(v);
      if (!p) continue;
      const q = lotL(b, p.mx, p.my);
      if (Math.abs(q[0] - u) < GATE_ARM.road && q[1] > P.edge - 0.6 && q[1] < P.edge + 1.4) want = true;
    }
    const s = arm[u] || (arm[u] = { v: 0, hold: 0 });
    if (want) s.hold = GATE_ARM.hold; else s.hold = Math.max(0, s.hold - dt);
    s.v = Math.max(0, Math.min(1, s.v + (s.hold > 0 ? dt / GATE_ARM.up : -dt / GATE_ARM.down)));
    if (s.v > 0) moving = true;
  }
  return moving;
}

// ---------- disegni ----------
const PK_ASPH = '#4f5258', PK_KERB = '#c9c4b8', PK_GRASS = '#5ead49', PK_PAVE = '#cfc9bd';
const PK_CONC = { l: '#cfccc3', r: '#aeaba2', t: '#dedbd2', plain: true };   // (hflat è in city.js, caricato dopo)
// freccia dipinta a terra: in (u, v) verso (du, dv), lunga L
function pkArrow(c, ax, ay, base, r, u, v, du, dv, L = 0.22, col = '#f2f2f2') {
  const nu = -dv, nv = du, w = L * 0.16, hw = L * 0.36, hl = L * 0.42, P = (a, b) => [u + du * a + nu * b, v + dv * a + nv * b];
  groundPoly(c, ax, ay, base, r, [P(-L / 2, -w), P(L / 2 - hl, -w), P(L / 2 - hl, -hw), P(L / 2, 0), P(L / 2 - hl, hw), P(L / 2 - hl, w), P(-L / 2, w)], col);
}
// cartello blu con la P su un palo alto z (sempre girato verso chi guarda)
function pkSign(u, v, z = 12, k = 1, z0 = 0) {
  return { box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: z + 6 * k, z: z0, draw() {
    const g = R_C, a = agP(u, v, z0), p = agP(u, v, z0 + z);
    enLn(a, p, '#6f757d', 0.7);
    pkP(g, p[0], p[1] - 0.4 * k, k);
  } };
}
function pkP(g, x, y, k) {
  g.fillStyle = '#f4f4f4'; g.fillRect(x - 2.6 * k, y - 2.5 * k, 5.2 * k, 5.2 * k);
  g.fillStyle = '#2f62c9'; g.fillRect(x - 2.2 * k, y - 2.1 * k, 4.4 * k, 4.4 * k);
  g.fillStyle = '#ffffff'; g.fillRect(x - 1.0 * k, y - 1.3 * k, 0.7 * k, 2.9 * k); g.fillRect(x - 1.0 * k, y - 1.3 * k, 2.0 * k, 0.6 * k); g.fillRect(x + 0.5 * k, y - 1.3 * k, 0.6 * k, 1.7 * k); g.fillRect(x - 1.0 * k, y - 0.1 * k, 2.0 * k, 0.6 * k);
}
// sbarra del cancello: colonnina a (u, v) e asta bianca e rossa verso du (lunga L) che si alza
function pkBarrier(b, u, v, du, L, gu) {
  return { box: [u - 0.035, v - 0.035, u + 0.035, v + 0.035], h: 6, draw() {
    const g = R_C, up = gateArmUp(b, gu), base = agP(u, v, 0), top = agP(u, v, 5);
    sbFill(g, [agP(u - 0.03, v, 0), agP(u + 0.03, v, 0), agP(u + 0.03, v, 5), agP(u - 0.03, v, 5)], '#e8e4da');
    g.fillStyle = '#f2c230'; g.fillRect(top[0] - 1.3, top[1] - 1.2, 2.6, 1.6);
    const a = up * Math.PI / 2 * 0.95, n = 6;
    for (let k = 0; k < n; k++) {   // asta a strisce
      const f0 = k / n, f1 = (k + 1) / n;
      const p0 = agP(u + du * L * f0 * Math.cos(a), v, 4.6 + L * f0 * Math.sin(a) * 22), p1 = agP(u + du * L * f1 * Math.cos(a), v, 4.6 + L * f1 * Math.sin(a) * 22);
      enLn(p0, p1, k % 2 ? '#e0453a' : '#f4f4f4', 1.1);
    }
    void base;
  } };
}
// casotto del custode (cassa automatica): cemento, vetro sul davanti, tetto piano sporgente
function pkBooth(u0, v0, u1, v1) {
  return { group: [
    { box: [u0, v0, u1, v1], h: 9, col: PK_CONC, doors: [{ face: '+v', a: u0 + 0.03, b: u1 - 0.03, z0: 3.5, z1: 7.5, color: '#9fd3e8' }, { face: '-u', a: v0 + 0.03, b: v1 - 0.03, z0: 3.5, z1: 7.5, color: '#9fd3e8' }, { face: '+u', a: v0 + 0.05, b: v1 - 0.05, z0: 0, z1: 7, color: '#6a7078' }, { face: '-v', a: u0 + 0.05, b: u1 - 0.05, z0: 4, z1: 7, color: '#9fd3e8' }] },
    { box: [u0 - 0.02, v0 - 0.02, u1 + 0.02, v1 + 0.02], z: 9, h: 1.4, col: hflat('#2f62c9', '#244ea3', '#3a70d8') },
  ] };
}
// colonnina per pagare: grigia con lo schermo e la fessura
function pkPay(u, v) {
  return { box: [u - 0.035, v - 0.025, u + 0.035, v + 0.025], h: 7, col: hflat('#5b6470', '#48505a', '#6c7580'),
    doors: [{ face: '+v', a: u - 0.022, b: u + 0.022, z0: 3.6, z1: 5.8, color: '#7fd0f0' }, { face: '-u', a: v - 0.015, b: v + 0.015, z0: 3.6, z1: 5.8, color: '#7fd0f0' }, { face: '+u', a: v - 0.015, b: v + 0.015, z0: 1, z1: 2.4, color: '#f2c230' }, { face: '-v', a: u - 0.02, b: u + 0.02, z0: 1, z1: 2.4, color: '#f2c230' }] };
}
// colonnina di ricarica verde (posti per le auto elettriche)
function pkCharger(u, v) {
  return { box: [u - 0.022, v - 0.018, u + 0.022, v + 0.018], h: 6, col: hflat('#3fa34d', '#2f7f3a', '#5cc06a'),
    doors: [{ face: '+v', a: u - 0.014, b: u + 0.014, z0: 3.4, z1: 5, color: '#e8f8ff' }, { face: '+u', a: v - 0.01, b: v + 0.01, z0: 3.4, z1: 5, color: '#e8f8ff' }, { face: '-u', a: v - 0.01, b: v + 0.01, z0: 3.4, z1: 5, color: '#e8f8ff' }, { face: '-v', a: u - 0.014, b: u + 0.014, z0: 3.4, z1: 5, color: '#e8f8ff' }] };
}
// auto finte nelle icone e nelle anteprime (i posti i)
function pkFakeCars(P, list) {
  return list.map(i => { const q = lotSpotPose(P, i); return agVehicle('car', q[0], q[1], true, CAR_COLORS[(i * 5 + 2) % CAR_COLORS.length]); });
}

// Parcheggio medio 4x2: due file di posti, corsia a senso unico, cancelli con la sbarra, siepi, alberi, lampioni
function drawParkingMid(c, ax, ay, base, r, b) { withRotRect(4, 2, () => {
  agSet(c, ax, ay, base, r);
  const P = PARK.parkingMid, G = (bx, col) => groundRect(c, ax, ay, base, bx, r, col), Ln = (pts, col = '#eeeeee', w = 0.6) => groundLine(c, ax, ay, base, r, pts, col, w);
  G([0.02, 0.02, 3.98, 1.98], PK_KERB);
  G([0.05, 0.05, 3.95, 1.95], PK_GRASS);
  G([0.44, 0.1, 3.56, 0.58], PK_ASPH);              // fila dietro
  G([0.2, 0.56, 3.8, 1.6], PK_ASPH);                // corsia e fila davanti
  G([0.26, 1.58, 0.74, 2.0], PK_ASPH); G([3.26, 1.58, 3.74, 2.0], PK_ASPH);   // cancelli
  G([1.37, 1.6, 1.63, 2.0], PK_PAVE);               // passaggio a piedi verso la strada
  if (DETAIL) {
    const A = P.spots.slice(0, 12), B = P.spots.slice(12);
    for (const u of [...new Set(A.flatMap(x => [x - 0.11, x + 0.11]).map(x => Math.round(x * 100) / 100))]) Ln([[u, 0.12], [u, 0.56]]);
    for (const u of [...new Set(B.flatMap(x => [x - 0.11, x + 0.11]).map(x => Math.round(x * 100) / 100))]) Ln([[u, 1.16], [u, 1.58]]);
    G([3.17, 0.13, 3.39, 0.55], '#3f8a55'); for (const x of [3.17, 3.39]) Ln([[x, 0.12], [x, 0.56]], '#d8f0dc');   // posto per le auto elettriche
    G([0.94, 1.17, 1.14, 1.57], '#3b63b8'); Ln([[0.94, 1.16], [0.94, 1.58]]); Ln([[1.14, 1.16], [1.14, 1.58]]);       // posto per i disabili
    groundPoly(c, ax, ay, base, r, ellipsePts(1.04, 1.4, 0.05, 0.05, 10), '#f4f4f4');
    for (let k = 0; k < 4; k++) G([1.41, 0.62 + k * 0.13, 1.59, 0.68 + k * 0.13], '#f2f2f2');              // strisce pedonali sulla corsia
    pkArrow(c, ax, ay, base, r, 0.9, P.aisle, 1, 0); pkArrow(c, ax, ay, base, r, 2.3, P.aisle, 1, 0); pkArrow(c, ax, ay, base, r, 3.15, P.aisle, 1, 0);
    pkArrow(c, ax, ay, base, r, 0.5, 1.32, 0, -1, 0.2); pkArrow(c, ax, ay, base, r, 3.5, 1.32, 0, 1, 0.2);
    Ln([[0.74, 1.985], [1.37, 1.985]], '#f2c230', 0.5); Ln([[1.63, 1.985], [3.26, 1.985]], '#f2c230', 0.5);
  }
  const cars = b && parkOf(b) ? lotCarParts(b) : pkFakeCars(P, [1, 3, 4, 7, 9, 12, 15, 16, 19]);
  drawParts2(c, ax, ay, base, r, [
    hedge(0.44, 0.04, 3.1, 0.1), hedge(3.44, 0.04, 3.56, 0.1),
    partTree(c, ax, ay, base, 0.22, 0.3, 3 + (b ? b.ax : 0)), partTree(c, ax, ay, base, 3.78, 0.3, 7 + (b ? b.ay : 0)),
    hedge(0.08, 0.62, 0.17, 1.55), hedge(3.83, 0.62, 3.92, 1.55),
    pkCharger(3.2, 0.13), pkCharger(3.36, 0.13),
    pkBooth(0.8, 1.66, 1.0, 1.86), pkBarrier(b, 0.77, 1.9, -1, 0.5, P.gates.in),
    pkBarrier(b, 3.23, 1.9, 1, 0.5, P.gates.out),
    hedge(1.06, 1.66, 1.33, 1.74), hedge(1.82, 1.66, 2.34, 1.74), hedge(2.56, 1.66, 3.2, 1.74),
    pkSign(1.31, 1.88, 13), pkPay(1.7, 1.8), parkBin(1.72, 1.92), parkLamp(2.45, 1.82), parkLamp(0.13, 1.82), parkLamp(3.87, 1.82),
    ...cars,
  ]);
}); }

// Parcheggio a più piani 3x3: piano terra col cancello che entra sotto i piani, tre piani aperti (si vedono le auto dentro),
// tetto con i posti all'aperto, torre delle scale e dell'ascensore con la P blu
const PKT = { body: [0.1, 0.1, 2.9, 2.4], floorH: 10, floors: 4, tower: [2.32, 2.44, 2.88, 2.88], towerH: 62 };
const PKT_ROOF = (() => {   // posti sul tetto: [u, v, muso v]
  const out = [];
  for (const u of [0.35, 0.58, 0.81, 1.04, 1.27, 1.5, 1.73, 1.96, 2.19, 2.42, 2.65]) out.push([u, 0.44, -1], [u, 2.04, 1]);
  return out;
})();
// sagome delle auto dietro le aperture di un piano (occ = quanto è pieno, seme per i colori)
function pktCars(face, B, z0, occ, seed) {
  if (!DETAIL || !sbSeen(face)) return;
  const [a, b] = agFaceSpan(face, B);
  for (let t = a + 0.12, k = 0; t < b - 0.12; t += 0.23, k++) {
    if (hash(k, seed, 17) > occ) continue;
    const col = CAR_COLORS[Math.floor(hash(k, seed, 23) * CAR_COLORS.length)], w = 0.085;
    trRect(face, B, t - w, t + w, z0 + 0.4, z0 + 3.0, shadeC(col, -0.25));        // fiancata in ombra (dentro è buio)
    trRect(face, B, t - w * 0.7, t + w * 0.7, z0 + 3.0, z0 + 4.6, '#20262e');      // vetri
    trRect(face, B, t - w * 0.7, t + w * 0.7, z0 + 4.6, z0 + 5.0, shadeC(col, -0.1));
    trRect(face, B, t - w, t - w + 0.02, z0 + 1.8, z0 + 2.4, '#ff5a4a'); trRect(face, B, t + w - 0.02, t + w, z0 + 1.8, z0 + 2.4, '#ff5a4a');
  }
}
function pktP(face, B, t0, t1, z0, z1) {   // P bianca su fondo blu dipinta su una faccia
  if (!sbSeen(face)) return;
  const w = t1 - t0, H = z1 - z0, flip = agFacePt(face, B, t1, z0)[0] < agFacePt(face, B, t0, z0)[0];   // la lettera si legge da sinistra a destra sullo schermo
  const R = (a0, a1, b0, b1, col) => trRect(face, B, t0 + w * (flip ? 1 - a1 : a0), t0 + w * (flip ? 1 - a0 : a1), z0 + H * b0, z0 + H * b1, col);
  R(0, 1, 0, 1, '#f4f4f4'); R(0.08, 0.92, 0.08, 0.92, '#2f62c9');
  R(0.3, 0.44, 0.2, 0.8, '#fff'); R(0.3, 0.7, 0.68, 0.8, '#fff'); R(0.58, 0.7, 0.46, 0.8, '#fff'); R(0.3, 0.7, 0.46, 0.57, '#fff');
}
function drawParkingTower(c, ax, ay, base, r, b) { withRotSize(3, () => {
  agSet(c, ax, ay, base, r);
  const P = PARK.parkingTower, G = (bx, col) => groundRect(c, ax, ay, base, bx, r, col), FH = PKT.floorH, B = PKT.body;
  const L = b && b._lot, cap = P.spots.length, occ = L ? L.cars.filter(c => c.state !== 'in' && c.state !== 'out').length / cap : b ? 0 : 0.62;   // auto finte solo nelle icone
  G([0.02, 0.02, 2.98, 2.98], PK_KERB);
  G([0.85, 2.4, 2.98, 2.98], PK_PAVE);
  G([0.15, 1.5, 0.85, 2.4], '#2b2e33');             // dentro il cancello: buio
  G([0.15, 2.4, 0.85, 3.0], PK_ASPH);
  if (DETAIL) {
    for (let k = 0; k < 6; k++) G([0.16 + k * 0.115, 2.4, 0.21 + k * 0.115, 2.46], k % 2 ? '#2b2b2b' : '#f2c230');   // strisce gialle e nere all'entrata
    pkArrow(c, ax, ay, base, r, 0.33, 2.72, 0, -1, 0.2); pkArrow(c, ax, ay, base, r, 0.67, 2.72, 0, 1, 0.2);
    groundLine(c, ax, ay, base, r, [[0.5, 2.48], [0.5, 2.98]], '#f2c230', 0.5);
    groundLine(c, ax, ay, base, r, [[0.85, 2.985], [2.98, 2.985]], '#f2c230', 0.5);
  }
  const openings = (faces, list) => faces.flatMap(f => list.map(z => ({ face: f, a: (f[1] === 'v' ? B[0] : B[1]) + 0.04, b: (f[1] === 'v' ? B[2] : B[3]) - 0.04, z0: z + 2.6, z1: z + 8.4, color: '#2a2e35' })));
  const columns = (BX, faces, z0, z1) => { if (!DETAIL) return; for (const f of faces) { if (!sbSeen(f)) continue; const [a, bb] = agFaceSpan(f, BX); for (let t = a + 0.02; t <= bb - 0.02 + 1e-6; t += (bb - a - 0.04) / Math.max(1, Math.round((bb - a) / 0.47))) trRect(f, BX, t - 0.025, t + 0.025, z0, z1, '#bdbab1'); } };
  const rails = (BX, faces, z) => { if (!DETAIL) return; for (const f of faces) { if (!sbSeen(f)) continue; const [a, bb] = agFaceSpan(f, BX); aline(R_C, agFacePt(f, BX, a, z), agFacePt(f, BX, bb, z), '#d8d5cc', 0.6); } };
  const roofCars = [];
  PKT_ROOF.forEach(([u, v, n], k) => {   // sul tetto: i posti dispari dell'elenco (spot = 2k + 1)
    const car = L ? L.cars.find(o => o.spot === 2 * k + 1 && o.state !== 'in' && o.state !== 'out') : (!b && hash(k, 3, 7) < occ ? { color: CAR_COLORS[(k * 7) % CAR_COLORS.length], model: k % 4 } : null);
    if (!car) return;
    roofCars.push({ box: [u - LOT.cw, v - LOT.cl, u + LOT.cw, v + LOT.cl], z: FH * PKT.floors, h: 8, draw(bx) {
      const mx = SB_X + (bx[0] + bx[2]) / 2, my = SB_Y + (bx[1] + bx[3]) / 2, f = rotVec(0, n, SB_R);
      drawVehicle(R_C, { kind: 'car', color: car.color, model: car.model, pos: { mx, my, h: SB_B + FH * PKT.floors / STEP }, pts: [[mx, my], [mx + f[0], my + f[1]]], seg: 0 });
    } });
  });
  const ZR = FH * PKT.floors, roofLamp = (u, v) => ({ box: [u - 0.025, v - 0.025, u + 0.025, v + 0.025], z: ZR, h: 13, draw() {
    const g = R_C, a = agP(u, v, ZR), p = agP(u, v, ZR + 11);
    enLn(a, p, '#5b6168', 0.8); g.fillStyle = '#5b6168'; g.fillRect(p[0] - 1.6, p[1] - 0.6, 3.2, 0.9); g.fillStyle = '#fff4c0'; g.fillRect(p[0] - 1.3, p[1] + 0.2, 2.6, 0.5);
  } });
  const fronts = ['+v', '+u', '-v', '-u'];
  drawParts2(c, ax, ay, base, r, [
    // piano terra: a destra del cancello e dietro
    { box: [0.85, B[1], B[2], B[3]], h: FH, col: PK_CONC, doors: openings(['+v', '+u', '-v'], [0]).map(d => d.face === '+v' ? Object.assign(d, { b: PKT.tower[0] - 0.06 }) : d).concat([{ face: '-u', a: 1.55, b: 2.35, z0: 0, z1: 0.8, color: '#f2c230' }]),
      after() { columns([0.85, B[1], B[2], B[3]], ['+v', '+u', '-v'], 2.6, 8.4); pktCars('+u', [0.85, B[1], B[2], B[3]], 2.6, occ, 11); pktCars('-v', [0.85, B[1], B[2], B[3]], 2.6, occ, 12); pktCars('+v', [0.85, B[1], PKT.tower[0] - 0.06, B[3]], 2.6, occ, 13); rails([0.85, B[1], B[2], B[3]], ['+v', '+u', '-v'], 5.6); } },
    { box: [B[0], B[1], 0.85, 1.5], h: FH, col: PK_CONC, doors: [{ face: '+v', a: 0.2, b: 0.8, z0: 0, z1: 8.6, color: '#3a3e45' }, { face: '-u', a: 0.2, b: 1.45, z0: 2.6, z1: 8.4, color: '#2a2e35' }, { face: '-v', a: 0.14, b: 0.81, z0: 2.6, z1: 8.4, color: '#2a2e35' }],
      after() { if (DETAIL && sbSeen('+v')) { pktP('+v', [B[0], B[1], 0.85, 1.5], 0.42, 0.58, 4, 7.4); trRect('+v', [B[0], B[1], 0.85, 1.5], 0.2, 0.8, 0, 0.6, '#f2c230'); } } },
    { box: [B[0], 1.5, 0.15, B[3]], h: FH, col: PK_CONC, doors: [{ face: '-u', a: 1.56, b: 2.34, z0: 2.6, z1: 8.4, color: '#2a2e35' }] },
    // tre piani sopra, aperti, e il tetto con i posti
    { box: B, z: FH, h: FH * (PKT.floors - 1), col: PK_CONC, doors: openings(fronts, [0, FH, 2 * FH]).map(d => d.face === '+v' ? Object.assign(d, { b: B[2] - 0.04 }) : d),
      after(bx, top) {
        const zs = [1, 2, 3].map(k => k * FH);
        columns(B, fronts, FH + 2.6, FH * PKT.floors);
        zs.forEach((z, k) => { for (const f of fronts) pktCars(f, B, z + 2.6, Math.min(1, occ * (1.15 - k * 0.12)), 20 + k * 4 + fronts.indexOf(f)); rails(B, fronts, z + 5.6); });
        if (DETAIL && sbSeen('+v')) { trRect('+v', B, 0.15, 0.85, FH, FH + 0.8, '#f2c230'); for (let k = 0; k < 7; k++) trRect('+v', B, 0.15 + k * 0.1, 0.2 + k * 0.1, FH, FH + 0.8, '#2b2b2b'); pktP('+v', B, 0.36, 0.64, FH + 1.6, FH + 8.2); }   // trave gialla e nera (altezza massima) e la P appesa sopra l'entrata
        agFlatRoof(B, top, '#5d6168', '#e2dfd6');
        if (!DETAIL) return;
        const T = top + 0.2 / STEP, ln = (u0, v0, u1, v1, col = '#eeeeee', w = 0.6) => aline(R_C, sbP(u0, v0, T), sbP(u1, v1, T), col, w);
        for (const u of [0.235, 0.465, 0.695, 0.925, 1.155, 1.385, 1.615, 1.845, 2.075, 2.305, 2.535, 2.765]) { ln(u, 0.2, u, 0.68); ln(u, 1.8, u, 2.3); }
        sbFill(R_C, [[1.05, 1.02], [1.95, 1.02], [1.95, 1.48], [1.05, 1.48]].map(([u, v]) => sbP(u, v, T)), '#2a2e35');   // rampa che scende
        for (const [u0, v0, u1, v1] of [[1.05, 1.02, 1.95, 1.02], [1.05, 1.48, 1.95, 1.48]]) ln(u0, v0, u1, v1, '#f2c230', 1);
        for (const u of [1.25, 1.5, 1.75]) { ln(u - 0.06, 1.17, u, 1.25, '#f2c230', 0.7); ln(u, 1.25, u - 0.06, 1.33, '#f2c230', 0.7); }
      } },
    // torre delle scale e dell'ascensore
    { box: PKT.tower, h: PKT.towerH, col: hflat('#e4e1d8', '#c4c1b7', '#f0ede4'), doors: [
      { face: '+v', a: 2.5, b: 2.7, z0: 0, z1: 8.5, color: '#9fd3e8' }, { face: '+v', a: 2.42, b: 2.78, z0: 11, z1: 48, color: '#a9d6ea' },
      { face: '+u', a: 2.5, b: 2.82, z0: 4, z1: 48, color: '#a9d6ea' }, { face: '-u', a: 2.5, b: 2.82, z0: 4, z1: 48, color: '#a9d6ea' }, { face: '-v', a: 2.42, b: 2.78, z0: 43, z1: 49, color: '#a9d6ea' }],
      after(bx, top) {
        agFlatRoof(PKT.tower, top, '#9aa1a9', '#f0ede4');
        if (!DETAIL) return;
        for (const f of fronts) { const [a, bb] = agFaceSpan(f, PKT.tower); for (let z = 14; z < 48; z += FH) if (sbSeen(f)) trRect(f, PKT.tower, a + 0.06, bb - 0.06, z, z + 0.6, '#d8d5cc'); pktP(f, PKT.tower, a + 0.1, bb - 0.1, 51.5, 59.5); }
      } },
    // davanti: sbarra, colonnina dei biglietti, aiuole, alberi, panchina, bici
    pkBarrier(b, 0.88, 2.62, -1, 0.68, P.gates.in), pkPay(0.09, 2.66),
    hedge(0.9, 2.85, 1.25, 2.93), partTree(c, ax, ay, base, 1.48, 2.7, 5 + (b ? b.ax : 0)), parkBin(1.86, 2.88),
    bench(2.1, 2.6, true), pbBikes(1.95, 2.25, 2.86),
    roofLamp(0.18, 0.18), roofLamp(2.82, 0.18), roofLamp(0.18, 2.32), roofLamp(2.82, 2.32),
    ...roofCars,
    ...(b && b._lot ? lotCarParts(b) : []),
  ]);
}); }
