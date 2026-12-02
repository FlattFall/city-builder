// Città del traffic-test per tanto tempo: cerca il primo blocco a un incrocio e dice cosa aspettano le auto.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/jam-test.js [secondi]
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.click('#m-new'); await page.click('#m-size-128');
  await page.waitForFunction(() => game.started);
  const info = await page.evaluate(() => {
    ACCIDENT.maxChance = 0; WATER.required = false; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    unlockAll(); game.money = 1e7;
    // tile della strada principale con un'area piatta e libera a lato
    let spot = null, N = game.size;
    for (let seed = 1; seed <= 40 && !spot; seed++) {
    newGame(seed, 128); unlockAll(); game.money = 1e7; N = game.size;
    for (const k of game.pathKeys) {
      const x = k % N, y = (k - x) / N, t = game.map[y][x];
      if (!t.main) continue;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        let ok = true;
        for (let j = 1; j <= 11 && ok; j++) for (let i = -6; i <= 6 && ok; i++) {
          const xx = x + dx * j + (dy ? i : 0), yy = y + dy * j + (dx ? i : 0);
          if (!inMap(xx, yy)) { ok = false; break; }
          const q = game.map[yy][xx];
          if (q.path || q.building || q.type === T.WATER || Math.abs(q.elev - t.elev) > 1 || !isBuildable(q)) ok = false;
        }
        if (ok) { spot = { x, y, dx, dy }; break; }
      }
      if (spot) break;
    }
    }
    if (!spot) return null;
    const { x, y, dx, dy } = spot, at = (j, i) => [x + dx * j + (dy ? i : 0), y + dy * j + (dx ? i : 0)];
    // strada che parte dalla principale, poi due traverse
    for (let j = 1; j <= 11; j++) useTool('road', ...at(j, 0));
    for (const j of [4, 9]) for (let i = -6; i <= 6; i++) if (i) useTool('road', ...at(j, i));
    // case lungo le strade
    let houses = 0;
    for (const j of [3, 5, 8, 10]) for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1 && useTool('house', ...at(j, i)).ok) houses++;
    for (let j = 1; j <= 3; j++) for (const i of [-1, 1]) if (useTool('house', ...at(j, i)).ok) houses++;
    // un supermercato e un'azienda per avere lavoro e negozi
    game.rotation = 0;
    for (const [j, i] of [[10, 3], [10, -4], [5, 4], [3, -4]]) { const [bx, by] = at(j, i); for (const k of ['supermarket', 'factory', 'school', 'park']) { /* uno per tipo */ } }
    const big = [];
    for (const kind of ['supermarket', 'factory', 'school']) {
      let done = false;
      for (let j = 1; j <= 11 && !done; j++) for (let i = -6; i <= 6 && !done; i++) for (let r = 0; r < 4 && !done; r++) {
        game.rotation = r; const [bx, by] = at(j, i);
        if (useTool(kind, bx, by).ok) { done = true; big.push(kind); }
      }
    }
    game.rotation = 0;
    centerCamera();
    const [cx, cy] = at(6, 0); cam.x = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - (cx + cy) * TH / 2 * zoomLevel();
    requestDraw();
    return { spot, houses, big: [...game.buildings.values()].filter(b => b.kind !== 'house').map(b => b.kind).join(',') };
  });
  const SECS = +(process.argv[2] || 1800);
  const r = await page.evaluate(SECS => {
    let maxStuck = 0, stuckSum = 0, maxCars = 0, samples = 0;
    for (let i = 0; i < SECS * 10; i++) {
      simUpdate(0.1);
      if (i % 10) continue;
      const stuck = vehicles.filter(v => (v.jWait || 0) > 30 || (v.waited || 0) > 30);
      if (stuck.length && !window.__chain) {   // la catena di chi aspetta chi, fino alla testa
        const ch = []; let q = stuck[0], seen = new Set();
        while (q && !seen.has(q) && ch.length < 20) { seen.add(q); const p = vehiclePos(q), a = q._ap;
          ch.push({ kind: q.kind, at: [+p.mx.toFixed(2), +p.my.toFixed(2), p.layer || 0], dir: vehicleDir(q), w: +(q.waited || 0).toFixed(1), jw: +(q.jWait || 0).toFixed(1), force: +(q.force || 0).toFixed(1), grant: q.jGrant || 0, inJ: q._in ? q._in.type + q._in.tiles.size : '', ap: a ? { type: a.J.type, d: a.d, out: moveOut(q, a), rem: +a.rem.toFixed(2), inside: a.J.inside, holders: [...a.J.holders].map(h => { const hp = vehiclePos(h), bb = h.blockBy, bp = bb && vehiclePos(bb); return [h.jDir, h.jOut, +hp.mx.toFixed(2), +hp.my.toFixed(2), +(h.waited || 0).toFixed(1), bb ? [+bp.mx.toFixed(2), +bp.my.toFixed(2), vehicleDir(bb), +(bb.jWait || 0).toFixed(1), bb.jGrant || 0, bb._ap ? bb._ap.J.id : 0, bb === q] : null]; }), app: a.J.app.map(o => [o._ap.d, moveOut(o, o._ap), +o._ap.rem.toFixed(2), +(o.waited || 0).toFixed(1), +(o.jWait || 0).toFixed(1)]) } : null });
          q = q.blockBy; }
        window.__chain = { t: i / 10, ch, loop: !!q && seen.has(q) };
      }
      if (stuck.length && !window.__stuck) {   // primo blocco: cosa aspettano
        window.__stuck = { t: i / 10, n: stuck.length, list: stuck.slice(0, 6).map(v => { const a = v._ap, J = a ? a.J : v._in; return { kind: v.kind, at: [+vehiclePos(v).mx.toFixed(2), +vehiclePos(v).my.toFixed(2)], jWait: +(v.jWait || 0).toFixed(1), waited: +(v.waited || 0).toFixed(1), d: a && a.d, out: a && moveOut(v, a), J: J && { type: J.type, tiles: J.tiles.size, inside: J.inside, holders: [...J.holders].map(h => [h.jDir, h.jOut, +vehiclePos(h).mx.toFixed(1), +vehiclePos(h).my.toFixed(1), +(h.waited || 0).toFixed(1)]) , app: J.app.map(o => [o._ap.d, moveOut(o, o._ap), +o._ap.rem.toFixed(2), +(o.waited || 0).toFixed(1), +(o.jWait || 0).toFixed(1)]) }, blockBy: v.blockBy && [+vehiclePos(v.blockBy).mx.toFixed(2), +vehiclePos(v.blockBy).my.toFixed(2), +(v.blockBy.jWait||0).toFixed(1)] }; }) };
      }

      maxStuck = Math.max(maxStuck, stuck.length); stuckSum += stuck.length; samples++; maxCars = Math.max(maxCars, vehicles.length);
    }
    return { pop: game.population, maxCars, maxStuck, avgStuck: +(stuckSum / samples).toFixed(2), stuckEnd: vehicles.filter(v => (v.jWait || 0) > 30 || (v.waited || 0) > 30).length, red: game.traffic.red, first: window.__stuck, chain: window.__chain };
  }, SECS);
  console.log(JSON.stringify(r, null, 0));
  if (errors.length) console.log(errors);
  await browser.close();
})();
