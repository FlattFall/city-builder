// ---------- Energia: geotermica, gas, batterie d'emergenza, capacità della rete (0.63.0, 24/12, terzo gruppo della lista
// dell'utente dopo il confronto con Cities: Skylines II: "centrale geotermica, centrale a gas, stazione di batterie
// d'emergenza, limite di capacità dei cavi, colli di bottiglia") ----------
// CENTRALE GEOTERMICA (`geoPlant`, 2x2): solo sopra una zona calda del sottosuolo (geoAt, come i giacimenti: macchie
// arancioni con la centrale in mano); corrente costante (niente sole, vento, stagioni), senza combustibile e senza
// fumo, in proporzione al calore sotto (depositMul di b.geo).
// CENTRALE A GAS (`gasPlant`, 3x2): tanta corrente, sporca meno della metà del carbone, ma il gas si paga ogni minuto
// (GASP.fuel, voce 'gas' della finestra Produzione) e non serve la catena del carbone.
// BATTERIE D'EMERGENZA (`batteryBank`, 2x1, niente lavoratori): stanno sulla bassa tensione come una sottostazione.
// Si caricano (BATTERY.rate al massimo, fino a BATTERY.cap) quando al loro pezzo di rete la corrente non manca, e la
// ridanno quando manca: una sottostazione guasta (blackout, events.js), una centrale ferma, un collo di bottiglia.
// CAPACITÀ (solo nelle mappe nuove: game.elecCap, salvato come `ecap`; i salvataggi di prima restano senza limiti; nelle
// prove window.__noElecCap): una sottostazione fa passare al massimo ELEC.subCap di corrente tra l'alta tensione e il suo
// pezzo di bassa tensione (più sottostazioni sullo stesso pezzo si sommano), una linea di tralicci che esce dalla mappa
// porta al massimo ELEC.lineCap (ogni traliccio sul bordo è una linea). Con i limiti ogni pezzo di bassa tensione usa
// prima la sua corrente, poi riceve (o dà) attraverso le sue sottostazioni: se non basta, quel pezzo resta in parte al
// buio (collo di bottiglia: icona 'overload' sulla sottostazione, avviso nel pannello e nella finestra Produzione).
const BATTERY = { cap: 36000, rate: 150 };   // cap = corrente x secondi (150 per 4 minuti)
const GASP = { fuel: 66 };                  // € al minuto (metà di quello che costerebbe comprare fuori la stessa corrente)
function elecCapOn() { return !!game.elecCap && !window.__noElecCap && (typeof settings === 'undefined' || settings.elecCap !== false); }
function batLevel(b) { return Math.max(0, Math.min(5, Math.round((b.charge || 0) / BATTERY.cap * 5))); }   // tacche accese sugli armadi (nella firma del disegno)

// ---- zone calde del sottosuolo: 0 = niente, 1 = caldissimo (sempre uguale per la mappa) ----
const GEO_THR = 0.68;
function geoAt(x, y) {
  if (!inMap(x, y)) return 0;
  if (game.map[y][x].type === T.WATER) return 0;
  const v = fbm(x / 10, y / 10, (game.seed || 0) * 17 + 311);
  return Math.max(0, Math.min(1, (v - GEO_THR) / 0.1));
}
function geoUnder(kind, ax, ay) {
  const fp = footprint(kind, ax, ay);
  return fp.reduce((a, p) => a + geoAt(p.x, p.y), 0) / fp.length;
}
// macchie arancioni con il vapore sui tile caldi (con la centrale geotermica in mano)
function drawGeoSpot(c, x, y) {
  const o = geoAt(x, y);
  if (!o) return;
  const P = surface(x, y);
  c.fillStyle = 'rgba(252,186,40,' + (0.2 + 0.4 * o).toFixed(2) + ')';
  c.beginPath(); c.moveTo(...P(0.08, 0.08)); c.lineTo(...P(0.92, 0.08)); c.lineTo(...P(0.92, 0.92)); c.lineTo(...P(0.08, 0.92)); c.closePath(); c.fill();
  if (DETAIL && o > 0.4) for (const [u, v, k] of [[0.3, 0.38, 0], [0.64, 0.6, 1.7]]) {
    const p = P(u, v), f = (animT * 0.5 + k) % 1;
    c.fillStyle = 'rgba(255,255,255,' + (0.5 * (1 - f)).toFixed(2) + ')'; c.beginPath(); c.arc(p[0], p[1] - 1 - f * 5, 0.8 + f * 1.2, 0, Math.PI * 2); c.fill();
    animSeen = true;
  }
}
// gas della centrale: si paga mentre lavora (da updatePower)
function gasTick(b, dt) {
  if (!(b.workers > 0)) return;
  b.gfuel = (b.gfuel || 0) + GASP.fuel / 60 * dt * Math.min(1, staffOf(b));
  if (b.gfuel >= 20) { const c = Math.round(b.gfuel); b.gfuel -= c; game.money -= c; noteMoney('gas', -c); }
}

