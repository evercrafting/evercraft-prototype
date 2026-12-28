const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");

function loadDirectoryHelpers() {
  const start = appSrc.indexOf('const DIRECTORY_COLOR_ORDER=["W","U","B","R","G"];');
  const endMarker = "I.cxretry=function(){Et.refresh?.(0)};";
  const end = appSrc.indexOf(endMarker);
  assert.ok(start > -1 && end > start, "Directory filter helpers must exist in app.js");
  const snippet = appSrc.slice(start, end);
  const sandbox = { I: {}, M: { id: "cards", base: "cards" }, h: { prefs: {} }, m: {}, Et: {}, globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(snippet, sandbox);
  return sandbox.__evercraftDirectoryFilters;
}

const H = loadDirectoryHelpers();

test("exact single-color and multi-color identity queries", () => {
  assert.equal(H.directoryFilterTerms({ colors: "W" }), "id=w f:commander");
  assert.equal(H.directoryFilterTerms({ colors: "WB" }), "id=wb f:commander");
  assert.equal(H.directoryFilterTerms({ colors: "BW" }), "id=wb f:commander");
  assert.equal(H.directoryFilterTerms({ colors: "WBG" }), "id=wbg f:commander");
  assert.equal(H.directoryFilterTerms({ colors: "C" }), "id=c f:commander");
});

test("within-colors match mode uses id<= and preserves Commander Discovery id>=", () => {
  assert.equal(H.directoryFilterTerms({ colors: "WB", colorMode: "within" }), "id<=wb f:commander");
  assert.equal(H.directoryFilterTerms({ colors: "WBG", colorMode: "within" }), "id<=wbg f:commander");
  assert.equal(H.directoryFilterTerms({ colors: "B" }, { commander: true }), "id>=b");
});

test("Commander Legal toggle defaults ON for filtered searches and can be turned OFF", () => {
  assert.equal(H.directoryFilterTerms({ colors: "W", effects: "lifegain" }), "id=w otag:lifegain f:commander");
  assert.equal(H.directoryFilterTerms({ colors: "W", effects: "lifegain", format: "all" }), "id=w otag:lifegain");
  assert.deepEqual({ ...H.cleanDirectoryFilters({ type: "creature" }) }, { type: "creature" });
});

test("all 16 effect/theme filters map to verified Scryfall expressions with zero edhrec.com references", () => {
  assert.equal(H.directoryEffects.length, 16);
  for (const effect of H.directoryEffects) {
    assert.ok(effect.id && effect.label && effect.query, "Each effect must have id, label, query");
    assert.ok(!/edhrec\.com/i.test(effect.query), "Never reference edhrec.com");
    assert.notEqual(effect.query, "otag:token", "Broken Scryfall tag otag:token must never be used");
  }
  assert.equal(appSrc.includes("edhrec.com"), false, "app.js must never make requests to edhrec.com");
});

test("sort options default to Most Popular (order=edhrec, dir=asc) and never label UI as EDHREC", () => {
  const def = H.directorySortConfig({});
  assert.equal(def.id, "popular");
  assert.equal(def.label, "Most Popular");
  assert.equal(def.order, "edhrec");
  assert.equal(def.dir, "asc");
  assert.ok(H.directorySortOptions.every(opt => !/edhrec/i.test(opt.label)), "UI sort labels must never say EDHREC");
  assert.equal(H.directorySortConfig({ sort: "newest" }).order, "released");
  assert.equal(H.directorySortConfig({ sort: "newest" }).dir, "desc");
  assert.equal(H.directorySortConfig({ sort: "price-asc" }).order, "usd");
  assert.equal(H.directorySortConfig({ sort: "price-asc" }).dir, "asc");
  assert.equal(H.directorySortConfig({ sort: "price-desc" }).order, "usd");
  assert.equal(H.directorySortConfig({ sort: "price-desc" }).dir, "desc");
  assert.equal(H.directorySortConfig({ sort: "mv" }).order, "cmc");
  assert.equal(H.directorySortConfig({ sort: "mv" }).dir, "asc");
});

test("natural-language effect queries resolve cleanly without hijacking card-name searches", () => {
  const lg = H.parseDirectoryNaturalQuery("lifegain");
  assert.equal(lg.matched, true);
  assert.deepEqual([...lg.effects], ["lifegain"]);
  assert.equal(lg.query, "");

  const wlg = H.parseDirectoryNaturalQuery("white lifegain");
  assert.equal(wlg.matched, true);
  assert.equal(wlg.colors, "W");
  assert.deepEqual([...wlg.effects], ["lifegain"]);
  assert.equal(H.directoryFilterTerms({}, { natural: wlg }), "id=w otag:lifegain f:commander");

  const orzhov = H.parseDirectoryNaturalQuery("orzhov board wipes");
  assert.equal(orzhov.matched, true);
  assert.equal(orzhov.colors, "WB");
  assert.deepEqual([...orzhov.effects], ["board-wipes"]);

  assert.equal(H.parseDirectoryNaturalQuery("Sol Ring").matched, false);
  assert.equal(H.parseDirectoryNaturalQuery("Grazilaxx").matched, false);
  assert.equal(H.parseDirectoryNaturalQuery("Fixture Token").matched, false);
});

test("page deduplication prevents duplicates across infinite-scroll pages", () => {
  const page1 = [{ oid: "a", sid: "a1", s: "card-a" }, { oid: "b", sid: "b1", s: "card-b" }];
  const page2 = [{ oid: "b", sid: "b2", s: "card-b" }, { oid: "c", sid: "c1", s: "card-c" }];
  const merged = H.directoryMergeSearchPages(page1, page2);
  assert.deepEqual([...merged.map(c => c.oid)], ["a", "b", "c"]);
  assert.equal(merged[1].sid, "b1", "First-seen printing stays authoritative");
});
