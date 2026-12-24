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
// Dalla 0.64.0 hanno un limite anche i cavi sotto le strade e i fili tra i pali: vedi "CAVI CON IL LIMITE" più sotto.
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
  const o = spotAt(geoAt, x, y);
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
  if (!elecCapOn()) return;
  if (game.cabTip !== game.map && cableBottlenecks().length) {   // il primo cavo al limite
    game.cabTip = game.map;
    toast(TR('Un cavo sotto una strada è al limite ({n} di corrente): alle case in fondo ne arriva meno. Guarda dove nella mappa Corrente (pulsante Mappe) e metti una sottostazione più vicina alle case, una centrale lì o una seconda strada altrettanto corta.', { n: ELEC.cableCap }), 9000);
  }
  if (game.capTip === game.map) return;
  for (const s of systems.values()) if (s.overs || s.lineOver) {
    game.capTip = game.map;
    toast(s.overs ? TR('Una sottostazione è al limite ({n} di corrente): metti un\'altra sottostazione sullo stesso quartiere, o una centrale vicino alle case.', { n: ELEC.subCap })
      : TR('La linea dei tralicci verso fuori mappa è al limite ({n} di corrente): porta un\'altra linea fino al bordo o costruisci centrali.', { n: ELEC.lineCap }), 8000);
    return;
  }
}
// colli di bottiglia di adesso: [sottostazioni al limite, linee verso fuori al limite, cavi al limite]
function gridBottlenecks() {
  const E = game.elec; let subs = 0, lines = 0;
  if (!E || !E.systems || !elecCapOn()) return [0, 0, 0];
  for (const b of game.buildings.values()) if (b.kind === 'substation' && b._over) subs++;
  for (const s of E.systems.values()) if (s.lineOver) lines++;
  return [subs, lines, cableBottlenecks().length];
}

