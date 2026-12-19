// ---------- Parco divertimenti (amuse.js, 0.47.0) ----------
// Richiesta dell'utente (20/12): "una struttura di ticket dove la gente entra e poi si può selezionare un editor con circa
// 20 strutture che si possono posizionare dentro il parco e sistemare un po' come uno meglio preferisce".
// - L'INGRESSO (amusePark, 4x2, davanti la strada) è il parco: biglietto (prezzo scelto nel pannello), lavoratori di
//   tutto il parco (jobsOf -> apJobs: AP.entranceJobs + quelli delle strutture collegate), soldi, visitatori.
// - EDITOR (game.parkEdit = id dell'ingresso; si apre appena il giocatore mette l'ingresso e dal pannello): la zona è
//   AP.radius tile intorno all'ingresso (colorata); vialetti = t.ap (id del parco) sui tile liberi; strutture = BUILDINGS
//   con apark (b.park = id del parco), messe con gli strumenti normali (anteprima, R per girarle, cantiere, ruspa).
// - Una struttura lavora se tocca un vialetto collegato all'ingresso (apLink, a ogni giro dei conti e quando cambia
//   qualcosa: AP_STATE.ver).
// - Visitatori: nel parco stanno e.apIn persone (abitanti vicini e turisti, divertimento, capienza, prezzo, ora, stagione,
//   pioggia, cibo e bagni); una parte si vede camminare sui vialetti (AP_WALK), fare la fila e sparire nelle giostre.
// - Disegni: amuse-bld.js (ingresso, vialetti, chioschi, servizi) e amuse-rides.js (le giostre).
const AP = {
  radius: 16,           // zona del parco intorno all'ingresso (tile, come il raggio dei campi)
  every: 5,             // ogni quanti secondi di gioco si fanno i conti
  open: [9, 23.5],      // orario (con giorno e notte)
  reach: 45,            // da quanto lontano viene la gente della città (tile dall'ingresso)
  visit: 0.06,          // abitanti vicini dentro il parco nello stesso momento (con un parco pieno di cose)
  tourists: 0.25,       // ospiti degli hotel vicini che vengono al parco
  stay: 180,            // quanto resta un visitatore (s di gioco): ogni stay s entra di nuovo tutta la gente che c'è
  happyR: 30,           // case più felici entro questo raggio
  maxWalk: 60,          // visitatori che si vedono al massimo (per parco)
  walkShare: 0.3,       // quanti dei visitatori si vedono camminare
  speed: 0.42,          // passo dei visitatori (tile al secondo)
  entranceJobs: 4,      // lavoratori dell'ingresso (biglietteria); le strutture aggiungono i loro
  season: [1, 1.3, 0.85, 0.45],
};
// sezioni dell'editor: [id, nome]
const AP_SECTIONS = [['big', 'Grandi attrazioni'], ['ride', 'Giostre'], ['food', 'Cibo e negozi'], ['more', 'Spettacoli e decorazioni']];
// fun = divertimento, cap = persone a bordo, jobs = lavoratori, upkeep = manutenzione (€/min), ride = durata del giro (s),
// spend = € in più per visitatore (cibo e negozi), wc = bagni, deco = abbellimento
const AP_ITEMS = {
  apCoaster:  { sec: 'big', fun: 30, cap: 24, jobs: 4, upkeep: 60, ride: 40 },
  apFlume:    { sec: 'big', fun: 22, cap: 16, jobs: 3, upkeep: 40, ride: 35 },
  apWheel:    { sec: 'big', fun: 18, cap: 36, jobs: 2, upkeep: 30, ride: 45 },
  apDrop:     { sec: 'big', fun: 20, cap: 16, jobs: 2, upkeep: 35, ride: 25 },
  apPirate:   { sec: 'big', fun: 14, cap: 24, jobs: 2, upkeep: 20, ride: 30 },
  apKiddie:   { sec: 'big', fun: 10, cap: 12, jobs: 2, upkeep: 15, ride: 30 },
  apCarousel: { sec: 'ride', fun: 7, cap: 16, jobs: 1, upkeep: 8, ride: 30 },
  apCups:     { sec: 'ride', fun: 7, cap: 16, jobs: 1, upkeep: 8, ride: 25 },
  apBumper:   { sec: 'ride', fun: 9, cap: 12, jobs: 1, upkeep: 12, ride: 30 },
  apSwings:   { sec: 'ride', fun: 9, cap: 16, jobs: 1, upkeep: 10, ride: 30 },
  apHaunted:  { sec: 'ride', fun: 11, cap: 12, jobs: 2, upkeep: 14, ride: 40 },
  apSpiral:   { sec: 'ride', fun: 5, cap: 6, jobs: 1, upkeep: 5, ride: 15 },
  apIce:      { sec: 'food', spend: 1.5, jobs: 1, upkeep: 2, ride: 10 },
  apCandy:    { sec: 'food', spend: 1.5, jobs: 1, upkeep: 2, ride: 10 },
  apFood:     { sec: 'food', spend: 4, jobs: 3, upkeep: 6, ride: 25 },
  apGifts:    { sec: 'food', spend: 2, jobs: 1, upkeep: 2, ride: 12 },
  apStage:    { sec: 'more', fun: 6, cap: 30, jobs: 3, upkeep: 10, ride: 30 },
  apWC:       { sec: 'more', wc: true, upkeep: 2, ride: 8 },
  apFountain: { sec: 'more', deco: 3, upkeep: 1, ride: 6 },
  apGarden:   { sec: 'more', deco: 1, ride: 5 },
};
const AP_KINDS = Object.keys(AP_ITEMS);
const AP_STATE = { ver: 1, acc: 0, parks: [], popT: -99 };
function apChanged() { AP_STATE.ver++; requestDraw(); }
const isApItem = b => !!(b && AP_ITEMS[b.kind]);
function apParks() { const out = []; for (const b of game.buildings.values()) if (b.kind === 'amusePark') out.push(b); return out; }
function apJobs(b) { return b._apJobs != null ? b._apJobs : AP.entranceJobs; }
function apParkOf(r) { const e = r && r.park && game.buildings.get(r.park); return e && e.kind === 'amusePark' ? e : null; }

