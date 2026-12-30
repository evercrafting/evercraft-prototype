const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
// Match the publisher and the browser's Chicago calendar, including evenings
// when the UTC date has already advanced to the following day.
const chicagoToday=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const date=days=>new Date(Date.parse(chicagoToday+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const oid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const base=(i,day)=>['Coverage Fixture '+(i===3?'Reprint':'Artifact'),oid,'qa',String(i),day,['nonfoil'],[],'https://scryfall.com/card/qa/'+i,id(i),id(i),'en'];
const future=i=>[...base(i,date(40)),'Coverage Fixture Set','',i===3,'normal','Artifact',[],'{1}'];
const shared={schema:1,asOf:date(0),printingCoverageDays:45,previews:[],prints:[base(4,date(0)),base(5,date(0))],previewPrints:[future(1),future(2),future(3)]};
const bundle={generated:new Date().toISOString(),previews:[],prints:[],precons:[],sl:[],fitsG:[],printsG:[],sets:[]};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/feed5.json'?JSON.stringify(bundle):bytes});
 let browser;
 try{
  browser=await (engine==='webkit'?webkit.launch():chromium.launch({args:['--no-sandbox'],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
  const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],serviceWorkers:'block',timezoneId:'America/Chicago',reducedMotion:'reduce'});
  await useLocalLibrary(ctx,'Exact release QA');
  const art=fs.readdirSync('img/upcoming').find(name=>name.endsWith('.webp'));
  await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
    const url=route.request().url();
    if(url.endsWith('/card-data/releases.json'))return route.fulfill({json:shared});
    if(url.startsWith('https://cards.scryfall.io/'))return route.fulfill({path:'img/upcoming/'+art,contentType:'image/webp'});
    return route.abort();
  });
  const page=await ctx.newPage();
  await page.goto(host.base+'#/new/previews?all=1',{waitUntil:'domcontentloaded'});
  await page.locator('[data-magic-preview-exact="'+id(3)+'"]').waitFor();
  const keys=await page.locator('[data-release-group="previews"] [data-magic-preview-exact]').evaluateAll(nodes=>nodes.map(n=>n.dataset.magicPreviewExact));
  assert.deepEqual(new Set(keys),new Set([id(1),id(2),id(3)]));
  await page.evaluate(()=>location.hash='#/cards');
  await page.getByRole('tab',{name:'Upcoming Cards'}).click();
  await page.locator('[data-directory-exact="'+id(2)+'"]').waitFor();
  assert.equal(await page.locator('[data-directory-exact="'+id(1)+'"]').count(),1);
  await page.evaluate(()=>location.hash='#/new/printings');
  await page.locator('[data-magic-printing-exact="'+id(5)+'"]').waitFor();
  assert.equal(await page.locator('[data-magic-printing-exact="'+id(4)+'"]').count(),1);
  await ctx.close();
 }finally{await browser?.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
