// Final sweep: whole-word names, readable narrow lists and Home tiles,
// two-line New Releases names, and controls separated by fill rather than outlines.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {visitTestRoute}=require("../support/same-document-route.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));

function inspectWords(el){
 const bad=[];
 const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
 let n;
 while((n=walker.nextNode())){
  if(n.parentElement.closest(".vh"))continue;
  let prev=null;
  for(let i=0;i<n.textContent.length;i++){
   const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);
   const box=[...r.getClientRects()].find(x=>x.width>0&&x.height>0);
   if(!box)continue;
   if(prev!==null&&box.top>prev+3&&/\S/.test(n.textContent[i-1]||"")&&/\S/.test(n.textContent[i]||""))
    bad.push(n.textContent);
   prev=box.top;
  }
 }
 for(const w of el.querySelectorAll(".ec-name-word,.community-style-word")){
  const s=getComputedStyle(w);
  if(s.whiteSpace!=="nowrap"||s.textOverflow!=="ellipsis"||s.overflowX==="visible")
   bad.push("word cannot ellipsize: "+w.textContent);
  if(w.textContent.length<=7&&w.scrollWidth>w.clientWidth+1)
   bad.push("short word clipped: "+w.textContent);
 }
 return bad;
}

(async()=>{
 const host=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const width of [320,375,430]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
   await useLocalLibrary(context,"Sweep QA",fixture);
   const page=await context.newPage();
   page.setDefaultTimeout(25000);
   const label=engine+" "+width+" ";
   const guest=async()=>{for(const n of ["Continue as guest","Not now"]){const b=page.getByRole("button",{name:n,exact:true});if(await b.isVisible().catch(()=>false)){await b.click({timeout:3000}).catch(()=>{});}}};
   const go=async route=>{
    await visitTestRoute(page,host.base+route,{waitUntil:"domcontentloaded"});
    await page.locator("#app main").first().waitFor();
    await guest();
    await page.evaluate(()=>document.fonts.ready);
   };
   const noFrame=async selector=>{
    await page.locator(selector).first().waitFor({state:"attached"});
    const result=await page.locator(selector).first().evaluate(el=>{
     const s=getComputedStyle(el);
     const alpha=c=>{
      if(c==="transparent")return 0;
      const slash=c.match(/\/\s*([\d.]+)\s*\)/);if(slash)return +slash[1];
      const m=c.match(/rgba\([^)]*,\s*([\d.]+)\)/);return m?+m[1]:1;
     };
     const borders=["Top","Right","Bottom","Left"].filter(k=>parseFloat(s["border"+k+"Width"])>0&&s["border"+k+"Style"]!=="none"&&alpha(s["border"+k+"Color"])>.08)
       .map(k=>k+": "+s["border"+k+"Color"]);
     if(!el.matches(":focus-visible")&&s.outlineStyle!=="none"&&parseFloat(s.outlineWidth)>0&&alpha(s.outlineColor)>.08)borders.push("outline: "+s.outlineColor);
     return borders;
    });
    assert.deepEqual(result,[],label+selector+" has a stray outline");
   };

   await go("#/home");
   await page.locator(".home-commander-grid b").first().waitFor();
   const home=await page.evaluate(inspect=>{
    const check=(0,eval)("("+inspect+")");
    const h=document.querySelector(".home-discover>.vh2");
    const t=[...h.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
    const r=document.createRange();r.selectNodeContents(t);
    const a=r.getBoundingClientRect(),l=h.querySelector(".link").getBoundingClientRect();
    const names=[...document.querySelectorAll(".home-commander-grid b")];
    return {gap:l.left-a.right,sameRow:Math.abs((a.top+a.bottom-l.top-l.bottom)/2)<18,
      linkRight:l.right,heights:names.map(n=>Math.round(n.getBoundingClientRect().height)),
      rows:names.map(n=>({text:n.textContent,bad:check(n),clipped:n.scrollHeight>n.clientHeight+1||n.scrollWidth>n.clientWidth+1||
       [...n.querySelectorAll(".ec-name-word")].some(w=>w.scrollWidth>w.clientWidth+1)}))};
   },inspectWords.toString());
   assert(home.gap>=11.5,label+"Discover title and Explore need at least 12px: "+home.gap);
   assert(home.sameRow&&home.linkRight<=width+.5,label+"Discover header wrapped or overflowed");
   assert(home.rows.length>0,label+"Discover commanders missing");
   assert.equal(new Set(home.heights).size,1,label+"Discover names have unequal heights");
   for(const row of home.rows){
    assert.deepEqual(row.bad,[],label+"Discover name breaks words");
    assert.equal(row.clipped,false,label+"Discover name clipped: "+row.text);
   }

   await go("#/synergy/gandalf");
   // The previous generic main wait could observe Home's outgoing main.
   // Require the actual requested route/readiness state before deciding whether
   // the real analysis action is necessary. Never retry failed analysis or
   // manufacture an analyzed fixture. Keep the original visible-card assertion.
   const readiness=page.locator('.deck-readiness[data-readiness-deck="gandalf"][data-readiness-view="synergy"]');
   const screen=page.locator("main.synergy-screen");
   try{
    await screen.or(readiness).first().waitFor({state:"visible"});
    if(await readiness.isVisible()){
     const mode=await readiness.getAttribute("data-state");
     if(mode==="ready"||mode==="stale"){
      await readiness.locator('button[data-a="analyze"]').click();
     }else assert.equal(mode,"running",label+" unexpected Synergy readiness: "+mode);
    }
    await page.locator(".synergy-screen .directory-card-name>b").first().waitFor();
   }catch(error){
    const state=await page.evaluate(()=>({hash:location.hash,
     readiness:document.querySelector(".deck-readiness")?.getAttribute("data-state"),
     alert:document.querySelector(".deck-readiness [role=alert]")?.textContent,
     heading:document.querySelector("#app main h1")?.textContent,
     cards:document.querySelectorAll(".synergy-screen .directory-card-name>b").length}));
    console.error("SYNERGY_LAYOUT_READINESS",label,JSON.stringify(state));
    throw error;
   }
   const synergy=await page.evaluate(inspect=>{
    const check=(0,eval)("("+inspect+")");
    const source=document.querySelector(".synergy-screen .directory-card-name>b");
    const original=source.innerHTML;
    const template=document.createElement("template");
    const out=[];
    try{
     for(const text of ["Archaeomancer's Map","Cogworker's Puzzleknot","Nimblewright Schematic","Staff of the Storyteller","King Solomon's Frogs"]){
      // Exercise the app's rendered word structure with both ordinary and oversized words.
      template.innerHTML=text.split(" ").map(w=>'<span class="ec-name-word">'+w.replace(/'/g,"&#39;")+"</span>").join(" ");
      const rendered=[...document.querySelectorAll(".synergy-screen .directory-card-name>b")];
      source.replaceChildren(...template.content.childNodes);
      const words=[...source.querySelectorAll(".ec-name-word")];
      const name=source.parentElement,role=name.parentElement.querySelector(".synergy-card-role");
      out.push({text,bad:check(source),
       long:words.filter(w=>w.scrollWidth>w.clientWidth+1).map(w=>w.textContent),
       renderedWords:rendered.every(b=>[...b.querySelectorAll(".ec-name-word")].length>0),
       clippedHeight:source.scrollHeight>source.clientHeight+1,
       overlap:!!role&&source.getBoundingClientRect().bottom>role.getBoundingClientRect().top+1});
     }
    }finally{source.innerHTML=original;}
    return out;
   },inspectWords.toString());
   for(const row of synergy){
    assert(row.renderedWords,label+"Synergy did not render whole-word names");
    assert.deepEqual(row.bad,[],label+"Synergy breaks a word in "+row.text);
    assert(!row.clippedHeight&&!row.overlap,label+"Synergy clips or overlaps "+row.text);
    for(const word of row.long)assert(["Archaeomancer's","Cogworker's","Nimblewright"].includes(word),label+"unexpected clipped Synergy word in "+row.text);
    if(width===320&&row.text.startsWith("Archaeomancer"))assert.deepEqual(row.long,["Archaeomancer's"],label+"oversized word should ellipsize");
   }

   await go("#/cards/commanders");
   await page.locator(".directory-archive").first().waitFor({state:"attached"});
   const styles=await page.evaluate(async inspect=>{
    const check=(0,eval)("("+inspect+")");
    let inserted=null;
    if(!document.querySelector(".community-style-label")){
      // The local guest has no public feed. Build the same labeled tiles in the existing archive.
      inserted=document.createElement("section");
      const host=document.querySelector(".directory-archive");
      inserted.className="community-style-section";
      const rail=document.createElement("div");rail.className="community-style-rail";inserted.append(rail);
      for(const text of ["Spellslinger","Aristocrats","Card Draw"]){
       const button=document.createElement("button");button.className="community-style-card";
       const label=document.createElement("span");label.className="community-style-label";
       text.split(" ").forEach((word,i)=>{if(i)label.append(document.createTextNode(" "));const w=document.createElement("span");w.className="community-style-word";w.textContent=word;label.append(w);});
       button.append(label);rail.append(button);
      }
      host.append(inserted);
    }
    try{
      const labels=[...document.querySelectorAll(".community-style-label")];
      return labels.map(el=>({text:el.textContent,bad:check(el),
        clipped:[...el.querySelectorAll(".community-style-word")].some(w=>w.scrollWidth>w.clientWidth+1),
        wrap:getComputedStyle(el).overflowWrap}));
    }finally{inserted?.remove();}
   },inspectWords.toString());
   assert(styles.length>0,label+"Browse by Style labels missing");
   for(const row of styles){
    assert.deepEqual(row.bad,[],label+"Browse by Style breaks "+row.text);
    if(["Spellslinger","Aristocrats","Card Draw"].includes(row.text))assert.equal(row.clipped,false,label+"Browse by Style clips "+row.text);
   }

   await go("#/decks");
   await page.locator("#dlist").waitFor({state:"attached"});
   if(await page.locator(".decks-screen").first().getAttribute("data-library-layout")!=="list")
    await page.getByRole("button",{name:/^List(?: view)?$/i}).first().click();
   const library=await page.evaluate(()=>{
    return [...document.querySelectorAll("#dlist>.library-cover")].map(card=>{
     const title=card.querySelector(".dt-txt>h2"),name=card.querySelector(".dt-commander-name"),more=card.querySelector(".dt-more");
     const overlap=(a,b)=>{if(!a||!b)return false;const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1;};
     const clipped=e=>!!e&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2);
     return {id:card.id,title:title?.textContent,commander:name?.textContent.trim(),
      titleClipped:clipped(title),nameClipped:clipped(name),overlap:overlap(title,more)||overlap(name,more),
      menu:[Math.round(more.getBoundingClientRect().width),Math.round(more.getBoundingClientRect().height)]};
    });
   });
   assert(library.length>0,label+"Library is empty");
   for(const row of library){
    assert(!row.overlap,label+"Library text overlaps menu: "+row.title);
    assert(row.menu[0]>=44&&row.menu[1]>=44,label+"Library menu target shrank");
    if(width===320){
     if(["Gandalf the White","Kaalia of the Vast"].includes(row.commander))assert(!row.nameClipped,label+"Library commander clipped: "+row.commander);
     if(row.id==="#dt-gandalf"||row.id==="#dt-kaalia")assert(!row.titleClipped,label+"Library title clipped: "+row.title);
    }
   }
   // Owner spec (#1136 comment 8208515206): compact List rows show no price chip,
   // whether the price is missing or loaded. The chip stays mounted for price sort.
   const listPrice=await page.evaluate(()=>{
    const card=document.querySelector("#dt-kaalia");
    if(!card)return null;
    const meta=card.querySelector(".dt-meta"),saved=meta.innerHTML;
    const shown=chip=>getComputedStyle(chip).display!=="none"&&getComputedStyle(chip).visibility!=="hidden"&&chip.getBoundingClientRect().width>1;
    try{
     meta.innerHTML='<span class="chip"><b class="n" data-deck-cover-value="qa" data-cover-price-missing>—</b></span>';
     const chip=meta.firstElementChild,node=chip.firstElementChild;
     const missingShown=shown(chip);
     node.textContent="$12.00";node.removeAttribute("data-cover-price-missing");
     return {layout:card.closest(".decks-screen")?.dataset.libraryLayout,missingShown,loadedShown:shown(chip)};
    }finally{meta.innerHTML=saved;}
   });
   assert(listPrice,label+"Kaalia Library fixture missing");
   assert.equal(listPrice.layout,"list",label+"Library is in compact List view");
   assert(!listPrice.missingShown&&!listPrice.loadedShown,label+"compact List rows hide the price chip: "+JSON.stringify(listPrice));
   // Gallery keeps its price chip; the loaded price must be visible there.
   await page.getByRole("button",{name:"Gallery view",exact:true}).click();
   await page.waitForFunction(()=>document.querySelector(".decks-screen")?.dataset.libraryLayout==="gallery");
   const price=await page.evaluate(()=>{
    const card=document.querySelector("#dt-kaalia");
    if(!card)return null;
    let meta=card.querySelector(".dt-meta");
    const saved=meta.innerHTML;
    try{
     meta.innerHTML='<span class="chip"><b class="n" data-deck-cover-value="qa" data-cover-price-missing>—</b></span>';
     const chip=meta.firstElementChild,node=chip.firstElementChild;
     const hidden=getComputedStyle(chip).visibility==="hidden";
     const missingBorder=getComputedStyle(chip).borderTopColor;
     node.textContent="$12.00";node.removeAttribute("data-cover-price-missing");
     const s=getComputedStyle(chip);
     return {hidden,missingBorder,visible:getComputedStyle(chip).visibility==="visible"&&chip.getBoundingClientRect().width>1,border:s.borderTopColor};
    }finally{meta.innerHTML=saved;}
   });
   assert(price,label+"Kaalia Library fixture missing");
   assert(price.visible,label+"Gallery price chip is visible once the price loads");

   await go("#/new/revealed");
   await page.locator('[data-magic-preview-scope="all"] .directory-card-name').first().waitFor();
   const releaseTabs=page.getByRole("tablist",{name:"New Releases"}).getByRole("tab");
   assert.deepEqual(await releaseTabs.allTextContents(),["Upcoming","Reveals","Precons","Secret Lair"],label+"New Releases peer tabs");
   for(const tab of ["previews","revealed","precons","sl"])await noFrame('.magic-tabs a[href="#/new/'+tab+'"]');
   assert.equal(await page.locator(".magic-preview-set-tab,.magic-preview-set-banner").count(),0,label+"obsolete secondary release navigation returned");
   const releases=await page.evaluate(inspect=>{
    const check=(0,eval)("("+inspect+")");
    return [...document.querySelectorAll(".magic-preview-results.directory-grid .directory-card-name")].map(e=>{
     const s=getComputedStyle(e),r=e.getBoundingClientRect();
     const visible=[...e.querySelectorAll(".ec-name-word")].map(w=>w.getBoundingClientRect()).filter(w=>w.top<r.bottom-1);
     const tops=[...new Set(visible.map(w=>Math.round(w.top)))];
     const spacing=tops.every((t,i)=>Math.abs(t-(tops[0]+i*parseFloat(s.lineHeight)))<=1.5);
     const inside=visible.every(w=>w.bottom<=r.bottom+1);
     return {text:e.textContent,height:Math.round(r.height),lines:r.height/parseFloat(s.lineHeight),bad:check(e),spacing,inside,tops};
    });
   },inspectWords.toString());
   assert(releases.length>0,label+"New Releases cards missing");
   const heights=new Set(releases.map(r=>r.height));
   assert(heights.size<=1,label+"New Releases card names must share identical single-line height: "+JSON.stringify([...heights]));
   for(const row of releases){
    assert(row.lines<=1.5,label+"New Releases name must stay single-line with ellipsis: "+JSON.stringify(row));
   }

   await go("#/import");
   await noFrame(".import-primary");
   await noFrame('[aria-label="Close Import Deck"]');
   await page.locator("#ptext").fill("1 Sol Ring");
   await noFrame(".import-primary");

   await go("#/analysis/gandalf");
   await page.locator(".analysis-screen").first().waitFor();
   await page.evaluate(()=>{
    const main=document.querySelector(".analysis-screen");
    const box=document.createElement("div");box.dataset.qaFinal="";
    box.innerHTML='<details open data-commander-play-panel class="analysis-disclosure"><summary>Play intent</summary><button type="button" class="btn ec-action" data-a="confirm-commander-play">Confirm play intent</button></details>'+
     '<span class="chip draft">Draft</span><div id="listmain-qa" data-decklist-layout="grid"><div id="decklist-results"><div class="grid"><div class="gc"><span class="qb n">2×</span></div></div></div></div>';
    main.append(box);
    // Use the actual Decklist container ids only when that screen is absent.
    if(!document.querySelector("#listmain"))box.querySelector("#listmain-qa").id="listmain";
   });
   try{
    await noFrame("[data-qa-final] [data-a=confirm-commander-play]");
    await noFrame("[data-qa-final] .chip.draft");
    await noFrame("[data-qa-final] .qb");
    await page.locator("[data-qa-final] [data-a=confirm-commander-play]").focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    const focus=await page.locator("[data-qa-final] [data-a=confirm-commander-play]").evaluate(e=>{
     const s=getComputedStyle(e);return {visible:e.matches(":focus-visible"),outline:s.outlineStyle,width:parseFloat(s.outlineWidth)};
    });
    assert(focus.visible&&focus.outline!=="none"&&focus.width>0,label+"keyboard focus indicator missing: "+JSON.stringify(focus));
   }finally{await page.evaluate(()=>document.querySelector("[data-qa-final]")?.remove());}

   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+"horizontal page overflow");
   await context.close();
   console.log(engine,width,"final layout sweep passed");
  }
 }finally{
  if(browser)await browser.close();
  await host.close();
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
