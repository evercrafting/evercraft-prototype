// Owner-authorized retirement: the former address migration feature must never initialize.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
test("all authenticated, guest and sign-in routes share a shell with no migration bootstrap or precache", () => {
  for (const name of ["index.html", "sw.js", "app.js", "styles.css", "installed-dock-viewport.css",
    "installed-social/auth/bootstrap.mjs", "installed-social/auth/settings.mjs"]) {
    assert.doesNotMatch(read(name), /(?:move\/notice\.js|ec-move-notice|evercraft:move:v1:|Move my decks|Bring my decks|Move to EverCraft|previous web address|scan-origin-actions|href=["'](?:\.\/)?move\/)/i, name);
  }
  assert.doesNotMatch(read("index.html"), /move\/move\.js/);
});
test("historical notice and transfer JavaScript is inert even when executed on every former origin", () => {
  for (const origin of ["https://joinevercraft.com/", "https://next.joinevercraft.com/", "https://evercrafting.github.io/evercraft-prototype/"]) {
    for (const name of ["move/notice.js", "move/move.js"]) {
      const context = { location: new URL(origin) };
      for (const property of ["document","localStorage","sessionStorage","fetch","setTimeout","window","navigator","indexedDB"])
        Object.defineProperty(context, property, {get(){throw Error(name + " accessed " + property)}});
      vm.runInNewContext(read(name), context);
      assert.equal(context.location.href, origin);
    }
  }
});
test("former direct transfer URL leads back to the same app without checking, importing or deleting anything", () => {
  const html = read("move/index.html");
  assert.match(html, /<meta http-equiv="refresh" content="0;url=\.\.\/">/);
  assert.match(html, /<a href="\.\.\/">Open EverCraft<\/a>/);
  assert.doesNotMatch(html, /<script|<form|<textarea|transfer code|move your|bring these|joinevercraft\.com/i);
  for (const old of ["https://joinevercraft.com/move/", "https://next.joinevercraft.com/move/", "https://evercrafting.github.io/evercraft-prototype/move/"]) {
    const url = new URL("../", old);
    assert.equal(url.origin,new URL(old).origin);
  }
});
test("scanner retains ordinary camera admission and denied-permission fallback on both domains", () => {
  const app = read("app.js");
  const scanner = app.slice(app.indexOf("function ds(mode,photo)"), app.indexOf("// Collections uses the existing public catalog"));
  assert.match(scanner, /if\(photo\)\{scanDeckPhoto\(session,photo\);return\}\s*startCardScanner\(session\);/);
  assert.doesNotMatch(scanner, /location\.origin|Move to|Continue here|\/move\//);
  assert.match(app, /function showCameraRetry\(/);
  assert.match(app, /How to allow camera access/);
});
