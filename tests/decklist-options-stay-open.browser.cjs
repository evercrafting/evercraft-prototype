// Decklist options stays open after choosing Grid/List, Group by or Sort by, applies each
// change live behind the sheet, glides the Grid/List pill, animates the chosen check mark,
// closes only via X / swipe down / outside tap, and no longer offers Advanced Search.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"/workspace/qa-live-verification/node_modules/playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const pillX=page=>page.evaluate(()=>{const p=document.querySelector(".decklist-option-view > .ec-seg-indicator");return p?new DOMMatrixReadOnly(getComputedStyle(p).transform).m41:null;});
const samplePill=page=>page.evaluate(()=>new Promise(res=>{const o=[],t0=performance.now();const tick=()=>{const p=document.querySelector(".decklist-option-view > .ec-seg-indicator");if(p)o.push(new DOMMatrixReadOnly(getComputedStyle(p).transform).m41);if(performance.now()-t0<800)requestAnimationFrame(tick);else res(o);};tick();}));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const reduced of [false,true]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:reduced?"reduce":"no-preference"});
   await useLocalLibrary(ctx,"Decklist options QA");
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
   await page.goto(host.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
   const main=page.locator("#listmain");
   const trigger=main.getByRole("button",{name:"Decklist options",exact:true});
   await trigger.waitFor({timeout:30000});
   const dialog=page.getByRole("dialog",{name:"Decklist options"});
   const open=async()=>{await trigger.tap();await dialog.waitFor();await page.waitForTimeout(reduced?100:600);};
   const stays=async label=>{await page.waitForTimeout(450);assert.equal(await dialog.count(),1,label+": the sheet stays open");assert.equal(await dialog.getAttribute("data-dismissing"),null,label+": the sheet is not dismissing");};
   const prefs=()=>page.evaluate(()=>{const p=JSON.parse(localStorage.ec5).prefs;return {layout:p.decklistLayout||"grid",group:p.decklistGroup,sort:p.decklistSort};});
   await open();
   assert.equal(await dialog.getByRole("button",{name:"Advanced Search",exact:true}).count(),0,"Advanced Search is removed from Decklist options");
   assert.equal(await dialog.locator('[data-a="decklist-advanced"],.decklist-advanced-entry').count(),0,"no Advanced Search entry remains");

   // Grid/List: sheet stays open, layout applies live, pill glides.
   await page.waitForTimeout(300);
   const x0=await pillX(page);
   await page.waitForTimeout(300);
   const samples=samplePill(page);
   await dialog.locator('.decklist-option-view [data-v="list"]').tap();
   const s=await samples;
   await stays("Grid/List");
   await main.locator('xpath=self::*[@data-decklist-layout="list"]').waitFor();
   assert.equal((await prefs()).layout,"list","List is saved");
   assert.equal(await dialog.locator('.decklist-option-view [data-v="list"]').getAttribute("aria-pressed"),"true");
   assert.equal(await dialog.locator('.decklist-option-view [data-v="list"] > span').count(),1,"List carries the selected check");
   assert.equal(await dialog.locator('.decklist-option-view [data-v="grid"] > span').count(),0,"Grid no longer shows the selected check");
   const x1=await pillX(page);
   const mid=s.filter(x=>x>Math.min(x0,x1)+2&&x<Math.max(x0,x1)-2).length;
   assert.ok(Math.abs(x1-x0)>4,"Grid/List pill moved");
   // WebKit samples animation frames sparsely, so there the glide is proven by the pill's transition.
   const dur=await page.locator(".decklist-option-view > .ec-seg-indicator").evaluate(el=>getComputedStyle(el).transitionDuration);
   if(reduced){assert.ok(mid<=1,"Reduce Motion moves the Grid/List pill instantly, frames="+mid);assert.match(dur,/^0s(, 0s)*$/,"Reduce Motion pill has no transition: "+dur);}
   else{assert.match(dur,/0\.22s/,"Grid/List pill uses the sliding transition: "+dur);assert.ok(wk||mid>=2,"Grid/List pill glides through intermediate positions, frames="+mid+" x0="+x0+" x1="+x1+" "+[...new Set(s.map(v=>+v.toFixed(1)))].join(","));}
   // Tapping the selected view again keeps the sheet open.
   await dialog.locator('.decklist-option-view [data-v="list"]').tap();await stays("Grid/List reselect");

   // Group by: sheet stays open, sections regroup live, check scales in.
   const sectionsBefore=await page.locator("#jump [data-jump]").evaluateAll(n=>n.map(b=>b.dataset.jump).join("|"));
   const group=dialog.getByRole("group",{name:"Group by"});
   const groupChoice=group.locator('button[aria-pressed="false"]:not([disabled])').first();
   const groupName=(await groupChoice.innerText()).trim();
   await groupChoice.tap();await stays("Group by");
   const mark=group.locator('button[aria-pressed="true"] > span[aria-hidden]');
   assert.equal(await mark.count(),1,"chosen Group by option shows the check");
   const anim=await mark.evaluate(el=>getComputedStyle(el).animationName);
   if(reduced)assert.equal(anim,"none","Reduce Motion shows the check instantly");
   else assert.equal(anim,"decklist-option-check-in","chosen check animates in");
   await page.waitForTimeout(400);
   const sectionsAfter=await page.locator("#jump [data-jump]").evaluateAll(n=>n.map(b=>b.dataset.jump).join("|"));
   assert.notEqual(sectionsAfter,sectionsBefore,"Group by "+groupName+" regroups the Decklist live");

   // Sort by: sheet stays open, order changes live.
   const orderBefore=await page.locator("#decklist-results .gc").evaluateAll(n=>n.map(c=>c.id).join("|"));
   const sort=dialog.getByRole("group",{name:"Sort by"});
   await sort.getByRole("button",{name:"Price",exact:true}).tap();await stays("Sort by");
   assert.equal((await prefs()).sort,"price","Sort by Price is saved");
   assert.equal(await sort.locator('button[aria-pressed="true"]').innerText().then(t=>t.replace("✓","").trim()),"Price");
   await page.waitForTimeout(400);
   assert.notEqual(await page.locator("#decklist-results .gc").evaluateAll(n=>n.map(c=>c.id).join("|")),orderBefore,"Sort by reorders the Decklist live");
   if(process.env.EVERCRAFT_SHOT)await page.screenshot({path:process.env.EVERCRAFT_SHOT+"/"+(wk?"webkit":"chromium")+(reduced?"-reduce":"")+"-options-open.png"});

   // Back to Grid in the same visit.
   await dialog.locator('.decklist-option-view [data-v="grid"]').tap();await stays("List/Grid");
   await main.locator('xpath=self::*[@data-decklist-layout="grid"]').waitFor();

   // Closes via X.
   await dialog.getByRole("button",{name:"Close",exact:true}).click();await dialog.waitFor({state:"detached"});
   // Closes via outside tap.
   await open();
   const box=await dialog.boundingBox();
   assert.ok(box.y>20,"sheet leaves room above to tap outside");
   if(wk)await page.locator(".sheet-bg").dispatchEvent("click");
   else await page.touchscreen.tap(box.x+box.width/2,Math.max(4,box.y/2));
   await dialog.waitFor({state:"detached"});
   // Closes via swipe down on the grip.
   await open();
   await dialog.locator(".ec-pull-row").evaluate(async node=>{
     const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
     const fire=(type,n,done)=>{const touch={identifier:81,clientX:x,clientY:y+n};const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:done?[]:[touch]},changedTouches:{value:[touch]}});node.dispatchEvent(e);};
     fire("touchstart",0,false);fire("touchmove",60,false);await new Promise(requestAnimationFrame);fire("touchmove",130,false);await new Promise(requestAnimationFrame);fire("touchend",130,true);
   });
   await dialog.waitFor({state:"detached"});

   // Choosing a verified printing still works from the card menu.
   const card=main.locator("#decklist-results .gc>.open").first();
   await card.focus();await page.keyboard.press("Shift+F10");
   const menu=page.getByRole("dialog").filter({hasText:"Change printing or finish"});
   await menu.waitFor();
   await menu.getByRole("button",{name:"Change printing or finish"}).click();
   await page.getByRole("heading",{name:"Choose a printing"}).waitFor();
   await page.keyboard.press("Escape");
   assert.deepEqual(errors,[]);
   console.log("PASS",wk?"webkit":"chromium",reduced?"reduce":"motion","pill",x0,"->",x1,"mid",mid,"group",groupName);
   await ctx.close();
  }
 } finally {await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exit(1)});
