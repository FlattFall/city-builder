// Finestre grandi (produzione, ordini, obiettivi, manuale, progressi, deposito dei treni, aeroporto, linee dei bus):
// aprendone una si chiudono le altre (prove del 16/12: con il deposito aperto il tasto O apriva gli ordini sotto)
function closeBigWindows(keep) {
  const W = [['stats', 'closeStats', 'statsIsOpen'], ['orders', 'closeOrders', 'ordersIsOpen'], ['goals', 'closeGoals', 'goalsIsOpen'], ['laws', 'closeLaws', 'lawsIsOpen'], ['manual', 'closeManual', 'manualIsOpen'],
    ['progress', 'closeProgress', 'progressIsOpen'], ['depot', 'closeDepot', 'depotIsOpen'], ['air', 'closeAirWin', 'airWinOpen'], ['bus', 'closeBusLines', 'busLinesOpen'], ['metro', 'closeMetroLines', 'metroLinesOpen']];
  for (const [k, close, isOpen] of W) if (k !== keep && typeof window[close] === 'function' && typeof window[isOpen] === 'function' && window[isOpen]()) window[close]();
}
// ---------- Interfaccia: barra strumenti, contatori, messaggi ----------
const TOOL_INFO = {
  hand:      { label: 'Mano', desc: 'Sposta la mappa. Clic su un edificio per aprire il suo pannello (merce, lavoratori, destinazioni).' },
  road:      { label: 'Strada', cost: PATHS.road.cost, desc: 'Strada a doppio senso.' },
  oneway:    { label: 'Senso unico', cost: PATHS.oneway.cost, desc: 'Le auto vanno solo nel verso della freccia: trascina nella direzione di marcia (R per un tile solo). Ripassa al contrario per girarla.' },
  highway:   { label: 'Autostrada', cost: PATHS.highway.cost, desc: 'Le auto vanno più del doppio più veloci. Passaci sopra per trasformare una strada in autostrada.' },
  avenue:    { label: 'Viale', cost: PATHS.avenue.cost, desc: "Largo 2 tile, 2 corsie per senso e l'aiuola in mezzo: porta il doppio delle auto. Trascina nel senso di marcia: la fila a sinistra si fa da sola e va al contrario (costa uguale). Dove incontra un altro viale c'è il semaforo, le strade piccole hanno lo stop." },
  motorway:  { label: 'Autostrada a carreggiate', cost: PATHS.motorway.cost, desc: "Larga 2 tile, 2 corsie per senso, velocissima e senza incroci: si entra e si esce solo a destra (una strada che la tocca di lato diventa una rampa). Per attraversarla serve un ponte o un tunnel." },
  hwBridge:  { label: 'Ponte autostrada (per tile)', cost: BRIDGE.hwCostPerTile, desc: "Come il ponte, ma sopra c'è un'autostrada: le auto ci vanno veloci come in autostrada. Clicca una sponda e poi l'altra (o trascina)." },
  bridge:    { label: 'Ponte / cavalcavia (per tile)', cost: BRIDGE.costPerTile, desc: "Per far passare una strada sopra un'altra strada (cavalcavia), una valle o le case basse. Clicca da una parte e poi dall'altra (o trascina): sale da solo quanto serve. Sull'acqua il ponte si fa da solo con la strada." },
  tunnel:    { label: 'Tunnel (per tile)', cost: TUNNEL.costPerTile, desc: "Passa sotto colline e montagne, sempre dritto. Metti il mouse ai piedi della collina: vedi già dove esce (in azzurro)." },
  mwRamp:    { label: 'Uscita / entrata (per tile)', cost: CLOVER.tileCost, desc: "Solo per l'autostrada a carreggiate. Uscita: primo clic sull'autostrada (la rampa esce a destra), secondo clic dove arriva: un'altra autostrada, una strada o un prato (lì finisce con un tile di strada da continuare). Entrata: al contrario, prima la strada o il prato, poi l'autostrada. La curva la disegna il gioco; R: direzione d'arrivo sul prato. Tasto destro: annulla." },
  roadCurve: { label: 'Curva (per tile)', cost: CLOVER.roadTileCost, desc: "Solo per l'autostrada a carreggiate. Continua DRITTO dalla fine di una carreggiata e poi curva fino a dove clicchi. Primo clic sulla fine della carreggiata, secondo clic sull'arrivo: un prato (ci finisce con un tile d'autostrada, da cui riparti subito con un'altra curva) o un'altra strada. Dalla PUNTA di un'autostrada alzata (un ponte che finisce per aria) la curva resta per aria: ▲ ▼ scelgono il livello d'arrivo, \"A terra\" la fa scendere fino al suolo. R: direzione d'arrivo. Tasto destro: annulla." },
  dirt:      { label: 'Strada di terra', cost: PATHS.dirt.cost, desc: 'Costa poco, ma le auto vanno più piano.' },
  footpath:  { label: 'Via pedonale', cost: PATHS.footpath.cost, desc: "Solo per chi va a piedi: le auto non ci passano. Collega case, parchi, negozi e fermate tagliando tra le strade; sopra l'acqua, i binari e le autostrade diventa da sola un ponte pedonale (con ▲ anche sopra le strade). Chi abita vicino va a piedi più lontano, usa meno l'auto ed è un po' più felice." },
  roadDepot: { label: 'Deposito della manutenzione (2x2)', cost: BUILDINGS.roadDepot.cost, desc: "Con il tempo e con il traffico le strade si riempiono di crepe e poi di buche, e le auto ci vanno piano. Nella zona del deposito (22 tile) le strade si consumano la metà, i camion arancioni riparano le più rovinate e quando nevica escono con la lama: le strade restano pulite e le auto non rallentano." },
  culdesac:  { label: 'Piazzola di fine strada', cost: COSTS.culdesac, desc: "Si mette sull'ultimo tile di una strada normale senza uscita: uno slargo tondo con l'aiuola in mezzo, per chiudere bene le vie delle case." },
  rail:      { label: 'Binari', cost: PATHS.rail.cost, desc: 'Binari per i treni a vapore e diesel. Si trascinano dritti: sopra l\'acqua e le strade il ponte si fa da solo (binari e strade non si incrociano). Passandoci sopra con la ferrovia elettrificata li elettrifichi.' },
  railEl:    { label: 'Ferrovia elettrificata', cost: PATHS.railEl.cost, desc: 'Binari con la linea aerea (pali e fili): ci vanno tutti i treni, e l\'alta velocità SOLO qui. Passandoci sopra trasformi i binari normali.' },
  tram:      { label: 'Via del tram', cost: PATHS.tram.cost, desc: 'Rotaie in mezzo all\'erba con i fili sopra: solo per il tram. Mettila tra le case con le fermate del tram; sopra le strade passa con il ponte.' },
  railTunnel: { label: 'Tunnel ferroviario (per tile)', cost: TUNNEL.costPerTile, desc: "Come il tunnel della strada, per i binari: clicca ai piedi della collina su un binario (o dove partirà), vedi già dove esce." },
  trainStation: { label: 'Stazione (4x2)', cost: BUILDINGS.trainStation.cost, desc: 'Il binario passa davanti, lungo il marciapiede. La gente entro ' + TRAIN.walk + ' tile va col treno a lavorare vicino alle altre stazioni dello stesso treno. Merci: i furgoni la portano qui, il treno la porta alla stazione dopo e da lì i furgoni la consegnano alle destinazioni della stazione. 4 lavoratori.' },
  tramStop:  { label: 'Fermata del tram', cost: BUILDINGS.tramStop.cost, desc: 'Accanto alla via del tram. Chi abita entro ' + TRAIN.tramWalk + ' tile prende il tram per andare a lavorare vicino alle altre fermate.' },
  trainDepot: { label: 'Deposito dei treni (3x3)', cost: BUILDINGS.trainDepot.cost, desc: 'Da qui escono i treni e i tram: davanti al portone ci vuole il binario (o la via del tram). Appena costruito si apre la finestra per comporre il primo treno; poi cliccalo per cambiarlo o comprarne altri. 4 lavoratori.' },
  airport:   { label: 'Aeroporto (10x7)', cost: BUILDINGS.airport.cost, desc: 'Pista, terminal, torre di controllo e hangar cargo. Nel pannello compri gli aerei (passeggeri o cargo), scegli dove vanno e li metti in viaggio: decollano, volano sopra la mappa fino a un altro aeroporto (o fanno un giro sopra la città) e tornano, senza mai uscire dalla mappa. Tre porte d\'imbarco con i pontili. I passeggeri pagano il biglietto, la merce che porti qui con i furgoni va all\'altro aeroporto o si vende. Serve tanto terreno piano. 12 lavoratori.' },
  field:     { label: 'Campo coltivabile', cost: COSTS.field, desc: 'Campo della fattoria.' },
  house:     { label: 'Casa piccola', cost: BUILDINGS.house.cost, desc: 'Casetta a un piano: ci abitano fino a ' + HOUSE_CAPACITY + ' persone, che arrivano in auto dalla strada principale. Lavorano nelle attività entro ' + JOB_RADIUS + ' tile e comprano nei negozi vicini.' },
  houseTown: { label: 'Casa media', cost: BUILDINGS.houseTown.cost, desc: 'Casa del centro a due piani: ci abitano fino a ' + HOME_CAP.houseTown + ' persone (V per cambiare aspetto).' },
  houseMid:  { label: 'Casa grande di lusso (2x2)', cost: BUILDINGS.houseMid.cost, desc: 'Villa di lusso con il giardino: ci abitano solo ' + HOME_CAP.houseMid + ' persone, ma nei negozi spendono il doppio (più tasse) e ci si vive meglio (+' + HOUSE_COMFORT + ' di felicità).' },
  condoPop:  { label: 'Condominio popolare (3x3)', cost: BUILDINGS.condoPop.cost, desc: 'Palazzo popolare: ci abitano fino a ' + HOME_CAP.condoPop + ' persone. Costa poco, ma porta tanto traffico.' },
  condoLux:  { label: 'Condominio di lusso (3x3)', cost: BUILDINGS.condoLux.cost, desc: 'Ci abitano fino a ' + HOME_CAP.condoLux + ' persone ricche: nei negozi spendono il doppio (più tasse), ma vogliono un parco vicino.' },
  shopHouse: { label: 'Palazzo con bottega', cost: BUILDINGS.shopHouse.cost, desc: 'Palazzo di città: sopra ci abitano fino a ' + HOME_CAP.shopHouse + ' persone, sotto c\'è un\'attività (bar, pizzeria, panetteria, alimentari o ristorante: V per cambiarla) che dà lavoro, prende gli ingredienti dal supermercato più vicino e rende felici le case intorno.' },
  shopCorner: { label: "Palazzo d'angolo (2x2)", cost: BUILDINGS.shopCorner.cost, desc: 'Palazzo grande: sopra ci abitano fino a ' + HOME_CAP.shopCorner + ' persone, sotto c\'è un locale più grande (ristorante fino a ' + SHOP_ACTS.restaurant.jobs[1] + ' lavoratori; V per cambiare attività) che prende gli ingredienti dal supermercato più vicino.' },
  apartments: { label: 'Condominio (2x2)', cost: BUILDINGS.apartments.cost, desc: 'Palazzo di sei piani con il cortile: ci abitano fino a ' + CONDO_CAP + ' persone.' },
  farm:      { label: 'Fattoria (2x2)', cost: BUILDINGS.farm.cost, desc: 'Coltiva i campi che scegli intorno (grano, carote, patate, mais, pomodori, cavoli, cotone). Le verdure si vendono anche fresche al supermercato; il cotone va alla fabbrica tessile.' },
  warehouse: { label: 'Magazzino alimenti (2x2)', cost: BUILDINGS.warehouse.cost, desc: 'Conserva cibo e animali: scegli cosa accetta e dove mandarlo (uscita). Fabbriche alimentari e supermercati vengono a prendere qui quello che gli serve.' },
  goodsWarehouse: { label: 'Magazzino merci (2x2)', cost: BUILDINGS.goodsWarehouse.cost, desc: 'Conserva tutto quello che non è cibo: legno, mobili, cotone, lana, tessuti, vestiti ed energia. Scegli cosa accetta e dove mandarlo; segheria, fabbriche e negozi vengono a prendere qui quello che gli serve.' },
  textileMill: { label: 'Fabbrica tessile (2x2)', cost: BUILDINGS.textileMill.cost, desc: 'Trasforma il cotone delle fattorie in filati e tessuto. Con cotone e lana delle pecore fa le stoffe lavorate, che servono per giacche, scarpe e cappotti.' },
  clothingFactory: { label: 'Fabbrica di abbigliamento (2x2)', cost: BUILDINGS.clothingFactory.cost, desc: 'Cuce i vestiti con i filati, il tessuto e le stoffe lavorate della fabbrica tessile.' },
  clothingStore: { label: 'Negozio di abbigliamento (2x2)', cost: BUILDINGS.clothingStore.cost, desc: 'Vende vestiti e scarpe agli abitanti vicini: per ogni vendita incassi le tasse.' },
  factory:   { label: 'Fabbrica alimentare (2x2)', cost: BUILDINGS.factory.cost, desc: 'Trasforma i raccolti in cibo confezionato.' },
  bakery:    { label: 'Panificio', cost: BUILDINGS.bakery.cost, desc: 'Fa pane, biscotti e torte con la farina della fabbrica alimentare e li vende al banco agli abitanti vicini.' },
  exportHub: { label: 'Centro spedizioni (3x2)', cost: BUILDINGS.exportHub.cost, desc: 'Per gli ordini delle altre città (finestra Ordini, tasto O): mandagli la merce dalle fabbriche o dai magazzini come a una destinazione qualsiasi. Prende solo quello che gli ordini accettati chiedono e i suoi camion lo portano fuori città lungo la strada principale. 4 lavoratori.' },
  supermarket: { label: 'Supermercato (2x2)', cost: BUILDINGS.supermarket.cost, desc: 'Vende cibo agli abitanti vicini: per ogni vendita incassi le tasse.' },
  hypermarket: { label: 'Ipermercato (4x3)', cost: BUILDINGS.hypermarket.cost, desc: 'Il supermercato grande, con il parcheggio: vende la stessa merce agli abitanti fino a 35 tile e serve molti più clienti. Per le città grandi.' },
  livestock: { label: 'Allevamento (2x2)', cost: BUILDINGS.livestock.cost, desc: "Scegli cosa allevare nel pannello: mucche (latte per il caseificio, bovini per il macello), polli (uova, polli per il macello), maiali (per il macello) o pecore (lana per la fabbrica tessile). Mucche, polli e maiali vogliono l'erba; le pecore stanno anche in montagna." },
  dairy:     { label: 'Caseificio (2x2)', cost: BUILDINGS.dairy.cost, desc: "Trasforma il latte degli allevamenti di mucche in latticini." },
  slaughterhouse: { label: 'Macello e carne (2x2)', cost: BUILDINGS.slaughterhouse.cost, desc: 'Trasforma gli animali degli allevamenti in carne.' },
  forestry:  { label: 'Azienda forestale (2x2)', cost: BUILDINGS.forestry.cost, desc: 'Taglia legna nei boschi vicini: mettila accanto a una foresta (gli alberi restano). Più bosco = più legno.' },
  sawmill:   { label: 'Segheria (2x2)', cost: BUILDINGS.sawmill.cost, desc: "Trasforma i tronchi dell'azienda forestale in legname." },
  furnitureFactory: { label: 'Fabbrica di mobili (2x2)', cost: BUILDINGS.furnitureFactory.cost, desc: 'Costruisce mobili con le assi e i pannelli della segheria.' },
  furnitureStore: { label: "Mercato dell'arredamento (2x2)", cost: BUILDINGS.furnitureStore.cost, desc: 'Vende mobili (e legname) agli abitanti vicini: per ogni vendita incassi le tasse. I mobili si comprano più di rado ma costano di più.' },
  charcoalKiln: { label: 'Carbonaia', cost: BUILDINGS.charcoalKiln.cost, desc: "Fa il carbone bruciando piano la legna sotto la terra: legna da ardere dall'azienda forestale." },
  coalPlant: { label: 'Centrale a carbone (3x3)', cost: BUILDINGS.coalPlant.cost, desc: 'Brucia il carbone della carbonaia e produce tanta energia per la rete elettrica.' },
  pylon: { label: 'Traliccio', cost: BUILDINGS.pylon.cost, desc: 'Alta tensione: si collega ai tralicci entro ' + ELEC.pylonRange + ' tile e alle sottostazioni entro ' + ELEC.linkRange + '. Anche sull\'acqua. Trascinando li metti in fila. Sul bordo della mappa compra e vende la corrente fuori.' },
  pole: { label: 'Palo della luce', cost: BUILDINGS.pole.cost, desc: 'Bassa tensione di legno: porta la corrente delle strade fino a ' + ELEC.poleRange + ' tile (fra un palo e l\'altro) e a chi è entro ' + ELEC.poleReach + ' tile. Trascinando li metti in fila. Nelle partite nuove un filo tra due pali porta fino a ' + ELEC.poleCap + ' di corrente (il cavo sotto una strada ' + ELEC.cableCap + ').' },
  substation: { label: 'Sottostazione elettrica', cost: BUILDINGS.substation.cost, desc: "Trasforma l'alta tensione in bassa (per case e attività) e al contrario. Si collega a un traliccio entro " + ELEC.linkRange + ' tile e alla bassa tensione: una strada accanto (cavi sotto le strade) o un palo della luce. Niente lavoratori. Nelle partite nuove porta fino a ' + ELEC.subCap + ' di corrente: quando non basta mettine un\'altra sullo stesso quartiere. Ogni cavo che esce ne porta ' + ELEC.cableCap + ': mettila in mezzo alle case, non in fondo a una strada.' },
  hydroPlant: { label: 'Centrale idroelettrica (3x2)', cost: BUILDINGS.hydroPlant.cost, desc: 'In riva a un fiume o a un lago, con il retro sull\'acqua. Fa ' + POWER.hydroPlant.out + ' di energia senza materie prime: di più in primavera (la neve si scioglie) e quando piove, di meno d\'estate. 3 lavoratori.' },
  geoPlant: { label: 'Centrale geotermica (2x2)', cost: BUILDINGS.geoPlant.cost, desc: 'Usa il calore del sottosuolo: va costruita su una zona calda (gialla, con il vapore, quando la prendi in mano). Fa fino a ' + POWER.geoPlant.out + ' di energia sempre uguale, di giorno e di notte e in ogni stagione, senza combustibile e senza fumo. 3 lavoratori.' },
  crematorium: { label: 'Crematorio (2x2)', cost: BUILDINGS.crematorium.cost, desc: 'Come il cimitero, ma non si riempie mai: il carro funebre porta qui chi muore più vicino a lui che a un cimitero. Svuota anche i cimiteri pieni oltre il ' + Math.round(HEDU.cremFrom * 100) + '%, ' + HEDU.cremBatch + ' posti a viaggio. 3 addetti; dal camino esce un po\' di fumo.' },
  healthLab: { label: 'Istituto di ricerca sanitaria (3x2)', cost: BUILDINGS.healthLab.cost, desc: 'Uno solo per città. Mentre lavora, in tutta la città ci si ammala il ' + Math.round((1 - HEDU.labSick) * 100) + '% in meno e un\'epidemia fa la metà dei malati in più. Ci lavorano 12 ricercatori che hanno fatto l\'università; vuole la corrente e costa ' + HEDU.labUpkeep + ' € al minuto di fondi per la ricerca.' },
  techUni: { label: 'Università tecnica (4x3)', cost: BUILDINGS.techUni.cost, desc: 'Vale come un\'università (' + SCHOOLS.techUni.seats + ' posti, case entro ' + SCHOOLS.techUni.radius + ' tile o con il bus). In più, con professori e studenti, le fabbriche e gli uffici di tutta la città rendono il ' + Math.round((HEDU.techBoost - 1) * 100) + '% in più. 16 professori.' },
  medUni: { label: 'Università di medicina (3x3)', cost: BUILDINGS.medUni.cost, desc: 'Vale come un\'università (' + SCHOOLS.medUni.seats + ' posti, case entro ' + SCHOOLS.medUni.radius + ' tile o con il bus). In più, con professori e studenti, ogni ospedale e clinica ha un\'ambulanza in più e in ospedale muore la metà dei malati. 16 professori.' },
  radioMast: { label: 'Antenna radio (1x1)', cost: BUILDINGS.radioMast.cost, desc: 'Porta telefono e internet alle case e agli uffici entro ' + TELECOM.radioMast.radius + ' tile: le case sono più felici (+' + TELECOM.happy + ') e da ' + EXPECT.net + ' abitanti chi resta senza segnale è scontento (' + TELECOM.none + '). Non ha lavoratori ma vuole la corrente: mettila accanto a una strada o a un palo della luce. Costa ' + TELECOM.radioMast.upkeep + ' € al minuto. Tienila lontana dal radiotelescopio.' },
  telecomTower: { label: 'Torre delle telecomunicazioni (2x2)', cost: BUILDINGS.telecomTower.cost, desc: 'Come un\'antenna radio, ma copre ' + TELECOM.telecomTower.radius + ' tile intorno e in più trasmette radio e TV: gli uffici dei media vogliono una torre che li copra. Vuole i tecnici e la corrente. Costa ' + TELECOM.telecomTower.upkeep + ' € al minuto.' },
  serverFarm: { label: 'Server farm (4x3)', cost: BUILDINGS.serverFarm.cost, desc: 'Le sale dei server della città. Con una server farm al lavoro chi ha il segnale ha l\'internet veloce (felicità +' + (TELECOM.happy + TELECOM.fast) + ' invece di +' + TELECOM.happy + ') e gli uffici possono produrre software; ogni server farm in più allarga il mercato del software. Consuma tanta corrente e acqua per il raffreddamento; ci lavora chi ha fatto almeno la scuola superiore. Costa ' + TELECOM.serverFarm.upkeep + ' € al minuto.' },
  radioTelescope: { label: 'Radiotelescopio (3x3)', cost: BUILDINGS.radioTelescope.cost, desc: 'Uno solo per città. Vuole silenzio radio: ogni edificio entro ' + RESEARCH.quiet + ' tile toglie il ' + Math.round(RESEARCH.perBld * 100) + '% di segnale (parchi, pali e tralicci no), quindi mettilo lontano dalle case. Mentre lavora fa scoperte che pagano un premio (' + RESEARCH.radioTelescope.prize + ' € l\'una) e in città arriva il ' + Math.round((RESEARCH.radioTelescope.tourists - 1) * 100) + '% di turisti in più. Costa ' + RESEARCH.radioTelescope.upkeep + ' € al minuto.' },
  geoCenter: { label: 'Centro di ricerca geologica (3x2)', cost: BUILDINGS.geoCenter.cost, desc: 'Uno solo per città. Mentre lavora: miniere, pozzi di petrolio e centrali geotermiche rendono il ' + Math.round((RESEARCH.geoCenter.mine - 1) * 100) + '% in più, un terremoto danneggia meno edifici e nella siccità i pozzi dell\'acqua perdono la metà. Fa scoperte che pagano un premio (' + RESEARCH.geoCenter.prize + ' € l\'una). Costa ' + RESEARCH.geoCenter.upkeep + ' € al minuto.' },
  collider: { label: 'Acceleratore di particelle (6x6)', cost: BUILDINGS.collider.cost, desc: 'Uno solo per città: il grande anello dove si scontrano le particelle. Consuma tantissima corrente. Mentre lavora fa le scoperte più importanti (premio ' + RESEARCH.collider.prize + ' € l\'una), gli uffici di tutta la città rendono il ' + Math.round((RESEARCH.collider.offices - 1) * 100) + '% in più e gli altri centri di ricerca vanno il ' + Math.round((RESEARCH.collider.speed - 1) * 100) + '% più in fretta. Costa ' + RESEARCH.collider.upkeep + ' € al minuto.' },
  gasPlant: { label: 'Centrale a gas (3x2)', cost: BUILDINGS.gasPlant.cost, desc: 'Tanta corrente (' + POWER.gasPlant.out + ') con meno della metà del fumo di una centrale a carbone, senza carbonaia né magazzini: il gas arriva nei tubi e costa ' + GASP.fuel + ' € al minuto mentre lavora. 6 lavoratori.' },
  batteryBank: { label: 'Batterie d\'emergenza (2x1)', cost: BUILDINGS.batteryBank.cost, desc: 'Si caricano quando la corrente basta e la ridanno al quartiere quando manca (blackout, centrale ferma, sottostazione al limite): fino a ' + BATTERY.rate + ' di corrente per ' + Math.round(BATTERY.cap / BATTERY.rate / 60) + ' minuti. Vanno accanto a una strada o a un palo della luce. Niente lavoratori.' },
  nuclearPlant: { label: 'Centrale nucleare (4x4)', cost: BUILDINGS.nuclearPlant.cost, desc: 'Tantissima corrente (' + POWER.nuclearPlant.out + '), ma il combustibile costa ' + NUCLEAR.fuel + ' € al minuto e alle case entro ' + NUCLEAR.happyR + ' tile non piace. Ogni tanto si guasta: resta ferma e la riparazione costa cara. Con tutti i 14 tecnici e una caserma dei pompieri vicina i guasti sono rari.' },
  solarPlant: { label: 'Centrale solare (2x2)', cost: BUILDINGS.solarPlant.cost, desc: 'Pannelli solari: energia pulita senza materie prime, basta un lavoratore.' },
  windPlant: { label: 'Centrale eolica (2x2)', cost: BUILDINGS.windPlant.cost, desc: "Pale eoliche: energia senza materie prime. Più in alto la costruisci, più vento c'è e più energia fa. La strada si può collegare da qualsiasi lato." },
  oilWell:   { label: 'Pozzo petrolifero', cost: BUILDINGS.oilWell.cost, desc: 'Estrae il petrolio grezzo da un giacimento a terra (con lo strumento in mano vedi le zone scure dove ce n\'è).' },
  oilPlatform: { label: 'Piattaforma petrolifera (2x2)', cost: BUILDINGS.oilPlatform.cost, desc: "Si costruisce sull'acqua sopra un giacimento. Il personale vive a bordo; una nave porta il petrolio al porto." },
  port:      { label: 'Porto (2x2)', cost: BUILDINGS.port.cost, desc: "Porto con magazzino marittimo per tutte le merci: davanti la strada, dietro l'acqua (R per ruotarlo). Le navi portano la merce agli altri porti (petroliere per petrolio e carburanti, portacontainer per il resto), i furgoni a magazzini, fabbriche e negozi." },
  fishery:   { label: 'Porto di pesca (2x2)', cost: BUILDINGS.fishery.cost, desc: 'In riva al mare (il retro sull\'acqua): il peschereccio esce a pescare. Più mare aperto c\'è intorno, più pesce porta.' },
  winery:    { label: 'Cantina (2x2)', cost: BUILDINGS.winery.cost, desc: 'Trasforma l\'uva delle fattorie in vino e succo d\'uva, che si vendono al supermercato.' },
  cannery:   { label: 'Conservificio del pesce (2x2)', cost: BUILDINGS.cannery.cost, desc: 'Trasforma il pesce in scatolette e filetti, che si vendono al supermercato.' },
  hotel:     { label: 'Hotel (2x2)', cost: BUILDINGS.hotel.cost, desc: 'I turisti arrivano se intorno ci sono cose belle da vedere (museo, parchi, campetto, università, il mare): pagano la camera e spendono in città. Con l\'aeroporto o la stazione ne arrivano di più.' },
  museum:    { label: 'Museo (2x2)', cost: BUILDINGS.museum.cost, desc: 'La grande attrazione: porta turisti agli hotel vicini e rende più felici le case intorno (cultura).' },
  cinema:    { label: 'Cinema (2x2)', cost: BUILDINGS.cinema.cost, desc: 'Rende più felici le case vicine e vende i biglietti: si riempie la sera.' },
  theatre:   { label: 'Teatro (3x3)', cost: BUILDINGS.theatre.cost, desc: 'Il più grande per la felicità della città: spettacoli la sera, biglietti cari e turisti negli hotel vicini.' },
  library:   { label: 'Biblioteca (2x2)', cost: BUILDINGS.library.cost, desc: 'Piccola ed economica: gratis, rende più felici le case vicine, ancora di più le famiglie con i ragazzi a scuola.' },
  pool:      { label: 'Piscina pubblica (3x2)', cost: BUILDINGS.pool.cost, desc: 'Piena d\'estate e chiusa d\'inverno: rende più felici le case vicine e vende i biglietti di giorno.' },
  stadium:   { label: 'Stadio (6x6)', cost: BUILDINGS.stadium.cost, desc: 'Lo stadio della città: ogni tanto c\'è una partita, arrivano tifosi da tutta la città e incassi i biglietti. Le case vicine sono più felici e attira turisti.' },
  stadiumPro: { label: 'Stadio professionale (10x8)', cost: BUILDINGS.stadiumPro.cost, desc: 'Lo stadio delle grandi partite: tetto, maxischermi e due anelli di tribune. Partite più lunghe e con più tifosi, i gol in diretta, i biglietti e i diritti TV. Le case vicine sono più felici e attira tanti turisti.' },
  prison:    { label: 'Carcere (5x4)', cost: BUILDINGS.prison.cost, desc: 'La polizia ci porta i ladri arrestati: restano dentro un po\' e intanto in città ci sono meno furti. Le case proprio accanto non lo vogliono vicino.' },
  court:     { label: 'Tribunale (3x2)', cost: BUILDINGS.court.cost, desc: 'Con il tribunale i ladri restano in carcere il doppio e i furti calano ancora: le case vicine si sentono più sicure.' },
  postOffice: { label: 'Ufficio postale (2x1)', cost: BUILDINGS.postOffice.cost, desc: 'I furgoncini gialli portano la posta alle case vicine: chi la riceve è un po\' più contento.' },
  pharmacy:  { label: 'Farmacia (1x1)', cost: BUILDINGS.pharmacy.cost, desc: 'Piccola e conveniente: le case vicine si ammalano la metà delle volte e sono più felici.' },
  bank:      { label: 'Banca (2x3)', cost: BUILDINGS.bank.cost, desc: 'Ti presta i soldi (da restituire con gli interessi) e ti dà ogni minuto un piccolo interesse sui fondi.' },
  mall:      { label: 'Centro commerciale (6x4)', cost: BUILDINGS.mall.cost, desc: 'Un negozio enorme con il parcheggio: vende cibo, vestiti e mobili a chi abita fino a 40 tile. Le merci arrivano con i furgoni.' },
  officeSmall: { label: 'Palazzina di uffici (2x2)', cost: BUILDINGS.officeSmall.cost, desc: 'Ci lavora solo chi ha fatto almeno la scuola elementare. Non fa merce: le aziende pagano ogni minuto secondo quanti ci lavorano. Nel pannello scegli cosa produce (software, telecomunicazioni, banche, media): se c\'è quello che serve rende di più.' },
  officeMid: { label: 'Palazzo di uffici (3x2)', cost: BUILDINGS.officeMid.cost, desc: 'Nove piani di vetro: ci lavora solo chi ha fatto almeno la scuola superiore, e rende più della palazzina. Nel pannello scegli cosa produce (software, telecomunicazioni, banche, media): se c\'è quello che serve rende di più.' },
  officeTower: { label: 'Grattacielo (3x3)', cost: BUILDINGS.officeTower.cost, desc: 'La torre più alta della città: ci lavora solo chi ha fatto l\'università, e rende tantissimo. Nel pannello scegli cosa produce (software, telecomunicazioni, banche, media): se c\'è quello che serve rende di più.' },
  mine:      { label: 'Miniera (2x2)', cost: BUILDINGS.mine.cost, desc: 'Estrae minerale di ferro e un po\' di carbone da un giacimento (con lo strumento in mano vedi le zone rossicce: in montagna ce n\'è di più).' },
  steelMill: { label: 'Acciaieria (3x3)', cost: BUILDINGS.steelMill.cost, desc: 'Fonde il minerale di ferro con il carbone e fa l\'acciaio.' },
  carFactory: { label: 'Fabbrica di automobili (3x3)', cost: BUILDINGS.carFactory.cost, desc: 'Con l\'acciaio e il tessuto per i sedili fa automobili e biciclette.' },
  carDealer: { label: 'Concessionario (2x2)', cost: BUILDINGS.carDealer.cost, desc: 'Vende automobili e biciclette agli abitanti: si comprano di rado, ma costano tanto.' },
  refinery:  { label: 'Raffineria di petrolio (2x2)', cost: BUILDINGS.refinery.cost, desc: 'Trasforma il petrolio grezzo in benzina e gasolio.' },
  gasStation: { label: 'Distributore di carburante', cost: BUILDINGS.gasStation.cost, desc: 'Vende benzina e gasolio agli abitanti vicini: per ogni vendita incassi le tasse.' },
  waterWell: { label: "Pozzo dell'acqua", cost: BUILDINGS.waterWell.cost, desc: "Prende l'acqua dalle falde (zone azzurre): fino a " + WATER.well + ' unità. Va accanto a una strada (tubi sotto tutte le strade). 1 lavoratore.' },
  waterPlant: { label: "Depuratore dell'acqua di mare (2x2)", cost: BUILDINGS.waterPlant.cost, desc: "Toglie il sale all'acqua del mare: " + WATER.plant + ' unità. Il retro sul mare, davanti la strada. 3 lavoratori.' },
  sewage: { label: 'Scarico delle acque sporche (2x2)', cost: BUILDINGS.sewage.cost, desc: "In riva al mare (il retro sull'acqua): un tubo scarica in mare le acque sporche (fino a " + WATER.sewage + ' unità). Si collega ai tubi sotto le strade, anche con un tubo. Senza lavoratori. Intorno l\'acqua diventa marrone.' },
  pipe: { label: "Tubo dell'acqua", cost: COSTS.pipe, desc: "Tubo sotto terra: collega scarichi, pozzi ed edifici lontani ai tubi che passano sotto ogni strada. Trascinalo da un tubo (o da una strada) fino a dove serve: il percorso tra i due punti lo sceglie il gioco. Con il tubo in mano vedi la mappa dei tubi." },
  busStop: { label: 'Fermata del bus', cost: BUILDINGS.busStop.cost, desc: 'Accanto a una strada. Chi abita entro ' + BUS.walk + ' tile va col bus a lavorare nelle attività vicine a un\'altra fermata dello stesso deposito, anche lontane. Le attività servite lavorano il ' + Math.round(BUS.boost * 100) + '% più in fretta.' },
  townHall: { label: 'Municipio (2x2)', cost: BUILDINGS.townHall.cost, desc: 'Uno per città. Da qui regoli le tasse e vedi quanto è felice la gente. 4 impiegati.' },
  police: { label: 'Stazione di polizia (2x2)', cost: BUILDINGS.police.cost, desc: 'Protegge le case e i negozi entro 16 tile: meno furti, i ladri vengono arrestati e la gente è più felice. 4 agenti.' },
  policeSmall: { label: 'Posto di polizia (1x1)', cost: BUILDINGS.policeSmall.cost, desc: 'Piccolo e conveniente: protegge le case e i negozi entro 10 tile, con una volante che arresta i ladri. 2 agenti.' },
  fireSmall: { label: 'Presidio dei pompieri (1x1)', cost: BUILDINGS.fireSmall.cost, desc: 'Piccolo e conveniente: un camion che spegne gli incendi entro 12 tile. Senza pompieri il fuoco continua e passa agli edifici accanto. 2 pompieri.' },
  fireStation: { label: 'Caserma dei vigili del fuoco (3x3)', cost: BUILDINGS.fireStation.cost, desc: 'Quando un edificio entro ' + FIRE.radius + ' tile prende fuoco parte il camion con la sirena e lo spegne: fino a 3 camion insieme. 6 pompieri.' },
  clinic: { label: 'Clinica (1x1)', cost: BUILDINGS.clinic.cost, desc: 'Piccola e conveniente: un\'ambulanza per chi sta male entro 12 tile. Le case vicine sono più felici. 3 tra medici e infermieri.' },
  hospital: { label: 'Ospedale (4x4)', cost: BUILDINGS.hospital.cost, desc: 'Chi sta male entro ' + HEALTH.radius + ' tile chiama l\'ambulanza, che lo porta qui e lo cura. Le case vicine sono più felici. 10 tra medici e infermieri.' },
  landfill: { label: 'Discarica (4x4)', cost: BUILDINGS.landfill.cost, desc: 'I camion della spazzatura raccolgono i rifiuti delle case e delle attività entro ' + WASTE_KINDS.landfill.radius + ' tile. Si riempie piano piano: quando è piena la puoi chiudere (diventa una collina verde) o demolire. Le case vicine sentono la puzza. 3 lavoratori.' },
  recycling: { label: 'Centro di riciclaggio (3x3)', cost: BUILDINGS.recycling.cost, desc: 'I camion portano qui i rifiuti: il ' + Math.round(WASTE.recShare * 100) + '% diventa carta, plastica, vetro e metallo e si vende, gli scarti vanno in discarica o all\'inceneritore. Non si riempie e svuota piano piano le discariche vicine. 6 lavoratori.' },
  incinerator: { label: 'Inceneritore (2x2)', cost: BUILDINGS.incinerator.cost, desc: 'Brucia i rifiuti raccolti entro ' + WASTE_KINDS.incinerator.radius + ' tile e fa corrente (fino a ' + POWER.incinerator.out + '). Non si riempie mai; il fumo dà un po\' fastidio alle case vicine. 5 lavoratori.' },
  cemetery: { label: 'Cimitero (3x4)', cost: BUILDINGS.cemetery.cost, desc: 'Quando qualcuno muore il carro funebre lo porta qui (' + CEMETERY.cap + ' posti). Una città grande senza cimitero è meno felice. 2 custodi.' },
  school: { label: 'Scuola elementare (2x2)', cost: BUILDINGS.school.cost, desc: 'I bambini delle case entro 10 tile (o vicine a una fermata dello stesso bus) vanno a scuola: famiglie più felici. 80 posti, 3 maestri.' },
  highSchool: { label: 'Scuola superiore (2x2)', cost: BUILDINGS.highSchool.cost, desc: 'I ragazzi delle case entro 14 tile (o con il bus) studiano qui: famiglie più felici. 150 posti, 5 professori.' },
  garden: { label: 'Giardino (1x1)', cost: BUILDINGS.garden.cost, desc: 'Un angolo verde con un albero, le aiuole e una panchina: le case entro 4 tile sono più felici (+4). Niente lavoratori né strada.' },
  park: { label: 'Parco (2x2)', cost: BUILDINGS.park.cost, desc: 'Prato, stagno con le anatre, alberi e panchine: le case entro 8 tile sono più felici (+7). Niente lavoratori né strada.' },
  bigPark: { label: 'Grande parco (3x3)', cost: BUILDINGS.bigPark.cost, desc: 'Lago con l\'isolotto, gazebo, giochi per i bambini e tanti alberi: le case entro 12 tile sono più felici (+10). Niente lavoratori né strada.' },
  parkingMid: { label: 'Parcheggio medio (4x2)', cost: BUILDINGS.parkingMid.cost, desc: '21 posti su due file, con i cancelli e la sbarra: si entra a sinistra e si esce a destra. Chi abita entro ' + PARK.parkingMid.radius + ' tile lascia qui la macchina. Serve la strada davanti ai cancelli.' },
  parkingTower: { label: 'Parcheggio a più piani (3x3)', cost: BUILDINGS.parkingTower.cost, desc: '48 posti su quattro piani e sul tetto: chi abita entro ' + PARK.parkingTower.radius + ' tile lascia qui la macchina e scende con le scale. Serve la strada davanti al cancello.' },
  parking: { label: 'Parcheggio (2x1)', cost: BUILDINGS.parking.cost, desc: 'Otto posti auto: chi abita entro ' + STREET.lotRadius + ' tile lascia qui la macchina invece che in strada lungo il marciapiede. Serve la strada davanti.' },
  pitch: { label: 'Campetto da calcio (3x2)', cost: BUILDINGS.pitch.cost, desc: 'Un campetto di quartiere con le porte piccole e la rete intorno: i ragazzi delle case vicine ci giocano. Le case entro ' + SPORT.pitch.radius + ' tile sono più felici (+' + SPORT.pitch.happy + ', si somma al parco). Niente lavoratori né strada.' },
  university: { label: 'Università (3x3)', cost: BUILDINGS.university.cost, desc: 'Gli studenti arrivano da tutte le case entro 24 tile (o con il bus): la città è più felice. 400 posti, 8 professori.' },
  taxiDepot: { label: 'Deposito dei taxi (2x2)', cost: BUILDINGS.taxiDepot.cost, desc: "I taxi portano chi arriva all'aeroporto o alla stazione dei treni fino agli hotel e alle case, e chi parte fin lì. Serve un aeroporto o una stazione entro 30 tile. Ogni corsa paga, e gli hotel serviti hanno più ospiti." },
  ferryTerminal: { label: 'Terminal dei traghetti (3x2)', cost: BUILDINGS.ferryTerminal.cost, desc: 'In riva all\'acqua, con il retro sull\'acqua. Il traghetto va avanti e indietro fino a un altro terminal sulla stessa acqua (lo sceglie da solo, nel pannello si cambia): chi abita entro ' + FERRY.walk + ' tile va a lavorare, a scuola e a fare la spesa dall\'altra parte. Biglietto ' + FERRY.ticket + ' €, manutenzione ' + FERRY.upkeep + ' € al minuto. 4 marinai.' },
  metroTunnel: { label: 'Galleria della metro', cost: METRO.tunnelCost, desc: 'Si scava sotto terra e passa sotto tutto: strade, case e anche l\'acqua. Un clic = un tratto; trascinando, il gioco sceglie la galleria fino al punto d\'arrivo. Collega le stazioni tra loro e al deposito. Si vede nel sottosuolo (tasto U), dove la ruspa la toglie.' },
  metroStation: { label: 'Stazione della metro (2x1)', cost: BUILDINGS.metroStation.cost, desc: 'Accanto a una strada: sotto ha già un pezzo di galleria, collegalo alle altre stazioni. Chi abita entro ' + METRO.walk + ' tile va in metro a lavorare, a scuola e a fare la spesa vicino alle altre stazioni della stessa rete, senza auto in strada.' },
  metroDepot: { label: 'Deposito della metro (2x2)', cost: BUILDINGS.metroDepot.cost, desc: 'Da qui partono i treni della metro: le linee si fanno come quelle dei bus, scegliendo le stazioni in ordine, e il treno va avanti e indietro. Ogni treno costa ' + METRO.upkeep + ' € al minuto; i biglietti li paga chi viaggia. 6 macchinisti.' },
  busDepot: { label: 'Deposito dei bus (3x4)', cost: BUILDINGS.busDepot.cost, desc: 'Da qui partono i bus per tutte le fermate che raggiunge per strada. 3 autisti.' },
  demolish:  { label: 'Demolisci', desc: 'Toglie edifici, strade, ponti, tunnel, campi e alberi. Trascinando toglie solo cose dello stesso tipo del primo clic. Un edificio demolito ti ridà il 75% del costo.' },
  plantTree: { label: 'Pianta alberi', cost: COSTS.tree, desc: 'Trascina sul prato per piantare un bosco: gli alberi puliscono l\'aria intorno (meno inquinamento) e l\'azienda forestale ha più legna. Si tolgono con la ruspa.' },
  raise:     { label: 'Alza terreno', cost: COSTS.terrain, desc: 'Alza il terreno di un livello (solo dove non ci sono strade o edifici).' },
  lower:     { label: 'Abbassa terreno', cost: COSTS.terrain, desc: "Abbassa il terreno di un livello; a quota 0 diventa acqua." },
  level:     { label: 'Livella terreno', cost: COSTS.terrain, desc: 'Trascina: porta tutto alla quota del primo tile.' },
};

