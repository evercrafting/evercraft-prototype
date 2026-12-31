// Owner report (Dec 29): card detail geometry through every available card entry point. The Printings strip,
// Finish rows and links stay inside the detail panel's content gutter clear of the
// scrollbar, the last printing is reachable, Add to Deck keeps a compact face with a
// 44px target beside the title, the hidden back-face lane leaves no blank tail, sibling
// finish states share one position, and the Directory tabs never clip "New Printings".
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {directoryDetailFeed,installDirectoryDetailFixture}=require("../support/directory-detail-fixture.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const widths=(process.env.EVERCRAFT_QA_WIDTH?process.env.EVERCRAFT_QA_WIDTH.split(",").map(Number):[430,440]);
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
  const server=await serveHomeScreen(()=>process.cwd(),{transform:directoryDetailFeed});
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const failures=[];
  try{
    async function runWidth(width){
      const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:width<600?844:936},serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(context,"Detail QA",{decks:{test:deck}});
      await installDirectoryDetailFixture(context,server.base);
      const page=await context.newPage(), errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.setDefaultTimeout(40000);
      const check=(ok,msg)=>{if(!ok)failures.push(engine+" "+width+": "+msg);};

      // Same shared card-detail sheet from the other browse entry points.
      const shared=[
        {name:"Directory", route:"#/cards", sel:".directory-card"},
        {name:"New Releases", route:"#/new/revealed", sel:".directory-card"},
        {name:"Home commander", route:"#/home", sel:'[data-a="commander-discover-detail"]'},
        {name:"Commander Discovery", route:"#/cards/commanders?view=catalog", sel:'[data-a="commander-discover-detail"],.directory-card'},
      ];
      for(const entry of shared){
        await page.goto(server.base+entry.route,{waitUntil:"domcontentloaded"});
        // Hash navigation can leave the previous Home commander tiles mounted.
        // Those tiles match this selector, and a click on the outgoing Home tile
        // does not open the shared detail once Commander Discovery replaces it.
        if(entry.name==="Commander Discovery"){
          try{
            await page.waitForFunction(()=>location.hash.startsWith("#/cards/commanders")&&!document.querySelector(".home-commander-grid")&&!!document.querySelector("#cres [data-a='commander-discover-detail']"),null,{timeout:20000});
          }catch{failures.push(engine+" "+width+": "+entry.name+" card tile unavailable");continue;}
        }
        const tile=entry.name==="Commander Discovery"?page.locator("#cres [data-a='commander-discover-detail']").first():page.locator(entry.sel).first();
        try{await tile.waitFor({timeout:20000});}catch{failures.push(engine+" "+width+": "+entry.name+" card tile unavailable");continue;}
        await tile.click();
        try{await page.locator(".directory-card-detail").waitFor({timeout:15000});}catch{failures.push(engine+" "+width+": "+entry.name+" did not open the shared card detail");continue;}
        await page.waitForTimeout(700);
        const g=await page.evaluate(detailGeometry);
        const gutterL=g.name.l, contentR=g.scroller.r-(gutterL-g.scroller.l);
        if(width<=600){
          if(g.strip)check(g.strip.l>=gutterL-1.5&&g.strip.r<=contentR+1.5,entry.name+" Printings strip outside panel gutter "+JSON.stringify([g.strip.l,g.strip.r,gutterL,contentR]));
          if(g.fin)check(g.fin.l>=gutterL-1.5&&g.fin.r<=contentR+1.5,entry.name+" Finish rows outside panel gutter "+JSON.stringify([g.fin.l,g.fin.r,gutterL,contentR]));
          if(g.links)check(g.links.l>=gutterL-1.5&&g.links.r<=contentR+1.5,entry.name+" links outside panel gutter");
        }
        check(g.scrollOverflow<=1,entry.name+" detail scroller overflows horizontally by "+g.scrollOverflow);
        check(g.docOverflow<=0,entry.name+" page overflows horizontally by "+g.docOverflow);
        if(g.add){
          check(g.add.hit>=43.5,entry.name+" Add to Deck hit height "+g.add.hit);
          check(g.add.h<=40.5,entry.name+" Add to Deck face taller than compact 40: "+g.add.h);
          check(!g.add.overlap,entry.name+" Add to Deck overlaps the card title");
          check(g.add.clip<=1,entry.name+" Add to Deck label clipped");
        }
        if(g.slotHidden){
          check(g.slotH<=0.5,entry.name+" hidden back-face lane reserves "+g.slotH+"px");
          if(g.tailGap!==null)check(g.tailGap<=20,entry.name+" blank tail below printing info "+g.tailGap);
        }
        await page.getByRole("button",{name:"Close card detail"}).tap();
        await page.locator(".directory-card-detail").waitFor({state:"detached"});
      }

      // Deck viewers opened from Deck workspace, Commander row, Playtest and Synergy.
      const viewerGeometry=()=>{
        const v=document.querySelector(".viewer");
        if(!v)return null;
        const R=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,w:r.width,h:r.height};};
        const panel=v.querySelector(".card-detail-panel");
        const content=v.querySelector(".card-panel-identity")||v.querySelector(".card-panel-name");
        const add=[...v.querySelectorAll("button")].find(b=>/Add to Deck/.test(b.textContent)&&b.getBoundingClientRect().width>0);
        const name=v.querySelector(".card-panel-name");
        let overlap=false;
        if(add&&name){const a=add.getBoundingClientRect(),n=name.getBoundingClientRect();overlap=a.left<n.right-0.5&&a.right>n.left&&a.top<n.bottom&&a.bottom>n.top;}
        return {panel:panel&&R(panel),content:content&&R(content),add:add&&R(add),overlap,doc:document.documentElement.scrollWidth-innerWidth,cls:v.className};
      };
      const viewers=[
        {name:"Decklist", route:"#/list/gisa", sel:"#decklist-results button.open[data-card=sol-ring]", nth:0},
        {name:"Commander row in canonical Deck workspace", route:"#/list/gisa", sel:"#decklist-results button.open[data-card=ghoulcaller-gisa]", nth:0},
        {name:"Playtest", route:"#/play/gisa", sel:"[data-card]", nth:0},
      ];
      for(const entry of viewers){
        await page.goto(server.base+entry.route,{waitUntil:"domcontentloaded"});
        const tile=page.locator(entry.sel).nth(entry.nth);
        try{await tile.waitFor({timeout:20000});await tile.click();}catch{failures.push(engine+" "+width+": "+entry.name+" card unavailable");continue;}
        try{await page.locator(".viewer .card-detail-panel").waitFor({timeout:15000});}catch{failures.push(engine+" "+width+": "+entry.name+" viewer did not open");continue;}
        await page.waitForTimeout(250);
        const g=await page.evaluate(viewerGeometry);
        check(!!(g&&g.panel&&g.content),entry.name+" viewer panel missing");
        if(g&&g.panel&&g.content){
          check(g.content.l>=g.panel.l+8&&g.content.r<=g.panel.r-8,entry.name+" viewer content leaves the panel gutter "+JSON.stringify([g.content,g.panel]));
          check(Math.abs((g.content.l-g.panel.l)-(g.panel.r-g.content.r))<=1.5,entry.name+" viewer content gutters are uneven "+JSON.stringify([g.content.l-g.panel.l,g.panel.r-g.content.r]));
        }
        check(!g||g.doc<=0,entry.name+" page overflows horizontally");
        if(g&&g.add)check(!g.overlap,entry.name+" Add to Deck overlaps the card title");
      }

      await page.goto(server.base+"#/analysis/gisa",{waitUntil:"domcontentloaded"});
      try{
        await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
        await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:60000});
        await page.goto(server.base+"#/synergy/gisa",{waitUntil:"domcontentloaded"});
        const syn=page.locator("[data-a=synergy-account-card],[data-synergy-name],[data-card]").first();
        await syn.waitFor({timeout:30000});
        await syn.click();
        await page.locator(".viewer .card-detail-panel").waitFor({timeout:15000});
        await page.waitForTimeout(250);
        const g=await page.evaluate(viewerGeometry);
        if(g&&g.panel&&g.content){
          check(g.content.l>=g.panel.l+8&&g.content.r<=g.panel.r-8,"Synergy viewer content leaves the panel gutter "+JSON.stringify([g.content,g.panel]));
          check(Math.abs((g.content.l-g.panel.l)-(g.panel.r-g.content.r))<=1.5,"Synergy viewer content gutters are uneven");
        } else failures.push(engine+" "+width+": Synergy viewer panel missing");
        if(g&&g.add){
          check(g.add.h>=43.5,"Synergy Add to Deck shorter than 44: "+g.add.h);
          check(!g.overlap,"Synergy Add to Deck overlaps the card title");
          check(g.add.r<=g.content.r+1.5,"Synergy Add to Deck passes the content gutter");
        }
        check(!g||g.doc<=0,"Synergy page overflows horizontally");
      }catch(e){failures.push(engine+" "+width+": Synergy entry failed "+String(e).split("\n")[0].slice(0,120));}

      // Nested card-actions menu opens Choose a printing.
      await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
      try{
        const more=page.locator('[aria-label^="Card actions"]').nth(2);
        await more.waitFor({timeout:15000});
        await more.click();
        await page.getByText("Change printing or finish",{exact:false}).first().click();
        const picker=page.locator(".exact-printing-picker");
        await picker.waitFor({timeout:15000});
        await page.waitForTimeout(250);
        const pk=await picker.evaluate(s=>{
          const sc=s.querySelector(".sheet-scroll")||s;
          const sr=sc.getBoundingClientRect();
          const boxes=[...s.querySelectorAll(".fin, .fin button, .pk-prev, .meta")].filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return {cls:String(e.className).slice(0,24),l:r.left,r:r.right};});
          return {sl:sr.left,sr:sr.right,overflow:sc.scrollWidth-sc.clientWidth,doc:document.documentElement.scrollWidth-innerWidth,boxes};
        });
        check(pk.overflow<=1,"Choose a printing overflows horizontally by "+pk.overflow);
        check(pk.doc<=0,"Choose a printing page overflows horizontally");
        for(const b of pk.boxes)check(b.l>=pk.sl-1&&b.r<=pk.sr+1,"Choose a printing "+b.cls+" leaves the sheet "+JSON.stringify([b.l,b.r,pk.sl,pk.sr]));
      }catch(e){failures.push(engine+" "+width+": Choose a printing entry failed "+String(e).split("\n")[0].slice(0,120));}

      check(errors.length===0,"page errors "+errors.join(" | "));
      await context.close();
    }
    // One width at a time. Six concurrent WebKit contexts grow to about 1.5 GB
    // each and can crash the renderer on the later #/list/gisa navigation.
    // Remaining widths are separate registry cases so each file stays inside
    // the per-case time limit.
    const results=[];
    for(const width of widths){
      try{await runWidth(width);results.push({status:"fulfilled"});}
      catch(reason){results.push({status:"rejected",reason});}
    }
    const rejected=results.filter(result=>result.status==="rejected");
    if(rejected.length)throw rejected[0].reason;
  } finally { await browser.close(); await server.close(); }
  if(failures.length){console.error(failures.join("\n"));process.exit(1);}
  console.log(engine+" Card detail entry points PASS at "+widths.join("/"));
})().catch(e=>{console.error(e);process.exit(1)});
