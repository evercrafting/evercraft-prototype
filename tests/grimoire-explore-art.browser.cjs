const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
const art=Object.fromEntries(["champagne-new-releases-v1","champagne-commander-discovery-v1","champagne-grimoire-v1","champagne-inbox-v1","silver-tools-v1"].map(name=>['/img/explore/'+name+'.svg',fs.readFileSync('img/explore/'+name+'.svg')]));
const entry=app.match(/const grimoireExploreDestination=\{href:"([^"]+)",title:"([^"]+)",icon:'([^']+)'\};/);
assert(entry,'Use the exact approved guarded destination');
const source=app.slice(app.indexOf('function exploreReveal(track=true){'),app.indexOf('function exploreDismiss(){',app.indexOf('function exploreReveal(track=true){')));
const dest=app.slice(app.indexOf('const exploreDestinations=['),app.indexOf('const exploreModalKey='));
assert(source.startsWith('function exploreReveal')&&dest.includes(entry[0]));
// Source-derived hermetic UI fixture only. Real route admission is exercised
// separately by account-sync-classic-shell and ordinary Explore browser tests.
const script=`
const symbol='<svg viewBox="0 0 36 36"><rect x="8" y="8" width="20" height="20" fill="none" stroke="currentColor"/></svg>';
const m={spark:symbol,cards:symbol};
${dest}
const exploreModalKey="ecExplore",exploreAnchorKey="ecExploreOrigin";
let explorePanel,exploreBackPending=false,exploreQueued=null,exploreIntent=0,exploreReturnOrigin=null;
let pendingExplorePaint=null;const surfaceArt=new Map();function stageExploreArt(){return [];}function adoptSurfaceArt(){}
let admitted=false;window.qaSetAdmission=v=>{admitted=v};
function mountedCollectionsSurface(){return admitted?{}:null;}
function exploreCanOpen(){return true;}
function exploreOpener(){return document.querySelector('#open');}
function exploreHistoryOwned(){return history.state?.ecExplore===location.hash;}
function re(){return 0;}
function exploreGlyph(){return symbol;}
function mountShellOverlay(node){document.body.append(node);}
function exploreMeasure(){}
function activateCoreModal(node,opener,exit){exit.focus();}
function exploreEnter(panel){panel.node.classList.add('explore-open');}
function exploreRemove(panel){panel.resize?.disconnect();panel.node.remove();explorePanel=null;}
function exploreDismiss(){if(explorePanel)exploreRemove(explorePanel);}
${source}
document.querySelector('#open').addEventListener('click',()=>exploreReveal(false));
`;
(async()=>{
 const engine=process.env.EVERCRAFT_QA_ENGINE||'chromium';
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM||undefined,args:['--no-sandbox']}));
 try{
 for(const [width,height] of [[320,568],[390,844],[430,932],[667,320],[844,390]]){
  const context=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();
  await page.route('https://evercraft.invalid/**',route=>{
   const name=new URL(route.request().url()).pathname;
   if(name==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><button id="open">Open</button><script>'+script+'</script>'});
   if(art[name])return route.fulfill({contentType:'image/svg+xml',body:art[name]});
   return route.abort();
  });
  await page.goto('https://evercraft.invalid/#/home');
  await page.locator('#open').click();
  const read=()=>page.locator('.explore-destination-icon').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),c=getComputedStyle(n);return{width:r.width,height:r.height,top:r.top,radius:c.borderRadius,overflow:c.overflow}}));
  const link=page.getByRole('link',{name:'Grimoire',exact:true});
  const img=link.locator('img');
  await img.evaluate(e=>e.decode());
  const after=await read();
  assert.equal(after.length,5);
  const inbox=page.getByRole('link',{name:'Inbox',exact:true});
  assert.equal(await inbox.getAttribute('href'),null);assert.equal(await inbox.getAttribute('aria-disabled'),'true');
  assert.deepEqual(await page.locator('.explore-choice').allTextContents(),['New Releases','Commander Discovery','Grimoire','Inbox','Tools']);
  for(const image of await page.locator('.explore-destination-art').all()){await image.evaluate(e=>e.decode());assert.equal(await image.evaluate(e=>e.naturalWidth),320);}
  assert.equal(await link.getAttribute('href'),null);assert.equal(await link.getAttribute('aria-disabled'),'true');
  assert.equal(await img.getAttribute('alt'),'');
  for(let i=0;i<5;i++){
   assert(Math.abs(after[i].width-after[0].width)<.2,JSON.stringify(after));
   assert(Math.abs(after[i].height-after[i].width)<.2,JSON.stringify(after));
   assert.equal(after[i].radius,after[0].radius);
   if(i<3||height<=410&&width>=540)assert(Math.abs(after[i].top-after[0].top)<.2);
   else assert(after[i].top>=after[0].top+after[0].height);
  }
  assert.equal(after[2].overflow,'hidden');
  const dims=await img.evaluate(e=>({width:e.clientWidth,height:e.clientHeight,w:e.naturalWidth,h:e.naturalHeight,fit:getComputedStyle(e).objectFit}));
  assert.equal(dims.w,320);assert.equal(dims.h,320);assert.equal(dims.fit,'cover');assert(Math.abs(dims.width-dims.height)<1);
  const b=await link.boundingBox();assert(b.x>=0&&b.x+b.width<=width&&b.y>=0&&b.y+b.height<=height);
  const children=await page.locator('.explore-options').evaluate(e=>[...e.children].map(n=>n.getBoundingClientRect()));
  assert(children.every((r,i)=>i===0||r.top>children[i-1].top+1||r.left>=children[i-1].right));
  if(height>410||width<540)assert(Math.abs((children[3].left+children[4].right)/2-width/2)<1,'Inbox and Tools centered');
  const ib=await inbox.boundingBox();assert(ib.x>=0&&ib.x+ib.width<=width&&ib.y>=0&&ib.y+ib.height<=height);
  const exitBox=await page.locator('.explore-exit').boundingBox();
  assert(ib.y+ib.height<=exitBox.y+1,JSON.stringify({ib,exitBox}));
  const before=await page.evaluate(()=>({hash:location.hash,length:history.length,state:history.state}));
  await page.touchscreen.tap(ib.x+ib.width/2,ib.y+ib.height/3);
  assert.deepEqual(await page.evaluate(()=>({hash:location.hash,length:history.length,state:history.state})),before);
  assert.equal(await page.locator('#explore-layer').count(),1);
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/3);
  assert.deepEqual(await page.evaluate(()=>({hash:location.hash,length:history.length,state:history.state})),before);
  assert.equal(await page.locator('#explore-layer').count(),1);
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+width+'.png'});
  // Simulate the existing admission predicate solely in this isolated fixture.
  await page.evaluate(()=>{exploreDismiss();qaSetAdmission(true);exploreReveal(false)});
  assert.equal(await link.getAttribute('href'),'#/collections');assert.equal(await link.getAttribute('aria-disabled'),null);
  await page.evaluate(()=>qaSetAdmission(false));
  await link.evaluate(e=>e.click());
  assert.equal(await page.evaluate(()=>location.hash),'#/home','Withdrawn admission cannot navigate from stale chooser');
  assert.equal(await page.locator('#explore-layer').count(),1);
  await page.evaluate(()=>{exploreDismiss();qaSetAdmission(true);exploreReveal(false)});
  await link.click();assert.equal(await page.evaluate(()=>location.hash),'#/collections');
  assert.equal(await page.locator('#explore-layer').count(),0);
  console.log(engine,width,height,'same-size square, decoded, clipped, non-navigating preview and guarded future route PASS',Math.round(after[2].width)+'px');
  await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