// Gruppi della barra: il tasto numerico sceglie il gruppo (premuto di nuovo passa al prossimo)
const TOOL_GROUPS = [
  { key: '1', id: 'hand',     label: 'Mano',      tools: ['hand'] },
  { key: '2', id: 'paths',    label: 'Strade',    tools: ['road', 'oneway', 'avenue', 'motorway', 'tunnel', 'dirt', 'footpath', 'culdesac', 'roadDepot'] },   // Curva e Uscita / entrata tolte dalla barra (14/12, richiesta dell'utente): restano nel codice per i salvataggi
  // niente più Ponte: con le strade in mano si alzano con ▲ ▼ (richiesta dell'utente dell'11/12); niente autostrada a una carreggiata (richiesta dell'utente del 30/11)
  // case: piccola, media, condominio (l'aspetto si cambia con V, `cycleLook`), palazzi con la bottega sotto, bus
  // 09/12 (richiesta dell'utente): casa piccola, media, grande di lusso; condominio popolare (alta densità) e di lusso separati
  { key: '3', id: 'homes',    label: 'Città',     tools: ['house', 'houseTown', 'houseMid', 'condoPop', 'condoLux', 'shopHouse', 'shopCorner', 'parking', 'parkingMid', 'parkingTower'] },
  // servizi pubblici (richiesta dell'utente del 03/12: ospedale, pompieri... e i parchi in una sezione a parte;
  // 04/12: anche acqua ed energia come schede dello stesso pulsante)
  { key: '4', id: 'services', parent: 'public', label: 'Servizi', tools: ['townHall', 'fireSmall', 'fireStation', 'garden', 'park', 'bigPark', 'pitch'] },
  // 0.65.0 (healthedu.js): salute e scuole in una scheda loro (prima stavano in Servizi, che con i quattro edifici nuovi sarebbe arrivata a 17 strumenti)
  { id: 'healthEdu', parent: 'public', label: 'Salute e istruzione', tools: ['clinic', 'hospital', 'cemetery', 'crematorium', 'school', 'highSchool', 'university', 'techUni', 'medUni'] },
  // 0.66.0 (research.js): i centri di ricerca in una scheda loro, con l'istituto di ricerca sanitaria (prima in Salute e istruzione)
  { id: 'research', parent: 'public', label: 'Ricerca', tools: ['healthLab', 'geoCenter', 'radioTelescope', 'collider'] },
  // 0.67.0 (telecom.js): antenna radio, torre e server farm
  { id: 'telecom', parent: 'public', label: 'Telecomunicazioni', tools: ['radioMast', 'telecomTower', 'serverFarm'] },
  // industrie (richiesta dell'utente del 03/12): un pulsante solo "Industrie" che apre le sezioni (schede in cima al sottomenu)
  { key: '5', id: 'industry', parent: 'factories', label: 'Agroalimentare', tools: ['farm', 'livestock',
    'warehouse', 'factory', 'dairy', 'slaughterhouse', 'bakery', 'winery', 'supermarket', 'hypermarket', 'exportHub'] },
  { id: 'fish',     parent: 'factories', label: 'Pesca',     tools: ['fishery', 'cannery', 'warehouse', 'supermarket', 'hypermarket', 'exportHub'] },
  { id: 'wood',     parent: 'factories', label: 'Legno',     tools: ['forestry', 'sawmill', 'furnitureFactory', 'furnitureStore', 'goodsWarehouse', 'exportHub'] },
  { id: 'textile',  parent: 'factories', label: 'Tessile',   tools: ['textileMill', 'clothingFactory', 'clothingStore', 'goodsWarehouse', 'exportHub'] },
  { id: 'heavy',    parent: 'factories', label: 'Industria', tools: ['mine', 'steelMill', 'carFactory', 'carDealer', 'goodsWarehouse', 'exportHub'] },   // heavy.js (0.35.0)
  { id: 'oil',      parent: 'factories', label: 'Petrolio',  tools: ['oilWell', 'oilPlatform', 'port', 'refinery', 'gasStation', 'goodsWarehouse', 'exportHub'] },
  { id: 'water',    parent: 'public', label: 'Acqua',     tools: ['waterWell', 'waterPlant', 'sewage', 'pipe'] },
  { id: 'energy',   parent: 'public', label: 'Energia',   tools: ['pylon', 'pole', 'substation', 'batteryBank', 'solarPlant', 'windPlant', 'hydroPlant', 'geoPlant', 'coalPlant', 'gasPlant', 'nuclearPlant', 'charcoalKiln'] },
  { id: 'justice',  parent: 'public', label: 'Sicurezza e giustizia', tools: ['policeSmall', 'police', 'prison', 'court'] },   // justice.js (0.41.0)
  { id: 'civic',    parent: 'public', label: 'Uffici e negozi', tools: ['pharmacy', 'postOffice', 'bank', 'mall', 'officeSmall', 'officeMid', 'officeTower'] },   // uffici: offices.js (0.45.0)   // civic.js, mall.js (0.41.0)
  { id: 'tourism',  parent: 'public', label: 'Turismo',   tools: ['hotel', 'museum', 'park', 'bigPark'] },   // tourism.js (0.36.0)
  { id: 'leisure',  parent: 'public', label: 'Svago e cultura', tools: ['library', 'cinema', 'pool', 'theatre', 'stadium', 'stadiumPro', 'amusePark', 'museum'] },   // leisure.js (0.40.0)
  { id: 'waste',    parent: 'public', label: 'Rifiuti',   tools: ['landfill', 'recycling', 'incinerator'] },   // waste.js (richiesta dell'utente del 04/12)
  // Trasporti (09/12, richiesta dell'utente: tutti i mezzi insieme, in futuro anche l'aeroporto): bus, treni (trains.js) e tram
  { key: '6', id: 'bus',      parent: 'transport', label: 'Bus',   tools: ['busStop', 'busDepot'] },
  { id: 'trains',   parent: 'transport', label: 'Treni',  tools: ['rail', 'railEl', 'railTunnel', 'trainStation', 'trainDepot'] },
  { id: 'tram',     parent: 'transport', label: 'Tram',   tools: ['tram', 'tramStop', 'trainDepot'] },
  { id: 'metro',    parent: 'transport', label: 'Metro',  tools: ['metroTunnel', 'metroStation', 'metroDepot'] },
  { id: 'ferry',    parent: 'transport', label: 'Traghetti', tools: ['ferryTerminal'] },
  { id: 'taxi',     parent: 'transport', label: 'Taxi', tools: ['taxiDepot'] },   // taxi.js (0.61.0)
  { id: 'air',      parent: 'transport', label: 'Aerei',  tools: ['airport'] },   // airport.js (09/12)
  { key: '0', id: 'demolish', label: 'Demolisci', tools: ['demolish', 'raise', 'lower', 'level', 'plantTree'] },
];
// pulsanti della barra che raccolgono più sezioni: si apre l'ultima sezione usata, le altre sono schede in cima
const TOOL_PARENTS = { public: { key: '4', label: 'Servizi pubblici', short: 'Servizi', section: 'services' }, factories: { key: '5', label: 'Industrie', section: 'industry' }, transport: { key: '6', label: 'Trasporti', section: 'bus' } };
const sectionsOf = pid => TOOL_GROUPS.filter(g => g.parent === pid);
// pulsante della barra di un gruppo (le sezioni delle industrie stanno tutte sotto "Industrie")
const groupBtnId = g => 'group-' + (g.parent || g.id);
// strumenti che non sono nella barra ma stanno al posto di un altro (il condominio di lusso è un aspetto del Condominio)
const TOOL_ALIAS = {};   // (il condominio di lusso ha il suo pulsante dal 09/12)
const groupChoice = {};   // gruppo -> ultimo strumento scelto
const ICONS = {};         // strumento -> immagine (data URL)
const GOOD_ICONS = {};    // merce -> piccola immagine (data URL)

