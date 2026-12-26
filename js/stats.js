// ---------- Finestra Produzione della città (tasto C) ----------
// Richiesta dell'utente: vedere tutte le produzioni della città. In alto la corrente (bilancio:
// in negativo se si compra da fuori, in positivo se se ne vende), i soldi al minuto per voce,
// poi ogni merce: prodotta, usata e venduta al minuto, in deposito, prodotta in totale.
let statsOpen = false, statsTimer = 0;
function statsIsOpen() { return statsOpen; }
function openStats() {
  if (typeof closeGoals === 'function') closeGoals();   // goals.js
  if (!game.started) return;
  closeBigWindows('stats');
  statsOpen = true;
  document.getElementById('stats').hidden = false;
  game.hover = null;
  renderStats();
}
function closeStats() { statsOpen = false; document.getElementById('stats').hidden = true; }
function toggleStats() { if (statsOpen) closeStats(); else openStats(); }
// aggiornata ogni secondo mentre è aperta (dal ciclo del gioco)
function statsUpdate(dt) {
  if (!statsOpen) return;
  statsTimer -= dt;
  if (statsTimer > 0) return;
  statsTimer = 1;
  if (CH.tab === 'charts' && CH.sig === histSig()) return;   // i grafici si rifanno solo quando c'è un punto nuovo
  const sc = document.querySelector('#stats .ov-body');
  const top = sc ? sc.scrollTop : 0;
  renderStats();
  if (sc) sc.scrollTop = top;
}

// energia: somma dei sistemi (corrente prodotta, consumata, comprata e venduta)
function energySummary() {
  const E = game.elec, out = { gen: 0, demand: 0, imported: 0, exported: 0, wasted: 0, short: 0 };
  if (!E || !E.systems) return out;
  for (const s of E.systems.values()) {
    out.gen += s.gen; out.demand += s.demand; out.imported += s.imported; out.exported += s.exported;
    out.wasted += s.wasted || 0; out.short += s.short || 0;   // conti di gridSolve (powergrid.js): contano anche i colli di bottiglia
  }
  const bn = typeof gridBottlenecks === 'function' ? gridBottlenecks() : [0, 0, 0]; out.subsOver = bn[0]; out.linesOver = bn[1]; out.cablesOver = bn[2] || 0;
  out.bats = 0; out.charge = 0;
  for (const b of game.buildings.values()) if (b.kind === 'batteryBank' && !b.build) { out.bats++; out.charge += b.charge || 0; }
  return out;
}

