// Actual classic installed UI, actual IndexedDB and account-sync composition.
// Synthetic actor and broker replies only; no live service, accounts or secrets.
// Every network request is intercepted; ordinary bootstrap remains dark.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const origin='http://localhost:4173',root=path.resolve(__dirname,'../..');
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',D='00000000-0000-4000-8000-000000000003';
const T='00000000-0000-4000-8000-000000000004',C='00000000-0000-4000-8000-000000000005';
const ts='2026-12-20T09:00:00Z';
const printId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const names=['Gisa, the Hellraiser','Sol Ring','Mana Vault'];
const printings=names.map((name,index)=>({id:printId(10+index),oracle_id:printId(20+index),name,
  set:'tst',set_name:'Synthetic test printing',collector_number:String(index+1),lang:'en',layout:'normal',games:['paper'],
  type_line:index===0?'Legendary Creature — Avatar Wizard':'Artifact',cmc:index===0?5:1,mana_cost:index===0?'{3}{W}{W}':'{1}',color_identity:index===0?['B']:[],
  oracle_text:'',keywords:[],finishes:['nonfoil','foil'],legalities:{commander:'legal'},prices:{},image_uris:{},artist:'Fixture',released_at:'2026-01-01'}));
printings.push({id:printId(13),oracle_id:printId(23),name:'Plains',set:'tst',set_name:'Synthetic test printing',collector_number:'4',lang:'en',layout:'normal',games:['paper'],
  type_line:'Basic Land — Plains',cmc:0,mana_cost:'',color_identity:['W'],oracle_text:'({T}: Add {W}.)',keywords:[],finishes:['nonfoil','foil'],legalities:{commander:'legal'},prices:{},image_uris:{},artist:'Fixture',released_at:'2026-01-01'});
const card=(name,index,board='main')=>({deck_id:D,board,name,qty:1,commander:index===0,printing_id:printId(10+index),
  finish:'foil',set_code:'tst',collector_number:String(index+1),tags:['keep'],role_add:['ramp'],role_remove:[],marks:[]});
