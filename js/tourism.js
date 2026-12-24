// ---------- Turismo: hotel e museo (0.36.0, 15/12, dalla lista "aggiungi tutto") ----------
// L'hotel si riempie di turisti secondo quanto è bella la zona intorno (attrattiva: museo, parchi, campetto, università,
// cantina, municipio, il mare vicino) e secondo come si arriva in città (aeroporto, stazione). Ogni ospite paga la
// camera e spende in città: soldi ogni `every` secondi (voce "Turismo" nella finestra Produzione).
// Il museo è la grande attrazione: porta turisti agli hotel vicini e rende più felici le case intorno (cultura).

const TOURISM = {
  hotel: { rooms: 40, radius: 22, price: 2, every: 20 },   // ogni `every` s ogni ospite paga `price` €
  need: 50,                                                 // attrattiva per riempire l'hotel
  attract: { stadium: 20, stadiumPro: 30, cinema: 4, theatre: 14, pool: 5, library: 2, museum: 30, bigPark: 14, park: 6, garden: 2, pitch: 3, university: 10, townHall: 5, winery: 8, cemetery: 0 },
  sea: { radius: 6, tiles: 25, add: 12 },                   // il mare vicino (spiaggia, porto): +12
  arrive: { airport: 1.5, trainStation: 1.2 },              // come si arriva in città: moltiplica i turisti
  museum: { radius: 16, happy: 4, minPop: 600 },            // cultura: +4 alle case vicine; da 600 abitanti la gente lo vuole (-2 senza)
};

// attrattiva della zona intorno a un hotel (b può essere anche un hotel finto per l'anteprima: { kind, ax, ay, rot })
function hotelAttraction(b) {
  const R = TOURISM.hotel.radius, list = [];
  let att = 0;
  for (const o of game.buildings.values()) {
    const a = o.kind === 'amusePark' ? (typeof apAttract === 'function' ? apAttract(o) : 0) : TOURISM.attract[o.kind];   // parco divertimenti: secondo le giostre (amuse.js)
    if (!a || o.build || o === b) continue;
    if ((o.kind === 'museum' || LEISURE_KINDS.includes(o.kind)) && !(o.workers > 0)) continue;   // il museo (o il cinema, il teatro...) chiuso non attira
    if (distHome(o, b) > R) continue;
    att += a; list.push(o);
  }
  const S = TOURISM.sea, sea = typeof seaNear === 'function' ? seaNear(b, S.radius) : 0;
  if (sea >= S.tiles) att += S.add;
  return { att: att * pollTourism(b), list, sea: sea >= S.tiles };   // l'aria inquinata tiene lontani i turisti (pollution.js)
}
function tourismArrive() {
  let m = 1;
  for (const [k, f] of Object.entries(TOURISM.arrive)) if ([...game.buildings.values()].some(o => o.kind === k && !o.build && (o.workers || 0) > 0)) m = Math.max(m, f);
  return m * tourismWxMul() * lawFx('tourists') * (typeof rsTourMul === 'function' ? rsTourMul() : 1);   // radiotelescopio (research.js)   // promozione turistica (laws.js)   // più turisti d'estate, meno con la pioggia (weather.js)
}
// ospiti dell'hotel adesso: camere x riempimento x personale
function hotelGuests(b, arrive) {
  const A = hotelAttraction(b);
  b.att = A.att; b.attSea = A.sea;
  const fill = Math.min(1, A.att / TOURISM.need * arrive * (typeof taxiHotelMul === 'function' ? taxiHotelMul(b) : 1));   // serviti dai taxi: più ospiti (taxi.js)
  return Math.round(TOURISM.hotel.rooms * fill * Math.min(1, staffOf(b)));
}
function tourismTick(dt) {
  const T = game.tourism || (game.tourism = { t: 0, guests: 0, earned: 0 });
  T.t += dt;
  if (T.t < TOURISM.hotel.every) return;
  T.t = 0;
  const arrive = tourismArrive();
  let guests = 0, money = 0;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'hotel' || b.build) continue;
    b.guests = hotelGuests(b, arrive);
    const m = b.guests * TOURISM.hotel.price * taxRate() / TAX_RATE;   // con le tasse più alte incassi di più
    b.earned = (b.earned || 0) + m;
    guests += b.guests; money += m;
  }
  T.guests = guests;
  if (money > 0) { game.money += Math.round(money); T.earned += Math.round(money); noteMoney('tourism', Math.round(money)); updateHud(); }
}
// felicità: cultura (museo vicino con personale)
function museumHappy(h, ctx) {
  const M = TOURISM.museum;
  if ((ctx.museums || []).some(m => distHome(m, h) <= M.radius)) return M.happy;
  return 0;
}

