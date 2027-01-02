const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:3000/";
async function run(browser,device,plains,status) {
  const context=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"reduce"});
  try {
    await context.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
    await context.addInitScript(({plains,status})=>{
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.getItem("ec5")){
        const deck={id:"kaalia",name:"Badge test",kind:"sample",cmd:["kaalia-of-the-vast"],
          cards:{"kaalia-of-the-vast":1,plains,mountain:1},pr:{},newAt:{},status,opened:1,created:1,edited:1,
          notes:[],tests:[],runs:[],target:3};
        localStorage.ec5=JSON.stringify({decks:{kaalia:deck}});
      }
    },{plains,status});
    const page=await context.newPage();
    const pending=page.locator("#g-sol-ring .newtag.pend");
    const saved=page.locator("#g-sol-ring .newtag[data-new-until]");
    const button=page.locator("#ubsave");
    const open=()=>page.goto(base+"#/list/kaalia");
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.kaalia.newAt["sol-ring"]);
    async function add(){
      await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await page.getByRole("button",{name:"Advanced Search",exact:true}).tap();
      const adder=page.getByRole("dialog",{name:"Add cards"});
      await adder.getByRole("searchbox").fill("Sol Ring");
      await adder.locator('[data-addpick="sol-ring"] .sr-t').tap();
      await adder.getByRole("button",{name:"Back to decklist"}).tap();
      await adder.waitFor({state:"detached"});
    }
    await open();
    assert.equal(await page.locator("#g-plains .newtag").count(),0);
    await add();
    await pending.waitFor();
    assert.equal(await pending.innerText(),"New");
    assert.equal(await stored(),undefined);
    await page.locator("#ubundo").tap();
    await pending.waitFor({state:"detached"});
    await add();
    assert.equal(await button.innerText(),"Save");
    await page.getByRole("button",{name:"Save",exact:true}).waitFor();
    assert.equal(await page.locator("#ubc").innerText(),plains===97?"100 / 100":"107 / 100 · cut 7");
    assert.equal(await button.getAttribute("aria-describedby"),"ubc");
    await button.tap();
    await saved.waitFor();
    const at=await stored();
    assert.ok(at>0);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.kaalia.status),plains===97?"complete":"draft");
    assert.equal(Number(await saved.getAttribute("data-new-until")),at+86400000);
    await page.reload();
    await saved.waitFor();
    assert.equal(await saved.innerText(),"New");
    assert.equal(await stored(),at);
    const view=page.getByRole("dialog",{name:"Card viewer"});
    await page.locator("#g-sol-ring button.open").tap();
    // Newly added saved cards stop displaying NEW as soon as they are pending removal.
    await page.locator(".viewer [data-a=card-quick-open]").click();
    await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).tap();
    await view.waitFor({state:"detached"});
    await page.waitForURL(/#\/list\/kaalia$/);
    await saved.waitFor({state:"detached"});
    await page.locator("#ubundo").tap();
    await saved.waitFor();
    await page.evaluate(at=>{Date.now=()=>at+86400000-1;document.dispatchEvent(new Event("visibilitychange"));},at);
    assert.equal(await saved.count(),1);
    await page.evaluate(at=>{Date.now=()=>at+86400000;document.dispatchEvent(new Event("visibilitychange"));},at);
    await saved.waitFor({state:"detached"});
    assert.equal(await stored(),at);
    console.log(device+" "+(plains===97?"100-card Save":"107-card Save")+": pending, Undo, saved badge, reopen, exact expiry");
  } finally {await context.close();}
}
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try {
    await run(browser,"iPhone 13",104,"draft");
    if(!process.env.EVERCRAFT_NEW_BADGE_SHORT)await run(browser,wk?"iPhone 13":"Pixel 7",97,"draft");
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
