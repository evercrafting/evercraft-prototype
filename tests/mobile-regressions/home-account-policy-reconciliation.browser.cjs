// A real browser DOM regression for the actual scoped policy/region renderers.
// The policy receipt and release candidates are isolated synthetic fixtures;
// production account data and public writes are never touched.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const app=fs.readFileSync(path.join(__dirname,'../../app.js'),'utf8');
const extract=(from,to)=>{const i=app.indexOf(from),j=app.indexOf(to,i);assert(i>=0&&j>i);return app.slice(i,j);};
const scoped=extract('function refreshDeckTileAssessments(){','function pc(');
const reconcile=extract('const reconcileCommanderPolicy=','void reconcileCommanderPolicy();');
const update=extract('function updateHomeCardFeed(){','const commanderBrowse=');
const script=`
const Bt=document.querySelector('#app'), M={base:'home'}, ot={running:false};
const owner={state:'ready',primary:'home',guard:()=>true};
let accountShellDocument=owner, policy='verified', eligible=true, remounts=0, controls=0, queue=[];
let commanderRenderedPolicyKey='before', requestIdleCallback=fn=>queue.push(fn);
window.requestIdleCallback=requestIdleCallback;
function currentCommanderRuntime(){return policy?{policy:{artifactSha256:policy}}:null}
function refreshCommanderRuntime(){return Promise.resolve()}
function refreshInboxBell(){} function refreshOpenInbox(){} function scheduleCommanderRefresh(){}
function Dt(){return false} function H(){remounts++} function Qa(){}
function homeDiscoverCommanders(){return ''} function homeComingSoon(){return '<p>Upcoming fixture</p>'}
function Xd(){return eligible&&policy?'<section class="home-fits"><h2>New for Your Decks</h2><button data-cxpick="fixture">Preview fixture</button></section>':''}
function replaceBrowseMarkupPreservingArtwork(region,markup){region.innerHTML=markup}
function restrictMountedAccountControls(){controls++}
`+scoped+'\n'+update+'\n'+reconcile+`
updateHomeCardFeed();
const main=Bt.querySelector('main'), hero=main.querySelector('header'), card=main.querySelector('[data-cxpick]');
window.qa={
 async transition(){policy='verified-new';await reconcileCommanderPolicy();queue.shift()?.()},
 async invalidate(){policy=null;eligible=false;await reconcileCommanderPolicy();queue.shift()?.()},
 async recover(){policy='verified-again';eligible=true;await reconcileCommanderPolicy();queue.shift()?.()},
 async switchAccount(){policy='verified-other';await reconcileCommanderPolicy();accountShellDocument={...owner};queue.shift()?.()},
 async replaceHome(){
  // Route animation can leave the old Home connected outside the app.
  // The retired callback must not render into IDs in the new mount.
  accountShellDocument=owner;policy='verified-replacement';await reconcileCommanderPolicy();
  const replacement=main.cloneNode(true);
  document.body.append(main);Bt.append(replacement);
  queue.shift()?.();
  return {oldConnected:main.isConnected,replacementStillCurrent:Bt.querySelector('main')===replacement,
   replacementRendered:!!replacement.querySelector('#home-new-cards').renderedMarkup,controls,remounts};
 },
 inspect:()=>({sameHome:Bt.querySelector('main')===main,sameHero:main.querySelector('header')===hero,sameCard:main.querySelector('[data-cxpick]')===card,focused:document.activeElement===card,hasFit:!!main.querySelector('.home-fits'),remounts,controls})
};
`;
(async()=>{
 const browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const context=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],serviceWorkers:'block'});
  const page=await context.newPage();
  await page.setContent('<div id="app"><main class="home-page"><header>Home fixture</header><div id="home-new-cards"></div><div id="home-coming-soon"></div></main></div>');
  await page.addScriptTag({content:script});
  await page.locator('[data-cxpick]').focus();
  await page.evaluate(()=>window.qa.transition());
  assert.deepEqual(await page.evaluate(()=>window.qa.inspect()),{sameHome:true,sameHero:true,sameCard:true,focused:true,hasFit:true,remounts:0,controls:1});
  await page.evaluate(()=>window.qa.invalidate());
  assert.equal(await page.locator('.home-fits').count(),0);
  assert.equal(await page.evaluate(()=>window.qa.inspect().sameHero),true);
  await page.evaluate(()=>window.qa.recover());
  assert.equal(await page.locator('.home-fits').count(),1);
  const before=await page.evaluate(()=>window.qa.inspect());
  await page.evaluate(()=>window.qa.switchAccount());
  assert.deepEqual(await page.evaluate(()=>window.qa.inspect()),before,'old pending callback must not touch changed account');
  assert.deepEqual(await page.evaluate(()=>window.qa.replaceHome()),{
   oldConnected:true,replacementStillCurrent:true,replacementRendered:false,controls:before.controls,remounts:0
  },'connected but superseded Home must not update the new mount');
  await context.close();
  console.log(engine+' account Home scoped policy refresh: preserved exact nodes, verified removal, scope fence PASS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
