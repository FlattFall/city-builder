// ---------- Icone dei pulsanti in alto (richiesta dell'utente: niente emoji, icone disegnate nello stile del gioco) ----------
// Manuale, sottosuolo, traffico, produzione, progressi, menu, musica, schermo intero e velocità. Sul computer icona + scritta, sul telefono solo l'icona (style.css: body.touch .tlabel).
const TOP_ICONS = {};
// (09/12, l'utente: "non le voglio in pixel art, le voglio normali e belle") disegnate lisce a 64x64 con sfumature,
// luci e ombre morbide, mostrate a 18-20 px
function topIcon(draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  c.lineJoin = c.lineCap = 'round';
  draw(c);
  return cv.toDataURL();
}
(() => {
  const lin = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col)); return g; };
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const shadow = (c, on) => { if (on) { c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 4; c.shadowOffsetY = 2; } else { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0; } };
  const shine = (c, x, y, w, h, r) => { c.save(); rr(c, x, y, w, h * 0.45, r); c.fillStyle = 'rgba(255,255,255,0.28)'; c.fill(); c.restore(); };

  // manuale: libro aperto con le pagine scritte e il segnalibro rosso
  TOP_ICONS.manual = topIcon(c => {
    shadow(c, true);
    c.fillStyle = lin(c, 0, 12, 0, 56, ['#3a6fd8', '#24459a']);
    c.beginPath(); c.moveTo(4, 14); c.quadraticCurveTo(18, 8, 32, 14); c.quadraticCurveTo(46, 8, 60, 14); c.lineTo(60, 54); c.quadraticCurveTo(46, 48, 32, 55); c.quadraticCurveTo(18, 48, 4, 54); c.closePath(); c.fill();
    shadow(c, false);
    for (const [x0, x1, g] of [[8, 31, ['#ffffff', '#e8e2d2']], [33, 56, ['#f4efe2', '#ffffff']]]) {
      c.fillStyle = lin(c, x0, 0, x1, 0, g);
      c.beginPath(); c.moveTo(x0, 13); c.quadraticCurveTo((x0 + x1) / 2, 7, x1, 12.5); c.lineTo(x1, 50); c.quadraticCurveTo((x0 + x1) / 2, 45, x0, 50.5); c.closePath(); c.fill();
    }
    c.strokeStyle = 'rgba(80,90,110,0.45)'; c.lineWidth = 2;
    for (let i = 0; i < 6; i++) { const y = 20 + i * 5; c.beginPath(); c.moveTo(12, y - 1); c.quadraticCurveTo(20, y - 3, 28, y - 0.5); c.stroke(); if (i < 5) { c.beginPath(); c.moveTo(36, y - 0.5); c.quadraticCurveTo(44, y - 3, 52, y - 1); c.stroke(); } }
    c.strokeStyle = '#1b2f6a'; c.lineWidth = 2; c.beginPath(); c.moveTo(32, 13); c.lineTo(32, 54); c.stroke();
    c.fillStyle = lin(c, 44, 0, 52, 0, ['#f05050', '#b82a2a']); c.beginPath(); c.moveTo(44, 9); c.lineTo(52, 9); c.lineTo(52, 30); c.lineTo(48, 26); c.lineTo(44, 30); c.closePath(); c.fill();
  });
  // sottosuolo: spaccato del terreno con il prato, la terra a strati e il tubo dell'acqua con la goccia
  TOP_ICONS.under = topIcon(c => {
    shadow(c, true); rr(c, 4, 8, 56, 50, 10); c.fillStyle = lin(c, 0, 8, 0, 58, ['#9a6a3e', '#6b4426']); c.fill(); shadow(c, false);
    c.save(); rr(c, 4, 8, 56, 50, 10); c.clip();
    c.fillStyle = lin(c, 0, 8, 0, 20, ['#8be05a', '#4f9e32']); c.fillRect(4, 8, 56, 12);
    c.fillStyle = '#3f8a28'; for (let x = 6; x < 60; x += 6) { c.beginPath(); c.moveTo(x, 20); c.lineTo(x + 2, 15); c.lineTo(x + 4, 20); c.fill(); }
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(4, 44, 56, 14);
    c.fillStyle = 'rgba(255,255,255,0.12)'; for (const [x, y] of [[12, 26], [44, 50], [52, 28], [20, 52]]) { c.beginPath(); c.ellipse(x, y, 3, 2, 0, 0, 7); c.fill(); }
    c.fillStyle = lin(c, 0, 31, 0, 43, ['#9fdcff', '#3a96e8', '#1f62b0']); c.fillRect(4, 31, 56, 12);
    c.fillStyle = lin(c, 0, 29, 0, 45, ['#6fb8f0', '#1f5aa0']); for (const x of [18, 42]) { rr(c, x - 3, 29, 6, 16, 2); c.fill(); }
    c.restore();
    shadow(c, true); c.fillStyle = lin(c, 0, 40, 0, 62, ['#bfe8ff', '#2f8ae0']);
    c.beginPath(); c.moveTo(32, 41); c.bezierCurveTo(36, 48, 40, 51, 40, 55); c.arc(32, 55, 8, 0, Math.PI); c.bezierCurveTo(24, 51, 28, 48, 32, 41); c.fill(); shadow(c, false);
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(29, 55, 1.8, 3, -0.4, 0, 7); c.fill();
  });
  // produzione: grafico a barre colorate con la freccia che sale
  TOP_ICONS.stats = topIcon(c => {
    shadow(c, true);
    const bar = (x, h, g) => { rr(c, x, 56 - h, 13, h, 3); c.fillStyle = lin(c, x, 0, x + 13, 0, g); c.fill(); };
    bar(7, 18, ['#ffe07a', '#e8a81e']); bar(25, 28, ['#7fe06a', '#3c9a2c']); bar(43, 40, ['#7cc8ff', '#2f78d8']);
    shadow(c, false);
    for (const [x, h] of [[7, 18], [25, 28], [43, 40]]) { rr(c, x + 2, 58 - h, 4, h - 4, 2); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fill(); }
    c.strokeStyle = '#ffffff'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(8, 30); c.lineTo(26, 22); c.lineTo(36, 26); c.lineTo(54, 8); c.stroke();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(57, 4); c.lineTo(56, 15); c.lineTo(46, 7); c.closePath(); c.fill();
  });
  // ordini: cartellina con il foglio, le righe spuntate e una cassa (orders.js)
  TOP_ICONS.orders = topIcon(c => {
    shadow(c, true); rr(c, 9, 7, 40, 52, 6); c.fillStyle = lin(c, 0, 7, 0, 59, ['#c98a4a', '#9a6230']); c.fill(); shadow(c, false);
    rr(c, 13, 13, 32, 42, 3); c.fillStyle = lin(c, 0, 13, 0, 55, ['#ffffff', '#e6e9ee']); c.fill();
    rr(c, 20, 3, 18, 10, 3); c.fillStyle = lin(c, 0, 3, 0, 13, ['#d8dde4', '#9aa3ad']); c.fill();
    for (const y of [23, 33, 43]) {
      c.strokeStyle = '#3fa34d'; c.lineWidth = 3.2; c.beginPath(); c.moveTo(17, y); c.lineTo(20, y + 3); c.lineTo(25, y - 3); c.stroke();
      c.strokeStyle = 'rgba(70,80,100,0.55)'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(28, y); c.lineTo(41, y); c.stroke();
    }
    shadow(c, true); rr(c, 38, 36, 22, 22, 3); c.fillStyle = lin(c, 38, 36, 60, 58, ['#f2c27a', '#c98a3a']); c.fill(); shadow(c, false);
    c.strokeStyle = 'rgba(110,70,30,0.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(49, 36); c.lineTo(49, 58); c.moveTo(38, 44); c.lineTo(60, 44); c.stroke();
  });
  // obiettivi: coppa d'oro con la stella sulla base (goals.js)
  TOP_ICONS.goals = topIcon(c => {
    shadow(c, true);
    c.beginPath(); c.moveTo(14, 6); c.lineTo(50, 6); c.quadraticCurveTo(50, 34, 32, 40); c.quadraticCurveTo(14, 34, 14, 6); c.closePath();
    c.fillStyle = lin(c, 14, 0, 50, 0, ['#ffe27a', '#f0b020', '#c98410']); c.fill(); shadow(c, false);
    c.strokeStyle = '#d89a18'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(14, 11); c.bezierCurveTo(2, 11, 4, 28, 18, 28); c.stroke();
    c.beginPath(); c.moveTo(50, 11); c.bezierCurveTo(62, 11, 60, 28, 46, 28); c.stroke();
    c.fillStyle = '#e0a020'; c.fillRect(28, 39, 8, 9);
    shadow(c, true); rr(c, 17, 47, 30, 11, 3); c.fillStyle = lin(c, 0, 47, 0, 58, ['#8a5a30', '#5e3a1c']); c.fill(); shadow(c, false);
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.ellipse(23, 16, 3, 8, -0.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3 : 7; c.lineTo(32 + Math.cos(a) * r, 20 + Math.sin(a) * r); }
    c.closePath(); c.fill();
  });
  // traffico: semaforo con le tre luci accese che brillano
  TOP_ICONS.traffic = topIcon(c => {
    shadow(c, true); rr(c, 19, 3, 26, 52, 9); c.fillStyle = lin(c, 19, 0, 45, 0, ['#4a4f5c', '#2a2d36']); c.fill(); shadow(c, false);
    c.fillStyle = '#5a606c'; c.fillRect(29, 55, 6, 8);
    for (const [y, a, b] of [[15, '#ffb0a0', '#e0322a'], [29, '#fff0a0', '#f0b020'], [43, '#b8ffb0', '#2fbf4a']]) {
      const g = c.createRadialGradient(30, y - 2, 1, 32, y, 8); g.addColorStop(0, a); g.addColorStop(1, b);
      c.save(); c.shadowColor = b; c.shadowBlur = 6; c.fillStyle = g; c.beginPath(); c.arc(32, y, 7.5, 0, 7); c.fill(); c.restore();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(29.5, y - 3, 2.5, 1.6, -0.5, 0, 7); c.fill();
    }
    shine(c, 19, 3, 26, 52, 9);
  });
  // mappe a colori (mapviews.js): cartina piegata in tre con le zone verdi, gialle e rosse e la puntina rossa
  TOP_ICONS.maps = topIcon(c => {
    const P = [[6, 16, 23, 11], [23, 11, 41, 16], [41, 16, 58, 11]];
    const panel = ([x0, t0, x1, t1]) => { c.beginPath(); c.moveTo(x0, t0); c.lineTo(x1, t1); c.lineTo(x1, t1 + 38); c.lineTo(x0, t0 + 38); c.closePath(); };
    shadow(c, true); c.fillStyle = '#d9d2bc'; for (const p of P) { panel(p); c.fill(); } shadow(c, false);
    P.forEach((p, i) => { panel(p); c.fillStyle = lin(c, p[0], 0, p[2], 0, i === 1 ? ['#e2dcc8', '#f6f2e4'] : ['#fbf8ee', '#e4ddc8']); c.fill(); });
    c.save(); c.beginPath(); for (const [x0, t0, x1, t1] of P) { c.moveTo(x0, t0); c.lineTo(x1, t1); c.lineTo(x1, t1 + 38); c.lineTo(x0, t0 + 38); c.closePath(); } c.clip();
    for (const [x, y, rx, ry, col] of [[16, 36, 11, 9, 'rgba(70,190,90,0.85)'], [33, 26, 9, 8, 'rgba(250,200,50,0.85)'], [49, 41, 10, 8, 'rgba(235,70,60,0.85)'], [30, 46, 7, 5, 'rgba(250,200,50,0.75)']]) {
      c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0.3, 0, 7); c.fill();
    }
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(4, 40); c.quadraticCurveTo(26, 28, 36, 36); c.quadraticCurveTo(46, 44, 60, 30); c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(90,80,60,0.35)'; c.lineWidth = 1.2; for (const x of [23, 41]) { c.beginPath(); c.moveTo(x, x === 23 ? 11 : 16); c.lineTo(x, x === 23 ? 49 : 54); c.stroke(); }
    shadow(c, true); c.fillStyle = lin(c, 40, 4, 52, 24, ['#ff8a7a', '#c8261e']);
    c.beginPath(); c.arc(46, 13, 7, Math.PI * 0.85, Math.PI * 2.15); c.lineTo(46, 30); c.closePath(); c.fill(); shadow(c, false);
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(46, 13, 2.6, 0, 7); c.fill();
  });
  // progressi: lucchetto dorato aperto
  TOP_ICONS.progress = topIcon(c => {
    c.strokeStyle = lin(c, 0, 4, 0, 30, ['#e8ecf0', '#9aa2ac']); c.lineWidth = 7;
    c.beginPath(); c.moveTo(16, 30); c.lineTo(16, 14); c.arc(28, 14, 12, Math.PI, 0); c.lineTo(40, 18); c.stroke();   // aperto: il braccio destro resta fuori
    shadow(c, true); rr(c, 10, 28, 44, 32, 8); c.fillStyle = lin(c, 0, 28, 0, 60, ['#ffe27a', '#f2b51e', '#c8860c']); c.fill(); shadow(c, false);
    shine(c, 10, 28, 44, 32, 8);
    c.fillStyle = '#6a4a10'; c.beginPath(); c.arc(32, 41, 4.5, 0, 7); c.fill(); c.beginPath(); c.moveTo(30, 43); c.lineTo(34, 43); c.lineTo(35, 52); c.lineTo(29, 52); c.closePath(); c.fill();
  });
  // menu: tre barre arrotondate
  TOP_ICONS.menu = topIcon(c => {
    shadow(c, true);
    for (const y of [12, 28, 44]) { rr(c, 8, y, 48, 9, 4.5); c.fillStyle = lin(c, 0, y, 0, y + 9, ['#ffffff', '#d4dae2']); c.fill(); }
  });
  // schermo intero / esci: quattro angoli arrotondati (verso fuori = entra, verso dentro = esci)
  const corners = inward => topIcon(c => {
    shadow(c, true); c.strokeStyle = '#ffffff'; c.lineWidth = 7;
    const L = (x, y, dx, dy) => { c.beginPath(); c.moveTo(x + dx * 14, y); c.lineTo(x, y); c.lineTo(x, y + dy * 14); c.stroke(); };
    if (inward) { L(24, 24, -1, -1); L(40, 24, 1, -1); L(24, 40, -1, 1); L(40, 40, 1, 1); }
    else { L(8, 8, 1, 1); L(56, 8, -1, 1); L(8, 56, 1, -1); L(56, 56, -1, -1); }
  });
  // musica: due note legate (spenta: grigia con la sbarra rossa)
  const note = off => topIcon(c => {
    const g = off ? ['#c4c8d4', '#7d8394'] : ['#ffe680', '#f0a81e'];
    shadow(c, true); c.fillStyle = lin(c, 0, 6, 0, 58, g);
    c.beginPath(); c.moveTo(22, 46); c.lineTo(22, 14); c.lineTo(54, 6); c.lineTo(54, 40); c.lineTo(49, 40); c.lineTo(49, 17); c.lineTo(27, 23); c.lineTo(27, 46); c.closePath(); c.fill();
    c.beginPath(); c.ellipse(16, 48, 10, 7.5, -0.35, 0, 7); c.fill();
    c.beginPath(); c.ellipse(43, 42, 10, 7.5, -0.35, 0, 7); c.fill();
    shadow(c, false);
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.ellipse(13, 45.5, 4, 2.2, -0.35, 0, 7); c.fill(); c.beginPath(); c.ellipse(40, 39.5, 4, 2.2, -0.35, 0, 7); c.fill();
    if (off) { c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.beginPath(); c.moveTo(8, 8); c.lineTo(56, 56); c.stroke(); c.strokeStyle = '#e03a3a'; c.lineWidth = 6; c.stroke(); }
  });
  TOP_ICONS.music = note(false); TOP_ICONS.musicOff = note(true);
  TOP_ICONS.fullscreen = corners(false);
  TOP_ICONS.exitFullscreen = corners(true);
  // velocità: pausa e triangoli arrotondati
  const tri = (c, x, w = 22) => {
    c.fillStyle = lin(c, 0, 10, 0, 54, ['#ffffff', '#d4dae2']);
    c.beginPath(); c.moveTo(x + 2, 12); c.quadraticCurveTo(x, 10, x, 14); c.lineTo(x, 50); c.quadraticCurveTo(x, 54, x + 3, 52); c.lineTo(x + w - 1, 34); c.quadraticCurveTo(x + w + 2, 32, x + w - 1, 30); c.closePath(); c.fill();
  };
  TOP_ICONS.speed0 = topIcon(c => { shadow(c, true); for (const x of [14, 36]) { rr(c, x, 10, 14, 44, 4); c.fillStyle = lin(c, 0, 10, 0, 54, ['#ffffff', '#d4dae2']); c.fill(); } });
  TOP_ICONS.speed1 = topIcon(c => { shadow(c, true); tri(c, 18, 32); });
  TOP_ICONS.speed2 = topIcon(c => { shadow(c, true); tri(c, 6, 26); tri(c, 32, 26); });
  TOP_ICONS.speed5 = topIcon(c => { shadow(c, true); tri(c, 2, 20); tri(c, 22, 20); tri(c, 42, 20); });
  // 21/12: sul telefono al posto delle scritte "Fondi:", "Abitanti:" e "Felicità:" (la barra non ci stava e Menu e
  // Progressi finivano fuori dallo schermo): moneta, due persone, faccina
  TOP_ICONS.coin = topIcon(c => {
    shadow(c, true); c.fillStyle = lin(c, 0, 6, 0, 58, ['#ffe680', '#f2b51e', '#b97a0a']); c.beginPath(); c.arc(32, 32, 26, 0, 7); c.fill(); shadow(c, false);
    c.strokeStyle = 'rgba(122,74,6,0.65)'; c.lineWidth = 4; c.beginPath(); c.arc(32, 32, 19, 0, 7); c.stroke();
    c.fillStyle = '#8a5a08'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('€', 32, 34);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(24, 20, 10, 5, -0.5, 0, 7); c.fill();
  });
  TOP_ICONS.people = topIcon(c => {
    shadow(c, true);
    const man = (x, y, k, col) => { c.fillStyle = lin(c, 0, y - 18 * k, 0, y + 22 * k, col); c.beginPath(); c.arc(x, y - 12 * k, 9 * k, 0, 7); c.fill();
      c.beginPath(); c.moveTo(x - 15 * k, y + 22 * k); c.quadraticCurveTo(x - 15 * k, y, x, y); c.quadraticCurveTo(x + 15 * k, y, x + 15 * k, y + 22 * k); c.closePath(); c.fill(); };
    man(42, 30, 0.95, ['#c8d0dc', '#7f8a9c']); man(24, 36, 1.1, ['#ffffff', '#cdd6e2']);
  });
  TOP_ICONS.smile = topIcon(c => {
    shadow(c, true); c.fillStyle = lin(c, 0, 6, 0, 58, ['#c6f59a', '#7ccf3c', '#3f8f1c']); c.beginPath(); c.arc(32, 32, 26, 0, 7); c.fill(); shadow(c, false);
    c.fillStyle = '#1f3d10'; c.beginPath(); c.arc(23, 26, 4, 0, 7); c.arc(41, 26, 4, 0, 7); c.fill();
    c.strokeStyle = '#1f3d10'; c.lineWidth = 4.5; c.beginPath(); c.arc(32, 32, 14, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(24, 16, 10, 5, -0.4, 0, 7); c.fill();
  });
})();

