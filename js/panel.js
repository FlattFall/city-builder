// ---------- Pannello degli edifici e modalità campi ----------
// Con la Mano, un clic su un edificio apre il suo pannello:
//  - Casa: abitanti e lavoro
//  - Fattoria: coltura, campi, crescita, inventario, dove mandare il raccolto
//  - Magazzino: scorte e cosa accetta (griglia di immagini)
//  - Fabbrica / Panificio: ricette attivabili, materie prime, prodotti, dove mandarli
//  - Supermercato: clienti, merce sugli scaffali, vendite e tasse
let panelTimer = 0;
let panelLive = [];      // funzioni che aggiornano numeri e barre senza ricostruire i pulsanti
let panelShape = '';     // quando cambia (nuovo edificio, coltura, ...) il pannello si ricostruisce

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// testo che si aggiorna da solo
function liveText(tag, cls, fn) {
  const e = el(tag, cls, fn());
  panelLive.push(() => { const t = fn(); if (e.textContent !== t) e.textContent = t; });
  return e;
}

function bar(valueFn, max) {
  const b = el('div', 'pbar');
  const f = el('div', 'pbar-fill');
  const upd = () => { f.style.width = Math.round(100 * Math.min(1, valueFn() / (typeof max === 'function' ? max() : max))) + '%'; };
  upd(); panelLive.push(upd);
  b.appendChild(f);
  return b;
}

function goodImg(g, cls) {
  const i = el('img', cls || 'gicon');
  i.src = GOOD_ICONS[g]; i.alt = GOODS[g].name; i.title = GOODS[g].name;
  return i;
}

// elenco di merci con icona e quantità (che si aggiorna)
function goodsList(mapFn, emptyText) {
  const box = el('div', 'pgoods');
  const keys = Object.keys(mapFn());
  if (!keys.length) box.appendChild(el('div', 'pnote', emptyText));
  for (const g of keys) {
    const row = el('div', 'pgood');
    row.append(goodImg(g), el('span', null, GOODS[g].name), liveText('b', null, () => String(mapFn()[g] || 0)));
    box.appendChild(row);
  }
  return box;
}

// cosa determina la forma del pannello (se cambia si ricostruisce)
function panelShapeOf(b) {
  if (!b) return '';
  const others = [...game.buildings.values()].filter(w => !isHome(w)).map(w => w.id).join(',');
  return [b.id, !!b.dmg, b.crop, b.animal, b.name, JSON.stringify(b.dests || []), b.fields, others, isHome(b) && b.residents >= houseCap(b), !!b.unreachable, accessTiles(b).length,
    !!b.incoming, Object.keys(b.store || {}).join(), Object.keys(b.input || {}).join(),
    JSON.stringify(b.accept || {}), JSON.stringify(b.recipes || {}), JSON.stringify(b.split || {}), b.vans || 0, b.level || 0,
    isHome(b) ? JSON.stringify(b.happyWhy || {}) + (b.hlevel || 1) : '', b.kind === 'bank' ? BANK.loans.map(a => +loanAllowed(a)).join('') + +bankWorks() : '', b.kind === 'townHall' ? JSON.stringify(cityHappyWhy()) + taxRate() + (typeof protestShape === 'function' ? protestShape() : '') : '', b.variant | 0, b.look | 0, b.prod || '', b.kind === 'pitch' ? (b.players || 0) > 0 : '', b.closed ? 1 : 0, b.kind === 'trainDepot' || isTrainStop(b) ? (game.trains || []).map(t => t.id + t.loco + t.wagons.join() + t.stops.join()).join(';') : '',
    b.fire ? 'fire' : '', b.kind === 'airport' ? (b.planes || []).map(p => p.id + (p.active ? 1 : 0) + (p.dest || '')).join(';') + '|' + [...game.buildings.values()].filter(d => d.kind === 'airport').length : ''].join('|');
}

function openBuildingPanel(b) {
  if (game.selected !== b.id) subOpen = null;
  game.selected = b.id;
  document.getElementById('panel').hidden = false;
  renderPanel();
  requestDraw();
}

function closePanel() {
  closeSubpanel();
  game.selected = null;
  document.getElementById('panel').hidden = true;
  requestDraw();
}

function panelIsOpen() { return !document.getElementById('panel').hidden; }

function onBuildingRemoved(b) {
  if (typeof parkingOnBuildingRemoved === 'function') parkingOnBuildingRemoved(b);
  if (game.selected === b.id) closePanel();
  for (const o of game.buildings.values()) if (o.split && o.dests) { o.dests = o.dests.filter(id => game.buildings.has(id)); cleanSplit(o); }
}

// Destinazioni possibili per la merce di un edificio, con raggiungibilità su strada
const destGroupOpen = new Map();   // gruppi delle destinazioni aperti/chiusi (edificio:tipo)
function destChoices(b) {
  const from = accessTiles(b);
  return [...game.buildings.values()].filter(w => w !== b && destKindsOf(b).includes(w.kind))
    .map(w => { if (bySea(b, w)) return { w, ok: !!waterRoute(shipStarts(b), dockTiles(w)), sea: true }; const ok = !!findRoute(from, accessTiles(w)); return { w, ok, motor: !ok && blockedByMotorway(from, accessTiles(w)) }; });
}

// ---------- Pannello semplice (richiesta dell'utente: prima era troppo pieno di informazioni) ----------
// In alto una riga di stato (va tutto bene, o il problema più importante con "Come fare?"), poi tre numeri
// (lavoratori, livello, furgoni) e due schede: Produzione (cosa entra -> cosa esce) e Spedizioni
// (solo le destinazioni scelte, le altre con "+ Aggiungi destinazione"). Le spiegazioni lunghe stanno nel Manuale.
const panelTab = {};          // scheda aperta per tipo di edificio: 'prod' o 'ship'
let destPickOpen = false;     // elenco "+ Aggiungi destinazione" aperto
const STATUS_TITLE = { overload: 'Al limite', fault: 'Guasta', noDest: 'Nessuna destinazione', noWorkers: 'Senza lavoratori', fewWorkers: 'Pochi lavoratori', noRoad: 'Nessuna strada', full: 'Deposito pieno',
  noInput: 'Mancano materie prime', empty: 'Scaffali vuoti', noWater: 'Senza acqua', noSewage: 'Manca lo scarico', noPower: 'Senza corrente', theft: 'Furto!', unhappy: 'Abitanti scontenti', fire: 'Incendio!', sick: 'Qualcuno sta male', trash: 'Spazzatura da raccogliere' };
