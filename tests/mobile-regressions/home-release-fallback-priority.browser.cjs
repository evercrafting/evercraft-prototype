// #1126: exercise the actual recommendation and mounted Home renderers on
// real browser DOM. Isolated deterministic public feed and account fixtures;
// no requests to a production account, no provider or stored-deck writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const app=fs.readFileSync(path.join(__dirname,'../../app.js'),'utf8');
const extract=(from,to)=>{const i=app.indexOf(from),j=app.indexOf(to,i);assert(i>=0&&j>i);return app.slice(i,j)};
const source=`
const Bt=document.querySelector('#app'),M={base:'home'},G={error:0},homeExactCards=new Map();
const owner={state:'ready',primary:'home',guard:()=>true};let accountShellDocument=owner;
let stale=false,denied=false,eligible=true,homeReleaseRenderDay;
const today=Date.parse('2026-12-30'),releaseWindows={cards:30};
const current={s:'same',oid:'fixture-oracle',sid:'exact-preview',n:'Confirmed Preview',preview:true,relState:'confirmed',
 released:'2027-01-15',legal:'pending_release',ot:'Creates a token.',ci:[],set:'QA',cn:'1',feedId:'preview-fixture',pv:{previewed_at:'2026-12-29'}};
const legacy={...current,sid:'legacy-print',n:'Legacy released row',preview:false,legal:'legal',released:'2026-12-20'};
const deck={name:'Fixture Deck',cmd:['commander'],id:'fixture-deck',cards:{}};
const scope={deck,run:{at:Date.parse('2026-12-24'),recommendations:{fits:{},checkedReveals:[]}},cards:[],colors:[],owned:new Set(),adopted:new Set(),matches:new WeakMap()};
const lo=()=>[],Ma=()=>[current],getHomeReleaseCache=()=>({cards:stale?[legacy]:[]});
const homeDiscoveryDecks=()=>eligible?[scope]:[],commanderIdentityKeys=c=>[c.oid,c.s],commanderLegalFor=c=>denied&&c===current?'banned':c.legal;
const commanderRecommendationReport=()=>true,commanderRunFit=()=>({status:'no-default-conflict-found'}),upgradeComboIssues=()=>[];
const upgradeDeckEvidence=c=>c.preview?'Confirmed reveal evidence':null,discoveryPackageEvidence=()=>null,ee=()=>null;
const todayReleaseDay=()=>today,releaseDay=Date.parse,recentlyReleased=(v,d)=>today-Date.parse(v)>=0&&today-Date.parse(v)<d*86400000;
const m={next:''},o=String,Ot=String,feedThumbnail=c=>c.sid,be=c=>'<span data-print="'+c.sid+'"></span>';
const directoryCardStrategy=()=>({}),cardPrintMetadata=()=>'',releaseReminder=()=>'',Aa=()=>{throw Error('unexpected fetch')};
const homeComingSoon=()=>'<p>Upcoming</p>',Qa=()=>{};
function replaceBrowseMarkupPreservingArtwork(region,markup){region.innerHTML=markup}
`+extract('function discoveryAfterAnalysis(','function deckCreatureSacrificeOutlet(')+
extract('function homeDiscoveryMatches(','const homeExactCards=new Map();')+
extract('function updateHomeCardFeed(){','const commanderBrowse=')+`
updateHomeCardFeed();
const initial=Bt.querySelector('[data-cxpick]'),hero=Bt.querySelector('header');
window.qa={
 outage(){stale=true;updateHomeCardFeed()},recover(){stale=false;updateHomeCardFeed()},
 forbid(){denied=true;stale=true;updateHomeCardFeed()},edit(){denied=false;eligible=false;updateHomeCardFeed()},
 inspect(){return {sameCard:Bt.querySelector('[data-cxpick]')===initial,
 focused:document.activeElement===initial,sameHero:Bt.querySelector('header')===hero,
 print:Bt.querySelector('[data-print]')?.dataset.print??null,keys:[...homeExactCards.keys()],
 retired:document.querySelector('#retired #home-new-cards').textContent}}
};
`;
(async()=>{
 const browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block'});
   try{
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<main id="retired" class="home-page"><div id="home-new-cards">Retired untouched</div></main><div id="app"><main class="home-page"><header>Home</header><div id="home-new-cards"></div><div id="home-coming-soon"></div></main></div>');
    await page.addScriptTag({content:source});
    await page.locator('#app [data-cxpick]').focus();
    const expected={sameCard:true,focused:true,sameHero:true,print:'exact-preview',keys:['exact-preview'],retired:'Retired untouched'};
    assert.deepEqual(await page.evaluate(()=>qa.inspect()),expected);
    await page.evaluate(()=>qa.outage());
    assert.deepEqual(await page.evaluate(()=>qa.inspect()),expected,'unchanged verified preview must retain exact DOM and focus during outage');
    await page.evaluate(()=>qa.recover());
    assert.deepEqual(await page.evaluate(()=>qa.inspect()),expected);
    await page.evaluate(()=>qa.forbid());
    assert.equal(await page.locator('#app .home-fits').count(),0,'policy rejection still clears the shelf');
    assert.deepEqual((await page.evaluate(()=>qa.inspect())).keys,[]);
    await page.evaluate(()=>qa.edit());
    assert.equal(await page.locator('#app .home-fits').count(),0,'invalidated deck must not receive fallback');
    assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
  console.log(engine+' Home release fallback: exact preview retained across stale/recovery, invalidation and retired mount protected');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
