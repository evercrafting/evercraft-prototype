const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8936/";
(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] } : {});
    try {
      for (const width of [320, 430]) {
        const page = await browser.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: "block" });
        await page.route(url => url.origin !== new URL(base).origin, route => route.abort());
        await page.goto(base + "privacy.html#artwork-credits");
        await page.getByRole("heading", { name: "Legal & artwork credits", exact: true }).waitFor();
        assert.equal(await page.getByRole("link", { name: "Fan Content Policy" }).getAttribute("href"), "https://company.wizards.com/en/legal/fancontentpolicy");
        assert.equal(await page.getByRole("link", { name: /^Privacy for your EverCraft account/ }).getAttribute("href"), "https://evercraft.evercraft-app.workers.dev/privacy");
        const back = page.getByRole("link", { name: "Back to Settings" });
        assert((await back.boundingBox()).height >= 44);
        await page.goto(base + "privacy.html");
        await page.keyboard.press("Tab");
        assert.equal(await back.evaluate(el => el.matches(":focus-visible")), true);
        await page.addStyleTag({ content: "html{font-size:200%}" });
        assert(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth));
        await back.tap();
        await page.waitForURL(url => url.hash === "#/settings");
        assert.equal(new URL(page.url()).hash, "#/settings");
        await page.close();
      }
      console.log(engine.name() + ": 320/430 CSS px, legal anchor, focus, 200% type and Settings return PASS");
    } finally {
      await browser.close();
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
