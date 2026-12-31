const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices[useWebKit ? "iPhone SE" : "Pixel 7"],
      serviceWorkers: "block", reducedMotion: "reduce" });
    await useLocalLibrary(context, "Security QA");
    let cardRequests = 0;
    await context.route(url => url.origin !== new URL(base).origin, route => {
      if (new URL(route.request().url()).hostname !== "api.scryfall.com") return route.abort();
      cardRequests++;
      return route.fulfill({ json: { data: [] }, headers: { "Access-Control-Allow-Origin": "*" } });
    });
    const preview = {
      status: "list_pending", set: { code: "qa", name: "QA Set" }, released: "2027-02-04", rel_state: "confirmed",
    };
    await context.route("**/feed5.json?*", route => route.fulfill({ json: {
      precons: [
        { ...preview, id: "precon:qa:plain", deck: "Fixture <em>markup</em>", source: "http://fixture.invalid/source" },
        { ...preview, id: "precon:qa:official", deck: "Official Fixture", source: "https://magic.wizards.com/en/news/announcements/fixture" },
      ],
      previews: [], sl: [], prints: [], fitsG: [], printsG: [],
    } }));
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-12-10T19:00:00Z"));
    await page.goto(base + "?home-motion=%#/home?extra=%");
    await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
    await page.goto(base + "#/constructor");
    await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
    await page.goto(base + "#/list/constructor");
    await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();

    await page.goto(base + "#/new/precons");
    const nonSecure = page.locator(".release-card").filter({ hasText: "Fixture <em>markup</em>" });
    const official = page.locator(".release-card").filter({ hasText: "Official Fixture" });
    await nonSecure.waitFor();
    assert.equal(await nonSecure.locator("em").count(), 0, "release titles render as text");
    assert.equal(await nonSecure.locator("a.release-source").count(), 0, "non-HTTPS source is suppressed");
    assert.equal(await official.locator("a.release-source").getAttribute("href"), "https://magic.wizards.com/en/news/announcements/fixture");
    assert.match(await official.locator("a.release-source").getAttribute("rel"), /noreferrer/);

    await page.goto(base + "?fixture=import#/import");
    const input = page.locator("#ptext");
    const decks = () => page.evaluate(() => JSON.parse(localStorage.ec5).decks);
    const saved = await decks();
    const before = cardRequests;
    for (const [text, message] of [
      ["1 Swamp\n".repeat(2001), /at most 2,000 lines/],
      ["Commander\n1 Ghoulcaller Gisa\n\nDeck\n3000 Swamp", /at most 2,000 cards/],
      [("A".repeat(256) + "\n").repeat(1024), /at most 256 KiB/],
    ]) {
      const result = await input.evaluate((element, value) => {
        const button = element.closest(".import-source").querySelector("#import-check");
        element.value = value;
        element.dispatchEvent(new Event("input", { bubbles: true }));
        if (button.disabled) throw new Error("Import action did not become available");
        button.click();
        return { size: element.value.length, text: document.getElementById("pprev")?.textContent };
      }, text);
      assert.equal(result.size, text.length);
      assert.match(result.text, message);
    }
    assert.equal(cardRequests, before, "oversized inputs never make card requests");
    assert.deepEqual(await decks(), saved, "invalid inputs never create a deck");
    assert.equal(await page.evaluate(() => {
      const previous = document.baseURI;
      const base = document.createElement("base");
      base.href = "https://fixture.invalid/";
      document.head.append(base);
      const preserved = document.baseURI === previous;
      base.remove();
      return preserved;
    }), true, "the shell cannot have its base URL replaced by markup");
    assert.deepEqual(errors, []);
    console.log("Malformed routes recover, release URLs and text stay inert, and import limits preserve saved decks.");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
