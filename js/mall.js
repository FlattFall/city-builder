// ---------- Centro commerciale (6x4) e stadio (6x6) (0.41.0, 18/12, l'utente: "strutture più grandi e di differenti
// grandezze") ----------
// Centro commerciale: è un negozio (SHOPS.mall, config.js) che vende tutto quello che vendono supermercato, negozio di
// abbigliamento e mercato dell'arredamento (shopSells); le merci arrivano con i furgoni come negli altri negozi (in tutti i
// DEST_KINDS dove c'è uno di quei negozi). Conta come spesa e come "altri negozi" per la felicità (city.js).
// Stadio: ogni STADIUM.every secondi di gioco (con giorno e notte solo tra le 14 e le 23) c'è una partita lunga
// STADIUM.dur: vengono tifosi da tutta la città (abitanti x LEISURE.stadium.visit x personale x prezzo, al massimo `cap`),
// si incassano i biglietti (prezzo regolabile come cinema e teatro: leisurePriceUI) e partono le auto verso lo stadio
// (traffico). Le case entro il raggio sono più contente (leisureHappy, 'stadium'). Durante la partita sugli spalti c'è la
// gente e in campo i giocatori; di notte i fari sono accesi.

const STADIUM = { every: 360, dur: 90, open: [14, 23], cars: 24 };
// stadio professionale 10x8 (arena.js, 0.42.0): partite più lunghe, più spesso e anche la sera tardi, più auto, i gol
// durante la partita (goals: quanti al massimo) e i diritti TV a ogni partita
const STADIUM_PRO = { every: 300, dur: 120, open: [14, 23.5], cars: 40, tv: 1800, goals: 6 };

const isStadium = b => !!b && (b.kind === 'stadium' || b.kind === 'stadiumPro');
const stadiumCfg = b => b.kind === 'stadiumPro' ? STADIUM_PRO : STADIUM;
function stadiumTick(dt) {
  for (const b of game.buildings.values()) {
    if (!isStadium(b) || b.build) continue;
    const S = stadiumCfg(b);
    if (b.match > 0) {
      b.match = Math.max(0, b.match - dt);
      // stadio professionale: i gol arrivano durante la partita (goalPlan = [secondi che mancano, squadra], dal primo)
      if (b.goalPlan) while (b.goalPlan.length && b.match <= b.goalPlan[0][0]) { const side = b.goalPlan.shift()[1]; b.score[side]++; b._goalAt = animT; b._goalSide = side; }
      if (!b.match) { b.fans = 0; b.goalPlan = null; }
      continue;
    }
    b.next = (b.next == null ? S.every * 0.5 : b.next) - dt;
    if (b.next > 0 || !(b.workers > 0)) continue;
    if (typeof dayNightOn === 'function' && dayNightOn()) { const h = dayHour(); if (h < S.open[0] || h >= S.open[1]) continue; }
    b.next = S.every;
    startMatch(b);
  }
}
function startMatch(b) {
  const L = LEISURE[b.kind], S = stadiumCfg(b), pro = b.kind === 'stadiumPro';
  const fans = Math.min(L.cap, Math.round((game.population || 0) * L.visit * Math.min(1, staffOf(b)) * leisureDemandMul(b)));
  b.match = S.dur; b.fans = fans; b.matches = (b.matches || 0) + 1;
  const goals = [Math.floor(Math.random() * 4), Math.floor(Math.random() * 3)];
  if (pro) {   // si parte da 0 a 0, i gol a caso durante la partita (si vedono sui maxischermi)
    b.score = [0, 0]; b.goalPlan = [];
    for (const side of [0, 1]) for (let k = 0; k < goals[side]; k++) b.goalPlan.push([S.dur * (0.05 + Math.random() * 0.9), side]);
    b.goalPlan.sort((x, y) => y[0] - x[0]);
  } else b.score = goals;
  const m = Math.round(fans * leisurePrice(b) * taxRate() / TAX_RATE);
  if (m > 0) { game.money += m; b.earned = (b.earned || 0) + m; noteMoney('leisure', m); }
  let tv = 0;   // diritti TV (stadio professionale): a ogni partita, anche con pochi tifosi
  if (pro) { tv = Math.round(S.tv * Math.min(1, staffOf(b))); if (tv > 0) { game.money += tv; b.tv = (b.tv || 0) + tv; noteMoney('tv', tv); } }
  if (m > 0 || tv > 0) updateHud();
  if (fans > 0 || tv > 0) toast(pro ? TR('Partita allo stadio professionale: {n} tifosi, biglietti {m}, diritti TV {t}.', { n: fans, m: money(m), t: money(tv) })
    : TR('Partita allo stadio: {n} tifosi, biglietti {m}.', { n: fans, m: money(m) }), 4000, 'ok');
  // auto dei tifosi verso lo stadio (tornano a casa da sole, come gli altri viaggi)
  const homes = [...game.buildings.values()].filter(h => isHome(h) && h.residents > 0 && !h.build);
  const n = Math.min(S.cars, Math.ceil(fans / 30));
  for (let i = 0; i < n && homes.length; i++) { const h = homes[Math.floor(Math.random() * homes.length)]; if (typeof spawnCommute === 'function') spawnCommute(h, b, h, false, 2); }
}
function stadiumSection(box, b) {
  const L = LEISURE[b.kind], S = stadiumCfg(b), pro = b.kind === 'stadiumPro';
  box.appendChild(liveText('div', 'pnote', () => b.match > 0 ? TR('Partita in corso: {n} tifosi, {a} a {c}.', { n: b.fans || 0, a: (b.score || [0, 0])[0], c: (b.score || [0, 0])[1] })
    : TR('Prossima partita tra circa {s} s.', { s: Math.max(0, Math.round(b.next == null ? S.every * 0.5 : b.next)) })));
  box.appendChild(liveText('div', 'pnote', () => TR('Partite giocate: {n} · Biglietti incassati: {m}', { n: b.matches || 0, m: money(Math.round(b.earned || 0)) })));
  if (pro) box.appendChild(liveText('div', 'pnote', () => TR('Diritti TV incassati: {m}', { m: money(Math.round(b.tv || 0)) })));
  leisurePriceUI(box, b);
  box.appendChild(el('div', 'pnote', pro
    ? TR('Vengono tifosi da tutta la città, fino a {c}. Ogni partita porta anche i diritti TV ({t}) e i gol si vedono in diretta sui maxischermi. Le case entro {r} tile sono più contente (+{h}).', { c: L.cap, t: money(S.tv), r: L.radius, h: leisureHappyNow(b) })
    : TR('Vengono tifosi da tutta la città: più abitanti, più biglietti. Le case entro {r} tile sono più contente (+{h}). Con giorno e notte si gioca il pomeriggio e la sera.', { r: L.radius, h: leisureHappyNow(b) })));
}

