/* Actual filtered Directory: only synthetic public catalog/printing data and local guest storage. */
const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const uid=n=>"11112222-3333-4444-8555-"+String(n).padStart(12,"0");
const art=id=>"https://cards.scryfall.io/large/front/1/1/"+id+".jpg";
const row=(n,oracle=n,collector=n)=>({
  object:"card",id:uid(n),oracle_id:uid(100+oracle),name:"Continuity QA "+oracle,
  lang:"en",layout:"normal",mana_cost:"{W}",cmc:1,type_line:"Creature — Human Cleric",
  oracle_text:"Whenever another creature enters, you gain 1 life.",colors:["W"],color_identity:["W"],
  keywords:[],legalities:{commander:"legal"},games:["paper"],digital:false,promo:false,border_color:"black",
  frame:"2015",set:"clb",set_name:"Commander Legends",set_type:"draft_innovation",
  collector_number:String(collector),rarity:"common",released_at:"2022-06-10",edhrec_rank:100+oracle,
  finishes:["nonfoil","foil"],prices:{usd:"1.50",usd_foil:"2.50"},image_uris:{small:art(uid(n)),normal:art(uid(n)),large:art(uid(n))}
});
const rows=[1,2,3,4].map(n=>row(n)),alternate=row(9,1,99);
const alternateNormal=art(alternate.id).replace("/large/","/normal/");
// Corner-safe enlarged bitmaps replace the visible src with a blob of the same
// pixels. The original artwork URL is kept on data-ec-corner-source.
alternate.image_uris.normal=alternateNormal;alternate.image_uris.small=alternateNormal;
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 let releaseLarge;
 try{
  const c=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(c,"Card continuity QA");
  let largeRequests=0;
  const largeGate=new Promise(resolve=>{releaseLarge=resolve});
  await c.route(url=>url.origin!==new URL(host.base).origin,async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
      const query=url.searchParams.get("q")||"",oracle=query.match(/oracleid:([a-f0-9-]+)/)?.[1];
      const data=oracle?(oracle===rows[0].oracle_id?[alternate,rows[0]]:rows.filter(r=>r.oracle_id===oracle)):rows;
      return route.fulfill({json:{object:"list",data,total_cards:data.length,has_more:false},headers:{"access-control-allow-origin":"*"}});
    }
    if(url.hostname==="cards.scryfall.io"||url.hostname==="api.scryfall.com"&&url.searchParams.get("format")==="image"){
      if(url.href===art(alternate.id)){largeRequests++;await largeGate;}
      const bitmap=url.href===alternateNormal?"../img/ghoulcaller-gisa.webp":"../img/ghoulcaller-gisa-lg.webp";
      return route.fulfill({path:path.resolve(__dirname,bitmap),contentType:"image/webp",headers:{"access-control-allow-origin":"*"}});
    }
    return route.abort();
  });
  const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(18000);
  await p.goto(host.base+"#/cards");
  await p.getByRole("button",{name:/Advanced filters/}).tap();
  const form=p.locator(".directory-filter-form");
  // Set the actual filter controls through their native click semantics.
  // Mobile WebKit's forced pointer click on a visually hidden checkbox
  // can land on its styled label instead of the input.
  for(const selector of ['input[name="colorPip"][value="W"]','input[name="effect"][value="lifegain"]']){
    const input=form.locator(selector);
    await input.evaluate(el=>{if(!el.checked)el.click();});
    assert(await input.isChecked());
  }
  await form.getByRole("button",{name:"Apply filters"}).tap();
  await form.waitFor({state:"hidden"});
  const tiles=p.locator('[data-release-group="directory-search"] [data-cxpick]');
  await tiles.first().waitFor();
  assert.equal(await tiles.count(),4);
  const tile=tiles.filter({hasText:"Continuity QA 1"}).first();
  await tile.scrollIntoViewIfNeeded();
  const scroll=await p.locator("main.directory-page").evaluate(el=>{window.originalDirectory=el;return el.scrollTop;});
  await tile.click();
  const detail=p.locator(".cdsheet"),dialog=p.locator(".lb");
  await detail.locator('[data-cdp="'+alternate.id+'"]').waitFor();
  await detail.locator('[data-cdp="'+alternate.id+'"]').click();
  await detail.locator('[data-cdf="foil"]').click();
  await p.waitForFunction(id=>{
    const img=document.querySelector("#cdimg img");
    return img?.naturalWidth>0&&((img?.dataset?.ecCornerSource&&img.getAttribute("src")===img.dataset.ecCornerBlob)?img.dataset.ecCornerSource:(img?.currentSrc||"")).includes(id);
  },alternate.id);
  await detail.evaluate(el=>{window.originalDetail=el;window.originalClose=el.querySelector(".cdx");});
  const open=async(id)=>{
    // Selecting a finish scrolls the sheet to its lower controls. Return
    // to the card like a user would; clipped-off artwork is intentionally
    // hidden (including its accessible fullscreen control).
    await detail.locator(".sheet-scroll").evaluate(el=>el.scrollTo({top:0,behavior:"instant"}));
    await detail.getByRole("button",{name:"View full screen"}).tap().catch(async error=>{
      console.error("detail entrance",await detail.evaluate(el=>({
        inert:el.inert,scroll:el.querySelector(".sheet-scroll").scrollTop,art:el.querySelector("#cdimg")?.outerHTML,
        dialogs:[...document.querySelectorAll('[role="dialog"]')].map(d=>d.className)
      })),errors);
      throw error;
    });
    await p.waitForFunction(id=>((el)=>(el?.dataset?.ecCornerSource&&el.getAttribute("src")===el.dataset.ecCornerBlob)?el.dataset.ecCornerSource:(el?.currentSrc||""))(document.querySelector(".lb.in:not(.is-shared-moving) .lb-img:not([aria-hidden])")).includes(id),id);
  };
  const next=async id=>{
    await dialog.press("ArrowRight");
    await p.waitForFunction(id=>((el)=>(el?.dataset?.ecCornerSource&&el.getAttribute("src")===el.dataset.ecCornerBlob)?el.dataset.ecCornerSource:(el?.currentSrc||""))(document.querySelector(".lb-img:not([aria-hidden])")).includes(id),id);
  };
  const check=async(row)=>{
    await dialog.waitFor({state:"detached"});
    assert.equal(await detail.locator(".cd-meta h3").innerText(),row.name);
    assert.match(await detail.locator("#cdimg img").evaluate(img=>(img.dataset.ecCornerSource&&img.getAttribute("src")===img.dataset.ecCornerBlob)?img.dataset.ecCornerSource:(img.getAttribute("src")||"")),new RegExp(row.id));
    assert.match(await detail.locator("#cdset").innerText(),new RegExp("#"+row.collector_number+"(?:\\s|$)"));
    assert(await detail.evaluate(el=>el===window.originalDetail&&el.querySelector(".cdx")===window.originalClose&&!el.inert),"same detail, chrome and modal ownership");
    await p.waitForFunction(()=>document.activeElement===document.querySelector(".cdsheet [data-a=directory-detail-enlarge]"));
    assert.equal(await p.locator(".lb-shared-source-hidden").count(),0);
    assert(await p.locator("main.directory-page").evaluate((el,y)=>el===window.originalDirectory&&Math.abs(el.scrollTop-y)<=1,scroll));
  };
  // Hold the exact preferred large image, not the visible normal image.
  // A single real tap must mount a decoded fullscreen card on its first frame,
  // before releasing the high-resolution request. No eventual/second-tap pass.
  await detail.locator(".sheet-scroll").evaluate(el=>el.scrollTo({top:0,behavior:"instant"}));
  await detail.getByRole("button",{name:"View full screen"}).evaluate(button=>{
    window.firstFullscreenFrame=null;
    button.addEventListener("click",()=>requestAnimationFrame(()=>{
      const lb=document.querySelector(".lb"),image=lb?.querySelector(".lb-img");
      window.firstFullscreenFrame={mounted:!!lb,decoded:!!image?.complete&&image.naturalWidth>0,source:((image?.dataset?.ecCornerSource&&image.getAttribute("src")===image.dataset.ecCornerBlob)?image.dataset.ecCornerSource:(image?.currentSrc||"")),rect:image?.getBoundingClientRect().width};
    }),{once:true});
  });
  await open(alternate.id);
  await p.waitForFunction(()=>window.firstFullscreenFrame!==null);
  assert(largeRequests>0,"large artwork is genuinely held");
  const first=await p.evaluate(()=>window.firstFullscreenFrame);
  assert(first.mounted&&first.decoded&&first.rect>0,JSON.stringify(first));
  assert.equal(first.source,alternateNormal);
  assert.equal(await dialog.locator(".lb-img").count(),1);
  const settledBounds=await dialog.locator(".lb-img").boundingBox();
  releaseLarge();
  await p.waitForFunction(url=>((el)=>(el?.dataset?.ecCornerSource&&el.getAttribute("src")===el.dataset.ecCornerBlob)?el.dataset.ecCornerSource:(el?.currentSrc||""))(document.querySelector(".lb .lb-img"))===url&&document.querySelector(".lb .lb-img")?.naturalWidth>0,art(alternate.id));
  const visible=await dialog.locator(".lb-img").evaluate((img,url)=>{
    const src=img.getAttribute("src")||"";
    const blobFromExactSource=src.startsWith("blob:")&&img.dataset.ecCornerBlob===src&&img.dataset.ecCornerSource===url;
    return {loaded:img.complete&&img.naturalWidth>0,original:img.currentSrc===url,blobFromExactSource,src,currentSrc:img.currentSrc};
  },art(alternate.id));
  assert(visible.loaded&&(visible.original||visible.blobFromExactSource),"visible enlarged image is the released large artwork or the corner-safe blob made from it "+JSON.stringify(visible));
  assert.equal(await dialog.locator(".lb-img").count(),1,"resolution promotion must keep a single authoritative card");
  assert.deepEqual(await dialog.locator(".lb-img").boundingBox(),settledBounds,"no late resize or framing jump");
  await next(rows[1].id); await next(rows[2].id);
  // Actual DOM touch pointer stream. While held, the underlying detail must be
  // the committed card, and the single matte already revealing it.
  const held=await dialog.evaluate(async lb=>{
    const send=(type,y)=>lb.dispatchEvent(new PointerEvent(type,{pointerType:"touch",pointerId:19,isPrimary:true,bubbles:true,cancelable:true,clientX:178,clientY:y}));
    send("pointerdown",350);send("pointermove",400);
    await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
    const state={name:document.querySelector(".cd-meta h3").textContent,
      shade:Number(getComputedStyle(lb.querySelector(".lb-bg")).opacity),
      close:Number(getComputedStyle(lb.querySelector(".lb-x")).opacity),
      matte:getComputedStyle(lb).backgroundColor,
      hidden:getComputedStyle(document.querySelector("#cdimg")).visibility};
    send("pointermove",510);send("pointerup",525);
    return state;
  });
  assert.equal(held.name,rows[2].name);
  assert(held.shade<.9&&held.close<.9,JSON.stringify(held));
  assert.equal(held.matte,"rgba(0, 0, 0, 0)");
  assert.equal(held.hidden,"hidden");
  await check(rows[2]);
  await open(rows[2].id);await next(rows[3].id);
  await dialog.getByRole("button",{name:"Close enlarged card"}).click();
  await check(rows[3]);
  await open(rows[3].id);
  await dialog.press("ArrowLeft");
  await p.waitForFunction(id=>((el)=>(el?.dataset?.ecCornerSource&&el.getAttribute("src")===el.dataset.ecCornerBlob)?el.dataset.ecCornerSource:(el?.currentSrc||""))(document.querySelector(".lb-img:not([aria-hidden])")).includes(id),rows[2].id);
  await p.evaluate(()=>history.back());await check(rows[2]);
  await p.emulateMedia({reducedMotion:"reduce"});
  await open(rows[2].id);await dialog.press("ArrowLeft");
  await p.waitForFunction(id=>((el)=>(el?.dataset?.ecCornerSource&&el.getAttribute("src")===el.dataset.ecCornerBlob)?el.dataset.ecCornerSource:(el?.currentSrc||""))(document.querySelector(".lb-img:not([aria-hidden])")).includes(id),rows[1].id);
  await p.keyboard.press("Escape");await check(rows[1]);
  await detail.getByRole("button",{name:"Close card detail"}).click();
  await detail.waitFor({state:"detached"});
  assert.equal(await tiles.count(),4);assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+": filtered Directory alternate foil → multi-card full view → held swipe, X, Back, reduced-motion Escape; exact selection, single matte, stable sheet/chrome, scroll PASS");
 }finally{releaseLarge?.();await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
