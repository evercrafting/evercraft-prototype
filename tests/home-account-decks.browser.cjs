// Reuse the installed-account fixture (actual shell, IndexedDB and account sync)
// without duplicating its synthetic broker or changing the established suite.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Module}=require('node:module');
const sourcePath=path.join(__dirname,'account-sync-classic-shell.browser.cjs');
const source=fs.readFileSync(sourcePath,'utf8');
const marker='    const fixtureArgs=';
assert.ok(source.includes(marker),'installed account fixture start');
const end=source.indexOf('\n',source.indexOf(marker));
const closing='  }finally{await browser.close();}';
assert.ok(source.includes(closing),'installed account fixture end');
let setup=source.slice(0,end+1);
function replace(old,next){
  assert.equal(setup.split(old).length,2,'fixture fragment: '+old);
  setup=setup.replace(old,()=>next);
}
replace("root=path.resolve(__dirname,'..')","root=path.resolve(process.env.EVERCRAFT_TEST_ROOT||path.resolve(__dirname,'..'))");
replace("const device=process.env.EVERCRAFT_SIGNIN_DEVICE;",
  "const width=Number(process.env.EVERCRAFT_WIDTH||390),mobile=width<1000;\n    const device=process.env.EVERCRAFT_SIGNIN_DEVICE;");
replace("const ctx=await browser.newContext({...device&&devices[device]?devices[device]:{viewport:{width:390,height:844}},serviceWorkers:'block'});",
  "const ctx=await browser.newContext({...device&&devices[device]?devices[device]:{viewport:{width,height:width===320?568:mobile?844:900},hasTouch:mobile,...(engine===chromium?{isMobile:mobile}:{})},serviceWorkers:'block'});");

const connection="window.fixture=await connectInstalledAccountSync({enabled:true,collectionsEnabled,account:EvercraftAccount,client,window});";
replace(connection,[
  "const originalAction=client.action.bind(client);",
  "const U='00000000-0000-4000-8000-000000000006';",
  "client.action=async(name,params)=>{",
  " const requested=params?.deckId,extra=[C,U].includes(requested);",
  " const result=await originalAction(name,name==='accountDecks.read'&&extra?{...params,deckId:D}:params);",
  " if(name==='accountDecks.list')result.data.decks.push(",
  "   {id:C,name:'Second account deck',updated_at:ts},{id:U,name:'Never opened account deck',updated_at:ts});",
  " else if(name==='accountDecks.read'&&extra){",
  "   result.data.deck.id=requested;",
  "   result.data.deck.name=requested===C?'Second account deck':'Never opened account deck';",
  "   result.data.deck.account_sync_details.native.pinned=false;",
  "   result.data.cards=result.data.cards.map(c=>({...c,deck_id:requested}));",
  " }",
  " return result;",
  "};",
  connection
].join('\n      '));
replace("window.fixtureScope={subject:A,generation:1};","window.fixtureScope={subject:window.fixtureActor||A,generation:1};");
replace("const page=await ctx.newPage();", [
 "await ctx.addInitScript(()=>{",
 " window.homeObservation={frames:[]};",
 " window.readHomeDecks=()=>[...document.querySelectorAll('#app main.home-page .home-resume-section a.dt-hit,#app main.home-page .home-recent a.recent-deck')].map(a=>a.getAttribute('href'));",
 " document.addEventListener('DOMContentLoaded',()=>new MutationObserver(()=>{",
 "   // This fixture boots locally before attaching its synthetic account.",
 "   const home=window.fixtureScope?document.querySelector('#app main.home-page'):null;",
 "   const state=home?JSON.stringify(window.readHomeDecks()):null;",
 "   const frames=window.homeObservation.frames;",
 "   if(!frames.length||frames[frames.length-1]!==state)frames.push(state);",
 " }).observe(document.documentElement,{subtree:true,childList:true}));",
 "});",
 "const page=await ctx.newPage();"
].join('\n    '));

