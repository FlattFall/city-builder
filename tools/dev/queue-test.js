// Prova delle code: 8 case vicino alla strada principale, simulazione e misura delle auto ferme. Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/queue-test.js [casa] [secondi]
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(path.join(__dirname, '..', '..'), 'index.html')); await page.waitForTimeout(300);
  const KIND = process.argv[2] || 'house', SECS = +(process.argv[3] || 900);
  const r = await page.evaluate(([KIND, SECS]) => {
    game.started = true; document.getElementById("menu").hidden = true; menuIsOpen = () => false;
    ACCIDENT.maxChance = 0; WATER.required = false; CRIME.minPop = 1e9;
    let spot = null, N;
    for (let seed = 1; seed <= 40 && !spot; seed++) {
      newGame(seed, 128); game.started = true; unlockAll(); game.money = 1e8; N = game.size;
      for (const k of game.pathKeys) { const x = k % N, y = (k - x) / N, t = game.map[y][x]; if (!t.main) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const nx = x + dx, ny = y + dy; if (inMap(nx, ny) && game.map[ny][nx].main) continue; let ok = true;
          for (let j = 1; j <= 14 && ok; j++) for (let i = -8; i <= 8 && ok; i++) { const xx = x + dx * j + (dy ? i : 0), yy = y + dy * j + (dx ? i : 0); if (!inMap(xx, yy)) { ok = false; break; } const q = game.map[yy][xx]; if (q.path || q.building || q.type === T.WATER || Math.abs(q.elev - t.elev) > 1 || !isBuildable(q)) ok = false; }
          if (ok) { spot = { x, y, dx, dy }; break; } }
        if (spot) break; }
    }
    const { x, y, dx, dy } = spot, at = (j, i) => [x + dx * j + (dy ? i : 0), y + dy * j + (dx ? i : 0)];
    for (let j = 1; j <= 13; j++) useTool('road', ...at(j, 0));
    for (const j of [6, 12]) for (let i = -8; i <= 8; i++) if (i) useTool('road', ...at(j, i));
    // 8 case
    let n = 0; const w = BUILDINGS[KIND].w;
    for (const [j, i] of [[2, 1], [2, -1 - (w - 1)], [7, 1], [7, -1 - (w - 1)], [7, 1 + w + 1], [7, -2 - 2 * (w - 1) - 1], [13, 1], [13, -1 - (w - 1)]]) { for (let r = 0; r < 4; r++) { game.rotation = r; if (useTool(KIND, ...at(j, i)).ok) { n++; break; } } }
    for (const kind of ['supermarket', 'factory']) { let done = false; for (let j = 1; j <= 13 && !done; j++) for (let i = -8; i <= 8 && !done; i++) for (let r = 0; r < 4 && !done; r++) { game.rotation = r; if (useTool(kind, ...at(j, i)).ok) done = true; } }
    let maxStop = 0, maxWait = 0, tMax = 0, stopSum = 0, samples = 0, maxCars = 0;
    for (let i = 0; i < SECS * 10; i++) {
      simUpdate(0.1);
      if (i % 10) continue;
      const st = vehicles.filter(v => v.kind === 'car' && ((v.waited || 0) > 0.5 || (v.jWait || 0) > 0.5));
      const ws = vehicles.map(v => v.jWait || 0); const mw = Math.max(0, ...ws);
      if (st.length > maxStop) { maxStop = st.length; tMax = i / 10; }
      maxWait = Math.max(maxWait, mw); stopSum += st.length; samples++; maxCars = Math.max(maxCars, vehicles.length);
    }
    const m = game.trips ? (game.trips.last || game.trips.cur) : null;
    const J = junctionData().list.map(J => J.type);
    return { houses: n, pop: game.population, cap: [...game.buildings.values()].filter(isHome).reduce((s, b) => s + houseCap(b), 0), maxStop, tMax, avgStop: +(stopSum / samples).toFixed(1), maxWait: +maxWait.toFixed(1), maxCars, cars: vehicles.length, red: game.traffic && game.traffic.red, modes: m, J };
  }, [KIND, SECS]);
  console.log(JSON.stringify(r)); if (errs.length) console.log(errs.slice(0, 3));
  await browser.close();
})();
