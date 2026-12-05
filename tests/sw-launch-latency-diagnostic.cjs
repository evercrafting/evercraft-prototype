// Diagnostic for the currently shipped network-first PWA navigation policy.
// Run: node --test tests/sw-launch-latency-diagnostic.cjs
// A pass reproduces the wait even when the shell is cached. It does not certify
// instant startup, measure device paint, or exercise an account/provider.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const source = readFileSync(join(__dirname, "../sw.js"), "utf8");
const scope = "https://fixture.invalid/evercraft/";
const networkHtml = "<body>fresh shell</body>";
const cachedHtml = "<body>saved shell</body>";
const flush = () => new Promise(resolve => setImmediate(resolve));

function navigation({ cached = true } = {}) {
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
      return cached && (key === "index.html" || key === scope) ? new Response(cachedHtml) : undefined;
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
    deliver() { assert(request); request.resolve(new Response(networkHtml)); },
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

test("diagnostic: cached launch still waits for a slow successful network", async () => {
  const boot = navigation();
  await boot.advanceTo(850);
  assert.equal(boot.networkCalls, 1);
  assert.equal(boot.deliveredAt, undefined, "regression observed: cached HTML was not delivered");
  boot.deliver();
  assert.equal(await (await boot.response).text(), networkHtml);
  assert.equal(boot.deliveredAt, 850);
});

test("diagnostic: stalled launch does not use its cached shell until 2,200 ms", async () => {
  const boot = navigation();
  await boot.advanceTo(2199);
  assert.equal(boot.deliveredAt, undefined);
  assert.equal(boot.aborted, false);
  await boot.advanceTo(2200);
  assert.equal(boot.aborted, true);
  assert.equal(boot.deliveredAt, 2200);
  const body = await (await boot.response).text();
  assert.match(body, /saved shell/);
  assert.match(body, /Live site unavailable/);
});

test("diagnostic: immediate offline failure returns the cached shell without waiting", async () => {
  const boot = navigation();
  boot.fail();
  const body = await (await boot.response).text();
  assert.match(body, /saved shell/);
  assert.equal(boot.deliveredAt, 0);
});

test("diagnostic: cold navigation without a cached shell keeps waiting for the network", async () => {
  const boot = navigation({ cached: false });
  await boot.advanceTo(2200);
  assert.equal(boot.deliveredAt, undefined);
  assert.equal(boot.aborted, false);
  await boot.advanceTo(2350);
  boot.deliver();
  assert.equal(await (await boot.response).text(), networkHtml);
  assert.equal(boot.deliveredAt, 2350);
});
