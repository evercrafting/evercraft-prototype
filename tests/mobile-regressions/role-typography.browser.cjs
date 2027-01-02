// Consistent typography by the text's rendered role.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {rendererTransform}=require("../support/render-app-functions.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));
let index=0;
for(const deck of Object.values(fixture.decks||{})){
 deck.kind="personal";
 deck.opened=Date.now()-(11+index++)*3600000;
}

for(const id of ["gandalf","gisa"]){
 const deck=fixture.decks[id];
 deck.cards["sol-ring"]=2;
 deck.newAt={...deck.newAt,"arcane-signet":Date.now()-60000};
 deck.cards["arcane-signet"]=1;
}
fixture.decks.gisa.cards["swords-to-plowshares"]=1;
fixture.decks.gandalf.cards["goblin-chieftain"]=1;
fixture.prefs.decklistLayout="grid";
// Ensure the directory has a legitimate See all affordance regardless of
// the current published catalog's release dates or retained deck filters.
fixture.prefs.cxView="released";
fixture.prefs.cxFits=false;
const directoryTemplate=require("../fixtures/card-directory-live-releases.json").previews[0];
const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
const directoryTypographyPreviews=Array.from({length:40},(_,i)=>{
 const oid="cccccccc-1111-4111-8111-"+String(i+1).padStart(12,"0");
 const sid="dddddddd-1111-4111-8111-"+String(i+1).padStart(12,"0");
 return {...directoryTemplate,id:"preview:"+oid,released:yesterday,pv:{previewed_at:yesterday},
  set:{code:"qa",name:"Directory QA"},card:{...directoryTemplate.card,n:"Typography QA "+String(i+1).padStart(3,"0"),s:"typography-qa-"+String(i+1).padStart(3,"0"),oid,sid,cn:String(i+1),reprint:false}};
});