// ============ Centro commerciale 6x4 ============
function drawMall(c, ax, ay, base, r) { withRotRect(6, 4, () => drawMall64(c, ax, ay, base, r)); }
function drawMall64(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const WALL = hflat('#eceae4', '#c9c6be', '#b5b2aa'), BAND = '#d9562b', TEAL = '#1f8f8a', GLASS = { l: '#8fc2dc', r: '#6fa3c0', t: '#5f8fae' };
  const B = [0.25, 0.25, 5.75, 2.3], H = 22, word = lsWord('mall');
  groundRect(c, ax, ay, base, [0.03, 0.03, 5.97, 3.97], r, '#7d8187');
  groundRect(c, ax, ay, base, [0.1, 2.3, 5.9, 2.68], r, '#d8d3c6');   // marciapiede davanti
  for (const u of [1.5, 4.5]) groundRect(c, ax, ay, base, [u - 0.18, 2.68, u + 0.18, 3.97], r, '#cfcabe');   // passaggi pedonali verso la strada
  for (const [u0, u1] of [[0.15, 1.3], [1.7, 4.3], [4.7, 5.85]]) groundRect(c, ax, ay, base, [u0, 3.27, u1, 3.37], r, '#7fae5a');   // aiuole in mezzo
  if (DETAIL) {
    const L = (pts, col, w) => groundLine(c, ax, ay, base, r, pts, col, w);
    for (const [u0, u1] of [[0.15, 1.3], [1.7, 4.3], [4.7, 5.85]]) for (let u = u0; u <= u1 + 0.001; u += (u1 - u0) / Math.round((u1 - u0) / 0.24)) { L([[u, 2.78], [u, 3.24]], 'rgba(255,255,255,0.75)', 0.45); L([[u, 3.4], [u, 3.86]], 'rgba(255,255,255,0.75)', 0.45); }
    for (const u of [1.5, 4.5]) for (let v = 2.75; v < 3.95; v += 0.08) L([[u - 0.15, v], [u + 0.15, v]], 'rgba(255,255,255,0.8)', 0.6);
    L([[0.1, 0.12], [5.9, 0.12]], 'rgba(245,200,60,0.8)', 0.6);
  }
  const cars = [];
  for (const [u0, u1] of [[0.15, 1.3], [1.7, 4.3], [4.7, 5.85]]) { const n = Math.round((u1 - u0) / 0.24); for (let k = 0; k < n; k++) { const u = u0 + (u1 - u0) * (k + 0.5) / n; cars.push(agVehicle('car', u, 3.02, true, null, 0.13), agVehicle('car', u, 3.62, true, null, 0.13)); } }
  const atrium = u => [   // atrio e pensilina sono pezzi separati: girato, l'atrio deve coprire la pensilina che gli sta dietro
    { box: [u - 0.38, 2.3, u + 0.38, 2.62], h: 28, col: GLASS, doors: [
      { face: '+v', a: u - 0.16, b: u + 0.16, z1: 8, color: '#2f3a40', paint(c2, P, q) { sbFill(c2, q, '#2f3a40'); sbFill(c2, [P(0.06, 0), P(0.94, 0), P(0.94, 0.92), P(0.06, 0.92)], '#bfe0f0'); winGlow(c2, [P(0.06, 0), P(0.94, 0), P(0.94, 0.92), P(0.06, 0.92)], true); if (DETAIL) aline(c2, P(0.5, 0), P(0.5, 0.92), '#2f3a40', 1, 0.6); } },
      ...['+v', '+u', '-u'].map(face => ({ face, a: face === '+v' ? u - 0.38 : 2.3, b: face === '+v' ? u + 0.38 : 2.62, z0: 24, z1: 28, color: TEAL }))],
      after(bx, top) {
        agFlatRoof([u - 0.38, 2.3, u + 0.38, 2.62], top, '#5f8fae', '#e8f2f8');
        if (!DETAIL) return;
        for (const f of ['+v', '+u', '-u']) if (sbSeen(f)) { const BB = [u - 0.38, 2.3, u + 0.38, 2.62], [a, b] = agFaceSpan(f, BB); for (let t = a + 0.1; t < b - 0.04; t += 0.1) enLn(agFacePt(f, BB, t, 0), agFacePt(f, BB, t, 24), 'rgba(40,60,70,0.55)', 0.4); for (const z of [8.5, 16]) enLn(agFacePt(f, BB, a, z), agFacePt(f, BB, b, z), 'rgba(40,60,70,0.55)', 0.4); }
        if (sbSeen('+v')) { const BB = [u - 0.38, 2.3, u + 0.38, 2.62]; lsLetters('+v', BB, u - word.length * 0.04, u + word.length * 0.04, 26, 2.2, word, '#ffffff'); }
      } },
    { box: [u - 0.3, 2.62, u + 0.3, 2.78], z: 9, h: 0.9, col: hflat(TEAL, '#167570', '#2aa8a2') },   // pensilina
  ];
  // insegne dei negozi sulla facciata: riquadri colorati con le icone
  const brands = [['#e0453a', 'bread'], ['#3f6fd9', 'shirts'], ['#2fa37a', 'tables'], ['#8a4fd9', 'shoes'], ['#f2a12a', 'cheese'], ['#d9562b', 'jackets']];
  drawParts2(c, ax, ay, base, r, [
    // corpo grande del centro commerciale: due piani, vetrine, fascia arancione, lucernari, impianti
    { group: [
      { box: B, h: H, col: WALL, doors: [
        ...[0.55, 0.95, 2.05, 2.45, 2.85, 3.25, 3.65, 4.05, 5.05, 5.45].map(a => ({ face: '+v', a: a - 0.15, b: a + 0.15, z0: 0.6, z1: 8, color: '#bfe0f0', paint(c2, P, q) {   // vetrine con la merce
          sbFill(c2, q, '#3a4048'); sbFill(c2, [P(0.05, 0), P(0.95, 0), P(0.95, 0.92), P(0.05, 0.92)], '#d6ecf6'); winGlow(c2, [P(0.05, 0), P(0.95, 0), P(0.95, 0.92), P(0.05, 0.92)]);
          if (!DETAIL) return;
          const k = Math.round(a * 7) % 6, col = brands[k][0];
          sbFill(c2, [P(0.1, 0.05), P(0.9, 0.05), P(0.9, 0.18), P(0.1, 0.18)], shadeC(col, 0.2));
          for (let i = 0; i < 4; i++) { const p = P(0.16 + i * 0.2, 0.32); c2.fillStyle = i % 2 ? col : '#f4f1e8'; c2.fillRect(p[0] - 0.6, p[1] - 2.4, 1.2, 2.2); }
          aline(c2, P(0.08, 0.85), P(0.2, 0.2), 'rgba(255,255,255,0.45)', 1, 0.5);
        } })),
        ...[0.55, 0.95, 2.05, 2.45, 2.85, 3.25, 3.65, 4.05, 5.05, 5.45].map((a, i) => ({ face: '+v', a: a - 0.16, b: a + 0.16, z0: 9, z1: 12.5, color: brands[i % 6][0], paint(c2, P, q) {   // insegna del negozio
          sbFill(c2, q, brands[i % 6][0]);
          if (!DETAIL) return;
          sbFill(c2, [P(0.06, 0.12), P(0.94, 0.12), P(0.94, 0.88), P(0.06, 0.88)], shadeC(brands[i % 6][0], -0.12));
          winGlow(c2, [P(0.06, 0.12), P(0.94, 0.12), P(0.94, 0.88), P(0.06, 0.88)], true);
          const m = P(0.5, 0.5); c2.save(); c2.translate(m[0] - 3, m[1] - 3); c2.scale(0.25, 0.25); try { drawGoodIcon(c2, brands[i % 6][1]); } catch (e) {} c2.restore();
        } })),
        ...['-v'].flatMap(face => [0.8, 2.0, 3.2, 4.4].map(a => ({ face, a: a - 0.25, b: a + 0.25, z1: 10, color: '#8a9098', paint(c2, P, q) { sbFill(c2, q, '#8a9098'); if (DETAIL) for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#6f757c', 1, 0.5); } }))),
        ...['+u', '-u'].flatMap(face => [...agWins(face, [0.5, 0.9, 1.3, 1.7], 13, 18, 0.22, '#9fc4e0'), { face, a: 1.0, b: 1.35, z1: 8, color: '#2f3a40', paint(c2, P, q) { sbFill(c2, q, '#2f3a40'); sbFill(c2, [P(0.06, 0), P(0.94, 0), P(0.94, 0.9), P(0.06, 0.9)], '#bfe0f0'); } }]),
        ...agWins('+v', [0.4, 0.8, 1.9, 2.3, 2.7, 3.1, 3.5, 3.9, 4.9, 5.3], 14, 18.5, 0.3, '#9fc4e0'),
        ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 19.5, z1: 21.5, color: BAND })),
        ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 19.5, z1: 21.5, color: BAND }))],
        after(bx, top) {
          agFlatRoof(B, top, '#9aa1a9', '#efeae0');
          for (const u of [0.8, 2.0, 3.0, 4.0, 5.2]) agSkylight(u - 0.3, 0.9, u + 0.3, 1.6, top);
        } },
      { box: [1.3, 0.4, 1.8, 0.75], z: H, h: 4, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2'), after(bx, top) { if (DETAIL) for (const u of [1.42, 1.68]) { const p = agP(u, 0.575, 26.1); R_C.strokeStyle = '#6a7078'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2, 1, 0, 0, Math.PI * 2); R_C.stroke(); } } },
      { box: [3.6, 0.4, 4.3, 0.75], z: H, h: 4, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2'), after(bx, top) { if (DETAIL) for (const u of [3.75, 4.15]) { const p = agP(u, 0.575, 26.1); R_C.strokeStyle = '#6a7078'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.ellipse(p[0], p[1], 2, 1, 0, 0, Math.PI * 2); R_C.stroke(); } } },
    ] },
    ...atrium(1.5), ...atrium(4.5),
    // totem con la scritta, lampioni, carrelli, camion alla banchina dietro
    { group: [
      { box: [5.68, 3.05, 5.84, 3.2], h: 32, col: hflat('#2f3a40', '#20282c', '#3f4a50'), after() {
        if (!DETAIL) return;
        for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const BB = [5.68, 3.05, 5.84, 3.2], [a, b] = agFaceSpan(f, BB); lsQuad(f, BB, a + 0.01, b - 0.01, 18, 31, BAND); lsLettersV(f, BB, a + 0.025, b - 0.025, 30.5, 1.6, word, '#ffffff'); winGlow(R_C, [agFacePt(f, BB, a + 0.01, 18), agFacePt(f, BB, b - 0.01, 18), agFacePt(f, BB, b - 0.01, 31), agFacePt(f, BB, a + 0.01, 31)], true); }
      } },
    ] },
    ...cars,
    agLamp(0.15, 3.32, 15), agLamp(1.4, 3.32, 15), agLamp(2.9, 3.32, 15), agLamp(4.6, 3.32, 15),
    civVan(1.4, 0.12, false, '#d9562b', 'van', 0.16), civVan(3.0, 0.12, false, '#1f8f8a', 'van', 0.16),
    svBush(0.15, 2.45, 0.08), svBush(5.85, 2.45, 0.08), svBush(2.9, 2.45, 0.08),
    bench(2.2, 2.5, true), bench(3.6, 2.5, true),
  ]);
}

