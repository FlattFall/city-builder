// ---------- Manifestazioni e scioperi (protest.js, 0.46.0, 19/12) ----------
// Richiesta dell'utente: "se per un po' di tempo le cose vanno male e il giocatore non le sistema iniziano le
// manifestazioni".
// MALCONTENTO: ogni PROTEST.every secondi di gioco si guardano i pezzi della felicità di tutte le case (h.happyWhy,
// city.js) raggruppati in cause (PROTEST_CAUSES: lavoro, acqua, corrente, tasse, inquinamento, sicurezza, rifiuti,
// servizi, negozi, traffico): media della parte negativa su tutti gli abitanti. Ogni causa ha un contatore (0..1)
// che sale in PROTEST.build secondi quando la media è sotto PROTEST.trigger (e la città è scontenta: felicità sotto
// happyMax, oppure la causa è grave, sotto severe) e scende in PROTEST.calm quando va meglio. Da warnAt compare
// l'avviso (scheda #protest in alto a sinistra) con la causa, cosa fare e il tempo che resta.
// MANIFESTAZIONE: un contatore arriva a 1 -> state 'active'. Sciopero: fattorie, allevamenti, fabbriche, negozi e
// uffici producono strike[level] in meno (strikeMul, economy.js e offices.js). Dopo PROTEST.escalate secondi:
// sciopero generale (level 2). Finisce da sola quando la causa è sistemata (media sopra endAt per endTime secondi):
// un po' di felicità in più per un po' (mood).
// PROMESSA: con il municipio aperto si incontrano i manifestanti (protestPromise): tornano a casa, niente sciopero e
// PROTEST.promise secondi per sistemare; mantenuta = più felicità, non mantenuta = sciopero generale e meno felicità.
// CORTEO (MARCH): di giorno (con giorno e notte dalle 8:30 alle 18:30) dalla strada vicino alle case più scontente
// parte un corteo che cammina nella corsia di destra fino al municipio (per l'inquinamento fino all'edificio che
// inquina di più; senza municipio a un parco o a un incrocio), poi fa il presidio sui marciapiedi davanti; la sera
// tornano a casa e la mattina dopo si ricomincia. I manifestanti sono passanti (kind 'ped', march) disegnati con i
// veicoli (vehiclesByTile -> drawMarcher) con lo striscione davanti (banner, due persone e la scritta nella lingua del
// gioco), cartelli con il disegno della causa, bandiere, pugni alzati e il megafono. Per le auto sono ostacoli
// (marchGhosts nella griglia dei veicoli, traffic.js): chi è dietro al corteo aspetta. Non si salvano: dopo il
// caricamento il corteo si riforma.
const PROTEST = {
  minPop: 120,          // sotto, nessuno protesta
  happyMax: 50,         // la città deve essere scontenta (felicità media sotto)...
  trigger: -8,          // ...e la causa pesare almeno tanto (media sugli abitanti)
  severe: -14,          // causa grave: si protesta anche se la felicità media è più alta
  endAt: -3.5,          // sopra: la causa è sistemata
  endTime: 30,          // secondi di gioco con la causa sistemata per chiudere la protesta
  every: 2,             // secondi di gioco tra un controllo e l'altro
  build: 300,           // secondi di scontento prima della manifestazione
  warnAt: 0.35,         // da qui l'avviso
  calm: 240,            // secondi per tornare a zero quando le cose vanno meglio
  cooldown: 120,        // dopo una protesta, prima della prossima
  escalate: 900,        // dopo tanto tempo: sciopero generale
  strike: [0, 0.2, 0.4],// produzione in meno per livello
  promise: 360,         // secondi di gioco per mantenere la promessa
  mood: 600,            // quanto dura la felicità in più (o in meno) dopo
  happyWon: 3, happyKept: 5, happyBroken: -6,
  affectedAt: -5,       // un abitante è "coinvolto" se la causa gli toglie almeno tanto
  // corteo
  speed: 0.27,          // tile al secondo
  row: 0.14,            // distanza tra le file
  files: [-0.1, 0, 0.1],// tre persone per fila (rispetto al centro della corsia)
  lane: 0.14,           // centro della corsia del corteo (le auto parcheggiate stanno sul cordolo)
  bannerHalf: 0.23, bannerWalk: 0.16, bannerLat: 0.03,   // mezza larghezza dello striscione al presidio e nel corteo (resta nella sua corsia: le auto che arrivano dall'altra parte passano), spostamento dal centro della corsia
  minPeople: 14, maxPeople: 40, maxPeople2: 54, perAffected: 0.06,
  maxLen: 28, minLen: 6,
  day: [8.5, 18.5],     // con giorno e notte: il corteo parte la mattina, il presidio finisce la sera
  rallyTime: 300, gap: 150,   // senza giorno e notte
};
const PROTEST_CAUSES = {
  jobs:      { keys: ['jobs'], col: '#d8452f', name: 'Lavoro', word: { it: 'LAVORO', en: 'JOBS', es: 'TRABAJO' },
    tip: 'Costruisci fattorie, fabbriche, negozi e uffici vicino alle case (o case vicino al lavoro): le fermate del bus aiutano ad arrivare lontano.' },
  water:     { keys: ['water'], col: '#2f80d8', name: 'Acqua', word: { it: 'ACQUA', en: 'WATER', es: 'AGUA' },
    tip: 'Porta l\'acqua alle case: pozzi o un depuratore, uno scarico e i tubi (sotto le strade ci sono già).' },
  power:     { keys: ['power'], col: '#e0a51a', name: 'Corrente', word: { it: 'LUCE', en: 'POWER', es: 'LUZ' },
    tip: 'Porta la corrente: una sottostazione vicino ai tralicci, i pali della luce dove le strade non arrivano, o una centrale.' },
  taxes:     { keys: ['taxes'], col: '#7a3fb8', name: 'Tasse', word: { it: 'TASSE', en: 'TAXES', es: 'IMPUESTOS' },
    tip: 'Abbassa le tasse nel pannello del municipio.' },
  pollution: { keys: ['pollution', 'noise', 'incin', 'landfill'], col: '#4f9a3c', name: 'Inquinamento', word: { it: 'ARIA PULITA', en: 'CLEAN AIR', es: 'AIRE LIMPIO' },
    tip: 'Allontana fabbriche, centrali e discariche dalle case, pianta alberi e fai parchi, o accendi i filtri antismog (ordinanze).' },
  safety:    { keys: ['safety', 'crime'], col: '#2f4fa8', name: 'Sicurezza', word: { it: 'SICUREZZA', en: 'SAFETY', es: 'SEGURIDAD' },
    tip: 'Costruisci posti e stazioni di polizia vicino alle case.' },
  trash:     { keys: ['trash'], col: '#7a6236', name: 'Rifiuti', word: { it: 'RIFIUTI', en: 'TRASH', es: 'BASURA' },
    tip: 'Costruisci una discarica, un inceneritore o un centro di riciclaggio abbastanza vicino alle case.' },
  services:  { keys: ['health', 'fireSafety', 'cemetery', 'school', 'highSchool', 'university', 'hall', 'parks', 'culture'], trig: -12, end: -6, col: '#c8303a', name: 'Servizi', word: { it: 'SERVIZI', en: 'SERVICES', es: 'SERVICIOS' },
    tip: 'Costruisci i servizi che mancano vicino alle case (Servizi pubblici): ospedale, pompieri, scuole, parchi, municipio.' },
  shops:     { keys: ['food', 'shops'], col: '#e07b20', name: 'Negozi', word: { it: 'NEGOZI', en: 'SHOPS', es: 'TIENDAS' },
    tip: 'Costruisci supermercati vicino alle case e portaci la merce, così la gente trova da comprare.' },
  traffic:   { keys: ['commute'], col: '#5a5f6e', name: 'Traffico', word: { it: 'TRAFFICO', en: 'TRAFFIC', es: 'TRAFICO' },
    tip: 'Guarda la mappa del traffico (tasto T): strade in più, viali, bus e treni.' },
};
// lettere che mancavano al carattere a pixel delle insegne (leisure.js)
Object.assign(LS_FONT, { J: '001001001101010', Q: '010101101110011', X: '101101010101101', Z: '111001010100111', '!': '010010010000010', ' ': '000000000000000' });

// ---- stato ----
function protestState() {
  if (!game.protest) game.protest = { meter: {}, cause: null, state: 'none', level: 0, t: 0, okT: 0, promised: false, promiseT: 0, cool: 0, mood: null, acc: 0, eval: null, march: { next: 3 } };
  return game.protest;
}
function protestOn() { return !window.__noProtest && !!game.map; }
function protestCause(k) { return PROTEST_CAUSES[k]; }
function protestName(k) { return TR(PROTEST_CAUSES[k].name); }
function protestWord(k) { const w = PROTEST_CAUSES[k].word; return w[LANG] || w.it; }

// media della parte negativa dei pezzi della felicità, per causa, su tutti gli abitanti; abitanti coinvolti
function protestEval() {
  const avg = {}, aff = {}, keys = {};
  let pop = 0;
  for (const h of game.buildings.values()) {
    if (!isHome(h) || !h.residents || !h.happyWhy) continue;
    const r = h.residents, W = h.happyWhy;
    pop += r;
    for (const k in PROTEST_CAUSES) {
      let s = 0;
      for (const key of PROTEST_CAUSES[k].keys) { const v = W[key]; if (v < 0) { s += v; if (k === 'services') keys[key] = (keys[key] || 0) + v * r; } }
      if (s < 0) { avg[k] = (avg[k] || 0) + s * r; if (s <= PROTEST.affectedAt) aff[k] = (aff[k] || 0) + r; }
    }
  }
  if (pop) for (const k in avg) avg[k] /= pop;
  return { avg, aff, pop, keys };
}
// soglie della causa (i servizi sono la somma di tanti pezzi: soglie più basse)
function protTrig(k) { return PROTEST_CAUSES[k].trig || PROTEST.trigger; }
function protEnd(k) { return PROTEST_CAUSES[k].end || PROTEST.endAt; }
// la causa è grave abbastanza per far salire lo scontento?
function protestBad(E, k) {
  const a = E.avg[k] || 0;
  if (E.pop < PROTEST.minPop || a > protTrig(k)) return false;
  return game.happy == null || game.happy < PROTEST.happyMax || a <= PROTEST.severe;
}

