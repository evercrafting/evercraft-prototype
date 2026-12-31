const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");
const F=require("../commander-framing.js");
const app=readFileSync("app.js","utf8");
const block=(start,end)=>{
 const a=app.indexOf(start),b=app.indexOf(end,a+start.length);
 assert(a>=0&&b>a,start);
 return app.slice(a,b);
};
const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
const uri=(image,kind="normal")=>"https://cards.scryfall.io/"+kind+"/front/"+image[0]+"/"+image[1]+"/"+image+".jpg";
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(size=[390,250]){
 const cards=new Map(),calls=[];
 const add=(n,fields={},dimensions=[625,682])=>{
   const card={id:id(n),oracle_id:id(n+100),name:"Card "+n,games:["paper"],full_art:true,textless:false,...fields};
   cards.set(card.id,{card,dimensions});return card;
 };
 const element=()=>{
   const listeners={};
   return {style:{},dataset:{},naturalWidth:0,naturalHeight:0,isConnected:true,
    set src(v){this._src=v;},get src(){return this._src;},
    getAttribute(name){return name==="src"?this._src:null;},
    hasAttribute(name){return name==="data-deck-decoration"&&!!this.decoration;},
    addEventListener(name,fn){(listeners[name]||=[]).push(fn);},
    dispatchEvent(){},
    load(){
      this.naturalWidth=this.dimensions[0];this.naturalHeight=this.dimensions[1];
      for(const fn of listeners.load||[])fn();
    }};
 };
 const ctx=vm.createContext({
   window:{ECCommanderFraming:F},ECCommanderFraming:F,Event,
   document:{createElement:element,addEventListener(){}},
   exactArtworkPrinting:value=>typeof value==="string"&&/^[a-f0-9-]{36}$/.test(value),
   isPaperPrinting:raw=>raw.games?.includes("paper"),
   We:(image,kind)=>uri(image,kind),
   getComputedStyle:()=>({width:size[0]+"px",height:size[1]+"px"}),
   Ee:async url=>{
     const key=url.split("/").pop();calls.push(key);
     const entry=cards.get(key);
     if(!entry)throw Error("unavailable");
     return entry.card;
   }
 });
 ctx.globalThis=ctx;
 vm.runInContext(block("var communityPublicDeckPresentation;","function exactArtworkPrinting(id){"),ctx);
 return {ctx,add,calls,cards,element,presentation:ctx.sharedPublicDeckPresentation()};
}

function visible(image,[w,h]){
 const iw=image.naturalWidth,ih=image.naturalHeight;
 const base=Math.max(w/iw,h/ih);
 assert(image.style.transform,"printed full-art banner must be cropped");
 const m=image.style.transform.match(/translate\(([-\d.e]+)px,([-\d.e]+)px\) scale\(([-\d.e]+)\)/);
 assert(m);
 const k=Number(m[3]),tx=Number(m[1]),ty=Number(m[2]);
 const [ox,oy]=image.style.objectPosition.split(" ").map(parseFloat);
 assert(tx<=1e-6&&ty<=1e-6&&tx+k*w>=w-1e-6&&ty+k*h>=h-1e-6,"painted image covers the entire banner");
 const dx=tx+k*ox,dy=ty+k*oy;
 return {left:-dx/(k*base*iw),right:(w-dx)/(k*base*iw),
   top:-dy/(k*base*ih),bottom:(h-dy)/(k*base*ih)};
}

