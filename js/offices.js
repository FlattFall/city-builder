// ---------- Uffici e grattacieli (offices.js, 0.45.0, 19/12, l'utente: "Facciamo 1 3 4", punto 4 della lista) ----------
// Tre edifici dove lavora SOLO chi ha studiato (così scuole e università servono davvero). Non fanno merce: le aziende
// pagano ogni minuto secondo quanti ci lavorano (voce "Imposte degli uffici" nella finestra Produzione).
// - Palazzina di uffici (officeSmall, 2x2, da subito): ci lavora chi ha fatto almeno la scuola elementare.
// - Palazzo di uffici (officeMid, 3x2, settore Commercio, vuole la scuola superiore sbloccata): almeno la superiore.
// - Grattacielo (officeTower, 3x3, dopo il palazzo e l'università): solo chi ha fatto l'università. Il più alto della città.
// Istruzione di una casa (homeEduLevel) = la scuola più alta che la sua gente frequenta (h.edu di updateSchools in
// city.js): 1 elementare, 2 superiore, 3 università; chi ha studiato di più lavora anche negli uffici più piccoli.
// updateJobs (game.js): con almeno un ufficio in città prima prendono i lavoratori le scuole (insegnanti: senza, niente
// posti e quindi niente istruzione), poi gli uffici dal grattacielo in giù, poi tutto il resto come sempre.
// Soldi: officesTick (da civicTick, una volta al secondo di gioco) accumula e paga ogni OFFICE_PAY s (noteMoney('offices')).
// Corrente e acqua: consumano di più (BUILDINGS[k].use in consumerDemand e waterDemand); senza corrente rendono la metà.
// Ordinanze (laws.js): Borse di studio (più posti nelle scuole, lawFx('seats')) e Lavoro da casa (meno auto nell'ora di
// punta, lawFx('commute'); gli uffici rendono un po' meno, lawFx('offices')).
const OFFICE = {
  officeSmall: { edu: 1, rate: 5 },
  officeMid:   { edu: 2, rate: 6 },
  officeTower: { edu: 3, rate: 8 },
};
const OFFICE_PAY = 20;   // ogni quanti secondi di gioco arrivano i soldi degli uffici
const EDU_LEVEL = { school: 1, highSchool: 2, university: 3 };
const EDU_NAMES = ['', 'Scuola elementare', 'Scuola superiore', 'Università'];
const OFFICE_EDU_TEXT = ['', 'Ci lavora solo chi ha fatto almeno la scuola elementare.', 'Ci lavora solo chi ha fatto almeno la scuola superiore.', "Ci lavora solo chi ha fatto l'università."];
const OFFICE_EDU_BUILD = ['', 'Costruisci una scuola elementare vicino alle case.', 'Costruisci una scuola superiore vicino alle case.', "Costruisci un'università (ci si va anche con il bus)."];

function officeEdu(kind) { const o = OFFICE[kind]; return o ? o.edu : (typeof EDU_WORK !== 'undefined' && EDU_WORK[kind]) || 0; }   // EDU_WORK: istituto di ricerca (healthedu.js)
function isOffice(b) { return !!(b && OFFICE[b.kind]); }
function homeEduLevel(h) { let l = 0; if (h && h.edu) for (const k in h.edu) if ((EDU_LEVEL[k] || 0) > l) l = EDU_LEVEL[k]; return l; }
function eduName(l) { return TR(EDU_NAMES[l] || EDU_NAMES[1]); }

// soldi al minuto che rende adesso (senza corrente la metà, senza acqua più piano, in fiamme niente)
function officeRate(b) {
  const O = OFFICE[b.kind];
  if (!O || b.build) return 0;
  const w = staffOf(b) * (jobsBase(b) || 0);   // posti in più (0.49.0): fino a +20%, non il doppio
  if (!(w > 0)) return 0;
  return O.rate * w * (0.5 + 0.5 * Math.min(1, b.powered || 0)) * waterFactor(b) * lawFx('offices') * taxRate() / TAX_RATE * (typeof strikeMul === 'function' ? strikeMul() : 1) * (typeof techBoost === 'function' ? techBoost() : 1) * (typeof rsOfficeMul === 'function' ? rsOfficeMul() : 1) * (typeof opMul === 'function' ? opMul(b) : 1);   // prodotto dell'ufficio (telecom.js)   // acceleratore di particelle (research.js)   // università tecnica (healthedu.js)   // sciopero (protest.js)
}
function officesState() {
  if (!game.offices || game.offices.map !== game.map) game.offices = { map: game.map, acc: 0, t: OFFICE_PAY, rate: 0 };
  return game.offices;
}
function officesTick(step) {
  const S = officesState();
  let rate = 0;
  for (const b of game.buildings.values()) {
    if (!OFFICE[b.kind]) continue;
    const r = officeRate(b);
    b.oRate = r;
    if (r > 0) { b.earned = (b.earned || 0) + r * step / 60; rate += r; }
  }
  S.rate = rate;
  S.acc += rate * step / 60;
  if ((S.t -= step) > 0) return;
  S.t += OFFICE_PAY;
  const pay = Math.floor(S.acc);
  if (pay > 0) { S.acc -= pay; game.money += pay; noteMoney('offices', pay); updateHud(); }
}

