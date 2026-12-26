// ---------- Economia: merci, produzione, trasporti, vendite ----------
// Ogni attività ha un deposito di merce pronta (store) e, se trasforma qualcosa, un deposito
// di materie prime (input).
//  - Fattorie, allevamenti e trasformatori (fabbrica, panificio, caseificio, macello) MANDANO la
//    loro merce alle destinazioni scelte (dests): ogni merce va alla prima che la accetta.
//  - I trasformatori e il supermercato si RIFORNISCONO anche dai magazzini, se lì c'è quello che serve.
//  - Il supermercato vende agli abitanti vicini e il giocatore incassa le tasse.
// I trasporti si fanno con i furgoni, su strada, partendo e arrivando alle entrate.

const sumOf = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const VAN_MIN_LOAD = FARM.vanMinLoad, VAN_CAPACITY = FARM.vanCapacity;

// Prepara (o aggiorna da un vecchio salvataggio) i dati economici di un edificio
function initEconomy(b) {
  const caps = CAPS[b.kind];
  if (!caps) return b;
  b.store = b.store || {};
  if (caps.input) b.input = b.input || {};
  // salvataggi di prima: inventario della fattoria e scorte del magazzino
  if (b.kind === 'farm' && typeof b.inventory === 'number') {
    if (b.inventory) b.store[b.crop] = (b.store[b.crop] || 0) + b.inventory;
    delete b.inventory;
  }
  if (b.kind === 'warehouse' && b.stock) {
    for (const [g, q] of Object.entries(b.stock)) if (q) b.store[g] = (b.store[g] || 0) + q;
    delete b.stock;
  }
  if (isWarehouse(b)) b.accept = b.accept || {};    // accept[g] === false: non accetta g
  if (RECIPES[b.kind]) b.recipes = b.recipes || {};         // recipes[out] === false: ricetta spenta
  if (SHOPS[b.kind]) { b.sold = b.sold || 0; b.taxes = b.taxes || 0; }
  // destinazioni: lista di id (prima era una sola, "storage")
  if (!Array.isArray(b.dests)) b.dests = b.storage ? [b.storage] : [];
  delete b.storage;
  b.work = b.work || 0;
  return b;
}

// Trasformatori: edifici con ricette (fabbrica, panificio, caseificio, macello)
function isProcessor(b) { return !!RECIPES[b.kind]; }

// Magazzini: alimenti e merci, ognuno con le sue categorie (WAREHOUSE_CATS)
function isWarehouse(b) { return !!WAREHOUSE_CATS[b.kind]; }
function warehouseTakes(kind, g) { return WAREHOUSE_CATS[kind].includes(GOODS[g].cat); }

// ---------- Statistiche della città (finestra Produzione, tasto C) ----------
// game.stats.cur = quello che succede nel minuto in corso (made = prodotto, used = usato dalle
// fabbriche e dalle centrali, sold = venduto nei negozi, money = entrate/uscite per voce);
// ogni STATS_WINDOW secondi diventa game.stats.last. total = da quando è iniziata la partita.
const STATS_WINDOW = 60;
function newStatsBucket() { return { made: {}, used: {}, sold: {}, money: {} }; }
function stats() {
  if (!game.stats) game.stats = { t: 0, cur: newStatsBucket(), last: null, total: { made: {}, sold: {} }, m0: game.money, hist: [] };
  return game.stats;
}
function noteMade(g, q) { if (q > 0) { const S = stats(); addTo(S.cur.made, g, q); addTo(S.total.made, g, q); } }
function noteUsed(g, q) { if (q > 0) addTo(stats().cur.used, g, q); }
function noteSold(g, q) { if (q > 0) { const S = stats(); addTo(S.cur.sold, g, q); addTo(S.total.sold, g, q); } }
function noteMoney(k, m) { if (m) { const M = stats().cur.money; M[k] = (M[k] || 0) + m; } }   // anche le spese (addTo toglieva i valori negativi: le spese non si vedevano mai)
function statsTick(dt) {
  const S = stats();
  S.t += dt;
  // 26/12: fondi sotto zero = non si costruisce più niente, e prima il gioco non diceva perché né cosa fare
  if (game.money < 0 && !S.red) { S.red = true; toast(TR('Fondi sotto zero: finché non risali non puoi costruire. Apri Produzione (C) e guarda cosa costa di più: spegni le ordinanze, le giostre e gli aerei che non rendono, o demolisci qualcosa (ti ridanno il {p}%).', { p: Math.round(DEMOLISH_REFUND * 100) }), 8000); }
  else if (game.money > 300) S.red = false;
  if (S.t >= STATS_WINDOW) {
    // quanto sono cambiati i fondi nel minuto: quello che non è segnato con noteMoney sono costruzioni, acquisti e rimborsi
    S.cur.delta = game.money - (S.m0 == null ? game.money : S.m0);
    S.hist = S.hist || []; S.hist.push(Object.values(S.cur.money).reduce((a, v) => a + v, 0)); if (S.hist.length > 12) S.hist.shift();
    if (typeof histSample === 'function') histSample(S.hist[S.hist.length - 1]);   // grafici della città (charts.js)
    S.mk = S.mk || []; S.mk.push(Object.assign({}, S.cur.made)); if (S.mk.length > 8) S.mk.shift();   // merce fatta negli ultimi 8 minuti (madeRate)
    S.t -= STATS_WINDOW; S.last = S.cur; S.cur = newStatsBucket(); S.m0 = game.money;
  }
}
// quanto al minuto: l'ultimo minuto intero, o il minuto in corso finché non ce n'è uno
function perMinute(kind, g) {
  const S = stats();
  if (S.last) return S.last[kind][g] || 0;
  return S.t > 5 ? (S.cur[kind][g] || 0) * STATS_WINDOW / S.t : 0;
}

// quanto se ne fa al minuto in media negli ultimi minuti (fino a 8): i raccolti arrivano ogni 4 minuti e l'ultimo minuto da
// solo dava 0 o un raccolto intero (prove del 22/12: gli ordini chiedevano quantità e tempi sbagliati e scadevano)
function madeRate(g) {
  const S = stats();
  if (!S.mk || !S.mk.length) return perMinute('made', g);
  let n = 0; for (const m of S.mk) n += m[g] || 0;
  return n / S.mk.length;
}

function addTo(map, g, q) { map[g] = (map[g] || 0) + q; if (map[g] <= 0) delete map[g]; }

// Ricette attive che usano la merce g
function usesInput(b, g) {
  return (RECIPES[b.kind] || []).some(r => b.recipes[r.out] !== false && r.in[g]);
}

// Materie prime usate dalle ricette attive
function activeInputs(b) {
  const set = new Set();
  for (const r of RECIPES[b.kind] || []) if (b.recipes[r.out] !== false) for (const g of Object.keys(r.in)) set.add(g);
  return [...set];
}

// Quanto spazio c'è per la merce g (senza contare quella già in viaggio verso l'edificio).
// Nei trasformatori ogni materia prima ha la sua parte del deposito: così una sola merce
// (es. la lana nella fabbrica tessile) non lo riempie tutto lasciando fuori le altre.
function freeFor(b, g) {
  const caps = CAPS[b.kind];
  if (!caps) return 0;
  if (b.kind === 'exportHub') return hubFree(b, g);   // solo quello che gli ordini chiedono ancora (orders.js)
  if (isWarehouse(b)) return whRoom(b, g);
  if (isProcessor(b)) {
    if (!usesInput(b, g)) return 0;
    const share = Math.floor(caps.input / activeInputs(b).length);
    return Math.min(caps.input - sumOf(b.input), share - (b.input[g] || 0));
  }
  if (SHOPS[b.kind]) return shopSells(b.kind, g) ? caps.store - sumOf(b.store) : 0;   // ogni negozio vende le sue merci
  if (POWER[b.kind] && POWER[b.kind].fuel === g) return caps.input - sumOf(b.input);      // centrale a carbone
  return 0;
}

// Quanto posto c'è per la merce g in un magazzino (25/12: con tante fattorie il grano riempiva tutto, la fabbrica non
// poteva più portarci la farina, si fermava e non prendeva più grano: tutta la catena bloccata per sempre, negozi vuoti).
// Una merce sola occupa al massimo WH.one dello spazio; le merci già abbondanti (da WH.keep pezzi in su) si fermano a
// WH.big, così resta sempre posto per un carico delle altre. Un magazzino che accetta una merce sola si riempie tutto.
// exp = merce già in viaggio verso il magazzino (roomFor), manca = solo quella che c'è.
const WH = { one: 0.5, big: 0.8, keep: 40, small: 30 };
const WH_KINDS = new Set(['warehouse', 'goodsWarehouse']);
function whLimits(b) {
  const cap = CAPS[b.kind].store;
  if (!WH_KINDS.has(b.kind)) return { cap, one: cap, big: cap, keep: 0 };
  let n = 0;
  for (const g in GOODS) if (warehouseTakes(b.kind, g) && b.accept[g] !== false) n++;
  return n <= 1 ? { cap, one: cap, big: cap, keep: 0 }
    : { cap, one: Math.max(WH.one, 1 / n) * cap, big: Math.max(WH.big, 1 - WH.keep * (n - 1) / cap) * cap, keep: WH.keep };
}
function whRoom(b, g, exp) {
  if (!warehouseTakes(b.kind, g) || b.accept[g] === false) return 0;
  const L = whLimits(b), have = (b.store[g] || 0) + (exp ? exp[g] || 0 : 0), tot = sumOf(b.store) + sumOf(b.outbox) + (exp ? sumOf(exp) : 0);
  return Math.max(0, L.keep - have, Math.min(L.one - have, L.big - tot));
}
// pieno = la merce più abbondante non ci sta più
function whFull(b) {
  const L = whLimits(b), tot = sumOf(b.store) + sumOf(b.outbox);
  if (tot >= L.big) return true;
  for (const g in b.store) if (b.store[g] >= L.one) return true;
  return false;
}

