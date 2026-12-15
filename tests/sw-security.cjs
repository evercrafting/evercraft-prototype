const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const scope = "https://fixture.invalid/evercraft/";
const source = readFileSync(join(__dirname, "../sw.js"), "utf8");

function worker(responseOptions) {
  const handlers = new Map(), writes = [], reads = [], requests = [];
  runInNewContext(source, {
    self: { registration: { scope }, addEventListener: (type, callback) => handlers.set(type, callback) },
    location: new URL(scope), URL, Response, AbortSignal,
    caches: { async open() { return {
      async match(request) { reads.push(request.url); },
      async put(request) { writes.push(request.url); },
    }; } },
    async fetch(request) {
      requests.push(request.url);
      return new Response("Synthetic response", responseOptions);
    },
  });
  return {
    writes, reads, requests,
    fetch(url, options = {}) {
      let response;
      const background = [];
      handlers.get("fetch")({
        request: new Request(url, options),
        respondWith(value) { response = value; },
        waitUntil(value) { background.push(value); },
      });
      return response && Promise.all([response, ...background]).then(([value]) => value);
    },
    message(source, type) {
      const replies = [];
      handlers.get("message")({ source, data: { type }, ports: [{ postMessage(value) { replies.push(value); } }] });
      return replies;
    },
  };
}

test("the shell worker leaves out-of-scope and sensitive requests to the browser", () => {
  const app = worker();
  assert.equal(app.fetch("https://fixture.invalid/another-app/state.json"), undefined);
  assert.equal(app.fetch(scope + "state.json", { headers: { Authorization: "Bearer fixture" } }), undefined);
  assert.equal(app.fetch(scope + "state.json", { cache: "no-store" }), undefined);
  assert.deepEqual(app.reads, []);
  assert.deepEqual(app.writes, []);
});

test("private and no-store responses reach the client without a persistent copy", async () => {
  for (const cacheControl of ["private, max-age=0", "max-age=30, no-store"]) {
    const app = worker({ headers: { "Cache-Control": cacheControl } });
    assert.equal(await (await app.fetch(scope + "state.json")).text(), "Synthetic response");
    assert.deepEqual(app.writes, []);
  }
  const app = worker({ headers: { "Cache-Control": "public, max-age=30" } });
  await app.fetch(scope + "assets.json");
  assert.deepEqual(app.writes, [scope + "assets.json"]);
});

test("only a window within the app scope can query shell state", () => {
  const app = worker();
  for (const client of [null, { type: "worker", url: scope }, { type: "window", url: "https://fixture.invalid/other/" }]) {
    assert.deepEqual(app.message(client, "shell-version"), []);
  }
  assert.match(app.message({ type: "window", url: scope + "#/home" }, "shell-version")[0], /^ec5/);
});
