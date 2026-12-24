// ---------- Progressi: cosa è sbloccato ----------
// In una mappa nuova si parte con poco (strade, case, fattoria, magazzino alimenti, supermercato):
// il resto si sblocca pagando, nella finestra Progressi (tasto P). Alcune cose ne vogliono
// prima un'altra (needs). I salvataggi di prima (senza "unlocked") hanno tutto sbloccato.
const START_TOOLS = ['hand', 'road', 'dirt', 'footpath', 'culdesac', 'roadDepot', 'house', 'houseTown', 'houseMid', 'condoPop', 'condoLux', 'shopHouse', 'shopCorner', 'parking', 'parkingMid', 'farm', 'warehouse', 'supermarket', 'exportHub', 'field', 'demolish', 'raise', 'lower', 'level', 'plantTree',
  'pylon', 'pole', 'substation', 'waterWell', 'sewage', 'pipe', 'townHall', 'policeSmall', 'fireSmall', 'clinic', 'school', 'garden', 'park', 'pitch', 'landfill', 'library', 'pharmacy', 'officeSmall', 'radioMast'];   // antenna radio da subito (telecom.js)   // palazzina di uffici da subito (offices.js)   // farmacia da subito (civic.js)   // biblioteca da subito (leisure.js)   // campetto da calcio da subito (pitch.js)   // discarica da subito (waste.js)   // giardino e parco da subito   // scuola elementare da subito   // municipio e polizia da subito (city.js)   // anche l'acqua: pozzo e scarico da subito   // corrente: tralicci, pali e sottostazione sbloccati da subito (richiesta dell'utente)
const START_CROPS = ['wheat', 'carrot', 'potato'];

