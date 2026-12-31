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

test("browse refresh owns the decoded DOM node only for the current exact printing, even after speculative cache eviction",()=>{
 const source="/exact-card.jpg",other="/other-card.jpg";
 function tile(name,list=false){const placeholder={hidden:false};return {dataset:{synergyName:name},closest:q=>list&&q===".directory-list"?{}:null,querySelector:()=>placeholder,placeholder}}
 function img({id,src=source,owner=null,hidden=false,complete=true}={}){
  const attrs=new Map(src?[["src",src]]:[]),writes=[];
  const el={dataset:id?{releaseSid:id,releaseKey:id}:{},complete,naturalWidth:complete?488:0,hidden,classList:{contains:c=>!!owner&&c==="synergy-row-art"},
   getAttribute:k=>attrs.get(k)||null,setAttribute:(k,v)=>{writes.push(k);attrs.set(k,v)},closest:()=>owner,
   get attributes(){return [...attrs].map(([name,value])=>({name,value}))},replaceWith(node){el.replaced=node},writes};
  return el;
 }
 const oldExact=img({id:"printing-a"}),same=img({id:"printing-a"}),different=img({id:"printing-b"});
 const oldOwner=tile("Same card"),newOwner=tile("Same card"),wrongOwner=tile("Changed printing");
 const oldSynergy=img({owner:oldOwner}),coldSame=img({owner:newOwner,src:"",hidden:true});
 const oldWrong=img({owner:wrongOwner}),coldWrong=img({owner:tile("Changed printing"),src:"",hidden:true});
 const originals=[oldExact,oldSynergy,oldWrong],fresh=[same,different,coldSame,coldWrong];
 let committed=false;
 const template={content:{querySelectorAll:()=>fresh},set innerHTML(v){assert.equal(v,"new results")}};
 const root={querySelector:()=>oldExact,querySelectorAll:()=>originals,replaceChildren(content){assert.equal(content,template.content);committed=true}};
 const s={document:{createElement:()=>template},synergyCard:name=>({name}),synergyArtSources:card=>card.name==="Same card"?[source]:[other],synergyThumbnailSources:()=>[]};
 runInNewContext(take("function replaceBrowseMarkupPreservingArtwork(","function directoryPrintingArtwork(")+"\nthis.replace=replaceBrowseMarkupPreservingArtwork;",s);
 s.replace(root,"new results");assert(committed);
 assert.equal(same.replaced,oldExact);assert(!different.replaced,"different printing cannot borrow a decoded node");
 assert.equal(coldSame.replaced,oldSynergy);assert.equal(newOwner.placeholder.hidden,true);assert(!coldWrong.replaced);
 assert(!oldExact.writes.includes("src")&&!oldSynergy.writes.includes("src"),"retained decoded node never restarts its image request");
});


test("the document and installed worker identify the same release shell",()=>{
 const html=readFileSync("index.html","utf8"),worker=readFileSync("sw.js","utf8");
 const documentVersion=html.match(/<meta name="evercraft-shell-version" content="([^"]+)">/)?.[1];
 const workerVersion=worker.match(/^var V='([^']+)';$/m)?.[1];
 assert(documentVersion&&workerVersion,"both shell version declarations must exist");
 assert.equal(documentVersion,workerVersion,"do not let a new worker identify a different shell than its cached document");
 const token=html.match(/app\.js\?v=5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?/)?.[0];
 assert(token&&worker.includes("'"+token+"'"),"worker manifest and document reference the same exact app");
});
