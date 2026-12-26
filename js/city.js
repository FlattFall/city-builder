// ---------- Municipio, felicità, ladri e polizia (richiesta dell'utente) ----------
// MUNICIPIO (uno per città): dal suo pannello si regolano le tasse sulle vendite (game.taxRate, da TAX.min a
// TAX.max). Più tasse = più soldi dai negozi ma gente meno felice.
// FELICITÀ: ogni casa ha un valore 0..100 (h.happy) fatto di pezzi (h.happyWhy): acqua, corrente, lavoro,
// negozi vicini, sicurezza (polizia), furti recenti, tasse, fabbriche vicine, municipio, bus. La città = media
// pesata sugli abitanti (game.happy, nella barra in alto). Gente felice compra di più; sotto HAPPY.noArrive
// non arriva nessuno in quella casa, sotto HAPPY.leave la gente se ne va (in auto, fuori dalla mappa).
// Città piccola (meno di HAPPY.grace abitanti): si arriva e si resta comunque, così si comincia con le case.
// LADRI: ogni tanto (più spesso nelle città grandi) un ladro colpisce una casa o un negozio: si vede scappare
// (omino a righe con il sacco) e sopra l'edificio compare l'icona del furto. Senza polizia vicina ruba i soldi
// e la felicità del quartiere scende; con una stazione di polizia entro POLICE.radius i furti sono molto più
// rari, l'auto della polizia (sirena blu e rossa) arriva e il ladro viene arrestato.
const TAX = { min: 0.2, max: 0.9, step: 0.05 };
const HAPPY = { base: 45, grace: 40, noArrive: 30, leave: 22, unhappy: 30, every: 2, leaveChance: 0.06, noise: 3,
  noUtil: -15, jobsAt: 0.7, jobsMul: 25, police: 6, hall: 4, noHall: -5, bus: 3, others: 2, fewShops: -4, noPark: -6, taxMul: 80 };
// Felicità più difficile (0.18.0, l'utente: "è molto semplice averla super alta, deve essere un po' una sfida"):
// - acqua e corrente servono e basta (senza tolgono, con non danno punti);
// - la SPESA conta solo se nei negozi vicini c'è roba per tutti: FOOD.need pezzi al minuto per abitante
//   (supermercati e panifici con la vendita al banco, sRate in economy.js); più abitanti = più fattorie;
// - quando la città cresce la gente si aspetta di più: sopra EXPECT abitanti scuola, parco, municipio, ospedale,
//   pompieri... che mancano tolgono punti invece di non dare niente.
const FOOD = { need: 0.08, good: 0.75, ok: 0.4, low: 0.15, happyGood: 8, happyOk: 2, happyLow: -6, happyNone: -12, minPop: 15 };
const EXPECT = { school: 80, park: 150, hall: 250, shops: 400, highSchool: 350, university: 1200 };
const FOOD_SHOPS = { supermarket: () => SHOPS.supermarket.radius, hypermarket: () => SHOPS.hypermarket.radius, bakery: () => COUNTER.bakery.radius, mall: () => SHOPS.mall.radius };
const POLICE = { radius: 16, smallRadius: 10, carSpeed: 1.9 };
// posto di polizia 1x1 (da subito, raggio più piccolo) e stazione 2x2 (da sbloccare): richiesta dell'utente del 09/12
const isPoliceSt = b => b.kind === 'police' || b.kind === 'policeSmall';
const policeRadius = b => (b.kind === 'policeSmall' || (b === 'policeSmall')) ? POLICE.smallRadius : POLICE.radius;
const CRIME = { every: 14, minPop: 24, perResident: 0.0035, max: 0.75, policeCut: 0.3, stealMin: 60, stealPer: 0.5, stealMax: 400, memory: 90, radius: 7, icon: 14 };
const HAPPY_LABELS = { roads: 'Strade piene di buche', foot: 'Via pedonale vicina', damaged: 'Casa danneggiata', ferry: 'Traghetto vicino', nuclear: 'Centrale nucleare vicina', metro: 'Metropolitana vicina', water: 'Acqua', power: 'Corrente', jobs: 'Lavoro', shops: 'Altri negozi (vestiti, mobili, benzina)', safety: 'Sicurezza', crime: 'Furti recenti',
  food: 'Spesa nei negozi', taxes: 'Tasse', noise: 'Fabbriche vicine', hall: 'Municipio', bus: 'Bus', commute: 'Traffico per andare al lavoro',
  school: 'Scuola elementare', highSchool: 'Scuola superiore', university: 'Università', parks: 'Parchi', sport: 'Campetto da calcio vicino', culture: 'Cultura (museo vicino)', cinema: 'Cinema vicino', theatre: 'Teatro vicino', library: 'Biblioteca vicina', pool: 'Piscina vicina', stadium: 'Stadio vicino', prison: 'Carcere vicino', court: 'Tribunale (giustizia)', post: 'Posta consegnata', pharmacy: 'Farmacia vicina', comfort: 'Casa con il giardino', lux: 'Parco vicino al condominio di lusso', locali: 'Bar e locali vicini' };
// PARCHI (richiesta dell'utente): le case entro `radius` tile da un parco sono più felici; conta il parco
// migliore che hanno vicino (+`happy`). Niente lavoratori né strada (infra, green).
const PARKS = {
  garden:  { radius: 4,  happy: 4 },
  park:    { radius: 8,  happy: 7 },
  bigPark: { radius: 12, happy: 10 },
};
// SCUOLE (richiesta dell'utente): una casa "va" a una scuola se sta entro `radius` tile o se è vicina a una
// fermata dello stesso bus (busLinked). Ogni scuola ha `seats` posti, contati in abitanti delle case servite
// (meno maestri = meno posti); le case più vicine prendono il posto per prime. Chi ci va: +`happy` felicità.
const SCHOOLS = {
  // 0.49.0 (richiesta dell'utente): prima 80/150/400 posti e in una città di 10.000 abitanti servivano più di 100 scuole.
  // Ora molti più posti e la scuola si amplia con "Migliora" (fino a 2,2 volte, upBoost)
  school:     { seats: 300,  radius: 12, happy: 4, miss: -8 },   // miss = senza posto quando la città è grande (EXPECT)
  highSchool: { seats: 600,  radius: 16, happy: 4, miss: -6 },
  university: { seats: 2000, radius: 26, happy: 5, miss: -6 },
  // (0.65.0, healthedu.js) università tecnica e di medicina: per l'istruzione sono università (`as`), in più aiutano
  // fabbriche e uffici (tecnica) e ospedali e cliniche (medicina)
  techUni:    { seats: 1500, radius: 26, happy: 5, miss: -6, as: 'university' },
  medUni:     { seats: 1200, radius: 26, happy: 5, miss: -6, as: 'university' },
};
const EDU_KEYS = ['school', 'highSchool', 'university'];   // i tre livelli di istruzione (h.edu[livello] = id della scuola)
function schoolLevel(kind) { const S = SCHOOLS[kind]; return S ? S.as || kind : null; }

// CASE CHE CRESCONO (richiesta dell'utente del 30/11): una casa piena dove la gente sta bene sale di livello
// dopo HOUSE_GROW.time secondi (1 casetta, 2 villetta, 3 palazzina, 4 condominio); se resta scontenta scende.
const HOUSE_LEVEL_CAP = [HOUSE_CAPACITY, 8, 16, 32];
const HOUSE_GROW = { happy: 65, time: 60, down: 35, full: 0.75 };
const CONDO_CAP = 48;   // vecchio condominio 2x2
// abitanti per tipo (richiesta dell'utente: nelle case piccole del centro ci sta più gente che nelle ville)
const HOME_CAP = { houseTown: 6, houseMid: 5, condoPop: 60, condoLux: 40, apartments: CONDO_CAP, shopHouse: 8, shopCorner: 24 };
const HOUSE_COMFORT = 6;   // la casa media con il giardino: ci si vive meglio
const LUX = { buy: 2, park: 5, noPark: -10 };   // condominio di lusso: comprano il doppio, vogliono un parco vicino
// chi abita nelle case di lusso (condominio di lusso e casa grande) compra il doppio nei negozi
const LUX_KINDS = new Set(['condoLux', 'houseMid']);
function luxBuy(h) { return LUX_KINDS.has(h.kind) ? LUX.buy : 1; }
function houseLevelCap(h) { return HOME_CAP[h.kind] || HOUSE_LEVEL_CAP[Math.min(3, Math.max(0, (h.hlevel || 1) - 1))]; }
// cosa manca alla casa per salire al livello L (vuoto = niente)
function houseGrowNeeds(h, L) {
  const why = h.happyWhy || {}, out = [];
  if (L > 4) return out;
  if ((h.happy || 0) < HOUSE_GROW.happy) out.push(TR('felicità almeno {n}', { n: HOUSE_GROW.happy }));
  if ((h.powered || 0) < 0.5) out.push(TR('corrente'));
  if (WATER.required && (h.watered || 0) < 0.5) out.push(TR('acqua'));
  if (L >= 3 && !(why.shops > 0)) out.push(TR('negozi vicini'));
  if (L >= 3 && !(h.edu && h.edu.school)) out.push(TR('scuola elementare'));
  if (L >= 4 && !why.bus) out.push(TR('fermata del bus vicina'));
  if (L >= 4 && typeof trafficAt === 'function' && accessTiles(h).some(([x, y]) => trafficAt(y * game.size + x) >= TRAFFIC.red)) out.push(TR('strada non intasata'));
  if ((h.residents || 0) < houseLevelCap(h) * HOUSE_GROW.full) out.push(TR('casa piena'));
  return out;
}
// Le case non crescono più da sole (richiesta dell'utente: decide il giocatore se costruire case piccole, medie
// o condomini). HOUSE_AUTO_GROW = true rimette la crescita di prima.
const HOUSE_AUTO_GROW = false;
function houseLevelTick(h, dt) {
  if (!HOUSE_AUTO_GROW) return;
  const L = h.hlevel || 1;
  if (L < 4 && !houseGrowNeeds(h, L + 1).length) h.growT = (h.growT || 0) + dt; else h.growT = 0;
  if (h.happy < HOUSE_GROW.down && L > 1) h.shrinkT = (h.shrinkT || 0) + dt; else h.shrinkT = 0;
  if (h.growT >= HOUSE_GROW.time) {
    h.hlevel = L + 1; h.growT = 0;
    if (!game.growTip && typeof toast === 'function') { game.growTip = true; toast(TR('🏠 Una casa è cresciuta: ora ospita fino a {n} persone. Le case felici diventano palazzine e condomini.', { n: houseLevelCap(h) })); }
  } else if (h.shrinkT >= HOUSE_GROW.time) {
    h.hlevel = L - 1; h.shrinkT = 0;
    const extra = Math.max(0, (h.residents || 0) - houseLevelCap(h));
    if (extra) {   // chi non ci sta più se ne va
      h.residents -= extra; game.population -= extra;
      const starts = accessTiles(h);
      if (starts.length) leaveMap({ kind: 'car', color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)] }, starts);
    }
  }
}

function happyColor(v) { return v >= 65 ? '#a7f070' : v >= 40 ? '#ffd966' : '#ff7b6b'; }
function cityState() {
  if (!game.crime || game.crime.map !== game.map) game.crime = { map: game.map, thefts: 0, caught: 0, stolen: 0, t: CRIME.every };
  return game.crime;
}
function townHallOf() { for (const b of game.buildings.values()) if (b.kind === 'townHall') return b; return null; }
function isNoisy(b) { return isProcessor(b) || b.kind === 'coalPlant' || b.kind === 'refinery' || b.kind === 'port' || b.kind === 'oilWell'; }
// stazione di polizia che protegge (x, y): con agenti e entro il raggio
function policeFor(b) {
  let best = null, bd = Infinity;
  for (const p of game.buildings.values()) {
    if (!isPoliceSt(p) || !(p.workers > 0)) continue;
    const d = distHome(p, b);
    if (d <= policeRadius(p) && d < bd) { bd = d; best = p; }
  }
  return best;
}

// ---- felicità ----
function houseHappiness(h, ctx) {
  const why = {}, pop = game.population || 0;
  if (WATER.required && (h.watered || 0) < 0.5) why.water = HAPPY.noUtil;
  if ((h.powered || 0) < 0.5) why.power = HAPPY.noUtil;
  if (h.residents > 0) why.jobs = Math.round(((h.employed || 0) / h.residents - HAPPY.jobsAt) * HAPPY.jobsMul);
  if (why.jobs < 0) why.jobs = Math.round(why.jobs * lawFx('jobsSad'));   // sussidio di disoccupazione (laws.js)
  // spesa: pezzi al minuto per abitante dei negozi di alimentari vicini, rispetto a quanti ne servono
  let supply = 0, foodNear = false;
  for (const s of ctx.food) if (distHome(s, h) <= FOOD_SHOPS[s.kind]()) { foodNear = true; supply += (s.sRate || 0) / Math.max(1, s.customers || 0); }
  const fr = supply / FOOD.need;
  if (foodNear) why.food = fr >= FOOD.good ? FOOD.happyGood : fr >= FOOD.ok ? FOOD.happyOk : fr >= FOOD.low ? FOOD.happyLow : FOOD.happyNone;
  else if (pop >= FOOD.minPop) why.food = FOOD.happyNone;
  // altri negozi (vestiti, mobili, benzina) che vendono davvero: un po' di varietà
  let kinds = 0;
  for (const k of ['clothingStore', 'furnitureStore', 'gasStation', 'carDealer', 'mall']) if (ctx.shops.some(s => s.kind === k && (s.sRate || 0) > 0 && distHome(s, h) <= SHOPS[k].radius)) kinds++;
  if (kinds) why.shops = HAPPY.others * kinds; else if (pop >= EXPECT.shops) why.shops = HAPPY.fewShops;
  const cop = ctx.police.some(p => distHome(p, h) <= policeRadius(p));
  why.safety = cop ? HAPPY.police : pop < CRIME.minPop ? 0 : -Math.min(18, 4 + Math.round(pop / 50));
  if (h.crimeT > 0) why.crime = -Math.round(15 * h.crimeT / CRIME.memory);
  why.taxes = Math.round((TAX_RATE - taxRate()) * HAPPY.taxMul);
  if (ctx.noisy.some(n => distHome(n, h) <= HAPPY.noise)) why.noise = -10;
  if (ctx.nuclear && ctx.nuclear.length) { const v = nuclearHappy(h, ctx.nuclear); if (v) why.nuclear = v; }   // centrale nucleare vicina (energy.js)
  if (ctx.hall) why.hall = HAPPY.hall; else if (pop >= EXPECT.hall) why.hall = HAPPY.noHall;
  if (game.bus && game.bus.near && game.bus.near.has(h.id)) why.bus = HAPPY.bus;
  if (typeof metroNear === 'function' && metroNear(h)) why.metro = METRO.happy;
  if (h.dmg && typeof EVENTS !== 'undefined') why.damaged = EVENTS.happy;   // casa danneggiata da un evento (events.js)
  if (typeof footNear === 'function' && footNear(h)) why.foot = FOOT.happy;   // via pedonale entro due tile (footpath.js)
  if (typeof roadsBad === 'function' && roadsBad(h)) why.roads = ROADCARE.happy;   // strade con le buche accanto a casa (roadcare.js)
  if (typeof ferryNear === 'function' && ferryNear(h)) why.ferry = FERRY.happy;   // terminal dei traghetti vicino (ferry.js)   // stazione della metro vicina (metro.js)
  // viaggi in auto (traffic.js): commute = tempo vero / tempo senza traffico
  if (h.commute != null) why.commute = h.commute < 1.35 ? 3 : h.commute < 1.8 ? 0 : -Math.min(12, Math.round((h.commute - 1.8) * 8));
  for (const k of EDU_KEYS) if (h.edu && h.edu[k]) why[k] = SCHOOLS[k].happy; else if (pop >= EXPECT[k]) why[k] = SCHOOLS[k].miss;
  let park = 0;
  for (const p of ctx.parks) if (PARKS[p.kind].happy > park && distHome(p, h) <= PARKS[p.kind].radius) park = PARKS[p.kind].happy;
  if (park) why.parks = park; else if (pop >= EXPECT.park) why.parks = HAPPY.noPark;
  const sport = sportHappy(h, ctx);   // campetto da calcio (pitch.js): si somma al parco
  if (sport) why.sport = sport;
  const cult = typeof museumHappy === 'function' ? museumHappy(h, ctx) : 0;   // museo vicino (tourism.js)
  if (cult) why.culture = cult; else if (pop >= TOURISM.museum.minPop && ctx.museums && !ctx.museums.length) why.culture = -2;
  if (typeof leisureHappy === 'function') leisureHappy(h, why, ctx.leisure);
  if (typeof apHappy === 'function') apHappy(h, why);   // parco divertimenti (amuse.js)   // cinema, teatro, biblioteca, piscina (leisure.js)
  if (typeof civicHappy === 'function') civicHappy(h, why, ctx.civic);   // carcere, tribunale, posta, farmacia (justice.js, civic.js)
  if (typeof netHappy === 'function') netHappy(h, why, pop);   // segnale, internet veloce, radio e TV (telecom.js)
  if (ctx.locali && ctx.locali.some(s => distHome(s, h) <= SHOP_CFG.near)) why.locali = SHOP_CFG.happy;   // bar, pizzerie... sotto i palazzi (shops.js)
  if (h.kind === 'houseMid' || (h.kind === 'house' && h.hlevel === 2)) why.comfort = HOUSE_COMFORT;
  if (h.kind === 'condoLux') why.lux = park ? LUX.park : LUX.noPark;   // i ricchi vogliono un parco vicino
  if (ctx.svc) servicesHappy(h, why, ctx.svc);
  const lh = lawHappy(h);   // ordinanze del municipio (laws.js)
  if (lh) why.laws = lh;
  pollHappy(h, why);   // aria inquinata o pulita (pollution.js)
  if (typeof protestHappy === 'function') protestHappy(h, why);   // dopo una protesta: promessa mantenuta o no (protest.js)
  if (ctx.waste) wasteHappy(h, why, ctx.waste);   // spazzatura, puzza della discarica, fumo (waste.js)   // pompieri, incendi, ospedale, cimitero (services.js)
  let v = HAPPY.base;
  for (const k in why) v += why[k];
  h.happyWhy = why;
  h.happy = Math.max(0, Math.min(100, v));
}
function happyBlocksArrival(h) { return !game.freePeople && game.population >= HAPPY.grace && h.happy != null && h.happy < HAPPY.noArrive; }
// ---- scuole ----
function schoolSeats(s) { return Math.floor(SCHOOLS[s.kind].seats * upBoost(s) * lawFx('seats') * Math.min(1, (s.workers || 0) / JOBS[s.kind])); }   // borse di studio (laws.js)
function schoolReach(s, h) { return distHome(s, h) <= SCHOOLS[s.kind].radius || (typeof busLinked === 'function' && busLinked(h, s)); }
function updateSchools(all) {
  const houses = all.filter(b => isHome(b));
  for (const h of houses) h.edu = null;
  for (const kind of EDU_KEYS) {
    const schools = all.filter(b => schoolLevel(b.kind) === kind);   // università = anche quella tecnica e quella di medicina
    for (const s of schools) { s.pupils = 0; s.homes = 0; s.free = schoolSeats(s); }
    if (!schools.length) continue;
    // le case più vicine prima, ognuna alla scuola più vicina che ha ancora posto
    const near = h => Math.min(...schools.map(s => distHome(s, h)));
    const list = houses.filter(h => h.residents > 0).map(h => [near(h), h]).sort((a, b) => a[0] - b[0]);
    for (const [, h] of list) {
      let best = null, bd = Infinity;
      for (const s of schools) {
        if (s.free < h.residents || !schoolReach(s, h)) continue;
        const d = distHome(s, h);
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) continue;
      best.free -= h.residents; best.pupils += h.residents; best.homes++;
      (h.edu || (h.edu = {}))[kind] = best.id;
    }
  }
}
function updateHappiness() {
  const run = happyPrep();
  for (const h of run.homes) happyHouse(h, run);
  happyEnd(run);
}
// (0.60.0) il calcolo è diviso in tre: preparazione (scuole, elenchi dei servizi), una casa alla volta, fine (media).
// Così nelle città grandi cityUpdate lo fa un po' per passo (HAPPY_SLICE) invece che tutto in un passo solo.
function happyPrep() {
  const all = [...game.buildings.values()];
  updateSchools(all);
  updatePitches(all);   // ragazzi che giocano nei campetti (pitch.js)
  const ctx = {
    shops: all.filter(b => SHOPS[b.kind] && b.workers > 0),
    food: all.filter(b => FOOD_SHOPS[b.kind] && b.workers > 0 && (b.kind !== 'bakery' || b.sRate != null)),
    police: all.filter(b => isPoliceSt(b) && b.workers > 0),
    noisy: all.filter(isNoisy),
    nuclear: all.filter(b => b.kind === 'nuclearPlant' && !b.build),   // energy.js
    hall: all.some(b => b.kind === 'townHall' && b.workers > 0),
    parks: all.filter(b => PARKS[b.kind] && !b.build),
    sports: all.filter(b => SPORT[b.kind] && !b.build),
    museums: all.filter(b => b.kind === 'museum' && !b.build && b.workers > 0),
    leisure: typeof leisureCtx === 'function' ? leisureCtx(all) : null,
    civic: typeof civicCtx === 'function' ? civicCtx(all) : null,
    locali: workingShops(),
    svc: typeof servicesCtx === 'function' ? servicesCtx(all) : null,
    waste: typeof wasteCtx === 'function' ? wasteCtx(all) : null,
  };
  return { map: game.map, ctx, homes: all.filter(isHome), i: 0, sum: 0, n: 0 };
}
// (0.68.0) Per ogni zona di 16x16 tile solo i servizi che possono arrivare a una casa di quella zona: prima ogni casa
// misurava la distanza da TUTTI i servizi della città. La distanza vera la guarda ancora houseHappiness, quindi il
// risultato è lo stesso: qui si tolgono solo quelli troppo lontani per tutte le case della zona (che possono essere
// larghe fino a 3 tile). I musei restano tutti: conta anche se in città non ce n'è nessuno.
// Un servizio nuovo con un raggio: aggiungerlo qui, se no le sue case lontane guardano sempre l'elenco intero.
// window.__noHappyCells = true: come prima.
const HAPPY_CELL = 16;
function happyCtx(h, run) {
  if (window.__noHappyCells) return run.ctx;
  const cx = Math.floor(h.ax / HAPPY_CELL), cy = Math.floor(h.ay / HAPPY_CELL), k = cy * 4096 + cx, M = run.cells || (run.cells = new Map());
  const old = M.get(k);
  if (old) return old;
  const C = run.ctx, x0 = cx * HAPPY_CELL, y0 = cy * HAPPY_CELL, x1 = x0 + HAPPY_CELL + 2, y1 = y0 + HAPPY_CELL + 2;
  const near = (list, reach) => list && list.filter(b => {
    const d = dimsOf(b), r = typeof reach === 'function' ? reach(b) : reach;
    return b.ax - x1 <= r && x0 - (b.ax + d.w - 1) <= r && b.ay - y1 <= r && y0 - (b.ay + d.h - 1) <= r;
  });
  const o = { ...C,
    shops: near(C.shops, b => SHOPS[b.kind].radius), food: near(C.food, b => FOOD_SHOPS[b.kind]()), police: near(C.police, policeRadius),
    noisy: near(C.noisy, HAPPY.noise), nuclear: near(C.nuclear, Math.max(NUCLEAR.fearR, NUCLEAR.happyR)), parks: near(C.parks, b => PARKS[b.kind].radius),
    sports: near(C.sports, b => SPORT[b.kind].radius), locali: near(C.locali, SHOP_CFG.near) };
  if (C.leisure) { o.leisure = {}; for (const q in C.leisure) o.leisure[q] = near(C.leisure[q], LEISURE[q].radius); }
  if (C.civic) o.civic = { ...C.civic, prisons: near(C.civic.prisons, JAIL.near), courts: near(C.civic.courts, JAIL.court.radius), pharmacies: near(C.civic.pharmacies, PHARMACY.radius) };
  if (C.svc) o.svc = { ...C.svc, burning: near(C.svc.burning, FIRE.burnRadius), fireSt: near(C.svc.fireSt, svcRadius), hospitals: near(C.svc.hospitals, svcRadius) };
  if (C.waste) o.waste = { ...C.waste, dumps: near(C.waste.dumps, WASTE.smell), hills: near(C.waste.hills, WASTE.hillRadius), incin: near(C.waste.incin, WASTE.smoke) };
  M.set(k, o);
  return o;
}
function happyHouse(h, run) {
  const ctx = happyCtx(h, run);
  {
    houseHappiness(h, ctx);
    houseLevelTick(h, HAPPY.every);
    run.sum += h.happy * (h.residents || 0); run.n += h.residents || 0;
    // 21/12: casa rimasta senz'acqua con più gente di quella che ora ci sta (houseCap, water.js: metà): dopo
    // WATER.dryLeave secondi chi è in più se ne va, una famiglia ogni WATER.dryStep secondi (26/12: prima tutti insieme)
    const capNow = houseCap(h);
    if (!game.freePeople && (h.residents || 0) > capNow) {
      h._overT = (h._overT || 0) + HAPPY.every;
      if (h._overT >= WATER.dryLeave) {
        const extra = Math.min(h.residents - capNow, Math.max(1, Math.ceil(houseLevelCap(h) * 0.1))); h.residents -= extra; game.population -= extra; h._overT = WATER.dryLeave - WATER.dryStep;
        const starts = accessTiles(h);
        if (starts.length) leaveMap({ kind: 'car', color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)] }, starts);
        updateHud();
      }
    } else h._overT = 0;
    // gente infelice: ogni tanto una famiglia se ne va (in auto, fuori dalla mappa)
    if (!game.freePeople && game.population >= HAPPY.grace && h.happy < HAPPY.leave && h.residents > 0 && Math.random() < HAPPY.leaveChance) {
      h.residents--; game.population--;
      const starts = accessTiles(h);
      if (starts.length) leaveMap({ kind: 'car', color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)] }, starts);
      updateHud();
    }
  }
}
function happyEnd(run) {
  game.happy = run.n ? run.sum / run.n : null;
  updateHud();
}
// Nelle città grandi (da HAPPY_SLICE.min case) le case si fanno un po' per passo, in HAPPY_SLICE.time secondi di gioco:
// con 700 case erano 15-25 ms in un passo solo ogni 2 secondi (uno scatto), così sono 1-3 ms per 15 passi.
const HAPPY_SLICE = { min: 150, time: 1.5 };
let happyRun = null;
function happyStep(dt) {
  const R = happyRun;
  if (!R) return;
  if (R.map !== game.map) { happyRun = null; return; }   // mappa nuova o partita caricata
  const N = R.homes.length, end = Math.min(N, R.i + Math.max(1, Math.ceil(N * dt / HAPPY_SLICE.time)));
  for (; R.i < end; R.i++) { const h = R.homes[R.i]; if (game.buildings.get(h.id) === h) happyHouse(h, R); }   // demolita nel frattempo: saltata
  if (R.i >= N) { happyRun = null; happyEnd(R); }
}
// i negozi vendono di più quando la gente è felice (da 0.6 a 1.4 volte)
function happyBuy() { return game.happy == null ? 1 : 0.6 + 0.8 * game.happy / 100; }
// media dei pezzi della felicità su tutta la città (per il municipio)
function cityHappyWhy() {
  const sum = {}; let n = 0;
  for (const h of game.buildings.values()) if (isHome(h) && h.happyWhy && h.residents) {
    for (const k in h.happyWhy) sum[k] = (sum[k] || 0) + h.happyWhy[k] * h.residents;
    n += h.residents;
  }
  for (const k in sum) sum[k] = Math.round(sum[k] / n);
  return sum;
}

