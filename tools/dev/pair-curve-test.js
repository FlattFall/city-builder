// Curve di viale e autostrada a carreggiate costruite in due passate (2 attrezzi x destra/sinistra x 4 punti di partenza x 4 direzioni):
// si arriva in fondo e si torna, in autostrada niente inversioni né incroci. Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/pair-curve-test.js
const path = require('path'); const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file://' + path.resolve(path.resolve(__dirname, '..', '..', 'index.html'))); await p.waitForTimeout(300);
await p.click('#m-new'); await p.click('#m-size-128'); await p.waitForFunction(() => game.started);
const r = await p.evaluate(() => {
  const out = [];
  const tools = ['motorway', 'avenue'];
  for (const tool of tools) for (const turn of ['right', 'left']) for (const from of ['corner', 'next', 'far', 'k']) for (const e of [0, 1, 2, 3]) {
    newGame(5, 128); unlockAll(); game.money = 1e8;
    const N = game.size, c = 60;
    for (let y = c - 14; y <= c + 14; y++) for (let x = c - 14; x <= c + 14; x++) { const q = game.map[y][x]; q.type = T.GRASS; q.elev = 2; q.path = null; q.building = null; q.bridge = null; q.main = false; game.pathKeys.delete(y * N + x); }
    game.junc = null;
    const F = DIRS[e];
    const line = (A, B) => { setTool(tool); game.roadDrag = A; game.hover = B; /* prima lo strumento: cambiarlo annulla la linea iniziata */ const pl = currentLinePlan(); game.roadDrag = null; return buildRoadLine(pl); };
    // primo pezzo: da c-10 a c lungo e
    const A0 = { x: c - F.dx * 10, y: c - F.dy * 10 }, A1 = { x: c, y: c };
    line(A0, A1);
    const d = turn === 'right' ? (e + 1) % 4 : (e + 3) % 4, G = DIRS[d];
    // secondo pezzo: parte vicino all'angolo e va nel senso d per 8 tile
    let s;
    if (from === 'corner') s = { x: c, y: c };
    else if (from === 'next') s = { x: c + G.dx, y: c + G.dy };
    else if (from === 'k') s = { x: c + F.dx, y: c + F.dy };
    const far = { x: c + G.dx * 9 + F.dx * (turn === 'left' ? 1 : 0), y: c + G.dy * 9 + F.dy * (turn === 'left' ? 1 : 0) };
    if (from === 'far') line(far, { x: c + G.dx, y: c + G.dy }); else line(s, { x: s.x + G.dx * 9, y: s.y + G.dy * 9 });
    // capi: fila avanti del primo pezzo e fila di ritorno
    const L = DIRS[(e + 3) % 4];
    const startA = [A0.x, A0.y], endB = [A0.x + L.dx, A0.y + L.dy];
    // fondo del secondo pezzo: tutti i tile tool lontani
    const ends = [];
    for (let y = c - 14; y <= c + 14; y++) for (let x = c - 14; x <= c + 14; x++) { const t = game.map[y][x]; if (t.path === tool && Math.abs((x - c) * G.dx + (y - c) * G.dy) >= 7) ends.push([x, y]); }
    const go = ends.some(q => findRoute([[startA[0], startA[1], 0]], [q]));
    const back = ends.some(q => findRoute([[q[0], q[1], 0]], [endB]));
    const uturn = !!findRoute([[startA[0], startA[1], 0]], [endB]);
    junctionData(); const junc = game.junc.list.length;
    const ok = go && back && (tool === 'avenue' || !junc);   // l'inversione in fondo all'autostrada c'è dal 14/12 (motorTurnEnd)
    if (!ok) out.push([tool, turn, from, e, go, back, uturn, junc].join(':'));
  }
  return out;
});
console.log(r.length, JSON.stringify(r));
await b.close(); })();
