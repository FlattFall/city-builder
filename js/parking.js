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
  return { id: pk().seq++, type: 'street', home, x, y, d, k, key: slotKey(x, y, d, k), mx: g.mx, my: g.my, dir: g.h, color, model, state: 'parked',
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
  if (lc.people > 0 && !lc.seeded) { car.arr = { n: Math.min(lc.people, 4), sent: 0, t: 0.3 }; pk().busy.push(car); }
}
// le auto di una casa che sono davvero ancora al loro posto
function homeCarList(h) {
  const S = pk(), l = S.homes.get(h.id);
  if (!l) return [];
  for (const c of l.slice()) if (c.type === 'lot') { const b = game.buildings.get(c.b); if (!b || !b._lot || !b._lot.cars.includes(c.lc)) pkRemove(c); }
  return S.homes.get(h.id) || [];
}

// ---------- dove va a parcheggiare chi torna a casa ----------
function parkingLots() {
  const S = pk();
  if (!S.lots || game.simT - S.lotsT > 2 || game.simT < S.lotsT) { S.lotsT = game.simT; S.lots = [...game.buildings.values()].filter(b => b.kind === 'parking'); }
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
  let best = null, bd = STREET.lotRadius + 0.01;
  for (const l of parkingLots()) {
    if (!game.buildings.has(l.id)) continue;
    const d = distToBuilding(l, h.ax, h.ay);
    if (d < bd) { const g = lotFrontTiles(l, true); if (g.length) { bd = d; best = { type: 'lot', b: l, goals: g }; } }
  }
  return best || { type: 'street', goals: accessTiles(h) };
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
function streetDepart(car, h, dest, people) {
  const route = findRoute([[car.x, car.y]], accessTiles(dest));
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
  if (!spawnCommute(h, dest, h, false, people, { route, pre, skip, color: car.color, model: car.model, park: true })) return null;
  pkRemove(car);
  return true;
}
function carDepart(car, h, dest, people) {
  if (car.type === 'street') return streetDepart(car, h, dest, people);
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
    const r = carDepart(car, h, dest, c.n);
    if (r) { car.call = null; continue; }
    if (r === null || ++c.tries > 40) { car.call = null; if (car.state !== 'gone') car.state = 'parked'; }   // non si può partire: resta lì
  }
  S.busy = S.busy.filter(c => c.state !== 'gone' && (c.arr || c.call));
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
    for (const l of parkingLots()) { if (n >= want) break; if (distToBuilding(l, h.ax, h.ay) <= STREET.lotRadius) while (n < want && put(l)) n++; }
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
  const used = () => (b._lot ? b._lot.cars.length : 0), tot = PARK.parking.spots.length;
  const homes = () => [...game.buildings.values()].filter(h => isHome(h) && distToBuilding(b, h.ax, h.ay) <= STREET.lotRadius).length;
  box.appendChild(liveText('div', 'pnote', () => TR('Posti occupati: {n} su {t}.', { n: used(), t: tot })));
  box.appendChild(liveText('div', 'pnote', () => TR('Le {n} case entro {r} tile lasciano qui la macchina invece che in strada.', { n: homes(), r: STREET.lotRadius })));
  box.appendChild(el('div', 'pnote', TR('Serve la strada davanti; non servono lavoratori. Quando è pieno le altre auto restano lungo il marciapiede.')));
}
