const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const reducedMotion of ["no-preference","reduce"]){
      const page=await browser.newPage({...devices[wk?"iPhone 13":"Pixel 7"],reducedMotion});
      await page.setContent('<main id="staging-friends"><button id="trigger">Actions</button><dialog class="chat-sheet chat-actions" aria-label="Message actions"><button>Reply</button><button class="chat-copy">Copy</button><button>Forward</button><button class="chat-delete">Delete</button></dialog></main>');
      // These are the actual Social styles in their app load order. This is a
      // native-dialog component fixture, not an authenticated conversation test.
      for(const file of ["styles.css","installed-social/installed-ui/friends.css","installed-social/installed-ui/chat.css","installed-social/installed-ui/hold.css","installed-social/installed-ui/emoji.css","installed-social/installed-ui/conversation.css","installed-social/installed-ui/touch.css"])
        await page.addStyleTag({content:fs.readFileSync(file,"utf8")});
      const states=await page.evaluate(async()=>{
        const d=document.querySelector("dialog"),trigger=document.querySelector("#trigger");
        const snapshot=()=>{
          const s=getComputedStyle(d),p=getComputedStyle(d,"::before");
          return {open:d.open,display:s.display,w:d.offsetWidth,h:d.offsetHeight,radius:s.borderTopLeftRadius,
            material:p.backgroundColor,edge:s.borderTopColor,blur:p.backdropFilter||p.webkitBackdropFilter,
            textFilter:getComputedStyle(d.querySelector("button")).filter,
            foreground:s.backdropFilter||s.webkitBackdropFilter,pointer:p.pointerEvents};
        };
        const frame=()=>new Promise(r=>requestAnimationFrame(r));
        trigger.focus();d.showModal();
        d.style.left="40px";d.style.top="160px";
        await frame();await frame();
        await Promise.all(d.getAnimations().map(a=>a.finished.catch(()=>{})));
        const open=snapshot();d.close();const exit=snapshot();await frame();const firstFrame=snapshot();
        await Promise.all(d.getAnimations().map(a=>a.finished.catch(()=>{})));await frame();
        return {open,exit,firstFrame,closed:snapshot(),focus:document.activeElement===trigger};
      });
      console.log("Social native menu component",wk,reducedMotion,JSON.stringify(states));
      assert.equal(states.open.radius,"22px");
      assert.match(states.open.material,/^(?:rgb\(43, 44, 47\)|rgba\(43, 44, 47, 0\.83\))$/);
      assert.equal(states.open.foreground,"none");assert.equal(states.open.textFilter,"none");assert.equal(states.open.pointer,"none");
      for(const sample of [states.exit,states.firstFrame]){
        if(sample.display!=="none"){
          assert.equal(sample.w,states.open.w);assert.equal(sample.h,states.open.h);
          assert.equal(sample.material,states.open.material);
        }
      }
      assert.equal(states.closed.open,false);assert.equal(states.closed.display,"none");assert(states.focus);
      await page.close();
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
