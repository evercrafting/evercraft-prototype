const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("I.cxallbrowse=function(){"),app.indexOf("I.cxsearchfocus=function"));
test("See all never routes directory card categories into New Releases or changes fits/layout",()=>{
 for(const view of ["released","upcoming","printings"]){
  const prefs={cxView:view,cxFits:true,cxLayout:"list"};
  const page={scrollTop:73,isConnected:true,querySelector:()=>({focus(){}})};
  const I={},Et={lim:12,refresh(delay){assert.equal(delay,0);this.refreshed=true}};
  vm.runInNewContext(source,{I,Et,M:{base:"cards"},h:{prefs},La:{released:"Recently Released",upcoming:"Upcoming Cards",printings:"New Printings"},document:{querySelector:()=>page}});
  I.cxallbrowse();
  assert.equal(Et.directoryAllScope,view);assert.equal(Et.lim,48);assert.equal(Et.refreshed,true);assert.equal(page.scrollTop,73);
  assert.deepEqual(prefs,{cxView:view,cxFits:true,cxLayout:"list"});
 }
 const render=app.slice(app.indexOf("function Jd(){"),app.indexOf("I.cxallbrowse=function(){"));
 assert.match(render,/size>limit&&!allMode/);assert.match(render,/data-a="cxallbrowse"/);assert.doesNotMatch(render,/#\/new\/(?:releases|previews|printings)/);
 assert.match(render,/progressiveBrowseMarkup\("cxmore"\)/);
});

test("a fresh directory category does not inherit automatic advancement from the prior scroll",()=>{
 const source=app.slice(app.indexOf("function bindProgressiveBrowse("),app.indexOf("function bindDirectorySearch("));
 const events=new Map(),mutations=[];
 let intersection,advances=0;
 const tail=()=>({hasAttribute:()=>false,getBoundingClientRect:()=>({top:100})});
 let current=tail();
 const root={isConnected:true,toggleAttribute(){},querySelector:()=>current,addEventListener(){}};
 const scroll={scrollTop:0,getBoundingClientRect:()=>({bottom:844}),
  addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:(name,fn)=>{if(events.get(name)===fn)events.delete(name)}};
 class IntersectionObserver{constructor(fn){intersection=fn}observe(){}unobserve(){}disconnect(){}}
 class MutationObserver{constructor(fn){mutations.push(fn)}observe(){}disconnect(){}}
 const bind=vm.runInNewContext(source+"\nbindProgressiveBrowse",{IntersectionObserver,MutationObserver,navigator:{connection:{}},AbortController,Bt:null,document:{body:{}}});
 const dispose=bind(root,scroll,()=>advances++);
 intersection([{target:current,isIntersecting:true}]);assert.equal(advances,0);
 scroll.scrollTop=100;events.get("scroll")();assert.equal(advances,1);
 scroll.scrollTop=0;dispose.resetAtTop();
 current=tail();mutations[0]();
 intersection([{target:current,isIntersecting:true}]);assert.equal(advances,1);
 scroll.scrollTop=100;events.get("scroll")();assert.equal(advances,2);
 dispose();
});
