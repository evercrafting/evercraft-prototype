const {chooseUpgradeFilter,browseSynergies}=require("./support/upgrades-ui.cjs");
const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
    args: ["--no-sandbox"],
  });
  try {
    const context = await browser.newContext({ ...devices[process.env.EVERCRAFT_ANALYSIS_DEVICE || "iPhone 13"], viewport: { width: 390, height: 844 }, serviceWorkers: "block", reducedMotion: "reduce" });
    await context.addInitScript(() => {
      window.EvercraftAccount = {localAccess:()=>true};
      if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" }, profile: { name: "QA" } }));
    });
    let engineMode = "normal";
    let held;
    let oracleOffline = false;
    let rankRequests = 0;
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (oracleOffline && url.pathname.endsWith("/oracle-decks.json")) return route.abort();
      if (url.pathname.endsWith("/evercraft-ranks.bin")) {
        rankRequests++;
        if (engineMode === "offline") return route.abort();
        if (engineMode === "hold") { held = route; return; }
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const open = async hash => { await page.goto(base + hash); await page.reload(); };
    const run = id => page.evaluate(id => JSON.parse(localStorage.getItem("ec5")).decks[id].runs.filter(run => run.manual).at(-1), id);
    const status = text => page.getByRole("status").filter({ hasText: text }).first().waitFor();
    const score = page.locator("#anrating");
    const rerun = page.locator("#analysis-rerun");

    for (const id of ["gandalf", "kaalia", "gisa"]) {
      await open("#/analysis/" + id);
      const start = performance.now();
      await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
      await status("Analysis ready");
      assert.equal(await page.locator(".toast").filter({hasText:"Analysis ready"}).count(),0);
      assert.equal(await page.locator(".analysis-summary #analysis-completion").innerText(),"Analysis ready");
      if(id==="gisa")assert.match(await page.locator(".analysis-hero-plan strong").innerText(),/Aristocrats/);
      await page.getByRole("heading", { name: "Deck Composition" }).waitFor();
      assert.match(await page.locator("#anlands").innerText(), /lands \+ \d+ MDFC/);
      await page.getByRole("button", { name: /Assessed bracket/ }).click();
      assert.equal(await page.locator("#bracket h2").evaluate(heading => document.activeElement === heading), true);
      await page.getByText("All card roles", {exact:true}).click();
      const resources=page.locator(".analysis-role-group").filter({hasText:"Resources"});
      await resources.locator(":scope > summary").click();
      assert.equal(await resources.getAttribute("open"), "");
      const role=resources.locator(".analysis-role").first();
      await role.locator(":scope > summary").click();
      const card=role.locator("button[data-card]").first();
      await card.click();
      await page.locator(".viewer").waitFor();
      await page.keyboard.press("Escape");
      await page.locator(".viewer").waitFor({state:"hidden"});
      if(id==="gisa"){
        const synergy=page.locator(".analysis-synergy").filter({hasText:"Turn sacrifices into value"});
        assert.equal(await synergy.locator(".analysis-synergy-pair > div").count(),2);
        assert(await synergy.locator("button[data-card]").count()>=2);
      }
      await page.locator(".analysis-history-list").getByText("Latest analysis").waitFor();
      const prompt=page.getByRole("button",{name:"Dismiss feedback prompt"});
      if(await prompt.isVisible())await prompt.click();
      const credits=page.getByText("About & Credits",{exact:true});
      await credits.click();
      await page.locator(".analysis-credits .legal").waitFor();
      await credits.click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      const cold = Math.round(performance.now() - start);
      const first = await run(id);
      assert.equal(first.engine.scoreEvidence.version,"plan-3.0.0");
      if (id === "gisa") {
        await page.evaluate(() => {
          const state = JSON.parse(localStorage.ec5);
          const deck = state.decks.gisa;
          const older = structuredClone(deck.runs.at(-1));
          older.engine.scoreEvidence.version = "plan-2.1.0";
          older.at -= 2000;
          deck.runs.push(older);
          localStorage.ec5 = JSON.stringify(state);
        });
        await open("#/analysis/gisa");
        await page.getByText(/The score model was updated/).waitFor();
        assert.equal(await score.count(),0);
        await page.getByRole("button",{name:"Analyze again"}).click();
        await status("Analysis ready");
        await page.getByText("Earlier analyses", {exact:true}).click();
        await page.getByText(/Earlier score model/).waitFor();
      }
      assert.equal(await score.getAttribute("data-score"), String(first.score));
      const scoreParts = page.locator("#analysis-scores");
      assert.equal(await scoreParts.locator("meter").count(), 6);
      assert.equal(await page.locator("#analysis-insights h2").count(), 1);
      assert.match(await page.locator(".analysis-opening").innerText(), /before mulligans/);
      assert.equal(await page.getByRole("navigation", {name:"Analysis sections"}).count(),0);
      await page.getByRole("heading", {name:"Bracket & Combo Checks"}).waitFor();
      const method = page.getByRole("button", { name: "How it’s scored" });
      await method.click();
      const breakdown = page.locator(".sheet");
      await breakdown.getByRole("heading", { name: "Opening mana" }).waitFor();
      assert.equal(await breakdown.locator("meter").count(), 6);
      assert.match(await breakdown.innerText(), /99-card library/);
      assert.match(await breakdown.innerText(), /Zero or one land option/);
      assert.match(await breakdown.innerText(), /Commander Bracket is assessed separately/);
      await breakdown.getByRole("button", { name: "Close", exact: true }).click();
      await method.click();
      assert.equal(await breakdown.locator("meter").count(), 6);
      await page.keyboard.press("Escape");
      await breakdown.waitFor({ state: "hidden" });
      assert.match(await page.locator("main").innerText(), /Commander Bracket|Bracket/);
      assert(first.engine.comboCheckComplete === false);
      const comboCoverage = page.getByText(/Partial coverage: 8 Commander Spellbook variants/);
      await page.getByText("Reviewed combo setups", { exact: true }).click();
      await comboCoverage.waitFor();
      if (id === "gandalf" && process.env.EVERCRAFT_QA_SCREENSHOT) {
        await comboCoverage.scrollIntoViewIfNeeded();
        await page.screenshot({ path: process.env.EVERCRAFT_QA_SCREENSHOT });
      }
      assert.deepEqual(Object.keys(first.evidence.cards).sort(), Object.keys(first.list).sort());
      if (id === "gandalf") {
        await page.evaluate(() => {
          const state = JSON.parse(localStorage.ec5);
          state.decks.gandalf.pr["gandalf-the-white"] = {
            id: "audit-printing", set: "ltr", set_name: "The Lord of the Rings",
            cn: "442", finish: "foil",
          };
          localStorage.ec5 = JSON.stringify(state);
        });
        await page.reload();
        assert.equal(await score.getAttribute("data-score"), String(first.score));
      const method = page.getByRole("button", { name: "How it’s scored" });
      await method.click();
      const breakdown = page.locator(".sheet");
      await breakdown.getByRole("heading", { name: "Opening mana" }).waitFor();
      assert.equal(await breakdown.locator("meter").count(), 6);
      assert.match(await breakdown.innerText(), /99-card library/);
      assert.match(await breakdown.innerText(), /Zero or one land option/);
      assert.match(await breakdown.innerText(), /Commander Bracket is assessed separately/);
      await breakdown.getByRole("button", { name: "Close", exact: true }).click();
      await method.click();
      assert.equal(await breakdown.locator("meter").count(), 6);
      await page.keyboard.press("Escape");
      await breakdown.waitFor({ state: "hidden" });
        assert.equal((await run(id)).inputsKey, first.inputsKey);
      }
      const repeat = performance.now();
      await rerun.evaluate(button => button.click());
      await status("Analysis ready");
      const warm = Math.round(performance.now() - repeat);
      const second = await run(id);
      for (const key of ["key", "inputsKey", "evidence", "engine", "recommendations"]) assert.deepEqual(second[key], first[key]);
      await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
      await page.getByText("Best Synergies", { exact: true }).waitFor();
      assert.match(await page.locator("main").innerText(), /Recommended upgrades|No checked swaps|No upgrades passed/i);
      const featuredCuts = await page.locator('main .pair .swap-remove figcaption b').allTextContents();
      assert(featuredCuts.length<=5);
      const featuredAdds=await page.locator('main .pair .swap-add figcaption b').allTextContents();
      assert.equal(featuredAdds.length,new Set(featuredAdds).size);
      assert(first.engine.recommendationCatalogCount>30000);
      assert(first.engine.synergyFits.length>24);
      if (id === "gandalf") {
        assert.equal(await page.locator(".up-synergy-grid li").count(),3);
        const browse=await browseSynergies(page),rows=browse.locator("li");
        assert.equal(await rows.count(),12);
        const load=browse.getByRole("button",{name:"Load more synergies",exact:true});
        await load.focus();await load.press("Enter");
        assert.equal(await rows.count(),24);
        await browse.getByRole("searchbox").fill("Fateful Absence");
        assert.doesNotMatch((await rows.allTextContents()).join(" "), /doubles the tokens/i);
        await browse.getByRole("button",{name:"Close",exact:true}).click();
        assert(!(await page.locator('main .pair .swap-remove figcaption b').allTextContents()).includes("Galadriel's Dismissal"));
      }
      await chooseUpgradeFilter(page,"budget","5");
      await chooseUpgradeFilter(page,"focus","interact");
      assert.equal(await page.locator("#upbudget b").innerText(),"Up to $5");
      assert.equal(await page.locator("#upgoal b").innerText(),"Stronger Interaction");
      for(const price of await page.locator(".swap-add figcaption").allTextContents()){
        const amount=price.match(/\$([\d.]+)/);
        assert(amount&&Number(amount[1])<=5,price);
      }
      assert.equal((await run(id)).at, second.at);
      console.log(JSON.stringify({ id, cold, warm, score: first.score, bracket: first.bracket,
        recordedRoles: Object.keys(first.evidence.cards).length, candidateCount: first.engine.synergyCandidates.length }));
      await chooseUpgradeFilter(page,"budget","");
      await chooseUpgradeFilter(page,"focus","all");
    }

    const before = await run("gandalf");
    engineMode = "hold";
    await open("#/deck/gandalf");
    await page.locator("#ovan").tap();
    await page.waitForURL("**/#/analysis/gandalf");
    const pending=page.getByRole("heading",{name:"EverCraft Score",exact:true});
    await pending.waitFor();
    assert.equal(await page.getByRole("heading",{name:"Analyzing deck",exact:true}).count(),0);
    assert.equal(await page.locator(".analysis-entering").evaluate(el=>getComputedStyle(el).animationName),"none");
    for (let i = 0; i < 300 && !held; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert(held,"the Analysis screen is visible while the score data request is held");
    assert.deepEqual(await run("gandalf"),before);
    await held.abort();
    held=undefined;
    await status("Couldn’t load the scoring engine");
    assert.equal(await rerun.isEnabled(),true);

    engineMode = "offline";
    await open("#/analysis/gandalf");
    await rerun.click();
    await status("Couldn’t load the scoring engine");
    assert.deepEqual(await run("gandalf"), before);
    assert.equal(await rerun.isEnabled(), true);

    engineMode = "hold";
    await rerun.click();
    await rerun.locator("span").filter({ hasText: "Analyzing" }).waitFor();
    for (let i = 0; i < 300 && !held; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert(held, "rank request was intercepted");
    const beforeRepeat = rankRequests;
    await rerun.evaluate(button => button.click());
    assert.equal(rankRequests, beforeRepeat);
    const originalCards = before.list;
    await page.evaluate(() => { location.hash = "#/list/gandalf"; });
    await page.locator('button[data-card="adeline-resplendent-cathar"]').first().click();
    await page.locator(".viewer [data-a=card-quick-open]").click();
    await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).click();
    await page.locator('#ubsave').evaluate(button => button.click());
    await page.waitForFunction(() => !JSON.parse(localStorage.getItem("ec5")).decks.gandalf.cards["adeline-resplendent-cathar"]);
    engineMode = "normal";
    await held.continue();
    await status("The deck changed during analysis");
    assert.deepEqual(await run("gandalf"), before);
    await context.addInitScript(cards => {
      if (sessionStorage.getItem("analysis-restore")) return;
      const state = JSON.parse(localStorage.getItem("ec5"));
      Object.assign(state.decks.gandalf, { cards, plan: "stax", planOk: true, status: "complete" });
      localStorage.setItem("ec5", JSON.stringify(state));
      sessionStorage.setItem("analysis-restore", "1");
    }, originalCards);
    await open("#/analysis/gandalf");
    await page.locator("#astl.stale").waitFor();
    await page.locator('#ovan').click();
    await status("Analysis ready");
    const latest = await run("gandalf");
    assert.equal(latest.engine.plan.id, "stax");
    assert.notEqual(latest.inputsKey, before.inputsKey);

    oracleOffline = true;
    await open("#/analysis/gandalf");
    await rerun.click();
    await status("Card data was incomplete");
    assert.deepEqual(await run("gandalf"),latest);
    oracleOffline=false;
    await rerun.click();
    await status("Analysis ready");
    assert.equal((await run("gandalf")).incomplete,false);
    assert.deepEqual(errors, []);
    console.log("Verified stale result rejection, failed load, repeated click, explicit plan, and partial Oracle results.");
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
