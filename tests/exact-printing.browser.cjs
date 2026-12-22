const assert = require("node:assert/strict");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const cards = require("./fixtures/viewer-printings.json");
const solRing = cards.find(card => card.set === "fic");
const signet = cards.find(card => card.set === "slz");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8205/";

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await useLocalLibrary(context);
    // Keep the historical edition and its actual release date independent of the live feed.
    await context.route("**/feed5.json?*", route => route.fulfill({ json: {
      previews: [], precons: [], sl: [], fitsG: [], printsG: [],
      prints: [[signet.name, signet.oracle_id, signet.set, signet.collector_number,
        signet.released_at, signet.finishes, [], signet.scryfall_uri, signet.id]],
    } }));
    await context.route(url => url.origin !== new URL(base).origin, route => {
      const url = new URL(route.request().url());
      if (url.hostname === "cards.scryfall.io" || url.searchParams.get("format") === "image") {
        return route.fulfill({ path: path.resolve(__dirname, "../img/ghoulcaller-gisa-lg.webp"), contentType: "image/webp" });
      }
      if (url.hostname !== "api.scryfall.com") return route.abort();
      if (url.pathname.endsWith("autocomplete")) return route.fulfill({ json: { data: ["Sol Ring"] } });
      if (url.pathname.endsWith("/collection")) {
        const ids = route.request().postDataJSON().identifiers.map(row => row.id);
        const data = [solRing, signet].filter(card => ids.includes(card.id));
        return route.fulfill({json: {data, not_found: ids.filter(id => !data.some(card => card.id === id)).map(id => ({id}))}});
      }
      if (url.pathname.endsWith("/search")) {
        const card = url.searchParams.get("q")?.includes(signet.oracle_id) ? signet : solRing;
        return route.fulfill({ json: { data: [card] } });
      }
      if (url.pathname === "/cards/slz/94") return route.fulfill({ json: signet });
      if (url.pathname === "/cards/fic/359") return route.fulfill({ json: solRing });
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const scroll = () => page.locator("#app > main.screen").evaluate(main => main.scrollTop);
    const roleCases = [
      ["gandalf", "Esper Sentinel", /MH2 · #12/],
      ["kaalia", "Balefire Dragon", /Innistrad Remastered · #479/],
      ["gisa", "Jadar, Ghoulcaller of Nephalia", /Secrets of Strixhaven Commander · #217/],
    ];
    for (const [deck, name, edition] of roleCases) {
      await page.goto(base + "#/list/" + deck);
      const row = page.getByRole("button", { name: new RegExp("^" + name + ".*open card detail") });
      await row.scrollIntoViewIfNeeded();
      const before = await scroll();
      await row.click();
      assert.match(await page.locator("#vprint").innerText(), edition);
      assert.match(await page.locator("#vinfo").innerText(), /In this deck/i);
      await page.getByRole("button", { name: "Close and return" }).click();
      await page.locator(".viewer").waitFor({ state: "detached" });
      assert.equal(await scroll(), before);
    }

    await page.clock.setFixedTime(new Date("2026-09-10T12:00:00Z"));
    for (const route of ["#/cards", "#/new/printings"]) {
      await page.goto(base + route);
      if (route === "#/cards") await page.getByRole("tab", { name: "New Printings", exact: true }).click();
      const printing=page.locator(route === "#/cards" ? ".directory-results > li" : ".printing-row").filter({hasText:"SLZ #94"}).filter({hasText:"Arcane Signet"});
      const action=printing.locator(".frow");
      await action.click();
      const cardDetail=page.locator(".directory-card-detail");
      // "Choose deck for printing" is removed from Card Viewer; a printing in several decks shows no deck chooser.
      await cardDetail.locator("#cdstrip [data-cdp]").first().waitFor();
      assert.equal(await cardDetail.getByRole("button",{name:"Choose deck for printing"}).count(),0,"Choose deck for printing must not render in Card Viewer");
      assert.equal(await cardDetail.getByRole("link",{name:"View printing in deck"}).count(),0,"View printing in deck must not render in Card Viewer");
      assert.equal(await cardDetail.locator(".directory-printing-target").count(),0,"no printing deck action renders in Card Viewer");
      assert.match(await cardDetail.locator("#cdset").innerText(),/SLZ #94/,"Card Viewer opens the exact SLZ #94 printing");
      // Open the deck that holds this printing and use its Change printing picker instead.
      await cardDetail.getByRole("button",{name:"Close card detail"}).click();
      await cardDetail.waitFor({state:"detached"});
      await page.goto(base + "#/list/gandalf");
      await page.getByRole("button", { name: /^Arcane Signet.*open card detail/ }).click();
      await page.getByRole("button", { name: /Change printing/i }).click();
      const picker = page.locator("#pkprev");
      await picker.getByText(/SLZ #94/).waitFor();
      assert.match(await picker.innerText(), /Non-foil/i);
      await picker.locator('a[href*="' + signet.tcgplayer_id + '"][href*="Printing=Normal"]').waitFor();
      await page.waitForFunction(id => document.querySelector("#pkprev img")?.src.includes(id), signet.id);
    }

    await page.goto(base + "#/list/gandalf");
    await page.evaluate(card => {
      const state = JSON.parse(localStorage.ec5);
      const deck = state.decks.gandalf;
      deck.pr["sol-ring"] = {
        id: card.id, set: card.set, set_name: card.set_name, cn: card.collector_number,
        finish: "foil", normal: card.image_uris.normal, large: card.image_uris.large, tcg: card.tcgplayer_id,
      };
      localStorage.ec5 = JSON.stringify(state);
    }, solRing);
    await page.goto(base + "#/tools/scan");
    await page.reload();
    await page.getByPlaceholder("Search a card name").fill("Sol Ring");
    await page.getByRole("button", { name: /Sol Ring/ }).first().click();
    const detail = page.locator(".cd");
    assert.doesNotMatch(await detail.locator("#cdfin").innerText(), /Foil · FIC #359/);
    await detail.locator("#cdstrip button").filter({ hasText: "FIC #359" }).click();
    await detail.getByRole("radio", { name: /^Foil/ }).click();
    assert.match(await detail.innerText(), /Foil · FIC #359/);
    await detail.locator("#cdprice").filter({hasText:/^Price unavailable$/}).waitFor();
    await detail.locator('a[href*="' + solRing.tcgplayer_id + '"][href*="Printing=Foil"]').waitFor();
    assert.match(await detail.locator("#cd-scryfall").getAttribute("href"), /\/card\/fic\/359\//);
    await page.waitForFunction(id => document.querySelector("#cdimg img")?.src.includes(id), solRing.id);
    await detail.locator("#cdimg img").tap();
    await page.locator(".lb-img").waitFor();
    assert.match(await page.locator(".lb-img").getAttribute("src"), new RegExp(solRing.id));
    const cdp = await context.newCDPSession(page);
    const gesture = (type, spread) => cdp.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [
        { x: 195 - spread, y: 415, id: 1 }, { x: 195 + spread, y: 415, id: 2 },
      ],
    });
    await gesture("touchStart", 35);
    for (const spread of [45, 55, 65, 75, 85]) await gesture("touchMove", spread);
    await page.waitForFunction(() => Number(document.querySelector(".lb")?.dataset.zoom) > 1.2);
    await gesture("touchEnd", 0);
    await page.locator(".lb-x").tap();
    await page.locator(".lb").waitFor({ state: "detached" });
    assert.match(await detail.locator("#cdfin").innerText(), /Foil · FIC #359/);
    console.log("Decklist editions and scroll, release printings, and exact Price Check retailer and art passed");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
