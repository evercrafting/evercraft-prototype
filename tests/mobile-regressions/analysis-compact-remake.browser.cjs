const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
 const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
 await useLocalLibrary(ctx,'Analysis compact QA');
 const fixture=await commanderBrowserFixture();
 await ctx.route('**/*',route=>{const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});if(url.origin===new URL(host.base).origin)return route.continue();return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}})});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Analyze deck',exact:true}).tap();
 const main=page.locator('main.analysis-compact');await main.waitFor({timeout:60000});
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
 const before=await saved(),run=before.runs.filter(r=>r.manual).at(-1);
 assert.equal(await main.locator('#anrating').getAttribute('data-score'),String(run.score));
 assert.deepEqual(await main.locator('meter').evaluateAll(nodes=>nodes.map(n=>[n.value,n.max])),['plan','flow','interaction','mana','timing','resilience'].map(id=>{const part=run.engine.scoreEvidence.parts.find(row=>row.id===id);return [part.points,part.max]}));
 assert.equal(await main.locator('.analysis-compact-score-row.analysis-attention').count(),1);
 assert.equal(await main.getByText('Key Synergies',{exact:true}).count(),0);
 assert.equal(await main.getByRole('link',{name:'Explore Synergy'}).count(),0);
 assert.equal(await main.locator('.analysis-compact-role').count(),6);
 for(const [i,role] of ['ramp','draw','removal','wipe','stax','protection'].entries())assert.equal(await main.locator('.analysis-compact-role').nth(i).locator('b').innerText(),String(run.engine.roleCounts[role]));
 assert.equal(await main.locator('.analysis-curve-column').count(),7);
 assert.equal(await main.locator('.analysis-curve-column.analysis-attention').count(),1);
 assert.equal(await main.getByRole('heading',{name:'Score breakdown'}).count(),1);
 assert.equal(await main.getByRole('heading',{name:'Mana & composition'}).count(),1);
 for(const width of [320,390,430,1024]){
   await page.setViewportSize({width,height:844});
   const geometry=await main.evaluate(el=>{const sections=[...el.querySelectorAll(':scope > .sec')].map(n=>n.getBoundingClientRect());return {overflow:el.scrollWidth>el.clientWidth+1,spacing:sections.slice(1).map((r,i)=>r.top-sections[i].bottom),left:sections.map(r=>r.left),right:sections.map(r=>r.right)}});
   assert(!geometry.overflow,`overflow at ${width}`);assert(geometry.spacing.every(gap=>gap>=8),`section gap at ${width}`);assert(geometry.left.every(v=>Math.abs(v-geometry.left[0])<=1)&&geometry.right.every(v=>Math.abs(v-geometry.right[0])<=1),'aligned boundaries');
 }
 await page.setViewportSize({width:390,height:844});
 await main.evaluate(el=>el.scrollTop=0);
 if(process.env.EVERCRAFT_ANALYSIS_SCREENSHOT)await page.screenshot({path:process.env.EVERCRAFT_ANALYSIS_SCREENSHOT+'-top.png'});
 const open=async(trigger,heading)=>{await trigger.tap();const dialog=page.getByRole('dialog',{name:heading,exact:true});await dialog.waitFor();assert.match(page.url(),/#\/analysis\/gisa$/);return dialog};
 const close=async dialog=>{await dialog.getByRole('button',{name:/^Close/}).tap();await dialog.waitFor({state:'detached'})};
 await close(await open(main.getByRole('button',{name:'Assessed bracket details'}),'Bracket details'));
 await close(await open(main.getByRole('button',{name:'How it’s scored'}),'How it’s scored'));
 await close(await open(main.getByRole('button',{name:/Effective lands/}),'Effective lands'));
 await close(await open(main.getByRole('button',{name:/Card draw/}),'Card draw'));
 await close(await open(main.getByRole('button',{name:'All roles'}),'All roles'));
 await close(await open(main.getByRole('button',{name:/No known combos detected|Known setups to review/}),'Deck combos & engines'));
 await close(await open(main.getByRole('button',{name:/Analysis history/}),'Analysis history'));
 await main.getByRole('button',{name:'Give analysis feedback'}).scrollIntoViewIfNeeded();
 const feedback=await main.getByRole('button',{name:'Give analysis feedback'}).boundingBox(),dock=await page.locator('#capin').boundingBox();assert(feedback.y+feedback.height<=dock.y+1,'feedback is clear of the dock');
 if(process.env.EVERCRAFT_ANALYSIS_SCREENSHOT)await page.screenshot({path:process.env.EVERCRAFT_ANALYSIS_SCREENSHOT+'-bottom.png'});
 const after=await saved();assert.deepEqual(after.runs,before.runs);assert.deepEqual(after.cards,before.cards);
 await page.locator('#capin').getByRole('link',{name:'Overview',exact:true}).tap();await page.locator('.deck-overview').waitFor();
 await page.locator('#capin').getByRole('link',{name:'Analysis',exact:true}).tap();await main.waitFor();assert.equal(await main.locator('#anrating').getAttribute('data-score'),String(run.score));
 await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();await page.locator('main.synergy-screen').waitFor();
 assert.deepEqual(errors,[]);
 await ctx.close();
 }finally{await browser.close();await host.close()}
 console.log('Compact Analysis: real engine values, responsive panels, sheet interactions, dock clearance and neighboring tabs passed');
})().catch(error=>{console.error(error);process.exit(1)});
