const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const deny=await localDenyProxy(host.base),proxy={...deny.proxy,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--renderer-process-limit=1","--js-flags=--max-old-space-size=384"]}));
 try{
  for(const [profile,width,reduce] of (wk?[["iPhone 13",320,false],["iPhone 13",390,true]]:[["Pixel 7",320,false],["Pixel 7",430,true],["Desktop Chrome",920,false]]).filter(([,width])=>!process.env.QA_WIDTH||width===Number(process.env.QA_WIDTH))){
   const ctx=await browser.newContext({...devices[profile],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:reduce?"reduce":"no-preference"});
   const cmd="ghoulcaller-gisa";
   const slugs=["carrion-feeder","champion-of-the-perished","crypt-ghast","cryptbreaker","death-baron","grave-titan","jadar-ghoulcaller-of-nephalia","grave-titan","morbid-opportunist","relentless-dead","species-specialist","arcane-signet","cosmos-elixir","horn-of-gondor","idol-of-oblivion","sol-ring","liquimetal-torque","mind-stone","fellwar-stone","thought-vessel","skullclamp","lightning-greaves","mask-of-memory","pearl-medallion","inventors-fair","nykthos-shrine-to-nyx","ancient-tomb","cavern-of-souls","city-of-brass","command-beacon","command-tower","exotic-orchard","hall-of-the-bandit-lord","mana-confluence","plaza-of-heroes","shizo-deaths-storehouse","cabal-coffers","phyrexian-tower","urborg-tomb-of-yawgmoth","swamp"];
   const cards={...Object.fromEntries(slugs.map(slug=>[slug,1])),[cmd]:1,swamp:62};
   await useLocalLibrary(ctx,"Deck jump QA",{decks:{railfixture:{id:"railfixture",name:"Category QA",kind:"built",cmd:[cmd],cards,pr:{},status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"}}});
   await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   await ctx.addInitScript(()=>{
    const scroll=Element.prototype.scrollTo;
    window.qaJumps=[];
    window.qaRail=[];
    Element.prototype.scrollTo=function(v,...rest){
     if(this.id==="listmain"&&v&&typeof v==="object")window.qaJumps.push([v.top,v.behavior]);
     if(this.id==="jump"&&v&&typeof v==="object")window.qaRail.push([v.left,v.behavior]);
     return scroll.call(this,v,...rest);
    };
   });
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
   const response=await p.goto(host.base+"#/list/railfixture",{waitUntil:"domcontentloaded"});
   assert.equal(response.status(),200,"loopback fixture must load");
   await p.locator("#listmain").waitFor().catch(async error=>{
    console.error("Rail fixture route",await p.evaluate(()=>({hash:location.hash,title:document.title,screen:document.querySelector("#app > main")?.className,hasRail:!!document.getElementById("jump")})),errors);
    throw error;
   });
   const list=p.locator("#listmain"),rail=p.getByRole("navigation",{name:"Jump to section",exact:true}),bar=p.locator("#decklist-jumpbar");
   const press=locator=>profile==="Desktop Chrome"?locator.click():locator.tap();
   const current=()=>rail.locator('button[aria-current="true"]');
   await current().waitFor().catch(async error=>{
    console.error("Rail DOM",await p.locator("#jump").evaluate(el=>({tag:el.tagName,role:el.getAttribute("role"),label:el.getAttribute("aria-labelledby"),buttons:[...el.querySelectorAll("button")].map(b=>[b.dataset.jump,b.getAttribute("aria-current")]),visible:el.getBoundingClientRect().width})),errors);
    throw error;
   });
   assert.equal(await current().getAttribute("data-jump"),"Commander");
   assert.equal(await rail.getAttribute("aria-labelledby"),"decklist-jump-label");
   assert.equal(await p.locator("#decklist-jump-label").textContent(),"Jump to section");
   const measurements=()=>bar.evaluate(node=>{
    const rail=node.querySelector(".jump"),button=node.querySelector(".decklist-options");
    const r=rail.getBoundingClientRect(),b=button.getBoundingClientRect();
    return {delta:b.top+b.height/2-r.top-r.height/2,gap:b.left-r.right,width:b.width,height:b.height,scrollWidth:rail.scrollWidth,clientWidth:rail.clientWidth};
   });
   const geom=await measurements();
   if(process.env.EVERCRAFT_QA_SHOTS)await bar.screenshot({path:process.env.EVERCRAFT_QA_SHOTS+"/"+(wk?"webkit":"chromium")+"-rail-"+width+".png"});
   console.log(profile,width,JSON.stringify(geom));
   if(process.env.EVERCRAFT_QA_BASELINE){await ctx.close();continue;}
   assert(Math.abs(geom.delta)<=0.5,"filter optically centered on category row");
   assert(geom.gap>=4,"scrolling rail is separate from options");
   assert(geom.width>=44&&geom.height>=44,"preserve options touch target");
   if(width<=430){
    await rail.evaluate(node=>{node.style.fontSize="150%";for(const button of node.querySelectorAll("button"))button.style.fontSize="1em";node.scrollLeft=node.scrollWidth;});
    const enlarged=await measurements();
    assert(Math.abs(enlarged.delta)<=0.5&&enlarged.gap>=4&&enlarged.scrollWidth>enlarged.clientWidth);
    await bar.evaluate(node=>{
     const rail=node.querySelector(".jump"),button=node.querySelector(".decklist-options");
     rail.style.removeProperty("font-size");for(const tab of rail.querySelectorAll("button"))tab.style.removeProperty("font-size");rail.scrollLeft=0;
     const b=button.getBoundingClientRect();
     if(document.elementFromPoint(b.left+4,b.top+b.height/2)?.closest("button")!==button)throw Error("category rail overlays filter");
    });
   }
   const initial=await current().evaluate(el=>{
    const css=getComputedStyle(el),mark=getComputedStyle(el,"::after");
    return [css.backgroundColor,css.borderTopWidth,css.borderRadius,css.height,mark.height,mark.backgroundColor];
   });
   assert.equal(initial[0],"rgba(0, 0, 0, 0)");
   assert.deepEqual(initial.slice(1,5),["0px","0px","44px","2px"]);
   assert(initial[5]!=="rgba(0, 0, 0, 0)");
   const treatment=await bar.evaluate(node=>{
    const style=getComputedStyle(node),label=getComputedStyle(node.querySelector(".decklist-jump-label"));
    return [style.backgroundColor,style.borderBottomWidth,style.backdropFilter,label.fontSize];
   });
   assert.equal(treatment[0],"rgb(0, 0, 0)","approved pure-black Decklist rail");
   assert.equal(treatment[1],"1px");
   assert(!treatment[2]||treatment[2]==="none");
   assert(await bar.locator(".decklist-jump-label").evaluate(n=>n.getBoundingClientRect().height<=1),"No extra category label row");
   const groups=await rail.locator("button[data-jump]").evaluateAll(nodes=>nodes.map(n=>n.dataset.jump));
   const artifact=rail.locator('[data-jump="Artifact"]');await press(artifact);
   await p.waitForFunction(()=>window.qaJumps.length>0);
   assert.equal((await p.evaluate(()=>window.qaJumps.at(-1)))[1],reduce?"instant":"smooth");
   await p.waitForFunction(()=>{
    const a=document.getElementById("sec-Artifact").getBoundingClientRect(),r=document.getElementById("listmain").getBoundingClientRect();
    return Math.abs(a.top-r.top)<10&&document.querySelector('#jump [aria-current="true"]')?.dataset.jump==="Artifact";
   });
   assert.equal(await current().getAttribute("data-jump"),"Artifact");
   const bounds=await bar.evaluate(node=>{
    const edge=node.getBoundingClientRect(),outer=node.closest("main").getBoundingClientRect();
    return [edge.top,edge.bottom,outer.top,outer.bottom];
   });
   assert(bounds[1]<=bounds[2]+1,"top category rail scrolls out of view during long scroll");
   // Several deliberate taps in succession must end at the latest target.
   await rail.evaluate(el=>{
    for(const key of ["Creature","Artifact","Land"])el.querySelector('[data-jump="'+key+'"]').click();
   });
   await p.waitForFunction(()=>{
    const a=document.getElementById("sec-Land").getBoundingClientRect(),r=document.getElementById("listmain").getBoundingClientRect();
    return Math.abs(a.top-r.top)<10&&document.querySelector('#jump [aria-current="true"]')?.dataset.jump==="Land";
   });
   // A smooth jump can be interrupted in flight. An instant reduced-motion
   // jump must settle before the next separate user scroll gesture (WebKit
   // can coalesce two programmatic scroll requests in the same event turn).
   if(reduce){
    await rail.locator('[data-jump="Commander"]').evaluate(button=>button.click());
    await p.waitForFunction(()=>{
     const section=document.getElementById("sec-Commander"),main=document.getElementById("listmain");
     return Math.abs(section.getBoundingClientRect().top-main.getBoundingClientRect().top)<10&&document.querySelector('#jump [aria-current="true"]')?.dataset.jump==="Commander";
    });
    await list.evaluate(el=>el.scrollTo({top:el.scrollHeight,behavior:"instant"}));
   }else await list.evaluate(el=>{
    document.querySelector('#jump [data-jump="Commander"]').click();
    el.dispatchEvent(new WheelEvent("wheel",{deltaY:500,bubbles:true}));
    el.scrollTop=el.scrollHeight;
   });
   await p.waitForFunction(()=>document.querySelector('#jump [aria-current="true"]')?.dataset.jump==="Tokens").catch(async error=>{
    console.error("Bottom scroll state",await list.evaluate(el=>({top:el.scrollTop,height:el.scrollHeight,viewport:el.clientHeight,active:document.querySelector('#jump [aria-current="true"]')?.dataset.jump,tokens:document.getElementById("sec-Tokens")?.getBoundingClientRect().top,commands:window.qaJumps})));
    throw error;
   });
   await p.waitForFunction(()=>{
    const a=document.querySelector('#jump [aria-current="true"]').getBoundingClientRect();
    const r=document.getElementById("jump").getBoundingClientRect();
    return a.left>=r.left-1&&a.right<=r.right+1;
   });
   if(width<=700)assert((await p.evaluate(()=>window.qaRail)).some(([,mode])=>mode===(reduce?"instant":"smooth")));
   const visible=await current().evaluate(el=>{
    const r=el.getBoundingClientRect(),c=el.parentElement.getBoundingClientRect();
    return [r.left>=c.left-1&&r.right<=c.right+1,el.querySelector("[data-cnt]").textContent];
   });
   assert(visible[0],"active off-screen category automatically scrolls into view");
   assert(visible[1].trim().length>0,"count stays present");
   assert.equal(await rail.locator('[aria-current="true"]').count(),1);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await list.evaluate(el=>{el.scrollTop=0});
   await p.waitForFunction(()=>document.querySelector('#jump [aria-current="true"]')?.dataset.jump==="Commander");
   assert(await bar.evaluate(node=>{
    const options=node.querySelector(".decklist-options"),box=options.getBoundingClientRect();
    return getComputedStyle(node).position==="relative"&&document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)?.closest("button")===options;
   }),"the top category rail never overlaps the filter");
   await press(bar.getByRole("button",{name:"Decklist options"}));
   const dialog=p.getByRole("dialog");await dialog.getByRole("heading",{name:"Decklist options"}).waitFor();
   await press(dialog.getByRole("group",{name:"Group by"}).getByRole("button",{name:"Mana value",exact:true}));
   await dialog.getByRole("button",{name:"Close",exact:true}).click();
   await dialog.waitFor({state:"detached"});
   const next=await rail.locator("button[data-jump]").evaluateAll(nodes=>nodes.map(n=>n.dataset.jump));
   assert.notDeepEqual(next,groups,"grouping still updates the very same navigation");
   await list.evaluate(el=>{el.scrollTop=0});
   await p.waitForFunction(()=>document.querySelector('#jump [aria-current="true"]')?.dataset.jump==="Commander");
   assert.equal(await rail.locator('[aria-current="true"]').count(),1);
   if(width<=700){
    // A resize must not clip a long/current category or scroll the page sideways.
    await p.setViewportSize({width:Math.max(300,width-36),height:844});
    await p.waitForFunction(()=>{
     const a=document.querySelector('#jump [aria-current="true"]').getBoundingClientRect(),r=document.getElementById("jump").getBoundingClientRect();
     return a.left>=r.left-1&&a.right<=r.right+1;
    });
   }
   if(process.env.EVERCRAFT_QA_SHOTS)await p.screenshot({path:process.env.EVERCRAFT_QA_SHOTS+"/"+profile+"-"+width+".png"});
   assert.deepEqual(errors,[]);
   console.log(profile+" "+width+"px: unboxed 44px rail, active underline, "+(reduce?"instant reduced-motion":"smooth")+" jump, upright tracking, horizontal visibility and regrouping PASS");
   await ctx.close();
  }
 }finally{await browser.close();await host.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
