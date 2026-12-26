const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const helpers = app.slice(app.indexOf("function deckSaveError("), app.indexOf("function xs(options)"));
const { rebaseDeckListDraft: rebase } = vm.runInNewContext(helpers + "\n({rebaseDeckListDraft})");
const plain = value => JSON.parse(JSON.stringify(value));

test("rebaseDeckListDraft clears a saved printing when undone back to null", () => {
  const deck = {
    cmd: ["c"],
    cards: { c: 1, plains: 36 },
    pr: { c: { id: "p-new", finish: "foil" } },
  };
  const undoDraft = {
    baseCmd: ["c"],
    base: deck.cards,
    basePr: deck.pr,
    qty: deck.cards,
    pr: { c: null },
  };
  const merged = plain(rebase(undoDraft, deck));
  assert.deepEqual(merged.pr, {});
});

test("rebaseDeckListDraft treats null printing as no-op when no printing was saved", () => {
  const deck = {
    cmd: ["c"],
    cards: { c: 1, plains: 36 },
    pr: {},
  };
  const draft = {
    baseCmd: ["c"],
    base: deck.cards,
    basePr: {},
    qty: deck.cards,
    pr: { c: null },
  };
  const merged = plain(rebase(draft, deck));
  assert.deepEqual(merged.pr, {});
});

test("Deck Edit removes manual #ub Save bar and wires instant auto-save + lifecycle flush hooks", () => {
  assert.equal(app.includes('id="ub"'), false, "manual #ub draft toolbar must be removed from dock markup");
  assert.equal(app.includes('id="ubsave"'), false, "manual #ubsave button must be removed from dock markup");
  assert.equal(app.includes("Printing updated in draft"), false, "stale in-draft printing toast copy must be removed");
  assert.equal(app.includes("Commander updated in draft"), false, "stale in-draft commander toast copy must be removed");
  assert.equal(app.includes("Added to draft"), false, "stale added-to-draft toast copy must be removed");
  assert.match(app, /function autoSaveDeck\(/, "autoSaveDeck helper must exist");
  assert.match(app, /function flushPendingDeckChanges\(/, "flushPendingDeckChanges helper must exist");
  assert.match(app, /window\.addEventListener\("pagehide",flushPendingDeckChanges\)/, "pagehide flush listener must exist");
  assert.match(app, /window\.addEventListener\("beforeunload",flushPendingDeckChanges\)/, "beforeunload flush listener must exist");
  assert.match(app, /window\.addEventListener\("hashchange",flushPendingDeckChanges\)/, "hashchange flush listener must exist");
  assert.match(app, /document\.addEventListener\("visibilitychange",\(\)=>\{if\(document\.hidden\)flushPendingDeckChanges\(\);\}\)/, "visibilitychange flush listener must exist");
});
