// ---------- Meteo e stagioni (0.37.0, 16/12, dalla lista "aggiungi tutto") ----------
// STAGIONI: ogni SEASON.days giorni (un giorno = 12 minuti veri, daynight.js) cambia la stagione: primavera, estate,
// autunno, inverno. Si vede: in estate il prato è più caldo, in autunno gli alberi sono arancioni, rossi e gialli e
// il prato ingiallisce, in inverno neve su prati, boschi, campi e tetti, alberi spogli e pini con la neve. Conta:
// i campi crescono di più in estate e pochissimo d'inverno (SEASON_FX.crops), più turisti d'estate, pannelli solari
// più forti d'estate, d'inverno le case consumano più corrente (riscaldamento), pesca un po' meno d'inverno.
// METEO: sereno, nuvoloso, pioggia, temporale (d'inverno neve), ognuno dura qualche ora (`WX.hours`, il sereno di più; dopo
// pioggia/temporale/neve sempre sereno o nuvole); arriva e se ne va piano
// (intensità wxK). Si vede: cielo grigio, ombre delle nuvole che scorrono, pioggia con gli spruzzi, lampi e fulmini,
// fiocchi di neve, la gente con l'ombrello. Conta: con la pioggia i campi crescono un po' di più, la gente cammina
// meno (più auto), meno passanti, meno turisti; sole/nuvole/pioggia per i pannelli solari, vento forte per le pale
// eoliche; nel temporale i pescherecci restano in porto e un fulmine ogni tanto fa scoppiare un incendio; con la neve
// le auto vanno più piano. Suono della pioggia e dei tuoni (ambience.js).
// Come si disegna: SEASON_LOOK (0..3) vale solo DENTRO drawFrame (l'avvolge qui sotto: icone e tutorial restano in
// primavera) e cambia i colori di prato e bosco (COLORS), gli alberi (drawTree), i campi, i tetti con la neve (box,
// gableRoof, agFlatRoof), i prati degli edifici (groundPoly, parkLawn); la stagione sta nelle firme delle tele in
// memoria (bcacheSig, tileCacheSig, tileSig), così al cambio di stagione si ridisegnano. Pioggia, neve, nuvole e lampi
// sono disegnati sopra tutto lo schermo dopo il buio della notte (weatherComposite).
// settings.weather = false (Opzioni) o window.__noWeather (prove vecchie): sempre primavera e sereno.
const SEASON = { days: 3 };   // giorni per stagione: un anno = 12 giorni = 2 ore e 24 minuti veri
const SEASON_NAMES = ['Primavera', 'Estate', 'Autunno', 'Inverno'];
const SEASON_FX = { crops: [1, 1.25, 0.85, 0.35], tourism: [1, 1.35, 0.9, 0.7], solar: [1, 1.2, 0.85, 0.6], heat: [1, 1, 1, 1.15], fish: [1, 1.1, 1, 0.8] };
const WX = {
  names: { clear: 'Sereno', cloudy: 'Nuvoloso', rain: 'Pioggia', storm: 'Temporale', snow: 'Neve' },
  odds: [   // probabilità del prossimo tempo, per stagione (0.37.1, l'utente: pioggia e neve meno spesso, non devono
    // disturbare): pioggia, temporale o neve circa ogni 20 minuti veri, per 1,5-2,5 minuti (8-11% del tempo)
    { clear: 68, cloudy: 24, rain: 6, storm: 2 },
    { clear: 78, cloudy: 15, rain: 3, storm: 4 },
    { clear: 58, cloudy: 31, rain: 9, storm: 2 },
    { clear: 58, cloudy: 29, snow: 13 },
  ],
  hours: { clear: [8, 14], cloudy: [3, 6], rain: [3, 5], storm: [2, 3], snow: [3, 5] },   // quanto dura (ore del giorno: 1 ora = 30 s veri)
  fade: 25,         // secondi per arrivare e per andarsene
  overcast: { clear: 0, cloudy: 0.14, rain: 0.26, storm: 0.4, snow: 0.12 },
  clouds: { clear: 0, cloudy: 1, rain: 1, storm: 1, snow: 0.7 },   // ombre delle nuvole (col sereno niente: così il gioco fermo non si ridisegna di continuo)
  solar: { clear: 1, cloudy: 0.7, rain: 0.5, storm: 0.4, snow: 0.5 },
  wind: { clear: 1, cloudy: 1.1, rain: 1.2, storm: 1.6, snow: 1.1 },
  strike: 0.35,     // probabilità che un temporale faccia cadere un fulmine su un edificio (incendio)
};
let SEASON_LOOK = 0;   // stagione da disegnare: vale solo dentro drawFrame
const WX_TILE = 480;   // piastrella (pixel del mondo) che si ripete con le gocce e i fiocchi
const WINTER_T = { type: T.SNOW };   // d'inverno il prato si disegna come la neve (terrainDetail)
const WXS = { flash: 0, flashX: 0.5, bolt: null, nextFlash: 0, seen: -1, shown: '' };

