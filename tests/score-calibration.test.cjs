const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");

const root = path.resolve(__dirname, "..");

function loadEngine(source = path.join(root, "evercraft-engine.js")) {
  const code = fs.readFileSync(source, "utf8");
  const runtime = vm.createContext({
    EvercraftRankBytes: new Uint8Array(fs.readFileSync(path.join(root, "evercraft-ranks.bin"))),
  });
  const marker = "return or(Dn);})();";
  assert(code.includes(marker));
  vm.runInContext(code.replace(marker,
    "globalThis.scoreTest={ke,Sa,Ra,Ke,Re,Se};" + marker), runtime);
  return { ...runtime.scoreTest, analyze: runtime.Evercraft.analyze };
}

const engine = loadEngine();
const card = (name, type_line, oracle_text, cmc = 3, mana_cost = "{2}{W}") => ({
  name, type_line, oracle_text, cmc, mana_cost, color_identity: ["W"],
  legal_commander: "legal", layout: "normal", faces: [], keywords: [],
});
const commander = card("Fixture Commander", "Legendary Creature", "");
const plains = card("Plains", "Basic Land — Plains", "{T}: Add {W}.", 0, "");
const filler = Array.from({length: 61}, (_, index) => card("Fixture " + index, "Sorcery", ""));
const entries = [commander, ...filler, plains].map(value => ({
  board: "main", card: value, commander: value === commander, qty: value === plains ? 38 : 1,
}));
const plan = engine.Ke(entries, {id: "tokens", source: "confirmed"});
const score = (cards, extra = {}) => engine.ke({ entries: cards, plan, lean: true, ...extra });
const points = (run, id) => run.parts.find(part => part.id === id).points;
const swap = value => entries.map(entry => entry.card === filler[0] ? {...entry, card: value} : entry);

test("regular plans reward cheap actions that accomplish something", () => {
  assert.equal(plan.timing, "curve");
  const blank = card("Cheap blank", "Sorcery", "", 1, "{W}");
  const draw = card("Cheap draw", "Sorcery", "Draw two cards.", 2, "{1}{W}");
  const late = card("Late draw", "Sorcery", "Draw two cards.", 5, "{4}{W}");
  assert.equal(points(score(swap(blank)), "timing"), points(score(entries), "timing"));
  assert(points(score(swap(draw)), "timing") > points(score(swap(late)), "timing"));
});

test("resilience distinguishes recovery and broad protection from more fodder", () => {
  const token = card("More tokens", "Sorcery", "Create two 1/1 white Soldier creature tokens.");
  const save = card("Save a creature", "Instant", "Target creature you control gains indestructible until end of turn.");
  const shield = card("Save the board", "Instant", "Creatures you control gain hexproof and indestructible until end of turn.");
  const rebuild = card("Recover the board", "Sorcery", "Return all creature cards from your graveyard to the battlefield.");
  const resilience = value => points(score(swap(value)), "resilience");
  assert(resilience(save) > resilience(token));
  assert(resilience(shield) > resilience(save));
  assert(resilience(rebuild) > resilience(shield));
});

test("closing, stack interaction and mana access score for their actual jobs", () => {
  const blank = score(entries);
  const trap = card("Conditional win", "Sorcery", "If you control thirteen Islands, you win the game.");
  const finisher = card("Finish", "Sorcery", "Creatures you control get +3/+3 and gain trample until end of turn.");
  const counter = card("Counter", "Instant", "Counter target spell unless its controller pays {3}.", 2, "{1}{W}");
  const landSearch = card("Find a Plains", "Sorcery", "Search your library for a Plains card, put it onto the battlefield, then shuffle.", 2, "{1}{W}");
  assert.equal(points(score(swap(trap)), "plan"), points(blank, "plan"));
  assert(points(score(swap(finisher)), "plan") > points(blank, "plan"));
  assert(points(score(swap(counter)), "interaction") > points(blank, "interaction"));
  assert.equal(points(score(swap(landSearch)), "flow"), points(blank, "flow"));
});

