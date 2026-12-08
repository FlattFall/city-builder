// ---------- Campetto da calcio (richiesta dell'utente del 07/12: "non uno stadio, un campetto") ----------
// Campo di quartiere 3x2: fondo (erba, terra battuta o sintetico), linee bianche, due porte piccole con la rete,
// recinzione a maglie (alta dietro le porte, bassa sui lati lunghi, con il cancelletto) e due panchine.
// Come i parchi: niente lavoratori né strada (infra, green). Le case entro SPORT.pitch.radius tile sono più
// felici (+happy, fattore a parte: si somma al parco). Con gente vicino ci giocano dei ragazzi (b.players,
// da 2 a 10, rifatto in updatePitches): corrono, i portieri si spostano davanti alla porta, la palla passa
// dall'uno all'altro.
const SPORT = { pitch: { radius: 10, happy: 5, perPlayer: 8, maxPlayers: 10 } };
const PITCH_LOOKS = [
  { name: 'Erba', grass: '#6fbd57', a: '#4f9a44', b: '#5aa84e', line: '#f2f2f2', fence: '#2f5a3c', mesh: 'rgba(40,80,55,0.22)', wear: '#a3a865' },
  { name: 'Terra battuta', grass: '#86ad58', a: '#c49a62', b: '#c49a62', line: '#f4ecd8', fence: '#6a6e74', mesh: 'rgba(80,85,92,0.22)', wear: '#b08752' },
  { name: 'Sintetico', grass: '#6fbd57', band: '#3a6fb0', a: '#2fae4a', b: '#3abb55', line: '#ffffff', fence: '#2f4f8a', mesh: 'rgba(40,70,130,0.22)' },
];
function pitchLook(b) { return ((b && b.variant) | 0) % PITCH_LOOKS.length; }
// quanti aspetti ha un edificio "verde" (parchi 5, campetto 3): game.js li usa per l'aspetto del prossimo
function variantsOf(kind) { return kind === 'pitch' ? PITCH_LOOKS.length : PARK_VARIANTS; }

// ragazzi che giocano: secondo gli abitanti delle case vicine (ogni 2 s, da updateHappiness)
function updatePitches(all) {
  const S = SPORT.pitch;
  for (const p of all) {
    if (p.kind !== 'pitch') continue;
    let res = 0;
    for (const h of all) if (isHome(h) && (h.residents || 0) > 0 && distToBuilding(p, h.ax, h.ay) <= S.radius) res += h.residents;
    p.homesNear = res;
    p.players = res > 0 ? Math.min(S.maxPlayers, Math.max(2, 2 * Math.floor(res / (S.perPlayer * 2)))) : 0;
  }
}
// felicità: il campetto migliore entro il suo raggio
function sportHappy(h, ctx) {
  let best = 0;
  for (const p of ctx.sports || []) { const S = SPORT[p.kind]; if (S.happy > best && distToBuilding(p, h.ax, h.ay) <= S.radius) best = S.happy; }
  return best;
}

// pannello: case servite, ragazzi in campo, cambio del fondo
function pitchSection(box, b) {
  const S = SPORT[b.kind];
  const n = () => [...game.buildings.values()].filter(h => isHome(h) && distToBuilding(b, h.ax, h.ay) <= S.radius).length;
  box.appendChild(liveText('div', 'pnote', () => TR('Rende più felici le {n} case entro {r} tile (+{h}).', { n: n(), r: S.radius, h: S.happy })));
  box.appendChild(liveText('div', 'pnote', () => (b.players || 0) > 0 ? TR('In campo ci sono {n} ragazzi che giocano.', { n: b.players }) : TR('Nessuno gioca: costruisci delle case qui vicino.')));
  box.appendChild(el('div', 'pnote', TR('Si somma al parco: una casa può avere vicino tutti e due. Non servono lavoratori né strada.')));
  const L = pitchLook(b);
  const btn = el('button', 'pbuy', TR('Fondo: {name} ({n}/{m})', { name: TR(PITCH_LOOKS[L].name), n: L + 1, m: PITCH_LOOKS.length }));
  btn.addEventListener('click', () => { b.variant = (L + 1) % PITCH_LOOKS.length; game.dirty = true; renderPanel(); requestDraw(); });
  box.appendChild(btn);
}

