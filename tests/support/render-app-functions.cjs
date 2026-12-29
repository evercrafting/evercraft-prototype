// Expose existing renderers only in this local test server. Production files are unchanged.
const fs=require("node:fs");
const path=require("node:path");
const {createHash}=require("node:crypto");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");

function rendererTransform(root){
 const original=fs.readFileSync(path.join(root,"app.js"));
 const index=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const pin=index.match(/app\.js\?v=5\.0\.release-([a-f0-9]{64})-diagnostics1/);
 if(!pin)throw new Error("Missing app integrity pin");
 const marker="function A(message,action,success=false){";
 const source=original.toString();
 if(!source.includes(marker))throw new Error("Missing app renderer");
 const instrumented=Buffer.from(source.replace(marker,
   "window.__renderTest=run=>run({notice:A,closeNotice:()=>{floatingNotices.clear();closeFloatingNotice({restore:false});},"+
   "actions:I,state:h,cards:F,close:K,owner:publicCommanderOwnerMarkup,"+
   "feedback:openFeedbackReview,newDeck:Nc,rename:Ec,share:pi,exportDeck:Zc,"+
   "profile:profileEditorLeave,rerender:()=>H(true),gameChanger:async slug=>{await refreshCommanderRuntime();const c=F[slug];if(!c.oid)c.oid='88888888-8888-4888-8888-888888888888';commanderRuntimeState={status:'current',policy:{lastVerifiedAt:new Date().toISOString()},reader:{card:id=>({gameChanger:id===c.oid})}};H(true);}}); "+marker));
 return (name,bytes)=>{
  if(name==="/app.js")return instrumented;
  if(name==="/index.html")return Buffer.from(bytes.toString().replaceAll(pin[1],hash(instrumented)));
  return bytes;
 };
}
module.exports={rendererTransform};
