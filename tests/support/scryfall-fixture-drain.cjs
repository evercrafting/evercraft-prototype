const {performance}=require("node:perf_hooks");
const {setTimeout:sleep}=require("node:timers/promises");

// Injected only into isolated browser tests, before app startup. Track the
// actual public API fetch promise. Return a rejecting promise on rejection,
// not a catch/empty result: pageerror and every app assertion remain strict.
// Playwright network events can omit a terminal event for an intercepted
// preflight, so they cannot establish whether the document's fetch is alive.
function installScryfallFetchObserver(){
  const original=window.fetch;
  const state={active:new Map(),serial:0,activity:0};
  Object.defineProperty(window,"__ecScryfallFixtureFetch",{value:state});
  window.fetch=function(...args){
    let url;
    try{url=new URL(args[0]?.url??args[0],location.href)}
    catch{return Reflect.apply(original,this,args)}
    if(url.hostname!=="api.scryfall.com")return Reflect.apply(original,this,args);
    const id=++state.serial;
    state.active.set(id,{method:args[1]?.method||args[0]?.method||"GET",path:url.pathname});
    state.activity++;
    const settle=()=>{state.active.delete(id);state.activity++};
    try{return Reflect.apply(original,this,args).finally(settle)}
    catch(error){settle();throw error}
  };
}

// Track both app fetch lifetime and intercepted response fulfillment, with
// real Node monotonic time independent of page.clock.setFixedTime.
function scryfallFixtureDrain({now=()=>performance.now(),pause=sleep}={}){
  const routes=new Set();
  let page,lastRouteActivity=now();
  async function attach(target){
    if(page)throw new Error("Scryfall fixture observer already attached");
    page=target;
    await page.addInitScript(installScryfallFetchObserver);
  }
  async function fulfill(route,handler){
    routes.add(route);lastRouteActivity=now();
    try{return await handler(route)}
    finally{routes.delete(route);lastRouteActivity=now()}
  }
  async function drain(label,{quietMs=1250,timeoutMs=15000}={}){
    if(!page)throw new Error(label+": missing Scryfall fixture page");
    const start=now();
    let lastActivity=start,revision,active=[];
    while(now()-start<timeoutMs){
      const snapshot=await page.evaluate(()=>{
        const state=window.__ecScryfallFixtureFetch;
        return state?{activity:state.activity,active:[...state.active.values()]}:null;
      });
      if(!snapshot)throw new Error(label+": Scryfall fetch observer missing from document");
      active=snapshot.active;
      if(snapshot.activity!==revision){revision=snapshot.activity;lastActivity=now()}
      if(!active.length&&!routes.size&&now()-Math.max(lastActivity,lastRouteActivity)>=quietMs)return;
      await pause(50);
    }
    throw new Error(label+": Scryfall fixture did not drain before document boundary ("+
      active.length+" active fetches "+JSON.stringify(active)+", "+routes.size+" route handlers)");
  }
  return {attach,fulfill,drain};
}
module.exports={scryfallFixtureDrain,installScryfallFetchObserver};
