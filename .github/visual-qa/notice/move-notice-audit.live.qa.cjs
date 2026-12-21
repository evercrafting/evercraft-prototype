const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const origin=process.env.EVERCRAFT_TEST_URL,engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(origin));
(async()=>{
 const wk=engine==="webkit",b=await (wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{for(const width of [320,390,920,1440]){
 const ctx=await b.newContext({...devices[width>=920?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:width>=920?900:844},serviceWorkers:"block",reducedMotion:"reduce"});
 await useLocalLibrary(ctx,"Migration invitation QA",{decks:{}});
 const rootUrl=new URL(origin),root=process.cwd();
 await ctx.route("**/*",r=>{const req=r.request(),u=new URL(req.url());
  if(req.method()!=="GET")return r.abort();
  if(u.hostname==="api.scryfall.com"&&u.pathname.startsWith("/cards/"))return r.fulfill({status:503,contentType:"application/json",headers:{"access-control-allow-origin":"*"},json:{object:"error",code:"service_unavailable",details:"Isolated notice QA: external card service unavailable"}});
  if(u.hostname==="cards.scryfall.io")return r.abort();
  if(rootUrl.hostname==="evercrafting.github.io"&&u.href==="https://joinevercraft.com/manifest.webmanifest")return r.continue();
  if(u.origin!==rootUrl.origin||!u.pathname.startsWith(rootUrl.pathname))return r.abort();
  let name=u.pathname.slice(rootUrl.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";
  const file=path.resolve(root,name);return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.continue():r.abort();
 });
 const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"#/decks",{waitUntil:"domcontentloaded"});
 const notice=page.getByRole("region",{name:"EverCraft address"});
 await notice.waitFor({timeout:12000});
 const rect=()=>notice.evaluate(el=>{const rect=n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return {x:r.x,y:r.y,w:r.width,h:r.height,bg:s.backgroundColor,edge:s.borderTopColor,left:s.borderLeftColor,radius:s.borderRadius,fg:s.color,scroll:n.scrollWidth>n.clientWidth+1}};return {box:rect(el),controls:[...el.querySelectorAll("a,button")].map(rect),bottom:getComputedStyle(el).bottom,dock:document.querySelector("#dock")?.getBoundingClientRect().top,text:el.innerText,href:el.querySelector("a").href}});
 const before=await rect();console.log(engine,width,origin,"BEFORE",JSON.stringify(before));
 const dir=process.env.EVERCRAFT_QA_SHOTS;const shot=async tag=>{if(dir)await page.screenshot({path:path.join(dir,engine+"-"+width+"-"+tag+".png")})};
 await shot("before");
 // Visual comparison only. No product event, storage, layout, link, or behavior replaced.
 await notice.evaluate(el=>{
   el.style.background="var(--ec-tonal-popover,#27282a)";
   el.style.borderColor="transparent";
   el.style.color="var(--text,#f3efe7)";
   const [go,later]=el.querySelectorAll("a,button");
   go.style.background="var(--ec-tonal-control-active,#38393b)";go.style.color="var(--text,#f3efe7)";
   later.style.background="var(--ec-tonal-control,#292a2c)";later.style.borderColor="transparent";
 });
 await page.addStyleTag({content:"#ec-move-notice :is(a,button):focus-visible{outline:2px solid var(--chrome-accent,#e8e2d7);outline-offset:-2px}"});
 const after=await rect();console.log(engine,width,origin,"AFTER",JSON.stringify(after));
 for(const key of ["x","y","w","h"])assert(Math.abs(before.box[key]-after.box[key])<1,"No notice repositioning: "+key);
 assert.equal(after.text,before.text);assert.equal(after.href,before.href);assert.equal(after.bottom,before.bottom);
 assert.equal(after.box.bg,"rgb(39, 40, 42)");assert.equal(after.box.edge,"rgba(0, 0, 0, 0)");assert.equal(after.box.left,"rgba(0, 0, 0, 0)");
 assert(after.controls.every((r,i)=>r.w>=44&&r.h>=44&&!r.scroll&&["x","y","w","h"].every(k=>Math.abs(r[k]-before.controls[i][k])<1)));
 assert.equal(after.controls[0].bg,"rgb(56, 57, 59)");assert.equal(after.controls[1].bg,"rgb(41, 42, 44)");
 assert(!after.box.scroll&&after.box.x>=0&&after.box.x+after.box.w<=width+1);
 if(after.dock!=null&&after.dock>0)assert(after.box.y+after.box.h<=after.dock+1,"No dock overlap");
 await shot("after");
 // Genuine dismiss path, no forced interaction. Verify persistence and unchanged deck data.
 const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
 await page.keyboard.press("Tab");await notice.locator("a").focus();
 const focus=await notice.locator("a").evaluate(el=>({focused:document.activeElement===el,outline:getComputedStyle(el).outlineWidth}));
 assert(focus.focused&&focus.outline==="2px",JSON.stringify(focus));
 await shot("focus");
 const later=notice.getByRole("button",{name:"Not now",exact:true});if(width>=920)await later.click();else await later.tap();await notice.waitFor({state:"detached"});
 assert(await page.evaluate(()=>Date.now()-Number(localStorage.getItem("evercraft:move:v1:notice-dismissed"))<60000));
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks),saved);
 await page.reload({waitUntil:"domcontentloaded"});await page.waitForTimeout(3200);assert.equal(await notice.count(),0);
 assert.deepEqual(errors,[]);await ctx.close();console.log(engine,width,origin,"actual invitation before/after geometry, focus and real dismissal PASS");
 }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});