// Mette le icone nei pulsanti: <img class="ticon"> + <span class="tlabel"> con la scritta
function initTopIcons() {
  const put = (id, icon) => {
    const b = document.getElementById(id);
    if (!b) return;
    let img = b.querySelector('img.ticon');
    if (!img) {
      const label = b.textContent.trim();
      b.textContent = '';
      img = document.createElement('img'); img.className = 'ticon'; img.alt = '';
      const sp = document.createElement('span'); sp.className = 'tlabel'; sp.textContent = label;
      if (b.hasAttribute('data-i18n')) { b.removeAttribute('data-i18n'); sp.setAttribute('data-i18n', ''); }
      b.append(img, sp);
      if (!label || id === 'fs-btn' || id === 'music-btn') sp.remove();   // schermo intero: solo l'icona
    }
    img.src = TOP_ICONS[icon];
  };
  put('manual-btn', 'manual'); put('under-btn', 'under'); put('traffic-btn', 'maps'); put('stats-btn', 'stats'); put('orders-btn', 'orders'); put('goals-btn', 'goals'); put('progress-btn', 'progress'); put('menu-btn', 'menu');
  put('music-btn', typeof musicIsOn === 'function' && !musicIsOn() ? 'musicOff' : 'music');
  put('fs-btn', 'fullscreen');
  for (const [sel, icon] of [['.hud-money', 'coin'], ['.hud-pop', 'people'], ['#happy-hud', 'smile']]) {   // telefono: icona al posto della scritta
    const sp = document.querySelector('#topbar ' + sel);
    if (!sp || sp.querySelector('img.hudicon')) continue;
    const img = document.createElement('img'); img.className = 'hudicon'; img.alt = ''; img.src = TOP_ICONS[icon];
    sp.insertBefore(img, sp.firstChild);
  }
  for (const b of document.querySelectorAll('#speed-btns button')) {
    b.textContent = '';
    const img = document.createElement('img'); img.className = 'ticon'; img.alt = ''; img.src = TOP_ICONS['speed' + b.dataset.speed];
    b.appendChild(img);
  }
}
// scritta di un pulsante con l'icona (settings.js: tasti scelti nelle Opzioni)
function setTopLabel(id, text) {
  const b = document.getElementById(id);
  if (!b) return;
  const sp = b.querySelector('.tlabel');
  if (sp) sp.textContent = text; else b.textContent = text;
  b.title = text;
}
initTopIcons();
