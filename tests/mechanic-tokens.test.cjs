const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const fixtures = require("./fixtures/mechanic-tokens.json");
const source = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");

function tokenRuntime(names, hydrated = true) {
  const cards = names.map(n => ({n, oid: fixtures[n].id, ot: fixtures[n].oracle}));
  const context = vm.createContext({
    _: {info: {}, byCard: {}},
    ms: () => cards,
    Ws: card => card.ot,
    Pa: card => card.oid,
    Ke: card => card.image_uris || card.card_faces?.[0]?.image_uris || {},
    We: () => "",
    nt: name => name.toLowerCase().replace(/[^a-z]+/g, "-"),
  });
  const parser = source.slice(source.indexOf("Il="), source.indexOf('typeof module!="undefined"', source.indexOf("Il=")));
  const catalog = source.slice(source.indexOf("function No(card,"), source.indexOf("function Fo(e)"));
  vm.runInContext("var " + parser + catalog, context);
  for (const card of cards) {
    const records = fixtures[card.n].tokens;
    context._.byCard[card.oid] = records.map(record => ({id: record.id, n: record.name, tl: record.type_line}));
    if (hydrated) for (const record of records) context.No(record);
  }
  return context;
}

test("Oracle keyword actions create distinct black Army types and Phyrexian Germ", () => {
  const runtime = tokenRuntime(["Dreadhorde Invasion", "Commence the Endgame", "Orcish Bowmasters", "Lashwrithe"]);
  for (const [oracle, name] of [
    ["At the beginning of your upkeep, amass Zombies X.", "Zombie Army"],
    ["When this creature enters, amass Orcs 1.", "Orc Army"],
    ["Living weapon", "Phyrexian Germ"],
  ]) {
    const tokens = runtime.ir(oracle);
    assert.equal(tokens.length, 1);
    assert.equal(tokens[0].n, name);
    assert.equal(tokens[0].pt, "0/0");
  }
  const rows = runtime.on();
  assert.equal(rows.map(row => row.info.n).join("|"), "Orc Army|Phyrexian Germ|Zombie Army");
  assert.equal(rows.find(row => row.info.n === "Zombie Army").by.length, 2);
  assert.ok(rows.every(row => row.info.normal));
});

test("printed Embalm and Eternalize copies replace the placeholder with exact art", () => {
  const names = ["Angel of Sanctions", "Vizier of Many Faces", "Champion of Wits", "Timeless Dragon"];
  for (const hydrated of [false, true]) {
    const rows = tokenRuntime(names, hydrated).on();
    assert.equal(rows.length, names.length);
    for (const name of names) {
      const row = rows.find(entry => entry.info.n === name);
      assert.equal(row.id, fixtures[name].tokens[0].id);
      if (hydrated) assert.equal(row.info.normal, fixtures[name].tokens[0].image_uris.normal);
    }
  }
});

test("Generic copies stay out of the token grid even with catalog art", () => {
  for (const hydrated of [false, true]) {
    const runtime = tokenRuntime(["Nesting Dovehawk", "Mist Dancer", "Scion of Calamity"], hydrated);
    assert.equal(runtime.ir("Populate.")[0].n, "Token copy");
    for (const text of ["Myriad", "Encore {5}{U}{U}"]) assert.equal(runtime.ir(text)[0].n, "Token copy");
    assert.equal(runtime.on().length, 0);
  }
  const tokens = tokenRuntime([]).ir("Create a 1/1 white Cat creature token. Create a token that's a copy of it.");
  assert.deepEqual(Array.from(tokens, token => token.n), ["Cat", "Token copy"]);
});

test("Incubate yields one two-face entry and transform-only text yields none", () => {
  const runtime = tokenRuntime([]);
  const rows = runtime.ir("Incubate 2. Create an Incubator token.");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].n, "Incubator // Phyrexian");
  assert.equal(runtime.ir("Transform target Incubator token.").length, 0);
});

test("named self-references and changeling reminders do not duplicate printed tokens", () => {
  const names = ["Ajani, Strength of the Pride", "Black Market Connections"];
  const runtime = tokenRuntime(names);
  const rows = runtime.on();
  for (const name of names) {
    const printed = fixtures[name].tokens[0];
    const matching = rows.filter(row => row.info.n === printed.name);
    assert.equal(matching.length, 1);
    assert.equal(matching[0].info.normal, printed.image_uris.normal);
  }
  const common = {n: "Zombie", pt: "2/2", colors: ["B"], tl: "Token Creature — Zombie"};
  assert.notEqual(runtime.kt({...common, ot: ""}), runtime.kt({...common, ot: "Decayed"}));
});

test("Incubator keeps exact front and reverse images on one row",()=>{
  const name="Chrome Host Seedshark";
  const [row]=tokenRuntime([name]).on();
  const record=fixtures[name].tokens[0];
  assert.equal(row.info.normal,record.card_faces[0].image_uris.normal);
  assert.equal(row.info.reverse.art,record.card_faces[1].image_uris.normal);
  assert.equal(row.info.reverse.name,"Phyrexian");
  assert.equal(tokenRuntime([name]).on().length,1);
});

test("a linked split Role print shows only the role made by its producer",()=>{
  const rows=tokenRuntime(["Ellivere of the Wild Court"]).on();
  assert.equal(rows.length,1);
  assert.equal(rows[0].info.n,"Virtuous");
  assert.equal(rows[0].info.normal,fixtures["Ellivere of the Wild Court"].tokens[0].image_uris.normal);
  assert.equal(rows[0].info.reverse,undefined);
});

test("Ghoulcaller Gisa creates one kind of Zombie and token references create none", () => {
  const runtime = tokenRuntime([]);
  const zombies = runtime.ir("Create X 2/2 black Zombie creature tokens, where X is the sacrificed creature’s power.");
  assert.equal(zombies.length, 1);
  assert.equal(zombies[0].n, "Zombie");
  assert.equal(zombies[0].pt, "2/2");
  assert.equal(runtime.ir("Whenever a Zombie token you control dies, draw a card.").length, 0);
});


test("Eldrazi Spawn with a separate ability sentence resolves to one illustrated token", () => {
  const runtime = tokenRuntime(["Awakening Zone"]);
  const token = fixtures["Awakening Zone"].tokens[0];
  const fromOracle = runtime.ir(fixtures["Awakening Zone"].oracle);
  assert.equal(fromOracle.length, 1);
  assert.equal(runtime.kt(fromOracle[0]), runtime.kt(runtime._.info[token.id]));
  const rows = runtime.on();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].info.normal, token.image_uris.normal);
  const wrong = {...token, id:"nonmatching-spawn", oracle_text:"Flying"};
  runtime.No(wrong, new Set([runtime.kt(fromOracle[0])]));
  assert.equal(runtime._.info[wrong.id], undefined);
});
