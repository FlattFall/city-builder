// Prova dei palazzi con bottega (shops.js) e della barra nuova (Industrie con le sezioni, Servizi pubblici).
// Foto in /home/claude/shots/ (o nella cartella data): barra-industrie.png, barra-servizi.png, pannello-bottega.png, via-botteghe.png
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/shops-test.js [cartella]
const path = require('path');
const { chromium } = require('playwright');
const DIR = process.argv[2] || '/home/claude/shots';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.click('#m-new'); await page.click('#m-size-128');
  await page.waitForFunction(() => game.started);
  await page.evaluate(() => { game.unlocked = null; refreshLocks(); });   // tutto sbloccato per provare la barra
  let ok = true;
  const check = (c, m) => { console.log((c ? 'OK   ' : 'FALLITO ') + m); if (!c) ok = false; };
  // ---- barra ----
  await page.keyboard.press('5');
  const ind = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#submenu .subtab')].map(t => t.textContent), tool: game.tool, active: document.getElementById('group-factories').classList.contains('active') }));
  check(ind.tabs.join(',') === 'Agroalimentare,Pesca,Legno,Tessile,Industria,Petrolio' && ind.tool === 'farm' && ind.active, 'tasto 5: Industrie con le 6 sezioni, fattoria in mano: ' + ind.tabs.join(','));
  await page.click('#submenu .subtab[data-section="wood"]');
  await page.screenshot({ path: DIR + '/barra-industrie.png', clip: { x: 0, y: 380, width: 1280, height: 420 } });
  const wood = await page.evaluate(() => [...document.querySelectorAll('#submenu .sub')].map(b => b.dataset.tool).join(','));
  check(/forestry,sawmill/.test(wood), 'scheda Legno: ' + wood);
  await page.click('#submenu .sub[data-tool="forestry"]');
  check(await page.evaluate(() => game.tool === 'forestry' && document.getElementById('group-factories').classList.contains('active')), 'strumento della sezione Legno scelto, Industrie acceso');
  await page.keyboard.press('5');
  check(await page.evaluate(() => document.querySelector('#submenu .subtab.active').dataset.section === 'wood'), 'Industrie si riapre sull\'ultima sezione (Legno)');
  await page.keyboard.press('Escape');
  await page.keyboard.press('4');
  const svc = await page.evaluate(() => [...document.querySelectorAll('#submenu .sub')].map(b => b.dataset.tool).join(','));
  check(/hospital/.test(svc) && /fireStation/.test(svc) && /park/.test(svc) && /school/.test(svc), 'tasto 4: Servizi pubblici: ' + svc);
  const pubTabs = await page.evaluate(() => [...document.querySelectorAll('#submenu .subtab')].map(t => t.dataset.section).join(','));
  check(pubTabs === 'services,water,energy,justice,civic,tourism,leisure,waste', 'Servizi pubblici con le schede: ' + pubTabs);
  await page.screenshot({ path: DIR + '/barra-servizi.png', clip: { x: 0, y: 380, width: 1280, height: 420 } });
  for (const [sec, tool] of [['water', 'sewage'], ['energy', 'substation']]) {
    await page.click(`#submenu .subtab[data-section="${sec}"]`);
    await page.screenshot({ path: DIR + `/barra-${sec}.png`, clip: { x: 0, y: 380, width: 1280, height: 420 } });
    const has = await page.evaluate(t => !!document.querySelector(`#submenu .sub[data-tool="${t}"]`), tool);
    check(has, `scheda ${sec}: c'è ${tool}`);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('3');
  const city = await page.evaluate(() => [...document.querySelectorAll('#submenu .sub')].map(b => b.dataset.tool).join(','));
  check(/shopHouse/.test(city) && /shopCorner/.test(city), 'tasto 3: Città con i palazzi con bottega: ' + city);
  await page.keyboard.press('Escape');
  // ---- palazzi con bottega: lavoro, ingredienti dal supermercato, pasti, tasse, felicità ----
  const r = await page.evaluate(() => {
    ACCIDENT.maxChance = 0; WATER.required = false; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    game.money = 1e7;
    const x0 = 40, y0 = 40;
    for (let y = y0 - 2; y < y0 + 14; y++) for (let x = x0 - 2; x < x0 + 22; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.bridge) continue;
      if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    for (let x = x0; x < x0 + 20; x++) useTool('road', x, y0 + 4);
    for (let y = y0; y < y0 + 12; y++) useTool('road', x0 + 10, y);
    game.rotation = 0;
    const acts = [];
    for (let i = 0; i < 5; i++) { game.lookNext.shopHouse = i; useTool('shopHouse', x0 + i, y0 + 3); acts.push(game.map[y0 + 3][x0 + i].building); }
    game.lookNext.shopCorner = 4; useTool('shopCorner', x0 + 6, y0 + 2);
    const corner = game.map[y0 + 2][x0 + 6].building;
    useTool('supermarket', x0 + 12, y0 + 5);
    const sm = game.map[y0 + 5][x0 + 12].building;
    for (let i = 0; i < 6; i++) useTool('house', x0 + i, y0 + 5);
    for (const g of ['milk', 'biscuits', 'flour', 'cheese', 'carrot', 'pasta', 'freshMeat', 'bread', 'sauce']) sm.store[g] = 400;
    for (const b of game.buildings.values()) if (isHome(b)) { b.residents = houseCap(b); }
    recount();
    for (let i = 0; i < 900; i++) { simUpdate(0.1); for (const b of game.buildings.values()) if (isHome(b)) b.residents = houseCap(b); }
    const hh = [0, 1, 2, 3, 4, 5].map(i => game.map[y0 + 5][x0 + i].building).find(b => b && b.happyWhy);   // la mappa è a caso: qualche casa può mancare
    const happy = hh && hh.happyWhy;
    return {
      names: acts.map(b => shopAct(b)), cornerAct: shopAct(corner), caps: [houseCap(acts[0]), houseCap(corner)],
      workers: acts.map(b => (b.workers || 0) + '/' + jobsOf(b)), cornerWorkers: (corner.workers || 0) + '/' + jobsOf(corner),
      meals: acts.map(b => b.meals || 0), cornerMeals: corner.meals || 0, taxes: acts.reduce((s, b) => s + (b.taxes || 0), 0) + (corner.taxes || 0),
      smLeft: sumOf(sm.store), happy: happy ? happy.locali : null, status: buildingStatus(acts[0]), x0, y0, cornerId: corner.id,
    };
  });
  check(r.names.join(',') === 'bar,pizzeria,bakery,grocery,restaurant' && r.cornerAct === 'restaurant', 'attività scelte prima (tasto V): ' + r.names.join(','));
  check(r.caps[0] === 8 && r.caps[1] === 24, 'abitanti: ' + r.caps.join(' e '));
  check(r.cornerWorkers === '16/16' && r.workers[1] === '8/8',   // dalla 0.49.0 i posti di lavoro sono il doppio (JOB_EXTRA)
    'lavoratori: ' + r.workers.join(' ') + ', ristorante d\'angolo ' + r.cornerWorkers);
  check(r.meals.every(m => m > 0) && r.cornerMeals > 0 && r.taxes > 0, `pasti serviti: ${r.meals.join(',')} + ${r.cornerMeals}, tasse ${r.taxes}`);
  check(r.smLeft < 3600, 'gli ingredienti escono dal supermercato: restano ' + r.smLeft + ' di 3600');
  check(r.happy === 4, 'case vicine più felici (Bar e locali vicini): ' + r.happy);
  // senza supermercato: niente ingredienti -> icona
  const noSm = await page.evaluate(() => { for (const b of [...game.buildings.values()]) if (b.kind === 'supermarket') removeBuilding(b);
    const c = [...game.buildings.values()].find(b => b.kind === 'shopCorner');
    for (let i = 0; i < 1200; i++) { simUpdate(0.1); for (const b of game.buildings.values()) if (isHome(b)) b.residents = houseCap(b); }
    return { st: shopStatus(c), pantry: sumOf(c.pantry) };
  });
  check(noSm.st === 'noInput' && noSm.pantry === 0, 'senza supermercato finiscono gli ingredienti: icona ' + noSm.st);
  // pannello e salvataggio
  const pan = await page.evaluate(id => { const b = game.buildings.get(id); openBuildingPanel(b); return [...document.querySelectorAll('#panel .pshop')].length; }, r.cornerId);
  check(pan === 5, 'pannello: 5 attività da scegliere');
  await page.click('#panel .pshop:nth-child(2)');
  check(await page.evaluate(id => shopAct(game.buildings.get(id)) === 'pizzeria', r.cornerId), 'clic nel pannello: diventa pizzeria');
  await page.evaluate(([x, y]) => { cam.zi = 4; const z = zoomLevel(); cam.x = view.w / 2 - (x - y) * TW / 2 * z; cam.y = view.h / 2 - ((x + y) * TH / 2 - 3 * STEP) * z; window.__noIcons = true; requestDraw(); drawFrame(); }, [r.x0 + 4, r.y0 + 4]);
  await page.screenshot({ path: DIR + '/pannello-bottega.png' });
  const saved = await page.evaluate(id => { saveGame('prova botteghe', true); const s = readSaves()[0]; loadGame(s.id); const b = [...game.buildings.values()].find(b => b.kind === 'shopCorner'); return b && shopAct(b) === 'pizzeria' && houseCap(b) === 24; }, r.cornerId);
  check(saved, 'salvataggio: palazzo e attività tornano uguali');
  check(!errs.length, 'nessun errore ' + errs.slice(0, 3).join(' | '));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
