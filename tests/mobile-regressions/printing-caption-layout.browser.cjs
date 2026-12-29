// Printing captions remain complete and the final row clears the action bar.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const prior=require('../fixtures/viewer-printings.json').find(card=>card.set==='fic');
const extra=[];
const alt={...prior,id:'57a3da33-6d6a-417b-b088-8b621e563465',collector_number:'360',tcgplayer_id:882001,prices:{usd:'2.42',usd_foil:'7.52'}};
for(let i=0;i<10;i++)extra.push({...alt,id:'57a3da33-6d6a-417b-b088-8b621e5634'+(10+i),collector_number:String(400+i),set_name:'Secrets of Strixhaven Mystical Archive'});
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
 const host=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  for(const [width,height,installed] of [[320,700,false],[375,812,true],[430,932,false]]){
   const ctx=await browser.newContext({...((width<1000)?devices[wk?'iPhone 13':'Pixel 7']:{hasTouch:true}),viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    const art=prior.image_uris;
    await useLocalLibrary(ctx,'Printing visual QA',{decks:{picker:{id:'picker',name:'A very long private test deck name used for the printing viewport',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1},kind:'built',status:'draft',created:1,edited:1,opened:1,pr:{'sol-ring':{id:prior.id,set:prior.set,set_name:prior.set_name,cn:prior.collector_number,finish:'foil',normal:art.normal,large:art.large,tcg:prior.tcgplayer_id}}}}});
    if(installed)await ctx.addInitScript(()=>Object.defineProperty(navigator,'standalone',{configurable:true,value:true}));
    await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
     const url=new URL(r.request().url());
     if(url.hostname==='api.scryfall.com'&&url.pathname.endsWith('/search'))return r.fulfill({json:{object:'list',data:[prior,alt,...extra],total_cards:12,has_more:false}});
     if(url.hostname==='api.scryfall.com'){
      const card=[prior,alt,...extra].find(x=>url.pathname.endsWith('/'+x.id)||url.pathname.endsWith('/'+x.set+'/'+x.collector_number));
      if(card)return r.fulfill({json:card});
     }
     if(url.hostname==='cards.scryfall.io')return r.fulfill({path:path.join(__dirname,'../../img/sol-ring-lg.webp'),contentType:'image/webp'});
     return r.abort();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(12000);
    await p.goto(host.base+'#/list/picker');
    if(installed)await p.evaluate(()=>document.documentElement.style.setProperty('--sab','34px'));
       await p.getByRole('button',{name:/^Sol Ring.*open card detail/i}).tap();
    const viewer=p.getByRole('dialog',{name:'Card viewer'});
    await viewer.getByRole('button',{name:/Change printing/i}).tap();
    const picker=p.getByRole('dialog',{name:'Choose a printing'}),foot=picker.locator('.pk-foot');
    const current=foot.getByRole('status').filter({hasText:'Current printing'}),use=foot.locator('#pkuse');
    await current.waitFor();

    await p.evaluate(()=>document.fonts.ready);
    const label=(wk?'webkit ':'chromium ')+width+': ';
    const measure=()=>picker.evaluate(el=>{
      const box=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height}};
      const tiles=[...el.querySelectorAll('#pkgrid button[data-pid]')].filter(b=>!b.hidden);
      return {
        tiles:tiles.map(b=>({...box(b),lines:[...b.querySelectorAll(':scope > b,:scope > span:not(.pim),:scope > em')].map(e=>{
          const s=getComputedStyle(e);
          const walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),texts=[];let n;
          while(n=walker.nextNode()){
            if(!n.textContent.trim())continue;
            const range=document.createRange();range.selectNodeContents(n);
            for(const r of range.getClientRects())if(r.width&&r.height)texts.push({text:n.textContent.trim(),top:r.top,bottom:r.bottom,left:r.left,right:r.right});
          }
          return {...box(e),tag:e.tagName,text:e.textContent.trim(),font:s.fontSize,whiteSpace:s.whiteSpace,ellipsis:s.textOverflow,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,texts};
        })})),
        footer:box(el.querySelector('.pk-foot')),
        list:box(el.querySelector('.pk-list')),
        padding:parseFloat(getComputedStyle(el.querySelector('.pk-list')).paddingBottom),
        chips:[...el.querySelectorAll('.pk-filter button')].map(e=>({font:getComputedStyle(e).fontSize,height:box(e).height,radius:getComputedStyle(e).borderRadius,count:getComputedStyle(e.querySelector('.n')).fontSize}))
      };
    });
    const data=await measure();
    assert(data.tiles.length>=9,label+'multiple rows of printings');
    for(const tile of data.tiles){
      assert(Math.abs(tile.height-data.tiles[0].height)<=1,label+'equal tile heights '+JSON.stringify([tile.height,data.tiles[0].height]));
      assert.equal(tile.lines.length,3,label+'three caption lines');
      tile.lines.forEach((line,i)=>{
        assert.equal(line.font,i===0?'15px':'13px',label+line.text);
        assert.equal(line.whiteSpace,'nowrap',label+line.text);
        assert.equal(line.ellipsis,'ellipsis',label+line.text);
        assert(line.top>=tile.top-1&&line.bottom<=tile.bottom+1&&line.left>=tile.left-1&&line.right<=tile.right+1,
          label+'caption outside tile '+JSON.stringify({tile,line}));
        assert(line.scrollHeight<=line.clientHeight+1,label+'vertically clipped caption '+JSON.stringify(line));
        for(const text of line.texts){
          assert(text.top>=line.top-2&&text.bottom<=line.bottom+2,label+'text clipped '+JSON.stringify({line,text}));
        }
        if(i>0)assert(line.top>=tile.lines[i-1].bottom-1,label+'overlapping caption lines');
      });
      const meta=tile.lines[1];
      assert(meta.texts.length>=2,label+'collector number and price '+JSON.stringify(meta));
      const tops=meta.texts.map(t=>t.top);
      assert(Math.max(...tops)-Math.min(...tops)<=3,label+'meta text split across lines '+JSON.stringify(meta));
    }
    assert(data.chips.length>0,label+'filter chips');
    assert.equal(new Set(data.chips.map(c=>JSON.stringify(c))).size,1,label+'consistent filter chips');
    assert.equal(data.chips[0].font,'15px');
    assert.equal(data.chips[0].count,'13px');

    await picker.evaluate(el=>{for(const e of el.querySelectorAll('.sheet-scroll,.pk-list'))e.scrollTop=e.scrollHeight});
    await p.waitForTimeout(100);
    const last=await measure();
    assert(last.padding>=16,label+'scroll area bottom padding');
    assert(last.list.bottom<=last.footer.top+1,label+'scroll area overlaps action bar');
    for(const tile of last.tiles.slice(-3)){
      assert(tile.bottom<=last.footer.top-12,label+'last row clears action bar '+JSON.stringify({tile:tile.bottom,footer:last.footer.top}));
    }
    // The same captions must remain intact after filtering.
    await picker.locator('.pk-filter [data-pf="Foil"]').click();
    const filtered=await measure();
    assert(filtered.tiles.length>0,label+'filtered printings');
    assert(filtered.tiles.every(t=>Math.abs(t.height-filtered.tiles[0].height)<=1),label+'filtered equal heights');
    await foot.getByRole('button',{name:'Cancel',exact:true}).click();
    await picker.waitFor({state:'detached'});
    console.log(label+'printing picker captions and footer clearance passed');
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
