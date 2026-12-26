// Prova del programma per computer (Electron): lo apre davvero, gioca, salva, chiude, riapre.
//   node tools/dev/desktop-test.js [cartella delle foto]
//   EXE=dist/win-unpacked/Supplyville.exe = il programma già costruito (lo fa build.yml su Windows);
//   senza EXE serve electron installato e prova la cartella desktop-app (APP=. per i file del repository).
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { _electron } = require('playwright-core');
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'desktop-test')); fs.mkdirSync(OUT, { recursive: true });
const DATA = path.join(OUT, 'dati'); fs.rmSync(DATA, { recursive: true, force: true });
let bad = 0;
const check = (ok, msg) => { console.log((ok ? 'OK   ' : 'FAIL ') + msg); if (!ok) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const errors = [];

(async () => {
  // finto FormSubmit: guarda che cosa arriva con "Segnala un bug" (solo fuori dal programma costruito)
  let got = null;
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => { b += d; }); q.on('end', () => { got = { h: q.headers, b }; r.setHeader('Content-Type', 'application/json'); r.end('{"success":"true"}'); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const env = Object.assign({}, process.env, { SUPPLYVILLE_DATA: DATA, SUPPLYVILLE_BUG_URL: 'http://127.0.0.1:' + srv.address().port + '/' });
  delete env.ELECTRON_RUN_AS_NODE;
  const extra = process.platform === 'linux' ? ['--no-sandbox'] : [];
  const EXE = process.env.EXE && path.resolve(process.env.EXE);
  const opt = EXE ? { executablePath: EXE, args: extra, env } : { executablePath: require('electron'), args: [path.resolve(process.env.APP || path.join(__dirname, '..', '..', 'desktop-app')), ...extra], env };
  const start = async () => {
    const t0 = Date.now(), app = await _electron.launch(opt), page = await app.firstWindow();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.waitForFunction(() => typeof game !== 'undefined' && typeof saveGame === 'function' && !document.getElementById('menu').hidden, null, { timeout: 60000 });
    await wait(1500);
    return { app, page, ms: Date.now() - t0 - 1500 };
  };
  const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, name + '.png') }); };

  // 1. primo avvio
  let { app, page, ms } = await start();
  const info = await app.evaluate(({ app, BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return { v: app.getVersion(), packaged: app.isPackaged, electron: process.versions.electron, full: w.isFullScreen(), size: w.getContentSize(), data: app.getPath('userData'), title: w.getTitle() }; });
  console.log('     ' + JSON.stringify(info) + ' avvio in ' + ms + ' ms');
  check(info.full && info.title === 'Supplyville', 'primo avvio: schermo intero, titolo Supplyville');
  const v = await page.evaluate(() => ({ v: GAME_VERSION, disk: !!DISK, cont: !document.getElementById('m-continue').hidden, lang: LANG }));
  check(v.v === info.v && v.disk && !v.cont, 'versione ' + v.v + ' uguale nel gioco e nel programma, salvataggi su file, niente Continua');
  await shot(page, '1-menu');

  // 2. partita nuova con i pulsanti del menu, si costruisce e si salva
  await page.click('#m-new'); await wait(1200); await shot(page, '2-nuova');
  await page.locator('.size-card').nth(1).click();
  await page.waitForFunction(() => game.started && !menuIsOpen(), null, { timeout: 30000 });
  await page.evaluate(() => { setTutorialEnabled(false); if (typeof closeTutorial === 'function') closeTutorial(); });
  const placed = await page.evaluate(() => {   // tre case accanto alla principale
    let n = 0; game.money = 1e6;
    for (const [x, y] of game.mainPath) for (const [dx, dy] of [[0, 3], [3, 0], [0, -3], [-3, 0]]) if (n < 3 && useTool('road', x + dx, y + dy)?.ok !== false && canUseTool('house', x + 2 * dx, y + 2 * dy)) { useTool('house', x + 2 * dx, y + 2 * dy); n = [...game.buildings.values()].filter(isHome).length; }
    return n; });
  check(placed > 0, 'partita nuova dal menu, ' + placed + ' case costruite');
  await wait(1500); await shot(page, '3-gioco');
  const fps = await page.evaluate(() => new Promise(r => { let n = 0, t0 = performance.now(); const f = t => { n++; if (t - t0 > 2500) r(Math.round(n / (t - t0) * 1000)); else { requestDraw(); requestAnimationFrame(f); } }; requestAnimationFrame(f); }));
  console.log('     fotogrammi al secondo: ' + fps);
  const saved = await page.evaluate(() => { const ok = saveGame('Città di prova'); return { ok, id: game.saveId, money: Math.round(game.money), seed: game.seed, b: game.buildings.size }; });
  const file = path.join(DATA, 'saves', saved.id + '.json');
  let onDisk = null; try { onDisk = JSON.parse(fs.readFileSync(file, 'utf8')).save; } catch (e) { /* controllato sotto */ }
  check(saved.ok && onDisk && onDisk.name === 'Città di prova' && onDisk.data.seed === saved.seed, 'salvataggio in un file suo (' + (onDisk ? Math.round(fs.statSync(file).size / 1024) + ' KB' : 'manca') + ')');
  check(await page.evaluate(() => autoSave(true) && readSaves().length === 2), 'salvataggio automatico in un altro file');
  // i dati letti sono una copia: cambiarli mentre si gioca non tocca il file
  check(await page.evaluate(id => { const e = readSaves().find(s => s.id === id); e.data.money = -5; return readSaves().find(s => s.id === id).data.money !== -5; }, saved.id), 'la partita letta è una copia');
  check(await page.evaluate(id => renameSave(id, 'Nome "nuovo", "data":{}') && readSaves().find(s => s.id === id).name === 'Nome "nuovo", "data":{}', saved.id), 'cambia nome (anche con le virgolette)');

  // 3. tasti e finestra
  await page.evaluate(() => { window.__same = 1; });
  await page.keyboard.press('F5'); await wait(1200);
  const same = await page.evaluate(() => window.__same === 1).catch(() => false);
  check(info.packaged ? same : true, 'F5 non ricarica il gioco' + (info.packaged ? '' : ' (si prova solo nel programma costruito)'));
  if (!same) await page.waitForFunction(() => typeof game !== 'undefined' && typeof saveGame === 'function');
  const isFull = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
  if (process.platform !== 'linux') {   // qui (senza un gestore di finestre) lo schermo intero non cambia davvero
    await page.evaluate(() => toggleFullscreen()); await wait(1500);
    check(!(await isFull()), 'pulsante schermo intero: diventa una finestra'); await shot(page, '4-finestra');
    await page.evaluate(() => toggleFullscreen()); await wait(1500);
    check(await isFull(), 'e torna a schermo intero');
    await page.evaluate(() => toggleFullscreen()); await wait(1500);
  }
  check(await page.evaluate(() => !document.getElementById('fs-btn').hidden && !!document.querySelector('#fs-btn img')), 'il pulsante dello schermo intero si vede');
  // conferma del programma (finta: la finestra vera aspetterebbe un clic)
  await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = (w, o) => { global.__asked = o; return 1; }; });
  check(await page.evaluate(() => confirm('prova?') === false) && (await app.evaluate(() => global.__asked.message)) === 'prova?', 'finestrella di conferma del programma');
  if (!info.packaged) {
    await page.evaluate(() => { document.getElementById('bug-text').value = 'prova dal programma'; return sendBugReport(); });
    check(got && JSON.parse(got.b).message.includes('prova dal programma') && got.h.referer === 'https://www.supplyville.com/jugar/', 'segnala un bug: parte dal programma (' + (got ? got.h.referer : await page.evaluate(() => DISK.sendReport('{}').then(r => r.error))) + ')');
  }
  await page.evaluate(() => { setLanguage('en'); });

  // 4. si chiude dal menu Esci e si riapre: tutto come prima
  await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 0; });
  const closed = app.waitForEvent('close', { timeout: 15000 }).then(() => true, () => false);
  await page.evaluate(() => { setTimeout(exitGame, 50); });
  check(await closed, 'Esci chiude il programma');
  ({ app, page, ms } = await start());
  const again = await page.evaluate(() => ({ n: readSaves().length, lang: LANG, cont: !document.getElementById('m-continue').hidden, tut: tutorialEnabled(), full: DISK.isFullscreen() }));
  check(again.n === 2 && again.lang === 'en' && again.cont && !again.tut, 'riaperto (' + ms + ' ms): ' + again.n + ' partite, lingua e tutorial ricordati, Continua');
  if (process.platform !== 'linux') check(!again.full, 'si riapre in finestra come era stato lasciato');
  await shot(page, '5-riaperto');
  const L = await page.evaluate(id => { const ok = loadGame(id); if (ok) enterGame(); return { ok, seed: game.seed, b: game.buildings.size, dirty: game.dirty }; }, saved.id);
  check(L.ok && L.seed === saved.seed && L.b === saved.b, 'partita caricata: ' + L.b + ' edifici');
  await wait(1500); await shot(page, '6-caricata');
  check(await page.evaluate(id => { deleteSave(id); return readSaves().length === 1; }, saved.id) && !fs.existsSync(file) && !fs.existsSync(file + '.bak'), 'Elimina toglie il file');
  // file rovinato: resta la copia di prima
  const auto = await page.evaluate(() => { game.autoId = readSaves()[0].id; autoSave(true); autoSave(true); return game.autoId; });
  await app.close();
  const af = path.join(DATA, 'saves', auto + '.json');
  fs.writeFileSync(af, fs.readFileSync(af, 'utf8').slice(0, 5000));
  ({ app, page } = await start());
  check(await page.evaluate(id => { const e = readSaves().find(s => s.id === id); return !!e && saveDataOk(e.data) && loadGame(id); }, auto), 'file rovinato a metà: si apre la copia di prima');
  await app.close();
  check(!errors.length, 'nessun errore nella pagina' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
  srv.close();
  console.log(bad ? 'PROVA NON RIUSCITA: ' + bad : 'TUTTO OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAIL ' + (e.stack || e)); process.exit(1); });