// ---- ladri ----
function crimeTick(dt) {
  const C = cityState();
  for (const b of game.buildings.values()) {
    if (b.theftT > 0) b.theftT -= dt;
    if (b.crimeT > 0) b.crimeT -= dt;
  }
  if ((C.t -= dt) > 0) return;
  C.t = CRIME.every * (0.7 + Math.random() * 0.6);
  if (game.population < CRIME.minPop) return;
  const targets = [...game.buildings.values()].filter(b => (isHome(b) && b.residents > 0) || (SHOPS[b.kind] && b.workers > 0) || b.kind === 'bakery');
  if (!targets.length) return;
  const t = targets[Math.floor(Math.random() * targets.length)];
  const cop = policeFor(t);
  const chance = Math.min(CRIME.max, game.population * CRIME.perResident * (typeof crimeMul === 'function' ? crimeMul() : 1)) * (cop ? CRIME.policeCut : 1) * lawFx('crime');   // vigilanza di quartiere (laws.js)   // ladri liberati e tribunale (justice.js)
  if (Math.random() > chance) return;
  commitTheft(t, cop);
}
function commitTheft(t, cop) {
  const C = cityState();
  C.thefts++;
  t.theftT = CRIME.icon;
  t.theftCop = !!cop;
  const thief = spawnThief(t);
  // con la polizia: arriva l'auto, il ladro viene arrestato e i soldi restano
  let route = null;
  if (cop) route = findRoute(accessTiles(cop), accessTiles(t));
  if (route) {
    spawnVehicle({ kind: 'police', from: cop.id, tiles: route, pts: routePoints(route, false), speed: POLICE.carSpeed, color: '#f4f4f4',
      arrive() {
        if (thief && peds.includes(thief)) peds = peds.filter(p => p !== thief);
        C.caught++;
        const tb = game.buildings.get(t.id);
        if (tb) tb.theftT = Math.min(tb.theftT, 2);
        // con un carcere la volante ce lo porta, poi torna alla stazione (justice.js); senza, il ladro tornerà libero
        if (typeof jailTake === 'function' && jailTake(cop, route, t)) return;
        toast(TR('Ladro arrestato vicino a {name}', { name: buildingLabel(t) }), null, 'ok');
        const back = findRoute(route.slice(-1), accessTiles(cop));
        const st = game.buildings.get(cop.id);
        if (back && st) spawnVehicle({ kind: 'police', from: cop.id, tiles: back, pts: routePoints(back, false), speed: POLICE.carSpeed * 0.7, color: '#f4f4f4', calm: true, arrive() {}, cancel() {} });
      },
      cancel() {} });
    for (const h of game.buildings.values()) if (isHome(h) && distToBuilding(h, t.ax, t.ay) <= CRIME.radius / 2) h.crimeT = Math.max(h.crimeT || 0, CRIME.memory / 3);
    return;
  }
  // senza polizia: il ladro scappa con i soldi e il quartiere ha paura
  // (furti più piccoli dal 0.18.0: prima fino a 1500 € l'uno, più di quanto rendeva tutta la città; mai sotto zero)
  const amount = Math.max(0, Math.min(CRIME.stealMax, CRIME.stealMin + Math.round(game.population * CRIME.stealPer), Math.floor(game.money)));
  game.money -= amount; C.stolen += amount;
  if (amount && typeof noteMoney === 'function') noteMoney('thefts', -amount);
  for (const h of game.buildings.values()) if (isHome(h) && distToBuilding(h, t.ax, t.ay) <= CRIME.radius) h.crimeT = CRIME.memory;
  toast(amount ? TR('Furto a {name}: rubati {m}. Una stazione di polizia vicina li fermerebbe.', { name: buildingLabel(t), m: money(amount) })
    : TR('Furto a {name}: le casse sono vuote, ma il quartiere ha paura. Una stazione di polizia vicina fermerebbe i ladri.', { name: buildingLabel(t) }));
  updateHud();
}
// il ladro: omino vestito a righe con il sacco, esce dall'edificio e scappa veloce
function spawnThief(t) {
  const doors = pedDoors(t);
  if (!doors.length) return null;
  const walk = planWalk({ b: t, doors }, w => w === t ? 0 : 1, 5);
  if (!walk) return null;
  const p = newPed(pedPoints(walk));
  Object.assign(p, { thief: true, shirt: '#2b2b33', pants: '#1b1b20', hair: '#1b1b1b', bag: true, speed: PEDS.speed * 1.9 });
  peds.push(p);
  return p;
}

let happyTimer = 0;
function cityUpdate(dt) {
  if (happyRun) happyStep(dt);
  happyTimer -= dt;
  if (happyTimer <= 0 && heavyTurn()) {   // heavyTurn (vehicles.js): nelle città grandi un lavoro pesante per passo
    happyTimer = HAPPY.every;
    while (happyRun) happyStep(1e9);   // il giro di prima non è finito (passi molto lunghi): si chiude adesso
    const run = happyPrep();
    if (run.homes.length < HAPPY_SLICE.min || window.__noHappySlice) { for (const h of run.homes) happyHouse(h, run); happyEnd(run); }
    else happyRun = run;   // le case dal passo dopo
  }
  crimeTick(dt);
  if (typeof servicesTick === 'function') servicesTick(dt);
  if (typeof wasteTick === 'function') wasteTick(dt);   // rifiuti e camion della spazzatura (waste.js)   // incendi, ambulanze, carri funebri (services.js)
  // senza municipio le tasse tornano quelle di partenza
  if (game.taxRate != null && !townHallOf()) game.taxRate = null;
}

// ---- pannello ----
function happyFactorRows(box, why) {
  const keys = Object.keys(HAPPY_LABELS).filter(k => why[k]);
  keys.sort((a, b) => why[a] - why[b]);
  const list = el('div', 'phappy-list');
  for (const k of keys) {
    const v = why[k];
    const r = el('div', 'phappy-row');
    r.append(el('span', null, TR(HAPPY_LABELS[k])), el('b', v > 0 ? 'up' : 'down', (v > 0 ? '+' : '') + v));
    list.appendChild(r);
  }
  box.appendChild(list);
}
function happyBar(box, valueFn, label) {
  const w = el('div', 'phappy');
  const head = el('div', 'phappy-head');
  head.append(el('span', null, label), liveText('b', null, () => { const v = valueFn(); return v == null ? '-' : Math.round(v) + '%'; }));
  const b = el('div', 'pbar'), f = el('div', 'pbar-fill');
  const upd = () => { const v = valueFn() ?? 0; f.style.width = Math.round(v) + '%'; f.style.background = happyColor(v); head.lastChild.style.color = happyColor(v); };
  upd(); panelLive.push(upd);
  b.appendChild(f);
  w.append(head, b);
  box.appendChild(w);
}
// casa: felicità con i pezzi che la fanno salire e scendere
const HOUSE_LEVEL_NAMES = ['Casetta', 'Villetta a due piani', 'Palazzina', 'Condominio'];
function houseHappySection(box, h) {
  const L = h.hlevel || 1;
  const nm = HOME_CAP[h.kind] ? BUILDINGS[h.kind].name : TR(HOUSE_LEVEL_NAMES[L - 1]);
  if (!HOUSE_AUTO_GROW) box.appendChild(el('div', 'plabel', TR('{name}: fino a {n} abitanti', { name: nm, n: houseLevelCap(h) })));
  const nl = h.kind === 'house' ? ((h.hlevel || 1) === 1 ? HOME_LOOKS.house : 0) : HOME_LOOKS[h.kind] || 0;
  if (nl > 1 && !isShopHome(h)) {   // come i parchi: si può cambiare aspetto (nei palazzi con bottega l'aspetto è l'attività: si sceglie sotto)
    const btn = el('button', 'pbuy', TR('Cambia aspetto ({n}/{m})', { n: (h.look | 0) % nl + 1, m: nl }));
    btn.addEventListener('click', () => { h.look = ((h.look | 0) + 1) % nl; if (typeof lotDropped === 'function') lotDropped(h); game.dirty = true; renderPanel(); requestDraw(); });
    box.appendChild(btn);
  }
  else if (!isShopHome(h)) box.appendChild(el('div', 'plabel', TR('Livello {n}/4: {name}', { n: L, name: TR(HOUSE_LEVEL_NAMES[L - 1]) })));
  if (HOUSE_AUTO_GROW) box.appendChild(liveText('div', 'pnote', () => {
    if ((h.hlevel || 1) >= 4) return TR('Livello massimo.');
    const need = houseGrowNeeds(h, (h.hlevel || 1) + 1);
    if (!need.length) return TR('Sta crescendo: {p}%', { p: Math.min(99, Math.round((h.growT || 0) / HOUSE_GROW.time * 100)) });
    return TR('Per crescere serve: {list}', { list: need.join(', ') });
  }));
  happyBar(box, () => h.happy, TR('Felicità'));
  if (h.happyWhy) happyFactorRows(box, h.happyWhy);
}
// municipio: tasse e felicità di tutta la città
function townHallSection(box, b) {
  if (typeof protestPanelSection === 'function') protestPanelSection(box);   // manifestazione in corso o gente scontenta (protest.js)
  box.appendChild(el('div', 'plabel', TR('Tasse sulle vendite')));
  const row = el('div', 'ptax');
  const minus = el('button', 'pstep', '−'), plus = el('button', 'pstep', '+');
  const set = d => { game.taxRate = Math.round(Math.max(TAX.min, Math.min(TAX.max, taxRate() + d)) * 100) / 100; game.dirty = true; updateHappiness(); renderPanel(); };
  minus.addEventListener('click', () => set(-TAX.step)); plus.addEventListener('click', () => set(TAX.step));
  const pct = Math.round(taxRate() * 100);
  row.append(minus, el('b', 'ptax-v', pct + '%'), plus);
  const eff = Math.round((TAX_RATE - taxRate()) * 60);
  row.appendChild(el('span', 'ptax-eff ' + (eff > 0 ? 'up' : eff < 0 ? 'down' : ''), TR('Felicità {n}', { n: (eff > 0 ? '+' : '') + eff })));
  box.appendChild(row);
  box.appendChild(el('div', 'pnote', TR('Più tasse = più soldi dai negozi, ma la gente è meno felice. Si parte dal {n}%.', { n: Math.round(TAX_RATE * 100) })));
  lawsPanelSection(box);   // ordinanze (laws.js)
  box.appendChild(el('div', 'plabel', TR('La città')));
  happyBar(box, () => game.happy, TR('Felicità media'));
  happyFactorRows(box, cityHappyWhy());
  const C = cityState();
  box.appendChild(liveText('div', 'pnote', () => TR('Furti: {a} - ladri arrestati: {b} - soldi rubati: {m}', { a: C.thefts, b: C.caught, m: money(C.stolen) })));
}
function policeSection(box, b) {
  const n = () => [...game.buildings.values()].filter(h => (isHome(h) || SHOPS[h.kind]) && distHome(b, h) <= policeRadius(b)).length;
  box.appendChild(liveText('div', 'pnote', () => TR('Protegge {n} case e negozi entro {r} tile.', { n: n(), r: policeRadius(b) })));
  const C = cityState();
  box.appendChild(liveText('div', 'pnote', () => TR('Ladri arrestati in città: {n}', { n: C.caught })));
}
// scuola: posti usati, case servite, raggio
function schoolSection(box, b) {
  const S = SCHOOLS[b.kind];
  box.appendChild(barWithLabels(() => b.pupils || 0, () => Math.max(1, schoolSeats(b)), () => TR('Posti: {a} / {b}', { a: b.pupils || 0, b: schoolSeats(b) }), () => ''));
  box.appendChild(liveText('div', 'pnote', () => TR('Ci vanno {n} case: quelle entro {r} tile e quelle vicine a una fermata dello stesso bus.', { n: b.homes || 0, r: S.radius })));
  box.appendChild(el('div', 'pnote', TR('Le famiglie che ci vanno sono più felici (+{n}). Senza tutto il personale ci sono meno posti.', { n: S.happy })));
  box.appendChild(liveText('div', 'pnote', () => (b.pupils || 0) >= schoolSeats(b) && schoolSeats(b) > 0 ? TR('Piena: ampliala con Migliora o costruiscine un\'altra per le case che restano fuori.') : ''));
}
// parco: quante case rende più felici
function parkSection(box, b) {
  const P = PARKS[b.kind];
  const n = () => [...game.buildings.values()].filter(h => isHome(h) && distHome(b, h) <= P.radius).length;
  box.appendChild(liveText('div', 'pnote', () => TR('Rende più felici le {n} case entro {r} tile (+{h}).', { n: n(), r: P.radius, h: P.happy })));
  box.appendChild(el('div', 'pnote', TR('Se una casa ha vicino più parchi, conta il migliore. Non servono lavoratori né strada.')));
  // cinque aspetti diversi: si parte da uno a caso, il pulsante passa al prossimo (richiesta dell'utente)
  const btn = el('button', 'pbuy', TR('Cambia aspetto ({n}/{m})', { n: parkVariant(b) + 1, m: PARK_VARIANTS }));
  btn.addEventListener('click', () => { b.variant = (parkVariant(b) + 1) % PARK_VARIANTS; game.dirty = true; renderPanel(); requestDraw(); });
  box.appendChild(btn);
}
// zona protetta dalla polizia (con la stazione in mano o selezionata): fArea in render.js

