const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
const script=source.slice(source.indexOf("function readinessDisclosureSnapshot("),source.indexOf("function H(e){"));
const ctx=vm.createContext({});vm.runInContext(script,ctx);
const detail=(key,open=false)=>({dataset:{readinessDisclosure:key},open});
const root=(deck,view,details)=>({querySelector:selector=>selector===".deck-readiness"?{dataset:{readinessDeck:deck,readinessView:view},querySelectorAll:selector=>selector.endsWith("[open]")?details.filter(d=>d.open):details}:null});
test("native historical disclosure survives same-route redraw, rules remain closed",()=>{
 const old=[detail("history",true),detail("rules")],next=[detail("history"),detail("rules",true)];
 const snap=ctx.readinessDisclosureSnapshot(root("one","upgrades",old),{id:"one",base:"upgrades"},true);
 ctx.restoreReadinessDisclosures(root("one","upgrades",next),snap);
 assert.deepEqual(next.map(x=>x.open),[true,false]);
});
test("closed native disclosure remains closed and never leaks to other deck or route",()=>{
 const snap=ctx.readinessDisclosureSnapshot(root("one","analysis",[detail("history")]),{id:"one",base:"analysis"},true);
 const next=[detail("history",true)];ctx.restoreReadinessDisclosures(root("one","analysis",next),snap);assert.equal(next[0].open,false);
 const opened=ctx.readinessDisclosureSnapshot(root("one","analysis",[detail("history",true)]),{id:"one",base:"analysis"},true);
 const other=[detail("history")];ctx.restoreReadinessDisclosures(root("two","analysis",other),opened);ctx.restoreReadinessDisclosures(root("one","upgrades",other),opened);assert.equal(other[0].open,false);
 assert.equal(ctx.readinessDisclosureSnapshot(root("one","analysis",other),{id:"one",base:"analysis"},false),null);
 assert.equal(ctx.readinessDisclosureSnapshot(root("one","analysis",other),{id:"two",base:"analysis"},true),null);
});
test("real screen redraw invokes capture and restore and preserves native details",()=>{
 assert.match(source,/const readinessDisclosures=readinessDisclosureSnapshot\(Bt,M,e\)/);
 assert.match(source,/mountClassicMarkup\(gs\[M\.base\]\(\)\),appendEverCraftFooter\(Bt,M\.base\),restoreReadinessDisclosures\(Bt,readinessDisclosures\)/);
 assert.match(source,/if\(!old&&!primaryBanners\[route\]\)\{Bt\.innerHTML=markup;return\}/,"non-cinematic readiness screens still mount ordinary markup");
 assert.match(source,/data-readiness-disclosure="history"><summary>Previous analysis preserved/);
});
