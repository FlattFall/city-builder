// ---------- Svago e cultura: cinema, teatro, biblioteca, piscina pubblica (0.40.0, 18/12, l'utente: "mettiamo cinema,
// teatro, biblioteca e piscina pubblica") ----------
// Ognuno rende più felici le case entro il suo raggio (un fattore suo, si sommano) e vende i biglietti a chi abita
// vicino: ogni `LEISURE.every` secondi visitatori = abitanti nel raggio x `visit` x ora del giorno x stagione x
// personale (al massimo `cap`), soldi = visitatori x `price` (voce "Biglietti" nella finestra Produzione).
// Il cinema si riempie la sera, il teatro solo la sera, la biblioteca di giorno ed è gratis (in più aiuta chi va a
// scuola), la piscina di giorno, piena d'estate e chiusa d'inverno (telo sulle vasche).
// I disegni seguono docs/come-disegnare-edifici.md. Le scritte (CINEMA, TEATRO...) sono in un piccolo carattere a
// pixel dipinto sulle facce (lsLetters), nella lingua del gioco (LANG in bcacheSig per questi edifici).

const LEISURE = {
  every: 20,
  cinema:  { radius: 14, happy: 4, visit: 0.03, price: 3, ref: 3, max: 9, step: 1, cap: 120, attract: 4 },
  theatre: { radius: 20, happy: 6, visit: 0.009, price: 6, ref: 6, max: 18, step: 2, cap: 90, attract: 14 },
  library: { radius: 12, happy: 3, school: 2, visit: 0.02, price: 0, ref: 1, max: 3, step: 1, cap: 60, attract: 2 },
  pool:    { radius: 14, happy: 5, visit: 0.03, price: 2, ref: 2, max: 6, step: 1, cap: 150, attract: 5, season: [1, 1.8, 0.4, 0], happySeason: [4, 6, 3, 1] },
  // stadio (stadium.js, 0.41.0): non vende a ogni giro come gli altri, solo quando c'è la partita (fuori da LEISURE_KINDS)
  stadium: { radius: 30, happy: 5, visit: 0.22, price: 8, ref: 8, max: 24, step: 2, cap: 3000, attract: 20 },
  amusePark: { radius: 30, happy: 6, visit: 0, price: 15, ref: 15, max: 40, step: 1, cap: 0, attract: 0 },   // parco divertimenti: solo il prezzo del biglietto (amuse.js)
  stadiumPro: { radius: 40, happy: 7, visit: 0.3, price: 14, ref: 14, max: 40, step: 2, cap: 9000, attract: 30 },   // stadio professionale (arena.js, 0.42.0)
};
// Prezzo del biglietto (18/12, l'utente: "in tutte queste strutture mettiamo che si possa controllare il prezzo dei
// biglietti"): b.price (salvato con l'edificio), di base L.price, da 0 a L.max a passi di L.step. d = (prezzo - prezzo di
// base) / ref: più caro (d > 0) = meno visitatori (x e^(-0.8 d)) e le case vicine meno contente (fino a un quarto del
// bonus); più economico fino a gratis = fino a +30% di visitatori e +50% di felicità. Al prezzo di base tutto come prima.
// L'incasso più alto sta poco sopra il prezzo di base (finché la sala non è piena): si sceglie tra soldi e felicità.
const leisurePrice = b => (b.price == null ? LEISURE[b.kind].price : b.price);
function leisurePriceD(b) { const L = LEISURE[b.kind]; return Math.max(-1, (leisurePrice(b) - L.price) / L.ref); }
function leisureDemandMul(b) { const d = leisurePriceD(b); return d <= 0 ? 1 - 0.3 * d : Math.exp(-0.8 * d); }
function leisureHappyMul(b) { const d = leisurePriceD(b); return d <= 0 ? 1 - 0.5 * d : Math.max(0.25, 1 - 0.5 * d); }
const LEISURE_KINDS = ['cinema', 'theatre', 'library', 'pool'];
const isLeisure = b => !!(b && LEISURE[b.kind] && LEISURE_KINDS.includes(b.kind));

// ---- ora del giorno: quanta gente ci va (senza giorno e notte vale sempre 1) ----
function leisureHourMul(kind) {
  if (typeof dayNightOn !== 'function' || !dayNightOn()) return 1;
  const h = dayHour();
  if (kind === 'cinema') return h >= 17 && h < 23.5 ? 1.7 : h >= 10 && h < 17 ? 0.7 : h >= 23.5 || h < 1.5 ? 0.6 : 0;
  if (kind === 'theatre') return h >= 19 && h < 23.5 ? 2.6 : h >= 15 && h < 19 ? 0.4 : 0;
  if (kind === 'library') return h >= 9 && h < 20 ? 1.3 : 0;
  if (kind === 'pool') return h >= 9 && h < 19.5 ? 1.4 : 0;
  return 1;
}
function leisureSeason() { return typeof seasonIdx === 'function' ? seasonIdx() : 0; }
function poolClosed() { return leisureSeason() === 3; }   // d'inverno la piscina è chiusa
function leisureWorks(b) { return !b.build && (b.workers || 0) > 0 && !(b.kind === 'pool' && poolClosed()); }

// case entro il raggio (ricordate 5 s: il conto si fa a ogni giro dei biglietti e nel pannello)
function leisureHomes(b) {
  const t = game.simT || 0;
  if (b._lh && t - b._lh.t < 5 && b._lh.n === game.buildings.size) return b._lh.list;
  const R = LEISURE[b.kind].radius, list = [];
  for (const h of game.buildings.values()) if (isHome(h) && !h.build && distHome(b, h) <= R) list.push(h);
  b._lh = { t, n: game.buildings.size, list };
  return list;
}
function leisureVisitors(b) {
  const L = LEISURE[b.kind];
  if (!leisureWorks(b)) return 0;
  let res = 0;
  for (const h of leisureHomes(b)) res += h.residents || 0;
  let mul = leisureHourMul(b.kind) * Math.min(1, staffOf(b)) * leisureDemandMul(b);
  if (b.kind === 'pool') mul *= L.season[leisureSeason()] * (typeof tourismWxMul === 'function' ? Math.min(1.2, tourismWxMul()) : 1);
  return Math.min(L.cap, Math.round(res * L.visit * mul));
}
function leisureTick(dt) {
  const T = game.leisure || (game.leisure = { t: 0, earned: 0 });
  T.t += dt;
  if (T.t < LEISURE.every) return;
  T.t = 0;
  let money = 0;
  for (const b of game.buildings.values()) {
    if (!isLeisure(b)) continue;
    const v = leisureVisitors(b), m = v * leisurePrice(b) * taxRate() / TAX_RATE;
    b.visitors = v; b.earned = (b.earned || 0) + m; money += m;
    if (b.kind === 'pool') { const s = v <= 0 ? 0 : v < 15 ? 3 : v < 45 ? 6 : 10; if (s !== b.swimmers) { b.swimmers = s; } }
  }
  if (money > 0) { money = Math.round(money); game.money += money; T.earned += money; noteMoney('leisure', money); updateHud(); }
}

// ---- felicità (city.js houseHappiness): un fattore per tipo, si sommano ----
function leisureCtx(all) {
  const out = {};
  for (const k of [...LEISURE_KINDS, 'stadium', 'stadiumPro']) out[k] = all.filter(b => b.kind === k && !b.build && (b.workers || 0) > 0);
  return out;
}
function leisureHappy(h, why, L) {
  if (!L) return;
  // il migliore tra quelli vicini (il prezzo cambia quanto rende felici)
  const near = k => { let m = 0; for (const b of L[k]) if (distHome(b, h) <= LEISURE[k].radius) m = Math.max(m, leisureHappyMul(b)); return m; };
  const put = (k, base) => { const m = near(k); if (m > 0) why[k] = Math.round(base * m); };
  put('cinema', LEISURE.cinema.happy);
  put('theatre', LEISURE.theatre.happy);
  put('library', LEISURE.library.happy + (h.edu && Object.keys(h.edu).length ? LEISURE.library.school : 0));   // i ragazzi che vanno a scuola ci studiano
  put('pool', LEISURE.pool.happySeason[leisureSeason()]);
  // stadio: conta il migliore tra lo stadio e lo stadio professionale (stesso fattore "Stadio vicino")
  const st = Math.max(near('stadium') * LEISURE.stadium.happy, near('stadiumPro') * LEISURE.stadiumPro.happy);
  if (st > 0) why.stadium = Math.round(st);
}
// felicità che dà adesso alle case vicine (pannello)
function leisureHappyNow(b) { if (b.kind === 'amusePark') return typeof apHappyNow === 'function' ? apHappyNow(b) : 0; const L = LEISURE[b.kind]; return Math.round((b.kind === 'pool' ? L.happySeason[leisureSeason()] : L.happy) * leisureHappyMul(b)); }

// ---- pannello ----
function leisureSection(box, b) {
  const L = LEISURE[b.kind];
  const homes = () => leisureHomes(b).length;
  box.appendChild(liveText('div', 'pnote', () => TR('Rende più felici le {n} case entro {r} tile (+{h}).', { n: homes(), r: L.radius, h: leisureHappyNow(b) })));
  box.appendChild(liveText('div', 'pnote', () => TR('Visitatori adesso: {n}', { n: b.visitors || 0 })));
  leisurePriceUI(box, b);
  if (leisurePrice(b) || b.earned) box.appendChild(liveText('div', 'pnote', () => TR('Biglietti incassati: {m}', { m: money(Math.round(b.earned || 0)) })));
  const note = {
    cinema: TR('Si riempie la sera: il pomeriggio va meno gente, di notte è chiuso.'),
    theatre: TR('Gli spettacoli sono la sera. Attira anche i turisti negli hotel vicini.'),
    library: leisurePrice(b) ? TR('Aperta di giorno. Le famiglie con i ragazzi a scuola sono ancora più felici (+{n}).', { n: L.school }) : TR('Gratis e aperta di giorno. Le famiglie con i ragazzi a scuola sono ancora più felici (+{n}).', { n: L.school }),
    pool: TR('Aperta di giorno, piena d\'estate. D\'inverno è chiusa: le vasche sono coperte.'),
  }[b.kind];
  box.appendChild(el('div', 'pnote', note));
  if (b.kind === 'pool' && poolClosed()) box.appendChild(el('div', 'pnote warn', TR('Chiusa per l\'inverno: riapre in primavera.')));
}
// prezzo del biglietto (18/12), come il prezzo del parcheggio (anche lo stadio)
function leisurePriceUI(box, b) {
  const L = LEISURE[b.kind];
  box.appendChild(el('div', 'plabel', TR('Prezzo del biglietto')));
  const row = el('div', 'ptax');
  const minus = el('button', 'pstep', '−'), plus = el('button', 'pstep', '+');
  const set = dv => { b.price = Math.max(0, Math.min(L.max, leisurePrice(b) + dv)); game.dirty = true; renderPanel(); };
  minus.addEventListener('click', () => set(-L.step)); plus.addEventListener('click', () => set(L.step));
  minus.disabled = leisurePrice(b) <= 0; plus.disabled = leisurePrice(b) >= L.max;
  row.append(minus, el('b', 'ptax-v', leisurePrice(b) ? money(leisurePrice(b)) : TR('Gratis')), plus);
  box.appendChild(row);
  const dm = Math.round(leisureDemandMul(b) * 100);
  box.appendChild(el('div', 'pnote', leisurePrice(b) === L.price ? TR('Prezzo normale ({m}). Più caro: meno gente e case vicine meno contente; più economico: più gente e case più felici.', { m: L.price ? money(L.price) : TR('Gratis') })
    : TR('Con questo prezzo viene il {p}% della gente che verrebbe al prezzo normale ({m}) e le case vicine hanno +{h} di felicità.', { p: dm, h: leisureHappyNow(b), m: L.price ? money(L.price) : TR('Gratis') })));
}

