const assert=require('node:assert/strict');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {commanderBrowserFixture}=require('./support/commander-policy-browser.cjs');

(async()=>{
  const endpoint=process.env.EVERCRAFT_TEST_URL||'http://127.0.0.1:8174/';
  assert(['localhost','127.0.0.1'].includes(new URL(endpoint).hostname));
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  try{
    const profile=process.env.EVERCRAFT_ANALYSIS_DEVICE||'iPhone 13';
    const context=await browser.newContext({...devices[profile],serviceWorkers:'block',reducedMotion:'reduce'});
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      if(!localStorage.getItem('ec5'))localStorage.setItem('ec5',JSON.stringify({session:{name:'QA'},profile:{name:'QA'}}));
      window.ecLibraryQuotaFailures=0;
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        try{return set.call(this,key,value)}
        catch(error){if(key==='ec5'&&error.name==='QuotaExceededError')window.ecLibraryQuotaFailures++;throw error}
      };
    });
    const policyFixture=await commanderBrowserFixture();
    await context.route('**/*',route=>{
      const url=new URL(route.request().url()),bytes=policyFixture.routes.get(url.href);
      if(bytes)return route.fulfill({body:bytes,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
      return url.origin===new URL(endpoint).origin?route.continue():route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(35000);
    const ready=()=>page.getByRole('status').filter({hasText:'Analysis ready'}).first().waitFor();
    await page.goto(endpoint+'#/analysis/gisa');
    await page.getByRole('button',{name:'Analyze deck',exact:true}).waitFor();
    await page.evaluate(versionId=>{
      const saved=JSON.parse(localStorage.ec5);
      saved.decks.gisa.commanderBracketTarget={versionId,bracketId:'high-power'};
      localStorage.ec5=JSON.stringify(saved);
    },policyFixture.versionId);
    await page.reload();
    await page.getByRole('button',{name:'Analyze deck',exact:true}).click();
    await ready();
    const fixture=await page.evaluate(expected=>{
      const state=JSON.parse(localStorage.getItem('ec5'));
      const gisa=state.decks.gisa;
      const run=gisa.runs.at(-1);
      if(run.engine.commanderPolicy?.policy?.artifactSha256!==expected)
        throw Error('Verified Commander fixture did not reach actual Analyze');
      if(!run.engine.synergyFits.length&&!run.engine.synergyCandidates.length)
        throw Error('Storage test requires actual generated recommendation data');
      const firstScore=run.score;
      gisa.notes=[{text:'Keep this synthetic deck note',at:1}];
      gisa.runs=Array.from({length:6},(_,index)=>{
        const previous=structuredClone(run);
        previous.at-=30000-index*1000;
        previous.score-=0.1;
        return previous;
      });
      const serialized=JSON.stringify(state);
      // New bracket limits may reduce recommendation payload size. Fill the
      // actual storage quota using unrelated data; keep real archived recs.
      if(serialized.length>4600000)throw Error('Fixture history exceeds quota setup bound');
      const nextSize=JSON.stringify(run).length;
      if(nextSize<2000)throw Error('Analysis payload no longer exercises storage recovery');
      localStorage.setItem('ec5',serialized);
      // Calibrate actual remaining quota instead of assuming a particular
      // browser's character accounting or the old recommendation count.
      let low=0,high=6000000;
      while(high-low>2048){
        const mid=Math.floor((low+high)/2);
        try{localStorage.setItem('test-unrelated-storage','X'.repeat(mid));low=mid;}
        catch(error){if(error.name!=='QuotaExceededError')throw error;high=mid;}
      }
      localStorage.setItem('test-unrelated-storage','X'.repeat(Math.max(0,low-Math.min(10000,Math.floor(nextSize/4)))));
      return {cards:gisa.cards,notes:gisa.notes,pr:gisa.pr,score:firstScore,at:gisa.runs.at(-1).at,
        fits:run.engine.synergyFits.length,swaps:run.engine.synergyCandidates.length};
    },policyFixture.registrySha256);
    await page.reload();
    await page.getByRole('button',{name:'Reanalyze',exact:true}).evaluate(button=>button.click());
    if(process.env.EVERCRAFT_EXPECT_OLD_FAILURE==='1'){
      await page.getByText(/Couldn.t save the analysis on this device/).waitFor({timeout:35000});
      assert(await page.evaluate(()=>window.ecLibraryQuotaFailures)>0);
      console.log(profile+': reproduced the original quota failure and user-facing error');
      return;
    }
    await ready();
    const saved=await page.evaluate(()=>{
      const state=JSON.parse(localStorage.getItem('ec5'));
      const gisa=state.decks.gisa,run=gisa.runs.at(-1),engine=run.engine;
      const archive=engine.recommendationArchiveLz1;
      const [fits,swaps]=JSON.parse(LZString.decompressFromUTF16(archive));
      return {cards:gisa.cards,notes:gisa.notes,pr:gisa.pr,score:run.score,at:run.at,runCount:gisa.runs.length,
        fits:fits.length,swaps:swaps.length,hasArchive:typeof archive==='string',
        unrelated:!!localStorage.getItem('test-unrelated-storage'),quotaFailures:window.ecLibraryQuotaFailures};
    });
    assert(saved.quotaFailures>0);
    assert(saved.hasArchive&&saved.unrelated);
    assert.equal(saved.runCount,7);
    assert(saved.at>fixture.at);
    for(const key of ['cards','notes','pr','score','fits','swaps'])assert.deepEqual(saved[key],fixture[key]);
    await page.reload();
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    await page.getByText('Best Synergies',{exact:true}).waitFor();
    const upgrades=page.locator("main.upgrades-screen");
    await upgrades.getByRole("heading",{name:"Recommended upgrades",exact:true}).waitFor();
    assert(await upgrades.locator(".up-swap .up-card-pair").count()>0||
      await upgrades.getByText(/No checked swaps match|No upgrades passed your deck/i).count()>0,"Real swap pairs or an intentional empty state must render");
    console.log(profile+': Analyze recovered from real quota pressure; saved decks, history, and recommendation counts survived reload');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

