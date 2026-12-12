// Prova degli svincoli fatti a mano (ramps.js) e della strada alzata (roadline.js): due autostrade a carreggiate che si
// incrociano, 4 anelli di grandezze diverse, uscita verso l'altra autostrada, uscita su un prato, entrata da una
// strada; percorsi che passano dalle rampe, auto vere, salva/carica, demolizione; strada alzata sopra l'acqua.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/rampkit-test.js [cartella]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/rampkit';
const VW = +(process.env.W || 1400), VH = +(process.env.H || 900);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.money = 1e7;
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; WATER.required = false;
    for (let y = 4; y < 124; y++) for (let x = 4; x < 124; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = (x * 7 + y * 3) % 11 === 0 ? T.FOREST : T.GRASS; t.elev = 1; t.bridge = null; t.main = false;
    }
    for (const b of [...game.buildings.values()]) if (b.ax > 2 && b.ax < 124 && b.ay > 2 && b.ay < 124) game.buildings.delete(b.id);
    for (const b of [...game.bridges.values()]) game.bridges.delete(b.id);
    rebuildBridgeIndex();
    vehicles.length = 0; peds.length = 0; game.trains = [];
    game.terrVer = (game.terrVer || 0) + 1;
    game.tool = 'motorway';
    buildRoadLine(planRoadLine('motorway', { x: 6, y: 45 }, { x: 100, y: 45 }));
    buildRoadLine(planRoadLine('motorway', { x: 45, y: 6 }, { x: 45, y: 100 }));
    const out = { plans: {} };
    const P = (name, plan) => { out.plans[name] = plan ? { ok: plan.ok, msg: plan.msg, cost: plan.cost, bad: plan.bad && plan.bad.length, s: plan.ix && plan.ix.s } : null; return plan; };
    // anelli nei 4 angoli: 3x3, 5x5, 7x7, 9x9
    const L = [['se', 50, 50, 3], ['sw', 40, 50, 5], ['nw', 40, 40, 7], ['ne', 50, 40, 9]];
    for (const [n, x, y, s] of L) { const p = P('anello-' + n + '-' + s, planLoop({ x, y }, s)); out.plans['anello-' + n + '-' + s].built = buildRampKit(p).ok; }
    // uscita da un'autostrada all'altra (svolta a destra lontana): riga 45 verso +x -> colonna 45 verso +y
    let p = P('uscita-mw-mw', planRampTool({ x: 20, y: 45 }, { x: 45, y: 66 })); out.plans['uscita-mw-mw'].built = buildRampKit(p).ok;
    // uscita dalla riga 44 (verso -x) su un prato a nord, poi entrata da un prato nella stessa riga più avanti
    p = P('uscita-prato', planRampTool({ x: 92, y: 44 }, { x: 82, y: 30 })); out.plans['uscita-prato'].built = buildRampKit(p).ok;
    p = P('entrata-prato', planRampTool({ x: 74, y: 30 }, { x: 66, y: 44 })); out.plans['entrata-prato'].built = buildRampKit(p).ok;
    // strada che collega le due estremità
    buildRoadLine(planRoadLine('road', { x: 82, y: 30 }, { x: 74, y: 30 }));
    out.bad = P('nessuna-autostrada', planRampTool({ x: 70, y: 70 }, { x: 80, y: 80 }));
    const lanes = { Ae: [[10, 45], [98, 45]], Aw: [[98, 44], [10, 44]], Bs: [[45, 10], [45, 98]], Bn: [[46, 98], [46, 10]] };
    out.turns = {};
    const via = (a, b) => { const r = findRoute([a], [b]); if (!r) return false; const pts = routePoints(r, false); let j = 0; for (let i = 1; i < pts.length; i++) j = Math.max(j, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { ramp: r.filter(t => t[2] >= 2).length, len: r.length, jump: +j.toFixed(2) }; };
    for (const [a, b] of [['Ae', 'Bn'], ['Bs', 'Ae'], ['Aw', 'Bs'], ['Bn', 'Aw'], ['Ae', 'Bs']]) out.turns[a + '>' + b] = via(lanes[a][0], lanes[b][1]);
    out.turns['Aw>prato>Aw'] = { toRoad: via([98, 44], [78, 30]), back: via([78, 30], [10, 44]) };
    window.__lanes = lanes;
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await page.evaluate(() => {
    const L = window.__lanes; window.__spawned = 0; window.__arrived = 0;
    const pairs = [['Ae', 'Bn'], ['Bs', 'Ae'], ['Aw', 'Bs'], ['Bn', 'Aw'], ['Ae', 'Bs']];
    window.__go = () => {
      for (const [a, b] of pairs) {
        const route = findRoute([L[a][0]], [L[b][1]]); if (!route) continue;
        window.__spawned++;
        spawnVehicle({ kind: Math.random() < 0.2 ? 'van' : 'car', tiles: route, pts: routePoints(route, false), speed: CAR_SPEED, color: CAR_COLORS[window.__spawned % CAR_COLORS.length], arrive() { window.__arrived++; } });
      }
      for (const [a, b] of [[[98, 44], [78, 30]], [[78, 30], [10, 44]]]) {
        const route = findRoute([a], [b]); if (!route) continue; window.__spawned++;
        spawnVehicle({ kind: 'car', tiles: route, pts: routePoints(route, false), speed: CAR_SPEED, color: CAR_COLORS[window.__spawned % CAR_COLORS.length], arrive() { window.__arrived++; } });
      }
    };
  });
  const shot = async (name, cx, cy, z, ui) => {
    await page.evaluate(([cx, cy, z, ui]) => {
      cam.zi = ZOOMS.indexOf(z); const zz = zoomLevel();
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * zz; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - STEP) * zz;
      let st = document.getElementById('__hideui'); if (!st) { st = Object.assign(document.createElement('style'), { id: '__hideui' }); document.head.appendChild(st); }
      st.textContent = ui ? '' : 'body > *:not(canvas){display:none!important}';
      drawFrame();
    }, [cx, cy, z, ui]);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
  };
  const tick = async secs => page.evaluate(s => { for (let i = 0; i < s * 10; i++) simUpdate(0.1); }, secs);
  for (let k = 0; k < 6; k++) { await page.evaluate(() => window.__go()); await tick(2.5); }
  await tick(3);
  await shot('1-tutto', 58, 45, 1);
  for (const [n, x, y] of [['2-anello-se-3x3', 48, 48], ['3-anello-sw-5x5', 41, 49], ['4-anello-nw-7x7', 40, 40], ['5-anello-ne-9x9', 50, 39]]) await shot(n, x, y, 3);
  await shot('6-uscita-curva', 35, 56, 2);
  await shot('7-uscita-prato', 80, 38, 3);
  await shot('8-uscita-da-vicino', 89, 41, 4);
  await tick(70);
  const after = await page.evaluate(() => ({ spawned: window.__spawned, arrived: window.__arrived, left: vehicles.length, stuck: vehicles.filter(v => (v.waited || 0) > 10).length }));
  console.log('auto', JSON.stringify(after));
  // anteprima con lo strumento in mano (uscita a metà: primo clic fatto)
  await page.evaluate(() => { setTool('mwRamp'); game.rampStart = { x: 98, y: 45 }; game.hover = { x: 110, y: 60 }; game.cloverPlan = planRampTool(game.rampStart, game.hover); });
  await shot('9-anteprima-uscita', 104, 52, 2, true);
  await page.evaluate(() => { setTool('mwRamp'); game.rampStart = null; game.hover = { x: 50, y: 52 }; game.cloverPlan = planLoop(game.hover, 6); });   // (lo strumento Anello non c'è più: resta la funzione per i salvataggi)
  await shot('10-anteprima-anello', 49, 50, 2, true);
  // strada alzata: acqua e una strada sotto
  const lift = await page.evaluate(() => {
    for (let y = 70; y < 90; y++) for (let x = 26; x < 31; x++) { setElevation(x, y, 0); }
    buildRoadLine(planRoadLine('road', { x: 36, y: 68 }, { x: 36, y: 90 }));
    setTool('road'); game.roadLift = 3;
    // (12/12) il ponte finisce per aria; la discesa si fa ripartendo dalla punta con "A terra"
    const p = planRoadLine('road', { x: 14, y: 78 }, { x: 38, y: 78 });
    const r = buildRoadLine(p);
    game.roadLift = 0; buildRoadLine(planRoadLine('road', { x: 38, y: 78 }, { x: 42, y: 78 }));
    game.roadLift = 2; setTool('avenue');
    const p2 = planRoadLine('avenue', { x: 14, y: 84 }, { x: 39, y: 84 });
    const r2 = buildRoadLine(p2);
    game.roadLift = 0; buildRoadLine(planRoadLine('avenue', { x: 39, y: 84 }, { x: 42, y: 84 }));
    const routeOver = findRoute([[14, 78]], [[42, 78]]);
    return { road: { ok: p.ok, msg: p.msg, cost: p.cost, built: r.ok, bridges: p.bridges.length }, avenue: { ok: p2.ok, msg: p2.msg, built: r2.ok, bridges: p2.bridges.length }, routeOver: routeOver ? routeOver.filter(t => t[2] === 1).length : -1 };
  });
  console.log('strada alzata', JSON.stringify(lift));
  await shot('11-strada-alzata', 28, 81, 2);
  await page.evaluate(() => { setTool('road'); game.roadLift = 2; game.roadDrag = { x: 14, y: 72 }; game.hover = { x: 44, y: 72 }; });
  await shot('12-strada-alzata-anteprima', 28, 74, 2, true);
  await page.evaluate(() => { game.roadDrag = null; game.roadLift = 0; });
  // salva, carica, demolisci un anello
  const sl = await page.evaluate(() => {
    saveGame('prova rampe', true); const sid = game.saveId;
    const out = {};
    try { newGame(9, 128); loadGame(sid); game.started = true; menuOpen = false; } catch (e) { out.loadErr = String(e); }
    out.loaded = game.interchanges.map(o => o.type);
    const r = findRoute([[10, 45]], [[46, 10]]); out.routeAfterLoad = r ? r.filter(t => t[2] >= 2).length : -1;
    const r2 = findRoute([[98, 44]], [[78, 30]]); out.exitAfterLoad = r2 ? r2.filter(t => t[2] >= 2).length : -1;
    const land = [...RAMP.draw.keys()].map(k => [k % game.size, (k / game.size) | 0]).find(([x, y]) => !game.map[y][x].path && interchangeAt(x, y) && interchangeAt(x, y).type === 'loop');
    game.pickDeck = undefined;
    const d = useTool('demolish', ...land); out.demolish = { ok: d.ok, refund: d.refund, left: game.interchanges.length };
    out.roadEndChange = checkTool('avenue', 82, 30);
    return out;
  });
  console.log('salva/carica/demolisci', JSON.stringify(sl));
  console.log(errs.length ? 'ERRORI ' + errs.slice(0, 5).join(' | ') : 'nessun errore');
  await browser.close();
})();
