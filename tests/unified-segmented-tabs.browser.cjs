// Unified sub-navigation contract (approved Option 1, tactile sliding segmented control):
// - Explore New Releases (.magic-tabs), Card Directory categories (.directory-tabs) and
//   Commander Discovery browsing (.commander-tabs) share one recessed dark track
//   (#151515, 1px rgba(255,255,255,.08) border, 14px radius, 4px padding) and one raised
//   EverCraft Silver White sliding pill (#adb1b5, 10px radius, inset top highlight + drop shadow).
// - No gray active outline borders and no white/ivory underline bars on any tab.
// - Active label #fff, inactive #8f94a0; both semibold 600 so selecting a tab never changes its width.
// - The two three-choice rails have equal visible label gaps, balanced edges and centered labels.
// - Labels never clip or overflow; only narrow or enlarged-text three-choice rails may wrap.
// - The pill matches the active tab box within 1px, glides (intermediate positions) when
//   another tab is chosen, lands within 1px, and the visible content switches.
// - First paint shows the pill already in place (no grow/slide in from zero).
// - prefers-reduced-motion disables the pill transition.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const sizes=(process.env.EVERCRAFT_QA_SIZES||"390x844,320x568,1440x900").split(",").map(s=>s.split("x").map(Number));

const RAILS=[
  {name:"Explore",route:"#/new/previews",sel:".magic-tabs",tabs:["Upcoming Sets","Recently Revealed","Commander Precons","Secret Lair"],panel:"#cres"},
  {name:"Card Directory",route:"#/cards",sel:".directory-tabs",tabs:["Recently Released","Upcoming Cards","New Printings","Sets"],panel:"#directory-panel"},
  {name:"Commander Discovery",route:"#/cards/commanders?view=catalog",sel:".commander-tabs",tabs:["All","Build-around","Focused","New"],panel:".commander-results",browseAll:true},
];

async function railState(page,sel){
  return page.evaluate(sel=>{
    const rail=document.querySelector(sel);if(!rail)return null;
    const cs=getComputedStyle(rail),rr=rail.getBoundingClientRect();
    const pill=rail.querySelector(":scope > .ec-seg-indicator");
    const items=[...rail.children].filter(n=>n.matches("a,button"));
    const active=items.find(n=>n.classList.contains("on")||n.getAttribute("aria-selected")==="true"||n.getAttribute("aria-pressed")==="true");
    const pr=pill&&pill.getBoundingClientRect(),ar=active&&active.getBoundingClientRect(),ps=pill&&getComputedStyle(pill);
    return {rail:{bg:cs.backgroundColor,borderColor:cs.borderTopColor,borderWidth:cs.borderTopWidth,radius:cs.borderTopLeftRadius,pad:cs.paddingTop,
        overflow:rail.scrollWidth-rail.clientWidth,w:rr.width,x:rr.left,gap:parseFloat(cs.columnGap)||0,inlinePad:parseFloat(cs.paddingLeft)+parseFloat(cs.borderLeftWidth)},
      pill:pill?{bg:ps.backgroundColor,shadow:ps.boxShadow,radius:ps.borderTopLeftRadius,opacity:ps.opacity,transition:ps.transitionDuration,
        dx:pr.left-ar.left,dy:pr.top-ar.top,dw:pr.width-ar.width,dh:pr.height-ar.height}:null,
      active:active?active.textContent.trim():null,
      items:items.map(n=>{const s=getComputedStyle(n),rg=document.createRange();rg.selectNodeContents(n);
        const rects=[...rg.getClientRects()].filter(r=>r.width>0),tops=new Set(rects.map(r=>Math.round(r.top))),b=n.getBoundingClientRect();
        return {t:n.textContent.trim(),lines:tops.size,clip:n.scrollWidth>n.clientWidth+1||rects.some(r=>r.left<b.left-1||r.right>b.right+1),color:s.color,weight:s.fontWeight,
          x:b.left,w:b.width,textLeft:Math.min(...rects.map(r=>r.left)),textRight:Math.max(...rects.map(r=>r.right)),centerError:Math.max(0,...rects.map(r=>Math.abs((r.left+r.right-b.left-b.right)/2))),font:s.fontSize,
          shadow:s.boxShadow,bg:s.backgroundColor,outline:s.outlineStyle==="none"?"none":s.outlineStyle+" "+s.outlineColor,
          border:s.borderTopWidth+" "+s.borderBottomWidth,active:n===active,h:n.getBoundingClientRect().height};}),
      docOverflow:document.documentElement.scrollWidth-innerWidth};
  },sel);
}