const statusIconUrl = {};
function statusIcon(st) {
  if (!statusIconUrl[st]) { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.scale(2, 2); drawStatusIcon(x, st, 8, 8, true); statusIconUrl[st] = c.toDataURL(); }
  return statusIconUrl[st];
}
function hasShipping(b) { return !!b.dests && destKindsOf(b).length > 0; }
// la spiegazione del problema (quella che prima stava sempre scritta nel pannello)
function statusHelp(b, st) {
  if (BUILDINGS[b.kind].apark && typeof apStatusHelp === 'function') { const m = apStatusHelp(b, st); if (m) return m; }   // parco divertimenti (amuse.js)
  if (st === 'noWorkers' || st === 'fewWorkers') {
    const J = jobsNear(b);
    if (!J.homes) return TR('Nessuna casa entro {n} tile: costruisci delle case qui vicino (o portaci la gente con il bus).', { n: J.R });
    if (J.req) return officeStatusHelp(b, J);   // uffici: ci lavora solo chi ha studiato (offices.js)
    if (!J.free) return TR('Le case qui vicino (entro {n} tile) lavorano già tutte: costruisci altre case vicino.', { n: J.R });
    return TR('Servono abitanti che vivano entro {n} tile per lavorare qui.', { n: J.R });
  }
  if (st === 'noDest') return TR('La merce è pronta ma non ha dove andare: nella scheda Spedizioni premi "+ Aggiungi destinazione" (un magazzino, una fabbrica o un negozio).');
  if (st === 'noRoad' && b.kind === 'trainStation') return TR('Davanti alla stazione (lungo il marciapiede) serve un binario.');
  if (st === 'noRoad' && b.kind === 'metroStation') return TR('Accanto alla stazione serve una strada: la gente ci arriva a piedi.');
  if (st === 'noRoad' && b.kind === 'tramStop') return TR('Accanto alla fermata serve la via del tram.');
  if (st === 'noRoad' && b.kind === 'trainDepot') return TR('Davanti al portone del deposito serve un binario o la via del tram.');
  if (st === 'noRoad') return !isHome(b) ? TR("L'entrata non è collegata a una strada.") : !accessTiles(b).length ? TR('Nessuna strada accanto alla casa.') : TR('Non è collegata alla strada principale.');
  if (st === 'trash') return TR('La spazzatura si accumula e nessun camion passa a prenderla: costruisci una discarica (o un centro di riciclaggio) con la strada fin qui.');
  if (st === 'full' && b.kind === 'landfill') return TR('Discarica piena: chiudila (diventa una collina verde), demoliscila o costruiscine un\'altra. Un centro di riciclaggio vicino la svuota piano piano.');
  if (st === 'full' && b.kind === 'recycling') return TR('Troppi scarti: serve una discarica o un inceneritore.');
  if (st === 'full' && WH_KINDS.has(b.kind)) return TR('Una merce ha riempito la sua parte del magazzino: resta posto solo per le altre. Mandala a chi la usa, producine meno o costruisci un altro magazzino.');
  if (st === 'full') return b.kind === 'farm' ? TR('Inventario pieno: la crescita è ferma.') : isProcessor(b) ? TR('Deposito prodotti pieno: scegli dove mandarli.') : TR('Deposito pieno: scegli dove mandare la merce.');
  if (st === 'damaged') return TR('Danneggiato da un evento: non lavora finché non si ripara (da solo, o subito con il pulsante qui sotto).');
  if (st === 'overload') return TR('Collo di bottiglia: questa sottostazione fa passare al massimo {n} di corrente e al quartiere ne serve di più (o le sue centrali ne fanno di più di quanta ne può uscire). Metti un\'altra sottostazione sullo stesso quartiere vicino a un traliccio, una centrale vicino alle case, oppure le batterie d\'emergenza.', { n: ELEC.subCap });
  if (st === 'fault') return TR('Guasto: la centrale è ferma per la riparazione. Con tutti i tecnici e una caserma dei pompieri vicina i guasti sono rari.');
  if (st === 'noInput') {
    if (b.kind === 'busStop') return TR('🚌 Nessun deposito dei bus raggiunge questa fermata per strada.');
    if (b.kind === 'taxiDepot') return TR('🚕 I taxi non hanno chi portare: serve un aeroporto o una stazione dei treni entro {n} tile dal deposito.', { n: TAXI.radius });
    if (b.kind === 'ferryTerminal') return TR('⛴ Il traghetto non ha dove andare: serve un altro terminal sulla stessa acqua (sceglilo come destinazione nel pannello).');
    if (b.kind === 'metroStation') return TR('🚇 Nessuna linea della metro ci passa: collega la stazione con le gallerie e aggiungila a una linea del deposito (servono almeno 2 stazioni).');
    if (POWER[b.kind] && POWER[b.kind].fuel) return TR('Senza carbone è spenta: mandalo qui dalla carbonaia o mettilo in un magazzino merci.');
    const L = natureOf(b);
    if (L && L.trees) return TR('Nessun bosco vicino: mettila accanto a una foresta.');
    return TR('Mancano materie prime: mandale qui da una fattoria o mettile in un magazzino.');
  }
  if (st === 'empty') return TR('Scaffali vuoti: mandagli merce o mettila in un magazzino.');
  if (st === 'fire') return b._truck ? TR('Brucia: i vigili del fuoco stanno arrivando.') : b.fire && b.fire.noRoad ? TR('Brucia, ma i vigili del fuoco non ci arrivano: collega con una strada la caserma all\'entrata dell\'edificio.') : fireStationsAll(b).length ? TR('Brucia e non lavora. Nessuna caserma copre questa zona: chiama i vigili del fuoco con il pulsante qui sotto (arrivano da lontano) o costruiscine una più vicina.') : TR('Brucia e non lavora. Costruisci i vigili del fuoco entro {n} tile: senza, il fuoco passa agli edifici accanto.', { n: FIRE.radius });
  if (st === 'sick') return b.sick && b.sick.amb ? TR("Qualcuno sta male: l'ambulanza sta arrivando.") : TR("Qualcuno sta male e nessuna ambulanza arriva: costruisci un ospedale entro {n} tile, altrimenti muore.", { n: HEALTH.radius });
  if (st === 'theft') return b.theftCop ? TR('Un ladro ha colpito qui: la polizia sta arrivando.') : TR('Un ladro ha colpito qui. Costruisci una stazione di polizia vicino (entro {n} tile): i furti calano e i ladri vengono arrestati.', { n: POLICE.smallRadius });
  if (st === 'unhappy') {
    const why = b.happyWhy || {};
    const worst = Object.keys(why).filter(k => why[k] < 0).sort((p, q) => why[p] - why[q]).slice(0, 3).map(k => TR(HAPPY_LABELS[k]).toLowerCase());
    return TR('Qui la gente è scontenta ({list}). Se resta così, nessuno viene ad abitarci e chi c\'è se ne va.', { list: worst.join(', ') || '-' });
  }
  if (st === 'noSewage') {
    return TR("🚽 L'acqua c'è, ma manca lo scarico delle acque sporche (o non basta per tutti): costruisci uno scarico in riva al mare e collegalo con i tubi alle stesse strade.") + ' ' + (isHome(b) ? TR('La casa si riempie solo fino a {n} abitanti.', { n: houseCap(b) }) : TR('Lavora più piano ({n}%).', { n: Math.round(WATER.drySpeed * 100) }));
  }
  if (st === 'noWater') {
    if (b.kind === 'sewage') return TR("Non collegato: trascina un tubo dell'acqua fino a una strada.");
    if (b.kind === 'waterWell' || b.kind === 'waterPlant') return TR('Non collegata: serve una strada accanto.');
    const n = waterNetOf(b);
    const why = b.wnet == null ? TR('collegala a una strada (i tubi sono sotto le strade)')
      : !n || !n.supply ? TR("serve un pozzo dell'acqua o un depuratore collegato alle stesse strade")
      : !n.sewer ? TR('serve uno scarico delle acque sporche collegato alle stesse strade')
      : TR("l'acqua non basta per tutti e restano senza gli ultimi edifici costruiti: servono altri pozzi (o un depuratore) e scarichi");
    return TR('💧 Senza acqua: {why}.', { why }) + ' ' + (isHome(b) ? TR('La casa si riempie solo fino a {n} abitanti.', { n: houseCap(b) }) : TR('Lavora più piano ({n}%).', { n: Math.round(WATER.drySpeed * 100) }));
  }
  if (st === 'noPower') {
    if (b.kind === 'substation') return b.hv == null ? TR('Manca il traliccio: mettine uno entro {n} tile.', { n: ELEC.linkRange }) : TR('Non collegata alla bassa tensione: mettila accanto a una strada o a un palo della luce entro {n} tile.', { n: ELEC.poleReach });
    if (POWER[b.kind]) return TR('Non collegata: serve una strada accanto o un palo della luce entro {n} tile.', { n: ELEC.poleReach });
    const why = typeof powerWhy === 'function' ? powerWhy(b) : null;   // limiti della rete (powergrid.js)
    if (why) return why;
    return b.lv == null ? TR('⚡ Senza corrente: collegala a una strada (i cavi sono sotto le strade) o a un palo della luce.') : TR('⚡ Senza corrente: la sua rete non ha centrali né collegamento fuori mappa.');
  }
  return '';
}
// titolo dello stato: per fermate, stazioni e taxi "Mancano materie prime" e "Nessuna strada" non avevano senso (25/12)
function statusTitle(b, st) {
  if (st === 'noInput') {
    if (['busStop', 'tramStop', 'metroStation', 'trainStation'].includes(b.kind)) return TR('Nessuna linea passa di qui');
    if (b.kind === 'ferryTerminal') return TR(STATUS_TITLE.noDest);
    if (b.kind === 'taxiDepot') return TR('Nessun cliente nella zona');
  }
  if (st === 'noRoad' && ['tramStop', 'trainStation', 'trainDepot'].includes(b.kind)) return TR('Manca il binario');
  return TR(STATUS_TITLE[st]);
}
function statusSection(box, b) {
  const row = el('div', 'pstatus'), img = el('img', 'pstatus-ic'), txt = el('span', 'pstatus-txt'), fix = el('button', 'pfix', TR('Come fare?'));
  const help = el('div', 'pnote phelp');
  let open = false;
  const upd = () => {
    if (b.build) {   // cantiere (construction.js)
      row.className = 'pstatus warn'; img.hidden = true; fix.hidden = true; help.hidden = true;
      const t = TR('In costruzione: {p}% (ancora circa {s} s)', { p: Math.floor(buildProgress(b) * 100), s: Math.max(1, Math.ceil(b.build.d - b.build.t)) });
      if (txt.textContent !== t) txt.textContent = t;
      return;
    }
    const st = buildingStatus(b);
    row.className = 'pstatus ' + (st ? 'warn' : 'ok');
    img.hidden = !st; if (st) img.src = statusIcon(st);
    const t = st ? statusTitle(b, st) : isHome(b) || BUILDINGS[b.kind].infra ? '✓ ' + TR('Tutto a posto') : '✓ ' + TR('Al lavoro: tutto a posto');
    if (txt.textContent !== t) txt.textContent = t;
    fix.hidden = !st;
    const h = st ? statusHelp(b, st) : '';
    if (help.textContent !== h) help.textContent = h;
    help.hidden = !st || !open;
  };
  fix.addEventListener('click', () => { open = !open; upd(); });
  row.append(img, txt, fix);
  upd(); panelLive.push(upd);
  box.append(row, help);
}
// tre numeri: lavoratori, livello (con Migliora), furgoni (con +)
function chipsSection(box, b) {
  const items = [];
  const chip = (label, valFn, btn) => { const c = el('div', 'pchip'); c.append(el('span', null, label), liveText('b', null, valFn)); if (btn) c.appendChild(btn); items.push(c); return c; };
  if (jobsOf(b)) chip(TR('Lavoratori'), () => (b.workers || 0) + '/' + jobsOf(b)).title = TR('Con {n} lavoratori lavora già a pieno ritmo; i posti in più danno fino al {p}% in più.', { n: jobsBase(b), p: Math.round(JOB_BONUS * 100) });
  if (canUpgrade(b)) {
    const lv = b.level || 0;
    let up = null;
    if (lv < UPGRADE.max) {
      up = el('button', 'pbuy pupgrade', TR('Migliora'));
      up.appendChild(el('small', 'pcost', money(upgradeCost(b))));
      up.title = SCHOOLS[b.kind] ? TR('Ampliamento: poi ha {n} posti', { n: Math.floor(SCHOOLS[b.kind].seats * UPGRADE.speed[lv + 1] * lawFx('seats')) })
        : TR('Poi lavora a velocità x{n}', { n: UPGRADE.speed[lv + 1].toLocaleString(LOCALE()) }) + (b.kind === 'livestock' ? ' - ' + TR('più animali') : '');
      up.addEventListener('click', () => { const r = buyUpgrade(b); if (r.msg) toast(r.msg); renderPanel(); });
    }
    chip(TR('Livello'), () => '★'.repeat(lv) + '☆'.repeat(UPGRADE.max - lv), up).classList.add('pstars');
  }
  if (hasShipping(b)) {
    const ship = BUILDINGS[b.kind].water;
    let buy = null;
    if (vanCount(b) < VANS_MAX) {
      buy = el('button', 'pbuy', '+ ' + TR('Compra'));
      buy.appendChild(el('small', 'pcost', money(VAN_PRICE)));
      buy.title = TR(ship ? '+ Compra una nave ({m})' : '+ Compra un furgone ({m})', { m: money(VAN_PRICE) });
      buy.addEventListener('click', () => { const r = buyVan(b); if (r.msg) toast(r.msg); b.retry = 0; renderPanel(); });
    }
    chip(TR(ship ? 'Navi' : 'Furgoni'), () => vanCount(b) + '/' + VANS_MAX, buy);
  }
  if (!items.length) return;
  const row = el('div', 'pchips');
  row.style.gridTemplateColumns = 'repeat(' + items.length + ', 1fr)';
  row.append(...items);
  box.appendChild(row);
}
// cosa entra -> cosa esce
function flowBox(left, right) {
  const f = el('div', 'pflow');
  const a = el('div', 'pflow-col'), c = el('div', 'pflow-col');
  a.appendChild(left); c.appendChild(right);
  f.append(a, el('span', 'parrow', '→'), c);
  return f;
}
// barra con due scritte sotto (a sinistra e a destra), che si aggiornano
function barWithLabels(valueFn, max, leftFn, rightFn) {
  const w = el('div');
  w.appendChild(bar(valueFn, max));
  const l = el('div', 'pbarlbl');
  l.append(liveText('span', null, leftFn), liveText('span', null, rightFn || (() => '')));
  w.appendChild(l);
  return w;
}
// pulsante con solo l'icona (il nome compare passando sopra; resta nascosto nel testo per chi non vede)
function iconChoice(g, name, cls) {
  const btn = el('button', 'pchoice picon' + (cls ? ' ' + cls : ''));
  btn.title = name;
  btn.append(goodImg(g), el('span', 'psr', name));
  return btn;
}

