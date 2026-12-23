// ---------- Ordinanze del municipio (laws.js, 0.43.0, 19/12, richiesta dell'utente: "Facciamo 1 3 4") ----------
// Leggi della città che si accendono e si spengono nella finestra Ordinanze (tasto L o pulsante nel pannello del
// municipio). Ognuna costa ogni minuto (voce "Ordinanze" nella finestra Produzione) e cambia qualcosa: furti,
// incendi, malati, spazzatura, corrente, acqua, turisti, velocità delle auto, felicità.
// - Servono il municipio (finito): senza sono sospese (nessun effetto e nessun costo).
// - Si sbloccano con il livello della città (CITY_LEVELS in goals.js: `level` = indice).
// - Effetti: LAW_FX = prodotto dei moltiplicatori `fx` delle ordinanze accese; nel codice lawFx('crime') ecc.
//   (1 = niente). Chiavi: power, water, bills, trash, recycle, accidents, slow, crime, sick, fire, locali, fare, walk,
//   jobsSad, tourists, smog e carSmog (pollution.js), walkTrips (viaggi a piedi, traffic.js), seats (posti nelle scuole,
//   city.js), commute (viaggi in più nell'ora di punta, traffic.js), offices (soldi degli uffici, offices.js). Felicità: `happy` per tutte le case, `happyNear` per le case vicine a una fermata servita
//   (lawHappy -> fattore 'laws' in houseHappiness).
// - Costo al minuto (lawCost): fixed €, per100 € ogni 100 abitanti, perDepot € per deposito di bus o treni,
//   perUnemployed € per disoccupato; `loss: 'bills'` = non si paga, si incassa meno (bollette scontate).
// - Si paga ogni LAW_BILL secondi di gioco; se i fondi non bastano il municipio le sospende tutte.
// game.laws = { map, on: [id], seen: ultimo livello visto, tip, pay } (salvato: on, seen, tip).
const LAW_CATS = [['env', 'Ambiente e consumi'], ['safe', 'Sicurezza e salute'], ['city', 'Città e lavoro']];
const LAWS = [
  { id: 'saveEnergy', cat: 'env', level: 0, icon: 'solarPlant', name: 'Risparmio energetico',
    desc: 'Lampadine LED e case isolate meglio: case e attività usano meno corrente.', cost: { per100: 6 }, fx: { power: 0.85 } },
  { id: 'saveWater', cat: 'env', level: 0, icon: 'waterWell', name: 'Risparmio idrico',
    desc: 'Docce brevi e niente prati annaffiati: si usa meno acqua, ma la gente è un po\' meno contenta.', cost: { per100: 3 }, fx: { water: 0.8 }, happy: -1 },
  { id: 'billCut', cat: 'env', level: 0, icon: 'substation', name: 'Bollette scontate',
    desc: 'La città paga una parte della corrente delle famiglie: incassi meno bollette, ma la gente è più contenta.', cost: { loss: 'bills' }, fx: { bills: 0.6 }, happy: 3 },
  { id: 'recycle', cat: 'env', level: 2, icon: 'recycling', name: 'Raccolta differenziata',
    desc: 'Le famiglie dividono carta, plastica, vetro e metallo: meno spazzatura da raccogliere e il riciclaggio rende di più.', cost: { per100: 10 }, fx: { trash: 0.8, recycle: 1.25 } },
  { id: 'smogFilters', cat: 'env', level: 2, icon: 'coalPlant', name: 'Filtri antismog',
    desc: 'Fabbriche, centrali e impianti montano i filtri sui camini: sporcano l\'aria la metà. Costa per ogni edificio che inquina.', cost: { perPolluter: 8 }, fx: { smog: 0.5 } },
  { id: 'carFree', cat: 'env', level: 3, icon: 'park', name: 'Zona a traffico limitato',
    desc: 'Il centro è chiuso alle auto: più gente va a piedi, le auto inquinano meno, ma chi guida è un po\' scontento.', cost: { fixed: 40, per100: 2 }, fx: { carSmog: 0.6, walkTrips: 1.5 }, happy: -1 },
  { id: 'speed30', cat: 'safe', level: 0, icon: 'road', name: 'Limite di 30 all\'ora',
    desc: 'Nelle strade normali e di terra si va piano: molti meno incidenti e quartieri più tranquilli, ma in auto si arriva un po\' più tardi. Viali e autostrade restano veloci.', cost: { fixed: 20, per100: 2 }, fx: { accidents: 0.4, slow: 0.85 }, happy: 1 },
  { id: 'watch', cat: 'safe', level: 1, icon: 'policeSmall', name: 'Vigilanza di quartiere',
    desc: 'Volontari e telecamere nei quartieri: meno furti e la gente si sente più sicura.', cost: { per100: 8 }, fx: { crime: 0.75 }, happy: 1 },
  { id: 'prevention', cat: 'safe', level: 1, icon: 'clinic', name: 'Prevenzione sanitaria',
    desc: 'Visite e vaccini gratis per tutti: ci si ammala molto meno.', cost: { per100: 8 }, fx: { sick: 0.7 } },
  { id: 'smokeAlarms', cat: 'safe', level: 1, icon: 'fireSmall', name: 'Rilevatori di fumo',
    desc: 'Un rilevatore in ogni edificio: gli incendi scoppiano molto meno spesso.', cost: { per100: 5 }, fx: { fire: 0.6 } },
  { id: 'smokingBan', cat: 'safe', level: 1, icon: 'shopHouse', name: 'Divieto di fumo nei locali',
    desc: 'Non si fuma in bar e ristoranti: meno malati, ma i locali vendono un po\' meno e qualcuno è scontento.', cost: {}, fx: { sick: 0.85, locali: 0.9 }, happy: -1 },
  { id: 'freeTransit', cat: 'city', level: 2, icon: 'busStop', name: 'Bus, tram e treni gratis',
    desc: 'Niente biglietti: la gente cammina più volentieri fino alle fermate e chi abita vicino è più contento. Non incassi più i biglietti di treni e tram.', cost: { perDepot: 40 }, fx: { fare: 0, walk: 1.5 }, happyNear: 2 },
  { id: 'benefit', cat: 'city', level: 2, icon: 'townHall', name: 'Sussidio di disoccupazione',
    desc: 'Chi non trova lavoro riceve un aiuto: la disoccupazione rende molto meno scontenti. Costa per ogni disoccupato.', cost: { perUnemployed: 1 }, fx: { jobsSad: 0.3 } },
  { id: 'scholarships', cat: 'city', level: 2, icon: 'school', name: 'Borse di studio',
    desc: 'La città paga gli studi: nelle scuole e all\'università c\'è un quarto di posti in più, così più gente studia e può lavorare negli uffici.', cost: { per100: 6 }, fx: { seats: 1.25 }, happy: 1 },
  { id: 'smartWorking', cat: 'city', level: 3, icon: 'officeSmall', name: 'Lavoro da casa',
    desc: 'Chi lavora in ufficio a volte resta a casa: nell\'ora di punta ci sono molte meno auto e la gente è più contenta, ma gli uffici rendono un po\' meno.', cost: {}, fx: { commute: 0.5, offices: 0.9 }, happy: 2 },
  { id: 'tourismAds', cat: 'city', level: 3, icon: 'hotel', name: 'Promozione turistica',
    desc: 'Pubblicità della città in televisione e sui giornali: negli hotel arrivano più turisti.', cost: { fixed: 150 }, fx: { tourists: 1.3 } },
];
const LAW_BY_ID = Object.fromEntries(LAWS.map(l => [l.id, l]));
// nome dell'effetto e verso buono (-1 = meno è meglio)
const LAW_FX_INFO = {
  power: ['Corrente usata', -1], water: ['Acqua usata', -1], bills: ['Bollette incassate', 1], trash: ['Spazzatura', -1],
  recycle: ['Materiali riciclati', 1], accidents: ['Incidenti', -1], slow: ['Velocità nelle strade normali', 1], crime: ['Furti', -1],
  sick: ['Malati', -1], fire: ['Incendi', -1], locali: ['Vendite di bar e locali', 1], fare: ['Biglietti di treni e tram', 1],
  walk: ['Distanza a piedi fino alle fermate', 1], jobsSad: ['Scontento per la disoccupazione', -1], tourists: ['Turisti negli hotel', 1],
  smog: ['Inquinamento di fabbriche e centrali', -1], carSmog: ['Inquinamento delle auto', -1], walkTrips: ['Gente che va a piedi', 1],
  seats: ['Posti nelle scuole', 1], commute: ['Auto in più nell\'ora di punta', -1], offices: ['Soldi degli uffici', 1],
};
const LAW_BILL = 20;          // ogni quanti secondi di gioco si paga
const LAW_SLOW_PATHS = new Set(['road', 'oneway', 'dirt']);   // strade dove vale il limite di 30
let LAW_FX = {}, LAW_ACT = false, LAW_MAP = null;

