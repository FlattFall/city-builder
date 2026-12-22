// ---------- Ordini dalle altre città (0.30.0, 15/12, richiesta dell'utente: "aggiungi tutto" dopo la proposta) ----------
// Ogni tanto una città vicina chiede una merce che la città fa già (es. "Valleverde vuole 120 sedie in 20 minuti:
// paga 4.800 €"). Si accetta o si rifiuta nella finestra Ordini (tasto O). Per consegnare serve il Centro spedizioni
// (exportHub, 3x2): le attività e i magazzini ci mandano la merce con i furgoni come a una destinazione qualsiasi
// (lui prende SOLO quello che gli ordini accettati chiedono ancora), e i suoi camion la portano fuori dalla mappa
// lungo la strada principale. Finito in tempo = premio intero; scaduto = metà del valore di quello che è arrivato.
// game.orders = { list, next, seq, done, failed, earned, hist } (salvato in save.js).
const ORDERS = { minPop: 20, first: 120, every: [150, 300], maxOffers: 2, maxActive: 3, offerLife: 300,
  minTime: 600, maxTime: 1800, mul: 2.2, bonus: 250, failPay: 0.5, truck: 40, sendEvery: 3 };
const ORDER_CITIES = ['Valleverde', 'Portoalto', 'Montefiore', 'Borgonuovo', 'Lagoscuro', 'Rocca Bianca', 'San Pietrino', 'Villamare', 'Collerosso', 'Pratofiorito'];
const HUB_STRIPE = '#24508f';

function orders() {
  if (!game.orders) game.orders = { list: [], next: null, seq: 0, done: 0, failed: 0, earned: 0, hist: [] };
  if (!game.orders.hist) game.orders.hist = [];
  return game.orders;
}
function orderValue(g) { const G = GOODS[g]; return G.price || G.value || 1; }
function orderLeft(o) { return Math.max(0, o.qty - o.got - (o.ship || 0)); }
function orderById(id) { return orders().list.find(o => o.id === id) || null; }
function ordersActive() { return orders().list.filter(o => o.state === 'active'); }
function ordersOffered() { return orders().list.filter(o => o.state === 'offer'); }
function exportHubs() { return [...game.buildings.values()].filter(b => b.kind === 'exportHub'); }
// quanta merce g i centri spedizioni devono ancora ricevere (ordini accettati, tolto quello già nei centri o in viaggio)
function hubNeed(g) {
  let n = 0;
  for (const o of orders().list) if (o.state === 'active' && o.good === g) n += orderLeft(o);
  if (n <= 0) return 0;
  for (const b of game.buildings.values()) if (b.kind === 'exportHub') n -= (b.store[g] || 0);
  return Math.max(0, n);
}
function hubFree(b, g) { return Math.max(0, Math.min(CAPS.exportHub.store - sumOf(b.store), hubNeed(g))); }

// salvataggio: i tempi si salvano come secondi che mancano (game.simT riparte da capo a ogni caricamento)
function ordersSave() {
  const O = orders(), now = game.simT || 0, rel = t => t == null ? undefined : Math.round(t - now);
  return { seq: O.seq, done: O.done, failed: O.failed, earned: O.earned, hist: O.hist, next: rel(O.next),
    list: O.list.map(o => Object.assign({}, o, { ship: 0, got: o.got + (o.ship || 0), deadline: rel(o.deadline), expire: rel(o.expire) })) };
}
function ordersLoad(d) {
  const now = game.simT || 0, abs = t => t == null ? undefined : now + t;
  game.orders = { seq: d.seq || 0, done: d.done || 0, failed: d.failed || 0, earned: d.earned || 0, hist: d.hist || [], next: d.next == null ? null : now + d.next,
    list: (d.list || []).filter(o => GOODS[o.good]).map(o => Object.assign({}, o, { ship: 0, deadline: abs(o.deadline), expire: abs(o.expire) })) };
}