const RING=[require('../fixtures/astral-cornucopia-printings.json').data[0],require('../fixtures/court-of-ambition-sld.json')];
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const EXPOSE=true;
(async()=>{
  const engine=process.env.EVERCRAFT_QA_ENGINE==='webkit'?webkit:chromium;
  const browser=await engine.launch({headless:true,...process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}:{}}); 
  try{
    const device=process.env.EVERCRAFT_SIGNIN_DEVICE;
    const ctx=await browser.newContext({...device&&devices[device]?devices[device]:{viewport:{width:390,height:844}},serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(process.env.FAILLOOKUP&&url.hostname==='api.scryfall.com'&&/^\/cards\//.test(url.pathname)&&url.pathname!=='/cards/search')return route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{}'});
      if(global.blockSave&&url.origin==='https://api.scryfall.com')return route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{}'});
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
            const found=[...printings,...RING].find(row=>keys.length>0&&keys.every(k=>
              ['id','oracle_id','name','set','collector_number','lang'].includes(k)&&row[k]===id[k]));
            if(found)data.push(found);else not_found.push(id);
          }
          return json(200,{object:'list',data,not_found});
        }
        if(method==='GET'&&url.pathname==='/cards/search'){
          const q=(url.searchParams.get('q')||'').toLowerCase();
          const data=RING.filter(r=>q.includes(r.name.toLowerCase())||q.includes(r.oracle_id));
          return json(200,{object:'list',total_cards:data.length,has_more:false,data});
        }
        if(method==='GET'&&RING.some(r=>url.pathname==='/cards/'+r.id||url.pathname==='/cards/'+r.set+'/'+r.collector_number))return json(200,RING.find(r=>url.pathname==='/cards/'+r.id||url.pathname==='/cards/'+r.set+'/'+r.collector_number));
        if(method==='GET'){
          const exact=printings.find(row=>url.pathname==='/cards/'+row.id||url.pathname==='/cards/'+row.set+'/'+row.collector_number||url.pathname==='/cards/'+row.set+'/'+row.collector_number+'/'+row.lang);
          if(exact)return json(200,exact);
        }
        // Realistic CORS-enabled unavailable response, including on WebKit.
        // Every request remains intercepted, with zero page errors required.
        return json(404,{object:'error',status:404,code:'not_found',details:'Not in synthetic catalog'});
      }
      if(url.hostname==='cards.scryfall.io')return route.fulfill({path:path.join(root,'img/sol-ring-lg.webp'),contentType:'image/webp',headers:{'access-control-allow-origin':'*'}});
      if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
      if(url.pathname==='/'&&true){let html=fs.readFileSync(file,'utf8');html=html.replaceAll('script.integrity = "sha256-" + btoa(','script.integrity = undefined && "sha256-" + btoa(');return route.fulfill({contentType:'text/html',body:html});}
      if(url.pathname==='/account-sync/shell-mount.mjs'&&true){let js=fs.readFileSync(file,'utf8');js=js.replace("if(!entry?.editable||JSON.stringify(rendererDeck(entry.projection.deck))!==JSON.stringify(expected))throw expired();","if(!entry?.editable||JSON.stringify(rendererDeck(entry.projection.deck))!==JSON.stringify(expected)){console.error('MME220CMP',JSON.stringify({check:check(),current:current(),isCurrent:isCurrent(),idOk:idOk(id),eid:expected?.id===id,nid:next?.id===id,editable:entry?.editable,entry:!!entry}));window.__proj=JSON.stringify(rendererDeck(entry?.projection?.deck||{}));window.__exp=JSON.stringify(expected);throw expired();}");return route.fulfill({contentType:'application/javascript',body:js});}
      if(url.pathname==='/app.js'&&true){let js=fs.readFileSync(file,'utf8');js=js.replace('let accountShellDocument=null;','let accountShellDocument=null;window.__mmeH=()=>h;');js=js.replace('const deck=h.decks[approval.deck.id];','const deck=h.decks[approval.deck.id];window.__snap=JSON.stringify(deck);window.__appr=JSON.stringify(approval.deck);console.error("MME220SNAP",Object.keys(deck).join(","),Object.keys(approval.deck).join(","),deck.art,deck.unresolved);');js=js.replace('catch(error){result={reason:error?.name==="LibraryConflictError"','catch(error){console.error("MME220ADD",error?.name,error?.message,error?.stack);result={reason:error?.name==="LibraryConflictError"');return route.fulfill({contentType:'application/javascript',body:js});}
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
    page.on('requestfailed',r=>console.log('failed',r.url(),r.failure()?.errorText));await page.goto(origin+'/?test=1#/decks');
    page.on('pageerror',e=>console.log('PE',e.message));page.on('console',m=>console.log('C',m.type(),m.text().slice(0,200)));console.log('URL',page.url());await page.screenshot({path:'/workspace/mme220-addfix-notes/boot.png'}).catch(()=>{});try{await page.waitForFunction(()=>!!window.EvercraftAccountSyncPorts&&!!window.__ec?.persistSafe&&!!document.querySelector('main.decks-screen'),null,{timeout:90000});}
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
    const connectFixture=async ({A,D,T,C,ts,cards,prefInitial,collectionsEnabled=false,showConflict=false})=>{
      window.fixtureInventory={version:1,binders:[{id:'owned',name:'Private proof binder'}],cards:cards.filter(c=>c.board==='main').slice(0,2).map((c,i)=>({
        rowId:'00000000-0000-4000-8000-'+String(801+i).padStart(12,'0'),printing:c.printing_id,finish:c.finish,binder:'owned',
        quantity:i+1,oracle:'00000000-0000-4000-8000-'+String(20+i).padStart(12,'0'),set:c.set_code,collector:c.collector_number,language:'en'}))};
      window.fixtureInventoryReceipts={};
      window.fixturePrefs={remote:prefInitial??{revision:"1".repeat(64),preferences:{target:3,noInfinite:false,budget:20}},offline:true,writes:[],receipts:{},next:2};
      window.fixtureProfiles={offline:true,writes:[],receipts:{},next:20,remote:{
        [A]:{revision:'e'.repeat(64),profile:{name:'Verified account fixture',handle:'verified_fixture',bio:'<b>literal fixture bio</b>',theme:'teal',discoverable:false,acceptsRequests:true}}}};
      window.fixtureConflict={visible:showConflict,conflicting:false,revision:'a'.repeat(64),name:'Conflict source fixture'};
      window.fixtureStorageGet=Storage.prototype.getItem;window.fixtureGuestReads=0;
      Storage.prototype.getItem=function(key){if(this===localStorage&&key==='ec5')window.fixtureGuestReads++;return fixtureStorageGet.call(this,key);};
      const {connectInstalledAccountSync}=await import('/account-sync/installed-shell-bootstrap.mjs');
      const {addAccountSettingsUI}=await import('/installed-social/auth/settings.mjs');
      window.fixtureAlerts={friendRequests:true,directMessages:true,writes:0,deletions:0};
      addAccountSettingsUI({window,account:EvercraftAccount,settings:{
        read:async()=>({providers:['google','discord'],friendRequests:fixtureAlerts.friendRequests,directMessages:fixtureAlerts.directMessages,canRequestDeletion:true}),
        saveAlerts:async(friendRequests,directMessages)=>Object.assign(fixtureAlerts,{friendRequests,directMessages,writes:fixtureAlerts.writes+1}),
        requestDeletion:async()=>{fixtureAlerts.deletions++;}
      }});
      const client={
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
      window.fixture=await connectInstalledAccountSync({enabled:true,collectionsEnabled,account:EvercraftAccount,client,window});
      window.fixtureScope={subject:A,generation:1};
      window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:1}}));
      await fixture.lifecycle.wake();
      await fixture.mount.refresh();
    };

    let fixtureCards=[...names.map((name,index)=>card(name,index)),card('Arcane Signet',3,'side')];
    if(process.env.MODE==='nocmd') fixtureCards=fixtureCards.map(c=>({...c,commander:false}));
    if(process.env.MODE==='onecard') fixtureCards=fixtureCards.filter(c=>c.commander||c.board!=='main');
    if(process.env.MODE==='nullprint') fixtureCards=fixtureCards.map(c=>c.commander?{...c,printing_id:null,set_code:null,collector_number:null,finish:null}:c);
    if(process.env.MODE==='badprint') fixtureCards=fixtureCards.map(c=>c.commander?{...c,printing_id:null,finish:'foil'}:c);
    if(process.env.MODE==='remoteprint') fixtureCards=fixtureCards.map(c=>c.commander?{...c,printing_id:'dc4b4ac5-aad4-488e-b5e1-7ccc52a936c9',set_code:'sld',collector_number:'2607'}:c);
    const fixtureArgs={A,D,T,C,ts,cards:fixtureCards};
    await page.evaluate(connectFixture,{...fixtureArgs,collectionsEnabled:false,showConflict:process.env.MODE==='conflict'||process.env.MODE==='server'});
    await page.locator('.library-cover').first().waitFor({timeout:30000}).catch(async e=>{await page.screenshot({path:'/workspace/mme220-addfix-notes/mountfail.png'});console.log('BODY',await page.evaluate(()=>document.body.innerText.slice(0,800)));throw e;});
    console.log(engine,'account mounted', await page.evaluate(()=>document.querySelectorAll('.library-cover').length));
    console.log('MODE', process.env.MODE||'base', 'decks', await page.evaluate(()=>Object.values(window.__mmeH().decks).map(d=>({name:d.name,cmd:d.cmd,n:Object.values(d.cards).reduce((a,b)=>a+b,0),keys:Object.keys(d)}))));
    await page.evaluate(()=>{location.hash='#/cards';});
    await page.getByRole('heading',{name:'Card Directory',exact:true}).waitFor();
    await page.waitForTimeout(1500);
    const tiles=await page.evaluate(()=>[...document.querySelectorAll('[data-cxpick],[data-directory-art]')].slice(0,10).map(e=>e.tagName+' '+e.className.toString().slice(0,40)+' '+(e.dataset.cxpick||'')));
    console.log('tiles',tiles);
    await page.locator('#cq').fill('Court of Ambition');
    const tile=page.locator('[data-cxpick="court-of-ambition"]').first();
    await tile.waitFor({timeout:15000}).catch(()=>console.log('no sol ring tile'));
    if(await tile.count()){await tile.click();await page.waitForTimeout(2000);}
    const btns=await page.evaluate(()=>[...document.querySelectorAll('button,a')].filter(e=>e.getClientRects().length&&/add/i.test(e.textContent+' '+(e.getAttribute('aria-label')||''))).map(e=>e.tagName+' '+e.className.toString().slice(0,70)+' | '+e.textContent.trim().slice(0,40)+' | '+(e.getAttribute('aria-label')||'')+' | disabled='+e.disabled));
    console.log(btns.join('\n'));
    global.blockSave=process.env.BLOCKSAVE==='1';
    if(process.env.PRESET==='runs'){console.log('preset', await page.evaluate(()=>{const d=Object.values(window.__mmeH().decks)[0]; d.runs=[{score:60,from:'engine'}]; return JSON.stringify(d.runs);}));}
    const chooser=page.locator('dialog.discovery-deck-selector');
    const launch=page.locator('.cdsheet .browse-card-quick-add');
    for(let k=0;k<2;k++){
      await launch.click();await chooser.waitFor();
      await chooser.getByRole('button',{name:'Close deck selection'}).click();
      await chooser.waitFor({state:'detached'});
    }
    await launch.click();await chooser.waitFor();
    const mode=process.env.MUTATE||'opened';
    await page.evaluate((mode)=>{
      const deck=Object.values(window.__mmeH().decks)[0];
      if(mode==='opened') deck.opened=Date.now();
      if(mode==='runs') deck.runs=[{score:60,from:'engine'}];
      if(mode==='reorder'){const copy={};for(const k of Object.keys(deck).reverse())copy[k]=deck[k];for(const k of Object.keys(deck))delete deck[k];Object.assign(deck,copy);}
      if(mode==='extra') deck.art='x';
      if(mode==='notesstring') deck.notes='private';
    }, mode);
    await chooser.locator('[data-deck-row]').first().click();
    await page.waitForTimeout(1800);
    const footer=await page.evaluate(()=>[...document.querySelectorAll('dialog[open] footer p,[role=status],.ec-notice')].map(e=>e.textContent.trim()).filter(Boolean).join(' | '));
    const cards=await page.evaluate(()=>Object.values(window.__mmeH().decks)[0]?.cards||{});
    if(mode==='notesstring'){
      assert.match(footer,/Saved decks changed/);
      assert.equal(cards['court-of-ambition']||0,0);
    }else{
      assert.equal(cards['court-of-ambition'],1,'Court of Ambition should be added after '+mode);
      assert.match(footer,/Card added/);
    }
    console.log(engine,mode,'account add regression passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
