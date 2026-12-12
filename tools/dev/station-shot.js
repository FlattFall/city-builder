// Stazione dei treni nel gioco, nelle 4 rotazioni, centrata e da vicino (con il binario messo da solo davanti).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/station-shot.js cartella [zoomIndex]
//   PREVIEW=1  = l'anteprima "fantasma" prima di costruirla (strumento in mano, mouse sopra)
//   TRAIN=1    = un treno fermo alla stazione (dopo aver girato un po')
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/stazione';
const ZI = +(process.argv[3] || 5);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 620 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    newGame(12345, 128); unlockAll(); game.started = true; if (typeof closeMenu === 'function') closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
  });
  const shots = [];
  for (let r = 0; r < 4; r++) {
    await page.evaluate(([r, zi, preview]) => {
      const x0 = 40, y0 = 40;
      for (let y = y0 - 8; y < y0 + 10; y++) for (let x = x0 - 8; x < x0 + 12; x++) {
        const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
        t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.type = T.GRASS; t.elev = 3; t.bridge = null; t.main = false;
      }
      vehicles.length = 0; peds.length = 0; game.trains = []; if (typeof TRAIN_RUN !== 'undefined') for (const k in TRAIN_RUN) delete TRAIN_RUN[k];
      game.rotation = r;
      const D = dimsOf('trainStation', r);
      if (preview) {
        game.tool = 'trainStation'; game.hover = { x: x0, y: y0 };
      } else {
        const res = useTool('trainStation', x0, y0);
        if (!res.ok) throw new Error('non piazzata: ' + JSON.stringify(res));
        game.tool = 'hand'; game.hover = null;
      }
      game.selected = null;
      cam.zi = zi; const z = zoomLevel(), cx = x0 + D.w / 2, cy = y0 + D.h / 2;
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
      cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP - 8) * z;
      requestDraw(); drawFrame();
    }, [r, ZI, !!process.env.PREVIEW]);
    await page.waitForTimeout(200);
    await page.evaluate(() => { requestDraw(); drawFrame(); });
    await page.waitForTimeout(100);
    shots.push((await page.screenshot()).toString('base64'));
  }
  const html = '<body style="margin:0;background:#222;display:grid;grid-template-columns:900px 900px;gap:4px">' +
    shots.map((s, i) => `<div style="position:relative"><img src="data:image/png;base64,${s}"><span style="position:absolute;left:8px;top:6px;color:#fff;font:bold 16px sans-serif;background:#0008;padding:2px 6px">Rotazione ${i + 1}</span></div>`).join('') + '</body>';
  const p2 = await browser.newPage({ viewport: { width: 1804, height: 1244 } });
  await p2.setContent(html);
  const name = process.env.PREVIEW ? 'anteprima.png' : 'stazione.png';
  await p2.screenshot({ path: path.join(OUT, name) });
  if (errs.length) console.log('ERRORI:', errs);
  console.log(path.join(OUT, name));
  await browser.close();
})();
