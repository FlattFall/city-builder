// tempo di ogni passo dell'avvio (app.js): si avvolgono le funzioni chiamate all'inizio
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--ignore-certificate-errors'] });
  const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 } });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.argv[3] || 1) });
  await p.addInitScript(() => {
    localStorage.setItem('citybuilder.tutorial', 'off'); window.__P = [];
    const names = ['resize', 'newGame', 'centerCamera', 'initLanguage', 'buildToolbar', 'buildIcons', 'buildGroupIcons', 'initMenu', 'initPanel', 'initProgress', 'initStats', 'initManual', 'initBugReport', 'initSettings', 'initMusic', 'updateHud', 'updateInfo', 'refreshSpeed', 'openMenu', 'loop', 'drawFrame', 'generateTerrain', 'generateMainRoad', 'generatePowerLine', 'applyLanguage', 'buildSizeChoices', 'drawMapPreview', 'recount', 'resetUnlocks', 'translateDom'];
    let hooked = false;
    document.addEventListener('load', e => {
      if (hooked || e.target.tagName !== 'SCRIPT' || !/construction\.js/.test(e.target.src)) return;
      hooked = true;
      for (const n of names) { const f = window[n]; if (typeof f !== 'function') continue; window[n] = function () { const t = performance.now(); try { return f.apply(this, arguments); } finally { window.__P.push([n, performance.now() - t]); } }; }
    }, true);
  });
  await p.goto(process.argv[2], { waitUntil: 'load' });
  const P = await p.evaluate(() => { const s = {}; for (const [n, t] of window.__P) { s[n] = s[n] || [0, 0]; s[n][0] += t; s[n][1]++; } return Object.entries(s).map(([n, [t, c]]) => [n, Math.round(t), c]).sort((a, b) => b[1] - a[1]); });
  console.log(JSON.stringify(P));
  await b.close();
})();
