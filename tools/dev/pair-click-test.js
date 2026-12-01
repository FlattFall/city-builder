// clic singolo con viale/autostrada vicino a pezzi esistenti: il tile cliccato deve far parte della strada nuova
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage();
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  await page.goto('file://' + path.resolve(path.join(__dirname, '..', '..'), 'index.html')); await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const bad = []; let tot = 0;
    for (const tool of ['avenue', 'motorway']) for (let e = 0; e < 4; e++) for (let ox = -3; ox <= 3; ox++) for (let oy = -3; oy <= 3; oy++) {
      newGame(5, 128); unlockAll(); game.money = 1e8; const N = game.size, c = 60;
      for (let y = c - 14; y <= c + 14; y++) for (let x = c - 14; x <= c + 14; x++) { const q = game.map[y][x]; q.type = T.GRASS; q.elev = 2; q.path = null; q.building = null; q.bridge = null; q.main = false; game.pathKeys.delete(y * N + x); }
      game.junc = null;
      const F = DIRS[e];
      game.roadDrag = { x: c - F.dx * 8, y: c - F.dy * 8 }; game.hover = { x: c, y: c }; setTool(tool); buildRoadLine(currentLinePlan()); game.roadDrag = null;
      const a = { x: c + ox, y: c + oy }; if (game.map[a.y][a.x].path) continue;
      tot++;
      game.hover = a; game.roadDrag = null; const pl = currentLinePlan();
      const inRows = pl.rows.some(row => row.some(p => p.x === a.x && p.y === a.y)) || (pl.fix || []).some(f => f.x === a.x && f.y === a.y);
      if (!inRows) bad.push([tool, e, ox, oy].join(':'));
    }
    return { tot, bad };
  });
  console.log(r.tot, r.bad.length, JSON.stringify(r.bad.slice(0, 10)));
  await browser.close();
})();