// ---------- Icone delle merci (24x24) ----------
function drawGoodIcon(c, g) {
  const circle = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const ell = (x, y, rx, ry, col, rot) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); c.fill(); };
  const shape = (pts, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.closePath(); c.fill(); };
  const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const line2 = (x0, y0, x1, y1) => { c.strokeStyle = '#5a3a22'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  const sack = (col, mark) => { // sacco di farina con un simbolo
    shape([[6, 6], [18, 6], [20, 21], [4, 21]], col); rect(8, 3, 8, 4, shade(col, -0.15));
    ell(12, 14, 3, 4, mark);
  };
  const wood = '#b07a48', woodD = '#7a5030', woodL = '#e3c48a';
  const cloth = (col, dark) => [col, dark || shade(col, -0.25)];
  switch (g) {
    case 'ironOre':
      for (const [x, y, r] of [[8, 16, 5], [16, 15, 5.5], [12, 9, 5]]) { circle(x, y, r, '#8a4a2a'); circle(x - 1.5, y - 1.5, 1.6, '#c07a4a'); circle(x + 1.6, y + 1, 0.9, '#5a5f67'); } break;
    case 'steel':
      shape([[3, 14], [15, 14], [21, 9], [9, 9]], '#c8cdd2'); shape([[3, 14], [15, 14], [15, 18], [3, 18]], '#8f959c'); shape([[15, 14], [21, 9], [21, 13], [15, 18]], '#a9afb6');
      shape([[5, 9], [15, 9], [19, 5], [9, 5]], '#dfe3e6'); rect(4, 15.5, 10, 0.8, '#6b7077'); break;
    case 'cars':
      shape([[3, 15], [5, 10], [9, 10], [11, 6], [16, 6], [19, 10], [21, 11], [21, 16], [3, 16]], '#d94141'); shape([[11.5, 7], [15.5, 7], [17.5, 10], [10, 10]], '#9fd3e8');
      circle(7.5, 16.5, 2.6, '#26262b'); circle(16.5, 16.5, 2.6, '#26262b'); circle(7.5, 16.5, 1, '#c8cdd2'); circle(16.5, 16.5, 1, '#c8cdd2'); rect(19.5, 11.5, 1.5, 1.2, '#f2e27a'); break;
    case 'bikes': {
      const ln = (pts, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
      for (const x of [6, 18]) { c.strokeStyle = '#26262b'; c.lineWidth = 1.8; c.beginPath(); c.arc(x, 16, 4.2, 0, Math.PI * 2); c.stroke(); }
      ln([[6, 16], [10, 10], [16, 10], [18, 16]], '#3f6fd9', 1.6); ln([[10, 10], [12, 16], [16, 10]], '#3f6fd9', 1.6); ln([[12, 16], [6, 16]], '#3f6fd9', 1.6);
      ln([[16, 10], [15.5, 7], [17.5, 7]], '#26262b', 1.3); ln([[9, 8.5], [11.5, 8.5]], '#26262b', 1.6); break; }
    case 'coal':
      for (const [x, y, r] of [[8, 16, 5], [16, 16, 5], [12, 10, 5]]) { circle(x, y, r, '#2b2b30'); circle(x - 1.5, y - 1.5, 1.6, '#5a5a62'); } break;
    case 'crude':
      rect(6, 4, 12, 18, '#2b2b30'); rect(6, 4, 12, 2, '#4a4a52'); rect(6, 11, 12, 1.5, '#4a4a52'); rect(6, 18, 12, 1.5, '#4a4a52');
      shape([[12, 8], [9.5, 13], [12, 15], [14.5, 13]], '#8a6a3a'); break;
    case 'gasoline': case 'diesel': {
      const col = g === 'gasoline' ? '#d94141' : '#3fa34d';
      shape([[5, 8], [10, 3], [19, 3], [19, 21], [5, 21]], col); rect(12, 5, 5, 3, shade(col, -0.3));
      rect(7, 11, 10, 6, '#f2f2f2'); rect(9, 13, 6, 2, col); rect(3, 4, 4, 2, '#8f959d'); break; }
    case 'cotton':
      rect(11, 12, 2, 10, '#6b8f3a'); for (const [x, y] of [[8, 9], [16, 9], [12, 5]]) { circle(x, y, 4, '#f4f2ea'); circle(x - 1, y - 1, 1.5, '#ffffff'); }
      shape([[9, 13], [12, 11], [15, 13], [12, 15]], '#5a7a2a'); break;
    case 'yarn':
      circle(8, 14, 6, '#d94f8a'); circle(16, 12, 6, '#3f6fd9');
      for (const [x, y, col] of [[8, 14, '#b03a6c'], [16, 12, '#2f55a8']]) { c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 1.5); c.stroke(); } break;
    case 'fabric':
      shape([[3, 7], [19, 4], [21, 17], [5, 20]], '#e8e2d4'); shape([[5, 20], [21, 17], [21, 20], [6, 22]], '#c9c0ae');
      for (let i = 0; i < 4; i++) { const t = i / 4 + 0.12; line2(3 + 2 * t, 7 + 13 * t, 19 + 2 * t, 4 + 13 * t); } break;
    case 'cloth':
      for (const [y, col] of [[15, '#8a6a4a'], [10, '#5a6f8a'], [5, '#a04a4a']]) { rect(3, y, 18, 5, col); rect(3, y, 18, 1, shade(col, 0.3)); } break;
    case 'shirts': {
      const [a, d] = cloth('#3fa34d');
      shape([[7, 4], [10, 4], [12, 6], [14, 4], [17, 4], [22, 9], [19, 12], [17, 10], [17, 21], [7, 21], [7, 10], [5, 12], [2, 9]], a);
      rect(7, 19, 10, 2, d); break; }
    case 'trousers':
      shape([[6, 3], [18, 3], [19, 22], [14, 22], [12, 9], [10, 22], [5, 22]], '#3f5fa8'); rect(6, 3, 12, 2, '#2f4a85'); break;
    case 'jackets':
      shape([[7, 3], [17, 3], [21, 8], [20, 22], [4, 22], [3, 8]], '#8a5a3a'); shape([[10, 3], [14, 3], [12, 12]], '#f2f5f8');
      rect(11.5, 12, 1, 10, '#5a3a22'); break;
    case 'shoes':
      shape([[3, 14], [10, 13], [14, 16], [21, 17], [21, 20], [3, 20]], '#6b4424'); rect(3, 19, 18, 2, '#2b2b33'); rect(5, 11, 5, 3, '#6b4424'); break;
    case 'coats':
      shape([[7, 2], [17, 2], [21, 7], [21, 23], [3, 23], [3, 7]], '#5a5a6b'); shape([[10, 2], [14, 2], [12, 9]], '#d9d2c2');
      for (const y of [11, 15, 19]) circle(13.5, y, 1, '#c9a46a'); break;
    case 'logs':
      for (const [y, x0] of [[15, 3], [9, 6]]) { rect(x0, y - 3, 14, 6, '#8a5a32'); ell(x0 + 14, y, 3, 3, '#d9b98a'); ell(x0 + 14, y, 1.2, 1.2, '#a8854f'); } break;
    case 'firewood':
      for (const [x, y] of [[4, 15], [11, 15], [7.5, 9]]) { ell(x + 4, y, 4, 3.5, '#d9b98a'); ell(x + 4, y, 1.5, 1.2, '#a8854f'); }
      shape([[13, 4], [16, 9], [11, 9]], '#e8a33a'); break;
    case 'planks':
      for (const y of [7, 12, 17]) { rect(3, y, 18, 4, woodL); rect(3, y + 3, 18, 1, '#c4a46c'); } break;
    case 'beams':
      rect(2, 9, 20, 6, wood); rect(2, 9, 20, 2, woodL); rect(6, 5, 4, 14, woodD); rect(14, 5, 4, 14, woodD); break;
    case 'panels':
      shape([[4, 6], [18, 3], [20, 18], [6, 21]], '#d9b98a'); shape([[4, 6], [18, 3], [18, 5], [4, 8]], '#f0d9a8');
      for (const t of [0.35, 0.65]) shape([[5 + 14 * t, 6 - 3 * t + 1], [6 + 14 * t, 6 - 3 * t + 1], [7 + 14 * t, 20 - 3 * t], [6 + 14 * t, 20 - 3 * t]], '#c4a46c'); break;
    case 'tables':
      rect(3, 8, 18, 3, wood); rect(4, 11, 2, 9, woodD); rect(18, 11, 2, 9, woodD); rect(3, 7, 18, 1, woodL); break;
    case 'chairs':
      rect(7, 3, 2, 17, woodD); rect(7, 3, 10, 2, wood); rect(7, 11, 11, 3, wood); rect(16, 14, 2, 6, woodD); rect(9, 14, 2, 6, woodD); break;
    case 'wardrobes':
      rect(5, 2, 14, 20, wood); rect(5, 2, 14, 2, woodL); line2(12, 4, 12, 22); circle(10.5, 12, 0.9, '#f2d14a'); circle(13.5, 12, 0.9, '#f2d14a'); break;
    case 'beds':
      rect(2, 12, 20, 5, wood); rect(2, 8, 3, 12, woodD); rect(19, 11, 3, 9, woodD); rect(5, 9, 6, 3, '#f2f5f8'); rect(5, 11, 14, 2, '#3f6fd9'); break;
    case 'kitchens':
      rect(2, 10, 20, 11, '#e8e8e8'); rect(2, 8, 20, 2, '#8a8f96'); rect(4, 12, 7, 8, woodL); rect(13, 12, 7, 8, woodL);
      rect(5, 3, 6, 5, '#9fd3e8'); circle(16, 5, 2, '#5c5c66'); break;
    case 'wheat':
      rect(11, 8, 2, 14, '#9c7a2a');
      for (const y of [5, 9, 13]) { ell(9, y, 2.2, 3.5, '#e0b84a', -0.5); ell(15, y, 2.2, 3.5, '#e0b84a', 0.5); }
      ell(12, 3.5, 2, 3, '#e0b84a'); break;
    case 'carrot':
      shape([[7, 8], [17, 8], [12, 22]], '#f08a24');
      shape([[9, 8], [8, 2], [12, 6], [16, 2], [15, 8]], '#4caf50'); break;
    case 'potato':
      ell(12, 13, 8, 6, '#b08850', 0.3); circle(9, 12, 1, '#7a5a30'); circle(14, 15, 1, '#7a5a30'); circle(15, 10, 1, '#7a5a30'); break;
    case 'corn':
      shape([[12, 2], [5, 20], [12, 17], [19, 20]], '#5dae3a'); ell(12, 11, 4, 8, '#f2d14a');
      for (const y of [6, 9, 12, 15]) rect(9, y, 6, 1, '#d9a62a'); break;
    case 'tomato':
      circle(12, 14, 8, '#d94141'); circle(9, 11, 2, '#f07070');
      shape([[12, 5], [8, 8], [12, 7], [16, 8]], '#4caf50'); break;
    case 'cabbage':
      circle(12, 13, 9, '#6fbf4a'); circle(12, 13, 6, '#9be07a'); circle(12, 13, 3, '#c8f0b0'); break;
    case 'flour': sack('#efe6d2', '#e0b84a'); break;
    case 'cornFlour': sack('#f2d97a', '#e8a33a'); break;
    case 'chips':
      shape([[5, 4], [19, 4], [18, 21], [6, 21]], '#d94141'); ell(12, 12, 5, 4, '#f2d14a'); rect(5, 4, 14, 2, '#a83030'); break;
    case 'carrotPack':
      rect(4, 7, 16, 13, '#3f6fd9'); rect(4, 7, 16, 3, '#2f55b0'); shape([[8, 12], [16, 12], [12, 19]], '#f08a24'); break;
    case 'sauce':
      rect(7, 5, 10, 3, '#e8e8e8'); shape([[6, 8], [18, 8], [18, 21], [6, 21]], '#c83232'); rect(8, 12, 8, 5, '#f2f5f8');
      circle(12, 14.5, 2, '#d94141'); break;
    case 'pasta':
      rect(4, 6, 16, 14, '#f2e3a0'); rect(4, 6, 16, 3, '#3f6fd9');
      c.strokeStyle = '#d9a62a'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(7, 14); c.bezierCurveTo(9, 11, 11, 17, 13, 14); c.bezierCurveTo(15, 11, 17, 17, 18, 14); c.stroke(); break;
    case 'bread':
      ell(12, 14, 9, 6, '#b8783a'); ell(12, 12.5, 8, 4.5, '#d9a05a');
      c.strokeStyle = '#8a5a2a'; c.lineWidth = 1;
      for (const x of [8, 12, 16]) { c.beginPath(); c.moveTo(x - 1, 10); c.lineTo(x + 1, 15); c.stroke(); } break;
    case 'biscuits':
      circle(9, 13, 6, '#d9a05a'); circle(15, 11, 6, '#e8b874');
      for (const [x, y] of [[13, 9], [16, 12], [17, 9], [8, 12], [10, 15]]) circle(x, y, 0.9, '#7a4a20'); break;
    case 'milk':
      rect(9, 3, 6, 3, '#3f6fd9'); shape([[8, 6], [16, 6], [17, 10], [17, 21], [7, 21], [7, 10]], '#f6f6f6');
      rect(7, 13, 10, 4, '#8fc6e8'); break;
    case 'eggs':
      ell(9, 14, 4.5, 6, '#f2e6d0'); ell(15.5, 13, 4.5, 6, '#fbf4e6'); break;
    case 'wool':
      circle(12, 13, 8, '#f4f1e8'); c.strokeStyle = '#c9c4b8'; c.lineWidth = 1;
      for (const r2 of [3, 5.5]) { c.beginPath(); c.arc(12, 13, r2, 0.3, 4.5); c.stroke(); } break;
    case 'cattle':
      ell(12, 13, 8, 7, '#f2f2f2'); ell(9, 11, 2.5, 2, '#2b2b33'); ell(15, 16, 2, 1.6, '#2b2b33');
      ell(12, 18, 4, 2.5, '#f0a0b0'); shape([[4, 7], [7, 5], [7, 9]], '#d9c3a0'); shape([[20, 7], [17, 5], [17, 9]], '#d9c3a0'); break;
    case 'poultry':
      ell(12, 14, 7, 6, '#f6f6f2'); circle(16, 8, 3.5, '#f6f6f2'); shape([[18, 5], [20, 7], [17, 6]], '#d94141');
      shape([[19, 8], [22, 9], [19, 10]], '#e8a33a'); rect(10, 19, 1, 3, '#e8a33a'); rect(14, 19, 1, 3, '#e8a33a'); break;
    case 'pigs':
      circle(12, 13, 8, '#f0a0b0'); ell(12, 15, 3.5, 2.5, '#e8899a'); circle(11, 15, 0.8, '#a05060'); circle(13, 15, 0.8, '#a05060');
      shape([[5, 6], [8, 4], [9, 8]], '#e8899a'); shape([[19, 6], [16, 4], [15, 8]], '#e8899a'); break;
    case 'cheese':
      shape([[3, 16], [19, 9], [21, 18], [5, 21]], '#f2d14a'); shape([[3, 16], [19, 9], [17, 7]], '#f8e27a');
      circle(10, 17, 1.5, '#d9a62a'); circle(16, 16, 1.2, '#d9a62a'); break;
    case 'butter':
      rect(4, 9, 16, 10, '#f8e8a0'); rect(4, 9, 16, 3, '#fff4c8'); rect(4, 15, 16, 4, '#3f6fd9'); break;
    case 'yogurt':
      shape([[6, 7], [18, 7], [16, 21], [8, 21]], '#f6f6f6'); rect(6, 5, 12, 3, '#e8889a'); rect(8, 12, 8, 4, '#e8889a'); break;
    case 'freshMeat':
      ell(12, 13, 9, 6.5, '#c83232', -0.3); ell(12, 13, 6, 4, '#e05050', -0.3); ell(8, 15, 2.5, 2, '#f4e4d4'); break;
    case 'sausages':
      for (const [x, y] of [[8, 9], [14, 12], [9, 16]]) { ell(x, y, 5.5, 2.5, '#b05a3a', 0.4); ell(x - 1, y - 1, 3, 1, '#d07a5a', 0.4); } break;
    case 'ham':
      shape([[5, 8], [17, 5], [21, 13], [12, 21], [5, 16]], '#e8899a'); shape([[14, 7], [17, 5], [21, 13], [18, 14]], '#f4e4d4');
      rect(17, 16, 5, 2, '#f4e4d4'); break;
    case 'grapes':
      rect(11.5, 2, 1.5, 4, '#6b4a2a'); shape([[13, 4], [19, 2], [17, 7]], '#5fae3e');
      for (const [x, y] of [[8, 8], [12, 8], [16, 8], [10, 12], [14, 12], [12, 16], [8.5, 12.5], [15.5, 12.5], [12, 20]]) { circle(x, y, 2.6, '#5a2a6a'); circle(x - 0.8, y - 0.8, 0.9, '#a77ac0'); } break;
    case 'wine':
      rect(9.5, 2, 5, 5, '#2f4a2a'); rect(10, 1, 4, 2, '#8a2a3a');
      shape([[9.5, 7], [14.5, 7], [17, 10], [17, 22], [7, 22], [7, 10]], '#2f4a2a'); rect(8.5, 13, 7, 6, '#f2ead6'); rect(9.5, 14.5, 5, 1.2, '#8a2a3a'); rect(9.5, 16.8, 3.5, 0.8, '#8a2a3a');
      rect(8, 10, 1.2, 10, 'rgba(255,255,255,0.25)'); break;
    case 'grapeJuice':
      shape([[6, 6], [12, 3], [18, 6], [18, 22], [6, 22]], '#f2f0ea'); shape([[6, 6], [12, 3], [18, 6], [12, 9]], '#dcd8ce');
      rect(7, 11, 10, 8, '#7a3a9a'); for (const [x, y] of [[10, 14], [13, 14], [11.5, 16.5]]) circle(x, y, 1.5, '#c99adf'); rect(14, 1, 1.2, 4, '#e84a3c'); break;
    case 'fish':
      shape([[3, 12], [8, 7], [15, 7], [19, 11], [23, 7], [22, 12], [23, 17], [19, 13], [15, 17], [8, 17]], '#6f8ea8');
      shape([[8, 12], [15, 10], [19, 12], [15, 14]], '#a9c2d4'); circle(7, 11, 1.2, '#1e2a36'); shape([[10, 7], [13, 4], [15, 7]], '#56758f'); break;
    case 'cannedFish':
      ell(12, 6, 9, 3, '#c9cfd5'); rect(3, 6, 18, 12, '#c9453a'); ell(12, 18, 9, 3, '#a33a30');
      ell(12, 6, 9, 3, '#dfe4e8'); ell(12, 6, 6.5, 2, '#b8c0c8');
      shape([[6, 12], [9, 9.5], [14, 9.5], [16, 11.5], [18, 9.5], [18, 14.5], [16, 12.5], [14, 14.5], [9, 14.5]], '#f2f5f8'); break;
    case 'fishFillets':
      rect(3, 9, 18, 11, '#e8eef2'); rect(3, 9, 18, 2, '#9fd3e8');
      for (const [x, y] of [[8, 14.5], [15, 15]]) { ell(x, y, 4.2, 2.3, '#f0a58a', 0.25); ell(x - 0.6, y - 0.6, 2.4, 1, '#f8c8b0', 0.25); } break;
    case 'packedMeat':
      rect(3, 8, 18, 12, '#f2f5f8'); rect(5, 10, 14, 8, '#d94141'); ell(12, 14, 4, 2.5, '#e86a6a'); rect(3, 8, 18, 2, '#9fd3e8'); break;
    case 'cakes':
      shape([[4, 12], [20, 12], [20, 20], [4, 20]], '#f5d0d8'); rect(4, 15, 16, 2, '#e8889a');
      shape([[4, 12], [20, 12], [17, 8], [7, 8]], '#fff4f6'); circle(12, 7, 2.2, '#d94141'); break;
  }
}

