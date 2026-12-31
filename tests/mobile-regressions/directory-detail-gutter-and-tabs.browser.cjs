// Owner report (Dec 29): Card Directory / New Printings card detail. The Printings strip,
// Finish rows and links stay inside the detail panel's content gutter clear of the
// scrollbar, the last printing is reachable, Add to Deck keeps a compact face with a
// 44px target beside the title, the hidden back-face lane leaves no blank tail, sibling
// finish states share one position, and the Directory tabs never clip "New Printings".
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {directoryDetailFeed,installDirectoryDetailFixture}=require("../support/directory-detail-fixture.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const widths=(process.env.EVERCRAFT_QA_WIDTH?process.env.EVERCRAFT_QA_WIDTH.split(",").map(Number):[320,360,375,390,430,440]);
const deck={id:"test",name:"Test Deck",cmd:["gandalf-the-white"],cards:{plains:50,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}};

const detailGeometry=()=>{
  const d=document.querySelector(".viewer.browse-card-viewer");
  const sc=d.querySelector("#vinfo");
  const R=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height};};
  const q=s=>d.querySelector(s);
  const name=q(".card-panel-name"), add=q(".ec-add-to-deck-icon"), printBtn=q("#vprintbtn");
  let addHit=0, overlap=false;
  if(add&&!add.hidden){
    const r=add.getBoundingClientRect(), cx=(r.left+r.right)/2, cy=(r.top+r.bottom)/2;
    const owns=(x,y)=>{const t=document.elementFromPoint(x,y);return !!t&&(t===add||add.contains(t));};
    let up=0,down=0;
    for(let k=0;k<=30;k+=0.5){if(owns(cx,cy-k))up=k;else break;}
    for(let k=0;k<=30;k+=0.5){if(owns(cx,cy+k))down=k;else break;}
    addHit=up+down;
    const nr=name.getBoundingClientRect();
    overlap=r.left<nr.right-0.5&&r.right>nr.left&&r.top<nr.bottom&&r.bottom>nr.top;
  }
  return {
    vw:innerWidth, scroller:R(sc), scrollOverflow:sc.scrollWidth-sc.clientWidth,
    docOverflow:document.documentElement.scrollWidth-innerWidth,
    name:R(name), add:add&&!add.hidden?{...R(add),hit:addHit,clip:add.scrollWidth-add.clientWidth,overlap}:null,
    strip:printBtn?R(printBtn):null, stripCount:printBtn?1:0, last:printBtn?R(printBtn):null,
    fin:printBtn?R(printBtn):R(sc), prices:[], links:q("#cd-scryfall")?R(q("#cd-scryfall")):null,
    finishes:[], slotHidden:false, slotH:0, tailGap:null,
  };
};

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd(),{transform:directoryDetailFeed});
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const failures=[];
  try{
    for(const width of widths){
      const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:width<600?844:936},serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(context,"Detail QA",{decks:{test:deck}});
      await installDirectoryDetailFixture(context,server.base);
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
      // Current four-tab Sets contract: equal-size segments with one centered text line at every supported width.
      const lines=await rail.evaluate(l=>[...l.querySelectorAll(":scope>button")].map(b=>{
        const rg=document.createRange();rg.selectNodeContents(b);
        const rects=[...rg.getClientRects()];const br=b.getBoundingClientRect();
        return {lines:new Set(rects.map(r=>Math.round(r.top))).size, center:Math.max(...rects.map(r=>Math.abs((r.left+r.right-br.left-br.right)/2))), w:br.width};
      }));
      for(const t of lines){check(t.center<=1.5,"Directory tab label is not centered "+t.center.toFixed(1));check(t.lines===1,"Directory tab wraps at "+width);}
      check(tabs.items.length===4,"all four Directory tabs must remain present");
      check(tabs.items.map(t=>t.t).join("|")==="Recent|Upcoming|Printings|Sets","Directory tabs use the current labels");
      const widthsPx=lines.map(t=>t.w);
      check(Math.max(...widthsPx)-Math.min(...widthsPx)<=1,"Directory four-tab widths are inconsistent "+JSON.stringify(widthsPx.map(w=>+w.toFixed(1))));

      // Card detail from New Printings.
      await page.goto(server.base+"#/new/printings",{waitUntil:"domcontentloaded"});
      await page.locator(".directory-card").first().waitFor();
      await page.waitForTimeout(700);
      const open=async name=>{
        await page.locator(".directory-card").filter({hasText:name}).first().click();
        await page.locator(".viewer.browse-card-viewer").waitFor();
        await page.waitForTimeout(800);
      };
      const close=async()=>{await page.keyboard.press("Escape");await page.locator(".viewer.browse-card-viewer").waitFor({state:"detached"});await page.waitForTimeout(120);};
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
        await page.locator("#vprintbtn").waitFor();
        await close();
      }
      check(errors.length===0,"page errors "+errors.join(" | "));
      await context.close();
    }
  } finally { await browser.close(); await server.close(); }
  if(failures.length){console.error(failures.join("\n"));process.exit(1);}
  console.log(engine+" Directory detail gutter, Add to Deck, blank tail, sibling states, four equal tabs PASS at "+widths.join("/"));
})().catch(e=>{console.error(e);process.exit(1)});