// ============ Stadio 6x6 ============
// spalti a gradoni (strisce di altezza diversa che salgono verso fuori), tribuna principale coperta dietro (-v) con il
// tabellone, quattro torri dei fari negli angoli, campo con le righe e le porte; durante la partita gente sugli spalti
// e giocatori in campo
const FAN_COLS = ['#f4f1e8', '#e0453a', '#3a3f47', '#e8b48a'];
function drawStadium(c, ax, ay, base, r, match, fans, score) { withRotSize(6, () => drawStadium6(c, ax, ay, base, r, match, fans || 0, score || [0, 0])); }
function drawStadium6(c, ax, ay, base, r, match, fans, score) {
  agSet(c, ax, ay, base, r);
  const CON = '#b9b4aa', SEAT = { N: '#2f5fa8', S: '#c83a3a', W: '#e0b62a', E: '#e0b62a' };
  groundRect(c, ax, ay, base, [0.03, 0.03, 5.97, 5.97], r, '#cfcabe');
  // il campo resta verde anche d'inverno (prato riscaldato): niente seasonGreen come negli altri prati
  const pitchRect = (bx, col) => { const [u0, v0, u1, v1] = rotBox(bx, r); poly(c, [iso(ax, ay, u0, v0, base), iso(ax, ay, u1, v0, base), iso(ax, ay, u1, v1, base), iso(ax, ay, u0, v1, base)], col); };
  pitchRect([1.42, 1.72, 4.58, 4.28], '#3f8a3a');
  pitchRect([1.6, 1.9, 4.4, 4.1], '#4fa046');
  if (DETAIL) {
    for (let k = 0; k < 8; k++) if (k % 2) pitchRect([1.6 + k * 0.35, 1.9, 1.95 + k * 0.35, 4.1], '#5aad4f');   // strisce del prato
    const L = (pts, cl) => groundLine(c, ax, ay, base, r, pts, 'rgba(255,255,255,0.85)', 0.6, cl);
    L([[1.65, 1.95], [4.35, 1.95], [4.35, 4.05], [1.65, 4.05]], true); L([[3, 1.95], [3, 4.05]]);
    L(ellipsePts(3, 3, 0.32, 0.32, 24), true);
    for (const s of [-1, 1]) { const ue = s < 0 ? 1.65 : 4.35, ui = ue - s * 0.45; L([[ue, 2.45], [ui, 2.45], [ui, 3.55], [ue, 3.55]]); const ug = ue - s * 0.18; L([[ue, 2.75], [ug, 2.75], [ug, 3.25], [ue, 3.25]]); }
  }
  // gradoni: una striscia per gradino; i gradini salgono verso fuori. I tifosi seduti stanno nel disegno del gradone
  // (fermi: l'edificio resta in memoria), un solo fill per colore; saltano solo i gruppi di ultras (pezzi piccoli a parte).
  // 18/12: prima saltavano tutti, ~1800 fillRect a fotogramma e quasi tutto lo stadio da ridisegnare (6-11 ms)
  const fansOn = (P, a0, a1, h, side, skip, jump) => {
    const dens = Math.min(1, fans / 1500), step = 0.055 / Math.max(0.35, dens), team = SEAT[side === 'S' ? 'S' : 'N'];
    const groups = new Map(), add = (col, x, y, w, hh) => { let a = groups.get(col); if (!a) groups.set(col, a = []); a.push(x, y, w, hh); };
    for (let t = a0 + 0.03, k = 0; t < a1 - 0.02; t += step, k++) {
      if (skip && t > skip[0] && t < skip[1]) continue;
      const p = P(t, h), j = jump && Math.sin(animT * 7 + k * 1.7 + h) > 0.3 ? 0.8 : 0;
      add((k * 7 + h) % 5 === 0 ? '#f2c230' : (k % 3 === 0 || jump ? team : FAN_COLS[k % 4]), p[0] - 0.4, p[1] - 1.6 - j, 0.8, 1.2);
      add('#e8b48a', p[0] - 0.3, p[1] - 2.2 - j, 0.6, 0.6);
    }
    for (const [col, a] of groups) { R_C.fillStyle = col; R_C.beginPath(); for (let i = 0; i < a.length; i += 4) R_C.rect(a[i], a[i + 1], a[i + 2], a[i + 3]); R_C.fill(); }
  };
  const ULTRAS = [2.62, 3.38];   // tratto (lungo u) dei gruppi di ultras sui gradoni N[1] e S[3]
  const tier = (B, h, side, ultras) => ({ box: B, h, col: { l: CON, r: shadeC(CON, -0.15), t: SEAT[side], nosnow: true }, after(bx, top) {
    if (!DETAIL) return;
    const alongU = side === 'N' || side === 'S', a0 = alongU ? B[0] : B[1], a1 = alongU ? B[2] : B[3];
    const m = alongU ? (B[1] + B[3]) / 2 : (B[0] + B[2]) / 2;
    const P = (t, z) => alongU ? agP(t, m, z) : agP(m, t, z);
    // file di sedili (righe più chiare) e scalette
    for (let t = a0 + 0.35; t < a1 - 0.1; t += 0.7) { const p = P(t, h), q = alongU ? agP(t, side === 'N' ? B[1] : B[3], h) : agP(side === 'W' ? B[0] : B[2], t, h); enLn(p, q, 'rgba(230,226,215,0.9)', 0.6); }
    if (match && fans) fansOn(P, a0, a1, h, side, ultras ? ULTRAS : null, false);
  } });
  // ultras che saltano con le bandiere: appoggiati sul loro gradone (z = altezza del gradone), così si ordinano da soli
  const ultras = (B, h, side) => ({ box: [ULTRAS[0], B[1], ULTRAS[1], B[3]], z: h, h: 10, draw() {   // h: anche le bandiere
    if (!match || !fans || !DETAIL) return;
    animSeen = true;
    const m = (B[1] + B[3]) / 2, P = (t, z) => agP(t, m, z);
    fansOn(P, ULTRAS[0] - 0.03, ULTRAS[1] + 0.02, h, side, null, true);
    for (const [t, ph] of [[2.78, 0], [3.2, 1.7]]) {   // bandiere che sventolano
      const p = P(t, h), s = Math.sin(animT * 5 + ph), top = [p[0] + s * 0.6, p[1] - 7];
      enLn([p[0], p[1] - 1], top, '#5a5f67', 0.35);
      sbFill(R_C, [top, [top[0] + 3.2, top[1] + 0.4 + s * 0.6], [top[0] + 3.2, top[1] + 2.2 + s * 0.6], [top[0], top[1] + 1.8]], SEAT[side === 'S' ? 'S' : 'N']);
      sbFill(R_C, [[top[0], top[1] + 0.9], [top[0] + 3.2, top[1] + 1.3 + s * 0.6], [top[0] + 3.2, top[1] + 1.75 + s * 0.6], [top[0], top[1] + 1.35]], '#ffffff');
    }
  } });
  const N = [], S = [], W = [], E = [];
  const nv = [1.7, 1.4, 1.1, 0.8, 0.45], sv = [4.3, 4.6, 4.9, 5.2, 5.55];
  for (let k = 0; k < 4; k++) { N.push(tier([1.4, nv[k + 1], 4.6, nv[k]], 3 + k * 3.2, 'N', k === 1)); S.push(tier([1.4, sv[k], 4.6, sv[k + 1]], 2.5 + k * 2.2, 'S', k === 3)); }
  const wu = [1.4, 1.1, 0.8, 0.5, 0.3], eu = [4.6, 4.9, 5.2, 5.5, 5.7];
  for (let k = 0; k < 4; k++) { W.push(tier([wu[k + 1], 1.72, wu[k], 4.28], 2.5 + k * 2.2, 'W')); E.push(tier([eu[k], 1.72, eu[k + 1], 4.28], 2.5 + k * 2.2, 'E')); }
  const word = lsWord('stadium');
  // tettoia della tribuna principale sui pilastri dietro, con il tabellone e la scritta
  // pilastri dietro il gradone più alto (che parte da v 0.45): pezzi a parte, così i gradoni davanti li coprono
  const pillars = [1.5, 2.3, 3.1, 3.9, 4.5].map(u => ({ box: [u - 0.03, 0.36, u + 0.03, 0.42], h: 22, col: hflat('#d8dce2', '#b4bac2', '#eef0f3') }));
  // tettoia e tabellone: per l'ordine il pezzo è solo la striscia dietro i gradoni (v 0.36-0.44), così sta sempre tutto
  // dietro o tutto davanti alla tribuna e ai suoi tifosi; dentro si disegnano tettoia e tabellone veri (18/12: con il
  // riquadro di tutta la tettoia l'ordine faceva un giro tettoia -> gradone davanti -> tifosi -> tettoia)
  const roofParts = [
    { box: [1.35, 0.36, 4.65, 1.35], z: 22, h: 1.4, col: hflat('#eef0f3', '#c9cdd3', '#dfe3e8'), after(bx, top) {
      if (!DETAIL) return;
      for (const f of ['+v', '-v']) if (sbSeen(f)) lsQuad(f, [1.35, 0.36, 4.65, 1.35], 1.35, 4.65, 22, 23.4, SEAT.N);
      for (let u = 1.6; u < 4.5; u += 0.4) enLn(agP(u, 0.42, 23.5), agP(u, 1.33, 23.5), 'rgba(150,160,170,0.6)', 0.4);
    } },
    { box: [2.55, 0.46, 3.45, 0.56], z: 23.4, h: 9, col: hflat('#2a2f36', '#1e2328', '#3a4048'), after() {   // tabellone
      if (!DETAIL) return;
      for (const f of ['+v', '-v']) if (sbSeen(f)) {
        const BB = [2.55, 0.46, 3.45, 0.56];
        lsQuad(f, BB, 2.6, 3.4, 24.2, 31.8, '#0d1a12');
        winGlow(R_C, [agFacePt(f, BB, 2.6, 24.2), agFacePt(f, BB, 3.4, 24.2), agFacePt(f, BB, 3.4, 31.8), agFacePt(f, BB, 2.6, 31.8)], true);
        lsLetters(f, BB, 2.72, 3.28, 29.8, 2, word, '#f2c230');
        const digits = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111' };
        const sc = match ? score : [0, 0];
        for (const [i, d] of [[0, sc[0]], [1, sc[1]]]) { const g = digits[Math.min(3, d)], t0 = i ? 3.08 : 2.8, cw = 0.035; for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (g[y * 3 + x] === '1') lsQuad(f, BB, t0 + x * cw, t0 + (x + 1) * cw, 26.8 - (y + 1) * 0.5, 26.8 - y * 0.5, match ? '#ff5a3a' : '#5a3a30'); }
        lsQuad(f, BB, 2.98, 3.02, 25, 25.5, '#ff5a3a'); lsQuad(f, BB, 2.98, 3.02, 26, 26.5, '#ff5a3a');
      }
    } },
  ];
  const roof = { box: [1.35, 0.36, 4.65, 0.44], z: 22, h: 11, draw() { for (const q of roofParts) drawPart2(R_C, SB_X, SB_Y, SB_B, SB_R, q, rotBox(q.box, SB_R)); } };
  // torre dei fari: traliccio con il pannello di lampade (di notte acceso)
  const light = (u, v) => ({ box: [u - 0.08, v - 0.08, u + 0.08, v + 0.08], h: 48, draw() {
    const p = agP(u, v, 0), t = agP(u, v, 44), c2 = R_C;
    enLn([p[0] - 1.2, p[1]], [t[0] - 0.5, t[1]], '#8a9098', 0.7); enLn([p[0] + 1.2, p[1]], [t[0] + 0.5, t[1]], '#8a9098', 0.7);
    if (DETAIL) for (let y = p[1] - 2, k = 0; y > t[1] + 2; y -= 3, k++) enLn([p[0] + (k % 2 ? 1 : -1) * (1.2 - (p[1] - y) / (p[1] - t[1]) * 0.7), y], [p[0] + (k % 2 ? -1 : 1) * (1.2 - (p[1] - y + 3) / (p[1] - t[1]) * 0.7), y - 3], '#9aa0a8', 0.35);
    // pannello girato verso il campo
    const toC = [3 - u, 3 - v], n = Math.hypot(...toC), q = agP(u + toC[0] / n * 0.05, v + toC[1] / n * 0.05, 46);
    c2.fillStyle = '#4a4f57'; c2.fillRect(q[0] - 3.4, q[1] - 2.6, 6.8, 4.4);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) { c2.fillStyle = '#fff6c8'; c2.fillRect(q[0] - 3 + x * 1.3, q[1] - 2.2 + y * 1.3, 1, 1); }
    winGlow(c2, [[q[0] - 3.2, q[1] - 2.4], [q[0] + 3.2, q[1] - 2.4], [q[0] + 3.2, q[1] + 1.6], [q[0] - 3.2, q[1] + 1.6]], true);
  } });
  // giocatori e pallone (solo durante la partita)
  const players = { box: [1.62, 1.92, 4.38, 4.08], h: 5, draw() {
    if (!match || !DETAIL) return;
    animSeen = true;
    const list = [];
    for (let k = 0; k < 12; k++) {
      const home = k < 6, ph = animT * (0.35 + (k % 4) * 0.05) + k * 1.9;
      const u = 3 + (home ? -0.7 : 0.7) * (0.4 + 0.6 * ((k % 6) / 5)) + Math.sin(ph) * 0.45, v = 3 + Math.cos(ph * 0.8 + k) * 0.85;
      list.push([Math.min(4.3, Math.max(1.7, u)), Math.min(4.0, Math.max(2.0, v)), home]);
    }
    list.push([1.72, 3, true, true], [4.28, 3, false, true]);   // portieri
    list.sort((a, b) => agP(a[0], a[1], 0)[1] - agP(b[0], b[1], 0)[1]);
    for (const [u, v, home, gk] of list) jailPerson(agP(u, v, 0), u * 9 + v, gk ? '#f2c230' : home ? SEAT.N : SEAT.S, 3.6);
    const bu = 3 + Math.sin(animT * 0.9) * 0.9, bv = 3 + Math.sin(animT * 1.3) * 0.6, bp = agP(bu, bv, 0.6 + Math.abs(Math.sin(animT * 3)) * 2);
    R_C.fillStyle = '#ffffff'; R_C.beginPath(); R_C.arc(bp[0], bp[1], 0.6, 0, Math.PI * 2); R_C.fill();
  } };
  const goal = (u, s) => ({ group: [
    { box: [u - 0.02, 2.78, u + 0.02, 2.8], h: 4, col: hflat('#ffffff', '#dcdcdc', '#ffffff') },
    { box: [u - 0.02, 3.2, u + 0.02, 3.22], h: 4, col: hflat('#ffffff', '#dcdcdc', '#ffffff') },
    { box: [u - 0.02, 2.78, u + 0.02, 3.22], z: 4, h: 0.5, col: hflat('#ffffff', '#dcdcdc', '#ffffff') },
  ] });
  drawParts2(c, ax, ay, base, r, [
    ...N, ...S, ...W, ...E, ultras(N[1].box, N[1].h, 'N'), ultras(S[3].box, S[3].h, 'S'), ...pillars, roof,
    goal(1.65, -1), goal(4.35, 1), players,
    light(0.55, 0.55), light(5.45, 0.55), light(0.55, 5.45), light(5.45, 5.45),
    // scritta sul retro della tribuna sud (che guarda fuori) e biglietterie negli angoli
    { box: [1.4, 5.55, 4.6, 5.62], h: 10, col: hflat('#c83a3a', '#a32e2e', '#d84a4a'), after() {
      if (!DETAIL) return;
      for (const f of ['+v']) if (sbSeen(f)) lsLetters(f, [1.4, 5.55, 4.6, 5.62], 3 - word.length * 0.09, 3 + word.length * 0.09, 6, 4, word, '#ffffff');
    } },
    ...[[0.6, 4.9], [5.4, 4.9], [0.6, 1.1], [5.4, 1.1]].map(([u, v]) => ({ box: [u - 0.16, v - 0.12, u + 0.16, v + 0.12], h: 7, col: hflat('#f2f0ea', '#d0ccc2', '#c83a3a'), doors: [
      ...['+v', '-v'].map(face => ({ face, a: u - 0.1, b: u + 0.1, z0: 2, z1: 5, color: '#9fc4e0' })), ...['+u', '-u'].map(face => ({ face, a: v - 0.06, b: v + 0.06, z0: 2, z1: 5, color: '#9fc4e0' }))] })),
    pbFlag(1.2, 5.75, 18, [SEAT.N, '#ffffff']), pbFlag(4.8, 5.75, 18, [SEAT.S, '#ffffff']),
  ]);
}