// ---- disegno ----
// municipio e stazione di polizia: i disegni stanno in public.js (08/12)
// luci della sirena sull'auto della polizia (drawVehicle): rossa e blu che si alternano
function drawSirenLights(c, v, mx, my, h, f, sd, col2, z = 8) {   // col2: seconda luce (pompieri tutte e due rosse)
  if (!DETAIL) return;
  animSeen = true;
  const on = v.calm ? -1 : Math.floor(animT * 6) % 2;
  for (const [w, col] of [[-0.05, on === 0 ? '#ff4d4d' : '#6a2a2a'], [0.05, on === 1 ? (col2 || '#4d7dff') : col2 === '#ff4d4d' ? '#6a2a2a' : '#2a3d70']]) {
    const p = iso(0, 0, mx + sd[0] * w, my + sd[1] * w, h + z / STEP);
    const red2 = col2 === '#ff4d4d';
    c.fillStyle = v.calm ? (w < 0 || red2 ? '#c94040' : '#3f6fd9') : col; c.fillRect(p[0] - 0.8, p[1] - 0.6, 1.6, 1.2);
    if (!v.calm && ((w < 0 && on === 0) || (w > 0 && on === 1))) { c.fillStyle = w < 0 || red2 ? 'rgba(255,80,80,0.35)' : 'rgba(80,130,255,0.35)'; c.beginPath(); c.arc(p[0], p[1], 3.2, 0, Math.PI * 2); c.fill(); }
  }
}

// ---- scuole: disegno (richiesta dell'utente) ----
// linea dipinta a terra (campi da gioco), con le coordinate del riquadro senza rotazione
function groundLine(c, ax, ay, base, r, pts, color, w = 0.7, close = false) {
  if (!DETAIL) return;
  const q = pts.map(([u, v]) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base); });
  c.strokeStyle = color; c.lineWidth = w;
  c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) c.closePath(); c.stroke();
}
// albero sul prato di un edificio, ordinato come un pezzo (draw)
function partTree(c, ax, ay, base, u, v, seed) {
  // riquadro grande quanto la chioma (prima era piccolo: un gazebo o un palazzo vicino si ordinava male e
  // copriva l'albero che gli stava davanti) e senza lo spostamento a caso che drawTree dà agli alberi del bosco
  const T = 0.18;
  return { box: [u - T, v - T, u + T, v + T], walk: [u - 0.05, v - 0.05, u + 0.05, v + 0.05], h: 16, draw(b) {   // walk = il tronco (anim.js: sotto la chioma si passa)
    const p = iso(ax, ay, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, base);
    const sx = seed, sy = seed * 3 + 1;
    const ox = Math.round((hash(sx, sy, 5) - 0.5) * 10), oy = Math.round((hash(sx, sy, 9) - 0.5) * 4);
    drawTree(c, p[0] - ox, p[1] - 8 - oy, sx, sy);
  } };
}
const winRow = (face, list, z0, z1, w = 0.16, color = '#9fd3e8') => list.map(a => ({ face, a, b: a + w, z0, z1, color }));

// scuola elementare e superiore: i disegni stanno in public.js (08/12)

// Università 3x3 (richiesta dell'utente: più grande e più bella): campus a U. Dietro il palazzo principale
// color pietra con il colonnato, il frontone e la grande cupola verde rame su un tamburo con le finestre;
// ai lati due ali di mattoni rossi con il tetto di ardesia che vengono avanti; nella piazza la fontana;
// davanti il viale con le siepi, il cancello di mattoni e gli alberi sul prato. Riquadro da 0 a 3
// (withRotSize(3)), entrata al centro del lato davanti.
function drawUniversity(c, ax, ay, base, r) { withRotSize(3, () => drawUniversity3(c, ax, ay, base, r)); }
function drawUniversity3(c, ax, ay, base, r) {
  const pave = '#ddd6c4';
  groundRect(c, ax, ay, base, [0.05, 0.05, 2.95, 2.95], r, '#5ead49');         // prato
  groundRect(c, ax, ay, base, [0.72, 1.32, 2.28, 2.1], r, pave);              // piazza
  groundRect(c, ax, ay, base, [1.3, 2.1, 1.7, 3.0], r, pave);                 // viale fino al cancello
  groundRect(c, ax, ay, base, [0.2, 2.25, 0.62, 2.4], r, pave);               // vialetti verso le porte delle ali
  groundRect(c, ax, ay, base, [2.38, 2.25, 2.8, 2.4], r, pave);
  const stone = { l: '#f3ecdb', r: '#d8cfb8', t: '#e6dfcc' }, white = { l: '#fbf9f3', r: '#e0dbcf', t: '#ffffff', plain: true };
  const brick = { l: '#b9573c', r: '#94432e', t: '#7e3a2a' };
  const slate = { rh: 9, back: '#3c4650', roof: '#56626e', gable: '#b9573c', cross: true };
  const glass = '#bcd6e6', wood = '#5a3d2b';
  const hedge = { l: '#3f8a3a', r: '#2f6f2c', t: '#4fa046', plain: true };
  const W = (face, list, z0, z1, w = 0.13) => winRow(face, list, z0, z1, w, glass);
  // ala di mattoni (lunga verso il davanti), porta sul lato che guarda la piazza
  const wing = (u0, u1, inner) => ({ box: [u0, 0.25, u1, 2.25], h: 20, col: brick, roof: slate, doors: [
    ...W('+v', [u0 + 0.1, u0 + 0.34], 4, 9), ...W('+v', [u0 + 0.1, u0 + 0.34], 12, 17),
    ...W('-v', [u0 + 0.1, u0 + 0.34], 4, 9), ...W('-v', [u0 + 0.1, u0 + 0.34], 12, 17),
    ...W(inner, [0.4, 0.75, 1.1, 1.45], 4, 9), ...W(inner, [0.4, 0.75, 1.1, 1.45, 1.8], 12, 17),
    { face: inner, a: 1.78, b: 1.98, z1: 9, color: wood },
    ...W(inner === '+u' ? '-u' : '+u', [0.4, 0.75, 1.1, 1.45, 1.8], 4, 9), ...W(inner === '+u' ? '-u' : '+u', [0.4, 0.75, 1.1, 1.45, 1.8], 12, 17),
  ] });
  // tamburo con le finestrelle e la cupola verde rame con la lanterna
  const dome = (bx, top) => {
    const cu = (bx[0] + bx[2]) / 2, cv = (bx[1] + bx[3]) / 2, rad = (bx[2] - bx[0]) / 2;
    const [x, y] = iso(ax, ay, cu, cv, top), rx = rad * TW * 0.7071, ry = rad * TH * 0.7071, hh = rx * 0.9;
    if (DETAIL) {   // finestrelle sulla metà del tamburo che si vede
      const yb = y + 7.5;
      for (let k = 1; k < 6; k++) {
        const a = k / 6 * Math.PI, wx = x + Math.cos(a) * rx * 0.92, wy = yb - 5.5 + Math.sin(a) * ry * 0.92;
        c.fillStyle = '#7d97ab'; c.fillRect(wx - 0.9 * Math.sin(a), wy, 1.8 * Math.sin(a), 3.4);
      }
    }
    const L = '#73c4a0', R = '#4c9677';
    c.fillStyle = L; c.beginPath(); c.ellipse(x, y, rx, hh, 0, Math.PI, Math.PI * 1.5); c.lineTo(x, y + ry); c.ellipse(x, y, rx, ry, 0, Math.PI / 2, Math.PI); c.closePath(); c.fill();
    c.fillStyle = R; c.beginPath(); c.ellipse(x, y, rx, hh, 0, Math.PI * 1.5, Math.PI * 2); c.ellipse(x, y, rx, ry, 0, 0, Math.PI / 2); c.lineTo(x, y - hh); c.closePath(); c.fill();
    if (DETAIL) {   // costoloni della cupola, contorno, riflesso
      c.strokeStyle = 'rgba(30,70,55,0.55)'; c.lineWidth = 0.45;
      for (const f of [0.35, 0.7]) for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(x, y, rx * f, hh, 0, sg < 0 ? Math.PI : Math.PI * 1.5, sg < 0 ? Math.PI * 1.5 : Math.PI * 2); c.stroke(); }
      c.beginPath(); c.moveTo(x, y - hh); c.lineTo(x, y + ry); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(x, y, rx, hh, 0, Math.PI, Math.PI * 2); c.ellipse(x, y, rx, ry, 0, 0, Math.PI); c.stroke();
      aline(c, [x - rx * 0.62, y - hh * 0.45], [x - rx * 0.25, y - hh * 0.88], '#ffffff', 0.55);
    }
    // lanterna in cima con la punta dorata
    c.fillStyle = '#f3ecdb'; c.fillRect(x - 1.6, y - hh - 3.4, 3.2, 3.6);
    c.fillStyle = '#d8cfb8'; c.fillRect(x, y - hh - 3.4, 1.6, 3.6);
    c.fillStyle = '#7d97ab'; c.fillRect(x - 0.6, y - hh - 2.8, 1.2, 1.8);
    c.fillStyle = '#4c9677'; c.beginPath(); c.moveTo(x - 2.1, y - hh - 3.4); c.lineTo(x + 2.1, y - hh - 3.4); c.lineTo(x, y - hh - 6.2); c.closePath(); c.fill();
    c.fillStyle = '#ffd966'; c.fillRect(x - 0.4, y - hh - 8, 0.8, 2);
  };
  const fountain = (bx, top) => {   // acqua che zampilla e ricade nella vasca
    if (!DETAIL) return;
    animSeen = true;
    const [x, y] = iso(ax, ay, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, top);
    c.fillStyle = '#d8cfb8'; c.fillRect(x - 0.8, y - 4, 1.6, 4);
    for (let k = 0; k < 6; k++) {
      const t = (animT * 0.9 + k / 6) % 1, a = k / 6 * Math.PI * 2;
      const px = x + Math.cos(a) * 4.5 * t, py = y - 4 - 5 * t + 9 * t * t + Math.sin(a) * 1.6 * t;
      c.fillStyle = 'rgba(220,240,255,' + (0.9 - 0.5 * t).toFixed(2) + ')'; c.fillRect(px - 0.5, py - 0.5, 1, 1);
    }
  };
  drawParts2(c, ax, ay, base, r, [
    wing(0.12, 0.7, '+u'), wing(2.3, 2.88, '-u'),
    // palazzo principale: due piani di finestre, cornicione chiaro, porta grande dietro le colonne
    { box: [0.7, 0.2, 2.3, 1.3], h: 24, col: stone, doors: [
      { face: '+v', a: 1.38, b: 1.62, z1: 12, color: wood },
      ...W('+v', [0.8, 1.04, 1.83, 2.07], 4, 10), ...W('+v', [0.8, 1.04, 1.28, 1.59, 1.83, 2.07], 14, 20),
      ...W('-v', [0.8, 1.04, 1.28, 1.59, 1.83, 2.07], 4, 10), ...W('-v', [0.8, 1.04, 1.28, 1.59, 1.83, 2.07], 14, 20),
      ...W('+u', [0.35, 0.65, 0.95], 4, 10), ...W('+u', [0.35, 0.65, 0.95], 14, 20),
      ...W('-u', [0.35, 0.65, 0.95], 4, 10), ...W('-u', [0.35, 0.65, 0.95], 14, 20),
      { face: '+v', a: 0.7, b: 2.3, z0: 22, z1: 24, color: '#e6dfcc' }, { face: '-v', a: 0.7, b: 2.3, z0: 22, z1: 24, color: '#e6dfcc' },
      { face: '+u', a: 0.2, b: 1.3, z0: 22, z1: 24, color: '#e6dfcc' }, { face: '-u', a: 0.2, b: 1.3, z0: 22, z1: 24, color: '#e6dfcc' },
    ] },
    // colonnato e frontone (gruppo: dal basso verso l'alto)
    { group: [
      { box: [0.98, 1.3, 2.02, 1.5], h: 1.5, col: { l: '#e6e0d2', r: '#cbc4b4', t: '#efeadf', plain: true } },   // gradini
      ...[1.02, 1.2, 1.38, 1.55, 1.73, 1.91].map(u => ({ box: [u, 1.36, u + 0.07, 1.43], h: 15, z: 1.5, col: white })),
      { box: [0.98, 1.3, 2.02, 1.47], h: 3, z: 16.5, col: stone, roof: { rh: 6, back: '#cfc6b0', roof: '#e6dfcc', gable: '#f3ecdb', cross: true } },
    ] },
    { box: [1.16, 0.4, 1.84, 1.08], h: 8, z: 24, cyl: true, col: { l: '#f3ecdb', r: '#d8cfb8', t: '#e6dfcc' }, after: dome },
    // fontana nella piazza
    { box: [1.28, 1.52, 1.72, 1.96], h: 2.5, cyl: true, col: { l: '#e6dfcc', r: '#c9c0aa', t: '#d8cfb8', hollow: '#5fb3e0' }, after: fountain },
    // siepi lungo il viale
    { box: [1.14, 2.2, 1.24, 2.82], h: 2.5, col: hedge }, { box: [1.76, 2.2, 1.86, 2.82], h: 2.5, col: hedge },
    // cancello di mattoni con l'arco e i cappelli di pietra
    { group: [
      { box: [1.02, 2.86, 1.16, 3.0], h: 11, col: brick }, { box: [1.84, 2.86, 1.98, 3.0], h: 11, col: brick },
      { box: [1.16, 2.9, 1.84, 2.96], h: 2, z: 9, col: { l: '#2f4f7a', r: '#24405f', t: '#3a5f8f', plain: true } },
      { box: [1.0, 2.84, 1.18, 3.02], h: 1.2, z: 11, col: stone }, { box: [1.82, 2.84, 2.0, 3.02], h: 1.2, z: 11, col: stone },
    ] },
    partTree(c, ax, ay, base, 0.45, 2.7, 4), partTree(c, ax, ay, base, 0.85, 2.62, 7),
    partTree(c, ax, ay, base, 2.15, 2.62, 11), partTree(c, ax, ay, base, 2.55, 2.7, 13),
  ]);
}

// ---- parchi: disegno (richiesta dell'utente: tre zone verdi di grandezza diversa) ----
// forme a terra con le coordinate del riquadro senza rotazione (seguono rotUV / ROT_SIZE)
function groundPoly(c, ax, ay, base, r, pts, color, edge) {
  const q = pts.map(([u, v]) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base); });
  poly(c, q, seasonGreen(color));   // i prati cambiano con la stagione (weather.js)
  if (edge && DETAIL) { c.strokeStyle = edge; c.lineWidth = 0.8; c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke(); }
}
function ellipsePts(cu, cv, ru, rv, n = 24, wob = 0) {
  const out = [];
  for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2, w = 1 + wob * Math.sin(t * 3 + 1); out.push([cu + Math.cos(t) * ru * w, cv + Math.sin(t) * rv * w]); }
  return out;
}
// vialetto di ghiaia: una striscia larga `w` tile lungo una spezzata
function groundPath(c, ax, ay, base, r, pts, w, color) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L * w / 2, ny = dx / L * w / 2;
    groundPoly(c, ax, ay, base, r, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], color);
    groundPoly(c, ax, ay, base, r, ellipsePts(b[0], b[1], w / 2, w / 2, 10), color);   // giunto tondo
  }
}
// aiuola rotonda: terra e fiori di colori diversi (sempre uguali per quel parco)
function flowerBed(c, ax, ay, base, r, cu, cv, rad, seed) {
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, rad, rad, 16), '#7a5a3a', '#5e4430');
  if (!DETAIL) return;
  const cols = ['#ff5a5a', '#ffd84a', '#ff8fd0', '#ffffff', '#b07aff'];
  for (let k = 0; k < 14; k++) {
    const a = hash(seed, k, 31) * Math.PI * 2, d = Math.sqrt(hash(seed, k, 37)) * rad * 0.85;
    const p = rotUV(cu + Math.cos(a) * d, cv + Math.sin(a) * d, r), q = iso(ax, ay, p[0], p[1], base);
    c.fillStyle = '#3f8a3a'; c.fillRect(q[0] - 0.6, q[1] - 0.4, 1.2, 0.9);
    c.fillStyle = cols[k % cols.length]; c.fillRect(q[0] - 0.5, q[1] - 1.3, 1, 1);
  }
}
const PARK_GRASS = '#5ead49', PARK_PATH = '#dccaa0', PARK_WATER = '#4fa8dc';
const BENCH = { l: '#a0683c', r: '#7d5030', t: '#b97d4a', plain: true };
// panchina lungo u o lungo v (seduta e schienale come un pezzo solo)
// panchina: due gambe di ferro, seduta di doghe e schienale sul lato `back` (gruppo: dal basso verso l'alto)
function bench(u, v, alongU) {
  const L = 0.12, W = 0.04, legC = { l: '#4a4a52', r: '#3a3a40', t: '#5a5a62', plain: true };
  const B = (a0, b0, a1, b1, h, z, col) => ({ box: alongU ? [u + a0, v + b0, u + a1, v + b1] : [u + b0, v + a0, u + b1, v + a1], h, z, col });
  return { group: [
    B(-L + 0.01, -W, -L + 0.03, W, 1.4, 0, legC), B(L - 0.03, -W, L - 0.01, W, 1.4, 0, legC),
    B(-L, -W, L, W, 0.6, 1.4, BENCH),
    B(-L, -W, L, -W + 0.015, 1.8, 2.0, BENCH),
  ] };
}
// anatre che nuotano piano in tondo su uno specchio d'acqua
function ducks(c, ax, ay, base, r, cu, cv, ru, rv, n) {
  if (!DETAIL) return;
  animSeen = true;
  for (let k = 0; k < n; k++) {
    const t = animT * 0.12 + k * 2.1, p = rotUV(cu + Math.cos(t) * ru * (0.4 + 0.25 * k), cv + Math.sin(t) * rv * (0.4 + 0.25 * k), r);
    const [x, y] = iso(ax, ay, p[0], p[1], base);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(x, y + 0.6, 2, 0.7, 0, 0, Math.PI * 2); c.fill();   // scia
    c.fillStyle = k % 2 ? '#8a6a4a' : '#f4f4f0'; c.beginPath(); c.ellipse(x, y - 0.4, 1.4, 0.8, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = k % 2 ? '#2f6b3a' : '#f4f4f0'; c.beginPath(); c.arc(x + 1, y - 1.3, 0.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f2a03a'; c.fillRect(x + 1.5, y - 1.4, 0.8, 0.4);
  }
}
// specchio d'acqua con la riva, i riflessi e le ninfee
function pond(c, ax, ay, base, r, cu, cv, ru, rv, seed) {
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, ru + 0.06, rv + 0.06, 28, 0.06), '#c9b98e');   // riva di sabbia
  groundPoly(c, ax, ay, base, r, ellipsePts(cu, cv, ru, rv, 28, 0.06), PARK_WATER, '#2f7fb0');
  if (!DETAIL) return;
  for (let k = 0; k < 4; k++) {   // ninfee
    const p = rotUV(cu + (hash(seed, k, 3) - 0.5) * ru * 1.2, cv + (hash(seed, k, 5) - 0.5) * rv * 1.2, r), q = iso(ax, ay, p[0], p[1], base);
    c.fillStyle = '#3f9a4a'; c.beginPath(); c.ellipse(q[0], q[1], 1.6, 0.8, 0, 0, Math.PI * 2); c.fill();
    if (k % 2 === 0) { c.fillStyle = '#ff9ad0'; c.fillRect(q[0] - 0.4, q[1] - 0.9, 0.9, 0.9); }
  }
  const sh = (animT * 0.3) % 1;   // luccichio che scorre
  for (let k = 0; k < 3; k++) {
    const p = rotUV(cu - ru * 0.5 + ru * ((sh + k / 3) % 1), cv - rv * 0.3 + k * rv * 0.25, r), q = iso(ax, ay, p[0], p[1], base);
    aline(c, [q[0] - 2, q[1]], [q[0] + 2, q[1]], '#dff2ff', 0.6);
  }
}


