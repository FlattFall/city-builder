// Scatti: ciclo vero del gioco con il profilo della CPU. Per i passi di simulazione e per i disegni: mediana, 95°, 99°,
// peggiore, e per i più lunghi le funzioni dove va il tempo. PLACE=case Z=2 SECS=40 SPEED=1 TOPRUNS=8 (i più lunghi uno per
// uno) ROOTS=simUpdate THR=8 N=26 SAVE=città.json ROOT=altra-copia
const path = require('path'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noAutosave = true; window.__noEvents = true; });
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(600);
  if (process.env.SAVE) await page.evaluate(d => { loadGame(d); game.started = true; closeMenu(); }, JSON.parse(require('fs').readFileSync(process.env.SAVE, 'utf8')));
  else await page.evaluate(require(path.resolve(ROOT, 'tools/dev/perf-town.js')));
  const T = await page.evaluate(() => window.__town || null);
  const spots = T ? { servizi: [T.X0 + 20, T.rows[2] - 3], case: [T.HX + 30, T.Y0 + 30], aeroporto: T.AP, mare: [T.X0 + 20, T.SY + 2] } : null;
  await page.evaluate(() => { window.__keep = window.__keep || (() => {}); for (let i = 0; i < 600; i++) { simUpdate(0.1); if (i % 100 === 0) __keep(); } __keep(); });
  const pl = process.env.PLACE || 'case', zi = +(process.env.Z || 2);
  await page.evaluate(async ([sp, zi, speed]) => {
    setTool('hand'); game.hover = null; game.selected = null; game.speed = speed;
    if (sp) { const [cx, cy] = sp; cam.zi = zi; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy | 0][cx | 0].elev * STEP) * z); }
    requestDraw(); await new Promise(r => setTimeout(r, 3000));
  }, [spots && spots[pl], zi, +(process.env.SPEED || 1)]);
  const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  await page.waitForTimeout(+(process.env.SECS || 30) * 1000);
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const nm = n => (n.callFrame.functionName || '(anonima)') + ' ' + path.basename(n.callFrame.url || '') + ':' + n.callFrame.lineNumber;
  const chain = new Map();
  const chainOf = id => { let c = chain.get(id); if (!c) { c = []; let cur = id; while (cur != null) { c.push(nm(byId.get(cur))); cur = parent.get(cur); } chain.set(id, c); } return c; };
  const dt = profile.timeDeltas;
  for (const root of (process.env.ROOTS || 'simUpdate,drawFrame render.js').split(',')) {
    // tratti consecutivi di campioni sotto `root`
    const runs = []; let cur = null, t = 0;
    profile.samples.forEach((id, i) => {
      t += dt[i]; const ch = chainOf(id), inside = ch.some(k => k.startsWith(root));
      const gc = ch[0].startsWith('(garbage') || ch[0].startsWith('(program)');
      if (inside) { if (!cur) runs.push(cur = { t0: t, d: 0, ids: [] }); cur.d += dt[i]; cur.ids.push([id, dt[i]]); cur.gap = 0; }
      else if (cur && gc && (cur.gap = (cur.gap || 0) + dt[i]) < 3000) { /* una pausa dentro il tratto */ }
      else cur = null;
    });
    const ds = runs.map(r => r.d / 1000).sort((a, b) => a - b), q = p => ds[Math.min(ds.length - 1, Math.floor(ds.length * p))];
    console.log('\n== ' + root + ': ' + runs.length + ' volte, mediana ' + q(0.5).toFixed(1) + ' ms, 95° ' + q(0.95).toFixed(1) + ', 99° ' + q(0.99).toFixed(1) + ', peggiore ' + ds[ds.length - 1].toFixed(1));
    const thr = Math.max(q(0.5) * 2.2, +(process.env.THR || 8));
    const big = runs.filter(r => r.d / 1000 > thr);
    console.log('   più lunghi di ' + thr.toFixed(1) + ' ms: ' + big.length + ' (uno ogni ' + (big.length ? ((+(process.env.SECS || 30)) / big.length).toFixed(1) : '-') + ' s), in tutto ' + (big.reduce((a, r) => a + r.d, 0) / 1000).toFixed(0) + ' ms');
    const incl = new Map(), self = new Map(); let tot = 0;
    for (const r of big) for (const [id, d] of r.ids) { tot += d; const ch = chainOf(id); self.set(ch[0], (self.get(ch[0]) || 0) + d); const seen = new Set(); for (const k of ch) { if (k.startsWith(root)) break; if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) || 0) + d); } } }
    const per = v => (v / 1000 / Math.max(1, big.length)).toFixed(1).padStart(6) + ' ms a volta  ';
    console.log('   COMPRESO'); console.log([...incl.entries()].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.N || 26)).map(([k, v]) => '   ' + per(v) + k).join('\n'));
    if (process.env.TOPRUNS) for (const r of runs.slice().sort((a, b) => b.d - a.d).slice(0, +process.env.TOPRUNS)) {
      const inc = new Map();
      for (const [id, d] of r.ids) { const ch = chainOf(id); const seen = new Set(); for (const k of ch) { if (k.startsWith(root)) break; if (!seen.has(k)) { seen.add(k); inc.set(k, (inc.get(k) || 0) + d); } } }
      console.log('   * ' + (r.d / 1000).toFixed(1) + ' ms: ' + [...inc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => k.split(' ')[0] + ' ' + (v / 1000).toFixed(1)).join(', '));
    }
    console.log('   PROPRIO'); console.log([...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => '   ' + per(v) + k).join('\n'));
  }
  await browser.close();
})();
