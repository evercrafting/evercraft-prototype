const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const data5Source = fs.readFileSync(path.join(root, "data5.js"), "utf8");
const appSource = fs.readFileSync(path.join(root, "app.js"), "utf8");
const cssSource = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const uuidRe = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validFinishes = new Set(["nonfoil", "foil", "etched"]);

test("every bundled card in data5.js has a verified Scryfall printing UUID and supported finish", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(data5Source, sandbox);
  const cards = Object.entries(sandbox.window.EC5.cards);
  assert(cards.length >= 112, "expected bundled cards in data5.js");
  for (const [slug, card] of cards) {
    assert(uuidRe.test(card.sid || ""), slug + " must have a verified Scryfall printing UUID (sid)");
    assert(card.set && card.cn, slug + " must have set and collector number");
    assert(Array.isArray(card.fin) && card.fin.some(f => validFinishes.has(f)), slug + " must have a supported finish");
    assert(Array.isArray(card.ci), slug + " must have color identity array");
  }
  const deafening = sandbox.window.EC5.cards["deafening-silence"];
  const charismatic = sandbox.window.EC5.cards["charismatic-conqueror"];
  assert(deafening && uuidRe.test(deafening.sid), "Deafening Silence must have verified sid");
  assert(charismatic && uuidRe.test(charismatic.sid), "Charismatic Conqueror must have verified sid");
});

test("quick-add runtime hydrates missing printings, prefers supported finishes, and keeps overlay concise and out-of-flow", () => {
  assert.match(appSource, /async function hydrateQuickAddCards\(cards,signal\)/);
  assert.match(appSource, /\["nonfoil","foil","etched"\]\.find/);
  assert.match(appSource, /Xl\(card\)\?\{reason:"Not released yet"\}:state\.pending\?\{reason:"Loading printing…"/);
  assert.match(appSource, /var n=decklistQuickAddState\?\.open\?null:bi\(\)/);
  assert.match(cssSource, /#listmain \.ec-stable-search-panel:not\(\[hidden\]\)\{[\s\S]*?position:absolute;inset-inline:0;inset-block-start:100%;[\s\S]*?max-block-size:min\(370px,var\(--ec-search-panel-height,370px\)\);/);
});
