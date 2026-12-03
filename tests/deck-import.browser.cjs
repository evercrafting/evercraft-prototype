const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

function card(name, overrides = {}) {
  return {
    id: name, oracle_id: name, name, type_line: "Artifact", set: "lci", set_name: "Lost Caverns of Ixalan",
    collector_number: "1", finishes: ["nonfoil"], legalities: { commander: "legal" },
    mana_cost: "", cmc: 0, oracle_text: "", color_identity: [], prices: {}, ...overrides,
  };
}

const giada = card("Giada, Font of Hope", { type_line: "Legendary Creature — Angel", color_identity: ["W"] });
const signet = card("Arcane Signet", { set: "eld", collector_number: "331", finishes: ["nonfoil", "foil"] });

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width, height: 844 }, serviceWorkers: "block" });
      await context.addInitScript(() => {
        if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } }));
      });
      let offline = true;
      let hold;
      await context.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin) return route.continue();
        if (url.pathname === "/cards/collection") {
          if (hold) return hold(route);
          if (offline) return route.abort();
          const ids = route.request().postDataJSON().identifiers;
          const data = [];
          if (ids.some(entry => entry.name === giada.name)) data.push(giada);
          if (ids.some(entry => entry.set === "eld" && entry.collector_number === "331")) data.push(signet);
          return route.fulfill({ json: { data } });
        }
        if (url.pathname === "/cards/named") return route.fulfill({ status: 404, json: { object: "error" } });
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await page.goto(base + "#/import");
      const input = page.getByLabel("Paste your decklist", { exact: true });
      assert.equal(await input.evaluate(element => getComputedStyle(element).fontSize), "16px");
      const check = page.getByRole("button", { name: "Check decklist" });
      const list = "1 Giada, Font of Hope (Commander)\n101x Plains\n1 Arcane Signet (ELD) 331 *F*\nSideboard (1)\n1 Invented Sideboard Card";
      await input.fill(list);
      await check.tap();
      await page.getByText("Card lookup interrupted", { exact: true }).waitFor();
      assert.equal(await input.inputValue(), list);

      offline = false;
      await page.getByRole("button", { name: "Retry lookup" }).tap();
      await page.getByRole("button", { name: "Import as draft" }).waitFor();
      assert.match(await page.locator("#pprev").innerText(), /103[\s\S]*Giada, Font of Hope[\s\S]*1 card outside the main deck excluded/);

      await page.getByRole("button", { name: "Import as draft" }).tap();
      await page.waitForURL(/#\/list\/i/);
      const draftId = await page.evaluate(() => location.hash.split("/")[2]);
      await page.goto(base + "#/import");
      await input.fill(list.replace("101x", "98x"));
      assert.equal(await page.getByRole("button", { name: "Import as draft" }).count(), 0);
      await check.tap();
      await page.getByRole("button", { name: "Import deck", exact: true }).tap();
      await page.waitForURL(/#\/list\/i/);
      const stored = await page.evaluate(() => {
        const state = JSON.parse(localStorage.getItem("ec5"));
        return state.decks[location.hash.split("/")[2]];
      });
      const draft = await page.evaluate(id => JSON.parse(localStorage.getItem("ec5")).decks[id], draftId);
      assert.equal(draft.status, "draft");
      assert.equal(Object.values(draft.cards).reduce((total, count) => total + count), 103);
      assert.equal(stored.status, "complete");
      assert.equal(Object.values(stored.cards).reduce((total, count) => total + count), 100);
      assert.deepEqual(stored.cmd, ["giada-font-of-hope"]);
      assert.equal(stored.pr["arcane-signet"].finish, "foil");
      assert.equal(stored.pr["arcane-signet"].cn, "331");
      assert.deepEqual(stored.runs, []);

      await page.goto(base + "#/import");
      await input.fill("1 Giada, Font of Hope [Commander] (SNC) 14\n99 Plains");
      let release;
      let requestStarted;
      const observed = new Promise(resolve => { requestStarted = resolve; });
      hold = route => {
        requestStarted();
        return new Promise(resolve => {
          release = () => route.fulfill({ json: { data: [giada] } }).then(resolve);
        });
      };
      await check.tap();
      await observed;
      await input.fill("1 Sol Ring");
      await release();
      assert.equal(await page.locator("#pprev").innerText(), "");
      assert.equal(await input.inputValue(), "1 Sol Ring");
      console.log(width + "px: commander annotations, lookup retry, draft count, exact foil, save, and stale-result protection verified");
      await context.close();
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
