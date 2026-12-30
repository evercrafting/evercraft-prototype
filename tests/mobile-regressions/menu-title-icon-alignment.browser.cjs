// Actual owner-reported Deck options sheet, both entry points and New Deck.
// The entire hit target remains intact when secondary text wraps. Never center
// a simple navigation glyph between the title and description again.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {visitTestRoute,assertSameDocumentVisits}=require('../support/same-document-route.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['webkit','chromium'].includes(engine));
const near=(a,b,m)=>assert(Math.abs(a-b)<=1.5,m+' '+a+' vs '+b);
const cy=r=>r.top+r.height/2;
const cx=r=>r.left+r.width/2;

async function checkRows(rows,label){
 const data=await rows.evaluateAll(es=>es.map(el=>{
  const b=n=>n?.getBoundingClientRect().toJSON(),title=el.querySelector('b'),desc=el.querySelector('small'),
   lead=el.querySelector(':scope>svg:first-child,:scope>.create-deck-icon>svg'),
   next=el.querySelector(':scope>span+svg:last-child');
  const r=el.getBoundingClientRect();
  const text=[title,desc].filter(Boolean).flatMap(n=>{const range=document.createRange();range.selectNodeContents(n);return [...range.getClientRects()].map(q=>({text:q.toJSON(),rail:b(n)}))});
  return {row:b(el),title:b(title),detail:b(desc),lead:b(lead),next:b(next),
   titleLine:parseFloat(getComputedStyle(title).lineHeight),titleFont:parseFloat(getComputedStyle(title).fontSize),
   detailFont:desc&&parseFloat(getComputedStyle(desc).fontSize),name:title.textContent,
   text,overflow:el.scrollWidth>el.clientWidth+1};
 }));
 assert(data.length>=3,label+' real menu rows');
 let previous;
 for(const row of data){
  const msg=label+' '+row.name;
  assert(row.row.width>=44&&row.row.height>=44&&!row.overflow,msg+' target and containment');
  assert.equal(row.titleFont,17,msg+' primary typography');
  if(row.detail){
   assert.equal(row.detailFont,15,msg+' secondary typography');
   near(row.title.left,row.detail.left,msg+' title/detail left rail');
   assert(row.detail.top>=row.title.bottom-1,msg+' description below title');
  }
  for(const icon of [row.lead,row.next].filter(Boolean)){
   near(cy(icon),row.title.top+row.titleLine/2,msg+' icon on first title line');
   assert(icon.left>=row.row.left-1&&icon.right<=row.row.right+1,msg+' icon inside row');
  }
  if(row.lead){
   assert.equal(row.lead.width,20,msg+' leading icon width');
   assert.equal(row.lead.height,20,msg+' leading icon height');
  }
  if(row.next){
   assert.equal(row.next.width,14,msg+' trailing chevron width');
   assert.equal(row.next.height,14,msg+' trailing chevron height');
  }
  if(row.lead)assert(row.lead.right<=row.title.left-1,msg+' leading icon separated');
  if(row.next)assert(row.next.left>=row.title.right-1,msg+' trailing glyph separated');
  for(const {text,rail} of row.text)assert(text.left>=rail.left-1.5&&text.right<=rail.right+1.5,msg+' full label within own rail');
  near(row.title.left,data[0].title.left,msg+' same title column');
  if(row.lead&&data[0].lead)near(cx(row.lead),cx(data[0].lead),msg+' same icon column');
  if(previous)assert(row.row.top>=previous.bottom-1,msg+' no overlapping row targets');
  previous=row.row;
 }
 return data;
}

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  const device=devices[engine==='webkit'?'iPhone 13':'Pixel 7'];
  for(const [width,height] of [[320,568],[360,800],[390,844],[412,915],[440,932],[667,320],[1280,800]]){
   const ctx=await browser.newContext({...width<1000?device:{},viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    const now=Date.now();
    await useLocalLibrary(ctx,'Menu layout QA',{decks:{fixture:{id:'fixture',kind:'personal',name:'Extinction Event',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1,swamp:24},pr:{},status:'draft',runs:[],notes:[],tests:[],newAt:{},visibility:'private',opened:now,created:now}},pins:['fixture']});
    const origin=new URL(host.base).origin;
    await ctx.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url());if(u.origin===origin)return r.continue();
     const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'accept,content-type'};
     if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
     return r.fulfill({status:404,contentType:'application/json',body:'{}',headers});
    });
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(12000);
    const label=engine+' '+width+'x'+height;
    for(const entry of ['home','decks']){
     await p.goto(host.base+'#/'+entry);
     const trigger=p.locator('[data-dmore="fixture"]:visible').first();
     await trigger.click();
     const sheet=p.locator('.deck-options-sheet');await sheet.waitFor();
     await p.evaluate(()=>document.fonts.ready);
     const rows=await checkRows(sheet.locator('.dmore>.printbtn'),label+' '+entry+' pinned');
     assert(rows.some(r=>r.name==='Unpin')&&rows.some(r=>r.name==='Delete deck'),label+' real deck menu');
     await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'hidden'});
    }
    await visitTestRoute(p,host.base+'#/decks');
    const trigger=p.locator('[data-dmore="fixture"]:visible').first();
    await trigger.click();
    const sheet=p.locator('.deck-options-sheet');
    await sheet.getByRole('button',{name:/^Unpin/}).click();
    await sheet.waitFor({state:'hidden'});
    await trigger.click();
    const unpinned=await checkRows(sheet.locator('.dmore>.printbtn'),label+' Library unpinned');
    assert(unpinned.some(r=>r.name==='Pin to top'));
    await sheet.getByRole('button',{name:/^Pin to top/}).click();await sheet.waitFor({state:'hidden'});
    await p.getByRole('button',{name:'New Deck',exact:true}).click();
    const newDeck=p.locator('.sheet.newdeck');await newDeck.waitFor();
    await checkRows(newDeck.locator('.create-deck-option'),label+' New Deck');
    await newDeck.getByRole('button',{name:'Close New Deck'}).click();await newDeck.waitFor({state:'hidden'});
    await p.goto(host.base+'#/cards/commanders');
    const catalog=p.locator('.community-catalog-link:visible');
    await catalog.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    const catalogGeometry=await catalog.evaluate(n=>{
     const box=e=>e.getBoundingClientRect().toJSON(),title=n.querySelector('strong');
     return {row:box(n),title:box(title),chevron:box(n.querySelector(':scope>svg')),line:parseFloat(getComputedStyle(title).lineHeight)};
    });
    near(cy(catalogGeometry.chevron),catalogGeometry.title.top+catalogGeometry.line/2,label+' Discovery catalog chevron on first title line');
    assert.equal(catalogGeometry.chevron.width,14,label+' Discovery catalog chevron width');
    assert.equal(catalogGeometry.chevron.height,14,label+' Discovery catalog chevron height');
    assert(catalogGeometry.row.height>=44,label+' Discovery catalog target');
    assert(catalogGeometry.chevron.right<=catalogGeometry.row.right+1&&catalogGeometry.chevron.left>=catalogGeometry.title.right-1,label+' Discovery catalog chevron containment');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' no page overflow');
    await assertSameDocumentVisits(p,1,label);
    assert.deepEqual(errors,[],label+' page errors');
    console.log(label+' Home + Library deck-options, pin/unpin, New Deck icon/title rails PASS');
   }finally{await ctx.close()}
  }
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
