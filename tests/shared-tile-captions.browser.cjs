const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", baseline=process.env.EC_TILES_BASELINE;
const original=require("../feed5.json");
const marvel=original.previews.filter(row=>row.set?.code==="mdd");
const long=marvel.find(row=>/^Magik,/.test(row.card.n));
const seed=[long,...marvel.filter(r=>r!==long)].slice(0,5).map((r,i)=>({
 ...r,pv:{...r.pv,previewed_at:"2026-12-"+String(14-i).padStart(2,"0")},
 card:{...r.card,...(i===0?{cn:"242",lang:"ja"}:i===1?{cn:"",lang:"en"}:i===2?{cn:"10000316789",lang:"ja"}:{cn:"12",lang:"en"})}
}));
const otherCode=original.previews.find(r=>r.set?.code&&r.set.code!=="mdd"&&r.set.parent_set_code!=="mdd")?.set.code;
const other=original.previews.filter(r=>r.set?.code===otherCode).slice(0,3);
const matches=[seed[0].card.s,seed[1].card.s,seed[4]?.card.s];
let noFitsOnly=false;
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform(name,body){
  if(name==="/feed5.json")return JSON.stringify({...original,previews:noFitsOnly?other:seed});
  // Fixture overrides only the recommendation result, not tile, artwork, routes or viewer code.
  if(baseline&&name==="/styles.css")return require("node:fs").readFileSync(baseline+"/styles.css");
  if(name==="/app.js")return (baseline?require("node:fs").readFileSync(baseline+"/app.js"):body).toString().replace("function De(card,decks=discoveryDecks(),{homeReveal=false}={}){","function De(card,decks=discoveryDecks(),{homeReveal=false}={}){"+`
   if(${JSON.stringify(matches)}.includes(card?.s)){
     const deck={id:"tile-fixture",name:"Ghoulcaller Gisa - Layout QA Fixture",cmd:[],cards:{}};
     const first={deck,why:"A disposable verifiable fit reason for layout QA."};
     return card.s===${JSON.stringify(matches[0])}?[first,{deck:{...deck,id:"tile-two",name:"Second fixture deck"},why:"Second fit."}]:[first];
   }`);

  return body;
 }});
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,text] of [[320,100],[wk?390:412,100],[320,155]]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:850},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(ctx,"Tile alignment QA");
    await ctx.route(url=>url.origin!==new URL(host.base).origin,async route=>{
     const target=seed.find(r=>route.request().url().includes(r.card.sid));
     if(target&&route.request().resourceType()==="image")return route.fulfill({path:"img/upcoming/"+target.card.sid+".webp",contentType:"image/webp"}).catch(()=>route.abort());
     return route.abort();
    });
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(12000);
    await p.clock.setFixedTime(new Date("2026-12-15T14:00:00Z"));
    await p.goto(host.base+"#/new/previews?all=1");
    const group=p.locator(".magic-preview-results.directory-grid").first();
    await group.waitFor();
    if(text!==100)await p.addStyleTag({content:'.magic-preview-results .directory-card-name{font-size:'+text*.11+'px}.magic-preview-results :is(.directory-print-id,.card-fit-line){font-size:'+text*.105+'px}'});
    const rows=group.locator(":scope>li");
    assert.equal(await rows.count(),5);
    const geometry=await rows.evaluateAll(items=>items.map(el=>{
     const rect=sel=>{let node=el.querySelector(sel);if(!node)return null;let b=node.getBoundingClientRect();return{top:b.top,bottom:b.bottom,x:b.x,width:b.width,height:b.height}};
     return{tile:rect(".directory-card"),art:rect(".directory-card-art"),title:rect(".directory-card-name"),printing:rect(".directory-print-id"),fit:rect(".card-fit-line"),fitCopy:el.querySelector(".card-fit-line")?.textContent};
    }));
    const [a,b,c,d,e]=geometry;
    assert(geometry.every(r=>r.art.width>=85&&Math.abs(r.art.width-r.tile.width)<1),JSON.stringify(geometry));
    assert(Math.abs(a.art.top-b.art.top)<1&&Math.abs(b.art.top-c.art.top)<1);
    assert(Math.abs(a.title.top-b.title.top)<1&&Math.abs(b.title.top-c.title.top)<1);
    assert(a.fit&&b.fit&&!c.fit&&a.fitCopy.includes("+1 more"));
    assert(Math.abs(d.art.top-e.art.top)<1&&Math.abs(d.art.x-a.art.x)<1);
    const delta=Math.abs(a.fit.top-b.fit.top);
    console.log(wk?"WebKit":"Chromium",width,text+"%","mixed-fit baseline delta",delta.toFixed(2),"visible-to-next-row",+(d.art.top-Math.max(a.fit.bottom,b.fit.bottom,c.printing.bottom)).toFixed(2));
    if(process.env.EC_TILE_SHOTS)await group.screenshot({path:process.env.EC_TILE_SHOTS+"/"+(baseline?"before":"after")+"-"+(wk?"wk":"cr")+"-"+width+"-"+text+".png"});
    if(baseline){assert(delta>2,"baseline must expose caption mismatch");continue;}
    assert(delta<1,"fit text starts at the same baseline whether print metadata is present");
    assert(d.art.top-Math.max(a.fit.bottom,b.fit.bottom,c.printing.bottom)<13,"no artificial gap after visible metadata");
    assert.equal(await group.locator(".release-reminder").count(),0);
    await rows.first().locator(".directory-card").tap();
    const viewer=p.locator(".cdsheet");await viewer.waitFor();
    assert.match(await viewer.innerText(),/Magik, Illyana Rasputin/);
    assert.match(await viewer.innerText(),/Darkchild, Demon Uncaged/);
    await viewer.getByRole("button",{name:"Close card detail"}).tap();
    noFitsOnly=true;
    await p.goto(host.base+"?tile-no-fits=1#/new/revealed");
    const noFitGroup=p.locator(".magic-preview-results.directory-grid").first();
    await noFitGroup.waitFor();
    assert.equal(await noFitGroup.locator(".card-fit-line").count(),0);
    const clearance=await noFitGroup.locator(".directory-card").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().bottom-Math.max(...[...n.children].map(x=>x.getBoundingClientRect().bottom))));
    assert(clearance.length>0&&clearance.every(x=>x<1),"no-fit gallery does not reserve a blank caption band");
    noFitsOnly=false;
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