// ---- pannello ----
function hotelSection(box, b) {
  box.appendChild(liveText('div', 'pnote', () => TR('Ospiti: {n} su {m} camere', { n: b.guests || 0, m: TOURISM.hotel.rooms })));
  box.appendChild(liveText('div', 'pnote', () => TR('Attrattiva della zona: {a} (piena con {n})', { a: b.att != null ? b.att : hotelAttraction(b).att, n: TOURISM.need })));
  box.appendChild(liveText('div', 'pnote', () => TR('Incassato: {m}', { m: money(Math.round(b.earned || 0)) })));
  const A = hotelAttraction(b), names = A.list.map(o => buildingLabel(o));
  box.appendChild(el('div', 'pnote', names.length ? TR('Attrazioni vicine: {list}', { list: names.slice(0, 6).join(', ') + (names.length > 6 ? '…' : '') })
    : TR('Nessuna attrazione entro {r} tile: costruisci un museo, un parco o un campetto qui vicino.', { r: TOURISM.hotel.radius })));
  if (A.sea) box.appendChild(el('div', 'pnote', TR('Il mare è vicino: i turisti ci vengono più volentieri.')));
  const ar = tourismArrive();
  box.appendChild(el('div', 'pnote', ar > 1 ? TR('Con l\'aeroporto o la stazione arrivano più turisti (x{f}).', { f: ar }) : TR('Un aeroporto o una stazione dei treni portano più turisti.')));
}
function museumSection(box, b) {
  const M = TOURISM.museum;
  const n = () => [...game.buildings.values()].filter(h => isHome(h) && distHome(b, h) <= M.radius).length;
  box.appendChild(liveText('div', 'pnote', () => TR('Cultura: rende più felici le {n} case entro {r} tile (+{h}).', { n: n(), r: M.radius, h: M.happy })));
  box.appendChild(el('div', 'pnote', TR('Attira i turisti negli hotel entro {r} tile.', { r: TOURISM.hotel.radius })));
}

