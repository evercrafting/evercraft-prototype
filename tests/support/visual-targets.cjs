// Protected test-side loader. JSON values are presentation targets only.
// Schemas live in reviewed executable tests, never in editable fixtures.
// New append-only cases can use the same loader without extending this file.
const fs=require("node:fs"),path=require("node:path");
const NAME=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const scalarKey=/^[a-z][A-Za-z0-9]*$/;
const isPlain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const hex=/^#[0-9A-F]{6}$/;
const rgb=v=>{if(typeof v!=="string"||v.length!==7||!hex.test(v))throw Error("Expected canonical uppercase RGB");return v.slice(1).match(/../g).map(x=>parseInt(x,16));};
const cssRgb=v=>"rgb("+rgb(v).join(", ")+")";
const luminance=v=>rgb(v).map(n=>{const c=n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((n,c,i)=>n+c*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const inIntegerRange=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function validateVisualTargets(value,schema){
 if(!isPlain(value)||!isPlain(schema))throw Error("Visual targets and schema must be plain objects");
 const keys=Object.keys(schema);
 if(!keys.length||keys.length>32||keys.some(k=>k!==k.trim()||!scalarKey.test(k)||["constructor","prototype"].includes(k))||
    Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))
   throw Error("Visual targets must contain exactly the reviewed keys");
 for(const k of keys){
  const spec=schema[k],v=value[k];
  if(!isPlain(spec))throw Error("Invalid protected schema for "+k);
  if(spec.type==="integer"){
   if(!inIntegerRange(spec.min,0,512)||!inIntegerRange(spec.max,spec.min,512)||
      !inIntegerRange(v,spec.min,spec.max))throw Error("Visual target "+k+" outside integer envelope");
  }else if(spec.type==="rgb"){
   const channels=rgb(v);
   if(!Array.isArray(spec.channels)||spec.channels.length!==3||
      spec.channels.some((bounds,i)=>!Array.isArray(bounds)||bounds.length!==2||
        !inIntegerRange(bounds[0],0,255)||!inIntegerRange(bounds[1],bounds[0],255)||
        !inIntegerRange(channels[i],bounds[0],bounds[1])))throw Error("Visual target "+k+" outside reviewed RGB envelope");
   if(spec.ink!==undefined&&(!Number.isFinite(spec.minContrast)||spec.minContrast<3||spec.minContrast>21||
      contrast(v,spec.ink)<spec.minContrast))throw Error("Visual target "+k+" insufficient contrast");
  }else throw Error("Invalid protected target type for "+k);
 }
 return Object.freeze({...value});
}
function loadVisualTargets(caseName,schema,root=path.join(__dirname,"../fixtures/visual-targets")){
 if(typeof caseName!=="string"||caseName.length>96||caseName!==caseName.trim()||!NAME.test(caseName))throw Error("Invalid visual target case name");
 if(!fs.lstatSync(root).isDirectory())throw Error("Visual target directory must be real");
 const file=path.join(root,caseName+".json"),info=fs.lstatSync(file);
 if(!info.isFile()||info.size>8192)throw Error("Visual targets must be a bounded regular file");
 const raw=fs.readFileSync(file,"utf8"),parsed=JSON.parse(raw);
 if(JSON.stringify(parsed,null,2)+"\n"!==raw)throw Error("Visual targets must use canonical JSON (no duplicate keys)");
 return validateVisualTargets(parsed,schema);
}
const int=(min,max)=>({type:"integer",min,max});
const dockSchema={
 // Keep fixed geometry guarantees (hit targets, 52px item height, 64px
 // capsule height, safe insets, containment, one selection and motion).
 // Only these coherent visual targets are adjustable.
 glyphPx:int(24,32),outerRadiusPx:int(28,32),selectionRadiusPx:int(22,26),
 maxWidthPx:int(336,352)
};
const noticeSchema={
 // Preserve the approved silver family and readable dark selected text.
 // Global brand and Deck Edit identity guards remain independent.
 selectedColor:{type:"rgb",channels:[[165,181],[169,185],[173,189]],ink:"#131313",minContrast:4.5}
};
const loadDockTargets=()=>loadVisualTargets("primary-dock-glass",dockSchema);
const loadNotificationTargets=()=>loadVisualTargets("notifications-center",noticeSchema);
module.exports={loadVisualTargets,validateVisualTargets,cssRgb,loadDockTargets,loadNotificationTargets};
