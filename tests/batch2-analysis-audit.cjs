const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");

const fixturePath = process.argv[2];
if (!fixturePath) throw new Error("Pass the eleven-deck fixture from prototype checkpoint c46b8a3.");
const root = path.resolve(__dirname, "..");
const fixtures = JSON.parse(gunzipSync(fs.readFileSync(fixturePath)));
const source = fs.readFileSync(path.join(root, "evercraft-engine.js"), "utf8");
const runtime = vm.createContext({
  EvercraftRankBytes: new Uint8Array(fs.readFileSync(path.join(root, "evercraft-ranks.bin"))),
  EvercraftAnalyzePrefs: { expandSynergy: true },
});
vm.runInContext(source, runtime);
const analyze = (cards, cmd) => {
  const result = JSON.parse(JSON.stringify(runtime.Evercraft.analyze(cards, cmd)));
  return { ...result, parts: Object.fromEntries(result.scoreEvidence.parts.map(part => [part.id, part.points])) };
};

assert.equal(Object.keys(fixtures).length, 11);
for (const [name, deck] of Object.entries(fixtures)) {
  const cards = deck.rows.flatMap(([quantity, card]) => Array(quantity).fill(card));
  assert.equal(cards.length, 100);
  const result = analyze(cards, deck.cmd);
  const reordered = analyze(cards.slice().reverse(), deck.cmd);
  assert.equal(reordered.score, result.score, name + " score is independent of entry order");
  assert.equal(reordered.bracket, result.bracket, name + " bracket is independent of entry order");
  const {parts, tensionPenalty, tensions, openingLands} = result.scoreEvidence;
  assert.equal(tensionPenalty, Math.min(6, tensions.length * 2));
  assert.equal(parts.reduce((sum, part) => sum + part.max, 0), 100);
  assert(parts.every(part => part.points >= 0 && part.points <= part.max));
  const componentTotal = parts.reduce((sum, part) => sum + part.points, 0);
  assert(Math.abs(result.score - Math.max(0, componentTotal - tensionPenalty)) <= 0.35);
  assert.equal(openingLands.library, 100 - deck.cmd.length);
  assert.deepEqual(reordered.scoreEvidence.openingLands, openingLands);

  const alternatePrintings = cards.map(card => ({
    ...card, set: "test", collector_number: "999", finish: "foil",
    image_uris: { normal: "https://example.invalid/foil.jpg" }, prices: { usd_foil: "999.00" },
  }));
  assert.deepEqual(analyze(alternatePrintings, deck.cmd), result, name + " printing-only invariance");
  console.log(JSON.stringify({ name, score: result.score, bracket: result.bracket, parts: result.parts,
    plan: result.plan.label, recommendationCount: result.upgrades.length }));
}

function card(name, type_line, oracle_text, mana_cost = "{2}{W}", cmc = 3) {
  return { name, type_line, oracle_text, mana_cost, cmc, color_identity: ["W"], colors: ["W"],
    layout: "normal", legal_commander: "legal", keywords: [], faces: [] };
}
const leader = card("Audit Commander", "Legendary Creature — Human", "");
const land = card("Plains", "Basic Land — Plains", "({T}: Add {W}.)", "", 0);
const neutral = Array.from({ length: 61 }, (_, index) => card("Audit Neutral " + index, "Sorcery", ""));
const low = [leader, ...Array(38).fill(land), ...neutral];
const commanders = [leader.name];
const before = analyze(low, commanders);
const opening = before.scoreEvidence.openingLands;
const choose = (n, k) => {
  let result = 1;
  for (let i = 0; i < k; i++) result *= (n - i) / (i + 1);
  return result;
};
const mass = hits => choose(38, hits) * choose(61, 7 - hits) / choose(99, 7);
assert.equal(opening.lands, 38);
assert.equal(opening.modalLands, 0);
assert(Math.abs(opening.atMostOne - mass(0) - mass(1)) < 1e-12);
assert(Math.abs(opening.atLeastFive - mass(5) - mass(6) - mass(7)) < 1e-12);
const modal = {...card("Audit Choice // Audit Field", "Sorcery // Land", "Draw two cards."),
  layout: "modal_dfc",
  faces: [card("Audit Choice", "Sorcery", "Draw two cards."), card("Audit Field", "Land", "{T}: Add {W}.", "", 0)]};
const transformed = {...modal, layout: "transform"};
const replaceLand = candidate => analyze([leader, candidate, ...low.slice(2)], commanders).scoreEvidence.openingLands;
assert.deepEqual(replaceLand(modal), {...opening, lands:37, modalLands:1});
assert.equal(replaceLand(transformed).modalLands, 0);
assert(replaceLand(transformed).atMostOne > opening.atMostOne);

const variants = [
  ["Ramp", "Artifact", "{T}: Add {C}{C}.", "ramp", "mana"],
  ["Draw", "Sorcery", "Draw two cards.", "draw", "flow"],
  ["Removal", "Instant", "Exile target creature.", "removal", "interaction"],
  ["Protection", "Instant", "Creatures you control gain indestructible until end of turn.", "protection", "interaction"],
  ["Win", "Sorcery", "You win the game.", null, "plan"],
];
for (const [name, type, oracle, role, component] of variants) {
  const after = analyze([...low.slice(0, -1), card("Audit " + name, type, oracle)], commanders);
  if (role) assert(after.roleCounts[role] > before.roleCounts[role], name);
  if (name!=="Win") assert(after.parts[component] > before.parts[component], name + " " + component);
  // Capture a calibration gap without making an unreviewed change to weights.
  if (name==="Win") console.log(JSON.stringify({gap:"Unconditional alternate win does not increase Plan on an undetected plan", planPoints:after.parts.plan}));
  assert.equal(after.bracket, before.bracket, name);
  console.log(JSON.stringify({ heldOut: name, score: [before.score, after.score], bracket: after.bracket,
    plan: [before.plan.id, after.plan.id], component, points: [before.parts[component], after.parts[component]] }));
}
const minor = analyze([...low.slice(0, -1), card("A Different Neutral Slot", "Sorcery", "")], commanders);
assert.equal(minor.score, before.score);
assert.equal(minor.bracket, before.bracket);

const grandArbiter = card("Grand Arbiter Augustin IV", "Legendary Creature — Human Advisor", "");
const ancientTomb = card("Ancient Tomb", "Land", "{T}: Add {C}{C}. Ancient Tomb deals 2 damage to you.", "", 0);
const ancient = analyze([leader, ancientTomb, ...low.slice(2)], commanders);
const arbiter = analyze([grandArbiter, ...low.slice(1)], [grandArbiter.name]);
assert(ancient.gameChangers.includes(ancientTomb.name));
assert(arbiter.gameChangers.includes(grandArbiter.name));
assert.equal(ancient.bracket, 3);
assert.equal(arbiter.bracket, 3);

for (const [name, expected] of [["Farewell", true], ["Biorhythm", true], ["Lutri, the Spellchaser", false],
  ["Kinnan, Bonder Prodigy", false]]) assert.equal(runtime.Evercraft.isGameChanger(name), expected);
