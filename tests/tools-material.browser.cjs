const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/local-deny-proxy.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString()):bytes});
 const denied=await localDenyProxy(),proxy={...denied.proxy,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
 for(const width of [320,390,430]){
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Tools workspace QA");
  await ctx.route(u=>u.origin!==new URL(host.base).origin,route=>{
   if(new URL(route.request().url()).hostname==="api.scryfall.com")
    return route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",status:404,details:"Local fixture: no additional printing"}});
   return route.abort();
  });
  const p=await ctx.newPage(),errs=[];p.on("pageerror",e=>errs.push(e.message));p.setDefaultTimeout(11500);
  const open=async()=>{await p.goto(host.base+"#/tools");await p.getByRole("heading",{name:"Forge",exact:true}).waitFor()};
  await open();
  const hub=p.locator(".tools-hub"),tiles=hub.locator(".tools-tile");
  assert.equal(await tiles.count(),3);
  const numbers=await hub.evaluate(el=>{
   const art=el.querySelector(".tools-original-art img");
   return {inner:el.clientHeight,scroll:el.scrollHeight,overflow:el.scrollWidth-el.clientWidth,
     src:art?.getAttribute("src"),colors:[...el.querySelectorAll(".tools-tile")].map(x=>[getComputedStyle(x).backgroundImage,x.getBoundingClientRect().height])};
  });
  assert.equal(numbers.overflow,0);
  assert.ok(numbers.src&&/dwarven-citadel-(?:888|1290|1674)\.webp$/.test(numbers.src),JSON.stringify(numbers));
  assert.ok(numbers.colors.every(([gradient,height])=>gradient==="none"&&height>=44));
  const footer=hub.locator(".evercraft-footer");
  assert.equal(await footer.count(),1);
  assert.equal(await footer.getByRole("link",{name:"Legal & Credits"}).getAttribute("href"),"./privacy.html#artwork-credits");
  assert.match(await hub.locator(".evercraft-page-notices").innerText(),/unofficial Fan Content/);
  if(process.env.EVERCRAFT_TOOLS_SHOTS&&width===390)await p.screenshot({path:process.env.EVERCRAFT_TOOLS_SHOTS+"/"+(wk?"webkit":"chromium")+".png"});
  for(const [label,path,selector] of [
   ["Card Price Scanner","scan","#scango"],
   ["Ask a Rules Question","ask","textarea.rq"],
   ["Build the Stack","stack",".tool-workspace-stack #rbody"],
  ]){
   await hub.getByRole("link",{name:label,exact:true}).tap();
   await p.waitForURL("**/#/tools/"+path);
   await p.locator(selector).waitFor();
   const back=p.locator(".bar").getByRole("link",{name:"Forge",exact:true});
   assert.equal(await back.getAttribute("href"),"#/tools");
   await back.tap();
   await p.getByRole("heading",{name:"Forge",exact:true}).waitFor();
   await p.goto(host.base+"#/tools/"+path);
   await p.locator(selector).waitFor();
   const focusRow=p.locator(".tool-workspace");
   assert.equal(await focusRow.evaluate(el=>el.scrollWidth-el.clientWidth),0);
   assert.equal(await focusRow.locator(".evercraft-footer").count(),path==="scan"?0:1);
   if(path==="scan")await focusRow.locator(".scanner-source").getByRole("link",{name:"Scryfall"}).waitFor();
   await open();
  }
  assert.deepEqual(errs,[]);
  console.log((wk?"WebKit":"Chromium")+" "+width+": unchanged Forge art, neutral material, credits and all 3 workspaces PASS "+numbers.inner+"/"+numbers.scroll);
  await ctx.close();
 }
 }finally{await browser.close();await denied.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
