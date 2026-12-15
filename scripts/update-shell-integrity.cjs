const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const root = join(__dirname, "..");
const page = join(root, "index.html");
const worker = join(root, "sw.js");
const source = readFileSync(worker, "utf8");
const original = readFileSync(page, "utf8");
const version = source.match(/var V='([^']+)'/)[1];
const marker = /<meta name="evercraft-shell-version" content="[^"]+">/;
assert.match(original, marker);
const html = original.replace(marker, '<meta name="evercraft-shell-version" content="' + version + '">');
const assets = runInNewContext(source + "\nArray.from(SHELL)", { self: { addEventListener() {} } });
const digest = bytes => "sha256-" + createHash("sha256").update(bytes).digest("base64");
const entries = { "./": digest(html), "index.html": digest(html) };
for (const pin of assets.filter(asset => asset === "privacy.html" || /\.(?:m?js|css)(?:\?|$)/.test(asset))) {
  entries[pin] = digest(readFileSync(join(root, pin.split("?")[0])));
}
const block = /const SHELL_INTEGRITY = \{[\s\S]*?\};/;
assert.match(source, block);
const updated = source.replace(block, "const SHELL_INTEGRITY = " + JSON.stringify(entries, null, 2) + ";");
if (process.argv.includes("--check")) {
  assert.equal(original, html, "The shell version marker must match the worker");
  assert.equal(source, updated, "Update shell integrity pins with node scripts/update-shell-integrity.cjs");
} else {
  if (original !== html) writeFileSync(page, html);
  if (source !== updated) writeFileSync(worker, updated);
}
