// ---------- Input: mouse e tastiera ----------
// Sinistro = usa lo strumento (con "Mano": trascina la mappa)
// Destro o centrale (trascinando) = muovi la mappa

let panning = false, painting = false, lastX = 0, lastY = 0, lastTile = null;
let bridgeStart = null;            // prima testa del ponte (si trascina, oppure clic e poi clic sull'altra sponda)
let bridgeDown = false;            // tasto premuto durante il ponte
const paintedNow = new Set();      // tile fatti in questa passata (per girare la freccia del senso unico)

// Percorso a 4 direzioni tra due tile, così le strade trascinate restano collegate
function tilePath(a, b) {
  const out = [{ x: a.x, y: a.y }];
  let x = a.x, y = a.y;
  while (x !== b.x || y !== b.y) {
    const dx = b.x - x, dy = b.y - y;
    if (Math.abs(dx) >= Math.abs(dy)) x += Math.sign(dx); else y += Math.sign(dy);
    out.push({ x, y });
  }
  return out;
}

function paintTo(tile) {
  // gli edifici grandi si piazzano uno per clic; percorsi, campi, case e ruspa si trascinano
  const big = BUILDINGS[game.tool] && BUILDINGS[game.tool].w > 1;
  if (big && lastTile) return;
  const path = (lastTile && (!BUILDINGS[game.tool] || game.tool === 'pylon' || game.tool === 'pole')) ? tilePath(lastTile, tile) : [tile];
  let changed = false, prev = lastTile;
  for (const p of path) {
    if (lastTile && p.x === lastTile.x && p.y === lastTile.y) continue;
    if (game.tool === 'demolish') {
      // la ruspa: il primo clic decide cosa si toglie; trascinando si toglie solo quel tipo di cosa
      game.pickDeck = p.deck !== undefined ? p.deck : game.demolishCat === 'bridge';
      game.pickAir = !!p.air;   // il mouse è su una strada alzata in curva (elevated.js)
      const what = demolishTarget(p.x, p.y);
      if (!lastTile) game.demolishCat = what;
      else if (what !== game.demolishCat || what === 'bridge' || what === 'tunnel' || what === 'interchange') { prev = p; continue; }
    }
    if (PATHS[game.tool] && PATHS[game.tool].oneway) {
      // il senso unico va nella direzione in cui si trascina; il primo tile si gira al secondo passo
      if (prev) {
        game.pathDir = DIRS.findIndex(D => D.dx === p.x - prev.x && D.dy === p.y - prev.y);
        const pt = game.map[prev.y][prev.x];
        if (paintedNow.has(prev.y * game.size + prev.x) && pt.path === game.tool) pt.dir = game.pathDir;
      } else game.pathDir = rotationDir();
    }
    // un edificio con della merce dentro: prima si chiede se si è sicuri (la merce si perde)
    if (game.tool === 'demolish' && game.demolishCat === 'building') {
      const b = game.map[p.y][p.x].building;
      if (b && goodsInside(b) > 0) {
        const pick = { x: p.x, y: p.y, deck: game.pickDeck };
        painting = false; lastTile = null;
        askDemolish(b, () => {
          game.pickDeck = pick.deck;
          const r2 = useTool('demolish', pick.x, pick.y);
          if (r2.ok) { game.dirty = true; updateHud(); requestDraw(); if (r2.refund) toast(TR('Demolito: ti ridanno {m}', { m: money(r2.refund) }), null, 'ok'); } else if (r2.msg) toast(r2.msg);
        });
        if (changed) { updateHud(); requestDraw(); }
        return;
      }
    }
    // tralicci trascinati: uno ogni ELEC.pylonSpacing tile (non uno per casella)
    const spacing = game.tool === 'pylon' ? ELEC.pylonSpacing : game.tool === 'pole' ? ELEC.poleSpacing : 0;   // tralicci e pali: uno ogni tot tile
    if (spacing && game.lastPylon && Math.hypot(p.x - game.lastPylon.x, p.y - game.lastPylon.y) < spacing) { prev = p; continue; }
    const r = useTool(game.tool, p.x, p.y);
    if (r.ok && spacing) game.lastPylon = { x: p.x, y: p.y };
    if (r.ok && PATHS[game.tool] && PATHS[game.tool].pair) { if (game.pairPending) placePartner(game.pairPending); game.pairPending = { x: p.x, y: p.y }; }   // la fila accanto del viale
    if (r.ok && BUILDINGS[game.tool] && typeof startConstruction === 'function') startConstruction(game.map[p.y][p.x].building);   // cantiere (construction.js)
    if (r.ok && game.tool === 'airport' && typeof onAirportPlaced === 'function') onAirportPlaced(game.map[p.y][p.x].building);
    if (r.ok && game.tool === 'metroDepot' && typeof onMetroDepotPlaced === 'function') onMetroDepotPlaced(game.map[p.y][p.x].building);   // Linea 1, finestra delle linee e strumento Stazione (metro.js)
    if (r.ok && game.tool === 'amusePark' && typeof onAmuseParkPlaced === 'function') onAmuseParkPlaced(game.map[p.y][p.x].building);   // vialetti dietro il cancello e editor del parco (amuse.js)   // finestra degli aerei, come il deposito dei treni
    if (r.ok && BUILDINGS[game.tool] && typeof autoDests === 'function') autoDests(game.map[p.y][p.x].building);   // destinazioni scelte da sole (economy.js)
    if (r.ok) { changed = true; game.dirty = true; paintedNow.add(p.y * game.size + p.x); if (r.refund) toast(TR('Demolito: ti ridanno {m}', { m: money(r.refund) }), null, 'ok'); }
    else if (r.msg) toast(r.msg);
    prev = p;
  }
  lastTile = tile;
  if (changed) { updateHud(); requestDraw(); }
}

