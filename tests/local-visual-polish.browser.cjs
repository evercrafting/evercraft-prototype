const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium, devices, webkit } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const printing = require("./fixtures/viewer-printings.json").find(card => card.name === "Sol Ring");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const captureDir = process.env.EVERCRAFT_VISUAL_CAPTURES;
const baseline = process.env.EVERCRAFT_VISUAL_BASELINE === "1";
const useWebKit = process.env.EVERCRAFT_VISUAL_ENGINE === "webkit";

async function main() {
  if (captureDir) await fs.mkdir(captureDir, { recursive: true });
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    for (const profile of useWebKit ? ["iPhone SE"] : ["iPhone SE", "Pixel 7"]) {
      const context = await browser.newContext({ ...devices[profile], deviceScaleFactor: 1, reducedMotion: "reduce", serviceWorkers: "block" });
      await context.addInitScript(() => {
        window.__EC5_LOCAL_DECK_MODE = true;
        localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "Visual QA" } });
      });
      let releaseFeed;
      const holdFeed = new Promise(resolve => { releaseFeed = resolve; });
      let failSearch = false;
      await context.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin) {
          if (url.pathname.endsWith("/feed5.json")) await holdFeed;
          return route.continue();
        }
        if (url.hostname === "api.scryfall.com" && url.pathname.endsWith("/cards/autocomplete")) return route.fulfill({ json: { data: [] } });
        if (url.hostname === "api.scryfall.com" && url.pathname.endsWith("/cards/search")) {
          if (url.searchParams.get("unique") === "prints") {
            return route.fulfill({ json: { data: [printing], has_more: false } });
          }
          if (failSearch) return route.abort();
          return route.fulfill({ json: { data: [], has_more: false } });
        }
        return route.abort();
      });

      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const capture = async name => {
        if (!captureDir) return;
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(captureDir, profile.replaceAll(" ", "-") + "-" + name + ".png"), animations: "disabled" });
      };
      const observations = {};
      await page.goto(base + "#/cards", { waitUntil: "domcontentloaded" });
      const loading = page.getByText("Loading new releases…", { exact: true });
      await loading.waitFor();
      await capture("directory-loading");
      if (!baseline) {
        assert.equal(await loading.getAttribute("role"), "status");
        assert.equal(await loading.locator(".spin").evaluate(el => getComputedStyle(el).animationName), "none");
      }
      releaseFeed();
      await page.getByRole("tab", { name: "Recently Released" }).waitFor();
      const search = page.locator("#cq");
      await search.fill("No pretend card");
      const empty = page.getByText(/No card on Scryfall matches/);
      await empty.waitFor();
      await search.blur();
      const searchLeft = await search.locator("..").evaluate(el => el.getBoundingClientRect().left);
      const emptyLeft = await empty.evaluate(el => el.getBoundingClientRect().left);
      observations.directoryInset = emptyLeft - searchLeft;
      if (!baseline) assert(Math.abs(observations.directoryInset) <= 1, "empty status aligns with search");
      await capture("directory-empty");
      failSearch = true;
      await search.fill("Interrupted request");
      const error = page.getByText(/Scryfall didn’t answer/);
      await error.waitFor();
      await search.blur();
      if (!baseline) {
        assert.equal(await error.getAttribute("class"), "empty catalog-status");
        assert(Math.abs(await error.evaluate(el => el.getBoundingClientRect().left) - searchLeft) <= 1);
      }
      await capture("directory-error");

      await page.goto(base + "#/list/gandalf");
      const chrome = page.locator("#listchrome");
      await chrome.waitFor();
      const stats = await chrome.locator(".decklist-stats").evaluate(el => {
        const values = Array.from(el.querySelectorAll("dt + dd")).map(cell => cell.getBoundingClientRect().top);
        const label = el.querySelector("dt");
        return { valueOffset: Math.max(...values) - Math.min(...values), muted: getComputedStyle(label).color };
      });
      observations.statOffset = stats.valueOffset;
      observations.jumpHeight = (await chrome.getByRole("button", { name: /^Commander / }).boundingBox()).height;
      if (!baseline) {
        assert(stats.valueOffset <= 1, "stat values remain aligned when a label wraps");
        assert.equal(stats.muted, "rgb(163, 171, 179)");
        assert(observations.jumpHeight >= 44);
      }
      await capture("decklist");

      await page.goto(base + "#/deck/gandalf");
      // The manual background picture button was removed; the remaining header menu keeps its touch target.
      const cover = page.locator("header.bar").getByRole("button", { name: "Open menu" });
      await cover.waitFor();
      if (!baseline) assert.equal(await page.locator('header.bar [data-a="cover"]').count(), 0, "no manual background picture button");
      observations.coverHeight = (await cover.boundingBox()).height;
      if (!baseline) assert(observations.coverHeight >= 44);
      await capture("cover");

      await page.goto(base + "#/list/gandalf");
      await page.locator("#g-sol-ring button.open").tap();
      const viewer = page.getByRole("dialog", { name: "Card viewer" });
      await viewer.getByRole("button", { name: /Change printing/ }).tap();
      const picker = page.locator(".sheet.picker");
      const all = picker.locator(".pk-filter button").first();
      await all.waitFor();
      observations.filterHeight = (await all.boundingBox()).height;
      if (!baseline) assert(observations.filterHeight >= 44);
      await capture("printing-filters");
      await picker.locator(".pk-filter").getByRole("button", { name: /^Foil/ }).tap();
      assert.equal(await picker.locator(".pk-filter").getByRole("button", { name: /^Foil/ }).getAttribute("aria-pressed"), "true");

      await page.goto(base + "#/settings");
      const budget = page.locator('.settings-hub select[data-pref="budget"]');
      await budget.scrollIntoViewIfNeeded();
      observations.budgetHeight = (await budget.boundingBox()).height;
      if (!baseline) assert(observations.budgetHeight >= 44);
      await capture("settings-budget");

      await page.goto(base + "#/tools/stack");
      const player = page.locator("#rqq");
      await player.scrollIntoViewIfNeeded();
      observations.rulesQuestionHeight = (await player.boundingBox()).height;
      if (!baseline) assert(observations.rulesQuestionHeight >= 44);
      await capture("rules-question");
      console.log(profile + " (" + (useWebKit ? "WebKit" : "Chromium") + ") " + JSON.stringify(observations));
      await context.close();
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
