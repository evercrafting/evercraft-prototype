const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),{test}=require("node:test");
const app=fs.readFileSync("app.js","utf8");
const id="11112222-3333-4444-8555-000000000009",other="11112222-3333-4444-8555-000000000010";
const art=(id,tier="normal",face="front")=>"https://cards.scryfall.io/"+tier+"/"+face+"/1/1/"+id+"."+(tier==="png"?"png":"jpg");
const card={s:"assembly-specialist",sid:id},selection={card,printing:{id,finish:"nonfoil"},printingPreview:[art(id,"large"),art(id)],directoryDetail:true};
function fixture(){
  const loads=[],events=[],notices=[],readyArtwork=new Map();
  const tiny={naturalWidth:146,naturalHeight:204},large={naturalWidth:745,naturalHeight:1040};
  const ctx={URL,document:{baseURI:"https://evercraft.example/app/"},W:null,pendingCardOpen:null,readyArtwork,
    navigator:{},M:{base:"cards"},L:{},exactArtworkPrinting:v=>/^[a-f0-9-]{36}$/i.test(v||""),
    enlargedSelection:()=>selection,selectedEnlargedArtwork:()=>art(id,"large"),
    openDecodedCard:(e,source,image)=>{events.push({source,image});ctx.W={img:image,c:card,i:0,lo:source,back:false}},
    bn:async source=>{loads.push(source);return source===art(id,"png")?large:tiny},
    A:notice=>notices.push(notice),Gd(){},Zn(){},
  };
  const parts=app.slice(app.indexOf("function fullCardArtworkSource("),app.indexOf("function isReadableCardArtwork("))+
    app.slice(app.indexOf("function sameEnlargedSource("),app.indexOf("function openDecodedCard("));
  const f=vm.runInNewContext(parts+";({Sa,visibleEnlargedSource,enlargedQualitySources,exactNativePreviewPNG})",ctx);
  const image={isConnected:true,complete:true,naturalWidth:146,naturalHeight:204,currentSrc:art(id),hidden:false,getAttribute:k=>k==="src"?art(id):null};
  return {f,loads,events,notices,readyArtwork,image,tiny,large};
}
test("an actual tiny bitmap at a nominal large URL cannot enter fullscreen; exact PNG recovers",async()=>{
  const x=fixture();x.readyArtwork.set(art(id,"large"),x.tiny);
  x.readyArtwork.set(art(id),x.tiny);
  assert.equal(x.f.visibleEnlargedSource(x.image,selection,art(id,"large")),null);
  x.f.Sa(x.image);assert.equal(x.events.length,0);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(x.events.length,1);
  assert.equal(x.events[0].source,art(id,"png"));
  assert.equal(x.events[0].image,x.large);
  assert.deepEqual(x.loads.slice(0,2),[art(id,"large"),art(id,"png")]);
  assert.equal(x.notices.length,0);
});
test("high-resolution promotion never substitutes an alternate printing or face",()=>{
  const {f}=fixture();
  assert.equal(f.enlargedQualitySources(art(other),card,selection.printing,false).length,0);
  assert.equal(f.enlargedQualitySources(art(id,"normal","back"),card,selection.printing,false).length,0);
  assert.deepEqual(Array.from(f.enlargedQualitySources(art(id,"small","back"),card,selection.printing,true)),[art(id,"large","back"),art(id,"png","back")]);
  assert.equal(f.exactNativePreviewPNG("https://evercraft.example/app/img/assembly-specialist-lg.webp",card,null),art(id,"png"));
  assert.equal(f.exactNativePreviewPNG("https://other.example/app/img/assembly-specialist-lg.webp",card,null),"");
});
