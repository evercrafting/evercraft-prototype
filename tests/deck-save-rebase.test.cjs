const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const app = fs.readFileSync(require("node:path").join(__dirname, "../app.js"),"utf8");
const helpers = app.slice(app.indexOf("function deckSaveError("), app.indexOf("function xs(options)"));
const { rebaseDeckListDraft: rebase, mergeDeckSaveLibrary: merge } = vm.runInNewContext(
  helpers + "\n({rebaseDeckListDraft,mergeDeckSaveLibrary})");
const plain = value => JSON.parse(JSON.stringify(value));
const base = {
  decks: {
    d: { cmd:["c"], cards:{c:1,plains:93,mountain:4}, pr:{}, name:"Old", opened:1 },
    other: { cards:{island:20} },
  },
  prefs:{target:3},cardDB:{}
};
const edit = { baseCmd:["c"],base:base.decks.d.cards,basePr:{},qty:{c:1,plains:94,mountain:4},pr:{} };

test("rebases different cards and preserves newer metadata",()=>{
  const browser=structuredClone(base), latest=structuredClone(base);
  browser.decks.d.opened=4;
  latest.decks.d.opened=3;
  latest.decks.d.name="New title";
  latest.decks.d.cards.mountain=6;
  latest.decks.other.cards.island=21;
  latest.prefs.target=4;
  latest.cardDB.remote={n:"Remote"};
  const fresh=merge(base,browser,latest);
  assert.equal(fresh.decks.d.opened,4);
  assert.equal(fresh.decks.d.name,"New title");
  assert.equal(fresh.decks.other.cards.island,21);
  assert.equal(fresh.prefs.target,4);
  assert.deepEqual(plain(fresh.cardDB),{remote:{n:"Remote"}});
  assert.deepEqual(plain(rebase(edit,fresh.decks.d)),{cards:{c:1,plains:94,mountain:6},pr:{}});
});
test("same desired quantity is already applied; differing concurrent edit stops",()=>{
  const latest=structuredClone(base.decks.d);
  latest.cards.plains=94;
  assert.equal(rebase(edit,latest).cards.plains,94);
  latest.cards.plains=95;
  assert.throws(()=>rebase(edit,latest),{name:"DeckEditConflict"});
});
test("preserves exact-print edits except where the other tab edited or removed that card",()=>{
  const draft={...edit,qty:edit.base,pr:{plains:{id:"printing-1",finish:"foil"}}};
  const latest=structuredClone(base.decks.d);
  latest.pr.mountain={id:"printing-2",finish:"nonfoil"};
  const merged=plain(rebase(draft,latest));
  assert.equal(merged.pr.plains.finish,"foil");
  assert.equal(merged.pr.mountain.id,"printing-2");
  latest.pr.plains={id:"printing-3",finish:"nonfoil"};
  assert.throws(()=>rebase(draft,latest),{name:"DeckEditConflict"});
  delete latest.pr.plains;
  delete latest.cards.plains;
  assert.throws(()=>rebase(draft,latest),{name:"DeckEditConflict"});
});
test("removed decks and changed commander never adopt another deck's draft",()=>{
  assert.throws(()=>rebase(edit,null),{name:"DeckEditConflict"});
  assert.throws(()=>rebase(edit,{...base.decks.d,cmd:["other"]}),{name:"DeckEditConflict"});
});
test("an older tab cannot overwrite a changed private deck setting",()=>{
  const browser=structuredClone(base), latest=structuredClone(base);
  browser.decks.d.audiences={friends:true};
  latest.decks.d.audiences={friends:false};
  assert.throws(()=>merge(base,browser,latest),{name:"DeckEditConflict"});
});
