// Admitted direct detail uses the existing Community Decks UI and transport.
// Synthetic loopback fixtures only; no account, public deck or provider write.
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE||'chromium';
assert(['chromium','webkit'].includes(engine));
const root=path.resolve(__dirname,'../..');
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/installed-social/community-decks.css"><link rel="stylesheet" href="/installed-social/installed-ui/search-clear.css"><style>body{margin:0;background:#151617;color:#f0ebe2;font:16px system-ui}#caller,#detail{height:480px;overflow:auto;padding:12px;box-sizing:border-box}#caller button{display:block;min-height:44px;margin-top:700px}#detail[hidden],#caller[hidden]{display:none}</style><main id="caller"><p>Commander Discovery</p><button id="open">Open published deck</button></main><section id="detail" hidden></section>';
const names=new Set(['installed-social/community-decks-client.mjs','installed-social/community-decks-ui.mjs','installed-social/community-decks-state.mjs','installed-social/installed-ui/search-clear.mjs','installed-social/installed-ui/search-clear.css','installed-social/community-decks.css']);
const server=http.createServer((req,res)=>{
  const name=req.url.slice(1);
  if(!name){res.writeHead(200,{'Content-Type':'text/html'});return res.end(html);}
  if(!names.has(name)){res.writeHead(404).end();return;}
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
          const {mountCommunityDecks}=await import('/installed-social/community-decks-ui.mjs');
          const {createCommunityDeckClient}=await import('/installed-social/community-decks-client.mjs');
          const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
          const [publication,viewer,creator,printing,comment,admissionId,otherAdmission]=[1,2,3,4,5,6,7].map(id);
          const at='2026-12-27T10:00:00Z',line={printingId:printing,oracleId:printing,quantity:1,finish:'nonfoil'};
          const caller=document.querySelector('#caller'),detail=document.querySelector('#detail'),open=document.querySelector('#open');
          let ctx={state:'guest',subject:null,generation:1},receipt={status:'admitted',generation:admissionId,policyVersion:'fixture-policy'};
          const auth={access:'a'.repeat(43),device:'b'.repeat(43)};
          const calls=[],returns=[];let controller,ui,delayNext=false,releaseDelayed,oldSignal,denied=false,scrollAtEntry;
          const transport=async(_url,options)=>{
            const payload=JSON.parse(options.body),action=payload.action.split('.')[1];calls.push({action,auth:!!options.headers.Authorization});
            if(action==='feed')throw Error('direct detail requested another feed');
            if(denied)return Response.json({error:'not_found'},{status:404});
            const deck={id:publication,revision:1,format:'commander',creator:{id:creator,name:'Fixture creator'},title:'Native publication detail',description:'Published description',commanders:[line],colorIdentity:['W'],analysis:null,updatedAt:at,publishedAt:at,counts:{likes:0,comments:1},viewer:{liked:false,saved:false},cards:[{...line,quantity:99}]};
            if(action==='detail'){
              if(delayNext){delayNext=false;oldSignal=options.signal;await new Promise(resolve=>{releaseDelayed=resolve;});return Response.json({data:{...deck,title:'STALE PUBLICATION CANARY'}});}
              return Response.json({data:deck});
            }
            if(action==='comments')return Response.json({data:{items:[{id:comment,parentId:null,creator:{id:creator,name:'Fixture creator'},text:'Public comment fixture',createdAt:at,deckRevision:1,isCreator:true,likeCount:0,replyCount:0,liked:false}],next:null}});
            throw Error('Unexpected action '+action);
          };
          const client=createCommunityDeckClient({enabled:true,brokerURL:'https://api.invalid/',appOrigin:'https://app.invalid/',currentContext:()=>ctx,verifiedSession:async()=>auth,sameSession:s=>s===auth,transport});
          const ports=()=>({enabled:true,root:detail,client,currentContext:()=>ctx,accountEvents:window,initialPublicationId:publication,admission:()=>receipt,returnLabel:'Back to Commander Discovery',signal:controller?.signal,scrollport:detail,cardName:()=> 'Fixture printing',returnToCaller:result=>{
            if(detail.childElementCount!==0)throw Error('Publication DOM not cleared before returning');
            returns.push(result);detail.hidden=true;caller.hidden=false;caller.scrollTop=scrollAtEntry;open.focus({preventScroll:true});
          }});
          open.onclick=()=>{
            scrollAtEntry=caller.scrollTop;caller.hidden=true;detail.hidden=false;controller=new AbortController();
            ui=mountCommunityDecks(ports());
          };
          window.directFixture={calls,returns,publication,open:()=>open.click(),delay(){delayNext=true;releaseDelayed=null;oldSignal=null;},
            waiting:()=>!!releaseDelayed,release:()=>releaseDelayed?.(),aborted:()=>oldSignal?.aborted,
            scopeChange(){ctx={state:'member',subject:viewer,generation:ctx.generation+1};window.dispatchEvent(new Event('evercraft:account-changed'));},
            sameScope(){window.dispatchEvent(new Event('evercraft:account-changed'));},
            rotate(){receipt={...receipt,generation:otherAdmission};ui.invalidate();},
            invalidate(){receipt=null;ui.invalidate();},
            abort(){controller.abort();detail.hidden=true;caller.hidden=false;},
            unadmitted(){return mountCommunityDecks(ports())===null;},
            deny(){denied=true;},allow(){denied=false;},scroll:()=>({before:scrollAtEntry,after:caller.scrollTop})};
        });
        await page.locator('#open').click();
        await page.getByRole('heading',{name:'Native publication detail'}).waitFor();
        await page.getByText('Public comment fixture',{exact:true}).waitFor();
        assert.deepEqual(await page.evaluate(()=>directFixture.calls),[{action:'detail',auth:false},{action:'comments',auth:false}]);
        await page.evaluate(()=>directFixture.sameScope());
        assert.equal(await page.getByRole('heading',{name:'Native publication detail'}).count(),1);
        await page.getByRole('button',{name:'Back to Commander Discovery'}).click();
        assert.equal(await page.locator('#detail').evaluate(n=>n.childElementCount),0);
        assert.equal(await page.evaluate(()=>document.activeElement?.id),'open');
        const scroll=await page.evaluate(()=>directFixture.scroll());assert(scroll.before>0&&scroll.before===scroll.after,JSON.stringify(scroll));
        assert.deepEqual(await page.evaluate(()=>directFixture.returns.map(r=>r.reason)),['back']);
        // Both explicit navigation and account change cancel pending reads and
        // prevent delayed prior-scope content from repopulating the host.
        await page.evaluate(()=>directFixture.delay());await page.locator('#open').click();await page.waitForFunction(()=>directFixture.waiting());
        await page.getByRole('button',{name:'Back to Commander Discovery'}).click();
        assert(await page.evaluate(()=>directFixture.aborted()));await page.evaluate(()=>directFixture.release());
        await page.evaluate(()=>directFixture.delay());await page.locator('#open').click();await page.waitForFunction(()=>directFixture.waiting());
        await page.evaluate(()=>{directFixture.scopeChange();directFixture.release();});
        assert(await page.evaluate(()=>directFixture.aborted()));
        assert.deepEqual(await page.evaluate(()=>directFixture.returns.map(r=>r.reason)),['back','back','scope-changed']);
        assert.equal(await page.getByText('STALE PUBLICATION CANARY').count(),0);
        // Reopening is member-authenticated, but the prior guest entry never
        // silently switches to member. Identical receipt events do not remount.
        await page.locator('#open').click();await page.getByText('Public comment fixture',{exact:true}).waitFor();
        assert.deepEqual(await page.evaluate(()=>directFixture.calls.slice(-2)),[{action:'detail',auth:true},{action:'comments',auth:true}]);
        await page.getByRole('textbox',{name:'Comment',exact:true}).fill('Unsent discussion draft');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
        await page.evaluate(()=>directFixture.rotate());
        assert.equal(await page.locator('#detail').evaluate(n=>n.childElementCount),0);
        assert.equal(await page.getByRole('textbox',{name:'Comment',exact:true}).count(),0);
        await page.locator('#open').click();await page.getByText('Public comment fixture',{exact:true}).waitFor();
        await page.evaluate(()=>directFixture.abort());assert.equal(await page.locator('#detail').evaluate(n=>n.childElementCount),0);
        assert.deepEqual(await page.evaluate(()=>directFixture.returns.map(r=>r.reason)),['back','back','scope-changed','scope-changed']);
        await page.evaluate(()=>directFixture.deny());await page.locator('#open').click();await page.getByText('This deck is no longer available.',{exact:true}).waitFor();
        assert.equal(await page.getByRole('heading',{name:'Native publication detail'}).count(),0);
        await page.getByRole('button',{name:'Back to Commander Discovery'}).click();
        await page.evaluate(()=>{directFixture.allow();directFixture.invalidate();});
        assert(await page.evaluate(()=>directFixture.unadmitted()));
        assert.equal(await page.evaluate(()=>directFixture.calls.filter(c=>c.action==='feed').length),0);
        assert.deepEqual(errors,[]);
        console.log(engine,width,'direct publication, borrowed admission, exact caller focus/scroll, late read cancellation, no duplicate feed PASS');
      }finally{await context.close();}
    }
  }finally{await browser?.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