// ---- controlli degli strumenti (checkTool, game.js) ----
// restituisce un messaggio (no), null (sì) o undefined (decidono i controlli normali)
function apCheck(tool, x, y, t) {
  const I = AP_ITEMS[tool];
  const e = game.parkEdit && game.buildings.get(game.parkEdit);
  if (tool === 'apPath') {
    if (!e) return { msg: TR('I vialetti si fanno dall\'editor del parco divertimenti') };
    if (t.ap === e.id) return { silent: true };
    if (distToBuilding(e, x, y) > AP.radius) return { msg: TR('Fuori dal parco: al massimo {n} tile dall\'ingresso', { n: AP.radius }) };
    if (t.ap) return { msg: TR('Qui c\'è il vialetto di un altro parco') };
    if (t.building || t.path || t.field || t.bridge || t.air || t.ramp || t.type === T.WATER) return { msg: TR('Qui non si può fare un vialetto') };
    return null;
  }
  if (I) {
    if (!e) return { msg: TR('Si mette dall\'editor del parco divertimenti: apri il pannello dell\'ingresso') };
    for (const p of footprint(tool, x, y)) {
      if (!inMap(p.x, p.y)) return { msg: TR('Fuori dalla mappa') };
      if (distToBuilding(e, p.x, p.y) > AP.radius) return { msg: TR('Fuori dal parco: al massimo {n} tile dall\'ingresso', { n: AP.radius }) };
      if (game.map[p.y][p.x].ap) return { msg: TR('C\'è un vialetto: le giostre vanno accanto ai vialetti, non sopra') };
    }
    return undefined;
  }
  if (tool === 'demolish' || tool === 'hand' || tool === 'pipe') return undefined;
  if (t.ap) return { msg: TR('Qui c\'è un vialetto del parco divertimenti') };
  if (BUILDINGS[tool]) for (const p of footprint(tool, x, y)) if (inMap(p.x, p.y) && game.map[p.y][p.x].ap) return { msg: TR('Qui c\'è un vialetto del parco divertimenti') };
  return undefined;
}
// un vialetto messo (useTool)
function apPaint(x, y) {
  const t = game.map[y][x];
  if (t.type === T.FOREST) t.type = T.GRASS;
  t.ap = game.parkEdit;
  apChanged();
}
// un edificio del parco messo (useTool): la struttura va nel parco che si sta modificando; un ingresso nuovo prende le
// strutture rimaste senza parco (ingresso demolito) entro il suo raggio
function apOnPlaced(b) {
  if (b.kind === 'amusePark') {
    for (const r of game.buildings.values()) if (AP_ITEMS[r.kind] && !apParkOf(r) && distToBuilding(b, r.ax, r.ay) <= AP.radius) r.park = b.id;
  } else b.park = game.parkEdit || null;
  apChanged();
}
// il giocatore ha messo l'ingresso (paintTo): due file di vialetto dietro il cancello e si apre l'editor
function onAmuseParkPlaced(b) {
  if (!b) return;
  for (const [u, v] of [[1.5, -0.5], [2.5, -0.5], [1.5, -1.5], [2.5, -1.5]]) {
    const p = withRotRect(4, 2, () => rotUV(u, v, b.rot || 0)), x = b.ax + Math.floor(p[0]), y = b.ay + Math.floor(p[1]);
    if (!inMap(x, y)) continue;
    const t = game.map[y][x];
    if (t.ap || t.building || t.path || t.field || t.bridge || t.air || t.ramp || t.type === T.WATER) continue;
    if (t.type === T.FOREST) t.type = T.GRASS;
    t.ap = b.id;
  }
  apChanged();
  openParkEditor(b);
  toast(TR('Parco divertimenti: trascina i vialetti e metti le giostre accanto ai vialetti. Fatto (Esc) per uscire.'), 6000, 'ok');
}
function apOnRemoved(b) {
  if (b.kind === 'amusePark') {
    const R = AP.radius + 4, D = dimsOf(b);
    for (let y = b.ay - R; y < b.ay + D.h + R; y++) for (let x = b.ax - R; x < b.ax + D.w + R; x++) if (inMap(x, y) && game.map[y][x].ap === b.id) game.map[y][x].ap = 0;
    AP_WALK.list = AP_WALK.list.filter(w => w.apw !== b.id);
    if (game.parkEdit === b.id) closeParkEditor();
  }
  if (b.kind === 'amusePark' || AP_ITEMS[b.kind]) apChanged();
}

// ---- collegamenti: vialetti collegati all'ingresso e strutture che li toccano ----
function apGate(e) {   // punto del cancello (lato del parco, v = 0) e tile subito dietro
  return withRotRect(4, 2, () => {
    const g = rotUV(2, 0.02, e.rot || 0), t1 = rotUV(1.5, -0.5, e.rot || 0), t2 = rotUV(2.5, -0.5, e.rot || 0);
    return { x: e.ax + g[0], y: e.ay + g[1], tiles: [[e.ax + Math.floor(t1[0]), e.ay + Math.floor(t1[1])], [e.ax + Math.floor(t2[0]), e.ay + Math.floor(t2[1])]] };
  });
}
function apLink(e) {
  const N = game.size, pid = e.id, tiles = new Set(), q = [];
  const push = (x, y) => { if (!inMap(x, y) || game.map[y][x].ap !== pid) return; const k = y * N + x; if (tiles.has(k)) return; tiles.add(k); q.push(k); };
  for (const p of footprint(e.kind, e.ax, e.ay, e.rot)) for (const D of DIRS) push(p.x + D.dx, p.y + D.dy);
  for (let i = 0; i < q.length; i++) { const k = q[i], x = k % N, y = (k - x) / N; for (const D of DIRS) push(x + D.dx, y + D.dy); }
  const rides = [];
  let jobs = AP.entranceJobs;
  for (const b of game.buildings.values()) {
    if (b.park !== pid || !AP_ITEMS[b.kind]) continue;
    rides.push(b);
    b._apDoor = apDoorOf(b, tiles);
    b._apLinked = !!b._apDoor;
    if (b._apLinked && !b.build) jobs += AP_ITEMS[b.kind].jobs || 0;
  }
  const g = apGate(e);
  e._apStart = g.tiles.filter(([x, y]) => tiles.has(y * N + x));
  if (!e._apStart.length && q.length) e._apStart = [[q[0] % N, (q[0] - q[0] % N) / N]];
  e._apGate = [g.x, g.y];
  e._apTiles = tiles; e._apRides = rides; e._apJobs = jobs; e._apVer = AP_STATE.ver;
}
// vialetto dove si entra nella struttura: il tile di vialetto accanto più vicino al centro del suo lato davanti
function apDoorOf(b, tiles) {
  const N = game.size, D0 = dimsOf(b), W = BUILDINGS[b.kind].w, H = BUILDINGS[b.kind].h;
  const f = withRotRect(W, H, () => rotUV(W / 2, H + 0.5, b.rot || 0)), fx = b.ax + f[0], fy = b.ay + f[1];
  let best = null, bd = Infinity;
  for (let y = b.ay; y < b.ay + D0.h; y++) for (let x = b.ax; x < b.ax + D0.w; x++) for (const D of DIRS) {
    const nx = x + D.dx, ny = y + D.dy;
    if (!tiles.has(ny * N + nx)) continue;
    const d = Math.hypot(nx + 0.5 - fx, ny + 0.5 - fy);
    if (d < bd) { bd = d; best = [nx, ny, -D.dx, -D.dy]; }   // ultimi due: verso la struttura
  }
  return best;
}
function apEnsure(e) { if (e._apVer !== AP_STATE.ver || !e._apTiles) apLink(e); }

