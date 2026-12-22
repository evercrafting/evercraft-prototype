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
    const boxArt="https://images.ctfassets.net/s5n2t79q9icq/qa/hash/box.webp";
    const setSource="https://magic.wizards.com/en/products/qa-expansion";
    const precon={artwork:boxArt,artworkFrame:{source:boxArt,width:548,height:433,bounds:[160,37,387,394]},id:"precon:official:qa",status:"list_pending",deck:"QA source precon",title:"QA source precon",
      set:{name:"QA"},released:"2026-12-28",source:official+"qa-precon"};
    const drop={id:"secret_lair:official:qa",title:"QA source drop",start:"2026-12-29",
      source:official+"qa-lair",url:"https://secretlair.wizards.com/us/en/qa"};
    let offline=false;
    const expansion={id:"expansion:qa",title:"QA independent expansion",source:setSource,
      set:{code:"qa",name:"QA independent expansion"},released:"2026-12-27"};
    const nextExpansion={id:"expansion:qa-next",title:"QA next expansion",source:setSource+"-next",
      set:{code:"qa-next",name:"QA next expansion"},released:"2027-01-03"};
    const feed={schema:1,precons:[precon],sl:[drop],expansions:[expansion,nextExpansion]};
    await context.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.origin===new URL(base).origin)return route.continue();
      if(url.href===boxArt)return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="548" height="433"><rect x="160" y="37" width="227" height="357" fill="#674abc"/></svg>'});
      if(url.pathname.endsWith("/product-data/products.json")&&!offline)
        return route.fulfill({headers:{"access-control-allow-origin":"*"},json:feed});
      return route.abort();
    });
    const page=await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-06T02:00:00Z"));
    await page.goto(base+"#/new/precons");
    const card=page.locator("[data-release-id='precon:official:qa']");
    await card.getByText("Decklist pending",{exact:true}).waitFor();
    await card.locator(".precon-normalized-inner img").waitFor();
    const dimensions=await card.evaluate(el=>{
      const stage=el.querySelector(".release-art").getBoundingClientRect();
      const box=el.querySelector(".precon-normalized-inner").getBoundingClientRect();
      const reminder=el.querySelector(".magic-bell-face").getBoundingClientRect();
      return {height:box.height/stage.height,ratio:box.width/box.height,inside:reminder.right<=el.getBoundingClientRect().right+1};
    });
    assert.ok(dimensions.height>=.69&&dimensions.height<=.79,JSON.stringify(dimensions));
    assert.ok(Math.abs(dimensions.ratio-227/357)<.02,JSON.stringify(dimensions));
    assert.ok(dimensions.inside,JSON.stringify(dimensions));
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
    await page.getByRole("tab",{name:"Card Previews"}).tap();
    await page.locator('[data-release-id="expansion:qa"]').waitFor();
    await page.clock.setFixedTime(new Date("2026-12-28T18:00:00Z"));
    await page.reload();
    await page.locator('[data-release-id="expansion:qa-next"]').waitFor();
    await context.close();
    console.log("Official discovery feed, pending-to-import transition, date-only drop, and offline reload passed.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
