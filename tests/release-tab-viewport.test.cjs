const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");

// Exercise the production visit state machine, not a separately implemented
// scroll model. The browser companion measures the actual painted geometry.
function fixture(){
  const start=source.indexOf('const routeVisitKey="ecRouteVisit"');
  const end=source.indexOf("function dismissRouteOverlay()",start);
  assert(start>=0&&end>start);
  const location={hash:"#/new/previews",href:"https://example.test/#/new/previews"};
  const parse=()=>{const [path,query]=location.hash.slice(2).split("?");const [base,id]=path.split("/");return {base,id:id||null,q:Object.fromEntries(new URLSearchParams(query)),card:null};};
  const M=parse();
  let top=0,last;
  const history={state:null,replaceState(state,unused,hash){
    this.state=state;
    if(hash){location.hash=hash;location.href="https://example.test/"+hash;}
  }};
  let context;
  const dispatch=()=>{const route=parse();last=context.beginRouteVisit(route,true);Object.assign(M,route);};
  context=vm.createContext({location,history,M,et:{deck:true,list:true},fo:{previews:1,precons:1,sl:1},
    magicSearch:"",magicSearchTab:null,magicFeedWindow:{key:"",size:18},lastMagicRoute:"",
    re:()=>top,window:{dispatchEvent:dispatch},HashChangeEvent:class {}});
  vm.runInContext(source.slice(start,end),context);
  context.beginRouteVisit(M,false);
  const go=(hash,offset,kind="release-category")=>{
    top=offset;last=null;context.openRouteView(hash,kind);return last?.top;
  };
  return {go,context,history,location,setTop:n=>{top=n},navigate(hash){
    history.replaceState({}, "", hash);dispatch();return last?.top;
  },back(hash,state){history.replaceState(state,"",hash);dispatch();return last?.top;}};
}
test("New Releases categories keep the current shared header offset, not their own old offset",()=>{
  const f=fixture();
  assert.equal(f.go("#/new/sl",0),0);
  assert.equal(f.go("#/new/previews",150),150);
  assert.equal(f.go("#/new/sl",0),0,"must not replay the prior 150px Secret Lair scroll");
  assert.equal(f.go("#/new/precons",110),110,"first-time category selection preserves current scroll");
  assert.equal(f.go("#/new/previews",40),40);
  assert.equal(f.go("#/new/sl",40),40);
  assert.equal(f.go("#/new/previews",0),0);
});
test("a genuine release detail and Back keep independent route restoration",()=>{
  const f=fixture();
  const prior=f.history.state;
  f.context.magicSearch="Sample query";
  f.setTop(227);
  assert.equal(f.navigate("#/new/precons?release=sample"),0,"detail is a new destination");
  f.context.magicSearch="";
  f.setTop(83);
  assert.equal(f.back("#/new/previews",prior),227);
  assert.equal(f.context.magicSearch,"Sample query","Back restores the source query");
});
test("ordinary workspace view selection still uses its own stored position",()=>{
  const f=fixture();
  f.navigate("#/deck/gisa");
  assert.equal(f.go("#/list/gisa",0,"view"),0);
  assert.equal(f.go("#/deck/gisa",210,"view"),0);
  assert.equal(f.go("#/list/gisa",12,"view"),210);
});
