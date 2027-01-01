const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=path.resolve(__dirname,'../..'),engine=process.env.EVERCRAFT_QA_ENGINE||'chromium',wk=engine==='webkit';
const base='/installed-social/installed-ui/';
const allowed=new Set([base+'search-clear.mjs',base+'search-clear.css',base+'emoji.css',base+'group-premium.css','/installed-social/community-decks.css','/installed-social/community-decks-ui.mjs','/installed-social/community-decks-state.mjs']);
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<meta name="viewport" content="width=device-width, initial-scale=1"><style>:root{--ec-type-body:16px;--font:Arial}body{margin:10px;background:#171717;color:white}#staging-friends label{display:grid;gap:4px}input{box-sizing:border-box;height:44px;font:inherit;background:#292a2c;border:0;border-radius:12px;color:inherit}</style><link rel="stylesheet" href="'+base+'search-clear.css"><link rel="stylesheet" href="'+base+'emoji.css"><link rel="stylesheet" href="'+base+'group-premium.css"><link rel="stylesheet" href="/installed-social/community-decks.css"><div id="staging-friends"><div class="emoji-head"><div class="social-search-clear-field"><input type="search" aria-label="Search emojis"></div><button>Close</button></div><div class="social-search-clear-field"><label>Friend code<input type="text" aria-label="Friend lookup"></label></div></div><div id="community"></div>');}
  if(!allowed.has(req.url)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'text/javascript');fs.createReadStream(path.join(root,req.url)).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  for(const width of [320,375,390,430,1280]){
   const ctx=await browser.newContext({...width<1024?devices[wk?'iPhone 13':'Pixel 7']:{},viewport:{width,height:844},reducedMotion:'reduce'});
   const page=await ctx.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
   await page.evaluate(async base=>{
    const {bindSocialSearchClear}=await import(base+'search-clear.mjs');window.events=0;
    for(const input of document.querySelectorAll('#staging-friends input')){
      bindSocialSearchClear(input,input.closest('.social-search-clear-field'));input.addEventListener('input',()=>window.events++);
    }
   },base);
   for(const name of ['Search emojis','Friend lookup']){
    const input=page.getByLabel(name,{exact:true}),clear=input.locator('xpath=ancestor::div[contains(@class,"social-search-clear-field")]').getByRole('button',{name:'Clear search'});
    assert.equal(await clear.isVisible(),false);await input.fill('a search string');
    const before=await page.evaluate(()=>window.events),box=await clear.boundingBox(),field=await input.boundingBox();
    assert(box.width>=44&&box.height>=44);assert(box.x>=field.x&&box.x+box.width<=field.x+field.width+1);assert(Math.abs(box.y+box.height/2-(field.y+field.height/2))<=2);
    await clear.click();assert.equal(await input.inputValue(),'');assert.equal(await page.evaluate(()=>window.events),before+1);assert.equal(await clear.isVisible(),false);
    assert.equal(await input.evaluate(e=>document.activeElement===e),true);
    await input.fill('keyboard');await clear.focus();await page.keyboard.press('Enter');assert.equal(await input.inputValue(),'');assert.equal(await input.evaluate(e=>document.activeElement===e),true);
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await ctx.close();console.log(engine,width,'Social clear hit area, focus, synchronous events and no overflow PASS');
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