function weatherOn() { return !window.__noWeather && (typeof settings === 'undefined' || settings.weather !== false) && !!game.map; }
function seasonIdx() { return weatherOn() ? Math.floor((game.dayN || 0) / SEASON.days) % 4 : 0; }
function seasonDay() { return (game.dayN || 0) % SEASON.days + 1; }
function wxKind() { return weatherOn() && game.wx ? game.wx.kind : 'clear'; }
function wxK() {   // intensità del tempo di adesso (0 = appena arrivato / se ne va, 1 = pieno)
  const W = game.wx;
  if (!weatherOn() || !W) return 0;
  return Math.max(0, Math.min(1, Math.min(W.t, W.dur - W.t) / WX.fade));
}
function rainK() { const k = wxKind(); return k === 'rain' ? wxK() : k === 'storm' ? wxK() * 1.2 : 0; }
function snowK() { return wxKind() === 'snow' ? wxK() : 0; }
const wxMix = tab => { const k = wxK(); return 1 + ((tab[wxKind()] ?? 1) - 1) * k; };

// ---- effetti sul gioco ----
function cropMul() { return SEASON_FX.crops[seasonIdx()] * (1 + 0.15 * Math.min(1, rainK())); }
function tourismWxMul() { return SEASON_FX.tourism[seasonIdx()] * (1 - 0.15 * Math.min(1, rainK() + snowK())); }
function solarMul() { return SEASON_FX.solar[seasonIdx()] * wxMix(WX.solar); }
function windMul() { return wxMix(WX.wind); }
function heatMul() { return SEASON_FX.heat[seasonIdx()]; }
function fishMul() { return wxKind() === 'storm' ? 1 - wxK() : SEASON_FX.fish[seasonIdx()]; }
function stormy() { return wxKind() === 'storm' && wxK() > 0.3; }
function pedMul() { return 1 - 0.5 * Math.min(1, rainK()) - 0.3 * snowK(); }
function walkMul() { return 1 - 0.5 * Math.min(1, rainK()) - 0.3 * snowK(); }
function driveMul() { return 1 - 0.15 * snowK(); }
var WX_DRIVE = 1;   // driveMul di adesso (moveVehicle lo legge per ogni veicolo: rifatto a ogni passo in weatherTick)

// ---- il tempo che passa (da dayTick, tempo vero come il giorno) ----
const WX_HOUR = () => DAY.len / 24;
const WX_WET = { rain: 1, storm: 1, snow: 1 };
function wxPick(season, not) {
  const o = Object.assign({}, WX.odds[season]);
  if (WX_WET[not]) for (const k in WX_WET) delete o[k];   // dopo pioggia, temporale o neve sempre un po' di sereno o di nuvole
  let tot = 0; for (const k in o) if (k !== not) tot += o[k];
  let r = Math.random() * tot;
  for (const k in o) { if (k === not) continue; r -= o[k]; if (r <= 0) return k; }
  return 'clear';
}
function wxStart(kind) {
  const [a, b] = WX.hours[kind] || [3, 6], dur = (a + Math.random() * (b - a)) * WX_HOUR();
  game.wx = { kind, t: 0, dur };
  if (kind === 'storm') {
    game.wx.strike = Math.random() < WX.strike ? dur * (0.3 + Math.random() * 0.4) : -1;
    if (weatherOn() && game.started) toast(TR('Arriva un temporale: i pescherecci restano in porto e può cadere qualche fulmine.'), 5000);
  }
  if (typeof requestDraw === 'function') requestDraw();
}
function weatherTick(dt) {
  if (!game.map) return;
  WX_DRIVE = driveMul();
  if (!game.wx) game.wx = { kind: 'clear', t: 0, dur: (3 + Math.random() * 2) * WX_HOUR() };   // partita nuova: qualche ora di sereno
  const W = game.wx;
  W.t += dt;
  if (W.t >= W.dur) wxStart(wxPick(seasonIdx(), W.kind));
  // cambio di stagione: un messaggio e i colori nuovi
  const s = seasonIdx();
  if (s !== WXS.seen) {
    const first = WXS.seen < 0;
    WXS.seen = s;
    if (!first && weatherOn() && game.started) toast(TR(['È arrivata la primavera: i campi tornano a crescere.', "È arrivata l'estate: i campi crescono più in fretta e arrivano più turisti.", "È arrivato l'autunno: le foglie cambiano colore.", "È arrivato l'inverno: neve, campi quasi fermi e più corrente per il riscaldamento."][s]), 6000, 'ok');
    if (game.wx.kind === 'snow' && s !== 3) wxStart('cloudy');
    if ((game.wx.kind === 'rain' || game.wx.kind === 'storm') && s === 3) wxStart('snow');
    requestDraw();
  }
  if (!weatherOn() || W.kind !== 'storm') return;
  // lampi (solo da vedere e sentire) e ogni tanto un fulmine che colpisce un edificio
  const k = wxK();
  if (k > 0.4) {
    WXS.nextFlash -= dt;
    if (WXS.nextFlash <= 0) { WXS.nextFlash = 3 + Math.random() * 7; wxFlash(null); }
  }
  if (W.strike > 0 && W.t >= W.strike) { W.strike = -1; wxStrike(); }
}
function wxFlash(target) {
  WXS.flash = performance.now(); WXS.flashX = 0.15 + Math.random() * 0.7; WXS.bolt = { seed: Math.random() * 1000, target };
  if (typeof ambThunder === 'function') ambThunder(target ? 0.2 : 0.5 + Math.random() * 1.8);
  if (typeof requestDraw === 'function') requestDraw();
}
function wxStrike() {
  if (typeof FIRE === 'undefined' || (game.population || 0) < FIRE.minPop || typeof igniteBuilding !== 'function') return;
  const list = [...game.buildings.values()].filter(b => !b.build && !b.fire && canBurn(b) && !BUILDINGS[b.kind].green);
  if (!list.length) return;
  list.sort((a, b) => (BUILDINGS[b.kind].height || 20) - (BUILDINGS[a.kind].height || 20));   // più facile sugli edifici alti
  const b = list[Math.floor(Math.pow(Math.random(), 2) * list.length)];
  toast(TR('Un fulmine ha colpito {name}!', { name: buildingLabel(b) }), 5000);
  wxFlash(b);
  igniteBuilding(b, 'lightning');
}
function weatherAnimating() { return weatherOn() && game.started && (rainK() > 0.02 || snowK() > 0.02 || WX.clouds[wxKind()] * (1 - NIGHT.k) > 0 || performance.now() - WXS.flash < 600); }

