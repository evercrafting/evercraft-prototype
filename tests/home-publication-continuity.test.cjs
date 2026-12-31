// Exact mounted Home static projection reuse, without caching eligibility.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const test=require("node:test");
const app=readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const extract=(from,to)=>{const i=app.indexOf(from),j=app.indexOf(to,i);assert(i>=0&&j>i);return app.slice(i,j)};
const update=extract("function updateHomeCardFeed(){","const commanderBrowse=");
const retain=extract("function retainMountedHomePublication(","function renderMountedAccountLibrary(");
function fixture(){
 const mutations=[],calls=[];
 function region(id){return {id,renderedMarkup:"",contains:()=>false,querySelectorAll:()=>[]}}
 const current={"#home-new-cards":region("fits"),"#home-coming-soon":region("soon")};
 const home={isConnected:true,renderedHomeSource:"same static",querySelector:key=>current[key]};
 const retired={querySelector:()=>{throw Error("retired Home touched")}};
 const mounted={state:"ready",primary:"home",primaryHash:"#/home",guard:()=>true};
 const context={accountShellDocument:mounted,M:{base:"home"},location:{hash:"#/home"},
  Bt:{querySelector:()=>home},document:{activeElement:null,getElementById:()=>{throw Error("global lookup")}},
  gs:{home:()=>"same static"},Xd:()=>"<fit>",homeComingSoon:()=>"<soon>",
  replaceBrowseMarkupPreservingArtwork:(r,markup)=>mutations.push([r.id,markup]),
  Qa(){},refreshHomeReleases:()=>calls.push("feed"),restrictMountedAccountControls:()=>calls.push("controls")};
 runInNewContext(update+"\n"+retain+"\nthis.update=updateHomeCardFeed;this.retain=retainMountedHomePublication;",context);
 return {context,mounted,home,current,retired,mutations,calls};
}
test("same verified background publication retains static Home but recomputes both eligible shelves",()=>{
 const f=fixture();
 assert.equal(f.context.retain(f.mounted,{base:"home"},true),true);
 assert.deepEqual(f.mutations,[["fits","<fit>"],["soon","<soon>"]]);
 f.mutations.length=0;
 assert.equal(f.context.retain(f.mounted,{base:"home"},true),true);
 assert.deepEqual(f.mutations,[],"identical shelf markup is not rewritten");
 f.context.Xd=()=>"";
 assert.equal(f.context.retain(f.mounted,{base:"home"},true),true);
 assert.deepEqual(f.mutations,[["fits",""]],"a verified invalidation removes the recommendation");
 assert.deepEqual(f.calls,["feed","controls","feed","controls","feed","controls"]);
});
test("changed static projection or navigation is never reused",()=>{
 for(const change of [f=>f.context.gs.home=()=>"changed",f=>f.home.renderedHomeSource=undefined,
   f=>f.context.location.hash="#/decks",f=>f.context.M.base="decks",f=>f.home.isConnected=false]){
  const f=fixture();change(f);assert.equal(f.context.retain(f.mounted,{base:"home"},true),false);assert.deepEqual(f.mutations,[]);
 }
 const f=fixture();
 assert.equal(f.context.retain(f.mounted,{base:"home"},false),false);
 assert.equal(f.context.retain(f.mounted,{base:"decks"},true),false);
});
test("retired or switched account cannot reuse Home; direct refresh fences unready or off-route account",()=>{
 for(const change of [f=>f.mounted.state="checking",f=>f.mounted.state="retired",f=>f.mounted.guard=()=>false,
   f=>f.mounted.primary="decks",f=>f.context.M.base="decks",f=>f.home.isConnected=false]){
  const f=fixture();change(f);
  assert.equal(f.context.retain(f.mounted,{base:"home"},true),false);f.context.update();assert.deepEqual(f.mutations,[]);
 }
 const f=fixture();f.context.accountShellDocument={...f.mounted};
 assert.equal(f.context.retain(f.mounted,{base:"home"},true),false);
 // Guest Home still uses its own active DOM, not the connected retired IDs.
 f.context.accountShellDocument=null;f.context.update();
 assert.deepEqual(f.mutations,[["fits","<fit>"],["soon","<soon>"]]);
});
test("production source records markup on mounted Home and takes the scoped reuse path before classic rerender",()=>{
 assert.match(app,/if\(route==="home"\)\{\s*const home=Bt\.querySelector\("main\.home-page"\);\s*if\(home\)home\.renderedHomeSource=markup/);
 assert.match(app,/const primary=mountedAccountPrimaryRoute\(\);\s*if\(retainMountedHomePublication\(mounted,primary,background\)\)return;/);
});