// Spedizioni: le destinazioni scelte (con distanza e ✕), "+ Aggiungi destinazione" con le altre divise per tipo,
// i furgoni (verde = in viaggio) e, se due destinazioni prendono la stessa merce, le percentuali
function shipSection(box, b) {
  const choices = destChoices(b);
  const setDests = ids => { b.dests = ids; cleanSplit(b); b.retry = 0; b.status = ''; game.dirty = true; renderPanel(); };
  const distOf = w => Math.round(Math.hypot(w.ax - b.ax, w.ay - b.ay));
  const whereText = ({ w, ok, sea, motor }) => ok ? TR('{n} tile', { n: distOf(w) }) : sea ? TR("nessuna via d'acqua") : motor ? TR("l'autostrada non si attraversa") : TR('nessuna strada');
  const chosen = b.dests.map(id => choices.find(ch => ch.w.id === id)).filter(Boolean);
  const goods = goodsOut(b), one = goods.length === 1 && b.split && b.split[goods[0]];
  if (!chosen.length) box.appendChild(el('div', 'pnote', TR('Nessuna destinazione: la merce resta qui.')));
  for (const ch of chosen) {
    const row = el('div', 'pdest-row' + (ch.ok ? '' : ' bad'));
    const ic = el('img'); ic.src = ICONS[ch.w.kind] || ''; ic.alt = '';
    row.append(ic, el('span', 'pdest-name', buildingName(ch.w) + (ch.sea ? ' 🚢' : '')), el('small', null, whereText(ch)));
    if (one) row.appendChild(el('b', 'pdest-pct', (one[ch.w.id] || 0) + '%'));
    const x = el('button', 'pdest-x', '✕'); x.title = TR('Togli');
    x.addEventListener('click', () => setDests(b.dests.filter(id => id !== ch.w.id)));
    row.appendChild(x);
    box.appendChild(row);
    if (ch.motor) box.appendChild(el('div', 'pnote', TR("Per arrivarci bisogna passare dall'altra parte dell'autostrada: trascina una strada sopra l'autostrada (il cavalcavia si fa da solo) oppure passa sotto con un tunnel.")));
  }
  const others = choices.filter(ch => !b.dests.includes(ch.w.id));
  if (others.length) {
    const open = destPickOpen || !chosen.length;
    const add = el('button', 'padd' + (open ? ' open' : ''), TR('+ Aggiungi destinazione'));
    add.addEventListener('click', () => { destPickOpen = !open; renderPanel(); });
    box.appendChild(add);
    if (open) {
      const pick = el('div', 'ppick');
      const byKind = new Map();
      for (const ch of others) { if (!byKind.has(ch.w.kind)) byKind.set(ch.w.kind, []); byKind.get(ch.w.kind).push(ch); }
      for (const [kind, group] of byKind) {
        group.sort((p, q) => distOf(p.w) - distOf(q.w));
        const head = el('div', 'ppick-head'); const ic = el('img'); ic.src = ICONS[kind] || ''; ic.alt = '';
        head.append(ic, el('span', null, BUILDINGS[kind].name));
        if (group.length > 1) {
          const all = el('button', 'pgroup-all', TR('Tutti'));
          all.addEventListener('click', () => setDests([...new Set(b.dests.concat(group.filter(ch => ch.ok).map(ch => ch.w.id)))]));
          head.appendChild(all);
        }
        pick.appendChild(head);
        for (const ch of group) {
          const it = el('button', 'pchoice pdest' + (ch.ok ? '' : ' bad'));
          it.append(el('span', 'pdest-name', buildingName(ch.w) + (ch.sea ? ' 🚢' : '')), el('span', 'pdest-dist', whereText(ch)));
          it.addEventListener('click', () => { destPickOpen = false; setDests(b.dests.concat(ch.w.id)); });
          pick.appendChild(it);
        }
      }
      box.appendChild(pick);
    }
  } else if (!choices.length) box.appendChild(el('div', 'pnote', TR('Costruisci {list}.', { list: destKindsOf(b).map(k => BUILDINGS[k].name.toLowerCase()).join(', ') })));
  // furgoni: un rettangolino per ognuno (verde = in viaggio), i posti liberi tratteggiati
  const vr = el('div', 'pvanrow');
  vr.appendChild(el('span', null, TR(BUILDINGS[b.kind].water ? 'Navi' : 'Furgoni') + ':'));
  const boxes = [];
  for (let i = 0; i < VANS_MAX; i++) { const v = el('i', 'pvan'); boxes.push(v); vr.appendChild(v); }
  const info = el('small');
  vr.appendChild(info);
  const upd = () => {
    const out = vehicles.filter(v => v.from === b.id).length, n = vanCount(b);
    boxes.forEach((v, i) => { v.className = 'pvan' + (i >= n ? ' empty' : i < out ? ' out' : ''); });
    const t = b.status || (out ? TR('{n} in viaggio', { n: out }) : b.dests.length ? TR('Il furgone parte con almeno {n} unità', { n: VAN_MIN_LOAD }) : '');
    if (info.textContent !== t) info.textContent = t;
  };
  upd(); panelLive.push(upd);
  box.appendChild(vr);
  // percentuali: solo quando due destinazioni accese prendono la stessa merce
  if (goods.some(g => b.dests.filter(id => { const w = game.buildings.get(id); return w && takesGood(w, g); }).length >= 2)) splitSection(box, b);
}