// ---- pannelli ----
function officeSection(box, b) {
  const O = OFFICE[b.kind];
  box.appendChild(el('div', 'pnote', TR(OFFICE_EDU_TEXT[O.edu])));
  box.appendChild(liveText('div', 'pnote', () => TR('Rende adesso: {m} al minuto ({r} al minuto per ogni lavoratore).', { m: money(Math.round(b.oRate || 0)), r: money(O.rate) })));
  box.appendChild(liveText('div', 'pnote', () => TR('Guadagnato finora: {m}', { m: money(Math.floor(b.earned || 0)) })));
  box.appendChild(liveText('div', 'pnote', () => {
    const J = jobsNear(b);
    return TR('Case entro {r} tile con chi ha studiato abbastanza: {n} (lavoratori liberi: {f}).', { r: J.R, n: J.eduHomes, f: J.free });
  }));
  box.appendChild(liveText('div', 'pwarn', () => (b.powered || 0) >= 0.5 || b.build ? '' : TR('Senza corrente rende la metà.')));
}
// nel pannello della casa: fin dove ha studiato la gente (serve per lavorare negli uffici)
function homeEduNote(box, h) {
  box.appendChild(liveText('div', 'pnote', () => {
    const l = homeEduLevel(h);
    return l ? TR('Istruzione: {s} (può lavorare negli uffici)', { s: eduName(l) }) : TR('Istruzione: nessuna scuola (negli uffici non può lavorare)');
  }));
}
function officeStatusHelp(b, J) {
  const l = officeEdu(b.kind);
  if (!J.eduHomes) return TR('Nessuna casa entro {n} tile ha studiato abbastanza.', { n: J.R }) + ' ' + TR(OFFICE_EDU_TEXT[l]) + ' ' + TR(OFFICE_EDU_BUILD[l]);
  if (!J.free) return TR('Chi ha studiato (entro {n} tile) lavora già tutto: servono altre case vicino a una scuola.', { n: J.R });
  return TR(OFFICE_EDU_TEXT[l]);
}

