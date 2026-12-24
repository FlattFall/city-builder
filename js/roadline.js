// ---------- Strade in linea retta con i ponti automatici (richiesta dell'utente del 30/11) ----------
// Trascinando una strada si costruisce solo in linea retta (l'asse lo decide il movimento più lungo):
// per fare una curva si lascia il tasto e si riparte dall'altra parte. Mentre si trascina si vede l'anteprima
// di tutta la linea ("l'ombra"): tutte e due le file di viale e autostrada a carreggiate e i ponti.
// Il ponte non si sceglie più: si fa da solo sopra l'acqua, sopra i binari e dove la strada non può
// incrociare l'altra allo stesso livello (autostrada a carreggiate con un'altra strada).
// La linea si costruisce al rilascio del tasto (buildRoadLine).

const ROADLINE = { maxHeadGap: 4, maxLift: 6 };   // tile al massimo tra la testa del ponte e l'ostacolo; livelli della strada alzata

// ---- strada alzata con ▲ ▼ (11/12, richiesta dell'utente: niente più strumento Ponte) ----
// game.roadLift = livelli sopra il terreno (0 = a terra). Vale per strade, viali, autostrade, binari e tram.
function roadLiftable(tool) { return !!PATHS[tool] && tool !== 'dirt'; }
function roadLiftFor(tool) { return roadLiftable(tool) ? (game.roadLift || 0) : 0; }
// curva alzata in corso (elevated.js): ▲ ▼ scelgono il livello d'arrivo
function curveLift() { return game.tool === 'roadCurve' && !!(game.rampStart && game.rampStart.air); }
function changeRoadLift(k) {
  if (!roadLiftable(game.tool) && !curveLift()) return false;
  game.roadLift = Math.max(0, Math.min(ROADLINE.maxLift, (game.roadLift || 0) + k));
  updateLiftButtons();
  if (curveLift()) { game.cloverKey = null; game.cloverPlan = planRampTool(game.rampStart, game.hover, 'curve'); setPlanMsg(game.cloverPlan); requestDraw(); return true; }
  if (game.roadEnd) roadAskShow(game.roadEnd);   // finestrella aperta: costo e messaggio nuovi
  else if (game.roadDrag) setPlanMsg(currentLinePlan());
  requestDraw();
  return true;
}
function updateLiftButtons() {
  const box = document.getElementById('lift-btns');
  if (!box) return;
  box.hidden = !roadLiftable(game.tool) && !curveLift();
  const n = game.roadLift || 0;
  box.querySelector('.lift-val').textContent = n ? TR('Ponte: +{n}', { n }) : TR('A terra');
  box.classList.toggle('up', n > 0);
  box.querySelector('.lift-up').title = TR('Alza la strada (ponte)') + ' (' + keyName(keyOf('liftUp')) + ')';
  box.querySelector('.lift-down').title = TR('Abbassa la strada') + ' (' + keyName(keyOf('liftDown')) + ')';
}

// la strada `tool` deve passare sopra al tile (x, y)? (convert = la passata trasforma le strade che incontra)
function lineNeedsBridge(tool, x, y, convert, d) {
  const t = game.map[y][x];
  if (t.bridge) return false;   // sotto un ponte che c'è già: il tile resta com'è
  if (t.type === T.WATER && !t.path) return true;
  if (!t.path) return false;
  // via pedonale (footpath.js): le strade normali si attraversano a piedi allo stesso livello (sopra autostrade, binari e
  // tram il ponte pedonale); una strada nuova che incrocia una via pedonale prende il suo posto
  if (tool === 'footpath' && netOf(t.path) === 'road') return t.path === 'highway' || t.path === 'motorway';
  if (t.path === 'footpath' && PATHS[tool].net === 'road') return false;
  if (netOf(t.path) !== PATHS[tool].net) return true;   // binari, tram e strade non si incrociano allo stesso livello: si passa sopra
  if (PATHS[tool].net !== 'road') return false;
  if (tool === 'motorway' && t.path === 'motorway' && d != null && t.dir % 2 !== d % 2) return true;   // un'autostrada a carreggiate che ne attraversa un'altra: sopra
  if (convert) return false;
  return (tool === 'motorway') !== (t.path === 'motorway');   // l'autostrada a carreggiate non ha incroci
}

