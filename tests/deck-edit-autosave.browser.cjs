const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

// Permanent regression suite: Deck Edit auto-saves every mutation immediately
// with no manual Save button / unsaved-changes bar, and retains all changes
// across backing out to Deck Library and full page reloads (app close/reopen).
const live = process.env.EVERCRAFT_AUTOSAVE_LIVE || "";
const onlyEngine = process.env.EVERCRAFT_QA_ENGINE || "";

const mercado = { pid: "909e62fa-4585-495e-812b-5df56af24610" };

function seedDeck() {
  return {
    id: "autosave-qa",
    name: "AutoSave QA Deck",
    kind: "built",
    status: "draft",
    cmd: ["ghoulcaller-gisa"],
    cards: {
      "ghoulcaller-gisa": 1,
      "sol-ring": 1,
      "swamp": 12,
    },
    pr: {},
    runs: [],
    visibility: "private",
  };
}

async function runProfile(browser, label, contextOptions) {
  const ctx = await browser.newContext({
    ...contextOptions,
    serviceWorkers: "block",
    reducedMotion: "reduce",
  });
  await useLocalLibrary(ctx, "AutoSave QA", { decks: { "autosave-qa": seedDeck() } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const pageErrors = [];
  page.on("pageerror", err => pageErrors.push(err.message));

  const press = async locator => {
    if (contextOptions.hasTouch) await locator.tap();
    else await locator.click();
  };

  const assertNoSaveBar = async step => {
    const count = await page.locator("#ub, #ubsave, #ubn").count();
    assert.equal(count, 0, label + " (" + step + "): manual Save bar must not exist in DOM");
    const bodyHasUb = await page.evaluate(() => document.body.classList.contains("has-ub"));
    assert.equal(bodyHasUb, false, label + " (" + step + "): body must not have has-ub class");
  };

  const storedDeck = () =>
    page.evaluate(() => JSON.parse(localStorage.ec5).decks["autosave-qa"]);

  try {
    await page.goto(base + "#/list/autosave-qa");
    await page.locator("#g-sol-ring").waitFor();
    await assertNoSaveBar("initial load");

    // 1. Add a card via Quick Add -> persists immediately without clicking Save
    const quickInput = page.locator("#deck-quick-query");
    await quickInput.fill("Arcane Signet");
    const quickRow = page.locator('#deck-quick-results button[data-quick-add]').first();
    await quickRow.waitFor();
    await press(quickRow);
    await page.locator("#g-arcane-signet").waitFor();
    await assertNoSaveBar("after quick add");
    let saved = await storedDeck();
    assert.equal(saved.cards["arcane-signet"], 1, label + ": Arcane Signet auto-saved immediately");

    // 2. Increase basic land quantity via Card Viewer + button -> persists immediately
    await press(page.locator("#g-swamp .open, #g-swamp [data-card]").first());
    const plusBtn = page.locator('.viewer [data-inc="swamp"]');
    await plusBtn.waitFor();
    await press(plusBtn);
    await page.waitForFunction(() => JSON.parse(localStorage.ec5).decks["autosave-qa"].cards.swamp === 13);
    await assertNoSaveBar("after quantity +1");
    await press(page.locator('.viewer button[data-a="close"]'));
    await page.locator(".viewer").waitFor({ state: "detached" });

    // 3. Remove a card via card quick menu -> persists immediately, and Undo also auto-saves!
    await press(page.locator("#g-sol-ring .ec-card-quick-trigger"));
    const removeBtn = page.getByRole("button", { name: "Remove from deck", exact: true });
    await removeBtn.waitFor();
    await press(removeBtn);
    await page.waitForFunction(() => !JSON.parse(localStorage.ec5).decks["autosave-qa"].cards["sol-ring"]);
    await assertNoSaveBar("after remove card");

    // 4. Undo from the floating toast -> restores Sol Ring AND auto-saves immediately!
    const undoBtn = page.locator('.ec-notice [data-a="undo"]');
    await undoBtn.waitFor();
    await press(undoBtn);
    await page.waitForFunction(() => JSON.parse(localStorage.ec5).decks["autosave-qa"].cards["sol-ring"] === 1);
    await assertNoSaveBar("after undo restore");

    // Now remove Sol Ring again so we verify removal persists across reload
    await press(page.locator("#g-sol-ring .ec-card-quick-trigger"));
    await page.getByRole("button", { name: "Remove from deck", exact: true }).waitFor();
    await press(page.getByRole("button", { name: "Remove from deck", exact: true }));
    await page.waitForFunction(() => !JSON.parse(localStorage.ec5).decks["autosave-qa"].cards["sol-ring"]);

    // 5. Change commander printing -> persists immediately with clean "Printing updated" toast
    await press(page.locator("#sec-Commander .ec-card-quick-trigger").first());
    await press(page.getByRole("button", { name: "Change printing or finish", exact: true }));
    const option = page.locator('.sheet [data-pid="' + mercado.pid + '"]');
    await option.waitFor();
    await press(option);
    await press(page.getByRole("button", { name: /Use this printing/ }));
    await page.locator(".sheet").waitFor({ state: "detached" });
    await page.waitForFunction(
      pid => JSON.parse(localStorage.ec5).decks["autosave-qa"].pr?.["ghoulcaller-gisa"]?.id === pid,
      mercado.pid
    );
    const toastText = await page.locator(".ec-notice, .toast").first().textContent().catch(() => "");
    assert.equal(/in draft/i.test(toastText || ""), false, label + ": toast must not say in draft: " + toastText);
    await assertNoSaveBar("after printing change");

    // 6. Rename deck inline -> persists immediately
    const renameBtn = page.locator('button[aria-label="Edit deck name"]');
    await press(renameBtn);
    const titleEl = page.locator("#listmain .decklist-title-text[contenteditable]");
    await titleEl.waitFor();
    await titleEl.evaluate(el => { el.textContent = "AutoSave Verified Deck"; });
    await press(page.locator('button[aria-label="Save deck name"]'));
    await page.waitForFunction(() => JSON.parse(localStorage.ec5).decks["autosave-qa"].name === "AutoSave Verified Deck");
    await assertNoSaveBar("after rename");

    // 7. Back out via header back button and reload page (simulating app close & reopen)
    await press(page.locator('header.bar a.ib').first());
    await page.waitForFunction(() => !location.hash.startsWith("#/list/"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.goto(base + "#/list/autosave-qa");
    await page.locator("#g-arcane-signet").waitFor();
    await assertNoSaveBar("after back out + reload");

    saved = await storedDeck();
    assert.equal(saved.name, "AutoSave Verified Deck", label + ": renamed title persisted");
    assert.equal(saved.cards["arcane-signet"], 1, label + ": added card persisted");
    assert.equal(saved.cards.swamp, 13, label + ": quantity edit persisted");
    assert.equal(saved.cards["sol-ring"], undefined, label + ": removed card stayed removed");
    assert.equal(saved.pr["ghoulcaller-gisa"]?.id, mercado.pid, label + ": printing persisted");
    assert.equal(await page.locator("#g-sol-ring").count(), 0, label + ": removed card not rendered");
    assert.equal(await page.locator("#listmain .decklist-title-text").textContent().then(t => t.trim()), "AutoSave Verified Deck");
    assert.deepEqual(pageErrors, [], label + ": zero page errors");

    console.log("PASS " + label);
  } finally {
    await ctx.close();
  }
}

let host, base;
(async () => {
  host = live ? null : await serveHomeScreen(() => process.cwd());
  base = live || host.base;
  const browsers = {};
  try {
    if (!onlyEngine || onlyEngine === "webkit") {
      browsers.webkit = await webkit.launch();
      await runProfile(browsers.webkit, "iPhone WebKit 390x844", {
        ...devices["iPhone 13"],
        viewport: { width: 390, height: 844 },
      });
      await runProfile(browsers.webkit, "iPhone WebKit 320x568", {
        ...devices["iPhone 13"],
        viewport: { width: 320, height: 568 },
      });
    }
    if (!onlyEngine || onlyEngine === "chromium") {
      browsers.chromium = await chromium.launch({
        executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
        args: ["--no-sandbox"],
      });
      await runProfile(browsers.chromium, "Android Pixel 7 Chromium 390x844", {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
      });
      await runProfile(browsers.chromium, "Desktop Chromium 1440x900", {
        viewport: { width: 1440, height: 900 },
        hasTouch: false,
      });
    }
  } finally {
    for (const b of Object.values(browsers)) await b.close();
    if (host) await host.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
