const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8959/";

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block"});
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
    });
    const official="https://magic.wizards.com/en/news/announcements/";
    const precon={id:"precon:official:qa",status:"list_pending",deck:"QA source precon",title:"QA source precon",
      set:{name:"QA"},released:"2026-12-28",source:official+"qa-precon"};
    const drop={id:"secret_lair:official:qa",title:"QA source drop",start:"2026-12-29",
      source:official+"qa-lair",url:"https://secretlair.wizards.com/us/en/qa"};
    let offline=false;
    const feed={schema:1,precons:[precon],sl:[drop]};
    await context.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.origin===new URL(base).origin)return route.continue();
      if(url.pathname.endsWith("/product-data/products.json")&&!offline)
        return route.fulfill({headers:{"access-control-allow-origin":"*"},json:feed});
      return route.abort();
    });
    const page=await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-06T02:00:00Z"));
    await page.goto(base+"#/new/precons");
    const card=page.locator("[data-release-id='precon:official:qa']");
    await card.getByText("Decklist pending",{exact:true}).waitFor();
    feed.precons=[{...precon,status:"list_confirmed",list:[[1,"Gandalf the White"],[99,"Plains"]],
      commanders:["Gandalf the White"],list_src:precon.source}];
    await page.clock.setFixedTime(new Date("2026-12-06T02:31:00Z"));
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await card.getByText("Decklist available",{exact:true}).waitFor();
    assert.equal(await card.count(),1);
    await card.locator("summary").tap();
    await card.getByRole("button",{name:"Import as new deck"}).waitFor();
    await page.getByRole("tab",{name:"Secret Lair"}).tap();
    await page.getByText("QA source drop",{exact:true}).waitFor();
    offline=true;
    await page.reload();
    await page.getByText("QA source drop",{exact:true}).waitFor();
    await context.close();
    console.log("Official discovery feed, pending-to-import transition, date-only drop, and offline reload passed.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
