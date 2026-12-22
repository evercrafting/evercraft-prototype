// Decklist card three-dot button opens a compact Apple-style context menu anchored beside the
// button instead of a full-width bottom sheet: sized to its options, Decklist slightly dimmed
// behind, quick scale-in from the button and scale-out back, closes on an outside tap, stays on
// screen near edges (flips above), keeps every option and its behavior, instant with Reduce Motion.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const saved={id:"quick",kind:"sample",name:"Card menu QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"sol-ring":1,dispatch:1,plains:97},
  pr:{},status:"complete",newAt:{},tests:[],runs:[],notes:[],opened:1,created:1,edited:1,target:3};
const base=process.env.EVERCRAFT_TEST_URL;
(async()=>{
  const host=base?{base,close:async()=>{}}:await serveHomeScreen(()=>process.cwd());
  const origin=new URL(host.base).origin;
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const results=[];
  try{
    for(const motion of ["no-preference","reduce"]){
      const ctx=await browser.newContext({...(wk?devices["iPhone 13"]:devices["Pixel 7"]),serviceWorkers:"block",reducedMotion:motion});
      try{
        await useLocalLibrary(ctx,"Card menu QA",{decks:{quick:saved}});
        await ctx.route(url=>url.origin!==origin,route=>route.abort());
        const page=await ctx.newPage(),errors=[];
        page.on("pageerror",e=>errors.push(e.message));
        page.setDefaultTimeout(12000);
        await page.goto(host.base+"#/list/quick");
        const menu=page.locator(".deck-card-actions");
        const state=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.quick);
        const dot=name=>page.getByRole("button",{name:"Card actions for "+name,exact:true}).first();
        // Boot may replace the initial Decklist while local policy/data resolves.
        // Re-resolve only a detached setup element; all interaction assertions stay strict.
        const scrollToCard=async locator=>{
          for(let attempt=0;attempt<3;attempt++){
            await locator.waitFor();
            try{await locator.scrollIntoViewIfNeeded();return}
            catch(error){if(attempt===2||!/not attached to the DOM/.test(error.message))throw error}
          }
        };
        const geometry=()=>page.evaluate(()=>{
          const m=document.querySelector(".deck-card-actions");if(!m)return null;
          const r=m.getBoundingClientRect(),dock=document.getElementById("dock")?.getBoundingClientRect();
          const m2=new DOMMatrixReadOnly(getComputedStyle(m).transform);
          return {menu:m.classList.contains("deck-card-menu"),sheetMotion:m.dataset.sheetMotion||null,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,
            place:m.dataset.menuPlacement,origin:m.style.transformOrigin,scale:m2.a,anims:m.getAnimations().length,
            radius:getComputedStyle(m).borderTopLeftRadius,chrome:m.querySelectorAll(".ec-pull-row,.ec-sheet-close,.ec-card-quick-heading").length,
            scrim:(()=>{const s=getComputedStyle(m.previousElementSibling).backgroundColor;const a=s.match(/[\d.]+/g)||[];return a.length>3?+a[3]:1})(),
            items:[...m.querySelectorAll(".ec-card-quick-action")].map(b=>b.textContent.trim()),
            vw:innerWidth,vh:innerHeight,dockTop:dock&&dock.height?dock.top:innerHeight};
        });
        const sampleScale=ms=>page.evaluate(ms=>new Promise(res=>{const o=[],t0=performance.now();const tick=()=>{const m=document.querySelector(".deck-card-actions");if(m)o.push(new DOMMatrixReadOnly(getComputedStyle(m).transform).a);if(performance.now()-t0<ms)requestAnimationFrame(tick);else res(o)};tick();}),ms);

        // 1. Anchored compact menu from the three-dot button, scaling in from the button.
        const sol=dot("Sol Ring");
        await scrollToCard(sol);await page.waitForTimeout(300);
        const solBox=await sol.boundingBox();
        await sol.tap();
        const scales=await sampleScale(320);
        await menu.waitFor();await page.waitForTimeout(300);
        const g=await geometry();
        assert(g.menu,"Decklist card actions open as the anchored menu");
        assert.equal(g.sheetMotion,null,"no bottom-sheet motion");
        assert.equal(g.chrome,0,"no sheet grip, close button or header");
        assert(g.w<g.vw*0.8&&g.h<220,"compact, sized to its options "+JSON.stringify(g));
        assert.equal(g.radius,"16px");
        assert(g.scrim>0&&g.scrim<=0.45,"Decklist stays visible behind a slight dim: "+g.scrim);
        assert.deepEqual(g.items,["Change printing or finish","Protect card","Remove from deck"]);
        assert.equal(g.place,"below");
        assert(g.y>=solBox.y+solBox.height&&g.y<=solBox.y+solBox.height+12,"menu opens just below the tapped button "+JSON.stringify({g,solBox}));
        assert(g.x>=0&&g.right<=g.vw,"menu stays inside the screen horizontally");
        assert(Math.abs(parseFloat(g.origin)-Math.max(0,Math.min(g.w,solBox.x+solBox.width/2-g.x)))<=2,"scale origin is the tapped button: "+g.origin);
        if(motion==="reduce")assert(scales.every(s=>Math.abs(s-1)<0.001),"Reduce Motion shows the menu instantly "+scales);
        else assert(scales.some(s=>s<0.97),"menu scales in "+scales);

        // 2. Outside tap closes with a matching scale-out and restores focus to the button.
        const before=await geometry();
        // Begin observing before the click so slow runner frames cannot miss a brief exit.
        await page.evaluate(()=>{
          window.__menuExitEvidence=[];
          const original=Element.prototype.animate;
          window.__restoreMenuAnimate=()=>{Element.prototype.animate=original};
          Element.prototype.animate=function(...args){
            const animation=original.apply(this,args);
            if(this.matches(".deck-card-menu[data-dismissing]")){
              window.__menuExitEvidence.push({frames:animation.effect.getKeyframes(),duration:animation.effect.getTiming().duration});
            }
            return animation;
          };
        });
        const exitSamples=sampleScale(320);
        await page.mouse.click(before.vw-4,before.bottom+90);
        const exit=await exitSamples;
        await page.waitForTimeout(400);
        assert.equal(await menu.count(),0,"outside tap closes the menu");
        const exitEffects=await page.evaluate(()=>{window.__restoreMenuAnimate();return window.__menuExitEvidence});
        if(motion!=="reduce"){
          assert.equal(exitEffects.length,1,"one real menu exit animation");
          assert(exitEffects[0].duration>0&&exitEffects[0].frames.at(-1).transform==="scale(.55)"||exitEffects[0].duration>0&&exitEffects[0].frames.at(-1).transform==="scale(0.55)","menu exit effect scales to .55 "+JSON.stringify({exit,exitEffects}));
          assert.equal(Number(exitEffects[0].frames.at(-1).opacity),0);
        }else assert.equal(exitEffects.length,0,"reduced motion dismisses immediately");
        assert(await sol.evaluate(el=>el===document.activeElement),"focus returns to the three-dot button");

        // Reopen other cards and action counts: the phone lane does not jump.
        const dispatch=dot("Dispatch");
        await dispatch.scrollIntoViewIfNeeded();
        const otherBox=await dispatch.boundingBox();
        await dispatch.tap();await menu.waitFor();await page.waitForTimeout(320);
        const other=await geometry();
        assert(Math.abs(other.x-g.x)<=1&&Math.abs(other.w-g.w)<=1,"same horizontal lane across cards "+JSON.stringify({g,other}));
        assert(await dispatch.boundingBox().then(box=>Math.abs(box.y-otherBox.y)<=1),"opening does not shift the card");
        await page.keyboard.press("Escape");await menu.waitFor({state:"detached"});
        await dispatch.tap();await menu.waitFor();await page.waitForTimeout(320);
        const repeated=await geometry();
        assert(Math.abs(repeated.x-other.x)<=1&&Math.abs(repeated.y-other.y)<=1,"same card reopens at same position");
        await page.keyboard.press("Escape");await menu.waitFor({state:"detached"});

        // 3. Near the bottom edge the menu flips above the button and stays clear of the dock.
        const plains=dot("Plains");
        const vh=page.viewportSize().height;
        for(let i=0;i<30;i++){
          const b=await plains.boundingBox();
          if(b.y>vh-200&&b.y<vh-60)break;
          await page.mouse.move(200,400);await page.mouse.wheel(0,b.y-(vh-150));await page.waitForTimeout(250);
        }
        const pb=await plains.boundingBox();
        assert(pb.y>vh-220,"test places the button near the bottom edge "+pb.y);
        await plains.tap();await menu.waitFor();await page.waitForTimeout(320);
        const e=await geometry();
        assert.equal(e.place,"above","menu flips above a button near the bottom");
        assert(e.bottom<=pb.y+1,"menu sits above the button "+JSON.stringify({e,pb}));
        assert(e.y>=0&&e.bottom<=e.dockTop&&e.x>=0&&e.right<=e.vw,"menu stays fully on screen "+JSON.stringify(e));
        assert(/100%$/.test(e.origin),"scale origin is the button side "+e.origin);
        await page.keyboard.press("Escape");await menu.waitFor({state:"detached"});

        // 4. Commander keeps its own options.
        const cmd=dot("Gandalf the White");
        await cmd.scrollIntoViewIfNeeded();await cmd.tap();await menu.waitFor();await page.waitForTimeout(320);
        const commanderGeometry=await geometry();
        assert.deepEqual(commanderGeometry.items,["Change commander","Change printing or finish"]);
        assert(Math.abs(commanderGeometry.x-g.x)<=1&&Math.abs(commanderGeometry.w-g.w)<=1,"commander menu shares lane");
        await menu.getByRole("button",{name:"Change commander",exact:true}).tap();
        await page.locator(".sheet.deck-card-actions:not(.deck-card-menu)").waitFor();
        await page.keyboard.press("Escape");await page.locator(".sheet").waitFor({state:"detached"});

        // 5. Protect / Unprotect and Remove keep their behavior.
        await sol.scrollIntoViewIfNeeded();await sol.tap();await menu.waitFor();
        await menu.getByRole("button",{name:"Protect card",exact:true}).tap();
        await menu.waitFor({state:"detached"});
        assert((await state()).protect?.includes("sol-ring"),"Protect card still protects");
        await sol.tap();await menu.waitFor();
        assert.deepEqual((await geometry()).items,["Change printing or finish","Unprotect card"]);
        await menu.getByRole("button",{name:"Unprotect card",exact:true}).tap();
        await menu.waitFor({state:"detached"});
        assert(!(await state()).protect?.includes("sol-ring"),"Unprotect card still unprotects");
        await sol.tap();await menu.waitFor();
        await menu.getByRole("button",{name:"Change printing or finish",exact:true}).tap();
        await page.getByRole("dialog",{name:"Choose a printing"}).waitFor();
        await page.keyboard.press("Escape");await page.locator(".sheet").waitFor({state:"detached"});
        await sol.tap();await menu.waitFor();
        await menu.getByRole("button",{name:"Remove from deck",exact:true}).tap();
        await sol.waitFor({state:"detached"});
        assert.equal(await page.locator("#g-sol-ring").count(),0,"Remove from deck still removes the card");
        assert.deepEqual(errors,[]);
        results.push({engine:wk?"webkit":"chromium",motion,width:g.w,height:g.h,scrim:g.scrim});
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
  console.log(JSON.stringify(results));
})().catch(error=>{console.error(error);process.exitCode=1});
