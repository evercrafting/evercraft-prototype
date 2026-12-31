const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');

(async()=>{
  const endpoint=process.env.EVERCRAFT_TEST_URL||'http://127.0.0.1:8174/';
  assert(['127.0.0.1','localhost'].includes(new URL(endpoint).hostname));
  const png=readFileSync(resolve(__dirname,'../icon-192.png'));
  const exactIds=['2a000000-0000-4000-8000-000000000001','2b000000-0000-4000-8000-000000000002'];
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  try{
    const device=process.env.EVERCRAFT_UPGRADE_DEVICE||'iPhone 13';
    const context=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      if(!localStorage.getItem('ec5'))localStorage.setItem('ec5',JSON.stringify({session:{name:'QA'}}));
    });
    const retry=[];let failed=0;
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin===new URL(endpoint).origin)return route.continue();
      if(u.hostname==='cards.scryfall.io'){
        const id=exactIds.find(id=>u.pathname.endsWith(id+'.jpg'));
        if(id){
          if(!u.pathname.startsWith('/large/')||!u.searchParams.has('ec-art-retry')){
            failed++;
            return route.fulfill({status:503,headers:{'cache-control':'no-store'},body:'fixture image outage'});
          }
          retry.push(id);
        }
        return route.fulfill({contentType:'image/png',body:png});
      }
      return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(25000);
    await page.goto(endpoint+'#/analysis/gisa');
    await page.getByRole('button',{name:'Analyze deck',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Analysis ready'}).first().waitFor();
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    const cuts=page.locator('.swap-remove button[data-card]');
    const slugs=await cuts.evaluateAll(list=>[...new Set(list.map(button=>button.dataset.card))].slice(0,2));
    assert.equal(slugs.length,2);
    const names=await page.locator('.swap-remove figcaption b').allTextContents();
    const result=await page.evaluate(([slugs,ids])=>{
      const state=JSON.parse(localStorage.getItem('ec5')),deck=state.decks.gisa;
      for(let i=0;i<slugs.length;i++){
        const id=ids[i];
        const printing={id,set:'qa',set_name:'Synthetic fixture',cn:String(i+1),finish:'foil',usd:0.55};
        if(i===0)printing.large='https://cards.scryfall.io/large/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg?old=1';
        deck.pr[slugs[i]]=printing;
      }
      localStorage.setItem('ec5',JSON.stringify(state));
      const run=deck.runs.at(-1);
      return {cards:deck.cards,printings:deck.pr,score:run.score,bracket:run.bracket,at:run.at};
    },[slugs,exactIds]);
    await page.reload();
    if(process.env.EVERCRAFT_EXPECT_OLD_FAILURE==='1'){
      await page.locator('.swap-remove .img-fallback').first().waitFor();
      assert(failed>0);
      console.log(device+': prior Upgrades preview falls back permanently on a temporary image error');
      return;
    }
    for(const id of exactIds){
      await page.waitForFunction(id=>{
        const im=document.querySelector('.swap-remove img[data-upgrade-printing="'+id+'"]');
        return im?.complete&&im.naturalWidth>0&&im.src.includes('/large/')&&im.src.includes(id);
      },id);
    }
    assert(failed>0);
    assert.deepEqual([...new Set(retry)].sort(),[...exactIds].sort());
    assert.deepEqual(await page.locator('.swap-remove figcaption b').allTextContents(),names);
    assert.deepEqual(await page.evaluate(()=>{
      const deck=JSON.parse(localStorage.getItem('ec5')).decks.gisa,run=deck.runs.at(-1);
      return {cards:deck.cards,printings:deck.pr,score:run.score,bracket:run.bracket,at:run.at};
    }),result);
    console.log(device+': full-size exact swap art recovered; saved deck, foils, score, bracket and swaps stayed unchanged');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