// Piano della linea da a a b. Restituisce { tool, d, n, rows: [[{x,y,dir,bridge?}]], bridges: [{row, from, to, plan}], cost, ok, msg }
// Si riparte dalla punta di un ponte che finisce per aria (12/12): a sta sull'impalcato di un ponte aperto dello
// stesso tipo di strada. Tutte le file (viale e autostrada ne hanno due) continuano dritte fino all'altezza di b:
// con ▲ ▼ si sceglie il livello d'arrivo, "A terra" = scende fino a terra dove finisce la linea.
function planRoadExt(tool, a, b, b0) {
  const P = PATHS[tool], d = b0.d, F = DIRS[d], bp = tool === 'dirt' ? 'road' : tool, lift = roadLiftFor(tool);
  const plan = { tool, d, n: 0, convert: false, rows: [], bridges: [], cost: 0, ok: true, msg: '', fix: [], ext: true };
  let list = [b0];
  if (P.pair) {   // l'altra fila: accanto, a sinistra della fila che va nel senso d (o a destra se si è partiti dall'altra)
    const head = game.map[b0.y0][b0.x0], side = head.dir === d ? (d + 3) % 4 : (d + 1) % 4;
    const o = openBridgeAt(a.x + DIRS[side].dx, a.y + DIRS[side].dy, bp);
    if (o && o.d === d) list.push(o);
  }
  const along = (b.x - a.x) * F.dx + (b.y - a.y) * F.dy;   // di quanto si è trascinato in avanti
  const ia = game.map[a.y][a.x].bridge.i;
  // trascinato DI LATO dalla punta: un ponte nuovo che gira di 90 gradi (curve in mezzo al mare, bridges.js)
  const R = DIRS[(d + 1) % 4], across = (b.x - a.x) * R.dx + (b.y - a.y) * R.dy;
  if (!P.pair && Math.abs(across) > Math.abs(along) && Math.abs(across) >= 1 && ia === b0.n - 1) {
    const d2 = across > 0 ? (d + 1) % 4 : (d + 3) % 4, m = Math.abs(across), p = planBridgeTurn(b0, d2, m, lift), row = [];
    for (let i = 1; i < p.tiles.length; i++) row.push({ x: p.tiles[i].x, y: p.tiles[i].y, i, bridge: !(p.land && i === p.tiles.length - 1), bad: !p.ok });
    for (const q of p.tail || []) row.push({ x: q.x, y: q.y, i: row.length + 1, bridge: false, bad: !p.ok });
    plan.d = d2; plan.rows.push(row);
    plan.bridges.push({ row: 0, plan: p, turn: { from: b0.id, d2, m }, lift });
    if (!p.ok) { plan.ok = false; plan.msg = p.msg; } else plan.cost += p.cost - (p.land && !game.map[p.tiles[p.tiles.length - 1].y][p.tiles[p.tiles.length - 1].x].path ? PATHS[bp].cost : 0);
    plan.n = row.length;
    return roadLineGroundCost(plan, tool, false);
  }
  for (const br of list) {
    const m = Math.max(ia + along, br.n - 1), p = planBridgeExt(br, m, lift), row = [];
    for (let i = 1; i < p.tiles.length; i++) row.push({ x: p.tiles[i].x, y: p.tiles[i].y, i, bridge: !(p.land && i === p.tiles.length - 1 && m >= br.n), bad: !p.ok && m >= br.n });
    // dopo il punto dove il ponte tocca terra: strada normale a terra (14/12)
    for (const q of p.tail || []) row.push({ x: q.x, y: q.y, i: row.length + 1, bridge: false, bad: !p.ok });
    if (p.land && m >= br.n && row.length) { const h = game.map[br.y0][br.x0]; if (P.oneway) for (const q of row) if (!q.bridge) q.dir = h.dir; }
    plan.rows.push(row);
    plan.bridges.push({ row: plan.rows.length - 1, plan: p, ext: { id: br.id, m, k: p.ok && p.land ? p.m : null }, lift });
    if (!p.ok) { plan.ok = false; plan.msg = plan.msg || p.msg; } else plan.cost += p.cost - (p.land && !game.map[p.tiles[p.tiles.length - 1].y][p.tiles[p.tiles.length - 1].x].path ? PATHS[bp].cost : 0);
  }
  plan.n = Math.max(0, ...plan.rows.map(r => r.length));
  return roadLineGroundCost(plan, tool, false);
}
function planRoadLine(tool, a, b) {
  const P = PATHS[tool];
  let dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0;   // sempre dritto
  let n = Math.abs(dx + dy);
  let d = n ? DIRS.findIndex(D => D.dx === Math.sign(dx) && D.dy === Math.sign(dy)) : (P.oneway ? rotationDir() : 1);
  if (roadLiftable(tool) && a.deck !== false) {
    const b0 = openBridgeAt(a.x, a.y, tool);
    if (b0) return planRoadExt(tool, a, b, b0);
  }
  const convert = !!(netOf(pathAt(a.x, a.y)) === P.net && P.net !== 'tram');
  let fix = [];
  if (P.pair) {   // viale e autostrada a carreggiate: si attaccano a quelli che ci sono già (dritti o in curva)
    const d0 = d, a0 = { x: a.x, y: a.y }, n0 = n;
    if (!n) d = pairClickDir(tool, a, d);
    const F = DIRS[d], L = DIRS[(d + 3) % 4];
    const b0 = { x: a0.x + F.dx * n0, y: a0.y + F.dy * n0 };
    // il tile q fa parte della strada (le due file da s lunghe n, o i tile sistemati dell'angolo) o c'è già quel pezzo?
    const covers = (sn, q) => !!pairTileOf(tool, q.x, q.y) || sn.fix.some(f => f.x === q.x && f.y === q.y) ||
      [0, 1].some(o => { const k = (q.x - sn.a.x - L.dx * o) * F.dx + (q.y - sn.a.y - L.dy * o) * F.dy;
        return k >= 0 && k <= sn.n && sn.a.x + F.dx * k + L.dx * o === q.x && sn.a.y + F.dy * k + L.dy * o === q.y; });
    // l'aggancio vale solo se il tile dove si preme e quello dove si lascia restano nella strada nuova (segnalazione
    // dell'utente del 01/12: a volte il viale o l'autostrada si costruiva sul tile accanto); prima con l'aggancio ai due
    // capi, poi solo all'inizio, altrimenti dove si è cliccato
    const tries = [pairSnapLine(tool, a0, b, d, n0)];
    const st = pairSnap(tool, a0, d);
    if (st) { const len = (b0.x - st.s.x) * F.dx + (b0.y - st.s.y) * F.dy; tries.push({ a: st.s, n: Math.max(0, len), fix: st.fix.slice() }); }
    tries.push({ a: a0, n: n0, fix: [] });
    const pick = tries.find(sn => covers(sn, a0) && covers(sn, b0)) || tries[tries.length - 1];
    a = pick.a; n = pick.n; fix = pick.fix;
    if (pick === tries[tries.length - 1] && !n0) d = d0;
  }
  const rowsDef = [{ off: [0, 0], dir: d }];
  if (P.pair) { const L = (d + 3) % 4; rowsDef.push({ off: [DIRS[L].dx, DIRS[L].dy], dir: (d + 2) % 4 }); }
  const plan = { tool, d, n, convert, rows: [], bridges: [], cost: 0, ok: true, msg: '', fix };
  for (const R of rowsDef) {
    const row = [];
    for (let i = 0; i <= n; i++) {
      const x = a.x + DIRS[d].dx * i + R.off[0], y = a.y + DIRS[d].dy * i + R.off[1];
      row.push({ x, y, dir: P.oneway ? R.dir : undefined, i });
    }
    plan.rows.push(row);
  }
  const inside = plan.rows.every(r => r.every(p => inMap(p.x, p.y)));
  if (!inside) {   // viale/autostrada lungo il bordo: la fila accanto esce dalla mappa (20/12, errore trovato dalla scimmia:
    // l'anteprima metteva la strada su tile che non esistono e il gioco si fermava). Tutto rosso, fuori niente.
    for (const r of plan.rows) for (const p of r) { p.bad = true; if (!inMap(p.x, p.y)) p.out = true; }
    return Object.assign(plan, { ok: false, msg: TR('Fuori dalla mappa') });
  }
  const bridgePath = tool === 'dirt' ? 'road' : tool;
  // strada alzata (▲, 11/12 richiesta dell'utente): tutta la linea è un ponte che sale dalla prima testa, resta
  // all'altezza scelta e scende all'ultima (anche sopra l'acqua)
  const lift = roadLiftFor(tool);
  if (lift > 0 && n >= 1) {
    // strada alzata: una testa a terra, sale fino al livello scelto e resta lì fino in fondo, per aria (planOpenBridge).
    // La discesa si fa dopo, ripartendo dalla punta con ▼ (planRoadExt)
    const plans = plan.rows.map(row => planOpenBridge(row[0], row[n], bridgePath, lift));
    if (plans.every(p => p.ok)) {
      for (let i = 1; i <= n; i++) for (const row of plan.rows) row[i].bridge = true;
      plans.forEach((p, ri) => plan.bridges.push({ row: ri, from: 0, to: n, plan: p, lift, open: true }));
      plan.cost += plans.reduce((s, p) => s + (p.n - 1) * bridgeTileCost(bridgePath), 0);
    } else {
      plan.ok = false; plan.msg = plans.find(p => !p.ok).msg;
      for (let i = 1; i <= n; i++) for (const row of plan.rows) row[i].bad = true;
    }
    return roadLineGroundCost(plan, tool, convert);
  }
  // tratti da passare con il ponte (su tutte le file insieme)
  const need = [];
  for (let i = 0; i <= n; i++) need[i] = plan.rows.some(r => lineNeedsBridge(tool, r[i].x, r[i].y, convert, d));
  const runs = [];
  for (let i = 0; i <= n; i++) {
    if (!need[i]) continue;
    let j = i; while (j + 1 <= n && need[j + 1]) j++;
    runs.push([i, j]); i = j;
  }
  const spans = [];
  for (let r = 0; r < runs.length; r++) {
    let [s, e] = runs[r];
    // se si attacca allo span di prima, si uniscono
    if (spans.length && s - spans[spans.length - 1].to <= 1) { const p = spans.pop(); s = p.runStart; }
    const search = s => {
      for (let k = 1; k <= ROADLINE.maxHeadGap; k++) {
        const hA = s - k, hB = e + k;
        if (hA < 0 || hB > n) return null;
        if (need[hA] || need[hB]) continue;
        if (spans.length && hA < spans[spans.length - 1].to) return 'overlap';
        const plans = plan.rows.map(row => planBridge(row[hA], row[hB], bridgePath));
        if (plans.every(p => p.ok)) return { from: hA, to: hB, runStart: s, plans };
      }
      return null;
    };
    let found = search(s);
    // troppo vicino al ponte di prima: un ponte solo che passa sopra a tutti e due
    if (found === 'overlap' || (!found && spans.length && s - spans[spans.length - 1].to <= ROADLINE.maxHeadGap * 2)) { const p = spans.pop(); s = p.runStart; found = search(s); }
    if (found === 'overlap') found = null;
    // la linea finisce sopra l'acqua (14/12, l'utente: "posso costruire un ponte a metà dell'acqua"): ponte che
    // sale di un livello dall'ultima sponda e finisce per aria; si continua dopo dalla punta
    if (!found && e === n && s > 0 && !plan.rows.some(r => r.slice(s, n + 1).some(q => { const t = game.map[q.y][q.x]; return t.path || t.bridge || t.type !== T.WATER; }))) {
      for (let k = 1; k <= ROADLINE.maxHeadGap && !found; k++) {
        const hA = s - k;
        if (hA < 0 || need[hA] || (spans.length && hA < spans[spans.length - 1].to)) break;
        const plans = plan.rows.map(row => planOpenBridge(row[hA], row[n], bridgePath, 1));
        if (plans.every(p => p.ok)) found = { from: hA, to: n, runStart: s, plans, open: true };
      }
    }
    if (found) spans.push(found);
    else {
      plan.ok = false;
      // finisce sull'acqua proprio sul bordo della mappa: il ponte per aria ha bisogno del tile dopo la punta (prove del 22/12:
      // trascinando fino al bordo diceva di arrivare all'altra sponda)
      const N = game.size, edge = e === n && plan.rows.some(r => { const q = r[n]; if (!q || !inMap(q.x, q.y)) return false; const t = game.map[q.y][q.x]; return t.type === T.WATER && (q.x === 0 || q.y === 0 || q.x === N - 1 || q.y === N - 1); });
      plan.msg = edge ? TR('Il ponte non può arrivare fino al bordo della mappa: fermati un tile prima') : s === 0 || e === n ? TR('Il ponte deve finire sulla terraferma: trascina fino all\'altra sponda') : TR('Qui il ponte non ci sta: allunga la strada di qualche tile prima e dopo');
      for (let i = s; i <= e; i++) for (const row of plan.rows) row[i].bad = true; }
  }
  for (const sp of spans) {
    for (let i = sp.from + 1; i < sp.to + (sp.open ? 1 : 0); i++) for (const row of plan.rows) row[i].bridge = true;
    sp.plans.forEach((p, ri) => plan.bridges.push(sp.open ? { row: ri, from: sp.from, to: sp.to, plan: p, lift: 1, open: true } : { row: ri, from: sp.from, to: sp.to, plan: p }));
    plan.cost += sp.plans.reduce((s, p) => s + (p.n - 1) * bridgeTileCost(bridgePath), 0);
  }
  return roadLineGroundCost(plan, tool, convert);
}
// costo dei tile a terra (quelli che si possono fare)
function roadLineGroundCost(plan, tool, convert) {
  const keep = game.convertRoads; game.convertRoads = convert;
  for (const row of plan.rows) for (const p of row) {
    if (p.bridge || p.bad) continue;
    const dirKeep = game.pathDir; if (p.dir != null) game.pathDir = p.dir;
    const bad = checkTool(tool, p.x, p.y);
    game.pathDir = dirKeep;
    if (bad) { p.skip = true; if (bad.msg && !game.map[p.y][p.x].path) p.bad = true; continue; }
    plan.cost += toolCost(tool, p.x, p.y);
  }
  game.convertRoads = keep;
  for (const f of plan.fix) if (!game.map[f.y][f.x].path) plan.cost += toolCost(tool, f.x, f.y);
  return plan;
}

