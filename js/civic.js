// ---------- Uffici: posta, farmacia, banca (0.41.0, 18/12) e la felicità/i pannelli dei nuovi edifici civici ----------
// - Ufficio postale (2x1): i furgoncini gialli (svcTrip, kind 'van' con la striscia POST_STRIPE) portano la posta alle case
//   entro POST.radius; ogni consegna serve anche le case entro POST.near dal punto (h.mail = secondi che restano). Le case
//   con la posta sono un po' più contente (fattore 'post').
// - Farmacia (1x1, da subito): le case entro PHARMACY.radius si ammalano meno (pharmacyPrevents, chiamata da healthTick in
//   services.js) e sono un po' più contente.
// - Banca (2x3): prestiti (BANK.loans) da restituire con l'interesse in BANK.minutes rate al minuto di gioco, e un piccolo
//   interesse sui fondi (BANK.interest al minuto, al massimo interestMax). game.bank = { loan: { left, per }, t } salvato.
// civicCtx / civicHappy (chiamate da city.js), civicSection (panel.js), civicTick (economy.js) raccolgono anche carcere,
// tribunale (justice.js), centro commerciale e stadio (mall.js).

const POST_STRIPE = '#f5c518';
const POST = { radius: 16, every: 7, memory: 420, near: 3, happy: 2, vans: 2, speed: 1.5 };
const PHARMACY = { radius: 8, happy: 2, cut: 0.5 };
const BANK = { once: new Set(['goals', 'grants', 'loan']), loans: [10000, 25000, 50000], rate: 0.15, minutes: 20, every: 60, interest: 0.001, interestMax: 150 };

// ---- tempo ----
// Tutto quello che conta i secondi (posta, carcere, stadio) va una volta al secondo di gioco con il tempo accumulato:
// un giro su tutti gli edifici al secondo invece che a ogni passo della simulazione (0.1 s).
function civicTick(dt) {
  bankTick(dt);
  const S = game.post || (game.post = { acc: 0 });
  S.acc += dt;
  if (S.acc < 1) return;
  const step = S.acc; S.acc = 0;
  if (typeof justiceTick === 'function') justiceTick(step);
  postTick(step);
  if (typeof stadiumTick === 'function') stadiumTick(step);
  if (typeof officesTick === 'function') officesTick(step);   // uffici (offices.js)
}

// ---- posta ----
function postTick(step) {
  for (const b of game.buildings.values()) {
    if (b.mail > 0 && isHome(b)) { b.mail = Math.max(0, b.mail - step); continue; }
    if (b.kind !== 'postOffice' || b.build || !(b.workers > 0)) continue;
    if ((b._pt = (b._pt == null ? 2 : b._pt) - step * Math.min(1, staffOf(b))) > 0) continue;
    b._pt = POST.every;
    if ((b._out || 0) >= POST.vans) continue;
    // la casa abitata che aspetta la posta da più tempo
    let best = null, bm = Infinity;
    for (const h of game.buildings.values()) if (isHome(h) && !h.build && h.residents > 0 && !h._mailCome && (h.mail || 0) < bm && distHome(b, h) <= POST.radius) { bm = h.mail || 0; best = h; }
    if (!best || bm > POST.memory * 0.5) continue;
    best._mailCome = true; b._out = (b._out || 0) + 1;
    const h = best;
    const ok = svcTrip('van', b, h, POST.speed, 2, () => {
      h._mailCome = false;
      for (const o of game.buildings.values()) if (isHome(o) && o.residents > 0 && distHome(h, o) <= POST.near) o.mail = POST.memory;
      b.delivered = (b.delivered || 0) + 1;
    }, () => { b._out = Math.max(0, (b._out || 1) - 1); h._mailCome = false; }, { stripe: POST_STRIPE, post: true });
    if (!ok) { b._out = Math.max(0, b._out - 1); h._mailCome = false; h.mail = POST.memory * 0.3; }   // non si arriva: si riprova più avanti
  }
}

// ---- farmacia ----
function pharmacyNear(h) {
  for (const b of game.buildings.values()) if (b.kind === 'pharmacy' && !b.build && (b.workers || 0) > 0 && distHome(b, h) <= PHARMACY.radius) return true;
  return false;
}
function pharmacyPrevents(h) { return pharmacyNear(h) && Math.random() < PHARMACY.cut; }