// ---- pezzi dei parchi (coordinate del riquadro senza rotazione) ----
const PARK_VARIANTS = 5;
function parkVariant(b) { return ((b && b.variant) | 0) % PARK_VARIANTS; }
const HEDGE = { l: '#3f8a3a', r: '#2f6f2c', t: '#57a84c', plain: true };
const STONE_P = { l: '#e6e0d2', r: '#c9c2b2', t: '#f0ebe0', plain: true };
const PLAY_RED = { l: '#e0453a', r: '#b8362d', t: '#f06a5e', plain: true };
const PLAY_BLUE = { l: '#3f6fd9', r: '#2f55b0', t: '#5a86e8', plain: true };
const PLAY_YEL = { l: '#f2c230', r: '#cfa21e', t: '#ffd84a', plain: true };
// fila di fiori (aiuola rettangolare)
function flowerStrip(c, ax, ay, base, r, u0, v0, u1, v1, seed) {
  groundPoly(c, ax, ay, base, r, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], '#7a5a3a', '#5e4430');
  if (!DETAIL) return;
  const cols = ['#ff5a5a', '#ff8fd0', '#ffd84a', '#ffffff'];
  const n = Math.max(4, Math.round((u1 - u0 + v1 - v0) * 18));
  for (let k = 0; k < n; k++) {
    const p = rotUV(u0 + (u1 - u0) * hash(seed, k, 41), v0 + (v1 - v0) * hash(seed, k, 43), r), q = iso(ax, ay, p[0], p[1], base);
    c.fillStyle = '#3f8a3a'; c.fillRect(q[0] - 0.6, q[1] - 0.4, 1.2, 0.9);
    c.fillStyle = cols[(seed + k) % cols.length]; c.fillRect(q[0] - 0.5, q[1] - 1.3, 1, 1);
  }
}
// fontana rotonda (una o due vasche) con l'acqua che zampilla
function fountainPart(c, ax, ay, base, u, v, rad, tiers) {
  const spray = (bx, top) => {
    if (!DETAIL) return;
    animSeen = true;
    const [x, y] = iso(ax, ay, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, top);
    const H = 4 + rad * 10;
    c.fillStyle = '#d8cfb8'; c.fillRect(x - 0.8, y - 3, 1.6, 3);
    for (let k = 0; k < 8; k++) {
      const t = (animT * 0.9 + k / 8) % 1, a = k / 8 * Math.PI * 2;
      const px = x + Math.cos(a) * rad * 14 * t, py = y - 3 - H * t + (H + 3) * t * t + Math.sin(a) * rad * 5 * t;
      c.fillStyle = 'rgba(220,240,255,' + (0.9 - 0.5 * t).toFixed(2) + ')'; c.fillRect(px - 0.5, py - 0.5, 1, 1);
    }
  };
  const basin = { l: '#e6dfcc', r: '#c9c0aa', t: '#d8cfb8', hollow: '#5fb3e0' };
  if (tiers < 2) return { box: [u - rad, v - rad, u + rad, v + rad], h: 2.5, cyl: true, col: basin, after: spray };
  return { group: [
    { box: [u - rad, v - rad, u + rad, v + rad], h: 2.5, cyl: true, col: basin },
    { box: [u - rad * 0.12, v - rad * 0.12, u + rad * 0.12, v + rad * 0.12], h: 4, z: 2.5, cyl: true, col: STONE_P },
    { box: [u - rad * 0.45, v - rad * 0.45, u + rad * 0.45, v + rad * 0.45], h: 1.5, z: 6.5, cyl: true, col: basin, after: spray },
  ] };
}
function hedge(u0, v0, u1, v1, h = 3) { return { box: [u0, v0, u1, v1], h, col: HEDGE }; }
// tavolo da picnic con le due panche (lungo u)
function picnic(u, v) {
  const W = { l: '#b07a48', r: '#8a5a32', t: '#c99a62', plain: true };
  return { group: [
    { box: [u - 0.13, v - 0.15, u + 0.13, v - 0.09], h: 1.4, col: W },
    { box: [u - 0.13, v + 0.09, u + 0.13, v + 0.15], h: 1.4, col: W },
    { box: [u - 0.02, v - 0.03, u + 0.02, v + 0.03], h: 2.4, col: W },
    { box: [u - 0.15, v - 0.07, u + 0.15, v + 0.07], h: 0.6, z: 2.4, col: W },
  ] };
}
function sandbox(u0, v0, u1, v1) { return { box: [u0, v0, u1, v1], h: 1, col: { l: '#a07c4c', r: '#86643a', t: '#ecd89a', plain: true } }; }
// altalena lungo u (due pali, trave, corde e seggiolini)
function swingSet(c, ax, ay, base, u0, u1, v) {
  const wood = PLAY_RED;
  return { group: [
    { box: [u0, v, u0 + 0.025, v + 0.025], h: 7, col: wood }, { box: [u1 - 0.025, v, u1, v + 0.025], h: 7, col: wood },
    { box: [u0, v, u1, v + 0.025], h: 0.8, z: 7, col: wood, after(bx, top) {
      if (!DETAIL) return;
      for (const f of [0.33, 0.67]) {
        const pu = bx[0] + (bx[2] - bx[0]) * f, pv = bx[1] + (bx[3] - bx[1]) * f;
        const a = iso(ax, ay, pu, pv, top - 1 / STEP), b = iso(ax, ay, pu, pv, base + 2.5 / STEP);
        line(c, a, b, '#4a3a2a'); c.fillStyle = '#3a3a40'; c.fillRect(b[0] - 1, b[1] - 0.5, 2, 1);
      }
    } },
  ] };
}
// scivolo: torretta con la scaletta e lo scivolo giallo che scende verso +v
function slide(c, ax, ay, base, r, u, v) {
  return { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 7, col: PLAY_BLUE, after(bx, top) {
    const P = (uu, vv, h) => { const q = rotUV(uu, vv, r); return iso(ax, ay, q[0], q[1], h); };
    poly(c, [P(u - 0.04, v + 0.07, top), P(u + 0.04, v + 0.07, top), P(u + 0.04, v + 0.38, base + 0.3 / STEP), P(u - 0.04, v + 0.38, base + 0.3 / STEP)], '#f2c230');
    if (DETAIL) { aline(c, P(u - 0.04, v + 0.07, top), P(u - 0.04, v + 0.38, base + 0.3 / STEP), '#000000', 0.4); aline(c, P(u + 0.04, v + 0.07, top), P(u + 0.04, v + 0.38, base + 0.3 / STEP), '#000000', 0.4); }
    poly(c, [P(u - 0.07, v - 0.07, top), P(u + 0.07, v - 0.07, top), P(u, v, top + 4 / STEP)], '#e0453a');   // tettuccio
    poly(c, [P(u + 0.07, v - 0.07, top), P(u + 0.07, v + 0.07, top), P(u, v, top + 4 / STEP)], '#b8362d');
    poly(c, [P(u - 0.07, v + 0.07, top), P(u + 0.07, v + 0.07, top), P(u, v, top + 4 / STEP)], '#f06a5e');
  } };
}
// giostra: piatto colorato girevole con il palo e il tettuccio a cono
function carousel(c, ax, ay, base, u, v, rad) {
  return { box: [u - rad, v - rad, u + rad, v + rad], h: 1.4, cyl: true, col: { l: '#f2c230', r: '#cfa21e', t: '#e0453a' }, after(bx, top) {
    const [x, y] = iso(ax, ay, u, v, top), rx = rad * TW * 0.7071, ry = rad * TH * 0.7071;
    if (DETAIL) { animSeen = true; for (let k = 0; k < 4; k++) { const a = animT * 0.8 + k * Math.PI / 2; c.fillStyle = k % 2 ? '#3f6fd9' : '#ffffff'; c.fillRect(x + Math.cos(a) * rx * 0.6 - 0.6, y + Math.sin(a) * ry * 0.6 - 1.6, 1.2, 1.6); } }
    c.fillStyle = '#9aa0a8'; c.fillRect(x - 0.4, y - 7, 0.8, 7);
    c.fillStyle = '#e0453a'; c.beginPath(); c.moveTo(x - rx * 0.7, y - 6); c.lineTo(x + rx * 0.7, y - 6); c.lineTo(x, y - 10); c.closePath(); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(x - rx * 0.2, y - 6); c.lineTo(x + rx * 0.2, y - 6); c.lineTo(x, y - 10); c.closePath(); c.fill();
  } };
}
// statua di bronzo su un piedistallo di pietra
function statue(c, ax, ay, u, v) {
  return { group: [
    { box: [u - 0.08, v - 0.08, u + 0.08, v + 0.08], h: 4, col: STONE_P },
    { box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 5, z: 4, col: { l: '#8a6a3a', r: '#6a4f2a', t: '#a07c48', plain: true }, after(bx, top) {
      const [x, y] = iso(ax, ay, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, top);
      c.fillStyle = '#8a6a3a'; c.beginPath(); c.arc(x, y - 1, 1.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#6a4f2a'; c.fillRect(x + 1, y + 0.5, 1.6, 0.8);   // braccio alzato
    } },
  ] };
}
// gazebo: pedana, 4 colonnine, soletta e tetto a piramide verde (gruppo: dal basso verso l'alto)
function gazebo(c, ax, ay, u0, v0, s) {
  const white = { l: '#f8f6f0', r: '#dcd8cc', t: '#ffffff', plain: true };
  const pyramid = (bx, top) => {
    const P = (u, v, h) => iso(ax, ay, u, v, h), cu = (bx[0] + bx[2]) / 2, cv = (bx[1] + bx[3]) / 2, A = P(cu, cv, top + 6 / STEP);
    const k = [P(bx[0], bx[1], top), P(bx[2], bx[1], top), P(bx[2], bx[3], top), P(bx[0], bx[3], top)];
    poly(c, [k[0], k[1], A], '#2f6b4a'); poly(c, [k[3], k[0], A], '#2f6b4a');
    poly(c, [k[2], k[3], A], '#4f9a6a'); poly(c, [k[1], k[2], A], '#3a7f57');
    if (DETAIL) { aline(c, k[3], A, '#000000', 0.3); aline(c, k[2], A, '#000000', 0.3); aline(c, k[1], A, '#000000', 0.3); }
    c.fillStyle = '#ffd966'; c.fillRect(A[0] - 0.5, A[1] - 2, 1, 2);
  };
  const a = u0 + 0.04, b = u0 + s - 0.1, cc = v0 + 0.04, d = v0 + s - 0.1;
  return { group: [
    { box: [u0 + 0.04, v0 + 0.04, u0 + s - 0.04, v0 + s - 0.04], h: 1.5, col: STONE_P },
    ...[[a, cc], [b, cc], [a, d], [b, d]].map(([u, v]) => ({ box: [u, v, u + 0.06, v + 0.06], h: 8, z: 1.5, col: white })),
    { box: [u0, v0, u0 + s, v0 + s], h: 1.2, z: 9.5, col: white, after: pyramid },
  ] };
}
// casetta (rimessa delle barche, chiosco) con il tetto a due falde
function hut(u0, v0, u1, v1, h, wall, roof, doors) { return { box: [u0, v0, u1, v1], h, col: wall, roof: { rh: 4, back: roof[0], roof: roof[1], gable: wall.l }, doors }; }
// barchetta a remi sullo stagno (a terra, si muove piano)
function rowboat(c, ax, ay, base, r, cu, cv, ru, rv) {
  if (!DETAIL) return;
  animSeen = true;
  const t = animT * 0.05, p = rotUV(cu + Math.cos(t) * ru, cv + Math.sin(t) * rv, r), [x, y] = iso(ax, ay, p[0], p[1], base);
  c.fillStyle = '#8a5a32'; c.beginPath(); c.ellipse(x, y - 0.5, 3.4, 1.4, 0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#c99a62'; c.beginPath(); c.ellipse(x, y - 0.9, 2.6, 0.9, 0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#e0453a'; c.fillRect(x - 0.6, y - 2.6, 1.3, 1.6);
}

// ---- Giardino 1x1: cinque versioni ----
function drawGarden(c, x, y, base, r, variant = 0) { withRotSize(1, () => drawGarden1(c, x, y, base, r, variant % PARK_VARIANTS)); }
function drawGarden1(c, x, y, base, r, V) {
  const sd = x * 7 + y * 13;
  agSet(c, x, y, base, r);
  groundPoly(c, x, y, base, r, [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]], PARK_GRASS);
  parkLawn(c, x, y, base, r, 1, 1, 0.03);
  let parts;
  if (V === 0) {        // albero in mezzo, quattro aiuole, panchina
    groundPath(c, x, y, base, r, [[0.5, 1.0], [0.5, 0.5]], 0.16, PARK_PATH);
    groundPoly(c, x, y, base, r, ellipsePts(0.5, 0.45, 0.2, 0.2, 18), PARK_PATH);
    flowerBed(c, x, y, base, r, 0.2, 0.2, 0.12, sd); flowerBed(c, x, y, base, r, 0.8, 0.2, 0.12, sd + 1);
    flowerBed(c, x, y, base, r, 0.18, 0.82, 0.1, sd + 2); flowerBed(c, x, y, base, r, 0.82, 0.82, 0.1, sd + 3);
    parts = [partTree(c, x, y, base, 0.5, 0.45, sd), bench(0.8, 0.5, false), parkLamp(0.62, 0.86), parkBin(0.84, 0.66)];
  } else if (V === 1) { // fontanella in mezzo, siepi, due panchine
    groundPoly(c, x, y, base, r, [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]], PARK_PATH);
    groundPath(c, x, y, base, r, [[0.5, 1.0], [0.5, 0.8]], 0.2, PARK_PATH);
    flowerBed(c, x, y, base, r, 0.12, 0.12, 0.09, sd); flowerBed(c, x, y, base, r, 0.88, 0.12, 0.09, sd + 1);
    parts = [fountainPart(c, x, y, base, 0.5, 0.5, 0.16, 1), bench(0.5, 0.25, true), bench(0.25, 0.5, false),
      hedge(0.05, 0.84, 0.36, 0.95), hedge(0.64, 0.84, 0.95, 0.95), parkLamp(0.84, 0.3)];
  } else if (V === 2) { // due alberi dietro, grande aiuola tonda, panchina davanti
    groundPath(c, x, y, base, r, [[0.15, 1.0], [0.3, 0.85], [0.7, 0.85]], 0.14, PARK_PATH);
    flowerBed(c, x, y, base, r, 0.5, 0.55, 0.16, sd);
    parts = [partTree(c, x, y, base, 0.22, 0.22, sd), partTree(c, x, y, base, 0.78, 0.24, sd + 5), bench(0.62, 0.85, true), parkLamp(0.86, 0.72)];
  } else if (V === 3) { // roseto: file di fiori, un albero e la panchina
    flowerStrip(c, x, y, base, r, 0.08, 0.12, 0.55, 0.24, sd);
    flowerStrip(c, x, y, base, r, 0.08, 0.38, 0.55, 0.5, sd + 1);
    flowerStrip(c, x, y, base, r, 0.08, 0.64, 0.55, 0.76, sd + 2);
    groundPath(c, x, y, base, r, [[0.68, 1.0], [0.68, 0.05]], 0.12, PARK_PATH);
    parts = [partTree(c, x, y, base, 0.8, 0.25, sd + 3), bench(0.84, 0.72, false), parkLamp(0.56, 0.9)];
  } else {              // giochi: sabbiera, altalena, albero, panchina
    groundPoly(c, x, y, base, r, [[0.08, 0.55], [0.62, 0.55], [0.62, 0.92], [0.08, 0.92]], '#c9a96a');
    parts = [sandbox(0.1, 0.1, 0.42, 0.42), swingSet(c, x, y, base, 0.15, 0.55, 0.72), partTree(c, x, y, base, 0.76, 0.28, sd), bench(0.82, 0.78, false), parkBin(0.9, 0.55)];
  }
  drawParts2(c, x, y, base, r, parts);
}

// ---- Parco 2x2: cinque versioni ----
function drawPark(c, ax, ay, base, r, variant = 0) {
  const V = variant % PARK_VARIANTS, sd = ax * 13 + ay * 7;
  agSet(c, ax, ay, base, r);
  groundPoly(c, ax, ay, base, r, [[0.04, 0.04], [1.96, 0.04], [1.96, 1.96], [0.04, 1.96]], PARK_GRASS);
  parkLawn(c, ax, ay, base, r, 2, 2);
  let parts;
  if (V === 0) {        // stagno con le anatre, vialetti, aiuola
    groundPath(c, ax, ay, base, r, [[0.5, 2.0], [0.62, 1.4], [0.95, 1.18], [1.55, 1.32], [2.0, 1.42]], 0.18, PARK_PATH);
    groundPath(c, ax, ay, base, r, [[0.62, 1.4], [0.42, 0.85], [0.5, 0.0]], 0.16, PARK_PATH);
    pond(c, ax, ay, base, r, 1.3, 0.62, 0.48, 0.38, sd);
    flowerBed(c, ax, ay, base, r, 1.1, 1.72, 0.17, sd);
    ducks(c, ax, ay, base, r, 1.3, 0.62, 0.48, 0.38, 2);
    parts = [partTree(c, ax, ay, base, 0.22, 0.3, sd + 1), partTree(c, ax, ay, base, 0.2, 1.05, sd + 2),
      partTree(c, ax, ay, base, 0.25, 1.75, sd + 3), partTree(c, ax, ay, base, 1.75, 1.78, sd + 4),
      bench(1.25, 1.48, true), bench(0.62, 0.75, false), parkLamp(0.78, 1.3), parkLamp(1.72, 1.5), parkBin(1.45, 1.5)];
  } else if (V === 1) { // giardino all'italiana: fontana a due vasche, viali a croce, aiuole, alberi agli angoli
    groundPath(c, ax, ay, base, r, [[1.0, 0.0], [1.0, 2.0]], 0.24, PARK_PATH);
    groundPath(c, ax, ay, base, r, [[0.0, 1.0], [2.0, 1.0]], 0.24, PARK_PATH);
    groundPoly(c, ax, ay, base, r, ellipsePts(1.0, 1.0, 0.42, 0.42, 24), PARK_PATH);
    for (const [u, v, k] of [[0.5, 0.5, 0], [1.5, 0.5, 1], [0.5, 1.5, 2], [1.5, 1.5, 3]]) flowerBed(c, ax, ay, base, r, u, v, 0.2, sd + k);
    parts = [fountainPart(c, ax, ay, base, 1.0, 1.0, 0.26, 2),
      partTree(c, ax, ay, base, 0.2, 0.2, sd + 1), partTree(c, ax, ay, base, 1.8, 0.2, sd + 2),
      partTree(c, ax, ay, base, 0.2, 1.8, sd + 3), partTree(c, ax, ay, base, 1.8, 1.8, sd + 4),
      bench(1.0, 0.56, true), bench(1.0, 1.44, true), parkLamp(0.8, 0.8), parkLamp(1.2, 1.2)];
  } else if (V === 2) { // boschetto con i tavoli da picnic
    groundPath(c, ax, ay, base, r, [[0.5, 2.0], [0.9, 1.5], [1.4, 1.32], [2.0, 1.25]], 0.16, PARK_PATH);
    parts = [picnic(1.0, 0.95), picnic(0.55, 1.45),
      partTree(c, ax, ay, base, 0.25, 0.3, sd + 1), partTree(c, ax, ay, base, 0.75, 0.24, sd + 2),
      partTree(c, ax, ay, base, 1.3, 0.3, sd + 3), partTree(c, ax, ay, base, 1.78, 0.5, sd + 4),
      partTree(c, ax, ay, base, 0.28, 0.95, sd + 5), partTree(c, ax, ay, base, 1.75, 1.72, sd + 6),
      partTree(c, ax, ay, base, 1.25, 1.8, sd + 7), parkBin(1.15, 1.1), parkLamp(0.72, 1.78)];
  } else if (V === 3) { // laghetto con il pontile di legno e la barchetta
    groundPath(c, ax, ay, base, r, [[0.0, 1.55], [1.0, 1.6], [2.0, 1.52]], 0.18, PARK_PATH);
    pond(c, ax, ay, base, r, 0.82, 0.78, 0.62, 0.5, sd);
    rowboat(c, ax, ay, base, r, 0.7, 0.7, 0.28, 0.18);
    ducks(c, ax, ay, base, r, 0.9, 0.85, 0.4, 0.3, 2);
    flowerBed(c, ax, ay, base, r, 1.25, 1.8, 0.14, sd);
    parts = [{ box: [1.15, 0.72, 1.55, 0.86], h: 1, col: { l: '#a07040', r: '#7d5530', t: '#c08a55', plain: true } },   // pontile
      partTree(c, ax, ay, base, 1.75, 0.25, sd + 1), partTree(c, ax, ay, base, 0.3, 1.78, sd + 2), partTree(c, ax, ay, base, 1.78, 1.8, sd + 3),
      bench(1.72, 1.0, false), bench(0.8, 1.38, true), parkLamp(1.2, 1.4), parkLamp(1.62, 0.68)];
  } else {              // parco giochi: sabbiera, altalena, scivolo, giostra
    groundPoly(c, ax, ay, base, r, [[0.12, 0.12], [1.88, 0.12], [1.88, 1.4], [0.12, 1.4]], '#c9a96a');   // terra battuta
    groundPath(c, ax, ay, base, r, [[0.6, 2.0], [0.6, 1.4]], 0.2, PARK_PATH);
    parts = [sandbox(0.22, 0.22, 0.72, 0.62), swingSet(c, ax, ay, base, 1.1, 1.75, 0.35), slide(c, ax, ay, base, r, 0.45, 0.95),
      carousel(c, ax, ay, base, 1.4, 1.0, 0.22),
      partTree(c, ax, ay, base, 0.25, 1.75, sd + 1), partTree(c, ax, ay, base, 1.75, 1.75, sd + 2), bench(1.1, 1.72, true), parkLamp(0.82, 1.6), parkBin(1.38, 1.72)];
  }
  drawParts2(c, ax, ay, base, r, parts);
}

