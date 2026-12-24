// ---------- Giorno e notte (0.31.0, 15/12, richiesta dell'utente: "aggiungi tutto") ----------
// Un giorno dura DAY.len secondi di gioco (12 minuti a velocità normale): la sera il cielo si scalda, poi la città
// diventa blu scura e si accendono le finestre delle case, i lampioni e i fari delle auto; all'alba si spegne tutto.
// Come si disegna (render.js chiama nightFrameStart / nightBuilding / nightComposite):
// - il buio è UNA tela sopra tutto il mondo con 'multiply' (un colore per ora del giorno);
// - le finestre accese: per ogni edificio si trovano una volta le finestre che si vedono (buildingWindows: lo si
//   disegna su una tela finta e drawDoor dà i quadrilateri), poi a ogni fotogramma, quando l'edificio si disegna,
//   si colorano in una tela a parte (NIGHT.M) alla loro posizione; un edificio disegnato dopo (che sta davanti) prima
//   cancella da quella tela la sua sagoma (la sua tela in memoria, 'destination-out'), così le finestre dietro restano
//   coperte. Alla fine la tela delle finestre va sopra il buio, più un alone leggero;
// - lampioni (posizioni prese mentre si disegnano) e fari: aloni con 'lighter' sopra il buio.
// game.dayT = secondi dall'inizio del giorno (salvato). Il giorno non accelera con la velocità del gioco (0.36.3, richiesta
// dell'utente): economyUpdate passa il tempo diviso game.speed, così a 2x e 5x dura sempre 12 minuti veri.
// settings.dayNight = false: sempre giorno (Opzioni).
const DAY = { len: 720, start: 8 };   // ore di gioco: 1 ora = 30 s
const NIGHT = { panMs: 180, be: 0, bf: 0, bt: 0, dx: 0, dy: 0, blds: [], budget: 6, spent: 0, more: false, k: 0, on: false, M: null, mc: null, lamps: [], T: null, glow: null, lit: 0.6, warm: 0 };

function dayHour() { return ((game.dayT || 0) / DAY.len * 24 + 24) % 24; }
function dayTick(dt) {
  const t = (game.dayT ?? DAY.start / 24 * DAY.len) + dt;
  if (t >= DAY.len) game.dayN = (game.dayN || 0) + 1;   // un giorno in più: le stagioni (weather.js)
  game.dayT = t % DAY.len;
  if (typeof weatherTick === 'function') weatherTick(dt);   // meteo (weather.js)
}
function dayNightOn() { return !window.__noDayNight && (typeof settings === 'undefined' || settings.dayNight !== false); }   // __noDayNight: prove vecchie
// quanto è buio (0 giorno, 1 notte piena) e quanto è caldo il cielo del tramonto/alba
function nightLevel(h) {
  const ramp = (a, b) => Math.max(0, Math.min(1, (h - a) / (b - a)));
  if (h >= 18 && h < 21.5) return ramp(18.5, 21.5);
  if (h >= 21.5 || h < 4.5) return 1;
  if (h < 7) return 1 - ramp(4.5, 7);
  return 0;
}
function duskLevel(h) {   // tramonto 17.5..21 e alba 4.5..7.5: cielo arancione
  const bump = (a, m, b) => h <= a || h >= b ? 0 : h < m ? (h - a) / (m - a) : (b - h) / (b - m);
  return Math.max(bump(17.5, 19.6, 21.5), bump(4.5, 6, 7.5) * 0.8);
}
// finestre accese: tante la sera, poche nel cuore della notte, qualcuna all'alba
function litShare(h) {
  if (h >= 17 && h < 23) return 0.72;
  if (h >= 23 || h < 1) return 0.55;
  if (h < 4.5) return 0.3;
  return 0.5;
}
function nightTintRGB(k, w) {
  const N = [96, 110, 168], D = [255, 196, 150];
  const r = 255 + (D[0] - 255) * w, g = 255 + (D[1] - 255) * w, b = 255 + (D[2] - 255) * w;
  return [r + (N[0] - r) * k, g + (N[1] - g) * k, b + (N[2] - b) * k];
}
function nightTint(k, w) {   // colore del 'multiply': bianco = niente, blu scuro di notte, arancione al tramonto
  const N = [96, 110, 168], D = [255, 196, 150];
  const r = 255 + (D[0] - 255) * w, g = 255 + (D[1] - 255) * w, b = 255 + (D[2] - 255) * w;
  return 'rgb(' + Math.round(r + (N[0] - r) * k) + ',' + Math.round(g + (N[1] - g) * k) + ',' + Math.round(b + (N[2] - b) * k) + ')';
}

