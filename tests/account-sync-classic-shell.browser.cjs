// Actual classic installed UI, actual IndexedDB and account-sync composition.
// Synthetic actor and broker replies only; no live service, accounts or secrets.
// Every network request is intercepted; ordinary bootstrap remains dark.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const origin='http://localhost:4173',root=path.resolve(__dirname,'..');
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',D='00000000-0000-4000-8000-000000000003';
const T='00000000-0000-4000-8000-000000000004',C='00000000-0000-4000-8000-000000000005';
const ts='2026-12-20T09:00:00Z';
const printId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const names=['Gandalf the White','Sol Ring','Mana Vault'];
const printings=names.map((name,index)=>({id:printId(10+index),oracle_id:printId(20+index),name,
  set:'tst',set_name:'Synthetic test printing',collector_number:String(index+1),lang:'en',layout:'normal',games:['paper'],
  type_line:index===0?'Legendary Creature — Avatar Wizard':'Artifact',cmc:index===0?5:1,mana_cost:index===0?'{3}{W}{W}':'{1}',color_identity:index===0?['W']:[],
  oracle_text:'',keywords:[],finishes:['nonfoil','foil'],legalities:{commander:'legal'},prices:{},image_uris:{},artist:'Fixture',released_at:'2026-01-01'}));
printings.push({id:printId(13),oracle_id:printId(23),name:'Plains',set:'tst',set_name:'Synthetic test printing',collector_number:'4',lang:'en',layout:'normal',games:['paper'],
  type_line:'Basic Land — Plains',cmc:0,mana_cost:'',color_identity:['W'],oracle_text:'({T}: Add {W}.)',keywords:[],finishes:['nonfoil','foil'],legalities:{commander:'legal'},prices:{},image_uris:{},artist:'Fixture',released_at:'2026-01-01'});
const card=(name,index,board='main')=>({deck_id:D,board,name,qty:1,commander:index===0,printing_id:printId(10+index),
  finish:'foil',set_code:'tst',collector_number:String(index+1),tags:['keep'],role_add:['ramp'],role_remove:[],marks:[]});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
