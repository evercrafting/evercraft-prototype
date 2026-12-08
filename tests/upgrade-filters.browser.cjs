const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright")
const assert = require('node:assert/strict');
(async () => {
  const isWebkit=process.env.EC_WEBKIT==='1';
  const browser = await (isWebkit?webkit:chromium).launch(isWebkit?{executablePath:process.env.EVERCRAFT_QA_WEBKIT}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  try {
    const context=await browser.newContext({...devices[process.env.EC_UPGRADE_DEVICE||(isWebkit?'iPhone 13':'Pixel 7')],serviceWorkers:'block',reducedMotion:'reduce'});
    const page=await context.newPage();
    const pageErrors=[];
    page.on('pageerror', error=>pageErrors.push(error.message));
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      if(!localStorage.getItem('ec5'))localStorage.setItem('ec5',JSON.stringify({session:{name:'Preview',at:Date.now()},prefs:{noInfinite:true,budget:20}}));
    });
    const base=process.env.EVERCRAFT_TEST_URL||'http://127.0.0.1:8234/';
    await context.route(url=>url.origin!==new URL(base).origin,route=>{
      if(new URL(route.request().url()).hostname==="cards.scryfall.io")
        return route.fulfill({path:require("node:path").resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp"),contentType:"image/webp"});
      return route.abort();
    });
    await page.goto(base+'#/analysis/'+(process.env.EC_DECK||'gisa'));
    const start=Date.now();
    await page.getByRole('button',{name:'Analyze deck'}).click();
    await page.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:45000});
    console.log('Analysis ready in',Date.now()-start,'ms');
    const appState=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ec5')));
    const deckId=process.env.EC_DECK||'gisa';
    const before=(await appState()).decks[deckId];
    const run=before.runs.at(-1);
    assert(run.engine.recommendationCatalogCount>30000);
    assert.equal(run.engine.recommendationFilterVersion,1);
    assert(run.engine.synergyCandidates.length>0);
    const prices=new Map([...run.engine.synergyFits,...run.engine.synergyCandidates].map(c=>[c.name,c.price]));
    assert.equal((await appState()).prefs.budget,20);
    await page.getByRole('link',{name:'Overview',exact:true}).last().click();
    await page.locator('.overview-details').waitFor();
    assert.equal(await page.locator('.overview-upgrades').count(),0);
    assert.equal(await page.getByRole('heading',{name:'Suggested swap',exact:true}).count(),0);
    await page.getByRole('link',{name:'Upgrades',exact:true}).click();
    await page.locator('.swap-card').first().waitFor();
    const visibleAdds=()=>page.locator(".swap-add figcaption b").allTextContents();
    const firstFive=await visibleAdds();
    await page.getByRole("button",{name:"Show next 5"}).click();
    const nextFive=await visibleAdds();
    assert(nextFive.length>0&&nextFive.every(name=>!firstFive.includes(name)));
    assert.equal(await page.locator("#upgrade-swaps-heading").textContent(),"Swaps 6–"+(5+nextFive.length));
    await page.getByRole("button",{name:"Show next 5"}).click();
    await page.getByRole("button",{name:"Previous 5"}).click();
    assert.deepEqual(await visibleAdds(),nextFive);
    await page.getByRole("button",{name:"Back to top 5"}).click();
    assert.deepEqual(await visibleAdds(),firstFive);
    await page.getByRole("button",{name:"Show next 5"}).click();
    await page.locator("#upbudget").selectOption("5");
    assert.equal(await page.getByRole("button",{name:"Back to top 5"}).count(),0);
    await page.locator("#upbudget").selectOption("20");

    const filteredArt=await page.locator('.swap-card .cardimg[src]').evaluateAll(images=>
      [...new Set(images.map(image=>image.src))].slice(0,6));
    assert(filteredArt.length>=2);
    await page.goto(base+'?test=#/analysis/'+deckId);
    // A new document has no decoded image objects from the previous tab.
    await page.waitForFunction(urls=>urls.every(url=>performance.getEntriesByName(url).some(entry=>entry.responseEnd>0)),
      filteredArt,{timeout:15000});
    const scoreHeading=page.getByRole('heading',{name:'EverCraft Score',exact:true});
    await scoreHeading.getByRole('img',{name:'EverCraft',exact:true}).evaluate(img=>img.decode());
    const headerFits=await scoreHeading.evaluate(heading=>heading.getBoundingClientRect().right<
      heading.parentElement.querySelector('.analysis-method').getBoundingClientRect().left);
    assert.equal(headerFits,true);
    await page.getByRole('link',{name:'Find Upgrades'}).click();
    assert.equal(await page.locator('#upbudget').inputValue(),'20');
    const images=page.locator('.swap-card .cardimg[src]');
    await images.first().evaluate(image=>image.decode());
    console.log('Saved-budget swap art was requested and completed before opening Upgrades.');

    await page.locator('.synergy-candidates summary').click();
    const layout = await page.locator('.synergy-candidates [data-synergy-name]').evaluateAll(cards => {
      const first = cards[0];
      first.querySelector('b').textContent = 'Altar of the Wretched // Wretched Bonemass';
      first.querySelector('.fr-t small').textContent = 'Estimated plan fit: ' +
        'Sacrifice a nontoken creature, then draw cards equal to its power. '.repeat(8);
      return cards.map(card => {
        const row = card.getBoundingClientRect();
        const price = card.querySelector('.synergy-price').getBoundingClientRect();
        const next = card.parentElement.nextElementSibling?.getBoundingClientRect();
        return price.bottom <= row.bottom && (!next || row.bottom <= next.top + 0.5);
      });
    });
    assert(layout.length > 1 && layout.every(Boolean), 'Synergy text and price must fit above the next row');
    const rows=[];
    for(const focus of ['all','consistent','recover','win','interact','plan']){
      await page.locator('#upgoal').selectOption(focus);
      for(const budget of ['','5','20','50','5','']){
        const elapsed=await page.evaluate(b=>{
          const control=document.querySelector('#upbudget');
          control.value=b;
          const start=performance.now();
          control.dispatchEvent(new Event('change',{bubbles:true}));
          return Math.round(performance.now()-start);
        },budget);
        const data=await page.evaluate(()=>{
          const swaps=[...document.querySelectorAll('.swap-add figcaption')].map(c=>[c.querySelector('b').textContent,c.textContent]);
          const synergies=[...document.querySelectorAll('.synergy-candidates [data-synergy-name]')].map(c=>[c.dataset.synergyName,c.querySelector('.synergy-price').textContent]);
          return {swaps,synergies,open:document.querySelector('.synergy-candidates').open,header:document.querySelector('#app').innerText.split('\n').find(line=>/suggested swaps?|No matching swaps/.test(line))};
        });
        assert(data.open);
        assert(data.swaps.length<=5);
        assert.equal(new Set(data.swaps.map(([n])=>n)).size,data.swaps.length);
        assert.equal(data.header,data.swaps.length?data.swaps.length+' suggested '+(data.swaps.length===1?'swap':'swaps'):'No matching swaps');
        if(budget)for(const [name,label] of [...data.swaps,...data.synergies]){
          const rendered=label.match(/\$(\d+(?:\.\d+)?)/)?.[1];
          assert(rendered!==undefined&&Number(rendered)<=Number(budget),name+': '+label);
          if(prices.get(name)!=null)assert.equal(Number(rendered),prices.get(name),name);
        }
        rows.push({focus,budget,elapsed,swaps:data.swaps.map(([n])=>n),synergies:data.synergies.map(([n])=>n)});
      }
    }
    for(const focus of ['all','consistent','recover','win','interact','plan']){
      const [first,tight,medium,high,repeated,last]=rows.filter(row=>row.focus===focus);
      for(const key of ['swaps','synergies']){
        assert.deepEqual(first[key],last[key]);
        assert.deepEqual(tight[key],repeated[key]);
      }
      console.log(focus,[first,tight,medium,high].map(r=>[r.swaps.length,r.synergies.length,r.elapsed]),tight.swaps);
    }
    for(const key of ['swaps','synergies']){
      assert(new Set(rows.filter(r=>r.budget==='').map(row=>JSON.stringify(row[key]))).size>=4);
    }
    const saved=(await appState()).decks[deckId];
    assert.deepEqual(saved.cards,before.cards);
    assert.equal(saved.runs.length,before.runs.length);
    assert.deepEqual(pageErrors,[]);
    assert.equal(saved.runs.at(-1).at,run.at);
    assert.equal(saved.runs.at(-1).score,run.score);
    assert.equal(saved.runs.at(-1).bracket,run.bracket);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#upgoal').selectOption('all');
    await page.locator('.swap-card [data-a="upbatch"]').first().click();
    const batch=page.locator('#batch');
    await batch.waitFor();
    const addLabel=await batch.locator('.chg li').first().textContent();
    assert(addLabel.includes('→'));
    await page.locator('#upbudget').selectOption('5');
    if(await batch.count())await batch.getByRole('button',{name:'Clear',exact:true}).click();
    await page.reload();
    assert.equal(await page.locator('#upbudget').inputValue(),'5');
    assert.equal((await appState()).decks[deckId].runs.at(-1).at,run.at);
    console.log('PASS',isWebkit?'WebKit':'Chromium',deckId,rows.length,'filter transitions');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