// ---- finestre degli edifici ----
let WIN_COLLECT = null;
function glassyColor(col) {
  if (typeof col !== 'string' || col[0] !== '#' || col.length < 7) return false;
  const r = parseInt(col.slice(1, 3), 16), g = parseInt(col.slice(3, 5), 16), b = parseInt(col.slice(5, 7), 16);
  return b > r + 25 && b >= g - 10;
}
// chiamata da drawDoor: questa apertura è una finestra (o una vetrata) che di notte si accende?
function isNightWindow(d) {
  if (d.paint || d.door === true) return false;
  if (d.win) return true;
  const h = d.z1 - (d.z0 || 0);
  return h >= 2.5 && h <= 14 && glassyColor(d.color);
}
// Le finestre si trovano disegnando l'edificio su una tela a parte (scala WIN_S) con ogni finestra colorata di un
// colore tutto suo (winKeyPaint, chiamata da drawDoor): i pezzi disegnati dopo (alberi, ombrelloni, portici, terrazze
// davanti, montanti delle vetrate) la coprono come nel gioco. Si tengono solo i pixel rimasti di quel colore, a strisce
// per riga (y, x0, x1, finestra): così la luce sta solo dove la finestra si vede davvero.
const WIN_S = 2;
let WIN_CV = null;
function winCollect(q) { const k = WIN_COLLECT.length + 1; WIN_COLLECT.push(q); return k; }
// vetro disegnato a mano (paint, after) che di notte si accende: si chiama dopo averlo disegnato, con i 4 angoli sullo
// schermo. always = acceso sempre (insegne e atrio del cinema), altrimenti come le altre finestre (a caso)
function winGlow(c, q, always) { if (!WIN_COLLECT) return; const k = winCollect(q); if (always) q.always = true; winKeyPaint(c, q, k); }
// colore-chiave di una nuova luce accesa sempre (per disegnare a mano forme che di notte si accendono, es. le lettere
// dell'insegna del cinema); null se non si stanno cercando le finestre
function winKeyColor(q) { if (!WIN_COLLECT) return null; const k = winCollect(q); q.always = true; return 'rgb(3,' + ((k >> 8) & 255) + ',' + (k & 255) + ')'; }
function winKeyPaint(c, q, k) {
  c.save(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.fillStyle = 'rgb(3,' + ((k >> 8) & 255) + ',' + (k & 255) + ')';
  c.beginPath(); c.moveTo(q[0][0], q[0][1]); c.lineTo(q[1][0], q[1][1]); c.lineTo(q[2][0], q[2][1]); c.lineTo(q[3][0], q[3][1]); c.closePath(); c.fill();
  c.restore();
}
function buildingWindows(b) {
  const D = dimsOf(b), x = b.ax + D.w - 1, y = b.ay + D.h - 1, base = game.map[b.ay][b.ax].elev;
  const key = [b.kind, b.rot | 0, b.look | 0, b.variant | 0, b.level | 0, b.hlevel | 0, b.small ? 1 : 0, b.ax, b.ay, base, b.closed ? 1 : 0, b.fillStep | 0].join('|');
  if (b._wins && b._wins.key === key) return b._wins;
  const box = bcacheBox(b, base), W = Math.ceil((box.x1 - box.x0) * WIN_S), H = Math.ceil((box.y1 - box.y0) * WIN_S);
  const out = { key, n: 0, runs: null, area: null, x0: box.x0, y0: box.y0, rx0: 0, ry0: 0, rx1: 0, ry1: 0, em: null };
  b._wins = out;
  if (W * H > 4e6) return out;
  if (!WIN_CV) WIN_CV = document.createElement('canvas');
  if (WIN_CV.width < W || WIN_CV.height < H) { WIN_CV.width = Math.max(W, WIN_CV.width); WIN_CV.height = Math.max(H, WIN_CV.height); }
  const g = WIN_CV.getContext('2d', { willReadFrequently: true });
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.setTransform(WIN_S, 0, 0, WIN_S, -box.x0 * WIN_S, -box.y0 * WIN_S);
  const keep = [DETAIL, FINE, animSeen, waterSeen, LOT_CUR], list = [];
  WIN_COLLECT = list; DETAIL = true; FINE = true; LOT_CUR = null;
  try { drawBuildingOn0(g, x, y, b); } catch (e) { list.length = 0; }
  finally { WIN_COLLECT = null; [DETAIL, FINE, animSeen, waterSeen, LOT_CUR] = keep; }
  if (!list.length) return out;
  const px = g.getImageData(0, 0, W, H).data, runs = [], n = list.length;
  let rx0 = 1e9, ry0 = 1e9, rx1 = -1, ry1 = -1;
  for (let yy = 0; yy < H; yy++) {
    let cur = 0, start = 0;
    for (let xx = 0; xx <= W; xx++) {
      let k = 0;
      if (xx < W) { const i = (yy * W + xx) * 4; if (px[i] === 3 && px[i + 3] === 255) { k = (px[i + 1] << 8) | px[i + 2]; if (k > n) k = 0; } }
      if (k !== cur) {
        if (cur) { runs.push(yy, start, xx, cur); if (start < rx0) rx0 = start; if (xx > rx1) rx1 = xx; if (yy < ry0) ry0 = yy; if (yy + 1 > ry1) ry1 = yy + 1; }
        cur = k; start = xx;
      }
    }
  }
  if (!runs.length) return out;
  out.n = n; out.runs = Int32Array.from(runs); out.rx0 = rx0; out.ry0 = ry0; out.rx1 = rx1; out.ry1 = ry1;
  // ogni finestra con il suo numero a caso (sempre lo stesso): si accende se è sotto la parte di finestre accese;
  // le vetrate grandi (pareti di vetro, fasce della torre) più tenui, se no sembravano insegne al neon
  out.rank = new Float32Array(n + 1); out.big = new Uint8Array(n + 1);
  list.forEach((q, i) => { out.rank[i + 1] = q.always ? 0 : hash(b.id, i, 91); out.big[i + 1] = q.always ? 0 : Math.abs((q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[3][0] - q[0][0]) * (q[1][1] - q[0][1])) > 34 ? 1 : 0; });
  return out;
}
// tela delle finestre accese dell'edificio per questa parte di finestre accese (rifatta solo quando la parte cambia)
function winEmit(b, share) {
  const w = buildingWindows(b), sq = Math.round(share * 50);
  if (!w.runs) return (w.em = { sq, any: false });   // nessuna finestra: lo si ricorda (prima tornava null e a ogni fotogramma la tela delle finestre si rifaceva da capo)
  if (w.em && w.em.sq === sq) return w.em;
  const W = w.rx1 - w.rx0, H = w.ry1 - w.ry0, cv = (w.em && w.em.cv) || document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), R = w.runs;
  let any = false;
  for (const big of [0, 1]) {
    g.fillStyle = big ? 'rgba(240,191,102,0.55)' : 'rgba(255,207,114,0.93)';
    for (let i = 0; i < R.length; i += 4) { const k = R[i + 3]; if (w.big[k] !== big || w.rank[k] > share) continue; g.fillRect(R[i + 1] - w.rx0, R[i] - w.ry0, R[i + 2] - R[i + 1], 1); any = true; }
  }
  w.em = { sq, cv, any, x: w.x0 + w.rx0 / WIN_S, y: w.y0 + w.ry0 / WIN_S, w: W / WIN_S, h: H / WIN_S };
  return w.em;
}

