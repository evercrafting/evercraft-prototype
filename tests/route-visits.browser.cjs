const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,
    args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
  try{
    const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Route visit QA");
    await context.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    const page=await context.newPage();page.setDefaultTimeout(17000);
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    const hash=()=>page.evaluate(()=>location.hash),historySize=()=>page.evaluate(()=>history.length);
    const pane=()=>page.locator("#app > main.screen");
    const top=()=>pane().evaluate(node=>node.scrollTop);
    const scroll=value=>pane().evaluate((node,value)=>{node.scrollTop=value;return node.scrollTop;},value);
    const expectHash=async expected=>{await page.waitForFunction(h=>location.hash===h,expected);await pane().waitFor();};
    const nativeBack=()=>page.evaluate(()=>history.back());
    const nativeForward=()=>page.evaluate(()=>history.forward());
    const dock=async key=>{
      await page.locator('#capnav.tabs a[href="#/'+key+'"]').evaluate(link=>link.click());
      await expectHash("#/"+key);
    };
    const regular=async url=>{
      await page.locator('#app a[href="'+url+'"]').first().evaluate(link=>link.click());
      await expectHash(url);
    };
    const swipe=(dx=120,dy=5)=>{
      // Real browser touch-event dispatch to the visible pane; the physical OS
      // edge is intentionally not simulated by the web test.
      return page.evaluate(({dx,dy})=>{
        const pane=document.querySelector("#app > main.screen");
        const target=document.querySelector(".sheet")||pane;
        const touch=(x,y)=>({identifier:41,target,clientX:x,clientY:y,screenX:x,screenY:y,pageX:x,pageY:y});
        const send=(name,touches,changedTouches)=>{
          // Playwright WebKit does not expose a constructible Touch.
          const event=new Event(name,{bubbles:true,cancelable:true});
          Object.defineProperties(event,{touches:{value:touches},targetTouches:{value:touches},
            changedTouches:{value:changedTouches}});
          target.dispatchEvent(event);
        };
        const start=touch(32,220),middle=touch(32+dx/2,220+dy/2),end=touch(32+dx,220+dy);
        send("touchstart",[start],[start]);send("touchmove",[middle],[middle]);send("touchend",[],[end]);
      },{dx,dy});
    };
    await page.goto(host.base+"#/home");
    await page.locator("#home-title").waitFor();
    const homeTop=await scroll(240);assert(homeTop>100);
    const initial=await historySize();
    await dock("decks");await page.locator(".deck-library-label").waitFor();
    const deckOffset=await scroll(130);
    assert(deckOffset>50,"fixture has a second independently scrollable tab");
    for(let i=0;i<9;i++){
      await dock("cards");await page.locator(".directory-page").waitFor();
      await dock("tools");await page.locator(".tools-hero").waitFor();
      await dock("home");assert.equal(await top(),homeTop);
      await dock("decks");assert.equal(await top(),deckOffset);
    }
    assert.equal(await historySize(),initial,"36 tab switches add no history");
    await page.evaluate(()=>{
      for(const key of ["home","cards","tools","home","decks"]){
        document.querySelector('#capnav.tabs a[href="#/'+key+'"]').click();
      }
    });
    await expectHash("#/decks");assert.equal(await top(),deckOffset);
    // Main root owns no internal predecessor. The OS and browser still own
    // the outer edge and can leave the application by their normal controls.
    await swipe();assert.equal(await hash(),"#/decks");
    await dock("decks");assert.equal(await top(),0,"selected tab scrolls to top");
    const parentOffset=await scroll(113);
    const deckHref=await page.locator('#app a[href^="#/list/"]').first().getAttribute("href");
    assert(deckHref);
    await regular(deckHref);await page.locator("#listmain").waitFor();
    assert.equal(await top(),0,"fresh detail starts at top");
    const listHref=deckHref;
    const listOffset=await scroll(136);assert(listOffset>50);
    await swipe(32,120);assert.equal(await hash(),listHref,"vertical scroll is not Back");
    const analysisHref=deckHref.replace("/list/","/analysis/");
    await page.locator('#capnav a[href="'+analysisHref+'"]').evaluate(link=>link.click());
    await expectHash(analysisHref);assert.equal(await top(),0);
    const analysisOffset=await scroll(135);
    await page.locator('#capnav a[href="'+listHref+'"]').evaluate(link=>link.click());
    await expectHash(listHref);assert.equal(await top(),listOffset);
    await page.locator('#capnav a[href="'+analysisHref+'"]').evaluate(link=>link.click());
    await expectHash(analysisHref);assert.equal(await top(),analysisOffset);
    await page.locator('#capnav a[href="'+listHref+'"]').evaluate(link=>link.click());
    await expectHash(listHref);assert.equal(await top(),listOffset);
    assert.equal(await historySize(),initial+1,"workspace views are not extra browser entries");
    // The unified Decklist search release moved Advanced Search into options.
    // Exercise the actual current overlay path without reintroducing an old button.
    await page.getByRole("button",{name:"Decklist options",exact:true}).evaluate(button=>button.click());
    await page.getByRole("button",{name:"Advanced Search",exact:true}).evaluate(button=>button.click());
    await page.locator(".adder").waitFor();
    await nativeBack();
    await page.locator(".adder").waitFor({state:"detached"});
    assert.equal(await hash(),listHref);assert.equal(await top(),listOffset);
    await swipe();
    await expectHash("#/decks");assert.equal(await top(),parentOffset);
    await nativeForward();
    await expectHash(listHref);assert.equal(await top(),listOffset,"browser Forward still restores the visit");
    await nativeBack();await expectHash("#/decks");assert.equal(await top(),parentOffset);
    await page.locator('[data-dmore]').first().evaluate(button=>button.click());
    await page.locator(".sheet").waitFor();await swipe();
    await page.locator(".sheet").waitFor({state:"detached"});
    assert.equal(await hash(),"#/decks");assert.equal(await top(),parentOffset);
    // Opening the same detail with a new explicit tap is fresh, not Back.
    await regular(deckHref);assert.equal(await top(),0);
    await page.locator('.lay-card').first().evaluate(button=>button.click());
    await page.locator(".viewer").waitFor();
    await page.locator('.viewer').getByText("Change printing", { exact: true }).first().evaluate(button=>button.click());
    await page.locator(".sheet").waitFor();
    const beforeOverlayBack=await historySize();
    await nativeBack();
    await page.locator(".sheet").waitFor({state:"detached"});
    await expectHash(deckHref);
    assert.equal(await historySize(),beforeOverlayBack,"native Back dismissed an ordinary sheet without a new entry");
    assert.equal(await page.locator('header.bar [data-a="drawer"]').count(),0);
    await swipe();await expectHash("#/decks");
    await page.locator('[data-a="drawer"]').first().evaluate(button=>button.click());
    await page.locator(".drawer").waitFor();await nativeBack();
    await page.locator(".drawer").waitFor({state:"detached"});
    assert.equal(await hash(),"#/decks");
    await swipe();assert.equal(await hash(),"#/decks");
    await page.locator('#capnav button[data-a="explore"]').evaluate(button=>button.click());
    await page.locator("#explore-layer").waitFor();
    await page.locator('#explore-layer a[href="#/new"]').evaluate(link=>link.click());
    await expectHash("#/new");
    const releasesLength=await historySize();
    await page.locator('[data-magic-tab="precons"]').evaluate(link=>link.click());
    await expectHash("#/new/precons");
    await page.locator('[data-magic-tab="sl"]').evaluate(link=>link.click());
    await expectHash("#/new/sl");
    assert.equal(await historySize(),releasesLength,"New Releases category filters do not push history");
    await nativeBack();await expectHash("#/decks");assert.equal(await top(),parentOffset);
    // Drive 32 meaningful routes through the browser's normal fragment entries.
    // Neither a rapid sequence nor the app-owned root boundary should replay a tab.
    const stack=["#/decks"];
    for(let i=0;i<32;i++){
      const path=["#/profile","#/settings","#/guide/brackets","#/tools/ask"][i%4];
      await page.evaluate(path=>{location.hash=path;},path);
      await expectHash(path);
      stack.push(path);
    }
    const full=await historySize();
    for(let i=stack.length-2;i>=0;i--){
      await swipe();
      await expectHash(stack[i]);
    }
    await swipe();
    assert.equal(await hash(),"#/decks");
    assert.equal(await historySize(),full,"Back never pushes another page");
    // A global editor visited from Decks must not replace the Decks tab's
    // remembered workspace. This used to replay Edit Profile from Home.
    await page.evaluate(()=>{location.hash="#/profile/edit";});
    await expectHash("#/profile/edit");
    await page.evaluate(()=>{location.hash="#/home";});
    await expectHash("#/home");
    await dock("decks");
    assert.equal(await top(),parentOffset);

    assert.deepEqual(errors,[]);
    console.log((wk?"WebKit iPhone":"Chromium Pixel")+": 36 tab swaps, 5 immediate swaps, 32 meaningful visits, exact scroll and overlay-first gestures PASS");
  }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
