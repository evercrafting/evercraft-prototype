const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", baseline=process.env.EC_MATCHED_BASELINE;
const original=require("../feed5.json");
const marvel=original.previews.filter(row=>row.set?.code==="mdd");
const magik=marvel.find(row=>/^Magik,/.test(row.card.n));
const released=[magik,...marvel.filter(r=>r!==magik)].slice(0,6).map((r,i)=>({...r,released:"2026-12-"+String(i===2?3:14).padStart(2,"0"),
 card:{...r.card,legal:"legal",lang:i===0?"ja":"en",cn:i===2?"10000316789":r.card.cn}}));
const keys=released.map(r=>r.card.s);
function makeQuote(r){
     const c=r.card;
     return {object:"card",id:c.sid,oracle_id:c.oid,name:c.n,type_line:c.tl,oracle_text:c.ot,cmc:c.mv,lang:c.lang,games:["paper"],finishes:["nonfoil"],
       set:r.set.code,set_name:r.set.name,collector_number:c.cn,released_at:r.released,legalities:{commander:"legal"},prices:{usd:"12.34"},
       image_uris:{normal:"https://cards.scryfall.io/normal/front/6/0/"+c.sid+".jpg"},scryfall_uri:c.uri};
}

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform(name,body){
  if(name==="/feed5.json")return JSON.stringify({...original,previews:[...released,...original.previews.filter(r=>!keys.includes(r.card.s))]});
  if(baseline&&name==="/styles.css")return require("node:fs").readFileSync(baseline+"/styles.css");
  if(name==="/app.js")return (baseline?require("node:fs").readFileSync(baseline+"/app.js"):body).toString().replace("function De(card,decks=discoveryDecks(),{homeReveal=false}={}){","function De(card,decks=discoveryDecks(),{homeReveal=false}={}){"+`
   if(card?.status==="released"){
     const fixtureIndex=${JSON.stringify(keys)}.indexOf(card.s);
     if(fixtureIndex<0||fixtureIndex===5)return [];
     const deck={id:"matched-fixture",name:"Multicolor Layout QA Fixture with a Long Strategy",cmd:[],cards:{}};
     const fit={deck,why:"A synthetic board-control fit reason.",score:100-fixtureIndex,strength:"strong"};
     return fixtureIndex===0?[fit,{...fit,deck:{...deck,id:"matched-two",name:"Second layout fixture"},why:"Another synthetic fit."}]:[fit];
   }`);
  return body;
 }});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  for(const [width,text] of [[320,100],[wk?390:412,100],[320,155]]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:850},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(ctx,"Matched cards layout QA"); const origin=new URL(host.base).origin;
    await ctx.route(url=>url.origin!==origin,async route=>{
     const u=new URL(route.request().url());
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/collection"){
       const ids=JSON.parse(route.request().postData()||"{}").identifiers||[];
       return route.fulfill({json:{object:"list",data:released.filter(r=>ids.some(x=>x.id===r.card.sid)).map(makeQuote),
         not_found:ids.filter(x=>!released.some(r=>x.id===r.card.sid))}});
     }
     const r=released.find(r=>u.pathname.includes(r.card.sid)||(u.hostname==="api.scryfall.com"&&u.pathname.includes("/"+r.card.cn))||u.searchParams.get("q")?.includes(r.card.oid));
     if(!r)return route.abort();
     if(route.request().resourceType()==="image")return route.fulfill({path:"img/upcoming/"+r.card.sid+".webp",contentType:"image/webp"}).catch(()=>route.abort());
     if(u.hostname!=="api.scryfall.com")return route.abort();
     const row=makeQuote(r);
     return route.fulfill({json:u.pathname.endsWith("/search")?{object:"list",data:[row],has_more:false}:row});
    });
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(12000);
    await p.clock.setFixedTime(new Date("2026-12-15T14:00:00Z"));
    await p.goto(host.base+"#/new",{waitUntil:"domcontentloaded"});
    const from=p.locator(".magic-fit-releases").getByRole("link",{name:/See all releases that fit your decks/});
    await from.tap();
    await p.waitForURL(/#\/new\/releases$/);
    const group=p.locator(".magic-fit-releases");
    await group.getByRole("heading",{name:"New Cards for Your Decks"}).waitFor();
    if(text!==100)await p.addStyleTag({content:'.magic-fit-releases .directory-card-name{font-size:'+text*.11+'px}.magic-fit-releases :is(.directory-print-id,.card-fit-line,.directory-price){font-size:'+text*.108+'px}'});
    const rows=group.locator(".directory-grid>li");
    assert.equal(await rows.count(),5,"nonmatching sixth candidate stays out of discovery");
    await rows.first().locator(".directory-price",{hasText:"$12.34"}).waitFor();
    const geo=await rows.evaluateAll(items=>items.map(el=>{
     const rect=sel=>{const node=el.querySelector(sel);if(!node)return null;const b=node.getBoundingClientRect();return{top:b.top,bottom:b.bottom,x:b.x,width:b.width,height:b.height}};
     return{tile:rect(".directory-card"),art:rect(".directory-card-art"),name:rect(".directory-card-name"),print:rect(".directory-print-id"),
      fit:rect(".card-fit-line"),price:rect(".directory-price"),extra:!!el.querySelector(".card-fit-count")};
    }));
    const [a,b,c,d,e]=geo,spread=k=>Math.max(a[k].top,b[k].top,c[k].top)-Math.min(a[k].top,b[k].top,c[k].top);
    assert(geo.every(r=>r.art.width>=84&&Math.abs(r.art.width-r.tile.width)<1));
    assert(spread("art")<1&&spread("name")<1);
    assert(Math.abs(d.art.top-e.art.top)<1&&Math.abs(d.art.x-a.art.x)<1);
    assert(a.extra&&!b.extra&&!c.extra);
    const fit=spread("fit"),price=spread("price"),gap=d.art.top-Math.max(a.price.bottom,b.price.bottom,c.price.bottom);
    console.log(wk?"WebKit":"Chromium",width,text+"%","fit",fit.toFixed(2),"price",price.toFixed(2),"row gap",gap.toFixed(2));
    if(process.env.EC_MATCHED_SHOTS)await group.screenshot({path:process.env.EC_MATCHED_SHOTS+"/"+(baseline?"before":"after")+"-"+(wk?"wk":"cr")+"-"+width+"-"+text+".png"});
    if(baseline){assert(fit>2||price>2,"regression harness should reproduce different caption/price starts");continue;}
    assert(fit<1&&price<1&&gap>=4&&gap<14,"align same visual row without extra insets");
    assert.equal(await group.locator(".release-reminder").count(),0);
    await rows.first().locator(".directory-card").tap();
    const viewer=p.locator(".cdsheet");await viewer.waitFor();
    assert.match(await viewer.innerText(),/Magik, Illyana Rasputin/);
    assert.match(await viewer.innerText(),/Darkchild, Demon Uncaged/);
    await viewer.locator("#cdprice",{hasText:"$12.34"}).waitFor();
    assert.match(await viewer.locator("#cdset").textContent(),/^MDD #242(?:$| · )/);
    assert.match(await viewer.innerText(),/Multicolor Layout QA Fixture/);
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