// ---- un fotogramma ----
function nightFrameStart(c) {
  const h = dayHour(), on = dayNightOn() && !!game.map;
  NIGHT.k = on ? nightLevel(h) : 0; NIGHT.warm = on ? duskLevel(h) : 0; NIGHT.lit = litShare(h);
  NIGHT.on = NIGHT.k > 0.04;
  NIGHT.pre = !NIGHT.on && on && h >= 15.5 && h < 19 && DETAIL;   // il pomeriggio si preparano già le finestre (poco per fotogramma)
  if (typeof WXSKY !== 'undefined') WXSKY.done = false;
  const more = NIGHT.more;   // nel fotogramma prima sono rimasti edifici da accendere
  NIGHT.lamps.length = 0; NIGHT.blds.length = 0; NIGHT.T = c.getTransform(); NIGHT.spent = 0; NIGHT.more = false;
  if (!NIGHT.on) return;
  const W = c.canvas.width, H = c.canvas.height;
  if (!NIGHT.M || NIGHT.M.width !== W || NIGHT.M.height !== H) { NIGHT.M = document.createElement('canvas'); NIGHT.M.width = W; NIGHT.M.height = H; NIGHT.mc = NIGHT.M.getContext('2d'); NIGHT.sig = ''; }
  // la tela delle finestre resta quella del fotogramma prima se niente è cambiato (le finestre non si muovono: le auto e
  // la gente non contano); se cambia qualcosa (un edificio, una casa che si riempie) si rifà. Se la camera scorre (stesso
  // zoom) la tela si sposta e basta, e si rifà ogni NIGHT.panMs (0.37.4: rifarla a ogni fotogramma raddoppiava il tempo
  // di disegno scorrendo la mappa di notte); intanto sui bordi appena entrati le finestre si accendono un attimo dopo.
  const T = NIGHT.T, sig = [T.a, W, H, game.buildings.size, game.nextId, Math.round(NIGHT.lit * 50), DETAIL ? 1 : 0].join('|');
  const same = sig === NIGHT.sig && !NIGHT.dirty && !more, moved = T.e !== NIGHT.be || T.f !== NIGHT.bf, now = performance.now();
  NIGHT.reuse = same && (!moved || now - NIGHT.bt < NIGHT.panMs);
  NIGHT.dx = NIGHT.reuse ? Math.round(T.e - NIGHT.be) : 0; NIGHT.dy = NIGHT.reuse ? Math.round(T.f - NIGHT.bf) : 0;
  NIGHT.sig = sig; NIGHT.dirty = false;
  if (NIGHT.reuse) return;
  NIGHT.be = T.e; NIGHT.bf = T.f; NIGHT.bt = now;
  NIGHT.mc.setTransform(1, 0, 0, 1, 0, 0); NIGHT.mc.clearRect(0, 0, W, H);
  NIGHT.has = false; NIGHT.cells = new Set(); NIGHT.spans = null;
}
// celle di 64 px dello schermo dove ci sono già finestre accese: un edificio cancella dalla tela solo se ne tocca una
function nightCells(T, x0, y0, w, h, add) {
  const a = T.a, X0 = Math.floor((x0 * a + T.e) / 64), Y0 = Math.floor((y0 * a + T.f) / 64), X1 = Math.floor(((x0 + w) * a + T.e) / 64), Y1 = Math.floor(((y0 + h) * a + T.f) / 64);
  for (let yy = Y0; yy <= Y1; yy++) for (let xx = X0; xx <= X1; xx++) { const k = yy * 4096 + xx; if (add) NIGHT.cells.add(k); else if (NIGHT.cells.has(k)) return true; }
  return false;
}
// dopo che l'edificio b è stato disegnato sul suo tile (x, y)
function nightBuilding(c, x, y, b) {
  if (c !== ctx || !DETAIL || b.build) return;
  const D = dimsOf(b);
  if (x !== b.ax + D.w - 1 || y !== b.ay + D.h - 1) return;
  if (!NIGHT.on) {   // pomeriggio: si trovano già le finestre, 2 ms a fotogramma
    if (NIGHT.pre && !b._wins && NIGHT.spent < 2 && (isHome(b) || jobsOf(b))) { const t0 = performance.now(); buildingWindows(b); NIGHT.spent += performance.now() - t0; }
    return;
  }
  { // riquadro dell'edificio sullo schermo: le luci di auto e lampioni che ci stanno dietro non si vedono
    const e = BCACHE.get(b.id * 16 + cacheZk(c.getTransform().a));
    if (e && e.w) NIGHT.blds.push(x + y, e.x0, e.y0, e.x0 + e.w / e.s, e.y0 + e.h / e.s);
  }
  const lights = !(b.fire || b.dmg || (!isHome(b) && !jobsOf(b) && b.kind !== 'metroStation' && b.kind !== 'batteryBank'));   // parchi, parcheggi, tralicci: niente finestre (la stazione della metro ha la M e l'atrio accesi, le batterie le tacche della carica)
  const share = !lights ? 0 : isHome(b) ? (b.residents > 0 ? NIGHT.lit : 0.08) : (b.workers > 0 ? NIGHT.lit * 0.8 : 0.25);
  if (NIGHT.reuse) {   // tela del fotogramma prima: basta controllare che per questo edificio non sia cambiato niente
    const em = b._wins && b._wins.em;
    if (lights && (!em || em.sq !== Math.round(share * 50))) NIGHT.dirty = true;
    return;
  }
  const m = NIGHT.mc, T = c.getTransform();
  m.setTransform(T);
  if (NIGHT.has) {   // copre le finestre degli edifici dietro
    const s = T.a, e = BCACHE.get(b.id * 16 + cacheZk(s));
    if (e && e.cv && e.w && nightCells(T, e.x0, e.y0, e.w / e.s, e.h / e.s, false)) { m.globalCompositeOperation = 'destination-out'; m.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s); m.globalCompositeOperation = 'source-over'; }
  }
  if (!lights) return;
  // trovare le finestre di un edificio costa (lo si disegna una volta a parte): al massimo NIGHT.budget ms a fotogramma,
  // gli altri edifici si accendono nei fotogrammi dopo
  if ((!b._wins || !b._wins.em) && NIGHT.spent > NIGHT.budget) { NIGHT.more = true; return; }
  const t0 = performance.now();
  const em = winEmit(b, share);
  NIGHT.spent += performance.now() - t0;
  if (!em || !em.any) return;
  m.imageSmoothingEnabled = true;
  m.drawImage(em.cv, em.x, em.y, em.w, em.h);
  nightCells(T, em.x, em.y, em.w, em.h, true);
  NIGHT.has = true;
}
// lampione acceso: punto della lampada e del piede (coordinate del mondo)
function nightLamp(c, hd, foot, d) { if (NIGHT.on && c === ctx && DETAIL) NIGHT.lamps.push(hd[0], hd[1], foot[0], foot[1], d); }
// rettangoli dello schermo con finestre accese (dalle celle di nightCells), rifatti solo quando la tela si rifà
function nightSpans(W, H) {
  if (NIGHT.spans) return NIGHT.spans;
  const rows = new Map();
  for (const k of NIGHT.cells) { const yy = Math.round(k / 4096), xx = k - yy * 4096; if (yy < 0 || xx < 0 || yy * 64 >= H || xx * 64 >= W) continue; (rows.get(yy) || rows.set(yy, []).get(yy)).push(xx); }
  const out = [];
  for (const [yy, xs] of rows) {
    xs.sort((a, b) => a - b);
    for (let i = 0; i < xs.length;) { let j = i; while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++; const x = xs[i] * 64, y = yy * 64; out.push([x, y, Math.min(W, (xs[j] + 1) * 64) - x, Math.min(H, y + 64) - y]); i = j + 1; }
  }
  return (NIGHT.spans = out);
}
// la luce nel punto (x, y) del mondo, su un tile a profondità d, sta dietro un edificio disegnato dopo?
function nightHidden(x, y, d) {
  const B = NIGHT.blds;
  for (let i = 0; i < B.length; i += 5) if (B[i] > d && x > B[i + 1] && x < B[i + 3] && y > B[i + 2] && y < B[i + 4]) return true;
  return false;
}

