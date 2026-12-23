// Prova dei treni (trains.js): binari con il ponte automatico sopra l'acqua e la strada, ferrovia elettrificata,
// tunnel, stazioni, deposito con la finestra per comporre il treno, treni che vanno avanti e indietro tra due
// stazioni (passeggeri e merci), due treni sulla stessa linea senza passarsi attraverso, tram con le fermate,
// salvataggio, testi tradotti e foto nel gioco.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/trains-test.js [cartella-foto]
const path = require('path');
const { chromium } = require('playwright');
const dir = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'log') console.log('  [pagina] ' + m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  let ok = true;
  const check = (c, m) => { console.log((c ? 'OK   ' : 'FALLITO ') + m); if (!c) ok = false; };
  const r = await page.evaluate(() => {
    MAIN_GRADE.on = false; newGame(4242, 128); MAIN_GRADE.on = true;   // la mappa di sempre (principale di prima): qui si spiana e si costruisce in posti fissi
    unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    if (typeof WASTE !== 'undefined') WASTE.minPop = 1e9;
    const x0 = 20, y0 = 20, at = (i, j) => ({ x: x0 + i, y: y0 + j });
    for (let y = y0 - 2; y < y0 + 34; y++) for (let x = x0 - 2; x < x0 + 48; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building);
      if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3; t.bridge = null;
    }
    resetBridges();
    for (let y = y0 + 6; y < y0 + 14; y++) for (let x = x0 + 18; x < x0 + 21; x++) { game.map[y][x].type = T.WATER; game.map[y][x].elev = 0; }   // un fiume
    for (let j = 0; j <= 18; j++) useTool('road', x0 + 27, y0 + j);   // una strada di traverso
    for (let j = 0; j <= 9; j++) { const t = game.map[y0 + 9 - j]; }
    // collina con il tunnel
    for (let y = y0 + 22; y < y0 + 26; y++) for (let x = x0 + 30; x < x0 + 36; x++) { game.map[y][x].elev = 6; game.map[y][x].type = T.GRASS; }
    const line = (tool, a, b) => { const p = planRoadLine(tool, a, b); const res = buildRoadLine(p); return { ok: p.ok, bridges: p.bridges.length, built: res.ok, msg: p.msg }; };
    const L1 = line('rail', at(0, 10), at(40, 10));
    const bridges = [...game.bridges.values()].filter(b => PATHS[bridgePath(b)].net === 'rail');
    // stazioni (binario davanti) e deposito (portone sulla linea)
    game.rotation = 0;
    const A = useTool('trainStation', x0 + 2, y0 + 8), B = useTool('trainStation', x0 + 34, y0 + 8);
    game.rotation = 2;
    const D = useTool('trainDepot', x0 + 9, y0 + 11);
    const sa = game.map[y0 + 8][x0 + 2].building, sb = game.map[y0 + 8][x0 + 34].building, dp = game.map[y0 + 11][x0 + 9].building;
    // case vicino alle stazioni e strade
    for (let i = 0; i <= 8; i++) { useTool('road', x0 + i, y0 + 6); useTool('road', x0 + 32 + i, y0 + 6); }
    game.rotation = 0;
    const houses = [];
    for (let i = 0; i <= 8; i++) for (const xx of [x0 + i, x0 + 32 + i]) { if (useTool('house', xx, y0 + 5).ok) houses.push(game.map[y0 + 5][xx].building); }
    for (const h of houses) h.residents = 6;
    game.population = houses.length * 6;
    spawnResident = () => {};
    window.__keep = () => { for (const h of houses) h.residents = 6; for (const b of [sa, sb, dp]) if (b) b.workers = jobsOf(b); };
    // tunnel ferroviario
    const tun = planTunnel({ x: x0 + 29, y: y0 + 24 }, 1, 'rail');
    const tb = buildBridge(tun);
    return { L1, rbridges: bridges.length, over: bridges.map(b => { for (let i = 1; i < b.n; i++) { const [x, y] = bridgeTile(b, i); if (game.map[y][x].type === T.WATER) return 'acqua'; if (game.map[y][x].path) return game.map[y][x].path; } return '?'; }),
      A: !!A.ok, B: !!B.ok, D: !!D.ok, ids: [sa && sa.id, sb && sb.id, dp && dp.id], stA: sa && stopTilesOf(sa, 'rail').length, stB: sb && stopTilesOf(sb, 'rail').length,
      dnet: dp && depotNet(dp), tunnel: tb.ok, tunMsg: tun.msg, A_msg: A.msg, D_msg: D.msg };
  });
  check(r.L1.ok && r.L1.built, 'linea di binari trascinata: ' + JSON.stringify(r.L1));
  check(r.rbridges === 2 && r.over.includes('acqua') && r.over.includes('road'), 'ponti dei binari da soli: sopra ' + r.over.join(' e '));
  check(r.A && r.B && r.stA === 4 && r.stB === 4, 'due stazioni con il binario davanti (4 tile ciascuna)' + (r.A_msg || ''));
  check(r.D && r.dnet === 'rail', 'deposito con il portone sul binario ' + (r.D_msg || ''));
  check(r.tunnel, 'tunnel ferroviario ' + (r.tunMsg || ''));
  const [ida, idb, idd] = r.ids;
  // la finestra del deposito si apre da sola; si compone un treno diesel con merci e passeggeri
  // (si apre con un timer dopo il disegno: si aspetta fino a 3 s, non un tempo fisso che a volte non bastava)
  await page.waitForFunction(() => depotIsOpen(), null, { timeout: 3000 }).catch(() => {});
  const win = await page.evaluate(([ida, idb, idd]) => {
    const open = depotIsOpen();
    const d = game.buildings.get(idd);
    openDepot(d);
    TC.loco = 'diesel'; TC.wagons = ['coach', 'boxcar', 'hopper']; TC.stops = [ida, idb];
    renderDepot();
    const cards = document.querySelectorAll('#train-win .tw-card').length, cars = document.querySelectorAll('#train-win .tw-car').length;
    const money0 = game.money;
    const res = confirmTrain(); closeDepot();
    return { open, cards, cars, ok: res.ok, paid: money0 - game.money, n: game.trains.length };
  }, r.ids);
  check(win.open, 'la finestra del deposito si apre da sola dopo averlo costruito');
  check(win.cards >= 8 && win.cars === 5 && win.ok && win.n === 1 && win.paid === trainCostNode('diesel', ['coach', 'boxcar', 'hopper']), `treno composto e comprato (${win.cars} pezzi, pagato ${win.paid})`);
  function trainCostNode() { return 12000 + 1600 + 800 + 900; }
  // il treno esce, va alla stazione B, torna ad A; passeggeri e merci
  const run = await page.evaluate(([ida, idb]) => {
    const A = game.buildings.get(ida), B = game.buildings.get(idb);
    A.outbox = { bread: 20, coal: 15 };
    const t = game.trains[0];
    const seen = new Set(); let maxS = 0, revs = 0, lastRev = null, onBridge = false, headWagon = false;
    for (let i = 0; i < 2400; i++) {
      simUpdate(0.1); window.__keep();
      const r = TRAIN_RUN.get(t.id);
      if (r && r.state === 'dwell') seen.add(r.stopId === ida ? 'A' : 'B');
      if (r) { const rv = r.order[0]; if (lastRev !== null && rv !== lastRev) revs++; lastRev = rv; if (r.order[0].type !== t.loco) headWagon = true; }   // in testa un altro pezzo = inversione
      if (r && trainDrawList().some(c => c.rpos.layer)) onBridge = true;
    }
    return { headWagon, seen: [...seen], carried: t.carried || 0, Bstore: JSON.stringify(B.store), Aout: JSON.stringify(A.outbox), revs, onBridge, money: game.stats && game.stats.cur.money.trains };
  }, r.ids);
  check(run.seen.includes('A') && run.seen.includes('B'), 'il treno si ferma in tutte e due le stazioni: ' + run.seen.join(','));
  check(run.revs >= 1 && !run.headWagon, 'alla fine della linea torna indietro, sempre con una locomotiva davanti (diesel con la locomotiva in coda): ' + run.revs + ' inversioni');
  check(run.onBridge, 'il treno passa sul ponte');
  check(run.carried > 0, 'passeggeri portati: ' + run.carried);
  check(/bread/.test(run.Bstore) && /coal/.test(run.Bstore), 'merce portata da A a B (pane nel carro coperto, carbone nella tramoggia): ' + run.Bstore);
  // linked: chi abita vicino ad A lavora vicino a B
  const link = await page.evaluate(([ida, idb]) => {
    buildTrainNet();
    const hs = [...game.buildings.values()].filter(isHome);
    const a = hs.find(h => h.ax < 30), b = hs.find(h => h.ax > 45);
    return a && b ? trainLinked(a, b) && busLinked(a, b) : null;
  }, r.ids);
  check(link === true, 'chi abita vicino a una stazione va col treno a lavorare vicino all\'altra');
  // secondo treno al contrario sulla stessa linea: non si passano attraverso
  const two = await page.evaluate(([ida, idb, idd]) => {
    game.trains.push({ id: 99, num: 2, depot: idd, loco: 'steam', wagons: ['coachOld', 'logs'], stops: [idb, ida], target: 0 });
    let overlap = 0, frames = 0, both = 0;
    for (let i = 0; i < 3000; i++) {
      simUpdate(0.1); window.__keep();
      if (TRAIN_RUN.size === 2) {
        both++;
        const sets = game.trains.map(t => { const r = TRAIN_RUN.get(t.id), s = new Set(); for (let q = r.S - trainLen(t); q <= r.S; q += 0.25) { const p = trainAt(r, q); s.add(Math.floor(p.mx) + ',' + Math.floor(p.my) + ',' + p.layer); } return s; });
        frames++; if ([...sets[0]].some(k => sets[1].has(k))) { overlap++; if (overlap < 6) console.log(JSON.stringify(game.trains.map(t => { const r = TRAIN_RUN.get(t.id); return [t.id, r.state, r.S.toFixed(2), r.wait.toFixed(1), r.blockBy, r.stopId]; }))); }
      }
    }
    return { frames, overlap, both, carried: game.trains.map(t => t.carried || 0) };
  }, r.ids);
  check(two.both > 100 && two.overlap / Math.max(1, two.frames) < 0.03 && two.carried.every(n => n > 0), `due treni sulla stessa linea: si sovrappongono in ${two.overlap} fotogrammi su ${two.frames}, passeggeri ${two.carried}`);
  // alta velocità: solo con la ferrovia elettrificata
  const hs = await page.evaluate(([ida, idb, idd]) => {
    const t = { id: 50, num: 3, depot: idd, loco: 'highspeed', wagons: ['coachHs'], stops: [ida, idb], target: 0 };
    const no = spawnTrain(t);   // sui binari normali non esce
    const p = planRoadLine('railEl', { x: 20, y: 30 }, { x: 60, y: 30 });
    buildRoadLine(p);
    const el = [20, 30, 35, 55, 60].map(x => game.map[30][x].path);
    const br = [...game.bridges.values()].filter(b => b.kind === 'bridge' && PATHS[bridgePath(b)].net === 'rail').map(bridgePath);
    return { no: !!no, el, br, wa: wagonAllowed('highspeed', 'boxcar'), wt: wagonAllowed('tram', 'coach') };
  }, r.ids);
  check(!hs.no && !hs.wa && !hs.wt, "l'alta velocità non esce sui binari normali e prende solo le sue carrozze");
  check(hs.el.every(p => p === 'railEl') && hs.br.every(p => p === 'railEl'), 'passandoci sopra la ferrovia diventa elettrificata (anche i ponti): ' + hs.el.join(',') + ' / ' + hs.br.join(','));
  // tram
  const tram = await page.evaluate(() => {
    const x0 = 20, y0 = 20;
    const p = planRoadLine('tram', { x: x0, y: y0 + 16 }, { x: x0 + 26, y: y0 + 16 });
    const res = buildRoadLine(p);
    const crosses = p.bridges.length;   // la strada di traverso a x0+27 non c'entra; nessun ponte qui
    game.rotation = 0;
    const s1 = useTool('tramStop', x0 + 3, y0 + 15), s2 = useTool('tramStop', x0 + 20, y0 + 15);
    game.rotation = 0;
    const d = useTool('trainDepot', x0 + 9, y0 + 17);   // rot 0: portone verso +v... prova anche con rot 2
    let dp = game.map[y0 + 17][x0 + 9].building;
    if (dp && depotNet(dp) !== 'tram') { removeBuilding(dp); game.rotation = 2; useTool('trainDepot', x0 + 9, y0 + 17); dp = game.map[y0 + 17][x0 + 9].building; }
    const a = game.map[y0 + 15][x0 + 3].building, b = game.map[y0 + 15][x0 + 20].building;
    closeDepot();
    game.trains.push({ id: 70, num: 1, depot: dp.id, loco: 'tram', wagons: ['tramMid'], stops: [a.id, b.id], target: 0 });
    a.waiting = 30;
    const seen = new Set();
    for (let i = 0; i < 1500; i++) { simUpdate(0.1); const r = TRAIN_RUN.get(70); if (r && r.state === 'dwell') seen.add(r.stopId); }
    return { ok: res.ok, s1: !!s1.ok, s2: !!s2.ok, net: depotNet(dp), seen: seen.size, carried: game.trains.find(t => t.id === 70).carried || 0, st: trainBldStatus(a) };
  });
  check(tram.ok && tram.s1 && tram.s2 && tram.net === 'tram', 'via del tram, fermate e deposito del tram');
  check(tram.seen === 2 && tram.carried > 0, `il tram va e viene tra le fermate (${tram.carried} passeggeri)`);
  // salvataggio: i treni ci sono ancora e ripartono dal deposito
  const sv = await page.evaluate(() => {
    const n = game.trains.length;
    saveGame('prova treni', true);
    const id = game.saveId;
    newGame(1, 128);
    const empty = game.trains.length;
    loadGame(id);
    for (let i = 0; i < 300; i++) simUpdate(0.1);
    return { n, empty, back: game.trains.length, running: TRAIN_RUN.size, paths: [game.map[30][20].path, game.map[36][22].path] };
  });
  check(sv.empty === 0 && sv.back === sv.n && sv.running >= 1 && sv.paths[0] === 'railEl' && sv.paths[1] === 'tram', `salvataggio: ${sv.back} treni, ${sv.running} ripartiti, binari ${sv.paths.join(',')}`);
  // traduzioni
  const miss = await page.evaluate(() => {
    const out = { en: [], es: [] };
    for (const lang of ['en', 'es']) {
      setLanguage(lang);
      const d = [...game.buildings.values()].find(b => b.kind === 'trainDepot');
      openDepot(d); TC.loco = 'diesel'; TC.wagons = ['boxcar']; renderDepot();
      const txt = document.getElementById('train-win').innerText;
      closeDepot();
      if (typeof missingText === 'function') out[lang] = missingText(lang).filter(s => /treno|tram|binari|stazion|deposito|vagon|locomotiv|fermat|ferrovi|carrozz|passegger|merci|pezzi|posti/i.test(s)).slice(0, 12);
      if (/Scegli la locomotiva|Aggiungi i vagoni|Compra e fai partire/.test(txt)) out[lang].push('finestra in italiano');
    }
    setLanguage('it');
    return out;
  });
  check(!miss.en.length && !miss.es.length, 'testi tradotti' + (miss.en.length || miss.es.length ? ': ' + JSON.stringify(miss) : ''));
  if (dir) {
    require('fs').mkdirSync(dir, { recursive: true });
    const shot = async (name, fn) => { await page.evaluate(fn); await page.waitForTimeout(150); await page.screenshot({ path: path.join(dir, name) }); };
    await page.evaluate(() => {
      window.__shotAt = (x, y, zi = 3) => { cam.zi = zi; const z = zoomLevel(); cam.x = view.w / 2 - (x - y) * TW / 2 * z; cam.y = view.h / 2 - ((x + y) * TH / 2 - game.map[y][x].elev * STEP) * z; game.tool = 'hand'; game.speed = 0; for (const h of game.buildings.values()) { h.powered = 1; h.watered = 1; } requestDraw(); drawFrame(); };
      window.__runTo = (id, pred, max = 3000) => { game.speed = 1; for (let i = 0; i < max; i++) { simUpdate(0.1); const r = TRAIN_RUN.get(id); if (r && pred(r)) break; } };
    });
    await shot('treni-linea.png', () => { window.__runTo(game.trains[0].id, r => r.state === 'run' && trainDrawList().some(c => c.rpos.layer)); const c = trainDrawList()[0]; window.__shotAt(Math.round(c.rpos.mx), Math.round(c.rpos.my), 2); });
    await shot('treni-ponte.png', () => { const c = trainDrawList().find(c => c.rpos.layer) || trainDrawList()[0]; window.__shotAt(Math.round(c.rpos.mx), Math.round(c.rpos.my), 4); });
    await shot('treni-stazione.png', () => { const t = game.trains[0]; window.__runTo(t.id, r => r.state === 'dwell'); const r = TRAIN_RUN.get(t.id), s = game.buildings.get(r.stopId); window.__shotAt(s.ax + 2, s.ay + 2, 3); });
    await shot('treni-tram.png', () => { window.__runTo(70, r => r.state === 'run'); const c = trainDrawList().find(c => c.type === 'tram') || trainDrawList()[0]; window.__shotAt(Math.round(c.rpos.mx), Math.round(c.rpos.my), 4); });
    await shot('treni-tunnel.png', () => window.__shotAt(52, 44, 3));
    await shot('treni-deposito.png', () => { const d = [...game.buildings.values()].find(b => b.kind === 'trainDepot'); window.__shotAt(d.ax + 1, d.ay + 1, 3); });
    await shot('treni-finestra.png', () => { const d = [...game.buildings.values()].find(b => b.kind === 'trainDepot'); openDepot(d, game.trains[0].id); });
    await page.evaluate(() => closeDepot());
  }
  check(!errs.length, 'nessun errore' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(ok ? 'TUTTO OK' : 'CI SONO ERRORI');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