function lawsState() {
  if (!game.laws || game.laws.map !== game.map) game.laws = { map: game.map, on: [], seen: null, tip: false };
  return game.laws;
}
function lawsActive() { const h = townHallOf(); return !!h && !h.build; }
function lawLevel() { const G = game.goals; return G && G.level >= 0 ? G.level : levelFor(game.population || 0); }
function lawsRecalc() {
  const S = lawsState();
  LAW_MAP = game.map; LAW_ACT = lawsActive(); LAW_FX = {};
  if (!LAW_ACT) return;
  for (const id of S.on) {
    const l = LAW_BY_ID[id];
    if (l) for (const k in l.fx) LAW_FX[k] = (LAW_FX[k] ?? 1) * l.fx[k];
  }
}
// moltiplicatore di un effetto (1 = nessuna ordinanza lo cambia)
function lawFx(k) {
  if (LAW_MAP !== game.map) lawsRecalc();
  const v = LAW_FX[k];
  return v == null ? 1 : v;
}
function lawOn(id) { if (LAW_MAP !== game.map) lawsRecalc(); return LAW_ACT && lawsState().on.includes(id); }
// velocità di una strada con il limite di 30 (routePoints e nodeSpeed in vehicles.js)
function lawRoadSpeed(p) { return LAW_SLOW_PATHS.has(p) ? lawFx('slow') : 1; }
// casa vicina a una fermata servita da un bus, un tram o un treno
function transitNear(h) {
  return !!((game.bus && game.bus.near && game.bus.near.has(h.id)) || (game.trainNet && game.trainNet.near && game.trainNet.near.has(h.id)) || (typeof metroNear === 'function' && metroNear(h)) || (typeof ferryNear === 'function' && ferryNear(h)));
}
function lawHappy(h) {
  if (LAW_MAP !== game.map) lawsRecalc();
  if (!LAW_ACT) return 0;
  let v = 0;
  for (const id of lawsState().on) {
    const l = LAW_BY_ID[id];
    if (!l) continue;
    v += l.happy || 0;
    if (l.happyNear && transitNear(h)) v += l.happyNear;
  }
  return v;
}
function transitDepots() { let n = 0; for (const b of game.buildings.values()) if ((b.kind === 'busDepot' || b.kind === 'trainDepot') && !b.build) n++; return n; }
// bollette incassate in un minuto senza sconto (per sapere quanto costa lo sconto)
function billsPerMin() {
  let pay = 0;
  for (const b of game.buildings.values()) if (isHome(b)) pay += (b.residents || 0) * GRID.bill * (b.powered || 0);
  return pay * 60 / GRID.billEvery;
}
// € al minuto adesso (pay = solo quello che si paga davvero: niente per le bollette scontate)
function lawCost(l, pay) {
  const c = l.cost || {}, pop = game.population || 0;
  if (c.loss === 'bills') return pay ? 0 : billsPerMin() * (1 - l.fx.bills);
  let m = (c.fixed || 0) + (c.per100 || 0) * pop / 100;
  if (c.perDepot) m += c.perDepot * transitDepots();
  if (c.perUnemployed) m += c.perUnemployed * Math.max(0, pop - (game.employed || 0));
  if (c.perPolluter) { let n = 0; for (const b of game.buildings.values()) if (typeof isPolluter === 'function' && isPolluter(b)) n++; m += c.perPolluter * n; }
  return m;
}
function lawsTotal(pay) {
  if (!lawsActive()) return 0;
  let m = 0;
  for (const id of lawsState().on) if (LAW_BY_ID[id]) m += lawCost(LAW_BY_ID[id], pay);
  return m;
}
function lawsOnCount() { return lawsActive() ? lawsState().on.length : 0; }

