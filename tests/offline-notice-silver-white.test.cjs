"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

// Silver White (#1097): the offline "Live site unavailable" notice is a
// functional control, so its Try again button uses the exact Edit deck silver
// material instead of the retired blue-violet paint.
const sw = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
const notice = sw.match(/<aside id="offline-shell-notice"[\s\S]*?<\/aside>/);

test("offline notice Try again button uses the Silver White material", () => {
  assert(notice, "offline notice markup present in sw.js");
  const button = notice[0].match(/<button[^>]*>Try again<\/button>/);
  assert(button, "Try again button present");
  assert.match(button[0], /background:#adb1b5 linear-gradient\(180deg,#ececee,#adb1b5\)/);
  assert.match(button[0], /color:#131313/);
  assert.match(button[0], /min-height:44px/, "44px touch target kept");
  assert.match(button[0], /onclick="location\.reload\(\)"/, "reload behavior kept");
});

test("offline notice carries no retired blue-violet paint", () => {
  assert(notice, "offline notice markup present in sw.js");
  for (const retired of ["#777bd1", "#28294b", "#45495a", "#171a24"]) {
    assert(!notice[0].toLowerCase().includes(retired), "retired color " + retired);
  }
  assert.match(notice[0], /Live site unavailable\. Showing the saved version\./, "copy unchanged");
});

test("offline notice and Try again button use the shared Inter family", () => {
  assert(notice, "offline notice markup present in sw.js");
  const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  assert.match(css, /--font:"Inter",/);
  const panel = notice[0].match(/<aside[^>]*>/)[0];
  const button = notice[0].match(/<button[^>]*>Try again<\/button>/)[0];
  for (const markup of [panel, button]) {
    assert(markup.includes("font:var(--ec-type-subhead) var(--font)"), markup);
    assert(!markup.includes("system-ui"));
  }
  assert.match(button, /min-height:44px/);
});