// ---- banca ----
function bankState() { return game.bank || (game.bank = { loan: null, t: BANK.every }); }
function bankWorks() { for (const b of game.buildings.values()) if (b.kind === 'bank' && !b.build && (b.workers || 0) > 0) return true; return false; }
function bankTick(dt) {
  const B = bankState();
  if ((B.t -= dt) > 0) return;
  B.t += BANK.every;
  if (B.loan) {
    const pay = Math.min(B.loan.left, B.loan.per);
    game.money -= pay; B.loan.left -= pay; noteMoney('loan', -pay);
    if (B.loan.left <= 0) { B.loan = null; toast(TR('Prestito restituito: la banca ne può dare un altro.'), 4000, 'ok'); }
    updateHud();
  }
  if (bankWorks() && game.money > 0) {
    const i = Math.min(BANK.interestMax, Math.round(game.money * BANK.interest));
    if (i > 0) { game.money += i; noteMoney('bank', i); updateHud(); }
  }
}
// 26/12 (partita "debiti"): la banca prestava 50.000 € a una città che ne incassa 600 al minuto (rata 2875): fondi a -39.000 €
// e nessun modo di uscirne. Ora presta quanto la città può restituire: la rata non supera le entrate dell'ultimo minuto (il
// prestito più piccolo sempre, se i fondi non sono già molto sotto zero).
function loanRate(amount) { return Math.ceil(Math.round(amount * (1 + BANK.rate)) / BANK.minutes); }
function cityIncome() {
  const S = stats(), M = S.last ? S.last.money : null; let t = 0;
  if (M) for (const k in M) if (M[k] > 0 && !BANK.once.has(k)) t += M[k];
  return Math.round(t);
}
function loanAllowed(amount) { return amount === BANK.loans[0] ? game.money > -amount : game.money >= 0 && loanRate(amount) <= cityIncome(); }
function takeLoan(amount) {
  const B = bankState();
  if (B.loan || !bankWorks() || !loanAllowed(amount)) return false;
  const total = Math.round(amount * (1 + BANK.rate));
  B.loan = { left: total, per: Math.ceil(total / BANK.minutes), amount };
  game.money += amount; game.dirty = true; updateHud();
  if (game.stats && game.stats.m0 != null) game.stats.m0 += amount;   // il prestito non è un guadagno nella finestra Produzione
  toast(TR('Prestito di {m}: lo restituisci in {n} rate da {p} al minuto.', { m: money(amount), n: BANK.minutes, p: money(B.loan.per) }), 5000, 'ok');
  return true;
}

// ---- felicità (city.js houseHappiness) ----
function civicCtx(all) {
  const work = b => !b.build && (b.workers || 0) > 0;
  return {
    prisons: all.filter(b => b.kind === 'prison' && !b.build),
    courts: all.filter(b => b.kind === 'court' && work(b)),
    pharmacies: all.filter(b => b.kind === 'pharmacy' && work(b)),
  };
}
function civicHappy(h, why, C) {
  if (!C) return;
  if (C.prisons.some(b => distHome(b, h) <= JAIL.near)) why.prison = JAIL.unhappy;
  if (C.courts.some(b => distHome(b, h) <= JAIL.court.radius)) why.court = JAIL.court.happy;
  if (C.pharmacies.some(b => distHome(b, h) <= PHARMACY.radius)) why.pharmacy = PHARMACY.happy;
  if (h.mail > 0) why.post = POST.happy;
}