// ---- conti (da economyUpdate) ----
function apHourMul() {
  if (typeof dayNightOn !== 'function' || !dayNightOn()) return 1;
  const h = dayHour();
  if (h < AP.open[0] || h >= AP.open[1]) return 0;
  return h < 11 ? 0.6 : h < 19 ? 1 : 0.85;
}
function apSeasonMul() { return typeof seasonIdx === 'function' ? AP.season[seasonIdx()] : 1; }
function apWxMul() { return typeof rainK === 'function' ? Math.max(0.2, 1 - 0.6 * Math.min(1, rainK()) - 0.4 * snowK()) : 1; }
function apNear(e) {   // abitanti e turisti vicini (ricordati 10 s)
  const t = game.simT || 0;
  if (e._apNear && t - e._apNear.t < 10 && e._apNear.n === game.buildings.size) return e._apNear;
  let pop = 0, tour = 0;
  for (const b of game.buildings.values()) {
    if (b.build) continue;
    if (isHome(b)) { if (distHome(e, b) <= AP.reach) pop += b.residents || 0; }
    else if (b.kind === 'hotel' && b.guests && distHome(e, b) <= AP.reach) tour += b.guests;
  }
  return (e._apNear = { t, n: game.buildings.size, pop, tour });
}
function apStats(e) {   // cosa c'è nel parco (solo le strutture collegate e finite)
  apEnsure(e);
  const s = { F: 0, cap: 40, spend: 0, food: 0, wc: 0, rides: 0, deco: 0, upkeep: 0, items: 0, unlinked: 0 };
  for (const b of e._apRides) {
    if (b.build) continue;
    if (!b._apLinked) { s.unlinked++; continue; }
    const I = AP_ITEMS[b.kind];
    s.items++; s.upkeep += I.upkeep || 0;
    if (I.fun) { s.F += I.fun; s.rides++; s.cap += (I.cap || 0) * 2; }
    if (I.spend) { s.spend += I.spend; s.food++; }
    if (I.wc) s.wc++;
    if (I.deco) s.deco += I.deco;
  }
  s.F += Math.min(20, s.deco);
  s.comfort = 0.7 + 0.15 * Math.min(1, (s.food + 0.5) / Math.max(1, s.rides / 4)) + 0.15 * Math.min(1, (s.wc + 0.3) / Math.max(1, s.rides / 6));
  return s;
}
function apWorks(e) { return !e.build && !e.fire && (e.workers || 0) > 0; }
function apTick(dt) {
  AP_STATE.acc += dt;
  if (AP_STATE.acc < AP.every) return;
  const step = AP_STATE.acc; AP_STATE.acc = 0;
  const parks = [], hour = apHourMul(), taxM = taxRate() / TAX_RATE;
  let earned = 0, cost = 0;
  for (const e of apParks()) {
    apLink(e);
    const S = apStats(e), staff = e.build ? 0 : Math.min(1, staffOf(e)), N = apNear(e);
    const att = 2 * S.F / (S.F + 60);
    const demand = (N.pop * AP.visit + N.tour * AP.tourists) * att * leisureDemandMul(e) * hour * apSeasonMul() * apWxMul() * S.comfort;
    const target = S.F > 0 && hour > 0 ? Math.min(S.cap, demand) * staff : 0;
    e.apIn = (e.apIn || 0) + (target - (e.apIn || 0)) * Math.min(1, step / 20);
    if (target === 0 && e.apIn < 1) e.apIn = 0;
    const entries = e.apIn * step / AP.stay;
    const m = entries * (leisurePrice(e) + Math.min(10, S.spend)) * taxM;
    const c = S.upkeep * step / 60 * (hour > 0 ? 1 : 0.3);   // di notte la manutenzione costa meno
    e.apEarn = (e.apEarn || 0) + m; e.apCost = (e.apCost || 0) + c; e.apVisits = (e.apVisits || 0) + entries;
    e.apF = S.F; e.apCap = S.cap; e.apDemand = demand; e.apS = S;
    earned += m; cost += c;
    const open = hour > 0 && staff > 0 && !e.fire;
    for (const b of e._apRides) {
      const I = AP_ITEMS[b.kind], run = open && !b.build && b._apLinked && (I.fun || I.spend || I.deco) && e.apIn >= 1 ? true : false;
      if (b.apRun !== run) b.apRun = run;
    }
    e.apOpen = open;
    if (apWorks(e) && S.F > 0) parks.push({ e, happy: Math.round(Math.min(8, 2 + S.F / 20) * leisureHappyMul(e)), att: 10 + S.F * 0.3 });
  }
  AP_STATE.parks = parks;
  if (earned > 0) { earned = Math.round(earned); game.money += earned; noteMoney('amusement', earned); }
  if (cost > 0) { cost = Math.round(cost); game.money -= cost; noteMoney('amuseCost', -cost); }
  if (earned || cost) updateHud();
}
// le strutture del parco senza ingresso (o senza vialetto) restano ferme anche se il parco non fa i conti
function apRideRun(b) { return !!b.apRun; }

// felicità (city.js houseHappiness): il parco migliore entro AP.happyR
function apHappy(h, why) {
  let best = 0;
  for (const p of AP_STATE.parks) if (p.happy > best && distHome(p.e, h) <= AP.happyR) best = p.happy;
  if (best > 0) why.funpark = best;
}
function apHappyNow(e) { const p = AP_STATE.parks.find(q => q.e === e); return p ? p.happy : 0; }
// turismo (tourism.js hotelAttraction)
function apAttract(e) { const p = AP_STATE.parks.find(q => q.e === e); return p ? Math.round(p.att) : 0; }

