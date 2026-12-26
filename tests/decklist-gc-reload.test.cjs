const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// The Decklist route base is "list". A Decklist opened or reloaded directly renders before the
// Commander policy finishes loading, so the policy reconcile must rerender the list route too,
// otherwise Game Changer badges never appear until the user navigates away and back.
test("Commander policy reconcile rerenders a directly opened Decklist", () => {
  const app = readFileSync("app.js", "utf8");
  const match = app.match(/const reconcileCommanderPolicy=\(\)=>refreshCommanderRuntime\(\)\.then\(\(\)=>\{([\s\S]*?)\}\)\.catch/);
  assert.ok(match, "reconcileCommanderPolicy exists");
  const bases = match[1].match(/\[([^\]]*)\]\.includes\(M\.base\)\)H\(true\)/);
  assert.ok(bases, "reconcile rerenders selected route bases");
  const list = bases[1].split(",").map(s => s.trim().replace(/^"|"$/g, ""));
  for (const base of ["list", "deck", "analysis", "cards"]) assert.ok(list.includes(base), "rerenders base " + base);
});
