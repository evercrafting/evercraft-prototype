const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const mode=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||320);
const editorOnly=process.env.EVERCRAFT_SEARCH_SCOPE==="editor";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (mode==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[mode==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:800},reducedMotion:"reduce",serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Field QA");
  await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
  await ctx.addInitScript(()=>{
    const viewport=new EventTarget();
    viewport.height=window.visualViewport?.height||window.innerHeight;
    viewport.offsetTop=0;viewport.scale=1;
    Object.defineProperty(window,"visualViewport",{configurable:true,value:viewport});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  let benchmark;
  const visit=(route)=>page.goto(host.base+route,{waitUntil:"domcontentloaded"});
  const draw=input=>input.evaluate(el=>{
    const w=el.closest(".directory-search")||el.closest(".search");
    const local=el.closest(".search"),icon=local.querySelector("svg");
    const field=getComputedStyle(el),outer=getComputedStyle(w),inner=getComputedStyle(local);
    const standardPlaceholder=getComputedStyle(el,"::placeholder").color;
    const webkitPlaceholder=getComputedStyle(el,"::-webkit-input-placeholder").color;
    // Safari may report the host input color for the standard pseudo. Require
    // the actual computed color from its supported placeholder pseudo instead.
    const placeholder=standardPlaceholder===field.color&&webkitPlaceholder!==field.color?webkitPlaceholder:standardPlaceholder;
    const position=node=>{
      const r=node.getBoundingClientRect();
      return [r.x,r.y,r.width,r.height].map(x=>Math.round(x*10)/10);
    };
    return {offsets:[position(w),position(el),position(icon)],focus:el===document.activeElement,
      font:field.fontSize,border:outer.borderColor,width:outer.borderWidth,style:outer.outlineStyle,
      fill:outer.backgroundColor,material:outer.backgroundImage,radius:outer.borderRadius,
      placeholder,hostInk:field.color,placeholderToken:field.getPropertyValue("--ec-search-placeholder").trim(),
      color:outer.outlineColor,outerWidth:outer.outlineWidth,inner:outline(local!==w?inner:field),
      iconCenter:position(icon)[1]+position(icon)[3]/2,
      inputCenter:position(el)[1]+position(el)[3]/2};
    function outline(s){return [s.outlineStyle,s.boxShadow]}
  });
  const expectedPlaceholder="rgb(197, 200, 208)";
  async function verifiedPlaceholder(input,skin){
    assert.equal(skin.placeholderToken,"#c5c8d0","Search inherits the approved placeholder token");
    if(mode!=="webkit"||skin.placeholder!==skin.hostInk){
      assert.equal(skin.placeholder,expectedPlaceholder,"Computed placeholder paint");
      return skin.placeholder;
    }
    // WebKit's computed pseudo-element query returns the host input ink for
    // both standard and prefixed placeholder selectors. Verify actual painted
    // glyph pixels rather than accepting the host color or dropping the check.
    assert.equal(await input.inputValue(),"","Placeholder paint requires the actual empty field");
    const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
    const png=PNG.sync.read(await input.screenshot({animations:"disabled",caret:"hide",scale:"device"}));
    let desired=0,host=0;
    for(let i=0;i<png.data.length;i+=4){
      const [r,g,b,a]=png.data.subarray(i,i+4);
      if(a<250)continue;
      if(Math.max(Math.abs(r-197),Math.abs(g-200),Math.abs(b-208))<=6)desired++;
      if(Math.max(Math.abs(r-243),Math.abs(g-239),Math.abs(b-231))<=6)host++;
    }
    assert(desired>=3&&desired>host,"Actual WebKit placeholder glyphs use the approved tone: "+JSON.stringify({id:await input.getAttribute("id"),desired,host,size:[png.width,png.height]}));
    console.log("WebKit placeholder rendered paint PASS",await input.getAttribute("id"),desired,host);
    return expectedPlaceholder;
  }
  async function touch(input,{icon=false,keyboard=true}={}){
    await input.waitFor();
    await input.evaluate(el=>el.scrollIntoView({block:"nearest"}));
    const before=await draw(input);
    const beforePlaceholder=await verifiedPlaceholder(input,before);
    const target=icon?input.locator("xpath=ancestor::*[contains(concat(' ',normalize-space(@class),' '),' search ')][1]").locator("svg").first():input;
    await target.tap();
    const after=await draw(input);
    assert(after.focus,"One tap activates the real search input");
    assert.equal(after.style,"none","Touch does not draw a second border");
    assert.deepEqual(after.inner,["none","none"]);
    assert.deepEqual(after.offsets,before.offsets,"No moving field, icon or text on activation");
    assert.equal(after.font,"16px","The actual text meets the iOS zoom threshold");
    assert.equal(after.border,before.border,"The charcoal border does not brighten on touch");
    assert.equal(after.width,before.width);
    assert.deepEqual([after.fill,after.material],[before.fill,before.material],"Normal focus does not alter the surface's optical treatment");
    const afterPlaceholder=await verifiedPlaceholder(input,after);
    assert.equal(afterPlaceholder,beforePlaceholder,"Placeholder paint survives touch focus");
    const skin=[after.fill,after.material,after.border,after.width,after.radius,afterPlaceholder];
    assert.deepEqual([after.fill,after.border,after.width,after.radius,afterPlaceholder],
      ["rgb(31, 31, 31)","rgba(0, 0, 0, 0)","1px","14px",expectedPlaceholder],
      "Approved tonal skin must match across existing search controls");
    if(!benchmark)benchmark=skin;
    else assert.deepEqual(skin,benchmark,"The installed field reuses the exact shared tonal skin");
    assert(Math.abs(after.inputCenter-after.iconCenter)<1,"Search icon and field share a centerline");
    await page.keyboard.type("Sol");
    assert.equal(await input.inputValue(),"Sol");
    await input.fill("");
    await input.tap();
    assert.deepEqual((await draw(input)).offsets,before.offsets);
    if(keyboard){
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      const tab=await draw(input);
      assert(tab.focus,"Keyboard navigation returns to the search field");
      assert.equal(tab.inner[0],"none","Keyboard still has only one focus indicator");
      assert.deepEqual([tab.style,tab.outerWidth,tab.color],["solid","2px",new URL(page.url()).hash.startsWith("#/list/")?"rgb(142, 194, 230)":"rgb(222, 223, 225)"]);
      assert.deepEqual(tab.offsets,before.offsets,"Keyboard focus changes styling without changing geometry");
      await input.tap();
      assert.equal((await draw(input)).style,"none","A subsequent tap returns to touch presentation");
    }
  }
  async function checkHeaderWhileTyping(field){
    const row=page.locator("#app > .bar .bar-row");
    const headerState=()=>row.evaluate(el=>{
      const frost=document.querySelector(".primary-header-frost"),r=el.getBoundingClientRect();
      const controls=[...el.querySelectorAll(".brand,.brand img,.notify-bell,.avbtn,.ib")];
      return {row:[r.x,r.y,r.width,r.height],frost:frost&&getComputedStyle(frost).backdropFilter,
        transform:getComputedStyle(el).transform, sharp:controls.every(node=>{
          const css=getComputedStyle(node);return css.filter==="none"&&css.backdropFilter==="none";
        }),count:controls.length};
    });
    const reshape=(cut,offset=0,scale=1)=>page.evaluate(async ({cut,offset,scale})=>{
      visualViewport.height=document.documentElement.clientHeight-cut;
      visualViewport.offsetTop=offset;visualViewport.scale=scale;
      visualViewport.dispatchEvent(new Event("resize"));
      visualViewport.dispatchEvent(new Event("scroll"));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    },{cut,offset,scale});
    await field.tap();
    await reshape(48);
    const resting=await headerState();
    assert(resting.sharp&&resting.count>=5&&resting.frost?.includes("blur"));
    assert.equal(resting.transform,"none","Toolbar movement is not a software keyboard");
    await reshape(340,19,1.25);
    assert.equal((await headerState()).transform,"none","Zoom is not a software keyboard");
    await reshape(340,19);
    const raised=await headerState();
    assert(raised.sharp&&raised.transform!=="none","Foreground controls get independent composition during the simulated soft keyboard");
    assert.deepEqual(raised.row,resting.row,"Keyboard and viewport pan cannot move header controls");
    assert.equal(raised.frost,resting.frost,"Background frost remains live while typing");
    await reshape(0);
    assert.equal((await headerState()).transform,"none","Keyboard dismiss retires its temporary compositor layer");
  }
  if(editorOnly){
    await visit("#/cards");
    const ref=page.locator("#cq");
    await ref.waitFor();
    const skin=await draw(ref);
    benchmark=[skin.fill,skin.material,skin.border,skin.width,skin.radius,await verifiedPlaceholder(ref,skin)];
    assert.deepEqual([skin.fill,skin.border,skin.width,skin.radius],
      ["rgb(31, 31, 31)","rgba(0, 0, 0, 0)","1px","14px"]);
    assert.equal(await ref.evaluate(el=>getComputedStyle(el.closest(".search")).getPropertyValue("--ec-search-placeholder").trim()),"#c5c8d0");
  } else {
  await visit("#/cards");
  const directory=page.locator("#cq");
  await touch(directory,{icon:true});
  await checkHeaderWhileTyping(directory);
  if(process.env.EVERCRAFT_SEARCH_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_SEARCH_SCREEN});
  await directory.fill("Sol");
  await page.keyboard.press("Enter");
  assert.equal(await directory.inputValue(),"Sol","The mobile Search key retains the current query");
  assert(!(await directory.evaluate(el=>el===document.activeElement)),"Mobile Search dismisses the keyboard without changing the route");
  assert(/#\/cards$/.test(page.url()));
  await directory.tap();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  assert(await directory.evaluate(el=>el===document.activeElement),"Desktop-style keyboard navigation retains focused typing");

  await visit("#/new");
  await touch(page.locator("#cq"),{icon:true});
  await checkHeaderWhileTyping(page.locator("#cq"));
  await visit("#/decks");
  const field=page.locator("#dq");
  assert(await field.isEnabled(),"Library search is visible and enabled without expanding a control");
  await touch(field,{icon:true});
  }
  await visit("#/list/gisa");
  const find=page.locator("#deck-quick-query");
  assert.equal(await page.locator("#listmain input[type=search]").count(),1);
  await page.locator("#deck-search-mode").selectOption("find");
  await touch(find,{});
  await page.keyboard.press("Escape");
  const title=page.locator(".decklist-title-text");
  const name=await title.innerText();
  await title.tap();
  assert(await title.evaluate(el=>el.isContentEditable&&el===document.activeElement&&getComputedStyle(el).outlineStyle==="none"),
    "The existing title opens its native inline caret without a second input or outline");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Unsaved name");
  await page.keyboard.press("Escape");
  assert.equal(await title.innerText(),name,"Cancelling leaves the saved title unchanged");
  assert.equal(await title.getAttribute("contenteditable"),null);
  await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await page.getByRole("button",{name:"Advanced Search",exact:true}).tap();
  await page.getByRole("dialog",{name:"Add cards"}).waitFor();
  await touch(page.locator("#aq"),{icon:true});
  await page.keyboard.press("Escape");
  await page.getByRole("dialog",{name:"Add cards"}).waitFor({state:"detached"});
  if(!editorOnly){await visit("#/tools/scan");await touch(page.locator("#rq"),{icon:true});}
  assert.deepEqual(errors,[]);
  console.log(mode,width,(editorOnly?"Reference skin, Decklist and Add Cards":"Directory, New Releases, Library, Decklist, Add Cards and Price Scanner")+" pointer/keyboard search focus, caret, geometry and activation: PASS");
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
