const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const src=readFileSync("sw.js","utf8");
const A="ec5.0.release-test-old", B="ec5.0.release-test-next";
const first={id:"fixture-primary",type:"window",url:"https://example.test/evercraft/#/home"};
const second={id:"fixture-secondary",type:"window",url:"https://example.test/evercraft/#/decks"};
function setup({windows=[first],present=true,installed=true,oldPresent=true,fullyCached=true,ready=true,busyAfterConfirm=false}={}){
 const begin=src.indexOf("const shellHandoffKey="),end=src.indexOf('self.addEventListener("message"',begin);
 assert(begin>=0&&end>begin);
 let visits=0,stored=null,activated=false,log=[];
 const oldCache={async match(){return oldPresent?new Response("verified older shell"):undefined}};
 const scope="https://example.test/evercraft/";
 const cache={
  async match(key){if(key.endsWith("__evercraft-shell-handoff"))return stored;
    return fullyCached||key==="index.html"?new Response("verified shell"):undefined},
  async put(key,row){assert.equal(key,scope+"__evercraft-shell-handoff");stored=row;log.push("handoff")}
 };
 const ctx=runInNewContext(src.slice(begin,end)+";({prepareShellActivation,shellHandoffVersion})",{
  caches:{has:async()=>present,open:async v=>v===A?oldCache:cache}, V:B, SHELL:["index.html","app.js?v=new"],
  self:{registration:{scope,waiting:{state:installed?"installed":"installing"}},clients:{matchAll:async()=>{
    visits++;return busyAfterConfirm&&visits>1?[first,second]:windows;
  }},skipWaiting:async()=>{assert(stored);log.push("activate");activated=true}},
  controlledReleaseName:value=>typeof value==="string"&&
    /^ec5\.0\.release-[a-z0-9.-]+$/i.test(value),
  fromAppWindow:c=>c.type==="window"&&new URL(c.url).pathname.startsWith("/evercraft/"), URL, Response, setTimeout,clearTimeout,
 });
 const port={postMessage(message){log.push(message.type);if(message.type==="shell-update-confirm")this.onmessage({data:{type:"shell-update-decision",ready}})},close(){}};
 return {ctx,port,log,active:()=>activated};
}
const tryStep=async(config,over={})=>{
 const state=setup(config);
 await state.ctx.prepareShellActivation(first,state.port,{from:A,to:B,...over});
 return state;
};
test("only the sole ready in-scope client hands off the complete exact waiting release",async()=>{
 const s=await tryStep();
 assert.equal(s.active(),true);
 assert.deepEqual(s.log,["shell-update-confirm","handoff","activate","shell-update-finished"]);
 assert.equal(await s.ctx.shellHandoffVersion(first.id),A);
 assert.equal(await s.ctx.shellHandoffVersion(second.id),B);
});
test("does not skip waiting if another app tab exists or appears, the page vetoes, or the cache is partial",async()=>{
 for(const options of [
  {windows:[first,second]},{busyAfterConfirm:true},{ready:false},{fullyCached:false},{present:false},{oldPresent:false},{installed:false},
 ])assert.equal((await tryStep(options)).active(),false,JSON.stringify(options));
});
test("mismatched release evidence never prepares an activation",async()=>{
 for(const over of [{to:"ec5.0.release-other"},{from:B},{from:"not-a-release"}])
   assert.equal((await tryStep({},over)).active(),false);
});
