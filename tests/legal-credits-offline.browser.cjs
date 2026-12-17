const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const fs = require("node:fs");
const path = require("node:path");
const { serveHomeScreen, useLocalLibrary, activateWaitingWorker } = require("./support/local-home-screen.cjs");

(async () => {
  const requests = [];
  const candidate = process.cwd();
  const previous = process.env.EVERCRAFT_PREVIOUS_BUILD;
  let root = previous || candidate, offline = false;
  const version = dir => fs.readFileSync(path.join(dir, "sw.js"), "utf8").match(/var V='([^']+)'/)[1];
  const server = await serveHomeScreen(() => root, {
    connection: name => {
      requests.push(name);
      if (offline) return "offline";
    }
  });
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
      args: ["--no-sandbox"], ignoreDefaultArgs: ["--disable-dev-shm-usage"]
    });
    const context = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
    await useLocalLibrary(context, "Offline legal QA");
    let page = await context.newPage();
    async function settings(target) {
      page.setDefaultTimeout(10000);
      await page.goto(server.base + "#/settings", { waitUntil: "domcontentloaded" });
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      const active = await page.evaluate(async () => {
        const channel = new MessageChannel();
        const version = new Promise(resolve => {
          const timeout = setTimeout(() => resolve(null), 4000);
          channel.port1.onmessage = event => { clearTimeout(timeout); resolve(event.data); };
        });
        navigator.serviceWorker.controller.postMessage({ type: "shell-version" }, [channel.port2]);
        return version;
      });
      assert.equal(active, version(target), "Expected exact controlling worker");
    }
    async function switchBuild(target) {
      root = target;
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update().then(() => true));
      await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state === "installed");
      page = await activateWaitingWorker(context, page, server.base);
      await settings(target);
    }
    await settings(root);
    await page.evaluate(() => localStorage.setItem("legal-credits-qa-marker", "unchanged"));
    if (previous) await switchBuild(candidate);
    assert.equal(await page.locator(".evercraft-footer").count(),0);
    await page.locator('.bar [data-a="drawer"]').click();
    const link = page.getByRole("dialog",{name:"Menu",exact:true}).getByRole("link", { name: "Legal & Credits",exact:true });
    await link.waitFor();
    // No legal page has been opened by this profile; only install can have loaded it.
    const creditsRequestsAtInstall = requests.filter(name => name === "/privacy.html").length;
    offline = true;
    const [, response] = await Promise.all([
      link.click(),
      page.waitForResponse(r => r.request().isNavigationRequest() && r.url().endsWith("/privacy.html"))
    ]);
    await page.waitForURL("**/privacy.html#artwork-credits");
    await page.waitForLoadState("domcontentloaded");
    assert.equal(response.fromServiceWorker(), true);
    assert.equal(await page.getByRole("heading", { name: "Legal & Credits", exact: true }).count(), 1,
      "The first offline visit must show the legal page, not Home at the legal URL");
    assert.match(await page.locator("#artwork-credits + p").innerText(), /Not approved\/endorsed by Wizards/);
    assert.match(await page.locator("#artwork-credits + p").innerText(), /©Wizards of the Coast LLC/);
    assert.equal(creditsRequestsAtInstall, previous ? 2 : 1);
    assert.equal(await page.locator("#app").count(), 0);
    await page.getByRole("link", { name: "Back to Settings" }).click();
    await page.waitForURL("**/#/settings");
    assert.equal(await page.locator(".evercraft-footer").count(),0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.ec5).session.name), "Offline legal QA");
    const cachedPaths = await page.evaluate(async () => {
      const names = await caches.keys();
      const entries = await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(r => new URL(r.url).pathname)));
      return entries.flat();
    });
    assert.equal(cachedPaths.filter(path => path === "/privacy.html").length, 1);
    assert.ok(!cachedPaths.some(path => /account-social-callback\.html$/.test(path)));
    assert.equal(await page.evaluate(() => localStorage.getItem("legal-credits-qa-marker")), "unchanged");
    if (previous) {
      offline = false;
      await switchBuild(previous);
      offline = true;
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator("#offline-shell-notice").waitFor();
      const state = await page.evaluate(async key => ({
        version: document.querySelector('meta[name="evercraft-shell-version"]').content,
        retained: localStorage.getItem("legal-credits-qa-marker"),
        candidateCache: (await caches.keys()).includes(key)
      }), version(candidate));
      assert.deepEqual(state, { version: version(previous), retained: "unchanged", candidateCache: false });
      console.log("Previous build → exact candidate → offline rollback with same-profile storage PASS");
    }
    console.log("First offline Legal & Credits visit, full notice, Settings return and local data PASS");
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
