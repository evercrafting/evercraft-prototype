// Card Viewer (Card Directory detail sheet) layout alignment.
// Every card opens with its real type/mana line (or no line at all, never a blank gap),
// the cart control, price, provenance note and finish/set line share one clean left grid,
// "Choose deck for printing" never renders, foil printings show the inline foil sparkle
// beside "Foil", and every PRINTINGS thumbnail is top-aligned with identical geometry.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
// Playwright WebKit on Linux cannot open TLS connections itself; forward HTTPS through Node so
// WebKit renders the same live Card Directory data as Chromium.
async function relayHttps(context){
  await context.route(url=>url.protocol==="https:",async route=>{
    const request=route.request();
    try{
      const headers={...request.headers()};delete headers.host;delete headers["accept-encoding"];
      const response=await fetch(request.url(),{method:request.method(),headers,body:request.postDataBuffer()||undefined});
      const body=Buffer.from(await response.arrayBuffer());
      const out={};response.headers.forEach((value,key)=>{if(!["content-encoding","content-length","transfer-encoding"].includes(key))out[key]=value;});
      await route.fulfill({status:response.status,headers:out,body});
    }catch{await route.abort();}
  });
}
const viewports=process.env.EVERCRAFT_QA_VIEWPORT?process.env.EVERCRAFT_QA_VIEWPORT.split(","):["390x844","320x568","1440x900"];

async function openDirectory(page,base){
  await page.goto(base+"#/cards",{waitUntil:"load"});
  await page.reload({waitUntil:"load"});
  const tab=page.getByRole("tab",{name:"New Printings",exact:true});
  await tab.waitFor({timeout:30000});
  await tab.click();
  await page.locator(".directory-card").first().waitFor({timeout:30000});
  await page.waitForTimeout(1500);
}
async function openCard(page,name){
  let card=page.locator(".directory-card").filter({hasText:name}).first();
  if(!(await card.count())){
    await page.locator("#cq").fill(name);
    card=page.locator(".directory-card").filter({hasText:name}).first();
  }
  await card.waitFor({timeout:30000});
  await card.click();
  const sheet=page.locator(".directory-card-detail");
  await sheet.locator(".cd-meta").waitFor({timeout:15000});
  await sheet.locator("#cdstrip [data-cdp]").first().waitFor({timeout:30000});
  await page.waitForTimeout(4500);
  // Prices arrive asynchronously; wait until the price text settles.
  for(let i=0;i<20;i++){
    const text=(await sheet.locator("#cdprice").textContent().catch(()=>""))||"";
    if(text.trim()&&!/Checking/.test(text))break;
    await page.waitForTimeout(1000);
  }
  await page.waitForTimeout(800);
  return sheet;
}
const geometry=sheet=>sheet.evaluate(root=>{
  const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};};
  const textRect=node=>{if(!node)return null;const range=document.createRange();range.selectNodeContents(node);const r=range.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};};
  const panel=root.querySelector(".cd-meta");
  const price=root.querySelector("#cdprice");
  const cart=root.querySelector("#cdtcg");
  const cartVisible=!!cart&&!cart.hidden&&cart.getBoundingClientRect().width>0;
  const tl=panel.querySelector(":scope > .tl2");
  const fin=root.querySelector("#cdfin");
  const fx=root.querySelector(".prc-r [data-directory-fx-detail]");
  return {
    name:R(panel.querySelector(".card-detail-name-row")),
    title:R(panel.querySelector(".card-panel-name")),
    tl:tl?{...R(tl),text:tl.textContent.trim(),markup:tl.innerHTML}:null,
    legal:R(panel.querySelector(".cd-legal-group")),
    cart:cartVisible?R(cart):null,
    price:R(price),priceText:price?.textContent.trim(),
    amount:textRect(price?.firstChild),
    status:price?.querySelector(".card-panel-price-status")?textRect(price.querySelector(".card-panel-price-status")):null,
    fx:fx&&fx.getBoundingClientRect().height>0?{...R(fx),align:getComputedStyle(fx).textAlign,text:textRect(fx)}:null,
    fin:fin?{...R(fin),align:getComputedStyle(fin).textAlign,text:fin.textContent.trim()}:null,
    finishSpan:textRect(root.querySelector("#cdfinish")),
    sparkle:!!root.querySelector("#cdfin .card-panel-finish-sparkle svg"),
    chooseDeck:/Choose deck for printing|View printing in deck/.test(root.textContent)||!!root.querySelector('[data-a="printing-decks"],.directory-printing-target'),
    strip:[...root.querySelectorAll("#cdstrip button img")].map(img=>({...R(img),alt:img.alt,radius:getComputedStyle(img).borderRadius,overflow:getComputedStyle(img).overflow})),
    stripAlign:getComputedStyle(root.querySelector("#cdstrip")).alignItems,
    overflow:document.documentElement.scrollWidth>window.innerWidth+1||root.scrollWidth>root.clientWidth+1,
  };
});
const near=(a,b,tol=1)=>Math.abs(a-b)<=tol;

