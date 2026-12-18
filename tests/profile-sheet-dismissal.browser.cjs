const assert=require("node:assert/strict"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
async function pull(target){
 await target.evaluate(el=>{
  const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+Math.min(10,r.height/2);
  for(const [type,dx] of [["touchstart",0],["touchmove",30],["touchmove",115],["touchend",115]]){
   const pt={identifier:4,clientX:x,clientY:y+dx},e=new Event(type,{bubbles:true,cancelable:true});
   Object.defineProperties(e,{touches:{value:type==="touchend"?[]:[pt]},changedTouches:{value:[pt]}});
   el.dispatchEvent(e);
  }
 });
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [w,h,installed] of [[320,568,false],[390,844,true],[667,360,true],[1440,900,false]]){
   const c=await browser.newContext({...((w>1000)?{hasTouch:true}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width:w,height:h},reducedMotion:installed?"no-preference":"reduce",serviceWorkers:"block"});
   try{
    await useLocalLibrary(c,"Profile sheet fixture",{profile:{bio:"Saved private fixture"}});
    if(installed)await c.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
    await c.addInitScript(()=>{
      let startup;
      Object.defineProperty(window,"EC5ProfileStartup",{
        configurable:true,get(){return startup},set(value){
          value.keys={banner:"local-fixture-only",avatar:"local-fixture-only"};startup=value;
        }
      });
      window.giphyTest={queries:[],aborted:0};
      const fallback=window.fetch.bind(window);
      window.fetch=(resource,options={})=>{
        const url=new URL(resource?.url||resource,location.href);
        if(url.hostname!=="api.giphy.com")return fallback(resource,options);
        const query=url.searchParams.get("q");
        if(!query)return Promise.resolve(new Response(JSON.stringify({data:[],pagination:{total_count:0}}),{headers:{"Content-Type":"application/json"}}));
        window.giphyTest.queries.push(query);
        return new Promise((resolve,reject)=>{
          options.signal?.addEventListener("abort",()=>{
            window.giphyTest.aborted++;
            reject(new DOMException("Fixture cancelled","AbortError"));
          },{once:true});
        });
      };
    });
    await c.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
    const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(12000);
    await p.goto(host.base+"#/profile");await p.getByRole("link",{name:"Edit Profile",exact:true}).tap();
    const bio=p.locator("#pfbio");await bio.fill("Unfinished profile text");await bio.blur();
    const disk=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).profile);
    const original=await disk();
    const button=p.getByRole("button",{name:"Edit banner",exact:true}),menu=p.getByRole("dialog",{name:"Banner",exact:true});
    await button.tap({position:{x:20,y:25}});await menu.waitFor();
    await menu.evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const close=menu.getByRole("button",{name:"Close",exact:true}),grip=menu.locator(".sheet-chrome .ec-pull-row");
    const measure=await close.evaluate(e=>{
     const s=getComputedStyle(e),box=e.getBoundingClientRect(),header=e.closest(".sheet-chrome"),title=header.querySelector("h3").getBoundingClientRect();
     return {right:header.getBoundingClientRect().right-box.right,w:box.width,h:box.height,hit:e.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),bg:s.backgroundColor,top:box.y<title.bottom&&box.bottom>title.y};
    });
    assert(measure.hit&&measure.top&&measure.right>=-1&&measure.w>=44&&measure.h>=44,JSON.stringify(measure));assert.equal(measure.bg,"rgba(0, 0, 0, 0)");
    await pull(menu.locator(".sheet-scroll"));assert(await menu.isVisible());
    await pull(grip);await menu.waitFor({state:"detached"});
    assert.equal(await bio.inputValue(),"Unfinished profile text");
    await button.tap({position:{x:20,y:25}});
    await menu.getByRole("button",{name:"Add from GIPHY",exact:true}).tap();
    const gif=p.getByRole("dialog",{name:"GIPHY banner",exact:true});await gif.waitFor();
    const input=gif.getByRole("searchbox");
    await input.fill("local pending search");
    await p.waitForFunction(()=>window.giphyTest.queries.includes("local pending search"));
    await input.blur();
    await gif.evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    if(process.env.EC_PROFILE_SHOTS)await p.screenshot({path:path.join(process.env.EC_PROFILE_SHOTS,(wk?"webkit":"chromium")+"-"+w+".png")});
    await gif.getByRole("button",{name:"Close",exact:true}).tap();await gif.waitFor({state:"detached"});
    assert.equal(await p.evaluate(()=>window.giphyTest.aborted),1);
    assert.equal(await bio.inputValue(),"Unfinished profile text");assert.deepEqual(await disk(),original);
    const photo=p.getByRole("button",{name:"Edit profile photo",exact:true});
    const photoMenu=p.getByRole("dialog",{name:"Profile photo",exact:true});
    await photo.tap();await photoMenu.waitFor();
    const photoClose=photoMenu.getByRole("button",{name:"Close",exact:true});
    assert(await photoClose.evaluate(e=>e.classList.contains("ec-sheet-close")));
    await photoClose.tap();await photoMenu.waitFor({state:"detached"});
    await photo.tap();await photoMenu.waitFor();
    await photoMenu.getByRole("button",{name:"Add from GIPHY (this device only)",exact:true}).tap();
    const pg=p.getByRole("dialog",{name:"GIPHY profile photo",exact:true});await pg.waitFor();
    await pg.getByRole("searchbox").fill("pending local avatar search");
    await p.waitForFunction(()=>window.giphyTest.queries.includes("pending local avatar search"));
    await pg.getByRole("searchbox").blur();
    await pg.getByRole("button",{name:"Close",exact:true}).tap();await pg.waitFor({state:"detached"});
    assert.equal(await p.evaluate(()=>window.giphyTest.aborted),2);
    assert.equal(await bio.inputValue(),"Unfinished profile text");assert.deepEqual(await disk(),original);
    await p.getByRole("link",{name:"Profile",exact:true}).tap();
    const guard=p.getByRole("dialog",{name:"Discard profile edits?",exact:true});
    await guard.waitFor();await guard.getByRole("button",{name:"Keep editing",exact:true}).tap();
    assert.equal(await bio.inputValue(),"Unfinished profile text");assert.deepEqual(errors,[]);
    console.log(wk?"webkit":"chromium",w,h,"shared unboxed close + actual sheet grip, no content-scroll dismissal or draft writes, dirty-edit guard PASS");
   }finally{await c.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
