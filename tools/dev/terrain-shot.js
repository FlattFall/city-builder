// Foto del terreno (sabbia, erba, roccia, neve, acqua, scarpate): cerca sulla mappa un punto con più tipi di
// terreno vicini e lo fotografa. Uso:
// NODE_PATH=/opt/npm-tools/node_modules node tools/dev/terrain-shot.js foto.png [zoomIndex] [seme] [W] [H] [n-esimo posto]
const path = require('path');
const { chromium } = require('playwright');
const [out = '/home/claude/shots/terreno.png', zi = '4', seed = '777', W = '1200', H = '760', nth = '0'] = process.argv.slice(2);
// SNOW=1 = cerca un posto con tanta neve
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +W, height: +H } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const info = await page.evaluate(([zi, seed, nth, SNOWY, SNOWTREES]) => {
    newGame(seed, 256); game.started = true; document.getElementById('menu').hidden = true;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {};
    if (SNOWTREES) treeSnowy = () => true;   // SNOWTREES=1 = pini con la neve (prova)
    const N = game.size, R = 6, spots = [];
    for (let y = R; y < N - R; y += 3) for (let x = R; x < N - R; x += 3) {
      const seen = new Set(); let steep = 0, path = 0, snow = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const t = game.map[y + dy][x + dx]; seen.add(t.type); if (t.type === T.SNOW) snow++; if (t.path || t.building) path++;
        if (inMap(x + dx + 1, y + dy) && Math.abs(game.map[y + dy][x + dx + 1].elev - t.elev) > 1) steep++;
      }
      if (path) continue;
      spots.push({ x, y, s: (SNOWY ? Math.min(snow, 60) : 0) + seen.size * 10 + Math.min(steep, 20) * 0.5 + (seen.has(T.WATER) && seen.has(T.SAND) && seen.has(T.ROCK) ? 15 : 0) });
    }
    spots.sort((a, b) => b.s - a.s);
    const pick = []; for (const s of spots) { if (pick.every(p => Math.hypot(p.x - s.x, p.y - s.y) > 20)) pick.push(s); if (pick.length > 6) break; }
    const sp = pick[nth] || pick[0];
    vehicles.length = 0; peds.length = 0;
    cam.zi = zi; const z = zoomLevel(), t = game.map[sp.y][sp.x];
    cam.x = view.w / 2 - (sp.x - sp.y) * TW / 2 * z;
    cam.y = view.h / 2 - ((sp.x + sp.y) * TH / 2 - t.elev * STEP) * z;
    game.hover = null; game.tool = 'hand'; game.selected = null; animT = 3.3;
    requestDraw(); drawFrame();
    return sp;
  }, [+zi, +seed, +nth, !!process.env.SNOW, !!process.env.SNOWTREES]);
  await page.waitForTimeout(200);
  await page.screenshot({ path: out });
  if (errs.length) console.log('ERRORI:', errs);
  console.log(out, JSON.stringify(info));
  await browser.close();
})();