canvas.addEventListener('contextmenu', e => e.preventDefault());

let downX = 0, downY = 0, handDown = false, roadDownTile = null, roadDownRaw = null;

// 21/12: durante il caricamento della pagina (script dopo questo ancora da leggere: menu.js, la mappa) mouse e tasti non fanno niente
// (un mousemove mentre la pagina carica dava "menuIsOpen is not defined")
function inputNotReady() { return typeof menuIsOpen !== 'function' || !game.map; }
canvas.addEventListener('mousedown', e => {
  if (inputNotReady()) return;
  closeSubmenu();
  if (e.button === 2 && bridgeStart) { bridgeStart = null; game.bridgePlan = null; requestDraw(); return; }   // annulla il ponte
  if (e.button === 2 && (game.roadDrag || game.roadEnd)) { roadCancel(); return; }   // annulla la strada
  if (e.button === 2 && game.rampStart) { game.rampStart = null; game.cloverPlan = null; game.cloverKey = null; setPlanMsg(null); updateLiftButtons(); requestDraw(); return; }   // annulla l'uscita
  if (e.button === 2 && pipeDown) { pipeDown = null; game.pipePlan = null; requestDraw(); return; }   // annulla il tubo
  if (e.button === 2 && metroDown) { metroDown = null; game.metroPlan = null; requestDraw(); return; }   // annulla la galleria della metro
  if (e.button === 1 || e.button === 2 || (e.button === 0 && game.tool === 'hand')) {
    panning = true; lastX = e.clientX; lastY = e.clientY;
    downX = e.clientX; downY = e.clientY; handDown = e.button === 0;
    canvas.style.cursor = 'grabbing';
  } else if (e.button === 0 && isBridgeTool(game.tool)) {
    // ponte: si preme sulla prima sponda e si trascina fino all'altra (oppure un clic per sponda)
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    bridgeDown = true;
    if (!bridgeStart) bridgeStart = tile;
    game.bridgePlan = planBridge(bridgeStart, tile, game.tool === 'hwBridge' ? 'highway' : 'road');
    requestDraw();
  } else if (e.button === 0 && PATHS[game.tool]) {
    // strade e binari: si preme sul punto di partenza e si trascina (o clic e poi clic sull'arrivo), sempre
    // dritti; si costruisce solo dopo la conferma nella finestrella (roadline.js, richiesta dell'utente del 07/12)
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    if (game.roadEnd) roadCancel();   // finestra aperta e clic altrove: si ricomincia da qui
    else if (game.roadDrag) { game.hover = tile; roadAskShow(tile); return; }   // secondo clic = punto di arrivo
    let tile2 = tile;
    if (roadLiftable(game.tool) && !(tile.deck !== false && openBridgeAt(tile.x, tile.y, game.tool))) tile2 = openBridgeTipNear(tile, game.tool === 'dirt' ? 'road' : game.tool) || tile;   // poco fuori dalla punta del ponte: vale la punta
    game.roadDrag = tile2; game.hover = tile; roadDownTile = tile2; roadDownRaw = tile;
    const ob = tile2.deck !== false && roadLiftable(game.tool) ? openBridgeAt(tile2.x, tile2.y, game.tool) : null;
    if (ob) {   // si riparte dalla punta di un ponte per aria: di base "A terra" = trascinando in avanti scende subito
      // (14/12, l'utente: riprendere un ponte a metà per fare la discesa deve essere più semplice); con ▲ si resta in alto
      game.roadLift = 0; updateLiftButtons();
    }
    setPlanMsg(currentLinePlan());
    requestDraw();
  } else if (e.button === 0 && game.tool === 'pipe') {
    // tubo (09/12, l'utente): un clic = un tile; si preme e si trascina fino all'arrivo e il gioco sceglie la
    // strada tra i due punti (pochi dislivelli e poche curve, riusa i tubi che ci sono già)
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    pipeDown = tile; game.pipePlan = planPipe(tile, null);
    requestDraw();
  } else if (e.button === 0 && game.tool === 'metroTunnel') {
    // galleria della metro (metro.js): come il tubo, un clic = un tratto, trascinando fino all'arrivo
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    metroDown = tile; game.metroPlan = planMetro(tile, null);
    requestDraw();
  } else if (e.button === 0 && (game.tool === 'mwRamp' || game.tool === 'roadCurve')) {
    // uscita / entrata e curva (ramps.js): primo clic = partenza, secondo clic = arrivo (stesso tile = annulla)
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    if (toolLocked(game.tool)) { toast(TR('Bloccato: sbloccalo nei Progressi (P)')); return; }
    const s = game.rampStart, mode = game.tool === 'roadCurve' ? 'curve' : 'ramp';
    if (!s) {
      // con la Curva sulla punta di una strada alzata (ponte che finisce per aria o curva alzata): si resta per aria (elevated.js)
      const st = mode === 'curve' && tile.deck ? { x: tile.x, y: tile.y, air: true } : tile;
      const p0 = planRampTool(st, null, mode);
      if (p0 && p0.bad0) { toast(p0.msg); game.cloverPlan = null; setPlanMsg(null); }   // da qui non si può partire
      else {
        game.rampStart = st; game.cloverPlan = p0; setPlanMsg(p0);
        if (st.air) { const J = skyJointAt(st.x, st.y); game.roadLift = Math.max(1, Math.min(ROADLINE.maxLift, Math.round(J.e - J.ref))); toast(p0.msg); }   // si parte al livello della punta
      }
      updateLiftButtons();
    }
    else if (s.x === tile.x && s.y === tile.y) { game.rampStart = null; game.cloverPlan = null; setPlanMsg(null); updateLiftButtons(); }
    else {
      const plan = planRampTool(s, tile, mode), r = buildRampKit(plan);
      if (r.ok) {
        // curva: si riparte dal pezzo appena messo (una curva dopo l'altra si fanno anelli e cerchi)
        game.rampStart = mode === 'curve' && plan.ix.air && plan.ix.B.air ? { x: plan.ix.B.x, y: plan.ix.B.y, air: true }   // punta nuova per aria
          : mode === 'curve' && plan.newRoad ? { x: plan.newRoad[0], y: plan.newRoad[1] } : null;
        updateLiftButtons();
        game.cloverPlan = game.rampStart ? planRampTool(game.rampStart, null, mode) : null; setPlanMsg(game.cloverPlan);
        updateHud(); toast(mode === 'curve' ? TR('Curva costruita ({m})', { m: money(r.cost) }) : TR('Rampa costruita ({m})', { m: money(r.cost) }));
      }
      else if (r.msg) toast(r.msg);
    }
    game.cloverKey = null;
    requestDraw();
  } else if (e.button === 0 && isTunnelTool(game.tool)) {
    // tunnel: un clic ai piedi della collina; l'anteprima mostra già da dove esce
    const tile = pickTile(e.clientX, e.clientY);
    const plan = tile && planTunnel(tile, rotationDir(), tunnelPath(game.tool));
    if (!plan) return;
    // le bocche del tunnel accanto a una strada in salita: la salita si riprova a collegare dopo (relinkRoads, game.js)
    const hs = plan.ok ? [plan.tiles[0], plan.tiles[plan.tiles.length - 1]] : [];
    const boxes = hs.map(h => [h.x - 4, h.y - 4, h.x + 4, h.y + 4]), before = boxes.map(bx => roadLinkSet(...bx));
    const r = buildBridge(plan);
    if (r.ok) boxes.forEach((bx, i) => relinkRoads(bx, before[i]));
    if (r.ok) { game.dirty = true; updateHud(); toast(TR('Tunnel costruito'), null, 'ok'); }
    else if (r.msg) toast(r.msg);
    game.bridgePlan = planTunnel(tile, rotationDir(), tunnelPath(game.tool));
    requestDraw();
  } else if (e.button === 0) {
    painting = true;
    paintedNow.clear(); game.pairPending = null;
    // strade: si trasformano quelle esistenti solo se la passata parte da una strada (es. strada -> autostrada)
    const t0 = pickTile(e.clientX, e.clientY);
    game.convertRoads = !!(t0 && PATHS[game.tool] && netOf(pathAt(t0.x, t0.y)) === 'road' && PATHS[game.tool].net === 'road');
    lastTile = null;
    game.levelTarget = null; // Livella: la quota la decide il primo tile
    startTerrainStroke();     // ogni passata = un passo da annullare con Ctrl+Z
    game.lastPylon = null;
    const tile = pickTile(e.clientX, e.clientY);
    if (tile) paintTo(tile);
  }
});

