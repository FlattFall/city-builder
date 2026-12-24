// ---------- Telecomunicazioni e prodotti degli uffici (telecom.js, 0.67.0, 24/12, sesto e ultimo gruppo della lista
// dell'utente dopo il confronto con Cities: Skylines II: "telecomunicazioni antenna radio torre server farm, prodotti
// degli uffici software telecomunicazioni banche media") ----------
// RETE. Tre edifici (TELECOM):
//   ANTENNA RADIO (`radioMast`, 1x1, da subito): porta il SEGNALE (telefono e internet) agli edifici entro `radius` tile
//     (zona quadrata come tutti i servizi, distHome). Niente lavoratori (`infra`), ma consuma corrente (`pwr` in
//     BUILDINGS: isConsumer la conta) e senza corrente è spenta.
//   TORRE DELLE TELECOMUNICAZIONI (`telecomTower`, 2x2): segnale in una zona molto più grande e in più RADIO E TV
//     (serve agli uffici dei media). Vuole i tecnici.
//   SERVER FARM (`serverFarm`, 4x3): con una server farm al lavoro chi ha il segnale ha l'INTERNET VELOCE (più
//     felicità) e gli uffici possono fare il software; ogni server farm in più allarga il mercato del software.
//     Consuma tanta corrente e acqua (raffreddamento), ci lavora chi ha fatto la scuola superiore (EDU_WORK).
// Un impianto LAVORA (netWhy null) se non è in cantiere / in fiamme / danneggiato, ha la corrente e (torre e server
// farm) almeno metà dei tecnici. Mentre lavora costa `upkeep` € al minuto (voce 'telecom' della finestra Produzione).
// Chi è coperto: sigOf(b) = bit 1 segnale, bit 2 radio e TV (una torre); netAt(x, y) lo stesso per un tile (mappa).
// Felicità (netHappy da houseHappiness): con il segnale +2 (+3 con l'internet veloce); senza, da EXPECT.net abitanti,
// -3; con una torre che copre la casa e almeno un ufficio dei media al lavoro +1 (radio e TV della città).
// Radiotelescopio: un'antenna o una torre nella sua zona di silenzio disturba come TELECOM.noise edifici (rsNoise).
// PRODOTTI DEGLI UFFICI. Ogni ufficio (offices.js) sceglie nel pannello cosa produce: b.prod (salvato; manca = servizi,
// come sempre). OFFICE_PRODS: software (vuole una server farm al lavoro e il segnale), telecom (il segnale), finance
// (una banca con gli impiegati in città), media (una torre che copra l'ufficio). Se quello che serve c'è l'ufficio
// rende di più: 1 + (mult - 1) x f, dove f = min(1, mercato / lavoratori che fanno quel prodotto): il mercato di ogni
// prodotto è quanti lavoratori la città assorbe (opMarket: cresce con gli abitanti coperti, le server farm, le
// banche), così conviene far fare cose diverse agli uffici. Se manca qualcosa rende come un ufficio normale: mai meno
// di prima. Il colore e il marchio dell'ufficio cambiano con il prodotto (OF_BR in offices.js).
// Stato in game.telecom (non salvato: si rifà ogni secondo di gioco in netRefresh). Disegni in telecom-bld.js.
const TELECOM = {
  radioMast: { radius: 12, upkeep: 3 },
  telecomTower: { radius: 30, upkeep: 15, tv: true },
  serverFarm: { upkeep: 45 },
  staff: 0.5, bill: 20,
  happy: 2, fast: 1, none: -3, tvHappy: 1,
  noise: 5,   // un'antenna nella zona del radiotelescopio disturba come 5 edifici
};
const NET_KINDS = { radioMast: 1, telecomTower: 1, serverFarm: 1 };
const OFFICE_PRODS = {
  software: { name: 'Software', short: 'Software', mult: 1.3, col: '#4f5bd5', colD: '#3b45a8' },
  telecom: { name: 'Telecomunicazioni', short: 'Telecom', mult: 1.2, col: '#e07b1a', colD: '#b05f12' },
  finance: { name: 'Banche e finanza', short: 'Banche', mult: 1.2, col: '#c99a1e', colD: '#9c7614' },
  media: { name: 'Media e TV', short: 'Media e TV', mult: 1.2, col: '#c2367a', colD: '#962a5e' },   // ('Media' da solo è già la grandezza della mappa nelle traduzioni)
};
const OFFICE_PROD_KEYS = ['software', 'telecom', 'finance', 'media'];
// mercato di ogni prodotto, in lavoratori: base + ...
const OFFICE_MARKET = { base: 12, server: 100, cov: 0.04, pop: 0.03, bank: 40, tv: 0.04 };
if (typeof EXPECT !== 'undefined') EXPECT.net = 300;
if (typeof HAPPY_LABELS !== 'undefined') { HAPPY_LABELS.net = 'Telefono e internet'; HAPPY_LABELS.tv = 'Radio e TV della città'; }

