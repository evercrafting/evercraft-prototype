const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("const directorySetIndexKey="),app.indexOf("function setIconMarkup("));
const id=i=>"aaaaaaaa-1111-4111-8111-"+String(i).padStart(12,"0");
const row=(code,name,parent="",date="2025-06-13")=>({code,name,parent_set_code:parent,card_count:28,released_at:date,set_type:"expansion",icon_svg_uri:"https://svgs.scryfall.io/sets/"+code+".svg"});
const input=[row("fin","Final Fantasy"),row("fic","Final Fantasy Commander","fin"),row("fca","Through the Ages","fin"),row("lea","Limited Edition Alpha","","1993-08-05"),row("orphan","Orphan","missing"),row("cyca","Cycle A","cycb"),row("cycb","Cycle B","cyca")];
function build(){
 let now=1000000000,fetches=0,fail=false;const cache=new Map();
 const ctx={URL,URLSearchParams,Date:{now:()=>now},localStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)},
  directoryMetadataText:x=>typeof x==="string"?x.trim():"",
  exactArtworkPrinting:s=>typeof s==="string"&&/^[a-f0-9-]{36}$/.test(s),
  Wt:r=>({sid:r.id,oid:r.oracle_id,n:r.name}),
  Ee:async()=>{fetches++;if(fail)throw Error("offline");return {object:"list",data:input,has_more:false}}
 };
 vm.createContext(ctx);vm.runInContext(source+'\nObject.assign(globalThis,{normalizeDirectorySetIndex,directorySetRows,directorySetIndexView,fetchDirectorySetIndex,cachedDirectorySetIndex,directorySetSearchURL,directorySetMergePrintings,directorySetCardRows});',ctx);
 return {...ctx,fetches:()=>fetches,advance:ms=>now+=ms,fail:()=>fail=true};
}
const plain=x=>JSON.parse(JSON.stringify(x));
test("complete index groups related sets, retains orphans/cycles, and searches parent families",()=>{
 const x=build(),rows=x.normalizeDirectorySetIndex(input);
 const all=plain(x.directorySetRows(rows));
 assert.equal(all.length,input.length);
 assert.equal(new Set(all.map(r=>r.row.code)).size,input.length);
 assert.deepEqual(plain(x.directorySetRows(rows,"Final Fantasy")).map(({row,depth})=>[row.code,depth]),[["fin",0],["fic",1],["fca",1]]);
 assert.deepEqual(plain(x.directorySetRows(rows,"Alpha")).map(r=>r.row.code),["lea"]);
 assert.throws(()=>x.normalizeDirectorySetIndex([...input,input[0]]),/Invalid set identity/);
});
test("index refreshes after 30 minutes and preserves verified snapshot on provider failure",async()=>{
 const x=build();await x.fetchDirectorySetIndex();assert.equal(x.fetches(),1);
 await x.fetchDirectorySetIndex();assert.equal(x.fetches(),1);
 x.advance(30*60*1000+1);await x.fetchDirectorySetIndex();assert.equal(x.fetches(),2);
 x.advance(30*60*1000+1);x.fail();await assert.rejects(x.fetchDirectorySetIndex(),/offline/);
 assert.equal(x.cachedDirectorySetIndex().rows.length,input.length);
});
test("exact set query keeps all English printings, language-exclusive art, variations and extras without multilingual duplicates",()=>{
 const x=build(),u=new URL(x.directorySetSearchURL("FCA","Tifa","price-desc",2,"EUR"));
 assert.equal(u.origin+u.pathname,"https://api.scryfall.com/cards/search");
 assert.equal(u.searchParams.get("q"),'set:fca name:"Tifa"');
 for(const k of ["include_extras","include_variations"])assert.equal(u.searchParams.get(k),"true");
 assert.equal(u.searchParams.get("include_multilingual"),null);
 assert.equal(u.searchParams.get("unique"),"prints");assert.equal(u.searchParams.get("page"),"2");
 assert.equal(u.searchParams.get("order"),"eur");assert.equal(u.searchParams.get("dir"),"desc");
 assert.equal(new URL(x.directorySetSearchURL("fca","","number",1)).searchParams.get("order"),"set");
 assert.throws(()=>x.directorySetSearchURL("fin OR game:arena","","name",1),/Invalid set code/);
});
test("distinct printing UUIDs of the same Oracle card remain, overlapping page rows dedupe only by UUID",()=>{
 const x=build(),r=[{id:id(1),name:"Tifa",oracle_id:id(9),set:"fin"},{id:id(2),name:"Tifa",oracle_id:id(9),set:"fin",digital:true}];
 const cards=x.directorySetCardRows({object:"list",data:r},"fin");
 assert.equal(cards[1].digital,true);
 assert.deepEqual(plain(x.directorySetMergePrintings(cards,[cards[0]])).map(c=>c.sid),[id(1),id(2)]);
 assert.throws(()=>x.directorySetCardRows({object:"list",data:[{...r[0],set:"fic"}]},"fin"),/identity mismatch/);
 assert.deepEqual(plain(x.directorySetCardRows({status:404,data:[]},"fin")),[]);
});

test("set index collapses related families without losing identity and restores matching children on search",()=>{
 const x=build(),rows=x.normalizeDirectorySetIndex(input),today="2026-12-30";
 const initial=plain(x.directorySetIndexView(rows,{today}));
 assert.equal(initial.total,7);
 assert.equal(initial.visible.find(r=>r.row.code==="fin").related,2);
 assert.equal(initial.visible.some(r=>r.row.code==="fic"),false);
 const open=plain(x.directorySetIndexView(rows,{today,expanded:["fin","cyca","cycb"]}));
 assert.equal(open.visible.length,7);
 assert.equal(new Set(open.visible.map(r=>r.row.code)).size,7);
 const search=plain(x.directorySetIndexView(rows,{today,query:"Final Fantasy"}));
 assert.deepEqual(search.visible.map(r=>r.row.code),["fin","fic","fca"]);
 assert.equal(search.total,3);
});
test("set index date sections, oldest, A–Z and count sorting, type/year filters use exact set records",()=>{
 const x=build(),today="2026-12-30",rows=x.normalizeDirectorySetIndex([
  {...row("new","Zeta","","2027-04-09"),card_count:14},
  {...row("newc","Commander","new","2027-04-09"),set_type:"commander"},
  {...row("mid","Beta","","2025-03-01"),card_count:100},
  {...row("old","Alpha","","1993-08-05"),card_count:20},
  {...row("pend","Pending","",""),card_count:2}]);
 const view=(opts={})=>plain(x.directorySetIndexView(rows,{today,...opts}));
 assert.deepEqual(view().visible.map(r=>[r.row.code,r.group]),[["new","Upcoming"],["mid","2025"],["old","1993"],["pend","Date pending"]]);
 assert.deepEqual(view({sort:"oldest"}).visible.map(r=>r.row.code),["old","mid","new","pend"]);
 assert.deepEqual(view({sort:"name"}).visible.map(r=>r.row.code),["old","mid","pend","new"]);
 assert.deepEqual(view({sort:"count"}).visible.map(r=>r.row.code),["mid","old","new","pend"]);
 assert.deepEqual(view({type:"commander"}).visible.map(r=>r.row.code),["newc"]);
 assert.deepEqual(view({year:"upcoming"}).visible.map(r=>r.row.code),["newc","new"]);
 assert.equal(view({year:"1993",type:"commander"}).total,0);
 assert.deepEqual(view({year:"pending"}).visible.map(r=>r.row.code),["pend"]);
});
