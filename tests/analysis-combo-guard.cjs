const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createContext, runInContext } = require("node:vm");

const app = readFileSync("app.js", "utf8");
const cards = new Map();
const vm = createContext({
  h: { prefs: {} }, ue: () => null, Ve: quantities => [...cards.values()].filter(c=>quantities[c.s]).map(c=>({c})), ee: id => cards.get(id), Wi: () => [], _r: () => true,
});
runInContext(readFileSync("combo-snapshot.js", "utf8"), vm);
const { snapshot, matchComboVariants, introducedComboVariants } = vm.EvercraftComboCheck;
runInContext(app.slice(app.indexOf("function comboDeckEntries("), app.indexOf("function upgradePlanRoles(")), vm);
const start = app.indexOf("function Ld(");
runInContext(app.slice(start, app.indexOf("function Wi(", start)), vm);
runInContext(app.slice(app.indexOf("function upgradeDeathDraw("), app.indexOf("function upgradePairEvidence(")), vm);
runInContext(app.slice(app.indexOf("function upgradeRecursionAbility("), app.indexOf("function upgradeCandidateEvidence(")), vm);
runInContext(app.slice(app.indexOf("function upgradeBatchCoverageIssues("), app.indexOf("function checkedUpgradeDraft(")), vm);

function entries(id) {
  const variant = snapshot.variants.find(combo => combo.id === id);
  return variant.parts.map(part => ({
    board: "main", qty: part.quantity, commander: part.commander,
    card: { oracle_id: part.oracleId, name: part.name },
  }));
}
const match = (list, id) => matchComboVariants(list).some(result => result.id === id);
const newMatch = (before, after, id) => introducedComboVariants(before, after).some(result => result.id === id);