// ---------- Descrizioni (nel sottomenu, prima di scegliere) ----------
// Testo scritto a mano + la catena di montaggio presa dai dati: ricette, cosa produce, cosa vende, dove manda
function goodList(m) { return Object.entries(m).map(([g, n]) => (n > 1 ? n + ' ' : '') + GOODS[g].name.toLowerCase()).join(' + '); }
function chainLines(id) {
  const out = [];
  if (RECIPES[id]) out.push(...RECIPES[id].map(r => goodList(r.in) + ' → ' + GOODS[r.out].name.toLowerCase()));
  if (NATURE[id]) out.push(TR('Produce: {list} (ogni {n} s)', { list: goodList(NATURE[id].out), n: NATURE[id].every }));
  if (id === 'livestock') for (const A of Object.values(LIVESTOCK)) out.push(A.animal + ': ' + TR('{list} (ogni {n} s)', { list: goodList(A.out), n: A.every }));
  if (POWER[id]) out.push(TR('Energia: {n}', { n: POWER[id].out }) + (POWER[id].perLevel ? ' ' + TR('(+{a} per livello di quota, fino a {b})', { a: POWER[id].perLevel, b: POWER[id].max }) : '') +
    (POWER[id].fuel ? ', ' + TR('brucia 1 {g} ogni {n} s', { g: GOODS[POWER[id].fuel].name.toLowerCase(), n: POWER[id].burn }) : ''));
  if (COUNTER[id]) out.push(TR('Vende al banco: {list} (abitanti entro {r} tile)', { list: Object.keys(GOODS).filter(g => GOODS[g].cat === COUNTER[id].cat).map(g => GOODS[g].name.toLowerCase()).join(', '), r: COUNTER[id].radius }));
  if (SHOPS[id]) out.push(TR('Vende:') + ' ' + Object.keys(GOODS).filter(g => shopSells(id, g)).map(g => GOODS[g].name.toLowerCase()).join(', '));
  if (DEST_KINDS[id]) out.push(TR('Manda la merce a:') + ' ' + DEST_KINDS[id].map(k => BUILDINGS[k].name.toLowerCase()).join(', '));
  if (JOBS[id]) out.push(TR('Lavoratori: {n} (posti fino a {m})', { n: JOBS[id], m: Math.round(JOBS[id] * JOB_EXTRA) }));
  if (typeof EDU_WORK !== 'undefined' && EDU_WORK[id]) out.push(TR(OFFICE_EDU_TEXT[EDU_WORK[id]]));   // istituto di ricerca (healthedu.js)
  if (typeof OFFICE !== 'undefined' && OFFICE[id]) out.push(TR(OFFICE_EDU_TEXT[OFFICE[id].edu]), TR('Le aziende pagano {m} al minuto per ogni lavoratore.', { m: money(OFFICE[id].rate) }));   // uffici (offices.js)
  return out;
}
function showToolDesc(id) {
  const box = document.getElementById('subdesc');
  if (!box) return;
  box.textContent = '';
  const t = document.createElement('b');
  t.textContent = TOOL_INFO[id].label + (TOOL_INFO[id].cost ? ' - ' + TOOL_INFO[id].cost + ' €' : '');
  const d = document.createElement('div');
  d.textContent = TOOL_INFO[id].desc || '';
  box.append(t, d);
  for (const l of chainLines(id)) { const li = document.createElement('div'); li.className = 'chain'; li.textContent = l; box.appendChild(li); }
}