// Spazio libero tolta la merce già in arrivo
function roomFor(b, g) {
  if (isWarehouse(b)) return whRoom(b, g, b.expect || {});
  const f = freeFor(b, g);
  if (f <= 0) return 0;
  const exp = b.expect || {};
  if (isProcessor(b)) {   // la parte di g e il deposito intero, tolto quello in arrivo
    const caps = CAPS[b.kind];
    return Math.min(f - (exp[g] || 0), caps.input - sumOf(b.input) - sumOf(exp));
  }
  return f - sumOf(exp);
}

function receive(b, g, q) {
  if (b.kind === 'trainStation' || b.kind === 'airport') { b.outbox = b.outbox || {}; addTo(b.outbox, g, q); return; }   // aspetta il treno o l'aereo (trains.js, airport.js)
  if (isProcessor(b) || POWER[b.kind]) addTo(b.input, g, q);
  else addTo(b.store, g, q);
}

function buildingLabel(b) { return b.name ? '"' + b.name + '"' : buildingName(b).toLowerCase(); }

const VAN_STRIPES = { farm: '#3fa34d', warehouse: '#3f6fd9', goodsWarehouse: '#e07b39', textileMill: '#d94f8a', clothingFactory: '#8e5bd1', factory: '#e07b39', bakery: '#8a5a3a',
  dairy: '#8fc6e8', slaughterhouse: '#c83232', charcoalKiln: '#3a3a40', oilWell: '#2b2b33', port: '#2f6fa8', refinery: '#e8c23a', oilPlatform: '#d94141', forestry: '#2f6b2a', sawmill: '#c9a25a', furnitureFactory: '#8a5a3a', cowFarm: '#2b2b33', chickenFarm: '#e8c23a', pigFarm: '#e8899a', sheepFarm: '#c9c4b8' };

// Furgoni: b.van = quanti furgoni dell'edificio sono in giro. I magazzini ne hanno di più
// (portano materie prime alle fabbriche e prodotti ai negozi nello stesso momento).
// Furgoni per edificio (richiesta dell'utente: con la merce pronta ne devono uscire di più, uno dopo
// l'altro): magazzini e porto 4 (uno resta per le richieste), le altre attività 2. La piattaforma
// manda le navi. Escono distanziati (sendGoods) e il secondo solo se c'è un altro carico pronto.
// Ogni edificio parte con 2 furgoni e se ne possono comprare altri fino a 4 (richiesta dell'utente):
// b.vans = quanti ne ha (salvato con l'edificio). Nei magazzini uno resta per le richieste.
const VANS_START = 2, VANS_MAX = 4, VAN_PRICE = 400;
function vanCount(b) { return Math.min(VANS_MAX, b.vans || VANS_START); }
function vansBusy(b) { return (b.van || 0) >= vanCount(b); }
function buyVan(b) {
  if (vanCount(b) >= VANS_MAX) return { msg: TR('Ha già il massimo di {n} furgoni', { n: VANS_MAX }) };
  if (!spend(VAN_PRICE)) return { msg: TR('Fondi insufficienti') };
  b.vans = vanCount(b) + 1;
  game.dirty = true;
  updateHud();
  return { ok: true };
}
function vanOut(b) { b.van = (b.van || 0) + 1; }
function vanHome(b) { b.van = Math.max(0, (b.van || 0) - 1); }

// Il furgone di "from" porta q unità di g a "to" e poi torna indietro
// extra = altre merci nello stesso furgone ({ merce: quantità }): se la destinazione le accetta tutte,
// il furgone parte pieno con merci diverse (richiesta dell'utente: massimizzare il viaggio)
function sendGoods(from, to, g, q, extra) {
  if (bySea(from, to)) return sendByShip(from, to, g, q);   // dal mare o da porto a porto: in nave (vehicles.js)
  const route = findRoute(accessTiles(from), accessTiles(to));
  if (!route) { from.status = blockedByMotorway(accessTiles(from), accessTiles(to)) ? noRouteText(to) : TR('Nessuna strada verso {b}', { b: buildingLabel(to) }); from.retry = 3; return false; }
  // un furgone alla volta dalla stessa entrata: il prossimo parte quando il primo si è allontanato
  // (prima dal magazzino ne uscivano due insieme, uno sopra l'altro)
  const st = route[0];
  if (vehicles.some(o => o.kind === 'van' && o.tiles[0][0] === st[0] && o.tiles[0][1] === st[1] && o.seg < 6 &&
    Math.hypot(vehiclePos(o).mx - o.pts[0][0], vehiclePos(o).my - o.pts[0][1]) < 0.75)) return false;
  const cargo = { [g]: q };
  for (const [g2, q2] of Object.entries(extra || {})) if (q2 > 0 && g2 !== g) cargo[g2] = q2;
  to.expect = to.expect || {};
  for (const [g2, q2] of Object.entries(cargo)) { addTo(from.store, g2, -q2); addTo(to.expect, g2, q2); }
  // turno negozio / trasformatore per la stessa merce (pushGoods): al negozio = tocca all'altro, all'altro = di nuovo libero
  from.shopTurn = from.shopTurn || {};
  for (const g2 of Object.keys(cargo)) { if (SHOPS[to.kind]) from.shopTurn[g2] = 'shop'; else if (isProcessor(to)) from.shopTurn[g2] = 'proc'; }   // a chi è toccato l'ultimo carico
  const total = sumOf(cargo);
  from.status = TR('Furgone in viaggio verso {b}', { b: buildingLabel(to) });
  const fid = from.id, tid = to.id, stripe = VAN_STRIPES[from.kind === 'livestock' ? from.animal : from.kind];
  const farm = from.kind === 'farm';   // la fattoria (fattoria + casa) porta il raccolto con il SUV, non col furgone (09/12, l'utente)
  vanOut(from);
  const pts = routePoints(route, false);
  const park = typeof shopVanReserve === 'function' ? shopVanReserve(to, route, pts) : null;   // supermercato: nel posto di carico (anim.js)
  const v = spawnVehicle({
    kind: 'van', farm, from: fid, to: tid, good: g, load: total, cargo, stripe, tiles: route, pts, speed: VAN_SPEED, lotTile: park ? park.tile : null,
    arrive() {
      const t = game.buildings.get(tid), f = game.buildings.get(fid);
      if (t) for (const [g2, q2] of Object.entries(cargo)) { addTo(t.expect, g2, -q2); receive(t, g2, Math.min(q2, Math.max(0, freeFor(t, g2)))); }
      if (park && t && shopVanIn(park, this)) { if (f) f.status = TR('Furgone di ritorno'); return; }   // scarica nel parcheggio, poi riparte da lì
      if (!f) { if (t) leaveMap({ kind: 'van', farm, stripe }, accessTiles(t)); return; }   // casa del furgone demolita: se ne va
      const back = t && findRoute(accessTiles(t), accessTiles(f));
      if (!back) { vanHome(f); f.status = ''; return; }
      f.status = TR('Furgone di ritorno');
      spawnVehicle({
        kind: 'van', farm, from: fid, load: 0, stripe, tiles: back, pts: routePoints(back, false), speed: VAN_SPEED,
        arrive() { const ff = game.buildings.get(fid); if (ff) { vanHome(ff); ff.status = ''; } },
        cancel() { const ff = game.buildings.get(fid); if (ff) vanHome(ff); },
      });
    },
    cancel() {
      const t = game.buildings.get(tid), f = game.buildings.get(fid);
      for (const [g2, q2] of Object.entries(cargo)) { if (t) addTo(t.expect, g2, -q2); if (f) addTo(f.store, g2, q2); }
      if (f) vanHome(f);
    },
  });
  if (park && v) lotOf(to).res[park.spot] = v;   // posto prenotato finché il furgone è in viaggio
  return true;
}

// Manda la merce pronta: prova le destinazioni scelte, in ordine, e manda la merce più
// abbondante che la destinazione accetta (con personale e posto libero)
// Un edificio accetta questo tipo di merce? (senza guardare se è pieno)
function takesGood(b, g) {
  if (b.kind === 'exportHub') return hubNeed(g) > 0;   // orders.js
  if (isWarehouse(b)) return warehouseTakes(b.kind, g) && b.accept[g] !== false;
  if (isProcessor(b)) return usesInput(b, g);
  if (SHOPS[b.kind]) return shopSells(b.kind, g);
  if (POWER[b.kind]) return POWER[b.kind].fuel === g;
  return false;
}

// ---------- Distribuzione per merce ----------
// b.split[g] = { idDestinazione: percentuale } (somma 100). Senza split la merce va a chi la
// accetta (come prima). Con lo split va solo alle destinazioni con percentuale > 0, in proporzione:
// b.sent[g][id] conta quanto è già partito (con un po' di oblio, così conta il periodo recente).
function splitOf(b, g) {
  const sp = b.split && b.split[g];
  if (!sp) return null;
  const ids = Object.keys(sp).map(Number).filter(id => sp[id] > 0 && b.dests.includes(id));
  return ids.length ? { sp, ids } : null;
}
// A quale destinazione tocca adesso la merce g (tra quelle che la possono ricevere ora)
function splitTarget(b, g, canNow) {
  const s = splitOf(b, g);
  if (!s) return null;
  const sent = (b.sent && b.sent[g]) || {};
  const tot = s.ids.reduce((a, id) => a + (sent[id] || 0), 0);
  let best = null, bd = -Infinity;
  for (const id of s.ids) {
    const to = game.buildings.get(id);
    if (!to || !canNow(to)) continue;
    const d = s.sp[id] / 100 * tot - (sent[id] || 0) + s.sp[id] / 1000;   // chi è più indietro; a parità la parte più grande
    if (d > bd) { best = id; bd = d; }
  }
  return best === null ? -1 : best;   // -1 = nessuna delle sue destinazioni può ricevere adesso
}
function noteSent(b, g, id, q) {
  b.sent = b.sent || {};
  const m = b.sent[g] = b.sent[g] || {};
  for (const k of Object.keys(m)) m[k] *= 0.9;
  m[id] = (m[id] || 0) + q;
}
// Pulizia quando cambia l'elenco delle destinazioni
function cleanSplit(b) {
  if (!b.split) return;
  for (const [g, sp] of Object.entries(b.split)) {
    const ws = b.dests.filter(id => { const w = game.buildings.get(id); return w && takesGood(w, g); });
    if (ws.length < 2) { delete b.split[g]; continue; }   // con una sola destinazione non c'è niente da dividere
    for (const id of Object.keys(sp)) if (!ws.includes(+id)) delete sp[id];
    for (const id of ws) if (sp[id] === undefined) sp[id] = 0;   // destinazione nuova: 0%, la si alza con +
    const tot = ws.reduce((t, id) => t + sp[id], 0);
    if (tot > 0 && tot !== 100) {   // tolta una destinazione: si riproporziona a 100
      let left = 100;
      ws.forEach((id, i) => { const v = i === ws.length - 1 ? left : Math.round(sp[id] * 100 / tot); sp[id] = v; left -= v; });
    }
  }
}