function nightGlowSprite() {
  if (NIGHT.glow) return NIGHT.glow;
  const g = document.createElement('canvas'); g.width = g.height = 64;
  const x = g.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,236,170,1)'); r.addColorStop(0.25, 'rgba(255,214,130,0.55)'); r.addColorStop(1, 'rgba(255,190,100,0)');
  x.fillStyle = r; x.fillRect(0, 0, 64, 64);
  return (NIGHT.glow = g);
}
// LUCE VERA (0.48.0, 20/12, l'utente: "l'illuminazione di notte è un po' strana"): le pozze di luce non sono più un
// alone chiaro che si somma sopra il buio (sembrava nebbia) ma riportano i colori veri delle cose illuminate.
// 'color-dodge' divide il colore scuro per (1 - s), cioè lo MOLTIPLICA (il nero resta nero): s è scelto perché al centro
// della pozza il buio del 'multiply' (nightTintRGB) torni al colore della luce L (0..1 per canale, 1 = come di giorno).
// Usare con c.globalCompositeOperation = 'color-dodge' (nightPool).
const NLIGHT = { key: '', spr: new Map(), bulb: new Map() };
function nightLightSprite(L) {
  const key = Math.round(NIGHT.k * 24) + ',' + Math.round((NIGHT.warm || 0) * 12);
  if (key !== NLIGHT.key) { NLIGHT.key = key; NLIGHT.spr.clear(); }
  const id = L.join(','); let g = NLIGHT.spr.get(id); if (g) return g;
  const t = nightTintRGB(NIGHT.k, NIGHT.warm || 0), sv = [0, 1, 2].map(i => Math.max(0, Math.min(0.9, 1 - t[i] / (255 * L[i]))));
  g = document.createElement('canvas'); g.width = g.height = 64;
  const x = g.getContext('2d'), rg = x.createRadialGradient(32, 32, 0, 32, 32, 32), c = 'rgba(' + sv.map(v => Math.round(v * 255)).join(',') + ',';
  rg.addColorStop(0, c + '1)'); rg.addColorStop(0.3, c + '0.82)'); rg.addColorStop(0.62, c + '0.34)'); rg.addColorStop(1, c + '0)');
  x.fillStyle = rg; x.fillRect(0, 0, 64, 64);
  NLIGHT.spr.set(id, g); return g;
}
// la stessa luce, uniforme (per riempire una zona ritagliata)
function nightLightFill(L) { const t = nightTintRGB(NIGHT.k, NIGHT.warm || 0); return 'rgb(' + [0, 1, 2].map(i => Math.round(255 * Math.max(0, Math.min(0.9, 1 - t[i] / (255 * L[i]))))).join(',') + ')'; }
// pozza di luce (coordinate dello schermo): ellisse rx x ry, luce L, forza a (0..1). Il chiamante mette 'color-dodge'
function nightPool(c, x, y, rx, ry, L, a) {
  if (a <= 0.01 || x + rx < 0 || y + ry < 0 || x - rx > c.canvas.width || y - ry > c.canvas.height) return;
  c.globalAlpha = Math.min(1, a); c.drawImage(nightLightSprite(L), x - rx, y - ry, 2 * rx, 2 * ry);
}
// lampadina colorata: punto chiaro quasi bianco e alone del suo colore (da sommare: 'lighter')
function nightBulbSprite(hex) {
  let g = NLIGHT.bulb.get(hex); if (g) return g;
  g = document.createElement('canvas'); g.width = g.height = 32;
  const x = g.getContext('2d'), rg = x.createRadialGradient(16, 16, 0, 16, 16, 16), rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (f, a) => 'rgba(' + rgb.map(v => Math.round(v + (255 - v) * f)).join(',') + ',' + a + ')';
  rg.addColorStop(0, mix(0.75, 1)); rg.addColorStop(0.14, mix(0.35, 0.95)); rg.addColorStop(0.36, mix(0, 0.42)); rg.addColorStop(0.7, mix(0, 0.1)); rg.addColorStop(1, mix(0, 0));
  x.fillStyle = rg; x.fillRect(0, 0, 32, 32);
  NLIGHT.bulb.set(hex, g); return g;
}
function nightRedSprite() {
  if (NIGHT.red) return NIGHT.red;
  const g = document.createElement('canvas'); g.width = g.height = 32;
  const x = g.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,90,70,1)'); r.addColorStop(0.3, 'rgba(255,40,30,0.6)'); r.addColorStop(1, 'rgba(255,0,0,0)');
  x.fillStyle = r; x.fillRect(0, 0, 32, 32);
  return (NIGHT.red = g);
}
const NL_WARM = [1.12, 0.96, 0.7];   // luce dei lampioni (calda, un po' più chiara del giorno sotto la lampada)
// buio, finestre accese, lampioni e fari: dopo tutto il mondo, prima delle icone
function nightComposite(c) {
  if (!NIGHT.on) return;
  const k = NIGHT.k, W = c.canvas.width, H = c.canvas.height, T = NIGHT.T || c.getTransform(), z = T.a;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  skyMultiply(c, nightTintRGB(k, NIGHT.warm));   // buio, cielo coperto e nuvole in una passata sola (weather.js)
  c.globalAlpha = 1;
  // finestre accese (ancora un po' scure al tramonto) e un alone morbido intorno
  if (NIGHT.has) {
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = Math.min(1, k * 1.15);
    // solo i pezzi di schermo dove ci sono finestre accese (celle di 64 px unite per riga): copiare tutta la tela,
    // quasi tutta trasparente, costava un quarto del fotogramma di notte (0.37.4)
    const dx = NIGHT.dx, dy = NIGHT.dy;
    for (const r of nightSpans(W, H)) c.drawImage(NIGHT.M, r[0], r[1], r[2], r[3], r[0] + dx, r[1] + dy, r[2], r[3]);   // (niente alone sulle finestre: due copie in più di tutto lo schermo dimezzavano i fotogrammi)
  }
  c.globalCompositeOperation = 'lighter';
  const gl = nightGlowSprite();
  c.imageSmoothingEnabled = true;
  // lampioni: la lampada e la pozza di luce sulla strada
  const L = NIGHT.lamps, LP = [];
  for (let i = 0; i < L.length; i += 5) {
    if (nightHidden(L[i], L[i + 1], L[i + 4])) continue;
    const hx = L[i] * z + T.e, hy = L[i + 1] * z + T.f, fx = L[i + 2] * z + T.e, fy = L[i + 3] * z + T.f;
    if (hx < -60 || hx > W + 60 || fy < -60 || hy > H + 60) continue;
    LP.push(hx, hy, fx, fy);
  }
  // pozze di luce vera sotto i lampioni (riportano i colori di strada, marciapiede, auto), poi la lampada che brilla
  c.globalCompositeOperation = 'color-dodge';
  for (let i = 0; i < LP.length; i += 4) nightPool(c, LP[i + 2], LP[i + 3], 26 * z, 13 * z, NL_WARM, 0.9 * k);
  // la lampada: un punto chiaro con un alone piccolo (l'alone grande sul prato sembrava nebbia)
  c.globalCompositeOperation = 'lighter';
  const lb = nightBulbSprite('#ffd58a');
  for (let i = 0; i < LP.length; i += 4) { c.globalAlpha = k; const s = 4.5 * z; c.drawImage(lb, LP[i] - s, LP[i + 1] - s, 2 * s, 2 * s); }
  if (typeof leisureNightGlow === 'function') leisureNightGlow(c, T, z, k, W, H, gl);   // insegne del cinema (leisure.js)
  if (typeof stadiumNightGlow === 'function') stadiumNightGlow(c, T, z, k, W, H);   // fari dello stadio durante la partita (mall.js)
  if (typeof arenaNightGlow === 'function') arenaNightGlow(c, T, z, k, W, H);   // stadio professionale: strisce LED, fari, campo illuminato (arena.js)
  if (typeof officeNightGlow === 'function') officeNightGlow(c, T, z, k, W, H, gl);   // lanterna e luce rossa del grattacielo (offices.js)
  if (typeof telecomNightGlow === 'function') telecomNightGlow(c, T, z, k, W, H);   // luci rosse di antenne e torri, led della server farm (telecom-bld.js)
  if (typeof researchNightGlow === 'function') researchNightGlow(c, T, z, k, W, H);   // anello dell'acceleratore e luce del radiotelescopio (research-bld.js)
  if (typeof apNightGlow === 'function') apNightGlow(c, T, z, k, W, H, gl);   // lampioni, archi e lampadine del parco divertimenti (amuse-night.js)
  // da lontano (niente finestre): un puntino di luce calda sugli edifici abitati o al lavoro
  if (z < 1) for (const b of game.buildings.values()) {
    if (b.build || !((isHome(b) && b.residents > 0) || (jobsOf(b) && b.workers))) continue;
    if (hash(b.id, 3, 91) > NIGHT.lit) continue;
    const D = dimsOf(b), q = iso(b.ax, b.ay, D.w / 2, D.h / 2, game.map[b.ay][b.ax].elev + (BUILDINGS[b.kind].height || 20) * 0.45 / STEP);
    const sx = q[0] * z + T.e, sy = q[1] * z + T.f;
    if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue;
    const r = (D.w + D.h) * 3.2 * z + 2;
    c.globalAlpha = 0.55 * k; c.drawImage(gl, sx - r, sy - r, 2 * r, 2 * r);
  }
  // fari delle auto e dei furgoni: il cono di luce sulla strada davanti, i fari se il muso guarda lo schermo, le luci
  // rosse dietro se il retro guarda lo schermo. 17/12 (l'utente: "di notte le macchine avevano un quadrato rosso dietro"):
  // prima un rettangolo rosso pieno in mezzo al retro, disegnato sopra a tutto anche quando il retro non si vede
  // (auto che vengono verso lo schermo): stava sul tetto o sul fianco. Ora due bagliori rossi negli angoli del retro
  if (z >= 1) {
    const red = nightRedSprite();
    for (const v of vehicles) {
      if (!v.pts || v.kind === 'ship' || v.kind === 'railcar' || v.kind === 'ped' || v.parked || v._fade === 0) continue;   // (dentro il tunnel niente luci)
      const p = v.pos || vehiclePos(v), a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
      if (!p || !a || !b) continue;
      let dx = b[0] - a[0], dy = b[1] - a[1]; const n = Math.hypot(dx, dy); if (n < 1e-6) continue;
      const sg = a[5] === 2 ? -1 : 1; dx = dx / n * sg; dy = dy / n * sg;
      if (nightHidden(...iso(p.mx, p.my, 0, 0, p.h), Math.floor(p.mx) + Math.floor(p.my))) continue;   // auto dietro una casa
      const L2 = halfLen(v), W2 = v.kind === 'bus' ? 0.12 : v.kind === 'car' || v.kind === 'police' || v.kind === 'taxi' || v.kind === 'roadwork' ? 0.085 : 0.1;
      const P = (f, l, s) => { const q = iso(p.mx + dx * f - dy * l, p.my + dy * f + dx * l, 0, 0, p.h); return [q[0] * z + T.e, q[1] * z + T.f - s * z]; };
      const f = P(L2, 0, 2), cone = P(L2 + 0.55, 0, 0);
      if (f[0] < -40 || f[0] > W + 40 || f[1] < -40 || f[1] > H + 40) continue;
      const fa = v._fade == null ? 1 : v._fade;
      c.globalAlpha = 0.5 * k * fa; const cw = 11 * z; c.drawImage(gl, cone[0] - cw, cone[1] - cw * 0.55, 2 * cw, 1.1 * cw);
      if (dx + dy > 0.3) {   // il muso guarda lo schermo: i due fari
        c.globalAlpha = 0.85 * k * fa; const hs = 1.6 * z;
        for (const l of [-W2, W2]) { const q = P(L2, l * 0.75, 2); c.drawImage(gl, q[0] - hs, q[1] - hs, 2 * hs, 2 * hs); }
      } else if (dx + dy < -0.3) {   // il retro guarda lo schermo: le due luci rosse
        c.globalAlpha = 0.9 * k * fa; const rs = 1.4 * z, hz = v.kind === 'bus' ? 3 : 2.4;
        for (const l of [-W2, W2]) { const q = P(-L2, l * 0.75, hz); c.drawImage(red, q[0] - rs, q[1] - rs, 2 * rs, 2 * rs); }
      }
    }
  }
  c.restore();
  if (NIGHT.more) requestDraw();   // ci sono ancora edifici da accendere
}