test("public deck banners exclude printed title and rules text while keeping the subject",async()=>{
 for(const size of [[183,232],[320,206],[397,235],[720,328],[91,232]]){
   const f=fixture(size),c=f.add(1),images=[];
   f.presentation.renderArtwork({append:i=>images.push(i),classList:{add(){}}},[{printingId:c.id,oracleId:c.oracle_id}]);
   const image=images[0];image.dimensions=[625,682];image.load();
   await flush();
   const v=visible(image,size);
   assert(v.top>=.06-1e-6,"title is outside the banner");
   assert(v.bottom<=.69,"type line and rules text are outside the banner");
   assert(v.left>=.032-1e-6&&v.right<=.968+1e-6,"dark source side edges are excluded");
   assert(v.top<=.38&&v.bottom>=.38&&v.left<=.5&&v.right>=.5,"central subject remains visible");
   if(size[0]>size[1])assert(v.top<=.061,"wide banners retain upper faces");
   assert.match(image.style.clipPath,/^inset\(/);
   assert.equal(image.src,uri(c.id,"art_crop"),"same printing and source");
   await f.presentation.resolveCard(c.id,c.oracle_id);
   assert.equal(f.calls.length,1,"reuse existing metadata lookup");
 }
});

test("ordinary, textless, other full-art layouts and unavailable metadata remain unchanged",async()=>{
 const f=fixture(),images=[];
 const cases=[
  [f.add(1,{full_art:false},[626,457]),[626,457]],
  [f.add(2,{},[626,457]),[626,457]],
  [f.add(3,{textless:true}),[625,682]],
  [f.add(4,{textless:true},[619,808]),[619,808]],
  [f.add(5,{},[745,467]),[745,467]],
  [{id:id(6),oracle_id:id(106)},[625,682]]
 ];
 for(const [c,dimensions] of cases){
   f.presentation.renderArtwork({append:i=>images.push(i),classList:{add(){}}},[{printingId:c.id,oracleId:c.oracle_id}]);
   const image=images.at(-1);image.dimensions=dimensions;image.load();
 }
 await flush();
 for(const image of images){
   assert.equal(image.dataset.fullArtCrop,undefined);
   assert.equal(image.style.transform,undefined);
   assert.equal(image.style.clipPath,undefined);
   assert(!image.style.visibility);
 }
 assert.deepEqual(f.calls,[id(3),id(6)],"ordinary dimensions do not cause additional metadata requests");
});

test("automatic deck banners use the same crop without changing ordinary or explicit crops",async()=>{
 const f=fixture();
 const full=f.add(1),normal=f.add(2,{full_art:false},[626,457]),manual=f.add(3);
 const ctx=f.ctx;
 Object.assign(ctx,{
   commanderFrameResize:null,boundCommanderFrames:new Set(),
   bindCommanderFullCardFallback(){},
   prepareCommanderFrame:()=>true,
   positionCommanderLayer(img,box){img.box=box;},
 });
 const code=[
   block("function cinematicCoverRatio(","function deckCoverFrameAttributes("),
   block("function commanderArtSize(","function positionCommanderLayer("),
   block("function layoutAutomaticCommanderCover(","function finishCommanderFrame("),
   block("function finishCommanderFrame(","function commanderFrameImageSource("),
   block("function bindCommanderCoverFraming(","function fc(")
 ].join("\n");
 vm.runInContext(code,ctx);
 const images=[full,normal,manual].map((c,i)=>{
   const img=f.element();img.src=uri(c.id,"art_crop");img.decoration=true;
   const parent={clientWidth:720,clientHeight:328,matches:()=>true,
     removeAttribute(){},style:{props:{},getPropertyValue(n){return this.props[n];},setProperty(n,v){this.props[n]=v;}},
     getBoundingClientRect(){return {width:720,height:328};}};
   img.parentElement=parent;
   img.dataset={commanderFrame:F.artKey(img.src),commanderSurface:"overview",commanderCinematic:"1"};
   if(i===2)img.dataset.commanderCrop="0,0,1";
   img.dimensions=f.cards.get(c.id).dimensions;
   img.complete=false;
   return img;
 });
 ctx.bindCommanderCoverFraming({querySelector(){return null;},querySelectorAll(){return images;}});
 for(const img of images)img.load();
 await flush();
 const box=images[0].box;
 assert(box);
 assert((0-box.y)/box.h>=.06-1e-6);
 assert((1-box.y)/box.h<=.69);
 assert.equal(images[0].style.transform,undefined,"deck uses existing placement helper");
 for(const img of images.slice(1)){
   assert.equal(F.sourceWindow(img.dataset.commanderFrame,img.naturalWidth,img.naturalHeight),null);
   assert.equal(ctx.commanderIllustrationWindow(img),null);
   assert.equal(img.style.clipPath,"");
 }
});

test("Featured Deck commander name stays within the panel and uses a single-line ellipsis",()=>{
 const css=readFileSync("styles.css","utf8");
 const rule=selector=>{
   const matches=[];
   for(const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
     if(m[1].trim().split(",").includes(selector))matches.push(m[2].replace(/\s/g,""));
   }
   return matches.join(";");
 };
 const shared=rule(".directory-archive.commander-public-page .community-deck-name");
 const featured=rule(".directory-archive.commander-public-page .is-featured .community-deck-commander-row>.community-deck-name");
 assert.match(shared,/(?:^|;)overflow:hidden(?:;|$)/);
 assert.match(shared,/(?:^|;)text-overflow:ellipsis(?:;|$)/);
 assert.match(shared,/(?:^|;)white-space:nowrap(?:;|$)/);
 assert.match(shared,/(?:^|;)font-size:var\(--ec-type-subhead\)(?:;|$)/);
 assert.match(featured,/(?:^|;)(?:max-width|width):100%(?:;|$)/,"the featured grid item must not grow wider than its text panel");
});

test("mobile Discovery shortlist keeps Adeline’s face above the caption without changing other artwork",async()=>{
 const adeline="0b9579d8-bc8f-4d74-bfc1-dcdd42568f79";
 for(const viewport of [390,412,1280]){
   const mobile=viewport<760;
   const width=mobile?(viewport-36)/2:397;
   const size=mobile?[width,width/1.2]:[397,235];
   const f=fixture(size);
   const card=f.add(1,{id:adeline,name:"Adeline, Resplendent Cathar",set:"fca",collector_number:"1"});
   let captionTop=mobile?(viewport===390?80.5:86.92):160;
   let display="grid";
   const observers=[];
   f.ctx.window.matchMedia=query=>({matches:query==="(max-width:759px)"&&mobile});
   f.ctx.getComputedStyle=element=>element?.caption?{display}:{width:size[0]+"px",height:size[1]+"px"};
   f.ctx.ResizeObserver=class{constructor(fn){this.fn=fn;observers.push(this);}observe(){}unobserve(){}};
   const caption={caption:true,getBoundingClientRect:()=>({top:captionTop})};
   const frame={getBoundingClientRect:()=>({top:0,height:size[1]}),
     querySelector:selector=>selector===":scope > .journey-art-caption"?caption:null};
   const image=f.element();
   image.src=uri(adeline,"art_crop");image.dataset.journeyBannerArt=adeline;
   image.parentElement=frame;image.dimensions=[625,682];
   f.ctx.bindJourneyFullArtCrop(image,{printingId:adeline});
   image.load();await flush();

   const shared=[];
   const sharedFrame={...frame,append:i=>shared.push(i),classList:{add(){}}};
   f.presentation.renderArtwork(sharedFrame,[{printingId:adeline,oracleId:card.oracle_id}]);
   shared[0].dimensions=[625,682];shared[0].load();await flush();

   const original=F.fullArtTransform(625,682,...size);
   const expectedTransform="translate("+original.tx+"px,"+original.ty+"px) scale("+original.k+")";
   assert.equal(shared[0].style.transform,expectedTransform,"Featured Deck and public banners keep their crop");
   assert.equal(shared[0].style.objectPosition,original.ox+"px "+original.oy+"px");
   assert.equal(shared[0].style.clipPath,"inset("+original.clip.map(n=>n.toFixed(4)+"%").join(" ")+")");
   assert(!shared[0].style.maskImage);
   assert.equal(image.src,uri(adeline,"art_crop"),"uses the same full-art printing");

   const geometry=()=>{
     const m=[null,...image.style.transform.match(/-?[0-9]+(?:[.][0-9]+)?(?:e[-+]?[0-9]+)?/g)];
     assert(m);
     const ty=Number(m[2]),k=Number(m[3]);
     const oy=parseFloat(image.style.objectPosition.split(" ")[1]);
     const sourceHeight=682*Math.max(size[0]/625,size[1]/682)*k;
     const dy=ty+k*oy;
     const clip=image.style.clipPath.match(/inset\((.*)\)/)[1].split(" ").map(parseFloat);
     const boundary=n=>(ty+k*size[1]*n/100-dy)/sourceHeight;
     return {top:boundary(clip[0]),bottom:boundary(100-clip[2]),
       faceTop:dy+.34*sourceHeight,chin:dy+.525*sourceHeight};
   };
   const v=geometry();
   assert(v.top>=.06-1e-5,"printed title stays outside the visible artwork");
   assert(v.bottom<=.672+1e-5,"printed type line and rules stay outside the visible artwork");
   if(mobile){
     assert(v.faceTop>=0,"upper part of Adeline’s face remains visible");
     assert(v.chin<=captionTop,"Adeline’s entire face is above the name caption at "+viewport+" px");
     assert.match(image.style.maskImage,/linear-gradient/,"artwork fades into the caption background");

     const heroHeight=captionTop;
     captionTop=size[1];
     const repaint=()=>{for(const observer of observers)observer.fn([{target:image},{target:shared[0]}]);};
     repaint();
     assert.equal(image.style.transform,expectedTransform,"no shift when the caption is already clear");
     assert.equal(image.style.maskImage,"","remove the fade when no shift is needed");
     captionTop=heroHeight;display="none";repaint();
     assert.equal(image.style.transform,expectedTransform,"hidden captions do not change the crop");
   }else{
     assert.equal(image.style.transform,expectedTransform,"desktop Discovery keeps its existing crop");
   }

   const ordinary=f.element();ordinary.dataset.journeyBannerArt="1de30c12-2011-495a-be25-f7a46b23e142";
   ordinary.parentElement=frame;ordinary.dimensions=[626,457];
   f.ctx.bindJourneyFullArtCrop(ordinary,{printingId:ordinary.dataset.journeyBannerArt});
   ordinary.load();await flush();
   assert.equal(ordinary.style.transform,undefined,"ordinary Discovery artwork is unchanged");
 }
});
