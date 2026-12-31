const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const app=readFileSync(process.env.EC_ART_OWNERSHIP_APP||"app.js","utf8");
function take(start,end){
 const a=app.indexOf(start),b=app.indexOf(end,a);
 assert(a>=0&&b>a,"missing actual source: "+start);
 return app.slice(a,b);
}
function runtime(){
 const readyArtwork=new Map();
 const cache=take("const mountedArtworkBitmaps=","function Rs(");
 const lifecycle=take("function clearEnlargedDragPreview(","function paintEnlargedDrag(")+take("function retireEnlargedExit(","function showEnlargedNeighbor(");
 class Image{
  constructor(){Object.assign(this,bitmap());}
  decode(){return Promise.resolve();}
 }
 return runInNewContext(cache+lifecycle+"\n({readyArtwork,Ps,bn,cachedArtworkBitmap,claimArtworkBitmap,clearEnlargedDragPreview,retireEnlargedExit,replaceEnlargedBitmap})",{readyArtwork,Image});
}
function bitmap(src="card-a"){
 return {src,complete:true,naturalWidth:745,naturalHeight:1035,isConnected:false,getAttribute(k){return k==="src"?this.src:null;}};
}
test("a decoded cache bitmap transfers exactly once, not again when detached or recycled",()=>{
 const rt=runtime(),image=bitmap();
 rt.readyArtwork.set("card-a",image);
 assert.equal(rt.cachedArtworkBitmap("card-a"),image);
 assert(rt.Ps("card-a"));
 assert(rt.claimArtworkBitmap(image));
 assert.equal(rt.Ps("card-a"),false);
 image.isConnected=true;image.src="card-b";
 assert.equal(rt.claimArtworkBitmap(image),false);
 image.isConnected=false;
 assert.equal(rt.claimArtworkBitmap(image),false,"retired source cannot reenter a new carousel");
 rt.readyArtwork.set("card-a",image);
 assert.equal(rt.cachedArtworkBitmap("card-a"),null,"stale preload receipt cannot resurrect a recycled slot");
 const replacement=bitmap();
 rt.readyArtwork.set("card-a",replacement);
 assert.equal(rt.cachedArtworkBitmap("card-a"),replacement);
});
test("cache readiness rejects wrong URLs, incomplete and live DOM nodes",()=>{
 const rt=runtime();
 for(const props of [{src:"card-b"},{complete:false},{naturalWidth:0},{naturalHeight:0},{isConnected:true}]){
  rt.readyArtwork.set("card-a",Object.assign(bitmap(),props));
  assert.equal(rt.readyArtwork.get("card-a"),null);
  assert.equal(rt.Ps("card-a"),false);
  assert.equal(rt.readyArtwork.has("card-a"),false);
 }
});
test("concurrent display consumers of a warm preload get exclusive decoded nodes",async()=>{
 const rt=runtime(),image=bitmap();
 rt.readyArtwork.set("card-a",image);
 const [first,second]=await Promise.all([rt.bn("card-a",true,true),rt.bn("card-a",true,true)]);
 assert.equal(first,image);
 assert.notEqual(first,second);
 assert.equal(second.getAttribute("src"),"card-a");
 assert.equal(rt.Ps("card-a"),false);
 first.src="other";
 assert.equal(second.getAttribute("src"),"card-a");
});
test("late drag and exit cleanup cannot remove the returning or current card",()=>{
 const rt=runtime(),stage={append(next){next.parentNode=this}},detail={},node={parentNode:stage,remove(){this.parentNode=null}},current={parentNode:stage,remove(){this.parentNode=null}};
 const view={d:{querySelector:()=>stage},img:current,dragPreview:{image:current},exiting:current,slideExit:{cancel(){}}};
 rt.clearEnlargedDragPreview(view);rt.retireEnlargedExit(view);
 assert.equal(current.parentNode,stage);
 view.exiting=node;rt.retireEnlargedExit(view);
 assert.equal(node.parentNode,null);
 current.parentNode=detail;
 view.exiting=current;view.img=node;rt.retireEnlargedExit(view);
 assert.equal(current.parentNode,detail,"a prior exit cannot remove an already-promoted bitmap");
 const next=bitmap();rt.replaceEnlargedBitmap(view,node,next);
 assert.equal(next.parentNode,stage,"a missing old bitmap cannot swallow a new decoded selection");
});
test("all three cache-to-viewer admissions transfer ownership before mounting",()=>{
 const open=take("function openDecodedCard(","// Printing holds");
 const native=take("function prepareEnlargedNativePreview(","function settleEnlargedResolution(");
 const upgrade=take("function queueEnlargedResolution(","function warmCurrentDetailResolution(");
 assert.match(open,/claimArtworkBitmap\(image\)\?image:image\.cloneNode\(false\)/);
 assert.match(native,/bn\(source,false,true\)/);
 // The upgraded request tries exact renditions of the same printing, and
 // must request an exclusively owned decoded bitmap for each candidate.
 assert.match(upgrade,/for\(const url of sources\)/);
 assert.match(upgrade,/bn\(url,true,true\)/);
 assert.match(upgrade,/if\(!valid\(\)\)return;/);
 assert.match(upgrade,/request\.bitmap=image;settleEnlargedResolution\(view\)/);
});