// chiamata da economyUpdate (tempo di gioco)
function protestTick(dt) {
  if (!protestOn()) return;
  const P = protestState();
  if (P.mood && (P.mood.t -= dt) <= 0) P.mood = null;
  if (P.cool > 0) P.cool -= dt;
  P.acc += dt;
  if (P.acc < PROTEST.every || !heavyTurn()) return;
  const step = P.acc; P.acc = 0;
  const E = P.eval = protestEval();
  for (const k in PROTEST_CAUSES) {
    let m = P.meter[k] || 0;
    if (P.state !== 'none' && P.cause === k) m = 1;
    else if (protestBad(E, k)) m = Math.min(1, m + step / PROTEST.build);
    else m = Math.max(0, m - step / PROTEST.calm);
    if (m > 0) P.meter[k] = m; else delete P.meter[k];
  }
  if (P.state === 'none') {
    if (P.cool > 0) return;
    let best = null;
    for (const k in P.meter) if (P.meter[k] >= 1 && (!best || (E.avg[k] || 0) < (E.avg[best] || 0))) best = k;
    if (best) protestStart(best);
    return;
  }
  const fixed = (E.avg[P.cause] || 0) > protEnd(P.cause) || E.pop < PROTEST.minPop * 0.5;
  P.okT = fixed ? P.okT + step : 0;
  if (P.state === 'active') {
    P.t += step;
    if (P.okT >= PROTEST.endTime) protestEnd('won');
    else if (P.level < 2 && P.t >= PROTEST.escalate) {
      P.level = 2;
      toast(TR('Sciopero generale per {c}! Le attività producono il {n}% in meno.', { c: protestName(P.cause), n: Math.round(PROTEST.strike[2] * 100) }), 5000);
    }
  } else if (P.state === 'promised') {
    P.promiseT -= step;
    if (P.okT >= PROTEST.endTime) protestEnd('kept');
    else if (P.promiseT <= 0) protestBroken();
  }
}
function protestStart(k) {
  const P = protestState();
  Object.assign(P, { state: 'active', cause: k, level: 1, t: 0, okT: 0, promised: false, promiseT: 0 });
  P.march.next = 2;
  game.dirty = true;
  toast(TR('Manifestazione per {c}! Sciopero: le attività producono il {n}% in meno.', { c: protestName(k), n: Math.round(PROTEST.strike[1] * 100) }), 5000);
  if (typeof requestDraw === 'function') requestDraw();
}
function protestEnd(how) {
  const P = protestState(), k = P.cause;
  P.mood = how === 'kept' ? { key: 'promiseKept', v: PROTEST.happyKept, t: PROTEST.mood } : { key: 'protestWon', v: PROTEST.happyWon, t: PROTEST.mood };
  Object.assign(P, { state: 'none', cause: null, level: 0, t: 0, okT: 0, promised: false, promiseT: 0, cool: PROTEST.cooldown });
  delete P.meter[k];
  if (MARCH.g) marchLeave(MARCH.g);
  game.dirty = true;
  toast(how === 'kept' ? TR('Promessa mantenuta: {c} è sistemato e la gente si fida di te.', { c: protestName(k) }) : TR('La manifestazione è finita: {c} è sistemato e la gente è più contenta.', { c: protestName(k) }), 5000, 'ok');
}
function protestBroken() {
  const P = protestState();
  Object.assign(P, { state: 'active', level: 2, t: PROTEST.escalate, okT: 0, promiseT: 0 });
  P.mood = { key: 'promiseBroken', v: PROTEST.happyBroken, t: PROTEST.mood };
  P.march.next = 2;
  game.dirty = true;
  toast(TR('Promessa non mantenuta! Sciopero generale per {c}.', { c: protestName(P.cause) }), 5000);
}
// municipio finito e con gli impiegati: si possono incontrare i manifestanti
function protestHall() { for (const b of game.buildings.values()) if (b.kind === 'townHall' && !b.build && (b.workers || 0) > 0) return b; return null; }
function protestCanPromise() { const P = game.protest; return !!P && P.state === 'active' && !P.promised && !!protestHall(); }
function protestPromise() {
  if (!protestCanPromise()) return false;
  const P = game.protest;
  Object.assign(P, { state: 'promised', promised: true, promiseT: PROTEST.promise, okT: 0 });
  if (MARCH.g) marchLeave(MARCH.g);
  game.dirty = true;
  toast(TR('Hai promesso di sistemare {c} entro {m} minuti: i manifestanti tornano a casa.', { c: protestName(P.cause), m: Math.round(PROTEST.promise / 60) }), 5000, 'ok');
  protestCardTick(true);
  if (typeof renderPanel === 'function' && panelIsOpen()) renderPanel();
  return true;
}
// sciopero (economy.js: fattorie, allevamenti, trasformatori, negozi; offices.js: uffici)
function strikeMul() { const P = game.protest; return P && P.state === 'active' ? 1 - PROTEST.strike[P.level] : 1; }
// felicità dopo una protesta (city.js houseHappiness)
function protestHappy(h, why) { const M = game.protest && game.protest.mood; if (M && M.t > 0) why[M.key] = M.v; }
Object.assign(HAPPY_LABELS, { protestWon: 'Protesta finita bene', promiseKept: 'Promessa mantenuta', promiseBroken: 'Promessa non mantenuta' });
// quanto la causa è già sistemata (0 = come quando è cominciata, 1 = sistemata)
function protestFixedShare(k) {
  const E = game.protest && game.protest.eval, a = E ? E.avg[k] || 0 : 0;
  return Math.max(0, Math.min(1, (a - protTrig(k)) / (protEnd(k) - protTrig(k))));
}
// cosa succede, in numeri, per la causa
function protestDetail(k) {
  const P = game.protest, E = P && P.eval;
  if (!E) return '';
  const n = E.aff[k] || 0, pct = E.pop ? Math.round(n / E.pop * 100) : 0;
  if (k === 'taxes') return TR('Tasse al {p}%', { p: Math.round(taxRate() * 100) });
  if (k === 'jobs') {
    let res = 0, emp = 0;
    for (const h of game.buildings.values()) if (isHome(h)) { res += h.residents || 0; emp += Math.min(h.residents || 0, h.employed || 0); }
    return TR('{n} abitanti senza lavoro ({p}%)', { n: res - emp, p: res ? Math.round((res - emp) / res * 100) : 0 });
  }
  if (k === 'services') {
    const L = { health: 'ospedale', fireSafety: 'vigili del fuoco', cemetery: 'cimitero', school: 'scuola elementare', highSchool: 'scuola superiore', university: 'università', hall: 'municipio', parks: 'parchi', culture: 'museo' };
    const miss = Object.keys(E.keys || {}).filter(q => L[q] && E.keys[q] < 0).sort((a, b) => E.keys[a] - E.keys[b]).slice(0, 3).map(q => TR(L[q]));
    return miss.length ? TR('Mancano: {list}', { list: miss.join(', ') }) : TR('{n} abitanti coinvolti ({p}%)', { n, p: pct });
  }
  const T = { water: '{n} abitanti senza acqua ({p}%)', power: '{n} abitanti senza corrente ({p}%)', pollution: '{n} abitanti con l\'aria sporca o le fabbriche vicine ({p}%)',
    safety: '{n} abitanti non si sentono sicuri ({p}%)', trash: '{n} abitanti con la spazzatura per strada ({p}%)', shops: '{n} abitanti non trovano da fare la spesa ({p}%)', traffic: '{n} abitanti bloccati nel traffico ({p}%)' };
  return TR(T[k] || '{n} abitanti coinvolti ({p}%)', { n, p: pct });
}
// la causa più forte da mostrare (null = niente)
function protestTop() {
  const P = game.protest;
  if (!P || !protestOn()) return null;
  if (P.state === 'active') return { mode: 'active', cause: P.cause };
  if (P.state === 'promised') return { mode: 'promised', cause: P.cause };
  let best = null;
  for (const k in P.meter) if (P.meter[k] >= PROTEST.warnAt && (!best || P.meter[k] > P.meter[best])) best = k;
  return best ? { mode: 'warn', cause: best, meter: P.meter[best] } : null;
}