// Merci che escono da un edificio (per la distribuzione)
function goodsOut(b) {
  const set = new Set(Object.keys(b.store || {}));
  if (b.kind === 'farm' && b.crop) set.add(b.crop);
  const N = natureOf(b);
  if (N && N.out) for (const g of Object.keys(N.out)) set.add(g);
  for (const r of RECIPES[b.kind] || []) if (b.recipes[r.out] !== false) set.add(r.out);
  for (const g of Object.keys(b.split || {})) set.add(g);
  // magazzino: tutte le merci che accetta, anche se adesso è vuoto (richiesta dell'utente:
  // la distribuzione si sceglie prima che arrivi la merce)
  if (isWarehouse(b)) for (const g of Object.keys(GOODS)) if (warehouseTakes(b.kind, g) && b.accept[g] !== false) set.add(g);
  return [...set].filter(g => GOODS[g]);
}

// Distribuzione per merce: per ogni merce che può andare a più destinazioni accese si sceglie
// "Automatica" (come prima) o la percentuale per ogni destinazione (es. 50% e 50%, o 100% a una).
function splitSection(box, b, inSub) {
  const rows = goodsOut(b).map(g => ({ g, ws: b.dests.map(id => game.buildings.get(id)).filter(w => w && takesGood(w, g)) }))
    .filter(r => r.ws.length >= 2);
  if (!inSub) box.appendChild(el('div', 'plabel', TR('Distribuzione per merce')));
  // tante merci (es. un magazzino con due uscite): la distribuzione va nella finestra a parte
  if (!inSub && rows.length > 3) { box.appendChild(subButton('split', TR('Distribuzione ({n} merci)', { n: rows.length }))); return; }
  if (!rows.length) {   // la sezione si vede sempre, con la spiegazione di come accenderla
    box.appendChild(el('div', 'pnote psplit', TR('Accendi almeno due destinazioni che accettano la stessa merce: qui potrai decidere quanta ne va a ognuna (es. 50% e 50%, o 100% a una sola).')));
    return;
  }
  for (const { g, ws } of rows) {
    const sp = b.split && b.split[g];
    const card = el('div', 'psplit');
    const head = el('div', 'psplit-head');
    head.append(goodImg(g), el('span', null, GOODS[g].name));
    const mode = el('button', 'pchoice psplit-mode' + (sp ? ' active' : ''), sp ? TR('Personalizzata') : TR('Automatica'));
    mode.title = sp ? TR('Clic per tornare alla distribuzione automatica') : TR('Clic per scegliere quanto mandare a ogni destinazione');
    mode.addEventListener('click', () => {
      b.split = b.split || {};
      if (sp) delete b.split[g];
      else {   // si parte con parti uguali
        const o = {}; let left = 100;
        ws.forEach((w, i) => { const v = i === ws.length - 1 ? left : Math.floor(100 / ws.length); o[w.id] = v; left -= v; });
        b.split[g] = o;
      }
      if (b.sent) delete b.sent[g];
      b.retry = 0; game.dirty = true; renderPanel();
    });
    head.appendChild(mode);
    card.appendChild(head);
    if (sp) {
      for (const w of ws) {
        const v = sp[w.id] || 0;
        const r = el('div', 'psplit-row');
        const minus = el('button', 'pstep', '−'), plus = el('button', 'pstep', '+');
        // la somma resta 100: quello che si aggiunge qui si toglie agli altri (e viceversa)
        const change = d => {
          const others = ws.filter(o => o !== w);
          if (d > 0) {
            let need = Math.min(d, 100 - v);
            for (const o of others.slice().sort((a, c) => (sp[c.id] || 0) - (sp[a.id] || 0))) {
              const take = Math.min(need, sp[o.id] || 0); sp[o.id] = (sp[o.id] || 0) - take; sp[w.id] = (sp[w.id] || 0) + take; need -= take;
              if (!need) break;
            }
          } else {
            const give = Math.min(-d, v);
            if (!give) return;
            const o = others.slice().sort((a, c) => (sp[a.id] || 0) - (sp[c.id] || 0))[0];
            sp[o.id] = (sp[o.id] || 0) + give; sp[w.id] = v - give;
          }
          b.retry = 0; game.dirty = true; renderPanel();
        };
        minus.addEventListener('click', () => change(-10));
        plus.addEventListener('click', () => change(10));
        const fill = el('div', 'pbar-fill'); fill.style.width = v + '%';
        const barEl = el('div', 'pbar psplit-bar'); barEl.appendChild(fill);
        r.append(el('span', 'psplit-name', buildingName(w)), minus, el('b', 'psplit-pct', v + '%'), plus);
        card.append(r, barEl);
      }
      if (ws.every(w => !sp[w.id])) card.appendChild(el('div', 'pwarn', TR('Questa merce non va da nessuna parte: metti almeno una percentuale.')));
    } else card.appendChild(el('div', 'pnote', TR('Va alla destinazione che ne ha bisogno.')));
    box.appendChild(card);
  }
}

