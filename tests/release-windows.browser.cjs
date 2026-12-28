const assert = require("node:assert/strict");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices[process.env.EC_RELEASE_DEVICE||"iPhone 13"], serviceWorkers: "block", timezoneId: "America/Chicago" });
    await context.route("**/*", route => {
      const url=new URL(route.request().url());
      if(url.origin===new URL(base).origin)return route.continue();
      if(url.hostname==="raw.githubusercontent.com"&&url.pathname.endsWith("/card-data/releases.json")){
        return route.fulfill({headers:{"access-control-allow-origin":"*"},json:{
          schema:1,asOf:"2026-12-05",previews:[],prints:[
            ["Ophiomancer","55eca80c-dcd8-4c2f-aa0f-fb0aec7b80f7","sld","2711","2026-11-04",
              ["nonfoil","foil"],[],"https://scryfall.com/card/sld/2711/ophiomancer",
              "da04690b-82e2-48e5-bb80-55d6ae28be94","cae8a81e-f8cf-498d-9507-fa13a3e36c09"]
          ]
        }});
      }
      if(url.hostname==="cards.scryfall.io"||url.hostname==="api.scryfall.com"&&url.searchParams.get("format")==="image")
        return route.fulfill({path:path.resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp"),contentType:"image/webp"});
      return route.abort();
    });
    await useLocalLibrary(context, "Release QA", { prefs: { cxView: "printings" } });
    const page=await context.newPage();
    page.setDefaultTimeout(25000);
    let navigation=0;
    async function open(route,date) {
      await page.clock.setFixedTime(new Date(date+"T18:00:00Z"));
      await Promise.all([page.waitForResponse(response=>response.url().includes("feed5.json")&&response.ok()),page.goto(base+"?test=&qa="+date+"&visit="+(++navigation)+route,{waitUntil:"domcontentloaded"})]);
    }
    await page.clock.setFixedTime(new Date("2026-12-03T18:00:00Z"));
    await page.goto(base+"#/decks",{waitUntil:"domcontentloaded"});
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      state.prefs.cxView="printings";
      state.cardDB??={};
      state.decks??={};
      state.decks.gandalf??={id:"gandalf",name:"QA Deck",kind:"built",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"arcane-signet":1},pr:{},notes:[],runs:[]};
      state.decks.gandalf.pr??={};
      state.cardDB["doctor-doom-king-of-latveria"]={s:"doctor-doom-king-of-latveria",n:"Doctor Doom, King of Latveria",oid:"9c9cd0fd-bfe9-409c-a9a9-146f5f4a2ef4",set:"msc",cn:"6",tl:"Legendary Creature",ci:["B","U","R"]};
      state.decks.gandalf.cards["doctor-doom-king-of-latveria"]=1;
      for(const slug of ["austere-command","loran-of-the-third-path","skullclamp","sacred-foundry"])
        state.decks.gandalf.cards[slug]=1;
      state.decks.gandalf.pr["doctor-doom-king-of-latveria"]={set:"msc",cn:"6",finish:"nonfoil"};
      state.decks.gandalf.pr["sacred-foundry"]={set:"rav",cn:"280",finish:"nonfoil"};
      state.cardDB.ophiomancer={s:"ophiomancer",n:"Ophiomancer",oid:"55eca80c-dcd8-4c2f-aa0f-fb0aec7b80f7",
        set:"soc",cn:"118",tl:"Creature",ci:["B"],legal:"legal",
        remote:{normal:"https://api.scryfall.com/cards/soc/118?format=image&version=normal"}};
      state.decks.gandalf.cards.ophiomancer=1;
      state.decks["qa-second-printing-deck"]={
        ...structuredClone(state.decks.gandalf),id:"qa-second-printing-deck",name:"QA Second Printing Deck",kind:"built"
      };
      state.decks["qa-second-printing-deck"].pr["doctor-doom-king-of-latveria"]={set:"pmei",cn:"2026-26",finish:"foil"};
      state.decks["qa-second-printing-deck"].pr["austere-command"]={set:"trc",cn:"213",finish:"nonfoil"};
      localStorage.ec5=JSON.stringify(state);
    });
    await open("#/new/printings","2026-12-03");
    await page.getByRole("heading",{name:/New Printings/i}).waitFor();
    assert.equal(await page.getByText(/PMEI #2026-26/).count(),0);
    assert.equal(await page.getByText(/SLZ #94/).count(),0);
    const grouped=page.locator(".printing-row").filter({hasText:"TRC #485"});
    await grouped.waitFor();
    assert.equal(await grouped.count(),1);
    await grouped.locator(".directory-card").tap();
    // "Choose deck for printing" is removed from Card Viewer everywhere.
    await page.locator(".directory-card-detail #cdstrip [data-cdp]").first().waitFor();
    assert.equal(await page.locator(".directory-card-detail").getByText("Choose deck for printing").count(),0,"Choose deck for printing must not render in Card Viewer");
    await page.getByRole("button",{name:"Close card detail"}).tap();
    await page.locator(".directory-card-detail").waitFor({state:"detached"});
    const sameArt=page.locator(".printing-row").filter({hasText:"TRC #213"});
    assert.equal(await sameArt.count(),1);
    assert.equal(await page.locator(".printing-row").filter({hasText:"TRC #418"}).count(),0);
    await sameArt.locator(".directory-card").tap();
    await page.locator(".directory-card-detail #cdstrip [data-cdp]").first().waitFor();
    assert.equal(await page.locator(".directory-card-detail").getByText("Choose deck for printing").count(),0,"Choose deck for printing must not render in Card Viewer");
    await page.getByRole("button",{name:"Close card detail"}).tap();
    await page.locator(".directory-card-detail").waitFor({state:"detached"});
    for(const [visible,duplicate] of [["TRC #229","TRC #424"],["TRC #354","TRC #498"],["TRK #400","TRK #495"]]){
      assert.equal(await page.locator(".printing-row").filter({hasText:visible}).count(),1,visible);
      assert.equal(await page.locator(".printing-row").filter({hasText:duplicate}).count(),0,duplicate);
    }
    assert.equal(await page.locator(".printing-row").filter({hasText:"TRK #295"}).count(),1,"retain genuinely different Sacred Foundry art");
    const enlarged=page.locator(".lb-img:not([aria-hidden])");
    async function exactArtwork(expected){
      await enlarged.waitFor();
      const source=await enlarged.getAttribute("src");
      assert.match(source,expected);
    }
    const foundry=page.locator(".printing-row").filter({hasText:"TRK #295"});
    await foundry.locator(".directory-card").tap();
    await page.getByRole("button",{name:"View full screen"}).tap();
    await exactArtwork(/trk\/295|a7758cc6-4e18-48a5-8720-5f42b5cd9d31/);
    await page.waitForFunction(()=>window.__ec?.LB?.()?.phase==="open");
    assert.ok(await page.evaluate(()=>window.__ec.LB().list.length>1),"shared print gallery retains its neighbors");
    const cdp=await context.newCDPSession(page);
    const {width,height}=page.viewportSize();
    const x=Math.round(width/2+60),y=Math.round(height/2);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(let i=1;i<=4;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-i*30,y}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForFunction(()=>/trk\/400|7fb2e855-b0ba-43e0-a4a0-15c9c44622c3/.test(document.querySelector(".lb-img:not([aria-hidden])")?.src||""));
    await page.getByRole("button",{name:"Close enlarged card"}).tap();
    await page.locator(".lb").waitFor({state:"detached"});
    await page.getByRole("button",{name:"Close card detail"}).tap();
    await page.locator(".printing-row").filter({hasText:"SLD #2711"}).locator(".directory-card").tap();
    await page.getByRole("button",{name:"View full screen"}).tap();
    await exactArtwork(/sld\/2711|da04690b-82e2-48e5-bb80-55d6ae28be94/);
    await page.getByRole("button",{name:"Close enlarged card"}).tap();
    await page.locator(".lb").waitFor({state:"detached"});
    await open("#/cards","2026-12-03");
    await page.locator(".directory-card").filter({hasText:"TRC #485"}).first().waitFor();
    assert.equal(await page.locator(".directory-card").filter({hasText:"TRC #485"}).count(),1);
    await page.locator('[data-a="cxv"][data-v="upcoming"]').tap();
    const directory=page.locator('[data-release-group="directory"] .directory-card');
    const rendered=await directory.count();
    assert.equal(rendered,12);
    assert.equal(await page.locator('[data-release-group="directory"] .directory-enlarge').count(),0);
    await page.getByRole("button",{name:/Show more/}).waitFor();
    await directory.last().tap();
    const detail=page.locator(".directory-card-detail");
    await detail.getByRole("button",{name:"View full screen"}).tap();
    await enlarged.waitFor();
    const range=await page.evaluate(()=>{
      const view=window.__ec.LB();
      return {index:view.i,count:view.list.length};
    });
    assert.equal(range.index,rendered-1);
    assert(range.count>rendered);
    for(let index=range.index+1;index<range.count;index++){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let i=1;i<=4;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-i*30,y}]});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await page.waitForFunction(i=>window.__ec.LB().i===i&&!window.__ec.LB().slide,index);
    }
    await page.getByRole("button",{name:"Close enlarged card"}).tap();
    await page.locator(".lb").waitFor({state:"detached"});
    await detail.getByRole("button",{name:"Close card detail"}).tap();
    assert.equal(await directory.count(),rendered,"enlarged navigation should not expand the list");
    await open("#/new/printings","2026-12-18");
    await page.getByRole("heading",{name:/New Printings/i}).waitFor();
    assert.equal(await page.locator(".printing-row").filter({hasText:"SLD #2711"}).count(),1,
      "New Printings retains a legitimate 44-day-old release");
    await open("#/new/printings","2026-12-19");
    await page.getByRole("heading",{name:/New Printings/i}).waitFor();
    assert.equal(await page.locator(".printing-row").filter({hasText:"SLD #2711"}).count(),0,
      "new printings rotate out once they are 45 days old");
    await open("#/new/sl","2026-12-03");
    await page.getByText(/The Zeta Set/).first().waitFor();
    assert.equal(await page.getByText(/Lower Decks/).count(),0);
    const zetaId="secret_lair:chaos-vault:the-zeta-set-dec-9-window";
    const zeta=page.locator('[data-release-id="'+zetaId+'"]');
    await zeta.getByText("Pack and sale details",{exact:true}).click();
    await zeta.getByText(/Seven randomized cards per pack/).waitFor();
    await zeta.getByText(/second half of 2027/).waitFor();
    assert.match(await zeta.getByRole("link",{name:/Official sale update/}).getAttribute("href"),/an-update-on-the-zeta-set-sale$/);
    assert.equal(await zeta.getByText(/19\.92/).count(),0,"September price is not verified for the second window");
    assert.equal(await zeta.getByRole("checkbox").getAttribute("data-alert"),zetaId);
    for(const day of ["2026-12-08","2026-12-09","2026-12-31"]){
      await open("#/new/printings",day);
      assert.equal(await page.getByText(/SLZ #94/).count(),0,"old Zeta printing remains absent on "+day);
    }
    await open("#/new/sl","2026-12-09");
    await zeta.waitFor();

    await open("#/new/printings","2026-12-18");
    const single=page.locator(".printing-row").filter({hasText:"PMEI #2026-26"});
    await single.waitFor();
    assert.equal(await single.count(),1);
    await single.locator(".directory-card").tap();
    assert.equal(await page.locator(".directory-card-detail").getByText(/View printing in deck|Choose deck for printing/).count(),0,"no printing deck action renders in Card Viewer");
    await page.getByRole("button",{name:"Close card detail"}).tap();
    assert.equal(await page.getByText(/SLZ #94/).count(),0,"repeat sale must not re-date the September printing");
    await open("#/new/printings","2027-02-01");
    await page.getByRole("heading",{name:/New Printings/i}).waitFor();
    assert.equal(await page.getByText(/PMEI #2026-26/).count(),0);
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      state.decks.gandalf.pr["doctor-doom-king-of-latveria"]={set:"pmei",cn:"2026-26",finish:"foil"};
      localStorage.ec5=JSON.stringify(state);
    });
    await open("#/new/printings","2026-12-19");
    assert.equal(await page.getByText(/SLZ #94/).count(),0,"repeat sale must not re-date the September printing");
    assert.equal(await page.getByText(/PMEI #2026-26/).count(),0);
    await open("#/new/precons","2027-02-10");
    await page.getByText(/Merfolk Regiment/).first().waitFor();
    await open("#/new/precons","2027-03-08");
    await page.getByRole("tab",{name:"Commander Precons"}).waitFor();
    assert.equal(await page.getByText(/Merfolk Regiment/).count(),0);
    await open("#/cards","2027-04-08");
    await page.locator('[data-a="cxv"][data-v="upcoming"]').click();
    await page.getByText("Gargantos, the Endbringer",{exact:true}).first().waitFor();
    await open("#/cards","2027-04-09");
    assert.equal(await page.getByText("Gargantos, the Endbringer",{exact:true}).count(),0);
    const curated=structuredClone(require("../feed5.json"));
    const original=curated.precons[0];
    const latest={...original,id:"precon:qa:latest",deck:"Newest curated deck",released:"2027-02-03"};
    await open("#/new/precons","2027-02-04");
    await page.getByText(/Merfolk Regiment/).first().waitFor();
    await context.route("**/feed5.json?*",route=>route.fulfill({
      json:{...curated,generated:"2027-02-04T18:30:00Z",precons:[...curated.precons,latest]}
    }));
    await page.clock.setFixedTime(new Date("2027-02-04T18:31:00Z"));
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await page.getByText("Newest curated deck",{exact:true}).waitFor();
    console.log("Illustration groups, exact alternates, release dates, and curated refresh verified.");
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1});
