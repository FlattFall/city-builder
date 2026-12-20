// ---------- Grafici della città (0.49.0, richiesta dell'utente: "grafici intuitivi") ----------
// Ogni minuto di gioco (quando la finestra Produzione chiude il minuto, statsTick in economy.js) si segna un punto:
// abitanti, fondi, felicità, chi lavora e guadagno del minuto. Si tengono al massimo HIST.max punti: quando sono
// troppi si uniscono a due a due e un punto vale il doppio dei minuti (game.hist.step). Si salvano con la partita.
// Nella finestra Produzione la scheda "Grafici": cinque grafici semplici con il valore di adesso e quanto è cambiato,
// tre intervalli (ultima ora, 6 ore, tutta la partita) e, passando col mouse o col dito, il valore di quel minuto.
const HIST = { max: 480 };
const CH = { tab: 'summary', range: 60, hover: null };   // scheda aperta, minuti mostrati (0 = tutta la partita), punto sotto il mouse

function histSig() { const H = game.hist; return H ? H.pts.length + ':' + H.step + ':' + CH.range : ''; }
function histReset() { game.hist = { step: 1, pts: [] }; }
function histSample(run) {
  if (!game.hist) histReset();
  const H = game.hist;
  H.pts.push([game.population || 0, Math.round(game.money || 0), game.happy == null ? -1 : Math.round(game.happy), Math.min(game.population || 0, game.employed || 0), Math.round(run || 0)]);
  if (H.pts.length > HIST.max) {   // troppi punti: si uniscono a due a due (la media; fondi e abitanti il secondo dei due)
    const out = [];
    for (let i = 0; i + 1 < H.pts.length; i += 2) { const a = H.pts[i], b = H.pts[i + 1]; out.push([b[0], b[1], a[2] < 0 || b[2] < 0 ? b[2] : Math.round((a[2] + b[2]) / 2), b[3], Math.round((a[4] + b[4]) / 2)]); }
    if (H.pts.length % 2) out.push(H.pts[H.pts.length - 1]);
    H.pts = out; H.step *= 2;
  }
}
function histSave() { return game.hist && game.hist.pts.length ? { s: game.hist.step, p: game.hist.pts } : undefined; }
function histLoad(d) { game.hist = d && Array.isArray(d.p) ? { step: d.s || 1, pts: d.p.filter(q => Array.isArray(q) && q.length >= 5) } : { step: 1, pts: [] }; }

// scheda in cima alla finestra Produzione: Riepilogo / Grafici
function statsTabs(box) {
  const bar = document.createElement('div'); bar.className = 'st-tabs';
  for (const [id, label] of [['summary', TR('Riepilogo')], ['charts', TR('Grafici')]]) {
    const b = document.createElement('button'); b.className = 'st-tab' + (CH.tab === id ? ' on' : ''); b.textContent = label; b.dataset.tab = id;
    b.addEventListener('click', () => { CH.tab = id; CH.hover = null; renderStats(); const sc = document.querySelector('#stats .ov-body'); if (sc) sc.scrollTop = 0; });
    bar.appendChild(b);
  }
  box.appendChild(bar);
}