function pushGoods(b) {
  b.dests = b.dests.filter(id => game.buildings.has(id));
  if (vansBusy(b) || !b.dests.length || b.retry > 0) return;
  // un furgone resta per le richieste (pullGoods); se l'ultimo viaggio è stato una richiesta tocca a una consegna (25/12: con
  // tanti edifici che chiedono i furgoni non tornavano mai liberi in due e le altre destinazioni restavano senza niente)
  if (isWarehouse(b) && vanCount(b) > 1 && (b.van || 0) >= vanCount(b) - 1 && !b._asked) return;
  if (sumOf(b.store) < VAN_MIN_LOAD) return;   // aspetta di avere un carico
  const loop = to => isWarehouse(b) && isWarehouse(to) && to.dests.includes(b.id);
  let why = '';
  // il centro spedizioni (ordini accettati) passa per primo: prende solo quello che gli ordini chiedono (orders.js)
  let order = b.dests.some(id => { const w = game.buildings.get(id); return w && w.kind === 'exportHub'; })
    ? [...b.dests].sort((p, q) => (game.buildings.get(q).kind === 'exportHub') - (game.buildings.get(p).kind === 'exportHub')) : b.dests;
  // più negozi tra le destinazioni (es. supermercato e centro commerciale): prima il più vuoto, merce in viaggio compresa
  // (18/12: prima il primo della lista prendeva tutto finché aveva posto e il secondo restava sempre senza)
  const shopAt = order.map((id, i) => SHOPS[game.buildings.get(id).kind] ? i : -1).filter(i => i >= 0);
  if (shopAt.length > 1) {
    const load = id => { const w = game.buildings.get(id); return (sumOf(w.store) + sumOf(w.expect || {})) / ((CAPS[w.kind] || {}).store || 100); };
    const sorted = shopAt.map(i => order[i]).sort((p, q) => load(p) - load(q));
    order = [...order]; shopAt.forEach((i, k) => { order[i] = sorted[k]; });
  }
  // magazzino: le destinazioni a turno, si riparte da quella dopo l'ultima servita (25/12: chi stava per primo nella lista
  // prendeva tutti i furgoni finché aveva posto e le ultime restavano senza); il centro spedizioni resta davanti
  if (isWarehouse(b) && b.pushLast != null && order.length > 1) {
    const hubs = order.filter(id => game.buildings.get(id).kind === 'exportHub'), rest = order.filter(id => !hubs.includes(id)), i = rest.indexOf(b.pushLast) + 1;
    order = [...hubs, ...rest.slice(i), ...rest.slice(0, i)];
  }
  for (const id of order) {
    const to = game.buildings.get(id);
    // due magazzini che si mandano la merce a vicenda la farebbero girare all'infinito
    if (loop(to)) { why = why || TR('Due magazzini non possono mandarsi la merce a vicenda'); continue; }
    // a un negozio si porta quello che gli manca di più, agli altri la merce più abbondante
    let best = null, bq = 0, bs = -Infinity;
    for (const [g, q] of Object.entries(b.store)) {
      if (q <= 0 || roomFor(to, g) <= 0) continue;
      // una merce che vogliono sia un negozio sia un trasformatore tra le destinazioni (es. la farina: supermercato e
      // panificio) si alterna: prima andava tutta al supermercato, che stava prima nella lista, e il panificio restava senza.
      // A turno: prima chi la trasforma, poi il negozio, poi di nuovo chi la trasforma (prima il turno valeva solo un
      // minuto: con la farina prodotta piano andava sempre al supermercato e il panificio restava senza)
      if (SHOPS[to.kind] && !splitOf(b, g) && (b.shopTurn || {})[g] !== 'proc' &&
        b.dests.some(id => { const p = game.buildings.get(id); return p && p !== to && isProcessor(p) && p.workers && usesInput(p, g) && roomFor(p, g) >= VAN_MIN_LOAD; })) continue;
      const t = splitTarget(b, g, w => !loop(w) && w.workers && roomFor(w, g) > 0);
      if (t !== null && t !== to.id) continue;   // questa merce ha la sua distribuzione: adesso tocca a un'altra destinazione
      const score = SHOPS[to.kind] ? -((to.store[g] || 0) + ((to.expect || {})[g] || 0)) * 1000 + q : q;
      if (score > bs) { best = g; bq = q; bs = score; }
    }
    if (!best) { why = why || TR('Le destinazioni non accettano questa merce o sono piene'); continue; }
    if (!to.workers) { why = TR('{b} non ha personale', { b: buildingLabel(to) }); continue; }
    const q = Math.min(bq, VAN_CAPACITY, roomFor(to, best));
    // posto libero nel furgone: altre merci che questa destinazione accetta (non quelle che ora toccano a un'altra)
    const extra = {};
    let left = VAN_CAPACITY - q;
    if (!bySea(b, to)) for (const [g, qq] of Object.entries(b.store)) {
      if (left <= 0) break;
      if (g === best || qq <= 0 || roomFor(to, g) <= 0) continue;
      // a un negozio non si aggiunge quello che una fabbrica tra le destinazioni trasforma (es. la farina al panificio)
      if (SHOPS[to.kind] && b.dests.some(id => { const p = game.buildings.get(id); return p && isProcessor(p) && usesInput(p, g); })) continue;
      const t = splitTarget(b, g, w => !loop(w) && w.workers && roomFor(w, g) > 0);
      if (t !== null && t !== to.id) continue;
      const n = Math.min(qq, left, roomFor(to, g));
      if (n > 0) { extra[g] = n; left -= n; }
    }
    // magazzino: niente furgoni quasi vuoti (25/12: metà dei viaggi portava 1-4 pezzi e le altre destinazioni aspettavano);
    // gli avanzi partono lo stesso, ma solo ogni WH.small s
    const wh = isWarehouse(b), few = wh && q + sumOf(extra) < VAN_MIN_LOAD;
    if (few && (game.simT || 0) - (b._few || 0) < WH.small && (game.simT || 0) >= (b._few || 0)) { why = why || ''; continue; }
    if (sendGoods(b, to, best, q, extra)) {
      if (wh) { b.pushLast = to.id; b._asked = false; }
      if (few) b._few = game.simT || 0;
      if (splitOf(b, best)) noteSent(b, best, to.id, q);
      for (const [g, n] of Object.entries(extra)) if (splitOf(b, g)) noteSent(b, g, to.id, n);
      return;
    }
    why = b.status;
  }
  b.status = why;
  if (why) b.retry = 3;
}

