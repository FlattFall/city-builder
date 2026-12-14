// Prova delle strade in linea retta con i ponti automatici (roadline.js)
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/roadline-test.js [cartella foto]
const path = require('path');
const { chromium } = require('playwright');
const SHOTS = process.argv[2] || '/tmp/roadline-shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
function check(cond, msg) { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; }
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.click('#m-new'); await page.click('#m-size-128');
  await page.waitForFunction(() => game.started);
  // area piatta 30x30 al centro, senza niente; una striscia d'acqua, una strada e un binario
  const setup = () => page.evaluate(() => {
    newGame(5, 128); unlockAll(); game.money = 1e7;
    const N = game.size, c = 64;
    for (const b of [...game.buildings.values()]) { for (const p of footprint(b.kind, b.ax, b.ay)) game.map[p.y][p.x].building = null; game.buildings.delete(b.id); }
    for (let y = c - 16; y <= c + 16; y++) for (let x = c - 16; x <= c + 16; x++) { const q = game.map[y][x]; if (q.path) setPath(x, y, null); Object.assign(q, { type: T.GRASS, elev: 2, building: null, bridge: null, field: false }); }
    for (let y = c - 16; y <= c + 16; y++) for (const x of [c - 4, c - 3, c - 2]) Object.assign(game.map[y][x], { type: T.WATER, elev: 0 });   // canale lungo y
    for (let y = c - 16; y <= c + 16; y++) useTool('road', c + 4, y);           // strada lungo y
    for (let y = c - 16; y <= c + 16; y++) useTool('rail', c + 9, y);           // binario lungo y
    rebuildBridgeIndex(); game.junc = null;
    cam.zi = 2; const e = 2; cam.x = view.w / 2 - (c - c) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - ((c + c) * TH / 2 - e * STEP) * zoomLevel();
    requestDraw(); drawFrame();
    return c;
  });
  const sc = (x, y) => page.evaluate(([x, y]) => ({ x: cam.x + (x - y) * TW / 2 * zoomLevel(), y: cam.y + ((x + y) * TH / 2 - game.map[y][x].elev * STEP + TH / 2) * zoomLevel() }), [x, y]);
  const drag = async (tool, a, b, shot) => {
    await page.evaluate(t => setTool(t), tool);
    const A = await sc(...a), B = await sc(...b);
    await page.mouse.move(A.x, A.y); await page.mouse.down(); await page.mouse.move(B.x, B.y, { steps: 14 });
    if (shot) await page.screenshot({ path: SHOTS + '/' + shot + '.png' });
    const plan = await page.evaluate(() => { const p = currentLinePlan(); return p && { rows: p.rows.length, n: p.n, bridges: p.bridges.length, ok: p.ok, msg: p.msg, cost: p.cost }; });
    await page.mouse.up();
    await page.keyboard.press('Enter');   // conferma della strada
    return plan;
  };
  let c = await setup();
  // 1. strada da ovest a est: attraversa il canale (ponte), la strada (incrocio) e il binario (ponte)
  const p1 = await drag('road', [c - 12, c], [c + 13, c], 'road-preview');
  const r1 = await page.evaluate(c => {
    const brs = [...game.bridges.values()];
    return { bridges: brs.filter(b => b.y0 === c).length, overWater: !!bridgeAt(c - 3, c), overRail: !!bridgeAt(c + 9, c), cross: game.map[c][c + 4].path === 'road' && !bridgeAt(c + 4, c),
      route: !!findRoute([[c - 12, c, 0]], [[c + 13, c]]), straight: game.map[c + 1][c + 2].path == null };
  }, c);
  check(p1 && p1.ok && p1.bridges === 2 && r1.bridges === 2 && r1.overWater && r1.overRail && r1.cross && r1.route, 'strada: ponte da solo su acqua e binario, incrocio con la strada: ' + JSON.stringify({ p1, r1 }));
  // 2. trascinando in diagonale resta dritta
  const p2 = await drag('road', [c - 12, c + 6], [c - 9, c + 8]);
  const r2 = await page.evaluate(c => [0, 1, 2, 3].every(k => game.map[c + 6][c - 12 + k].path === 'road') && !game.map[c + 7][c - 9].path, c);
  check(r2, 'strada trascinata in diagonale: resta dritta');
  // 3. autostrada a carreggiate: anteprima su 2 file, passa sopra la strada con il ponte (niente incrocio)
  c = await setup();
  const p3 = await drag('motorway', [c - 1, c + 4], [c + 14, c + 4], 'motorway-preview');
  const r3 = await page.evaluate(c => {
    const over = bridgeAt(c + 4, c + 4), over2 = bridgeAt(c + 4, c + 3);
    return { over: !!over && over.path === 'motorway', over2: !!over2, roadBelow: game.map[c + 4][c + 4].path === 'road', rows: [game.map[c + 4][c].path, game.map[c + 3][c].path, game.map[c + 3][c].dir, game.map[c + 4][c].dir],
      drive: !!findRoute([[c - 1, c + 4, 0]], [[c + 14, c + 4]]), back: !!findRoute([[c + 14, c + 3, 0]], [[c - 1, c + 3]]), noJunction: !junctionData().byTile.get((c + 4) * game.size + c + 4) };
  }, c);
  check(p3 && p3.rows === 2 && p3.ok && r3.over && r3.over2 && r3.roadBelow && r3.drive && r3.back && r3.rows[0] === 'motorway' && r3.rows[1] === 'motorway', 'autostrada: anteprima su 2 file, ponte sopra strada e binario: ' + JSON.stringify({ p3, r3 }));
  // 4. una strada che finisce nell'acqua: dal 14/12 un ponte che resta per aria sopra l'acqua (si continua dopo dalla punta)
  const p4 = await page.evaluate(c => { setTool('road'); game.roadDrag = { x: c - 8, y: c - 10 }; game.hover = { x: c - 3, y: c - 10 }; const p = currentLinePlan(); game.roadDrag = null; return { ok: p.ok, msg: p.msg, open: p.bridges.some(b => b.open) }; }, c);
  check(p4.ok && p4.open, 'strada che finisce in acqua: ponte che resta per aria: ' + JSON.stringify(p4));
  // 5. autostrada a carreggiate collegata a T alla strada principale (anche lei a carreggiate): dalla carreggiata
  //    accanto si esce a destra e ci si entra a destra; dall'altra carreggiata no (si dovrebbe attraversare)
  const r5 = await page.evaluate(() => {
    for (let seed = 1; seed < 40; seed++) {
      newGame(seed, 128); unlockAll(); game.money = 1e7;
      const P = game.mainPath, N = game.size;
      for (let k = 10; k < P.length - 10; k++) {
        const [x, y] = P[k], [px, py] = P[k - 3], [nx, ny] = P[k + 3];
        if (!(px === nx || py === ny)) continue;   // tratto dritto
        const along = px === nx ? [0, 1] : [1, 0], perp = [along[1], along[0]];
        for (const s of [1, -1]) {
          const a = { x: x + perp[0] * s, y: y + perp[1] * s }, b = { x: x + perp[0] * s * 10, y: y + perp[1] * s * 10 };
          if (!inMap(b.x, b.y) || game.map[a.y][a.x].main) continue;   // il lato della carreggiata del percorso
          let flat = true; for (let j = 1; j <= 10; j++) for (const o of [0, 1]) { const q = game.map[y + perp[1] * s * j + along[1] * (o ? -1 : 0) * s][x + perp[0] * s * j + along[0] * (o ? -1 : 0) * s]; if (!q || q.elev !== game.map[y][x].elev || q.type === T.WATER) flat = false; }
          for (let j = -2; j <= 2; j++) { const [qx, qy] = P[k + j], h = cornerHeights(qx, qy); if (h.some(v => v !== h[0])) flat = false; }   // principale in piano qui
          if (!flat) continue;
          setTool('motorway'); game.roadDrag = b; game.hover = a; const plan = currentLinePlan(); game.roadDrag = null;
          if (!plan.ok || plan.bridges.length || plan.rows.some(r => r.some(p => p.skip || p.bad))) continue;
          buildRoadLine(plan);
          const far = plan.rows.map(r => r[0]);
          const ground = (j, st) => { while (P[j] && (game.map[P[j][1]][P[j][0]].bridge || !game.map[P[j][1]][P[j][0]].path)) j += st; return P[j]; };
          const left = ground(k - 6, -1), right = ground(k + 6, 1);
          const ok = (A, B) => !!findRoute([[A[0], A[1], 0]], [[B[0], B[1]]]);
          const fars = far.map(f => [f.x, f.y]);
          const other = game.entries.length === 4 ? [game.entries[3].x, game.entries[3].y] : null;   // capo della seconda carreggiata
                    return { seed, out: fars.some(f => ok(left, f)), into: fars.some(f => ok(f, right)), noCross: !other || !fars.some(f => ok(other, f)) };
        }
      }
    }
    return null;
  });
  check(r5 && r5.out && r5.into && r5.noCross, 'autostrada a carreggiate collegata alla strada principale (a carreggiate): ' + JSON.stringify(r5));
  await page.evaluate(() => { setTool('hand'); requestDraw(); drawFrame(); });
  await page.screenshot({ path: SHOTS + '/built.png' });
  check(errors.length === 0, 'nessun errore: ' + errors.slice(0, 4).join(' | '));
  await browser.close();
})();
