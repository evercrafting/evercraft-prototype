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

function navigation({ cached = true, cachedHeaders = {}, redirectedUrl, pathname = "", cacheKey = "index.html" } = {}) {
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
      if (!cached || key !== cacheKey) return undefined;
      const response = new Response(cachedHtml, { headers: cachedHeaders });
      if (redirectedUrl) Object.defineProperties(response, {redirected: {value:true}, url: {value:redirectedUrl}});
      return response;
    } }; } },
    fetch, AbortController, URL, Response, Headers,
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
    request: { method: "GET", url: new URL(pathname, scope).href, mode: "navigate", destination: "document" },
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

test("Pages canonical redirect cached shell is safe for Safari manual navigation", async () => {
  const boot = navigation({ redirectedUrl: scope, cachedHeaders: {
    "Content-Security-Policy": "script-src 'self'",
    "Referrer-Policy": "no-referrer",
    "Content-Encoding": "br", "Content-Length": "100",
    "Clear-Site-Data": '"storage"'
  }});
  await boot.advanceTo(100);
  const response = await boot.response;
  assert.equal(response.redirected, false, "manual navigation must not receive a followed redirect");
  assert.equal(response.headers.get("Content-Security-Policy"), "script-src 'self'");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(response.headers.get("Content-Encoding"), null);
  assert.equal(response.headers.get("Content-Length"), null);
  assert.equal(response.headers.get("Clear-Site-Data"), null);
  assert.equal(await response.text(), cachedHtml);
});
test("canonical privacy document and offline route fallback do not leak followed redirects", async () => {
  for (const pathname of ["privacy.html","privacy","native-qa"]) {
    const privacy = pathname.startsWith("privacy");
    const boot = navigation({pathname, cacheKey:privacy?"privacy.html":"index.html",redirectedUrl:privacy?new URL("privacy",scope).href:scope});
    if (!privacy) boot.fail();
    const response = await boot.response;
    assert.equal(response.redirected, false);
    assert.equal(await response.text(), cachedHtml);
  }
});
test("unexpected cached redirect is rejected rather than rewritten into a trusted document", async () => {
  for (const redirectedUrl of ["https://elsewhere.invalid/", new URL("account-social-callback.html",scope).href]) {
    const boot = navigation({ redirectedUrl });
    boot.deliver(200);
    const response = await boot.response;
    assert.equal(await response.text(), networkHtml);
  }
});
test("unexpected cached redirect cannot become an offline route fallback", async () => {
  const boot = navigation({pathname:"native-qa",redirectedUrl:"https://elsewhere.invalid/"});
  boot.fail();
  assert.equal((await boot.response).type,"error");
});
