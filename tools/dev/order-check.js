// Controllo dell'ordine dei pezzi: per ogni coppia di pezzi che si coprono sullo schermo, quello che sta
// tutto dietro (u o v più piccoli) deve essere disegnato prima. Uso: node order-check.js
const path=require('path');const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage();
await p.goto('file://'+path.resolve(process.env.GAME || path.join(__dirname, '..', '..'), 'index.html'));await p.waitForTimeout(300);
const res=await p.evaluate((only)=>{
  let S=4, W=400, H=400, OX=200, OY=230;
  const mk=()=>{const cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d',{willReadFrequently:true});c.setTransform(S,0,0,S,OX,OY);return c;};
  const jobs=[];
  // edifici nuovi (0.40-0.41): svago, giustizia, uffici, commercio, stadio
  const big={serverFarm:4,radioTelescope:3,geoCenter:3,collider:6,healthLab:3,techUni:4,medUni:3,gasPlant:3,ferryTerminal:3,hydroPlant:3,nuclearPlant:4,hypermarket:4,prison:5,mall:6,stadium:6,stadiumPro:10,theatre:3,pool:3,court:3,bank:3,officeMid:3,officeTower:3,amusePark:4,apCoaster:6,apFlume:5,apKiddie:3,apWheel:3,apPirate:3,apBumper:3,apHaunted:3,apStage:3};
  for (const [name,fn] of [['cinema',(c,r)=>drawCinema(c,0,0,0,r)],['theatre',(c,r)=>drawTheatre(c,0,0,0,r)],['library',(c,r)=>drawLibrary(c,0,0,0,r)],['pool',(c,r)=>drawPool(c,0,0,0,r,6,1)],
    ['prison',(c,r)=>drawPrison(c,0,0,0,r,6)],['court',(c,r)=>drawCourt(c,0,0,0,r)],['postOffice',(c,r)=>drawPostOffice(c,0,0,0,r)],['pharmacy',(c,r)=>drawPharmacy(c,0,0,0,r)],
    ['bank',(c,r)=>drawBank(c,0,0,0,r)],['mall',(c,r)=>drawMall(c,0,0,0,r)],['hypermarket',(c,r)=>drawHypermarket(c,0,0,0,r)],['stadium',(c,r)=>drawStadium(c,0,0,0,r,true,1500,[2,1])],['stadiumPro',(c,r)=>drawStadiumPro(c,0,0,0,r,true,9000,[2,1],{match:60})],
    // uffici e grattacieli (0.45.0)
    ['officeSmall',(c,r)=>drawOfficeSmall(c,0,0,0,r)],['officeMid',(c,r)=>drawOfficeMid(c,0,0,0,r)],['officeTower',(c,r)=>drawOfficeTower(c,0,0,0,r)],
    // parco divertimenti (0.47.0): ingresso e strutture in funzione
    // metropolitana ed energie nuove (0.53-0.54)
    ['metroStation',(c,r)=>drawMetroStation2(c,0,0,0,r)],['metroStation1',(c,r)=>drawMetroStation(c,0,0,0,r)],['metroDepot',(c,r)=>drawMetroDepot(c,0,0,0,r)],['roadDepot',(c,r)=>drawRoadDepot(c,0,0,0,r)],['radioTelescope',(c,r)=>drawRadioTelescope(c,0,0,0,r,1)],['radioMast',(c,r)=>drawRadioMast(c,0,0,0,r,1)],['telecomTower',(c,r)=>drawTelecomTower(c,0,0,0,r,1)],['serverFarm',(c,r)=>drawServerFarm(c,0,0,0,r,1)],['officeSmallSoft',(c,r)=>drawOfficeSmall(c,0,0,0,r,'software')],['officeMidMedia',(c,r)=>drawOfficeMid(c,0,0,0,r,'media')],['officeTowerFin',(c,r)=>drawOfficeTower(c,0,0,0,r,'finance')],['geoCenter',(c,r)=>drawGeoCenter(c,0,0,0,r,1)],['collider',(c,r)=>drawCollider(c,0,0,0,r,1)],['geoPlant',(c,r)=>drawGeoPlant(c,0,0,0,r)],['gasPlant',(c,r)=>drawGasPlant(c,0,0,0,r)],['batteryBank',(c,r)=>drawBatteryBank(c,0,0,0,r,4)],['hydroPlant',(c,r)=>drawHydroPlant(c,0,0,0,r)],['ferryTerminal',(c,r)=>drawFerryTerminal(c,0,0,0,r)],['taxiDepot',(c,r)=>drawTaxiDepot(c,0,0,0,r)],['crematorium',(c,r)=>drawCrematorium(c,0,0,0,r,true)],['healthLab',(c,r)=>drawHealthLab(c,0,0,0,r)],['techUni',(c,r)=>drawTechUni(c,0,0,0,r)],['medUni',(c,r)=>drawMedUni(c,0,0,0,r)],['nuclearPlant',(c,r)=>drawNuclearPlant(c,0,0,0,r)],
    ['amusePark',(c,r)=>drawAmusePark(c,0,0,0,r)], ...AP_KINDS.map(k=>[k,(c,r)=>{ animT=7.3; drawApBuilding(c,{kind:k,ax:0,ay:0,rot:r,apRun:true},0); }])])
    for (let r=0;r<4;r++) jobs.push([name,0,r,fn]);
  for (const [name,fn] of [['school',(c,r,v)=>drawSchool(c,0,0,0,r)],['highSchool',(c,r,v)=>drawHighSchool(c,0,0,0,r)],['university',(c,r,v)=>drawUniversity(c,0,0,0,r)],
    ['garden',(c,r,v)=>drawGarden(c,0,0,0,r,v)],['park',(c,r,v)=>drawPark(c,0,0,0,r,v)],['bigPark',(c,r,v)=>drawBigPark(c,0,0,0,r,v)],
    // case (richiesta dell'utente del 01/12: rivedere tutte le case dai 4 lati)
    ['townHouse',(c,r,v)=>TOWN_LOOKS[v+1](c,0,0,0,r)],['midHouse',(c,r,v)=>MID_LOOKS[v](c,0,0,0,r)],
    ['condoPop',(c,r,v)=>CONDO_LOOKS.condoPop[v](c,0,0,0,r)],['condoLux',(c,r,v)=>CONDO_LOOKS.condoLux[v](c,0,0,0,r)]])
    for (let v=0; v<(name.includes('ark')||name==='garden'?5:name==='townHouse'||name==='midHouse'?4:name.startsWith('condo')?2:1); v++) for (let r=0;r<4;r++) jobs.push([name,v,r,fn]);
  const errs=[]; const old=drawPart2; DETAIL=true; FINE=true;
  for (const [name,v,r,fn] of jobs) {
    if (only && !only.includes(name)) continue;
    const n0=big[name]||2; S=n0>=5?1.6:n0>=3?2.6:4; W=H=n0>=5?620:440; OX=W/2; OY=n0>=5?120:H*0.42;
    if (/^officeTower|^officeMid/.test(name)) { S=2; W=440; H=/^officeTower/.test(name)?560:440; OY=H-140; }
    if (name==='telecomTower') { S=2; W=440; H=520; OY=H-120; }   // alta 150
    if (name==='radioMast') { S=3; W=440; H=440; OY=H-150; }   // alti: tutta la torre dentro la tela
    const list=[];
    drawPart2=function(c,ax,ay,base,rr,pp,bb){ list.push({pp,bb:bb.slice(),args:[...arguments].slice(1)}); return old.apply(this,arguments); };
    // per gli edifici in withRotSize, ricordo anche ROT_SIZE al momento del disegno
    const _old=drawPart2; drawPart2=function(){ const it=_old.apply(this,arguments); list[list.length-1].rs=ROT_SIZE; list[list.length-1].rh=ROT_H; return it; };
    fn(mk(),r,v);
    drawPart2=old;
    const masks=list.map(it=>{const c=mk(); const rs=ROT_SIZE, rh=ROT_H, rc=(typeof R_C!=='undefined')?R_C:null; ROT_SIZE=it.rs; ROT_H=it.rh; if(rc) R_C=c; old(c,...it.args); if(rc) R_C=rc; ROT_SIZE=rs; ROT_H=rh; return c.getImageData(0,0,W,H).data;});
    const behind=(a,b)=>{const e=1e-6;return a[2]<=b[0]+e||a[3]<=b[1]+e;};
    for (let i=0;i<list.length;i++) for (let j=i+1;j<list.length;j++) {
      const grow=it=>{ const bb=it.bb; if(!it.pp.draw||it.pp.h!==16) return bb; const h=(bb[2]-bb[0])/2, e=Math.max(0,0.18-h); return [bb[0]-e,bb[1]-e,bb[2]+e,bb[3]+e]; };   // albero: la chioma vera
      const A=grow(list[i]), B=grow(list[j]);   // A disegnato prima di B
      if (!(behind(B,A) && !behind(A,B))) continue;   // problema solo se B sta tutto dietro A ma è disegnato dopo
      let n=0; const ma=masks[i], mb=masks[j];
      for (let k=3;k<ma.length;k+=4) if (ma[k]>200 && mb[k]>200) n++;
      if (n>8) errs.push(name+' v'+v+' r'+(r+1)+': '+(list[j].pp.draw?'albero ':'')+JSON.stringify(list[j].pp.box||'gruppo')+' dietro, disegnato sopra '+(list[i].pp.draw?'albero ':'')+JSON.stringify(list[i].pp.box||'gruppo')+' ('+n+' px)');
    }
  }
  return errs;
}, process.env.ONLY ? process.env.ONLY.split(',') : null);
console.log(res.length? res.join('\n') : 'nessun errore di ordine');
await b.close();})();