// ============ Hotel 2x2 ============
// torre color crema con i balconi, insegna con le stelle sul tetto, atrio di vetro con la pensilina e le bandiere,
// piscina con i lettini e gli ombrelloni sul lato, palme, taxi davanti
function drawHotel(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#cfc9bc');
  groundRect(c, ax, ay, base, [1.34, 0.1, 1.94, 1.3], r, '#e2d3b0');   // bordo della piscina
  groundRect(c, ax, ay, base, [1.44, 0.2, 1.84, 1.12], r, '#4fb7e0');  // acqua
  if (DETAIL) {
    animSeen = true;
    for (let k = 0; k < 4; k++) { const v = 0.32 + k * 0.22 + Math.sin(animT * 1.3 + k) * 0.03; groundLine(c, ax, ay, base, r, [[1.5, v], [1.78, v + 0.04]], 'rgba(255,255,255,0.55)', 0.6); }
    for (const v of [0.2, 1.12]) groundLine(c, ax, ay, base, r, [[1.44, v], [1.84, v]], '#2f8fb8', 0.6);
  }
  const CREAM = hflat('#f1e7d3', '#cdbf9f', '#e8ddc6'), T = [0.15, 0.15, 1.25, 1.1], H = 76, FL = 8;
  const winsOn = (face, list) => { const out = []; for (let z = 18; z < H - 4; z += FL) out.push(...agWins(face, list, z, z + 4.6, 0.1, '#8fc3dc')); return out; };
  const sunbed = (u, v) => ({ group: [
    { box: [u - 0.04, v - 0.09, u + 0.04, v + 0.09], h: 1.2, col: hflat('#f4f4f0', '#d4d4cc', '#ffffff') },
    { box: [u - 0.035, v - 0.08, u + 0.035, v + 0.02], h: 0.6, z: 1.2, col: hflat('#3f8fd0', '#2f6fa8', '#5aa8e8') },
  ] });
  const umbrella = (u, v, col) => ({ box: [u - 0.12, v - 0.12, u + 0.12, v + 0.12], h: 11, draw() {
    const cc = R_C, a = agP(u, v, 0), t = agP(u, v, 10);
    enLn(a, t, '#e8e6df', 0.6);
    const n = 8, pts = []; for (let k = 0; k < n; k++) { const q = k / n * Math.PI * 2; pts.push(agP(u + Math.cos(q) * 0.12, v + Math.sin(q) * 0.12, 8.4)); }
    for (let k = 0; k < n; k++) sbFill(cc, [agP(u, v, 11), pts[k], pts[(k + 1) % n]], k & 1 ? '#ffffff' : col);
  } });
  drawParts2(c, ax, ay, base, r, [
    // torre
    { box: T, h: H, col: CREAM, doors: [
      ...winsOn('+v', [0.25, 0.45, 0.65, 0.85, 1.05]), ...winsOn('-v', [0.25, 0.45, 0.65, 0.85, 1.05]),
      ...winsOn('+u', [0.25, 0.47, 0.69, 0.9]), ...winsOn('-u', [0.25, 0.47, 0.69, 0.9]),
      ...['+v', '-v'].map(face => ({ face, a: T[0], b: T[2], z0: 14, z1: 15.2, color: '#b89a6a' })),
      ...['+u', '-u'].map(face => ({ face, a: T[1], b: T[3], z0: 14, z1: 15.2, color: '#b89a6a' }))],
      after(bx, top) {
        agFlatRoof(T, top, '#b9b4a8', '#f4efe4');
        if (!DETAIL) return;
        for (const f of ['+v', '+u', '-v', '-u']) if (sbSeen(f)) {   // ringhiere dei balconi sotto le finestre
          const [a, b] = agFaceSpan(f, T);
          for (let z = 18; z < H - 4; z += FL) aline(R_C, agFacePt(f, T, a + 0.04, z - 0.4), agFacePt(f, T, b - 0.04, z - 0.4), '#7d6a4a', 1, 0.7);
        }
      } },
    // insegna sul tetto con le stelle
    { box: [0.4, 0.58, 1.0, 0.64], z: H, h: 8, col: hflat('#2a3f6a', '#1f3052', '#3a5488'), after() {
      if (!DETAIL) return;
      for (const f of ['+v', '-v']) if (sbSeen(f)) {
        const B = [0.4, 0.58, 1.0, 0.64];
        for (let k = 0; k < 5; k++) {
          const p = agFacePt(f, B, 0.48 + k * 0.11, H + 4), R = 1.7;
          R_C.fillStyle = '#f2c230'; R_C.beginPath();
          for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + i * Math.PI / 5, rr = i & 1 ? R * 0.45 : R; i ? R_C.lineTo(p[0] + Math.cos(q) * rr, p[1] + Math.sin(q) * rr) : R_C.moveTo(p[0] + Math.cos(q) * rr, p[1] + Math.sin(q) * rr); }
          R_C.closePath(); R_C.fill();
        }
      }
    } },
    // atrio di vetro (basso, davanti alla torre)
    { box: [0.12, 1.1, 1.28, 1.62], h: 13, col: hflat('#8fc3dc', '#6a9fba', '#e8e2d2'), doors: [
      { face: '+v', a: 0.55, b: 0.85, z1: 8, color: '#2e4650' },
      ...['+v', '-v'].map(face => ({ face, a: 0.12, b: 1.28, z0: 10, z1: 13, color: '#f1e7d3' })),
      ...['+u', '-u'].map(face => ({ face, a: 1.1, b: 1.62, z0: 10, z1: 13, color: '#f1e7d3' }))],
      after(bx, top) {
        agFlatRoof([0.12, 1.1, 1.28, 1.62], top, '#c9c2b0', '#f4efe4');
        if (!DETAIL) return;
        for (const f of ['+v', '+u', '-u']) if (sbSeen(f)) { const B = [0.12, 1.1, 1.28, 1.62], [a, b] = agFaceSpan(f, B); for (let k = 1; k < 7; k++) { const t = a + (b - a) * k / 7; aline(R_C, agFacePt(f, B, t, 0.3), agFacePt(f, B, t, 10), '#e8eef2', 1, 0.7); } }
      } },
    // pensilina dell'entrata su due pilastri
    { group: [
      { box: [0.52, 1.84, 0.56, 1.88], h: 10, col: hflat('#d4af37', '#a98a2a', '#e6c95a') },
      { box: [0.84, 1.84, 0.88, 1.88], h: 10, col: hflat('#d4af37', '#a98a2a', '#e6c95a') },
      { box: [0.48, 1.62, 0.92, 1.92], h: 1.2, z: 10, col: hflat('#2a3f6a', '#1f3052', '#f4efe4') },
    ] },
    pbFlag(0.22, 1.82, 16, ['#2a3f6a', '#f2c230']), pbFlag(1.18, 1.82, 16, ['#2a3f6a', '#f2c230']),
    // piscina: lettini e ombrelloni
    sunbed(1.4, 0.3), sunbed(1.4, 0.6), sunbed(1.4, 0.9),
    umbrella(1.4, 0.45, '#e0463c'), umbrella(1.4, 0.75, '#3f8fd0'),
    agPlanter(1.24, 1.86), agPlanter(0.1, 1.86), agPlanter(1.88, 1.4),
    // taxi giallo davanti
    agVehicle('car', 1.35, 1.82, false, '#f2c230'),
    agLamp(0.06, 1.94), agLamp(1.94, 0.06),
  ]);
}