(async()=>{
 const root=path.resolve(__dirname,"../..");
 const render=rendererTransform(root);
 const host=await serveHomeScreen(()=>root,{transform:(name,bytes)=>{
  if(name==="/feed5.json"){
   const feed=JSON.parse(bytes);
   return JSON.stringify({...feed,previews:[...directoryTypographyPreviews,...feed.previews]});
  }
  return render(name,bytes);
 }});
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const profiles=[
   {name:"320",width:320,height:844},
   {name:"375 installed",width:375,height:844,installed:true},
   {name:"390",width:390,height:844},
   {name:"430",width:430,height:844},
   {name:"landscape",width:844,height:390},
   {name:"desktop",width:1280,height:900,desktop:true}
  ].filter(profile=>!process.env.EVERCRAFT_TYPOGRAPHY_PROFILE||process.env.EVERCRAFT_TYPOGRAPHY_PROFILE===profile.name);
  for(const profile of profiles){
   const {width,height}=profile;
   const context=await browser.newContext({...(profile.desktop?{viewport:{width,height}}:
     {...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height}}),serviceWorkers:"block",reducedMotion:"reduce"});
   if(profile.installed)await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
   await useLocalLibrary(context,"Typography QA",fixture);
   // This is a rendering/typography journey, not a live Scryfall integration
   // check. Its rapid route changes can overlap background pricing/token
   // lookups. Fulfill their read-only POST + preflight deterministically;
   // do not depend on an external CORS policy or filter any browser error.
   const origin=new URL(host.base).origin;
   await context.route(url=>url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection",async route=>{
     const request=route.request();
     const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"POST,OPTIONS",
       "access-control-allow-headers":request.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma",
       "vary":"Origin, Access-Control-Request-Headers","cache-control":"no-store"};
     if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
     assert.equal(request.method(),"POST","Collection request method");
     const body=request.postDataJSON();
     assert(Array.isArray(body?.identifiers)&&body.identifiers.length<=75,"Collection request must use bounded identifiers");
     return route.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify({object:"list",data:[],has_more:false,not_found:body.identifiers})});
   });
   // Token artwork lookups are also background requests in this rendering test.
   // Keep them deterministic while retaining the unchanged page-error assertion.
   await context.route(url=>url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"&&
     (url.searchParams.get("q")||"").startsWith("t:token"),async route=>{
     const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,OPTIONS",
       "access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept","cache-control":"no-store"};
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
     assert.equal(route.request().method(),"GET","Token search request method");
     return route.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify({object:"list",data:[],has_more:false,total_cards:0})});
   });
   const page=await context.newPage();
   page.setDefaultTimeout(15000);
   const label=engine+" "+profile.name+": ";
   const collected={hero:[],section:[],links:[],rowTitle:[],rowCopy:[],badges:[],eyebrows:[]};
   const errors=[];
   page.on("pageerror",e=>errors.push(String(e.message||e)));

   async function open(route,selector){
    const target=host.base+route;
    // page.goto() to the URL the page is already on reloads the document. The
    // second "#/home" visit below does exactly that while background token
    // artwork lookups are still running, and WebKit reports the lookup torn
    // down by that reload as a page error ("... due to access control checks.").
    // Stay in the same document instead, and close the Explore dialog that the
    // reload used to dismiss. The page-error assertion is unchanged.
    if(page.url()===target){
      const explore=page.locator(".explore-toggle[aria-expanded=true]").first();
      if(await explore.isVisible().catch(()=>false)){
        await page.keyboard.press("Escape");
        await page.locator("#explore-title").waitFor({state:"hidden"});
      }
      await page.evaluate(()=>{window.__typographySameDocument=(window.__typographySameDocument||0)+1});
    }else await page.goto(target,{waitUntil:"domcontentloaded"});
    await page.locator(selector).first().waitFor({state:"attached"});
    for(const n of ["Continue as guest","Not now"]){
      const b=page.getByRole("button",{name:n,exact:true});
      if(await b.isVisible().catch(()=>false))await b.click({timeout:3000}).catch(()=>{});
    }
    await page.evaluate(()=>document.fonts.ready);
    if(profile.installed)await page.evaluate(()=>{
      document.documentElement.style.setProperty("--sat","20px");
      document.documentElement.style.setProperty("--sab","34px");
    });
   }
   async function take(groups){
    for(const selector of Object.values(groups))await page.locator(selector).first().waitFor({state:'attached',timeout:5000}).catch(()=>{});
    const result=await page.evaluate(groups=>{
      const out={};
      for(const [group,selector] of Object.entries(groups)){
       out[group]=[...document.querySelectorAll(selector)].map(e=>{
        const s=getComputedStyle(e),r=e.getBoundingClientRect();
        const own=document.createRange();
        const text=e.textContent.trim();
        let left=Infinity,right=-Infinity;
        const tops=[];
        const tw=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
        let node;
        while((node=tw.nextNode())){
          if(!node.textContent.trim())continue;
          own.selectNodeContents(node);
          for(const q of own.getClientRects()){if(q.width){left=Math.min(left,q.left);right=Math.max(right,q.right);if(!tops.some(y=>Math.abs(y-q.top)<Math.min(q.height,8)))tops.push(q.top);}}
        }
        return {deckEditBadge:!!e.closest("#listmain[data-decklist-layout=grid] #decklist-results .gc")&&(e.matches(".newtag")||e.matches(".deck-card-indicators .ec-card-grid-gc")),text:text.replace(/\s+/g," ").slice(0,60),font:s.fontSize,weight:s.fontWeight,family:s.fontFamily,
          left:r.left,right:r.right,width:r.width,height:r.height,textLeft:left,textRight:right,
          lines:tops.length,whiteSpace:s.whiteSpace,textWrap:s.textWrapStyle||s.textWrap,
          overflow:e.scrollWidth>e.clientWidth+1,lineHeight:parseFloat(s.lineHeight),
          paddingTop:parseFloat(s.paddingTop),paddingBottom:parseFloat(s.paddingBottom),
          border:[s.borderTopColor,s.borderRightColor,s.borderBottomColor,s.borderLeftColor],
          borderStyle:s.borderTopStyle,outline:s.outlineStyle,shadow:s.boxShadow};
       });
      }
      return out;
    },groups);
    for(const [group,items] of Object.entries(result)){
      assert.ok(items.length,label+"missing "+group+": "+groups[group]);
      collected[group].push(...items);
    }
   }

   await open("#/home","#home-title");
   await take({hero:"#home-title",section:".home-recent>.vh2",links:".home-recent>.vh2>.link",
     badges:".home-recent .when",eyebrows:".home-page [data-illustrated-subtitle]"});

   await open("#/decks",".deck-library-label");
   await take({hero:".deck-library-label",section:".deck-library-count",eyebrows:".decks-screen [data-illustrated-subtitle]"});

   await open("#/cards",".directory-heading");
   await take({hero:"#cards-title",section:".directory-heading",links:".directory-heading-row .link"});

   await open("#/home","#home-coming-title");
   const coming=await page.locator("#home-coming-title").evaluate(e=>{
      const a=e.querySelector(".home-coming-label").getBoundingClientRect(),b=e.querySelector(".link").getBoundingClientRect();
      return {gap:b.left-a.right,right:b.right,overflow:e.scrollWidth-e.clientWidth};
   });
   assert.ok(coming.gap>=0&&coming.right<=width&&coming.overflow<=1,label+"Coming Soon header "+JSON.stringify(coming));

   await open("#/cards/commanders",".community-catalog-link");
   await page.evaluate(async()=>{
     const {mountCommanderCommunityView}=await import("/commander-intelligence/community-view.mjs");
     const slot=document.querySelector("[data-commander-community-slot]");
     if(!slot)throw new Error("Commander community slot missing");
     slot.hidden=false;
     const root=slot.querySelector(".journey-community");
     const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
     const decks=[1,2].map(n=>({id:id(n),revision:1,title:"Community deck "+n,format:"commander",
       creator:{id:id(99),name:"Fixture creator"},commanders:[{oracleId:id(n+100),printingId:id(n+200),quantity:1,finish:"nonfoil"}],
       colorIdentity:["W","B"],analysis:{strategyIds:[n===1?"tokens":"artifacts"],bracket:3},viewer:{saved:false,liked:false}}));
     const view=mountCommanderCommunityView({enabled:true,root,client:{feed:async()=>({items:decks,next:null}),react:async()=>({enabled:true})},
       admission:()=>({status:"admitted",generation:"qa"}),currentContext:()=>({state:"member",subject:id(99),generation:1}),
       cardName:()=>"Ghoulcaller Gisa",strategyLabel:value=>value[0].toUpperCase()+value.slice(1),renderArtwork:()=>{}});
     await view.update({});
     const markup=window.__renderTest(({owner})=>{
       const previous=Object.getOwnPropertyDescriptor(window,"EvercraftAccount");
       try{
         Object.defineProperty(window,"EvercraftAccount",{configurable:true,writable:true,
           value:{localAccess:()=>true,snapshot:()=>({state:"signed-in"})}});
         return owner();
       }finally{
         if(previous)Object.defineProperty(window,"EvercraftAccount",previous);
         else delete window.EvercraftAccount;
       }
     });
     if(!markup)throw new Error("Signed-in publishing fixture did not render");
     const existing=document.querySelector(".community-owner-publish");
     if(existing)existing.remove();
     slot.insertAdjacentHTML("beforebegin",markup);
   });
   await page.locator(".community-style-section>h2").waitFor({state:"attached"});
   await take({hero:"#cards-title",section:".community-style-section>h2",eyebrows:".commander-hero-eyebrow",
     rowTitle:".community-catalog-link strong,.community-owner-publish>a",
     rowCopy:".community-catalog-link small,.community-owner-publish>p"});

   await open("#/new","#cards-title");
   await take({hero:"#cards-title",eyebrows:".magic-screen .primary-banner-caption [data-illustrated-subtitle]"});
   await open("#/tools",".forge-analysis-decks");
   await take({hero:".tools-hero h1",section:".forge-analysis-decks>h2"});
   await open("#/utilities",".tools-tile");
   await take({hero:".utilities-title",rowTitle:".tools-tile h2",rowCopy:".tools-tile p"});

   await open("#/settings",".settings-row");
   await take({section:".settings-group-label",rowTitle:".settings-row-copy>b",rowCopy:".settings-row-copy>small"});

   await open("#/list/gisa","#listmain");
   await page.evaluate(async()=>{await __renderTest(a=>a.gameChanger("ancient-tomb"));});
   await page.locator('#listmain[data-decklist-layout=grid] #decklist-results .grid .gc').first().waitFor({state:"attached"});
   await page.locator('#listmain #decklist-results .ec-card-grid-gc').first().waitFor({state:"attached",timeout:20000});
   for(const badge of [".grid .gc>.qb",".grid .gc>.newtag",".grid .gc>.flag",".gc>.deck-card-indicators .ec-card-grid-gc"])
     await take({badges:"#listmain[data-decklist-layout=grid] #decklist-results "+badge});

   await open("#/home","#home-title");
   await page.locator(".bar [data-a=drawer]").first().click();
   await page.locator(".drawer").waitFor({state:"visible"});
   await take({rowTitle:".drawer .dr-acct b,.drawer .dr-nav :is(a,button)>span",rowCopy:".drawer .dr-acct small"});
   await page.locator(".dr-bg").click({position:{x:width-5,y:300}});
   await page.locator(".drawer").waitFor({state:"hidden"});
   await page.locator(".explore-toggle").first().click();
   await page.locator("#explore-title").waitFor({state:"visible"});
   await take({hero:"#explore-title"});

   await open("#/home","#home-title");
   const homeControls=await page.locator("#app .home-page .home-workspace-actions>button").evaluateAll(es=>es.map(e=>({
     text:e.textContent.trim(),font:getComputedStyle(e).fontSize,weight:getComputedStyle(e).fontWeight,height:e.getBoundingClientRect().height
   })));
   await open("#/decks",".deck-library-label");
   const libraryControls=await page.locator("#app .decks-screen .deck-create").evaluateAll(es=>es.map(e=>({
     text:e.textContent.trim(),font:getComputedStyle(e).fontSize,weight:getComputedStyle(e).fontWeight,height:e.getBoundingClientRect().height
   })));
   assert.ok(homeControls.length&&libraryControls.length,label+"Home and Library deck actions");
   for(const c of [...homeControls,...libraryControls]){
     assert.equal(c.font,"17px",label+"deck action "+JSON.stringify(c));
     assert.equal(c.weight,"600",label+"deck action weight "+JSON.stringify(c));
     assert.ok(c.height>=44,label+"deck action touch height "+JSON.stringify(c));
   }

   await page.evaluate(()=>__renderTest(({rename})=>rename("gandalf")));
   const rename=page.locator("#renamein");
   await rename.waitFor({state:"visible"});
   assert.equal(await rename.evaluate(e=>getComputedStyle(e).fontSize),"17px",label+"rename input");
   await page.evaluate(()=>{
     const e=document.querySelector("#renamein");
     e.focus();
     // Simulate the reduced visible viewport used by a mobile keyboard.
     e.closest(".sheet").classList.add("sheet-keyboard");
     e.closest(".sheet").style.setProperty("--sheet-keyboard-height","300px");
   });
   const keyboard=await page.locator(".sheet-keyboard").evaluate(e=>{
     const r=e.getBoundingClientRect(),input=e.querySelector("#renamein");
     input.scrollIntoView({block:"nearest"});
     const q=input.getBoundingClientRect();
     return {height:r.height,top:r.top,bottom:r.bottom,inputTop:q.top,inputBottom:q.bottom};
   });
   assert.ok(keyboard.height<=301,label+"keyboard dialog "+JSON.stringify(keyboard));
   await page.evaluate(()=>__renderTest(({close})=>close(false)));

   for(const x of collected.hero){
     assert.equal(x.lines,1,label+"normal hero remains on one line "+JSON.stringify(x));
     assert.equal(x.whiteSpace,"normal",label+"hero can wrap "+x.text);
     assert.match(x.textWrap,/balance/,label+"hero wraps evenly "+x.text);
   }
   await open("#/cards/commanders","#cards-title");
   const wrapped=await page.locator("#cards-title").evaluate(e=>{
     const original=e.textContent,result=[];
     try{
       for(const mode of ["long","enlarged"]){
         e.textContent=mode==="long"?(innerWidth>600
           ?"Commander Discovery and Community Deck Collections from the Lord of the Rings, Tales of Middle-earth and Modern Horizons":
           "Commander Discovery and Community Deck Collections"):original;
         if(mode==="enlarged")e.style.fontSize=(innerWidth>600?Math.ceil(innerWidth/8):64)+"px";
         const r=e.getBoundingClientRect(),range=document.createRange();
         range.selectNodeContents(e);
         const rects=[...range.getClientRects()].filter(q=>q.width>0);
         result.push({mode,left:Math.min(...rects.map(q=>q.left)),right:Math.max(...rects.map(q=>q.right)),
           boxLeft:r.left,boxRight:r.right,height:r.height,scroll:e.scrollWidth,client:e.clientWidth,
           lines:new Set(rects.map(q=>Math.round(q.top))).size,
           font:parseFloat(getComputedStyle(e).fontSize),leading:parseFloat(getComputedStyle(e).lineHeight)});
       }
     }finally{e.textContent=original;e.style.removeProperty("font-size");}
     return result;
   });
   for(const x of wrapped){
     assert.ok(x.lines>=2,label+"hero wraps for "+JSON.stringify(x));
     assert.ok(x.leading>=x.font&&x.height>=x.lines*x.font-1,label+"hero line height fits its text "+JSON.stringify(x));
     assert.ok(x.scroll<=x.client+1&&x.left>=Math.max(-1,x.boxLeft-1)&&x.right<=Math.min(width+1,x.boxRight+1),
       label+"wrapped hero remains inside its box "+JSON.stringify(x));
   }

   const expected={hero:"28px",section:"22px",links:"15px",rowTitle:"17px",rowCopy:"15px",badges:"13px",eyebrows:"13px"};
   for(const [group,size] of Object.entries(expected)){
     // Owner-approved exceptions (Jan 1, 2027): the Deck Edit grid Game Changer and New pills are 9.5px; every other badge stays 13px.
     const fonts=collected[group].filter(x=>!(group==="badges"&&x.deckEditBadge&&x.font==="9.5px")).map(x=>x.font);
     assert.deepEqual([...new Set(fonts)],[size],
       label+group+" "+JSON.stringify(collected[group].map(x=>x.text+"="+x.font)));
     for(const x of collected[group])assert.match(x.family,/Inter/,label+group+" uses Inter");
   }
   for(const x of collected.hero){
     assert.ok(!x.overflow,label+"hero overflow: "+JSON.stringify(x));
     assert.ok(x.textLeft>=-1&&x.textRight<=width+1,label+"hero outside viewport: "+JSON.stringify(x));
     assert.ok(x.textRight-x.textLeft<=x.width+2,label+"hero wider than its box: "+JSON.stringify(x));
   }
   for(const x of collected.rowTitle)assert.equal(x.weight,"600",label+"row title weight: "+x.text);
   for(const x of collected.badges){
     // The decklist Game Changer badge is the orange full-word "Game Changer" pill:
     // one line where it fits, two lines on the narrowest tiles.
     assert.ok(x.height<=(/Game Changer/.test(x.text)?(x.lines>=2?40:22):20),label+"compact artwork badge: "+JSON.stringify(x));
     assert.ok(x.border.every(c=>c==="transparent"||/rgba\(.*,\s*0\)$/.test(c))||x.borderStyle==="none",
       label+"artwork badge outline: "+JSON.stringify(x));
   }
   // The repeated "#/home" visit must not have reloaded the document.
   assert.equal(await page.evaluate(()=>window.__typographySameDocument||0),1,label+"repeated Home visit kept the same document");
   assert.deepEqual(errors,[],label+"page errors");
   await context.close();
   console.log(label+"role typography passed");
  }
 }finally{
   if(browser)await browser.close();
   await host.close();
 }
 // Game Changer badges must survive an api.github.com 403 once a verified Commander policy was loaded.
 // Kept in this existing registry entry so the WebKit shard membership stays the same as main.
 const rateLimit=require("node:child_process").spawnSync(process.execPath,[path.join(__dirname,"../support/game-changer-policy-rate-limit.cjs")],{stdio:"inherit",env:process.env});
 if(rateLimit.status!==0)throw Error("Game Changer policy rate-limit check failed");
})().catch(e=>{console.error(e);process.exit(1)});