// ---- disegno: stagioni ----
// colori di prato e bosco per stagione (la primavera = quelli di sempre); d'inverno neve
const SEASON_GROUND = [null,
  { g: ['#78ad40', '#618c34', '#4c712a'], f: ['#5f9a37', '#4d7f2f', '#3e6627'] },
  { g: ['#8e9f4a', '#77853c', '#606b31'], f: ['#7d8f3f', '#677634', '#525e2b'] },
  { g: ['#e9ecea', '#d0d5d5', '#b4babd'], f: ['#e2e6e3', '#c8cfcf', '#adb4b7'] }];
const BROAD_SEASON = [null,
  [['#2f6e2e', '#3f8a36', '#53a345', '#7fc35c'], ['#356f28', '#4b8c33', '#66a83e', '#92c766'], ['#2a6334', '#387e45', '#4d9a54', '#77b873']],
  [['#9a3e16', '#c25a22', '#df7f34', '#f2ac58'], ['#86261e', '#ad3826', '#cf5634', '#ea8a5c'], ['#946f18', '#bf9226', '#dcb63a', '#f0d874']],
  null];
const BROAD_SPRING = BROAD_GREENS.map(a => a.slice()), GROUND_SPRING = { g: COLORS[T.GRASS].slice(), f: COLORS[T.FOREST].slice() };
function setSeasonLook(s) {
  SEASON_LOOK = s;
  const G = SEASON_GROUND[s] || GROUND_SPRING, B = BROAD_SEASON[s] || BROAD_SPRING;
  for (let i = 0; i < 3; i++) { COLORS[T.GRASS][i] = G.g[i]; COLORS[T.FOREST][i] = G.f[i]; for (let j = 0; j < 4; j++) BROAD_GREENS[i][j] = B[i][j]; }
}
// i verdi dei prati dipinti negli edifici (lotti, parchi, giardini) cambiano con la stagione
const SEASON_GREEN = new Map();
function seasonGreen(col) {
  if (!SEASON_LOOK || typeof col !== 'string' || col[0] !== '#' || col.length !== 7) return col;
  const k = col + SEASON_LOOK;
  let v = SEASON_GREEN.get(k);
  if (v) return v;
  const r = parseInt(col.slice(1, 3), 16), g = parseInt(col.slice(3, 5), 16), b = parseInt(col.slice(5, 7), 16);
  v = col;
  if (g > r + 12 && g > b + 8) v = SEASON_LOOK === 1 ? mixHex(col, '#9aad40', 0.3) : SEASON_LOOK === 2 ? mixHex(col, '#a99a4a', 0.45) : mixHex(col, '#edf0ee', 0.85);
  SEASON_GREEN.set(k, v);
  return v;
}
// neve sopra tetti e coperture (solo d'inverno, solo cose alte almeno hp px)
const SNOW_TOP = new Map();
function snowTop(col, f = 0.8) {
  if (SEASON_LOOK !== 3 || typeof col !== 'string' || col[0] !== '#' || col.length !== 7) return col;
  const k = col + f;
  let v = SNOW_TOP.get(k);
  if (!v) { v = mixHex(col, '#f3f5f4', f); SNOW_TOP.set(k, v); }
  return v;
}
// albero spoglio d'inverno con la neve sui rami (al posto della chioma delle latifoglie)
function drawBareTree(c, bx, by, s, H) {
  const cy = by - 9.2 * s, br = '#5b3e24', tw = 'rgba(92,66,42,0.55)';
  c.fillStyle = 'rgba(120,96,70,0.22)'; c.beginPath(); c.ellipse(bx, cy - 1.2 * s, 5.2 * s, 4.6 * s, 0, 0, Math.PI * 2); c.fill();   // velo dei rametti
  const lines = [[0, 4, -0.6, -2.5, 1.1], [-0.6, -2.5, -3.8, -5.2, 0.8], [-0.6, -2.5, 0.6, -6.4, 0.8], [0, 2, 3.4, -3.6, 0.8], [3.4, -3.6, 4.4, -5.8, 0.55], [-0.4, 0.5, -3.6, -1.2, 0.7],
    [-3.8, -5.2, -4.6, -6.8, 0.5], [0.6, -6.4, 1.6, -8, 0.5], [0.6, -6.4, -0.6, -8.4, 0.45], [-3.6, -1.2, -5.2, -2.6, 0.45], [3.4, -3.6, 2.2, -6.2, 0.45]];
  for (const [x0, y0, x1, y1, w] of lines) {
    const j = (H(70 + x1 * 7 + y1) - 0.5) * 0.8;
    c.strokeStyle = w < 0.6 ? tw : br; c.lineWidth = w * Math.max(0.8, s); c.beginPath(); c.moveTo(bx + x0 * s, cy + y0 * s); c.lineTo(bx + (x1 + j) * s, cy + y1 * s); c.stroke();
  }
  c.fillStyle = '#f6f7f4';   // neve sui rami
  for (const [x, y, w] of [[-3.6, -5.4, 1.4], [0.6, -6.6, 1.3], [3.4, -3.8, 1.2], [-3.4, -1.4, 1.1], [-0.6, -2.7, 1], [4.3, -6, 0.9]]) {
    c.beginPath(); c.ellipse(bx + x * s, cy + y * s, w * s, 0.45 * s, 0, 0, Math.PI * 2); c.fill();
  }
}
// campo d'inverno: neve sulle file (i solchi si vedono appena)
function drawFieldSnow(c, P, FIELD_ROWS) {
  poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], 'rgba(236,239,237,0.9)');
  if (!DETAIL) return;
  for (const v of FIELD_ROWS) { aline(c, P(0.06, v + 0.04), P(0.94, v + 0.04), '#9aa3aa', 0.35, 0.8); aline(c, P(0.06, v - 0.02), P(0.94, v - 0.02), '#ffffff', 0.7, 0.8); }
}

