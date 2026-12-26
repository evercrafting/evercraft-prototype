const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const sol=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const width of [320,390]){
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
      try{
        await useLocalLibrary(ctx,"Filters QA");
        const queries=[];
        await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
          const url=new URL(route.request().url()),query=url.searchParams.get("q")||"";
          if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
            queries.push(query);
            const data=/t:creature/i.test(query)?[]:[sol];
            return route.fulfill({json:{object:"list",data,total_cards:data.length,has_more:false},headers:{"access-control-allow-origin":"*"}});
          }
          return route.abort();
        });
        const page=await ctx.newPage();
        await page.goto(host.base+"#/cards");
        const opener=page.getByRole("button",{name:/Advanced filters/});
        const form=page.locator(".directory-filter-form");
        const query=page.getByRole("searchbox");
        await query.fill("Sol Ring");
        await query.press("Enter");
        const result=page.locator("#directory-panel .directory-results > li").filter({hasText:"Sol Ring"}).first();
        await result.waitFor();
        const resultText=async()=> (await result.innerText()).split("\n").filter(line=>line&&line!=="Art unavailable");
        const wanted=await resultText();
        assert(wanted.includes("Sol Ring"),"Wait for the actual search result, not prior browse content");
        const read=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).prefs?.cxFilters||{});
        const before=await read();
        await opener.click();
        const primary=form.getByRole("button",{name:"Apply filters"});
        const secondary=form.getByRole("button",{name:"Reset filters"});
        for(const [button,variant] of [[primary,"primary"],[secondary,"secondary"]]){
          const styles=await button.evaluate((el,variant)=>{
            const css=getComputedStyle(el),box=el.getBoundingClientRect();
            return {shared:el.classList.contains("ec-action")&&el.classList.contains("ec-action--"+variant),
              legacy:el.classList.contains("pri"),bg:css.backgroundColor,fg:css.color,h:box.height,left:box.left,right:box.right,w:innerWidth};
          },variant);
          assert(styles.shared&&!styles.legacy,JSON.stringify(styles));
          assert.equal(styles.bg,"rgb(31, 31, 31)");
          assert.equal(styles.fg,"rgb(243, 239, 231)");
          assert(styles.h>=44&&styles.left>=0&&styles.right<=styles.w,JSON.stringify(styles));
        }
        await form.locator('[name="type"]').selectOption("creature");
        assert.deepEqual(await read(),before,"Unapplied options do not persist");
        await page.keyboard.press("Escape");
        await form.waitFor({state:"hidden"});
        assert.deepEqual(await read(),before,"Escape does not apply filters");
        assert(!queries.some(q=>/t:creature/i.test(q)),"Canceled draft never reached the catalog");
        assert.deepEqual(await resultText(),wanted);
        await opener.click();
        assert.equal(await form.locator('[name="type"]').inputValue(),"");
        await form.locator('[name="type"]').selectOption("creature");
        await primary.focus();
        await primary.press("Enter");
        await form.waitFor({state:"hidden"});
        await page.getByText("No matches for “Sol Ring”",{exact:true}).waitFor();
        assert(queries.some(q=>/t:creature/i.test(q)),"The applied filter affects the actual search");
        assert.deepEqual(await read(),{type:"creature"});
        await opener.click();
        await secondary.click();
        assert.equal(await form.locator('[name="type"]').inputValue(),"");
        assert.deepEqual(await read(),{type:"creature"},"Reset stays staged until Apply");
        await primary.click();
        await form.waitFor({state:"hidden"});
        await result.waitFor();
        assert.deepEqual(await resultText(),wanted);
        assert.deepEqual(await read(),before);
        console.log(wk?"webkit":"chromium",width,"Graphite filter styling, keyboard/cancel, search and staged reset PASS");
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