// ---- Grande parco 3x3: cinque versioni ----
function drawBigPark(c, ax, ay, base, r, variant = 0) { withRotSize(3, () => drawBigPark3(c, ax, ay, base, r, variant % PARK_VARIANTS)); }
function drawBigPark3(c, ax, ay, base, r, V) {
  const sd = ax * 11 + ay * 17;
  agSet(c, ax, ay, base, r);
  groundPoly(c, ax, ay, base, r, [[0.04, 0.04], [2.96, 0.04], [2.96, 2.96], [0.04, 2.96]], PARK_GRASS);
  parkLawn(c, ax, ay, base, r, 3, 3);
  const T = (u, v, k) => partTree(c, ax, ay, base, u, v, sd + k);
  let parts;
  if (V === 0) {        // lago con l'isolotto, gazebo, giochi
    groundPath(c, ax, ay, base, r, [[1.5, 3.0], [1.5, 2.3], [2.05, 1.95], [2.35, 1.25], [2.05, 0.45], [1.25, 0.25], [0.5, 0.45]], 0.2, PARK_PATH);
    groundPath(c, ax, ay, base, r, [[1.5, 2.3], [0.75, 2.2], [0.3, 1.6], [0.3, 0.9], [0.5, 0.45]], 0.2, PARK_PATH);
    groundPath(c, ax, ay, base, r, [[2.05, 1.95], [2.3, 2.3]], 0.18, PARK_PATH);
    pond(c, ax, ay, base, r, 1.2, 1.2, 0.7, 0.55, sd);
    groundPoly(c, ax, ay, base, r, ellipsePts(1.0, 1.08, 0.17, 0.15, 16, 0.08), '#c9b98e');
    groundPoly(c, ax, ay, base, r, ellipsePts(1.0, 1.08, 0.13, 0.11, 16, 0.08), '#5aa845');
    flowerBed(c, ax, ay, base, r, 0.95, 2.6, 0.2, sd); flowerBed(c, ax, ay, base, r, 2.72, 1.98, 0.12, sd + 1);   // prima un'aiuola stava sotto il gazebo
    groundPoly(c, ax, ay, base, r, [[2.25, 0.62], [2.85, 0.62], [2.85, 1.0], [2.25, 1.0]], '#c9a96a');
    ducks(c, ax, ay, base, r, 1.35, 1.35, 0.5, 0.35, 3);
    parts = [gazebo(c, ax, ay, 2.0, 2.0, 0.6), sandbox(2.3, 0.66, 2.55, 0.94), swingSet(c, ax, ay, base, 2.6, 2.86, 0.8),
      T(1.0, 1.06, 9), T(0.25, 0.22, 1), T(0.22, 2.55, 2), T(0.58, 2.78, 3), T(2.75, 1.5, 4), T(2.75, 0.22, 5), T(1.9, 0.2, 6),
      bench(1.72, 2.62, false), bench(2.42, 1.62, false), bench(0.55, 1.7, false), bench(1.25, 0.52, true),
      parkLamp(1.72, 2.25), parkLamp(0.52, 2.05), parkLamp(2.25, 0.8), parkBin(1.72, 2.82)];
  } else if (V === 1) { // giardino all'italiana: grande fontana, siepi geometriche, statue, cipressi
    groundPath(c, ax, ay, base, r, [[1.5, 0.0], [1.5, 3.0]], 0.3, PARK_PATH);
    groundPath(c, ax, ay, base, r, [[0.0, 1.5], [3.0, 1.5]], 0.3, PARK_PATH);
    groundPoly(c, ax, ay, base, r, ellipsePts(1.5, 1.5, 0.62, 0.62, 28), PARK_PATH);
    for (const [u, v, k] of [[0.85, 0.85, 0], [2.15, 0.85, 1], [0.85, 2.15, 2], [2.15, 2.15, 3]]) flowerBed(c, ax, ay, base, r, u, v, 0.24, sd + k);
    parts = [fountainPart(c, ax, ay, base, 1.5, 1.5, 0.4, 2),
      hedge(0.35, 0.35, 1.0, 0.5), hedge(0.35, 0.5, 0.5, 1.0), hedge(2.0, 0.35, 2.65, 0.5), hedge(2.5, 0.5, 2.65, 1.0),
      hedge(0.35, 2.5, 1.0, 2.65), hedge(0.35, 2.0, 0.5, 2.5), hedge(2.0, 2.5, 2.65, 2.65), hedge(2.5, 2.0, 2.65, 2.5),
      statue(c, ax, ay, 1.5, 0.3), statue(c, ax, ay, 2.7, 1.5),
      T(0.15, 0.15, 1), T(2.85, 0.15, 2), T(0.15, 2.85, 3), T(2.85, 2.85, 4),
      bench(1.5, 0.98, true), bench(1.5, 2.02, true), bench(0.98, 1.5, false), bench(2.02, 1.5, false),
      ...[[1.2, 2.6], [1.8, 0.4], [0.4, 1.8], [2.6, 1.2]].map(([u, v]) => parkLamp(u, v))];
  } else if (V === 2) { // parco nel bosco: tanti alberi, sentiero, laghetto, picnic
    groundPath(c, ax, ay, base, r, [[1.5, 3.0], [1.3, 2.3], [0.8, 1.8], [0.9, 1.3], [1.6, 1.2], [2.2, 1.5], [3.0, 1.6]], 0.18, '#c9b48a');
    pond(c, ax, ay, base, r, 2.2, 0.75, 0.45, 0.36, sd);
    ducks(c, ax, ay, base, r, 2.2, 0.75, 0.3, 0.22, 2);
    parts = [picnic(1.3, 0.85), picnic(1.95, 2.15),
      T(0.3, 0.3, 1), T(0.85, 0.3, 2), T(1.5, 0.3, 3), T(0.3, 1.0, 4), T(0.35, 2.4, 5), T(0.35, 1.75, 6),
      T(2.7, 2.6, 7), T(2.25, 2.75, 8), T(2.75, 2.05, 9), T(0.95, 2.75, 10), T(2.75, 0.22, 11), T(1.3, 1.9, 12),
      bench(1.6, 1.45, true), bench(2.6, 1.32, true), parkLamp(1.15, 2.05), parkLamp(2.05, 1.62), parkBin(1.9, 1.45)];
  } else if (V === 3) { // lago con il ponticello di legno e la rimessa delle barche
    groundPath(c, ax, ay, base, r, [[0.0, 2.42], [3.0, 2.45]], 0.2, PARK_PATH);
    groundPath(c, ax, ay, base, r, [[1.5, 2.45], [1.5, 1.95]], 0.18, PARK_PATH);
    groundPath(c, ax, ay, base, r, [[1.5, 0.45], [1.5, 0.0]], 0.18, PARK_PATH);
    pond(c, ax, ay, base, r, 1.55, 1.2, 1.05, 0.68, sd);
    rowboat(c, ax, ay, base, r, 2.1, 1.25, 0.3, 0.22);
    ducks(c, ax, ay, base, r, 0.95, 1.3, 0.3, 0.25, 3);
    const wood = { l: '#a07040', r: '#7d5530', t: '#c08a55', plain: true };
    parts = [
      { group: [   // ponticello con le ringhiere
        { box: [1.4, 0.45, 1.6, 1.95], h: 1.2, col: wood },
        { box: [1.4, 0.45, 1.42, 1.95], h: 2.2, z: 1.2, col: wood }, { box: [1.58, 0.45, 1.6, 1.95], h: 2.2, z: 1.2, col: wood },
      ] },
      hut(0.12, 0.25, 0.55, 0.65, 7, { l: '#b8875a', r: '#94683f', t: '#a07040' }, ['#7a3a2a', '#9c4a36'],
        [{ face: '+u', a: 0.32, b: 0.55, z1: 5, color: '#4a3a2a' }, { face: '+v', a: 0.22, b: 0.36, z0: 3, z1: 5.5, color: '#9fd3e8' }, { face: '-v', a: 0.22, b: 0.36, z0: 3, z1: 5.5, color: '#9fd3e8' }]),
      { box: [0.55, 0.38, 0.85, 0.52], h: 1, col: wood },   // pontile della rimessa
      T(2.75, 0.25, 1), T(2.78, 2.75, 2), T(0.25, 2.75, 3), T(2.1, 2.78, 4), T(0.3, 1.9, 5),
      bench(0.9, 2.66, true), bench(2.3, 2.2, true), parkLamp(1.3, 2.25), parkLamp(1.68, 1.95), parkBin(2.6, 2.25)];
  } else {              // parco sportivo: campo da calcio, tribuna, chiosco
    groundPoly(c, ax, ay, base, r, [[0.18, 0.18], [2.0, 0.18], [2.0, 1.6], [0.18, 1.6]], '#4f9a44');
    for (let k = 0; k < 6; k++) { const u0 = 0.18 + k * (1.82 / 6); if (k % 2) groundPoly(c, ax, ay, base, r, [[u0, 0.18], [u0 + 1.82 / 6, 0.18], [u0 + 1.82 / 6, 1.6], [u0, 1.6]], '#5aa84e'); }
    groundLine(c, ax, ay, base, r, [[0.26, 0.26], [1.92, 0.26], [1.92, 1.52], [0.26, 1.52]], '#f2f2f2', 0.7, true);
    groundLine(c, ax, ay, base, r, [[1.09, 0.26], [1.09, 1.52]], '#f2f2f2', 0.7);
    groundLine(c, ax, ay, base, r, ellipsePts(1.09, 0.89, 0.2, 0.2, 18), '#f2f2f2', 0.7, true);
    groundLine(c, ax, ay, base, r, [[0.26, 0.6], [0.5, 0.6], [0.5, 1.18], [0.26, 1.18]], '#f2f2f2', 0.6);
    groundLine(c, ax, ay, base, r, [[1.92, 0.6], [1.68, 0.6], [1.68, 1.18], [1.92, 1.18]], '#f2f2f2', 0.6);
    groundPath(c, ax, ay, base, r, [[2.25, 3.0], [2.25, 1.0], [2.5, 0.9]], 0.2, PARK_PATH);
    const W = { l: '#f8f6f0', r: '#dcd8cc', t: '#ffffff', plain: true };
    const goal = u => ({ group: [
      { box: [u, 0.74, u + 0.03, 0.77], h: 4, col: W }, { box: [u, 1.01, u + 0.03, 1.04], h: 4, col: W },
      { box: [u, 0.74, u + 0.03, 1.04], h: 0.6, z: 4, col: W },
    ] });
    parts = [goal(0.24), goal(1.91),
      { box: [0.4, 1.8, 1.8, 1.95], h: 2, col: { l: '#9aa3ad', r: '#7d858f', t: '#3f6fd9', plain: true } },   // tribuna: gradino davanti
      { box: [0.4, 1.68, 1.8, 1.8], h: 4, col: { l: '#9aa3ad', r: '#7d858f', t: '#e0453a', plain: true } },   // gradino dietro
      hut(2.35, 0.3, 2.8, 0.7, 6, { l: '#f4d36b', r: '#d8b24a', t: '#c9a43e' }, ['#b8362d', '#e0453a'],
        [{ face: '-u', a: 0.38, b: 0.62, z0: 2, z1: 5, color: '#9fd3e8' }, { face: '+u', a: 0.38, b: 0.62, z0: 2, z1: 5, color: '#9fd3e8' }, { face: '+v', a: 2.45, b: 2.7, z1: 4.5, color: '#4a3a2a' }, { face: '-v', a: 2.45, b: 2.7, z0: 2, z1: 5, color: '#9fd3e8' }]),
      T(2.75, 1.5, 1), T(2.75, 2.75, 2), T(0.3, 2.6, 3), T(1.35, 2.7, 4), T(2.72, 0.95, 5),
      bench(2.45, 2.2, false), bench(0.9, 2.25, true), parkLamp(2.1, 1.7), parkLamp(2.1, 2.7), parkBin(2.42, 0.86)];
  }
  drawParts2(c, ax, ay, base, r, parts);
}

// ---------- Case scelte dal giocatore (richiesta dell'utente del 30/11) ----------
// Casa media = villetta all'americana con il giardino (si vive meglio: HOUSE_COMFORT in houseHappiness);
// condominio = palazzo 2x2 di sei piani con il cortile davanti (kind 'apartments', isHome).
const AMERICAN_STYLES = [
  { l: '#f4efe2', r: '#d6cfbd', roof: '#4f5660', back: '#3d434b', trim: '#ffffff', door: '#8b2f2f' },
  { l: '#cfe0ea', r: '#aec3d0', roof: '#5a4a42', back: '#463a34', trim: '#ffffff', door: '#2f5f8b' },
  { l: '#f1e3b9', r: '#d4c494', roof: '#6b3f35', back: '#55322a', trim: '#ffffff', door: '#2f6b4a' },
];
function drawAmericanHouse(c, x, y, base, variant, r) { withRotSize(1, () => drawAmericanHouse1(c, x, y, base, variant || 0, (r || 0) & 3)); }
function drawAmericanHouse1(c, x, y, base, variant, r) {
  const s = AMERICAN_STYLES[variant % AMERICAN_STYLES.length], sd = x * 7 + y * 13;
  const wall = { l: s.l, r: s.r, t: s.roof }, white = { l: '#fbfbf8', r: '#e2e2dc', t: '#ffffff', plain: true };
  const glass = '#9fd3e8';
  groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#72c05c');   // prato
  groundRect(c, x, y, base, [0.7, 0.56, 0.94, 1.0], r, '#cfcac0');                                     // vialetto del garage
  groundPath(c, x, y, base, r, [[0.38, 1.0], [0.38, 0.76]], 0.1, '#d9d2c2');                            // vialetto alla porta
  flowerBed(c, x, y, base, r, 0.08, 0.7, 0.06, sd);
  const W = (face, list, z0, z1) => winRow(face, list, z0, z1, 0.1, glass);
  drawParts2(c, x, y, base, r, [
    { box: [0.1, 0.14, 0.64, 0.6], h: 20, col: wall, roof: { rh: 8, back: s.back, roof: s.roof, gable: s.l }, doors: [
      { face: '+v', a: 0.33, b: 0.43, z1: 8, color: s.door },
      ...W('+v', [0.16, 0.5], 2.5, 7.5), ...W('+v', [0.16, 0.33, 0.5], 12, 17),
      ...W('-v', [0.18, 0.36, 0.5], 2.5, 7.5), ...W('-v', [0.18, 0.36, 0.5], 12, 17),
      ...W('+u', [0.22, 0.4], 2.5, 7.5), ...W('+u', [0.22, 0.4], 12, 17),
      ...W('-u', [0.22, 0.4], 2.5, 7.5), ...W('-u', [0.22, 0.4], 12, 17),
    ] },
    { box: [0.45, 0.22, 0.52, 0.29], h: 7, z: 24, col: { l: '#9c5b45', r: '#7d4637', t: '#5a3a30', plain: true } },   // comignolo
    { group: [   // portico con le colonne bianche
      { box: [0.1, 0.6, 0.64, 0.76], h: 1.2, col: white },
      { box: [0.12, 0.72, 0.15, 0.75], h: 8, z: 1.2, col: white },
      { box: [0.59, 0.72, 0.62, 0.75], h: 8, z: 1.2, col: white },
      { box: [0.1, 0.6, 0.64, 0.77], h: 1.4, z: 9.2, col: { l: s.roof, r: s.back, t: s.roof, plain: true } },
    ] },
    { box: [0.68, 0.18, 0.95, 0.56], h: 11, col: wall, roof: { rh: 5, back: s.back, roof: s.roof, gable: s.l }, doors: [   // garage
      { face: '+v', a: 0.71, b: 0.92, z1: 8, color: '#f2f2ee' },
      ...W('-v', [0.76], 3, 7), ...W('+u', [0.3], 3, 7), ...W('-u', [0.3], 3, 7),
    ] },
    // staccionata bianca sul davanti, con i passaggi per il vialetto e il garage
    { box: [0.03, 0.95, 0.31, 0.97], h: 2.4, col: white }, { box: [0.46, 0.95, 0.68, 0.97], h: 2.4, col: white },
    { box: [0.03, 0.05, 0.05, 0.95], h: 2.4, col: white },
    { box: [0.6, 0.88, 0.63, 0.91], h: 4, col: { l: '#3a5a8a', r: '#2c466c', t: '#4a6aa0', plain: true } },   // cassetta delle lettere
    partTree(c, x, y, base, 0.18, 0.84, sd),
  ]);
}