// ---- disegno: il tempo sopra lo schermo ----
let WX_BLOB = null;
function wxBlob() {
  if (WX_BLOB) return WX_BLOB;
  const g = document.createElement('canvas'); g.width = 128; g.height = 128;
  const x = g.getContext('2d'), r = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, 'rgba(20,28,40,1)'); r.addColorStop(0.55, 'rgba(20,28,40,0.7)'); r.addColorStop(1, 'rgba(20,28,40,0)');
  x.fillStyle = r; x.fillRect(0, 0, 128, 128);
  return (WX_BLOB = g);
}
function wxGrey(f, to) {   // colore del 'multiply' per il cielo coperto
  const T = to || [128, 138, 152];
  return 'rgb(' + Math.round(255 + (T[0] - 255) * f) + ',' + Math.round(255 + (T[1] - 255) * f) + ',' + Math.round(255 + (T[2] - 255) * f) + ')';
}
// Cielo: buio della notte (daynight.js), cielo coperto e ombre delle nuvole in UNA passata 'multiply' (0.37.4).
// Senza nuvole basta riempire lo schermo di un colore. Con le nuvole il disegno (colore + ombre sfumate ingrandite, che
// costavano 3-4 ms) va su una tela grande come lo schermo più un bordo e si RIUSA spostandola: le nuvole scorrono
// dritte e piano, e quando la camera scorre basta spostarla anche lei; si rifà solo se cambia lo zoom o il colore, se lo
// spostamento esce dal bordo o ogni 4 secondi. tint = colore del buio [r, g, b] o null.
const WXSKY = { cv: null, g: null, done: false, key: '', t0: 0, e0: 0, f0: 0 }, WXSKY_M = 128;
// Filtro delle stagioni (0.38.0, l'utente: "un filtro per le stagioni per avere qualcosa di più immersivo"): colore del
// 'multiply' in alto (lontano: un po' di foschia) e in basso, per stagione: primavera fresca, estate dorata, autunno
// ambrato, inverno freddo. Va nella stessa passata del buio e delle nuvole (skyMultiply): di giorno col sereno costa un
// fillRect. Nell'ultimo quarto dell'ultimo giorno della stagione (dalle 18) passa piano a quello dopo, così al cambio
// (a mezzanotte, col buio) non salta. Si spegne con "Meteo e stagioni" o con "Filtro delle stagioni" nelle Opzioni.
const SEASON_GRADE = [
  { top: [238, 250, 238], bot: [252, 255, 246] },   // primavera
  { top: [255, 234, 200], bot: [255, 247, 228] },   // estate
  { top: [251, 224, 192], bot: [255, 240, 220] },   // autunno
  { top: [210, 224, 252], bot: [233, 241, 255] },   // inverno
];
function seasonGradeOn() { return weatherOn() && (typeof settings === 'undefined' || settings.seasonFilter !== false); }
function seasonGrade() {
  if (!seasonGradeOn()) return null;
  const si = seasonIdx(), f = (((game.dayN || 0) % SEASON.days) + (game.dayT || 0) / DAY.len) / SEASON.days;
  const L = 0.25 / SEASON.days, a = Math.max(0, Math.min(1, (f - (1 - L)) / L)), w = a * a * (3 - 2 * a);
  const A = SEASON_GRADE[si], B = SEASON_GRADE[(si + 1) % 4], mix = (p, q) => p.map((v, i) => v + (q[i] - v) * w);
  return { top: mix(A.top, B.top), bot: mix(A.bot, B.bot) };
}
function skyMultiply(c, tint) {
  WXSKY.done = true;
  const W = c.canvas.width, H = c.canvas.height, T = NIGHT.T || c.getTransform(), z = T.a, t = animT;
  let col = tint ? tint.slice() : [255, 255, 255], cl = 0, ov = 0, kind = 'clear', k = 0;
  if (weatherOn()) {
    kind = wxKind(); k = wxK();
    cl = (WX.clouds[kind] ?? 0.3) * (kind === 'clear' ? 1 : Math.max(0.3, k)) * (1 - NIGHT.k);
    ov = (WX.overcast[kind] || 0) * k;
    if (ov > 0.005) { const G = kind === 'snow' ? [182, 190, 204] : [128, 138, 152]; for (let i = 0; i < 3; i++) col[i] *= (255 + (G[i] - 255) * ov) / 255; }
  }
  const gr = seasonGrade();
  if (!tint && ov <= 0.005 && cl <= 0.02 && !gr) return;
  const rgb = q => 'rgb(' + Math.round(q[0]) + ',' + Math.round(q[1]) + ',' + Math.round(q[2]) + ')';
  const cT = gr ? col.map((v, i) => v * gr.top[i] / 255) : col, cB = gr ? col.map((v, i) => v * gr.bot[i] / 255) : col;
  const fill = gr ? rgb(cT) + '>' + rgb(cB) : rgb(col);
  const paint = (g, h0, h1) => {   // colore pieno, o la sfumatura del filtro delle stagioni dall'alto (h0) al basso (h1) dello schermo
    if (!gr) return rgb(col);
    const L = g.createLinearGradient(0, h0, 0, h1); L.addColorStop(0, rgb(cT)); L.addColorStop(1, rgb(cB)); return L;
  };
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'multiply';
  if (cl <= 0.02) { c.fillStyle = paint(c, 0, H); c.fillRect(0, 0, W, H); c.restore(); return; }   // senza nuvole basta un colore
  // quanto le nuvole si sono spostate sullo schermo dal disegno della tela (iso: u e v vanno a 0.35 e 0.18 tile/s)
  const M = WXSKY_M, al = Math.round(Math.min(1, cl * 1.5) * 40), key = [z, W, H, fill, al, game.size].join('|');
  const drift = t - WXSKY.t0, ox = Math.round(T.e - WXSKY.e0 + (0.35 - 0.18) * TW / 2 * z * drift), oy = Math.round(T.f - WXSKY.f0 + (0.35 + 0.18) * TH / 2 * z * drift);
  if (key !== WXSKY.key || Math.abs(ox) > M - 2 || Math.abs(oy) > M - 2 || drift < 0 || drift > 4) {
    if (!WXSKY.cv) { WXSKY.cv = document.createElement('canvas'); WXSKY.g = WXSKY.cv.getContext('2d'); }
    if (WXSKY.cv.width !== W + 2 * M || WXSKY.cv.height !== H + 2 * M) { WXSKY.cv.width = W + 2 * M; WXSKY.cv.height = H + 2 * M; }
    const g = WXSKY.g;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = paint(g, M, H + M); g.fillRect(0, 0, W + 2 * M, H + 2 * M);
    // ombre delle nuvole che scorrono sul terreno (di giorno): attaccate al mondo
    const blob = wxBlob(), N = game.size, n = Math.max(4, Math.round(N * N / 260)), sz = TW * z;
    g.globalAlpha = al / 40 * 0.26;
    for (let i = 0; i < n; i++) {
      if (hash(i, 1, 61) > cl) continue;
      const span = N + 24, u = ((hash(i, 2, 61) * span + t * 0.35) % span) - 12, v = ((hash(i, 3, 61) * span + t * 0.18) % span) - 12;
      const r = 5 + hash(i, 4, 61) * 7, p = iso(0, 0, u, v, 3);
      const sx = p[0] * z + T.e + M, sy = p[1] * z + T.f + M, bw = r * sz, bh = r * sz * 0.5;
      if (sx + bw < 0 || sx - bw > W + 2 * M || sy + bh < 0 || sy - bh > H + 2 * M) continue;
      g.drawImage(blob, sx - bw, sy - bh, 2 * bw, 2 * bh);
    }
    WXSKY.key = key; WXSKY.t0 = t; WXSKY.e0 = T.e; WXSKY.f0 = T.f;
    c.drawImage(WXSKY.cv, -M, -M);
  } else c.drawImage(WXSKY.cv, ox - M, oy - M);
  c.restore();
}
function weatherComposite(c) {
  if (!weatherOn()) return;
  const kind = wxKind(), k = wxK(), W = c.canvas.width, H = c.canvas.height, T = c.getTransform(), z = T.a, t = animT;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (!WXSKY.done) skyMultiply(c, null);   // nuvole e cielo coperto (se di notte l'ha già fatto nightComposite insieme al buio)
  c.globalCompositeOperation = 'source-over';
  // Pioggia e neve sono attaccate al MONDO, non allo schermo (0.37.3, l'utente: "la pioggia non cade sul terreno, è
  // collegata alla camera"): le gocce stanno in piastrelle di WX_TILE pixel del mondo che si ripetono, cadono in
  // coordinate del mondo e si spostano con la mappa quando si scorre; più vicino = gocce più grandi. Gli spruzzi
  // stanno fermi sul terreno dove cade la goccia.
  const P = WX_TILE, wx0 = -T.e / z, wy0 = -T.f / z, wx1 = (W - T.e) / z, wy1 = (H - T.f) / z;
  const ix0 = Math.floor(wx0 / P) - 1, ix1 = Math.floor(wx1 / P), iy0 = Math.floor(wy0 / P) - 1, iy1 = Math.floor(wy1 / P);
  const tiles = (ix1 - ix0 + 1) * (iy1 - iy0 + 1), S = (wx, wy) => [wx * z + T.e, wy * z + T.f];
  const rk = rainK();
  if (rk > 0.01) {
    const per = Math.min(Math.round(Math.min(1.2, rk) * 2600), Math.floor(3200 / tiles)), slant = 0.22;
    c.strokeStyle = NIGHT.k > 0.5 ? 'rgba(150,165,190,0.4)' : 'rgba(200,212,230,0.45)'; c.lineWidth = Math.max(1, z * 0.4); c.beginPath();
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let i = 0; i < per; i++) {
      const sp = 360 + hash(i, 1, 77) * 260, L = 5 + hash(i, 2, 77) * 6;   // pixel del mondo al secondo e lunghezza
      const f = (hash(i, 3, 77) * P + t * sp) % P, wy = iy * P + f, wx = ix * P + hash(i, 4, 77) * P - f * slant;
      if (wx < wx0 - 20 || wx > wx1 + 20 || wy < wy0 - 20 || wy > wy1 + 20) continue;
      const a = S(wx, wy); c.moveTo(a[0], a[1]); c.lineTo(a[0] - L * slant * z, a[1] + L * z);
    }
    c.stroke();
    const m = Math.round(per / 6); c.strokeStyle = 'rgba(225,233,242,0.35)'; c.lineWidth = Math.max(0.6, z * 0.25); c.beginPath();
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let i = 0; i < m; i++) {
      const ph = hash(i, 5, 77), cyc = t * 2.5 + ph, a = cyc % 1, j = Math.floor(cyc);
      const wx = ix * P + hash(i, j, 78) * P, wy = iy * P + hash(j, i, 79) * P;
      if (wx < wx0 || wx > wx1 || wy < wy0 || wy > wy1) continue;
      const q = S(wx, wy), r = (0.6 + a * 1.8) * z;
      c.moveTo(q[0] + r, q[1]); c.ellipse(q[0], q[1], r, r * 0.5, 0, 0, Math.PI * 2);
    }
    c.stroke();
  }
  // neve: fiocchi che scendono ondeggiando (anche loro nel mondo)
  const sk = snowK();
  if (sk > 0.01) {
    const per = Math.min(Math.round(sk * 1800), Math.floor(2600 / tiles));
    const fl = [];
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let i = 0; i < per; i++) {
      const sp = 14 + hash(i, 1, 83) * 20, sz = Math.max(1, (0.5 + hash(i, 2, 83) * 0.8) * z);
      const f = (hash(i, 3, 83) * P + t * sp) % P, wy = iy * P + f, wx = ix * P + hash(i, 4, 83) * P + Math.sin(t * 0.9 + i) * 5 + f * 0.08;
      if (wx < wx0 - 10 || wx > wx1 + 10 || wy < wy0 - 10 || wy > wy1 + 10) continue;
      const q = S(wx, wy); fl.push(q[0], q[1], sz);
    }
    for (const [col, o] of [['rgba(110,122,145,0.35)', 0.8], ['rgba(255,255,255,0.95)', 0]]) {   // un'ombra leggera: così i fiocchi si vedono anche sopra la neve
      c.fillStyle = col; c.beginPath();
      for (let i = 0; i < fl.length; i += 3) c.rect(fl[i] + o, fl[i + 1] + o, fl[i + 2], fl[i + 2]);
      c.fill();
    }
  }
  // lampo: tutto si illumina un attimo, con il fulmine
  const fa = (performance.now() - WXS.flash) / 1000;
  if (fa >= 0 && fa < 0.6 && WXS.bolt) {
    const a = fa < 0.08 ? 0.55 : fa < 0.16 ? 0.15 : fa < 0.24 ? 0.4 : 0.4 * (1 - (fa - 0.24) / 0.36);
    c.fillStyle = 'rgba(235,240,255,' + Math.max(0, a * 0.6).toFixed(3) + ')'; c.fillRect(0, 0, W, H);
    if (fa < 0.3) {
      const B = WXS.bolt;
      if (!B.w) B.w = [(WXS.flashX * W + (hash(B.seed | 0, 1, 7) - 0.5) * 200 - T.e) / z, (H * (0.35 + hash(B.seed | 0, 2, 7) * 0.3) - T.f) / z];   // punto del mondo dove cade: resta lì se la mappa si sposta
      let ex = B.w[0] * z + T.e, ey = B.w[1] * z + T.f, x = ex + (hash(B.seed | 0, 4, 7) - 0.5) * 160, y = -10;
      if (B.target && game.buildings.has(B.target.id)) {
        const D = dimsOf(B.target), q = iso(B.target.ax, B.target.ay, D.w / 2, D.h / 2, game.map[B.target.ay][B.target.ax].elev + (BUILDINGS[B.target.kind].height || 20) / STEP);
        ex = q[0] * z + T.e; ey = q[1] * z + T.f; x = ex + (hash(B.seed | 0, 3, 7) - 0.5) * 160;
      }
      const pts = [[x, y]], nseg = 9;
      for (let i = 1; i < nseg; i++) { const f = i / nseg; pts.push([x + (ex - x) * f + (hash(B.seed | 0, i, 9) - 0.5) * 40, y + (ey - y) * f]); }
      pts.push([ex, ey]);
      for (const [w, col] of [[6, 'rgba(170,190,255,0.35)'], [2, 'rgba(255,255,255,0.95)']]) {
        c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
      }
    }
  }
  c.restore();
}