// ---- dove va il corteo ----
// centro delle case coinvolte (pesato con gli abitanti e quanto sono scontente)
function protestHomes(k) {
  const out = [];
  for (const h of game.buildings.values()) {
    if (!isHome(h) || !h.residents || !h.happyWhy) continue;
    let s = 0;
    for (const key of PROTEST_CAUSES[k].keys) { const v = h.happyWhy[key]; if (v < 0) s += v; }
    if (s <= PROTEST.affectedAt) out.push({ h, w: -s * h.residents });
  }
  return out;
}
function protestCentroid(k) {
  let sx = 0, sy = 0, sw = 0;
  for (const { h, w } of protestHomes(k)) { const D = dimsOf(h); sx += (h.ax + D.w / 2) * w; sy += (h.ay + D.h / 2) * w; sw += w; }
  return sw ? { x: sx / sw, y: sy / sw } : null;
}
// strade davanti all'edificio: il lato dell'entrata (o quello con più strada), più un tile a ogni capo
function marchFront(b) {
  const sides = [[], [], [], []];
  for (const p of footprint(b.kind, b.ax, b.ay, b.rot || 0)) for (let k = 0; k < 4; k++) {
    const nx = p.x + DIRS[k].dx, ny = p.y + DIRS[k].dy;
    if (!inMap(nx, ny) || game.map[ny][nx].building === b || !pedWalkable(nx, ny)) continue;
    if (!sides[k].some(q => q.x === nx && q.y === ny)) sides[k].push({ x: nx, y: ny });
  }
  const ents = entrancesOf(b).filter(e => pedWalkable(e.rx, e.ry));
  let d = ents.length ? ents[0].d : -1;
  if (d < 0 || !sides[d].length) { d = -1; let n = 0; for (let k = 0; k < 4; k++) if (sides[k].length > n) { n = sides[k].length; d = k; } }
  if (d < 0) return null;
  const tiles = sides[d].map(q => ({ x: q.x, y: q.y, d }));
  const A = DIRS[(d + 1) % 4], al = q => q.x * A.dx + q.y * A.dy;
  tiles.sort((a, b2) => al(a) - al(b2));
  for (const [q0, sg] of [[tiles[0], -1], [tiles[tiles.length - 1], 1]]) {
    let q = q0;
    for (let i = 0; i < 2; i++) {
      const nx = q.x + A.dx * sg, ny = q.y + A.dy * sg;
      if (!pedWalkable(nx, ny) || !roadLinked(q.x, q.y, sg > 0 ? (d + 1) % 4 : (d + 3) % 4)) break;
      q = { x: nx, y: ny, d, ext: true };
      if (sg > 0) tiles.push(q); else tiles.unshift(q);
    }
  }
  const D = dimsOf(b), cx = b.ax + D.w / 2, cy = b.ay + D.h / 2;
  const entry = ents.length && ents[0].d === d ? { x: ents[0].rx, y: ents[0].ry } : tiles.filter(q => !q.ext).reduce((m, q) => Math.hypot(q.x + 0.5 - cx, q.y + 0.5 - cy) < Math.hypot(m.x + 0.5 - cx, m.y + 0.5 - cy) ? q : m);
  return { b, d, tiles, entry: { x: entry.x, y: entry.y } };
}
// senza edifici da raggiungere: l'incrocio più vicino alle case coinvolte
function marchFallback(k) {
  const c = protestCentroid(k);
  if (!c) return null;
  let best = null, bd = Infinity;
  const R = 14, N = game.size;
  for (let y = Math.max(0, Math.floor(c.y - R)); y < Math.min(N, c.y + R); y++) for (let x = Math.max(0, Math.floor(c.x - R)); x < Math.min(N, c.x + R); x++) {
    if (!pedWalkable(x, y)) continue;
    let links = 0;
    for (let d = 0; d < 4; d++) if (roadLinked(x, y, d) && pedWalkable(x + DIRS[d].dx, y + DIRS[d].dy)) links++;
    const s = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) - (links >= 3 ? 4 : 0);
    if (s < bd) { bd = s; best = { x, y }; }
  }
  if (!best) return null;
  const tiles = [{ x: best.x, y: best.y, d: -1 }];
  for (let d = 0; d < 4; d++) { const nx = best.x + DIRS[d].dx, ny = best.y + DIRS[d].dy; if (pedWalkable(nx, ny) && roadLinked(best.x, best.y, d)) tiles.push({ x: nx, y: ny, d: -1, along: d }); }
  return { b: null, d: -1, tiles, entry: { x: best.x, y: best.y } };
}
function protestTarget(k) {
  const all = [...game.buildings.values()];
  let b = null;
  if (k === 'pollution' && typeof pollEmission === 'function') {   // davanti all'edificio che inquina di più vicino alle case
    const c = protestCentroid(k);
    let best = 0;
    for (const o of all) { const e = pollEmission(o); if (e <= 0) continue; const s = e / (1 + (c ? Math.hypot(o.ax - c.x, o.ay - c.y) : 0) / 8); if (s > best) { best = s; b = o; } }
    const F = b && marchFront(b);
    if (F) return F;
  }
  const hall = all.find(o => o.kind === 'townHall' && !o.build);
  if (hall) { const F = marchFront(hall); if (F) return F; }
  const c = protestCentroid(k);
  let pb = null, bd = Infinity;
  for (const o of all) if (PARKS[o.kind] && !o.build) { const s = (c ? Math.hypot(o.ax - c.x, o.ay - c.y) : 0) - (o.kind === 'bigPark' ? 12 : o.kind === 'park' ? 6 : 0); if (s < bd) { bd = s; pb = o; } }
  const F = pb && marchFront(pb);
  return F || marchFallback(k);
}
// i posti del presidio: sui marciapiedi delle strade davanti, girati verso l'edificio. Prima il marciapiede che si vede
// (se l'edificio sta tra la strada e chi guarda, copre il marciapiede dal suo lato: allora prima quello di fronte), vicino
// all'entrata, così la gente fa gruppo; lo striscione sul marciapiede che si vede, davanti all'entrata, con la scritta
// verso lo schermo
function rallySpots(F) {
  const spots = [], E = F.entry, S = typeof pk === 'function' ? pk() : null, ex = E.x + 0.5, ey = E.y + 0.5;
  const parked = (x, y) => {   // un'auto parcheggiata sul cordolo occupa il posto
    const l = S && S.tiles.get(Math.floor(y) * game.size + Math.floor(x));
    if (l) for (const c of l) if (Math.hypot(c.mx - x, c.my - y) < 0.24) return true;
    return false;
  };
  const hideNear = F.d >= 0 && DIRS[(F.d + 2) % 4].dx + DIRS[(F.d + 2) % 4].dy > 0;   // l'edificio copre il marciapiede dal suo lato
  for (const q of F.tiles) {
    const cx = q.x + 0.5, cy = q.y + 0.5;
    const sides = q.d >= 0 ? [[(q.d + 2) % 4, hideNear ? 1 : 0], [q.d, hideNear ? 0 : 1]] : [0, 1, 2, 3].filter(s => s % 2 !== (q.along == null ? 0 : q.along) % 2).map(s => [s, DIRS[s].dx + DIRS[s].dy > 0 ? 0 : 1]);
    const axis = q.d >= 0 ? (q.d + 1) % 4 : (q.along != null ? q.along : 1);
    const A = DIRS[axis];
    for (const [sd, hid] of sides) {
      if (roadLinked(q.x, q.y, sd)) continue;   // da quel lato continua un'altra strada: niente marciapiede
      const N = DIRS[sd], face = q.d >= 0 ? DIRS[(q.d + 2) % 4] : DIRS[(sd + 2) % 4];   // verso l'edificio (o verso la strada)
      for (const off of [0.45, 0.37]) for (let t = 0.14; t < 0.9; t += 0.14) {
        const x = cx + A.dx * (t - 0.5) + N.dx * off, y = cy + A.dy * (t - 0.5) + N.dy * off;
        if (parked(x, y)) continue;
        spots.push({ x, y, fx: face.dx, fy: face.dy, hid, pri: hid * 1.3 + (off < 0.4 ? 0.06 : 0) + Math.hypot(x - ex, y - ey) * 0.7 + (q.ext ? 0.5 : 0), ax: A.dx, ay: A.dy });
      }
    }
  }
  spots.sort((a, b) => a.pri - b.pri);
  // striscione: sul marciapiede che si vede, davanti all'entrata
  let banner = null;
  const vis = spots.filter(s => !s.hid && Math.hypot(s.x - ex, s.y - ey) < 0.62);
  if (vis.length) {
    const front = vis.reduce((m, s) => Math.abs((s.x - ex) * s.ax + (s.y - ey) * s.ay) < Math.abs((m.x - ex) * m.ax + (m.y - ey) * m.ay) - 0.01 || (Math.abs(Math.abs((s.x - ex) * s.ax + (s.y - ey) * s.ay) - Math.abs((m.x - ex) * m.ax + (m.y - ey) * m.ay)) <= 0.01 && s.x + s.y > m.x + m.y) ? s : m);
    const fx = -front.ay, fy = front.ax, sg = fx + fy > 0 ? 1 : -1;   // perpendicolare al marciapiede, verso lo schermo
    const along = (front.x - ex) * front.ax + (front.y - ey) * front.ay;
    banner = { x: front.x - front.ax * along, y: front.y - front.ay * along, fx: fx * sg, fy: fy * sg, ax: front.ax, ay: front.ay };
    for (let i = spots.length - 1; i >= 0; i--) if (Math.hypot(spots[i].x - banner.x, spots[i].y - banner.y) < PROTEST.bannerHalf + 0.12) spots.splice(i, 1);
  }
  spots.banner = banner;
  return spots;
}
// un passo del corteo: strade a piedi, nel senso giusto dei sensi unici, senza passare sopra lo spartitraffico dei viali
function marchStep(x, y, d) {
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  if (!pedWalkable(nx, ny) || !roadLinked(x, y, d)) return false;
  if (!onewayOk(game.map[y][x], d) || !onewayOk(game.map[ny][nx], d)) return false;
  return !(typeof pairedSide === 'function' && pairedSide(x, y, d));
}
// percorso dalle case coinvolte fino a T: BFS all'indietro da T (così si conosce la distanza di ogni tile)
function marchRoute(k, F) {
  const N = game.size, T = F.entry, dist = new Int16Array(N * N).fill(-1), next = new Int32Array(N * N).fill(-1);
  const t0 = T.y * N + T.x, q = [t0];
  dist[t0] = 0;
  for (let i = 0; i < q.length; i++) {
    const m = q[i], mx = m % N, my = (m - mx) / N;
    if (dist[m] >= 60) continue;
    for (let d = 0; d < 4; d++) {   // chi sta in p = m + d e va in m (verso d + 2)
      const px = mx + DIRS[d].dx, py = my + DIRS[d].dy;
      if (!inMap(px, py)) continue;
      const pkk = py * N + px;
      if (dist[pkk] >= 0 || !pedWalkable(px, py) || !marchStep(px, py, (d + 2) % 4)) continue;
      dist[pkk] = dist[m] + 1; next[pkk] = m; q.push(pkk);
    }
  }
  const pathFrom = s => { const out = []; for (let m = s; m >= 0; m = next[m]) { out.push([m % N, Math.floor(m / N)]); if (m === t0) break; } return out; };
  // la porta (sulla strada) di una casa coinvolta, dalla più vicina al centro
  const c = protestCentroid(k), homes = protestHomes(k);
  if (c) homes.sort((a, b) => Math.hypot(a.h.ax - c.x, a.h.ay - c.y) - Math.hypot(b.h.ax - c.x, b.h.ay - c.y));
  let S = -1;
  for (const { h } of homes.slice(0, 40)) {
    for (const p of pedDoors(h)) { const m = p.y * N + p.x; if (dist[m] > 0) { S = m; break; } }
    if (S >= 0) break;
  }
  // troppo vicino (o nessuna casa raggiungibile): si parte da un tile a 8-12 passi, il più vicino al punto scelto
  if (S < 0 || dist[S] < PROTEST.minLen) {
    const ox = S >= 0 ? S % N : (c ? c.x : T.x), oy = S >= 0 ? Math.floor(S / N) : (c ? c.y : T.y);
    let best = -1, bd = Infinity;
    for (const m of q) if (dist[m] >= 8 && dist[m] <= 12) { const x = m % N, y = (m - x) / N, s = Math.hypot(x - ox, y - oy); if (s < bd) { bd = s; best = m; } }
    if (best >= 0) S = best;
  }
  if (S < 0 || S === t0) return null;
  let tiles = pathFrom(S);
  if (tiles.length > PROTEST.maxLen) tiles = tiles.slice(tiles.length - PROTEST.maxLen);
  return tiles.length >= 2 ? tiles : null;
}
// punti del corteo: centro della corsia di destra, curve arrotondate, un punto ogni 0,05 tile
const MARCH_STEP = 0.05;
function marchPath(tiles) {
  const n = tiles.length, raw = [];
  const dirOf = (a, b) => DIRS.findIndex(D => D.dx === b[0] - a[0] && D.dy === b[1] - a[1]);
  const right = d => [-DIRS[d].dy, DIRS[d].dx];
  const laneOf = (x, y) => { const P = PATHS[game.map[y][x].path]; return P && P.pair ? 0.2 : P && P.oneway ? 0 : PROTEST.lane; };
  for (let i = 0; i < n; i++) {
    const [x, y] = tiles[i], o = laneOf(x, y);
    const dIn = i > 0 ? dirOf(tiles[i - 1], tiles[i]) : dirOf(tiles[0], tiles[1]);
    const dOut = i < n - 1 ? dirOf(tiles[i], tiles[i + 1]) : dIn;
    const ri = right(dIn), ro = right(dOut);
    if (i === 0) raw.push([x + 0.5 + ri[0] * o, y + 0.5 + ri[1] * o]);
    else if (dIn === dOut) raw.push([x + 0.5 + ro[0] * o, y + 0.5 + ro[1] * o]);
    else if (dIn !== (dOut + 2) % 4) raw.push([x + 0.5 + (ri[0] + ro[0]) * o, y + 0.5 + (ri[1] + ro[1]) * o]);   // angolo della corsia
    if (i < n - 1) { const m = MID_UV[dOut], o2 = (o + laneOf(tiles[i + 1][0], tiles[i + 1][1])) / 2; raw.push([x + m[0] + ro[0] * o2, y + m[1] + ro[1] * o2]); }
  }
  let P = raw;
  for (let k = 0; k < 2; k++) {   // Chaikin: curve morbide
    const out = [P[0]];
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    out.push(P[P.length - 1]); P = out;
  }
  const X = [P[0][0]], Y = [P[0][1]];
  let carry = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let s = MARCH_STEP - carry;
    while (s <= L) { X.push(a[0] + (b[0] - a[0]) * s / L); Y.push(a[1] + (b[1] - a[1]) * s / L); s += MARCH_STEP; }
    carry = L - (s - MARCH_STEP);
  }
  const m = X.length, H = new Float32Array(m), FX = new Float32Array(m), FY = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    H[i] = surfaceHeight(X[i], Y[i]);
    const a = Math.max(0, i - 2), b = Math.min(m - 1, i + 2), dx = X[b] - X[a], dy = Y[b] - Y[a], L = Math.hypot(dx, dy) || 1;
    FX[i] = dx / L; FY[i] = dy / L;
  }
  return { X, Y, H, FX, FY, len: (m - 1) * MARCH_STEP };
}
function marchAt(P, s) {
  const f = Math.max(0, Math.min(P.X.length - 1, s / MARCH_STEP)), i = Math.min(P.X.length - 2, Math.floor(f)), k = f - i;
  if (P.X.length < 2) return { x: P.X[0], y: P.Y[0], h: P.H[0], fx: 1, fy: 0 };
  const fx = P.FX[i] * (1 - k) + P.FX[i + 1] * k, fy = P.FY[i] * (1 - k) + P.FY[i + 1] * k, L = Math.hypot(fx, fy) || 1;
  return { x: P.X[i] + (P.X[i + 1] - P.X[i]) * k, y: P.Y[i] + (P.Y[i + 1] - P.Y[i]) * k, h: P.H[i] + (P.H[i + 1] - P.H[i]) * k, fx: fx / L, fy: fy / L };
}