replace("const page=await ctx.newPage();",[
 "await ctx.route('https://cards.scryfall.io/**',route=>route.fulfill({status:200,contentType:'image/webp',path:path.join(root,'img/'+(new URL(route.request().url()).pathname.includes('/art_crop/')?'gandalf-the-white-art':'gandalf-the-white')+'.webp')}));",
 "const page=await ctx.newPage();"
].join('\n    '));
const body=String.raw`
    const U='00000000-0000-4000-8000-000000000006';
    const key='evercraft.account.deck-opens.v1';
    const href=id=>'#/list/'+id;
    const stored=()=>page.evaluate(key=>{const raw=localStorage.getItem(key);return raw===null?null:JSON.parse(raw);},key);
    page.setDefaultTimeout(20000);
    let guestAtConnection=guest;

    async function documentAt(hash,actor=null,reload=false){
      await finishDocument('change-document');
      if(reload)await page.reload();
      else await page.goto(origin+'/?test='+Date.now()+hash);
      await page.waitForFunction(()=>!!window.EvercraftAccountSyncPorts&&!!window.__ec?.persistSafe);
      if(actor){
        // Exclude the fixture's initial local boot; observe the entire account mount.
        await page.evaluate(actor=>{window.fixtureActor=actor;window.homeObservation.frames=[];},actor);
        // Each synthetic reload boots locally before the account is attached.
        // Guard the exact local bytes from the moment that account connects.
        guestAtConnection=await page.evaluate(()=>localStorage.getItem('ec5'));
        await page.evaluate(connectFixture,fixtureArgs);
      }
    }
    async function home(){
      await page.evaluate(()=>{window.homeObservation.frames=[];});
      const link=page.locator('#capin a[href="#/home"]').first();
      if(await link.isVisible().catch(()=>false))await link.click();
      else await page.evaluate(()=>{location.hash='#/home';});
      await page.locator('main.home-page').waitFor();
    }
    async function expectHome(ids,label){
      const expected=ids.map(href);
      await page.waitForFunction(expected=>!!document.querySelector('main.home-page')&&
        JSON.stringify(window.readHomeDecks())===JSON.stringify(expected),expected,{timeout:10000})
        .catch(async error=>{
          console.error(label,await page.evaluate(()=>({hash:location.hash,home:window.readHomeDecks()})));
          throw new Error(label+': '+error.message);
        });
      const frames=await page.evaluate(()=>window.homeObservation.frames.filter(Boolean).map(JSON.parse));
      for(const frame of frames)assert.deepEqual(frame,expected,label+': Home deck list changed between renders: '+JSON.stringify(frames));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,label+': horizontal overflow');
    }
    async function expectCleanHome(label){
      assert.deepEqual(await page.evaluate(()=>window.readHomeDecks()),[],label);
      assert.equal(await page.locator('main.home-page .home-resume-section,main.home-page .home-recent').count(),0,label);
    }
    async function openLibrary(id){
      await page.evaluate(()=>{location.hash='#/decks';});
      const link=page.locator('main.decks-screen a.dt-hit[href="'+href(id)+'"]').first();
      await link.waitFor();
      if(mobile)await link.tap();else await link.click();
      await page.waitForFunction(id=>location.hash==='#/list/'+id&&!!document.querySelector('#listmain'),id);
    }
    async function stableHome(ids,label){
      await page.evaluate(()=>new Promise(resolve=>{
        let n=0;const frame=()=>++n>=20?resolve():requestAnimationFrame(frame);requestAnimationFrame(frame);
      }));
      const state=await page.evaluate(async()=>{
        const geometry=()=>[...document.querySelectorAll('main.home-page .home-resume-section,main.home-page .home-recent')]
          .map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height].map(v=>Math.round(v*10)/10);});
        const before=geometry();
        window.homeObservation.frames=[];
        await fixture.mount.refresh({settleLatest:true});
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return {before,after:geometry(),decks:window.readHomeDecks(),frames:window.homeObservation.frames};
      });
      assert.deepEqual(state.decks,ids.map(href),label);
      assert.deepEqual(state.after,state.before,label+': Home layout shifted after refresh');
      for(const f of state.frames.filter(Boolean))assert.deepEqual(JSON.parse(f),ids.map(href),label+': refresh hid Home decks');
    }
    const canonical=()=>page.evaluate(async ids=>Promise.all(ids.map(async id=>{
      const row=await fixture.lifecycle.getCached(id);return {id,state:row.state,revision:row.revision,content:row.content};
    })),[D,C,U]);
    async function endAccount(subject=null){
      await page.evaluate(subject=>{
        window.fixtureScope=subject?{subject,generation:2}:null;
        window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:2}}));
      },subject);
      await page.getByText('Account changed. Reopen EverCraft to continue.',{exact:true}).waitFor();
      assert.equal(await stored(),null,'ending the account session clears its visits');
      assert.deepEqual(await page.evaluate(()=>window.readHomeDecks()),[]);
      assert.equal(await page.locator('main.home-page .home-resume-section,main.home-page .home-recent').count(),0);
      await page.evaluate(()=>fixture.close());
    }

    await page.evaluate(connectFixture,fixtureArgs);
    await page.locator('main.decks-screen a.dt-hit[href="'+href(D)+'"]').first().waitFor();
    const before=await canonical();
    await home();
    await expectHome([],'never-opened account decks remain hidden');

    await openLibrary(D);
    await home();
    await expectHome([D],'deck opened from Library appears on Home');

    await documentAt(href(C),A);
    await page.waitForFunction(C=>location.hash==='#/list/'+C&&!!document.querySelector('#listmain'),C);
    await home();
    await expectHome([C,D],'direct-link deck appears first on Home');
    await stableHome([C,D],'return Home');

    await documentAt('#/home',A,true);
    await expectHome([C,D],'reload retains account visits');
    await stableHome([C,D],'reload');
    const saved=await stored();
    assert.equal(saved.subject,A);
    assert.deepEqual(Object.keys(saved.decks).sort(),[C,D].sort());
    assert.equal(await page.locator('main.home-page [href="'+href(U)+'"]').count(),0);
    assert.deepEqual(await canonical(),before,'opening decks does not change canonical account data');
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guestAtConnection,'account activity must not write to the local device library');
    if(process.env.EVERCRAFT_SHOT)await page.screenshot({path:process.env.EVERCRAFT_SHOT});

    await endAccount();
    await documentAt('#/home');
    assert.equal(await stored(),null);
    assert.equal(await page.locator('main a[href="'+href(D)+'"],main a[href="'+href(C)+'"]').count(),0);
    guestAtConnection=await page.evaluate(()=>localStorage.getItem('ec5'));
    await page.evaluate(connectFixture,fixtureArgs);
    await page.locator('main.home-page a.home-all-decks').waitFor();
    await expectCleanHome('signing in again does not restore signed-out visits');

    await openLibrary(D);
    await home();
    await expectHome([D],'account opens a deck in its new session');
    await endAccount(B);

    await documentAt('#/home',B);
    await page.locator('main.home-page a.home-all-decks').waitFor();
    await expectCleanHome('another account with the same deck identifiers has no previous visits');
    assert.equal(await page.getByText('Private account cloud fixture',{exact:true}).count(),0);
    await openLibrary(C);
    await home();
    await expectHome([C],'other account sees only its own opened deck');
    assert.equal((await stored()).subject,B);
    await endAccount(A);

    await documentAt('#/home',A);
    await page.locator('main.home-page a.home-all-decks').waitFor();
    await expectCleanHome('switching back does not carry visits from either account');
    assert.equal(await page.evaluate(()=>fixtureStorageGet.call(localStorage,'ec5')),guestAtConnection,'account activity must not write to the local device library');

    // Local device decks continue to record visits in their original library.
    await page.evaluate(A=>{window.fixtureScope=null;window.dispatchEvent(new Event('evercraft:account-changed'));fixture.close();},A);
    await documentAt('#/decks');
    await page.evaluate(()=>{location.hash='#/list/guest-copy-fixture';});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ec5')).decks['guest-copy-fixture']?.opened>0);
    await home();
    await expectHome(['guest-copy-fixture'],'local device deck still appears on Home');
    assert.equal(await stored(),null);
    assert.equal(await page.evaluate(ids=>{const d=JSON.parse(localStorage.getItem('ec5')).decks;return ids.some(id=>Object.hasOwn(d,id));},[D,C,U]),false);
    assert.deepEqual(errors,[]);
    console.log('PASS Home account decks: '+(process.env.BROWSER||'chromium')+' '+width+
      ', Library, direct link, Home return, reload, sign-out, account switching, local decks and stable Home');
`;

const tail=source.slice(source.lastIndexOf(closing));
const mod=new Module(sourcePath,module);
mod.filename=sourcePath;
mod.paths=module.paths;
mod._compile(setup+body+tail,sourcePath);
