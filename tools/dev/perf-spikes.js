// Ciclo vero del gioco (requestAnimationFrame): tempi dei fotogrammi (mediana, 95°, 99°, peggiore), del passo di simulazione
// e del disegno, e cosa c'è dentro i fotogrammi peggiori. PLACES=case ZS=1,2,3 SECS=20 SPEED=1|5 ROOT=altra-copia
const path = require('path'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noAutosave = true; window.__noEvents = true; });
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(600);
  await page.evaluate(require(path.resolve(ROOT, 'tools/dev/perf-town.js')));
  const T = await page.evaluate(() => __town);
  const spots = { servizi: [T.X0 + 20, T.rows[2] - 3], case: [T.HX + 30, T.Y0 + 30], aeroporto: T.AP, mare: [T.X0 + 20, T.SY + 2] };
  await page.evaluate(() => { window.__keep = window.__keep || (() => {}); for (let i = 0; i < 600; i++) { simUpdate(0.1); if (i % 100 === 0) __keep(); } __keep(); });
  for (const pl of (process.env.PLACES || 'case').split(',')) for (const zi of (process.env.ZS || '2').split(',').map(Number)) {
    const r = await page.evaluate(async ([cx, cy, zi, secs, speed]) => {
      setTool('hand'); game.hover = null; game.selected = null; game.speed = speed;
      cam.zi = zi; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy | 0][cx | 0].elev * STEP) * z);
      requestDraw(); await new Promise(r => setTimeout(r, 2500));
      let sim = 0, draw = 0, steps = 0; const names = {};
      const wrap = (n, grp) => { const f = window[n]; if (typeof f !== 'function') return; window[n] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; if (grp === 's') { sim += d; steps++; } else if (grp === 'd') draw += d; else names[n] = (names[n] || 0) + d; } }; };
      wrap('simUpdate', 's'); wrap('drawFrame', 'd');
      for (const n of ['economyUpdate', 'updateHappiness', 'updateJobs', 'trafficPrepare', 'buildElecNets', 'buildWaterNets', 'pedsUpdate', 'tripsTick', 'updateWater', 'updatePower', 'civicTick', 'pollTick', 'buildBusNet', 'buildTrainNet', 'buildMetroNet', 'parkingUpdate', 'lotsUpdate', 'checkHouseLinks', 'updateSchools', 'protestTick', 'statsTick', 'trainsUpdate', 'airportUpdate', 'updateHud', 'panelLive', 'statsUpdate', 'demandTick', 'updateClock']) wrap(n, 'n');
      const F = []; let last = performance.now();
      await new Promise(done => { const t0 = last; const tick = () => { const now = performance.now(); F.push({ dt: now - last, sim, draw, steps, names: { ...names } }); for (const k in names) names[k] = 0; sim = 0; draw = 0; steps = 0; last = now; if (now - t0 < secs * 1000) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
      const d = F.map(f => f.dt).sort((a, b) => a - b), q = p => d[Math.min(d.length - 1, Math.floor(d.length * p))];
      const worst = F.slice().sort((a, b) => b.dt - a.dt).slice(0, 8).map(f => ({ dt: +f.dt.toFixed(1), sim: +f.sim.toFixed(1), steps: f.steps, draw: +f.draw.toFixed(1), top: Object.entries(f.names).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', ') }));
      const sm = F.filter(f => f.steps).map(f => f.sim / f.steps).sort((a, b) => a - b), dr = F.map(f => f.draw).filter(Boolean).sort((a, b) => a - b);
      return { n: F.length, med: q(0.5), p95: q(0.95), p99: q(0.99), max: d[d.length - 1], simMed: sm[sm.length >> 1], simP95: sm[Math.floor(sm.length * 0.95)], simMax: sm[sm.length - 1], drawMed: dr[dr.length >> 1], drawP95: dr[Math.floor(dr.length * 0.95)], worst };
    }, [...spots[pl], zi, +(process.env.SECS || 20), +(process.env.SPEED || 1)]);
    const f = v => v == null ? '-' : v.toFixed(1);
    console.log(pl + ' zoom ' + [0.5, 1, 2, 3, 4, 6][zi] + ': ' + r.n + ' fotogrammi, mediana ' + f(r.med) + ' ms, 95° ' + f(r.p95) + ', 99° ' + f(r.p99) + ', peggiore ' + f(r.max) + ' | passo di simulazione mediana ' + f(r.simMed) + ' 95° ' + f(r.simP95) + ' peggiore ' + f(r.simMax) + ' | disegno mediana ' + f(r.drawMed) + ' 95° ' + f(r.drawP95));
    for (const w of r.worst) console.log('   ' + JSON.stringify(w));
  }
  await browser.close();
})();
