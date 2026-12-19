// Foto del cantiere (construction.js) di un edificio a vari punti dell'avanzamento, con le strade intorno.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/construction-shot.js <strumento> <foto.png> [zoomIndex] [rotazione]
//   STAGES=0.05,0.2,... per scegliere i momenti (di base 8 momenti dall'inizio alla fine)
const path = require('path');
const { chromium } = require('playwright');
const [tool, out, zi = '4', rot = '0'] = process.argv.slice(2);
const STAGES = (process.env.STAGES || '0.04,0.14,0.3,0.5,0.62,0.76,0.88,0.96').split(',').map(Number);
const VW = +(process.env.VW || 560), VH = +(process.env.VH || 460);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(([tool, r, zi]) => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.money = 1e9; game.speed = 0;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    const x0 = 40, y0 = 40;
    for (let y = y0 - 5; y < y0 + 13; y++) for (let x = x0 - 5; x < x0 + 14; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3; t.bridge = null; t.main = false;
    }
    game.rotation = r;
    const D = dimsOf(tool, r), w = D.w, hh = D.h;
    for (let i = -1; i <= w; i++) { useTool('road', x0 + i, y0 - 1); useTool('road', x0 + i, y0 + hh); }
    for (let i = -1; i <= hh; i++) { useTool('road', x0 - 1, y0 + i); useTool('road', x0 + w, y0 + i); }
    const res = useTool(tool, x0, y0);
    if (!res.ok) throw new Error('non piazzato: ' + JSON.stringify(res));
    if (game.fieldMode) exitFieldMode();
    const b = game.map[y0][x0].building; startConstruction(b);
    window.__B = b;
    vehicles.length = 0; peds.length = 0;
    cam.zi = zi; const z = zoomLevel();
    cam.x = view.w / 2 - (x0 + w / 2 - (y0 + hh / 2)) * TW / 2 * z;
    cam.y = view.h / 2 - ((x0 + w / 2 + y0 + hh / 2) * TH / 2 - 3 * STEP - 30 - (Math.max(w, hh) - 1) * 10) * z;
    game.hover = null; game.tool = 'hand'; game.selected = null;
  }, [tool, +rot, +zi]);
  const shots = [];
  for (const s of STAGES) {
    await page.evaluate(s => { const b = window.__B; b.build = { t: s * 20, d: 20 }; requestDraw(); drawFrame(); }, s);
    await page.waitForTimeout(120);
    shots.push([s, (await page.screenshot()).toString('base64')]);
  }
  const cols = Math.min(4, shots.length), rows = Math.ceil(shots.length / cols);
  const html = `<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${VW}px);gap:4px">` +
    shots.map(([s, b]) => `<div style="position:relative"><img src="data:image/png;base64,${b}"><span style="position:absolute;left:8px;top:6px;color:#fff;font:bold 16px sans-serif;background:#0008;padding:2px 6px">${Math.round(s * 100)}%</span></div>`).join('') + '</body>';
  const p2 = await browser.newPage({ viewport: { width: cols * VW + (cols - 1) * 4, height: rows * VH + (rows - 1) * 4 } });
  await p2.setContent(html);
  await p2.screenshot({ path: out });
  if (errs.length) console.log('ERRORI:', errs);
  console.log(out);
  await browser.close();
})();
