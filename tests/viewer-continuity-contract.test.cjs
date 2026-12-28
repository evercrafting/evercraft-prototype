const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
function take(first,last){const start=app.indexOf(first),end=app.indexOf(last,start);assert(start>=0&&end>start);return app.slice(start,end)}
test("fullscreen and ordinary carousel share a boundary rule, including both wrap directions and finite lists",()=>{
 const s={L:{i:11,list:Array(12).fill("card"),ctx:null}};
 runInNewContext(take("function cardSequenceIndex(","function $i(")+take("function enlargedNeighborIndex(","function commitEnlargedStep(")+"\nthis.index=viewerIndex;this.neighbor=enlargedNeighborIndex;",s);
 const view={i:11,list:s.L.list,circular:true};
 assert.equal(s.index(1),0);assert.equal(s.neighbor(view,1),0);assert.equal(s.neighbor(view,2),1);
 s.L.i=view.i=0;assert.equal(s.index(-1),11);assert.equal(s.neighbor(view,-1),11);assert.equal(s.neighbor(view,-2),10);
 s.L.ctx={synergy:["card"]};view.circular=false;assert.equal(s.index(-1),-1);assert.equal(s.neighbor(view,-1),-1);
 s.L.i=view.i=11;assert.equal(s.index(1),-1);assert.equal(s.neighbor(view,1),-1);
 assert.equal(s.neighbor({i:0,list:["one"],circular:true},1),-1);
 assert.equal(s.neighbor({i:0,list:[],circular:true},1),-1);
 for(const integration of ["enlargedNeighborIndex(view,offset)","enlargedNeighborIndex(view,direction)","enlargedNeighborIndex(t,dx<0?1:-1)","enlargedNeighborIndex(t,d.key==="])assert(app.includes(integration),integration);
});
test("exact Oracle metadata is present on the first detail paint, not inserted after it",()=>{
 const oracle={oracle_id:"exact-oracle",type_line:"Legendary Creature — Human Warrior",mana_cost:"{2}{R}{G}"};
 const s={EvercraftRecommendationCatalog:[oracle,{...oracle,oracle_id:"other",type_line:"Wrong face"}],nt:x=>x,$:()=>null,ee:()=>null,Cn:()=>null,o:String,un:x=>x};
 runInNewContext(take("let detailOracleCatalog,","function provisionalDiscoveryPrinting(")+"\nthis.identity=detailOracleIdentity;this.markup=detailTypeLineMarkup;this.sync=syncDetailTypeLine;",s);
 assert.match(s.markup({oid:"exact-oracle",n:"Alternate printed name"}),/Legendary Creature — Human Warrior.*\{2\}\{R\}\{G\}/);
 assert.equal(s.markup({oid:"missing",n:"Unknown"}),"");
 let inserted=0;s.q={c:{oid:"missing",n:"Unknown"},freezeDetailIdentity:true};
 const panel={closest:()=>null,querySelector:selector=>selector.includes(".tl2")?null:{insertAdjacentHTML(){inserted++}}};
 s.document={querySelector:()=>panel};
 s.sync({type_line:"Artifact",mana_cost:"{3}"});assert.equal(inserted,0,"a network completion cannot add text after the shared detail is visible");
 s.q.freezeDetailIdentity=false;s.sync({type_line:"Artifact",mana_cost:"{3}"});assert.equal(inserted,1,"explicit scanning workflow remains capable of resolving type");
});
test("ETB shortening is display-only, retaining the original role key",()=>{
 const s={synergyPageRows:()=>[],synergyRoles:()=>[["Enter-the-battlefield abilities",23]],o:String};
 runInNewContext(take("function synergyRoleLabel(","function syncSynergyRoleFilter(")+"\nthis.options=synergyRoleOptions;",s);
 const result=s.options({role:"Enter-the-battlefield abilities"});
 assert.match(result,/value="Enter-the-battlefield abilities" selected>ETB abilities · 23/);
});
