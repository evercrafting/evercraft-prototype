const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const { serveHomeScreen, useLocalLibrary, activateWaitingWorker } = require("./support/local-home-screen.cjs");
const os = require("node:os");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const foil = require("./fixtures/viewer-printings.json").find(card => card.set === "fic");
const previous = process.env.EVERCRAFT_PREVIOUS_BUILD;
const baseline = process.env.EVERCRAFT_BASELINE_BUILD || process.cwd();
async function openBudgetSettings(page, base) {
  await page.goto(base + "#/settings");
  const deckPreferences = page.getByRole("link", { name: /^Deck analysis & recommendations/ });
  const budget = page.locator('select[data-pref="budget"], input[data-pref="budget"]:checked');
  await deckPreferences.or(budget).first().waitFor();
  if (await deckPreferences.isVisible()) await deckPreferences.click();
  return budget;
}
async function main() {
  assert(previous, "Set EVERCRAFT_PREVIOUS_BUILD to the previous checkout");
  let root = previous;
  let unavailable = false;
  let disconnected = false;
  const server = await serveHomeScreen(() => root, {
    connection: () => disconnected ? "offline" : unavailable ? "unavailable" : "online",
  });
  const { base } = server;
  const device = process.env.EVERCRAFT_INSTALL_DEVICE || "iPhone 13";
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "evercraft-install-qa-"));
  let context;
  async function launch(offline = false) {
    context = await chromium.launchPersistentContext(profile, { ...devices[device],
      executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
      // The service worker can fetch directly, outside the context's Playwright route.
      args: ["--no-sandbox", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
      reducedMotion: "reduce" });
    await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
    await useLocalLibrary(context, "Install QA");
    await context.setOffline(offline);
    const startupPages = context.pages();
    const page = await context.newPage();
    await Promise.all(startupPages.map(startupPage => startupPage.close()));
    page.setDefaultTimeout(12000);
    return page;
  }
  async function pins(dir) {
    const worker = await fs.readFile(path.join(dir, "sw.js"), "utf8");
    const html = await fs.readFile(path.join(dir, "index.html"), "utf8");
    const asset = file => {
      const found = new Set(html.match(new RegExp(file.replace(".", "\\.") + "\\?v=[\\w.\\-]+", "g")));
      assert.equal(found.size, 1, file + " must have one shell pin");
      return found.values().next().value;
    };
    const classic = html.match(/<script type="application\/json" id="ec5-classic-scripts">([\s\S]*?)<\/script>/);
    return {
      version: worker.match(/var V='(ec[^']+)'/)[1],
      app: asset("app.js"),
      css: asset("styles.css"),
      scripts: classic ? JSON.parse(classic[1]) : [],
      reportsVersion: worker.includes("shell-version"),
    };
  }
  async function shell(page, dir) {
    const expected = await pins(dir);
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const ready = await page.evaluate(async ({ version, app, css, reportsVersion }) => {
        const controller = navigator.serviceWorker.controller;
        const registration = await navigator.serviceWorker.getRegistration();
        if (!controller || controller !== registration?.active || controller.state !== "activated") return false;
        const active = reportsVersion ? await new Promise(resolve => {
          const channel = new MessageChannel();
          const timeout = setTimeout(() => finish(null), 500);
          function finish(value) { clearTimeout(timeout); channel.port1.close(); resolve(value); }
          channel.port1.onmessage = event => finish(event.data);
          controller.postMessage({ type: "shell-version" }, [channel.port2]);
        }) : version;
        if (active !== version) return false;
        const cache = await caches.open(version);
        const response = await cache.match("index.html");
        const html = response && await response.text();
        return html && html.includes(app) && html.includes(css) &&
          !!await cache.match(app) && !!await cache.match(css);
      }, expected);
      if (ready) {
        const entries = [...new Set(["index.html", expected.app, expected.css, ...expected.scripts])];
        const digests = await page.evaluate(async ([version, entries]) => {
          const cache = await caches.open(version);
          return Promise.all(entries.map(async entry => {
            const response = await cache.match(entry);
            const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
            return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
          }));
        }, [expected.version, entries]);
        for (const [index, entry] of entries.entries()) {
          const bytes = await fs.readFile(path.join(dir, entry.split("?")[0]));
          assert.equal(digests[index], createHash("sha256").update(bytes).digest("hex"),
            entry + " must match the exact bytes in " + expected.version);
        }
        return expected;
      }
      await page.waitForTimeout(100);
    }
    const detail = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return {
        controller:navigator.serviceWorker.controller?.state,
        active:registration?.active?.state,
        waiting:registration?.waiting?.state,
        installing:registration?.installing?.state,
        caches:await caches.keys(),
      };
    });
    assert.fail("The expected worker and pinned shell must be active: "+JSON.stringify(detail));
  }
  const readSaved = page => page.evaluate(() => {
    const { decks, prefs } = JSON.parse(localStorage.ec5);
    const { name, cards, pr, runs, cover, notes, cmd, kind } = decks["qa-gisa"];
    const sample = {kind: decks.gisa.kind, name: decks.gisa.name, cards: decks.gisa.cards};
    const account = localStorage.getItem("evercraft:installed-pilot:v1:session");
    return { name, cards, pr, runs, cover, notes, cmd, prefs, account, kind, sample };
  });
  try {
    let page = await launch();
    const oldVersion = (await pins(previous)).version;
    await page.goto(base + "#/home");
    await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
    await shell(page, previous);
    const budget = await openBudgetSettings(page, base);
    if (await budget.evaluate(control => control.tagName === "SELECT")) {
      await budget.selectOption("20");
    } else {
      await page.getByRole("radio", { name: "$20", exact: true }).check();
    }
    await page.evaluate(card => {
      const state = JSON.parse(localStorage.ec5);
      // Home resumes opened user decks only. Exercise a saved copy and
      // keep the original sample available for a separate preservation check.
      const deck = state.decks["qa-gisa"] = {
        ...structuredClone(state.decks.gisa), id: "qa-gisa", kind: "built", opened: Date.now(),
      };
      deck.name = "Install QA · Gisa";
      deck.cover = { art: "img/ghoulcaller-gisa-art.webp" };
      deck.notes = [{ text: "Disposable installation update note" }];
      deck.pr["sol-ring"] = {
        id: card.id, set: card.set, set_name: card.set_name, cn: card.collector_number,
        finish: "foil", normal: card.image_uris.normal, large: card.image_uris.large, tcg: card.tcgplayer_id,
      };
      localStorage.ec5 = JSON.stringify(state);
      localStorage.setItem("evercraft:installed-pilot:v1:session",
        JSON.stringify({ access: "a".repeat(43), expires: Date.now()+3600000 }));
    }, foil);
    await page.goto(base + "?fixture=1#/analysis/qa-gisa");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
    const score = page.locator("#anrating");
    await score.waitFor();
    const scoreText = await score.innerText();
    const saved = await readSaved(page);
    assert.equal(saved.kind, "built");
    assert.equal(saved.sample.kind, "sample");
    assert.notEqual(saved.sample.name, saved.name);
    assert.deepEqual(saved.sample.cards, saved.cards);
    assert(saved.runs.some(run => run.manual));
    assert.equal(saved.pr["sol-ring"].finish, "foil");
    assert.equal(String(saved.prefs.budget), "20");
    assert.equal(JSON.parse(saved.account).access, "a".repeat(43));

    await context.close();
    page = await launch();
    await page.goto(base + "#/home");
    await shell(page, previous);
    assert.deepEqual(await readSaved(page), saved);

    async function update(dir) {
      root = dir;
      await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
      if ((await pins(dir)).version.includes("-update-coherence1")) {
        await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration()).waiting?.state === "installed");
        page = await activateWaitingWorker(context, page, base);
        await page.goto(base + "#/home");
      }
      const expected = await shell(page, dir);
      await page.reload();
      assert(await page.evaluate(app => Array.from(document.scripts).some(script => script.src.endsWith(app)), expected.app));
      if (expected.scripts.length) {
        const startup = await page.evaluate(pins => {
          const src = element => element.getAttribute(element.tagName === "SCRIPT" ? "src" : "href");
          const find = selector => Array.from(document.querySelectorAll(selector), src).filter(url => pins.includes(url));
          return {
            loaded: find("script[src]"),
            preloaded: find('link[rel="preload"][as="script"]'),
          };
        }, expected.scripts);
        assert.deepEqual(startup.loaded, expected.scripts);
        assert.deepEqual(startup.preloaded, expected.scripts);
      }
      assert.deepEqual(await readSaved(page), saved);
    }
    await update(baseline);
    await page.goto(base + "#/analysis/qa-gisa");
    assert.equal(await page.locator("#anrating").innerText(), scoreText);
    await page.getByRole("heading", { name: "Analysis History", exact: true }).waitFor();
    const updatedBudget = await openBudgetSettings(page, base);
    assert.equal(await updatedBudget.inputValue(), "20");
    await page.goto(base + "#/list/qa-gisa");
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
      console.log(oldVersion + " → " + (await pins(baseline)).version +
        ": reopened exact foil, analysis, history and preferences. Reproduced the historical HTTP 503 fallback gap.");
      if(!fixedBuild)return;
    }
    if(fixedBuild)await update(fixedBuild);
    const releaseBuild=fixedBuild||baseline;
    const active = await shell(page, releaseBuild);
    if (active.app.includes("-diagnostics1")) {
      await page.goto(base + "#/help");
      await page.getByText("Technical diagnostics", { exact: true }).click();
      await page.getByRole("button", { name: "Show diagnostic report" }).click();
      await page.waitForFunction(() => document.getElementById("diagnostic-report")?.value.includes("Active worker:"));
      const report = await page.getByRole("textbox", { name: "Diagnostic report" }).inputValue();
      assert(report.split("\n").includes("Active worker: " + active.version));
      assert(report.split("\n").includes("App build: " + active.app.split("?v=")[1]));
    }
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
    console.log(device + " " + (await pins(releaseBuild)).version +
      ": offline relaunch and HTTP 503 fallback recovered on the same profile without clearing saved data.");
  } finally {
    await context?.close();
    await server.close();
    await fs.rm(profile, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
