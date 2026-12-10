// Prova delle auto di casa (parking.js): chi torna a casa in auto la lascia lungo il marciapiede (metà sopra), nel
// posto auto della villa o nel Parcheggio vicino; poi ci risale e riparte. Il Parcheggio nelle 4 rotazioni.
//   NODE_PATH=/opt/npm-tools/node_modules node tools/dev/parking-test.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => {
    const out = {};
    const fresh = () => {
      clearVehicles(); newGame(15, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.money = 1e7; game.speed = 0;
      FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; CRIME.minPop = 1e9; ACCIDENT.maxChance = 0; WATER.required = false;
      for (let y = 25; y < 65; y++) for (let x = 15; x < 95; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
      recount(); tripsTick = () => {}; spawnPed = () => {}; spawnResident = () => {};
    };
    const put = (kind, x, y, rot, look) => { game.rotation = rot || 0; if (look != null) { game.lookNext = game.lookNext || {}; game.lookNext[kind] = look; } const r = useTool(kind, x, y); const b = game.map[y][x].building; if (b && isHome(b)) b.residents = 4; if (b && !isHome(b)) b.workers = jobsOf(b); return r.ok ? b : null; };
    const run = (n, stop) => { for (let i = 0; i < n; i++) { simUpdate(0.1); if (stop && stop()) return i; } return -1; };
    const cars = h => homeCarList(h).map(c => c.type + ':' + c.state);

    // 1. lungo il marciapiede
    fresh();
    for (let x = 22; x < 62; x++) useTool('road', x, 40);
    let mk = put('supermarket', 52, 38, 0), H = put('houseTown', 30, 39, 0, 0);
    out.sent = spawnCommute(mk, H, H, true, 2) === true;
    run(600, () => !vehicles.length);
    const sc = homeCarList(H)[0];
    out.street = !!sc && sc.type === 'street';
    if (sc) {
      const K = kerbInfo(sc.x, sc.y), off = K.alongU ? Math.abs(sc.my - (sc.y + 0.5)) : Math.abs(sc.mx - (sc.x + 0.5));
      out.half = Math.abs(0.5 - off - STREET.kerb) < 0.01 && STREET.kerb < 0.15 + 0.08;   // a cavallo del cordolo (marciapiede 0,15)
      out.near = Math.abs(sc.x - 30) <= 3 && sc.y === 40;
      out.rightSide = sc.d === 0;                                                       // veniva da destra (verso -x): la destra è il lato delle case
    }
    let pmax = 0; run(300, () => { pmax = Math.max(pmax, peds.length); return !peds.length && pmax > 0 && !pk().busy.length; });
    out.walkHome = pmax >= 1 && peds.length === 0;
    out.noSecond = homeParkGoal(H) === null;                                            // la casa ha già la sua auto
    // un'altra auto passa accanto a quella parcheggiata senza fermarsi
    const H2 = put('houseTown', 24, 39, 0, 1);
    spawnCommute(mk, H2, H2, true, 1);
    const v2 = vehicles[vehicles.length - 1]; let stuck = 0, mw = 0;
    run(600, () => { if (v2 && vehicles.includes(v2)) { mw = Math.max(mw, v2.waited || 0); } return !vehicles.length; });
    out.passes = mw < 2 && homeCarList(H2).length === 1;
    // riparte: la gente esce, va all'auto, l'auto va al supermercato
    out.call = homeCarTrip(H, mk, 2) === true;
    let seenPed = false, drove = false;
    run(900, () => { if (peds.length) seenPed = true; if (vehicles.some(v => v.commute)) drove = true; return drove && !vehicles.length; });
    out.leaves = seenPed && drove && homeCarList(H).length === 0 && !!mk._lot && mk._lot.cars.length === 1;
    // strada tolta: l'auto parcheggiata sparisce
    const c2 = homeCarList(H2)[0];
    if (c2) { game.tool = 'demolish'; useTool('demolish', c2.x, c2.y); game.tool = 'hand'; run(3); }
    out.roadGone = !!c2 && homeCarList(H2).length === 0 && pk().list.every(c => c !== c2);

    // 2. villa con il posto auto
    fresh();
    for (let x = 22; x < 62; x++) useTool('road', x, 40);
    mk = put('supermarket', 52, 38, 0);
    const V = put('houseMid', 30, 38, 0, 0);
    out.villaSpot = !!parkOf(V);
    spawnCommute(mk, V, V, true, 2); run(700, () => !vehicles.length && V._lot && V._lot.cars.some(c => c.state === 'parked'));
    out.villa = cars(V).join() === 'lot:parked' && V._lot.cars.length === 1;
    run(200);
    out.villaCall = homeCarTrip(V, mk, 1) === true;
    drove = false; run(900, () => { if (vehicles.some(v => v.commute)) drove = true; return drove && !vehicles.length; });
    out.villaLeaves = drove && homeCarList(V).length === 0 && V._lot.cars.length === 0;

    // 3. Parcheggio nelle 4 rotazioni: la casa vicina ci lascia l'auto
    out.lots = [];
    for (const kind of ['parking', 'parkingMid', 'parkingTower']) for (let r = 0; r < 4; r++) {
      fresh();
      const x0 = 40, y0 = 45, D = dimsOf(kind, r);
      for (let i = -1; i <= D.w; i++) { useTool('road', x0 + i, y0 - 1); useTool('road', x0 + i, y0 + D.h); }
      for (let i = -1; i <= D.h; i++) { useTool('road', x0 - 1, y0 + i); useTool('road', x0 + D.w, y0 + i); }
      for (let x = x0 + D.w; x < 62; x++) useTool('road', x, y0 - 1);
      const P = put(kind, x0, y0, r), Hh = put('houseTown', x0 - 2, y0, 3, 0);
      mk = put('supermarket', 56, y0 - 3, 0);
      const o = { kind, placed: !!P && !!Hh && !!mk };
      if (o.placed) {
        o.goal = (homeParkGoal(Hh) || {}).type;
        spawnCommute(mk, Hh, Hh, true, 2); run(900, () => !vehicles.length && P._lot && P._lot.cars.some(c => c.state === 'parked'));
        o.parked = cars(Hh).join() === 'lot:parked' && !!P._lot && P._lot.cars.length === 1;
        let pm = 0; run(400, () => { pm = Math.max(pm, peds.length); return pm > 0 && !peds.length && !pk().busy.length; });
        o.walked = pm >= 1 && !peds.length;
        o.call = homeCarTrip(Hh, mk, 2) === true;
        let dr = false; run(1200, () => { if (vehicles.some(v => v.commute)) dr = true; return dr && !vehicles.length; });
        o.left = dr && homeCarList(Hh).length === 0 && P._lot.cars.length === 0;
        if (kind !== 'parking') {   // tante auto insieme: tutte dentro e poi tutte fuori, senza fermarsi per sempre
          const hs = []; for (let k = 0; k < 4; k++) { const h = put('houseTown', x0 - 2, y0 + (k < 2 ? -3 - k : 3 + k), 3, k % 4); if (h) hs.push(h); }
          run(400);   // le auto di prima tornano
          const before = P._lot ? P._lot.cars.length : 0;
          hs.forEach((h, k) => { spawnCommute(mk, h, h, true, 1); run(12 + k * 8); });
          run(1500, () => !vehicles.length && P._lot && P._lot.cars.every(c => c.state === 'parked'));
          o.many = !!P._lot && P._lot.cars.length - before >= hs.length - 1 && P._lot.cars.every(c => c.state === 'parked') && !vehicles.length;
          run(300, () => !peds.length && !pk().busy.length);
          let calls = 0; for (const h of hs) if (homeCarTrip(h, mk, 1)) calls++;
          run(2400, () => !vehicles.length && !pk().busy.length && P._lot.cars.filter(c => hs.some(h => homeCarList(h).some(x => x.lc === c))).length === 0);
          o.manyLeft = calls >= 3 && hs.every(h => homeCarList(h).length === 0);
        }
      }
      out.lots.push(o);
    }
    // 4. dopo un caricamento le auto sono al loro posto
    fresh();
    for (let x = 22; x < 62; x++) useTool('road', x, 40);
    const A = put('houseTown', 30, 39, 0, 0), B = put('houseMid', 34, 38, 0, 0);
    seedParkedCars();
    out.seed = homeCarList(A).length === 1 && homeCarList(A)[0].type === 'street' && homeCarList(B).length >= 1 && homeCarList(B)[0].type === 'lot';
    drawFrame();
    return out;
  });
  const bad = [];
  for (const [k, v] of Object.entries(res)) if (k === 'lots') res.lots.forEach((o, r) => { for (const [kk, vv] of Object.entries(o)) { if (kk === 'kind') continue; if (kk === 'goal' ? vv !== 'lot' : vv !== true) bad.push(o.kind + '.rot' + (r % 4) + '.' + kk + '=' + vv); } }); else if (v !== true) bad.push(k + '=' + v);
  console.log(JSON.stringify(res));
  console.log(bad.length ? 'SBAGLIATO: ' + bad.join(', ') : 'auto di casa: tutto a posto', errs.length ? 'ERRORI: ' + errs.slice(0, 5).join(' | ') : 'nessun errore');
  await browser.close();
  process.exit(bad.length || errs.length ? 1 : 0);
})();
