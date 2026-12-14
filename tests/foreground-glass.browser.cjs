const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd()),wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],reducedMotion:"reduce",serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Header layers QA");
  await ctx.addInitScript(()=>{
   Object.defineProperty(navigator,"standalone",{value:true});
   document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sat","47px"));
  });
  await ctx.route(/^https?:\/\//,r=>{
   const u=new URL(r.request().url());
   if(u.origin===new URL(server.base).origin)return r.continue();
   return u.hostname==="cards.scryfall.io"?r.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"}):r.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(32000);const errors=[];p.on("pageerror",e=>errors.push(e.message));
  const shot=async name=>{if(process.env.EVERCRAFT_SHARPNESS_SHOTS)await p.screenshot({path:process.env.EVERCRAFT_SHARPNESS_SHOTS+"-"+name+".png"});};
  await p.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});await p.locator("#app>main.screen").waitFor();
  const navigate=async name=>p.evaluate(name=>new Promise(resolve=>{
   const hash="#/"+name;if(location.hash===hash){resolve();return;}
   addEventListener("hashchange",()=>queueMicrotask(resolve),{once:true});location.hash=hash;
  }),name);
  const layers=()=>p.evaluate(()=>{
   const app=document.getElementById("app"),node=app.querySelector(":scope > .primary-header-frost");
   return {count:app.querySelectorAll(".primary-header-frost").length,old:getComputedStyle(app,"::before").content,
     backdrop:node&&getComputedStyle(node).backdropFilter,height:node&&parseFloat(getComputedStyle(node).height),route:location.hash,css:[...document.styleSheets].map(s=>s.href),display:node&&getComputedStyle(node).display};
  });
  const expectFrost=async expected=>{
   if(expected)await p.waitForFunction(()=>getComputedStyle(document.querySelector("#app > .primary-header-frost")||document.body).backdropFilter?.includes("blur(16px)"),undefined,{polling:32,timeout:10000}).catch(()=>{});
   const x=await layers();
   assert.equal(x.old,"none");
   assert.equal(x.count,expected?1:0,JSON.stringify(x));
   if(expected){assert.match(x.backdrop,/blur\(16px\) saturate\(1\.08\)/,JSON.stringify(x));assert(x.height>54,JSON.stringify(x));}
  };
  const sharp=async locator=>assert.equal(await locator.evaluate(el=>{
   for(let n=el;n;n=n.parentElement)if(getComputedStyle(n).filter!=="none")return false;
   return true;
  }),true);
  for(const [name,primary] of [
   ["home",true],["decks",true],["tools",false],["cards",true],["new",true],
   ["profile",false],["settings",false],["help",false],["ask",false],["stack",false],["scan",false],
   ["deck/gisa",false],["list/gisa",false],["analysis/gisa",false],["upgrades/gisa",false]]){
   await navigate(name);await expectFrost(primary);
   if(primary){
    await sharp(p.locator("#app>.bar .bar-row"));
    const offset=await p.locator("#app>main.screen").evaluate(el=>{el.scrollTop=120;return el.scrollTop});
    await expectFrost(true);
    if(offset>4)await p.waitForFunction(()=>getComputedStyle(document.querySelector("#app > .primary-header-frost")).display==="block",undefined,{polling:32});
    else assert.equal((await layers()).display,"none","Empty/short pages stay charcoal until content scrolls");
   }
  }
  await navigate("home");await expectFrost(true);
  const bell=p.locator(".notify-bell"),sheet=p.getByRole("dialog",{name:"Notifications"});
  async function touchOpen(){
   await bell.evaluate(el=>{
    el.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerType:"touch",isPrimary:true,pointerId:11}));
    el.click();
   });
   await sheet.waitFor();await expectFrost(false);await sharp(sheet.locator(".grab"));
  }
  function swipeWithin(handle){
   const touch=(type,dy)=>{
    const p={identifier:12,clientX:180,clientY:70+dy};
    const e=new Event(type,{bubbles:true,cancelable:true});
    Object.defineProperties(e,{touches:{value:type==="touchend"?[]:[p]},changedTouches:{value:[p]}});
    handle.dispatchEvent(e);
   };
   touch("touchstart",0);touch("touchmove",48);touch("touchmove",156);touch("touchend",156);
  }
  for(let i=0;i<4;i++){
   await touchOpen();
   if(i===0)await shot("notifications");
   if(i%2===0)await sheet.locator(".grab").evaluate(swipeWithin);
   else await sheet.getByRole("button",{name:"Close notifications"}).evaluate(el=>el.click());
   await sheet.waitFor({state:"detached"});await expectFrost(true);
   assert.equal(await bell.evaluate(e=>getComputedStyle(e).outlineStyle),"none");
   if(i===0)await shot("home-after-notification-swipe");
  }
  await bell.press("Enter");
  await sheet.waitFor();await expectFrost(false);
  await p.keyboard.press("Escape");
  await sheet.waitFor({state:"detached"});await expectFrost(true);
  await bell.evaluate(e=>{if(e!==document.activeElement)throw Error("Keyboard focus was not restored");});
  assert.equal(await bell.evaluate(e=>getComputedStyle(e).outlineColor),"rgb(96, 165, 250)");
  await p.getByRole("button",{name:"Open menu"}).first().evaluate(el=>el.click());
  const drawer=p.locator(".drawer");await drawer.waitFor();await expectFrost(false);
  await drawer.getByRole("button",{name:"Close menu"}).evaluate(el=>el.click());
  await drawer.waitFor({state:"detached"});await expectFrost(true);
  await navigate("list/gisa");await expectFrost(false);
  await p.locator('[data-a="adder"]').first().evaluate(el=>el.click());
  const add=p.locator(".adder");await add.waitFor();await expectFrost(false);
  await sharp(add.locator("#add-title"));await sharp(add.locator(".ad-back"));await shot("add-cards");
  await add.locator(".ad-back").evaluate(el=>el.click());
  await add.waitFor({state:"detached"});
  const tile=p.getByRole("button",{name:/^Sol Ring.*open card detail/i}).first();
  await tile.evaluate(el=>el.click());
  const viewer=p.locator(".viewer"),photo=viewer.locator(".slot:not(.side) img.hi.on").first();
  await sharp(photo);await sharp(viewer.locator(".card-viewer-grip"));await expectFrost(false);
  await photo.evaluate(el=>el.click());
  const full=p.locator(".lb"),fullPhoto=full.locator(".lb-img").first();
  await sharp(fullPhoto);await sharp(full.locator(".card-viewer-grip"));await expectFrost(false);
  await shot("enlarged");
  await full.locator(".lb-x").evaluate(el=>el.click());await full.waitFor({state:"detached"});
  await viewer.locator(".v-close").evaluate(el=>el.click());await viewer.waitFor({state:"detached"});
  await navigate("home");await expectFrost(true);
  // A native dialog mounted below app markup is not part of the core sheet API.
  await p.evaluate(()=>{
    const d=document.createElement("dialog");d.id="qa-native-layer";
    d.setAttribute("aria-label","Fixture native overlay");
    d.innerHTML="<p>Native overlay fixture</p>";
    document.getElementById("app").append(d);d.showModal();
  });
  await p.waitForFunction(()=>!document.querySelector(".primary-header-frost"),undefined,{polling:32});
  await expectFrost(false);await sharp(p.locator("#qa-native-layer p"));
  await p.locator("#qa-native-layer").evaluate(d=>d.close());
  await p.waitForFunction(()=>!!document.querySelector(".primary-header-frost"),undefined,{polling:32});
  await expectFrost(true);
  await p.locator("#qa-native-layer").evaluate(d=>d.remove());
  await p.emulateMedia({reducedMotion:"no-preference"});
  await touchOpen();
  await sheet.getByRole("button",{name:"Close notifications"}).evaluate(el=>el.click());
  if(await sheet.count())await expectFrost(false);
  await sheet.waitFor({state:"detached"});await expectFrost(true);
  assert.equal(await bell.evaluate(e=>getComputedStyle(e).outlineStyle),"none");
  assert.deepEqual(errors,[]);
  console.log(wk?"WebKit":"Chromium","PASS: only four scrolling primary routes retain page frost, secondary routes and active portals detach it, viewer foreground sharp, swipe/tap bell without outline, accessible blue keyboard focus");
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
