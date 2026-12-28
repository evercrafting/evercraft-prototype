const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");

function loadPrintingHelpers() {
  const start = appSrc.indexOf("const DIGITAL_ONLY_SETS=");
  const end = appSrc.indexOf("globalThis.__evercraftPrintingSelection=");
  assert.ok(start > -1 && end > start, "Printing selection helpers must exist in app.js");
  const tail = appSrc.indexOf("\n", end);
  const snippet = appSrc.slice(start, tail === -1 ? appSrc.length : tail);
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(snippet, sandbox);
  return sandbox.__evercraftPrintingSelection;
}

const GRAZILAXX_PRINTINGS = [
  {
    id: "5a74b068-c5f6-438f-9a33-a074674b6725",
    oracle_id: "d22ff377-d282-4a28-9dce-96f25913dc96",
    name: "Grazilaxx, Illithid Scholar",
    set: "prm",
    set_name: "Magic Online Promos",
    set_type: "promo",
    collector_number: "92664",
    games: ["mtgo"],
    digital: true,
    promo: true,
    border_color: "black",
    frame: "2015",
    frame_effects: ["legendary"],
    full_art: false,
    released_at: "2026-11-28",
    variation: false,
    lang: "en",
    finishes: ["nonfoil", "foil"],
  },
  {
    id: "06180133-a0e7-470b-88e7-e80f7691f9a7",
    oracle_id: "d22ff377-d282-4a28-9dce-96f25913dc96",
    name: "Grazilaxx, Illithid Scholar",
    set: "plst",
    set_name: "The List",
    set_type: "masters",
    collector_number: "AFR-60",
    games: ["paper"],
    digital: false,
    promo: false,
    border_color: "black",
    frame: "2015",
    frame_effects: ["legendary"],
    full_art: false,
    released_at: "2026-10-19",
    variation: false,
    lang: "en",
    finishes: ["nonfoil"],
  },
  {
    id: "4dc6ed00-45d3-4c5c-8d19-57334023879f",
    oracle_id: "d22ff377-d282-4a28-9dce-96f25913dc96",
    name: "Grazilaxx, Illithid Scholar",
    set: "sld",
    set_name: "Secret Lair Drop",
    set_type: "box",
    collector_number: "1928",
    games: ["paper"],
    digital: false,
    promo: false,
    promo_types: ["universesbeyond"],
    border_color: "borderless",
    frame: "2015",
    frame_effects: ["legendary", "inverted"],
    full_art: false,
    released_at: "2025-03-24",
    variation: false,
    lang: "en",
    finishes: ["nonfoil", "foil"],
  },
  {
    id: "5480d92e-5c03-49b8-8bdd-fbcce80de998",
    oracle_id: "d22ff377-d282-4a28-9dce-96f25913dc96",
    name: "Grazilaxx, Illithid Scholar",
    set: "afr",
    set_name: "Adventures in the Forgotten Realms",
    set_type: "expansion",
    collector_number: "367",
    games: ["paper", "mtgo"],
    digital: false,
    promo: false,
    promo_types: ["boosterfun"],
    border_color: "black",
    frame: "2015",
    frame_effects: ["legendary", "extendedart"],
    full_art: false,
    released_at: "2021-07-23",
    variation: false,
    lang: "en",
    finishes: ["nonfoil", "foil"],
  },
  {
    id: "feb26d69-3ecf-4648-8408-032f6c030fc6",
    oracle_id: "d22ff377-d282-4a28-9dce-96f25913dc96",
    name: "Grazilaxx, Illithid Scholar",
    set: "pafr",
    set_name: "Adventures in the Forgotten Realms Promos",
    set_type: "promo",
    collector_number: "60s",
    games: ["paper"],
    digital: false,
    promo: true,
    promo_types: ["prerelease", "datestamped"],
    border_color: "black",
    frame: "2015",
    frame_effects: ["legendary"],
    full_art: false,
    released_at: "2021-07-23",
    variation: false,
    lang: "en",
    finishes: ["foil"],
  },
  {
    id: "98cca453-4611-4f3d-85d8-d74d260c7598",
    oracle_id: "d22ff377-d282-4a28-9dce-96f25913dc96",
    name: "Grazilaxx, Illithid Scholar",
    set: "afr",
    set_name: "Adventures in the Forgotten Realms",
    set_type: "expansion",
    collector_number: "60",
    games: ["arena", "paper", "mtgo"],
    digital: false,
    promo: false,
    border_color: "black",
    frame: "2015",
    frame_effects: ["legendary"],
    full_art: false,
    released_at: "2021-07-23",
    variation: false,
    lang: "en",
    finishes: ["nonfoil", "foil"],
  },
  {
    id: "3de11222-c2fa-4544-a501-a02b31797259",
    oracle_id: "d22ff377-d282-4a28-9dce-96f25913dc96",
    name: "Grazilaxx, Illithid Scholar",
    set: "clb",
    set_name: "Commander Legends: Battle for Baldur's Gate",
    set_type: "draft_innovation",
    collector_number: "723",
    games: ["paper"],
    digital: false,
    promo: false,
    border_color: "black",
    frame: "2015",
    frame_effects: ["legendary"],
    full_art: false,
    released_at: "2022-06-10",
    variation: false,
    lang: "en",
    finishes: ["nonfoil"],
  },
];

