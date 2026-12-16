const assert = require("node:assert/strict");
const coach = require("../game-night-coach.js");

assert.equal(coach.deckIntent("What is commander tax?"), "rules");
assert.equal(coach.deckIntent("CR 903.8"), "rules");
assert.equal(coach.deckIntent("What infinite combos are in this deck?"), "combos");
assert.equal(coach.deckIntent("How do I stop an opponent's combo?"), "play");
assert.equal(coach.deckIntent("Are there any alternatives?", ["What should I cut?"]), "swaps");
assert.equal(coach.deckIntent("What are my deck’s biggest weaknesses?"), "overview");
assert.equal(coach.cardNameMatches("Virtue of Persistence // Locthwain Scorn","Locthwain Scorn"),true);
assert.equal(coach.namedDeckCards("Should I cut Dark Prophecy?",[{n:"Dark Prophecy"},{n:"Dark Prophecy II"}]).length,1);
assert.deepEqual(coach.roleGaps({draw:4,ramp:8},{draw:10,ramp:10}).map(gap=>gap.label),["Card draw","Ramp"]);