const CONDO_STYLES = [
  { l: '#e9dcc4', r: '#cbbb9d', t: '#8d8579', band: '#b5634a', bal: '#f3efe6' },
  { l: '#d8dde3', r: '#b5bdc6', t: '#7c8288', band: '#3f6fa0', bal: '#f0f3f6' },
  { l: '#e2c7bb', r: '#c3a497', t: '#7f7a80', band: '#5c8a5a', bal: '#f6efe9' },
];
const CONDO_FLOORS = 6;
function condoHeightPx() { return CONDO_FLOORS * APT_FLOOR + 4; }
function drawCondo(c, ax, ay, base, r, variant) {
  const s = CONDO_STYLES[(variant || 0) % CONDO_STYLES.length], H = condoHeightPx(), glass = '#9fd3e8';
  groundRect(c, ax, ay, base, [0.04, 0.04, 1.96, 1.96], r, '#5ead49');            // prato
  groundRect(c, ax, ay, base, [0.2, 1.3, 1.8, 1.96], r, '#d3cdc1');               // cortile e parcheggio
  groundRect(c, ax, ay, base, [0.88, 1.24, 1.12, 2.0], r, '#e4ded0');             // vialetto al portone
  if (DETAIL) for (const u of [0.25, 0.47, 0.69, 1.31, 1.53, 1.75]) groundLine(c, ax, ay, base, r, [[u, 1.62], [u, 1.94]], '#ffffff', 0.6);   // posti auto
  const doors = [];
  const cols = [0.22, 0.42, 0.62, 1.26, 1.46, 1.66];
  for (let f = 0; f < CONDO_FLOORS; f++) {
    const z0 = 4 + f * APT_FLOOR + 1.5, z1 = z0 + 4.5;
    for (const face of ['+v', '-v']) doors.push(...winRow(face, cols.filter(a => !(f === 0 && face === '+v' && a > 0.8 && a < 1.2)), z0, z1, 0.12, glass));
    for (const face of ['+u', '-u']) doors.push(...winRow(face, [0.3, 0.6, 0.9], z0, z1, 0.12, glass));
    if (f > 0) doors.push({ face: '+v', a: 0.18, b: 0.78, z0: z0 - 2, z1: z0 - 0.8, color: s.bal }, { face: '+v', a: 1.22, b: 1.82, z0: z0 - 2, z1: z0 - 0.8, color: s.bal });   // balconi
  }
  doors.push({ face: '+v', a: 0.12, b: 1.88, z0: 0, z1: 3, color: s.band }, { face: '+u', a: 0.12, b: 1.18, z0: 0, z1: 3, color: s.band },
    { face: '-v', a: 0.12, b: 1.88, z0: 0, z1: 3, color: s.band }, { face: '-u', a: 0.12, b: 1.18, z0: 0, z1: 3, color: s.band });
  doors.push({ face: '+v', a: 0.92, b: 1.08, z1: 8, color: '#5a3a22' });          // portone
  drawParts2(c, ax, ay, base, r, [
    { box: [0.12, 0.12, 1.88, 1.18], h: H, col: { l: s.l, r: s.r, t: s.t }, doors },
    { box: [0.84, 1.18, 1.16, 1.34], h: 1.2, z: 8.5, col: { l: s.band, r: shadeC(s.band, -0.2), t: shadeC(s.band, 0.15), plain: true } },   // pensilina
    { box: [0.3, 0.3, 0.62, 0.62], h: 6, z: H, col: { l: s.l, r: s.r, t: s.t } },                     // locale scale sul tetto
    { box: [1.3, 0.4, 1.52, 0.62], h: 5, z: H, col: { l: '#b8b8c0', r: '#9a9aa2', t: '#d0d0d8', plain: true } },   // cassone dell'acqua
    hedge(0.06, 1.24, 0.06 + 0.06, 1.96), hedge(1.88, 1.24, 1.94, 1.96),
    partTree(c, ax, ay, base, 0.3, 1.4, ax * 7 + ay), partTree(c, ax, ay, base, 1.7, 1.4, ax * 5 + ay * 3),
    bench(0.62, 1.4, true),
  ]);
}

// ---------- Aspetti delle case (approvati dall'utente il 30/11, proposta 2) ----------
// case del centro 1x1 (aspetti 1-4, lo 0 è la casetta di sempre), case medie 2x2, condomini 3x3 popolari e di lusso
const HG = '#9fd3e8';
const HW = (face, list, z0, z1, w = 0.1, win = {}) => winRow(face, list, z0, z1, w, HG).map(d => Object.assign(d, { win }));   // finestre delle case: telaio, croce, davanzale (drawHouseWindow)
const HWS = (face, list, z0, z1, w, shutter, extra) => HW(face, list, z0, z1, w, Object.assign({ shutter }, extra));   // con le persiane
const hflat = (l, r, t) => ({ l, r, t: t || l, plain: true });
// finestre sul retro e sui fianchi (la facciata davanti '+v' ha le sue: prima si aggiungevano anche lì e sembravano doppie)
const hFaces = (list, z0, z1, w, fv, fu) => [...HW('-v', fv || list, z0, z1, w), ...HW('+u', fu || list, z0, z1, w), ...HW('-u', fu || list, z0, z1, w)];
const hLawn = (c, x, y, base, r, S, col) => groundPoly(c, x, y, base, r, [[0.02, 0.02], [S - 0.02, 0.02], [S - 0.02, S - 0.02], [0.02, S - 0.02]], col || '#72c05c');
// toglie le finestre che finiscono sotto una porta (stessa faccia, si sovrappongono): prima porta e finestra erano una sopra l'altra
const clearDoors = list => { const ds = list.filter(d => d.door); return list.filter(w => w.door || !ds.some(d => d.face === w.face && Math.min(d.b, w.b) - Math.max(d.a, w.a) > 0.005 && Math.min(d.z1, w.z1 ?? 99) - Math.max(d.z0 || 0, w.z0 || 0) > 0.5)); };
const hWalk = (c, x, y, base, r) => { groundPoly(c, x, y, base, r, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98]], '#cfc8ba'); };

