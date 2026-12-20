const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, devices, webkit } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");
const printing = require("./fixtures/viewer-printings.json").find(card => card.set === "fic");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL;
  const baseline = process.argv.includes("--baseline");
  const browser = await (process.env.EVERCRAFT_QA_ENGINE === "webkit"
    ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT })
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await useLocalLibrary(context, "Cross-system QA");
    await context.route(url => url.origin !== new URL(base).origin, route => {
      const url = new URL(route.request().url());
      if (url.origin === "https://cards.scryfall.io")
        return route.fulfill({ path: path.resolve(__dirname, "../img/sol-ring.webp"), contentType: "image/webp" });
      if (url.origin === "https://api.scryfall.com" && url.pathname === "/cards/search" &&
          url.searchParams.get("q")?.includes(printing.oracle_id))
        return route.fulfill({ json: { data: [printing], has_more: false } });
      return route.abort();
    });

    await context.route(url => url.origin === new URL(base).origin && url.pathname === "/app.js", async route => {
      const response = await route.fetch();
      const source = await response.text(), marker = "Gn(),markLocalShell()";
      assert.equal(source.split(marker).length, 2);
      await route.fulfill({ response, body: source.replace(marker,
        "window.consistencyQA={upgradeEvidenceCard,matchesUpgradeFilters};\n" + marker) });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(base + "#/list/gisa");
    await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.ec5);
      const sample = state.decks.gisa;
      state.decks.consistency = { ...sample, id: "consistency", name: "Disposable consistency deck", kind: "built",
        cards: { "ghoulcaller-gisa": 1, "sol-ring": 1, swamp: 6 }, pr: {}, runs: [] };
      localStorage.ec5 = JSON.stringify(state);
    });
    await page.reload();
    const go = screen => page.evaluate(screen => { location.hash = "#/" + screen + "/consistency"; }, screen);
    const button = name => page.getByRole("button", { name, exact: true });
    const hand = page.locator(".pt-hand .pt-c");
    const ringArt = page.locator('.pt-hand .pt-c[aria-label="Sol Ring"] img');
    await go("play");
    await button("Draw seven").tap();
    await page.waitForFunction(() => document.querySelectorAll(".pt-hand .pt-c").length === 7 &&
      !document.querySelector(".pt-dealing"));
    const originalArt = await ringArt.getAttribute("src");
    await button("Keep 7").tap();
    await button("Lose 1 life").tap();

    await go("list");
    await page.locator("#g-sol-ring button.open").tap();
    await page.getByRole("dialog", { name: "Card viewer" }).getByRole("button", { name: /Change printing/ }).tap();
    await page.locator('[data-pid="'+printing.id+'"]').tap();
    await page.locator('[data-fin="foil"]').tap();
    await button("Use this printing").tap();
    await button("Close and return").tap();
    await page.locator("#ubsave").tap();
    const saved = () => page.evaluate(() => JSON.parse(localStorage.ec5).decks.consistency);
    assert.equal((await saved()).pr["sol-ring"].id, printing.id);
    assert.equal((await saved()).pr["sol-ring"].finish, "foil");

    await go("play");
    await page.getByRole("heading", { name: "Goldfish table" }).waitFor();
    assert.equal(await hand.count(), 7);
    assert.equal(await page.locator(".pt-stats dd").last().innerText(), "39");
    const returnedArt = await ringArt.getAttribute("src");

    await go("list");
    await page.locator("#g-swamp button.open").tap();
    await button("Remove a copy").tap();
    await button("Close and return").tap();
    await page.locator("#ubsave").tap();
    assert.equal((await saved()).cards.swamp, 5);
    await go("play");
    await page.locator(".pt-workspace").waitFor();
    const redealt = await hand.count();
    const quotes = await page.evaluate(() => {
      const { upgradeEvidenceCard, matchesUpgradeFilters } = window.consistencyQA;
      const legacy = upgradeEvidenceCard({ name: "Sol Ring" });
      const card = upgradeEvidenceCard({ name: "Sol Ring", price: null });
      return { legacy: legacy.usd, snapshot: card.usd,
        withinBudget: matchesUpgradeFilters({ inC: card, engine: true },{ budget: 100, goal: "all" }) };
    });
    console.log(JSON.stringify({ keptPreviousArt: returnedArt === originalArt, showedSelectedPrinting: returnedArt.includes(printing.id), oldHandRemaining: redealt, quotes }));
    if (!baseline) {
      assert.match(returnedArt, new RegExp(printing.id), "Playtest uses the same saved foil edition as Decklist");
      assert(quotes.legacy > 0, "older runs without a recorded market field retain their compatibility fallback");
      assert.equal(quotes.snapshot, null);
      assert.equal(quotes.withinBudget, false);
      assert.equal(redealt, 0, "composition changes discard only the running simulation");
      assert.equal(await page.locator(".pt-stats dd").first().innerText(), "6");
      await page.getByText("Your deck changed. Draw a new opening hand.").waitFor();
      assert.equal((await saved()).pr["sol-ring"].id, printing.id);
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
