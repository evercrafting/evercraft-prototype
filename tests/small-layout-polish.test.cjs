const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const F=require("../commander-framing.js");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const adeline="0b9579d8-bc8f-4d74-bfc1-dcdd42568f79";
const extract=(start,end)=>{
 const a=app.indexOf(start),b=app.indexOf(end,a+1);
 assert(a>=0&&b>a,start);
 return app.slice(a,b);
};
function media(width){
 return query=>{
  const m=query.match(/\((min|max)-width:\s*(\d+)px\)/);
  assert(m,query);
  return {matches:m[1]==="min"?width>=Number(m[2]):width<=Number(m[2])};
 };
}
const rect=(top,height,left=0,right=320)=>({top,bottom:top+height,height,left,right,width:right-left});

test("deck header preserves the existing full-art framing on phones and desktop",()=>{
 for(const viewport of [320,360,390,1280,1440]){
  const styles=new Map(),layer={style:{},dataset:{commanderSurface:"decklist",commanderFrame:"front:"+adeline},
   isConnected:true,naturalWidth:625,naturalHeight:682,commanderFrame:{}};
  const height=viewport<760?300:211,width=viewport<760?viewport:720;
  const target={clientWidth:width,clientHeight:height,matches:s=>s===".decklist-commander-art"};
  layer.parentElement=target;
  const ctx={window:{ECCommanderFraming:F,matchMedia:media(viewport)},
   commanderArtSize:img=>[img.naturalWidth,img.naturalHeight],
   commanderIllustrationWindow:()=>F.fullArtWindow,
   layoutAutomaticCommanderCover:()=>F.layout(null,625,682,width,height,{surface:"decklist",window:F.fullArtWindow})};
  vm.runInNewContext(extract("function positionCommanderLayer(","// An incomplete contrast")+
   extract("function paintCommanderFrame(","function finishCommanderFrame("),ctx);
  for(const id of [adeline,"450ec0a6-839b-4a35-a79b-ae358408a17c","30e5a778-c7eb-45ae-bb41-26b523e3ff96","63c0e34a-f9f4-4a9f-9462-ea5d19404273"]){
   layer.dataset.commanderFrame="front:"+id;
   ctx.paintCommanderFrame(layer);
   const expected=F.imageBox(ctx.layoutAutomaticCommanderCover(),F.fullArtWindow);
   const pct=n=>(n*100).toFixed(4)+"%";
   assert.equal(layer.style.left,pct(expected.x));
   assert.equal(layer.style.top,pct(expected.y));
   assert.equal(layer.style.width,pct(expected.w));
   assert.equal(layer.style.height,pct(expected.h));
  }
 }
});

test("desktop Discovery keeps Adeline above the caption and preserves other artwork and phones",()=>{
 for(const viewport of [320,360,390,1280]){
  const ctx={window:{ECCommanderFraming:F,matchMedia:media(viewport)},getComputedStyle:()=>({display:"grid"})};
  vm.runInNewContext(extract("function paintDesktopDiscoveryFullArt(","function exactArtworkPrinting("),ctx);
  for(const [width,height] of [[850,425],[419,254]]){
   const captionTop=height-53;
   const caption={getBoundingClientRect:()=>rect(captionTop,40)};
   const frame={getBoundingClientRect:()=>rect(0,height),querySelector:()=>caption};
   const box=F.fullArtTransform(625,682,width,height);
   const make=id=>({naturalWidth:625,naturalHeight:682,parentElement:frame,dataset:{journeyBannerArt:id},style:{}});
   const image=make(adeline);
   ctx.paintDesktopDiscoveryFullArt(image,box,width,height);
   const other=make("450ec0a6-839b-4a35-a79b-ae358408a17c");
   ctx.paintDesktopDiscoveryFullArt(other,box,width,height);
   assert.deepEqual(other.style,{});
   if(viewport<760){assert.deepEqual(image.style,{});continue;}
   const oy=parseFloat(image.style.objectPosition.split(" ")[1]);
   const y=box.ty+box.k*oy;
   assert(y+.34*box.dh>=0,"face top remains visible");
   assert(y+.505*box.dh<=captionTop,"face is above the caption");
   assert.equal(image.style.transform,undefined,"image element continues to cover the frame");
   const clip=image.style.clipPath.match(/inset\((.*)\)/)[1].split(" ").map(parseFloat);
   const bottom=box.ty+box.k*height*(1-clip[2]/100);
   assert((bottom-y)/box.dh<=F.fullArtWindow[3]+1e-6,"printed rules stay hidden");
   const base=Math.max(width/625,height/682);
   assert(y+682*base*box.k>=height,"bitmap covers the bottom of the frame");
  }
 }
});

test("narrow release reminder confirmation avoids the price during its entrance animation",()=>{
 for(const viewport of [320,360,390,1280]){
  for(const initial of [441,100]){
   const props=new Map([["--notice-y",initial+"px"]]);
   const node={offsetHeight:38,style:{getPropertyValue:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)},
    hasAttribute:()=>true,getBoundingClientRect:()=>rect(initial,38,33,287)};
   const price=rect(453,94,31,289);
   const elements={
    ".cd-price":price,
    '[aria-label="Close card detail"]':rect(60,44,264,308),
    "#card-release-info":rect(362,84,31,289)
   };
   const sheet={getBoundingClientRect:()=>rect(0,568),querySelector:s=>({getBoundingClientRect:()=>elements[s]})};
   const body={};
   const ctx={
    window:{matchMedia:media(viewport),visualViewport:{offsetTop:0,height:568}},
    innerHeight:568,matchMedia:()=>({matches:false}),noticeGap:14,
    visibleNoticeBox:n=>n?.getBoundingClientRect()||null,
    document:{body}
   };
   ctx.document.querySelectorAll=()=>[sheet];
   vm.runInNewContext(extract("function keepReminderNoticeClearOfPrice(","function trackFloatingNotice("),ctx);
   const current={node,host:body,spec:{success:true,message:"Release reminder saved"}};
   ctx.keepReminderNoticeClearOfPrice(current);
   const y=parseFloat(props.get("--notice-y"));
   if(viewport===320&&initial===441){
    assert(y+38+9<=price.top||y>=price.bottom);
    assert(y+38+9<=elements["#card-release-info"].top||y>=elements["#card-release-info"].bottom);
   }else assert.equal(y,initial);
   props.set("--notice-y",initial+"px");
   ctx.keepReminderNoticeClearOfPrice({...current,spec:{success:true,message:"Deck saved"}});
   assert.equal(parseFloat(props.get("--notice-y")),initial,"other notices retain their placement");
  }
 }
});
