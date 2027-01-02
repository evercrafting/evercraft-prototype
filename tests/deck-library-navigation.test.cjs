const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");

function fixture(){
 const start=source.indexOf("var wt={");
 const end=source.indexOf("function gc(){",start);
 assert(start>=0&&end>start);
 const clear={hidden:false};
 const field={value:"",isConnected:true,closest:selector=>{assert.equal(selector,".library-search");return {querySelector:selector=>{assert.equal(selector,'[data-ec-search-clear="library"]');return clear}}}};
 let rendered=0;
 const context=vm.createContext({window:{},deckLibraryBatchSize:24,
  document:{getElementById:id=>id==="dq"?field:id==="dlist"?{}:null},
  renderDeckLibraryResults:()=>rendered++});
 const helperStart=source.indexOf("function syncSearchClearButton("),helperEnd=source.indexOf("function commitSearchClear(",helperStart);
 assert(helperStart>=0&&helperEnd>helperStart);
 vm.runInContext(source.slice(helperStart,helperEnd)+source.slice(start,end),context);
 return {field,clear,context,rendered:()=>rendered,run:code=>vm.runInContext(code,context)};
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
 assert.equal(f.run("wt.q"),"");assert.equal(f.run("wt.limit"),24);assert.equal(f.field.value,"");assert.equal(f.rendered(),1);assert.equal(f.clear.hidden,true,"private query clearance also hides its control");
 assert.match(source,/evercraft:account-changed[^\n]*\n\s*if\(accountShellDocument\)\{renderMountedAccountLibrary\(\);return;\}\s*syncDeckLibraryIdentity\(/);
 // Mounted private account documents have a separate lifecycle; no retained
 // search or render from the guest/device library may cross seal/withdraw.
 {
   const clear=source.slice(source.indexOf("function clearMountedAccountState()"),source.indexOf("function mountedAccountRoute()"));
   assert.match(clear,/wt\.q="";wt\.limit=deckLibraryBatchSize;/);
   assert.match(clear,/Bt\.replaceChildren\(\)/);
   assert.match(source,/seal\(\)\{\s*if\(accountShellDocument\)[\s\S]*?clearMountedAccountState\(\);/);
   const withdraw=source.slice(source.lastIndexOf("withdraw(){"),source.lastIndexOf("withdraw(){")+1400);
   assert.match(withdraw,/state="retired"/);
   assert.match(withdraw,/clearMountedAccountState\(\);renderMountedAccountLibrary\(\);/);
 }
});

test("a Library arrival guard corrects delayed native replay but yields to the next input",()=>{
 const from=source.indexOf("function guardLibraryRouteReturn(");
 const to=source.indexOf("function restoreRouteOffset(",from);
 assert(from>=0&&to>from);
 const screen=new EventTarget(),doc=new EventTarget(),loc={hash:"#/decks"},M={base:"decks"};
 Object.assign(screen,{isConnected:true,scrollTop:2200,scrollHeight:10000,clientHeight:844,
  scrollTo:({top})=>screen.scrollTop=top});
 doc.querySelector=()=>null;
 const root={isConnected:true,querySelector:selector=>{assert.equal(selector,":scope > main.decks-screen");return screen}};
 screen.parentElement=root;
 let deadline,frame;
 const ctx=vm.createContext({AbortController,document:doc,location:loc,M,routeVisit:{key:1},
  MutationObserver:class{observe(target,options){assert.equal(target,root);assert.equal(options.childList,true)}disconnect(){}},
  setTimeout:fn=>(deadline=fn,1),clearTimeout:()=>{},requestAnimationFrame:fn=>(frame=fn,1)});
 vm.runInContext(source.slice(from,to),ctx);
 ctx.guardLibraryRouteReturn(screen,2200,loc.hash);frame();
 screen.scrollTop=1588;screen.dispatchEvent(new Event("scroll"));assert.equal(screen.scrollTop,2200);
 doc.dispatchEvent(new Event("pointerdown"));screen.scrollTop=1600;screen.dispatchEvent(new Event("scroll"));frame();
 assert.equal(screen.scrollTop,1600,"actual user interaction ends the return guard");
 deadline();
});