// ---------- CAVI CON IL LIMITE (0.64.0, 24/12, l'utente dopo la 0.63.0: anche i cavi devono avere un limite loro) ----------
// Solo con i limiti accesi (elecCapOn). Ogni cavo sotto una strada porta al massimo ELEC.cableCap di corrente, il filo
// tra due pali della luce ELEC.poleCap. cableBuild (da buildElecNets, quando cambia la rete e ogni 2 s) fa il grafo della
// bassa tensione: nodi = tile di strada con il cavo e pali, archi = tile vicini, ponti e rampe da testa a testa, fili tra
// i pali, palo -> strada. RADICI di ogni pezzo = i tile accanto alle sottostazioni che lavorano (se non ce ne sono: la
// centrale più grande, se no le batterie). La corrente va dalle radici a ogni casa per le strade PIÙ CORTE: da ogni nodo
// risale verso i vicini più vicini a una radice, divisa in proporzione alla portata dei cavi (se due strade portano
// alla stessa distanza, metà per una). Una centrale è un consumo al contrario: la sua corrente risale verso la radice.
// cableSolve (a ogni conto della rete, prima di gridSolve): dal fondo verso le radici somma quanta corrente chiede ogni
// nodo, due volte: net = tagliata alla portata di ogni cavo (quella che può passare davvero), tw = senza tagli (quanta ne
// vorrebbe tutto quello che sta a valle). Poi dalle radici verso il fondo divide quella che arriva: se a un nodo non
// basta, la stessa parte al suo consumo e a ogni ramo (i rami con il cavo già pieno prendono la loro portata e il resto si
// ridivide), così dietro un collo di bottiglia tutte le case hanno la stessa percentuale. rho[nodo] = parte del consumo
// che arriva (b._cab di case e attività attaccate lì), gam[nodo] = parte della corrente di una centrale che riesce a
// uscire (b._gcab). updateGrid fa i conti dei pezzi con consumi e produzioni già tagliati, così non si compra da fuori
// corrente che i cavi non portano. ratio[nodo] = corrente che passa davvero nei cavi verso la radice / la loro portata
// (colore nella mappa), ovr[nodo] = il cavo è pieno e a valle ne vorrebbero di più, C.bn = i colli di bottiglia (i cavi
// al limite più vicini alla radice): segnaposto arancione sulla strada, mappa "Corrente" (mapviews.js), clic con la Mano
// sulla strada (cableClick), riga nel pannello di case e centrali (powerWhy), consigli della finestra Produzione.
// Le batterie entrano nei cavi con il flusso del conto prima (un passo di ritardo). Una radice non ha limite verso
// l'alto qui: quello è il limite della sottostazione (gridSolve). window.__noCableCap = senza i cavi (prove dei conti
// della 0.63.0).
const CAB = { N: 0, idx: null, keys: null, seq: 0 };
function cableBuild(E, all, poles, find) {
  E.cab = null;
  if (!elecCapOn() || window.__noCableCap) return;   // __noCableCap: solo per le prove dei conti di prima
  const N = game.size, CC = ELEC.cableCap, PC = ELEC.poleCap;
  if (CAB.N !== N || !CAB.idx) { CAB.idx = new Int32Array(N * N); CAB.N = N; CAB.keys = null; }
  const ix = CAB.idx;
  if (CAB.keys) { const u = CAB.keys; for (let i = 0; i < u.length; i++) ix[u[i]] = 0; }
  const keys = [];
  for (const k of game.pathKeys) { const x = k % N, y = (k - x) / N; if (cablePath(game.map[y][x])) { keys.push(k); ix[k] = keys.length; } }
  const nRoad = keys.length, key = b => b.ay * N + b.ax;
  for (const p of poles) { const k = key(p); if (!ix[k]) { keys.push(k); ix[k] = keys.length; } }
  CAB.keys = keys;
  const n = keys.length;
  if (!n) return;
  const ea = [], eb = [], ec = [];
  const edge = (a, b, c) => { if (a !== b) { ea.push(a); eb.push(b); ec.push(c); } };
  for (let i = 0; i < nRoad; i++) {   // tile vicini (come l'unione di buildElecNets: verso +x e +y)
    const k = keys[i], x = k % N;
    if (x + 1 < N && ix[k + 1]) edge(i, ix[k + 1] - 1, ix[k + 1] <= nRoad ? CC : PC);
    if (k + N < N * N && ix[k + N]) edge(i, ix[k + N] - 1, ix[k + N] <= nRoad ? CC : PC);
  }
  for (let br of game.bridges.values()) {   // ponti e tunnel: da una testa all'altra
    if (br.open) continue;
    const [x1, y1] = bridgeTile(br, br.n), R0 = bridgeRoot(br); if (R0 !== br) br = { x0: R0.x0, y0: R0.y0 };
    const a = ix[br.y0 * N + br.x0], b = inMap(x1, y1) ? ix[y1 * N + x1] : 0;
    if (a && b) edge(a - 1, b - 1, CC);
  }
  for (const [x0, y0, x1, y1] of (typeof rampEnds === 'function' ? rampEnds() : [])) { const a = ix[y0 * N + x0], b = ix[y1 * N + x1]; if (a && b) edge(a - 1, b - 1, CC); }
  for (const [a, b] of E.lvWires) edge(ix[key(a)] - 1, ix[key(b)] - 1, PC);
  for (const p of poles) {   // il palo scende nel cavo della strada vicina (se le sta accanto verso -x o -y l'arco c'è già)
    if (!p._road) continue;
    const pk = key(p), rk = p._road[1] * N + p._road[0];
    if ((rk === pk - 1 && p.ax > 0) || rk === pk - N) continue;
    if (ix[rk]) edge(ix[pk] - 1, ix[rk] - 1, PC);
  }
  const m = ea.length, off = new Int32Array(n + 1);
  for (let e = 0; e < m; e++) { off[ea[e] + 1]++; off[eb[e] + 1]++; }
  for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const pos = off.slice(0, n), eto = new Int32Array(2 * m), ecap = new Float32Array(2 * m);
  for (let e = 0; e < m; e++) { const a = ea[e], b = eb[e]; eto[pos[a]] = b; ecap[pos[a]++] = ec[e]; eto[pos[b]] = a; ecap[pos[b]++] = ec[e]; }
  // dove si attacca ogni edificio (tutti i tile di strada sui 4 lati, dello stesso pezzo; se no il suo palo) e le radici
  const poleOf = new Map(); for (const [p, b] of E.lvLinks) poleOf.set(b, p);
  const id = ++CAB.seq, att = [], roots = new Map();
  for (const b of all) {
    b._cid = id; b._cn = -1;
    if (b.lv == null || b.kind === 'pylon' || b.kind === 'pole') continue;
    const d = dimsOf(b), nodes = [];
    for (let y = b.ay - 1; y <= b.ay + d.h; y++) for (let x = b.ax - 1; x <= b.ax + d.w; x++) {
      const side = (y === b.ay - 1 || y === b.ay + d.h) !== (x === b.ax - 1 || x === b.ax + d.w);
      if (!side || !inMap(x, y)) continue;
      const k = y * N + x, i = ix[k];
      if (i && i <= nRoad && find(k) === b.lv) nodes.push(i - 1);
    }
    if (!nodes.length) {
      const p = poleOf.get(b);
      if (p && ix[key(p)]) {
        nodes.push(ix[key(p)] - 1);
        // sottostazione attaccata con un palo: anche la strada dove scende quel palo è una radice (il suo palo non la strozza)
        if (b.kind === 'substation' && p._road) { const rv = ix[p._road[1] * N + p._road[0]]; if (rv && rv <= nRoad) nodes.push(rv - 1); }
      }
    }
    if (!nodes.length) continue;
    att.push(b, nodes);
    let R = roots.get(b.lv); if (!R) roots.set(b.lv, R = { subs: [], gen: null, gp: -1, bats: [] });
    if (b.kind === 'substation') { if (substationWorks(b)) for (const v of nodes) R.subs.push(v); }
    else if (POWER[b.kind]) { const pw = (b.power || 0) + (POWER[b.kind].out || 0) * 1e-3; if (pw > R.gp) { R.gp = pw; R.gen = nodes[0]; } }
    else if (b.kind === 'batteryBank' && !b.build && !b.fire && !b.dmg) R.bats.push(nodes[0]);
  }
  const dist = new Int32Array(n).fill(-1), order = new Int32Array(n);
  let qt = 0;
  for (const R of roots.values()) for (const v of (R.subs.length ? R.subs : R.gen != null ? [R.gen] : R.bats)) if (dist[v] < 0) { dist[v] = 0; order[qt++] = v; }
  const nroot = qt;
  for (let qh = 0; qh < qt; qh++) { const v = order[qh], dv = dist[v] + 1; for (let e = off[v]; e < off[v + 1]; e++) { const u = eto[e]; if (dist[u] < 0) { dist[u] = dv; order[qt++] = u; } } }
  const capsum = new Float32Array(n);   // portata dei cavi verso la radice (0 per le radici)
  for (let i = nroot; i < qt; i++) { const v = order[i], dv = dist[v] - 1; let cs = 0; for (let e = off[v]; e < off[v + 1]; e++) if (dist[eto[e]] === dv) cs += ecap[e]; capsum[v] = cs; }
  for (let i = 0; i < att.length; i += 2) {   // ogni edificio prende la corrente dal lato più vicino a una radice
    const b = att[i], nodes = att[i + 1]; let best = -1;
    for (const v of nodes) if (dist[v] >= 0 && (best < 0 || dist[v] < dist[best])) best = v;
    b._cn = best;
  }
  const F = () => new Float64Array(n);
  E.cab = { id, n, cnt: qt, nroot, nRoad, keys, off, eto, ecap, dist, order, capsum, d: F(), g: F(), net: F(), tw: F(), pos: F(), posT: F(), ex: F(), inf: F(), gup: F(),
    rho: new Float32Array(n).fill(1), gam: new Float32Array(n).fill(1), ratio: new Float32Array(n), ovr: new Uint8Array(n), bn: [], over: 0 };
}
function cableBegin(C) { C.d.fill(0); C.g.fill(0); C.pos.fill(0); C.posT.fill(0); C.ex.fill(0); C.inf.fill(0); C.gup.fill(0); }
function cableLoad(C, b, v, cons) {
  if (cons) C.d[v] += b._dem;
  else if (POWER[b.kind]) C.g[v] += b.power || 0;
  else if (b.kind === 'batteryBank') { const f = b._flow || 0; if (f < 0) C.g[v] -= f; else C.d[v] += f; }   // (conto di prima) scarica = produzione, carica = consumo
}
const CAB_W = new Float64Array(64), CAB_C = new Float64Array(64), CAB_U = new Int32Array(64), CAB_K = new Uint8Array(64);
function cableSolve(C) {
  const { cnt, nroot, off, eto, ecap, dist, order, capsum, d, g, net, tw, pos, posT, ex, inf, gup, rho, gam, ratio, ovr } = C;
  // dal fondo verso le radici. net = corrente che passerebbe davvero (tagliata alla portata di ogni cavo: dice quali cavi
  // sono al limite); tw = quanta ne vorrebbe tutto quello che sta a valle (per dividerla in parti uguali quando non basta)
  for (let i = cnt - 1; i >= 0; i--) {
    const v = order[i], nv = d[v] - g[v] + pos[v] - ex[v], tv = d[v] - g[v] + posT[v] - ex[v], cs = capsum[v];
    net[v] = nv; tw[v] = tv;
    if (!(cs > 0)) continue;
    const dv = dist[v] - 1, k = nv / cs, kk = k > 1 ? 1 : k < -1 ? -1 : k, kt = tv > 0 ? tv / cs : 0;
    for (let e = off[v]; e < off[v + 1]; e++) {
      const u = eto[e];
      if (dist[u] !== dv) continue;
      if (kk > 0) pos[u] += kk * ecap[e]; else if (kk < 0) ex[u] -= kk * ecap[e];
      if (kt > 0) posT[u] += kt * ecap[e];
    }
  }
  const bn = []; let over = 0;
  for (let i = 0; i < cnt; i++) {   // dalle radici verso il fondo: quanta ne arriva davvero
    const v = order[i], cs = capsum[v], nv = net[v], S = g[v] + ex[v], root = !(cs > 0);
    let gm = 1, ov = 0;
    if (!root) {
      if (nv < -1e-6 && S > 1e-6) gm = Math.max(0, Math.min(1, (d[v] + pos[v] + Math.min(-nv, cs) * (gup[v] / cs)) / S));
      // colore = la corrente che passa davvero (quella arrivata dai cavi a monte, o quella che esce verso la radice);
      // al limite = il cavo è pieno e a valle ne vorrebbero di più (o la centrale ne farebbe di più)
      const out = nv < 0, need = out ? -nv : tw[v], flow = out ? Math.min(-nv, cs) * (gup[v] / cs) : inf[v];
      ratio[v] = flow / cs;
      if (need > cs + 1 && (out || nv > cs - 0.5)) {
        ov = 1; over++;
        let top = true; const dp = dist[v] - 1;
        for (let e = off[v]; e < off[v + 1] && top; e++) { const u = eto[e]; if (dist[u] === dp && ovr[u]) top = false; }
        if (top) bn.push({ v, k: C.keys[v], need, cap: cs, out });
      }
    } else ratio[v] = 0;
    gam[v] = gm; ovr[v] = ov;
    // figli che chiedono corrente: w = quanta ne vorrebbero, c = portata del cavo
    const dc = dist[v] + 1; let nc = 0, Wt = d[v], full = d[v];
    for (let e = off[v]; e < off[v + 1]; e++) {
      const u = eto[e];
      if (dist[u] !== dc) continue;
      const c = ecap[e];
      gup[u] += gm * c;
      const t = tw[u];
      if (t > 1e-9 && nc < 64) {
        // w = quanta ne vorrebbe questo ramo, cc = quanta ne può prendere davvero (la portata del cavo, o meno se più in
        // fondo ha un altro cavo pieno: quella che avanza va agli altri rami)
        const cu = capsum[u], nu = net[u], cc = nu >= cu ? c : nu > 0 ? nu * c / cu : 0, w = t * c / cu;
        if (cc > 1e-9) { CAB_W[nc] = w; CAB_C[nc] = cc; CAB_U[nc] = u; CAB_K[nc] = 0; nc++; Wt += w; full += w < cc ? w : cc; }
      }
    }
    let x = 1;
    if (!root) {
      let A = S + inf[v];
      if (A < full - 1e-6) {   // non basta per tutti: la stessa parte a ognuno, tranne i cavi già pieni (che prendono la loro portata)
        for (let it = 0; it <= nc; it++) {
          x = Wt > 1e-9 ? A / Wt : 0;
          let again = false;
          for (let j = 0; j < nc; j++) if (!CAB_K[j] && CAB_W[j] * x > CAB_C[j]) { CAB_K[j] = 1; A -= CAB_C[j]; Wt -= CAB_W[j]; again = true; }
          if (!again) break;
        }
        if (x > 1) x = 1; else if (x < 0) x = 0;
      }
    }
    rho[v] = x;
    for (let j = 0; j < nc; j++) { const w = CAB_W[j] * x, c = CAB_C[j]; inf[CAB_U[j]] += CAB_K[j] || w > c ? c : w; }
  }
  for (let i = 0; i < nroot; i++) {   // la radice prende il colore del cavo più carico che ne esce
    const v = order[i]; let mx = 0;
    for (let e = off[v]; e < off[v + 1]; e++) { const u = eto[e]; if (dist[u] === 1 && ratio[u] > mx) mx = ratio[u]; }
    ratio[v] = mx;
  }
  bn.sort((a, b) => (b.need - b.cap) - (a.need - a.cap));
  if (bn.length > 12) bn.length = 12;
  C.bn = bn; C.over = over;
}
// cavi al limite di adesso (i colli di bottiglia più vicini alle sottostazioni)
function cableBottlenecks() { const E = game.elec, C = E && E.cab; return C && elecCapOn() ? C.bn : []; }
// nodo del cavo sotto un tile (-1 se non c'è o i limiti sono spenti)
function cableNodeAt(x, y) {
  const E = game.elec, C = E && E.cab;
  if (!C || CAB.N !== game.size || !inMap(x, y)) return -1;
  const i = CAB.idx[y * game.size + x] - 1;
  return i >= 0 && i < C.n && C.keys[i] === y * game.size + x ? i : -1;
}
// clic con la Mano su una strada: dice il carico del cavo (con la mappa Corrente aperta, o se lì c'è un collo di bottiglia)
function cableClick(t) {
  if (!t) return false;
  const v = cableNodeAt(t.x, t.y), C = game.elec && game.elec.cab;
  if (v < 0 || C.dist[v] < 0) return false;
  const power = typeof currentMapView === 'function' && currentMapView() === 'power';
  if (!power && !C.ovr[v]) return false;
  const cs = C.capsum[v], a = Math.round(C.net[v] < 0 ? -C.net[v] : C.ovr[v] ? C.tw[v] : C.ratio[v] * cs);
  if (!(cs > 0)) toast(TR('Da qui parte la corrente della sottostazione: guarda il colore dei cavi che escono.'), 4000, 'ok');
  else if (C.ovr[v]) toast(TR('Cavo al limite: qui dovrebbero passare {a} di corrente, ne passano {b}. Metti una sottostazione più vicina alle case, costruisci una centrale lì o fai una seconda strada altrettanto corta.', { a, b: Math.round(cs) }), 8000);
  else toast(TR('Cavo: passano {a} di corrente su {b}.', { a: Math.round(C.ratio[v] * cs), b: Math.round(cs) }), 3500, 'ok');
  return true;
}
const CAB_COL = ['#4cd964', '#ffd966', '#ff9a4a', '#ff4d4d'];
function cableColor(r) { return CAB_COL[r > 0.995 ? 3 : r > 0.9 ? 2 : r > 0.6 ? 1 : 0]; }
// segnaposto arancione sui cavi al limite (sopra la strada)
function drawCablePins(c) {
  if (window.__noIcons) return;
  const bn = cableBottlenecks();
  if (!bn.length) return;
  const N = game.size;
  for (const b of bn) {
    const x = b.k % N, y = (b.k - x) / N, t = game.map[y] && game.map[y][x];
    if (!t) continue;
    const bd = t.building && t.building.kind === 'pole' ? 16 / STEP : 0;
    const p = iso(x, y, 0.5, 0.5, t.elev + 7 / STEP + bd);
    drawStatusIconCached(c, 'overload', p[0], p[1]);
  }
}
// mappa "Corrente" (mapviews.js): strade colorate secondo il carico del cavo, fili dei pali, segnaposto dei colli di bottiglia
function drawPowerMap(c) {
  const N = game.size, E = game.elec, C = E && elecCapOn() ? E.cab : null;
  const z = zoomLevel(), mg = 40 * z;
  c.globalAlpha = 0.88;
  for (const k of game.pathKeys) {
    const x = k % N, y = (k - x) / N, t = game.map[y][x];
    if (!cablePath(t)) continue;
    const q = iso(x, y, 0.5, 0.5, t.elev), sx = q[0] * z + cam.x, sy = q[1] * z + cam.y;
    if (sx < -mg || sx > view.w + mg || sy < -mg || sy > view.h + mg) continue;   // fuori dallo schermo
    let col = CAB_COL[0];
    if (C) { const v = CAB.idx[k] - 1; col = v >= 0 && v < C.n && C.dist[v] >= 0 ? cableColor(C.ratio[v]) : MV_COL.none; }
    const h = cornerHeights(x, y), P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
    poly(c, [P(0.14, 0.14), P(0.86, 0.14), P(0.86, 0.86), P(0.14, 0.86)], col);
  }
  for (const br of game.bridges.values()) {   // sui ponti il colore della testa
    if (isTunnel(br) || !cablePath(game.map[br.y0][br.x0])) continue;
    const v = C ? CAB.idx[br.y0 * N + br.x0] - 1 : -1;
    c.strokeStyle = C && v >= 0 && v < C.n && C.dist[v] >= 0 ? cableColor(C.ratio[v]) : C ? MV_COL.none : CAB_COL[0]; c.lineWidth = 4; c.beginPath();
    for (let s = 0; s <= 2 * br.n - (br.open ? 1 : 0); s++) {
      const mx = br.x0 + 0.5 + DIRS[br.d].dx * s / 2, my = br.y0 + 0.5 + DIRS[br.d].dy * s / 2, p = iso(0, 0, mx, my, deckHeight(br, mx, my));
      if (s) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]);
    }
    c.stroke();
  }
  if (E) for (const [a, b] of E.lvWires) {   // fili tra i pali: il colore del palo più lontano dalla radice
    let col = CAB_COL[0];
    if (C) { const va = CAB.idx[a.ay * N + a.ax] - 1, vb = CAB.idx[b.ay * N + b.ax] - 1; const v = va >= 0 && vb >= 0 && C.dist[va] > C.dist[vb] ? va : vb; col = v >= 0 && v < C.n && C.dist[v] >= 0 ? cableColor(C.ratio[v]) : MV_COL.none; }
    const pa = iso(a.ax, a.ay, 0.5, 0.5, game.map[a.ay][a.ax].elev + 14 / STEP), pb = iso(b.ax, b.ay, 0.5, 0.5, game.map[b.ay][b.ax].elev + 14 / STEP);
    c.strokeStyle = col; c.lineWidth = 2.2; c.beginPath(); c.moveTo(pa[0], pa[1]); c.lineTo(pb[0], pb[1]); c.stroke();
  }
  c.globalAlpha = 1;
}

