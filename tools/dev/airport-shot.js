// Aeroporto nel gioco: le 4 rotazioni con gli aerei al gate, poi un volo (rullaggio, decollo, atterraggio).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/airport-shot.js cartella [zoomIndex]
//   ROTS=0,1,2,3 (rotazioni)   FLIGHT=1 (foto di un volo con la rotazione 0)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/aeroporto';
const ZI = +(process.argv[3] || 3);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    newGame(12345, 128); unlockAll(); game.started = true; if (typeof closeMenu === 'function') closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    window.prepAirport = (r) => {
      const x0 = 40, y0 = 40;
      for (let y = y0 - 14; y < y0 + 22; y++) for (let x = x0 - 40; x < x0 + 52; x++) {
        if (!inMap(x, y)) continue;
        const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
        t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.type = T.GRASS; t.elev = 3; t.bridge = null; t.main = false;
      }
      AIR_RUN.clear(); vehicles.length = 0; peds.length = 0;
      game.rotation = r;
      const res = useTool('airport', x0, y0);
      if (!res.ok) throw new Error('aeroporto non piazzato: ' + JSON.stringify(res));
      const b = game.map[y0][x0].building;
      const D = dimsOf(b);
      for (let x = x0 - 1; x <= x0 + D.w; x++) useTool('road', x, y0 - 1);
      b.workers = 12; b.waiting = 200; b.store = { [Object.keys(GOODS).find(g => GOODS[g].price)]: 80 };
      airportBuy(b, 'pax'); airportBuy(b, 'pax'); airportBuy(b, 'cargo');
      window.__ap = b;
      game.tool = 'hand'; game.hover = null; game.selected = null;
      return { x0, y0, w: D.w, h: D.h };
    };
    window.aim = (cx, cy, zi) => { cam.zi = zi; const z = zoomLevel(); cam.x = view.w / 2 - (cx - cy) * TW / 2 * z; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP - 10) * z; };
  });
  const shots = [];
  const rots = (process.env.ROTS || '0,1,2,3').split(',').map(Number);
  for (const r of rots) {
    const g = await page.evaluate(r => prepAirport(r), r);
    await page.evaluate(([g, zi]) => { aim(g.x0 + g.w / 2, g.y0 + g.h / 2, zi); requestDraw(); drawFrame(); }, [g, ZI]);
    await page.waitForTimeout(250);
    await page.evaluate(() => { requestDraw(); drawFrame(); });
    const f = path.join(OUT, 'aeroporto-r' + (r + 1) + '.png');
    await page.screenshot({ path: f }); shots.push(f);
  }
  if (process.env.FLIGHT) {
    const g = await page.evaluate(r => prepAirport(r), +(process.env.FROT || 0));
    await page.evaluate(() => { for (const p of __ap.planes) { p.active = true; } game.speed = 1; });
    // avanti nel tempo a passi e foto nei momenti giusti (stato del primo aereo che si muove)
    const want = ['push', 'taxiOut', 'roll', 'climb', 'approach', 'landroll', 'taxiIn'];
    const got = new Set();
    for (let i = 0; i < 4000 && got.size < want.length; i++) {
      const st = await page.evaluate(() => { for (let k = 0; k < 5; k++) { __ap.workers = 12; __ap.waiting = Math.max(__ap.waiting, 150); simUpdate(0.1); } const p = __ap.planes.find(p => { const r = AIR_RUN.get(p.id); return r && !['parked', 'away', 'inbound'].includes(r.state); }); const r = p && AIR_RUN.get(p.id); return r ? { s: r.state, u: r.u, zt: r.zt } : null; });
      if (!st || got.has(st.s)) continue;
      if (st.s === 'climb' && st.zt < 0.6) continue;
      if (st.s === 'approach' && st.u < -6) continue;
      got.add(st.s);
      await page.evaluate(([g, zi]) => { aim(g.x0 + g.w / 2 + (window.__ap && 0), g.y0 + g.h / 2, zi); requestDraw(); drawFrame(); }, [g, ZI]);
      const f = path.join(OUT, 'volo-' + st.s + '.png');
      await page.screenshot({ path: f }); shots.push(f);
    }
    console.log('fasi:', [...got].join(','));
  }
  if (errs.length) console.log('ERRORI:', errs.slice(0, 5));
  console.log(shots.join('\n'));
  await browser.close();
})();
