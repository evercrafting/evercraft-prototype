const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const width=+process.env.EVERCRAFT_QA_WIDTH||390;
const tonal="rgb(31, 31, 31)",active="rgb(44, 44, 44)",clear="rgba(0, 0, 0, 0)",focusColor="rgb(222, 223, 225)";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[width>=768?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Shared utility controls QA");
   await ctx.route("**/*",r=>{
    const req=r.request(),u=new URL(req.url()),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    if(req.method()==="GET"&&u.origin===new URL(host.base).origin)return r.continue();
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")return r.fulfill({status:200,contentType:"application/json",headers:cors,path:path.join(process.cwd(),"data/commander-artwork.json")});
    if(req.method()==="POST"&&u.origin==="https://api.scryfall.com"&&u.pathname==="/cards/collection"){
      const v=req.postDataJSON();return r.fulfill({json:{object:"list",data:[],not_found:v?.identifiers||[]},headers:cors});
    }
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(18000);
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   const output=process.env.EC_UTILITY_SHOTS;
   const shot=async name=>{if(output){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,width+"-"+name+".png"),animations:"disabled",scale:"css"})}};
   const paint=async locator=>locator.evaluate(el=>{
    const s=getComputedStyle(el),r=el.getBoundingClientRect(),icon=el.querySelector("svg")?.getBoundingClientRect();
    return {bg:s.backgroundColor,border:s.borderTopColor,bottom:s.borderBottomColor,radius:s.borderTopLeftRadius,w:r.width,h:r.height,x:r.x,y:r.y,font:s.fontSize,color:s.color,shadow:s.boxShadow,overflow:el.scrollWidth>el.clientWidth+1,icon:icon?[icon.width,icon.height]:null};
   });
   const controls=(root,selector)=>root.locator(selector);
   const paintAll=async locator=>Promise.all((await locator.all()).map(paint));
   const checkUtility=async(locator,name)=>{
    const m=await paint(locator);assert.equal(m.bg,tonal,name);assert.equal(m.border,clear,name);assert.equal(m.radius,"12px",name);assert(m.h>=44&&!m.overflow,name+" touch target/overflow "+JSON.stringify(m));assert.equal(m.shadow,"none",name);if(m.icon)assert.deepEqual(m.icon,[18,18],name);
   };
   const checkFocus=async(locator,name,visual=locator)=>{
    await locator.focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");
    assert(await locator.evaluate(n=>n===document.activeElement && n.matches(":focus-visible")),name+" keyboard focus");
    const m=await visual.evaluate(n=>{const s=getComputedStyle(n);return [s.outlineStyle,s.outlineWidth,s.outlineColor]});
    assert.deepEqual(m,["solid","2px",new URL(page.url()).hash.startsWith("#/list/")?"rgb(142, 194, 230)":focusColor],name+" visible outline");await locator.blur();
   };
   // The visible trigger is app-owned; the original select still owns the
   // values and normal change handlers. Exercise keyboard and touch modality.
   const checkNativeTrigger=async(locator,visual=locator)=>{
    const button=page.locator("#"+await locator.getAttribute("id")+"-trigger");
    await button.focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");
    const focus=()=>button.evaluate(el=>{const s=getComputedStyle(el);return [s.outlineStyle,s.outlineWidth]});
    assert(await button.evaluate(el=>el.matches(":focus-visible")),"keyboard focus");
    assert.deepEqual(await focus(),["solid","2px"],"keyboard ring retained");
    const before=await paint(visual);
    await button.dispatchEvent("pointerdown",{pointerType:"touch",isPrimary:true,button:0});
    assert.deepEqual(await focus(),["none","0px"],"touch ring suppressed without blurring");
    assert(await button.evaluate(el=>el===document.activeElement),"picker stays focused");
    assert.equal(await button.evaluate(el=>getComputedStyle(el).touchAction),"manipulation");
    assert.deepEqual(await paint(visual),before,"touch paint and geometry unchanged");
    await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");
    assert.deepEqual(await focus(),["solid","2px"],"keyboard ring restored");
    await button.blur();
    await page.emulateMedia({reducedMotion:"no-preference"});
    const pulse=await button.evaluate(el=>{
      const face=el.parentElement.querySelector(".sortsel")||el.parentElement.querySelector("select");
      el.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerType:"touch",isPrimary:true,button:0}));
      const motion=face.getAnimations().find(a=>a.effect?.getKeyframes().some(frame=>parseFloat(frame.scale)===.96));
      return motion?motion.effect.getKeyframes().map(frame=>parseFloat(frame.scale)):null;
    });
    assert.deepEqual(pulse,[1,.96,1],"touch starts the independent scale-and-return");
    await visual.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
    for(let i=0;i<6;i++){
      await button.click();
      assert.equal(await button.getAttribute("aria-expanded"),"true");
      await page.locator(".ec-instant-picker-shield").click({position:{x:8,y:8}});
      assert.equal(await button.getAttribute("aria-expanded"),"false");
      assert.equal(await page.locator(".ec-instant-picker-shield:not([hidden])").count(),0);
    }
    await page.emulateMedia({reducedMotion:"reduce"});
   };
   async function compare(name,targets,verify){
    const computed=await Promise.all(targets.map(paintAll));
    for(const items of computed)for(const m of items)assert(m.w>0&&m.h>0,name+" visible control");
    await shot(name);await verify();
    console.log(name,JSON.stringify(computed));
   }
   await page.goto(host.base+"#/list/gisa");
   const trigger=page.getByRole("button",{name:"Decklist options",exact:true}),dialog=page.getByRole("dialog",{name:"Decklist options"});
   const searchMode=page.locator("#deck-search-mode");
   await searchMode.waitFor();await checkNativeTrigger(searchMode);
   for(const value of ["find","add","find","add"]){
    await searchMode.selectOption(value);
    assert.equal(await searchMode.inputValue(),value);
    assert.equal(await page.locator("#deck-quick-query").getAttribute("placeholder"),value==="find"?"Find in Deck":"Search cards");
   }
   await page.locator("#deck-quick-query").blur();
   const beforeCards=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
   await trigger.click();await dialog.waitFor();
   const advanced=dialog.locator(".decklist-advanced-entry"),track=dialog.locator(".decklist-option-view"),segs=track.locator("button"),rows=dialog.locator(".decklist-option-rows button"),footer=dialog.locator(".decklist-option-footer .btn");
   await compare("decklist-options",[advanced,track,segs,rows,footer],async()=>{
    await checkUtility(advanced,"advanced search");for(const b of await footer.all())await checkUtility(b,"decklist utility");
    const t=await paint(track);assert.equal(t.bg,tonal);assert.equal(t.border,clear);assert.equal(t.radius,"12px");
    for(const b of await segs.all()){const p=await paint(b);assert.equal(p.bg,(await b.getAttribute("aria-pressed"))==="true"?active:clear);assert(p.h>=44&&p.w>=44);}
    for(const b of await rows.all()){const p=await paint(b);assert.equal(p.bottom,clear);assert(p.h>=44);assert.equal(p.bg,(await b.getAttribute("aria-pressed"))==="true"?tonal:clear);}
    assert(await dialog.getByRole("button",{name:/Strategic role/}).isDisabled());
    const mana=dialog.getByRole("group",{name:"Sort by"}).getByRole("button",{name:"Mana value",exact:true});
    await checkFocus(advanced,"advanced search");await checkFocus(mana,"sort option");await mana.click();await dialog.waitFor({state:"detached"});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).prefs.decklistSort),"mana");
    await trigger.click();await dialog.waitFor();assert.equal(await mana.getAttribute("aria-pressed"),"true");
    await dialog.getByRole("button",{name:"Close",exact:true}).click();await dialog.waitFor({state:"detached"});
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards),beforeCards);
   });
   await page.goto(host.base+"#/decks");
   const library=page.locator(".library-layout-switch");await library.waitFor();
   const sort=page.locator("#dsort");
   await checkNativeTrigger(sort,page.locator(".deck-masthead .sortsel"));
   const originalSort=await sort.inputValue();
   for(const value of ["name","price","bracket",originalSort]){
    await sort.selectOption(value);
    assert.equal(await sort.inputValue(),value);
    assert(await page.locator("#dlist").isVisible());
   }
   await compare("library-segment-preserved",[library,library.locator("button")],async()=>{
    assert.equal((await paint(library)).bg,tonal);assert.equal((await paint(library)).border,clear);
    for(const b of await library.locator("button").all()){const p=await paint(b);assert.equal(p.bg,(await b.getAttribute("aria-pressed"))==="true"?active:clear);assert(p.h>=44&&p.w>=44);}
   });
   await page.getByRole("button",{name:"New Deck",exact:true}).click();await page.getByRole("button",{name:/^Build from scratch/}).click();
   const scratch=page.getByRole("dialog",{name:"Build from scratch"}),choices=scratch.locator("#ndres .sr");
   await choices.first().waitFor();
   const commit=scratch.getByRole("button",{name:"Create deck",exact:true});
   const commitBefore=await paint(commit);
   await compare("scratch-choices",[scratch.locator("#ndres"),scratch.locator("#ndres .srl li"),choices,commit],async()=>{
    assert.equal((await paint(scratch.locator("#ndres"))).border,clear);
    for(const li of await scratch.locator("#ndres .srl li").all())assert.equal((await paint(li)).bottom,clear);
    assert.deepEqual(await paint(commit),commitBefore,"preserve semantic commit action");
    await choices.first().click();await scratch.locator("#ndsel").getByText("Gandalf the White",{exact:true}).waitFor();assert(await commit.isEnabled());
   });
   await scratch.getByRole("button",{name:"Close",exact:true}).click();await scratch.waitFor({state:"detached"});
   await page.goto(host.base+"#/tools");await page.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   const rules=page.locator(".tool-workspace-ask"),scan=rules.getByRole("button",{name:"Scan Cards",exact:true}),upload=rules.locator(".racts label.upl"),ask=rules.getByRole("button",{name:"Ask",exact:true});
   await scan.waitFor();const askBefore=await paint(ask);
   await compare("rules-utility",[scan,upload,ask],async()=>{
    await checkUtility(scan,"scan");await checkUtility(upload,"upload");assert.deepEqual(await paint(ask),askBefore,"preserve semantic Ask");
    await checkFocus(scan,"scan");await checkFocus(upload.locator("input"),"upload",upload);
   });
   await page.goto(host.base+"#/help");
   const help=page.locator("main.help-feedback"),faq=help.locator(".feedback-topics details"),picker=help.locator(".feedback-picker"),submit=help.getByRole("button",{name:"Submit feedback",exact:true});
   await picker.waitFor();const submitBefore=await paint(submit);
   await compare("feedback-utility",[faq,faq.locator("summary"),picker,submit],async()=>{
    for(const item of await faq.all())assert.equal((await paint(item)).bottom,clear);
    await checkUtility(picker,"feedback picker");assert.deepEqual(await paint(submit),submitBefore,"preserve semantic submit");
    const summary=faq.first().locator("summary");await checkFocus(summary,"FAQ");await checkFocus(help.locator("#feedback-shots"),"attachment",picker);
    await summary.click();assert(await faq.first().evaluate(n=>n.open));
    await summary.click();assert(await faq.first().evaluate(n=>!n.open));
   });
   assert.deepEqual(errors,[]);console.log((wk?"WebKit":"Chromium")+" PASS "+width);
  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
