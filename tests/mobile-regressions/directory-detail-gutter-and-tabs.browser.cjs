// Owner report (Dec 29): Card Directory / New Printings card detail. The Printings strip,
// Finish rows and links stay inside the detail panel's content gutter clear of the
// scrollbar, the last printing is reachable, Add to Deck keeps a compact face with a
// 44px target beside the title, the hidden back-face lane leaves no blank tail, sibling
// finish states share one position, and the Directory tabs never clip "New Printings".
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const widths=(process.env.EVERCRAFT_QA_WIDTH?process.env.EVERCRAFT_QA_WIDTH.split(",").map(Number):[320,360,375,390,430,440]);
const deck={id:"test",name:"Test Deck",cmd:["gandalf-the-white"],cards:{plains:50,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}};

const detailGeometry=()=>{
  const d=document.querySelector(".directory-card-detail");
  const sc=d.querySelector(".sheet-scroll");
  const R=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height};};
  const q=s=>d.querySelector(s);
  const name=q(".card-panel-name"), add=q(".browse-card-quick-add"), strip=q("#cdstrip"), fin=q("#cdfins");
  const slot=q(".card-preview-face-slot"), face=slot&&slot.querySelector(".preview-face");
  const links=q(".cd-links"), meta=q(".cd-meta"), head=q(".directory-printings-heading");
  const prices=[...fin.querySelectorAll("button b")].map(b=>R(b).r);
  let addHit=0, overlap=false;
  if(add&&!add.hidden){
    add.scrollIntoView({block:"center"});
    const r=add.getBoundingClientRect(), cx=(r.left+r.right)/2, cy=(r.top+r.bottom)/2;
    const owns=(x,y)=>{const t=document.elementFromPoint(x,y);return !!t&&(t===add||add.contains(t));};
    let up=0,down=0;
    for(let k=0;k<=30;k+=0.5){if(owns(cx,cy-k))up=k;else break;}
    for(let k=0;k<=30;k+=0.5){if(owns(cx,cy+k))down=k;else break;}
    addHit=up+down;
    const nr=name.getBoundingClientRect();
    overlap=r.left<nr.right-0.5&&r.right>nr.left&&r.top<nr.bottom&&r.bottom>nr.top;
  }
  const last=strip&&strip.lastElementChild;
  return {
    vw:innerWidth, scroller:R(sc), scrollOverflow:sc.scrollWidth-sc.clientWidth,
    docOverflow:document.documentElement.scrollWidth-innerWidth,
    name:R(name), add:add&&!add.hidden?{...R(add),hit:addHit,clip:add.scrollWidth-add.clientWidth,overlap}:null,
    strip:strip?R(strip):null, stripCount:strip?strip.children.length:0, last:last?R(last):null,
    fin:R(fin), prices, links:links?R(links):null,
    finishes:[...fin.querySelectorAll("button")].map(b=>b.textContent.trim().replace(/\s+/g," ")),
    slotHidden:!!(face&&face.hidden), slotH:slot?slot.getBoundingClientRect().height:0,
    tailGap:head&&meta?head.getBoundingClientRect().top-meta.getBoundingClientRect().bottom:null,
  };
};

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const failures=[];
  try{
    for(const width of widths){
      const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:width<600?844:936},serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(context,"Detail QA",{decks:{test:deck}});
      await context.route(url=>url.origin!==new URL(server.base).origin,r=>{
        const url=new URL(r.request().url());
        if(url.hostname==="cards.scryfall.io")return r.fulfill({path:require("node:path").join(process.cwd(),"img/sol-ring-lg.webp"),contentType:"image/webp"});
        if(url.hostname.endsWith("supabase.co"))return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"{}"});
        return r.continue();
      });
      const page=await context.newPage(), errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.setDefaultTimeout(40000);
      const check=(ok,msg)=>{if(!ok)failures.push(engine+" "+width+": "+msg);};

      // Directory tabs: every label fully inside the track and its own segment.
      await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
      const rail=page.locator(".directory-tabs.directory-category-rail").first();
      await rail.waitFor();
      await page.waitForTimeout(250);
      const tabs=await rail.evaluate(l=>{
        const lr=l.getBoundingClientRect(), cs=getComputedStyle(l);
        const inner={l:lr.left+(parseFloat(cs.borderLeftWidth)||0),r:lr.right-(parseFloat(cs.borderRightWidth)||0)};
        return {inner,scroll:l.scrollWidth-l.clientWidth,items:[...l.querySelectorAll("button")].map(b=>{
          const rg=document.createRange();rg.selectNodeContents(b);
          const rects=[...rg.getClientRects()];const br=b.getBoundingClientRect();
          return {t:b.textContent.trim(),l:Math.min(...rects.map(r=>r.left)),r:Math.max(...rects.map(r=>r.right)),bl:br.left,br:br.right,h:br.height,clip:b.scrollWidth-b.clientWidth};
        })};
      });
      check(tabs.scroll<=1,"Directory tab track scrolls horizontally by "+tabs.scroll);
      for(const t of tabs.items){
        check(t.r<=tabs.inner.r+0.5&&t.l>=tabs.inner.l-0.5,"tab label "+JSON.stringify(t.t)+" leaves the track "+JSON.stringify([t.l,t.r,tabs.inner]));
        check(t.r<=t.br+0.5&&t.l>=t.bl-0.5&&t.clip<=1,"tab label "+JSON.stringify(t.t)+" is clipped by its segment");
        check(t.h>=44,"tab "+JSON.stringify(t.t)+" shorter than 44");
      }
      const heights=tabs.items.map(t=>t.h);
      check(Math.max(...heights)-Math.min(...heights)<=0.5,"Directory tabs have unequal heights "+JSON.stringify(heights));
      // Approved optical spacing: content-proportional segments, equal visible gaps between labels.
      const lines=await rail.evaluate(l=>[...l.querySelectorAll(":scope>button")].map(b=>{
        const rg=document.createRange();rg.selectNodeContents(b);
        const rects=[...rg.getClientRects()];const br=b.getBoundingClientRect();
        return {lines:new Set(rects.map(r=>Math.round(r.top))).size, center:Math.max(...rects.map(r=>Math.abs((r.left+r.right-br.left-br.right)/2))), w:br.width};
      }));
      for(const t of lines)check(t.center<=1.5,"Directory tab label is not centered "+t.center.toFixed(1));
      if(tabs.items.length===3&&lines.every(t=>t.lines===1)){
        const [a,b,c]=tabs.items;
        const gaps=[b.l-a.r,c.l-b.r];
        check(Math.abs(gaps[0]-gaps[1])<=1.5,"Directory visible label gaps are unbalanced "+JSON.stringify(gaps.map(g=>+g.toFixed(1))));
        const edges=[a.l-tabs.inner.l,tabs.inner.r-c.r];
        check(Math.abs(edges[0]-edges[1])<=1.5,"Directory outer label edges are unbalanced "+JSON.stringify(edges.map(g=>+g.toFixed(1))));
        const widthsPx=lines.map(t=>t.w);
        check(Math.max(...widthsPx)-Math.min(...widthsPx)>1,"Directory optical rail collapsed to equal-width boxes "+JSON.stringify(widthsPx.map(w=>+w.toFixed(1))));
      }

      // Card detail from New Printings.
      await page.goto(server.base+"#/new/printings",{waitUntil:"domcontentloaded"});
      await page.locator(".directory-card").first().waitFor();
      await page.waitForTimeout(700);
      const open=async name=>{
        await page.locator(".directory-card").filter({hasText:name}).first().click();
        await page.locator(".directory-card-detail").waitFor();
        await page.waitForTimeout(800);
      };
      const close=async()=>{await page.keyboard.press("Escape");await page.locator(".directory-card-detail").waitFor({state:"detached"});await page.waitForTimeout(120);};
      const sibling=[];
      for(const name of ["Doctor Doom","Sol Ring"]){
        await open(name);
        const g=await page.evaluate(detailGeometry);
        const gutterL=g.name.l, contentR=g.scroller.r-(gutterL-g.scroller.l);
        const inside=(label,box)=>check(box.l>=gutterL-1.5&&box.r<=contentR+1.5,label+" outside panel gutter "+JSON.stringify([box.l,box.r,gutterL,contentR]));
        if(width<=600){
          inside("Printings strip",g.strip);
          inside("Finish rows",g.fin);
          if(g.links)inside("Scryfall link",g.links);
          for(const p of g.prices)check(p<=contentR-6,"Finish price ends "+p.toFixed(1)+" too close to gutter edge "+contentR.toFixed(1));
        }
        check(g.scrollOverflow<=1,"detail scroller overflows horizontally by "+g.scrollOverflow);
        check(g.docOverflow<=0,"page overflows horizontally by "+g.docOverflow);
        if(g.stripCount>1){
          const end=await page.evaluate(()=>{const s=document.querySelector("#cdstrip");s.scrollLeft=s.scrollWidth;const last=s.lastElementChild.getBoundingClientRect(),sr=s.getBoundingClientRect();return {lastR:last.right,lastL:last.left,sr:sr.right,sl:sr.left};});
          check(end.lastR<=end.sr+1&&end.lastL>=end.sl-1,"last printing not fully reachable "+JSON.stringify(end));
        }
        if(g.add){
          check(g.add.hit>=43.5,"Add to Deck hit height "+g.add.hit);
          check(g.add.h<=40.5,"Add to Deck face taller than compact 40: "+g.add.h);
          check(!g.add.overlap,"Add to Deck overlaps the card title");
          check(g.add.clip<=1,"Add to Deck label clipped");
          check(g.add.l>=g.name.r+4,"Add to Deck too close to title");
        }
        if(g.slotHidden){
          check(g.slotH<=0.5,"hidden back-face lane reserves "+g.slotH+"px");
          check(g.tailGap!==null&&g.tailGap<=20,"blank tail below printing info "+g.tailGap);
        }
        sibling.push({name,finL:g.fin.l,finR:g.fin.r,stripL:g.strip.l,finishes:g.finishes});
        if(name==="Sol Ring"){
          const n=await page.locator("#cdstrip button").count();
          for(let i=1;i<Math.min(n,8);i++){
            await page.locator("#cdstrip button").nth(i).evaluate(e=>e.click());
            await page.waitForTimeout(180);
            const s=await page.evaluate(detailGeometry);
            sibling.push({name:"Sol Ring #"+i,finL:s.fin.l,finR:s.fin.r,stripL:s.strip.l,finishes:s.finishes});
          }
        }
        await close();
      }
      const base=sibling[0];
      for(const s of sibling){
        check(Math.abs(s.finL-base.finL)<=0.5&&Math.abs(s.finR-base.finR)<=0.5&&Math.abs(s.stripL-base.stripL)<=0.5,
          "sibling state "+s.name+" "+JSON.stringify(s.finishes)+" positioned differently "+JSON.stringify([s.finL,s.finR,s.stripL,base.finL,base.finR,base.stripL]));
      }
      const kinds=new Set(sibling.map(s=>s.finishes.map(f=>f.split(/[$€£]|Price|Checking/)[0].trim()).join("+")));
      check(kinds.size>=2,"expected foil-only/non-foil-only/both sibling states, saw "+JSON.stringify([...kinds]));
      check(errors.length===0,"page errors "+errors.join(" | "));
      await context.close();
    }
  } finally { await browser.close(); await server.close(); }
  if(failures.length){console.error(failures.join("\n"));process.exit(1);}
  console.log(engine+" Directory detail gutter, Add to Deck, blank tail, sibling states, optical tabs PASS at "+widths.join("/"));
})().catch(e=>{console.error(e);process.exit(1)});
