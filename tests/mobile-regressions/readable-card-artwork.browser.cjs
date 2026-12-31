// Exercise the real Synergy grid with a previously decoded compact image and a
// deliberately delayed exact large source. The tiny image must never paint
// on a readable tile, including after a density change.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {deflateSync}=require('node:zlib');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
// Use real raster pixels, as served by Scryfall. WebKit may report an SVG's
// layout-dependent intrinsic width rather than the intended raster resolution.
function rasterCard(width,transparent=false){
 const height=Math.round(width*1.39),r=Math.round(width*.056);
 const data=Buffer.alloc((width*4+1)*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const dx=Math.max(0,r-(x+.5),x+.5-(width-r));
  const dy=Math.max(0,r-(y+.5),y+.5-(height-r));
  const inside=dx*dx+dy*dy<=r*r;
  const offset=y*(width*4+1)+1+x*4;
  data[offset]=inside?0x34:255;data[offset+1]=inside?0x4d:255;
  data[offset+2]=inside?0x35:255;data[offset+3]=inside||!transparent?255:0;
 }
 function chunk(name,body){
  const type=Buffer.from(name),payload=Buffer.concat([type,body]);
  let crc=0xffffffff;
  for(const byte of payload){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const head=Buffer.alloc(4),tail=Buffer.alloc(4);
  head.writeUInt32BE(body.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
  return Buffer.concat([head,payload,tail]);
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
}
(async()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 let releaseLarge,releasePNG;
 const allowLarge=new Promise(resolve=>releaseLarge=resolve),allowPNG=new Promise(resolve=>releasePNG=resolve);
 // The production shell pins app.js with SRI. Instrument the loopback fixture
 // once and pin those exact bytes too; never disable the integrity check.
 const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
 const source=readFileSync('app.js','utf8');
 const marker='function synergyPageState(deck){';
 assert.equal(source.split(marker).length,2);
 const instrumented=source.replace(marker,`window.cardQualityQA={prime:async(name,id)=>{
       const old=synergyCard(name);
       const small=We(id,"small"),large=We(id,"large"),normal=We(id,"normal");
       resolvedSynergyCards.set(nt(name),{...old,sid:id,remote:{small,normal,large}});
       await bn(small,true);return {small,large,normal};
     }};`+marker);
 const originalDigest=hash(source),fixtureDigest=hash(instrumented);
 assert.notEqual(fixtureDigest,originalDigest);
 const originalPin='app.js?v=5.0.release-'+originalDigest+'-diagnostics1';
 const fixturePin='app.js?v=5.0.release-'+fixtureDigest+'-diagnostics1';
 function pinInstrumentedHTML(bytes){
   const html=bytes.toString();
   assert.equal(html.split(originalPin).length,2,'exact production pin exists');
   return html.replace(originalPin,fixturePin);
 }
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>{
   if(name==='/index.html')return pinInstrumentedHTML(bytes)
     .replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,'');
   if(name==='/app.js')return instrumented;
   return bytes;
 }});
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(context,'Readable card artwork QA');
  const fixture=await commanderBrowserFixture();
  const requested=[];
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
    // The synthetic published Pages receipt must name the same instrumented bytes as the loopback shell.
    if(payload)return route.fulfill({body:url.pathname.endsWith('/index.html')?pinInstrumentedHTML(payload):payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
    if(url.origin===new URL(host.base).origin)return route.continue();
    if(url.hostname==='cards.scryfall.io'&&url.pathname.includes(id)){
      const tier=url.pathname.split('/')[1];requested.push(tier);
      if(tier==='large')await allowLarge;
      if(tier==='png')await allowPNG;
      const width=tier==='small'?146:tier==='normal'?488:tier==='png'?745:672;
      return route.fulfill({contentType:'image/png',body:rasterCard(width,tier==='png')});
    }
    return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Analyze deck',exact:true}).tap();
  await page.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:60000});
  await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();
  const tiles=page.locator('.synergy-results [data-synergy-name]');
  await page.getByRole("heading",{name:"Best Synergies",exact:true}).waitFor();
  await tiles.first().waitFor({timeout:60000});
  const name=await tiles.first().getAttribute('data-synergy-name');
  const source=await page.evaluate(async({name,id})=>window.cardQualityQA.prime(name,id),{name,id});
  assert(requested.includes('small'),'compact artwork is actually decoded and cached');
  // Remount the result rows with the new exact row metadata, then go to grid.
  const query=page.locator('#deck-synergy-query');
  await query.fill(name);
  await page.getByRole('button',{name:'Switch to list view'}).tap();
  await page.getByRole('button',{name:'Switch to grid view'}).tap();
  const row=page.locator('.synergy-results [data-synergy-name='+JSON.stringify(name)+']');
  const image=row.locator('img.synergy-row-art');
  await image.waitFor({state:'attached'});
  assert.notEqual(await image.getAttribute('src'),source.small,'cached tiny image cannot become the final grid artwork');
  assert.equal(await image.evaluate(el=>el.hidden),true,'large art remains hidden until decoded');
  releaseLarge();
  await page.waitForFunction(({name,large})=>[...document.querySelectorAll('.synergy-results [data-synergy-name]')].find(row=>row.dataset.synergyName===name)?.querySelector('img')?.getAttribute('src')===large,{name,large:source.large},{timeout:25000});
  await page.waitForFunction(({name,large})=>{const el=[...document.querySelectorAll('.synergy-results [data-synergy-name]')].find(row=>row.dataset.synergyName===name)?.querySelector('img.synergy-row-art');return el?.currentSrc===large&&el.complete&&el.naturalWidth===672&&!el.hidden},{name,large:source.large},{timeout:25000}).catch(async error=>{console.error('Exact-art decode state',await image.evaluate(el=>({src:el.getAttribute('src'),currentSrc:el.currentSrc,complete:el.complete,width:el.naturalWidth,height:el.naturalHeight,hidden:el.hidden})),{requested});throw error});
  assert.equal(await image.evaluate(el=>el.naturalWidth),672);
  assert.equal(await image.evaluate(el=>el.hidden),false);
  const cornerShot=await image.screenshot({scale:"css",animations:"disabled"});
  const pixels=await page.evaluate(async base64=>{
    const shot=new Image();shot.src="data:image/png;base64,"+base64;await shot.decode();
    const canvas=document.createElement("canvas");canvas.width=shot.width;canvas.height=shot.height;
    const c=canvas.getContext("2d");c.drawImage(shot,0,0);const w=shot.width,h=shot.height,data=c.getImageData(0,0,w,h).data;
    const bright=(x,y)=>Math.min(...data.subarray((y*w+x)*4,(y*w+x)*4+3))>200;
    const rx=w*.056,ry=h*.0405;const counts=[];
    for(const right of [false,true])for(const bottom of [false,true]){
      let count=0;for(let x=0;x<rx;x++)for(let y=0;y<ry;y++){
        if(Math.hypot((x+.5-rx)/rx,(y+.5-ry)/ry)<1.10)continue;
        if(bright(right?w-1-x:x,bottom?h-1-y:y))count++;
      }counts.push(count);
    }
    return counts;
  },cornerShot.toString("base64"));
  assert.deepEqual(pixels,[0,0,0,0],"shared browse scan clip removes all four white backing wedges");
  const handle=await image.elementHandle();
  await page.getByRole('button',{name:'Switch to grid view'}).tap();
  await page.getByRole('menuitemradio',{name:'One column'}).click();
  assert.equal(await handle.evaluate(el=>el.isConnected&&el.naturalWidth===672),true,'density change retains the sharp decoded card');
  // Open the actual shared fullscreen viewer. Native OS callout itself
  // requires hardware; verify its raw-source admission and decoded handoff.
  await row.tap();
  const center=page.locator(".viewer #track .slot:not(.side) .slide[data-art-name="+JSON.stringify(name)+"]");
  await center.waitFor({timeout:20000});
  await center.tap();
  const full=page.locator(".lb .lb-img:not([aria-hidden])");
  await full.waitFor({timeout:20000});
  await page.waitForFunction(()=>document.querySelector(".lb .lb-img")?.naturalWidth>0);
  await page.waitForFunction(()=>!document.querySelector(".lb")?.classList.contains("is-shared-moving"));
  const rect=await full.boundingBox();
  const prevented=()=>full.evaluate(img=>!img.dispatchEvent(new PointerEvent("contextmenu",{pointerType:"touch",bubbles:true,cancelable:true})));
  assert.equal(await prevented(),false,"native image actions remain available even before the exact PNG arrives");
  releasePNG();
  await page.waitForFunction(id=>{const image=document.querySelector(".lb .lb-img");return image?.currentSrc.includes("/png/")&&image.currentSrc.includes(id)&&image.naturalWidth===745},id,{timeout:25000});
  assert.equal(await full.getAttribute("data-ec-raw-card-lift"),null);
  assert.deepEqual(await full.boundingBox(),rect,"exact PNG handoff preserves settled viewer geometry");
  assert.equal(await prevented(),false,"the safe card retains native image actions");
  await page.getByRole("button",{name:"Close enlarged card"}).tap();
  assert.deepEqual(errors,[]);
  await context.close();
 }finally{releaseLarge();releasePNG();await browser.close();await host.close()}
 console.log('Readable card artwork cache, slow exact source, and density regression passed');
})().catch(error=>{console.error(error);process.exit(1)});