addEventListener('mouseup', e => {
  if (inputNotReady()) return;
  // con la Mano, un clic (senza trascinare) su un edificio apre il suo pannello
  if (handDown && Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) < 5 && !menuIsOpen()) {
    const t = pickTile(e.clientX, e.clientY);
    const b = t && game.map[t.y][t.x].building;
    if (b) { if (!(typeof busLineClick === 'function' && busLineClick(b)) && !(typeof metroLineClick === 'function' && metroLineClick(b))) openBuildingPanel(b); }   // con le linee dei bus aperte: aggiunge/toglie la fermata
    else if (typeof cableClick === 'function' && cableClick(t)) { /* carico del cavo sotto la strada (powergrid.js) */ }
    else if (panelIsOpen()) closePanel();
  }
  handDown = false;
  if (game.roadDrag && !game.roadEnd && roadDownTile) {   // strada: trascinata = si chiede la conferma; un clic = si aspetta il punto di arrivo
    const h = pickTile(e.clientX, e.clientY) || game.hover, s = roadDownRaw || roadDownTile;
    roadDownTile = null; roadDownRaw = null;
    if (h && (h.x !== s.x || h.y !== s.y)) { game.hover = h; roadAskShow(h); }
    else if (game.roadDrag.deck && openBridgeAt(game.roadDrag.x, game.roadDrag.y, game.tool)) toast(TR('Dalla punta del ponte: trascina avanti e il ponte scende fino a terra; con ▲ resta in alto; trascina di lato per girare'));
    else if (!game.roadHint) { game.roadHint = true; toast(TR('Ora sposta il mouse e clicca dove finisce la strada (clic sullo stesso punto = un tile solo)')); }
  }
  if (metroDown) {   // galleria della metro: si scava quella dell'anteprima
    const end = pickTile(e.clientX, e.clientY) || game.hover;
    const plan = planMetro(metroDown, end && (end.x !== metroDown.x || end.y !== metroDown.y) ? end : null);
    metroDown = null;
    const r = layMetro(plan);
    if (r.ok) { updateHud(); toast(r.n === 1 ? TR('Galleria scavata: 1 tratto ({m})', { m: money(r.cost) }) : TR('Galleria scavata: {n} tratti ({m})', { n: r.n, m: money(r.cost) }), null, 'ok'); }
    else if (r.msg) toast(r.msg);
    game.metroPlan = game.hover ? planMetro(game.hover, null) : null;
    requestDraw();
  }
  if (pipeDown) {   // tubo: si costruisce quello dell'anteprima
    const end = pickTile(e.clientX, e.clientY) || game.hover;
    const plan = planPipe(pipeDown, end && (end.x !== pipeDown.x || end.y !== pipeDown.y) ? end : null);
    pipeDown = null;
    const r = layPipes(plan);
    if (r.ok) { updateHud(); toast(r.n === 1 ? TR('Tubo posato: 1 tratto ({m})', { m: money(r.cost) }) : TR('Tubo posato: {n} tratti ({m})', { n: r.n, m: money(r.cost) }), null, 'ok'); }
    else if (r.msg) toast(r.msg);
    game.pipePlan = game.hover ? planPipe(game.hover, null) : null;
    requestDraw();
  }
  if (bridgeStart && bridgeDown) {
    bridgeDown = false;
    const plan = game.bridgePlan;
    if (plan && plan.tiles.length > 1) {   // c'è anche l'altra sponda: si costruisce (o si spiega perché no)
      const r = buildBridge(plan);
      if (r.ok) { game.dirty = true; updateHud(); } else if (r.msg) toast(r.msg);
      bridgeStart = null; game.bridgePlan = null;
    } else toast(TR("Ora clicca sull'altra sponda (tasto destro per annullare)"));
    requestDraw();
  }
  if (game.pairPending) { const r = placePartner(game.pairPending); game.pairPending = null; if (r && !r.ok && r.msg) toast(r.msg); updateHud(); requestDraw(); }
  panning = false; painting = false; lastTile = null;
  game.convertRoads = undefined; game.pickDeck = undefined; game.pickAir = false;
  canvas.style.cursor = game.tool === 'hand' ? 'grab' : 'crosshair';
});

