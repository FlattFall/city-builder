// Foto di un quartiere di prova con tutte le strade: dritte, curve, incroci a T e a croce, fondo chiuso,
// senso unico, terra, viale, autostrada a carreggiate, rampa. Serve per controllare il disegno delle strade.
// CX, CY (env) = centro della foto rispetto all'angolo del quartiere (di base 12, 12)
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/road-shot.js foto.png [zoomIndex] [W] [H]
const path = require('path');
const { chromium } = require('playwright');
const [out = '/home/claude/shots/strade.png', zi = '4', W = '1400', H = '900'] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +W, height: +H } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(([zi, CX, CY]) => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    const x0 = 30, y0 = 30, N = 26;
    for (let y = y0; y < y0 + N; y++) for (let x = x0; x < x0 + N; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    for (let y = y0; y < y0 + N; y++) for (let x = x0 + 21; x < x0 + N; x++) game.map[y][x].elev = 4;   // gradino per la rampa
    const line = (tool, ax, ay, bx, by) => { const p = planRoadLine(tool, { x: ax, y: ay }, { x: bx, y: by }); if (p) buildRoadLine(p); };
    line('road', x0 + 2, y0 + 6, x0 + 23, y0 + 6);     // via lunga con la rampa in fondo
    line('road', x0 + 8, y0 + 2, x0 + 8, y0 + 16);     // incrocio a croce
    line('road', x0 + 14, y0 + 6, x0 + 14, y0 + 12);   // T
    line('road', x0 + 14, y0 + 12, x0 + 19, y0 + 12);  // curva
    line('road', x0 + 4, y0 + 6, x0 + 4, y0 + 10);     // fondo chiuso
    line('oneway', x0 + 2, y0 + 16, x0 + 8, y0 + 16);  // senso unico
    line('dirt', x0 + 19, y0 + 12, x0 + 19, y0 + 18);  // terra
    line('dirt', x0 + 19, y0 + 18, x0 + 23, y0 + 18);
    line('avenue', x0 + 2, y0 + 20, x0 + 16, y0 + 20); // viale
    line('road', x0 + 8, y0 + 16, x0 + 8, y0 + 19);
    line('motorway', x0 + 2, y0 + 24, x0 + 18, y0 + 24); // autostrada
    line('motorway', x0 + 18, y0 + 24, x0 + 18, y0 + 14); // curva dell'autostrada
    for (const [x, y] of [[x0 + 5, y0 + 4], [x0 + 6, y0 + 4], [x0 + 10, y0 + 4], [x0 + 11, y0 + 4], [x0 + 12, y0 + 7], [x0 + 10, y0 + 8], [x0 + 15, y0 + 8], [x0 + 16, y0 + 10], [x0 + 5, y0 + 8], [x0 + 3, y0 + 14], [x0 + 9, y0 + 13]])
      useTool('house', x, y);
    vehicles.length = 0; peds.length = 0;
    cam.zi = zi; const z = zoomLevel(), cx = x0 + (CX ?? 12), cy = y0 + (CY ?? 12);
    cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
    cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z;
    game.hover = null; game.tool = 'hand'; game.selected = null;
    requestDraw(); drawFrame();
  }, [+zi, process.env.CX != null ? +process.env.CX : null, process.env.CY != null ? +process.env.CY : null]);
  await page.waitForTimeout(200);
  await page.screenshot({ path: out });
  if (errs.length) console.log('ERRORI:', errs);
  console.log(out);
  await browser.close();
})();
