// Focused checks for the #1125 visibility UI copy and result reporting.
import test from "node:test";
import assert from "node:assert/strict";
import {VISIBILITY_CHOICES, choiceListMarkup, currentStateCopy, singleResultCopy, bulkConfirmCopy, bulkResultSummary, singleSheetMarkup} from "../deck-visibility/visibility-ui.mjs";

test("exactly three choices in owner order", () => {
  assert.deepEqual(VISIBILITY_CHOICES.map(c => c.label), ["Public", "Friends only", "Private"]);
});

test("choice markup is a radiogroup with one checked choice and no legacy content", () => {
  const html = choiceListMarkup({selected: "friends"});
  assert.equal((html.match(/role="radio"/g) || []).length, 3);
  assert.equal((html.match(/aria-checked="true"/g) || []).length, 1);
  assert.match(html, /data-visibility-choice="friends"[^>]*/);
  for (const text of ["Pod", "Alex Rivera", "Simulated", "checkbox", "share link"]) assert(!html.includes(text), text);
  const none = choiceListMarkup({selected: "unknown"});
  assert.equal((none.match(/aria-checked="true"/g) || []).length, 0);
  assert.equal((none.match(/tabindex="0"/g) || []).length, 1);
});

test("deck names are escaped", () => {
  const html = singleSheetMarkup({deckName: '<img src=x onerror=alert(1)>', state: {visibility: "private"}});
  assert(!html.includes("<img"));
  assert(html.includes("&lt;img"));
});

test("state copy never claims public discovery without an active publication", () => {
  assert.match(currentStateCopy({visibility: "public", active: false}), /after a successful analysis/);
  assert.match(currentStateCopy({visibility: "public", active: true}), /available in Discovery/);
  assert.match(currentStateCopy({visibility: "unknown", active: false}), /No visibility is set/);
  assert.match(currentStateCopy({visibility: "unknown", active: true}), /earlier public version/);
});

test("single result uses the confirmed current state", () => {
  assert.equal(singleResultCopy("private", {currentVisibility: "private", version: 2, currentVersion: 2}).ok, true);
  assert.match(singleResultCopy("private", {currentVisibility: "private", version: 2, currentVersion: 2}).text, /removed from Discovery/);
  assert.match(singleResultCopy("public", {currentVisibility: "public", version: 3, currentVersion: 3, publication: {status: "not-published", reason: "deck-incomplete"}}).text, /after a successful analysis/);
  assert.match(singleResultCopy("friends", {currentVisibility: "public", version: 3, currentVersion: 4}).text, /changed elsewhere/);
  assert.equal(singleResultCopy("friends", {}).ok, false);
});

test("bulk confirmation shows count and what becomes public", () => {
  const items = [{deckId: "a", visibility: "private"}, {deckId: "b", visibility: "friends"}, {deckId: "c", visibility: "public", active: true}];
  const pub = bulkConfirmCopy("public", items);
  assert.match(pub, /^Set 3 decks to Public\./);
  assert.match(pub, /2 decks will become public/);
  const priv = bulkConfirmCopy("private", items);
  assert.match(priv, /2 decks will be removed from Discovery or friends/);
  assert.match(bulkConfirmCopy("friends", [{deckId: "a", visibility: "friends"}]), /^Set 1 deck to Friends only\./);
});

test("bulk partial failure is reported truthfully", () => {
  const ids = ["a", "b", "c"];
  const partial = bulkResultSummary("private", ids, {results: [
    {deckId: "a", ok: true, currentVisibility: "private"},
    {deckId: "b", ok: false, currentVisibility: "public", error: "conflict"},
    {deckId: "c", ok: true, currentVisibility: "public"}
  ]});
  assert.deepEqual(partial.changed, ["a"]);
  assert.deepEqual(partial.failed.map(f => f.deckId), ["b", "c"]);
  assert.equal(partial.text, "1 deck set to Private. 2 decks could not be changed.");
  const missing = bulkResultSummary("public", ids, null);
  assert.equal(missing.changed.length, 0);
  assert.equal(missing.text, "No decks were changed. 3 decks could not be set to Public.");
  const all = bulkResultSummary("friends", ["a"], {results: [{deckId: "a", ok: true, currentVisibility: "friends"}]});
  assert(all.complete);
});

test("existing decks without a new setting never read as Private unless old sharing is proven absent", () => {
  const unset = currentStateCopy({visibility: "unknown", active: false});
  assert.match(unset, /No visibility is set/);
  assert.match(unset, /earlier sharing with friends, a pod or a link stays as it was/);
  assert(!/Private/.test(unset));
  const shared = currentStateCopy({visibility: "unknown", active: false, legacySharing: "shared"});
  assert.match(shared, /still shared the old way/);
  assert(!/Private\./.test(shared));
  assert.equal(currentStateCopy({visibility: "unknown", active: false, legacySharing: "none"}), "Private. Only you can view this deck.");
  const earlier = currentStateCopy({visibility: "unknown", active: true, legacySharing: "none"});
  assert.match(earlier, /earlier public version/);
  assert(!/^Private/.test(earlier));
});
