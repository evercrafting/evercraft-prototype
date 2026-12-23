const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const app = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
const expansions = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/official-products.json"), "utf8")).expansions;

function part(a, b) {
  const i = app.indexOf(a), j = app.indexOf(b, i + 1);
  assert.ok(i >= 0 && j > i, a);
  return app.slice(i, j);
}

function load(now) {
  const ctx = {
    URL, Date, Map, Set, Number, String, JSON,
    G: { precons: [], expansions },
    now,
    releaseDay: x => x ? Date.parse(String(x).slice(0, 10)) : NaN,
    todayReleaseDay: () => ctx.now,
    releaseDayMs: 86400000,
    visiblePrecons: () => [],
    productArtworkRecord: () => null,
    magicExpansionArtwork: {
      nau: {
        path: "img/releases/nau-salinae-1920.webp",
        alt: "Salinae, the Ocean Mother above a diver in the Sunken Realm",
        credit: "Illustrated by MAKORON",
        source: "https://magic.wizards.com/en/news/feature/collecting-nauctis-the-sunken-realm"
      }
    },
    wizardArtworkSpace: "/s5n2t79q9icq/",
    o: x => String(x),
    Ot: x => x,
    m: { next: "" },
    releaseSource: () => "",
    releaseReminder: () => "",
    releaseProductActions: () => "",
    releaseArt: () => "",
    magicReleaseCountdown: () => ""
  };
  vm.createContext(ctx);
  vm.runInContext(
    part("function officialArtworkURL", "function officialMarketingArt") +
    part("function officialMarketingArt", "const curatedDropArtwork") +
    part("function officialSetSource", "function validOfficialProducts") +
    part("function expansionArtworkFor", "function useReleaseArtworkSourceFallback") +
    part("function magicExpansionRecords", "function magicPreconIdentity"),
    ctx
  );
  return ctx;
}

test("Card Previews features the nearest upcoming expansion and lists the rest in a cinematic row", () => {
  const ctx = load(Date.parse("2026-12-22"));
  assert.equal(ctx.magicUpcomingExpansions()[0].id, "expansion:nau");
  assert.match(ctx.magicFeaturedRelease(null, { setLevel: true }), /Nauctis: The Sunken Realm/);
  const row = ctx.magicExpansionSchedule();
  assert.match(row, /Upcoming Expansions/);
  assert.match(row, /magic-expansion-row/);
  assert.match(row, /Marvel: Darkhold Destiny/);
  assert.match(row, /Kamigawa: Titanbreach/);
  assert.match(row, /Zhalfir/);
  assert.match(row, /#\/new\/previews\?release=expansion%3Amdd/);
  assert.doesNotMatch(row, /Nauctis: The Sunken Realm/);
  assert.doesNotMatch(row, /<details|<summary/);
  const marvel = row.indexOf("Marvel: Darkhold Destiny");
  const kamigawa = row.indexOf("Kamigawa: Titanbreach");
  const zhalfir = row.indexOf("Zhalfir");
  assert.ok(marvel >= 0 && marvel < kamigawa && kamigawa < zhalfir);
});

test("after Nauctis releases, Marvel becomes the featured header and the row keeps later expansions", () => {
  const ctx = load(Date.parse("2027-02-06"));
  assert.equal(ctx.magicUpcomingExpansions()[0].id, "expansion:mdd");
  const featured = ctx.magicFeaturedRelease(null, { setLevel: true });
  assert.match(featured, /Marvel: Darkhold Destiny/);
  assert.match(featured, /data-release-id="expansion:mdd"/);
  assert.doesNotMatch(featured, /Nauctis: The Sunken Realm/);
  const row = ctx.magicExpansionSchedule();
  assert.match(row, /Kamigawa: Titanbreach/);
  assert.match(row, /Zhalfir/);
  assert.doesNotMatch(row, /Marvel: Darkhold Destiny|Nauctis: The Sunken Realm/);
});

test("the heading and row hide when no later upcoming expansions remain", () => {
  const ctx = load(Date.parse("2027-10-02"));
  assert.equal(ctx.magicUpcomingExpansions().length, 0);
  ctx.G.expansions = expansions.filter(item => item.id === "expansion:zhalfir");
  ctx.now = Date.parse("2027-09-01");
  assert.equal(ctx.magicUpcomingExpansions()[0].id, "expansion:zhalfir");
  assert.equal(ctx.magicExpansionSchedule(), "");
});
