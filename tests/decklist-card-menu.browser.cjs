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
        // All cards share the compact floating menu bottom edge, width and center.
        const list=page.locator("#listmain");
        const settled=async()=>{
          await menu.waitFor();
          await menu.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
          return geometry();
        };
        const sol=dot("Sol Ring");
        await scrollToCard(sol);await page.waitForTimeout(300);
        const solBox=await sol.boundingBox(),scroll=await list.evaluate(el=>el.scrollTop);
        await sol.tap();
        await menu.waitFor();
        const expanding=await page.evaluate(()=>{
          const m=document.querySelector(".deck-card-menu");
          const trigger=document.querySelector('[aria-label="Card actions for Sol Ring"]');
          const list=m.querySelector(".deck-card-actions-list");
          const sample=()=>{
            const r=m.getBoundingClientRect(),t=trigger.getBoundingClientRect();
            return {w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2,
              tx:t.x+t.width/2,ty:t.y+t.height/2,listOpacity:+getComputedStyle(list).opacity,
              anims:m.getAnimations().length+list.getAnimations().length};
          };
          if(matchMedia("(prefers-reduced-motion: reduce)").matches)return {reduce:true,...sample(),settled:sample()};
          const animations=[...m.getAnimations(),...list.getAnimations()];
          animations.forEach(animation=>{animation.pause();animation.currentTime=70;});
          const mid=sample();
          animations.forEach(animation=>animation.finish());
          return {reduce:false,...mid,settled:sample()};
        });
        if(motion==="reduce"){
          assert.equal(expanding.anims,0);
          assert(expanding.w>200&&expanding.listOpacity===1,JSON.stringify(expanding));
        }else{
          assert(expanding.anims>0,JSON.stringify(expanding));
          assert(expanding.w<expanding.settled.w-20&&expanding.h<expanding.settled.h-10,JSON.stringify(expanding));
          const midDist=Math.hypot(expanding.cx-expanding.tx,expanding.cy-expanding.ty);
          const settledDist=Math.hypot(expanding.settled.cx-expanding.tx,expanding.settled.cy-expanding.ty);
          assert(midDist<settledDist-12,"menu expands from the tapped three-dot: "+JSON.stringify({midDist,settledDist,expanding}));
          assert(expanding.listOpacity<expanding.settled.listOpacity,"choices fade in as the menu reaches full size");
        }
        const g=await settled();
        const material=async locator=>locator.evaluate(el=>{
          const s=getComputedStyle(el),p=getComputedStyle(el,"::before");
          return {rgb:s.getPropertyValue("--ec-popup-rgb").trim(),tint:p.backgroundColor,foreground:s.backdropFilter||s.webkitBackdropFilter,
            blur:p.backdropFilter||p.webkitBackdropFilter,hit:p.pointerEvents};
        });
        const glass=await material(menu);
        assert.equal(glass.rgb,"43,44,47");
        assert.match(glass.tint,/^(?:rgb\(43, 44, 47\)|rgba\(43, 44, 47, 0\.83\))$/);
        assert.equal(glass.foreground,"none");
        assert.equal(glass.hit,"none");
        assert.match(glass.blur,/^(none|blur\(16px\))/);
        assert.equal(g.sheetMotion,null);
        assert.equal(g.menu,true);
        assert.equal(g.radius,"22px");
        assert.equal(g.chrome,0);
        assert(g.scrim>0&&g.scrim<=.45);
        assert(Math.abs(g.w-248)<=1&&g.h<200);
        assert.deepEqual(g.items,["Change printing or finish","Protect card","Remove from deck"]);
        assert(Math.abs(g.bottom-(g.dockTop-8))<=1&&g.x>=0&&g.right<=g.vw&&g.y>=0,JSON.stringify(g));
        assert(Math.abs(g.x+g.w/2-g.vw/2)<=1,JSON.stringify(g));
        assert.equal(await list.evaluate(el=>el.scrollTop),scroll,"opening preserves scroll");
        assert(Math.abs((await sol.boundingBox()).y-solBox.y)<=1,"opening preserves card position");
        const sameAnchor=(other)=>assert(Math.abs(other.x-g.x)<=1&&Math.abs(other.w-g.w)<=1&&Math.abs(other.bottom-g.bottom)<=1,JSON.stringify({g,other}));
        await page.evaluate(()=>{
          window.__menuExitEvidence=[];
          const original=Element.prototype.animate;
          window.__restoreMenuAnimate=()=>{Element.prototype.animate=original};
          Element.prototype.animate=function(...args){
            const animation=original.apply(this,args);
            if(this.matches(".deck-card-actions[data-dismissing]"))
              window.__menuExitEvidence.push({frames:animation.effect.getKeyframes(),duration:animation.effect.getTiming().duration});
            return animation;
          };
        });
        await page.mouse.click(g.vw/2,g.y/2);
        await menu.waitFor({state:"detached"});
        const exitEffects=await page.evaluate(()=>{window.__restoreMenuAnimate();return window.__menuExitEvidence});
        if(motion!=="reduce"){
          assert.equal(exitEffects.length,1);
          assert.match(exitEffects[0].frames.at(-1).transform,/translate3d\([^)]+\) scale\(/);
          assert.equal(exitEffects[0].duration,140);
        }else assert.equal(exitEffects.length,0);
        assert(await sol.evaluate(el=>el===document.activeElement),"focus returns to the opener");
        assert(Math.abs(await list.evaluate(el=>el.scrollTop)-scroll)<=1,"closing preserves scroll");
        for(const name of ["Dispatch","Plains","Gandalf the White"]){
          const button=dot(name);
          await scrollToCard(button);
          const before=await button.boundingBox(),scrollBefore=await list.evaluate(el=>el.scrollTop);
          await button.tap();
          const other=await settled();
          sameAnchor(other);
          if(other.items.length===g.items.length)assert(Math.abs(other.y-g.y)<=1,"same-size menu has identical top regardless of card");
          assert(other.y>=0&&other.bottom<=other.vh+1,JSON.stringify(other));
          assert(Math.abs((await button.boundingBox()).y-before.y)<=1);
          assert.equal(await list.evaluate(el=>el.scrollTop),scrollBefore);
          if(name==="Gandalf the White"){
            assert.deepEqual(other.items,["Change commander","Change printing or finish"]);
            await menu.getByRole("button",{name:"Change commander",exact:true}).tap();
            await menu.getByRole("heading").first().waitFor();
          }
          await page.keyboard.press("Escape");await menu.waitFor({state:"detached"});
          await button.tap();const repeated=await settled();
          sameAnchor(repeated);
          assert(Math.abs(repeated.y-other.y)<=1,"same card reopens at identical position");
          await page.keyboard.press("Escape");await menu.waitFor({state:"detached"});
        }

        // 5. Protect / Unprotect and Remove keep their behavior.
        await sol.scrollIntoViewIfNeeded();await sol.tap();await menu.waitFor();
        await menu.getByRole("button",{name:"Protect card",exact:true}).tap();
        await menu.waitFor({state:"detached"});
        assert((await state()).protect?.includes("sol-ring"),"Protect card still protects");
        await sol.tap();await menu.waitFor();
        const protectedMenu=await settled();sameAnchor(protectedMenu);
        assert.deepEqual(protectedMenu.items,["Change printing or finish","Unprotect card"]);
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
        // Actual Decklist options shares the same graphite material while retaining layout controls.
        const organize=page.getByRole("button",{name:"Decklist options",exact:true});
        await organize.tap();
        const options=page.locator(".decklist-option-sheet");
        await options.waitFor();
        await options.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
        const optionsGlass=await material(options);
        assert.equal(optionsGlass.rgb,glass.rgb);
        assert.equal(optionsGlass.tint,glass.tint);
        assert.equal(optionsGlass.foreground,"none");
        assert.equal(optionsGlass.hit,"none");
        assert(await options.getByRole("group",{name:"Group by"}).isVisible());
        assert(await options.getByRole("group",{name:"Sort by"}).isVisible());
        await page.keyboard.press("Escape");
        await options.waitFor({state:"detached"});
        assert.equal(await page.locator("#deck-search-mode").evaluate(el=>el.tagName),"SELECT");
        await page.locator("#deck-search-mode").selectOption("find");
        assert.equal(await page.locator("#deck-quick-query").getAttribute("placeholder"),"Find in Deck");
        await page.locator("#deck-search-mode").selectOption("add");
        assert.equal(await page.locator("#deck-quick-query").getAttribute("placeholder"),"Search cards");
        const ramp=page.locator('#jump [data-jump="Ramp"], #listmain [data-jump="Ramp"]').first();
        if(await ramp.count()){
          await ramp.click();
          assert.equal(await ramp.getAttribute("aria-current"),"true");
        }
        assert.deepEqual(errors,[]);
        results.push({engine:wk?"webkit":"chromium",motion,width:g.w,height:g.h,bottom:g.bottom,viewport:g.vh});
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
  console.log(JSON.stringify(results));
})().catch(error=>{console.error(error);process.exitCode=1});
