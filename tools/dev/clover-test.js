// Prova dello svincolo a quadrifoglio (interchange.js): due autostrade a carreggiate che si incrociano, svincolo
// con un clic, le 8 svolte (percorso che passa dalle rampe, punti senza salti), auto che girano davvero,
// salvataggio e caricamento, demolizione, foto.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/clover-test.js [cartella] (ZOOM=3, SEED=12345)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/clover-game';
const VW = +(process.env.W || 1400), VH = +(process.env.H || 900);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const res = await page.evaluate((seed) => {
    newGame(seed, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.money = 1e7;
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; WATER.required = false;
    for (let y = 4; y < 92; y++) for (let x = 4; x < 92; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = (x * 7 + y * 3) % 11 === 0 ? T.FOREST : T.GRASS; t.elev = 1; t.bridge = null; t.main = false;
    }
    for (const b of [...game.buildings.values()]) if (b.ax > 0 && b.ax < 96 && b.ay > 0 && b.ay < 96) game.buildings.delete(b.id);
    for (const b of [...game.bridges.values()]) if (b.x0 > 2 && b.x0 < 94 && b.y0 > 2 && b.y0 < 94) game.bridges.delete(b.id);
    vehicles.length = 0; peds.length = 0; game.trains = [];
    game.terrVer = (game.terrVer || 0) + 1;
    game.tool = 'motorway';
    buildRoadLine(planRoadLine('motorway', { x: 6, y: 45 }, { x: 89, y: 45 }));
    buildRoadLine(planRoadLine('motorway', { x: 45, y: 6 }, { x: 45, y: 89 }));
    const out = {};
    out.bad = planClover({ x: 20, y: 20 });   // lontano dall'incrocio: messaggio
    const plan = planClover({ x: 45, y: 44 });
    out.plan = { ok: plan.ok, msg: plan.msg, cost: plan.cost, land: plan.land && plan.land.length, bad: plan.bad && plan.bad.length, c: plan.ix && [plan.ix.cu, plan.ix.cv] };
    const money0 = game.money, r = buildClover(plan);
    out.built = r.ok; out.paid = money0 - game.money;
    // le 8 svolte: da ogni carreggiata lontana a ogni carreggiata dell'altra autostrada
    const lanes = { Ae: [[10, 45], [85, 45]], Aw: [[85, 44], [10, 44]], Bs: [[45, 10], [45, 85]], Bn: [[46, 85], [46, 10]] };   // [partenza, arrivo]
    out.turns = [];
    for (const a of ['Ae', 'Aw', 'Bs', 'Bn']) for (const b of ['Ae', 'Aw', 'Bs', 'Bn']) {
      if (a[0] === b[0]) continue;
      const route = findRoute([lanes[a][0]], [lanes[b][1]]);
      if (!route) { out.turns.push({ a, b, route: false }); continue; }
      const pts = routePoints(route, false);
      let jump = 0; for (let i = 1; i < pts.length; i++) jump = Math.max(jump, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      out.turns.push({ a, b, ramp: route.filter(t => t[2] >= 2).length, len: route.length, jump: +jump.toFixed(3) });
    }
    // regole: sotto le rampe non si costruisce, l'autostrada non si cambia
    const land = [...RAMP.draw.keys()].map(k => [k % game.size, (k / game.size) | 0]).find(([x, y]) => !game.map[y][x].path); window.__land = land;
    out.noHouse = checkTool('house', ...land); out.noConvert = checkTool('road', 51, 45);
    out.demolishMw = checkTool('demolish', 51, 45);
    window.__lanes = lanes;
    return out;
  }, +(process.env.SEED || 12345));
  console.log(JSON.stringify(res, null, 1));

  // auto su tutte le svolte, si fa andare la simulazione e si fotografa
  await page.evaluate(() => {
    const L = window.__lanes; window.__spawned = 0; window.__arrived = 0;
    const go = () => {
      for (const a of ['Ae', 'Aw', 'Bs', 'Bn']) for (const b of ['Ae', 'Aw', 'Bs', 'Bn']) {
        if (a[0] === b[0]) continue;
        const route = findRoute([L[a][0]], [L[b][1]]); if (!route) continue;
        window.__spawned++;
        spawnVehicle({ kind: Math.random() < 0.2 ? 'van' : 'car', tiles: route, pts: routePoints(route, false), speed: CAR_SPEED, color: CAR_COLORS[window.__spawned % CAR_COLORS.length], arrive() { window.__arrived++; } });
      }
    };
    window.__go = go;
  });
  const shot = async (name, cx, cy, z) => {
    await page.evaluate(([cx, cy, z]) => {
      cam.zi = ZOOMS.indexOf(z); const zz = zoomLevel();
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * zz; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - STEP) * zz;
      const st = document.getElementById('__hideui') || Object.assign(document.createElement('style'), { id: '__hideui', textContent: 'body > *:not(canvas){display:none!important}' }); document.head.appendChild(st);
      drawFrame();
    }, [cx, cy, z]);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
  };
  const tick = async secs => page.evaluate(s => { for (let i = 0; i < s * 10; i++) simUpdate(0.1); }, secs);
  await shot('0-vuoto', 46, 45, 1);
  for (let k = 0; k < 6; k++) { await page.evaluate(() => window.__go()); await tick(2.5); }
  await tick(4);
  await shot('1-svincolo', 46, 45, 1);
  await shot('2-centro', 46, 45, 2);
  for (const [n, x, y] of [['3-anello-se', 51, 50], ['4-anello-sw', 41, 50], ['5-anello-nw', 41, 40], ['6-anello-ne', 51, 40]]) await shot(n, x, y, 3);
  await shot('7-uscita', 30, 47, 3);
  await shot('8-curva-esterna', 38, 58, 3);
  await shot('9-da-vicino', 50, 48, 4);
  await tick(60);
  const after = await page.evaluate(() => ({ spawned: window.__spawned, arrived: window.__arrived, left: vehicles.length, stuck: vehicles.filter(v => (v.waited || 0) > 10).length }));
  console.log('auto', JSON.stringify(after));
  // salvataggio e caricamento, poi demolizione
  const sl = await page.evaluate(() => {
    const d = serializeGame();
    saveGame('prova svincolo', true); const sid = game.saveId;
    const out = { saved: d.interchanges };
    try { newGame(9, 128); loadGame(sid); game.started = true; menuOpen = false; } catch (e) { out.loadErr = String(e); }
    out.loaded = game.interchanges.length;
    const route = findRoute([[10, 45]], [[46, 10]]);
    out.routeAfterLoad = route ? route.filter(t => t[2] >= 2).length : -1;
    out.rampTiles = game.map.flat().filter(t => t.ramp).length;
    game.pickDeck = undefined;
    const r = useTool('demolish', ...window.__land);
    out.demolish = { ok: r.ok, refund: r.refund, left: game.interchanges.length, rampTiles: game.map.flat().filter(t => t.ramp).length };
    const route2 = findRoute([[10, 45]], [[46, 10]]);
    out.routeAfterDemolish = route2 ? route2.filter(t => t[2] >= 2).length : null;
    return out;
  });
  console.log('salva/carica/demolisci', JSON.stringify(sl));
  console.log(errs.length ? 'ERRORI ' + errs.slice(0, 5).join(' | ') : 'nessun errore');
  await browser.close();
})();