// ---- conti di un sistema (pezzi di bassa tensione uniti dall'alta tensione): chi dà, chi riceve, batterie ----
// Senza i limiti (capOn falso) il sistema è un pezzo solo, come è sempre stato: collegato fuori = corrente per tutti,
// altrimenti produzione / consumo uguale per tutti. Le batterie in carica sono un consumo in più che passa per ultimo.
function gridSolve(s, dt, capOn) {
  dt = Math.max(dt || 0, 0.02);
  let P = s.pieces;
  const hv = s.pylons > 0, lineCap = !s.outside ? 0 : capOn ? ELEC.lineCap * Math.max(1, s.lines) : Infinity;
  let M = null;
  if (!capOn && P.length > 1) {
    M = { gen: 0, demand: 0, subs: 0, bats: [] };
    for (const p of P) { M.gen += p.gen; M.demand += p.demand; M.subs += p.subs; for (const b of p.bats) M.bats.push(b); }
    P = [M];
  }
  let give = 0, want = 0;
  for (const p of P) {
    p.chg = 0;
    for (const b of p.bats) { b._w = b._chg ? Math.max(0, Math.min(BATTERY.rate, (BATTERY.cap - (b.charge || 0)) / dt)) : 0; p.chg += b._w; }
    p.cap = !hv || !p.subs ? 0 : capOn ? p.subs * ELEC.subCap : Infinity;
    const n = p.gen - p.demand - p.chg;
    p.give = n > 0 ? Math.min(n, p.cap) : 0; p.want = n < 0 ? Math.min(-n, p.cap) : 0;
    give += p.give; want += p.want;
  }
  let imp = 0, exp = 0, f = 1, g = 1;
  if (want > give) { imp = Math.min(want - give, lineCap); f = (give + imp) / want; }
  else if (give > 0) { exp = Math.min(give - want, lineCap); g = (want + exp) / give; }
  let shortSys = 0, covered = 0, overs = 0, wasted = 0;
  for (const p of P) {
    const recv = p.want * f, sent = p.give * g, n1 = p.gen - p.demand - p.chg;
    if (n1 > 0) wasted += Math.max(0, n1 - sent);
    let short = Math.max(0, p.demand + p.chg - p.gen - recv);
    const got = Math.max(0, p.chg - short);   // prima case e attività, poi le batterie
    short = Math.max(0, short - p.chg);
    shortSys += short;
    for (const b of p.bats) { const a = p.chg > 0 ? got * (b._w / p.chg) : 0; if (a > 0) b.charge = Math.min(BATTERY.cap, (b.charge || 0) + a * dt); b._flow = a; }
    if (short > 0.01) for (const b of p.bats) {   // manca corrente: le batterie la ridanno
      const can = Math.min(BATTERY.rate, (b.charge || 0) / dt, short);
      if (can > 0.01) { b.charge = Math.max(0, b.charge - can * dt); short -= can; b._flow = -can; }
    }
    p.short = short; p.cover = p.demand ? Math.max(0, Math.min(1, (p.demand - short) / p.demand)) : 0;
    covered += p.demand - Math.min(p.demand, short);
    const n0 = p.gen - p.demand;
    p.load = p.cap > 0 && p.cap < Infinity ? Math.min(1, Math.max(recv, sent) / p.cap) : 0;
    p.over = capOn && p.cap > 0 && (-n0 > p.cap + 1 || (n0 > p.cap + 1 && (want > give || s.outside)));
    if (p.over) overs++;
  }
  // le batterie si caricano al prossimo giro solo se a nessuno manca corrente e ce n'è da prendere (in più, o da fuori)
  const spare = shortSys < 0.01 && (s.outside || s.gen - s.demand > 0.5);
  for (const p of P) for (const b of p.bats) b._chg = spare && (b.charge || 0) < BATTERY.cap - 1;
  if (M) for (const p of s.pieces) { p.cover = M.cover; p.short = 0; p.load = 0; p.over = false; p.cap = M.cap; }
  s.imported = imp; s.exported = exp; s.short = shortSys; s.overs = overs;
  s.wasted = wasted;
  s.cover = s.demand ? Math.max(0, Math.min(1, covered / s.demand)) : 0;
  s.lineLoad = lineCap > 0 && lineCap < Infinity ? Math.max(imp, exp) / lineCap : 0;
  s.lineOver = capOn && s.outside && (want - give > lineCap + 1 || give - want > lineCap + 1);
}
// la prima volta che una sottostazione (o la linea verso fuori) è al limite: un avviso
function gridCapTip(systems) {
  if (!elecCapOn() || game.capTip === game.map) return;
  for (const s of systems.values()) if (s.overs || s.lineOver) {
    game.capTip = game.map;
    toast(s.overs ? TR('Una sottostazione è al limite ({n} di corrente): metti un\'altra sottostazione sullo stesso quartiere, o una centrale vicino alle case.', { n: ELEC.subCap })
      : TR('La linea dei tralicci verso fuori mappa è al limite ({n} di corrente): porta un\'altra linea fino al bordo o costruisci centrali.', { n: ELEC.lineCap }), 8000);
    return;
  }
}
// colli di bottiglia di adesso: [sottostazioni al limite, linee verso fuori al limite]
function gridBottlenecks() {
  const E = game.elec; let subs = 0, lines = 0;
  if (!E || !E.systems || !elecCapOn()) return [0, 0];
  for (const b of game.buildings.values()) if (b.kind === 'substation' && b._over) subs++;
  for (const s of E.systems.values()) if (s.lineOver) lines++;
  return [subs, lines];
}