const UNLOCKS = [
  // strade
  { id: 'oneway', sector: 'Strade', tools: ['oneway'], cost: 1500 },
  { id: 'avenue', sector: 'Strade', tools: ['avenue'], cost: 2500, desc: 'Viale a 2 corsie per senso: il doppio delle auto, semafori agli incroci tra viali.' },
  { id: 'motorway', sector: 'Strade', tools: ['motorway'], cost: 9000, desc: 'Autostrada a carreggiate: 2 corsie per senso, niente incroci, si entra e si esce dalle rampe.' },
  { id: 'tunnel', sector: 'Strade', tools: ['tunnel'], cost: 7000 },
  // treni (trains.js, richiesta dell'utente del 05/12)
  { id: 'rail', sector: 'Trasporti', tools: ['rail', 'trainStation', 'trainDepot'], cost: 5000, desc: 'Binari, stazioni e deposito: treni a vapore e diesel per le merci e la gente.' },
  { id: 'railEl', sector: 'Trasporti', tools: ['railEl'], cost: 8000, needs: ['rail'], desc: "Ferrovia elettrificata con la linea aerea: serve all'alta velocità (300 km/h)." },
  { id: 'railTunnel', sector: 'Trasporti', tools: ['railTunnel'], cost: 6000, needs: ['rail'], desc: 'Tunnel ferroviari sotto colline e montagne.' },
  { id: 'tram', sector: 'Trasporti', tools: ['tram', 'tramStop', 'trainDepot'], cost: 6000, desc: 'Via del tram con i fili e le fermate: la gente va a lavorare in tram.' },
  { id: 'taxi', sector: 'Trasporti', tools: ['taxiDepot'], cost: 5000, needs: ['bus'], desc: 'Deposito dei taxi: portano la gente tra aeroporto, stazione dei treni, hotel e case.' },
  { id: 'ferry', sector: 'Trasporti', tools: ['ferryTerminal'], cost: 12000, needs: ['bus'], desc: 'Terminal dei traghetti in riva all\'acqua: il traghetto porta la gente dall\'altra parte del fiume, del lago o del mare.' },
  { id: 'metro', sector: 'Trasporti', tools: ['metroTunnel', 'metroStation', 'metroDepot'], cost: 20000, needs: ['bus'], desc: 'Metropolitana: gallerie sotto la città, stazioni e treni. La gente va in metro invece che in auto.' },
  { id: 'airport', sector: 'Trasporti', tools: ['airport'], cost: 40000, desc: 'Aeroporto con la pista: aerei passeggeri e cargo che decollano e atterrano.' },
  { id: 'parkingTower', sector: 'Strade', tools: ['parkingTower'], cost: 8000, desc: 'Parcheggio a più piani: 48 posti, le case fino a 10 tile lasciano qui la macchina.' },
  { id: 'bus', sector: 'Strade', tools: ['busStop', 'busDepot'], cost: 3000, desc: 'Fermate e deposito dei bus: la gente va a lavorare anche lontano da casa.' },
  { id: 'highSchool', sector: 'Istruzione', tools: ['highSchool'], cost: 6000, desc: 'Scuola superiore: le case vicine sono più felici.' },
  { id: 'university', sector: 'Istruzione', tools: ['university'], cost: 15000, needs: ['highSchool'], desc: 'Università: la usa tutta la città entro 24 tile e chi arriva con il bus.' },
  { id: 'policeBig', sector: 'Servizi', tools: ['police'], cost: 4000, desc: 'Stazione di polizia 2x2: 4 agenti, protegge fino a 16 tile.' },
  { id: 'hospital', sector: 'Servizi', tools: ['hospital'], cost: 10000, desc: 'Ospedale 4x4: le ambulanze vanno a prendere chi sta male entro 26 tile.' },
  { id: 'fireBig', sector: 'Servizi', tools: ['fireStation'], cost: 5000, desc: 'Caserma dei vigili del fuoco 3x3: fino a 3 camion insieme, protegge fino a 22 tile.' },
  { id: 'cemetery', sector: 'Servizi', tools: ['cemetery'], cost: 3000, desc: 'Cimitero 3x4: il carro funebre ci porta chi muore. Serve alle città grandi.' },
  // salute e istruzione (0.65.0, healthedu.js)
  { id: 'crematorium', sector: 'Servizi', tools: ['crematorium'], cost: 5000, needs: ['cemetery'], desc: 'Crematorio 2x2: come il cimitero ma non si riempie mai, e svuota i cimiteri pieni.' },
  { id: 'healthLab', sector: 'Servizi', tools: ['healthLab'], cost: 15000, needs: ['hospital'], desc: 'Istituto di ricerca sanitaria: in tutta la città ci si ammala meno e le epidemie fanno meno malati.' },
  { id: 'techUni', sector: 'Istruzione', tools: ['techUni'], cost: 18000, needs: ['university'], desc: 'Università tecnica: un\'università in più, e fabbriche e uffici di tutta la città rendono il 10% in più.' },
  // ricerca (0.66.0, research.js): una scala, dal centro geologico al radiotelescopio all'acceleratore (in fila sotto l'università quattro sblocchi si toccavano)
  { id: 'geoCenter', sector: 'Istruzione', tools: ['geoCenter'], cost: 14000, needs: ['university'], desc: 'Centro di ricerca geologica: miniere, petrolio e geotermia rendono di più, i terremoti fanno meno danni; scoperte con premio.' },
  { id: 'radioTelescope', sector: 'Istruzione', tools: ['radioTelescope'], cost: 20000, needs: ['geoCenter'], desc: 'Radiotelescopio: da mettere lontano dagli edifici; scoperte con premio e più turisti in città.' },
  { id: 'collider', sector: 'Istruzione', tools: ['collider'], cost: 50000, needs: ['techUni', 'radioTelescope'], desc: 'Acceleratore di particelle 6x6: le scoperte più importanti, uffici che rendono di più e ricerca più veloce. Consuma tantissima corrente.' },
  { id: 'medUni', sector: 'Istruzione', tools: ['medUni'], cost: 18000, needs: ['university', 'hospital'], desc: 'Università di medicina: un\'università in più, e ospedali e cliniche hanno più ambulanze e curano meglio.' },
  { id: 'recycling', sector: 'Rifiuti', tools: ['recycling'], cost: 6000, desc: 'Centro di riciclaggio 3x3: divide i rifiuti in carta, plastica, vetro e metallo e li vende. Non si riempie mai.' },
  { id: 'incinerator', sector: 'Rifiuti', tools: ['incinerator'], cost: 8000, desc: 'Inceneritore 2x2: brucia i rifiuti e fa corrente. Non si riempie mai.' },
  { id: 'bigPark', sector: 'Parchi', tools: ['bigPark'], cost: 5000, desc: 'Grande parco 3x3 con il lago e il gazebo: rende felici le case fino a 12 tile.' },
  { id: 'waterPlant', sector: 'Energia', tools: ['waterPlant'], cost: 15000, desc: "Depuratore dell'acqua di mare: tanta acqua per le città grandi." },
  // agroalimentare
  { id: 'crops', sector: 'Agroalimentare', name: 'Nuove colture', crops: ['corn', 'tomato', 'cabbage'], cost: 2000,
    desc: 'Mais, pomodori e cavoli per le fattorie.' },
  { id: 'factory', sector: 'Agroalimentare', tools: ['factory'], cost: 4000 },
  { id: 'bakery', sector: 'Agroalimentare', tools: ['bakery'], cost: 3000, needs: ['factory'] },
  { id: 'hypermarket', sector: 'Agroalimentare', tools: ['hypermarket'], cost: 6000 },   // 0.49.0
  { id: 'livestock', sector: 'Agroalimentare', tools: ['livestock'], cost: 4000 },
  { id: 'dairy', sector: 'Agroalimentare', tools: ['dairy'], cost: 5000, needs: ['livestock'] },
  { id: 'slaughterhouse', sector: 'Agroalimentare', tools: ['slaughterhouse'], cost: 5500, needs: ['livestock'] },
  { id: 'winery', sector: 'Agroalimentare', tools: ['winery'], crops: ['grapes'], cost: 5000, desc: "Cantina e l'uva per le fattorie: vino e succo d'uva." },
  { id: 'fishery', sector: 'Agroalimentare', tools: ['fishery'], cost: 5000, desc: 'Porto di pesca in riva al mare: il peschereccio porta il pesce fresco.' },
  { id: 'cannery', sector: 'Agroalimentare', tools: ['cannery'], cost: 6000, needs: ['fishery'] },
  // legno
  { id: 'forestry', sector: 'Legno', tools: ['forestry', 'goodsWarehouse'], cost: 6000,
    desc: 'Azienda forestale e magazzino merci.' },
  { id: 'sawmill', sector: 'Legno', tools: ['sawmill'], cost: 7000, needs: ['forestry'] },
  { id: 'furnitureStore', sector: 'Legno', tools: ['furnitureStore'], cost: 7000, needs: ['sawmill'] },
  { id: 'furnitureFactory', sector: 'Legno', tools: ['furnitureFactory'], cost: 10000, needs: ['sawmill'] },
  // tessile
  { id: 'textileMill', sector: 'Tessile', tools: ['textileMill', 'goodsWarehouse'], crops: ['cotton'], cost: 9000,
    desc: 'Fabbrica tessile, magazzino merci e la coltura del cotone.' },
  { id: 'clothingFactory', sector: 'Tessile', tools: ['clothingFactory'], cost: 11000, needs: ['textileMill'] },
  { id: 'clothingStore', sector: 'Tessile', tools: ['clothingStore'], cost: 8000, needs: ['clothingFactory'] },
  // energia e petrolio
  { id: 'charcoalKiln', sector: 'Energia', tools: ['charcoalKiln'], cost: 3000, needs: ['forestry'] },
  { id: 'coalPlant', sector: 'Energia', tools: ['coalPlant'], cost: 8000, needs: ['charcoalKiln'] },
  { id: 'solarPlant', sector: 'Energia', tools: ['solarPlant'], cost: 10000 },
  { id: 'windPlant', sector: 'Energia', tools: ['windPlant'], cost: 9000 },
  { id: 'hydroPlant', sector: 'Energia', tools: ['hydroPlant'], cost: 9000, desc: 'Centrale idroelettrica in riva a un fiume o a un lago: più corrente in primavera e quando piove.' },
  { id: 'geoPlant', sector: 'Energia', tools: ['geoPlant'], cost: 10000, desc: 'Centrale geotermica: corrente sempre uguale dal calore del sottosuolo, senza combustibile e senza fumo. Solo sulle zone calde.' },
  { id: 'gasPlant', sector: 'Energia', tools: ['gasPlant'], cost: 12000, desc: 'Centrale a gas: tanta corrente e meno fumo del carbone, ma il gas si paga ogni minuto.' },
  { id: 'batteryBank', sector: 'Energia', tools: ['batteryBank'], cost: 5000, desc: 'Batterie d\'emergenza: si caricano quando la corrente basta e la ridanno quando manca.' },
  { id: 'nuclearPlant', sector: 'Energia', tools: ['nuclearPlant'], cost: 30000, needs: ['coalPlant'], desc: 'Centrale nucleare: tantissima corrente, ma costa, alle case vicine non piace e si può guastare.' },
  // turismo (tourism.js, 0.36.0)
  { id: 'hotel', sector: 'Turismo', tools: ['hotel'], cost: 8000, desc: 'Hotel: i turisti pagano la camera e spendono in città, se intorno ci sono cose belle da vedere.' },
  { id: 'museum', sector: 'Turismo', tools: ['museum'], cost: 10000, needs: ['hotel'] },
  // svago e cultura (leisure.js, 0.40.0)
  { id: 'cinema', sector: 'Cultura', tools: ['cinema'], cost: 5000 },
  { id: 'pool', sector: 'Cultura', tools: ['pool'], cost: 6000 },
  { id: 'theatre', sector: 'Cultura', tools: ['theatre'], cost: 10000, needs: ['cinema'] },
  { id: 'stadium', sector: 'Cultura', tools: ['stadium'], cost: 30000, needs: ['theatre'] },
  { id: 'stadiumPro', sector: 'Cultura', tools: ['stadiumPro'], cost: 60000, needs: ['stadium'] },   // arena.js (0.42.0)
  { id: 'amusePark', sector: 'Cultura', tools: ['amusePark'], cost: 15000, needs: ['cinema'] },   // parco divertimenti (amuse.js, 0.47.0)
  { id: 'postOffice', sector: 'Servizi', tools: ['postOffice'], cost: 2000 },
  { id: 'prison', sector: 'Servizi', tools: ['prison'], cost: 9000, needs: ['policeBig'] },
  { id: 'court', sector: 'Servizi', tools: ['court'], cost: 8000, needs: ['prison'] },
  // (prima della banca: nella mappa dei Progressi la torre, con il nome lungo, resta in fondo al settore dove c'è posto)
  { id: 'telecomTower', sector: 'Commercio', tools: ['telecomTower'], cost: 9000, desc: 'Torre delle telecomunicazioni: segnale in una zona grande, radio e TV per gli uffici dei media.' },   // telecom.js (0.67.0)
  { id: 'serverFarm', sector: 'Commercio', tools: ['serverFarm'], cost: 25000, needs: ['telecomTower'], desc: 'Server farm: internet veloce per chi ha il segnale e uffici che producono software.' },
  { id: 'bank', sector: 'Commercio', tools: ['bank'], cost: 6000 },
  { id: 'mall', sector: 'Commercio', tools: ['mall'], cost: 20000, needs: ['bank'] },
  { id: 'officeMid', sector: 'Commercio', tools: ['officeMid'], cost: 10000, needs: ['highSchool'], desc: 'Palazzo di uffici: ci lavora chi ha fatto la scuola superiore e rende più della palazzina.' },
  { id: 'officeTower', sector: 'Commercio', tools: ['officeTower'], cost: 30000, needs: ['officeMid', 'university'], desc: "Grattacielo: il più alto della città, ci lavora chi ha fatto l'università." },
  // industria pesante (heavy.js, 0.35.0)
  { id: 'mine', sector: 'Industria', tools: ['mine', 'goodsWarehouse'], cost: 8000, desc: 'Miniera (e magazzino merci): minerale di ferro e carbone dai giacimenti, di più in montagna.' },
  { id: 'steelMill', sector: 'Industria', tools: ['steelMill'], cost: 10000, needs: ['mine'] },
  { id: 'carFactory', sector: 'Industria', tools: ['carFactory'], cost: 14000, needs: ['steelMill', 'textileMill'] },
  { id: 'carDealer', sector: 'Industria', tools: ['carDealer'], cost: 8000, needs: ['carFactory'] },
  { id: 'oilWell', sector: 'Petrolio', tools: ['oilWell', 'goodsWarehouse'], cost: 6000, desc: 'Pozzo petrolifero (e magazzino merci).' },
  { id: 'refinery', sector: 'Petrolio', tools: ['refinery'], cost: 12000, needs: ['oilWell'] },
  { id: 'gasStation', sector: 'Petrolio', tools: ['gasStation'], cost: 5000, needs: ['refinery'] },
  { id: 'port', sector: 'Petrolio', tools: ['port'], cost: 8000 },
  { id: 'oilPlatform', sector: 'Petrolio', tools: ['oilPlatform'], cost: 9000, needs: ['port', 'oilWell'] },
];
const UNLOCK_BY_ID = Object.fromEntries(UNLOCKS.map(u => [u.id, u]));