// ---- pannello ----
// perché a un edificio arriva poca corrente, quando è colpa dei limiti della rete (null = altro motivo, o ne arriva abbastanza)
function powerWhy(b) {
  if (!b || b.lv == null || game.freePeople || !elecCapOn() || !isConsumer(b)) return null;
  const pw = b.powered || 0;
  if (pw >= 0.97) return null;
  const n = Math.round(pw * 100), E = game.elec, pc = E && E.pieces ? E.pieces.get(b.lv) : null, s = systemOf(b);
  if (E && E.cab && b._cid === E.cab.id && (b._cab ?? 1) < 0.97)
    return TR('⚡ Arriva solo il {n}% della corrente: il cavo che porta qui la corrente è al limite. Metti una sottostazione più vicina, costruisci una centrale qui vicino o fai una seconda strada altrettanto corta dalla sottostazione. I cavi si vedono nella mappa Corrente (pulsante Mappe).', { n });
  if (pc && pc.over) return TR('⚡ Arriva solo il {n}% della corrente: le sottostazioni di questo quartiere sono al limite. Aggiungine una, costruisci una centrale vicino alle case o metti le batterie.', { n });
  if (s && s.lineOver) return TR('⚡ Arriva solo il {n}% della corrente: la linea dei tralicci verso fuori mappa è al limite. Porta un\'altra linea fino al bordo o costruisci centrali.', { n });
  return null;
}
function powerGridSection(box, b) {
  if (POWER[b.kind] && elecCapOn()) box.appendChild(liveText('div', 'pnote pcab', () => (b._gcab ?? 1) < 0.97 && (b.power || 0) > 0
    ? '⚠ ' + TR('Il cavo che porta via la corrente di questa centrale è al limite: ne esce solo il {n}%. Mettila accanto a una strada e più vicino a una sottostazione, o fai una seconda strada altrettanto corta fino alla sottostazione.', { n: Math.round(b._gcab * 100) }) : ''));
  if (b.kind === 'geoPlant') box.appendChild(liveText('div', 'pnote', () => TR('Calore del sottosuolo: produce al {n}%. Corrente costante, senza combustibile e senza fumo.', { n: Math.round(depositMul(b.geo ?? geoUnder(b.kind, b.ax, b.ay)) * (typeof rsMineMul === 'function' ? rsMineMul() : 1) * 100) })));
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