// stato delle strutture (buildingStatus, economy.js)
function apStatus(b) {
  const e = apParkOf(b);
  if (!e) return 'noPath';
  apEnsure(e);
  if (!b._apLinked) return 'noPath';
  if (!apWorks(e)) return 'noWorkers';
  return null;
}
function apStatusHelp(b, st) {
  if (st === 'noPath') return apParkOf(b) ? TR('Non tocca un vialetto collegato all\'ingresso del parco: apri l\'editor del parco e porta un vialetto fino a qui.') : TR('Non fa parte di nessun parco: costruisci l\'ingresso del parco divertimenti qui vicino.');
  if (st === 'noWorkers') return TR('Il parco non ha lavoratori: servono case vicino all\'ingresso del parco.');
  return null;
}

// ---- visitatori che si vedono (AP_WALK) ----
// w.ws = quanto ha camminato lungo w.P (NON w.s: marchSetPose usa s e seg del passante per disegnarlo)
const AP_WALK = { list: [], seq: 0 };
const AP_BALLOONS = ['#e0463c', '#f2c230', '#2f8fd0', '#e86aa8', '#43a85a', '#8a5ad9', '#ff8a3a'];
function apWalkClear() { AP_WALK.list = []; }
function apPathPts(pts) {   // punti (x, y) -> percorso con le quote e la direzione, ogni MARCH_STEP (come il corteo, protest.js)
  const X = [pts[0][0]], Y = [pts[0][1]];
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    let s = MARCH_STEP - carry;
    while (s <= L) { X.push(a[0] + (b[0] - a[0]) * s / L); Y.push(a[1] + (b[1] - a[1]) * s / L); s += MARCH_STEP; }
    carry = L - (s - MARCH_STEP);
  }
  const last = pts[pts.length - 1];
  if (Math.hypot(X[X.length - 1] - last[0], Y[Y.length - 1] - last[1]) > 0.01) { X.push(last[0]); Y.push(last[1]); }
  if (X.length < 2) { X.push(X[0] + 0.01); Y.push(Y[0]); }
  const m = X.length, H = new Float32Array(m), FX = new Float32Array(m), FY = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    H[i] = surfaceHeight(X[i], Y[i]);
    const a = Math.max(0, i - 2), b = Math.min(m - 1, i + 2), dx = X[b] - X[a], dy = Y[b] - Y[a], L = Math.hypot(dx, dy) || 1;
    FX[i] = dx / L; FY[i] = dy / L;
  }
  return { X, Y, H, FX, FY, len: (m - 1) * MARCH_STEP };
}
function apBfs(e, from, toSet) {   // tile del vialetto da from fino al primo tile di toSet (chiavi)
  const N = game.size, T = e._apTiles, k0 = from[1] * N + from[0];
  if (!T.has(k0)) return null;
  if (toSet.has(k0)) return [from];
  const prev = new Map([[k0, -1]]), q = [k0];
  for (let i = 0; i < q.length; i++) {
    const k = q[i], x = k % N, y = (k - x) / N;
    for (const D of DIRS) {
      const nk = (y + D.dy) * N + x + D.dx;
      if (!T.has(nk) || prev.has(nk)) continue;
      prev.set(nk, k);
      if (toSet.has(nk)) {
        const out = []; for (let c = nk; c !== -1; c = prev.get(c)) out.push([c % N, (c - c % N) / N]);
        return out.reverse();
      }
      q.push(nk);
    }
  }
  return null;
}
function apTargets(e) {   // dove si può andare: strutture collegate e finite (le giostre ferme no)
  const out = [];
  for (const b of e._apRides) {
    if (b.build || !b._apLinked) continue;
    const I = AP_ITEMS[b.kind], w = I.fun ? I.fun : I.spend ? 4 : I.deco ? 2 + I.deco : I.wc ? 1.5 : 1;
    if ((I.fun || I.spend) && !b.apRun) continue;
    out.push([b, w]);
  }
  return out;
}
function apRoute(w, e, from, goal) {   // goal = struttura o null (uscita)
  const N = game.size;
  let toSet, endPt;
  if (goal) {
    const d = goal._apDoor; if (!d) return false;
    toSet = new Set([d[1] * N + d[0]]);
    endPt = [d[0] + 0.5 + d[2] * 0.4 + w.ox * 0.6, d[1] + 0.5 + d[3] * 0.4 + w.oy * 0.6];
  } else {
    if (!e._apStart.length) return false;
    toSet = new Set(e._apStart.map(([x, y]) => y * N + x));
    endPt = e._apGate;
  }
  const tiles = apBfs(e, from, toSet);
  if (!tiles) return false;
  const pts = [[w.x, w.y]];
  for (const [x, y] of tiles) pts.push([x + 0.5 + w.ox, y + 0.5 + w.oy]);
  pts.push(endPt);
  w.P = apPathPts(pts); w.ws = 0; w.goal = goal ? goal.id : 0; w.st = 'walk';
  return true;
}
function apPickGoal(e, w) {
  if (w.visits >= w.want) return null;
  const T = apTargets(e).filter(([b]) => b.id !== w.last);
  if (!T.length) return null;
  let s = 0; for (const [, x] of T) s += x;
  let r = Math.random() * s;
  for (const [b, x] of T) if ((r -= x) <= 0) return b;
  return T[T.length - 1][0];
}
function apSpawn(e) {
  const p = newPed([[0, 0, 0, 1, 0], [0, 0, 0, 1, 0]]);
  Object.assign(p, { apw: e.id, wid: ++AP_WALK.seq, st: 'walk', alpha: 0, ws: 0, P: null, goal: 0, last: 0, t: 0, visits: 0,
    want: 3 + Math.floor(Math.random() * 5), ox: (Math.random() - 0.5) * 0.5, oy: (Math.random() - 0.5) * 0.5,
    kid: Math.random() < 0.28, bag: false, pack: null, dog: null });
  p.balloon = Math.random() < (p.kid ? 0.45 : 0.12) ? AP_BALLOONS[Math.floor(Math.random() * AP_BALLOONS.length)] : null;
  p.x = e._apGate[0]; p.y = e._apGate[1];
  const start = e._apStart[Math.floor(Math.random() * e._apStart.length)];
  const goal = apPickGoal(e, p);
  if (!goal || !apRoute(p, e, start, goal)) return null;
  AP_WALK.list.push(p);
  return p;
}
function apWalkUpdate(dt) {
  const L = AP_WALK.list;
  if (!L.length && !AP_STATE.parks.length && !apParks().some(e => e.apIn > 0)) return;
  for (const e of apParks()) {
    if (!e._apTiles || !e._apTiles.size || !e._apStart || !e._apStart.length) continue;
    const want = e.apOpen ? Math.min(AP.maxWalk, Math.round((e.apIn || 0) * AP.walkShare)) : 0;
    let n = 0; for (const w of L) if (w.apw === e.id && !w.leaving) n++;
    e._apSpawnT = (e._apSpawnT || 0) - dt;
    if (n < want && e._apSpawnT <= 0) { apSpawn(e); e._apSpawnT = 0.5 + Math.random() * 0.8; }
    if (n > want + 2) for (const w of L) if (w.apw === e.id && !w.leaving) { w.leaving = true; w.want = 0; break; }
  }
  for (const w of L) apWalkStep(w, dt);
  AP_WALK.list = L.filter(w => !w.gone);
}
function apWalkStep(w, dt) {
  const e = game.buildings.get(w.apw);
  if (!e || !e._apTiles) { w.gone = true; return; }
  if (w.st === 'in') {   // dentro la giostra (non si vede): poi esce dalla porta e va alla prossima
    if ((w.t -= dt) > 0) return;
    const b = game.buildings.get(w.goal), d = b && b._apDoor;
    if (d) { w.x = d[0] + 0.5 + d[2] * 0.4; w.y = d[1] + 0.5 + d[3] * 0.4; }
    w.alpha = 0;
    apNext(w, e, d ? [d[0], d[1]] : e._apStart[0]);
    return;
  }
  if (w.st === 'out') { w.alpha -= dt * 2; if (w.alpha <= 0) w.gone = true; return; }
  if (w.st === 'queue' || w.st === 'look') {
    w.alpha = Math.min(1, w.alpha + dt * 2);
    if ((w.t -= dt) > 0) return;
    const b = game.buildings.get(w.goal), d = b && b._apDoor;
    if (w.st === 'look') { apNext(w, e, d ? [d[0], d[1]] : [Math.floor(w.x), Math.floor(w.y)]); return; }   // ha guardato la fontana: riparte da lì
    w.st = 'in'; w.alpha = 0;
    w.t = b ? AP_ITEMS[b.kind].ride * (0.6 + Math.random() * 0.8) : 1;
    return;
  }
  // cammina
  if (!w.P) { w.gone = true; return; }
  w.alpha = Math.min(1, w.alpha + dt * 2);
  const sp = AP.speed * (w.kid ? 1.1 : 1);
  w.ws += dt * sp;
  w.step += dt * sp * 14;
  let stop = w.P.len;
  if (w.goal) {   // fila davanti alla giostra
    const q = AP_WALK.list.filter(o => o !== w && o.apw === w.apw && o.goal === w.goal && o.st === 'queue').length;
    stop = Math.max(0, w.P.len - q * 0.14);
  }
  if (w.ws >= stop) {
    w.ws = stop;
    const b = w.goal && game.buildings.get(w.goal);
    if (!w.goal) { w.st = 'out'; }
    else if (!b) { w.goal = 0; w.st = 'in'; w.t = 0; }
    else { const I = AP_ITEMS[b.kind]; w.st = I.deco ? 'look' : 'queue'; w.t = I.deco ? 3 + Math.random() * 5 : 1 + Math.random() * 4; }
  }
  const a = marchAt(w.P, w.ws);
  w.x = a.x; w.y = a.y;
  marchSetPose(w, a.x, a.y, a.h, a.fx, a.fy);
}
function apNext(w, e, from) {
  w.visits++; w.last = w.goal;
  const g = w.leaving ? null : apPickGoal(e, w);
  if (!apRoute(w, e, from, g) && !(g && apRoute(w, e, from, null))) w.gone = true;
}
function apDrawList() { return AP_WALK.list.filter(w => !w.gone && w.st !== 'in' && w.alpha > 0.02 && w.P); }
function drawApWalker(c, v) {
  if (!DETAIL) return;
  const k = v.kid ? 0.72 : 1;
  if (k !== 1) { const [x0, y0] = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h); c.save(); c.translate(x0, y0); c.scale(k, k); c.translate(-x0, -y0); }
  try { if (v.alpha < 0.99) drawPedDark(c, v, 0, v.alpha); else drawPed(c, v); } finally { if (k !== 1) c.restore(); }
}
// palloncino in mano (drawPed, people.js)
function drawBalloon(c, v, hand, back) {
  const sw = Math.sin(animT * 1.7 + (v.wid || 0)) * 0.8, top = [hand[0] + 1.2 + sw, hand[1] - 8.5];
  c.strokeStyle = 'rgba(70,70,70,0.7)'; c.lineWidth = 0.25; c.beginPath(); c.moveTo(hand[0], hand[1]); c.quadraticCurveTo(hand[0] + 0.3, hand[1] - 4, top[0], top[1] + 1.6); c.stroke();
  c.fillStyle = v.balloon; c.beginPath(); c.ellipse(top[0], top[1], 1.45, 1.75, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.15)'; c.beginPath(); c.ellipse(top[0] + 0.5, top[1] + 0.4, 0.9, 1.2, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(top[0] - 0.5, top[1] - 0.6, 0.35, 0.55, -0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = v.balloon; c.beginPath(); c.moveTo(top[0] - 0.35, top[1] + 1.9); c.lineTo(top[0] + 0.35, top[1] + 1.9); c.lineTo(top[0], top[1] + 1.5); c.fill();
}