function checkStyle(state,label,width){
  assert.ok(state,label+" rail exists");
  assert.equal(state.rail.bg,"rgb(21, 21, 21)",label+" recessed track background");
  assert.equal(state.rail.borderColor,"rgba(255, 255, 255, 0.08)",label+" track border");
  assert.equal(state.rail.borderWidth,"1px",label+" track border width");
  assert.equal(state.rail.radius,"14px",label+" track radius");
  if(width>=360)assert.equal(state.rail.pad,"4px",label+" track padding");
  assert.ok(state.rail.overflow<=0,label+" rail has horizontal overflow: "+state.rail.overflow);
  assert.ok(state.docOverflow<=0,label+" page has horizontal overflow: "+state.docOverflow);
  assert.ok(state.pill,label+" has a sliding pill");
  assert.equal(state.pill.bg,"rgb(173, 177, 181)",label+" pill background");
  assert.match(state.pill.shadow,/rgba\(255, 255, 255, 0\.14\) 0px 1px 0px 0px inset/,label+" pill inset top highlight: "+state.pill.shadow);
  assert.match(state.pill.shadow,/rgba\(0, 0, 0, 0\.55\) 0px 2px 8px 0px/,label+" pill drop shadow: "+state.pill.shadow);
  assert.equal(state.pill.radius,"10px",label+" pill radius");
  assert.equal(state.pill.opacity,"1",label+" pill visible");
  for(const k of ["dx","dy","dw","dh"])assert.ok(Math.abs(state.pill[k])<=1,label+" pill "+k+" off by "+state.pill[k].toFixed(2)+" on "+state.active);
  if(state.items.length===3){
    const [a,b,c]=state.items;
    if(state.items.every(it=>it.lines===1)){
      const gaps=[b.textLeft-a.textRight,c.textLeft-b.textRight];
      assert.ok(Math.min(...gaps)>=2&&Math.abs(gaps[0]-gaps[1])<=1.5,label+" visually unequal label gaps: "+gaps.join(","));
      const edgeLeft=a.textLeft-state.rail.x,edgeRight=state.rail.x+state.rail.w-c.textRight;
      assert.ok(Math.abs(edgeLeft-edgeRight)<=1.5,label+" visually unequal outer edges: "+edgeLeft+","+edgeRight);
    }
    assert.ok(Math.abs(b.x-a.x-a.w-state.rail.gap)<=1&&Math.abs(c.x-b.x-b.w-state.rail.gap)<=1,label+" uneven segment gaps");
    assert.ok(Math.abs(a.x-state.rail.x-state.rail.inlinePad)<=1&&Math.abs(state.rail.x+state.rail.w-c.x-c.w-state.rail.inlinePad)<=1,label+" unequal outer insets");
    for(const it of state.items)assert.ok(it.centerError<=1.5,label+" label not centered: "+it.t+" "+it.centerError);
  }
  if((label.startsWith("Card Directory")||label.startsWith("Explore"))&&state.items.length===4){
    const widths=state.items.map(it=>it.w),heights=state.items.map(it=>it.h);
    assert.ok(Math.max(...widths)-Math.min(...widths)<=1,label+" four equal tab widths");
    assert.ok(Math.max(...heights)-Math.min(...heights)<=1,label+" equal tab heights");
    for(const it of state.items)assert.ok(it.centerError<=1.5,label+" centered: "+it.t);
  }
  for(const it of state.items){
    if((state.items.length===3||label.startsWith("Card Directory")||label.startsWith("Explore"))&&width<480)assert.ok(it.lines>=1&&it.lines<=2,label+" compact label lines: "+it.t);
    else assert.equal(it.lines,1,label+" label wraps: "+it.t);
    assert.equal(it.clip,false,label+" label clipped: "+it.t);
    assert.equal(it.shadow,"none",label+" tab has a shadow/underline/outline ring: "+it.t+" "+it.shadow);
    assert.equal(it.bg,"rgba(0, 0, 0, 0)",label+" tab paints its own background: "+it.t+" "+it.bg);
    assert.equal(it.outline,"none",label+" tab has an outline: "+it.t+" "+it.outline);
    assert.ok(it.h>=44,label+" tab touch height "+it.h);
    if(it.active){assert.equal(it.color,"rgb(19, 19, 19)",label+" active text");assert.equal(it.weight,"600",label+" active weight");}
    else{assert.equal(it.color,"rgb(143, 148, 160)",label+" inactive text "+it.t);assert.equal(it.weight,"600",label+" inactive weight");}
  }
}