async function checkCard(page,base,name,label,expect={}){
  await openDirectory(page,base);
  const sheet=await openCard(page,name);
  const g=await geometry(sheet);
  const where=label+" "+name;
  // Type/mana line: real content, directly between the title row and legality.
  assert.ok(g.tl,"type/mana line missing for "+where);
  assert.ok(g.tl.text.length>0,"type/mana line is blank for "+where);
  assert.ok(g.tl.t>=g.name.b-1,"type line overlaps the title row for "+where);
  assert.ok(g.legal.t-g.tl.b<=8,"gap between type line and legality for "+where+": "+(g.legal.t-g.tl.b));
  assert.ok(g.tl.t-g.name.b<=8,"gap between title row and type line for "+where);
  if(expect.type)assert.match(g.tl.text,expect.type,where);
  if(expect.mana)assert.match(g.tl.markup,/class="mana"/,"mana cost missing for "+where);
  // Price block.
  assert.equal(g.chooseDeck,false,"Choose deck for printing / View printing in deck rendered for "+where);
  const anchor=g.cart?g.cart.l+g.cart.w+6:g.fin.l;
  if(g.cart){
    assert.ok(g.price.l>=g.cart.r-0.5&&g.price.l-g.cart.r<=12,"price must sit directly right of the cart for "+where+": "+(g.price.l-g.cart.r));
    const cartMid=g.cart.t+g.cart.h/2, amountMid=g.amount.t+(g.amount.b-g.amount.t)/2;
    // With a provenance line under the price the cart centers on the price block; it must still overlap the amount line.
    assert.ok(Math.abs(cartMid-amountMid)<=10,"cart and price not vertically aligned for "+where+": "+(cartMid-amountMid));
    assert.ok(g.cart.t<=amountMid&&g.cart.b>=amountMid,"cart must sit beside the price amount for "+where);
  }else{
    assert.ok(near(g.price.l,g.fin.l,1),"price without cart must align with the finish line for "+where+": "+g.price.l+" vs "+g.fin.l);
  }
  assert.ok(near(g.amount.l,g.price.l,1.5),"price amount drifted horizontally inside its box for "+where+": amount "+g.amount.l+" box "+g.price.l+" ("+g.priceText+")");
  if(g.status)assert.ok(near(g.status.l,g.amount.l,1.5),"provenance note not aligned under the price for "+where+": "+g.status.l+" vs "+g.amount.l);
  if(g.fx){
    assert.ok(["start","left"].includes(g.fx.align),"FX provenance alignment "+g.fx.align+" for "+where);
    assert.ok(near(g.fx.text.l,g.price.l,1.5),"FX provenance not aligned with the price for "+where+": "+g.fx.text.l+" vs "+g.price.l);
  }
  assert.ok(["start","left"].includes(g.fin.align),"finish line alignment "+g.fin.align+" for "+where);
  assert.ok(near(g.finishSpan.l,g.fin.l,1),"finish text not flush left for "+where+": "+g.finishSpan.l+" vs "+g.fin.l);
  if(g.cart)assert.ok(near(g.fin.l,g.cart.l,1),"finish line not aligned with cart for "+where);
  if(expect.status)assert.match(g.priceText,expect.status,where);
  if(expect.price)assert.match(g.priceText,expect.price,where);
  const foil=/^Foil\b/.test(g.fin.text);
  assert.equal(g.sparkle,foil,"inline foil sparkle presence must match foil finish for "+where+" ("+g.fin.text+")");
  if(foil){
    const order=await sheet.locator("#cdfinish .card-panel-finish").evaluate(el=>[...el.childNodes].map(n=>n.nodeType===1?(n.matches(".card-panel-finish-sparkle")?"sparkle":"el"):n.textContent.trim()).filter(Boolean));
    assert.deepEqual(order,["sparkle","Foil"],"sparkle must sit immediately before Foil for "+where);
  }
  // PRINTINGS strip.
  assert.ok(g.strip.length>=2,"printings strip missing for "+where);
  const tops=g.strip.map(s=>s.t),bottoms=g.strip.map(s=>s.b),widths=g.strip.map(s=>s.w),heights=g.strip.map(s=>s.h);
  const spread=a=>Math.max(...a)-Math.min(...a);
  assert.ok(spread(tops)<=1,"PRINTINGS thumbnails not top-aligned for "+where+": "+tops.map(v=>v.toFixed(1)));
  assert.ok(spread(bottoms)<=1,"PRINTINGS thumbnail bottoms differ for "+where+": "+bottoms.map(v=>v.toFixed(1)));
  assert.ok(spread(widths)<=1,"PRINTINGS thumbnail widths differ for "+where);
  assert.ok(spread(heights)<=1,"PRINTINGS thumbnail heights differ for "+where);
  for(const s of g.strip){
    assert.ok(Math.abs(s.w/s.h-146/204)<0.02,"PRINTINGS thumbnail aspect ratio for "+where+" "+s.alt);
    assert.notEqual(s.radius,"0px","PRINTINGS thumbnail corners must be rounded for "+where);
    assert.ok(["hidden","clip"].includes(s.overflow),"PRINTINGS thumbnail corners must clip for "+where);
  }
  assert.equal(g.overflow,false,"horizontal overflow for "+where);
  // Bottom links scroll fully into view with breathing room.
  const bottom=await sheet.evaluate(root=>{
    const sc=root.querySelector(".sheet-scroll");
    sc.scrollTop=sc.scrollHeight;
    const links=root.querySelector(".cd-links").getBoundingClientRect();
    return {gap:sc.getBoundingClientRect().bottom-links.bottom,visible:links.bottom<=sc.getBoundingClientRect().bottom+0.5&&links.top>=sc.getBoundingClientRect().top};
  });
  assert.ok(bottom.visible,"bottom links cannot scroll into view for "+where);
  assert.ok(bottom.gap>=8,"bottom links need padding below them for "+where+": "+bottom.gap);
  if(expect.shot)await sheet.evaluate(root=>{root.querySelector(".sheet-scroll").scrollTop=0;});
  if(expect.shot)await page.screenshot({path:expect.shot});
  console.log(label+" "+name+": "+JSON.stringify({price:g.priceText,fin:g.fin.text,type:g.tl.text,strip:g.strip.length}));
  return g;
}

