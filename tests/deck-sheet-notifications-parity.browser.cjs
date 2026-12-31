const assert=require("node:assert/strict"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const {loadNotificationTargets,cssRgb}=require("./support/visual-targets.cjs");
const selectedColor=cssRgb(loadNotificationTargets().selectedColor);
const tracker=(surface,phase,dy=0)=>surface.locator(".ec-pull-row").evaluate(async(el,{phase,dy})=>{
 const s=el.closest(".sheet"),bg=s.previousElementSibling;
 if(phase==="start") {
   const r=el.getBoundingClientRect();
   s.qaTouch={identifier:700,clientX:r.x+r.width/2,clientY:r.y+Math.min(10,r.height/2)};
 }
 const point={...s.qaTouch,clientY:s.qaTouch.clientY+dy};
 const event=new Event("touch"+phase,{bubbles:true,cancelable:true});
 Object.defineProperties(event,{touches:{value:/end|cancel/.test(phase)?[]:[point]},changedTouches:{value:[point]}});
 el.dispatchEvent(event);
 if(phase==="move"){
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const cs=getComputedStyle(s),matrix=new DOMMatrixReadOnly(cs.transform==="none"?undefined:cs.transform);
    const contour=s.querySelector(".ec-noncard-sheet-contour"),base=getComputedStyle(s,"::before");
    if(!matchMedia("(prefers-reduced-motion:reduce)").matches&&contour){
      const paint=getComputedStyle(contour),expectedAlpha=cs.getPropertyValue("--ec-glass-opacity").trim();
      if(paint.backgroundColor!==base.backgroundColor||paint.backgroundImage!==base.backgroundImage||base.visibility!=="hidden")throw Error("Moving material differs from resting tint/sheen: "+expectedAlpha);
      const chrome=s.querySelector(".sheet-chrome"),safe=parseFloat(getComputedStyle(chrome).paddingTop)||0;
      const top=new DOMMatrixReadOnly(paint.transform).m42,expected=-24+(24+safe)*Math.min(matrix.m42/110,1);
      if(Math.abs(top-expected)>.2)throw Error("Incorrect moving top safe-area trim");
    }
    return {y:Math.round(matrix.m42),clip:cs.clipPath,radius:s.querySelector(".ec-noncard-sheet-contour")?getComputedStyle(s.querySelector(".ec-noncard-sheet-contour")).borderTopLeftRadius:cs.borderTopLeftRadius,backdrop:Number(Number(getComputedStyle(bg).opacity).toFixed(2))};
 }
 if(phase==="end"&&!matchMedia("(prefers-reduced-motion:reduce)").matches){
   const timing=s.getAnimations()[0]?.effect?.getTiming();
   const backdropTiming=bg.getAnimations()[0]?.effect?.getTiming();
   return {timing,backdropTiming};
 }
 return phase==="cancel"?{transform:s.style.transition,backdrop:bg.style.transition,active:s.dataset.dismissing||""}:null;
},{phase,dy});
async function duration(surface,via){
 const result=await surface.evaluate(async(s,via)=>{
   const bg=s.previousElementSibling,close=s.querySelector("[data-a=closesheet]");
   const before=getComputedStyle(s,"::before");const restingColor=before.backgroundColor,restingSheen=before.backgroundImage;
   if(via==="click")close.click();
   if(s.isConnected&&s.dataset.dismissing&&s.dataset.nonCardMotion==="true"){
     const c=s.querySelector(".ec-noncard-sheet-contour"),paint=c?getComputedStyle(c):getComputedStyle(s,"::before");
     if(paint.backgroundColor!==restingColor||paint.backgroundImage!==restingSheen)throw Error("X exit changed resting material");
     if(c&&getComputedStyle(s,"::before").visibility!=="hidden")throw Error("X exit has two material planes");
   }
   const motion=node=>{const t=node.getAnimations()[0]?.effect?.getTiming();return t?{duration:t.duration,easing:t.easing,fill:t.fill}:null};
   return {pane:motion(s),scrim:motion(bg)};
 },via);
 await surface.waitFor({state:"detached"});
 return result;
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,height,installed] of [[320,568,false],[390,844,true],[667,360,true],[1440,900,false]]){
   const c=await browser.newContext({...((width>1000)?{hasTouch:true}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width,height},serviceWorkers:"block",reducedMotion:width===320?"reduce":"no-preference"});
   try{
    await useLocalLibrary(c,"Deck sheet motion fixture");
    if(installed)await c.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
    await c.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    const p=await c.newPage(),errs=[];p.on("pageerror",e=>errs.push(e.message));p.setDefaultTimeout(26000);
    await p.goto(host.base+"#/decks");
    const library=p.locator("#app > main.screen");await library.waitFor();
    if(installed)await p.evaluate(safe=>{document.documentElement.style.setProperty("--sat",safe+"px");document.documentElement.style.setProperty("--sab","22px")},height>500?48:18);
    await library.evaluate(e=>{window.qaLibrary=e;e.scrollTop=56});
    const under=()=>p.evaluate(()=>window.qaLibrary===document.querySelector("#app > main.screen"));
    const notice=p.getByRole("dialog",{name:"Notifications",exact:true});
    const openNotification=()=>p.locator(".notify-bell").tap();
    const style=surface=>surface.evaluate(s=>{
      const bg=s.previousElementSibling,mat=getComputedStyle(s,"::before"),st=getComputedStyle(s),bs=getComputedStyle(bg);
      const gripTop=Math.round(s.querySelector(".ec-pull-row").getBoundingClientRect().top-s.getBoundingClientRect().top);
      return {entry:st.animationName,entryScrim:bs.animationName,surfaceAlpha:st.getPropertyValue("--ec-glass-opacity").trim(),
       gripTop,backdrop:bs.backgroundColor,paint:mat.backgroundColor,filter:mat.backdropFilter||mat.webkitBackdropFilter||"",motion:s.dataset.sheetMotion};
    });
    // Compare independent from-rest pulls only after the real controller
    // finishes its return (including the contour and scrim cleanup).
    // A near-zero sampled matrix can precede CSS transition activation on
    // WebKit; starting there exercises intentional interruption, not parity.
    // Interrupted/reversed pulls remain covered by the existing pull suite.
    async function waitForRest(s){
      const el=await s.elementHandle();
      try{
        await s.page().waitForFunction(node=>{
          if(!node.isConnected||node.dataset.dismissing||node.classList.contains("sheet-dragging"))return false;
          const bg=node.previousElementSibling,contour=node.querySelector(".ec-noncard-sheet-contour");
          const finished=n=>!n.style.transition&&!n.style.transform&&n.getAnimations().every(a=>!a.pending&&(a.playState==="finished"||a.playState==="idle"));
          const t=getComputedStyle(node).transform;
          return finished(node)&&finished(bg)&&(!contour||finished(contour))&&!bg.style.opacity&&
            Math.abs(new DOMMatrixReadOnly(t==="none"?undefined:t).m42)<.1&&+getComputedStyle(bg).opacity>.99;
        },el);
      }finally{await el.dispose()}
    }
    async function samples(s){
      await waitForRest(s);
      await tracker(s,"start");
      const partial=await tracker(s,"move",20),rebound=await tracker(s,"cancel",20);
      assert.equal(rebound.active,"");
      await waitForRest(s);
      await tracker(s,"start");
      const pull=await tracker(s,"move",116);
      assert(await under());
      if(process.env.EC_DECK_MOTION_SHOTS){
        const key=s===notice?"notifications":s===imp?"import":s===scratch?"scratch":"scan";
        await s.page().screenshot({path:path.join(process.env.EC_DECK_MOTION_SHOTS,(wk?"webkit":"chromium")+"-"+width+"-"+key+".png")});
      }
      const closing=await tracker(s,"end",116);
      await s.waitFor({state:"detached"});
      return {partial,rebound,pull,closing};
    }
    const scratch=p.getByRole("dialog",{name:"Build from scratch",exact:true});
    const scan=p.getByRole("dialog",{name:"Scan a deck",exact:true});
    const imp=p.getByRole("dialog",{name:"Import Deck",exact:true});
    await openNotification();await notice.waitFor();
    // Exact selected-state target on the existing mandatory dual-engine
    // journey, in addition to the signed-in Notifications contract.
    const skin=await notice.locator(".notify-actions").evaluate(el=>({
      track:getComputedStyle(el).backgroundColor,
      buttons:[...el.querySelectorAll("button")].map(b=>{const s=getComputedStyle(b),r=b.getBoundingClientRect();return {
        text:b.textContent,w:r.width,h:r.height,bg:s.backgroundColor,border:s.borderTopWidth,selected:b.getAttribute("aria-pressed")==="true"
      }})
    }));
    assert.equal(skin.track,"rgb(31, 31, 31)");
    assert.deepEqual(skin.buttons.map(b=>b.text),["All","Unread"]);
    assert.deepEqual(skin.buttons.map(b=>b.selected),[true,false]);
    assert(skin.buttons.every(b=>b.w>=64&&b.h>=44&&b.border==="0px"&&b.bg===(b.selected?selectedColor:"rgba(0, 0, 0, 0)")),JSON.stringify(skin));
    const expectedStyle=await style(notice);
    assert.equal(expectedStyle.entry,"none");assert.equal(expectedStyle.entryScrim,"none");
    const expected=await samples(notice);
    if(width>320){assert(expected.pull.y>100&&expected.pull.y<116);assert.equal(expected.pull.y,110,"116px pull from fully settled origin");assert.equal(expected.partial.y,20,"short pull from fully settled origin");assert.equal(expected.pull.clip,"none");assert.equal(expected.pull.radius,"24px");assert(expected.pull.backdrop>.65&&expected.pull.backdrop<.8);assert.equal(expected.closing.timing.duration,320);assert.deepEqual(expected.closing.timing,expected.closing.backdropTiming)}
    await openNotification();await notice.waitFor();
    const expectedX=await duration(notice,"click");
    if(width>320)assert.deepEqual(expectedX.pane,{duration:270,easing:"cubic-bezier(0.22, 0.66, 0.32, 1)",fill:"both"});
    async function open(title){
      await p.getByRole("button",{name:"New Deck",exact:true}).tap();
      await p.getByRole("button",{name:new RegExp("^"+title)}).tap();
    }
    let utilityExpected; // Utility sheets share the new pull; card detail/viewer remain independent.
    for(const [title,s,newValue] of [["Build from scratch",scratch,"Scratch draft"],["Scan a deck",scan,"Scan draft"],["Import Deck",imp,"Commander\n1 Ghoulcaller Gisa\n\nDeck\n1 Sol Ring"]]){
      await open(title);await s.waitFor();
      assert(await under(),"same original Library element beneath the sheet");
      const input=title==="Scan a deck"?null:s.locator(title==="Import Deck"?"#ptext":"#ndname");
      if(input){await input.fill(newValue);await input.blur()}
      else assert.equal(await s.locator("#ndname,#ndgo").count(),0);
      // Existing Notifications has its own approved .75/8px stationary material;
      // the excluded deck-creation surfaces have always retained .74/12px.
      assert.equal(await s.getAttribute("data-non-card-motion"),"true");
      assert.deepEqual(await style(s),{...expectedStyle,surfaceAlpha:".74",paint:"rgba(16, 18, 20, 0.74)",filter:"blur(12px) saturate(1.14)"},"preserve the actual original deck sheet material and opening");
      const got=await samples(s);
      if(width>320){
        assert.equal(got.pull.y,expected.pull.y);assert.equal(got.pull.clip,"none");
        assert.equal(got.pull.backdrop,expected.pull.backdrop);assert.equal(got.closing.timing.duration,320);
        assert.deepEqual(got.closing.timing,got.closing.backdropTiming);
        assert.match(got.rebound.transform,/transform 270ms/);
        assert.equal(got.partial.y,expected.partial.y);assert.equal(got.partial.backdrop,expected.partial.backdrop);
      }
      if(utilityExpected)assert.deepEqual(got,utilityExpected,title+" shares utility pull, fade, release and rebound");
      else utilityExpected=got;
      if(title==="Import Deck")await p.waitForURL("**/#/decks");
      assert(await under());
      await open(title);await s.waitFor();if(input)assert.equal(await input.inputValue(),newValue);
      else assert.equal(await s.locator("#ndname,#ndgo").count(),0);
      assert.deepEqual(await duration(s,"click"),expectedX,title+" X must use Notifications exit");
      if(title==="Import Deck")await p.waitForURL("**/#/decks");
      assert(await under(),"close must not repaint the revealed Library");
    }
    await open("Import Deck");await p.waitForURL("**/#/import");await imp.waitFor();
    await p.goBack();await imp.waitFor({state:"detached"});assert(await under());
    await p.goForward();await imp.waitFor();
    assert.match(await imp.locator("#ptext").inputValue(),/Ghoulcaller Gisa/);
    const deep=await c.newPage();deep.on("pageerror",e=>errs.push(e.message));
    await deep.goto(host.base+"#/paste");
    const direct=deep.getByRole("dialog",{name:"Import Deck",exact:true});
    await direct.waitFor();
    assert.equal(await deep.locator("#app > main.decks-screen").count(),1);
    assert.equal(await deep.locator("#ptext").count(),1);
    await deep.getByRole("button",{name:"Close Import Deck",exact:true}).tap();
    await direct.waitFor({state:"detached"});
    await deep.waitForURL("**/#/decks");
    assert.equal(await deep.locator("#app > main.decks-screen").count(),1);
    await deep.close();
    assert.deepEqual(errs,[]);
    console.log(wk?"webkit":"chromium",width,height,"matching actual Notifications opening, pull, clipping, backdrop, rebound and X; intact route, draft and underlying DOM PASS");
   }finally{await c.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