function setLaw(id, on, quiet) {
  const S = lawsState(), l = LAW_BY_ID[id];
  if (!l) return false;
  if (on) {
    if (!lawsActive() || l.level > lawLevel()) return false;
    if (!S.on.includes(id)) S.on.push(id);
  } else {
    if (!S.on.includes(id)) return false;
    S.on = S.on.filter(x => x !== id);
  }
  lawsRecalc();
  game.dirty = true;
  if (typeof updateHappiness === 'function' && game.started) updateHappiness();
  if (!quiet) toast(TR(on ? 'Ordinanza attivata: {l}' : 'Ordinanza spenta: {l}', { l: TR(l.name) }), 2500, on ? 'ok' : undefined);
  return true;
}

let lawsT = 0;
function lawsTick(dt) {
  if ((lawsT -= dt) > 0) return;
  lawsT = 1;   // una volta al secondo di gioco
  const S = lawsState(), act = lawsActive();
  if (act !== LAW_ACT || LAW_MAP !== game.map) { lawsRecalc(); if (typeof updateHappiness === 'function') updateHappiness(); if (lawsOpen) renderLaws(); }
  const k = keyName(keyOf('laws')).toUpperCase();
  // il primo municipio: si dice che ci sono le ordinanze
  if (act && !S.tip) { S.tip = true; toast(TR('Nel municipio puoi fare le ordinanze, le leggi della città (tasto {k}).', { k }), 5000, 'ok'); }
  // livello della città: ordinanze nuove
  const lv = lawLevel();
  if (S.seen == null) S.seen = lv;
  if (lv > S.seen) {
    const news = LAWS.filter(l => l.level > S.seen && l.level <= lv);
    S.seen = lv;
    if (news.length && act) toast(TR('Nuove ordinanze nel municipio: {list} (tasto {k})', { list: news.map(l => TR(l.name)).join(', '), k }), 6000, 'ok');
    if (lawsOpen) renderLaws();
  }
  // costo: ogni LAW_BILL secondi
  if (!act || !S.on.length) { S.pay = LAW_BILL; return; }
  if ((S.pay = (S.pay ?? LAW_BILL) - 1) > 0) return;
  S.pay = LAW_BILL;
  const m = Math.round(lawsTotal(true) * LAW_BILL / 60);
  if (m <= 0) return;
  if (game.money < m) {   // fondi finiti: si spengono tutte (meglio che andare sotto zero)
    const n = S.on.length;
    S.on = []; lawsRecalc(); game.dirty = true;
    if (typeof updateHappiness === 'function') updateHappiness();
    toast(TR('Fondi finiti: il municipio ha sospeso le ordinanze ({n}).', { n }), 5000);
    if (lawsOpen) renderLaws();
    return;
  }
  game.money -= m; noteMoney('laws', -m); updateHud();
}

