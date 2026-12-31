// Actual installed Commander route + canonical #787 direct outlet. Isolated
// synthetic authorization/transport only; no provider, account or live writes.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const id=n=>'88888888-8888-4888-8888-'+String(n).padStart(12,'0');
const card={name:'Fixture White',id:id(101),oracle_id:id(1),type_line:'Legendary Creature — Human',oracle_text:'Whenever you attack, draw a card.',color_identity:['W'],cmc:3,mana_cost:'{3}',legalities:{commander:'legal'},set:'qa',collector_number:'1',released_at:'2024-01-01',finishes:['nonfoil'],prices:{usd:'0.25'},lang:'en',rarity:'rare',games:['paper'],layout:'normal',power:'2',toughness:'2'};
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  const fixture=await commanderBrowserFixture();
  for(const width of [320,390]){
   const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    await useLocalLibrary(context,'Commander discussion fixture');const origin=new URL(server.base).origin,errors=[];
    await context.route('**/*',route=>{
     const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
     const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':route.request().headers()['access-control-request-headers']||'accept, content-type, cache-control, pragma'};
     if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
     const payload=fixture.routes.get(u.href);if(payload)return route.fulfill({body:payload,contentType:u.pathname.endsWith('/index.html')?'text/html':'application/json',headers});
     if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/search')return route.fulfill({headers,json:{data:[card],has_more:false}});
     if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/'+card.id)return route.fulfill({headers,json:card});
     return route.fulfill({headers,status:404,json:{}});
    });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto(server.base+'#/cards/commanders?view=catalog',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#cres')?.getAttribute('aria-busy')==='false'&&document.querySelector('[data-commander-community-slot]')?.communitySelection);
    await page.evaluate(async()=>{
     const {createCommunityDeckClient}=await import('/installed-social/community-decks-client.mjs');
     const {connectInstalledCommanderCommunity}=await import('/commander-intelligence/community-installed-host.mjs');
     const id=n=>'88888888-8888-4888-8888-'+String(n).padStart(12,'0'),at='2026-12-01T00:00:00Z';
     const line=(n,quantity=1)=>({oracleId:id(n),printingId:id(n+100),quantity,finish:'nonfoil'});
     const deck={id:id(11),revision:1,format:'commander',title:'Fixture discussion deck',description:'Public list',creator:{id:id(90),name:'Synthetic QA'},colorIdentity:['W'],commanders:[line(1)],cards:[line(30,99)],analysis:null,publishedAt:at,updatedAt:at,counts:{likes:0,comments:1},viewer:{liked:false,saved:false}};
     const comment={id:id(12),parentId:null,creator:{id:id(90),name:'Synthetic QA'},text:'Fixture public discussion',createdAt:at,deckRevision:1,isCreator:false,likeCount:0,replyCount:0,liked:false};
     let scope={state:'guest',subject:null,generation:1},admitted=true,denied=false;
     const auth={access:'a'.repeat(43),device:'b'.repeat(43)},calls=[],currentContext=()=>scope;
     const client=createCommunityDeckClient({enabled:true,brokerURL:'https://qa-broker.invalid',appOrigin:'https://qa-pages.invalid',currentContext,verifiedSession:async()=>auth,sameSession:s=>s===auth,transport:async(_url,opt)=>{
      const request=JSON.parse(opt.body);calls.push({action:request.action,auth:!!opt.headers.Authorization});
      if(denied&&request.action==='communityDecks.detail')return Response.json({error:'not_found'},{status:404});
      const data=request.action==='communityDecks.feed'?{items:[deck],next:null}:request.action==='communityDecks.comments'?{items:[comment],next:null}:deck;
      return Response.json({data});
     }});
     const slot=document.querySelector('[data-commander-community-slot]'),scrollport=slot.closest('main.screen');
     const host=connectInstalledCommanderCommunity({enabled:true,window,client,admission:()=>admitted?{status:'admitted',generation:id(99),policyVersion:'fixture-policy'}:null,currentContext,
       cardName:(_printing,oracle)=>'Fixture '+oracle.slice(-3),renderArtwork:(node,prints)=>{node.dataset.prints=prints.map(p=>p.printingId).join(':');}});
     let position,trigger;
     slot.addEventListener('click',event=>{const b=event.target.closest('[data-community-action^="discussion:"]');if(b){position=scrollport.scrollTop;trigger=b;}},true);
     window.discussionFixture={calls,slot,selectMember(){scope={state:'member',subject:id(91),generation:2};window.dispatchEvent(new Event('evercraft:account-changed'));},deny(){denied=true;},revoke(){admitted=false;host.invalidate();},position:()=>({before:position,after:scrollport.scrollTop,focus:document.activeElement===trigger}),allows:node=>slot.communityDiscussionAllows?.(node)===true};
    });
    const slot=page.locator('[data-commander-community-slot]'),outlet=slot.locator('[data-ec-community-discussion-outlet]');
    async function select(){await slot.getByRole('button',{name:'Explore builds'}).first().tap();await slot.getByRole('button',{name:'View deck'}).first().tap();await slot.getByRole('button',{name:'Open deck discussion'}).waitFor();}
    await select();
    const before=await page.evaluate(()=>discussionFixture.calls.filter(x=>x.action==='communityDecks.feed').length);
    await slot.getByRole('button',{name:'Open deck discussion'}).tap();await outlet.getByText('Fixture public discussion',{exact:true}).waitFor();
    assert.equal(await slot.locator('.journey-community').evaluate(node=>node.hasAttribute('inert')&&getComputedStyle(node).display==='none'),true);
    assert.equal(await page.evaluate(()=>discussionFixture.calls.filter(x=>x.action==='communityDecks.feed').length),before);
    assert.equal(await page.evaluate(()=>discussionFixture.calls.at(-1).auth),false);
    await outlet.getByRole('button',{name:'Back to Commander Discovery'}).tap();
    assert.equal(await outlet.count(),0);
    const p=await page.evaluate(()=>discussionFixture.position());assert.equal(p.before,p.after);assert.equal(p.focus,true);
    await page.evaluate(()=>discussionFixture.selectMember());await select();
    await slot.getByRole('button',{name:'Open deck discussion'}).tap();await outlet.getByText('Fixture public discussion',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>discussionFixture.calls.at(-1).auth),true);
    const send=outlet.getByRole('button',{name:'Post comment'});assert(await send.evaluate(node=>discussionFixture.allows(node)));
    assert.equal(await slot.locator('.journey-community button').first().evaluate(node=>discussionFixture.allows(node)),false);
    await page.evaluate(()=>discussionFixture.revoke());assert.equal(await outlet.count(),0);
    assert.equal(await slot.getByText('Fixture discussion deck',{exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>typeof discussionFixture.slot.communityDiscussionAllows), 'undefined');
    await page.goto(server.base+'#/cards');await page.getByRole('heading',{name:'Card Directory',exact:true}).waitFor();
    assert.equal(await slot.count(),0);assert.deepEqual(errors,[]);
    console.log((wk?'webkit':'chromium')+' '+width+' installed Commander direct discussion PASS');
   }finally{await context.close();}
  }
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
