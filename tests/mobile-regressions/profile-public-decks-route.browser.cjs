// Actual installed Social profile, ordinary verified account bootstrap, shared
// Community lifecycle, real client and common UI. All network/identity data
// are isolated synthetic fixtures; no production account or writes.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const home='https://evercrafting.github.io/evercraft-prototype/';
const origin=new URL(home).origin;
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const root=process.cwd();
const id=n=>'41000000-0000-4000-8000-'+String(n).padStart(12,'0');
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization,Content-Type,X-EverCraft-Device,Accept,Cache-Control,Pragma','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Cache-Control':'private,no-store'};
const at='2026-12-01T00:00:00Z';
const commander={printingId:id(8),oracleId:id(9),quantity:1,finish:'nonfoil'};
const partner={printingId:id(18),oracleId:id(19),quantity:1,finish:'foil'};
const mainboard={printingId:id(28),oracleId:id(29),quantity:99,finish:'nonfoil'};
const printingRows=[[commander,'Fixture commander'],[partner,'Fixture partner'],[mainboard,'Fixture land']];
(async()=>{
 const browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}));
 try{
  for(const [width,motion] of [[320,'no-preference'],[390,'reduce']]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block',reducedMotion:motion});
   try{
    const who={id:id(1),display_name:'Fixture owner',relationship:'self',handle:'fixture_owner',accepts_requests:true,discoverable:false};
    const peer={id:id(2),display_name:'Public player',relationship:'friend',handle:'public_player',accepts_requests:true,discoverable:true};
    const privatePeer={id:id(3),display_name:'Private player',relationship:'friend',handle:'private_player',accepts_requests:true,discoverable:false};
    let peerVisible=true,published=true,friendEnabled=false,friendAllowed=true,profileReads=0,releaseAdmission,receiveAdmission;
    const admitted=new Promise(resolve=>{releaseAdmission=resolve;});
    const admissionRequested=new Promise(resolve=>{receiveAdmission=resolve;});
    const requests=[],mutations=[],errors=[];
    const deck=n=>({id:id(n),creator:{id:peer.id,name:peer.display_name},format:'commander',revision:1,title:'Public deck '+n,
      description:'Fixture published deck',colorIdentity:['W'],commanders:n===11?[commander,partner]:[commander],cards:[mainboard],
      analysis:null,publishedAt:at,updatedAt:at});
    const comment={id:id(21),parentId:null,creator:{id:peer.id,name:peer.display_name},text:'Fixture public discussion',createdAt:at,deckRevision:1,isCreator:true,likeCount:0,replyCount:0,liked:false};
    await ctx.addInitScript(()=>{
     localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),device:'b'.repeat(43),expires:Date.now()+3600000}));
     localStorage.setItem('ec5',JSON.stringify({session:{name:'Fixture owner'},profile:{name:'Fixture owner'},decks:{fixture:{id:'fixture',name:'Private fixture deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}}}));
    });
    await ctx.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.origin===origin&&u.pathname.startsWith('/evercraft-prototype/')){
      const target=path.resolve(root,u.pathname.slice('/evercraft-prototype/'.length)||'index.html');
      if(!target.startsWith(root+path.sep))return route.abort();
      try{return await route.fulfill({body:await fs.readFile(target),contentType:types[path.extname(target)]||'application/octet-stream'});}
      catch{return route.fulfill({status:404});}
     }
     if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(u.origin===broker&&u.pathname==='/account/social/events')return route.fulfill({headers,json:{cursor:'1',changed:false}});
     if(u.origin===broker&&u.pathname==='/auth/providers')return route.fulfill({headers,json:{providers:['google']}});
     if(u.origin===broker&&u.pathname==='/account/social/action'){
      const p=req.postDataJSON();let data;
      switch(p.action){
       case 'profile.read':
        if(p.peer===peer.id)profileReads++;
        data=p.peer?[{...peer,discoverable:peerVisible},privatePeer].filter(v=>v.id===p.peer):[who];break;
       case 'accountDecks.mode':data={subject:who.id,data:{mode:'legacy'}};break;
       case 'friends.read':data=[peer,privatePeer];break;
       case 'friends.ownCode':data='AB12CD34EF56';break;
       case 'friends.blocks':case 'inbox.read':case 'messages.list':case 'group.list':case 'group.pending':data=[];break;
       default:return route.fulfill({status:400,headers,json:{}});
      }
      return route.fulfill({headers,json:{data}});
     }
     if(u.origin===broker&&u.pathname==='/account/community/decks'){
      const p=req.postDataJSON(),auth=req.headers();requests.push(p);
      assert.equal(auth.authorization,'Bearer '+'a'.repeat(43));
      assert.equal(auth['x-evercraft-device'],'b'.repeat(43));
      let data;
      switch(p.action){
       case 'communityDecks.admission':
        receiveAdmission();await admitted;data={status:'admitted',generation:id(99),policyVersion:'fixture-policy',...friendEnabled&&{capabilities:{analyzedPublication:true,disclosedCreation:false}}};break;
       case 'communityDecks.friendsList':{
        assert(friendEnabled);assert([peer.id,privatePeer.id].includes(p.creatorId));
        const friendDeck=p.creatorId===peer.id?id(71):id(72);
        data={creatorId:p.creatorId,items:friendAllowed?[{deckId:friendDeck,title:'Friends-only fixture',cardCount:100,commanders:[commander]}]:[],next:null};break;
       }
       case 'communityDecks.friendsDetail':
        assert(friendEnabled&&[id(71),id(72)].includes(p.deckId));
        if(!friendAllowed)return route.fulfill({status:404,headers,json:{error:'not_found'}});
        data={deckId:p.deckId,title:'Friends-only fixture',visibility:'friends',cards:[{...commander,commander:true},{...mainboard,commander:false}]};break;
       case 'communityDecks.feed':
        assert.equal(p.creatorId,peer.id);
        data={items:published?[11,12,13,14].map(deck):[],next:null};break;
       case 'communityDecks.detail':
        assert([11,12,13,14].some(n=>id(n)===p.publicationId));
        if(!published)return route.fulfill({status:404,headers,json:{error:'not_found'}});
        data=deck(Number(p.publicationId.slice(-12)));break;
       case 'communityDecks.comments':
        assert([11,12,13,14].some(n=>id(n)===p.publicationId));
        data={items:[comment],next:null};break;
       default:mutations.push(p.action);return route.fulfill({status:400,headers,json:{error:'invalid_request'}});
      }
      return route.fulfill({headers,json:{data}});
     }
     if(u.hostname==='api.scryfall.com'){
      const printing=printingRows.find(([card])=>u.pathname==='/cards/'+card.printingId);
      if(printing){const [card,name]=printing;return route.fulfill({headers,json:{id:card.printingId,oracle_id:card.oracleId,name,digital:false,games:['paper'],layout:'normal',set:'qa'}});}
     }
     if(u.hostname==='cards.scryfall.io'&&printingRows.some(([card])=>u.pathname.endsWith('/'+card.printingId+'.jpg')))
      return route.fulfill({headers,body:'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="88"><rect width="128" height="88" fill="#444"/></svg>',contentType:'image/svg+xml'});
     return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(18000);page.on('pageerror',e=>errors.push(e.message));
    await page.goto(home+'#/home');
    await page.waitForFunction(()=>window.EvercraftAccount?.syncScope()?.subject&&window.EvercraftCommunityPresentation);
    await page.getByRole('button',{name:'Open menu'}).first().click();
    await page.getByRole('link',{name:'Social',exact:true}).click();
    const screen=page.locator('#staging-friends[open]'),profile=screen.locator('.social-player-profile');
    await screen.getByRole('button',{name:'Private player',exact:true}).tap();
    await profile.getByRole('heading',{name:'Private player',exact:true}).waitFor();
    assert.equal(await profile.getByText('Public decks',{exact:true}).count(),0);
    // Release flag on: a verified private friend may request shared admission so
    // friends-only decks can load, but a private profile never reads a public feed.
    assert(requests.every(r=>r.action==='communityDecks.admission'),'private profiles may only request admission: '+JSON.stringify(requests.map(r=>r.action)));
    assert.equal(requests.filter(r=>r.action==='communityDecks.feed').length,0,'private profiles never read a public feed');
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    await screen.getByRole('button',{name:'Public player',exact:true}).tap();
    await profile.getByRole('heading',{name:'Public player',exact:true}).waitFor();
    await Promise.race([admissionRequested,new Promise((_,reject)=>{setTimeout(()=>reject(Error("Profile did not request shared admission")),18000).unref();})]);
    assert.equal(await profile.getByText('Public decks',{exact:true}).count(),0);
    assert.equal(requests.filter(r=>r.action==='communityDecks.feed').length,0);
    releaseAdmission();
    const row=profile.getByRole('button',{name:/Public deck 11/});
    await row.waitFor();assert(profileReads>=2,'fresh verified profile before the feed');
    assert.equal(await profile.locator('.ec-profile-public-deck').count(),3);
    assert.equal(await profile.getByText('Private fixture deck').count(),0);
    assert.equal(await profile.getByText('Public deck 14').count(),0);
    await row.scrollIntoViewIfNeeded();
    const art=row.locator('.ec-profile-public-deck-art-content:not([data-ec-profile-art-pending])');
    await art.waitFor();
    assert.equal(await art.getAttribute('data-ec-profile-art-count'),'2');
    assert.deepEqual(await art.locator('img').evaluateAll(images=>images.map(img=>img.src.split('/').at(-1))),[id(8)+'.jpg',id(18)+'.jpg']);
    const pair=await art.locator('img').evaluateAll(images=>images.map(img=>({box:img.getBoundingClientRect().toJSON(),decoded:img.complete&&img.naturalWidth>0})));
    assert(pair.every(x=>x.decoded&&x.box.width>0&&x.box.height>0));
    assert(pair[0].box.right<=pair[1].box.left+1,'exact pair artwork does not overlap');
    await row.getByText('Fixture commander · Fixture partner',{exact:true}).waitFor();
    const all=profile.getByRole('button',{name:'View all'});
    assert.equal(await all.evaluate(el=>getComputedStyle(el).color),'rgb(236, 236, 238)');
    const boxes=await profile.locator('.ec-profile-public-decks button').evaluateAll(rows=>rows.map(r=>r.getBoundingClientRect().toJSON()));
    assert(boxes.every(b=>b.width>=44&&b.height>=44&&b.left>=0&&b.right<=width+1));
    const feeds=()=>requests.filter(r=>r.action==='communityDecks.feed');
    const before=feeds().length;
    await row.tap();
    const outlet=screen.locator('.ec-profile-community-destination');
    await outlet.getByRole('heading',{name:'Public deck 11',exact:true}).waitFor();
    await outlet.getByText('Fixture public discussion',{exact:true}).waitFor();
    await profile.waitFor({state:'hidden'});
    assert.equal(feeds().length,before,'direct preview must not open a redundant feed');
    assert.equal(await screen.locator('.social-scrollbox').count(),1);
    assert(await page.evaluate(()=>Boolean(history.state?.evercraftProfileDeckDestination)));
    await screen.getByRole('button',{name:'Back to Profile',exact:true}).tap();
    await outlet.waitFor({state:'detached'});await row.waitFor();
    await page.waitForFunction(id=>!history.state?.evercraftProfileDeckDestination&&document.activeElement?.getAttribute('data-ec-profile-publication')===id,id(11));
    await all.tap();
    await outlet.getByRole('button',{name:'Public deck 14',exact:true}).waitFor();
    await outlet.getByRole('button',{name:'Public deck 14',exact:true}).tap();
    await outlet.getByRole('heading',{name:'Public deck 14',exact:true}).waitFor();
    await outlet.getByText('Fixture public discussion',{exact:true}).waitFor();
    await page.evaluate(()=>history.back());
    await outlet.waitFor({state:'detached'});await row.waitFor();
    await page.waitForFunction(()=>!history.state?.evercraftProfileDeckDestination&&document.activeElement?.hasAttribute('data-ec-profile-view-all'));
    // Withdraw after a preview was rendered. The exact detail read must deny
    // navigation and refresh the visible shelf, not resurrect a stale deck.
    published=false;await row.tap();await profile.getByText('No public decks yet.').waitFor();
    assert.equal(await outlet.count(),0);
    published=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await row.waitFor();
    peerVisible=false;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await profile.getByText('Public decks',{exact:true}).waitFor({state:'hidden'});
    assert.equal(await profile.getByText('Public deck 11').count(),0);
    peerVisible=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await row.waitFor();
    // Candidate receipt (still synthetic) exercises actual ordinary Social
    // profile mounting. Keep initial default-off/private-profile assertions.
    friendEnabled=true;
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    const friendRow=profile.locator('[data-ec-profile-friends-deck]');
    await friendRow.waitFor();
    assert.equal(await friendRow.getAttribute('data-ec-profile-friends-deck'),id(71));
    assert.equal(await profile.getByRole('region',{name:'Friends-only decks'}).count(),1);
    const friendBox=await friendRow.boundingBox();assert(friendBox.width>=44&&friendBox.height>=44&&friendBox.x>=0&&friendBox.x+friendBox.width<=width+1);
    const publicReads=requests.filter(r=>r.action==='communityDecks.detail').length;
    await friendRow.tap();
    const friendDetail=profile.getByRole('region',{name:'Friends-only deck'});
    await friendDetail.getByRole('heading',{name:'Friends-only fixture'}).waitFor();
    await friendDetail.getByText('1× Fixture commander',{exact:true}).waitFor();
    await friendDetail.getByText('99× Fixture land',{exact:true}).waitFor();
    assert.equal(requests.filter(r=>r.action==='communityDecks.detail').length,publicReads);
    await friendDetail.getByRole('button',{name:'Back',exact:true}).tap();await friendRow.waitFor();
    friendAllowed=false;
    const denied=page.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.action==='communityDecks.friendsDetail'&&r.status()===404);
    await friendRow.tap();await denied;
    await friendDetail.waitFor({state:'hidden'});await friendRow.waitFor({state:'hidden'});
    friendAllowed=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await friendRow.waitFor();
    // Candidate's internal demand is allowed for an already verified friend
    // whose profile itself is not public. It must never issue a public feed.
    await page.evaluate(async()=>{const {configureInstalledProfileFriendDemand}=await import(new URL('installed-social/installed-ui/profile-community-host.mjs',location.href));configureInstalledProfileFriendDemand({enabled:true});});
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    const beforePrivate=feeds().length;
    await screen.getByRole('button',{name:'Private player',exact:true}).tap();
    await profile.getByRole('heading',{name:'Private player',exact:true}).waitFor();
    await friendRow.waitFor();assert.equal(await friendRow.getAttribute('data-ec-profile-friends-deck'),id(72));
    assert.equal(feeds().length,beforePrivate);assert.equal(await profile.getByText('Public decks',{exact:true}).count(),0);
    // Revoking candidate receipt synchronously clears its old shared connection.
    friendEnabled=false;
    const revoked=page.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.action==='communityDecks.admission'&&r.status()===200);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));await revoked;
    await friendRow.waitFor({state:'hidden'});
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    await screen.getByRole('button',{name:'Public player',exact:true}).tap();await row.waitFor();
    const beforeSignOut=feeds().length;
    await page.evaluate(async()=>{localStorage.removeItem('evercraft:installed-pilot:v1:session');await window.EvercraftAccount.getStatus({force:true});});
    await row.waitFor({state:'hidden'});
    assert.equal(feeds().length,beforeSignOut,'retired account must not read additional feeds');
    assert(feeds().every(r=>r.creatorId===peer.id));
    assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
    console.log(engine+' '+width+'px: ordinary account → admitted shared profile → exact artwork → common discussion/creator browse → Back → withdrawal/privacy → candidate friends-only shelf/detail/revocation → sign-out PASS');
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
