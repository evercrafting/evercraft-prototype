const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const printing = require("./fixtures/viewer-printings.json").find(card => card.name === "Sol Ring");
const fixture = {
  session: { name: "Local persistence QA" },
  prefs: { noInfinite: true, target: 3, budget: 25 },
  pins: ["kaalia"],
  decks: {
    kaalia: {
      id: "kaalia", name: "Disposable Kaalia", kind: "sample",
      cmd: ["kaalia-of-the-vast"], cards: { "kaalia-of-the-vast": 1, "sol-ring": 1, plains: 93, mountain: 4 },
      pr: { "sol-ring": { id: printing.id, set: printing.set, cn: printing.collector_number, finish: "foil",
        normal: printing.image_uris.normal, large: printing.image_uris.large } },
      cover: { art: "img/ghoulcaller-gisa-art.webp" }, protect: ["Windcrag Siege"],
      visibility: "private", audiences: { friends: false, pods: [], discover: false }, edited: 9, created: 1, opened: 100,
      notes: [{ text: "Disposable match note" }], tests: [], newAt: {}, status: "draft", target: 3,
      runs: [{ manual: true, at: 9, score: 24, bracket: 2, key: "prior analysis", list: { plains: 93 } }],
    },
  },
};

async function contextFor(browser, device, initial = JSON.stringify(fixture), failRead = false) {
  const context = await browser.newContext({ ...devices[device], serviceWorkers: "block" });
  await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
  await context.addInitScript(({ initial, failRead }) => {
    window.__EC5_LOCAL_DECK_MODE = true;
    localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
    if (localStorage.getItem("ec5") === null) localStorage.setItem("ec5", initial);
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    if (failRead) {
      window.qaReadBlocked = true;
      Storage.prototype.getItem = function (key) {
        if (key === "ec5" && window.qaReadBlocked) throw new DOMException("Fixture storage unavailable", "SecurityError");
        return get.call(this, key);
      };
    }
    Storage.prototype.setItem = function (key, value) {
      if (key === "ec5" && window.qaConcurrentSnapshot) {
        set.call(this, key, window.qaConcurrentSnapshot);
        delete window.qaConcurrentSnapshot;
        throw new DOMException("Fixture quota exceeded during a competing commit", "QuotaExceededError");
      }
      if (key === "ec5" && window.qaWriteBlocked) throw new DOMException("Fixture quota exceeded", "QuotaExceededError");
      return set.call(this, key, value);
    };
  }, { initial, failRead });
  return context;
}

function raw(page) { return page.evaluate(() => localStorage.getItem("ec5")); }
async function openList(page, deck = "kaalia") {
  await page.goto(base + "#/list/" + deck);
  await page.getByRole("button", { name: /^Rename deck:/ }).waitFor();
}
async function rename(page, name) {
  await page.getByRole("button", { name: /^Rename deck:/ }).tap();
  await page.getByRole("textbox", { name: "Deck name", exact: true }).fill(name);
  await page.locator(".decklist-name-form").getByRole("button", { name: "Save" }).tap();
}

