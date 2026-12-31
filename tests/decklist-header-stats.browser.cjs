const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [profile,width] of (wk?[["iPhone 13",320],["iPhone 13",390]]:[["Pixel 7",360],["Pixel 7",430]])){
      const ctx=await browser.newContext({...devices[profile],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      const commander="gandalf-the-white",modal1="sejiri-shelter-sejiri-glacier",modal2="emeria-s-call-emeria-shattered-skyclave";
      const deck={kind:"built",cmd:[commander],name:"A long commander-deck title for phone widths",pr:{},newAt:{},status:"draft",notes:[],tests:[],runs:[],opened:1,created:1,edited:1,target:3};
      const cards={[commander]:1,plains:36,[modal1]:1,[modal2]:1};
      await useLocalLibrary(ctx,"Deck stats QA",{decks:{stats:{...deck,id:"stats",cards},valid:{...deck,id:"valid",cards:{...cards,plains:97}}}});
      await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
      const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
      const layout=page.locator("#decklist-stats");
      await page.goto(host.base+"#/list/stats");
      await layout.waitFor();
      const title=layout.locator("xpath=preceding-sibling::h1");
      assert(await title.isVisible());
      assert.deepEqual(await layout.locator("dt").allTextContents(),["Cards","Effective lands","Est. deck value"]);
      assert.equal((await layout.locator("#subtotal").textContent()).trim(),"39");
      assert(await layout.locator("#subtotal.neg").isVisible());
      assert.equal(await layout.locator(".decklist-effective-count").innerText(),"38");
      assert.equal(await layout.locator(".decklist-mdfc-inline").innerText(),"2 MDFCs");
      assert.equal(await layout.locator(".decklist-land-total").evaluate(el=>{const a=el.firstElementChild.getBoundingClientRect(),b=el.lastElementChild.getBoundingClientRect();return b.left>=a.right-1&&b.bottom<=a.bottom+1&&el.scrollWidth<=el.clientWidth+1}),true);
      const statRows=await layout.evaluate(row=>{
        const style=getComputedStyle(row), boxes=Array.from(row.children).map(col=>{
          const s=getComputedStyle(col),r=col.getBoundingClientRect(),label=col.querySelector("dt").getBoundingClientRect();
          return {border:s.borderInlineStartWidth,width:r.width,left:r.left,top:label.top,fit:col.scrollWidth<=col.clientWidth+1};
        });
        return {bg:style.backgroundColor,border:style.borderTopWidth,radius:style.borderTopLeftRadius,boxes,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.equal(statRows.bg,"rgba(0, 0, 0, 0)");
      assert.equal(statRows.border,"0px");
      assert.equal(statRows.radius,"0px");
      assert.equal(statRows.overflow,false);
      assert(statRows.boxes.every(c=>c.border==="0px"&&c.fit));
      assert(statRows.boxes.every(c=>Math.abs(c.width-statRows.boxes[0].width)<.1&&Math.abs(c.top-statRows.boxes[0].top)<.1));
      await page.evaluate(()=>location.hash="#/list/valid");
      await layout.getByText("100",{exact:true}).first().waitFor();
      assert.equal(await layout.locator("#subtotal.neg").count(),0);
      assert.deepEqual(errors,[]);
      console.log(profile+" "+width+"px: open aligned columns, transparent stats, unchanged count states and 36+2 breakdown");
      await ctx.close();
    }
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
