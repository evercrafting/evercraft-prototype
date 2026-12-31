const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const {localDenyProxy,stripNetworkHints}=require('./support/profile-deny-proxy.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?stripNetworkHints(bytes.toString()):bytes});
 const deny=await localDenyProxy(server.base),proxy={...deny.proxy,bypass:'127.0.0.1,localhost'};
 let browser;
 try{
  browser=await(wk?webkit.launch({proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--renderer-process-limit=1']}));
  for (const width of [320,390,1024]){
   const ctx=await browser.newContext({...width<700?devices[wk?'iPhone 13':'Pixel 7']:{},viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce',deviceScaleFactor:1});
   await useLocalLibrary(ctx,'Release keyboard fixture');
   await ctx.route(u=>u.origin!==new URL(server.base).origin,r=>r.abort());
   await ctx.addInitScript(()=>document.addEventListener("DOMContentLoaded",()=>{
    const style=document.createElement("style");style.textContent=".magic-tabs a[role=tab]{font-size:24px!important}";document.head.append(style);
   }));
   try{
    const page=await ctx.newPage();page.setDefaultTimeout(15000);
    await page.goto(server.base+'#/new/previews',{waitUntil:'domcontentloaded'});
    const rail=page.getByRole('tablist',{name:'New Releases'});
    const tab=n=>rail.getByRole('tab',{name:n,exact:true});
    const first=tab('Upcoming Sets');
    await first.focus();
    const length=await page.evaluate(()=>history.length);
    const paths=[['ArrowRight','Reveals — Recently Revealed','revealed'],['ArrowRight','Commander Precons','precons'],['End','Secret Lair','sl'],['Home','Upcoming Sets','previews'],['ArrowLeft','Secret Lair','sl'],['ArrowRight','Upcoming Sets','previews'],['Space','Upcoming Sets','previews']];
    for(const [key,label,route] of paths){
     await page.keyboard.press(key);
     const next=tab(label);await next.waitFor();
     assert.equal(await next.getAttribute('aria-selected'),'true');
     assert.equal(await next.getAttribute('tabindex'),'0');
     assert.equal(await rail.locator('[role=tab][tabindex="0"]').count(),1);
     assert.equal(await next.evaluate(n=>document.activeElement===n),true,key+' focuses the selected tab');
     assert.equal(await next.evaluate(n=>document.querySelector('[role=tabpanel]').getAttribute('aria-labelledby')===n.id),true);
     assert.equal(await page.evaluate(()=>history.length),length);
     assert.equal(new URL(page.url()).hash,'#/new/'+route);
     const boxes=await next.evaluate(n=>({rail:n.parentElement.getBoundingClientRect().toJSON(),item:n.getBoundingClientRect().toJSON()}));
     assert.ok(boxes.item.left>=boxes.rail.left-2&&boxes.item.right<=boxes.rail.right+2,'selected tab fully visible even at 200%');
    }
    await page.keyboard.press('Tab');
    assert.equal(await rail.evaluate(n=>n.contains(document.activeElement)),false,'Tab advances past the one roving focus stop');
    await (width<700?tab('Commander Precons').tap():tab('Commander Precons').click());
    assert.equal(await tab('Commander Precons').getAttribute('aria-selected'),'true');
    assert.equal(await rail.evaluate(n=>n.contains(document.activeElement)),false,'pointer route activation does not claim focus');
    // A category is a panel selection within this same page, not a return
    // to that category's last scroll position. Seed different old offsets,
    // then switch from the top and from a partly scrolled banner.
    const pane=page.locator('#app > main.magic-screen');
    const geometry=()=>pane.evaluate(n=>({
      scroll:n.scrollTop,
      positions:['.primary-five-banner','.magic-masthead','.magic-tabs'].map(sel=>n.querySelector(sel).getBoundingClientRect().top)
    }));
    const select=async(label,route)=>{
      await (width<700?tab(label).tap():tab(label).click());
      await page.waitForFunction(route=>location.hash==='#/new/'+route,route);
      assert.equal(await tab(label).getAttribute('aria-selected'),'true');
      assert.equal(await page.evaluate(()=>history.length),length);
      await page.waitForTimeout(150);
    };
    await select('Secret Lair','sl');
    await page.locator('#cres [data-release-id]').first().waitFor({state:'attached'});
    const oldTop=await pane.evaluate(n=>{n.scrollTop=150;return n.scrollTop});
    assert.ok(oldTop>=100,'the Secret Lair fixture can scroll');
    // Choose another category and establish a different position there.
    await select('Upcoming Sets','previews');
    await page.locator('#cres .magic-expansion-feature').waitFor({state:'attached'});
    const compare=async(label,route,offset)=>{
      const before=await pane.evaluate((n,offset)=>{n.scrollTop=offset;return n.scrollTop},offset);
      assert.equal(before,offset,'fixture provides requested shared-header scroll position');
      const expected=await geometry();
      await page.evaluate(()=>{
        window.__releaseTabFrames=[];
        window.__releaseTabRecording=true;
        const tick=()=>{
          if(!window.__releaseTabRecording)return;
          const n=document.querySelector('#app > main.magic-screen');
          if(n)window.__releaseTabFrames.push({
            scroll:n.scrollTop,
            positions:['.primary-five-banner','.magic-masthead','.magic-tabs'].map(sel=>n.querySelector(sel).getBoundingClientRect().top)
          });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await select(label,route);
      const frames=await page.evaluate(()=>{window.__releaseTabRecording=false;return window.__releaseTabFrames});
      frames.push(await geometry());
      assert.ok(frames.length>1,'sampled the visible transition');
      for(const frame of frames){
        assert.ok(Math.abs(frame.scroll-expected.scroll)<=1,label+' scroll moved: '+JSON.stringify({expected,frame}));
        for(let i=0;i<expected.positions.length;i++)
          assert.ok(Math.abs(frame.positions[i]-expected.positions[i])<=1,label+' shared header moved: '+JSON.stringify({expected,frame}));
      }
    };
    await compare('Secret Lair','sl',0);
    await compare('Commander Precons','precons',110);
    await compare('Upcoming Sets','previews',40);
    await compare('Secret Lair','sl',40);
    await compare('Upcoming Sets','previews',0);
    console.log((wk?'WebKit':'Chromium')+' '+width+' real routed arrows, Home/End, wrap, Space, Tab, pointer, overflow, replace-history and stable tab viewport PASS');
   }finally{await ctx.close();}
  }
 }finally{await browser?.close();await server.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
