const {performance}=require("node:perf_hooks");
const {setTimeout:sleep}=require("node:timers/promises");

// Injected only into isolated browser tests, before app startup. Track the
// actual public API fetch promise. Return a rejecting promise on rejection,
// not a catch/empty result: pageerror and every app assertion remain strict.
// Playwright network events can omit a terminal event for an intercepted
// preflight, so they cannot establish whether the document's fetch is alive.
function installScryfallFetchObserver(fixtureOrigin){
  const original=window.fetch;
  const state={active:new Map(),serial:0,activity:0};
  Object.defineProperty(window,"__ecScryfallFixtureFetch",{value:state});
  window.fetch=function(...args){
    let url;
    try{url=new URL(args[0]?.url??args[0],location.href)}
    catch{return Reflect.apply(original,this,args)}
    if(url.hostname!=="api.scryfall.com")return Reflect.apply(original,this,args);
    // Only viewer tests opt into the real local HTTP fixture. Keep the native
    // fetch, method, headers, body and signal; only translate the mock URL.
    // Reject an unfamiliar Request-shaped call rather than silently bypassing
    // the fixture. EverCraft's provider transport supplies URL strings.
    if(fixtureOrigin){
      if(typeof args[0]!=="string"&&!(args[0] instanceof URL))throw new Error("Unsupported Scryfall fixture request input");
      const mapped=new URL(fixtureOrigin);
      mapped.pathname=url.pathname;mapped.search=url.search;
      args[0]=mapped.href;
    }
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
function scryfallFixtureDrain({now=()=>performance.now(),pause=sleep,fixtureOrigin,externalSnapshot=()=>({activity:0,active:0}),observeExternal=false}={}){
  const routes=new Set();
  let page,lastRouteActivity=now();
  async function attach(target){
    if(page)throw new Error("Scryfall fixture observer already attached");
    page=target;
    await page.addInitScript(installScryfallFetchObserver,fixtureOrigin);
  }
  async function fulfill(route,handler){
    routes.add(route);lastRouteActivity=now();
    try{return await handler(route)}
    finally{routes.delete(route);lastRouteActivity=now()}
  }
  async function drain(label,{quietMs=1250,timeoutMs=15000}={}){
    if(!page)throw new Error(label+": missing Scryfall fixture page");
    const start=now();
    let lastActivity=start,revision,httpRevision,externalRevision,active=[],httpActive=0,externalPending=0;
    while(now()-start<timeoutMs){
      const snapshot=await page.evaluate(includeExternal=>{
        const state=window.__ecScryfallFixtureFetch;
        return state?{activity:state.activity,active:[...state.active.values()],
          ...(includeExternal?{external:window.__viewerExternalRequests??null}:{})}:null;
      },observeExternal);
      if(!snapshot)throw new Error(label+": Scryfall fetch observer missing from document");
      active=snapshot.active;
      if(snapshot.activity!==revision){revision=snapshot.activity;lastActivity=now()}
      if(observeExternal){
        const external=snapshot.external;
        if(!external||!Number.isSafeInteger(external.pending)||external.pending<0||
           !Number.isSafeInteger(external.activity))throw new Error(label+": external fetch/body observer missing or invalid");
        externalPending=external.pending;
        if(external.activity!==externalRevision){externalRevision=external.activity;lastActivity=now()}
      }
      const http=externalSnapshot();httpActive=http.active;
      if(http.activity!==httpRevision){httpRevision=http.activity;lastActivity=now()}
      if(!active.length&&!routes.size&&!httpActive&&!externalPending&&now()-Math.max(lastActivity,lastRouteActivity)>=quietMs)return;
      await pause(50);
    }
    throw new Error(label+": Scryfall fixture did not drain before document boundary ("+
      active.length+" active fetches "+JSON.stringify(active)+", "+routes.size+" route handlers, "+httpActive+" HTTP fixture responses, "+externalPending+" external fetch/body reads)");
  }
  return {attach,fulfill,drain};
}
module.exports={scryfallFixtureDrain,installScryfallFetchObserver};
