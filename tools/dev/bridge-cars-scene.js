// Canale con ponti di ogni tipo (strada, viale, autostrada, binario), case e alberi, veicoli nei due sensi: fotogrammi
// e posizioni dei veicoli (f*.json) per vehicle-crops.py. Uso: NODE_PATH=/opt/npm-tools/node_modules [Z=3] [AXIS=y] [FR=14] node tools/dev/bridge-cars-scene.js cartella
// Canale lungo y con ponti di ogni tipo (strada, viale, autostrada, binario), case e alberi vicino, auto nei due sensi.
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp/qa2/s2'; fs.mkdirSync(out, { recursive: true });
const ROOT = process.env.ROOT || '/home/claude/city-builder';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noWeather = true; window.__noDayNight = true; window.__noGoals = true; window.__noConstruct = true; let sd = 12345; Math.random = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; }; });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack||'').split('\n')[1]));
  await page.goto('file://' + path.resolve(ROOT, 'index.html'));
  await page.waitForTimeout(400);
  const info = await page.evaluate(([ZZ, AXIS]) => {
    newGame(5, 128); unlockAll(); game.money = 1e8; game.started = true; menuOpen = false; document.getElementById('menu').hidden = true;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    window.__noIcons = true;
    FIRE.minPop = HEALTH.minPop = CRIME.minPop = 1e9; ACCIDENT.maxChance = 0; WATER.required = false;
    const c = 64, P = (a, b) => AXIS === 'y' ? [b, a] : [a, b];   // AXIS=y: tutto girato (ponti lungo y)
    for (const b of [...game.buildings.values()]) { for (const p of footprint(b.kind, b.ax, b.ay, b.rot)) game.map[p.y][p.x].building = null; game.buildings.delete(b.id); }
    for (let y = c - 22; y <= c + 22; y++) for (let x = c - 22; x <= c + 22; x++) { const q = game.map[y][x]; if (q.path) setPath(x, y, null); Object.assign(q, { type: T.GRASS, elev: 2, building: null, bridge: null, field: false }); }
    for (let a = c - 22; a <= c + 22; a++) for (const b of [c - 2, c - 1, c, c + 1, c + 2]) { const [x, y] = P(b, a); Object.assign(game.map[y][x], { type: T.WATER, elev: 0 }); }
    game.terrVer = (game.terrVer || 0) + 1;
    rebuildBridgeIndex();
    const line = (tool, r) => { const [ax, ay] = P(c - 12, r), [bx, by] = P(c + 12, r); game.roadLift = 0; const pl = planRoadLine(tool, { x: ax, y: ay }, { x: bx, y: by }); if (pl && pl.ok) buildRoadLine(pl); return pl && pl.ok; };
    const res = { road: line('road', c - 12), avenue: line('avenue', c - 5), motorway: line('motorway', c + 3), rail: line('rail', c + 11) };
    // case e alberi lungo le strade
    const near = [];
    for (const r of [c - 12, c - 5, c + 3]) for (const k of [-9, -6, -4, 4, 6, 9]) for (const s of [-2, 2]) {
      const [x, y] = P(c + k, r + (s < 0 ? (r === c - 12 ? -1 : -1) : (r === c - 12 ? 1 : 2)));
      if (!game.map[y][x].path && !game.map[y][x].bridge) { game.rotation = (s < 0 ? 2 : 0); if (AXIS === 'y') game.rotation = (game.rotation + 1) % 4; if (useTool('houseTown', x, y) === true || game.map[y][x].building) near.push([x, y]); }
    }
    for (let i = 0; i < 160; i++) { const x = c - 20 + Math.floor(Math.random() * 40), y = c - 20 + Math.floor(Math.random() * 40); const q = game.map[y][x]; if (q.type === T.GRASS && !q.path && !q.building && !q.bridge) q.type = T.FOREST; }
    game.junc = null; game.elecVer++;
    vehicles.length = 0; peds.length = 0; game.speed = 0;
    const drive = (from, to, kind, color) => { const r = findRoute([[from[0], from[1], 0]], [to]); if (!r) return 0; spawnVehicle({ kind, color, model: Math.floor(Math.random() * 4), stripe: '#3a7', tiles: r, pts: routePoints(r), speed: 1 }); return 1; };
    let nv = 0;
    for (const r of [c - 12, c - 5, c + 3]) for (const off of [0, 3, 6]) {
      const r2 = r === c - 5 ? r + 1 : r === c + 3 ? r + 1 : r;   // fila accanto di viale e autostrada
      nv += drive(P(c - 12 + off, r), P(c + 12, r), off === 3 ? 'van' : off === 6 ? 'bus' : 'car', '#e03030');
      nv += drive(P(c + 12 - off, r2), P(c - 12, r2), 'car', '#3060e0');
    }
    res.nv = nv; res.near = near.length;
    cam.zi = ZOOMS.indexOf(ZZ); const z = zoomLevel(), e = 2;
    cam.x = view.w / 2; cam.y = view.h / 2 - ((c + c) * TH / 2 - e * STEP) * z;
    return res;
  }, [+(process.env.Z || 3), process.env.AXIS || 'x']);
  console.log(JSON.stringify(info));
  const N = +(process.env.FR || 16);
  if (process.env.TRACE) await page.evaluate(() => { const L = window.__trace = []; const od = drawVehicle; drawVehicle = (c, v) => { if (v.kind === 'van' && v.pos.my > 59 && v.pos.my < 60) L.push('VAN ' + v.pos.mx.toFixed(2)); return od(c, v); }; const ob = drawBuildingOn; drawBuildingOn = (c, x, y, b) => { if (y >= 58 && y <= 62 && x >= 54 && x <= 62) L.push('B ' + b.kind + ' ' + x + ',' + y); return ob(c, x, y, b); }; }); if (process.env.FLAGS) await page.evaluate(f => { for (const k of f.split(',')) window[k] = true; }, process.env.FLAGS);
  for (let i = 0; i < N; i++) {
    await page.evaluate(ST => { for (let k = 0; k < ST; k++) simUpdate(0.1); animT += 0.2; requestDraw(); drawFrame(); }, +(process.env.ST || 4));
    await page.screenshot({ path: `${out}/f${String(i).padStart(2, '0')}.png` });
    if (process.env.TRACE && i === 3) console.log(await page.evaluate(() => { const r = __trace.slice(-40).join(' | '); __trace.length = 0; return r; }));
    else if (process.env.TRACE) await page.evaluate(() => { __trace.length = 0; });
    const vp = await page.evaluate(() => vehicles.concat(typeof trainDrawList==='function'?trainDrawList():[]).filter(v => v.pos).map(v => { const p = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h); const T = ctx.getTransform(); return [Math.round(p[0] * T.a + T.e), Math.round(p[1] * T.d + T.f), v.kind, v.pos.layer || 0, +v.pos.mx.toFixed(2), +v.pos.my.toFixed(2)]; }));
    fs.writeFileSync(`${out}/f${String(i).padStart(2, '0')}.json`, JSON.stringify(vp));
  }
  if (errs.length) console.log('ERRORI', errs);
  await browser.close();
})();