// ---- pannelli ----
const CIVIC_KINDS = ['prison', 'court', 'postOffice', 'pharmacy', 'bank', 'mall', 'stadium', 'stadiumPro'];
function civicSection(box, b) {
  if (b.kind === 'prison') return prisonSection(box, b);
  if (b.kind === 'court') return courtSection(box, b);
  if ((b.kind === 'stadium' || b.kind === 'stadiumPro') && typeof stadiumSection === 'function') return stadiumSection(box, b);
  if (b.kind === 'mall') {
    box.appendChild(el('div', 'pnote', TR('Vende tutto quello che vendono supermercato, negozio di abbigliamento e mercato dell\'arredamento, a chi abita entro {r} tile. Le merci arrivano con i furgoni come negli altri negozi.', { r: SHOPS.mall.radius })));
    return;
  }
  if (b.kind === 'postOffice') {
    const homes = () => [...game.buildings.values()].filter(h => isHome(h) && h.residents > 0 && distHome(b, h) <= POST.radius);
    box.appendChild(liveText('div', 'pnote', () => { const l = homes(); return TR('Case servite: {n} su {t} entro {r} tile hanno la posta.', { n: l.filter(h => h.mail > 0).length, t: l.length, r: POST.radius }); }));
    box.appendChild(liveText('div', 'pnote', () => TR('Consegne fatte: {n}', { n: b.delivered || 0 })));
    box.appendChild(el('div', 'pnote', TR('I furgoncini gialli portano la posta alle case vicine: chi la riceve è un po\' più contento (+{h}).', { h: POST.happy })));
    return;
  }
  if (b.kind === 'pharmacy') {
    box.appendChild(el('div', 'pnote', TR('Le case entro {r} tile si ammalano la metà delle volte e sono un po\' più contente (+{h}).', { r: PHARMACY.radius, h: PHARMACY.happy })));
    return;
  }
  if (b.kind === 'bank') {
    const B = bankState();
    if (B.loan) {
      box.appendChild(liveText('div', 'pnote', () => B.loan ? TR('Prestito in corso: restano {m} da restituire ({p} al minuto).', { m: money(B.loan.left), p: money(B.loan.per) }) : TR('Prestito restituito.')));
    } else {
      box.appendChild(el('div', 'plabel', TR('Chiedi un prestito')));
      const row = el('div', 'pbank');
      for (const a of BANK.loans) {
        const bt = el('button', 'pbuy', money(a));
        const okL = loanAllowed(a);
        bt.title = okL ? TR('Restituisci {t} in {n} minuti', { t: money(Math.round(a * (1 + BANK.rate))), n: BANK.minutes }) : TR('Rata di {p} al minuto: servono entrate almeno uguali', { p: money(loanRate(a)) });
        bt.disabled = !bankWorks() || !okL;
        bt.addEventListener('click', () => { if (takeLoan(a)) renderPanel(); });
        row.appendChild(bt);
      }
      box.appendChild(row);
      box.appendChild(el('div', 'pnote', TR('Lo restituisci con il {p}% in più, una rata al minuto per {n} minuti. Serve una banca con gli impiegati.', { p: Math.round(BANK.rate * 100), n: BANK.minutes })));
      const no = BANK.loans.find(a => !loanAllowed(a));
      if (no) box.appendChild(el('div', 'pnote', TR('La banca presta quello che la città può restituire: per {m} la rata è di {p} al minuto, adesso ne incassi {i}.', { m: money(no), p: money(loanRate(no)), i: money(cityIncome()) })));
    }
    box.appendChild(el('div', 'pnote', TR('Con gli impiegati al lavoro la banca ti dà ogni minuto lo {p}% dei fondi (al massimo {m}).', { p: (BANK.interest * 100).toFixed(1), m: money(BANK.interestMax) })));
  }
}

// ============ disegni ============
// furgone (o auto) vero parcheggiato dentro un edificio, con la striscia/colore che si vuole
function civVan(u, v, alongV, stripe, kind = 'van', len = 0.16) {
  const w = 0.08;
  return { box: alongV ? [u - w, v - len, u + w, v + len] : [u - len, v - w, u + len, v + w], h: 11, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
    drawVehicle(R_C, { kind, color: '#f4f4f4', stripe, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } };
}
// cassetta delle lettere rossa (o gialla) su un piedino
const civPostbox = (u, v, col = '#d9302a') => ({ group: [
  { box: [u - 0.012, v - 0.012, u + 0.012, v + 0.012], h: 3, col: hflat('#4a4f57', '#3a3f47', '#5a5f67') },
  { box: [u - 0.04, v - 0.03, u + 0.04, v + 0.03], h: 4, z: 3, col: hflat(col, shadeC(col, -0.18), shadeC(col, 0.1)), after() {
    if (!DETAIL) return;
    for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const B = [u - 0.04, v - 0.03, u + 0.04, v + 0.03], [a, b] = agFaceSpan(f, B), m = (a + b) / 2; lsQuad(f, B, m - (b - a) * 0.3, m + (b - a) * 0.3, 5.6, 6.1, '#2a2a30'); }
  } },
] });