// ---- il corteo ----
const MARCH = { g: null, seq: 0 };
function marchClear() { MARCH.g = null; MSPR.clear(); MSPR.px = 0; }
const PROT_FLAGS = ['#d8452f', '#f2c230', '#2f80d8', '#43a85a', '#ff8a3d', '#e86fa0', '#ffffff', '#8e5bd1'];
function protestDaytime() { if (!dayNightOn()) return true; const h = dayHour(); return h >= PROTEST.day[0] && h < PROTEST.day[1]; }
function marchPerson(item, cause) {
  const p = newPed([[0, 0, 0, 1, 0], [0, 0, 0, 1, 0]]);
  const r = Math.random();
  Object.assign(p, { march: true, mid: ++MARCH.seq, bag: false, pack: null, dog: Math.random() < 0.05 ? p.dog || PED_DOGS[0] : null, st: 'follow', alpha: 0, as: 0, off: 0, lat: 0, wait: 0 });
  if (item !== 'none') p.umb = null;   // con il cartello, la bandiera o lo striscione niente ombrello
  p.prot = { item, ph: Math.random() * 6.283, cause,
    pic: item === 'sign' ? (r < 0.6 ? 'cause' : r < 0.75 ? 'no' : r < 0.9 ? 'face' : 'text') : null,
    col: item === 'flag' ? PROT_FLAGS[Math.floor(Math.random() * PROT_FLAGS.length)] : null,
    board: Math.random() < 0.7 ? '#f4eedc' : ['#ffe08a', '#bfe3ff', '#ffc2c2', '#c9f0b8'][Math.floor(Math.random() * 4)] };
  return p;
}
function marchForm(P) {
  const k = P.cause, F = protestTarget(k);
  if (!F) return false;
  const spots = rallySpots(F), route = marchRoute(k, F), path = route ? marchPath(route) : null;
  if (!spots.length && !spots.banner) return false;
  const E = P.eval, aff = E ? E.aff[k] || 0 : 0;
  let n = Math.round(Math.max(PROTEST.minPeople, Math.min(PROTEST.maxPeople, aff * PROTEST.perAffected)));
  if (P.level >= 2) n = Math.min(PROTEST.maxPeople2, Math.round(n * 1.4));
  const g = { cause: k, F, spots, path, phase: path ? 'march' : 'rally', lead: 0, people: [], t: 0, blockT: 0, rallyT: 0 };
  // striscione davanti (due persone e la stoffa), poi il megafono e le file da tre
  const B = { kind: 'ped', march: true, mid: ++MARCH.seq, banner: true, cause: k, carriers: [marchPerson('hold', k), marchPerson('hold', k)], st: 'follow', alpha: 0, as: 0, off: 0, lat: 0, wait: 0,
    pts: [[0, 0, 0, 1, 0], [0, 0, 0, 1, 0]], seg: 0, s: 0, step: 0, face: [1, 0], spot: spots.banner };
  g.people.push(B);
  const mega = marchPerson('mega', k); mega.off = 0.2; mega.lat = PROTEST.files[2] + 0.02; g.people.push(mega);
  const items = [];
  for (let i = 0; i < n - 3; i++) { const r = Math.random(); items.push(r < 0.5 ? 'sign' : r < 0.64 ? 'flag' : r < 0.82 ? 'fist' : 'none'); }
  for (let i = 0; i < items.length; i++) {
    const p = marchPerson(items[i], k), row = Math.floor(i / 3), file = i % 3;
    p.off = 0.36 + row * PROTEST.row + (Math.random() - 0.5) * 0.05;
    p.lat = PROTEST.files[file] + (Math.random() - 0.5) * 0.035;
    g.people.push(p);
  }
  // posti del presidio: prima le file davanti; chi non ha posto se ne va all'arrivo
  let si = 0;
  for (const p of g.people) { if (p.banner) continue; p.spot = spots[si++] || null; }
  for (const p of g.people) {
    p.as = -p.off;
    if (!path) {   // nessun percorso: arrivano a piedi dal marciapiede vicino e si mettono al loro posto
      const s = p.spot;
      if (!s) { p.gone = true; continue; }
      const k2 = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random());
      p.st = 'toSpot'; p.x = s.x + s.ax * k2; p.y = s.y + s.ay * k2; p.h = surfaceHeight(p.x, p.y); p.delay = Math.random() * 6;
    }
  }
  if (!path) g.lead = 0;
  MARCH.g = g;
  return true;
}
function marchLeave(g) {
  if (!g || g.phase === 'leave') return;
  g.phase = 'leave';
  for (const p of g.people) {
    if (p.gone) continue;
    if (p.alpha <= 0.02) { p.gone = true; continue; }
    const fx = p.fx || 1, fy = p.fy || 0, r = 1 + Math.random() * 1.4;
    if (p.st === 'stand' && p.spot) { const sg = Math.random() < 0.5 ? -1 : 1; p.tx = p.spot.x + p.spot.ax * sg * r; p.ty = p.spot.y + p.spot.ay * sg * r; }
    else { const side = Math.random() < 0.5 ? 1 : -1; p.tx = p.x + fx * r * 0.6 - fy * side * 0.3; p.ty = p.y + fy * r * 0.6 + fx * side * 0.3; }
    p.st = 'leave'; p.l0 = Math.hypot(p.tx - p.x, p.ty - p.y) || 1;
  }
}
// un veicolo davanti a (x, y) nel verso (fx, fy)? (non quelli che aspettano già il corteo)
function marchCarAhead(x, y, h, fx, fy, reach) {
  for (const o of nearVehicles(x, y)) {
    if (o.ghost || o.kind === 'ship' || o.kind === 'railcar' || (o.blockBy && o.blockBy.march)) continue;
    const q = o.sp || vehiclePos(o);
    if (Math.abs(q.h - h) > 0.7) continue;
    const rx = q.mx - x, ry = q.my - y, ahead = rx * fx + ry * fy;
    if (ahead > 0 && ahead < reach + halfLen(o) && Math.abs(-rx * fy + ry * fx) < 0.2) return o;
  }
  return null;
}
function marchSetPose(p, x, y, h, fx, fy) {
  p.x = x; p.y = y; p.h = h; p.fx = fx; p.fy = fy;
  const a = p.pts[0], b = p.pts[1];
  a[0] = x; a[1] = y; a[2] = h; b[0] = x + fx * 0.01; b[1] = y + fy * 0.01; b[2] = h;
  p.seg = 0; p.s = 0;
}
// chiamata da simUpdate (vehicles.js) a ogni passo: si muove il corteo
function marchUpdate(dt) {
  const P = game.protest, g = MARCH.g;
  if (!protestOn() || !P) { if (g) MARCH.g = null; return; }
  if (!g) {
    if (P.state === 'active' && protestDaytime() && (P.march.next -= dt) <= 0) { if (!marchForm(P)) P.march.next = 45; }
    return;
  }
  g.t += dt;
  if (g.phase !== 'leave') {
    const gone = g.F.b && !game.buildings.has(g.F.b.id);
    if (P.state !== 'active' || P.cause !== g.cause || !protestDaytime() || gone) marchLeave(g);
    else if (g.phase === 'rally' && !dayNightOn() && (g.rallyT += dt) >= PROTEST.rallyTime) marchLeave(g);
  }
  const sp = PROTEST.speed;
  if (g.phase === 'march') {   // lo striscione va avanti se davanti non c'è un'auto (che non stia già aspettando il corteo)
    const q = marchAt(g.path, Math.max(0, g.lead));
    if (g.lead > 0 && marchCarAhead(q.x, q.y, q.h, q.fx, q.fy, 0.36) && (g.blockT += dt) < 6) { /* aspetta */ }
    else { g.blockT = 0; g.lead = Math.min(g.path.len, g.lead + sp * dt); }
    if (g.lead >= g.path.len) g.phase = 'rally';
  }
  for (const p of g.people) if (!p.gone) marchMove(g, p, dt);
  if (g.phase === 'leave' && g.people.every(p => p.gone)) {
    MARCH.g = null; MSPR.clear(); MSPR.px = 0;
    P.march.next = dayNightOn() ? 20 + Math.random() * 40 : PROTEST.gap;
  }
  if (typeof requestDraw === 'function') requestDraw();
}
// lo striscione si allarga al presidio (sul marciapiede c'è posto) e si stringe nel corteo
function bannerWidthStep(p, dt) { const w = p.st === 'stand' ? PROTEST.bannerHalf : PROTEST.bannerWalk; p.bw = p.bw == null ? w : p.bw + (w - p.bw) * Math.min(1, dt * 2.5); if (Math.abs(p.bw - w) < 0.002) p.bw = w; }
function marchMove(g, p, dt) {
  const sp = PROTEST.speed;
  if (p.banner && p.st !== 'stand') bannerWidthStep(p, dt);
  if (p.st === 'follow') {
    const end = g.path.len - p.off, target = Math.min(end, g.lead - p.off);
    let moved = false;
    if (p.as < target) {
      const q = marchAt(g.path, Math.max(0, p.as));
      const blocked = p.as > 0 && marchCarAhead(q.x + -q.fy * p.lat, q.y + q.fx * p.lat, q.h, q.fx, q.fy, 0.22);
      if (blocked && (p.wait += dt) < 6) { /* aspetta */ }
      else { p.wait = 0; p.as = Math.min(target, p.as + sp * 1.3 * dt); moved = true; }
    }
    if (p.as < 0) { p.alpha = 0; return; }
    const q = marchAt(g.path, p.as), lat = p.banner ? PROTEST.bannerLat : p.lat;
    marchSetPose(p, q.x - q.fy * lat, q.y + q.fx * lat, q.h, q.fx, q.fy);
    if (p.banner) p.face = [q.fx, q.fy];
    p.alpha = Math.min(1, p.alpha + dt * 2.5);
    if (moved) p.step += dt * sp * 14;
    if (g.phase !== 'march' && p.as >= end - 0.02) {   // arrivato: al suo posto del presidio (o se ne va)
      if (p.spot) { p.st = 'toSpot'; p.delay = 0; }
      else { marchLeaveOne(p); }
    }
    return;
  }
  if (p.st === 'toSpot') {
    if (p.delay > 0) { p.delay -= dt; return; }
    const s = p.spot, dx = s.x - p.x, dy = s.y - p.y, L = Math.hypot(dx, dy);
    if (L < 0.02) {
      p.st = 'stand'; p.step = 0;
      if (p.banner) p.face = [s.fx, s.fy];
      marchSetPose(p, s.x, s.y, surfaceHeight(s.x, s.y), s.fx, s.fy);
      return;
    }
    const k = Math.min(L, sp * dt);
    marchSetPose(p, p.x + dx / L * k, p.y + dy / L * k, surfaceHeight(p.x + dx / L * k, p.y + dy / L * k), dx / L, dy / L);
    if (p.banner) p.face = [dx / L, dy / L];
    p.alpha = Math.min(1, p.alpha + dt * 1.5);
    p.step += dt * sp * 14;
    return;
  }
  if (p.st === 'stand') { p.alpha = Math.min(1, p.alpha + dt * 2); if (p.banner) bannerWidthStep(p, dt); return; }
  if (p.st === 'leave') {
    const dx = p.tx - p.x, dy = p.ty - p.y, L = Math.hypot(dx, dy);
    if (L < 0.03 || p.alpha <= 0.01) { p.gone = true; p.alpha = 0; return; }
    const k = Math.min(L, sp * 0.9 * dt);
    marchSetPose(p, p.x + dx / L * k, p.y + dy / L * k, surfaceHeight(p.x + dx / L * k, p.y + dy / L * k), dx / L, dy / L);
    if (p.banner) p.face = [dx / L, dy / L];
    p.alpha = Math.min(p.alpha, (L - k) / (p.l0 * 0.7));
    p.step += dt * sp * 12;
  }
}
function marchLeaveOne(p) {
  const fx = p.fx || 1, fy = p.fy || 0, r = 0.8 + Math.random(), side = Math.random() < 0.5 ? 1 : -1;
  p.tx = p.x + fx * r * 0.5 - fy * side * 0.35; p.ty = p.y + fy * r * 0.5 + fx * side * 0.35;
  p.st = 'leave'; p.l0 = Math.hypot(p.tx - p.x, p.ty - p.y) || 1;
}
// per le auto il corteo è un ostacolo (traffic.js vGridBuild): un "veicolo" finto per ogni persona sulla strada
function marchGhosts() {
  const g = MARCH.g, out = [];
  if (!g) return out;
  for (const p of g.people) {
    if (p.gone || p.alpha < 0.15 || (p.st !== 'follow' && p.st !== 'toSpot') || p.x == null) continue;
    const list = p.banner ? [[0, 0], [-(p.face[1]), p.face[0]], [p.face[1], -p.face[0]]] : [[0, 0]];
    for (const [ox, oy] of list) {
      const k = p.banner ? (p.bw || PROTEST.bannerWalk) * 0.85 : 0, x = p.x + ox * k, y = p.y + oy * k, fx = p.fx || 1, fy = p.fy || 0;
      out.push({ kind: 'march', march: true, ghost: true, seg: 0, s: 0, pts: [[x, y, p.h, 1, 0], [x + fx * 0.1, y + fy * 0.1, p.h, 1, 0]], sp: { mx: x, my: y, h: p.h } });
    }
  }
  return out;
}
// strada tolta sotto il corteo: tutti a casa
function marchOnRoadRemoved(x, y) {
  const g = MARCH.g;
  if (!g || g.phase === 'leave') return;
  const hit = (g.path && g.path.X.some((px, i) => Math.floor(px) === x && Math.floor(g.path.Y[i]) === y)) || g.people.some(p => p.x != null && Math.floor(p.x) === x && Math.floor(p.y) === y);
  if (hit) marchLeave(g);
}
// lista da disegnare con i veicoli (vehiclesByTile)
function marchDrawList() { const g = MARCH.g; return g ? g.people.filter(p => !p.gone && p.alpha > 0.02 && p.x != null) : []; }