// ---- editor del parco ----
const AP_ED = { sec: 'big', timer: 0 };
function apEditorTool(id) { return id === 'apPath' || id === 'demolish' || id === 'hand' || !!AP_ITEMS[id]; }
function openParkEditor(e) {
  if (!e || e.kind !== 'amusePark') return;
  if (typeof closePanel === 'function' && panelIsOpen()) closePanel();
  if (game.fieldMode) exitFieldMode(true);
  game.parkEdit = e.id;
  document.body.classList.add('ap-edit');
  apEdBuild();
  setTool(AP_ED.tool && apEditorTool(AP_ED.tool) && AP_ED.tool !== 'hand' ? AP_ED.tool : 'apPath');
  game.parkEdit = e.id;   // setTool potrebbe averlo chiuso
  apEdSync();
  if (!AP_ED.timer) AP_ED.timer = setInterval(apEdLive, 500);
  requestDraw();
}
function closeParkEditor(keepTool) {
  game.parkEdit = null;
  document.body.classList.remove('ap-edit');
  const ed = document.getElementById('apark-ed'); if (ed) ed.hidden = true;
  if (AP_ED.timer) { clearInterval(AP_ED.timer); AP_ED.timer = 0; }
  if (!keepTool) setTool('hand');
  requestDraw();
}
function parkEditOpen() { return !!game.parkEdit; }
function apEdBuild() {
  const ed = document.getElementById('apark-ed');
  ed.hidden = false; ed.innerHTML = '';
  const e = game.buildings.get(game.parkEdit);
  const head = el('div', 'ape-head');
  head.append(el('b', 'ape-title', TR('Editor del parco') + ': ' + buildingName(e)), el('span', 'ape-live'), el('button', 'ape-done', TR('✓ Fatto (Esc)')));
  head.querySelector('.ape-done').addEventListener('click', () => closeParkEditor());
  const tools = el('div', 'ape-tools');
  const tb = (id, label, icon) => { const b = el('button', 'ape-tool'); b.dataset.tool = id; if (icon) { const im = el('img'); im.src = icon; b.appendChild(im); } b.appendChild(el('span', null, label)); b.addEventListener('click', () => { setTool(id); b.blur(); }); return b; };
  tools.append(tb('apPath', TR('Vialetto') + ' · ' + money(COSTS.apPath), ICONS.apPath), tb('demolish', TR('Ruspa'), ICONS.demolish), tb('hand', TR('Info'), ICONS.hand));
  const tabs = el('div', 'ape-tabs');
  for (const [id, label] of AP_SECTIONS) {
    const b = el('button', 'ape-tab' + (id === AP_ED.sec ? ' on' : ''), TR(label)); b.dataset.sec = id;
    b.addEventListener('click', () => { AP_ED.sec = id; apEdBuild(); });
    tabs.appendChild(b);
  }
  const grid = el('div', 'ape-grid');
  for (const k of AP_KINDS) {
    if (AP_ITEMS[k].sec !== AP_ED.sec) continue;
    const B = BUILDINGS[k], b = el('button', 'ape-item'); b.dataset.tool = k;
    const im = el('img'); im.src = ICONS[k] || ''; b.appendChild(im);
    b.append(el('span', 'ape-name', B.name), el('span', 'ape-cost', money(B.cost) + ' · ' + B.w + 'x' + B.h));
    b.title = toolLabel(k) + '\n' + apItemLine(k);
    b.addEventListener('click', () => { setTool(k); b.blur(); });
    grid.appendChild(b);
  }
  ed.append(head, tools, tabs, grid);
  for (const ev of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel']) ed.addEventListener(ev, x => x.stopPropagation());
  apEdLive();
}
function apItemLine(k) {
  const I = AP_ITEMS[k], parts = [];
  if (I.fun) parts.push(TR('Divertimento +{n}', { n: I.fun }));
  if (I.cap) parts.push(TR('{n} posti', { n: I.cap }));
  if (I.spend) parts.push(TR('ogni visitatore spende {m}', { m: money(I.spend) }));
  if (I.wc) parts.push(TR('servono ai visitatori'));
  if (I.deco) parts.push(TR('abbellisce il parco (+{n})', { n: I.deco }));
  if (I.jobs) parts.push(TR('{n} lavoratori', { n: I.jobs }));
  if (I.upkeep) parts.push(TR('manutenzione {m}/min', { m: money(I.upkeep) }));
  return parts.join(' · ');
}
function apEdSync() {
  const ed = document.getElementById('apark-ed');
  if (!ed || ed.hidden) return;
  for (const b of ed.querySelectorAll('[data-tool]')) b.classList.toggle('on', b.dataset.tool === game.tool);
  if (AP_ITEMS[game.tool]) AP_ED.tool = game.tool; else if (game.tool === 'apPath') AP_ED.tool = 'apPath';
}
function apEdLive() {
  const e = game.parkEdit && game.buildings.get(game.parkEdit);
  if (!e) { if (game.parkEdit) closeParkEditor(); return; }
  const S = apStats(e), live = document.querySelector('#apark-ed .ape-live');
  if (live) live.textContent = TR('Divertimento {f} · visitatori {v} · strutture {n}', { f: S.F, v: Math.round(e.apIn || 0), n: S.items }) + (S.unlinked ? ' · ' + TR('{n} senza vialetto', { n: S.unlinked }) : '');
  for (const b of document.querySelectorAll('#apark-ed .ape-item')) b.classList.toggle('poor', game.money < BUILDINGS[b.dataset.tool].cost);
}

// ---- pannello ----
function amuseSection(box, e) {
  const btn = el('button', 'pupgrade', '🎡 ' + TR('Apri l\'editor del parco'));
  btn.addEventListener('click', () => openParkEditor(e));
  box.appendChild(btn);
  box.appendChild(liveText('div', 'pnote', () => {
    const S = e.apS || apStats(e);
    return TR('Visitatori nel parco: {n} (al massimo {c}). Divertimento: {f}.', { n: Math.round(e.apIn || 0), c: S.cap, f: S.F });
  }));
  box.appendChild(liveText('div', 'pnote', () => {
    const S = e.apS || apStats(e);
    return TR('Strutture: {n} ({r} giostre, {f} chioschi, {w} bagni). Manutenzione: {m} al minuto.', { n: S.items, r: S.rides, f: S.food, w: S.wc, m: money(S.upkeep) });
  }));
  const warn = liveText('div', 'pnote warn', () => {
    const S = e.apS || apStats(e);
    if (!S.items) return TR('Il parco è vuoto: apri l\'editor e metti le giostre accanto ai vialetti.');
    if (S.unlinked) return TR('{n} strutture non toccano un vialetto collegato all\'ingresso: non lavorano.', { n: S.unlinked });
    if (!S.F) return TR('Mancano le giostre: senza, non viene nessuno.');
    if (apHourMul() === 0) return TR('Di notte il parco è chiuso: apre alle {h}.', { h: AP.open[0] });
    if (S.rides >= 4 && S.food === 0) return TR('Mancano chioschi del cibo: la gente viene meno volentieri e non spende.');
    if (S.rides >= 6 && S.wc === 0) return TR('Mancano i bagni: la gente viene meno volentieri.');
    if (typeof seasonIdx === 'function' && seasonIdx() === 3) return TR('D\'inverno viene molta meno gente.');
    return '';
  });
  warn.hidden = !warn.textContent; panelLive.push(() => { warn.hidden = !warn.textContent; });
  box.appendChild(warn);
  leisurePriceUI(box, e);
  box.appendChild(liveText('div', 'pnote', () => TR('Incassato (biglietti e chioschi): {m}. Speso per la manutenzione: {c}.', { m: money(Math.round(e.apEarn || 0)), c: money(Math.round(e.apCost || 0)) })));
  box.appendChild(liveText('div', 'pnote', () => TR('Le case entro {r} tile sono più felici (+{h}). Attira i turisti degli hotel vicini.', { r: AP.happyR, h: apHappyNow(e) })));
}
function apItemSection(box, b) {
  const e = apParkOf(b), I = AP_ITEMS[b.kind];
  box.appendChild(el('div', 'pnote', apItemLine(b.kind)));
  box.appendChild(el('div', 'pnote', e ? TR('Fa parte di: {p}', { p: buildingName(e) }) : TR('Non fa parte di nessun parco.')));
  if (e) {
    const btn = el('button', 'pupgrade', '🎡 ' + TR('Apri l\'editor del parco'));
    btn.addEventListener('click', () => openParkEditor(e));
    box.appendChild(btn);
    if (I.fun || I.spend) box.appendChild(liveText('div', 'pnote', () => b.apRun ? TR('In funzione.') : apHourMul() === 0 ? TR('Ferma: di notte il parco è chiuso.') : TR('Ferma: non c\'è nessuno.')));
  }
}

// ---- icone, testi, etichette ----
function apBuildIcons(big, tileIcon) {
  ICONS.amusePark = big(c => drawAmusePark(c, 0, 0, 0, 0), GROUND.amusePark, 4, 2);
  for (const k of AP_KINDS) {
    const B = BUILDINGS[k];
    ICONS[k] = big(c => drawApBuilding(c, { kind: k, ax: 0, ay: 0, rot: 0 }, 0), GROUND[k] || AP_GROUND, B.w, B.h);
  }
  ICONS.apPath = tileIcon((c, P) => { poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], AP_PAVE); drawApTilePaint(c, P, 0, 0, [1, 1, 1, 1], true, 3); });
}
Object.assign(STATUS_TITLE, { noPath: 'Nessun vialetto' });
STATUS_SYMBOLS.noPath = STATUS_SYMBOLS.noRoad; STATUS_COLORS.noPath = STATUS_COLORS.noRoad;   // stessa icona di "nessuna strada"
if (typeof HAPPY_LABELS !== 'undefined') HAPPY_LABELS.funpark = 'Parco divertimenti vicino';
if (typeof STATS_MONEY !== 'undefined') Object.assign(STATS_MONEY, {
  amusement: ['Parco divertimenti', 'Biglietti del parco e quello che la gente spende nei chioschi'],
  amuseCost: ['Manutenzione del parco divertimenti', 'Ogni giostra costa un po\' ogni minuto'],
});
Object.assign(TOOL_INFO, {
  amusePark:  { label: 'Parco divertimenti (4x2)', cost: BUILDINGS.amusePark.cost, desc: 'L\'ingresso con la biglietteria: davanti la strada, dietro il parco. Appena lo metti si apre l\'editor del parco: vialetti e 20 strutture da sistemare come vuoi. La gente paga il biglietto, le case vicine sono più felici e arrivano i turisti.' },
  apPath:     { label: 'Vialetto del parco', cost: COSTS.apPath, desc: 'Trascina per fare i vialetti dove cammina la gente. Le giostre devono toccare un vialetto collegato all\'ingresso.' },
  apCoaster:  { label: 'Montagne russe (6x4)', cost: BUILDINGS.apCoaster.cost, desc: 'La salita lenta, la discesa a tutta velocità, le curve: l\'attrazione che porta più gente.' },
  apFlume:    { label: 'Rapide con i tronchi (5x3)', cost: BUILDINGS.apFlume.cost, desc: 'Tronchi che galleggiano nel canale, salgono e si tuffano con un grande spruzzo.' },
  apWheel:    { label: 'Ruota panoramica (3x2)', cost: BUILDINGS.apWheel.cost, desc: 'Gira piano con le cabine colorate: tanti posti e la vista su tutta la città.' },
  apDrop:     { label: 'Torre a caduta libera (2x2)', cost: BUILDINGS.apDrop.cost, desc: 'La torre più alta del parco: si sale piano piano e si scende di colpo.' },
  apPirate:   { label: 'Nave pirata (3x2)', cost: BUILDINGS.apPirate.cost, desc: 'Una nave che dondola sempre più forte, con la vela e la bandiera dei pirati.' },
  apKiddie:   { label: 'Montagne russe per bambini (3x3)', cost: BUILDINGS.apKiddie.cost, desc: 'Il bruco che fa le curve e le gobbe: piccole montagne russe per i più piccoli.' },
  apCarousel: { label: 'Giostra a cavalli (2x2)', cost: BUILDINGS.apCarousel.cost, desc: 'La giostra classica con i cavalli che salgono e scendono e il tetto a righe.' },
  apCups:     { label: 'Tazze (2x2)', cost: BUILDINGS.apCups.cost, desc: 'Grandi tazze colorate che girano su se stesse attorno alla teiera.' },
  apBumper:   { label: 'Autoscontri (3x2)', cost: BUILDINGS.apBumper.cost, desc: 'Le macchinine che si scontrano sotto la rete con le scintille.' },
  apSwings:   { label: 'Calcinculo (2x2)', cost: BUILDINGS.apSwings.cost, desc: 'Le catene volanti: i seggiolini girano e si allargano attorno alla torre.' },
  apHaunted:  { label: 'Casa stregata (3x2)', cost: BUILDINGS.apHaunted.cost, desc: 'Una vecchia casa scura con la torre, i pipistrelli e un fantasma alla finestra. Si entra con i carrelli.' },
  apSpiral:   { label: 'Scivolo a spirale (2x2)', cost: BUILDINGS.apSpiral.cost, desc: 'La torre a righe con lo scivolo che gira tutto intorno fino a terra.' },
  apStage:    { label: 'Palco degli spettacoli (3x2)', cost: BUILDINGS.apStage.cost, desc: 'Palco con il sipario rosso, le luci e gli spettacoli; davanti le panche per il pubblico.' },
  apIce:      { label: 'Gelati (1x1)', cost: BUILDINGS.apIce.cost, desc: 'Chiosco dei gelati con il cono gigante sul tetto. Chi passa spende qualcosa.' },
  apCandy:    { label: 'Zucchero filato e popcorn (1x1)', cost: BUILDINGS.apCandy.cost, desc: 'Carretto a righe con la macchina dei popcorn e lo zucchero filato.' },
  apFood:     { label: 'Ristorante del parco (2x2)', cost: BUILDINGS.apFood.cost, desc: 'Hot dog e pizza, con i tavoli e gli ombrelloni fuori: la gente spende di più.' },
  apGifts:    { label: 'Negozio di souvenir (1x1)', cost: BUILDINGS.apGifts.cost, desc: 'Palloncini, pupazzi e ricordi del parco.' },
  apWC:       { label: 'Bagni (1x1)', cost: BUILDINGS.apWC.cost, desc: 'Ne serve almeno uno: senza bagni la gente viene meno volentieri.' },
  apFountain: { label: 'Fontana danzante (2x2)', cost: BUILDINGS.apFountain.cost, desc: 'Getti d\'acqua che ballano: abbellisce il parco e la gente si ferma a guardarla.' },
  apGarden:   { label: 'Aiuola con panchine (1x1)', cost: BUILDINGS.apGarden.cost, desc: 'Fiori, una siepe a forma di animale e due panchine per riposarsi.' },
});

