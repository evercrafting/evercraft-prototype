const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const prototype=require("../fixtures/viewer-printings.json")[0];
const templateSet=(code,name,count,parent_set_code)=>({object:"set",id:"set-"+code,code,name,card_count:count,parent_set_code,release_date:"2025-06-13",released_at:"2025-06-13",set_type:"expansion",icon_svg_uri:"https://svgs.scryfall.io/sets/"+code+".svg"});
const sets=[templateSet("fin","Final Fantasy",28),templateSet("fic","Final Fantasy Commander",1,"fin"),templateSet("fca","Final Fantasy Through the Ages",1,"fin"),{...templateSet("lea","Limited Edition Alpha",1),released_at:"1993-08-05"}];
const uuid=(prefix,i)=>prefix+"-1111-4111-8111-"+String(i).padStart(12,"0");
const cards=Array.from({length:28},(_,i)=>{
 const id=uuid("aaaaaaaa",i+1),name=i<2?"Tifa QA":"Print QA "+String(i+1).padStart(2,"0");
 return {...prototype,object:"card",id,oracle_id:uuid("bbbbbbbb",i<2?1:i+1),illustration_id:uuid("cccccccc",i+1),image_status:"highres_scan",name,set:"fin",set_name:"Final Fantasy",collector_number:String(i+1),lang:i===1?"ja":"en",released_at:"2025-06-13",digital:false,finishes:["nonfoil"],prices:{usd:String(50-i)+".00",usd_foil:null,usd_etched:null,eur:null},image_uris:Object.fromEntries(["small","normal","large","png","art_crop"].map(t=>[t,"https://cards.scryfall.io/"+t+"/front/a/a/"+id+(t==="png"?".png":".jpg")]))};
});
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Sets QA",{prefs:{cxView:"released",cxFits:false}});
  const queries=[];let indexReads=0;
  const headers={"access-control-allow-origin":"*"};
  await ctx.route(url=>url.origin!==new URL(host.base).origin,async r=>{
   const u=new URL(r.request().url());
   if(u.hostname==="svgs.scryfall.io")return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M0 8L8 0 16 8 8 16Z"/></svg>',headers});
   if(u.hostname==="cards.scryfall.io")return r.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp",headers});
   if(u.hostname!=="api.scryfall.com")return r.abort();
   if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:{...headers,"access-control-allow-methods":"POST,GET","access-control-allow-headers":"*"}});
   if(u.pathname==="/sets"){indexReads++;return r.fulfill({json:{object:"list",data:sets,has_more:false},headers})}
   if(u.pathname==="/cards/search"&&u.searchParams.get("q")?.startsWith("set:fin")){
    const params=Object.fromEntries(u.searchParams);queries.push(params);
    const matching=params.q.includes("name:")?cards.filter(c=>c.name.toLowerCase().includes("tifa")):cards;
    const page=Number(params.page),data=matching.slice((page-1)*24,page*24);
    return r.fulfill({json:{object:"list",data,total_cards:matching.length,has_more:page*24<matching.length},headers});
   }
   if(u.pathname==="/cards/search"&&u.searchParams.get("q")?.includes("oracleid:"))return r.fulfill({json:{object:"list",data:cards.slice(0,2),has_more:false,total_cards:2},headers});
   const exact=cards.find(c=>u.pathname==="/cards/"+c.id);
   if(exact)return r.fulfill({json:exact,headers});
   if(u.pathname==="/cards/collection"){
    const ids=r.request().postDataJSON()?.identifiers||[];
    return r.fulfill({json:{object:"list",data:cards.filter(c=>ids.some(x=>x.id===c.id)),not_found:[]},headers});
   }
   return r.fulfill({status:404,json:{object:"error",status:404},headers});
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(18000);
  await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
  const tabs=page.locator(".directory-tabs [role=tab]");
  assert.deepEqual(await tabs.allInnerTexts(),["Recent","Upcoming","Printings","Sets"]);
  for(const width of [320,390]){
   await page.setViewportSize({width,height:844});
   const boxes=await tabs.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {w:r.width,h:r.height,clipped:n.scrollWidth>n.clientWidth+1}}));
   assert(boxes.every(b=>b.h>=44&&!b.clipped));
   assert(Math.max(...boxes.map(b=>b.w))-Math.min(...boxes.map(b=>b.w))<1);
  }
  await page.getByRole("tab",{name:"Sets",exact:true}).tap();
  const setList=page.locator(".directory-set-index");await setList.waitFor();
  const rows=setList.locator(".directory-set-entry");
  assert.equal(await rows.count(),2,"related sets collapse by default");
  assert.equal(await setList.locator(".directory-set-year").count(),2);
  const family=setList.getByRole("button",{name:/Expand Final Fantasy/});
  await family.tap();assert.equal(await rows.count(),4);
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});
   const geometry=await rows.evaluateAll(nodes=>nodes.map(n=>{const box=n.getBoundingClientRect(),name=n.querySelector(".directory-set-name").getBoundingClientRect(),count=n.querySelector(".directory-set-count").getBoundingClientRect();return {h:box.height,x:box.x,w:box.width,name:name.x,count:count.right,overflow:n.scrollWidth>n.clientWidth+1}}));
   for(const field of ["h","x","w","name","count"])assert(Math.max(...geometry.map(r=>r[field]))-Math.min(...geometry.map(r=>r[field]))<1,field+" must align");
   assert(geometry.every(r=>!r.overflow&&r.h>=44));
   const sortBox=await page.getByRole("button",{name:/Sort sets:/}).boundingBox();
   assert(sortBox.width<=180&&sortBox.height>=44,"set sort is a compact touch target");
  }
  await setList.getByRole("button",{name:/Collapse Final Fantasy/}).tap();
  assert.equal(await rows.count(),2);
  await page.getByRole("button",{name:/Sort sets:/}).tap();
  await page.getByRole("menuitemradio",{name:"Oldest",exact:true}).tap();
  assert.equal(await rows.first().locator(".directory-set-button").getAttribute("data-code"),"lea");
  // Every selected value must remain fully visible in the closed sort control.
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});
   for(const label of ["Most cards","A–Z","Newest","Oldest"]){
    await page.getByRole("button",{name:/Sort sets:/}).tap();
    await page.getByRole("menuitemradio",{name:label,exact:true}).tap();
    const fit=await page.locator("#directory-set-index-sort").evaluate(async select=>{
     await document.fonts.ready;
     const style=getComputedStyle(select),box=select.getBoundingClientRect();
     const heading=select.closest(".directory-set-index-heading"),outer=heading.getBoundingClientRect();
     const probe=document.createElement("span");
     for(const property of ["fontFamily","fontSize","fontWeight","fontStyle","letterSpacing","fontStretch","fontFeatureSettings"])probe.style[property]=style[property];
     Object.assign(probe.style,{position:"absolute",visibility:"hidden",whiteSpace:"nowrap",width:"max-content"});
     probe.textContent=select.selectedOptions[0].textContent;
     document.body.append(probe);
     const textWidth=probe.getBoundingClientRect().width;probe.remove();
     const range=document.createRange();range.selectNodeContents(heading.querySelector(".directory-heading"));
     const title=range.getBoundingClientRect();
     const trigger=select.closest(".ec-instant-picker").querySelector("button").getBoundingClientRect();
     // Compare with the same control's unconstrained intrinsic width, including its native arrow.
     const holders=[select.closest(".ec-instant-picker"),select.closest("label"),select];
     const saved=holders.map(el=>[el,el.getAttribute("style")]);
     let naturalWidth;
     try{
      for(const el of holders){
       el.style.setProperty("max-width","none","important");
       el.style.setProperty("width","max-content","important");
       el.style.setProperty("flex","none","important");
      }
      naturalWidth=select.getBoundingClientRect().width;
     }finally{
      for(const [el,style] of saved){if(style===null)el.removeAttribute("style");else el.setAttribute("style",style)}
     }
     // The label itself must also fit before the dropdown arrow.


     const available=box.width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-parseFloat(style.borderLeftWidth)-parseFloat(style.borderRightWidth);
     return {selected:select.selectedOptions[0].textContent,triggerLabel:select.closest(".ec-instant-picker").querySelector("button").getAttribute("aria-label"),
      textWidth,available,naturalWidth,width:box.width,fontSize:style.fontSize,caption:getComputedStyle(document.documentElement).getPropertyValue("--ec-type-caption").trim(),
      inside:box.left>=outer.left-1&&box.right<=outer.right+1&&title.right<=box.left,
      triggerMatches:Math.abs(trigger.left-box.left)<1&&Math.abs(trigger.right-box.right)<1,
      pageOverflow:document.documentElement.scrollWidth>innerWidth};
    });
    const context=label+" at "+width+"px: "+JSON.stringify(fit);
    assert.equal(fit.selected,label,context);
    assert.equal(fit.triggerLabel,"Sort sets: "+label,context);
    assert(fit.textWidth<=fit.available,"closed sort label is clipped: "+context);
    assert(fit.width+0.5>=fit.naturalWidth,"closed sort label or arrow is clipped: "+context);
    assert.equal(fit.fontSize,fit.caption,context);
    assert(fit.inside&&fit.triggerMatches&&!fit.pageOverflow,context);
   }
  }
  await page.setViewportSize({width:430,height:844});
  await page.getByRole("button",{name:/Filter sets/}).tap();
  await page.getByRole("button",{name:/Filter set year:/}).tap();
  await page.getByRole("menuitemradio",{name:"2025",exact:true}).tap();
  assert.equal(await rows.count(),3);
  await page.getByRole("button",{name:/Filter set year:/}).tap();
  await page.getByRole("menuitemradio",{name:"All years",exact:true}).tap();
  await page.getByRole("button",{name:/Filter sets/}).tap();
  await page.getByRole("button",{name:/Sort sets:/}).tap();
  await page.getByRole("menuitemradio",{name:"Newest",exact:true}).tap();
  const search=page.getByRole("searchbox",{name:"Find a set"}).or(page.getByLabel("Find a set",{exact:true})).first();
  await search.fill("Final Fantasy");
  await page.waitForFunction(()=>document.querySelectorAll(".directory-set-index>.directory-set-entry").length===3);
  assert.deepEqual(await setList.locator(".directory-set-entry").evaluateAll(nodes=>nodes.map(n=>n.dataset.setDepth)),["0","1","1"]);
  await setList.getByRole("button",{name:/^Final Fantasy \(FIN\)/}).tap();
  const gallery=page.locator("[data-set-prints=fin]");await gallery.waitFor();
  const tile=gallery.locator(".directory-card");
  assert.equal(await tile.count(),24);
  assert.equal(await tile.nth(0).locator(".directory-card-name b").innerText(),"Tifa QA");
  assert.equal(await tile.nth(1).locator(".directory-card-name b").innerText(),"Tifa QA");
  assert.equal(await tile.nth(0).getAttribute("data-directory-exact"),cards[0].id);
  assert.equal(await tile.nth(1).getAttribute("data-directory-exact"),cards[1].id);
  assert.equal(await tile.nth(1).locator(".ec-card-print-meta[data-print-set=fin][data-print-collector='2'] .ec-set-symbol").count(),1);
  assert.match(await tile.nth(1).innerText(),/FIN · #2 · JA/);
  assert.match(await tile.nth(1).locator(".directory-price").innerText(),/\$49\.00/);
  await tile.nth(1).tap();
  const detail=page.locator(".viewer.browse-card-viewer");await detail.waitFor();
  await page.waitForFunction(expected=>document.querySelector(".viewer.browse-card-viewer .slot:not(.side) .slide img.hi.on")?.getAttribute("src")?.includes(expected),cards[1].id);
  await detail.locator(".v-close").tap();await detail.waitFor({state:"detached"});
  // Let the closing viewer restore its source before performing a new scroll.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  // Observe the reached boundary in the same browser task as the scroll.
  // The next page can append before a separate waitForFunction starts and
  // extend scrollHeight beyond the correctly reached first-page boundary.
  const scrollToEnd=()=>page.locator(".directory-page").evaluate(e=>{
   e.scrollTop=e.scrollHeight;
   return {top:e.scrollTop,height:e.scrollHeight,client:e.clientHeight};
  });
  const firstBoundary=await scrollToEnd();
  assert(firstBoundary.top>0&&firstBoundary.height-firstBoundary.top-firstBoundary.client<4,"first-page bottom: "+JSON.stringify(firstBoundary));
  await page.waitForFunction(()=>document.querySelectorAll("[data-set-prints=fin] .directory-card").length===28);
  // The appended content must also be reachable; never mistake a successful
  // append for a scroll failure, or merely assert that cards exist in the DOM.
  const finalBoundary=await scrollToEnd();
  assert(finalBoundary.top>0&&finalBoundary.height-finalBoundary.top-finalBoundary.client<4,"expanded bottom: "+JSON.stringify(finalBoundary));
  assert.deepEqual(await tile.evaluateAll(nodes=>nodes.map(n=>n.dataset.directoryExact)),cards.map(c=>c.id));
  assert(queries.some(q=>q.page==="2"));
  assert(queries.filter(q=>q.q.startsWith("set:fin")).every(q=>q.unique==="prints"&&q.include_extras==="true"&&q.include_multilingual===undefined&&q.include_variations==="true"));
  await page.getByRole("button",{name:"All sets",exact:true}).tap();
  await setList.waitFor();assert.equal(await setList.locator(".directory-set-entry").count(),3);
  assert.equal(await search.inputValue(),"Final Fantasy");assert.equal(indexReads,1);
  assert.deepEqual(errors,[]);
  await ctx.close();console.log("PASS",wk?"webkit":"chromium","all sets, exact variants, multilingual art, prices, scroll, back and equal tab sizes");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
