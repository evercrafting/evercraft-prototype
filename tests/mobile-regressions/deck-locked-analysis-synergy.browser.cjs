const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=engine==="webkit"?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:320,height:740},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const deck=(id,name,plains,opened)=>({id,name,kind:"custom",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,...(plains?{plains}:{})},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]},opened,edited:Date.now()});
   await useLocalLibrary(ctx,"Locked decks QA",{decks:{
    under:deck("under","Vincent",0,40),
    over:deck("over","Over limit",102,30)
   }});
   const policy=await commanderBrowserFixture();
   await ctx.route("**/*",route=>{
    const url=new URL(route.request().url()),payload=policy.routes.get(url.href);
    if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
    if(url.origin!==new URL(host.base).origin){
     const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"accept,content-type,user-agent"};
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
     if(url.hostname==="api.scryfall.com")return route.fulfill({status:200,headers,json:{object:"list",data:[],has_more:false,not_found:[]}});
     return route.fulfill({status:404,headers,json:{object:"error",status:404}});
    }
    return route.continue();
   });
   const page=await ctx.newPage(),errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   page.setDefaultTimeout(25000);
   const go=async hash=>{
    await page.goto(host.base+"?"+encodeURIComponent(hash)+hash,{waitUntil:"domcontentloaded"});
   };
   const tab=name=>page.locator("#capin").getByRole("link",{name,exact:true});
   const checkDock=async(locked,selected)=>{
    await page.waitForFunction(locked=>{
     const links=[...document.querySelectorAll("#capin a:not(.home)")].filter(a=>["Analysis","Synergy"].includes(a.textContent.trim()));
     return links.length===2&&links.every(a=>a.hasAttribute("data-deck-locked")===locked&&a.querySelectorAll(".deck-dock-lock").length===(locked?1:0));
    },locked);
    for(const name of ["Analysis","Synergy"]){
     const link=tab(name);
     assert.equal(await link.isEnabled(),true);
     assert.equal(await link.getAttribute("aria-disabled"),null);
     if(selected)assert.equal(await link.getAttribute("aria-current"),selected===name?"page":null);
     if(locked){
      const visual=await link.evaluate(el=>{
       const lock=el.querySelector(".deck-dock-lock"),box=lock.getBoundingClientRect(),parent=el.getBoundingClientRect();
       return {hidden:lock.getAttribute("aria-hidden"),width:box.width,height:box.height,
        inside:box.left>=parent.left&&box.right<=parent.right&&box.top>=parent.top&&box.bottom<=parent.bottom,
        color:getComputedStyle(el).color,lockColor:getComputedStyle(lock).color};
      });
      assert.equal(visual.hidden,"true");
      assert(visual.width>0&&visual.width<=16&&visual.height<=16,JSON.stringify(visual));
      assert(visual.inside,JSON.stringify(visual));
      for(const color of [visual.color,visual.lockColor]){
       const rgb=color.match(/[\d.]+/g).slice(0,3).map(Number);
       assert(Math.max(...rgb)-Math.min(...rgb)<=20,"Locked tab must be neutral gray: "+color);
      }
     }
    }
   };
   const checkLocked=async(id,area,title,line,action)=>{
    const locked=page.locator('.deck-locked[data-readiness-deck="'+id+'"][data-readiness-view="'+area+'"]');
    await locked.waitFor({state:"visible"});
    assert.equal(await locked.locator("h1").innerText(),title);
    assert.equal(await locked.locator(".deck-locked-count > span").first().innerText(),line);
    assert.equal(await locked.locator("a,button").count(),1);
    const control=locked.getByRole(action==="Analyze deck"?"button":"link",{name:action,exact:true});
    assert.equal(await control.isVisible(),true);
    if(action!=="Analyze deck")assert.equal(await control.getAttribute("href"),"#/list/"+id);
    const main=page.locator("main.screen");
    assert.equal(await main.count(),1);
    const count=id==="under"?1:id==="over"?103:id==="gisa"&&line!=="Deck complete"?99:100;
    const text=(await main.innerText()).split("\n").map(s=>s.trim()).filter(Boolean);
    let explanations;
    if(id==="under")explanations=[area==="synergy"?"Finish the deck and we'll analyze it to find the cards and combos that work together.":"Finish the deck and we'll score it, map its mana, and find its combos."];
    else if(id==="over")explanations=["Remove the extra cards to reach 100, then analyze your deck."];
    else if(count<100)explanations=["Finish the deck and we'll analyze it to find the cards and combos that work together."];
    else explanations=["100 cards, all legal. Run it once to unlock Analysis and Synergy.","100 cards. Run it once to unlock Analysis and Synergy."];
    assert(explanations.includes(text[1]),JSON.stringify(text));
    assert.deepEqual(text,[title,text[1],line,count+" / 100",action]);
    assert.equal(await main.locator(".analysis-live-snapshot,.analysis-live-synergy,.analysis-compact-curve,.analysis-curve-bars,.deck-readiness-count,.deck-readiness-meter,.deck-readiness-lands,dl,canvas,[role=img],details,[data-commander-target-panel]").count(),0);
    assert.equal(await locked.locator(".deck-locked-symbol").getAttribute("data-locked-icon"),id==="gisa"&&count===100?"check":"lock");
    const progress=await locked.locator(".deck-locked-track").evaluate(el=>({
      now:el.getAttribute("aria-valuenow"),width:el.firstElementChild.style.width,
      fill:getComputedStyle(el.firstElementChild).backgroundColor,track:getComputedStyle(el).backgroundColor
    }));
    assert.deepEqual(progress,{now:String(Math.min(count,100)),width:Math.min(count,100)+"%",fill:"rgb(233, 233, 233)",track:"rgb(42, 42, 42)"});
    const artwork=await locked.locator(".deck-locked-banner [data-commander-cover-deck]").evaluate(el=>({
      id:el.getAttribute("data-commander-cover-deck"),surface:el.getAttribute("data-commander-cover-surface"),
      src:el.querySelector("img")?.getAttribute("src")||""
    }));
    assert.equal(artwork.id,id);assert.equal(artwork.surface,"decklist");
    assert.match(artwork.src,/https:\/\/cards\.scryfall\.io\/(?:art|art_crop)\/|^\.?\/?img\//);
    const styles=await locked.evaluate(el=>({
     title:parseFloat(getComputedStyle(el.querySelector("h1")).fontSize),
     body:parseFloat(getComputedStyle(el.querySelector(".deck-locked-content > p")).fontSize),
     count:parseFloat(getComputedStyle(el.querySelector(".deck-locked-count")).fontSize),
     action:parseFloat(getComputedStyle(el.querySelector(".deck-readiness-action")).fontSize),
     height:el.querySelector(".deck-readiness-action").getBoundingClientRect().height,
     primary:getComputedStyle(el.querySelector(".deck-readiness-action")).backgroundColor,
     bgImage:getComputedStyle(el.querySelector(".deck-readiness-action")).backgroundImage,
     copperArc:!!el.querySelector(".deck-readiness-action svg.analysis-copper-arc"),
     overflow:document.documentElement.scrollWidth>innerWidth+1
    }));
    assert.equal(styles.title,22,JSON.stringify(styles));
    assert.equal(styles.body,17,JSON.stringify(styles));
    assert.equal(styles.count,15,JSON.stringify(styles));
    assert([15,17].includes(styles.action),JSON.stringify(styles));
    assert(styles.height>=44);assert.equal(styles.overflow,false);
    if(action==="Analyze deck"){assert.match(styles.bgImage,/linear-gradient/);assert.equal(styles.copperArc,true);}
    else assert.equal(styles.primary,"rgb(38, 38, 38)");
    await checkDock(true,area==="analysis"?"Analysis":"Synergy");
    return control;
   };

   // Forge: Inspect opens locked Analysis; Needs attention opens the editor.
   await go("#/tools");
   const hero=page.locator("a.forge-hero-card[data-forge-needs-attention]");
   await hero.waitFor();
   const heroId=await hero.getAttribute("data-forge-needs-attention");
   await hero.tap();await page.waitForFunction(id=>location.hash==="#/list/"+id,heroId);
   await go("#/tools");
   await page.locator('a[data-forge-analysis-deck][href="#/analysis/over"]').tap();
   await page.waitForFunction(()=>location.hash==="#/analysis/over");
   await checkLocked("over","analysis","Analysis unlocks at 100 cards","3 cards over — remove 3","Edit Decklist");

   await go("#/list/under");
   await checkDock(true,"none");
   for(const width of [320,402,1280]){
    await page.setViewportSize({width,height:740});
    await tab("Analysis").tap();
    await checkLocked("under","analysis","Analysis unlocks at 100 cards","99 cards to go","Complete Deck");
    await tab("Synergy").tap();
    await checkLocked("under","synergy","Synergy unlocks at 100 cards","99 cards to go","Complete Deck");
    assert.match(await page.locator("header:has(+ main.screen)").innerText(),/Synergy/);
   }
   await page.setViewportSize({width:320,height:740});
   await tab("Analysis").tap();
   await checkLocked("under","analysis","Analysis unlocks at 100 cards","99 cards to go","Complete Deck");
   await page.locator(".deck-locked").getByRole("link",{name:"Complete Deck"}).tap();
   await page.waitForFunction(()=>location.hash==="#/list/under");

   // The default complete deck has never been analyzed.
   await go("#/list/gisa");
   await checkDock(true,"none");
   for(const area of ["analysis","synergy"]){
    await tab(area==="analysis"?"Analysis":"Synergy").tap();
    await checkLocked("gisa",area,"Ready to analyze","Deck complete","Analyze deck");
    assert.equal(await page.evaluate(()=>(JSON.parse(localStorage.ec5).decks.gisa.runs||[]).filter(r=>r.manual).length),0);
   }
   await tab("Analysis").tap();
   await checkLocked("gisa","analysis","Ready to analyze","Deck complete","Analyze deck");
   await page.locator(".deck-locked").getByRole("button",{name:"Analyze deck",exact:true}).tap();
   await page.locator("main.analysis-screen.analysis-compact").waitFor({timeout:60000});
   await page.locator("#anrating").waitFor();
   await checkDock(false,"Analysis");
   assert.equal(await page.locator(".deck-locked").count(),0);
   await tab("Synergy").tap();
   await page.locator("main.synergy-screen").waitFor();
   await checkDock(false,"Synergy");
   await page.reload({waitUntil:"domcontentloaded"});
   await page.locator("main.synergy-screen").waitFor();
   await checkDock(false,"Synergy");

   // Changing an analyzed deck locks both tabs again without deleting its history.
   const previous=await page.evaluate(()=>{
    const s=JSON.parse(localStorage.ec5),d=s.decks.gisa;
    const basic=Object.keys(d.cards).find(k=>/^swamp/.test(k));
    d.cards[basic]--;
    localStorage.ec5=JSON.stringify(s);
    return d.runs;
   });
   await page.reload({waitUntil:"domcontentloaded"});
   await checkLocked("gisa","synergy","Synergy unlocks at 100 cards","1 card to go","Complete Deck");
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs),previous);
   assert.deepEqual(errors,[]);
   console.log(engine,"Locked dock tabs, both locked screens, Forge routes, analysis and unlocking PASS");
  }finally{await ctx.close();}
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
