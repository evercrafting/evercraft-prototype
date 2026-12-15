/* Exercise the real Home → Overview → Decklist path with disposable local decks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd(),base='http://127.0.0.1:8337/';
const alternate='10000000-0000-4000-8000-000000000002';
const defaultId='10000000-0000-4000-8000-000000000001';
const remote=id=>'https://cards.scryfall.io/normal/front/1/0/'+id+'.jpg';
const explicit='img/fixture-alternate.webp';
const defaultLocal='img/gandalf-the-white.webp';
const defaultThumbnail='img/t/gandalf-the-white.webp';
const types={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webp':'image/webp'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const [device,dpr,saveData] of [['iPhone 13',1,false],['Pixel 7',2.75,false],['iPhone 13',1,true]]){
   const ctx=await browser.newContext({...devices[device],deviceScaleFactor:dpr,serviceWorkers:'block'});
   await ctx.addInitScript(({alternate,defaultId,explicit,saveData})=>{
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
    const deck={id:'warm-fixture',name:'Warm fixture',kind:'import',cmd:['gandalf-the-white'],cards:{...Object.fromEntries(entries.map(x=>[x.s,1])),'gandalf-the-white':1},pr:{'fixture-a':{id:alternate,finish:'foil'},'fixture-b':{normal:explicit,finish:'nonfoil'}},runs:[],opened:Date.now()+1000,created:1,edited:1,newAt:{},notes:[],tests:[],target:4};
    localStorage.setItem('ec5',JSON.stringify({session:{name:'Fixture'},decks:{[deck.id]:deck},cardDB:Object.fromEntries(entries.map(x=>[x.s,x]))}));
   },{alternate,defaultId,explicit,saveData});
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
    if(url.href===remote(alternate)||url.href===remote(defaultId)){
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
   const expectedLocal=dpr===1?defaultThumbnail:defaultLocal;
   await page.waitForTimeout(1300);
   const before=new Set(seen);
   if(saveData){assert(!before.has(remote(alternate)));assert(!before.has(explicit));}
   else {
    assert(before.has(remote(alternate)),'Saved foil in first Creature row must be requested before opening');
    assert(before.has(explicit),'Alternate local file must be requested, not an invented thumbnail');
    assert(!before.has('img/t/fixture-alternate.webp'));
    assert(!before.has(remote(defaultId)));
    assert(before.has(expectedLocal),'Default Commander warms responsive asset');
    assert([...before].filter(url=>/^img\/(?:t\/)?fixture-land-/.test(url)).length<=9,'Idle warmup remains capped');
    const decoded=await page.evaluate(()=>[...window.fixtureDecoded]);
    for(const src of [base+expectedLocal,remote(alternate),base+explicit])
      assert(decoded.includes(src),'Tile must finish decoding before the deck is opened: '+src);
   }
   await open.tap();
   await page.getByRole('main').getByRole('link',{name:'Decklist',exact:true}).tap();
   await page.locator('#listmain .grid img.cardimg').first().waitFor();
   const first=page.locator('#listmain .grid img.cardimg');
   const firstThree=await first.evaluateAll(async (images)=>{
    const rows=images.slice(0,3);
    await Promise.all(rows.map(img=>img.decode()));
    return rows.map(img=>[img.alt,img.currentSrc,img.naturalWidth]);
   });
   assert.deepEqual(firstThree.map(x=>x[0]),['Gandalf the White','A Foil Fixture','B Alternate Fixture']);
   assert.equal(await first.first().getAttribute('srcset'),defaultThumbnail+' 244w, '+defaultLocal+' 488w');
   // Chromium can reuse a larger candidate of the same printing at low DPR.
   const commanderSources=dpr===1?[base+defaultThumbnail,base+defaultLocal]:[base+defaultLocal];
   assert(commanderSources.includes(firstThree[0][1]),'Commander must use an exact artwork candidate at the tested DPR');
   assert.deepEqual(firstThree.slice(1).map(x=>x[1]),[remote(alternate),base+explicit]);
   assert(firstThree.every(x=>x[2]>0),'All three first tiles decoded');
   const savedPrinting=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks['warm-fixture'].pr['fixture-a']);
   assert.equal(savedPrinting.id,alternate);
   assert.equal(savedPrinting.finish,'foil');
   console.log(device+': DPR '+dpr+', Save-Data '+saveData+', exact first grid sources decoded; foil preserved.');
   await ctx.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
