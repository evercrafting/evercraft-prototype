const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");

const art = path.resolve(__dirname, "../img/ghoulcaller-gisa-lg.webp");
const thumbnail = path.resolve(__dirname, "../img/t/ghoulcaller-gisa.webp");
const amulet = "1688cfea-7c77-4cb2-812a-d4bc8758ffff";
const amuletUrl = size => "https://cards.scryfall.io/" + size + "/front/1/6/" + amulet + ".jpg";

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch() :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices[process.env.EVERCRAFT_TEST_DEVICE || "iPhone 13"],
      serviceWorkers: "block", reducedMotion: "reduce" });
    await useLocalLibrary(context, "Artwork QA");
    let failed = 0;
    let allAmuletUnavailable = false;
    let largeAvailable = false;
    await context.route(url => url.origin !== new URL(base).origin, route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "cards.scryfall.io") return route.abort();
      if (url.pathname.endsWith(amulet + ".jpg")) {
        if (allAmuletUnavailable || (!largeAvailable && url.pathname.startsWith("/large/"))) {
          failed++;
          return route.fulfill({ status: 503, headers: { "cache-control": "no-store" }, body: "Artwork fixture unavailable" });
        }
        return route.fulfill({
          path: url.pathname.startsWith("/large/") ? art : thumbnail,
          contentType: "image/webp",
          headers: { "cache-control": "no-store" },
        });
      }
      return route.fulfill({ path: art, contentType: "image/webp" });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "?test=#/analysis/gisa");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).tap();
    await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor({ timeout: 35000 });
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    await page.evaluate(({ amulet, small, normal, large }) => {
      const state = JSON.parse(localStorage.ec5);
      const deck = state.decks.gisa;
      const run = deck.runs.at(-1);
      run.engine.synergyEvidenceVersion = 1;
      run.upgrades = [{ cut: "Stronghold Assassin", add: "Ravenous Amulet", delta: 1,
        afterScore: run.score + 1, afterBracket: run.bracket }];
      run.engine.synergyCandidates = [];
      run.engine.synergyFits = [];
      state.cardDB["ravenous-amulet"] = {
        n: "Ravenous Amulet", s: "ravenous-amulet", tl: "Artifact", mc: "{1}{B}", mv: 2, ci: ["B"],
        ot: "{1}, {T}, Sacrifice a creature: Draw a card.", legal: "legal", sid: amulet, set: "BLB", cn: "106",
        remote: { small, normal, large },
      };
      localStorage.ec5 = JSON.stringify(state);
    }, { amulet, small: amuletUrl("small"), normal: amuletUrl("normal"), large: amuletUrl("large") });
    await page.reload();
    await page.waitForFunction(id => {
      const image = document.querySelector('.swap-add [data-card="ravenous-amulet"] img');
      return image?.naturalWidth > 0 && image.currentSrc.includes(id) && !image.currentSrc.includes("/large/");
    }, amulet);
    const saved = () => page.evaluate(() => {
      const deck = JSON.parse(localStorage.ec5).decks.gisa;
      return { cards: deck.cards, printings: deck.pr, runs: deck.runs };
    });
    const before = await saved();
    async function diagnosticReport() {
      await page.evaluate(() => { location.hash = "#/help"; });
      await page.getByText("Technical diagnostics", { exact: true }).tap();
      await page.getByRole("button", { name: "Show diagnostic report" }).tap();
      const report = page.getByRole("textbox", { name: "Diagnostic report" });
      await page.waitForFunction(() => document.getElementById("diagnostic-report")?.value.includes("Active worker:"));
      return report.inputValue();
    }
    await page.locator('.swap-remove [data-card="stronghold-assassin"]').tap();
    await page.locator(".viewer .slot:not(.side) .hi.on").waitFor();
    await page.locator(".viewer .slot:not(.side) .slide").tap();
    const lightbox = page.getByRole("dialog", { name: /^Enlarged card:/ });
    await lightbox.getByRole("img", { name: "Stronghold Assassin", exact: true }).waitFor();
    const cdp = useWebKit ? null : await context.newCDPSession(page);
    async function swipe(direction) {
      if (!cdp) return page.keyboard.press(direction === 1 ? "ArrowRight" : "ArrowLeft");
      const { width, height } = page.viewportSize();
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: width / 2 + direction * 66, y: height / 2 }] });
      for (let step = 1; step <= 6; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
          touchPoints: [{ x: width / 2 + direction * (66 - 132 * step / 6), y: height / 2 }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await swipe(1);
    const state = await page.waitForFunction(() => {
      const lb = document.querySelector(".lb");
      return lb?.getAttribute("aria-label")==="Enlarged card: Ravenous Amulet" ? "advanced" :
        lb?.querySelector(".lb-status")?.textContent.includes("Couldn’t load Ravenous Amulet") ? "failed" : false;
    });
    assert.equal(await state.jsonValue(), "advanced", "a failed large image must not block a swipe when the same printing's smaller art works");
    const picture = lightbox.getByRole("img", { name: "Ravenous Amulet", exact: true });
    assert.match(await picture.getAttribute("src"), new RegExp(amulet));
    assert((await picture.evaluate(image => image.naturalWidth)) > 0);
    assert(failed > 0);
    largeAvailable = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForFunction(id => {
      const image = document.querySelector(".lb-img:not([aria-hidden])");
      return image?.naturalWidth===672 && image.currentSrc.includes("/large/") && image.currentSrc.includes(id);
    }, amulet);
    await swipe(-1);
    await lightbox.getByRole("img", { name: "Stronghold Assassin", exact: true }).waitFor();
    await lightbox.getByRole("button", { name: "Close enlarged card" }).tap();
    await page.getByRole("button", { name: "Close and return" }).tap();
    assert.doesNotMatch(await diagnosticReport(), /artwork\.swipe-/, "a successful fallback is not a terminal artwork failure");
    await page.evaluate(() => { location.hash = "#/upgrades/gisa"; });
    await page.locator('.swap-remove [data-card="stronghold-assassin"]').waitFor();
    allAmuletUnavailable = true;
    await page.evaluate(({ id, small, normal, large }) => {
      const state = JSON.parse(localStorage.ec5);
      const card = state.cardDB["ravenous-amulet"];
      delete card.sid;
      delete card.remote;
      localStorage.setItem("ec5", JSON.stringify(state));
      localStorage.setItem("evercraft.recommendation-art.v1",
        JSON.stringify([["ravenous-amulet", { sid: id, small, normal, large }]]));
    }, { id: amulet, small: amuletUrl("small"), normal: amuletUrl("normal"), large: amuletUrl("large") });
    await page.reload();
    await page.locator('.swap-remove [data-card="stronghold-assassin"]').tap();
    await page.locator(".viewer .slot:not(.side) .hi.on").waitFor();
    await page.locator(".viewer .slot:not(.side) .slide").tap();
    await lightbox.getByRole("img", { name: "Stronghold Assassin", exact: true }).waitFor();
    await page.waitForFunction(async () => {
      const view = window.__ec?.LB();
      const target = view?.neighbors?.get(view.i+1);
      return target && await target.ready === false;
    });
    allAmuletUnavailable = false;
    largeAvailable = true;
    await swipe(1);
    await picture.waitFor({timeout:4000});
    assert.equal(await picture.getAttribute("src"), amuletUrl("large"));
    assert.equal(await lightbox.getByRole("status").isVisible(), false);
    await swipe(-1);
    await lightbox.getByRole("img", { name: "Stronghold Assassin", exact: true }).waitFor();
    await lightbox.getByRole("button", { name: "Close enlarged card" }).tap();
    await page.getByRole("button", { name: "Close and return" }).tap();
    allAmuletUnavailable = true;
    await page.reload();
    await page.locator('.swap-remove [data-card="stronghold-assassin"]').tap();
    await page.locator(".viewer .slot:not(.side) .hi.on").waitFor();
    await page.locator(".viewer .slot:not(.side) .slide").tap();
    await lightbox.getByRole("img", { name: "Stronghold Assassin", exact: true }).waitFor();
    await swipe(1);
    await lightbox.getByRole("status").getByText(/Couldn’t load Ravenous Amulet/).waitFor();
    await lightbox.getByRole("img", { name: "Stronghold Assassin", exact: true }).waitFor();
    allAmuletUnavailable = false;
    largeAvailable = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await picture.waitFor();
    const recovered = await picture.evaluate(image => ({ source: image.currentSrc, width: image.naturalWidth }));
    assert.equal(recovered.source, amuletUrl("large"));
    assert.equal(recovered.width, 672);
    assert.equal(await lightbox.getByRole("status").isVisible(), false);
    assert.deepEqual(await saved(), before);
    const report = await diagnosticReport();
    assert.match(report, /^artwork\.swipe-source-load-failed: 1$/m);
    assert.doesNotMatch(report, /Ravenous Amulet|Stronghold Assassin|https?:/);
    assert.deepEqual(errors, []);
    console.log("Exact thumbnail fallback and automatic full-size recovery after a simulated reconnect; saved deck and analysis unchanged.");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
