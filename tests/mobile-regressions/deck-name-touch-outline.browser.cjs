const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  let browser;
  try {
    browser = await (wk ? webkit.launch() : chromium.launch({
      executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"],
    }));
    for (const width of [320, 390]) {
      const context = await browser.newContext({
        ...devices[wk ? "iPhone 13" : "Pixel 7"], viewport: { width, height: 844 },
        serviceWorkers: "block", reducedMotion: "reduce",
      });
      try {
        await useLocalLibrary(context, "Deck name focus QA", { decks: {
          "name-outline": { id: "name-outline", kind: "personal", name: "Endless Horde QA",
            cmd: ["ghoulcaller-gisa"], cards: { "ghoulcaller-gisa": 1, "sol-ring": 1, swamp: 24 },
            pr: {}, status: "draft", runs: [], notes: [], tests: [], newAt: {}, visibility: "private" },
        }});
        await context.route(url => url.origin !== new URL(host.base).origin, route => route.abort());
        const page = await context.newPage();
        page.setDefaultTimeout(20000);
        const title = page.locator(".decklist-title-text");
        const icon = page.locator(".decklist-rename-icon");
        const outline = el => {
          const css = getComputedStyle(el);
          return { style: css.outlineStyle, shadow: css.boxShadow };
        };
        async function clean(locator, label) {
          assert.deepEqual(await locator.evaluate(outline), { style: "none", shadow: "none" }, label);
        }
        async function read() { return page.evaluate(() => JSON.parse(localStorage.ec5).decks["name-outline"]); }
        async function edit(value, viaIcon = false) {
          await (viaIcon ? icon : title).tap();
          await page.getByRole("textbox", { name: "Deck name", exact: true }).waitFor();
          assert(await title.evaluate(el => el.isContentEditable && el === document.activeElement));
          await clean(title, "native caret, no decorative outline");
          await title.fill(value);
          await clean(title, "no outline during typing");
        }
        for (const route of ["deck", "list"]) {
          await page.goto(host.base + "#/" + route + "/name-outline", { waitUntil: "domcontentloaded" });
          await title.waitFor();
          const original = await read();
          for (const method of ["Done", "check", "cancel", "unchanged"]) {
            const value = method === "unchanged" ? (await read()).name : route + " " + method + " QA";
            const prior = (await read()).name;
            await edit(value, method === "check");
            if (method === "check") await icon.tap();
            else await title.press(method === "cancel" ? "Escape" : "Enter");
            await page.getByRole("button", { name: "Edit deck name", exact: true }).waitFor();
            assert(await title.evaluate(el => el === document.activeElement && !el.isContentEditable));
            await clean(title, route + " " + method + ": no white outline on restored title");
            await clean(icon, route + " " + method + ": no outline on pencil");
            const expected = method === "cancel" ? prior : value;
            assert.equal(await title.textContent(), expected);
            assert.equal((await read()).name, expected);
            assert.deepEqual((await read()).cards, original.cards);
          }
          // Physical Tab navigation must restore a visible, accessible focus cue.
          await title.press("Tab");
          await page.keyboard.press("Shift+Tab");
          assert(await title.evaluate(el => el === document.activeElement));
          assert.equal(await title.evaluate(el => getComputedStyle(el).outlineStyle), "solid");
          await title.tap();
          await clean(title, "touch immediately clears the keyboard-only ring");
          await title.press("Escape");
          await clean(title, "touch cancel remains outline-free");
        }
        await page.goto(host.base + "#/decks");
        await page.locator('[data-dmore="name-outline"]').first().tap();
        await page.getByRole("button", { name: /^Rename deck/ }).tap();
        const field = page.locator("#renamein");
        await field.tap();
        await clean(field, "library rename sheet touch focus");
        await field.fill("Library rename QA");
        await page.getByRole("button", { name: "Save", exact: true }).tap();
        await field.waitFor({ state: "detached" });
        assert.equal((await read()).name, "Library rename QA");
        await page.getByRole("button", { name: "New Deck", exact: true }).tap();
        await page.getByRole("button", { name: /^Build from scratch/ }).tap();
        const newName = page.locator("#ndname");
        await newName.tap();
        await clean(newName, "new deck name touch focus");
        await newName.fill("New deck QA");
        assert.equal(await newName.inputValue(), "New deck QA");
        console.log(width + "px: overview, decklist, Done, check, cancel, unchanged, keyboard restoration, library rename, new deck name");
      } finally { await context.close(); }
    }
  } finally { await browser?.close(); await host.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