// ---- viale e autostrada a carreggiate che si attaccano a quelli che ci sono già ----
// (richiesta dell'utente: cliccando vicino a un viale la nuova fila finiva spostata di un tile, e nelle curve
// dell'autostrada le due carreggiate si mescolavano e facevano incroci)
function pairTileOf(tool, x, y) { return inMap(x, y) && game.map[y][x].path === tool && !game.map[y][x].main ? game.map[y][x] : null; }
// un clic solo: se accanto c'è già un pezzo nello stesso senso, si continua quello
function pairClickDir(tool, a, d) {
  for (let nd = 0; nd < 4; nd++) {
    const q = pairTileOf(tool, a.x - DIRS[nd].dx, a.y - DIRS[nd].dy);
    if (q && q.dir % 2 === nd % 2) return nd;
  }
  return d;
}
// Dove deve partire la fila "avanti" (senso d) perché la linea che parte da a continui un pezzo che c'è già:
//  - dritto: dietro ad a c'è un tile dello stesso tipo parallelo (se va al contrario, a è la fila accanto)
//  - curva: vicino ad a finisce un pezzo di traverso (e1 + e2 = le sue due file); allora le due nuove file
//    stanno sulla colonna di e1 e su quella dopo, e si sistemano i 4 tile dell'angolo (fix)
// Restituisce { s, fix } (s = primo tile della fila avanti) o null
function pairSnap(tool, a, d) {
  const F = DIRS[d], R = DIRS[(d + 1) % 4], L = DIRS[(d + 3) % 4];
  for (const k of [0, 1, -1]) {
    const qx = a.x - F.dx + L.dx * k, qy = a.y - F.dy + L.dy * k, q = pairTileOf(tool, qx, qy);
    if (!q || q.dir % 2 !== d % 2) continue;
    if (q.dir === d) return { s: { x: qx + F.dx, y: qy + F.dy }, fix: [] };
    return { s: { x: qx + R.dx + F.dx, y: qy + R.dy + F.dy }, fix: [] };
  }
  let best = null;
  for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
    const x1 = a.x + ox, y1 = a.y + oy, e1 = pairTileOf(tool, x1, y1);
    if (!e1 || e1.dir % 2 === d % 2) continue;
    const e = e1.dir, El = DIRS[(e + 3) % 4], Ef = DIRS[e];
    const x2 = x1 + El.dx, y2 = y1 + El.dy, e2 = pairTileOf(tool, x2, y2);
    if (!e2 || e2.dir !== (e + 2) % 4) continue;
    const ah = pairTileOf(tool, x1 + Ef.dx, y1 + Ef.dy);
    if (ah && ah.dir % 2 === e % 2) continue;   // e1 non è la fine del pezzo
    const right = d === (e + 1) % 4;
    const k1 = { x: x1 + Ef.dx, y: y1 + Ef.dy }, k2 = { x: x2 + Ef.dx, y: y2 + Ef.dy };
    const px = right ? x1 : k1.x, py = right ? y1 : k1.y;     // colonna della fila avanti
    const c0 = right ? { x: x1, y: y1 } : { x: x2, y: y2 };     // tile dell'angolo più avanti nel senso d
    const s = { x: px + (c0.x - x1) + F.dx, y: py + (c0.y - y1) + F.dy };
    const fix = right
      ? [{ x: x1, y: y1, dir: d }, { x: k1.x, y: k1.y, dir: (d + 2) % 4 }, { x: k2.x, y: k2.y, dir: (e + 2) % 4 }]
      : [{ x: k1.x, y: k1.y, dir: d }, { x: k2.x, y: k2.y, dir: d }];
    if (fix.some(f => !inMap(f.x, f.y) || game.map[f.y][f.x].main || game.map[f.y][f.x].building || (game.map[f.y][f.x].path && game.map[f.y][f.x].path !== tool) || game.map[f.y][f.x].type === T.WATER)) continue;
    const dist = Math.abs(s.x - a.x) + Math.abs(s.y - a.y);
    if (!best || dist < best.dist) best = { s, fix, dist };
  }
  return best;
}
// la linea da a a b (senso d, n tile) attaccata ai pezzi che ci sono già ai due capi
function pairSnapLine(tool, a, b, d, n) {
  const F = DIRS[d], R = DIRS[(d + 1) % 4];
  const end = { x: a.x + F.dx * n, y: a.y + F.dy * n };
  const st = pairSnap(tool, a, d);
  let s = st ? st.s : { x: a.x, y: a.y }, fix = st ? st.fix.slice() : [];
  const en = pairSnap(tool, end, (d + 2) % 4);
  let e0 = null;
  if (en) {   // la fila avanti della linea rovesciata è la nostra fila accanto: la nostra è un tile più a destra
    e0 = { x: en.s.x + R.dx, y: en.s.y + R.dy };
    const lat = d % 2 ? e0.y - s.y : e0.x - s.x;
    if (st && lat) e0 = null;
    else if (!st) s = d % 2 ? { x: a.x, y: e0.y } : { x: e0.x, y: a.y };
    if (e0) fix = fix.concat(en.fix);
  }
  const tgt = e0 || (st ? { x: s.x + F.dx * Math.max(0, (end.x - s.x) * F.dx + (end.y - s.y) * F.dy), y: s.y + F.dy * Math.max(0, (end.x - s.x) * F.dx + (end.y - s.y) * F.dy) } : end);
  const len = Math.max(0, (tgt.x - s.x) * F.dx + (tgt.y - s.y) * F.dy);
  return { a: s, n: len, fix };
}