// ---------- Finestra a parte: cosa accetta il magazzino / ricette della fabbrica ----------
let subOpen = null;   // 'accept', 'recipes' o null
function subButton(kind, text) {
  const btn = el('button', 'psub-open' + (subOpen === kind ? ' active' : ''), text + (subOpen === kind ? '  ◂' : '  ▸'));
  btn.title = TR('Apri o chiudi la finestra');
  btn.addEventListener('click', () => { subOpen = subOpen === kind ? null : kind; renderPanel(); });
  return btn;
}
function closeSubpanel() { subOpen = null; document.getElementById('subpanel').hidden = true; }
function renderSubpanel(b) {
  const box = document.getElementById('subpanel');
  const ok = b && ((subOpen === 'accept' && isWarehouse(b)) || (subOpen === 'recipes' && isProcessor(b)) || (subOpen === 'split' && b.dests));
  if (!ok) { box.hidden = true; if (subOpen && b) subOpen = null; return; }
  box.textContent = '';
  const head = el('div', 'phead');
  head.appendChild(el('b', 'pname', subOpen === 'accept' ? TR('Cosa accetta') : subOpen === 'split' ? TR('Distribuzione per merce') : TR('Ricette')));
  const x = el('button', 'pclose', '✕');
  x.addEventListener('click', () => { subOpen = null; renderPanel(); });
  head.appendChild(x);
  box.appendChild(head);
  if (subOpen === 'split') {
    box.appendChild(el('div', 'pnote', TR('Per ogni merce: Automatica, oppure Personalizzata con la percentuale per ogni uscita.')));
    splitSection(box, b, true);
  } else if (subOpen === 'accept') {
    box.appendChild(el('div', 'pnote', TR('Clic su una merce per accettarla o rifiutarla.')));
    const grid = el('div', 'pgrid');
    for (const g of Object.keys(GOODS).filter(g => warehouseTakes(b.kind, g))) {
      const on = b.accept[g] !== false;
      const btn = el('button', 'gtoggle' + (on ? ' on' : ''));
      btn.title = GOODS[g].name + (on ? TR(': accettato') : TR(': rifiutato'));
      btn.appendChild(goodImg(g));
      btn.addEventListener('click', () => { b.accept[g] = !on; game.dirty = true; renderPanel(); });
      grid.appendChild(btn);
    }
    box.appendChild(grid);
    const all = el('div', 'pchoices');
    for (const [lab, val] of [[TR('Tutto'), true], [TR('Niente'), false]]) {
      const bt = el('button', 'pchoice', lab);
      bt.addEventListener('click', () => { for (const g of Object.keys(GOODS).filter(g => warehouseTakes(b.kind, g))) b.accept[g] = val; game.dirty = true; renderPanel(); });
      all.appendChild(bt);
    }
    box.appendChild(all);
  } else {
    box.appendChild(el('div', 'pnote', TR('Clic su una ricetta per accenderla o spegnerla.')));
    for (const r of RECIPES[b.kind]) {
      const on = b.recipes[r.out] !== false;
      const row = el('button', 'precipe' + (on ? ' on' : ''));
      for (const [g, n] of Object.entries(r.in)) { if (n > 1) row.appendChild(el('span', 'pdim', n + 'x')); row.appendChild(goodImg(g)); }
      row.appendChild(el('span', 'parrow', '→'));
      row.append(goodImg(r.out), el('span', null, GOODS[r.out].name));
      row.addEventListener('click', () => { b.recipes[r.out] = !on; game.dirty = true; renderPanel(); });
      box.appendChild(row);
    }
  }
  box.hidden = false;
}