let mouseX = 0, mouseY = 0, pipeDown = null, metroDown = null;
addEventListener('mousemove', e => {
  mouseX = e.clientX; mouseY = e.clientY;
  if (inputNotReady() || menuIsOpen()) return;
  if (panning) {
    cam.x += e.clientX - lastX; cam.y += e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
  }
  game.hover = pickTile(e.clientX, e.clientY);
  if (painting && game.hover) paintTo(game.hover);
  if (bridgeStart && game.hover) game.bridgePlan = planBridge(bridgeStart, game.hover, game.tool === 'hwBridge' ? 'highway' : 'road');
  if (game.tool === 'metroTunnel') game.metroPlan = metroDown ? planMetro(metroDown, game.hover && (game.hover.x !== metroDown.x || game.hover.y !== metroDown.y) ? game.hover : null) : game.hover ? planMetro(game.hover, null) : null;
  if (game.tool === 'pipe') game.pipePlan = pipeDown ? planPipe(pipeDown, game.hover && (game.hover.x !== pipeDown.x || game.hover.y !== pipeDown.y) ? game.hover : null) : game.hover ? planPipe(game.hover, null) : null;
  if (isTunnelTool(game.tool)) game.bridgePlan = game.hover ? planTunnel(game.hover, rotationDir(), tunnelPath(game.tool)) : null;
  if ((game.tool === 'mwRamp' || game.tool === 'roadCurve') && game.rampStart) { const h = game.hover, k = h ? h.x + ',' + h.y + ',' + game.curveDir + ',' + (game.rampStart.air ? game.roadLift : '') : ''; if (k !== game.cloverKey) { game.cloverKey = k; game.cloverPlan = planRampTool(game.rampStart, h, game.tool === 'roadCurve' ? 'curve' : 'ramp'); setPlanMsg(game.cloverPlan); } }
  if (bridgeStart) setPlanMsg(game.bridgePlan);
  if (game.roadDrag && !game.roadEnd) setPlanMsg(currentLinePlan());
  updateInfo();
  requestDraw();
});

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (inputNotReady()) return;
  zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1 : -1);
  game.hover = pickTile(e.clientX, e.clientY);
  requestDraw();
}, { passive: false });