function netOn() { return typeof window === 'undefined' || !window.__noNet; }   // le prove vecchie spengono il bisogno del segnale
function netState() {
  if (!game.telecom || game.telecom.map !== game.map) {
    game.telecom = { map: game.map, ver: 0, key: '', st: [], srv: 0, bank: false, media: 0, pop: 0, covPop: 0, tvPop: 0, t: 0, bill: TELECOM.bill, tip: false, prod: {} };
    for (const k of OFFICE_PROD_KEYS) game.telecom.prod[k] = { n: 0, off: 0, S: 0, M: OFFICE_MARKET.base, f: 1, rate: 0 };
  }
  return game.telecom;
}
// perché l'impianto non lavora (null = lavora)
function netWhy(b) {
  if (!b || b.build || b.fire || b.dmg) return 'off';
  if (b.kind !== 'radioMast' && (b.workers || 0) < jobsBase(b) * TELECOM.staff) return 'staff';
  if (!game.freePeople && (b.powered || 0) < 0.5) return 'power';
  return null;
}
function netLive(b) { return b && NET_KINDS[b.kind] && !netWhy(b) ? 1 : 0; }
// segnale su un edificio (anche finto: { kind, ax, ay, rot }): bit 1 = telefono e internet, bit 2 = radio e TV
function sigOf(b) {
  const S = netState();
  if (b._nv && b._nv.ver === S.ver && b._nv.map === game.map && b._nv.ax === b.ax && b._nv.ay === b.ay) return b._nv.v;
  let v = 0;
  for (const s of S.st) {
    if ((v & s.bit) === s.bit) continue;
    if (distHome(s.b, b) <= s.R) v |= s.bit;
  }
  if (b.id) b._nv = { ver: S.ver, map: game.map, ax: b.ax, ay: b.ay, v };
  return v;
}
function netAt(x, y) {
  let v = 0;
  for (const s of netState().st) {
    if ((v & s.bit) === s.bit) continue;
    if (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1) v |= s.bit;
  }
  return v;
}
// ---- prodotti degli uffici ----
function officeProd(b) { return b && OFFICE_PRODS[b.prod] ? b.prod : null; }
// cosa manca a questo ufficio per fare il prodotto p (null = niente)
function opWhy(b, p = officeProd(b)) {
  if (!p) return null;
  const S = netState();
  if (p === 'software') return !S.srv ? 'server' : !(sigOf(b) & 1) ? 'signal' : null;
  if (p === 'telecom') return sigOf(b) & 1 ? null : 'signal';
  if (p === 'finance') return S.bank ? null : 'bank';
  if (p === 'media') return sigOf(b) & 2 ? null : 'tower';
  return null;
}
const OP_WHY = {
  server: 'serve una server farm che lavora.',
  signal: 'qui non arriva il segnale: metti un\'antenna radio o una torre vicino.',
  bank: 'serve una banca con gli impiegati in città.',
  tower: 'serve una torre delle telecomunicazioni che copra questo ufficio.',
};
const OP_GROW = {
  software: 'Il mercato del software cresce con ogni server farm.',
  telecom: 'Il mercato delle telecomunicazioni cresce con gli abitanti che hanno il segnale.',
  finance: 'Il mercato delle banche cresce con gli abitanti e con ogni banca.',
  media: 'Il mercato dei media cresce con gli abitanti coperti da una torre delle telecomunicazioni.',
};
function opMarket(p, S = netState()) {
  const M = OFFICE_MARKET;
  if (p === 'software') return M.base + M.server * S.srv;
  if (p === 'telecom') return M.base + M.cov * S.covPop;
  if (p === 'finance') return M.base + M.pop * S.pop + M.bank * (S.banks || 0);
  if (p === 'media') return M.base + M.tv * S.tvPop;
  return M.base;
}
// quanto rende in più questo ufficio per il suo prodotto (1 = come un ufficio normale); in officeRate
function opMul(b) {
  const p = officeProd(b);
  if (!p || opWhy(b, p)) return 1;
  return 1 + (OFFICE_PRODS[p].mult - 1) * netState().prod[p].f;
}
function opBrand(b) { const p = officeProd(b); return p ? OFFICE_PRODS[p] : null; }
function opName(p) { return p ? TR(OFFICE_PRODS[p].name) : TR('Servizi'); }

