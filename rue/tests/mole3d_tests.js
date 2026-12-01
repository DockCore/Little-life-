// Tests réels du rendu 3D du Whack-a-Mole (Playwright + Chrome, WebGL ; vrais touchers à l'écran).
// Le rendu logiciel du serveur de test est lent : la qualité adaptative est figée (PERF.lock) pour tester la 3D elle-même.
// Usage : node rue/tests/mole3d_tests.js
const path=require('path'),fs=require('fs');const PW='/home/claude/.npm-global/lib/node_modules/playwright';
const JEU='file://'+path.resolve(__dirname,'../../index.html');const O=path.resolve(__dirname,'../sorties/tests');fs.mkdirSync(O,{recursive:true});
const {chromium}=require(PW);const R=[];function ok(n,c,info){R.push(!!c);console.log((c?'OK   ':'ÉCHEC ')+n+(info!==undefined?'  '+JSON.stringify(info).slice(0,500):''))}
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const mode of ['tel','pay']){const T=s=>(mode=='tel'?'TEL ':'PAYSAGE ')+s;
 const ctx=await b.newContext(mode=='tel'?{viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true}:{viewport:{width:844,height:390},deviceScaleFactor:2,hasTouch:true,isMobile:true});
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));const E=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
 await p.goto(JEU+'?orient=libre');await W(1500);await E(()=>{for(const id of ['intro','title','tscr']){const e=document.getElementById(id);if(e)e.remove()}const b=document.getElementById('crOk2');if(b)b.click()});await W(500);
 await E(()=>{arcOpen({});ARC.modules.mole._perf.lock=true;ARC.sel=ARC.games.findIndex(g=>g.id=='mole');arcOk();arcOk()});await W(1200);
 const scr=(gx,gy)=>E(([gx,gy])=>{const r=AX.cv.getBoundingClientRect(),S=arcGS(),k=r.width/AX.L.W;return{x:r.left+(S.x+gx)*k,y:r.top+(S.y+gy)*k}},[gx,gy]);
 // 1. moteur 3D actif, toile WebGL sous la toile d'interface, plein écran, ne capte pas le toucher
 const g=await E(()=>{const c=document.querySelector('.arcGl'),hi=AX.hi,q=c&&c.getBoundingClientRect();const kids=[...hi.parentNode.children];return{ok:MOLE3D.ok,vis:!!c&&!c.hidden,cov:!!q&&q.left<=1&&q.top<=1&&q.right>=innerWidth-1&&q.bottom>=innerHeight-1,under:kids.indexOf(c)<kids.indexOf(hi),pe:c&&getComputedStyle(c).pointerEvents,px:c&&[c.width,c.height]}});
 ok(T('1 rendu WebGL actif : vraie toile 3D plein écran, sous l’interface, sans capter le toucher'),g.ok&&g.vis&&g.cov&&g.under&&g.pe=='none',g);
 await p.screenshot({path:`${O}/mole3d_${mode}_accueil.png`});
 // partie : on pose des personnages et on fige le temps de jeu (phase « compte » longue) pour viser précisément
 await E(()=>{const S=ARC.modules.mole._state;S.phase='play';S.time=50;S.spawnT=99;S.score=0;S.combo=0;S.holes.forEach(h=>h.m=null);[1,4,6].forEach(i=>S.holes[i].m={gold:i==6,ex:'joie',st:'up',y:1,t:0,up:99})});await W(900);
 const geo=await E(()=>{const S=ARC.modules.mole._state;return{h:S.holes.map(H=>({cx:Math.round(H.cx),cy:Math.round(H.cy),r:+H.r.toFixed(1),box:H.box&&{x0:Math.round(H.box.x0),x1:Math.round(H.box.x1),top:Math.round(H.box.top)}})),W:S.W,H:S.H,hb:S.L.hb}});
 const grid=geo.h.every(q=>q.cx>0&&q.cx<geo.W&&q.cy>geo.hb&&q.cy<geo.H)&&geo.h[0].cx<geo.h[1].cx&&geo.h[1].cx<geo.h[2].cx&&geo.h[0].cy<geo.h[3].cy&&geo.h[3].cy<geo.h[6].cy;
 ok(T('2 plateau 3D cadré : 9 trous en grille 3 × 3, entièrement à l’écran sous le bandeau'),grid,{W:geo.W,H:geo.H,h:geo.h.map(q=>[q.cx,q.cy])});
 ok(T('3 personnages sortis : silhouette projetée au-dessus du trou (visage en volume), trous vides sans personnage'),geo.h[4].box&&geo.h[4].box.top<geo.h[4].cy-geo.h[4].r&&!geo.h[0].box&&geo.h[1].box&&geo.h[6].box,{b4:geo.h[4].box});
 await p.screenshot({path:`${O}/mole3d_${mode}_partie.png`});
 // 4. vrai toucher sur le VISAGE (haut de la silhouette) du personnage central → touché, +10, croix sur les yeux
 const b4=geo.h[4].box,c4=await scr((b4.x0+b4.x1)/2,b4.top+(geo.h[4].cy-b4.top)*.25);await p.touchscreen.tap(c4.x,c4.y);await W(60);
 const t4=await E(()=>{const S=ARC.modules.mole._state;return{score:S.score,st:S.holes[4].m&&S.holes[4].m.st,combo:S.combo}});
 ok(T('4 toucher le visage du personnage : frappe comptée (+10), réaction immédiate'),t4.score==10&&t4.combo==1&&(t4.st=='hit'||t4.st==null),t4);
 // 5. personnage doré : +50
 const b6=geo.h[6].box,c6=await scr((b6.x0+b6.x1)/2,(b6.top+geo.h[6].cy)/2);await p.touchscreen.tap(c6.x,c6.y);await W(60);
 const t6=await E(()=>ARC.modules.mole._state.score);ok(T('5 personnage doré (couronne) : +50'),t6==60,{score:t6});
 // 6. toucher un trou vide (règle d'origine) : coup dans le vide, combo arrêté ; toucher le feutre hors des trous ne compte pas
 const ce=await scr(geo.h[0].cx,geo.h[0].cy);await p.touchscreen.tap(ce.x,ce.y);await W(60);
 const t7=await E(()=>{const S=ARC.modules.mole._state;return{combo:S.combo,misses:S.misses,score:S.score}});ok(T('6 toucher un trou vide : coup dans le vide, combo remis à zéro (règle inchangée)'),t7.combo==0&&t7.score==60,t7);
 // 7. un personnage rentré n'est plus touchable (il disparaît derrière le rebord)
 await E(()=>{const S=ARC.modules.mole._state;S.holes[1].m.st='sink';S.holes[1].m.y=0.001});await W(500);
 const t8=await E(()=>{const S=ARC.modules.mole._state;return{m:!!S.holes[1].m,box:!!S.holes[1].box}});ok(T('7 personnage rentré : disparu sous le rebord, plus de silhouette à toucher'),!t8.m&&!t8.box,t8);
 // 8. visage d'origine utilisé tel quel comme texture
 const fc=await E(()=>{const im=document.createElement('canvas');return{w:MOLE3D.E3.faceT?1:0}});ok(T('8 visage d’origine chargé comme texture du support 3D'),fc.w==1,fc);
 // 9. appareil trop lent : retour automatique au rendu 2D, partie qui continue
 const fb=await E(async()=>{const P=ARC.modules.mole._perf;P.lock=false;P.acc=5;P.n=10;P.q=.45;await new Promise(r=>setTimeout(r,400));const c=document.querySelector('.arcGl');const S=ARC.modules.mole._state;return{off:P.off,gl:c&&!c.hidden,ph:S.phase,r:Math.round(S.holes[4].r)}});
 ok(T('9 appareil trop lent : passage automatique au rendu 2D d’origine, la partie continue'),fb.off&&!fb.gl&&fb.ph=='play',fb);
 ok(T('10 aucune erreur JavaScript'),errs.length==0,errs);await ctx.close()}
console.log(R.filter(x=>x).length+'/'+R.length+' tests réussis');await b.close()})();