test("one dual land counts once toward a hybrid requirement", () => {
  const dual = {...card("Dual", "Land", "{T}: Add {W} or {U}.", 0, ""), color_identity:["W","U"]};
  const hybrid = {...card("Hybrid", "Sorcery", "", 1, "{W/U}"), color_identity:["W","U"]};
  const rows=[{board:"main",qty:10,card:dual},{board:"main",qty:1,card:hybrid}];
  const checks=engine.Re(rows,engine.Se(rows));
  assert.equal(checks.length,1);
  assert.equal(checks[0].have,10);
});

test("incremental swaps and full rescoring agree", () => {
  const snapshot = engine.Sa(entries, plan);
  const candidates = [
    card("Restore", "Sorcery", "Return target creature card from your graveyard to the battlefield."),
    card("Shield", "Instant", "Creatures you control gain indestructible until end of turn."),
    card("Finish", "Sorcery", "Creatures you control get +3/+3 and gain trample until end of turn."),
    card("Early draw", "Sorcery", "Draw a card.", 1, "{W}"),
    card("Answer", "Instant", "Exile target creature.", 1, "{W}"),
    card("Snow-Covered Plains", "Basic Snow Land — Plains", "{T}: Add {W}.", 0, ""),
    {...card("Draw // Field", "Sorcery // Land", "Draw two cards.", 2, "{1}{W}"), layout:"modal_dfc",
      faces:[card("Draw", "Sorcery", "Draw two cards.", 2, "{1}{W}"), card("Field", "Land", "{T}: Add {W}.", 0, "")]},
  ];
  for (const candidate of candidates) {
    const updated = swap(candidate);
    const full = score(updated);
    const projected = engine.Ra(snapshot, updated, filler[0].name, candidate);
    assert.equal(projected.total, full.total, candidate.name);
    assert.equal(JSON.stringify(projected.parts.map(({id, points})=>[id, points])),
      JSON.stringify(full.parts.map(({id, points})=>[id, points])), candidate.name);
  }
});

const fixturePath = process.env.EVERCRAFT_SCORE_FIXTURES;
const baselinePath = process.env.EVERCRAFT_SCORE_BASELINE;

test("frozen Commander decks preserve bracket and determinism", {skip: !fixturePath || !baselinePath}, () => {
  const before = loadEngine(baselinePath);
  const fixtures = JSON.parse(gunzipSync(fs.readFileSync(fixturePath)));
  assert.equal(Object.keys(fixtures).length, 11);
  for (const [name, deck] of Object.entries(fixtures)) {
    const cards = deck.rows.flatMap(([quantity, value]) => Array(quantity).fill(value));
    assert.equal(cards.length, 100);
    const original = before.analyze(cards, deck.cmd);
    const start = performance.now();
    const candidate = engine.analyze(cards, deck.cmd);
    const runtimeMs = Math.round(performance.now() - start);
    const reversed = engine.analyze(cards.slice().reverse(), deck.cmd);
    const reprint = engine.analyze(cards.map(value => ({
      ...value, set:"qa", collector_number:"999", finish:"foil", prices:{usd_foil:"300"},
    })), deck.cmd);
    assert.equal(candidate.bracket, original.bracket, name);
    assert.equal(candidate.plan.id, name === "VirtueAndValor_WOC" ? "enchantress" : original.plan.id, name);
    assert.equal(candidate.score, reversed.score, name);
    assert.equal(candidate.score, reprint.score, name);
    assert.equal(JSON.stringify(candidate.scoreEvidence.openingLands), JSON.stringify(original.scoreEvidence.openingLands), name);
    const parts = candidate.scoreEvidence.parts;
    assert.equal(parts.reduce((sum, part) => sum+part.max, 0), 100);
    assert(parts.every(part => part.points >= 0 && part.points <= part.max), name);
    assert(Math.abs(candidate.score - Math.max(0, parts.reduce((sum, part) => sum+part.points, 0) -
      candidate.scoreEvidence.tensionPenalty)) <= .35, name);
    if (process.env.EVERCRAFT_SCORE_REPORT) {
      const delta = id => [points({parts:original.scoreEvidence.parts}, id), points({parts}, id)];
      console.log(JSON.stringify({name, old:original.score, current:candidate.score, bracket:candidate.bracket,
        timing:delta("timing"), resilience:delta("resilience"), runtimeMs}));
    }
  }
});
