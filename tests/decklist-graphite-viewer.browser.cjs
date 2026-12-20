const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const real=require("./fixtures/card-source-quality.json");
const tokenSet=require("./fixtures/mechanic-tokens.json")["Ellivere of the Wild Court"];
const token=tokenSet.tokens[0];
const tokenSources=require("./fixtures/decklist-graphite-tokens.json");
const authenticTokens=[token,...tokenSources.filter(row=>row.layout==="token")];
const tokenName=row=>row===token?"Virtuous":row.name;
const exact=real.find(row=>row.set==="slp"&&row.collector_number==="59");
const other=real.find(row=>row.set==="pw26"&&row.collector_number==="25");
const art=process.env.EVERCRAFT_GRAPHITE_ART;
const screen=process.env.EVERCRAFT_GRAPHITE_SHOTS;
const width=Number(process.env.EVERCRAFT_QA_WIDTH||390), wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const compare=process.env.EVERCRAFT_GRAPHITE_BASELINE;
const title="Gandalf and the Fellowship at the Last Gate of the White City";
const producerID="45851394-b8f3-4713-8239-afcb387d47c5";
const producerArt=variant=>"https://cards.scryfall.io/"+variant+"/front/4/5/"+producerID+".jpg?1783914992";
const producer={s:"ellivere-of-the-wild-court",n:"Ellivere of the Wild Court",tl:"Legendary Creature — Human Knight",
  ci:["G","W"],legal:"legal",oid:tokenSet.id,sid:producerID,set:"WOC",cn:"2",ot:tokenSet.oracle,mv:4,
  remote:{normal:producerArt("normal"),large:producerArt("large")}};
const entries={"gandalf-the-white":1,"ajani-strength-of-the-pride":1,"esper-sentinel":1,"soul-warden":1,
  "halo-fountain":1,"sol-ring":1,"rabble-rousing":1,"swords-to-plowshares":2,"austere-command":1,
  "sejiri-shelter-sejiri-glacier":1,"ellivere-of-the-wild-court":1,plains:94};
const now=Date.parse("2026-12-14T01:00:00Z");
const selected={id:exact.id,set:exact.set,cn:exact.collector_number,lang:"en",finish:"foil",
  large:exact.image_uris.large,normal:exact.image_uris.normal};
const deck={id:"graphite",name:title,cmd:["gandalf-the-white"],cards:entries,pr:{"sol-ring":selected},
  created:now-86400000,edited:now-6000,status:"draft",notes:[],tests:[],runs:[],visibility:"private",
  newAt:{"ajani-strength-of-the-pride":now-60000}};
