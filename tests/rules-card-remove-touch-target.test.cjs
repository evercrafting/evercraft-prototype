const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const test=require("node:test");
const root=require("node:path").join(__dirname,"..");
const css=readFileSync(root+"/styles.css","utf8"),app=readFileSync(root+"/app.js","utf8");
const block=selector=>{const i=css.indexOf(selector+"{");assert(i>=0,selector);return css.slice(i,css.indexOf("}",i)+1)};
const extract=(from,to)=>{const i=app.indexOf(from),j=app.indexOf(to,i);assert(i>=0&&j>i);return app.slice(i,j)};
test("active Rules chip reserves both shared touch dimensions, separately from the shrinkable card name",()=>{
 const target=block(".forge-interactions .rchip-x");
 assert.match(target,/height:auto/);
 assert.match(target,/min-inline-size:var\(--ec-control-touch,44px\)/);
 assert.match(target,/min-block-size:var\(--ec-control-touch,44px\)/);
 assert.match(target,/flex:0 0 auto/);
 assert.match(target,/white-space:nowrap/);
 assert.match(block(".forge-interactions .rchip-n"),/min-inline-size:0/);
 assert.match(block(".forge-interactions .rchip-n"),/flex:1 1 auto/);
 assert.match(extract("function Co(){","function forgeQuestionBox("),/id="rcards"/);
 const route=extract("function Ia(){","function Eo(");
 assert.match(route,/forge-interactions/);assert.match(route,/Co\(\)/);
});
test("existing removal uses exact slug and accessible complete card name even if the visible name ellipsizes",()=>{
 const cards={short:{n:"Sol Ring"},long:{n:"Ojer Taq, Deepest Foundation // Temple of Civilization"}};
 const ctx={R:{cards:["short","long"],q:"Keep this question"},nn:key=>cards[key],o:String,
  forgeExplicitCards:new Set(["short","long"]),I:{},document:{getElementById:id=>id==="rcards"?ctx.list:null},
  list:{innerHTML:""},clears:0,clearRulesAnswer:()=>ctx.clears++};
 runInNewContext(extract("function _n(){","function So(")+extract("I.rdel=function(e){",",I.rrul=")+";this.render=_n;",ctx);
 const before=ctx.render();
 assert.match(before,/data-s="short" aria-label="Remove Sol Ring"/);
 assert.match(before,/data-s="long" aria-label="Remove Ojer Taq, Deepest Foundation \/\/ Temple of Civilization"/);
 ctx.I.rdel({s:"long"});
 assert.deepEqual(Array.from(ctx.R.cards),["short"]);
 assert.equal(ctx.R.q,"Keep this question");
 assert.equal(ctx.clears,1);
 assert.equal(ctx.forgeExplicitCards.has("long"),false);
 assert.equal(ctx.forgeExplicitCards.has("short"),true);
 assert.match(ctx.list.innerHTML,/Remove Sol Ring/);assert.doesNotMatch(ctx.list.innerHTML,/Ojer Taq/);
});
