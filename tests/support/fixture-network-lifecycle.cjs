/* Loopback browser fixture lifecycle. Track real protocol requests and route
 * handlers without changing the app's fetch promises, errors or clock. */
const {performance}=require('node:perf_hooks');
const {setTimeout:sleep}=require('node:timers/promises');

function fixtureNetworkLifecycle(context,{now=()=>performance.now(),wait=sleep}={}){
  const pending=new Set(),handlers=new Set();
  let lastActivity=now();
  const touch=()=>{lastActivity=now()};
  const start=request=>{pending.add(request);touch()};
  const end=request=>{pending.delete(request);touch()};
  context.on('request',start);
  context.on('requestfinished',end);
  context.on('requestfailed',end);
  const describe=request=>{
    try{const u=new URL(request.url());return request.method()+' '+u.origin+u.pathname}catch{return 'unknown request'}
  };
  const snapshot=()=>({pending:pending.size,handlers:handlers.size,
    requests:[...pending].slice(0,8).map(describe),handling:[...handlers].slice(0,8).map(describe)});
  return {
    snapshot,
    wrap(handler){return async route=>{
      const request=route.request();handlers.add(request);touch();
      try{return await handler(route)}finally{handlers.delete(request);touch()}
    }},
    async waitForQuiet({quietMs=500,timeoutMs=12000,pollMs=25}={}){
      const deadline=now()+timeoutMs;
      for(;;){
        if(!pending.size&&!handlers.size&&now()-lastActivity>=quietMs)return;
        if(now()>=deadline)throw Error('Fixture network did not settle before context teardown: '+JSON.stringify(snapshot()));
        await wait(pollMs);
      }
    }
  };
}
// Navigate each exact fixture URL only once. A duplicate goto of the already
// loaded URL can reload the document and cancel its active network context.
async function navigateFixtureRoute(page,url){
  const target=new URL(url).href;
  if(page.url()!==target)await page.goto(target);
  if(page.url()!==target)throw Error('Fixture navigation did not reach its exact route: '+target);
}
module.exports={fixtureNetworkLifecycle,navigateFixtureRoute};
