const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));}catch(error){await host.close();throw error;}
 try{
  const profile=width>=1024?{}:devices[engine==="webkit"?"iPhone 13":"Pixel 7"];
  const context=await browser.newContext({...profile,viewport:{width,height:width>=768?950:844},reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(context,"Navigation fixture");
  // WebKit's request interception may still report a CORS preflight failure
  // independent of the application. Stub only synthetic cross-origin fetches
  // before app startup; local requests and pageerror assertions stay real.
  await context.addInitScript(()=>{
   const original=window.fetch.bind(window);
   window.fetch=(input,options)=>{
    const url=new URL(input instanceof Request?input.url:String(input),location.href);
    if(/^https?:$/.test(url.protocol)&&url.origin!==location.origin){
     const signal=options?.signal||(input instanceof Request?input.signal:null);
     if(signal?.aborted)return Promise.reject(new DOMException("Aborted","AbortError"));
     return Promise.resolve(new Response("{}",{status:503,headers:{"content-type":"application/json"}}));
    }
    return original(input,options);
   };
  });
  // A synthetic, deterministic provider outage, not an actual external request.
  // Explicit CORS headers prevent WebKit from reporting the harness abort as
  // an uncaught cross-origin script error.
  await context.route(url=>url.origin!==new URL(host.base).origin,r=>{
   const request=r.request(),headers=request.headers();
   const cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS",
    "access-control-allow-headers":headers["access-control-request-headers"]||"content-type, accept"};
   return request.method()==="OPTIONS"?r.fulfill({status:204,headers:cors}):
    r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
  });
  const page=await context.newPage();page.setDefaultTimeout(17000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"#/list/gisa");
  await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
  await page.evaluate(()=>{
   const data=JSON.parse(localStorage.ec5),template=data.decks.gisa;
   for(let i=0;i<60;i++){
    const id="nav-library-"+i;
    data.decks[id]={...template,id,kind:"custom",name:"Navigation fixture "+String(i).padStart(2,"0"),opened:i+1,created:i+1,runs:[]};
   }
   localStorage.ec5=JSON.stringify(data);
  });
  await page.goto(host.base+"?navigation-fixture#/decks");
  const input=page.getByRole("searchbox",{name:"Search decks"});
  await input.fill("Navigation fixture");
  await page.locator("#dsort").selectOption("name");
  await page.getByRole("button",{name:/Show more decks/}).click();
  const tileIds=()=>page.locator("#dlist .dtile").evaluateAll(tiles=>tiles.map(tile=>tile.id));
  const expected=await tileIds();assert.equal(expected.length,48);
  const pane=()=>page.locator("#app > main.screen");
  const top=()=>pane().evaluate(node=>node.scrollTop);
  const layoutFrame=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
  await layoutFrame();
  await pane().evaluate(node=>{node.scrollTop=Math.min(2200,node.scrollHeight-node.clientHeight);});
  await layoutFrame();
  let offset=await top();assert(offset>1000);
  const historySize=()=>page.evaluate(()=>history.length);
  const initial=await historySize();
  const dock=async(key)=>{
   const before=await page.locator('#capnav.tabs a[href="#/'+key+'"]').evaluate(node=>{
    const top=document.querySelector("#app > main.screen").scrollTop;
    node.click();
    return top;
   });
   await page.waitForFunction(key=>location.hash==="#/"+key,key);
   return before;
  };
  for(const key of ["home","cards","tools"]){
   const departure=await dock(key);await dock("decks");
   await layoutFrame();
   console.log(JSON.stringify({engine,width,key,offset,departure,restored:await top()}));
   offset=departure;
   assert.equal(await input.inputValue(),"Navigation fixture","Library search survives destination switch");
   assert.equal(await page.locator("#dsort").inputValue(),"name");
   assert.deepEqual(await tileIds(),expected,"Previously loaded deck list is restored, not truncated");
   assert.equal(await top(),offset,"Exact Library scroll survives destination switch");
  }
  assert.equal(await historySize(),initial,"Tab and filter changes add no browser history");
  if(process.env.EVERCRAFT_NAV_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_NAV_SCREEN,scale:"css"});
  // A real new route pushes one entry; native Back/Forward retain the filtered Library.
  const href=await page.locator("#dt-nav-library-20 a.dt-hit").getAttribute("href");
  assert(href);
  offset=await page.locator("#dt-nav-library-20 a.dt-hit").evaluate(node=>{const y=document.querySelector("#app > main.screen").scrollTop;node.click();return y;});
  await page.waitForFunction(href=>location.hash===href,href);
  await page.goBack();await input.waitFor();await layoutFrame();
  assert.equal(await input.inputValue(),"Navigation fixture");assert.deepEqual(await tileIds(),expected);assert.equal(await top(),offset);
  await page.goForward();await page.waitForFunction(href=>location.hash===href,href);
  await page.goBack();await input.waitFor();await layoutFrame();
  assert.equal(await top(),offset);
  // Real filter edits still reset the page window.
  await input.fill("Navigation fixture 59");assert.equal((await tileIds()).length,1);
  await input.fill("Navigation fixture");assert.equal((await tileIds()).length,24);
  assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).filter(id=>id.startsWith("nav-library-")).length),60);
  assert.deepEqual(errors,[]);
  console.log(engine,width,"PASS Library query, order, loaded window, exact offset, Back/Forward, no history pollution and unchanged saved decks");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
