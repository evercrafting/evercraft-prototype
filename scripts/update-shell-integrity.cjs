const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const root = join(__dirname, "..");
const page = join(root, "index.html");
const worker = join(root, "sw.js");
const originalWorker = readFileSync(worker, "utf8");
const original = readFileSync(page, "utf8");
const digest = bytes => "sha256-" + createHash("sha256").update(bytes).digest("base64");
const compactPin = /app\.js\?v=5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?/g;
const compactAppPin = () => "app.js?v=5.0.release-" +
  createHash("sha256").update(readFileSync(join(root, "app.js"))).digest("hex") + "-diagnostics1";
const pinApp = text => text.replace(compactPin, match => {
  const suffix = match.split("-diagnostics1")[1];
  return compactAppPin() + suffix;
});
// Give every stylesheet revision its own URL for browsers without a controlling worker.
const stylesheetPin = /(?<![\w./-])styles\.css\?v=[a-z0-9.-]+/gi;
const stylesheetVersion = "styles.css?v=release-" +
  createHash("sha256").update(readFileSync(join(root, "styles.css"))).digest("hex").slice(0, 20);
for (const [name, text] of [["index.html", original], ["sw.js", originalWorker]]) {
  const pins = text === originalWorker ? text.replace(/const SHELL_INTEGRITY = \{[\s\S]*?\};/, "") : text;
  assert.equal([...pins.matchAll(stylesheetPin)].length, 1, name + " must contain exactly one main stylesheet pin");
}
const pinShell = text => pinApp(text).replace(stylesheetPin, stylesheetVersion);
const source = pinShell(originalWorker);
const version = source.match(/var V='([^']+)'/)[1];
// Existing installed clients and workers enforce this exact protocol bound.
assert(version.length <= 2050 && /^ec5\.0\.release-[a-z0-9.-]+$/i.test(version),
  "Shell version must fit the installed adoption protocol (2050 characters); compact the release identifier");
const marker = /<meta name="evercraft-shell-version" content="[^"]+">/;
assert.match(original, marker);
// The browser enforces this pin independently of the worker, even on first launch.
const binderStylesheet = /(<link rel="stylesheet" href="collections\/binder-preview\.css" integrity=")sha256-[A-Za-z0-9+/]+={0,2}(">)/g;
assert.equal([...original.matchAll(binderStylesheet)].length, 1,
  "The Collections stylesheet must have exactly one explicit SHA-256 integrity pin");
const binderDigest = digest(readFileSync(join(root, "collections/binder-preview.css")));
const html = pinShell(original)
  .replace(marker, '<meta name="evercraft-shell-version" content="' + version + '">')
  .replace(binderStylesheet, (_, before, after) => before + binderDigest + after);
const assets = runInNewContext(source + "\nArray.from(SHELL)", { self: { addEventListener() {} } });
const entries = { "./": digest(html), "index.html": digest(html) };
for (const pin of assets.filter(asset => asset === "privacy.html" || /^data\/commander-artwork(?:-rights)?\.json\?v=commander-art-v1-[a-f0-9]{24}$/.test(asset) || /\.(?:m?js|css)(?:\?|$)/.test(asset))) {
  entries[pin] = digest(readFileSync(join(root, pin.split("?")[0])));
}
const block = /const SHELL_INTEGRITY = \{[\s\S]*?\};/;
assert.match(source, block);
const updated = source.replace(block, "const SHELL_INTEGRITY = " + JSON.stringify(entries, null, 2) + ";");
if (process.argv.includes("--check")) {
  assert.equal(original, html, "The shell version marker, compact app pin, and Collections stylesheet integrity must match the release bytes");
  if (originalWorker !== updated) {
    const actualLines = originalWorker.split("\n");
    const expectedLines = updated.split("\n");
    const differences = [];
    for (let index = 0; index < Math.max(actualLines.length, expectedLines.length); index += 1) {
      if (actualLines[index] !== expectedLines[index]) differences.push({
        line: index + 1,
        actual: actualLines[index] ?? null,
        expected: expectedLines[index] ?? null
      });
      if (differences.length === 12) break;
    }
    console.error("shell-integrity-diff=" + JSON.stringify(differences));
  }
  assert.equal(originalWorker, updated, "Update shell integrity pins with node scripts/update-shell-integrity.cjs");
} else {
  if (original !== html) writeFileSync(page, html);
  if (originalWorker !== updated) writeFileSync(worker, updated);
}