function renderPanel() {
  const b = game.selected && game.buildings.get(game.selected);
  const box = document.getElementById('panel');
  if (!b) { closePanel(); return; }
  const scroll = box.scrollTop;
  box.textContent = '';
  panelLive = [];
  panelShape = panelShapeOf(b);
  const head = el('div', 'phead');
  const hicon = document.createElement('img'); hicon.className = 'phead-icon'; hicon.alt = '';
  hicon.src = (b.kind === 'livestock' && ICONS[b.animal]) || ICONS[b.kind] || '';
  head.appendChild(hicon);
  const title = el('b', 'pname', buildingName(b));
  title.title = TR('Clic per cambiare il nome');
  const pen = el('button', 'prename', '✎');
  pen.title = TR('Cambia nome');
  const startRename = () => {
    const inp = el('input', 'pnameinput');
    inp.value = buildingName(b); inp.maxLength = 28;
    let done = false;
    const finish = save => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (save) { delete b.name; if (v && v !== buildingName(b)) b.name = v; game.dirty = true; }   // uguale al nome automatico = nessun nome
      renderPanel(); requestDraw();
    };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
    inp.addEventListener('blur', () => finish(true));
    title.replaceWith(inp); pen.remove();
    inp.focus(); inp.select();
  };
  title.addEventListener('click', startRename);
  pen.addEventListener('click', startRename);
  head.append(title, pen);
  const x = el('button', 'pclose', '✕');
  x.addEventListener('click', closePanel);
  head.appendChild(x);
  box.appendChild(head);

  statusSection(box, b);
  if (typeof powerWhy === 'function' && isConsumer(b)) box.appendChild(liveText('div', 'pnote pcab', () => (b.powered || 0) >= 0.5 ? powerWhy(b) || '' : ''));   // poca corrente per i limiti della rete
  if (b.dmg && typeof damageSection === 'function') damageSection(box, b);   // danneggiato da un evento: riparazione (events.js)
  if (b.fire) fireCallSection(box, b);   // incendio: chi arriva o il pulsante per chiamare i pompieri da lontano (services.js)
  chipsSection(box, b);

  // schede: Produzione (o Scorte) e Spedizioni, solo per chi manda merce da qualche parte
  let prod = box;
  if (hasShipping(b)) {
    const tab = panelTab[b.kind] || 'prod';
    const tabs = el('div', 'ptabs');
    prod = el('div', 'ptab' + (tab === 'prod' ? ' on' : ''));
    const ship = el('div', 'ptab' + (tab === 'ship' ? ' on' : ''));
    for (const [id, label] of [['prod', isWarehouse(b) ? TR('Scorte') : TR('Produzione')], ['ship', TR('Spedizioni')]]) {
      const t = el('button', 'ptabbtn' + (tab === id ? ' on' : ''), label);
      t.dataset.tab = id;
      if (id === 'ship') { const n = b.dests.length; t.appendChild(el('small', 'ptab-n', String(n))); }
      t.addEventListener('click', () => { panelTab[b.kind] = id; renderPanel(); });
      tabs.appendChild(t);
    }
    box.append(tabs, prod, ship);
    shipSection(ship, b);
  }

  if (isHome(b)) {
    box.appendChild(barWithLabels(() => b.residents, houseLevelCap(b), () => TR('Abitanti: {a} / {b}', { a: b.residents, b: houseCap(b) }), () => b.incoming ? TR('In arrivo: {n}', { n: b.incoming }) : ''));
    box.appendChild(liveText('div', 'pnote', () => TR('Lavorano: {a} - disoccupati: {b}', { a: b.employed || 0, b: Math.max(0, b.residents - (b.employed || 0)) })));
    if (typeof homeEduNote === 'function') homeEduNote(box, b);   // fin dove ha studiato (uffici, offices.js)
    houseHappySection(box, b);
    if (isShopHome(b)) shopSection(box, b);   // bar, pizzeria... al piano terra (shops.js)
  }
  if (b.kind === 'townHall') townHallSection(box, b);
  if (isPoliceSt(b)) policeSection(box, b);
  if (SVC[b.kind] || b.kind === 'cemetery') servicesSection(box, b);
  if (typeof heSection === 'function' && (HEDU_KINDS[b.kind] || SVC[b.kind])) heSection(box, b);   // crematorio, istituto di ricerca, università tecnica e di medicina (healthedu.js)
  if (typeof rsSection === 'function') rsSection(box, b);   // centri di ricerca, e chi riceve il loro aiuto (research.js)
  telecomSection(box, b);   // antenna radio, torre, server farm (telecom.js)
  if (isWasteSite(b)) wasteSection(box, b);   // discarica, inceneritore, riciclaggio (waste.js)
  if (b.kind === 'trainDepot' || isTrainStop(b)) trainSection(box, b);   // treni e tram (trains.js)
  if (b.kind === 'airport') airportSection(box, b);   // aerei (airport.js)
  if (b.kind === 'exportHub') exportHubSection(box, b);   // ordini (orders.js)
  if (SCHOOLS[b.kind]) schoolSection(box, b);
  if (PARKS[b.kind]) parkSection(box, b);
  if (SPORT[b.kind]) pitchSection(box, b);
  if (b.kind === 'hotel') hotelSection(box, b);
  if (b.kind === 'museum') museumSection(box, b);
  if (typeof isLeisure === 'function' && isLeisure(b)) leisureSection(box, b);
  if (typeof CIVIC_KINDS !== 'undefined' && CIVIC_KINDS.includes(b.kind)) civicSection(box, b);
  if (typeof isOffice === 'function' && isOffice(b)) { if (typeof officeProdSection === 'function' && !b.build) officeProdSection(box, b); officeSection(box, b); }   // uffici (offices.js) e cosa producono (telecom.js)
  if (b.kind === 'amusePark' && typeof amuseSection === 'function') amuseSection(box, b);   // parco divertimenti (amuse.js)
  else if (typeof isApItem === 'function' && isApItem(b)) apItemSection(box, b);
  if (LOT_KINDS.has(b.kind)) parkingSection(box, b);   // parking.js
  pollPanelNote(box, b);   // inquina l'aria (pollution.js)

  if (isWarehouse(b)) {
    prod.appendChild(goodsList(() => b.store, TR('Vuoto.')));
    prod.appendChild(barWithLabels(() => sumOf(b.store), CAPS[b.kind].store, () => TR('Scorte: {a} / {b}', { a: sumOf(b.store), b: CAPS[b.kind].store })));
    const takes = Object.keys(GOODS).filter(g => warehouseTakes(b.kind, g));
    prod.appendChild(subButton('accept', TR('Cosa accetta ({a} di {b})', { a: takes.filter(g => b.accept[g] !== false).length, b: takes.length })));
    if (WH_KINDS.has(b.kind) && takes.filter(g => b.accept[g] !== false).length > 1) prod.appendChild(el('div', 'pnote', TR('Una merce sola occupa al massimo metà del magazzino, così resta posto per le altre. Per dedicarlo tutto a una merce, spegni le altre in "Cosa accetta".')));
    if (b.kind === 'port' && !dockTiles(b).length) prod.appendChild(el('div', 'pwarn', TR("Dietro il porto non c'è acqua: le navi non possono attraccare.")));
  }

  if (b.kind === 'farm') {
    const left = el('div', 'pgood');
    if (b.crop) left.append(goodImg(b.crop), el('span', null, TR('Campi: {n}', { n: b.fields })));
    prod.appendChild(flowBox(left, goodsList(() => b.store, TR('Ancora niente raccolto.'))));
    prod.appendChild(barWithLabels(() => b.growth, 1, () => TR('Crescita: {n}%', { n: Math.floor(b.growth * 100) }), () => TR('Inventario: {a} / {b}', { a: sumOf(b.store), b: farmCap(b) })));
    const crops = el('div', 'picons');
    for (const [id, c] of Object.entries(CROPS)) {
      const locked = cropLocked(id);
      const btn = iconChoice(id, (locked ? '🔒 ' : '') + c.name, (b.crop === id ? 'active' : '') + (locked ? ' locked' : ''));
      if (locked) btn.title = c.name + ' - ' + TR('Bloccato: sbloccalo nei Progressi (P)');
      btn.addEventListener('click', () => {
        if (locked) { openProgress(UNLOCKS.find(u => u.crops && u.crops.includes(id)).id); return; }
        if (b.crop !== id) { b.crop = id; b.growth = 0; game.dirty = true; } // si riparte dalla semina
        renderPanel(); requestDraw();
      });
      crops.appendChild(btn);
    }
    prod.appendChild(crops);
    const fr = el('div', 'prow', TR('Campi: {n}', { n: b.fields }) + ' ');
    const add = el('button', 'psmall', '+ ' + TR('Aggiungi campi'));
    add.addEventListener('click', () => enterFieldMode(b));
    fr.appendChild(add);
    prod.appendChild(fr);
    if (!b.fields) prod.appendChild(el('div', 'pwarn', TR('Senza campi la fattoria non produce.')));
  }

  if (b.kind === 'livestock') {
    const row = el('div', 'picons');
    for (const [a, A] of Object.entries(LIVESTOCK)) {
      const ok = animalAllowed(b, a);
      const btn = iconChoice(A.icon, A.animal, (b.animal === a ? 'active' : '') + (ok ? '' : ' bad'));
      btn.title = A.animal + ' - ' + (ok ? TR('Produce: {list}', { list: Object.keys(A.out).map(g => GOODS[g].name.toLowerCase()).join(', ') }) : TR("Qui non c'è erba: solo pecore"));
      btn.addEventListener('click', () => { if (setAnimal(b, a)) { game.dirty = true; renderPanel(); requestDraw(); } else toast(TR("In montagna e sulla sabbia non c'è erba: qui solo pecore")); });
      row.appendChild(btn);
    }
    prod.appendChild(row);
  }

  if (natureOf(b)) {
    const L = natureOf(b);
    const left = el('div', 'pflow-make');
    for (const [g, q] of Object.entries(L.out)) { left.appendChild(goodImg(g)); left.appendChild(el('span', 'pdim', q + ' ')); }
    left.appendChild(el('span', 'pdim', TR('ogni {n} s', { n: L.every })));
    prod.prepend(flowBox(left, goodsList(() => b.store, TR('Ancora niente.'))));
    prod.appendChild(barWithLabels(() => b.growth || 0, 1, () => TR('Prossima produzione: {n}%', { n: Math.floor((b.growth || 0) * 100) }), () => TR('Deposito: {a} / {b}', { a: sumOf(b.store), b: CAPS[b.kind].store })));
    if (L.oil) prod.appendChild(liveText('div', 'pnote', () => TR('Giacimento: produce al {n}%', { n: Math.round(depositMul(b.oil ?? oilUnder(b.kind, b.ax, b.ay)) * (typeof rsMineMul === 'function' ? rsMineMul() : 1) * 100) })));
    if (L.ore) prod.appendChild(liveText('div', 'pnote', () => TR('Giacimento: produce al {n}%', { n: Math.round(depositMul(b.ore ?? oreUnder(b.kind, b.ax, b.ay)) * (typeof rsMineMul === 'function' ? rsMineMul() : 1) * 100) })));
    if (L.sea) prod.appendChild(liveText('div', 'pnote', () => TR('Mare aperto intorno: {n} tile - produzione {p}% (100% con {m} tile, fino a 130%)', { n: b.sea || 0, p: Math.round(seaRatio(b, L) * 100), m: L.need })));
    if (L.trees) prod.appendChild(liveText('div', 'pnote', () => TR('Alberi nella zona: {n} - produzione {p}% (100% con {m} alberi, fino a 150%)', { n: b.trees || 0, p: Math.round(forestRatio(b, L) * 100), m: L.trees })));
  }

  if (isProcessor(b)) {
    prod.appendChild(flowBox(goodsList(() => b.input, TR('Nessuna materia prima.')), goodsList(() => b.store, TR('Ancora niente.'))));
    prod.appendChild(barWithLabels(() => sumOf(b.store), CAPS[b.kind].store, () => TR('Materie prime: {a} / {b}', { a: sumOf(b.input), b: CAPS[b.kind].input }), () => TR('Prodotti pronti: {a} / {b}', { a: sumOf(b.store), b: CAPS[b.kind].store })));
    prod.appendChild(el('div', 'plabel', TR('Ricette')));
    const recs = el('div', 'picons');
    for (const r of RECIPES[b.kind]) {
      const on = b.recipes[r.out] !== false;
      const btn = iconChoice(r.out, GOODS[r.out].name, (on ? 'active' : 'off') + ' precipe-ico');
      btn.title = GOODS[r.out].name + ' ← ' + Object.entries(r.in).map(([g, n]) => (n > 1 ? n + 'x ' : '') + GOODS[g].name).join(' + ') + ' - ' + TR('Clic per accendere o spegnere');
      btn.addEventListener('click', () => { b.recipes[r.out] = !on; game.dirty = true; renderPanel(); });
      recs.appendChild(btn);
    }
    prod.appendChild(recs);
  }

  if (POWER[b.kind]) {
    const P = POWER[b.kind];
    prod.appendChild(liveText('div', 'prow', () => TR('Energia prodotta: {n}', { n: b.power || 0 }) + (P.perLevel ? ' ' + TR('(quota {n})', { n: game.map[b.ay][b.ax].elev }) : '')));
    if (P.fuel) prod.appendChild(barWithLabels(() => (b.input || {})[P.fuel] || 0, CAPS[b.kind].input, () => GOODS[P.fuel].name + ': ' + ((b.input || {})[P.fuel] || 0) + ' / ' + CAPS[b.kind].input, () => TR('(1 ogni {n} s)', { n: P.burn })));
    if (typeof energyPlantSection === 'function') energyPlantSection(prod, b);   // idroelettrica e nucleare (energy.js)
    powerGridSection(prod, b);   // geotermica e gas (powergrid.js)
    netSection(prod, b);
  }
  if (b.kind === 'pylon' || b.kind === 'pole' || b.kind === 'substation' || b.kind === 'batteryBank') { powerGridSection(box, b); if (b.kind !== 'batteryBank') netSection(box, b); }   // carico e batterie (powergrid.js)

  if (COUNTER[b.kind]) {   // panificio: vende anche al banco
    const C = COUNTER[b.kind];
    prod.appendChild(el('div', 'plabel', TR('Vendita al banco')));
    prod.appendChild(liveText('div', 'pnote', () => TR('Clienti (abitanti entro {r} tile): {n}', { r: C.radius, n: b.customers || 0 })));
    prod.appendChild(liveText('div', 'pnote', () => TR('Venduti: {n} - tasse incassate: {m}', { n: b.sold || 0, m: money(b.taxes || 0) })));
  }
  if (SHOPS[b.kind]) {
    const S = SHOPS[b.kind], cap = CAPS[b.kind].store;
    box.appendChild(goodsList(() => b.store, TR('Scaffali vuoti.')));
    box.appendChild(barWithLabels(() => sumOf(b.store), cap, () => TR('Scaffali: {a} / {b}', { a: sumOf(b.store), b: cap })));
    box.appendChild(liveText('div', 'pnote', () => TR('Clienti (abitanti entro {r} tile): {n}', { r: S.radius, n: b.customers || 0 })));
    box.appendChild(liveText('div', 'pnote', () => TR('Venduti: {n} - tasse incassate: {m}', { n: b.sold, m: money(b.taxes) })));
    if (b.kind === 'supermarket' || b.kind === 'hypermarket') box.appendChild(liveText('div', 'pnote', () => {   // spesa: quanto copre di quello che serve ai clienti (felicità, city.js)
      const need = (b.customers || 0) * FOOD.need, have = b.sRate || 0;
      return need ? TR('Spesa: vende {a} pezzi al minuto, i clienti ne vogliono {b} ({p}%).', { a: Math.round(have * 10) / 10, b: Math.round(need * 10) / 10, p: Math.min(999, Math.round(have / need * 100)) }) : '';
    }));
    const row = el('div', 'prow pwrapicons', TR('Vende:') + ' ');
    for (const g of Object.keys(GOODS).filter(g => shopSells(b.kind, g))) row.appendChild(goodImg(g));
    box.appendChild(row);
  }
  waterBusSection(prod, b);
  renderSubpanel(b);
  box.scrollTop = scroll;
}