// ---------- Icone: disegnate con le stesse funzioni del gioco ----------
// Icone pigre (20/12, ottimizzazione dell'avvio): disegnare tutte le icone all'avvio costava 1,9 s (sul telefono 6-8 s
// prima di vedere il menu). All'avvio buildIcons gira con ICON_LAZY: makeIcon tiene solo la funzione di disegno, poi
// iconsLazyFinish trasforma ogni voce di ICONS in un "getter" che la disegna la prima volta che serve (sottomenu,
// pannello, manuale...). Intanto iconsWarm le disegna una alla volta nei momenti liberi, così sono già pronte.
let ICON_LAZY = false;
const ICON_TODO = [];   // chiavi ancora da disegnare, nell'ordine in cui conviene farle
function iconLazyDefine(k, draw) {
  Object.defineProperty(ICONS, k, { configurable: true, enumerable: true,
    get() { const v = makeIcon(draw); Object.defineProperty(ICONS, k, { value: v, writable: true, configurable: true, enumerable: true }); return v; },
    set(v) { Object.defineProperty(ICONS, k, { value: v, writable: true, configurable: true, enumerable: true }); } });
}
function iconIsLazy(k) { const d = Object.getOwnPropertyDescriptor(ICONS, k); return !!(d && d.get); }
function iconsLazyFinish() {
  for (const k of Object.keys(ICONS)) { const v = ICONS[k]; if (v && v.lazyIcon) { iconLazyDefine(k, v.lazyIcon); ICON_TODO.push(k); } }
  // prima le icone della barra (primo strumento di ogni gruppo e quelli che si vedono nei sottomenu)
  const first = new Set(); for (const g of TOOL_GROUPS) for (const t of g.tools) first.add(t);
  ICON_TODO.sort((a, b) => first.has(b) - first.has(a));
}
// una alla volta nei momenti liberi (requestIdleCallback; su Safari un timer)
function iconsWarm() {
  const step = deadline => {
    const t0 = performance.now();
    while (ICON_TODO.length && (deadline ? deadline.timeRemaining() > 6 : performance.now() - t0 < 8)) {
      const k = ICON_TODO.shift(); if (iconIsLazy(k)) void ICONS[k];
      if (!deadline) break;
    }
    if (ICON_TODO.length) later();
  };
  const later = () => window.requestIdleCallback ? requestIdleCallback(step, { timeout: 1500 }) : setTimeout(() => step(null), 60);
  setTimeout(later, 1200);
}
function makeIcon(draw) {
  if (ICON_LAZY) return { lazyIcon: draw };
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 48;
  const c = cv.getContext('2d');
  draw(c);
  return cv.toDataURL();
}

// un tile visto da vicino: scala s, centrato in basso
function tileIcon(drawTop, scale) {
  return makeIcon(c => {
    const s = scale || 1.4;   // la casa usa una scala più piccola: con 1.4 il tetto usciva in alto ed era tagliato
    c.setTransform(s, 0, 0, s, 32, 46 - (TH + 4) * s);
    const P = (u, v) => iso(0, 0, u, v, 0);
    const W = P(0, 1), S = P(1, 1), E = P(1, 0), down = p => [p[0], p[1] + 4];
    poly(c, [W, S, down(S), down(W)], COLORS[T.GRASS][1]);   // pareti del blocchetto
    poly(c, [S, E, down(E), down(S)], COLORS[T.GRASS][2]);
    drawTop(c, P);
  });
}

function bigIcon(drawBuilding, ground, n = 2, m = n) {   // n = lato in tile (3 per l'università), m = l'altro lato (rettangolari)
  return makeIcon(c => {
    const k = Math.max(n, m), s = 0.85 * 2 / k;
    c.setTransform(s, 0, 0, s, 32 - (n - m) * TW * s / 4, 46 - (n + m) / 2 * TH * s);
    for (let u = 0; u < n; u++) for (let v = 0; v < m; v++) {
      const P = (a, b) => iso(0, 0, u + a, v + b, 0);
      poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], ground);
    }
    drawBuilding(c);
  });
}

