const assert = require("node:assert/strict");
const { chromium, devices, webkit } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
  const browser = await (process.env.EVERCRAFT_QA_ENGINE === "webkit"
    ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT })
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await useLocalLibrary(context, "Diagnostic QA");
    await context.addInitScript(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "ec5" && window.rejectLibraryWrite) {
          throw new DOMException("private-deck-marker", "QuotaExceededError");
        }
        return write.call(this, key, value);
      };
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("private-camera-marker", "NotAllowedError"));
    });
    let rejectDependencies = true;
    await context.route(url => url.origin !== new URL(base).origin || (
      rejectDependencies && /\/(?:evercraft-ranks\.bin|rules5\.json)$/.test(url.pathname)
    ), route => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "#/help");
    const routeTo = hash => page.evaluate(value => { location.hash = value; }, hash);
    const report = page.getByRole("textbox", { name: "Diagnostic report" });
    async function readReport() {
      await routeTo("#/help");
      await page.getByText("Technical diagnostics", { exact: true }).tap();
      await page.getByRole("button", { name: "Show diagnostic report" }).tap();
      await page.waitForFunction(() => document.getElementById("diagnostic-report")?.value.includes("Active worker:"));
      return report.inputValue();
    }
    const initial = await readReport();
    assert.match(initial, /App build: .*diagnostics1/);
    assert.match(initial, /Active worker: uncontrolled/);
    assert.match(initial, /No diagnostic events recorded/);

    await routeTo("#/list/kaalia");
    await page.getByRole("button", { name: /^Rename deck:/ }).tap();
    await page.getByRole("textbox", { name: "Deck name", exact: true }).fill("private-deck-marker");
    await page.evaluate(() => { window.rejectLibraryWrite = true; });
    await page.locator(".decklist-name-form").getByRole("button", { name: "Save" }).tap();
    assert.equal(await page.getByRole("textbox", { name: "Deck name", exact: true }).inputValue(), "private-deck-marker");
    await page.evaluate(() => { window.rejectLibraryWrite = false; });

    await routeTo("#/tools/scan");
    await page.getByRole("button", { name: "Open camera" }).tap();
    await page.getByText("Camera access was blocked.", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Close scanner" }).tap();

    await routeTo("#/analysis/gisa");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).tap();
    await page.getByText(/Couldn’t load the scoring engine/).waitFor();

    await routeTo("#/tools/ask");
    await page.locator("#rqq").fill("private-question-marker");
    await page.getByRole("button", { name: "Ask", exact: true }).tap();
    await page.locator("#rans").getByText(/The rules didn’t load/).waitFor();
    await context.route(url => url.pathname.endsWith("/rules-data/rules.json"), route => route.fulfill({ json: { invalid: true } }));
    await page.getByRole("button", { name: "Ask", exact: true }).tap();
    await page.locator("#rans").getByText(/The rules didn’t load/).waitFor();
    const final = await readReport();
    assert.match(final, /^storage\.quota-exhausted: 1$/m);
    assert.match(final, /^scanner\.permission-blocked: 1$/m);
    assert.match(final, /^analysis\.dependency-unavailable: 1$/m);
    assert.match(final, /^rules\.request-failed: 1$/m);
    assert.match(final, /^rules\.invalid-response: 1$/m);
    assert.doesNotMatch(final, /private-|kaalia|gisa|https?:|\/tools\/|storage\.write-failed/);
    assert.deepEqual(errors, []);

    rejectDependencies = false;
    await page.reload();
    await page.getByText("Technical diagnostics", { exact: true }).tap();
    await page.getByRole("button", { name: "Show diagnostic report" }).tap();
    await page.waitForFunction(() => document.getElementById("diagnostic-report")?.value.includes("No diagnostic events recorded"));

    await context.route(url => url.origin === new URL(base).origin && url.pathname.endsWith("/evercraft-ranks.bin"), async route => {
      // Delay the actual dependency, rather than substituting a completed analysis result.
      await new Promise(resolve => setTimeout(resolve, 4100));
      await route.continue();
    });
    await routeTo("#/analysis/gisa");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).tap();
    await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor({ timeout: 35000 });
    const slow = await readReport();
    assert.match(slow, /^analysis\.completed-after-4s: 1$/m);
    assert.doesNotMatch(slow, /analysis\.(?:scoring-failed|dependency-unavailable|save-failed)/);

    await page.evaluate(() => { localStorage.ec5 = '{"private-corrupt-marker":'; });
    await page.reload();
    const corrupt = await readReport();
    assert.match(corrupt, /^storage\.startup-invalid-snapshot: 1$/m);
    assert.doesNotMatch(corrupt, /private-corrupt-marker/);
    assert.equal(await page.evaluate(() => localStorage.ec5), '{"private-corrupt-marker":');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
