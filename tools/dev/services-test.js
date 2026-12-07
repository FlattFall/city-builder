// Prova dei servizi (services.js): incendio che si allarga senza pompieri e viene spento dal camion,
// ambulanza che porta il malato in ospedale, morto portato al cimitero dal carro funebre, testi tradotti.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/services-test.js [cartella-foto]
const path = require('path');
const { chromium } = require('playwright');
const dir = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  let ok = true;
  const check = (c, m) => { console.log((c ? 'OK   ' : 'FALLITO ') + m); if (!c) ok = false; };
  const r = await page.evaluate(() => {
    newGame(4242, 128); unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; WATER.required = false;
    // spiano un quartiere a parte (non serve la principale: i veicoli di servizio vanno da edificio a edificio)
    const x0 = 30, y0 = 30, dx = 1, at = (i, j) => [x0 + i, y0 + j];
    for (let y = y0 - 3; y < y0 + 18; y++) for (let x = x0 - 3; x < x0 + 20; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.bridge) continue;
      if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    for (let i = 0; i <= 16; i++) useTool('road', ...at(i, 6));
    const houses = [];
    game.rotation = 0;
    for (let i = 1; i <= 7; i++) { const [x, y] = at(i, 5); if (useTool('house', x, y).ok) houses.push(game.map[y][x].building); }
    for (const h of houses) { h.residents = 5; game.population += 5; }
    game.population = Math.max(game.population, 60);
    return { houses: houses.length, at: [x0, y0, dx] };
  });
  check(r.houses >= 5, 'case costruite: ' + r.houses);
  // 1) incendio senza pompieri: brucia e si allarga
  const fire1 = await page.evaluate(() => {
    const hs = [...game.buildings.values()].filter(isHome);
    const sc = FIRE.spreadChance; FIRE.spreadChance = 1;   // nella prova si allarga sempre (con 0.3 a volte no: prova a caso)
    igniteBuilding(hs[2]);
    for (let i = 0; i < 1200; i++) simUpdate(0.1);   // 2 minuti
    FIRE.spreadChance = sc;
    return { burning: hs.filter(h => h.fire).length, status: buildingStatus(hs[2]) };
  });
  check(fire1.burning >= 2 && fire1.status === 'fire', 'senza pompieri il fuoco si allarga: ' + fire1.burning + ' case in fiamme');
  // 2) costruisco i vigili del fuoco: arrivano e spengono tutto
  const fire2 = await page.evaluate(([x0, y0, dx]) => {
    let st = null;
    game.rotation = 2;
    for (const [i, j] of [[5, 7]]) { const x = x0 + dx * i, y = y0 + j; if (useTool('fireStation', x, y).ok) { st = game.map[y][x].building; break; } }
    if (!st) return { st: false };
    st.workers = JOBS.fireStation;
    const _uj = updateJobs; updateJobs = () => { _uj(); st.workers = JOBS.fireStation; };
    let trucks = 0, hose = false;
    for (let i = 0; i < 3000; i++) {
      simUpdate(0.1);
      trucks = Math.max(trucks, vehicles.filter(v => v.kind === 'fire').length);
      if (vehicles.some(v => v.kind === 'fire' && v.hold > 0)) hose = true;
      if (![...game.buildings.values()].some(b => b.fire)) break;
    }
    return { st: true, left: [...game.buildings.values()].filter(b => b.fire).length, trucks, hose, put: svcState().put };
  }, r.at);
  check(fire2.st, 'vigili del fuoco costruiti');
  check(fire2.left === 0 && fire2.trucks > 0 && fire2.hose, `i pompieri spengono tutto (camion: ${fire2.trucks}, spenti: ${fire2.put}, ancora in fiamme: ${fire2.left})`);
  // 3) ospedale e cimitero: malato portato in ospedale, morto portato al cimitero
  const hc = await page.evaluate(([x0, y0, dx]) => {
    let hos = null, cem = null;
    game.rotation = 2;
    for (const [i, j] of [[10, 7], [1, 7]]) {
      const x = x0 + dx * i, y = y0 + j;
      if (!hos && useTool('hospital', x, y).ok) { hos = game.map[y][x].building; continue; }
      if (hos && !cem && useTool('cemetery', x, y).ok) cem = game.map[y][x].building;
    }
    if (!hos || !cem) return { hos: !!hos, cem: !!cem };
    const keep = () => { hos.workers = JOBS.hospital; cem.workers = JOBS.cemetery; };
    const _uj = updateJobs; updateJobs = () => { _uj(); keep(); }; keep();
    HEALTH.dieInHospital = 0; HEALTH.every = 1e9; HEALTH.oldAge = 0;
    const h = [...game.buildings.values()].filter(isHome)[0];
    h.residents = 5; h.sick = { t: HEALTH.wait }; sendAmbulance(h);
    let amb = 0;
    for (let i = 0; i < 2000 && h.sick; i++) { simUpdate(0.1); amb = Math.max(amb, vehicles.filter(v => v.kind === 'ambulance').length); }
    for (let i = 0; i < 600; i++) simUpdate(0.1);
    const healed = hos.healed || 0;
    const pop0 = game.population;
    personDies(h, null);
    let hearse = 0;
    for (let i = 0; i < 3000 && !(cem.buried > 0); i++) { simUpdate(0.1); hearse = Math.max(hearse, vehicles.filter(v => v.kind === 'hearse').length); }
    // senza ospedale: chi sta male muore e il carro funebre lo porta via
    return { hos: true, cem: true, amb, healed, hearse, buried: cem.buried || 0, popDown: game.population === pop0 - 1 };
  }, r.at);
  check(hc.hos && hc.cem, 'ospedale (3x3) e cimitero (3x4) costruiti');
  check(hc.amb > 0 && hc.healed >= 1, `l'ambulanza porta il malato in ospedale (ambulanze: ${hc.amb}, curati: ${hc.healed})`);
  check(hc.hearse > 0 && hc.buried === 1 && hc.popDown, `il carro funebre porta il morto al cimitero (carri: ${hc.hearse}, sepolti: ${hc.buried})`);
  // 4) cimitero girato: impronta 4x3, entrata e disegno senza errori
  // 4) presidio dei pompieri e clinica 1x1 (04/12): fanno lo stesso lavoro, più vicino e con un veicolo solo
  const small = await page.evaluate(([x0, y0, dx]) => {
    for (const b of [...game.buildings.values()]) if (SVC[b.kind]) removeBuilding(b);
    for (const v of [...vehicles]) if (v.kind === 'fire' || v.kind === 'ambulance') v.cancel && v.cancel();
    game.rotation = 2;
    let fs = null, cl = null;
    for (const i of [3, 4, 8, 9, 12]) { const x = x0 + dx * i, y = y0 + 7; if (!fs && useTool('fireSmall', x, y).ok) { fs = game.map[y][x].building; continue; } if (fs && !cl && useTool('clinic', x, y).ok) cl = game.map[y][x].building; }
    if (!fs || !cl) return { fs: !!fs, cl: !!cl };
    const keep = () => { fs.workers = jobsOf(fs); cl.workers = jobsOf(cl); };
    const _uj = updateJobs; updateJobs = () => { _uj(); keep(); }; keep();
    const hs = [...game.buildings.values()].filter(isHome);
    igniteBuilding(hs[3]);
    let trucks = 0;
    for (let i = 0; i < 3000 && hs[3].fire; i++) { simUpdate(0.1); trucks = Math.max(trucks, vehicles.filter(v => v.kind === 'fire').length); }
    const h = hs[1]; h.sick = { t: HEALTH.wait }; sendAmbulance(h);
    let amb = 0;
    for (let i = 0; i < 2000 && h.sick; i++) { simUpdate(0.1); amb = Math.max(amb, vehicles.filter(v => v.kind === 'ambulance').length); }
    for (let i = 0; i < 400; i++) simUpdate(0.1);
    return { fs: true, cl: true, out: !hs[3].fire, trucks, amb, healed: cl.healed || 0, dims: [dimsOf(fs).w, dimsOf(cl).w, dimsOf({ kind: 'fireStation', rot: 0 }).w].join(','), locked: (() => { const u = game.unlocked; game.unlocked = new Set(); const r = [toolLocked('fireSmall'), toolLocked('clinic'), toolLocked('fireStation'), toolLocked('hospital')]; game.unlocked = u; return r.join(','); })() };
  }, r.at);
  check(small.fs && small.cl && small.dims === '1,1,3', 'presidio e clinica 1x1, caserma 3x3: ' + small.dims);
  check(small.out && small.trucks === 1, `il presidio spegne l'incendio con un camion (camion: ${small.trucks})`);
  check(small.amb === 1 && small.healed >= 1, `la clinica manda l'ambulanza e cura (ambulanze: ${small.amb}, curati: ${small.healed})`);
  check(small.locked === 'false,false,true,true', 'all\'inizio presidio e clinica, caserma e ospedale da sbloccare: ' + small.locked);
  const rot = await page.evaluate(() => {
    const out = [];
    for (let r = 0; r < 4; r++) { const d = dimsOf('cemetery', r); out.push(d.w + 'x' + d.h); }
    return out.join(' ');
  });
  check(rot === '3x4 4x3 3x4 4x3', 'impronta del cimitero girato: ' + rot);
  // 5) testi tradotti (pannelli, aiuto delle icone, manuale, barra)
  const miss = await page.evaluate(() => {
    const out = {};
    const hs = [...game.buildings.values()].filter(isHome);
    hs[0].fire = { t: 1 }; hs[1].sick = { t: 10 };
    for (const l of ['en', 'es']) {
      setLanguage(l); missingText.clear();
      for (const b of game.buildings.values()) { openBuildingPanel(b); renderPanel(); statusHelp(b, buildingStatus(b)); }
      closePanel();
      for (const ch of MANUAL) openManual(ch.id);
      closeManual(); openProgress(); closeProgress();
      for (const g of TOOL_GROUPS) { openSubmenu(g); for (const t of g.tools) showToolDesc(t); }
      closeSubmenu();
      igniteBuilding(hs[3]); hs[3].fire = null; hs[3]._truck = false;
      for (const k of ['fireSafety', 'fire', 'health', 'cemetery']) TR(HAPPY_LABELS[k]);
      out[l] = [...missingText];
    }
    setLanguage('it');
    hs[0].fire = null; hs[1].sick = null;
    return out;
  });
  check(!miss.en.length && !miss.es.length, 'testi tradotti' + (miss.en.length || miss.es.length ? ': ' + JSON.stringify(miss) : ''));
  if (dir) {   // foto: una casa che brucia con il camion che spruzza
    await page.evaluate(([x0, y0, dx]) => {
      const hs = [...game.buildings.values()].filter(isHome);
      igniteBuilding(hs[4]); hs[5].fire = { t: 30 };
      for (let i = 0; i < 400 && !vehicles.some(v => v.kind === 'fire' && v.hold > 0); i++) simUpdate(0.1);
      const b = hs[4]; cam.zi = 4; const z = zoomLevel();
      cam.x = view.w / 2 - (b.ax - b.ay) * TW / 2 * z; cam.y = view.h / 2 - ((b.ax + b.ay) * TH / 2 - game.map[b.ay][b.ax].elev * STEP) * z;
      game.tool = 'hand'; requestDraw(); drawFrame();
    }, r.at);
    await page.waitForTimeout(200);
    require('fs').mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, 'incendio.png') });
  }
  check(!errs.length, 'nessun errore' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
