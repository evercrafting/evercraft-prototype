const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const root=path.resolve(__dirname,"..");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const g=require("../feed5.json").previews.find(row=>row.card.n==="Gargantos, the Endbringer");
const widths=(process.env.EVERCRAFT_QA_WIDTHS||(engine==="webkit"?"320,360,390":"320,360,390,1280")).split(",").map(Number);
(async()=>{
 const server=await serveHomeScreen(()=>root);
 const browser=await(engine==="webkit"?webkit:chromium).launch();
 try{
 for(const width of widths){
  const mobile=width<800;
  const ctx=await browser.newContext({...(mobile?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{}),...(mobile?{deviceScaleFactor:1}:{}),viewport:{width,height:mobile?568:900},serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Release viewer QA");
  await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>{
   const url=new URL(r.request().url());
   if(url.hostname==="api.scryfall.com"){
    const c=g.card;
    const mock={object:"card",id:c.sid,oracle_id:c.oid,name:c.n,type_line:c.tl,oracle_text:c.ot,mana_cost:c.mc,cmc:c.mv,color_identity:c.ci,lang:"en",games:["paper"],finishes:["nonfoil"],set:g.set.code,set_name:g.set.name,collector_number:c.cn,released_at:g.released,legalities:{commander:"not_legal"},prices:{usd:"12.34"},image_uris:{normal:"https://cards.scryfall.io/normal/front/6/0/"+c.sid+".jpg"},scryfall_uri:c.uri};
    if(url.pathname==="/cards/"+c.sid||url.pathname==="/cards/"+mock.set+"/"+mock.collector_number)return r.fulfill({json:mock});
    if(url.pathname==="/cards/search"&&url.searchParams.get("q")?.includes(c.oid))return r.fulfill({json:{object:"list",data:[mock],has_more:false}});
    if(url.pathname==="/cards/collection"&&r.request().postData()?.includes(c.sid))return r.fulfill({json:{object:"list",data:[mock],not_found:[]}});
   }
   if(url.hostname==="cards.scryfall.io"&&url.pathname.includes(g.card.sid))return r.fulfill({path:path.join(root,"img/upcoming/"+g.card.sid+".webp"),contentType:"image/webp"});
   return r.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
  await page.goto(server.base+"#/new/previews?release="+encodeURIComponent(g.id));
  const target=page.locator("[data-release-id='"+g.id+"'] .frow").first();await target.waitFor();await target.click();
  const details=page.locator(".cdsheet");
  const toggle=details.getByRole("button",{name:"Remind Me",exact:true});await toggle.waitFor();
  await details.locator("#cdprice",{hasText:"$12.34"}).waitFor();
  await page.waitForTimeout(700);

  if(width===320){
   await page.evaluate((offset)=>{
    const price=document.querySelector('.cdsheet .cd-price');
    const chain=[];let e=price;
    while(e){if(e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(e).overflowY))chain.push(e);e=e.parentElement;}
    const sc=chain[0]||document.scrollingElement;
    const before=price.getBoundingClientRect().top;
    sc.scrollTop+=before-(innerHeight-Number(offset));
    return {sc:sc.className,before,after:price.getBoundingClientRect().top,scroll:sc.scrollTop,max:sc.scrollHeight-sc.clientHeight};
   },115);
   await page.waitForTimeout(300);
  }
  await page.evaluate(()=>{
   window.__samples=[];const start=performance.now();
   const box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)};
   const overlap=(a,b)=>a&&b&&a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
   function tick(){
    const t=[...document.querySelectorAll(".toast.ec-notice")].find(e=>e.textContent.includes("Release reminder saved"));
    if(t){const s=getComputedStyle(t),tb=box(t),pb=box(document.querySelector(".cdsheet .cd-price")),rb=box(document.querySelector(".cdsheet #card-release-info"));
     window.__samples.push({ms:Math.round(performance.now()-start),toast:tb,price:pb,info:rb,overlap:!!overlap(tb,pb),overlapInfo:!!overlap(tb,rb),opacity:+(+s.opacity).toFixed(2),visibility:s.visibility});}
    if(performance.now()-start<1800)requestAnimationFrame(tick);
   }
   requestAnimationFrame(tick);
  });
  await toggle.evaluate(e=>e.click());
  const toast=page.locator(".toast.ec-notice",{hasText:"Release reminder saved"});await toast.waitFor();
  await page.waitForTimeout(450);
  await page.waitForTimeout(1500);
  const samples=await page.evaluate(()=>window.__samples);
  const visible=samples.filter(s=>s.opacity>0&&s.visibility!=="hidden");
  assert(visible.length>0,engine+" "+width+" confirmation is visible");
  assert(visible.every(s=>!s.overlap),engine+" "+width+" confirmation covers the price: "+JSON.stringify(visible.find(s=>s.overlap)));
  const closeClear=await toast.evaluate(el=>{
   const close=document.querySelector('.cdsheet [aria-label="Close card detail"]').getBoundingClientRect();
   const t=el.getBoundingClientRect();
   return t.top>=0&&t.bottom<=innerHeight&&!(t.left<close.right&&t.right>close.left&&t.top<close.bottom&&t.bottom>close.top);
  });
  assert(closeClear,engine+" "+width+" confirmation stays in viewport and leaves Close available");
  console.log(engine,width,"Release reminder confirmation PASS");
  await ctx.close();
 }
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