// Acqua e bus nel pannello (richiesta dell'utente)
function waterBusSection(box, b) {
  if (b.kind === 'waterWell' || b.kind === 'waterPlant') {
    box.appendChild(liveText('div', 'prow', () => TR("Acqua prodotta: {n}", { n: b.pumped || 0 }) + (b.kind === 'waterWell' ? ' ' + TR('(falda {n}%)', { n: Math.round((b.gw ?? groundwaterAt(b.ax, b.ay)) * 100) }) : '')));
    box.appendChild(liveText('div', 'pnote', () => { const n = waterNetOf(b); return n ? TR('Rete: acqua {a} - consumo {b} - scarichi {c}', { a: n.supply, b: n.demand, c: n.sewer }) : TR('Non collegata: serve una strada accanto.'); }));
  }
  if (b.kind === 'sewage') {
    box.appendChild(liveText('div', 'prow', () => TR('Acque sporche portate via: {a} / {b}', { a: Math.round(b.flow || 0), b: WATER.sewage })));

  }
  if (b.kind === 'busStop') {
    if (b.depot) box.appendChild(el('div', 'pnote', TR('🚌 Servita dal deposito: chi abita entro {n} tile va a lavorare con il bus.', { n: BUS.walk })));
    const ls = [];
    for (const d of game.buildings.values()) if (d.kind === 'busDepot' && d.lines) for (const l of d.lines) if (l.stops.includes(b.id)) ls.push(busLineName(l));
    box.appendChild(el('div', 'pnote', ls.length ? TR('Linee che ci passano: {l}', { l: ls.join(', ') }) : TR('Nessuna linea ci passa: aggiungila dalle linee del deposito.')));
  }
  if (b.kind === 'busDepot') {
    box.appendChild(liveText('div', 'prow', () => TR('Fermate servite: {n}', { n: [...game.buildings.values()].filter(s => s.kind === 'busStop' && s.depot === b.id).length })));
    box.appendChild(liveText('div', 'prow', () => TR('Bus in giro: {a}', { a: vehicles.filter(v => v.kind === 'bus' && v.from === b.id).length })));
    for (const l of (b.lines || [])) box.appendChild(el('div', 'pnote', '● ' + busLineName(l) + ' — ' + TR('{s} fermate · bus in giro {b}/{m}', { s: l.stops.length, b: vehicles.filter(v => v.kind === 'bus' && v.from === b.id && v.line === l.id).length, m: l.buses || 1 })));
    const btn = el('button', 'pupgrade', TR('🚌 Linee dei bus'));
    btn.onclick = () => openBusLines(b);
    box.appendChild(btn);
  }
  if (typeof metroSection === 'function') metroSection(box, b);   // metropolitana (metro.js)
  if (typeof ferrySection === 'function') ferrySection(box, b);   // traghetti (ferry.js)
  if (typeof taxiSection === 'function') taxiSection(box, b);   // taxi (taxi.js)
  if (typeof roadCareSection === 'function') roadCareSection(box, b);   // manutenzione delle strade (roadcare.js)
  if (!isHome(b) && game.bus && game.bus.near.has(b.id) && !BUILDINGS[b.kind].infra && b.kind !== 'busDepot')
    box.appendChild(el('div', 'pnote', TR('🚌 Fermata del bus vicina: lavoratori anche da lontano e +{n}% di velocità.', { n: Math.round(BUS.boost * 100) })));
}

