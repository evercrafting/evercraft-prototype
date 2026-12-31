const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const prototype=require("../fixtures/viewer-printings.json")[0];
const uuid=(p,n)=>p+"-1111-4111-8111-"+String(n).padStart(12,"0");
const scan=(id)=>Object.fromEntries(["small","normal","large","png","art_crop"].map(t=>[t,"https://cards.scryfall.io/"+t+"/front/"+id[0]+"/"+id[1]+"/"+id+(t==="png"?".png":".jpg")]));
const mkCard=(n,opts={})=>{
  const id=uuid("eeeeeeee",n);
  return {
    ...prototype,object:"card",id,
    oracle_id:uuid("ffffffff",opts.oracle||n),
    illustration_id:"illustration_id" in opts?opts.illustration_id:uuid("dddddddd",opts.art||n),
    image_status:"image_status" in opts?opts.image_status:"highres_scan",
    name:opts.name||"Card "+n,set:opts.set||"fic",set_name:opts.set_name||"Final Fantasy Commander",
    collector_number:String(opts.cn||n),lang:opts.lang||"en",released_at:"2025-06-13",
    digital:false,finishes:["nonfoil"],games:["paper"],
    prices:{usd:opts.usd||"5.00",usd_foil:null,usd_etched:null,eur:null},
    image_uris:scan(id)
  };
};

const page1Cards=[
  mkCard(1,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"33",lang:"en",usd:"12.00"}),
  mkCard(2,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"33",lang:"ja",usd:"11.00"}),
  mkCard(3,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"140",lang:"en",usd:"14.00"}),
  mkCard(4,{oracle:1,art:1,name:"Alphinaud Leveilleur",cn:"140",lang:"fr",usd:"13.00"}),
  mkCard(5,{oracle:2,art:2,name:"Altered Ego",cn:"317",lang:"en",usd:"3.00"}),
  mkCard(6,{oracle:2,art:2,name:"Altered Ego",cn:"317",lang:"de",usd:"2.50"}),
  mkCard(7,{oracle:3,art:3,name:"Angel of the Ruins",cn:"229",lang:"en",usd:"1.50"}),
  mkCard(8,{oracle:3,art:3,name:"Angel of the Ruins",cn:"229",lang:"es",usd:"1.20"}),
  mkCard(9,{oracle:4,art:99,name:"Exclusive JP Art",cn:"900",lang:"ja",usd:"25.00"}),
  mkCard(10,{oracle:5,illustration_id:null,name:"Unresolved FR Card",cn:"901",lang:"fr",usd:"4.00"}),
  mkCard(11,{oracle:6,art:6,name:"Later Page English",cn:"414",lang:"ph",usd:"20.00"}),
  ...Array.from({length:18},(_,i)=>mkCard(20+i,{oracle:20+i,art:20+i,name:"FIC Filler "+String(i+1).padStart(2,"0"),cn:String(20+i),lang:"en",usd:"1.00"}))
];
const page2Cards=[
  mkCard(60,{oracle:6,art:6,name:"Later Page English",cn:"10",lang:"en",usd:"22.00"}),
  mkCard(61,{oracle:61,art:61,name:"Page Two English",cn:"61",lang:"en",usd:"2.00"})
];
const savedJaCard=mkCard(90,{oracle:90,art:90,name:"Sol Ring",set:"fic",cn:"333",lang:"ja",usd:"8.00"});
const savedEnCard=mkCard(91,{oracle:90,art:90,name:"Sol Ring",set:"fic",cn:"1",lang:"en",usd:"2.00"});
const allCards=[...page1Cards,...page2Cards,savedJaCard,savedEnCard];
const sets=[{object:"set",id:"set-fic",code:"fic",name:"Final Fantasy Commander",card_count:26,released_at:"2025-06-13",set_type:"commander",icon_svg_uri:"https://svgs.scryfall.io/sets/fic.svg"}];

