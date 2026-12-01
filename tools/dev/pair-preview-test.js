// Viale/autostrada: con un clic si costruisce esattamente quello che mostra l'anteprima, e il tile cliccato ne fa parte (1768 casi). Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/pair-preview-test.js
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage();
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const bad = []; let n = 0;
    for (const tool of ['avenue', 'motorway']) for (const pre of [-1, 0, 1, 2, 3]) for (let rot = 0; rot < 4; rot++) for (let k = 0; k < 49; k++) {
      newGame(5, 128); unlockAll(); game.money = 1e8; const c = 60;
      for (let y = c - 14; y <= c + 14; y++) for (let x = c - 14; x <= c + 14; x++) { const q = game.map[y][x]; q.type = T.GRASS; q.elev = 2; if (q.path) setPath(x, y, null); q.building = null; q.bridge = null; q.main = false; q.tree = false; }
      rebuildBridgeIndex(); game.junc = null; setTool(tool);
      if (pre >= 0) { const F = DIRS[pre]; game.roadDrag = { x: c - F.dx * 8, y: c - F.dy * 8 }; game.hover = { x: c - F.dx, y: c - F.dy }; buildRoadLine(currentLinePlan()); game.roadDrag = null; }
      const before = new Set(); for (let y = c - 14; y <= c + 14; y++) for (let x = c - 14; x <= c + 14; x++) if (game.map[y][x].path) before.add(x + ',' + y);
      game.rotation = rot;
      const a = { x: c + (k % 7) - 3, y: c + Math.floor(k / 7) - 3 };
      if (game.map[a.y][a.x].path) continue;
      n++;
      game.hover = a; game.roadDrag = a;
      const pl = currentLinePlan();
      const prev = new Set(); for (const row of pl.rows) for (const p of row) prev.add(p.x + ',' + p.y); for (const f of pl.fix || []) prev.add(f.x + ',' + f.y);
      buildRoadLine(pl); game.roadDrag = null;
      const extra = [];
      for (let y = c - 14; y <= c + 14; y++) for (let x = c - 14; x <= c + 14; x++) if (game.map[y][x].path && !before.has(x + ',' + y) && !prev.has(x + ',' + y)) extra.push([x - a.x, y - a.y]);
      const missing = [...prev].filter(s => { const [x, y] = s.split(',').map(Number); return !game.map[y][x].path; }).map(s => { const [x, y] = s.split(',').map(Number); return [x - a.x, y - a.y]; });
      if (extra.length || missing.length || !game.map[a.y][a.x].path) bad.push({ tool, pre, rot, a: [a.x - c, a.y - c], extra, missing, on: !!game.map[a.y][a.x].path });
    }
    return { n, bad };
  });
  console.log(r.n, r.bad.length, JSON.stringify(r.bad.slice(0, 8)));
  await browser.close();
})();
