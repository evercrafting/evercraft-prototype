const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const source = readFileSync(join(__dirname, "../sw.js"), "utf8");
const scope = "https://fixture.invalid/evercraft/";
const version = source.match(/var V='([^']+)'/)[1];
const networkHtml = '<meta name="evercraft-shell-version" content="'+version+'"><body>fresh shell</body>';
const cachedHtml = "<body>saved shell</body>";
const flush = () => new Promise(resolve => setImmediate(resolve));

function navigation({ cached = true, cachedHeaders = {} } = {}) {
  const handlers = new Map();
  const alarms = new Map();
  let now = 0;
  let nextAlarm = 0;
  let request;
  let networkCalls = 0;
  let aborted = false;
  const fetch = (_req, options) => {
    networkCalls++;
    return new Promise((resolve, reject) => {
      request = { resolve, reject };
      options?.signal?.addEventListener("abort", () => {
        aborted = true;
        reject(new Error("mock network aborted"));
      }, { once: true });
    });
  };
  runInNewContext(source, {
    self: { registration: { scope }, addEventListener: (type, fn) => handlers.set(type, fn) },
    location: new URL(scope),
    caches: { async open() { return { async match(key) {
      return cached && (key === "index.html" || key === scope) ? new Response(cachedHtml, { headers: cachedHeaders }) : undefined;
    } }; } },
    fetch, AbortController, URL, Response,
    setTimeout(fn, delay) {
      const id = ++nextAlarm;
      alarms.set(id, { at: now + delay, fn });
      return id;
    },
    clearTimeout(id) { alarms.delete(id); },
  }, { filename: "sw.js" });

  let result;
  let deliveredAt;
  handlers.get("fetch")({
    request: { method: "GET", url: scope, mode: "navigate", destination: "document" },
    respondWith(promise) {
      result = Promise.resolve(promise).then(response => {
        deliveredAt = now;
        return response;
      });
    },
    waitUntil(promise) { void Promise.resolve(promise).catch(() => {}); },
  });
  assert(result, "worker must handle launch navigation");

  return {
    response: result,
    get deliveredAt() { return deliveredAt; },
    get networkCalls() { return networkCalls; },
    get aborted() { return aborted; },
    deliver(status=200, body=networkHtml) { assert(request); request.resolve(new Response(body,{status})); },
    fail() { assert(request); request.reject(new Error("mock offline")); },
    async advanceTo(target) {
      assert(target >= now, "clock must only move forwards");
      for (;;) {
        const next = [...alarms].filter(([, item]) => item.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [id, { at, fn }] = next;
        now = at;
        alarms.delete(id);
        fn();
        await flush();
      }
      now = target;
      await flush();
    },
  };
}

test("cached Home wins after 100 ms even while network stalls", async () => {
  const boot = navigation();
  await boot.advanceTo(99);
  assert.equal(boot.deliveredAt, undefined);
  await boot.advanceTo(100);
  assert.equal(boot.deliveredAt, 100);
  assert.equal(boot.aborted, true);
  assert.equal(await (await boot.response).text(), cachedHtml);
});

test("a fast response still uses the verified cache for a controlled launch", async () => {
  const boot = navigation();
  await boot.advanceTo(40);
  boot.deliver();
  await flush();
  assert.equal(boot.deliveredAt, 40);
  assert.equal(boot.aborted, true);
  assert.equal(await (await boot.response).text(), cachedHtml);
});

test("the current worker rejects a fast shell from a different release", async () => {
  const boot = navigation();
  boot.deliver(200, networkHtml.replace(version, version+"-other"));
  assert.equal(await (await boot.response).text(), cachedHtml);
});

test("confirmed network failure leaves cached Home and its recovery action", async () => {
  for (const fail of [boot => boot.fail(), boot => boot.deliver(503)]) {
    const boot = navigation();
    fail(boot);
    const body = await (await boot.response).text();
    assert.match(body, /saved shell/);
    assert.match(body, /Live site unavailable/);
    assert.equal(boot.deliveredAt, 0);
    assert.equal(boot.aborted, false);
  }
});

test("offline Home keeps the cached document policies when adding the recovery notice", async () => {
  const policies = {
    "Content-Security-Policy": "script-src 'none'; connect-src 'self'",
    "Content-Security-Policy-Report-Only": "default-src 'none'",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=()",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };
  for (const fail of [boot => boot.fail(), boot => boot.deliver(503)]) {
    const boot = navigation({ cachedHeaders: {
      ...policies,
      "Cache-Control": "public",
      "Content-Length": String(cachedHtml.length),
      "Content-Encoding": "br",
      "Clear-Site-Data": '"storage"',
    } });
    fail(boot);
    const response = await boot.response;
    for (const [header, value] of Object.entries(policies)) assert.equal(response.headers.get(header), value);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Content-Type"), "text/html; charset=utf-8");
    for (const header of ["Content-Length", "Content-Encoding", "Clear-Site-Data"]) {
      assert.equal(response.headers.get(header), null);
    }
    assert.match(await response.text(), /Live site unavailable/);
  }
});

test("first launch without cached assets still waits for the real page", async () => {
  const boot = navigation({ cached: false });
  await boot.advanceTo(2350);
  assert.equal(boot.deliveredAt, undefined);
  assert.equal(boot.aborted, false);
  boot.deliver();
  assert.equal(await (await boot.response).text(), networkHtml);
  assert.equal(boot.deliveredAt, 2350);
});

test("first launch without cache preserves the existing server error or network error", async () => {
  const http = navigation({ cached: false });
  http.deliver(503);
  assert.equal((await http.response).status, 503);
  const offline = navigation({ cached: false });
  offline.fail();
  assert.equal((await offline.response).type, "error");
});
