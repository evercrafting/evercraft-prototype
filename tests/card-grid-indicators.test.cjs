const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const app=readFileSync("app.js","utf8"), css=readFileSync("styles.css","utf8");
const helpers=app.slice(app.indexOf("function cardGridFinishMarkup("),app.indexOf("function kaaliaPayloadEvidence("));
const render=runInNewContext(helpers+";cardGridIndicators",{o:String,Ne:{foil:"Foil",etched:"Etched"}});
test("GC and foil share compact paint, exact labels remain accessible",()=>{
  const both=render(true,"etched");
  assert.match(both,/class="ec-card-grid-indicators"/);
  assert.match(both,/title="Game Changer"/);
  assert.match(both,/aria-hidden="true">GC</);
  assert.match(both,/data-card-grid-finish="etched"/);
  assert.match(both,/class="vh">Etched</);
  assert.doesNotMatch(both,/data-card-grid-finish="foil"/);
  assert.equal(render(false,"nonfoil"),"");
  assert.equal(render(false,"unknown"),"");
  assert.match(render(false,"nonfoil",{retainFinish:true}),/class="grid-finish" hidden/);
});
test("printing refresh uses the same icon generator without changing print state",()=>{
 const refresh=app.slice(app.indexOf("function refreshDeckPrinting("),app.indexOf("function refreshDeckPrinting(")+900);
 assert.match(refresh,/deckGridFinish\(card\)/);
 assert.match(app,/function deckGridFinish\(card\)\{\s*return cardGridFinishMarkup\(hn\(card\)\)/);
 assert.match(refresh,/finish\.hidden=!sparkle/);
 assert.match(css,/\.gc>\.open\{grid-column:1\/-1;grid-row:1\}/);
 assert.match(css,/\.gc>\.deck-card-indicators\{grid-column:1;grid-row:2/);
 assert.match(css,/\.gc\{display:grid;grid-template-columns:minmax\(0,1fr\);grid-template-rows:auto auto/);
 assert.match(css,/position:absolute;grid-area:1\/1\/2\/2;inset:auto 0 2px auto/);
});
