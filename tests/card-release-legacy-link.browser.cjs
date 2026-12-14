const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const fixture=structuredClone(require("../feed5.json"));
const original=fixture.previews.find(row=>row.card.n==="Gargantos, the Endbringer");
const id=original.id,sid=original.card.sid,altSid="48b1c3f1-e855-4dc1-949d-7f5e3cfcc541";
const second=structuredClone(original);
second.id="preview:"+altSid;second.card.sid=altSid;second.card.cn="440";second.released="2027-04-01";second.card.legal="legal";
fixture.previews.push(second);
const artwork='img/upcoming/'+sid+'.webp';
function apiCard(row){
 const c=row.card,art='https://cards.scryfall.io/large/front/6/0/'+c.sid+'.jpg';
 return {object:"card",id:c.sid,oracle_id:c.oid,name:c.n,set:row.set.code,set_name:row.set.name,
  collector_number:c.cn,lang:"en",games:["paper"],finishes:["nonfoil"],layout:"normal",released_at:row.released,
  image_uris:{large:art,normal:art,small:art},type_line:c.tl,oracle_text:c.ot,mana_cost:c.mc,cmc:c.mv,
  color_identity:c.ci,prices:{usd:"1.00"},legalities:{commander:row===original?"not_legal":"legal"},scryfall_uri:c.uri};
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(fixture):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],timezoneId:"America/Chicago",serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Legacy exact reminder QA",{feed:{alerts:{[id]:true}}});
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
    const u=new URL(r.request().url());
    if(u.hostname==="cards.scryfall.io"&&u.pathname.includes(sid))return r.fulfill({path:artwork,contentType:"image/webp"});
    if(u.hostname==="cards.scryfall.io"&&u.pathname.includes(altSid))return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#393c41"/></svg>'});
    if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"&&u.searchParams.get("q")?.startsWith("oracleid:"+original.card.oid))
      return r.fulfill({json:{object:"list",data:[apiCard(original),apiCard(second)],has_more:false}});
    return r.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  const tile=page.locator("[data-release-id='"+id+"']");
  const details=page.locator(".cdsheet");
  const appState=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).feed);
  const press=(name)=>details.getByRole("button",{name,exact:true}).tap();
  const close=()=>press("Close card detail");
  const path="#/new/previews?release="+encodeURIComponent(id);
  await page.clock.setFixedTime(new Date("2027-04-05T18:00:00Z"));
  await page.goto(host.base+"#/new/previews");
  await page.getByLabel("Release reminders",{exact:true}).tap();
  const link=page.locator(".magic-reminder-panel").getByRole("link",{name:/Gargantos/});
  await link.waitFor();assert.equal(await link.getAttribute("href"),path);
  assert.equal(await tile.count(),0,"saved exact printing must be outside the landing cohort");
  await link.tap();
  await tile.locator(".frow").tap();await details.getByRole("button",{name:"Reminder Set",exact:true}).waitFor();
  assert.match(await details.locator("#cdimg img").getAttribute("src"),new RegExp(sid));
  await details.locator("[data-cdp='"+altSid+"']").tap();
  await page.waitForFunction(id=>document.querySelector("#cdimg img")?.currentSrc.includes(id),altSid);
  assert.equal(await details.locator(".card-release-toggle").count(),0);
  assert.match(await details.locator("#cdleg").innerText(),/Commander · Legal/);
  assert.equal((await appState()).alerts[id],true);
  assert.equal((await appState()).alerts[second.id],undefined);
  await details.locator("[data-cdp='"+sid+"']").tap();await press("Reminder Set");
  assert.equal((await appState()).alerts[id],false);
  await page.goto(host.base+"#/cards");
  const released=page.locator('[data-release-group="directory"] [data-cxpick="'+original.card.s+'"]').first();
  await released.tap();
  assert.match(await details.locator("#cdimg img").getAttribute("src"),new RegExp(altSid));
  assert.equal(await details.locator(".card-release-toggle").count(),0);
  await details.locator("[data-cdp='"+sid+"']").tap();await press("Remind Me");
  assert.equal((await appState()).alerts[id],true);
  await close();
  await page.clock.setFixedTime(new Date("2027-04-12T18:00:00Z"));
  await page.reload();await page.locator(".notify-bell").tap();
  const inbox=page.locator("[data-note-key='local:release:"+id+"'] a");
  await inbox.tap();await tile.locator(".frow").tap();
  assert.match(await details.locator("#cdimg img").getAttribute("src"),new RegExp(sid));
  assert.equal(await details.locator(".card-release-toggle").count(),0);
  console.log((wk?"WebKit":"Chromium")+": saved off-cohort calendar target and delivered inbox retain exact printing; same-name alternate isolated through Directory and cancellation");
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
