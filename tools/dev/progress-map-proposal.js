// Foto della PROVA dei Progressi come mappa concettuale (tools/dev/progress-map-mock.js).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/progress-map-proposal.js cartella
const path = require('path'), fs = require('fs');
const { chromium, devices } = require('playwright');
const dir = process.argv[2] || '/tmp/pmap';
fs.mkdirSync(dir, { recursive: true });
const mock = fs.readFileSync(path.join(__dirname, 'progress-map-mock.js'), 'utf8');
async function open(ctxOpt) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(ctxOpt);
  const page = await ctx.newPage();
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(400);
  await page.addScriptTag({ content: mock });
  await page.evaluate(() => {
    newGame(4242, 128); game.started = true; closeMenu(); document.getElementById('menu').hidden = true;
    for (const id of ['crops', 'factory', 'livestock', 'bus', 'rail', 'forestry', 'highSchool', 'oneway']) game.unlocked.add(id);
    game.money = 12500; refreshLocks();
    renderProgress = renderProgressMap;
    openProgress();
  });
  await page.waitForTimeout(600);
  return { browser, page, errs };
}
(async () => {
  let { browser, page, errs } = await open({ viewport: { width: 1600, height: 900 } });
  await page.screenshot({ path: dir + '/1-apertura.png' });
  await page.click('.pm-ctrl button[data-z="fit"]'); await page.waitForTimeout(200);
  await page.screenshot({ path: dir + '/2-tutta.png' });
  // zoom sull'agroalimentare e scheda del caseificio
  await page.evaluate(() => { pmView = null; renderProgress(); });
  await page.evaluate(() => { const L = pmLayout(), n = L.nodes.livestock, w = document.querySelector('.pm-wrap'); pmView = { s: 0.95, x: w.clientWidth * 0.36 - n.x * 0.95, y: w.clientHeight * 0.55 - n.y * 0.95 }; renderProgress(); });
  await page.evaluate(() => pmShowCard('dairy')); await page.waitForTimeout(300);
  await page.screenshot({ path: dir + '/3-zoom-scheda.png' });
  console.log('errori PC:', errs);
  await browser.close();
  ({ browser, page, errs } = await open({ ...devices['iPhone 13 landscape'] }));
  await page.evaluate(() => pmShowCard('refinery')); await page.waitForTimeout(300);
  await page.screenshot({ path: dir + '/4-telefono.png' });
  console.log('errori telefono:', errs);
  await browser.close();
})();
