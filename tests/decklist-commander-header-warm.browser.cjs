/* Exercise the real Home → Overview → Decklist path with disposable local decks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd(),base='http://127.0.0.1:8337/';
const alternate='10000000-0000-4000-8000-000000000002';
const defaultId='10000000-0000-4000-8000-000000000001';
const remote=id=>'https://cards.scryfall.io/normal/front/1/0/'+id+'.jpg';
const explicit='img/fixture-alternate.webp';
const hero='https://cards.scryfall.io/art_crop/front/b/b/bbd9aba4-6db6-417b-8515-5617f0acdc9b.jpg';
const defaultLocal='img/gandalf-the-white.webp';
const types={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webp':'image/webp'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const [device,dpr,saveData] of [['iPhone 13',1,false],['Pixel 7',2.75,false],['iPhone 13',1,true]]){
   const ctx=await browser.newContext({...devices[device],deviceScaleFactor:dpr,serviceWorkers:'block'});
   await ctx.addInitScript(({alternate,defaultId,explicit,saveData,hero})=>{
    window.EvercraftAccount={localAccess:()=>true};
    localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
    const decode=HTMLImageElement.prototype.decode;
    window.fixtureDecoded=new Set();
    HTMLImageElement.prototype.decode=function(){
      return decode.call(this).then(()=>{window.fixtureDecoded.add(this.currentSrc||this.src);});
    };
    if(saveData)Object.defineProperty(navigator.connection,'saveData',{value:true});
    const card=(s,n,tl,sid)=>({s,n,tl,sid,ci:[],legal:'legal',usd:0});
    const entries=Array.from({length:15},(_,i)=>card('fixture-land-'+i,'Fixture Land '+i,'Basic Land'));
    entries.push(card('fixture-a','A Foil Fixture','Creature',defaultId),card('fixture-b','B Alternate Fixture','Creature'));
    const deck={id:'warm-fixture',name:'Warm fixture',kind:'import',cmd:['ghoulcaller-gisa'],cards:{...Object.fromEntries(entries.map(x=>[x.s,1])),'ghoulcaller-gisa':1},cover:null,pr:{'ghoulcaller-gisa':{id:'bbd9aba4-6db6-417b-8515-5617f0acdc9b',art:hero,finish:'foil'},'fixture-a':{id:alternate,finish:'foil'},'fixture-b':{normal:explicit,finish:'nonfoil'}},runs:[],opened:Date.now()+1000,created:1,edited:1,newAt:{},notes:[],tests:[],target:4};
    localStorage.setItem('ec5',JSON.stringify({session:{name:'Fixture'},decks:{[deck.id]:deck},cardDB:Object.fromEntries(entries.map(x=>[x.s,x]))}));
   },{alternate,defaultId,explicit,saveData,hero});
   const seen=new Set();
   const tilePath=path.join(root,defaultLocal);
   await ctx.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin===new URL(base).origin){
     const name=url.pathname.slice(1)||'index.html';
     seen.add(name);
     const file=name===explicit||(/^img\/fixture-.+\.webp$/.test(name))?tilePath:path.resolve(root,name);
     if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404});
     return r.fulfill({path:file,contentType:types[path.extname(file)]||'application/octet-stream',headers:{'Cache-Control':'public, max-age=3600'}});
    }
    if(url.href===remote(alternate)||url.href===remote(defaultId)||url.href===hero){
     seen.add(url.href);
     await new Promise(r=>setTimeout(r,120));
     return r.fulfill({path:tilePath,contentType:'image/webp',headers:{'Cache-Control':'public, max-age=3600'}});
    }
    return r.abort();
   });
   const page=await ctx.newPage();
   await page.goto(base+'#/home',{waitUntil:'domcontentloaded'});
   const open=page.getByRole('link',{name:'Open Warm fixture'});
   await open.waitFor();
   await open.tap();
   const go=page.getByRole('main').getByRole('link',{name:/^(Edit deck|Decklist)$/});
   await go.waitFor();
   await page.locator(".lay-art img").evaluate(img=>img.decode());
   assert(seen.has(hero),"the actually visible approved original is not deferred by Save-Data");
   await go.tap();
   const art=page.locator('#listmain .decklist-commander-art img');
   await art.waitFor({state:'attached'});
   assert.equal(await art.getAttribute('src'),hero);
   await art.evaluate(e=>e.decode());
   assert(await art.evaluate(e=>e.naturalWidth>0));
   const ordinary=page.locator('#g-fixture-a .open img');
   await ordinary.evaluate(img=>img.decode());
   assert.equal(await ordinary.getAttribute('src'),remote(alternate),"preserve ordinary exact alternate-foil art");
   console.log(device+' Commander header PASS (Save-Data '+saveData+')');
   await ctx.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