// ---- nuove richieste ----
function orderCandidates() {
  const made = (stats().total || {}).made || {}, busy = new Set(orders().list.map(o => o.good));
  return Object.keys(made).filter(g => GOODS[g] && made[g] > 0 && !busy.has(g) && GOODS[g].cat !== 'energy' && (madeRate(g) > 0 || !(stats().mk && stats().mk.length >= 3)));   // solo merce che si fa ancora (se si sa già)
}
function orderPick(list) {   // le merci lavorate (che valgono di più) escono più spesso
  let tot = 0; const w = list.map(g => { const v = Math.sqrt(orderValue(g)); tot += v; return v; });
  let r = Math.random() * tot;
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}
function newOrderOffer() {
  const list = orderCandidates();
  if (!list.length) return null;
  const g = orderPick(list), O = orders(), rate = madeRate(g);
  // circa 6 minuti di produzione, e mai più di quello che si fa nel tempo massimo (metà va altrove): prima almeno 15 pezzi
  // in un tempo calcolato come se se ne facessero 1,5 al minuto, e la merce lenta (armadi, giacche) scadeva sempre
  const slow = Math.floor(rate * (ORDERS.maxTime - 300) / 60 / 2 / 5) * 5;
  const qty = rate > 0 ? Math.max(5, Math.min(250, slow, Math.max(15, Math.round(rate * 6 / 5) * 5))) : 15;
  const time = Math.round(Math.max(ORDERS.minTime, Math.min(ORDERS.maxTime, qty / (rate > 0 ? Math.max(rate, 0.2) : 1.5) * 60 * 2 + 300)) / 60) * 60;
  const reward = Math.round((qty * orderValue(g) * ORDERS.mul + ORDERS.bonus) / 10) * 10;
  const o = { id: ++O.seq, city: ORDER_CITIES[Math.floor(Math.random() * ORDER_CITIES.length)], good: g, qty, got: 0, ship: 0,
    reward, time, state: 'offer', expire: game.simT + ORDERS.offerLife };
  O.list.push(o);
  toast(TR('Nuova richiesta da {c}: {q} {g} per {m}. Apri gli Ordini ({k}).', { c: o.city, q: qty, g: GOODS[g].name.toLowerCase(), m: money(reward), k: keyName(keyOf('orders')).toUpperCase() }), 5000, 'ok');
  ordersBadge();
  return o;
}
function orderAccept(id) {
  const o = orderById(id);
  if (!o || o.state !== 'offer') return false;
  if (ordersActive().length >= ORDERS.maxActive) { toast(TR('Hai già {n} ordini in corso', { n: ORDERS.maxActive })); return false; }
  o.state = 'active'; o.deadline = game.simT + o.time; delete o.expire;
  orderLink(o);
  game.dirty = true; ordersBadge();
  return true;
}
// Ordine accettato: chi fa la merce (o la tiene in magazzino) la manda al Centro spedizioni più vicino. Prima le
// prove di tutto il gioco (16/12) hanno mostrato che gli ordini di merce che andava solo altrove (bovini al macello,
// legna al supermercato, pane venduto al banco) scadevano sempre: bisognava ricordarsi di aggiungere il centro a mano.
// Il centro prende solo quello che gli ordini chiedono ancora, quindi dopo la merce torna a andare dove andava prima.
function orderLink(o) {
  const hubs = exportHubs();
  if (!hubs.length) return [];
  const g = o.good, made = [];
  for (const p of game.buildings.values()) {
    if (p.kind === 'exportHub' || !hasShipping(p) || !destKindsOf(p).includes('exportHub')) continue;
    if (isWarehouse(p) ? !((p.store || {})[g] > 0) : !goodsOut(p).includes(g)) continue;
    const h = hubs.map(h => [distHome(p, h), h]).filter(([d]) => d <= AUTO_DEST.range).sort((x, y) => x[0] - y[0])[0];
    if (!h || p.dests.some(id => hubs.some(x => x.id === id))) continue;
    if (autoDestRoute(p, h[1]) <= 0) continue;
    p.dests.push(h[1].id); cleanSplit(p); made.push(p);
  }
  if (made.length) toast(TR('Ora mandano {g} al Centro spedizioni: {list}', { g: GOODS[g].name.toLowerCase(), list: made.slice(0, 3).map(buildingName).join(', ') + (made.length > 3 ? ' (+' + (made.length - 3) + ')' : '') }), 4500, 'ok');
  return made;
}
function orderDecline(id) {
  const O = orders(), o = orderById(id);
  if (!o) return false;
  O.list = O.list.filter(x => x !== o);
  ordersBadge();
  return true;
}
function orderClose(o, ok) {
  const O = orders();
  O.list = O.list.filter(x => x !== o);
  // merce rimasta nei centri spedizioni che nessun altro ordine chiede più: conta come consegnata (era già lì, mancava
  // solo il camion) e quella in più si vende a metà; prima restava nel centro per sempre e lo riempiva (prove del 16/12)
  let extra = -orders().list.filter(x => x.state === 'active' && x.good === o.good).reduce((a, x) => a + orderLeft(x), 0);
  for (const h of exportHubs()) extra += (h.store[o.good] || 0);
  if (extra > 0) {
    let left = extra;
    for (const h of exportHubs()) { const q = Math.min(left, h.store[o.good] || 0); if (q > 0) { addTo(h.store, o.good, -q); left -= q; } }
    const use = ok ? 0 : Math.min(extra, o.qty - o.got); o.got += use;
    const sold = Math.round((extra - use) * orderValue(o.good) * ORDERS.failPay);
    if (sold > 0) { game.money += sold; noteMoney('orders', sold); O.earned += sold; }
  }
  const pay = ok ? o.reward : Math.round(o.reward * (o.got / o.qty) * ORDERS.failPay / 10) * 10;
  if (pay > 0) { game.money += pay; noteMoney('orders', pay); O.earned += pay; }
  if (ok) O.done++; else O.failed++;
  O.hist.unshift({ city: o.city, good: o.good, qty: o.qty, got: o.got, ok, pay });
  O.hist.length = Math.min(O.hist.length, 6);
  if (ok) toast(TR('Ordine completato: {c} ti paga {m}', { c: o.city, m: money(pay) }), 4500, 'ok');
  else toast(TR('Ordine scaduto: {c} ti paga solo {m} per quello che è arrivato', { c: o.city, m: money(pay) }), 4500);
  updateHud(); ordersBadge();
}

