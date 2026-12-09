// Volo da un aeroporto all'altro: due aeroporti girati in modo diverso, un aereo passeggeri e uno cargo con la
// destinazione sull'altro aeroporto. Controlla il giro completo (decollo, volo sopra la mappa, atterraggio, piazzola
// dell'altro aeroporto, ritorno), la merce consegnata e fa le foto di ogni fase.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/airport-flight-test.js [cartella]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/apflight';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 680 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const setup = await page.evaluate(() => {
    newGame(4242, 256); unlockAll(); game.started = true; closeMenu(); game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    const flat = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (!inMap(x, y)) continue; const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.type = T.GRASS; t.elev = 3; t.bridge = null; t.main = false; } };
    flat(30, 30, 140, 120);
    game.rotation = 0; const ra = useTool('airport', 40, 40); game.rotation = 1; const rb = useTool('airport', 95, 85);
    const A = game.map[40][40].building, B = game.map[85][95].building;
    if (!A || !B) return { err: JSON.stringify([ra, rb]) };
    const g = Object.keys(GOODS).find(k => GOODS[k].price);
    A.outbox = { [g]: 80 }; A.waiting = 200; B.waiting = 200;
    airportBuy(A, 'pax'); airportBuy(A, 'cargo');
    for (const p of A.planes) { p.dest = B.id; p.active = true; }
    window.__A = A; window.__B = B; window.__g = g;
    window.aimW = (wx, wy, h, zi) => { cam.zi = zi; const z = zoomLevel(); cam.x = view.w / 2 - (wx - wy) * TW / 2 * z; cam.y = view.h / 2 - ((wx + wy) * TH / 2 - h * STEP) * z; };
    return { A: A.id, B: B.id };
  });
  if (setup.err) { console.log('aeroporti non piazzati', setup.err); process.exit(1); }
  const log = [], shots = [];
  let prev = '';
  const want = new Set(['taxiOut', 'climb', 'cruise', 'approachB', 'parkedB', 'climbB', 'cruiseHome', 'parkedHome']);
  for (let i = 0; i < 9000; i++) {
    const s = await page.evaluate(() => {
      for (let k = 0; k < 4; k++) { __A.workers = 12; __B.workers = 12; __A.waiting = Math.max(__A.waiting, 100); __B.waiting = Math.max(__B.waiting, 100); simUpdate(0.05); }
      const p = __A.planes[0], r = AIR_RUN.get(p.id);
      const c = __A.planes[1], rc = AIR_RUN.get(c.id);
      let w = null;
      if (r.world) w = [r.wu, r.wv, r.wz / (STEP / SLOPE_LZ)];
      else { const b = game.buildings.get(r.at); const q = airToWorld(b, r.u, r.v); w = [q[0], q[1], airBase(b) + (r.zt || 0) / (STEP / SLOPE_LZ)]; }
      return { st: r.state, at: r.at === __A.id ? 'A' : r.at === __B.id ? 'B' : '-', w, cst: rc.state, cat: rc.at === __A.id ? 'A' : rc.at === __B.id ? 'B' : '-', storeB: sumOf(__B.store), arrB: __B.arrived || 0, arrA: __A.arrived || 0 };
    });
    const key = s.st + s.at;
    if (key !== prev) { log.push(`${(i * 0.2).toFixed(0)}s passeggeri: ${s.st} @${s.at} · cargo: ${s.cst} @${s.cat} · deposito B ${s.storeB} · arrivati A ${s.arrA} B ${s.arrB}`); prev = key; }
    let tag = null;
    if (s.st === 'taxiOut' && s.at === 'A') tag = 'taxiOut';
    if (s.st === 'climb' && s.at === 'A' && s.w[2] > 4.6) tag = 'climb';
    if (s.st === 'cruise' && s.at === '-' && log.filter(l => l.includes('@B')).length === 0) tag = 'cruise';
    if (s.st === 'approach' && s.at === 'B' && s.w[2] < 4.2) tag = 'approachB';
    if (s.st === 'parked' && s.at === 'B') tag = 'parkedB';
    if (s.st === 'climb' && s.at === 'B' && s.w[2] > 4.6) tag = 'climbB';
    if (s.st === 'cruise' && log.some(l => l.includes('parked @B'))) tag = 'cruiseHome';
    if (s.st === 'parked' && s.at === 'A' && log.some(l => l.includes('@B'))) tag = 'parkedHome';
    if (tag && want.has(tag)) {
      want.delete(tag);
      const zi = tag.startsWith('parked') ? 5 : 3;
      await page.evaluate(([w, zi]) => { aimW(w[0], w[1], w[2], zi); requestDraw(); drawFrame(); }, [s.w, zi]);
      const f = path.join(OUT, 'volo-' + tag + '.png'); await page.screenshot({ path: f }); shots.push(f);
    }
    if (s.st === 'parked' && s.at === 'A' && s.cst === 'parked' && s.cat === 'A' && log.some(l => l.includes('parked @B')) && log.some(l => l.includes('cargo: parked @B'))) break;
  }
  const fin = await page.evaluate(() => ({ storeB: { ...__B.store }, outA: { ...__A.outbox }, money: game.money, flights: __A.planes.map(p => p.flights) }));
  console.log(log.join('\n'));
  console.log('fine:', JSON.stringify(fin));
  if (errs.length) console.log('ERRORI:', errs.slice(0, 5));
  console.log(shots.join('\n'));
  await browser.close();
})();
