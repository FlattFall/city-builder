// tempo di caricamento con rete e CPU lente: node measure.js <url> [rtt ms] [kbps] [cpu x] [ripetizioni]
const { chromium } = require('playwright');
(async () => {
  const [url, rtt = 150, kbps = 1600, cpu = 4, reps = 3] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--ignore-certificate-errors'] });
  const out = [];
  for (let i = 0; i < +reps; i++) {
    const ctx = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 844, height: 390 } });
    const p = await ctx.newPage();
    await p.addInitScript(() => { localStorage.setItem('citybuilder.tutorial', 'off'); });
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: +rtt, downloadThroughput: +kbps * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: +cpu });
    const t0 = Date.now();
    await p.goto(url, { waitUntil: 'load', timeout: 180000 });
    const tl = Date.now() - t0;
    const m = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; const r = performance.getEntriesByType('resource'); return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), bytes: r.reduce((a, x) => a + (x.transferSize || 0), 0), n: r.length, scripts: Math.round(r.filter(x => x.initiatorType === 'script').reduce((a, x) => Math.max(a, x.responseEnd), 0)) }; });
    out.push(Object.assign({ wall: tl }, m));
    await ctx.close();
  }
  console.log(JSON.stringify(out));
  await b.close();
})();
