// Foto di controllo delle infrastrutture (richiesta dell'utente del 09/12: "migliora tutto e passami foto"):
// ponti (strada, viale, binari, tram) sopra un canale, tunnel di strada e binari in una collina, binari con le curve
// e la ferrovia elettrificata, via del tram, tralicci e pali della luce, semafori e stop, deposito dei bus,
// palazzi con bottega. Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/infra-shot.js cartella [scene,...]
// scene: ponti, tunnel, binari, corrente, incroci, edifici (di base tutte)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const dir = process.argv[2] || '/tmp/infra';
const only = process.argv[3] ? process.argv[3].split(',') : null;
fs.mkdirSync(dir, { recursive: true });
const SHOTS = [   // nome, centro (x, y rispetto all'angolo), indice di zoom
  ['ponti', 12, 12, 3], ['ponti-vicino', 15, 12, 4], ['tunnel', 27, 9, 3], ['tunnel-vicino', 32, 9, 5],
  ['binari', 10, 33, 3], ['binari-vicino', 7, 30, 4], ['binari-zoom', 6, 27, 5], ['tram-zoom', 12, 31, 5], ['corrente', 30, 33, 3], ['corrente-vicino', 33, 30, 5],
  ['incroci', 10, 52, 4], ['semaforo', 8, 50, 5], ['stop', 14, 56, 5], ['edifici', 27, 52, 3], ['botteghe', 30, 48, 5], ['botteghe2', 27, 56, 5], ['deposito', 23, 49, 5],
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  if (process.env.TCOFF) await page.evaluate(() => { window.__TCOFF = true; });
  const info = await page.evaluate(() => {
    newGame(12345, 128); unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; window.__noIcons = true; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    const x0 = 22, y0 = 22, NX = 44, NY = 64;
    for (let y = y0 - 2; y < y0 + NY; y++) for (let x = x0 - 2; x < x0 + NX; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.bridge) { const b = game.bridges.get(t.bridge.id); if (b) removeBridge(b); }
      if (t.path) { t.main = false; setPath(x, y, null); } t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    const W = (x, y) => { const t = game.map[y][x]; t.type = T.WATER; t.elev = 0; };
    for (let y = y0 + 10; y <= y0 + 13; y++) for (let x = x0; x < x0 + 22; x++) W(x, y);   // canale
    for (let y = y0 + 1; y <= y0 + 18; y++) for (let x = x0 + 25; x <= x0 + 31; x++) {     // collina
      const t = game.map[y][x]; t.elev = 3 + Math.min(4, Math.min(x - x0 - 24, x0 + 32 - x, y - y0, y0 + 19 - y)); t.type = t.elev >= 6 ? T.ROCK : T.GRASS;
    }
    game.terrVer = (game.terrVer || 0) + 1;
    const line = (tool, ax, ay, bx, by) => { const p = planRoadLine(tool, { x: x0 + ax, y: y0 + ay }, { x: x0 + bx, y: y0 + by }); if (p) buildRoadLine(p); return p && p.ok !== false; };
    const r = {};
    r.road = line('road', 3, 6, 3, 17); r.ave = line('avenue', 7, 6, 7, 17); r.rail = line('rail', 13, 6, 13, 17); r.railEl = line('railEl', 16, 6, 16, 17); r.tram = line('tram', 19, 6, 19, 17);
    line('road', 1, 6, 22, 6);
    // tunnel: strada e binari
    line('road', 22, 6, 24, 6);
    for (const [tool, y] of [['tunnel', 6], ['railTunnel', 12]]) {
      if (tool === 'railTunnel') line('rail', 20, 12, 24, 12);
      const p = planTunnel({ x: x0 + 24, y: y0 + y }, 1, tunnelPath(tool)); r[tool] = !!(p && p.ok && buildBridge(p).ok);
      if (r[tool]) { const out = p.tiles[p.n]; line(tool === 'tunnel' ? 'road' : 'rail', out.x - x0, y, out.x - x0 + 3, y); }
    }
    // binari: anello con curve, scambio, elettrificata, tram
    line('rail', 2, 26, 16, 26); line('rail', 16, 26, 16, 38); line('rail', 2, 38, 16, 38); line('rail', 2, 26, 2, 38); line('rail', 9, 26, 9, 22);
    line('railEl', 2, 42, 18, 42); line('railEl', 18, 42, 18, 30);
    line('tram', 6, 30, 12, 30); line('tram', 12, 30, 12, 35); line('road', 5, 33, 13, 33);
    // corrente: strada di terra con le case, pali, tralicci, sottostazione
    line('dirt', 24, 28, 36, 28); line('road', 24, 38, 36, 38);
    for (const x of [26, 28, 30, 32, 34]) useTool('house', x0 + x, y0 + 29);
    for (const x of [25, 29, 33]) useTool('pole', x0 + x, y0 + 27);
    for (const [x, y] of [[38, 24], [38, 30], [38, 36], [38, 42]]) useTool('pylon', x0 + x, y0 + y);
    game.rotation = 0; useTool('substation', x0 + 36, y0 + 36);
    for (const x of [26, 29, 32]) useTool('house', x0 + x, y0 + 39);
    // incroci: viale x viale (semaforo), viale x strada (stop), strada x strada (precedenza)
    line('avenue', 2, 50, 18, 50); line('avenue', 8, 44, 8, 60); line('road', 14, 46, 14, 58); line('road', 2, 56, 18, 56);
    for (const [x, y] of [[5, 48], [11, 48], [16, 48], [5, 53], [11, 53], [16, 54], [11, 58]]) useTool('house', x0 + x, y0 + y);
    // edifici: deposito dei bus e palazzi con bottega
    line('road', 20, 46, 36, 46); line('road', 20, 58, 36, 58);
    game.rotation = 0; r.depot = useTool('busDepot', x0 + 21, y0 + 47).ok;
    let k = 0; for (const x of [27, 28, 29, 30, 31]) { game.lookNext = game.lookNext || {}; game.lookNext.shopHouse = k++ % 5; game.rotation = 2; useTool('shopHouse', x0 + x, y0 + 47); }
    game.lookNext.shopCorner = 1; game.rotation = 2; useTool('shopCorner', x0 + 33, y0 + 47);
    game.lookNext.shopCorner = 4; game.rotation = 0; r.corner2 = useTool('shopCorner', x0 + 28, y0 + 56).ok;
    for (const x of [24, 25, 26]) { game.lookNext.shopHouse = x % 5; game.rotation = 0; useTool('shopHouse', x0 + x, y0 + 57); }
    game.rotation = 0;
    vehicles.length = 0; peds.length = 0;
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    buildElecNets();
    vehicles.length = 0; peds.length = 0;
    window.__x0 = x0; window.__y0 = y0;
    return r;
  });
  console.log('costruiti:', JSON.stringify(info));
  for (const [name, cx, cy, zi] of SHOTS) {
    if (only && !only.includes(name.split('-')[0]) && !only.includes(name)) continue;
    await page.evaluate(([cx, cy, zi]) => {
      vehicles.length = 0; peds.length = 0;
      cam.zi = zi; const z = zoomLevel(), x = __x0 + cx, y = __y0 + cy;
      cam.x = view.w / 2 - (x - y) * TW / 2 * z; cam.y = view.h / 2 - ((x + y) * TH / 2 - 3 * STEP) * z;
      if (window.__TCOFF) window.TCACHE_OFF = true;
      game.hover = null; game.tool = 'hand'; game.selected = null; requestDraw(); drawFrame();
    }, [cx, cy, zi]);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${dir}/${name}.png` });
  }
  if (errs.length) console.log('ERRORI:', errs.slice(0, 5));
  await browser.close();
})();
