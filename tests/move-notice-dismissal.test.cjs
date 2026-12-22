const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../move/notice.js"), "utf8");
const KEY = "evercraft:move:v1:notice-dismissed";
const IMPORTED = "evercraft:move:v1:imported";
const LEGACY = "https://evercrafting.github.io/evercraft-prototype/";
const BRANDED = "https://joinevercraft.com/";
const NEXT = "https://next.joinevercraft.com/";
const DAY = 86400000;
const NOW = 1800000000000;
function mount({ url = LEGACY, initial = {}, now = NOW, storage = new Map(Object.entries(initial)), denied = false } = {}) {
  const timers = [], listeners = {}, nodes = new Map(), writes = [];
  let resolveManifest, fetches = 0;
  const manifest = new Promise(resolve => { resolveManifest = resolve; });
  function element(tag) {
    return {
      tag, style: {}, children: [], setAttribute() {},
      append(...children) { this.children.push(...children); },
      remove() { nodes.delete(this.id); }
    };
  }
  const context = {
    location: new URL(url), Date: { now: () => now },
    localStorage: {
      getItem(key) {
        if (denied) throw Error("storage unavailable");
        return storage.get(key) ?? null;
      },
      setItem(key, value) {
        if (denied) throw Error("storage unavailable");
        storage.set(key, value); writes.push([key, value]);
      }
    },
    document: {
      getElementById: id => nodes.get(id),
      createElement: element,
      body: { appendChild(el) { nodes.set(el.id, el); } }
    },
    setTimeout(fn) { timers.push(fn); },
    addEventListener(name, fn) { (listeners[name] ||= []).push(fn); },
    fetch() { fetches++; return manifest; }
  };
  context.window = context;
  vm.runInNewContext(source, context);
  return {
    storage, writes,
    get fetches() { return fetches; },
    get notice() { return nodes.get("ec-move-notice"); },
    tick() { for (const fn of timers.splice(0)) fn(); },
    async resolve(name = "EverCraft") {
      resolveManifest({ ok: true, json: async () => ({ name }) });
      await new Promise(resolve => setImmediate(resolve));
    },
    dismiss() { this.notice.children[1].children[1].onclick(); },
    event(name, event = {}) { for (const fn of listeners[name] || []) fn(event); }
  };
}
async function launch(options) {
  const page = mount(options);
  page.tick();
  await page.resolve();
  return page;
}
test("existing seven-day-old and year-old dismissal receipts remain permanent on every supported origin", async () => {
  for (const url of [LEGACY, BRANDED, NEXT]) {
    for (const age of [DAY, 8 * DAY, 365 * DAY]) {
      const page = await launch({ url, initial: { [KEY]: String(NOW - age) } });
      assert.equal(page.notice, undefined, url + " age " + age);
      assert.equal(page.fetches, 0);
      assert.deepEqual(page.writes, []);
    }
  }
});
test("real dismissal persists across reload a year later without touching the deck library or import marker", async () => {
  const initial = { ec5: JSON.stringify({ decks: { deck1: { kind: "built" } } }), [IMPORTED]: '["old-receipt"]' };
  const page = await launch({ initial });
  assert.equal(page.notice.children[1].children[0].href, "move/");
  page.dismiss();
  assert.equal(page.notice, undefined);
  assert.deepEqual(page.writes, [[KEY, String(NOW)]]);
  for (const [key, value] of Object.entries(initial)) assert.equal(page.storage.get(key), value);
  assert.equal((await launch({ storage: page.storage, now: NOW + 365 * DAY })).notice, undefined);
});
test("a dismissal made in another tab during the timer or manifest request wins", async () => {
  for (const beforeTimer of [true, false]) {
    const page = mount();
    if (beforeTimer) page.storage.set(KEY, String(NOW));
    page.tick();
    if (!beforeTimer) page.storage.set(KEY, String(NOW));
    await page.resolve();
    assert.equal(page.notice, undefined);
  }
});
test("already visible notice disappears when another tab dismisses, including on back-forward restore", async () => {
  for (const event of ["storage", "pageshow"]) {
    const page = await launch();
    assert.ok(page.notice);
    page.storage.set(KEY, String(NOW));
    page.event(event, { key: KEY, persisted: true });
    assert.equal(page.notice, undefined);
  }
});
test("never-dismissed eligible users retain the original migration entry and noneligible users see nothing", async () => {
  const legacy = await launch();
  assert.match(legacy.notice.children[0].textContent, /EverCraft has moved/);
  assert.equal(legacy.notice.children[1].children[0].href, "move/");
  const newOrigin = await launch({ url: BRANDED });
  assert.match(newOrigin.notice.children[0].textContent, /Used EverCraft at its old address/);
  for (const options of [
    { url: BRANDED, initial: { ec5: '{"decks":{"d":{"kind":"built"}}}' } },
    { url: BRANDED, initial: { [IMPORTED]: '["done"]' } },
    { url: LEGACY + "move/" },
    { denied: true }
  ]) assert.equal((await launch(options)).notice, undefined);
  const unavailable = mount();
  unavailable.tick();
  await unavailable.resolve("Unrelated app");
  assert.equal(unavailable.notice, undefined);
});

test("the migration notice URL includes its content digest in both the shell and worker", () => {
  const digest = require("node:crypto").createHash("sha256").update(source).digest("hex").slice(0, 16);
  const html = fs.readFileSync(require.resolve("../index.html"), "utf8");
  const worker = fs.readFileSync(require.resolve("../sw.js"), "utf8");
  const pin = html.match(/<script src="(move\/notice\.js\?v=\d+-[a-f0-9]{16})" defer>/)?.[1];
  assert.ok(pin?.endsWith("-" + digest), "do not reuse a cached migration notice URL with different bytes");
  assert.ok(worker.includes("'" + pin + "'"));
  assert.ok(worker.includes('"' + pin + '":'));
});