// Dettagli delle case (08/12, richiesta dell'utente "ora per le case"): porte vere (drawHouseDoor), condizionatori,
// parabole, pluviali, edera e ringhiere dipinti sulle facce (campo `paint` di drawDoor), oggetti del giardino
const hDoor = (face, a, b, z1, color, extra) => Object.assign({ face, a, b, z1, color, door: true }, extra);
const hAC = (face, a, z) => ({ face, a, b: a + 0.09, z0: z, z1: z + 3.4, color: '#dcdfe2', paint(c, P, q) {
  sbFill(c, q, '#dcdfe2'); for (let k = 0; k < 4; k++) aline(c, q[k], q[(k + 1) % 4], '#7d838b', 0.8, 0.5);
  const m = P(0.36, 0.5); c.strokeStyle = '#6e747c'; c.lineWidth = 0.5; c.beginPath(); c.arc(m[0], m[1], 1.1, 0, Math.PI * 2); c.stroke();
  for (let z = 0.25; z < 0.9; z += 0.2) aline(c, P(0.65, z), P(0.92, z), '#8a9098', 0.8, 0.4);
} });
const hDish = (face, a, z) => ({ face, a, b: a + 0.06, z0: z, z1: z + 3, color: 'rgba(0,0,0,0)', paint(c, P) {
  const m = P(0.5, 0.55); aline(c, P(0.5, 0.1), m, '#5a5f67', 1, 0.5);
  c.fillStyle = '#e6e8ea'; c.beginPath(); c.ellipse(m[0], m[1] - 0.6, 1.4, 1.8, -0.4, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#9aa0a8'; c.lineWidth = 0.4; c.stroke(); c.fillStyle = '#5a5f67'; c.fillRect(m[0] + 0.8, m[1] - 0.8, 0.7, 0.7);
} });
const hPipe = (face, a, z1) => ({ face, a, b: a + 0.022, z0: 0, z1, color: '#8a9098' });
const hIvy = (face, a, b, z1) => ({ face, a, b, z0: 0, z1, over: true, color: 'rgba(0,0,0,0)', paint(c, P) {
  for (let i = 0; i < 70; i++) {   // foglie piccole, più fitte in basso e verso il centro
    const fa = 0.5 + (Math.abs(Math.sin(i * 12.9898 + a * 7)) % 1 - 0.5) * (1.1 - (Math.abs(Math.sin(i * 78.233 + b)) % 1) * 0.6), fz = Math.pow(Math.abs(Math.sin(i * 78.233 + b)) % 1, 1.6);
    const p = P(Math.max(0, Math.min(1, fa)), fz); c.fillStyle = ['#3f7f36', '#4f9a40', '#2f6a2c', '#62ad4c', '#356f30'][i % 5]; c.fillRect(p[0] - 0.5, p[1] - 0.4, 1, 0.8);
  }
} });
const hRail = (face, a, b, z0, h = 2.4, col = '#2b2b30') => ({ face, a, b, z0, z1: z0 + h, over: true, color: 'rgba(0,0,0,0)', paint(c, P) {
  aline(c, P(0, 1), P(1, 1), col, 1, 0.7); aline(c, P(0, 0.05), P(1, 0.05), col, 1, 0.5);
  const n = Math.max(3, Math.round(Math.hypot(P(1, 0)[0] - P(0, 0)[0], P(1, 0)[1] - P(0, 0)[1]) / 1.4));
  for (let k = 0; k <= n; k++) aline(c, P(k / n, 0.05), P(k / n, 1), col, 0.8, 0.35);
} });
const hGlassRail = (face, a, b, z0, h = 2.6) => ({ face, a, b, z0, z1: z0 + h, over: true, color: 'rgba(200,230,245,0.35)', paint(c, P, q) {
  sbFill(c, q, 'rgba(200,230,245,0.35)'); aline(c, P(0, 1), P(1, 1), '#e8ecef', 1, 0.7);
} });
// bidoni della spazzatura (verde, blu, giallo) e una bici appoggiata
const hBins = (u, v, alongU) => ({ group: [0, 1, 2].map(k => { const o = (k - 1) * 0.07, cu = alongU ? u + o : u, cv = alongU ? v : v + o;
  return { box: [cu - 0.03, cv - 0.03, cu + 0.03, cv + 0.03], h: 3.6, col: hflat(['#3f7f4a', '#3f6fa0', '#d9b030'][k], shadeC(['#3f7f4a', '#3f6fa0', '#d9b030'][k], -0.2), shadeC(['#3f7f4a', '#3f6fa0', '#d9b030'][k], 0.15)) }; }) });
const hBBQ = (u, v) => ({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 4, draw() {
  const p = agP(u, v, 0), t = agP(u, v, 3.2), c = R_C;
  for (const dx of [-1, 1]) aline(c, [p[0] + dx, p[1]], [t[0] + dx * 0.6, t[1]], '#2b2b30', 1, 0.5);
  c.fillStyle = '#2b2b30'; c.beginPath(); c.ellipse(t[0], t[1], 1.8, 0.9, 0, 0, Math.PI); c.fill(); c.fillStyle = '#4a4f57'; c.beginPath(); c.ellipse(t[0], t[1] - 0.2, 1.8, 0.8, 0, Math.PI, Math.PI * 2); c.fill();
} });
// Scala antincendio sulla facciata (09/12, l'utente: "ha delle linee nere"): a ogni piano un ballatoio di grigliato
// grigio scuro con il bordo chiaro e la ringhiera a sbarre, e tra un ballatoio e l'altro una rampa in diagonale con i
// gradini e il corrimano, una volta verso destra e una verso sinistra. Piani ogni 9 px da 4.5 (come le palazzine).
const hFireEscape = (face, a, b, floors) => ({ face, a, b, z0: 3, z1: floors * 9 + 1, over: true, color: 'rgba(0,0,0,0)', paint(c, P) {
  const Z0 = 3, Z1 = floors * 9 + 1, fz = z => (z - Z0) / (Z1 - Z0), iron = '#3a3f46', hi = '#7a818a';
  for (let f = 1; f < floors; f++) {
    const z = 4.5 + f * 9 - 1.2;                                                  // ballatoio sotto le finestre del piano
    sbFill(c, [P(0, fz(z - 0.8)), P(1, fz(z - 0.8)), P(1, fz(z)), P(0, fz(z))], iron);
    aline(c, P(0, fz(z)), P(1, fz(z)), hi, 1, 0.5);
    aline(c, P(0, fz(z + 3)), P(1, fz(z + 3)), iron, 1, 0.55);                   // corrimano
    for (let k = 0; k <= 8; k++) aline(c, P(k / 8, fz(z)), P(k / 8, fz(z + 3)), iron, 0.75, 0.3);
    if (f < floors - 1) {                                                         // rampa fino al ballatoio di sopra
      const zA = z, zB = z + 9, L = f % 2 ? 0.12 : 0.88, R = f % 2 ? 0.88 : 0.12;
      aline(c, P(L, fz(zA)), P(R, fz(zB - 0.8)), iron, 1, 0.9);
      aline(c, P(L, fz(zA + 3)), P(R, fz(zB + 2.2)), iron, 0.9, 0.4);
      for (let k = 1; k < 7; k++) { const t = k / 7, u = L + (R - L) * t, zz = zA + (zB - 0.8 - zA) * t; aline(c, P(u - 0.03, fz(zz)), P(u + 0.03, fz(zz)), hi, 0.9, 0.45); }
    }
  }
  aline(c, P(0.03, fz(4.5 + 9 - 2)), P(0.03, fz(Z0 + 1)), iron, 0.8, 0.45);       // scaletta corta fino in basso
  aline(c, P(0.09, fz(4.5 + 9 - 2)), P(0.09, fz(Z0 + 1)), iron, 0.8, 0.45);
  for (let z = Z0 + 1.5; z < 4.5 + 9 - 2; z += 1.4) aline(c, P(0.03, fz(z)), P(0.09, fz(z)), iron, 0.8, 0.35);
} });
// Canestro da basket in fondo al campetto (09/12, l'utente: "mancano i canestri"): palo grigio fuori dal campo,
// braccio, tabellone bianco col riquadro rosso girato verso il campo (dir +1 = il campo sta verso +u), ferro arancione
// con la retina bianca. Un pezzo `draw` solo, disegnato nell'ordine giusto secondo da che parte si guarda.
const hHoop = (u, v, dir) => ({ box: [Math.min(u, u + dir * 0.14) - 0.03, v - 0.1, Math.max(u, u + dir * 0.14) + 0.03, v + 0.1], h: 15, draw() {
  const c = R_C, P = agP, bu = u + dir * 0.08, ru = u + dir * 0.135;
  const pole = () => { oilPrism(u - 0.015, v - 0.015, u + 0.015, v + 0.015, 0, 12, '#5a6068'); oilPrism(Math.min(u, bu), v - 0.012, Math.max(u, bu), v + 0.012, 11, 12, '#5a6068'); };
  const board = () => { oilPrism(bu - 0.008, v - 0.09, bu + 0.008, v + 0.09, 9.5, 14.5, '#f4f6f8');
    if (!DETAIL) return; const q = [P(bu + dir * 0.009, v - 0.035, 10.3), P(bu + dir * 0.009, v + 0.035, 10.3), P(bu + dir * 0.009, v + 0.035, 12.3), P(bu + dir * 0.009, v - 0.035, 12.3)];
    for (let i = 0; i < 4; i++) aline(c, q[i], q[(i + 1) % 4], '#e04a3a', 1, 0.6); };
  const rim = () => { const m = P(ru, v, 10.4), e = P(ru + 0.05, v, 10.4), f = P(ru, v + 0.05, 10.4);
    const rx = Math.hypot(e[0] - m[0], e[1] - m[1]) + Math.hypot(f[0] - m[0], f[1] - m[1]);
    if (DETAIL) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, x = m[0] + Math.cos(a) * rx * 0.7, y = m[1] + Math.sin(a) * rx * 0.25; aline(c, [x, y], [m[0] + Math.cos(a) * rx * 0.4, m[1] + 3.2], '#ffffff', 0.8, 0.4); }
    c.strokeStyle = '#f07a2a'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(m[0], m[1], rx * 0.7, rx * 0.28, 0, 0, Math.PI * 2); c.stroke(); };
  const near = P(u + dir, v, 0)[1] > P(u, v, 0)[1];   // il campo sta verso chi guarda: prima il palo, poi tabellone e ferro
  if (near) { pole(); board(); rim(); } else { rim(); board(); pole(); }
} });
// Giardino pensile sulle terrazze (09/12, l'utente: i cubi verdi "bruttini", poi "non si capisce cosa c'è sui
// terrazzi"): pavimento di doghe chiare, fioriera lunga contro il muro con alberelli e cespugli fioriti, e cose
// grandi e riconoscibili: kind 0 = tavolo da pranzo con 4 sedie e ombrellone a spicchi + due lettini con il
// cuscino blu; kind 1 = vasca idromassaggio con l'acqua azzurra + lettini + vasi. Prismi `oilPrism` (solo le facce
// che si vedono) ordinati dal più lontano al più vicino guardando dove cadono sullo schermo.
const hRoofGarden = (u0, v0, u1, v1, z, kind = 0, rails = [], box = [u0, v0, u1, v1]) => ({ box, h: 14, z, draw() {
  if (!DETAIL) return; const c = R_C, P = agP;
  sbFill(c, [P(u0 + 0.04, v0 + 0.03, z), P(u1 - 0.04, v0 + 0.03, z), P(u1 - 0.04, v1 - 0.03, z), P(u0 + 0.04, v1 - 0.03, z)], '#d8b98a');   // doghe
  for (let u = u0 + 0.1; u < u1 - 0.05; u += 0.07) aline(c, P(u, v0 + 0.03, z), P(u, v1 - 0.03, z), '#a8865a', 0.6, 0.4);
  const items = [], add = (u, v, fn) => items.push({ y: P(u, v, z)[1], fn });
  const tree = (u, v) => add(u, v, () => {                                          // alberello nella fioriera
    const b = P(u, v, z + 3), t = P(u, v, z + 9); aline(c, b, t, '#6b4424', 1, 1);
    c.fillStyle = 'rgba(20,50,20,0.25)'; c.beginPath(); c.ellipse(t[0] + 1, t[1] + 1, 4.2, 3.4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3a7f30'; c.beginPath(); c.ellipse(t[0], t[1] - 1.5, 4, 3.6, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5aa844'; c.beginPath(); c.ellipse(t[0] - 1, t[1] - 2.6, 2.4, 2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#7cc65c'; c.fillRect(t[0] - 2, t[1] - 3.8, 1.2, 1); });
  const bush = (u, v, k) => add(u, v, () => { const p = P(u, v, z + 3);
    c.fillStyle = '#2f7a34'; c.beginPath(); c.ellipse(p[0], p[1] - 1.4, 2.8, 2.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#4f9a40'; c.beginPath(); c.ellipse(p[0] - 0.6, p[1] - 2.2, 1.6, 1.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = ['#f06a8a', '#f4d34a', '#ffffff', '#c86ae0'][k % 4]; for (const [dx, dy] of [[0.8, -2], [-1.4, -1.2], [1.6, -0.6]]) c.fillRect(p[0] + dx, p[1] + dy, 1, 1); });
  // fioriera lunga contro il muro: sempre per prima (sta dietro a tutto; ordinata col suo centro finiva sopra l'ombrellone)
  oilPrism(u0 + 0.05, v0 + 0.03, u1 - 0.05, v0 + 0.12, z, z + 3, '#8a5a32', '#5a4026');
  // parapetto di vetro sui bordi della terrazza, a pezzetti ordinati con il resto (prima era dipinto sul muro sotto e
  // le cose della terrazza ci passavano sopra)
  for (const [ua, va, ub, vb] of rails) { const n = Math.max(1, Math.round(Math.hypot(ub - ua, vb - va) / 0.1));
    for (let i = 0; i < n; i++) { const a = [ua + (ub - ua) * i / n, va + (vb - va) * i / n], b = [ua + (ub - ua) * (i + 1) / n, va + (vb - va) * (i + 1) / n];
      add((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, () => { const q = [P(a[0], a[1], z), P(b[0], b[1], z), P(b[0], b[1], z + 2.6), P(a[0], a[1], z + 2.6)];
        sbFill(c, q, 'rgba(190,225,245,0.38)'); aline(c, q[3], q[2], '#eef2f5', 1, 0.8); if (i === 0 || i === n - 1) aline(c, i ? q[1] : q[0], i ? q[2] : q[3], '#dfe5ea', 1, 0.6); }); } }
  let k = 0; for (let u = u0 + 0.12; u < u1 - 0.08; u += 0.16, k++) (k % 3 === 1 ? tree : bush)(u, v0 + 0.075, k);
  const lounger = (u, v) => add(u + 0.05, v + 0.1, () => {                        // lettino lungo v, schienale verso il muro
    oilPrism(u, v, u + 0.1, v + 0.22, z, z + 1.6, '#f4f2ec');
    oilPrism(u + 0.01, v + 0.05, u + 0.09, v + 0.21, z + 1.6, z + 2.2, '#3f78b8');
    sbFill(c, [P(u + 0.01, v + 0.01, z + 1.6), P(u + 0.09, v + 0.01, z + 1.6), P(u + 0.09, v + 0.05, z + 3.4), P(u + 0.01, v + 0.05, z + 3.4)], '#5a8ec8'); });   // schienale basso e inclinato
  const umbrella = (u, v, h) => add(u, v + 0.001, () => {                         // ombrellone a spicchi bianchi e rossi
    const pole = P(u, v, z), top = P(u, v, z + h); aline(c, pole, top, '#e8ecef', 1, 0.8);
    for (let i = 0; i < 8; i++) { const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2;
      sbFill(c, [[top[0], top[1] - 2.2], [top[0] + Math.cos(a0) * 7.5, top[1] + Math.sin(a0) * 3.3], [top[0] + Math.cos(a1) * 7.5, top[1] + Math.sin(a1) * 3.3]], i % 2 ? '#f4f2ec' : '#e04a3a'); }
    c.fillStyle = '#e8ecef'; c.fillRect(top[0] - 0.6, top[1] - 3, 1.2, 1); });
  const m = (u0 + u1) / 2, vm = (v0 + v1) / 2 + 0.04;
  if (kind === 0) {
    const tu = u0 + (u1 - u0) * 0.32;
    add(tu, vm, () => { oilPrism(tu - 0.01, vm - 0.01, tu + 0.01, vm + 0.01, z, z + 2.6, '#3a3a40'); oilPrism(tu - 0.09, vm - 0.07, tu + 0.09, vm + 0.07, z + 2.6, z + 3.2, '#7a5230', '#9a6a40'); });
    for (const [du, dv] of [[-0.14, 0], [0.14, 0], [0, -0.12], [0, 0.12]]) add(tu + du, vm + dv, () => oilPrism(tu + du - 0.03, vm + dv - 0.03, tu + du + 0.03, vm + dv + 0.03, z, z + 2, '#f4f2ec'));
    umbrella(tu, vm, 9);
    lounger(u1 - 0.36, v0 + 0.16); lounger(u1 - 0.2, v0 + 0.16);
  } else {
    const ju = u0 + (u1 - u0) * 0.35, jw = 0.16;
    add(ju, vm, () => { oilPrism(ju - jw, vm - jw * 0.9, ju + jw, vm + jw * 0.9, z, z + 3, '#f4f2ec', '#f4f2ec');
      const w = [P(ju - jw + 0.03, vm - jw * 0.9 + 0.03, z + 3), P(ju + jw - 0.03, vm - jw * 0.9 + 0.03, z + 3), P(ju + jw - 0.03, vm + jw * 0.9 - 0.03, z + 3), P(ju - jw + 0.03, vm + jw * 0.9 - 0.03, z + 3)];
      sbFill(c, w, '#4fb8e0'); aline(c, w[0], w[2], '#bfeaf8', 0.6, 0.6);
      for (let i = 0; i < 4; i++) { const b = P(ju - 0.08 + i * 0.05, vm + Math.sin(i * 2) * 0.05, z + 3); c.fillStyle = '#ffffff'; c.fillRect(b[0], b[1] - 0.4, 0.9, 0.9); } });
    lounger(u1 - 0.36, v0 + 0.16); lounger(u1 - 0.2, v0 + 0.16);
    umbrella(u1 - 0.26, v1 - 0.12, 8);
  }
  items.sort((a, b) => a.y - b.y); for (const it of items) it.fn();
} });
// pannelli solari sul tetto piano (dopo agSet): file di pannelli lungo u, inclinati verso +v, con le celle e il riflesso
function hSolar(u0, v0, u1, v1, z) {
  if (!DETAIL) return;
  for (let v = v0; v < v1 - 0.1; v += 0.2) {
    // il lato basso del pannello sta verso la facciata che si vede: così si vedono sempre le celle, mai il retro
    const fr = sbSeen('+v'), a = fr ? v + 0.13 : v, b = fr ? v : v + 0.13;
    sbFill(R_C, [agP(u0, b, z), agP(u1, b, z), agP(u1, b, z + 1.6), agP(u0, b, z + 1.6)], '#5a5f67');   // sostegno dietro
    sbFill(R_C, [agP(u0, a, z + 0.4), agP(u1, a, z + 0.4), agP(u1, b, z + 1.8), agP(u0, b, z + 1.8)], '#2f4a7a');
    for (let u = u0 + 0.12; u < u1 - 0.02; u += 0.12) aline(R_C, agP(u, a, z + 0.4), agP(u, b, z + 1.8), '#9ab6dc', 0.7, 0.4);
    aline(R_C, agP(u0, (a + b) / 2, z + 1.1), agP(u1, (a + b) / 2, z + 1.1), '#9ab6dc', 0.5, 0.35);
    aline(R_C, agP(u0, a, z + 0.4), agP(u1, a, z + 0.4), '#c8d8ee', 0.9, 0.5);
  }
}

// ---------- case del centro (1x1): la casa riempie il lotto, marciapiede davanti ----------
function townHouse1(c, x, y, base, r) { withRotSize(1, () => {   // casa a schiera colorata con le persiane
  hWalk(c, x, y, base, r);
  const wall = { l: '#e9b35a', r: '#c9953f', t: '#b8503a' }, sh = '#3f7f4a';
  const shut = (face, a, z0, z1) => [{ face, a: a - 0.04, b: a, z0, z1, color: sh }, { face, a: a + 0.12, b: a + 0.16, z0, z1, color: sh }];
  drawParts2(c, x, y, base, r, [
    { box: [0.06, 0.08, 0.94, 0.82], h: 21, col: wall, roof: { rh: 8, back: '#8f372d', roof: '#c4533f', gable: '#e9b35a' }, chimney: { box: [0.68, 0.2, 0.78, 0.3], over: 3, col: hflat('#b5634a', '#8f4a36', '#5a3a30') }, doors: [
      hDoor('+v', 0.44, 0.56, 8, '#5a3a22'), ...HW('+v', [0.16, 0.72], 2.5, 7.5, 0.12, { box: true }), ...HW('+v', [0.16, 0.44, 0.72], 12, 17, 0.12), hPipe('+v', 0.9, 20), hAC('+u', 0.55, 3), hDish('-v', 0.38, 14),
      ...shut('+v', 0.16, 12, 17), ...shut('+v', 0.72, 12, 17), ...hFaces([0.25, 0.55], 12, 17, 0.12, [0.2, 0.5, 0.75]),
      { face: '+v', a: 0.1, b: 0.9, z0: 9.5, z1: 10.2, color: '#f2e6cc' }] },
    { box: [0.12, 0.82, 0.3, 0.9], h: 2.5, col: hflat('#8a5a32', '#6e4728', '#4fa046') },   // vaso con i fiori
  ]);
}); }
function townHouse2(c, x, y, base, r) { withRotSize(1, () => {   // casa con la bottega al piano terra e la tenda a righe
  hWalk(c, x, y, base, r); agSet(c, x, y, base, r);
  const wall = { l: '#d9dfe6', r: '#b7c0ca', t: '#8d939b' };
  drawParts2(c, x, y, base, r, [
    { box: [0.06, 0.08, 0.94, 0.8], h: 27, col: wall, doors: [
      { face: '+v', a: 0.1, b: 0.66, z0: 1, z1: 7.5, color: '#9fd3e8' }, hDoor('+v', 0.72, 0.86, 8, '#3a4a5a', { lamp: false }), hAC('+u', 0.2, 4), hAC('-u', 0.4, 13), hPipe('+v', 0.91, 25),
      ...HW('+v', [0.14, 0.42, 0.7], 11, 16, 0.14, { box: true }), ...HW('+v', [0.14, 0.42, 0.7], 19.5, 24.5, 0.14), ...hFaces([0.2, 0.5], 11, 16, 0.12), ...hFaces([0.2, 0.5], 19.5, 24.5, 0.12),
      { face: '+v', a: 0.06, b: 0.94, z0: 25.5, z1: 27, color: '#f4f4f0' }] },
    { group: [ { box: [0.08, 0.8, 0.7, 0.92], h: 0.8, z: 8, col: hflat('#d94a3a', '#b03a2c', '#f2f2ee') },   // tenda
      { box: [0.08, 0.9, 0.7, 0.92], h: 1.8, z: 6.2, col: hflat('#d94a3a', '#b03a2c') } ] },
    { group: [ { box: [0.3, 0.3, 0.5, 0.5], h: 4, z: 27, col: hflat('#c9ced4', '#a9afb6', '#dadfe4') },
      { box: [0.66, 0.24, 0.68, 0.26], h: 8, z: 27, col: hflat('#5a5f67', '#4a4f57'), after() { if (!DETAIL) return; const p = agP(0.67, 0.25, 34.5); aline(R_C, [p[0] - 2.5, p[1] - 1.2], [p[0] + 2.5, p[1] + 1.2], '#5a5f67', 1, 0.5); aline(R_C, [p[0] - 1.8, p[1] + 0.2], [p[0] + 1.8, p[1] + 2], '#5a5f67', 1, 0.5); } } ] },   // antenna della TV
  ]);
}); }
function townHouse3(c, x, y, base, r) { withRotSize(1, () => {   // casa stretta di mattoni a tre piani con i balconi di ferro
  hWalk(c, x, y, base, r);
  const brick = { l: '#b5583e', r: '#924530', t: '#7e3a2a' }, iron = '#2b2b30';
  const doors = [hDoor('+v', 0.42, 0.58, 8, '#2f3a5a'), ...HW('+v', [0.16, 0.72], 2.5, 7.5, 0.12), hPipe('+v', 0.1, 26), hAC('-u', 0.3, 4), hIvy('+u', 0.08, 0.45, 13)];
  for (const z of [11, 19.5]) { doors.push(...HW('+v', [0.18, 0.44, 0.7], z, z + 5.5, 0.12, { box: z < 15 }), ...hFaces([0.22, 0.5], z, z + 5, 0.12)); doors.push({ face: '+v', a: 0.12, b: 0.88, z0: z - 1.5, z1: z - 0.6, color: iron }, hRail('+v', 0.12, 0.88, z - 0.6, 2.6, iron)); }
  drawParts2(c, x, y, base, r, [
    { box: [0.08, 0.06, 0.92, 0.82], h: 27, col: brick, roof: { rh: 8, back: '#2f3540', roof: '#454d5a', gable: '#b5583e', cross: true }, doors,
      chimney: { box: [0.7, 0.16, 0.8, 0.26], over: 3, col: hflat('#9c5b45', '#7d4637', '#5a3a30') } },
  ]);
}); }
function townHouse4(c, x, y, base, r) { withRotSize(1, () => {   // casa elegante con il tetto a mansarda e gli abbaini
  hWalk(c, x, y, base, r);
  const wall = { l: '#f1e8d6', r: '#d6caB1', t: '#3d4652' }, slate = { l: '#4a5562', r: '#3a4450', t: '#5a6674' };
  drawParts2(c, x, y, base, r, [
    { box: [0.06, 0.08, 0.94, 0.8], h: 18, col: wall, doors: [
      hDoor('+v', 0.42, 0.58, 9, '#2f4a3a'), ...HWS('+v', [0.14, 0.72], 2.5, 8, 0.13, '#2f4a3a', { sw: 0.28 }), ...HW('+v', [0.14, 0.43, 0.72], 10.5, 16, 0.13, { box: true }), hPipe('+v', 0.9, 17), hAC('+u', 0.5, 3), ...hFaces([0.2, 0.5], 10.5, 16, 0.12),
      { face: '+v', a: 0.06, b: 0.94, z0: 9, z1: 9.8, color: '#ffffff' }] },
    { box: [0.12, 0.14, 0.88, 0.74], h: 8, z: 18, col: slate, doors: [ ...HW('+v', [0.22, 0.6], 2, 6, 0.14), ...HW('+u', [0.3], 2, 6, 0.14), ...HW('-u', [0.3], 2, 6, 0.14), ...HW('-v', [0.3, 0.6], 2, 6, 0.14) ] },
    { box: [0.2, 0.3, 0.28, 0.38], h: 6, z: 26, col: hflat('#c9b9a0', '#a8987f', '#8a7a62') }, { box: [0.7, 0.3, 0.78, 0.38], h: 6, z: 26, col: hflat('#c9b9a0', '#a8987f', '#8a7a62') },
  ]);
}); }

// ---------- case medie 2x2: villa con il giardino ----------
const hFence = (u0, v0, u1, v1) => ({ box: [u0, v0, u1, v1], h: 2.4, col: hflat('#fbfbf8', '#e2e2dc', '#ffffff') });
function midHouse1(c, x, y, base, r) {   // villetta americana
  hLawn(c, x, y, base, r, 2); agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [1.4, 1.1, 1.85, 2.0], r, '#cfcac0');
  groundPath(c, x, y, base, r, [[0.75, 2.0], [0.75, 1.42]], 0.16, '#d9d2c2');
  flowerBed(c, x, y, base, r, 0.3, 1.5, 0.1, x); flowerBed(c, x, y, base, r, 1.15, 1.5, 0.1, y);
  const s = AMERICAN_STYLES[0], wall = { l: s.l, r: s.r, t: s.roof }, roof = { rh: 10, back: s.back, roof: s.roof, gable: s.l }, white = hflat('#fbfbf8', '#e2e2dc', '#ffffff');
  drawParts2(c, x, y, base, r, [
    { box: [0.2, 0.3, 1.3, 1.12], h: 21, col: wall, roof, chimney: { box: [1.0, 0.42, 1.08, 0.5], over: 3, col: hflat('#9c5b45', '#7d4637', '#5a3a30') }, doors: [ hDoor('+v', 0.68, 0.82, 9, s.door),
      ...HWS('+v', [0.3, 1.0], 2.5, 8, 0.16, '#55667e', { sw: 0.22 }), ...HWS('+v', [0.3, 0.68, 1.0], 12.5, 18, 0.16, '#55667e', { sw: 0.22 }), hPipe('+v', 0.22, 20), hAC('+u', 0.66, 3), ...hFaces([0.45, 0.8], 2.5, 8, 0.16, [0.4, 0.8, 1.1]), ...hFaces([0.45, 0.8], 12.5, 18, 0.16, [0.4, 0.8, 1.1])] },
    // portico in pezzi separati (14/12, l'utente: chi esce di casa spariva sotto il pavimento del portico, che come
    // gruppo unico veniva disegnato tutto dopo di lui): pavimento basso, colonne, tettoia sopra
    { box: [0.2, 1.12, 1.3, 1.38], h: 1.2, col: white }, { box: [0.24, 1.33, 0.28, 1.37], h: 8.5, z: 1.2, col: white }, { box: [1.22, 1.33, 1.26, 1.37], h: 8.5, z: 1.2, col: white },
    { box: [0.2, 1.12, 1.3, 1.4], h: 1.4, z: 9.7, col: hflat(s.roof, s.back) },
    { box: [1.38, 0.42, 1.9, 1.1], h: 12, col: wall, roof: { rh: 6, back: s.back, roof: s.roof, gable: s.l }, doors: [ { face: '+v', a: 1.44, b: 1.84, z1: 9, color: '#f2f2ee' }, ...HW('+u', [0.6], 3, 8), ...HW('-v', [1.6], 3, 8)] },
    hFence(0.05, 1.92, 0.65, 1.95), hFence(0.85, 1.92, 1.35, 1.95), hFence(0.05, 0.05, 0.08, 1.92), hFence(0.05, 0.05, 1.95, 0.08),
    { box: [1.25, 1.82, 1.3, 1.87], h: 4.5, col: hflat('#3a5a8a', '#2c466c', '#4a6aa0') },
    hBins(1.92 - 0.06, 1.0, false), hBBQ(0.15, 0.55), ...ownCarParts([agVehicle('car', 1.62, 1.55, true, '#c94a3a')]),
    partTree(c, x, y, base, 0.3, 1.75, x + 2), partTree(c, x, y, base, 1.75, 0.25, y + 3),
  ]);
}
function midHouse2(c, x, y, base, r) {   // villa moderna con la piscina
  hLawn(c, x, y, base, r, 2); agSet(c, x, y, base, r);
  groundRect(c, x, y, base, [0.15, 1.15, 1.35, 1.9], r, '#e8e4da');
  groundRect(c, x, y, base, [0.22, 1.22, 1.28, 1.82], r, '#4fb4e6');
  if (DETAIL) groundLine(c, x, y, base, r, [[0.28, 1.3], [1.22, 1.3]], '#bfe9ff', 0.6);
  groundRect(c, x, y, base, [1.5, 1.1, 1.9, 2.0], r, '#bdb8ad');
  const white = { l: '#fbfbf8', r: '#e0e0da', t: '#d8d8d2' }, dark = { l: '#4a4f57', r: '#3a3e45', t: '#5a6068' };
  drawParts2(c, x, y, base, r, [
    { box: [0.15, 0.2, 1.85, 1.1], h: 11, col: white, doors: [ { face: '+v', a: 0.25, b: 1.3, z0: 1, z1: 10, color: HG }, hDoor('+v', 1.55, 1.8, 9, '#5a5a5a'), hAC('-u', 0.5, 2),
      ...hFaces([0.3, 0.6], 2, 9, 0.2, [0.3, 0.9, 1.4])] },
    { box: [0.6, 0.2, 1.85, 0.95], h: 10, z: 11, col: dark, after() { hSolar(0.75, 0.3, 1.75, 0.8, 21.5); }, doors: [ { face: '+v', a: 0.7, b: 1.75, z0: 1.5, z1: 8.5, color: HG }, ...hFaces([0.3, 0.6], 2, 8.5, 0.2, [0.8, 1.3])] },
    { box: [0.4, 1.0, 0.6, 1.1], h: 0.8, z: 11, col: hflat('#4a4f57', '#3a3e45') },
    { box: [0.15, 1.1, 1.35, 1.14], h: 3, z: 11, col: hflat('rgba(0,0,0,0)', 'rgba(0,0,0,0)'), draw() { if (!DETAIL) return; for (const [a, b] of [[0.15, 1.35]]) { const p = [agP(a, 1.12, 11), agP(b, 1.12, 11), agP(b, 1.12, 14), agP(a, 1.12, 14)]; sbFill(R_C, p, 'rgba(200,230,245,0.35)'); aline(R_C, p[3], p[2], '#e8ecef', 1, 0.7); } } },   // parapetto di vetro della terrazza
    ...ownCarParts([agVehicle('car', 1.7, 1.55, true, '#2b2b30')]),
    { box: [0.3, 1.5, 0.42, 1.6], h: 2.5, col: hflat('#ffffff', '#dddddd') }, { box: [0.55, 1.5, 0.67, 1.6], h: 2.5, col: hflat('#ffffff', '#dddddd') },
    partTree(c, x, y, base, 0.2, 0.15, y * 2),   // (12/12, l'utente: l'auto deve parcheggiare bene) niente albero nel vialetto
    hedge(0.03, 1.95, 1.47, 1.98, 3),   // siepe aperta davanti al vialetto (u 1.5..1.9)
  ]);
}
function midHouse3(c, x, y, base, r) {   // villa mediterranea con il pergolato, gli ulivi e la piscina
  hLawn(c, x, y, base, r, 2, '#9cc066');
  groundRect(c, x, y, base, [0.15, 1.05, 1.3, 1.6], r, '#d9b98a');
  groundRect(c, x, y, base, [1.35, 1.1, 1.9, 1.85], r, '#e8dcc0'); groundRect(c, x, y, base, [1.42, 1.18, 1.83, 1.78], r, '#4fb4e6');
  groundPath(c, x, y, base, r, [[0.7, 2.0], [0.7, 1.6]], 0.14, '#e8dcc0');
  const cream = { l: '#f3e3c3', r: '#d9c6a0', t: '#c45a3a' }, terra = { rh: 8, back: '#9a3f2a', roof: '#c45a3a', gable: '#f3e3c3' }, beam = hflat('#8a5a32', '#6e4728', '#9a6a40');
  drawParts2(c, x, y, base, r, [
    { box: [0.15, 0.2, 1.3, 1.05], h: 20, col: cream, roof: terra, doors: [ hDoor('+v', 0.62, 0.8, 9, '#3f6b4a'),
      ...HWS('+v', [0.25, 1.0], 2.5, 8, 0.16, '#3f8a5a', { sw: 0.3 }), ...HWS('+v', [0.25, 0.62, 1.0], 12, 17.5, 0.16, '#3f8a5a', { sw: 0.3, box: true }), ...hFaces([0.35, 0.7], 2.5, 8, 0.15, [0.3, 0.7, 1.0]), ...hFaces([0.35, 0.7], 12, 17.5, 0.15, [0.3, 0.7, 1.0]), hIvy('+u', 0.25, 0.75, 14)] },
    { box: [1.35, 0.3, 1.85, 0.9], h: 11, col: cream, roof: { rh: 5, back: '#9a3f2a', roof: '#c45a3a', gable: '#f3e3c3' }, doors: [ ...HW('+v', [1.5], 3, 8, 0.2), ...HW('+u', [0.5], 3, 8, 0.15) ] },
    { group: [ { box: [0.18, 1.52, 0.22, 1.56], h: 9, col: beam }, { box: [1.23, 1.52, 1.27, 1.56], h: 9, col: beam }, { box: [0.7, 1.52, 0.74, 1.56], h: 9, col: beam },
      { box: [0.15, 1.05, 1.3, 1.58], h: 0.8, z: 9, col: hflat('#6fa04a', '#557d38', '#7fb85a') } ] },
    partTree(c, x, y, base, 0.25, 1.82, x + 7), partTree(c, x, y, base, 1.75, 0.2, y + 9),
    { box: [1.15, 1.75, 1.25, 1.85], h: 3, col: hflat('#c4693f', '#a3532f', '#4f9a44') },
  ]);
}
function midHouse4(c, x, y, base, r) {   // cottage inglese di pietra con lo stagno e le siepi
  hLawn(c, x, y, base, r, 2, '#5ead49');
  pond(c, x, y, base, r, 1.5, 1.45, 0.3, 0.24, x);
  groundPath(c, x, y, base, r, [[0.7, 2.0], [0.7, 1.15]], 0.12, '#cfc6b4');
  flowerStrip(c, x, y, base, r, 0.15, 1.2, 0.55, 1.32, x); flowerStrip(c, x, y, base, r, 0.15, 1.45, 0.55, 1.57, y);
  const stone = { l: '#d8d0bf', r: '#b9b09c', t: '#a59c88' }, roof = { rh: 11, back: '#3e4a3a', roof: '#566a4c', gable: '#d8d0bf' };
  drawParts2(c, x, y, base, r, [
    { box: [0.15, 0.2, 1.25, 1.05], h: 18, col: stone, roof, chimney: { box: [1.05, 0.3, 1.14, 0.39], over: 3, col: hflat('#a89c88', '#8a7f6c', '#6a6050') }, doors: [ hDoor('+v', 0.62, 0.78, 9, '#7a2f2f'),
      ...HW('+v', [0.25, 0.95], 2.5, 8, 0.15, { box: true, frame: '#f2efe6' }), ...HW('+v', [0.25, 0.95], 11, 16, 0.15), hIvy('+v', 0.16, 0.24, 15), hIvy('-u', 0.3, 0.9, 12), ...hFaces([0.4, 0.75], 2.5, 8, 0.15, [0.3, 0.9]), ...hFaces([0.4, 0.75], 11, 16, 0.15, [0.3, 0.9])] },
    { box: [1.35, 0.3, 1.85, 0.85], h: 10, col: stone, roof: { rh: 6, back: '#3e4a3a', roof: '#566a4c', gable: '#d8d0bf' }, doors: [ ...HW('+v', [1.5], 3, 7, 0.18) ] },
    hedge(0.03, 1.94, 0.6, 1.98, 4), hedge(0.82, 1.94, 1.97, 1.98, 4), hedge(0.03, 0.05, 0.07, 1.94, 4),
    partTree(c, x, y, base, 0.2, 1.8, x + 3), bench(1.55, 1.85, true),
  ]);
}

// ---------- condomini 3x3 (1 e 3 popolari, 2 e 4 di lusso) ----------
function condo3(fn) { return (c, x, y, base, r) => withRotSize(3, () => fn(c, x, y, base, r)); }
const condoPop1 = condo3((c, ax, ay, base, r) => {   // palazzo popolare: lungo, panni stesi, parcheggio e giochi
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#7fb85a');
  groundRect(c, ax, ay, base, [0.15, 1.65, 1.9, 2.9], r, '#c9c4b8');
  if (DETAIL) for (let u = 0.3; u < 1.9; u += 0.32) groundLine(c, ax, ay, base, r, [[u, 2.5], [u, 2.88]], '#ffffff', 0.6);
  groundRect(c, ax, ay, base, [2.05, 1.8, 2.85, 2.8], r, '#c9a96a');
  const s = { l: '#e6d9bf', r: '#c7b897', t: '#8d8579' }, doors = [];
  const cols = [0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4];
  const laundry = ['#e94e4e', '#4e8ee9', '#f2d14a', '#ffffff'];
  for (let f = 0; f < 6; f++) { const z = 5.5 + f * 9; doors.push(...HW('+v', cols, z, z + 4.5, 0.12), ...HW('-v', cols, z, z + 4.5, 0.12), ...HW('+u', [0.45, 0.9], z, z + 4.5, 0.12), ...HW('-u', [0.45, 0.9], z, z + 4.5, 0.12));
    if (f) doors.push({ face: '+v', a: 0.25, b: 2.6, z0: z - 2.2, z1: z - 1, color: '#ddd3bd' }, { face: '+v', a: 0.4 + (f % 3) * 0.6, b: 0.6 + (f % 3) * 0.6, z0: z - 1, z1: z + 0.6, color: laundry[f % 4] }, hRail('+v', 0.25, 2.6, z - 1, 2.4, '#7d7462'));
    if (f % 2) doors.push(hAC('-v', [0.47, 1.07, 1.67][(f - 1) / 2], z + 0.5), hAC('+u', 0.62, z + 0.5)); else if (f) doors.push(hDish('-u', 0.7, z + 1)); }
  doors.push({ face: '+v', a: 0.15, b: 2.85, z0: 0, z1: 3, color: '#9a6a50' }, hDoor('+v', 1.38, 1.62, 8, '#5a3a22'));
  drawParts2(c, ax, ay, base, r, [
    { box: [0.15, 0.25, 2.85, 1.45], h: 58, col: s, doors: clearDoors(doors) },
    { box: [0.4, 0.5, 0.7, 0.8], h: 6, z: 58, col: hflat('#d6caa8', '#b8ab8a', '#c9bd9c') }, { box: [2.2, 0.5, 2.5, 0.8], h: 6, z: 58, col: hflat('#d6caa8', '#b8ab8a', '#c9bd9c') },
    { box: [1.3, 0.6, 1.5, 0.8], h: 9, z: 58, col: hflat('#9a9aa2', '#7a7a82', '#b0b0b8') },   // antenne/ cassone
    sandbox(2.15, 1.95, 2.5, 2.3), swingSet(c, ax, ay, base, 2.15, 2.7, 2.55),
    partTree(c, ax, ay, base, 2.75, 1.65, ax), partTree(c, ax, ay, base, 0.2, 1.55, ay),
    { box: [1.3, 1.45, 1.7, 1.62], h: 1, z: 8.5, col: hflat('#9a6a50', '#7d5540', '#b07a5e') },   // pensilina del portone
    hBins(1.0, 1.56, true), ...ownCarParts([0.46, 0.78, 1.1, 1.42, 1.74].map(u => agVehicle('car', u, 2.69, true))),
  ]);
});
const condoLux1 = condo3((c, ax, ay, base, r) => {   // grattacielo di lusso al centro della piazza
  // 09/12 rifatto (l'utente: "la parte sotto bianca e la torre messa male"; prima la torre stava spostata verso il retro e un
  // blocco basso color crema le stava davanti). Ora tutto è CENTRATO nel lotto e uguale da tutti e quattro i lati, perché
  // girando l'edificio si vede ogni lato: zoccolo di due piani di vetro scuro con i montanti e la fascia di pietra, torre
  // bianca con le finestre a nastro, fasce blu dei piani, coronamento, parapetto e locale macchine al centro del tetto.
  // Zoccolo, torre e tetto sono UN gruppo (si disegnano dal basso verso l'alto in ogni rotazione).
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#ddd8cd');                          // piazza lastricata
  for (const [u0, v0] of [[0.1, 0.1], [2.3, 0.1], [0.1, 2.3], [2.3, 2.3]]) { groundRect(c, ax, ay, base, [u0, v0, u0 + 0.6, v0 + 0.6], r, PARK_GRASS); flowerBed(c, ax, ay, base, r, u0 + 0.3, v0 + 0.3, 0.15, ax * 3 + u0 * 7 + v0 * 11); }   // aiuole negli angoli con i fiori
  if (DETAIL) for (let k = 0.3; k < 2.8; k += 0.3) { groundLine(c, ax, ay, base, r, [[k, 0.7], [k, 2.3]], 'rgba(0,0,0,0.06)', 0.4); groundLine(c, ax, ay, base, r, [[0.7, k], [2.3, k]], 'rgba(0,0,0,0.06)', 0.4); }
  const frame = hflat('#e8ecef', '#c8ccd0', '#f4f6f8'), WH = { l: '#f1f3f5', r: '#d3d8de', t: '#e9edf0' };
  const GL = '#8fc3e0', DARK = '#4d6f88', BAND = '#5f8fae';
  const PB = [0.72, 0.72, 2.28, 2.28], TB = [0.88, 0.88, 2.12, 2.12], Z0 = 14, H = 84;
  const FL = []; for (let z = Z0 + 3; z < H - 7; z += 8) FL.push(z);
  const ALL = ['+v', '-v', '+u', '-u'];
  const shaft = ALL.flatMap(f => { const [a, b] = agFaceSpan(f, TB); return FL.flatMap(z => [
    { face: f, a: a + 0.07, b: b - 0.07, z0: z - Z0, z1: z - Z0 + 5, color: GL },
    { face: f, a, b, z0: z - Z0 + 6, z1: z - Z0 + 6.8, color: BAND }]); });
  // zoccolo: vetrata alta su tutti i lati, fascia di pietra in cima; porta d'entrata su ogni lato (si vede sempre una porta)
  const lobby = ALL.flatMap(f => { const [a, b] = agFaceSpan(f, PB), m = (a + b) / 2; return [
    { face: f, a: a + 0.06, b: b - 0.06, z0: 0.8, z1: 10.5, color: DARK },
    { face: f, a: m - 0.13, b: m + 0.13, z0: 0, z1: 7.5, color: '#a9d6ec', slide: true },
    { face: f, a, b, z0: 11, z1: 14, color: '#e6dfd2' }]; });
  const mull = (B, zs, h, step) => () => { if (!DETAIL) return;
    for (const f of ALL) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, B);
      for (let t = a + step; t < b - 0.05; t += step) for (const z of zs) enLn(agFacePt(f, B, t, z), agFacePt(f, B, t, z + h), '#e8eef2', 0.55); } };
  const lobbyMull = () => { if (!DETAIL) return;
    for (const f of ALL) { if (!sbSeen(f)) continue; const [a, b] = agFaceSpan(f, PB), m = (a + b) / 2;
      for (let t = a + 0.06; t <= b - 0.05; t += 0.155) { if (Math.abs(t - m) < 0.14) continue; enLn(agFacePt(f, PB, t, 0.8), agFacePt(f, PB, t, 10.5), '#c9d6de', 0.6); }
      enLn(agFacePt(f, PB, a + 0.06, 5.6), agFacePt(f, PB, b - 0.06, 5.6), '#c9d6de', 0.5);   // traverso tra i due piani
      enLn(agFacePt(f, PB, m - 0.13, 7.5), agFacePt(f, PB, m + 0.13, 7.5), '#e6dfd2', 0.9);   // architrave della porta
      enLn(agFacePt(f, PB, m, 0), agFacePt(f, PB, m, 7.5), '#6f8ea4', 0.5); } };
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: PB, h: Z0, col: hflat('#e6dfd2', '#c9c1b2', '#c3c8cd'), doors: lobby, after(bx, top) { lobbyMull(); agFlatRoof(PB, top, '#b7bcc2'); } },
      { box: TB, h: H - Z0, z: Z0, col: WH, doors: shaft, after: mull(TB, FL, 5, 0.155) },
      { box: [0.85, 0.85, 2.15, 2.15], h: 4, z: H - 1, col: hflat(BAND, '#4d7894', '#dde2e6'), after(bx, top) { agFlatRoof([0.85, 0.85, 2.15, 2.15], top, '#a9b0b8'); } },   // coronamento
      { box: [1.22, 1.22, 1.78, 1.78], h: 8, z: H + 3, col: frame, doors: ALL.map(f => ({ face: f, a: 1.44, b: 1.56, z1: 5.5, color: '#7d838b' })) },   // locale macchine
      { box: [1.48, 1.48, 1.52, 1.52], h: 14, z: H + 11, col: hflat('#9aa0a8', '#7d838b'), after() { if (!DETAIL) return; const p = agP(1.5, 1.5, H + 25); R_C.fillStyle = '#ff3a2a'; R_C.beginPath(); R_C.arc(p[0], p[1], 1, 0, Math.PI * 2); R_C.fill(); } },   // antenna con la luce rossa
    ] },
    // negli angoli aiuole basse con la siepe sui due lati esterni (con gli alberi, l'angolo davanti copriva l'entrata in ogni rotazione)
    ...[[0.1, 0.1], [2.3, 0.1], [0.1, 2.3], [2.3, 2.3]].flatMap(([u0, v0]) => [hedge(u0, v0 < 1 ? v0 : v0 + 0.52, u0 + 0.6, v0 < 1 ? v0 + 0.08 : v0 + 0.6), hedge(u0 < 1 ? u0 : u0 + 0.52, v0 < 1 ? v0 + 0.08 : v0, u0 < 1 ? u0 + 0.08 : u0 + 0.6, v0 < 1 ? v0 + 0.6 : v0 + 0.52)]),
    fountainPart(c, ax, ay, base, 1.5, 2.6, 0.2, 1),
    bench(1.08, 2.62, false), bench(1.92, 2.62, false), bench(2.62, 1.5, true), bench(0.38, 1.5, true),
  ]);
});
const condoPop2 = condo3((c, ax, ay, base, r) => {   // palazzine popolari di mattoni con le scale antincendio e il campetto
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#c9c2b4');
  groundRect(c, ax, ay, base, [0.9, 1.75, 2.85, 2.85], r, '#b35a3a');   // campetto da basket
  groundLine(c, ax, ay, base, r, [[1.0, 1.85], [2.75, 1.85], [2.75, 2.75], [1.0, 2.75]], '#ffffff', 0.6, true);
  groundLine(c, ax, ay, base, r, [[1.875, 1.85], [1.875, 2.75]], '#ffffff', 0.6);
  const iron = '#2b2b30';
  const block = (u0, u1, col, floors) => { const H = floors * 9 + 3, d = [];
    for (let f = 0; f < floors; f++) { const z = 4.5 + f * 9; d.push(...HW('+v', [u0 + 0.12, u0 + 0.36, u0 + 0.6], z, z + 5, 0.12), ...HW('-v', [u0 + 0.12, u0 + 0.36, u0 + 0.6], z, z + 5, 0.12), ...HW('+u', [0.4, 0.75, 1.1], z, z + 5, 0.12), ...HW('-u', [0.4, 0.75, 1.1], z, z + 5, 0.12));
    }
    d.push(hFireEscape('+v', u0 + 0.06, u0 + 0.54, floors));   // scala antincendio vera (09/12: prima erano strisce nere)
    d.push(hDoor('+v', u0 + 0.62, u0 + 0.76, 7, '#3a2a20'), hAC('-v', u0 + 0.255, 13.5), hAC('+u', 0.55, 22.5), hDish('-u', 0.9, 32), hPipe('+v', u1 - 0.04, H - 1));
    return { box: [u0, 0.2, u1, 1.5], h: H, col, doors: clearDoors(d) }; };
  drawParts2(c, ax, ay, base, r, [
    block(0.12, 0.98, { l: '#a9533a', r: '#87412c', t: '#6e3a2c' }, 5), block(1.07, 1.93, { l: '#8f6a55', r: '#735443', t: '#5c4538' }, 6), block(2.02, 2.88, { l: '#b8664a', r: '#965238', t: '#7a4232' }, 5),
    { box: [1.3, 0.5, 1.55, 0.75], h: 8, z: 57, col: hflat('#6e5a44', '#5a4836', '#7e6a54') },
    hHoop(0.94, 2.3, +1), hHoop(2.81, 2.3, -1),   // canestri del campetto (09/12: prima due pali grigi)
    partTree(c, ax, ay, base, 0.4, 2.3, ax),
    pbBikes(0.15, 0.7, 1.62), hBins(2.55, 1.62, true), agVehicle('car', 0.35, 2.75, false), agVehicle('car', 0.35, 2.35 + 0.05, false),
  ]);
});
const condoLux2 = condo3((c, ax, ay, base, r) => {   // residenza di lusso a gradoni con i tetti verdi (il disegno di prima, più grande)
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.04, 0.04, 2.96, 2.96], r, '#5ead49');
  groundRect(c, ax, ay, base, [1.32, 2.2, 1.68, 3.0], r, '#e4ded0');
  const wall = { l: '#f1efe9', r: '#d4d0c6', t: '#7fb85a' };
  const doorsOf = (n, vEnd) => { const d = []; for (let f = 0; f < n; f++) { const z = f * 9 + 2; d.push(...HW('+v', [0.3, 0.75, 1.2, 1.65, 2.1, 2.55], z, z + 5, 0.22), ...HW('-v', [0.4, 1.1, 1.8, 2.5], z, z + 5, 0.22), ...HW('+u', [0.35, 0.8, 1.25, 1.7].filter(a => a < vEnd - 0.3), z, z + 5, 0.2), ...HW('-u', [0.35, 0.8, 1.25, 1.7].filter(a => a < vEnd - 0.3), z, z + 5, 0.2)); } return d; };
  drawParts2(c, ax, ay, base, r, [
    { box: [0.18, 0.18, 2.82, 2.2], h: 20, col: wall, doors: clearDoors([...doorsOf(2, 2.2), hDoor('+v', 1.38, 1.62, 8, '#5a3a22')]) },
    { box: [0.18, 0.18, 2.82, 1.6], h: 18, z: 20, col: wall, doors: doorsOf(2, 1.6) },
    { box: [0.18, 0.18, 2.82, 1.0], h: 18, z: 38, col: wall, doors: [...doorsOf(2, 1.0), hGlassRail('+v', 0.18, 2.82, 18), hGlassRail('+u', 0.18, 1.0, 18), hGlassRail('-u', 0.18, 1.0, 18), hGlassRail('-v', 0.18, 2.82, 18)], after() { hSolar(0.35, 0.28, 2.65, 0.92, 56.5); } },
    hRoofGarden(0.22, 1.62, 1.48, 2.17, 20, 0, [[0.18, 2.2, 1.5, 2.2], [0.18, 1.6, 0.18, 2.2]], [0.18, 1.6, 1.5, 2.2]),
    hRoofGarden(1.52, 1.62, 2.78, 2.17, 20, 1, [[1.5, 2.2, 2.82, 2.2], [2.82, 1.6, 2.82, 2.2]], [1.5, 1.6, 2.82, 2.2]),
    hRoofGarden(0.4, 1.02, 2.6, 1.57, 38, 0, [[0.18, 1.6, 2.82, 1.6], [0.18, 1.0, 0.18, 1.6], [2.82, 1.0, 2.82, 1.6]], [0.18, 1.0, 2.82, 1.6]),
    partTree(c, ax, ay, base, 0.5, 2.6, ax + 3), partTree(c, ax, ay, base, 2.5, 2.6, ay + 5),
    { box: [1.3, 2.2, 1.7, 2.36], h: 1, z: 8.5, col: hflat('#f1efe9', '#d4d0c6', '#ffffff') }, agPlanter(1.15, 2.35), agPlanter(1.85, 2.35),
  ]);
});

// aspetti (b.look) per ogni tipo di casa
const TOWN_LOOKS = [null, townHouse1, townHouse2, townHouse3, townHouse4];   // 0 = la casetta di sempre (drawHouse)
const MID_LOOKS = [midHouse1, midHouse2, midHouse3, midHouse4];
const CONDO_LOOKS = { condoPop: [condoPop1, condoPop2], condoLux: [condoLux1, condoLux2] };
function drawMidHouse(c, ax, ay, base, r, look) { MID_LOOKS[(look | 0) % MID_LOOKS.length](c, ax, ay, base, r); }
function drawCondo3(c, ax, ay, base, r, kind, look) { const L = CONDO_LOOKS[kind]; L[(look | 0) % L.length](c, ax, ay, base, r); }
