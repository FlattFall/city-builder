// Foglio degli edifici agroalimentari (agri.js) nelle 4 rotazioni, disegnati da soli sul prato.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/agri-sheet.js file.png farm,warehouse,... [scala]
// ONE=0..3 = una sola rotazione per edificio, in una griglia di COLS colonne (foglio di confronto dello stile).
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/agri.png';
const KEYS = (process.argv[3] || 'farm,cowFarm,chickenFarm,pigFarm,sheepFarm,warehouse,goodsWarehouse,factory,dairy,slaughterhouse,bakery,supermarket').split(',');
const K = +(process.argv[4] || 3.2);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const data = await page.evaluate(([keys, k, one, cols]) => {
    DETAIL = true; FINE = true; animT = 1.3;
    const D = {
      farm: (c, r) => drawFarm(c, 0, 0, 0, r), warehouse: (c, r) => drawWarehouse(c, 0, 0, 0, r), goodsWarehouse: (c, r) => drawWarehouse(c, 0, 0, 0, r, true),
      factory: (c, r) => drawFactory(c, 0, 0, 0, r), dairy: (c, r) => drawDairy(c, 0, 0, 0, r), slaughterhouse: (c, r) => drawSlaughterhouse(c, 0, 0, 0, r),
      supermarket: (c, r) => drawSupermarket(c, 0, 0, 0, r), bakery: (c, r) => drawBakery(c, 0, 0, 0, r),
      forestry: (c, r) => drawForestry(c, 0, 0, 0, r), sawmill: (c, r) => drawSawmill(c, 0, 0, 0, r), furnitureFactory: (c, r) => drawFurnitureFactory(c, 0, 0, 0, r), furnitureStore: (c, r) => drawFurnitureStore(c, 0, 0, 0, r),
      textileMill: (c, r) => drawTextileMill(c, 0, 0, 0, r), clothingFactory: (c, r) => drawClothingFactory(c, 0, 0, 0, r), clothingStore: (c, r) => drawClothingStore(c, 0, 0, 0, r),
      oilWell: (c, r) => drawOilWell(c, 0, 0, 0, r), gasStation: (c, r) => drawGasStation(c, 0, 0, 0, r), refinery: (c, r) => drawRefinery(c, 0, 0, 0, r), oilPlatform: (c, r) => drawOilPlatform(c, 0, 0, 0, r), port: (c, r) => drawPort(c, 0, 0, 0, r),
      landfill: (c, r) => drawLandfill(c, 0, 0, 0, r, 0.6, false), landfillLow: (c, r) => drawLandfill(c, 0, 0, 0, r, 0.15, false), landfillClosed: (c, r) => drawLandfill(c, 0, 0, 0, r, 1, true),
      townHall: (c, r) => drawTownHall(c, 0, 0, 0, r), police: (c, r) => drawPolice(c, 0, 0, 0, r), fireSmall: (c, r) => drawFireSmall(c, 0, 0, 0, r), policeSmall: (c, r) => drawPoliceSmall(c, 0, 0, 0, r), fireStation: (c, r) => drawFireStationBig(c, 0, 0, 0, r),
      clinic: (c, r) => drawClinic(c, 0, 0, 0, r), hospital: (c, r) => drawHospital(c, 0, 0, 0, r), hospitalOld: (c, r) => drawHospitalOld(c, 0, 0, 0, r), cemetery: (c, r) => drawCemetery(c, 0, 0, 0, r), school: (c, r) => drawSchool(c, 0, 0, 0, r),
      highSchool: (c, r) => drawHighSchool(c, 0, 0, 0, r), university: (c, r) => drawUniversity(c, 0, 0, 0, r),
      incinerator: (c, r) => drawIncinerator(c, 0, 0, 0, r), recycling: (c, r) => drawRecycling(c, 0, 0, 0, r),
      coalPlant: (c, r) => drawCoalPlant(c, 0, 0, 0, r), coalPlant2: (c, r) => drawCoalPlant(c, 0, 0, 0, r, true), solarPlant: (c, r) => drawSolarPlant(c, 0, 0, 0, r), windPlant: (c, r) => drawWindPlant(c, 0, 0, 0, r),
      waterWell: (c, r) => drawWaterWell(c, 0, 0, 0, r), waterPlant: (c, r) => drawWaterPlant(c, 0, 0, 0, r), sewage: (c, r) => { drawSewage(c, 0, 0, 0, r, 1); if (sewageBackFront(r)) drawSewagePipe(c, { ax: 0, ay: 0, rot: r, flow: 1 }, 0); },
      charcoalKiln: (c, r) => drawCharcoalKiln(c, 0, 0, 0, r), substation: (c, r) => drawSubstation(c, 0, 0, 0, r),
    };
    D.house0 = (c, r) => drawHouse(c, 0, 0, 0, 0, r, 1); D.house0b = (c, r) => drawHouse(c, 0, 0, 0, 1, r, 1); D.house0c = (c, r) => drawHouse(c, 0, 0, 0, 2, r, 1);
    for (let i = 1; i <= 4; i++) D['town' + i] = (c, r) => TOWN_LOOKS[i](c, 0, 0, 0, r);
    for (let i = 0; i < 4; i++) D['mid' + (i + 1)] = (c, r) => drawMidHouse(c, 0, 0, 0, r, i);
    for (let i = 0; i < 2; i++) { D['pop' + (i + 1)] = (c, r) => drawCondo3(c, 0, 0, 0, r, 'condoPop', i); D['lux' + (i + 1)] = (c, r) => drawCondo3(c, 0, 0, 0, r, 'condoLux', i); }
    D.luxTop = (c, r) => { c.translate(0, 150); drawCondo3(c, 0, 0, 0, r, 'condoLux', 0); };   // cima della torre di vetro
    for (let i = 0; i < 5; i++) { D['garden' + i] = (c, r) => drawGarden(c, 0, 0, 0, r, i); D['park' + i] = (c, r) => drawPark(c, 0, 0, 0, r, i); D['bigPark' + i] = (c, r) => drawBigPark(c, 0, 0, 0, r, i); }
    D.busStop = (c, r) => drawBusStop(c, 0, 0, 0, r); D.busDepot = (c, r) => drawBusDepotBig(c, 0, 0, 0, r); D.trainStation = (c, r) => drawTrainStation(c, 0, 0, 0, r);
    D.tramStop = (c, r) => drawTramStop(c, 0, 0, 0, r); D.trainDepot = (c, r) => drawTrainDepot(c, 0, 0, 0, r, null);
    D.metroStation = (c, r) => drawMetroStation2(c, 0, 0, 0, r); D.metroStation1 = (c, r) => drawMetroStation(c, 0, 0, 0, r); D.metroDepot = (c, r) => drawMetroDepot(c, 0, 0, 0, r);
    D.hydroPlant = (c, r) => { animT = 1.3; drawHydroPlant(c, 0, 0, 0, r); }; D.ferryTerminal = (c, r) => drawFerryTerminal(c, 0, 0, 0, r); D.taxiDepot = (c, r) => drawTaxiDepot(c, 0, 0, 0, r); D.roadDepot = (c, r) => drawRoadDepot(c, 0, 0, 0, r); D.nuclearPlant = (c, r) => { animT = 1.3; drawNuclearPlant(c, 0, 0, 0, r); };
    D.exportHub = (c, r) => { animT = 1.3; drawExportHub(c, 0, 0, 0, r); };
    D.geoPlant = (c, r) => { animT = 1.3; drawGeoPlant(c, 0, 0, 0, r); }; D.gasPlant = (c, r) => { animT = 1.3; drawGasPlant(c, 0, 0, 0, r); };
    for (let i = 0; i <= 5; i++) D['batteryBank' + (i === 4 ? '' : i)] = (c, r) => drawBatteryBank(c, 0, 0, 0, r, i);
    D.fishery = (c, r) => { animT = 1.3; drawFishery(c, 0, 0, 0, r); };
    D.crematorium = (c, r) => { animT = 1.3; drawCrematorium(c, 0, 0, 0, r, true); }; D.crematorium0 = (c, r) => drawCrematorium(c, 0, 0, 0, r, false); D.healthLab = (c, r) => { animT = 1.3; drawHealthLab(c, 0, 0, 0, r); }; D.techUni = (c, r) => { animT = 1.3; drawTechUni(c, 0, 0, 0, r); }; D.medUni = (c, r) => { animT = 1.3; drawMedUni(c, 0, 0, 0, r); };   // healthedu-bld.js
    for (const k of ['radioMast', 'telecomTower', 'serverFarm']) { const fn = { radioMast: () => drawRadioMast, telecomTower: () => drawTelecomTower, serverFarm: () => drawServerFarm }[k]; D[k] = (c, r) => { animT = +(window.__T || 1.3); fn()(c, 0, 0, 0, r, 1); }; D[k + '0'] = (c, r) => fn()(c, 0, 0, 0, r, 0); }   // telecom-bld.js (0 = spento)
    for (const p of ['', 'software', 'telecom', 'finance', 'media']) { const sf = p ? '_' + p : ''; if (!p && D.officeSmall) continue; D['officeSmall' + sf] = (c, r) => drawOfficeSmall(c, 0, 0, 0, r, p); D['officeMid' + sf] = (c, r) => drawOfficeMid(c, 0, 0, 0, r, p); D['officeTower' + sf] = (c, r) => drawOfficeTower(c, 0, 0, 0, r, p); }   // uffici con il colore del prodotto
    for (const k of ['radioTelescope', 'geoCenter', 'collider']) { const fn = { radioTelescope: () => drawRadioTelescope, geoCenter: () => drawGeoCenter, collider: () => drawCollider }[k]; D[k] = (c, r) => { animT = +(window.__T || 1.3); fn()(c, 0, 0, 0, r, 1); }; D[k + '0'] = (c, r) => fn()(c, 0, 0, 0, r, 0); }   // research-bld.js
    D.winery = (c, r) => { animT = 1.3; drawWinery(c, 0, 0, 0, r); };
    D.cannery = (c, r) => { animT = 1.3; drawCannery(c, 0, 0, 0, r); };
    D.mine = (c, r) => { animT = 1.3; drawMine(c, 0, 0, 0, r); };
    D.hotel = (c, r) => { animT = 1.3; drawHotel(c, 0, 0, 0, r); };
    D.museum = (c, r) => { animT = 1.3; drawMuseum(c, 0, 0, 0, r); };
    D.cinema = (c, r) => { animT = 1.3; drawCinema(c, 0, 0, 0, r); };
    D.theatre = (c, r) => { animT = 1.3; drawTheatre(c, 0, 0, 0, r); };
    D.library = (c, r) => { animT = 1.3; drawLibrary(c, 0, 0, 0, r); };
    for (let i = 0; i < 4; i++) D['pool' + i] = (c, r) => { animT = 1.3; drawPool(c, 0, 0, 0, r, 10, i); };
    D.steelMill = (c, r) => { animT = 1.3; drawSteelMill(c, 0, 0, 0, r); };
    D.carFactory = (c, r) => { animT = 1.3; drawCarFactory(c, 0, 0, 0, r); };
    D.carDealer = (c, r) => { animT = 1.3; drawCarDealer(c, 0, 0, 0, r); };
    for (let i = 0; i < 3; i++) D['pitch' + i] = (c, r) => { animT = 1.3; drawPitch(c, 0, 0, 0, r, i, 8); };
    for (const a of ['cowFarm', 'chickenFarm', 'pigFarm', 'sheepFarm']) D[a] = (c, r) => drawLivestock(c, 0, 0, 0, r, a, UPGRADE.max);
    for (let i = 0; i < 5; i++) { D['shop' + i] = (c, r) => drawShopHouse(c, 0, 0, 0, r, i, i & 1); D['corner' + i] = (c, r) => drawShopCorner(c, 0, 0, 0, r, i); }
    const cw = Math.round(95 * k), ch = Math.round(80 * k);
    const ONE = one >= 0, COLS = ONE ? cols : 4;
    const cv = document.createElement('canvas'); cv.width = cw * COLS + 10; cv.height = (ONE ? Math.ceil(keys.length / COLS) : keys.length) * ch + 10;
    const c = cv.getContext('2d'); c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
    keys.forEach((key, ri) => (ONE ? [one] : [0, 1, 2, 3]).forEach(r => {
      const x0 = 5 + (ONE ? ri % COLS : r) * cw, y0 = 5 + (ONE ? Math.floor(ri / COLS) : ri) * ch, n = /^(house|town|garden|busStop|tramStop|metroStation1|shop|radioMast)/.test(key) ? 1 : /^(trainStation|busDepot|techUni|serverFarm)/.test(key) ? 4 : /^(officeMid|officeTower)/.test(key) ? 3 : key === 'trainDepot' ? 3 : /^collider/.test(key) ? 6 : /^(bigPark|pitch|exportHub|pool|theatre|healthLab|medUni|radioTelescope|geoCenter)/.test(key) ? 3 : /^(pop|lux)/.test(key) ? 3 : ['bakery', 'oilWell', 'gasStation', 'charcoalKiln', 'substation', 'waterWell', 'fireSmall', 'policeSmall', 'clinic'].includes(key) ? 1 : key.startsWith('landfill') || key === 'cemetery' ? 4 : ['hydroPlant', 'gasPlant', 'ferryTerminal', 'recycling', 'coalPlant', 'fireStation', 'hospitalOld', 'university', 'steelMill', 'carFactory'].includes(key) ? 3 : key === 'hospital' || key === 'nuclearPlant' ? 4 : 2;
      c.save(); c.fillStyle = '#2b3242'; c.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 4); c.beginPath(); c.rect(x0 + 2, y0 + 2, cw - 4, ch - 4); c.clip();
      const tall = ['nuclearPlant', 'gasPlant', 'coalPlant', 'windPlant', 'townHall', 'lux1', 'steelMill', 'hotel', 'theatre', 'crematorium', 'crematorium0', 'radioTelescope', 'radioTelescope0'].includes(key) || /^(radioMast|telecomTower|officeTower)/.test(key); const vtall = /^(telecomTower|officeTower)/.test(key) ? 0.5 : /^radioMast/.test(key) ? 0.62 : 1;   // altissimi: più piccoli e più in basso, se no la cima esce dal riquadro
      c.translate(x0 + cw / 2, y0 + ch * (vtall < 1 ? 0.9 : tall ? 0.82 : 0.62)); const sk = k * (n === 1 ? 1.6 : n === 6 ? 0.37 : n === 4 ? 0.55 : n === 3 ? 0.7 : 1) * (tall ? 0.75 : 1) * vtall; c.scale(sk, sk);
      const m = iso(0, 0, n / 2, n / 2, 0); c.translate(-m[0], -m[1]);
      poly(c, [iso(0, 0, 0, 0, 0), iso(0, 0, n, 0, 0), iso(0, 0, n, n, 0), iso(0, 0, 0, n, 0)], '#5fae4c');
      try { D[key](c, r); } catch (e) { console.error(key, r, e.message, e.stack.split('\n')[1]); }
      c.restore(); c.fillStyle = '#fff'; c.font = '14px monospace'; c.fillText(ONE ? key : key + ' r' + (r + 1), x0 + 8, y0 + 18);
    }));
    return cv.toDataURL();
  }, [KEYS, K, process.env.ONE === undefined ? -1 : +process.env.ONE, +(process.env.COLS || 5)]);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64'));
  if (errs.length) console.log(errs.join('\n'));
  await browser.close();
})();
