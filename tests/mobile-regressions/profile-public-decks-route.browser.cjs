// Actual installed Social profile route + admitted *synthetic* community ports.
// Neither the production account nor the publication service is contacted.
// The shared service must independently pass authenticated staging acceptance.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const home='https://evercrafting.github.io/evercraft-prototype/';
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const root=process.cwd();
const id=n=>'41000000-0000-4000-8000-'+String(n).padStart(12,'0');
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const fixtureModule=({who,publicPeer})=>`
import {connectInstalledProfileCommunity,connectProfileCommunityFromSharedLifecycle,hasInstalledProfileCommunityDemand} from './installed-social/installed-ui/profile-community-host.mjs';
window.fixtureProfileDemand=hasInstalledProfileCommunityDemand;
const who=${JSON.stringify(who)},peer=${JSON.stringify(publicPeer)},id=n=>'41000000-0000-4000-8000-'+String(n).padStart(12,'0');
let active=true, detailValid=true, revision=0;
const market={reads:[],opens:[],scopes:[],admissions:0,withdraw(){active=false},restore(){active=true},denyDetail(){detailValid=false},nextGeneration(){revision++}};
window.fixtureCommunity=market;
const commander={printingId:id(8),oracleId:id(9),quantity:1,finish:'nonfoil'};
const partner={printingId:id(18),oracleId:id(19),quantity:1,finish:'foil'};
const deck=n=>({id:id(n),creator:{id:peer.id,name:peer.display_name},format:'commander',revision:1,title:'Public deck '+n,commanders:n===11?[commander,partner]:[commander]});
const cardName=(printing,oracle)=>printing===commander.printingId&&oracle===commander.oracleId?'Fixture commander':
  printing===partner.printingId&&oracle===partner.oracleId?'Fixture partner':'';
const resolveCard=async(printingId,oracleId)=>cardName(printingId,oracleId)?{printingId,oracleId,name:cardName(printingId,oracleId)}:null;
const renderArtwork=(frame,refs)=>{
 for(const ref of refs){
  const image=document.createElement('img');image.alt='';image.dataset.fixturePrinting=ref.printingId;
  image.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="88"><rect width="128" height="88" fill="#444"/></svg>');
  frame.append(image);
 }
};
// Exercise the actual installed Social history/header/scrollport with an
// injected common-view test port. The real common UI is independently
// composed after its owning PR lands; no fake surface is live.
function mountFixtureCommon({root,client,initialPublicationId,signal}){
 const panel=document.createElement('section');panel.setAttribute('aria-label','Fixture common deck view');root.append(panel);
 const label=document.createElement('h3');panel.append(label);
 void (initialPublicationId?client.detail(initialPublicationId):client.feed({sort:'newest'})).then(data=>{
   if(!signal.aborted)label.textContent=initialPublicationId?data.title:data.items[0]?.title||'No decks';
 }).catch(()=>{});
 return {dispose(){root.replaceChildren();}};
}
const currentContext=()=>({state:'member',subject:who.id,generation:revision});
const admission=()=>({status:'admitted',generation:id(99),policyVersion:'fixture'});
const client={async admission(){market.admissions++;return admission();},
    async feed(filters){market.reads.push(filters);return {items:active?[deck(11),deck(12),deck(13),deck(14)]:[],next:null};},
    async detail(publicationId){if(!detailValid||!active)throw Error('not found');return deck(Number(publicationId.slice(-12)));}};
window.fixtureConnect=()=>{window.fixtureProfileConnection=connectInstalledProfileCommunity({enabled:true,currentContext,client,
  openPublication:(p,scope)=>{market.scopes.push(scope);market.opens.push(['deck',p,scope.creatorId]);},
  openCreator:(creator,scope)=>{market.scopes.push(scope);market.opens.push(['creator',creator]);},
  cardName,resolveCard,renderArtwork
});};
// Replace only the test registration. The actual profile route remains
// mounted, and the final shared-lifecycle bridge uses the same client.
window.fixtureConnectShared=()=>{
 window.fixtureProfileConnection?.dispose();
 window.fixtureProfileConnection=connectProfileCommunityFromSharedLifecycle({enabled:true,client,currentContext,admission,
  mountCommon:mountFixtureCommon,cardName,resolveCard,renderArtwork});
};
`;
(async()=>{
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}));
 try{
 for(const [width,motion] of [[320,'no-preference'],[390,'reduce']]){
  const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block',reducedMotion:motion});
  try{
   const who={id:id(1),display_name:'Fixture owner',relationship:'self',handle:'fixture_owner',accepts_requests:true,discoverable:false};
   const publicPeer={id:id(2),display_name:'Public player',relationship:'friend',handle:'public_player',accepts_requests:true,discoverable:true};
   const privatePeer={id:id(3),display_name:'Private player',relationship:'friend',handle:'private_player',accepts_requests:true,discoverable:false};
   let peerVisible=true,profileReads=0;
   await ctx.addInitScript(()=>{
    localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),expires:Date.now()+3600000}));
    localStorage.setItem('ec5',JSON.stringify({session:{name:'Fixture owner'},profile:{name:'Fixture owner'},decks:{fixture:{id:'fixture',name:'Private fixture deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}}}));
   });
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===new URL(home).origin&&u.pathname.startsWith('/evercraft-prototype/')){
     const file=u.pathname.slice('/evercraft-prototype/'.length)||'index.html';
     if(file==='profile-decks-fixture.mjs')return route.fulfill({body:fixtureModule({who,publicPeer}),contentType:'text/javascript'});
     const target=path.resolve(root,file);if(!target.startsWith(root+path.sep))return route.abort();
     try{
      let body=await fs.readFile(target);
      if(file==='index.html')body=body.toString().replace('</body>','<script type="module" src="./profile-decks-fixture.mjs"></script></body>');
      return route.fulfill({body,contentType:types[path.extname(target)]||'application/octet-stream'});
     }catch{return route.fulfill({status:404});}
    }
    if(u.origin===broker&&u.pathname==='/account/social/events')return route.fulfill({status:req.method()==='OPTIONS'?204:200,headers:{'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET,OPTIONS'},...(req.method()!=='OPTIONS'?{json:{cursor:'1',changed:false}}:{})});
    if(u.origin===broker&&u.pathname==='/account/social/action'){
     const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'private,no-store'};
     if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
     const p=req.postDataJSON();let data;
     switch(p.action){
      case 'profile.read':
       if(p.peer===publicPeer.id)profileReads++;
       data=p.peer?[{...publicPeer,discoverable:peerVisible},privatePeer].filter(v=>v.id===p.peer):[who];break;
      case 'friends.read':data=[publicPeer,privatePeer];break;
      case 'friends.ownCode':data='AB12CD34EF56';break;
      case 'inbox.read':case 'messages.list':case 'group.list':case 'group.pending':data=[];break;
      default:return route.fulfill({status:400,headers,json:{}});
     }
     try{return route.fulfill({status:200,headers,json:{data}});}catch{return;}
    }
    return route.abort();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(15000);
   await page.goto(home+'#/home');
   await page.waitForFunction(()=>typeof window.fixtureConnect==='function');
   await page.getByRole('button',{name:'Open menu'}).first().click();
   await page.getByRole('link',{name:'Social',exact:true}).click();
   const screen=page.locator('#staging-friends[open]'),profile=screen.locator('.social-player-profile');
   await screen.getByRole('button',{name:'Private player',exact:true}).tap();
   await profile.getByRole('heading',{name:'Private player',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.fixtureProfileDemand()),false);
   assert.equal(await profile.getByText('Public decks',{exact:true}).count(),0);
   assert.equal(await page.evaluate(()=>window.fixtureCommunity.reads.length),0);
   await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
   await screen.getByRole('button',{name:'Public player',exact:true}).tap();
   await profile.getByRole('heading',{name:'Public player',exact:true}).waitFor();
   await page.waitForFunction(()=>window.fixtureProfileDemand()===true);
   assert.equal(await profile.getByText('Public decks',{exact:true}).count(),0);
   assert.equal(await page.evaluate(()=>window.fixtureCommunity.reads.length),0);
   // Service admission may arrive after the already open profile.
   await page.evaluate(()=>{window.fixtureConnect();});
   const deck=profile.getByRole('button',{name:/Public deck 11/});
   await deck.waitFor();assert(profileReads>=2,'fresh exact peer authorization before feed');
   assert.equal(await profile.locator('.ec-profile-public-deck').count(),3);
   assert.equal(await profile.getByText('Private fixture deck').count(),0);
   assert.equal(await profile.getByText('Public deck 14').count(),0);
   await deck.scrollIntoViewIfNeeded();
   const art=deck.locator('.ec-profile-public-deck-art-content:not([data-ec-profile-art-pending])');
   await art.waitFor();
   assert.equal(await art.getAttribute('data-ec-profile-art-count'),'2');
   assert.deepEqual(await art.locator('img').evaluateAll(images=>images.map(img=>img.dataset.fixturePrinting)),[id(8),id(18)]);
   const pair=await art.locator('img').evaluateAll(images=>images.map(img=>({box:img.getBoundingClientRect().toJSON(),decoded:img.complete&&img.naturalWidth>0})));
   assert(pair.every(x=>x.decoded&&x.box.width>0&&x.box.height>0));
   assert(pair[0].box.right<=pair[1].box.left+1,'exact pair artwork must not overlap or clip a second full-width image');
   await deck.getByText('Fixture commander · Fixture partner',{exact:true}).waitFor();
   const link=profile.getByRole('button',{name:'View all'});
   assert.equal(await link.evaluate(el=>getComputedStyle(el).color),'rgb(143, 169, 243)');
   const boxes=await profile.locator('.ec-profile-public-decks button').evaluateAll(rows=>rows.map(r=>r.getBoundingClientRect().toJSON()));
   assert(boxes.every(b=>b.width>=44&&b.height>=44&&b.left>=0&&b.right<=width+1));
   await deck.tap();await page.waitForFunction(()=>window.fixtureCommunity.opens.length===1);
   assert.deepEqual(await page.evaluate(()=>window.fixtureCommunity.opens[0]),['deck',id(11),publicPeer.id]);
   await profile.getByRole('button',{name:'View all'}).tap();
   await page.waitForFunction(()=>window.fixtureCommunity.opens.length===2);
   assert.deepEqual(await page.evaluate(()=>window.fixtureCommunity.opens[1]),['creator',publicPeer.id]);
   // The actual installed caller hands the common destinations an exact
   // profile lifetime and an authenticated creator-scoped client.
   const scoped=await page.evaluate(async()=>{
    const [direct,browse]=window.fixtureCommunity.scopes;
    const before=window.fixtureCommunity.reads.length;
    let retired=false;
    try{await direct.client.detail(direct.publicationId);}catch{retired=true;}
    const result=await browse.client.feed({query:'zombies',sort:'newest'});
    return {retired,oldCurrent:direct.isCurrent(),newCurrent:browse.isCurrent(),
      reads:window.fixtureCommunity.reads.length-before,filter:window.fixtureCommunity.reads.at(-1),
      creators:result.items.map(x=>x.creator.id)};
   });
   assert.equal(scoped.retired,true);assert.equal(scoped.oldCurrent,false);assert.equal(scoped.newCurrent,true);
   assert.equal(scoped.reads,1);assert.deepEqual(scoped.filter,{query:'zombies',sort:'newest',creatorId:publicPeer.id});
   assert(scoped.creators.every(x=>x===publicPeer.id));
   // Withdrawal between the rendered row and a tap: detail denial hides it.
   await page.evaluate(()=>window.fixtureCommunity.withdraw());
   await deck.tap();
   await profile.getByText('No public decks yet.').waitFor();
   assert.equal(await page.evaluate(()=>window.fixtureCommunity.opens.length),2);
   await page.evaluate(()=>{window.fixtureCommunity.restore();window.fixtureProfileConnection.invalidate();});
   await deck.waitFor();
   // A foreground reauthorization must not leave prior published rows.
   peerVisible=false;
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await profile.getByText('Public decks',{exact:true}).waitFor({state:'hidden'});
   assert.equal(await profile.getByText('Public deck 11').count(),0);
   peerVisible=true;await page.evaluate(()=>window.fixtureProfileConnection.invalidate());await deck.waitFor();
   // Use the actual ordinary Social header Back and browser Back on an
   // admitted injected common view. The hidden profile never owns a second
   // scrollport; restore fresh exact row focus at the original scroll.
   await page.evaluate(()=>window.fixtureConnectShared());
   await deck.waitFor();await deck.tap();
   const common=screen.getByRole('region',{name:'Fixture common deck view'});
   await common.getByRole('heading',{name:'Public deck 11'}).waitFor();
   await profile.waitFor({state:'hidden'});
   assert.equal(await screen.locator('.social-scrollbox').count(),1);
   assert(await page.evaluate(()=>Boolean(history.state?.evercraftProfileDeckDestination)));
   await screen.getByRole('button',{name:'Back to Profile',exact:true}).tap();
   await common.waitFor({state:'detached'});await deck.waitFor();
   await page.waitForFunction(id=>!history.state?.evercraftProfileDeckDestination&&
     document.activeElement?.getAttribute('data-ec-profile-publication')===id,id(11));
   await profile.getByRole('button',{name:'View all'}).tap();
   await common.getByRole('heading',{name:'Public deck 11'}).waitFor();
   await page.evaluate(()=>history.back());
   await common.waitFor({state:'detached'});await deck.waitFor();
   await page.waitForFunction(()=>!history.state?.evercraftProfileDeckDestination&&
     document.activeElement?.hasAttribute('data-ec-profile-view-all'));
   const reads=await page.evaluate(()=>window.fixtureCommunity.reads.length);
   await page.evaluate(()=>{window.fixtureCommunity.nextGeneration();window.dispatchEvent(new Event('evercraft:account-changed'));});
   await profile.getByText('Public decks',{exact:true}).waitFor({state:'hidden'});
   assert.equal(await page.evaluate(()=>window.fixtureCommunity.reads.length),reads,'old scope must not read again');
   assert((await page.evaluate(()=>window.fixtureCommunity.reads)).every(r=>r.creatorId===publicPeer.id&&r.sort==='newest'));
   console.log(engine+' '+width+'px: exact profile, privacy, bounded shelf, detail/creator routing, withdrawal and scope invalidation PASS');
  }finally{await ctx.close();}
 }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