// ---- camion del centro spedizioni: portano la merce fuori dalla mappa ----
function hubShip(b, o) {
  const g = o.good, q = Math.min(b.store[g] || 0, orderLeft(o), ORDERS.truck);
  if (q <= 0) return false;
  const exits = entryTiles();
  const route = exits.length && findRoute(accessTiles(b), exits);
  if (!route) { b.status = TR('Nessuna strada fino alla strada principale: i camion non escono dalla città'); return false; }
  addTo(b.store, g, -q); o.ship = (o.ship || 0) + q; vanOut(b);
  b.status = TR('Camion in viaggio verso {c}', { c: o.city });
  const bid = b.id, oid = o.id;
  spawnVehicle({
    kind: 'van', from: bid, good: g, load: q, cargo: { [g]: q }, stripe: HUB_STRIPE, tiles: route, pts: routePoints(route, false, true), speed: VAN_SPEED,
    arrive() {
      const f = game.buildings.get(bid); if (f) { vanHome(f); f.status = ''; }
      const oo = orderById(oid);
      if (oo) { oo.ship = Math.max(0, oo.ship - q); oo.got += q; if (oo.got >= oo.qty) orderClose(oo, true); }
    },
    cancel() {
      const f = game.buildings.get(bid); if (f) { vanHome(f); addTo(f.store, g, q); }
      const oo = orderById(oid); if (oo) oo.ship = Math.max(0, oo.ship - q);
    },
  });
  return true;
}

