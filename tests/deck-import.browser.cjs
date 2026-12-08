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
const tokenArt = "https://cards.scryfall.io/normal/import-token.png";
const token = card("Imported Test Token", { id: "import-token", type_line: "Token Artifact", image_uris: { normal: tokenArt } });
const signet = card("Arcane Signet", { set: "eld", collector_number: "331", finishes: ["nonfoil", "foil"],
  all_parts: [{ id: token.id, name: token.name, type_line: token.type_line, component: "token" }] });

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width, height: 844 }, serviceWorkers: "block" });
      await context.addInitScript(() => {
        window.EvercraftAccount = { localAccess: () => true };
        if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } }));
      });
      let offline = true;
      let hold;
      let tokenArtRequests = 0;
      await context.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin) return route.continue();
        if (url.pathname === "/cards/collection") {
          const ids = route.request().postDataJSON().identifiers;
          if (hold && ids.some(id => id.set === "snc")) return hold(route);
          if (offline) return route.abort();
          const data = [];
          if (ids.some(entry => entry.id === token.id)) data.push(token);
          if (ids.some(entry => entry.name === giada.name)) data.push(giada);
          if (ids.some(entry => entry.set === "eld" && entry.collector_number === "331")) data.push(signet);
          return route.fulfill({ json: { data } });
        }
        if (url.href === tokenArt) {
          tokenArtRequests++;
          return route.fulfill({ path: require("node:path").join(__dirname, "../icon-192.png") });
        }
        if (url.pathname === "/cards/named") return route.fulfill({ status: 404, json: { object: "error" } });
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await page.goto(base + "#/decks");
      await page.getByRole("button", { name: "New Deck", exact: true }).tap();
      await page.getByRole("button", { name: /Import decklist/ }).tap();
      const input = page.getByLabel("Paste your decklist", { exact: true });
      assert.equal(await input.evaluate(element => getComputedStyle(element).fontSize), "16px");
      const check = page.getByRole("button", { name: "Import Deck", exact: true });
      const list = "1 Giada, Font of Hope (Commander)\n101x Plains\n1 Arcane Signet (ELD) 331 *F*\nSideboard (1)\n1 Invented Sideboard Card";
      await input.fill(list);
      await check.tap();
      await page.getByText("Card lookup interrupted", { exact: true }).waitFor();
      assert.equal(await input.inputValue(), list);

      offline = false;
      await page.getByRole("button", { name: "Retry lookup" }).tap();
      await page.waitForURL(/#\/list\/i/);
      await page.getByRole("button", { name: "Add Cards", exact: true }).waitFor();
      await page.locator('[data-token-name="Imported Test Token"] img').waitFor({ state: "attached" });
      await page.waitForFunction(() => performance.getEntriesByName("https://cards.scryfall.io/normal/import-token.png").length);
      assert.ok(tokenArtRequests > 0, "start token art loading without opening or scrolling to Tokens");
      const draftId = await page.evaluate(() => location.hash.split("/")[2]);
      await page.goto(base + "#/import");
      await input.fill(list.replace("101x", "98x"));
      assert.equal(await page.getByRole("button", { name: "Import as draft" }).count(), 0);
      await check.tap();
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
      await page.getByRole("button",{name:"Scan cards",exact:true}).tap();
      const scanner=page.getByRole("dialog",{name:"Scan a card"});
      await scanner.getByText("100 / 100 cards saved",{exact:true}).waitFor();
      await scanner.getByRole("button",{name:"Review deck"}).tap();
      await scanner.waitFor({state:"detached"});

      await page.goto(base + "#/import");
      await input.fill("1 Giada, Font of Hope\n249 Plains");
      await check.tap();
      await page.getByRole("button", { name: "Giada, Font of Hope", exact: true }).tap();
      await page.waitForURL(/#\/list\/i/);
      await page.getByRole("button", { name: "Add Cards", exact: true }).waitFor();
      const large = await page.evaluate(() => JSON.parse(localStorage.getItem("ec5")).decks[location.hash.split("/")[2]]);
      assert.equal(large.status, "draft");
      assert.equal(Object.values(large.cards).reduce((total, count) => total + count), 250);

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
      console.log(width + "px: New Deck entry, direct editor import, 103 and 250 card drafts, exact foil, lookup retry, and stale-result protection verified");
      await context.close();
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