// ============ Museo 2x2 ============
// tempio neoclassico color pietra: gradini, sei colonne, frontone col medaglione, cella col tetto, stendardi rossi
// e blu tra le colonne, piazza lastricata con le aiuole, statua, panchine e lampioni
function drawMuseum(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#d8d0bf');
  if (DETAIL) for (let k = 1; k < 8; k++) groundLine(c, ax, ay, base, r, [[0.05, 1.5 + k * 0.06], [1.95, 1.5 + k * 0.06]], 'rgba(150,140,120,0.35)', 0.5);
  flowerBed(c, ax, ay, base, r, 0.3, 1.78, 0.13, 3);
  flowerBed(c, ax, ay, base, r, 1.7, 1.78, 0.13, 5);
  const STONE = hflat('#e6dfcc', '#c4bba4', '#efe9da'), WHITE = hflat('#f4f1e8', '#d6d1c4', '#ffffff');
  const C = [0.3, 0.3, 1.7, 1.18];
  const banner = (u, col) => ({ box: [u - 0.04, 1.4, u + 0.04, 1.41], z: 6, h: 10, draw() {
    if (!sbSeen('+v')) return;
    const q = (a, z) => agP(a, 1.41, z);
    sbFill(R_C, [q(u - 0.035, 15), q(u + 0.035, 15), q(u + 0.035, 8), q(u, 6.8), q(u - 0.035, 8)], col);
    if (DETAIL) { const p = q(u, 11.5); R_C.fillStyle = '#f2c230'; R_C.beginPath(); R_C.arc(p[0], p[1], 0.9, 0, Math.PI * 2); R_C.fill(); }
  } });
  drawParts2(c, ax, ay, base, r, [
    // cella con il tetto a due falde (frontone dietro)
    { box: C, h: 22, col: STONE, roof: { rh: 8, back: '#9aa1a9', roof: '#b9bfc5', gable: '#efe9da', cross: true }, doors: [
      ...agWins('+u', [0.45, 0.75], 8, 16, 0.12, '#6b7680'), ...agWins('-u', [0.45, 0.75], 8, 16, 0.12, '#6b7680'),
      ...agWins('-v', [0.6, 0.9, 1.2], 8, 16, 0.12, '#6b7680'),
      { face: '+v', a: 0.86, b: 1.14, z1: 12, color: '#5a3a22' },
      ...['+u', '-u'].map(face => ({ face, a: C[1], b: C[3], z0: 19, z1: 20.4, color: '#cfc6b0' })), { face: '-v', a: C[0], b: C[2], z0: 19, z1: 20.4, color: '#cfc6b0' }] },
    // gradini, colonne, trabeazione e frontone
    { group: [
      { box: [0.22, 1.18, 1.78, 1.56], h: 1.2, col: WHITE },
      { box: [0.26, 1.18, 1.74, 1.5], h: 1.2, z: 1.2, col: WHITE },
      ...[0.34, 0.6, 0.86, 1.08, 1.34, 1.6].map(u => ({ box: [u, 1.3, u + 0.07, 1.37], h: 17.6, z: 2.4, cyl: true, col: WHITE })),
      { box: [0.28, 1.18, 1.72, 1.42], h: 2, z: 20, col: STONE, roof: { rh: 8, back: '#9aa1a9', roof: '#b9bfc5', gable: '#efe9da', cross: true }, after() {
        if (!DETAIL || !sbSeen('+v')) return;
        for (let k = 0; k < 10; k++) svRect('+v', [0.28, 1.18, 1.72, 1.42], 0.7 + k * 0.065, 0.74 + k * 0.065, 20.8, 22.2, '#a89c7e');   // scritta incisa
        const p = agP(1.0, 1.42, 25); R_C.fillStyle = '#d4af37'; R_C.beginPath(); R_C.arc(p[0], p[1], 1.6, 0, Math.PI * 2); R_C.fill();
        R_C.fillStyle = '#3f6a8a'; R_C.beginPath(); R_C.arc(p[0], p[1], 1, 0, Math.PI * 2); R_C.fill();
      } },
    ] },
    banner(0.47, '#b8362e'), banner(1.47, '#2f55a8'),
    statue(c, ax, ay, 1.0, 1.78),
    bench(0.6, 1.9, true), bench(1.4, 1.9, true),
    parkLamp(0.12, 1.55), parkLamp(1.88, 1.55),
    hedge(0.1, 0.1, 1.9, 0.2, 3),
  ]);
}