// ---- disegno ----
// quanto è alzato il braccio con il cartello, la bandiera o il pugno (0..1); al presidio a ritmo
function protLift(v) {
  const P = v.prot, stand = v.st === 'stand', t = animT * (stand ? 3.1 : 1.7) + P.ph;
  if (P.item === 'sign') return stand ? 0.78 + 0.22 * Math.sin(t) : 0.82;
  if (P.item === 'flag') return 0.9;
  if (P.item === 'fist') return Math.max(0, Math.min(1, Math.sin(t) * 1.6 - (stand ? 0.3 : 0.7)));
  return 0;
}
function drawMarcher(c, v) {
  if (!DETAIL) return;
  if (v.st === 'stand' && v.alpha >= 0.99 && (!v.banner || v.bw === PROTEST.bannerHalf) && drawMarcherCached(c, v)) return;   // al presidio: immagini già pronte
  if (v.banner) { const ga = c.globalAlpha; c.globalAlpha = ga * Math.min(1, v.alpha); try { drawProtBanner(c, v); } finally { c.globalAlpha = ga; } return; }
  if (v.alpha < 0.99) drawPedDark(c, v, 0, v.alpha); else drawPed(c, v);
}
// Al presidio la gente sta ferma e alza il cartello a ritmo: un manifestante si disegna una volta per zoom e per uno dei 4
// momenti del ritmo (MSPR) e poi si copia (in una folla di 30 persone il disegno dal vivo costava qualche millisecondo a
// fotogramma). Al massimo MSPR_MAX pixel di immagini; oltre, o da vicinissimo, dal vivo come prima.
const MSPR = new Map(), MSPR_MAX = 4e6, MSPR_Q = 4;
MSPR.px = 0;
function drawMarcherCached(c, v) {
  const T = c.getTransform(), s = T.a;
  if (T.b || T.c || s !== T.d || s > 6 || window.BCACHE_OFF) return false;
  const ph = v.banner ? 0 : v.prot.ph, f = (animT * 3.1 + ph) / (Math.PI * 2), q = ((Math.floor(f * MSPR_Q) % MSPR_Q) + MSPR_Q) % MSPR_Q;
  const key = v.mid + '|' + s + '|' + q + '|' + (WX_UMB ? 1 : 0) + '|' + LANG;
  const W = Math.ceil(30 * s), H = Math.ceil(30 * s), ox = 15, oy = 24;
  let cv = MSPR.get(key);
  if (!cv) {
    if (MSPR.px + W * H > MSPR_MAX) {   // si buttano le più vecchie
      for (const [k, e] of MSPR) { MSPR.delete(k); MSPR.px -= e.width * e.height; if (MSPR.px + W * H <= MSPR_MAX) break; }
      if (MSPR.px + W * H > MSPR_MAX) return false;
    }
    cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), [x0, y0] = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h);
    g.setTransform(s, 0, 0, s, (ox - x0) * s, (oy - y0) * s);
    const at = animT;
    animT = ((q + 0.5) / MSPR_Q * Math.PI * 2 - ph) / 3.1;   // il momento del ritmo di questa immagine
    try { if (v.banner) drawProtBanner(g, v); else drawPed(g, v); } finally { animT = at; }
    MSPR.set(key, cv); MSPR.px += W * H;
  } else { MSPR.delete(key); MSPR.set(key, cv); }   // usata adesso: in fondo alla fila
  const [x0, y0] = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(cv, Math.round(x0 * s + T.e - ox * s), Math.round(y0 * s + T.f - oy * s));
  c.restore();
  animSeen = true;
  return true;
}
// cartello, bandiera o megafono in mano (drawPed lo chiama dopo la testa: hand = la mano alzata)
function drawProtItem(c, v, hand, x0, y0, sx, sy, back, line) {
  const P = v.prot;
  if (P.item === 'sign') {
    const bob = v.st === 'stand' ? Math.sin(animT * 3.1 + P.ph) * 0.5 : Math.sin(v.step * 0.5) * 0.25;
    const top = hand[1] - 3.3 + bob, cx = hand[0] + 0.15, w = 2.45, h = 1.75, cy = top - h + 0.2;
    line([hand[0], hand[1] + 0.5], [hand[0] + 0.15, top], '#7a5a36', 0.45);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(cx - w + 0.35, cy - h + 0.35, w * 2, h * 2);
    c.fillStyle = P.board; c.fillRect(cx - w, cy - h, w * 2, h * 2);
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(cx, cy - h, w, h * 2);
    c.strokeStyle = 'rgba(60,40,20,0.55)'; c.lineWidth = 0.25; c.strokeRect(cx - w, cy - h, w * 2, h * 2);
    protPic(c, P.pic === 'cause' ? P.cause : P.pic, cx, cy, w * 0.8, h * 0.8);
  } else if (P.item === 'flag') {
    const top = hand[1] - 6.2, x = hand[0] + 0.1;
    line([hand[0], hand[1] + 0.9], [x, top], '#6a4a2e', 0.4);
    const W = 3.6, H = 2.3, dir = back ? -1 : 1, t = animT * 5 + P.ph, pts = [];
    for (let i = 0; i <= 6; i++) { const f = i / 6; pts.push([x + dir * W * f, top + Math.sin(t - f * 3) * 0.45 * f]); }
    c.fillStyle = P.col; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (const q of pts) c.lineTo(q[0], q[1]);
    for (let i = pts.length - 1; i >= 0; i--) c.lineTo(pts[i][0], pts[i][1] + H);
    c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.16)'; c.beginPath(); c.moveTo(pts[3][0], pts[3][1]); for (let i = 3; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); for (let i = pts.length - 1; i >= 3; i--) c.lineTo(pts[i][0], pts[i][1] + H); c.closePath(); c.fill();
    if (P.col === '#ffffff') { c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 0.2; c.stroke(); }
  } else if (P.item === 'mega') {
    const hx = hand[0], hy = hand[1] - 0.2, L = 2.1, ex = hx + sx * L, ey = hy + sy * L * 0.5 - 0.2;
    const nx = -(ey - hy), ny = ex - hx, nl = Math.hypot(nx, ny) || 1;
    const w0 = 0.35, w1 = 1.05;
    c.fillStyle = '#f2f2f2'; c.beginPath();
    c.moveTo(hx + nx / nl * w0, hy + ny / nl * w0); c.lineTo(ex + nx / nl * w1, ey + ny / nl * w1); c.lineTo(ex - nx / nl * w1, ey - ny / nl * w1); c.lineTo(hx - nx / nl * w0, hy - ny / nl * w0); c.closePath(); c.fill();
    c.strokeStyle = '#d8452f'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(ex + nx / nl * w1, ey + ny / nl * w1); c.lineTo(ex - nx / nl * w1, ey - ny / nl * w1); c.stroke();
  }
}
// disegno sul cartello (cx, cy = centro, w, h = mezza larghezza e mezza altezza)
function protPic(c, pic, cx, cy, w, h) {
  const s = Math.min(w, h * 1.4);
  const fill = (col, f) => { c.fillStyle = col; c.beginPath(); f(); c.fill(); };
  const slash = () => { c.strokeStyle = '#e0303a'; c.lineWidth = s * 0.22; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - s * 0.6, cy - h * 0.75); c.lineTo(cx + s * 0.6, cy + h * 0.75); c.stroke(); };
  switch (pic) {
    case 'jobs':   // valigetta
      c.fillStyle = '#7a4a26'; c.fillRect(cx - s * 0.62, cy - h * 0.35, s * 1.24, h * 1.05);
      c.strokeStyle = '#7a4a26'; c.lineWidth = s * 0.14; c.strokeRect(cx - s * 0.26, cy - h * 0.72, s * 0.52, h * 0.37);
      c.fillStyle = '#e0b04a'; c.fillRect(cx - s * 0.08, cy - h * 0.05, s * 0.16, h * 0.3); break;
    case 'water':  // goccia
      fill('#2f80d8', () => { c.moveTo(cx, cy - h * 0.85); c.quadraticCurveTo(cx + s * 0.7, cy + h * 0.05, cx, cy + h * 0.8); c.quadraticCurveTo(cx - s * 0.7, cy + h * 0.05, cx, cy - h * 0.85); });
      fill('rgba(255,255,255,0.6)', () => c.ellipse(cx - s * 0.18, cy + h * 0.12, s * 0.1, h * 0.2, 0, 0, Math.PI * 2)); break;
    case 'power':  // fulmine
      fill('#f2b81a', () => { c.moveTo(cx + s * 0.2, cy - h * 0.9); c.lineTo(cx - s * 0.45, cy + h * 0.12); c.lineTo(cx - s * 0.02, cy + h * 0.12); c.lineTo(cx - s * 0.22, cy + h * 0.9); c.lineTo(cx + s * 0.48, cy - h * 0.18); c.lineTo(cx + s * 0.05, cy - h * 0.18); c.closePath(); });
      c.strokeStyle = 'rgba(80,50,0,0.6)'; c.lineWidth = s * 0.06; c.stroke(); break;
    case 'taxes':  // euro barrato
      c.strokeStyle = '#7a3fb8'; c.lineWidth = s * 0.2; c.lineCap = 'butt'; c.beginPath(); c.arc(cx + s * 0.1, cy, h * 0.62, Math.PI * 0.3, Math.PI * 1.7); c.stroke();
      c.lineWidth = s * 0.13; c.beginPath(); c.moveTo(cx - s * 0.62, cy - h * 0.15); c.lineTo(cx + s * 0.25, cy - h * 0.15); c.moveTo(cx - s * 0.62, cy + h * 0.18); c.lineTo(cx + s * 0.18, cy + h * 0.18); c.stroke();
      slash(); break;
    case 'pollution':   // nuvola di fumo barrata
      fill('#6b6f78', () => { c.arc(cx - s * 0.3, cy + h * 0.1, h * 0.38, 0, Math.PI * 2); c.arc(cx + s * 0.05, cy - h * 0.15, h * 0.48, 0, Math.PI * 2); c.arc(cx + s * 0.38, cy + h * 0.12, h * 0.34, 0, Math.PI * 2); });
      c.fillStyle = '#6b6f78'; c.fillRect(cx - s * 0.3, cy + h * 0.05, s * 0.68, h * 0.42);
      slash(); break;
    case 'safety': // scudo
      fill('#2f4fa8', () => { c.moveTo(cx - s * 0.55, cy - h * 0.75); c.lineTo(cx + s * 0.55, cy - h * 0.75); c.lineTo(cx + s * 0.5, cy + h * 0.05); c.quadraticCurveTo(cx + s * 0.3, cy + h * 0.65, cx, cy + h * 0.88); c.quadraticCurveTo(cx - s * 0.3, cy + h * 0.65, cx - s * 0.5, cy + h * 0.05); c.closePath(); });
      fill('#f2c230', () => c.arc(cx, cy - h * 0.05, h * 0.25, 0, Math.PI * 2)); break;
    case 'trash':  // sacco della spazzatura barrato
      fill('#2b2b30', () => { c.ellipse(cx, cy + h * 0.18, s * 0.48, h * 0.62, 0, 0, Math.PI * 2); });
      fill('#2b2b30', () => { c.moveTo(cx - s * 0.18, cy - h * 0.78); c.lineTo(cx + s * 0.18, cy - h * 0.78); c.lineTo(cx, cy - h * 0.35); c.closePath(); });
      slash(); break;
    case 'services':   // croce rossa
      c.fillStyle = '#d0353a'; c.fillRect(cx - s * 0.18, cy - h * 0.78, s * 0.36, h * 1.56); c.fillRect(cx - s * 0.55, cy - h * 0.24, s * 1.1, h * 0.48); break;
    case 'shops':  // carrello della spesa
      c.strokeStyle = '#e07b20'; c.lineWidth = s * 0.14; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
      c.moveTo(cx - s * 0.75, cy - h * 0.7); c.lineTo(cx - s * 0.5, cy - h * 0.7); c.lineTo(cx - s * 0.3, cy + h * 0.3); c.lineTo(cx + s * 0.55, cy + h * 0.3); c.lineTo(cx + s * 0.7, cy - h * 0.4); c.lineTo(cx - s * 0.42, cy - h * 0.4); c.stroke();
      fill('#e07b20', () => { c.arc(cx - s * 0.22, cy + h * 0.68, s * 0.13, 0, Math.PI * 2); c.arc(cx + s * 0.45, cy + h * 0.68, s * 0.13, 0, Math.PI * 2); }); break;
    case 'traffic':    // auto barrata
      c.fillStyle = '#5a5f6e'; c.fillRect(cx - s * 0.7, cy - h * 0.05, s * 1.4, h * 0.5); c.fillRect(cx - s * 0.38, cy - h * 0.42, s * 0.76, h * 0.4);
      fill('#2b2b30', () => { c.arc(cx - s * 0.38, cy + h * 0.5, s * 0.17, 0, Math.PI * 2); c.arc(cx + s * 0.38, cy + h * 0.5, s * 0.17, 0, Math.PI * 2); });
      slash(); break;
    case 'no':     // NO
      c.strokeStyle = '#d8302f'; c.lineWidth = s * 0.16; c.lineCap = 'butt'; c.lineJoin = 'miter'; c.beginPath();
      c.moveTo(cx - s * 0.75, cy + h * 0.6); c.lineTo(cx - s * 0.75, cy - h * 0.6); c.lineTo(cx - s * 0.2, cy + h * 0.6); c.lineTo(cx - s * 0.2, cy - h * 0.6); c.stroke();
      c.beginPath(); c.ellipse(cx + s * 0.42, cy, s * 0.28, h * 0.58, 0, 0, Math.PI * 2); c.stroke(); break;
    case 'face':   // faccina arrabbiata
      fill('#f2c230', () => c.arc(cx, cy, h * 0.82, 0, Math.PI * 2));
      c.fillStyle = '#2b2b30'; c.fillRect(cx - s * 0.32, cy - h * 0.25, s * 0.14, h * 0.2); c.fillRect(cx + s * 0.18, cy - h * 0.25, s * 0.14, h * 0.2);
      c.strokeStyle = '#2b2b30'; c.lineWidth = s * 0.1; c.beginPath(); c.arc(cx, cy + h * 0.55, h * 0.35, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); break;
    default:       // scritta a mano
      c.strokeStyle = '#2b2b30'; c.lineWidth = h * 0.18; c.lineCap = 'round'; c.beginPath();
      for (const [k, l] of [[-0.45, 0.8], [0, 0.65], [0.45, 0.75]]) { c.moveTo(cx - s * l * 0.7, cy + h * k); for (let i = 1; i <= 4; i++) c.lineTo(cx - s * l * 0.7 + s * l * 1.4 * i / 4, cy + h * k + (i % 2 ? -0.12 : 0.12) * h); }
      c.stroke();
  }
  c.lineCap = 'butt'; c.lineJoin = 'miter';
}
// striscione: due persone che lo tengono e la stoffa con la scritta nella lingua del gioco; davanti (verso face) si
// vede la scritta, dietro la stoffa senza scritta
function drawProtBanner(c, v) {
  const { mx, my, h } = v.pos, f = v.face || [1, 0], a = [-f[1], f[0]], W = v.bw || PROTEST.bannerWalk, C = PROTEST_CAUSES[v.cause];
  const stand = v.st === 'stand', walk = v.st === 'follow' || v.st === 'toSpot' || v.st === 'leave';
  const ends = [[mx + a[0] * W, my + a[1] * W], [mx - a[0] * W, my - a[1] * W]];
  const carrier = (p, q) => {
    const cx = q[0] - f[0] * 0.035, cy = q[1] - f[1] * 0.035;
    p.pos = { mx: cx, my: cy, h }; p.pts = [[cx, cy, h, 1, 0], [cx + f[0] * 0.01, cy + f[1] * 0.01, h, 1, 0]]; p.seg = 0; p.s = 0;
    p.step = stand ? 0 : v.step + (p === v.carriers[1] ? 1.2 : 0);
    p.st = v.st;
    drawPed(c, p);
  };
  const front = f[0] + f[1] > 0;   // la faccia con la scritta guarda verso lo schermo
  const order = [0, 1].sort((i, j) => (ends[i][0] + ends[i][1]) - (ends[j][0] + ends[j][1]));
  if (front) for (const i of order) carrier(v.carriers[i], ends[i]);
  // stoffa: tra i due bastoni, un po' davanti a chi la tiene
  const z0 = 3.0, z1 = 8.6, bob = walk ? Math.sin(v.step * 0.5) * 0.18 : 0;
  const P = (q, z) => { const [x, y] = iso(0, 0, q[0] + f[0] * 0.02, q[1] + f[1] * 0.02, h); return [x, y - z - bob]; };
  const L = ends[0], R = ends[1];
  // bastoni
  for (const q of [L, R]) { const b = P(q, 1.2), t = P(q, 9.8); c.strokeStyle = '#7a5a36'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(t[0], t[1]); c.stroke(); }
  const n = 8, wave = i => Math.sin(animT * 2.4 + i * 0.9) * 0.22 * Math.sin(Math.PI * i / n);
  const topE = [], botE = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, q = [L[0] + (R[0] - L[0]) * t, L[1] + (R[1] - L[1]) * t], sag = Math.sin(Math.PI * t) * 0.45;
    const w = wave(i); topE.push(P(q, z1 - sag + w)); botE.push(P(q, z0 - sag * 0.6 + w));
  }
  const cloth = front ? '#f5f1e6' : '#ddd7c8';
  c.fillStyle = cloth; c.beginPath(); c.moveTo(topE[0][0], topE[0][1]);
  for (const q of topE) c.lineTo(q[0], q[1]);
  for (let i = botE.length - 1; i >= 0; i--) c.lineTo(botE[i][0], botE[i][1]);
  c.closePath(); c.fill();
  c.strokeStyle = 'rgba(60,50,40,0.35)'; c.lineWidth = 0.25; c.stroke();
  // fasce colorate in alto e in basso
  const band = (k0, k1) => {
    c.fillStyle = C.col; c.beginPath();
    for (let i = 0; i <= n; i++) { const p = [topE[i][0] + (botE[i][0] - topE[i][0]) * k0, topE[i][1] + (botE[i][1] - topE[i][1]) * k0]; if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
    for (let i = n; i >= 0; i--) { const p = [topE[i][0] + (botE[i][0] - topE[i][0]) * k1, topE[i][1] + (botE[i][1] - topE[i][1]) * k1]; c.lineTo(p[0], p[1]); }
    c.closePath(); c.fill();
  };
  band(0, 0.13); band(0.87, 1);
  if (front) {   // scritta: da sinistra a destra sullo schermo
    const word = protestWord(v.cause) + '!';
    let A0 = topE, B0 = botE;
    if (topE[n][0] < topE[0][0]) { A0 = topE.slice().reverse(); B0 = botE.slice().reverse(); }
    const at = (u, k) => { const fi = u * n, i = Math.min(n - 1, Math.floor(fi)), t = fi - i;
      const tx = A0[i][0] + (A0[i + 1][0] - A0[i][0]) * t, ty = A0[i][1] + (A0[i + 1][1] - A0[i][1]) * t;
      const bx = B0[i][0] + (B0[i + 1][0] - B0[i][0]) * t, by = B0[i][1] + (B0[i + 1][1] - B0[i][1]) * t;
      return [tx + (bx - tx) * k, ty + (by - ty) * k]; };
    const cols = word.length * 4 - 1, u0 = 0.07, u1 = 0.93, cw = (u1 - u0) / cols, v0 = 0.24, vh = (0.76 - 0.24) / 5;
    c.fillStyle = shadeC(C.col, -0.15);
    for (let li = 0; li < word.length; li++) {
      const gph = LS_FONT[word[li]]; if (!gph) continue;
      for (let y = 0; y < 5; y++) {
        let x = 0;
        while (x < 3) {
          if (gph[y * 3 + x] !== '1') { x++; continue; }
          let x2 = x; while (x2 < 3 && gph[y * 3 + x2] === '1') x2++;
          const ua = u0 + (li * 4 + x) * cw, ub = u0 + (li * 4 + x2) * cw, ka = v0 + y * vh, kb = v0 + (y + 1) * vh;
          const p1 = at(ua, ka), p2 = at(ub, ka), p3 = at(ub, kb), p4 = at(ua, kb);
          c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.lineTo(p3[0], p3[1]); c.lineTo(p4[0], p4[1]); c.closePath(); c.fill();
          x = x2;
        }
      }
    }
  }
  if (!front) for (const i of order) carrier(v.carriers[i], ends[i]);
  animSeen = true;
}
// segnaposto sopra il corteo, da lontano (le persone si vedono solo da vicino)
function drawProtestPin(c) {
  const g = MARCH.g;
  if (!g || window.__noIcons || zoomLevel() >= 2 || g.phase === 'leave') return;
  let x = 0, y = 0, h = 0, n = 0;
  for (const p of g.people) if (!p.gone && p.alpha > 0.3 && p.x != null) { x += p.x; y += p.y; h += p.h || 0; n++; }
  if (!n) return;
  const [sx, sy] = iso(0, 0, x / n, y / n, h / n);
  drawStatusIconCached(c, 'protest', sx, sy - 16);
}
STATUS_COLORS.protest = '#d8452f';
STATUS_SYMBOLS.protest = function (c, x, y, k) {   // megafono
  c.fillStyle = k;
  c.beginPath(); c.moveTo(x - 3.4, y - 1.1); c.lineTo(x - 1.2, y - 1.1); c.lineTo(x + 2.9, y - 3.5); c.lineTo(x + 2.9, y + 3.5); c.lineTo(x - 1.2, y + 1.1); c.lineTo(x - 3.4, y + 1.1); c.closePath(); c.fill();
  c.fillRect(x - 2.6, y + 1, 1.2, 2.4);
};