// il cielo cambia piano: si ridisegna quando la luce è cambiata abbastanza (anche a mappa ferma)
let NIGHT_DRAWN = -1;
function nightRedraw() {
  if (!game.map) return;
  const h = dayHour(), v = dayNightOn() ? Math.round((nightLevel(h) + duskLevel(h)) * 60) + (litShare(h) * 100 | 0) * 1000 : -2;
  if (v !== NIGHT_DRAWN) { NIGHT_DRAWN = v; requestDraw(); }
}
// ---- orologio in alto: icona del tempo (sole, luna, nuvole, pioggia...), l'ora, la stagione (weather.js) ----
// (0.37.0: prima era un testo con il sole o la luna; ora icone disegnate come quelle della barra)
let CLOCK_LAST = '';
function updateClock() {
  const el = document.getElementById('clock');
  if (!el) return;
  const dn = dayNightOn(), wx = typeof weatherOn === 'function' && weatherOn();
  const on = (dn || wx) && game.started;
  el.hidden = !on;
  if (!on) return;
  if (!el.querySelector('.ck-wx')) {
    el.textContent = '';
    const cv = cl => { const c = document.createElement('canvas'); c.width = c.height = 32; c.className = cl; return c; };
    const sp = cl => { const s = document.createElement('span'); s.className = cl; return s; };
    el.append(cv('ck-wx'), sp('ck-t'), cv('ck-se'), sp('ck-sl'));
    CLOCK_LAST = '';
  }
  const h = dayHour(), hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
  const night = dn && nightLevel(h) > 0.5, kind = wx ? wxKind() : 'clear', se = wx ? seasonIdx() : -1;
  const key = [dn ? hh * 60 + mm : -1, night, kind, se, wx ? seasonDay() : 0, LANG_CUR()].join('|');
  if (key === CLOCK_LAST) return;
  CLOCK_LAST = key;
  const t = el.querySelector('.ck-t'), sl = el.querySelector('.ck-sl'), cse = el.querySelector('.ck-se');
  if (typeof wxIcon === 'function') wxIcon(el.querySelector('.ck-wx').getContext('2d'), kind, night);
  t.textContent = dn ? String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') : '';
  t.hidden = !dn;
  cse.hidden = sl.hidden = se < 0;
  if (se >= 0) { seasonIcon(cse.getContext('2d'), se); sl.textContent = TR(SEASON_NAMES[se]); }
  el.title = (dn ? TR('Ora del giorno') + ': ' + t.textContent + ' · ' : '') + (wx ? TR(WX.names[kind]) + ' · ' + TR('{s}, giorno {d} di {n}', { s: TR(SEASON_NAMES[se]), d: seasonDay(), n: SEASON.days }) : '');
}
const LANG_CUR = () => (typeof LANG !== 'undefined' ? LANG : '');
// quanto la gente esce a quell'ora (viaggi in traffic.js): poco di notte, di più la mattina e la sera
function tripHourMul() {
  if (!dayNightOn()) return 1;
  const h = dayHour();
  if (h >= 23 || h < 5) return 0.25;
  if (h >= 7 && h < 9) return 1.6;
  if (h >= 17 && h < 19.5) return 1.4;
  if (h >= 21) return 0.6;
  return 1;
}