function ordersTick(dt) {
  const O = orders(), now = game.simT || 0;
  if (O.next == null) O.next = now + ORDERS.first;
  for (const o of [...O.list]) {
    if (o.state === 'offer' && now > o.expire) { O.list = O.list.filter(x => x !== o); ordersBadge(); }
    else if (o.state === 'active' && o.got >= o.qty) orderClose(o, true);
    else if (o.state === 'active' && now > o.deadline && !(o.ship > 0)) orderClose(o, false);   // con un camion in viaggio si aspetta che arrivi
  }
  if (now >= O.next) {
    O.next = now + ORDERS.every[0] + Math.random() * (ORDERS.every[1] - ORDERS.every[0]);
    if (game.population >= ORDERS.minPop && ordersOffered().length < ORDERS.maxOffers && ordersActive().length < ORDERS.maxActive) newOrderOffer();
  }
  // centri spedizioni: un camion ogni tanto per l'ordine che scade prima
  for (const b of game.buildings.values()) {
    if (b.kind !== 'exportHub' || b.build || !b.workers) continue;
    b.full = sumOf(b.store) >= CAPS.exportHub.store;
    if ((b.sendT = (b.sendT || 0) - dt) > 0 || vansBusy(b)) continue;
    b.sendT = ORDERS.sendEvery;
    const list = ordersActive().filter(o => (b.store[o.good] || 0) > 0 && orderLeft(o) > 0).sort((p, q) => p.deadline - q.deadline);
    if (list.length) hubShip(b, list[0]);
  }
}

