const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
const start=app.indexOf("let synergyViewerSequence=0;"),end=app.indexOf('window.addEventListener("popstate"',start);
assert(start>=0&&end>start);
test("provisional and account discovery use the same read-only carousel with a stable exact result snapshot",()=>{
 const calls=[],L={},cards=[{s:"first",n:"First"},{s:"second",n:"Second"}];
 const rows=cards.map(c=>({name:c.n,card:c,reason:"Token payoff",evidence:[]}));
 const button={isConnected:true,closest:()=>({querySelectorAll:()=>[]})};
 const s={L,retiringViewer:null,M:{base:"synergy"},b:{scroll:{}},document:{querySelector:()=>null},re:()=>125,
  history:{state:{visit:"deck"},pushState(state,url){calls.push(["history",state,url]);}},
  accountShellDocument:{},restrictMountedAccountControls:()=>calls.push(["guard"]),captureSynergySharedOrigin:tile=>assert.equal(tile,button),
  displayedCardArt:()=>null,synergyOracleCard:card=>card,nt:name=>name.toLowerCase(),
  Ji:(base,card)=>calls.push(["viewer",base,card])};
 runInNewContext(app.slice(start,end)+"\nthis.open=openSynergySnapshotViewer;",s);
 s.open(rows,cards[1],button,"potential");
 assert.deepEqual(Array.from(L.ctx.synergySnapshot,c=>c.s),["first","second"]);
 assert.equal(L.ctx.synergyProvisional,true);assert.equal(L.ctx.synergyBounded,true);
 assert.equal(L.ctx.synergyRows.get("second").reason,"Token payoff");
 assert.equal(L.ctx.synergyTrigger,button);
 assert.equal(s.b.scroll.synergy,125);
 assert.deepEqual(calls.slice(-2),[["viewer","synergy","second"],["guard"]]);
 rows.splice(0,1);assert.equal(L.ctx.synergySnapshot.length,2,"catalog publication cannot change the mounted list");
 s.open(rows,cards[1],button,"verified");assert.equal(L.ctx.synergyProvisional,false);
 s.open(rows,cards[1],button,"fallback");assert.equal(L.ctx.synergyBounded,false);
 assert.match(app,/if\(node\.closest\?\.\("\.viewer\[data-synergy-standalone\]"\)&&node\.matches\?\.\("\[data-a=close\],\[data-a=prev\],\[data-a=next\],\[data-a=flip\]"\)\)return true/);
 assert.match(app,/if\(!L\.ctx\?\.synergyStandalone\)history\.replaceState/);
});
