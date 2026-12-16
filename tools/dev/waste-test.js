// Prova dei rifiuti (waste.js): spazzatura che si accumula, camion della discarica che la raccoglie, discarica
// che si riempie e si chiude, inceneritore che brucia e fa corrente, riciclaggio che vende e svuota la discarica,
// felicità, testi tradotti, foto nel gioco.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/waste-test.js [cartella-foto]
const path = require('path');
const { chromium } = require('playwright');
const dir = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  let ok = true;
  const check = (c, m) => { console.log((c ? 'OK   ' : 'FALLITO ') + m); if (!c) ok = false; };
  const r = await page.evaluate(() => {
    newGame(4242, 128); unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    const x0 = 30, y0 = 30, at = (i, j) => [x0 + i, y0 + j];
    for (let y = y0 - 3; y < y0 + 22; y++) for (let x = x0 - 3; x < x0 + 26; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.bridge) continue;
      if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    for (let i = 0; i <= 24; i++) useTool('road', ...at(i, 6));
    for (let j = 7; j <= 18; j++) useTool('road', ...at(11, j));
    game.rotation = 0;
    const houses = [];
    for (let i = 1; i <= 10; i++) { const [x, y] = at(i, 5); if (useTool('houseTown', x, y).ok) houses.push(game.map[y][x].building); }
    for (const h of houses) { h.residents = 6; }
    game.population = 200;
    const keepRes = () => { for (const h of houses) h.residents = 6; game.population = 200; };
    const _sr = spawnResident; spawnResident = () => {};
    window.__keep = keepRes;
    return { houses: houses.length };
  });
  check(r.houses >= 8, 'case costruite: ' + r.houses);
  // 1) senza discarica la spazzatura si accumula: icona e case meno felici
  const dirty = await page.evaluate(() => {
    for (let i = 0; i < 7200; i++) { simUpdate(0.1); window.__keep(); }   // 12 minuti
    updateHappiness();
    const hs = [...game.buildings.values()].filter(isHome);
    return { icons: hs.filter(h => trashStatus(h) === 'trash').length, why: hs[0].happyWhy.trash, n: hs.length };
  });
  check(dirty.icons === dirty.n && dirty.why < 0, `senza camion: icona della spazzatura su ${dirty.icons}/${dirty.n} case, felicità ${dirty.why}`);
  // 2) discarica 4x4 con la strada: i camion passano, raccolgono e la discarica si riempie
  const lf = await page.evaluate(() => {
    game.rotation = 2;
    let L = null;
    for (const [x, y] of [[30 + 12, 30 + 7], [30 + 12, 30 + 8], [30 + 7, 30 + 7]]) { if (useTool('landfill', x, y).ok) { L = game.map[y][x].building; break; } }
    if (!L) return { ok: false };
    const keep = () => { L.workers = jobsOf(L); };
    const _uj = updateJobs; updateJobs = () => { _uj(); keep(); window.__keep(); }; keep();
    let trucks = 0, stopped = false;
    for (let i = 0; i < 6000; i++) {
      simUpdate(0.1); window.__keep();
      trucks = Math.max(trucks, vehicles.filter(v => v.kind === 'garbage').length);
      if (vehicles.some(v => v.kind === 'garbage' && v.hold > 0)) stopped = true;
    }
    updateHappiness();
    const hs = [...game.buildings.values()].filter(isHome);
    return { ok: true, dims: dimsOf(L).w + 'x' + dimsOf(L).h, acc: accessTiles(L).length, trucks, stopped, fill: Math.round(L.fill || 0),
      icons: hs.filter(h => buildingStatus(h) === 'trash').length, smell: hs.filter(h => h.happyWhy.landfill).length, id: L.id };
  });
  check(lf.ok && lf.dims === '4x4' && lf.acc > 0, 'discarica 4x4 collegata alla strada: ' + lf.dims);
  check(lf.trucks > 0 && lf.stopped && lf.fill > 50, `i camion si fermano davanti alle case e riempiono la discarica (camion: ${lf.trucks}, riempita: ${lf.fill})`);
  check(lf.icons <= 2, 'dopo la raccolta quasi niente spazzatura: ' + lf.icons + ' case con l\'icona');
  // 3) discarica piena: icona, chiusa = collina verde (niente lavoratori, case vicine più felici)
  const cl = await page.evaluate((id) => {
    const L = game.buildings.get(id);
    L.fill = WASTE.landfillCap; for (let i = 0; i < 20; i++) simUpdate(0.1);
    const full = buildingStatus(L);
    const r = closeLandfill(L);
    for (let i = 0; i < 100; i++) simUpdate(0.1);
    updateHappiness();
    const hs = [...game.buildings.values()].filter(isHome);
    return { full, closed: !!L.closed, jobs: jobsOf(L), st: buildingStatus(L), hill: hs.filter(h => h.happyWhy.hill).length, smell: hs.filter(h => h.happyWhy.landfill).length };
  }, lf.id);
  check(cl.full === 'full' && cl.closed && cl.jobs === 0 && cl.st === null, `piena: icona "${cl.full}", chiusa senza lavoratori`);
  check(cl.hill > 0 && cl.smell === 0, `collina verde: ${cl.hill} case più felici, nessuna puzza`);
  // 4) inceneritore e riciclaggio: bruciano/dividono, corrente, soldi, e il riciclaggio svuota una discarica
  const ir = await page.evaluate(() => {
    game.rotation = 0;
    let I = null, R = null, L2 = null;
    if (useTool('incinerator', 43, 34).ok) I = game.map[34][43].building;
    if (useTool('recycling', 46, 33).ok) R = game.map[33][46].building;
    game.rotation = 2;
    if (useTool('landfill', 46, 37).ok) L2 = game.map[37][46].building;
    if (!I || !R || !L2) return { I: !!I, R: !!R, L2: !!L2 };
    const keep = () => { I.workers = jobsOf(I); R.workers = jobsOf(R); L2.workers = 0; };
    const _uj = updateJobs; updateJobs = () => { _uj(); keep(); window.__keep(); }; keep();
    L2.fill = 2000;
    const m0 = game.money;
    let pw = 0;
    for (let i = 0; i < 9000; i++) { simUpdate(0.1); window.__keep(); pw = Math.max(pw, I.power || 0); }
    const W = wasteState();
    return { I: true, R: true, L2: true, pw, burned: Math.round(W.burned), rec: Math.round(W.recycled), earned: Math.round(W.earned), money: game.money - m0,
      mined: 2000 - Math.round(L2.fill), made: Object.keys(R.made || {}).length, accI: accessTiles(I).length, accR: accessTiles(R).length };
  });
  check(ir.I && ir.R && ir.L2, 'inceneritore, riciclaggio e seconda discarica costruiti');
  console.log(JSON.stringify(ir)); check(ir.pw > 0 && ir.burned > 0, `l'inceneritore brucia e fa corrente (bruciati: ${ir.burned}, corrente: ${ir.pw})`);
  check(ir.rec > 0 && ir.earned > 0 && ir.made === 4, `il riciclaggio divide e vende (riciclati: ${ir.rec}, guadagnati: ${ir.earned})`);
  check(ir.mined > 0, 'il riciclaggio svuota piano piano la discarica: tolti ' + ir.mined);
  // 5) salvataggio: discarica chiusa e riempimento restano
  const sv = await page.evaluate(() => {
    const L = [...game.buildings.values()].filter(b => b.kind === 'landfill');
    const before = L.map(b => [b.closed ? 1 : 0, Math.round(b.fill || 0)]).join(';');
    const data = JSON.parse(JSON.stringify(serializeGame()));
    loadGame(data);
    const after = [...game.buildings.values()].filter(b => b.kind === 'landfill').map(b => [b.closed ? 1 : 0, Math.round(b.fill || 0)]).join(';');
    return { before, after };
  });
  check(sv.before === sv.after, 'salvataggio: ' + sv.after);
  // 6) testi tradotti
  const miss = await page.evaluate(() => {
    const out = {};
    for (const l of ['en', 'es']) {
      setLanguage(l); missingText.clear();
      for (const b of game.buildings.values()) { openBuildingPanel(b); renderPanel(); statusHelp(b, buildingStatus(b)); statusHelp(b, 'trash'); statusHelp(b, 'full'); }
      closePanel();
      for (const ch of MANUAL) openManual(ch.id);
      closeManual(); openProgress(); closeProgress();
      for (const g of TOOL_GROUPS) { openSubmenu(g); for (const t of g.tools) showToolDesc(t); }
      closeSubmenu();
      for (const k of ['trash', 'landfill', 'incin', 'hill']) TR(HAPPY_LABELS[k]);
      out[l] = [...missingText];
    }
    setLanguage('it');
    return out;
  });
  check(!miss.en.length && !miss.es.length, 'testi tradotti' + (miss.en.length || miss.es.length ? ': ' + JSON.stringify(miss) : ''));
  if (dir) {
    require('fs').mkdirSync(dir, { recursive: true });
    const shot = async (name, fn) => { await page.evaluate(fn); await page.waitForTimeout(150); await page.screenshot({ path: path.join(dir, name) }); };
    await page.evaluate(() => {
      // una discarica a metà con il camion che carica davanti alle case
      const L = [...game.buildings.values()].find(b => b.kind === 'landfill' && !b.closed);
      WASTE.minPop = 0; L.fill = WASTE.landfillCap * 0.6; updateJobs = () => {}; for (const b of game.buildings.values()) if (isWasteSite(b)) b.workers = jobsOf(b);
      for (const h of game.buildings.values()) if (isHome(h)) h.trash = trashWarn(h) * 1.5;
      for (let i = 0; i < 1500 && !vehicles.some(v => v.kind === 'garbage' && v.hold > 0 && v.stops); i++) simUpdate(0.1);
      window.__nGarb = vehicles.filter(v => v.kind === 'garbage').length + ' pop ' + game.population + ' ' + [...game.buildings.values()].filter(isWasteSite).map(b => b.kind + ':' + b.workers + '/' + Math.round(wasteRoom(b)) + '/' + accessTiles(b).length + '/' + (b._wT|0)).join(' ') + ' trash ' + [...game.buildings.values()].filter(isHome).map(h => Math.round(h.trash||0)).join(',') + ' route ' + JSON.stringify(garbageRoute([...game.buildings.values()].find(b => b.kind === 'incinerator')) ? 1 : 0);
      window.__fix = () => { for (const h of game.buildings.values()) { h.powered = 1; h.watered = 1; } };
      window.__shotAt = (x, y, zi = 3) => { cam.zi = zi; const z = zoomLevel(); cam.x = view.w / 2 - (x - y) * TW / 2 * z; cam.y = view.h / 2 - ((x + y) * TH / 2 - game.map[y][x].elev * STEP) * z; game.tool = 'hand'; game.speed = 0; window.__fix(); requestDraw(); drawFrame(); };
    });
    await shot('rifiuti-citta.png', () => window.__shotAt(40, 39, 2));
    await shot('rifiuti-camion.png', () => { const v = vehicles.find(v => v.kind === 'garbage' && v.hold > 0) || vehicles.find(v => v.kind === 'garbage'); const p = v ? vehiclePos(v) : { mx: 36, my: 36 }; window.__shotAt(Math.round(p.mx), Math.round(p.my), 4); });
    console.log('camion: ' + await page.evaluate(() => window.__nGarb));
    await shot('rifiuti-icone.png', () => { const hs = [...game.buildings.values()].filter(isHome); hs.forEach((h, i) => { h.trash = i % 2 ? trashWarn(h) * 2 : 0; }); window.__shotAt(35, 35, 3); });
  }
  check(!errs.length, 'nessun errore' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
