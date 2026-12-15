const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary, activateWaitingWorker } = require("./support/local-home-screen.cjs");

const root = path.resolve(__dirname, "..");
const baseline = process.argv.includes("--baseline");

async function main() {
  const currentWorker = await fs.readFile(path.join(root, "sw.js"), "utf8");
  const currentHtml = await fs.readFile(path.join(root, "index.html"), "utf8");
  const version = currentWorker.match(/var V='([^']+)'/)[1];
  const currentApp = JSON.parse(currentHtml.match(/id="ec5-classic-scripts">([\s\S]*?)<\/script>/)[1]).at(-1);
  const app = await fs.readFile(path.join(root, "app.js"), "utf8");
  const digest = text => "sha256-" + createHash("sha256").update(text).digest("base64");
  function release(suffix) {
    const versionPin = version + "-" + suffix;
    const appPin = currentApp + "-" + suffix;
    const html = currentHtml.replace(currentApp, appPin).replace(version, versionPin);
    const appBody = app + "\n// " + suffix + "\n";
    const worker = currentWorker.replace(version, versionPin).replaceAll(currentApp, appPin)
      .replaceAll(digest(currentHtml), digest(html)).replaceAll(digest(app), digest(appBody));
    return { version: versionPin, app: appPin, html, appBody, worker };
  }
  let next;
  let outage = false;
  let stale = false;
  let offline = false;
  let delay = false;
  let requests = 0;
  let attempts = 0;
  let releaseAsset;
  const held = new Promise(resolve => { releaseAsset = resolve; });
  const server = await serveHomeScreen(() => root, {
    connection(file) {
      if (offline) return "offline";
      if (next && file === "/app.js") {
        attempts++;
        if (outage) return "asset-unavailable";
      }
      return "online";
    },
    async transform(file, bytes) {
      if (!next) return bytes;
      if (file === "/sw.js") return next.worker;
      if (file === "/index.html") return next.html;
      if (file === "/app.js") {
        requests++;
        if (delay) await held;
        return stale ? app : next.appBody;
      }
      return bytes;
    },
  });
  const profiles = [];
  let profile, context;
  const startupErrors=[];
  const launch = async (offlineMode = false) => {
    context = await chromium.launchPersistentContext(profile, {
      ...devices["iPhone 13"], executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
      args: ["--no-sandbox", "--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"], reducedMotion: "reduce",
    });
    await context.route(url => url.origin !== new URL(server.base).origin, route => route.abort());
    await useLocalLibrary(context, "Update Coherence QA");
    await context.addInitScript(() => { window.__EC5_INSTALLED_LOCAL_SHELL = true; });
    await context.setOffline(offlineMode);
    const startupPages = context.pages();
    const page = await context.newPage();
    await Promise.all(startupPages.map(startupPage => startupPage.close()));
    page.on("pageerror",error=>startupErrors.push(error.message));
    page.on("requestfailed",request=>startupErrors.push(new URL(request.url()).pathname+" "+request.failure()?.errorText));
    return page;
  };
  const activeVersion = async page => page.evaluate(async () => {
    const controller = navigator.serviceWorker.controller;
    if (!controller) return null;
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const finish = value => { clearTimeout(timeout); channel.port1.close(); resolve(value); };
      const timeout = setTimeout(() => finish(null), 500);
      channel.port1.onmessage = event => finish(event.data);
      controller.postMessage({ type: "shell-version" }, [channel.port2]);
    });
  });
  const openHome = async page => {
    await page.goto(server.base + "#/home", { waitUntil: "domcontentloaded" });
    try{
      await page.getByRole("heading", { name: "Home", exact: true }).waitFor({ timeout: 12000 });
    }catch(error){
      console.error("Launch diagnostics", (await activeVersion(page))?.split("-").slice(-4).join("-"), await page.evaluate(async () => ({
        heading:document.querySelector("h1")?.textContent,
        app:[...document.scripts].map(script=>script.getAttribute("src")).find(src=>src?.startsWith("app.js?"))?.split("-").slice(-4).join("-"),
        auth:document.documentElement.dataset.evercraftAuth,
        screen:document.getElementById("app")?.textContent?.slice(0,120),
        caches:(await caches.keys()).map(key=>key.split("-").slice(-4).join("-")),
        notice:!!document.querySelector("#offline-shell-notice"),
      })));
      console.error("Startup errors",startupErrors.slice(-12));
      throw error;
    }
  };
  const installedApp = page => page.evaluate(() => Array.from(document.scripts, script=>script.getAttribute("src"))
    .find(src => src?.startsWith("app.js?")));
  const update = page => page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  async function waitForRequest(readCount, previous) {
    const deadline = Date.now() + 10000;
    while (readCount() <= previous && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    assert(readCount() > previous, "the browser requested the new app script");
  }
  const discarded = (page, pin) => page.waitForFunction(async v => {
    const registration = await navigator.serviceWorker.getRegistration();
    return !registration.installing && !registration.waiting && !await caches.has(v);
  }, pin);

  async function freshProfile() {
    await context?.close();
    next = undefined;
    profile = await fs.mkdtemp(path.join(os.tmpdir(), "evercraft-update-coherence-"));
    profiles.push(profile);
    const page = await launch();
    await openHome(page);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(await activeVersion(page), version);
    return page;
  }

  try {
    let page = await freshProfile();
    const originalAttempts = attempts;
    next = release("missing-asset");
    outage = true;
    if (baseline) {
      const response = await page.reload({ waitUntil: "domcontentloaded" });
      console.log({ receivedFutureShell: (await response.text()).includes(next.app), activeVersion: (await activeVersion(page)) === version });
      return;
    }
    const response = await page.reload({ waitUntil: "domcontentloaded" });
    assert(!(await response.text()).includes(next.app), "a controlled navigation must not serve the partially published HTML");
    await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
    assert.equal(await installedApp(page), currentApp, "a partially published shell never replaces the committed shell");
    await update(page);
    await waitForRequest(() => attempts, originalAttempts);
    await discarded(page, next.version);
    assert.equal(await activeVersion(page), version);

    outage = false;
    page = await freshProfile();
    next = release("stale-asset");
    stale = true;
    const staleAttempts = attempts;
    await update(page);
    await waitForRequest(() => attempts, staleAttempts);
    await discarded(page, next.version);
    assert.equal(await activeVersion(page), version, "HTTP 200 with stale script bytes must fail integrity");

    stale = false;
    page = await freshProfile();
    const preserved = await page.evaluate(async () => {
      const names = ["ec5-card-art-v1", "ec5-launch-art-v1", "ec5-ocr-v1"];
      const key = new URL("test-cache-retention", location.href);
      for (const name of names) await (await caches.open(name)).put(key, new Response("synthetic cache entry"));
      const peer = "ec5.0.username2-peer-scope-fixture";
      await (await caches.open(peer)).put(new URL("peer-app/index.html", location.href), new Response("separate app"));
      names.push(peer);
      return names;
    });
    const saved = await page.evaluate(() => localStorage.ec5);
    next = release("interrupted-update");
    delay = true;
    const before = requests;
    await update(page);
    await waitForRequest(() => requests, before);
    await context.close();
    offline = true;
    releaseAsset();
    page = await launch(true);
    await openHome(page);
    assert.equal(await installedApp(page), currentApp, "closing during a download preserves the offline launch shell");
    assert.equal(await activeVersion(page), version);
    assert.equal(await page.evaluate(() => localStorage.ec5), saved);
    offline = delay = false;
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration()).waiting?.state === "installed");
    assert.equal(await activeVersion(page), version, "a ready candidate does not take over a running document");
    const other = await context.newPage();
    await openHome(other);
    assert.equal(await installedApp(other), currentApp);
    await page.close();
    assert.equal(await activeVersion(other), version, "another open window still uses the committed shell");
    page = await activateWaitingWorker(context, other, server.base);
    await openHome(page);
    await page.waitForFunction(async () => !!navigator.serviceWorker.controller &&
      !(await navigator.serviceWorker.getRegistration()).waiting);
    assert.equal(await activeVersion(page), next.version);
    assert.equal(await installedApp(page), next.app);
    assert.equal(await page.evaluate(v => caches.has(v), version), false, "obsolete shell is removed after activation");
    assert.deepEqual(await page.evaluate(async names => (await caches.keys()).filter(name => names.includes(name)).sort(), preserved),
      preserved.slice().sort(), "artwork, OCR and another app scope’s caches are retained");
    assert.equal(await page.evaluate(() => localStorage.ec5), saved);
    await context.close();
    offline = true;
    page = await launch(true);
    await openHome(page);
    assert.equal(await activeVersion(page), next.version);
    assert.equal(await installedApp(page), next.app);
    assert.equal(await page.evaluate(() => localStorage.ec5), saved);
    console.log("Split publication, stale bytes, interrupted download, multiple windows, reconnect and offline reopen passed.");
  } finally {
    releaseAsset();
    await context?.close();
    await server.close();
    await Promise.all(profiles.map(dir => fs.rm(dir, { recursive: true, force: true })));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
