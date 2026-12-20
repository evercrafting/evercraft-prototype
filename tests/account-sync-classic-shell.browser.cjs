// Actual classic installed UI, actual IndexedDB and account-sync composition.
// Synthetic actor and broker replies only; no live service, accounts or secrets.
// Every network request is intercepted; ordinary bootstrap remains dark.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const origin='http://localhost:4173',root=path.resolve(__dirname,'..');
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',D='00000000-0000-4000-8000-000000000003';
const ts='2026-12-20T09:00:00Z';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
(async()=>{
  const engine=process.env.BROWSER==='webkit'?webkit:chromium;
  const browser=await engine.launch({headless:true,...process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}}); 
  try{
    const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
    await ctx.route('**/*',async route=>{
      const url=new URL(route.request().url());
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
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(origin+'/?test=1#/decks');
    await page.waitForFunction(()=>!!window.EvercraftAccountSyncPorts&&!!window.__ec?.persistSafe&&!!document.querySelector('main.decks-screen'),null,{timeout:90000});
    const guest=await page.evaluate(()=>{
      if(!window.__ec.persistSafe())throw Error('ordinary guest persistence not available');
      const raw=localStorage.getItem('ec5');
      if(!raw||!Object.keys(JSON.parse(raw).decks).length)throw Error('missing original library');
      return raw;
    });
    await page.evaluate(async ({A,D,ts})=>{
      const {connectInstalledAccountSync}=await import('/account-sync/installed-shell-bootstrap.mjs');
      const client={
        async action(name){
          const scope=fixtureScope;
          if(!scope)throw Error('no actor');
          const deckName=scope.subject===A?'Private account cloud fixture':'Other account cloud fixture';
          const data=name==='accountDecks.deleted'?{tombstones:[],next:null}:
            name==='accountDecks.list'?{decks:[{id:D,name:deckName,updated_at:ts}],next:null}:
            name==='accountDecks.read'?{deck:{id:D,name:deckName,created_at:ts,updated_at:ts,notes:'private',prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'a'.repeat(64)}:null;
          if(!data)throw Error('unexpected action '+name);
          return {subject:scope.subject,data};
        },
        accountDeckSender:()=>async()=>{throw Error('read-only fixture attempted a write')}
      };
      window.fixture=await connectInstalledAccountSync({enabled:true,account:EvercraftAccount,client,window});
      window.fixtureScope={subject:A,generation:1};
      window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:1}}));
      await fixture.lifecycle.wake();
      await fixture.mount.refresh();
    },{A,D,ts});
    await page.getByRole('heading',{name:'Private account cloud fixture',exact:true}).waitFor({timeout:30000});
    assert.equal(await page.locator('.library-cover').count(),1);
    assert.equal(await page.getByRole('button',{name:'New Deck'}).isDisabled(),true);
    assert.equal(await page.evaluate(()=>window.__ec.persistSafe()),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem('ec5')),guest);
    // Unsupported direct deep links cannot enter a guest editor.
    await page.evaluate(D=>location.hash='#/deck/'+D,D);
    await page.waitForFunction(()=>document.querySelector('main.decks-screen')?.textContent.includes('Private account cloud fixture'));
    assert.equal(await page.locator('.library-cover').count(),1);
    // Identity change synchronously withdraws the old DOM and storage writer.
    await page.evaluate(B=>{
      window.fixtureScope={subject:B,generation:2};
      window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail:{generation:2}}));
    },B);
    await page.getByText('Account changed. Reopen EverCraft to continue.',{exact:true}).waitFor();
    assert.equal(await page.getByText('Private account cloud fixture',{exact:true}).count(),0);
    assert.equal(await page.getByText('Other account cloud fixture',{exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>window.__ec.persistSafe()),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem('ec5')),guest);
    // Neither reopening a route nor a late reconciliation reintroduces A/B.
    await page.evaluate(async()=>{location.hash='#/decks';await fixture.lifecycle.wake();assertNoLeak();function assertNoLeak(){if(!fixture.mount.retired())throw Error('document not retired');}});
    assert.equal(await page.locator('.library-cover').count(),0);
    assert.equal(await page.evaluate(()=>localStorage.getItem('ec5')),guest);
    await page.evaluate(()=>fixture.close());
    assert.deepEqual(errors,[]);
    console.log(process.env.BROWSER+': real classic Library, sealed guest storage, unsupported route guard, account-switch withdrawal passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