// Costruisce la linea: prima i tile a terra (con la loro direzione), poi i ponti (riprogettati sul terreno vero)
function buildRoadLine(plan) {
  if (!plan) return { ok: false };
  if (plan.cost > game.money) return { ok: false, msg: TR('Fondi insufficienti') };
  const keepDir = game.pathDir, keepConv = game.convertRoads;
  game.convertRoads = plan.convert;
  let built = 0, msg = null;
  // collegamenti intorno alla linea prima di costruire: una salita spezzata si riprova a collegare dopo (relinkRoads, game.js)
  const ts = plan.rows.flat().concat(plan.fix || []).filter(p => inMap(p.x, p.y));
  const box = ts.length ? [Math.min(...ts.map(p => p.x)) - 4, Math.min(...ts.map(p => p.y)) - 4, Math.max(...ts.map(p => p.x)) + 4, Math.max(...ts.map(p => p.y)) + 4] : null;
  const linksBefore = box ? roadLinkSet(...box) : null;
  for (const row of plan.rows) for (const p of row) {
    if (p.bridge || p.bad || p.skip) continue;
    if (p.dir != null) game.pathDir = p.dir;
    const r = useTool(plan.tool, p.x, p.y);
    if (r.ok) built++; else if (r.msg && !msg) msg = r.msg;
  }
  const bridgePath = plan.tool === 'dirt' ? 'road' : plan.tool;
  for (const br of plan.bridges) {
    const row = plan.rows[br.row];
    if (br.turn) {   // ponte che gira di lato dalla punta (bridges.js)
      const eb = game.bridges.get(br.turn.from), r = eb ? buildBridgeTurn(planBridgeTurn(eb, br.turn.d2, br.turn.m, br.lift || 0)) : { ok: false };
      if (r.ok) built++; else if (r.msg && !msg) msg = r.msg;
      continue;
    }
    if (br.ext) {   // continua un ponte che finiva per aria
      const eb = game.bridges.get(br.ext.id), r = eb ? buildBridgeExt(planBridgeExt(eb, br.ext.m, br.lift || 0, br.ext.k)) : { ok: false };   // stesso punto d'atterraggio dell'anteprima
      if (r.ok) built++; else if (r.msg && !msg) msg = r.msg;
      continue;
    }
    const p = br.open ? planOpenBridge(row[br.from], row[br.to], bridgePath, br.lift) : planBridge(row[br.from], row[br.to], bridgePath, br.lift || 0);
    const r = buildBridge(p);
    if (r.ok) built++; else if (r.msg && !msg) msg = r.msg;
  }
  for (const f of plan.fix || []) {   // angolo con il pezzo che c'era: il tile che manca e i sensi giusti
    const t = game.map[f.y][f.x];
    game.pathDir = f.dir;
    if (!t.path) { const r = useTool(plan.tool, f.x, f.y); if (r.ok) built++; }
    if (t.path === plan.tool) { t.dir = f.dir; game.pathVer = (game.pathVer || 0) + 1; built++; }
  }
  game.pathDir = keepDir; game.convertRoads = keepConv;
  if (box && built) {   // tra un tile della linea e il prossimo (stesso tratto a terra) che non si collegano: si prova anche lì
    const want = [];
    for (const row of plan.rows) for (let k = 1; k < row.length; k++) {
      const p = row[k - 1], q = row[k]; if (p.bridge || q.bridge || p.bad || q.bad || !inMap(p.x, p.y) || !inMap(q.x, q.y)) continue;
      const d = DIRS.findIndex(D => D.dx === q.x - p.x && D.dy === q.y - p.y);
      if (d === 1 || d === 2) want.push((p.y * game.size + p.x) * 4 + d); else if (d === 0 || d === 3) want.push((q.y * game.size + q.x) * 4 + (d + 2) % 4);
    }
    relinkRoads(box, linksBefore, want);
  }
  // binari trasformati (normali <-> elettrificati): anche i ponti e i tunnel della linea
  if (plan.convert && PATHS[plan.tool].net === 'rail') {
    const onLine = new Set(plan.rows.flat().map(p => p.y * game.size + p.x));
    for (const b of game.bridges.values()) {
      if (b.main || b.open || PATHS[b.path || 'road'].net !== 'rail' || b.path === plan.tool) continue;
      const [ax, ay] = bridgeTile(b, 0), [bx, by] = bridgeTile(b, b.n);
      if (onLine.has(ay * game.size + ax) && onLine.has(by * game.size + bx)) { b.path = plan.tool; built++; }
    }
  }
  if (built) game.dirty = true;
  return { ok: built > 0, msg: built ? null : msg || plan.msg };
}

