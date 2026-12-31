const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");

function runActualRenderers(appSource) {
  const cards = {
    plains: {tl: "Basic Land — Plains", n: "Plains"},
    modal: {tl: "Instant // Land", layout: "modal_dfc", n: "Shelter // Shore"},
    transform: {tl: "Creature // Land", layout: "transform", n: "Transform"},
  };
  const qty = {plains: 37, modal: 2, transform: 1};
  const sandbox = vm.createContext({
    b: {qty}, E: {},
    de: () => ({ok:false}), deckDraftCommanderIds: () => [],
    Ve: quantities => Object.entries(quantities).map(([slug,q]) => ({c: cards[slug],q})),
    ke: () => Object.values(qty).reduce((total, quantity) => total + quantity, 0),
    o: value => String(value),
    m: {down: ""},
    decklistSectionLabel: group => group,
    decklistCards: () => [],
    Wa: () => 0,
    on: () => [],
    deckMarketSummary: () => ({}),
    deckMarketNotes: () => [],
    decklistMarketSummary: () => ({}),
    deckMarketAccessibleLabel: () => "",
    deckMarketAmount: () => "",
  });
  function evaluateBetween(start, after) {
    const first = appSource.indexOf(start), last = appSource.indexOf(after, first + start.length);
    assert(first >= 0 && last > first, "EverCraft land render contract must use the real implementation");
    vm.runInContext(appSource.slice(first, last), sandbox);
  }
  evaluateBetween("function we(", "function Fe(");
  evaluateBetween("function kn(", "function landCompositionText(");
  evaluateBetween("function landCompositionText(", "function ze(");
  evaluateBetween("function decklistLandStats(", "function pa(");
  evaluateBetween("function qi(", "function decklistCommanderArt(");
  evaluateBetween("function decklistJumpCount(", "let decklistSelection");
  evaluateBetween("function Pi(", "function syncDecklistLandHeading(");
  function check(modalCount) {
    const total = 37 + modalCount;
    const header = sandbox.Pi();
    const heading = sandbox.qi("Land", true);
    const jump = sandbox.decklistJumpButtons(["Land"]);
    assert.match(header, new RegExp('<dt>Effective lands</dt><dd class="decklist-land-total"><span class="decklist-effective-count">' + total + "</span>"));
    if (!modalCount) {
      assert.doesNotMatch(header, /including|MDFC/i);
      assert.doesNotMatch(heading, /land-mdfc-summary/);
      assert.match(jump, /data-cnt="Land">37<\/span>/);
      return;
    }
    const label = modalCount === 1 ? "MDFC" : "MDFCs";
    assert(header.includes('class="decklist-mdfc-inline" aria-label="Including '+modalCount+' '+label+'">'+modalCount+' '+label+"</small></dd>"));
    assert(heading.includes('class="land-mdfc-summary">· '+total+' including '+label+"</span>"));
    assert(jump.includes('data-cnt="Land">'+total+"</span>"));
    assert(jump.includes('aria-label="Land (37) · '+total+' including '+modalCount+' '+label+'"'));
  }
  check(2);
  qty.modal += 1;
  check(3);
  qty.modal -= 1;
  check(2);
  qty.modal = 1;
  check(1);
  qty.modal = 0;
  check(0);
}
test("require exact effective-land counts and plain-language wording on all three Decklist surfaces", () => runActualRenderers(source));

test("use actual card type whenever strategic roles have no current evidence",()=>{
  const h={prefs:{decklistGroup:"role"}};
  let roles=null;
  const sandbox=vm.createContext({h,decklistScoredRoles:()=>roles,decklistGroups:{type:"Card type",role:"Strategic role",mana:"Mana value",color:"Color",none:"Ungrouped"}});
  vm.runInContext(source.slice(source.indexOf("function decklistGroup("),source.indexOf("function decklistSort(")),sandbox);
  assert.equal(sandbox.decklistGroup(),"type");
  roles=new Map();assert.equal(sandbox.decklistGroup(),"type");
  roles=new Map([["arcane signet","ramp"]]);assert.equal(sandbox.decklistGroup(),"role");
  roles=null;assert.equal(sandbox.decklistGroup(),"type");
  assert.equal(h.prefs.decklistGroup,"role","retain explicit preference for current analyzed decks");
  h.prefs.decklistGroup="color";assert.equal(sandbox.decklistGroup(),"color");
});
