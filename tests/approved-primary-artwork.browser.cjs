const { chromium,webkit,devices }=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const { serveHomeScreen,useLocalLibrary }=require('./support/local-home-screen.cjs');
const fs=require('fs/promises'),assert=require('node:assert/strict'),widths=(process.env.EVERCRAFT_ARTWORK_WIDTHS||'320,390,430').split(',').map(Number),dpr=Number(process.env.EVERCRAFT_ARTWORK_DPR||1),cases={
 cards:['.directory-hero','.directory-masthead h1','#cq','.directory-tabs'],
 new:['.magic-original-art','.magic-title-row h1','#cq','.magic-tabs'],
 decks:['.library-original-art','#deck-library-title','#dq','.deck-masthead-row'],
 home:['.home-original-art','.hello h1'],
 tools:['.tools-original-art','.tools-hero h1']
};
(async()=>{
const server=await serveHomeScreen(()=>process.cwd());
const browser=await (process.env.ENGINE==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
try{
const dir=process.env.SHOTS;if(dir)await fs.mkdir(dir,{recursive:true});
const expectedRoutes={
  cards:{file:"forgotten-realm-",ratio:1448/1086},new:{file:"voyager-",ratio:1672/941},
  decks:{file:"golden-athenaeum-",ratio:1672/941}
};
const unchanged={
  home:"home-citadel.webp",tools:"deck-library.webp"
};
const before=process.env.EVERCRAFT_ARTWORK_BASELINE
  ?new Map((await fs.readFile(process.env.EVERCRAFT_ARTWORK_BASELINE,"utf8")).split("\n").filter(x=>/^(320|390|430) /.test(x)).map(x=>{
    const [width,route]=x.split(" ",2);return [width+":"+route,JSON.parse(x.slice(width.length+route.length+2))];
  })):null;
const scope=new URL(server.base).origin;
const { PNG }=require(process.env.EVERCRAFT_PNGJS||'pngjs');
async function capturePainting(page,width,route,path){
  const image=PNG.sync.read(await page.screenshot({path,scale:'css',timeout:12000}));
  const samples=[];
  for(let y=16;y<65;y+=2)for(let x=0;x<width;x+=5){
    const k=(y*image.width+x)*4;
    samples.push(.213*image.data[k]+.715*image.data[k+1]+.072*image.data[k+2]);
  }
  const average=samples.reduce((a,b)=>a+b)/samples.length;
  const variance=samples.reduce((a,b)=>a+(b-average)**2,0)/samples.length;
  assert(variance>120,width+' '+route+' actually painted from behind status chrome: '+variance.toFixed(2));
}
for(const width of widths){
 const context=await browser.newContext({...devices['iPhone 13'],viewport:{width,height:width===320?568:width===390?844:932},deviceScaleFactor:dpr,reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(({width})=>{Object.defineProperty(navigator,'standalone',{value:true});window.__EC5_INSTALLED_LOCAL_SHELL=true;document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--sat',(width===320?20:width===390?47:59)+'px'));},{width});
 await useLocalLibrary(context,'Banner QA');
 await context.route(url=>url.origin!==scope,r=>r.abort());
 const page=await context.newPage();page.setDefaultTimeout(15000);
 for(const [route,selectors] of Object.entries(cases)){
  await page.goto(server.base+'#/'+route,{waitUntil:'domcontentloaded'});await page.locator(selectors[0]+' img.primary-artwork-image').waitFor({state:'visible'});
  const numbers=await page.evaluate(async ([art,title,search,tray])=>{
   const im=document.querySelector(art+' .primary-artwork-image');await im.decode();await document.fonts.ready;
   const measure=s=>{const b=(s&&document.querySelector(s))?.getBoundingClientRect();return b?[...['x','y','width','height'].map(p=>Math.round(b[p]))]:null};
   return {art:measure(art),raster:measure(art+' img'),title:measure(title),search:measure(search),tray:measure(tray),bar:measure('#app>.bar'),frost:measure('.primary-header-frost'),src:im.currentSrc.split('/').at(-1),size:[im.naturalWidth,im.naturalHeight],fit:getComputedStyle(im).objectFit,filter:getComputedStyle(im).filter,blur:getComputedStyle(document.querySelector('.primary-header-frost')).backdropFilter,sharp:[...document.querySelectorAll('#app>.bar .brand,#app>.bar .notify-bell,#app>.bar .avbtn')].every(el=>getComputedStyle(el).filter==='none'&&getComputedStyle(el).backdropFilter==='none'),paintings:document.querySelectorAll(art+' img').length,standalone:document.documentElement.classList.contains('ios-home-screen')};
  },selectors);
  const ref=before?.get(width+":"+route),expected=expectedRoutes[route];
  if(ref)for(const key of ["title","search","tray","bar","frost"])
    assert.deepEqual(route==="home"&&key==="title"?numbers[key].filter((_,i)=>i!==2):numbers[key],route==="home"&&key==="title"?ref[key].filter((_,i)=>i!==2):ref[key],width+" "+route+" retains "+key+" geometry");
  assert(numbers.standalone&&numbers.sharp&&numbers.paintings===1&&numbers.blur.includes("blur(10px)"));
  if(expected){
    assert(numbers.src.startsWith(expected.file)&&numbers.fit==="contain"&&numbers.filter==="none");
    if(width*dpr>896)assert.notEqual(numbers.src,expected.file+"896.webp","High-DPR uses the full native-width rendition");
    assert(Math.abs(numbers.raster[3]-width/expected.ratio)<=1,width+" "+route+" keeps full source aspect ratio");
    assert.equal(numbers.raster[0],0);
    assert.equal(numbers.raster[2],width);
    assert(numbers.raster[1]===0&&numbers.raster[3]>numbers.frost[3]+45,"The same painting continues from underneath glass into a substantial crisp portion");
  }else{
    assert.equal(numbers.src,unchanged[route]);
    if(ref)assert.deepEqual(numbers.raster,ref.raster);
  }
  console.log(width,route,JSON.stringify(numbers));
  if(expected)await capturePainting(page,width,route,dir&&dir+'/'+width+'-'+route+'.png');
  if(expected&&width===390){
    const fixed=await page.evaluate(async()=>{
      const frame=document.querySelector("#app>.bar"), main=document.querySelector("#app>main.screen");
      const origin=frame.getBoundingClientRect().top;
      const controls=[...frame.querySelectorAll(".brand,.notify-bell,.avbtn")];
      main.scrollTop=132;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return {drift:frame.getBoundingClientRect().top-origin,moved:main.scrollTop,
        noBlur:controls.every(el=>getComputedStyle(el).filter==="none"&&getComputedStyle(el).backdropFilter==="none")};
    });
    assert(fixed.moved>=100&&Math.abs(fixed.drift)<1&&fixed.noBlur,"Scrolling content leaves shared foreground controls anchored and sharp");
    if(dir)await page.screenshot({path:dir+'/'+width+'-'+route+'-scroll.png',scale:"css",timeout:12000});
  }
 }
 if(width===390){
   const deck='.library-original-art img.primary-artwork-image';
   const waitDeck=p=>p.locator(deck).evaluate(im=>im.decode());
   for(let i=0;i<4;i++){
     // Independent fresh document, then a true first-route deep link and a warm reload.
     const fresh=await context.newPage();
     await fresh.goto(server.base+'#/decks',{waitUntil:'domcontentloaded'});
     await waitDeck(fresh); await capturePainting(fresh,width,'direct library '+i);
     await fresh.reload({waitUntil:'domcontentloaded'});
     await waitDeck(fresh); await capturePainting(fresh,width,'reloaded library '+i);
     await fresh.close();
   }
   for(let i=0;i<8;i++){
     await page.goto(server.base+'#/'+(i%2?'new':'cards'),{waitUntil:'domcontentloaded'});
     await page.locator((i%2?'.magic-original-art':'.directory-hero')+' img.primary-artwork-image').waitFor();
     await page.goto(server.base+'#/decks',{waitUntil:'domcontentloaded'});
     await waitDeck(page); await capturePainting(page,width,'switched library '+i);
   }
   console.log('Library paint: 4 standalone direct navigations + 4 warm reloads + 8 route switches');
 }
 await context.close();
}
}finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
