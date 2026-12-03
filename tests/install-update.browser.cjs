const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const foil = require("./fixtures/viewer-printings.json").find(card => card.set === "fic");
const previous = process.env.EVERCRAFT_PREVIOUS_BUILD;
const baseline = process.env.EVERCRAFT_BASELINE_BUILD || process.cwd();
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };

async function main() {
  assert(previous, "Set EVERCRAFT_PREVIOUS_BUILD to the previous checkout");
  let root = previous;
  let unavailable = false;
  let disconnected = false;
  const server = http.createServer(async (req, res) => {
    if (disconnected) return res.destroy();
    const url = new URL(req.url, "http://localhost");
    const file = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    if (unavailable && file === "/index.html") return res.writeHead(503).end("Temporarily unavailable");
    try {
      const bytes = await fs.readFile(path.join(root, file));
      res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream",
        "Cache-Control": "no-cache" }).end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/";
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "evercraft-install-qa-"));
  let context;
  async function launch(offline = false) {
    context = await chromium.launchPersistentContext(profile, { ...devices["iPhone 13"],
      executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"],
      reducedMotion: "reduce" });
    await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
    await context.setOffline(offline);
    const page = context.pages()[0];
    page.setDefaultTimeout(12000);
    return page;
  }
  async function shell(page, version) {
    await page.waitForFunction(async version => {
      const shellKey = "ec" + version;
      const registration=await navigator.serviceWorker.getRegistration();
      if (!navigator.serviceWorker.controller || registration?.active?.state!=="activated" ||
          navigator.serviceWorker.controller!==registration.active || (await caches.keys()).filter(key => key.startsWith("ec5.0.mobilepolish")).join() !== shellKey) return false;
      const cache = await caches.open(shellKey);
      const response = await cache.match("index.html");
      if (!response) return false;
      const html = await response.text();
      return html.includes("app.js?v=" + version) && html.includes("styles.css?v=" + version) &&
        Boolean(await cache.match("app.js?v=" + version)) && Boolean(await cache.match("styles.css?v=" + version));
    }, version);
    assert(await page.evaluate(version => performance.getEntriesByType("resource").some(entry =>
      entry.name.includes("app.js?v=" + version)), version));
  }
  const version = async dir => (await fs.readFile(path.join(dir, "sw.js"), "utf8")).match(/var V='ec([^']+)'/)[1];
  const readSaved = page => page.evaluate(() => {
    const { decks, prefs } = JSON.parse(localStorage.ec5);
    const { name, cards, pr, runs } = decks.gisa;
    return { name, cards, pr, runs, prefs };
  });
  try {
    let page = await launch();
    const oldVersion = await version(previous);
    await page.goto(base + "#/home");
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await shell(page, oldVersion);
    await page.goto(base + "#/settings");
    await page.locator('[data-pref="budget"]').selectOption("20");
    await page.evaluate(card => {
      const state = JSON.parse(localStorage.ec5);
      const deck = state.decks.gisa;
      deck.name = "Install QA · Gisa";
      deck.pr["sol-ring"] = {
        id: card.id, set: card.set, set_name: card.set_name, cn: card.collector_number,
        finish: "foil", normal: card.image_uris.normal, large: card.image_uris.large, tcg: card.tcgplayer_id,
      };
      localStorage.ec5 = JSON.stringify(state);
    }, foil);
    await page.goto(base + "?fixture=1#/analysis/gisa");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
    const score = page.locator("#anrating");
    await score.waitFor();
    const scoreText = await score.innerText();
    const saved = await readSaved(page);
    assert(saved.runs.some(run => run.manual));
    assert.equal(saved.pr["sol-ring"].finish, "foil");
    assert.equal(String(saved.prefs.budget), "20");

    await context.close();
    page = await launch();
    await page.goto(base + "#/home");
    await shell(page, oldVersion);
    assert.deepEqual(await readSaved(page), saved);

    async function update(dir) {
      root = dir;
      await page.reload();
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
      await shell(page, await version(dir));
      await page.reload();
      assert.deepEqual(await readSaved(page), saved);
    }
    await update(baseline);
    await page.goto(base + "#/analysis/gisa");
    assert.equal(await page.locator("#anrating").innerText(), scoreText);
    await page.getByRole("heading", { name: "History", exact: true }).waitFor();
    await page.goto(base + "#/settings");
    assert.equal(await page.locator('[data-pref="budget"]').inputValue(), "20");
    await page.goto(base + "#/list/gisa");
    await page.getByRole("button", { name: /^Sol Ring.*open card detail/i }).click();
    assert.match(await page.locator("#vprint").innerText(), /#359.*foil/i);
    await page.getByRole("button", { name: "Close and return" }).click();

    async function offlineLaunch(expectNotice) {
      await context.close();
      disconnected = true;
      page = await launch(true);
      await page.goto(base + "#/home");
      await page.getByText("Install QA · Gisa", { exact: true }).first().waitFor();
      assert.deepEqual(await readSaved(page), saved);
      assert.equal(await page.locator("#offline-shell-notice").count(), expectNotice ? 1 : 0);
      disconnected = false;
      await context.setOffline(false);
    }

    const fixedBuild=process.env.EVERCRAFT_FIXED_BUILD;
    if(process.env.EVERCRAFT_BASELINE_BUILD){
      await offlineLaunch(false);
      unavailable = true;
      assert.equal((await page.reload()).status(), 503, "historical baseline loses the cached shell on an HTTP 503");
      unavailable = false;
      await page.reload();
      assert.deepEqual(await readSaved(page), saved);
      console.log(oldVersion + " → " + await version(baseline) +
        ": reopened exact foil, analysis, history and preferences. Reproduced the historical HTTP 503 fallback gap.");
      if(!fixedBuild)return;
    }
    if(fixedBuild)await update(fixedBuild);
    const releaseBuild=fixedBuild||baseline;
    await page.waitForFunction(async version=>{
      const worker=navigator.serviceWorker.controller;
      if(!worker)return false;
      const reply=new MessageChannel();
      return new Promise(resolve=>{
        const finish=result=>{reply.port1.close();resolve(result)};
        const timeout=setTimeout(()=>finish(false),500);
        reply.port1.onmessage=event=>{clearTimeout(timeout);finish(event.data==="ec"+version)};
        worker.postMessage({type:"shell-version"},[reply.port2]);
      });
    },await version(releaseBuild));
    await offlineLaunch(true);
    await page.getByRole("button", { name: "Try again" }).click();
    await page.locator("#offline-shell-notice").waitFor({ state: "detached" });
    assert.deepEqual(await readSaved(page), saved);
    unavailable = true;
    await page.reload();
    await page.locator("#offline-shell-notice").waitFor();
    unavailable = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await page.locator("#offline-shell-notice").waitFor({ state: "detached" });
    assert.deepEqual(await readSaved(page), saved);
    console.log(await version(releaseBuild) +
      ": offline relaunch and HTTP 503 fallback recovered on the same profile without clearing saved data.");
  } finally {
    await context?.close();
    server.close();
    await fs.rm(profile, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