// (Esc apre il menu: vedi menu.js. Nuova mappa e caricamento sono nel menu.)
// Movimento con WASD/frecce: si tiene conto dei tasti premuti in questo momento e la mappa
// scorre in modo continuo a ogni fotogramma (anche in diagonale, es. W + A insieme)
// (i tasti si scelgono nelle Opzioni: keyOf / actionOfKey / panDir in settings.js)
const PAN_SPEED = 900; // pixel dello schermo al secondo
const keysHeld = new Set();

// ---------- Conferma prima di demolire un edificio con della merce ----------
function goodsInside(b) { return sumOf(b.store || {}) + sumOf(b.input || {}); }
let confirmYes = null;
function confirmIsOpen() { return !document.getElementById('confirm').hidden; }
function closeConfirm() { document.getElementById('confirm').hidden = true; confirmYes = null; }
function askDemolish(b, yes) {
  const box = document.getElementById('confirm');
  document.getElementById('confirm-title').textContent = TR('Demolire {b}?', { b: buildingName(b) });
  const list = document.getElementById('confirm-goods');
  list.textContent = '';
  const all = {};
  for (const m of [b.store || {}, b.input || {}]) for (const [g, q] of Object.entries(m)) if (q > 0) all[g] = (all[g] || 0) + q;
  for (const [g, q] of Object.entries(all)) {
    const row = document.createElement('span');
    row.className = 'cgood';
    const img = document.createElement('img');
    img.src = GOOD_ICONS[g]; img.alt = GOODS[g].name;
    row.append(img, document.createTextNode(GOODS[g].name + ' ' + Math.floor(q)));
    list.appendChild(row);
  }
  document.getElementById('confirm-text').textContent = TR('Dentro ci sono {n} unità di merce: se lo demolisci le perdi.', { n: Math.floor(goodsInside(b)) });
  confirmYes = yes;
  box.hidden = false;
  document.getElementById('confirm-yes').focus();
}
document.getElementById('confirm-yes').addEventListener('click', () => { const f = confirmYes; closeConfirm(); if (f) f(); });
document.getElementById('confirm-no').addEventListener('click', closeConfirm);
document.getElementById('confirm').addEventListener('mousedown', e => { if (e.target.id === 'confirm') closeConfirm(); });
addEventListener('keydown', e => {   // con la domanda aperta: Invio = sì, Esc = no, il resto è fermo
  if (!confirmIsOpen()) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') closeConfirm();
  else if (e.key === 'Enter') document.getElementById('confirm-yes').click();
}, true);

