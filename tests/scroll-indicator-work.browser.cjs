/* Protected guest-fixture regression. Measure actual shared controller work
 * with an isolated test-only replay of the old broad observer policy.
 * Never change the shipped runtime or production/account data for this probe. */
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
function instrument(name,bytes){
  if(name!=="/app.js")return bytes;
  let source=bytes.toString();
  function replaceOnce(a,b){
    assert.equal(source.split(a).length,2,"unique motion probe insertion: "+a.slice(0,60));
    source=source.replace(a,b);
  }
  const selection="rail.dispatchEvent(new CustomEvent(\"evercraft:decklist-jump-selection\",{bubbles:true,detail:{previous,active,geometry}}));";
  const selectionScope="function clearDecklistJump(){";
  replaceOnce(selectionScope,"if(window.__indicatorWorkQA)window.__indicatorWorkQA.select=Ni;\n"+selectionScope);
  replaceOnce(selection,"if(!window.__indicatorWorkQA?.legacyJump)"+selection);
  // Test-only switch: compare the exact old full scan on the same layout.
  const headerFast='else if(current===sections[0]&&document.querySelector("#jump [data-jump]:not([data-jump=\'Tokens\'])")?.dataset.jump===qn.active){';
  replaceOnce(headerFast,headerFast.replace("else if(","else if(!window.__indicatorWorkQA?.legacyHeaderScan&&"));
  replaceOnce("var Nr=0;","if(window.__indicatorWorkQA)window.__indicatorWorkQA.scan=ha;\nvar Nr=0;");
  const hook="function motionSurfaceChanged(records,previous,current){";
  replaceOnce(hook,hook+"\n  if(window.__indicatorWorkQA?.legacy)return true;");
  for(const [label,start] of [["dock","/* Bottom dock: share the selected-highlight"],["jump","/* Decklist section tabs: slide the existing underline"]]){
    const at=source.indexOf(start),pos=source.indexOf("  function sync(){",at);
    assert(at>=0&&pos>at);
    source=source.slice(0,pos)+source.slice(pos).replace("  function sync(){","  function sync(){window.__indicatorWorkQA?.hit("+JSON.stringify(label)+");");
  }
  return source;
}
(async()=>{
 // The real shell verifies app.js with SRI. Pin the instrumented bytes in
 // the loopback fixture's index too; do not disable integrity checks.
 const original=readFileSync("app.js"),instrumented=Buffer.from(instrument("/app.js",original));
 const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
 const manifest=readFileSync("index.html","utf8");
 const pins=manifest.match(/app\.js\?v=5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?/g)||[];
 assert.equal(pins.length,1,"fixture must derive the single current app pin");
 const expected=pins[0];
 assert(expected.startsWith("app.js?v=5.0.release-"+digest(original)+"-diagnostics1"),"fixture requires exact original app bytes");
 const pinned=expected.replace(digest(original),digest(instrumented));
 const host=await serveHomeScreen(()=>process.cwd(),{transform(name,bytes){
   if(name==="/app.js")return instrumented;
   if(name==="/index.html"){
     const html=bytes.toString();assert.equal(html.split(expected).length,2,"fixture must preserve exact script integrity");
     return html.replace(expected,pinned);
   }
   return bytes;
 }});
 const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:650},
    serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Scroll indicator work fixture");
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  await ctx.addInitScript(()=>{window.__indicatorWorkQA={legacy:false,hits:{dock:0,jump:0},hit(key){this.hits[key]++}}});
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
  const pane=p.locator("#app>main.screen");
  async function settle(){
    await p.waitForFunction(()=>typeof commanderArtworkStartup==="undefined"||!commanderArtworkStartup&&!commanderArtworkRefresh,{},{timeout:6000,polling:200}).catch(()=>{});
    await p.evaluate(async()=>{await document.fonts?.ready});
    await p.waitForTimeout(450);
  }
  async function compare(route){
    await pane.waitFor();
    // A hidden sibling produces real mutation records without changing any
    // visible geometry. Reproduce asynchronous changes across distinct frames.
    await p.evaluate(()=>{const el=document.createElement("div");el.id="indicator-work-fixture";el.hidden=true;document.querySelector("#app>main.screen").append(el)});
    await settle();
    const counts=await p.evaluate(async()=>{
      const qa=window.__indicatorWorkQA,el=document.getElementById("indicator-work-fixture");
      async function run(legacy){
        qa.legacy=legacy;
        const before={...qa.hits};
        for(let i=0;i<18;i++){
          el.classList.toggle("qa-unrelated");
          await new Promise(r=>setTimeout(r,24));
        }
        await new Promise(r=>setTimeout(r,50));
        return {dock:qa.hits.dock-before.dock,jump:qa.hits.jump-before.jump};
      }
      try{return {scoped:await run(false),broad:await run(true),restored:await run(false)}}
      finally{qa.legacy=false;el.remove()}
    });
    for(const label of route==="decklist"?["dock","jump"]:["dock"]){
      assert(counts.broad[label]>=12,"legacy policy must trigger real controller sync: "+JSON.stringify(counts));
      assert(Math.max(counts.scoped[label],counts.restored[label])<counts.broad[label]/2,
        "unrelated DOM mutations must not remeasure "+label+": "+JSON.stringify(counts));
    }
    console.log("SCROLL_INDICATOR_WORK",JSON.stringify({engine:wk?"webkit":"chromium",route,...counts}));
  }
  await p.goto(host.base+"#/home");
  await p.locator("#dock .cap:not([hidden]) .ec-dock-indicator[data-ready='1']").waitFor({state:"attached"});
  await compare("home");
  await p.locator("#dock .cap:not([hidden]) a[href='#/decks']").tap();
  await p.waitForFunction(()=>location.hash==="#/decks");
  await p.waitForFunction(()=>{
    const rail=document.querySelector("#dock .cap:not([hidden])>.cap-in"),pill=rail?.querySelector(".ec-dock-indicator"),active=rail?.querySelector("a.on");
    return pill&&active?.getAttribute("href")==="#/decks"&&Math.abs(pill.getBoundingClientRect().left-active.getBoundingClientRect().left)<2;
  });
  await pane.evaluate(el=>{el.scrollTop=24});
  await p.waitForFunction(()=>document.querySelector(".bar")?.classList.contains("scrolled"));
  await pane.evaluate(el=>{el.scrollTop=0});
  await p.waitForFunction(()=>!document.querySelector(".bar")?.classList.contains("scrolled"));
  await p.evaluate(()=>{location.hash="#/list/gisa"});
  await p.locator("#jump .ec-jump-indicator[data-ready='1']").waitFor({state:"attached"});
  await compare("decklist");
  await settle();
  // Identical selected label and underline, with the real controller's normal
  // read path replayed only in this pinned, isolated guest fixture.
  const selectionWork=await p.evaluate(async()=>{
    const qa=window.__indicatorWorkQA,rail=document.getElementById("jump");
    const initial=rail.querySelector("[aria-current='true']").dataset.jump;
    const target=[...rail.querySelectorAll("button[data-jump]")].find(b=>b.dataset.jump!==initial).dataset.jump;
    async function paint(){await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));await new Promise(resolve=>setTimeout(resolve,80))}
    async function sample(legacy){
      qa.legacyJump=false;qa.select(initial);await paint();
      qa.legacyJump=legacy;
      const before=qa.hits.jump;qa.select(target);await paint();
      const active=rail.querySelector("[aria-current='true']"),line=rail.querySelector(".ec-jump-indicator");
      const a=active.getBoundingClientRect(),b=line.getBoundingClientRect();
      return {reads:qa.hits.jump-before,selected:active.dataset.jump,left:Math.abs(a.left-b.left),width:Math.abs(a.width-b.width)};
    }
    try{return {fast:await sample(false),old:await sample(true),restored:await sample(false),target}}
    finally{qa.legacyJump=false;qa.select(initial);await paint()}
  });
  for(const result of [selectionWork.fast,selectionWork.old,selectionWork.restored]){
    assert.equal(result.selected,selectionWork.target,"selection semantics must match");
    assert(result.left<2&&result.width<2,"underline alignment must remain exact: "+JSON.stringify(selectionWork));
  }
  assert(selectionWork.old.reads>=1&&Math.max(selectionWork.fast.reads,selectionWork.restored.reads)<selectionWork.old.reads,
    "selection must avoid the redundant observer layout read: "+JSON.stringify(selectionWork));
  console.log("DECKLIST_SELECTION_READS",JSON.stringify(selectionWork));
  const headerWork=await p.evaluate(async()=>{
    const qa=window.__indicatorWorkQA,main=document.getElementById("listmain"),rail=document.getElementById("jump");
    const groups=[...document.getElementById("decklist-results").children].filter(el=>el.id.startsWith("sec-"));
    const first=rail.querySelector("[data-jump]:not([data-jump='Tokens'])");
    if(!first||groups.length<3||groups[0].id!=="sec-"+first.dataset.jump)throw Error("preamble fixture requires ordered actual groups");
    main.scrollTop=0;qa.select(first.dataset.jump);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(!(groups[0].getBoundingClientRect().top>main.getBoundingClientRect().top+8))throw Error("first group must be below scroll edge");
    let reads=0;
    const original=groups.map(el=>[el,Object.getOwnPropertyDescriptor(el,"getBoundingClientRect"),el.getBoundingClientRect]);
    for(const [el,,call] of original)Object.defineProperty(el,"getBoundingClientRect",{configurable:true,value:function(...args){reads++;return call.apply(this,args)}});
    function sample(legacy){qa.legacyHeaderScan=legacy;reads=0;qa.scan();return {reads,selected:rail.querySelector("[aria-current='true']").dataset.jump,top:main.scrollTop}}
    try{return {fast:sample(false),old:sample(true),restored:sample(false),target:first.dataset.jump,groupCount:groups.length}}
    finally{qa.legacyHeaderScan=false;for(const [el,d] of original){if(d)Object.defineProperty(el,"getBoundingClientRect",d);else delete el.getBoundingClientRect}}
  });
  assert(headerWork.fast.reads===1&&headerWork.restored.reads===1&&headerWork.old.reads>=headerWork.groupCount,
    "normal preamble scan must avoid offscreen group bounds: "+JSON.stringify(headerWork));
  for(const result of [headerWork.fast,headerWork.old,headerWork.restored]){
    assert.equal(result.top,0);assert.equal(result.selected,headerWork.target);
  }
  console.log("DECKLIST_PREAMBLE_READS",JSON.stringify(headerWork));
  const section=p.locator("#jump button[data-jump]:not([aria-current='true'])").first();
  const id=await section.getAttribute("data-jump");
  await section.evaluate(el=>el.click());
  await p.waitForFunction(section=>{
    const rail=document.getElementById("jump"),line=rail?.querySelector(".ec-jump-indicator"),active=rail?.querySelector("button.on");
    return line&&active?.dataset.jump===section&&Math.abs(line.getBoundingClientRect().left-active.getBoundingClientRect().left)<2;
  },id);
  assert.deepEqual(errors,[]);
  console.log("SCROLL_INDICATOR_BEHAVIOR_PASS",wk?"webkit":"chromium");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