function unlockName(u) { return u.name || TOOL_INFO[u.tools[0]].label.replace(/ \(.*\)$/, ''); }
function isUnlocked(id) { return !game.unlocked || game.unlocked.has(id); }
function unlockAll() { game.unlocked = new Set(UNLOCKS.map(u => u.id)); refreshLocks(); }
// Codice segreto "makemoney" (scritto sulla tastiera durante la partita): sblocca tutto e dà 10 milioni,
// per provare il gioco senza accumulare soldi. Prima era il tasto I, ma i giocatori lo premevano per sbaglio
// (richiesta dell'utente). Il codice non è scritto da nessuna parte nel gioco.
const CHEAT_CODE = 'makemoney';
// Secondo codice (13/12, richiesta dell'utente, per le prove): scritto in partita accende/spegne le "persone senza
// bisogni": acqua e corrente ovunque, case subito piene, nessuno che non arriva o se ne va per la felicità
// (game.freePeople, salvato; freePeopleTick in economy.js). Anche questo non è scritto da nessuna parte nel gioco.
const CHEAT_CODES = { [CHEAT_CODE]: () => cheatUnlockAll(), people: () => cheatFreePeople() };
const CHEAT_LEN = Math.max(...Object.keys(CHEAT_CODES).map(c => c.length));
let cheatBuf = '';
function cheatTyped(k) {
  if (k.length !== 1) return false;
  cheatBuf = (cheatBuf + k.toLowerCase()).slice(-CHEAT_LEN);
  const code = Object.keys(CHEAT_CODES).find(c => cheatBuf.endsWith(c));
  if (!code) return false;
  cheatBuf = '';
  if (typeof closeOrders === 'function') closeOrders();   // le lettere del codice aprono le finestre (es. la O degli Ordini)
  CHEAT_CODES[code]();
  return true;
}
function cheatFreePeople() {
  if (!game.started) return;
  game.freePeople = !game.freePeople;
  game.dirty = true;
  if (game.freePeople) freePeopleTick();
  updateHud(); requestDraw();
  toast(game.freePeople ? TR('Modalità prova: case subito piene, acqua e corrente ovunque') : TR('Modalità prova spenta: servono di nuovo acqua e corrente'));
}
function cheatUnlockAll() {
  if (!game.started) return;
  unlockAll();
  game.money += 10000000;   // e 10 milioni di fondi per provare tutto (richiesta dell'utente)
  if (game.stats && game.stats.m0 != null) game.stats.m0 += 10000000;   // non è un guadagno nella finestra Produzione
  game.dirty = true;
  updateHud();
  if (progressIsOpen()) renderProgress();
  toast(TR('Tutto sbloccato e 10 milioni di fondi'));
}
function resetUnlocks() { game.unlocked = new Set(); }

