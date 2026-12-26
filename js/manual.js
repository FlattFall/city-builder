// ---------- Manuale (tasto M) ----------
// Un capitolo per settore, con le icone del gioco. Le catene di montaggio, i prezzi e i numeri
// sono presi dai dati (RECIPES, LIVESTOCK, GOODS, SHOPS...), così restano giusti se cambiano.
let manualOpen = false, manualPage = 'start';
function manualIsOpen() { return manualOpen; }

function openManual(page) {
  if (typeof closeGoals === 'function') closeGoals();   // goals.js
  if (typeof closeProgress === 'function' && progressIsOpen()) closeProgress();
  closeBigWindows('manual');
  manualOpen = true;
  if (page) manualPage = page;
  document.getElementById('manual').hidden = false;
  game.hover = null;
  renderManual();
}
function closeManual() { manualOpen = false; document.getElementById('manual').hidden = true; }
function toggleManual() { if (manualOpen) closeManual(); else openManual(); }

// ---------- piccoli aiuti per costruire le pagine ----------
function mEl(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function mImg(src, cls) { const i = document.createElement('img'); i.src = src; i.alt = ''; if (cls) i.className = cls; return i; }
const euro = n => money(n);   // money() è in i18n.js (caricato dopo)
const shortName = id => TOOL_INFO[id].label.replace(/ \(.*\)$/, '');

function goodChip(g, q) {
  const s = mEl('span', 'gd');
  s.append(mImg(GOOD_ICONS[g]), document.createTextNode((q && q > 1 ? q + ' ' : '') + GOODS[g].name));
  return s;
}
function buildingChip(id) { const s = mEl('span', 'bd'); s.title = shortName(id); s.appendChild(mImg(ICONS[id])); return s; }
const arrow = () => mEl('span', 'ar', '→');
const plus = () => mEl('span', 'pl', '+');
function priceNote(g) {
  const shop = shopOf(g);
  return shop ? mEl('span', 'pr', TR('si vende al {s} a {p} €', { s: shortName(shop).toLowerCase(), p: GOODS[g].price })) : null;
}

// Riga di una ricetta: materie prime -> edificio -> prodotto
function recipeRow(kind, r) {
  const row = mEl('div', 'chain-row');
  Object.entries(r.in).forEach(([g, q], i) => { if (i) row.appendChild(plus()); row.appendChild(goodChip(g, q)); });
  row.append(arrow(), buildingChip(kind), arrow(), goodChip(r.out));
  const p = priceNote(r.out);
  if (p) row.appendChild(p);
  return row;
}
// Un edificio con icona, nome, costo e descrizione
function item(id, extra) {
  const it = mEl('div', 'man-item');
  it.appendChild(mImg(ICONS[id]));
  const t = mEl('div');
  const cost = TOOL_INFO[id].cost ? ' - ' + euro(TOOL_INFO[id].cost) : '';
  const lock = typeof toolLocked === 'function' && toolLocked(id) ? ' <span style="color:#ff9b6b">🔒 ' + TR('da sbloccare (P)') + '</span>' : '';
  const jobs = JOBS[id] ? ' <span style="color:#94b0c2">- ' + TR('{n} lavoratori (posti fino a {m})', { n: JOBS[id], m: Math.round(JOBS[id] * JOB_EXTRA) }) + '</span>' : '';
  t.innerHTML = '<b>' + shortName(id) + '</b>' + cost + jobs + lock + '<br>' + (TOOL_INFO[id].desc || '') + (extra ? ' ' + extra : '');
  it.appendChild(t);
  return it;
}
function statusIcon(st) {
  const cv = document.createElement('canvas'); cv.width = 24; cv.height = 24;
  const c = cv.getContext('2d'); c.setTransform(1.8, 0, 0, 1.8, 12, 12);
  drawStatusIcon(c, st, 0, 0, true);
  return cv.toDataURL();
}
function destLine(kind) {
  return TR('Può mandare a: {list}.', { list: destKindsOf({ kind }).map(k => shortName(k).toLowerCase()).join(', ') });
}

// ---------- capitoli ----------
const MANUAL = [
  { id: 'start', title: 'Come si inizia', icon: 'house', build(b) {
    b.append(mEl('p', null, TR('Il gioco è una città che cresce: le case portano abitanti, gli abitanti lavorano nelle attività, le attività producono merce che i negozi vendono agli abitanti. Su ogni vendita incassi le <b>tasse</b>: sono i soldi per costruire e per sbloccare nuovi settori.')));
    const ol = mEl('ol');
    ol.innerHTML = [
      'Costruisci <b>case</b> lungo la strada principale (o su strade collegate a lei): arrivano le famiglie in auto.',
      'Metti una <b>fattoria</b> vicino alle case e scegli i campi intorno.',
      'Costruisci un <b>supermercato</b> e, dal pannello della fattoria (clic con la Mano), scegli il supermercato come destinazione: le verdure si vendono anche fresche.',
      'Aggiungi un <b>magazzino alimenti</b> per tenere da parte il raccolto.',
      'Con i soldi delle tasse apri la finestra <b>Progressi</b> (tasto <span class="man-key">P</span>) e sblocca fabbrica alimentare, allevamenti, legno, tessile, energia...',
    ].map(x => '<li>' + TR(x) + '</li>').join('');
    b.appendChild(ol);
    b.appendChild(mEl('div', 'man-tip', TR("Ogni attività ha bisogno di lavoratori che abitano vicino (entro {n} tile) e di una strada davanti all'entrata. Quando piazzi un edificio vedi l'entrata: verde = c'è la strada, giallo = manca.", { n: JOB_RADIUS })));
    b.appendChild(mEl('div', 'man-tip', TR('In alto le tre barre dicono cosa chiede la gente: <b>verde</b> = case, <b>giallo</b> = industrie (posti di lavoro), <b>viola</b> = negozi e svago. Più una barra è piena, più serve: clicca sulle barre per sapere perché e cosa costruire.')));   // demand.js
    b.appendChild(mEl('h4', null, TR('Si parte con')));
    const ok = mEl('div', 'chain-row');
    for (const t of START_TOOLS.filter(t => ICONS[t] && !['field', 'raise', 'lower', 'level', 'hand'].includes(t))) ok.appendChild(buildingChip(t));
    b.appendChild(ok);
    b.appendChild(mEl('p', null, TR("Soldi all'inizio: <b>{m}</b>.", { m: euro(START_MONEY) })));
    b.appendChild(mEl('div', 'man-tip', TR("Giorno e notte: in alto vedi l'ora. La sera il cielo si colora, poi si accendono le finestre, i lampioni e i fari delle auto; di notte la gente esce poco, la mattina e la sera c'è più traffico. Un giorno dura {n} minuti. Si può spegnere nelle Opzioni.", { n: DAY.len / 60 })));   // daynight.js
    b.appendChild(mEl('div', 'man-tip', TR("Meteo e stagioni: ogni {d} giorni cambia la stagione (accanto all'ora vedi l'icona del tempo e la stagione). In estate i campi crescono di più e arrivano più turisti; in autunno le foglie cambiano colore; d'inverno nevica, i campi crescono pochissimo, i pannelli solari rendono meno e le case consumano più corrente per il riscaldamento. Il tempo cambia ogni poche ore: con la pioggia i campi crescono un po' di più, ma la gente cammina meno e prende l'auto; nel temporale i pescherecci restano in porto e un fulmine può far scoppiare un incendio (servono i vigili del fuoco); con la neve le auto vanno più piano. Si può spegnere nelle Opzioni.", { d: SEASON.days })));   // weather.js
    b.appendChild(mEl('div', 'man-tip', TR('Livelli e obiettivi (tasto G): con più abitanti la città sale di livello, da Villaggio a Metropoli, e a ogni livello ricevi un premio. Nella stessa finestra ci sono gli obiettivi: quando ne finisci uno premi Riscuoti e ricevi i soldi.')));   // goals.js
  } },

  { id: 'roads', title: 'Strade', icon: 'road', build(b) {
    b.appendChild(mEl('p', null, TR('Le auto e i furgoni si muovono solo sulle strade collegate. Trascina con il mouse per costruire. Le strade salgono da sole sulle colline con le rampe (un livello alla volta, in linea retta).')));
    for (const id of ['road', 'dirt', 'oneway', 'avenue', 'motorway', 'tunnel', 'footpath', 'culdesac']) b.appendChild(item(id));
    b.appendChild(mEl('p', null, TR('Le strade si trascinano sempre in linea retta: per una curva lascia il tasto e riparti nell\'altra direzione. Mentre trascini vedi l\'anteprima di tutta la strada e il costo. I <b>ponti</b> si fanno da soli: sopra l\'acqua, sopra i binari e dove l\'autostrada a carreggiate incrocia un\'altra strada (lì non ci sono incroci). Il ponte sale di un livello per tile: per passare sopra una strada servono un paio di tile prima e dopo.')));
    b.appendChild(mEl('p', null, TR('Con una strada in mano i pulsanti <b>▲ ▼</b> (tasti {u} e {d}) scelgono a che livello arriva: la linea parte da terra, sale di un livello per tile e resta in alto come un ponte (anche sopra l\'acqua e le altre strade) fino in fondo, dove finisce per aria con una transenna. Per continuare clicca sulla punta del ponte e trascina in avanti: con ▼ scende, con ▲ sale, con "A terra" arriva fino a terra dove lasci. Per girare (anche in mezzo al mare) clicca sulla punta e trascina di lato: il ponte fa l\'angolo e continua (strada e autostrada a una carreggiata).', { u: keyName(keyOf('liftUp')), d: keyName(keyOf('liftDown')) })));
    b.appendChild(mEl('div', 'man-tip', TR('Per trasformare una strada (es. in autostrada) inizia il trascinamento sopra una strada.')));
    b.appendChild(mEl('p', null, TR("La <b>via pedonale</b> è solo per chi va a piedi: collega case, parchi, negozi e fermate tagliando tra le strade. Dove incontra una strada normale si attraversa a piedi; sopra l'acqua, i binari e le autostrade diventa da sola un <b>ponte pedonale</b> (con ▲ anche sopra le strade). Chi abita entro {n} tile da una via pedonale va a piedi più lontano (meno auto in giro) ed è un po' più felice. La <b>piazzola di fine strada</b> chiude con uno slargo tondo una strada senza uscita.", { n: FOOT.near })));
    b.appendChild(mEl('h4', null, TR('Strade che si rovinano')));
    b.appendChild(mEl('p', null, TR("Da {p} abitanti in su le strade asfaltate si consumano, piano da sole e più in fretta dove passa tanto traffico: prima le <b>crepe</b>, poi le <b>buche</b>. Sulle strade con le buche le auto vanno fino al {s}% più piano e le case accanto sono un po' meno felici. Il <b>Deposito della manutenzione</b> le tiene a posto: nella sua zona ({r} tile) le strade si consumano la metà e i camion arancioni vanno a riparare le più rovinate. Quando <b>nevica</b> le strade fuori dalla zona si coprono di neve; dentro, gli spazzaneve le tengono pulite e le auto non rallentano. La strada principale non si rovina. Si spegne nelle Opzioni.", { p: ROADCARE.minPop, s: Math.round(ROADCARE.slow * 100), r: ROADCARE.radius })));
    b.appendChild(item('roadDepot'));
    b.appendChild(mEl('h4', null, TR('Traffico e incroci')));
    b.appendChild(mEl('p', null, TR('Gli abitanti vanno ogni giorno al lavoro, a scuola, a fare la spesa e al parco. Se la meta è vicina (entro {w} tile) vanno a piedi, se c\'è una fermata del bus vicino a casa e una vicino alla meta prendono il bus, altrimenti l\'auto. Ogni tanto arriva un\'ondata: tutti escono insieme.', { w: TRIPS.walk })));
    b.appendChild(mEl('p', null, TR('Gli incroci si regolano da soli in base alle strade: tra strade uguali precedenza a chi arriva da destra, la strada più piccola ha lo <b>stop</b>, dove si incontrano due viali c\'è il <b>semaforo</b>. L\'autostrada non ha incroci: si entra e si esce solo verso destra, e per attraversarla serve un ponte o un tunnel.')));
    b.appendChild(mEl('p', null, TR('Con il tasto <b>{k}</b> (Traffico) vedi le strade colorate: verde scorre, giallo rallenta, rosso ingorgo. Le auto evitano le strade intasate se possono. Per sciogliere un ingorgo: fermate del bus (un bus porta tanta gente), viali al posto delle strade piene, meno strade piccole che sbucano sulle strade grandi. Chi passa tanto tempo in coda è meno felice.', { k: keyName(keyOf('traffic')) })));
  } },

  { id: 'homes', title: 'Case, abitanti e lavoro', icon: 'house', build(b) {
    b.appendChild(item('house'));
    b.appendChild(mEl('p', null, TR("Gli abitanti arrivano dai bordi della mappa lungo la strada principale. Una casa si riempie solo se è accanto a una strada collegata alla principale. Se demolisci una casa, chi ci abita cerca un'altra casa libera o se ne va dalla mappa.")));
    b.appendChild(mEl('p', null, TR("Chi torna a casa in macchina la lascia <b>lungo il marciapiede</b>, metà sopra, così le altre auto passano; le ville con il vialetto e il condominio con il piazzale la mettono nel loro posto auto. Con un <b>Parcheggio</b> (8 posti) entro {r} tile le case lasciano lì la macchina e la strada resta libera.", { r: STREET.lotRadius })));
    for (const id of ['parking', 'parkingMid', 'parkingTower']) b.appendChild(item(id));
    b.appendChild(mEl('p', null, TR('Ogni attività prende i lavoratori dalle case entro <b>{n} tile</b>. Più personale = lavora più in fretta; senza personale si ferma. Se in alto la barra <b>gialla</b> è piena, tanta gente cerca lavoro: apri nuove attività.', { n: JOB_RADIUS })));
    b.appendChild(mEl('p', null, TR('Ogni attività ha il <b>doppio dei posti</b> che le servono: con i lavoratori di base lavora già a pieno ritmo, e se la città ha tanta gente prende anche gli altri e produce fino al {p}% in più. Prima si riempiono i posti di base di tutte le attività, poi quelli in più.', { p: Math.round(JOB_BONUS * 100) })));
    b.appendChild(mEl('h4', null, TR('Le icone sopra gli edifici')));
    const names = { noRoad: 'Nessuna strada (o non collegata alla principale)', noWorkers: 'Nessun lavoratore', fewWorkers: 'Pochi lavoratori',
      full: 'Deposito pieno: scegli una destinazione', noDest: 'Nessuna destinazione: la merce non ha dove andare', noInput: 'Mancano le materie prime', empty: 'Negozio vuoto: niente da vendere', noPower: 'Senza corrente: non è collegato alla rete elettrica (strada o palo della luce)', noWater: "Senza acqua: serve un pozzo (o un depuratore) e uno scarico collegati con le strade", noSewage: "Manca lo scarico: l'acqua c'è, ma serve uno scarico delle acque sporche collegato", unhappy: 'Abitanti scontenti: guarda nel pannello della casa cosa manca', theft: 'Furto: un ladro ha colpito qui (con la polizia vicina arriva la volante)',
      fire: 'Incendio: servono i vigili del fuoco vicini', sick: 'Qualcuno sta male: serve una clinica o un ospedale vicino', trash: 'Spazzatura da raccogliere: serve una discarica (o un centro di riciclaggio) che mandi i camion', fault: 'Centrale nucleare guasta: ferma finché non è riparata', overload: 'Sottostazione al limite: la corrente non passa tutta, mettine un\'altra sullo stesso quartiere' };
    for (const [st, txt] of Object.entries(names)) {
      const s = mEl('div', 'man-stat'); s.append(mImg(statusIcon(st)), document.createTextNode(TR(txt))); b.appendChild(s);
    }
  } },

  { id: 'farm', title: 'Agricoltura', icon: 'farm', build(b) {
    b.appendChild(item('farm'));
    b.appendChild(mEl('p', null, TR('Dopo aver piazzato la fattoria scegli i campi (entro {r} tile, poi "Fatto"). Nel pannello della fattoria scegli la coltura e le destinazioni. Con tutto il personale si raccoglie ogni {s} secondi, {y} unità per campo. La fattoria tiene almeno {c} unità (e sempre due raccolti): più campi = più raccolto.', { r: FARM.fieldRadius, s: FARM.cycleSec, y: FARM.yieldPerField, c: CAPS.farm.store })));
    b.appendChild(mEl('h4', null, TR('Colture')));
    for (const c of Object.keys(CROPS)) {
      const row = mEl('div', 'chain-row');
      row.append(buildingChip('farm'), arrow(), goodChip(c));
      const uses = Object.entries(RECIPES).filter(([, rs]) => rs.some(r => r.in[c])).map(([k]) => shortName(k).toLowerCase());
      if (uses.length) row.appendChild(mEl('span', 'pr', TR('serve a: {list}', { list: uses.join(', ') })));
      const p = priceNote(c); if (p) row.appendChild(p);
      if (typeof cropLocked === 'function' && cropLocked(c)) row.appendChild(mEl('span', 'pr', '🔒 ' + TR('da sbloccare')));
      b.appendChild(row);
    }
    b.appendChild(mEl('p', null, destLine('farm')));
  } },

  { id: 'animals', title: 'Allevamento', icon: 'livestock', build(b) {
    b.appendChild(item('livestock'));
    b.appendChild(mEl('p', null, TR('Un solo edificio: nel pannello scegli quale animale allevare. Produce da solo (non servono campi), più in fretta con tutto il personale.')));
    for (const [k, L] of Object.entries(LIVESTOCK)) {
      b.appendChild(mEl('h4', null, L.animal + ' - ' + TR('ogni {n} secondi', { n: L.every }) + ' ' + (L.grass ? TR("(vuole l'erba)") : TR('(anche in montagna)'))));
      const row = mEl('div', 'chain-row');
      row.append(buildingChip('livestock'), arrow());
      Object.entries(L.out).forEach(([g, q], i) => { if (i) row.appendChild(plus()); row.appendChild(goodChip(g, q)); });
      b.appendChild(row);
      b.appendChild(mEl('p', null, TR('Può mandare a: {list}.', { list: DEST_KINDS[k].map(x => shortName(x).toLowerCase()).join(', ') })));
    }
  } },

  { id: 'food', title: 'Trasformazione alimentare', icon: 'factory', build(b) {
    b.appendChild(mEl('p', null, TR('Le fabbriche prendono le materie prime (mandate dai produttori o prese da sole dai magazzini) e ad ogni ciclo fanno un prodotto per ogni ricetta. Nel pannello puoi spegnere le ricette che non vuoi.')));
    for (const k of ['factory', 'bakery', 'dairy', 'slaughterhouse', 'winery']) {
      b.appendChild(item(k));
      for (const r of RECIPES[k]) b.appendChild(recipeRow(k, r));
      b.appendChild(mEl('p', null, destLine(k)));
      if (COUNTER[k]) b.appendChild(mEl('div', 'man-tip', TR('Il panificio vende anche al banco: pane, biscotti e torte agli abitanti entro {r} tile (tasse come al supermercato). Quello che avanza va alle destinazioni.', { r: COUNTER[k].radius })));
    }
  } },

  { id: 'fish', title: 'Pesca', icon: 'fishery', build(b) {
    const F = FISHING.fishery;
    b.appendChild(item('fishery', TR('Va in riva al mare con il retro sull\'acqua. Lavora a pieno ritmo con almeno {n} tile di mare entro {r} tile (fino al 130% con di più). Il peschereccio esce a pescare e torna.', { n: F.need, r: F.radius })));
    const row = mEl('div', 'chain-row');
    row.append(buildingChip('fishery'), arrow());
    Object.entries(F.out).forEach(([g, q], i) => { if (i) row.appendChild(plus()); row.appendChild(goodChip(g, q)); });
    b.appendChild(row);
    b.appendChild(mEl('p', null, destLine('fishery')));
    b.appendChild(item('cannery'));
    for (const r of RECIPES.cannery) b.appendChild(recipeRow('cannery', r));
    b.appendChild(mEl('p', null, destLine('cannery')));
    b.appendChild(mEl('div', 'man-tip', TR('Pesce fresco, scatolette e filetti si vendono al supermercato e passano dal magazzino alimenti.')));
  } },

  { id: 'heavy', title: 'Miniera, acciaio e automobili', icon: 'steelMill', build(b) {
    const M = MINING.mine;
    b.appendChild(item('mine', TR('Va sopra un giacimento di minerale: con la miniera in mano vedi le zone rossicce (in montagna, sulla roccia e la neve, ce n\'è di più). Produce in proporzione al giacimento.')));
    const row = mEl('div', 'chain-row');
    row.append(buildingChip('mine'), arrow());
    Object.entries(M.out).forEach(([g, q], i) => { if (i) row.appendChild(plus()); row.appendChild(goodChip(g, q)); });
    b.appendChild(row);
    b.appendChild(mEl('p', null, destLine('mine')));
    for (const k of ['steelMill', 'carFactory']) {
      b.appendChild(item(k));
      for (const r of RECIPES[k]) b.appendChild(recipeRow(k, r));
      b.appendChild(mEl('p', null, destLine(k)));
    }
    b.appendChild(item('carDealer'));
    b.appendChild(mEl('div', 'man-tip', TR('Il carbone per l\'acciaieria arriva dalla miniera o dalla carbonaia; il tessuto dei sedili dalla fabbrica tessile. Acciaio, auto e biciclette passano dal magazzino merci.')));
  } },

  { id: 'wood', title: 'Legno e mobili', icon: 'forestry', build(b) {
    b.appendChild(item('forestry', TR('Lavora a pieno ritmo con almeno {n} tile di bosco entro {r} tile.', { n: FORESTRY.forestry.trees, r: FORESTRY.forestry.radius })));
    const row = mEl('div', 'chain-row');
    row.append(buildingChip('forestry'), arrow());
    Object.entries(FORESTRY.forestry.out).forEach(([g, q], i) => { if (i) row.appendChild(plus()); row.appendChild(goodChip(g, q)); });
    b.appendChild(row);
    for (const k of ['sawmill', 'furnitureFactory']) {
      b.appendChild(item(k));
      for (const r of RECIPES[k]) b.appendChild(recipeRow(k, r));
    }
    b.appendChild(item('furnitureStore'));
    b.appendChild(item('goodsWarehouse'));
  } },

  { id: 'textile', title: 'Tessile e abbigliamento', icon: 'textileMill', build(b) {
    b.appendChild(mEl('p', null, TR('Il cotone arriva dalle fattorie, la lana dagli allevamenti di pecore. Con cotone e lana insieme si fanno le stoffe lavorate, che servono per i capi più cari.')));
    for (const k of ['textileMill', 'clothingFactory']) {
      b.appendChild(item(k));
      for (const r of RECIPES[k]) b.appendChild(recipeRow(k, r));
    }
    b.appendChild(item('clothingStore'));
  } },

  { id: 'energy', title: 'Energia e petrolio', icon: 'coalPlant', build(b) {
    b.appendChild(mEl('p', null, TR("Sotto ogni <b>strada</b> asfaltata (non quelle di terra) c'è il cavo della corrente a <b>bassa tensione</b>: case, attività e centrali attaccate a una strada sono collegate (una casa senza strada resta al buio). I <b>pali della luce</b> di legno portano la bassa tensione dove le strade non arrivano (entro {pr} tile fra loro, a chi è entro {pc} tile). Pannelli solari, pale eoliche e centrale a carbone danno corrente a <b>bassa tensione</b> alla città collegata (con una strada asfaltata o con i pali della luce fino alla sottostazione). Abitanti e attività consumano ({a} per abitante, {b} per attività); ogni {t} secondi gli abitanti con la corrente pagano la <b>bolletta</b> e le attività con la corrente lavorano fino al <b>{p}%</b> più in fretta.", { pr: ELEC.poleRange, pc: ELEC.poleReach, a: GRID.perResident, b: GRID.perBusiness, t: GRID.billEvery, p: Math.round(GRID.boost * 100) })));
    b.appendChild(item('pole'));
    b.appendChild(mEl('p', null, TR("L'<b>alta tensione</b> viaggia sui <b>tralicci</b> (entro {r} tile fra loro, anche sull'acqua). La <b>sottostazione</b> (niente lavoratori, accanto a una strada o a un palo della luce) trasforma l'alta tensione in bassa e al contrario: si collega a un traliccio entro {l} tile. Così puoi mettere le centrali lontano e portare la corrente in città. Un traliccio sul <b>bordo della mappa</b> porta fuori: la corrente che manca si compra ({m} per unità ogni {t} s) e quella in più si vende ({e} per unità). Con gli strumenti dell'energia in mano vedi un fulmine giallo sopra chi ha la corrente e grigio sopra chi non ce l'ha.", { r: ELEC.pylonRange, l: ELEC.linkRange, m: ELEC.importPrice.toLocaleString(LOCALE()) + ' €', e: ELEC.exportPrice.toLocaleString(LOCALE()) + ' €', t: GRID.billEvery })));
    b.appendChild(mEl('div', 'man-tip', TR('Nelle mappe nuove c\'è già una linea di tralicci lungo la strada principale, collegata fuori dalla mappa: basta una sottostazione vicino a un traliccio per avere la corrente.')));
    b.appendChild(item('pylon'));
    b.appendChild(item('substation'));
    b.appendChild(mEl('h4', null, TR('Carbone')));
    b.appendChild(item('charcoalKiln'));
    for (const r of RECIPES.charcoalKiln) b.appendChild(recipeRow('charcoalKiln', r));
    b.appendChild(item('coalPlant'));
    const cr = mEl('div', 'chain-row');
    cr.append(goodChip('coal'), arrow(), buildingChip('coalPlant'), arrow(), mEl('span', 'pr', '⚡ ' + TR('{n} di energia (1 carbone ogni {s} s)', { n: POWER.coalPlant.out, s: POWER.coalPlant.burn })));
    b.appendChild(cr);
    b.appendChild(mEl('h4', null, TR('Rinnovabili')));
    b.appendChild(item('solarPlant', '⚡ ' + TR('{n} di energia.', { n: POWER.solarPlant.out })));
    b.appendChild(item('windPlant', '⚡ ' + TR('da {a} (in pianura) fino a {b} (in montagna).', { a: POWER.windPlant.out, b: POWER.windPlant.max })));
    b.appendChild(item('hydroPlant', '⚡ ' + TR('{n} di energia, di più in primavera e quando piove, di meno d\'estate.', { n: POWER.hydroPlant.out })));
    b.appendChild(item('geoPlant', '⚡ ' + TR('fino a {n} di energia: più calda è la zona, più corrente fa (ai bordi della zona circa un terzo).', { n: POWER.geoPlant.out })));
    b.appendChild(mEl('h4', null, TR('Gas')));
    b.appendChild(item('gasPlant', '⚡ ' + TR('{n} di energia; il gas costa {m} al minuto.', { n: POWER.gasPlant.out, m: money(GASP.fuel) })));
    b.appendChild(mEl('h4', null, TR('Nucleare')));
    b.appendChild(item('nuclearPlant', '⚡ ' + TR('{n} di energia; combustibile {m} al minuto; guasto: ferma {s} s e riparazione da {r}.', { n: POWER.nuclearPlant.out, m: money(NUCLEAR.fuel), s: NUCLEAR.down, r: money(NUCLEAR.repair) })));
    b.appendChild(mEl('h4', null, TR('Batterie e capacità della rete')));
    b.appendChild(item('batteryBank', TR('Si caricano quando al quartiere la corrente non manca e la ridanno quando manca: fino a {r} di corrente per {m} minuti. Utili durante un blackout o quando una centrale si ferma.', { r: BATTERY.rate, m: Math.round(BATTERY.cap / BATTERY.rate / 60) })));
    b.appendChild(mEl('p', null, TR('<b>Colli di bottiglia</b> (nelle partite nuove): una sottostazione fa passare al massimo <b>{a}</b> di corrente tra i tralicci e il suo quartiere, e ogni linea di tralicci che esce dalla mappa ne porta al massimo <b>{b}</b>. Quando la città cresce servono più sottostazioni sullo stesso quartiere, centrali vicino alle case o un\'altra linea fino al bordo. La sottostazione al limite ha un\'icona arancione e nel suo pannello si vede il carico. Si può spegnere nelle Opzioni.', { a: ELEC.subCap, b: ELEC.lineCap })));
    b.appendChild(mEl('p', null, TR('<b>Cavi</b> (nelle partite nuove): anche il cavo sotto ogni strada porta al massimo <b>{a}</b> di corrente, e un filo tra due pali della luce <b>{b}</b>. La corrente va dalla sottostazione alle case per le strade più corte: se tante case stanno in fondo a una sola strada, a quelle ne arriva meno. Servono una sottostazione più vicina (o un\'altra dall\'altra parte del quartiere), una centrale lì accanto o una seconda strada altrettanto corta: la corrente si divide tra due strade solo se sono lunghe uguali. Nella mappa <b>Corrente</b> (pulsante Mappe) i cavi vanno dal verde al rosso e sul cavo al limite c\'è un\'icona arancione: cliccando una strada si vede quanta corrente passa.', { a: ELEC.cableCap, b: ELEC.poleCap })));
    b.appendChild(mEl('h4', null, TR('Petrolio')));
    b.appendChild(mEl('p', null, TR("Il petrolio sta nei <b>giacimenti</b> sotto terra e sotto il mare: quando prendi in mano il pozzo o la piattaforma, le zone dove ce n'è diventano scure (più scure = più petrolio).")));
    b.appendChild(item('oilWell'));
    b.appendChild(item('oilPlatform'));
    b.appendChild(item('port', TR("Le navi viaggiano sull'acqua collegata fino alle caselle d'acqua dietro al porto. Il porto prende tutte le merci e le può mandare in nave ad altri porti: petroliera per petrolio, carbone e carburanti, portacontainer per tutto il resto.")));
    const sr = mEl('div', 'chain-row');
    sr.append(buildingChip('oilPlatform'), arrow(), mEl('span', 'pr', '🚢 ' + TR('nave')), arrow(), buildingChip('port'), arrow(), mEl('span', 'pr', '🚚 ' + TR('furgone')), arrow(), buildingChip('refinery'));
    b.appendChild(sr);
    b.appendChild(item('refinery'));
    for (const r of RECIPES.refinery) b.appendChild(recipeRow('refinery', r));
    b.appendChild(item('gasStation'));
  } },

  { id: 'water', title: 'Acqua, bus, miglioramenti', icon: 'waterWell', build(b) {
    b.appendChild(mEl('p', null, TR("Sotto tutte le strade ci sono i <b>tubi dell'acqua</b>. Case e attività hanno bisogno di acqua ({a} per abitante, {b} per attività) e di uno <b>scarico</b> per le acque sporche. Senza acqua le case si riempiono solo a metà (chi non ci sta più se ne va) e le attività lavorano al {d}%. Se l'acqua non basta per tutti restano senza gli ultimi edifici costruiti: quando vedi le prime gocce sbarrate aggiungi un pozzo o uno scarico.", { a: WATER.perResident, b: WATER.perBusiness, d: Math.round(WATER.drySpeed * 100) })));
    b.appendChild(item('waterWell'));
    b.appendChild(item('waterPlant'));
    b.appendChild(item('sewage'));
    b.appendChild(item('pipe'));
    b.appendChild(mEl('div', 'man-tip', TR("Lo scarico si costruisce in riva al mare e si collega con il <b>tubo dell'acqua</b> (anche sotto case ed edifici) fino a una strada. Con il tasto <b>Sottosuolo (U)</b> vedi tutti i tubi e con la ruspa togli quelli messi per sbaglio.")));
    b.appendChild(mEl('p', null, TR("I <b>bus</b> portano la gente a lavorare: chi abita entro {n} tile da una fermata servita da un deposito lavora nelle attività vicine a un'altra fermata dello stesso deposito, anche lontanissime. Così le case non devono stare accanto alle fabbriche, e le attività con la fermata lavorano il {p}% più in fretta.", { n: BUS.walk, p: Math.round(BUS.boost * 100) })));
    b.appendChild(item('busStop'));
    b.appendChild(item('busDepot'));
    b.appendChild(mEl('div', 'man-tip', TR("<b>Linee dei bus</b>: appena costruisci il deposito nasce la Linea 1 e puoi mettere subito le fermate, che si aggiungono alla linea nell'ordine. Dal pannello del deposito apri le <b>Linee dei bus</b>: crei altre linee, scegli quanti bus ci girano e, con un clic della Mano sulle fermate della mappa, le aggiungi o le togli. Il bus si ferma solo dalla parte della strada dove sta la fermata: se arriva dall'altra parte fa il giro. Nel golfo della fermata si ferma fuori dalla corsia e le auto passano.")));
    b.appendChild(mEl('p', null, TR("La <b>metropolitana</b> corre sotto terra: con la <b>Galleria della metro</b> scavi i tunnel (passano sotto strade, case e acqua) e colleghi le <b>stazioni</b> al <b>deposito</b>. Le linee si fanno come quelle dei bus; il treno va avanti e indietro tra la prima e l'ultima stazione. Chi abita entro {n} tile da una stazione va in metro vicino alle altre stazioni della stessa rete: niente auto in strada, case più felici e un biglietto di {t} € alla città. Ogni treno costa {u} € al minuto. Gallerie e treni si vedono nel <b>Sottosuolo (U)</b>.", { n: METRO.walk, t: METRO.ticket, u: METRO.upkeep })));
    b.appendChild(item('metroTunnel'));
    b.appendChild(item('metroStation'));
    b.appendChild(item('metroDepot'));
    b.appendChild(mEl('p', null, TR("I <b>traghetti</b> collegano le due sponde di un fiume, di un lago o di un braccio di mare. Metti due <b>terminal</b> in riva alla stessa acqua (il retro sull'acqua): il traghetto va avanti e indietro da solo, e nel pannello puoi cambiare la destinazione. Chi abita entro {n} tile da un terminal va a lavorare, a scuola e a fare la spesa dall'altra parte. Biglietto di {t} € alla città, manutenzione di {u} € al minuto.", { n: FERRY.walk, t: FERRY.ticket, u: FERRY.upkeep })));
    b.appendChild(item('ferryTerminal'));
    b.appendChild(mEl('p', null, TR("I <b>taxi</b> portano chi arriva all'<b>aeroporto</b> o alla <b>stazione dei treni</b> fino agli hotel e alle case, e chi parte fin lì. Metti un <b>Deposito dei taxi</b> con un aeroporto o una stazione entro {n} tile: i taxi partono da soli (fino a {c} insieme), ogni corsa paga e gli hotel nella zona hanno il {p}% di ospiti in più.", { n: TAXI.radius, c: TAXI.cars, p: Math.round((TAXI.hotelBoost - 1) * 100) })));
    b.appendChild(item('taxiDepot'));
    b.appendChild(mEl('p', null, TR('<b>Miglioramenti</b>: nel pannello di fattorie, allevamenti, aziende e fabbriche si comprano fino a {n} miglioramenti; ognuno fa coltivare, produrre e trasformare più in fretta (fino a x{m}). Negli allevamenti si vedono più animali.', { n: UPGRADE.max, m: UPGRADE.speed[UPGRADE.max].toLocaleString(LOCALE()) })));
    b.appendChild(mEl('div', 'man-tip', TR('Attenzione al traffico: ogni tanto succede un <b>incidente stradale</b>. I veicoli coinvolti restano fermi un po\' (si forma la coda) e paghi danni e soccorsi ({a}-{b} €). Più veicoli ci sono in giro, più è probabile.', { a: ACCIDENT.costMin, b: ACCIDENT.costMax })));
  } },

  { id: 'city', title: 'Felicità, tasse, sicurezza, scuole e parchi', icon: 'townHall', build(b) {
    b.appendChild(mEl('p', null, TR('Ogni casa ha una <b>felicità</b> da 0 a 100 (in alto vedi la media della città). Acqua e corrente servono e basta: senza, la felicità scende molto. Sale con il lavoro, la spesa, la polizia, il municipio, il bus, le scuole e i parchi; scende con la disoccupazione, i furti, le tasse alte e le fabbriche troppo vicine. Clicca una casa con la Mano per vedere cosa conta di più.')));
    b.appendChild(mEl('p', null, TR('La <b>spesa</b>: ogni 10 abitanti vogliono comprare circa {n} pezzi al minuto nei supermercati e nei panifici vicini. Se nei negozi c\'è roba per tutti la gente è contenta (+{g}); se ne manca tanta, o i negozi sono vuoti, è scontenta (fino a {b}). Più la città cresce, più fattorie, allevamenti e fabbriche servono.', { n: (Math.round(FOOD.need * 100) / 10).toLocaleString(LOCALE()), g: FOOD.happyGood, b: FOOD.happyNone })));
    b.appendChild(mEl('p', null, TR('Quando la città cresce la gente si aspetta di più: da {s} abitanti vuole un posto alla scuola elementare, da {p} un parco vicino, da {h} il municipio, da {hs} la scuola superiore, da {o} anche altri negozi (vestiti, mobili, benzina) e da {u} l\'università. Se mancano la felicità scende. Anche ospedale e vigili del fuoco lontani tolgono punti.', { s: EXPECT.school, p: EXPECT.park, h: EXPECT.hall, hs: EXPECT.highSchool, o: EXPECT.shops, u: EXPECT.university })));
    b.appendChild(mEl('p', null, TR('Le case le scegli tu nel gruppo Città: <b>casa piccola</b> a un piano ({c1} abitanti), <b>casa media</b> del centro a due piani ({c5}), <b>casa grande</b> di lusso con il giardino ({c2}: pochi, ma spendono il doppio nei negozi e ci si vive meglio), <b>condominio popolare</b> ({c3}) o <b>condominio di lusso</b> ({c4}: spendono il doppio nei negozi e vogliono un parco vicino). Più gente nello stesso posto vuol dire anche più traffico sulle strade intorno.', { c1: HOUSE_CAPACITY, c2: HOME_CAP.houseMid, c3: HOME_CAP.condoPop, c4: HOME_CAP.condoLux, c5: HOME_CAP.houseTown })));
    b.appendChild(mEl('p', null, TR("Prima di costruire una casa premi <b>{k}</b> (o il pulsante <b>Aspetto</b>) per sceglierne l'aspetto: l'anteprima mostra quello che costruisci. Nel <b>Condominio</b> si passa anche dai palazzi popolari a quelli di lusso.", { k: keyName(keyOf('look')) })));   // aspetto scelto prima (tasto V)
    b.appendChild(mEl('p', null, TR('Gente felice compra di più nei negozi. Quando la città ha almeno {n} abitanti, sotto il {a}% nessuno viene più ad abitare in quella casa e sotto il {b}% gli abitanti se ne vanno dalla città.', { n: HAPPY.grace, a: HAPPY.noArrive, b: HAPPY.leave })));
    b.appendChild(item('shopHouse'));
    b.appendChild(item('shopCorner'));
    b.appendChild(mEl('p', null, TR("I <b>palazzi con bottega</b> ({a} abitanti) e i <b>palazzi d'angolo</b> ({b}) hanno un'attività al piano terra: bar, pizzeria, panetteria, alimentari o ristorante. La scegli prima di costruire con <b>{k}</b> o dopo nel pannello. L'attività dà lavoro, prende da sola gli ingredienti dal supermercato più vicino (entro {s} tile), vende i pasti alla gente vicina (tasse) e rende più felici le case entro {n} tile (+{h}).", { a: HOME_CAP.shopHouse, b: HOME_CAP.shopCorner, k: keyName(keyOf('look')), s: SHOP_CFG.supply, n: SHOP_CFG.near, h: SHOP_CFG.happy })));
    b.appendChild(mEl('div', 'man-tip', TR("Senza un supermercato vicino con gli ingredienti il locale si ferma: sopra il palazzo compare l'icona delle materie prime mancanti.")));
    b.appendChild(item('townHall'));
    b.appendChild(mEl('p', null, TR('Nel pannello del municipio regoli le <b>tasse sulle vendite</b> dal {a}% al {b}% (si parte dal {c}%). Più tasse = più soldi da ogni pezzo venduto, ma la gente è meno felice; tasse basse la rendono più contenta. Senza municipio le tasse restano al {c}%.', { a: Math.round(TAX.min * 100), b: Math.round(TAX.max * 100), c: Math.round(TAX_RATE * 100) })));
    b.appendChild(mEl('p', null, TR('Chi lavora paga le <b>imposte sul lavoro</b>: {w} ogni {t} secondi per ogni abitante con un lavoro, con le tasse al {c}%. La barra del municipio cambia anche queste: più gente lavora, più la città incassa.', { w: euro(INCOME_TAX.perWorker), t: INCOME_TAX.every, c: Math.round(TAX_RATE * 100) })));
    b.appendChild(item('policeSmall'));
    b.appendChild(item('police'));
    b.appendChild(mEl('p', null, TR('Quando la città supera i {n} abitanti arrivano i <b>ladri</b>: rubano soldi e la gente delle case vicine si sente meno sicura per un po\'. La stazione di polizia protegge tutto entro {r} tile: i furti sono molto più rari e quando un ladro ci prova parte la volante e lo arresta.', { n: CRIME.minPop, r: POLICE.radius })));
    b.appendChild(mEl('div', 'man-tip', TR("All'inizio c'è il <b>posto di polizia</b> (1x1): costa poco e protegge {a} tile. La <b>stazione di polizia</b> 2x2 ({b} tile, più agenti) si sblocca nei <b>Progressi</b>.", { a: POLICE.smallRadius, b: POLICE.radius })));
    b.appendChild(mEl('div', 'man-tip', TR('Più la città è grande, più servono stazioni di polizia: una sola non copre tutte le case lontane.')));
    b.appendChild(item('fireSmall'));
    b.appendChild(item('fireStation'));
    b.appendChild(item('clinic'));
    b.appendChild(item('hospital'));
    b.appendChild(item('cemetery'));
    b.appendChild(item('crematorium'));
    b.appendChild(item('healthLab'));
    b.appendChild(mEl('p', null, TR('Il <b>crematorio</b> fa il lavoro del cimitero senza riempirsi mai, e in più svuota i cimiteri pieni oltre il {p}%. L\'<b>istituto di ricerca sanitaria</b> (uno solo per città) fa ammalare il {a}% di gente in meno in tutta la città e dimezza i malati in più di un\'epidemia: ci lavora solo chi ha fatto l\'università, vuole la corrente e costa {m} al minuto.', { p: Math.round(HEDU.cremFrom * 100), a: Math.round((1 - HEDU.labSick) * 100), m: money(HEDU.labUpkeep) })));
    b.appendChild(mEl('p', null, TR('Da {n} abitanti ogni tanto un edificio prende <b>fuoco</b>: brucia, non lavora e la gente vicina è scontenta. I <b>vigili del fuoco</b> entro {r} tile mandano il camion e lo spengono; senza, il fuoco continua e poco a poco passa agli edifici accanto.', { n: FIRE.minPop, r: FIRE.radius })));
    b.appendChild(mEl('p', null, TR("Quando qualcuno sta male (croce rossa sopra la casa) l'<b>ospedale</b> entro {r} tile manda l'ambulanza; se non arriva nessuno in tempo, muore. Per ogni morto il <b>carro funebre</b> parte dal cimitero e lo porta lì ({c} posti per cimitero). Da {n} abitanti una città senza cimitero è meno felice.", { r: HEALTH.radius, c: CEMETERY.cap, n: CEMETERY.minPop })));
    b.appendChild(mEl('div', 'man-tip', TR("All'inizio costruisci il <b>presidio dei pompieri</b> e la <b>clinica</b> (1x1): costano poco, coprono {r} tile e hanno un solo camion o una sola ambulanza. Quando la città cresce sblocca nei <b>Progressi</b> la <b>caserma</b> 3x3 e l'<b>ospedale</b>: coprono {a} e {b} tile e mandano fino a 3 veicoli insieme.", { r: SVC.fireSmall.radius, a: SVC.fireStation.radius, b: SVC.hospital.radius })));
    b.appendChild(mEl('p', null, TR("Dentro la zona di una caserma i pompieri partono da soli. Se brucia un edificio <b>fuori dalla zona</b>, aprilo e premi <b>Chiama i vigili del fuoco</b>: parte il camion della caserma più vicina, che fa tutta la strada (il pannello dice quanti secondi ci mette). Finché non arriva il fuoco può passare agli edifici accanto.")));
    b.appendChild(item('school'));
    b.appendChild(item('highSchool'));
    b.appendChild(item('university'));
    b.appendChild(item('techUni'));
    b.appendChild(item('medUni'));
    b.appendChild(mEl('p', null, TR('Le <b>scuole</b> rendono più felici le famiglie che ci vanno: scuola elementare +{a}, scuola superiore +{b}, università +{c}. Una casa ci va se sta entro {ra}, {rb} o {rc} tile dalla scuola, oppure se è vicina a una fermata dello stesso bus. Ogni scuola ha dei posti (contati in abitanti, meno se mancano maestri o professori): le case più vicine entrano per prime.',
      { a: SCHOOLS.school.happy, b: SCHOOLS.highSchool.happy, c: SCHOOLS.university.happy, ra: SCHOOLS.school.radius, rb: SCHOOLS.highSchool.radius, rc: SCHOOLS.university.radius })));
    b.appendChild(mEl('p', null, TR('Posti: scuola elementare {a}, scuola superiore {b}, università {c}. Quando una scuola è piena puoi <b>ampliarla</b> con Migliora nel suo pannello: fino a {n} ampliamenti, ogni volta più posti (alla fine x{m}).', { a: SCHOOLS.school.seats, b: SCHOOLS.highSchool.seats, c: SCHOOLS.university.seats, n: UPGRADE.max, m: UPGRADE.speed[UPGRADE.max].toLocaleString(LOCALE()) })));
    b.appendChild(mEl('p', null, TR('L\'<b>università tecnica</b> ({a} posti) e l\'<b>università di medicina</b> ({b} posti) valgono come università per la felicità e per lavorare negli uffici. In più aiutano tutta la città quando hanno professori e studenti: la tecnica fa rendere il {t}% in più a fabbriche e uffici, quella di medicina dà un\'ambulanza in più a ogni ospedale e clinica e dimezza chi muore in ospedale. Averne due dello stesso tipo dà solo più posti.', { a: SCHOOLS.techUni.seats, b: SCHOOLS.medUni.seats, t: Math.round((HEDU.techBoost - 1) * 100) })));
    b.appendChild(mEl('div', 'man-tip', TR('Con una scuola in mano, o cliccandola con la Mano, vedi la zona da cui arrivano gli studenti. I ragazzi con lo zaino che camminano per strada stanno andando a scuola.')));
    b.appendChild(item('garden'));
    b.appendChild(item('park'));
    b.appendChild(item('bigPark'));
    b.appendChild(mEl('p', null, TR('I <b>parchi</b> rendono più felici le case vicine: giardino +{a} entro {ra} tile, parco +{b} entro {rb} tile, grande parco +{c} entro {rc} tile. Se una casa ne ha vicino più di uno, conta il migliore. Non servono lavoratori né strada: basta lo spazio.',
      { a: PARKS.garden.happy, b: PARKS.park.happy, c: PARKS.bigPark.happy, ra: PARKS.garden.radius, rb: PARKS.park.radius, rc: PARKS.bigPark.radius })));
    b.appendChild(mEl('div', 'man-tip', TR('Con un parco in mano, o cliccandolo con la Mano, vedi in verde la zona delle case che diventano più felici. La gente ci va a fare una passeggiata.')));
    b.appendChild(item('pitch'));
    b.appendChild(mEl('p', null, TR('Il <b>campetto da calcio</b> rende più felici le case entro {r} tile (+{h}) e si somma al parco. Quando vicino abita gente, ci giocano dei ragazzi: più abitanti, più giocatori (fino a {n}). Con la Mano puoi cambiare il fondo: erba, terra battuta o sintetico.', { r: SPORT.pitch.radius, h: SPORT.pitch.happy, n: SPORT.pitch.maxPlayers })));
  } },

  { id: 'protest', title: 'Manifestazioni e scioperi', icon: 'protest', build(b) {   // protest.js (0.46.0)
    b.appendChild(mEl('p', null, TR('Se per un po\' di tempo qualcosa va male in città e non lo sistemi, la gente <b>protesta</b>. I motivi possono essere: lavoro, acqua, corrente, tasse, inquinamento, sicurezza, rifiuti, servizi che mancano, negozi e traffico. Conta quanto quel motivo pesa sulla felicità delle case (lo vedi nel pannello di una casa) e quanto è contenta la città in media.')));
    b.appendChild(mEl('p', null, TR('Prima arriva un <b>avviso</b> in alto a sinistra: dice il motivo, cosa fare e quanto tempo resta. Se in circa {m} minuti non sistemi, comincia la <b>manifestazione</b>: di giorno un corteo con lo striscione e i cartelli parte dalle case scontente e va fino al municipio (per l\'inquinamento fino all\'edificio che inquina di più), poi fa il presidio davanti. Le auto dietro al corteo devono aspettare. La sera tornano a casa e la mattina dopo ricominciano.', { m: Math.round(PROTEST.build / 60) })));
    b.appendChild(mEl('p', null, TR('Finché dura c\'è <b>sciopero</b>: fattorie, allevamenti, fabbriche, negozi e uffici producono il {a}% in meno. Se dopo {b} minuti la protesta continua diventa <b>sciopero generale</b> ({c}% in meno).', { a: Math.round(PROTEST.strike[1] * 100), b: Math.round(PROTEST.escalate / 60), c: Math.round(PROTEST.strike[2] * 100) })));
    b.appendChild(mEl('p', null, TR('La protesta finisce quando sistemi il motivo (la scheda mostra quanto è già sistemato), e per qualche minuto la gente è un po\' più contenta. Con il municipio aperto puoi anche <b>incontrare i manifestanti</b>: tornano a casa e lo sciopero si ferma, ma hai {d} minuti per mantenere la promessa. Se la mantieni la gente si fida di te (+{e} di felicità); se no torna in piazza con lo sciopero generale e la felicità scende ({f}).', { d: Math.round(PROTEST.promise / 60), e: PROTEST.happyKept, f: PROTEST.happyBroken })));
    b.appendChild(mEl('div', 'man-tip', TR('Si protesta solo da {n} abitanti, quando la città è scontenta (felicità media sotto il {h}%) o quando un problema è molto grave. Una città con i servizi, il lavoro vicino alle case e le tasse giuste non scende in piazza.', { n: PROTEST.minPop, h: PROTEST.happyMax })));
  } },
  { id: 'events', title: 'Eventi brutti', icon: 'events', build(b) {   // events.js (0.56.0)
    b.appendChild(mEl('p', null, TR('Da {n} abitanti, ogni tanto succede qualcosa di brutto (uno alla volta, di rado). Una scheda in alto a sinistra dice cosa è successo, cosa fa e cosa puoi fare; <b>Vai a vedere</b> porta la camera sul posto.', { n: EVENTS.minPop })));
    b.appendChild(mEl('p', null, TR('<b>Terremoto</b>: la città trema e alcuni edifici intorno a un punto si danneggiano. <b>Alluvione</b>: prima l\'allerta, poi l\'acqua esce su un pezzo di terra bassa vicino a fiumi, laghi o mare e danneggia gli edifici che tocca (succede di più quando piove). <b>Blackout</b>: una sottostazione si guasta e la sua zona resta senza corrente. <b>Siccità</b> (d\'estate, mai d\'inverno): i pozzi danno il {w}% dell\'acqua e i campi rendono meno. <b>Epidemia</b> (d\'inverno): ci si ammala {s} volte di più.', { w: Math.round(EVENTS.drought.well * 100), s: EVENTS.epidemic.sick })));
    b.appendChild(mEl('p', null, TR('Il terremoto parte da un punto e si allarga come un\'onda: gli edifici sobbalzano, nel terreno si apre una crepa, dopo qualche secondo arriva una scossa di assestamento e ogni tanto in un edificio colpito scoppia un incendio. Con l\'alluvione arriva il temporale e il fiume si gonfia fino a uscire: nell\'acqua i veicoli vanno piano, e quando si ritira resta il fango per un po\'.')));
    b.appendChild(mEl('p', null, TR('Un edificio <b>danneggiato</b> (crepe, macerie e nastro) non lavora e le case sono scontente ({h} di felicità). Si ripara da solo in circa {m} minuti, il doppio più in fretta se una caserma dei pompieri lo copre; oppure subito, pagando il {p}% del suo costo (nel pannello o con <b>Ripara tutto</b> nella scheda).', { h: EVENTS.happy, m: Math.round(EVENTS.repair / 60), p: Math.round(EVENTS.repairCost * 100) })));
    b.appendChild(mEl('div', 'man-tip', TR('Per stare tranquillo: caserme dei pompieri vicino alle case, un depuratore sul mare oltre ai pozzi, due sottostazioni sulla stessa rete, ospedali e farmacie, e niente case sulla terra bassa in riva all\'acqua. Gli eventi si spengono nelle Opzioni.')));
  } },
  { id: 'laws', title: 'Ordinanze del municipio', icon: 'townHall', build(b) {
    b.appendChild(mEl('p', null, TR('Le <b>ordinanze</b> sono le leggi della città: le scegli nel pannello del municipio (<b>Apri le ordinanze</b>) o con il tasto <b>{k}</b>. Ognuna costa ogni minuto e cambia qualcosa: puoi accenderle e spegnerle quando vuoi. Senza municipio restano sospese, senza effetti e senza costi.', { k: keyName(keyOf('laws')).toUpperCase() })));
    b.appendChild(mEl('p', null, TR('Molte si sbloccano quando la città sale di livello (finestra Obiettivi). Il costo di solito cresce con gli abitanti; se i fondi finiscono il municipio le sospende tutte.')));
    for (const [cat, title] of LAW_CATS) {
      b.appendChild(mEl('h4', null, TR(title)));
      for (const l of LAWS) if (l.cat === cat) {
        const d = mEl('div', 'man-law'), t = mEl('div');
        d.appendChild(mImg(ICONS[l.icon], 'man-law-icon'));
        t.appendChild(mEl('b', null, TR(l.name)));
        t.appendChild(mEl('div', null, TR(l.desc)));
        t.appendChild(mEl('div', 'man-law-fx', lawChips(l).map(([g, s]) => '<span class="' + (g ? 'up' : 'down') + '">' + s + '</span>').join(' · ')));
        const rule = lawRule(l);
        t.appendChild(mEl('div', 'man-law-cost', (rule ? TR('Costo: {r}', { r: rule }) : TR('Costo: niente')) + (l.level ? ' · ' + TR('dal livello {l}', { l: TR(CITY_LEVELS[l.level].name) }) : '')));
        d.appendChild(t); b.appendChild(d);
      }
    }
  } },

  { id: 'pollution', title: 'Inquinamento e mappe a colori', icon: 'plantTree', build(b) {
    b.appendChild(mEl('p', null, TR("Fabbriche, centrali, discariche, porto, aeroporto e traffico <b>sporcano l'aria</b> intorno: più lavorano, più inquinano, e lo sporco si allarga per qualche tile. Le case con l'aria inquinata sono meno felici (fino a {h}) e ci si ammala di più; i campi crescono meno e gli hotel attirano meno turisti.", { h: -POLL.happyMax })));
    b.appendChild(item('plantTree'));
    b.appendChild(mEl('p', null, TR("<b>Alberi e parchi puliscono l'aria</b>: un bosco tra le fabbriche e le case toglie gran parte dello sporco. Con lo strumento <b>Pianta alberi</b> (gruppo Demolisci) trascini sul prato e nasce un bosco; le case con l'aria pulita e gli alberi vicini sono più contente (+{c}).", { c: POLL.cleanHappy })));
    b.appendChild(mEl('div', 'man-tip', TR('Nel municipio ci sono anche due ordinanze contro lo smog: i <b>filtri antismog</b> per fabbriche e centrali e la <b>zona a traffico limitato</b>.')));
    b.appendChild(mEl('h4', null, TR('Mappe a colori')));
    b.appendChild(mEl('p', null, TR('Il pulsante <b>Mappe</b> in alto (tasto <b>{k}</b>) colora la città per capire subito dove sono i problemi: <b>traffico</b> (strade intasate), <b>inquinamento</b> (aria sporca e chi la sporca), <b>felicità</b> delle case, <b>criminalità</b> (case protette dalla polizia, scoperte o con un furto da poco) e <b>servizi</b> (quanti ne mancano a ogni casa: polizia, pompieri, clinica o ospedale, scuola, parco). In alto a sinistra scegli la mappa e leggi la legenda.', { k: keyName(keyOf('traffic')).toUpperCase() })));
  } },

  { id: 'tourism', title: 'Turismo', icon: 'hotel', build(b) {
    const H = TOURISM.hotel, M = TOURISM.museum;
    b.appendChild(item('hotel', TR('Ha {n} camere. Si riempie secondo l\'attrattiva della zona entro {r} tile: museo, parchi, campetto, università, cantina, municipio e il mare vicino (piena con {a}). Ogni ospite paga {p} € ogni {s} s (di più con le tasse più alte).', { n: H.rooms, r: H.radius, a: TOURISM.need, p: H.price, s: H.every })));
    b.appendChild(item('museum', TR('La grande attrazione per gli hotel. Rende più felici le case entro {r} tile (+{h}); da {n} abitanti la gente lo vuole.', { r: M.radius, h: M.happy, n: M.minPop })));
    b.appendChild(mEl('div', 'man-tip', TR('Con un aeroporto arrivano il 50% di turisti in più, con una stazione dei treni il 20%.')));
  } },

  { id: 'research', title: 'Ricerca', icon: 'radioTelescope', build(b) {   // research.js (0.66.0)
    const R = RESEARCH;
    b.appendChild(mEl('p', null, TR('I centri di ricerca sono uno per tipo in tutta la città. Ci lavora solo chi ha fatto l\'università: servono almeno metà dei ricercatori e la corrente. Mentre lavorano costano dei fondi ogni minuto, aiutano tutta la città e ogni tanto fanno una <b>scoperta</b>, che porta un premio (voci "Fondi alla ricerca" e "Premi di ricerca" nella finestra Produzione). Nel pannello vedi quanto manca alla prossima.')));
    const every = k => TR('Con tutti i ricercatori fa una scoperta ogni {m} minuti circa.', { m: Math.round(R[k].every / (1 + JOB_BONUS) / 60) });
    b.appendChild(item('geoCenter', every('geoCenter')));
    b.appendChild(item('radioTelescope', every('radioTelescope') + ' ' + TR('Non metterlo troppo lontano: i ricercatori devono arrivarci (case entro {r} tile, o con il bus).', { r: JOB_RADIUS })));
    b.appendChild(item('collider', every('collider')));
    b.appendChild(mEl('div', 'man-tip', TR('Con il radiotelescopio in mano vedi la zona del silenzio radio e il segnale che avrebbe in quel punto.')));
  } },

  { id: 'leisure', title: 'Svago e cultura', icon: 'theatre', build(b) {
    const L = LEISURE;
    b.appendChild(mEl('p', null, TR('Cinema, teatro, biblioteca e piscina rendono più felici le case vicine: ognuno conta per conto suo, quindi si sommano. Servono lavoratori. Cinema, teatro e piscina vendono anche i biglietti a chi abita vicino (voce "Biglietti" nella finestra Produzione).')));
    b.appendChild(item('library', TR('Gratis e aperta di giorno. +{h} entro {r} tile, +{s} in più per le famiglie con i ragazzi a scuola.', { h: L.library.happy, r: L.library.radius, s: L.library.school })));
    b.appendChild(item('cinema', TR('+{h} entro {r} tile. Si riempie la sera, il pomeriggio va meno gente.', { h: L.cinema.happy, r: L.cinema.radius })));
    b.appendChild(item('pool', TR('+{h} d\'estate entro {r} tile. Aperta di giorno, piena d\'estate; d\'inverno è chiusa e le vasche sono coperte.', { h: L.pool.happySeason[1], r: L.pool.radius })));
    b.appendChild(item('theatre', TR('+{h} entro {r} tile: il più forte. Gli spettacoli sono la sera e i biglietti costano di più. Attira anche i turisti negli hotel vicini.', { h: L.theatre.happy, r: L.theatre.radius })));
    b.appendChild(item('stadium', TR('Lo stadio della città ({w}x{w}): ogni tanto c\'è una partita e arrivano tifosi da tutta la città, fino a {c}. +{h} entro {r} tile e tanti turisti.', { w: BUILDINGS.stadium.w, c: L.stadium.cap, h: L.stadium.happy, r: L.stadium.radius })));
    b.appendChild(item('stadiumPro', TR('Lo stadio delle grandi partite ({w}x{h}): partite più lunghe, anche la sera, con i gol in diretta sui maxischermi e fino a {c} tifosi. Ogni partita porta anche i diritti TV ({t}). +{p} entro {r} tile e tantissimi turisti.', { w: BUILDINGS.stadiumPro.w, h: BUILDINGS.stadiumPro.h, c: L.stadiumPro.cap, t: money(STADIUM_PRO.tv), p: L.stadiumPro.happy, r: L.stadiumPro.radius })));
    b.appendChild(mEl('div', 'man-tip', TR('Il prezzo del biglietto si sceglie nel pannello di ogni edificio (anche la biblioteca può farsi pagare). Più è caro, meno gente ci va e meno le case vicine sono contente; più è economico, fino a gratis, più gente e case più felici.')));
    b.appendChild(mEl('div', 'man-tip', TR('Con uno di questi edifici in mano, o cliccandolo con la Mano, vedi in verde la zona delle case che diventano più felici.')));
  } },

  { id: 'amuse', title: 'Parco divertimenti', icon: 'amusePark', build(b) {   // amuse.js (0.47.0)
    b.appendChild(mEl('p', null, TR('Si costruisce l\'<b>ingresso</b> con la biglietteria (si sblocca nei Progressi, Cultura): davanti la strada, dietro il parco. Appena lo metti si apre l\'<b>editor del parco</b>: in rosa la zona del parco (fino a {r} tile dall\'ingresso), in basso i vialetti, la ruspa e 20 strutture divise in quattro schede.', { r: AP.radius })));
    b.appendChild(item('apPath', TR('Trascina i vialetti partendo dall\'ingresso: è lì che cammina la gente. Ogni struttura deve toccare con un lato un vialetto collegato all\'ingresso, altrimenti è ferma (icona del vialetto mancante).')));
    b.appendChild(item('apCoaster', TR('Le grandi attrazioni (montagne russe, rapide, ruota panoramica, torre, nave pirata) costano tanto ma portano più divertimento e più posti.')));
    b.appendChild(item('apCarousel', TR('Le giostre più piccole costano poco: giostra a cavalli, tazze, autoscontri, calcinculo, casa stregata, scivolo, montagne russe per bambini.')));
    b.appendChild(item('apIce', TR('Chioschi, ristorante e negozio: ogni visitatore spende qualcosa in più del biglietto. Senza cibo la gente viene meno volentieri.')));
    b.appendChild(item('apWC', TR('Ne serve almeno uno ogni tanto: senza bagni viene meno gente.')));
    b.appendChild(item('apFountain', TR('Fontana, aiuole e palco abbelliscono il parco: un po\' di divertimento in più senza lavoratori.')));
    b.appendChild(mEl('p', null, TR('Il parco è aperto dalle {a} alle {b} e d\'inverno o con la pioggia viene meno gente. Arrivano gli abitanti fino a {d} tile e i turisti degli hotel vicini. Si incassano i biglietti (il prezzo si sceglie nel pannello dell\'ingresso) e quello che la gente spende nei chioschi; ogni struttura ha la sua manutenzione al minuto e i suoi lavoratori. Le case entro {h} tile sono più felici.', { a: AP.open[0], b: '23:30', d: AP.reach, h: AP.happyR })));
    b.appendChild(mEl('div', 'man-tip', TR('Il pannello dell\'ingresso dice quanta gente c\'è, il divertimento, cosa manca e quanto incassi. Per cambiare il parco clicca "Apri l\'editor del parco"; con la ruspa dell\'editor togli vialetti e strutture.')));
  } },

  { id: 'civic', title: 'Giustizia, uffici e commercio', icon: 'court', build(b) {
    b.appendChild(item('prison', TR('La polizia ci porta i ladri che arresta ({c} posti): restano dentro {m} minuti di gioco. Senza carcere tornano liberi e i furti aumentano. Le case entro {r} tile non lo vogliono vicino ({h}).', { c: JAIL.cap, m: Math.round(JAIL.sentence / 60), r: JAIL.near, h: JAIL.unhappy })));
    b.appendChild(item('court', TR('Con i giudici al lavoro i furti in tutta la città calano del {p}% e le pene sono doppie. Le case entro {r} tile si sentono più sicure (+{h}).', { p: Math.round((1 - JAIL.courtCut) * 100), r: JAIL.court.radius, h: JAIL.court.happy })));
    b.appendChild(item('pharmacy', TR('C\'è da subito: le case entro {r} tile si ammalano la metà delle volte (+{h}).', { r: PHARMACY.radius, h: PHARMACY.happy })));
    b.appendChild(item('postOffice', TR('I furgoncini gialli portano la posta alle case entro {r} tile: chi la riceve è più contento (+{h}).', { r: POST.radius, h: POST.happy })));
    b.appendChild(item('bank', TR('Presta {a} da restituire con il {p}% in più in {n} rate al minuto, e ti dà ogni minuto un piccolo interesse sui fondi.', { a: BANK.loans.map(euro).join(' / '), p: Math.round(BANK.rate * 100), n: BANK.minutes })));
    b.appendChild(item('mall', TR('Il negozio più grande: vende cibo, vestiti e mobili a chi abita entro {r} tile. Mandagli le merci come agli altri negozi.', { r: SHOPS.mall.radius })));
  } },

  { id: 'offices', title: 'Uffici e grattacieli', icon: 'officeTower', build(b) {   // offices.js (0.45.0)
    b.appendChild(mEl('p', null, TR('Negli <b>uffici</b> lavora solo chi ha <b>studiato</b>: non fanno merce, ma le aziende pagano ogni minuto secondo quanti ci lavorano (voce "Imposte degli uffici" nella finestra Produzione). Più è alto l\'ufficio, più studio serve e più rende ogni lavoratore. Sono nella scheda <b>Uffici e negozi</b> di Servizi pubblici.')));
    b.appendChild(item('officeSmall', TR('C\'è da subito. {n} lavoratori che hanno fatto almeno la scuola elementare; ognuno rende {m} al minuto.', { n: JOBS.officeSmall, m: euro(OFFICE.officeSmall.rate) })));
    b.appendChild(item('officeMid', TR('Si sblocca nei Progressi (Commercio). {n} lavoratori che hanno fatto almeno la scuola superiore; ognuno rende {m} al minuto.', { n: JOBS.officeMid, m: euro(OFFICE.officeMid.rate) })));
    b.appendChild(item('officeTower', TR('Il più alto della città, si sblocca dopo il palazzo di uffici e l\'università. {n} lavoratori che hanno fatto l\'università; ognuno rende {m} al minuto.', { n: JOBS.officeTower, m: euro(OFFICE.officeTower.rate) })));
    b.appendChild(mEl('p', null, TR('Una casa ha <b>studiato</b> quando la sua gente va a una scuola: c\'è posto ed è abbastanza vicina (o ci si arriva con il bus). Conta la scuola più alta: chi va all\'università può lavorare in tutti gli uffici, chi fa la superiore nel palazzo e nella palazzina, chi fa l\'elementare solo nella palazzina. Lo vedi nel pannello della casa ("Istruzione").')));
    b.appendChild(mEl('h3', null, TR('Cosa producono')));
    b.appendChild(mEl('p', null, TR('Nel pannello di ogni ufficio scegli <b>cosa produce</b>. Con <b>Servizi</b> rende come sempre. Con un prodotto rende di più, ma solo se in città c\'è quello che gli serve; se manca rende come un ufficio normale, mai meno. Il colore e il marchio dell\'ufficio cambiano con il prodotto.')));
    { const ul = mEl('ul', 'man-list'), M = p => Math.round((OFFICE_PRODS[p].mult - 1) * 100);
      ul.appendChild(mEl('li', null, TR('<b>Software</b> (fino a +{n}%): vuole una server farm al lavoro e il segnale sull\'ufficio.', { n: M('software') })));
      ul.appendChild(mEl('li', null, TR('<b>Telecomunicazioni</b> (fino a +{n}%): vuole il segnale sull\'ufficio (un\'antenna radio o una torre).', { n: M('telecom') })));
      ul.appendChild(mEl('li', null, TR('<b>Banche e finanza</b> (fino a +{n}%): vuole una banca con gli impiegati in città.', { n: M('finance') })));
      ul.appendChild(mEl('li', null, TR('<b>Media</b> (fino a +{n}%): vuole una torre delle telecomunicazioni che copra l\'ufficio; con un ufficio dei media al lavoro le case coperte dalla torre sono più felici (+{h}).', { n: M('media'), h: TELECOM.tvHappy })));
      b.appendChild(ul); }
    b.appendChild(mEl('div', 'man-tip', TR('Ogni prodotto ha un <b>mercato</b>: quanti lavoratori la città riesce ad assorbire. Se troppi uffici fanno la stessa cosa il premio scende: conviene farne fare di diverse. Il mercato del software cresce con le server farm, quello delle telecomunicazioni e dei media con gli abitanti coperti dal segnale, quello delle banche con gli abitanti e con le banche. Lo vedi nel pannello dell\'ufficio e nella finestra Produzione.')));
    b.appendChild(mEl('div', 'man-tip', TR('Senza corrente un ufficio rende la metà, e consuma più corrente e acqua di una fabbrica. Con l\'ufficio in mano vedi quanti lavoratori che hanno studiato ci sono intorno.')));
    b.appendChild(mEl('div', 'man-tip', TR('Nel municipio ci sono due ordinanze per gli uffici: le <b>borse di studio</b> (un quarto di posti in più nelle scuole) e il <b>lavoro da casa</b> (meno auto nell\'ora di punta, ma gli uffici rendono un po\' meno).')));
  } },

  { id: 'telecom', title: 'Telecomunicazioni', icon: 'telecomTower', build(b) {   // telecom.js (0.67.0)
    b.appendChild(mEl('p', null, TR('Case e uffici vogliono <b>telefono e internet</b>: con il <b>segnale</b> le case sono più felici (+{a}), e da {n} abitanti chi resta senza è scontento ({b}). Il segnale lo portano le antenne radio e le torri, nella scheda <b>Telecomunicazioni</b> di Servizi pubblici. Nel pulsante Mappe c\'è la mappa <b>Segnale</b> con le zone coperte.', { a: TELECOM.happy, n: EXPECT.net, b: TELECOM.none })));
    b.appendChild(item('radioMast'));
    b.appendChild(item('telecomTower'));
    b.appendChild(item('serverFarm'));
    b.appendChild(mEl('div', 'man-tip', TR('Antenne e torri <b>disturbano il radiotelescopio</b>: nella sua zona di silenzio ognuna vale come {n} edifici. E senza corrente si spengono: durante un blackout il segnale sparisce.', { n: TELECOM.noise })));
    b.appendChild(mEl('div', 'man-tip', TR('Con il segnale e una server farm gli <b>uffici</b> possono produrre software, telecomunicazioni e media: guarda il capitolo Uffici e grattacieli.')));
  } },

  { id: 'waste', title: 'Rifiuti e riciclaggio', icon: 'landfill', build(b) {
    b.appendChild(mEl('p', null, TR('Da {n} abitanti case e attività fanno <b>spazzatura</b> (le fabbriche di più). Se nessun camion passa a prenderla compare il sacco nero sopra l\'edificio e la gente è meno felice.', { n: WASTE.minPop })));
    b.appendChild(item('landfill'));
    b.appendChild(mEl('p', null, TR('La <b>discarica</b> costa poco e c\'è da subito: i suoi camion verdi fanno il giro delle case entro {r} tile, si fermano davanti, caricano e tornano. Si riempie piano piano ({c} unità). Le case entro {s} tile sentono la puzza.', { r: WASTE_KINDS.landfill.radius, c: WASTE.landfillCap, s: WASTE.smell })));
    b.appendChild(mEl('div', 'man-tip', TR('Quando è piena puoi <b>chiuderla</b> dal pannello ({c}): diventa una collina verde con l\'erba e i tubi del biogas, smette di puzzare e rende più felici le case vicine (+{h}). Oppure la demolisci.', { c: euro(WASTE.closeCost), h: WASTE.happyHill })));
    b.appendChild(item('recycling'));
    b.appendChild(mEl('p', null, TR('Il <b>centro di riciclaggio</b> non si riempie mai: il {p}% dei rifiuti diventa carta, plastica, vetro e metallo e si vende ({m} a unità); gli scarti vanno con un camion in discarica o all\'inceneritore. Quando non ha spazzatura da raccogliere va a riprenderla da una discarica vicina (entro {d} tile) e la svuota piano piano.', { p: Math.round(WASTE.recShare * 100), m: euro(WASTE.recPrice), d: WASTE.mineRange })));
    b.appendChild(item('incinerator'));
    b.appendChild(mEl('p', null, TR('L\'<b>inceneritore</b> non si riempie mai: brucia i rifiuti e fa corrente per la rete elettrica (fino a {o}). Il fumo dà un po\' fastidio alle case entro {s} tile.', { o: POWER.incinerator.out, s: WASTE.smoke })));
    b.appendChild(mEl('div', 'man-tip', TR('All\'inizio basta una discarica lontano dalle case. Quando la città cresce sblocca nei <b>Progressi</b> il riciclaggio (guadagni dai rifiuti) e l\'inceneritore (corrente): così le discariche non riempiono la mappa.')));
  } },

  { id: 'trains', title: 'Treni e tram', icon: 'trainDepot', build(b) {
    b.appendChild(item('rail'));
    b.appendChild(mEl('p', null, TR('I <b>binari</b> si trascinano dritti come le strade: sopra l\'acqua e sopra le strade il ponte si fa da solo (binari e strade non si incrociano mai allo stesso livello). Sotto le colline c\'è il <b>tunnel ferroviario</b>.')));
    b.appendChild(item('railEl'));
    b.appendChild(item('trainStation'));
    b.appendChild(mEl('p', null, TR('La <b>stazione</b> vuole il binario davanti, lungo il marciapiede. Chi abita entro {w} tile va col treno a lavorare vicino alle altre stazioni dello stesso treno; a ogni fermata paga il biglietto ({t} a testa).', { w: TRAIN.walk, t: euro(TRAIN.ticket) })));
    b.appendChild(mEl('p', null, TR('<b>Merci</b>: scegli la stazione come destinazione nel pannello delle attività. I furgoni ce le portano, il treno le carica nei vagoni giusti e le scarica alla stazione dopo; da lì i furgoni le portano alle destinazioni scelte nel pannello della stazione.')));
    b.appendChild(item('trainDepot'));
    b.appendChild(mEl('p', null, TR('Dal <b>deposito</b> escono i treni: il portone deve dare su un binario. Appena costruito si apre la finestra per comporre il primo treno: scegli la locomotiva, attacca i vagoni come vuoi (merci e passeggeri insieme, cambiando l\'ordine) e le fermate. Il treno va da una fermata all\'altra e alla fine torna indietro.')));
    const tab = mEl('table', 'man-table');
    tab.innerHTML = '<tr><th>' + TR('Locomotiva') + '</th><th>km/h</th><th>' + TR('Vagoni') + '</th><th>' + TR('Costo') + '</th><th>' + TR('Manutenzione') + '</th></tr>' +
      Object.entries(LOCOS).map(([k, L]) => '<tr><td>' + TR(L.name) + '</td><td>' + L.kmh + '</td><td>' + L.wagons + '</td><td>' + euro(L.cost) + '</td><td>' + TR('{m} al minuto', { m: euro(TRAIN.upkeep[k]) }) + '</td></tr>').join('');
    b.appendChild(tab);
    b.appendChild(mEl('div', 'man-tip', TR("L'<b>alta velocità</b> va solo sulla ferrovia elettrificata (anche davanti al deposito e alle stazioni) e tira solo le sue carrozze. Due treni non si passano mai attraverso: su un binario solo, se si incontrano, uno torna alla fermata di prima.")));
    b.appendChild(item('tram'));
    b.appendChild(item('tramStop'));
    b.appendChild(mEl('p', null, TR('Il <b>tram</b> va sulla sua via con i fili, tra le case: metti le fermate accanto alla via e un deposito con il portone sulla via del tram. Chi abita entro {w} tile da una fermata va in tram a lavorare vicino alle altre.', { w: TRAIN.tramWalk })));
    b.appendChild(item('airport'));
    b.appendChild(mEl('p', null, TR("L'<b>aeroporto</b> è grande (10x7) e vuole il terreno piano. Nel suo pannello compri gli aerei (fino a {n}): <b>passeggeri</b> (biglietti per la gente della città che viaggia) e <b>cargo</b> (la merce che mandi all'aeroporto con i furgoni). Un aereo parte solo quando lo metti <b>in viaggio</b>: si stacca dalla piazzola, rulla fino alla pista, decolla, vola sopra la mappa, atterra e rientra al gate. Non esce mai dalla mappa.", { n: AIR.max })));
    b.appendChild(mEl('p', null, TR("In <b>Destinazione</b> scegli dove va ogni aereo: un <b>altro aeroporto</b> della città (si vede tutto il viaggio sopra la mappa, con le virate; là si ferma a una piazzola libera, i passeggeri alle 3 porte d'imbarco con il pontile, scarica, carica e torna) oppure il <b>giro sopra la città</b> (vola sopra la città e torna qui: i biglietti si pagano e la merce si vende alla partenza). La merce portata da un aeroporto all'altro finisce nel deposito dell'aeroporto d'arrivo, che la manda con i furgoni alle sue destinazioni.")));
  } },

  { id: 'logistics', title: 'Magazzini e furgoni', icon: 'warehouse', build(b) {
    b.appendChild(item('warehouse'));
    b.appendChild(item('goodsWarehouse'));
    b.appendChild(mEl('p', null, TR("Ogni attività parte con {d} furgoni e nel suo pannello se ne possono comprare altri fino a {w}; escono uno dopo l'altro. Il furgone parte quando ci sono almeno <b>{a} unità</b> e ne porta fino a <b>{b}</b>, poi torna indietro. Le destinazioni si scelgono nel pannello dell'edificio: se ne scegli più di una, ogni merce va alla prima che la accetta e ha posto.", { d: VANS_START, w: VANS_MAX, a: VAN_MIN_LOAD, b: VAN_CAPACITY })));
    b.appendChild(mEl('p', null, TR("<b>Distribuzione per merce</b>: con due o più destinazioni che accettano la stessa merce, nel pannello puoi passare da <b>Automatica</b> a <b>Personalizzata</b> e decidere la percentuale per ognuna con + e − (es. 50% e 50%, oppure 100% a una sola).")));
    b.appendChild(mEl('p', null, TR('Un magazzino rifornisce solo gli edifici che hai scelto come sua uscita (nel suo pannello): da lì fabbriche e negozi chiedono prima quello che gli manca. Il supermercato lascia la precedenza alle fabbriche per le merci che loro trasformano (es. la farina va prima al panificio).')));
    b.appendChild(mEl('p', null, TR('In un magazzino una merce sola occupa al massimo <b>metà</b> dello spazio e resta sempre posto per un carico delle altre: così troppo grano non blocca la farina e il pane. Un magazzino che accetta una merce sola si riempie tutto.')));
    b.appendChild(mEl('div', 'man-tip', TR("Nel pannello del magazzino puoi scegliere cosa accetta (clic sulle merci) e un'uscita verso altri edifici. Due magazzini non possono mandarsi la merce a vicenda.")));
  } },

  { id: 'shops', title: 'Negozi, vendite e soldi', icon: 'supermarket', build(b) {
    b.appendChild(mEl('p', null, TR('I clienti di un negozio sono gli abitanti delle case vicine. Per ogni cosa venduta incassi il <b>{n}%</b> del prezzo come tasse.', { n: Math.round(taxRate() * 100) })));
    for (const [k, S] of Object.entries(SHOPS)) {
      if (k === 'hypermarket') { b.appendChild(item(k, TR('Il supermercato grande: vende la stessa merce del supermercato a chi abita entro {r} tile e serve il doppio dei clienti. Ha {s} posti negli scaffali.', { r: S.radius, s: CAPS.hypermarket.store }))); continue; }
      if (k === 'mall') { b.appendChild(item(k, TR('Vende tutto quello che vendono supermercato, negozio di abbigliamento e mercato dell\'arredamento, a chi abita entro {r} tile. Le merci arrivano con i furgoni come negli altri negozi.', { r: S.radius }))); continue; }
      b.appendChild(item(k, TR('Clienti entro {n} tile.', { n: S.radius })));
      const row = mEl('div', 'chain-row');
      for (const g of Object.keys(GOODS).filter(g => shopOf(g) === k)) {
        const chip = goodChip(g);
        chip.appendChild(mEl('span', 'pr', ' ' + GOODS[g].price + ' €'));
        row.appendChild(chip);
      }
      b.appendChild(row);
    }
    b.appendChild(mEl('div', 'man-tip', TR("Le merci senza prezzo (grano, animali, tronchi, cotone, lana, filati, tessuti, carbone, petrolio) non si vendono: servono alle fabbriche. Latte, farina e legname si vendono anche così, ma se c'è una fabbrica che li usa vanno prima a lei.")));
    b.appendChild(mEl('h4', null, TR('Ordini delle altre città')));
    b.appendChild(mEl('p', null, TR('Da {n} abitanti, ogni qualche minuto una città vicina chiede una merce che fai già, con un premio e un tempo per consegnarla. Le richieste arrivano nella finestra <b>Ordini</b> (tasto O): accetti o rifiuti. Per consegnare costruisci un <b>Centro spedizioni</b> collegato alla strada principale: quando accetti un ordine chi fa quella merce ce la manda da solo (lo cambi nel pannello). Il centro prende solo quello che gli ordini chiedono e i suoi camion lo portano fuori città. Finito in tempo ti pagano tutto il premio, se scade solo metà del valore di quello che è arrivato.', { n: ORDERS.minPop })));
    b.appendChild(item('exportHub'));
  } },

  // Tabella di tutte le merci (richiesta dell'utente): chi le fa, quanto e ogni quanti secondi,
  // dove si vendono, a che prezzo e quanto incassi. Tutto preso dai dati del gioco.
  { id: 'table', title: 'Tabella dei prodotti', icon: 'supermarket', build(b) {
    const tax = g => Math.max(1, Math.round(GOODS[g].price * taxRate()));
    const usedBy = g => [...new Set(Object.entries(RECIPES).filter(([, rs]) => rs.some(r => r.in[g])).map(([k]) => k)
      .concat(Object.entries(POWER).filter(([, P]) => P.fuel === g).map(([k]) => k)))];
    const sells = g => {   // dove si vende, oppure a chi serve
      const shop = GOODS[g].price ? shopOf(g) : null;
      if (shop) return { where: BUILDINGS[shop].name, price: euro(GOODS[g].price), tax: euro(tax(g)) };
      const u = usedBy(g).map(k => BUILDINGS[k].name);
      return { where: u.length ? TR('non si vende: serve a {list}', { list: u.join(', ') }) : TR('non si vende'), price: '-', tax: '-' };
    };
    const cell = (tr, html, cls) => { const td = mEl('td', cls, html); tr.appendChild(td); return td; };
    const goodCell = (tr, g) => { const td = mEl('td', 'tg'); td.append(mImg(GOOD_ICONS[g]), document.createTextNode(' ' + GOODS[g].name)); tr.appendChild(td); };
    const table = (heads) => {
      const t = mEl('table', 'man-table'), hr = mEl('tr');
      for (const h of heads) hr.appendChild(mEl('th', null, h));
      t.appendChild(hr); b.appendChild(t); return t;
    };
    b.appendChild(mEl('p', null, TR('Tempi con tutto il personale (con meno lavoratori va più piano; con la corrente fino al {n}% più veloce). "Ti dà" = tasse che incassi per ogni pezzo venduto ({t}% del prezzo).', { n: Math.round(GRID.boost * 100), t: Math.round(taxRate() * 100) })));
    // 1) materie prime
    b.appendChild(mEl('h3', null, TR('Materie prime')));
    const t1 = table([TR('Merce'), TR('Chi la produce'), TR('Quanto'), TR('Ogni'), TR('Si vende'), TR('Prezzo'), TR('Ti dà')]);
    const raw = (g, who, qty, every) => {
      const tr = mEl('tr'), s2 = sells(g);
      goodCell(tr, g); cell(tr, who); cell(tr, qty); cell(tr, TR('{s} s', { s: every }), 't');
      cell(tr, s2.where); cell(tr, s2.price, 'num'); cell(tr, s2.tax, 'num');
      t1.appendChild(tr);
    };
    for (const g of Object.keys(CROPS)) raw(g, BUILDINGS.farm.name, TR('{n} per campo', { n: FARM.yieldPerField }), FARM.cycleSec);
    for (const L of Object.values(LIVESTOCK)) for (const [g, q] of Object.entries(L.out)) raw(g, BUILDINGS.livestock.name + ' (' + L.animal.toLowerCase() + ')', String(q), L.every);
    for (const [k, F] of Object.entries(FORESTRY)) for (const [g, q] of Object.entries(F.out)) raw(g, BUILDINGS[k].name, TR('{n} (con {t} alberi intorno)', { n: q, t: F.trees }), F.every);
    for (const [k, O] of Object.entries(OIL)) for (const [g, q] of Object.entries(O.out)) raw(g, BUILDINGS[k].name, TR('fino a {n} (giacimento pieno)', { n: q }), O.every);
    for (const [k, O] of Object.entries(MINING)) for (const [g, q] of Object.entries(O.out)) raw(g, BUILDINGS[k].name, TR('fino a {n} (giacimento pieno)', { n: q }), O.every);
    for (const [k, O] of Object.entries(FISHING)) for (const [g, q] of Object.entries(O.out)) raw(g, BUILDINGS[k].name, String(q), O.every);
    // 2) prodotti lavorati
    b.appendChild(mEl('h3', null, TR('Prodotti lavorati')));
    const t2 = table([TR('Merce'), TR('Dove si fa'), TR('Con'), TR('Ogni'), TR('Si vende'), TR('Prezzo'), TR('Ti dà')]);
    for (const [k, rs] of Object.entries(RECIPES)) for (const r of rs) {
      const tr = mEl('tr'), s2 = sells(r.out);
      goodCell(tr, r.out); cell(tr, BUILDINGS[k].name);
      cell(tr, Object.entries(r.in).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(' + '));
      cell(tr, TR('{s} s', { s: PRODUCE_TICK[k] }), 't');
      cell(tr, s2.where); cell(tr, s2.price, 'num'); cell(tr, s2.tax, 'num');
      t2.appendChild(tr);
    }
    // 3) negozi
    b.appendChild(mEl('h3', null, TR('Negozi')));
    const t3 = table([TR('Negozio'), TR('Clienti entro'), TR('Ogni'), TR('Quanti comprano')]);
    for (const [k, S] of Object.entries(SHOPS)) {
      const tr = mEl('tr');
      cell(tr, BUILDINGS[k].name); cell(tr, TR('{n} tile', { n: S.radius })); cell(tr, TR('{s} s', { s: S.tick }));
      cell(tr, TR('{p}% degli abitanti vicini, 1 pezzo a testa', { p: Math.round(S.buyRate * 100) }));
      t3.appendChild(tr);
    }
    b.appendChild(mEl('div', 'man-tip', TR('Trasporto: un furgone porta fino a {v} unità (parte con almeno {m}), una nave fino a {s}.', { v: VAN_CAPACITY, m: VAN_MIN_LOAD, s: SHIP_CAPACITY })));
  } },

  { id: 'progress', title: 'Progressi e sblocchi', icon: 'factory', build(b) {
    b.appendChild(mEl('p', null, TR("In una mappa nuova hai solo le cose di base. Apri la finestra <b>Progressi</b> con il tasto <span class=\"man-key\">P</span> (o il pulsante in alto) e paga per sbloccare nuove strade, colture e industrie. Alcune ne vogliono prima un'altra: ad esempio il panificio vuole la fabbrica alimentare. Il tasto <span class=\"man-key\">I</span> sblocca tutto (per provare il gioco).")));
    for (const sector of [...new Set(UNLOCKS.map(u => u.sector))]) {
      b.appendChild(mEl('h4', null, sector));
      const row = mEl('div', 'chain-row');
      UNLOCKS.filter(u => u.sector === sector).forEach((u, i) => {
        if (i) row.appendChild(mEl('span', 'pl', '·'));
        const s = mEl('span', 'gd');
        s.append(mImg(u.tools ? ICONS[u.tools[0]] : GOOD_ICONS[u.crops[0]]), document.createTextNode(unlockName(u) + ' ' + euro(u.cost) + (isUnlocked(u.id) ? ' ✓' : '')));
        row.appendChild(s);
      });
      b.appendChild(row);
    }
    b.appendChild(mEl('div', 'man-tip', TR('Uno strumento bloccato nella barra ha il lucchetto: cliccandolo si apre direttamente la finestra Progressi.')));
  } },

  { id: 'terrain', title: 'Terreno e demolizione', icon: 'demolish', build(b) {
    for (const id of ['demolish', 'raise', 'lower', 'level']) b.appendChild(item(id));
    b.appendChild(mEl('p', null, TR("Il terreno si modella solo dove non ci sono strade o edifici. A quota 0 diventa acqua. Si costruisce anche in montagna, ma fattorie e la maggior parte degli allevamenti vogliono l'erba.")));
  } },

];

function renderManual() {
  const nav = document.getElementById('manual-nav'), body = document.getElementById('manual-body');
  nav.textContent = ''; body.textContent = '';
  for (const ch of MANUAL) {
    const btn = mEl('button', ch.id === manualPage ? 'active' : null);
    btn.dataset.page = ch.id;
    btn.append(mImg(ICONS[ch.icon]), document.createTextNode(ch.title));
    btn.addEventListener('click', () => { manualPage = ch.id; renderManual(); });
    nav.appendChild(btn);
  }
  const ch = MANUAL.find(c => c.id === manualPage) || MANUAL[0];
  body.appendChild(mEl('h3', null, ch.title));
  ch.build(body);
  body.scrollTop = 0;
}

function initManual() {
  document.getElementById('manual-close').addEventListener('click', closeManual);
  document.getElementById('manual-btn').addEventListener('click', e => { e.target.blur(); toggleManual(); });
  document.getElementById('manual').addEventListener('mousedown', e => { if (e.target.id === 'manual') closeManual(); });
}
