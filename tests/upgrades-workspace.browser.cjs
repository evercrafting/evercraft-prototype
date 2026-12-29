const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const deckId=process.env.EVERCRAFT_UPGRADES_DECK||"gisa",wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const w=Number(process.env.EVERCRAFT_QA_WIDTH||390);
const shot=process.env.EVERCRAFT_UPGRADES_SHOTS,offlineArt=process.env.EVERCRAFT_UPGRADES_EXPECT_MISSING==="1";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:w,height:844},
    serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Upgrades QA",{prefs:{noInfinite:true,budget:20}});
  const genuine=process.env.EVERCRAFT_UPGRADES_ART;
  const missing=new Set();
  await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection"){
      const req=route.request().postDataJSON()?.identifiers||[];
      const fs=require("node:fs"),path=require("node:path");
      const data=req.flatMap(({name})=>{
        if(!name)return [];
        const lookup=genuine&&path.join(genuine,"card-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/-$/,"")+".json");
        if(lookup&&fs.existsSync(lookup))return [JSON.parse(fs.readFileSync(lookup,"utf8"))];
        console.log("MISSING METADATA",name);
        return [];
      });
      return route.fulfill({json:{object:"list",data,not_found:req.filter(({name})=>!data.some(c=>c.name===name)),has_more:false}});
    }
    if(url.hostname==="cards.scryfall.io"){
      const key=url.pathname.replace(/^\//,"").replaceAll("/","_");
      const found=genuine&&require("node:path").join(genuine,key);
      if(found&&require("node:fs").existsSync(found))return route.fulfill({path:found});
      if(!missing.has(url.pathname)){missing.add(url.pathname);console.log("AUTHENTIC IMAGE",url.href)}
    }
    return route.abort();
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error("PAGE",e.message)});
  page.setDefaultTimeout(25000);
  await page.goto(host.base+"#/analysis/"+deckId);
  await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
  await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:50000});
  await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
  const up=page.locator(".upgrades-screen"),cards=up.locator(".up-swap"), selected=up.locator("#upgrade-batch");
  const preview=page.getByRole("dialog",{name:"Preview swap",exact:true});
  const saved=()=>page.evaluate(id=>JSON.parse(localStorage.ec5).decks[id],deckId);
  const base=await saved();
  await cards.first().waitFor();
  assert(await up.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.equal(await up.locator(".up-synergy-preview [data-synergy-name]").count(),3);
  const pair=await cards.first().locator(".up-card-pair .swap-side button").evaluateAll(nodes=>nodes.map(i=>{
    const r=i.getBoundingClientRect();return [r.width,r.height,getComputedStyle(i).filter]
  }));
  assert(Math.abs(pair[0][0]-pair[1][0])<1&&Math.abs(pair[0][1]-pair[1][1])<1,JSON.stringify(pair));
  assert(pair.every(([width,height,filter])=>width>=105&&Math.abs(width/height-488/680)<.02&&filter==="none"));
  const artRows=up.locator(".up-swap").first().locator(".swap-side img").or(up.locator(".up-synergy-grid img"));
  await up.locator(".up-synergy-grid").scrollIntoViewIfNeeded();
  await up.locator(".up-swap").first().scrollIntoViewIfNeeded();
  const artSnapshot=()=>artRows.evaluateAll(imgs=>imgs.map(im=>({alt:im.alt,src:(im.currentSrc||im.src).slice(0,160),width:im.naturalWidth,hidden:im.hidden,card:im.closest("button")?.ariaLabel})));
  if(offlineArt){
    const missing=up.locator(".up-card-pair .img-fallback").first();
    await missing.waitFor();
    assert(await missing.getByText("Image unavailable").isVisible());
    assert.equal(await missing.locator("img").count(),0);
    assert(await up.locator(".up-synergy-grid img[hidden]").count()>=1);
    console.log("No-art canary: named fallback and no broken image icon PASS");
    return;
  }
  try{
    await page.waitForFunction(()=>[...document.querySelector(".up-swap").querySelectorAll(".swap-side img"),...document.querySelectorAll(".up-synergy-grid img")].filter(im=>!im.hidden&&im.complete&&im.naturalWidth>=480).length>=5,null,{timeout:15000});
    const resolved=await artSnapshot();
    assert.equal(resolved.length,5);
    assert(resolved.every(im=>!im.hidden&&im.width>=480));
    if(deckId==="gisa"){
      const known={"Open Vindictive Lich":"0120b644-477d-4297-b94f-56120a384bc2",
        "Open Silversmote Ghoul":"c50a8053-7e79-4e0f-8e72-8df089377cd1",
        "Open Cemetery Reaper":"9008e94a-cfec-473f-ae75-57586e45098d",
        "Open Boneyard Desecrator":"d43981b1-60c8-4896-8885-b07e73b99b30"};
      for(const im of resolved)if(known[im.card])assert(im.src.includes(known[im.card]),JSON.stringify(im));
    }
    console.log("Verified exact artwork",resolved);
  }catch(error){console.error("ART SNAPSHOT",JSON.stringify(await artSnapshot()));throw error}
  const filters=async(kind,value)=>{
    await up.locator(kind==="focus"?"#upgoal":"#upbudget").click();
    const sheet=page.getByRole("dialog",{name:kind==="focus"?"Upgrade focus":"Card budget"});
    await sheet.locator('[data-a="upgrade-filter-value"][data-value="'+value+'"]').click();
    await sheet.waitFor({state:"detached"});
  };
  const pageSnap=async label=>{if(shot)await page.screenshot({path:shot+"/"+(wk?"webkit":"chromium")+"-"+deckId+"-"+w+"-"+label+".png"})};
  await up.locator(".up-swap").first().scrollIntoViewIfNeeded();
  await pageSnap("workspace");
  await up.locator(".up-synergy-grid").scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>[...document.querySelectorAll(".up-synergy-grid img")].every(im=>im.checkVisibility?.()!==false&&im.getBoundingClientRect().width>80&&im.naturalWidth>=480));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await pageSnap("curated");
  const first=cards.first();
  await first.locator('[data-a="upbatch"]').click();
  assert.equal(await selected.locator("b").textContent(),"1");
  const second=cards.nth(1);
  await second.getByRole("button",{name:"Preview swap",exact:true}).click();
  await preview.waitFor();
  assert(await preview.getByText("No changes yet.",{exact:false}).count());
  assert(await preview.getByText("Estimated purchase cost",{exact:true}).count());
  assert(await preview.getByText("Estimated deck-value change",{exact:true}).count());
  assert.deepEqual((await saved()).cards,base.cards,"Opening Preview cannot edit saved deck");
  if(await preview.getByRole("button",{name:/^Open /}).first().count()){
    await preview.getByRole("button",{name:/^Open /}).first().focus();
    await page.keyboard.press("Enter");
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    await viewer.waitFor();
    assert.equal(await viewer.locator("[data-print],[data-a=remove]").count(),0);
    await viewer.getByRole("button",{name:"Close and return"}).click();
    await preview.waitFor();
  }
  await pageSnap("preview");
  await preview.getByRole("button",{name:"Close"}).click();
  assert.equal(await selected.locator("b").textContent(),"1","Preview keeps independent selection");
  await filters("budget","5");
  assert.equal(await selected.locator("b").textContent(),"1","Filtering does not discard a selected swap");
  assert.equal(await up.locator("#upbudget b").textContent(),"Up to $5");
  await filters("focus","interact");
  assert.equal(await selected.locator("b").textContent(),"1");
  await filters("focus","all");
  await filters("budget","20");
  const pager=up.getByRole("navigation",{name:"Result pages"});
  if(await pager.count()&&await pager.getByRole("button",{name:"Next 5"}).isEnabled()){
    const sizes=await pager.getByRole("button").evaluateAll(btns=>btns.map(x=>x.getBoundingClientRect().height));
    assert(sizes.every(value=>value>=44));
    const cues=await pager.getByRole("button").evaluateAll(btns=>btns.map(button=>{
      const icon=button.querySelector(".ec-action-direction[aria-hidden=true] svg");
      const parent=button.getBoundingClientRect(),glyph=icon?.getBoundingClientRect();
      return glyph?{path:icon.querySelector("path")?.getAttribute("d"),width:glyph.width,
        inside:glyph.x>=parent.x&&glyph.right<=parent.right,first:icon.parentElement===button.firstChild}:null;
    }));
    assert(cues.every(c=>c?.inside&&c.width===12));
    assert.notEqual(cues[0].path,cues[1].path,"Distinct backward and forward chevrons");
    assert(cues[0].first&&!cues[1].first,"Previous leads with its cue; Next ends with its cue");
    const scaled=await pager.getByRole("button").evaluateAll(buttons=>{
      const root=document.documentElement,old=root.style.fontSize;
      root.style.fontSize="32px";
      try{return buttons.map(button=>{
        const label=button.querySelector(".ec-action-label"), box=button.getBoundingClientRect();
        const range=document.createRange();range.selectNodeContents(label);
        const fragments=[...range.getClientRects()];
        return box.height>=44&&fragments.length>0&&fragments.every(rect=>rect.left>=box.left&&rect.right<=box.right);
      })}finally{root.style.fontSize=old}
    });
    assert(scaled.every(Boolean),"Pager labels and glyphs fit at 200% type size");
    assert.equal((await pager.locator("span").textContent()).trim(),"1–5");
    assert.equal(await pager.getByRole("button",{name:"Previous 5"}).isDisabled(),true);
    const firstPage=await cards.locator(".swap-add b").allTextContents();
    await pager.getByRole("button",{name:"Next 5"}).click();
    assert.equal((await pager.locator("span").textContent()).trim(),"6–10");
    const nextPage=await cards.locator(".swap-add b").allTextContents();
    assert(nextPage.length>0&&nextPage.every(name=>!firstPage.includes(name)));
    assert.equal(await selected.locator("b").textContent(),"1");
    await pager.getByRole("button",{name:"Previous 5"}).click();
    assert.deepEqual(await cards.locator(".swap-add b").allTextContents(),firstPage);
  }
  const firstKey=await first.locator('[data-a="upbatch"]').getAttribute("data-p");
  const bothIds=new Set(firstKey.split(">"));
  let anotherKey;
  for(const row of await cards.all()){
    const button=row.locator('[data-a="upbatch"]'),key=await button.getAttribute("data-p");
    if(key.split(">").some(id=>bothIds.has(id)))continue;
    await button.click();
    if(await selected.locator("b").textContent()==="2"){anotherKey=key;break}
  }
  assert(anotherKey||deckId!=="gisa","Gisa fixture should have a distinct second replacement");
  await selected.click();
  let review=page.getByRole("dialog",{name:anotherKey?"Review 2 selected swaps":"Review 1 selected swap",exact:true});
  await review.waitFor();
  assert(await review.getByText("Combined score is recalculated",{exact:false}).count());
  await pageSnap("batch");
  let apply=review.getByRole("button",{name:"Apply to draft"});
  if(anotherKey&&!await apply.isEnabled()){
    // A combined incompatibility is a real possible result: nothing may enter the draft.
    assert(await review.locator(".up-review-issues li").count()>0);
    assert.deepEqual((await saved()).cards,base.cards);
    await review.locator('button[data-p="'+anotherKey+'"]').click();
    review=page.getByRole("dialog",{name:"Review 1 selected swap",exact:true});
    apply=review.getByRole("button",{name:"Apply to draft"});
  }
  assert(await apply.isEnabled());
  await apply.click();
  await review.waitFor({state:"detached"});
  assert.deepEqual((await saved()).cards,base.cards,"Draft cannot persist before explicit save");
  const dock=page.locator("#dock");
  await dock.getByRole("button",{name:"Undo",exact:true}).click();
  assert.equal(await dock.getByRole("button",{name:"Save",exact:true}).isVisible(),false);
  assert.deepEqual((await saved()).pr,base.pr,"Undo preserves previous printing record");
  const browse=page.getByRole("button",{name:/Browse all synergies/});
  await browse.click();
  const synergies=page.getByRole("dialog",{name:"Browse all synergies",exact:true});
  await synergies.waitFor();
  const rows=synergies.locator("[data-synergy-name]");
  assert(await rows.count()>0&&await rows.count()<=12);
  const grid=synergies.getByRole("button",{name:"Grid view",exact:true}),list=synergies.getByRole("button",{name:"List view",exact:true});
  const scroll=synergies.locator(".sheet-scroll"), more=synergies.getByRole("button",{name:"Show More",exact:true});
  assert.equal(await grid.getAttribute("aria-pressed"),"true");
  const tiles=synergies.locator(".directory-results.directory-grid > li");
  assert.equal(await tiles.count(),12);
  const top=await tiles.evaluateAll(els=>els.slice(0,3).map(x=>[x.offsetWidth,x.offsetTop]));
  assert(top.every(([width,y])=>width>=80&&y===top[0][1]),JSON.stringify(top));
  await list.tap();
  assert.equal(await list.getAttribute("aria-pressed"),"true");
  await synergies.locator(".directory-results.directory-list").waitFor();
  await grid.tap();
  const sort=synergies.getByRole("combobox",{name:"Sort synergies"});
  await sort.selectOption("name");
  const alphabetical=await rows.evaluateAll(els=>els.map(e=>e.dataset.synergyName));
  assert.deepEqual(alphabetical,[...alphabetical].sort((a,b)=>a.localeCompare(b)));
  await sort.selectOption("match");
  const type=synergies.getByRole("combobox",{name:"Synergy release status"});
  await type.selectOption("released");
  assert((await rows.count())>0);
  await type.selectOption("all");
  const firstTile=await rows.first().elementHandle();
  await more.tap();
  assert.equal(await rows.count(),24);
  assert(await firstTile.evaluate(e=>e.isConnected),"Show More cannot rebuild existing image tiles");
  await rows.nth(12).scrollIntoViewIfNeeded();
  const savedTop=await scroll.evaluate(e=>e.scrollTop);
  await rows.nth(12).tap();
  await page.getByRole("dialog",{name:"Card viewer"}).getByRole("button",{name:"Close and return"}).tap();
  await synergies.waitFor();
  assert.equal(await rows.count(),24);
  assert.equal(await scroll.evaluate(e=>e.scrollTop),savedTop);
  await more.tap();
  assert(await rows.count()>24,"Another real Show More still works after the viewer");
  const search=synergies.getByRole("searchbox",{name:"Search synergies"});
  await search.fill("no match qa 8401");
  assert.equal(await rows.count(),0);
  await search.fill("");
  assert(await rows.count()>0);
  const name=await rows.first().getAttribute("data-synergy-name");
  await search.fill(name);
  assert((await rows.count())>0&&await rows.count()<=12);
  await rows.first().click();
  const viewer=page.getByRole("dialog",{name:"Card viewer"});
  await viewer.waitFor();
  await viewer.getByRole("button",{name:"Close and return"}).click();
  await synergies.waitFor();
  assert.equal(await search.inputValue(),name,"Dedicated browser restores the previous search");
  await pageSnap("synergies");
  await page.keyboard.press("Escape");
  assert.equal(await browse.evaluate(el=>document.activeElement===el),true);
  assert.deepEqual((await saved()).cards,base.cards);
  assert.deepEqual((await saved()).pr,base.pr);
  assert.equal((await saved()).runs.at(-1).at,base.runs.at(-1).at);
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+" "+w+" "+deckId+": compact workspace, immutable preview, selection survives budget/focus/paging, staged action/Undo, browsable bounded synergies and shared viewer return PASS");
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
