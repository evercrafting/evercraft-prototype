const assert = require("node:assert/strict");
const {createHash}=require("node:crypto");
const bundledBytes=require("node:fs").readFileSync(require.resolve("../rules5.json"));
const bundledDigest=createHash("sha256").update(bundledBytes).digest("hex");
const syntheticNewer=JSON.stringify({...JSON.parse(bundledBytes),date:"2026-12-03",effective:"December 3, 2026",sha256:"a".repeat(64)});
const newerDigest=createHash("sha256").update(syntheticNewer).digest("hex");
const {chromium, devices} = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const bundled = require("../rules5.json");
const card = require("./fixtures/viewer-printings.json")[0];
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8257/";

(async () => {
  const browser = await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try {
    for (const remote of ["valid", "offline", "older"]) {
      const context = await browser.newContext({...devices["iPhone 13"], timezoneId:"America/Chicago", serviceWorkers:"block"});
      await context.addInitScript(() => {
        window.__EC5_LOCAL_DECK_MODE=true;
        localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
        if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"Rules QA"}});
      });
      let sourceDate="2026-11-06";
      let offlineAfterLoad=false;
      let rulesRequests=0;
      await context.route(url => url.origin !== new URL(base).origin, route => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/rules-data/rules.json")) {
          rulesRequests++;
          if(remote==="offline"||offlineAfterLoad)return route.abort();
          if(remote==="valid"&&sourceDate==="2026-12-03")return route.fulfill({body:syntheticNewer,contentType:"application/json"});
          const date = remote === "older" ? "2026-10-01" : sourceDate;
          const effective=sourceDate==="2026-11-06"?bundled.effective:"December 3, 2026";
          return route.fulfill({json:{...bundled,date,effective,
            sha256:sourceDate==="2026-11-06"?bundled.sha256:"a".repeat(64)}});
        }
        if(url.pathname.endsWith("/rules-data/status.json")){
          if(remote==="offline"||offlineAfterLoad)return route.abort();
          const sha256=remote==="older"?"b".repeat(64):sourceDate==="2026-11-06"?bundled.sha256:"a".repeat(64);
          return route.fulfill({json:{sha256,effective:sourceDate==="2026-12-03"?"December 3, 2026":bundled.effective,
            checkedAt:new Date().toISOString(),
            ...(remote==="valid"?{artifactSha256:sourceDate==="2026-12-03"?newerDigest:bundledDigest}:{})}});
        }
        if(url.hostname==="api.scryfall.com"){
          if(url.pathname==="/cards/search")return route.fulfill({json:{data:[card]}});
          if(remote==="valid" && (url.pathname==="/cards/"+card.id || url.pathname==="/cards/"+card.set+"/"+card.collector_number)){
            return route.fulfill({json:{...card,oracle_text:"Oracle fixture: sacrifice a creature."}});
          }
        }
        return route.abort();
      });
      const page = await context.newPage();
      await page.goto(base + "#/tools/ask");
      const answer = page.locator("#rans");
      async function ask(question, heading) {
        await page.locator("#rqq").fill(question);
        await page.getByRole("button", {name:"Ask",exact:true}).tap();
        await answer.getByText(heading,{exact:true}).waitFor();
      }
      await ask("CR 704.5f","Official rule 704.5f");
      assert.equal((await answer.innerText()).includes("Saved copy used"), remote !== "valid");
      await ask("What is deathtouch?","Official glossary · Deathtouch");
      await ask("My blocker has deathtouch. Does the trample attacker assign one damage?",
        "Interaction not resolved");
      assert.match(await answer.innerText(), /Related references/i);

      if(remote==="valid"){
        for(const [question,rule] of [
          ["Two replacement effects apply to my creature. Who chooses which applies first?","616.1"],
          ["Does a creature die from zero toughness before the next player can respond?","704.5f"]
        ]){
          await ask(question,"Interaction not resolved");
          assert((await answer.locator(".srcs summary").allTextContents()).some(text=>text.startsWith("CR "+rule+" ·")));
        }
      }
      await page.locator("#rq").fill(card.name);
      await page.locator('#rres [data-a="rpick"]').filter({hasText:card.name}).tap();
      await ask("What happens when I sacrifice a creature?","Interaction not resolved");
      assert.match(await answer.innerText(), /Couldn’t check published rulings for Phyrexian Altar/);
      await answer.getByText(card.name,{exact:true}).tap();
      assert.equal((await answer.innerText()).includes("Oracle fixture:"),remote==="valid");
      assert.equal((await answer.innerText()).includes("Saved card text"),remote!=="valid");
      if(remote==="valid"){
        assert.match(await answer.innerText(),/Wizards checked/);
        assert.equal(rulesRequests,0);
        await page.locator("[data-a=rdel]").tap();
        sourceDate="2026-12-03";
        const now=Date.now();
        await page.clock.setFixedTime(new Date(now+16*60*1000));
        await ask("CR 704.5f","Official rule 704.5f");
        assert.match(await answer.innerText(),/Effective December 3, 2026/);
        assert.match(await answer.innerText(),/Wizards checked/);
        offlineAfterLoad=true;
        await page.clock.setFixedTime(new Date(now+32*60*1000));
        await ask("CR 704.5f","Official rule 704.5f");
        assert.match(await answer.innerText(),/Effective December 3, 2026/);
        assert.match(await answer.innerText(),/Saved copy used/);
        assert.equal(rulesRequests,2);
        await page.reload();
        await ask("CR 704.5f","Official rule 704.5f");
        assert.match(await answer.innerText(),/Effective December 3, 2026/);
        assert.match(await answer.innerText(),/Saved copy used/);
      }
      await context.close();
    }
    console.log("Rules lookup, interaction fallback, missing card rulings, and snapshot fallback passed.");
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error);process.exitCode=1});