// ---- pulsante in alto e finestra Ordini ----
function ordersBadge() {
  const btn = document.getElementById('orders-btn');
  if (!btn) return;
  let s = btn.querySelector('.obadge');
  const n = game.started ? ordersOffered().length : 0;
  if (!s) { s = document.createElement('span'); s.className = 'obadge'; btn.appendChild(s); }
  s.textContent = n ? String(n) : '';
  s.hidden = !n;
}
let ordersOpen = false, ordersTimer = 0;
function ordersIsOpen() { return ordersOpen; }
function openOrders() {
  if (typeof closeGoals === 'function') closeGoals();   // goals.js
  if (!game.started) return;
  closeBigWindows('orders');
  ordersOpen = true; document.getElementById('orders').hidden = false; game.hover = null;
  renderOrders();
}
function closeOrders() { ordersOpen = false; const w = document.getElementById('orders'); if (w) w.hidden = true; }
function toggleOrders() { if (ordersOpen) closeOrders(); else openOrders(); }
function ordersUpdate(dt) {
  if (!ordersOpen) return;
  if ((ordersTimer -= dt) > 0) return;
  ordersTimer = 1;
  const sc = document.querySelector('#orders .ov-body'), top = sc ? sc.scrollTop : 0;
  renderOrders();
  if (sc) sc.scrollTop = top;
}
function orderTime(s) { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return m >= 1 ? TR('{m} min', { m }) : TR('{s} s', { s }); }
function renderOrders() {
  const body = document.getElementById('orders-body'), O = orders(), now = game.simT || 0;
  document.getElementById('orders-sub').textContent = TR('Completati: {a} · Guadagnati: {m}', { a: O.done, m: money(O.earned) });
  body.textContent = '';
  const hubs = exportHubs();
  if (!hubs.length) body.appendChild(el('div', 'or-tip warn', TR('Per consegnare serve un Centro spedizioni (Industrie): costruiscilo collegato alla strada principale, poi mandagli la merce dalle fabbriche o dai magazzini come a una destinazione qualsiasi.')));
  const card = (o) => {
    const d = el('div', 'or-card' + (o.state === 'active' ? ' active' : ''));
    const head = el('div', 'or-head');
    head.append(goodImg(o.good, 'or-gicon'), el('div', 'or-title', TR('{c} vuole {q} {g}', { c: o.city, q: o.qty, g: GOODS[o.good].name.toLowerCase() })), el('div', 'or-pay', money(o.reward)));
    d.appendChild(head);
    if (o.state === 'offer') {
      d.appendChild(el('div', 'or-line', TR('Tempo per consegnare: {t} · La richiesta scade tra {e}', { t: orderTime(o.time), e: orderTime(o.expire - now) })));
      const rate = Math.round(perMinute('made', o.good));
      if (rate > 0) d.appendChild(el('div', 'or-line', TR('Ne fai circa {n} al minuto', { n: rate })));
      const btns = el('div', 'or-btns');
      const yes = el('button', 'or-yes', TR('✓ Accetta')), no = el('button', 'or-no', TR('✕ Rifiuta'));
      yes.addEventListener('click', () => { orderAccept(o.id); renderOrders(); });
      no.addEventListener('click', () => { orderDecline(o.id); renderOrders(); });
      btns.append(yes, no); d.appendChild(btns);
    } else {
      const inHub = hubs.reduce((t, b) => t + (b.store[o.good] || 0), 0);
      const bar = el('div', 'or-bar'), fill = el('div', 'or-fill'), fill2 = el('div', 'or-fill2');
      fill.style.width = Math.min(100, o.got / o.qty * 100) + '%'; fill2.style.width = Math.min(100, (o.got + (o.ship || 0)) / o.qty * 100) + '%';
      bar.append(fill2, fill); d.appendChild(bar);
      const left = o.deadline - now;
      d.appendChild(el('div', 'or-line', TR('Consegnati: {a} / {b} · in viaggio: {s} · nel centro spedizioni: {h}', { a: o.got, b: o.qty, s: o.ship || 0, h: inHub })));
      d.appendChild(el('div', 'or-line' + (left < 120 ? ' late' : ''), TR('Tempo rimasto: {t}', { t: orderTime(left) })));
    }
    return d;
  };
  const act = ordersActive(), off = ordersOffered();
  if (act.length) { body.appendChild(el('h3', 'pg-sector', TR('In corso'))); act.forEach(o => body.appendChild(card(o))); }
  if (off.length) { body.appendChild(el('h3', 'pg-sector', TR('Nuove richieste'))); off.forEach(o => body.appendChild(card(o))); }
  if (!act.length && !off.length) body.appendChild(el('div', 'or-tip', game.population < ORDERS.minPop
    ? TR('Le altre città fanno richieste quando la tua ha almeno {n} abitanti.', { n: ORDERS.minPop })
    : TR('Nessuna richiesta per ora: arrivano ogni qualche minuto e chiedono le merci che la città produce già.')));
  if (act.length) body.appendChild(el('div', 'or-tip', TR('Come si consegna: quando accetti un ordine, chi fa quella merce (o la tiene in un magazzino) la manda da solo al Centro spedizioni più vicino; lo cambi nel pannello, scheda Spedizioni. Il centro prende solo quello che gli ordini chiedono e i suoi camion lo portano fuori città lungo la strada principale.')));
  if (O.hist.length) {
    body.appendChild(el('h3', 'pg-sector', TR('Ultimi ordini')));
    for (const h of O.hist) body.appendChild(el('div', 'or-hist ' + (h.ok ? 'ok' : 'ko'), (h.ok ? '✓ ' : '✕ ') + TR('{c}: {a}/{b} {g} - pagato {m}', { c: h.city, a: h.got, b: h.qty, g: GOODS[h.good].name.toLowerCase(), m: money(h.pay) })));
  }
}
// pannello del centro spedizioni
function exportHubSection(box, b) {
  box.appendChild(el('div', 'psect', TR('Ordini')));
  const act = ordersActive();
  if (!act.length) box.appendChild(el('div', 'pnote', TR('Nessun ordine in corso: accettane uno nella finestra Ordini.')));
  for (const o of act) box.appendChild(liveText('div', 'pnote', () => TR('{c}: {g} {a} / {b} (qui {h})', { c: o.city, g: GOODS[o.good].name, a: o.got + (o.ship || 0), b: o.qty, h: b.store[o.good] || 0 })));
  const btn = el('button', 'pupgrade', TR('Apri gli ordini'));
  btn.addEventListener('click', () => openOrders());
  box.appendChild(btn);
}
addEventListener('load', () => {
  const c = document.getElementById('orders-close'); if (c) c.addEventListener('click', closeOrders);
  const b = document.getElementById('orders-btn'); if (b) b.addEventListener('click', e => { e.currentTarget.blur(); toggleOrders(); });
});

