const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");
const token = require("./fixtures/mechanic-tokens.json")["Ellivere of the Wild Court"].tokens[0];

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices[useWebKit ? "iPhone SE" : "iPhone 13"],
      serviceWorkers: "block", reducedMotion: "reduce" });
    await useLocalLibrary(context, "Token Search QA");
    const searches = [];
    let releaseHeld;
    await context.route(url => url.origin !== new URL(base).origin, async route => {
      const url = new URL(route.request().url());
      const query = url.searchParams.get("q");
      if (url.hostname !== "api.scryfall.com" || url.pathname !== "/cards/search" || !query?.startsWith("t:token ")) return route.abort();
      searches.push(query);
      if (query === "t:token Held") await new Promise(resolve => { releaseHeld = resolve; });
      return route.fulfill({ json: { data: [token] }, headers: { "Access-Control-Allow-Origin": "*" } }).catch(() => {});
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(base + "#/play/gandalf");
    await page.getByRole("button", { name: "Draw seven", exact: true }).tap();
    await page.getByRole("button", { name: "Keep 7", exact: true }).tap();
    await page.getByRole("heading", { name: "Goldfish table" }).waitFor();
    const deckCards = () => page.evaluate(() => JSON.parse(localStorage.ec5).decks.gandalf.cards);
    const saved = await deckCards();
    const tray = page.locator('[data-playtest-detail="tokens"]');
    await tray.locator("summary").tap();
    const input = tray.locator("#tkq");
    const results = tray.locator("#tkres");
    await input.fill("Held");
    await results.getByText("Searching tokens…", { exact: true }).waitFor();
    const started = Date.now();
    while (!releaseHeld && Date.now() - started < 5000) await new Promise(resolve => setTimeout(resolve, 15));
    assert(releaseHeld, "the held request must reach the fixture");
    await input.clear();
    releaseHeld();
    await page.waitForTimeout(450);
    const staleResults = await results.locator("li").count();

    const currentResponse = page.waitForResponse(response =>
      new URL(response.url()).searchParams.get("q") === "t:token Virtuous");
    await input.fill("Virtuous");
    await currentResponse;
    await results.getByRole("button", { name: /Virtuous/ }).tap();
    await page.getByLabel(token.name + " token", { exact: true }).waitFor();
    assert.deepEqual(searches, ["t:token Held", "t:token Virtuous"]);
    await input.evaluate(element => {
      element.value = "Leave before debounce";
      element.dispatchEvent(new Event("input", { bubbles: true }));
      location.hash = "#/list/gandalf";
    });
    await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
    await page.waitForTimeout(1150);
    const detachedRequests = searches.filter(query => query === "t:token Leave before debounce").length;
    assert.deepEqual({ staleResults, detachedRequests }, { staleResults: 0, detachedRequests: 0 });
    assert.deepEqual(await deckCards(), saved, "a Playtest token never edits the saved deck");
    console.log("Zero stale results after clearing, zero requests for a detached search, and one simulated token without deck edits.");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
