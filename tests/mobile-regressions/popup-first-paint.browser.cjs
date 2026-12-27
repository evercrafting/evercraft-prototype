// Real Decklist options and card actions, including the painted selected label
// during actual sheet motion. No live account, remote card service or mocks of
// the production motion controller.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const deck={id:"popup",kind:"sample",name:"Popup QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"sol-ring":1,plains:98},pr:{},status:"complete",newAt:{},tests:[],runs:[],notes:[],opened:1,created:1,edited:1,target:3};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const [width,motion] of [[390,"no-preference"],[320,"reduce"]]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:motion});
   try{
    await useLocalLibrary(ctx,"Popup QA",{decks:{popup:deck}});
    await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
    const p=await ctx.newPage();p.setDefaultTimeout(15000);
    const requested=new Set();p.on("request",r=>{const path=new URL(r.url()).pathname;if(path.endsWith(".woff2"))requested.add(path)});
    await p.goto(host.base+"#/list/popup");
    const opener=p.getByRole("button",{name:"Decklist options",exact:true});
    await opener.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    const fonts=await p.evaluate(()=>({
      faces:[...document.fonts].filter(f=>f.family.replace(/"/g,"")==="Inter").map(f=>f.display),
      hints:[...document.querySelectorAll('link[rel="preload"][as="font"]')].map(e=>new URL(e.href).pathname)
    }));
    assert.equal(fonts.faces.length,4);assert(fonts.faces.every(d=>d==="optional"),"no late visible font swap");
    assert.equal(fonts.hints.length,4);assert(fonts.hints.every(f=>requested.has(f)),"all bundled Inter faces requested before the first popup");
    const options=p.locator(".decklist-option-sheet");
    async function sampleLabel(value){
      const label=options.locator('[data-a="decklist-layout"][data-v="'+value+'"]');
      const data=await label.evaluate(async el=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const range=document.createRange();range.selectNode(el.firstChild);
        const b=range.getBoundingClientRect(),rail=el.parentElement,pill=rail.querySelector(".ec-seg-indicator");
        const style=getComputedStyle(el),bg=getComputedStyle(pill);
        return {text:el.firstChild.textContent,rect:{x:Math.floor(b.x),y:Math.floor(b.y),width:Math.ceil(b.right)-Math.floor(b.x),height:Math.ceil(b.bottom)-Math.floor(b.y)},
          opacity:style.opacity,color:style.color,z:+style.zIndex,pillZ:+bg.zIndex,isolation:getComputedStyle(rail).isolation,
          material:getComputedStyle(el.closest(".sheet"),"::before").backdropFilter};
      });
      assert.equal(data.opacity,"1");assert.equal(data.isolation,"isolate");assert(data.z>data.pillZ);
      assert(data.rect.y>=0&&data.rect.y+data.rect.height<=844,JSON.stringify(data));
      // Count actual light glyph pixels in the selected text crop. The raised
      // graphite pill and sheet behind it are dark; no DOM-only visibility proxy.
      const shot=await p.screenshot({clip:data.rect,animations:"allow",scale:"css"});
      const glyphs=await p.evaluate(async base64=>{
        const img=new Image();img.src="data:image/png;base64,"+base64;await img.decode();
        const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
        const g=c.getContext("2d");g.drawImage(img,0,0);
        const pixels=g.getImageData(0,0,c.width,c.height).data;let count=0;
        for(let i=0;i<pixels.length;i+=4)if(Math.min(pixels[i],pixels[i+1],pixels[i+2])>175)count++;
        return count;
      },shot.toString("base64"));
      assert(glyphs>=8,"selected "+data.text+" glyphs missing from painted frame: "+glyphs);
      return {glyphs,material:data.material};
    }
    // Open from the actual control, freeze the real CSS animation before
    // the first compositor frame, sample the in-flight and settled content.
    for(const value of ["grid","list"]){
      await opener.evaluate(el=>{
        el.click();const s=document.querySelector(".decklist-option-sheet");
        for(const a of s.getAnimations()){a.pause();a.currentTime=120}
      });
      await options.waitFor();
      if(value==="list"){
        await options.getByRole("button",{name:"List",exact:true}).click();
        await p.waitForFunction(()=>document.querySelector('.decklist-option-view [data-v="list"]').getAttribute("aria-pressed")==="true");
        await options.locator(".decklist-option-view").evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)));
      }
      const before=await sampleLabel(value);
      await options.evaluate(s=>{for(const a of s.getAnimations())a.finish()});
      const after=await sampleLabel(value);
      assert(before.glyphs>=after.glyphs*.45,JSON.stringify({before,after}));
      if(motion==="no-preference"){
        await options.evaluate(s=>{
          s.querySelector('[data-a="closesheet"]').click();
          for(const a of s.getAnimations()){a.pause();a.currentTime=45}
        });
        const exit=await sampleLabel(value);
        assert(exit.glyphs>=after.glyphs*.45,JSON.stringify({exit,after}));
        assert.equal(exit.material,after.material,"closing must not change the underlying material");
        await options.evaluate(s=>{for(const a of s.getAnimations())a.finish()});
      }else await options.getByRole("button",{name:"Close",exact:true}).tap();
      await options.waitFor({state:"detached"});
      assert(await opener.evaluate(el=>el===document.activeElement));
    }
    // Restore grid and exercise repeat card-menu entrances, immediate reverse,
    // and reduced motion without ever animating the live glass contour.
    await opener.tap();await options.getByRole("button",{name:"Grid",exact:true}).tap();
    await options.getByRole("button",{name:"Close",exact:true}).tap();await options.waitFor({state:"detached"});
    assert(await opener.evaluate(el=>el===document.activeElement),"real touch dismissal restores the options trigger");
    const dot=p.getByRole("button",{name:"Card actions for Sol Ring",exact:true}).first();
    const menu=p.locator(".deck-card-menu");
    await dot.scrollIntoViewIfNeeded();
    const initial=await p.locator("#listmain").evaluate(el=>el.scrollTop);
    for(let i=0;i<2;i++){
      await dot.evaluate(el=>{
        el.click();const panel=document.querySelector(".deck-card-menu");
        for(const a of panel.getAnimations({subtree:true})){a.pause();a.currentTime=85}
      });
      await menu.waitFor();
      const motionState=await menu.evaluate(el=>({
        frames:el.getAnimations().flatMap(a=>a.effect.getKeyframes().map(f=>Object.keys(f))),
        radius:getComputedStyle(el).borderTopLeftRadius,
        count:el.getAnimations().length
      }));
      assert.equal(motionState.radius,"28px");
      assert.equal(motionState.count,motion==="reduce"?0:1);
      assert(motionState.frames.every(keys=>!keys.includes("borderRadius")),"no per-frame blur contour repaint");
      await p.keyboard.press("Escape");
      if(motion==="no-preference"){
        const keys=await menu.evaluate(el=>el.getAnimations().flatMap(a=>a.effect.getKeyframes().map(f=>Object.keys(f))));
        assert(keys.every(k=>!k.includes("borderRadius")));
        await menu.evaluate(el=>{for(const a of el.getAnimations({subtree:true}))a.finish()});
      }
      await menu.waitFor({state:"detached"});
      assert(await dot.evaluate(el=>el===document.activeElement));
      assert.equal(await p.locator("#listmain").evaluate(el=>el.scrollTop),initial);
    }
    console.log(engine+" "+width+"px "+motion+": preloaded type, real in-flight label raster, stable material, repeat menu reverse and focus PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