// ---- Ufficio postale 2x1 ----
function drawPostOffice(c, ax, ay, base, r) { withRotRect(2, 1, () => drawPostOffice21(c, ax, ay, base, r)); }
function drawPostOffice21(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const YEL = '#f5c518', BLU = '#1f4e9e', WALL = hflat('#f2efe6', '#d4cfc2', '#a9a49a');
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 0.97], r, '#c9c6bd');
  groundRect(c, ax, ay, base, [0.04, 0.08, 0.5, 0.94], r, '#7d8187');   // posto dei furgoni
  if (DETAIL) { groundLine(c, ax, ay, base, r, [[0.06, 0.1], [0.06, 0.92]], 'rgba(245,197,24,0.9)', 0.6); groundLine(c, ax, ay, base, r, [[0.48, 0.1], [0.48, 0.92]], 'rgba(245,197,24,0.9)', 0.6); }
  const B = [0.56, 0.12, 1.9, 0.7], H = 16, word = lsWord('postOffice');
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: B, h: H, col: WALL, doors: [
        { face: '+v', a: 1.12, b: 1.34, z1: 8, color: '#8fb7cf', paint(c2, P, q) { sbFill(c2, q, '#3a4f6a'); sbFill(c2, [P(0.08, 0), P(0.92, 0), P(0.92, 0.9), P(0.08, 0.9)], '#9fc4e0'); winGlow(c2, [P(0.08, 0), P(0.92, 0), P(0.92, 0.9), P(0.08, 0.9)], true); if (DETAIL) aline(c2, P(0.5, 0), P(0.5, 0.9), '#3a4f6a', 1, 0.6); } },
        ...agWins('+v', [0.66, 0.86, 1.46, 1.66], 2.5, 7.5, 0.14, '#9fc4e0'),
        ...agWins('-v', [0.7, 0.95, 1.2, 1.45, 1.7], 3, 7.5, 0.12, '#9fc4e0'),
        ...['+u', '-u'].flatMap(face => agWins(face, [0.22, 0.46], 3, 7.5, 0.12, '#9fc4e0')),
        { face: '-u', a: 0.2, b: 0.62, z1: 9, color: '#8a9098', paint(c2, P, q) { sbFill(c2, q, '#8a9098'); if (DETAIL) for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#6f757c', 1, 0.5); } },   // portone di carico verso i furgoni
        ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 10, z1: 13.5, color: YEL })),
        ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 10, z1: 13.5, color: YEL })),
        ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 13.5, z1: 14.4, color: BLU })),
        ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 13.5, z1: 14.4, color: BLU }))],
        after(bx, top) {
          agFlatRoof(B, top, '#9aa1a9', '#efeae0');
          if (!DETAIL) return;
          for (const f of ['+v', '-v']) if (sbSeen(f)) {
            lsLetters(f, B, 1.23 - word.length * 0.05, 1.23 + word.length * 0.05, 11.8, 2.2, word, BLU);
            sbOnFace(R_C, 'v', 0.72, f === '+v' ? B[3] : B[1], SB_B + 11.8 / STEP, f === '+v' ? 1 : -1, cc => {   // busta
              cc.fillStyle = '#ffffff'; cc.fillRect(-1.6, -1.1, 3.2, 2.2); cc.strokeStyle = BLU; cc.lineWidth = 0.35; cc.strokeRect(-1.6, -1.1, 3.2, 2.2);
              cc.beginPath(); cc.moveTo(-1.6, -1.1); cc.lineTo(0, 0.3); cc.lineTo(1.6, -1.1); cc.stroke();
            });
          }
        } },
      { box: [0.8, 0.24, 1.0, 0.42], z: H, h: 3, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },   // condizionatore
      { box: [1.5, 0.3, 1.7, 0.5], z: H, h: 1.5, col: hflat('#2f4f86', '#24406c', '#3a5f9c'), after() {   // lucernario blu
        if (DETAIL) { const p = agP(1.6, 0.4, H + 1.6); R_C.fillStyle = 'rgba(255,255,255,0.35)'; R_C.fillRect(p[0] - 1, p[1] - 0.4, 2, 0.4); }
      } },
    ] },
    { box: [1.08, 0.7, 1.38, 0.84], z: 8.5, h: 0.8, col: hflat(BLU, '#183d7e', '#2a5fb4') },   // pensilina
    civVan(0.27, 0.5, true, POST_STRIPE, 'van', 0.2),
    civPostbox(1.62, 0.84, '#d9302a'), civPostbox(1.78, 0.84, YEL),
    agLamp(1.95, 0.1, 12),
    svBush(1.92, 0.86, 0.05),
  ]);
}