// Uno strumento è bloccato se non è tra quelli iniziali e nessuno sblocco che lo contiene è stato preso
function toolLocked(tool) {
  if (!game.unlocked || START_TOOLS.includes(tool)) return false;
  const us = UNLOCKS.filter(u => u.tools && u.tools.includes(tool));
  return us.length > 0 && !us.some(u => game.unlocked.has(u.id));
}
function cropLocked(crop) {
  if (!game.unlocked || START_CROPS.includes(crop)) return false;
  const us = UNLOCKS.filter(u => u.crops && u.crops.includes(crop));
  return us.length > 0 && !us.some(u => game.unlocked.has(u.id));
}
// Lo sblocco più economico che dà questo strumento (per dire al giocatore cosa gli serve)
function unlockFor(tool) {
  return UNLOCKS.filter(u => u.tools && u.tools.includes(tool)).sort((a, b) => a.cost - b.cost)[0];
}
function missingNeeds(u) { return (u.needs || []).filter(n => !isUnlocked(n)); }

function buyUnlock(id) {
  const u = UNLOCK_BY_ID[id];
  if (!u || isUnlocked(id)) return { ok: false, msg: TR('Già sbloccato') };
  const miss = missingNeeds(u);
  if (miss.length) return { ok: false, msg: TR('Prima sblocca: {list}', { list: miss.map(n => unlockName(UNLOCK_BY_ID[n])).join(', ') }) };
  if (game.money < u.cost) return { ok: false, msg: TR('Fondi insufficienti (servono {m})', { m: money(u.cost) }) };
  game.money -= u.cost;
  game.unlocked.add(id);
  game.dirty = true;
  updateHud();
  refreshLocks();
  return { ok: true, msg: TR('Sbloccato: {x}', { x: unlockName(u) }) };
}