assert.equal(snapshot.variants.length, 8);
for (const variant of snapshot.variants) {
  assert.match(variant.sourceSha256, /^[a-f0-9]{64}$/);
  assert.match(variant.source, /^https:\/\/commanderspellbook\.com\/combo\//);
  assert(match(entries(variant.id), variant.id));
  assert(!match(entries(variant.id).slice(1), variant.id));
}
const pair = "1274-3693";
const pairCards = entries(pair);
assert(newMatch(pairCards.slice(0, 1), pairCards, pair));
assert(!newMatch(pairCards, pairCards, pair), "existing matches must not block unrelated swaps");
assert(!match([{ ...pairCards[0], board: "side" }, pairCards[1]], pair));
assert(!match([{ ...pairCards[0], card: { ...pairCards[0].card, oracle_id: "wrong" } }, pairCards[1]], pair));
assert(match([{ ...pairCards[0], card: { name: pairCards[0].card.name } }, pairCards[1]], pair));
const commander = "1864-3519";
const commanderCards = entries(commander);
assert(!match(commanderCards.map(entry => ({ ...entry, commander: false })), commander));
const zone = "4821-5261";
const zoneCards = entries(zone);
assert(match(zoneCards, zone), "deck-level match leaves actual gameplay zones unknown");
assert(!match(zoneCards.map(entry => ({ ...entry, zone: "G" })), zone));
assert(match(zoneCards.map((entry, index) => ({
  ...entry, zone: snapshot.variants.find(combo => combo.id === zone).parts[index].zones[0],
})), zone));
const trio = "1274-2086-2292";
const trioCards = entries(trio);
assert(!newMatch(trioCards.slice(0, 1), trioCards.slice(0, 2), trio));
assert(newMatch(trioCards.slice(0, 1), trioCards, trio));

function card(id, data = {}) {
  const result = { s: id, n: data.name || id, tl: "Creature", legal: "legal", ...data };
  cards.set(id, result);
  return result;
}
const [first, second, third] = trioCards.map((row, index) => card("piece-" + index, row.card));
const filler = card("filler");
const other = card("other");
const backstop = card("backstop");
const deck = { cards: { [first.s]: 1, filler: 1, other: 1, backstop: 1 }, cmd: [], protect: [] };
const swaps = [{ out: filler, inC: second }, { out: other, inC: third }];
vm.b = { qty: deck.cards };
vm.E = deck;
assert.equal(vm.upgradeDraftIssues([swaps[0]]).length, 0);
assert.equal(vm.upgradeDraftIssues([swaps[1]]).length, 0);
assert.match(vm.upgradeDraftIssues(swaps).join(" "), /Introduces a listed combo setup/);
assert.match(vm.upgradeComboIssues(deck, vm.b.qty, vm.Ld(swaps)).join(" "), /Introduces a listed combo setup/);
vm.h.prefs.noInfinite = false;
assert.equal(vm.upgradeDraftIssues(swaps).length, 0);
vm.E.protect = [filler.s];
assert.match(vm.upgradeDraftIssues(swaps).join(" "), /protected/);
vm.E.protect = [];
vm.h.prefs.noInfinite = true;
const existing = { [first.s]: 1, [second.s]: 1, [third.s]: 1, backstop: 1 };
assert.equal(vm.upgradeComboIssues(deck, existing, { ...existing, filler: 1, backstop: 0 }).length, 0);
console.log("8 reviewed variants, exact identity, zones, commander, existing vs introduced, two-swap guard, and protected-card opt-out regression passed.");

const scepter = snapshot.variants.find(combo => combo.id === zone);
const actualExile = scepter.parts[0].states;
assert(match([{ ...zoneCards[0], zone: "E", states: actualExile }, zoneCards[1]], zone));
assert(!match([{ ...zoneCards[0], zone: "E", states: { exileCardState: "exiled by another effect" } }, zoneCards[1]], zone));
assert(match([{ ...zoneCards[0], zone: "E", states: {} }, zoneCards[1]], zone),
  "Unknown conditions must leave the potential setup visible");

// The existing analyzed flags are not evidence of guaranteed two-card wins.
// The UI must distinguish a reviewed setup, a potential flag, and missing coverage.
const rendererStart=app.indexOf("function analysisComboChecks(");
const rendererEnd=app.indexOf("\nconst analysisRoleGroups=",rendererStart);
assert(rendererStart>=0&&rendererEnd>rendererStart);
vm.m={grid:""};
vm.o=value=>String(value);
vm.externalHref=()=> 'href="#"';
vm.hd=name=>'<button>'+String(name)+'</button>';
vm.gd=flag=>flag.detail;
runInContext(app.slice(rendererStart,rendererEnd),vm);
const reviewedCards=entries("690-3966").map((entry,i)=>card("reviewed-fixture-"+i,entry.card));
const reviewedDeck={cmd:[],cards:Object.fromEntries(reviewedCards.map(piece=>[piece.s,1]))};
const reviewedOnly=vm.analysisComboChecks([],false,reviewedDeck);
assert.match(reviewedOnly,/Known setups to review/);
assert.match(reviewedOnly,/1 matched/);
assert.match(reviewedOnly,/Sanguine Bond.*Exquisite Blood|Exquisite Blood.*Sanguine Bond/);
assert.doesNotMatch(reviewedOnly,/Potential combo details/);
assert.match(reviewedOnly,/Coverage is partial/);
const flagged=vm.analysisComboChecks([{cards:["Sol Ring","Ghoulcaller Gisa"],detail:"Example conditional interaction"}],false,reviewedDeck);
assert.match(flagged,/1 potential combo flagged/);
assert.match(flagged,/<details class="analysis-disclosure analysis-combo-flag-details"><summary>/);
assert.match(flagged,/Potential two-card interaction/);
assert.match(flagged,/Example conditional interaction/);
assert.match(flagged,/1 matched/);
assert.doesNotMatch(flagged,/Two-card win/);
const empty=vm.analysisComboChecks([],true,{cmd:[],cards:{}});
assert.match(empty,/No known combos detected/);
assert.doesNotMatch(empty,/Coverage is partial|Potential combo details/);
console.log("Potential, reviewed-only and empty analysis UI states passed with existing detection unchanged.");