// ---- Farmacia 1x1 ----
function drawPharmacy(c, x, y, base, r) { withRotSize(1, () => drawPharmacy1(c, x, y, base, r)); }
function drawPharmacy1(c, x, y, base, r) {
  agSet(c, x, y, base, r);
  const GREEN = '#1f9e5a', WALL = hflat('#f6f4ee', '#d8d4ca', '#b0aaa0');
  groundRect(c, x, y, base, [0.04, 0.04, 0.96, 0.96], r, '#d0ccc2');
  groundRect(c, x, y, base, [0.04, 0.78, 0.96, 0.96], r, '#e0dccf');
  if (DETAIL) for (let k = 1; k < 6; k++) groundLine(c, x, y, base, r, [[0.04 + k * 0.15, 0.78], [0.04 + k * 0.15, 0.96]], 'rgba(150,140,120,0.35)', 0.4);
  const B = [0.1, 0.12, 0.9, 0.72], H = 18, word = lsWord('pharmacy');
  const cross = (cc, k, lit) => {   // croce verde a led
    cc.fillStyle = '#1a2a22'; cc.fillRect(-2.6 * k, -2.6 * k, 5.2 * k, 5.2 * k);
    cc.fillStyle = lit ? '#3ee87f' : GREEN;
    cc.fillRect(-0.8 * k, -2.2 * k, 1.6 * k, 4.4 * k); cc.fillRect(-2.2 * k, -0.8 * k, 4.4 * k, 1.6 * k);
  };
  drawParts2(c, x, y, base, r, [
    { group: [
      { box: B, h: H, col: WALL, doors: [
        { face: '+v', a: 0.14, b: 0.86, z0: 0.6, z1: 7.6, color: '#9fc4e0', paint(c2, P, q) {   // vetrina con gli scaffali e la porta
          sbFill(c2, q, '#2f3a40'); sbFill(c2, [P(0.03, 0), P(0.97, 0), P(0.97, 0.94), P(0.03, 0.94)], '#cfe6f0'); winGlow(c2, [P(0.03, 0), P(0.97, 0), P(0.97, 0.94), P(0.03, 0.94)]);
          if (!DETAIL) return;
          for (const z of [0.3, 0.6]) aline(c2, P(0.05, z), P(0.62, z), '#8a9098', 1, 0.5);
          for (const z of [0.31, 0.61]) for (let k = 0; k < 7; k++) {   // scatoline sugli scaffali
            const t = 0.08 + k * 0.075;
            sbFill(c2, [P(t, z), P(t + 0.05, z), P(t + 0.05, z + 0.16), P(t, z + 0.16)], ['#e0453a', '#3f6fd9', '#f2f0ea', '#2fa37a', '#f2c230', '#ff8fd0', '#ffffff'][(k + (z > 0.5 ? 3 : 0)) % 7]);
          }
          sbFill(c2, [P(0.68, 0), P(0.95, 0), P(0.95, 0.9), P(0.68, 0.9)], '#9fc4e0');
          aline(c2, P(0.815, 0), P(0.815, 0.9), '#2f3a40', 1, 0.5);
          aline(c2, P(0.1, 0.85), P(0.2, 0.15), 'rgba(255,255,255,0.45)', 1, 0.5);
        } },
        ...agWins('-v', [0.25, 0.6], 10.5, 15, 0.14, '#9fc4e0'), ...agWins('+v', [0.2, 0.62], 10.5, 15, 0.14, '#9fc4e0'),
        ...['+u', '-u'].flatMap(face => [...agWins(face, [0.24, 0.48], 2.5, 7, 0.12, '#9fc4e0'), ...agWins(face, [0.24, 0.48], 10.5, 15, 0.12, '#9fc4e0')]),
        ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 7.8, z1: 9.6, color: GREEN })),
        ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 7.8, z1: 9.6, color: GREEN }))],
        after(bx, top) {
          agFlatRoof(B, top, '#a5aab0', '#efeae0');
          if (!DETAIL) return;
          if (sbSeen('+v')) lsLetters('+v', B, 0.5 - word.length * 0.042, 0.5 + word.length * 0.042, 8.7, 1.4, word, '#ffffff');
          else if (sbSeen('-v')) lsLetters('-v', B, 0.5 - word.length * 0.042, 0.5 + word.length * 0.042, 8.7, 1.4, word, '#ffffff');
        } },
      { box: [0.62, 0.22, 0.8, 0.38], z: H, h: 2.6, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },
    ] },
    { box: [0.12, 0.72, 0.88, 0.8], z: 8.2, h: 0.9, col: hflat('#1f9e5a', '#178048', '#2bb86c'), after() {   // tenda verde
      if (!DETAIL) return;
      for (const f of ['+v']) if (sbSeen(f)) for (let t = 0.16; t < 0.86; t += 0.08) lsQuad(f, [0.12, 0.72, 0.88, 0.8], t, t + 0.04, 8.2, 9.1, '#ffffff');
    } },
    // insegna a bandiera con la croce verde accesa (di notte si accende)
    { box: [0.86, 0.66, 0.9, 0.78], z: 10, h: 6, draw() {
      const c2 = R_C;
      for (const [f, s] of [['+u', 1], ['-u', -1]]) {
        if (!sbSeen(f)) continue;
        const B2 = [0.86, 0.66, 0.9, 0.78];
        sbOnFace(c2, 'u', f === '+u' ? 0.9 : 0.86, 0.72, SB_B + 13 / STEP, s, cc => cross(cc, 0.85, true));
        winGlow(c2, [agFacePt(f, B2, 0.67, 10.5), agFacePt(f, B2, 0.77, 10.5), agFacePt(f, B2, 0.77, 15.5), agFacePt(f, B2, 0.67, 15.5)], true);
      }
      enLn(agP(0.9, 0.7, 16), agP(0.9, 0.6, 16), '#5a5f67', 0.5);
    } },
    bench(0.4, 0.9, true), svBush(0.08, 0.9, 0.05),
  ]);
}

