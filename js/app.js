// ---------- Avvio del gioco ----------
function resize() {
  // altezza vera dello schermo visibile (sul telefono 100vh comprende le barre del browser e la X del
  // manuale finiva fuori: segnalazione dell'utente)
  document.documentElement.style.setProperty('--app-h', innerHeight + 'px');
  topBarHeight();
  view.w = canvas.width = innerWidth;
  view.h = canvas.height = innerHeight;
  requestDraw();
}
addEventListener('resize', resize);
// 17/12: con lo schermo non larghissimo la barra in alto va su due righe e l'aiuto, il pannello e il tutorial
// (fissi a 46 px dall'alto) coprivano i pulsanti Manuale e Sottosuolo: ora stanno sotto la barra, quanto è alta
function topBarHeight() {
  const tb = document.getElementById('topbar');
  if (tb) document.documentElement.style.setProperty('--top-h', Math.ceil(tb.getBoundingClientRect().bottom) + 'px');
}
if (window.ResizeObserver && document.getElementById('topbar')) new ResizeObserver(topBarHeight).observe(document.getElementById('topbar'));
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));

let lastTime = performance.now(), lastWaterFrame = 0;
function loop(now) {
  const dt = Math.max(0, ((now || performance.now()) - lastTime) / 1000);
  lastTime = now || performance.now();
  panWithKeys(Math.min(dt, 0.05));
  // velocità del gioco: 0 = fermo, 1 normale, 2 veloce, 5 super rapido (a passi piccoli, così i veicoli non saltano)
  // al massimo un quarto di secondo di gioco per fotogramma (13/12): tornando alla scheda dopo averla lasciata, o dopo un
  // fotogramma molto lento, prima si recuperava TUTTO il tempo passato in una volta (migliaia di passi: il gioco si
  // bloccava per secondi, e più era lento più passi faceva)
  let left = Math.min(dt, 0.25) * (game.speed ?? 1);
  while (left > 1e-6) { const st = Math.min(left, 0.1); simUpdate(st); left -= st; }
  panelUpdate(dt);
  statsUpdate(dt);
  if (typeof ordersUpdate === 'function') ordersUpdate(dt);
  if (typeof goalsUpdate === 'function') goalsUpdate(dt);
  if (typeof lawsUpdate === 'function') lawsUpdate(dt);   // ordinanze (laws.js)
  if (typeof mapViewsUpdate === 'function') mapViewsUpdate(dt);   // mappe a colori (mapviews.js)
  updateClock(); nightRedraw();   // orologio in alto e ridisegno quando il cielo cambia (daynight.js)
  ambUpdate(dt);   // suoni d'ambiente secondo quello che si vede (ambience.js)
  // l'acqua si anima ~8 volte al secondo (solo se si vede e lo zoom è vicino: da lontano costerebbe troppo)
  // pale eoliche, pompe, fumo e navi: ~30 volte al secondo, così girano lisce anche con il mouse fermo
  // (prima andavano insieme all'acqua a 8 volte al secondo e sembravano a scatti)
  // aerei in movimento (airport.js): a ogni fotogramma, anche da lontano (vanno veloci: a 30 al secondo scattavano)
  const fast = typeof airFast !== 'undefined' && airFast && (game.speed ?? 1) > 0;
  const wx = typeof weatherAnimating === 'function' && weatherAnimating();   // pioggia, neve, nuvole e lampi (weather.js): anche da lontano
  // menu aperto (20/12): la città dietro si anima piano (prima anche 30-60 volte al secondo: sul telefono il menu andava a scatti)
  const every = menuOpen ? 250 : fast ? 0 : (animSeen || wx) ? 33 : 125;
  if ((fast || wx || ((waterSeen || animSeen) && zoomLevel() >= 1)) && lastTime - lastWaterFrame > every) { lastWaterFrame = lastTime; needsDraw = true; }
  if (needsDraw) { needsDraw = false; drawFrame(); }
  requestAnimationFrame(loop);
}

resize();
// All'avvio una mappa casuale fa da sfondo al menu principale (non è ancora una partita)
newGame(Math.floor(Math.random() * 100000));
centerCamera();
initLanguage();   // lingua scelta l'ultima volta (i18n.js): prima di costruire la barra
buildToolbar();
initMenu();
initPanel();
initProgress();
initStats();
initManual();
initBugReport();
initSettings();   // tasti e volume (settings.js)
initMusic();      // musica (music.js)
updateHud();
updateInfo();
refreshSpeed();
openMenu('main');
loop();
