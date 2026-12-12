// Video dei cantieri (construction.js): alcuni edifici messi come dal giocatore (paintTo) uno dopo l'altro.
// Fotogrammi a passi fissi in una cartella, poi ffmpeg:
//   NODE_PATH=/opt/npm-tools/node_modules node tools/dev/construction-clip.js /tmp/cclip
//   ffmpeg -y -framerate 30 -i /tmp/cclip/f%04d.jpg -pix_fmt yuv420p video.mp4
// FRAMES, FPS, W, H, Z (zoom), SPEED (velocità del gioco), CAP (scritta in basso)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/cclip';
const E = process.env, FPS = +(E.FPS || 30), FRAMES = +(E.FRAMES || 600), W = +(E.W || 1280), H = +(E.H || 720), Z = +(E.Z || 3), SPEED = +(E.SPEED || 2);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^f\d+\.jpg$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(([Z, cap]) => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.money = 1e9; game.speed = 0;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas):not(#clipcap){display:none!important} #clipcap{position:fixed;left:24px;bottom:22px;z-index:99;background:rgba(20,26,34,.82);color:#fff;font:600 24px/1.25 system-ui,"DejaVu Sans",sans-serif;padding:10px 18px;border-radius:12px;border:2px solid rgba(255,255,255,.25)}'; document.head.appendChild(st);
    if (cap) { const d = document.createElement('div'); d.id = 'clipcap'; d.textContent = cap; document.body.appendChild(d); }
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    spawnResident = () => {}; tripsTick = () => {}; spawnPed = () => {}; toast = () => {};
    let seed = 7; Math.random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const x0 = 50, y0 = 50;
    for (let y = y0 - 14; y < y0 + 16; y++) for (let x = x0 - 14; x < x0 + 18; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null;
    }
    recount();
    for (let x = x0 - 6; x <= x0 + 10; x++) { useTool('road', x, y0); useTool('road', x, y0 + 5); }
    for (let y = y0 - 5; y <= y0 + 9; y++) { useTool('road', x0 - 6, y); useTool('road', x0 + 2, y); useTool('road', x0 + 10, y); }
    game.rotation = 0;
    const put = (tool, x, y, r) => () => { game.rotation = r || 0; game.tool = tool; lastTile = null; paintTo({ x, y }); lastTile = null; if (game.fieldMode) exitFieldMode(); game.tool = 'hand'; return game.map[y][x].building; };
    window.__S = { acts: [
      [0.2, put('condoPop', x0 - 5, y0 + 1, 2)],
      [1.5, put('supermarket', x0 + 3, y0 + 1, 2)],
      [3.0, put('townHall', x0 + 6, y0 + 2, 2)],
      [4.0, put('houseTown', x0 - 2, y0 + 1, 2)], [4.4, put('houseTown', x0 - 1, y0 + 1, 2)], [4.8, put('house', x0 - 2, y0 + 4, 2)],
      [5.5, put('park', x0 - 5, y0 + 6, 0)],
      [6.5, put('shopCorner', x0 + 3, y0 + 6, 0)],
      [7.5, put('school', x0 + 7, y0 + 6, 0)],
    ], cam: [x0 + 2, y0 + 4.5], z: Z };
    cam.zi = Z;
  }, [Z, E.CAP || '']);
  let n = 0;
  for (let f = 0; f < FRAMES; f++) {
    await page.evaluate(([f, FPS, SPEED]) => {
      const S = window.__S, t = f / FPS;
      for (const a of S.acts) if (!a.done && a[0] <= t) { a.done = true; a[1](); }
      if (f > 0) simUpdate(SPEED / FPS);
      animT = t;
      const z = zoomLevel(), [cx, cy] = S.cam;
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP - 30) * z;
      game.hover = null; game.selected = null; requestDraw(); drawFrame();
    }, [f, FPS, SPEED]);
    await page.screenshot({ path: path.join(OUT, 'f' + String(n++).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 });
  }
  console.log('fotogrammi', n, errs.length ? 'ERRORI ' + errs.slice(0, 5).join(' | ') : 'nessun errore');
  await browser.close();
})();