(async()=>{
  const engine=process.env.BROWSER==='webkit'?webkit:chromium;
  const browser=await engine.launch({headless:true,...process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}}); 
  try{
    const device=process.env.EVERCRAFT_SIGNIN_DEVICE;
    const ctx=await browser.newContext({...device&&devices[device]?devices[device]:{viewport:{width:390,height:844}},serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin==='https://api.scryfall.com'){
        const method=route.request().method();
        const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS',
          'access-control-allow-headers':'content-type, accept'};
        const json=(status,value)=>route.fulfill({status,contentType:'application/json',headers,body:JSON.stringify(value)});
        if(method==='OPTIONS')return route.fulfill({status:204,headers});
        if(method==='POST'&&url.pathname==='/cards/collection'){
          // Fresh guest boot can batch print IDs for prices. Model the API's
          // actual list and not_found contract; never invent a missing card.
          let body;
          try{body=route.request().postDataJSON();}catch{}
          if(!Array.isArray(body?.identifiers)||body.identifiers.length>75||
            !body.identifiers.every(x=>x&&typeof x==='object'&&!Array.isArray(x)))
            return json(400,{object:'error',status:400,code:'bad_request'});
          const data=[],not_found=[];
          for(const id of body.identifiers){
            const keys=Object.keys(id);
            const found=printings.find(row=>keys.length>0&&keys.every(k=>
              ['id','oracle_id','name','set','collector_number','lang'].includes(k)&&row[k]===id[k]));
            if(found)data.push(found);else not_found.push(id);
          }
          return json(200,{object:'list',data,not_found});
        }
        if(method==='GET'){
          const exact=printings.find(row=>url.pathname==='/cards/'+row.id||url.pathname==='/cards/'+row.set+'/'+row.collector_number||url.pathname==='/cards/'+row.set+'/'+row.collector_number+'/'+row.lang);
          if(exact)return json(200,exact);
        }
        // Realistic CORS-enabled unavailable response, including on WebKit.
        // Every request remains intercepted, with zero page errors required.
        return json(404,{object:'error',status:404,code:'not_found',details:'Not in synthetic catalog'});
      }
      if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
      return route.fulfill({contentType:mime[path.extname(file)]||'application/octet-stream',path:file});
    });
    await ctx.addInitScript(()=>{
      localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
      window.__EC5_LOCAL_DECK_MODE=true;
      window.fixtureScope=null;
      window.EvercraftAccount={
        syncScope:()=>window.fixtureScope,
        snapshot:()=>({state:fixtureScope?'signed-in':'signed-out',generation:fixtureScope?.generation??0,name:'Fixture'}),
        localAccess:()=>true
      };
    });
    const page=await ctx.newPage();
    // Keep every error, including during navigation. Track the last public
    // fixture requests so errors can be attributed to the correct document.
    let phase='initial'
    const trace=[]
    for(const event of ['request','requestfinished','requestfailed'])page.on(event,req=>{
      const url=new URL(req.url())
      if(url.origin!=='https://api.scryfall.com')return
      trace.push([phase,event,req.method(),url.pathname,req.failure()?.errorText])
      if(trace.length>12)trace.shift()
    })
    const errors=[];page.on('pageerror',e=>{errors.push(String(e));console.error('Classic document error',phase,trace.slice(),String(e))});
    // A retired document keeps resolving sample price requests after the
    // account UI closes. Finish those intercepted reads before replacing
    // its entire origin document. Keep same-document account switches live.
    async function finishDocument(label){
      phase=label+'-drain'
      await page.waitForLoadState('networkidle',{timeout:30000})
      assert.deepEqual(errors,[])
      phase=label+'-navigate'
    }
    await page.goto(origin+'/?test=1#/decks');
    try{await page.waitForFunction(()=>!!window.EvercraftAccountSyncPorts&&!!window.__ec?.persistSafe&&!!document.querySelector('main.decks-screen'),null,{timeout:90000});}
    catch(error){console.error('Classic fixture boot',await page.evaluate(()=>({hasPorts:!!window.EvercraftAccountSyncPorts,hasPersistence:!!window.__ec?.persistSafe,hasLibrary:!!document.querySelector('main.decks-screen')})),errors);throw error;}
    const guest=await page.evaluate(P=>{
      if(!window.__ec.persistSafe())throw Error('ordinary guest persistence not available');
      const raw=localStorage.getItem('ec5');
      if(!raw||!Object.keys(JSON.parse(raw).decks).length)throw Error('missing original library');
      const library=JSON.parse(raw),id='guest-copy-fixture';
      library.decks[id]={id,name:'Private device migration fixture',kind:'built',cmd:[],cards:{'sol-ring':2},
        pr:{'sol-ring':{id:P,set:'tst',cn:'2',finish:'foil'}},notes:[{text:'private device note'}],protect:['sol-ring'],status:'draft'};
      library.pins=[...(library.pins??[]),id];
      library.cardDB={...library.cardDB,'sol-ring':{s:'sol-ring',n:'Sol Ring',sid:P,set:'TST',cn:'2',fin:['nonfoil','foil']}};
      const saved=JSON.stringify(library);localStorage.setItem('ec5',saved);
      return saved;
    },printId(11));
    const connectFixture=async ({A,D,T,C,ts,cards,prefInitial,collectionsEnabled=false,analyzedPublicationEnabled=false,creationVisibilityEnabled=false})=>{
      window.fixtureInventory={version:1,binders:[{id:'owned',name:'Private proof binder'}],cards:cards.filter(c=>c.board==='main').slice(0,2).map((c,i)=>({
        rowId:'00000000-0000-4000-8000-'+String(801+i).padStart(12,'0'),printing:c.printing_id,finish:c.finish,binder:'owned',
        quantity:i+1,oracle:'00000000-0000-4000-8000-'+String(20+i).padStart(12,'0'),set:c.set_code,collector:c.collector_number,language:'en'}))};
      window.fixtureInventoryReceipts={};
      window.fixturePrefs={remote:prefInitial??{revision:"1".repeat(64),preferences:{target:3,noInfinite:false,budget:20}},offline:true,writes:[],receipts:{},next:2};
      window.fixtureProfiles={offline:true,writes:[],receipts:{},next:20,remote:{
        [A]:{revision:'e'.repeat(64),profile:{name:'Verified account fixture',handle:'verified_fixture',bio:'<b>literal fixture bio</b>',theme:'teal',discoverable:false,acceptsRequests:true}}}};
      window.fixtureConflict={visible:false,conflicting:false,revision:'a'.repeat(64),name:'Conflict source fixture'};
      window.fixtureStorageGet=Storage.prototype.getItem;window.fixtureGuestReads=0;
      Storage.prototype.getItem=function(key){if(this===localStorage&&key==='ec5')window.fixtureGuestReads++;return fixtureStorageGet.call(this,key);};
      const {connectInstalledAccountSync}=await import('/account-sync/installed-shell-bootstrap.mjs');
      const {readAnalyzedPublicationCapabilities}=await import('/account-sync/release-admission.mjs');
      const {createCommunityDeckClient}=await import('/installed-social/community-decks-client.mjs');
      window.fixtureVisibility={states:{[D]:{revision:'a'.repeat(64),visibility:'unknown',version:0,active:false}},requests:[],receipts:{},lost:false};
      const {addAccountSettingsUI}=await import('/installed-social/auth/settings.mjs');
      window.fixtureAlerts={friendRequests:true,directMessages:true,writes:0,deletions:0};
      addAccountSettingsUI({window,account:EvercraftAccount,settings:{
        read:async()=>({providers:['google','discord'],friendRequests:fixtureAlerts.friendRequests,directMessages:fixtureAlerts.directMessages,canRequestDeletion:true}),
        saveAlerts:async(friendRequests,directMessages)=>Object.assign(fixtureAlerts,{friendRequests,directMessages,writes:fixtureAlerts.writes+1}),
        requestDeletion:async()=>{fixtureAlerts.deletions++;}
      }});
      const client={
        async communityDeckClient({enabled,currentContext}){
          const scope=fixtureScope;
          const current=()=>fixtureScope?.subject===scope?.subject&&fixtureScope?.generation===scope?.generation;
          return createCommunityDeckClient({enabled,brokerURL:'https://broker.invalid',appOrigin:'https://app.invalid',
            currentContext,verifiedSession:async()=>({access:'a'.repeat(43),device:'b'.repeat(43)}),sameSession:current,
            async transport(url,options){
              if(!current()||scope?.subject!==A)throw Error('scope retired');
              const body=JSON.parse(options.body);
              fixtureVisibility.requests.push(structuredClone(body));
              const state=fixtureVisibility.states[body.deckId];
              const reply=(status,data)=>Response.json(status===200?{data}:{error:data},{status});
              if(body.action==='communityDecks.admission')return reply(200,{status:'admitted',generation:A,policyVersion:'candidate-fixture',
                ...analyzedPublicationEnabled&&{capabilities:{analyzedPublication:true,disclosedCreation:creationVisibilityEnabled}}});
              if(!state)return reply(404,'not_found');
              if(body.action==='communityDecks.visibilityState')return reply(200,structuredClone(state));
              if(body.action!=='communityDecks.setVisibility')return reply(400,'invalid_request');
              const previous=fixtureVisibility.receipts[body.requestId];
              if(previous)return reply(200,structuredClone(previous));
              if(body.expectedVersion!==state.version)return reply(409,'stale_publication');
              Object.assign(state,{visibility:body.visibility,version:state.version+1,active:false});
              const receipt={visibility:state.visibility,version:state.version,currentVisibility:state.visibility,currentVersion:state.version,
                publication:{status:'not-published',reason:state.visibility==='public'?'analysis-not-current':'public-intent-absent'}};
              fixtureVisibility.receipts[body.requestId]=receipt;
              if(fixtureVisibility.lost){fixtureVisibility.lost=false;throw Error('synthetic lost response after write');}
              return reply(200,structuredClone(receipt));
            }});
        },
        async verifiedAccountProfile(){
          const scope=fixtureScope;
          if(!scope)throw Error('no actor');
          if(window.fixtureHoldProfile)await new Promise(resolve=>window.fixtureReleaseProfile=resolve);
          return {data:{subject:scope.subject,data:structuredClone(fixtureProfiles.remote[scope.subject]??{revision:'d'.repeat(64),profile:{name:'Other verified profile',handle:'other_fixture',bio:'',theme:'violet',discoverable:true,acceptsRequests:false}})},
            isCurrent:()=>fixtureScope?.subject===scope.subject&&fixtureScope?.generation===scope.generation};
        },
        async action(name,params){
          const scope=fixtureScope;
          if(!scope)throw Error('no actor');
          if(name==='accountDecks.inventoryPage'){
            if(Object.keys(params??{}).length)throw Error('unexpected inventory paging input');
            const inventory=scope.subject===A?fixtureInventory:{version:0,binders:[],cards:[]};
            return {subject:scope.subject,data:{status:'ok',...structuredClone(inventory),next:null}};
          }
          const deckName=scope.subject===A?'Private account cloud fixture':'Other account cloud fixture';
          const data=name==='accountDecks.preferences'?(scope.subject===A?structuredClone(fixturePrefs.remote):{revision:'f'.repeat(64),preferences:{target:5,noInfinite:true,budget:5}}):
            name==='accountDecks.deleted'?{tombstones:scope.subject===A?[{deck_id:T,revision:'b'.repeat(64),deleted_at:ts}]:[],next:null}:
            name==='accountDecks.history'&&scope.subject===A&&[D,T].includes(params?.deckId)?{deckId:params.deckId,versions:[{revision:'c'.repeat(64),captured_at:ts,name:params.deckId===T?'Deleted archived fixture':'Earlier private fixture'}],next:null}:
            name==='accountDecks.list'?{decks:[{id:D,name:deckName,updated_at:ts},...(scope.subject===A&&fixtureConflict.visible?[{id:C,name:fixtureConflict.name,updated_at:ts}]:[])],next:null}:
            name==='accountDecks.read'&&params?.deckId===C&&scope.subject===A?{deck:{id:C,name:fixtureConflict.name,created_at:ts,updated_at:ts,notes:'cloud conflict note',prefs:{},organization:{},account_sync_details:{},visibility:'link',discover:false,friends:false},cards:[],versions:[],revision:fixtureConflict.revision}:
            name==='accountDecks.read'?{deck:{id:D,name:deckName,created_at:ts,updated_at:ts,notes:'private hosted note',prefs:{budget:50},organization:{folder:'fixture'},account_sync_details:{version:1,native:{notes:[{text:'private native note'}],runs:[{score:60}],tests:[{history:'inactive'}],pinned:true}},visibility:'private',discover:false,friends:false},cards,versions:[],revision:'a'.repeat(64)}:null;
          if(!data)throw Error('unexpected action '+name);
          return {subject:scope.subject,data};
        },
        accountDeckSender:()=>{
          const sender=async input=>{if(input.deckId===C&&fixtureConflict.conflicting)return {subject:input.session.subject,deckId:C,mutationId:input.mutation.id,status:'conflict',revision:fixtureConflict.revision};throw Error('synthetic offline write: keep the durable queue')};
          sender.preferences=async ({session,mutation})=>{
            fixturePrefs.writes.push(structuredClone(mutation));
            if(fixturePrefs.offline||session.subject!==A)throw Error('synthetic preferences offline');
            let receipt=fixturePrefs.receipts[mutation.id];
            if(!receipt){
              const applied=mutation.baseRevision===fixturePrefs.remote.revision;
              receipt={subject:A,mutationId:mutation.id,status:applied?'applied':'conflict',revision:applied?(fixturePrefs.next++).toString(16).padStart(64,'0'):fixturePrefs.remote.revision};
              fixturePrefs.receipts[mutation.id]=receipt;
              if(applied)fixturePrefs.remote={revision:receipt.revision,preferences:structuredClone(mutation.preferences)};
            }
            return structuredClone(receipt);
          };
          sender.profile=async ({session,mutation})=>{
            fixtureProfiles.writes.push(structuredClone(mutation));
            if(fixtureProfiles.offline||session.subject!==A)throw Error('synthetic profile offline');
            let receipt=fixtureProfiles.receipts[mutation.id];
            if(!receipt){
              const matched=mutation.baseRevision===fixtureProfiles.remote[A].revision,taken=matched&&mutation.profile.handle==='taken_name',applied=matched&&!taken;
              receipt={subject:A,mutationId:mutation.id,status:taken?'username_taken':applied?'applied':'conflict',revision:applied?(fixtureProfiles.next++).toString(16).padStart(64,'0'):fixtureProfiles.remote[A].revision};
              fixtureProfiles.receipts[mutation.id]=receipt;
              if(applied)fixtureProfiles.remote[A]={revision:receipt.revision,profile:structuredClone(mutation.profile)};
            }
            return structuredClone(receipt);
          };
          sender.inventory=async({session,operation,version,command,isCurrent})=>{
            assertFixture(session.subject===A&&isCurrent(),'inventory ownership');
            const previous=fixtureInventoryReceipts[operation];
            if(previous)return {...previous,replayed:true};
            if(version!==fixtureInventory.version)return {subject:A,operation,status:'conflict',version:fixtureInventory.version,replayed:false};
            assertFixture(command.type==='create-binder','unexpected fixture inventory command');
            fixtureInventory.binders.push({id:command.binder,name:command.name});
            return fixtureInventoryReceipts[operation]={subject:A,operation,status:'applied',version:++fixtureInventory.version,replayed:false};
          };
          sender.prepareInventory=async()=>{throw Error('unexpected inventory preparation');};
          function assertFixture(ok,label){if(!ok)throw Error(label);}
          return sender;
        }
      };
      // Test the real classic capture/mount boundary independently of the
      // provider transport; the existing protected Social suites cover that.
      // The registered dialog is created before account sealing, like the hub.
      const social=document.createElement('dialog');
      social.id='staging-friends';social.innerHTML='<form><input aria-label="Social fixture input"><button type="submit">Social fixture send</button></form><button type="button">Close Social fixture</button>';
      document.body.append(social);let socialGeneration=null;
      window.fixtureSocialEvents=0;window.fixtureSocialWithdraw=0;
      window.EvercraftInstalledSocialSurface=Object.freeze({root:social,isCurrent:()=>socialGeneration!==null&&fixtureScope?.generation===socialGeneration,withdraw(){
        socialGeneration=null;window.fixtureSocialWithdraw++;if(social.open)social.close();social.replaceChildren();
      }});
      social.querySelector('form').addEventListener('submit',event=>{event.preventDefault();window.fixtureSocialEvents++;});
      social.querySelector('button[type=button]').addEventListener('click',()=>{social.close();socialGeneration=null;location.hash='#/decks';});
      document.addEventListener('click',event=>{
        const entry=event.target.closest?.('.drawer a[data-staging-social="friends"]');
        if(!entry)return;
        event.preventDefault();event.stopImmediatePropagation();
        socialGeneration=fixtureScope?.generation;
        location.hash='#/account-friends';social.showModal();
      },true);
      // The candidate uses the real ordinary verified admission composition;
      // a fixture receipt is synthetic but supplies the same transport parser.
      let features={analyzedPublicationEnabled:false,creationVisibilityEnabled:false};
      if(analyzedPublicationEnabled){
        window.fixtureScope={subject:A,generation:1};
        features=await readAnalyzedPublicationCapabilities({account:EvercraftAccount,client,isCurrent:()=>fixtureScope?.subject===A&&fixtureScope?.generation===1});
        if(features.analyzedPublicationEnabled!==true||features.creationVisibilityEnabled!==creationVisibilityEnabled)throw Error('Candidate capability not verified');
      }
      window.fixture=await connectInstalledAccountSync({enabled:true,collectionsEnabled,...features,account:EvercraftAccount,client,window});
      window.fixtureScope={subject:A,generation:1};
      window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:1}}));
      await fixture.lifecycle.wake();
      await fixture.mount.refresh();
    };
    const fixtureArgs={A,D,T,C,ts,cards:[...names.map((name,index)=>card(name,index)),card('Arcane Signet',3,'side')]};
    await page.evaluate(connectFixture,{...fixtureArgs,collectionsEnabled:true,analyzedPublicationEnabled:true,creationVisibilityEnabled:true});
    assert.deepEqual(await page.evaluate(()=>fixture.lifecycle.activeFeatures()),[
      {id:'decks',mode:'account'},{id:'recommendation-preferences',mode:'account'},{id:'profile',mode:'account'}
    ]);

    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor({timeout:30000});
    assert.equal(await page.locator('.library-cover').count(),1);
    assert.equal(await page.getByRole('button',{name:'New Deck'}).isDisabled(),false);
    assert.equal(await page.evaluate(()=>window.__ec.persistSafe()),false);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Discovery: actual installed account shell and real community client,
    // with synthetic deterministic verified transport. This remains a
    // candidate browser regression, not a hosted/physical device claim.
    const menu=page.locator('.account-library-operation:not([data-dismissing])');
    const shared=page.locator('.sheet.ec-visibility-sheet:not([data-dismissing])');
    const closeShared=async()=>{
      await shared.locator('.pk-head [data-visibility-close]').click();
      await shared.waitFor({state:'detached'});
    };
    const openVisibility=async()=>{
      await page.getByRole('button',{name:'More for Private account cloud fixture',exact:true}).click();
      await menu.locator('[data-deck-visibility]').waitFor();
      assert.equal(await menu.locator('[data-deck-visibility],[data-account-op="visibility"],[data-a="vis"]').count(),1);
      assert.equal(await menu.locator('[data-account-op="bulk-visibility"]').count(),0);
      await menu.locator('[data-deck-visibility]').click();
      await shared.locator('[data-visibility-choice]').first().waitFor();
      assert.deepEqual(await shared.locator('[data-visibility-choice]').evaluateAll(rows=>rows.map(row=>row.querySelector('b').textContent)),['Public','Friends only','Private']);
      assert.deepEqual(await shared.locator('h3').allTextContents(),['Visibility']);
      assert.equal(await shared.locator('#simview,[data-vis],[data-account-op="community-publish"]').count(),0);
    };
    const verifyCreation=async(deckId,visibility)=>{
      const metadata=await page.evaluate(async ({A,deckId})=>{
        const {openAccountOutbox}=await import('/account-sync/outbox.mjs');
        const storage=await openAccountOutbox(indexedDB);
        try{return (await storage.read(A,deckId))?.pending?.creationVisibility??null;}
        finally{storage.close();}
      },{A,deckId});
      assert.deepEqual(metadata,{visibility,disclosure:'public-after-analysis-v1'});
    };
    // Drive the real Library adapter + client validator + rendered sheet,
    // not a replacement mock visibility port. No write is made by these reads.
    const unsetCases=[
      [{},/No visibility is set for this deck yet/],
      [{legacySharing:'none'},/^Private\. Only you can view this deck\.$/],
      [{legacySharing:'shared'},/still shared the old way/],
      [{legacySharing:'none',active:true},/earlier public version/],
    ];
    for(const [extra,expected] of unsetCases){
      await page.evaluate(({D,extra})=>{fixtureVisibility.states[D]={revision:'a'.repeat(64),visibility:'unknown',version:0,active:false,...extra};},{D,extra});
      await openVisibility();
      assert.match(await shared.locator('[data-visibility-state]').innerText(),expected);
      assert.equal(await shared.locator('[data-visibility-choice][aria-checked="true"]').count(),0);
      await closeShared();
    }
    await page.evaluate(D=>{fixtureVisibility.states[D]={revision:'a'.repeat(64),visibility:'unknown',version:0,active:false};},D);
    await openVisibility();
    await shared.locator('[data-visibility-choice="friends"]').click();
    await shared.getByText('Visibility set to Friends only.',{exact:false}).waitFor();
    await closeShared();
    await page.locator('[data-library-select]').click();
    assert.equal(await page.locator('[data-library-selection-bar]').count(),1);
    assert.equal(await page.locator('[data-library-selection-visibility]').isDisabled(),true);
    await page.locator('[data-library-select-all]').click();
    assert.equal(await page.locator('[data-library-selection-count]').innerText(),'1 selected');
    await page.locator('[data-library-selection-visibility]').click();
    await shared.locator('[data-visibility-choice="public"]').click();
    await page.evaluate(()=>fixtureVisibility.lost=true);
    await shared.locator('[data-visibility-apply]').click();
    await shared.getByText('No decks were changed. 1 deck could not be set to Public.',{exact:true}).waitFor();
    await shared.getByRole('button',{name:'Retry unconfirmed',exact:true}).click();
    await shared.getByText('1 deck set to Public.',{exact:true}).waitFor();
    const sentVisibility=await page.evaluate(()=>fixtureVisibility.requests.filter(r=>r.action==='communityDecks.setVisibility'));
    assert.equal(sentVisibility.length,3);assert.deepEqual(sentVisibility[1],sentVisibility[2]);
    await shared.locator('.acts [data-visibility-close]').click();
    await shared.waitFor({state:'detached'});
    await page.evaluate(()=>location.hash='#/home');
    await page.locator('main.home-page').waitFor();
    assert.equal(await page.evaluate(()=>location.hash),'#/home');
    // Known separate account Home bug: opening an account deck does not record
    // its opened time, so Home does not offer this deck's menu. Until that is
    // fixed, verify the persisted visibility through Home's All decks link.
    await page.locator('main.home-page a.home-all-decks[href="#/decks"]').click();
    await page.waitForFunction(()=>location.hash==='#/decks');
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    await openVisibility();
    assert.equal(await shared.locator('[data-visibility-choice="public"]').getAttribute('aria-checked'),'true');
    await shared.locator('[data-visibility-choice="private"]').click();
    await shared.getByText('Visibility set to Private.',{exact:false}).waitFor();
    await closeShared();
    console.log('PASS actual installed account shell: Library visibility and return from Home, shared sheet, Library bulk selection and same-request retry');
    await page.evaluate(()=>location.hash='#/decks');
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Actual Explore and sidebar routes plus exact registered native inventory controls.
    await page.getByRole('button',{name:'Explore',exact:true}).click();
    await page.locator('#explore-layer').getByRole('link',{name:'Grimoire',exact:true}).click();
    const collection=page.locator('#collections-preview');
    await collection.getByRole('heading',{name:'Digital Binders',exact:true}).waitFor();
    await collection.getByRole('button',{name:'Private proof binder',exact:true}).waitFor();
    // An injected lookalike action inside the collection host must not
    // inherit the workspace's registered native-control authority.
    assert.equal(await page.evaluate(()=>{
      let fired=false;const fake=document.createElement('button');
      fake.textContent='Unregistered inventory control';fake.addEventListener('click',()=>fired=true);
      document.querySelector('#collections-preview').append(fake);fake.click();fake.remove();return fired;
    }),false);
    await collection.getByLabel('Binder name',{exact:true}).fill('New fixture binder');
    await collection.getByRole('button',{name:'Create binder',exact:true}).click();
    await collection.getByRole('button',{name:'New fixture binder',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>fixtureInventory.version),2);
    assert.equal(await page.evaluate(()=>fixtureInventory.binders.filter(b=>b.name==='New fixture binder').length),1);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.evaluate(()=>location.hash='#/decks');
    await collection.waitFor({state:'detached'});
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    await page.getByRole('button',{name:'Open menu',exact:true}).click();
    await page.locator('.drawer').getByRole('link',{name:'Collections',exact:true}).click();
    await collection.getByRole('button',{name:'New fixture binder',exact:true}).waitFor();
    await page.evaluate(()=>location.hash='#/decks');
    await collection.waitFor({state:'detached'});
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    await page.evaluate(()=>location.hash='#/tools');
    await page.locator('main.tools-hub').waitFor();
    assert.equal(await page.locator('main.tools-hub a[href="#/collections"]').count(),0);
    await page.evaluate(()=>location.hash='#/decks');
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    // The existing Social entry survives sealing and the actual capture
    // listener admits only its registered dialog while the scope is current.
    assert.equal(await page.locator('#staging-friends').count(),1);
    await page.getByRole('button',{name:'Open menu',exact:true}).click();
    await page.locator('.drawer a[data-staging-social="friends"]').click();
    await page.locator('#staging-friends[open]').waitFor();
    await page.waitForFunction(()=>location.hash==='#/account-friends');
    await page.getByLabel('Social fixture input').fill('fixture message');
    await page.getByRole('button',{name:'Social fixture send'}).click();
    assert.equal(await page.evaluate(()=>fixtureSocialEvents),1);
    await page.evaluate(()=>{
      const forged=document.createElement('button');forged.textContent='Forged Social action';
      forged.dataset.stagingSocial='friends';document.body.append(forged);
      forged.addEventListener('click',()=>window.fixtureSocialEvents+=100);
      forged.click();forged.remove();
    });
    assert.equal(await page.evaluate(()=>fixtureSocialEvents),1);
    await page.getByRole('button',{name:'Close Social fixture'}).click();
    await page.waitForFunction(()=>location.hash==='#/decks'&&!document.querySelector('#staging-friends').open);
    // Routing back redraws the private Library and removes the previous drawer.
    // If the drawer is still present when this runs, use its ordinary close action
    // atomically; avoid a Playwright click racing the redraw of a detached node.
    await page.evaluate(()=>document.querySelector('.drawer button[data-a=closedrawer]')?.click());
    await page.locator('.drawer').waitFor({state:'detached'});
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Existing public browse and settings workspaces remain interactive after
    // private library sealing. Device-only settings must not overwrite a
    // canonical recommendation preference or write into guest storage.
    await page.evaluate(()=>{location.hash='#/cards';});
    await page.getByRole('heading',{name:'Card Directory',exact:true}).waitFor();
    assert.equal(await page.locator('.directory-hero img.primary-artwork-image').evaluate(img=>img.complete&&img.naturalWidth>0),true,'the signed-in route commits its decoded art too');
    await page.getByRole('button',{name:'Advanced filters'}).click();
    const dirFilters=page.locator('.directory-filter-sheet');
    await dirFilters.locator('.directory-extra-filters summary').click();
    await dirFilters.locator('select[name=currency]').selectOption('EUR');
    await dirFilters.getByRole('button',{name:'Apply filters'}).click();
    await dirFilters.waitFor({state:'detached'});
    await page.locator('#cq').fill('Sol Ring');
    await page.evaluate(()=>fixture.mount.refresh());
    assert.equal(await page.locator('#cq').inputValue(),'Sol Ring');
    assert.equal(await page.evaluate(A=>JSON.parse(localStorage.getItem('evercraft.account.device-ui.v1.'+A)).prefs.cxCurrency,A),'EUR');
    await page.evaluate(()=>{location.hash='#/cards/commanders?view=for-you';});
    await page.getByRole('heading',{name:'Commander Discovery',exact:true}).waitFor();
    await page.locator('#cq').fill('Gandalf');
    await page.evaluate(()=>{location.hash='#/tools/ask';});
    await page.locator('#rqq').fill('What does Sol Ring do?');
    await page.evaluate(()=>fixture.mount.refresh());
    assert.equal(await page.locator('#rqq').inputValue(),'What does Sol Ring do?');
    await page.evaluate(()=>{location.hash='#/tools/scan';});
    await page.locator('#rq').fill('Sol Ring');
    await page.evaluate(()=>{location.hash='#/new/previews';});
    await page.getByRole('heading',{name:'New Releases',exact:true}).waitFor();
    await page.locator('#cq').fill('Sol');
    await page.evaluate(()=>{location.hash='#/settings';});
    await page.getByRole('link',{name:/Privacy & visibility/}).click();
    await page.getByRole('link',{name:/Edit privacy & sharing/}).waitFor();
    await page.evaluate(()=>{location.hash='#/settings/notifications';});
    const reminder=page.getByRole('switch',{name:'Magic release reminders'});
    await reminder.uncheck();
    await page.waitForFunction(A=>JSON.parse(localStorage.getItem('evercraft.account.device-ui.v1.'+A))?.feed.releaseRemindersPaused===true,A);
    await page.evaluate(()=>fixture.mount.refresh());
    assert.equal(await reminder.isChecked(),false);
    await reminder.check();
    assert.equal(await page.evaluate(A=>JSON.parse(localStorage.getItem('evercraft.account.device-ui.v1.'+A)).feed.releaseRemindersPaused,A),false);
    assert.equal(await page.evaluate(B=>localStorage.getItem('evercraft.account.device-ui.v1.'+B),B),null);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.evaluate(()=>{location.hash='#/decks';});
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    // Preserve the ordinary Files/JSON download: only the verified account
    // cache, including hidden boards, and not the previous guest deck.
    await page.evaluate(()=>{location.hash='#/settings/recovery';});
    const downloadButton=page.getByRole('button',{name:/Download saved data/});
    await downloadButton.waitFor({timeout:15000});
    const [backupDownload]=await Promise.all([page.waitForEvent('download',{timeout:30000}),downloadButton.click()]);
    const backup=JSON.parse(fs.readFileSync(await backupDownload.path(),'utf8'));
    assert.equal(backup.format,'evercraft-browser-backup');
    assert.equal(backup.accountRecovery.scope,'cached-account-decks');
    assert.equal(backup.data.decks[D].name,'Private account cloud fixture');
    assert(backup.accountRecovery.decks.find(x=>x.deckId===D).content.cards.some(x=>x.board==='side'));
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.evaluate(()=>{location.hash='#/decks';});
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor();
    // The existing commander setup and deck-scanner entry remain real
    // ordinary controls. The scratch save uses the scoped canonical outbox.
    await page.getByRole('button',{name:'New Deck',exact:true}).click();
    await page.getByText(/New decks are set to Public/).waitFor();
    await page.locator('[data-account-creation-private]').check();
    await page.getByRole('button',{name:/Build from scratch/}).click();
    await page.getByRole('heading',{name:'Build from scratch',exact:true}).waitFor();
    assert.equal(await page.locator('[data-account-creation-private]').isChecked(),true);
    await page.locator('#ndname').fill('Scratch account fixture');
    await page.locator('[data-cmdpick="gandalf-the-white"]').click();
    await page.locator('#ndgo').click();
    const scratch=await page.waitForFunction(async()=> {
      const row=(await fixture.lifecycle.listCached()).decks.find(x=>x.content?.name==='Scratch account fixture');
      return row&&location.hash==='#/list/'+row.deckId?row:null;
    });
    const scratchRow=await scratch.jsonValue();
    assert.equal(scratchRow.content.cards.length,1);
    assert.equal(scratchRow.content.cards[0].name,'Gandalf the White');
    assert.equal(scratchRow.content.cards[0].commander,true);
    assert.equal(scratchRow.state,'queued');
    await verifyCreation(scratchRow.deckId,'private');
    await page.locator('button[data-a="scan-deck"]').click();
    await page.getByRole('dialog',{name:'Scan a card'}).waitFor();
    assert.equal(await page.locator('#scan-deck-count').textContent(),'1 / 100 cards saved');
    await page.getByRole('button',{name:'Review deck',exact:true}).click();
    await page.getByRole('dialog',{name:'Scan a card'}).waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.evaluate(()=>{location.hash='#/decks';});
    await page.getByRole('heading',{name:'Scratch account fixture',exact:true}).waitFor();
    // Original scanner setup retains cancel and name-search paths.
    await page.getByRole('button',{name:'New Deck',exact:true}).click();
    await page.getByRole('button',{name:/Scan a deck/}).click();
    await page.getByRole('heading',{name:'Scan a deck',exact:true}).waitFor();
    assert.equal(await page.locator('[data-account-creation-private]').isChecked(),false);
    await page.getByRole('button',{name:'Scan commander',exact:true}).click();
    await page.getByRole('dialog',{name:'Scan a card'}).waitFor();
    await page.getByRole('button',{name:'Search by name instead',exact:true}).click();
    await page.locator('#ndq').fill('Gandalf');
    await page.locator('.scratch-builder').getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('heading',{name:'Scan a deck',exact:true}).waitFor({state:'detached'});
    // Actual Library creation, metadata and deletion paths use shared
    // sheets, not legacy guest writers. Inject quota before the first
    // create so a retry must reuse the same scoped handle.
    await page.getByRole('button',{name:'New Deck',exact:true}).click();
    await page.getByRole('heading',{name:'New account deck'}).waitFor();
    assert.equal(await page.locator('[data-account-creation-private]').isChecked(),false);
    await page.getByLabel('Deck name').fill('Account created fixture');
    await page.evaluate(()=>{
      window.fixturePut=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(row,...rest){
        if(this.name==='outbox'&&row?.pending?.intent?.kind==='save')throw new DOMException('Fixture quota','QuotaExceededError');
        return fixturePut.call(this,row,...rest);
      };
    });
    await page.getByRole('button',{name:'Create deck',exact:true}).click();
    assert.equal(await page.getByLabel('Deck name').inputValue(),'Account created fixture');
    assert.equal((await page.evaluate(()=>fixture.lifecycle.listCached())).decks.filter(row=>row.content?.name==='Account created fixture').length,0);
    await page.evaluate(()=>{IDBObjectStore.prototype.put=fixturePut;delete window.fixturePut;});
    await page.getByRole('button',{name:'Create deck',exact:true}).click();
    await page.getByRole('heading',{name:'Account created fixture',exact:true}).waitFor();
    const created=(await page.evaluate(()=>fixture.lifecycle.listCached())).decks.find(row=>row.content?.name==='Account created fixture');
    assert.equal(created.state,'queued');assert.equal(created.content.cards.length,0);
    await verifyCreation(created.deckId,'public');
    await page.getByRole('button',{name:'More for Account created fixture',exact:true}).click();
    await page.getByRole('button',{name:'Rename deck',exact:true}).click();
    await page.getByLabel('Deck name').fill('Account renamed fixture');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.getByRole('heading',{name:'Account renamed fixture',exact:true}).waitFor();
    assert.equal((await page.evaluate(id=>fixture.lifecycle.getCached(id),created.deckId)).content.name,'Account renamed fixture');
    await page.getByRole('button',{name:'More for Account renamed fixture',exact:true}).click();
    await page.getByRole('button',{name:'Pin to top',exact:true}).click();
    await page.getByRole('button',{name:'Pin',exact:true}).click();
    await page.locator('#dt-'+created.deckId+' .pin-tag').waitFor();
    assert.equal((await page.evaluate(id=>fixture.lifecycle.getCached(id),created.deckId)).content.details.native.pinned,true);
    await page.getByRole('button',{name:'More for Account renamed fixture',exact:true}).click();
    await page.getByRole('button',{name:'Delete deck',exact:true}).click();
    await page.getByRole('heading',{name:'Delete deck?'}).waitFor();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await page.getByRole('button',{name:'More for Account renamed fixture',exact:true}).click();
    await page.getByRole('button',{name:'Delete deck',exact:true}).click();
    await page.getByRole('heading',{name:'Delete deck?'}).waitFor();
    await page.getByRole('button',{name:'Delete deck',exact:true}).click();
    await page.getByRole('heading',{name:'Account renamed fixture',exact:true}).waitFor({state:'detached'});
    assert.equal((await page.evaluate(id=>fixture.lifecycle.getCached(id),created.deckId)).state,'delete-pending');
    // A confirmed tombstone yields verified history. Recover to a new UUID
    // and never claim the offline request has already restored cloud data.
    await page.getByRole('button',{name:'Deleted decks',exact:true}).click();
    await page.getByRole('button',{name:/^Deleted deck /}).click();
    await page.getByRole('button',{name:/^Deleted archived fixture /}).click();
    await page.getByRole('heading',{name:'Recover private copy?'}).waitFor();
    await page.getByRole('button',{name:'Recover copy',exact:true}).click();
    await page.getByText('Deck — Recovery requested · cloud copy pending',{exact:true}).waitFor();
    const recovered=(await page.evaluate(()=>fixture.lifecycle.listCached())).decks.filter(row=>row.state==='recovering');
    assert.equal(recovered.length,1);assert.notEqual(recovered[0].deckId,T);assert.notEqual(recovered[0].deckId,D);
    assert.equal((await page.evaluate(id=>fixture.lifecycle.getCached(id),T)).state,'deleted');
    // Read only the synthetic test record: immutable new recovery target,
    // exact owner/source/revision, and no payload taken from guest ec5.
    const stored=await page.evaluate(async ({A,id})=>{
      const {openAccountOutbox}=await import('/account-sync/outbox.mjs');
      const db=await openAccountOutbox(indexedDB);try{return await db.read(A,id);}finally{db.close();}
    },{A,id:recovered[0].deckId});
    assert.deepEqual(stored.pending.intent,{kind:'restore',sourceDeckId:T,restoreRevision:'c'.repeat(64)});
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // The actual Account settings route must not enumerate a device deck
    // on sign-in or navigate/refresh. Original bytes are never mutated.
    assert.equal(await page.evaluate(()=>fixtureGuestReads),0);
    await page.getByRole('link',{name:'Account settings',exact:true}).click();
    await page.getByRole('button',{name:'Review device decks',exact:true}).waitFor();
    const profile=page.locator('[data-account-profile-summary]');
    await profile.getByText('Verified account fixture',{exact:true}).waitFor();
    assert.equal(await profile.getByText('@verified_fixture',{exact:true}).count(),1);
    assert.equal(await profile.getByText('<b>literal fixture bio</b>',{exact:true}).count(),1);
    assert.equal(await profile.locator('small b').count(),0);
    assert.equal(await page.getByText('private-provider@example.invalid',{exact:true}).count(),0);
    assert.equal(await page.locator('a[href="#/profile/edit?from=settings-account"]').count(),0);
    await profile.getByRole('button',{name:'Edit profile',exact:true}).click();
    await profile.getByLabel('Biography',{exact:true}).fill('Offline profile fixture');
    await profile.getByRole('button',{name:'Save profile',exact:true}).click();
    await profile.getByText('Offline profile fixture',{exact:true}).waitFor();
    await profile.getByText(/waiting to sync/).waitFor();
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.bio,A),'<b>literal fixture bio</b>');
    await page.evaluate(()=>{fixtureProfiles.offline=false;window.dispatchEvent(new Event('online'));});
    await profile.getByText('Account profile checked.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.bio,A),'Offline profile fixture');
    // A terminal username collision must never apply the biography/privacy
    // partially or retry automatically. Preserve the actual IDB draft.
    await profile.getByRole('button',{name:'Edit profile',exact:true}).click();
    await profile.getByLabel('Username',{exact:true}).fill('taken_name');
    await profile.getByLabel('Biography',{exact:true}).fill('Retained after collision');
    await profile.getByRole('switch',{name:'Discoverable profile'}).check();
    await profile.getByRole('button',{name:'Save profile',exact:true}).click();
    await profile.getByText(/That username is taken. Correct it/).waitFor();
    assert.deepEqual(await page.evaluate(A=>fixtureProfiles.remote[A].profile,A),{name:'Verified account fixture',handle:'verified_fixture',bio:'Offline profile fixture',theme:'teal',discoverable:false,acceptsRequests:true});
    const rejected=await page.evaluate(async A=>{
      const {openAccountProfileStore}=await import('/account-sync/profile-sync.mjs'),db=await openAccountProfileStore(indexedDB);
      try{return await db.read(A);}finally{db.close();}
    },A);
    assert.equal(rejected.conflict.reason,'username_taken');assert.equal(rejected.pending.profile.bio,'Retained after collision');
    const sends=await page.evaluate(()=>fixtureProfiles.writes.length);
    await page.evaluate(async()=>{await fixture.lifecycle.profile.wake();await fixture.lifecycle.profile.wake();});
    assert.equal(await page.evaluate(()=>fixtureProfiles.writes.length),sends);
    await profile.getByRole('button',{name:'Correct username',exact:true}).click();
    assert.equal(await profile.getByLabel('Biography',{exact:true}).inputValue(),'Retained after collision');
    assert.equal(await profile.getByRole('switch',{name:'Discoverable profile'}).isChecked(),true);
    await profile.getByRole('button',{name:'Save profile',exact:true}).click();
    await profile.getByText('Choose a different username. Your other edits are retained.',{exact:true}).waitFor();
    await profile.getByLabel('Username',{exact:true}).fill('corrected_name');
    await profile.getByRole('button',{name:'Save profile',exact:true}).click();
    await profile.getByText('Account profile checked.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.handle,A),'corrected_name');
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.bio,A),'Retained after collision');
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.discoverable,A),true);
    assert.notEqual(await page.evaluate(()=>fixtureProfiles.writes.at(-1).id),rejected.pending.id);
    // Restore synthetic fixture for the later fresh-document and identity checks.
    await profile.getByRole('button',{name:'Edit profile',exact:true}).click();
    await profile.getByLabel('Username',{exact:true}).fill('verified_fixture');
    await profile.getByLabel('Biography',{exact:true}).fill('<b>literal fixture bio</b>');
    await profile.getByRole('switch',{name:'Discoverable profile'}).uncheck();
    await profile.getByRole('button',{name:'Save profile',exact:true}).click();
    await profile.getByText('Account profile checked.',{exact:true}).waitFor();

    // The existing Social privacy save must use the actual installed profile
    // lifecycle, not the unversioned Social writer retired at cutover. Exercise
    // real IndexedDB, receipt, readback, stale rejection and restoration.
    const socialProfileProof=await page.evaluate(async A=>{
      const {commitVerifiedSocialProfile}=await import('/installed-social/installed-ui/profile-account-avatar.mjs');
      const read=()=>{const v=fixtureProfiles.remote[A].profile;return {id:A,relationship:'self',display_name:v.name,handle:v.handle,bio:v.bio,theme:v.theme,discoverable:v.discoverable,accepts_requests:v.acceptsRequests};};
      let legacy=0;
      const api=async(_path,body)=>{if(body){legacy++;throw Error('retired legacy writer');}return {data:read()};};
      const save=(data,requests)=>commitVerifiedSocialProfile({api,data,settings:{operation:'profile',name:data.display_name,bio:data.bio,handle:data.handle,theme:data.theme,discoverable:data.discoverable,requests},live:()=>fixtureScope?.subject===A,accountWriter:fixture.writeSocialProfile});
      const start=read();await save(start,false);
      const confirmed=read().accepts_requests;
      let staleRejected=false;try{await save({...start,bio:'Stale projection',accepts_requests:false},true);}catch{staleRejected=true;}
      await save(read(),true);
      return {confirmed,restored:read().accepts_requests,staleRejected,legacy};
    },A);
    assert.deepEqual(socialProfileProof,{confirmed:false,restored:true,staleRejected:true,legacy:0});

    // Native ordinary profile editor uses the protected Social writer and
    // a separate owner-scoped device artwork row, not the guest ec5 blob.
    await page.evaluate(async A=>{
      const {observeAccountProfile}=await import('/installed-social/installed-ui/profile-account-avatar.mjs?v=profile-polish1-save-draft1-photo-editor2-privacy-rows1-syncwriter1-synconboarding1');
      const read=()=>{const v=fixtureProfiles.remote[A].profile;return {id:A,relationship:'self',display_name:v.name,handle:v.handle,bio:v.bio,theme:v.theme,discoverable:v.discoverable,accepts_requests:v.acceptsRequests};};
      window.EvercraftAccountSyncProfileWrite=fixture.writeSocialProfile;
      window.fixtureProfileObserver=observeAccountProfile({api:async(_path,body)=>{if(body)throw Error('legacy writer retired');return {data:read()};},snapshot:EvercraftAccount.snapshot});
      window.location.hash='#/profile';
    },A);
    await page.locator('main.owner-profile').getByText('Verified account fixture',{exact:true}).waitFor();
    await page.getByRole('link',{name:'Edit Profile',exact:true}).click();
    await page.locator('[data-evercraft-profile-account] input[role=switch]').first().waitFor();
    await page.locator('#pfbio').fill('Ordinary profile confirmed');
    await page.locator('#bannerup').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==','base64')});
    await page.locator('#pf-crop-controls').waitFor();
    await page.locator('#pf-crop-zoom').fill('1.5');
    await page.getByRole('button',{name:'Done',exact:true}).click();
    await page.getByRole('button',{name:'Save changes',exact:true}).click();
    await page.waitForFunction(()=>document.getElementById('profile-save-status')?.textContent==='Profile updated');
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.bio,A),'Ordinary profile confirmed');
    const mediaProof=await page.evaluate(async ({A,B})=>{
      const {createDeviceProfileMedia}=await import('/account-sync/profile-media.mjs');
      let subject=A;
      const media=createDeviceProfileMedia({indexedDB,currentScope:()=>({subject,generation:1})});
      const own=await media.read();subject=B;const other=await media.read();
      subject=A;let stale=false;try{await media.save({},{});}catch{stale=true;}
      media.close();return {own:own.banner?.startsWith('data:image/jpeg;base64,'),zoom:own.bannerCrop?.zoom,other,stale};
    },{A,B});
    assert.deepEqual(mediaProof,{own:true,zoom:1.5,other:{},stale:true});
    await page.evaluate(()=>{location.hash='#/profile';});
    await page.locator('.owner-profile .profile-banner img').waitFor();
    await page.getByRole('link',{name:'Edit Profile',exact:true}).click();
    await page.locator('[data-evercraft-profile-account] input[role=switch]').first().waitFor();
    await page.locator('#pfbio').fill('<b>literal fixture bio</b>');
    await page.getByRole('button',{name:'Save changes',exact:true}).click();
    await page.waitForFunction(()=>document.getElementById('profile-save-status')?.textContent==='Profile updated');
    await page.evaluate(()=>{location.hash='#/settings/account';window.fixtureProfileObserver?.();});
    await page.locator('[data-account-profile-summary]').waitFor();

    // Real first-time username modal after account sealing. The canonical
    // profile is missing a handle; a taken name must retain the protected
    // intent and allow correction without another legacy profile mutation.
    await page.evaluate(async A=>{
      const remote=fixtureProfiles.remote[A];
      remote.profile.handle=null;remote.revision=(fixtureProfiles.next++).toString(16).padStart(64,'0');
      await fixture.lifecycle.profile.wake();
      const {installUsernameSetup}=await import('/installed-social/installed-ui/username-setup.mjs');
      const read=()=>{const v=fixtureProfiles.remote[A].profile;return {id:A,relationship:'self',display_name:v.name,handle:v.handle,bio:v.bio,theme:v.theme,discoverable:v.discoverable,accepts_requests:v.acceptsRequests};};
      const snapshot=()=>({state:'signed-in',generation:fixtureScope.generation,name:'Fixture',handle:read().handle,needsUsername:!read().handle});
      window.fixtureUsernameLegacyWrites=0;
      const api=async(_path,body)=>{if(body){fixtureUsernameLegacyWrites++;throw Error('legacy profile writer retired');}return {data:read()};};
      installUsernameSetup({api,snapshot,refresh:async()=>snapshot(),accountWriter:()=>fixture.writeSocialProfile});
    },A);
    const onboarding=page.locator('dialog.username-setup[open]');
    await onboarding.getByRole('heading',{name:'Choose your username'}).waitFor();
    await onboarding.getByRole('textbox',{name:'Username'}).fill('taken_name');
    await onboarding.getByRole('checkbox',{name:/Private profile/}).check();
    await onboarding.getByRole('button',{name:'Create profile'}).click();
    await onboarding.getByText('That username is taken. Try another one.').waitFor();
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.handle,A),null);
    await onboarding.getByRole('textbox',{name:'Username'}).fill('verified_fixture');
    await onboarding.getByRole('button',{name:'Create profile'}).click();
    await onboarding.waitFor({state:'detached'});
    assert.equal(await page.evaluate(A=>fixtureProfiles.remote[A].profile.handle,A),'verified_fixture');
    assert.equal(await page.evaluate(()=>fixtureUsernameLegacyWrites),0);

    // Existing independently verified account action controls remain usable.
    // Cancel the deletion confirmation; never issue a deletion request.
    await page.getByRole('button',{name:/Request account deletion/}).click();
    await page.getByRole('checkbox',{name:/I want to request deletion/}).check();
    assert.equal(await page.getByRole('button',{name:'Submit deletion request'}).isEnabled(),true);
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.equal(await page.evaluate(()=>fixtureAlerts.deletions),0);
    await page.evaluate(()=>location.hash='#/settings');
    await page.getByRole('link',{name:/Notification preferences/}).click();
    const alerts=page.locator('#installed-account-settings[data-settings-mode="notifications"]');
    await alerts.getByRole('switch',{name:'Friend request alerts'}).uncheck();
    await alerts.getByRole('button',{name:'Save notification preferences'}).click();
    await page.waitForFunction(()=>fixtureAlerts.writes===1&&fixtureAlerts.friendRequests===false);
    assert.equal(await page.evaluate(()=>fixtureAlerts.directMessages),true);
    await page.evaluate(()=>location.hash='#/settings/account');
    await page.getByRole('button',{name:'Review device decks',exact:true}).waitFor();

    assert.equal(await page.getByText('Private device migration fixture',{exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>fixtureGuestReads),0);
    // Verify the actual existing account Deck Preferences controls, not the
    // guest data-pref path. Preserve the undisplayed target and storage bytes.
    await page.getByRole('link',{name:/Deck analysis & recommendations/}).click();
    const prefSwitch=page.getByRole('switch',{name:'Exclude infinite combos'});
    const budget=page.locator('[data-account-pref="budget"][value="20"]');
    await prefSwitch.waitFor();await page.waitForFunction(()=>!document.querySelector('[data-account-pref="noInfinite"]')?.disabled);
    assert.equal(await prefSwitch.isChecked(),false);assert.equal(await budget.isChecked(),true);
    assert.equal(await page.locator('[data-pref]').count(),0);
    // Real quota failure must not display or commit a changed value.
    await page.evaluate(()=>{
      window.fixturePut=IDBObjectStore.prototype.put;window.fixturePreferenceQuotaAttempts=0;
      IDBObjectStore.prototype.put=function(row,...rest){
        if(this.name==='preferences'&&row?.pending){window.fixturePreferenceQuotaAttempts++;throw new DOMException('Fixture quota','QuotaExceededError');}
        return fixturePut.call(this,row,...rest);
      };
    });
    // This click intentionally reverts on quota. Playwright check() asserts
    // the final state is checked, racing the required rollback in WebKit.
    // Click the actual control and prove the attempted IDB write, error,
    // restored control and unchanged durable row instead.
    await prefSwitch.click();
    await page.getByText('Couldn’t save this preference. Review the current settings and try again.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>fixturePreferenceQuotaAttempts),1);
    assert.equal(await prefSwitch.isChecked(),false);
    assert.deepEqual((await page.evaluate(()=>fixture.lifecycle.preferences.readCached())).preferences,{target:3,noInfinite:false,budget:20});
    await page.evaluate(()=>{IDBObjectStore.prototype.put=fixturePut;delete window.fixturePut;});
    await page.locator('.ec-switch-row').filter({has:prefSwitch}).locator('b').click();
    await page.getByText('Saved on this device; waiting to sync.',{exact:true}).waitFor();
    await page.locator('[data-account-pref="budget"][value="50"]').check();
    await page.waitForFunction(()=>document.querySelector('[data-account-pref="budget"][value="50"]')?.checked&&document.querySelector('[data-account-pref-status]')?.textContent==='Saved on this device; waiting to sync.');
    assert.deepEqual((await page.evaluate(()=>fixture.lifecycle.preferences.readCached())).preferences,{target:3,noInfinite:true,budget:50});
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Other device changes the cloud revision. Conflict must display the
    // two values, allow cancellation, and require a deliberate choice.
    await page.evaluate(async()=>{
      fixturePrefs.remote={revision:'e'.repeat(64),preferences:{target:5,noInfinite:false,budget:5}};fixturePrefs.offline=false;
      await fixture.lifecycle.preferences.wake();await fixture.lifecycle.preferences.wake();
    });
    const reviewPrefs=page.getByRole('button',{name:'Review preference changes'});
    await reviewPrefs.click();
    await page.getByText('Exclude infinite combos: Yes · Upgrade budget: $50 · Saved target: 3',{exact:true}).waitFor();
    await page.getByText('Exclude infinite combos: No · Upgrade budget: $5 · Saved target: 5',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.equal((await page.evaluate(()=>fixture.lifecycle.preferences.readCached())).state,'conflict');
    await reviewPrefs.click();
    await page.getByRole('button',{name:'Keep device settings',exact:true}).click();
    await page.getByText('Cloud preferences checked.',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>fixturePrefs.remote.preferences),{target:3,noInfinite:true,budget:50});
    fixtureArgs.prefInitial=await page.evaluate(()=>fixturePrefs.remote);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Reopening from the same Settings navigation shows the verified value.
    await page.getByRole('link',{name:'Account settings',exact:true}).click();
    await page.getByRole('link',{name:/Deck analysis & recommendations/}).click();
    await prefSwitch.waitFor();assert.equal(await prefSwitch.isChecked(),true);
    assert.equal(await page.locator('[data-account-pref="budget"][value="50"]').isChecked(),true);
    await page.getByRole('link',{name:'Account settings',exact:true}).click();
    const reviewDevice=async()=>{
      await page.getByRole('button',{name:'Review device decks',exact:true}).click();
      const box=page.getByRole('checkbox',{name:'Private device migration fixture',exact:true});
      await box.waitFor();assert.equal(await box.isChecked(),false);
      assert.equal(await page.getByRole('button',{name:'Review selected decks',exact:true}).isDisabled(),true);
      await box.check();
      await page.getByRole('button',{name:'Review selected decks',exact:true}).click();
      await page.getByRole('button',{name:'Copy privately',exact:true}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Copy privately',exact:true}).isDisabled(),true);
    };
    await reviewDevice();
    assert.equal((await page.evaluate(()=>fixture.lifecycle.listCached())).decks.filter(row=>row.content?.name==='Private device migration fixture').length,0);
    await page.evaluate(()=>fixture.mount.refresh());
    assert.equal(await page.getByRole('button',{name:'Copy privately',exact:true}).isDisabled(),true);
    await page.getByRole('link',{name:'Library',exact:true}).click();
    await page.getByRole('link',{name:'Account settings',exact:true}).click();
    await page.getByRole('button',{name:'Review device decks',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Copy privately',exact:true}).count(),0);
    await reviewDevice();
    const consent=page.getByRole('checkbox',{name:'These decks belong to me. Copy them privately to this signed-in account.',exact:true});
    await consent.check();
    await page.getByRole('button',{name:'Copy privately',exact:true}).click();
    await page.getByText('Private device migration fixture — Saved on this device; waiting to sync',{exact:true}).waitFor();
    await page.getByText('Your original device decks have not changed.',{exact:true}).waitFor();
    const copied=(await page.evaluate(()=>fixture.lifecycle.listCached())).decks.filter(row=>row.content?.name==='Private device migration fixture');
    assert.equal(copied.length,1);assert.equal(copied[0].state,'queued');
    assert.equal(copied[0].content.cards[0].printing_id,printId(11));assert.equal(copied[0].content.cards[0].finish,'foil');
    assert.equal(copied[0].content.cards[0].qty,2);assert.deepEqual(copied[0].content.details.native.notes,[{text:'private device note'}]);
    assert.equal(copied[0].content.details.native.pinned,true);assert.deepEqual(copied[0].content.prefs.protected,['Sol Ring']);
    await page.getByRole('button',{name:'Done',exact:true}).click();
    await reviewDevice();await consent.check();await page.getByRole('button',{name:'Copy privately',exact:true}).click();
    await page.getByText('Private device migration fixture — Already queued for sync',{exact:true}).waitFor();
    assert.equal((await page.evaluate(()=>fixture.lifecycle.listCached())).decks.filter(row=>row.content?.name==='Private device migration fixture').length,1);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.getByRole('link',{name:'Library',exact:true}).click();
    await page.getByRole('heading',{name:'Private device migration fixture',exact:true}).waitFor();
    // Genuine local conflict review in the classic library. The fixture
    // advances the verified cloud revision after two offline edits.
    await page.evaluate(async C=>{
      fixtureConflict.visible=true;await fixture.lifecycle.wake();
      if(!(await fixture.lifecycle.getCached(C)).content)await fixture.lifecycle.wake();
      const base=await fixture.lifecycle.getCached(C);
      await fixture.lifecycle.save(C,base.revision,{...base.content,name:'Earlier local conflict fixture'},{expectedContent:base.content});
      const current=await fixture.lifecycle.getCached(C);
      await fixture.lifecycle.save(C,current.revision,{...current.content,name:'Latest local conflict fixture'},{expectedContent:current.content});
      await fixture.lifecycle.wake();
      fixtureConflict.name='Newer cloud conflict fixture';fixtureConflict.revision='d'.repeat(64);fixtureConflict.conflicting=true;
      await fixture.lifecycle.wake();await fixture.lifecycle.wake();await fixture.mount.refresh();
    },C);
    const reviewConflict=page.getByRole('button',{name:'Review changes for Latest local conflict fixture',exact:true});
    await reviewConflict.waitFor();await reviewConflict.click();
    await page.getByText('Cloud copy: Newer cloud conflict fixture · 0 cards',{exact:true}).waitFor();
    await page.getByText('Earlier local edit: Earlier local conflict fixture · 0 cards',{exact:true}).waitFor();
    await page.getByText('Latest local edit: Latest local conflict fixture · 0 cards',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.equal((await page.evaluate(C=>fixture.lifecycle.getCached(C),C)).state,'conflict');
    await reviewConflict.click();await page.getByRole('button',{name:'Keep private copies',exact:true}).waitFor();
    await page.evaluate(()=>{
      window.fixturePut=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(row,...rest){
        if(this.name==='outbox'&&row?.pending?.intent?.snapshot?.name==='Latest local conflict fixture')throw new DOMException('Fixture quota','QuotaExceededError');
        return fixturePut.call(this,row,...rest);
      };
    });
    await page.getByRole('button',{name:'Keep private copies',exact:true}).click();
    await page.getByText('Couldn’t save to this device. Try again.',{exact:true}).waitFor();
    const notCopied=await page.evaluate(C=>fixture.lifecycle.listCached().then(x=>x.decks.filter(r=>r.deckId!==C&&r.content?.name.includes('local conflict fixture')).length),C);
    assert.equal(notCopied,0);assert.equal((await page.evaluate(C=>fixture.lifecycle.getCached(C),C)).state,'conflict');
    await page.evaluate(()=>{IDBObjectStore.prototype.put=fixturePut;delete window.fixturePut;});
    await page.getByRole('button',{name:'Keep private copies',exact:true}).click();
    await page.getByRole('heading',{name:'Newer cloud conflict fixture',exact:true}).waitFor();
    const resolved=await page.evaluate(C=>fixture.lifecycle.listCached().then(x=>({source:x.decks.find(r=>r.deckId===C),
      local:x.decks.filter(r=>r.deckId!==C&&r.content?.name.includes('local conflict fixture'))})),C);
    assert.equal(resolved.source.content.name,'Newer cloud conflict fixture');
    assert.equal(resolved.source.revision,'d'.repeat(64));
    assert.deepEqual(resolved.local.map(x=>x.content.name).sort(),['Earlier local conflict fixture','Latest local conflict fixture']);
    assert(resolved.local.every(x=>x.state==='queued'&&x.revision===null));
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Native importer uses the existing reviewed list and exact printing
    // pipeline, creates a scoped UUID deck and never writes the guest library.
    await page.getByRole('button',{name:'New Deck',exact:true}).click();
    await page.getByRole('button',{name:'Import decklist',exact:true}).click();
    assert.equal(await page.locator('[data-account-creation-private]').isChecked(),false);
    await page.locator('#ptext').fill('1 Gandalf the White (TST) 1 [foil] (Commander)\n1 Sol Ring (TST) 2 [foil]');
    await page.getByRole('button',{name:'Check decklist',exact:true}).click();
    await page.getByRole('button',{name:'Import as draft',exact:true}).waitFor();
    await page.getByRole('button',{name:'Import as draft',exact:true}).click();
    await page.waitForFunction(()=>location.hash.startsWith('#/list/')&&document.querySelector('#listmain .decklist-title-text')?.textContent?.includes('(imported)'));
    const imported=(await page.evaluate(()=>fixture.lifecycle.listCached())).decks.find(row=>row.content?.name==='Gandalf the White (imported)');
    assert(imported&&imported.state==='queued');
    await verifyCreation(imported.deckId,'public');
    assert.deepEqual(imported.content.cards.map(x=>[x.name,x.printing_id,x.finish,x.commander]).sort(),
      [['Gandalf the White',printId(10),'foil',true],['Sol Ring',printId(11),'foil',false]].sort());
    assert.equal(imported.content.details.native.commanderBracketTarget,null);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.locator('#capin').getByRole('link',{name:'Back to Decks',exact:true}).click();
    await page.locator('main.decks-screen').waitFor();
    await page.getByRole('button',{name:'More for Gandalf the White (imported)',exact:true}).click();
    await page.getByRole('button',{name:'Delete deck',exact:true}).click();
    await page.getByRole('heading',{name:'Delete deck?'}).waitFor();
    await page.getByRole('button',{name:'Delete deck',exact:true}).click();
    await page.getByRole('heading',{name:'Gandalf the White (imported)',exact:true}).waitFor({state:'detached'});
    // The real engine runs on a legal fixture deck; the account save must
    // produce a durable current run even while the broker stays offline.
    await page.getByRole('button',{name:'New Deck',exact:true}).click();
    await page.getByRole('button',{name:'Import decklist',exact:true}).click();
    await page.locator('#ptext').fill('1 Gandalf the White (TST) 1 [foil] (Commander)\n99 Plains (TST) 4 [foil]');
    await page.getByRole('button',{name:'Check decklist',exact:true}).click();
    await page.getByRole('button',{name:'Import deck',exact:true}).click();
    await page.waitForFunction(()=>location.hash.startsWith('#/list/')&&document.querySelector('#listmain .decklist-title-text')?.textContent?.includes('(imported)'));
    const analysisDeck=await page.evaluate(()=>fixture.lifecycle.getCached(location.hash.split('/').at(-1)));
    assert.equal(analysisDeck.content.cards.reduce((n,c)=>n+c.qty,0),100);
    await page.locator('#capin').getByRole('link',{name:'Analysis',exact:true}).click();
    await page.getByRole('button',{name:'Analyze deck',exact:true}).click();
    // Playwright's async waitForFunction predicate can resolve the outer
    // promise before the IDB transaction. Wait for the actual current result,
    // then independently assert the durable cached run and exact evidence.
    await page.locator('#analysis-rerun').waitFor({timeout:60000});
    const credited=await page.evaluate(id=>fixture.lifecycle.getCached(id),analysisDeck.deckId);
    const currentRun=credited.content.details.native.runs.at(-1);
    assert(currentRun?.manual===true&&currentRun.score>=0&&currentRun.engine?.scoreEvidence?.version==='plan-3.0.0');
    assert.equal(credited.content.cards.find(c=>c.name==='Plains').qty,99);
    await page.locator('#capin').getByRole('link',{name:'Back to Decks',exact:true}).click();
    await page.locator('main.decks-screen').waitFor();
    await page.evaluate(id=>location.hash='#/analysis/'+id,analysisDeck.deckId);
    await page.locator('#analysis-rerun').waitFor();
    assert.deepEqual((await page.evaluate(id=>fixture.lifecycle.getCached(id),analysisDeck.deckId)).content,credited.content);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Use the already queued imported fixture. A pending offline save must
    // not invalidate the later clean-cloud ownership coverage fixture.
    await page.locator('#capin').getByRole('link',{name:'Deck',exact:true}).click();
    await page.locator('#listmain').waitFor();
    assert.equal(await page.getByRole('link',{name:'Playtest',exact:true}).count(),0);
    await page.locator('#capin').getByRole('link',{name:'Analysis',exact:true}).click();
    await page.locator('main.analysis-screen').getByRole('link',{name:'Playtest',exact:true}).click();
    await page.locator('main.pt-workspace').waitFor();
    await page.locator('[data-a="ptdraw7"]').click();
    await page.locator('[data-a="ptkeep"]').waitFor();
    await page.locator('[data-playtest-detail="lab"] summary').click();
    await page.locator('#ptnote').fill('Account playtest fixture note');
    await page.locator('[data-a="ptsave"]').click();
    await page.getByText('Account playtest fixture note',{exact:true}).waitFor();
    const playtestSaved=await page.evaluate(id=>fixture.lifecycle.getCached(id),analysisDeck.deckId);
    assert.equal(playtestSaved.state,'queued');
    assert(playtestSaved.content.details.native.ptnotes.some(note=>note.text==='Account playtest fixture note'));
    assert.deepEqual(playtestSaved.content.cards,credited.content.cards);
    assert.deepEqual(playtestSaved.content.details.native.runs,credited.content.details.native.runs);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.locator('#capin').getByRole('link',{name:'Deck',exact:true}).click();
    await page.locator('#listmain').waitFor();
    await page.locator('#capin').getByRole('link',{name:'Back to Decks',exact:true}).click();
    await page.locator('main.decks-screen').waitFor();
    await page.getByRole('button',{name:'More for Gandalf the White (imported)',exact:true}).click();
    await page.getByRole('button',{name:'Delete deck',exact:true}).click();
    await page.getByRole('heading',{name:'Delete deck?'}).waitFor();
    await page.getByRole('button',{name:'Delete deck',exact:true}).click();
    await page.getByRole('heading',{name:'Gandalf the White (imported)',exact:true}).waitFor({state:'detached'});
    // Library browsing stays within the sealed private projection. Wait for
    // the completed durable delete and the actual filtered result, not for a
    // link that already exists in the unfiltered library.
    assert.equal((await page.evaluate(id=>fixture.lifecycle.getCached(id),analysisDeck.deckId)).state,'delete-pending');
    await page.locator('#dq').fill('Private account cloud fixture');
    await page.waitForFunction(()=>document.querySelector('#dq')?.value==='Private account cloud fixture'&&
      document.querySelector('#library-results-count')?.textContent==='1 deck'&&
      document.querySelectorAll('#dlist a.dt-hit').length===1&&
      document.querySelector('#dlist a.dt-hit')?.getAttribute('aria-label')==='Open Private account cloud fixture');
    assert.deepEqual(await page.locator('#dlist a.dt-hit').evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-label'))),
      ['Open Private account cloud fixture']);
    // An account publish can occur between two physical taps/keystrokes.
    // Keep the actual search control, focus and previous match alive through
    // the publish, rather than relying on a detached WebKit input.
    const stableSearch=await page.evaluate(async()=>{
      const field=document.querySelector('#dq');field.focus();
      await fixture.mount.refresh();
      return {connected:field.isConnected,same:field===document.querySelector('#dq'),focused:document.activeElement===field,value:field.value};
    });
    assert.deepEqual(stableSearch,{connected:true,same:true,focused:true,value:'Private account cloud fixture'});
    await page.locator('#dq').fill('No matching fixture 8c131');
    await page.waitForFunction(()=>document.querySelector('#dq')?.value==='No matching fixture 8c131'&&
      document.querySelector('#library-results-count')?.textContent==='0 decks'&&
      document.querySelectorAll('#dlist a.dt-hit').length===0);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.locator('#dq').fill('');
    await page.locator('#dsort').selectOption('name');
    await page.getByRole('button',{name:'List view',exact:true}).click();
    assert.equal(await page.locator('main.decks-screen').getAttribute('data-library-layout'),'list');
    await page.locator('#capin').getByRole('link',{name:'Home',exact:true}).click();
    await page.locator('main.home-page').waitFor();
    await page.locator('#capin').getByRole('link',{name:'Forge',exact:true}).click();
    await page.waitForFunction(()=>location.hash==='#/tools');
    const forgeDeck=page.locator('main.forge-analysis-hub [data-forge-analysis-deck][href="#/analysis/'+D+'"]');
    await forgeDeck.waitFor();assert.equal(await forgeDeck.getAttribute('aria-disabled'),null);
    await forgeDeck.click();await page.waitForFunction(D=>location.hash==='#/analysis/'+D&&document.querySelector('main.analysis-screen'),D);
    await page.locator('.bar').getByRole('link',{name:'Forge',exact:true}).click();
    await page.locator('main.forge-analysis-hub').waitFor();
    await page.locator('#capin').getByRole('link',{name:'Cards',exact:true}).click();
    await page.waitForFunction(()=>location.hash==='#/cards');
    await page.locator('#capin').getByRole('link',{name:'Decks',exact:true}).click();
    await page.locator('main.decks-screen').waitFor();
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Account deep links now render the real overview, analysis and upgrades
    // within the same scoped editor; unsupported writers stay isolated.
    await page.evaluate(D=>location.hash='#/analysis/'+D,D);
    await page.waitForFunction(D=>location.hash==='#/analysis/'+D&&document.querySelector('[data-account-library-message]'),D);
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click();
    await page.waitForFunction(D=>location.hash==='#/synergy/'+D,D);
    await page.locator('#capin').getByRole('link',{name:'Deck',exact:true}).click();
    await page.locator('#listmain').waitFor();
    assert.equal(await page.locator('#capin').getByRole('link',{name:'Overview',exact:true}).count(),0);
    await page.evaluate(D=>location.hash='#/deck/'+D,D);
    await page.locator('#listmain').waitFor({timeout:30000});
    await page.locator('#listmain .decklist-title-text').waitFor();
    assert.equal(await page.locator('#listmain .decklist-title-text').textContent(),'Private account cloud fixture');
    assert.equal(await page.locator('#subtotal').textContent(),'3');
    // Only exact current-document ownership controls can cross the existing
    // account editor capture guard. Registration itself performs no private
    // inventory read or mutation; these synthetic controls only count events.
    await page.evaluate(()=>{
      const main=document.querySelector('#listmain'),host=document.createElement('div');
      host.dataset.accountOwnershipHost='';
      const details=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent='Fixture collection ownership';summary.dataset.accountOwnershipControl='disclosure';
      details.append(summary);
      const control=document.createElement('select');control.dataset.accountOwnershipControl='filter';control.setAttribute('aria-label','Fixture ownership filter');
      for(const text of ['All','Missing']){const option=document.createElement('option');option.textContent=text;control.append(option);}
      const refresh=document.createElement('button');refresh.type='button';refresh.dataset.accountOwnershipControl='refresh';refresh.textContent='Fixture refresh ownership';
      const impostor=document.createElement('button');impostor.type='button';impostor.dataset.accountOwnershipControl='refresh';impostor.textContent='Unregistered refresh ownership';
      details.append(control,refresh,impostor);host.append(details);main.prepend(host);
      window.fixtureOwnership={host,details,summary,control,refresh,impostor,changes:0,updates:0};
      control.addEventListener('change',()=>fixtureOwnership.changes++);
      refresh.addEventListener('click',()=>fixtureOwnership.updates++);
      impostor.addEventListener('click',()=>{throw Error('Unregistered ownership control fired');});
    });
    const disclosure=page.getByText('Fixture collection ownership',{exact:true});
    await disclosure.scrollIntoViewIfNeeded();
    let position=await disclosure.boundingBox();
    await page.mouse.click(position.x+position.width/2,position.y+position.height/2);
    assert.equal(await page.evaluate(()=>fixtureOwnership.details.open),false);
    assert.equal(await page.evaluate(D=>{
      const x=fixtureOwnership,controls=[x.summary,x.control,x.refresh];
      if(fixture.mount.registerOwnershipControls({deckId:D,host:x.host,controls:[...controls,x.impostor]}))return false;
      const revoke=fixture.mount.registerOwnershipControls({deckId:D,host:x.host,controls});
      window.fixtureOwnershipRevoke=revoke;
      return typeof revoke==='function';
    },D),true);
    await disclosure.click();
    await page.getByRole('combobox',{name:'Fixture ownership filter'}).selectOption({label:'Missing'});
    await page.getByRole('button',{name:'Fixture refresh ownership',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>({open:fixtureOwnership.details.open,changes:fixtureOwnership.changes,updates:fixtureOwnership.updates})),{open:true,changes:1,updates:1});
    assert.equal(await page.getByRole('button',{name:'Unregistered refresh ownership',exact:true}).isDisabled(),true);
    const coverage=await page.evaluate(async D=>{
      const read=await fixture.mount.readCanonicalDeck(D);
      if(!read)throw Error('Clean visible classic deck coverage unavailable');
      window.fixtureCoverage=read;
      return {current:fixture.mount.isCurrentDeckRevision(D,read.revision,read.documentToken),
        cards:read.cards,deck:read.deck};
    },D);
    assert.equal(coverage.current,true);assert.equal(coverage.deck.id,D);assert.equal(coverage.cards.length,4);
    assert(!Object.hasOwn(coverage.cards[0],'tags'));
    // Cause actual IDB transaction failure for the save (not a fake success).
    await page.evaluate(()=>{
      window.fixturePut=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(row,...rest){
        if(this.name==='outbox'&&row?.pending?.intent?.kind==='save')throw new DOMException('Fixture quota','QuotaExceededError');
        return fixturePut.call(this,row,...rest);
      };
    });
    await page.getByRole('button',{name:'Card actions for Sol Ring',exact:true}).click();
    await page.getByRole('button',{name:'Remove from deck',exact:true}).click();
    await page.getByText('Couldn’t save to this device. Your draft is still here. Try Save again.',{exact:true}).waitFor();
    await page.waitForFunction(()=>document.getElementById('ubn')?.textContent==='1 unsaved change');
    assert.equal(await page.locator('#subtotal').textContent(),'2');
    assert.equal(await page.evaluate(D=>fixture.mount.isCurrentDeckRevision(D,fixtureCoverage.revision,fixtureCoverage.documentToken),D),false);
    assert.equal(await page.evaluate(D=>fixture.mount.readCanonicalDeck(D),D),null);
    assert.equal(await page.evaluate(D=>{
      const x=fixtureOwnership;
      return (!x.host.isConnected||x.host.hidden)&&fixture.mount.registerOwnershipControls({deckId:D,host:x.host,controls:[x.summary]})===null;
    },D),true);
    // A back/direct navigation cannot silently discard the unsaved draft.
    await page.evaluate(()=>location.hash='#/decks');
    await page.waitForFunction(()=>location.hash.startsWith('#/list/')&&document.querySelector('[data-account-library-message]')?.textContent.includes('Save or undo'));
    assert.equal(await page.locator('#subtotal').textContent(),'2');
    assert.equal(await page.locator('#ubn').textContent(),'1 unsaved change');
    assert.equal(await page.locator('#subtotal').textContent(),'2');
    const before=await page.evaluate(D=>fixture.lifecycle.getCached(D),D);
    assert.equal(before.content.cards.filter(x=>x.board==='main').length,3);
    await page.evaluate(()=>{IDBObjectStore.prototype.put=fixturePut;delete window.fixturePut;});
    // Retry succeeds LOCALLY while the synthetic broker is offline. The
    // editor reloads from a durable scoped snapshot rather than guest ec5.
    await page.locator('#ubsave').click();
    await page.locator('#listmain').waitFor({timeout:30000});
    await page.waitForFunction(()=>document.querySelector('[data-account-library-message]')?.textContent.includes('Saved on this device')&&document.getElementById('ubsave')?.disabled);
    const saved=await page.evaluate(D=>fixture.lifecycle.getCached(D),D);
    assert.equal(saved.state,'queued');
    assert.deepEqual(saved.content.cards.filter(x=>x.board==='main').map(x=>x.name).sort(),['Gandalf the White','Mana Vault']);
    assert.equal(saved.content.cards.find(x=>x.name==='Gandalf the White').finish,'foil');
    assert.deepEqual(saved.content.cards.find(x=>x.board==='side'),card('Arcane Signet',3,'side'));
    assert.deepEqual(saved.content.details.native.notes,[{text:'private native note'}]);
    assert.deepEqual(saved.content.details.native.runs,[{score:60}]);
    assert.deepEqual(saved.content.details.native.tests,[{history:'inactive'}]);
    assert.equal(saved.content.notes,'private hosted note');
    assert.deepEqual(saved.content.organization,{folder:'fixture'});
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.locator('#ubundo').click();
    try{
      await page.waitForFunction(()=>document.querySelector('#subtotal')?.textContent==='3'&&document.getElementById('ub')?.hidden);
    }catch(error){
      // Synthetic fixture only: report whether the write or visible editor
      // failed to settle, without dumping deck contents or credentials.
      const diagnostic=await page.evaluate(async D=>{
        const row=await fixture.lifecycle.getCached(D),bar=document.getElementById('ub');
        return {route:location.hash.split('/')[1],subtotal:document.querySelector('#subtotal')?.textContent,
          barHidden:bar?.hidden,undoDisabled:document.getElementById('ubundo')?.disabled,
          status:document.querySelector('[data-account-library-message]')?.textContent,
          cachedState:row.state,mainCount:row.content?.cards.filter(x=>x.board==='main').length};
      },D);
      console.error('Account Undo settle diagnostic:',JSON.stringify(diagnostic));
      throw error;
    }
    const undone=await page.evaluate(D=>fixture.lifecycle.getCached(D),D);
    assert.deepEqual(undone.content,before.content);
    // Actual native inline rename and protection use the same account-only
    // durable CAS, and Undo restores all canonical fields (including boards).
    await page.locator('#listmain .decklist-title-text').click();
    await page.locator('#listmain .decklist-title-text[contenteditable]').fill('Scoped inline rename fixture');
    await page.locator('.decklist-rename-icon').click();
    // Wait for the freshly reopened canonical editor, not the typed
    // contenteditable draft (which already has the new text before Save).
    await page.waitForFunction(()=>document.querySelector('#listmain .decklist-title-text[data-a="rename-inline"]')?.textContent==='Scoped inline rename fixture'&&document.getElementById('ubsave')?.disabled&&!document.getElementById('ubundo')?.disabled&&!document.getElementById('ub')?.hidden);
    assert.equal((await page.evaluate(D=>fixture.lifecycle.getCached(D),D)).content.name,'Scoped inline rename fixture');
    await page.locator('#ubundo').click();
    await page.waitForFunction(()=>document.querySelector('#listmain .decklist-title-text')?.textContent==='Private account cloud fixture'&&document.getElementById('ub')?.hidden);
    assert.deepEqual((await page.evaluate(D=>fixture.lifecycle.getCached(D),D)).content,before.content);
    await page.getByRole('button',{name:'Card actions for Mana Vault',exact:true}).click();
    await page.getByRole('button',{name:'Protect card',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#listmain')&&document.getElementById('ubsave')?.disabled&&!document.getElementById('ubundo')?.disabled&&!document.getElementById('ub')?.hidden);
    assert((await page.evaluate(D=>fixture.lifecycle.getCached(D),D)).content.prefs.protected?.includes('Mana Vault'));
    await page.locator('#ubundo').click();
    await page.waitForFunction(()=>document.querySelector('#listmain')&&document.getElementById('ub')?.hidden);
    assert.deepEqual((await page.evaluate(D=>fixture.lifecycle.getCached(D),D)).content,before.content);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // No manual Save click on a normal successful edit.
    await page.getByRole('button',{name:'Card actions for Sol Ring',exact:true}).click();
    await page.getByRole('button',{name:'Remove from deck',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#subtotal')?.textContent==='2'&&document.getElementById('ubsave')?.disabled&&document.querySelector('[data-account-library-message]')?.textContent.includes('Saved on this device'));
    // Advance the canonical writer while the mounted editor has its older handle.
    await page.evaluate(async D=>{
      const row=await fixture.lifecycle.getCached(D);
      await fixture.lifecycle.save(D,row.revision,{...row.content,name:'Newer local account copy'},{expectedContent:row.content});
    },D);
    await page.getByRole('button',{name:'Card actions for Mana Vault',exact:true}).click();
    await page.getByRole('button',{name:'Remove from deck',exact:true}).click();
    await page.getByText('Deck changed elsewhere. Your draft is still here. Undo changes and reopen to review the latest copy.',{exact:true}).waitFor();
    assert.equal(await page.locator('#ubn').textContent(),'1 unsaved change');
    assert.equal(await page.locator('#subtotal').textContent(),'1');
    assert.equal((await page.evaluate(D=>fixture.lifecycle.getCached(D),D)).content.name,'Newer local account copy');
    // Identity change synchronously withdraws the old DOM and storage writer.
    await page.evaluate(B=>{
      window.fixtureScope={subject:B,generation:2};
      window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:2}}));
    },B);
    await page.getByText('Account changed. Reopen EverCraft to continue.',{exact:true}).waitFor();
    assert.equal(await page.getByText('Private account cloud fixture',{exact:true}).count(),0);
    assert.equal(await page.getByText('Other account cloud fixture',{exact:true}).count(),0);
    assert.equal(await page.locator('#listmain,.deck-card-actions,#dock #capin a').count(),0);
    assert.equal(await page.evaluate(()=>fixtureSocialWithdraw),1);
    assert.equal(await page.locator('#staging-friends').count(),1);
    assert.equal(await page.locator('#staging-friends button').count(),0);
    assert.equal(await page.evaluate(()=>window.__ec.persistSafe()),false);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    // Neither reopening a route nor a late reconciliation reintroduces A/B.
    await page.evaluate(async()=>{location.hash='#/decks';await fixture.lifecycle.wake();assertNoLeak();function assertNoLeak(){if(!fixture.mount.retired())throw Error('document not retired');}});
    assert.equal(await page.locator('.library-cover').count(),0);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.evaluate(()=>fixture.close());
    // New document, actual settings route. A reviewed consent Must be
    // withdrawn on identity replacement even before a confirmation click.
    await finishDocument('settings')
    await page.reload();
    phase='settings'
    try{await page.waitForFunction(()=>!!window.EvercraftAccountSyncPorts&&!!window.__ec?.persistSafe&&!!document.querySelector('main.decks-screen'),null,{timeout:90000});}
    catch(error){console.error('Classic fixture boot',await page.evaluate(()=>({hasPorts:!!window.EvercraftAccountSyncPorts,hasPersistence:!!window.__ec?.persistSafe,hasLibrary:!!document.querySelector('main.decks-screen')})),errors);throw error;}
    await page.evaluate(connectFixture,fixtureArgs);
    await page.getByRole('link',{name:'Account settings',exact:true}).click();
    await reviewDevice();
    await page.locator('[data-account-profile-summary]').getByText('Verified account fixture',{exact:true}).waitFor();
    await page.evaluate(()=>{window.fixtureHoldProfile=true;window.dispatchEvent(new Event('online'));});
    await page.waitForFunction(()=>typeof window.fixtureReleaseProfile==='function');
    await page.evaluate(B=>{window.fixtureScope={subject:B,generation:2};window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:2}}));window.fixtureReleaseProfile();},B);
    await page.getByText('Account changed. Reopen EverCraft to continue.',{exact:true}).waitFor();
    assert.equal(await page.locator('[data-account-deck-copy]').count(),0);
    assert.equal(await page.locator('[data-account-profile-summary]').count(),0);
    assert.equal(await page.getByText('Verified account fixture',{exact:true}).count(),0);
    assert.equal(await page.getByText('Other verified profile',{exact:true}).count(),0);

    assert.equal(await page.getByRole('button',{name:'Copy privately',exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.evaluate(()=>fixture.close());
    // The preceding retired document was on Account settings, not Library.
    // A distinct query navigates to a fresh document at the actual Library
    // entry route; reloading the previous settings hash cannot satisfy the
    // Library boot predicate. Keep the same origin and durable IDB.
    await finishDocument('preference')
    await page.goto(origin+'/?test=preference-withdrawal#/decks');
    phase='preference'
    try{await page.waitForFunction(()=>!!window.EvercraftAccountSyncPorts&&!!window.__ec?.persistSafe&&!!document.querySelector('main.decks-screen'),null,{timeout:90000});}
    catch(error){console.error('Classic fixture boot',await page.evaluate(()=>({hasPorts:!!window.EvercraftAccountSyncPorts,hasPersistence:!!window.__ec?.persistSafe,hasLibrary:!!document.querySelector('main.decks-screen')})),errors);throw error;}
    await page.evaluate(connectFixture,fixtureArgs);
    await page.getByRole('link',{name:'Account settings',exact:true}).click();
    await page.getByRole('link',{name:/Deck analysis & recommendations/}).click();await prefSwitch.waitFor();
    await page.waitForFunction(()=>!document.querySelector('[data-account-pref="noInfinite"]')?.disabled);
    assert.equal(await prefSwitch.isChecked(),true);
    assert.equal(await page.locator('[data-account-pref="budget"][value="50"]').isChecked(),true);
    assert.deepEqual((await page.evaluate(()=>fixture.lifecycle.preferences.readCached())).preferences,{target:3,noInfinite:true,budget:50});
    await page.evaluate(B=>{window.fixtureScope={subject:B,generation:2};window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:2}}));},B);
    await page.getByText('Account changed. Reopen EverCraft to continue.',{exact:true}).waitFor();
    assert.equal(await page.locator('[data-account-preference-panel]').count(),0);
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guest);
    await page.evaluate(()=>fixture.close());
    assert.deepEqual(errors,[]);
    console.log('PASS actual account preference panel: verified controls, quota rollback, durable offline edits, exact conflict review and choice, scoped withdrawal, guest bytes unchanged');
    console.log(process.env.BROWSER+': real classic Library/Decklist, scoped create/rename/pin/delete/recover device-copy consent and explicit conflict recovery, durable local save, quota retry, stale CAS, hidden data, sealed guest storage and account withdrawal passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
