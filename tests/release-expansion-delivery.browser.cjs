const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE==='webkit'?webkit:chromium;
(async()=>{
  const stripHints=(name,body)=>name==='/index.html'?body.toString().replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi,''):body;
  const server=await serveHomeScreen(()=>process.cwd(),{transform:stripHints});
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']}:{});
  try{
    const context=await browser.newContext({...devices[engine===webkit?'iPhone 13':'Pixel 7'],timezoneId:'America/Chicago',serviceWorkers:'block',reducedMotion:'reduce'});
    await useLocalLibrary(context,'Device reminder QA');
    await context.route(u=>u.origin!==new URL(server.base).origin,r=>r.abort());
    const page=await context.newPage();page.setDefaultTimeout(30000);
    const earlier=new Date('2026-12-13T17:00:00Z'),due=new Date('2027-02-05T18:00:00Z'),id='expansion:nau';
    const visit=slug=>page.goto(server.base+'#/new/'+slug,{waitUntil:'domcontentloaded',timeout:45000});
    const bell=()=>page.getByRole('button',{name:/Notifications/}).first();
    const record=()=>page.evaluate(id=>{const f=JSON.parse(localStorage.ec5).feed;return{
      saved:!!f?.alerts?.[id],
      delivered:Object.values(f?.inboxReleases||{}).filter(e=>e?.id==='release:'+id)
    };},id);
    await page.clock.setFixedTime(earlier);await visit('previews');
    const feature=page.locator('[data-release-id="expansion:nau"]').first();
    const reminder=feature.getByRole('checkbox');await reminder.waitFor();
    await reminder.check();await reminder.uncheck();
    assert.deepEqual(await record(),{saved:false,delivered:[]});
    await page.clock.setFixedTime(due);await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'New Releases',exact:true}).waitFor();
    await bell().tap();await page.getByRole('dialog',{name:'Notifications'}).waitFor();
    assert.deepEqual(await record(),{saved:false,delivered:[]},'A cancelled reminder does not deliver');
    await page.keyboard.press('Escape');
    await page.clock.setFixedTime(earlier);await page.reload({waitUntil:'domcontentloaded'});await reminder.waitFor();
    await reminder.check();
    assert.deepEqual(await record(),{saved:true,delivered:[]},'No early delivery');
    await page.clock.setFixedTime(due);await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>JSON.parse(localStorage.ec5)?.feed?.inboxReleases?.[id]?.id==='release:'+id,id);
    await bell().tap();const inbox=page.getByRole('dialog',{name:'Notifications'});await inbox.waitFor();
    assert.equal(await inbox.getByText('Nauctis: The Sunken Realm',{exact:true}).count(),1);
    await page.reload({waitUntil:'domcontentloaded'});await bell().tap();await inbox.waitFor();
    const got=await record();assert.equal(got.delivered.length,1,'Reload does not duplicate delivery');
    assert.match(got.delivered[0].href,/#\/new\/previews\?release=expansion%3Anau/);
    console.log(engine.name()+': device-local expansion reminder goes to the in-app inbox once on its official date, persisted through reload; cancellation prevented delivery');
  }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