// Barra strumenti: lucchetto sugli strumenti bloccati
function refreshLocks() {
  for (const g of TOOL_GROUPS) {
    const b = document.getElementById(groupBtnId(g));
    if (!b) continue;
    const all = g.parent ? sectionsOf(g.parent).flatMap(s => s.tools) : g.tools;   // Industrie: bloccato solo se tutte le sezioni lo sono
    b.classList.toggle('locked', all.every(toolLocked));
  }
  const sm = document.getElementById('submenu');
  if (sm && !sm.hidden) for (const b of sm.querySelectorAll('.sub')) markLockedSub(b, b.dataset.tool);
  if (toolLocked(game.tool)) setTool('hand');
  if (progressIsOpen()) renderProgress();
}
function markLockedSub(b, id) {
  const locked = toolLocked(id);
  b.classList.toggle('locked', locked);
  const small = b.querySelector('small');
  if (small) small.textContent = locked ? '🔒 ' + money(unlockFor(id).cost) + ' (P)' : (TOOL_INFO[id].cost ? money(TOOL_INFO[id].cost) : '');
}

// ---------- Finestra Progressi (P) ----------
let progressOpen = false;
let progressFocus = null;   // sblocco da evidenziare (es. cliccato uno strumento bloccato)
function progressIsOpen() { return progressOpen; }

