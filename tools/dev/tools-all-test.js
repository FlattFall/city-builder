// Ogni strumento della barra scelto dal pulsante vero e messo con il mouse vero, poi pannello e tutti i suoi pulsanti.
// Uso: NODE_PATH=/opt/npm-tools/node_modules [LANG2=es] node tools/dev/tools-all-test.js
// Ogni strumento della barra: scelto dal pulsante vero, messo con il mouse vero, poi clic con la Mano: pannello,
// ogni pulsante del pannello cliccato. Raccoglie errori della pagina e testi vuoti/non tradotti.
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const LANG = process.env.LANG2 || 'it';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.addInitScript(l => { localStorage.setItem('citybuilder.lang', l); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noWeather = true; window.__noDayNight = true; window.__noGoals = true; window.__noConstruct = true; }, LANG);
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto('file:///home/claude/city-builder/index.html'); await page.waitForTimeout(500);
  const tools = await page.evaluate(() => {
    newGame(9, 128); unlockAll(); game.money = 1e9; game.started = true; closeMenu();
    FIRE.minPop = HEALTH.minPop = CRIME.minPop = 1e9; ACCIDENT.maxChance = 0;
    groundwaterAt = () => 1; oilAt = () => 1; if (typeof oreAt === 'function') oreAt = () => 1; if (typeof geoAt === 'function') geoAt = () => 1;
    const c = 64, N = game.size;
    for (const b of [...game.buildings.values()]) { for (const p of footprint(b.kind, b.ax, b.ay, b.rot)) game.map[p.y][p.x].building = null; game.buildings.delete(b.id); }
    for (let y = 8; y < 120; y++) for (let x = 8; x < 120; x++) { const q = game.map[y][x]; if (q.path) setPath(x, y, null); Object.assign(q, { type: T.GRASS, elev: 2, building: null, bridge: null, field: false, main: false }); }
    for (let y = 100; y < 120; y++) for (let x = 8; x < 120; x++) Object.assign(game.map[y][x], { type: T.WATER, elev: 0 });   // mare a sud
    for (let x = 30; x < 50; x++) for (let y = 8; y < 30; y++) game.map[y][x].type = T.FOREST;
    for (let x = 52; x < 64; x++) for (let y = 8; y < 30; y++) { game.map[y][x].type = T.ROCK; }
    game.terrVer = (game.terrVer || 0) + 1; rebuildBridgeIndex();
    for (let y = 14; y <= 96; y += 9) for (let x = 10; x < 118; x++) useTool('road', x, y);
    for (let x = 14; x <= 116; x += 13) for (let y = 14; y <= 96; y++) useTool('road', x, y);
    game.junc = null; game.elecVer++;
    const L = [];
    for (const g of TOOL_GROUPS) for (const t of g.tools) if (!L.includes(t)) L.push(t);
    return L.filter(t => !['hand', 'demolish', 'raise', 'lower', 'level'].includes(t));
  });
  const report = [];
  const sc = (x, y) => page.evaluate(([x, y]) => { const z = zoomLevel(), e = game.map[y][x].elev; return { x: cam.x + (x - y) * TW / 2 * z, y: cam.y + ((x + y) * TH / 2 - e * STEP + TH / 2) * z }; }, [x, y]);
  for (const tool of tools) {
    const e0 = errs.length;
    const spot = await page.evaluate(t => {
      const isPath = !!PATHS[t] || t === 'tunnel' || t === 'railTunnel' || t === 'pipe';
      for (let r = 0; r < 4; r++) for (let y = 10; y < 118; y++) for (let x = 10; x < 118; x++) {
        if (r < 3 && (x + y + r) % 3) continue;
        game.rotation = r;
        if (isPath) { if (!game.map[y][x].path && !game.map[y][x].building && game.map[y][x].type !== T.WATER && !checkTool(t, x, y)) return { x, y, r }; continue; }
        if (!checkTool(t, x, y)) return { x, y, r };
      }
      return null;
    }, tool);
    if (!spot) { report.push(tool + ': NESSUN POSTO'); continue; }
    // scelta dello strumento dal pulsante vero: gruppo, poi la voce del sottomenu
    const picked = await page.evaluate(t => { const g = groupOf(t); const gid = g ? groupBtnId(g) : null; return { gid, g: g && g.id }; }, tool);
    await page.evaluate(([x, y]) => { cam.zi = 4; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (x - y) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((x + y) * TH / 2 - 2 * STEP) * z); requestDraw(); }, [spot.x, spot.y]);
    let viaUi = false;
    try {
      if (picked.gid) { await page.click('#' + picked.gid, { timeout: 1500 });
        const tab = await page.$(`#submenu .subtab[data-section="${picked.g}"]`); if (tab) await tab.click({ timeout: 1500 });
        const sub = await page.$(`#submenu button.sub[data-tool="${tool}"]`);
        if (sub) { await sub.click({ timeout: 1500 }); viaUi = true; } }
    } catch (e) {}
    await page.evaluate(() => closeSubmenu());
    const cur = await page.evaluate(() => game.tool);
    if (cur !== tool) await page.evaluate(t => setTool(t), tool);
    await page.evaluate(r => { game.rotation = r; }, spot.r);
    const P = await sc(spot.x, spot.y);
    const isLine = await page.evaluate(t => !!PATHS[t], tool);
    await page.mouse.move(P.x, P.y); await page.waitForTimeout(60);
    if (isLine) { const Q = await sc(Math.min(spot.x + 4, 117), spot.y); await page.mouse.down(); await page.mouse.move(Q.x, Q.y, { steps: 6 }); await page.mouse.up(); await page.keyboard.press('Enter'); }
    else { await page.mouse.down(); await page.mouse.up(); }
    await page.waitForTimeout(150);
    // finestre che si aprono da sole (deposito, aeroporto, linee dei bus): chiuse con Esc
    for (let k = 0; k < 2; k++) await page.keyboard.press('Escape');
    await page.evaluate(() => { if (typeof closeMenu === 'function' && menuOpen) closeMenu(); });
    const placed = await page.evaluate(([x, y, t]) => { const q = game.map[y][x]; return q.building ? q.building.kind : q.path || (q.pipe ? 'pipe' : q.bridge ? 'tunnel' : null); }, [spot.x, spot.y, tool]);
    let panel = null;
    if (placed && !isLine && placed !== 'pipe' && placed !== 'tunnel') {
      await page.evaluate(() => setTool('hand'));
      await page.mouse.move(P.x, P.y - 6); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200);
      panel = await page.evaluate(() => { const p = document.getElementById('panel'); return p && !p.hidden ? { text: p.innerText.slice(0, 80).replace(/\n/g, ' | '), btns: p.querySelectorAll('button').length } : null; });
      if (panel) {
        // ogni pulsante del pannello (niente demolisci / vendi)
        const n = panel.btns;
        for (let i = 0; i < Math.min(n, 30); i++) {
          const ok = await page.evaluate(i => { const p = document.getElementById('panel'); if (!p || p.hidden) return false; const b = p.querySelectorAll('button')[i]; if (!b) return false; const t = (b.innerText || '') + (b.title || ''); if (/Demol|Vend|Sell|Vende|Chiudi la discarica|✕/i.test(t)) return false; b.click(); return true; }, i);
          if (ok) await page.waitForTimeout(40);
          for (let k = 0; k < 1; k++) await page.evaluate(() => { for (const id of ['train-win', 'air-win', 'bus-win', 'subpanel']) { const w = document.getElementById(id); if (w && !w.hidden && typeof closeBigWindows === 'function') {} } });
        }
        await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
        await page.evaluate(() => { if (typeof closeMenu === 'function' && menuOpen) closeMenu(); });
      }
    }
    report.push(`${tool}: ${viaUi ? 'ui' : 'setTool'} ${placed ? 'messo(' + placed + ')' : 'NON MESSO'} ${panel ? 'pannello ' + panel.btns + ' pulsanti: ' + panel.text : ''} ${errs.length > e0 ? 'ERRORI ' + errs.slice(e0).join(' ;; ') : ''}`);
  }
  const miss = await page.evaluate(() => typeof missingText === 'object' ? [...missingText].slice(0, 30) : typeof missingText === 'function' ? missingText().slice(0, 30) : 'n/a');
  console.log(report.join('\n'));
  console.log('testi mancanti:', JSON.stringify(miss));
  console.log('errori totali', errs.length);
  await browser.close();
})();
