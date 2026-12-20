const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");

function fixture(){
 const start=source.indexOf("var wt={");
 const end=source.indexOf("function gc(){",start);
 assert(start>=0&&end>start);
 const field={value:"",isConnected:true};
 let rendered=0;
 const context=vm.createContext({window:{},deckLibraryBatchSize:24,
  document:{getElementById:id=>id==="dq"?field:id==="dlist"?{}:null},
  renderDeckLibraryResults:()=>rendered++});
 vm.runInContext(source.slice(start,end),context);
 return {field,context,rendered:()=>rendered,run:code=>vm.runInContext(code,context)};
}
test("Library context is not cleared merely because the shared route changes",()=>{
 const start=source.indexOf("function Gn(hashEvent=false)");
 const end=source.indexOf("function Pu(",start);
 assert(start>=0&&end>start);
 const router=source.slice(start,end);
 assert.doesNotMatch(router,/\bwt\.(?:q|limit)\s*=/);
 assert.match(source,/function bc\(\)\{\s*syncDeckLibraryIdentity\(\)/);
});
test("same account generation retains query, sort and loaded window",()=>{
 const f=fixture();
 f.run('syncDeckLibraryIdentity(1);wt.q="fixture";wt.limit=48;wt.sort="name";syncDeckLibraryIdentity(1)');
 assert.equal(f.run("wt.q"),"fixture");assert.equal(f.run("wt.limit"),48);assert.equal(f.run("wt.sort"),"name");
 assert.equal(f.rendered(),0);
});
test("identity change clears retained private query and window, including mounted input",()=>{
 const f=fixture();
 f.run('syncDeckLibraryIdentity(1);wt.q="fixture";wt.limit=72');
 f.field.value="fixture";
 f.run("syncDeckLibraryIdentity(2)");
 assert.equal(f.run("wt.q"),"");assert.equal(f.run("wt.limit"),24);assert.equal(f.field.value,"");assert.equal(f.rendered(),1);
 assert.match(source,/evercraft:account-changed[^\n]*\n\s*syncDeckLibraryIdentity\(/);
});
