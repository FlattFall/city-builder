// Città densa come quella della foto dell'utente (01/12: vie parallele con due file di case, traverse, stop): cerca il primo blocco.
// Città del traffic-test per tanto tempo: cerca il primo blocco a un incrocio e dice cosa aspettano le auto.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/dense-test.js [secondi]  (SHOT=file.png foto alla fine)
const path = require('path');
const { chromium } = require('playwright');
const STRESS = +(process.env.STRESS || 0);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.click('#m-new'); await page.click('#m-size-128');
  await page.waitForFunction(() => game.started);
  const info = await page.evaluate(S => {
    ACCIDENT.maxChance = 0; WATER.required = false; CRIME.minPop = 1e9;
    if (S) { TRIPS.cycle /= S; TRIPS.carsPerRes *= S; TRIPS.maxCars *= S; }
    happyBlocksArrival = () => false; HAPPY.leave = -1e9;   // nella prova la gente arriva sempre e non se ne va (manca acqua, corrente...)
    let spot = null, N = game.size;
    for (let seed = 1; seed <= 60 && !spot; seed++) {
      newGame(seed, 128); unlockAll(); game.money = 1e8; N = game.size;
      for (const k of game.pathKeys) { const x = k % N, y = (k - x) / N, t = game.map[y][x]; if (!t.main || new Set(cornerHeights(x, y)).size > 1 || t.bridge) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const nx = x + dx, ny = y + dy; if (inMap(nx, ny) && game.map[ny][nx].main) continue; let ok = true;
          for (let j = 1; j <= 26 && ok; j++) for (let i = -13; i <= 13 && ok; i++) { const xx = x + dx * j + (dy ? i : 0), yy = y + dy * j + (dx ? i : 0); if (!inMap(xx, yy) || xx < 2 || yy < 2 || xx > N - 3 || yy > N - 3) { ok = false; break; } const q = game.map[yy][xx]; if (q.path || q.building || q.type === T.WATER) ok = false; }
          if (ok) { spot = { x, y, dx, dy }; break; } }
        if (spot) break; }
    }
    if (!spot) return null;
    const { x, y, dx, dy } = spot, at = (j, i) => [x + dx * j + (dy ? i : 0), y + dy * j + (dx ? i : 0)];
    for (let j = 1; j <= 26; j++) for (let i = -13; i <= 13; i++) { const [xx, yy] = at(j, i); Object.assign(game.map[yy][xx], { elev: game.map[y][x].elev, type: T.GRASS, tree: false }); }
    // strada dalla principale, poi vie parallele (ogni 3 tile: via, due file di case) e traverse ogni 7
    for (let j = 1; j <= 25; j++) useTool('road', ...at(j, 0));
    const streets = [3, 6, 9, 12, 15, 18, 21, 24];
    for (const j of streets) for (let i = -12; i <= 12; i++) useTool('road', ...at(j, i));
    for (const i of [-12, -7, 7, 12]) for (let j = 3; j <= 24; j++) useTool('road', ...at(j, i));
    let houses = 0; game.rotation = 0;
    const big = [];
    for (const kind of ['supermarket', 'factory', 'school', 'supermarket']) { let done = false;
      for (let j = 4; j <= 23 && !done; j++) for (let i = -11; i <= 11 && !done; i++) for (let r = 0; r < 4 && !done; r++) { if (Math.abs(i) < 2) continue; game.rotation = r; if ((kind !== 'supermarket' || big.length < 2 || j > 15) && useTool(kind, ...at(j, i)).ok) { done = true; big.push(kind); } } }
    for (let j = 1; j <= 25; j++) for (let i = -12; i <= 12; i++) { const [xx, yy] = at(j, i); if (!game.map[yy][xx].path && !game.map[yy][xx].building && useTool('house', xx, yy).ok) houses++; }
    game.rotation = 0;
    const [cx, cy] = at(12, 0); cam.zi = 3; cam.x = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy][cx].elev * STEP) * zoomLevel();
    requestDraw();
    if (!roadLinked(...at(1, 0), (DIRS.findIndex(D => D.dx === -dx && D.dy === -dy)))) return { spot, houses, big, err: 'non collegata alla principale' };
    const tr = (a, b) => !!findRoute([[...at(...a), 0]], [[...at(...b), 0]]);
    const links = (j, i) => { const [xx, yy] = at(j, i); return [0, 1, 2, 3].map(d => roadLinked(xx, yy, d) ? 1 : 0).join('') + ':' + game.map[yy][xx].path + ':' + game.map[yy][xx].elev; };
    return { spot, houses, big, r: [tr([1, 0], [3, 0]), tr([1, 0], [3, 5]), tr([3, 0], [3, 3]), tr([1, 0], [6, 0])], l: [links(1, 0), links(2, 0), links(3, 0), links(3, 1), links(3, 2), links(4, 0)] };
  }, STRESS);
  console.log('citta:', JSON.stringify(info));
  const SECS = +(process.argv[2] || 1800);
  const r = await page.evaluate(SECS => {
    let crossHit = 0, maxStuck = 0, stuckSum = 0, maxCars = 0, samples = 0;
    for (let i = 0; i < SECS * 10; i++) {
      simUpdate(0.1);
      if (i % 10) continue;
      const stuck = vehicles.filter(v => (v.jWait || 0) > 30 || (v.waited || 0) > 30);
      if (stuck.length && !window.__chain) {   // la catena di chi aspetta chi, fino alla testa
        const ch = []; let q = stuck[0], seen = new Set();
        while (q && !seen.has(q) && ch.length < 40) { seen.add(q); const p = vehiclePos(q), a = q._ap;
          ch.push({ kind: q.kind, at: [+p.mx.toFixed(2), +p.my.toFixed(2), p.layer || 0], dir: vehicleDir(q), w: +(q.waited || 0).toFixed(1), jw: +(q.jWait || 0).toFixed(1), force: +(q.force || 0).toFixed(1), grant: q.jGrant || 0, inJ: q._in ? q._in.type + q._in.tiles.size : '', ap: a ? { type: a.J.type, d: a.d, out: moveOut(q, a), rem: +a.rem.toFixed(2), inside: a.J.inside, holders: [...a.J.holders].map(h => { const hp = vehiclePos(h), bb = h.blockBy, bp = bb && vehiclePos(bb); return [h.jDir, h.jOut, +hp.mx.toFixed(2), +hp.my.toFixed(2), +(h.waited || 0).toFixed(1), bb ? [+bp.mx.toFixed(2), +bp.my.toFixed(2), vehicleDir(bb), +(bb.jWait || 0).toFixed(1), bb.jGrant || 0, bb._ap ? bb._ap.J.id : 0, bb === q] : null]; }), app: a.J.app.map(o => [o._ap.d, moveOut(o, o._ap), +o._ap.rem.toFixed(2), +(o.waited || 0).toFixed(1), +(o.jWait || 0).toFixed(1)]) } : null });
          let nx = q.blockBy; if (!nx && a && a.J) nx = [...a.J.holders].find(h => h !== q && !seen.has(h)) || [...a.J.holders].find(h => h !== q);
          ch[ch.length - 1].J = a && a.J ? { id: a.J.id, type: a.J.type, hold: [...a.J.holders].map(h => [+vehiclePos(h).mx.toFixed(2), +vehiclePos(h).my.toFixed(2), h.jDir, h.jOut]) } : null;
          ch[ch.length - 1].inId = q._in ? q._in.id : 0;
          if (a && a.J) { const e = { ex: exitFree(q, a), can: canEnter(q, a), cls: a.cls, top: a.J.top, out: moveOut(q, a) }; e.app = a.J.app.filter(o => o !== q).map(o => [o._ap.d, moveOut(o, o._ap), o._ap.cls, +o._ap.rem.toFixed(2), coming(o)]); ch[ch.length - 1].why = e; }
          q = nx; }
        window.__chain = { t: i / 10, ch, loop: !!q && seen.has(q) };
      }
      if (stuck.length && !window.__stuck) {   // primo blocco: cosa aspettano
        window.__stuck = { t: i / 10, n: stuck.length, list: stuck.slice(0, 6).map(v => { const a = v._ap, J = a ? a.J : v._in; return { kind: v.kind, at: [+vehiclePos(v).mx.toFixed(2), +vehiclePos(v).my.toFixed(2)], jWait: +(v.jWait || 0).toFixed(1), waited: +(v.waited || 0).toFixed(1), d: a && a.d, out: a && moveOut(v, a), J: J && { type: J.type, tiles: J.tiles.size, inside: J.inside, holders: [...J.holders].map(h => [h.jDir, h.jOut, +vehiclePos(h).mx.toFixed(1), +vehiclePos(h).my.toFixed(1), +(h.waited || 0).toFixed(1)]) , app: J.app.map(o => [o._ap.d, moveOut(o, o._ap), +o._ap.rem.toFixed(2), +(o.waited || 0).toFixed(1), +(o.jWait || 0).toFixed(1)]) }, blockBy: v.blockBy && [+vehiclePos(v.blockBy).mx.toFixed(2), +vehiclePos(v.blockBy).my.toFixed(2), +(v.blockBy.jWait||0).toFixed(1)] }; }) };
      }

      { const ps = vehicles.filter(v => v.kind !== 'ship').map(v => [v, vehiclePos(v)]);
        for (let x = 0; x < ps.length; x++) for (let y = x + 1; y < ps.length; y++) { const [a, p] = ps[x], [b, q] = ps[y];
          if ((p.layer || 0) !== (q.layer || 0) || Math.hypot(p.mx - q.mx, p.my - q.my) > 0.3) continue;
          if (!junctionAt(Math.floor(p.mx), Math.floor(p.my))) continue;
          const da = vehicleDir(a), db = vehicleDir(b); if (da === db) continue;
          crossHit++; if (!window.__hit) window.__hit = [[+p.mx.toFixed(2), +p.my.toFixed(2), da, a.jDir, a.jOut, a.jGrant], [+q.mx.toFixed(2), +q.my.toFixed(2), db, b.jDir, b.jOut, b.jGrant]]; } }
      maxStuck = Math.max(maxStuck, stuck.length); stuckSum += stuck.length; samples++; maxCars = Math.max(maxCars, vehicles.length);
    }
    const hs = [...game.buildings.values()].filter(isHome); return { crossHit, hit: window.__hit, homes: hs.length, unreach: hs.filter(b => b.unreachable).length, full: hs.filter(b => b.residents >= houseCap(b)).length, cap: hs.reduce((a, b) => a + houseCap(b), 0), arriving: vehicles.filter(v => v.arrival).length, pop: game.population, maxCars, maxStuck, avgStuck: +(stuckSum / samples).toFixed(2), stuckEnd: vehicles.filter(v => (v.jWait || 0) > 30 || (v.waited || 0) > 30).length, red: game.traffic.red, first: window.__stuck, chain: window.__chain };
  }, SECS);
  console.log(JSON.stringify(r, null, 0));
  if (process.env.SHOT) { await page.evaluate(() => { document.querySelectorAll('body > *:not(canvas)').forEach(e => e.style.display = 'none'); drawFrame(); }); await page.screenshot({ path: process.env.SHOT }); }
  if (errors.length) console.log(errors);
  await browser.close();
})();
