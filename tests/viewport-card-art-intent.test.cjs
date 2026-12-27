const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"..","app.js"),"utf8");
const from=source.indexOf("const pendingCardArtTargets=new Set();");
const to=source.indexOf("function enlargedArtwork(",from);
assert(from>=0&&to>from,"extract the executable production observer");

test("only the displayed thumbnail warms on viewport approach, never distinct enlarged artwork",()=>{
  const observed=[],unobserved=[],queued=[];
  let onIntersection,rootMargin;
  class Observer{
    constructor(fn,options){onIntersection=fn;rootMargin=options.rootMargin;}
    observe(img){observed.push(img)}
    unobserve(img){unobserved.push(img)}
  }
  const navigator={connection:{saveData:false}};
  const warm=vm.runInNewContext(source.slice(from,to)+"\n warmVisibleCardArt",{
    IntersectionObserver:Observer,navigator,
    Zn:(urls,priority)=>queued.push({urls:[...urls],priority}),
    enlargedArtwork:()=>{throw Error("full image without Viewer intent")}
  });
  const img={isConnected:true,loading:"lazy",currentSrc:"selected-normal.jpg",dataset:{},
    closest:()=>null,getAttribute:key=>key==="src"?"displayed-small.jpg":null};
  const beforeDecode={...img,currentSrc:"",dataset:{}};
  const decoded={...img,complete:true,naturalWidth:244,dataset:{}};
  const responsive={...beforeDecode,dataset:{},getAttribute:key=>key==="srcset"?"small 300w,large 600w":"fallback.jpg"};
  const outside={...img,dataset:{}},gone={...img,dataset:{}},alreadyDetached={...img,isConnected:false,dataset:{}};
  const root={querySelectorAll:()=>[img,beforeDecode,decoded,responsive,outside,gone,alreadyDetached]};
  warm(root);warm(root);
  assert.deepEqual(observed,[img,beforeDecode,decoded,responsive,outside,gone],"bind connected images once; never retain already detached images");
  assert.equal(rootMargin,"150% 0px","nearby thumbnails retain the existing approach window");
  gone.isConnected=false; // Retirement between registration and delivery must not warm it.
  onIntersection([{isIntersecting:true,target:img},{isIntersecting:true,target:beforeDecode},
    {isIntersecting:true,target:decoded},{isIntersecting:true,target:responsive},{isIntersecting:false,target:outside},{isIntersecting:true,target:gone}]);
  assert.deepEqual(queued,[{urls:["selected-normal.jpg"],priority:true},{urls:["displayed-small.jpg"],priority:true}]);
  assert.deepEqual(unobserved,[img,beforeDecode,decoded,responsive,gone],"retire each real intersecting or detached target exactly once");
  assert.equal(gone.dataset.warmArtwork,undefined,"detached images must remain eligible if reattached");
  assert.equal(alreadyDetached.dataset.warmArtwork,undefined,"never mark or register a disconnected image");
  assert.equal(img.loading,"eager");
  assert.equal(outside.loading,"lazy");
  navigator.connection.saveData=true;
  warm({querySelectorAll:()=>{throw Error("must skip optional loading while saving data")}});
});