(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"English First QA",{
      prefs:{cxView:"sets",cxFits:false},
      decks:{
        "deck-ja":{
          id:"deck-ja",name:"Saved Foreign Print Deck",fmt:"commander",cmd:[],
          cards:{"sol-ring":1},
          pr:{"sol-ring":{id:savedJaCard.id,set:"FIC",cn:"333",lang:"ja",fin:"nonfoil",usd:8,img:savedJaCard.image_uris.normal,large:savedJaCard.image_uris.large,art:savedJaCard.image_uris.art_crop}},
          updatedAt:Date.now()
        }
      }
    });
    const queries=[];
    const headers={"access-control-allow-origin":"*"};
    await ctx.route(url=>url.origin!==new URL(host.base).origin,async r=>{
      const u=new URL(r.request().url());
      if(u.hostname==="svgs.scryfall.io")return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>',headers});
      if(u.hostname==="cards.scryfall.io")return r.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp",headers});
      if(u.hostname!=="api.scryfall.com")return r.abort();
      if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:{...headers,"access-control-allow-methods":"POST,GET","access-control-allow-headers":"*"}});
      if(u.pathname==="/sets")return r.fulfill({json:{object:"list",data:sets,has_more:false},headers});
      if(u.pathname==="/cards/search"&&u.searchParams.get("q")?.startsWith("set:fic")){
        const params=Object.fromEntries(u.searchParams);queries.push(params);
        const pg=Number(params.page||1);
        const data=pg===1?page1Cards:page2Cards;
        return r.fulfill({json:{object:"list",data,total_cards:page1Cards.length+page2Cards.length,has_more:pg===1},headers});
      }
      if(u.pathname==="/cards/search"&&u.searchParams.get("q")?.includes("oracleid:"+savedJaCard.oracle_id)){
        return r.fulfill({json:{object:"list",data:[savedEnCard,savedJaCard],total_cards:2,has_more:false},headers});
      }
      const exact=allCards.find(c=>u.pathname==="/cards/"+c.id);
      if(exact)return r.fulfill({json:exact,headers});
      if(u.pathname==="/cards/collection"){
        const ids=r.request().postDataJSON()?.identifiers||[];
        return r.fulfill({json:{object:"list",data:allCards.filter(c=>ids.some(x=>x.id===c.id||x.name===c.name)),not_found:[]},headers});
      }
      return r.fulfill({status:404,json:{object:"error",status:404},headers});
    });
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(18000);

    await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
    const setList=page.locator(".directory-set-index");await setList.waitFor();
    await setList.getByRole("button",{name:/^Final Fantasy Commander \(FIC\)/}).tap();
    const gallery=page.locator("[data-set-prints=fic]");await gallery.waitFor();

    assert(queries.length>=1&&queries.every(q=>q.include_multilingual===undefined),"must not request include_multilingual");

    const p1Ids=await gallery.locator(".directory-card").evaluateAll(nodes=>nodes.map(n=>n.dataset.directoryExact));
    assert(p1Ids.includes(page1Cards[0].id),"Alphinaud #33 en kept");
    assert(p1Ids.includes(page1Cards[2].id),"Alphinaud #140 en kept");
    assert(!p1Ids.includes(page1Cards[1].id),"Alphinaud #33 ja suppressed");
    assert(!p1Ids.includes(page1Cards[3].id),"Alphinaud #140 fr suppressed");
    assert(p1Ids.includes(page1Cards[4].id),"Altered Ego #317 en kept");
    assert(!p1Ids.includes(page1Cards[5].id),"Altered Ego #317 de suppressed");
    assert(p1Ids.includes(page1Cards[6].id),"Angel of the Ruins #229 en kept");
    assert(!p1Ids.includes(page1Cards[7].id),"Angel of the Ruins #229 es suppressed");
    assert(p1Ids.includes(page1Cards[8].id),"Exclusive JP art kept");
    assert(p1Ids.includes(page1Cards[9].id),"Unresolved missing illustration_id kept");
    assert(p1Ids.includes(page1Cards[10].id),"Page-1 ph card present before page-2 English loads");

    await page.locator(".directory-page").evaluate(e=>{e.scrollTop=e.scrollHeight});
    await page.waitForFunction(expected=>[...document.querySelectorAll("[data-set-prints=fic] .directory-card")].some(n=>n.dataset.directoryExact===expected),page2Cards[0].id);
    const p2Ids=await gallery.locator(".directory-card").evaluateAll(nodes=>nodes.map(n=>n.dataset.directoryExact));
    assert(p2Ids.includes(page2Cards[0].id),"Page-2 English card present");
    assert(!p2Ids.includes(page1Cards[10].id),"Page-1 ph duplicate superseded by page-2 English");
    assert(p2Ids.includes(page2Cards[1].id),"Page-2 other English card present");
    const countText=await page.locator(".directory-set-detail-title small").innerText();
    assert.match(countText,/FIC · 26 printings/);

    await page.goto(host.base+"#/deck/deck-ja/cards",{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(600);
    const deckPr=await page.evaluate(()=>{
      for(const k of Object.keys(localStorage)){
        const v=localStorage.getItem(k)||"";
        if(v.includes("Saved Foreign Print Deck"))return v;
      }
      return "";
    });
    assert(deckPr.includes(savedJaCard.id),"Saved exact Japanese printing UUID must remain untouched in deck storage");
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log("PASS",wk?"webkit":"chromium","english-first browse: FIC dedupe, exclusive JP, unresolved FR, page-2 superseding, count, saved foreign deck preserved");
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