// ---- salvataggio ----
function lawsSave() { const S = lawsState(); return S.on.length || S.tip || S.seen != null ? { on: S.on.slice(), seen: S.seen, tip: S.tip ? 1 : 0 } : undefined; }
function lawsLoad(d) {
  game.laws = { map: game.map, on: d && Array.isArray(d.on) ? d.on.filter(id => LAW_BY_ID[id]) : [], seen: d && typeof d.seen === 'number' ? d.seen : null, tip: !!(d && d.tip) };
  lawsRecalc();
}

// ---- finestra ----
let lawsOpen = false, lawsWinT = 0, LAW_LIVE = [];
function lawsIsOpen() { return lawsOpen; }
function openLaws() {
  if (!game.started) return;
  closeBigWindows('laws');
  lawsOpen = true; document.getElementById('laws').hidden = false; game.hover = null;
  renderLaws();
}
function closeLaws() { lawsOpen = false; const w = document.getElementById('laws'); if (w) w.hidden = true; }
function toggleLaws() { if (lawsOpen) closeLaws(); else openLaws(); }
function lawsUpdate(dt) { if (lawsOpen && (lawsWinT -= dt) <= 0) { lawsWinT = 1; for (const f of LAW_LIVE) f(); } }
const lawPct = v => (v > 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%';
function lawChips(l) {
  const out = [];
  for (const [k, v] of Object.entries(l.fx)) {
    const [label, dir] = LAW_FX_INFO[k];
    const good = dir * (v - 1) > 0;
    out.push([good, k === 'fare' && v === 0 ? TR('{l}: gratis', { l: TR(label) }) : TR(label) + ' ' + lawPct(v)]);
  }
  if (l.happy) out.push([l.happy > 0, TR('Felicità') + ' ' + (l.happy > 0 ? '+' : '−') + Math.abs(l.happy)]);
  if (l.happyNear) out.push([true, TR('Felicità vicino alle fermate') + ' +' + l.happyNear]);
  return out;
}
function lawRule(l) {   // come si calcola il costo
  const c = l.cost || {};
  if (c.loss === 'bills') return TR('le bollette che non incassi');
  const parts = [];
  if (c.fixed) parts.push(TR('{m} fissi', { m: money(c.fixed) }));
  if (c.per100) parts.push(TR('{m} ogni 100 abitanti', { m: money(c.per100) }));
  if (c.perDepot) parts.push(TR('{m} per deposito di bus o treni', { m: money(c.perDepot) }));
  if (c.perUnemployed) parts.push(TR('{m} per disoccupato', { m: money(c.perUnemployed) }));
  if (c.perPolluter) parts.push(TR('{m} per edificio che inquina', { m: money(c.perPolluter) }));
  return parts.join(' + ');
}
function lawCostText(l) {
  const c = l.cost || {};
  if (!c.loss && !c.fixed && !c.per100 && !c.perDepot && !c.perUnemployed && !c.perPolluter) return TR('Costo: niente');
  if (c.loss === 'bills') return TR('Costo adesso: circa {m} al minuto di bollette in meno', { m: money(Math.round(lawCost(l))) });
  return TR('Costo adesso: {m} al minuto ({r})', { m: money(Math.round(lawCost(l))), r: lawRule(l) });
}
function renderLaws() {
  const body = document.getElementById('laws-body'), S = lawsState(), act = lawsActive(), lv = lawLevel();
  if (!body) return;
  LAW_LIVE = [];
  body.textContent = '';
  const sub = document.getElementById('laws-sub');
  const upSub = () => { sub.textContent = TR('Attive: {n} · costo {m} al minuto', { n: lawsOnCount(), m: money(Math.round(lawsTotal())) }); };
  upSub(); LAW_LIVE.push(upSub);
  const hall = townHallOf();
  if (!hall) body.appendChild(el('div', 'or-tip warn', TR('Senza municipio non si possono fare ordinanze: costruiscilo nei Servizi pubblici. Quelle già scelte restano sospese finché non c\'è.')));
  else if (hall.build) body.appendChild(el('div', 'or-tip warn', TR('Il municipio è in costruzione: le ordinanze partono quando è finito.')));
  else body.appendChild(el('div', 'or-tip', TR('Le ordinanze sono le leggi della città: ognuna costa ogni minuto e cambia qualcosa. Puoi accenderle e spegnerle quando vuoi; altre si sbloccano quando la città sale di livello.')));
  for (const [cat, title] of LAW_CATS) {
    body.appendChild(el('h3', 'pg-sector', TR(title)));
    const grid = el('div', 'lw-grid');
    for (const l of LAWS) if (l.cat === cat) grid.appendChild(lawCard(l, S, act, lv));
    body.appendChild(grid);
  }
}
function lawCard(l, S, act, lv) {
  const on = S.on.includes(l.id), locked = l.level > lv;
  const d = el('div', 'lw-card' + (on && act ? ' on' : on ? ' sus' : '') + (locked ? ' locked' : ''));
  const head = el('div', 'lw-head');
  const im = document.createElement('img'); im.className = 'lw-icon'; im.src = ICONS[l.icon] || ''; im.alt = '';
  head.append(im, el('div', 'lw-name', (on && act ? '✓ ' : '') + TR(l.name)));
  if (!locked) {
    const b = el('button', 'lw-btn' + (on ? ' off' : ''), on ? TR('Spegni') : TR('Attiva'));
    b.dataset.law = l.id;
    b.disabled = !on && !act;
    b.addEventListener('click', e => { e.currentTarget.blur(); setLaw(l.id, !on); renderLaws(); });
    head.appendChild(b);
  }
  d.appendChild(head);
  d.appendChild(el('div', 'lw-desc', TR(l.desc)));
  const fx = el('div', 'lw-fx');
  for (const [good, txt] of lawChips(l)) fx.appendChild(el('span', 'lw-chip ' + (good ? 'up' : 'down'), txt));
  d.appendChild(fx);
  if (locked) d.appendChild(el('div', 'lw-cost lock', TR('Dal livello {l} ({n} abitanti)', { l: TR(CITY_LEVELS[l.level].name), n: CITY_LEVELS[l.level].pop })));
  else { const c = el('div', 'lw-cost'); const up = () => { c.textContent = lawCostText(l); }; up(); LAW_LIVE.push(up); d.appendChild(c); }
  return d;
}
// pannello del municipio: pulsante che apre la finestra
function lawsPanelSection(box) {
  box.appendChild(el('div', 'plabel', TR('Ordinanze')));
  const btn = el('button', 'pbuy', TR('Apri le ordinanze ({n} attive)', { n: lawsOnCount() }));
  btn.addEventListener('click', () => openLaws());
  box.appendChild(btn);
  box.appendChild(liveText('div', 'pnote', () => lawsOnCount() ? TR('Costano {m} al minuto.', { m: money(Math.round(lawsTotal())) }) : TR('Leggi della città: costano ogni minuto e cambiano furti, incendi, rifiuti, consumi, turisti e felicità.')));
}
Object.assign(HAPPY_LABELS, { laws: 'Ordinanze del municipio' });
addEventListener('load', () => {
  const c = document.getElementById('laws-close'); if (c) c.addEventListener('click', closeLaws);
});