// ---- pannello ----
function powerGridSection(box, b) {
  if (b.kind === 'geoPlant') box.appendChild(liveText('div', 'pnote', () => TR('Calore del sottosuolo: produce al {n}%. Corrente costante, senza combustibile e senza fumo.', { n: Math.round(depositMul(b.geo ?? geoUnder(b.kind, b.ax, b.ay)) * 100) })));
  if (b.kind === 'gasPlant') box.appendChild(el('div', 'pnote', TR('Gas: {m} al minuto mentre lavora. Sporca meno della metà di una centrale a carbone.', { m: money(GASP.fuel) })));
  if (b.kind === 'substation' && elecCapOn()) {
    box.appendChild(liveText('div', 'prow', () => { const E = game.elec, p = E && E.pieces && b.lv != null ? E.pieces.get(b.lv) : null; if (!p || !b.works) return ''; const cap = p.cap || 0, use = Math.round(p.load * cap);
      return TR('Carico delle sottostazioni di questo quartiere: {a}/{b}', { a: use, b: cap }) + (p.over ? ' · ⚠ ' + TR('al limite: aggiungi una sottostazione') : ''); }));
    box.appendChild(bar(() => b._load || 0, 1));
  }
  if (b.kind === 'pylon' && elecCapOn()) box.appendChild(liveText('div', 'prow', () => { const s = systemOf(b); if (!s || !s.outside) return ''; const cap = ELEC.lineCap * Math.max(1, s.lines);
    return TR('Linee verso fuori mappa: {n} · carico {a}/{b}', { n: Math.max(1, s.lines), a: Math.round(Math.max(s.imported, s.exported)), b: cap }) + (s.lineOver ? ' · ⚠ ' + TR('al limite') : ''); }));
  if (b.kind !== 'batteryBank') return;
  box.appendChild(el('div', 'plabel', TR('Batterie')));
  box.appendChild(liveText('div', 'prow', () => TR('Carica: {p}%', { p: Math.round((b.charge || 0) / BATTERY.cap * 100) })));
  box.appendChild(bar(() => b.charge || 0, BATTERY.cap));
  box.appendChild(liveText('div', b.lv == null ? 'pwarn' : 'prow', () => b.lv == null ? TR('Non collegata: serve una strada accanto o un palo della luce entro {n} tile.', { n: ELEC.poleReach })
    : (b._flow || 0) > 0.5 ? TR('Si sta caricando (+{n})', { n: Math.round(b._flow) }) : (b._flow || 0) < -0.5 ? TR('Sta dando corrente al quartiere ({n})', { n: Math.round(-b._flow) })
    : (b.charge || 0) >= BATTERY.cap - 1 ? TR('Carica: pronta per quando manca la corrente.') : TR('In attesa: si carica quando al quartiere la corrente non manca.')));
  box.appendChild(el('div', 'pnote', TR('Dà fino a {r} di corrente al suo quartiere quando manca (blackout, centrale ferma, sottostazione al limite): piena dura {m} minuti.', { r: BATTERY.rate, m: Math.round(BATTERY.cap / BATTERY.rate / 60) })));
}