// ---------- Destinazioni scelte da sole (15/12, richiesta dell'utente: la produzione con i furgoni funzionava, ma
// bisognava ricordarsi di scegliere ogni destinazione e le attività restavano piene senza dire perché) ----------
// Solo per gli edifici messi dal giocatore (paintTo in input.js): chi chiama useTool (prove, bot) non cambia.
// - attività nuova senza destinazioni: la più vicina che prende la sua merce, poi altre finché ogni merce ha dove
//   andare (es. mucche: latte al caseificio, bovini al macello); magazzino nuovo: il più vicino di ogni tipo
// - edificio nuovo che prende una merce che finora non andava da nessuna parte: diventa la destinazione delle
//   attività vicine (es. fattoria costruita prima del magazzino); i magazzini aggiungono i tipi che non hanno ancora
// Porto, stazione e aeroporto non si scelgono mai da soli (si usano per scelta). Tutto si cambia nel pannello.
const AUTO_DEST = { range: 40, max: 4, maxWh: 12, skip: ['port', 'trainStation', 'airport', 'exportHub'] };
function autoDestRoute(a, b) {
  const A = accessTiles(a), B = accessTiles(b);
  if (!A.length || !B.length) return 1;   // strada non ancora fatta: va bene lo stesso (si vede nel pannello)
  if (bySea(a, b)) return 0;
  return findRoute(A, B) ? 2 : 0;
}
function autoDestTakes(p, w) { const gs = goodsOut(p); return !gs.length || gs.some(g => takesGood(w, g)); }
function autoDestsFor(b) {
  if (!hasShipping(b) || b.dests.length || AUTO_DEST.skip.includes(b.kind)) return [];
  const kinds = destKindsOf(b).filter(k => !AUTO_DEST.skip.includes(k) && !(isWarehouse(b) && isWarehouse({ kind: k })));
  const cand = [...game.buildings.values()].filter(w => w !== b && kinds.includes(w.kind) && distHome(b, w) <= AUTO_DEST.range && autoDestTakes(b, w))
    .map(w => ({ w, d: distHome(b, w), r: autoDestRoute(b, w) })).filter(c => c.r > 0)
    .sort((x, y) => (y.r === 2) - (x.r === 2) || x.d - y.d);
  const out = [];
  if (isWarehouse(b)) {   // il più vicino di ogni tipo (chi ci chiede la merce deve essere tra le destinazioni)
    for (const c of cand) if (out.length < AUTO_DEST.maxWh && !out.some(w => w.kind === c.w.kind)) out.push(c.w);
    return out;
  }
  let left = goodsOut(b);
  for (const c of cand) {
    if (out.length >= AUTO_DEST.max) break;
    if (left.length && !left.some(g => takesGood(c.w, g))) continue;
    out.push(c.w);
    left = left.filter(g => !takesGood(c.w, g));
    if (!left.length) break;
  }
  return out;
}
function autoDestsTo(B) {   // attività vicine che possono mandare la merce al nuovo edificio B
  const out = [];
  if (AUTO_DEST.skip.includes(B.kind)) return out;
  for (const p of game.buildings.values()) {
    if (p === B || !hasShipping(p) || AUTO_DEST.skip.includes(p.kind) || !destKindsOf(p).includes(B.kind)) continue;
    if (distHome(p, B) > AUTO_DEST.range || p.dests.includes(B.id) || p.dests.length >= (isWarehouse(p) ? AUTO_DEST.maxWh : AUTO_DEST.max)) continue;
    if (isWarehouse(p)) {
      if (isWarehouse(B) || p.dests.some(id => { const w = game.buildings.get(id); return w && w.kind === B.kind; })) continue;
      if (!goodsOut(p).some(g => takesGood(B, g))) continue;
    } else {
      const ws = p.dests.map(id => game.buildings.get(id)).filter(Boolean);
      // solo merce che finora non andava da nessuna parte; per chi la trasforma anche quella che andava solo ai negozi
      // (20/12, partite del bot: la farina andava al supermercato e il panificio costruito dopo non la riceveva mai)
      const proc = isProcessor(B);
      if (!goodsOut(p).some(g => takesGood(B, g) && !ws.some(w => takesGood(w, g) && !(proc && SHOPS[w.kind])))) continue;
    }
    if (autoDestRoute(p, B) > 0) out.push(p);
  }
  // un secondo supermercato (o una seconda fabbrica) che nessuno rifornisce: il magazzino più vicino, se non c'è chi fa
  // la merce che prende (25/12, partite del bot: il magazzino ne aveva già uno e quello nuovo restava vuoto per sempre)
  if (!out.length && !isWarehouse(B) && ![...game.buildings.values()].some(p => p.dests && p.dests.includes(B.id))) {
    let best = null, bs = Infinity;
    for (const p of game.buildings.values()) {
      if (p === B || !hasShipping(p) || AUTO_DEST.skip.includes(p.kind) || !destKindsOf(p).includes(B.kind)) continue;
      const d = distHome(p, B), sc = d + (isWarehouse(p) ? 0 : 1000);
      if (d > AUTO_DEST.range || sc >= bs || !goodsOut(p).some(g => takesGood(B, g)) || autoDestRoute(p, B) <= 0) continue;
      best = p; bs = sc;
    }
    if (best) out.push(best);
  }
  return out;
}
// chiamata da paintTo appena il giocatore mette un edificio; restituisce le coppie [da, a] collegate
function autoDests(B) {
  if (!B || !game.buildings.has(B.id) || !BUILDINGS[B.kind] || isHome(B)) return [];
  const made = [];
  if (B.kind === 'exportHub' && typeof orderLink === 'function') for (const o of ordersActive()) orderLink(o);   // ordini già accettati (orders.js)
  for (const w of autoDestsFor(B)) { B.dests.push(w.id); made.push([B, w]); }
  if (made.length) cleanSplit(B);
  for (const p of autoDestsTo(B)) { p.dests.push(B.id); cleanSplit(p); made.push([p, B]); }
  if (made.length) {
    const txt = made.slice(0, 2).map(([a, b]) => buildingName(a) + ' → ' + buildingName(b)).join(', ') + (made.length > 2 ? ' (+' + (made.length - 2) + ')' : '');
    toast(TR('Merce collegata: {list}. La cambi nel pannello, scheda Spedizioni.', { list: txt }), 4500, 'ok');
  }
  return made;
}

// Merci che chi le trasforma (con i lavoratori) può ancora ricevere: una volta per passo di simulazione (22/12: prima ogni
// negozio, per ogni merce, guardava tutti gli edifici della città; con 4900 edifici un passo costava 130 ms)
const PROC_ROOM = { t: NaN, n: -1, set: null };
function procRoomGoods() {
  const now = game.simT || 0;
  if (PROC_ROOM.set && PROC_ROOM.t === now && PROC_ROOM.n === game.buildings.size) return PROC_ROOM.set;
  const set = new Set();
  for (const p of game.buildings.values()) {
    if (!isProcessor(p) || !p.workers) continue;
    for (const g of activeInputs(p)) if (!set.has(g) && roomFor(p, g) >= VAN_MIN_LOAD) set.add(g);
  }
  PROC_ROOM.t = now; PROC_ROOM.n = game.buildings.size; PROC_ROOM.set = set;
  return set;
}

// Merci che servono a un edificio: materie prime delle ricette attive o merce da vendere
function wantedGoods(b) {
  // il supermercato lascia la precedenza a chi la merce la trasforma (es. la farina al panificio)
  if (SHOPS[b.kind]) { const proc = procRoomGoods(); return Object.keys(GOODS).filter(g => shopSells(b.kind, g) && !proc.has(g)); }
  if (POWER[b.kind]) return POWER[b.kind].fuel ? [POWER[b.kind].fuel] : [];
  return Object.keys(GOODS).filter(g => usesInput(b, g));
}

// Chiede ai suoi magazzini (quelli che lo hanno come destinazione) quello che serve (un furgone alla volta, ogni qualche secondo)
function pullGoods(b) {
  if (b.pullTimer > 0 || !b.workers) return;
  b.pullTimer = 3;
  // i magazzini che lo riforniscono, prima di tutto il resto: senza, non serve sapere cosa vuole
  const srcs = [];
  for (const w of game.buildings.values()) if (isWarehouse(w) && w.workers && (w.dests || []).includes(b.id)) srcs.push(w);
  if (!srcs.length) return;
  // prima quello che manca di più; a parità si va a turno (altrimenti un negozio vuoto
  // chiederebbe sempre le prime merci della lista, es. le verdure, e mai pasta o formaggi)
  const list = wantedGoods(b), n = list.length, turn = b.pullTurn = ((b.pullTurn || 0) + 1) % Math.max(1, n);
  const have = g => (b.input || b.store)[g] || 0;
  const order = g => (list.indexOf(g) - turn + n) % n;
  const wanted = list.filter(g => roomFor(b, g) >= VAN_MIN_LOAD).sort((x, y) => have(x) - have(y) || order(x) - order(y));
  if (!wanted.length) return;
  for (const w of srcs) {
    // solo dai magazzini che hanno scelto questo edificio come destinazione (richiesta dell'utente:
    // prima il supermercato prendeva da qualsiasi magazzino anche se non era stato selezionato)
    if (vansBusy(w)) continue;
    const can = (x, n) => (w.store[x] || 0) >= n && !(splitOf(w, x) && !(w.split[x][b.id] > 0));
    let g = wanted.find(x => can(x, VAN_MIN_LOAD));   // prima un carico vero, gli avanzi ogni tanto (WH.small)
    const few = !g; if (few && !((game.simT || 0) - (w._few || 0) < WH.small && (game.simT || 0) >= (w._few || 0))) g = wanted.find(x => can(x, 1));
    if (!g) continue;
    if (sendGoods(w, b, g, Math.min(w.store[g], VAN_CAPACITY, roomFor(b, g)))) { w._asked = true; if (few) w._few = game.simT || 0; return; }
  }
}

// ---------- Produzione ----------
// Il deposito della fattoria tiene sempre almeno due raccolti: così il raccolto non viene
// tagliato e più campi = più produzione, in proporzione (richiesta dell'utente)
function farmCap(f) { return Math.max(CAPS.farm.store, 2 * (f.fields || 0) * FARM.yieldPerField); }
function updateFarm(f, dt) {
  // cresce solo se ha campi, personale e posto in inventario; più personale = più veloce
  const staff = staffOf(f) * gridBoost(f) * upBoost(f) * waterFactor(f) * busBoost(f) * cropMul() * pollCrop(f) * strikeMul();   // sciopero (protest.js)   // stagione e pioggia (weather.js), aria inquinata (pollution.js)
  const cap = farmCap(f), crop = (f.fields || 0) * FARM.yieldPerField;
  f.full = sumOf(f.store) + crop > cap;   // non c'è posto per il prossimo raccolto intero: si aspetta
  if (f.fields > 0 && staff > 0 && !f.full) {
    const before = Math.floor(f.growth * 4);
    f.growth += dt / FARM.cycleSec * staff;
    if (f.growth >= 1) {
      f.growth = 0;
      addTo(f.store, f.crop, crop); noteMade(f.crop, crop);
    }
    if (Math.floor(f.growth * 4) !== before) requestDraw();
  }
  pushGoods(f);
}

// Allevamenti: con il personale, ogni tanto producono latte, uova, lana e animali per il macello
// Alberi (tile di bosco) entro "radius" tile dall'azienda forestale
function treesNear(b, radius) {
  const d = BUILDINGS[b.kind];
  let n = 0;
  for (let y = b.ay - radius; y < b.ay + d.h + radius; y++)
    for (let x = b.ax - radius; x < b.ax + d.w + radius; x++)
      if (inMap(x, y) && game.map[y][x].type === T.FOREST) n++;
  return n;
}

// Giacimento di petrolio sotto il tile: 0 = niente, 1 = ricchissimo (sempre uguale per la mappa).
// In mare ce n'è di più che a terra.
function oilAt(x, y) {
  if (!inMap(x, y)) return 0;
  const v = fbm(x / 11, y / 11, (game.seed || 0) * 7 + 31);
  const thr = game.map[y][x].type === T.WATER ? 0.63 : 0.69;   // più alta = più raro (richiesta dell'utente: prima c'era petrolio quasi ovunque)
  return Math.max(0, Math.min(1, (v - thr) / 0.12));
}
// Quanto produce un pozzo o una miniera secondo il giacimento sotto (0..1): anche ai bordi della macchia almeno il 35%
// (0.39.0: prima in proporzione, e un pozzo sul bordo del giacimento non faceva quasi niente)
function depositMul(v) { return v > 0 ? 0.35 + 0.65 * Math.min(1, v) : 0; }
function oilUnder(kind, ax, ay) {
  const fp = footprint(kind, ax, ay);
  return fp.reduce((a, p) => a + oilAt(p.x, p.y), 0) / fp.length;
}

