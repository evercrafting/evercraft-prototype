// Consistent typography by the text's rendered role.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));
let index=0;
for(const deck of Object.values(fixture.decks||{})){
 deck.kind="personal";
 deck.opened=Date.now()-(11+index++)*3600000;
}

(async()=>{
 const host=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const width of [320,375,430]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(context,"Typography QA",fixture);
   const page=await context.newPage();
   page.setDefaultTimeout(15000);
   const label=engine+" "+width+": ";
   const collected={hero:[],section:[],links:[],rowTitle:[],rowCopy:[],badges:[],eyebrows:[]};
   const errors=[];
   page.on("pageerror",e=>errors.push(String(e.message||e)));

   async function open(route,selector){
    await page.goto(host.base+route,{waitUntil:"domcontentloaded"});
    await page.locator(selector).first().waitFor({state:"attached"});
    for(const n of ["Continue as guest","Not now"]){
      const b=page.getByRole("button",{name:n,exact:true});
      if(await b.isVisible().catch(()=>false))await b.click({timeout:3000}).catch(()=>{});
    }
    await page.evaluate(()=>document.fonts.ready);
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
        const tw=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
        let node;
        while((node=tw.nextNode())){
          if(!node.textContent.trim())continue;
          own.selectNodeContents(node);
          for(const q of own.getClientRects()){if(q.width){left=Math.min(left,q.left);right=Math.max(right,q.right);}}
        }
        return {text:text.replace(/\s+/g," ").slice(0,60),font:s.fontSize,weight:s.fontWeight,family:s.fontFamily,
          left:r.left,right:r.right,width:r.width,height:r.height,textLeft:left,textRight:right,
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
   await page.evaluate(()=>{
     // Representative public feed and sync states, rendered in their real containers.
     const main=document.querySelector("#app main");
     const slot=document.createElement("div");
     slot.innerHTML='<section class="community-style-section"><h2>Browse by Style</h2></section>'+
       '<section class="community-owner-publish"><a class="btn ec-action ec-action--primary" href="#/settings/account">Sync device decks to publish</a><p>8 complete decks are saved on this device.</p></section>';
     main.append(...slot.childNodes);
   });
   await take({hero:"#cards-title",section:".community-style-section>h2",eyebrows:".commander-hero-eyebrow",
     rowTitle:".community-catalog-link strong,.community-owner-publish>a",
     rowCopy:".community-catalog-link small,.community-owner-publish>p"});

   await open("#/new","#cards-title");
   await take({hero:"#cards-title",eyebrows:".magic-screen .primary-banner-caption [data-illustrated-subtitle]"});
   await open("#/tools",".tools-tile");
   await take({hero:".tools-hero h1",rowTitle:".tools-tile h2",rowCopy:".tools-tile p"});

   await open("#/settings",".settings-row");
   await take({section:".settings-group-label",rowTitle:".settings-row-copy>b",rowCopy:".settings-row-copy>small"});

   await open("#/list/gandalf","#listmain");
   await page.evaluate(()=>{
     const main=document.querySelector("#listmain");
     main.setAttribute("data-decklist-layout","grid");
     const existing=main.querySelector("#decklist-results");
     const grid=document.createElement("div");
     grid.className="grid";
     grid.dataset.typographyFixture="";
     grid.innerHTML='<div class="gc"><span class="qb n">2×</span><span class="newtag">NEW</span><span class="flag">!</span><span class="deck-card-indicators"><span class="ec-card-grid-gc">GC</span></span></div>';
     (existing||main).append(grid);
   });
   await take({badges:"[data-typography-fixture] :is(.qb,.newtag,.flag,.ec-card-grid-gc)"});

   await open("#/home","#home-title");
   await page.locator(".bar [data-a=drawer]").first().click();
   await page.locator(".drawer").waitFor({state:"visible"});
   await take({rowTitle:".drawer .dr-acct b,.drawer .dr-nav :is(a,button)>span",rowCopy:".drawer .dr-acct small"});
   await page.locator(".dr-bg").click({position:{x:width-5,y:300}});
   await page.locator(".drawer").waitFor({state:"hidden"});
   await page.locator(".explore-toggle").first().click();
   await page.locator("#explore-title").waitFor({state:"visible"});
   await take({hero:"#explore-title"});

   const expected={hero:"28px",section:"22px",links:"15px",rowTitle:"17px",rowCopy:"15px",badges:"13px",eyebrows:"13px"};
   for(const [group,size] of Object.entries(expected)){
     assert.deepEqual([...new Set(collected[group].map(x=>x.font))],[size],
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
     assert.ok(x.height<=20,label+"compact artwork badge: "+JSON.stringify(x));
     assert.ok(x.border.every(c=>c==="transparent"||/rgba\(.*,\s*0\)$/.test(c))||x.borderStyle==="none",
       label+"artwork badge outline: "+JSON.stringify(x));
   }
   assert.deepEqual(errors,[],label+"page errors");
   await context.close();
   console.log(label+"role typography passed");
  }
 }finally{
   if(browser)await browser.close();
   await host.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