// ---- di notte: lampioni dei vialetti e lampadine delle giostre (daynight.js nightComposite, 'lighter') ----
// Si accendono quando il parco è aperto (la sera fino alle 23:30); coperte dagli edifici davanti (nightHidden).
function apLights(b) {   // punti sullo schermo (prima dello zoom) delle lampadine della struttura: [x, y, grandezza]
  const out = [], base = game.map[b.ay][b.ax].elev, r = b.rot || 0, T = b.apRun ? animT : 0;
  const push = (p, s) => out.push([p[0], p[1], s || 1]);
  const wrap = (W, H, fn) => W === H ? withRotSize(W, fn) : withRotRect(W, H, fn);
  agSet(R_C, b.ax, b.ay, base, r);
  const B = BUILDINGS[b.kind];
  wrap(B.w, B.h, () => {
    switch (b.kind) {
      case 'amusePark': {
        const S = [1.18, 1.1, 2.82, 1.16];
        for (const f of ['+v', '-v']) if (sbSeen(f)) for (let i = 0; i <= 14; i += 2) { push(agFacePt(f, S, 1.18 + 1.64 * i / 14, 30)); push(agFacePt(f, S, 1.18 + 1.64 * i / 14, 21)); }
        for (const [u, v] of [[1.29, 0.78], [2.71, 0.78]]) push(agP(u, v, 26.4), 1.6);
        break;
      }
      case 'apWheel': for (let k = 0; k < 16; k++) { const q = T * 0.12 + k / 16 * Math.PI * 2; push(agP(1.5 + Math.cos(q) * 1.2, 0.9, 31 + Math.sin(q) * 1.2 * AP_PXT)); } push(agP(1.5, 0.9, 31), 1.6); break;
      case 'apCarousel': for (let k = 0; k < 16; k += 2) { const q = k / 16 * Math.PI * 2, f = rotVec(Math.cos(q), Math.sin(q), SB_R); if (f[0] + f[1] >= -0.3) push(agP(1 + Math.cos(q) * 0.9, 1 + Math.sin(q) * 0.9, 20.5)); } push(agP(1, 1, 31), 1.4); break;
      case 'apSwings': for (let k = 0; k < 12; k += 2) { const q = T * 1.4 + k / 12 * Math.PI * 2, f = rotVec(Math.cos(q), Math.sin(q), SB_R); if (f[0] + f[1] >= -0.3) push(agP(1 + Math.cos(q) * 0.64, 1 + Math.sin(q) * 0.64, 31)); } break;
      case 'apDrop': push(agP(1, 1, 88), 2); { const z = apDropZ(T); for (let k = 0; k < 6; k++) { const q = k / 6 * Math.PI * 2, f = rotVec(Math.cos(q), Math.sin(q), SB_R); if (f[0] + f[1] >= 0) push(agP(1 + Math.cos(q) * 0.3, 1 + Math.sin(q) * 0.3, z + 4)); } } break;
      case 'apBumper': for (const [u0, v0, u1, v1] of [[0.12, 1.88, 2.88, 1.88], [2.88, 0.12, 2.88, 1.88], [0.12, 0.12, 2.88, 0.12], [0.12, 0.12, 0.12, 1.88]]) for (let k = 0; k <= 6; k++) push(agP(u0 + (u1 - u0) * k / 6, v0 + (v1 - v0) * k / 6, 24)); break;
      case 'apCoaster': for (let k = 0; k <= 6; k++) push(agP(1.22 + 1.52 * k / 6, 3.92, 13.8)); break;
      case 'apKiddie': push(agP(1.5, 1.7, 10), 1.6); break;
      case 'apStage': for (let k = 0; k < 6; k++) push(agP(0.5 + k * 0.4, 0.88, 25.4), 1.3); break;
      case 'apFountain': push(agP(1, 1, 8), 2.4); break;
      case 'apIce': case 'apCandy': case 'apGifts': case 'apFood': case 'apSpiral': case 'apPirate': push(agP(B.w / 2, B.h / 2, B.height * 0.6), 1.8); break;
    }
  });
  return out;
}
function apNightGlow(c, T, z, k, W, H, gl) {
  if (z < 1) return;
  const parks = apParks().filter(e => e.apOpen && !e.build && e._apTiles);
  if (!parks.length) return;
  const keep = [SB_R, SB_X, SB_Y, SB_B, R_C], N = game.size;
  const glow = (px, py, d, s, a) => {
    if (nightHidden(px, py, d)) return;
    const x = px * z + T.e, y = py * z + T.f;
    if (x < -30 || x > W + 30 || y < -30 || y > H + 30) return;
    let S = s * z; c.globalAlpha = a * k; c.drawImage(gl, x - S, y - S, 2 * S, 2 * S);
  };
  try {
    for (const e of parks) {
      // lampioni dei vialetti (posizioni ricordate finché il parco non cambia)
      if (!e._apLamps || e._apLamps.ver !== AP_STATE.ver) {
        const L = [];
        for (const key of e._apTiles) { const x = key % N, y = (key - x) / N, pr = apTileProps(x, y, apTileOpen(x, y)); if (pr.lamp) { const h = cornerHeights(x, y), p = iso(x, y, pr.lamp[0], pr.lamp[1], heightIn(h, pr.lamp[0], pr.lamp[1])); L.push(p[0], p[1] - 14.6, x + y + 1); } }
        e._apLamps = { ver: AP_STATE.ver, L };
      }
      const L = e._apLamps.L;
      for (let i = 0; i < L.length; i += 3) { glow(L[i], L[i + 1], L[i + 2], 6, 0.55); glow(L[i], L[i + 1], L[i + 2], 1.6, 0.9); }
      // le strutture accese
      for (const b of [e, ...(e._apRides || [])]) {
        if (b.build || (b !== e && !b.apRun)) continue;
        const D = dimsOf(b), d = b.ax + b.ay + D.w + D.h;
        for (const [px, py, s] of apLights(b)) { glow(px, py, d, 1.8 * s, 0.35); glow(px, py, d, 0.6 * s, 0.9); }
      }
    }
  } finally { [SB_R, SB_X, SB_Y, SB_B, R_C] = keep; }
  if (DETAIL) animSeen = true;
}
