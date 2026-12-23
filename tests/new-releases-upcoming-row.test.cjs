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

test("verified full-size artwork supersedes old Marvel fallback without changing the featured layout", () => {
  const ctx=load(Date.parse("2027-02-06"));
  const item=ctx.G.expansions.find(row=>row.id==="expansion:mdd");
  const source="https://magic.wizards.com/en/news/announcements/marvel-darkhold-destiny-emerges-april-2027";
  const url="https://images.ctfassets.net/s5n2t79q9icq/7hYwNoVwzmTW73ermmaBwU/a12a326b635adcac28faabf6f46222fa/MDD-8007_UYTGHGFVG_1920x1080_04.jpg";
  ctx.magicExpansionArtwork.mdd={path:"img/releases/mdd-darkhold.webp",source:item.source,alt:"Original set artwork"};
  item.expansionArtwork={kind:"expansion",path:url,source,width:1920,height:1080,qualityVerified:true,
    artRole:"illustration",artworkComposition:{version:1,reviewed:true},artworkFocus:[50,37],
    credit:"Illustrated by Magali Villeneuve",alt:"Thor and Doctor Strange"};
  const html=ctx.magicFeaturedRelease(null,{setLevel:true});
  assert.ok(html.includes(url));
  assert.match(html,/object-position:50% 37%/);
  assert.match(html,/data-release-art-fallback="img\/releases\/mdd-darkhold.webp"/);
  assert.match(html,/Illustrated by Magali Villeneuve/);
  assert.match(html,/magic-expansion-feature magic-expansion-cinematic/);
  for(const focus of [[-10,50],[50,900],["50",37],[50,"37%;color:red"]]){
    item.expansionArtwork.artworkFocus=focus;
    const rejected=ctx.magicFeaturedRelease(null,{setLevel:true});
    assert.ok(!rejected.includes(url));
    assert.match(rejected,/img\/releases\/mdd-darkhold.webp/);
  }
});

test("automatic artwork cannot replace an approved illustration with an unverified backdrop", () => {
  const ctx=load(Date.parse("2027-02-06"));
  ctx.magicExpansionArtwork.mdd={path:"img/releases/mdd-darkhold.webp",source:"https://magic.wizards.com/en/products/marvel/marvel-darkhold-destiny"};
  const item=ctx.G.expansions.find(row=>row.id==="expansion:mdd");
  item.expansionArtwork={kind:"expansion",path:"https://media.wizards.com/flat.webp",source:item.source,
    width:2400,height:1350,qualityVerified:true,artRole:"backdrop",artworkFocus:[50,50],
    artworkComposition:{version:1,detail:0,central:0}};
  assert.equal(ctx.expansionArtworkFor(item).path,ctx.magicExpansionArtwork.mdd.path);
});