// ============ disegni ============
const OF_ALL = ['+v', '-v', '+u', '-u'];
// faccia "al sole" (quella a sinistra sullo schermo: i suoi bordi orizzontali scendono verso destra)
function ofFaceLit(f, B) { const [a, b] = agFaceSpan(f, B), p = agFacePt(f, B, a, 0), q = agFacePt(f, B, b, 0); return (q[0] - p[0]) * (q[1] - p[1]) > 0; }
// vetro di una facciata continua (paint di una voce di doors): più chiaro sulla faccia al sole, il riflesso del cielo nella
// parte alta; di notte si accende campata per campata (winGlow), così un piano non è mai tutto acceso o tutto spento
function ofGlass(G, bay = 0.22) {
  return (c, P, q) => {
    const lit = (q[1][0] - q[0][0]) * (q[1][1] - q[0][1]) > 0;
    sbFill(c, q, lit ? G.l : G.r);
    sbFill(c, [P(0, 0.6), P(1, 0.6), P(1, 1), P(0, 1)], lit ? G.hl : G.hr);
    const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / Math.hypot(TW / 2, TH / 2), n = Math.max(1, Math.round(L / bay));
    for (let i = 0; i < n; i++) winGlow(c, [P(i / n, 0), P((i + 1) / n, 0), P((i + 1) / n, 1), P(i / n, 1)]);
  };
}
// atrio di vetro: dentro il bancone, la parete col marchio e una pianta; di notte sempre acceso
function ofLobby(brand) {
  return (c, P, q) => {
    sbFill(c, q, '#2c3a42');
    const inner = [P(0.02, 0.04), P(0.98, 0.04), P(0.98, 0.96), P(0.02, 0.96)];
    sbFill(c, inner, '#4f6670');
    sbFill(c, [P(0.02, 0.04), P(0.98, 0.04), P(0.98, 0.18), P(0.02, 0.18)], '#c9c2b0');   // pavimento lucido
    sbFill(c, [P(0.62, 0.18), P(0.88, 0.18), P(0.88, 0.36), P(0.62, 0.36)], '#e8e2d2');   // bancone
    sbFill(c, [P(0.66, 0.5), P(0.84, 0.5), P(0.84, 0.78), P(0.66, 0.78)], brand);         // marchio sulla parete
    sbFill(c, [P(0.1, 0.18), P(0.16, 0.18), P(0.16, 0.42), P(0.1, 0.42)], '#3f7f4a');     // pianta
    winGlow(c, inner, true);
    if (!DETAIL) return;
    for (let k = 1; k < 5; k++) aline(c, P(k / 5, 0.04), P(k / 5, 0.96), '#a9b8c0', 0.7, 0.45);   // montanti
    aline(c, P(0.06, 0.9), P(0.2, 0.3), 'rgba(255,255,255,0.4)', 1, 0.5);
  };
}
// fasce piene tra i piani (marcapiani), con la luce giusta su ogni faccia; ranges = [[z0, z1], ...] (quote assolute)
function ofBands(B, ranges, lit, shade) {
  for (const f of OF_ALL) {
    if (!sbSeen(f)) continue;
    const [a, b] = agFaceSpan(f, B), col = ofFaceLit(f, B) ? lit : shade;
    for (const [z0, z1] of ranges) if (z1 > z0) lsQuad(f, B, a, b, z0, z1, col);
  }
}
// tratti tra i nastri di vetro (zs = dove cominciano, alti h, quote relative) dentro [0, H], spostati di Z
function ofGaps(zs, h, H, Z) {
  const out = []; let z = 0;
  for (const z0 of zs) { if (z0 > z) out.push([Z + z, Z + z0]); z = z0 + h; }
  if (H > z) out.push([Z + z, Z + H]);
  return out;
}
// montanti verticali della facciata continua, da z0 a z1, uno ogni `step` tile circa
function ofMullions(B, z0, z1, step, col = 'rgba(236,243,247,0.7)', w = 0.45) {
  if (!DETAIL) return;
  for (const f of OF_ALL) {
    if (!sbSeen(f)) continue;
    const [a, b] = agFaceSpan(f, B), n = Math.max(1, Math.round((b - a) / step));
    for (let i = 1; i < n; i++) { const t = a + (b - a) * i / n; enLn(agFacePt(f, B, t, z0), agFacePt(f, B, t, z1), col, w); }
  }
}
// spigoli chiari (lesene d'acciaio) agli angoli della torre, da z0 a z1
function ofPiers(B, z0, z1, wd, lit, shade) {
  for (const f of OF_ALL) {
    if (!sbSeen(f)) continue;
    const [a, b] = agFaceSpan(f, B), col = ofFaceLit(f, B) ? lit : shade;
    lsQuad(f, B, a, a + wd, z0, z1, col); lsQuad(f, B, b - wd, b, z0, z1, col);
  }
}
// marchio dell'azienda: tre barre che salgono verso destra (un grafico), dipinte nel piano della faccia; da qualsiasi lato
// si guardi salgono sempre verso destra sullo schermo (mai specchiate). zc = centro (px), s = grandezza
function ofLogoOn(f, B, tc, zc, s, col) {
  const [a, b] = agFaceSpan(f, B), dir = agFacePt(f, B, b, zc)[0] > agFacePt(f, B, a, zc)[0] ? 1 : -1;
  const w = 0.04 * s, g = 0.02 * s, z0 = zc - 1.7 * s, W = 3 * w + 2 * g;
  const Q = (x0, x1, y0, y1) => { const t0 = tc + dir * (x0 - 0.5) * W, t1 = tc + dir * (x1 - 0.5) * W; lsQuad(f, B, Math.min(t0, t1), Math.max(t0, t1), z0 + y0 * s, z0 + y1 * s, col); };   // x 0..1 da sinistra a destra sullo schermo, y in unità s dal basso (0..3.4)
  const p = OF_BR.p;
  if (p === 'software') {   // parentesi quadre: [ ]
    Q(0, 0.16, 0, 3.4); Q(0.16, 0.38, 0, 0.55); Q(0.16, 0.38, 2.85, 3.4);
    Q(0.84, 1, 0, 3.4); Q(0.62, 0.84, 0, 0.55); Q(0.62, 0.84, 2.85, 3.4);
  } else if (p === 'telecom') {   // antenna: il palo e due traverse
    Q(0.42, 0.58, 0, 3.4); Q(0, 1, 2.75, 3.3); Q(0.2, 0.8, 1.75, 2.25);
  } else if (p === 'finance') {   // banca: architrave, tre colonne, gradino
    Q(0, 1, 2.8, 3.4); Q(0.06, 0.26, 0.6, 2.8); Q(0.4, 0.6, 0.6, 2.8); Q(0.74, 0.94, 0.6, 2.8); Q(0, 1, 0, 0.45);
  } else if (p === 'media') {   // tasto play: un triangolo a gradini con la punta a destra
    Q(0.05, 0.36, 0, 3.4); Q(0.36, 0.66, 0.6, 2.8); Q(0.66, 0.95, 1.25, 2.15);
  } else {
    for (let i = 0; i < 3; i++) {
      const t0 = tc + dir * (-1.5 * w - g + i * (w + g)), t1 = t0 + dir * w;
      lsQuad(f, B, Math.min(t0, t1), Math.max(t0, t1), z0, z0 + (1.3 + i * 1.05) * s, col);
    }
  }
}
// marchio sulle facce che si vedono, al centro della faccia e alla quota z (px)
function ofLogoOnFaces(B, z, s, col, faces = OF_ALL) {
  if (!DETAIL) return;
  for (const f of faces) {
    if (!sbSeen(f)) continue;
    const [a, b] = agFaceSpan(f, B);
    ofLogoOn(f, B, (a + b) / 2, z, s, col);
  }
}
// condizionatore sul tetto con le due ventole
function ofHvac(B, z, h = 3.5) {
  return { box: B, z, h, col: hflat('#c8cdd2', '#a3a9af', '#dfe3e6'), after(bx, top) {
    if (!DETAIL) return;
    const cu = (B[0] + B[2]) / 2, cv = (B[1] + B[3]) / 2, alongU = B[2] - B[0] >= B[3] - B[1], d = alongU ? (B[2] - B[0]) / 4 : (B[3] - B[1]) / 4;
    for (const s of [-1, 1]) {
      const p = alongU ? agP(cu + s * d, cv, z + h) : agP(cu, cv + s * d, z + h);
      R_C.fillStyle = '#5a5f67'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.6, 0.8, 0, 0, Math.PI * 2); R_C.fill();
      R_C.strokeStyle = '#8a9098'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.moveTo(p[0] - 1.4, p[1]); R_C.lineTo(p[0] + 1.4, p[1]); R_C.stroke();
    }
  } };
}
// pensilina con due pali (gruppo: pali sotto, lastra sopra)
function ofCanopy(u0, v0, u1, v1, z, col, post = '#b9c0c6') {
  const pv = v1 - 0.04;
  return { group: [
    ...[u0 + 0.04, u1 - 0.04].map(u => ({ box: [u - 0.01, pv - 0.01, u + 0.01, pv + 0.01], h: z, draw() {   // pali sottili d'acciaio
      enLn(agP(u, pv, 0), agP(u, pv, z), '#5a6068', 1.1); enLn(agP(u, pv, 0), agP(u, pv, z), post, 0.55);
    } })),
    { box: [u0, v0, u1, v1], z, h: 1.2, col: hflat(col, shadeC(col, -0.2), shadeC(col, 0.12)) },
  ] };
}
// scultura moderna: un anello rosso su un piedistallo di pietra
function ofSculpture(u, v) {
  return { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 12, draw() {
    const c = R_C, B = [u - 0.06, v - 0.06, u + 0.06, v + 0.06];
    for (const f of ['+u', '+v', '-u', '-v']) if (sbSeen(f)) lsQuad(f, B, agFaceSpan(f, B)[0], agFaceSpan(f, B)[1], 0, 2.5, ofFaceLit(f, B) ? '#d9d2c2' : '#b8b0a0');
    sbFill(c, [agP(B[0], B[1], 2.5), agP(B[2], B[1], 2.5), agP(B[2], B[3], 2.5), agP(B[0], B[3], 2.5)], '#e6dfd0');
    const p = agP(u, v, 7.2), k = 3.8;
    c.strokeStyle = '#a8231c'; c.lineWidth = 2.4; c.beginPath(); c.ellipse(p[0] + 0.3, p[1] + 0.2, k * 0.9, k, -0.5, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = '#e0453a'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(p[0], p[1], k * 0.9, k, -0.5, 0, Math.PI * 2); c.stroke();
    if (DETAIL) { c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(p[0], p[1], k * 0.9, k, -0.5, 3.6, 4.6); c.stroke(); }
  } };
}
const OF_WHITE = hflat('#f1f3f4', '#cfd5da', '#e4e8eb');
const OF_TEAL = '#1f8a8a';
// colore e marchio secondo quello che l'ufficio produce (OFFICE_PRODS in telecom.js); senza prodotto il verde acqua di sempre.
// Lo mette ofBrand all'inizio di ogni disegno (prod = b.prod, dal sesto parametro delle tre funzioni).
let OF_BR = { c: OF_TEAL, d: '#176b6b', p: null };
function ofBrand(prod) {
  const P = typeof OFFICE_PRODS !== 'undefined' && OFFICE_PRODS[prod];
  OF_BR = P ? { c: P.col, d: P.colD, p: prod } : { c: OF_TEAL, d: '#176b6b', p: null };
}

// ---- Palazzina di uffici 2x2 ----
// piano terra bianco con l'atrio vetrato (porta scorrevole davanti a u 0.5), tre piani a nastro di vetro, fascia color
// verde acqua in cima con la scritta, sul tetto vano scala, condizionatore, pannelli solari e antenna; davanti la
// piazzetta con le bici, il lampione e due posti auto.
function drawOfficeSmall(c, ax, ay, base, r, prod) {
  ofBrand(prod);
  agSet(c, ax, ay, base, r);
  const G = { l: '#86bfd2', r: '#5c8faa', hl: '#a2d0e0', hr: '#749fb9' };
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#cdc9bf');
  groundRect(c, ax, ay, base, [0.06, 1.48, 1.94, 1.95], r, '#dcd7cc');
  if (DETAIL) {
    for (let k = 1; k < 6; k++) groundLine(c, ax, ay, base, r, [[0.06, 1.48 + k * 0.08], [1.08, 1.48 + k * 0.08]], 'rgba(150,140,120,0.3)', 0.45);   // lastre
    for (const u of [1.17, 1.48, 1.79]) groundLine(c, ax, ay, base, r, [[u, 1.56], [u, 1.94]], 'rgba(255,255,255,0.85)', 0.6);   // posti auto
  }
  const B = [0.22, 0.24, 1.78, 1.4], HP = 10.5, HG = 28, TOP = HP + HG, word = lsWord('officeSmall');
  const ribs = OF_ALL.flatMap(f => { const [a, b] = agFaceSpan(f, B); return [1.6, 10.1, 18.6].map(z => ({ face: f, a: a + 0.05, b: b - 0.05, z0: z, z1: z + 5.4, color: G.l, paint: ofGlass(G) })); });
  const gwin = (f, a, b) => ({ face: f, a, b, z0: 2.2, z1: 7.8, color: G.l, paint: ofGlass(G) });
  drawParts2(c, ax, ay, base, r, [
    { group: [
      // piano terra
      { box: B, h: HP, col: OF_WHITE, doors: [
        { face: '+v', a: 0.3, b: 0.98, z0: 0.6, z1: 8.6, color: '#2c3a42', paint: ofLobby(OF_BR.c) },
        { face: '+v', a: 0.39, b: 0.61, z0: 0, z1: 7.2, color: '#a9d6ec', slide: true, over: true },   // porta scorrevole davanti all'atrio (over: sta sopra il vetro apposta)
        gwin('+v', 1.08, 1.72), gwin('+u', 0.3, 1.34), gwin('-u', 0.3, 1.34),
        gwin('-v', 0.28, 1.0), { face: '-v', a: 1.12, b: 1.3, z1: 7.2, color: '#5d6670', door: true, lamp: false }, gwin('-v', 1.4, 1.72)],
        after() { if (DETAIL) for (const f of OF_ALL) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, B); enLn(agFacePt(f, B, a, 9.2), agFacePt(f, B, b, 9.2), 'rgba(0,0,0,0.18)', 0.5); } } },
      // tre piani di vetro con i marcapiani bianchi e la fascia del marchio in cima
      { box: B, z: HP, h: HG, col: { l: G.l, r: G.r, t: '#8f979e', plain: true }, doors: ribs, after(bx, top) {
        ofBands(B, ofGaps([1.6, 10.1, 18.6], 5.4, 24, HP), '#f1f3f4', '#cfd5da');
        ofBands(B, [[HP + 24, TOP]], OF_BR.c, OF_BR.d);
        ofPiers(B, HP, HP + 24, 0.05, '#f1f3f4', '#cfd5da');
        ofMullions(B, HP + 1.6, HP + 24, 0.2);
        if (DETAIL) for (const f of ['+v', '-v']) lsLetters(f, B, 1.0 - word.length * 0.05, 1.0 + word.length * 0.05, TOP - 2, 2.2, word, '#ffffff');
        ofLogoOnFaces(B, TOP - 2, 0.55, '#ffffff', ['+u', '-u']);
        agFlatRoof(B, top, '#9aa1a9', '#eef1f3');
        hSolar(0.86, 0.86, 1.66, 1.3, TOP);
      } },
      { box: [0.34, 0.36, 0.72, 0.72], z: TOP, h: 6, col: OF_WHITE, doors: [{ face: '+u', a: 0.46, b: 0.62, z1: 5, color: '#5d6670' }, { face: '-u', a: 0.46, b: 0.62, z1: 5, color: '#5d6670' }],
        after(bx, top) { agFlatRoof([0.34, 0.36, 0.72, 0.72], top, '#a9b0b8', '#eef1f3'); } },   // vano scala
      ofHvac([1.18, 0.42, 1.62, 0.7], TOP),
      { box: [1.64, 0.32, 1.66, 0.34], z: TOP, h: 9, col: AGC.dark },   // antenna
    ] },
    ofCanopy(0.3, 1.4, 0.7, 1.6, 8.8, OF_BR.c),
    svBush(0.14, 1.62, 0.07), svBush(0.16, 1.88, 0.06), svBush(0.12, 0.6, 0.06), svBush(1.88, 0.62, 0.06),
    pbBikes(0.72, 1.0, 1.84),
    svLamp(1.04, 1.56, 13),
    agVehicle('car', 1.33, 1.75, true), agVehicle('car', 1.63, 1.75, true),
    parkBin(1.9, 0.18),
  ]);
}