function openProgress(focus) {
  if (typeof closeGoals === 'function') closeGoals();   // goals.js
  if (!game.started) return;
  if (typeof closeManual === 'function') closeManual();
  closeBigWindows('progress');
  progressOpen = true;
  progressFocus = focus || null;
  document.getElementById('progress').hidden = false;
  game.hover = null;
  if (progressFocus) pmCenter = progressFocus;
  renderProgress();
}
function closeProgress() { progressOpen = false; document.getElementById('progress').hidden = true; }
function toggleProgress() { if (progressOpen) closeProgress(); else openProgress(); }

function renderProgress() { renderProgressMap(); }   // mappa concettuale (progress-map.js; prima era una lista di schede)

function initProgress() {
  document.getElementById('progress-close').addEventListener('click', closeProgress);
  document.getElementById('progress-btn').addEventListener('click', e => { e.target.blur(); toggleProgress(); });
  document.getElementById('progress').addEventListener('mousedown', e => { if (e.target.id === 'progress') closeProgress(); });
}

// Fondi cambiati mentre la finestra è aperta: aggiorna i pulsanti senza ricostruirla (i clic non si perdono)
function progressLive() {
  if (!progressOpen) return;
  const done = UNLOCKS.filter(u => isUnlocked(u.id)).length;
  document.getElementById('progress-sub').textContent = TR('Sbloccati {a} di {b} - Fondi: {m}', { a: done, b: UNLOCKS.length, m: money(game.money) });
  for (const u of UNLOCKS) {
    const b = document.getElementById('unlock-' + u.id);
    if (b) b.disabled = missingNeeds(u).length > 0 || game.money < u.cost;
  }
}
