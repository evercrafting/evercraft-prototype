const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');

const cardSpecs=[
  ['Diregraf Colossus','23000000-0000-4000-8000-000000000001','soi','107'],
  ['Disciple of Bolas','23000000-0000-4000-8000-000000000002','m13','91'],
  ['Headless Rider','23000000-0000-4000-8000-000000000003','vow','118'],
];
const [colossus,disciple,rider]=cardSpecs;
const sid=(name)=>cardSpecs.find(card=>card[0]===name);
const image=(id,size)=>'https://cards.scryfall.io/'+size+'/front/2/3/'+id+'.jpg';
function remote([name,id,set,number]){
  return {name,id,set,set_name:'Fixture set',collector_number:number,type_line:'Creature — Zombie',
    mana_cost:'{2}{B}',cmc:3,oracle_text:'',color_identity:['B'],legalities:{commander:'legal'},
    finishes:['nonfoil','foil'],prices:{},image_uris:{normal:image(id,'normal')+'?source=original',large:image(id,'large')}};
}

(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||'http://127.0.0.1:8174/';
  assert(['127.0.0.1','localhost'].includes(new URL(base).hostname));
  const png=readFileSync(resolve(__dirname,'../icon-192.png'));
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  try{
    const device=process.env.EVERCRAFT_IMPORT_DEVICE||'iPhone 13';
    const context=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      if(!localStorage.getItem('ec5'))localStorage.setItem('ec5',JSON.stringify({session:{name:'QA'},
        cardDB:{'headless-rider':{s:'headless-rider',n:'Headless Rider',tl:'Creature — Zombie',mc:'{2}{B}',mv:3,legal:'legal',ci:['B']}}}));
    });
    const served=new Set();
    const namesRequested=new Set();
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin===new URL(base).origin)return route.continue();
      if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/collection'&&route.request().method()==='POST'){
        const data=[];
        for(const q of route.request().postDataJSON().identifiers){
          if(q.name)namesRequested.add(q.name);
          if(q.set===colossus[2]&&q.collector_number===colossus[3])data.push(remote(colossus));
          else if(q.name===colossus[0])data.push(remote([q.name,'23000000-0000-4000-8000-000000000004','cmm','299']));
          else if(q.name&&sid(q.name))data.push(remote(sid(q.name)));
        }
        return route.fulfill({json:{data}});
      }
      if(u.hostname==='cards.scryfall.io'){
        const match=cardSpecs.find(spec=>u.pathname.endsWith(spec[1]+'.jpg'));
        if(match){
          const ok=match===rider?u.pathname.startsWith('/large/'):u.searchParams.has('ec-art-retry');
          if(!ok)return route.fulfill({status:503,headers:{'cache-control':'no-store'},body:'temporary fixture failure'});
          if(match===colossus)await new Promise(resolve=>setTimeout(resolve,145));
          served.add(match[0]);
        }
        return route.fulfill({contentType:'image/png',body:png});
      }
      return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(22000);
    await page.goto(base+'#/import');
    await page.getByLabel('Paste your decklist',{exact:true}).fill(
      '1 Ghoulcaller Gisa (Commander)\n1 Diregraf Colossus (SOI) 107 *F*\n1 Disciple of Bolas\n1 Headless Rider\n96 Swamp');
    await page.getByRole('button',{name:'Import Deck',exact:true}).click();
    await page.waitForURL(/#\/list\/i/);
    if(process.env.EVERCRAFT_EXPECT_OLD_FAILURE==='1'){
      await page.getByRole('img',{name:/Diregraf Colossus, image unavailable/i}).first().waitFor();
      console.log('Reproduced the old permanent placeholder after a transient direct image failure');
      return;
    }
    for(const [name,id] of cardSpecs){
      const target=page.locator('img.cardimg[data-import-printing="'+id+'"]').first();
      await target.waitFor({state:'attached'});
      await page.waitForFunction(id=>{
        const img=document.querySelector('img[data-import-printing="'+id+'"]');
        return img?.complete&&img.naturalWidth>0;
      },id);
      assert.equal(await target.getAttribute('alt'),name);
      assert.match(await target.getAttribute('src'),new RegExp(id));
    }
    assert.deepEqual([...served].sort(),cardSpecs.map(spec=>spec[0]).sort());
    assert(namesRequested.has('Headless Rider'),'refresh artless metadata during import');
    const saved=await page.evaluate(()=>{
      const s=JSON.parse(localStorage.getItem('ec5')),deck=s.decks[location.hash.split('/')[2]];
      return {print:deck.pr['diregraf-colossus'],rider:s.cardDB['headless-rider'],notes:deck.notes,runs:deck.runs};
    });
    assert.equal(saved.print.id,colossus[1]);
    assert.equal(saved.print.finish,'foil');
    assert.equal(saved.rider.sid,rider[1]);
    assert.deepEqual(saved.notes,[]);
    assert.deepEqual(saved.runs,[]);
    console.log(device+': three imported previews recovered with their exact IDs, including the selected foil');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
