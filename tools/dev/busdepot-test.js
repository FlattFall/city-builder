// Prova del deposito dei bus 3x4 (02/12): impronta in tutte le rotazioni, entrata, bus che partono e
// fanno il giro; un deposito 2x2 di un salvataggio di prima resta 2x2 (`small`) anche dopo salva/carica.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/busdepot-test.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  await page.addInitScript(() => { localStorage.clear(); localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  let ok = true;
  const check = (c, m) => { console.log((c ? 'OK   ' : 'FALLITO ') + m); if (!c) ok = false; };
  const r = await page.evaluate(() => {
    newGame(4242, 128); unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; WATER.required = false; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    const x0 = 30, y0 = 30;
    for (let y = y0 - 3; y < y0 + 22; y++) for (let x = x0 - 3; x < x0 + 26; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.bridge) continue;
      if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    const out = { rot: [] };
    for (let r = 0; r < 4; r++) {
      game.rotation = r;
      const res = useTool('busDepot', x0, y0);
      const b = game.map[y0][x0].building;
      const tiles = [...game.buildings.values()].length && b ? footprint(b, b.ax, b.ay, b.rot).filter(p => game.map[p.y][p.x].building === b).length : 0;
      const d = b && dimsOf(b);
      out.rot.push({ ok: res.ok, tiles, w: d && d.w, h: d && d.h, ent: b ? entrancesOf(b).length : 0 });
      if (b) removeBuilding(b);
    }
    // deposito vero con strada davanti, fermate e giro dei bus
    game.rotation = 0;
    useTool('busDepot', x0, y0);
    const dep = game.map[y0][x0].building, e = entranceOf(dep);
    for (let x = x0 - 2; x <= x0 + 20; x++) useTool('road', x, e.ry);
    useTool('busStop', x0 + 10, e.ry + 1); useTool('busStop', x0 + 18, e.ry + 1);
    dep.workers = 3;
    let maxBus = 0;
    for (let i = 0; i < 900; i++) { simUpdate(0.1); dep.workers = 3; maxBus = Math.max(maxBus, vehicles.filter(v => v.kind === 'bus').length); }
    out.bus = maxBus; out.big = !!dep.big;
    // deposito 2x2 di prima: salvataggio con un busDepot senza `big`
    const data = JSON.parse(JSON.stringify(serializeGame()));
    const bd = data.buildings.find(b => b.kind === 'busDepot'); delete bd.big; bd.ax = x0 + 2; bd.ay = y0 + 14; bd.rot = 1;
    localStorage.setItem('citybuilder.saves.v1', JSON.stringify([{ id: 'old', name: 'vecchio', time: Date.now(), data }]));
    return out;
  });
  r.rot.forEach((o, i) => check(o.ok && o.tiles === 12 && o.ent === 1 && ((i & 1) ? o.w === 4 && o.h === 3 : o.w === 3 && o.h === 4), `rotazione ${i}: 3x4 (${o.w}x${o.h}, ${o.tiles} tile, entrate ${o.ent})`));
  check(r.big, 'deposito nuovo segnato `big`');
  check(r.bus >= 1, 'bus partiti dal deposito: ' + r.bus);
  const old = await page.evaluate(() => {
    try { loadGame('old'); } catch (e) { return { err: e.message }; }
    const b = [...game.buildings.values()].find(b => b.kind === 'busDepot');
    if (!b) return { err: 'deposito sparito' };
    const n = footprint(b, b.ax, b.ay, b.rot).filter(p => game.map[p.y][p.x].building === b).length;
    const out = { small: !!b.small, n, ent: entrancesOf(b).length };
    const again = JSON.parse(JSON.stringify(serializeGame())).buildings.find(x => x.kind === 'busDepot');
    out.saved = !!again.small && !again.big;
    drawFrame();
    return out;
  });
  check(!old.err, 'caricamento salvataggio vecchio ' + (old.err || ''));
  check(old.small && old.n === 4 && old.ent === 1, `deposito di prima resta 2x2 (${old.n} tile)`);
  check(old.saved, 'risalvato resta 2x2');
  check(!errs.length, 'nessun errore ' + errs.join(' | '));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
