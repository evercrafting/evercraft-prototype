const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const classicOrder = [
  "data5.js", "owner5.js", "printing-thumbnails.js", "upgrade-thumbnails.js",
  "combo-snapshot.js", "rules-interactions.js", "game-night-coach.js",
  "vendor/lz-string-1.5.0.min.js", "commander-framing.js", "app.js",
];

function classicScripts(source) {
  const manifest = source.match(/<script type="application\/json" id="ec5-classic-scripts">([\s\S]*?)<\/script>/);
  assert(manifest, "The shell must define one ordered classic script manifest");
  return JSON.parse(manifest[1]);
}

function workerAssets(source) {
  const sandbox = { self: { addEventListener() {} } };
  return runInNewContext(source + "\nArray.from(SHELL)", sandbox);
}

function checkPins(shell, precache) {
  const styles = shell.match(/href="(styles\.css\?v=[^"]+)"/);
  assert(styles, "The shell must pin the application stylesheet");
  for (const source of [...classicScripts(shell), styles[1]]) {
    const pathname = source.split("?")[0];
    assert.deepEqual(
      Array.from(precache.filter(asset => asset.split("?")[0] === pathname)),
      [source],
      pathname + " must have exactly the shell's pin in the worker precache",
    );
    assert(fs.statSync(path.join(root, pathname)).isFile(), pathname + " must exist");
  }
}

test("classic startup preserves dependency order and pins each script once", () => {
  const scripts = classicScripts(html);
  assert.deepEqual(scripts.map(url => url.split("?")[0]), classicOrder);
  for (const source of scripts) {
    assert.match(source, /\?v=[\w.-]+$/);
    assert.equal(html.split(source).length - 1, 1, source + " must have one HTML definition");
  }
});

test("the worker precaches the exact shell scripts and stylesheet", () => {
  checkPins(html, workerAssets(worker));
});

test("a stale worker app pin fails the release check", () => {
  const precache = Array.from(workerAssets(worker), asset =>
    asset.startsWith("app.js?") ? "app.js?v=stale-fixture" : asset);
  assert.throws(() => checkPins(html, precache), /app\.js must have exactly the shell's pin/);
});


test("the shell version and install integrity pins match the release bytes", () => {
  execFileSync(process.execPath, [path.join(root, "scripts/update-shell-integrity.cjs"), "--check"]);
});
