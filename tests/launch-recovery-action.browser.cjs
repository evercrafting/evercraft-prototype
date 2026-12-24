const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,height,withoutStyles] of [[320,568,true],[412,840,false],[667,360,true],[1440,900,false]]){
   const c=await browser.newContext({...(width>1000?{hasTouch:true}:devices[wk?"iPhone 13":"Pixel 7"]),
     viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(c,"Disposable launch fixture");
    await c.addInitScript(()=>{Object.defineProperty(navigator,"standalone",{configurable:true,value:true});});
    const blocked=[],writes=[];
    let outage=true;
    await c.route("**/*",r=>{
      const req=r.request(),u=new URL(req.url());
      if(!["GET","HEAD","OPTIONS"].includes(req.method())){writes.push(u.pathname);return r.abort();}
      if(u.origin!==new URL(host.base).origin)return r.abort();
      if(outage&&(u.pathname==="/app.js"||u.pathname==="/installed-social/auth/bootstrap.mjs"||
        withoutStyles&&u.pathname==="/styles.css")){blocked.push(u.pathname);return r.abort();}
      return r.continue();
    });
    const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(15000);
    const reload=p.getByRole("button",{name:"Reload EverCraft",exact:true});
    await p.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
    assert.equal(await reload.isVisible(),false,"while opening, no premature recovery action");
    assert.equal(await p.locator("#evercraft-launch-check").isVisible(),false,"no normal-opening interstitial even when bootstrap cannot load");
    assert.equal(await p.locator("#evercraft-launch-check [role=status]").textContent(),"","normal launch status is silent");
    await reload.waitFor();
    await p.getByText("EverCraft is taking longer to reopen.",{exact:true}).waitFor();
    assert(await p.locator("html").getAttribute("data-evercraft-recovery")!==null);
    assert.equal(await p.getByRole("heading",{name:"Home",exact:true}).count(),0);
    assert(blocked.includes("/app.js")&&blocked.includes("/installed-social/auth/bootstrap.mjs"));
    assert.equal(blocked.includes("/styles.css"),withoutStyles);
    const paint=await reload.evaluate(e=>{
      const s=getComputedStyle(e),b=e.getBoundingClientRect(),root=getComputedStyle(document.documentElement);
      return {bg:s.backgroundColor,border:s.borderTopColor,text:s.color,width:b.width,height:b.height,
        shared:root.getPropertyValue("--ec-graphite-action").trim(),
        hit:e.contains(document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2))};
    });
    console.log(wk?"WebKit":"Chromium",width,height,withoutStyles?"inline only":"styles present",JSON.stringify(paint));
    assert(paint.hit&&paint.width>=44);
    assert.equal(paint.bg,"rgb(31, 31, 31)");
    assert.equal(paint.border,"rgb(71, 71, 71)");
    assert.equal(paint.text,"rgb(243, 239, 231)");
    assert(paint.height>=44);
    assert.equal(paint.shared,withoutStyles?"":"#1f1f1f");
    const raw=await p.evaluate(()=>localStorage.getItem("ec5"));
    assert.match(raw,/Disposable launch fixture/);
    outage=false;
    await reload.tap();
    await p.getByRole("heading",{name:"Home",exact:true}).waitFor();
    assert.equal(await reload.isVisible(),false,"successful retry retires the recovery UI");
    assert.equal(await p.locator("html").getAttribute("data-evercraft-recovery"),null);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).session.name),"Disposable launch fixture");
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    console.log(wk?"WebKit":"Chromium",width,height,"classic shell fallback and real named recovery reload PASS");
   }finally{await c.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
