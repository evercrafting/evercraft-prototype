// Settings → About: the empty diagnostic report (#settings-diagnostics.ptext[hidden]) must stay
// hidden until the clipboard fallback reveals it. .ptext{display:block} overrides the UA [hidden] rule,
// which previously rendered an empty ~190px textarea between "Copy Diagnostics" and "Support & legal".
// Run: node tests/settings-diagnostics-hidden.browser.cjs            (Desktop Chromium 1440x900 + Android Chromium 412x915)
//      node tests/settings-diagnostics-hidden.browser.cjs webkit     (iPhone WebKit 390x844)
const assert=require("node:assert/strict");
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.argv[2]==="webkit"||process.env.EVERCRAFT_QA_ENGINE==="webkit"?"webkit":"chromium";
const profiles=engine==="webkit"
  ?[{name:"iPhone WebKit 390x844",viewport:{width:390,height:844},isMobile:true,hasTouch:true}]
  :[{name:"Desktop Chromium 1440x900",viewport:{width:1440,height:900}},
    {name:"Android Chromium 412x915",viewport:{width:412,height:915},isMobile:true,hasTouch:true}];
const state=page=>page.locator("#settings-diagnostics").evaluate(el=>{
  const r=el.getBoundingClientRect();
  return {hidden:el.hidden,display:getComputedStyle(el).display,height:r.height,width:r.width};
});
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(engine==="webkit"?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT})
    :chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{for(const profile of profiles){
    const {name,...options}=profile;
    const ctx=await browser.newContext({...options,serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"QA",{});
    await ctx.addInitScript(()=>{
      window.qaClipboard=null;
      Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{
        if(window.qaClipboardFails)throw new DOMException("Write permission denied","NotAllowedError");
        window.qaClipboard=text;
      }}});
    });
    await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
    page.setDefaultTimeout(15000);

    // Initial state: hidden attribute set, not rendered, no empty box.
    await page.goto(host.base+"#/settings/about");
    await page.getByRole("button",{name:"Copy Diagnostics"}).waitFor();
    const initial=await state(page);
    assert.equal(initial.hidden,true,name+": #settings-diagnostics starts with hidden set");
    assert.equal(initial.display,"none",name+": hidden #settings-diagnostics must compute display:none, got "+initial.display);
    assert.equal(initial.height,0,name+": hidden #settings-diagnostics must have 0 height, got "+initial.height);
    assert.equal(await page.locator("#settings-diagnostics").isVisible(),false,name+": hidden report is not visible");
    const copyBox=await page.getByRole("button",{name:"Copy Diagnostics"}).boundingBox();
    const support=page.getByText("Support & legal",{exact:true});
    const supportBox=await support.boundingBox();
    assert(copyBox&&supportBox,name+": Copy Diagnostics and Support & legal are laid out");
    const gap=supportBox.y-(copyBox.y+copyBox.height);
    assert(gap<120,name+": no empty textarea between Copy Diagnostics and Support & legal (gap "+Math.round(gap)+"px)");

    // Successful copy keeps the report hidden.
    await page.getByRole("button",{name:"Copy Diagnostics"}).click();
    await page.waitForFunction(()=>window.qaClipboard?.includes("Active worker:"));
    const copied=await state(page);
    assert.equal(copied.hidden,true,name+": successful copy leaves the report hidden");
    assert.equal(copied.display,"none",name+": successful copy leaves display:none");

    // Clipboard fallback reveals the report with the normal .ptext layout.
    await page.evaluate(()=>{window.qaClipboardFails=true});
    assert.equal((await state(page)).display,"none",name+": report stays hidden after a successful copy");
    await page.getByRole("button",{name:"Copy Diagnostics"}).click();
    await page.waitForFunction(()=>{const el=document.getElementById("settings-diagnostics");return el&&!el.hidden&&el.value.includes("Active worker:")});
    const revealed=await state(page);
    assert.equal(revealed.hidden,false,name+": clipboard fallback removes hidden");
    assert.notEqual(revealed.display,"none",name+": revealed report is displayed");
    assert.equal(revealed.display,"block",name+": revealed report keeps block layout, got "+revealed.display);
    assert(revealed.height>=80,name+": revealed report has its normal height, got "+revealed.height);
    assert(revealed.width>0,name+": revealed report has width");
    assert.equal(await page.locator("#settings-diagnostics").isVisible(),true,name+": revealed report is visible");
    assert.deepEqual(errors,[],name+": no page or console errors");
    console.log(name,"Settings diagnostics hidden/revealed PASS",JSON.stringify({initial,revealed,gap:Math.round(gap)}));
    await ctx.close();
  }}finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