// piano di adesso (con la memoria: si ricalcola solo se cambia qualcosa): trascinando da game.roadDrag
// al tile sotto il mouse, altrimenti il solo tile sotto il mouse (con la fila accanto per viale/autostrada)
let lineCache = { key: null, plan: null };
function currentLinePlan() {
  const tool = game.tool;
  if (!PATHS[tool]) return null;
  const a = game.roadDrag || game.hover, b = game.roadEnd || game.hover || game.roadDrag;   // con la conferma aperta la fine resta ferma
  if (!a || !b) return null;
  const key = [tool, a.x, a.y, a.deck, b.x, b.y, game.pathVer || 0, game.rotation, game.bridges.size, game.nextBridgeId, game.money >= 0, roadLiftFor(tool)].join(',');
  if (lineCache.key !== key) lineCache = { key, plan: planRoadLine(tool, a, b) };
  return lineCache.plan;
}

// ---- anteprima ----
// tutti i tile della linea come se fossero già fatti (la funzione draw disegna il fotogramma), poi si rimette a posto.
// I tile che cambiano sono "fantasma" (LINE_GHOST, 11/12 richiesta dell'utente: si deve capire che non è ancora
// costruita): drawNode in render.js disegna prima il tile com'è davvero e sopra la strada nuova trasparente.
let LINE_GHOST = null;   // tile -> { path, dir, had } com'era prima dell'anteprima
function withLinePreview(plan, draw) {
  const saved = [], ghost = new Map();
  const put = (x, y, dir) => {
    if (!inMap(x, y)) return;
    const t = game.map[y][x];
    if (t.path === plan.tool && (dir == null || t.dir === dir)) return;   // già così: niente fantasma
    saved.push([t, t.path, t.dir, 'dir' in t]);
    ghost.set(y * game.size + x, { path: t.path, dir: t.dir, had: 'dir' in t });
    t.path = plan.tool;
    if (dir != null) t.dir = dir; else delete t.dir;
  };
  if (plan) for (const row of plan.rows) for (const p of row) if (!(p.bridge || p.bad || p.skip)) put(p.x, p.y, p.dir);
  if (plan) for (const f of plan.fix || []) put(f.x, f.y, f.dir);
  LINE_GHOST = ghost.size ? ghost : null;
  const skip0 = TMEMO.skip;
  if (ghost.size) TMEMO.skip = tmemoSkipAround(ghost.keys(), 3);   // vicino alla linea in anteprima niente cose ricordate per tile (render.js)
  try { draw(); } finally {
    TMEMO.skip = skip0;
    LINE_GHOST = null;
    for (let i = saved.length - 1; i >= 0; i--) { const [t, path, dir, had] = saved[i]; t.path = path; if (had) t.dir = dir; else delete t.dir; }
  }
}
// tile della linea in anteprima: com'è adesso, poi la strada nuova trasparente sopra
const GHOST_ROAD_ALPHA = 0.55;
function drawGhostLineTile(c, x, y, detail, g) {
  const t = game.map[y][x], np = t.path, nd = t.dir, had = 'dir' in t;
  t.path = g.path; if (g.had) t.dir = g.dir; else delete t.dir;
  try { drawTile(c, x, y, detail); } finally { t.path = np; if (had) t.dir = nd; else delete t.dir; }
  const n0 = JUNC_DEFER ? JUNC_DEFER.length : 0;
  c.globalAlpha = GHOST_ROAD_ALPHA;
  drawTile(c, x, y, detail, true);
  c.globalAlpha = 1;
  if (JUNC_DEFER) for (let i = n0; i < JUNC_DEFER.length; i++) {   // lampioni e cartelli della strada nuova: trasparenti anche loro
    const d = JUNC_DEFER[i].draw;
    JUNC_DEFER[i].draw = () => { const a = c.globalAlpha; c.globalAlpha = GHOST_ROAD_ALPHA; try { d(); } finally { c.globalAlpha = a; } };
  }
}
// strada alzata (▲) col mouse fermo su un tile: piano trasparente all'altezza scelta, con le righe fino a terra
function drawLiftHint(c, plan) {
  const lift = roadLiftFor(plan.tool), p = plan.rows[0] && plan.rows[0][0];
  if (!lift || !p || plan.rows[0].length > 1 || !inMap(p.x, p.y)) return;
  for (const row of plan.rows) {
    const q = row[0]; if (!inMap(q.x, q.y)) continue;
    const h = Math.max(...cornerHeights(q.x, q.y)), top = h + lift;
    const P = (u, v, z) => iso(q.x, q.y, u, v, z);
    c.save();
    c.globalAlpha = 0.5; c.fillStyle = PATHS[plan.tool] && PATHS[plan.tool].motor ? HW_COLORS[0] : ROAD_COLOR;
    c.beginPath(); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) c.lineTo(...P(u, v, top)); c.closePath(); c.fill();
    c.globalAlpha = 1; c.strokeStyle = '#5dff7a'; c.lineWidth = 1.4; c.stroke();
    c.setLineDash([2, 2]); c.lineWidth = 1;
    for (const [u, v] of [[0, 1], [1, 1], [1, 0]]) { c.beginPath(); c.moveTo(...P(u, v, top)); c.lineTo(...P(u, v, h)); c.stroke(); }
    c.setLineDash([]);
    const m = P(0.5, 0.5, top);
    c.font = 'bold 9px monospace'; c.textAlign = 'center'; c.fillStyle = '#5dff7a';
    c.fillText('+' + lift, m[0], m[1] - 3);
    c.restore();
  }
}
// contorno verde (si fa) o rosso (non si può) sopra ogni tile della linea
function drawLineMarks(c, plan) {
  for (const row of plan.rows.concat([plan.fix || []])) for (const p of row) {
    if (p.bridge || !inMap(p.x, p.y)) continue;
    const P = surface(p.x, p.y), a = 0.08, b = 0.92;
    c.strokeStyle = p.bad ? '#ff5d5d' : p.skip ? 'rgba(255,255,255,0.35)' : '#5dff7a'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(...P(a, a)); c.lineTo(...P(b, a)); c.lineTo(...P(b, b)); c.lineTo(...P(a, b)); c.closePath(); c.stroke();
  }
}