// ---- disegno ----
function drawPitch(c, ax, ay, base, r, variant = 0, players = 0) { withRotRect(3, 2, () => drawPitch32(c, ax, ay, base, r, variant % PITCH_LOOKS.length, players)); }
function drawPitch32(c, ax, ay, base, r, V, players) {
  const K = PITCH_LOOKS[V];
  agSet(c, ax, ay, base, r);
  const P = (u, v, h) => { const q = rotUV(u, v, r); return iso(ax, ay, q[0], q[1], h); };
  // terreno: bordo d'erba, eventuale fascia (sintetico), fondo a strisce, zone consumate davanti alle porte
  groundPoly(c, ax, ay, base, r, [[0.04, 0.04], [2.96, 0.04], [2.96, 1.96], [0.04, 1.96]], K.grass);
  if (K.band) groundPoly(c, ax, ay, base, r, [[0.14, 0.14], [2.86, 0.14], [2.86, 1.86], [0.14, 1.86]], K.band);
  groundPoly(c, ax, ay, base, r, [[0.22, 0.22], [2.78, 0.22], [2.78, 1.78], [0.22, 1.78]], K.a);
  if (K.b !== K.a) for (let k = 1; k < 8; k += 2) { const u0 = 0.22 + k * (2.56 / 8); groundPoly(c, ax, ay, base, r, [[u0, 0.22], [u0 + 2.56 / 8, 0.22], [u0 + 2.56 / 8, 1.78], [u0, 1.78]], K.b); }
  if (K.wear) for (const u of [0.42, 2.58]) groundPoly(c, ax, ay, base, r, ellipsePts(u, 1.0, 0.13, 0.2, 14, 0.1), K.wear);
  if (V === 1 && DETAIL) for (let k = 0; k < 14; k++) {   // terra battuta: sassolini e ciuffi d'erba ai bordi
    const u = 0.25 + 2.5 * hash(ax + k, ay, 61), v = hash(ax, ay + k, 67) < 0.5 ? 0.25 + 0.1 * hash(k, ax, 71) : 1.65 + 0.1 * hash(k, ay, 73);
    const q = P(u, v, base); c.fillStyle = k % 3 ? '#9c7a4a' : '#6f9a48'; c.fillRect(q[0] - 0.5, q[1] - 0.4, 1, 0.8);
  }
  // linee: perimetro, metà campo, cerchio, aree, dischetti
  const LW = 0.65;
  groundLine(c, ax, ay, base, r, [[0.3, 0.3], [2.7, 0.3], [2.7, 1.7], [0.3, 1.7]], K.line, LW, true);
  groundLine(c, ax, ay, base, r, [[1.5, 0.3], [1.5, 1.7]], K.line, LW);
  groundLine(c, ax, ay, base, r, ellipsePts(1.5, 1.0, 0.22, 0.22, 20), K.line, LW, true);
  groundLine(c, ax, ay, base, r, [[0.3, 0.6], [0.64, 0.6], [0.64, 1.4], [0.3, 1.4]], K.line, LW);
  groundLine(c, ax, ay, base, r, [[2.7, 0.6], [2.36, 0.6], [2.36, 1.4], [2.7, 1.4]], K.line, LW);
  groundLine(c, ax, ay, base, r, [[0.3, 0.8], [0.42, 0.8], [0.42, 1.2], [0.3, 1.2]], K.line, LW);
  groundLine(c, ax, ay, base, r, [[2.7, 0.8], [2.58, 0.8], [2.58, 1.2], [2.7, 1.2]], K.line, LW);
  if (DETAIL) for (const u of [0.54, 1.5, 2.46]) { const q = P(u, 1.0, base); c.fillStyle = K.line; c.fillRect(q[0] - 0.6, q[1] - 0.35, 1.2, 0.7); }

  const parts = [];
  // porte con la rete (gruppo: rete, pali, traversa)
  const WHITE = { l: '#f8f6f0', r: '#dcd8cc', t: '#ffffff', plain: true };
  const goal = (u, dir) => {   // dir = verso dove va la rete (-1 verso u piccoli, +1 verso u grandi)
    const back = u + dir * 0.12, v0 = 0.84, v1 = 1.16, H = 4.5, uA = Math.min(u, back), uB = Math.max(u, back);
    const net = { box: [uA, v0, uB, v1], h: H, draw() {
      const zt = base + H / STEP, zb = base + 1.2 / STEP;   // rete che scende dalla traversa al bordo dietro, più bassa
      const face = (pts, a) => { c.fillStyle = 'rgba(255,255,255,' + a + ')'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
      const fr = [P(u, v0, zt), P(u, v1, zt)], bk = [P(back, v0, zb), P(back, v1, zb)], g = [P(back, v0, base), P(back, v1, base), P(u, v0, base), P(u, v1, base)];
      face([fr[0], fr[1], bk[1], bk[0]], 0.18);   // tetto inclinato
      face([bk[0], bk[1], g[1], g[0]], 0.22);     // fondo
      face([fr[0], bk[0], g[0], g[2]], 0.16);     // fianchi
      face([fr[1], bk[1], g[1], g[3]], 0.16);
      if (!DETAIL) return;
      for (let k = 1; k < 6; k++) { const v = v0 + (v1 - v0) * k / 6; aline(c, P(u, v, zt), P(back, v, zb), '#ffffff', 0.35); aline(c, P(back, v, zb), P(back, v, base), '#ffffff', 0.35); }
      for (let k = 1; k < 3; k++) { const f = k / 3; aline(c, P(back, v0, zb * (1 - f) + base * f), P(back, v1, zb * (1 - f) + base * f), '#ffffff', 0.35); }
    } };
    return { group: [net,
      { box: [u - 0.0125, v0 - 0.025, u + 0.0125, v0], h: H, col: WHITE }, { box: [u - 0.0125, v1, u + 0.0125, v1 + 0.025], h: H, col: WHITE },
      { box: [u - 0.0125, v0 - 0.025, u + 0.0125, v1 + 0.025], h: 0.5, z: H, col: WHITE }] };
  };
  parts.push(goal(0.3, -1), goal(2.7, 1));
  // recinzione: rete alta dietro le porte, bassa sui lati lunghi, cancelletto davanti
  const fence = (u0, v0, u1, v1, H) => {
    const alongU = Math.abs(u1 - u0) > Math.abs(v1 - v0), T = 0.02;
    return { box: alongU ? [u0, v0 - T, u1, v0 + T] : [u0 - T, v0, u0 + T, v1], h: H, draw() {
      const zt = base + H / STEP, L = Math.hypot(u1 - u0, v1 - v0);
      const at = (f, h) => P(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f, h);
      c.fillStyle = K.mesh; c.beginPath(); const q = [at(0, base), at(1, base), at(1, zt), at(0, zt)];
      q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
      if (DETAIL) {   // maglie a rombi
        const n = Math.max(2, Math.round(L / 0.09)), dz = (zt - base);
        for (let k = -2; k <= n; k++) {
          const f0 = k / n, f1 = (k + 2) / n;
          const cl = (f, h) => { const g = Math.max(0, Math.min(1, f)), hh = f < 0 ? base + dz * (-f / (f1 - f0)) : f > 1 ? zt - dz * ((f - 1) / (f1 - f0)) : h; return at(g, hh); };
          aline(c, cl(f0, base), cl(f1, zt), K.fence, 0.3); aline(c, cl(f0, zt), cl(f1, base), K.fence, 0.3);
        }
      }
      const posts = Math.max(1, Math.round(L / 0.45));
      c.strokeStyle = K.fence; c.lineWidth = 0.75;
      c.beginPath();
      for (let k = 0; k <= posts; k++) { const a = at(k / posts, base), b = at(k / posts, zt + 0.15 / STEP); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      const t0 = at(0, zt), t1 = at(1, zt); c.moveTo(t0[0], t0[1]); c.lineTo(t1[0], t1[1]);
      c.stroke();
    } };
  };
  const HI = 9, LO = 3.5;
  parts.push(fence(0.1, 0.1, 0.1, 1.9, HI), fence(2.9, 0.1, 2.9, 1.9, HI));
  parts.push(fence(0.1, 0.1, 2.9, 0.1, LO));
  parts.push(fence(0.1, 1.9, 1.34, 1.9, LO), fence(1.66, 1.9, 2.9, 1.9, LO));   // cancelletto aperto in mezzo
  // panchine coperte delle squadre: parete di fondo, sedili blu, tettoia di plexiglas
  const SEAT = { l: '#3f6fd9', r: '#2f55b0', t: '#5a86e8', plain: true }, LEG = { l: '#4a4a52', r: '#3a3a40', t: '#5a5a62', plain: true };
  for (const u of [0.8, 2.2]) parts.push({ group: [
    { box: [u - 0.2, 1.84, u + 0.2, 1.87], h: 5, col: hflat('#d8dce2', '#b4bac2', '#eef0f3') },
    ...[-0.15, -0.05, 0.05, 0.15].map(d => ({ box: [u + d - 0.035, 1.79, u + d + 0.035, 1.84], h: 1.8, col: SEAT })),
    { box: [u - 0.2, 1.74, u - 0.185, 1.76], h: 5, col: LEG }, { box: [u + 0.185, 1.74, u + 0.2, 1.76], h: 5, col: LEG },
    { box: [u - 0.21, 1.72, u + 0.21, 1.87], h: 0.4, z: 5, draw() {
      const q = [agP(u - 0.21, 1.72, 5.4), agP(u + 0.21, 1.72, 5.4), agP(u + 0.21, 1.87, 6), agP(u - 0.21, 1.87, 6)];
      sbFill(c, q, 'rgba(190,225,245,0.55)'); if (DETAIL) { enLn(q[0], q[1], '#9aa1a9', 0.5); enLn(q[1], q[2], '#9aa1a9', 0.4); enLn(q[3], q[0], '#9aa1a9', 0.4); }
    } },
  ] });
  // borsa dei palloni, borracce e birilli accanto alla panchina
  parts.push({ box: [1.06, 1.76, 1.14, 1.84], h: 2.5, draw() {
    const g = agP(1.1, 1.8, 0); c.fillStyle = '#2a2a30'; c.beginPath(); c.ellipse(g[0], g[1] - 1.2, 1.6, 1.4, 0, 0, Math.PI * 2); c.fill();
    if (!DETAIL) return;
    for (const [dx, dy] of [[-0.6, -2], [0.5, -2.2], [0, -2.7]]) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(g[0] + dx, g[1] + dy, 0.6, 0, Math.PI * 2); c.fill(); }
    for (const [dx, col] of [[2.6, '#3f9ad9'], [3.4, '#f2c230']]) { c.fillStyle = col; c.fillRect(g[0] + dx - 0.35, g[1] - 1.6, 0.7, 1.6); }
  } });
  for (const u of [1.9, 1.98]) parts.push({ box: [u - 0.015, 1.78, u + 0.015, 1.81], h: 1.5, draw() { const g = agP(u, 1.795, 0); c.fillStyle = '#ff7a1a'; c.beginPath(); c.moveTo(g[0] - 0.8, g[1]); c.lineTo(g[0] + 0.8, g[1]); c.lineTo(g[0], g[1] - 1.8); c.closePath(); c.fill(); } });
  // bandierine d'angolo
  for (const [u, v] of [[0.3, 0.3], [2.7, 0.3], [0.3, 1.7], [2.7, 1.7]]) parts.push({ box: [u - 0.01, v - 0.01, u + 0.01, v + 0.01], h: 4, draw() {
    const a = agP(u, v, 0), b = agP(u, v, 4); enLn(a, b, '#f4f4f4', 0.45); c.fillStyle = V === 2 ? '#3f6fd9' : '#f2c230';
    animSeen = true; const w = Math.sin(animT * 4 + u * 3) * 0.4;
    c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0] + 2, b[1] + 0.6 + w); c.lineTo(b[0], b[1] + 1.4); c.closePath(); c.fill();
  } });
  // tabellone sul retro, sopra la recinzione
  parts.push({ group: [
    { box: [1.36, 0.04, 1.39, 0.07], h: 9.5, col: LEG }, { box: [1.61, 0.04, 1.64, 0.07], h: 9.5, col: LEG },
    { box: [1.32, 0.03, 1.68, 0.08], h: 3.6, z: 9.5, col: hflat('#2a2d33', '#1e2126', '#3a3e45'), after() {
      if (!DETAIL) return;
      const f = sbSeen('+v') ? '+v' : '-v', B = [1.32, 0.03, 1.68, 0.08], k = f === '+v' ? 1 : -1;
      const dig = (t, col) => { const p = agFacePt(f, B, t, 11.3); c.fillStyle = col; c.fillRect(p[0] - 0.6, p[1] - 1, 1.2, 2); c.fillStyle = '#2a2d33'; c.fillRect(p[0] - 0.25, p[1] - 0.7, 0.5, 0.5); c.fillRect(p[0] - 0.25, p[1] + 0.2, 0.5, 0.5); };
      dig(1.5 - 0.09 * k, '#ffb020'); dig(1.5 + 0.09 * k, '#ffb020');
      const m = agFacePt(f, B, 1.5, 11.3); c.fillStyle = '#ffffff'; c.fillRect(m[0] - 0.4, m[1] - 0.2, 0.8, 0.4);
      const a = agFacePt(f, B, 1.5 - 0.15 * k, 12.7), b = agFacePt(f, B, 1.5 + 0.15 * k, 12.7); enLn(a, b, '#e0453a', 0.5);
    } },
  ] });
  // torri dei fari negli angoli: palo, scaletta, piattaforma e il pannello dei fari girato verso il campo
  for (const [u, v] of [[0.05, 0.05], [2.95, 0.05], [0.05, 1.95], [2.95, 1.95]]) parts.push({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 28, draw() {
    const a = agP(u, v, 0), t = agP(u, v, 24), du = u < 1.5 ? 1 : -1, dv = v < 1 ? 1 : -1;
    c.fillStyle = '#8f9196'; c.fillRect(a[0] - 1.2, a[1] - 1, 2.4, 1.2);
    enLn(a, t, '#9aa1a9', 1.2); enLn([a[0] + 0.5, a[1]], [t[0] + 0.5, t[1]], '#c9cdd1', 0.4);
    void du; void dv;
    c.fillStyle = '#3a3e45'; c.fillRect(t[0] - 3.2, t[1] - 4.6, 6.4, 4.8); c.fillStyle = '#5a5f67'; c.fillRect(t[0] - 3.2, t[1] - 4.6, 6.4, 0.6);
    if (DETAIL) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { c.fillStyle = '#fff6cf'; c.beginPath(); c.arc(t[0] - 2 + i * 2, t[1] - 3.2 + j * 2, 0.8, 0, Math.PI * 2); c.fill(); }
    enLn(t, [t[0], t[1] + 0.1], '#9aa1a9', 0.5);
  } });
  // ragazzi che giocano e la palla
  if (players > 0 && DETAIL) {
    animSeen = true;
    const t = animT, pos = [];
    for (let i = 0; i < players; i++) {
      const team = i % 2;
      let u, v;
      if (i < 2) { u = team ? 2.56 : 0.44; v = 1 + 0.16 * Math.sin(t * 1.3 + i * 2); }   // portieri
      else {
        const cu = 0.75 + 1.5 * hash(ax + i, ay, 81), cv = 0.55 + 0.9 * hash(ax, ay + i, 83), w = 0.5 + 0.4 * hash(i, ax, 87);
        u = Math.max(0.5, Math.min(2.5, cu + 0.32 * Math.sin(t * w + i))); v = Math.max(0.42, Math.min(1.58, cv + 0.24 * Math.sin(t * w * 1.3 + i * 1.7)));
      }
      pos.push([u, v]);
      const kid = i, tm = team;
      parts.push({ box: [u - 0.05, v - 0.05, u + 0.05, v + 0.05], h: 5, draw() { drawPitchKid(c, P(u, v, base), kid, tm, t); } });
    }
    // palla: passa da un ragazzo all'altro, alzandosi un po'
    const T = 1.1, k = Math.floor(t / T), f = (t / T) % 1;
    const A = pos[(k * 7) % players], B = pos[((k + 1) * 7) % players];   // 7 e il numero di ragazzi (pari, max 10) non hanno divisori comuni: ogni passaggio va a un altro
    const bu = A[0] + (B[0] - A[0]) * f, bv = A[1] + (B[1] - A[1]) * f, hz = Math.sin(Math.PI * f) * 3;
    parts.push({ box: [bu - 0.03, bv - 0.03, bu + 0.03, bv + 0.03], h: 3, draw() {
      const g = P(bu, bv, base);
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(g[0], g[1], 0.9, 0.45, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(g[0], g[1] - 0.8 - hz, 0.8, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2a2a30'; c.fillRect(g[0] - 0.3, g[1] - 1.1 - hz, 0.6, 0.6);
    } });
  }
  drawParts2(c, ax, ay, base, r, parts);
}
const KID_SKIN = ['#f1c7a3', '#d9a27a', '#a8714a', '#6e4a30', '#f6d2b5'];
const KID_HAIR = ['#3a2a1e', '#6a4a2a', '#1e1a18', '#c99a4a', '#8a3a1e'];
// ragazzo in maglietta da calcio (portieri gialli), più piccolo dei passanti; gambe e braccia che corrono
function drawPitchKid(c, p, i, team, t) {
  const [x, y] = p;
  const keeper = i < 2;
  const shirt = keeper ? '#f2c230' : team ? '#3f6fd9' : '#e0453a', shorts = keeper ? '#2a2a30' : team ? '#1f2f5a' : '#f2f2f2';
  const skin = KID_SKIN[i % KID_SKIN.length], hair = KID_HAIR[(i * 3) % KID_HAIR.length];
  const sw = Math.sin(t * (keeper ? 6 : 11) + i * 1.9);
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x, y, 1.3, 0.65, 0, 0, Math.PI * 2); c.fill();
  c.lineCap = 'round';
  c.strokeStyle = skin; c.lineWidth = 0.65;   // gambe
  c.beginPath(); c.moveTo(x - 0.3, y - 1.6); c.lineTo(x - 0.3 + sw * 0.6, y - 0.15); c.moveTo(x + 0.3, y - 1.6); c.lineTo(x + 0.3 - sw * 0.6, y - 0.15); c.stroke();
  c.fillStyle = '#2a2a30'; c.fillRect(x - 0.3 + sw * 0.6 - 0.4, y - 0.4, 0.8, 0.45); c.fillRect(x + 0.3 - sw * 0.6 - 0.4, y - 0.4, 0.8, 0.45);   // scarpe
  c.fillStyle = shorts; c.fillRect(x - 0.7, y - 2.05, 1.4, 0.65);
  c.strokeStyle = skin; c.lineWidth = 0.45;   // braccia
  c.beginPath(); c.moveTo(x - 0.75, y - 3.1); c.lineTo(x - 0.95 - sw * 0.4, y - 1.9); c.moveTo(x + 0.75, y - 3.1); c.lineTo(x + 0.95 + sw * 0.4, y - 1.9); c.stroke();
  c.fillStyle = shirt; c.beginPath(); c.moveTo(x - 0.8, y - 3.4); c.lineTo(x + 0.8, y - 3.4); c.lineTo(x + 0.7, y - 1.9); c.lineTo(x - 0.7, y - 1.9); c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(x, y - 3.4, 0.8, 1.5);
  if (!keeper) { c.fillStyle = '#ffffff'; c.fillRect(x - 0.25, y - 3.05, 0.5, 0.75); }   // numero sulla maglia
  c.fillStyle = skin; c.beginPath(); c.arc(x, y - 4.05, 0.65, 0, Math.PI * 2); c.fill();
  c.fillStyle = hair; c.beginPath(); c.arc(x, y - 4.2, 0.67, Math.PI, Math.PI * 2); c.fill();
  c.lineCap = 'butt';
}
