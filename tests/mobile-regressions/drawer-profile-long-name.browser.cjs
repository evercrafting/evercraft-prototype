// Real sidebar navigation with a worst-case supported display name. It must
// remain fully readable without shrinking the avatar or panning sideways.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine),'run the actual mobile engine');
const longName='W'.repeat(80); // profile display-name input permits 80 characters
const profiles=[{width:320,height:568,name:longName},{width:375,height:667,name:longName},
 {width:430,height:932,name:longName},{width:667,height:320,name:longName},
 {width:1280,height:800,name:longName,desktop:true},{width:320,height:568,name:'QA Owner'}];

async function assertDrawer(drawer,label,name){
 const g=await drawer.evaluate(el=>{
  const box=n=>n.getBoundingClientRect().toJSON();
  const scroll=el.querySelector('.dr-scroll'),row=el.querySelector('.dr-acct'),
   avatar=row.querySelector(':scope>.avatar'),copy=row.querySelector(':scope>div'),
   title=copy.querySelector('b'),detail=copy.querySelector('small');
  const lines=n=>{const r=document.createRange();r.selectNodeContents(n);return [...r.getClientRects()].filter(v=>v.width&&v.height).map(v=>v.toJSON())};
  return {scroll:box(scroll),overflow:scroll.scrollWidth-scroll.clientWidth,
   row:box(row),avatar:box(avatar),copy:box(copy),name:title.textContent,
   title:box(title),detail:box(detail),titleLines:lines(title),detailLines:lines(detail),
   titleFont:parseFloat(getComputedStyle(title).fontSize),detailFont:parseFloat(getComputedStyle(detail).fontSize)};
 });
 const horizontal=(inner,outer)=>inner.left>=outer.left-1&&inner.right<=outer.right+1;
 assert.equal(g.name,name,label+' exact display name is preserved');
 assert(g.overflow<=1,label+' no horizontal drawer scroll: '+g.overflow);
 assert(horizontal(g.row,g.scroll),label+' profile tile fits scrollport');
 assert(horizontal(g.avatar,g.row)&&horizontal(g.copy,g.row),label+' avatar and copy fit profile tile');
 assert(Math.abs(g.avatar.width-44)<=1&&Math.abs(g.avatar.height-44)<=1,label+' avatar remains 44px');
 assert(g.copy.left>=g.avatar.right+1,label+' name cannot overlap avatar');
 assert(g.row.height>=44,label+' profile remains an effective tap target');
 assert.equal(g.titleFont,17,label+' shared row-title size');
 assert.equal(g.detailFont,15,label+' shared secondary-text size');
 assert(g.detail.top>=g.title.bottom-1,label+' status remains below name');
 assert(g.titleLines.length>0&&g.detailLines.length>0,label+' rendered text');
 for(const rect of [...g.titleLines,...g.detailLines])
  assert(horizontal(rect,g.copy)&&rect.top>=g.row.top-1&&rect.bottom<=g.row.bottom+1,label+' full text remains contained');
 if(name===longName)assert(g.titleLines.length>1,label+' long unbroken name wraps, not clips');
}

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=engine==='webkit'?await webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
   await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  const device=devices[engine==='webkit'?'iPhone 13':'Pixel 7'];
  for(const {width,height,name,desktop} of profiles){
   const ctx=await browser.newContext({...desktop?{}:device,viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    await useLocalLibrary(ctx,name,{profile:{name}});
    const origin=new URL(host.base).origin;
    await ctx.route('**/*',r=>{
     const req=r.request();if(new URL(req.url()).origin===origin)return r.continue();
     const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS',
      'access-control-allow-headers':req.headers()['access-control-request-headers']||'accept,content-type'};
     if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
     if(new URL(req.url()).hostname==='api.scryfall.com'&&new URL(req.url()).pathname==='/cards/collection')
      return r.fulfill({json:{object:'list',data:[],not_found:[],has_more:false},headers});
     return r.fulfill({status:404,contentType:'application/json',body:'{}',headers});
    });
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
    const choose=l=>desktop?l.click():l.tap();
    await page.goto(host.base+'#/settings');await page.locator('.settings-hub').waitFor();
    const label=engine+' '+width+'x'+height+' '+(name===longName?'80-char name':'short name');
    const drawer=page.getByRole('dialog',{name:'Menu'});
    const open=async()=>{await choose(page.getByRole('button',{name:'Open menu',exact:true}));await drawer.waitFor();
     await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});};
    await open();await assertDrawer(drawer,label,name);
    await choose(drawer.getByRole('link',{name:'Profile',exact:true}));
    await page.waitForURL('**/#/profile');await drawer.waitFor({state:'hidden'});
    await open();await assertDrawer(drawer,label+' reopened',name);
    await choose(drawer.getByRole('link',{name:'Settings',exact:true}));
    await page.waitForURL('**/#/settings');await drawer.waitFor({state:'hidden'});
    await page.locator('.settings-hub').waitFor();assert.deepEqual(errors,[],label+' no page errors');
    console.log(label+' profile tile containment and Profile/Settings links PASS');
   }finally{await ctx.close()}
  }
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