// ============ scritte a pixel sulle facce ============
const LS_FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', E: '111100110100111', H: '101101111101101',
  I: '111010010010111', L: '100100100100111', M: '101111101101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010', Y: '101101010010010',
  D: '110101101101110', F: '111100110100100', G: '011100101101011', K: '101101110101101', U: '101101101101111',
  V: '101101101101010', W: '101101101111101',
  // cifre (maxischermi dello stadio professionale, arena.js)
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000',
};
const LS_WORDS = {
  cinema: { it: 'CINEMA', en: 'CINEMA', es: 'CINE' }, theatre: { it: 'TEATRO', en: 'THEATRE', es: 'TEATRO' },
  library: { it: 'BIBLIOTECA', en: 'LIBRARY', es: 'BIBLIOTECA' }, pool: { it: 'PISCINA', en: 'POOL', es: 'PISCINA' },
  stadium: { it: 'STADIO', en: 'STADIUM', es: 'ESTADIO' }, prison: { it: 'CARCERE', en: 'PRISON', es: 'CARCEL' },
  court: { it: 'TRIBUNALE', en: 'COURT', es: 'TRIBUNAL' }, postOffice: { it: 'POSTE', en: 'POST', es: 'CORREOS' },
  pharmacy: { it: 'FARMACIA', en: 'PHARMACY', es: 'FARMACIA' }, bank: { it: 'BANCA', en: 'BANK', es: 'BANCO' },
  mall: { it: 'SHOPPING', en: 'SHOPPING', es: 'SHOPPING' },
  stadiumPro: { it: 'ARENA', en: 'ARENA', es: 'ARENA' }, arenaGoal: { it: 'GOL', en: 'GOAL', es: 'GOL' },
  officeSmall: { it: 'UFFICI', en: 'OFFICES', es: 'OFICINAS' },
  hypermarket: { it: 'IPER', en: 'HYPER', es: 'HIPER' },
};
const lsWord = k => (LS_WORDS[k][typeof LANG === 'string' ? LANG : 'it'] || LS_WORDS[k].it);
function lsQuad(face, B, t0, t1, z0, z1, col) {
  sbFill(R_C, [agFacePt(face, B, t0, z0), agFacePt(face, B, t1, z0), agFacePt(face, B, t1, z1), agFacePt(face, B, t0, z1)], col);
}
// scritta lungo una faccia (da t0 a t1, alta zh px intorno a zc); girata se la faccia si guarda "da dietro"
function lsLetters(face, B, t0, t1, zc, zh, word, col) {
  if (!DETAIL || !sbSeen(face)) return;
  const n = word.length, cw = (t1 - t0) / (n * 4 - 1), ph = zh / 5;
  const flip = agFacePt(face, B, t1, zc)[0] < agFacePt(face, B, t0, zc)[0];
  for (let i = 0; i < n; i++) {
    const g = LS_FONT[word[i]]; if (!g) continue;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (g[y * 3 + x] === '1') {
      const k = i * 4 + x, a = flip ? t1 - (k + 1) * cw : t0 + k * cw, z = zc + zh / 2 - (y + 1) * ph;
      lsQuad(face, B, a, a + cw, z, z + ph, col);
    }
  }
}
// scritta in colonna (insegna a bandiera): lettere una sotto l'altra da ztop, larghe da t0 a t1
function lsLettersV(face, B, t0, t1, ztop, lh, word, col) {
  if (!DETAIL || !sbSeen(face)) return;
  const cw = (t1 - t0) / 3, ph = lh / 5, flip = agFacePt(face, B, t1, ztop)[0] < agFacePt(face, B, t0, ztop)[0];
  for (let i = 0; i < word.length; i++) {
    const g = LS_FONT[word[i]]; if (!g) continue;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (g[y * 3 + x] === '1') {
      const a = flip ? t1 - (x + 1) * cw : t0 + x * cw, z = ztop - i * lh * 1.3 - (y + 1) * ph;
      lsQuad(face, B, a, a + cw, z, z + ph, col);
    }
  }
}
// finestra ad arco (paint di una voce di doors): cornice, vetro, montante e traverso
function lsArch(glass = '#8fb7cf', frame = '#f4efe2', sill = 0.7) {
  return (c, P) => {
    const arc = (i0, i1, j0, j1) => { const pts = [P(i0, j0), P(i1, j0)];
      for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI; pts.push(P((i0 + i1) / 2 + (i1 - i0) / 2 * Math.cos(a), sill + (j1 - sill) * Math.sin(a))); } return pts; };
    sbFill(c, arc(0, 1, 0, 1), frame);
    sbFill(c, arc(0.14, 0.86, 0.06, 0.92), glass);
    winGlow(c, [P(0.14, 0.06), P(0.86, 0.06), P(0.86, 0.86), P(0.14, 0.86)]);
    if (!DETAIL) return;
    aline(c, P(0.5, 0.06), P(0.5, 0.9), frame, 1, 0.5);
    aline(c, P(0.14, sill), P(0.86, sill), frame, 1, 0.5);
    aline(c, P(0.24, 0.12), P(0.36, 0.5), 'rgba(255,255,255,0.55)', 1, 0.5);
  };
}
// manifesto di un film (paint): fondo nero, cornice luminosa, figura e titolo
function lsPoster(k) {
  return (c, P, q) => {
    sbFill(c, q, '#fff6d0');
    const cols = [['#1e2a4a', '#f2c230', '#e0453a'], ['#3a1e3e', '#ff8fd0', '#7ad0ff'], ['#1e3a2a', '#9ce05a', '#f2f2f2'], ['#40201a', '#ffb347', '#5ab0e8']][k % 4];
    winGlow(c, q, true);   // di notte la cornice del manifesto si accende (cassonetto luminoso), il manifesto resta come di giorno
    sbFill(c, [P(0.1, 0.06), P(0.9, 0.06), P(0.9, 0.94), P(0.1, 0.94)], cols[0]);
    if (!DETAIL) return;
    const m = P(0.5, 0.55); c.fillStyle = cols[1]; c.beginPath(); c.arc(m[0], m[1], 1.1, 0, Math.PI * 2); c.fill();
    sbFill(c, [P(0.35, 0.18), P(0.65, 0.18), P(0.58, 0.42), P(0.42, 0.42)], cols[2]);
    aline(c, P(0.2, 0.84), P(0.8, 0.84), '#ffffff', 1, 0.5);
  };
}

// lampadine del cinema (dopo agSet): { p (punto sullo schermo/mondo), on (accesa forte), fix (ferma) }. Le stesse servono
// al disegno di giorno (quelle ferme: cornicione e manifesti; quelle che si rincorrono le disegnano i pezzi animati) e
// alle luci di notte (leisureNightGlow), così le lucine stanno proprio sulle lampadine
const CIN = { C: [0.12, 0.14, 1.88, 1.28], M: [0.2, 1.28, 1.06, 1.5], S: [1.42, 1.28, 1.5, 1.44], H: 26 };
function cinemaBulbs(front, chase) {
  const out = [], { C, M, S } = CIN;
  if (chase) {
    const ph = Math.floor(animT * 7);   // pensilina: due file che si rincorrono
    for (const f of ['+v', '+u', '-u']) if (sbSeen(f) && front) { const [a, b] = agFaceSpan(f, M), n = Math.round((b - a) / 0.045);
      for (const z of [9.8, 13.4]) for (let k = 0; k < n; k++) out.push({ p: agFacePt(f, M, a + (b - a) * (k + 0.5) / n, z), on: (k + ph) % 3 === 0 }); }
    const ps = Math.floor(animT * 6);   // insegna a bandiera: due colonne
    for (const f of ['+u', '-u']) if (sbSeen(f)) for (let k = 0; k < 14; k++) {
      const z = 12.4 + k * 1.6; if (!front && z < 28) continue;   // da dietro se ne vede solo la cima, sopra il tetto
      out.push({ p: agFacePt(f, S, S[1] + 0.008, z), on: (k + ps) % 2 === 1 }, { p: agFacePt(f, S, S[3] - 0.008, z), on: (k + ps + 1) % 2 === 1 });
    }
  }
  // cornicione: una fila di lampadine ferme lungo la fascia dorata
  for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, C), n = Math.round((b - a) / 0.09);
    for (let k = 0; k <= n; k++) out.push({ p: agFacePt(f, C, a + (b - a) * k / n, 23.35), fix: true, on: k % 2 === 0 }); }
  // cornici dei manifesti sulla facciata: lampadine sopra, sotto e ai lati
  if (front && sbSeen('+v')) for (const [a, b] of [[1.0, 1.2], [1.58, 1.78]]) {
    for (let k = 0; k < 5; k++) { const t = a + (b - a) * k / 4; if (t > M[2] + 0.02) out.push({ p: agFacePt('+v', C, t, 11.1), fix: true, on: true }); out.push({ p: agFacePt('+v', C, t, 1.9), fix: true, on: true }); }   // (sopra: non dietro la pensilina)
    for (let k = 1; k < 4; k++) { const z = 1.9 + 9.2 * k / 4; if (a - 0.012 > M[2] + 0.02 || z < 9) out.push({ p: agFacePt('+v', C, a - 0.012, z), fix: true, on: true }); out.push({ p: agFacePt('+v', C, b + 0.012, z), fix: true, on: true }); }
  }
  return out;
}
function cinemaFront() { return sbSeen('+v'); }

