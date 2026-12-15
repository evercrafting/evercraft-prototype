const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const base=process.env.EVERCRAFT_TEST_URL||'http://127.0.0.1:8146/';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const baseline=process.argv[2]==='baseline';

const spec=[
 ['qa-diregraf-colossus','Diregraf Colossus','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','ord',11],
 ['qa-disciple-of-bolas','Disciple of Bolas','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2','ord',12],
 ['qa-headless-rider','Headless Rider','cccccccc-cccc-4ccc-8ccc-ccccccccccc3','ord',13],
 ['qa-lord-of-the-accursed','Lord of the Accursed','dddddddd-dddd-4ddd-8ddd-ddddddddddd4','ord',14],
];
const other='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5';
const url=(id,quality='normal')=>'https://cards.scryfall.io/'+quality+'/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg';
const printing=Object.fromEntries(spec.map(([s,n,id,set,cn],i)=>[s,{id,set,cn:String(cn),finish:'foil',...(i===3?{}:{normal:url(id),large:url(id,'large')})}]));
const cards=Object.fromEntries(spec.map(([s])=>[s,1]));
const cardDB=Object.fromEntries(spec.map(([s,n,id,set,cn],i)=>[s,{s,n,sid:i===3?other:id,mv:3,mc:'{2}{B}',tl:'Creature — Zombie',sec:'Creature',ci:['B'],legal:'legal',usd:1,set:set.toUpperCase(),setName:'Synthetic sample',cn:String(cn),fin:['nonfoil','foil'],remote:{normal:url(i===3?other:id),large:url(i===3?other:id,'large')},ot:''}]));
const deck={id:'art-fixture',name:'Synthetic Gisa artwork regression',kind:'import',cmd:['ghoulcaller-gisa'],cards:{...cards,'ghoulcaller-gisa':1,swamp:95},status:'complete',visibility:'private',audiences:{friends:false,pods:[],discover:false},pr:printing,runs:[],newAt:{},created:1,edited:1,opened:1};
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#1c2a52"/></svg>';
const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2'};
(async()=>{
 const br=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
 for(const device of ['iPhone 13','Pixel 7']){
 const ctx=await br.newContext({...devices[device],serviceWorkers:'block'});
 let restored=false,hitSlow=0;
 await ctx.addInitScript(({deck,cardDB})=>{
  localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
  window.__EC5_LOCAL_DECK_MODE=true;
  localStorage.ec5=JSON.stringify({session:{name:'QA'},decks:{[deck.id]:deck},pins:[],profile:{name:'QA'},cardDB,prefs:{target:3}});
 },{deck,cardDB});
 await ctx.route('**/*',async r=>{
 const u=new URL(r.request().url());
 if(u.origin==='https://cards.scryfall.io'){
   const id=u.pathname.split('/').at(-1).split('.')[0],retry=u.searchParams.has('ec-art-retry');
   if(id===spec[0][2]&&!retry)return r.fulfill({status:404,body:''});
   if(id===spec[0][2]&&retry){hitSlow++;await new Promise(ok=>setTimeout(ok,7100));}
   if(id===spec[1][2]&&!retry&&u.pathname.startsWith('/normal/'))return r.fulfill({status:404,body:''});
   if(id===spec[2][2]&&!restored)return r.fulfill({status:503,body:''});
   return r.fulfill({contentType:'image/svg+xml',body:svg});
 }
 if(r.request().url().startsWith(base))return r.continue();
 return r.abort();
 });
 const page=await ctx.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>console.error('browser error:',e.message));
 await page.goto(base+'?test=#/list/art-fixture',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/Diregraf Colossus, open card detail/}).waitFor();
 const tie=s=>page.locator('#g-'+s+' button.open');
 const dire=tie(spec[0][0]), disciple=tie(spec[1][0]), headless=tie(spec[2][0]), lord=tie(spec[3][0]);
 await dire.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('#g-qa-diregraf-colossus [data-import-art-recovering]')||document.querySelector('#g-qa-diregraf-colossus .img-fallback'));
 const nw=l=>l.evaluate(n=>n.querySelector('img')?.naturalWidth||0);
 if(baseline){
   await dire.locator('.img-fallback').waitFor({timeout:11000});
   assert.equal(await nw(dire),0);
   assert.equal((await lord.locator('img').getAttribute('src')).includes(other),true);
 } else {
   await page.waitForFunction(()=>document.querySelector('#g-qa-diregraf-colossus img')?.naturalWidth>0,{},{timeout:14000});
   assert.equal(await dire.locator('.img-fallback').count(),0);
   assert.ok(hitSlow>=1);
   for(const [l,id] of [[dire,spec[0][2]],[disciple,spec[1][2]],[lord,spec[3][2]]]){
    await l.scrollIntoViewIfNeeded();
    await page.waitForFunction(id=>Array.from(document.querySelectorAll('#listmain .open img')).some(e=>e.naturalWidth>0&&e.currentSrc.includes(id)),id);
    assert.match(await l.locator('img').getAttribute('src'),new RegExp(id));
   }
   await headless.scrollIntoViewIfNeeded();
   await headless.locator('.img-fallback').waitFor();
   restored=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await page.waitForFunction(()=>document.querySelector('#g-qa-headless-rider img')?.naturalWidth>0);
   assert.equal(await headless.locator('.img-fallback').count(),0);
 }
 const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks['art-fixture']);
 assert.deepEqual(saved.pr,printing);
 assert.deepEqual(saved.cards,deck.cards);
 console.log(device,baseline?'REPRO: slow exact art replaced by placeholder; bare foil takes different printing':'PASS: slow exact retry, bare saved foil, reconnect, no saved deck writes');
 await ctx.close();
 }
 }finally{await br.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