// Finestra rifatta il 14/12 (l'utente: "più semplice capire cosa stai facendo e quanto guadagni"): in alto quanto
// guadagni al minuto, poi i consigli, da dove arrivano e dove vanno i soldi, la città adesso, cosa produci per settore
// (con il guadagno di ogni merce e se si accumula o ne manca) e i dettagli della corrente.
const STATS_MONEY = {   // voci di noteMoney: nome e spiegazione breve
  income: ['Imposte sul lavoro', 'Ogni abitante che lavora paga le imposte'],
  taxes: ['Tasse dei negozi', 'Una parte di quello che si vende nei negozi e nei locali'],
  bills: ['Bollette', 'Case e attività pagano la corrente'],
  export: ['Corrente venduta', 'Corrente in più venduta fuori mappa'],
  import: ['Corrente comprata', 'Corrente che manca, comprata fuori mappa'],
  parking: ['Parcheggi', 'Auto che pagano il parcheggio'],
  recycling: ['Materiali riciclati', 'Materiali del riciclaggio venduti'],
  repairs: ['Riparazioni', 'Edifici danneggiati dagli eventi riparati subito'],
  taxi: ['Taxi (corse e manutenzione)', 'Le corse dei taxi, meno la manutenzione dei depositi'],
  research: ['Fondi alla ricerca', "I fondi dell'istituto di ricerca sanitaria e dei centri di ricerca"],
  telecom: ['Rete delle telecomunicazioni', 'La manutenzione di antenne radio, torri e server farm'],
  grants: ['Premi di ricerca', 'I premi per le scoperte di radiotelescopio, centro geologico e acceleratore'],
  roadcare: ['Manutenzione delle strade', 'I depositi che riparano le strade e passano lo spazzaneve'],
  ferry: ['Traghetti (biglietti e manutenzione)', 'Biglietti dei traghetti, meno la manutenzione'],
  gas: ['Gas delle centrali', 'Il gas che bruciano le centrali a gas'],
  nuclear: ['Centrale nucleare (combustibile e guasti)', 'Combustibile della centrale nucleare e riparazioni dei guasti'],
  metro: ['Metropolitana (biglietti e manutenzione)', 'Biglietti della metro, meno la manutenzione dei treni'],
  trains: ['Treni (biglietti, merci, manutenzione)', 'Biglietti e merci, meno la manutenzione dei treni'],
  airport: ['Aeroporto (biglietti, merce venduta, voli)', 'Biglietti e merce, meno il costo dei voli'],
  accidents: ['Incidenti stradali', 'Danni degli incidenti'],
  thefts: ['Furti', 'Soldi rubati dai ladri: serve la polizia'],
  fires: ['Riparazioni dopo gli incendi', 'Edifici bruciati senza pompieri vicini'],
  orders: ['Ordini delle altre città', 'Merce consegnata alle altre città con il Centro spedizioni'],
  goals: ['Premi', 'Livelli della città e obiettivi raggiunti'],
  tourism: ['Turismo', 'I turisti degli hotel pagano la camera e spendono in città'],
  leisure: ['Biglietti', 'Cinema, teatro, piscina e stadio vendono i biglietti'],
  tv: ['Diritti TV', 'Le partite dello stadio professionale trasmesse in televisione'],
  bank: ['Interessi della banca', 'La banca ti dà ogni minuto un piccolo interesse sui fondi'],
  loan: ['Rate del prestito', 'Restituzione del prestito della banca'],
  laws: ['Ordinanze', 'Il costo delle ordinanze del municipio'],
  offices: ['Imposte degli uffici', 'Le aziende negli uffici pagano ogni minuto secondo quanti ci lavorano'],
};
const STATS_SECTORS = [   // settori della produzione: [nome, icona, categorie delle merci]
  ['Agroalimentare', 'farm', ['raw', 'animal', 'food', 'bakery', 'dairy', 'meat', 'fish', 'drink']],
  ['Legno', 'sawmill', ['wood', 'lumber', 'furniture']],
  ['Tessile', 'textileMill', ['fiber', 'textile', 'clothing']],
  ['Industria', 'steelMill', ['metal', 'vehicle']],
  ['Energia e petrolio', 'refinery', ['energy', 'fuel']],
];
let statsEnergyOpen = false;
function renderStats() {
  const box = document.getElementById('stats-body');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const eur = v => (v > 0 ? '+' : v < 0 ? '−' : '') + money(Math.abs(Math.round(v)));
  const fmt = n => n ? (Math.round(n * 10) / 10).toLocaleString(LOCALE()) : '–';
  const icon = (k, cls) => { const im = el('img', cls || 'st-icon'); im.src = ICONS[k] || ''; im.alt = ''; return im; };
  const perMin = 60 / GRID.billEvery;
  box.textContent = '';
  document.getElementById('stats-sub').textContent = TR('Abitanti: {n} - Fondi: {m}', { n: game.population || 0, m: money(game.money) });
  statsTabs(box);   // Riepilogo / Grafici (charts.js)
  if (CH.tab === 'charts') { CH.sig = histSig(); renderCharts(box); return; }

  // ---------- soldi al minuto ----------
  const S = stats(), last = S.last, scale = last ? 1 : (S.t > 5 ? STATS_WINDOW / S.t : 0);
  const MM = (last || S.cur).money, rows = [];
  for (const [k, [label, hint]] of Object.entries(STATS_MONEY)) { const v = Math.round((MM[k] || 0) * scale); if (v) rows.push({ k, label: TR(label), hint: TR(hint), v }); }
  for (const k of Object.keys(MM)) if (!STATS_MONEY[k]) { const v = Math.round(MM[k] * scale); if (v) rows.push({ k, label: k, hint: '', v }); }
  const ONCE = ['goals'];   // premi dei livelli e degli obiettivi: una volta sola, non nel guadagno che si ripete (né nella previsione)
  const run = rows.filter(r => !ONCE.includes(r.k)).reduce((a, r) => a + r.v, 0);   // guadagno che si ripete ogni minuto
  const delta = last ? (last.delta || 0) : (S.t > 5 ? (game.money - (S.m0 ?? game.money)) * STATS_WINDOW / S.t : 0);
  const other = Math.round(delta - run - rows.filter(r => ONCE.includes(r.k)).reduce((a, r) => a + r.v, 0));   // costruzioni, acquisti e rimborsi (una volta sola)
  const inc = rows.filter(r => r.v > 0).reduce((a, r) => a + r.v, 0), exp = Math.abs(rows.filter(r => r.v < 0).reduce((a, r) => a + r.v, 0));

  const hero = el('div', 'st-hero ' + (run < 0 ? 'neg' : run > 0 ? 'pos' : ''));
  const hl = el('div', 'st-hero-main');
  hl.append(el('span', 'st-hero-lab', TR('Guadagno al minuto')), el('b', 'st-hero-val', eur(run)),
    el('span', 'st-hero-sub', TR('Entrate {a} · Spese {b}', { a: (inc ? '+' : '') + money(inc), b: (exp ? '−' : '') + money(exp) })));
  hero.appendChild(hl);
  const hr = el('div', 'st-hero-side');
  hr.append(el('span', 'st-hero-lab', TR('Fondi')), el('b', null, money(game.money)));
  if (run) hr.appendChild(el('span', 'st-hero-sub', run > 0 ? TR('Fra 10 minuti circa {m}', { m: money(game.money + run * 10) }) : TR('Così perdi {m} ogni 10 minuti', { m: money(-run * 10) })));
  if (other < -20) hr.appendChild(el('span', 'st-hero-sub', TR('Speso in costruzioni e acquisti: {m} al minuto', { m: money(-other) })));
  hero.appendChild(hr);
  const hist = (S.hist || []).slice(-12);
  if (hist.length >= 2) {   // grafico degli ultimi minuti
    const g = el('div', 'st-spark'), mx = Math.max(1, ...hist.map(Math.abs));
    for (const v of hist) { const bar = el('i', v < 0 ? 'neg' : ''); bar.style.height = Math.max(2, Math.round(Math.abs(v) / mx * 34)) + 'px'; bar.title = eur(v); g.appendChild(bar); }
    const w = el('div', 'st-spark-box'); w.append(g, el('small', null, TR('Ultimi {n} minuti', { n: hist.length }))); hero.appendChild(w);
  }
  box.appendChild(hero);
  if (!last) box.appendChild(el('div', 'pnote', TR('Primo minuto: i valori sono una stima.')));

  // ---------- consigli ----------
  const tips = [];
  const en = energySummary();
  const pop = game.population || 0, jobless = Math.max(0, pop - (game.employed || 0));
  if (pop >= 10 && jobless / pop > 0.2) tips.push(['warn', TR('{n} abitanti senza lavoro: costruisci fattorie, fabbriche o negozi vicino alle case (le imposte le pagano solo quelli che lavorano).', { n: jobless })]);
  {   // attività ferme senza lavoratori o senza destinazione (15/12)
    let noW = 0, noD = 0, noO = 0;
    for (const b of game.buildings.values()) {
      if (isHome(b) || b.build || !jobsOf(b)) continue;
      if (!b.workers) { if (typeof isOffice === 'function' && isOffice(b)) noO++; else noW++; }
      if (b.dests && !b.dests.length && destKindsOf(b).length && sumOf(b.store || {}) > 0) noD++;
    }
    if (noW) tips.push(['warn', TR('{n} attività senza lavoratori: le case sono troppo lontane (entro {r} tile) o la gente lavora già. Costruisci case vicino.', { n: noW, r: JOB_RADIUS })]);
    if (noD) tips.push(['warn', TR('{n} attività hanno merce pronta ma nessuna destinazione: aprile e premi "+ Aggiungi destinazione".', { n: noD })]);
    if (noO) tips.push(['warn', TR('{n} uffici senza lavoratori: negli uffici lavora solo chi ha studiato. Costruisci scuole (elementare, superiore, università) vicino alle case.', { n: noO })]);
  }
  if (game.money < 0) tips.unshift(['warn', TR('Fondi sotto zero: guarda sotto le spese più grandi. Puoi spegnere ordinanze, giostre e aerei, abbassare i consumi o demolire (ti ridanno il {p}%).', { p: Math.round(DEMOLISH_REFUND * 100) })]);
  if (en.subsOver === 1) tips.push(['warn', TR('Una sottostazione è al limite ({c} di corrente): la corrente non passa tutta. Aggiungi una sottostazione sullo stesso quartiere, una centrale vicino alle case o le batterie.', { c: ELEC.subCap })]);
  else if (en.subsOver) tips.push(['warn', TR('{n} sottostazioni sono al limite ({c} di corrente l\'una): la corrente non passa tutta. Aggiungi una sottostazione sullo stesso quartiere, una centrale vicino alle case o le batterie.', { n: en.subsOver, c: ELEC.subCap })]);
  if (en.linesOver) tips.push(['warn', TR('La linea dei tralicci verso fuori mappa è al limite ({c} di corrente per linea): porta un\'altra linea fino al bordo o costruisci centrali.', { c: ELEC.lineCap })]);
  if (en.cablesOver === 1) tips.push(['warn', TR('Un cavo sotto una strada è al limite ({c} di corrente): alle case in fondo ne arriva meno. Metti una sottostazione più vicina alle case, costruisci una centrale lì o fai una seconda strada altrettanto corta. Si vede nella mappa Corrente (pulsante Mappe).', { c: ELEC.cableCap })]);
  else if (en.cablesOver) tips.push(['warn', TR('{n} cavi sotto le strade sono al limite ({c} di corrente l\'uno): alle case in fondo ne arriva meno. Metti sottostazioni più vicine alle case, costruisci centrali lì o fai seconde strade altrettanto corte. Si vedono nella mappa Corrente (pulsante Mappe).', { n: en.cablesOver, c: ELEC.cableCap })]);
  if (en.imported > 0) tips.push(['warn', TR('Le tue centrali non bastano: la corrente che manca si compra fuori mappa e i soldi scendono.')]);
  if (en.subsOver || en.linesOver || en.cablesOver) { /* i colli di bottiglia spiegano già la corrente che manca o che non esce */ } else
  if (en.wasted > 0.5) tips.push(['warn', TR('{n} di corrente in più non si vende: collega quelle centrali (strada, sottostazione e tralicci) fino al bordo della mappa per venderla.', { n: Math.round(en.wasted) })]);
  if (en.short > 0.5 && !en.subsOver && !en.linesOver) tips.push(['warn', TR('{n} di corrente mancano in reti senza collegamento fuori mappa: lì case e attività hanno poca corrente.', { n: Math.round(en.short) })]);
  if (game.waterSum && game.waterSum.demand > 0 && game.waterSum.cover < 0.95) tips.push(['warn', TR('L\'acqua non basta per tutti: costruisci altri pozzi o un depuratore e uno scarico.')]);
  if ((MM.thefts || 0) < 0) tips.push(['warn', TR('Ti rubano dei soldi: costruisci la polizia vicino alle case.')]);
  if (typeof netOn === 'function' && netOn()) {   // telefono e internet (telecom.js)
    const NS = netState();
    if (NS.pop >= EXPECT.net && NS.covPop / NS.pop < 0.7) tips.push(['warn', TR('{n} abitanti sono senza telefono e internet: metti un\'antenna radio o una torre vicino alle loro case (Servizi pubblici, Telecomunicazioni). La mappa Segnale ti fa vedere dove manca.', { n: Math.round(NS.pop - NS.covPop) })]);
    const offP = OFFICE_PROD_KEYS.filter(k => NS.prod[k].off > 0);
    if (offP.length) tips.push(['info', TR('Uffici a cui manca qualcosa per il loro prodotto ({list}): apri il pannello dell\'ufficio per vedere cosa serve.', { list: offP.map(k => opName(k)).join(', ') })]);
  }
  const stock = {};
  for (const b of game.buildings.values()) { for (const [g, q] of Object.entries(b.store || {})) addTo(stock, g, q); for (const [g, q] of Object.entries(b.input || {})) addTo(stock, g, q); }
  const piling = Object.keys(GOODS).filter(g => perMinute('made', g) > 0.5 && perMinute('used', g) + perMinute('sold', g) < perMinute('made', g) * 0.3 && (stock[g] || 0) > 40);
  if (piling.length) tips.push(['info', TR('Si accumulano senza essere usati o venduti: {list}. Mandali a un negozio, a una fabbrica che li usa o a un magazzino.', { list: piling.slice(0, 4).map(g => GOODS[g].name).join(', ') })]);
  if (typeof protestTip === 'function') { const pt = protestTip(); if (pt) tips.unshift(['warn', pt]); }   // manifestazione o gente scontenta (protest.js)
  if (!tips.length && run > 0) tips.push(['ok', TR('Tutto a posto: la città guadagna. Per guadagnare di più fai prodotti lavorati (valgono di più) e vendili nei negozi.')]);
  if (tips.length) {
    box.appendChild(el('h3', 'pg-sector', '💡 ' + TR('Consigli')));
    for (const [k, t] of tips.slice(0, 4)) box.appendChild(el('div', 'st-tip ' + k, t));
  }

  // ---------- da dove arrivano e dove vanno i soldi ----------
  box.appendChild(el('h3', 'pg-sector', '€ ' + TR('Da dove arrivano e dove vanno i soldi (al minuto)')));
  const two = el('div', 'st-two');
  const list = (title, items, cls, empty) => {
    const col = el('div', 'st-col'); col.appendChild(el('div', 'st-col-h ' + cls, title));
    if (!items.length) col.appendChild(el('div', 'pnote', empty));
    const mx = Math.max(1, ...items.map(r => Math.abs(r.v)));
    for (const r of items.sort((a, b) => Math.abs(b.v) - Math.abs(a.v))) {
      const row = el('div', 'st-bar-row'); if (r.hint) row.title = r.hint;
      const top = el('div', 'st-bar-top'); top.append(el('span', null, r.label), el('b', cls, eur(r.v)));
      const bar = el('div', 'st-bar'), fill = el('i', cls); fill.style.width = Math.max(3, Math.round(Math.abs(r.v) / mx * 100)) + '%'; bar.appendChild(fill);
      row.append(top, bar); if (r.hint) row.appendChild(el('small', null, r.hint));
      col.appendChild(row);
    }
    return col;
  };
  two.append(list(TR('Entrate'), rows.filter(r => r.v > 0), 'pos', TR('Ancora nessuna entrata.')),
    list(TR('Spese'), rows.filter(r => r.v < 0), 'neg', TR('Nessuna spesa fissa.')));
  box.appendChild(two);
  if (Math.abs(other) > 20) box.appendChild(el('div', 'pnote', other < 0 ? TR('In più, nell\'ultimo minuto hai speso {m} per costruire e comprare (strade, edifici, sblocchi, veicoli): non si ripete da solo.', { m: money(-other) }) : TR('In più, nell\'ultimo minuto sono rientrati {m} da demolizioni e vendite.', { m: money(other) })));

  // ---------- la città adesso ----------
  box.appendChild(el('h3', 'pg-sector', '🏙 ' + TR('La città adesso')));
  const cards = el('div', 'st-cards');
  const card = (label, value, cls, note) => { const c = el('div', 'st-card' + (cls ? ' ' + cls : '')); c.append(el('span', null, label), el('b', null, value)); if (note) c.appendChild(el('small', null, note)); cards.appendChild(c); };
  card(TR('Abitanti'), String(pop), '', TR('{a} lavorano, {b} senza lavoro', { a: Math.min(pop, game.employed || 0), b: jobless }));
  if (pop > 0 && game.happy != null) { const h = Math.round(game.happy); card(TR('Felicità'), h + '%', h < 40 ? 'neg' : h >= 65 ? 'pos' : '', TR('Clic su una casa per vedere perché')); }
  const bal = en.gen - en.demand;
  card(TR('Corrente'), en.imported > 0 ? TR('Ne manca') : en.exported > 0 ? TR('In più') : en.demand ? TR('Basta') : '–', en.imported > 0 ? 'neg' : en.demand ? 'pos' : '',
    TR('Prodotta {a} · usata {b}', { a: Math.round(en.gen), b: Math.round(en.demand) }));
  if (game.waterSum && game.waterSum.demand > 0) { const w = Math.round(Math.min(1, game.waterSum.cover) * 100); card(TR('Acqua'), w + '%', w < 95 ? 'neg' : 'pos', TR('Case e attività con l\'acqua')); }
  const tm = typeof tripModes === 'function' ? tripModes() : null;
  const red = (game.traffic && game.traffic.map === game.map && game.traffic.red) || 0;
  if (tm) { const pc = n => Math.round(n / tm.tot * 100) + '%'; card(TR('Come si muove la gente'), TR('{a} in auto', { a: pc(tm.car) }), '', tm.ferry ? [TR('{n} in bus', { n: pc(tm.bus) }), tm.metro ? TR('{n} in metro', { n: pc(tm.metro) }) : null, TR('{n} in traghetto', { n: pc(tm.ferry) }), TR('{n} a piedi', { n: pc(tm.walk) })].filter(Boolean).join(' · ') : tm.metro ? TR('{b} in bus · {m} in metro · {c} a piedi', { b: pc(tm.bus), m: pc(tm.metro), c: pc(tm.walk) }) : TR('{b} in bus · {c} a piedi', { b: pc(tm.bus), c: pc(tm.walk) })); }
  card(TR('Strade intasate'), String(red), red ? 'neg' : '', TR('vista del traffico: tasto {k}', { k: keyName(keyOf('traffic')) }));
  { const P = pollCity(); if (P.n) { const lv = pollLevel(P.avg), pc = Math.round(P.bad / P.n * 100);   // inquinamento (pollution.js)
    card(TR('Aria'), TR(POLL_WORDS[lv]), pc >= 25 ? 'neg' : pc ? '' : 'pos', TR('{p}% degli abitanti respira aria inquinata', { p: pc })); } }
  { const nc = typeof netCityCard === 'function' ? netCityCard() : null; if (nc) card(TR('Segnale'), nc[0], nc[1], nc[2]); }   // telefono e internet (telecom.js)
  box.appendChild(cards);

  // ---------- cosa produci ----------
  box.appendChild(el('h3', 'pg-sector', '📦 ' + TR('Cosa produci')));
  const tax = taxRate();
  const earnOf = g => GOODS[g].price ? perMinute('sold', g) * GOODS[g].price * tax : 0;
  let any = false;
  for (const [name, ic, cats] of STATS_SECTORS) {
    const goods = Object.keys(GOODS).filter(g => cats.includes(GOODS[g].cat) && (perMinute('made', g) || perMinute('used', g) || perMinute('sold', g) || stock[g] || S.total.made[g]));
    if (!goods.length) continue;
    any = true;
    const sec = el('div', 'st-sector');
    const head = el('div', 'st-sec-head'), se = goods.reduce((a, g) => a + earnOf(g), 0);
    head.append(icon(ic), el('b', null, TR(name)), el('span', 'st-sec-earn' + (se > 0 ? ' pos' : ''), se > 0 ? TR('{m} al minuto dalle vendite', { m: '+' + money(Math.round(se)) }) : TR('ancora niente venduto')));
    sec.appendChild(head);
    const t = el('table', 'man-table st-table');
    const h = el('tr');
    for (const x of [TR('Merce'), TR('Fatta'), TR('Usata'), TR('Venduta'), TR('Guadagno'), TR('Scorta'), TR('Come va')]) h.appendChild(el('th', null, x));
    t.appendChild(h);
    for (const g of goods) {
      const mk = perMinute('made', g), us = perMinute('used', g), so = perMinute('sold', g), st = stock[g] || 0, out = us + so;
      let state, scls;
      if (!mk && !out) { state = TR('Ferma'); scls = 'idle'; }
      else if (mk > 0.5 && out < mk * 0.5 && st > 20) { state = TR('Si accumula'); scls = 'warn'; }
      else if (out > mk * 1.3 + 0.5 && st < 10) { state = TR('Ne serve di più'); scls = 'neg'; }
      else { state = TR('In pari'); scls = 'pos'; }
      const r = el('tr'), c0 = el('td');
      c0.append(goodImg(g), document.createTextNode(' ' + GOODS[g].name));
      const e = earnOf(g);
      r.append(c0, el('td', 'num', fmt(mk)), el('td', 'num', fmt(us)), el('td', 'num', fmt(so)), el('td', 'num ' + (e > 0 ? 'pos' : ''), e > 0 ? '+' + money(Math.round(e)) : '–'), el('td', 'num', fmt(st)));
      const sc = el('td'); sc.appendChild(el('span', 'st-pill ' + scls, state)); r.appendChild(sc);
      t.appendChild(r);
    }
    sec.appendChild(t);
    box.appendChild(sec);
  }
  if (typeof officeStatsSection === 'function' && officeStatsSection(box)) any = true;   // prodotti degli uffici (telecom.js)
  if (!any) box.appendChild(el('div', 'pnote', TR('Ancora nessuna produzione: costruisci fattorie e attività.')));
  else box.appendChild(el('div', 'pnote', TR('Numeri al minuto. Guadagno = quello che entra nella città dalle vendite di quella merce (tasse al {p}%).', { p: Math.round(tax * 100) })));

  // ---------- dettagli della corrente (chiusi) ----------
  const det = el('details', 'st-details'); det.open = statsEnergyOpen;
  det.addEventListener('toggle', () => { statsEnergyOpen = det.open; });
  det.appendChild(el('summary', null, '⚡ ' + TR('Dettagli della corrente')));
  const ec = el('div', 'st-cards');
  const ecard = (label, value, cls, note) => { const c = el('div', 'st-card' + (cls ? ' ' + cls : '')); c.append(el('span', null, label), el('b', null, value)); if (note) c.appendChild(el('small', null, note)); ec.appendChild(c); };
  ecard(TR('Prodotta'), Math.round(en.gen).toLocaleString(LOCALE()));
  ecard(TR('Consumata'), Math.round(en.demand).toLocaleString(LOCALE()));
  ecard(TR('Bilancio'), (bal > 0 ? '+' : bal < 0 ? '−' : '') + Math.abs(Math.round(bal)), bal < 0 ? 'neg' : bal > 0 ? 'pos' : '');
  if (en.imported > 0) ecard(TR('Comprata da fuori'), '−' + Math.round(en.imported), 'neg', TR('{m} al minuto', { m: '−' + money(Math.round(en.imported * ELEC.importPrice * perMin)) }));
  if (en.exported > 0) ecard(TR('Venduta fuori'), '+' + Math.round(en.exported), 'pos', TR('{m} al minuto', { m: '+' + money(Math.round(en.exported * ELEC.exportPrice * perMin)) }));
  if (en.bats) ecard(TR('Batterie'), Math.round(en.charge / (en.bats * BATTERY.cap) * 100) + '%', '', TR('{n} stazioni di batterie', { n: en.bats }));
  if (en.subsOver || en.linesOver || en.cablesOver) ecard(TR('Colli di bottiglia'), String(en.subsOver + en.linesOver + en.cablesOver), 'neg', TR('sottostazioni, linee o cavi al limite'));
  det.appendChild(ec);
  if (!en.gen && !en.demand) det.appendChild(el('div', 'pnote', TR('Ancora nessuna rete elettrica.')));
  const plants = {};
  for (const b of game.buildings.values()) if (POWER[b.kind]) { const p = plants[b.kind] = plants[b.kind] || { n: 0, power: 0 }; p.n++; p.power += b.power || 0; }
  if (Object.keys(plants).length) {
    const t = el('table', 'man-table st-table');
    const h = el('tr'); for (const x of [TR('Centrale'), TR('Quante'), TR('Corrente')]) h.appendChild(el('th', null, x)); t.appendChild(h);
    for (const [k, p] of Object.entries(plants)) {
      const r = el('tr'), c0 = el('td'); c0.append(icon(k), document.createTextNode(' ' + BUILDINGS[k].name));
      r.append(c0, el('td', null, String(p.n)), el('td', null, String(Math.round(p.power)))); t.appendChild(r);
    }
    det.appendChild(t);
  }
  box.appendChild(det);
}

function initStats() {
  document.getElementById('stats-close').addEventListener('click', closeStats);
  document.getElementById('stats-btn').addEventListener('click', e => { e.target.blur(); toggleStats(); });
  const ub = document.getElementById('under-btn');
  if (ub) ub.addEventListener('click', e => { e.target.blur(); toggleUnderground(); });
  const tb = document.getElementById('traffic-btn');
  if (tb) tb.addEventListener('click', e => { e.currentTarget.blur(); toggleTrafficView(); });
  document.getElementById('stats').addEventListener('mousedown', e => { if (e.target.id === 'stats') closeStats(); });
}