function buildIcons() {
  for (const g of Object.keys(GOODS)) {
    // a 3 volte la grandezza (09/12: a 24 px erano sgranate), dentro un SVG di 24x24 così le immagini restano
    // della stessa grandezza dappertutto ma nitide
    const cv = document.createElement('canvas');
    cv.width = 72; cv.height = 72;
    const gc = cv.getContext('2d'); gc.scale(3, 3);
    drawGoodIcon(gc, g);
    GOOD_ICONS[g] = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="24" height="24" viewBox="0 0 24 24"><image width="24" height="24" xlink:href="${cv.toDataURL()}" href="${cv.toDataURL()}"/></svg>`);
  }
  const diamond = (c, P, color) => poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], color);
  const straight = [false, true, false, true];
  ICONS.road = tileIcon((c, P) => { diamond(c, P, ROAD_COLOR); drawRoad(c, P, straight, 3, 7, true); });
  ICONS.oneway = tileIcon((c, P) => { diamond(c, P, ROAD_COLOR); drawOneway(c, P, straight, 1, 3, 7, true); });
  ICONS.highway = tileIcon((c, P) => { diamond(c, P, HW_COLORS[0]); drawHighway(c, P, straight, 3, 7, true); });
  // viale e autostrada a carreggiate: 2x2 tile, così si vedono le due carreggiate (richiesta dell'utente: prima se ne vedeva una sola)
  const pairIcon = (path, col) => makeIcon(c => {
    const s = 0.85;   // l'icona è 64x48
    c.setTransform(s, 0, 0, s, 32, 43 - 2 * TH * s);
    const down = p => [p[0], p[1] + 4];
    const Q = (u, v) => iso(0, 0, u, v, 0);
    poly(c, [Q(0, 2), Q(2, 2), down(Q(2, 2)), down(Q(0, 2))], COLORS[T.GRASS][1]);   // pareti del blocchetto
    poly(c, [Q(2, 2), Q(2, 0), down(Q(2, 0)), down(Q(2, 2))], COLORS[T.GRASS][2]);
    for (const [y, dir] of [[0, 3], [1, 1]]) for (let x = 0; x < 2; x++) {
      const P = (u, v) => iso(x, y, u, v, 0);
      diamond(c, P, col);
      drawPairRoad(c, P, straight, { path, dir }, 3 + x, 7 + y, true, true);
    }
  });
  ICONS.avenue = pairIcon('avenue', ROAD_COLOR);
  ICONS.motorway = pairIcon('motorway', HW_COLORS[0]);
  ICONS.bridge = tileIcon((c, P) => {
    diamond(c, P, COLORS[T.WATER][0]);
    const fake = { d: 1, e: [0.6, 0.6] };
    drawBridgeSpan(c, 0, 0, fake, 1);
  });
  ICONS.hwBridge = tileIcon((c, P) => {
    diamond(c, P, COLORS[T.WATER][0]);
    drawBridgeSpan(c, 0, 0, { d: 1, e: [0.6, 0.6], path: 'highway' }, 1);
  });
  // tunnel: collina rocciosa nella metà dietro, bocca ad arco sul fianco davanti, strada (o binario) che ci entra
  const tunnelIcon = rail => tileIcon((c, P) => {
    diamond(c, P, COLORS[T.GRASS][0]);
    const V = 0.5, H = 15;                                   // fianco della collina (v = V), alta H pixel
    const R = (u, v) => iso(0, 0, u, v, 0);
    poly(c, [R(0.3, V), R(0.7, V), R(0.7, 1), R(0.3, 1)], rail ? BALLAST : ROAD_COLOR);           // strada davanti alla bocca
    if (rail) { for (const v of [0.6, 0.75, 0.9]) line(c, R(0.34, v), R(0.66, v), SLEEPER); for (const u of [0.42, 0.58]) line(c, R(u, V), R(u, 1), STEEL); }
    else line(c, R(0.5, V + 0.08), R(0.5, 0.95), LANE_COLOR);
    box(c, 0, 0, 0, 0, 0, 1, V, H, { l: COLORS[T.ROCK][1], r: COLORS[T.ROCK][2], t: COLORS[T.GRASS][0] });
    const at = (u, z) => iso(0, 0, u, V, z / STEP);           // punto sul fianco: u lungo il fianco, z in pixel
    const arch = (u0, u1, zs, zt) => {
      const pts = [at(u0, 0)];
      for (let k = 0; k <= 10; k++) { const u = u0 + (u1 - u0) * k / 10; pts.push(at(u, zs + (zt - zs) * Math.sin(Math.PI * k / 10))); }
      pts.push(at(u1, 0));
      return pts;
    };
    poly(c, arch(0.22, 0.78, 7, 12), '#c9c4ba');              // cornice di pietra
    poly(c, arch(0.3, 0.7, 5.5, 9.5), '#16161c');             // galleria buia
    for (const [u, v] of [[0.15, 0.15], [0.7, 0.25]]) {       // due cespugli sulla collina
      const [x, y] = iso(0, 0, u, v, H / STEP);
      c.fillStyle = '#3f8f3a'; c.beginPath(); c.arc(x, y - 1.5, 2.2, 0, Math.PI * 2); c.fill();
    }
  });
  ICONS.tunnel = tunnelIcon(false);
  // Icone degli svincoli nello stile di quella dell'uscita (12/12, l'utente: "mi piace quella dell'uscita, gli altri
  // non vanno bene"): poche cose grandi e pulite. Anello = goccia con la punta verso l'incrocio (stessa rampa grigia
  // con la riga bianca dell'uscita); autostrada a terra lungo u, l'altra sopra sul cavalcavia (fianco e ombra).
  const ixTear = (c, R, cx, cy, r, tx, ty, w) => {   // goccia: cerchio di centro (cx, cy) con la punta in (tx, ty)
    const dx = tx - cx, dy = ty - cy, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx), al = Math.acos(Math.min(1, r / d));
    const pts = [[tx, ty]];
    for (let k = 0; k <= 40; k++) { const a = th + al + k / 40 * (2 * Math.PI - 2 * al); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    pts.push([tx, ty]);
    const sp = pts.map(p => R(p[0], p[1]));
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = w + 1.4; c.beginPath(); for (const p of sp) c.lineTo(p[0], p[1] + 0.6); c.stroke();
    c.strokeStyle = HW_COLORS[0]; c.lineWidth = w; c.beginPath(); for (const p of sp) c.lineTo(...p); c.stroke();
    c.strokeStyle = '#e9e9e2'; c.lineWidth = 0.6; c.beginPath(); for (const p of sp.slice(1, -1)) c.lineTo(...p); c.stroke();
    c.lineCap = 'butt';
  };
  const ixCross = (c, R, a0, a1) => {   // autostrada lungo u (v a0..a1) e quella di traverso lungo v (u a0..a1) che le passa sopra
    poly(c, [R(0, a0), R(1, a0), R(1, a1), R(0, a1)], HW_COLORS[0]);
    aline(c, R(0.04, (a0 + a1) / 2), R(0.96, (a0 + a1) / 2), '#d8d8d0', 1, 0.7);
    const up = 0.9, Q = (u, v) => { const p = R(u, v); return [p[0], p[1] - up]; };
    poly(c, [R(a1, a0), R(a1, a1), [R(a1, a1)[0] + 1.2, R(a1, a1)[1] + 0.6], [R(a1, a0)[0] + 1.2, R(a1, a0)[1] + 0.6]], 'rgba(0,0,0,0.35)');   // ombra del cavalcavia
    poly(c, [Q(a0, 0), Q(a1, 0), Q(a1, 1), Q(a0, 1)], HW_COLORS[0]);
    aline(c, Q(a1, a0 - 0.03), Q(a1, a1 + 0.03), '#c9ced4', 1, 0.6);   // parapetti sul cavalcavia
    aline(c, Q(a0, a0 - 0.03), Q(a0, a1 + 0.03), '#c9ced4', 1, 0.6);
    aline(c, Q((a0 + a1) / 2, 0.04), Q((a0 + a1) / 2, 0.96), '#d8d8d0', 1, 0.7);
  };
  // svincolo a quadrifoglio: le due autostrade che si incrociano e quattro gocce, una per angolo
  ICONS.clover = tileIcon((c, P) => {
    diamond(c, P, COLORS[T.GRASS][0]);
    const R = (u, v) => iso(0, 0, u, v, 0), a0 = 0.41, a1 = 0.59, r = 0.115, o = 0.27;
    ixTear(c, R, 0.5 - o, 0.5 - o, r, a0, a0, 2.4);                 // dietro
    ixTear(c, R, 0.5 + o, 0.5 - o, r, a1, a0, 2.4);                 // a destra
    ixTear(c, R, 0.5 - o, 0.5 + o, r, a0, a1, 2.4);                 // a sinistra
    ixTear(c, R, 0.5 + o, 0.5 + o, r, a1, a1, 2.4);                 // davanti
    ixCross(c, R, a0, a1);
  });
  // anello dello svincolo: l'incrocio nell'angolo dietro e una goccia grande davanti
  ICONS.cloverLoop = tileIcon((c, P) => {
    diamond(c, P, COLORS[T.GRASS][0]);
    const R = (u, v) => iso(0, 0, u, v, 0), a0 = 0.12, a1 = 0.36;
    ixTear(c, R, 0.68, 0.68, 0.21, a1, a1, 3.4);
    ixCross(c, R, a0, a1);
  });
  // uscita: autostrada dritta e una rampa che si stacca a destra e curva via
  ICONS.mwRamp = tileIcon((c, P) => {
    diamond(c, P, COLORS[T.GRASS][0]);
    const R = (u, v) => iso(0, 0, u, v, 0);
    poly(c, [R(0, 0.12), R(1, 0.12), R(1, 0.44), R(0, 0.44)], HW_COLORS[0]);
    line(c, R(0.04, 0.28), R(0.96, 0.28), '#d8d8d0');
    const pts = [];
    for (let k = 0; k <= 30; k++) { const t = k / 30, u = 0.12 + 0.55 * t, v = 0.38 + 0.6 * t * t; pts.push(R(u, v)); }
    c.strokeStyle = HW_COLORS[0]; c.lineWidth = 3.4; c.beginPath(); for (const p of pts) c.lineTo(...p); c.stroke();
    c.strokeStyle = '#e9e9e2'; c.lineWidth = 0.6; c.beginPath(); for (const p of pts) c.lineTo(...p); c.stroke();
  });
  // curva: la strada continua dritta dalla fine e poi gira (ramps.js)
  ICONS.roadCurve = tileIcon((c, P) => {
    diamond(c, P, COLORS[T.GRASS][0]);
    const R = (u, v) => iso(0, 0, u, v, 0), pts = [];
    for (let k = 0; k <= 10; k++) pts.push(R(0.02 + 0.3 * k / 10, 0.3));
    for (let k = 1; k <= 24; k++) { const a = Math.PI / 2 * k / 24; pts.push(R(0.32 + 0.42 * Math.sin(a), 0.72 - 0.42 * Math.cos(a))); }
    for (let k = 1; k <= 6; k++) pts.push(R(0.74, 0.72 + 0.26 * k / 6));
    const st = (col, w, dash) => { c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); for (const p of pts) c.lineTo(...p); c.stroke(); c.setLineDash([]); };
    st(SIDEWALK, 5.2); st(ROAD_COLOR, 3.6); st('#e8c84a', 0.6, [1.6, 1.4]);
  });
  ICONS.railTunnel = tunnelIcon(true);
  ICONS.dirt = tileIcon((c, P) => { diamond(c, P, DIRT_COLORS[0]); drawDirt(c, P, straight, 3, 7, true); });
  ICONS.footpath = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawFootTile(c, P, straight, 3, 6, true); drawPed(c, { kind: 'ped', pos: { mx: 0.55, my: 0.5, h: 0 }, pts: [[0.3, 0.5, 0], [0.7, 0.5, 0]], seg: 0, s: 0.2, step: 1.2, shirt: '#e0453a', pants: '#3a4a6a', skin: '#e8b58a', hair: '#4a3222' }); });   // via pedonale (footpath.js)
  ICONS.culdesac = tileIcon((c, P) => { const lk = [false, false, false, true]; diamond(c, P, ROAD_COLOR); drawRoad(c, P, lk, 3, 7, true); drawCulDeSac(c, P, lk, 3, 7, true); });   // piazzola di fine strada
  ICONS.rail = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawRail(c, P, straight); });
  ICONS.railEl = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawRail(c, P, straight); drawWires(c, P, straight, 0, 0, true); }, 1.1);
  ICONS.tram = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawTramTile(c, P, straight, 0, 0, true); }, 1.1);
  ICONS.tramStop = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawTramStop(c, 0, 0, 0, 0); }, 1.1);
  ICONS.trainStation = makeIcon(c => {   // 4x2: stazione con il binario davanti
    const s = 0.52; c.setTransform(s, 0, 0, s, 32 + 6, 50 - 3 * TH * s);
    for (let u = 0; u < 4; u++) for (let v = 0; v < 3; v++) { const P = (a, b) => iso(0, 0, u + a, v + b, 0); poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], v < 2 ? '#b9b2a2' : COLORS[T.GRASS][0]); }
    for (let u = 0; u < 4; u++) drawRail(c, (a, b) => iso(0, 0, u + a, 2 + b, 0), straight);
    drawTrainStation(c, 0, 0, 0, 0);
  });
  ICONS.trainDepot = bigIcon(c => drawTrainDepot(c, 0, 0, 0, 0, ['steam']), '#9a9488', 3);
  ICONS.airport = makeIcon(c => {   // 10x7: più grande di bigIcon (lì restava piccolissimo), solo il prato dell'aeroporto
    const k = 0.225; c.setTransform(k, 0, 0, k, 32 - (5 - 3.5) * TW / 2 * k, 31 - (5 + 3.5) * TH / 2 * k + 6);
    drawAirport(c, 0, 0, 0, 0, { planes: [{ id: 'i1', num: 1, type: 'pax', stand: 1 }, { id: 'i2', num: 2, type: 'cargo', stand: 3 }] });
  });
  ICONS.field = tileIcon((c, P) => { diamond(c, P, SOIL); drawField(c, P, 'wheat', 3); });
  ICONS.house = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawHouse(c, 0, 0, 0, 0, 0); }, 1.15);
  ICONS.apartments = bigIcon(c => drawCondo(c, 0, 0, 0, 0, 0), '#5ead49');
  ICONS.houseTown = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); townHouse1(c, 0, 0, 0, 0); }, 1.15);
  ICONS.houseMid = bigIcon(c => drawMidHouse(c, 0, 0, 0, 0, 0), '#72c05c');
  ICONS.shopHouse = makeIcon(c => { c.setTransform(0.82, 0, 0, 0.82, 32, 46 - 16 * 0.82); const P = (a, b) => iso(0, 0, a, b, 0); poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], '#cfc8ba'); drawShopHouse(c, 0, 0, 0, 0, 0, 0); });
  ICONS.shopCorner = bigIcon(c => drawShopCorner(c, 0, 0, 0, 0, 4), '#cfc8ba');
  ICONS.condoPop = bigIcon(c => drawCondo3(c, 0, 0, 0, 0, 'condoPop', 0), '#7fb85a', 3);
  ICONS.condoLux = bigIcon(c => drawCondo3(c, 0, 0, 0, 0, 'condoLux', 0), '#e2ded5', 3);
  ICONS.farm = bigIcon(c => drawFarm(c, 0, 0, 0, 0), GROUND.farm);
  ICONS.warehouse = bigIcon(c => drawWarehouse(c, 0, 0, 0, 0), GROUND.warehouse);
  ICONS.factory = bigIcon(c => drawFactory(c, 0, 0, 0, 0), GROUND.factory);
  ICONS.supermarket = bigIcon(c => drawSupermarket(c, 0, 0, 0, 0), GROUND.supermarket);
  ICONS.hypermarket = bigIcon(c => drawHypermarket(c, 0, 0, 0, 0), GROUND.hypermarket, 4, 3);
  ICONS.dairy = bigIcon(c => drawDairy(c, 0, 0, 0, 0), GROUND.dairy);
  ICONS.slaughterhouse = bigIcon(c => drawSlaughterhouse(c, 0, 0, 0, 0), GROUND.slaughterhouse);
  ICONS.livestock = bigIcon(c => drawLivestock(c, 0, 0, 0, 0, 'cowFarm'), GROUND.cowFarm);
  ICONS.forestry = bigIcon(c => drawForestry(c, 0, 0, 0, 0), GROUND.forestry);
  ICONS.sawmill = bigIcon(c => drawSawmill(c, 0, 0, 0, 0), GROUND.sawmill);
  ICONS.furnitureFactory = bigIcon(c => drawFurnitureFactory(c, 0, 0, 0, 0), GROUND.furnitureFactory);
  ICONS.furnitureStore = bigIcon(c => drawFurnitureStore(c, 0, 0, 0, 0), GROUND.furnitureStore);
  ICONS.goodsWarehouse = bigIcon(c => drawWarehouse(c, 0, 0, 0, 0, true), GROUND.goodsWarehouse);
  ICONS.exportHub = bigIcon(c => drawExportHub(c, 0, 0, 0, 0), '#8b8e94', 3, 2);   // orders.js
  ICONS.textileMill = bigIcon(c => drawTextileMill(c, 0, 0, 0, 0), GROUND.textileMill);
  ICONS.clothingFactory = bigIcon(c => drawClothingFactory(c, 0, 0, 0, 0), GROUND.clothingFactory);
  ICONS.clothingStore = bigIcon(c => drawClothingStore(c, 0, 0, 0, 0), GROUND.clothingStore);
  ICONS.charcoalKiln = tileIcon((c, P) => { diamond(c, P, GROUND.charcoalKiln); drawCharcoalKiln(c, 0, 0, 0, 0); });
  ICONS.oilWell = tileIcon((c, P) => { diamond(c, P, GROUND.oilWell); drawOilWell(c, 0, 0, 0, 0); });
  ICONS.gasStation = tileIcon((c, P) => { diamond(c, P, GROUND.gasStation); drawGasStation(c, 0, 0, 0, 0); });
  ICONS.coalPlant = bigIcon(c => drawCoalPlant(c, 0, 0, 0, 0), GROUND.coalPlant, 3);
  ICONS.pylon = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawPylon(c, 0, 0, 0, true); }, 0.85);
  ICONS.pole = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawPole(c, 0, 0, 0, true); }, 0.7);
  ICONS.waterWell = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawWaterWell(c, 0, 0, 0, 0); }, 1.1);
  ICONS.sewage = bigIcon(c => drawSewage(c, 0, 0, 0, 0, 1), '#9a9a92');
  ICONS.pipe = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); const m = P(0.5, 0.5); c.strokeStyle = '#4faaff'; c.lineWidth = 3; c.beginPath(); c.moveTo(...P(0, 0.5)); c.lineTo(...P(1, 0.5)); c.stroke(); c.fillStyle = '#4faaff'; c.beginPath(); c.arc(m[0], m[1], 2.5, 0, Math.PI * 2); c.fill(); });
  ICONS.busStop = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawBusStop(c, 0, 0, 0, 0); }, 1.1);
  ICONS.waterPlant = bigIcon(c => drawWaterPlant(c, 0, 0, 0, 0), '#9a9a92');
  ICONS.taxiDepot = bigIcon(c => drawTaxiDepot(c, 0, 0, 0, 0), '#73777e');
  ICONS.roadDepot = bigIcon(c => drawRoadDepot(c, 0, 0, 0, 0), '#6d7178');   // roadcare.js
  ICONS.ferryTerminal = bigIcon(c => drawFerryTerminal(c, 0, 0, 0, 0), '#d8d2c4', 3, 2);
  ICONS.metroStation = bigIcon(c => drawMetroStation2(c, 0, 0, 0, 0), COLORS[T.GRASS][0], 2, 1);
  ICONS.metroDepot = bigIcon(c => drawMetroDepot(c, 0, 0, 0, 0), '#bdb9b0', 2);
  ICONS.metroTunnel = tileIcon((c, P) => {   // galleria: la terra tagliata con la galleria e i binari, la M rossa
    diamond(c, P, '#8a6a4a');
    const L = (a, b, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(...P(...a)); c.lineTo(...P(...b)); c.stroke(); };
    L([0.08, 0.5], [0.92, 0.5], '#15161a', 9); L([0.08, 0.5], [0.92, 0.5], '#625e58', 6.5);
    for (const o of [-0.07, 0.07]) L([0.1, 0.5 + o], [0.9, 0.5 + o], '#c9ced3', 0.8);
    const m = P(0.5, 0.5); c.fillStyle = '#d42a2a'; c.fillRect(m[0] - 5, m[1] - 15, 10, 10); c.fillStyle = '#fff'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('M', m[0], m[1] - 9.6);
  }, 1.3);
  ICONS.busDepot = bigIcon(c => drawBusDepotBig(c, 0, 0, 0, 0), '#62666d', 4);
  ICONS.townHall = bigIcon(c => drawTownHall(c, 0, 0, 0, 0), '#b8b4a8');
  ICONS.police = bigIcon(c => drawPolice(c, 0, 0, 0, 0), '#8f939a');
  ICONS.fireStation = bigIcon(c => drawFireStationBig(c, 0, 0, 0, 0), '#8d8f94', 3);
  const icon1 = (fn, g) => makeIcon(c => { c.setTransform(1.1, 0, 0, 1.1, 32, 46 - 16 * 1.1); const P = (a, b) => iso(0, 0, a, b, 0); poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], g); fn(c); });
  ICONS.policeSmall = icon1(c => drawPoliceSmall(c, 0, 0, 0, 0), '#8f939a');
  ICONS.fireSmall = icon1(c => drawFireSmall(c, 0, 0, 0, 0), '#8d8f94');
  ICONS.clinic = icon1(c => drawClinic(c, 0, 0, 0, 0), '#5ead49');
  ICONS.hospital = bigIcon(c => drawHospital(c, 0, 0, 0, 0), '#5ead49', 4);
  ICONS.cemetery = bigIcon(c => drawCemetery(c, 0, 0, 0, 0), '#5f9e4f', 4);
  ICONS.landfill = bigIcon(c => drawLandfill(c, 0, 0, 0, 0, 0.6), '#5fae4c', 4);
  ICONS.incinerator = bigIcon(c => drawIncinerator(c, 0, 0, 0, 0), '#5fae4c');
  ICONS.recycling = bigIcon(c => drawRecycling(c, 0, 0, 0, 0), '#5fae4c', 3);
  ICONS.school = bigIcon(c => drawSchool(c, 0, 0, 0, 0), '#e0b84a');
  ICONS.highSchool = bigIcon(c => drawHighSchool(c, 0, 0, 0, 0), '#8fa3b8');
  ICONS.garden = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawGarden(c, 0, 0, 0, 0); }, 1.1);
  ICONS.park = bigIcon(c => drawPark(c, 0, 0, 0, 0), '#5aa845');
  ICONS.parking = bigIcon(c => drawParking(c, 0, 0, 0, 0, null), '#5fae4c', 2, 1);
  ICONS.parkingMid = bigIcon(c => drawParkingMid(c, 0, 0, 0, 0, null), '#5fae4c', 4, 2);
  ICONS.parkingTower = bigIcon(c => drawParkingTower(c, 0, 0, 0, 0, null), '#5fae4c', 3);
  ICONS.pitch = bigIcon(c => drawPitch(c, 0, 0, 0, 0, 0, 6), '#5aa845', 3, 2);
  ICONS.bigPark = bigIcon(c => drawBigPark(c, 0, 0, 0, 0), '#5aa845', 3);
  ICONS.university = bigIcon(c => drawUniversity(c, 0, 0, 0, 0), '#6bb35a', 3);
  ICONS.crematorium = bigIcon(c => drawCrematorium(c, 0, 0, 0, 0, false), '#6bb35a');   // healthedu-bld.js
  ICONS.healthLab = bigIcon(c => drawHealthLab(c, 0, 0, 0, 0), '#cfcabd', 3, 2);
  ICONS.techUni = bigIcon(c => drawTechUni(c, 0, 0, 0, 0), '#cfcabd', 4, 3);
  ICONS.medUni = bigIcon(c => drawMedUni(c, 0, 0, 0, 0), '#6bb35a', 3);
  ICONS.radioMast = makeIcon(c => {   // telecom-bld.js: alta e stretta, più piccola del solito così si vede fino alla luce rossa
    const s = 0.6; c.setTransform(s, 0, 0, s, 32, 46 - (TH + 4) * s);
    const P = (u, v) => iso(0, 0, u, v, 0); diamond(c, P, COLORS[T.GRASS][0]); drawRadioMast(c, 0, 0, 0, 0, 1);
  });
  ICONS.telecomTower = makeIcon(c => {
    const s = 0.27; c.setTransform(s, 0, 0, s, 32, 47 - 2 * TH * s);
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { const P = (a, b) => iso(0, 0, u + a, v + b, 0); poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], '#cfcabd'); }
    drawTelecomTower(c, 0, 0, 0, 0, 1);
  });
  ICONS.serverFarm = bigIcon(c => drawServerFarm(c, 0, 0, 0, 0, 0), '#c9c6bd', 4, 3);
  ICONS.radioTelescope = bigIcon(c => drawRadioTelescope(c, 0, 0, 0, 0, 0), '#6bb35a', 3);   // research-bld.js
  ICONS.geoCenter = bigIcon(c => drawGeoCenter(c, 0, 0, 0, 0, 0), '#cfcabd', 3, 2);
  ICONS.collider = bigIcon(c => drawCollider(c, 0, 0, 0, 0, 0), '#6bb35a', 6);
  ICONS.substation = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawSubstation(c, 0, 0, 0, 0); }, 1.3);
  ICONS.hydroPlant = bigIcon(c => drawHydroPlant(c, 0, 0, 0, 0), '#aeaaa0', 3, 2);
  ICONS.geoPlant = bigIcon(c => drawGeoPlant(c, 0, 0, 0, 0), '#b3aea2');   // powergrid-bld.js
  ICONS.gasPlant = makeIcon(c => {   // più piccola: i camini sono alti
    const k = 0.5; c.setTransform(k, 0, 0, k, 32 - TW * k / 4, 47 - 2.5 * TH * k);
    poly(c, [iso(0, 0, 0, 0, 0), iso(0, 0, 3, 0, 0), iso(0, 0, 3, 2, 0), iso(0, 0, 0, 2, 0)], '#aba9a2');
    drawGasPlant(c, 0, 0, 0, 0);
  });
  ICONS.batteryBank = bigIcon(c => drawBatteryBank(c, 0, 0, 0, 0, 4), '#a9aca8', 2, 1);
  ICONS.nuclearPlant = makeIcon(c => { c.setTransform(0.31, 0, 0, 0.31, 32, 46 - 4 * TH * 0.31); poly(c, [iso(0, 0, 0, 0, 0), iso(0, 0, 4, 0, 0), iso(0, 0, 4, 4, 0), iso(0, 0, 0, 4, 0)], '#b0ada5'); drawNuclearPlant(c, 0, 0, 0, 0); });
  ICONS.solarPlant = bigIcon(c => drawSolarPlant(c, 0, 0, 0, 0), GROUND.solarPlant);
  ICONS.windPlant = makeIcon(c => {   // più piccola: le torri sono alte
    const s = 0.52;
    c.setTransform(s, 0, 0, s, 32, 47 - 2 * TH * s);
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const P = (a, b) => iso(0, 0, u + a, v + b, 0); poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], COLORS[T.GRASS][0]); }
    drawWindPlant(c, 0, 0, 0, 0);
  });
  ICONS.oilPlatform = bigIcon(c => drawOilPlatform(c, 0, 0, 0, 0), COLORS[T.WATER][0]);
  ICONS.port = bigIcon(c => drawPort(c, 0, 0, 0, 0), GROUND.port);
  ICONS.refinery = bigIcon(c => drawRefinery(c, 0, 0, 0, 0), GROUND.refinery);
  ICONS.fishery = bigIcon(c => drawFishery(c, 0, 0, 0, 0), GROUND.fishery);
  ICONS.cannery = bigIcon(c => drawCannery(c, 0, 0, 0, 0), GROUND.cannery);
  ICONS.winery = bigIcon(c => drawWinery(c, 0, 0, 0, 0), GROUND.winery);
  ICONS.mine = bigIcon(c => drawMine(c, 0, 0, 0, 0), GROUND.mine);
  ICONS.hotel = bigIcon(c => drawHotel(c, 0, 0, 0, 0), GROUND.hotel);
  ICONS.museum = bigIcon(c => drawMuseum(c, 0, 0, 0, 0), GROUND.museum);
  ICONS.cinema = bigIcon(c => drawCinema(c, 0, 0, 0, 0), GROUND.cinema);
  ICONS.theatre = bigIcon(c => drawTheatre(c, 0, 0, 0, 0), GROUND.theatre, 3);
  ICONS.library = bigIcon(c => drawLibrary(c, 0, 0, 0, 0), GROUND.library);
  ICONS.pool = bigIcon(c => drawPool(c, 0, 0, 0, 0, 6, 1), GROUND.pool, 3, 2);
  ICONS.stadium = bigIcon(c => drawStadium(c, 0, 0, 0, 0, false, 0), GROUND.stadium, 6);
  ICONS.stadiumPro = bigIcon(c => drawStadiumPro(c, 0, 0, 0, 0, false, 0), GROUND.stadiumPro, 10, 8);
  if (typeof apBuildIcons === 'function') apBuildIcons(bigIcon, tileIcon);   // parco divertimenti (amuse.js)
  ICONS.prison = bigIcon(c => drawPrison(c, 0, 0, 0, 0, 4), GROUND.prison, 5, 4);
  ICONS.court = bigIcon(c => drawCourt(c, 0, 0, 0, 0), GROUND.court, 3, 2);
  ICONS.postOffice = bigIcon(c => drawPostOffice(c, 0, 0, 0, 0), GROUND.postOffice, 2, 1);
  ICONS.pharmacy = bigIcon(c => drawPharmacy(c, 0, 0, 0, 0), '#d0ccc2', 1);
  ICONS.bank = bigIcon(c => drawBank(c, 0, 0, 0, 0), GROUND.bank, 2, 3);
  ICONS.mall = bigIcon(c => drawMall(c, 0, 0, 0, 0), GROUND.mall, 6, 4);
  ICONS.officeSmall = bigIcon(c => drawOfficeSmall(c, 0, 0, 0, 0), GROUND.officeSmall);
  ICONS.officeMid = bigIcon(c => drawOfficeMid(c, 0, 0, 0, 0), GROUND.officeMid, 3, 2);
  ICONS.officeTower = makeIcon(c => {   // il grattacielo è alto: più piccolo del solito, così si vede tutto fino alla guglia
    const s = 0.215;
    c.setTransform(s, 0, 0, s, 32, 47 - 3 * TH * s);
    for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) { const P = (a, b) => iso(0, 0, u + a, v + b, 0); poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], GROUND.officeTower); }
    drawOfficeTower(c, 0, 0, 0, 0);
  });
  ICONS.steelMill = bigIcon(c => drawSteelMill(c, 0, 0, 0, 0), GROUND.steelMill, 3);
  ICONS.carFactory = bigIcon(c => drawCarFactory(c, 0, 0, 0, 0), GROUND.carFactory, 3);
  ICONS.carDealer = bigIcon(c => drawCarDealer(c, 0, 0, 0, 0), GROUND.carDealer);
  ICONS.bakery = tileIcon((c, P) => { diamond(c, P, COLORS[T.GRASS][0]); drawBakery(c, 0, 0, 0, 0); });

  // terreno: blocchetto con freccia su, freccia giù, oppure piano
  const terrainIcon = (hgt, mark) => tileIcon((c, P) => {
    const up = p => [p[0], p[1] - hgt];
    const W = P(0, 1), S = P(1, 1), E = P(1, 0);
    poly(c, [W, S, up(S), up(W)], COLORS[T.GRASS][1]);
    poly(c, [S, E, up(E), up(S)], COLORS[T.GRASS][2]);
    poly(c, [up(P(0, 0)), up(E), up(S), up(W)], COLORS[T.GRASS][0]);
    const m = up(P(0.5, 0.5));
    c.strokeStyle = '#ffffff'; c.fillStyle = '#ffffff'; c.lineWidth = 1.6;
    if (mark === 'up' || mark === 'down') {
      const dir = mark === 'up' ? -1 : 1;
      c.beginPath(); c.moveTo(m[0], m[1] - 5 * dir); c.lineTo(m[0], m[1] + 3 * dir); c.stroke();
      c.beginPath(); c.moveTo(m[0], m[1] + 6 * dir); c.lineTo(m[0] - 3.5, m[1] + 2 * dir); c.lineTo(m[0] + 3.5, m[1] + 2 * dir); c.closePath(); c.fill();
    } else {
      for (const o of [-1.8, 1.8]) { c.beginPath(); c.moveTo(m[0] - 5, m[1] + o); c.lineTo(m[0] + 5, m[1] + o); c.stroke(); }
    }
  });
  ICONS.raise = terrainIcon(7, 'up');
  ICONS.lower = terrainIcon(0, 'down');
  ICONS.level = terrainIcon(3, 'flat');
  // pianta alberi: tre alberi sul prato con la piantina e il segno più (pollution.js)
  ICONS.plantTree = tileIcon((c, P) => {
    diamond(c, P, COLORS[T.GRASS][0]);
    const fine = FINE, det = DETAIL; FINE = true; DETAIL = true;
    for (const [sx, sy, hx, hy] of [[-4, -6, 3, 7], [-11, -1, 11, 4], [4, -1, 6, 2]]) drawTree(c, sx, sy, hx, hy);
    FINE = fine; DETAIL = det;
    const m = P(0.78, 0.82);
    c.fillStyle = '#1a1c2c'; c.beginPath(); c.arc(m[0], m[1] - 1, 4.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#7fe06a'; c.beginPath(); c.arc(m[0], m[1] - 1, 3.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.fillRect(m[0] - 2, m[1] - 1.5, 4, 1); c.fillRect(m[0] - 0.5, m[1] - 3, 1, 4);
  });

  // mano (per spostare la mappa)
  ICONS.hand = makeIcon(c => {
    const parts = [[19, 12, 5, 16], [25, 8, 5, 20], [31, 9, 5, 19], [37, 13, 5, 15], [19, 24, 23, 15], [13, 27, 8, 6]];
    c.fillStyle = '#6b3f22';
    for (const [x, y, w, h] of parts) c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = '#f1c27d';
    for (const [x, y, w, h] of parts) c.fillRect(x, y, w, h);
    c.fillStyle = '#d9a35f';
    c.fillRect(20, 35, 21, 3);
  });

  // ruspa (per demolire)
  ICONS.demolish = makeIcon(c => {
    c.fillStyle = '#3a3a3a'; c.fillRect(13, 31, 34, 9);          // cingoli
    c.fillStyle = '#8a8f96';
    for (const x of [16, 23, 30, 37, 43]) c.fillRect(x, 34, 3, 3);
    c.fillStyle = '#f2c230'; c.fillRect(17, 20, 28, 11);         // corpo
    c.fillStyle = '#c99a17'; c.fillRect(17, 28, 28, 3);
    c.fillStyle = '#f2c230'; c.fillRect(28, 9, 13, 11);          // cabina
    c.fillStyle = '#9fd3e8'; c.fillRect(30, 11, 9, 6);
    c.fillStyle = '#8a8f96'; c.fillRect(6, 19, 6, 19);           // lama
    c.fillStyle = '#6b7077'; c.fillRect(11, 24, 7, 3);
  });
  if (typeof buildGroupIcons === 'function') buildGroupIcons();   // icone dei pulsanti della barra (groupicons.js)
}

// ---------- Barra strumenti ----------
function toolLabel(id) {
  const i = TOOL_INFO[id];
  return i.cost ? i.label + ' - ' + money(i.cost) : i.label;
}

function groupOf(tool, prefer) {
  tool = TOOL_ALIAS[tool] || tool;
  const g = prefer && TOOL_GROUPS.find(gr => gr.id === prefer);
  return g && g.tools.includes(tool) ? g : TOOL_GROUPS.find(gr => gr.tools.includes(tool));
}

// Quando uno sprite finisce di caricarsi, rifà l'icona che lo usa
function onSpritesLoaded(name) {
  if (name !== 'house' || !ICONS.house) return;
  ICONS.house = tileIcon((c, P) => { poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], COLORS[T.GRASS][0]); drawHouse(c, 0, 0, 0, 0, 0); }, 1.15);
  const img = document.querySelector('#group-homes img');
  if (img && !(typeof GROUP_ICONS !== 'undefined' && GROUP_ICONS.homes)) img.src = ICONS.house;
}

// icona del pulsante di un gruppo: quella liscia di groupicons.js (fissa), altrimenti quella dello strumento
function groupIconOf(g) { return (typeof GROUP_ICONS !== 'undefined' && GROUP_ICONS[g.parent || g.id]) || ICONS[groupChoice[g.id] || g.tools[0]]; }
function buildToolbar() {
  ICON_LAZY = true;
  try { buildIcons(); } finally { ICON_LAZY = false; }
  iconsLazyFinish(); iconsWarm();
  const bar = document.getElementById('toolbar');
  const made = new Set();
  for (const g of TOOL_GROUPS) {
    groupChoice[g.id] = g.tools[0];
    const P = g.parent && TOOL_PARENTS[g.parent];
    if (P && made.has(g.parent)) continue;
    const label = P ? (P.short ? TR(P.short) : P.label) : g.label, key = P ? P.key : g.key, many = P || g.tools.length > 1;
    const b = document.createElement('button');
    b.className = 'tool';
    b.id = P ? 'group-' + g.parent : 'group-' + g.id;
    b.title = P ? (P.short ? P.label + '\n' : '') + sectionsOf(g.parent).map(s => s.label).join('\n') : g.tools.map(toolLabel).join('\n');
    b.innerHTML = '<span class="num">' + key + '</span><img alt=""><span class="lbl' + (label.length > 10 ? ' long' : '') + '">' + label + '</span>' +
      (many ? '<span class="more">▲</span>' : '');
    b.querySelector('img').src = groupIconOf(g);
    b.addEventListener('click', () => {
      b.blur();
      const gg = P ? TOOL_GROUPS.find(s => s.id === P.section) : g;   // per le industrie: l'ultima sezione aperta
      const open = document.getElementById('submenu').dataset.group;
      const id = firstFree(gg, groupChoice[gg.id]);
      if (id) setTool(id, gg.id);
      if (!id && gg.tools.length === 1) { openProgress(unlockFor(gg.tools[0]).id); return; }
      const isOpen = P ? sectionsOf(g.parent).some(s => s.id === open) : open === g.id;
      if (many && !isOpen) openSubmenu(gg); else closeSubmenu();
    });
    bar.appendChild(b);
    if (P) made.add(g.parent);
  }
  setTool('hand');
}

// Parole troppo lunghe per il pulsante del telefono (Radiotelescopio): un trattino morbido dopo il prefisso, così vanno a capo
// lì invece di uscire dal pulsante sopra quello accanto. Dove la parola ci sta non si vede niente.
function softLabel(s) {
  return String(s).replace(/(Radio)(?=[a-zà-ú]{8,})/g, '$1\u00AD')
    .replace(/(tele)(comuni)(ca[a-z]{5,})/g, '$1\u00AD$2\u00AD$3');   // telecomunicazioni / telecomunicaciones
}

function openSubmenu(g) {
  const sm = document.getElementById('submenu');
  sm.textContent = '';
  sm.dataset.group = g.id;
  if (g.parent) {   // schede delle sezioni (Agroalimentare, Legno, Tessile, Petrolio)
    TOOL_PARENTS[g.parent].section = g.id;
    const tabs = document.createElement('div');
    tabs.className = 'subtabs';
    for (const s of sectionsOf(g.parent)) {
      const t = document.createElement('button');
      t.className = 'subtab' + (s.id === g.id ? ' active' : '');
      t.dataset.section = s.id;
      const img = document.createElement('img'); img.src = ICONS[s.tools[0]]; img.alt = '';
      const sp = document.createElement('span'); sp.textContent = s.label;
      t.append(img, sp);
      t.addEventListener('click', e => { e.stopPropagation(); openSubmenu(s); });
      tabs.appendChild(t);
    }
    sm.appendChild(tabs);
  }
  const desc = document.createElement('div');
  desc.id = 'subdesc';
  sm.appendChild(desc);
  for (const id of g.tools) {
    const b = document.createElement('button');
    b.className = 'sub' + ((TOOL_ALIAS[game.tool] || game.tool) === id ? ' active' : '');
    b.dataset.tool = id;
    const img = document.createElement('img');
    img.src = ICONS[id]; img.alt = '';
    const lbl = document.createElement('span');
    lbl.textContent = softLabel(TOOL_INFO[id].label);
    const cost = document.createElement('small');
    cost.textContent = TOOL_INFO[id].cost ? money(TOOL_INFO[id].cost) : '';
    b.append(img, lbl, cost);
    markLockedSub(b, id);
    b.addEventListener('click', () => {
      closeSubmenu();
      if (toolLocked(id)) openProgress(unlockFor(id).id);   // bloccato: si apre la finestra per sbloccarlo
      else setTool(id, g.id);
    });
    b.addEventListener('mouseenter', () => showToolDesc(id));
    sm.appendChild(b);
  }
  const cur = () => g.tools.includes(TOOL_ALIAS[game.tool] || game.tool) ? game.tool : g.tools[0];
  showToolDesc(cur());
  sm.onmouseleave = () => showToolDesc(cur());
  // sopra il pulsante del gruppo
  const gb = document.getElementById(groupBtnId(g)).getBoundingClientRect();
  sm.hidden = false;
  const w = sm.offsetWidth;
  sm.style.left = Math.max(8, Math.min(innerWidth - w - 8, gb.left + gb.width / 2 - w / 2)) + 'px';
}

function closeSubmenu() {
  const sm = document.getElementById('submenu');
  sm.hidden = true;
  delete sm.dataset.group;
}

// Tasto numerico: sceglie il gruppo; se è già scelto passa allo strumento successivo del gruppo
function selectGroupByKey(key) {
  const pid = Object.keys(TOOL_PARENTS).find(k => TOOL_PARENTS[k].key === key);
  const g = pid ? TOOL_GROUPS.find(s => s.id === TOOL_PARENTS[pid].section) : TOOL_GROUPS.find(gr => gr.key === key && !gr.parent);
  if (!g) return false;
  let id = firstFree(g, groupChoice[g.id]);
  const curT = TOOL_ALIAS[game.tool] || game.tool;
  if (g.tools.includes(curT) && g.tools.length > 1) {   // il prossimo strumento sbloccato del gruppo (per le industrie: della sezione aperta)
    const i = g.tools.indexOf(curT);
    for (let k = 1; k <= g.tools.length; k++) { const t = g.tools[(i + k) % g.tools.length]; if (!toolLocked(t)) { id = t; break; } }
  }
  if (id) setTool(id, g.id);
  if (g.tools.length > 1 || pid) openSubmenu(g); else closeSubmenu();
  return true;
}

// Strumento del gruppo da scegliere: quello indicato se è sbloccato, altrimenti il primo sbloccato
function firstFree(g, id) { return !toolLocked(id) ? id : g.tools.find(t => !toolLocked(t)) || null; }

function setTool(id, groupId) {
  if (id !== game.tool && (game.roadDrag || game.roadEnd) && typeof roadCancel === 'function') roadCancel();   // strada a metà: si lascia perdere
  if (id !== 'field' && game.fieldMode && typeof exitFieldMode === 'function') exitFieldMode(true);
  if (game.parkEdit && typeof apEditorTool === 'function' && !apEditorTool(id)) closeParkEditor(true);   // editor del parco divertimenti (amuse.js)
  game.tool = id;
  if (typeof tutorialIsOpen === 'function' && tutorialIsOpen()) refreshTutorialStatus();   // telefono: la scheda del tutorial si riduce subito, non mentre si sta toccando la mappa
  game.cloverKey = null; game.cloverPlan = null;   // anteprima dello svincolo da rifare
  if (id !== game.tool) game.rampStart = null;    // uscita o curva a metà (ramps.js): si lascia perdere
  const g = groupOf(id, groupId);   // il campo non è in nessun gruppo: si usa solo dalla fattoria
  if (g) groupChoice[g.id] = id;
  if (g && g.parent) TOOL_PARENTS[g.parent].section = g.id;
  for (const gr of TOOL_GROUPS) {
    if (gr.parent && TOOL_PARENTS[gr.parent].section !== gr.id) continue;   // Industrie: l'icona della sezione aperta
    const b = document.getElementById(groupBtnId(gr));
    if (!b) continue;
    b.classList.toggle('active', !!g && (gr.id === g.id || (!!gr.parent && gr.parent === g.parent)));
    b.querySelector('img').src = groupIconOf(gr);
  }
  for (const b of document.querySelectorAll('#submenu .sub')) b.classList.toggle('active', b.dataset.tool === (TOOL_ALIAS[id] || id));
  const isDir = !!(PATHS[id] && PATHS[id].oneway);   // senso unico, viale, autostrada a carreggiate
  const rotatable = !!BUILDINGS[id] || isDir || isTunnelTool(id);
  if (typeof bridgeStart !== 'undefined' && !isBridgeTool(id)) bridgeStart = null;
  game.bridgePlan = null;
  if (isDir) game.pathDir = rotationDir();
  const hint = isDir ? '  |  ' + TR('trascina in linea retta nel senso di marcia, R: gira la freccia')
    : isBridgeTool(id) ? '  |  ' + TR("trascina (o clicca) da una sponda all'altra")
    : isTunnelTool(id) ? '  |  ' + TR('clicca ai piedi della collina (R: direzione)') : PATHS[id] ? '  |  ' + TR('trascina in linea retta: i ponti si fanno da soli') + (roadLiftable(id) ? '  |  ' + TR('{a} {b}: alza o abbassa (per scendere riparti dalla punta del ponte)', { a: keyName(keyOf('liftUp')), b: keyName(keyOf('liftDown')) }) : '')
    : id === 'mwRamp' ? '  |  ' + TR("clic sull'autostrada, poi clic dove arriva") + '  |  ' + TR("R: direzione d'arrivo ({d})", { d: curveDirName() })
    : id === 'roadCurve' ? '  |  ' + TR("clic sulla fine dell'autostrada (o sulla punta di un'autostrada alzata), poi clic dove arriva la curva") + '  |  ' + TR("R: direzione d'arrivo ({d})", { d: curveDirName() })
    : rotatable ? '  |  ' + TR('R: ruota') : '';
  const lk = lookInfo(id);
  const tn = document.getElementById('toolname');
  tn.textContent = toolLabel(id) + hint + (lk ? '  |  ' + TR('{k}: cambia aspetto ({n}/{m})', { k: keyName(keyOf('look')), n: lk.n, m: lk.m }) : '');
  const pm = document.createElement('span'); pm.id = 'planmsg'; tn.appendChild(pm);
  document.getElementById('rotate-btn').hidden = !rotatable;
  const lb = document.getElementById('look-btn');
  lb.hidden = !lk;
  updateLiftButtons();
  if (lk) lb.textContent = '🏠 ' + lk.name + ' ' + lk.n + '/' + lk.m + ' (' + keyName(keyOf('look')) + ')';   // il nome dell'aspetto sta nel pulsante
  canvas.style.cursor = id === 'hand' ? 'grab' : 'crosshair';
  if (game.parkEdit && typeof apEdSync === 'function') apEdSync();
  requestDraw();
}

// ---------- Contatori e informazioni ----------
// Barra in alto: fondi, abitanti, case, industrie (al posto dei disoccupati le tre barre di cosa chiede la gente, demand.js)
function updateHud() {
  const mEl0 = document.getElementById('money'); mEl0.textContent = money(game.money); mEl0.style.color = game.money < 0 ? '#ff7a5c' : '';
  document.getElementById('population').textContent = game.population;
  document.getElementById('houses').textContent = game.houses;
  document.getElementById('industries').textContent = game.industries;
  const hp = document.getElementById('happiness');
  if (hp) { const v = game.population > 0 && game.happy != null ? Math.round(game.happy) : null; hp.textContent = v == null ? '-' : v + '%'; hp.style.color = v == null ? '' : happyColor(v); }
  if (typeof progressLive === 'function') progressLive();
}

// Ruota i prossimi edifici di 90°
// Messaggio accanto al nome dello strumento: perché il ponte o il tunnel non si può fare
function setPlanMsg(plan) {
  const el = document.getElementById('planmsg');
  if (el) el.style.color = plan && plan.ok ? '#a7f070' : '#ff9b6b';
  if (el) el.textContent = plan && !plan.ok && plan.msg ? plan.msg : plan && plan.ok ? TR('Costo: {m}', { m: money(plan.cost) }) + (plan.note ? ' · ' + plan.note : '') : '';
  if (el && plan && plan.ok && plan.note) el.style.color = '#ffd36b';   // si può, ma non tutto (quadrifoglio a metà)
}

// Direzione del senso unico quando si clicca senza trascinare (cambia con R)
function rotationDir() { return [1, 2, 3, 0][game.rotation & 3]; }

// ---------- Aspetto delle case prima di costruire (richiesta dell'utente del 30/11: tasto V o pulsante) ----------
// nomi degli aspetti, nello stesso ordine di TOWN_LOOKS / MID_LOOKS / CONDO_LOOKS (city.js)
const LOOK_NAMES = {
  house: ['Casetta'],
  houseTown: ['Casa a schiera', 'Casa con la bottega', 'Casa stretta di mattoni', 'Casa con la mansarda'],
  houseMid: ['Villetta americana', 'Villa moderna con piscina', 'Villa mediterranea', 'Cottage inglese'],
  condoPop: ['Palazzo popolare', 'Palazzine di mattoni'],
  condoLux: ['Torre di vetro (lusso)', 'Residenza a gradoni (lusso)'],
  shopHouse: ['Bar', 'Pizzeria', 'Panetteria', 'Alimentari', 'Ristorante'],   // palazzi con bottega: l'aspetto è l'attività (shops.js)
  shopCorner: ['Bar', 'Pizzeria', 'Panetteria', 'Alimentari', 'Ristorante'],
};
// { n, m, name } dell'aspetto che lo strumento costruirà, o null se non è una casa con più aspetti
function lookInfo(tool) {
  if (!(HOME_LOOKS[tool] > 1)) return null;
  const L = nextLook(tool);
  return { n: L + 1, m: HOME_LOOKS[tool], name: TR(LOOK_NAMES[tool][L]) };
}
function cycleLook() {
  const tool = game.tool;
  if (!(HOME_LOOKS[tool] > 1)) return false;
  game.lookNext[tool] = (nextLook(tool) + 1) % HOME_LOOKS[tool];
  setTool(tool, groupOf(tool).id);
  return true;
}

function rotateTool() {
  game.rotation = (game.rotation + 1) % 4;
  game.pathDir = rotationDir();
  if (isTunnelTool(game.tool) && game.hover) game.bridgePlan = planTunnel(game.hover, rotationDir(), tunnelPath(game.tool));
  requestDraw();
}

function updateInfo() {
  const el = document.getElementById('info');
  if (!el) return; // la riga di informazioni sul tile non è più nella barra in alto
  const h = game.hover;
  if (!h) { el.textContent = '-'; return; }
  const t = game.map[h.y][h.x];
  let s = h.x + ',' + h.y + ' - ' + TERRAIN_NAMES[t.type] + ' ' + TR('(quota {n})', { n: t.elev });
  if (t.path) s += ' - ' + (t.main ? TR('Strada principale') : t.rb ? TR('Rotonda') : PATHS[t.path].name);
  if (t.field) s += ' - ' + TR('Campo');
  if (t.building) {
    const b = t.building;
    s += ' - ' + buildingName(b);
    if (isHome(b)) s += ' (' + b.residents + '/' + houseCap(b) + ')';
  }
  el.textContent = s;
}

let toastTimer = null;
function toast(msg, ms, kind) {   // kind 'ok' = notizia buona, in verde (di base rosso: errori e avvisi)
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.toggle('ok', kind === 'ok');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms || 1800);
}
