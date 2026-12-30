const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const fs = require("node:fs");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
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
  const deny=await localDenyProxy();
  try {
    browser = await chromium.launch({
      executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
      proxy:{...deny.proxy,bypass:"127.0.0.1,localhost"},
      args: ["--no-sandbox","--disable-dev-shm-usage","--renderer-process-limit=1"], ignoreDefaultArgs: ["--disable-dev-shm-usage"]
    });
    const context = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
    await useLocalLibrary(context, "Offline browse controls QA");
    let page = await context.newPage();
    async function settings(target) {
      page.setDefaultTimeout(10000);
      await page.goto(server.base + "#/settings", { waitUntil: "domcontentloaded" });
      await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active));
      if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) await page.reload({waitUntil:"domcontentloaded"});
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
    await settings(previous);
    const route=server.base+"#/new/previews";
    await page.goto(server.base+"#/analysis/gandalf");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.locator("#analysis-history").waitFor();
    const expected=await page.evaluate(()=>{const {cards,cmd,pr,runs,visibility,notes}=JSON.parse(localStorage.ec5).decks.gandalf;return JSON.stringify({cards,cmd,pr,runs,visibility,notes});});
    async function check(target,updated) {
      offline=true;
      await page.goto(route);
      await page.reload({waitUntil:"domcontentloaded"});
      const rail=page.locator('.magic-tabs');
      await rail.waitFor();
      assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),version(target));
      const firstTab=rail.getByRole("tab",{name:/^(Upcoming Sets|Card Previews)$/});
      assert.equal(await firstTab.count(),1);await firstTab.focus();
      await page.keyboard.press("End");
      const selected=rail.getByRole("tab",{name:"Secret Lair",exact:true});
      await selected.waitFor();
      assert.equal(await selected.getAttribute("aria-selected"),"true");
      assert.equal(await selected.evaluate(n=>document.activeElement===n),updated);
      assert.equal(await page.evaluate(()=>{const {cards,cmd,pr,runs,visibility,notes}=JSON.parse(localStorage.ec5).decks.gandalf;return JSON.stringify({cards,cmd,pr,runs,visibility,notes});}),expected);
      offline=false;
    }
    await switchBuild(candidate);
    await check(candidate,true);
    await switchBuild(previous);
    await check(previous,false);
    console.log("Exact offline tab focus fix, restored prior shell on rollback, and byte-identical saved deck PASS");
  } finally {
    if (browser) await browser.close();
    await server.close();await deny.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