// Personale: chi non prende lavoratori dalle case (la piattaforma) lavora sempre a pieno.
// Con la corrente della rete elettrica si lavora più in fretta.
// quanto lavora: 1 con i lavoratori di base, fino a 1 + JOB_BONUS con tutti i posti pieni (0.49.0, config.js)
function staffOf(b) {
  if (b.fire || b.dmg) return 0;   // in fiamme o danneggiato (events.js) non lavora
  const base = jobsBase(b); if (!base) return 1;
  const w = b.workers || 0, all = jobsOf(b);
  return Math.min(1, w / base) + (all > base ? JOB_BONUS * Math.max(0, Math.min(1, (w - base) / (all - base))) : 0);
}
function canUpgrade(b) { return b.kind === 'farm' || !!natureOf(b) || isProcessor(b) || !!SCHOOLS[b.kind]; }   // scuole: ampliamento = più posti (0.49.0)
function upBoost(b) { return UPGRADE.speed[Math.min(UPGRADE.max, (b && b.level) || 0)]; }
function upgradeCost(b) { const l = b.level || 0; return l >= UPGRADE.max ? 0 : Math.round(BUILDINGS[b.kind].cost * UPGRADE.cost[l] / 10) * 10; }
function buyUpgrade(b) {
  if (!canUpgrade(b)) return { msg: TR('Questo edificio non si può migliorare') };
  if ((b.level || 0) >= UPGRADE.max) return { msg: TR('Già al massimo dei miglioramenti') };
  if (!spend(upgradeCost(b))) return { msg: TR('Fondi insufficienti') };
  b.level = (b.level || 0) + 1;
  game.dirty = true; updateHud(); requestDraw();
  return { ok: true, msg: TR('{b}: miglioramento {n} di {m}', { b: buildingLabel(b), n: b.level, m: UPGRADE.max }) };
}
function gridBoost(b) { return 1 + GRID.boost * ((b && b.powered) || 0); }   // con la corrente si lavora più in fretta

function updateLivestock(b, dt) {
  const L = natureOf(b), cap = CAPS[b.kind].store;
  let staff = staffOf(b) * gridBoost(b) * upBoost(b) * waterFactor(b) * busBoost(b) * strikeMul();
  if (L.oil) {   // pozzo e piattaforma: in proporzione al giacimento sotto
    if (b.oil === undefined) b.oil = oilUnder(b.kind, b.ax, b.ay);
    staff *= depositMul(b.oil) * (typeof rsMineMul === 'function' ? rsMineMul() : 1);   // centro di ricerca geologica (research.js)
    b.noInput = !b.oil;
  }
  if (L.ore) {   // miniera: in proporzione al giacimento di minerale sotto (heavy.js)
    if (b.ore === undefined) b.ore = oreUnder(b.kind, b.ax, b.ay);
    staff *= depositMul(b.ore) * (typeof rsMineMul === 'function' ? rsMineMul() : 1);
    b.noInput = !b.ore;
  }
  if (L.sea) {   // porto di pesca: più mare aperto intorno = più pesce (fishing.js)
    if (!(b.seaTimer > 0)) { b.sea = seaNear(b, L.radius); b.seaTimer = 10; }
    b.seaTimer -= dt;
    staff *= seaRatio(b, L) * fishMul();   // d'inverno un po' meno, nel temporale niente (weather.js)
    b.noInput = !b.sea;
  }
  if (L.trees) {   // azienda forestale: più bosco nella zona = più legno (100% con L.trees tile, fino a +50%)
    if (!(b.treeTimer > 0)) { b.trees = treesNear(b, L.radius); b.treeTimer = 5; }
    b.treeTimer -= dt;
    staff *= forestRatio(b, L);
    b.noInput = !b.trees;
  }
  // ogni prodotto ha la sua parte del deposito e si lavora finché ce n'è uno che ci sta (25/12: i bovini che nessuno
  // ritirava riempivano tutto e si fermava anche il latte)
  const outs = Object.keys(L.out), part = Math.floor(cap / outs.length);
  b.full = outs.every(g => (b.store[g] || 0) >= part) || sumOf(b.store) >= cap;
  if (L.trees) forestTick(b, L, dt, staff > 0 && !b.full);
  if (L.sea) fishingTick(b, dt, staff > 0 && !b.full && !stormy());   // il peschereccio esce a pescare (fishing.js)   // boscaioli che tagliano gli alberi (forest.js)
  if (staff > 0 && !b.full) {
    b.growth = (b.growth || 0) + dt / L.every * staff;
    if (b.growth >= 1) {
      b.growth = 0;
      for (const [g, q] of Object.entries(L.out)) { const n = Math.min(q, part - (b.store[g] || 0), cap - sumOf(b.store)); if (n > 0) { addTo(b.store, g, n); noteMade(g, n); } }
    }
  }
  pushGoods(b);
}

// Trasformatori: a ogni ciclo ogni ricetta attiva con le materie prime fa 1 prodotto
const PROC_ONE = 0.6;
function updateProducer(b, dt) {
  const staff = staffOf(b) * gridBoost(b) * upBoost(b) * waterFactor(b) * busBoost(b) * strikeMul() * (typeof techBoost === 'function' ? techBoost() : 1);   // università tecnica (healthedu.js)
  const cap = CAPS[b.kind].store, noRoom = sumOf(b.store) >= cap;
  b.full = noRoom || !!b._stuck;
  if (staff > 0 && !noRoom) {
    b.work += dt * staff / PRODUCE_TICK[b.kind];
    if (b.work >= 1) {
      b.work -= 1;
      let made = 0;
      // le ricette fanno a turno a partire da una diversa ogni ciclo: altrimenti le prime
      // (es. tavoli e sedie) userebbero sempre tutte le assi e letti e cucine non si farebbero mai
      const R = RECIPES[b.kind], start = (b.turn || 0) % R.length;
      b.turn = start + 1;
      // con più ricette accese un prodotto solo occupa al massimo PROC_ONE del deposito: se nessuno lo ritira gli altri
      // si fanno lo stesso (25/12)
      const most = R.filter(r => b.recipes[r.out] !== false).length > 1 ? Math.ceil(cap * PROC_ONE) : cap;
      let stuck = false;
      for (let k = 0; k < R.length; k++) {
        const r = R[(start + k) % R.length];
        if (b.recipes[r.out] === false || sumOf(b.store) >= cap) continue;
        if (!Object.entries(r.in).every(([g, n]) => (b.input[g] || 0) >= n)) continue;
        if ((b.store[r.out] || 0) >= most) { stuck = true; continue; }
        for (const [g, n] of Object.entries(r.in)) { addTo(b.input, g, -n); noteUsed(g, n); }
        addTo(b.store, r.out, 1); noteMade(r.out, 1);
        made++;
      }
      b.noInput = made === 0 && !stuck;
      b._stuck = made === 0 && stuck;
      b.full = sumOf(b.store) >= cap || b._stuck;
    }
  }
  pushGoods(b);
  pullGoods(b);
}

// Supermercato: gli abitanti delle case vicine comprano; le tasse vanno al giocatore
function updateShop(b, dt) {
  const S = SHOPS[b.kind];
  const staff = staffOf(b) * waterFactor(b) * busBoost(b) * strikeMul();
  pullGoods(b);
  if (!staff) return;
  b.work += dt * staff / S.tick;
  if (b.work < 1) return;
  b.work -= 1;
  sellToCustomers(b, S);
}
// Clienti = abitanti entro S.radius; ne compra S.buyRate per volta; solo le merci che `ok` accetta
// Clienti di un negozio = abitanti delle case entro il raggio (i ricchi contano doppio). 13/12: ogni negozio guardava
// tutti gli edifici della città a ogni vendita; ora le case vicine si ricordano per CUST_KEEP secondi di gioco (o finché
// non cambia il numero degli edifici) e si rilegge solo quanti ci abitano.
const CUST_KEEP = 5;
function customersNear(b, radius) {
  // 0.60.0: le case vicine si rifanno solo quando le case della città cambiano davvero (homesIndex, game.js), e
  // cercandole nella griglia: prima ogni 5 secondi tutti i negozi insieme riguardavano tutti gli edifici (uno scatto)
  let m = b._cust;
  const H = homesIndex();
  if (!m || m.r !== radius || m.v !== H.ver || m.map !== game.map) m = b._cust = { r: radius, v: H.ver, map: game.map, homes: homesWithin(b, radius) };
  let c = 0;
  for (const h of m.homes) c += (h.residents || 0) * luxBuy(h);
  return c;
}
function sellToCustomers(b, S, ok) {
  b.sold = b.sold || 0; b.taxes = b.taxes || 0;
  const customers = customersNear(b, S.radius);   // i ricchi comprano il doppio
  b.customers = customers;
  let buys = Math.ceil(customers * S.buyRate * (typeof happyBuy === 'function' ? happyBuy() : 1));   // gente felice compra di più (city.js)
  const goods = Object.keys(b.store).filter(g => !ok || ok(g));
  b.empty = customers > 0 && !goods.length;
  let i = b.cursor || 0;
  while (buys > 0 && sumOf(b.store) > 0) {
    const g = goods[i++ % goods.length];
    if (!b.store[g]) continue;
    addTo(b.store, g, -1);
    const tax = Math.max(1, Math.round(GOODS[g].price * taxRate()));
    game.money += tax; b.taxes += tax; b.sold++; buys--; noteSold(g, 1); noteMoney('taxes', tax);
  }
  b.cursor = i;
  // pezzi venduti al minuto per abitante servito (media mobile): la felicità "Spesa" guarda se basta (city.js)
  const sold = b.sold - (b._soldPrev || 0); b._soldPrev = b.sold;
  const perMin = sold * 60 / (S.tick || 10);
  b.sRate = b.sRate == null ? perMin : b.sRate * 0.85 + perMin * 0.15;
  updateHud();
}
// imposte sul lavoro: chi lavora paga, in proporzione alla barra delle tasse
function incomeTaxTick(dt) {
  const g = game.grid = game.grid || { billTimer: GRID.billEvery, bills: 0 };
  g.incomeT = (g.incomeT == null ? INCOME_TAX.every : g.incomeT) - dt;
  if (g.incomeT > 0) return;
  g.incomeT += INCOME_TAX.every;
  let w = 0; for (const h of game.buildings.values()) if (isHome(h)) w += h.employed || 0;
  const pay = Math.round(w * INCOME_TAX.perWorker * taxRate() / TAX_RATE);
  g.lastIncome = pay;
  if (pay) { game.money += pay; noteMoney('income', pay); updateHud(); }
}