// ---- aggiornamento (una volta al secondo di gioco) ----
function netRefresh() {
  const S = netState(), st = [];
  let srv = 0, banks = 0, key = '';
  const offices = [];
  for (const b of game.buildings.values()) {
    const k = b.kind;
    if (NET_KINDS[k]) {
      if (netWhy(b)) continue;
      if (k === 'serverFarm') { srv++; continue; }
      const R = TELECOM[k].radius, D = dimsOf(b);
      st.push({ b, R, bit: TELECOM[k].tv ? 3 : 1, x0: b.ax - R, y0: b.ay - R, x1: b.ax + D.w - 1 + R, y1: b.ay + D.h - 1 + R });
      key += b.id + (TELECOM[k].tv ? 't' : 'a') + b.ax + ',' + b.ay + ';';
    } else if (k === 'bank') { if (!b.build && (b.workers || 0) > 0) banks++; }
    else if (typeof isOffice === 'function' && isOffice(b) && !b.build) offices.push(b);
  }
  st.sort((p, q) => q.bit - p.bit);   // prima le torri (danno tutti e due i bit)
  if (key !== S.key) { S.key = key; S.ver++; if (game.mapView === 'net') requestDraw(); }
  S.st = st; S.srv = srv; S.banks = banks; S.bank = banks > 0;
  // abitanti coperti
  let pop = 0, cov = 0, tv = 0;
  for (const h of game.buildings.values()) {
    if (!isHome(h) || !(h.residents > 0)) continue;
    const v = sigOf(h), n = h.residents;
    pop += n; if (v & 1) cov += n; if (v & 2) tv += n;
  }
  S.pop = pop; S.covPop = cov; S.tvPop = tv;
  // prodotti degli uffici: lavoratori per prodotto, mercato, premio
  for (const p of OFFICE_PROD_KEYS) { const P = S.prod[p]; P.n = 0; P.off = 0; P.S = 0; P.rate = 0; }
  let gen = 0, genRate = 0;
  for (const b of offices) {
    const p = officeProd(b);
    if (!p) { gen++; genRate += b.oRate || 0; continue; }
    const P = S.prod[p];
    P.n++; P.rate += b.oRate || 0;
    if (opWhy(b, p)) P.off++; else P.S += b.workers || 0;
  }
  S.gen = gen; S.genRate = genRate;
  for (const p of OFFICE_PROD_KEYS) { const P = S.prod[p]; P.M = opMarket(p, S); P.f = P.S > 0 ? Math.min(1, P.M / P.S) : 1; }
  S.media = S.prod.media.S > 0 ? 1 : 0;
  // la prima volta che la città chiede il segnale
  if (netOn() && !S.tip && pop >= EXPECT.net && !cov && game.started) {
    S.tip = true;
    if (![...game.buildings.values()].some(b => b.kind === 'radioMast' || b.kind === 'telecomTower'))
      toast(TR('La gente vuole telefono e internet: metti un\'antenna radio vicino alle case (Servizi pubblici, Telecomunicazioni).'), 8000);
  }
}
function netTick(dt) {
  const S = netState();
  if ((S.t -= dt) <= 0) { S.t += 1; if (S.t < 0) S.t = 1; netRefresh(); }
  if ((S.bill -= dt) <= 0) {   // manutenzione della rete
    S.bill += TELECOM.bill;
    let up = 0;
    for (const b of game.buildings.values()) if (NET_KINDS[b.kind] && !netWhy(b)) up += TELECOM[b.kind].upkeep;
    if (up) { const cost = Math.round(up * TELECOM.bill / 60); if (cost) { game.money -= cost; noteMoney('telecom', -cost); updateHud(); } }
  }
}
// ---- felicità delle case (houseHappiness in city.js) ----
function netHappy(h, why, pop) {
  if (!netOn()) return;
  const S = netState(), v = sigOf(h);
  if (v & 1) why.net = TELECOM.happy + (S.srv ? TELECOM.fast : 0);
  else if (pop >= EXPECT.net) why.net = TELECOM.none;
  if ((v & 2) && S.media) why.tv = TELECOM.tvHappy;
}
// quanti edifici e abitanti copre questo impianto (pannello)
function netCovers(b) {
  const t = game.simT || 0;
  if (b._cov && b._cov.map === game.map && t - b._cov.t < 2 && t >= b._cov.t) return b._cov;
  const R = TELECOM[b.kind].radius;
  let n = 0, pop = 0, off = 0;
  for (const o of game.buildings.values()) {
    if (o === b || o.build || NET_KINDS[o.kind]) continue;
    const home = isHome(o), of = typeof isOffice === 'function' && isOffice(o);
    if (!home && !of) continue;
    if (distHome(b, o) > R) continue;
    if (home) { n++; pop += o.residents || 0; } else off++;
  }
  return (b._cov = { t, map: game.map, n, pop, off });
}

