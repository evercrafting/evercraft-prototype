const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const cases = [{ width: 390, reducedMotion: "no-preference" }, { width: 320, reducedMotion: "reduce" }];
    for (const { width, reducedMotion } of cases) {
      const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width, height: 844 },
        reducedMotion, serviceWorkers: "block" });
      await context.route("**/*", route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
      await context.addInitScript(() => {
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(base + "#/analysis/gisa");
      await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
      const score = page.locator("#anrating");
      await score.waitFor();
      const final = Number(await score.getAttribute("data-score"));
      const glow = page.locator(".forge-flame");
      const embers = page.locator(".forge-ember");
      if (reducedMotion === "no-preference") {
        await page.waitForFunction(() => {
          const value = document.getElementById("anrating");
          return Number(value.textContent) > 10 && Number(value.textContent) < Number(value.dataset.score);
        });
        assert.equal(await embers.count(), 24);
        assert.ok(await page.locator(".analysis-fire").evaluate(canvas => canvas.width > 300), "live flame renderer initialized");
        assert.ok(Number(await glow.evaluate(node => getComputedStyle(node).opacity)) > 0);
        await page.waitForFunction(() => Array.from(document.querySelectorAll(".forge-ember")).filter(node => Number(getComputedStyle(node).opacity) > .25).length >= 8);
        if (process.env.EVERCRAFT_FORGE_SCREENSHOT) await page.screenshot({ path: process.env.EVERCRAFT_FORGE_SCREENSHOT });
      } else {
        assert.equal(await page.locator(".analysis-fire").count(),0);
        assert.equal(await glow.count(), 0);
        assert.equal(await embers.count(), 0);
        assert.equal(await score.innerText(), final.toFixed(1));
      }
      await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor();
      assert.equal(await score.innerText(), final.toFixed(1));
      assert.equal(await page.locator("#analysis-score-arc").getAttribute("stroke-dasharray"), final + " 100");
      assert.equal(await page.locator("#anbracket").innerText(), "3");
      if (reducedMotion === "no-preference") {
        assert.equal(await glow.evaluate(node => getComputedStyle(node).opacity), "0");
        assert.ok(await embers.evaluateAll(nodes => nodes.every(node => Number(getComputedStyle(node).opacity) === 0)));
      }
      console.log(width + "px: " + reducedMotion + ", final " + final.toFixed(1) + ", bracket 3");
      await context.close();
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
