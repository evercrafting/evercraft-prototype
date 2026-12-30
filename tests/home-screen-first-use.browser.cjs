const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const loopback = process.env.EVERCRAFT_TEST_URL;
  const installed = new URL("https://evercrafting.github.io/evercraft-prototype/");
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const device of ["iPhone 13", "Pixel 7"]) {
      const context = await browser.newContext({ ...devices[device], serviceWorkers: "block", reducedMotion: "reduce" });
      await context.addInitScript(() => {
        Object.defineProperty(navigator, "standalone", { value: true });
        Object.defineProperty(navigator, "clipboard", { value: {
          readText: () => new Promise((resolve, reject) => { window.clipboardFixture = { resolve, reject }; }),
        } });
        navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException("Fixture denied", "NotAllowedError"));
      });
      await context.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin !== installed.origin || !url.pathname.startsWith(installed.pathname)) return route.abort();
        const local = new URL(url.pathname.slice(installed.pathname.length) + url.search, loopback);
        await route.fulfill({ response: await route.fetch({ url: local.href }) });
      });
      const page = await context.newPage();
      await page.goto(installed.href);
      await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("evercraft:installed-pilot:v1:session")), null);
      const starter = page.getByRole("button", { name: /^Create a deck\b/i });
      if (process.argv.includes("--baseline")) {
        console.log(device, {
          homeCreateAction: await starter.count(),
          greetingName: await page.locator("#home-greeting-name").textContent(),
          sampleLabelledLastOpened: await page.locator(".resume-l").textContent(),
        });
        await page.goto(installed.href + "#/import");
      } else {
        assert.equal(await page.locator("#home-greeting-name").textContent(),"");
        // Current Home can omit the sample card for empty guest libraries. If a
        // sample is shown, it must never be called a recently opened saved deck.
        const sampleLabels=await page.locator(".resume-l").allTextContents();
        assert(sampleLabels.every(label=>label.trim()==="Sample deck"),JSON.stringify(sampleLabels));
        await starter.waitFor({state:"visible"});
        await starter.tap();
        await page.getByRole("button", { name: /^Import Deck\b/i }).tap();
      }
      const input = page.getByRole("textbox", { name: "Paste your decklist" });
      const paste = page.getByRole("button", { name: "Paste", exact: true });
      await paste.tap();
      await page.waitForFunction(() => !!window.clipboardFixture);
      await input.fill("1 Ghoulcaller Gisa (Commander)\n1 Sol Ring");
      await page.evaluate(() => window.clipboardFixture.resolve("1 Plains"));
      await page.waitForFunction(() => !document.querySelector('[data-a="ppaste"]').disabled);
      if (process.argv.includes("--baseline")) {
        console.log(device, { afterDelayedClipboard: await input.inputValue() });
        await context.unrouteAll({ behavior: "wait" });
        await context.close();
        continue;
      }
      assert.match(await input.inputValue(), /Ghoulcaller Gisa/, "a delayed paste must preserve newer typing");
      await paste.tap();
      await page.evaluate(() => window.clipboardFixture.reject(new DOMException("Denied", "NotAllowedError")));
      await page.getByText(/Paste directly into the decklist field/).waitFor();
      assert(await input.evaluate(element => element === document.activeElement));
      await page.getByRole("button", { name: "Import Deck", exact: true }).tap();
      await page.waitForURL(/#\/list\/i/);
      await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await page.getByRole("button",{name:"Advanced Search",exact:true}).tap();
      const adder=page.getByRole("dialog", { name: "Add cards" });
      await adder.getByRole("searchbox").fill("Swamp");
      await adder.locator('[data-addpick="swamp"]').waitFor();
      await adder.getByRole("button", { name: "Back to decklist" }).tap();
      await adder.waitFor({ state: "detached" });
      await page.evaluate(() => { location.hash = "#/home"; });
      await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
      assert.equal(await starter.count(), 0, "the first-deck action disappears after saving a deck");
      await page.evaluate(() => { location.hash = "#/decks"; });
      await page.getByRole("heading", { name: /^(?:Your )?Library$/i }).waitFor();
      await page.evaluate(() => { location.hash = "#/utilities"; });
      await page.getByRole("link", { name: /Card Price Scanner/ }).tap();
      await page.getByRole("button", { name: "Open camera" }).tap();
      await page.getByText("Camera access was blocked.", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Close scanner" }).tap();
      await page.locator("#rq").waitFor({ state: "visible" });
      // Let the local asset proxy finish requests before closing its context.
      await context.unrouteAll({ behavior: "wait" });
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
