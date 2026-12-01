// Viale/autostrada trascinati partendo vicino a pezzi che ci sono già: il tile dove si preme e quello dove si
// lascia devono far parte della strada nuova (segnalazione dell'utente del 01/12: si costruiva sul tile accanto).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/pair-drag-test.js
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage();
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const bad = []; let tot = 0;
    newGame(5, 128); unlockAll(); game.money = 1e9;
    const N = game.size, c = 60;
    const reset = () => { for (let y = c - 16; y <= c + 16; y++) for (let x = c - 16; x <= c + 16; x++) { const q = game.map[y][x]; q.type = T.GRASS; q.elev = 2; q.path = null; q.building = null; q.bridge = null; q.main = false; q.dir = undefined; game.pathKeys.delete(y * N + x); } game.junc = null; };
    for (const tool of ['avenue', 'motorway']) for (let e = 0; e < 4; e++) for (let ox = -3; ox <= 3; ox++) for (let oy = -3; oy <= 3; oy++) for (let g = 0; g < 4; g++) {
      reset();
      const F = DIRS[e];
      game.roadDrag = { x: c - F.dx * 8, y: c - F.dy * 8 }; game.hover = { x: c, y: c }; setTool(tool); buildRoadLine(currentLinePlan());
      const a = { x: c + ox, y: c + oy }; if (game.map[a.y][a.x].path) continue;
      const G = DIRS[g], b = { x: a.x + G.dx * 5, y: a.y + G.dy * 5 };
      tot++;
      game.roadDrag = a; game.hover = b; const pl = currentLinePlan(); game.roadDrag = null;
      const has = q => pl.rows.some(row => row.some(p => p.x === q.x && p.y === q.y)) || (pl.fix || []).some(f => f.x === q.x && f.y === q.y);
      const okA = has(a) || !!(game.map[a.y][a.x].path), okB = has(b) || !!(game.map[b.y][b.x].path) || !pl.ok;
      if (!okA || !okB) bad.push([tool, e, ox, oy, g, okA ? '' : 'inizio', okB ? '' : 'fine'].join(':'));
    }
    return { tot, bad };
  });
  console.log(r.tot, r.bad.length, JSON.stringify(r.bad.slice(0, 12)));
  await browser.close();
})();
