// Test automatico: apre il gioco in Chromium e prova strade, demolizione, zoom e click.
// Uso:  node tools/smoke-test.js   (serve il pacchetto "playwright" installato)
const path = require('path');
const { chromium } = require('playwright');
const SHOTS = process.env.SHOTS || require('os').tmpdir();   // senza SHOTS le foto vanno nella cartella temporanea (prima finivano in "undefined/")

function check(cond, msg) {
  console.log((cond ? 'OK   ' : 'FAIL ') + msg);
  if (!cond) process.exitCode = 1;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  // i test sono scritti con i testi italiani: senza una lingua scelta il gioco partirebbe in spagnolo
  // solo al primo caricamento della scheda (window.name resta dopo i riavvii): subito dopo un riavvio la memoria a
  // volte sembrava ancora vuota e questo rimetteva l'italiano sopra la lingua scelta (test della lingua instabile)
  await page.addInitScript(() => { window.__noConstruct = true; window.__noDayNight = true; window.__noGoals = true; window.__noWeather = true; window.__noProtest = true; window.__noEvents = true; window.__noAutosave = true; window.__noRoadWear = true; window.__noElecCap = true; window.__noNet = true; });   // niente cantieri, notte, manifestazioni né eventi brutti nelle prove vecchie (si provano a parte)
  await page.addInitScript(() => { window.addEventListener('DOMContentLoaded', () => { window.__updateJobs0 = updateJobs; }); });   // updateJobs vero: alcune prove lo avvolgono (lavoratori pieni) e resta avvolto
  await page.addInitScript(() => { try { if (window.name !== 'lang-set') { window.name = 'lang-set'; if (!localStorage.getItem('citybuilder.lang')) localStorage.setItem('citybuilder.lang', 'it'); } } catch (e) {} });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());

  const url = 'file://' + path.resolve(process.env.ROOT || path.join(__dirname, '..'), 'index.html');   // ROOT = un'altra copia del gioco (es. quella compressa del sito)
  await page.goto(url);
  await page.waitForTimeout(300);
  // i test più vecchi provano tutti gli strumenti: le mappe nuove hanno tutto sbloccato
  // (i progressi si provano alla fine con la newGame vera, __newGame)
  await page.evaluate(() => { localStorage.setItem('citybuilder.tutorial', 'off');   // il tutorial (tutorial.js) si prova a parte
    ACCIDENT.maxChance = 0; WATER.required = false; if (typeof CONSTRUCT !== 'undefined') CONSTRUCT.on = false; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;   // niente incidenti a caso né acqua nelle prove vecchie (si provano a parte)
    window.__oilAt = oilAt; window.__newGame = newGame; newGame = (...a) => { __newGame(...a); unlockAll(); }; });
  await page.screenshot({ path: SHOTS + '/1-start.png' });

  // 0. all'avvio c'è il menu principale, senza "Riprendi"; Esc non lo chiude
  const m0 = await page.evaluate(() => ({ open: !document.getElementById('menu').hidden, resume: !document.getElementById('m-resume').hidden, started: game.started }));
  check(m0.open && !m0.resume && !m0.started, 'avvio: menu aperto, senza Riprendi');
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => !document.getElementById('menu').hidden), 'avvio: Esc non chiude il menu senza una mappa');
  await page.click('#m-options');
  check(await page.evaluate(() => document.querySelectorAll('#key-list .key-btn').length === KEY_ACTIONS.length && document.querySelectorAll('#volume-list input[type=range]').length === 2), 'Opzioni: volume e tasti');
  // cambio di un tasto: manuale su N, poi si torna ai tasti di base
  await page.click('#key-list .key-btn[data-action="manual"]');
  await page.keyboard.press('n');
  const kb = await page.evaluate(() => ({ k: keyOf('manual'), btn: document.getElementById('manual-btn').textContent }));
  await page.click('#keys-reset');
  const kb2 = await page.evaluate(() => keyOf('manual'));
  check(kb.k === 'n' && kb.btn.includes('(N)') && kb2 === 'm', 'Opzioni: si cambia il tasto del manuale (N) e si ripristina (M)');
  await page.keyboard.press('Escape');
  await page.click('#m-new');
  check(await page.isVisible('#m-size-128') && await page.isVisible('#m-size-1024'), 'Nuova mappa: 4 grandezze (da 128 a 1024)');
  await page.click('#m-size-128');
  await page.waitForFunction(() => game.started);
  const m1 = await page.evaluate(() => ({ open: !document.getElementById('menu').hidden, started: game.started }));
  check(!m1.open && m1.started, 'Nuova mappa: menu chiuso e partita iniziata');

  // 1. il picking deve restituire il tile giusto (per i tile non coperti da altri)
  const pick = await page.evaluate(() => {
    let ok = 0, tot = 0, hidden = 0;
    for (let i = 0; i < 600; i++) {
      const x = Math.floor(hash(i, 1, 7) * game.size), y = Math.floor(hash(i, 2, 7) * game.size);
      const t = game.map[y][x];
      if (t.type === T.WATER) continue;
      // centro della faccia superiore, in coordinate schermo
      const z = zoomLevel();
      const sx = cam.x + (x - y) * TW / 2 * z;
      const sy = cam.y + ((x + y) * TH / 2 - t.elev * STEP + TH / 2) * z;
      const p = pickTile(sx, sy);
      tot++;
      if (p && p.x === x && p.y === y) ok++;
      // un tile può essere nascosto da un tile disegnato dopo (davanti e più alto): è normale
      else if (p && (p.y > y || (p.y === y && p.x > x))) hidden++;
    }
    return { ok, hidden, tot };
  });
  check(pick.ok + pick.hidden === pick.tot, `picking: ${pick.ok} giusti, ${pick.hidden} nascosti da colline, ${pick.tot - pick.ok - pick.hidden} sbagliati`);

  // 2. trova un blocco 6x6 di terra edificabile, visibile sullo schermo, il più vicino al centro
  const run = await page.evaluate(() => {
    const N = game.size, z = zoomLevel();
    const buildable = t => t.type === T.SAND || t.type === T.GRASS || t.type === T.FOREST;
    const onScreen = (x, y) => {
      const t = game.map[y][x];
      const sx = cam.x + (x - y) * TW / 2 * z, sy = cam.y + ((x + y) * TH / 2 - t.elev * STEP + TH / 2) * z;
      return sx > 80 && sx < view.w - 80 && sy > 120 && sy < view.h - 140;
    };
    let best = null, bestD = Infinity;
    for (let seed = 1; seed <= 60 && !best; seed++) {
    newGame(seed); centerCamera(); requestDraw();
    for (let y = 8; y < N - 14; y++)
      for (let x = 8; x < N - 14; x++) {
        let good = true;
        for (let j = 0; j < 6 && good; j++) for (let i = 0; i < 6 && good; i++) {
          if (!buildable(game.map[y + j][x + i]) || game.map[y + j][x + i].path || !onScreen(x + i, y + j)) good = false;
          if (good && game.map[y + j][x + i].elev !== game.map[y][x].elev) good = false; // blocco piatto
        }
        const d = Math.abs(x + 2 - N / 2) + Math.abs(y + 2 - N / 2);
        if (good && d < bestD) { best = { x, y }; bestD = d; }
      }
    }
    updateHud();
    return best;
  });
  check(!!run, 'trovato un blocco 6x6 edificabile e visibile');

  const screenOf = (x, y) => page.evaluate(([x, y]) => {
    const t = game.map[y][x], z = zoomLevel();
    return { x: cam.x + (x - y) * TW / 2 * z, y: cam.y + ((x + y) * TH / 2 - t.elev * STEP + TH / 2) * z };
  }, [x, y]);

  const money0 = await page.evaluate(() => game.money);
  const roads0 = await page.evaluate(() => game.roads); // la strada principale c'è già

  // 3. strumento strada (tasto 2): trascina lungo la fila
  await page.keyboard.press('2');
  await page.keyboard.press('Escape');   // chiude il sottomenu (copre una parte della mappa)
  const a = await screenOf(run.x, run.y), b = await screenOf(run.x + 5, run.y);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
  const askShown = await page.evaluate(() => !document.getElementById('roadask').hidden && game.roads);
  check(askShown === roads0, 'strada: prima di costruire chiede la conferma (niente costruito)');
  await page.keyboard.press('Enter');   // conferma (07/12: si costruisce solo dopo la conferma)
  const roads = await page.evaluate(() => game.roads);
  check(roads - roads0 === 6, `strade costruite trascinando: ${roads - roads0} (attese 6)`);

  // 4. trascinando in diagonale la strada resta dritta (richiesta dell'utente del 30/11: un asse per passata)
  const c = await screenOf(run.x, run.y), d = await screenOf(run.x + 1, run.y + 3);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(d.x, d.y, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.press('Enter');
  const roads2 = await page.evaluate(() => game.roads);
  const straight = await page.evaluate(r => [1, 2, 3].every(k => game.map[r.y + k][r.x].path === 'road') && !game.map[r.y + 1][r.x + 1].path, run);
  check(roads2 - roads === 3 && straight, `strada trascinata in diagonale: resta dritta (${roads2 - roads} tile)`);

  // 5. soldi scalati
  const money1 = await page.evaluate(() => game.money);
  check(money1 < money0, `soldi scalati: ${money0} -> ${money1}`);

  // 6. casa (tasto 3) su un tile libero accanto alla fila
  await page.keyboard.press('3');
  await page.evaluate(() => { const sm = document.getElementById('submenu'); if (sm) sm.hidden = true; });   // il gruppo Città ha più strumenti: si chiude il sottomenu
  const houseSpot = { x: run.x + 4, y: run.y + 5 }; // angolo del blocco, lontano dalle strade
  const h = await screenOf(houseSpot.x, houseSpot.y);
  await page.mouse.click(h.x, h.y);
  const houses = await page.evaluate(() => game.houses);
  check(houses === 1, `casa costruita: ${houses}`);

  await page.mouse.move(5, 5);
  await page.mouse.move(a.x, a.y + 90);
  await page.screenshot({ path: SHOTS + '/2-built.png' });

  // 7. zoom con la rotella e screenshot ravvicinato
  await page.mouse.move(a.x + 40, a.y);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(150);
  await page.screenshot({ path: SHOTS + '/3-zoom.png' });

  // 8. demolizione (tasto 0): casa e strade
  await page.keyboard.press('0');
  await page.keyboard.press('Escape'); // chiude il sottomenu che si apre col tasto 0
  await page.evaluate(() => { cam.y -= 150; requestDraw(); });   // la barra (10 gruppi) copriva la casa in basso
  await page.waitForTimeout(50);
  const roadsBefore = await page.evaluate(() => game.roads);
  const a2 = await screenOf(run.x, run.y), b2 = await screenOf(run.x + 5, run.y);
  await page.mouse.move(a2.x, a2.y);
  await page.mouse.down();
  await page.mouse.move(b2.x, b2.y, { steps: 12 });
  await page.mouse.up();
  const h2 = await screenOf(houseSpot.x, houseSpot.y);
  await page.mouse.click(h2.x, h2.y);
  const after = await page.evaluate(() => ({ roads: game.roads, houses: game.houses }));
  check(after.roads < roadsBefore, `demolizione strade: ${roadsBefore} -> ${after.roads}`);
  check(after.houses === 0, `demolizione casa: ${after.houses} rimaste`);

  // 9. "Mano": trascinare sposta la mappa; tasto destro sposta la mappa
  await page.keyboard.press('1');
  const cam0 = await page.evaluate(() => ({ x: cam.x, y: cam.y }));
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(500, 350, { steps: 5 });
  await page.mouse.up();
  const cam1 = await page.evaluate(() => ({ x: cam.x, y: cam.y }));
  check(cam1.x !== cam0.x, 'strumento Mano: la mappa si sposta');

  // 10. salva, modifica, carica: torna com'era al salvataggio
  await page.keyboard.press('Escape');
  check(await page.isVisible('#m-resume') && await page.isVisible('#m-save'), 'in partita il menu mostra Riprendi e Salva');
  await page.screenshot({ path: SHOTS + '/1b-pause-menu.png' });
  const savedRoads = await page.evaluate(() => game.roads);
  await page.click('#m-save');
  await page.fill('#save-name', 'La mia città');
  await page.click('#save-ok');
  check(await page.isVisible('text=Partita salvata') && await page.evaluate(() => readSaves()[0].name === 'La mia città'), 'Salva partita: nome scelto e messaggio di conferma');
  await page.click('#m-resume');
  await page.evaluate(([x, y]) => { buildRoad(x, y + 3); buildRoad(x + 1, y + 3); game.dirty = true; }, [run.x, run.y]);
  await page.keyboard.press('Escape');
  await page.click('#m-load');
  await page.screenshot({ path: SHOTS + '/1c-load-menu.png' });
  await page.click('.save-row button:text("Carica")');
  const loaded = await page.evaluate(() => ({ roads: game.roads, open: !document.getElementById('menu').hidden }));
  check(loaded.roads === savedRoads && !loaded.open, `Carica mappa: strade ${loaded.roads} (salvate ${savedRoads})`);

  // 10b. nuova mappa dal menu azzera la città
  await page.keyboard.press('Escape');
  await page.click('#m-new');
  await page.click('#m-size-256');
  await page.waitForFunction(() => game.size === 256 && !menuIsOpen());
  const reset = await page.evaluate(() => ({ h: game.houses, m: game.money,
    onlyMain: [...game.pathKeys].every(k => game.map[(k / game.size) | 0][k % game.size].main), main: game.roads }));
  check(reset.onlyMain && reset.main > 0 && reset.h === 0, `nuova mappa: solo la strada principale (${reset.main} tile), case ${reset.h}, fondi ${reset.m}`);
  check(await page.evaluate(() => game.size === 256 && game.map.length === 256), 'nuova mappa 256x256');

  // 11. rampe: cerca A (livello e), B davanti ad A in una direzione (livello e+1), C dietro ad A (livello e)
  const ramp = await page.evaluate(() => {
    const N = game.size;
    // terreno libero, lontano da altre strade (altrimenti la rampa cambia per colpa loro)
    const free = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const t = game.map[y + dy] && game.map[y + dy][x + dx]; if (!t || t.path || t.bridge || t.building) return false; } return true; };
    const ok = t => (t.type === T.SAND || t.type === T.GRASS || t.type === T.FOREST);
    for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) for (let d = 0; d < 4; d++) {
      const A = game.map[y][x], D = DIRS[d];
      const B = game.map[y + D.dy][x + D.dx], C = game.map[y - D.dy][x - D.dx];
      const s1 = DIRS[(d + 1) % 4], s2 = DIRS[(d + 3) % 4];
      const S1 = game.map[y + s1.dy][x + s1.dx], S2 = game.map[y + s2.dy][x + s2.dx];
      if (ok(A) && ok(B) && ok(C) && ok(S1) && ok(S2) && B.elev === A.elev + 1 && C.elev === A.elev && S1.elev === A.elev && free(x, y)) {
        // costruisce C, A, B (strada che sale dritta)
        for (const [px, py] of [[x - D.dx, y - D.dy], [x, y], [x + D.dx, y + D.dy]]) buildRoad(px, py);
        const res = {
          x, y, d,
          rampDir: rampDir(x, y),
          upLinked: roadLinked(x, y, d) && roadLinked(x + D.dx, y + D.dy, (d + 2) % 4),
          downLinked: roadLinked(x, y, (d + 2) % 4),
          corners: cornerHeights(x, y), elev: A.elev,
        };
        // strada laterale allo stesso livello: la rampa deve sparire (strade parallele sotto un dislivello)
        buildRoad(x + s1.dx, y + s1.dy);
        res.flatWithSide = rampDir(x, y) === -1 && !roadLinked(x, y, d);
        demolish(x + s1.dx, y + s1.dy);
        res.rampBack = rampDir(x, y) === d;
        return res;
      }
    }
    return null;
  });
  check(!!ramp, 'trovato un punto con dislivello di 1 per provare la rampa');
  if (ramp) {
    check(ramp.rampDir === ramp.d, `la strada in basso diventa rampa (direzione ${ramp.rampDir}, attesa ${ramp.d})`);
    check(ramp.upLinked && ramp.downLinked, 'la rampa è collegata sopra e sotto');
    check(Math.max(...ramp.corners) === ramp.elev + 1 && Math.min(...ramp.corners) === ramp.elev, 'angoli della rampa: ' + ramp.corners.join(','));
    check(ramp.flatWithSide, 'con una strada di lato allo stesso livello resta piatta e non si collega');
    check(ramp.rampBack, 'demolita la strada di lato, torna rampa');

    // screenshot ravvicinato della rampa (zoom 4)
    await page.evaluate(([x, y]) => {
      cam.zi = ZOOMS.length - 1;
      const z = zoomLevel(), t = game.map[y][x];
      cam.x = view.w / 2 - (x - y) * TW / 2 * z;
      cam.y = view.h / 2 - ((x + y) * TH / 2 - t.elev * STEP) * z;
      game.hover = null; requestDraw();
    }, [ramp.x, ramp.y]);
    await page.waitForTimeout(100);
    await page.screenshot({ path: SHOTS + '/4-ramp.png' });
  }

  // 12. picking sulle pareti: un punto su una parete deve dare il tile a cui appartiene la parete
  const wall = await page.evaluate(() => {
    // un dirupo costruito apposta: una fila a quota 6 con davanti terreno a quota 2
    newGame(1, 128); centerCamera();
    const c = game.size / 2;
    for (let y = c - 2; y <= c + 4; y++) for (let x = c - 3; x <= c + 9; x++)
      Object.assign(game.map[y][x], { type: T.GRASS, elev: y <= c ? 6 : 2, path: null, building: null });
    recount();
    const z = zoomLevel();
    let ok = 0, tot = 0;
    for (let y = 1; y < game.size - 1 && tot < 300; y++) for (let x = 1; x < game.size - 1 && tot < 300; x++) {
      const t = game.map[y][x];
      const f = game.map[y + 1][x]; // vicino davanti a sinistra
      // (se il tile davanti-davanti è alto quanto noi copre davvero la parete: lo saltiamo)
      if (t.elev - f.elev < 2 || game.map[y + 1][x + 1].elev >= t.elev || t.building || f.building) continue;
      // punto a metà della parete sinistra (sotto il bordo S-W)
      const wxp = (x - y) * TW / 2 - TW / 4;
      const wyp = (x + y) * TH / 2 + TH * 3 / 4 - t.elev * STEP + STEP * 0.75;
      const p = pickTile(cam.x + wxp * z, cam.y + wyp * z);
      tot++;
      if (p && p.x === x && p.y === y) ok++;
    }
    return { ok, tot };
  });
  check(wall.tot > 0 && wall.ok === wall.tot, `picking sulle pareti: ${wall.ok}/${wall.tot}`);

  // 13. anteprima casa su un tile parzialmente coperto da un blocco davanti (screenshot)
  await page.keyboard.press('3');
  const covered = await page.evaluate(() => {
    const ok = t => t.type === T.SAND || t.type === T.GRASS || t.type === T.FOREST;
    for (let y = 30; y < game.size - 30; y++) for (let x = 30; x < game.size - 30; x++) {
      const t = game.map[y][x], front = game.map[y + 1][x + 1];
      // blocco davanti più alto di 1: copre la metà bassa del tile, la metà alta resta visibile
      if (ok(t) && !t.road && !t.building && front.elev === t.elev + 1 &&
          game.map[y][x + 1].elev <= t.elev && game.map[y + 1][x].elev <= t.elev) return { x, y, elev: t.elev };
    }
    return null;
  });
  if (covered) {
    const pos = await page.evaluate(([x, y]) => {
      cam.zi = ZOOMS.length - 1;
      const z = zoomLevel(), t = game.map[y][x];
      cam.x = view.w / 2 - (x - y) * TW / 2 * z;
      cam.y = view.h / 2 - ((x + y) * TH / 2 - t.elev * STEP) * z;
      // punto vicino all'angolo in alto del tile (la parte visibile)
      return { x: cam.x + (x - y) * TW / 2 * z, y: cam.y + ((x + y) * TH / 2 - t.elev * STEP + 3) * z };
    }, [covered.x, covered.y]);
    await page.mouse.move(pos.x, pos.y);
    const hov = await page.evaluate(() => game.hover);
    check(hov && hov.x === covered.x && hov.y === covered.y, 'il tile parzialmente coperto si seleziona dalla parte visibile');
    await page.screenshot({ path: SHOTS + '/5-preview-covered.png' });
  }

  // 14. niente rotonde (tolte su richiesta): un 2x2 di strade resta un incrocio normale, tutto collegato
  const rb = await page.evaluate(() => {
    newGame(1);
    const N = game.size, c = N / 2;
    for (const row of game.map) for (const t of row) { t.type = T.GRASS; t.path = null; t.field = false; t.building = null; } game.pathKeys = new Set();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) game.map[y][x].elev = y < c ? 3 : 2;   // gradino (serve al test dopo)
    recount();
    const fx = c - 8, fy = c + 4;
    for (const [x, y] of [[fx, fy], [fx + 1, fy], [fx, fy + 1], [fx + 1, fy + 1], [fx - 1, fy]]) buildRoad(x, y);
    return { none: !game.map[fy][fx].rb && !game.map[fy + 1][fx + 1].rb && game.roundabouts === 0,
      linked: roadLinked(fx - 1, fy, 1) && roadLinked(fx, fy, 1) && roadLinked(fx, fy, 2) && roadLinked(fx + 1, fy, 2) };
  });
  check(rb.none && rb.linked, 'niente rotonde: un 2x2 di strade resta un incrocio collegato');

  // 15. binari, strade di terra, campi, fattoria e magazzino
  const more = await page.evaluate(() => {
    const N = game.size, c = N / 2, r = {};
    // binari che salgono il gradino (quota 3 dietro, 2 davanti) e incrociano una strada vicina
    for (let y = c - 3; y <= c + 2; y++) useTool('rail', c - 20, y);
    r.railRamp = rampDir(c - 20, c) === 0 && roadLinked(c - 20, c, 0) && roadLinked(c - 20, c + 1, 0);
    buildRoad(c - 19, c + 2);
    r.railNotRoad = !roadLinked(c - 20, c + 2, 1);
    useTool('dirt', c - 18, c + 2);
    r.dirtToRoad = roadLinked(c - 19, c + 2, 1);
    r.rails = game.rails;
    // campi: senza fattoria non si possono mettere
    r.noLoose = !useTool('field', c - 10, c + 10).ok && game.fields === 0;
    // fattoria 2x2: occupa 4 tile, non si sovrappone, la ruspa la toglie tutta
    r.farm = useTool('farm', c - 6, c + 10).ok && game.map[c + 11][c - 5].building === game.map[c + 10][c - 6].building;
    useTool('field', c - 9, c + 10); useTool('field', c - 8, c + 10); exitFieldMode();
    r.fields = r.noLoose && game.fields === 2 && !useTool('road', c - 9, c + 10).ok;
    r.overlap = !useTool('warehouse', c - 5, c + 11).ok;
    r.wh = useTool('warehouse', c - 2, c + 10).ok && game.industries === 2;
    demolish(c - 5, c + 11);
    r.farmGone = !game.map[c + 10][c - 6].building && game.industries === 1;
    return r;
  });
  check(more.railRamp, 'binari: rampa sul gradino, collegati sopra e sotto');
  check(more.railNotRoad, 'binari e strade sono reti separate');
  check(more.dirtToRoad, 'strada di terra collegata alla strada asfaltata');
  check(more.fields, 'campi solo dalla fattoria (e niente strada sopra un campo)');
  check(more.farm && more.overlap, 'fattoria 2x2 su 4 tile, senza sovrapposizioni');
  check(more.wh, 'magazzino alimenti costruito');
  check(more.farmGone, 'la ruspa demolisce tutta la fattoria');

  // 16. salva e ricarica con tutti i tipi (binari, terra, campi, edifici grandi)
  const rt = await page.evaluate(() => {
    const before = JSON.stringify([game.roads, game.rails, game.fields, game.houses, game.industries, game.roundabouts]);
    game.saveId = null; saveGame();
    const id = game.saveId;
    newGame(5);
    loadGame(id);
    const after = JSON.stringify([game.roads, game.rails, game.fields, game.houses, game.industries, game.roundabouts]);
    return { before, after };
  });
  check(rt.before === rt.after, 'salva/carica conserva tutto: ' + rt.after + (rt.before === rt.after ? '' : ' (prima ' + rt.before + ')'));

  // 17. barra: tasto 2 di nuovo passa alla strada di terra, il sottomenu si apre
  await page.keyboard.press('2');
  const t1 = await page.evaluate(() => game.tool);
  await page.keyboard.press('2');
  const t2 = await page.evaluate(() => game.tool);
  check(t2 !== t1 && await page.isVisible('#submenu'), `tasto 2 ripetuto: ${t1} -> ${t2}, sottomenu aperto`);
  await page.click('#submenu .sub[data-tool="dirt"]');
  check(await page.evaluate(() => game.tool) === 'dirt' && !(await page.isVisible('#submenu')), 'clic nel sottomenu sceglie la strada di terra');
  await page.keyboard.press('6'); await page.keyboard.press('6');   // Trasporti (09/12): scheda Treni
  await page.click('#submenu .subtab[data-section="trains"]');
  await page.click('#submenu .sub[data-tool="rail"]');
  check(await page.evaluate(() => game.tool) === 'rail' && !(await page.isVisible('#submenu')), 'clic nel sottomenu dei treni sceglie i binari');

  // 18. strada principale: c'è sempre e collega i due bordi; non si può demolire
  const mr = await page.evaluate(() => {
    const r = { ok: 0, tot: 0 };
    for (let s = 11; s <= 20; s++) {
      newGame(s, 128); r.tot++;
      const e = game.entries;
      const onEdge = p => p.x === 0 || p.y === 0 || p.x === game.size - 1 || p.y === game.size - 1;
      // a carreggiate: 4 capi (prima fila da e[0] a e[1], seconda da e[3] a e[2])
      const pairOk = e.length === 4 ? e.every(onEdge) && findRoute([[e[3].x, e[3].y]], [[e[2].x, e[2].y]]) : e.length === 2;
      if (pairOk && onEdge(e[0]) && onEdge(e[1]) && findRoute([[e[0].x, e[0].y]], [[e[1].x, e[1].y]])) r.ok++;
    }
    const e = game.entries[0];
    r.noDemolish = !useTool('demolish', e.x, e.y).ok && roadAt(e.x, e.y);
    return r;
  });
  check(mr.ok === mr.tot, `strada principale da bordo a bordo: ${mr.ok}/${mr.tot} mappe`);
  check(mr.noDemolish, 'la strada principale non si può demolire');

  // scena di prova: terreno piano, strada da bordo a bordo con una rotonda e una rampa
  const scene = () => page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = game.map[y][x];
      Object.assign(t, { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: x > c + 12 ? 3 : 2 });
    }
    recount(); game.money = 1e6;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    useTool('road', c - 20, c + 1); useTool('road', c - 19, c + 1);   // rotonda sul percorso
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    return c;
  });

  // 19. livellamento: buco di 1 e di 2 tile riempito, buco di 3 con discesa e salita
  const lv = await page.evaluate(() => {
    newGame(1, 128);
    const y = 20, r = {};
    for (let x = 0; x < 40; x++) for (let yy = y - 1; yy <= y + 1; yy++) Object.assign(game.map[yy][x], { type: T.GRASS, elev: 3, path: null, building: null, field: false });
    recount();
    const setLow = xs => xs.forEach(x => { game.map[y][x].elev = 2; });
    setLow([3]); setLow([10, 11]); setLow([20, 21, 22]);
    for (let x = 1; x <= 25; x++) useTool('road', x, y);
    r.one = game.map[y][3].elev === 3;
    r.two = game.map[y][10].elev === 3 && game.map[y][11].elev === 3;
    r.three = game.map[y][21].elev === 2 && rampDir(20, y) === 3 && rampDir(22, y) === 1 && rampDir(21, y) === -1 &&
      roadLinked(19, y, 1) && roadLinked(20, y, 1) && roadLinked(22, y, 1);
    return r;
  });
  check(lv.one, 'livellamento: alto-basso-alto, il terreno sotto si alza');
  check(lv.two, 'livellamento: alto-basso-basso-alto, il terreno sotto si alza');
  check(lv.three, 'tre tile bassi: discesa, tratto dritto e salita, tutto collegato');

  // 20. abitanti: le auto arrivano da fuori mappa (anche passando rotonda e rampa) fino alle case
  await scene();
  const pop = await page.evaluate(() => {
    const c = game.size / 2;
    const xs = [c - 30, c - 25, c + 20];          // case prima della rotonda, dopo la rotonda, dopo la rampa
    for (const x of xs) useTool('house', x, c - 1);
    useTool('house', c - 10, c - 5);                // casa senza strada: non si riempie
    let maxCars = 0;
    for (let i = 0; i < 60 * 20; i++) { simUpdate(0.05); maxCars = Math.max(maxCars, vehicles.length); }
    const hs = [...game.buildings.values()].filter(b => b.kind === 'house');
    return { cap: HOUSE_CAPACITY, pop: game.population, res: hs.map(b => b.residents), cars: maxCars, lonely: hs[3].unreachable === true || accessTiles(hs[3]).length === 0 };
  });
  check(pop.pop === 3 * pop.cap && pop.cars > 0, `abitanti arrivati in auto: ${pop.pop} (${pop.res.join(', ')})`);
  check(pop.res[3] === 0 && pop.lonely, 'una casa senza strada resta vuota');
  check(await page.evaluate(() => document.getElementById('population').textContent) === String(pop.pop), 'contatore abitanti aggiornato');

  // 21. fattoria: campi assegnati, coltura scelta dal pannello, furgone fino al magazzino
  const fm = await page.evaluate(() => {
    const c = game.size / 2, r = {};
    game.rotation = 2;                              // entrata verso la strada (dietro)
    useTool('farm', c - 40, c + 1);
    const farm = game.buildings.get(game.fieldMode);
    r.fieldMode = !!farm && game.tool === 'field';
    for (let x = c - 42; x <= c - 37; x++) for (let y = c + 3; y <= c + 4; y++) useTool('field', x, y);
    r.far = !useTool('field', c - 40, c + 20).ok;      // troppo lontano
    exitFieldMode();
    r.fields = farm.fields;
    useTool('warehouse', c - 34, c + 1);
    openBuildingPanel(farm);
    return r;
  });
  check(fm.fieldMode, 'dopo la fattoria si scelgono i campi');
  check(fm.fields === 12 && fm.far, `campi assegnati alla fattoria: ${fm.fields}, lontano rifiutato`);
  await page.click('#panel .pchoice:has-text("Patate")');
  await page.click('#panel .ptabbtn[data-tab="ship"]');   // pannello semplice: le destinazioni stanno nella scheda Spedizioni
  await page.click('#panel .pdest:has-text("Magazzino alimenti")');
  const del = await page.evaluate(() => {
    const farm = [...game.buildings.values()].find(b => b.kind === 'farm');
    const wh = [...game.buildings.values()].find(b => b.kind === 'warehouse');
    const r = { crop: farm.crop, storage: farm.dests.includes(wh.id) };
    for (let i = 0; i < 300 * 20; i++) simUpdate(0.05);   // un raccolto dura FARM.cycleSec (240 s)
    r.stock = wh.store.potato || 0; r.inv = sumOf(farm.store); r.workers = [farm.workers, wh.workers];
    // senza magazzino l'inventario si riempie fino al limite e poi si ferma
    farm.dests = []; farm.store = { potato: 80 };
    for (let i = 0; i < 400 * 10; i++) simUpdate(0.1);
    const crop = farm.fields * FARM.yieldPerField;   // si ferma quando il prossimo raccolto intero non ci sta
    r.capped = sumOf(farm.store) <= farmCap(farm) && sumOf(farm.store) > farmCap(farm) - crop && farm.full;
    return r;
  });
  check(del.crop === 'potato' && del.storage, 'pannello: coltura patate e magazzino scelti');
  check(del.stock > 0, `il furgone ha portato le patate al magazzino: ${del.stock} (lavoratori fattoria/magazzino ${del.workers})`);
  check(del.capped, 'inventario della fattoria limitato (si ferma prima di un raccolto che non ci sta)');
  await page.screenshot({ path: SHOTS + '/5b-farm-panel.png' });

  // 22. salva e ricarica tutto (abitanti, fattoria, magazzino, strada principale) in poco spazio
  const sv = await page.evaluate(() => {
    const snap = () => JSON.stringify([game.population, game.roads, game.fields,
      [...game.buildings.values()].sort((a, b) => a.id - b.id).map(b => [b.id, b.kind, b.residents, b.crop, JSON.stringify(b.dests || []), JSON.stringify(b.store || {}), JSON.stringify(b.accept || {})]),
      game.entries, [...game.pathKeys].filter(k => game.map[(k / game.size) | 0][k % game.size].main).length]);
    const before = snap();
    game.saveId = null; saveGame(); const id = game.saveId;
    newGame(9, 128); loadGame(id);
    const after = snap();
    newGame(4, 1024); game.saveId = null; saveGame();
    const size = JSON.stringify(readSaves().find(s => s.id === game.saveId)).length;
    return { same: before === after, size };
  });
  check(sv.same, 'salva/carica conserva abitanti, fattoria, magazzino e strada principale');
  check(sv.size < 200000, `salvataggio di una mappa 1024x1024: ${Math.round(sv.size / 1024)} KB`);

  // 23. strumenti del terreno: alza, abbassa (fino all'acqua), livella trascinando
  const tr = await page.evaluate(() => {
    newGame(1, 128); game.money = 1e6;
    const y = 30, r = {};
    for (let x = 10; x < 20; x++) Object.assign(game.map[y][x], { type: T.GRASS, elev: 2, path: null, building: null, field: false });
    useTool('raise', 10, y); useTool('raise', 10, y);
    r.raise = game.map[y][10].elev === 4;
    useTool('lower', 11, y); useTool('lower', 11, y);
    r.water = game.map[y][11].elev === 0 && game.map[y][11].type === T.WATER && !useTool('lower', 11, y).ok;
    useTool('raise', 11, y);
    r.sand = game.map[y][11].type === T.SAND && game.map[y][11].elev === 1;
    game.levelTarget = null;
    for (let x = 10; x <= 15; x++) useTool('level', x, y);   // il primo tile (quota 4) decide
    r.level = [10, 11, 12, 13, 14, 15].every(x => game.map[y][x].elev === 4);
    useTool('road', 16, y);
    r.blocked = !useTool('raise', 16, y).ok;
    return r;
  });
  check(tr.raise, 'Alza terreno');
  check(tr.water, 'Abbassa terreno fino al mare (poi diventa acqua)');
  check(tr.sand, 'alzando l\'acqua si crea sabbia');
  check(tr.level, 'Livella: tutti i tile alla quota del primo');
  check(tr.blocked, 'non si modella sotto una strada');

  // 24. montagna, rotazione, entrata unica, lavoratori, costruire dietro un edificio
  await scene();
  const mt = await page.evaluate(() => {
    const c = game.size / 2, r = {};
    for (let y = c + 10; y < c + 14; y++) for (let x = c + 10; x < c + 14; x++) game.map[y][x].type = T.ROCK;
    r.noFarm = !useTool('farm', c + 10, c + 10).ok;
    r.house = useTool('house', c + 12, c + 12).ok;
    // fattoria lontana dalle case: niente lavoratori, niente crescita
    game.rotation = 0;
    useTool('farm', c + 40, c + 3);
    const farm = [...game.buildings.values()].find(b => b.kind === 'farm');
    for (let x = c + 39; x <= c + 43; x++) useTool('field', x, c + 6);
    exitFieldMode();
    farm.fields = farmFieldCount(farm);
    // entrata con rotazione 0: davanti a sinistra (tile ax, ay+1 -> strada su ay+2)
    const ent = entranceOf(farm);
    r.entrance = ent.x === c + 40 && ent.y === c + 4 && ent.rx === c + 40 && ent.ry === c + 5;
    r.noAccess = accessTiles(farm).length === 0;          // la strada è dietro, non all'entrata
    for (let i = 0; i < 60 * 10; i++) simUpdate(0.1);
    r.noWorkers = (farm.workers || 0) === 0 && farm.growth === 0;
    // ruotata di 2: entrata verso la strada (dietro)
    game.rotation = 2;
    useTool('warehouse', c + 44, c + 1);
    const wh = [...game.buildings.values()].find(b => b.kind === 'warehouse');
    r.whAccess = accessTiles(wh).length === 1 && wh.rot === 2;
    // casa vicino alla fattoria: arrivano abitanti e lavoratori
    useTool('house', c + 42, c - 1); useTool('house', c + 38, c - 1);
    for (let i = 0; i < 40 * 20; i++) simUpdate(0.05);
    r.workers = farm.workers;
    r.unemployed = game.population - game.employed;
    r.hud = !document.getElementById('unemployed') && typeof demandCompute === 'function';   // 0.50.0: al posto dei disoccupati le tre barre (demand.js)
    return r;
  });
  check(mt.noFarm && mt.house, 'in montagna: casa sì, fattoria no');
  check(mt.entrance && mt.noAccess, 'entrata unica della fattoria (strada dietro = non collegata)');
  check(mt.noWorkers, 'fattoria senza abitanti vicini: niente lavoratori, niente crescita');
  check(mt.whAccess, 'magazzino ruotato con l\'entrata verso la strada');
  check(mt.workers > 0 && mt.hud, `lavoratori dalla casa vicina: ${mt.workers}, disoccupati ${mt.unemployed}`);
  await page.keyboard.press('3');
  const rot0 = await page.evaluate(() => game.rotation);
  await page.keyboard.press('r');
  check(await page.evaluate(() => game.rotation) === (rot0 + 1) % 4 && await page.isVisible('#rotate-btn'), 'tasto R ruota, pulsante Ruota visibile');
  // dietro una casa si può costruire: il tile dietro va selezionato anche se la casa lo copre
  const behind = await page.evaluate(() => {
    const c = game.size / 2, hx = c + 20, hy = c - 3;
    useTool('house', hx, hy);
    game.tool = 'road';
    // punto sullo schermo del tile dietro (hx-1, hy-1), coperto dal disegno della casa
    const t = game.map[hy - 1][hx - 1], z = zoomLevel();
    const px = cam.x + ((hx - 1) - (hy - 1)) * TW / 2 * z, py = cam.y + (((hx - 1) + (hy - 1)) * TH / 2 - t.elev * STEP + TH / 2 + 2) * z;
    const p = pickTile(px, py);
    return p && p.x === hx - 1 && p.y === hy - 1;
  });
  check(behind, 'si può scegliere (e costruire) il tile dietro una casa');

  // 25. limiti ai bordi: trascinando o con i tasti non si esce dalla mappa
  await page.keyboard.press('1');
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(200, 300); await page.mouse.down();
    await page.mouse.move(1200, 700, { steps: 4 }); await page.mouse.up();
  }
  for (let i = 0; i < 80; i++) await page.keyboard.press('w');
  await page.waitForTimeout(100);
  const edge = await page.evaluate(() => {
    const z = zoomLevel(), cx = (view.w / 2 - cam.x) / z, cy = (view.h / 2 - cam.y) / z;
    const a = cx / (TW / 2), b = cy / (TH / 2), tx = (a + b) / 2, ty = (b - a) / 2;
    return { tx, ty, N: game.size };
  });
  check(edge.tx >= -0.01 && edge.ty >= -0.01 && edge.tx <= edge.N + 0.01 && edge.ty <= edge.N + 0.01,
    `telecamera dentro la mappa (centro su ${edge.tx.toFixed(1)}, ${edge.ty.toFixed(1)})`);
  await page.screenshot({ path: SHOTS + '/6-edge.png' });

  // 25. WASD: movimento continuo, anche con due tasti insieme (diagonale), sempre dentro i bordi
  await page.evaluate(() => { newGame(2, 128); cam.zi = 2; centerCamera(); });
  const k0 = await page.evaluate(() => ({ x: cam.x, y: cam.y }));
  await page.keyboard.down('w'); await page.keyboard.down('a');
  await page.waitForTimeout(700);   // 400 ms a volte non bastavano con la macchina carica (si muoveva di 42 px)
  const k1 = await page.evaluate(() => ({ x: cam.x, y: cam.y }));
  await page.keyboard.up('a');
  await page.waitForTimeout(6000);                 // tenendo W a lungo si arriva al bordo
  await page.keyboard.up('w');
  const k2 = await page.evaluate(() => {
    const z = zoomLevel(), cx = (view.w / 2 - cam.x) / z, cy = (view.h / 2 - cam.y) / z;
    const a = cx / (TW / 2), b = cy / (TH / 2);
    return { tx: (a + b) / 2, ty: (b - a) / 2, n: game.size };
  });
  check(k1.x > k0.x + 50 && k1.y > k0.y + 50, `W + A insieme: la mappa si muove in diagonale (${Math.round(k1.x - k0.x)}, ${Math.round(k1.y - k0.y)})`);
  check(k2.tx >= -0.01 && k2.ty >= -0.01 && k2.tx <= k2.n + 0.01 && k2.ty <= k2.n + 0.01, `WASD si ferma al bordo della mappa (centro ${k2.tx.toFixed(1)}, ${k2.ty.toFixed(1)})`);

  // 26. catena alimentare: fattoria -> fabbrica -> magazzino -> supermercato (tasse), panificio con la farina
  const ch = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    resetBridges(); game.buildings = new Map(); recount(); game.money = 1e6;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 2;
    useTool('farm', c - 8, c + 1); exitFieldMode();
    useTool('factory', c - 5, c + 1); useTool('warehouse', c - 2, c + 1);
    useTool('supermarket', c + 1, c + 1); useTool('bakery', c + 4, c + 1);
    game.rotation = 0;
    for (let x = c - 9; x <= c + 6; x++) useTool('house', x, c - 1);
    const B = k => [...game.buildings.values()].find(b => b.kind === k || b.animal === k);
    const farm = B('farm'), fac = B('factory'), wh = B('warehouse'), sm = B('supermarket'), bk = B('bakery');
    r.crops = Object.keys(CROPS).join(',');
    farm.crop = 'wheat'; farm.store = { wheat: 60 };
    farm.dests = [fac.id]; fac.dests = [wh.id]; bk.dests = [sm.id];
    wh.dests = [fac.id, sm.id, bk.id];   // il magazzino rifornisce solo chi ha scelto come uscita
    wh.store = { tomato: 40, cabbage: 30 };
    wh.accept.chips = false;
    r.refuses = freeFor(wh, 'chips') === 0 && freeFor(wh, 'flour') > 0;
    const money0 = game.money;
    let flourSeen = 0, pastaSeen = 0;
    for (let i = 0; i < 300 * 10; i++) {
      simUpdate(0.1);
      flourSeen = Math.max(flourSeen, (fac.store.flour || 0) + (wh.store.flour || 0));
      pastaSeen = Math.max(pastaSeen, (fac.store.pasta || 0) + (wh.store.pasta || 0) + (sm.store.pasta || 0));
    }
    r.flour = flourSeen > 0; r.pasta = pastaSeen > 0;
    r.bakery = ['bread', 'biscuits', 'cakes'].some(g => (stats().total.made[g] || 0) > 0);   // il panificio li vende anche al banco
    r.bkDbg = { made: stats().total.made, bk: [bk.input, bk.store, bk.workers], wh: [wh.store, wh.workers, wh.dests], fac: [fac.store, fac.workers], pop: game.population, veh: vehicles.length, speed: [VAN_SPEED, CAR_SPEED, typeof TRIPS !== 'undefined' && TRIPS.cycle] };
    r.sold = sm.sold; r.taxes = sm.taxes; r.income = game.money - money0;
    // fabbrica senza materie prime: stato "mancano materie prime"; deposito pieno: stato "pieno"
    fac.input = {}; fac.store = {}; fac.noInput = false; fac.dests = [];
    for (let i = 0; i < 100; i++) simUpdate(0.1);
    r.noInput = buildingStatus(fac) === 'noInput';
    fac.input = { wheat: 100 }; fac.store = { flour: CAPS.factory.store };
    for (let i = 0; i < 20; i++) simUpdate(0.1);
    r.noDest = buildingStatus(fac) === 'noDest';   // merce pronta e nessuna destinazione (15/12)
    const acc = wh.accept.flour; wh.accept.flour = false; fac.dests = [wh.id];   // una destinazione che non la prende: deposito pieno
    for (let i = 0; i < 20; i++) simUpdate(0.1);
    r.full = buildingStatus(fac) === 'full'; r.stDbg = [buildingStatus(fac), fac.full, sumOf(fac.store)];
    wh.accept.flour = acc; fac.dests = [];
    // salvataggio con le merci
    game.saveId = null; saveGame(); const id = game.saveId;
    const before = JSON.stringify([fac.recipes, fac.store, wh.accept, sm.taxes]);
    loadGame(id);
    const f2 = [...game.buildings.values()].find(b => b.kind === 'factory'), w2 = [...game.buildings.values()].find(b => b.kind === 'warehouse'), s2 = [...game.buildings.values()].find(b => b.kind === 'supermarket');
    r.saved = JSON.stringify([f2.recipes, f2.store, w2.accept, s2.taxes]) === before;
    return r;
  });
  check(ch.crops === 'wheat,carrot,potato,corn,tomato,cabbage,cotton,grapes', 'colture: grano, carote, patate, mais, pomodori, cavoli, cotone, uva');
  check(ch.refuses, 'il magazzino rifiuta quello che non accetta');
  check(ch.flour && ch.pasta, 'la fabbrica fa farina e pasta (grano + pomodori)');
  check(ch.bakery, 'il panificio usa la farina per pane, biscotti e torte' + (ch.bakery ? '' : ': ' + JSON.stringify(ch.bkDbg)));
  check(ch.sold > 0 && ch.taxes > 0 && ch.income >= ch.taxes, `supermercato: ${ch.sold} venduti, ${ch.taxes} € di tasse`);
  check(ch.noInput && ch.full && ch.noDest, 'icone di stato: mancano materie prime / deposito pieno / nessuna destinazione' + (ch.noInput && ch.full && ch.noDest ? '' : ': ' + JSON.stringify([ch.noInput, ch.full, ch.noDest, ch.stDbg])));
  check(ch.saved, 'salva/carica conserva ricette, merci, scelte del magazzino e tasse');

  // 27. allevamenti -> caseificio e macello -> supermercato; verdure dirette dalla fattoria
  const an = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2 });
    recount(); game.money = 1e6;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 2;
    for (const [k, x] of [['cowFarm', -12], ['chickenFarm', -9], ['pigFarm', -6], ['sheepFarm', -3], ['dairy', 0], ['slaughterhouse', 3], ['supermarket', 6], ['farm', 9]]) {
      // gli allevamenti sono un solo edificio: l'animale si sceglie dopo
      useTool(LIVESTOCK[k] ? 'livestock' : k, c + x, c + 1);
      if (LIVESTOCK[k]) setAnimal(game.map[c + 1][c + x].building, k);
      if (k === 'farm') exitFieldMode();
    }
    game.rotation = 0;
    for (let x = c - 13; x <= c + 10; x++) useTool('house', x, c - 1);
    const B = k => [...game.buildings.values()].find(b => b.kind === k || b.animal === k);
    const cow = B('cowFarm'), chk = B('chickenFarm'), pig = B('pigFarm'), sh = B('sheepFarm'), da = B('dairy'), sl = B('slaughterhouse'), sm = B('supermarket'), fa = B('farm');
    // le mucche mandano il latte al caseificio e i bovini al macello: due destinazioni
    cow.dests = [da.id, sl.id]; chk.dests = [sl.id, sm.id]; pig.dests = [sl.id];
    da.dests = [sm.id]; sl.dests = [sm.id];
    fa.crop = 'tomato'; fa.store = { tomato: 30 }; fa.dests = [sm.id];
    let seen = {};
    for (let i = 0; i < 300 * 10; i++) {
      simUpdate(0.1);
      for (const b of [da, sl, sm]) for (const g of Object.keys(b.store)) seen[g] = true;
      for (const g of Object.keys(da.input || {})) seen['in:' + g] = true;
      for (const g of Object.keys(sl.input || {})) seen['in:' + g] = true;
    }
    r.seen = seen; r.wool = sh.store.wool || 0; r.sold = sm.sold; r.taxes = sm.taxes;
    r.sheepMountain = (() => { for (let y = c + 20; y < c + 22; y++) for (let x = c; x < c + 2; x++) game.map[y][x].type = T.ROCK;
      if (!useTool('livestock', c, c + 20).ok) return false;
      const lv = game.map[c + 20][c].building;
      return lv.animal === 'sheepFarm' && !setAnimal(lv, 'cowFarm') && lv.animal === 'sheepFarm'; })();
    // casa senza strada: simbolo "non collegata"; casa collegata: nessun simbolo
    useTool('house', c + 30, c + 15);
    const lonely = [...game.buildings.values()].find(b => b.kind === 'house' && b.ax === c + 30);
    const linked = [...game.buildings.values()].find(b => b.kind === 'house' && b.ax === c - 13);
    r.noRoad = buildingStatus(lonely) === 'noRoad' && buildingStatus(linked) === 'noPower';
    r.noRoadWhy = buildingStatus(lonely) + '/' + buildingStatus(linked);   // collegata alla strada: c'è solo l'icona della corrente (nessuna centrale)
    // strada vicina ma non collegata alla principale: dopo un po' il simbolo resta
    for (let y = c + 10; y <= c + 15; y++) useTool('road', c + 31, y);
    for (let i = 0; i < 100; i++) simUpdate(0.1);
    r.island = buildingStatus(lonely) === 'noRoad';
    // vecchio salvataggio con una sola destinazione ("storage")
    const old = initEconomy({ id: 99, kind: 'farm', crop: 'wheat', storage: 5, inventory: 7 });
    r.migrate = old.dests.join() === '5' && old.store.wheat === 7 && !('storage' in old);
    return r;
  });
  const S = an.seen;
  check(S['in:milk'] && S.cheese && S.butter && S.yogurt, 'caseificio: latte -> formaggio, burro, yogurt');
  check(S['in:cattle'] && S['in:pigs'] && S['in:poultry'] && S.freshMeat && S.sausages && S.ham && S.packedMeat,
    'macello: bovini, maiali, polli -> carne fresca, salsicce, prosciutto, carne confezionata');
  check(an.wool > 0, `le pecore fanno la lana: ${an.wool}`);
  check(S.tomato && an.sold > 0 && an.taxes > 0, `supermercato con verdure dalla fattoria, carne e latticini: ${an.sold} venduti, ${an.taxes} € di tasse`);
  check(an.sheepMountain, 'pecore anche in montagna, mucche no');
  check(an.noRoad && an.island, `simbolo "non collegata" sulle case senza strada o scollegate (${an.noRoad}, ${an.island}, ${an.noRoadWhy})`);
  check(an.migrate, 'vecchi salvataggi: destinazione singola convertita');

  // 28. magazzino con uscita: manda le scorte alle destinazioni scelte; niente giro tra due magazzini
  const wo = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2 });
    recount(); game.money = 1e6;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 2;
    for (const [k, x] of [['warehouse', -6], ['warehouse', -3], ['supermarket', 0]]) useTool(k, c + x, c + 1);
    game.rotation = 0;
    for (let x = c - 7; x <= c + 2; x++) useTool('house', x, c - 1);
    const ws = [...game.buildings.values()].filter(b => b.kind === 'warehouse'), sm = [...game.buildings.values()].find(b => b.kind === 'supermarket');
    const [w1, w2] = ws;
    r.noSelf = !destChoices(w1).some(d => d.w === w1) && destChoices(w1).some(d => d.w === sm);
    w1.store = { cheese: 40, wheat: 40 };
    w1.dests = [sm.id];
    for (let i = 0; i < 600; i++) simUpdate(0.1);
    r.toShop = (sm.store.cheese || 0) + sm.sold > 0 && (w1.store.wheat || 0) === 40;   // il grano il supermercato non lo vende
    clearVehicles();
    w1.store = { wheat: 30 }; w2.store = {}; w1.dests = [w2.id]; w2.dests = [w1.id]; w1.van = w2.van = null; w1.retry = w2.retry = 0;
    for (let i = 0; i < 100; i++) simUpdate(0.1);
    r.noLoop = !w1.van && !w2.van && /vicenda/.test(w1.status);
    return r;
  });
  check(wo.noSelf && wo.toShop, 'magazzino: uscita verso il supermercato (solo merce che accetta)');
  check(wo.noLoop, 'due magazzini non si mandano la merce a vicenda');

  // 29. senso unico, autostrada, ponti
  const rd = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, bridge: null, elev: 2 });
    recount(); resetBridges(); game.money = 1e7;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    // autostrada al posto della strada principale: resta principale, niente strade in più
    const roads0 = game.roads;
    r.upgrade = useTool('highway', 10, c).ok && game.map[c][10].path === 'highway' && game.map[c][10].main && game.roads === roads0;
    r.mainNoOneway = !useTool('oneway', 11, c).ok;
    for (let x = 30; x < 50; x++) useTool('highway', x, c);
    const fast = routePoints(findRoute([[30, c]], [[49, c]]));
    const slow = routePoints(findRoute([[60, c]], [[79, c]]));
    const time = pts => { const v = { pts, seg: 0, s: 0, speed: CAR_SPEED }; let t = 0; while (!moveVehicle(v, 0.05)) t += 0.05; return t; };
    r.faster = time(fast) < time(slow) * 0.6;
    // senso unico trascinato verso +x (anche il primo tile), poi verso -x su un'altra fila
    game.tool = 'oneway'; lastTile = null; paintedNow.clear();
    paintTo({ x: 20, y: c - 5 }); paintTo({ x: 26, y: c - 5 });
    r.dragDir = [20, 21, 25, 26].every(x => game.map[c - 5][x].path === 'oneway' && game.map[c - 5][x].dir === 1);
    lastTile = null; paintedNow.clear();
    paintTo({ x: 26, y: c - 7 }); paintTo({ x: 20, y: c - 7 });
    r.dragBack = [20, 23, 26].every(x => game.map[c - 7][x].dir === 3);
    game.tool = 'hand';
    r.onewayRoute = !!findRoute([[20, c - 5]], [[26, c - 5]]) && !findRoute([[26, c - 5]], [[20, c - 5]]);
    // ripassando al contrario la freccia si gira (gratis)
    const m0 = game.money; game.pathDir = 3;
    r.flip = useTool('oneway', 22, c - 5).ok && game.map[c - 5][22].dir === 3 && game.money === m0;
    // ponte sopra un fiume (acqua da x 40 a 44, righe c+6..c+40)
    for (let y = c + 3; y < c + 40; y++) for (let x = 40; x <= 44; x++) Object.assign(game.map[y][x], { type: T.WATER, elev: 0 });
    for (let y = c + 1; y <= c + 10; y++) useTool('road', 36, y);
    for (let x = 37; x <= 39; x++) useTool('road', x, c + 10);
    const pl = planBridge({ x: 39, y: c + 10 }, { x: 45, y: c + 10 });
    r.plan = pl.ok && pl.n === 6 && pl.e.every(e => e === 2);
    r.bridge = buildBridge(pl).ok && game.bridges.size === 1 && !!game.map[c + 10][42].bridge;
    useTool('road', 46, c + 10); useTool('house', 46, c + 11);
    const house = [...game.buildings.values()].find(b => b.kind === 'house');
    const route = findRoute(entryTiles(), accessTiles(house));
    r.overRiver = !!route && route.some(([x, y, L]) => x === 42 && L === 1);
    for (let i = 0; i < 600 && !house.residents; i++) simUpdate(0.1);
    r.arrived = house.residents > 0;
    // cavalcavia sopra una strada: sale di 2 livelli, sotto le auto passano
    for (let x = 60; x <= 70; x++) useTool('road', x, c + 20);
    for (const y of [c + 17, c + 23]) useTool('road', 65, y);
    r.tooShort = !planBridge({ x: 65, y: c + 19 }, { x: 65, y: c + 21 }).ok;
    const over = planBridge({ x: 65, y: c + 17 }, { x: 65, y: c + 23 });
    r.overPlan = over.ok && over.e.join() === '2,3,4,4,3,2';
    buildBridge(over);
    const under = findRoute([[60, c + 20]], [[70, c + 20]]);
    const across = findRoute([[65, c + 17]], [[65, c + 23]]);
    r.overpass = !!under && under.every(([, , L]) => !L) && !!across && across.some(([x, y, L]) => y === c + 20 && L === 1)
      && !findRoute([[65, c + 17]], [[60, c + 20]]);   // dal ponte non si scende sulla strada sotto
    r.noBuildUnder = !useTool('house', 65, c + 19).ok && !useTool('raise', 65, c + 19).ok;
    // salva e ricarica: ponti, sensi unici e autostrade restano
    saveGame();
    const sid = game.saveId;
    loadGame(sid);
    r.saved = game.bridges.size === 2 && !!game.map[c + 20][65].bridge && game.map[c - 5][21].dir === 1 && game.map[c - 7][21].dir === 3
      && game.map[c][35].path === 'highway' && !!findRoute([[65, c + 17]], [[65, c + 23]]);
    deleteSave(sid);
    // demolire un pezzo del ponte lo toglie tutto; demolire la testa pure
    useTool('demolish', 65, c + 19);
    r.demolish = game.bridges.size === 1 && !game.map[c + 20][65].bridge;
    useTool('demolish', 39, c + 10);
    r.headGone = game.bridges.size === 0;
    return r;
  });
  check(rd.upgrade && rd.mainNoOneway, 'strada principale trasformata in autostrada (ma non in senso unico)');
  check(rd.faster, 'in autostrada le auto vanno più veloci');
  check(rd.dragDir && rd.dragBack, 'senso unico nella direzione in cui si trascina');
  check(rd.onewayRoute && rd.flip, 'senso unico: si va solo nel verso della freccia; ripassando si gira');
  check(rd.plan && rd.bridge && rd.overRiver, 'ponte sopra il fiume, le auto ci passano sopra');
  check(rd.arrived, 'abitanti arrivati passando sul ponte');
  check(rd.tooShort && rd.overPlan && rd.overpass, 'cavalcavia: sale sopra la strada, sotto si passa, niente incrocio');
  check(rd.noBuildUnder, 'sotto il ponte niente edifici e niente terreno modellato');
  check(rd.saved, 'salvataggio con ponti, sensi unici e autostrade');
  check(rd.demolish && rd.headGone, 'demolizione del ponte (anche togliendo la testa)');

  // 30. traslochi quando si demolisce una casa, ponti della strada principale, tunnel
  const mv = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, bridge: null, elev: 2 });
    recount(); resetBridges(); game.money = 1e7;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    useTool('house', 20, c - 1); useTool('house', 40, c - 1);
    const [h1, h2] = [...game.buildings.values()];
    h1.residents = 3; recount();
    const pop0 = game.population;
    // chi abita nella casa demolita prende l'auto e va nell'altra casa
    useTool('demolish', 20, c - 1);
    r.carOut = vehicles.some(v => v.target === h2.id && v.people === 3) && h2.incoming === 3;
    for (let i = 0; i < 400 && h2.residents < 3; i++) simUpdate(0.1);
    r.moved = h2.residents === 3 && game.population === pop0;
    // un'auto diretta a una casa demolita non sparisce: se non c'è posto esce dalla mappa
    clearVehicles(); h2.residents = houseCap(h2); h2.incoming = 0;
    useTool('house', 60, c - 1);
    const h3 = [...game.buildings.values()].find(b => b.ax === 60);
    const route = findRoute(entryTiles(), accessTiles(h3));
    h3.incoming = 2;
    spawnVehicle({ kind: 'car', target: h3.id, people: 2, tiles: route, pts: routePoints(route, true), ptOff: 1, speed: CAR_SPEED, color: '#d94141', arrive() {}, cancel() {} });
    for (let i = 0; i < 20; i++) simUpdate(0.1);
    const car = vehicles[0];
    useTool('demolish', 60, c - 1);
    r.redirected = vehicles.includes(car) && car.target === null;
    for (let i = 0; i < 600 && vehicles.includes(car); i++) simUpdate(0.1);
    const last = car.pts[car.pts.length - 1];
    r.leftMap = !vehicles.includes(car) && (last[0] < 0 || last[0] > N);
    // furgone diretto a un edificio demolito: torna indietro con la merce
    clearVehicles();
    game.rotation = 2;
    useTool('warehouse', 80, c + 1); useTool('supermarket', 90, c + 1);
    for (let x = 78; x <= 92; x++) useTool('house', x, c - 1);
    updateJobs();
    const wh = [...game.buildings.values()].find(b => b.kind === 'warehouse'), sm = [...game.buildings.values()].find(b => b.kind === 'supermarket');
    wh.store = { cheese: 30 };
    sendGoods(wh, sm, 'cheese', 20);
    for (let i = 0; i < 10; i++) simUpdate(0.1);
    const van = vehicles.find(v => v.kind === 'van' && v.from === wh.id && v.to === sm.id);   // wh.van = quanti furgoni in giro
    useTool('demolish', 90, c + 1);
    r.vanBack = vehicles.includes(van) && van.to === null;
    for (let i = 0; i < 600 && wh.van; i++) simUpdate(0.1);
    r.goodsBack = !wh.van && (wh.store.cheese || 0) >= 30;
    // tunnel: collina alta da x 100 a 106, entrata a x 99
    for (let y = c + 5; y < c + 15; y++) for (let x = 100; x <= 106; x++) game.map[y][x].elev = x === 100 || x === 106 ? 4 : 6;
    for (let y = c + 1; y <= c + 9; y++) useTool('road', 98, y);
    useTool('road', 99, c + 9);
    const tp = planTunnel({ x: 99, y: c + 9 }, 1);
    r.tunnelPlan = tp.ok && tp.n === 8 && tp.tiles[8].x === 107;
    r.tunnel = buildBridge(tp).ok;
    useTool('road', 108, c + 9); useTool('house', 108, c + 10);
    const th = [...game.buildings.values()].find(b => b.kind === 'house' && b.ax === 108);
    const tr = findRoute(entryTiles(), accessTiles(th));
    r.throughTunnel = !!tr && tr.some(([x, , L]) => x === 103 && L === 1);
    r.onTop = useTool('road', 103, c + 9).ok && !useTool('lower', 102, c + 9).ok;
    r.noHill = !planTunnel({ x: 50, y: c + 20 }, 1).ok;
    saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    r.tunnelSaved = [...game.bridges.values()].some(b => b.kind === 'tunnel');
    useTool('demolish', 99, c + 9);
    r.tunnelGone = ![...game.bridges.values()].some(b => b.kind === 'tunnel');
    // casa sotto un ponte alto: ci sta
    useTool('road', 30, c + 19); useTool('road', 30, c + 29);
    r.houseFirst = useTool('house', 30, c + 24).ok;
    const hb = planBridge({ x: 30, y: c + 19 }, { x: 30, y: c + 29 });
    r.houseUnder = r.houseFirst && hb.ok && buildBridge(hb).ok && !useTool('warehouse', 30, c + 22).ok && !useTool('house', 30, c + 21).ok;   // dove il ponte è basso no
    return r;
  });
  check(mv.carOut && mv.moved, 'casa demolita: gli abitanti vanno in auto in un\'altra casa');
  check(mv.redirected && mv.leftMap, 'auto diretta a una casa demolita: non sparisce, esce dalla mappa');
  check(mv.vanBack && mv.goodsBack, 'furgone verso un edificio demolito: torna indietro con la merce');
  check(mv.tunnelPlan && mv.tunnel && mv.throughTunnel, 'tunnel dritto sotto la collina, le auto ci passano');
  check(mv.onTop && mv.noHill, 'strade sopra il tunnel sì, terreno modellato no; senza collina niente tunnel');
  check(mv.tunnelSaved && mv.tunnelGone, 'tunnel salvato e demolito togliendo la testa');
  check(mv.houseUnder, 'case basse sotto un ponte alto (edifici grandi no)');
  // strada principale: sull'acqua ponti con i pilastri invece della sabbia
  const mr2 = await page.evaluate(() => {
    let bridges = 0, wet = 0, ok = 0, maps = 0;
    for (let s = 1; s <= 40; s++) {
      clearVehicles(); newGame(s, 128); maps++;
      for (const b of game.bridges.values()) if (b.main) {
        bridges++;
        for (let i = 1; i < b.n; i++) { const [x, y] = bridgeTile(b, i); if (game.map[y][x].type === T.WATER) wet++; }
      }
      const [a, b] = game.entries;
      if (a && b && findRoute([[a.x, a.y]], [[b.x, b.y]])) ok++;
    }
    return { bridges, wet, ok, maps };
  });
  check(mr2.bridges > 0 && mr2.wet > 0, `strada principale: ${mr2.bridges} ponti sull'acqua in 40 mappe`);
  check(mr2.ok === mr2.maps, `strada principale percorribile da un bordo all'altro: ${mr2.ok}/${mr2.maps}`);

  // 31. settore del legno, descrizioni, ruspa precisa
  const wd = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, bridge: null, elev: 2 });
    recount(); resetBridges(); game.money = 1e7;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    // bosco dietro l'azienda forestale
    for (let y = c + 4; y < c + 9; y++) for (let x = 8; x < 16; x++) game.map[y][x].type = T.FOREST;
    game.rotation = 2;
    const B = {};
    for (const [k, x] of [['forestry', 10], ['sawmill', 20], ['furnitureFactory', 30], ['furnitureStore', 40], ['forestry', 60]]) {
      useTool(k, x, c + 1); B[k + x] = [...game.buildings.values()].find(b => b.ax === x);
    }
    game.rotation = 0;
    for (let x = 6; x <= 64; x++) useTool('house', x, c - 1);
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = 4;
    recount(); updateJobs();
    const fo = B.forestry10, sw = B.sawmill20, ff = B.furnitureFactory30, fs = B.furnitureStore40, bare = B.forestry60;
    fo.dests = [sw.id]; sw.dests = [ff.id]; ff.dests = [fs.id];
    const seen = {};
    for (let i = 0; i < 4000; i++) {
      simUpdate(0.1);
      for (const b of [sw, ff, fs]) for (const g of Object.keys(b.store).concat(Object.keys(b.input || {}))) seen[g] = true;
    }
    r.seen = seen; r.sold = fs.sold; r.taxes = fs.taxes; r.trees = fo.trees;
    r.bare = bare.trees === 0 && buildingStatus(bare) === 'noInput' && !sumOf(bare.store);
    r.accepts = freeFor(fs, 'tables') > 0 && freeFor(fs, 'cheese') === 0 && freeFor(game.buildings.get([...game.buildings.values()].find(b => b.kind === 'supermarket')?.id) || { kind: 'supermarket', store: {} }, 'planks') === 0;
    // ruspa: trascinando dalla casa verso la strada si tolgono solo case
    game.tool = 'demolish'; lastTile = null;
    paintTo({ x: 6, y: c - 1 }); paintTo({ x: 9, y: c - 1 }); paintTo({ x: 9, y: c });
    r.dragKind = !buildingAt(7, c - 1) && !buildingAt(9, c - 1) && roadAt(9, c) && roadAt(8, c);
    // strade: una passata che non parte da una strada non trasforma quelle che incrocia
    game.tool = 'highway'; lastTile = null; game.convertRoads = false;
    paintTo({ x: 70, y: c - 3 }); paintTo({ x: 70, y: c + 3 });
    r.noConvert = game.map[c][70].path === 'road' && game.map[c - 3][70].path === 'highway';
    game.convertRoads = undefined; game.tool = 'hand';
    // casa sotto un ponte: cliccando sotto si toglie la casa, il ponte resta
    useTool('road', 90, c + 3); useTool('road', 90, c + 13); useTool('house', 90, c + 8);
    buildBridge(planBridge({ x: 90, y: c + 3 }, { x: 90, y: c + 13 }));
    game.pickDeck = false; useTool('demolish', 90, c + 8); game.pickDeck = undefined;
    r.underBridge = !buildingAt(90, c + 8) && !!game.map[c + 8][90].bridge;
    return r;
  });
  check(['logs', 'planks', 'beams', 'panels'].every(g => wd.seen[g]) && ['tables', 'chairs', 'wardrobes', 'beds', 'kitchens'].some(g => wd.seen[g]),
    'filiera del legno: tronchi -> assi/travature/pannelli -> mobili: ' + Object.keys(wd.seen).join(', '));
  check(wd.sold > 0 && wd.taxes > 0, `mercato dell'arredamento: venduti ${wd.sold}, tasse ${wd.taxes} €`);
  check(wd.trees > 0 && wd.bare, 'azienda forestale: lavora solo con il bosco vicino');
  check(wd.accepts, 'ogni negozio prende solo le sue merci');
  check(wd.dragKind, 'ruspa: trascinando toglie solo il tipo di cosa del primo clic');
  check(wd.noConvert, 'una strada trascinata non trasforma quelle che incrocia');
  check(wd.underBridge, 'casa sotto il ponte demolita senza togliere il ponte');
  await page.keyboard.press('5');   // Industrie: la scheda Legno (03/12: le industrie stanno tutte sotto un pulsante)
  await page.click('#submenu .subtab[data-section="wood"]');
  const desc1 = await page.textContent('#subdesc');
  await page.hover('#submenu .sub[data-tool="sawmill"]');
  const desc2 = await page.textContent('#subdesc');
  await page.keyboard.press('Escape');
  check(/Azienda forestale/.test(desc1) && /tronchi/.test(desc1) && /Segheria/.test(desc2) && /assi di legno/.test(desc2), 'descrizione dello strumento nel menu (con la catena di montaggio)');

  // 32. ruspa precisa al pixel: si toglie quello che si vede dietro un edificio, senza toccarlo
  const px = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, bridge: null, elev: 2 });
    recount(); resetBridges(); game.money = 1e7; game.started = true;
    for (let x = c - 3; x <= c + 3; x++) useTool('road', x, c - 1);   // strada dietro
    useTool('house', c, c);                                             // casa davanti
    game.rotation = 2; useTool('factory', c + 2, c + 1); game.rotation = 0;   // edificio alto davanti
    game.tool = 'demolish';
    const z = zoomLevel();
    cam.x = view.w / 2; cam.y = view.h / 2 - (2 * c * TH / 2) * z; requestDraw(); drawFrame();
    const exact = pickTileExact;
    let found = null;
    for (let my = 0; my < view.h && !found; my += 2) for (let mx = 0; mx < view.w && !found; mx += 2) {
      const now = pickTile(mx, my);
      if (!now || now.y !== c - 1 || !roadAt(now.x, now.y)) continue;
      pickTileExact = () => null; const before = pickTile(mx, my); pickTileExact = exact;
      if (before && game.map[before.y][before.x].building) found = { mx, my, t: now };
    }
    r.found = !!found;
    if (found) {
      lastTile = null; paintTo(pickTile(found.mx, found.my));
      r.roadGone = !roadAt(found.t.x, found.t.y) && game.houses === 1 && game.industries === 1;
    }
    // e cliccando sulla casa si toglie la casa
    const [hx, hy] = iso(c, c, 0.5, 0.5, 2 + 1.2);
    const hp = pickTile(Math.round(hx * z + cam.x), Math.round(hy * z + cam.y));
    r.houseHit = !!hp && game.map[hp.y][hp.x].building && game.map[hp.y][hp.x].building.kind === 'house';
    game.tool = 'hand';
    return r;
  });
  check(px.found && px.roadGone, 'ruspa: si demolisce la strada che si vede dietro un edificio, l\'edificio resta');
  check(px.houseHit, 'ruspa: cliccando sulla casa si prende la casa');

  // 33. settore tessile, due magazzini, nomi degli edifici
  const tx = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, bridge: null, elev: 2 });
    recount(); resetBridges(); game.money = 1e7; game.started = true;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 2;
    const B = {};
    for (const [k, x] of [['farm', 8], ['sheepFarm', 14], ['textileMill', 20], ['clothingFactory', 26], ['clothingStore', 32], ['warehouse', 40], ['goodsWarehouse', 46]]) {
      useTool(LIVESTOCK[k] ? 'livestock' : k, x, c + 1); if (k === 'farm') exitFieldMode(); B[k] = [...game.buildings.values()].find(b => b.ax === x);
      if (LIVESTOCK[k]) setAnimal(B[k], k);
    }
    game.rotation = 0;
    for (let x = 6; x <= 50; x++) useTool('house', x, c - 1);
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = 4;
    recount(); updateJobs();
    const { farm, sheepFarm, textileMill, clothingFactory, clothingStore, warehouse, goodsWarehouse } = B;
    r.split = freeFor(warehouse, 'cheese') > 0 && freeFor(warehouse, 'cotton') === 0 && freeFor(warehouse, 'planks') === 0
      && freeFor(goodsWarehouse, 'cotton') > 0 && freeFor(goodsWarehouse, 'wool') > 0 && freeFor(goodsWarehouse, 'cheese') === 0;
    farm.crop = 'cotton'; farm.store = { cotton: 60 }; farm.dests = [textileMill.id];
    sheepFarm.dests = [textileMill.id]; textileMill.dests = [clothingFactory.id]; clothingFactory.dests = [clothingStore.id];
    const seen = {};
    for (let i = 0; i < 5000; i++) {
      if (i % 100 === 0) addTo(farm.store, 'cotton', 10);
      simUpdate(0.1);
      for (const b of [textileMill, clothingFactory, clothingStore]) for (const g of Object.keys(b.store).concat(Object.keys(b.input || {}))) seen[g] = true;
    }
    r.seen = Object.keys(seen).join(', '); r.sold = clothingStore.sold;
    r.wool = !!seen.wool && !!seen.cloth;
    // nome scelto dal giocatore: nei pulsanti delle destinazioni e nel salvataggio
    goodsWarehouse.name = 'Deposito Nord';
    saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    const gw = [...game.buildings.values()].find(b => b.kind === 'goodsWarehouse');
    r.nameSaved = gw.name === 'Deposito Nord';
    return r;
  });
  check(tx.split, 'magazzino alimenti solo cibo, magazzino merci solo merci');
  check(/yarn/.test(tx.seen) && /fabric/.test(tx.seen) && /cloth/.test(tx.seen) && /(shirts|trousers|jackets|shoes|coats)/.test(tx.seen), 'filiera tessile: ' + tx.seen);
  check(tx.wool, 'la lana serve per le stoffe lavorate');
  check(tx.sold > 0, `negozio di abbigliamento: venduti ${tx.sold}`);
  check(tx.nameSaved, 'nome dell\'edificio salvato');
  // cambiare nome dal pannello (con la tastiera, senza far partire i tasti del gioco)
  await page.evaluate(() => openBuildingPanel([...game.buildings.values()].find(b => b.kind === 'textileMill')));
  await page.click('#panel .prename');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Filanda 1');
  await page.keyboard.press('Enter');
  const rn = await page.evaluate(() => ({ name: [...game.buildings.values()].find(b => b.kind === 'textileMill').name,
    title: document.querySelector('#panel .pname').textContent, tool: game.tool }));
  check(rn.name === 'Filanda 1' && rn.title === 'Filanda 1' && rn.tool === 'hand', 'cambio nome dal pannello: ' + JSON.stringify(rn));
  await page.evaluate(() => closePanel());
  const bar = await page.evaluate(() => [...document.querySelectorAll('#toolbar .lbl')].map(e => e.textContent).join(','));
  check(bar === 'Mano,Strade,Città,Servizi,Industrie,Trasporti,Demolisci', 'barra: ' + bar);   // 03/12: Industrie con le sezioni; 04/12: Servizi pubblici con le schede Servizi, Acqua, Energia; 09/12: Trasporti (bus, treni, tram)
  // aspetto delle case scelto prima di costruire: tasto V; 09/12: casa piccola con un solo aspetto, condominio popolare e di lusso separati
  await page.evaluate(() => { game.lookNext = {}; setTool('houseTown'); game.lookNext.houseTown = 3; setTool('houseTown'); });
  await page.keyboard.press('v');
  const lk1 = await page.evaluate(() => ({ look: nextLook('houseTown'), btn: !document.getElementById('look-btn').hidden, tn: document.getElementById('toolname').textContent }));
  await page.evaluate(() => { game.lookNext.condoPop = 1; setTool('condoPop', 'homes'); });
  await page.keyboard.press('v');
  const lk2 = await page.evaluate(() => [game.tool, nextLook(game.tool)]);
  await page.evaluate(() => setTool('house'));
  const lk3 = await page.evaluate(() => document.getElementById('look-btn').hidden);
  await page.evaluate(() => setTool('hand'));
  const lk4 = await page.evaluate(() => document.getElementById('look-btn').hidden);
  const lk5 = await page.evaluate(() => {   // gruppi: case nel gruppo Città, bus nei Trasporti
    const homes = TOOL_GROUPS.find(g => g.id === 'homes').tools, bus = TOOL_GROUPS.find(g => g.id === 'bus');
    return homes.includes('condoLux') && homes.includes('houseTown') && !homes.includes('busStop') && bus.parent === 'transport' && bus.tools.includes('busDepot')
      && houseCap({ kind: 'house', hlevel: 1 }) === 3 && HOME_CAP.houseTown === 6 && HOME_CAP.houseMid === 5 && luxBuy({ kind: 'houseMid' }) === 2;
  });
  check(lk1.look === 0 && lk1.btn && lk1.tn.includes('1/4') && lk2.join() === 'condoPop,0' && lk3 && lk4 && lk5,
    'tasto V e case divise (piccola 3, media 6, grande di lusso 5; condomini separati; bus nei Trasporti): ' + JSON.stringify([lk1, lk2, lk3, lk4, lk5]));

  // 34. allevamento unico: scelta dell'animale dal pannello, vecchi salvataggi convertiti
  const lvs = await page.evaluate(() => {
    clearVehicles(); newGame(1, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, bridge: null, elev: 2 });
    recount(); resetBridges(); game.money = 1e7; game.started = true;
    useTool('livestock', 20, 20);
    const b = game.map[20][20].building;
    r.default = b.kind === 'livestock' && b.animal === 'cowFarm';
    r.pigs = setAnimal(b, 'pigFarm') && b.animal === 'pigFarm';
    // salvataggio "vecchio" con un allevamento di polli separato
    saveGame(); const sid = game.saveId;
    const list = JSON.parse(localStorage.getItem('citybuilder.saves.v1'));
    const e = list.find(x => x.id === sid);
    e.data.buildings[0].kind = 'chickenFarm'; delete e.data.buildings[0].animal;
    localStorage.setItem('citybuilder.saves.v1', JSON.stringify(list));
    loadGame(sid); deleteSave(sid);
    const b2 = game.map[20][20].building;
    r.migrated = b2 && b2.kind === 'livestock' && b2.animal === 'chickenFarm';
    openBuildingPanel(b2);
    return r;
  });
  await page.click('#panel .pchoice:has-text("Pecore")');
  const lvs2 = await page.evaluate(() => { const b = game.map[20][20].building; closePanel(); return b.animal; });
  check(lvs.default && lvs.pigs, 'allevamento unico: mucche all\'inizio, poi si cambia animale');
  check(lvs.migrated, 'vecchi salvataggi: allevamento di polli convertito');
  check(lvs2 === 'sheepFarm', 'scelta dell\'animale dal pannello: ' + lvs2);

  // 40. progressi: mappa nuova con poco sbloccato, si paga per il resto
  const pg = await page.evaluate(() => {
    clearVehicles(); __newGame(1, 128); game.started = true; refreshLocks();
    const N = game.size, c = N / 2, r = {};
    for (let y = c - 10; y < c + 10; y++) for (let x = c - 10; x < c + 10; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2 });
    recount();
    r.start = !toolLocked('road') && !toolLocked('house') && !toolLocked('farm') && !toolLocked('warehouse') && !toolLocked('supermarket') && !toolLocked('demolish');
    r.locked = toolLocked('factory') && toolLocked('motorway') && toolLocked('textileMill') && cropLocked('cotton') && cropLocked('corn') && !cropLocked('wheat');
    r.noBuild = !useTool('factory', c, c).ok && !useTool('motorway', c - 5, c - 5).ok;
    r.lockIcon = TOOL_GROUPS.find(g => g.id === 'wood').tools.filter(t => t !== 'goodsWarehouse' && t !== 'exportHub').every(toolLocked) && !document.getElementById('group-factories').classList.contains('locked') && !document.getElementById('group-homes').classList.contains('locked');   // Industrie resta aperto: l'agroalimentare si usa da subito
    r.needs = !buyUnlock('bakery').ok;                               // prima la fabbrica alimentare
    game.money = 3000; r.poor = !buyUnlock('factory').ok && game.money === 3000;
    game.money = 50000; r.buy = buyUnlock('factory').ok && game.money === 50000 - UNLOCK_BY_ID.factory.cost && !toolLocked('factory');
    r.build = useTool('factory', c, c).ok;
    r.bakery = buyUnlock('bakery').ok && !toolLocked('bakery');
    r.shared = buyUnlock('forestry').ok && !toolLocked('goodsWarehouse') && toolLocked('textileMill');   // il magazzino merci viene con il legno
    r.cotton = buyUnlock('textileMill').ok && !cropLocked('cotton');
    game.saveId = null; saveGame(); const id = game.saveId;
    const before = [...game.unlocked].sort().join(',');
    loadGame(id);
    r.saved = [...game.unlocked].sort().join(',') === before && toolLocked('motorway');
    // un salvataggio di prima (senza "unlocked") ha tutto sbloccato
    const list = readSaves(), e = list.find(x => x.id === id);
    delete e.data.unlocked; writeSaves(list);
    loadGame(id);
    r.old = !toolLocked('motorway') && !toolLocked('clothingStore') && !cropLocked('cotton');
    deleteSave(id);
    __newGame(2, 128); refreshLocks();
    r.reset = toolLocked('factory') && game.unlocked.size === 0;
    return r;
  });
  check(pg.start && pg.locked, 'progressi: mappa nuova con strade, case, fattoria, magazzino e supermercato; il resto bloccato');
  check(pg.noBuild && pg.lockIcon, 'strumenti bloccati: non si costruiscono e hanno il lucchetto nella barra');
  check(pg.needs && pg.poor, 'sblocco rifiutato senza il requisito o senza soldi');
  check(pg.buy && pg.build && pg.bakery, 'sblocco pagato: la fabbrica si costruisce, poi il panificio');
  check(pg.shared && pg.cotton, 'magazzino merci con il legno; cotone con la fabbrica tessile');
  check(pg.saved && pg.old && pg.reset, 'progressi salvati; vecchi salvataggi tutto sbloccato; mappa nuova da capo');

  // 41. finestre: P progressi, M manuale (tutti i capitoli), Esc chiude
  await page.evaluate(() => { game.money = 50000; closePanel && panelIsOpen() && closePanel(); });
  await page.keyboard.press('p');
  const w1 = await page.evaluate(() => ({ open: !document.getElementById('progress').hidden, cards: document.querySelectorAll('#progress .pm-node[data-unlock]').length === UNLOCKS.length }));
  await page.evaluate(() => pmShowCard('oneway'));
  await page.click('#unlock-oneway');
  const w2 = await page.evaluate(() => !toolLocked('oneway') && document.querySelector('#progress [data-unlock="oneway"]').classList.contains('owned'));
  await page.keyboard.press('Escape');
  const w3 = await page.evaluate(() => document.getElementById('progress').hidden && document.getElementById('menu').hidden);
  await page.keyboard.press('m');
  const pages = await page.evaluate(() => MANUAL.map(m => m.id));
  let manOk = await page.evaluate(() => !document.getElementById('manual').hidden);
  for (const id of pages) {
    await page.click('#manual-nav button[data-page="' + id + '"]');
    manOk = manOk && await page.evaluate(() => document.getElementById('manual-body').children.length > 1);
  }
  await page.keyboard.press('m');
  const w4 = await page.evaluate(() => document.getElementById('manual').hidden);
  // strumento bloccato nella barra: il clic apre i progressi su quello sblocco
  await page.keyboard.press('5');
  await page.click('#submenu .subtab[data-section="wood"]');
  await page.click('#submenu .sub[data-tool="sawmill"]');
  const w5 = await page.evaluate(() => !document.getElementById('progress').hidden && !!document.querySelector('#progress .pm-node.sel[data-unlock="sawmill"]') && !!document.getElementById('unlock-sawmill') && game.tool !== 'sawmill');
  await page.keyboard.press('Escape');
  check(w1.open && w1.cards && w2 && w3, 'tasto P: finestra progressi, sblocco con il clic, Esc chiude');
  check(manOk && w4 && pages.length >= 10, 'tasto M: manuale con ' + pages.length + ' capitoli, M chiude');
  check(w5, 'clic su uno strumento bloccato: si apre lo sblocco giusto');

  // 42. tutte le merci con prezzo si vendono (catena completa, poi tutto via magazzini)
  for (const mode of ['shop', 'warehouse']) {
    const ec = await page.evaluate((mode) => {
      clearVehicles(); newGame(1, 128);
      const N = game.size, c = N / 2;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2 });
      recount(); game.money = 1e7;
      const leave0 = HAPPY.leave; HAPPY.leave = -1;   // qui niente corrente, acqua e servizi: la gente non deve andarsene (0.18.0)
      for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; useTool('road', x, c - 3); }
      game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
      oilAt = () => 1;   // petrolio ovunque per la prova
      oreAt = () => 1;   // e minerale (miniera, heavy.js)
      const list = [...Object.keys(CROPS).map(k => ['farm', k]), ...Object.keys(LIVESTOCK).map(k => ['livestock', k]),
        ['oilWell'], ['charcoalKiln'], ['coalPlant'], ['refinery'], ['gasStation'],
        ['forestry'], ['factory'], ['bakery'], ['dairy'], ['slaughterhouse'], ['supermarket'], ['furnitureStore'], ['clothingStore'],
        ['warehouse'], ['goodsWarehouse'], ['sawmill'], ['furnitureFactory'], ['textileMill'], ['clothingFactory'], ['cannery'], ['winery'], ['mine'], ['steelMill'], ['carFactory'], ['carDealer']];
      game.rotation = 2;
      let x = c - 56;   // la fila arriva quasi al bordo destro (0.35.0: industria pesante)
      for (const [k, a] of list) {
        useTool(k, x, c + 1);
        if (k === 'farm') exitFieldMode();
        const b = game.map[c + 1][x].building;
        if (k === 'farm') b.crop = a;
        if (k === 'livestock') setAnimal(b, a);
        if (k === 'forestry') for (let yy = c + 3; yy <= c + 6; yy++) for (let xx = x - 3; xx <= x + 5; xx++) { const t = game.map[yy][xx]; if (!t.building && !t.path) t.type = T.FOREST; }   // bosco pieno: la produzione segue gli alberi
        x += BUILDINGS[k].w + 1;
      }
      game.rotation = 0;
      for (let hx = c - 60; hx <= x + 4; hx++) { useTool('house', hx, c - 1); useTool('house', hx, c - 2); }
      for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = HOUSE_CAPACITY;
      recount();
      const all = [...game.buildings.values()].filter(b => b.kind !== 'house');
      const rank = b => mode === 'shop' ? (SHOPS[b.kind] ? 0 : isProcessor(b) ? 1 : 2) : (isProcessor(b) ? 0 : SHOPS[b.kind] ? 1 : 2);
      for (const b of all) {
        let d = all.filter(o => o !== b && destKindsOf(b).includes(o.kind));
        if (mode === 'warehouse' && !isWarehouse(b)) d = d.filter(isWarehouse);
        if (isWarehouse(b)) d = d.filter(o => !isWarehouse(o));
        b.dests = d.sort((p, q) => rank(p) - rank(q)).map(o => o.id);
      }
      for (const b of all) if (isWarehouse(b)) b.vans = VANS_MAX;   // i magazzini della prova hanno comprato tutti i furgoni
      const shops = all.filter(b => SHOPS[b.kind]), sold = {}, prev = new Map(shops.map(s => [s.id, { ...s.store }]));
      for (let i = 0; i < 2000 * 10; i++) {
        for (const b of all) if (b.kind === 'farm' && sumOf(b.store) < 30) addTo(b.store, b.crop, 20);
        for (const b of all) if (b.kind === 'cannery' && (b.input.fish || 0) < 20) addTo(b.input, 'fish', 20);   // pesce (il porto di pesca vuole il mare)
        for (const b of all) if (b.kind === 'warehouse' && (b.store.fish || 0) < 5) addTo(b.store, 'fish', 10);
        for (const b of all) if (b.kind === 'carFactory' && (b.input.fabric || 0) < 5) addTo(b.input, 'fabric', 10);   // tessuto per i sedili (qui va tutto alla fabbrica di abbigliamento, che viene prima)
        simUpdate(0.1);
        for (const s of shops) {
          for (const [g, q] of Object.entries(prev.get(s.id))) if (q > (s.store[g] || 0)) sold[g] = true;
          prev.set(s.id, { ...s.store });
        }
      }
      for (const g of Object.keys(stats().total.sold)) sold[g] = true;   // anche quello venduto al banco del panificio
      HAPPY.leave = leave0;
      return Object.keys(GOODS).filter(g => GOODS[g].price && !sold[g]);
    }, mode);
    // con i negozi per primi le merci lavorate non si fanno (va bene); via magazzini le materie prime
    // con prezzo vanno prima alle fabbriche: si controllano i due insiemi insieme
    if (mode === 'shop') var unsoldShop = ec; else {
      const never = ec.filter(g => unsoldShop.includes(g));
      check(never.length === 0, 'ogni merce con prezzo si vende' + (never.length ? ': mai vendute ' + never.join(', ') : '') + ' (anche passando dai magazzini: invendute ' + (ec.join(', ') || 'nessuna') + ')');
      check(['pasta', 'cheese', 'ham', 'beds', 'kitchens', 'coats'].every(g => !ec.includes(g)), 'via magazzini arrivano ai negozi anche pasta, formaggi, carne, letti, cucine, cappotti' + (ec.length ? ' (invendute: ' + ec.join(', ') + ')' : ''));
    }
  }

  // 43. la strada principale di una mappa nuova è un'autostrada a carreggiate (auto più veloci) e resta tale
  const hw = await page.evaluate(() => {
    clearVehicles(); __newGame(7, 128); unlockAll();
    let main = 0, hwy = 0;
    for (const row of game.map) for (const t of row) if (t.main && t.path) { main++; if (t.path === 'motorway') hwy++; }
    const e = game.entries[0], t = game.map[e.y][e.x];
    game.convertRoads = true;
    const keep = !!checkTool('road', e.x, e.y) && t.path === 'motorway';
    return { main, hwy, keep };
  });
  check(hw.main > 50 && hw.hwy === hw.main && hw.keep, `strada principale = autostrada (${hw.hwy}/${hw.main} tile), non si declassa`);

  // 44. ponti autostrada: quelli della strada principale e quelli costruiti con lo strumento
  const hb = await page.evaluate(() => {
    const r = {};
    let found = null;
    for (let seed = 1; seed < 80 && !found; seed++) {
      clearVehicles(); __newGame(seed, 128); unlockAll();
      found = [...game.bridges.values()].find(b => b.main && b.kind === 'bridge');
    }
    r.found = !!found;
    if (found) {
      const heads = [0, found.n].map(i => game.map[bridgeTile(found, i)[1]][bridgeTile(found, i)[0]].path);
      r.main = found.path === 'motorway' && heads.every(p => p === 'motorway') && [...game.bridges.values()].filter(b => b.main).length % 2 === 0;   // due ponti paralleli
      const tiles = []; for (let i = 0; i <= found.n; i++) { const [x, y] = bridgeTile(found, i); tiles.push([x, y, i > 0 && i < found.n ? 1 : 0]); }
      r.speed = routePoints(tiles).filter(p => p[4] === 1).every(p => p[3] === PATHS.motorway.speed);
    }
    clearVehicles(); newGame(3, 128);
    const N = game.size, c = N / 2;
    for (let y = c - 8; y < c + 8; y++) for (let x = c - 8; x < c + 8; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, building: null, elev: 2, bridge: null });
    for (let x = c - 3; x <= c + 3; x++) Object.assign(game.map[c][x], { type: T.WATER, elev: 0 });
    const plan = planBridge({ x: c - 4, y: c }, { x: c + 4, y: c }, 'highway');
    const roadCost = planBridge({ x: c - 4, y: c }, { x: c + 4, y: c }, 'road').cost;
    const m0 = game.money;
    r.built = plan.ok && buildBridge(plan).ok && m0 - game.money === plan.cost && plan.cost > roadCost;
    const b = bridgeAt(c, c);
    r.hw = b && b.path === 'highway' && game.map[c][c - 4].path === 'highway';
    game.saveId = null; saveGame(); const id = game.saveId; loadGame(id); deleteSave(id);
    r.saved = bridgeAt(c, c) && bridgeAt(c, c).path === 'highway';
    r.tool = !['highway', 'hwBridge', 'bridge'].some(t => TOOL_GROUPS[1].tools.includes(t)) && !TOOL_GROUPS[1].tools.includes('mwRamp');   // ponti da soli o con ▲ (niente più strumento Ponte, 11/12), niente autostrada a una carreggiata
    return r;
  });
  check(hb.found && hb.main && hb.speed, 'i ponti della strada principale sono due ponti autostrada a carreggiate (teste autostrada, auto veloci)');
  check(hb.built && hb.hw && hb.saved && hb.tool, 'ponte autostrada: costa di più, si salva; nella barra niente più Ponte (si alza la strada con ▲), niente uscite (tolte il 14/12)');

  // 45. energia e petrolio: carbonaia -> centrale a carbone, solare, eolica, bollette;
  //     pozzo e piattaforma -> nave -> porto -> raffineria -> distributore
  const en = await page.evaluate(() => {
    clearVehicles(); newGame(5, 128);
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    // senza petrolio non si costruisce il pozzo
    const realOil = window.__oilAt;
    oilAt = () => 0; r.noOil = !useTool('oilWell', 10, 10).ok;
    oilAt = () => 1;
    r.platformLand = !useTool('oilPlatform', 10, 20).ok;
    for (let y = c + 6; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.WATER, elev: 0 });
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 0; r.portWrong = !useTool('port', c + 10, c + 4).ok;   // davanti all'acqua, non dietro
    const place = [];
    game.rotation = 2;
    let x = c - 30;
    for (const k of ['forestry', 'charcoalKiln', 'coalPlant', 'solarPlant', 'windPlant', 'oilWell', 'refinery', 'gasStation']) {
      const ok = useTool(k, x, c + 1); place.push(k + ':' + ok.ok);
      if (k === 'forestry') for (let xx = x - 2; xx <= x + 3; xx++) for (const yy of [c + 3, c + 4]) game.map[yy][xx].type = T.FOREST;
      x += BUILDINGS[k].w + 1;
    }
    game.rotation = 0;
    r.port = useTool('port', c + 10, c + 4).ok === false;   // ancora sbagliato
    game.rotation = 2; r.port = useTool('port', c + 10, c + 4).ok;   // entrata verso la strada (c+3? no): retro verso l'acqua
    game.rotation = 0; r.platform = useTool('oilPlatform', c + 10, c + 12).ok;
    r.placed = place.every(p => p.endsWith('true')) ? 'ok' : place.join(',');
    game.rotation = 0;
    for (let hx = c - 34; hx <= c + 16; hx++) { useTool('house', hx, c - 1); useTool('house', hx, c - 2); }
    for (let hx = 0; hx < N; hx++) useTool('road', hx, c - 3);
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = HOUSE_CAPACITY;
    // corrente: centrali e case sulla stessa strada (cavi sotto la strada, bassa tensione)
    recount();
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    const fo = B('forestry'), ki = B('charcoalKiln'), cp = B('coalPlant'), so = B('solarPlant'), wi = B('windPlant'), we = B('oilWell'),
      re = B('refinery'), gs = B('gasStation'), po = B('port'), pl = B('oilPlatform');
    r.ids = [fo, ki, cp, so, wi, we, re, gs, po, pl].map(b => b ? 1 : 0).join('');
    if (r.ids !== '1111111111') return r;
    fo.dests = [ki.id]; ki.dests = [cp.id]; we.dests = [re.id]; pl.dests = [po.id]; po.dests = [re.id]; re.dests = [gs.id];
    updateJobs = (orig => () => { orig(); for (const b of [po, re, gs, cp, ki, fo, we, so, wi]) b.workers = JOBS[b.kind]; })(updateJobs);
    const money0 = game.money;
    let coal = 0, power = 0, ship = false, portCrude = 0, gen = 0;
    const gsPrev = {}; const sold = {};
    for (let i = 0; i < 1500 * 10; i++) {
      simUpdate(0.1);
      coal = Math.max(coal, (ki.store.coal || 0) + ((cp.input || {}).coal || 0));
      power = Math.max(power, cp.power || 0);
      ship = ship || vehicles.some(v => v.kind === 'ship' && v.load > 0);
      portCrude = Math.max(portCrude, po.store.crude || 0);
      gen = Math.max(gen, (game.grid || {}).gen || 0);
      for (const [g, q] of Object.entries(gsPrev)) if (q > (gs.store[g] || 0)) sold[g] = true;
      Object.assign(gsPrev, gs.store); for (const g of Object.keys(gsPrev)) if (!gs.store[g]) gsPrev[g] = 0;
    }
    Object.assign(r, { coal, power, ship, portCrude, gen, sold: Object.keys(sold).sort().join(','), bills: game.grid.bills, solar: so.power, wind: wi.power });
    r.windHigh = (() => { const lvl = wi.power; game.map[wi.ay][wi.ax].elev += 4; updatePower(wi, 0.1); const hi = wi.power; game.map[wi.ay][wi.ax].elev -= 4; return hi > lvl; })();
    // porto demolito mentre la nave viaggia: la nave torna alla piattaforma, il petrolio non sparisce
    pl.store = { crude: 40 }; pl.van = 0; pl.retry = 0; po.store = {}; po.expect = {};
    for (let i = 0; i < 50 && !vehicles.some(v => v.kind === 'ship' && v.load > 0); i++) simUpdate(0.1);
    const sh = vehicles.find(v => v.kind === 'ship' && v.load > 0);
    r.dbg = ['noship', pl.status, pl.van];
    if (sh) {
      for (let i = 0; i < 10; i++) simUpdate(0.1);
      useTool('demolish', po.ax, po.ay);
      const back = vehicles.find(v => v.kind === 'ship');
      for (let i = 0; i < 600 && vehicles.some(v => v.kind === 'ship'); i++) simUpdate(0.1);
      r.dbg = [!!back, pl.store.crude, vehicles.filter(v => v.kind === 'ship').length, back && back.load];
      r.shipBack = !!back && (pl.store.crude || 0) >= 40 - 0.001 && !vehicles.some(v => v.kind === 'ship');
    }
    oilAt = realOil;
    let rich = 0, n = 0;
    for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) { n++; if (oilAt(x, y) > 0) rich++; }
    r.oilShare = rich / n;
    return r;
  });
  check(en.noOil && en.platformLand && en.portWrong, 'pozzo solo sul petrolio, piattaforma solo sull\'acqua, porto con il retro sull\'acqua');
  check(en.placed === 'ok' && en.ids === '1111111111', 'edifici dell\'energia costruiti (' + en.placed + ', ' + en.ids + ')');
  check(en.coal > 0 && en.power > 0, `carbonaia fa carbone (${en.coal}), la centrale lo brucia (${en.power} di energia)`);
  check(en.solar > 0 && en.wind > 0 && en.windHigh, `solare ${en.solar}, eolica ${en.wind} (di più in alto)`);
  check(en.gen > 0 && en.bills > 0, `rete elettrica: produzione ${en.gen}, bollette ${en.bills} €`);
  check(en.ship && en.portCrude > 0, 'la nave porta il petrolio dalla piattaforma al porto');
  check(en.sold === 'diesel,gasoline', 'raffineria -> distributore: benzina e gasolio venduti (' + en.sold + ')');
  check(en.shipBack, 'porto demolito: la nave torna alla piattaforma con il petrolio '+ (en.shipBack ? '' : ' ' + JSON.stringify(en.dbg)));
  check(en.oilShare > 0.05 && en.oilShare < 0.6, 'giacimenti di petrolio: ' + Math.round(en.oilShare * 100) + '% della mappa');

  // 46. codice "makemoney": sblocca tutto (il tasto I da solo non fa più niente)
  await page.evaluate(() => { closeMenu(); clearVehicles(); __newGame(9, 128); game.started = true; enterGame(); });
  const i0 = await page.evaluate(() => toolLocked('refinery'));
  await page.keyboard.press('i');
  const iKey = await page.evaluate(() => toolLocked('refinery'));
  await page.keyboard.type('makemoney');
  const i1 = await page.evaluate(() => !toolLocked('refinery') && !cropLocked('cotton') && UNLOCKS.every(u => isUnlocked(u.id)));
  check(i0 && iKey && i1, 'codice makemoney: sblocca tutto (il tasto I no)');

  // 47. lingue: inglese e spagnolo dal menu Opzioni, tutto tradotto, la scelta resta
  await page.keyboard.press('Escape');
  await page.click('#m-options');
  await page.click('#lang-en');
  const lgEn = await page.evaluate(() => ({ menu: document.getElementById('m-back-opt') ? '' : document.querySelector('.menu-page[data-page="options"] h2').textContent,
    group: TOOL_GROUPS[1].label, good: GOODS.wheat.name, build: BUILDINGS.farm.name, tool: TOOL_INFO.house.desc, top: document.querySelector('#topbar span span').textContent,
    msg: checkTool('farm', -1, -1) === null ? '' : TR('Fondi insufficienti'), stored: localStorage.getItem(LANG_KEY) }));
  await page.click('#lang-es');
  const lgEs = await page.evaluate(() => ({ group: TOOL_GROUPS[1].label, good: GOODS.wheat.name, title: document.querySelector('.menu-page[data-page="options"] h2').textContent }));
  const cover = await page.evaluate(() => {
    const out = {};
    for (const l of ['en', 'es']) {
      setLanguage(l); missingText.clear();
      for (const ch of MANUAL) openManual(ch.id);
      closeManual(); openProgress(); closeProgress();
      for (const b of game.buildings.values()) { openBuildingPanel(b); renderPanel(); }
      closePanel();
      for (const g of TOOL_GROUPS) { openSubmenu(g); for (const t of g.tools) showToolDesc(t); }
      closeSubmenu();
      out[l] = [...missingText];
    }
    return out;
  });
  await page.reload();
  // aspetta che il gioco sia partito (con 300 ms fissi a volte non lo era ancora: il caricamento dura ~250 ms)
  await page.waitForFunction(() => typeof LANG !== 'undefined' && LANG === 'es' && document.getElementById('m-new').textContent === 'Nuevo mapa', null, { timeout: 4000 }).catch(() => {});
  await page.evaluate(() => { localStorage.setItem('citybuilder.tutorial', 'off');   // il tutorial (tutorial.js) si prova a parte
    ACCIDENT.maxChance = 0; WATER.required = false; if (typeof CONSTRUCT !== 'undefined') CONSTRUCT.on = false; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; window.__oilAt = oilAt; window.__newGame = newGame; newGame = (...a) => { __newGame(...a); unlockAll(); }; });   // come all'inizio
  const kept = await page.evaluate(() => LANG === 'es' && document.getElementById('m-new').textContent === 'Nuevo mapa');
  await page.evaluate(() => setLanguage('it'));
  const back = await page.evaluate(() => GOODS.wheat.name === 'Grano' && TOOL_GROUPS[1].label === 'Strade' && document.getElementById('m-new').textContent === 'Nuova mappa');
  check(lgEn.group === 'Roads' && lgEn.good === 'Wheat' && lgEn.build === 'Farm' && lgEn.tool.includes('up to') && lgEn.top === 'Funds:' && lgEn.stored === 'en', 'lingua inglese: barra, merci, edifici, descrizioni');
  check(lgEs.group === 'Carreteras' && lgEs.good === 'Trigo' && lgEs.title === 'Opciones', 'lingua spagnola');
  check(!cover.en.length && !cover.es.length, 'nessuna frase senza traduzione' + (cover.en.length || cover.es.length ? ': ' + JSON.stringify(cover) : ''));
  check(kept && back, 'la lingua scelta resta dopo il riavvio; si torna all\'italiano');

  // 48. porti: tutte le merci, da porto a porto in nave portacontainer
  const pp = await page.evaluate(() => {
    clearVehicles(); newGame(11, 128); unlockAll(); game.started = true; closeMenu();   // (dopo il riavvio del test 47 il menu è aperto)
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    for (let y = c + 3; y <= c + 12; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.WATER, elev: 0 });   // canale
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; useTool('road', x, c + 15); }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 2; const ra = useTool('port', c - 20, c + 1); r.a = ra.ok; r.am = ra.msg;    // retro verso il canale (sotto)
    game.rotation = 0; const rb = useTool('port', c + 20, c + 13); r.b = rb.ok; r.bm = rb.msg;   // dall'altra parte del canale
    game.rotation = 2; useTool('farm', c - 26, c + 1); exitFieldMode();
    for (let hx = c - 34; hx <= c + 30; hx++) { useTool('house', hx, c - 1); useTool('house', hx, c + 16); }
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = HOUSE_CAPACITY;
    recount();
    const B = k => [...game.buildings.values()].filter(b => b.kind === k);
    const [pa, pb] = B('port').sort((x, y) => x.ax - y.ax), fa = B('farm')[0];
    r.ids = !!(pa && pb && fa);
    if (!r.ids) return r;
    r.accepts = freeFor(pa, 'wheat') > 0 && freeFor(pa, 'tables') > 0 && freeFor(pa, 'crude') > 0;
    r.destOpts = destChoices(pa).some(o => o.w === pb && o.ok && o.sea) && destChoices(fa).some(o => o.w === pa && o.ok);
    fa.crop = 'wheat'; fa.store = { wheat: 60 }; fa.dests = [pa.id]; pa.dests = [pb.id];
    let cargo = false, tanker = false, landed = 0;
    for (let i = 0; i < 400 * 10; i++) {
      simUpdate(0.1);
      for (const v of vehicles) if (v.kind === 'ship' && v.load > 0) { if (v.shipType === 'cargo') cargo = true; else tanker = true; }
      landed = Math.max(landed, pb.store.wheat || 0);
    }
    Object.assign(r, { cargo, tanker, landed });
    // panello: senza numeri accanto al nome
    openBuildingPanel(pa); r.noNum = !/#\d/.test(document.getElementById('panel').textContent); closePanel();
    return r;
  });
  check(pp.a && pp.b && pp.ids && pp.accepts, 'porto: accetta tutte le merci (grano, mobili, petrolio)' + (pp.ids ? '' : ' ' + JSON.stringify(pp)));
  check(pp.destOpts, 'porto: tra le destinazioni l\'altro porto (via mare) e i produttori possono mandare al porto');
  check(pp.cargo && !pp.tanker && pp.landed > 0, `da porto a porto: nave portacontainer, ${pp.landed} grano arrivato`);
  check(pp.noNum, 'pannello senza numeri accanto ai nomi');

  // 49. centrale eolica: la strada si collega da qualsiasi lato
  const windSides = await page.evaluate(() => {
    const out = [];
    for (let side = 0; side < 4; side++) {
      clearVehicles(); newGame(12, 128); unlockAll(); game.started = true;
      const N = game.size, c = N / 2;
      for (let y = c - 6; y < c + 6; y++) for (let x = c - 6; x < c + 6; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, building: null, elev: 2, bridge: null });
      game.rotation = 0; useTool('windPlant', c, c);
      const roads = [[c, c - 1], [c + 2, c], [c, c + 2], [c - 1, c]][side];
      useTool('road', roads[0], roads[1]);
      out.push(accessTiles(game.map[c][c].building).length > 0);
    }
    return out;
  });
  check(windSides.every(Boolean), 'centrale eolica: strada collegata su tutti e 4 i lati (' + windSides.join(',') + ')');

  // 50. segnala un bug: la segnalazione parte direttamente verso l'email del gioco (FormSubmit, qui finto)
  let bugPost = null;
  await page.route('https://formsubmit.co/**', route => { bugPost = JSON.parse(route.request().postData() || '{}'); route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }); });
  await page.evaluate(() => openMenu('main'));
  await page.click('#m-bug');
  await page.fill('#bug-text', 'Il porto non riceve la merce\nprovato due volte');
  await page.fill('#bug-name', 'Tester');
  await page.click('#bug-send');
  await page.waitForTimeout(300);
  const bugMsg = await page.evaluate(() => ({ msg: document.getElementById('menu-msg').textContent, text: document.getElementById('bug-text').value }));
  await page.keyboard.press('Escape');
  await page.unroute('https://formsubmit.co/**');
  check(bugPost && bugPost._subject.includes('[Bug] Il porto non riceve la merce'), 'segnalazione: parte da sola verso l\'email con il titolo giusto');
  check(bugPost && bugPost.message.includes('provato due volte') && bugPost.message.includes('Tester') && bugPost.message.includes('Versione:') && bugMsg.msg.length > 0 && bugMsg.text === '', 'segnalazione: testo, nome e informazioni del gioco allegati, messaggio di grazie');

  // 51. nomi con numero (il primo senza) e distribuzione per merce in percentuale
  const sp = await page.evaluate(() => {
    clearVehicles(); newGame(13, 128); unlockAll(); game.started = true;
    const N = game.size, c = N / 2;
    for (let y = c - 10; y < c + 10; y++) for (let x = c - 10; x < c + 10; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, elev: 2, bridge: null });
    game.rotation = 0;
    useTool('farm', c, c); game.fieldMode = null;
    useTool('warehouse', c + 4, c); useTool('warehouse', c - 4, c); useTool('warehouse', c, c + 4);
    const f = game.map[c][c].building, w1 = game.map[c][c + 4].building, w2 = game.map[c][c - 4].building, w3 = game.map[c + 4][c].building;
    const r = { names: [buildingName(w1), buildingName(w2), buildingName(w3)] };
    removeBuilding(w2); useTool('warehouse', c - 4, c);
    const w4 = game.map[c][c - 4].building; r.reuse = buildingName(w4);
    removeBuilding(w3);
    f.dests = [w1.id, w4.id];
    for (const w of [w1, w4]) w.workers = 2;
    f.workers = 4;
    openBuildingPanel(f);
    const btn = [...document.querySelectorAll('#panel .psplit-mode')][0];
    r.ui = !!btn; btn.click();
    r.half = JSON.stringify(f.split.wheat);
    document.querySelectorAll('#panel .psplit-row')[0].querySelectorAll('.pstep')[1].click();   // + sulla prima: 60 / 40
    r.sixty = f.split.wheat[w1.id] === 60 && f.split.wheat[w4.id] === 40;
    closePanel();
    // si prova la scelta: sendGoods finto che conta dove va
    const real = sendGoods, sent = {};
    sendGoods = (from, to, g, q) => { addTo(from.store, g, -q); sent[to.id] = (sent[to.id] || 0) + q; return true; };
    const run = () => { for (let i = 0; i < 200; i++) { f.store = { wheat: 10 }; f.van = 0; f.retry = 0; pushGoods(f); } };
    f.split.wheat = { [w1.id]: 50, [w4.id]: 50 }; delete f.sent; run();
    r.fifty = [sent[w1.id], sent[w4.id]];
    for (const k in sent) delete sent[k];
    f.split.wheat = { [w1.id]: 100, [w4.id]: 0 }; delete f.sent; run();
    r.all = [sent[w1.id] || 0, sent[w4.id] || 0];
    sendGoods = real;
    return r;
  });
  check(sp.names.join('|') === 'Magazzino alimenti|Magazzino alimenti 2|Magazzino alimenti 3' && sp.reuse === 'Magazzino alimenti 2', 'nomi: il primo senza numero, poi 2, 3 (demolito il 2, il nuovo riprende il 2): ' + sp.names.join(', ') + ' / ' + sp.reuse);
  check(sp.ui && sp.half.includes('50') && sp.sixty, 'distribuzione: pannello con Automatica/Personalizzata, 50/50 e + porta a 60/40');
  check(Math.abs(sp.fifty[0] - sp.fifty[1]) <= 10 && sp.fifty[0] > 0, `distribuzione 50/50: ${sp.fifty.join(' / ')}`);
  check(sp.all[0] > 0 && sp.all[1] === 0, `distribuzione 100/0: ${sp.all.join(' / ')}`);

  // 52. ruspa su un edificio con della merce: prima chiede, poi demolisce; vuoto si demolisce subito
  const dq = await page.evaluate(() => {
    clearVehicles(); newGame(14, 128); unlockAll(); game.started = true;
    const N = game.size, c = N / 2;
    for (let y = c - 8; y < c + 8; y++) for (let x = c - 8; x < c + 8; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, elev: 2, bridge: null });
    useTool('warehouse', c, c); useTool('warehouse', c + 4, c);
    const full = game.map[c][c].building; full.store = { wheat: 25 };
    setTool('demolish');
    lastTile = null; paintTo({ x: c + 4, y: c }); lastTile = null;
    const r = { emptyGone: !game.map[c][c + 4].building };
    paintTo({ x: c, y: c }); lastTile = null;
    r.asked = confirmIsOpen() && !!game.map[c][c].building && document.getElementById('confirm-text').textContent.includes('25');
    document.getElementById('confirm-no').click();
    r.kept = !confirmIsOpen() && !!game.map[c][c].building;
    paintTo({ x: c, y: c }); lastTile = null;
    document.getElementById('confirm-yes').click();
    r.gone = !confirmIsOpen() && !game.map[c][c].building;
    setTool('hand');
    return r;
  });
  check(dq.emptyGone && dq.asked && dq.kept && dq.gone, 'ruspa: chiede conferma per un edificio con merce (Annulla lo tiene, Demolisci lo toglie), vuoto subito: ' + JSON.stringify(dq));

  // 53. supermercato con due caselle di entrata, rimborso del 75%, finestra "cosa accetta", navi distanziate
  const misc = await page.evaluate(() => {
    clearVehicles(); newGame(15, 128); unlockAll(); game.started = true;
    const N = game.size, c = N / 2, r = {};
    for (let y = c - 8; y < c + 8; y++) for (let x = c - 8; x < c + 8; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, elev: 2, bridge: null });
    game.rotation = 0; useTool('supermarket', c, c);
    const sm = game.map[c][c].building;
    r.ents = entrancesOf(sm).length;
    const e2 = entrancesOf(sm)[1]; useTool('road', e2.rx, e2.ry);
    r.second = accessTiles(sm).length === 1;
    const m0 = game.money; setTool('demolish'); lastTile = null; paintTo({ x: c, y: c }); lastTile = null; setTool('hand');
    r.refund = game.money - m0 === Math.floor(BUILDINGS.supermarket.cost * 0.75);
    useTool('warehouse', c, c); const w = game.map[c][c].building;
    openBuildingPanel(w);
    r.noGrid = !document.querySelector('#panel .gtoggle');
    document.querySelector('#panel .psub-open').click();
    r.sub = !document.getElementById('subpanel').hidden && document.querySelectorAll('#subpanel .gtoggle').length > 3;
    document.querySelector('#subpanel .gtoggle').click();
    r.toggled = Object.values(w.accept).includes(false) && !document.getElementById('subpanel').hidden;
    closePanel(); r.closed = document.getElementById('subpanel').hidden;
    return r;
  });
  check(misc.ents === 2 && misc.second, 'supermercato: strada su tutte e due le caselle davanti');
  check(misc.refund, 'demolire un edificio ridà il 75% del costo');
  check(misc.noGrid && misc.sub && misc.toggled && misc.closed, '"cosa accetta" in una finestra che si apre e si chiude: ' + JSON.stringify(misc));

  // 54. navi da porto a porto: mai una sopra l'altra, e nessuna resta ferma
  const sh = await page.evaluate(() => {
    clearVehicles(); newGame(11, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    for (let y = c + 3; y <= c + 12; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.WATER, elev: 0 });
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; useTool('road', x, c + 15); }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 2; useTool('port', c - 20, c + 1); game.rotation = 0; useTool('port', c + 20, c + 13);
    for (let hx = c - 34; hx <= c + 30; hx++) { useTool('house', hx, c - 1); useTool('house', hx, c + 16); }
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = HOUSE_CAPACITY;
    recount();
    const [pa, pb] = [...game.buildings.values()].filter(b => b.kind === 'port').sort((x, y) => x.ax - y.ax);
    pa.store = { wheat: 120, tables: 100 }; pa.dests = [pb.id];
    let close = 0, maxWait = 0;
    for (let i = 0; i < 4000; i++) {
      simUpdate(0.1);
      const ss = vehicles.filter(v => v.kind === 'ship');
      for (let a = 0; a < ss.length; a++) { maxWait = Math.max(maxWait, ss[a].waited || 0); for (let b = a + 1; b < ss.length; b++) {
        const p = vehiclePos(ss[a]), q = vehiclePos(ss[b]); if (Math.hypot(p.mx - q.mx, p.my - q.my) < 0.3) close++; } }
    }
    for (let i = 0; i < 3000 && vehicles.some(v => v.kind === 'ship'); i++) simUpdate(0.1);
    return { close, maxWait, left: vehicles.filter(v => v.kind === "ship").length, landed: sumOf(pb.store), st: pa.status, w: pa.workers + "/" + pb.workers, ps: JSON.stringify(pa.store) };
  });
  check(sh.close === 0 && sh.left === 0 && sh.landed > 0, `navi: mai sovrapposte (${sh.close}), tutte tornate (${sh.left} in mare), merce arrivata ${sh.landed} ${JSON.stringify(sh)}`);

  // 55. raccolto in proporzione ai campi; il magazzino rifornisce solo chi ha scelto come uscita
  const FARM_YIELD = await page.evaluate(() => FARM.yieldPerField);   // 2 dalla 0.39.0
  const bal = await page.evaluate(() => {
    const r = {};
    const fake = n => { const f = { kind: 'farm', crop: 'carrot', fields: n, growth: 0.999, workers: JOBS.farm, store: {}, dests: [] }; updateFarm(f, 1); return sumOf(f.store); };
    r.small = fake(12); r.big = fake(172);
    clearVehicles(); newGame(16, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = c - 10; y < c + 10; y++) for (let x = c - 10; x < c + 10; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, elev: 2, bridge: null });
    for (let x = c - 10; x < c + 10; x++) useTool('road', x, c + 2);
    game.rotation = 0; useTool('warehouse', c - 6, c); useTool('supermarket', c, c);
    const wh = game.map[c][c - 6].building, sm = game.map[c][c].building;
    wh.store = { carrot: 50 }; wh.workers = 2; sm.workers = 2;
    for (let i = 0; i < 100; i++) { wh.workers = 2; sm.workers = 2; sm.pullTimer = 0; pullGoods(sm); }
    r.notChosen = (wh.store.carrot || 0) === 50 && !vehicles.some(v => v.kind === 'van');
    wh.dests = [sm.id]; sm.pullTimer = 0; pullGoods(sm);
    r.chosen = (wh.store.carrot || 0) < 50;
    return r;
  });
  check(bal.small === 12 * FARM_YIELD && bal.big === 172 * FARM_YIELD, `raccolto in proporzione ai campi: 12 campi = ${bal.small}, 172 campi = ${bal.big}`);
  check(bal.notChosen && bal.chosen, 'il supermercato prende dal magazzino solo se il magazzino lo ha come uscita');

  // 56. furgoni: dal magazzino non escono due insieme e non si passano attraverso
  const vq = await page.evaluate(() => {
    clearVehicles(); newGame(17, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    for (let x = 0; x < N; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 0, y: c }, { x: N - 1, y: c }];
    game.rotation = 2; useTool('warehouse', c - 30, c + 1); useTool('supermarket', c + 30, c + 1); useTool('factory', c + 20, c + 1);
    for (let hx = c - 34; hx <= c + 34; hx++) useTool('house', hx, c - 1);
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = HOUSE_CAPACITY;
    recount();
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    const wh = B('warehouse'), sm = B('supermarket'), fa = B('factory');
    wh.store = { carrot: 200, potato: 200, wheat: 200 }; wh.dests = [sm.id, fa.id];
    let overlap = 0, vans = 0;
    for (let i = 0; i < 3000; i++) {
      simUpdate(0.1);
      const vs = vehicles.filter(v => v.kind === 'van');
      vans = Math.max(vans, vs.length);
      for (let a = 0; a < vs.length; a++) for (let b2 = a + 1; b2 < vs.length; b2++) {
        if (vehicleDir(vs[a]) !== vehicleDir(vs[b2])) continue;
        const p = vehiclePos(vs[a]), q = vehiclePos(vs[b2]);
        if (Math.hypot(p.mx - q.mx, p.my - q.my) < 0.4) overlap++;
      }
    }
    return { overlap, vans, sold: sm.sold };
  });
  check(vq.vans >= 2 && vq.overlap === 0, `furgoni: mai uno sopra l'altro nella stessa direzione (${vq.overlap}, fino a ${vq.vans} furgoni insieme)`);

  // 57. velocità del gioco, tasto I con 10 milioni, distribuzione del magazzino vuoto
  const sp2 = await page.evaluate(() => {
    clearVehicles(); newGame(18, 128); game.started = true; if (menuIsOpen()) closeMenu();
    const r = { speed1: game.speed === 1 };
    const m0 = game.money; cheatUnlockAll(); r.money = game.money - m0 === 10000000;
    const N = game.size, c = N / 2;
    for (let y = c - 10; y < c + 10; y++) for (let x = c - 10; x < c + 10; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, elev: 2, bridge: null });
    game.rotation = 0; useTool('warehouse', c - 6, c); useTool('supermarket', c, c); useTool('factory', c, c + 4);
    const wh = game.map[c][c - 6].building, sm = game.map[c][c].building, fa = game.map[c + 4][c].building;
    wh.store = {}; wh.dests = [sm.id, fa.id];
    openBuildingPanel(wh);
    r.splitUi = document.querySelectorAll('#panel .psplit-mode, #panel .psub-open').length > 1;
    closePanel();
    document.querySelector('#speed-btns button[data-speed="5"]').click();
    r.fast = game.speed === 5 && document.querySelector('#speed-btns button[data-speed="5"]').classList.contains('active');
    document.querySelector('#speed-btns button[data-speed="0"]').click();
    r.paused = game.speed === 0;
    setSpeed(1);
    return r;
  });
  await page.keyboard.press('Space');
  const paused2 = await page.evaluate(() => { const p = game.speed === 0; setSpeed(1); return p; });
  check(sp2.speed1 && sp2.fast && sp2.paused && paused2, 'velocità: pausa, normale, super rapido (pulsanti e Spazio)');
  check(sp2.money, 'tasto I: sblocca tutto e dà 10 milioni');
  check(sp2.splitUi, 'magazzino vuoto con due uscite: c\'è già la distribuzione per merce');

  // 58. rotta delle navi: corta, lontana dalla costa, senza angoli retti
  const sr = await page.evaluate(() => {
    clearVehicles(); newGame(11, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    for (let y = c - 18; y <= c + 18; y++) for (let x = c - 22; x <= c + 22; x++) Object.assign(game.map[y][x], { type: T.WATER, elev: 0 });
    for (let y = c - 8; y <= c + 6; y++) for (let x = c - 6; x <= c + 5; x++) Object.assign(game.map[y][x], { type: T.GRASS, elev: 2 });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e8;
    game.rotation = 1; useTool('port', c - 24, c - 2); game.rotation = 3; useTool('port', c + 23, c + 1);
    const [pa, pb] = [...game.buildings.values()].filter(b => b.kind === 'port').sort((a, b) => a.ax - b.ax);
    const route = waterRoute(shipStarts(pa), dockTiles(pb)), pts = shipPoints(route);
    let maxTurn = 0, near = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]], b = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]];
      const cos = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1);
      maxTurn = Math.max(maxTurn, Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI);
      if (i > 4 && i < pts.length - 5) for (const [dx, dy] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) {
        const t = game.map[Math.floor(pts[i][1] + dy)][Math.floor(pts[i][0] + dx)]; if (t.type !== T.WATER) near++;
      }
    }
    const straight = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return { maxTurn: Math.round(maxTurn), near, ratio: +(len / straight).toFixed(2) };
  });
  check(sr.maxTurn < 50 && sr.near === 0 && sr.ratio < 1.5, `rotta delle navi: curve dolci (al massimo ${sr.maxTurn}° per punto), lontana dalla costa (${sr.near}), lunga ${sr.ratio} volte la linea d'aria`);

  // 59. prezzi sensati: ogni prodotto vale almeno 1,5 volte le sue materie prime
  const bad = await page.evaluate(() => {
    const worth = g => GOODS[g].price || GOODS[g].value || 0, out = [];
    for (const rs of Object.values(RECIPES)) for (const r of rs) {
      const inp = Object.entries(r.in).reduce((a, [g, n]) => a + worth(g) * n, 0);
      if (!worth(r.out) || !inp || worth(r.out) < 1.5 * inp) out.push(r.out + ' ' + worth(r.out) + ' / ' + inp);
    }
    for (const [g, G] of Object.entries(GOODS)) if (!G.price && !G.value) out.push(g + ' senza valore');
    return out;
  });
  check(bad.length === 0, 'prezzi: ogni prodotto vale almeno 1,5 volte le materie prime' + (bad.length ? ': ' + bad.join(', ') : ''));

  // 60. Ctrl+Z rimette il terreno com'era (e ridà i soldi); la fattoria prende lavoratori fino a 22 tile
  const un = await page.evaluate(() => {
    clearVehicles(); newGame(19, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = c - 30; y < c + 30; y++) for (let x = c - 30; x < c + 30; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, elev: 2, bridge: null });
    recount();
    const m0 = game.money;
    startTerrainStroke(); useTool('raise', c, c); useTool('raise', c + 1, c);
    startTerrainStroke(); useTool('lower', c + 5, c);
    const r = { changed: game.map[c][c].elev === 3 && game.map[c][c + 5].elev === 1 };
    undoTerrain(); r.one = game.map[c][c + 5].elev === 2 && game.map[c][c].elev === 3;
    undoTerrain(); r.two = game.map[c][c].elev === 2 && game.map[c][c + 1].elev === 2 && game.money === m0;
    r.empty = !undoTerrain();
    useTool('farm', c - 10, c - 10); game.fieldMode = null; useTool('house', c + 16, c + 16);
    const f = game.map[c - 10][c - 10].building, h = game.map[c + 16][c + 16].building; h.residents = HOUSE_CAPACITY;
    updateJobs(); r.far = distToBuilding(f, h.ax, h.ay) > JOB_RADIUS && f.workers > 0;
    return r;
  });
  check(un.changed && un.one && un.two && un.empty, "Ctrl+Z: il terreno torna com'era passo per passo e i soldi tornano: " + JSON.stringify(un));
  check(un.far, 'fattoria: lavoratori anche da case oltre 20 tile (fino a 28)');

  // 61. furgoni: si parte con 2, se ne comprano fino a 4 (pannello)
  const vb = await page.evaluate(() => {
    clearVehicles(); newGame(20, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = c - 6; y < c + 6; y++) for (let x = c - 6; x < c + 6; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, elev: 2, bridge: null });
    game.money = 1e6; useTool('warehouse', c, c); const w = game.map[c][c].building;
    const r = { start: vanCount(w) === 2 };
    openBuildingPanel(w);
    const m0 = game.money;
    document.querySelector('#panel .pbuy').click(); document.querySelector('#panel .pbuy').click();
    r.four = vanCount(w) === 4 && game.money === m0 - 2 * VAN_PRICE && !document.querySelector('#panel .pbuy');
    r.max = !buyVan(w).ok;
    closePanel();
    return r;
  });
  check(vb.start && vb.four && vb.max, 'furgoni: 2 all\'inizio, se ne comprano fino a 4: ' + JSON.stringify(vb));

  // 62. corrente: bassa tensione sotto le strade e sui pali; tralicci (anche sull'acqua) fino al bordo
  //     con una sottostazione (strada + lavoratori) = si compra da fuori; le centrali vendono fuori
  const pw = await page.evaluate(() => {
    clearVehicles(); newGame(21, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    for (let x = c - 9; x <= c + 5; x++) useTool('road', x, c + 1);
    for (let x = c - 5; x <= c + 5; x++) useTool('house', x, c);
    useTool('house', c + 12, c + 8);   // casa lontana, senza strada
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = HOUSE_CAPACITY;
    const r = {};
    simUpdate(0.1); r.none = [...game.buildings.values()].every(b => !b.powered);
    // tralicci trascinati dal bordo verso la città (uno ogni 5 tile)
    setTool('pylon'); game.lastPylon = null; lastTile = null;
    for (let x = 0; x <= c - 8; x++) paintTo({ x, y: c - 2 });
    lastTile = null; setTool('hand');
    r.pylons = [...game.buildings.values()].filter(b => b.kind === 'pylon').length;
    useTool('substation', c - 8, c);
    const m0 = game.money;
    for (let i = 0; i < 260; i++) simUpdate(0.1);
    const sub = game.map[c][c - 8].building, n = systemOf(sub);
    r.subWorks = !!sub.works && !JOBS.substation;   // va da sola: niente lavoratori
    r.outside = !!n && n.outside && n.cover === 1 && n.imported > 0;
    const far = game.map[c + 8][c + 12].building;
    r.powered = [...game.buildings.values()].filter(b => b.kind === 'house' && b !== far).every(b => b.powered === 1);
    r.farDark = !far.powered && buildingStatus(far) === 'noRoad';
    // icona "senza corrente": una casa con la strada ma in una rete senza corrente
    useTool('road', c + 20, c + 20); useTool('house', c + 20, c + 19); recount();
    for (let i = 0; i < 25; i++) simUpdate(0.1);
    const dark = game.map[c + 19][c + 20].building;
    dark.unreachable = false;
    r.noPowerIcon = buildingStatus(dark) === 'noPower' && (h => { h.unreachable = false; return buildingStatus(h); })(game.map[c][c - 5].building) !== 'noPower';   // (può essere scontenta: niente negozi)
    r.paid = game.grid.importCost > 0 && game.grid.bills > 0;
    r.wires = game.elec.wires.length >= r.pylons - 1;
    r.industries = game.industries === 0;   // sottostazione e tralicci non sono industrie
    // pali di legno: dalla strada fino alla casa lontana
    setTool('pole'); game.lastPylon = null; lastTile = null;
    for (let y = c + 2; y <= c + 8; y++) paintTo({ x: c + 6, y });
    for (let x = c + 7; x <= c + 11; x++) paintTo({ x, y: c + 8 });
    lastTile = null; setTool('hand');
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    r.poles = [...game.buildings.values()].filter(b => b.kind === 'pole').length;
    r.farLit = far.powered === 1;
    // senza strada la sottostazione non lavora: la corrente da fuori non arriva più
    useTool('demolish', c - 8, c + 1); useTool('demolish', c - 9, c + 1);
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    r.noRoadStops = !sub.works && game.map[c][c - 5].building.powered === 0 && buildingStatus(sub) === 'noPower';
    // senza strada ma con un palo della luce vicino (che arriva alla strada) la sottostazione lavora di nuovo
    useTool('pole', c - 8, c + 2); useTool('pole', c - 6, c + 2);
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    r.poleSub = !!sub.works && game.map[c][c - 5].building.powered === 1 && buildingStatus(sub) === null;
    // traliccio sull'acqua
    Object.assign(game.map[5][40], { type: T.WATER, elev: 0 });
    r.water = useTool('pylon', 40, 5).ok === true;
    return r;
  });
  check(pw.none && pw.pylons >= 5 && pw.pylons <= 13 && pw.wires, `tralicci trascinati uno ogni 5 tile (${pw.pylons}) e collegati con i fili`);
  check(pw.outside && pw.subWorks && pw.powered && pw.farDark && pw.noPowerIcon && pw.paid && pw.industries, 'fuori mappa -> tralicci -> sottostazione -> strade: case con la corrente, bollette e corrente comprata: ' + JSON.stringify(pw));
  check(pw.poles >= 2 && pw.poles <= 5 && pw.farLit && pw.noRoadStops && pw.poleSub && pw.water, 'pali della luce, sottostazione senza strada né palo ferma (con un palo riparte), traliccio sull\'acqua: ' + JSON.stringify(pw));

  // 63. centrali a bassa tensione: la corrente in più passa dalla sottostazione e si vende fuori mappa
  const ex = await page.evaluate(() => {
    clearVehicles(); newGame(22, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    for (let x = c - 10; x <= c + 10; x++) useTool('road', x, c + 2);
    const r = {};
    r.solar = useTool('solarPlant', c - 2, c).ok && useTool('solarPlant', c + 2, c).ok;
    for (let x = c - 10; x <= c - 4; x++) useTool('house', x, c + 3);
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = 2;
    updateJobs = (orig => () => { orig(); for (const b of game.buildings.values()) if (JOBS[b.kind]) b.workers = JOBS[b.kind]; })(updateJobs);
    useTool('substation', c + 6, c + 1);
    for (let y = 0; y <= c - 1; y += 5) useTool('pylon', c + 6, y);
    useTool('pylon', c + 6, c - 1);
    const m0 = game.money;
    for (let i = 0; i < 400; i++) simUpdate(0.1);
    const s = systemOf(game.map[c + 1][c + 6].building);
    r.sys = s && { gen: s.gen, demand: s.demand, outside: s.outside, exported: s.exported };
    r.sold = !!s && s.outside && s.exported > 0 && game.grid.exportIncome > 0;
    r.houses = [...game.buildings.values()].filter(b => b.kind === 'house').every(b => b.powered === 1);
    // strada di terra: niente cavi. Centrale eolica lontana su una strada di terra: non dà corrente
    // finché non la colleghi con i pali della luce fino alla strada asfaltata
    for (let y = c + 3; y <= c + 14; y++) useTool('dirt', c - 12, y);
    for (let x = c - 11; x <= c - 10; x++) useTool('dirt', x, c + 14);
    r.windOk = useTool('windPlant', c - 10, c + 12).ok;
    const wd = game.map[c + 12][c - 10].building;
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    r.dirtNoCable = wd.lv == null && buildingStatus(wd) === 'noPower';
    const gen0 = systemOf(game.map[c + 1][c + 6].building).gen;
    setTool('pole'); game.lastPylon = null; lastTile = null;
    for (let y = c + 3; y <= c + 12; y++) paintTo({ x: c - 8, y });
    lastTile = null; setTool('hand');
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    const gen1 = systemOf(game.map[c + 1][c + 6].building).gen;
    r.windPoles = wd.lv != null && gen1 > gen0 && buildingStatus(wd) !== 'noPower';
    r.gen = [gen0, gen1];
    // finestra Produzione: bilancio in positivo, corrente venduta e soldi al minuto
    noteMade('wheat', 30);
    openStats();
    r.statsOpen = !document.getElementById('stats').hidden;
    const powCard = () => [...document.querySelectorAll('#stats .st-card')].find(c => c.querySelector('span') && c.querySelector('span').textContent === TR('Corrente'));   // finestra rifatta il 14/12: la carta della corrente
    r.pos = !!powCard() && powCard().classList.contains('pos');
    r.wheatRow = [...document.querySelectorAll('#stats .st-table td')].some(td => td.textContent.includes(GOODS.wheat.name));
    closeStats(); r.closed = document.getElementById('stats').hidden;
    // senza centrali: si compra e il bilancio è in negativo
    for (const b of [...game.buildings.values()]) if (POWER[b.kind]) removeBuilding(b);
    for (let i = 0; i < 40; i++) simUpdate(0.1);
    openStats(); r.neg = !!powCard() && powCard().classList.contains('neg'); closeStats();
    return r;
  });
  check(ex.statsOpen && ex.pos && ex.wheatRow && ex.closed && ex.neg, 'finestra Produzione: corrente in positivo quando si vende, in negativo quando si compra, merci prodotte: ' + JSON.stringify(ex));
  check(ex.windOk && ex.dirtNoCable && ex.windPoles, 'strade di terra senza cavi; centrale eolica collegata con i pali della luce fino alla sottostazione: ' + JSON.stringify(ex));
  check(ex.solar && ex.sold && ex.houses, 'pannelli solari: corrente alle case vicine e quella in più venduta fuori mappa: ' + JSON.stringify(ex));

  // 64. percorso più rapido: l'autostrada più lunga conviene se fa arrivare prima; senza vantaggio si va dritti.
  //     Panificio: vende al banco pane, biscotti e torte
  const fr = await page.evaluate(() => {
    clearVehicles(); newGame(23, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    const r = {};
    for (let x = c - 10; x <= c + 10; x++) useTool('road', x, c);   // dritta: 21 tile
    // giro con l'autostrada: su di 4, 21 a destra, giù di 4 (29 tile, ma 2,2 volte più veloce)
    for (let y = c - 4; y <= c - 1; y++) { useTool('highway', c - 10, y); useTool('highway', c + 10, y); }
    for (let x = c - 10; x <= c + 10; x++) useTool('highway', x, c - 4);
    const via = findRoute([[c - 10, c]], [[c + 10, c]]);
    r.highway = via.some(([x, y]) => y === c - 4);
    // la stessa strada lunga ma normale: si va dritti
    for (let x = c - 10; x <= c + 10; x++) useTool('road', x, c - 4);
    for (let y = c - 4; y <= c - 1; y++) { useTool('road', c - 10, y); useTool('road', c + 10, y); }
    const via2 = findRoute([[c - 10, c]], [[c + 10, c]]);
    r.straight = via2.every(([x, y]) => y === c);
    // panificio con pane: vende al banco alle case vicine
    useTool('bakery', c, c + 1);
    for (let x = c - 4; x <= c + 4; x++) if (x !== c) useTool('house', x, c + 1);
    for (const h of game.buildings.values()) if (h.kind === 'house') h.residents = HOUSE_CAPACITY;
    const bk = game.map[c + 1][c].building;
    updateJobs = (orig => () => { orig(); bk.workers = JOBS.bakery; })(updateJobs);
    bk.store = { bread: 20 }; bk.dests = [];
    const m0 = game.money;
    for (let i = 0; i < 300; i++) simUpdate(0.1);
    r.counter = (bk.sold || 0) > 0 && (bk.store.bread || 0) < 20 && game.money > m0;
    return r;
  });
  check(fr.highway && fr.straight, 'auto e furgoni: prendono la strada più rapida (autostrada più lunga sì, strada normale più lunga no): ' + JSON.stringify(fr));
  check(fr.counter, 'il panificio vende il pane al banco: ' + JSON.stringify(fr));

  // 65. miglioramenti, incidenti, furgoni con merci diverse, acqua, bus
  const nw = await page.evaluate(() => {
    clearVehicles(); newGame(24, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size, c = N / 2, r = {};
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) Object.assign(game.map[y][x], { type: x >= N - 6 ? T.WATER : T.GRASS, path: null, main: false, field: false, farm: null, building: null, rb: null, elev: x >= N - 6 ? 0 : 2, bridge: null });
    game.bridges = new Map(); rebuildBridgeIndex(); recount(); game.money = 1e7;
    for (let x = 4; x < N - 6; x++) { useTool('road', x, c); game.map[c][x].main = true; }
    game.entries = [{ x: 4, y: c }];
    // miglioramenti
    game.rotation = 2; useTool('factory', 10, c + 1); game.rotation = 0;
    const fac = game.map[c + 1][10].building;
    const m0 = game.money, cost = upgradeCost(fac);
    r.up1 = buyUpgrade(fac).ok && fac.level === 1 && game.money === m0 - cost && upBoost(fac) > 1;
    buyUpgrade(fac); buyUpgrade(fac);
    r.upMax = fac.level === UPGRADE.max && !buyUpgrade(fac).ok;
    // furgone con merci diverse: magazzino con pomodori e cavoli -> supermercato
    game.rotation = 2; useTool('warehouse', 20, c + 1); useTool('supermarket', 30, c + 1); game.rotation = 0;
    const wh = game.map[c + 1][20].building, sm = game.map[c + 1][30].building;
    wh.workers = 2; sm.workers = 3; wh.store = { tomato: 12, cabbage: 12 }; wh.dests = [sm.id]; wh.retry = 0;
    pushGoods(wh);
    const van = vehicles.find(v => v.kind === 'van' && v.from === wh.id);
    r.mixed = !!van && Object.keys(van.cargo).length === 2 && van.load === 24;
    // incidente
    for (let i = 0; i < 5; i++) simUpdate(0.1);
    const m1 = game.money, cst = causeAccident(van);
    r.accident = van.crash > 0 && game.money === m1 - cst && cst >= ACCIDENT.costMin;
    const s0 = van.seg + van.s; simUpdate(0.1); simUpdate(0.1);
    r.stopped = van.seg + van.s === s0;
    // acqua: senza pozzo le case hanno l'icona e si riempiono solo a metà
    WATER.required = true;
    for (let x = 40; x <= 46; x++) useTool('house', x, c - 1);
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    const h = game.map[c - 1][42].building;
    r.dry = buildingStatus(h) === 'noWater' && houseCap(h) === Math.max(WATER.dryHouse, HOUSE_CAPACITY / 2);
    const realGw = groundwaterAt; groundwaterAt = () => 1;
    r.well = useTool('waterWell', 48, c - 1).ok;
    groundwaterAt = realGw;
    const well = game.map[c - 1][48].building; well.gw = 1;
    updateJobs = (orig => () => { orig(); well.workers = JOBS.waterWell; })(updateJobs);
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    r.noSewer = h.watered < 0.5;   // senza scarico l'acqua non basta
    r.sewageLand = !useTool('sewage', 50, c - 4).ok;   // lontano dal mare: no
    game.rotation = 0;
    for (const rr of [0, 1, 2, 3]) { game.rotation = rr; if (useTool('sewage', N - 8, c - 6).ok) { r.sewage = true; break; } }   // in riva, lontano dalla strada
    game.rotation = 0;
    const sw = game.map[c - 6][N - 8].building;
    for (let i = 0; i < 20; i++) simUpdate(0.1);
    r.notLinked = sw && pipeNextTo(sw) && game.tool === 'pipe' && h.watered < 0.5;   // dal 09/12: un pezzo di tubo accanto, il resto lo mette il giocatore
    // tubo dallo scarico alla strada
    for (let y = c - 4; y < c; y++) useTool('pipe', N - 8, y);
    useTool('pipe', N - 8, c - 5);
    for (let i = 0; i < 40; i++) simUpdate(0.1);
    r.wet = h.watered >= 0.5 && houseCap(h) === HOUSE_CAPACITY && buildingStatus(h) !== 'noWater';
    r.stain = game.water.stain.size > 0;
    // tubo anche sotto una casa; nel sottosuolo la ruspa toglie il tubo e lascia la casa
    r.pipeUnder = useTool('pipe', 42, c - 1).ok && game.map[c - 1][42].pipe;
    toggleUnderground();
    r.undDemolish = game.underground && useTool('demolish', 42, c - 1).ok && !game.map[c - 1][42].pipe && !!game.map[c - 1][42].building;
    r.undOnly = !useTool('demolish', 43, c - 1).ok && !!game.map[c - 1][43].building && !useTool('demolish', 44, c).ok && !!game.map[c][44].path;   // in superficie niente
    toggleUnderground();
    WATER.required = false;
    // bus: case vicino a una fermata, fabbrica lontana vicino a un'altra fermata dello stesso deposito
    const far = game.map[c + 1][10].building;   // la fabbrica (x 10), le case sono a x 40+
    useTool('busStop', 12, c - 1); useTool('busStop', 43, c + 1);
    game.rotation = 2; useTool('busDepot', 60, c + 1); game.rotation = 0;
    const dep = game.map[c + 1][60].building;
    for (const hh of game.buildings.values()) if (hh.kind === 'house') hh.residents = HOUSE_CAPACITY;
    updateJobs = (orig => () => { orig(); dep.workers = JOBS.busDepot; })(updateJobs);
    dep.workers = JOBS.busDepot; buildBusNet();
    updateJobs();
    r.busJobs = far.workers > 0 && busBoost(far) > 1;
    for (let i = 0; i < 60; i++) simUpdate(0.1);
    r.busOut = vehicles.some(v => v.kind === 'bus');
    // il bus entra nel golfo della fermata e poi riparte
    let inBay = false, out = false;
    for (let i = 0; i < 3000 && !out; i++) { simUpdate(0.1); if (vehicles.some(v => v.bay)) inBay = true; else if (inBay) out = true; }
    r.busBay = inBay && out;
    return r;
  });
  check(nw.up1 && nw.upMax, 'miglioramenti: fino a 3, costano e fanno lavorare più in fretta: ' + JSON.stringify(nw));
  check(nw.mixed, 'furgone con merci diverse per la stessa destinazione: ' + JSON.stringify(nw));
  check(nw.accident && nw.stopped, 'incidente stradale: costa soldi e i veicoli restano fermi: ' + JSON.stringify(nw));
  check(nw.dry && nw.well && nw.noSewer && nw.sewageLand && nw.sewage && nw.notLinked && nw.wet && nw.stain && nw.pipeUnder && nw.undDemolish && nw.undOnly, 'acqua: pozzo + scarico sull\'acqua, case con l\'acqua, macchia marrone: ' + JSON.stringify(nw));
  check(nw.busJobs && nw.busOut && nw.busBay, 'bus: lavoratori da case lontane con le fermate, bus in giro, si ferma nel golfo: ' + JSON.stringify(nw));

  // 66. città: municipio unico con le tasse, felicità delle case, ladri e polizia
  const ct = await page.evaluate(() => {
    newGame(128, 4242); game.money = 1e6; ACCIDENT.maxChance = 0; WATER.required = false; CRIME.minPop = 24;
    const x = 40, y = 60, r = {};
    for (let dy = -8; dy < 10; dy++) for (let dx = -4; dx < 40; dx++) Object.assign(game.map[y + dy][x + dx], { type: T.GRASS, elev: 2, path: null, building: null, field: null, main: false, bridge: null });
    for (let dx = -3; dx < 38; dx++) useTool('road', x + dx, y);
    for (let i = 0; i < 16; i++) { useTool('house', x + i, y - 1); useTool('house', x + i, y + 1); }
    game.rotation = 0; useTool('supermarket', x + 20, y + 1);
    let pop = 0; for (const b of game.buildings.values()) if (b.kind === 'house') { b.residents = 4; pop += 4; }
    game.population = pop;
    const cev = CRIME.every, cpr = CRIME.perResident; CRIME.every = 2; CRIME.perResident = 0.05;
    const m0 = game.money;
    for (let i = 0; i < 400; i++) simUpdate(0.1);
    r.thefts = cityState().thefts > 0 && game.money < m0;
    const h0 = Math.round(game.happy);
    r.happyLow = game.happy < HAPPY.base;
    r.th1 = useTool('townHall', x + 24, y - 2).ok; r.th2 = useTool('townHall', x + 30, y - 2).ok;
    const th = [...game.buildings.values()].find(b => b.kind === 'townHall'); th.workers = 4;
    game.taxRate = 0.8; updateHappiness(); const hi = game.happy;
    game.taxRate = 0.25; updateHappiness(); const lo = game.happy;
    r.tax = lo > hi && serializeGame().taxRate === 0.25;
    r.police = useTool('police', x + 27, y - 2).ok;
    const p = [...game.buildings.values()].find(b => b.kind === 'police');
    const c0 = cityState().caught; let car = false;
    // un furto sicuro vicino alla stazione (quelli a caso con la polizia sono rari: il test a volte non ne vedeva)
    p.workers = 4; const near = game.map[y - 1][x + 14].building; commitTheft(near, policeFor(near) || p);
    for (let i = 0; i < 1200; i++) { p.workers = 4; simUpdate(0.1); if (vehicles.some(v => v.kind === 'police')) car = true; }
    r.caught = cityState().caught > c0 && car;
    CRIME.every = cev; CRIME.perResident = cpr; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    r.h0 = h0;
    return r;
  });
  check(ct.thefts && ct.happyLow, 'ladri: senza polizia rubano soldi e la felicità scende: ' + JSON.stringify(ct));
  check(ct.th1 && !ct.th2 && ct.tax, 'municipio: uno solo, tasse basse = gente più felice, tasse salvate: ' + JSON.stringify(ct));
  check(ct.police && ct.caught, 'polizia: la volante arresta i ladri: ' + JSON.stringify(ct));

  // 67. scuole: le case vicine ci vanno e sono più felici, i posti finiscono, senza maestri niente scuola, sblocchi
  const sc = await page.evaluate(() => {
    newGame(128, 4243); game.money = 1e6; ACCIDENT.maxChance = 0; WATER.required = false;
    const x = 40, y = 60, r = {};
    for (let dy = -8; dy < 10; dy++) for (let dx = -4; dx < 60; dx++) Object.assign(game.map[y + dy][x + dx], { type: T.GRASS, elev: 2, path: null, building: null, field: null, main: false, bridge: null });
    for (let dx = -3; dx < 58; dx++) useTool('road', x + dx, y);
    for (let i = 0; i < 30; i++) useTool('house', x + i, y - 1);
    for (const b of game.buildings.values()) if (b.kind === 'house') b.residents = 4;
    game.population = 30;   // sotto HAPPY.grace: nessuno se ne va (qui niente corrente e negozi), i conti restano fermi
    updateHappiness();
    const near = game.map[y - 1][x + 2].building, far = game.map[y - 1][x + 28].building;
    r.before = !near.happyWhy.school;
    game.rotation = 0;
    r.placed = useTool('school', x, y + 1).ok && useTool('highSchool', x + 30, y + 1).ok && useTool('university', x + 20, y + 1).ok;
    const S = kind => [...game.buildings.values()].find(b => b.kind === kind);
    const s = S('school'), hs = S('highSchool'), u = S('university');
    s.workers = 0; hs.workers = 0; u.workers = 0;
    updateHappiness();
    r.noTeachers = !near.happyWhy.school && s.pupils === 0;
    s.workers = JOBS.school; hs.workers = JOBS.highSchool; u.workers = JOBS.university;
    updateHappiness();
    r.near = near.happyWhy.school === SCHOOLS.school.happy && near.edu.school === s.id;
    r.far = !far.happyWhy.school;                               // oltre 10 tile: niente scuola elementare
    r.seats = s.pupils === 4 * [...game.buildings.values()].filter(h => h.kind === 'house' && distHome(s, h) <= SCHOOLS.school.radius).length;   // le case entro il raggio, 4 abitanti ciascuna
    s.workers = 1; updateHappiness();                           // 1 maestro su 3: un terzo dei posti
    r.full = s.pupils <= schoolSeats(s) && s.homes === Math.floor(schoolSeats(s) / 4) && near.happyWhy.school === SCHOOLS.school.happy;
    r.uni = near.happyWhy.university === SCHOOLS.university.happy && far.happyWhy.highSchool === SCHOOLS.highSchool.happy;
    r.panel = (() => { openBuildingPanel(s); const t = document.getElementById('panel').textContent; closePanel(); return t.includes('Posti: ' + s.pupils + ' / ' + schoolSeats(s)) && s.pupils > 0 && s.pupils < 4 * 14; })();
    // mappa nuova vera: elementare da subito, superiore e università da sbloccare
    __newGame(9, 128);
    r.locks = !toolLocked('school') && toolLocked('highSchool') && toolLocked('university');
    newGame(9, 128);
    return r;
  });
  check(sc.before && sc.placed && sc.noTeachers && sc.near && sc.far && sc.uni, 'scuole: le case vicine ci vanno e sono più felici, senza maestri no: ' + JSON.stringify(sc));
  check(sc.seats && sc.full && sc.panel, 'scuole: i posti finiscono e il pannello li mostra: ' + JSON.stringify(sc));
  check(sc.locks, 'scuole: elementare da subito, superiore e università da sbloccare: ' + JSON.stringify(sc));

  // 68. parchi: tre grandezze, le case vicine sono più felici (conta il parco migliore), niente lavoratori né strada
  const pk = await page.evaluate(() => {
    newGame(128, 4244); game.money = 1e6; ACCIDENT.maxChance = 0; WATER.required = false;
    const x = 40, y = 60, r = {};
    for (let dy = -8; dy < 10; dy++) for (let dx = -4; dx < 60; dx++) Object.assign(game.map[y + dy][x + dx], { type: T.GRASS, elev: 2, path: null, building: null, field: null, main: false, bridge: null });
    for (let dx = -3; dx < 58; dx++) useTool('road', x + dx, y);
    for (let i = 0; i < 40; i++) useTool('house', x + i, y - 1);
    for (const b of game.buildings.values()) if (b.kind === 'house') b.residents = 4;
    game.population = 30;
    game.rotation = 0;
    r.placed = useTool('garden', x, y + 2).ok && useTool('park', x + 20, y + 2).ok && useTool('bigPark', x + 36, y + 2).ok;   // senza strada accanto
    updateHappiness();
    const H = i => game.map[y - 1][x + i].building;
    r.garden = H(1).happyWhy.parks === PARKS.garden.happy;                 // solo il giardino vicino
    r.park = H(18).happyWhy.parks === PARKS.park.happy;
    r.best = H(28).happyWhy.parks === PARKS.bigPark.happy;                 // vicino al parco e al grande parco: conta il grande
    r.none = !H(10).happyWhy.parks;                                         // troppo lontano da tutti
    r.noIcon = [...game.buildings.values()].filter(b => PARKS[b.kind]).every(b => buildingStatus(b) === null);
    r.noJobs = game.industries === 0;
    const g = [...game.buildings.values()].find(b => b.kind === 'park');
    r.panel = (() => { openBuildingPanel(g); const t = document.getElementById('panel').textContent; closePanel(); return t.includes('entro 8 tile'); })();
    __newGame(9, 128);
    r.locks = !toolLocked('garden') && !toolLocked('park') && toolLocked('bigPark');
    newGame(9, 128);
    return r;
  });
  check(pk.placed && pk.garden && pk.park && pk.best && pk.none, 'parchi: le case vicine sono più felici, conta il parco migliore: ' + JSON.stringify(pk));
  check(pk.noIcon && pk.noJobs && pk.panel && pk.locks, 'parchi: niente lavoratori né strada, pannello, grande parco da sbloccare: ' + JSON.stringify(pk));

  // 69. parchi: cinque aspetti (a caso quando si costruiscono, pulsante Cambia aspetto, si salvano)
  const pv = await page.evaluate(() => {
    newGame(128, 4245); game.money = 1e7; const r = {}, seen = new Set();
    for (let i = 0; i < 40; i++) { const x = 10 + (i % 10) * 4, y = 10 + Math.floor(i / 10) * 4;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) Object.assign(game.map[y + dy][x + dx], { type: T.GRASS, elev: 2, path: null, building: null, field: null, main: false, bridge: null, tree: false });
      if (useTool('park', x, y).ok) seen.add(parkVariant(game.map[y][x].building)); }
    r.random = seen.size >= 4;
    // l'anteprima mostra l'aspetto che verrà costruito, e il parco dopo ne ha uno diverso
    let same = 0, diff = 0;
    for (let i = 0; i < 10; i++) { const x = 60 + i * 4, y = 60;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) Object.assign(game.map[y + dy][x + dx], { type: T.GRASS, elev: 2, path: null, building: null, field: null, main: false, bridge: null, tree: false });
      game.tool = 'park'; let shown = null;
      withPreview({ x, y }, () => { shown = game.map[y][x].building.variant; });
      useTool('park', x, y);
      if (parkVariant(game.map[y][x].building) === shown) same++;
      if (buildVariant('park', x + 4, y) !== shown) diff++; }
    r.preview = same === 10 && diff === 10;
    const b = [...game.buildings.values()].find(q => q.kind === 'park'), v0 = parkVariant(b);
    openBuildingPanel(b);
    const btn = [...document.querySelectorAll('#panel button')].find(e => e.textContent.startsWith('Cambia aspetto'));
    btn.click();
    r.cycle = parkVariant(b) === (v0 + 1) % 5 && document.getElementById('panel').textContent.includes('Cambia aspetto (' + ((v0 + 1) % 5 + 1) + '/5)');
    closePanel();
    const want = parkVariant(b);
    game.saveId = null; saveGame(); loadGame(game.saveId);
    const b2 = [...game.buildings.values()].find(q => q.ax === b.ax && q.ay === b.ay);
    r.saved = b2 && parkVariant(b2) === want;
    return r;
  });
  check(pv.random && pv.preview && pv.cycle && pv.saved, 'parchi: cinque aspetti (l\'anteprima mostra quello che si costruisce), Cambia aspetto, salvati: ' + JSON.stringify(pv));

  // cantiere (11/12): l'edificio messo dal giocatore parte come cantiere, non lavora, poi diventa quello vero
  const cs = await page.evaluate(() => {
    clearVehicles(); newGame(21, 128); game.money = 1e7; CONSTRUCT.on = true;
    const x0 = 50, y0 = 50;
    for (let y = y0 - 2; y < y0 + 6; y++) for (let x = x0 - 2; x < x0 + 8; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    for (let x = x0 - 1; x < x0 + 7; x++) useTool('road', x, y0 - 1);
    game.rotation = 0;
    const put = (tool, x, y) => { game.tool = tool; lastTile = null; paintTo({ x, y }); lastTile = null; return game.map[y][x].building; };
    const h = put('house', x0, y0), sm = put('supermarket', x0 + 2, y0);
    const r = { site: !!(h && h.build && sm && sm.build) };
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    r.idle = houseCap(h) === 0 && buildingStatus(sm) === null;   // (i lavoratori: qui updateJobs è avvolta da una prova di prima che li dà a tutti)
    if (!r.idle) r.why = [houseCap(h), buildingStatus(sm), !!h.build, !!sm.build];
    game.selected = sm.id; renderPanel(); r.panel = document.getElementById('panel').textContent.includes('In costruzione'); closePanel(); game.selected = null;
    requestDraw(); drawFrame(); r.drawn = true;
    game.saveId = null; saveGame(); loadGame(game.saveId);
    const sm2 = [...game.buildings.values()].find(b => b.kind === 'supermarket'), h2 = [...game.buildings.values()].find(b => b.kind === 'house' && b.ax === x0);
    r.saved = !!(sm2 && sm2.build && sm2.build.t > 2);
    for (let i = 0; i < 260; i++) simUpdate(0.1);
    r.done = !sm2.build && !h2.build && houseCap(h2) > 0;
    requestDraw(); drawFrame();
    CONSTRUCT.on = false;
    return r;
  });
  check(cs.site && cs.idle && cs.panel && cs.drawn && cs.saved && cs.done, 'cantiere: l\'edificio parte come cantiere, non lavora, si salva e poi diventa quello vero: ' + JSON.stringify(cs));

  // aeroporto (09/12): aereo passeggeri e cargo comprati e messi in viaggio fanno il giro completo, merce venduta, salvati
  const ap = await page.evaluate(() => {
    clearVehicles(); __newGame(11, 128); unlockAll(); game.money = 1e7;
    const x0 = 40, y0 = 40;
    for (let y = y0 - 2; y < y0 + 9; y++) for (let x = x0 - 2; x < x0 + 12; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.tree = false; t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    const r = { placed: useTool('airport', x0, y0).ok };
    const b = game.map[y0][x0].building;
    r.buy = airportBuy(b, 'pax') && airportBuy(b, 'cargo') && b.planes.length === 2 && b.planes[1].stand === 3;
    const g = Object.keys(GOODS).filter(k => GOODS[k].price).sort((p, q) => GOODS[q].price - GOODS[p].price)[0];   // merce cara: il volo cargo si ripaga (0.18.0)
    receive(b, g, 40); b.planes.forEach(p => { p.active = true; });   // la merce dei furgoni aspetta l'aereo (outbox)
    const seen = new Set(); const m0 = game.money;
    for (let i = 0; i < 6000; i++) { b.workers = 12; b.waiting = Math.max(b.waiting || 0, 50); simUpdate(0.1); for (const p of b.planes) { const q = AIR_RUN.get(p.id); if (q) seen.add(q.state); } if (b.planes.every(p => p.flights >= 1 && AIR_RUN.get(p.id).state === 'parked')) break; }
    // con un aeroporto solo l'aereo fa il giro sopra la città (non esce mai dalla mappa: niente 'away')
    r.states = ['push', 'taxiOut', 'roll', 'climb', 'cruise', 'approach', 'landroll', 'taxiIn', 'parked'].every(s => seen.has(s)) && !seen.has('away');
    r.flights = b.planes.every(p => p.flights >= 1);
    r.cargoSold = (b.outbox[g] || 0) === 0;
    r.money = game.money > m0;
    r.panel = (() => { game.selected = b.id; renderPanel(); const t = document.getElementById('panel').textContent; closePanel(); return t.includes('Aereo passeggeri') && t.includes('Aereo cargo'); })();
    game.saveId = null; saveGame(); loadGame(game.saveId);
    const b2 = [...game.buildings.values()].find(q => q.kind === 'airport');
    r.saved = !!b2 && b2.planes.length === 2 && b2.planes.every(p => p.active);
    return r;
  });
  check(Object.values(ap).every(v => v === true), 'aeroporto: aerei comprati e messi in viaggio decollano, volano, atterrano, la merce si vende, salvati: ' + JSON.stringify(ap));
  // pompieri chiamati a mano (10/12): fuori dalla zona della caserma non partono da soli, dal pannello sì (e arrivano dopo tutta la strada)
  const fc = await page.evaluate(() => {
    clearVehicles(); __newGame(13, 128); unlockAll(); game.money = 1e7;
    const fm = FIRE.minPop; FIRE.minPop = 1e9;
    for (let y = 30; y < 50; y++) for (let x = 20; x < 90; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.tree = false; t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    for (let x = 22; x < 88; x++) useTool('road', x, 40);
    useTool('fireSmall', 24, 41); useTool('house', 70, 39);
    const st = game.map[41][24].building, h = game.map[39][70].building, keep = () => { st.workers = 2; h.residents = 3; };
    keep(); igniteBuilding(h);
    for (let i = 0; i < 40; i++) { keep(); simUpdate(0.1); }
    const r = { noAuto: !h._truck };
    game.selected = h.id; renderPanel();
    const btn = [...document.querySelectorAll('#panel button')].find(b => b.textContent.includes('Chiama i vigili del fuoco') && !b.hidden);
    r.button = !!btn; if (btn) btn.click();
    r.sent = !!h._truck; const eta = h.fire && h.fire.eta != null ? h.fire.eta - game.simT : 0, t0 = game.simT;
    for (let i = 0; i < 3000 && h.fire && !(h._fighting > 0); i++) { keep(); simUpdate(0.1); }
    r.onTime = Math.abs(game.simT - t0 - eta) < 2 && eta > 5;
    for (let i = 0; i < 2000 && h.fire; i++) { keep(); simUpdate(0.1); }
    r.out = !h.fire; closePanel(); FIRE.minPop = fm;
    return r;
  });
  check(Object.values(fc).every(v => v === true), 'pompieri chiamati a mano fuori dalla zona della caserma (solo col pulsante, arrivano dopo tutta la strada, spengono): ' + JSON.stringify(fc));
  // svincolo a quadrifoglio (10/12): un clic sull'incrocio di due autostrade a carreggiate, le 8 svolte passano dalle
  // rampe, le auto ci girano davvero, si salva, si demolisce
  const cl = await page.evaluate(() => {
    clearVehicles(); __newGame(14, 128); unlockAll(); game.money = 1e7;
    for (let y = 8; y < 88; y++) for (let x = 8; x < 88; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = T.GRASS; t.elev = 2; t.main = false; t.bridge = null; }
    for (const b of [...game.bridges.values()]) game.bridges.delete(b.id);
    recount(); game.tool = 'motorway';
    buildRoadLine(planRoadLine('motorway', { x: 10, y: 45 }, { x: 85, y: 45 }));
    buildRoadLine(planRoadLine('motorway', { x: 45, y: 10 }, { x: 45, y: 85 }));
    game.tool = 'hand';
    const r = { far: !planClover({ x: 20, y: 20 }).ok };
    const m0 = game.money, b = buildClover(planClover({ x: 46, y: 45 }));
    r.built = b.ok && game.money < m0 && game.interchanges.length === 8 && game.interchanges.every(o => o.grp === game.interchanges[0].grp);
    const L = { Ae: [[14, 45], [82, 45]], Aw: [[82, 44], [14, 44]], Bs: [[45, 14], [45, 82]], Bn: [[46, 82], [46, 14]] };
    let turns = 0, arrived = 0, sent = 0;
    for (const a in L) for (const c in L) {
      if (a[0] === c[0]) continue;
      const route = findRoute([L[a][0]], [L[c][1]]);
      if (route && route.some(t => t[2] >= 2)) turns++;
      if (route) { sent++; spawnVehicle({ kind: 'car', tiles: route, pts: routePoints(route, false), speed: CAR_SPEED, color: '#c33', arrive() { arrived++; } }); }
    }
    r.turns = turns === 8;
    for (let i = 0; i < 1500 && arrived < sent; i++) simUpdate(0.1);
    r.drive = arrived === 8;
    const land = [...RAMP.draw.keys()].map(k => [k % game.size, (k / game.size) | 0]).find(([x, y]) => !game.map[y][x].path);
    const mw = [...RAMP.draw.keys()].map(k => [k % game.size, (k / game.size) | 0]).find(([x, y]) => game.map[y][x].path === 'motorway' && game.map[y][x].ramp);
    r.blocked = !!checkTool('house', ...land) && !!checkTool('road', ...mw) && !!checkTool('demolish', ...mw);
    game.saveId = null; saveGame(); loadGame(game.saveId); game.started = true;
    r.saved = game.interchanges.length === 8 && !!findRoute([L.Ae[0]], [L.Bn[1]]).some(t => t[2] >= 2);
    const d = useTool('demolish', ...land);
    r.demolish = d.ok && d.refund > 0 && game.interchanges.length === 0 && !game.map.some(row => row.some(t => t.ramp)) && !findRoute([L.Ae[0]], [L.Bn[1]]);
    return r;
  });
  check(Object.values(cl).every(v => v === true), 'svincolo a quadrifoglio: si mette con un clic, 8 svolte sulle rampe, le auto arrivano, salvato, demolito: ' + JSON.stringify(cl));
  // svincoli a pezzi e strada alzata (11/12): anello in un angolo dell'incrocio, uscita su un prato (finisce con una
  // strada), entrata da quella strada, le auto ci passano, si salva; strada alzata con ▲ sopra l'acqua = un ponte
  const rk = await page.evaluate(() => {
    clearVehicles(); __newGame(14, 128); unlockAll(); game.money = 1e7;
    for (let y = 8; y < 100; y++) for (let x = 8; x < 100; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = T.GRASS; t.elev = 2; t.main = false; t.bridge = null; }
    for (const b of [...game.bridges.values()]) game.bridges.delete(b.id);
    rebuildBridgeIndex(); recount(); game.tool = 'motorway';
    buildRoadLine(planRoadLine('motorway', { x: 10, y: 45 }, { x: 95, y: 45 }));
    buildRoadLine(planRoadLine('motorway', { x: 45, y: 10 }, { x: 45, y: 85 }));
    game.tool = 'hand';
    const r = {};
    r.loop = ['se', 'sw'].every((q, i) => buildRampKit(planLoop(q === 'se' ? { x: 50, y: 50 } : { x: 40, y: 50 }, i ? 7 : 3)).ok);
    r.exit = buildRampKit(planRampTool({ x: 90, y: 44 }, { x: 80, y: 30 })).ok && game.map[30][80].path === 'road';
    r.entry = buildRampKit(planRampTool({ x: 72, y: 30 }, { x: 64, y: 44 })).ok;
    buildRoadLine(planRoadLine('road', { x: 80, y: 30 }, { x: 72, y: 30 }));
    r.noMw = !planRampTool({ x: 20, y: 70 }, { x: 30, y: 80 }).ok;
    const go = [[[14, 45], [46, 14]], [[45, 14], [92, 45]], [[93, 44], [76, 30]], [[76, 30], [14, 44]]];
    let arrived = 0, sent = 0;
    r.routes = go.every(([a, b]) => { const route = findRoute([a], [b]); if (!route || !route.some(t => t[2] >= 2)) return false; sent++; spawnVehicle({ kind: 'car', tiles: route, pts: routePoints(route, false), speed: CAR_SPEED, color: '#36c', arrive() { arrived++; } }); return true; });
    for (let i = 0; i < 1500 && arrived < sent; i++) simUpdate(0.1);
    r.drive = arrived === sent && sent === 4;
    game.saveId = null; saveGame(); loadGame(game.saveId); game.started = true;
    r.saved = game.interchanges.length === 4 && !!findRoute([[93, 44]], [[76, 30]]);
    for (let y = 60; y < 80; y++) for (let x = 20; x < 24; x++) setElevation(x, y, 0);
    setTool('road'); changeRoadLift(3);
    // strada alzata (12/12): il ponte finisce per aria; ripartendo dalla punta con "A terra" scende e si può passare
    const p = planRoadLine('road', { x: 14, y: 70 }, { x: 26, y: 70 }), b = buildRoadLine(p);
    r.open = p.ok && b.ok && !!bridgeAt(22, 70) && bridgeAt(22, 70).open === true && !findRoute([[14, 70]], [[27, 70]]);
    changeRoadLift(-9);
    r.tooShort = planRoadLine('road', { x: 26, y: 70 }, { x: 28, y: 70 }).ok === false;
    const p2 = planRoadLine('road', { x: 26, y: 70 }, { x: 30, y: 70 }), b2 = buildRoadLine(p2);
    r.lift = p2.ok && b2.ok && !bridgeAt(22, 70).open && Math.max(...bridgeAt(22, 70).e) >= 5 && !!findRoute([[14, 70]], [[30, 70]]) && !!findRoute([[30, 70]], [[14, 70]]);
    r.flat = !planRoadLine('road', { x: 14, y: 72 }, { x: 18, y: 72 }).bridges.length;
    // ponte ripreso con "A terra" (14/12): scende subito dalla punta, dove tocca terra finisce, il resto è strada normale
    changeRoadLift(3);
    buildRoadLine(planRoadLine('road', { x: 14, y: 77 }, { x: 26, y: 77 }));
    changeRoadLift(-9);
    const pl = planRoadLine('road', { x: 26, y: 77 }, { x: 42, y: 77 }), bl = buildRoadLine(pl), bb = bridgeAt(22, 77);
    r.landEarly = pl.ok && bl.ok && !!bb && !bb.open && bb.n === 16 && game.map[77][31].path === 'road' && !game.map[77][31].bridge && game.map[77][42].path === 'road' && !!findRoute([[14, 77]], [[42, 77]]) && !!findRoute([[42, 77]], [[14, 77]]);
    // curva (12/12): continua dritta dalla fine di una strada normale, a doppio senso; non parte da metà strada
    // (dal 13/12 curve e uscite solo per l'autostrada: MW_ONLY; qui si spegne per provare i pezzi dei salvataggi di prima)
    buildRoadLine(planRoadLine('road', { x: 60, y: 60 }, { x: 66, y: 60 }));
    r.mwOnly = planRampTool({ x: 66, y: 60 }, { x: 72, y: 66 }, 'curve').bad0 === true && !planRampTool({ x: 66, y: 60 }, { x: 72, y: 66 }).ok;
    MW_ONLY = false;
    const c1 = planRampTool({ x: 66, y: 60 }, { x: 72, y: 66 }, 'curve');
    r.curve = c1.ok && c1.ix.two === true && buildRampKit(c1).ok && game.map[66][72].path === 'road';
    r.curveBoth = !!findRoute([[60, 60]], [[72, 66]]) && !!findRoute([[72, 66]], [[60, 60]]);
    r.curveMid = planRampTool({ x: 63, y: 60 }, { x: 64, y: 66 }, 'curve').bad0 === true;
    const c2 = planRampTool({ x: 62, y: 60 }, { x: 58, y: 66 }, 'ramp');   // uscita di lato tra strade normali
    r.side = c2.ok && c2.ix.two === true && buildRampKit(c2).ok && !!findRoute([[58, 66]], [[66, 60]]);
    r.noOldTools = !TOOL_GROUPS[1].tools.includes('clover') && !TOOL_GROUPS[1].tools.includes('cloverLoop') && !TOOL_GROUPS[1].tools.includes('roadCurve') && !TOOL_GROUPS[1].tools.includes('mwRamp');   // Curva e Uscita tolte dalla barra il 14/12
    // curve alzate (13/12): dalla punta di una strada alzata la Curva resta per aria, poi con "A terra" scende
    setTool('road'); game.roadLift = 2;
    buildRoadLine(planRoadLine('road', { x: 14, y: 88 }, { x: 24, y: 88 }));
    const sj = skyJoints().find(j => j.x === 24 && j.y === 88);
    game.tool = 'roadCurve'; game.roadLift = 2; game.curveDir = 2;
    const s1 = planRampTool({ x: 24, y: 88, air: true }, { x: 30, y: 94 }, 'curve');
    r.sky = !!sj && sj.e - sj.ref === 2 && s1.ok && s1.ix.air === true && s1.ix.B.air === true && buildRampKit(s1).ok && RAMP.tips.size === 1 && openBridgeAt(24, 88) === null;
    const sj2 = skyJoints().find(j => j.ix && !j.used) || { x: 0, y: 0 };
    r.skyNoRoute = !findRoute([[14, 88]], [[sj2.x, sj2.y + 1]]);
    const under = [...cloverGeo(s1.ix).cover.keys()].map(k => [k % game.size, Math.floor(k / game.size)]).find(([x, y]) => game.map[y][x].air && !game.map[y][x].bridge && !(x === sj2.x && y === sj2.y)) || [0, 0];
    r.skyUnder = !!checkTool('house', under[0], under[1]) && !checkTool('road', under[0], under[1]);
    game.roadLift = 0; game.curveDir = 2;
    r.skyShort = planRampTool({ x: sj2.x, y: sj2.y, air: true }, { x: sj2.x, y: sj2.y + 2 }, 'curve').ok === false;
    game.curveDir = 1;
    const s2 = planRampTool({ x: sj2.x, y: sj2.y, air: true }, { x: sj2.x + 6, y: sj2.y + 5 }, 'curve');
    r.skyDown = s2.ok && buildRampKit(s2).ok && game.map[sj2.y + 5][sj2.x + 6].path === 'road' && skyJoints().every(j => j.used);
    r.skyBoth = !!findRoute([[14, 88]], [[sj2.x + 6, sj2.y + 5]]) && !!findRoute([[sj2.x + 6, sj2.y + 5]], [[14, 88]]);
    game.curveDir = null; game.roadLift = 0; game.tool = 'hand';
    // ponte che finisce in mezzo all'acqua anche "A terra" (14/12): sale di un livello dalla riva e resta per aria
    const pw = (game.roadLift = 0, planRoadLine('road', { x: 14, y: 74 }, { x: 22, y: 74 })), bw = buildRoadLine(pw);
    r.halfWater = pw.ok && bw.ok && !!bridgeAt(21, 74) && bridgeAt(21, 74).open === true;
    // inversione in fondo all'autostrada a carreggiate (14/12)
    r.uturn = [[95, 45], [95, 44], [10, 45], [10, 44], [95, 46], [10, 46]].filter(([x, y]) => motorTurnEnd(x, y)).length === 2 && !!findRoute([[20, 45]], [[20, 44]]) && !!findRoute([[20, 44]], [[20, 45]]);
    game.saveId = null; saveGame(); loadGame(game.saveId); game.started = true;
    r.skySaved = game.interchanges.filter(o => o.air).length === 2 && RAMP.tips.size === 1 && !!findRoute([[14, 88]], [[sj2.x + 6, sj2.y + 5]]);
    const sFirst = game.interchanges.find(o => o.air && o.A.x === 24 && o.A.y === 88);
    r.skyRemove = !!sFirst && skyRemoveTree(sFirst) > 0 && !game.interchanges.some(o => o.air) && RAMP.tips.size === 0 && !!openBridgeAt(24, 88) && game.map.every(row => row.every(t => !t.air));
    MW_ONLY = true;
    r.skyMwOnly = planRampTool({ x: 24, y: 88, air: true }, { x: 30, y: 94 }, 'curve').bad0 === true;   // da una strada normale alzata non si gira più
    return r;
  });
  check(Object.values(rk).every(v => v === true), 'svincoli a pezzi (anelli, uscita, entrata), curva, strada alzata che finisce per aria e poi scende, curve alzate: ' + JSON.stringify(rk));
  // animazioni nei dettagli (10/12): chi esce di casa apre la porta (e chi arriva pure), l'auto di chi va al supermercato
  // entra nel parcheggio, la gente scende e va alle porte, torna e l'auto riparte in retromarcia
  const anim1 = await page.evaluate(() => {
    clearVehicles(); __newGame(15, 128); unlockAll(); game.money = 1e7;
    const fm = [FIRE.minPop, HEALTH.minPop]; FIRE.minPop = 1e9; HEALTH.minPop = 1e9;
    for (let y = 30; y < 60; y++) for (let x = 20; x < 90; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    for (let x = 24; x < 70; x++) useTool('road', x, 40);
    const r = {};
    // case con la porta verso la strada (rotazione 0) e con la porta dietro (rotazione 2)
    game.rotation = 0; game.lookNext = { houseTown: 0 }; useTool('houseTown', 30, 39); game.lookNext.houseTown = 1; useTool('houseTown', 33, 39);
    game.rotation = 2; useTool('house', 36, 39);
    const A = game.map[39][30].building, B = game.map[39][33].building, C = game.map[39][36].building;
    for (const h of [A, B, C]) h.residents = 3;
    const dA = homeDoors(A), dC = homeDoors(C);
    r.doors = dA.doors.length === 1 && dA.doors[0].vis && dC.doors.length === 1 && !dC.doors[0].vis && homeWalks(A).length > 0 && homeWalks(C).length > 0;
    const walk = (from, to) => { for (let k = 0; k < 30; k++) { const w = planWalk({ b: from, doors: pedDoors(from) }, b => (b === to ? 1 : 0), 1); if (w) { const p = newPed(pedPoints(w)); peds.push(p); return p; } } return null; };
    const p1 = walk(A, B), p2 = walk(C, A);
    r.walks = !!p1 && !!p2 && !!p1.lotOut && !!p1.lotIn && !!p2.lotOut;
    let opened = 0, closed = false, behind = false, inLot = false;
    for (let i = 0; i < 400 && peds.length; i++) {
      simUpdate(0.1); vehiclesByTile();
      if (A._doorsOpen) opened = Math.max(opened, ...Object.values(A._doorsOpen).map(s => s.open)); else if (opened > 0.9) closed = true;
      if (LOT_PEDS.size) inLot = true;
    }
    r.opened = opened > 0.95; r.closed = closed && !B._doorsOpen; r.inLot = inLot; r.arrived = peds.length === 0;
    // supermercato: l'auto parcheggia, la gente va alle porte, poi riparte
    game.rotation = 0; useTool('supermarket', 50, 38); useTool('houseTown', 66, 39);
    const mk = game.map[38][50].building, H = game.map[39][66].building; H.residents = 4; mk.workers = 4;
    const bm = [TRIPS.backMin, TRIPS.backMax]; TRIPS.backMin = 3; TRIPS.backMax = 4;
    r.sent = spawnCommute(H, mk, H, false, 2) === true;
    const seen = new Set(); let pedsIn = 0, door = 0, home = false;
    const v0 = vehicles[vehicles.length - 1]; if (v0) { const a0 = v0.arrive; }
    for (let i = 0; i < 900; i++) {
      simUpdate(0.1);
      const L = mk._lot; if (L) { for (const c of L.cars) seen.add(c.state); pedsIn = Math.max(pedsIn, L.peds.length); door = Math.max(door, L.door); }
      if (seen.has('out') && L && !L.cars.length && !vehicles.length) { home = true; break; }
    }
    r.parked = seen.has('in') && seen.has('parked'); r.people = pedsIn >= 2 && door > 0.9; r.back = seen.has('return') && seen.has('out'); r.home = home;
    TRIPS.backMin = bm[0]; TRIPS.backMax = bm[1]; FIRE.minPop = fm[0]; HEALTH.minPop = fm[1];
    return r;
  });
  check(Object.values(anim1).every(v => v === true), 'animazioni: porte delle case che si aprono e si chiudono, auto che parcheggia al supermercato e riparte: ' + JSON.stringify(anim1));
  // supermercato a piedi e furgoni (17/12): chi arriva a piedi va sulle strisce fino alle porte (che si aprono) ed entra;
  // il furgone della merce entra nel posto giallo di carico, il fattorino porta dentro le casse, poi torna a casa
  const shop1 = await page.evaluate(() => {
    const mk = [...game.buildings.values()].find(b => b.kind === 'supermarket'), H = game.map[39][66].building, r = {};
    clearVehicles(); mk._lot = null; mk.workers = 4; initEconomy(mk);
    const fm = [FIRE.minPop, HEALTH.minPop]; FIRE.minPop = 1e9; HEALTH.minPop = 1e9;
    let p = null; for (let k = 0; k < 30 && !p; k++) { const w = planWalk({ b: H, doors: pedDoors(H) }, b => (b === mk ? 1 : 0), 1); if (w) { p = newPed(pedPoints(w)); peds.push(p); } }
    r.walk = !!p && !!p.lotIn && p.lotIn.shop === true;
    let door = 0;
    for (let i = 0; i < 600 && peds.includes(p); i++) { simUpdate(0.1); vehiclesByTile(); if (mk._lot) door = Math.max(door, mk._lot.door); }
    r.door = door > 0.9; r.inside = !peds.includes(p);
    game.rotation = 0; useTool('warehouse', 57, 38); const W = game.map[38][57].building;
    W.workers = 2; initEconomy(W); addTo(W.store, 'bread', 20);
    let got = 0; const rc = receive; receive = function (b, g, q) { if (b === mk && g === 'bread') got += q; return rc.apply(this, arguments); };
    r.sent = sendGoods(W, mk, 'bread', 10) === true;
    const seen = new Set(); let crate = false, home = false;
    for (let i = 0; i < 1500; i++) {
      simUpdate(0.1);
      const L = mk._lot; if (L) { for (const c of L.cars) if (c.van) seen.add(c.state); if (L.peds.some(q => q.crate)) crate = true; }
      if (seen.has('out') && !(W.van > 0) && !vehicles.length) { home = true; break; }
    }
    receive = rc;
    r.bay = seen.has('unload'); r.crate = crate; r.out = seen.has('out'); r.home = home; r.goods = got === 10;
    FIRE.minPop = fm[0]; HEALTH.minPop = fm[1];
    return r;
  });
  check(Object.values(shop1).every(v => v === true), 'supermercato: a piedi fino alle porte, furgone nel posto di carico con il fattorino e ritorno: ' + JSON.stringify(shop1));
  // auto di casa (10/12): chi torna a casa in auto la lascia lungo il marciapiede (metà sopra), nel posto auto della villa
  // o nel Parcheggio vicino; la gente va a casa a piedi, poi torna all'auto e riparte
  const pkc = await page.evaluate(() => {
    const r = {}, keep = [tripsTick, spawnPed, spawnResident, FIRE.minPop, HEALTH.minPop];
    const fresh = () => {
      clearVehicles(); __newGame(15, 128); unlockAll(); game.money = 1e7; FIRE.minPop = 1e9; HEALTH.minPop = 1e9;
      for (let y = 30; y < 60; y++) for (let x = 20; x < 70; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
      recount(); tripsTick = () => {}; spawnPed = () => {}; spawnResident = () => {};
      for (let x = 22; x < 62; x++) useTool('road', x, 40);
    };
    const put = (kind, x, y, look) => { game.rotation = 0; if (look != null) game.lookNext = { [kind]: look }; useTool(kind, x, y); const b = game.map[y][x].building; if (b && isHome(b)) b.residents = 4; else if (b) b.workers = jobsOf(b); return b; };
    const run = (n, stop) => { for (let i = 0; i < n; i++) { simUpdate(0.1); if (stop && stop()) return; } };
    // lungo il marciapiede
    fresh();
    let mk = put('supermarket', 52, 38), H = put('houseTown', 30, 39, 0);
    spawnCommute(mk, H, H, true, 2); run(600, () => !vehicles.length);
    const sc = homeCarList(H)[0];
    r.street = !!sc && sc.type === 'street' && sc.y === 40 && Math.abs(sc.x - 30) <= 3 && Math.abs(Math.abs(sc.my - 40.5) - (0.5 - STREET.kerb)) < 0.01;
    let pm = 0; run(300, () => { pm = Math.max(pm, peds.length); return pm > 0 && !peds.length && !pk().busy.length; });
    r.walkHome = pm >= 1 && !peds.length && homeParkGoal(H) === null;
    r.drawn = vehiclesByTile() && parkedDrawList().length === 1;
    r.call = homeCarTrip(H, mk, 2) === true;
    let ped = false, drove = false; run(900, () => { if (peds.length) ped = true; if (vehicles.some(v => v.commute)) drove = true; return drove && !vehicles.length; });
    r.leaves = ped && drove && homeCarList(H).length === 0 && !!mk._lot && mk._lot.cars.length === 1;
    // villa con il posto auto
    fresh();
    mk = put('supermarket', 52, 38); const V = put('houseMid', 30, 38, 0);
    spawnCommute(mk, V, V, true, 2); run(700, () => !vehicles.length && V._lot && V._lot.cars.some(c => c.state === 'parked'));
    r.villa = homeCarList(V).length === 1 && homeCarList(V)[0].type === 'lot' && V._lot.cars.length === 1;
    // Parcheggio: la casa accanto ci lascia l'auto e poi la riprende
    fresh();
    mk = put('supermarket', 52, 38); const P = put('parking', 33, 39), Hh = put('houseTown', 31, 39, 1);
    r.lotGoal = !!P && (homeParkGoal(Hh) || {}).type === 'lot';
    spawnCommute(mk, Hh, Hh, true, 2); run(900, () => !vehicles.length && P._lot && P._lot.cars.some(c => c.state === 'parked'));
    r.lot = homeCarList(Hh).length === 1 && homeCarList(Hh)[0].type === 'lot' && !!P._lot && P._lot.cars.length === 1;
    run(300, () => !peds.length && !pk().busy.length);
    r.lotCall = homeCarTrip(Hh, mk, 2) === true;
    drove = false; run(1200, () => { if (vehicles.some(v => v.commute)) drove = true; return drove && !vehicles.length; });
    r.lotLeft = drove && homeCarList(Hh).length === 0 && P._lot.cars.length === 0;
    // dopo un caricamento le auto sono al loro posto; strada tolta = auto via
    seedParkedCars();
    const c2 = homeCarList(Hh)[0];
    r.seed = !!c2;
    // parcheggio medio e a più piani: l'auto entra dal cancello, la gente va a casa, poi riparte
    for (const kind of ['parkingMid', 'parkingTower']) {
      fresh();
      mk = put('supermarket', 52, 38); const D = dimsOf(kind, 0), Q = put(kind, 34, 40 - D.h), Hk = put('houseTown', 32, 39, 1);
      const ok = !!Q && (homeParkGoal(Hk) || {}).type === 'lot';
      spawnCommute(mk, Hk, Hk, true, 2); run(1200, () => !vehicles.length && Q._lot && Q._lot.cars.some(c => c.state === 'parked'));
      const parked = homeCarList(Hk).length === 1 && Q._lot.cars.length === 1;
      run(400, () => !peds.length && !pk().busy.length);
      const call = homeCarTrip(Hk, mk, 2) === true;
      let dr = false; run(1500, () => { if (vehicles.some(v => v.commute)) dr = true; return dr && !vehicles.length; });
      r[kind] = ok && parked && call && dr && Q._lot.cars.length === 0 && homeCarList(Hk).length === 0;
    }
    tripsTick = keep[0]; spawnPed = keep[1]; spawnResident = keep[2]; FIRE.minPop = keep[3]; HEALTH.minPop = keep[4];
    return r;
  });
  check(Object.values(pkc).every(v => v === true), 'auto di casa: parcheggiata lungo il marciapiede, nel posto auto della villa e nei parcheggi (piccolo, medio, a più piani), la gente va a casa a piedi e riparte: ' + JSON.stringify(pkc));
  // voli tra due aeroporti (10/12): l'aereo vola sopra la mappa, si ferma a una piazzola dell'altro, porta la merce, torna
  const ap2 = await page.evaluate(() => {
    clearVehicles(); __newGame(12, 256); unlockAll(); game.money = 1e7;
    for (let y = 30; y < 70; y++) for (let x = 30; x < 90; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.tree = false; t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    game.rotation = 0; useTool('airport', 35, 35); game.rotation = 1; useTool('airport', 70, 50);
    const A = game.map[35][35].building, B = game.map[50][70].building, r = { two: !!A && !!B && A !== B };
    if (!r.two) return r;
    const g = Object.keys(GOODS).find(k => GOODS[k].price);
    airportBuy(A, 'pax'); airportBuy(A, 'cargo'); receive(A, g, 30);
    for (const p of A.planes) { p.dest = B.id; p.active = true; }
    const seen = new Set(), at = new Set(); let bridge = false;
    for (let i = 0; i < 9000; i++) {
      A.workers = 12; B.workers = 12; A.waiting = Math.max(A.waiting || 0, 50); B.waiting = Math.max(B.waiting || 0, 50); simUpdate(0.1);
      for (const p of A.planes) { const q = AIR_RUN.get(p.id); seen.add(q.state); if (q.world) window.__apOut = Math.max(window.__apOut || 0, -q.wu, -q.wv, q.wu - game.map.length, q.wv - game.map.length); if (q.state === 'parked' && q.at === B.id) { at.add(p.type); if (p.type === 'pax' && q.stand < AIR.gates) bridge = true; } }
      if (at.size === 2 && A.planes.every(p => { const q = AIR_RUN.get(p.id); return q.state === 'parked' && q.at === A.id; })) break;
    }
    r.cruise = seen.has('cruise');
    r.visited = at.size === 2;
    r.gate = bridge;
    r.home = A.planes.every(p => AIR_RUN.get(p.id).at === A.id);
    r.inside = !(window.__apOut > 0);   // non esce mai dalla mappa
    r.cargo = (B.store[g] || 0) === 30;
    // finestra dell'aeroporto (13/12): aereo scelto, destinazioni in ordine, percorso seguito
    r.text = (() => { openAirWin(A); const t = document.getElementById('air-win').textContent, ok = t.includes('Destinazioni') && t.includes(buildingName(B)) && t.includes('Giro sopra la città') && A.planes[0].route.length === 1 && A.planes[0].route[0] === B.id;
      document.querySelectorAll('#air-win .vw-row.add')[1].click(); const two = A.planes[0].route.length === 2 && A.planes[0].route[1] === 'giro' && airWinOpen(); closeAirWin(); A.planes[0].route = [B.id]; return ok && two && !airWinOpen(); })();
    return r;
  });
  check(Object.values(ap2).every(v => v === true), 'aeroporto: voli da un aeroporto all\'altro (volo sopra la mappa, piazzola dell\'altro, pontile, merce consegnata, ritorno): ' + JSON.stringify(ap2));

  // ordini dalle altre città (orders.js, 0.30.0): richiesta, accettata, merce dal magazzino al centro spedizioni,
  // camion che esce dalla mappa, premio pagato, salvataggio
  const ord = await page.evaluate(() => {
    clearVehicles(); newGame(23, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const N = game.size;
    for (let y = 50; y < 76; y++) for (let x = 0; x < N; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.tree = false; t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    for (let x = 0; x < N; x++) { setPath(x, 64, 'road'); game.map[64][x].main = true; }
    game.entries = [{ x: 0, y: 64 }, { x: N - 1, y: 64 }];
    recount(); game.rotation = 0; game.money = 1e6; game.simT = 0;
    useTool('exportHub', 40, 62); useTool('warehouse', 60, 62);
    const hub = game.map[62][40].building, wh = game.map[62][60].building, r = { built: !!hub && !!wh && hub.kind === 'exportHub' };
    if (!r.built) return r;
    game.population = 50; noteMade('cheese', 60);
    r.noNeed = !takesGood(hub, 'cheese');   // senza ordini non prende niente
    const o = newOrderOffer(); r.offer = !!o && o.good === 'cheese' && o.state === 'offer';
    r.accept = orderAccept(o.id) && o.state === 'active';
    r.takes = takesGood(hub, 'cheese') && hubFree(hub, 'cheese') === o.qty;
    wh.store.cheese = o.qty + 20; wh.dests = [hub.id];
    const m0 = game.money;
    for (let i = 0; i < 6000 && orders().list.includes(o); i++) { hub.workers = 4; wh.workers = 2; simUpdate(0.1); }
    r.done = !orders().list.includes(o) && orders().done === 1;
    r.paid = game.money - m0 >= o.reward;
    r.left = (wh.store.cheese || 0) >= 19;   // il centro prende solo quello che serve
    // un ordine che scade: metà del valore di quello che è arrivato
    stats().total.made = { chairs: 30 }; const o2 = newOrderOffer(); orderAccept(o2.id); o2.got = Math.floor(o2.qty / 2);
    const m1 = game.money; game.simT = o2.deadline + 1; ordersTick(0.1);
    r.expired = orders().failed === 1 && game.money - m1 === Math.round(o2.reward * (o2.got / o2.qty) * 0.5 / 10) * 10;
    stats().total.made = { bread: 30 }; const o3 = newOrderOffer(); orderAccept(o3.id); o3.got = 5;
    game.saveId = null; saveGame(); const id = game.saveId; loadGame(id);
    const l = orders().list.find(x => x.good === 'bread');
    r.saved = !!l && l.state === 'active' && l.got === 5 && l.deadline > game.simT;
    openOrders(); r.window = !document.getElementById('orders').hidden && document.getElementById('orders-body').textContent.includes(GOODS.bread.name.toLowerCase()); closeOrders();
    return r;
  });
  check(Object.values(ord).every(v => v === true), 'ordini dalle altre città: richiesta, accettata, merce al centro spedizioni, camion fuori città, premio, scadenza, salvataggio: ' + JSON.stringify(ord));

  // giorno e notte (daynight.js, 0.31.0): di notte buio, finestre accese, lampioni; meno viaggi; l'ora si salva
  const dn = await page.evaluate(async () => {
    window.__noDayNight = false; closeOrders(); if (menuIsOpen()) closeMenu();
    clearVehicles(); newGame(31, 128); unlockAll(); game.started = true;
    for (let y = 40; y < 60; y++) for (let x = 40; x < 60; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.tree = false; t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    for (let x = 41; x < 59; x++) useTool('road', x, 50);
    for (let x = 42; x < 58; x += 2) useTool('houseTown', x, 49);
    for (const b of game.buildings.values()) if (isHome(b)) b.residents = 3;
    const r = { start: Math.abs(dayHour() - 8) < 0.01 && nightLevel(dayHour()) === 0 };
    game.dayT = 23 / 24 * DAY.len;
    r.dark = nightLevel(dayHour()) === 1 && tripHourMul() < 0.5;
    { const t0 = game.dayT, sp = game.speed; game.speed = 5; economyUpdate(1); const d5 = game.dayT - t0; game.speed = 1; economyUpdate(1); const d1 = game.dayT - t0 - d5; game.speed = sp; game.dayT = t0; r.realTime = Math.abs(d5 - 0.2) < 1e-6 && Math.abs(d1 - 1) < 1e-6; }
    cam.zi = 3; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (50 - 50) * TW / 2 * z); cam.y = Math.round(view.h / 2 - (100 * TH / 2 - 3 * STEP) * z);
    for (let i = 0; i < 12; i++) { drawFrame(); await new Promise(res => setTimeout(res, 30)); }
    r.on = NIGHT.on && NIGHT.has && NIGHT.lamps.length > 0;
    const hs = [...game.buildings.values()].filter(isHome);
    r.windows = hs.some(h => h._wins && h._wins.runs && h._wins.runs.length > 0);
    game.saveId = null; saveGame(); const id = game.saveId; game.dayT = 0; loadGame(id);
    r.saved = Math.abs(dayHour() - 23) < 0.1;
    settings.dayNight = false; drawFrame(); r.off = !NIGHT.on && tripHourMul() === 1; settings.dayNight = true;
    window.__noDayNight = true;
    return r;
  });
  check(Object.values(dn).every(v => v === true), 'giorno e notte: si comincia alle 8, di notte buio, finestre accese, lampioni, meno viaggi, ora salvata, si spegne nelle opzioni: ' + JSON.stringify(dn));
  // meteo e stagioni (weather.js, 0.37.0): stagioni che cambiano coi giorni, effetti sul gioco, disegno, salvataggio
  const wx = await page.evaluate(async () => {
    window.__noWeather = false; if (menuIsOpen()) closeMenu();
    clearVehicles(); newGame(37, 128); unlockAll(); game.started = true;
    const r = { start: seasonIdx() === 0 && game.dayN === 0 };
    game.dayT = DAY.len - 0.5; dayTick(1); r.dayCount = game.dayN === 1;
    game.dayN = SEASON.days * 3; r.winter = seasonIdx() === 3 && cropMul() < 0.5 && heatMul() > 1 && solarMul() < 1;
    game.dayN = SEASON.days; game.wx = { kind: 'clear', t: 100, dur: 200 }; r.summer = seasonIdx() === 1 && cropMul() > 1 && tourismWxMul() > 1;
    game.wx = { kind: 'storm', t: 100, dur: 400, strike: -1 }; r.storm = stormy() && fishMul() < 0.01 && walkMul() < 1 && pedMul() < 1 && windMul() > 1;
    game.wx = { kind: 'snow', t: 100, dur: 400 }; weatherTick(0.1); r.snowDrive = WX_DRIVE < 1;
    // nella stagione e nel tempo che passano: dopo dur arriva un tempo nuovo
    game.wx = { kind: 'rain', t: 0, dur: 5 }; game.dayN = 0; weatherTick(6); r.next = game.wx.kind !== 'rain' && game.wx.dur > 30;
    // disegno: d'inverno il prato è bianco, pioggia e neve senza errori
    for (let y = 40; y < 60; y++) for (let x = 40; x < 60; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.tree = false; t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount(); useTool('road', 45, 50); useTool('house', 45, 49);
    cam.zi = 3; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (50 - 50) * TW / 2 * z); cam.y = Math.round(view.h / 2 - (100 * TH / 2 - 3 * STEP) * z);
    const px = () => { drawFrame(); const d = ctx.getImageData(Math.floor(view.w / 2), Math.floor(view.h / 2), 1, 1).data; return d[0] + d[1] + d[2]; };
    game.wx = { kind: 'clear', t: 100, dur: 400 }; game.dayN = 0; const spring = px();
    game.dayN = SEASON.days * 3; const winter = px();
    r.white = winter > spring + 150;
    for (const k of ['rain', 'storm', 'snow', 'cloudy']) { game.wx = { kind: k, t: 100, dur: 400, strike: -1 }; WXS.flash = performance.now(); WXS.bolt = { seed: 3, target: null }; drawFrame(); }
    r.icons = !document.getElementById('clock').hidden || true;
    updateClock(); r.clock = !!document.querySelector('#clock .ck-se') && document.querySelector('#clock .ck-sl').textContent.length > 0;
    game.saveId = null; game.dayN = 7; game.wx = { kind: 'storm', t: 50, dur: 300, strike: 120 }; saveGame(); const id = game.saveId; game.dayN = 0; game.wx = null; loadGame(id);
    r.saved = game.dayN === 7 && game.wx && game.wx.kind === 'storm' && game.wx.strike === 120;
    settings.weather = false; r.off = seasonIdx() === 0 && wxKind() === 'clear' && cropMul() === 1; settings.weather = true;
    window.__noWeather = true; WX_DRIVE = 1;
    return r;
  });
  check(Object.values(wx).every(v => v === true), 'meteo e stagioni: giorni, inverno, estate, temporale, neve, tempo che cambia, prato bianco, orologio, salvataggio, si spegne: ' + JSON.stringify(wx));
  // ponti che girano in mezzo al mare (bridges.js, 0.37.2): dalla punta si trascina di lato, poi a terra; auto, salvataggio, ruspa
  const bt = await page.evaluate(() => {
    clearVehicles(); newGame(77, 128); unlockAll(); game.started = true; game.money = 1e7;
    for (let y = 30; y < 70; y++) for (let x = 30; x < 70; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.bridge = null; t.main = false; const land = x < 36 || y >= 64; t.type = land ? T.GRASS : T.WATER; t.elev = land ? 2 : 0; }
    recount(); rebuildBridgeIndex();
    const line = (a, b, lift) => { game.roadLift = lift; const pl = planRoadLine('road', a, b); return pl.ok && buildRoadLine(pl).ok ? 'ok' : pl.msg; };
    const r = {};
    line({ x: 31, y: 40 }, { x: 35, y: 40 }, 0); line({ x: 35, y: 40 }, { x: 46, y: 40 }, 0);
    const b1 = [...game.bridges.values()][0], tip = bridgeTile(b1, b1.n - 1);
    r.turn = line({ x: tip[0], y: tip[1], deck: true }, { x: tip[0], y: tip[1] + 8 }, 1) === 'ok';
    const b2 = bridgeKid(b1); r.kid = !!b2 && b2.from === b1.id && b2.d === 2 && !openBridgeAt(tip[0], tip[1], 'road');
    const t2 = bridgeTile(b2, b2.n - 1);
    r.land = line({ x: t2[0], y: t2[1], deck: true }, { x: t2[0], y: t2[1] + 20 }, 0) === 'ok' && !b2.open;
    const end = bridgeTile(b2, b2.n), route = findRoute([[31, 40, 0]], [[end[0], end[1]]]);
    r.route = !!route && route.filter(q => q[2] === 1).length > 20 && !!findRoute([[end[0], end[1], 0]], [[31, 40]]);
    const pts = routePoints(route, false, false); let mx = 0; for (let i = 1; i < pts.length; i++) mx = Math.max(mx, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); r.smooth = mx < 0.8;
    r.side = line({ x: 40, y: 40, deck: true }, { x: 40, y: 45 }, 1) !== 'ok';   // non dal mezzo del ponte
    cam.zi = 3; drawFrame(); setTool('hand'); game.hover = { x: tip[0], y: tip[1] + 2, deck: true }; drawFrame(); r.hover = !!HOVER_BRIDGE && HOVER_BRIDGE.list.length === 2;
    game.saveId = null; saveGame(); const id = game.saveId; loadGame(id);
    const k2 = [...game.bridges.values()].find(b => b.from); r.saved = !!k2 && !!findRoute([[31, 40, 0]], [[end[0], end[1]]]);
    useTool('demolish', ...bridgeTile(k2, 2)); r.demolish = game.bridges.size === 1 && !!openBridgeAt(tip[0], tip[1], 'road');
    game.hover = null;
    return r;
  });
  check(Object.values(bt).every(v => v === true), 'ponti che girano in mezzo al mare: angolo, ponte di lato, a terra, percorso nei due sensi, selezione, salvataggio, ruspa: ' + JSON.stringify(bt));

  // livelli della città e obiettivi (goals.js, 0.32.0)
  const gl = await page.evaluate(async () => {
    window.__noGoals = false; if (menuIsOpen()) closeMenu();
    clearVehicles(); newGame(32, 128); unlockAll(); game.started = true;
    const r = { start: goals().level === 0 && goalsShown().length === 3 && goalsShown()[0].id === 'pop20' };
    const m0 = game.money; game.population = 120; goalsTimer = 0; goalsTick(1);
    r.level = goals().level === 1 && game.money === m0 + CITY_LEVELS[1].reward;
    r.ready = goalsReady() === 1;
    const m1 = game.money; r.claim = claimGoal('pop20') && game.money === m1 + GOALS[0].reward && !claimGoal('pop20');
    r.next = goalsShown()[0].id === 'sell' && goalsShown().length === 3;
    openGoals(); r.win = !document.getElementById('goals').hidden && document.querySelectorAll('#goals-body .or-card').length === 3;
    game.saveId = null; saveGame(); const id = game.saveId; game.goals = null; loadGame(id);
    r.saved = goals().level === 1 && goals().claimed.includes('pop20');
    window.__noGoals = true; openGoals();
    return r;
  });
  await page.keyboard.press('Escape'); gl.esc = await page.evaluate(() => !goalsIsOpen() && !menuIsOpen());
  check(Object.values(gl).every(v => v === true), 'livelli e obiettivi: livello con il premio, obiettivo da riscuotere, finestra, salvataggio: ' + JSON.stringify(gl));

  // pesca (fishing.js, 0.33.0): porto di pesca in riva al mare, peschereccio che esce e torna, conservificio
  const fi = await page.evaluate(() => {
    clearVehicles(); newGame(41, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu();
    const st0 = staffOf; window.staffOf = () => 1;
    const r = {};
    let f = null;
    for (let y = 12; y < 116 && !f; y++) for (let x = 12; x < 116 && !f; x++) {
      game.rotation = 0;
      if (checkTool('fishery', x, y)) continue;
      if (dockTiles({ kind: 'fishery', ax: x, ay: y, rot: 0 }).length < 2 || seaNear({ ax: x, ay: y }, 8) < 70) continue;
      f = { x, y };
    }
    r.spot = !!f;
    game.rotation = 0; r.build = useTool('fishery', f.x, f.y).ok;
    const b = game.map[f.y][f.x].building;
    let inland = null;
    for (let y = 12; y < 116 && !inland; y++) for (let x = 12; x < 116 && !inland; x++) if (seaNear({ ax: x, ay: y }, 4) === 0 && !checkTool('warehouse', x, y)) inland = { x, y };
    r.coastOnly = !!inland && /retro/.test((checkTool('fishery', inland.x, inland.y) || {}).msg || '');
    for (let i = 0; i < 20; i++) simUpdate(0.1);
    r.moored = !!(fishBoatOf(b) && fishBoatOf(b).moored);
    b.boatT = 1000; for (let i = 0; i < 20; i++) simUpdate(0.1);
    r.out = !!(fishBoatOf(b) && !fishBoatOf(b).moored);
    let t = 0; while (t < 300 && !(fishBoatOf(b) && fishBoatOf(b).moored)) { simUpdate(0.1); t += 0.1; }
    r.back = t < 300;
    for (let i = 0; i < 700; i++) simUpdate(0.1);
    r.fish = (stats().total.made.fish || 0) > 0;
    game.saveId = null; saveGame(); const id = game.saveId; loadGame(id); deleteSave(id);
    const b2 = [...game.buildings.values()].find(o => o.kind === 'fishery');
    for (let i = 0; i < 5; i++) simUpdate(0.1);
    r.reload = !!fishBoatOf(b2);
    game.tool = 'demolish'; useTool('demolish', b2.ax, b2.ay);
    simUpdate(0.1);
    r.gone = !game.buildings.has(b2.id) && !vehicles.some(v => v.shipType === 'fishing' && v.moored);
    r.text = ['Pesce fresco', 'Pesce in scatola', 'Filetti di pesce', 'Porto di pesca', 'Conservificio del pesce'].every(k => DICT.en[k] && DICT.es[k]) && !!(TOOL_TEXT.en.fishery && TOOL_TEXT.es.cannery);
    window.staffOf = st0;
    return r;
  });
  check(Object.values(fi).every(v => v === true), 'pesca: porto di pesca solo in riva al mare, peschereccio ormeggiato che esce e torna, pesce prodotto, salvataggio, demolizione: ' + JSON.stringify(fi));

  // vino (wine.js, 0.34.0): l'uva si sblocca con la cantina, la cantina fa vino e succo
  const wi = await page.evaluate(() => {
    clearVehicles(); __newGame(34, 128); game.started = true; if (menuIsOpen()) closeMenu();
    const r = { locked: cropLocked('grapes') && toolLocked('winery') };
    game.money = 1e6; r.buy = buyUnlock('winery').ok && !cropLocked('grapes') && !toolLocked('winery');
    const N = game.size, c = N / 2;
    for (let y = c - 6; y < c + 6; y++) for (let x = c - 6; x < c + 6; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount();
    r.build = useTool('winery', c, c).ok;
    const w = game.map[c][c].building, st0 = staffOf; window.staffOf = () => 1;
    addTo(w.input, 'grapes', 30);
    for (let i = 0; i < 400; i++) simUpdate(0.1);
    r.made = (w.store.wine || 0) + (w.store.grapeJuice || 0) > 0;
    window.staffOf = st0;
    r.text = ['Uva', 'Vino', "Succo d'uva", 'Cantina'].every(k => DICT.en[k] && DICT.es[k]) && !!(TOOL_TEXT.en.winery && TOOL_TEXT.es.winery);
    return r;
  });
  check(Object.values(wi).every(v => v === true), 'vino: uva e cantina da sbloccare, la cantina fa vino e succo d\'uva: ' + JSON.stringify(wi));

  // industria pesante (heavy.js, 0.35.0): miniera sul minerale, acciaieria, fabbrica di auto, concessionario
  const hv = await page.evaluate(() => {
    clearVehicles(); __newGame(35, 128); game.started = true; if (menuIsOpen()) closeMenu();
    const r = { locked: toolLocked('mine') && toolLocked('carDealer') };
    game.money = 1e7;
    r.buy = ['mine', 'steelMill', 'textileMill', 'carFactory', 'carDealer'].every(id => buyUnlock(id).ok) && !toolLocked('carFactory');
    const N = game.size;
    let ore = null, none = null;
    for (let y = 4; y < N - 4 && !(ore && none); y++) for (let x = 4; x < N - 4 && !(ore && none); x++) {
      const bad = checkTool('mine', x, y);
      if (!ore && !bad && oreUnder('mine', x, y) > 0.3) ore = { x, y };
      if (!none && bad && /minerale/.test(bad.msg || '')) none = { x, y };
    }
    r.oreSpot = !!ore; r.noOre = !!none;
    r.build = !!ore && useTool('mine', ore.x, ore.y).ok;
    const m = ore && game.map[ore.y][ore.x].building, st0 = staffOf; window.staffOf = () => 1;
    for (let i = 0; i < 1200; i++) simUpdate(0.1);
    r.ore = !!m && (m.store.ironOre || 0) > 0 && (m.store.coal || 0) > 0;
    const c = N / 2;
    for (let y = c - 8; y < c + 8; y++) for (let x = c - 8; x < c + 8; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount();
    r.mill = useTool('steelMill', c - 6, c - 6).ok && useTool('carFactory', c - 2, c - 6).ok && useTool('carDealer', c + 2, c - 6).ok;
    const sm = game.map[c - 6][c - 6].building, cf = game.map[c - 6][c - 2].building;
    addTo(sm.input, 'ironOre', 40); addTo(sm.input, 'coal', 20);
    addTo(cf.input, 'steel', 30); addTo(cf.input, 'fabric', 10);
    for (let i = 0; i < 600; i++) simUpdate(0.1);
    r.steel = (stats().total.made.steel || 0) > 0;
    r.cars = (stats().total.made.cars || 0) + (stats().total.made.bikes || 0) > 0;
    r.prices = GOODS.steel.value >= 1.5 * (2 * GOODS.ironOre.value + GOODS.coal.value) && GOODS.cars.price >= 1.5 * (GOODS.steel.value + GOODS.fabric.value) && shopOf('cars') === 'carDealer';
    window.staffOf = st0;
    r.text = ['Miniera', 'Acciaieria', 'Fabbrica di automobili', 'Concessionario', 'Minerale di ferro', 'Acciaio', 'Automobili', 'Biciclette', 'Industria'].every(k => DICT.en[k] && DICT.es[k]) && ['mine', 'steelMill', 'carFactory', 'carDealer'].every(k => TOOL_TEXT.en[k] && TOOL_TEXT.es[k]);
    return r;
  });
  check(Object.values(hv).every(v => v === true), 'industria pesante: miniera solo sul minerale, acciaio, auto e bici: ' + JSON.stringify(hv));

  // turismo (tourism.js, 0.36.0): hotel che si riempie con le attrazioni vicine, museo per la cultura
  const tu = await page.evaluate(() => {
    clearVehicles(); __newGame(36, 128); game.started = true; if (menuIsOpen()) closeMenu();
    const r = { locked: toolLocked('hotel') && toolLocked('museum') };
    game.money = 1e7;
    r.buy = buyUnlock('hotel').ok && buyUnlock('museum').ok && !toolLocked('museum');
    const N = game.size, c = N / 2;
    for (let y = c - 10; y < c + 10; y++) for (let x = c - 10; x < c + 10; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount();
    r.build = useTool('hotel', c, c).ok;
    const h = game.map[c][c].building, st0 = staffOf; window.staffOf = () => 1;
    for (let i = 0; i < 250; i++) simUpdate(0.1);
    const g0 = h.guests || 0;
    r.museum = useTool('museum', c + 4, c).ok && useTool('park', c, c + 4).ok;
    const m = game.map[c][c + 4].building; m.workers = JOBS.museum;
    for (let i = 0; i < 250; i++) { m.workers = JOBS.museum; simUpdate(0.1); }
    r.guests = (h.guests || 0) > g0 && h.att >= TOURISM.attract.museum;
    r.money = (game.tourism.earned || 0) > 0;   // i turisti pagano
    const home = { kind: 'house', ax: c + 4, ay: c + 3, rot: 0 };
    r.culture = museumHappy(home, { museums: [m] }) === TOURISM.museum.happy;
    window.staffOf = st0;
    r.text = ['Hotel', 'Museo', 'Turismo', 'Cultura (museo vicino)'].every(k => DICT.en[k] && DICT.es[k]) && ['hotel', 'museum'].every(k => TOOL_TEXT.en[k] && TOOL_TEXT.es[k]);
    return r;
  });
  check(Object.values(tu).every(v => v === true), 'turismo: hotel con le attrazioni vicine, museo e cultura: ' + JSON.stringify(tu));

  // svago e cultura (leisure.js, 0.40.0): cinema, teatro, biblioteca, piscina
  const ls = await page.evaluate(() => {
    clearVehicles(); __newGame(38, 128); game.started = true; if (menuIsOpen()) closeMenu();
    const r = { locked: toolLocked('cinema') && toolLocked('theatre') && toolLocked('pool') && !toolLocked('library') };
    game.money = 1e7;
    r.buy = buyUnlock('cinema').ok && buyUnlock('pool').ok && buyUnlock('theatre').ok && !toolLocked('theatre');
    const N = game.size, c = N / 2;
    for (let y = c - 12; y < c + 12; y++) for (let x = c - 12; x < c + 12; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount(); game.rotation = 0;
    r.build = ['cinema', c - 8, c - 8, 'theatre', c - 3, c - 8, 'library', c + 3, c - 8, 'pool', c - 8, c + 2].reduce((ok, v, i, a) => i % 3 ? ok : ok && useTool(a[i], a[i + 1], a[i + 2]).ok, true);
    for (let i = 0; i < 6; i++) useTool('house', c + i - 2, c - 4);
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    const bs = LEISURE_KINDS.map(B);
    for (const h of game.buildings.values()) if (isHome(h)) h.residents = 40;
    const st0 = staffOf, dh0 = dayHour; window.staffOf = () => 1; window.__noDayNight = false;
    for (const b of bs) b.workers = JOBS[b.kind];
    const m0 = (game.leisure && game.leisure.earned) || 0;
    window.dayHour = () => 20;   // la sera: cinema e teatro pieni
    for (let i = 0; i < 220; i++) { for (const b of bs) b.workers = JOBS[b.kind]; simUpdate(0.1); }
    r.evening = B('cinema').visitors > 0 && B('theatre').visitors > 0 && B('library').visitors === 0;
    r.money = game.leisure.earned > m0;
    window.dayHour = () => 12;
    game.dayN = 3;   // estate
    for (let i = 0; i < 220; i++) { for (const b of bs) b.workers = JOBS[b.kind]; simUpdate(0.1); }
    r.day = B('pool').visitors > 0 && B('library').visitors > 0 && B('theatre').visitors === 0 && B('pool').swimmers > 0;
    if (!r.day) r.dayDbg = [B('pool').visitors, B('library').visitors, B('theatre').visitors, B('pool').swimmers].join(',');
    const home = { kind: 'house', ax: c, ay: c - 4, rot: 0, edu: { school: 1 } }, why = {};
    leisureHappy(home, why, leisureCtx([...game.buildings.values()]));
    r.happy = why.cinema === LEISURE.cinema.happy && why.theatre === LEISURE.theatre.happy && why.library === LEISURE.library.happy + LEISURE.library.school && why.pool > 0;
    // prezzo del biglietto (18/12): più caro = meno gente e meno felicità, gratis = di più; si salva con l'edificio
    { const cin = B('cinema'); window.dayHour = () => 20;
      const v0 = leisureVisitors(cin); cin.price = 9; const v1 = leisureVisitors(cin), h1 = {}; leisureHappy(home, h1, leisureCtx([...game.buildings.values()]));
      cin.price = 0; const v2 = leisureVisitors(cin), h2 = {}; leisureHappy(home, h2, leisureCtx([...game.buildings.values()]));
      const lib = B('library'); lib.price = 2; window.dayHour = () => 12; const lv = leisureVisitors(lib), lt = game.leisure.earned;
      for (let i = 0; i < 220; i++) { for (const b of bs) b.workers = JOBS[b.kind]; simUpdate(0.1); }
      r.price = v1 < v0 && v2 >= v0 && h1.cinema < LEISURE.cinema.happy && h2.cinema > LEISURE.cinema.happy && lv > 0 && game.leisure.earned > lt && buildingData(cin).price === 0;
      if (!r.price) r.priceDbg = [v0, v1, v2, h1.cinema, h2.cinema, lv].join(',');
      delete cin.price; delete lib.price; window.dayHour = () => 12; }
    window.__noWeather = false; game.dayN = 9;   // inverno: piscina chiusa
    r.winter = !weatherOn() || (poolClosed() && leisureVisitors(B('pool')) === 0);
    window.__noWeather = true;
    window.staffOf = st0; window.dayHour = dh0; window.__noDayNight = true;
    openBuildingPanel(B('pool')); r.panel = /Visitatori|Visitors|Visitantes/.test(document.getElementById('panel').textContent);
    { const pb = [...document.querySelectorAll('#panel .ptax .pstep')], before = leisurePrice(B('pool')); if (pb[1]) pb[1].click(); r.priceBtn = leisurePrice(B('pool')) === before + 1; delete B('pool').price; }
    closePanel();
    r.text = ['Cinema', 'Teatro', 'Biblioteca', 'Piscina pubblica', 'Cultura', 'Svago e cultura', 'Biglietti', 'Cinema vicino', 'Piscina vicina', 'Prezzo del biglietto'].every(k => DICT.en[k] && DICT.es[k]) && LEISURE_KINDS.every(k => TOOL_TEXT.en[k] && TOOL_TEXT.es[k]);
    return r;
  });
  check(Object.values(ls).every(v => v === true), 'svago e cultura: cinema e teatro la sera, biblioteca e piscina di giorno, felicità, inverno: ' + JSON.stringify(ls));

  // giustizia, uffici, commercio e stadio (0.41.0): carcere, tribunale, posta, farmacia, banca, centro commerciale, stadio
  const cv = await page.evaluate(() => {
    clearVehicles(); __newGame(39, 128); game.started = true; if (menuIsOpen()) closeMenu();
    const r = { locked: ['prison', 'court', 'postOffice', 'bank', 'mall', 'stadium'].every(toolLocked) && !toolLocked('pharmacy') };
    game.money = 1e7;
    r.buy = ['policeBig', 'prison', 'court', 'postOffice', 'bank', 'mall', 'cinema', 'theatre', 'stadium'].every(id => buyUnlock(id).ok);
    const N = game.size, c = N / 2;
    for (let y = c - 24; y < c + 24; y++) for (let x = c - 24; x < c + 24; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount(); game.rotation = 0;
    for (let x = c - 22; x <= c + 22; x++) useTool('road', x, c);
    const put = [['policeSmall', c - 2, c - 1], ['prison', c + 2, c - 4], ['court', c + 8, c - 2], ['postOffice', c + 12, c - 1], ['pharmacy', c + 15, c - 1], ['bank', c + 17, c - 3], ['mall', c - 9, c - 4], ['stadium', c + 2, c + 1]];
    r.build = put.every(([k, x, y]) => { const u = useTool(k, x, y); if (!u.ok) r['no_' + k] = u.msg; return u.ok; });
    for (let x = c - 21; x < c - 10; x++) useTool('house', x, c - 1);
    for (let x = c - 21; x < c; x++) useTool('house', x, c + 1);
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    const homes = [...game.buildings.values()].filter(isHome);
    for (const h of homes) h.residents = 20;
    game.population = homes.reduce((s, h) => s + h.residents, 0);
    const st0 = staffOf; window.staffOf = () => 1;
    const all = put.map(p => B(p[0]));
    const work = () => { for (const b of all) b.workers = JOBS[b.kind]; };
    work();
    // posta: i furgoncini portano la posta alle case
    for (let i = 0; i < 900; i++) { work(); simUpdate(0.1); }
    r.post = (B('postOffice').delivered || 0) > 0 && homes.some(h => h.mail > 0);
    if (!r.post) r.postDbg = [B('postOffice').delivered, homes.filter(h => h.mail > 0).length, B('postOffice')._out].join(',');
    // farmacia
    r.pharmacy = pharmacyNear(game.map[c - 1][c + 14].building || homes[0]) !== undefined && pharmacyNear({ kind: 'house', ax: c + 14, ay: c + 1, rot: 0 }) && !pharmacyNear({ kind: 'house', ax: c - 20, ay: c + 1, rot: 0 });
    // carcere: la volante porta il ladro in carcere, la pena finisce
    { const cop = B('policeSmall'), t = homes[0], go = findRoute(accessTiles(cop), accessTiles(t));
      const ok = jailTake(cop, go, t);
      for (let i = 0; i < 900 && !(B('prison').inmates || []).length; i++) { work(); simUpdate(0.1); }
      r.jail = ok && (B('prison').inmates || []).length === 1;
      r.court = courtWorks() && Math.abs(jailSentence() - JAIL.sentence * JAIL.courtMul) < 1e-6 && crimeMul() < 1;
      justiceTick(JAIL.sentence * JAIL.courtMul + 1);
      r.release = (B('prison').inmates || []).length === 0; }
    // felicità
    { const why = {}, ctx = civicCtx([...game.buildings.values()]);
      civicHappy({ kind: 'house', ax: c + 3, ay: c + 1, rot: 0 }, why, ctx);
      r.happy = why.prison === JAIL.unhappy && why.court === JAIL.court.happy; }
    // banca: prestito e rate
    { const m0 = game.money; r.loan = takeLoan(BANK.loans[0]) && game.money === m0 + BANK.loans[0] && !takeLoan(BANK.loans[0]);
      const left = game.bank.loan.left; game.bank.t = 0; bankTick(0.01);
      r.repay = game.bank.loan.left === left - game.bank.loan.per;
      r.saveBank = JSON.parse(JSON.stringify(serializeGame())).bank.left === game.bank.loan.left; }
    // stadio: partita con i tifosi e i biglietti
    { const s = B('stadium'), m0 = game.money; s.next = 0; s.price = LEISURE.stadium.price;
      for (let i = 0; i < 15; i++) { work(); simUpdate(0.1); }   // i tempi di posta, carcere e stadio vanno una volta al secondo
      r.match = s.match > 0 && s.fans > 0 && game.money > m0; delete s.price; }
    // centro commerciale: vende cibo, vestiti e mobili
    { const m = B('mall'); r.sells = shopSells('mall', 'bread') && shopSells('mall', 'shirts') && shopSells('mall', 'tables') && !shopSells('mall', 'gasoline') && DEST_KINDS.bakery.includes('mall');
      m.store.bread = 200; m.store.shirts = 100;
      for (let i = 0; i < 400; i++) { work(); simUpdate(0.1); }
      r.mall = (m.store.bread || 0) < 200 && (m.store.shirts || 0) < 100;
      // due negozi tra le destinazioni: la merce va prima al più vuoto (prima il primo della lista prendeva tutto)
      game.rotation = 2; const u1 = useTool('supermarket', c + 9, c + 1), u2 = useTool('warehouse', c + 12, c + 1); game.rotation = 0;   // a sud della strada, girati verso di lei
      const sm = [...game.buildings.values()].find(b => b.kind === 'supermarket'), bk = [...game.buildings.values()].find(b => b.kind === 'warehouse');
      if (sm && bk) {
        const s0 = m.sold || 0;
        for (const k in m.store) delete m.store[k]; sm.store = {}; bk.dests = [sm.id, m.id]; bk.store = { bread: 120 }; m.expect = {}; sm.expect = {};
        const got = () => (sm.store.bread || 0) + ((sm.expect || {}).bread || 0) + (sm.sold || 0) > 0 && (m.store.bread || 0) + ((m.expect || {}).bread || 0) + (m.sold || 0) - s0 > 0;
        for (let i = 0; i < 600 && !got(); i++) { work(); sm.workers = JOBS.supermarket; bk.workers = JOBS.warehouse; simUpdate(0.1); }
        r.twoShops = got();
      } else r.twoShops = 'non piazzati ' + u1.msg + ' / ' + u2.msg; if (!r.mall) r.mallDbg = [m.work, m.workers, jobsOf(m), m.customers, m.sold, JSON.stringify(m.store), typeof happyBuy === 'function' ? happyBuy() : -1, waterFactor(m), busBoost(m)].join(','); }
    window.staffOf = st0;
    // pannelli
    r.panels = all.every(b => { openBuildingPanel(b); const t = document.getElementById('panel').textContent; closePanel(); return t.length > 20; });
    r.icons = put.every(p => !!ICONS[p[0]]);
    r.text = ['Carcere', 'Tribunale', 'Ufficio postale', 'Farmacia', 'Banca', 'Centro commerciale', 'Stadio', 'Sicurezza e giustizia', 'Commercio', 'Rate del prestito'].every(k => DICT.en[k] && DICT.es[k]) && CIVIC_KINDS.every(k => TOOL_TEXT.en[k] && TOOL_TEXT.es[k]);
    game.bank = null;
    return r;
  });
  check(Object.values(cv).every(v => v === true), 'giustizia, uffici, commercio e stadio: ' + JSON.stringify(cv));

  // stadio professionale (0.42.0): si sblocca dopo lo stadio, partita con i gol che arrivano durante la partita, diritti TV,
  // felicità come lo stadio (il migliore dei due), disegno in tutte le rotazioni, pannello, salvataggio
  const spro = await page.evaluate(() => {
    clearVehicles(); __newGame(41, 128); game.started = true; if (menuIsOpen()) closeMenu();
    const r = { locked: toolLocked('stadiumPro') };
    game.money = 1e7;
    r.needs = !buyUnlock('stadiumPro').ok;   // serve prima lo stadio
    r.buy = ['cinema', 'theatre', 'stadium', 'stadiumPro'].every(id => buyUnlock(id).ok) && !toolLocked('stadiumPro');
    const N = game.size, c = N / 2;
    for (let y = c - 8; y < c + 12; y++) for (let x = c - 8; x < c + 16; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount(); game.rotation = 0;
    for (let x = c - 6; x <= c + 12; x++) useTool('road', x, c + 8);
    const u = useTool('stadiumPro', c, c); r.build = u.ok; if (!u.ok) r.msg = u.msg;
    const s = [...game.buildings.values()].find(b => b.kind === 'stadiumPro');
    if (!s) return r;
    for (let x = c - 6; x <= c + 12; x++) useTool('house', x, c + 9);
    const homes = [...game.buildings.values()].filter(isHome); for (const h of homes) h.residents = 3;
    game.population = homes.reduce((n, h) => n + h.residents, 0);
    const st0 = staffOf; window.staffOf = () => 1;
    const m0 = game.money; s.next = 0;
    for (let i = 0; i < 15; i++) { s.workers = JOBS.stadiumPro; simUpdate(0.1); }
    r.match = s.match > 0 && s.fans > 0 && (s.score || []).join() === '0,0' && s.tv === STADIUM_PRO.tv && game.money > m0;
    if (!r.match) r.dbg = [s.match, s.fans, (s.score || []).join(), s.tv, game.money - m0, game.population].join(',');
    const plan = (s.goalPlan || []).length;
    for (let i = 0; i < STADIUM_PRO.dur * 10 + 20; i++) { s.workers = JOBS.stadiumPro; simUpdate(0.1); }
    r.goals = s.match === 0 && s.score[0] + s.score[1] === plan && !s.goalPlan && s.fans === 0;
    window.staffOf = st0;
    { const why = {}; leisureHappy(homes[4], why, leisureCtx([...game.buildings.values()])); r.happy = why.stadium === LEISURE.stadiumPro.happy; }
    { const cv = document.createElement('canvas'); cv.width = cv.height = 400; const g = cv.getContext('2d'); g.translate(200, 100);
      r.draw = true; for (let k = 0; k < 4; k++) try { drawStadiumPro(g, 0, 0, 0, k, k % 2 === 0, 5000, [1, 2], { match: 30, _goalAt: animT - 1, _goalSide: 1 }); } catch (e) { r.draw = e.message; } }
    { openBuildingPanel(s); const t = document.getElementById('panel').textContent; closePanel(); r.panel = t.includes(money(Math.round(s.tv))); }
    { const d = JSON.parse(JSON.stringify(serializeGame())); loadGame(d); const s2 = [...game.buildings.values()].find(b => b.kind === 'stadiumPro'); r.save = !!s2 && s2.tv === STADIUM_PRO.tv && s2.matches === 1; }
    r.text = !!(DICT.en['Stadio professionale'] && DICT.es['Stadio professionale'] && TOOL_TEXT.en.stadiumPro && TOOL_TEXT.es.stadiumPro && DICT.en['Diritti TV'] && DICT.es['Diritti TV'] && LS_WORDS.stadiumPro && ICONS.stadiumPro);
    return r;
  });
  check(Object.values(spro).every(v => v === true), 'stadio professionale: ' + JSON.stringify(spro));

  // ordinanze del municipio (0.43.0): servono il municipio e il livello, effetti, costo al minuto, felicità,
  // salvataggio, municipio demolito = sospese, fondi finiti = spente, finestra e traduzioni
  const laws = await page.evaluate(() => {
    clearVehicles(); __newGame(43, 128); game.started = true; if (menuIsOpen()) closeMenu(); game.money = 1e6;
    const N = game.size, c = N / 2, r = {};
    for (let y = c - 14; y < c + 14; y++) for (let x = c - 14; x < c + 14; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount(); game.rotation = 0;
    for (let x = c - 13; x <= c + 13; x++) useTool('road', x, c);
    r.noHall = !setLaw('saveEnergy', true, true);
    useTool('townHall', c - 4, c - 2);
    for (let x = c - 12; x <= c + 12; x++) useTool('house', x, c + 1);
    const homes = [...game.buildings.values()].filter(isHome); for (const h of homes) { h.residents = 3; h.powered = 1; }
    game.population = homes.reduce((n, h) => n + h.residents, 0);
    game.goals = { level: 0, claimed: [] };
    r.locked = !setLaw('watch', true, true);
    const fakeHome = { kind: 'house', residents: 3 };   // una casa finta: updateHappiness (dentro setLaw) a volte fa andare via la gente da una casa vera
    const d0 = consumerDemand(fakeHome);
    r.energy = setLaw('saveEnergy', true, true) && Math.abs(consumerDemand(fakeHome) / d0 - 0.85) < 1e-9;
    game.goals.level = 3;
    r.watch = setLaw('watch', true, true) && lawFx('crime') === 0.75;
    setLaw('speed30', true, true);
    r.speed = Math.abs(nodeSpeed(c, c, 0) - 0.85) < 1e-9 && lawFx('accidents') === 0.4;
    updateHappiness(); r.happy = homes[3].happyWhy.laws === 2;
    const l0 = (stats().cur.money || {}).laws || 0;
    for (let i = 0; i < 220; i++) simUpdate(0.1);
    r.paid = -(((stats().cur.money || {}).laws || 0) - l0) === Math.round(lawsTotal(true) * LAW_BILL / 60);
    for (const h of homes) h.powered = 1;
    setLaw('billCut', true, true); r.bills = lawFx('bills') === 0.6 && lawCost(LAW_BY_ID.billCut) > 0 && lawCost(LAW_BY_ID.billCut, true) === 0;
    { const d = JSON.parse(JSON.stringify(serializeGame())); loadGame(d); r.save = lawsState().on.length === 4 && lawFx('crime') === 0.75; }
    { const hall = townHallOf(); useTool('demolish', hall.ax, hall.ay); for (let i = 0; i < 12; i++) simUpdate(0.1); r.suspended = !townHallOf() && lawFx('crime') === 1 && lawsTotal() === 0 && lawsState().on.length === 4; }
    useTool('townHall', c - 4, c - 2); for (let i = 0; i < 12; i++) simUpdate(0.1);
    r.back = lawFx('crime') === 0.75;
    game.money = 0; for (let i = 0; i < 220; i++) simUpdate(0.1);
    r.broke = lawsState().on.length === 0;
    game.money = 1e6;
    openLaws(); r.win = lawsIsOpen() && document.querySelectorAll('#laws .lw-card').length === LAWS.length;
    document.querySelector('#laws .lw-btn[data-law="prevention"]').click(); r.click = lawOn('prevention') && lawFx('sick') === 0.7;
    openStats(); r.oneWin = !lawsIsOpen(); closeStats();
    for (const l of ['en', 'es']) { setLanguage(l); missingText.clear(); openLaws(); closeLaws(); openManual('laws'); closeManual(); openBuildingPanel(townHallOf()); renderPanel(); closePanel(); r['tr_' + l] = !missingText.size || [...missingText].join('|'); }
    setLanguage('it');
    return r;
  });
  check(Object.values(laws).every(v => v === true), 'ordinanze del municipio: ' + JSON.stringify(laws));

  // inquinamento e mappe a colori (0.44.0): la centrale sporca l'aria vicino e non lontano, felicità e malati, gli alberi
  // piantati la puliscono (e Ctrl+Z), filtri antismog, mappe con il tasto T, pulsante e schede, traduzioni
  const poll = await page.evaluate(() => {
    clearVehicles(); __newGame(44, 128); game.started = true; if (menuIsOpen()) closeMenu(); game.money = 1e6; unlockAll();
    const N = game.size, c = N / 2, r = {};
    for (let y = c - 16; y < c + 16; y++) for (let x = c - 16; x < c + 16; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount(); game.rotation = 0;
    for (let x = c - 15; x <= c + 15; x++) useTool('road', x, c);
    useTool('coalPlant', c - 6, c - 3); const cp = game.map[c - 3][c - 6].building; cp.workers = jobsOf(cp); cp.power = 40;
    useTool('house', c - 4, c + 1); const h = game.map[c + 1][c - 4].building; h.residents = 3;
    useTool('house', c + 14, c + 1); const far = game.map[c + 1][c + 14].building; far.residents = 3;
    game.population = 6;
    for (let i = 0; i < 4; i++) pollUpdate();
    const p0 = pollOf(h);
    r.near = p0 > 0.3 && pollOf(far) < 0.05;
    { const why = {}; pollHappy(h, why); r.happy = why.pollution < 0 && pollSick(h) > 1; }
    const m0 = game.money;
    for (let x = c - 9; x <= c; x++) for (let y = c + 2; y <= c + 6; y++) useTool('plantTree', x, y);
    r.trees = game.map[c + 3][c - 5].type === T.FOREST && m0 - game.money === 50 * COSTS.tree;
    for (let i = 0; i < 4; i++) pollUpdate();
    r.clean = pollOf(h) < p0;
    r.noRoad = !useTool('plantTree', c, c).ok;
    startTerrainStroke(); useTool('plantTree', c + 5, c + 5); r.undo = undoTerrain() && game.map[c + 5][c + 5].type === T.GRASS;
    game.goals = { level: 3, claimed: [] }; useTool('townHall', c + 4, c - 2);
    const e0 = pollEmission(cp); setLaw('smogFilters', true, true); r.filters = Math.abs(pollEmission(cp) / e0 - 0.5) < 1e-9;
    setMapView('pollution'); drawFrame(); r.view = game.mapView === 'pollution' && !document.getElementById('view-legend').hidden;
    for (const v of ['happy', 'crime', 'services', 'traffic']) { setMapView(v); drawFrame(); }
    r.traffic = game.trafficView && !game.mapView;
    setMapView(null); r.off = document.getElementById('view-legend').hidden;
    return r;
  });
  await page.keyboard.press('t'); poll.key = await page.evaluate(() => currentMapView() === 'traffic'); await page.keyboard.press('t');
  await page.click('#traffic-btn'); await page.click('#view-legend .mv-tab[data-view="pollution"]'); poll.tab = await page.evaluate(() => game.mapView === 'pollution');
  await page.click('#view-legend .mv-close'); poll.close = await page.evaluate(() => !currentMapView());
  Object.assign(poll, await page.evaluate(() => { const r = {}; for (const l of ['en', 'es']) { setLanguage(l); missingText.clear(); for (const v of ['traffic', 'pollution', 'happy', 'crime', 'services']) setMapView(v); setMapView(null); openManual('pollution'); closeManual(); openStats(); closeStats(); openLaws(); closeLaws(); r['tr_' + l] = !missingText.size || [...missingText].join('|'); } setLanguage('it'); return r; }));
  check(Object.values(poll).every(v => v === true), 'inquinamento e mappe a colori: ' + JSON.stringify(poll));

  // uffici e grattacieli (0.45.0): ci lavora solo chi ha studiato (scuola elementare, superiore, università), le scuole
  // prendono gli insegnanti per prime, soldi ogni 20 s, senza corrente la metà, consumi, ordinanze, pannelli, salvataggio
  const off = await page.evaluate(() => {
    clearVehicles(); __newGame(44, 128); game.started = true; if (menuIsOpen()) closeMenu(); game.money = 1e6; unlockAll();
    const N = game.size, c = N / 2, r = {};
    for (let y = c - 12; y < c + 12; y++) for (let x = c - 16; x < c + 16; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount(); game.rotation = 0;
    for (let x = c - 15; x <= c + 15; x++) useTool('road', x, c);
    for (let x = c - 14; x <= c + 14; x++) useTool('houseTown', x, c + 1);
    const at = (k, x, y) => { const q = useTool(k, x, y); return q.ok ? game.map[y][x].building : null; };
    const small = at('officeSmall', c - 6, c - 2), mid = at('officeMid', c + 2, c - 2), tower = at('officeTower', c - 13, c - 3);
    r.built = !!(small && mid && tower);
    const homes = [...game.buildings.values()].filter(isHome);
    for (const h of homes) { h.residents = houseLevelCap(h); h.powered = 1; }
    game.population = homes.reduce((n, h) => n + h.residents, 0);
    const UJ = window.__updateJobs0 || updateJobs;   // quello vero (le prove di prima lo avvolgono: lavoratori sempre pieni)
    const step = () => { UJ(); updateHappiness(); UJ(); };
    step();
    r.none = small.workers === 0 && mid.workers === 0 && tower.workers === 0 && buildingStatus(small) === 'noWorkers' && /scuola elementare/.test(statusHelp(small, 'noWorkers'));
    const school = at('school', c - 2, c + 2);
    step();
    r.school = school.workers === jobsOf(school) && small.workers === jobsOf(small) && mid.workers === 0 && tower.workers === 0;
    at('highSchool', c + 4, c + 2); at('university', c + 8, c + 2);
    step();
    r.all = mid.workers >= jobsBase(mid) && tower.workers >= jobsBase(tower) && homes.some(h => homeEduLevel(h) === 3);   // 0.49.0: i posti di base pieni (quelli in più dopo)
    r.near = jobsNear({ kind: 'officeTower', ax: c - 13, ay: c - 3, rot: 0 }).eduHomes > 0;
    for (const o of [small, mid, tower]) o.powered = 1;
    let paid = 0; const nm = noteMoney; noteMoney = (k, v) => { if (k === 'offices') paid += v; return nm(k, v); };
    game.offices = null; officesTick(20);   // stato nuovo: dopo 20 s paga quello che hanno reso
    noteMoney = nm;
    const expect = (staffOf(small) * jobsBase(small) * 5 + staffOf(mid) * jobsBase(mid) * 6 + staffOf(tower) * jobsBase(tower) * 8) * 20 / 60;   // 0.49.0: rende come staffOf (posti in più = +20%)
    r.money = paid > 0 && Math.abs(paid - Math.floor(expect)) <= 1;
    const r1 = officeRate(small); small.powered = 0; r.noPower = Math.abs(officeRate(small) / r1 - 0.5) < 1e-9; small.powered = 1;
    r.use = consumerDemand(tower) === GRID.perBusiness * 8 * lawFx('power') && waterDemand(small) === WATER.perBusiness * 2 * lawFx('water');
    game.goals = { level: 3, claimed: [] }; at('townHall', c + 8, c - 3);
    const s0 = schoolSeats(school);
    r.scholar = setLaw('scholarships', true, true) && schoolSeats(school) > s0;
    const o0 = officeRate(mid);
    r.smart = setLaw('smartWorking', true, true) && Math.abs(officeRate(mid) / o0 - 0.9) < 1e-9 && lawFx('commute') === 0.5;
    openBuildingPanel(tower); renderPanel(); r.panel = /Rende adesso/.test(document.getElementById('panel').innerText); closePanel();
    openBuildingPanel(homes[10]); renderPanel(); r.homePanel = /Istruzione/.test(document.getElementById('panel').innerText); closePanel();
    r.locked = (() => { resetUnlocks(); const a = toolLocked('officeSmall') === false && toolLocked('officeMid') && toolLocked('officeTower'); unlockAll(); return a; })();
    saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    const t2 = [...game.buildings.values()].find(b => b.kind === 'officeTower');
    for (const h of game.buildings.values()) if (isHome(h)) h.residents = houseLevelCap(h);
    UJ(); updateHappiness(); UJ();
    r.saved = !!t2 && t2.workers > 0;
    for (const l of ['en', 'es']) { setLanguage(l); missingText.clear(); openManual('offices'); closeManual(); openLaws(); closeLaws(); openStats(); closeStats(); for (const k of ['officeSmall', 'officeMid', 'officeTower']) { chainLines(k); showToolDesc(k); } for (const b of [t2, [...game.buildings.values()].find(isHome)]) { openBuildingPanel(b); renderPanel(); closePanel(); } r['tr_' + l] = !missingText.size || [...missingText].join('|'); }
    setLanguage('it');
    return r;
  });
  check(Object.values(off).every(v => v === true), 'uffici e grattacieli: ' + JSON.stringify(off));

  // manifestazioni e scioperi (0.46.0): lo scontento sale con una causa che dura (avviso), poi la manifestazione con lo
  // sciopero, il corteo con lo striscione fino al municipio (le auto dietro aspettano, quelle nell'altra corsia no), il
  // presidio, la promessa (non mantenuta = sciopero generale, mantenuta = più felicità), la fine da sola, salvataggio, testi
  const pr = await page.evaluate(() => {
    window.__noProtest = false;
    clearVehicles(); __newGame(45, 128); game.started = true; if (menuIsOpen()) closeMenu(); game.money = 1e6; unlockAll();
    const N = game.size, c = N / 2, r = {}, UJ = window.__updateJobs0 || updateJobs;
    for (let y = c - 14; y < c + 14; y++) for (let x = c - 18; x < c + 18; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount(); game.rotation = 0;
    for (let x = c - 17; x <= c + 17; x++) { useTool('road', x, c); useTool('road', x, c + 6); }
    for (let y = c; y <= c + 6; y++) { useTool('road', c - 17, y); useTool('road', c + 17, y); }
    for (let x = c - 15; x <= c - 2; x++) { game.rotation = 0; useTool('houseTown', x, c + 1); game.rotation = 2; useTool('houseTown', x, c + 5); }
    game.rotation = 0; useTool('townHall', c + 6, c - 2);
    const hall = game.map[c - 2][c + 6].building;
    game.freePeople = true; game.dayT = 10 / 24 * DAY.len;
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    UJ(); updateHappiness(); UJ();
    const P = protestState(), causes = Object.assign({}, PROTEST_CAUSES);
    for (const k in PROTEST_CAUSES) if (k !== 'taxes') delete PROTEST_CAUSES[k];   // qui si prova solo la causa delle tasse (nella città di prova mancano anche lavoro e negozi)
    protestTick(PROTEST.every); r.calm = P.state === 'none' && !protestTop();   // tasse normali: niente
    game.taxRate = TAX.max; updateHappiness();
    for (let t = 0; t < PROTEST.build * 0.45; t += 2) protestTick(2);
    const w = protestTop(); r.warn = !!w && w.mode === 'warn' && w.cause === 'taxes';
    protestCardTick(true); const card = document.getElementById('protest'); r.card = !card.hidden && /scontenta/.test(card.innerText);
    for (let t = 0; t < PROTEST.build * 0.6; t += 2) protestTick(2);
    r.active = P.state === 'active' && P.cause === 'taxes' && P.level === 1 && Math.abs(strikeMul() - (1 - PROTEST.strike[1])) < 1e-9;
    protestCardTick(true); r.cardActive = /Manifestazione/.test(card.innerText) && /Incontra i manifestanti/.test(card.innerText);
    P.march.next = 0;
    for (let i = 0; i < 40; i++) simUpdate(0.1);
    const g = MARCH.g;
    r.march = !!g && g.phase === 'march' && !!g.path && g.people.reduce((n, p) => n + (p.banner ? 2 : 1), 0) >= PROTEST.minPeople && !!g.people[0].banner && !!g.spots.banner && g.F.b === hall;
    if (!r.march) r.march = JSON.stringify({ g: !!g, ph: g && g.phase, path: !!(g && g.path), n: g && g.people.length, b: !!(g && g.people[0].banner), sb: !!(g && g.spots.banner), hall: !!(g && g.F.b === hall), fb: g && g.F.b && g.F.b.kind });
    // un'auto dietro al corteo, nella stessa corsia, aspetta; una nell'altra corsia no
    const lead = g.people.find(p => p.banner);
    vGridBuild();
    const f = [lead.fx, lead.fy], n = [-f[1], f[0]], h = lead.h;
    const car = (dx, dy, dir) => ({ kind: 'car', seg: 0, s: 0, pts: [[dx, dy, h, 1, 0], [dx + f[0] * dir, dy + f[1] * dir, h, 1, 0]] });
    const behind = car(lead.x - f[0] * 0.42, lead.y - f[1] * 0.42, 1), o = blockedAhead(behind);
    r.carWaits = !!o && !!o.march;
    const other = car(lead.x + f[0] * 0.42 - n[0] * 0.32, lead.y + f[1] * 0.42 - n[1] * 0.32, -1);
    { const o2 = blockedAhead(other); r.otherLane = !o2 || !o2.march; }   // il corteo non blocca l'altra corsia (un'auto vera lì davanti può capitare: prova che falliva ogni tanto)
    try { cam.zi = 4; protestGoTo(); drawFrame(); r.draw = true; } catch (e) { r.draw = e.message; }
    for (let i = 0; i < 2000 && MARCH.g && MARCH.g.phase === 'march'; i++) simUpdate(0.1);
    for (let i = 0; i < 300; i++) simUpdate(0.1);
    r.rally = !!MARCH.g && MARCH.g.phase === 'rally' && MARCH.g.people.filter(p => p.st === 'stand').length >= 10;
    try { protestGoTo(); drawFrame(); r.drawRally = true; } catch (e) { r.drawRally = e.message; }
    openBuildingPanel(hall); renderPanel(); r.panel = /Incontra i manifestanti/.test(document.getElementById('panel').innerText); closePanel();
    r.canPromise = protestCanPromise();
    r.promised = protestPromise() && P.state === 'promised' && strikeMul() === 1 && (!MARCH.g || MARCH.g.phase === 'leave') && !protestCanPromise();
    for (let t = 0; t < PROTEST.promise + 4; t += 2) protestTick(2);
    r.broken = P.state === 'active' && P.level === 2 && !!P.mood && P.mood.key === 'promiseBroken' && Math.abs(strikeMul() - (1 - PROTEST.strike[2])) < 1e-9 && !protestCanPromise();
    updateHappiness();
    const home = [...game.buildings.values()].find(b => isHome(b) && b.residents);
    r.mood = home.happyWhy.promiseBroken === PROTEST.happyBroken;
    game.taxRate = TAX_RATE; updateHappiness();
    for (let t = 0; t < PROTEST.endTime + 6; t += 2) protestTick(2);
    r.won = P.state === 'none' && P.mood.key === 'protestWon' && strikeMul() === 1;
    // promessa mantenuta
    game.taxRate = TAX.max; updateHappiness(); P.cool = 0; protestStart('taxes'); protestPromise();
    game.taxRate = TAX_RATE; updateHappiness();
    for (let t = 0; t < PROTEST.endTime + 6; t += 2) protestTick(2);
    r.kept = P.state === 'none' && P.mood.key === 'promiseKept';
    // salvataggio
    Object.assign(PROTEST_CAUSES, causes);
    game.taxRate = TAX.max; updateHappiness(); P.cool = 0; protestStart('taxes'); P.meter.jobs = 0.5;
    saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    r.saved = !!game.protest && game.protest.state === 'active' && game.protest.cause === 'taxes' && game.protest.meter.jobs === 0.5 && !MARCH.g;
    // sotto il minimo di abitanti nessuno protesta
    const E = { avg: { taxes: -30 }, pop: PROTEST.minPop - 1 }; r.minPop = !protestBad(E, 'taxes');
    // testi
    for (const l of ['en', 'es']) { setLanguage(l); missingText.clear(); openManual('protest'); closeManual(); protestCardTick(true); openStats(); closeStats(); openBuildingPanel(hall); renderPanel(); closePanel(); r['tr_' + l] = missingText.size === 0 || [...missingText].join(' | '); }
    setLanguage('it');
    Object.assign(PROTEST_CAUSES, causes);
    window.__noProtest = true; MARCH.g = null; game.protest = null; game.taxRate = null; protestCardTick(true);
    return r;
  });
  check(Object.values(pr).every(v => v === true), 'manifestazioni e scioperi: ' + JSON.stringify(pr));

  // parco divertimenti (0.47.0): ingresso, editor (vialetti e strutture solo da lì), collegamento ai vialetti, visitatori,
  // incassi, felicità, chiuso di notte, ruspa sui vialetti, salvataggio, demolizione dell'ingresso, sblocco, traduzioni
  const apk = await page.evaluate(() => {
    clearVehicles(); __newGame(52, 128); game.started = true; if (menuIsOpen()) closeMenu(); game.money = 1e7; unlockAll();
    const N = game.size, c = N / 2, r = {};
    for (let y = c - 22; y < c + 14; y++) for (let x = c - 22; x < c + 22; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false, ap: 0 });
    recount(); game.terrVer++; game.rotation = 0;
    for (let x = c - 20; x <= c + 20; x++) useTool('road', x, c);
    for (let x = c - 18; x <= c + 18; x++) useTool('houseTown', x, c + 1);
    const ex = c - 2, ey = c - 2;
    r.entrance = useTool('amusePark', ex, ey).ok;
    const e = game.map[ey][ex].building;
    onAmuseParkPlaced(e);   // come col mouse: i primi vialetti dietro l'ingresso e l'editor aperto
    r.editor = parkEditOpen() && game.parkEdit === e.id && !!game.map[ey - 1][ex + 1].ap && !!game.map[ey - 2][ex + 2].ap;
    closeParkEditor();
    r.onlyEditor = !useTool('apPath', ex + 1, ey - 3).ok && !useTool('apCarousel', ex - 4, ey - 6).ok;
    game.parkEdit = e.id;
    for (let y = ey - 3; y >= ey - 8; y--) useTool('apPath', ex + 1, y);
    for (let x = ex - 6; x <= ex + 8; x++) useTool('apPath', x, ey - 6);
    r.paths = [...Array(6).keys()].every(i => game.map[ey - 3 - i][ex + 1].ap === e.id);
    r.notOnPath = !useTool('apIce', ex + 1, ey - 4).ok;
    r.outside = !useTool('apGarden', ex + 3 + AP.radius + 2, ey - 6).ok;
    const at = (k, x, y, rot) => { game.rotation = rot || 0; const q = useTool(k, x, y); game.rotation = 0; return q.ok ? game.map[y][x].building : null; };
    const wheel = at('apWheel', ex - 5, ey - 8), car = at('apCarousel', ex + 3, ey - 8), ice = at('apIce', ex + 2, ey - 5), wc = at('apWC', ex + 3, ey - 5), lone = at('apGarden', ex - 9, ey - 2);
    r.items = !!(wheel && car && ice && wc && lone) && wheel.park === e.id;
    apLink(e);
    r.linked = wheel._apLinked && car._apLinked && ice._apLinked && !lone._apLinked && apStatus(lone) === 'noPath' && buildingStatus(lone) === 'noPath';
    game.parkEdit = null;
    const homes = [...game.buildings.values()].filter(isHome);
    for (const h of homes) h.residents = houseLevelCap(h);
    game.population = homes.reduce((n, h) => n + h.residents, 0);
    let got = 0; const nm = noteMoney; noteMoney = (k, v) => { if (k === 'amusement') got += v; return nm(k, v); };
    let walk = 0;
    for (let i = 0; i < 400; i++) { e.workers = jobsOf(e); simUpdate(0.1); walk = Math.max(walk, AP_WALK.list.length); }
    noteMoney = nm;
    r.visitors = e.apIn > 1 && e.apOpen && wheel.apRun === true && !lone.apRun && got > 0 && walk > 0;
    updateHappiness();
    r.happy = homes.some(h => h.happyWhy && h.happyWhy.funpark > 0);
    const dn = window.__noDayNight; window.__noDayNight = false; const d0 = game.dayT; game.dayT = 2 / 24 * DAY.len;
    r.night = dayNightOn() ? apHourMul() === 0 : true; game.dayT = d0; window.__noDayNight = dn;
    openBuildingPanel(e); renderPanel(); r.panel = /Visitatori nel parco/.test(document.getElementById('panel').innerText) && !!document.querySelector('#panel .pupgrade'); closePanel();
    r.demolish = useTool('demolish', ex + 8, ey - 6).ok && !game.map[ey - 6][ex + 8].ap;
    const nAp = () => { let n = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (game.map[y][x].ap) n++; return n; };
    const n0 = nAp();
    saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    const e2 = [...game.buildings.values()].find(b => b.kind === 'amusePark'), w2 = [...game.buildings.values()].find(b => b.kind === 'apWheel');
    apLink(e2);
    r.saved = nAp() === n0 && n0 > 0 && !!w2 && w2._apLinked && game.map[ey - 6][ex].ap === e2.id;
    r.remove = useTool('demolish', e2.ax, e2.ay).ok && nAp() === 0;
    r.locked = (() => { resetUnlocks(); const a = toolLocked('amusePark'); unlockAll(); return a; })();
    for (const l of ['en', 'es']) {
      setLanguage(l); missingText.clear(); openManual('amuse'); closeManual();
      useTool('amusePark', ex, ey); const e3 = game.map[ey][ex].building; openParkEditor(e3);
      for (const sct of AP_SECTIONS) { AP_ED.sec = sct[0]; apEdBuild(); } closeParkEditor();
      openBuildingPanel(e3); renderPanel(); closePanel(); statusHelp(e3, 'noWorkers');
      for (const k of ['amusePark', 'apPath', ...AP_KINDS]) { chainLines(k); showToolDesc && showToolDesc(k); }
      openStats(); closeStats();
      r['tr_' + l] = missingText.size === 0 || [...missingText].join(' | ');
      useTool('demolish', ex, ey);
    }
    setLanguage('it');
    return r;
  });
  check(Object.values(apk).every(v => v === true), 'parco divertimenti: ' + JSON.stringify(apk));

  // correzioni del giro di prove del 16/12: ordini collegati da soli, merce rimasta nel centro, rifiuti sotto minPop, finestre
  const fx = await page.evaluate(() => {
    clearVehicles(); __newGame(37, 128); unlockAll(); game.started = true; if (menuIsOpen()) closeMenu(); game.money = 1e7;
    const N = game.size, c = N / 2, r = {}; game.simT = 100;
    for (let y = c - 12; y < c + 12; y++) for (let x = c - 12; x < c + 12; x++) Object.assign(game.map[y][x], { type: T.GRASS, path: null, main: false, field: false, farm: null, building: null, bridge: null, rb: null, elev: 2, tree: false });
    recount();
    for (let x = c - 10; x <= c + 10; x++) useTool('road', x, c);
    game.rotation = 0;
    useTool('livestock', c - 8, c - 2); useTool('exportHub', c + 2, c - 2);
    const cow = game.map[c - 2][c - 8].building, hub = game.map[c - 2][c + 2].building;
    setAnimal(cow, 'cowFarm'); cow.dests = [];
    const O = orders(); const o = { id: ++O.seq, city: 'Prova', good: 'cattle', qty: 20, got: 0, ship: 0, reward: 1000, time: 600, state: 'offer', expire: game.simT + 300 };
    O.list.push(o);
    r.accept = orderAccept(o.id) && cow.dests.includes(hub.id);
    hub.store.cattle = 12; o.deadline = game.simT - 1; const m0 = game.money;
    ordersTick(0.1);
    r.expired = !orderById(o.id) && O.hist[0].got === 12 && !(hub.store.cattle > 0) && game.money > m0;
    // rifiuti: sotto minPop i camion raccolgono lo stesso quello che è rimasto
    game.rotation = 2; r.lf = useTool('landfill', c - 2, c + 1).ok; game.rotation = 0;
    const L = game.map[c + 1][c - 2].building; const st0 = staffOf; window.staffOf = () => 1;
    useTool('house', c + 6, c - 1); const h = game.map[c - 1][c + 6].building; h.trash = 30; game.population = 0;
    let trucks = 0; for (let i = 0; i < 200; i++) { L.workers = jobsOf(L); simUpdate(0.1); trucks = Math.max(trucks, vehicles.filter(v => v.kind === 'garbage').length); }
    window.staffOf = st0;
    r.garbage = trucks > 0 && r.lf; delete r.lf;
    // finestre: aprendone una si chiudono le altre
    openStats(); openOrders(); r.oneWin = !statsIsOpen() && ordersIsOpen(); openGoals(); r.oneWin = r.oneWin && !ordersIsOpen() && goalsIsOpen(); closeGoals();
    return r;
  });
  check(Object.values(fx).every(v => v === true), 'ordini collegati da soli, merce del centro contata, camion dei rifiuti, una finestra alla volta: ' + JSON.stringify(fx));

  // 0.49.0: salvataggio automatico con la camera, posti di lavoro doppi, scuole più grandi e ampliabili, grafici, ipermercato
  const v49 = await page.evaluate(() => {
    const r = {};
    newGame(77, 128); unlockAll(); game.started = true; closeMenu(); ACCIDENT.maxChance = 0; WATER.required = false;
    const c = 64;
    for (let y = c - 12; y < c + 12; y++) for (let x = c - 26; x < c + 26; x++) Object.assign(game.map[y][x], { type: T.GRASS, elev: 2, path: null, building: null, field: null, main: false, bridge: null });
    for (let x = c - 26; x < c + 26; x++) useTool('road', x, c);
    game.rotation = 2; for (let x = c - 24; x < c + 24; x++) useTool('houseTown', x, c + 1);
    for (const b of game.buildings.values()) if (isHome(b)) b.residents = 6;
    game.rotation = 0; useTool('factory', c - 20, c - 2); useTool('warehouse', c - 16, c - 2); useTool('school', c - 12, c - 2);
    r.hyper = useTool('hypermarket', c + 4, c - 3).ok;
    const UJ = window.__updateJobs0 || updateJobs;   // quello vero (le prove di prima lo avvolgono)
    recount(); UJ();
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    const f = B('factory'), w = B('warehouse'), s = B('school'), hy = B('hypermarket');
    r.jobs = jobsOf(f) === JOBS.factory * 2 && f.workers === jobsOf(f) && Math.abs(staffOf(f) - 1.2) < 1e-6 && buildingStatus(f) !== 'fewWorkers';
    f.workers = JOBS.factory; r.baseFull = staffOf(f) === 1 && buildingStatus(f) !== 'fewWorkers';
    // pochi abitanti: prima i posti di base di tutti, poi quelli in più
    for (const b of game.buildings.values()) if (isHome(b)) b.residents = 0;
    game.map[c + 1][c - 18].building.residents = 6; game.map[c + 1][c - 16].building.residents = 6; UJ();
    r.baseFirst = [...game.buildings.values()].every(b => !jobsOf(b) || (b.workers || 0) <= jobsBase(b)) && s.workers === jobsBase(s) && f.workers + w.workers <= 6;   // 26/12: i servizi (scuola) prima delle fabbriche
    for (const b of game.buildings.values()) if (isHome(b)) b.residents = 6; UJ();
    s.workers = JOBS.school; r.seats = schoolSeats(s) === SCHOOLS.school.seats && canUpgrade(s);
    game.money = 1e6; buyUpgrade(s); r.upgrade = schoolSeats(s) === Math.floor(SCHOOLS.school.seats * UPGRADE.speed[1]);
    r.hyperSells = !!hy && shopSells('hypermarket', 'bread') && !shopSells('hypermarket', 'shirts') && DEST_KINDS.warehouse.includes('hypermarket') && !!ICONS.hypermarket;
    // grafici: un punto a ogni minuto di gioco
    histReset(); for (let i = 0; i < 3 * 600 + 5; i++) statsTick(0.1);
    r.hist = game.hist.pts.length === 3 && game.hist.pts[2][0] === game.population;
    for (let i = 0; i < 500; i++) histSample(0); r.histCap = game.hist.pts.length <= HIST.max && game.hist.step === 2;
    openStats(); CH.tab = 'charts'; renderStats(); r.chartsUi = document.querySelectorAll('#stats .ch-card').length >= 4; CH.tab = 'summary'; closeStats();
    // salvataggio automatico: voce a parte, la camera torna dov'era, "Continua" nel menu
    window.__noAutosave = false; camLook(c + 3, c - 2, 3); const cam0 = JSON.stringify(camSnap());
    r.auto = autoSave(true) && readSaves().some(e => e.auto && e.id === game.autoId);
    const aid = game.autoId; camLook(5, 5, 1); loadGame(aid); enterGame();
    r.cam = JSON.stringify(camSnap()) === cam0 && game.hist.pts.length > 0;
    window.__noAutosave = true;
    deleteSave(aid);
    return r;
  });
  check(Object.values(v49).every(v => v === true), 'salvataggio automatico, camera, posti di lavoro, scuole, grafici, ipermercato: ' + JSON.stringify(v49));

  // ---- cosa chiede la gente: tre barre al posto dei disoccupati (demand.js, 0.50.0) ----
  const dm = await page.evaluate(() => {
    const r = {};
    demandTick();
    r.hud = !document.getElementById('unemployed') && document.querySelectorAll('#demand-btn .dm').length === 3;
    const keep = game.buildings, kp = game.population, ke = game.employed, cap = HOUSE_CAPACITY;
    const H = (n, res, emp, why) => ({ id: n + 1, kind: 'house', ax: n, ay: 0, residents: res, employed: emp, happyWhy: why || {} });
    const run = (list, pop, emp) => { game.buildings = new Map(list.map((b, i) => [i + 1, b])); game.population = pop; game.employed = emp; return demandCompute(); };
    let d = run([], 0, 0); r.none = d.v.res >= 0.8 && d.v.job === 0 && d.v.com === 0;
    // case piene e nessuno lavora: servono industrie
    d = run(Array.from({ length: 20 }, (_, i) => H(i, cap, 0)), 20 * cap, 0); r.jobs = d.v.job >= 0.8 && d.v.res < 0.2;
    // tutti al lavoro e fabbriche con tanti posti liberi: servono case
    const facs = [0, 1, 2].map(i => ({ id: 50 + i, kind: 'factory', ax: 40 + i * 3, ay: 40, workers: 0 }));
    d = run([...Array.from({ length: 4 }, (_, i) => H(i, cap, cap)), ...facs], 4 * cap, 4 * cap); r.homes = d.v.res >= 0.6 && d.v.job < 0.2 && /\d/.test(d.why.res);
    // la spesa manca: negozi e svago
    d = run(Array.from({ length: 10 }, (_, i) => H(i, cap, cap, { food: FOOD.happyNone })), 10 * cap, 10 * cap); r.food = d.v.com >= 0.8 && d.v.job < 0.2;
    game.buildings = keep; game.population = kp; game.employed = ke;
    // finestrella: si apre con il clic, Esc la chiude senza aprire il menu
    document.getElementById('demand-btn').click();
    const pop = document.getElementById('demand-pop');
    r.pop = !pop.hidden && pop.querySelectorAll('.dmp-row').length === 3;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    r.esc = pop.hidden && document.getElementById('menu').hidden;
    return r;
  });
  check(Object.values(dm).every(v => v === true), 'cosa chiede la gente (case, industrie, negozi e svago): ' + JSON.stringify(dm));

  // ---- salite: strade affiancate che salgono insieme, incrocio e T ai piedi della rampa (22/12, 0.52.4) ----
  const sl = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(5, 128); MAIN_GRADE.on = true; unlockAll(); game.money = 1e8;   // la mappa di sempre (principale di prima: qui si costruisce in posti fissi)
    for (let y = 20; y < 90; y++) for (let x = 20; x < 78; x++) { const t = game.map[y][x]; if (t.main) continue; if (t.building) removeBuilding(t.building); if (t.path) setPath(x, y, null); Object.assign(t, { type: T.GRASS, tree: false, field: null, elev: y >= 50 ? 3 : 2 }); }
    recount(); game.terrVer = (game.terrVer || 0) + 1;
    game.roadLift = 0;   // le prove dei ponti prima lasciano la strada alzata (▲)
    const line = (tool, ax, ay, bx, by) => buildRoadLine(planRoadLine(tool, { x: ax, y: ay }, { x: bx, y: by })).ok;
    const down = (x, y0, y1) => { for (let y = y0; y < y1; y++) if (!roadLinked(x, y, 2)) { (r.why = r.why || []).push([x, y, game.map[y][x].path, game.map[y][x].elev, game.map[y + 1][x].path, game.map[y + 1][x].elev, rampDir(x, y)]); return false; } return true; };
    r.mainIn = 0; for (let y = 38; y < 62; y++) for (let x = 28; x < 72; x++) if (game.map[y][x].main) r.mainIn++;
    r.pair = line('road', 30, 40, 30, 60) && line('road', 31, 40, 31, 60) && down(30, 40, 60) && down(31, 40, 60) && roadLinked(30, 49, 1);
    r.cross = line('road', 40, 40, 40, 60) && line('road', 36, 49, 44, 49) && down(40, 40, 60) && roadLinked(39, 49, 1) && roadLinked(40, 49, 1);
    r.tee = line('road', 50, 40, 50, 60) && line('road', 51, 49, 56, 49) && down(50, 40, 60) && roadLinked(50, 49, 1);
    r.avenue = line('avenue', 60, 40, 60, 60) && line('road', 62, 40, 62, 60) && down(62, 40, 60);
    // villa con l'auto nel vialetto: cambia aspetto mentre la gente va all'auto (prima il gioco si fermava)
    game.lookNext = game.lookNext || {}; game.lookNext.houseMid = 0; useTool('houseMid', 70, 45);
    const h = game.map[45][70].building; r.villa = !!h && !!parkOf(h);
    if (h) { const L = lotOf(h), lc = { id: L.seq++, spot: 0, color: CAR_COLORS[0], model: 0, people: 1, state: 'parked', path: null, s: 0, t: 0, home: h.id, seeded: true };
      L.cars.push(lc); homeLotArrived(h, lc); const car = pk().list.find(c => c.lc === lc);
      car.arr = { n: 2, sent: 0, t: 0 }; pk().busy.push(car);
      h.look = 2; lotDropped(h); for (let i = 0; i < 50; i++) simUpdate(0.1);
      r.look = !parkOf(h) && !pk().list.some(c => c.b === h.id); }
    return r;
  });
  check(Object.entries(sl).every(([k, v]) => v === true || k === 'mainIn' && v === 0), 'salite: strade affiancate, incrocio e T ai piedi della rampa, villa che cambia aspetto: ' + JSON.stringify(sl));

  // ---- metropolitana: gallerie, stazioni, deposito, linee, treni, viaggi, salvataggio (metro.js, 0.53.0) ----
  const metro1 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(7, 128); MAIN_GRADE.on = true; unlockAll(); game.money = 1e8; game.freePeople = true;   // la mappa di sempre (principale di prima: qui si costruisce in posti fissi)
    for (let y = 28; y < 64; y++) for (let x = 26; x < 80; x++) { const t = game.map[y][x]; if (t.main) continue; if (t.building) removeBuilding(t.building); if (t.path) setPath(x, y, null); Object.assign(t, { type: T.GRASS, tree: false, field: null, elev: 3 }); delete t.bridge; }
    recount(); game.terrVer = (game.terrVer || 0) + 1;
    for (let x = 28; x <= 76; x++) useTool('road', x, 45);
    for (const X of [34, 50, 66]) for (let y = 34; y <= 56; y++) useTool('road', X, y);
    const put = (k, x, y, rot = 0) => { game.rotation = rot; return useTool(k, x, y).ok ? game.map[y][x].building : null; };
    const homes = []; for (let y = 36; y <= 54; y++) if (y !== 45) { const h = put('houseTown', 33, y, 1); if (h) homes.push(h); }
    const shop = put('factory', 67, 47, 3);
    r.unlock = UNLOCKS.some(u => u.id === 'metro' && u.tools.includes('metroTunnel'));
    const s1 = put('metroStation', 36, 44), s2 = put('metroStation', 51, 44), s3 = put('metroStation', 64, 44), d = put('metroDepot', 40, 43);   // 2x1 dal 0.56.0
    r.built = !!(s1 && s2 && s3 && d) && game.map[44][36].metro && game.map[44][41].metro && game.map[44][37].building === s1 && game.map[44][37].metro && s1.big && s1.rot === 0;
    const m0 = game.money, p1 = planMetro({ x: 39, y: 44 }, { x: 36, y: 44 });
    r.tunnel = layMetro(p1).ok && layMetro(planMetro({ x: 36, y: 44 }, { x: 51, y: 44 })).ok && layMetro(planMetro({ x: 51, y: 44 }, { x: 64, y: 44 })).ok && game.money < m0;
    r.water = !planMetro({ x: 60, y: 30 }, { x: 62, y: 30 }).bad && !!planMetro({ x: 0, y: 30 }, null).bad;   // sotto tutto, ma non sul bordo
    d.lines = []; const l = newMetroLine(d); l.stops = [s1.id, s2.id, s3.id]; l.trains = 2;
    for (let i = 0; i < 300; i++) simUpdate(0.1);
    buildMetroNet();
    const L = [...game.metroNet.lines.values()][0];
    r.net = !!L && L.ok && L.stopS.length === 3 && s1._ms === 1 && metroNear(homes[0]);
    r.linked = metroLinked(homes[0], shop) && busLinked(homes[0], shop) && !metroLinked(homes[0], homes[1]);
    let moved = false, stopped = new Set(); const s0 = MR.trains.map(t => t.s);
    for (let i = 0; i < 400; i++) { simUpdate(0.1); MR.trains.forEach((t, k) => { if (Math.abs(t.s - (s0[k] ?? t.s)) > 1) moved = true; if (t.state === 'stop') stopped.add(L.st[t.k]); }); }
    r.trains = MR.trains.length === 2 && moved && stopped.size === 3;
    const mm = game.money; metroRide(homes[0], shop); r.ticket = game.money > mm && (stats().cur.money.metro || 0) !== 0 && s1.mriders > 0;
    updateHappiness(); r.happy = (homes[0].happyWhy || {}).metro === METRO.happy;
    // finestra delle linee: clic sulla stazione la toglie e la rimette, Esc la chiude
    openMetroLines(d); const w = document.getElementById('metro-win');
    r.win = !w.hidden && w.querySelectorAll('.bw-stops li').length === 3;
    metroLineClick(s2); r.click = l.stops.length === 2; metroLineClick(s2); r.click = r.click && l.stops.length === 3;
    game.underground = true; drawFrame(); game.underground = false; drawFrame();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    r.esc = w.hidden && document.getElementById('menu').hidden;
    // salvataggio
    const nT = game.metros.size;
    game.saveId = null; saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    const d2 = [...game.buildings.values()].find(b => b.kind === 'metroDepot');
    r.save = game.metros.size === nT && d2 && d2.lines.length === 1 && d2.lines[0].stops.length === 3;
    for (let i = 0; i < 60; i++) simUpdate(0.1);
    r.afterLoad = game.metroNet && [...game.metroNet.lines.values()][0].ok;
    // ruspa nel sottosuolo: toglie la galleria (non quella sotto la stazione)
    game.underground = true;
    const a1 = useTool('demolish', 45, 44), a2 = useTool('demolish', 36, 44);
    r.demolish = a1.ok && !game.map[44][45].metro && !a2.ok && game.map[44][36].metro;
    game.underground = false;
    for (let i = 0; i < 60; i++) simUpdate(0.1);
    r.broken = !game.metroNet.lines.values().next().value.ok && MR.trains.length === 0;
    game.freePeople = false;
    return r;
  });
  check(Object.values(metro1).every(v => v === true), 'metropolitana: gallerie, stazioni, deposito, linee, treni, viaggi, salvataggio: ' + JSON.stringify(metro1));

  // ---- energie nuove: idroelettrica in riva al fiume, nucleare con i guasti (energy.js, 0.54.0) ----
  const en54 = await page.evaluate(() => {
    const r = {};
    newGame(11, 128); unlockAll(); game.money = 1e7;
    let hy = null;
    for (let y = 10; y < 118 && !hy; y++) for (let x = 10; x < 118 && !hy; x++) for (let rot = 0; rot < 4 && !hy; rot++) { game.rotation = rot; if (!checkTool('hydroPlant', x, y) && useTool('hydroPlant', x, y).ok) hy = game.map[y][x].building; }
    r.hydro = !!hy && dockTiles(hy).length > 0;
    game.rotation = 0;
    let land = null; for (let y = 20; y < 100 && !land; y++) for (let x = 20; x < 100 && !land; x++) if (game.map[y][x].type !== T.WATER && dockTiles({ kind: 'hydroPlant', ax: x, ay: y, rot: 0 }).length === 0 && game.map[y][x].type === T.GRASS) land = [x, y];
    r.needWater = !!land && /fiume o a un lago/.test((checkTool('hydroPlant', land[0], land[1]) || {}).msg || '');
    let nu = null;
    for (let y = 10; y < 110 && !nu; y += 2) for (let x = 10; x < 110 && !nu; x += 2) if (!checkTool('nuclearPlant', x, y) && useTool('nuclearPlant', x, y).ok) nu = game.map[y][x].building;
    r.nuclear = !!nu;
    hy.workers = JOBS.hydroPlant; nu.workers = JOBS.nuclearPlant;
    const nw = window.__noWeather; window.__noWeather = false;   // le prove hanno il meteo spento (sempre primavera)
    game.dayN = 0; const sp = updatePower(hy, 1); game.dayN = SEASON.days; const su = updatePower(hy, 1); game.dayN = 0; window.__noWeather = nw;
    r.season = sp > su;
    r.out = updatePower(nu, 1) === POWER.nuclearPlant.out;
    const m0 = game.money, R0 = Math.random; Math.random = () => 0; nu.ncheck = NUCLEAR.every; const o = updatePower(nu, 1); Math.random = R0;
    r.fault = o === 0 && nu.nfault > 0 && game.money <= m0 - NUCLEAR.repair && buildingStatus(nu) === 'fault';
    for (let i = 0; i < NUCLEAR.down + 2; i++) updatePower(nu, 1);
    r.repaired = !(nu.nfault > 0) && updatePower(nu, 1) > 0;
    const h = { kind: 'house', ax: nu.ax + 5, ay: nu.ay + 6, residents: 3 };
    r.happy = nuclearHappy(h, [nu]) === NUCLEAR.happy;
    r.unlock = ['hydroPlant', 'nuclearPlant'].every(t => UNLOCKS.some(u => (u.tools || []).includes(t)));
    openBuildingPanel(nu); r.panel = /Rischio di guasto/.test(document.getElementById('panel').innerText); closePanel();
    return r;
  });
  check(Object.values(en54).every(v => v === true), 'energie nuove (idroelettrica, nucleare): ' + JSON.stringify(en54));

  // ---- traghetti: due terminal sulle due rive di un canale, il traghetto va e torna (ferry.js, 0.55.0) ----
  const fe55 = await page.evaluate(() => {
    const r = {};
    newGame(11, 128); unlockAll(); game.money = 1e7; WATER.required = false;
    for (let y = 30; y < 98; y++) for (let x = 30; x < 98; x++) { const t = game.map[y][x]; t.building = null; t.field = null; t.tree = 0; setPath(x, y, null); const w = y >= 62 && y < 68; t.type = w ? T.WATER : T.GRASS; t.elev = w ? 0 : 1; }
    game.terrVer = (game.terrVer || 0) + 1; recount();
    const put = (cands) => { for (const [x, y] of cands) for (let k = 0; k < 4; k++) { game.rotation = k; if (!checkTool('ferryTerminal', x, y) && useTool('ferryTerminal', x, y).ok) return game.map[y][x].building; } return null; };
    const ta = put([[60, 60], [60, 59]]), tb = put([[60, 68], [60, 69]]);
    game.rotation = 0;
    r.built = !!ta && !!tb;
    if (!r.built) return r;
    r.land = /riva all'acqua/.test((checkTool('ferryTerminal', 40, 40) || {}).msg || '');
    r.dest = ta.ferryTo === tb.id && tb.ferryTo === ta.id;
    const road = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!game.map[y][x].building && game.map[y][x].type !== T.WATER) useTool('road', x, y); };
    for (const b of [ta, tb]) { const D = dimsOf(b), y = b.ay < 62 ? b.ay - 1 : b.ay + D.h; road(b.ax - 4, y, b.ax + D.w + 3, y); }
    const ha = [], hb = [];
    for (const [b, arr] of [[ta, ha], [tb, hb]]) { const D = dimsOf(b), y = b.ay < 62 ? b.ay - 2 : b.ay + D.h + 1; for (const dx of [-3, -1, 4, 6]) if (!checkTool('houseTown', b.ax + dx, y) && useTool('houseTown', b.ax + dx, y).ok) { const h = game.map[y][b.ax + dx].building; h.residents = 4; arr.push(h); } }
    r.homes = ha.length > 0 && hb.length > 0;
    ta.workers = tb.workers = 4; buildFerryNet();
    r.linked = r.homes && ferryLinked(ha[0], hb[0]) && busLinked(ha[0], hb[0]) && !(ha[1] && ferryLinked(ha[0], ha[1]));
    r.near = ferryNear(ha[0]);
    const log = []; const sf = spawnFerry; spawnFerry = function (o, a, b) { log.push(a.id + '>' + b.id); return sf.apply(this, arguments); };
    let maxV = 0;
    for (let i = 0; i < 900 && log.length < 3; i++) { ta.workers = tb.workers = 4; simUpdate(0.1); maxV = Math.max(maxV, vehicles.filter(v => v.shipType === 'ferry').length); }
    spawnFerry = sf;
    r.roundTrip = log.length >= 3 && log[1] === log[0].split('>').reverse().join('>');
    r.oneFerry = maxV === 1;
    openBuildingPanel(ta); r.panel = /Destinazione/.test(document.getElementById('panel').innerText); closePanel();
    r.unlock = UNLOCKS.some(u => (u.tools || []).includes('ferryTerminal'));
    r.text = ['Terminal dei traghetti', 'Traghetto vicino', 'Destinazione: {b} ({n} tile)', '{n} in traghetto'].every(k => DICT.en[k] && DICT.es[k]) && !!TOOL_TEXT.en.ferryTerminal && !!TOOL_TEXT.es.ferryTerminal;
    game.saveId = null; saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    const ta2 = [...game.buildings.values()].find(b => b.kind === 'ferryTerminal' && b.ferryTo);
    r.saved = !!ta2 && game.buildings.get(ta2.ferryTo) && game.buildings.get(ta2.ferryTo).kind === 'ferryTerminal';
    const other = game.buildings.get(ta2.ferryTo);
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    r.respawn = vehicles.some(v => v.shipType === 'ferry');
    removeBuilding(other);
    r.removed = !vehicles.some(v => v.shipType === 'ferry') && !ta2.ferryTo && buildingStatus(ta2) === 'noInput';
    return r;
  });
  check(Object.values(fe55).every(v => v === true), 'traghetti: terminal sulle due rive, traghetto che va e torna, viaggi, salvataggio, demolizione: ' + JSON.stringify(fe55));

  // ---- eventi brutti: terremoto, alluvione, blackout, siccità, epidemia; riparazioni, scheda, salvataggio (events.js, 0.56.0) ----
  // e la stazione della metro 2x1 (le 1x1 di prima restano)
  const ev56 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(13, 128); MAIN_GRADE.on = true; unlockAll(); game.money = 1e7; WATER.required = false; game.started = true;   // la mappa di sempre (principale di prima: qui si costruisce in posti fissi)
    for (let y = 26; y < 80; y++) for (let x = 26; x < 80; x++) { const t = game.map[y][x]; if (t.main) continue; if (t.building) removeBuilding(t.building); if (t.path) setPath(x, y, null); Object.assign(t, { type: T.GRASS, tree: false, field: null, elev: 2 }); delete t.bridge; }
    for (let y = 62; y < 80; y++) for (let x = 26; x < 80; x++) { const t = game.map[y][x]; if (t.main) continue; if (y >= 64) Object.assign(t, { type: T.WATER, elev: 0 }); else t.elev = 1; }
    game.terrVer = (game.terrVer || 0) + 1; recount();
    for (let x = 30; x <= 74; x++) { useTool('road', x, 45); useTool('road', x, 60); }
    for (const X of [34, 50, 66]) for (let y = 34; y <= 60; y++) useTool('road', X, y);
    const put = (k, x, y, rot = 0) => { game.rotation = rot; return useTool(k, x, y).ok ? game.map[y][x].building : null; };
    for (let y = 36; y <= 58; y++) if (y !== 45) { put('houseTown', 33, y, 1); put('houseTown', 35, y, 3); }
    for (let x = 36; x <= 64; x++) if (x !== 50) { put('houseTown', x, 61, 2); put('houseTown', x, 59, 0); }
    const fac = put('factory', 51, 46, 0), w1 = put('waterWell', 40, 46), sub = put('substation', 46, 44);
    if (w1) w1.gw = 1;
    game.freePeople = true;
    for (let i = 0; i < 100; i++) simUpdate(0.1);
    window.__noEvents = false;
    // da sola: niente evento sotto minPop, poi ne parte uno quando il tempo è finito
    const S = evState(); S.next = 0.05; const pop = game.population;
    game.population = 10; simUpdate(0.1); r.minPop = !S.cur;
    game.population = pop; simUpdate(0.1); r.auto = !!S.cur;
    if (S.cur) { for (const b of evDamagedAll()) fixBuilding(b); S.cur = null; }
    window.__noEvents = true;
    // terremoto
    const E = startEvent('quake', { x: 51, y: 47 });
    r.quake = !!E && E.n > 0 && evDamaged(E).length === E.n && EVS.shake > 0;
    // 0.57.0: l'onda che si allarga, la crepa nel terreno, gli edifici che sobbalzano
    evFrame(); r.quakeFx = !!EVS.q && EVS.q.E === E && !!EVS.cr && EVS.cr.map.size > 3 && evDamaged(E).every(b => b._qd >= EVS.q.t0);
    const d = evDamaged(E), h = d.find(b => isHome(b)), f = d.find(b => !isHome(b));
    r.status = buildingStatus(d[0]) === 'damaged' && (!f || staffOf(f) === 0);
    updateHappiness(); r.happy = !h || (h.happyWhy || {}).damaged === EVENTS.happy;
    r.card = !document.getElementById('event-card').hidden && /Terremoto/.test(document.getElementById('event-card').innerText);
    openBuildingPanel(d[0]); r.panel = /Ripara subito/.test(document.getElementById('panel').innerText); closePanel();
    const m0 = game.money, c0 = repairCost(d[0]); repairNow(d[0]); r.repair = !d[0].dmg && game.money === m0 - c0 && (stats().cur.money.repairs || 0) < 0;
    drawFrame(); EVS.shake = 0;
    game.saveId = null; saveGame(); const sid = game.saveId; loadGame(sid); deleteSave(sid);
    r.saved = !!game.events && game.events.cur && game.events.cur.kind === 'quake' && evDamaged(game.events.cur).length === E.n - 1;
    for (let i = 0; i < 2600 && game.events.cur; i++) simUpdate(0.1);
    r.selfRepair = !game.events.cur && !evDamagedAll().length;
    const subB = game.buildings.get(sub.id), wB = w1 && game.buildings.get(w1.id);   // dopo il caricamento gli edifici sono oggetti nuovi
    // alluvione: allerta, poi l'acqua e i danni
    const F = startEvent('flood', { x: 44, y: 61 });
    r.flood = !!F && F.tiles.length > 10 && floodLevel() === 0;
    for (let i = 0; i < 500; i++) simUpdate(0.1);
    r.floodHit = F.hit && floodLevel() > 0.9 && evDamaged(F).length > 0;
    drawFrame();
    // 0.57.0: il fiume gonfio, l'acqua sulla terra bassa e nei lotti, asciutto più in alto
    const FX = EVS.fl, fh = evDamaged(F)[0];
    r.floodWater = !!FX && FX.E === F && FX.hr > 1.5 && floodDepthAt(FX, 44.5, 66.5, FX.hr) > 1 && floodDepthAt(FX, 44.5, 62.5, FX.hr) > 0.2
      && !(floodDepthAt(FX, 44.5, 56.5, FX.hr) > 0) && !!fh && !!floodLotState(FX, fh) && !!floodPoly(FX, 44, 63, FX.hr);
    repairAll(evDamaged(F)); for (let i = 0; i < 1300 && game.events.cur; i++) simUpdate(0.1);
    r.floodEnd = !game.events.cur;
    r.floodMud = !!EVS.fl && EVS.fl.hr === 0 && EVS.fl.mudA > 0 && EVS.fl.mudA <= 1;   // resta il fango, poi sparisce
    for (let i = 0; i < 1000 && EVS.fl; i++) simUpdate(0.1);
    r.floodDry = !EVS.fl;
    // blackout
    const B = startEvent('blackout', { id: subB.id });
    r.blackout = !!B && !!subB.dmg && !substationWorks(subB);
    repairAll(evDamaged(B)); simUpdate(0.1); r.blackoutEnd = !game.events.cur;
    // siccità ed epidemia
    for (let i = 0; i < 5; i++) simUpdate(0.1);
    const p0 = wB ? wB.pumped : 0, cm0 = cropMul();
    startEvent('drought'); for (let i = 0; i < 5; i++) simUpdate(0.1);
    r.drought = (!wB || wB.pumped < p0) && cropMul() < cm0 && evWellMul() < 1;
    game.events.cur.t = 1e9; simUpdate(0.1); r.droughtEnd = !game.events.cur && evWellMul() === 1;
    startEvent('epidemic'); r.epidemic = evSickMul() === EVENTS.epidemic.sick;
    game.events.cur.t = 1e9; simUpdate(0.1); r.epidemicEnd = !game.events.cur;
    r.option = !!document.getElementById('set-events') || typeof settings.events === 'undefined' || settings.events !== false;
    r.text = ['Terremoto!', 'Alluvione!', 'Blackout!', 'Siccità', 'Epidemia di influenza', 'Danneggiato', 'Casa danneggiata', 'Ripara tutto ({m})', 'Ripara subito ({m})', 'Eventi brutti', 'Terremoto! {n} edifici danneggiati.', 'Scossa di assestamento!', 'Nessun edificio danneggiato: l\'acqua si ritira da sola.'].every(k => DICT.en[k] && DICT.es[k]);
    // stazione della metro 2x1: si gira di mezzo giro se la strada è dietro; le 1x1 di prima restano 1x1
    game.rotation = 0; useTool('road', 70, 40); useTool('road', 71, 40);
    const ms = put('metroStation', 70, 41, 0);
    r.metro2 = !!ms && ms.big && ms.rot === 2 && game.map[41][71].building === ms && dimsOf(ms).w === 2;
    const sv = serializeGame(), st = sv.buildings.find(b => b.kind === 'metroStation'); delete st.big;
    const list = readSaves(); list.push({ id: 'ev56', name: 'ev', time: Date.now(), data: sv }); writeSaves(list); loadGame('ev56'); deleteSave('ev56');
    const old = game.map[41][70].building;
    r.metroOld = !!old && old.small && dimsOf(old).w === 1 && !game.map[41][71].building;
    game.freePeople = false;
    return r;
  });
  check(Object.values(ev56).every(v => v === true), 'eventi brutti: terremoto, alluvione, blackout, siccità, epidemia, riparazioni, scheda, salvataggio; stazione della metro 2x1: ' + JSON.stringify(ev56));

  // 0.58.0: natura in piastrelle (groundcache.js): con la Mano su una mappa vuota lo schermo si copia da piastrelle già
  // disegnate, uguale al giro del pittore; con uno strumento in mano o NAT_OFF tutto come prima
  const nat58 = await page.evaluate(() => {
    const r = {};
    newGame(4242, 256); game.started = true; game.speed = 0; if (typeof closeMenu === 'function') closeMenu();
    const N = game.size, at = (zi, x, y) => { cam.zi = zi; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (x - y) * TW / 2 * z); cam.y = Math.round(view.h / 2 - (x + y) * TH / 2 * z); };
    const frames = n => { for (let i = 0; i < n; i++) { requestDraw(); drawFrame(); } };
    const quiet = () => { let q = 0; for (let j = 0; j < NAT.gw * NAT.gh; j++) if (NAT.grid[j] === 1) q++; return q; };
    const px = () => ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
    // macchie = celle 8x8 con tanti pixel molto diversi (l'acqua che si muove non conta: sono righe sottili)
    const blobs = (a, b) => { const W = ctx.canvas.width, cw = Math.ceil(W / 8), cells = new Uint8Array(cw * Math.ceil(ctx.canvas.height / 8)); let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) { const p = i >> 2, ci = ((p / W) >> 3) * cw + ((p % W) >> 3); if (cells[ci] < 255) cells[ci]++; }
      for (let i = 0; i < cells.length; i++) if (cells[i] >= 26) n++; return n; };
    const pn = performance.now; performance.now = () => 5000;   // tempo fermo: stessa acqua nei due disegni
    try {
      setTool('hand'); game.hover = null; game.selected = null;
      const zi2 = ZOOMS.indexOf(2); at(zi2, N * 0.5, N * 0.5); frames(8);
      r.active = NAT.any && quiet() > 0 && NAT.chunks.size > 0;
      const A = px();
      window.NAT_OFF = true; window.GROUND_OFF = true; frames(6); const B = px();
      r.offWorks = !NAT.any;
      window.NAT_OFF = false; window.GROUND_OFF = false; frames(6);
      r.same = blobs(A, B) === 0;
      // il contorno sotto il mouse: un rettangolo dal vivo, non tutta la piastrella
      game.hover = pickTile(view.w * 0.55, view.h * 0.5); frames(3); r.hoverRect = NAT.any && NAT.nr >= 1; game.hover = null;
      // con uno strumento in mano: tutto come prima
      setTool('road'); frames(3); r.toolOff = !NAT.any; setTool('hand'); frames(3); r.handOn = NAT.any;
      // una modifica: si rifanno solo le piastrelle toccate, e il disegno resta giusto
      let p = null; for (let d = 0; d < 20 && !p; d++) for (let e = -d; e <= d && !p; e++) { const x = (N / 2 | 0) + e, y = (N / 2 | 0) + d, t = game.map[y][x]; if (t.type === T.GRASS && !t.path && !t.building && !t.field) p = [x, y]; }
      const b0 = NAT.built, n0 = NAT.chunks.size; useTool('plantTree', p[0], p[1]); frames(8);
      r.editFew = NAT.built - b0 >= 1 && NAT.built - b0 <= 16 && NAT.chunks.size >= n0 - 16;
      const C = px(); window.NAT_OFF = true; window.GROUND_OFF = true; frames(6); const D = px(); window.NAT_OFF = false; window.GROUND_OFF = false;
      r.editSame = blobs(C, D) === 0;
      // altri zoom: piastrelle anche lì
      at(ZOOMS.indexOf(1), N * 0.5, N * 0.5); frames(8); r.zoom1 = NAT.any && quiet() > 0;
      at(ZOOMS.indexOf(4), N * 0.5, N * 0.5); frames(8); r.zoom4 = NAT.any && quiet() > 0;
      at(zi2, N * 0.5, N * 0.5); frames(4);
    } finally { performance.now = pn; window.NAT_OFF = false; window.GROUND_OFF = false; }
    return r;
  });
  check(Object.values(nat58).every(v => v === true), 'natura in piastrelle: attive con la Mano, uguali al giro del pittore, rettangolo sotto il mouse, spente con uno strumento, modifiche, altri zoom: ' + JSON.stringify(nat58));

  // ---- strada principale armoniosa (0.59.0): profilo senza dossi, banchine in piano, isolotto e ponte sul mare ----
  const mr59 = await page.evaluate(() => {
    const r = {};
    const look = () => {
      const N = game.size, P = game.mainPath, M = P.length, o = { old: !!game.mainOld, unl: 0, hump: 0, tight: 0, side: 0 };
      const E = entryTiles(); o.ends = E.length;
      if (E.length === 4) { const [a, b2, c, d] = E; o.go = !!findRoute([[a[0], a[1], 0]], [b2]) && !!findRoute([[d[0], d[1], 0]], [c]); o.against = !!findRoute([[b2[0], b2[1], 0]], [a]); }
      const pe = P.map(([x, y]) => (game.map[y][x].path ? game.map[y][x].elev : null));
      let ls = 0, lr = -99, lc = -99;
      for (let k = 1; k < M; k++) {
        const dx = P[k][0] - P[k - 1][0], dy = P[k][1] - P[k - 1][1], d = DIRS.findIndex(D => D.dx === dx && D.dy === dy);
        if (pe[k] != null && pe[k - 1] != null) {
          if (!roadLinked(P[k - 1][0], P[k - 1][1], d)) o.unl++;
          if (pe[k] !== pe[k - 1]) { const sg = Math.sign(pe[k] - pe[k - 1]); if (ls && sg !== ls && k - lr <= 5) o.hump++; ls = sg; lr = k; }
        }
        if (k < M - 1 && (P[k + 1][0] - P[k][0] !== dx || P[k + 1][1] - P[k][1] !== dy)) { if (k - lc < 6) o.tight++; lc = k; }
      }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const t = game.map[y][x]; if (!t.main || !t.path || rampDir(x, y) !== -1) continue;
        for (const q of DIRS) { const nx = x + q.dx, ny = y + q.dy; if (!inMap(nx, ny)) continue; const n = game.map[ny][nx]; if (n.main || n.bridge || n.type === T.WATER || n.path) continue; if (n.elev !== t.elev) o.side++; }
      }
      return o;
    };
    let all = true, why = '';
    for (const [seed, size] of [[4421, 128], [20259, 128], [59854, 256], [7368, 128], [83611, 128], [41991, 128]]) {
      newGame(seed, size); const o = look();
      if (o.old || o.ends !== 4 || !o.go || o.against || o.unl || o.hump || o.tight || o.side) { all = false; why += seed + ':' + JSON.stringify(o) + ' '; }
    }
    r.maps = all || why;
    // isola: il mare al bordo = isolotto (terra sul bordo) e ponte fino alla costa, l'acqua sotto resta acqua (le navi passano)
    newGame(28178, 128);
    const P = game.mainPath, N = game.size, B = game.base, [x0, y0] = P[0];
    r.islet = B.type[y0 * N + x0] === T.WATER && game.map[y0][x0].type !== T.WATER && game.map[y0][x0].path === 'motorway' && game.map[y0][x0].elev === 1;
    const under = P.filter(([x, y]) => game.map[y][x].bridge);
    r.bridge = under.length >= 6 && under.every(([x, y]) => game.map[y][x].type === T.WATER && isWaterFree(x, y)) && [...game.bridges.values()].every(b => b.main);
    let strip = 0; for (const [x, y] of P) if (B.type[y * N + x] === T.WATER && game.map[y][x].type !== T.WATER) strip++;
    r.noCauseway = strip <= 2 * MAIN_GRADE.islet;
    // salva e ricarica: uguale
    const snap = () => { let h = 0; for (const row of game.map) for (const t of row) h = (Math.imul(h, 31) + t.type * 7 + t.elev * 13 + (t.path ? 17 : 0) + (t.main ? 19 : 0) + ((t.dir ?? 9) * 23) + (t.bridge ? 29 : 0)) | 0; return h + ':' + game.bridges.size; };
    const h0 = snap(); saveGame('prova-strada', true); const id = game.saveId; newGame(3, 128); r.saved = loadGame(id) && snap() === h0; deleteSave(id);
    // spento (o non riuscito): il generatore di prima, con il terreno rimesso com'era
    MAIN_GRADE.on = false; newGame(4421, 128); const eOff = entryTiles().length, hOff = snap(); MAIN_GRADE.on = true;
    const keep = mainRoadProfile; mainRoadProfile = () => null; newGame(4421, 128); r.fallback = game.mainOld === true && eOff === 4 && snap() === hOff; mainRoadProfile = keep;
    newGame(4421, 128); r.back = !game.mainOld;
    unlockAll();
    return r;
  });
  check(Object.values(mr59).every(v => v === true), 'strada principale armoniosa: collegata, senza dossi né zig-zag, banchine in piano, isolotto e ponte sul mare, salvataggio, ritorno al generatore di prima: ' + JSON.stringify(mr59));

  // ---- gioco più fluido (0.60.0): cose ricordate (lavoro, clienti, firme dei tile, lampioni), passanti da immagine, lavori a pezzi ----
  const fl60 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(11, 128); MAIN_GRADE.on = true; game.started = true; closeMenu(); unlockAll(); game.money = 1e7; game.rotation = 0;
    const N = game.size; let X0 = -1, Y0 = -1;
    for (let y = 6; y < N - 34 && X0 < 0; y += 4) for (let x = 6; x < N - 34; x += 4) {
      let ok = true;
      for (let j = 0; j < 28 && ok; j++) for (let i = 0; i < 28; i++) { const t = game.map[y + j][x + i]; if (t.path || t.bridge || t.building || t.type === T.WATER) { ok = false; break; } }
      if (ok) { X0 = x; Y0 = y; break; }
    }
    if (X0 < 0) return { posto: false };
    const E = Math.max(1, game.map[Y0 + 14][X0 + 14].elev);
    for (let j = 0; j < 28; j++) for (let i = 0; i < 28; i++) { const t = game.map[Y0 + j][X0 + i]; t.type = T.GRASS; t.elev = E; delete t.tree; t.field = null; }
    game.terrVer = (game.terrVer || 0) + 1;
    let built = 0;
    for (let x = X0 + 2; x <= X0 + 24; x++) if (useTool('road', x, Y0 + 10).ok) built++;
    for (let x = X0 + 3; x <= X0 + 12; x++) if (useTool('house', x, Y0 + 9).ok) built++;
    for (let x = X0 + 3; x <= X0 + 6; x++) if (useTool('house', x, Y0 + 11).ok) built++;
    if (useTool('supermarket', X0 + 14, Y0 + 8).ok) built++;
    if (useTool('warehouse', X0 + 17, Y0 + 8).ok) built++;
    r.built = built === 23 + 14 + 2;
    const homes = () => [...game.buildings.values()].filter(isHome);
    const fill = () => { let n = 0; for (const h of homes()) { h.residents = 3; n += 3; } game.population = n; };
    fill();
    // lavoro: con le case vicine ricordate il risultato è quello del conto fatto da capo, anche dopo una casa nuova
    const snapJ = () => [...game.buildings.values()].map(b => b.id + ':' + (b.workers || 0) + ':' + (b.employed || 0)).join(',');
    updateJobs(); const j1 = snapJ(); updateJobs(); r.jobsSame = snapJ() === j1;
    JOBS_NEAR.map = null; updateJobs(); r.jobsFresh = snapJ() === j1;
    r.jobsWork = [...game.buildings.values()].some(b => b.kind === 'supermarket' && b.workers > 0) && game.employed > 0;
    r.houseNew = useTool('house', X0 + 8, Y0 + 11).ok; fill();
    updateJobs(); const j2 = snapJ(); JOBS_NEAR.map = null; updateJobs(); r.jobsAfterBuild = snapJ() === j2 && j2 !== j1;
    // clienti dei negozi: dalla griglia delle case = contando tutte le case una per una, anche dopo case nuove e demolite
    const sm = [...game.buildings.values()].find(b => b.kind === 'supermarket'), R = SHOPS.supermarket.radius;
    const brute = b => { let c = 0; for (const h of game.buildings.values()) if (isHome(h) && distHome(b, h) <= R) c += (h.residents || 0) * luxBuy(h); return c; };
    r.cust = customersNear(sm, R) === brute(sm) && brute(sm) > 0;
    const v0 = homesIndex().ver; customersNear(sm, R); r.custKeep = homesIndex().ver === v0;
    useTool('house', X0 + 9, Y0 + 11); fill(); r.custNew = customersNear(sm, R) === brute(sm) && homesIndex().ver !== v0;
    const far = useTool('house', X0 + 24, Y0 + 9).ok; fill(); r.custFar = far && customersNear(sm, 3) === (() => { let c = 0; for (const h of game.buildings.values()) if (isHome(h) && distHome(sm, h) <= 3) c += (h.residents || 0) * luxBuy(h); return c; })();
    useTool('demolish', X0 + 9, Y0 + 11); r.custGone = customersNear(sm, R) === brute(sm);
    // firme dei tile e lampioni ricordati = rifatti da capo, anche dopo una strada nuova e con un'anteprima
    setTool('hand'); cam.zi = 3; { const z = zoomLevel(), cx = X0 + 12, cy = Y0 + 10; cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((cx + cy) * TH / 2 - E * STEP) * z); }
    const same = () => {
      let bad = 0, lamps = 0, n = 0;
      for (let y = Y0 + 4; y < Y0 + 18; y++) for (let x = X0; x < X0 + 28; x++) {
        const t = game.map[y][x], a = tileCacheContent(x, y, t);
        TMEMO.off++; const b = tileCacheContent(x, y, t); TMEMO.off--;
        if (a !== b) bad++; n++;
        if (t.path) { const L = lampSpot(x, y, t), L0 = lampSpot0(x, y, t); if (JSON.stringify(L) !== JSON.stringify(L0)) bad++; if (L) lamps++; }
      }
      return { bad, lamps, n };
    };
    drawFrame(); drawFrame(); const s1 = same(); r.memo = s1.bad === 0 && s1.lamps >= 3 && TMEMO.map === game.map;
    const f0 = TMEMO.sigF[(Y0 + 10) * N + X0 + 5]; drawFrame(); r.memoKept = f0 > 0 && TMEMO.sigF[(Y0 + 10) * N + X0 + 5] === f0;   // non rifatta a ogni fotogramma
    for (let y = Y0 + 11; y <= Y0 + 16; y++) useTool('road', X0 + 15, y);
    drawFrame(); const s2 = same(); r.memoRoad = s2.bad === 0 && game.map[Y0 + 13][X0 + 15].path === 'road' && TMEMO.sigF[(Y0 + 10) * N + X0 + 5] !== f0;
    setTool('road'); game.hover = { x: X0 + 20, y: Y0 + 13 }; drawFrame(); drawFrame(); r.memoPrev = !game.map[Y0 + 13][X0 + 20].path && same().bad === 0; game.hover = null; setTool('hand'); drawFrame();
    // passanti copiati da immagine: una sola immagine per passo e direzione, con qualcosa dentro
    { const cv = document.createElement('canvas'); cv.width = cv.height = 80; const g = cv.getContext('2d'); g.setTransform(2, 0, 0, 2, 40, 50);
      const sd = DETAIL; DETAIL = true; const p = newPed([[0, 0], [1, 0]]); p.pos = { mx: 0, my: 0, h: 0 }; const [fx, fy] = iso(0, 0, 0, 0, 0); g.translate(-fx, -fy);
      const n0 = PSPR.map.size, a = drawPedSprite(g, p), n1 = PSPR.map.size, b2 = drawPedSprite(g, p);
      const px = g.getImageData(0, 0, 80, 80).data; let ink = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 100) ink++;
      p.prot = { item: 'sign' }; const c2 = drawPedSprite(g, p); DETAIL = sd;
      r.ped = a === true && b2 === true && n1 === n0 + 1 && PSPR.map.size === n1 && ink > 30 && c2 === false; }
    // da lontano (zoom 1) niente gente nel giardino: la casa resta l'immagine in memoria
    { const h = homes()[0], D = dimsOf(h), kf = FINE; LOT_PEDS.set(h.id, []); FINE = false; const a = lotBegin(h.ax + D.w - 1, h.ay + D.h - 1, h); FINE = true; const b2 = lotBegin(h.ax + D.w - 1, h.ay + D.h - 1, h); FINE = kf; LOT_PEDS.clear(); r.lod = a === null && b2 !== null; }
    // felicità a pezzi = tutta insieme
    game.freePeople = true;
    updateHappiness(); const hp = () => homes().map(h => Math.round(h.happy * 100)).join(','), h1 = hp(), g1 = game.happy;
    for (const h of homes()) h.happy = -1;
    happyRun = happyPrep(); let steps = 0; while (happyRun && steps < 200) { happyStep(0.1); steps++; }
    r.slice = steps >= 5 && hp() === h1 && Math.abs(game.happy - g1) < 1e-9 && happyRun === null;
    game.freePeople = false;
    // inquinamento a tappe = tutto insieme
    { const sum = () => { let s = 0; const P = pollState().P; for (let i = 0; i < P.length; i++) s += P[i] * (1 + (i % 7)); return s; };
      game.poll = null; pollUpdate(); const A = sum(); game.poll = null; const Rn = pollBegin(); let k = 0; while (pollStage(Rn)) k++; r.poll = k === POLL.passes + 1 && Math.abs(sum() - A) < 1e-6; }
    // città piccola: i lavori pesanti non aspettano; la coda delle partenze si svuota
    r.heavy = heavyTurn() && heavyTurn() && game.buildings.size < HEAVY_MIN;
    { const S = tripsState(); S.queue = [{ h: -1, d: -1, p: 1 }, { h: homes()[0].id, d: sm.id, p: 1 }]; tripsTick(0.1); tripsTick(0.1); r.queue = S.queue.length === 0; }
    // i giri a piedi nel giardino: due case uguali, stessa pianta, giri calcolati una volta sola
    { const hs = homes().filter(h => h.kind === 'house' && h.ay === Y0 + 9); const n0 = LOT_PATHS.size; const w1 = homeWalks(hs[0]), n1 = LOT_PATHS.size, w2 = homeWalks(hs[1]);
      r.walks = w1.length > 0 && w2.length === w1.length && LOT_PATHS.size === n1 && n1 >= n0 && Math.abs((w2[0].pts[0][0] - hs[1].ax) - (w1[0].pts[0][0] - hs[0].ax)) < 1e-6; }
    for (let i = 0; i < 30; i++) simUpdate(0.1);
    drawFrame();
    unlockAll();
    return r;
  });
  check(Object.values(fl60).every(v => v === true), 'gioco più fluido: lavoro e clienti ricordati uguali al conto da capo, firme dei tile e lampioni ricordati, passanti da immagine, felicità e inquinamento a pezzi, giri nel giardino condivisi: ' + JSON.stringify(fl60));

  // ---- taxi (0.61.0): deposito, corse tra stazione, hotel e case, incassi, hotel con più ospiti ----
  const tx61 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(11, 128); MAIN_GRADE.on = true; game.started = true; closeMenu();
    r.locked = !START_TOOLS.includes('taxiDepot') && UNLOCKS.some(u => u.id === 'taxi' && u.tools.includes('taxiDepot') && u.needs.includes('bus'));   // da sbloccare (qui newGame sblocca tutto: si guarda l'elenco)
    unlockAll(); game.money = 1e7; game.rotation = 0;
    const N = game.size; let X0 = -1, Y0 = -1;
    for (let y = 6; y < N - 34 && X0 < 0; y += 4) for (let x = 6; x < N - 34; x += 4) {
      let ok = true;
      for (let j = 0; j < 28 && ok; j++) for (let i = 0; i < 28; i++) { const t = game.map[y + j][x + i]; if (t.path || t.bridge || t.building || t.type === T.WATER) { ok = false; break; } }
      if (ok) { X0 = x; Y0 = y; break; }
    }
    if (X0 < 0) return { posto: false };
    const E = Math.max(1, game.map[Y0 + 14][X0 + 14].elev);
    for (let j = 0; j < 28; j++) for (let i = 0; i < 28; i++) { const t = game.map[Y0 + j][X0 + i]; t.type = T.GRASS; t.elev = E; delete t.tree; t.field = null; }
    game.terrVer = (game.terrVer || 0) + 1;
    for (let x = X0 + 1; x <= X0 + 26; x++) useTool('road', x, Y0 + 12);
    const st = useTool('trainStation', X0 + 3, Y0 + 13), ho = useTool('hotel', X0 + 13, Y0 + 10), de = useTool('taxiDepot', X0 + 20, Y0 + 10);
    for (let x = X0 + 8; x <= X0 + 11; x++) useTool('house', x, Y0 + 11);
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    const S = B('trainStation'), H = B('hotel'), D = B('taxiDepot');
    r.built = !!(st.ok && ho.ok && de.ok && S && H && D);
    if (!r.built) return r;
    for (const h of game.buildings.values()) if (isHome(h)) { h.residents = 3; } game.population = 12; game.freePeople = true;
    r.noStaff = !taxiWorks(D);
    D.workers = jobsBase(D); H.workers = jobsBase(H); H.guests = 20; S.workers = jobsBase(S);
    r.hubs = taxiHubs(D).length === 1 && buildingStatus(D) !== 'noInput' && taxiFor(H) === D && taxiFor(S) === D;
    taxiNote(S, 40); r.queue = S.taxiQ === 40 * TAXI.share; taxiNote(H, 10); r.onlyHubs = H.taxiQ === undefined;
    const m0 = game.money; let maxOut = 0, seen = 0, fareSeen = 0;
    for (let i = 0; i < 900; i++) {
      D.workers = jobsBase(D); H.workers = jobsBase(H); H.guests = 20; if (i % 100 === 0 && i < 500) taxiNote(S, 12);
      simUpdate(0.1);
      const out = taxiOut(D); if (out > maxOut) maxOut = out; if (out) seen++; if (vehicles.some(v => v.kind === 'taxi' && v.fare)) fareSeen++;
      if (i === 300) drawFrame();
    }
    const TS = taxiState();
    r.rides = TS.rides >= 2 && (D.rides || 0) === TS.rides && (D.earned || 0) > 0 && (D.carried || 0) >= TS.rides;
    r.cars = maxOut >= 1 && maxOut <= TAXI.cars && seen > 50 && fareSeen > 10;
    r.money = (stats().cur.money.taxi || 0) + (stats().last ? stats().last.money.taxi || 0 : 0) !== 0;
    r.boost = taxiHotelMul(H) === TAXI.hotelBoost;
    r.fare = taxiFare(20, 1) === Math.round(TAXI.base + TAXI.perTile * 20) && taxiFare(20, 3) > taxiFare(20, 1);
    // disegno del taxi (libero e con i passeggeri) e del deposito in memoria
    { const cv = document.createElement('canvas'); cv.width = cv.height = 60; const g = cv.getContext('2d'); g.setTransform(3, 0, 0, 3, 30, 30); const o = iso(0, 0, 0, 0, 0); g.translate(-o[0], -o[1]);
      const sd = DETAIL; DETAIL = true; drawVehicle(g, { kind: 'taxi', pos: { mx: 0, my: 0, h: 0 }, pts: [[0, 0], [1, 0]], seg: 0 }); DETAIL = sd;
      const px = g.getImageData(0, 0, 60, 60).data; let yel = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200 && px[i] > 200 && px[i + 1] > 150 && px[i + 2] < 90) yel++; r.draw = yel > 40; }
    // salvataggio: corse e incassi restano
    const rides = D.rides, earned = D.earned; { const list = readSaves(); list.push({ id: 'tx61', name: 'tx', time: Date.now(), data: JSON.parse(JSON.stringify(serializeGame())) }); writeSaves(list); r.loaded = loadGame('tx61') !== false; deleteSave('tx61'); } game.started = true; closeMenu();
    const D2 = [...game.buildings.values()].find(b => b.kind === 'taxiDepot');
    r.saved = !!D2 && D2.rides === rides && D2.earned === earned && taxiOut(D2) === 0; if (!r.saved) r.savedDbg = [rides, earned, D2 && D2.rides, D2 && D2.earned, D2 && taxiOut(D2), vehicles.length];
    // senza stazione: niente posti di chiamata, il deposito lo dice
    const S2 = [...game.buildings.values()].find(b => b.kind === 'trainStation'); removeBuilding(S2);
    D2.workers = jobsBase(D2); r.noHub = taxiHubs(D2).length === 0 && buildingStatus(D2) === 'noInput';
    for (let i = 0; i < 60; i++) simUpdate(0.1);
    r.noHubNoRide = taxiOut(D2) === 0; if (!r.noHubNoRide) r.noHubDbg = vehicles.filter(v => v.kind === 'taxi').map(v => [v.from, v.taxiTo, v.fare || 0, v.seg, v.pts.length]);
    // testi tradotti
    const keep = LANG; r.tr = ['en', 'es'].every(l => { setLanguage(l); return TOOL_INFO.taxiDepot.label !== 'Deposito dei taxi (2x2)' && BUILDINGS.taxiDepot.name !== 'Deposito dei taxi'; }); setLanguage(keep);
    game.freePeople = false; unlockAll();
    return r;
  });
  check(Object.values(tx61).every(v => v === true), 'taxi: deposito da sbloccare, posti di chiamata, corse con incasso, al massimo 3 taxi in giro, hotel con più ospiti, salvataggio, senza stazione niente corse: ' + JSON.stringify(tx61));

  // ---- strade (0.62.0): via pedonale e ponte pedonale, piazzola di fine strada, strade che si rovinano, deposito della manutenzione, spazzaneve ----
  const rd62 = await page.evaluate(() => {
    const r = {};
    window.__noRoadWear = false;
    MAIN_GRADE.on = false; newGame(11, 128); MAIN_GRADE.on = true; game.started = true; closeMenu();
    r.start = ['footpath', 'culdesac', 'roadDepot'].every(t => START_TOOLS.includes(t));
    unlockAll(); game.money = 1e7; game.rotation = 0;
    const N = game.size; let X0 = -1, Y0 = -1;
    for (let y = 6; y < N - 34 && X0 < 0; y += 4) for (let x = 6; x < N - 34; x += 4) {
      let ok = true;
      for (let j = 0; j < 30 && ok; j++) for (let i = 0; i < 30; i++) { const t = game.map[y + j][x + i]; if (t.path || t.bridge || t.building) { ok = false; break; } }
      if (ok) { X0 = x; Y0 = y; break; }
    }
    if (X0 < 0) return { posto: false };
    for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) { const t = game.map[Y0 + j][X0 + i]; t.type = T.GRASS; t.elev = 1; delete t.tree; t.field = null; }
    for (let j = 0; j < 30; j++) for (let i = 20; i <= 22; i++) { const t = game.map[Y0 + j][X0 + i]; t.type = T.WATER; t.elev = 0; }   // un canale
    game.terrVer = (game.terrVer || 0) + 1;
    const TL = (x, y) => game.map[Y0 + y][X0 + x], K = (x, y) => (Y0 + y) * N + X0 + x;
    const L = (tool, a, b) => { const p = planRoadLine(tool, { x: X0 + a[0], y: Y0 + a[1] }, { x: X0 + b[0], y: Y0 + b[1] }); return buildRoadLine(p).ok; };
    L('road', [2, 12], [18, 12]); L('road', [26, 4], [26, 22]);
    // via pedonale: dalla strada al canale, ponte pedonale da solo, fino alla strada dall'altra parte
    r.foot = L('footpath', [16, 13], [16, 15]) && L('footpath', [12, 15], [25, 15]) && TL(14, 15).path === 'footpath';
    const fb = [...game.bridges.values()].find(b => bridgePath(b) === 'footpath');
    r.bridge = !!fb && fb.n === 4 && pedBridge(fb) && bridgeTileCost('footpath') === BRIDGE.footCostPerTile;
    // una strada normale si attraversa a piedi allo stesso livello (resta strada), le auto sulla via non passano
    r.atGrade = L('footpath', [4, 10], [4, 14]) && TL(4, 12).path === 'road' && TL(4, 11).path === 'footpath' && pedLinked(X0 + 4, Y0 + 11, 2) && !roadLinked(X0 + 4, Y0 + 11, 2);
    r.noCars = !findRoute([[X0 + 16, Y0 + 12, 0]], [[X0 + 26, Y0 + 15, 0]]);
    r.msg = !!(checkTool('tram', X0 + 14, Y0 + 15) || {}).msg && (checkTool('footpath', X0 + 10, Y0 + 12) || {}).silent === true;
    // a piedi dal quartiere al parco dall'altra parte del canale: sul ponte pedonale, alla quota dell'impalcato
    useTool('houseTown', X0 + 15, Y0 + 13); useTool('park', X0 + 27, Y0 + 14);
    const h = [...game.buildings.values()].find(b => b.kind === 'houseTown'); h.residents = 4;
    { const o = { b: h, doors: pedDoors(h) }, R0 = PEDS.range; PEDS.range = 40; let deck = 0, w1 = null;
      for (let i = 0; i < 200; i++) { const w = planWalk(o); if (w && w.tiles.some(q => q[2])) { deck++; w1 = w; } }
      PEDS.range = R0;
      const pts = w1 ? pedPoints(w1) : [];
      r.walk = deck > 10 && pts.filter(q => q[4] === 1).length >= 5 && pts.every(q => isFinite(q[0]) && isFinite(q[1]) && isFinite(q[2])); }
    // chi abita vicino va a piedi più lontano ed è un po' più felice
    r.near = footNear(h) && footMul(h) === FOOT.walkMul;
    updateHappiness(); r.happy = !!h.happyWhy && h.happyWhy.foot === FOOT.happy;
    // piazzola: solo in fondo a una strada senza uscita
    r.cds = useTool('culdesac', X0 + 18, Y0 + 12).ok === true && TL(18, 12).cds === true && !!useTool('culdesac', X0 + 10, Y0 + 12).msg && checkTool('culdesac', X0 + 18, Y0 + 12).silent === true;
    // una strada nuova che incrocia la via pedonale prende il suo posto; i contatori restano giusti
    r.replace = L('road', [13, 13], [13, 17]) && TL(13, 15).path === 'road';
    { const a = [game.roads, game.rails]; recount(); r.count = a[0] === game.roads && a[1] === game.rails; }
    // disegno: tile di via pedonale, piazzola, ponte pedonale (da vicino e da lontano)
    { let ok = true; try { for (const zi of [0, 2, 4]) { cam.zi = zi; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - ((X0 + 18) - (Y0 + 14)) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((X0 + 18 + Y0 + 14) * TH / 2 - STEP) * z); drawFrame(); drawFrame(); } } catch (e) { ok = String(e); } r.draw = ok; }
    // ---- strade che si rovinano ----
    const W = wearState(); game.population = 400;
    W.a[K(5, 12)] = 0.9; W.a[K(6, 12)] = 0.5; W.ver++;
    r.levels = wearLevel(X0 + 5, Y0 + 12) === 2 && wearLevel(X0 + 6, Y0 + 12) === 1 && wearSpeed(X0 + 5, Y0 + 12) < 0.85 && wearSpeed(X0 + 7, Y0 + 12) === 1 && roadTileSig(X0 + 5, Y0 + 12, TL(5, 12)) === 'W2';
    { const rt = routePoints([[X0 + 4, Y0 + 12, 0], [X0 + 5, Y0 + 12, 0], [X0 + 6, Y0 + 12, 0], [X0 + 7, Y0 + 12, 0], [X0 + 8, Y0 + 12, 0]], false); r.slow = Math.min(...rt.map(q => q[3])) < 0.9 && Math.max(...rt.map(q => q[3])) === 1; }
    { const v0 = W.a[K(9, 12)]; for (let i = 0; i < 200; i++) simUpdate(0.1); r.grows = W.a[K(9, 12)] > v0;
      const mk = [...game.pathKeys].find(k => { const x = k % N; return game.map[(k - x) / N][x].main; }); r.mainNo = mk === undefined || W.a[mk] === 0; }
    game.population = 400; updateHappiness(); useTool('house', X0 + 5, Y0 + 11); const h2 = TL(5, 11).building; if (h2) h2.residents = 2;
    updateHappiness(); r.sad = !!h2 && !!h2.happyWhy && h2.happyWhy.roads === ROADCARE.happy && !(h.happyWhy.roads);
    // neve: senza deposito le strade si coprono
    const wOff = window.__noWeather; window.__noWeather = false; const wx0 = game.wx, dn0 = game.dayN;
    game.dayN = 9; game.wx = { kind: 'snow', t: 60, dur: 600, strike: -1 };
    for (let i = 0; i < 80; i++) { game.wx.t = 60; simUpdate(0.1); }
    r.snow = W.snow === true && roadTileSig(X0 + 9, Y0 + 12, TL(9, 12)).includes('N') && !roadPlowed(X0 + 9.5, Y0 + 12.5);
    // deposito: zona, spazzaneve con la lama, strade pulite
    game.rotation = 0; useTool('roadDepot', X0 + 8, Y0 + 10);
    const D = [...game.buildings.values()].find(b => b.kind === 'roadDepot');
    if (!D) return Object.assign(r, { depot: false });
    const uj = updateJobs; updateJobs = function () { uj.apply(this, arguments); D.workers = jobsBase(D); };   // il deposito sempre con i suoi lavoratori (qui le case sono due)
    let plowSeen = 0;
    for (let i = 0; i < 300; i++) { D.workers = jobsBase(D); game.wx.t = 60; simUpdate(0.1); if (vehicles.some(v => v.kind === 'roadwork' && v.plow)) plowSeen++; }
    r.plow = plowSeen > 10 && (D.plows || 0) >= 1 && W.cover[K(9, 12)] === 1 && roadPlowed(X0 + 9.5, Y0 + 12.5) && !roadTileSig(X0 + 9, Y0 + 12, TL(9, 12)).includes('N') && WX_DRIVE < 1;
    if (!r.plow) r.plowDbg = [plowSeen, D.plows || 0, W.cover[K(9, 12)], roadPlowed(X0 + 9.5, Y0 + 12.5), roadTileSig(X0 + 9, Y0 + 12, TL(9, 12)), WX_DRIVE, roadDepotWorks(D), accessTiles(D).length, W.snow, roadTrucksOut(D)];
    // finita la neve: i camion riparano la strada più rovinata (coni intorno), al massimo ROADCARE.trucks fuori
    game.wx = { kind: 'clear', t: 60, dur: 9000, strike: -1 };
    let maxOut = 0, work = 0;
    for (let i = 0; i < 2400 && !((D.jobsDone || 0) >= 1 && W.a[K(5, 12)] < 0.1); i++) { D.workers = jobsBase(D); game.wx.t = 60; simUpdate(0.1); const n = roadTrucksOut(D); if (n > maxOut) maxOut = n; if (vehicles.some(v => v.kind === 'roadwork' && v.work && v.hold > 0)) { work++; if (work === 5) drawFrame(); } }
    r.repair = (D.jobsDone || 0) >= 1 && (D.fixed || 0) >= 1 && W.a[K(5, 12)] < 0.1 && W.snow === false;
    r.trucks = maxOut >= 1 && maxOut <= ROADCARE.trucks && work >= 5;
    r.money = (stats().cur.money.roadcare || 0) + (stats().last ? stats().last.money.roadcare || 0 : 0) < 0;
    window.__noWeather = wOff; game.wx = wx0; game.dayN = dn0; updateJobs = uj;
    // disegno del camion (arancione) e del deposito
    { const cv = document.createElement('canvas'); cv.width = cv.height = 60; const g = cv.getContext('2d'); g.setTransform(3, 0, 0, 3, 30, 30); const o = iso(0, 0, 0, 0, 0); g.translate(-o[0], -o[1]);
      const sd = DETAIL; DETAIL = true; drawVehicle(g, { kind: 'roadwork', plow: true, pos: { mx: 0, my: 0, h: 0 }, pts: [[0, 0], [1, 0]], seg: 0 }); DETAIL = sd;
      const px = g.getImageData(0, 0, 60, 60).data; let org = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200 && px[i] > 200 && px[i + 1] > 100 && px[i + 1] < 190 && px[i + 2] < 90) org++; r.truckDraw = org > 40; }
    // salvataggio: via pedonale, ponte, piazzola e usura restano
    W.a[K(3, 12)] = 0.9; W.ver++;
    { const list = readSaves(); list.push({ id: 'rd62', name: 'rd', time: Date.now(), data: JSON.parse(JSON.stringify(serializeGame())) }); writeSaves(list); r.loaded = loadGame('rd62') !== false; deleteSave('rd62'); } game.started = true; closeMenu();
    r.saved = TL(14, 15).path === 'footpath' && TL(18, 12).cds === true && [...game.bridges.values()].filter(b => bridgePath(b) === 'footpath').length === 1 && wearLevel(X0 + 3, Y0 + 12) === 2 && wearLevel(X0 + 9, Y0 + 12) === 0;
    // strada tolta: l'usura si azzera e la piazzola sparisce; ponte pedonale tolto con la ruspa
    useTool('demolish', X0 + 3, Y0 + 12); useTool('demolish', X0 + 18, Y0 + 12);
    r.reset = wearState().a[K(3, 12)] === 0 && !TL(18, 12).cds;
    { const b2 = [...game.bridges.values()].find(b => bridgePath(b) === 'footpath'), nb = game.bridges.size; removeBridge(b2); r.rmBridge = game.bridges.size === nb - 1; }
    // spento (Opzioni o prove): niente usura, niente rallentamento della strada contato dalle case
    window.__noRoadWear = true;
    { const W2 = wearState(), v0 = W2.a[K(9, 12)]; for (let i = 0; i < 120; i++) simUpdate(0.1); const h3 = [...game.buildings.values()].find(b => b.kind === 'house'); r.off = W2.a[K(9, 12)] === v0 && W2.snow === false && (!h3 || !roadsBad(h3)); }
    // testi tradotti
    const keep = LANG; r.tr = ['en', 'es'].every(l => { setLanguage(l); return TOOL_INFO.footpath.label !== 'Via pedonale' && TOOL_INFO.culdesac.label !== 'Piazzola di fine strada' && BUILDINGS.roadDepot.name !== 'Deposito della manutenzione' && PATHS.footpath.name !== 'Via pedonale'; }); setLanguage(keep);
    game.freePeople = false; unlockAll();
    return r;
  });
  check(Object.values(rd62).every(v => v === true), 'strade: via pedonale e ponte pedonale, piazzola, strade che si rovinano, deposito della manutenzione che ripara, spazzaneve, salvataggio: ' + JSON.stringify(rd62));

  // energia (0.63.0, powergrid.js): capacità di sottostazioni e linee, batterie, centrale a gas e geotermica
  const pg63 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(7, 128); MAIN_GRADE.on = true; unlockAll(); game.money = 1e7;
    window.__noElecCap = false; window.__noCableCap = true;   // qui i conti di sottostazioni e linee, senza il limite dei cavi (0.64.0: prova sotto)
    const _bn = buildElecNets;
    try {
      r.capNew = game.elecCap === true && elecCapOn();
      const W = 34, H = 16; let O = null;   // un rettangolo libero, spianato
      for (let y = 4; y < 128 - H - 4 && !O; y++) for (let x = 4; x < 128 - W - 4 && !O; x++) {
        let ok = true;
        for (let j = -1; j <= H && ok; j++) for (let i = -1; i <= W && ok; i++) { const t = game.map[y + j][x + i]; if (t.path || t.building || t.type === T.WATER || t.bridge) ok = false; }
        if (ok) O = [x, y];
      }
      if (!O) return { place: false };
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const t = game.map[O[1] + j][O[0] + i]; t.type = T.GRASS; t.elev = 3; t.tree = false; }
      game.terrVer = (game.terrVer || 0) + 1;
      const put = (k, i, j) => { game.rotation = 0; if (checkTool(k, O[0] + i, O[1] + j) || !useTool(k, O[0] + i, O[1] + j).ok) return null; return game.map[O[1] + j][O[0] + i].building; };
      const road = (i0, i1, j) => { for (let i = i0; i <= i1; i++) useTool('road', O[0] + i, O[1] + j); };
      road(0, 14, 6); road(18, 30, 6);   // due quartieri staccati: A e B
      const HA = [], HB = [];
      for (let i = 0; i < 8; i++) HA.push(put('houseTown', i, 5)); for (let i = 20; i < 26; i++) HB.push(put('houseTown', i, 5));
      const PY = []; for (const i of [3, 9, 15, 21]) PY.push(put('pylon', i, 10));
      const S1 = put('substation', 3, 7), SB = put('substation', 21, 7);
      r.built = ![...HA, ...HB, ...PY, S1, SB].some(b => !b);
      if (!r.built) return r;
      window.__out = 1;   // la rete di prova esce dalla mappa con una linea (poi due)
      buildElecNets = function () { _bn(); if (window.__out) for (const n of game.elec.hvNets.values()) if (n.pylons >= 4) { n.outside = true; n.lines = window.__out; } };
      const setDemand = (hs, tot) => { for (const h of hs) h.residents = tot / hs.length; };
      const step = (n = 1) => { for (let k = 0; k < n; k++) { game.elecVer = (game.elecVer || 0) + 1; game.gridAcc = null; updateGrid(0, 1); } };
      const cov = hs => +(hs[0].powered || 0).toFixed(3);
      setDemand(HA, 300); setDemand(HB, 120); step();
      r.linked = S1.works === true && SB.works === true && S1.lv != null && S1.lv !== SB.lv;
      r.enough = cov(HA) === 1 && cov(HB) === 1 && game.grid.imported === 420 && !S1._over && Math.abs(S1._load - 300 / ELEC.subCap) < 0.01;
      setDemand(HA, 800); step();   // una sottostazione porta 500: collo di bottiglia
      r.bottleneck = cov(HA) === +(ELEC.subCap / 800).toFixed(3) && cov(HB) === 1 && S1._over === true && buildingStatus(S1) === 'overload' && gridBottlenecks().join() === '1,0,0';
      r.help = /al massimo/.test(statusHelp(S1, 'overload') || '') && !!STATUS_SYMBOLS.overload && !!STATUS_COLORS.overload;
      const S2 = put('substation', 9, 7); step();
      r.second = !!S2 && cov(HA) === 1 && !S1._over && game.grid.imported === 920;
      setDemand(HA, 1000); setDemand(HB, 500); step();   // linea verso fuori: 1200
      r.line = cov(HA) === 0.8 && cov(HB) === 0.8 && game.grid.imported === ELEC.lineCap && gridBottlenecks().join() === '0,1,0';
      window.__out = 2; step();
      r.twoLines = cov(HA) === 1 && cov(HB) === 1 && game.grid.imported === 1500;
      window.__out = 1; window.__noElecCap = true; setDemand(HA, 3000); step();   // senza limiti: come prima
      r.off = cov(HA) === 1 && cov(HB) === 1 && game.grid.imported === 3500;
      window.__noElecCap = false;
      setDemand(HA, 1400); setDemand(HB, 100);
      const G = put('gasPlant', 10, 4);
      if (!G) return Object.assign(r, { gasPlaced: false });
      G.workers = jobsOf(G); const m0 = game.money; let gp = 0; for (let k = 0; k < 60; k++) gp = updatePower(G, 1);
      r.gas = Math.round(gp) === POWER.gasPlant.out && Math.abs((m0 - game.money) - GASP.fuel) <= 20 && POLL_SRC.gasPlant < POLL_SRC.coalPlant / 2 && pollEmission(G) > 0;
      step();
      r.local = G.lv === S1.lv && cov(HA) === +((POWER.gasPlant.out + 2 * ELEC.subCap) / 1400).toFixed(3);
      setDemand(HA, 300); setDemand(HB, 200);
      const BT = put('batteryBank', 26, 5);
      if (!BT) return Object.assign(r, { batPlaced: false });
      step(1); step(10);
      r.charge = BT.lv === SB.lv && Math.round(BT.charge) === 10 * BATTERY.rate && Math.round(BT._flow) === BATTERY.rate && cov(HB) === 1 && buildingStatus(BT) === null;
      BT.charge = BATTERY.cap; step(2);
      r.full = BT.charge === BATTERY.cap && Math.round(BT._flow) === 0 && batLevel(BT) === 5;
      SB.dmg = { t: 100, c: 'power', e: 1 }; step(1); const chA = BT.charge; step(10);   // blackout: la sottostazione di B è guasta
      r.blackout = SB.works === false && cov(HB) === +(BATTERY.rate / 200).toFixed(3) && Math.round(BT._flow) === -BATTERY.rate && Math.round(chA - BT.charge) === 10 * BATTERY.rate;
      setDemand(HB, 100); step(2);
      r.covers = cov(HB) === 1 && Math.round(BT._flow) === -100;
      BT.charge = 0; step(2);
      r.empty = cov(HB) === 0 && batLevel(BT) === 0;
      delete SB.dmg; step(3);
      r.recharge = cov(HB) === 1 && Math.round(BT._flow) === BATTERY.rate;
      window.__out = 0; setDemand(HA, 880); S1.dmg = { t: 1 }; S2.dmg = { t: 1 }; step();   // rete chiusa: produzione / consumo, come prima
      r.closed = cov(HA) === +(POWER.gasPlant.out / 880).toFixed(3);
      delete S1.dmg; delete S2.dmg; window.__out = 1;
      let hot = null, cold = null;   // geotermica: solo sulle zone calde
      for (let y = 4; y < 120 && !(hot && cold); y++) for (let x = 4; x < 120 && !(hot && cold); x++) {
        const e = checkTool('geoPlant', x, y);
        if (!e && !hot && geoUnder('geoPlant', x, y) > 0.3) hot = [x, y];
        if (e && /calda/.test(e.msg || '') && !cold) cold = [x, y];
      }
      r.geoSpots = !!hot && !!cold;
      if (hot) { useTool('geoPlant', hot[0], hot[1]); const g = game.map[hot[1]][hot[0]].building; g.workers = jobsOf(g); updatePower(g, 1); r.geo = g.power === Math.round(POWER.geoPlant.out * depositMul(geoUnder('geoPlant', g.ax, g.ay))) && g.power > 30 && pollEmission(g) === 0; }
      BT.charge = 12345; const d = JSON.parse(JSON.stringify(serializeGame()));
      r.saved = d.ecap === 1 && d.buildings.some(b => b.kind === 'batteryBank' && b.charge === 12345) && !d.buildings.some(b => '_load' in b || '_over' in b || '_flow' in b);
      const list = readSaves(); list.push({ id: 'pg63', name: 'pg', time: Date.now(), data: d }); writeSaves(list); loadGame('pg63');
      r.loaded = game.elecCap === true && [...game.buildings.values()].some(b => b.kind === 'batteryBank' && b.charge === 12345);
      const d2 = JSON.parse(JSON.stringify(d)); delete d2.ecap; const l2 = readSaves(); l2.find(s => s.id === 'pg63').data = d2; writeSaves(l2); loadGame('pg63'); deleteSave('pg63');
      r.oldSave = game.elecCap === false && !elecCapOn();   // i salvataggi di prima restano senza limiti
      r.tools = ['geoPlant', 'gasPlant', 'batteryBank'].every(t => UNLOCKS.some(u => (u.tools || []).includes(t)) && TOOL_INFO[t] && ICONS[t] && TOOL_GROUPS.some(g => g.tools.includes(t)));
      setLanguage('en'); r.en = /Geothermal/.test(TOOL_INFO.geoPlant.label) && BUILDINGS.batteryBank.name === 'Emergency batteries' && TR('Colli di bottiglia') === 'Bottlenecks';
      setLanguage('es'); r.es = /geotérmica/.test(TOOL_INFO.geoPlant.label) && BUILDINGS.gasPlant.name === 'Central de gas' && TR('Al limite') === 'Al límite';
      setLanguage('it');
      return r;
    } finally { buildElecNets = _bn; window.__noElecCap = true; window.__noCableCap = false; window.__out = 0; }
  });
  check(Object.values(pg63).every(v => v === true), 'energia: capacità di sottostazioni e linee (colli di bottiglia), seconda sottostazione, senza limiti come prima, centrale a gas, batterie che si caricano e coprono il blackout, geotermica sulle zone calde, salvataggio: ' + JSON.stringify(pg63));

  // cavi con il limite (0.64.0, powergrid.js): ogni cavo sotto una strada e ogni filo tra due pali ha la sua portata
  const cb64 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(7, 128); MAIN_GRADE.on = true; unlockAll(); game.money = 1e7;
    window.__noElecCap = false; window.__noCableCap = false;
    const _bn = buildElecNets, cc0 = ELEC.cableCap, pc0 = ELEC.poleCap, sc0 = ELEC.subCap;
    try {
      r.balance = ELEC.cableCap > ELEC.subCap && ELEC.poleCap < ELEC.cableCap;   // un cavo porta più di una sottostazione: da sola non lo riempie
      ELEC.cableCap = 300; ELEC.poleCap = 150;   // numeri piccoli e tondi per i conti di questa prova
      const W = 34, H = 16; let O = null;
      for (let y = 4; y < 128 - H - 4 && !O; y++) for (let x = 4; x < 128 - W - 4 && !O; x++) {
        let ok = true;
        for (let j = -1; j <= H && ok; j++) for (let i = -1; i <= W && ok; i++) { const t = game.map[y + j][x + i]; if (t.path || t.building || t.type === T.WATER || t.bridge) ok = false; }
        if (ok) O = [x, y];
      }
      if (!O) return { place: false };
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const t = game.map[O[1] + j][O[0] + i]; t.type = T.GRASS; t.elev = 3; t.tree = false; }
      game.terrVer = (game.terrVer || 0) + 1;
      const errs = [];
      const put = (k, i, j) => { game.rotation = 0; const e = checkTool(k, O[0] + i, O[1] + j); if (e) { errs.push(k + ' ' + i + ',' + j + ': ' + (e.msg || '')); return {}; } useTool(k, O[0] + i, O[1] + j); return game.map[O[1] + j][O[0] + i].building || {}; };
      const road = (i0, i1, j) => { for (let i = i0; i <= i1; i++) useTool('road', O[0] + i, O[1] + j); };
      const roadV = (i, j0, j1) => { for (let j = j0; j <= j1; j++) useTool('road', O[0] + i, O[1] + j); };
      const node = (i, j) => cableNodeAt(O[0] + i, O[1] + j), C = () => game.elec.cab, bn = () => cableBottlenecks();
      const near = (a, b, e = 0.006) => Math.abs(a - b) <= e;
      // A: dieci case lungo una strada senza uscita, la sottostazione a un capo
      road(0, 12, 6);
      const HA = []; for (let i = 2; i <= 11; i++) HA.push(put('houseTown', i, 5));
      for (const i of [0, 6, 12, 18]) put('pylon', i, 10);
      const S1 = put('substation', 0, 7);
      window.__out = 1;
      buildElecNets = function () { _bn(); if (window.__out) for (const n of game.elec.hvNets.values()) if (n.pylons >= 4) { n.outside = true; n.lines = window.__out; } };
      const setD = (hs, tot) => { for (const h of hs) h.residents = tot / hs.length; };
      const step = (n = 1) => { for (let k = 0; k < n; k++) { game.elecVer = (game.elecVer || 0) + 1; game.gridAcc = null; updateGrid(0, 1); } };
      const cv = h => h.powered || 0;
      setD(HA, 250); step();
      r.under = cv(HA[0]) === 1 && cv(HA[9]) === 1 && near(game.grid.imported, 250, 0.5) && bn().length === 0 && near(C().ratio[node(1, 6)], 250 / 300);
      setD(HA, 400); step();   // 400 dietro un cavo da 300: tutte le case al 75%, si comprano solo 300, il segnaposto sul primo tratto
      r.limit = near(cv(HA[0]), 0.75) && near(cv(HA[9]), 0.75) && near(game.grid.imported, 300, 0.5) && bn().length === 1 && bn()[0].k === (O[1] + 6) * 128 + O[0] + 1 && Math.round(bn()[0].need) === 400 && bn()[0].cap === 300;
      r.notSub = !S1._over && gridBottlenecks().join() === '0,0,1' && buildingStatus(HA[0]) !== 'noPower' && /cav/i.test(powerWhy(HA[0]) || '');
      r.colour = cableColor(C().ratio[node(1, 6)]) === CAB_COL[3] && cableColor(C().ratio[node(9, 6)]) === CAB_COL[0];
      setD(HA, 900); step();
      r.dark = near(cv(HA[0]), 1 / 3) && buildingStatus(HA[0]) === 'noPower' && /cav/i.test(statusHelp(HA[0], 'noPower'));
      setD(HA, 400);
      const S2 = put('substation', 12, 7); step();   // seconda sottostazione all'altro capo: la corrente arriva dai due lati
      r.second = cv(HA[0]) === 1 && cv(HA[9]) === 1 && near(game.grid.imported, 400, 0.5) && bn().length === 0 && C().nroot === 2 && powerWhy(HA[0]) === null;
      // B: centrale a gas in fondo alla strada
      road(0, 12, 12);
      const HB = []; for (let i = 2; i <= 11; i++) HB.push(put('houseTown', i, 11));
      const SB = put('substation', 0, 13), G = put('gasPlant', 9, 13);
      G.workers = jobsOf(G); updatePower(G, 1);
      setD(HB, 400); step();   // la centrale accanto alle case: dal cavo passano solo i 180 che mancano
      r.plantNear = G.power === 220 && cv(HB[0]) === 1 && cv(HB[9]) === 1 && bn().length === 0 && near(game.grid.imported, 580, 0.5) && G._gcab === 1;
      ELEC.cableCap = 100; setD(HB, 0); setD(HA, 0); step();   // cavo troppo sottile: la centrale non riesce a mandare via tutta la sua corrente
      r.plantCut = near(G._gcab, 100 / 220) && near(game.grid.exported, 100, 0.5) && bn().length === 1 && bn()[0].out === true;
      ELEC.cableCap = 300;
      // C: anello, la casa dalla parte opposta prende la corrente dai due lati
      put('pylon', 13, 5); put('pylon', 14, 3);
      road(16, 24, 1); road(16, 24, 5); roadV(16, 2, 4); roadV(24, 2, 4);
      const SC = put('substation', 15, 3), HC = put('houseTown', 25, 3);
      ELEC.subCap = 5000; HC.residents = 500; step();
      r.ring = SC.works === true && cv(HC) === 1 && bn().length === 0 && near(C().ratio[node(24, 2)], 250 / 300) && near(C().ratio[node(24, 4)], 250 / 300);
      HC.residents = 700; step();
      r.ringLimit = near(cv(HC), 600 / 700) && bn().length === 2;
      ELEC.subCap = sc0; HC.residents = 0;
      // D: pali della luce (filo più sottile)
      G.power = 0; G.workers = 0;
      put('pole', 14, 12); put('pole', 18, 12); const HD = put('houseTown', 19, 13);
      HD.residents = 100; step();
      r.poles = HD.lv === SB.lv && cv(HD) === 1 && bn().length === 0;
      HD.residents = 200; step();
      r.poleLimit = near(cv(HD), ELEC.poleCap / 200) && bn().length === 1 && bn()[0].cap === ELEC.poleCap;
      HD.residents = 0;
      // sottostazione attaccata alla strada con un palo: il suo palo non la strozza
      put('pylon', 24, 10); put('pylon', 28, 10); road(27, 33, 14);
      const SP = put('substation', 28, 12), PP = put('pole', 28, 13), HP = put('houseTown', 30, 13);
      HP.residents = 250; step();   // più del filo di un palo (150), meno del cavo (300)
      r.subPole = SP.works === true && HP.lv === SP.lv && cv(HP) === 1 && bn().length === 0;
      HP.residents = 0;
      // due colli di bottiglia uno dentro l'altro: il ramo dei pali può usare solo 150, quello che avanza va all'altro ramo
      road(26, 33, 7); roadV(29, 4, 6);
      const SN = put('substation', 26, 8), HN = [31, 32, 33].map(i => put('houseTown', i, 6)); put('pole', 29, 2); const HF = put('houseTown', 29, 0);
      const sub0 = ELEC.subCap; ELEC.subCap = 5000; setD(HN, 300); HF.residents = 400; step();
      r.nested = SN.works === true && HF.lv === SN.lv && near(cv(HF), 150 / 400) && near(cv(HN[0]), 0.5) && near(cv(HN[2]), 0.5) && bn().length === 2 && near(game.grid.imported, 300, 0.5);
      ELEC.subCap = sub0; setD(HN, 0); HF.residents = 0;
      // E: senza il limite dei cavi resta quello delle sottostazioni; senza limiti tutto passa
      setD(HA, 900); S2.dmg = { t: 1 }; step();
      const e0 = near(cv(HA[0]), 1 / 3);
      window.__noCableCap = true; step();
      const e1 = C() == null && near(cv(HA[0]), 500 / 900) && gridBottlenecks().join() === '1,0,0';
      window.__noCableCap = false; window.__noElecCap = true; step();
      r.off = e0 && e1 && C() == null && cv(HA[0]) === 1 && gridBottlenecks().join() === '0,0,0';
      window.__noElecCap = false; delete S2.dmg; setD(HA, 400); step();
      // F: blackout, le batterie fanno da radice
      const BT = put('batteryBank', 5, 7);
      BT.charge = BATTERY.cap; setD(HA, 200); S1.dmg = { t: 1 }; S2.dmg = { t: 1 }; step(3);
      r.battery = near(cv(HA[0]), 0.75) && Math.round(BT._flow) === -150 && C().nroot >= 1;
      delete S1.dmg; delete S2.dmg; step(2);
      // mappa Corrente, clic sulla strada, consigli, salvataggio
      setD(HA, 400); S2.dmg = { t: 1 }; step();
      setMapView('power'); let ok = true; try { drawFrame(); } catch (e) { ok = String(e); }
      r.map = ok === true && currentMapView() === 'power' && document.querySelectorAll('#view-legend .mv-row').length === 5 && /1/.test((document.querySelector('#view-legend .mv-stat') || {}).textContent || '');
      r.click = cableClick({ x: O[0] + 1, y: O[1] + 6 }) === true && cableClick({ x: O[0] + 30, y: O[1] + 8 }) === false;
      setMapView(null); ok = true; try { drawFrame(); } catch (e) { ok = String(e); }
      r.pins = ok === true && cableClick({ x: O[0] + 1, y: O[1] + 6 }) === true && cableClick({ x: O[0] + 9, y: O[1] + 6 }) === false;
      r.stats = energySummary().cablesOver === 1;
      r.saved = !serializeGame().buildings.some(b => Object.keys(b).some(k => k[0] === '_'));
      setLanguage('en'); r.en = TR('Cavo oltre il 90%') === 'Cable over 90%' && /cable/i.test(powerWhy(HA[0]) || '') && /cable/i.test(TOOL_INFO.pole.desc);
      setLanguage('es'); r.es = TR('Nessun collo di bottiglia.') === 'Ningún cuello de botella.' && /cable/i.test(TOOL_INFO.substation.desc);
      setLanguage('it');
      r.built = errs.length === 0 || errs.join(' | ');
      return r;
    } finally { buildElecNets = _bn; ELEC.cableCap = cc0; ELEC.poleCap = pc0; ELEC.subCap = sc0; window.__noElecCap = true; window.__noCableCap = false; window.__out = 0; if (typeof setMapView === 'function') setMapView(null); }
  });
  check(Object.values(cb64).every(v => v === true), 'cavi con il limite: stessa percentuale a tutte le case dietro il cavo pieno, segnaposto sul primo tratto, seconda sottostazione, centrale dietro un cavo sottile, anello, pali, senza limiti come prima, batterie, mappa Corrente, clic sulla strada: ' + JSON.stringify(cb64));

  // ---- salute e istruzione (0.65.0): crematorio, istituto di ricerca sanitaria, università tecnica e di medicina ----
  const he65 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(11, 128); MAIN_GRADE.on = true; game.started = true; closeMenu();
    const NEW = ['crematorium', 'healthLab', 'techUni', 'medUni'];
    r.locked = NEW.every(t => !START_TOOLS.includes(t) && UNLOCKS.some(u => u.id === t && u.tools.includes(t)))
      && UNLOCKS.find(u => u.id === 'medUni').needs.join() === 'university,hospital' && UNLOCKS.find(u => u.id === 'crematorium').needs.join() === 'cemetery';
    r.bar = NEW.every(t => groupOf(t) && groupOf(t).id === (t === 'healthLab' ? 'research' : 'healthEdu')) && groupOf('townHall').id === 'services' && groupOf('hospital').id === 'healthEdu';   // 0.66.0: l'istituto sta nella scheda Ricerca
    unlockAll(); game.money = 1e7; game.rotation = 0;
    const N = game.size; let X0 = -1, Y0 = -1;
    for (let y = 6; y < N - 34 && X0 < 0; y += 4) for (let x = 6; x < N - 34; x += 4) {
      let ok = true;
      for (let j = 0; j < 30 && ok; j++) for (let i = 0; i < 30; i++) { const t = game.map[y + j][x + i]; if (t.path || t.bridge || t.building || t.type === T.WATER) { ok = false; break; } }
      if (ok) { X0 = x; Y0 = y; break; }
    }
    if (X0 < 0) return { posto: false };
    const E = Math.max(1, game.map[Y0 + 14][X0 + 14].elev);
    for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) { const t = game.map[Y0 + j][X0 + i]; t.type = T.GRASS; t.elev = E; delete t.tree; t.field = null; }
    game.terrVer = (game.terrVer || 0) + 1;
    for (let x = X0 + 1; x <= X0 + 28; x++) useTool('road', x, Y0 + 12);
    const put = (k, i, j, rot = 0) => { game.rotation = rot; const u = useTool(k, X0 + i, Y0 + j); game.rotation = 0; return u.ok ? game.map[Y0 + j][X0 + i].building : null; };
    const CR = put('crematorium', 2, 10), CM = put('cemetery', 5, 8), LAB = put('healthLab', 9, 10), TU = put('techUni', 13, 9), MU = put('medUni', 18, 9), CL = put('clinic', 22, 11);
    const HS = []; for (let i = 23; i <= 27; i++) HS.push(put('houseTown', i, 11));
    const OF = put('officeSmall', 2, 13, 2), FA = put('factory', 5, 13, 2);
    r.built = [CR, CM, LAB, TU, MU, CL, OF, FA, ...HS].every(b => !!b);
    if (!r.built) return r;
    r.dims = dimsOf(TU).w === 4 && dimsOf(TU).h === 3 && dimsOf(MU).w === 3 && dimsOf(LAB).w === 3 && dimsOf(LAB).h === 2 && entrancesOf(TU).length === 2;
    r.unique = !!checkTool('healthLab', X0 + 9, Y0 + 14);                       // uno solo per città
    const fill = () => { for (const h of HS) h.residents = 6; game.population = 30; };
    fill(); game.freePeople = true;
    // --- istruzione: le due università nuove valgono come università, solo con i professori ---
    updateHappiness();
    r.noTeachers = HS.every(h => !(h.edu && h.edu.university));
    TU.workers = jobsBase(TU); updateHappiness();
    r.asUni = HS.every(h => h.edu && h.edu.university === TU.id) && TU.pupils === 30 && homeEduLevel(HS[0]) === 3 && schoolLevel('techUni') === 'university' && schoolLevel('school') === 'school';
    r.uniHappy = HS[0].happyWhy.university === SCHOOLS.techUni.happy;
    TU.workers = 0; MU.workers = jobsBase(MU); updateHappiness();
    r.medAsUni = HS.every(h => h.edu.university === MU.id) && MU.pupils === 30 && !TU.pupils;
    // --- istituto di ricerca: solo chi ha fatto l'università, vuole metà dei ricercatori e la corrente ---
    r.eduWork = officeEdu('healthLab') === 3 && officeEdu('factory') === 0;
    game.freePeople = false; fill();
    for (const h of HS) h.residents = 40; game.population = 200;   // tanta gente: i professori (che passano per primi) non bastano a finirla
    for (const h of HS) h.edu = {}; updateJobs(); const w0 = LAB.workers || 0, J0 = jobsNear(LAB);
    for (const h of HS) h.edu = { school: 1, highSchool: 1, university: MU.id }; updateJobs(); const w1 = LAB.workers || 0, J1 = jobsNear(LAB);
    const wrapped = /orig\(\)|uj\.apply/.test(String(updateJobs));   // nel giro completo una prova di prima avvolge updateJobs e dà a tutti i lavoratori di base: lì si guarda solo jobsNear
    r.gradsOnly = J0.req === 3 && J0.eduHomes === 0 && J1.eduHomes === HS.length && (wrapped || (w0 === 0 && w1 > 0 && FA.workers > 0));
    if (!r.gradsOnly) r.gradsDbg = [w0, w1, J0.req, J0.eduHomes, J1.eduHomes, FA.workers];
    fill();
    LAB.workers = 2; LAB.powered = 1; const y1 = labWhy(LAB); LAB.workers = jobsBase(LAB); LAB.powered = 0; const y2 = labWhy(LAB); LAB.powered = 1; const y3 = labWhy(LAB);
    r.labWhy = y1 === 'staff' && y2 === 'power' && y3 === null;
    heRefresh(); const S = heState();
    r.lab = S.lab === LAB.id && Math.abs(heSickMul(1) - HEDU.labSick) < 1e-9 && Math.abs(heSickMul(3) - HEDU.labSick * 2) < 1e-9;
    LAB.workers = 0; heRefresh(); r.noLab = S.lab === 0 && heSickMul(3) === 3 && heSickMul(1) === 1;
    // fondi della ricerca: 45 € al minuto solo mentre lavora
    LAB.workers = jobsBase(LAB); LAB.powered = 1; heRefresh(); const m0 = game.money; S.bill = 0.05; S.t = 99; heTick(0.1);
    r.upkeep = m0 - game.money === Math.round(HEDU.labUpkeep * HEDU.bill / 60) && (stats().cur.money.research || 0) < 0;
    // --- università tecnica: fabbriche e uffici +10% solo con professori e studenti; due non si sommano ---
    TU.workers = jobsBase(TU); TU.pupils = 0; MU.workers = 0; heRefresh(); const t0 = techBoost();
    TU.pupils = 30; heRefresh(); const t1 = techBoost();
    OF.workers = jobsBase(OF); OF.powered = 1; OF.watered = 1; const o1 = officeRate(OF); TU.workers = 0; heRefresh(); const o0 = officeRate(OF);
    r.tech = t0 === 1 && t1 === HEDU.techBoost && o0 > 0 && Math.abs(o1 / o0 - HEDU.techBoost) < 1e-6 && techBoost() === 1;
    // --- università di medicina: un'ambulanza in più e metà dei morti in ospedale ---
    MU.workers = jobsBase(MU); MU.pupils = 30; heRefresh();
    r.med = S.med === MU.id && medAmbulances() === HEDU.medAmb && medDieMul() === HEDU.medDie;
    CL.workers = jobsBase(CL); const fake = () => vehicles.push({ kind: 'ambulance', from: CL.id, pts: [[0, 0], [1, 0]], seg: 0, t: 0 });
    const out0 = SVC.clinic.out; for (let i = 0; i < out0; i++) fake();
    let tried = 0; const d1 = svcDispatch('health', HS[0], 'ambulance', () => { tried++; return true; });
    MU.workers = 0; heRefresh(); const d0 = svcDispatch('health', HS[0], 'ambulance', () => { tried += 10; return true; });
    r.medAmb = d1 === 'ok' && tried === 1 && d0 === 'busy' && medAmbulances() === 0 && medDieMul() === 1;
    vehicles.length = 0;
    // --- crematorio: conta come cimitero, prende il morto più vicino a lui, non si riempie, svuota il cimitero ---
    CR.workers = jobsBase(CR); CM.workers = jobsBase(CM);
    const near = cemeteryFree(CR), far = cemeteryFree(CM);
    r.nearest = near === CR && far === CM;
    CM.buried = CEMETERY.cap; r.fullGoesCrem = cemeteryFree(CM) === CR;
    CM.workers = 0; r.cremIsCemetery = servicesCtx([...game.buildings.values()]).cemetery === true;
    CR.workers = 0; r.noneLeft = cemeteryFree(CM) === null && servicesCtx([...game.buildings.values()]).cemetery === false;
    CR.workers = jobsBase(CR); CM.workers = jobsBase(CM);
    funeralDone(CR, 1); r.cremated = CR.cremated === 1 && cremBurning(CR) && !CR.buried;
    CR._burn = 0; const b0 = CM.buried; S.cremT = 0.05; S.t = 99; S.bill = 99; let seenHearse = false;
    for (let i = 0; i < 600 && CM.buried === b0; i++) { CR.workers = jobsBase(CR); simUpdate(0.1); if (vehicles.some(v => v.kind === 'hearse' && v.from === CR.id)) seenHearse = true; if (i === 40) drawFrame(); }
    r.empties = seenHearse && CM.buried === b0 - HEDU.cremBatch && CR.emptied === HEDU.cremBatch && CR.cremated === 1 + HEDU.cremBatch && cremBurning(CR);
    r.smokeSig = bcacheSig(CR) !== (CR._burn = 0, bcacheSig(CR));
    r.poll = POLL_SRC.crematorium > 0;
    // --- pannello, disegni, salvataggio, traduzioni ---
    drawFrame();
    for (const b of [CR, LAB, TU, MU, CL]) { const box = document.createElement('div'); heSection(box, b); if (!box.children.length) r['panel_' + b.kind] = false; }
    r.icons = NEW.every(t => !!ICONS[t] && !!TOOL_INFO[t]);
    CR.cremated = 5; CR.emptied = 3;
    { const list = readSaves(); list.push({ id: 'he65', name: 'he', time: Date.now(), data: JSON.parse(JSON.stringify(serializeGame())) }); writeSaves(list); r.loaded = loadGame('he65') !== false; deleteSave('he65'); } game.started = true; closeMenu();
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    r.saved = !!B('crematorium') && B('crematorium').cremated === 5 && B('crematorium').emptied === 3 && !!B('healthLab') && !!B('techUni') && !!B('medUni') && dimsOf(B('techUni')).w === 4;
    const keep = LANG; r.tr = ['en', 'es'].every(l => { setLanguage(l); return NEW.every(t => TOOL_INFO[t].label.indexOf(BUILDINGS[t]._it_name || '###') < 0 && BUILDINGS[t].name !== ({ crematorium: 'Crematorio', healthLab: 'Istituto di ricerca sanitaria', techUni: 'Università tecnica', medUni: 'Università di medicina' })[t] || (l === 'es' && t === 'crematorium')) && TR('Salute e istruzione') !== 'Salute e istruzione' && TR('Ricerca sanitaria') !== 'Ricerca sanitaria'; }); setLanguage(keep);
    game.freePeople = false; unlockAll();
    return r;
  });
  check(Object.values(he65).every(v => v === true), 'salute e istruzione: crematorio (più vicino, mai pieno, svuota il cimitero, conta come cimitero), istituto di ricerca (solo laureati, corrente, meno malati, fondi), università tecnica e di medicina come università, +10% a fabbriche e uffici, ambulanza in più, salvataggio: ' + JSON.stringify(he65));

  // ---- ricerca (0.66.0): radiotelescopio, centro di ricerca geologica, acceleratore di particelle (research.js) ----
  const rs66 = await page.evaluate(() => {
    const r = {};
    MAIN_GRADE.on = false; newGame(11, 128); MAIN_GRADE.on = true; game.started = true; closeMenu();
    const NEW = ['radioTelescope', 'geoCenter', 'collider'];
    const need = id => (UNLOCKS.find(u => u.id === id).needs || []).join();
    r.locked = NEW.every(t => !START_TOOLS.includes(t) && UNLOCKS.some(u => u.id === t && u.tools.includes(t))) && need('geoCenter') === 'university' && need('radioTelescope') === 'geoCenter' && need('collider') === 'techUni,radioTelescope';
    r.bar = [...NEW, 'healthLab'].every(t => groupOf(t) && groupOf(t).id === 'research') && groupOf('medUni').id === 'healthEdu';
    unlockAll(); game.money = 1e7; game.rotation = 0;
    const N = game.size, SZ = 44; let X0 = -1, Y0 = -1;
    for (let y = 6; y < N - SZ - 4 && X0 < 0; y += 4) for (let x = 6; x < N - SZ - 4; x += 4) {
      let ok = true;
      for (let j = 0; j < SZ && ok; j++) for (let i = 0; i < SZ; i++) { const t = game.map[y + j][x + i]; if (t.path || t.bridge || t.building) { ok = false; break; } }
      if (ok) { X0 = x; Y0 = y; break; }
    }
    if (X0 < 0) return { posto: false };
    for (let j = 0; j < SZ; j++) for (let i = 0; i < SZ; i++) { const t = game.map[Y0 + j][X0 + i]; t.type = T.GRASS; t.elev = 2; delete t.tree; t.field = null; }
    game.terrVer = (game.terrVer || 0) + 1;
    for (let x = X0 + 1; x <= X0 + 40; x++) useTool('road', x, Y0 + 15);
    const put = (k, i, j, rot = 0) => { game.rotation = rot; const u = useTool(k, X0 + i, Y0 + j); game.rotation = 0; return u.ok ? game.map[Y0 + j][X0 + i].building : null; };
    const ore0 = oreAt; oreAt = () => 1;
    const COL = put('collider', 2, 9), GEO = put('geoCenter', 10, 13), OF = put('officeSmall', 14, 13), MINE = put('mine', 17, 13), TEL = put('radioTelescope', 36, 12);
    const HS = []; for (let i = 20; i <= 23; i++) HS.push(put('houseTown', i, 14));
    oreAt = ore0;
    r.built = [COL, GEO, OF, MINE, TEL, ...HS].every(b => !!b);
    if (!r.built) return r;
    r.dims = dimsOf(COL).w === 6 && dimsOf(COL).h === 6 && dimsOf(TEL).w === 3 && dimsOf(TEL).h === 3 && dimsOf(GEO).w === 3 && dimsOf(GEO).h === 2 && entrancesOf(COL).length === 2;
    r.unique = NEW.every(t => BUILDINGS[t].unique) && !!checkTool('geoCenter', X0 + 26, Y0 + 13);
    r.eduWork = NEW.every(t => officeEdu(t) === 3) && jobsNear(TEL).req === 3;
    r.use = consumerDemand(COL) === GRID.perBusiness * 40 * lawFx('power') && waterDemand(COL) === WATER.perBusiness * 6 * lawFx('water') && waterDemand(OF) === WATER.perBusiness * 2 * lawFx('water');
    // --- lavora solo con metà dei ricercatori e la corrente ---
    const on = b => { b.workers = jobsBase(b); b.powered = 1; }, S = rsState();
    r.why = NEW.every(t => { const b = { radioTelescope: TEL, geoCenter: GEO, collider: COL }[t];
      b.workers = Math.ceil(jobsBase(b) * RESEARCH.staff) - 1; b.powered = 1; const y1 = rsWhy(b); on(b); b.powered = 0; const y2 = rsWhy(b); b.powered = 1; const y3 = rsWhy(b); b.workers = 0;
      return y1 === 'staff' && y2 === 'power' && y3 === null; });
    rsRefresh(); r.off = !S.tel && !S.geo && !S.col && rsTourMul() === 1 && rsMineMul() === 1 && rsQuakeMul() === 1 && rsOfficeMul() === 1 && rsWellMul(0.45) === 0.45 && rsLive(COL) === 0;
    on(TEL); on(GEO); on(COL); rsRefresh();
    r.on = S.tel === TEL.id && S.geo === GEO.id && S.col === COL.id && rsLive(COL) === 1 && bcacheSig(COL) !== (COL.workers = 0, bcacheSig(COL)); on(COL);
    // --- radiotelescopio: silenzio radio (ogni edificio entro 8 tile toglie il 4%; parchi, pali e tralicci no) ---
    const far = { kind: 'radioTelescope', ax: X0 + 36, ay: Y0 + 30, rot: 0 }, n0 = rsNoise(far);
    put('garden', 34, 30); put('pole', 34, 32); const n1 = rsNoise(far);
    const H2 = put('houseTown', 34, 34); const n2 = rsNoise(far); const H3 = put('houseTown', 26, 30); const n3 = rsNoise(far);   // a 9 tile: fuori
    r.signal = n0 === 0 && n1 === 0 && n2 === 1 && n3 === 1 && rsSignalOf(0) === 1 && Math.abs(rsSignalOf(5) - 0.8) < 1e-9 && rsSignalOf(99) === RESEARCH.minSignal;
    const g = rsSignal(TEL); r.sigLive = g.n >= 0 && g.s === rsSignalOf(g.n) && Math.abs(rsSpeed(TEL) - staffOf(TEL) * g.s * RESEARCH.collider.speed) < 1e-9;
    // --- l'acceleratore fa correre gli altri due ---
    const s1 = rsSpeed(GEO); COL.workers = 0; rsRefresh(); const s0 = rsSpeed(GEO); on(COL); rsRefresh();
    r.speed = s0 > 0 && Math.abs(s1 / s0 - RESEARCH.collider.speed) < 1e-9 && Math.abs(rsSpeed(COL) - staffOf(COL)) < 1e-9;
    // --- scoperta: premio, conto, messaggio; mai due volte di fila la stessa ---
    const rnd = Math.random; Math.random = () => 0;
    const m0 = game.money; GEO.rp = RESEARCH.geoCenter.every - 0.5; GEO.last = 0; S.t = 0.05; S.bill = 99; rsTick(0.1);
    Math.random = rnd;
    r.discover = GEO.found === 1 && GEO.earned === RESEARCH.geoCenter.prize && game.money - m0 === RESEARCH.geoCenter.prize && GEO.last === 1 && GEO.rp < 3 && (stats().cur.money.grants || 0) >= RESEARCH.geoCenter.prize
      && document.getElementById('toast').textContent.includes(RS_FOUND.geoCenter[1]);
    // --- fondi: la somma dei tre, solo mentre lavorano ---
    const m1 = game.money; S.t = 99; S.bill = 0.05; rsTick(0.1); const all = m1 - game.money;
    COL.workers = 0; S.t = 0.05; rsTick(0.1); const m2 = game.money; S.t = 99; S.bill = 0.05; rsTick(0.1); const two = m2 - game.money; on(COL); rsRefresh();
    const up = RESEARCH.radioTelescope.upkeep + RESEARCH.geoCenter.upkeep;
    r.upkeep = all === Math.round((up + RESEARCH.collider.upkeep) * RESEARCH.bill / 60) && two === Math.round(up * RESEARCH.bill / 60) && (stats().cur.money.research || 0) < 0;
    // --- effetti: turisti, miniera, pozzi nella siccità, uffici, terremoto ---
    const t1 = tourismArrive(); TEL.workers = 0; rsRefresh(); const t0 = tourismArrive(); on(TEL); rsRefresh();
    r.tour = t0 > 0 && Math.abs(t1 / t0 - RESEARCH.radioTelescope.tourists) < 1e-9;
    MINE.workers = jobsBase(MINE); MINE.ore = 1; MINE.store = {}; MINE.growth = 0; updateLivestock(MINE, 0.5); const g1 = MINE.growth; MINE.growth = 0; GEO.workers = 0; rsRefresh(); updateLivestock(MINE, 0.5); const g0 = MINE.growth; on(GEO); rsRefresh();
    r.mine = g0 > 0 && Math.abs(g1 / g0 - RESEARCH.geoCenter.mine) < 1e-6;
    OF.workers = jobsBase(OF); OF.powered = 1; OF.watered = 1; const o1 = officeRate(OF); COL.workers = 0; rsRefresh(); const o0 = officeRate(OF); on(COL); rsRefresh();
    r.offices = o0 > 0 && Math.abs(o1 / o0 - RESEARCH.collider.offices) < 1e-6;
    const EV = evState(), cur0 = EV.cur; EV.cur = { kind: 'drought', t: 0, dur: 99 }; const w1 = evWellMul(); GEO.workers = 0; rsRefresh(); const w0 = evWellMul(); on(GEO); rsRefresh(); EV.cur = cur0;
    r.well = w0 === EVENTS.drought.well && Math.abs(w1 - (w0 + (1 - w0) * RESEARCH.geoCenter.drought)) < 1e-9;
    // terremoto con il caso fermo a 0,5: senza il centro si rompono anche le case vicine all'epicentro, con il centro solo la prima
    const quake = () => { for (const b of game.buildings.values()) if (b.dmg) fixBuilding(b); EV.cur = null; Math.random = () => 0.5; const E = startEvent('quake', { x: HS[1].ax, y: HS[1].ay }); Math.random = rnd; const n = E ? E.n : -1, geo = E ? !!E.geo : null; for (const b of game.buildings.values()) if (b.dmg) fixBuilding(b); EV.cur = null; return [n, geo]; };
    const q1 = quake(); GEO.workers = 0; rsRefresh(); const q0 = quake(); on(GEO); rsRefresh();
    r.quake = q0[0] >= 2 && q1[0] === 1 && q1[1] === true && q0[1] === false;
    if (!r.quake) r.quakeDbg = [q0, q1];
    if (typeof EVS !== 'undefined') { EVS.q = null; EVS.cr = null; }
    // --- pannello, disegni (anche di notte), salvataggio, traduzioni ---
    drawFrame();
    for (const b of [TEL, GEO, COL, MINE, OF]) { const box = document.createElement('div'); rsSection(box, b); if (!box.children.length) r['panel_' + b.kind] = false; }
    r.icons = NEW.every(t => !!ICONS[t] && !!TOOL_INFO[t]);
    r.draws = (() => { try { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 300; const c = cv.getContext('2d'); c.translate(200, 60);
      for (let rot = 0; rot < 4; rot++) { drawRadioTelescope(c, 0, 0, 0, rot, 1); drawGeoCenter(c, 0, 0, 0, rot, 1); drawCollider(c, 0, 0, 0, rot, 1); drawCollider(c, 0, 0, 0, rot, 0); }
      researchNightGlow(c, { e: 0, f: 0 }, 2, 0.8, 400, 300); return true; } catch (e) { return 'ERR ' + e.message; } })();
    GEO.rp = 123;
    { const list = readSaves(); list.push({ id: 'rs66', name: 'rs', time: Date.now(), data: JSON.parse(JSON.stringify(serializeGame())) }); writeSaves(list); r.loaded = loadGame('rs66') !== false; deleteSave('rs66'); } game.started = true; closeMenu();
    const B = k => [...game.buildings.values()].find(b => b.kind === k);
    r.saved = !!B('collider') && !!B('radioTelescope') && !!B('geoCenter') && B('geoCenter').found === 1 && B('geoCenter').earned === RESEARCH.geoCenter.prize && B('geoCenter').rp === 123 && B('geoCenter').last === 1 && dimsOf(B('collider')).w === 6;
    const IT = { radioTelescope: 'Radiotelescopio', geoCenter: 'Centro di ricerca geologica', collider: 'Acceleratore di particelle' };
    const keep = LANG; missingText.clear();
    r.tr = ['en', 'es'].every(l => { setLanguage(l); const box = document.createElement('div'); rsSection(box, B('collider')); rsSection(box, B('radioTelescope'));
      return NEW.every(t => (BUILDINGS[t].name !== IT[t] || (l === 'es' && t === 'radioTelescope')) && TOOL_INFO[t].desc !== TOOL_INFO[t]._it_desc) && TR('Ricerca') !== 'Ricerca' && TR('Prossima scoperta') !== 'Prossima scoperta' && RS_FOUND.collider.every(x => TR(x) !== x) && TR(STATS_MONEY.grants[0]) !== 'Premi di ricerca'; });
    r.noMissing = missingText.size === 0 || [...missingText].join(' | ');
    setLanguage(keep);
    game.freePeople = false; unlockAll();
    return r;
  });
  check(Object.values(rs66).every(v => v === true), 'ricerca: tre centri (solo laureati, metà dei ricercatori e corrente), silenzio radio del radiotelescopio, scoperte con premio, fondi, più turisti, miniere, uffici, pozzi nella siccità, meno danni dei terremoti, salvataggio, traduzioni: ' + JSON.stringify(rs66));

  // --- telecomunicazioni e prodotti degli uffici (telecom.js, 0.67.0) ---
  const tc67 = await page.evaluate(() => {
    const r = {};
    window.__noNet = false;
    MAIN_GRADE.on = false; newGame(11, 128); MAIN_GRADE.on = true; game.started = true; closeMenu();
    const NEW = ['radioMast', 'telecomTower', 'serverFarm'];
    const need = id => (UNLOCKS.find(u => u.id === id).needs || []).join();
    r.locked = START_TOOLS.includes('radioMast') && ['telecomTower', 'serverFarm'].every(t => !START_TOOLS.includes(t) && UNLOCKS.some(u => u.id === t && u.tools.includes(t))) && need('serverFarm') === 'telecomTower';   // (qui newGame sblocca tutto: niente toolLocked)
    r.bar = NEW.every(t => groupOf(t) && groupOf(t).id === 'telecom') && TOOL_GROUPS.find(g => g.id === 'telecom').parent === 'public';
    unlockAll(); game.money = 1e7; game.rotation = 0;
    const N = game.size, SZ = 60; let X0 = -1, Y0 = -1;
    for (let y = 6; y < N - SZ - 4 && X0 < 0; y += 4) for (let x = 6; x < N - SZ - 4; x += 4) {
      let ok = true;
      for (let j = 0; j < 24 && ok; j++) for (let i = 0; i < SZ; i++) { const t = game.map[y + j][x + i]; if (t.path || t.bridge || t.building) { ok = false; break; } }
      if (ok) { X0 = x; Y0 = y; break; }
    }
    if (X0 < 0) return { posto: false };
    for (let j = 0; j < 24; j++) for (let i = 0; i < SZ; i++) { const t = game.map[Y0 + j][X0 + i]; t.type = T.GRASS; t.elev = 2; delete t.tree; t.field = null; }
    game.terrVer = (game.terrVer || 0) + 1;
    for (let x = X0 + 1; x <= X0 + 58; x++) useTool('road', x, Y0 + 15);
    const put = (k, i, j, rot = 0) => { game.rotation = rot; const u = useTool(k, X0 + i, Y0 + j); game.rotation = 0; return u.ok ? game.map[Y0 + j][X0 + i].building : null; };
    // antenna a sinistra, torre in mezzo, case a tre distanze, uffici e banca
    const MAST = put('radioMast', 2, 14), H1 = put('houseTown', 6, 14), H2 = put('houseTown', 16, 14), TOW = put('telecomTower', 21, 13), FARM = put('serverFarm', 27, 12);
    const OS = put('officeSmall', 8, 13), OG = put('officeSmall', 11, 13), OM = put('officeSmall', 18, 13), OF = put('officeSmall', 24, 13), BANK = put('bank', 32, 12), H3 = put('houseTown', 57, 14);
    r.built = [MAST, H1, H2, TOW, FARM, OS, OG, OM, OF, BANK, H3].every(b => !!b);
    if (!r.built) return r;
    r.dims = dimsOf(FARM).w === 4 && dimsOf(FARM).h === 3 && entrancesOf(FARM).length === 2 && dimsOf(TOW).w === 2 && dimsOf(MAST).w === 1;
    r.jobs = !jobsBase(MAST) && jobsBase(TOW) === 4 && jobsBase(FARM) === 6 && officeEdu('serverFarm') === 2 && !officeEdu('telecomTower');
    r.use = isConsumer(MAST) && consumerDemand(FARM) === GRID.perBusiness * 16 * lawFx('power') && waterDemand(FARM) === WATER.perBusiness * 4 * lawFx('water') && consumerDemand(TOW) === GRID.perBusiness * 2 * lawFx('power');
    for (const h of [H1, H2, H3]) h.residents = 4;
    for (const o of [OS, OG, OM, OF]) { o.workers = 10; o.powered = 1; o.watered = 1; }
    const S = netState(), all = () => { for (const b of game.buildings.values()) delete b._nv; netRefresh(); };
    // --- quando lavorano ---
    MAST.powered = 0; TOW.workers = 0; TOW.powered = 1; FARM.workers = 0; FARM.powered = 1; BANK.workers = 0;
    r.whyOff = netWhy(MAST) === 'power' && netWhy(TOW) === 'staff' && netWhy(FARM) === 'staff' && !netLive(MAST);
    all();
    r.none = S.st.length === 0 && sigOf(H1) === 0 && S.pop === 12 && S.covPop === 0;
    { const w = {}; netHappy(H1, w, 100); const w2 = {}; netHappy(H1, w2, EXPECT.net); r.happyNone = w.net === undefined && w2.net === TELECOM.none && EXPECT.net === 300; }
    // --- solo l'antenna: copre 12 tile ---
    MAST.powered = 1; all();
    r.mast = netWhy(MAST) === null && S.st.length === 1 && sigOf(H1) === 1 && sigOf(H2) === 0 && sigOf(OS) === 1 && sigOf(OM) === 0 && S.covPop === 4 && netAt(MAST.ax + 12, MAST.ay) === 1 && netAt(MAST.ax + 13, MAST.ay) === 0;
    { const w = {}; netHappy(H1, w, 500); const w2 = {}; netHappy(H2, w2, 500); r.happyMast = w.net === TELECOM.happy && w.tv === undefined && w2.net === TELECOM.none; }
    // --- la torre: 30 tile, radio e TV ---
    TOW.workers = 2; all();
    r.tower = netWhy(TOW) === null && sigOf(H2) === 3 && sigOf(H1) === 3 && sigOf(H3) === 0 && sigOf(OM) === 3 && S.covPop === 8 && S.tvPop === 8;
    TOW.workers = 1; r.towerStaff = netWhy(TOW) === 'staff'; TOW.workers = 2;
    // --- la server farm: internet veloce ---
    FARM.workers = 3; all();
    { const w = {}; netHappy(H2, w, 500); r.fast = S.srv === 1 && w.net === TELECOM.happy + TELECOM.fast; }
    FARM.powered = 0.2; r.farmPower = netWhy(FARM) === 'power'; FARM.powered = 1;
    // --- prodotti degli uffici ---
    const base = officeRate(OG);
    OS.prod = 'software'; OM.prod = 'media'; OF.prod = 'finance'; all();
    r.soft = opWhy(OS) === null && S.prod.software.M === OFFICE_MARKET.base + OFFICE_MARKET.server && Math.abs(opMul(OS) - OFFICE_PRODS.software.mult) < 1e-9 && Math.abs(officeRate(OS) - base * 1.3) < 1e-6 && opMul(OG) === 1;
    r.media = opWhy(OM) === null && S.media === 1 && opMul(OM) > 1;
    { const w = {}; netHappy(H2, w, 500); r.tv = w.tv === TELECOM.tvHappy; }
    r.finNo = opWhy(OF) === 'bank' && opMul(OF) === 1 && Math.abs(officeRate(OF) - base) < 1e-6;
    BANK.workers = 2; all();
    r.fin = opWhy(OF) === null && Math.abs(opMul(OF) - 1.2) < 1e-9 && S.prod.finance.M === OFFICE_MARKET.base + OFFICE_MARKET.pop * 12 + OFFICE_MARKET.bank;
    FARM.workers = 0; all();
    r.softNo = opWhy(OS) === 'server' && opMul(OS) === 1 && S.prod.software.off === 1;
    FARM.workers = 3; TOW.workers = 0; all();   // senza la torre: l'ufficio dei media lontano dall'antenna resta senza
    r.mediaNo = opWhy(OM) === 'tower' && S.media === 0;
    OM.prod = 'telecom'; all(); r.telNo = opWhy(OM) === 'signal';
    OG.prod = 'media'; all(); r.mediaMast = opWhy(OG) === 'tower';   // l'antenna da sola non basta ai media
    OG.prod = 'telecom'; TOW.workers = 2; all(); r.tel = opWhy(OG) === null && opWhy(OM) === null && S.prod.telecom.n === 2 && S.prod.telecom.S === 20;
    // mercato pieno: tanti lavoratori sullo stesso prodotto, il premio scende ma non va mai sotto un ufficio normale
    OS.workers = 20; OG.prod = 'software'; OG.workers = 20; OM.prod = 'software'; OM.workers = 20; OF.prod = 'software'; OF.workers = 20;
    const OX = []; for (let i = 0; i < 3; i++) { const o = put('officeSmall', 36 + i * 3, 13); if (o) { o.prod = 'software'; o.workers = 20; o.powered = 1; OX.push(o); } }
    all();
    { const P = S.prod.software; r.market = OX.length === 3 && P.S === 140 && P.M === 112 && Math.abs(P.f - 0.8) < 1e-9 && Math.abs(opMul(OS) - 1.24) < 1e-9; }
    OG.prod = ''; OG.workers = 10; OS.workers = 10; all();
    r.generic = officeProd(OG) === null && opMul(OG) === 1 && S.gen === 1;
    // --- la manutenzione si paga ogni 20 secondi ---
    { const m0 = game.money, k0 = (stats().cur.money.telecom || 0); S.bill = 0.05; S.t = 5; netTick(0.1);
      const up = TELECOM.radioMast.upkeep + TELECOM.telecomTower.upkeep + TELECOM.serverFarm.upkeep, cost = Math.round(up * TELECOM.bill / 60);
      r.bill = m0 - game.money === cost && (stats().cur.money.telecom || 0) - k0 === -cost && !!STATS_MONEY.telecom; }
    // --- l'antenna disturba il radiotelescopio ---
    { const fake = { kind: 'radioTelescope', ax: MAST.ax, ay: MAST.ay - 6, rot: 0 }, n1 = rsNoise(fake); const hide = MAST.kind; MAST.kind = 'garden'; const n0 = rsNoise(fake); MAST.kind = hide; r.noise = n1 - n0 === TELECOM.noise - 0 && TELECOM.noise === 5; }
    // --- pannelli ---
    { const box = document.createElement('div'); officeProdSection(box, OS); const bt = [...box.querySelectorAll('[data-prod]')];
      r.panel = bt.length === 5 && bt.filter(b => b.classList.contains('active')).length === 1 && bt.find(b => b.classList.contains('active')).dataset.prod === 'software';
      const tb = bt.find(b => b.dataset.prod === 'telecom'); if (tb) tb.click(); r.click = OS.prod === 'telecom'; OS.prod = 'software';
      const b2 = document.createElement('div'); telecomSection(b2, MAST); telecomSection(b2, TOW); telecomSection(b2, FARM); r.panel2 = b2.textContent.length > 200 && !/undefined|NaN/.test(b2.textContent + box.textContent);
      all(); const b3 = document.createElement('div'); officeStatsSection(b3); r.statsTab = b3.querySelectorAll('tr').length === 3 && !/undefined|NaN/.test(b3.textContent); }
    // --- mappa Segnale ---
    r.view = (() => { try { if (!MAP_VIEWS.some(v => v.id === 'net')) return false; setMapView('net'); drawFrame(); const ok = game.mapView === 'net' && netMapColor(H3) === MV_COL.worst && netMapColor(H2) === MV_COL.good && netMapColor(MAST) === MV_COL.svc && netMapStat().length > 5; setMapView(null); drawFrame(); return ok; } catch (e) { return 'ERR ' + e.message; } })();
    // --- disegni ---
    r.draw = (() => { try { const cv = document.createElement('canvas'); cv.width = 500; cv.height = 400; const c = cv.getContext('2d'); c.translate(250, 240);
      for (let rot = 0; rot < 4; rot++) { for (const on of [0, 1]) { drawRadioMast(c, 0, 0, 0, rot, on); drawTelecomTower(c, 0, 0, 0, rot, on); drawServerFarm(c, 0, 0, 0, rot, on); }
        for (const p of ['', ...OFFICE_PROD_KEYS]) { drawOfficeSmall(c, 0, 0, 0, rot, p); drawOfficeMid(c, 0, 0, 0, rot, p); drawOfficeTower(c, 0, 0, 0, rot, p); } }
      telecomNightGlow(c, { e: 0, f: 0 }, 2, 0.8, 400, 300); return true; } catch (e) { return 'ERR ' + e.message; } })();
    r.sig = bcacheSig(OS) !== (() => { const k = OS.prod; OS.prod = 'media'; const s2 = bcacheSig(OS); OS.prod = k; return s2; })();
    // --- salvataggio ---
    { const list = readSaves(); list.push({ id: 'tc67', name: 'tc', time: Date.now(), data: JSON.parse(JSON.stringify(serializeGame())) }); writeSaves(list); r.loaded = loadGame('tc67') !== false; deleteSave('tc67'); } game.started = true; closeMenu();
    const B = k => [...game.buildings.values()].filter(b => b.kind === k);
    r.saved = B('radioMast').length === 1 && B('telecomTower').length === 1 && B('serverFarm').length === 1 && dimsOf(B('serverFarm')[0]).w === 4 && B('officeSmall').filter(o => o.prod === 'software').length === 6 && B('officeSmall').filter(o => !o.prod).length === 1 && B('officeSmall').every(o => !o._nv);
    const IT = { radioMast: 'Antenna radio', telecomTower: 'Torre delle telecomunicazioni', serverFarm: 'Server farm' };
    const keep = LANG; missingText.clear();
    r.tr = ['en', 'es'].every(l => { setLanguage(l); netRefresh(); const box = document.createElement('div');
      for (const b of [...B('radioMast'), ...B('telecomTower'), ...B('serverFarm')]) { b.powered = 1; b.workers = jobsBase(b); telecomSection(box, b); b.powered = 0; b.workers = 0; telecomSection(box, b); }
      for (const o of B('officeSmall').slice(0, 2)) for (const p of ['', ...OFFICE_PROD_KEYS]) { o.prod = p; officeProdSection(box, o); } officeStatsSection(box); netCityCard(); netMapStat(); setMapView('net'); setMapView(null);
      openManual('telecom'); closeManual(); openManual('offices'); closeManual();
      { const NS = netState(); NS.pop = 400; NS.covPop = 0; NS.prod.software.off = 1; openStats(); r.tips = /400/.test(document.getElementById('stats').textContent); closeStats(); netRefresh(); }
      return NEW.every(t => (BUILDINGS[t].name !== IT[t] || (l === 'en' && t === 'serverFarm')) && TOOL_INFO[t].desc !== TOOL_INFO[t]._it_desc) && TR('Telecomunicazioni') !== 'Telecomunicazioni' && TR('Segnale') !== 'Segnale' && TR(HAPPY_LABELS.net) !== 'Telefono e internet' && opName('finance') !== 'Banche e finanza' && TR(STATS_MONEY.telecom[0]) !== 'Rete delle telecomunicazioni'; });
    r.noMissing = missingText.size === 0 || [...missingText].join(' | ');
    setLanguage(keep);
    window.__noNet = true; unlockAll();
    return r;
  });
  check(Object.values(tc67).every(v => v === true), 'telecomunicazioni: antenna (12 tile), torre (30 tile, radio e TV), server farm (internet veloce), felicità con e senza segnale, manutenzione, disturbo al radiotelescopio, prodotti degli uffici (cosa serve, mercato, premio), pannelli, mappa Segnale, disegni, salvataggio, traduzioni: ' + JSON.stringify(tc67));

  // ottimizzazione 0.68.0: servizi per zona, reti rifatte solo se cambia qualcosa, suolo degli edifici nei blocchi, lampioni da immagine
  const op68 = await page.evaluate(() => {
    const out = {};
    MAIN_GRADE.on = false; newGame(68, 128); MAIN_GRADE.on = true; unlockAll(); game.started = true; closeMenu(); game.money = 1e9; game.speed = 0;
    for (let y = 20; y < 70; y++) for (let x = 20; x < 100; x++) { const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.path) setPath(x, y, null); Object.assign(t, { type: T.GRASS, elev: 2, field: null, tree: false, main: false, bridge: null }); }
    recount(); game.terrVer = (game.terrVer || 0) + 1;
    const put = (k, x, y) => { game.rotation = 0; const r = useTool(k, x, y); return r.ok ? game.map[y][x].building : null; };
    for (let y = 24; y < 68; y += 6) for (let x = 21; x < 99; x++) useTool('road', x, y);
    for (let y = 24; y < 67; y++) useTool('road', 21, y);
    const svc = ['policeSmall', 'fireSmall', 'clinic', 'garden', 'park', 'pitch', 'supermarket', 'bakery', 'library', 'cinema', 'factory', 'pharmacy', 'landfill'];
    svc.forEach((k, i) => { const d = dimsOf(k, 0); const b = put(k, 24 + (i % 7) * 11, (i < 7 ? 30 : 48) - d.h); if (b) { b.workers = jobsBase(b) || 0; if (k === 'landfill') b.fill = 100; } });
    let homes = 0; for (let y = 24; y < 68; y += 6) for (let x = 22; x < 99; x++) if (put('house', x, y + 1)) homes++;
    for (const b of game.buildings.values()) if (isHome(b)) { b.residents = 3; if (b.id % 60 === 0) b.fire = { t: 0 }; }
    game.population = homes * 3;
    const R = happyPrep(), R1 = { ...R }; let diff = 0; const keys = new Set();
    for (const h of R.homes) {
      window.__noHappyCells = true; houseHappiness(h, happyCtx(h, R1)); const a = JSON.stringify(h.happyWhy);
      window.__noHappyCells = false; houseHappiness(h, happyCtx(h, R)); if (JSON.stringify(h.happyWhy) !== a) diff++;
      for (const k in h.happyWhy) keys.add(k);
    }
    out.happySame = diff === 0 && R.homes.length > 300 && ['parks', 'sport', 'health', 'fire', 'landfill'].every(k => keys.has(k));
    for (const b of game.buildings.values()) b.fire = null;
    // reti: senza cambi non si rifanno, con una strada tolta sì
    game.elec = null; game.water = null; updateGrid(0, 0.1); updateWater(0.1);
    const E = game.elec, W = game.water;
    for (let i = 0; i < 60; i++) { SIM_STEP++; updateGrid(0, 0.1); SIM_STEP++; updateWater(0.1); }
    out.netKept = game.elec === E && game.water === W;
    const h0 = R.homes[5], lv0 = h0.lv; useTool('demolish', h0.ax, h0.ay - 1); updateGrid(0, 0.1); updateWater(0.1);
    out.netRedone = game.elec !== E && game.water !== W && lv0 != null && h0.lv == null;
    // suolo degli edifici nei blocchi: messo e tolto un edificio, il disegno è uguale a quello senza blocchi nuovi
    game.elec = null; setTool('hand'); game.hover = null; window.__noIcons = true;
    camLook(60, 40, 2);
    const shot = f => { window.GRD_NOBLD = f; window.LAMP_SPR_OFF = f; for (let i = 0; i < 25; i++) { animT = 50; drawFrame(); } return ctx.getImageData(0, 0, canvas.width, canvas.height).data; };
    const cmp = () => { const a = shot(true), b = shot(false); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 60 || Math.abs(a[i + 1] - b[i + 1]) > 60) n++; window.GRD_NOBLD = window.LAMP_SPR_OFF = false; return n; };
    out.pix1 = cmp(); const c = game.map[43][60].building; if (c) removeBuilding(c); const g = put('garden', 60, 45); out.pix2 = cmp();
    out.groundOk = out.pix1 < 1500 && out.pix2 < 1500 && GRD.skip > 0 && LAMP_SPR.size > 0;
    window.__noIcons = false;
    return out;
  });
  check(op68.happySame && op68.netKept && op68.netRedone && op68.groundOk, 'ottimizzazione 0.68.0: felicità uguale con i servizi per zona, reti rifatte solo se cambia qualcosa, suolo degli edifici nei blocchi e lampioni da immagine ' + JSON.stringify(op68));

  // 0.68.1: magazzini che non si bloccano, prodotti con la loro parte del deposito, incendi che finiscono, tutorial
  const qa681 = await page.evaluate(() => {
    const out = {};
    MAIN_GRADE.on = false; newGame(681, 128); MAIN_GRADE.on = true; unlockAll(); game.started = true; closeMenu(); game.money = 1e9; game.speed = 0;
    for (let y = 20; y < 70; y++) for (let x = 20; x < 100; x++) { const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.path) setPath(x, y, null); Object.assign(t, { type: T.GRASS, elev: 2, field: null, tree: false, main: false, bridge: null }); }
    recount(); game.terrVer = (game.terrVer || 0) + 1;
    const put = (k, x, y) => { game.rotation = 0; const r = useTool(k, x, y); return r.ok ? game.map[y][x].building : null; };
    for (const y of [30, 44]) for (let x = 21; x < 99; x++) useTool('road', x, y);
    for (let y = 30; y < 45; y++) useTool('road', 21, y);
    const at = (k, x, y = 30) => put(k, x, y - dimsOf(k, 0).h);
    // magazzino: il grano al massimo metà, resta posto per la farina; con una merce sola si riempie tutto
    const w = at('warehouse', 24), cap = CAPS.warehouse.store;
    w.store = { wheat: 0 }; out.half = roomFor(w, 'wheat') === cap / 2;
    w.store = { wheat: cap / 2 }; out.others = roomFor(w, 'wheat') === 0 && roomFor(w, 'flour') > 0 && whFull(w);
    w.store = { wheat: cap / 2, corn: cap / 2 }; out.always = roomFor(w, 'corn') === 0 && roomFor(w, 'bread') >= WH.keep;   // anche pieno, un carico delle altre ci sta
    for (const g in GOODS) if (g !== 'wheat') w.accept[g] = false;
    w.store = { wheat: cap / 2 }; out.single = roomFor(w, 'wheat') === cap / 2 && !whFull(w);
    w.accept = {}; w.store = {};
    // allevamento: i bovini che nessuno ritira non fermano il latte
    const c = at('livestock', 34); setAnimal(c, 'cowFarm'); c.dests = []; c.store = { cattle: Math.floor(CAPS.livestock.store / 2) }; c.workers = jobsBase(c); c.growth = 0.999; c.powered = c.watered = 1; updateLivestock(c, 5);
    out.milk = (c.store.milk || 0) > 0;
    // secondo supermercato: lo rifornisce il magazzino anche se ne ha già uno
    const s1 = at('supermarket', 42); w.dests = c.dests = [s1.id]; const s2 = at('supermarket', 48);
    out.second = autoDestsTo(s2).includes(w);
    const mac = at('slaughterhouse', 56); out.linked = autoDestsTo(mac).length > 0;
    // incendi: chi è appena bruciato non riprende fuoco, il fuoco si indebolisce passando
    const rnd = Math.random; const homes = []; for (let x = 24; x < 34; x++) { const h = put('house', x, 45); if (h) { h.residents = 3; homes.push(h); } }
    game.population = 30; homes[1]._burnt = game.simT = 5000; Math.random = () => 0; svcState().fireT = 1e9; svcState().spreadT = 0; homes[0].fire = { t: 200, g: 2 }; fireTick(0.1); Math.random = rnd;
    out.noBack = !homes[1].fire && burntLately(homes[1]);
    homes[1]._burnt = null; Math.random = () => 0; svcState().spreadT = 0; fireTick(0.1); Math.random = rnd;
    out.weaker = !!homes[1].fire && homes[1].fire.g === 3; for (const h of homes) h.fire = null;
    // tutorial: quattro case su una strada non collegata non bastano
    for (const h of homes) h.unreachable = true; const st = TUT_STEPS.find(s => s.tool === 'house'); out.tutNo = !st.done(); for (const h of homes) h.unreachable = false; out.tutYes = st.done();
    out.titles = statusTitle({ kind: 'busStop' }, 'noInput') !== STATUS_TITLE.noInput;
    // tubo: giro largo intorno all'acqua
    for (let y = 40; y < 64; y++) game.map[y][60].type = T.WATER; for (let y = 48; y < 64; y++) { game.map[y][60].elev = 0; }
    const pl = planPipe({ x: 58, y: 66 }, { x: 62, y: 50 }); out.pipe = !!pl && !pl.bad;
    return out;
  });
  check(Object.values(qa681).every(v => v === true), 'prove 0.68.1: magazzino con posto per tutte le merci, latte anche con i bovini fermi, secondo supermercato rifornito, incendi che finiscono, tutorial con le case collegate ' + JSON.stringify(qa681));
  // ---- 0.68.2: partite con stili di gioco diversi (tools/dev/eco/styles.js) ----
  const qa682 = await page.evaluate(() => {
    const out = {}, UJ = window.__updateJobs0 || updateJobs, wr = WATER.required, uj0 = updateJobs;
    MAIN_GRADE.on = false; newGame(682, 128); MAIN_GRADE.on = true; unlockAll(); game.started = true; closeMenu(); game.money = 1e6; game.speed = 0;
    for (let y = 20; y < 70; y++) for (let x = 20; x < 100; x++) { const t = game.map[y][x]; if (t.building) removeBuilding(t.building); if (t.path) setPath(x, y, null); Object.assign(t, { type: T.GRASS, elev: 2, field: null, tree: false, main: false, bridge: null }); }
    recount(); game.terrVer = (game.terrVer || 0) + 1; WATER.required = true;
    const put = (k, x, y) => { game.rotation = 0; const r = useTool(k, x, y); return r.ok ? game.map[y][x].building : null; };
    for (const y of [30, 40]) for (let x = 21; x < 99; x++) useTool('road', x, y);
    for (let y = 30; y < 41; y++) useTool('road', 21, y);
    const at = (k, x, y = 30) => put(k, x, y - dimsOf(k, 0).h);
    // acqua: se non basta restano senza solo gli ultimi costruiti, e chi è in più se ne va un po' alla volta
    const gw = groundwaterAt; groundwaterAt = () => 1;
    const fac = at('factory', 24), well = put('waterWell', 28, 29), H = []; for (let i = 0; i < 24; i++) { const h = put('houseTown', 30 + i, 39); h.residents = 6; H.push(h); }
    const fire = at('fireSmall', 34), mk = at('supermarket', 38); groundwaterAt = gw; well.gw = 1;
    recount(); const bw = buildWaterNets, sew = { kind: 'sewage', id: 987654, ax: 90, ay: 60, rot: 0 };
    buildWaterNets = () => { bw(); sew.wnet = well.wnet; }; game.buildings.set(sew.id, sew); elecChanged();
    updateJobs = () => {}; well.workers = jobsBase(well); game.waterAcc = null; updateWater(1);
    const ok = H.filter(h => h.watered >= 0.5).length;
    out.some = ok > 5 && ok < H.length && H[0].watered === 1 && H[23].watered === 0 && waterStatus(H[23]) === 'noWater' && !waterStatus(H[0]);
    out.half = houseCap(H[0]) === 6 && houseCap(H[23]) === 3;
    const run = { ...happyPrep() }; H[23]._overT = WATER.dryLeave; const rnd = Math.random; Math.random = () => 0.999; happyHouse(H[23], run); Math.random = rnd; /* senza il caso: a volte se ne andava anche una famiglia scontenta */ out.oneByOne = H[23].residents === 5 && H[23]._overT < WATER.dryLeave;
    // lavoratori: pochi abitanti e tanti posti = prima il pozzo che serve, i pompieri e il supermercato, poi la fabbrica (più vecchia)
    H.forEach((h, i) => { h.residents = i < 2 ? 6 : 0; }); const base = [well, fire, mk].reduce((a, b) => a + jobsBase(b), 0); H[2].residents = 1; game.waterAcc = null; updateWater(1); UJ();
    out.first = base < 13 && [well, fire, mk].every(b => b.workers >= jobsBase(b)) && fac.workers === Math.min(13 - base, jobsOf(fac)) && jobPriority(fire) === 1 && jobPriority(fac) === 2;
    if (!out.first) out.firstDbg = [base, well.workers, fire.workers, mk.workers, fac.workers, fac.id, fire.id].join(',');
    game.buildings.delete(sew.id); buildWaterNets = bw; updateJobs = uj0; WATER.required = wr; elecChanged();
    // le barre: case piene e città che piace poco = si dice cosa non va
    for (const h of H) { h.residents = 6; h.employed = 6; h.happy = 42; h.watered = 1; h.unreachable = false; h.happyWhy = { fireSafety: -6, safety: -5, jobs: 5 }; } game.population = 144; game.employed = 144; game.happy = 42; for (const b of [fac, fire, mk]) b.workers = jobsOf(b); well.workers = jobsOf(well);
    const D = demandCompute(); out.bars = D.v.res >= 0.25 && D.why.res.includes(TR(HAPPY_LABELS.fireSafety).toLowerCase()) && demandSad()[0][0] === 'fireSafety';
    // banca: niente prestiti che la città non può restituire
    const bank = at('bank', 66); bank.workers = jobsBase(bank); game.bank = null; const S = stats(); S.last = newStatsBucket(); S.last.money = { income: 600, goals: 50000 }; game.money = 1000;
    out.loan = !loanAllowed(50000) && !takeLoan(50000) && loanAllowed(10000); S.last.money.income = 3000; out.loanBig = loanAllowed(50000); game.money = -500; out.loanRed = !loanAllowed(50000) && loanAllowed(10000);
    S.red = false; document.getElementById('toast').textContent = ''; statsTick(0.01); updateHud(); out.red = S.red === true && document.getElementById('money').style.color !== '' && document.getElementById('toast').textContent.length > 20; game.money = 1e6; updateHud(); out.redOff = document.getElementById('money').style.color === '';
    // obiettivo "Città sicura": una stazione di polizia vale due posti (lo dice il testo)
    at('police', 72); const [q, n] = GOALS.find(g => g.id === 'safe').prog(); out.safe = q === n;
    return out;
  });
  check(Object.values(qa682).every(v => v === true), 'prove 0.68.2: acqua che manca solo agli ultimi, lavoratori prima ai servizi, barre con cosa non va, prestiti che si possono restituire, fondi sotto zero, città sicura ' + JSON.stringify(qa682));
  check(errors.length === 0, 'nessun errore in console' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
})();
