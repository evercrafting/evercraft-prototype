const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const isWK=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const site=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name!=="/index.html"?bytes:Buffer.from(bytes.toString().replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi,""))});
 const browser=isWK?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
  for(const [width,motion] of [[320,"no-preference"],[390,"no-preference"],[430,"no-preference"],[390,"reduce"]]){
   const ctx=await browser.newContext({...devices[isWK?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:motion,serviceWorkers:"block"});
   await useLocalLibrary(ctx,"Caption fixture");
   await ctx.route(url=>url.origin!==new URL(site.base).origin,route=>route.abort());
   await ctx.addInitScript(()=>{
    window.captionAnimation=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,opts){
     if(this.matches(".magic-original-art .magic-kicker,.magic-original-art #cards-title"))
      window.captionAnimation.push({match:this.id||this.className,frames,opts});
     return animate.call(this,frames,opts);
    };
   });
   const page=await ctx.newPage();
   await page.goto(site.base+"#/new/previews",{waitUntil:"domcontentloaded"});
   const title=page.getByRole("heading",{name:"New Releases",exact:true});
   const search=page.getByRole("searchbox",{name:"Search new releases"});
   await title.waitFor();
   const art=await title.evaluate(node=>{
    const image=node.closest(".primary-five-banner").querySelector("img"),a=image.getBoundingClientRect(),r=node.getBoundingClientRect();
    return {bounds:[a.x,a.y,a.width,a.height],bottom:a.bottom-r.bottom,left:r.left-a.left,filter:getComputedStyle(image).filter,
     fit:getComputedStyle(image).objectFit,hidden:!!node.closest('[aria-hidden="true"]')};
   });
   assert(art.bounds[2]===width&&Math.abs(art.bounds[3]-Math.max(210,Math.min(360,width*.55)))<1.5&&art.bottom>=9&&art.bottom<=20&&art.left>=12&&art.left<22&&!art.hidden);
   assert.equal(art.fit,"cover");assert.equal(art.filter,"none");
   const initial=await page.evaluate(()=>captionAnimation),count=motion==="reduce"?0:2;
   assert.equal(initial.length,count);
   if(count){
     assert(initial.some(a=>a.match==="magic-kicker"&&a.opts.duration===340&&a.frames[0].transform==="translateY(5px)"));
     assert(initial.some(a=>a.match==="cards-title"&&a.opts.duration===300&&a.frames[0].opacity===.9));
   }
   const reminder=page.locator(".magic-reminder-manager > summary");
   await reminder.tap();
   const toggle=page.getByRole("switch",{name:"Magic release reminders"});
   await toggle.waitFor();
   await toggle.tap();
   assert.equal(await toggle.isChecked(),false);
   await toggle.tap();
   assert.equal(await toggle.isChecked(),true);
   await reminder.tap();
   await search.tap();
   await search.fill("Doom");
   await search.fill("");
   await page.getByRole("tab",{name:"Secret Lair"}).tap();
   await page.locator("[data-release-id='secret_lair:doomsdrop']").waitFor();
   assert.equal(await page.evaluate(()=>captionAnimation.length),count,"Filters and tabs never replay entry motion");
   assert.deepEqual(await title.evaluate(el=>{const r=el.closest(".primary-five-banner").querySelector("img").getBoundingClientRect();return [r.x,r.y,r.width,r.height]}),art.bounds);
   if(process.env.EVERCRAFT_CAPTION_SCREEN&&motion!=="reduce") await page.screenshot({path:process.env.EVERCRAFT_CAPTION_SCREEN+"-"+width+".png"});
   await ctx.close();
   console.log(isWK?"webkit":"chromium",width,motion,"Voyager compact cinematic, caption, entry-only eyebrow animation, search, reminders, tabs: PASS");
  }
 }finally{await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