// l'ombrello dei passanti quando piove (people.js, drawPed)
const UMB_COLS = ['#d8343a', '#2f6fd1', '#2b2b30', '#f0b21e', '#3a9a5a', '#8a4ad0', '#e66aa0', '#f2f2ee'];
function drawUmbrella(c, x0, hy, v, sx) {
  const col = v.umb, cx = x0 + 0.35 + sx * 0.3, top = hy - 3.4;
  c.strokeStyle = '#3a3a3a'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(x0 + 0.9, hy + 2.6); c.lineTo(cx, top); c.stroke();   // manico
  c.fillStyle = col; c.beginPath(); c.moveTo(cx - 3.3, top + 1.4); c.quadraticCurveTo(cx - 3, top - 1.6, cx, top - 1.7); c.quadraticCurveTo(cx + 3, top - 1.6, cx + 3.3, top + 1.4);
  for (let i = 3; i >= 0; i--) { const a = cx - 3.3 + i * 1.65; c.quadraticCurveTo(a + 0.82, top + 0.7, a, top + 1.4); }
  c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.moveTo(cx, top - 1.7); c.quadraticCurveTo(cx + 3, top - 1.6, cx + 3.3, top + 1.4); c.quadraticCurveTo(cx + 2.5, top + 0.7, cx + 1.65, top + 1.4); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(cx - 1.3, top - 0.6, 1.1, 0.45, -0.3, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a3a3a'; c.fillRect(cx - 0.2, top - 2.3, 0.4, 0.7);   // punta
}

// ---- icone dell'orologio (tempo e stagione), disegnate a 32x32 ----
function wxIcon(g, kind, night) {
  g.clearRect(0, 0, 32, 32);
  const sun = (x, y, r) => {
    g.strokeStyle = '#f2b21e'; g.lineWidth = 2.2; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(x + Math.cos(a) * (r + 2.5), y + Math.sin(a) * (r + 2.5)); g.lineTo(x + Math.cos(a) * (r + 5.5), y + Math.sin(a) * (r + 5.5)); g.stroke(); }
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); gr.addColorStop(0, '#fff1a6'); gr.addColorStop(1, '#f5b01c');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  const moon = (x, y, r) => {
    g.fillStyle = '#f4ecc4'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x + r * 0.55, y - r * 0.35, r * 0.85, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over';
  };
  const cloud = (x, y, s, col, dark) => {
    g.fillStyle = dark; g.beginPath(); g.ellipse(x + 1, y + 1.6 * s, 10 * s, 4 * s, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = col; g.beginPath();
    g.arc(x - 5 * s, y + 0.5 * s, 4.2 * s, 0, Math.PI * 2); g.arc(x + 0.5 * s, y - 2 * s, 5.6 * s, 0, Math.PI * 2); g.arc(x + 6 * s, y + 0.8 * s, 4 * s, 0, Math.PI * 2);
    g.rect(x - 5 * s, y, 11 * s, 4.6 * s); g.fill();
  };
  if (kind === 'clear') { if (night) moon(16, 16, 9); else sun(16, 16, 7); return; }
  if (kind === 'cloudy') { if (night) moon(11, 11, 7); else sun(11, 11, 5.5); cloud(18, 18, 1, '#eef1f5', '#a9b3c0'); return; }
  const dark = kind === 'storm';
  cloud(16, 12, 1.05, dark ? '#8f98a6' : '#d7dde5', dark ? '#5d6572' : '#9aa5b3');
  g.lineCap = 'round';
  if (kind === 'rain' || kind === 'storm') {
    g.strokeStyle = '#4aa0f0'; g.lineWidth = 2;
    for (const [x, y] of [[9, 22], [15, 24], [21, 22]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 5); g.stroke(); }
  }
  if (kind === 'storm') { g.fillStyle = '#ffd23a'; g.beginPath(); g.moveTo(18, 16); g.lineTo(13, 24); g.lineTo(16.5, 24); g.lineTo(14, 31); g.lineTo(21, 21); g.lineTo(17.5, 21); g.closePath(); g.fill(); }
  if (kind === 'snow') { g.fillStyle = '#ffffff'; g.strokeStyle = '#8fa6c0'; g.lineWidth = 0.8; for (const [x, y] of [[9, 23], [16, 26], [23, 23]]) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); g.stroke(); } }
}
function seasonIcon(g, s) {
  g.clearRect(0, 0, 32, 32);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (s === 0) {   // fiore
    g.strokeStyle = '#3f9a3e'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(16, 30); g.quadraticCurveTo(15, 22, 16, 17); g.stroke();
    g.fillStyle = '#4fae46'; g.beginPath(); g.ellipse(11, 25, 4, 2, 0.6, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - Math.PI / 2; g.fillStyle = '#f37aa8'; g.beginPath(); g.ellipse(16 + Math.cos(a) * 5, 11 + Math.sin(a) * 5, 4, 3, a, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(16, 11, 3, 0, Math.PI * 2); g.fill();
  } else if (s === 1) {   // ombrellone
    g.strokeStyle = '#6b4a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 10); g.lineTo(19, 30); g.stroke();
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI + i * Math.PI / segs, a1 = Math.PI + (i + 1) * Math.PI / segs;
      g.fillStyle = i % 2 ? '#f4f1ea' : '#e2403a'; g.beginPath(); g.moveTo(16, 4); g.lineTo(16 + Math.cos(a0) * 14, 14 + Math.sin(a0) * 2); g.lineTo(16 + Math.cos(a1) * 14, 14 + Math.sin(a1) * 2); g.closePath(); g.fill();
    }
    g.fillStyle = '#e8c878'; g.beginPath(); g.ellipse(16, 30, 13, 2.5, 0, 0, Math.PI * 2); g.fill();
  } else if (s === 2) {   // foglia
    g.fillStyle = '#e0782a'; g.beginPath(); g.moveTo(16, 3); g.quadraticCurveTo(29, 9, 24, 22); g.quadraticCurveTo(18, 28, 16, 26); g.quadraticCurveTo(14, 28, 8, 22); g.quadraticCurveTo(3, 9, 16, 3); g.fill();
    g.fillStyle = 'rgba(160,50,20,0.35)'; g.beginPath(); g.moveTo(16, 3); g.quadraticCurveTo(29, 9, 24, 22); g.quadraticCurveTo(18, 28, 16, 26); g.closePath(); g.fill();
    g.strokeStyle = '#8a3a14'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(16, 31); g.lineTo(16, 7); g.moveTo(16, 18); g.lineTo(22, 13); g.moveTo(16, 18); g.lineTo(10, 13); g.moveTo(16, 23); g.lineTo(21, 19); g.moveTo(16, 23); g.lineTo(11, 19); g.stroke();
  } else {   // fiocco di neve
    g.strokeStyle = '#bfe2ff'; g.lineWidth = 2.4;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
      g.beginPath(); g.moveTo(16, 16); g.lineTo(16 + ca * 13, 16 + sa * 13);
      for (const f of [6, 9.5]) { const px = 16 + ca * f, py = 16 + sa * f; g.moveTo(px, py); g.lineTo(px + Math.cos(a + 0.8) * 3.5, py + Math.sin(a + 0.8) * 3.5); g.moveTo(px, py); g.lineTo(px + Math.cos(a - 0.8) * 3.5, py + Math.sin(a - 0.8) * 3.5); }
      g.stroke();
    }
    g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.stroke();
  }
}

// drawFrame vede la stagione (e dopo torna la primavera: icone, tutorial e anteprime fuori dal gioco non cambiano)
{
  const drawFrameNoSeason = drawFrame;
  drawFrame = function () {
    setSeasonLook(game.map ? seasonIdx() : 0);
    WX_UMB = rainK() > 0.25 || snowK() > 0.6;
    try { return drawFrameNoSeason(); } finally { setSeasonLook(0); WX_UMB = false; }
  };
}
var WX_UMB = false;