// ---- suono (ambience.js): quanta gente che protesta c'è vicino al centro dello schermo ----
function protestAmbWeight(cx, cy, R) {
  const g = MARCH.g;
  if (!g || g.phase === 'leave') return 0;
  let n = 0;
  for (const p of g.people) if (!p.gone && p.alpha > 0.5 && p.x != null && Math.hypot(p.x - cx, p.y - cy) < R) n++;
  return Math.min(1, n / 18);
}
function ambChant(k) {   // coro a ritmo (ta-ta-ta, ta-ta) e ogni tanto un fischietto
  const t = ambNow(), dest = ambDest(Math.random() * 0.5 - 0.25);
  for (const [o, d] of [[0, 0.16], [0.24, 0.16], [0.48, 0.3], [0.95, 0.16], [1.19, 0.34]]) {
    ambNoise(t + o, d, 0.03 * k, 'bandpass', 620, 1.4, dest, 820);
    ambNoise(t + o, d * 0.9, 0.014 * k, 'bandpass', 1500, 1.8, dest, 1800);
  }
  if (Math.random() < 0.3) ambOsc('sine', 2900, t + 1.7, 0.35, 0.012 * k, { dest, glide: [[0.1, 3150], [0.2, 2850], [0.3, 3100]] });
}

// ---- scheda in alto a sinistra ----
const PCARD = { shape: '', mini: false, live: [], timer: 0, mode: '' };
function protestIcon(size) {   // megafono su un tondo rosso
  const cv = document.createElement('canvas'), s = size / 24;
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d'); c.setTransform(s, 0, 0, s, 12 * s, 10 * s);
  drawStatusIcon(c, 'protest', 0, 0);
  return cv;
}
function protestLook(mx, my) {
  if (cam.zi < 3) cam.zi = 3;
  const z = zoomLevel(), [x, y] = iso(0, 0, mx, my, surfaceHeight(mx, my));
  cam.x = view.w / 2 - x * z; cam.y = view.h / 2 - y * z;
  clampCamera(); requestDraw();
}
function protestGoTo() {
  const g = MARCH.g, P = game.protest;
  if (g && g.phase !== 'leave') {
    let x = 0, y = 0, n = 0;
    for (const p of g.people) if (!p.gone && p.x != null && p.alpha > 0.3) { x += p.x; y += p.y; n++; }
    if (n) { protestLook(x / n, y / n); return; }
    if (g.F) { protestLook(g.F.entry.x + 0.5, g.F.entry.y + 0.5); return; }
  }
  const top = protestTop(), k = top ? top.cause : P && P.cause;
  const c = k && protestCentroid(k);
  if (c) protestLook(c.x, c.y);
}
function protestTimeText(gameSec) {
  const s = Math.max(0, Math.round(gameSec / Math.max(1, game.speed || 1)));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function protestWhere() {
  const g = MARCH.g, P = game.protest;
  if (P.state !== 'active') return '';
  const b = g && g.F ? g.F.b : null, hall = b && b.kind === 'townHall';
  if (g && g.phase === 'march') return hall ? TR('Il corteo sta andando verso il municipio: le auto dietro aspettano.') : b ? TR('Il corteo sta andando verso: {b}. Le auto dietro aspettano.', { b: buildingName(b) }) : TR('Il corteo sfila per le strade: le auto dietro aspettano.');
  if (g && g.phase === 'rally') return hall ? TR('Presidio davanti al municipio.') : b ? TR('Presidio davanti a: {b}.', { b: buildingName(b) }) : TR('Presidio in mezzo al quartiere.');
  if (!protestDaytime()) return TR('Di notte sono a casa: domattina tornano in piazza.');
  return TR('Si stanno preparando per scendere in piazza.');
}
function renderProtestCard(box, top) {
  const P = game.protest, k = top.cause, C = PROTEST_CAUSES[k];
  box.innerHTML = '';
  box.className = top.mode + (PCARD.mini ? ' mini' : '');
  PCARD.live = [];
  const live = (tag, cls, fn) => { const e = el(tag, cls, fn()); PCARD.live.push(() => { const t = fn(); if (e.textContent !== t) e.textContent = t; }); return e; };
  const title = top.mode === 'warn' ? TR('La gente è scontenta') : top.mode === 'promised' ? TR('Promessa ai manifestanti') : P.level >= 2 ? TR('Sciopero generale') : TR('Manifestazione');
  if (PCARD.mini) {
    box.appendChild(protestIcon(22));
    box.appendChild(live('span', 'pr-mini', () => title + ' · ' + protestName(k) + (top.mode === 'promised' ? ' · ' + protestTimeText(P.promiseT) : '')));
    box.title = TR('Clicca per aprire');
    box.onclick = () => { PCARD.mini = false; protestCardTick(true); };
    return;
  }
  box.onclick = null; box.title = '';
  const head = el('div', 'pr-head');
  head.appendChild(protestIcon(30));
  head.appendChild(el('b', null, title));
  const mini = el('button', 'pr-min', '−'); mini.title = TR('Rimpicciolisci');
  mini.addEventListener('click', e => { e.stopPropagation(); PCARD.mini = true; protestCardTick(true); });
  head.appendChild(mini);
  box.appendChild(head);
  const cause = el('div', 'pr-cause');
  const chip = el('span', 'pr-chip', protestWord(k)); chip.style.background = C.col;
  cause.append(document.createTextNode(top.mode === 'promised' ? TR('Hai promesso di sistemare:') + ' ' : TR('Motivo:') + ' '), chip);
  box.appendChild(cause);
  box.appendChild(live('div', 'pr-detail', () => protestDetail(k)));
  const barBox = el('div', 'pr-bar'), fill = el('div', 'pr-fill');
  barBox.appendChild(fill);
  if (top.mode === 'warn') {
    box.appendChild(live('div', 'pr-time', () => {
      const m = (game.protest.meter[k] || 0), s = (1 - m) * PROTEST.build / Math.max(1, game.speed || 1);
      return s < 60 ? TR('Se non sistemi, tra meno di un minuto scendono in piazza.') : TR('Se non sistemi, tra circa {m} minuti scendono in piazza.', { m: Math.ceil(s / 60) });
    }));
    fill.style.background = '#f0a030';
    PCARD.live.push(() => { fill.style.width = Math.round((game.protest.meter[k] || 0) * 100) + '%'; });
    box.appendChild(barBox);
  } else if (top.mode === 'active') {
    box.appendChild(live('div', 'pr-strike', () => TR('Sciopero: fattorie, fabbriche, negozi e uffici producono il {n}% in meno.', { n: Math.round(PROTEST.strike[game.protest.level] * 100) })));
    box.appendChild(live('div', 'pr-where', protestWhere));
    box.appendChild(live('div', 'pr-time', () => TR('Sistemato: {p}%', { p: Math.round(protestFixedShare(k) * 100) })));
    fill.style.background = '#a7f070';
    PCARD.live.push(() => { fill.style.width = Math.round(protestFixedShare(k) * 100) + '%'; });
    box.appendChild(barBox);
  } else {
    box.appendChild(live('div', 'pr-time', () => TR('Tempo per mantenerla: {t}', { t: protestTimeText(game.protest.promiseT) }) + ' · ' + TR('Sistemato: {p}%', { p: Math.round(protestFixedShare(k) * 100) })));
    fill.style.background = '#6fb0ff';
    PCARD.live.push(() => { fill.style.width = Math.round(protestFixedShare(k) * 100) + '%'; });
    box.appendChild(barBox);
  }
  box.appendChild(el('div', 'pr-tip', TR('Cosa fare:') + ' ' + TR(C.tip)));
  const btns = el('div', 'pr-btns');
  const go = el('button', null, TR('Vai a vedere'));
  go.addEventListener('click', e => { e.stopPropagation(); protestGoTo(); });
  btns.appendChild(go);
  if (top.mode === 'active') {
    const meet = el('button', 'pr-meet', TR('Incontra i manifestanti'));
    meet.disabled = !protestCanPromise();
    meet.addEventListener('click', e => { e.stopPropagation(); protestPromise(); });
    btns.appendChild(meet);
  }
  box.appendChild(btns);
  if (top.mode === 'active') {
    const note = !protestHall() ? TR('Per parlare con loro serve il municipio aperto.') : P.promised ? TR('Hai già fatto una promessa: adesso devi sistemare.') : TR('Promettendo tornano a casa e lo sciopero si ferma: avrai {m} minuti per sistemare. Se non ce la fai: sciopero generale.', { m: Math.round(PROTEST.promise / 60) });
    box.appendChild(el('div', 'pr-note', note));
  }
}
function protestCardTick(force) {
  const box = document.getElementById('protest');
  if (!box) return;
  const top = game.started && protestOn() && !(typeof menuIsOpen === 'function' && menuIsOpen()) ? protestTop() : null;
  if (!top) {
    if (!box.hidden) { box.hidden = true; document.body.classList.remove('protest-open'); }
    PCARD.shape = ''; PCARD.mode = '';
    return;
  }
  const P = game.protest;
  if (top.mode + top.cause !== PCARD.mode) {   // avviso nuovo: sul telefono parte ridotta (lo schermo è piccolo), si apre con un tocco
    PCARD.mode = top.mode + top.cause;
    PCARD.mini = window.matchMedia && matchMedia('(max-width: 820px), (max-height: 520px)').matches;
  }
  const shape = [top.mode, top.cause, P.level, PCARD.mini, !!protestHall(), P.promised, LANG].join('|');
  if (force || shape !== PCARD.shape) { PCARD.shape = shape; renderProtestCard(box, top); }
  else for (const f of PCARD.live) f();
  box.hidden = false;
  document.body.classList.add('protest-open');   // la scheda (anche ridotta) sta dove c'è l'aiuto dei tasti
}
setInterval(() => { try { protestCardTick(); } catch (e) { /* niente: la scheda riprova tra mezzo secondo */ } }, 500);
// pannello del municipio
function protestShape() { const t = protestTop(); return t ? t.mode + t.cause + (game.protest.level || 0) + (game.protest.promised ? 'p' : '') : ''; }
function protestPanelSection(box) {
  const top = protestTop();
  if (!top) return;
  const P = game.protest, k = top.cause;
  box.appendChild(el('div', 'plabel', top.mode === 'warn' ? TR('La gente è scontenta') : top.mode === 'promised' ? TR('Promessa ai manifestanti') : P.level >= 2 ? TR('Sciopero generale') : TR('Manifestazione')));
  box.appendChild(liveText('div', 'pwarn', () => TR('Motivo:') + ' ' + protestName(k) + ' — ' + protestDetail(k)));
  if (top.mode === 'active') {
    const b = el('button', 'pmeet', TR('Incontra i manifestanti'));
    b.disabled = !protestCanPromise();
    b.addEventListener('click', () => protestPromise());
    box.appendChild(b);
    box.appendChild(el('div', 'pnote', P.promised ? TR('Hai già fatto una promessa: adesso devi sistemare.') : TR('Promettendo tornano a casa e lo sciopero si ferma: avrai {m} minuti per sistemare. Se non ce la fai: sciopero generale.', { m: Math.round(PROTEST.promise / 60) })));
  } else if (top.mode === 'promised') box.appendChild(liveText('div', 'pnote', () => TR('Tempo per mantenerla: {t}', { t: protestTimeText(game.protest.promiseT) }) + ' · ' + TR('Sistemato: {p}%', { p: Math.round(protestFixedShare(k) * 100) })));
  box.appendChild(el('div', 'pnote', TR('Cosa fare:') + ' ' + TR(PROTEST_CAUSES[k].tip)));
}
// consiglio nella finestra Produzione (stats.js)
function protestTip() {
  const top = protestTop();
  if (!top) return null;
  const k = top.cause;
  if (top.mode === 'warn') return TR('La gente è scontenta per {c} ({d}): se non sistemi scende in piazza.', { c: protestName(k), d: protestDetail(k) });
  if (top.mode === 'promised') return TR('Hai promesso di sistemare {c}: mancano {t}.', { c: protestName(k), t: protestTimeText(game.protest.promiseT) });
  return TR('Manifestazione per {c}: sciopero, si produce il {n}% in meno. {tip}', { c: protestName(k), n: Math.round(PROTEST.strike[game.protest.level] * 100), tip: TR(PROTEST_CAUSES[k].tip) });
}

// ---- salvataggio ----
function protestSave() {
  const P = game.protest;
  if (!P) return undefined;
  const meter = {};
  for (const k in P.meter) meter[k] = Math.round(P.meter[k] * 1000) / 1000;
  return { m: meter, c: P.cause, s: P.state, l: P.level, t: Math.round(P.t), p: P.promised ? 1 : 0, pt: Math.round(P.promiseT), co: Math.round(P.cool), mo: P.mood ? { k: P.mood.key, v: P.mood.v, t: Math.round(P.mood.t) } : null };
}
function protestLoad(d) {
  game.protest = null;
  MARCH.g = null;
  if (!d) return;
  const P = protestState();
  for (const k in d.m || {}) if (PROTEST_CAUSES[k]) P.meter[k] = +d.m[k] || 0;
  if (PROTEST_CAUSES[d.c] && (d.s === 'active' || d.s === 'promised')) Object.assign(P, { cause: d.c, state: d.s, level: d.l | 0 || 1, t: d.t || 0, promised: !!d.p, promiseT: d.pt || 0 });
  P.cool = d.co || 0;
  if (d.mo) P.mood = { key: d.mo.k, v: d.mo.v, t: d.mo.t };
}

// icona del capitolo del manuale (manual.js)
try { ICONS.protest = protestIcon(48).toDataURL(); } catch (e) { /* niente icona */ }
