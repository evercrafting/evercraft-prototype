// Card Directory polish contract:
// - Grid view tiles show full card art, name, exact set symbol / collector number,
//   and price. No floating finish sparkle. Art, title, metadata and price rows align.
// - List view keeps set · collector number · legality and finish, and marks Foil /
//   Etched with the inline sparkle right next to the word; Non-foil has no sparkle.
const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const live=require("./fixtures/card-directory-live-releases.json");
const astralPrints=require("./fixtures/astral-cornucopia-printings.json");
const viewerPrints=require("./fixtures/viewer-printings.json");
const searchCards=[...viewerPrints,...viewerPrints.map((c,i)=>({...c,id:"d4444444-4444-4444-8444-"+String(i+1).padStart(12,"0"),oracle_id:"e5555555-5555-4555-8555-"+String(i+1).padStart(12,"0"),name:c.name+" Token"}))]
  .map((c,i)=>({object:"card",lang:"en",...c,finishes:i%2?["foil"]:(c.finishes||["nonfoil"])}));
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||390),height=Number(process.env.EVERCRAFT_QA_HEIGHT||844);
const shots=process.env.EVERCRAFT_POLISH_SHOTS||"";

async function gridAudit(list,label){
  const data=await list.evaluate(ul=>{
    const tiles=[...ul.querySelectorAll(":scope>li>.directory-card")];
    return {editorial:!!ul.closest(".directory-archive"),cls:ul.className,columns:getComputedStyle(ul).gridTemplateColumns.split(" ").length,tiles:tiles.map(t=>{
      const r=s=>{const n=t.querySelector(s);if(!n)return null;const b=n.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height,bottom:b.bottom}};
      return {name:t.querySelector(".directory-card-name b")?.textContent||"",
        sparkles:t.querySelectorAll(".ec-card-print-sparkle,.directory-card-indicators [data-card-grid-finish]").length,
        printIds:t.querySelectorAll(".ec-card-print-meta").length,metaSet:t.querySelector(".ec-card-print-meta")?.dataset.printSet,collector:t.querySelector(".ec-card-print-meta")?.dataset.printCollector,symbol:t.querySelectorAll(".ec-card-print-meta .ec-set-symbol").length,
        text:t.innerText,art:r(".directory-card-art"),title:r(".directory-card-name"),meta:r(".ec-card-print-meta"),price:r(".directory-price"),cardBottom:t.getBoundingClientRect().bottom};
    })};
  });
  assert.match(data.cls,/directory-grid/,label+" is grid view");
  const columns=data.columns;
  const editorial=data.editorial;
  assert.ok(columns>=2,label+" grid has columns");
  assert.ok(data.tiles.length>=columns,label+" rendered a full row, got "+data.tiles.length);
  const sparkles=data.tiles.reduce((n,t)=>n+t.sparkles,0),printIds=data.tiles.reduce((n,t)=>n+t.printIds,0);
  assert.equal(sparkles,0,label+" grid tiles must not show a floating foil sparkle");
  assert.equal(printIds,data.tiles.length,label+" exactly one printing identity per tile");
  for(const t of data.tiles){
    assert.doesNotMatch(t.text,/Non-foil|\bFoil\b|Etched/,"grid tile text has no finish clutter: "+t.text);
    assert.ok(t.metaSet&&t.collector&&t.symbol===1,label+" exact set, collector number and symbol: "+t.name);
    assert.ok(t.art&&t.title&&t.meta&&t.price,label+" tile has art, name, exact printing and price: "+t.name);
    assert.ok(Math.abs(t.art.w/t.art.h-146/204)<.02,label+" art frame keeps 146/204: "+t.name);
    assert.ok(t.meta.y>=t.title.bottom-1&&t.price.y>=t.meta.bottom-1,label+" metadata then price render below name: "+t.name);
  }
  let rows=0;const rowGeometry=[];
  // Column gaps inside each row and row gaps between consecutive rows are uniform.
  const gaps={col:[],row:[]};
  for(let i=0;i<data.tiles.length;i++){
    const t=data.tiles[i],next=data.tiles[i+1],below=data.tiles[i+columns];
    if(next&&Math.abs(next.art.y-t.art.y)<1)gaps.col.push(next.art.x-(t.art.x+t.art.w));
    if(below&&!data.editorial)gaps.row.push(below.art.y-t.price.bottom);
    // Editorial Stack: prices follow their own name, so row rhythm is measured from
    // the lowest tile bottom in the row (tiles stretch to the row height).
    if(below&&data.editorial){const rowEnd=Math.max(...data.tiles.slice(i-i%columns,i-i%columns+columns).map(x=>x.cardBottom));gaps.row.push(below.art.y-rowEnd);}
  }
  for(const k of ["col","row"])if(gaps[k].length>1)
    assert.ok(Math.max(...gaps[k])-Math.min(...gaps[k])<1,label+" "+k+" gaps are not uniform: "+gaps[k].map(g=>g.toFixed(2)));
  // Approved Option 1: every grid art frame carries the 1px hairline rim + drop shadow.
  const shadows=await list.locator(":scope>li>.directory-card>.directory-card-art").evaluateAll(nodes=>nodes.map(n=>{
    const cs=getComputedStyle(n);return {shadow:cs.boxShadow,cached:cs.borderImageSource.startsWith('url("data:image/png;base64,'),slice:cs.borderImageSlice,width:cs.borderImageWidth,outset:cs.borderImageOutset};
  }));
  for(const sh of shadows){
    if(sh.cached){assert.deepEqual(sh,{shadow:"none",cached:true,slice:"136",width:"68px",outset:"52px"},label+" cached approved frame geometry");}
    else assert.ok(/rgba\(255, 255, 255, 0\.22\) 0px 0px 0px 1px/.test(sh.shadow)&&/rgba\(0, 0, 0, 0\.9\) 0px 10px 22px/.test(sh.shadow),label+" fallback frame has the original hairline and drop shadow: "+sh.shadow);
  }
  // All art frames across the whole grid share one width and one height.
  const allW=data.tiles.map(t=>t.art.w),allH=data.tiles.map(t=>t.art.h);
  assert.ok(Math.max(...allW)-Math.min(...allW)<1,label+" art widths differ across the grid");
  assert.ok(Math.max(...allH)-Math.min(...allH)<1,label+" art heights differ across the grid");
  for(let i=0;i+columns-1<data.tiles.length;i+=columns){
    const row=data.tiles.slice(i,i+columns);
    if(Math.max(...row.map(t=>t.art.y))-Math.min(...row.map(t=>t.art.y))>1)continue; // partial trailing row
    rows++;
    const spread=get=>Math.max(...row.map(get))-Math.min(...row.map(get));
    // Every art frame in a row: identical width, height, top Y and bottom Y.
    for(const [key,get] of [["width",t=>t.art.w],["height",t=>t.art.h],["top",t=>t.art.y],["bottom",t=>t.art.bottom]])
      assert.ok(spread(get)<1,label+" row "+rows+" art frame "+key+" differs: "+row.map(t=>t.name+"="+get(t).toFixed(2)));
    if(editorial){
      // The revised exact-print stack aligns metadata and price beneath
      // a reserved two-line title, while retaining the original art gutter.
      for(const t of row){
        assert.ok(Math.abs(t.meta.y-t.title.bottom-3)<1,label+" metadata gutter: "+t.name);
        assert.ok(Math.abs(t.price.y-t.meta.bottom-3)<1,label+" price gutter: "+t.name);
        assert.ok(Math.abs(t.title.y-t.art.bottom-7)<1,label+" name is not 7px below art: "+t.name);
      }
      assert.ok(spread(t=>t.meta.y)<1,label+" metadata row aligns");
      assert.ok(spread(t=>t.price.y)<1,label+" price row aligns");
    }else{
    assert.ok(spread(t=>t.title.h)<1,label+" row "+rows+" title blocks differ in height: "+row.map(t=>t.title.h.toFixed(2)));
    assert.ok(spread(t=>t.price.bottom)<1,label+" row "+rows+" price bottoms misaligned: "+row.map(t=>t.name+"@"+t.price.bottom.toFixed(2)));
    // Prices stay aligned across the row even when titles wrap to different line counts.
    assert.ok(spread(t=>t.meta.y)<1,label+" metadata row aligns");
    assert.ok(spread(t=>t.price.y)<1,label+" row "+rows+" price tops misaligned: "+row.map(t=>t.name+"@"+t.price.y.toFixed(2)));
    }
    rowGeometry.push({row:rows,lines:row.map(t=>Math.round(t.title.h)),artTop:row.map(t=>+t.art.y.toFixed(2)),artBottom:row.map(t=>+t.art.bottom.toFixed(2))});
    assert.ok(spread(t=>t.art.h)<1,label+" row "+rows+" art frames differ in height: "+row.map(t=>t.art.h.toFixed(2)));
    assert.ok(spread(t=>t.title.y)<1,label+" row "+rows+" title tops misaligned: "+row.map(t=>t.name+"@"+t.title.y.toFixed(2)));
  }
  assert.ok(rows>=1,label+" checked at least one full row");
  return {tiles:data.tiles.length,columns,rows,sparkles,printIds,mixedTitleLines:rowGeometry.some(r=>new Set(r.lines).size>1)};
}

