// Existing caller shelf + admitted public detail; no second route or data
// source. All data and accounts are synthetic, loopback only.
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE||'chromium';
assert(['chromium','webkit'].includes(engine));
const root=path.resolve(__dirname,'../..');
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/installed-social/community-decks.css"><link rel="stylesheet" href="/installed-social/installed-ui/search-clear.css"><style>body{margin:0;background:#151617;color:#f0ebe2;font:16px system-ui}#scroll{height:640px;overflow:auto;padding:12px;box-sizing:border-box}.journey-community{display:grid;gap:12px}.journey-community button{display:block;min-height:44px;margin-top:620px}.spacer{height:240px}</style><main id="scroll"><div class="spacer"></div><div data-commander-community-slot><section class="journey-community" id="shelf"></section></div><div class="spacer"></div></main>';
const allowed=new Set(['installed-social/community-decks-client.mjs','installed-social/community-decks-ui.mjs','installed-social/community-decks-state.mjs','installed-social/installed-ui/search-clear.mjs','installed-social/installed-ui/search-clear.css','installed-social/community-decks.css','installed-social/community-discussion-outlet.mjs']);
const server=http.createServer((req,res)=>{
 const name=req.url.slice(1);
 if(!name){res.writeHead(200,{'Content-Type':'text/html'});return res.end(html);}
 if(!allowed.has(name)){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':name.endsWith('.css')?'text/css':'text/javascript'});res.end(fs.readFileSync(path.join(root,name)));
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await ({chromium,webkit}[engine]).launch({headless:true,
    ...(engine==='chromium'&&process.env.EVERCRAFT_QA_CHROMIUM?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}:{} )});
  for(const [width,reducedMotion] of [[320,'no-preference'],[390,'reduce']]){
   const context=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},screen:{width,height:844},reducedMotion,serviceWorkers:'block'});
   try{
    const url='http://127.0.0.1:'+server.address().port;
    await context.route(u=>u.origin!==url,r=>r.abort());
    const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(url);
    await page.evaluate(async()=>{
     const {connectCommunityDiscussionOutlet}=await import('/installed-social/community-discussion-outlet.mjs');
     const {createCommunityDeckClient}=await import('/installed-social/community-decks-client.mjs');
     const id=n=>'50000000-0000-4000-8000-'+String(n).padStart(12,'0');
     const [publication,viewer,creator,printing,comment,receiptA,receiptB]=[1,2,3,4,5,6,7].map(id);
     const at='2026-12-27T10:00:00Z',line={printingId:printing,oracleId:printing,quantity:1,finish:'nonfoil'};
     const shelf=document.querySelector('#shelf'),scrollport=document.querySelector('#scroll');
     const calls=[],invalidations=[],resolved=[];let ctx={state:'guest',subject:null,generation:1},receipt={status:'admitted',generation:receiptA,policyVersion:'fixture-policy'};
     let allowed=true,delayed=false,release,signal,upstream=true,before,firstTrigger;
     const auth={access:'a'.repeat(43),device:'b'.repeat(43)};
     const client=createCommunityDeckClient({enabled:true,brokerURL:'https://api.invalid/',appOrigin:'https://app.invalid/',currentContext:()=>ctx,verifiedSession:async()=>auth,sameSession:s=>s===auth,transport:async(_u,o)=>{
      const action=JSON.parse(o.body).action.split('.')[1];calls.push({action,auth:!!o.headers.Authorization});
      if(action==='feed')throw Error('Duplicate feed');
      if(!allowed)return Response.json({error:'not_found'},{status:404});
      if(action==='detail'){
       if(delayed){delayed=false;signal=o.signal;await new Promise(r=>{release=r;});}
       return Response.json({data:{id:publication,revision:1,format:'commander',creator:{id:creator,name:'Fixture creator'},title:'Fixture publication discussion',description:'Fixture public description',commanders:[line],colorIdentity:['W'],analysis:null,updatedAt:at,publishedAt:at,counts:{likes:1,comments:1},viewer:{liked:true,saved:false},cards:[{...line,printingId:id(8),oracleId:id(9),quantity:99}]}});
      }
      if(action==='comments')return Response.json({data:{items:[{id:comment,parentId:null,creator:{id:creator,name:'Fixture creator'},text:'Fixture public comment',createdAt:at,deckRevision:1,isCreator:true,likeCount:0,replyCount:0,liked:false}],next:null}});
      throw Error('Unexpected action '+action);
     }});
     const bridge=connectCommunityDiscussionOutlet({enabled:true,shelf,scrollport,client,currentContext:()=>ctx,admission:()=>receipt,accountEvents:window,isCurrent:()=>upstream,
      onInvalidate(result){if(shelf.childElementCount||document.querySelector('[data-ec-community-discussion-outlet]'))throw Error('Stale disclosure during invalidation');invalidations.push(result);shelf.textContent='Fresh authority required';},cardName:()=> '',resolveCard:async(printing,oracle)=>{resolved.push([printing,oracle]);return {name:printing===id(8)?'Exact fixture mainboard':'Exact fixture commander'};}});
     const rebuild=()=>{
      const label=document.createElement('h3');label.textContent='Selected build before discussion';
      const b=document.createElement('button');b.textContent='Open deck discussion';b.dataset.communityAction='discussion:'+publication;
      b.addEventListener('click',()=>{before=scrollport.scrollTop;firstTrigger=b;if(!bridge.open(publication))throw Error('Cannot open admitted publication');});
      shelf.replaceChildren(label,b);
     };rebuild();
     window.fixture={calls,invalidations,resolved,rebuild,allows:node=>bridge.allows(node),scroll:()=>({before,after:scrollport.scrollTop}),focusRestored:()=>document.activeElement===firstTrigger,
       delay(){delayed=true;release=null;signal=null;},waiting:()=>!!release,release:()=>release?.(),cancelled:()=>signal?.aborted,
       member(){ctx={state:'member',subject:viewer,generation:ctx.generation+1};window.dispatchEvent(new Event('evercraft:account-changed'));},
       rotate(){receipt={...receipt,generation:receiptB};bridge.invalidate();},deny(){allowed=false;},allow(){allowed=true;},revoke(){receipt=null;bridge.invalidate();},
       reopen:()=>bridge.open(publication),close:()=>bridge.close(),leave(){upstream=false;bridge.dispose();},isOpen:()=>bridge.isOpen()};
    });
    const open=page.getByRole('button',{name:'Open deck discussion'});
    const back=page.getByRole('button',{name:'Back to Commander Discovery'});
    await open.tap();await page.getByText('Fixture public comment',{exact:true}).waitFor();
    assert.equal(await page.locator('#shelf').evaluate(e=>getComputedStyle(e).display),'none');
    assert.equal(await page.locator('#shelf').evaluate(e=>e.hasAttribute('inert')),true);
    assert.deepEqual(await page.evaluate(()=>fixture.calls),[{action:'detail',auth:false},{action:'comments',auth:false}]);
    await page.getByText('1 × Exact fixture commander',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>fixture.resolved.length),1);
    const summary=page.getByText('Decklist (99 cards)',{exact:true});
    assert(await summary.evaluate(node=>fixture.allows(node)));
    assert.equal(await page.locator('#shelf button').evaluate(node=>fixture.allows(node)),false);
    assert.equal(await page.getByText('99 × Exact fixture mainboard',{exact:true}).count(),0);
    await summary.tap();await page.getByText('99 × Exact fixture mainboard',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>fixture.resolved.length),2);
    await summary.tap();
    assert.equal(await page.getByText('99 × Exact fixture mainboard',{exact:true}).isVisible(),false);
    await back.tap();assert(await page.evaluate(()=>fixture.focusRestored()));
    let position=await page.evaluate(()=>fixture.scroll());assert(position.before>0&&position.before===position.after,JSON.stringify(position));
    assert.equal(await page.locator('[data-ec-community-discussion-outlet]').count(),0);
    assert.equal(await page.locator('#shelf').evaluate(e=>e.hasAttribute('inert')),false);
    // Withdrawal or a block while the caller still holds the previously
    // selected deck must not reveal that stale deck upon returning.
    await page.evaluate(()=>fixture.deny());await open.tap();
    await page.getByText('This deck is no longer available.',{exact:true}).waitFor();await back.tap();
    assert.equal(await page.getByText('Selected build before discussion').count(),0);
    assert.deepEqual(await page.evaluate(()=>fixture.invalidations.map(x=>x.reason)),['access-lost']);
    await page.evaluate(()=>{fixture.allow();fixture.rebuild();fixture.delay();});
    await open.tap();await page.waitForFunction(()=>fixture.waiting());
    await page.evaluate(()=>{fixture.member();fixture.release();});
    assert(await page.evaluate(()=>fixture.cancelled()));
    assert.equal(await page.getByText('Fixture publication discussion').count(),0);
    assert.equal(await page.getByText('Selected build before discussion').count(),0);
    assert.deepEqual(await page.evaluate(()=>fixture.invalidations.map(x=>x.reason)),['access-lost','scope-changed']);
    await page.evaluate(()=>fixture.rebuild());await open.tap();await page.getByText('Fixture public comment',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>fixture.calls.slice(-2)),[{action:'detail',auth:true},{action:'comments',auth:true}]);
    const send=page.getByRole('button',{name:'Post comment'});assert(await send.evaluate(node=>fixture.allows(node)));assert(await page.getByRole('textbox',{name:'Comment',exact:true}).evaluate(node=>fixture.allows(node)));
    assert.deepEqual(await send.evaluate(n=>[getComputedStyle(n).backgroundColor,getComputedStyle(n).color]),['rgb(173, 177, 181)','rgb(19, 19, 19)']);
    assert.equal(await page.getByRole('button',{name:'Unlike'}).evaluate(n=>getComputedStyle(n).color),'rgb(236, 236, 238)');
    await page.getByRole('textbox',{name:'Comment',exact:true}).fill('Unsent fixture comment');
    await page.evaluate(()=>fixture.rotate());
    assert.equal(await page.getByText('Selected build before discussion').count(),0);
    assert.equal(await page.getByRole('textbox',{name:'Comment',exact:true}).count(),0);
    assert.deepEqual(await page.evaluate(()=>fixture.invalidations.map(x=>x.reason)),['access-lost','scope-changed','scope-changed']);
    await page.evaluate(()=>fixture.rebuild());await open.tap();await page.getByText('Fixture public comment',{exact:true}).waitFor();
    await page.evaluate(()=>fixture.close());
    assert.equal(await page.locator('[data-ec-community-discussion-outlet]').count(),0);
    await open.tap();await page.getByText('Fixture public comment',{exact:true}).waitFor();
    await page.evaluate(()=>fixture.leave());
    assert.equal(await page.getByText('Fixture public comment').count(),0);
    assert.equal(await page.locator('[data-ec-community-discussion-outlet]').count(),0);
    assert.equal(await page.evaluate(()=>fixture.reopen()),false);
    assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c.action==='feed').length),0);
    assert.deepEqual(errors,[]);
    console.log(engine,width,'admitted discussion outlet; shared scroll/focus; access-loss fence; account teardown; EverCraft Silver White PASS');
   }finally{await context.close();}
  }
 }finally{await browser?.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
