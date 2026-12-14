const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const fixture=structuredClone(require("../feed5.json"));
const card=fixture.previews.find(row=>row.card.n==="Gargantos, the Endbringer");
const id=card.id,inboxKey="local:release:"+id;
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(fixture):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],timezoneId:"America/Chicago",serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Reminder date change QA");
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  const route=host.base+"#/new/previews?release="+encodeURIComponent(id);
  const state=()=>page.evaluate(id=>{const feed=JSON.parse(localStorage.ec5).feed;return {
   selected:!!feed.alerts[id],sent:feed.inboxReleases?.[id]??null
  };},id);
  const row=page.locator("[data-note-key='"+inboxKey+"']");
  const open=async()=>{await page.locator(".notify-bell").tap();await page.getByRole("dialog",{name:"Notifications"}).waitFor();};
  await page.clock.setFixedTime(new Date("2027-04-05T18:00:00Z"));
  await page.goto(route);
  const tile=page.locator("[data-release-id='"+id+"'] .frow").first();
  await tile.tap();
  await page.getByRole("button",{name:"Remind Me",exact:true}).tap();
  assert.deepEqual(await state(),{selected:true,sent:null});
  card.released="2027-04-11";
  await page.clock.setFixedTime(new Date("2027-04-09T18:00:00Z"));
  await page.reload();await tile.tap();
  assert.match(await page.locator("#card-release-info").innerText(),/Apr\s+11/);
  await page.getByRole("button",{name:"Reminder Set",exact:true}).waitFor();
  await page.getByRole("button",{name:"Close card detail"}).tap();
  await open();assert.equal(await row.count(),0);
  assert.deepEqual(await state(),{selected:true,sent:null});
  await page.clock.setFixedTime(new Date("2027-04-11T18:00:00Z"));
  await page.reload();await open();await row.waitFor();
  const delivered=(await state()).sent;
  assert.equal(delivered.id,"release:"+id);
  assert.equal(delivered.date,Date.parse("2027-04-11"));
  await page.reload();await open();
  assert.equal(await row.count(),1);
  assert.deepEqual((await state()).sent,delivered);
  console.log((wk?"WebKit":"Chromium")+": migrated release date kept saved choice, no early delivery, one date-correct inbox alert after reload PASS");
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