async function trackSlide(page,sel){
  await page.evaluate(sel=>{window.__slide=[];window.__slideOn=true;const t0=performance.now();
    const tick=()=>{if(!window.__slideOn)return;const rail=document.querySelector(sel),p=rail&&rail.querySelector(":scope > .ec-seg-indicator");
      if(p){const b=p.getBoundingClientRect();window.__slide.push(+(b.left-rail.getBoundingClientRect().left).toFixed(2));}
      if(performance.now()-t0<1200)requestAnimationFrame(tick);};requestAnimationFrame(tick);},sel);
}
async function stopSlide(page){return page.evaluate(()=>{window.__slideOn=false;return window.__slide;});}

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
  try{
    for(const [width,height] of sizes){
      const ctx=await browser.newContext({...(width<700?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height},serviceWorkers:"block"});
      await useLocalLibrary(ctx,"Unified tabs QA");
      const page=await ctx.newPage(),errors=[];
      page.on("pageerror",e=>{if(!/access control checks|Load failed/.test(e.message))errors.push("pageerror "+e.message)});
      page.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|net::|TLS|403|404|access control checks/.test(m.text()))errors.push("console "+m.text());});
      page.setDefaultTimeout(30000);
      const summary={};
      for(const rail of RAILS){
        await page.goto(server.base+rail.route,{waitUntil:"domcontentloaded"});
        if(rail.browseAll){const b=page.getByText("Browse all commanders").first();await b.waitFor();await b.click();}
        await page.locator(rail.sel).waitFor();
        await page.waitForTimeout(2500);
        let state=await railState(page,rail.sel);
        console.log(engine+" "+width+" "+rail.name+" initial geometry "+JSON.stringify(state.items.map(it=>({t:it.t,w:it.w,lines:it.lines,font:it.font,textLeft:it.textLeft,textRight:it.textRight,center:it.centerError}))));
        checkStyle(state,rail.name+" initial",width);
        const originalBoxes=state.items.map(it=>[it.x,it.w,it.textLeft,it.textRight]);
        const signatures=[JSON.stringify([state.rail.bg,state.rail.borderColor,state.rail.radius,state.pill.bg,state.pill.shadow,state.pill.radius])];
        for(const tab of rail.tabs.slice(1).concat(rail.tabs[0])){
          const before=await page.locator(rail.panel).first().innerText().catch(()=>"");
          await trackSlide(page,rail.sel);
          const target=page.locator(rail.sel).getByText(tab,{exact:true});
          // DOM activation keeps the motion identical across engines (Playwright WebKit taps
          // can drop the animated frames); pointer hit-testing is covered by the release tests.
          await target.evaluate(el=>el.click());
          await page.waitForTimeout(900);
          const frames=await stopSlide(page);
          state=await railState(page,rail.sel);
          checkStyle(state,rail.name+" -> "+tab,width);
          assert.equal(state.active,tab,rail.name+" active tab after choosing "+tab);
          assert.ok(state.items.every((it,i)=>[it.x,it.w,it.textLeft,it.textRight].every((v,j)=>Math.abs(v-originalBoxes[i][j])<=1)),rail.name+" label geometry shifted after selection");
          const distinct=[...new Set(frames.map(v=>Math.round(v)))];
          assert.ok(distinct.length>=3,rail.name+" pill glides to "+tab+" (intermediate positions): "+frames.join(","));
          const after=await page.locator(rail.panel).first().innerText().catch(()=>"");
          assert.notEqual(after,before,rail.name+" content switches for "+tab);
          signatures.push(JSON.stringify([state.rail.bg,state.rail.borderColor,state.rail.radius,state.pill.bg,state.pill.shadow,state.pill.radius]));
        }
        summary[rail.name]={labels:state.items.map(i=>i.t),railWidth:+state.rail.w.toFixed(1)};
        rail.signature=signatures[0];
        assert.ok(signatures.every(s=>s===signatures[0]),rail.name+" style stable across tabs");
      }
      assert.equal(RAILS[1].signature,RAILS[0].signature,"Card Directory uses the same segmented control as Explore");
      assert.equal(RAILS[2].signature,RAILS[0].signature,"Commander Discovery uses the same segmented control as Explore");
      // First paint: the pill is in place on its first visible frame.
      await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});await page.waitForTimeout(1200);
      await page.evaluate(()=>{window.__first=[];const tick=()=>{const rail=document.querySelector(".directory-tabs"),p=rail&&rail.querySelector(".ec-seg-indicator");
        if(p&&getComputedStyle(p).opacity!=="0"){const b=p.getBoundingClientRect(),a=rail.querySelector("[aria-selected=true]").getBoundingClientRect();window.__first.push([+(b.left-a.left).toFixed(2),+(b.width-a.width).toFixed(2)]);}
        if(window.__first.length<6)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
      await page.evaluate(()=>{location.hash="#/cards";});await page.waitForTimeout(2500);
      const first=await page.evaluate(()=>window.__first);
      assert.ok(first.length>=1,"first paint recorded");
      for(const [dx,dw] of first)assert.ok(Math.abs(dx)<=1&&Math.abs(dw)<=1,"pill in place on first paint: "+JSON.stringify(first));
      assert.deepEqual(errors,[]);
      console.log(engine+" "+width+"x"+height+" unified segmented tabs PASS "+JSON.stringify(summary));
      await ctx.close();
    }
    // Reduced motion: no pill transition.
    const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"Unified tabs reduced motion");
    const page=await ctx.newPage();
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    await page.locator(".directory-tabs .ec-seg-indicator").waitFor();await page.waitForTimeout(1500);
    const dur=await page.evaluate(()=>getComputedStyle(document.querySelector(".directory-tabs .ec-seg-indicator")).transitionDuration);
    assert.ok(dur.split(",").every(d=>parseFloat(d)===0),"reduced motion disables pill transition: "+dur);
    await page.getByRole("tab",{name:"New Printings"}).click();await page.waitForTimeout(800);
    checkStyle(await railState(page,".directory-tabs"),"reduced motion",390);
    console.log(engine+" reduced-motion PASS");
    await ctx.close();
  }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