// ---- Palazzo di uffici 3x2 ----
// lastra di vetro di nove piani sopra l'atrio vetrato rientrato (porta a u 1.5), torre delle scale di pietra sul lato
// destro, più alta, con il marchio in cima; davanti la piazza con la fontana, le bandiere, gli alberi e un'auto.
function drawOfficeMid(c, ax, ay, base, r, prod) { ofBrand(prod); withRotRect(3, 2, () => drawOfficeMid32(c, ax, ay, base, r)); }
function drawOfficeMid32(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const G = { l: '#7fb4cf', r: '#557f9e', hl: '#9ccbe0', hr: '#6b94b0' };
  const STONE = hflat('#e3dac7', '#c3b8a1', '#d6ccb8');
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#cfcbc1');
  groundRect(c, ax, ay, base, [0.06, 1.34, 2.94, 1.95], r, '#ddd8cc');
  if (DETAIL) {
    for (let k = 1; k < 8; k++) groundLine(c, ax, ay, base, r, [[0.06, 1.34 + k * 0.075], [2.94, 1.34 + k * 0.075]], 'rgba(150,140,120,0.25)', 0.45);
    groundLine(c, ax, ay, base, r, [[1.3, 1.34], [1.3, 1.95]], 'rgba(120,110,95,0.35)', 0.6); groundLine(c, ax, ay, base, r, [[1.7, 1.34], [1.7, 1.95]], 'rgba(120,110,95,0.35)', 0.6);
  }
  const LB = [0.44, 0.36, 2.14, 1.16], SL = [0.32, 0.26, 2.22, 1.26], CO = [2.22, 0.26, 2.74, 1.26];
  const Z0 = 12, HS = 64, TOPS = Z0 + HS, HC = 88;
  const FL = []; for (let k = 0; k < 8; k++) FL.push(2 + k * 7);   // piani (quote relative alla lastra), fascia del marchio da 57.5
  const ribs = OF_ALL.flatMap(f => { const [a, b] = agFaceSpan(f, SL); return FL.map(z => ({ face: f, a: a + 0.04, b: b - 0.04, z0: z, z1: z + 5, color: G.l, paint: ofGlass(G) })); });
  const slits = [];
  for (let k = 0; k < 11; k++) {
    const z = 2.5 + k * 7;
    slits.push(...['+v', '-v'].map(f => ({ face: f, a: 2.44, b: 2.52, z0: z, z1: z + 4.2, color: '#7fa8c0', win: true })));
    slits.push(...['+u', '-u'].map(f => ({ face: f, a: 0.7, b: 0.82, z0: z, z1: z + 4.2, color: '#7fa8c0', win: true })));
  }
  drawParts2(c, ax, ay, base, r, [
    { group: [
      // atrio vetrato rientrato sotto la lastra
      { box: LB, h: Z0, col: hflat('#3a4c56', '#2c3a42', '#8f979e'), doors: [
        { face: '+v', a: 0.52, b: 2.06, z0: 0.5, z1: 10.5, color: '#2c3a42', paint: ofLobby(OF_BR.c) },
        { face: '+v', a: 1.38, b: 1.62, z0: 0, z1: 8, color: '#a9d6ec', slide: true, over: true },
        { face: '-v', a: 0.52, b: 2.06, z0: 0.5, z1: 10.5, color: '#2c3a42', paint: ofLobby('#5d6670') },
        { face: '-u', a: 0.44, b: 1.08, z0: 0.5, z1: 10.5, color: '#2c3a42', paint: ofLobby('#5d6670') }] },
      // lastra di vetro con i marcapiani e la fascia del marchio in cima
      { box: SL, z: Z0, h: HS, col: { l: G.l, r: G.r, t: '#8f979e', plain: true }, doors: ribs, after(bx, top) {
        ofBands(SL, ofGaps(FL, 5, 57.5, Z0), '#eef1f3', '#c9d0d6');
        ofBands(SL, [[Z0 + 57.5, TOPS]], OF_BR.c, OF_BR.d);
        ofPiers(SL, Z0, Z0 + 57.5, 0.04, '#eef1f3', '#c9d0d6');
        ofMullions(SL, Z0, Z0 + 57.5, 0.19);
        ofLogoOnFaces(SL, Z0 + 60.5, 0.6, '#ffffff', ['+u', '-u']);
        if (DETAIL) for (const f of ['+v', '-v']) for (let k = 0; k < 9; k++) lsQuad(f, SL, 0.46 + k * 0.2, 0.52 + k * 0.2, Z0 + 59.2, Z0 + 61.8, 'rgba(255,255,255,0.85)');   // luci sulla fascia
        agFlatRoof(SL, top, '#8f979e', '#eef1f3');
      } },
      ofHvac([0.55, 0.45, 1.05, 0.8], TOPS, 5),
      ofHvac([1.2, 0.45, 1.5, 0.7], TOPS, 3),
      { box: [1.0, 0.92, 1.7, 1.1], z: TOPS, h: 1.2, col: hflat('#bfe3f2', '#8fb9cc', '#cfeaf5') },   // lucernario dell'ultimo piano
      { box: [1.82, 0.5, 1.85, 0.53], z: TOPS, h: 14, col: AGC.dark, after() {   // antenna con la luce rossa
        if (!DETAIL) return; const p = agP(1.835, 0.515, TOPS + 14.5); R_C.fillStyle = '#ff3a2a'; R_C.beginPath(); R_C.arc(p[0], p[1], 0.9, 0, Math.PI * 2); R_C.fill();
      } },
    ] },
    // torre delle scale di pietra con le finestre strette e il marchio in cima
    { group: [
      { box: CO, h: HC, col: STONE, doors: [
        ...slits,
        { face: '-v', a: 2.3, b: 2.62, z1: 9, color: '#6a6f77', paint(c2, P, q) { sbFill(c2, q, '#6a6f77'); if (DETAIL) for (let k = 1; k < 7; k++) aline(c2, P(0, k / 7), P(1, k / 7), '#4f545b', 1, 0.5); } },   // portone di carico
        ...['+v', '-v'].map(f => ({ face: f, a: CO[0], b: CO[2], z0: 79, z1: 86, color: OF_BR.c })),
        ...['+u', '-u'].map(f => ({ face: f, a: CO[1], b: CO[3], z0: 79, z1: 86, color: OF_BR.c }))],
        after(bx, top) {
          ofLogoOnFaces(CO, 82.5, 0.75, '#ffffff');
          if (DETAIL) for (const f of OF_ALL) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, CO); for (let z = 7; z < 78; z += 7) enLn(agFacePt(f, CO, a, z), agFacePt(f, CO, b, z), 'rgba(120,100,70,0.25)', 0.45); }
          agFlatRoof(CO, top, '#a9a294', '#efe7d4');
        } },
      { box: [2.32, 0.5, 2.62, 0.8], z: HC, h: 4, col: STONE },   // locale macchine dell'ascensore
    ] },
    ofCanopy(1.16, 1.26, 1.84, 1.5, 10, OF_BR.c),
    fountainPart(c, ax, ay, base, 0.74, 1.64, 0.19, 1),
    bench(0.42, 1.34, true), bench(1.06, 1.88, true),
    partTree(c, ax, ay, base, 0.2, 1.8, ax), partTree(c, ax, ay, base, 2.8, 1.8, ay),
    pbFlag(2.3, 1.42, 22, ['#1f8a8a', '#ffffff']), pbFlag(2.46, 1.42, 22, ['#ffffff', '#1f8a8a']), pbFlag(2.62, 1.42, 22, ['#1f8a8a', '#ffffff']),
    agVehicle('car', 2.16, 1.8, false),
    svLamp(0.98, 1.42, 14), svLamp(2.02, 1.42, 14),
    parkBin(0.1, 0.16), parkBin(2.9, 0.16),
  ]);
}