// La rete elettrica di una centrale, di un traliccio o di una sottostazione
function netSection(box, b) {
  const net = () => systemOf(b);
  box.appendChild(el('div', 'plabel', TR('Rete elettrica')));
  box.appendChild(liveText('div', 'prow', () => {
    if (b.kind === 'pylon') return b.hv == null || !game.elec || !game.elec.hvNets.has(b.hv) ? '' : TR('Alta tensione - tralicci collegati: {n}', { n: game.elec.hvNets.get(b.hv).pylons });
    if (b.kind === 'pole') return b.lv == null ? TR('Palo da solo: mettilo entro {n} tile da una strada o da un altro palo.', { n: ELEC.poleRange }) : TR('Bassa tensione: porta la corrente a chi è entro {n} tile.', { n: ELEC.poleReach });
    if (b.lv == null) return TR('Non collegata: serve una strada accanto o un palo della luce entro {n} tile.', { n: ELEC.poleReach });
    return '';
  }));
  if (b.kind === 'substation') box.appendChild(liveText('div', b.works ? 'pnote' : 'pwarn', () => {
    if (b.hv == null) return TR('Manca il traliccio: mettine uno entro {n} tile.', { n: ELEC.linkRange });
    if (b.lv == null) return TR('Non collegata alla bassa tensione: mettila accanto a una strada o a un palo della luce entro {n} tile.', { n: ELEC.poleReach });
    return TR('Trasforma: alta tensione ⇄ bassa tensione (case e attività).');
  }));
  box.appendChild(liveText('div', 'prow', () => { const n = net(); return n ? TR('Centrali {p} - sottostazioni {s} - tralicci {t}', { p: n.plants, s: n.subs, t: n.pylons }) : ''; }));
  box.appendChild(liveText('div', 'prow', () => { const n = net(); return n ? TR('Produzione {a} - consumo {b} - coperto {c}%', { a: Math.round(n.gen), b: n.demand, c: Math.round(n.cover * 100) }) : ''; }));
  box.appendChild(bar(() => (net() || { cover: 0 }).cover, 1));
  box.appendChild(liveText('div', 'pnote', () => {
    const n = net();
    if (!n) return '';
    if (n.outside) return TR('Collegata fuori mappa: compra {a}, vende {b} di corrente (ogni {s} s: -{m} / +{v}).', { a: Math.round(n.imported), b: Math.round(n.exported), s: GRID.billEvery, m: money(n.imported * ELEC.importPrice), v: money(n.exported * ELEC.exportPrice) });
    if (n.gen > n.demand && POWER[b.kind]) return TR('Corrente in più: con una sottostazione e i tralicci fino al bordo della mappa la vendi fuori.');
    return n.gen < n.demand ? TR('Manca corrente: costruisci centrali o porta i tralicci fino al bordo della mappa per comprarla da fuori.') : '';
  }));
  box.appendChild(liveText('div', 'pnote', () => { const g = game.grid || {}; return TR('Bollette incassate: {m}. Corrente comprata: {c}. Corrente venduta: {v}. Con la corrente le attività lavorano fino al {n}% più in fretta.', { m: money(g.bills || 0), c: money(g.importCost || 0), v: money(g.exportIncome || 0), n: Math.round(GRID.boost * 100) }); }));
}

// aggiornamento del pannello aperto (chiamato dal ciclo del gioco)
function panelUpdate(dt) {
  if (!panelIsOpen()) return;
  panelTimer -= dt;
  if (panelTimer > 0) return;
  panelTimer = 0.25;
  const b = game.selected && game.buildings.get(game.selected);
  if (!b) { closePanel(); return; }
  const typing = document.activeElement && document.activeElement.classList.contains('pnameinput');
  if (panelShapeOf(b) !== panelShape && !typing) renderPanel();   // è cambiato qualcosa di importante (non mentre si scrive il nome)
  else for (const f of panelLive) f();                  // solo numeri e barre
}

// ---------- Modalità campi ----------
function enterFieldMode(farm) {
  game.fieldMode = farm.id;
  setTool('field');
  game.fieldMode = farm.id; // setTool potrebbe averla chiusa
  const fb = document.getElementById('fieldbar');
  fb.hidden = false;
  document.getElementById('fieldbar-text').textContent =
    buildingName(farm) + ': ' + TR('trascina sul terreno per mettere i campi (dentro il riquadro tratteggiato).');
  requestDraw();
}

function exitFieldMode(keepTool) {
  game.fieldMode = null;
  document.getElementById('fieldbar').hidden = true;
  if (!keepTool) setTool('hand');
  requestDraw();
}

// appena piazzata una fattoria si scelgono i suoi campi
function onFarmPlaced(b) { enterFieldMode(b); }

function initPanel() {
  document.getElementById('rotate-btn').addEventListener('click', e => { rotateTool(); e.target.blur(); });
  document.getElementById('look-btn').addEventListener('click', e => { cycleLook(); e.target.blur(); });
  const lift = document.getElementById('lift-btns');   // strada alzata ▲ ▼ (roadline.js)
  lift.querySelector('.lift-up').addEventListener('click', e => { changeRoadLift(1); e.target.blur(); });
  lift.querySelector('.lift-down').addEventListener('click', e => { changeRoadLift(-1); e.target.blur(); });
  for (const ev of ['mousedown', 'mouseup', 'touchstart', 'touchend']) lift.addEventListener(ev, e => e.stopPropagation());
  document.getElementById('fieldbar-done').addEventListener('click', () => exitFieldMode());
}
