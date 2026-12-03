const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
    args: ["--no-sandbox"],
  });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await context.addInitScript(() => {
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
      const cold = Math.round(performance.now() - start);
      const first = await run(id);
      assert.equal(await score.getAttribute("data-score"), String(first.score));
      assert.match(await page.locator("main").innerText(), /Commander Bracket|Bracket/);
      assert(first.engine.comboCheckComplete === false);
      assert.deepEqual(Object.keys(first.roles).sort(), Object.keys(first.list).sort());
      const repeat = performance.now();
      await rerun.evaluate(button => button.click());
      await status("Analysis ready");
      const warm = Math.round(performance.now() - repeat);
      const second = await run(id);
      for (const key of ["key", "inputsKey", "roles", "engine"]) assert.deepEqual(second[key], first[key]);
      await page.getByRole("link", { name: "Find Upgrades" }).click();
      await page.getByText("Best Synergies", { exact: true }).waitFor();
      assert.match(await page.locator("main").innerText(), /Top [1-5] swaps|No swaps match/i);
      const featuredCuts = await page.locator('main .pair').evaluateAll(cards => cards.map(card => card.querySelector('figure')?.textContent.trim()).filter(Boolean));
      assert.equal(featuredCuts.length, new Set(featuredCuts).size);
      if (id === "gandalf") {
        await page.locator(".synergy-candidates summary").click();
        assert.equal(await page.locator(".synergy-candidates").getByText("Fateful Absence", { exact: true }).count(), 0);
      }
      const budget = page.locator("#upbudget");
      const focus = page.locator("#upgoal");
      await budget.selectOption("5");
      await focus.selectOption("interact");
      assert.equal(await budget.inputValue(), "5");
      assert.equal(await focus.inputValue(), "interact");
      assert.equal((await run(id)).at, second.at);
      console.log(JSON.stringify({ id, cold, warm, score: first.score, bracket: first.bracket,
        recordedRoles: Object.keys(first.roles).length, candidateCount: first.engine.synergyCandidates.length }));
      await budget.selectOption("");
      await focus.selectOption("all");
    }

    const before = await run("gandalf");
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
    await page.locator('[data-a="remove"][data-s="adeline-resplendent-cathar"]').click();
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
    await status("Analysis ready");
    assert.equal((await run("gandalf")).incomplete, true);
    await page.getByText(/cards analyzed.*Incomplete/).waitFor();
    assert.deepEqual(errors, []);
    console.log("Verified stale result rejection, failed load, repeated click, explicit plan, and partial Oracle results.");
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
