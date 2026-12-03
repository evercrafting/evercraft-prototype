const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const app = fs.readFileSync(path.resolve(__dirname, "../app.js"), "utf8");
const runtime = vm.createContext({});
vm.runInContext(app.slice(app.indexOf("function we("), app.indexOf("function Fe(")), runtime);
const start = app.indexOf("function kn(");
const end = app.indexOf("}function ", start);
vm.runInContext(app.slice(start, end + 1), runtime);

test("modal land is counted once, transformed land is excluded, and zero copies are ignored", () => {
  const land = { tl: "Basic Land — Plains", produced: ["W"] };
  const modal = { n: "Modal land", tl: "Instant // Land", layout: "modal_dfc", produced: ["W"] };
  const transformed = { n: "Transform land", tl: "Enchantment // Land", layout: "transform", produced: ["W"] };
  const landFront = { n: "Land front", tl: "Land // Land", layout: "modal_dfc", produced: ["W"] };
  const result = runtime.kn([
    { c: land, q: 35 }, { c: landFront, q: 1 }, { c: modal, q: 2 },
    { c: transformed, q: 1 }, { c: { ...modal, n: "Cut card" }, q: 0 },
  ]);
  assert.equal(result.lands, 36);
  assert.equal(result.mdfc, 2);
  assert.equal(result.lands + result.mdfc, 38);
  assert.equal(result.sources.W, 38);
  assert.equal(result.transform.join(), "Transform land");
  assert.equal(result.mdfcNames.join(), "Modal land");
});