// ---- Grattacielo 3x3 ----
// al centro del lotto e uguale da tutti i lati (come il grattacielo di lusso): zoccolo di pietra e vetro con l'atrio
// (porta girevole a u 1.5), torre di vetro blu con le lesene d'acciaio agli angoli, un rientro, la lanterna in cima
// con la fascia di luce e il marchio, la guglia con la luce rossa. Piazza con la fontana, la scultura, gli alberi negli
// angoli e le siepi sui lati.
function drawOfficeTower(c, ax, ay, base, r, prod) { ofBrand(prod); withRotSize(3, () => drawOfficeTower3(c, ax, ay, base, r)); }
function drawOfficeTower3(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const G = { l: '#6fa3cc', r: '#466f99', hl: '#8cbde0', hr: '#5a85ad' };
  const STONE = hflat('#e6dfd0', '#c6bca8', '#d8d0bf');
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 2.97], r, '#d4d0c6');
  groundRect(c, ax, ay, base, [0.3, 0.26, 2.7, 2.6], r, '#c2bdb1');   // marciapiede intorno allo zoccolo
  groundRect(c, ax, ay, base, [0.06, 2.6, 2.94, 2.95], r, '#e2ddd1');  // piazza davanti
  if (DETAIL) {
    for (let k = 1; k < 5; k++) groundLine(c, ax, ay, base, r, [[0.06, 2.6 + k * 0.07], [2.94, 2.6 + k * 0.07]], 'rgba(150,140,120,0.28)', 0.45);
    for (const u of [1.25, 1.75]) groundLine(c, ax, ay, base, r, [[u, 2.6], [u, 2.95]], 'rgba(120,110,95,0.4)', 0.6);
  }
  const PD = [0.42, 0.38, 2.58, 2.48], T1 = [0.7, 0.64, 2.3, 2.22], T2 = [0.84, 0.78, 2.16, 2.08], T3 = [0.98, 0.92, 2.02, 1.94];
  const HP = 16, Z1 = HP, H1 = 98, Z2 = Z1 + H1, H2 = 22, Z3 = Z2 + H2, H3 = 14, Z4 = Z3 + H3;
  const FL1 = []; for (let k = 0; k < 13; k++) FL1.push(1.4 + k * 7.5);
  const FL2 = [1.4, 8.9, 16.4];
  const ribs = (B, list) => OF_ALL.flatMap(f => { const [a, b] = agFaceSpan(f, B); return list.map(z => ({ face: f, a: a + 0.09, b: b - 0.09, z0: z, z1: z + 5.4, color: G.l, paint: ofGlass(G, 0.2) })); });
  const pgl = (f, a, b) => ({ face: f, a, b, z0: 1.5, z1: 13, color: G.l, paint: ofGlass(G, 0.3) });
  drawParts2(c, ax, ay, base, r, [
    { group: [
      // zoccolo: due piani di vetro alti tra pilastri di pietra, atrio con la porta girevole davanti
      { box: PD, h: HP, col: STONE, doors: [
        { face: '+v', a: 0.98, b: 2.02, z0: 0.6, z1: 13, color: '#2c3a42', paint: ofLobby(OF_BR.c) },
        { face: '+v', a: 1.36, b: 1.64, z0: 0, z1: 8.5, color: '#a9d6ec', slide: true, over: true },
        pgl('+v', 0.5, 0.9), pgl('+v', 2.1, 2.5),
        pgl('-v', 0.5, 1.2), { face: '-v', a: 1.38, b: 1.62, z1: 8.5, color: '#5d6670', door: true, lamp: false }, pgl('-v', 1.8, 2.5),
        pgl('+u', 0.46, 1.08), pgl('+u', 1.16, 1.7), pgl('+u', 1.78, 2.4),
        pgl('-u', 0.46, 1.08), pgl('-u', 1.16, 1.7), pgl('-u', 1.78, 2.4)],
        after(bx, top) {
          agFlatRoof(PD, top, '#a9a294', '#efe7d4');
          if (DETAIL) for (const f of OF_ALL) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, PD); enLn(agFacePt(f, PD, a, 14.2), agFacePt(f, PD, b, 14.2), 'rgba(120,100,70,0.3)', 0.5); }
        } },
      // torre
      { box: T1, z: Z1, h: H1, col: { l: G.l, r: G.r, t: '#7d8790', plain: true }, doors: ribs(T1, FL1), after(bx, top) {
        ofBands(T1, ofGaps(FL1, 5.4, H1, Z1), '#e9eef2', '#bcc6ce');
        ofMullions(T1, Z1, Z1 + H1, 0.2, 'rgba(225,235,242,0.6)');
        ofPiers(T1, Z1, Z1 + H1, 0.07, '#f4f6f7', '#c7cfd6');
        agFlatRoof(T1, top, '#7d8790', '#e9eef2');
      } },
      // rientro: tre piani più stretti
      { box: T2, z: Z2, h: H2, col: { l: G.l, r: G.r, t: '#7d8790', plain: true }, doors: ribs(T2, FL2), after(bx, top) {
        ofBands(T2, ofGaps(FL2, 5.4, H2, Z2), '#e9eef2', '#bcc6ce');
        ofMullions(T2, Z2, Z2 + H2, 0.2, 'rgba(225,235,242,0.6)');
        ofPiers(T2, Z2, Z2 + H2, 0.06, '#f4f6f7', '#c7cfd6');
        agFlatRoof(T2, top, '#7d8790', '#e9eef2');
      } },
      // lanterna in cima: vetro chiaro con le alette, la fascia di luce e il marchio su ogni lato
      { box: T3, z: Z3, h: H3, col: hflat('#a9cde6', '#7fa6c6', '#c9d6df'), doors: OF_ALL.map(f => { const [a, b] = agFaceSpan(f, T3); return { face: f, a, b, z0: 10.6, z1: 12.8, color: '#5fe0e0', paint(c2, P, q) { sbFill(c2, q, (OF_BR.p && OF_NIGHT[OF_BR.p]) || '#4fd2d4'); winGlow(c2, q, true); } }; }),
        after(bx, top) {
          if (DETAIL) for (const f of OF_ALL) if (sbSeen(f)) { const [a, b] = agFaceSpan(f, T3); for (let t = a + 0.09; t < b - 0.04; t += 0.09) enLn(agFacePt(f, T3, t, Z3), agFacePt(f, T3, t, Z3 + 10.6), 'rgba(250,252,255,0.75)', 0.5); }
          ofLogoOnFaces(T3, Z3 + 5.6, 1.5, OF_BR.c);
          agFlatRoof(T3, top, '#6f7a84', '#e9eef2');
        } },
      // cornice che sporge sopra la lanterna, poi la guglia con la luce rossa in punta
      { box: [0.93, 0.85, 2.07, 1.99], z: Z4, h: 1.4, col: hflat('#f1f3f4', '#cfd5da', '#e4e8eb'), after(bx, top) { agFlatRoof([0.93, 0.85, 2.07, 1.99], top, '#6f7a84', '#f4f6f7'); } },
      { box: [1.46, 1.39, 1.54, 1.47], z: Z4 + 1.4, h: 6, col: hflat('#c8cdd2', '#9aa1a9', '#dfe3e6') },
      { box: [1.485, 1.415, 1.515, 1.445], z: Z4 + 7.4, h: 24, col: hflat('#d6dade', '#a9b0b8', '#eef0f2'), after() {
        if (!DETAIL) return; const p = agP(1.5, 1.43, Z4 + 32); R_C.fillStyle = '#ff3a2a'; R_C.beginPath(); R_C.arc(p[0], p[1], 1.1, 0, Math.PI * 2); R_C.fill();
      } },
    ] },
    ofCanopy(1.06, 2.48, 1.94, 2.74, 12.5, OF_BR.c),
    // piazza: fontana, scultura, alberi negli angoli, siepi sui lati, panchine e lampioni
    fountainPart(c, ax, ay, base, 0.62, 2.76, 0.15, 1),
    ofSculpture(2.14, 2.8),
    partTree(c, ax, ay, base, 0.18, 0.18, ax), partTree(c, ax, ay, base, 2.82, 0.18, ay),
    partTree(c, ax, ay, base, 0.18, 2.8, ax + 1), partTree(c, ax, ay, base, 2.82, 2.8, ay + 1),
    hedge(0.08, 0.52, 0.16, 2.44), hedge(2.84, 0.52, 2.92, 2.44),
    bench(0.95, 2.86, true), bench(2.42, 2.88, true),
    svLamp(0.38, 2.52, 15), svLamp(2.62, 2.52, 15),
    parkBin(1.5, 0.16),
  ]);
}