// ---- Banca 2x3 ----
function drawBank(c, ax, ay, base, r) { withRotRect(2, 3, () => drawBank23(c, ax, ay, base, r)); }
function drawBank23(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const STONE = hflat('#e9e2d2', '#c7bea9', '#ddd5c2'), GLASS = { l: '#7fa8c8', r: '#5f86a8', t: '#3f5f80' }, GOLD = '#c9a44a', NAVY = '#1f3a5f';
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 2.97], r, '#cfcabe');
  groundRect(c, ax, ay, base, [0.08, 2.48, 1.92, 2.95], r, '#e2dccd');
  if (DETAIL) for (let k = 1; k < 6; k++) groundLine(c, ax, ay, base, r, [[0.08, 2.48 + k * 0.08], [1.92, 2.48 + k * 0.08]], 'rgba(150,140,120,0.3)', 0.45);
  const BASE = [0.18, 0.28, 1.82, 2.2], TW = [0.4, 0.5, 1.6, 1.95], word = lsWord('bank');
  const cols = [0.42, 0.74, 1.26, 1.58];
  drawParts2(c, ax, ay, base, r, [
    // zoccolo di pietra a due piani con le finestre ad arco
    { group: [
      { box: BASE, h: 16, col: STONE, doors: [
        ...[0.42, 0.74, 1.26, 1.58].map(a => ({ face: '+v', a: a - 0.07, b: a + 0.07, z0: 9, z1: 14, color: '#8fb7cf', paint: lsArch() })),
        { face: '+v', a: 0.86, b: 1.14, z0: 0, z1: 8, color: NAVY, door: true, lamp: false, paint(c2, P, q) {
          sbFill(c2, q, '#3a3020'); sbFill(c2, [P(0.08, 0), P(0.92, 0), P(0.92, 0.88), P(0.08, 0.88)], '#9fc4e0'); winGlow(c2, [P(0.08, 0), P(0.92, 0), P(0.92, 0.88), P(0.08, 0.88)], true);
          if (DETAIL) { aline(c2, P(0.5, 0), P(0.5, 0.88), '#c9a44a', 1, 0.6); aline(c2, P(0.08, 0.88), P(0.92, 0.88), '#c9a44a', 1, 0.7); }
        } },
        ...[0.42, 0.74, 1.26, 1.58].map(a => ({ face: '+v', a: a - 0.06, b: a + 0.06, z0: 2.5, z1: 7, color: '#8fb7cf', paint: lsArch() })),
        ...['+u', '-u'].flatMap(face => [0.55, 0.95, 1.35, 1.75].flatMap(a => [{ face, a: a - 0.07, b: a + 0.07, z0: 2.5, z1: 7, color: '#8fb7cf', paint: lsArch() }, { face, a: a - 0.07, b: a + 0.07, z0: 9, z1: 14, color: '#8fb7cf', paint: lsArch() }])),
        ...agWins('-v', [0.4, 0.75, 1.1, 1.45], 9, 13.5, 0.14, '#8fb7cf'),
        { face: '-v', a: 0.4, b: 0.7, z1: 8, color: '#6a6f77', paint(c2, P, q) { sbFill(c2, q, '#6a6f77'); if (DETAIL) for (let k = 1; k < 6; k++) aline(c2, P(0, k / 6), P(1, k / 6), '#4f545b', 1, 0.5); } },   // portone del furgone portavalori
        { face: '+u', a: 1.9, b: 2.08, z0: 2.5, z1: 6.5, color: '#2f343b', paint(c2, P, q) {   // sportello del bancomat
          sbFill(c2, q, '#2f343b'); sbFill(c2, [P(0.15, 0.45), P(0.85, 0.45), P(0.85, 0.85), P(0.15, 0.85)], '#5fd0f0');
          if (DETAIL) { aline(c2, P(0.2, 0.25), P(0.8, 0.25), '#c9cdd1', 1, 0.5); c2.fillStyle = NAVY; const p = P(0.5, 1.08); c2.fillRect(p[0] - 1.2, p[1] - 0.5, 2.4, 1); }
        } },
        ...['+v', '-v'].map(face => ({ face, a: BASE[0], b: BASE[2], z0: 7.8, z1: 8.8, color: '#d3c9b2' })),
        ...['+u', '-u'].map(face => ({ face, a: BASE[1], b: BASE[3], z0: 7.8, z1: 8.8, color: '#d3c9b2' })),
        ...['+v', '-v'].map(face => ({ face, a: BASE[0], b: BASE[2], z0: 14.6, z1: 16, color: '#d3c9b2' })),
        ...['+u', '-u'].map(face => ({ face, a: BASE[1], b: BASE[3], z0: 14.6, z1: 16, color: '#d3c9b2' }))],
        after(bx, top) {
          agFlatRoof(BASE, top, '#a9a294', '#efe7d4');
          if (!DETAIL) return;
          for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, BASE); for (let z = 1.8; z < 7.6; z += 1.9) aline(R_C, agFacePt(f, BASE, a, z), agFacePt(f, BASE, b, z), 'rgba(120,100,70,0.3)', 1, 0.45); }
        } },
      // torre di vetro con le fasce blu, rientrata
      { box: TW, z: 16, h: 26, col: GLASS, doors: [
        ...['+v', '-v'].flatMap(face => [3.5, 8.5, 13.5, 18.5].map(z => ({ face, a: TW[0], b: TW[2], z0: z, z1: z + 0.9, color: NAVY }))),
        ...['+u', '-u'].flatMap(face => [3.5, 8.5, 13.5, 18.5].map(z => ({ face, a: TW[1], b: TW[3], z0: z, z1: z + 0.9, color: NAVY }))),
        ...['+v', '-v'].flatMap(face => [0.55, 0.85, 1.15, 1.45].flatMap(a => [0.6, 5.4, 10.4, 15.4, 20.4].map(z => ({ face, a: a - 0.13, b: a + 0.13, z0: z, z1: z + 2.7, color: '#a9cfe6', win: true })))),
        ...['+u', '-u'].flatMap(face => [0.75, 1.05, 1.35, 1.7].flatMap(a => [0.6, 5.4, 10.4, 15.4, 20.4].map(z => ({ face, a: a - 0.13, b: a + 0.13, z0: z, z1: z + 2.7, color: '#a9cfe6', win: true }))))],
        after(bx, top) {
          agFlatRoof(TW, top, '#6f7f8f', '#c9d4de');
          if (!DETAIL) return;
          for (const f of ['+v', '+u', '-u', '-v']) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, TW); for (let t = a + 0.15; t < b - 0.05; t += 0.3) enLn(agFacePt(f, TW, t, 16), agFacePt(f, TW, t, 42), 'rgba(220,235,245,0.55)', 0.4); }
        } },
      // insegna sul tetto con la moneta e la scritta
      { box: [0.6, 1.0, 1.4, 1.08], z: 42, h: 6, col: hflat(NAVY, '#162b48', '#2a4a78'), after() {
        if (!DETAIL) return;
        for (const f of ['+v', '-v']) if (sbSeen(f)) {
          const B2 = [0.6, 1.0, 1.4, 1.08];
          lsLetters(f, B2, 0.82, 0.82 + word.length * 0.09, 45, 2.4, word, '#f4e3a0');
          sbOnFace(R_C, 'v', 0.7, f === '+v' ? 1.08 : 1.0, SB_B + 45 / STEP, f === '+v' ? 1 : -1, cc => { cc.fillStyle = GOLD; cc.beginPath(); cc.arc(0, 0, 2, 0, Math.PI * 2); cc.fill(); cc.fillStyle = '#f4e3a0'; cc.fillRect(-0.3, -1.3, 0.6, 2.6); cc.fillRect(-1, -0.9, 2, 0.5); cc.fillRect(-1, 0.4, 2, 0.5); });
          winGlow(R_C, [agFacePt(f, B2, 0.62, 42.5), agFacePt(f, B2, 1.38, 42.5), agFacePt(f, B2, 1.38, 47.5), agFacePt(f, B2, 0.62, 47.5)], true);
        }
      } },
    ] },
    // portico: gradini e colonne con il frontoncino
    { group: [
      { box: [0.24, 2.2, 1.76, 2.46], h: 1, col: STONE },
      { box: [0.26, 2.2, 1.74, 2.42], z: 1, h: 1, col: STONE },
    ] },
    ...cols.map(u => ({ box: [u - 0.04, 2.28, u + 0.04, 2.36], z: 2, h: 12, cyl: true, col: { l: '#f4eedf', r: '#d6cdb7', t: '#efe8d6' } })),
    { box: [0.24, 2.2, 1.76, 2.42], z: 14, h: 2, col: STONE, roof: { rh: 5, cross: true, back: '#b9ae96', roof: '#a99c80', gable: '#ece4d2' }, after() {
      if (!DETAIL || !sbSeen('+v')) return;
      sbOnFace(R_C, 'v', 1.0, 2.42, SB_B + 17.6 / STEP, 1, cc => { cc.fillStyle = GOLD; cc.beginPath(); cc.arc(0, 0, 1.4, 0, Math.PI * 2); cc.fill(); });
    } },
    // furgone portavalori, lampioni, aiuole, paletti
    civVan(0.3, 2.72, false, '#5a6b4a', 'van', 0.15),
    agLamp(0.1, 2.5, 13), agLamp(1.9, 2.5, 13),
    svBush(1.55, 2.78, 0.08), svBush(1.85, 2.78, 0.07),
    pbFlag(1.0, 2.9, 18, ['#2f55a8', '#f2c230']),
  ]);
}