// ============ Cinema 2x2 ============
// grande blocco bordeaux con la fascia dorata, ingresso a vetri col tappeto rosso, pensilina con il tabellone dei film e le
// lampadine che si rincorrono, insegna a bandiera CINEMA, manifesti illuminati sui fianchi, cabina di proiezione sul
// tetto; davanti il carretto dei popcorn, i paletti col cordone, aiuole e lampione
function drawCinema(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#cfc9bc');
  groundRect(c, ax, ay, base, [0.06, 1.34, 1.94, 1.94], r, '#ded7c8');
  groundRect(c, ax, ay, base, [0.43, 1.28, 0.77, 1.96], r, '#b8362e');   // tappeto rosso fino al marciapiede
  if (DETAIL) {
    for (let k = 1; k < 9; k++) groundLine(c, ax, ay, base, r, [[0.06, 1.34 + k * 0.066], [0.42, 1.34 + k * 0.066]], 'rgba(150,140,120,0.35)', 0.5);
    for (let k = 1; k < 9; k++) groundLine(c, ax, ay, base, r, [[0.78, 1.34 + k * 0.066], [1.94, 1.34 + k * 0.066]], 'rgba(150,140,120,0.35)', 0.5);
    for (const u of [0.445, 0.755]) groundLine(c, ax, ay, base, r, [[u, 1.28], [u, 1.96]], '#d4af37', 0.6);
  }
  const C = [0.12, 0.14, 1.88, 1.28], H = 26, BUR = hflat('#8a2c3c', '#6a2030', '#8a8f96');
  const M = [0.2, 1.28, 1.06, 1.5], S = [1.42, 1.28, 1.5, 1.44];
  const word = lsWord('cinema');
  const bulbs = (face, B, a, b, z, n) => {   // lampadine che si rincorrono
    const ph = Math.floor(animT * 7);
    for (let k = 0; k < n; k++) { const p = agFacePt(face, B, a + (b - a) * (k + 0.5) / n, z); R_C.fillStyle = (k + ph) % 3 === 0 ? '#fff6c0' : '#c9a24a'; R_C.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.8); }
  };
  const posts = (u0, u1, v) => ({ box: [u0, v - 0.015, u1, v + 0.015], h: 4, draw() {   // paletti dorati col cordone rosso
    const c2 = R_C, n = 3;
    for (let k = 0; k < n; k++) { const u = u0 + (u1 - u0) * k / (n - 1), a = agP(u, v, 0), t = agP(u, v, 3.4); enLn(a, t, '#d4af37', 0.6); c2.fillStyle = '#e6c95a'; c2.beginPath(); c2.arc(t[0], t[1], 0.45, 0, Math.PI * 2); c2.fill(); }
    for (let k = 0; k < n - 1; k++) { const a = agP(u0 + (u1 - u0) * k / (n - 1), v, 3), b = agP(u0 + (u1 - u0) * (k + 1) / (n - 1), v, 3), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.8];
      c2.strokeStyle = '#b8362e'; c2.lineWidth = 0.55; c2.beginPath(); c2.moveTo(a[0], a[1]); c2.quadraticCurveTo(m[0], m[1], b[0], b[1]); c2.stroke(); }
  } });
  const popcorn = (u, v) => ({ group: [   // carretto dei popcorn: cassone rosso con le ruote, vetrina piena, tettuccio a righe
    { box: [u - 0.09, v - 0.05, u + 0.09, v + 0.05], h: 4.4, z: 1, col: hflat('#e0463c', '#b8362e', '#f4efe4'), doors: [
      { face: '+v', a: u - 0.07, b: u + 0.07, z0: 2, z1: 4, color: '#f2c230' }, { face: '-v', a: u - 0.07, b: u + 0.07, z0: 2, z1: 4, color: '#f2c230' }] },
    { box: [u - 0.08, v - 0.042, u + 0.08, v + 0.042], h: 3.4, z: 5.4, col: hflat('rgba(220,240,250,0.55)', 'rgba(190,220,235,0.55)', '#fff1b0'), after() {
      if (!DETAIL) return;
      for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const B = [u - 0.08, v - 0.042, u + 0.08, v + 0.042], [a, b] = agFaceSpan(f, B); lsQuad(f, B, a + 0.005, b - 0.005, 5.6, 7.4, '#ffe27a'); }
    } },
    { box: [u - 0.1, v - 0.06, u + 0.1, v + 0.06], h: 0.7, z: 11, col: hflat('#ffffff', '#e0463c', '#e0463c'), after() {
      for (const s of [-1, 1]) enLn(agP(u + s * 0.08, v, 8.8), agP(u + s * 0.08, v, 11), '#d4af37', 0.5);   // paletti del tettuccio
      if (DETAIL) for (let k = 0; k < 5; k++) { const a = u - 0.1 + k * 0.04; sbFill(R_C, [agP(a, v - 0.06, 11.7), agP(a + 0.02, v - 0.06, 11.7), agP(a + 0.02, v + 0.06, 11.7), agP(a, v + 0.06, 11.7)], '#ffffff'); }
      // ruote sul fianco che si vede
      for (const s of [-1, 1]) { const w = agP(u + s * 0.06, v + (sbSeen('+v') ? 0.05 : -0.05), 1); R_C.fillStyle = '#2a2a30'; R_C.beginPath(); R_C.arc(w[0], w[1], 1.1, 0, Math.PI * 2); R_C.fill(); R_C.fillStyle = '#c8cdd2'; R_C.beginPath(); R_C.arc(w[0], w[1], 0.4, 0, Math.PI * 2); R_C.fill(); }
    } },
  ] });
  drawParts2(c, ax, ay, base, r, [
    // corpo con la cabina di proiezione e i condizionatori sul tetto
    { group: [
      { box: C, h: H, col: BUR, doors: [
        { face: '+v', a: 0.32, b: 0.88, z1: 9, color: '#22343c', paint(c2, P, q) {
          sbFill(c2, q, '#2a2a30');
          sbFill(c2, [P(0.04, 0), P(0.96, 0), P(0.96, 0.9), P(0.04, 0.9)], '#ffd98a');   // atrio illuminato
          winGlow(c2, [P(0.04, 0), P(0.96, 0), P(0.96, 0.9), P(0.04, 0.9)], true);
          if (!DETAIL) return;
          sbFill(c2, [P(0.04, 0), P(0.96, 0), P(0.96, 0.22), P(0.04, 0.22)], '#b8362e');   // moquette rossa
          for (const a of [0.27, 0.5, 0.73]) aline(c2, P(a, 0), P(a, 0.9), '#2a2a30', 1, 0.7);
          for (const a of [0.45, 0.55]) aline(c2, P(a, 0.38), P(a, 0.62), '#d4af37', 1, 0.6);
          sbFill(c2, [P(0.75, 0.3), P(0.92, 0.3), P(0.92, 0.55), P(0.75, 0.55)], '#5a2030');   // cassa
          aline(c2, P(0.1, 0.85), P(0.22, 0.3), 'rgba(255,255,255,0.45)', 1, 0.5);
        } },
        { face: '+v', a: 1.0, b: 1.2, z0: 2.5, z1: 10.5, color: '#fff6d0', paint: lsPoster(0) },
        { face: '+v', a: 1.58, b: 1.78, z0: 2.5, z1: 10.5, color: '#fff6d0', paint: lsPoster(1) },
        ...['+u', '-u'].flatMap((face, j) => [0.28, 0.62, 0.96].map((a, i) => ({ face, a, b: a + 0.2, z0: 5, z1: 15, color: '#fff6d0', paint: lsPoster(i + j * 2) }))),
        { face: '-v', a: 0.3, b: 0.46, z1: 8, color: '#3a3f47' }, { face: '-v', a: 1.5, b: 1.66, z1: 8, color: '#3a3f47' },
        { face: '-v', a: 0.31, b: 0.45, z0: 9, z1: 10.4, color: '#2f9a4a' }, { face: '-v', a: 1.51, b: 1.65, z0: 9, z1: 10.4, color: '#2f9a4a' },
        { face: '-v', a: 0.8, b: 1.2, z0: 15, z1: 19, color: '#5a5f67', paint(c2, P, q) { sbFill(c2, q, '#5a5f67'); if (DETAIL) for (let k = 1; k < 6; k++) aline(c2, P(0.05, k / 6), P(0.95, k / 6), '#3a3f47', 1, 0.5); } },
        ...['+v', '-v'].map(face => ({ face, a: C[0], b: C[2], z0: 22.5, z1: 24.2, color: '#d4af37' })),
        ...['+u', '-u'].map(face => ({ face, a: C[1], b: C[3], z0: 22.5, z1: 24.2, color: '#d4af37' }))],
        after(bx, top) {
          agFlatRoof(C, top, '#8a8f96', '#e8e6df');
          if (DETAIL) for (const l of cinemaBulbs(cinemaFront(), false)) { R_C.fillStyle = '#6a5a2a'; R_C.fillRect(l.p[0] - 0.45, l.p[1] - 0.45, 0.9, 0.9); R_C.fillStyle = l.on ? '#fff3b8' : '#e8c766'; R_C.fillRect(l.p[0] - 0.3, l.p[1] - 0.35, 0.6, 0.6); }
          if (!DETAIL || !sbSeen('+v')) return;
          // striscia di pellicola sopra la pensilina: fotogrammi colorati e i buchi
          lsQuad('+v', C, 0.2, 1.34, 14, 20.6, '#1e1e24');
          for (let k = 0; k < 3; k++) lsQuad('+v', C, 0.27 + k * 0.36, 0.55 + k * 0.36, 15.4, 19.2, ['#5ab0e8', '#f2c230', '#e86aa8'][k]);
          for (let a = 0.22; a < 1.32; a += 0.06) { lsQuad('+v', C, a, a + 0.025, 14.4, 15, '#fbfaf2'); lsQuad('+v', C, a, a + 0.025, 19.6, 20.2, '#fbfaf2'); }
          // ciak
          lsQuad('+v', C, 1.56, 1.8, 14.2, 18.6, '#1e1e24'); lsQuad('+v', C, 1.56, 1.8, 18.6, 20.4, '#f4f4f0');
          for (let k = 0; k < 4; k++) lsQuad('+v', C, 1.58 + k * 0.06, 1.61 + k * 0.06, 18.8, 20.2, '#1e1e24');
        } },
      { box: [1.1, 0.34, 1.62, 0.84], z: H, h: 6, col: hflat('#7a2636', '#5e1e2a', '#8a8f96'), doors: [
        { face: '+v', a: 1.2, b: 1.3, z0: 1.5, z1: 3.2, color: '#1e1e24' }, { face: '+v', a: 1.4, b: 1.5, z0: 1.5, z1: 3.2, color: '#1e1e24' },   // (quote relative al pezzo)
        { face: '-u', a: 0.5, b: 0.64, z0: 0, z1: 4.6, color: '#3a3f47' }] },
      { box: [0.3, 0.32, 0.56, 0.52], z: H, h: 3.5, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2'), after(bx, top) { if (DETAIL) { const p = agP(0.43, 0.42, H + 3.6); R_C.strokeStyle = '#6a7078'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2.2, 1.1, 0, 0, Math.PI * 2); R_C.stroke(); } } },
      { box: [0.3, 0.62, 0.56, 0.82], z: H, h: 3.5, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },
    ] },
    // pensilina col tabellone dei film; le lampadine (animate) sono un pezzo a parte, così da vivo si ridisegnano solo loro
    { group: [
      { box: M, z: 9.5, h: 4, col: hflat('#f4f1e8', '#d6d1c4', '#2a2a30'), after() {
        if (!DETAIL) return;
        for (const f of ['+v', '+u', '-u']) if (sbSeen(f)) {
          const [a, b] = agFaceSpan(f, M), w = b - a;
          lsQuad(f, M, a + w * 0.05, b - w * 0.05, 10.3, 12.9, '#fbfaf2');
          winGlow(R_C, [agFacePt(f, M, a + w * 0.05, 10.3), agFacePt(f, M, b - w * 0.05, 10.3), agFacePt(f, M, b - w * 0.05, 12.9), agFacePt(f, M, a + w * 0.05, 12.9)], true);
          if (f === '+v') { for (let row = 0; row < 2; row++) for (let k = 0; k < 7; k++) lsQuad(f, M, a + w * (0.1 + k * 0.115), a + w * (0.18 + k * 0.115), 11.8 - row * 1.2, 12.5 - row * 1.2, k % 3 === 2 ? '#b8362e' : '#1e1e24'); }
        }
        R_C.fillStyle = 'rgba(255,240,180,0.35)'; const s = agP((M[0] + M[2]) / 2, M[3] - 0.04, 9.4); R_C.beginPath(); R_C.ellipse(s[0], s[1], 6, 1.4, 0, 0, Math.PI * 2); R_C.fill();
      } },
      { box: M, z: 9.6, h: 4, draw() {
        if (!DETAIL) return;
        animSeen = true;
        for (const f of ['+v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, M), n = Math.round((b - a) / 0.045); bulbs(f, M, a, b, 9.8, n); bulbs(f, M, a, b, 13.4, n); }
      } },
    ] },
    // insegna a bandiera con la scritta; le lampadine a parte
    { group: [
      { box: S, z: 11, h: 24, col: hflat('#2a2a30', '#1e1e24', '#d4af37'), after() {
        if (!DETAIL) return;
        const n = word.length, lh = Math.min(3.2, 21 / (n * 1.3));
        for (const f of ['+u', '-u']) if (sbSeen(f)) {
          lsQuad(f, S, S[1] + 0.012, S[3] - 0.012, 12, 34, '#8a1c2a');
          // di notte si accendono le lettere (al neon), il fondo rosso resta scuro
          const key = winKeyColor([agFacePt(f, S, S[1], 12), agFacePt(f, S, S[3], 12), agFacePt(f, S, S[3], 34), agFacePt(f, S, S[1], 34)]);
          lsLettersV(f, S, S[1] + 0.035, S[3] - 0.035, 33, lh, word, key || '#ffe27a');
        }
      } },
      { box: S, z: 11.1, h: 24, draw() {
        if (!DETAIL) return;
        animSeen = true;
        const ph = Math.floor(animT * 6);
        for (const f of ['+u', '-u']) if (sbSeen(f)) for (let k = 0; k < 14; k++) {
          const p = agFacePt(f, S, S[1] + 0.008, 12.4 + k * 1.6), q = agFacePt(f, S, S[3] - 0.008, 12.4 + k * 1.6);
          for (const [i, pp] of [[0, p], [1, q]]) { R_C.fillStyle = (k + ph + i) % 2 ? '#fff6c0' : '#c9a24a'; R_C.fillRect(pp[0] - 0.35, pp[1] - 0.35, 0.7, 0.7); }
        }
      } },
    ] },
    posts(0.3, 0.42, 1.58), posts(0.78, 0.9, 1.58),
    popcorn(1.32, 1.7),
    agPlanter(0.12, 1.88), agPlanter(1.88, 1.88), agPlanter(1.88, 1.4),
    bench(1.62, 1.9, true),
    agLamp(0.08, 1.42),
  ]);
}

// di notte il cinema si accende con tante lampadine (18/12, l'utente: "sarebbe figo che fosse un po' più luminoso",
// poi: gli aloni grandi sembravano "un sistema di fusione", "metti più luci"): ogni lampadina (pensilina e insegna che
// si rincorrono, cornicione, cornici dei manifesti: cinemaBulbs) ha un puntino chiaro e una lucina piccola intorno
// ('lighter', chiamata da nightComposite dopo i lampioni). Niente macchie grandi. Coperte da edifici davanti (nightHidden)
function leisureNightGlow(c, T, z, k, W, H, gl) {
  if (z < 1) return;
  let keep = null;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'cinema' || b.build || b.fire) continue;
    const base = game.map[b.ay][b.ax].elev, d = b.ax + b.ay + 2;
    const q0 = iso(b.ax, b.ay, 1, 1, base), sx = q0[0] * z + T.e, sy = q0[1] * z + T.f;
    if (sx < -60 * z || sx > W + 60 * z || sy < -70 * z || sy > H + 40 * z) continue;
    if (!keep) keep = [SB_R, SB_X, SB_Y, SB_B, R_C];
    agSet(c, b.ax, b.ay, base, b.rot || 0);
    const front = cinemaFront(), a = (b.workers > 0 ? 1 : 0.75) * k;
    for (const l of cinemaBulbs(front, true)) {
      if (nightHidden(l.p[0], l.p[1], d)) continue;
      const x = l.p[0] * z + T.e, y = l.p[1] * z + T.f;
      const s = (l.on ? 1.7 : 1.2) * z;   // lucina intorno (piccola: le lampadine sono vicine e la luce si somma)
      c.globalAlpha = (l.on ? 0.3 : 0.14) * a; c.drawImage(gl, x - s, y - s, 2 * s, 2 * s);
      const s2 = (l.on ? 0.6 : 0.45) * z;  // la lampadina
      c.globalAlpha = (l.on ? 0.95 : 0.5) * a; c.drawImage(gl, x - s2, y - s2, 2 * s2, 2 * s2);
    }
  }
  if (keep) { [SB_R, SB_X, SB_Y, SB_B, R_C] = keep; if (DETAIL) animSeen = true; }
}