// ---------- Velocità del gioco: pausa, normale, veloce, super rapido ----------
const SPEED_NAMES = { 0: 'Pausa (Spazio)', 1: 'Normale', 2: 'Veloce', 5: 'Super rapido' };
function setSpeed(n) {
  game.speed = n;
  refreshSpeed();
}
function refreshSpeed() {
  for (const b of document.querySelectorAll('#speed-btns button')) {
    b.classList.toggle('active', +b.dataset.speed === (game.speed ?? 1));
    b.title = TR(SPEED_NAMES[b.dataset.speed]);
  }
}
for (const b of document.querySelectorAll('#speed-btns button')) b.addEventListener('click', () => { setSpeed(+b.dataset.speed); b.blur(); });
let speedBeforePause = 1;
function togglePause() {
  if ((game.speed ?? 1) === 0) setSpeed(speedBeforePause || 1);
  else { speedBeforePause = game.speed ?? 1; setSpeed(0); }
  toast(game.speed === 0 ? TR('Gioco in pausa (Spazio per riprendere)') : TR('Il gioco riprende'));
}

addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;   // si sta scrivendo un nome
  if (inputNotReady() || menuIsOpen()) return; // con il menu aperto la tastiera non comanda il gioco
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z' && game.started) {   // annulla l'ultima modifica del terreno
    e.preventDefault();
    if (undoTerrain()) { game.dirty = true; updateHud(); requestDraw(); toast(TR('Terreno com\'era prima (Ctrl+Z)')); }
    else toast(TR('Niente da annullare: Ctrl+Z annulla solo le modifiche del terreno'));
    return;
  }
  if (!e.repeat && game.started && cheatTyped(k)) return;   // "makemoney" scritto in partita: sblocca tutto (per le prove)
  const act = actionOfKey(k);
  if (!e.repeat && act === 'manual') { toggleManual(); return; }
  if (!e.repeat && act === 'progress') { toggleProgress(); return; }
  if (!e.repeat && act === 'stats') { toggleStats(); return; }
  if (!e.repeat && act === 'orders') { toggleOrders(); return; }
  if (!e.repeat && act === 'goals') { toggleGoals(); return; }
  if (!e.repeat && act === 'laws') { toggleLaws(); return; }
  if (!e.repeat && act === 'underground') { toggleUnderground(); return; }
  if (!e.repeat && act === 'traffic') { toggleTrafficView(); return; }
  if (!e.repeat && act === 'pause' && game.started) { e.preventDefault(); togglePause(); return; }   // pausa
  if (manualIsOpen() || progressIsOpen() || statsIsOpen() || ordersIsOpen() || goalsIsOpen() || lawsIsOpen() || (typeof depotIsOpen === 'function' && depotIsOpen()) || (typeof airWinOpen === 'function' && airWinOpen())) return;   // con manuale o progressi aperti il resto è fermo
  if (panDir(k)) { keysHeld.add(k); e.preventDefault(); return; }
  if (e.repeat) return;
  if (selectGroupByKey(e.key)) { /* strumento scelto */ }
  else if (act === 'rotate') { if (game.tool === 'mwRamp' || game.tool === 'roadCurve') cycleCurveDir(); else rotateTool(); }
  else if (act === 'look') cycleLook();
  else if (act === 'liftUp') changeRoadLift(1);     // strada alzata (roadline.js)
  else if (act === 'liftDown') changeRoadLift(-1);
});
addEventListener('keyup', e => keysHeld.delete(e.key.toLowerCase()));
addEventListener('blur', () => keysHeld.clear()); // la finestra perde il fuoco: niente tasti "incollati"

function panWithKeys(dt) {
  if (!keysHeld.size || menuIsOpen()) return;
  let dx = 0, dy = 0;
  for (const k of keysHeld) { const d = panDir(k); if (d) { dx += d[0]; dy += d[1]; } }
  if (!dx && !dy) return;
  const len = Math.hypot(dx, dy); // in diagonale stessa velocità
  cam.x += dx / len * PAN_SPEED * dt;
  cam.y += dy / len * PAN_SPEED * dt;
  clampCamera();
  if (game.hover) { game.hover = pickTile(mouseX, mouseY); updateInfo(); }
  requestDraw();
}
