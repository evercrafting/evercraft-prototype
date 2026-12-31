const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const sol = require("./fixtures/viewer-printings.json").find(card => card.set === "fic");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const baseline = process.env.EVERCRAFT_ACCESSIBILITY_BASELINE === "1";
const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";

async function main() {
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices[useWebKit ? "iPhone SE" : "iPhone 13"], reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript(() => {
      window.__EC5_LOCAL_DECK_MODE = true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "Accessibility QA" } });
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Denied", "NotAllowedError"));
    });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin) return route.continue();
      if (url.hostname === "api.scryfall.com" && url.searchParams.get("q")?.includes(sol.oracle_id))
        return route.fulfill({ json: { data: [sol], has_more: false } });
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const observation = {};
    async function audit() {
      const source = process.env.EVERCRAFT_AXE_PATH;
      if (!source) return;
      if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ path: source });
      const violations = await page.evaluate(async () => (await window.axe.run({
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
      })).violations.map(({ id }) => id));
      assert.deepEqual(violations, []);
    }
    const activeInside = locator => locator.evaluate(element => element.contains(document.activeElement));
    const wrapTab = async dialog => {
      await dialog.evaluate(element => element.querySelector('button:not([disabled])').focus());
      await page.keyboard.press("Shift+Tab");
      assert(await activeInside(dialog), "reverse Tab stays in the dialog");
    };

    await page.goto(base + "#/deck/gisa");
    // The legacy link enters Deck directly without restoring the obsolete standalone cover page.
    await page.locator("#listmain").waitFor();
    assert.equal(await page.locator("main.deck-overview").count(),0);
    assert.equal(await page.locator('header.bar [data-a="cover"]').count(),0);
    await page.goto(base + "#/decks");
    const cover = page.locator("header.bar").getByRole("button", { name: "Open menu" });
    await cover.focus();
    await page.keyboard.press("Enter");
    const sheet = page.locator(".drawer");
    await sheet.waitFor();
    observation.coverNamed = !!(await sheet.getAttribute("aria-labelledby"));
    observation.coverFocused = await activeInside(sheet);
    if (!baseline) await wrapTab(sheet);
    if (!baseline) await audit();
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
    observation.coverRestored = await cover.evaluate(element => element === document.activeElement);

    await page.goto(base + "#/list/gisa");
    const tile = page.locator("#g-sol-ring button.open");
    await tile.focus();
    await page.keyboard.press("Enter");
    const viewer = page.getByRole("dialog", { name: "Card viewer" });
    await viewer.waitFor();
    observation.viewerFocused = await activeInside(viewer);
    if (!baseline) await wrapTab(viewer);
    const print = viewer.getByRole("button", { name: /Change printing/ });
    await print.focus();
    await page.keyboard.press("Enter");
    await sheet.waitFor();
    observation.pickerNamed = !!(await sheet.getAttribute("aria-labelledby"));
    observation.viewerInertUnderPicker = await viewer.evaluate(element => element.inert);
    if (!baseline) {
      assert.equal(await page.getByRole("dialog", { name: "Choose a printing" }).count(), 1);
      await wrapTab(sheet);
      await audit();
    }
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
    observation.printRestored = await print.evaluate(element => element === document.activeElement);
    await page.keyboard.press("Escape");
    await viewer.waitFor({ state: "detached" });
    assert.equal(await page.locator("#app").evaluate(element => element.inert), false);

    await page.goto(base + "#/cards");
    const tabs = page.getByRole("tablist", { name: "Discover" });
    const released = tabs.getByRole("tab", { name: "Recently Released" });
    await released.waitFor();
    await released.focus();
    await page.keyboard.press("ArrowRight");
    observation.arrowChanged = await released.getAttribute("aria-selected") === "false";
    if (!baseline) {
      assert(await activeInside(tabs));
      assert.equal(await page.getByRole("tabpanel").count(), 1);
      assert.equal(await tabs.getByRole("tab", { selected: true }).evaluate(element => element === document.activeElement), true);
      await page.goto(base + "#/new/previews");
      const magicTabs = page.getByRole("tablist", { name: "New Releases" });
      await magicTabs.getByRole("tab", { selected: true }).focus();
      await page.keyboard.press("End");
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-selected") === "true" &&
        document.activeElement === document.querySelector(".magic-tabs [role=tab]:last-child"));
      assert.equal(await page.getByRole("tabpanel").count(), 1);
      await page.goto(base + "#/tools/stack");
      const stackTitle = page.getByRole("heading", { name: "Rules & Interactions", level: 1 });
      await stackTitle.waitFor();
      assert.equal(await stackTitle.count(), 1);
      await page.goto(base + "#/scan");
      const start = page.getByRole("button", { name: "Open camera" });
      await start.focus();
      await page.keyboard.press("Enter");
      const scan = page.getByRole("dialog", { name: "Scan a card" });
      await scan.waitFor();
      assert.equal(await page.locator("#app").evaluate(element => element.inert), true);
      await wrapTab(scan);
      await page.keyboard.press("Escape");
      assert.equal(await start.evaluate(element => element === document.activeElement), true);
      Object.entries(observation).forEach(([key, value]) => assert.equal(value, true, key));
    }
    console.log(JSON.stringify(observation));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