// ============ Centro spedizioni 3x2 ============
// capannone logistico bianco con la fascia blu e quattro banchine, insegna con le merci, palazzina di vetro degli
// uffici a destra, container impilati, due camion in retromarcia alle banchine, bancali e muletto. Entrata al centro
// (u 1.5): davanti resta libero il passaggio u 1.24..1.76.
function drawExportHub(c, ax, ay, base, r) { withRotRect(3, 2, () => drawExportHub32(c, ax, ay, base, r)); }
function drawExportHub32(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const wall = hflat('#e6e9ee', '#bcc3cc', '#8a949e'), band = HUB_STRIPE, HB = [0.1, 0.16, 2.3, 1.2], H = 24;
  const G = (bx, col) => groundRect(c, ax, ay, base, bx, r, col), L = (pts, col, w) => groundLine(c, ax, ay, base, r, pts, col, w);
  G([0.04, 1.2, 2.96, 1.98], '#8b8e94');              // piazzale
  G([2.36, 0.1, 2.96, 1.2], '#9a9da2');               // cortile degli uffici e dei container
  if (DETAIL) {
    for (const u of [0.35, 0.75, 1.93]) L([[u - 0.13, 1.34], [u - 0.13, 1.94]], '#eeeeee', 0.5), L([[u + 0.13, 1.34], [u + 0.13, 1.94]], '#eeeeee', 0.5);
    L([[1.24, 1.98], [1.24, 1.38]], '#f2c230', 0.7); L([[1.76, 1.98], [1.76, 1.38]], '#f2c230', 0.7);
  }
  const docks = [[0.22, 0.48], [0.62, 0.88], [1.8, 2.06]];
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: HB, h: H, col: wall, doors: [
        ...docks.map(([a, b]) => ({ face: '+v', a, b, z0: 3, z1: 11.5, color: '#6f7780' })),
        { face: '+v', a: 1.36, b: 1.64, z1: 8, color: '#3d4a5c' },                                   // porta del personale
        { face: '+v', a: 0.1, b: 2.3, z0: 20.6, z1: 22, color: band }, { face: '-v', a: 0.1, b: 2.3, z0: 20.6, z1: 22, color: band },
        { face: '+u', a: 0.16, b: 1.2, z0: 20.6, z1: 22, color: band }, { face: '-u', a: 0.16, b: 1.2, z0: 20.6, z1: 22, color: band },
        ...agWins('-u', [0.3, 0.6, 0.9], 14, 17.5, 0.18), ...agWins('+u', [0.3, 0.6, 0.9], 14, 17.5, 0.18),
        ...agWins('-v', [0.3, 0.75, 1.2, 1.65, 2.05], 14, 17.5, 0.2),
        { face: '-v', a: 0.9, b: 1.3, z1: 11, color: '#6f7780' }, { face: '-u', a: 0.5, b: 0.66, z1: 7.5, color: '#3d4a5c' },
        { face: '+u', a: 0.5, b: 0.9, z1: 11, color: '#6f7780' },
        agSign('+v', HB, 0.62, 2.06, 13.2, 19.2, band, ['chairs', 'cheese', 'shirts', 'planks']),
      ], after(bx, top) {
        agRibs(HB, 0, 20.6, 0.05, '#7d8894', 0.22);
        for (const [a, b] of docks) agRollerLines('+v', HB, a, b, 3, 11.5);
        agRollerLines('-v', HB, 0.9, 1.3, 0, 11); agRollerLines('+u', HB, 0.5, 0.9, 0, 11);
        agFlatRoof(HB, top, '#8e98a2');
        if (DETAIL) for (const u of [0.3, 0.75, 1.2, 1.65]) agSkylight(u, 0.34, u + 0.2, 1.02, top);
        agSignPaint(HB, this.doors);
      } },
      { box: [1.94, 0.44, 2.06, 0.56], h: 2.5, z: H, col: hflat('#9aa3ad', '#7d8691', '#b4bcc5') },   // condizionatori bassi sul tetto
      { box: [1.94, 0.76, 2.06, 0.88], h: 2.5, z: H, col: hflat('#9aa3ad', '#7d8691', '#b4bcc5') },
    ] },
    // banchina di carico con i paracolpi
    { box: [0.14, 1.2, 2.26, 1.3], h: 3, col: AGC.concrete, after(bx, top) {
      if (!DETAIL) return; aline(c, sbP(0.14, 1.3, top), sbP(2.26, 1.3, top), '#f2c230', 0.9);
      if (sbSeen('+v')) for (const [a, b] of docks) for (const u of [a + 0.04, b - 0.04]) { const p = agP(u, 1.3, 1.2); c.fillStyle = '#1e1e22'; c.fillRect(p[0] - 0.8, p[1] - 1.5, 1.6, 2); }
    } },
    // palazzina degli uffici di vetro
    { group: [
      { box: [2.44, 0.2, 2.9, 0.84], h: 22, col: hflat('#c4dcf0', '#8fb0d0', '#7d8792'), doors: [
        { face: '+v', a: 2.58, b: 2.76, z1: 7, color: '#2f3d52' },
        ...agWins('+v', [2.5, 2.7], 10, 13.5, 0.12), ...agWins('+v', [2.5, 2.7], 15.5, 19, 0.12),
        ...agWins('-v', [2.5, 2.7], 4, 7.5, 0.12), ...agWins('-v', [2.5, 2.7], 10, 13.5, 0.12), ...agWins('-v', [2.5, 2.7], 15.5, 19, 0.12),
        ...agWins('+u', [0.28, 0.48, 0.66], 4, 7.5, 0.13), ...agWins('+u', [0.28, 0.48, 0.66], 10, 13.5, 0.13), ...agWins('+u', [0.28, 0.48, 0.66], 15.5, 19, 0.13),
        ...agWins('-u', [0.28, 0.48, 0.66], 10, 13.5, 0.13), ...agWins('-u', [0.28, 0.48, 0.66], 15.5, 19, 0.13),
        { face: '+v', a: 2.44, b: 2.9, z0: 20.4, z1: 22, color: band }, { face: '+u', a: 0.2, b: 0.84, z0: 20.4, z1: 22, color: band },
        { face: '-v', a: 2.44, b: 2.9, z0: 20.4, z1: 22, color: band }, { face: '-u', a: 0.2, b: 0.84, z0: 20.4, z1: 22, color: band },
      ], after(bx, top) { agFlatRoof([2.44, 0.2, 2.9, 0.84], top); } },
      pbFlag(2.84, 0.26, 32, ['#24508f', '#f2c230', '#24508f']),
    ] },
    // container impilati davanti agli uffici
    { group: [
      { box: [2.42, 0.96, 2.92, 1.16], h: 9, col: hflat('#d9752e', '#ad5a22', '#c46a2a') },
      { box: [2.42, 0.96, 2.92, 1.16], h: 9, z: 9, col: hflat('#2f78c4', '#235c98', '#2a6cb0') },
    ] },
    // camion in retromarcia alle banchine, bancali e muletto a destra (lontani dal passaggio)
    agVehicle('van', 0.35, 1.6, true), agVehicle('van', 1.93, 1.6, true),
    agPallet(2.5, 1.42, 'boxes', '#c9a46a'), agPallet(2.7, 1.42, 'boxes', '#dcbf8a', 5), agPallet(2.88, 1.42, 'sacks', '#e8dcc0'),
    agForklift(2.66, 1.74), agLamp(0.08, 1.36), agLamp(2.94, 1.9),
  ]);
}
