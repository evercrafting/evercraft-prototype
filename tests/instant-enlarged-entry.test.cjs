const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),{test}=require("node:test");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("function sameEnlargedSource("),app.indexOf("function openDecodedCard("));
const id="11112222-3333-4444-8555-000000000009",other="11112222-3333-4444-8555-000000000010";
const art=(id,tier="normal",face="front")=>"https://cards.scryfall.io/"+tier+"/"+face+"/1/1/"+id+".jpg";
const card={s:"fixture",sid:id};
const selected={card,printing:{id,finish:"foil"},printingPreview:[art(id,"large"),art(id)],directoryDetail:true};
function fixture(){
 const events=[],loads=[],readyArtwork=new Map(),context={
   URL,document:{baseURI:"https://qa.example/"},M:{base:"cards"},L:{},navigator:{},W:null,pendingCardOpen:null,readyArtwork,
   exactArtworkPrinting:v=>/^[a-f0-9-]{36}$/i.test(v||""),
   enlargedSelection:()=>selected,selectedEnlargedArtwork:()=>selected.printingPreview[0],
   openDecodedCard:(e,source,image,selection)=>{events.push({source,image,selection});context.W={img:image,c:card,i:0,lo:source,front:source,back:false,phase:"entering",s:1}},
   bn:source=>{loads.push(source);return new Promise(()=>{})},A(){},Gd(){},Zn(){},
 };
 const f=vm.runInNewContext(source+";({Sa,visibleEnlargedSource,settleEnlargedResolution})",context);
 const image=(url,width=488)=>({isConnected:true,complete:true,naturalWidth:width,naturalHeight:680,currentSrc:url,hidden:false,getAttribute:k=>k==="src"?url:null});
 return {context,events,loads,readyArtwork,f,image};
}
test("a single tap commits the already-decoded exact normal image synchronously, even if the preferred image never resolves",()=>{
 const x=fixture(),normal=x.image(art(id));
 x.f.Sa(normal);
 assert.equal(x.events.length,1);
 assert.equal(x.events[0].image,normal);
 assert.equal(x.events[0].source,art(id));
 assert.deepEqual(x.loads,[art(id,"large")]);
 assert.equal(x.context.W.lo,art(id));
});
test("never substitute a stale alternate, wrong face or unready image",()=>{
 const x=fixture();
 assert.equal(x.f.visibleEnlargedSource(x.image(art(other)),selected,art(id,"large")),null);
 assert.equal(x.f.visibleEnlargedSource(x.image(art(id,"normal","back")),selected,art(id,"large")),null);
 assert.equal(x.f.visibleEnlargedSource({...x.image(art(id)),complete:false},selected,art(id,"large")),null);
 const back={...selected,back:true,printingPreview:[art(id,"large","back"),art(id,"normal","back")]};
 assert.equal(x.f.visibleEnlargedSource(x.image(art(id)),back,art(id,"large","back")),null);
 assert.equal(x.f.visibleEnlargedSource(x.image(art(id,"normal","back")),back,art(id,"large","back")),art(id,"normal","back"));
});
test("resolution promotion uses a decoded replacement, preserves geometry, and rejects an outdated interaction",()=>{
 const x=fixture();
 const old=x.image(art(id));old.style={cssText:"left:10px;width:370px"};old.alt="Fixture";
 const next={...x.image(art(id,"large"),672),isConnected:false,naturalHeight:936,style:{},removeAttribute(){}};
 let replaced=0;old.replaceWith=img=>{assert.equal(img,next);replaced++};
 const view={img:old,c:card,i:0,back:false,lo:art(id),front:art(id),phase:"entering",s:1,
  resolutionRequest:{image:old,card,index:0,back:false,source:art(id,"large"),bitmap:next}};
 x.context.W=view;
 x.f.settleEnlargedResolution(view);assert.equal(replaced,0);
 view.phase="open";view.dragging=true;x.f.settleEnlargedResolution(view);assert.equal(replaced,0);
 view.dragging=false;view.i=1;x.f.settleEnlargedResolution(view);assert.equal(replaced,0);
 view.i=0;x.f.settleEnlargedResolution(view);assert.equal(replaced,1);
 assert.equal(view.img,next);assert.equal(view.lo,art(id,"large"));assert.equal(next.style.cssText,old.style.cssText);
});
