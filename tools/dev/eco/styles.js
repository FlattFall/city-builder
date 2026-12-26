// Partite su mappe VERE con stili di gioco diversi (26/12, richiesta dell'utente: "altre prove di gioco utilizzando
// stili di gioco differenti"). Tutto acceso: eventi brutti, incendi, ladri, malati, proteste, meteo, giorno e notte,
// obiettivi. Ogni 20 s di gioco si disegna anche un fotogramma (gli errori del disegno escono lo stesso).
//   NODE_PATH=/opt/npm-tools/node_modules node tools/dev/eco/styles.js <stile> [minuti] [seme] [grandezza]
//   stili: industria turismo verde tirchio denso periferia debiti sandbox caotico trasporti
//   SAVEOUT=file.json (città esportata), SHOT=file.png (foto alla fine), V=1 (tutta la linea del tempo)
const path = require('path'); const fs = require('fs'); const { chromium } = require('playwright');
const STYLE = process.argv[2] || 'industria', MIN = +(process.argv[3] || 60), SEED = +(process.argv[4] || 7), SIZE = +(process.argv[5] || 256);
const ROOT = process.env.ROOT || path.join(__dirname, '../../..');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noAutosave = true; });
  const errs = {}; const err = m => { errs[m] = (errs[m] || 0) + 1; };
  page.on('pageerror', e => err(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).map(s => s.trim().replace(/file:\/\/\S*\//, '')).join(' < '))); page.on('console', m => { if (m.type() === 'error') err(m.text()); });
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(400);
  await page.evaluate(([STYLE, SEED, SIZE]) => {
    window.requestAnimationFrame = () => 0;   // il ciclo del gioco si ferma: i passi li dà la prova
    window.ECO = { log: [], income: {}, style: STYLE }; const E = window.ECO;
    const _nm = noteMoney; noteMoney = (k, m) => { if (m) E.income[k] = (E.income[k] || 0) + m; _nm(k, m); };
    newGame(SEED, SIZE); game.started = true; enterGame(); game.speed = 1;
    const _t = toast; E.toasts = {}; toast = (m, ...a) => { const k = String(m).replace(/[0-9.,]+/g, '#'); E.toasts[k] = (E.toasts[k] || 0) + 1; return _t(m, ...a); };
    window.ECO_OPT = { seed: SEED };
  }, [STYLE, SEED, SIZE]);
  await page.evaluate(fs.readFileSync(path.join(__dirname, 'styles-list.js'), 'utf8'));
  await page.evaluate(fs.readFileSync(path.join(__dirname, 'styles-bot.js'), 'utf8'));
  await page.evaluate(() => { window.ECO_PLAY = STYLES[window.ECO.style]; if (ECO_PLAY.begin) ECO_PLAY.begin(); else ECO.start(); });
  await page.evaluate(`(${require('../invariants.js').toString()})(); window.__INV = []; window.__INVSEEN = new Set();`);
  const t0 = Date.now(); let slow = 0;
  for (let m = 0; m < MIN; m++) {
    const tm = Date.now();
    await page.evaluate(() => {
      const E = window.ECO, S = E.S;
      for (let i = 0; i < 600; i++) {
        simUpdate(0.1); E.clock += 0.1;
        if (i % 50 === 0) { S.tick++; try { E.goals(); if (ECO_PLAY.think) ECO_PLAY.think(); } catch (e) { const k = e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 4).map(s => s.trim().replace(/file:\/\/\S*\//, '')).join(' < '); E.err = E.err || {}; E.err[k] = (E.err[k] || 0) + 1; } }
        if (i % 200 === 100) { const H = [...game.buildings.values()]; const b = H[Math.floor(Math.random() * H.length)]; if (b) camLook(b.ax, b.ay, Math.floor(Math.random() * ZOOMS.length)); drawFrame(); }
      }
      const homes = [...game.buildings.values()].filter(isHome); const sum = f => homes.reduce((a, h) => a + (f(h) || 0), 0);
      let jobs = 0, workers = 0, dmg = 0, fire = 0; const st = {}; for (const b of game.buildings.values()) { if (!isHome(b)) { jobs += jobsOf(b) || 0; workers += b.workers || 0; } if (b.dmg) dmg++; if (b.fire) fire++; const q = buildingStatus(b); if (q) st[q] = (st[q] || 0) + 1; }
      for (const p of checkInvariants()) { const k = p.replace(/[0-9.]+/g, '#'); if (!__INVSEEN.has(k)) { __INVSEEN.add(k); __INV.push('min ' + (E.log.length + 1) + ': ' + p); } }
      const inc = E.income; E.income = {}; const why = cityHappyWhy() || {}; const D = demandCompute().v;
      E.log.push({ m: E.log.length + 1, money: Math.round(game.money), pop: sum(h => h.residents), cap: sum(h => houseCap(h)), emp: sum(h => h.employed), jobs, workers, happy: Math.round(game.happy ?? -1), homes: homes.length, bld: game.buildings.size, inc, st, dmg, fire, why, D, cars: vehicles.length, red: game.traffic ? game.traffic.red : 0, prot: game.protest && game.protest.state !== 'none' ? game.protest.cause + game.protest.level : '', ev: game.events && game.events.cur ? game.events.cur.kind : '', lvl: game.goals ? game.goals.level : 0, blocked: homes.filter(happyBlocksArrival).length });
    });
    if (Date.now() - tm > 30000) slow++;
  }
  const out = await page.evaluate(() => {
    const E = window.ECO, inv = window.__INV; const kinds = {}; for (const b of game.buildings.values()) kinds[b.kind] = (kinds[b.kind] || 0) + 1;
    const stk = {}; for (const b of game.buildings.values()) { const st = buildingStatus(b); if (st) { const k = b.kind + ':' + st; stk[k] = (stk[k] || 0) + 1; } }
    const nets = game.water && game.water.nets ? [...game.water.nets.values()].filter(n => n.demand > 20).map(n => Math.round(n.supply) + '/' + Math.round(n.demand) + ' scarichi ' + n.sewer).join(' ; ') : '';
    const stats0 = stats(); const vk = {}; for (const v of vehicles) vk[v.kind] = (vk[v.kind] || 0) + 1;
    const snap = () => ({ pop: game.population, b: game.buildings.size, roads: game.roads, rails: game.rails, money: Math.round(game.money), br: game.bridges.size, tr: (game.trains || []).length, fields: game.fields, pipes: game.pipes.size, metros: game.metros ? game.metros.size : 0, unl: game.unlocked ? game.unlocked.size : -1 });
    const s0 = snap(); let size = 0; saveGame('stili', true); const id = readSaves()[0].id; size = JSON.stringify(readSaves()[0]).length; loadGame(id); const s1 = snap(); for (const k in s0) if (s0[k] !== s1[k]) inv.push('salva e carica: ' + k + ' ' + s0[k] + ' -> ' + s1[k]);
    for (const p of checkInvariants()) inv.push('dopo il caricamento: ' + p); for (let i = 0; i < 600; i++) simUpdate(0.1); drawFrame(); for (const p of checkInvariants()) inv.push('un minuto dopo il caricamento: ' + p);
    return { nets, inv, kinds, stk, vk, log: E.log, err: E.err, tl: E.S.tl, roadFail: E.S.roadFail, putFail: E.S.putFail, toasts: E.toasts, sold: stats0.total.sold, made: stats0.total.made, size, crime: game.crime && { thefts: game.crime.thefts, caught: game.crime.caught, stolen: game.crime.stolen } };
  });
  if (process.env.SAVEOUT) fs.writeFileSync(process.env.SAVEOUT, await page.evaluate(() => JSON.stringify({ supplyville: 1, save: readSaves()[0] })));
  if (process.env.SHOT) { await page.setViewportSize({ width: 1600, height: 900 }); await page.evaluate(() => { const H = [...game.buildings.values()].filter(isHome); const n = H.length || 1; closeMenu(); camLook(Math.round(H.reduce((a, h) => a + h.ax, 0) / n), Math.round(H.reduce((a, h) => a + h.ay, 0) / n), 1); window.dispatchEvent(new Event('resize')); for (let i = 0; i < 40; i++) drawFrame(); }); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT }); }
  await browser.close();
  console.log(`STILE ${STYLE} seme ${SEED} mappa ${SIZE} (${Math.round((Date.now() - t0) / 1000)} s, minuti lenti ${slow}, salvataggio ${Math.round(out.size / 1024)} KB)`);
  for (const r of out.log) if (r.m % (MIN > 90 ? 10 : 5) === 0 || r.m === 1 || r.m === 3) console.log(`min ${r.m}: € ${r.money} | ab ${r.pop}/${r.cap} lav ${r.workers}/${r.jobs} | fel ${r.happy} bloc ${r.blocked} | case ${r.homes} ed ${r.bld} | ${Object.entries(r.inc).filter(([k, v]) => Math.abs(v) >= 10).map(([k, v]) => k + ':' + Math.round(v)).join(' ')} | auto ${r.cars} rosse ${r.red}${r.dmg ? ' danni ' + r.dmg : ''}${r.fire ? ' FUOCO ' + r.fire : ''}${r.prot ? ' prot ' + r.prot : ''}${r.ev ? ' ev ' + r.ev : ''} | ${Object.entries(r.st).map(([k, v]) => k + v).join(' ')}`);
  const L = out.log[out.log.length - 1]; console.log('felicità', Object.entries(L.why).filter(([k, v]) => Math.abs(v) >= 0.5).map(([k, v]) => k + ':' + Math.round(v)).join(' '), '| barre', JSON.stringify(L.D));
  console.log('edifici', JSON.stringify(out.kinds)); console.log('stati', JSON.stringify(out.stk)); console.log('veicoli', JSON.stringify(out.vk)); console.log('strade no', JSON.stringify(out.roadFail)); console.log('posto no', JSON.stringify(out.putFail));
  console.log('reti acqua', out.nets); console.log('venduto', JSON.stringify(out.sold)); console.log('ladri', JSON.stringify(out.crime));
  if (process.env.V) { console.log('tempo', out.tl.join(' | ')); console.log('toast', JSON.stringify(out.toasts, null, 0)); }
  console.log('CONTROLLI', out.inv.length ? '' : 'nessun problema'); for (const l of out.inv.slice(0, 30)) console.log('  INV ' + l);
  if (out.err) console.log('ERR bot', JSON.stringify(out.err, null, 1)); if (Object.keys(errs).length) console.log('ERRORI', JSON.stringify(errs, null, 1));
  fs.writeFileSync((process.env.OUT || '/tmp/qa10') + `/st-${STYLE}-${SEED}.json`, JSON.stringify(Object.assign(out, { errs })));
})();
