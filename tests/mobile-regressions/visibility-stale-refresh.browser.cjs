const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");

const engine = process.env.EVERCRAFT_QA_ENGINE === "webkit" ? "webkit" : "chromium";
const profiles = engine === "webkit" ? [[390, 844]] : [[360, 800], [1363, 900]];

function decks(n) {
  const d = {};
  for (let i = 0; i < n; i++) {
    const id = "deck" + i;
    d[id] = { id, kind: "personal", name: "Deck " + (i + 1), cmd: ["ghoulcaller-gisa"], cards: { "ghoulcaller-gisa": 1, "sol-ring": 1, swamp: 20 }, pr: {}, status: "draft", runs: [], notes: [], visibility: "private", audiences: { friends: false, pods: [], discover: false } };
  }
  return d;
}

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  const moduleSource = fs.readFileSync(path.join(process.cwd(), "deck-visibility/visibility-ui.mjs"), "utf8");
  try {
    for (const [width, height] of profiles) {
      const context = await browser.newContext({ ...(width < 1000 ? devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"] : {}), viewport: { width, height }, reducedMotion: "reduce", serviceWorkers: "block" });
      try {
        await useLocalLibrary(context, "Visibility stale QA", { decks: decks(6) });
        await context.route("**/*", route => route.request().method() === "GET" && new URL(route.request().url()).origin === new URL(host.base).origin ? route.continue() : route.abort());
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", e => errors.push(e.message));
        page.setDefaultTimeout(15000);
        await page.goto(host.base + "#/decks");
        await page.locator('[data-dmore="deck0"]').first().waitFor();
        await page.evaluate(async source => {
          const mod = await import(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
          const state = {
            deck0: { visibility: "public", active: true, version: 1 },
            deck1: { visibility: "private", active: false, version: 1 },
            deck2: { visibility: "friends", active: false, version: 1 },
            deck3: { visibility: "public", active: true, version: 1 },
            deck4: { visibility: "private", active: false, version: 1 },
            deck5: { visibility: "friends", active: false, version: 1 },
          };
          window.__vis = { state, reads: [] };
          const port = {
            async prepareVisibility(id) {
              window.__vis.reads.push(id);
              const s = state[id];
              return {
                visibility: s.visibility,
                active: s.active,
                version: s.version,
                async commit(choice) {
                  if (id === "deck1" || id === "deck2") {
                    state[id] = { visibility: "friends", active: false, version: s.version + 1 };
                    throw Object.assign(new Error("stale"), { status: 409, code: "stale_publication" });
                  }
                  s.visibility = choice;
                  s.active = choice === "public";
                  s.version += 1;
                  return { visibility: choice, version: s.version, currentVisibility: choice, currentVersion: s.version, publication: { status: "not-published" } };
                },
              };
            },
          };
          window.__ui = mod.createDeckVisibilityUI({
            port,
            host: {
              icons: {},
              closeIcon: "×",
              openSheet: html => {
                document.querySelector('[data-dmore="deck0"]').click();
                const sheet = document.querySelector(".sheet.deck-options-sheet:not([data-dismissing])");
                const scroll = sheet.querySelector(".sheet-scroll") || sheet;
                const chrome = scroll.querySelector(".sheet-chrome");
                scroll.innerHTML = html;
                if (chrome) scroll.prepend(chrome);
                return sheet;
              },
              closeSheet: () => document.querySelector(".sheet [data-a=closesheet]")?.click() || document.querySelectorAll(".sheet,.sheet-bg").forEach(n => n.remove()),
              deckName: id => document.querySelector("#dt-" + CSS.escape(id) + " h2")?.textContent || id,
              libraryDecks: () => [...document.querySelectorAll("#dlist .library-cover")].map(t => ({ id: t.id.slice(3) })),
            },
          });
          window.__ui.start();
        }, moduleSource);

        const sheet = page.locator(".sheet.ec-visibility-sheet");
        await page.evaluate(() => window.__ui.openSingle("deck1", null));
        await sheet.locator("[data-visibility-choice]").first().waitFor();
        const labels = await sheet.locator("[data-visibility-choice]").evaluateAll(nodes => nodes.map(n => n.innerText.replace(/\s+/g, " ").trim()));
        assert.equal(labels.length, 3);
        assert.match(labels[0], /^Public/);
        assert.match(labels[1], /^Friends only/);
        assert.match(labels[2], /^Private/);
        assert.match(labels[2], /Only you/);
        const opacity = await sheet.evaluate(node => getComputedStyle(node).getPropertyValue("--ec-glass-opacity").trim());
        assert.equal(opacity, ".94", "visibility sheet uses readable glass opacity");

        await sheet.locator('[data-visibility-choice="public"]').click();
        await page.waitForFunction(() => /changed elsewhere/.test(document.querySelector("[data-visibility-state]")?.textContent || ""));
        const singleCopy = await sheet.locator("[data-visibility-state]").innerText();
        assert.match(singleCopy, /changed elsewhere/);
        assert.match(singleCopy, /latest setting/);
        assert.doesNotMatch(singleCopy, /close and open/i);
        assert.equal(await sheet.locator('[aria-checked="true"]').getAttribute("data-visibility-choice"), "friends");
        await page.keyboard.press("Escape").catch(() => {});
        await page.evaluate(() => document.querySelectorAll(".sheet,.sheet-bg").forEach(n => n.remove()));

        await page.locator("[data-library-select]").click();
        await page.locator("#dt-deck0 .dt-hit").click();
        await page.locator("#dt-deck2 .dt-hit").click();
        await page.locator("[data-library-selection-visibility]").click();
        await sheet.locator("[data-visibility-choice]").first().waitFor();
        await page.evaluate(() => { window.__vis.reads = []; });
        await sheet.locator('[data-visibility-choice="private"]').click();
        await sheet.locator("[data-visibility-apply]").click();
        await sheet.locator("[data-visibility-bulk-result]").waitFor();
        assert.equal(await sheet.locator("[data-visibility-bulk-result]").innerText(), "1 deck set to Private. 1 deck could not be changed.");
        const failure = await sheet.locator(".ec-visibility-failures li").innerText();
        assert.match(failure, /Deck 3/);
        assert.match(failure, /still Friends only/);
        assert.doesNotMatch(failure, /not confirmed/);
        assert.match(await sheet.locator("[data-visibility-retry-hint]").innerText(), /stay selected so you can try again/);
        const reads = await page.evaluate(() => window.__vis.reads);
        assert.deepEqual(reads, ["deck2"], "only the failed deck is re-read");
        assert.equal(await page.evaluate(() => window.__vis.state.deck0.visibility), "private");
        assert.equal(await page.evaluate(() => window.__vis.state.deck2.visibility), "friends");
        await sheet.locator(".acts [data-visibility-close]").click();
        assert.equal(await page.locator("[data-library-selection-count]").innerText(), "1 selected");
        assert.deepEqual(errors, []);
        console.log(engine, width, "ok");
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
