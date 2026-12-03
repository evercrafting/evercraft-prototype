const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

test("test notification focuses Evercraft or opens its scoped route", async () => {
  const calls = [];
  const handlers = {};
  const scope = "https://example.test/evercraft-prototype/";
  const client = {
    url: scope + "#/home",
    async navigate(url) {
      calls.push(["navigate", url]);
      return { async focus() { calls.push(["focus"]); } };
    }
  };
  let windows = [{ url: "https://other.test/", navigate() { throw Error("foreign client"); } }, client];
  const self = {
    addEventListener: (type, callback) => { handlers[type] = callback; },
    registration: { scope },
    clients: {
      async matchAll() { return windows; },
      async openWindow(url) { calls.push(["open", url]); }
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../sw.js"),"utf8"), { self, URL });
  async function click(kind) {
    let completed;
    handlers.notificationclick({
      notification: { data: { kind, url: "https://untrusted.test/" }, close() { calls.push(["close"]); } },
      waitUntil(work) { completed = work; }
    });
    await completed;
  }
  await click("unrecognized");
  assert.deepEqual(calls, []);
  await click("evercraft-device-test");
  assert.deepEqual(calls.splice(0), [["close"], ["navigate",scope+"#/new?notification-test=opened"], ["focus"]]);
  windows = [];
  await click("evercraft-device-test");
  assert.deepEqual(calls, [["close"], ["open",scope+"#/new?notification-test=opened"]]);
});