// ============ Teatro 3x3 ============
// teatro all'italiana: facciata color pietra con il portico ad archi, le finestre ad arco del piano nobile, la scritta
// TEATRO e le maschere dorate in cima con le statue; dietro la sala con la cupola di rame e la torre scenica col tetto
// verde; ai lati i camerini con l'entrata degli artisti; davanti la piazza con la colonna dei manifesti, lampioni,
// aiuole, panchine e due alberi
function drawTheatre(c, ax, ay, base, r) { withRotSize(3, () => drawTheatre3(c, ax, ay, base, r)); }
function drawTheatre3(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 2.97], r, '#d8d0bf');
  groundRect(c, ax, ay, base, [0.08, 2.38, 2.92, 2.94], r, '#e6dccb');
  if (DETAIL) {
    for (let k = 1; k < 8; k++) groundLine(c, ax, ay, base, r, [[0.08, 2.38 + k * 0.07], [2.92, 2.38 + k * 0.07]], 'rgba(150,140,120,0.3)', 0.5);
    groundLine(c, ax, ay, base, r, ellipsePts(1.5, 2.76, 0.2, 0.13, 24), 'rgba(160,120,80,0.5)', 0.7, true);
  }
  flowerBed(c, ax, ay, base, r, 2.42, 2.66, 0.14, 4);
  const STONE = hflat('#efe3c8', '#cdbf9e', '#e6d9bc'), STONE2 = hflat('#e2d3b2', '#c0b08e', '#d8c9a8'), WHITE = hflat('#f6f1e4', '#d8d1c0', '#fbf8ef');
  const COPPER = '#5f9e8a', WOOD = '#6a2a20';
  const FT = [0.85, 0.18, 2.15, 0.8], AU = [0.42, 0.82, 2.58, 1.86], FA = [0.26, 1.86, 2.74, 2.36];
  const W1 = [0.16, 0.22, 0.85, 0.8], W2 = [2.15, 0.22, 2.84, 0.8];
  const word = lsWord('theatre');
  const archs = [0.72, 1.11, 1.5, 1.89, 2.28];
  const wingDoors = (B, out) => [
    ...agWins('-v', [B[0] + 0.18, B[0] + 0.45], 4, 11, 0.12, '#7d93a6'),
    ...agWins('+v', [B[0] + 0.12], 4, 11, 0.12, '#7d93a6'),
    ...agWins(out === '+u' ? '-u' : '+u', [0.35], 4, 11, 0.12, '#7d93a6'),
    { face: out, a: 0.38, b: 0.56, z1: 8, color: '#5a3a22' },
    ...agWins(out, [0.66], 4, 11, 0.1, '#7d93a6'),
    ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 13, z1: 14.2, color: '#cdbf9e' })),
    ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 13, z1: 14.2, color: '#cdbf9e' })),
  ];
  const statueTop = (u, v) => ({ box: [u - 0.04, v - 0.04, u + 0.04, v + 0.04], z: 30, h: 8, draw() {
    const c2 = R_C, p = agP(u, v, 30);
    c2.fillStyle = '#d8d1c0'; c2.fillRect(p[0] - 1.3, p[1] - 1.4, 2.6, 1.4);
    c2.fillStyle = '#f3eee2'; c2.beginPath(); c2.moveTo(p[0] - 0.9, p[1] - 1.4); c2.lineTo(p[0] + 0.9, p[1] - 1.4); c2.lineTo(p[0] + 0.5, p[1] - 5.6); c2.lineTo(p[0] - 0.5, p[1] - 5.6); c2.closePath(); c2.fill();
    c2.beginPath(); c2.arc(p[0], p[1] - 6.3, 0.75, 0, Math.PI * 2); c2.fill();
    enLn([p[0] + 0.5, p[1] - 5.2], [p[0] + 1.6, p[1] - 7.2], '#f3eee2', 0.55);   // braccio alzato
    if (DETAIL) { c2.fillStyle = 'rgba(0,0,0,0.12)'; c2.fillRect(p[0], p[1] - 5.6, 0.5, 4.2); }
  } });
  const morris = (u, v) => ({ group: [
    { box: [u - 0.08, v - 0.08, u + 0.08, v + 0.08], h: 1.6, cyl: true, col: { l: '#2f5f3a', r: '#244a2d', t: '#3a7046' } },
    { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 8, z: 1.6, cyl: true, col: { l: '#efe7d2', r: '#d2c8b0', t: '#2f5f3a' }, after() {
      if (!DETAIL) return;
      const cols = ['#e0453a', '#2f55a8', '#f2c230', '#7a4ad9', '#2fa37a'];
      for (let k = 0; k < 7; k++) {
        const a = Math.PI * 0.05 + k * Math.PI * 0.13, rr = 0.072, A = [u + Math.cos(a) * rr, v + Math.sin(a) * rr], B2 = [u + Math.cos(a + 0.32) * rr, v + Math.sin(a + 0.32) * rr];
        const pA = agP(A[0], A[1], 2.4), pB = agP(B2[0], B2[1], 2.4);
        if ((pA[1] + pB[1]) / 2 < agP(u, v, 2.4)[1]) continue;   // solo la parte che si vede
        sbFill(R_C, [pA, pB, agP(B2[0], B2[1], 8.8), agP(A[0], A[1], 8.8)], cols[k % cols.length]);
      }
    } },
    { box: [u - 0.085, v - 0.085, u + 0.085, v + 0.085], h: 0.8, z: 9.6, cyl: true, col: { l: '#2f5f3a', r: '#244a2d', t: '#3a7046' }, after(bx, top) { agDome([u - 0.07, v - 0.07, u + 0.07, v + 0.07], top, '#2f5f3a', 2.4); } },
  ] });
  drawParts2(c, ax, ay, base, r, [
    // camerini ai lati della torre scenica
    { box: W1, h: 15, col: STONE2, doors: wingDoors(W1, '-u'), after(bx, top) { agFlatRoof(W1, top, '#a9a294', '#efe3c8'); } },
    { box: W2, h: 15, col: STONE2, doors: wingDoors(W2, '+u'), after(bx, top) { agFlatRoof(W2, top, '#a9a294', '#efe3c8'); } },
    // torre scenica
    { box: FT, h: 48, col: STONE, roof: { rh: 9, back: '#4f8a76', roof: COPPER, gable: '#e6d9bc' }, doors: [
      { face: '-v', a: 1.22, b: 1.78, z1: 16, color: '#6b5844', paint(c2, P, q) { sbFill(c2, q, '#6b5844'); if (DETAIL) for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#4e3f30', 1, 0.5); } },
      ...agWins('-v', [1.0, 2.0], 30, 36, 0.1, '#7d93a6'), ...agWins('-v', [1.35, 1.65], 30, 36, 0.1, '#7d93a6'),
      ...agWins('+u', [0.4, 0.6], 34, 40, 0.1, '#7d93a6'), ...agWins('-u', [0.4, 0.6], 34, 40, 0.1, '#7d93a6'),
      { face: '+v', a: 1.38, b: 1.62, z0: 38, z1: 45, color: '#8fb7cf', paint: lsArch('#8fb7cf', '#f4efe2', 0.55) },
      ...['+v', '-v'].map(face => ({ face, a: FT[0], b: FT[2], z0: 46, z1: 47.4, color: '#cdbf9e' })),
      ...['+u', '-u'].map(face => ({ face, a: FT[1], b: FT[3], z0: 46, z1: 47.4, color: '#cdbf9e' })),
      ...['+v', '-v'].map(face => ({ face, a: FT[0], b: FT[2], z0: 26, z1: 27.2, color: '#d8c9a8' })),
      ...['+u', '-u'].map(face => ({ face, a: FT[1], b: FT[3], z0: 26, z1: 27.2, color: '#d8c9a8' }))],
      after() {
        if (!DETAIL) return;
        for (const f of ['-v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, FT), n = f === '-v' ? 5 : 2; for (let k = 0; k <= n; k++) { const t = a + 0.03 + (b - a - 0.06) * k / n; lsQuad(f, FT, t - 0.02, t + 0.02, 0, 46, '#f6ecd4'); } }
      } },
    // sala con la cupola di rame
    { box: AU, h: 33, col: STONE2, doors: [
      ...['+u', '-u'].flatMap(face => [1.02, 1.34, 1.66].map(a => ({ face, a: a - 0.08, b: a + 0.08, z0: 13, z1: 26, color: '#8fb7cf', paint: lsArch() }))),
      ...['-v'].flatMap(face => [0.62, 2.38].map(a => ({ face, a: a - 0.08, b: a + 0.08, z0: 18, z1: 28, color: '#8fb7cf', paint: lsArch() }))),
      ...['+v', '-v'].map(face => ({ face, a: AU[0], b: AU[2], z0: 30, z1: 31.6, color: '#cdbf9e' })),
      ...['+u', '-u'].map(face => ({ face, a: AU[1], b: AU[3], z0: 30, z1: 31.6, color: '#cdbf9e' })),
      ...['+u', '-u'].map(face => ({ face, a: AU[1], b: AU[3], z0: 11, z1: 12.2, color: '#cdbf9e' }))],
      after(bx, top) {
        agFlatRoof(AU, top, '#7aa898', '#efe3c8');
        const D = [1.14, 1.02, 1.86, 1.62];
        agDome(D, top, COPPER, 7);
        if (!DETAIL) return;
        const p = agP(1.5, 1.32, (top - SB_B) * STEP), rr = 0.36 * TW * 0.7071, ry = rr * TH / TW, tipY = p[1] - 7 * 1.3 - ry;
        for (const k of [-0.6, -0.25, 0.1, 0.45]) { R_C.strokeStyle = 'rgba(30,70,60,0.45)'; R_C.lineWidth = 0.5; R_C.beginPath(); R_C.moveTo(p[0] + rr * k * 1.1, p[1] + ry * 0.4); R_C.quadraticCurveTo(p[0] + rr * k * 0.9, p[1] - 7, p[0], tipY + 1); R_C.stroke(); }
        R_C.fillStyle = '#efe3c8'; R_C.fillRect(p[0] - 1.3, tipY - 3, 2.6, 3); R_C.fillStyle = '#7d93a6'; R_C.fillRect(p[0] - 0.5, tipY - 2.4, 1, 1.8);
        R_C.fillStyle = COPPER; R_C.beginPath(); R_C.moveTo(p[0] - 1.7, tipY - 3); R_C.lineTo(p[0] + 1.7, tipY - 3); R_C.lineTo(p[0], tipY - 5); R_C.closePath(); R_C.fill();
        R_C.fillStyle = '#e6c95a'; R_C.beginPath(); R_C.arc(p[0], tipY - 5.6, 0.7, 0, Math.PI * 2); R_C.fill();
      } },
    // facciata con il portico ad archi, il piano nobile, la scritta, l'attico con le maschere e le statue
    { group: [
      { box: FA, h: 30, col: STONE, doors: [
        ...archs.map((a, i) => ({ face: '+v', a: a - 0.11, b: a + 0.11, z0: 0, z1: 11, color: WOOD, paint: i === 0 || i === 4 ? lsArch('#7d93a6', '#efe3c8', 0.62) : lsArch('#4a2016', '#d8c9a8', 0.62) })),
        ...archs.map(a => ({ face: '+v', a: a - 0.09, b: a + 0.09, z0: 14, z1: 24, color: '#8fb7cf', paint: lsArch() })),
        ...['+u', '-u'].flatMap(face => [{ face, a: 2.0, b: 2.2, z0: 2, z1: 10, color: '#8fb7cf', paint: lsArch('#7d93a6', '#efe3c8') }, { face, a: 2.01, b: 2.19, z0: 14, z1: 24, color: '#8fb7cf', paint: lsArch() }]),
        ...agWins('-v', [0.4, 2.6], 14, 22, 0.1, '#7d93a6'),
        ...['+v', '-v'].map(face => ({ face, a: FA[0], b: FA[2], z0: 12, z1: 13.4, color: '#d8c9a8' })),
        ...['+u', '-u'].map(face => ({ face, a: FA[1], b: FA[3], z0: 12, z1: 13.4, color: '#d8c9a8' })),
        ...['+v', '-v'].map(face => ({ face, a: FA[0], b: FA[2], z0: 27.6, z1: 29.4, color: '#d8c9a8' })),
        ...['+u', '-u'].map(face => ({ face, a: FA[1], b: FA[3], z0: 27.6, z1: 29.4, color: '#d8c9a8' }))],
        after(bx, top) {
          agFlatRoof(FA, top, '#b9ae96', '#f4ecd8');
          if (!DETAIL) return;
          // bugnato del piano terra, lesene, stendardi rossi, scritta dorata nel fregio
          if (sbSeen('+v')) {
            for (let z = 2.5; z < 11.5; z += 2.2) aline(R_C, agFacePt('+v', FA, FA[0], z), agFacePt('+v', FA, FA[2], z), 'rgba(120,100,70,0.35)', 1, 0.45);
            for (const a of [0.33, 0.915, 1.305, 1.695, 2.085, 2.67]) lsQuad('+v', FA, a - 0.022, a + 0.022, 13.4, 27.6, '#f6ecd4');
            for (const a of [0.48, 2.52]) { lsQuad('+v', FA, a - 0.05, a + 0.05, 15, 25.5, '#a8242c'); lsQuad('+v', FA, a - 0.05, a + 0.05, 15, 15.6, '#d4af37'); lsQuad('+v', FA, a - 0.016, a + 0.016, 19.6, 21.4, '#d4af37'); }
            lsLetters('+v', FA, 1.5 - word.length * 0.075, 1.5 + word.length * 0.075, 26, 2.4, word, '#c49a2c');
          }
          for (const f of ['+v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, FA); for (let t = a + 0.04; t < b - 0.02; t += 0.07) enLn(agFacePt(f, FA, t, 30), agFacePt(f, FA, t, 32.4), '#efe3c8', 0.5); enLn(agFacePt(f, FA, a, 32.4), agFacePt(f, FA, b, 32.4), '#efe3c8', 0.7); }
        } },
      // attico con le maschere della commedia e della tragedia
      { box: [1.12, 2.02, 1.88, 2.3], z: 30, h: 8, col: STONE, after(bx, top) {
        agFlatRoof([1.12, 2.02, 1.88, 2.3], top, '#b9ae96', '#f4ecd8');
        if (!DETAIL) return;
        for (const [f, vv] of [['+v', 2.3], ['-v', 2.02]]) if (sbSeen(f)) sbOnFace(R_C, 'v', 1.5, vv, SB_B + 34 / STEP, 1, cc => {
          cc.fillStyle = '#d4af37'; cc.beginPath(); cc.arc(0, 0, 3.4, 0, Math.PI * 2); cc.fill();
          cc.fillStyle = '#a8242c'; cc.beginPath(); cc.arc(0, 0, 2.8, 0, Math.PI * 2); cc.fill();
          const mask = (x, y, rot, col, sad) => { cc.save(); cc.translate(x, y); cc.rotate(rot); cc.fillStyle = col; cc.beginPath(); cc.ellipse(0, 0, 1.2, 1.5, 0, 0, Math.PI * 2); cc.fill();
            cc.fillStyle = '#1e1e24'; cc.fillRect(-0.7, -0.6, 0.45, 0.3); cc.fillRect(0.25, -0.6, 0.45, 0.3);
            cc.strokeStyle = '#1e1e24'; cc.lineWidth = 0.28; cc.beginPath(); if (sad) cc.arc(0, 0.95, 0.5, Math.PI * 1.15, Math.PI * 1.85); else cc.arc(0, 0.25, 0.5, Math.PI * 0.15, Math.PI * 0.85); cc.stroke(); cc.restore(); };
          mask(-0.8, 0.1, -0.25, '#fbf8ef', false); mask(0.8, -0.1, 0.25, '#e6c95a', true);
        });
      } },
      statueTop(0.42, 2.12), statueTop(2.58, 2.12),
    ] },
    // portico: gradini, colonne e balcone
    { group: [
      { box: [0.92, 2.36, 2.08, 2.64], h: 0.8, col: WHITE },
      { box: [0.98, 2.36, 2.02, 2.56], h: 0.8, z: 0.8, col: WHITE },
      ...[1.1, 1.37, 1.63, 1.9].map(u => ({ box: [u - 0.035, 2.44, u + 0.035, 2.51], h: 10.4, z: 1.6, cyl: true, col: WHITE })),
      { box: [1.02, 2.36, 1.98, 2.56], h: 1.2, z: 12, col: STONE, after(bx, top) {
        if (!DETAIL) return;
        const e = 2.55, H2 = top + 2.6 / STEP;
        R_C.strokeStyle = '#efe3c8'; R_C.lineWidth = 0.4; R_C.beginPath();
        for (let u = 1.04; u <= 1.97; u += 0.035) { const p0 = sbP(u, e, top), p1 = sbP(u, e, H2); R_C.moveTo(p0[0], p0[1]); R_C.lineTo(p1[0], p1[1]); }
        R_C.stroke(); enLn(sbP(1.02, e, H2), sbP(1.98, e, H2), '#efe3c8', 0.8);
      } },
    ] },
    morris(0.5, 2.62),
    parkLamp(0.82, 2.52), parkLamp(2.18, 2.52),
    bench(0.55, 2.88, true), bench(2.42, 2.88, true),
    svBush(0.16, 2.82, 0.07), svBush(2.84, 2.82, 0.07), svBush(0.16, 2.46, 0.06), svBush(2.84, 2.46, 0.06),
  ]);
}

// ============ Biblioteca 2x2 ============
// edificio di mattoni col tetto d'ardesia, finestre ad arco, portichetto con le colonne e la scritta BIBLIOTECA;
// accanto la sala di lettura di vetro con gli scaffali dentro e il tetto verde; davanti il giardino di lettura con le
// panchine e l'albero, la cassetta per restituire i libri, le biciclette
function drawLibrary(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#cfc9bc');
  groundRect(c, ax, ay, base, [1.12, 1.32, 1.94, 1.94], r, '#5ead49');   // giardino di lettura
  groundRect(c, ax, ay, base, [0.56, 1.22, 0.92, 1.97], r, '#e4dccb');   // vialetto all'entrata
  if (DETAIL) {
    groundLine(c, ax, ay, base, r, [[1.12, 1.32], [1.94, 1.32], [1.94, 1.94], [1.12, 1.94]], '#cdbf9e', 0.8, true);
    for (let k = 1; k < 10; k++) groundLine(c, ax, ay, base, r, [[0.56, 1.22 + k * 0.074], [0.92, 1.22 + k * 0.074]], 'rgba(150,140,120,0.35)', 0.5);
  }
  flowerBed(c, ax, ay, base, r, 1.32, 1.52, 0.1, 6);
  const BR = { l: '#b5523a', r: '#94402c', t: '#7a3a2c' }, STONE = hflat('#efe3c8', '#cdbf9e', '#e6d9bc'), WHITE = hflat('#f6f1e4', '#d8d1c0', '#fbf8ef');
  const MB = [0.14, 0.16, 1.24, 1.2], AN = [1.24, 0.44, 1.86, 1.2];
  const word = lsWord('library');
  const shelves = (c2, P, q) => {   // vetrata della sala di lettura: scaffali coi libri e le alette di legno
    sbFill(c2, q, '#a9d3e6');
    if (!DETAIL) return;
    sbFill(c2, [P(0, 0), P(1, 0), P(1, 0.62), P(0, 0.62)], '#6b4a30');
    const cols = ['#c8443a', '#2f55a8', '#e0b030', '#2f8f4a', '#7a4ad9', '#e07b39', '#f4f1e6'];
    for (let row = 0; row < 3; row++) for (let k = 0; k < 14; k++) {
      const a = 0.03 + k * 0.069, z0 = 0.06 + row * 0.19;
      sbFill(c2, [P(a, z0), P(a + 0.05, z0), P(a + 0.05, z0 + 0.14 + ((k * 7 + row) % 3) * 0.012), P(a, z0 + 0.14 + ((k * 7 + row) % 3) * 0.012)], cols[(k * 3 + row * 5) % cols.length]);
    }
    winGlow(c2, [P(0, 0.62), P(1, 0.62), P(1, 1), P(0, 1)]);
    for (let k = 0; k <= 8; k++) aline(c2, P(k / 8, 0), P(k / 8, 1), '#9a6e3c', 1, 0.7);
    aline(c2, P(0.05, 0.95), P(0.4, 0.66), 'rgba(255,255,255,0.5)', 1, 0.5);
  };
  drawParts2(c, ax, ay, base, r, [
    // palazzo di mattoni
    { box: MB, h: 20, col: BR, roof: { rh: 9, back: '#4a525c', roof: '#5d6670', gable: '#b5523a' }, doors: [
      { face: '+v', a: 0.62, b: 0.86, z1: 9.4, color: '#4a2c1c', paint: lsArch('#6b4a30', '#efe3c8', 0.72) },
      ...[0.3, 1.08].map(a => ({ face: '+v', a: a - 0.08, b: a + 0.08, z0: 2.5, z1: 12, color: '#8fb7cf', paint: lsArch() })),
      ...[0.36, 0.74, 1.04].map(a => ({ face: '+v', a: a - 0.06, b: a + 0.06, z0: 14.4, z1: 18.4, color: '#8fb7cf', paint: lsArch('#8fb7cf', '#efe3c8', 0.55) })),
      ...['-v'].flatMap(face => [0.34, 0.69, 1.04].map(a => ({ face, a: a - 0.08, b: a + 0.08, z0: 3, z1: 12, color: '#8fb7cf', paint: lsArch() }))),
      ...['+u', '-u'].flatMap(face => [0.4, 0.75].map(a => ({ face, a: a - 0.08, b: a + 0.08, z0: 3, z1: 12, color: '#8fb7cf', paint: lsArch() }))),
      ...['-u'].flatMap(face => [1.02].map(a => ({ face, a: a - 0.07, b: a + 0.07, z0: 3, z1: 12, color: '#8fb7cf', paint: lsArch() }))),
      ...['+v', '-v'].map(face => ({ face, a: MB[0], b: MB[2], z0: 13.2, z1: 14, color: '#efe3c8' })),
      ...['+u', '-u'].map(face => ({ face, a: MB[1], b: MB[3], z0: 13.2, z1: 14, color: '#efe3c8' }))],
    },
    // sala di lettura di vetro col tetto verde
    { box: AN, h: 12, col: hflat('#a9d3e6', '#86b3c9', '#6f9a48'), doors: [
      { face: '+v', a: AN[0] + 0.03, b: AN[2] - 0.03, z0: 0.5, z1: 10.6, color: '#a9d3e6', paint: shelves },
      { face: '+u', a: AN[1] + 0.03, b: AN[3] - 0.03, z0: 0.5, z1: 10.6, color: '#a9d3e6', paint: shelves },
      { face: '-v', a: AN[0] + 0.03, b: AN[2] - 0.03, z0: 0.5, z1: 10.6, color: '#a9d3e6', paint: shelves },
      ...['+v', '-v'].map(face => ({ face, a: AN[0], b: AN[2], z0: 10.6, z1: 12, color: '#9a6e3c' })),
      ...['+u', '-u'].map(face => ({ face, a: AN[1], b: AN[3], z0: 10.6, z1: 12, color: '#9a6e3c' }))],
      after(bx, top) {
        agFlatRoof(AN, top, '#6f9a48', '#d8c9a8');
        if (!DETAIL) return;
        for (let k = 0; k < 7; k++) { const p = agP(AN[0] + 0.1 + (k % 4) * 0.13, AN[1] + 0.15 + Math.floor(k / 4) * 0.35 + (k % 2) * 0.1, 12.6); R_C.fillStyle = k % 3 ? '#4f8a3a' : '#e0b0d0'; R_C.beginPath(); R_C.arc(p[0], p[1], 1, 0, Math.PI * 2); R_C.fill(); }
      } },
    // portichetto con le colonne e il frontone
    { group: [
      { box: [0.5, 1.2, 0.98, 1.36], h: 0.8, col: WHITE },
      ...[0.56, 0.92].map(u => ({ box: [u - 0.03, 1.26, u + 0.03, 1.32], h: 10.6, z: 0.8, cyl: true, col: WHITE })),
      { box: [0.5, 1.2, 0.98, 1.36], h: 1.2, z: 11.4, col: STONE, roof: { rh: 3.4, back: '#4a525c', roof: '#5d6670', gable: '#efe3c8', cross: true }, after() {
        if (!DETAIL || !sbSeen('+v')) return;
        sbOnFace(R_C, 'v', 0.74, 1.36, SB_B + 13.6 / STEP, 1, cc => {   // libro aperto nel frontone
          cc.fillStyle = '#fbf8ef'; cc.beginPath(); cc.moveTo(-1.6, -0.6); cc.quadraticCurveTo(-0.8, -1.0, 0, -0.5); cc.lineTo(0, 0.6); cc.quadraticCurveTo(-0.8, 0.1, -1.6, 0.5); cc.closePath(); cc.fill();
          cc.beginPath(); cc.moveTo(1.6, -0.6); cc.quadraticCurveTo(0.8, -1.0, 0, -0.5); cc.lineTo(0, 0.6); cc.quadraticCurveTo(0.8, 0.1, 1.6, 0.5); cc.closePath(); cc.fill();
          cc.strokeStyle = '#2f55a8'; cc.lineWidth = 0.25; cc.beginPath(); cc.moveTo(0, -0.5); cc.lineTo(0, 0.6); cc.stroke();
        });
      } },
    ] },
    // cassetta per restituire i libri
    { group: [
      { box: [1.0, 1.4, 1.1, 1.48], h: 4.4, col: hflat('#2f55a8', '#23438a', '#3a64c0'), doors: [{ face: '+v', a: 1.02, b: 1.08, z0: 3, z1: 3.5, color: '#1e1e24' }, { face: '+u', a: 1.42, b: 1.46, z0: 3, z1: 3.5, color: '#1e1e24' }] },
      { box: [0.99, 1.39, 1.11, 1.49], h: 0.6, z: 4.4, col: hflat('#3a64c0', '#2f55a8', '#4a74d0') },
    ] },
    // muretto con la scritta
    { box: [0.08, 1.82, 0.5, 1.9], h: 4, col: STONE, after() {
      for (const f of ['+v', '-v']) lsLetters(f, [0.08, 1.82, 0.5, 1.9], 0.11, 0.47, 2.2, 2.2, word, '#2f55a8');
    } },
    pbBikes(0.12, 0.46, 1.6),
    bench(1.5, 1.46, true), bench(1.36, 1.82, true),
    parkLamp(0.1, 1.38), parkBin(1.02, 1.88),
    svBush(1.5, 0.22, 0.08), svBush(1.82, 0.3, 0.07),
  ]);
}

// ============ Piscina pubblica 3x2 ============
// vasca grande a corsie con le corde, vasca dei bambini tonda col fungo che spruzza, scivolo a chiocciola con la scaletta,
// spogliatoi bianchi con la fascia azzurra e i pannelli solari, chiosco dei gelati con la tenda, bagnino sulla sedia
// alta, lettini e ombrelloni, prato con gli asciugamani, cassa all'entrata, ringhiera intorno. Gente in acqua secondo
// i visitatori (b.swimmers); d'inverno le vasche sono coperte dal telo e lettini e ombrelloni sono messi via
function drawPool(c, ax, ay, base, r, swimmers = 0, season = 0) { withRotRect(3, 2, () => drawPool32(c, ax, ay, base, r, swimmers, season)); }
function drawPool32(c, ax, ay, base, r, swimmers, season) {
  agSet(c, ax, ay, base, r);
  const winter = season === 3, open = !winter, folded = season === 2;
  const P0 = [0.28, 0.72, 2.06, 1.46], KC = [2.48, 1.12], KR = 0.27;
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#e8e4da');
  groundRect(c, ax, ay, base, [1.98, 1.54, 2.92, 1.93], r, '#5ead49');   // prato per prendere il sole
  if (DETAIL) {   // piastrelle del bordo vasca
    for (let u = 0.1; u < 2.95; u += 0.12) groundLine(c, ax, ay, base, r, [[u, 0.56], [u, 1.52]], 'rgba(170,160,140,0.25)', 0.4);
    for (let v = 0.6; v < 1.52; v += 0.12) groundLine(c, ax, ay, base, r, [[0.08, v], [2.92, v]], 'rgba(170,160,140,0.25)', 0.4);
  }
  // asciugamani sul prato e due persone sdraiate (d'estate e in primavera)
  if (open && !folded) {
    const towels = [[2.1, 1.62, '#e0463c'], [2.38, 1.7, '#2f8fd0'], [2.66, 1.62, '#f2c230'], [2.5, 1.84, '#e86aa8']];
    for (const [u, v, col] of towels) groundRect(c, ax, ay, base, [u - 0.05, v - 0.09, u + 0.05, v + 0.09], r, col);
    if (DETAIL) for (const [u, v] of [[2.1, 1.62], [2.66, 1.62]]) {
      const a = agP(u, v - 0.06, 0.3), b = agP(u, v + 0.06, 0.3);
      enLn(a, b, '#e0ac85', 1.3); const hd = agP(u, v - 0.075, 0.6); c.fillStyle = '#e0ac85'; c.beginPath(); c.arc(hd[0], hd[1], 0.75, 0, Math.PI * 2); c.fill();
      const m = agP(u, v, 0.5); c.fillStyle = '#2f55a8'; c.fillRect(m[0] - 0.7, m[1] - 0.5, 1.4, 1);
    }
  }
  // vasche: acqua (animata), corsie, gente che nuota; d'inverno il telo
  layerCut(c);
  groundRect(c, ax, ay, base, [P0[0] - 0.05, P0[1] - 0.05, P0[2] + 0.05, P0[3] + 0.05], r, '#fbfaf6');
  groundPoly(c, ax, ay, base, r, ellipsePts(KC[0], KC[1], KR + 0.05, KR + 0.05, 28), '#fbfaf6');
  if (winter) {
    groundRect(c, ax, ay, base, P0, r, '#2f4f7a');
    groundPoly(c, ax, ay, base, r, ellipsePts(KC[0], KC[1], KR, KR, 28), '#2f4f7a');
    if (DETAIL) { for (let u = P0[0] + 0.2; u < P0[2]; u += 0.3) groundLine(c, ax, ay, base, r, [[u, P0[1]], [u, P0[3]]], '#1e3456', 0.7); groundLine(c, ax, ay, base, r, [[KC[0] - KR, KC[1]], [KC[0] + KR, KC[1]]], '#1e3456', 0.7); }
  } else {
    groundRect(c, ax, ay, base, P0, r, '#45ade0');
    groundRect(c, ax, ay, base, [1.5, P0[1], P0[2], P0[3]], r, '#3a9ed4');   // più fondo da una parte
    groundPoly(c, ax, ay, base, r, ellipsePts(KC[0], KC[1], KR, KR, 28), '#7fd3ef');
    if (DETAIL) {
      animSeen = true;
      const lane = (P0[3] - P0[1]) / 5;
      for (let k = 0; k < 5; k++) groundLine(c, ax, ay, base, r, [[P0[0] + 0.1, P0[1] + lane * (k + 0.5)], [P0[2] - 0.1, P0[1] + lane * (k + 0.5)]], 'rgba(30,80,140,0.55)', 0.8);   // righe sul fondo
      for (let k = 1; k < 5; k++) { const v = P0[1] + lane * k; for (let u = P0[0]; u < P0[2] - 0.01; u += 0.06) groundLine(c, ax, ay, base, r, [[u, v], [Math.min(P0[2], u + 0.06), v]], Math.round(u / 0.06) % 2 ? '#ffffff' : (k === 1 || k === 4 ? '#e0463c' : '#2f55a8'), 0.7); }
      for (let k = 0; k < 6; k++) { const u = P0[0] + 0.2 + k * 0.28 + Math.sin(animT * 1.1 + k) * 0.04, v = P0[1] + 0.12 + (k % 3) * 0.24; groundLine(c, ax, ay, base, r, [[u, v], [u + 0.1, v + 0.02]], 'rgba(255,255,255,0.5)', 0.6); }
      for (let k = 0; k < 2; k++) { const t = (animT * 0.4 + k * 0.5) % 1; groundLine(c, ax, ay, base, r, ellipsePts(KC[0], KC[1], 0.05 + 0.18 * t, 0.05 + 0.18 * t, 18), 'rgba(255,255,255,' + (0.7 * (1 - t)).toFixed(2) + ')', 0.5, true); }
      // nuotatori nelle corsie (avanti e indietro)
      const n = Math.min(10, swimmers | 0);
      for (let i = 0; i < n; i++) {
        const sp = 0.06 + 0.025 * hash(i, ax, 41), x = (animT * sp + hash(i, ay, 43) * 2) % 2, f = x < 1 ? x : 2 - x, dir = x < 1 ? 1 : -1;
        const u = P0[0] + 0.1 + f * (P0[2] - P0[0] - 0.2), v = P0[1] + lane * ((i % 5) + 0.5), p = agP(u, v, 0.2);
        const back = agP(u - dir * 0.08, v, 0.2), arm = Math.sin(animT * 6 + i * 1.7);
        aline(c, p, back, 'rgba(255,255,255,0.8)', 1, 1.1);
        c.fillStyle = PED_SKIN[i % PED_SKIN.length]; c.beginPath(); c.arc(p[0], p[1] - 0.5, 0.8, 0, Math.PI * 2); c.fill();
        c.fillStyle = ['#e0463c', '#f2c230', '#2f55a8', '#ffffff', '#2fa37a'][i % 5]; c.beginPath(); c.arc(p[0], p[1] - 0.75, 0.82, Math.PI, 0); c.fill();
        const ap = agP(u + dir * 0.04 * arm, v + 0.03 * (i % 2 ? 1 : -1), 0.2); enLn([p[0], p[1] - 0.3], [ap[0], ap[1] - 1.4 * Math.max(0, arm)], PED_SKIN[i % PED_SKIN.length], 0.5);
      }
      // bambini con i braccioli e le ciambelle nella vasca piccola
      const kids = Math.min(3, Math.ceil(n / 3));
      for (let i = 0; i < kids; i++) {
        const a = animT * 0.3 + i * 2.1, p = agP(KC[0] + Math.cos(a) * 0.15, KC[1] + Math.sin(a) * 0.15, 0.2 + Math.sin(animT * 3 + i) * 0.15);
        c.strokeStyle = ['#ff8a3a', '#e86aa8', '#f2c230'][i]; c.lineWidth = 0.9; c.beginPath(); c.ellipse(p[0], p[1], 1.6, 0.8, 0, 0, Math.PI * 2); c.stroke();
        c.fillStyle = PED_SKIN[(i + 2) % PED_SKIN.length]; c.beginPath(); c.arc(p[0], p[1] - 0.9, 0.75, 0, Math.PI * 2); c.fill();
        c.fillStyle = PED_HAIR[i % PED_HAIR.length]; c.beginPath(); c.arc(p[0], p[1] - 1.1, 0.76, Math.PI, 0); c.fill();
      }
    }
  }
  layerCut(c);
  // ringhiera: i lati che non si vedono prima dei pezzi, quelli verso lo schermo dopo (entrata a u 1.4..1.6 davanti)
  const rail = [[[0.04, 0.04], [2.96, 0.04], '-v'], [[2.96, 0.04], [2.96, 1.96], '+u'], [[0.04, 0.04], [0.04, 1.96], '-u'], [[0.04, 1.96], [1.38, 1.96], '+v'], [[1.62, 1.96], [2.96, 1.96], '+v']];
  const drawRail = ([a, b]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 0.14));
    enLn(agP(a[0], a[1], 4), agP(b[0], b[1], 4), '#2f8fd0', 0.8); if (DETAIL) enLn(agP(a[0], a[1], 2), agP(b[0], b[1], 2), '#bfc6cc', 0.4);
    for (let i = 0; i <= n; i++) { const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n; enLn(agP(u, v, 0), agP(u, v, 4.2), '#e8ecef', 0.6); }
  };
  for (const s of rail) if (!sbSeen(s[2])) drawRail(s);
  const WH = hflat('#f4f6f8', '#d5dbe2', '#c9cfd6'), CB = [0.08, 0.07, 1.48, 0.46], KI = [1.6, 0.07, 2.14, 0.4], ST = [2.64, 0.1, 2.88, 0.34];
  const word = lsWord('pool');
  const sunbed = (u, v, stack) => ({ group: [
    { box: [u - 0.04, v - 0.09, u + 0.04, v + 0.09], h: stack ? 3.6 : 1.2, col: hflat('#f4f4f0', '#d4d4cc', '#ffffff') },
    ...(stack ? [] : [{ box: [u - 0.035, v - 0.08, u + 0.035, v + 0.02], h: 0.6, z: 1.2, col: hflat('#3f8fd0', '#2f6fa8', '#5aa8e8') }]),
  ] });
  const umbrella = (u, v, col) => ({ box: [u - 0.1, v - 0.1, u + 0.1, v + 0.1], h: 11, draw() {
    const cc = R_C, a = agP(u, v, 0);
    if (!open || folded) { const t = agP(u, v, 9); enLn(a, t, '#e8e6df', 0.6); sbFill(cc, [agP(u, v, 9.6), agP(u + 0.02, v, 5), agP(u - 0.02, v, 5)], col); return; }
    const t = agP(u, v, 10); enLn(a, t, '#e8e6df', 0.6);
    const n = 8, pts = []; for (let k = 0; k < n; k++) { const q = k / n * Math.PI * 2; pts.push(agP(u + Math.cos(q) * 0.11, v + Math.sin(q) * 0.11, 8.2)); }
    for (let k = 0; k < n; k++) sbFill(cc, [agP(u, v, 10.6), pts[k], pts[(k + 1) % n]], k & 1 ? '#ffffff' : col);
  } });
  const front = [];
  if (winter) front.push(sunbed(0.4, 1.72, true), sunbed(0.62, 1.72, true));
  else for (const [i, u] of [0.3, 0.5, 0.7, 0.9, 1.1].entries()) front.push(sunbed(u, 1.74, false));
  front.push(umbrella(0.4, 1.62, '#e0463c'), umbrella(0.8, 1.62, '#2f8fd0'), umbrella(1.2, 1.62, '#f2c230'));
  drawParts2(c, ax, ay, base, r, [
    // spogliatoi con la scritta sul tetto
    { group: [
      { box: CB, h: 13, col: WH, doors: [
        { face: '+v', a: 0.34, b: 0.48, z1: 8, color: '#2f6fc4' }, { face: '+v', a: 0.7, b: 0.84, z1: 8, color: '#d9507a' },
        { face: '+v', a: 1.04, b: 1.18, z1: 8, color: '#2fa37a' },
        ...['+v', '-v'].map(face => ({ face, a: CB[0] + 0.04, b: CB[2] - 0.04, z0: 9, z1: 10.8, color: '#a9d3e6' })),
        ...['+u', '-u'].map(face => ({ face, a: CB[1] + 0.06, b: CB[3] - 0.06, z0: 9, z1: 10.8, color: '#a9d3e6' })),
        ...['+v', '-v'].map(face => ({ face, a: CB[0], b: CB[2], z0: 11.4, z1: 12.6, color: '#2f8fd0' })),
        ...['+u', '-u'].map(face => ({ face, a: CB[1], b: CB[3], z0: 11.4, z1: 12.6, color: '#2f8fd0' })),
        { face: '-v', a: 0.5, b: 0.66, z1: 8, color: '#5a5f67' }],
        after(bx, top) {
          agFlatRoof(CB, top, '#b9c1ca', '#f4f6f8');
          hSolar(0.16, 0.12, 0.78, 0.42, 13);
          if (!DETAIL) return;
          for (const a of [0.41, 0.77]) if (sbSeen('+v')) { const p = agFacePt('+v', CB, a, 9.6); R_C.fillStyle = '#ffffff'; R_C.beginPath(); R_C.arc(p[0], p[1] - 0.2, 0.5, 0, Math.PI * 2); R_C.fill(); }
        } },
      { box: [0.86, 0.24, 1.42, 0.28], z: 13, h: 4.4, col: hflat('#2f8fd0', '#2470b0', '#3aa0e0'), after() {
        for (const f of ['+v', '-v']) lsLetters(f, [0.86, 0.24, 1.42, 0.28], 0.89, 1.39, 15.2, 2.6, word, '#ffffff');
      } },
    ] },
    // chiosco dei gelati con la tenda
    { box: KI, h: 10, col: hflat('#f6e3a0', '#d9c27a', '#e8e6df'), doors: [
      { face: '+v', a: 1.68, b: 2.06, z0: 3.2, z1: 7, color: '#3a2a22', paint(c2, P, q) { sbFill(c2, q, '#3a2a22'); if (!DETAIL) return; for (let k = 0; k < 5; k++) { const p = P(0.12 + k * 0.19, 0.25); c2.fillStyle = ['#ff8fd0', '#f4f1e6', '#a0522d', '#9ce05a', '#ffd84a'][k]; c2.beginPath(); c2.arc(p[0], p[1] - 0.4, 0.55, 0, Math.PI * 2); c2.fill(); } } },
      { face: '+u', a: 0.12, b: 0.24, z1: 7.5, color: '#5a5f67' }, ...agWins('-u', [0.22], 3, 7, 0.1, '#a9d3e6'), ...agWins('-v', [1.8, 1.96], 3, 7, 0.1, '#a9d3e6')],
      after(bx, top) { agFlatRoof(KI, top, '#c9c2b0', '#f4efe4'); } },
    sbAwning(1.62, 2.12, 0.4, 8.6, ['#e0463c', '#ffffff'], 0.12),
    // tavolini del chiosco
    ...[[1.7, 0.6], [2.0, 0.6]].map(([u, v]) => ({ group: [
      { box: [u - 0.05, v - 0.05, u + 0.05, v + 0.05], h: 3, cyl: true, col: { l: '#f4f4f0', r: '#d4d4cc', t: '#ffffff' } },
      ...(open && !folded ? [{ box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h: 9, z: 3, draw() { const a = agP(u, v, 3), t = agP(u, v, 9); enLn(a, t, '#e8e6df', 0.5); const pts = []; for (let k = 0; k < 8; k++) { const q = k / 8 * Math.PI * 2; pts.push(agP(u + Math.cos(q) * 0.09, v + Math.sin(q) * 0.09, 8)); } for (let k = 0; k < 8; k++) sbFill(R_C, [agP(u, v, 9.8), pts[k], pts[(k + 1) % 8]], k & 1 ? '#ffffff' : '#2fa37a'); } }] : []),
    ] })),
    // scivolo a chiocciola: torre con la scaletta e il tubo che scende nella vasca dei bambini
    { group: [
      ...[[ST[0], ST[1]], [ST[2], ST[1]], [ST[0], ST[3]], [ST[2], ST[3]]].map(([u, v]) => ({ box: [u - 0.015, v - 0.015, u + 0.015, v + 0.015], h: 19, col: hflat('#e8ecef', '#c8cdd2', '#f4f6f8') })),
      { box: ST, h: 1.2, z: 19, col: hflat('#2f8fd0', '#2470b0', '#3aa0e0'), after(bx, top) {
        if (!DETAIL) return;
        for (const f of ['+u', '-u', '+v', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, ST); enLn(agFacePt(f, ST, a, 23), agFacePt(f, ST, b, 23), '#e8ecef', 0.5); }
        for (let z = 2; z < 19; z += 2.4) enLn(agP(ST[0] + 0.02, ST[3] + 0.02, z), agP(ST[0] + 0.12, ST[3] + 0.02, z + 1), '#9aa1a9', 0.4);   // scalini
      } },
    ] },
    { box: [2.22, 0.36, 2.9, 0.86], h: 20, draw() {   // parte da v 0.36: la torre (pali fino a 0.355) gli sta tutta dietro o tutta davanti
      const cc = R_C, pts = [], N = 26, cu = 2.6, cv = 0.56;
      for (let k = 0; k <= N; k++) { const s = k / N, a = -Math.PI / 2 + s * Math.PI * 1.25, rad = 0.2 + s * 0.04; pts.push(agP(cu + Math.cos(a) * rad, cv + Math.sin(a) * rad * 0.9 + s * 0.12, 19.5 - s * 18.6)); }
      const path = () => { cc.beginPath(); pts.forEach((p, i) => i ? cc.lineTo(p[0], p[1]) : cc.moveTo(p[0], p[1])); };
      cc.lineCap = 'round'; cc.lineJoin = 'round';
      cc.strokeStyle = '#b8860b'; cc.lineWidth = 3.2; path(); cc.stroke();
      cc.strokeStyle = '#f2c230'; cc.lineWidth = 2.4; path(); cc.stroke();
      if (DETAIL) { cc.strokeStyle = 'rgba(255,255,255,0.6)'; cc.lineWidth = 0.6; cc.beginPath(); pts.forEach((p, i) => i ? cc.lineTo(p[0], p[1] - 0.8) : cc.moveTo(p[0], p[1] - 0.8)); cc.stroke(); }
      for (let k = 2; k < N; k += 5) { const p = pts[k]; enLn([p[0], p[1] + 1], agP(cu + (p[0] - agP(cu, cv, 0)[0]) / 50, cv, 0), '#c8cdd2', 0.4); }
      cc.lineCap = 'butt'; cc.lineJoin = 'miter';
    } },
    // fungo che spruzza nella vasca dei bambini
    { box: [KC[0] - 0.05, KC[1] - 0.05, KC[0] + 0.05, KC[1] + 0.05], h: 8, draw() {
      const cc = R_C, a = agP(KC[0], KC[1], 0), t = agP(KC[0], KC[1], 6);
      enLn(a, t, '#f4f4f0', 1.2);
      cc.fillStyle = '#e0463c'; cc.beginPath(); cc.ellipse(t[0], t[1], 3, 1.5, 0, Math.PI, 0); cc.lineTo(t[0] + 3, t[1] + 0.3); cc.lineTo(t[0] - 3, t[1] + 0.3); cc.closePath(); cc.fill();
      if (!DETAIL) return;
      for (const [dx, dy] of [[-1.4, -0.6], [0.6, -1], [1.6, -0.3]]) { cc.fillStyle = '#ffffff'; cc.beginPath(); cc.arc(t[0] + dx, t[1] + dy, 0.35, 0, Math.PI * 2); cc.fill(); }
      if (open) { animSeen = true; for (let k = 0; k < 10; k++) { const ph = (animT * 1.2 + k * 0.1) % 1, x = t[0] + (k % 2 ? 1 : -1) * (2.6 + ph * 1.2), y = t[1] + 0.5 + ph * 5; cc.fillStyle = 'rgba(220,240,255,' + (0.9 - ph * 0.6).toFixed(2) + ')'; cc.fillRect(x - 0.3, y - 0.3, 0.6, 0.6); } }
    } },
    // bagnino sulla sedia alta
    { box: [1.12, 1.52, 1.24, 1.6], h: 12, draw() {
      const cc = R_C;
      for (const [u, v] of [[1.13, 1.53], [1.23, 1.53], [1.13, 1.59], [1.23, 1.59]]) enLn(agP(u, v, 0), agP((u + 1.18) / 2, (v + 1.56) / 2, 7), '#f4f4f0', 0.6);
      sbFill(cc, [agP(1.14, 1.53, 7), agP(1.22, 1.53, 7), agP(1.22, 1.59, 7), agP(1.14, 1.59, 7)], '#e0463c');
      if (open) { const s = agP(1.18, 1.56, 7); cc.fillStyle = '#e0463c'; cc.fillRect(s[0] - 0.8, s[1] - 2.6, 1.6, 2.2); cc.fillStyle = '#e0ac85'; cc.beginPath(); cc.arc(s[0], s[1] - 3.2, 0.7, 0, Math.PI * 2); cc.fill(); }
      const t = agP(1.18, 1.56, 12); enLn(agP(1.18, 1.56, 7), t, '#e8e6df', 0.4);
      if (open) { sbFill(cc, [[t[0] - 2.6, t[1] + 1.2], [t[0] + 2.6, t[1] + 1.2], [t[0], t[1] - 0.6]], '#e0463c'); sbFill(cc, [[t[0] - 0.9, t[1] + 1.2], [t[0] + 0.9, t[1] + 1.2], [t[0], t[1] - 0.6]], '#ffffff'); }
    } },
    ...front,
    // cassa all'entrata con l'insegna
    { group: [
      { box: [1.66, 1.66, 1.92, 1.92], h: 9, col: WH, doors: [
        { face: '+v', a: 1.7, b: 1.88, z0: 3.2, z1: 6.8, color: '#a9d3e6' }, { face: '-u', a: 1.7, b: 1.86, z0: 3.2, z1: 6.8, color: '#a9d3e6' },
        { face: '+u', a: 1.72, b: 1.84, z1: 7, color: '#2f6fc4' }, ...agWins('-v', [1.79], 3.2, 6.8, 0.12, '#a9d3e6'),
        ...['+v', '-v'].map(face => ({ face, a: 1.66, b: 1.92, z0: 7.6, z1: 9, color: '#2f8fd0' })), ...['+u', '-u'].map(face => ({ face, a: 1.66, b: 1.92, z0: 7.6, z1: 9, color: '#2f8fd0' }))],
        after(bx, top) { agFlatRoof([1.66, 1.66, 1.92, 1.92], top, '#b9c1ca', '#f4f6f8'); } },
      { box: [1.68, 1.78, 1.9, 1.8], z: 9, h: 3.4, col: hflat('#ffffff', '#e8ecef', '#2f8fd0'), after() {
        if (!DETAIL) return;
        for (const f of ['+v', '-v']) if (sbSeen(f)) {   // onda azzurra sull'insegna
          const B = [1.68, 1.78, 1.9, 1.8], pts = []; for (let k = 0; k <= 8; k++) pts.push(agFacePt(f, B, 1.71 + k * 0.02, 10.6 + Math.sin(k * 1.2) * 0.6));
          R_C.strokeStyle = '#2f8fd0'; R_C.lineWidth = 0.7; R_C.beginPath(); pts.forEach((p, i) => i ? R_C.lineTo(p[0], p[1]) : R_C.moveTo(p[0], p[1])); R_C.stroke();
        }
      } },
    ] },
    { box: [1.4, 1.9, 1.44, 1.93], h: 4, col: hflat('#9aa1a9', '#7d838a', '#b4bac2') }, { box: [1.56, 1.9, 1.6, 1.93], h: 4, col: hflat('#9aa1a9', '#7d838a', '#b4bac2') },   // tornelli
    parkLamp(0.08, 1.5), agPlanter(1.3, 1.88),
  ]);
  for (const s of rail) if (sbSeen(s[2])) drawRail(s);
}
