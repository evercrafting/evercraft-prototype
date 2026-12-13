/* Browser fixture only: delays the exact overview original, not the bundled tile. */
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd();
const printing='61741337-1f9d-42f2-8e79-c7bae436ec59';
const cover='https://cards.scryfall.io/art_crop/front/6/1/'+printing+'.jpg';
const second='https://cards.scryfall.io/art_crop/front/2/0/20094a0c-ea67-4c62-811a-5225f70d41f4.jpg';
const tile='img/tiles/gandalf-yanner-cover.webp';
const types={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
(async()=>{
 const base='http://127.0.0.1:8336/';
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const device of ['iPhone 13','Pixel 7']){
   let release, requestCount=0, otherRequests=0, loaded=false;
   const gate=new Promise(resolve=>release=resolve);
   const ctx=await browser.newContext({...devices[device],serviceWorkers:'block'});
   await ctx.addInitScript(({cover,printing,second})=>{
    window.EvercraftAccount={localAccess:()=>true};
    localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
    const make=(id,name,slug,art,offset,print)=>({id,name,kind:'import',cmd:[slug],cards:{[slug]:1},pr:print?{[slug]:{id:print,finish:'foil',art,artist:'Fixture Artist'}}:{},cover:print?null:{art},col:'#dde3ea',runs:[],plan:null,status:'draft',opened:Date.now()-offset,created:1,edited:1,newAt:{},notes:[],tests:[],target:4,visibility:'private'});
    if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},decks:{
     'lead-fixture':make('lead-fixture','Lead fixture','gandalf-the-white',cover,0,printing),
     'next-fixture':make('next-fixture','Second fixture','kaalia-of-the-vast',second,2000)
    }});
   },{cover,printing,second});
   await ctx.route(url=>url.origin===new URL(base).origin,async route=>{
     const file=path.resolve(root,new URL(route.request().url()).pathname.slice(1)||'index.html');
     if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
     return route.fulfill({path:file,contentType:types[path.extname(file)]||'application/octet-stream'});
   });
   await ctx.route(url=>url.href===cover||url.href===second,async route=>{
    if(route.request().url()===second){otherRequests++;return route.abort();}
    requestCount++;
    await gate;
    await route.fulfill({path:path.join(root,tile),contentType:'image/webp'});
    loaded=true;
   });
   await ctx.route(url=>url.origin!==new URL(base).origin&&url.href!==cover&&url.href!==second,r=>r.abort());
   const page=await ctx.newPage();page.setDefaultTimeout(9000);page.on('pageerror',error=>console.log('PAGE',error));
   await page.goto(base+'#/home',{waitUntil:'domcontentloaded'});
   const featured=page.locator('#dt-lead-fixture');
   await featured.getByRole('heading',{name:'Lead fixture'}).waitFor();
   assert.equal(await featured.locator('.bg').evaluate(e=>e.getAttribute('src')),tile);
   await featured.locator('.bg').evaluate(e=>e.decode());
   await page.waitForTimeout(1200);
   const startedBeforeEntering=requestCount;
   if(process.env.EVERCRAFT_EXPECT_UNWARMED==='1'){
    assert.equal(startedBeforeEntering,0,'baseline already requested exact Overview cover from Home');
    await featured.getByRole('link',{name:'Open Lead fixture'}).tap();
    const hero=page.locator('#heroart');
    await hero.waitFor({state:'attached'}).catch(async error=>{console.log(page.url(),await page.locator('main').innerText());throw error;});
    assert.equal(await hero.evaluate(e=>e.naturalWidth),0);
    assert.equal(await hero.getAttribute('src'),cover);
    await page.waitForTimeout(120);
    assert(requestCount>0);
    release();
    await hero.evaluate(e=>e.decode());
    console.log(device+': baseline exact art not requested on Home; Overview hero had no loaded pixels until released.');
    await ctx.close();
    continue;
   }
   assert.equal(startedBeforeEntering,1,'Home warms the exact Overview original once before any deck click');
   assert.equal(otherRequests,0,'Do not fetch full originals for other decks');
   release();
   await page.waitForFunction(url=>performance.getEntriesByName(url).some(entry=>entry.responseEnd>0),cover);
   assert.equal(loaded,true);
   await featured.getByRole('link',{name:'Open Lead fixture'}).tap();
   const hero=page.locator('#heroart');
   await hero.waitFor({state:'attached'}).catch(async error=>{console.log(page.url(),await page.locator('main').innerText());throw error;});
   assert.equal(await hero.getAttribute('src'),cover,'Overview continues to show the exact selected art at original fidelity');
   await hero.evaluate(e=>e.decode());
   assert.equal(await hero.evaluate(e=>e.naturalWidth>0),true);
   await page.getByRole('link',{name:'Back to Decks',exact:true}).click();
   const tileAgain=page.locator('#dt-lead-fixture > .deck-tile-art > img.bg');
   await tileAgain.evaluate(e=>e.decode());
   assert.equal(await tileAgain.getAttribute('src'),tile,'Library keeps its same-printing tile rather than loading full originals');
   assert.equal(otherRequests,0);
   console.log(device+': warm Home starts the single exact hero, overview preserves original, library preserves tile, no second-deck original.');
   await ctx.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
