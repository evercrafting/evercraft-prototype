const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const engine=process.env.EC_WEBKIT==="1"?webkit:chromium;
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
  try{
    for(const id of ["gandalf","gisa"]){
      const ctx=await browser.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(ctx,"Forecast QA",{});
      const base=new URL(server.base);
      await ctx.route(u=>u.origin!==base.origin,r=>r.abort());
      // Expose private pure functions only in this isolated loopback test, not the production bundle.
      await ctx.route(url=>url.origin===base.origin&&url.pathname.endsWith("/app.js"),route=>{
        const source=readFileSync("app.js","utf8");
        const marker="upFor:pt,deckArt:Rt";
        assert(source.includes(marker));
        return route.fulfill({contentType:"text/javascript",body:source.replace(marker,
          'upFor:pt,forecast:upgradeDraftForecast,forecastMoney:upgradeForecastMoney,'+
          'draftIssues:upgradeDraftIssues,setQuantities:value=>b.qty=value,'+
          'expectedForecast:swaps=>{const quantities=Ld(swaps),last=ue(E);'+
          'const cards=$s(quantities,E);for(const {inC} of swaps){const at=cards.findIndex(card=>card.name===inC.n);'+
          'if(at>=0)cards[at]=Vs(inC);else cards.push(Vs(inC))}'+
          'const result=Ks(cards,E,false);return {score:result.score,bracket:result.bracket,baseline:last.score};},deckArt:Rt')});
      });
      const page=await ctx.newPage();
      await page.goto(server.base+"?test#/analysis/"+id);
      await page.getByRole("button",{name:"Analyze deck"}).tap();
      await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:50000});
      await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
      await page.locator(".swap-card").first().waitFor();
      const output=await page.evaluate(()=>{
        const api=window.__ec,deck=api.DK(),state=JSON.stringify(localStorage.ec5),choices=api.upFor().top;
        const first=choices[0], second=choices.find(swap=>swap.out.s!==first.out.s&&!api.draftIssues([first,swap]).length);
        if(!second)throw Error("Need two independently valid swaps");
        const single=api.forecast([first]),again=api.forecast([first]);
        const alt=api.forecast([second]),both=api.forecast([first,second]);
        const bad=api.forecast([first,first]);
        const expected=api.expectedForecast([first,second]);
        const quotes=api.forecastMoney([first,second]);
        const unchanged=state===JSON.stringify(localStorage.ec5);
        api.setQuantities({...deck.cards,[first.out.s]:0});
        const stale=api.forecast([first]);
        return {single,again,alt,both,bad,stale,expected,quotes,unchanged,first:[first.out.n,first.inC.n,first.d]};
      });
      assert.equal(output.single.valid,true,JSON.stringify(output));
      assert.equal(output.both.valid,true);
      assert.equal(output.single.baseScore,output.expected.baseline);
      assert.equal(output.single.delta, output.first[2],"stored singleton and full review use the same exact baseline for these cards");
      assert.deepEqual(output.again,output.single);
      assert.equal(output.both.score,output.expected.score);
      assert.equal(output.both.bracket,output.expected.bracket);
      if(id==="gandalf")assert.notEqual(output.both.delta,
        Math.round((output.single.delta+output.alt.delta)*10)/10,"combined fixture is not a sum");
      assert.equal(output.both.delta,Math.round((output.both.score-output.expected.baseline)*10)/10);
      assert.equal(output.bad.valid,false);
      assert.match(output.bad.reason,/Two swaps cut|added twice/);
      assert.equal(output.stale.valid,false);
      assert.match(output.stale.reason,/Save and analyze/);
      assert.equal(output.unchanged,true,"previews never write saved data");
      if(output.quotes.addCost!==null){
        assert.equal(output.quotes.addCost,output.quotes.quotes.reduce((sum,q)=>sum+Math.round(q.add.amount*100),0)/100);
        assert.ok(output.quotes.quotes.every(q=>q.addFinish));
      }
      console.log(engine.name(),id,JSON.stringify(output));
      await ctx.close();
    }
  }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