async function adjustBasic(page, slug, count) {
  await page.locator("#g-"+slug+" button.open").tap();
  const viewer = page.getByRole("dialog", { name: "Card viewer" });
  for(let i=0;i<count;i++)await viewer.getByRole("button", { name: "Add a copy" }).tap();
  await viewer.getByRole("button", { name: "Close and return" }).tap();
}
async function concurrentDeckDraft(browser, device) {
  const context = await contextFor(browser, device);
  try {
    const editing = await context.newPage();
    await openList(editing);
    await adjustBasic(editing, "plains", 1);
    const writer = await context.newPage();
    await openList(writer);
    await rename(writer, "Keep newer title");
    await adjustBasic(writer, "mountain", 2);
    await writer.locator("#ubsave").tap();
    await writer.locator(".toast.success-toast").getByText("Draft saved.", { exact: true }).waitFor();
    const newer = JSON.parse(await raw(writer));
    assert.equal(newer.decks.kaalia.cards.mountain, 6);
    await editing.locator("#ubsave").tap();
    const merged = JSON.parse(await raw(editing));
    assert.equal(merged.decks.kaalia.cards.plains, 94, "the older tab should save its nonconflicting change");
    assert.equal(merged.decks.kaalia.cards.mountain, 6, "preserve the other tab's card edit");
    assert.equal(merged.decks.kaalia.name, "Keep newer title");
    for(const key of ["pr","cmd","notes","runs","cover","audiences","visibility"]){
      assert.deepEqual(merged.decks.kaalia[key], newer.decks.kaalia[key]);
    }
    await editing.locator(".toast.success-toast").getByText("Draft saved.", { exact: true }).waitFor();
    assert.equal(await editing.locator("#library-save-notice").count(), 0);
    await editing.getByRole("button", { name: "Rename deck: Keep newer title" }).waitFor();
    // A subsequent save in the rebased tab must not reintroduce the old snapshot.
    await adjustBasic(editing, "plains", 1);
    await editing.locator("#ubsave").tap();
    const afterSecond = JSON.parse(await raw(editing));
    assert.equal(afterSecond.decks.kaalia.cards.plains, 95);
    assert.equal(afterSecond.decks.kaalia.cards.mountain, 6);

    await writer.reload();
    await openList(writer);
    await adjustBasic(writer, "plains", 2);
    await adjustBasic(editing, "plains", 1);
    await writer.locator("#ubsave").tap();
    const competing = await raw(writer);
    await editing.locator("#ubsave").tap();
    await editing.locator(".toast").getByText(/same card changed/i).waitFor();
    assert.equal(await raw(editing), competing, "do not overwrite an overlapping card edit");
    assert.equal(await editing.locator("#ubsave").isVisible(), true, "keep the unsaved edit");
    assert.equal(await editing.locator("#library-save-notice").count(), 0);
    await editing.locator('#ubundo').tap();
    await adjustBasic(editing, "mountain", 1);
    await editing.locator("#ubsave").tap();
    assert.equal(JSON.parse(await raw(editing)).decks.kaalia.cards.plains, 97);
    assert.equal(JSON.parse(await raw(editing)).decks.kaalia.cards.mountain, 7);
  } finally { await context.close(); }
}

async function playtestRetry(browser, device) {
  const context = await contextFor(browser, device);
  const page = await context.newPage();
  await page.goto(base + "#/play/gandalf");
  await page.getByText("Trial swaps & notes", { exact: true }).tap();
  const observation = page.getByRole("textbox", { name: "Observation" });
  await observation.fill("One saved observation");
  const save = page.locator('[data-a="ptsave"]');
  await page.evaluate(() => { window.qaWriteBlocked = true; });
  await save.tap();
  assert.equal(await observation.inputValue(), "One saved observation");
  await page.evaluate(() => { window.qaWriteBlocked = false; });
  await save.tap();
  const notes = JSON.parse(await raw(page)).decks.gandalf.ptnotes;
  assert.deepEqual(notes.map(note => note.text), ["One saved observation"],
    "retrying a failed Playtest note must write one record");
  await context.close();
}

