const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),{test}=require("node:test");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("function cancelSharedTapPress(){"),app.indexOf("function moveSharedTapPress("));
function fixture(initial="",priority=""){
 let declaration=initial,qualifier=priority,reads=0,outer=0;
 const animations=[],style={getPropertyValue:key=>key==="scale"?declaration:"",getPropertyPriority:()=>qualifier,
   setProperty(key,value,p=""){assert.equal(key,"scale");declaration=String(value);qualifier=p;},
   removeProperty(key){assert.equal(key,"scale");declaration="";qualifier="";}};
 const glyph={style,animate(keyframes,options){
   let resolve,reject;
   const a={keyframes,options,playState:"running",finished:new Promise((yes,no)=>{resolve=yes;reject=no}),
     finish(){this.playState="finished";resolve()},cancel(){this.playState="idle";reject(Error("cancelled"));}};
   animations.push(a);return a;
 }};
 const face={matches:()=>false,querySelector:()=>glyph,animate(){outer++;throw Error("outer control must not animate")}};
 const context={sharedTapPress:null,sharedTapReduced:{matches:false},AbortController,sharedTapRouteLink:"a[href]",
   sharedTapMotionTiming:()=>({press:80,feedback:150,curve:"ease",scale:".97",opacity:.96}),
   sharedEllipsisGlyph:()=>glyph,getComputedStyle(){reads++;throw Error("accepted pulse does not read layout or computed style")}};
 const f=vm.runInNewContext(source+";({playSharedTapPress,cancelSharedTapPress})",context);
 return {f,face,animations,context,scale:()=>declaration,priority:()=>qualifier,reads:()=>reads,outer:()=>outer};
}
test("accepted ellipsis commits actual glyph scale before paint, without layout reads or moving button",async()=>{
 const x=fixture();x.f.playSharedTapPress(null,x.face);
 assert.equal(x.scale(),".84");assert.equal(x.reads(),0);assert.equal(x.outer(),0);
 assert.equal(x.animations.length,1);
 assert.equal(x.animations[0].keyframes[0].scale,".84");
 assert.equal(x.animations[0].keyframes.at(-1).scale,"1");
 x.animations[0].finish();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(x.scale(),"");assert.equal(x.context.sharedTapPress,null);
});
test("cancellation and rapid reactivation restore the existing inline scale exactly; reduced motion is untouched",async()=>{
 const x=fixture("1","important");
 x.f.playSharedTapPress(null,x.face);
 x.f.playSharedTapPress(null,x.face);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(x.scale(),".84");assert.equal(x.animations.length,2);
 x.f.cancelSharedTapPress();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(x.scale(),"1");assert.equal(x.priority(),"important");
 x.context.sharedTapReduced.matches=true;x.f.playSharedTapPress(null,x.face);
 assert.equal(x.scale(),"1");assert.equal(x.animations.length,2);assert.equal(x.reads(),0);
});
