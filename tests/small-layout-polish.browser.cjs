const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const root=path.resolve(__dirname,"..");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("./support/commander-policy-browser.cjs");
let policyFixture;
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"fixtures/mme221-library-state.json"),"utf8"));
const widths=(process.env.EVERCRAFT_QA_WIDTHS||(engine==="webkit"?"320,360,390":"320,360,390,1280")).split(",").map(Number);

(async()=>{
 const server=await serveHomeScreen(()=>root);
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch());
  for(const width of widths){
   const mobile=width<760;
   const context=await browser.newContext({...(mobile?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{}),
    deviceScaleFactor:1,viewport:{width,height:mobile?844:900},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(context,"Polish QA",fixture);
   await context.route(url=>url.origin!==new URL(server.base).origin,route=>route.abort());
   const page=await context.newPage(),errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   page.setDefaultTimeout(15000);
   const label=engine+" "+width;
   await page.goto(server.base+"#/decks");
   await page.locator("#dt-kaalia .dt-meta").waitFor({state:"attached"});
   await page.evaluate(()=>document.fonts.ready);
   if(await page.locator(".decks-screen").getAttribute("data-library-layout")!=="gallery"){
    await page.getByRole("button",{name:"Gallery view",exact:true}).click();
    await page.waitForFunction(()=>document.querySelector(".decks-screen")?.dataset.libraryLayout==="gallery");
   }
   const price=await page.evaluate(()=>{
    const meta=document.querySelector("#dt-kaalia .dt-meta"),saved=meta.innerHTML;
    const screen=meta.closest(".decks-screen");
    try{
     meta.innerHTML='<span class="chip"><b class="n" data-deck-cover-value="qa" data-cover-price-missing>—</b></span>';
     const chip=meta.firstElementChild,node=chip.firstElementChild;
     const get=()=>{const s=getComputedStyle(chip);return {visibility:s.visibility,border:s.borderTopColor,display:s.display};};
     const missing=get();
     node.textContent="$12.00";node.removeAttribute("data-cover-price-missing");
     const loaded=get();
     screen.dataset.libraryLayout="list";
     const list=get();
     screen.dataset.libraryLayout="gallery";
     return {missing,loaded,list};
    }finally{screen.dataset.libraryLayout="gallery";meta.innerHTML=saved;}
   });
   assert.equal(price.missing.visibility,"hidden",label+" missing Gallery price is hidden");
   assert.notEqual(price.missing.display,"none",label+" missing price stays observable");
   assert.equal(price.loaded.visibility,"visible",label+" loaded Gallery price is visible");
   assert(["transparent","rgba(0, 0, 0, 0)"].includes(price.loaded.border),label+" Gallery price has no outline: "+price.loaded.border);
   assert(price.list.visibility==="hidden"||price.list.display==="none",label+" List price remains hidden: "+JSON.stringify(price.list));

   await page.evaluate(()=>location.hash="#/cards");
   await page.locator("#app main.directory-archive").waitFor();
   await page.evaluate(()=>document.fonts.ready);
   const layout=await page.evaluate(async()=>{
    await new Promise(r=>setTimeout(r,300));
    const main=document.querySelector("#app main.directory-archive");
    const box=document.createElement("section");
    box.className="directory-section";
    box.style.cssText="position:fixed;top:100px;left:16px;right:16px;z-index:10000;background:#111;";
    box.innerHTML='<div class="qa-results"><div class="directory-heading-row directory-search-heading"><h2 class="directory-heading">Search results</h2>'+
     '<div class="ec-instant-picker ec-instant-picker-directory"><label class="directory-inline-sort"><select class="directory-sort-select" aria-label="Sort results">'+
     '<option>Most Popular</option><option>Price: High to Low</option></select></label></div></div>'+
     '<ul class="directory-results directory-grid"><li class="fitem-row"><button class="directory-card frow"><span class="directory-card-name"><b>Gandalf, Goblins\' Bane // Flameshape</b></span></button></li></ul>'+
     '<div class="directory-set-panel"><ul class="directory-set-index">'+
     '<li class="directory-set-entry" data-set-family=""><button class="directory-set-button"><span class="directory-set-emblem"></span><span class="directory-set-name"><b>Marvel: Darkhold Destiny</b><small>MDD</small></span><span class="directory-set-count">12</span></button><button class="directory-set-family"><span>2</span><svg class="ec-icon"></svg></button></li>'+
     '<li class="directory-set-entry" data-set-family=""><button class="directory-set-button"><span class="directory-set-emblem"></span><span class="directory-set-name"><b>Large set</b><small>LGE</small></span><span class="directory-set-count">1070</span></button><button class="directory-set-family"><span>12</span><svg class="ec-icon"></svg></button></li>'+
     '<li class="directory-set-entry"><button class="directory-set-button"><span class="directory-set-emblem"></span><span class="directory-set-name"><b>Wizards Play Network 2027</b><small>PW27</small></span><span class="directory-set-count">4</span><svg class="ec-icon"></svg></button></li>'+
     '</ul></div></div>';
    main.append(box);
    const existingResults=document.getElementById("cres");
    if(existingResults)existingResults.id="cres-saved-for-polish-test";
    box.firstElementChild.id="cres";
    try{
     const lines=e=>{const r=document.createRange();r.selectNodeContents(e);return new Set([...r.getClientRects()].filter(x=>x.width>1).map(x=>Math.round(x.top))).size;};
     const h=box.querySelector(".directory-heading"),select=box.querySelector("select");
     const hr=h.getBoundingClientRect(),sr=select.getBoundingClientRect(),br=box.getBoundingClientRect();
     const name=box.querySelector(".directory-card-name"),ns=getComputedStyle(name);
     const sets=[...box.querySelectorAll(".directory-set-entry")].map(e=>({
      text:e.querySelector("b").textContent,lines:lines(e.querySelector("b")),
      width:e.querySelector(".directory-set-name").getBoundingClientRect().width,
      countRight:e.querySelector(".directory-set-count").getBoundingClientRect().right,
      wrap:getComputedStyle(e.querySelector("b")).overflowWrap,
      overflow:e.scrollWidth>e.clientWidth+1,
      related:(()=>{const f=e.querySelector(".directory-set-family");if(!f)return null;
       const count=e.querySelector(".directory-set-count"),n=f.querySelector("span"),icon=f.querySelector(".ec-icon");
       const c=count.getBoundingClientRect(),r=f.getBoundingClientRect(),i=icon.getBoundingClientRect();
       return {gap:n.getBoundingClientRect().left-c.right,buttonWidth:r.width,buttonHeight:r.height,
        contained:i.right<=r.right+.5&&r.right<=e.getBoundingClientRect().right+.5,
        countFont:getComputedStyle(count).fontSize,font:getComputedStyle(f).fontSize,
        countColor:getComputedStyle(count).color,color:getComputedStyle(f).color,
        separated:c.left>=e.querySelector(".directory-set-name").getBoundingClientRect().right};})()
     }));
     return {headingLines:lines(h),font:getComputedStyle(h).fontSize,
      heading:[hr.left,hr.top,hr.right,hr.bottom],sort:[sr.left,sr.top,sr.right,sr.bottom],
      within:sr.left>=br.left-1&&sr.right<=br.right+1&&hr.right<=br.right+1,
      cardDisplay:ns.display,cardClamp:ns.webkitLineClamp,cardWrap:ns.overflowWrap,
      cardWhite:ns.whiteSpace,cardEllipsis:ns.textOverflow,cardOverflow:ns.overflow,
      cardLines:lines(name),cardWithin:name.scrollWidth<=name.clientWidth+1||ns.overflowX==="hidden",sets};
    }finally{box.remove();if(existingResults)existingResults.id="cres";}
   });
   const [hl,ht,hr,hb]=layout.heading,[sl,st,sr,sb]=layout.sort;
   assert(layout.within,label+" search controls stay inside the directory: "+JSON.stringify(layout));
   assert(!(hl<sr-1&&sl<hr-1&&ht<sb-1&&st<hb-1),label+" heading and sort do not overlap");
   if(width>=360)assert.equal(layout.headingLines,1,label+" Search results stays on one line: "+JSON.stringify(layout));
   assert.equal(layout.cardWhite,"nowrap",label+" card names stay on one line: "+JSON.stringify(layout));
   assert.equal(layout.cardEllipsis,"ellipsis",label+" long card names end with an ellipsis");
   assert.equal(layout.cardOverflow,"hidden",label+" long card names stay inside their tile");
   assert.equal(layout.cardLines,1,label+" rendered card name occupies one line");
   assert(layout.cardWithin,label+" card name is clipped within its bounds");
   for(const set of layout.sets)assert(!set.overflow,label+" set row overflow: "+JSON.stringify(layout.sets));
   for(const set of layout.sets.filter(s=>s.related)){
    const multi=set.text==="Large set";
    const minimum=width<=374?(multi?10:18):(multi?16:18);
    assert(set.related.gap>=minimum,label+" card and related-set counts are distinct: "+JSON.stringify(layout.sets));
    if(width<=374)assert(set.related.countColor!==set.related.color,label+" related-set count uses the secondary color");
    assert(set.related.separated&&set.related.contained,label+" set counts remain inside their row");
    assert(set.related.buttonWidth>=44&&set.related.buttonHeight>=44,label+" related-set control keeps its touch target");
   }
   if(width<=374){
    assert.equal(layout.sets[0].related.countFont,"15px");
    assert.equal(layout.sets[0].related.font,"13px");
   }
   assert(Math.abs(layout.sets[0].countRight-layout.sets[1].countRight)<=1,label+" set counts remain aligned: "+JSON.stringify(layout.sets));
   if(width===360){
    assert.equal(layout.sets[0].lines,1,label+" set name fits on one line: "+JSON.stringify(layout.sets));
    assert.equal(layout.sets[1].lines,1,label+" set name fits on one line: "+JSON.stringify(layout.sets));
   }

   // Check the released Game Changer card in the unified viewer.
   const viewerContext=await browser.newContext({...(mobile?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{}),
    deviceScaleFactor:1,viewport:{width,height:mobile?844:900},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(viewerContext,"Polish viewer QA",fixture);
    policyFixture??=await commanderBrowserFixture();
    await viewerContext.route("**/*",route=>{
     const url=new URL(route.request().url()),payload=policyFixture.routes.get(url.href);
     if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
     if(url.origin===new URL(server.base).origin)return route.continue();
     return route.abort();
    });
    const viewerPage=await viewerContext.newPage();viewerPage.setDefaultTimeout(20000);
    viewerPage.on("pageerror",e=>errors.push(e.message));
    await viewerPage.goto(server.base+"#/list/gandalf");
    const tile=viewerPage.locator('[id="g-drannith-magistrate"] .open').first();
    await tile.waitFor({state:"attached"});
    await tile.evaluate(e=>{const section=e.closest(".dsec.closed");if(section)section.querySelector("button.dsec-h")?.click();});
    await tile.click();
    const panel=viewerPage.locator(".viewer .card-detail-panel");
    await panel.locator(".gcword").waitFor({state:"visible"});
    await panel.locator(".card-panel-attribution a[href]").first().waitFor({state:"visible"});
    await viewerPage.evaluate(()=>document.fonts.ready);
    const v=await panel.evaluate(panel=>{
     const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.display!=="none"&&s.visibility!=="hidden"&&!e.closest(".vh");};
     const rows=[".card-panel-name",".v-leg",".card-panel-market",".card-panel-printing",".card-panel-attribution"].map(sel=>{
      const e=panel.querySelector(sel);return e?{text:e.innerText.trim(),visible:visible(e),rect:e.getBoundingClientRect().toJSON()}:null;
     });
     const gc=panel.querySelector(".gcword"),price=panel.querySelector("#vprice");
     const walker=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT),text=[];
     while(walker.nextNode()){const n=walker.currentNode;if(n.parentElement&&visible(n.parentElement)&&n.textContent.trim())text.push(n.textContent.trim());}
     return {rows,text:text.join(" "),gc:gc.getBoundingClientRect().toJSON(),price:price?.getBoundingClientRect().toJSON(),
      gcText:gc.innerText.trim(),gcInPrice:!!gc.closest(".card-panel-market"),gcBackground:getComputedStyle(gc).backgroundColor,
      omitted:panel.querySelectorAll(".tl2,.card-panel-type,.card-panel-mana").length,
      scryfall:panel.querySelector(".card-panel-attribution a[href]")?.getAttribute("href"),height:innerHeight};
    });
    assert(v.rows.every(r=>r?.visible),label+" viewer details are visible: "+JSON.stringify(v));
    assert.equal(v.rows[0].text,"Drannith Magistrate");
    assert.equal(v.rows[1].text,"Commander · Legal");
    assert.match(v.rows[3].text,/Change printing/);
    assert.match(v.rows[4].text,/Scryfall/);
    assert.match(v.scryfall||"",/^https:\/\/scryfall\.com\//);
    for(let i=1;i<v.rows.length;i++)assert(v.rows[i].rect.top>=v.rows[i-1].rect.bottom-1,label+" final viewer order: "+JSON.stringify(v.rows));
    const legal=v.rows[1].rect;
    assert(legal.top-v.rows[0].rect.bottom<=12&&legal.left>=0&&legal.right<=width+1&&legal.top>=0&&legal.bottom<=v.height,label+" legality is directly below the name and fully visible");
    assert.equal(v.omitted,0,label+" viewer omits type line and mana cost");
    assert(!/Creature\s*[—–-]|Legendary Creature|\{\d+\}/.test(v.text),label+" type line and mana cost are not displayed: "+v.text);
    assert.equal(v.gcText,"Game Changer");
    assert(v.gcInPrice&&v.price&&v.gc.right<=v.price.left+1,label+" Game Changer pill is left of the price: "+JSON.stringify(v));
    const market=v.rows[2].rect;
    assert(v.gc.left>=market.left-1&&v.gc.left-market.left<=16&&v.gc.top>=market.top-1&&v.gc.bottom<=market.bottom+1,label+" Game Changer pill is at the left of the price row: "+JSON.stringify(v));
    assert.equal(v.gcBackground,"rgba(244, 91, 36, 0.16)",label+" Game Changer pill has an orange fill");
   }finally{await viewerContext.close();}
   assert.deepEqual(errors,[],label+" page errors");
   console.log(label,"PASS",JSON.stringify(layout));
   await context.close();
  }
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