// ---- di notte (daynight.js nightComposite, dopo i lampioni): con la partita i fari sono accesi e il campo è illuminato ----
// luce bianca (lo sprite caldo dei lampioni sembrava una lampada a olio sul prato), fatta una volta
function stadiumLightSprite() {
  if (stadiumLightSprite.g) return stadiumLightSprite.g;
  const g = document.createElement('canvas'); g.width = g.height = 64;
  const x = g.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(235,245,255,1)'); r.addColorStop(0.45, 'rgba(215,232,255,0.55)'); r.addColorStop(1, 'rgba(200,220,255,0)');
  x.fillStyle = r; x.fillRect(0, 0, 64, 64);
  return (stadiumLightSprite.g = g);
}
function stadiumNightGlow(c, T, z, k, W, H) {
  if (z < 0.5) return;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'stadium' || b.build || b.fire || !(b.match > 0)) continue;
    const base = game.map[b.ay][b.ax].elev, d = b.ax + b.ay + 12;
    const m = iso(b.ax, b.ay, 3, 3, base), cx = m[0] * z + T.e, cy = m[1] * z + T.f;
    if (cx < -160 * z || cx > W + 160 * z || cy < -160 * z || cy > H + 120 * z) continue;
    const g = stadiumLightSprite();
    // il campo illuminato tutto uguale (il rettangolo del campo, girato come lo stadio) e un alone morbido sugli spalti
    const rb = withRotSize(6, () => rotBox([1.55, 1.85, 4.45, 4.15], b.rot || 0));
    const pts = [[rb[0], rb[1]], [rb[2], rb[1]], [rb[2], rb[3]], [rb[0], rb[3]]].map(([u, v]) => { const q = iso(b.ax, b.ay, u, v, base); return [q[0] * z + T.e, q[1] * z + T.f]; });
    c.globalAlpha = 0.3 * k; c.fillStyle = '#cfe0ff';
    c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill();
    c.globalAlpha = 0.16 * k; c.drawImage(g, cx - 96 * z, cy - 48 * z, 192 * z, 96 * z);
    // i pannelli dei fari sulle quattro torri
    for (const [u, v] of [[0.55, 0.55], [5.45, 0.55], [0.55, 5.45], [5.45, 5.45]]) {
      const p = iso(b.ax, b.ay, u + (3 - u) * 0.01, v + (3 - v) * 0.01, base + 46 / STEP);
      if (nightHidden(p[0], p[1], d)) continue;
      const x = p[0] * z + T.e, y = p[1] * z + T.f;
      c.globalAlpha = 0.8 * k; c.drawImage(g, x - 4.5 * z, y - 4.5 * z, 9 * z, 9 * z);
      c.globalAlpha = 0.22 * k; c.drawImage(g, x - 14 * z, y - 14 * z, 28 * z, 28 * z);
    }
  }
}