function renderCharts(box) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const H = game.hist || { step: 1, pts: [] }, step = H.step || 1;
  // intervallo
  const rb = el('div', 'ch-range');
  rb.appendChild(el('span', null, TR('Mostra:')));
  for (const [m, label] of [[60, TR('Ultima ora')], [360, TR('6 ore')], [0, TR('Tutta la partita')]]) {
    const b = el('button', 'ch-rbtn' + (CH.range === m ? ' on' : ''), label);
    b.addEventListener('click', () => { CH.range = m; CH.hover = null; renderStats(); });
    rb.appendChild(b);
  }
  box.appendChild(rb);
  let pts = H.pts;
  if (CH.range) pts = pts.slice(-Math.max(2, Math.ceil(CH.range / step) + 1));
  if (pts.length < 2) {
    box.appendChild(el('div', 'st-tip info', TR('I grafici si riempiono mentre giochi: ogni minuto si aggiunge un punto. Torna tra qualche minuto.')));
    return;
  }
  const n = pts.length, minutes = (n - 1) * step;
  const span = minutes >= 120 ? TR('{n} ore', { n: Math.round(minutes / 6) / 10 }) : TR('{n} minuti', { n: minutes });
  box.appendChild(el('div', 'pnote', TR('Ultimi {t} di gioco, un punto ogni {s} min. Passa col mouse (o tocca) un grafico per vedere i valori.', { t: span, s: step })));
  const grid = el('div', 'ch-grid');
  box.appendChild(grid);
  const fmtN = v => Math.round(v).toLocaleString(LOCALE());
  const eur = v => (v > 0 ? '+' : v < 0 ? '−' : '') + money(Math.abs(Math.round(v)));
  const ago = i => { const m = (n - 1 - i) * step; return m ? (m >= 120 ? TR('{n} ore fa', { n: Math.round(m / 6) / 10 }) : TR('{n} min fa', { n: m })) : TR('adesso'); };
  const P = k => pts.map(q => q[k]);
  const pop = P(0), mon = P(1), hap = P(2).map(v => v < 0 ? null : v), wk = P(3), un = pts.map(q => Math.max(0, q[0] - q[3])), gain = P(4);
  const change = (arr, f, good = 1) => { const a = arr.find(v => v != null), b = arr[arr.length - 1]; if (a == null || b == null) return null; const d = b - a; return { d, txt: d ? (d > 0 ? '▲ ' : '▼ ') + f(Math.abs(d)) : TR('stabile'), cls: d * good > 0 ? 'pos' : d * good < 0 ? 'neg' : '' }; };
  const card = (key, title, now, ch, legend, draw, tip) => {
    const c = el('div', 'ch-card');
    const head = el('div', 'ch-head');
    head.append(el('span', 'ch-title', title), el('b', 'ch-now', now));
    if (ch) head.appendChild(el('span', 'ch-chg ' + ch.cls, ch.txt));
    c.appendChild(head);
    const cv = el('canvas', 'ch-cv');
    c.appendChild(cv);
    if (legend) { const lg = el('div', 'ch-leg'); for (const [col, t] of legend) { const s = el('span'); const dot = el('i'); dot.style.background = col; s.append(dot, document.createTextNode(t)); lg.appendChild(s); } c.appendChild(lg); }
    const info = el('div', 'ch-info'); c.appendChild(info);
    grid.appendChild(c);
    requestAnimationFrame(() => {
      const W = Math.max(200, Math.floor(cv.clientWidth || 300)), Hh = 120, dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = Hh * dpr; cv.style.height = Hh + 'px';
      const g = cv.getContext('2d'); g.scale(dpr, dpr);
      const L = 6, R = 6, T = 8, B = 16, w = W - L - R, h = Hh - T - B;
      const X = i => L + (n > 1 ? i / (n - 1) : 0) * w;
      const paint = () => {
        g.clearRect(0, 0, W, Hh);
        const sel = CH.hover && CH.hover.key === key ? CH.hover.i : null;
        draw(g, { X, T, h, w, L, B: T + h, W, n, sel });
        // tempo sotto: inizio e adesso
        g.fillStyle = '#7f8aa3'; g.font = '10px sans-serif'; g.textAlign = 'left'; g.fillText(ago(0), L, Hh - 3); g.textAlign = 'right'; g.fillText(TR('adesso'), W - R, Hh - 3);
        if (sel != null) {
          g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(X(sel)) + 0.5, T); g.lineTo(Math.round(X(sel)) + 0.5, T + h); g.stroke();
          info.textContent = ago(sel) + ': ' + tip(sel);
        } else info.textContent = '';
      };
      paint();
      const pick = e => { const r = cv.getBoundingClientRect(); const x = e.clientX - r.left; const i = Math.max(0, Math.min(n - 1, Math.round((x - L) / w * (n - 1)))); CH.hover = { key, i }; paint(); };
      cv.addEventListener('pointermove', pick); cv.addEventListener('pointerdown', pick);
      cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { CH.hover = null; paint(); } });
    });
  };
  // linea con l'area sotto; zero visibile se i valori passano sotto zero
  const lineChart = (vals, col, opt = {}) => (g, D) => {
    const v = vals.filter(x => x != null);
    let lo = opt.min != null ? opt.min : Math.min(...v), hi = opt.max != null ? opt.max : Math.max(...v);
    if (opt.min == null) { if (lo > 0 && lo < hi * 0.6) lo = 0; }
    if (hi === lo) { hi += 1; lo = Math.max(opt.min != null ? opt.min : -Infinity, lo - 1); }
    const pad = (hi - lo) * 0.08; if (opt.max == null) hi += pad; if (opt.min == null && lo !== 0) lo -= pad;
    const Y = x => D.T + D.h - (x - lo) / (hi - lo) * D.h;
    if (opt.bands) for (const [a, b, bc] of opt.bands) { g.fillStyle = bc; g.fillRect(D.L, Y(b), D.w, Y(a) - Y(b)); }
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
    for (let k = 0; k <= 2; k++) { const y = Math.round(D.T + D.h * k / 2) + 0.5; g.beginPath(); g.moveTo(D.L, y); g.lineTo(D.L + D.w, y); g.stroke(); }
    if (lo < 0 && hi > 0) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(D.L, Y(0)); g.lineTo(D.L + D.w, Y(0)); g.stroke(); g.setLineDash([]); }
    // valori in alto e in basso (a destra)
    g.fillStyle = '#7f8aa3'; g.font = '10px sans-serif'; g.textAlign = 'right';
    g.fillText(opt.fmt(hi - (opt.max == null ? pad : 0)), D.L + D.w, D.T + 9); g.fillText(opt.fmt(lo), D.L + D.w, D.T + D.h - 2);
    const path = () => { g.beginPath(); let started = false; vals.forEach((x, i) => { if (x == null) return; const p = [D.X(i), Y(x)]; if (!started) { g.moveTo(p[0], p[1]); started = true; } else g.lineTo(p[0], p[1]); }); };
    path(); const first = vals.findIndex(x => x != null);
    g.lineTo(D.X(vals.length - 1), Y(Math.max(lo, 0))); g.lineTo(D.X(first), Y(Math.max(lo, 0))); g.closePath();
    const grd = g.createLinearGradient(0, D.T, 0, D.T + D.h); grd.addColorStop(0, col + '66'); grd.addColorStop(1, col + '08'); g.fillStyle = grd; g.fill();
    path(); g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    const li = vals.length - 1; if (vals[li] != null) { g.fillStyle = col; g.beginPath(); g.arc(D.X(li), Y(vals[li]), 3, 0, Math.PI * 2); g.fill(); }
    if (D.sel != null && vals[D.sel] != null) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(D.X(D.sel), Y(vals[D.sel]), 3.5, 0, Math.PI * 2); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(D.X(D.sel), Y(vals[D.sel]), 2.2, 0, Math.PI * 2); g.fill(); }
  };
  // barre verdi (guadagno) e rosse (perdita)
  const barChart = vals => (g, D) => {
    const mx = Math.max(1, ...vals.map(Math.abs)), hasNeg = vals.some(v => v < 0);
    const zero = hasNeg ? D.T + D.h * (Math.max(...vals, 0) / (Math.max(...vals, 0) - Math.min(...vals, 0) || 1)) : D.T + D.h;
    const sc = hasNeg ? D.h / ((Math.max(...vals, 0) - Math.min(...vals, 0)) || 1) : D.h / mx;
    const bw = Math.max(1, D.w / vals.length - 1);
    vals.forEach((v, i) => { const x = D.X(i) - bw / 2, hh = Math.abs(v) * sc; g.fillStyle = D.sel === i ? '#ffffff' : v < 0 ? '#e5574d' : '#5fcf6a'; g.fillRect(Math.round(x), v < 0 ? zero : zero - hh, Math.max(1, Math.round(bw)), Math.max(1, hh)); });
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(D.L, Math.round(zero) + 0.5); g.lineTo(D.L + D.w, Math.round(zero) + 0.5); g.stroke();
    g.fillStyle = '#7f8aa3'; g.font = '10px sans-serif'; g.textAlign = 'right'; g.fillText(eur(Math.max(...vals)), D.L + D.w, D.T + 9);
  };
  // chi lavora (verde) e chi no (arancione), uno sopra l'altro
  const workChart = (g, D) => {
    const tot = Math.max(1, ...pop), Y = x => D.T + D.h - x / tot * D.h;
    const area = (top, bot, col) => { g.beginPath(); top.forEach((v, i) => i ? g.lineTo(D.X(i), Y(v)) : g.moveTo(D.X(i), Y(v))); for (let i = bot.length - 1; i >= 0; i--) g.lineTo(D.X(i), Y(bot[i])); g.closePath(); g.fillStyle = col; g.fill(); };
    area(pop, wk, 'rgba(242,150,60,0.75)'); area(wk, wk.map(() => 0), 'rgba(95,207,106,0.8)');
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1; for (let k = 0; k <= 2; k++) { const y = Math.round(D.T + D.h * k / 2) + 0.5; g.beginPath(); g.moveTo(D.L, y); g.lineTo(D.L + D.w, y); g.stroke(); }
    g.fillStyle = '#7f8aa3'; g.font = '10px sans-serif'; g.textAlign = 'right'; g.fillText(fmtN(tot), D.L + D.w, D.T + 9);
  };
  const li = n - 1, pc = (a, b) => b ? Math.round(a / b * 100) : 0;
  card('pop', TR('Abitanti'), fmtN(pop[li]), change(pop, fmtN), null, lineChart(pop, '#4fa3ff', { fmt: fmtN }), i => fmtN(pop[i]));
  card('money', TR('Fondi'), money(mon[li]), change(mon, v => money(v)), null, lineChart(mon, '#f2c230', { fmt: v => money(Math.round(v)) }), i => money(mon[i]));
  card('gain', TR('Guadagno al minuto'), eur(gain[li]), null, [['#5fcf6a', TR('guadagno')], ['#e5574d', TR('perdita')]], barChart(gain), i => eur(gain[i]));
  if (hap.some(v => v != null)) card('happy', TR('Felicità'), hap[li] != null ? hap[li] + '%' : '–', change(hap, v => v + '%'), [['rgba(229,87,77,0.6)', TR('scontenti sotto 30')], ['rgba(95,207,106,0.6)', TR('contenti sopra 65')]],
    lineChart(hap, '#c77dff', { min: 0, max: 100, fmt: v => Math.round(v) + '%', bands: [[0, 30, 'rgba(229,87,77,0.13)'], [65, 100, 'rgba(95,207,106,0.12)']] }), i => hap[i] != null ? hap[i] + '%' : '–');
  card('work', TR('Lavoro'), TR('{p}% lavora', { p: pc(wk[li], pop[li]) }), change(un, fmtN, -1) && Object.assign(change(un, fmtN, -1), { txt: TR('senza lavoro: {t}', { t: change(un, fmtN, -1).txt }) }),
    [['#5fcf6a', TR('lavorano')], ['#f2963c', TR('senza lavoro')]], workChart, i => TR('{a} lavorano, {b} senza lavoro', { a: fmtN(wk[i]), b: fmtN(un[i]) }));
}
