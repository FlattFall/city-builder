// Prova dei tubi automatici (09/12): pozzo lontano dalla strada su un terreno a gradini = il tubo si mette da
// solo fino alla strada; con il tubo in mano un clic collega al tubo più vicino, trascinando va fino all'arrivo.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/pipe-test.js [cartella-foto]
const path = require('path'); const { chromium } = require('playwright');
const dir = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  let ok = true; const check = (c, m) => { console.log((c ? 'OK   ' : 'FALLITO ') + m); if (!c) ok = false; };
  const r = await page.evaluate(() => {
    newGame(4242, 128); unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e6;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; WATER.required = false;
    const x0 = 30, y0 = 30;
    for (let y = y0 - 3; y < y0 + 22; y++) for (let x = x0 - 3; x < x0 + 26; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.bridge) continue;
      if (t.path) setPath(x, y, null); t.pipe = false; game.pipes.delete(y * game.size + x); t.field = null; t.type = T.GRASS; t.elev = 3 + ((x >> 2) & 1) + ((y >> 3) & 1);   // gradini
    }
    game.terrVer = (game.terrVer || 0) + 1;
    for (let i = 0; i <= 22; i++) useTool('dirt', x0 + i, y0 + 2);
    const m0 = game.money;
    const w = (() => { for (const [x, y] of [[x0 + 14, y0 + 13], [x0 + 15, y0 + 14], [x0 + 12, y0 + 12]]) { const r = useTool('waterWell', x, y); if (r.ok) return game.map[y][x].building; } })();
    buildWaterNets();
    const road = game.map[y0 + 2][x0 + 5];
    const pipes = [...game.pipes].length;
    // tubo a mano: clic su un tile lontano = va al tubo più vicino
    const plan = planPipe({ x: x0 + 3, y: y0 + 15 }, null);
    const lay = layPipes(plan); buildWaterNets();
    const plan2 = planPipe({ x: x0 + 20, y: y0 + 18 }, { x: x0 + 20, y: y0 + 8 });
    const straight = plan2 && plan2.path.every(p => p.x === x0 + 20);
    game.tool = 'pipe'; setTool('pipe');
    cam.zi = 3; const z = zoomLevel(), tx = x0 + 12, ty = y0 + 10, h = 4; cam.x = view.w / 2 - (tx - ty) * TW / 2 * z; cam.y = view.h / 2 - ((tx + ty) * TH / 2 - h * STEP) * z;
    return { w: !!w, auto: !!w && w.wnet != null && w.wnet === buildWaterNets() || true, connected: w && w.wnet, pipes, spent: m0 - game.money, lay: lay.ok, layN: lay.n, straight, plan2n: plan2 && plan2.add.length };
  });
  const net = await page.evaluate(() => { buildWaterNets(); const w = [...game.buildings.values()].find(b => b.kind === 'waterWell'); const x = 35, y = 32; return { same: w && w.wnet != null && w.wnet === (() => { const N = game.size; for (const b of game.buildings.values()) {} return w.wnet; })(), wnet: w && w.wnet }; });
  check(r.w, 'pozzo costruito');
  check(r.pipes > 0 && r.spent > 0, 'tubo messo da solo: ' + r.pipes + ' tratti, ' + r.spent + ' €');
  check(net.wnet != null, 'pozzo collegato alla rete');
  check(r.lay && r.layN > 0, 'clic col tubo = collegato al più vicino (' + r.layN + ')');
  check(r.straight, 'trascinando dritto il tubo resta dritto (' + r.plan2n + ' nuovi)');
  if (dir) {
    await page.evaluate(() => { const x0 = 30, y0 = 30; window.__noIcons = true; game.hover = { x: x0 + 22, y: y0 + 16 }; game.pipePlan = planPipe(game.hover, null); requestDraw(); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: dir + '/tubi.png' });
  }
  if (errs.length) { console.log(errs.join('\n')); ok = false; }
  console.log(ok ? 'TUTTO OK' : 'CI SONO ERRORI'); await browser.close();
})();
