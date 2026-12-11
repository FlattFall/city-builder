// fotogrammi del taglio di un albero (forest.js): CUT tile di bosco, tagli che partono sfalsati
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/ds/cut', E = process.env, W = +(E.W || 900), H = +(E.H || 560), FPS = +(E.FPS || 30), DUR = +(E.DUR || 32), ZM = +(E.ZM || 10), T0 = +(E.T0 || 0);
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.addInitScript(([ox, oy]) => { window.__OX = ox; window.__OY = oy; }, [+(E.OX || 0), +(E.OY || 0)]);
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  await page.evaluate(([ZM, ONE]) => {
    newGame(12345, 128); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.speed = 0;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {};
    const x0 = 60, y0 = 60;
    for (let y = y0 - 14; y < y0 + 14; y++) for (let x = x0 - 14; x < x0 + 14; x++) { const t = game.map[y][x]; t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.elev = 3; t.bridge = null; t.main = false; t.type = (Math.abs(x - x0) + Math.abs(y - y0) < 4 || (x * 7 + y * 3) % 5 === 0) ? T.FOREST : T.GRASS; }
    for (const b of [...game.buildings.values()]) if (Math.abs(b.ax - x0) < 18 && Math.abs(b.ay - y0) < 18) game.buildings.delete(b.id);
    vehicles.length = 0; peds.length = 0; game.terrVer++;
    const cuts = forestCuts(); game.forestT = 0;
    const list = ONE ? [[x0, y0, 0]] : [[x0, y0, 0], [x0 + 1, y0 - 1, 2.5], [x0 - 1, y0 + 1, 5]];
    for (const [x, y, t] of list) { game.map[y][x].type = T.FOREST; cuts.set(y * game.size + x, { t0: t, by: 0 }); }
    window.__cuts = list;
    ZOOMS.push(ZM); cam.zi = ZOOMS.length - 1;
    const z = zoomLevel(), p = iso(x0, y0, 0.5, 0.5, 3);
    cam.x = view.w / 2 - p[0] * z; cam.x += (window.__OX || 0) * z; cam.y = view.h / 2 - p[1] * z + 30 + (window.__OY || 0) * z;
  }, [ZM, !!E.ONE]);
  const N = Math.round(DUR * FPS);
  for (let i = 0; i < N; i++) {
    await page.evaluate(([t, list]) => { game.forestT = t; const cuts = forestCuts(); for (const [x, y, t0] of window.__cuts) if (!cuts.has(y * game.size + x)) cuts.set(y * game.size + x, { t0, by: 0 }); requestDraw(); drawFrame(); }, [T0 + i / FPS]);
    await page.screenshot({ path: `${OUT}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 });
  }
  console.log('fotogrammi', N, errs.length ? errs.slice(0, 4) : 'nessun errore');
  await browser.close();
})();
