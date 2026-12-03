const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", timezoneId: "America/Chicago" });
    await context.route("**/*", route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    await context.addInitScript(()=>{
      if (!localStorage.ec5) localStorage.ec5=JSON.stringify({session:{name:"QA"},prefs:{cxView:"printings"}});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    let navigation=0;
    async function open(route,date) {
      await page.clock.setFixedTime(new Date(date+"T18:00:00Z"));
      await Promise.all([page.waitForResponse(response=>response.url().includes("feed5.json")&&response.ok()),page.goto(base+"?qa="+date+"&visit="+(++navigation)+route)]);
    }
    await page.clock.setFixedTime(new Date("2026-12-03T18:00:00Z"));
    await page.goto(base+"#/decks");
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      state.prefs.cxView="printings";
      state.cardDB??={};
      state.decks??={};
      state.decks.gandalf??={id:"gandalf",name:"QA Deck",kind:"built",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"arcane-signet":1},pr:{},notes:[],runs:[]};
      state.decks.gandalf.pr??={};
      state.cardDB["doctor-doom-king-of-latveria"]={s:"doctor-doom-king-of-latveria",n:"Doctor Doom, King of Latveria",oid:"9c9cd0fd-bfe9-409c-a9a9-146f5f4a2ef4",set:"msc",cn:"6",tl:"Legendary Creature",ci:["B","U","R"]};
      state.decks.gandalf.cards["doctor-doom-king-of-latveria"]=1;
      state.decks.gandalf.cards["austere-command"]=1;
      state.decks.gandalf.pr["doctor-doom-king-of-latveria"]={set:"msc",cn:"6",finish:"nonfoil"};
      state.decks["qa-second-printing-deck"]={
        ...structuredClone(state.decks.gandalf),id:"qa-second-printing-deck",name:"QA Second Printing Deck",kind:"built"
      };
      state.decks["qa-second-printing-deck"].pr["doctor-doom-king-of-latveria"]={set:"pmei",cn:"2026-26",finish:"foil"};
      localStorage.ec5=JSON.stringify(state);
    });
    await open("#/new/printings","2026-12-03");
    await page.getByRole("heading",{name:/New Printings/i}).waitFor();
    assert.equal(await page.getByText(/PMEI #2026-26/).count(),0);
    assert.equal(await page.getByText(/SLZ #94/).count(),0);
    const grouped=page.locator(".printing-row").filter({hasText:"TRC #485"});
    await grouped.getByText(/In \d+ decks/).waitFor();
    assert.equal(await grouped.count(),1);
    await grouped.getByRole("button",{name:/TRC #485/}).tap();
    const chooser=page.locator(".sheet").filter({hasText:"Choose a deck"});
    const target=chooser.getByRole("link",{name:"QA Second Printing Deck"});
    const destination=new URL(await target.getAttribute("href"),base);
    assert.match(destination.hash,/^#\/list\/qa-second-printing-deck\/c\/arcane-signet\?/);
    assert.match(destination.hash,/set=trc&cn=485/i);
    await chooser.getByRole("button",{name:"Close",exact:true}).tap();
    assert.equal(await page.locator(".printing-row").filter({hasText:"TRC #213"}).count(),1);
    assert.equal(await page.locator(".printing-row").filter({hasText:"TRC #418"}).count(),1);
    await open("#/cards","2026-12-03");
    await page.locator(".printing-row").filter({hasText:"TRC #485"}).first().waitFor();
    assert.equal(await page.locator(".printing-row").filter({hasText:"TRC #485"}).count(),1);
    await open("#/new/sl","2026-12-03");
    await page.getByText(/The Zeta Set/).first().waitFor();
    assert.equal(await page.getByText(/Lower Decks/).count(),0);
    await open("#/new/printings","2026-12-18");
    const single=page.locator(".printing-row").filter({hasText:"PMEI #2026-26"});
    await single.waitFor();
    assert.equal(await single.count(),1);
    assert.match(await single.getByRole("link").getAttribute("href"),/^#\/list\/gandalf\//);
    await page.getByText(/SLZ #94/).first().waitFor();
    await open("#/new/printings","2027-02-01");
    await page.getByRole("heading",{name:/New Printings/i}).waitFor();
    assert.equal(await page.getByText(/PMEI #2026-26/).count(),0);
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      state.decks.gandalf.pr["doctor-doom-king-of-latveria"]={set:"pmei",cn:"2026-26",finish:"foil"};
      localStorage.ec5=JSON.stringify(state);
    });
    await open("#/new/printings","2026-12-19");
    await page.getByText(/SLZ #94/).first().waitFor();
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
    console.log("Future reprints, release activation, exact owned printing, Secret Lair and precon expiry verified");
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1});