// ---- Strade con la conferma (richiesta dell'utente del 07/12) ----
// Si preme sul punto di partenza e si trascina (oppure clic, si sposta il mouse e clic sul punto di arrivo):
// la strada resta come anteprima, sempre dritta lungo x o y, e una finestrella accanto alla fine chiede
// "Costruisci" (Invio) o "Annulla" (Esc / tasto destro). Si costruisce solo dopo la conferma.
// game.roadDrag = inizio, game.roadEnd = fine fissata (finestra aperta).
function roadAskOpen() { return !!game.roadEnd; }
function roadCancel() {
  game.roadDrag = null; game.roadEnd = null;
  setPlanMsg(null); roadAskHide(); requestDraw();
}
function roadAskShow(end) {
  game.roadEnd = end;
  const plan = currentLinePlan(), box = document.getElementById('roadask');
  if (!box) return;
  const n = plan ? plan.rows.reduce((k, r) => k + r.length, 0) + (plan.fix || []).length : 0;
  box.querySelector('.ra-text').textContent = !plan ? '' : plan.ok
    ? TR('{n} tile, costo {m}', { n: Math.max(1, n), m: money(plan.cost) }) : (plan.msg || TR('Qui non si può costruire'));
  box.querySelector('.ra-yes').disabled = !(plan && plan.ok);
  box.classList.toggle('bad', !(plan && plan.ok));
  if (document.body.classList.contains('touch'))   // sul telefono niente tasti tra parentesi
    for (const btn of box.querySelectorAll('button')) btn.textContent = btn.textContent.replace(/\s*\([^)]*\)\s*$/, '');
  box.hidden = false;
  setPlanMsg(plan);
  placeRoadAsk(); requestDraw();
}
function roadAskHide() { const box = document.getElementById('roadask'); if (box) box.hidden = true; }
function roadConfirm() {
  if (!game.roadEnd) return;
  const plan = currentLinePlan();
  game.roadDrag = null; game.roadEnd = null; roadAskHide();
  const r = plan ? buildRoadLine(plan) : { ok: false };
  if (r.ok) { game.dirty = true; updateHud(); const w = lineUnlinkedNote(plan); if (w) toast(w, 4500); } else if (r.msg) toast(r.msg);
  setPlanMsg(null); requestDraw();
}
// 21/12: la strada nuova tocca altre strade ma non si collega a nessuna (dislivello, o di lato a una rampa): si dice
// perché (prima non si capiva, e le case lungo quella strada restavano "non collegate")
function lineUnlinkedNote(plan) {
  const on = new Set(plan.rows.flat().map(p => p.y * game.size + p.x));
  let touch = 0, linked = 0, ramp = 0;
  for (const k of on) {
    const x = k % game.size, y = (k - x) / game.size;
    if (!inMap(x, y) || !game.map[y][x].path) continue;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inMap(nx, ny) || on.has(ny * game.size + nx) || !game.map[ny][nx].path || !sameNet(x, y, nx, ny)) continue;
      if (typeof pairedSide === 'function' && PATHS[game.map[y][x].path].pair && pairedSide(x, y, d)) continue;
      touch++;
      if (roadLinked(x, y, d)) linked++; else if (rampDir(nx, ny) !== -1) ramp++;
    }
  }
  if (!touch || linked) return null;
  return ramp ? TR('Questa strada non si collega: tocca di lato una rampa (una salita). Attaccala dove la strada è in piano.')
    : TR('Questa strada non si collega alla strada accanto: sono a quote diverse. Prova un tile più in là o livella il terreno.');
}
// la finestrella segue la fine della strada sullo schermo (chiamata a ogni fotogramma)
function placeRoadAsk() {
  const box = document.getElementById('roadask');
  if (!box || box.hidden || !game.roadEnd || !game.map) return;
  const e = game.roadEnd, t = game.map[e.y] && game.map[e.y][e.x];
  if (!t) return;
  // oltre la fine della strada, dalla parte dove la linea andava (così non copre la strada)
  const z = zoomLevel(), sp = (q, tt) => { const p = iso(q.x, q.y, 0.5, 0.5, (tt && tt.elev) || 0); return [cam.x + p[0] * z, cam.y + p[1] * z]; };
  const [x, y] = sp(e, t), s = game.roadDrag || e, [sx, sy] = sp(s, game.map[s.y] && game.map[s.y][s.x]);
  const W = box.offsetWidth || 220, H = box.offsetHeight || 70, gap = 14 + 10 * z;
  const right = x >= sx, down = y >= sy;
  let left = right ? x + gap : x - gap - W, top = down ? y + gap * 0.5 : y - gap * 0.5 - H;
  if (x === sx && y === sy) { left = x - W / 2; top = y - H - 16 * z; }   // un tile solo: sopra
  const clampL = v => Math.max(6, Math.min(innerWidth - W - 6, v)), clampT = v => Math.max(50, Math.min(innerHeight - H - 90, v));
  // se, spinta dentro lo schermo, copre la fine o l'inizio della strada, va dall'altra parte (sopra / sotto)
  const covers = (L, T) => [[x, y], [sx, sy], [(x + sx) / 2, (y + sy) / 2]].some(([px, py]) => px > L - 8 && px < L + W + 8 && py > T - 8 && py < T + H + 8);
  let L = clampL(left), T = clampT(top);
  if (covers(L, T)) {
    const alt = [[L, clampT(down ? y - gap * 0.5 - H : y + gap * 0.5)], [clampL(right ? x - gap - W : x + gap), T], [clampL(x - W / 2), clampT(Math.min(y, sy) - H - 20 * z)], [clampL(x - W / 2), clampT(Math.max(y, sy) + 20 * z)]];
    const ok = alt.find(([l, tp]) => !covers(l, tp));
    if (ok) [L, T] = ok;
  }
  box.style.left = L + 'px';
  box.style.top = T + 'px';
}
addEventListener('keydown', e => {
  if (!(game.roadEnd || game.roadDrag) || (typeof menuIsOpen === 'function' && menuIsOpen())) return;
  const c = document.getElementById('confirm');
  if (c && !c.hidden) return;
  if (e.key === 'Enter' && game.roadEnd) { e.preventDefault(); e.stopImmediatePropagation(); roadConfirm(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); roadCancel(); }
}, true);
addEventListener('DOMContentLoaded', () => {
  const box = document.getElementById('roadask');
  if (!box) return;
  box.querySelector('.ra-yes').addEventListener('click', e => { e.stopPropagation(); roadConfirm(); });
  box.querySelector('.ra-no').addEventListener('click', e => { e.stopPropagation(); roadCancel(); });
  for (const ev of ['mousedown', 'mouseup', 'touchstart', 'touchend']) box.addEventListener(ev, e => e.stopPropagation());
});
