const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const tinyPng=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAIUlEQVR4nGMUtU9mgIHzhTfgbCYGHACnBCOyUUTpwCkBAL30A5FA2FdoAAAAAElFTkSuQmCC","base64");
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
 for(const [width,height,installed] of [[320,568,true],[412,840,false],[667,360,true],[1440,900,false]]){
  const c=await browser.newContext({...(width>1000?{hasTouch:true}:devices[wk?"iPhone 13":"Pixel 7"]),
    viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(c,"Disposable crop QA",{profile:{bio:"Keep local profile notes."}});
   if(installed)await c.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
   const writes=[];
   await c.route("**/*",route=>{
     const req=route.request(),url=new URL(req.url());
     if(!["GET","HEAD","OPTIONS"].includes(req.method())){writes.push(url.pathname);return route.abort();}
     return url.origin===new URL(host.base).origin?route.continue():route.abort();
   });
   const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
   p.setDefaultTimeout(15000);
   await p.goto(host.base+"#/profile",{waitUntil:"domcontentloaded"});
   await p.getByRole("link",{name:"Edit Profile",exact:true}).tap();
   const bannerBtn=p.getByRole("button",{name:"Edit banner",exact:true});
   const stored=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).profile);
   const before=await stored();
   await bannerBtn.tap({position:{x:20,y:25}});
   const menu=p.getByRole("dialog",{name:"Banner",exact:true});
   await menu.waitFor();
   const choose=p.waitForEvent("filechooser");
   await menu.getByRole("button",{name:"Upload image",exact:true}).tap();
   const chooser=await choose;
   await chooser.setFiles({name:"disposable-banner.png",mimeType:"image/png",buffer:tinyPng});
   const frame=p.getByRole("group",{name:"Position banner",exact:true}), controls=p.locator("#pf-crop-controls");
   await frame.waitFor();
   const paint=async label=>{
     const el=controls.getByRole("button",{name:label,exact:true});
     await el.scrollIntoViewIfNeeded();
     return el.evaluate(button=>{
       const css=getComputedStyle(button),b=button.getBoundingClientRect();
       return {cls:button.className,bg:css.backgroundColor,border:css.borderTopColor,text:css.color,height:b.height,width:b.width,
         hit:button.contains(document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2))};
     });
   };
   const check=[await paint("Done"),await paint("Reset crop")];
   console.log(wk?"WebKit":"Chromium",width,height,JSON.stringify(check));
   for(const t of check)assert(t.width>=44&&t.height>=44&&t.hit,"crop controls remain reachable");
     assert.deepEqual(check.map(x=>[x.cls,x.bg,x.text]),[
       ["btn ec-action ec-action--primary grow","rgb(31, 31, 31)","rgb(243, 239, 231)"],
       ["btn ec-action ec-action--secondary grow","rgb(31, 31, 31)","rgb(243, 239, 231)"]]);
   const getCrop=()=>p.locator("#profile-media .profile-banner").evaluate(el=>["x","y","zoom"].map(k=>el.style.getPropertyValue("--banner-"+k)));
   assert.deepEqual(await getCrop(),["50%","50%","1"]);
   const zoom=p.getByRole("slider",{name:"Zoom"});
   const setZoom=s=>zoom.evaluate((input,value)=>{
     input.value=value;
     input.dispatchEvent(new Event("input",{bubbles:true}));
   },s);
   await frame.press("ArrowRight");
   await frame.press("ArrowUp");
   await setZoom("1.65");
   assert.deepEqual(await getCrop(),["55%","45%","1.65"]);
   assert.deepEqual(await stored(),before);
   await controls.getByRole("button",{name:"Reset crop",exact:true}).tap();
   assert.deepEqual(await getCrop(),["50%","50%","1"]);
   assert(await controls.isVisible());
   await frame.press("ArrowLeft");
   await setZoom("1.4");
   await controls.getByRole("button",{name:"Done",exact:true}).tap();
   await controls.waitFor({state:"hidden"});
   assert(await bannerBtn.evaluate(e=>document.activeElement===e),"Done restores Edit banner focus");
   assert.deepEqual(await getCrop(),["45%","50%","1.4"]);
   assert.deepEqual(await stored(),before,"Done stages the crop but does not save the image or profile");
   const save=p.getByRole("button",{name:"Save changes",exact:true});
   await save.tap();
   await p.waitForFunction(()=>JSON.parse(localStorage.ec5).profile.banner?.startsWith("data:image/jpeg;"));
   const saved=await stored();
   assert.deepEqual(saved.bannerCrop,{x:45,y:50,zoom:1.4});
   assert.equal(saved.bio,before.bio);
   await p.reload({waitUntil:"domcontentloaded"});
   await p.getByRole("button",{name:"Edit banner",exact:true}).waitFor();
   assert.deepEqual(await getCrop(),["45%","50%","1.4"]);
   assert.deepEqual(await stored(),saved);
   assert.deepEqual(writes,[]);
   assert.deepEqual(errors,[]);
   console.log(wk?"WebKit":"Chromium",width,height,"local image preview, Reset/Done, explicit save and reload PASS");
  }finally{await c.close()}
 }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