// di notte (daynight.js, nightComposite): la fascia della lanterna del grattacielo si accende color verde acqua, con un
// alone, e la luce rossa in cima alla guglia brilla (ferme: niente lampeggio, così di notte il gioco fermo non si ridisegna)
const OF_NIGHT = { software: '#8f9bff', telecom: '#ffb15a', finance: '#ffd966', media: '#ff7ac0' };
function officeNightGlow(c, T, z, k, W, H, gl) {
  if (z < 0.5) return;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'officeTower' || b.build || b.fire) continue;
    const base = game.map[b.ay][b.ax].elev, P = (u, v, h) => { const q = iso(b.ax, b.ay, u, v, h); return [q[0] * z + T.e, q[1] * z + T.f]; };
    const m = P(1.5, 1.42, base + 148 / STEP);
    if (m[0] < -60 * z || m[0] > W + 60 * z || m[1] < -60 * z || m[1] > H + 220 * z) continue;
    const mw = iso(b.ax, b.ay, 1.5, 1.42, base + 148 / STEP);
    if (nightHidden(mw[0], mw[1], b.ax + b.ay + 4)) continue;
    const rb = withRotSize(3, () => rotBox([0.98, 0.92, 2.02, 1.94], b.rot || 0)), zb = base + 146.6 / STEP, zt = base + 148.8 / STEP;
    c.globalAlpha = 0.9 * k; c.fillStyle = OF_NIGHT[b.prod] || '#2fe6e8';   // del colore del prodotto (telecom.js)
    for (const [p0, p1] of [[[rb[0], rb[3]], [rb[2], rb[3]]], [[rb[2], rb[3]], [rb[2], rb[1]]]]) {
      const q = [P(p0[0], p0[1], zb), P(p1[0], p1[1], zb), P(p1[0], p1[1], zt), P(p0[0], p0[1], zt)];
      c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    }
    if (gl) { c.globalAlpha = 0.28 * k; const s = 22 * z; c.drawImage(gl, m[0] - s, m[1] - s * 0.6, 2 * s, 1.2 * s); }
    const red = typeof nightRedSprite === 'function' ? nightRedSprite() : null, t = P(1.5, 1.43, base + 182 / STEP);
    if (red) { c.globalAlpha = 0.95 * k; const s = 4 * z; c.drawImage(red, t[0] - s, t[1] - s, 2 * s, 2 * s); }
  }
}

