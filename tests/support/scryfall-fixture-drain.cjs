const {performance}=require("node:perf_hooks");
const {setTimeout:sleep}=require("node:timers/promises");

// WebKit can report a CORS page error if a cross-origin fetch or preflight
// outlives its document. Track browser requests AND intercepted responses.
// Network-idle alone uses a 500ms window, the same as the app's slow API pacing.
function scryfallFixtureDrain({now=()=>performance.now(),pause=sleep}={}){
  const pending=new Set(),routes=new Set();
  let lastActivity=now();
  const isScryfall=req=>new URL(req.url()).hostname==="api.scryfall.com";
  function attach(page){
    page.on("request",req=>{
      if(isScryfall(req)){pending.add(req);lastActivity=now()}
    });
    const finished=req=>{if(pending.delete(req))lastActivity=now()};
    page.on("requestfinished",finished);
    page.on("requestfailed",finished);
  }
  async function fulfill(route,handler){
    routes.add(route);lastActivity=now();
    try{return await handler(route)}
    finally{routes.delete(route);lastActivity=now()}
  }
  async function drain(label,{quietMs=1250,timeoutMs=15000}={}){
    const start=now();
    // Always wait a full quiet window after the caller's last interaction,
    // including requests scheduled by the app but not yet visible to Playwright.
    while(now()-start<timeoutMs){
      if(!pending.size&&!routes.size&&now()-Math.max(start,lastActivity)>=quietMs)return;
      await pause(50);
    }
    throw new Error(label+": Scryfall fixture did not drain before document boundary ("+
      pending.size+" pending browser requests, "+routes.size+" route handlers)");
  }
  return {attach,fulfill,drain};
}
module.exports={scryfallFixtureDrain};