(async()=>{
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const server=await serveHomeScreen(()=>process.env.EVERCRAFT_SOURCE_ROOT||process.cwd());
  try{
    for(const vp of viewports){
      const [width,height]=vp.split("x").map(Number);
      const context=await browser.newContext({...(width<1000?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
      if(engine==="webkit"&&process.env.EVERCRAFT_QA_WEBKIT_RELAY!=="0")await relayHttps(context);
      await useLocalLibrary(context,"QA",{decks:{
        fixture:{id:"fixture",name:"Fixture deck",cmd:["gandalf-the-white"],cards:{plains:10,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}},
        second:{id:"second",name:"Second deck",cmd:["ghoulcaller-gisa"],cards:{"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}
      }});
      const page=await context.newPage();
      page.setDefaultTimeout(30000);
      const label=engine+" "+vp;
      const shot=process.env.EVERCRAFT_QA_SHOTS;
      await checkCard(page,server.base,"Blue Elemental Blast",label,{type:/^Instant/,mana:true,status:/other printing, same finish/,shot:shot&&shot+"/"+label.replace(/\W+/g,"-")+"-beb.png"});
      await checkCard(page,server.base,"Red Elemental Blast",label,{status:/other printing, same finish/});
      await checkCard(page,server.base,"Bolt Bend",label,{price:/^\$13\.00$/});
      await checkCard(page,server.base,"Sol Ring",label,{type:/^Artifact/});
      const praetor=await checkCard(page,server.base,"Praetor's Grasp",label,{type:/^Sorcery/});
      const captionLines=await page.locator("#cdstrip button").evaluateAll(bs=>bs.map(b=>b.querySelectorAll("span,em").length));
      assert.ok(captionLines.includes(1)&&captionLines.includes(2),"Praetor's Grasp strip should mix 1-line and 2-line captions: "+captionLines);
      assert.ok(praetor.strip.some(s=>/New Phyrexia/.test(s.alt)),"NPH printing expected in Praetor's Grasp strip");
      await checkCard(page,server.base,"Doctor Doom",label,{type:/Legendary Creature/});
      console.log(label+": Card Viewer layout alignment PASS");
      await context.close();
    }
  }finally{
    await browser.close();
    await server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
