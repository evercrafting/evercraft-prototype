// Static checks for the anonymous, allowlisted client error reporter (monitor/client-errors.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "monitor/client-errors.js"), "utf8");

test("reporter is loaded by the shell and precached with an integrity pin", () => {
  const page = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  assert.ok(page.includes('<script src="monitor/client-errors.js?v=1"></script>'), "index.html loads the reporter");
  assert.ok(sw.includes("'monitor/client-errors.js?v=1'"), "service worker precaches the reporter");
  assert.ok(sw.includes('"monitor/client-errors.js?v=1": "sha256-'), "service worker pins the reporter");
});

test("reporter payload is allowlisted by construction", () => {
  const start = src.indexOf("JSON.stringify({");
  assert.ok(start >= 0, "report body found");
  const body = src.slice(start + "JSON.stringify({".length, src.indexOf("})", start));
  const keys = [...body.matchAll(/(?:^|,)\s*(\w+):/g)].map(m => m[1]).sort();
  assert.deepEqual(keys, ["col", "file", "kind", "line", "route", "type", "v"]);
  assert.ok(!/\bmessage:|\bstack:|\bpage:/.test(body), "no free-form message, stack or page fields");
  assert.ok(!/localStorage|document\.cookie|indexedDB/.test(src), "reporter does not read stored user data");
  assert.ok(src.includes("ROUTES.indexOf(h) >= 0 ? h : \"other\""), "route is a fixed family");
});

test("reporter is rate-limited, deduplicated and skips automated browsers", () => {
  assert.ok(src.includes("MAX_PER_LOAD = 5"));
  assert.ok(src.includes("MAX_PER_SESSION = 20"));
  assert.ok(src.includes("navigator.webdriver"));
  assert.ok(src.includes('credentials: "omit"'));
});
