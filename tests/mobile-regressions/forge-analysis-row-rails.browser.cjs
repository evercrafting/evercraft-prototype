// Actual Forge route with mixed commander identities and an adversarial
// long-credit payload on one real row. No production/account/provider writes.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE||'chromium',wk=engine==='webkit';
assert(['webkit','chromium'].includes(engine));
const mixed=[
 ['short','White strategy','gandalf-the-white'],
 ['long','UnbrokenDeckName'.repeat(9),'ghoulcaller-gisa'],
 ['five','Five colors — a substantially longer deck name with spaces','jodah-the-unifier'],
 ['red','Red deck','krenko-mob-boss'],
 ['partner','Two commander names with several words','kaalia-of-the-vast'],
 ['partial','Incomplete roster',null]
];
const decks=Object.fromEntries(mixed.map(([id,name,commander],i)=>[id,{
 id,name,kind:'custom',cmd:commander?[commander]:[],cards:{'sol-ring':1,swamp:i+1},pr:{},runs:[],status:'draft',newAt:{},visibility:'private',
 audiences:{discover:false,friends:false,pods:[]},opened:Date.now()-i*60000
}]));
// Intentional stress fixture, not a claim about a real artist or source.
const long='Art by '+('Long multi-artist attribution with spaces & connected names / '.repeat(6));
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  for(const desktop of [false,true]){
   const profiles=desktop?[[1280,900]]:[[320,568],[375,812],[390,844],[430,932],[440,956],[844,390]];
   const context=await browser.newContext({...(!desktop?devices[wk?'iPhone 13':'Pixel 7']:{}),viewport:{width:profiles[0][0],height:profiles[0][1]},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await useLocalLibrary(context,'Forge row QA',{decks});
    await context.route(url=>url.origin!==new URL(server.base).origin,r=>r.fulfill({status:404,headers:{'access-control-allow-origin':'*'},json:{object:'error',status:404,details:'Unavailable in isolated fixture'}}));
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
    await page.goto(server.base+'#/tools',{waitUntil:'domcontentloaded'});
    const nav=page.getByRole('navigation',{name:'Choose a deck to analyze'}),rows=nav.locator('[data-forge-analysis-deck]');
    await nav.waitFor();await rows.last().waitFor();
    // Expect each actual eligible local deck rather than measuring cloned rows.
    const ids=await rows.evaluateAll(a=>a.map(r=>r.id));
    for(const id of ['short','long','five','red','partner'])assert(ids.includes('recent-'+id),JSON.stringify(ids));
    await page.evaluate(()=>document.fonts.ready);
    // Geometry of real rows first, then stress a single real caption field
    // with long data, keeping its existing artwork/route and status semantics.
    const geometry=async()=>{
     const all=await rows.evaluateAll(items=>{
      const box=node=>node.getBoundingClientRect().toJSON();
      return items.map(row=>{
       const name=row.querySelector('.recent-deck-name'),title=name.querySelector('b'),commander=name.querySelector('.dt-commander');
       const caption=name.querySelector('[data-commander-cover-caption]'),pips=commander.querySelector('.dt-commander-pips');
       const text=commander.querySelector('.dt-commander-name'),r=box(row),art=box(row.querySelector('.recent-deck-art'));
       const visible=[...caption.children].filter(child=>getComputedStyle(child).display!=='none');
       return {id:row.id,r,art,name:box(name),title:box(title),commander:box(commander),text:box(text),pips:box(pips),caption:box(caption),
        titleFont:getComputedStyle(title).fontSize,commanderFont:getComputedStyle(text).fontSize,
        visible:visible.map(child=>({rect:box(child),font:getComputedStyle(child).fontSize})),
        href:row.getAttribute('href'),target:row.getAttribute('aria-describedby'),captionId:caption.id,label:row.getAttribute('aria-label')};
      });
     });
     assert(all.length>=5);
     const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
     const rail=(a,b)=>Math.abs(a-b)<=1;
     for(const g of all){
      assert.equal(Math.round(g.r.height),96,JSON.stringify(g));
      assert(rail(g.r.width,all[0].r.width)&&rail(g.art.left-g.r.left,all[0].art.left-all[0].r.left),JSON.stringify(g));
      for(const item of [g.art,g.name,g.title,g.commander,g.caption])assert(inside(item,g.r),JSON.stringify(g));
      assert(rail(g.title.top-g.r.top,all[0].title.top-all[0].r.top)&&rail(g.caption.top-g.r.top,all[0].caption.top-all[0].r.top),JSON.stringify(g));
      assert(g.title.bottom<=g.commander.top+1&&g.commander.bottom<=g.caption.top+1);
      assert(g.text.right<=g.pips.left+1&&inside(g.pips,g.commander),JSON.stringify(g));
      assert.equal(g.titleFont,'17px');assert.equal(g.commanderFont,'15px');
      assert(g.visible.length<=1,JSON.stringify(g));
      for(const v of g.visible){assert(inside(v.rect,g.caption),JSON.stringify(g));assert.equal(v.font,'13px');}
      assert.equal(g.captionId,g.target);assert.equal(g.href,'#/analysis/'+g.id.slice(7));assert(g.label.startsWith('Analyze '));
     }
     return all;
    };
    await geometry();
    const stressed=page.locator('#recent-long [data-commander-cover-caption]');
    // This is deliberately a stand-alone synthetic credit, not a modified
    // catalog receipt. Exercise the actual production row and CSS with it.
    for(const [width,height] of profiles){
     await page.setViewportSize({width,height});await page.evaluate(()=>new Promise(requestAnimationFrame));
     await stressed.evaluate((caption,text)=>{
      const credit=document.createElement('span');credit.className='commander-rights-credit';
      credit.dataset.fullAttribution=text+' · QA fixture only';credit.setAttribute('aria-label',text);credit.textContent=text;
      caption.replaceChildren(credit);
     },long);
     const all=await geometry(),selected=all.find(x=>x.id==='recent-long');
     assert(selected.visible.length===1&&selected.visible[0].rect.height<=36+1);
     assert.equal(await stressed.textContent(),long);
     assert.equal(await stressed.locator('[data-full-attribution]').getAttribute('data-full-attribution'),long+' · QA fixture only');
     // Link accessible name remains complete; description is provided by
     // the existing live caption node, not a second/hidden duplicate.
     assert.equal(await page.locator('#recent-long').getAttribute('aria-label'),'Analyze '+decks.long.name);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
     console.log(engine,width,height,'all Forge chooser rows and long caption rails PASS');
    }
    await page.locator('#recent-five').scrollIntoViewIfNeeded();
    if(desktop)await page.locator('#recent-five').click();else await page.locator('#recent-five').tap();
    await page.waitForURL('**/#/analysis/five');await page.locator('main.analysis-screen').waitFor();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.five.cards),decks.five.cards);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
