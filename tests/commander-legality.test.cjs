const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const source = readFileSync(new URL("../app.js", require("node:url").pathToFileURL(__filename)), "utf8");
const start = source.indexOf("function we(");
const end = source.indexOf("var yn=", start);
assert(start >= 0 && end > start);
const eligibility = source.slice(source.indexOf("function commanderLegalFor"),source.indexOf("function currentCommanderPlayProfile"));
const { ta } = vm.runInNewContext(eligibility + source.slice(start, end) + ";({ta})",{currentCommanderRuntime:()=>null});

const creature = (n, ot = "", tl = "Legendary Creature — Human") => ({ n, s: n, ot, tl, ci: ["W"], legal: "legal" });
const plains = creature("Plains", "", "Basic Land — Plains");
const row = (c, q = 1, zone = "main") => ({ c, q, zone });
function check(commanders, cards = []) {
  const total = commanders.length + cards.reduce((sum, card) => sum + card.q, 0);
  return ta([...commanders.map(c => row(c, 1, "cmd")), ...cards, row(plains, 100 - total)]);
}
const hasIssue = (result, code) => result.issues.some(issue => issue.code === code);

test("partner rules distinguish unrestricted, named, Friends forever and Background", () => {
  const partner = creature("Partner A", "Partner");
  const named = creature("Named A", "Partner with Named B (Reminder)");
  assert(check([partner, creature("Partner B", "Partner")]).ok);
  assert(check([named, creature("Named B", "Partner with Named A")]).ok);
  assert(hasIssue(check([named, creature("Named B", "Partner with Someone Else")]), "pair"));
  assert(hasIssue(check([partner, creature("Friend A", "Friends forever")]), "pair"));
  assert(check([creature("Friend A", "Friends forever"), creature("Friend B", "Friends forever")]).ok);
  const background = creature("Backdrop", "", "Legendary Enchantment — Background");
  assert(check([creature("Adventurer", "Choose a Background"), background]).ok);
  assert(hasIssue(check([background]), "cmdbad"));
});

test("Doctor’s companion requires the Time Lord Doctor pairing", () => {
  const companion = creature("Companion", "Doctor’s companion");
  assert(check([companion, creature("The Doctor", "", "Legendary Creature — Time Lord Doctor")]).ok);
  assert(hasIssue(check([companion, creature("Imposter", "", "Legendary Creature — Time Lord Doctor Rogue")]), "pair"));
  assert(hasIssue(check([companion, creature("Another Companion", "Doctor’s companion")]), "pair"));
});

test("bounded copies, basic lands and multiple command-zone copies are distinct", () => {
  const leader = creature("Leader");
  const dwarves = creature("Seven Dwarves", "A deck can have up to seven cards named Seven Dwarves.", "Creature — Dwarf");
  assert(check([leader], [row(dwarves, 7)]).ok);
  assert(hasIssue(check([leader], [row(dwarves, 8)]), "singleton"));
  assert(hasIssue(check([leader], [row(creature("Plain Spell"), 2)]), "singleton"));
  assert(check([leader]).ok);
  assert(hasIssue(ta([row(leader, 2, "cmd"), row(plains, 98)]), "cmdcount"));
});

test("legendary Vehicles and Spacecraft require printed power and toughness", () => {
  for (const subtype of ["Vehicle", "Spacecraft"]) {
    const ship = creature(subtype, "", "Legendary Artifact — " + subtype);
    assert(hasIssue(check([ship]), "cmdbad"));
    assert(check([{ ...ship, pt: true }]).ok);
    assert(hasIssue(check([{ ...ship, pt: true, tl: "Artifact — " + subtype }]), "cmdbad"));
  }
});

test("named partner groups are isolated and printings share a copy limit", () => {
  assert(check([creature("Leader A", "Partner — Example"), creature("Leader B", "Partner — Example")]).ok);
  assert(hasIssue(check([creature("Leader A", "Partner — Example"), creature("Leader B", "Partner — Another")]), "pair"));
  const leader = creature("Leader");
  const card = creature("One Card");
  assert(hasIssue(check([leader], [row(card), row({ ...card, s: "alternate-edition" })]), "singleton"));
  const rats = creature("Relentless Rats", "A deck can have any number of cards named Relentless Rats.");
  assert(check([leader], [row(rats, 12)]).ok);
});
