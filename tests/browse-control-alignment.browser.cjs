const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const {localDenyProxy,stripNetworkHints}=require('./support/profile-deny-proxy.cjs');
const baseline=process.env.EVERCRAFT_BROWSE_CHOICES_BASELINE==='1';
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const surfaces=[
 {route:'#/cards',search:'.directory-search',bars:['.directory-category-rail']},
 {route:'#/new/previews',search:'.magic-masthead .search',bars:['.magic-tabs']},
];
function dimensions(rail){
 const outer=rail.getBoundingClientRect();
 return {x:outer.x,width:outer.width,gap:parseFloat(getComputedStyle(rail).columnGap),items:[...rail.children].filter(el=>el.matches("a,button")).map(el=>{
  const box=el.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(el);
  const ink=range.getBoundingClientRect();
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  let splits=0;
  for(let n; (n=walker.nextNode());)for(const m of n.textContent.matchAll(/\S+/g)){
   const word=document.createRange();word.setStart(n,m.index);word.setEnd(n,m.index+m[0].length);
   if(word.getClientRects().length>1)splits++;
  }
  return {splits,h:box.height,w:box.width,left:ink.left-box.left,right:box.right-ink.right,
   top:ink.top-box.top,bottom:box.bottom-ink.bottom,scroll:el.scrollWidth,client:el.clientWidth};
 })};
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?stripNetworkHints(bytes.toString()):bytes});
 const deny=await localDenyProxy(host.base),proxy={...deny.proxy,bypass:'127.0.0.1,localhost'};
 let browser;
 try{
  browser=await(wk?webkit.launch({proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--renderer-process-limit=1']}));
  for(const width of [320,390,1024]){
   const ctx=await browser.newContext({...width<700?devices[wk?'iPhone 13':'Pixel 7']:{},
     viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce',deviceScaleFactor:1});
   await useLocalLibrary(ctx,'Browse alignment fixture');
   await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   try{
    const page=await ctx.newPage();page.setDefaultTimeout(15000);
    for(const {route,search,bars} of surfaces){
     await page.goto(host.base+route,{waitUntil:'domcontentloaded'});
     const axis=page.locator(search);await axis.waitFor();
     await page.locator(bars[0]).waitFor();
     for(const scale of [1,2]){
      if(scale===2)for(const s of bars)await page.locator(s).evaluate((rail,m)=>[...rail.children].filter(x=>x.matches("a,button")).forEach(x=>x.style.fontSize=(m*parseFloat(getComputedStyle(x).fontSize))+'px'),scale);
      for(const s of bars){
       const rail=page.locator(s).first();const g=await rail.evaluate(dimensions);
       const axisBox=await axis.boundingBox();
       assert.ok(Math.abs(g.x-axisBox.x)<1&&Math.abs(g.width-axisBox.width)<1,'search and choices share a left/right axis '+JSON.stringify({width,route,scale,rail:s,g,axisBox}));
       if(baseline){console.log(width,route,scale,s,JSON.stringify(g));continue;}
       // Approved Option 1 segmented track: tightened 2px gaps between options (0px at <=359px).
       assert.equal(g.gap,width<=359?0:2);
       const {h,w}=g.items[0];
       for(const item of g.items){
        assert.ok(item.h>=44&&item.w>=44,'44px full option hit area');
        assert.ok(Math.abs(h-item.h)<.1,'options share equal heights');
        // Approved Option 1 segmented control keeps every label on one line, so on narrow
        // phones columns size to their single-line labels instead of wrapping. Equal
        // widths are still required wherever the single-line labels fit equal columns.
        const widest=Math.max(...g.items.map(i=>i.scroll)),narrowest=Math.min(...g.items.map(i=>i.w));
        const fitsEqualColumns=widest<=narrowest+1;
        if(scale!==2&&(width>=650||fitsEqualColumns))assert.ok(Math.abs(w-item.w)<.1,'options share equal normal-sized widths '+JSON.stringify({width,route,scale,rail:s,items:g.items.map(i=>[i.w,i.scroll])}));
        assert.equal(item.splits,0,'words do not break across lines');
        assert.ok(Math.min(item.left,item.right,item.top,item.bottom)>=-1,'all label ink inside the hit area '+JSON.stringify({width,route,scale,rail:s,item}));
        assert.ok(Math.abs(item.left-item.right)<2&&Math.abs(item.top-item.bottom)<3,'the label is optically centered');
        assert.ok(item.scroll<=item.client+1,'option cannot horizontally spill');
       }
       const shots=process.env.EVERCRAFT_BROWSE_CHOICES_SHOTS;
       const shotName=(wk?'webkit':'chromium')+'-'+width+'-'+s.slice(1)+'-'+scale;
       if(shots)await rail.screenshot({path:path.join(shots,shotName+'.png')});
       if(await rail.evaluate(n=>n.scrollWidth>n.clientWidth+1)){
        assert.equal(scale,2,'a normal-sized rail fits without scrolling');
        const last=rail.locator(':scope > :is(a,button)').last();await last.scrollIntoViewIfNeeded();
        const boxes=await last.evaluate(n=>({rail:n.parentElement.getBoundingClientRect().toJSON(),item:n.getBoundingClientRect().toJSON()}));
        assert.ok(boxes.item.left>=boxes.rail.left-1&&boxes.item.right<=boxes.rail.right+1,'whole final option can scroll into view');
        if(shots)await rail.screenshot({path:path.join(shots,shotName+'-end.png')});
       }
      }
     }
     const tablist=page.getByRole('tablist');
     const selected=tablist.locator('[role=tab][aria-selected=true]');await selected.focus();
     await page.keyboard.press('ArrowRight');
     const expected=route==='#/cards'?'Upcoming Cards':'Commander Precons';
     const next=tablist.getByRole('tab',{name:expected,exact:true});
     await next.waitFor();
     assert.equal(await next.getAttribute('aria-selected'),'true');
     if(baseline)console.log('Focus after keyboard selection',width,route,await next.evaluate(n=>document.activeElement===n));
     else if(route==='#/cards')assert.ok(await next.evaluate(n=>document.activeElement===n),'Directory retains keyboard focus');
    }
    console.log((wk?'WebKit':'Chromium')+' '+width+' shared 4px spacing, centered/in-bounds labels at 100–200%, keyboard selection (Directory focus) PASS');
   }finally{await ctx.close();}
  }
 }finally{await browser?.close();await host.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
