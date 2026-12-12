// Prova delle code: 8 case vicino alla strada principale, simulazione e misura delle auto ferme. Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/queue-test.js [casa] [secondi]
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(path.join(__dirname, '..', '..'), 'index.html')); await page.waitForTimeout(300);
  const KIND = process.argv[2] || 'house', SECS = +(process.argv[3] || 900), COUNT = +(process.argv[4] || 8);
  if (process.env.GRID === '1') await page.evaluate(() => { window.__grid = true; });
  if (process.env.VARIED === '1') await page.evaluate(() => { window.__varied = true; });
  const r = await page.evaluate(([KIND, SECS, COUNT]) => {
    game.started = true; document.getElementById("menu").hidden = true; menuIsOpen = () => false;
    ACCIDENT.maxChance = 0; WATER.required = false; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    let spot = null, N;
    for (let seed = 1; seed <= 40 && !spot; seed++) {
      newGame(seed, 128); game.started = true; unlockAll(); game.money = 1e8; N = game.size;
      for (const k of game.pathKeys) { const x = k % N, y = (k - x) / N, t = game.map[y][x]; if (!t.main) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const nx = x + dx, ny = y + dy; if (inMap(nx, ny) && game.map[ny][nx].main) continue; let ok = true;
          for (let j = 1; j <= 15 && ok; j++) for (let i = -10; i <= 10 && ok; i++) { const xx = x + dx * j + (dy ? i : 0), yy = y + dy * j + (dx ? i : 0); if (!inMap(xx, yy)) { ok = false; break; } const q = game.map[yy][xx]; if (q.path || q.building || q.type === T.WATER || Math.abs(q.elev - t.elev) > 1 || !isBuildable(q)) ok = false; }
          if (ok) { spot = { x, y, dx, dy }; break; } }
        if (spot) break; }
    }
    const { x, y, dx, dy } = spot, at = (j, i) => [x + dx * j + (dy ? i : 0), y + dy * j + (dx ? i : 0)];
    for (let j = 1; j <= 15; j++) for (let i = -10; i <= 10; i++) { const [xx, yy] = at(j, i); if (inMap(xx, yy) && !game.map[yy][xx].path) Object.assign(game.map[yy][xx], { elev: game.map[y][x].elev, type: T.GRASS }); }   // spiano: niente dislivelli che staccano le strade
    const GRID = !!window.__grid;
    for (let j = 1; j <= 13; j++) useTool('road', ...at(j, 0));
    for (const j of [6, 12]) for (let i = -8; i <= 8; i++) if (i) useTool('road', ...at(j, i));
    if (GRID) {   // reticolo: altre strade ogni 4 tile (tanti incroci, come le città dei giocatori)
      for (const i of [-8, -4, 4, 8]) for (let j = 2; j <= 13; j++) useTool('road', ...at(j, i));
      for (const j of [2, 9]) for (let i = -8; i <= 8; i++) useTool('road', ...at(j, i));
    }
    // COUNT case lungo le traverse (8 di base)
    let n = 0; const w = BUILDINGS[KIND].w;
    const spots = [[2, 1], [2, -w], [7, 1], [7, -w], [7, 2 + w], [7, -1 - 2 * w], [13, 1], [13, -w]];
    for (const j of [5, 7, 11, 13]) for (let i = 2; i <= 8; i += w + 1) spots.push([j, i], [j, -i - w + 1]);
    for (const [j, i] of spots) { if (n >= COUNT) break; for (let r = 0; r < 4; r++) { game.rotation = r; if (useTool(KIND, ...at(j, i)).ok) { n++; break; } } }
    if (window.__varied) {   // città più varia: un viale di traverso e la catena fattoria -> fabbrica -> magazzino -> supermercato (furgoni)
      game.roadDrag = { x: at(15, -10)[0], y: at(15, -10)[1] }; game.hover = { x: at(15, 10)[0], y: at(15, 10)[1] }; setTool('avenue'); buildRoadLine(currentLinePlan()); game.roadDrag = null;
      for (let j = 13; j <= 15; j++) useTool('road', ...at(j, 0));
    }
    for (const kind of (window.__varied ? ['supermarket', 'factory', 'warehouse', 'farm', 'school', 'bakery'] : ['supermarket', 'factory'])) { let done = false; for (let j = 1; j <= 13 && !done; j++) for (let i = -8; i <= 8 && !done; i++) for (let r = 0; r < 4 && !done; r++) { game.rotation = r; if (useTool(kind, ...at(j, i)).ok) done = true; } }
    if (window.__varied) {
      const B = k => [...game.buildings.values()].find(b => b.kind === k);
      const farm = B('farm'), fac = B('factory'), wh = B('warehouse'), sm = B('supermarket'), bk = B('bakery');
      if (game.fieldMode) exitFieldMode();
      if (farm && fac) { farm.store = { wheat: 200 }; farm.dests = [fac.id]; }
      if (fac && wh) fac.dests = [wh.id];
      if (wh) wh.dests = [sm, bk].filter(Boolean).map(b => b.id);
      if (bk && sm) bk.dests = [sm.id];
    }
    let maxStop = 0, maxWait = 0, tMax = 0, stopSum = 0, samples = 0, maxCars = 0, grants = 0, grantWait = 0;
    const og = canEnter; canEnter = function (v, a) { const r = og.apply(this, arguments); if (r) { grants++; grantWait += v.jWait || 0; } return r; };
    for (let i = 0; i < SECS * 10; i++) {
      simUpdate(0.1);
      if (i % 10) continue;
      const st = vehicles.filter(v => v.kind === 'car' && ((v.waited || 0) > 0.5 || (v.jWait || 0) > 0.5));
      const ws = vehicles.map(v => v.jWait || 0); const mw = Math.max(0, ...ws);
      if (st.length > maxStop) { maxStop = st.length; tMax = i / 10; }
      maxWait = Math.max(maxWait, mw); stopSum += st.length; samples++; maxCars = Math.max(maxCars, vehicles.length);
      const stuck = vehicles.filter(v => (v.jWait || 0) > 30 || (v.waited || 0) > 30);
      if (stuck.length && !window.__stuck) {   // primo blocco: cosa aspettano
        window.__stuck = { t: i / 10, n: stuck.length, list: stuck.slice(0, 6).map(v => { const a = v._ap, J = a ? a.J : v._in; return { kind: v.kind, at: [+vehiclePos(v).mx.toFixed(2), +vehiclePos(v).my.toFixed(2)], jWait: +(v.jWait || 0).toFixed(1), waited: +(v.waited || 0).toFixed(1), d: a && a.d, out: a && moveOut(v, a), J: J && { type: J.type, tiles: J.tiles.size, inside: J.inside, holders: [...J.holders].map(h => [h.jDir, h.jOut, +vehiclePos(h).mx.toFixed(1), +vehiclePos(h).my.toFixed(1), +(h.waited || 0).toFixed(1)]) , app: J.app.map(o => [o._ap.d, moveOut(o, o._ap), +o._ap.rem.toFixed(2), +(o.waited || 0).toFixed(1), +(o.jWait || 0).toFixed(1)]) }, blockBy: v.blockBy && [+vehiclePos(v.blockBy).mx.toFixed(2), +vehiclePos(v.blockBy).my.toFixed(2), +(v.blockBy.jWait||0).toFixed(1)] }; }) };
      }
    }
    const m = game.trips ? (game.trips.last || game.trips.cur) : null;
    const J = junctionData().list.map(J => J.type);
    const homes = [...game.buildings.values()].filter(isHome); window.__dbg = { unreach: homes.filter(b => b.unreachable).length, noAcc: homes.filter(b => !accessTiles(b).length).length, happyBlock: homes.filter(b => happyBlocksArrival(b)).length, happy: game.happy };
    return { stuck: window.__stuck, stuckEnd: vehicles.filter(v => (v.jWait || 0) > 30 || (v.waited || 0) > 30).length, dbg: window.__dbg, avgJWait: +(grantWait / Math.max(1, grants)).toFixed(2), grants, houses: n, pop: game.population, cap: [...game.buildings.values()].filter(isHome).reduce((s, b) => s + houseCap(b), 0), maxStop, tMax, avgStop: +(stopSum / samples).toFixed(1), maxWait: +maxWait.toFixed(1), maxCars, cars: vehicles.length, red: game.traffic && game.traffic.red, modes: m, J };
  }, [KIND, SECS, COUNT]);
  if (process.env.SHOT) {
    await page.evaluate(zi => { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
      const h = [...game.buildings.values()].find(isHome); cam.zi = zi; const z = zoomLevel(); cam.x = view.w / 2 - (h.ax - h.ay) * TW / 2 * z; cam.y = view.h / 2 - ((h.ax + h.ay) * TH / 2 - game.map[h.ay][h.ax].elev * STEP) * z; game.tool = 'hand'; game.hover = null; requestDraw(); drawFrame(); }, +(process.env.ZI || 2));
    await page.screenshot({ path: process.env.SHOT });
  }
  console.log(JSON.stringify(r)); if (errs.length) console.log(errs.slice(0, 3));
  await browser.close();
})();