// ---- icone dei prodotti (per il pannello degli uffici e la finestra Produzione) ----
const OP_ICONS = {};
function opIcon(p) {
  const k = p || 'generic';
  if (OP_ICONS[k]) return OP_ICONS[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = 72;
  const c = cv.getContext('2d'); c.scale(3, 3);
  const col = p ? OFFICE_PRODS[p].col : '#1f8a8a', dark = p ? OFFICE_PRODS[p].colD : '#176b6b';
  const rr = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath(); c.fill(); };
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (!p) {   // servizi: il marchio di sempre, tre barre che salgono
    rr(2, 2, 20, 20, 4, col);
    c.fillStyle = '#ffffff'; c.fillRect(6, 13, 3, 5); c.fillRect(10.5, 10, 3, 8); c.fillRect(15, 6.5, 3, 11.5);
  } else if (p === 'software') {   // finestra con il codice
    rr(2, 3.5, 20, 17, 2.5, '#262b44'); rr(2, 3.5, 20, 5, 2.5, col); c.fillStyle = col; c.fillRect(2, 6, 20, 2.5);
    c.fillStyle = '#ffffff'; for (const x of [4.6, 6.9, 9.2]) { c.beginPath(); c.arc(x, 6, 0.8, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = '#9fd0ff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(8.6, 11.4); c.lineTo(5.6, 14.4); c.lineTo(8.6, 17.4); c.moveTo(15.4, 11.4); c.lineTo(18.4, 14.4); c.lineTo(15.4, 17.4); c.stroke();
    c.strokeStyle = '#ffd966'; c.beginPath(); c.moveTo(13, 11); c.lineTo(11, 17.8); c.stroke();
  } else if (p === 'telecom') {   // antenna con le onde
    c.strokeStyle = dark; c.lineWidth = 1.6; c.beginPath(); c.moveTo(12, 9); c.lineTo(7.5, 21); c.moveTo(12, 9); c.lineTo(16.5, 21); c.moveTo(9.3, 16.2); c.lineTo(14.7, 16.2); c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(12, 8, 2.2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = col; c.lineWidth = 1.5;
    for (const [r, a] of [[5, 1], [8.2, 0.75]]) { c.globalAlpha = a; c.beginPath(); c.arc(12, 8, r, -Math.PI * 0.82, -Math.PI * 0.18 - Math.PI, true); c.stroke(); c.beginPath(); c.arc(12, 8, r, -Math.PI * 0.32, Math.PI * 0.32); c.stroke(); c.beginPath(); c.arc(12, 8, r, Math.PI * 0.68, Math.PI * 1.32); c.stroke(); }
    c.globalAlpha = 1;
  } else if (p === 'finance') {   // banca con le colonne e la moneta
    c.fillStyle = dark; c.beginPath(); c.moveTo(2.5, 9.5); c.lineTo(12, 3); c.lineTo(21.5, 9.5); c.closePath(); c.fill();
    c.fillStyle = col; c.fillRect(3, 9.5, 18, 1.8); c.fillRect(2.5, 19.2, 19, 2.3);
    c.fillStyle = '#f4ead0'; for (const x of [4.6, 8.9, 13.2, 17.5]) c.fillRect(x, 11.3, 2.2, 7.9);
    c.fillStyle = '#ffd966'; c.beginPath(); c.arc(12, 7.1, 1.7, 0, Math.PI * 2); c.fill();
  } else {   // media: schermo con il tasto play e le antennine
    c.strokeStyle = dark; c.lineWidth = 1.3; c.beginPath(); c.moveTo(8.5, 2.6); c.lineTo(12, 6.4); c.lineTo(15.5, 2.6); c.stroke();
    rr(2, 6, 20, 14, 3, col); rr(4, 8, 16, 10, 2, '#262b44');
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(10, 10.2); c.lineTo(15.4, 13); c.lineTo(10, 15.8); c.closePath(); c.fill();
    c.fillStyle = dark; c.fillRect(7, 20, 2, 1.6); c.fillRect(15, 20, 2, 1.6);
  }
  return (OP_ICONS[k] = cv.toDataURL());
}
function opImg(p) { const i = el('img', 'gicon'); i.src = opIcon(p); i.alt = ''; return i; }

// ---- pannelli ----
// impianti della rete
function telecomSection(box, b) {
  if (!NET_KINDS[b.kind]) return;
  const T = TELECOM[b.kind], S = netState();
  box.appendChild(liveText('div', 'prow', () => {
    const w = netWhy(b);
    return w === 'power' ? '⚠ ' + TR('Spenta: senza corrente non trasmette.')
      : w === 'staff' ? '⚠ ' + TR('Ferma: servono almeno {n} tecnici.', { n: Math.ceil(jobsBase(b) * TELECOM.staff) })
        : w ? '' : '✓ ' + (b.kind === 'serverFarm' ? TR('I server lavorano') : TR('Trasmette'));
  }));
  if (b.kind === 'serverFarm') {
    box.appendChild(liveText('div', 'prow', () => TR('Internet veloce per {n} abitanti con il segnale.', { n: S.covPop })));
    box.appendChild(liveText('div', 'prow', () => { const P = S.prod.software; return TR('Uffici del software: {n} · mercato: {m} lavoratori', { n: P.n, m: Math.round(P.M) }); }));
    box.appendChild(liveText('div', 'pwarn', () => !netWhy(b) && !S.st.length ? TR('Nessuna antenna né torre al lavoro: senza segnale i server non servono a nessuno.') : ''));
    box.appendChild(el('div', 'pnote', TR('Con una server farm al lavoro chi ha il segnale ha l\'internet veloce (felicità +{a} invece di +{b}) e gli uffici possono fare il software. Ogni server farm in più allarga il mercato del software di {m} lavoratori.', { a: TELECOM.happy + TELECOM.fast, b: TELECOM.happy, m: OFFICE_MARKET.server })));
    box.appendChild(el('div', 'pnote', TR('Consuma tanta corrente e acqua per il raffreddamento. Ci lavora solo chi ha fatto almeno la scuola superiore.')));
  } else {
    box.appendChild(liveText('div', 'prow', () => { const C = netCovers(b); return TR('Nella sua zona ({r} tile): {n} case con {p} abitanti · {o} uffici', { r: T.radius, n: C.n, p: C.pop, o: C.off }); }));
    box.appendChild(el('div', 'pnote', b.kind === 'telecomTower'
      ? TR('Porta telefono e internet (felicità +{a}) e in più radio e TV: gli uffici dei media vogliono una torre che li copra.', { a: TELECOM.happy })
      : TR('Porta telefono e internet alle case (felicità +{a}) e agli uffici entro {r} tile. Non ha lavoratori ma vuole la corrente: una strada accanto o un palo della luce.', { a: TELECOM.happy, r: T.radius })));
    box.appendChild(el('div', 'pnote', TR('Tienila lontana dal radiotelescopio: nella sua zona di silenzio disturba come {n} edifici.', { n: TELECOM.noise })));
  }
  box.appendChild(el('div', 'pnote', TR('Manutenzione: {m} al minuto mentre lavora.', { m: money(T.upkeep) })));
}
// uffici: cosa produce
function officeProdSection(box, b) {
  const cur = officeProd(b), S = netState();
  box.appendChild(el('div', 'plabel', TR('Cosa produce')));
  const row = el('div', 'picons');
  for (const p of [null, ...OFFICE_PROD_KEYS]) {
    const btn = el('button', 'pchoice pshop' + (p === cur ? ' active' : ''));
    btn.dataset.prod = p || 'generic';
    btn.title = p ? TR('{p}: fino al {n}% in più', { p: opName(p), n: Math.round((OFFICE_PRODS[p].mult - 1) * 100) }) : TR('Servizi: rende come sempre');
    btn.append(opImg(p), el('span', null, p ? TR(OFFICE_PRODS[p].short) : TR('Servizi')));
    btn.addEventListener('click', () => {
      if (p === cur) return;
      if (p) b.prod = p; else delete b.prod;
      game.dirty = true; netRefresh(); renderPanel(); requestDraw();
    });
    row.appendChild(btn);
  }
  box.appendChild(row);
  if (!cur) { box.appendChild(el('div', 'pnote', TR('Servizi per le aziende della città: rende come sempre e non ha bisogno di niente. Scegli un prodotto per rendere di più.'))); return; }
  const O = OFFICE_PRODS[cur];
  box.appendChild(liveText('div', 'prow', () => {
    const w = opWhy(b, cur);
    return w ? '⚠ ' + TR('{p}: {why} Per ora rende come un ufficio normale.', { p: opName(cur), why: TR(OP_WHY[w]) })
      : '✓ ' + TR('{p}: rende il {n}% in più.', { p: opName(cur), n: Math.round((opMul(b) - 1) * 100) });
  }));
  box.appendChild(liveText('div', 'pnote', () => {
    const P = S.prod[cur], s = Math.round(P.S), m = Math.round(P.M);
    return P.f >= 1 ? TR('Mercato: la città assorbe {m} lavoratori, ora ce ne sono {s}: premio pieno.', { m, s })
      : TR('Mercato pieno: la città assorbe {m} lavoratori e ce ne sono {s}: il premio scende. Fai produrre altro a qualche ufficio o allarga il mercato.', { m, s });
  }));
  box.appendChild(el('div', 'pnote', TR(OP_GROW[cur]) + (cur === 'media' ? ' ' + TR('Con un ufficio dei media al lavoro le case coperte dalla torre sono più felici (+{n}).', { n: TELECOM.tvHappy }) : '')));
  void O;
}
// finestra Produzione: la tabella dei prodotti degli uffici (stats.js); dice se ha scritto qualcosa
function officeStatsSection(box) {
  const S = netState();
  let tot = S.gen || 0;
  for (const p of OFFICE_PROD_KEYS) tot += S.prod[p].n;
  if (!tot) return false;
  const sec = el('div', 'st-sector'), head = el('div', 'st-sec-head');
  const all = (S.genRate || 0) + OFFICE_PROD_KEYS.reduce((a, p) => a + S.prod[p].rate, 0);
  head.append(opImg(null), el('b', null, TR('Uffici')), el('span', 'st-sec-earn' + (all > 0 ? ' pos' : ''), all > 0 ? TR('{m} al minuto di imposte', { m: '+' + money(Math.round(all)) }) : TR('ancora niente')));
  sec.appendChild(head);
  const t = el('table', 'man-table st-table'), h = el('tr');
  for (const x of [TR('Prodotto'), TR('Uffici'), TR('Lavoratori'), TR('Mercato'), TR('Guadagno'), TR('Come va')]) h.appendChild(el('th', null, x));
  t.appendChild(h);
  const line = (p, n, s, m, rate, state, scls) => {
    const r = el('tr'), c0 = el('td');
    c0.append(opImg(p), document.createTextNode(' ' + opName(p)));
    r.append(c0, el('td', 'num', String(n)), el('td', 'num', s), el('td', 'num', m), el('td', 'num ' + (rate > 0 ? 'pos' : ''), rate > 0 ? '+' + money(Math.round(rate)) : '–'));
    const sc = el('td'); sc.appendChild(el('span', 'st-pill ' + scls, state)); r.appendChild(sc);
    t.appendChild(r);
  };
  if (S.gen) line(null, S.gen, '–', '–', S.genRate || 0, TR('Come sempre'), 'idle');
  for (const p of OFFICE_PROD_KEYS) {
    const P = S.prod[p];
    if (!P.n) continue;
    const st = P.off >= P.n ? [TR('Manca qualcosa'), 'neg'] : P.f < 1 ? [TR('Mercato pieno'), 'warn'] : P.off ? [TR('Manca qualcosa'), 'warn'] : [TR('Premio pieno'), 'pos'];
    line(p, P.n, String(Math.round(P.S)), String(Math.round(P.M)), P.rate, st[0], st[1]);
  }
  sec.appendChild(t);
  box.appendChild(sec);
  box.appendChild(el('div', 'pnote', TR('Uffici: ogni ufficio sceglie nel suo pannello cosa produce. Mercato = quanti lavoratori la città assorbe per quel prodotto: oltre, il premio scende.')));
  return true;
}
// scheda "Segnale" della città (finestra Produzione): [valore, classe, nota] o null
function netCityCard() {
  const S = netState();
  if (!S.pop || (!S.st.length && S.pop < EXPECT.net)) return null;
  const pc = Math.round(S.covPop / S.pop * 100);
  return [pc + '%', pc >= 90 ? 'pos' : pc < 50 ? 'neg' : '', S.srv ? TR('abitanti con il segnale, con l\'internet veloce') : TR('abitanti con telefono e internet')];
}

// ---- mappa a colori "Segnale" (mapviews.js) ----
const NET_COL = { sig: 'rgba(70,200,255,0.34)', tv: 'rgba(140,104,255,0.46)', sigE: 'rgba(150,232,255,0.95)', tvE: 'rgba(196,180,255,0.95)' };
// un tile della mappa: il colore della zona e, dove la zona finisce (o comincia quella della torre), il bordo chiaro
function drawNetTile(c, x, y) {
  const v = netAt(x, y);
  if (!v) return;
  const h = cornerHeights(x, y), P = (u, w) => iso(x, y, u, w, heightIn(h, u, w));
  const q = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
  c.fillStyle = v & 2 ? NET_COL.tv : NET_COL.sig;
  c.beginPath(); c.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) c.lineTo(q[i][0], q[i][1]); c.closePath(); c.fill();
  const N = game.size, bit = v & 2 ? 2 : 1;
  let open = false;
  for (let d = 0; d < 4; d++) {   // lati: 0 = y-1, 1 = x+1, 2 = y+1, 3 = x-1
    const nx = x + (d === 1 ? 1 : d === 3 ? -1 : 0), ny = y + (d === 2 ? 1 : d === 0 ? -1 : 0);
    if (nx >= 0 && ny >= 0 && nx < N && ny < N && (netAt(nx, ny) & bit)) continue;
    if (!open) { c.beginPath(); open = true; }
    const a = q[d], b = q[(d + 1) % 4]; c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
  }
  if (open) { c.strokeStyle = bit === 2 ? NET_COL.tvE : NET_COL.sigE; c.lineWidth = 1.6; c.stroke(); c.lineWidth = 1; }
}
function netMapColor(b) {
  if (NET_KINDS[b.kind]) return netWhy(b) ? MV_COL.none : MV_COL.svc;
  const home = isHome(b), of = typeof isOffice === 'function' && isOffice(b);
  if (!home && !of) return null;
  const v = sigOf(b);
  if (!(v & 1)) return MV_COL.worst;
  return MV_COL.good;   // (una riga sola nella legenda: sul telefono ce ne stanno cinque)
}
function netMapStat() {
  const S = netState();
  return S.pop ? TR('Abitanti con il segnale: {p}% · server farm al lavoro: {n}', { p: Math.round(S.covPop / S.pop * 100), n: S.srv }) : '';
}