test("Grazilaxx selects regular standard paper printing over MTGO prm, Secret Lair, extended art, promos, and The List", () => {
  const { isDigitalOnlySet, isPaperPrinting, isRegularPaperPrinting, selectRegularPaperPrinting } = loadPrintingHelpers();

  assert.equal(isDigitalOnlySet("prm"), true);
  assert.equal(isDigitalOnlySet("yneo"), true);
  assert.equal(isDigitalOnlySet("clb"), false);
  assert.equal(isDigitalOnlySet("afr"), false);

  const prm = GRAZILAXX_PRINTINGS[0];
  assert.equal(isPaperPrinting(prm), false);
  assert.equal(isRegularPaperPrinting(prm), false);

  const sld = GRAZILAXX_PRINTINGS[2];
  assert.equal(isPaperPrinting(sld), true);
  assert.equal(isRegularPaperPrinting(sld), false);

  const extended = GRAZILAXX_PRINTINGS[3];
  assert.equal(isPaperPrinting(extended), true);
  assert.equal(isRegularPaperPrinting(extended), false);

  const clb = GRAZILAXX_PRINTINGS[6];
  assert.equal(isPaperPrinting(clb), true);
  assert.equal(isRegularPaperPrinting(clb), true);

  const picked = selectRegularPaperPrinting(GRAZILAXX_PRINTINGS);
  assert.equal(picked.id, "3de11222-c2fa-4544-a501-a02b31797259");
  assert.equal(picked.set, "clb");
  assert.equal(picked.collector_number, "723");
});

test("cards with showcase, borderless, etched, and Alchemy variants select regular standard paper printing", () => {
  const { selectRegularPaperPrinting } = loadPrintingHelpers();
  const variants = [
    { id: "alchemy", set: "yneo", set_type: "alchemy", games: ["arena"], digital: true, promo: false, border_color: "black", frame: "2015", released_at: "2026-01-01", lang: "en", finishes: ["nonfoil"] },
    { id: "showcase", set: "neo", set_type: "expansion", games: ["paper"], digital: false, promo: false, border_color: "black", frame: "2015", frame_effects: ["showcase"], released_at: "2022-02-18", lang: "en", finishes: ["nonfoil", "foil"] },
    { id: "borderless", set: "neo", set_type: "expansion", games: ["paper"], digital: false, promo: false, border_color: "borderless", frame: "2015", full_art: true, released_at: "2022-02-18", lang: "en", finishes: ["nonfoil", "foil"] },
    { id: "etched", set: "cmm", set_type: "masters", games: ["paper"], digital: false, promo: false, border_color: "black", frame: "2015", frame_effects: ["etched"], released_at: "2023-08-04", lang: "en", finishes: ["etched"] },
    { id: "regular", set: "neo", set_type: "expansion", games: ["paper"], digital: false, promo: false, border_color: "black", frame: "2015", frame_effects: ["legendary"], released_at: "2022-02-18", lang: "en", finishes: ["nonfoil", "foil"] },
  ];
  assert.equal(selectRegularPaperPrinting(variants).id, "regular");
});

test("special-frame-only paper cards still fall back cleanly to their best paper printing", () => {
  const { selectRegularPaperPrinting } = loadPrintingHelpers();
  const variants = [
    { id: "mtgo-only", set: "prm", set_type: "promo", games: ["mtgo"], digital: true, promo: true, border_color: "black", frame: "2015", released_at: "2026-11-01", lang: "en", finishes: ["foil"] },
    { id: "sld-only", set: "sld", set_type: "box", games: ["paper"], digital: false, promo: false, border_color: "borderless", frame: "2015", released_at: "2025-05-01", lang: "en", finishes: ["nonfoil", "foil"] },
  ];
  assert.equal(selectRegularPaperPrinting(variants).id, "sld-only");
});

test("bundled feed5.json and printing-art.json contain zero digital-only MTGO/Arena sets", () => {
  const { isDigitalOnlySet } = loadPrintingHelpers();
  const feed = JSON.parse(fs.readFileSync(path.join(ROOT, "feed5.json"), "utf8"));
  const badPrints = (feed.prints || []).filter(row => isDigitalOnlySet(row[2]));
  assert.deepEqual(badPrints, [], "feed5.json prints must not include digital-only sets such as prm");

  const art = JSON.parse(fs.readFileSync(path.join(ROOT, "printing-art.json"), "utf8"));
  const badArt = Object.keys(art).filter(key => isDigitalOnlySet(key.split("/")[0]));
  assert.deepEqual(badArt, [], "printing-art.json must not include digital-only sets such as prm");
});