async function setup(page,base){
  await page.clock.setFixedTime(now);
  await page.goto(base+"#/list/graphite",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:title}).waitFor();
}
(async()=>{
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const host=await serveHomeScreen(()=>compare||process.cwd());
 const origin=new URL(host.base).origin;
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},
    serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Graphite QA",{decks:{graphite:deck,graphite100:{...deck,id:"graphite100",name:"Exactly 100, but not legal",cards:{...entries,plains:88}}},cardDB:{[producer.s]:producer}});
  await ctx.route(url=>url.origin!==origin,async route=>{
    const url=new URL(route.request().url());
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"content-type","access-control-allow-methods":"GET,POST,OPTIONS"};
    if(url.hostname==="api.scryfall.com"){
      if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
      if(url.pathname.endsWith("/collection")){
        const ids=route.request().postDataJSON()?.identifiers||[];
        const prints=[exact,other,token,...tokenSources,{id:producerID,oracle_id:tokenSet.id,
          name:producer.n,all_parts:[{...token,component:"token"}]}];
        return route.fulfill({json:{data:ids.map(i=>prints.find(x=>(i.id&&x.id===i.id)||(i.oracle_id&&x.oracle_id===i.oracle_id)||(i.set&&x.set===i.set&&x.collector_number===i.collector_number))).filter(Boolean),not_found:[]},headers});
      }
      if(url.pathname.endsWith("/search"))return route.fulfill({json:{data:[exact,other].filter(x=>(url.searchParams.get("q")||"").includes(x.oracle_id)||/sol ring/i.test(url.searchParams.get("q")||"")),has_more:false},headers});
      const hit=[exact,other,token,...tokenSources].find(x=>url.pathname.endsWith("/"+x.id)||url.pathname.endsWith("/"+x.set+"/"+x.collector_number));
      return route.fulfill({status:hit?200:404,json:hit||{},headers});
    }
    if(url.hostname==="cards.scryfall.io"){
      const id=url.pathname.match(/[0-9a-f-]{36}/)?.[0],variant=url.pathname.split("/")[1];
      const filepath=id&&art&&path.join(art,id+"-"+variant);
      if(filepath&&fs.existsSync(filepath))return route.fulfill({path:filepath,contentType:variant==="png"?"image/png":["grid","display"].includes(variant)?"image/webp":"image/jpeg"});
    }
    return route.abort();
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(35000);
  await setup(page,host.base);
  const dl=page.locator("#listmain"),fixture=page.locator("#g-sol-ring .cardimg"),tokenCard=page.getByRole("button",{name:"Enlarge Virtuous token"});
  const sc=await dl.locator("#subtotal").innerText();
  assert.equal(sc,"106");
  if(art){
    for(const row of authenticTokens){
      const img=page.getByRole("button",{name:"Enlarge "+tokenName(row)+" token",exact:true}).locator("img");
      await img.waitFor();
      await img.evaluate(node=>{node.loading="eager";return node.decode()});
    }
  }
  const metrics=await dl.evaluate(node=>{
    const gs=[...node.querySelectorAll("#decklist-results .dsec")].filter(e=>e.querySelector(".cardimg"));
    const width=e=>e.getBoundingClientRect().width;
    const css=e=>getComputedStyle(e);
    const result=gs.map(section=>{
      const grid=section.querySelector(".grid"),image=grid.querySelector(".cardimg");
      return {type:section.id,count:grid.children.length,x:parseFloat(css(grid).columnGap),y:parseFloat(css(grid).rowGap),
        color:css(grid).backgroundColor,paint:css(grid).backgroundImage,edge:css(image).outlineWidth,filter:css(image).filter,
        width:width(image),height:image.getBoundingClientRect().height,cols:css(grid).gridTemplateColumns.split(" ").length};
    });
    const token=node.querySelector('.tk[data-token-name="Virtuous"] .tk-img');
    return {result,title:node.querySelector(".decklist-title-text").getBoundingClientRect().toJSON(),
      field:node.querySelector(".decklist-browse")?css(node.querySelector(".decklist-browse")).backgroundColor:null,
      tokenWidth:token&&width(token),tokGap:token&&css(token.closest(".tk-grid")).columnGap,
      tokEdge:token?.querySelector("img")?css(token.querySelector("img")).outlineWidth:null,
      warning:node.querySelector("#vstrip").innerText,warningHeight:node.querySelector("#vstrip").clientHeight,
      overflow:node.scrollWidth-node.clientWidth};
  });
  console.log(JSON.stringify(metrics));
  if(screen){
    const snap=(name)=>page.screenshot({path:path.join(screen,[wk?"webkit":"chromium",width,compare?"before":"after",name].join("-")+".png")});
    await snap("header");
    await page.locator("#sec-Planeswalker").evaluate(el=>el.scrollIntoView({block:"center"}));
    await snap("singleton");
    if(art){await page.locator("#sec-Tokens").evaluate(el=>el.scrollIntoView({block:"center"}));await snap("tokens");}
  }
  if(compare)return;
  assert.equal(metrics.field,"rgb(28, 30, 33)");
  for(const role of ["Commander","Planeswalker","Creature","Artifact","Enchantment","Instant","Sorcery","Land"]){
    const section=metrics.result.find(x=>x.type==="sec-"+role); assert(section,role);
    assert.equal(section.color,metrics.field,role);
    assert.equal(section.paint,"none",role);assert.equal(section.edge,"1px",role);assert.equal(section.filter,"none",role);assert.equal(section.cols,3,role);
    assert(section.x>=8&&section.x<=10&&section.y>=10&&section.y<=12,role);
    assert(Math.abs(section.width-metrics.result[0].width)<1,role);
    assert(Math.abs(section.width/section.height-488/680)<.02,role);
  }
  assert.equal(metrics.overflow,0);
  assert(metrics.title.bottom<=metrics.title.top+110);
  assert(/^Remove 6 cards to analyze this deck\./.test(metrics.warning));
  assert(!metrics.warning.includes("106"));
  assert(metrics.warningHeight<80);
  const more=dl.locator(".decklist-issue-more summary");
  await more.focus();await page.keyboard.press("Enter");
  assert.match(await more.locator("..").innerText(),/Swords to Plowshares has 2 copies/);
  assert.match(await more.locator("..").innerText(),/Ellivere.*outside|outside your commander/);
  await page.keyboard.press("Enter");
  assert.equal(await dl.locator(".newtag").count(),1);
  assert.equal(await dl.locator(".newtag").evaluate(node=>getComputedStyle(node).height),"16px");
  if(art){
    assert(Math.abs(metrics.tokenWidth-metrics.result[0].width)<1,JSON.stringify(metrics));
    assert.equal(metrics.tokEdge,"1px");
    await tokenCard.locator("img").evaluate(img=>img.decode());
    for(const row of authenticTokens){
      const img=page.getByRole("button",{name:"Enlarge "+tokenName(row)+" token",exact:true}).locator("img");
      const verified=await img.evaluate(node=>({url:node.currentSrc,size:node.naturalWidth,
        width:node.getBoundingClientRect().width,ratio:node.getBoundingClientRect().width/node.getBoundingClientRect().height}));
      assert.match(verified.url,new RegExp(row.id));
      assert(verified.size>=488,JSON.stringify(verified));
      assert(Math.abs(verified.width-metrics.result[0].width)<1);
      assert(Math.abs(verified.ratio-488/680)<.02);
    }
    await dl.evaluate(el=>{el.scrollTop=el.scrollHeight});
    const bottom=await dl.evaluate(el=>{
      const token=el.querySelector("#sec-Tokens"),dock=document.querySelector("#dock .cap-in");
      return {last:token.getBoundingClientRect().bottom,dock:dock.getBoundingClientRect().top};
    });
    assert(bottom.last<=bottom.dock+1,"Last token row stays available above the floating dock: "+JSON.stringify(bottom));

  }
  await dl.locator("#deck-search-mode").selectOption("find");
  const find=dl.getByRole("searchbox",{name:"Find in Deck"});
  const soul=dl.locator("#g-soul-warden img");
  async function tile(node){
    return node.evaluate(async img=>{
      img.scrollIntoView({block:"center"});
      await img.decode();
      return {src:img.currentSrc,width:img.getBoundingClientRect().width,height:img.getBoundingClientRect().height,
        field:getComputedStyle(img.closest(".decklist-browse")).backgroundColor};
    });
  }
  function sameTile(actual,expected,message){
    assert.equal(actual.src,expected.src,message);
    assert.equal(actual.field,expected.field,message);
    // Same tracks may receive a different fraction of a CSS pixel when a
    // card moves from the second column into the first after searching.
    assert(Math.abs(actual.width-expected.width)<.05&&Math.abs(actual.height-expected.height)<.05,message);
  }
  const soulOriginal=await tile(soul);
  assert.equal(await dl.locator("#sec-Creature .gc").count(),3);
  await find.fill("Soul Warden");
  assert.equal(await dl.locator("#decklist-results .gc").count(),1);
  sameTile(await tile(soul),soulOriginal,"Search uses the same exact art and cell geometry");
  await page.keyboard.press("Escape");
  await soul.waitFor();
  assert.equal(await dl.locator("#sec-Creature .gc").count(),3);
  await dl.locator("#g-soul-warden .open").tap();
  const dis=page.getByRole("dialog",{name:"Card viewer"});
  await dis.getByRole("heading",{name:"Soul Warden",exact:true}).waitFor();
  const survivor=dl.locator("#g-esper-sentinel img");
  const beforeRemoval=await survivor.evaluate(el=>el.getBoundingClientRect().top);
  await page.locator(".viewer [data-a=card-quick-open]").click();
  await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).tap();
  await dis.waitFor({state:"detached"});
  assert.equal(await dl.locator("#subtotal").innerText(),"105");
  assert.equal(await dl.locator("#vfix").innerText(),"Remove 5 cards to analyze this deck.");
  const afterRemoval=await survivor.evaluate(el=>el.getBoundingClientRect().top);
  assert(Math.abs(beforeRemoval-afterRemoval)<2,
    "Updated count keeps a surviving card at the same Decklist anchor: "+beforeRemoval+" → "+afterRemoval);
  await page.locator("#ubundo").tap();
  assert.equal(await dl.locator("#subtotal").innerText(),"106");
  assert.equal(await dl.locator("#vfix").innerText(),"Remove 6 cards to analyze this deck.");
  assert.equal(await dl.locator(".decklist-issue-more summary").innerText(),"Other issues (2)");
  sameTile(await tile(soul),soulOriginal,"Undo restores the exact tile");
  const jump=dl.getByRole("button",{name:/^Artifact/}).first();await jump.evaluate(el=>el.click());
  if(art){
    await fixture.evaluate(img=>img.decode());
    const source=await fixture.evaluate(img=>[img.currentSrc,img.naturalWidth]);
    assert.match(source[0],new RegExp(exact.id));assert(source[1]>=488);
  }
  const trigger=page.locator("#g-sol-ring .open");
  await trigger.evaluate(el=>el.scrollIntoView({block:"center"}));
  const anchor=await dl.evaluate(el=>el.scrollTop);
  await trigger.tap();
  const viewer=page.getByRole("dialog",{name:"Card viewer"});
  await viewer.getByRole("heading",{name:"Sol Ring",exact:true}).waitFor();
  const details=viewer.locator(".v-info");
  assert.equal(await details.evaluate(el=>getComputedStyle(el).filter),"none");
  const glass=await details.evaluate(el=>getComputedStyle(el,"::before").backdropFilter||getComputedStyle(el,"::before").webkitBackdropFilter);
  assert(glass?.includes("blur"),glass);
  if(art){
    const image=viewer.locator(".slot:not(.side) .hi.on");
    await image.evaluate(img=>img.decode());
    await viewer.locator(".slot:not(.side) .slide").tap();
    const full=page.locator(".lb .lb-img");
    await full.waitFor();
    await full.evaluate(img=>img.decode());
    const source=await full.evaluate(img=>[img.currentSrc,img.naturalWidth,getComputedStyle(img).filter]);
    assert.match(source[0],new RegExp(exact.id));assert(source[1]>=672);assert.equal(source[2],"none");
    await page.getByRole("button",{name:"Close enlarged card"}).evaluate(el=>el.click());
    await full.waitFor({state:"detached"});
  }
  await page.keyboard.press("Escape");
  await viewer.waitFor({state:"detached"});
  assert(Math.abs(anchor-await dl.evaluate(el=>el.scrollTop))<2,"Decklist scroll restoration");
  const opt=dl.getByRole("button",{name:"Decklist options"});await opt.evaluate(el=>el.click());
  const options=page.getByRole("dialog",{name:"Decklist options"});await options.getByRole("button",{name:"List",exact:true}).tap();
  await page.waitForFunction(()=>document.querySelector("#listmain").dataset.decklistLayout==="list");
  assert.equal(await trigger.locator("img").evaluate(el=>el.getBoundingClientRect().width),48);
  await dl.getByRole("button",{name:"Decklist options",exact:true}).evaluate(el=>el.click());
    await page.getByRole("button",{name:"Advanced Search",exact:true}).evaluate(el=>el.click());
  const adder=page.locator(".adder");await adder.waitFor();
  assert.equal(await adder.locator(".ad-res").evaluate(el=>getComputedStyle(el).backgroundColor),metrics.field);
  const input=adder.getByRole("searchbox").first();
  await input.focus();await input.fill("Sol Ring");
  await adder.getByRole("button",{name:"Inspect Sol Ring"}).waitFor();
  assert.equal(await adder.locator(".ad-inspect img").first().evaluate(el=>getComputedStyle(el).outlineWidth),"1px");
  assert.equal(await input.evaluate(el=>getComputedStyle(el.closest(".ad-s")).filter),"none");
  await adder.locator(".ad-back").evaluate(el=>el.click());
  await adder.waitFor({state:"detached"});
  const state=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.graphite);
  assert.deepEqual(state.cards,entries);
  assert.equal(state.pr["sol-ring"].id,exact.id);
  assert.equal(state.pr["sol-ring"].finish,"foil");
  await page.goto(host.base+"#/list/graphite100",{waitUntil:"domcontentloaded"});
  assert.equal(await dl.locator("#subtotal").innerText(),"100");
  const dup=dl.locator("#vfix").getByRole("button",{name:/Swords to Plowshares has 2 copies/});
  await dup.waitFor();
  await dup.evaluate(el=>el.click());
  await page.getByRole("dialog",{name:"Card viewer"}).getByRole("heading",{name:"Swords to Plowshares",exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await page.goto(host.base+"#/analysis/graphite100",{waitUntil:"domcontentloaded"});
  const blocked=page.locator(".analysis-screen");
  await blocked.getByText(/Swords to Plowshares has 2 copies/).waitFor();
  assert.equal(await blocked.getByRole("button",{name:"Analyze deck",exact:true}).count(),0,"Exactly 100 cards does not override unresolved validation");
  const correct=blocked.getByRole("link",{name:"Edit Decklist",exact:true});
  assert.equal(await correct.getAttribute("href"),"#/list/graphite100");
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+" "+width+" Decklist graphite categories, token geometry, warnings, list, Add Cards, exact viewer and unchanged deck PASS");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
