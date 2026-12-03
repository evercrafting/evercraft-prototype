const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");

const fixturePath = process.argv[2];
if (!fixturePath) throw Error("Usage: node tests/upgrade-role-evidence.cjs FIXTURES_JSON_GZ");
const fixtures = JSON.parse(gunzipSync(readFileSync(fixturePath)));
const app = readFileSync("app.js", "utf8");
function section(start, end) {
  const first = app.indexOf(start);
  const last = app.indexOf(end, first + 1);
  assert(first >= 0 && last > first);
  return app.slice(first, last);
}
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const card = oracle => ({ s: slug(oracle.name), n: oracle.name, tl: oracle.type_line,
  ot: oracle.oracle_text, mv: oracle.cmc, ci: oracle.color_identity, legal: oracle.legal_commander });
const context = vm.createContext({
  EvercraftRankBytes: new Uint8Array(readFileSync("evercraft-ranks.bin")),
  EvercraftAnalyzePrefs: { expandSynergy: true }, _e: { draw: "Card draw", ramp: "Ramp", protection: "Protection" },
  Ce: value => value.testRoles || [], ne: entries => entries.join(", "),
  Ve: (_, deck) => deck.testCards.map(c => ({ c })), V: {}, Ft: commanders => commanders.flatMap(item => item.ci || []),
  ee: id => current.testCards.find(c => c.s === id), Cn: name => current.testCards.find(c => c.n === name) || { s: slug(name), n: name },
  h: { prefs: { noInfinite: true } }, te: {},
});
let current;
vm.runInContext(readFileSync("evercraft-engine.js", "utf8").replace("prefs:Oe,qualityPrior:!0", "prefs:Object.assign({},Oe,globalThis.EvercraftAnalyzePrefs||{}),qualityPrior:!0"), context);
vm.runInContext(section("function homeDeckEvidence(", "function Xd("), context);
vm.runInContext(section("function upgradeEvidenceCard(", "var upgradeEvidenceRefresh"), context);
const { upgradeRoleEvidence, upgradeSwapTrade, upgradeDeckEvidence, upgradeEvidenceRows } = context;
const oracleCards = JSON.parse(readFileSync("oracle-decks.json", "utf8")).map(card);
function deck(name) {
  const { rows, cmd } = fixtures[name];
  const list = rows.flatMap(([qty, oracle]) => Array(qty).fill(oracle));
  return { cmd: cmd.map(slug), cards: Object.fromEntries(rows.map(([qty, oracle]) => [slug(oracle.name), qty])), testCards: rows.map(([, oracle]) => card(oracle)),
    engine: context.Evercraft.analyze(list, cmd), protect: [] };
}
function owned(list, name) {
  const entry = list.testCards.find(c => c.n === name);
  assert(entry, name);
  return entry;
}
function candidate(list, name) {
  const entry = list.engine.synergyCandidates.find(candidate => candidate.name === name);
  assert(entry, name);
  return { ...entry.card, n: name, s: slug(name), legal: "legal" };
}
function roles(list, name, expected) {
  assert(upgradeRoleEvidence(owned(list, name)).includes(expected), name + ": " + expected);
}

const gandalf = deck("Gandalf");
current = gandalf;
roles(gandalf, "Deafening Silence", "one noncreature spell per turn");
roles(gandalf, "Archon of Emeria", "one spell per turn");
roles(gandalf, "Galadriel's Dismissal", "kicked mass phasing");
roles(gandalf, "Belladonna Took", "life gain from token entries");
assert.match(upgradeDeckEvidence(candidate(gandalf, "Smothering Tithe"), gandalf, gandalf.testCards), /doubles the tokens/);
assert.equal(upgradeDeckEvidence(candidate(gandalf, "Fateful Absence"), gandalf, gandalf.testCards), "");
assert.match(upgradeSwapTrade({ out: owned(gandalf, "Galadriel's Dismissal"), inC: candidate(gandalf, "Bennie Bracks, Zoologist") }), /no matching tag for kicked mass phasing/);
const belladonna = owned(gandalf, "Belladonna Took");
const archivist = candidate(gandalf, "Archivist of Oghma");
const drawTrade = upgradeSwapTrade({ out: belladonna, inC: archivist }, {evidence:{cards:{[belladonna.s]:{roles:["draw"]}}}});
assert.match(drawTrade, /no matching tag for life gain from token entries/);
assert.match(drawTrade, /Both cards are tagged for card draw/);
const taxedSwap = { ...gandalf.engine.synergyCandidates.find(c => c.name === "Smothering Tithe"), cut: "Deafening Silence", alternatives: [] };
assert.equal(upgradeEvidenceRows(gandalf, { bracket: 4, engine: { synergyEvidenceVersion: 2, synergyCandidates: [taxedSwap] } }).length, 0);

const kaalia = deck("Kaalia");
current = kaalia;
roles(kaalia, "Windcrag Siege", "doubled attack triggers");
assert.match(upgradeDeckEvidence(candidate(kaalia, "Steel Hellkite"), kaalia, kaalia.testCards), /If it hits a player/);
const idol = { ...kaalia.engine.synergyCandidates.find(c => c.name === "Idol of Oblivion"), alternatives: [] };
assert.equal(upgradeEvidenceRows({ ...kaalia, protect: ["Windcrag Siege"] },
  { bracket: 4, engine: { synergyEvidenceVersion: 2, synergyCandidates: [idol] } }).length, 0);
const offColor = { ...idol, card: { ...idol.card, ci: ["U"] } };
assert.equal(upgradeEvidenceRows(kaalia,
  { bracket: 4, engine: { synergyEvidenceVersion: 2, synergyCandidates: [offColor] } }).length, 0);

const gisa = deck("Gisa");
current = gisa;
roles(gisa, "Pact of the Serpent", "creature-type draw");
roles(gisa, "Sting, the Glinting Dagger", "untap each combat");
assert.match(upgradeDeckEvidence(candidate(gisa, "Cemetery Reaper"), gisa, gisa.testCards), /Zombie payoff/);
assert.match(upgradeDeckEvidence(candidate(gisa, "Warren Soultrader"), gisa, gisa.testCards), /sacrifice outlet/i);
const soultrader = { ...gisa.engine.synergyCandidates.find(c => c.name === "Warren Soultrader"), alternatives: [] };
const activeComboDeck = { ...gisa, cards: { ...gisa.cards, gravecrawler: 1 } };
const gisaAnalysis = { bracket: 4, engine: { synergyEvidenceVersion: 2, synergyCandidates: [soultrader] } };
assert.equal(upgradeEvidenceRows(activeComboDeck, gisaAnalysis).length, 0);
context.h.prefs.noInfinite = false;
assert.equal(upgradeEvidenceRows(activeComboDeck, gisaAnalysis).length, 1);
context.h.prefs.noInfinite = true;

const limit = deck("LimitBreakFinalFantasyVii_FIC");
current = limit;
roles(limit, "Cloud's Limit Break", "tapped-creature sweep");
const boots = oracleCards.find(c => c.n === "Swiftfoot Boots");
assert.match(upgradeDeckEvidence(boots, limit, limit.testCards), /Cloud’s attack trigger/);
assert.match(upgradeSwapTrade({ out: owned(limit, "Cloud's Limit Break"), inC: candidate(limit, "Caretaker's Talent") }), /no matching tag for tapped-creature sweep/);
assert.doesNotMatch(upgradeDeckEvidence(candidate(limit, "Fateful Absence"), limit, limit.testCards), /Equipment/);
console.log("Verified scoped tradeoffs and evidence for Gandalf, Kaalia, Gisa, and Limit Break.");