// Centrali: producono energia per la rete (la centrale a carbone solo se ha carbone da bruciare)
function updatePower(b, dt) {
  const P = POWER[b.kind], staff = staffOf(b);
  let out = 0;
  if (staff > 0) {
    if (P.waste) out = b.wasteBurn ? P.out * Math.min(1, staff) : 0;
    else if (P.fuel) {
      b.burnLeft = (b.burnLeft || 0) - dt * staff;
      if (b.burnLeft <= 0 && (b.input[P.fuel] || 0) >= 1) { addTo(b.input, P.fuel, -1); noteUsed(P.fuel, 1); b.burnLeft += P.burn; }
      b.burnLeft = Math.max(b.burnLeft, 0);
      if (b.burnLeft > 0) out = P.out * Math.min(1, staff);
      b.noInput = !b.burnLeft && !b.input[P.fuel];
    } else {
      const lvl = P.perLevel ? Math.min(P.max, P.out + P.perLevel * game.map[b.ay][b.ax].elev) : P.out;   // eolica: in alto c'è più vento
      out = lvl * Math.min(1, staff) * (b.kind === 'solarPlant' ? solarMul() : b.kind === 'windPlant' ? windMul() : P.hydro ? hydroMul() : 1);   // sole, nuvole e vento (weather.js); acqua del fiume (energy.js)
      if (P.nuclear && !nuclearTick(b, dt)) out = 0;   // combustibile e guasti della centrale nucleare (energy.js)
      if (P.geo) { if (b.geo === undefined) b.geo = geoUnder(b.kind, b.ax, b.ay); out *= depositMul(b.geo) * (typeof rsMineMul === 'function' ? rsMineMul() : 1); }   // calore del sottosuolo (powergrid.js)
      if (P.gas) gasTick(b, dt);   // il gas si paga mentre lavora
    }
  }
  b.power = Math.round(out);
  pullGoods(b);
  return out;
}