async function main() {
  const engine = process.env.EVERCRAFT_SAVE_QA_ENGINE || "chromium";
  const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const device of engine === "webkit" ? ["iPhone 13"] : ["iPhone 13", "Pixel 7"]) {
      await concurrentDeckDraft(browser, device);
      const context = await contextFor(browser, device);
      const staleTab = await context.newPage();
      await openList(staleTab);
      const saved = JSON.parse(await raw(staleTab));
      assert.deepEqual({ ...saved.decks.kaalia, opened: 100 }, fixture.decks.kaalia,
        "opening a previously saved draft sample must retain quantities, commander, foil, cover, notes and saved analysis");
      assert.equal(saved.prefs.budget, 25);
      const writer = await context.newPage();
      await openList(writer);
      await rename(writer, "First committed edit");
      assert.equal(JSON.parse(await raw(writer)).decks.kaalia.name, "First committed edit");
      await rename(staleTab, "Stale overwrite");
      assert.equal(JSON.parse(await raw(writer)).decks.kaalia.name, "First committed edit",
        "the older tab must not overwrite a newer committed change");
      await staleTab.locator("#decklist-name-error").filter({hasText: /Couldn’t save/}).waitFor();
      assert.equal(await staleTab.locator("#library-save-notice").count(), 0);
      assert.equal(await staleTab.getByRole("textbox", { name: "Deck name", exact: true }).inputValue(), "Stale overwrite");
      await staleTab.close();

      // Stay on an already open screen with the network interrupted.
      await context.setOffline(true);
      const before = await raw(writer);
      await writer.evaluate(() => { window.qaWriteBlocked = true; });
      await rename(writer, "Offline retry");
      assert.equal(await raw(writer), before, "failed storage operations retain the previously committed bytes");
      assert.equal(await writer.getByRole("textbox", { name: "Deck name", exact: true }).inputValue(), "Offline retry");
      await writer.evaluate(() => { window.qaWriteBlocked = false; });
      await writer.locator(".decklist-name-form").getByRole("button", { name: "Save" }).tap();
      await writer.getByRole("button", { name: "Rename deck: Offline retry" }).waitFor();
      await writer.close();
      await context.setOffline(false);
      const reopened = await context.newPage();
      await openList(reopened);
      const deck = JSON.parse(await raw(reopened)).decks.kaalia;
      assert.deepEqual({ ...deck, opened: 100, edited: 9 }, { ...fixture.decks.kaalia, name: "Offline retry" });

      await reopened.locator("#g-plains button.open").tap();
      const viewer = reopened.getByRole("dialog", { name: "Card viewer" });
      await viewer.getByRole("button", { name: "Add a copy" }).tap();
      await viewer.getByRole("button", { name: "Remove a copy" }).tap();
      await viewer.getByRole("button", { name: "Add a copy" }).tap();
      await viewer.getByRole("button", { name: "Add a copy" }).tap();
      await viewer.getByRole("button", { name: "Close and return" }).tap();
      const beforeQuantity = await raw(reopened);
      await context.setOffline(true);
      await reopened.evaluate(() => { window.qaWriteBlocked = true; });
      await reopened.locator("#ubsave").tap();
      assert.equal(await raw(reopened), beforeQuantity);
      await reopened.evaluate(() => { window.qaWriteBlocked = false; });
      await reopened.locator(".toast").getByRole("button", { name: "Retry", exact: true }).tap();
      const savedQuantity = JSON.parse(await raw(reopened)).decks.kaalia;
      assert.equal(savedQuantity.cards.plains, 95);
      for (const key of ["pr", "cmd", "notes", "runs", "cover"]) assert.deepEqual(savedQuantity[key], deck[key]);
      await context.close();

      const brokenBytes = '{"decks":{"repairable":';
      const corrupt = await contextFor(browser, device, brokenBytes);
      const corruptPage = await corrupt.newPage();
      await openList(corruptPage, "gandalf");
      await rename(corruptPage, "Should stay unsaved");
      assert.equal(await raw(corruptPage), brokenBytes, "unreadable saved bytes must survive launch and save attempts");
      await corruptPage.locator("#decklist-name-error").filter({hasText: /Couldn’t save/}).waitFor();
      assert.equal(await corruptPage.locator("#library-save-notice").count(), 0);
      await corrupt.close();

      const blocked = await contextFor(browser, device, JSON.stringify(fixture), true);
      const blockedPage = await blocked.newPage();
      await openList(blockedPage, "gandalf");
      await blockedPage.evaluate(() => { window.qaReadBlocked = false; });
      await rename(blockedPage, "Should stay unsaved");
      assert.equal(await raw(blockedPage), JSON.stringify(fixture), "later storage access must not overwrite a library this tab failed to load");
      await blocked.close();
      const retryContext = await contextFor(browser, device);
      const retryPage = await retryContext.newPage();
      await openList(retryPage);
      await retryPage.evaluate(() => {
        const newer = JSON.parse(localStorage.ec5);
        newer.decks.kaalia.name = "Committed during quota retry";
        window.qaConcurrentSnapshot = JSON.stringify(newer);
      });
      await rename(retryPage, "Must not replace competing commit");
      assert.equal(JSON.parse(await raw(retryPage)).decks.kaalia.name, "Committed during quota retry");
      await retryPage.locator("#decklist-name-error").filter({hasText: /Couldn’t save/}).waitFor();
      assert.equal(await retryPage.locator("#library-save-notice").count(), 0);
      await retryContext.close();

      await playtestRetry(browser, device);
      console.log(device + ": note retry, draft hydration, stale tab, failed and offline saves, closure, and unreadable storage passed.");
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