async function listAudit(list,label,{expectFoil=false}={}){
  const data=await list.evaluate(ul=>{
    const rows=[...ul.querySelectorAll(":scope>li>.directory-card")];
    return {cls:ul.className,rows:rows.map(t=>{
      const smalls=[...t.querySelectorAll(".fr-t small")].map(s=>s.textContent.trim());
      const sparkle=t.querySelector(".directory-list-finish .ec-card-print-sparkle");
      const finish=t.querySelector(".directory-list-finish");
      let aligned=null;
      if(sparkle&&finish){
        const a=sparkle.getBoundingClientRect(),b=finish.getBoundingClientRect();
        const range=document.createRange();range.selectNodeContents(finish);
        const text=[...range.getClientRects()].filter(r=>r.width>0&&r.left>=a.right-1).pop();
        aligned={sameLine:Math.abs((a.top+a.bottom)/2-(b.top+b.bottom)/2)<3,before:!!text&&a.right<=text.left+1,gap:text?text.left-a.right:null,visible:a.width>0&&a.height>0};
      }
      return {name:t.querySelector(".fr-t b")?.textContent||"",smalls,sparkles:t.querySelectorAll(".ec-card-print-sparkle").length,
        finishSparkle:!!sparkle,finishText:finish?finish.textContent.trim():"",aligned,price:!!t.querySelector(".directory-price")};
    })};
  });
  assert.match(data.cls,/directory-list/,label+" is list view");
  const listShadows=await list.locator(":scope>li>.directory-card>.directory-card-art").evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).boxShadow));
  for(const sh of listShadows)assert.ok(!/rgba\(255, 255, 255, 0\.22\)/.test(sh),label+" list thumbnails keep their existing styling: "+sh);
  assert.ok(data.rows.length>0,label+" rendered rows");
  let foil=0,nonfoil=0,datedPreviews=0;
  for(const r of data.rows){
    assert.ok(r.smalls.length>=1&&/#\s*\S+/.test(r.smalls[0]),label+" list row keeps set · collector number: "+r.name+" "+JSON.stringify(r.smalls));
    assert.ok(r.price,label+" list row keeps its price: "+r.name);
    const dateLine=r.smalls.find(s=>/^Releases /.test(s));
    if(dateLine){
      datedPreviews++;
      assert.doesNotMatch(r.smalls[0],/\(releases /i,label+" legality must not repeat the release date: "+r.name);
      const date=dateLine.split(" · ")[0].slice("Releases ".length);
      assert.equal(r.smalls.join(" ").split(date).length-1,1,label+" shows exactly one release date: "+r.name);
    }
    const finishLine=r.smalls.find(s=>/(^|· )(Foil|Non-foil|Etched)( ·|$)/.test(s))||"";
    if(/\bNon-foil\b/.test(finishLine)){nonfoil++;assert.equal(r.sparkles,0,label+" Non-foil row has no sparkle: "+r.name);}
    else if(/(^|· )(Foil|Etched)( ·|$)/.test(finishLine)){
      foil++;
      assert.ok(r.finishSparkle,label+" foil row shows the inline sparkle next to "+finishLine+": "+r.name);
      assert.equal(r.sparkles,1,label+" foil row shows exactly one sparkle: "+r.name);
      assert.ok(r.aligned&&r.aligned.visible&&r.aligned.sameLine&&r.aligned.before,label+" sparkle sits inline before the finish word: "+JSON.stringify(r.aligned));
    } else assert.equal(r.sparkles,0,label+" row without foil finish has no sparkle: "+r.name);
  }
  if(expectFoil){assert.ok(foil>=1,label+" includes a foil row");assert.ok(nonfoil>=1,label+" includes a non-foil row");}
  if(label==="Upcoming Cards list")assert.ok(datedPreviews>0,"Upcoming Cards fixture must exercise the dated preview list");
  return {rows:data.rows.length,foil,nonfoil,datedPreviews};
}

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const report={};
  try{
    const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Directory polish QA",{prefs:{cxView:"printings"}});
    const cors={"access-control-allow-origin":"*"};
    await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
      const url=new URL(route.request().url());
      if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{...cors,"access-control-allow-methods":"POST,GET","access-control-allow-headers":"*"}});
      if(url.hostname==="raw.githubusercontent.com"&&url.pathname.endsWith("/card-data/releases.json"))
        return route.fulfill({json:live,headers:cors});
      if(url.hostname==="api.scryfall.com"){
        const q=url.searchParams.get("q")||"";
        if(url.pathname==="/cards/search"&&url.searchParams.get("unique")==="prints"&&q.includes("oracleid:1bc42024-52da-4d93-8b47-544f0a4a72a1"))
          return route.fulfill({json:astralPrints,headers:cors});
        if(url.pathname==="/cards/search"){
          // Distinct cards (some foil-only) so Search grid/list have full rows and foil rows.
          const data=searchCards;
          return route.fulfill({json:{object:"list",data,has_more:false,total_cards:data.length},headers:cors});
        }
        if(url.pathname==="/cards/autocomplete")return route.fulfill({json:{data:[]},headers:cors});
        if(url.pathname==="/cards/collection")return route.fulfill({json:{data:[],not_found:[]},headers:cors});
      }
      if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"});
      return route.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(45000);
    await page.clock.setFixedTime(new Date("2026-12-21T18:00:00Z"));
    const layout=async name=>{const t=page.getByRole("button",{name,exact:true}).first();if(await t.count()&&await t.getAttribute("aria-pressed")!=="true")await t.evaluate(el=>el.click());await page.waitForTimeout(500);};
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,engine+"-"+width+"-"+name+".png")});};
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    const results=page.locator('.directory-page [data-release-group="directory"]').first();
    for(const [tab,label] of [["printings","New Printings"],["released","Recently Released"],["upcoming","Upcoming Cards"]]){
      const button=page.getByRole("tab",{name:label,exact:true});
      if(await button.getAttribute("aria-selected")!=="true")await button.evaluate(el=>el.click());
      await results.locator(".directory-card").first().waitFor();
      await page.waitForTimeout(800);
      await layout("Grid view");
      report[tab+":grid"]=await gridAudit(results,label+" grid");
      await shot(tab+"-grid");
      await layout("List view");
      report[tab+":list"]=await listAudit(results,label+" list",{expectFoil:tab==="printings"});
      await shot(tab+"-list");
      await layout("Grid view");
    }
    // See all new printings.
    await page.goto(server.base+"#/new/printings",{waitUntil:"domcontentloaded"});
    const seeAll=page.locator(".magic-printing-results");
    await seeAll.locator(".directory-card").first().waitFor();
    await page.waitForTimeout(800);
    for(const [name,view] of [["Printing grid view","grid"],["Printing list view","list"]]){
      const t=page.getByRole("button",{name,exact:true});
      if(await t.count()&&await t.getAttribute("aria-pressed")!=="true")await t.evaluate(el=>el.click());
      await page.waitForTimeout(600);
      report["seeall:"+view]=view==="grid"?await gridAudit(seeAll,"See all printings grid"):await listAudit(seeAll,"See all printings list");
      await shot("seeall-"+view);
    }
    // Search results.
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    const search=page.locator("#cq");
    await search.waitFor();
    await search.fill("sol");
    const searchResults=page.locator('[data-release-group="directory-search"]');
    await searchResults.locator("li").first().waitFor();
    await page.waitForTimeout(1000);
    await layout("Grid view");
    report["search:grid"]=await gridAudit(searchResults,"Search grid");
    await shot("search-grid");
    await layout("List view");
    report["search:list"]=await listAudit(searchResults,"Search list");
    await shot("search-list");
    assert.deepEqual(errors,[]);
    console.log(engine+" "+width+"x"+height+": Card Directory grid/list polish PASS "+JSON.stringify(report));
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
