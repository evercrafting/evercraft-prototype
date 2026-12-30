const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),{test}=require("node:test");
const app=fs.readFileSync("app.js","utf8");
const id="11112222-3333-4444-8555-000000000009",other="11112222-3333-4444-8555-000000000010";
const art=(tier,face="front",card=id)=>"https://cards.scryfall.io/"+tier+"/"+face+"/1/1/"+card+(tier==="png"?".png":".jpg")+"?123";
async function run({fail=[],face="front",source,undersized=false}={}){
 const loads=[],settled=[];
 const sizes={normal:[488,680],large:[672,936],png:[745,1040]};
 const view={img:{naturalWidth:488,naturalHeight:680,isConnected:true},c:{sid:id},printing:{id},i:0,back:face==="back",lo:art("normal",face)};
 const ctx={URL,W:view,document:{baseURI:"https://evercraft.example/"},exactArtworkPrinting:v=>/^[a-f0-9-]{36}$/i.test(v||""),
  bn:async url=>{
   loads.push(url);
   const tier=new URL(url).pathname.split("/")[1];
   if(fail.includes(tier))throw Error("Artwork failed to load");
   const [naturalWidth,naturalHeight]=undersized&&tier==="png"?[146,204]:sizes[tier];
   return {naturalWidth,naturalHeight,isConnected:false};
  },
  settleEnlargedResolution:v=>settled.push(v.resolutionRequest.source)};
 vm.runInNewContext(app.slice(app.indexOf("function sameEnlargedSource("),app.indexOf("function visibleEnlargedSource("))+
  app.slice(app.indexOf("function enlargedQualitySources("),app.indexOf("function settleEnlargedNativePreview("))+
  app.slice(app.indexOf("function queueEnlargedResolution("),app.indexOf("function warmCurrentDetailResolution(")),ctx);
 return {ctx,view,loads,settled,start:async()=>{ctx.queueEnlargedResolution(view,source||art("png",face));await new Promise(r=>setImmediate(r));}};
}
for(const face of ["front","back"]){
 test("preferred PNG remains the only full-size request on the "+face,async()=>{
  const x=await run({face});await x.start();
  assert.deepEqual(x.loads,[art("png",face)]);assert.deepEqual(x.settled,[art("png",face)]);
 });
 test("failed or undersized PNG falls back to the exact large "+face,async()=>{
  for(const options of [{face,fail:["png"]},{face,undersized:true}]){
   const x=await run(options);await x.start();
   assert.deepEqual(x.loads,[art("png",face),art("large",face)]);
   assert.deepEqual(x.settled,[art("large",face)]);
  }
 });
}
test("fallback never loads another printing or face",async()=>{
 for(const source of [art("png","front",other),art("png","back")]){
  const x=await run({source,fail:["png"]});await x.start();
  assert.deepEqual(x.loads,[]);assert.deepEqual(x.settled,[]);
 }
});
test("unavailable fallbacks retain the current exact card",async()=>{
 const x=await run({fail:["png","large"]});await x.start();
 assert.deepEqual(x.loads,[art("png"),art("large")]);assert.deepEqual(x.settled,[]);
 assert.equal(x.view.lo,art("normal"));
});