// ---------- Corrente: bassa e alta tensione (richiesta dell'utente) ----------
// BASSA tensione: sotto ogni strada c'è il cavo (strade vicine = stesso cavo) e i pali di legno
// (entro ELEC.poleRange tra loro) la portano dove le strade non arrivano. Case, attività e centrali
// sono attaccate se hanno una strada accanto o un palo entro ELEC.poleReach (`b.lv` = pezzo di rete).
// Le centrali (solare, eolica, carbone) danno corrente a bassa tensione: bastano per la città vicina.
// ALTA tensione: i tralicci (entro ELEC.pylonRange tra loro, `b.hv`); un traliccio sul bordo della
// mappa porta fuori. La SOTTOSTAZIONE (strada + lavoratori) collega un pezzo di bassa tensione a un
// traliccio entro ELEC.linkRange: così si porta corrente da lontano e si compra/vende fuori mappa.
// La forma delle reti si ricalcola quando cambia qualcosa (game.elecVer) e ogni 2 s;
// i "sistemi" (bassa + alta unite dalle sottostazioni che lavorano) a ogni passo.
function isConsumer(b) { const d = BUILDINGS[b.kind]; return (!d.infra || !!d.pwr) && !POWER[b.kind] && !d.water && b.kind !== 'substation'; }   // pwr: l'antenna radio non ha lavoratori ma consuma (telecom.js)
function consumerDemand(b, law = lawFx('power')) { return (isHome(b) ? (b.residents || 0) * GRID.perResident * heatMul() : GRID.perBusiness * (BUILDINGS[b.kind].use || 1)) * law; }   // use: gli uffici consumano di più (offices.js)   // risparmio energetico (laws.js)   // d'inverno il riscaldamento (weather.js)
function elecChanged() { if (typeof game !== 'undefined') game.elecVer = (game.elecVer || 0) + 1; }
function lvTile(x, y) {   // il tile porta la bassa tensione: strade (non binari) e pali
  const t = game.map[y][x];
  return cablePath(t) || (t.building && t.building.kind === 'pole');
}
// strade con i cavi sotto: asfalto, senso unico, autostrada. Le strade di terra e i binari no (richiesta
// dell'utente): chi sta solo su una strada di terra va collegato con i pali della luce
function cablePath(t) { return !!t.path && netOf(t.path) === 'road' && t.path !== 'dirt';
}
// albero più corto tra punti vicini (per i fili): [[a, b], ...] e unione nel union-find
function wireTree(list, range, unite) {
  const edges = [], R2 = range * range, out = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], d2 = (a.ax - b.ax) ** 2 + (a.ay - b.ay) ** 2;
    if (d2 <= R2) edges.push([d2, a, b]);
  }
  edges.sort((p, q) => p[0] - q[0]);
  for (const [, a, b] of edges) if (unite(a, b)) out.push([a, b]);
  return out;
}
function buildElecNets() {
  const N = game.size, all = [...game.buildings.values()];
  const pylons = all.filter(b => b.kind === 'pylon'), poles = all.filter(b => b.kind === 'pole');
  // --- bassa tensione: union-find sui tile
  const par = new Map();
  const find = k => { let r = k; while (par.has(r) && par.get(r) !== r) r = par.get(r); par.set(k, r); return r; };
  const unite = (a, b) => { const ra = find(a), rb = find(b); if (ra === rb) return false; par.set(ra, rb); return true; };
  for (const k of game.pathKeys) {
    const x = k % N, y = (k - x) / N;
    if (!lvTile(x, y)) continue;
    find(k);
    if (x + 1 < N && lvTile(x + 1, y)) unite(k, k + 1);
    if (y + 1 < N && lvTile(x, y + 1)) unite(k, k + N);
  }
  for (let br of game.bridges.values()) {   // ponti e tunnel: il cavo passa da una testa all'altra
    if (br.open) continue;
    const [x1, y1] = bridgeTile(br, br.n), R0 = bridgeRoot(br); if (R0 !== br) br = { x0: R0.x0, y0: R0.y0 };   // ponte che gira per aria: dalla prima testa a terra
    if (lvTile(br.x0, br.y0) && lvTile(x1, y1)) unite(br.y0 * N + br.x0, y1 * N + x1);
  }
  for (const [x0, y0, x1, y1] of (typeof rampEnds === 'function' ? rampEnds() : [])) if (lvTile(x0, y0) && lvTile(x1, y1)) unite(y0 * N + x0, y1 * N + x1);   // curve e rampe (ramps.js)
  const key = b => b.ay * N + b.ax;
  for (const p of poles) find(key(p));
  const lvWires = wireTree(poles, ELEC.poleRange, (a, b) => unite(key(a), key(b)));
  for (const p of poles) {   // traversa di traverso rispetto ai fili
    let sx = 0, sy = 0;
    for (const [a, b] of lvWires) if (a === p || b === p) { sx += Math.abs(a.ax - b.ax); sy += Math.abs(a.ay - b.ay); }
    p.armV = sx >= sy;
  }
  const lvLinks = [];   // palo -> strada vicina / edificio attaccato al palo
  for (const p of poles) {   // il palo prende il cavo della strada vicina
    let best = null, bd = Infinity;
    for (let dy = -ELEC.poleReach; dy <= ELEC.poleReach; dy++) for (let dx = -ELEC.poleReach; dx <= ELEC.poleReach; dx++) {
      const x = p.ax + dx, y = p.ay + dy;
      if (!inMap(x, y) || !cablePath(game.map[y][x])) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    p.feed = null; p._road = best; p._bd = bd;
  }
  // il palo scende sotto terra fino al cavo della strada (niente filo in mezzo alla strada: all'utente non piaceva).
  // Il pozzetto lo ha UN solo palo per fila di pali e per strada: il più vicino (richiesta dell'utente)
  const feeder = new Map();
  for (const p of poles) {
    if (!p._road) continue;
    const k = find(key(p)) + '|' + find(p._road[1] * N + p._road[0]);
    const cur = feeder.get(k);
    if (!cur || p._bd < cur._bd) feeder.set(k, p);
  }
  for (const p of feeder.values()) p.feed = [Math.sign(p._road[0] - p.ax), Math.sign(p._road[1] - p.ay)];
  for (const p of poles) if (p._road) unite(key(p), p._road[1] * N + p._road[0]);
  // edifici: strada accanto (cavo sotto la strada) o palo vicino
  for (const b of all) {
    b.lv = null;
    if (b.kind === 'pylon' || b.kind === 'pole' || BUILDINGS[b.kind].water) continue;
    const d = dimsOf(b);
    for (let y = b.ay - 1; y <= b.ay + d.h && b.lv == null; y++) for (let x = b.ax - 1; x <= b.ax + d.w; x++) {
      const side = (y === b.ay - 1 || y === b.ay + d.h) !== (x === b.ax - 1 || x === b.ax + d.w);   // solo i 4 lati, non gli angoli
      if (!side || !inMap(x, y) || !cablePath(game.map[y][x])) continue;
      b.lv = find(y * N + x); break;
    }
    if (b.lv == null) {
      let best = null, bd = Infinity;
      for (const p of poles) { const dd = distToBuilding(b, p.ax, p.ay); if (dd <= ELEC.poleReach && dd < bd) { best = p; bd = dd; } }
      if (best) { b.lv = find(key(best)); lvLinks.push([best, b]); }
    }
  }
  for (const b of all) if (b.lv != null) b.lv = find(b.lv);   // radici finali (le unioni dopo possono averle cambiate)
  // --- alta tensione: tralicci
  const hpar = new Map(pylons.map(p => [p.id, p.id]));
  const hfind = i => { while (hpar.get(i) !== i) { hpar.set(i, hpar.get(hpar.get(i))); i = hpar.get(i); } return i; };
  const wires = wireTree(pylons, ELEC.pylonRange, (a, b) => { const ra = hfind(a.id), rb = hfind(b.id); if (ra === rb) return false; hpar.set(ra, rb); return true; });
  for (const p of pylons) {   // le mensole di traverso rispetto ai fili
    let sx = 0, sy = 0;
    for (const [a, b] of wires) if (a === p || b === p) { sx += Math.abs(a.ax - b.ax); sy += Math.abs(a.ay - b.ay); }
    p.armV = sx >= sy;
  }
  const hvNets = new Map();
  for (const p of pylons) {
    p.hv = hfind(p.id);
    if (!hvNets.has(p.hv)) hvNets.set(p.hv, { pylons: 0, outside: false, lines: 0, edge: [] });
    const n = hvNets.get(p.hv); n.pylons++;
    if (p.ax === 0 || p.ay === 0 || p.ax === N - 1 || p.ay === N - 1) {   // lines = linee verso fuori (ognuna porta ELEC.lineCap, powergrid.js):
      n.outside = true;                                                     // due tralicci sul bordo vicini tra loro sono la stessa linea
      if (!n.edge.some(q => Math.max(Math.abs(q.ax - p.ax), Math.abs(q.ay - p.ay)) <= ELEC.pylonRange)) { n.edge.push(p); n.lines++; }
    }
  }
  const links = [];   // traliccio -> sottostazione
  for (const s of all) {
    if (s.kind !== 'substation') continue;
    s.hv = null;
    let best = null, bd = Infinity;
    for (const p of pylons) { const d = distToBuilding(s, p.ax, p.ay); if (d <= ELEC.linkRange && d < bd) { best = p; bd = d; } }
    if (best) { s.hv = best.hv; links.push([best, s]); }
  }
  game.elec = { ver: game.elecVer || 0, hvNets, wires, links, lvWires, lvLinks, systems: new Map(), timer: 0 };
  if (typeof cableBuild === 'function') cableBuild(game.elec, all, poles, find);   // i cavi come grafo, per i limiti (powergrid.js)
}
// sottostazione che lavora: attaccata ai due lati, alta (traliccio) e bassa tensione (strada accanto o palo
// della luce vicino). Niente lavoratori e niente strada obbligatoria: va da sola (richiesta dell'utente)
function substationWorks(s) { return s.lv != null && s.hv != null && !s.dmg; }   // danneggiata (blackout, events.js): non passa corrente
function systemOf(b) {
  if (!game.elec) return null;
  const k = b.kind === 'pylon' ? 'H' + b.hv : b.lv != null ? 'L' + b.lv : b.hv != null ? 'H' + b.hv : null;
  return k ? game.elec.systems.get(game.elec.sysOf.get(k)) || null : null;
}
const GRID_EVERY = 0.3;
// (0.68.0) Le reti di corrente e acqua si rifacevano da capo ogni 2 secondi anche se non era cambiato niente: in una
// città di 8000 edifici 20 ms l'una, uno scatto. Quando qualcosa cambia davvero lo dice elecVer (e si rifanno subito);
// il giro ogni 2 secondi è solo una sicurezza: nelle città grandi ora guarda prima una somma di controllo (netStamp:
// edifici con posto e rotazione, sottostazioni guaste, centrali accese, strade, terreno, ponti, tubi) e se è uguale non
// rifà niente; comunque un giro vero ogni NET_FORCE secondi.
const NET_FORCE = 20;
function netStamp() {
  let s = 0;
  for (const b of game.buildings.values()) {
    s = (Math.imul(s, 0x9E3779B1) + b.id * 73 + b.ax * 8191 + b.ay * 131 + (b.rot || 0)) | 0;
    if (b.kind === 'substation') s = (s + (b.dmg ? 7 : 0) + (b.build ? 11 : 0) + (b.fire ? 13 : 0)) | 0;
    else if (POWER[b.kind] && b.power > 0) s = (s + 17) | 0;
  }
  return s + '|' + simMemoKey() + '|' + (game.elecVer || 0) + '|' + (game.pipes ? game.pipes.size : 0) + '|' + elecCapOn() + !!window.__noCableCap;
}
// true = la rete N (game.elec o game.water) va rifatta: è passato il suo tempo ed è cambiato qualcosa
function netDue(N, dt) {
  N.age = (N.age || 0) + dt;
  if ((N.timer -= dt) > 0 || !heavyTurn()) return false;
  if (game.buildings.size < HEAVY_MIN || window.__noNetStamp) return true;
  const s = netStamp();
  if (N.stamp === undefined) { N.stamp = s; N.timer = 2; return false; }   // appena fatta
  if (N.stamp === s && N.age < NET_FORCE) { N.timer = 2; return false; }
  return true;
}
function updateGrid(gen, dt) {
  if (!game.elec || game.elec.ver !== (game.elecVer || 0) || netDue(game.elec, dt)) {   // se cambia la rete, e un controllo ogni 2 s
    buildElecNets(); if (game.buildings.size >= HEAVY_MIN) game.elec.stamp = netStamp(); game.elec.timer = 2; game.gridAcc = null;
  }
  // 13/12: il conto di chi ha la corrente (tutti gli edifici, a ogni passo) si rifà ogni GRID_EVERY secondi di gioco, o
  // subito se cambiano la rete, gli edifici o la modalità prova: nel frattempo valgono i valori di prima
  const A = game.gridAcc;
  if (A && A.n === game.buildings.size && A.fp === !!game.freePeople && A.map === game.map && (A.dt += dt) < GRID_EVERY) return;
  dt = A && A.map === game.map ? A.dt : dt;
  game.gridAcc = { n: game.buildings.size, fp: !!game.freePeople, map: game.map, dt: 0 };
  const E = game.elec, par = new Map();
  const find = k => { let r = k; while (par.has(r) && par.get(r) !== r) r = par.get(r); par.set(k, r); return r; };
  const all = [...game.buildings.values()];
  for (const b of all) {
    if (b.lv != null) find('L' + b.lv);
    if (b.kind === 'substation') b.works = substationWorks(b);
    if (b.kind === 'substation' && b.works) { const a = find('L' + b.lv), h = find('H' + b.hv); if (a !== h) par.set(a, h); }
  }
  for (const k of E.hvNets.keys()) find('H' + k);
  const systems = new Map(), sysOf = new Map();
  const sys = r => { if (!systems.has(r)) systems.set(r, { id: r, gen: 0, demand: 0, cover: 0, outside: false, imported: 0, exported: 0, plants: 0, subs: 0, pylons: 0, consumers: 0, lines: 0, pieces: [], bats: 0, gcut: 0, cshort: 0 }); return systems.get(r); };
  for (const k of par.keys()) { const r = find(k); sysOf.set(k, r); sys(r); }
  for (const [k, n] of E.hvNets) { const s = sys(sysOf.get('H' + k)); s.pylons += n.pylons; if (n.outside) s.outside = true; s.lines += n.lines || 0; }
  E.systems = systems; E.sysOf = sysOf;
  // pezzi di bassa tensione (0.63.0, powergrid.js): ognuno con la sua produzione, il suo consumo, le sue sottostazioni e le
  // sue batterie; gridSolve fa i conti di chi dà e chi riceve attraverso le sottostazioni e le linee verso fuori
  const pieces = new Map();
  const piece = (lv, s) => { let p = pieces.get(lv); if (!p) { pieces.set(lv, p = { lv, gen: 0, demand: 0, subs: 0, bats: [], cover: 0, short: 0, load: 0, over: false }); s.pieces.push(p); } return p; };
  E.pieces = pieces;
  // (0.64.0) limite dei cavi (powergrid.js): prima si vede quanta corrente i cavi riescono a portare a ogni casa e
  // attività (`_cab`) e fuori da ogni centrale (`_gcab`), poi i conti dei pezzi si fanno con quella
  const capOn = elecCapOn(), C = capOn && E.cab ? E.cab : null;
  const lawP = lawFx('power');
  if (C) cableBegin(C);
  for (const b of all) {
    const cons = isConsumer(b);
    if (cons) b._dem = consumerDemand(b, lawP);
    if (C && b.lv != null && b._cid === C.id && b._cn >= 0) cableLoad(C, b, b._cn, cons);
  }
  if (C) cableSolve(C);
  for (const b of all) {
    if (b.lv == null) continue;
    const s = systems.get(sysOf.get('L' + b.lv)), p = piece(b.lv, s), v = C && b._cid === C.id ? b._cn : -1;
    if (POWER[b.kind]) { const pw = b.power || 0, k = v >= 0 ? C.gam[v] : 1; s.gen += pw; s.plants++; p.gen += pw * k; s.gcut += pw * (1 - k); b._gcab = k; }
    else if (b.kind === 'substation') { if (b.works) { s.subs++; p.subs++; } }
    else if (b.kind === 'batteryBank') { if (!b.build && !b.fire && !b.dmg) { p.bats.push(b); s.bats++; } else b._flow = 0; }
    else if (isConsumer(b)) { const d = b._dem, k = v >= 0 ? C.rho[v] : 1; b._cab = k; s.demand += d * k; s.consumers++; p.demand += d * k; s.cshort += d * (1 - k); }
  }
  let tg = 0, td = 0, covered = 0, imported = 0, exported = 0;
  for (const s of systems.values()) {
    gridSolve(s, dt, capOn);
    s.wasted += s.gcut;   // corrente delle centrali che i cavi non riescono a portare via
    tg += s.gen; covered += s.demand * s.cover; imported += s.imported; exported += s.exported;
  }
  let allDemand = 0;
  for (const b of all) {
    if (b.kind === 'substation') { const p = b.works && b.lv != null ? pieces.get(b.lv) : null; b._load = p ? p.load : 0; b._over = !!(p && p.over); continue; }
    if (!isConsumer(b)) continue;
    const p = b.lv != null ? pieces.get(b.lv) : null;
    b.powered = game.freePeople ? 1 : p ? p.cover * (C ? b._cab ?? 1 : 1) : 0;   // modalità prova: corrente ovunque
    allDemand += b._dem;
  }
  gridCapTip(systems);
  td = allDemand;
  const g = game.grid = game.grid || { billTimer: GRID.billEvery, bills: 0 };
  g.gen = Math.round(tg); g.demand = td; g.imported = Math.round(imported); g.exported = Math.round(exported);
  g.cover = td ? covered / td : 0;
  g.billTimer -= dt;
  if (g.billTimer <= 0) {   // bollette: ogni abitante con la corrente paga; fuori mappa si compra e si vende
    g.billTimer += GRID.billEvery;
    let pay = 0;
    for (const b of all) if (isHome(b)) pay += (b.residents || 0) * GRID.bill * (b.powered || 0);
    pay = Math.round(pay * lawFx('bills'));   // bollette scontate (laws.js)
    const cost = Math.round(imported * ELEC.importPrice), sold = Math.round(exported * ELEC.exportPrice);
    g.lastBills = pay; g.lastImport = cost; g.lastExport = sold;
    if (pay || cost || sold) {
      game.money += pay - cost + sold; g.bills += pay;
      noteMoney('bills', pay); noteMoney('import', -cost); noteMoney('export', sold);
      g.importCost = (g.importCost || 0) + cost; g.exportIncome = (g.exportIncome || 0) + sold; updateHud();
    }
  }
}

// Modalità prova (codice segreto, progress.js): ogni casa finita è subito piena, acqua e corrente ovunque
function freePeopleTick() {
  for (const b of game.buildings.values()) {
    if (!isHome(b)) { if (isConsumer(b)) b.powered = 1; if (typeof isWaterUser === 'function' && isWaterUser(b)) b.watered = 1; continue; }
    b.powered = 1; b.watered = 1;
    if (b.build) continue;
    const add = houseCap(b) - (b.residents || 0) - (b.incoming || 0);
    if (add > 0) { b.residents = (b.residents || 0) + add; game.population += add; b.unreachable = false; }
  }
}
function economyUpdate(dt) {
  dayTick(dt / Math.max(1, game.speed ?? 1));   // ora del giorno (daynight.js): a 2x e 5x il sole va come a 1x (12 minuti veri)
  if (game.freePeople) freePeopleTick();
  incomeTaxTick(dt);
  if (typeof constructionTick === 'function') constructionTick(dt);
  let gen = 0;
  for (const b of game.buildings.values()) {
    if (b.retry > 0) b.retry -= dt;
    if (b.pullTimer > 0) b.pullTimer -= dt;
    if (b.kind === 'farm') updateFarm(b, dt);
    else if (natureOf(b)) updateLivestock(b, dt);
    else if (isProcessor(b)) {
      updateProducer(b, dt);
      const C = COUNTER[b.kind];   // panificio: vende anche al banco
      if (C && b.workers) {
        b.counterWork = (b.counterWork || 0) + dt * Math.min(1, staffOf(b)) / C.tick;
        if (b.counterWork >= 1) { b.counterWork -= 1; sellToCustomers(b, C, g => GOODS[g].cat === C.cat); b.empty = false; }
      }
    }
    else if (SHOPS[b.kind]) updateShop(b, dt);
    else if (isShopHome(b)) updateShopHome(b, dt);   // bar, pizzeria... sotto il palazzo (shops.js)
    else if (POWER[b.kind]) gen += updatePower(b, dt);
    else if (isWarehouse(b)) {
      b.full = whFull(b);
      if (b.workers) pushGoods(b);   // uscita: manda le scorte alle destinazioni scelte
    }
  }
  updateGrid(gen, dt);
  updateWater(dt);
  busTick(dt);
  if (typeof metroUpdate === 'function') metroUpdate(dt);   // metropolitana (metro.js)
  if (typeof ferryUpdate === 'function') ferryUpdate(dt);   // traghetti (ferry.js)
  if (typeof taxiTick === 'function') taxiTick(dt);   // taxi (taxi.js)
  if (typeof heTick === 'function') heTick(dt);   // crematorio, istituto di ricerca, università tecnica e di medicina (healthedu.js)
  if (typeof rsTick === 'function') rsTick(dt);   // centri di ricerca: scoperte e fondi (research.js)
  if (typeof netTick === 'function') netTick(dt);   // antenne, torri, server farm e prodotti degli uffici (telecom.js)
  if (typeof roadCareTick === 'function') roadCareTick(dt);   // usura delle strade, camion della manutenzione e spazzaneve (roadcare.js)
  if (typeof lawsTick === 'function') lawsTick(dt);   // ordinanze del municipio (laws.js)
  if (typeof apTick === 'function') apTick(dt);   // parco divertimenti (amuse.js)
  if (typeof protestTick === 'function') protestTick(dt);   // malcontento, manifestazioni e scioperi (protest.js)
  if (typeof eventsTick === 'function') eventsTick(dt);   // eventi brutti: terremoti, alluvioni, blackout, siccità, epidemie (events.js)
  if (typeof pollTick === 'function') pollTick(dt);   // inquinamento dell'aria (pollution.js)
  if (typeof ordersTick === 'function') ordersTick(dt);   // ordini dalle altre città (orders.js)
  if (typeof goalsTick === 'function') goalsTick(dt);   // livelli e obiettivi (goals.js)
  if (typeof tourismTick === 'function') tourismTick(dt);   // turisti negli hotel (tourism.js)
  if (typeof leisureTick === 'function') leisureTick(dt);
  if (typeof civicTick === 'function') civicTick(dt);   // carcere, posta, banca, stadio (civic.js, justice.js, mall.js)   // biglietti di cinema, teatro e piscina (leisure.js)
  statsTick(dt);
}

// Stato da mostrare con un'icona sopra l'edificio (null = tutto bene)
// Icona "senza corrente" (richiesta dell'utente, come quella della strada): sempre, anche quando non
// c'è ancora nessuna rete, così il giocatore vede subito che case e attività vanno collegate.
function gridExists() { const E = game.elec; return !!E && (E.hvNets.size > 0 || E.lvWires.length > 0 || (game.grid && game.grid.gen > 0)); }
function powerStatus(b) {
  if (game.freePeople) return null;   // modalità prova: niente icone della corrente
  if (POWER[b.kind]) return b.lv == null ? 'noPower' : null;   // centrale non attaccata a strade o pali
  if (b.kind === 'substation') return b.lv == null || b.hv == null ? 'noPower' : b._over ? 'overload' : null;   // overload: al limite (collo di bottiglia, powergrid.js)
  if (b.kind === 'batteryBank') return b.lv == null ? 'noPower' : null;
  if (isConsumer(b)) return (b.powered || 0) < 0.5 ? 'noPower' : null;
  return null;
}
function buildingStatus(b) {
  if (b.build) return null;   // cantiere: niente icone (construction.js)
  if (b.fire) return 'fire';   // brucia (services.js)
  if (b.dmg) return 'damaged';   // danneggiato da un evento (events.js)
  if (b.sick) return 'sick';   // qualcuno sta male: aspetta l'ambulanza
  if (b.theftT > 0) return 'theft';   // appena derubato (city.js)
  if (b.nfault > 0) return 'fault';   // centrale nucleare guasta (energy.js)
  // casa senza strada accanto o non raggiungibile dalla strada principale
  if (isHome(b)) return (!accessTiles(b).length || b.unreachable) ? 'noRoad' : waterStatus(b) || powerStatus(b) || trashStatus(b) || (b.residents > 0 && b.happy != null && b.happy < HAPPY.unhappy ? 'unhappy' : null) || (isShopHome(b) ? shopStatus(b) : null);
  if (b.kind === 'sewage') return waterStatus(b);
  if (b.kind === 'busStop') return accessTiles(b).length ? (b.depot ? null : 'noInput') : 'noRoad';
  if (b.kind === 'metroStation') return accessTiles(b).length ? (b._ms ? null : 'noInput') : 'noRoad';   // metro.js
  if (b.kind === 'tramStop' || b.kind === 'trainStation' || b.kind === 'trainDepot') return trainBldStatus(b);   // trains.js
  if (BUILDINGS[b.kind].water) return b.full ? 'full' : b.noInput ? 'noInput' : null;   // piattaforma: niente strada né lavoratori dalle case
  if (BUILDINGS[b.kind].apark) return typeof apStatus === 'function' ? apStatus(b) : null;   // strutture del parco divertimenti (amuse.js)
  if (b.kind === 'pylon' || b.kind === 'pole' || BUILDINGS[b.kind].green) return null;   // anche i parchi: vanno da soli   // tralicci e pali: niente strada né lavoratori
  if (b.kind === 'substation' || b.kind === 'batteryBank' || b.kind === 'radioMast') return powerStatus(b);   // niente strada né lavoratori: solo i collegamenti (l'antenna radio: la corrente)
  if (b.closed) return null;   // discarica chiusa: collina verde (waste.js)
  const need = jobsBase(b);   // i posti in più (0.49.0) non mancano: con quelli di base lavora a pieno ritmo
  if (need && (b.workers || 0) < need) return b.workers ? 'fewWorkers' : 'noWorkers';
  if (!accessTiles(b).length) return 'noRoad';
  if (b.kind === 'taxiDepot' && !taxiHubs(b).length) return 'noInput';   // nessun aeroporto né stazione nella zona (taxi.js)
  if (b.kind === 'ferryTerminal' && !ferryDest(b)) return 'noInput';   // nessun altro terminal raggiungibile (ferry.js)
  if (isWasteSite(b)) return wasteSiteStatus(b) || powerStatus(b);
  if (trashStatus(b)) return 'trash';
  if (b.dests && !b.dests.length && destKindsOf(b).length && sumOf(b.store || {}) > 0) return 'noDest';   // merce pronta che non ha dove andare (15/12)
  if (b.full) return 'full';
  if (b.noInput) return 'noInput';
  if (b.empty) return 'empty';
  return waterStatus(b) || powerStatus(b);   // per ultime: senza acqua e corrente si lavora lo stesso (solo più piano)
}
