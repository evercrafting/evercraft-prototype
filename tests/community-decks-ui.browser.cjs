const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=path.resolve(__dirname,'..');
const engine=process.argv[2]||'chromium';
if(!['chromium','webkit'].includes(engine))throw Error('Unknown browser engine');
const pageHTML='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/installed-social/community-decks.css"><link rel="stylesheet" href="/installed-social/installed-ui/search-clear.css"><style>body{background:#151617;color:#f0ebe2;margin:12px;font:16px system-ui}</style><main id="root"><p>Existing route</p></main>';
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(pageHTML);}
 const name=req.url.slice(1);
 if(!['installed-social/community-decks-client.mjs','installed-social/community-decks-ui.mjs','installed-social/community-decks-state.mjs','installed-social/installed-ui/search-clear.mjs','installed-social/installed-ui/search-clear.css','installed-social/community-decks.css'].includes(name)){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':name.endsWith('.css')?'text/css':'text/javascript'});res.end(fs.readFileSync(path.join(root,name)));
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 // The protected registry supplies the pinned Chromium binary as EVERCRAFT_QA_CHROMIUM.
 // Preserve the standalone fixture's legacy executable override for local callers.
 const executable=process.env.EVERCRAFT_QA_CHROMIUM||process.env.EVERCRAFT_CHROMIUM_EXECUTABLE;
 const browser=await ({chromium,webkit}[engine]).launch({headless:true,...(engine==='chromium'&&executable?{executablePath:executable,args:['--no-sandbox']}:{})});
 try{
  for(const width of [320,390]){
   const profile=engine==='webkit'?devices['iPhone 13']:devices['Pixel 7'];
   const ctx=await browser.newContext({...profile,viewport:{width,height:844},screen:{width,height:844}});
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port);
   await page.evaluate(async()=>{
    const {mountCommunityDecks}=await import('/installed-social/community-decks-ui.mjs');
    const {createCommunityDeckClient}=await import('/installed-social/community-decks-client.mjs');
    const root=document.querySelector('#root'),A='00000000-0000-4000-8000-000000000001',D='00000000-0000-4000-8000-000000000003',P='00000000-0000-4000-8000-000000000004',C='00000000-0000-4000-8000-000000000005',L='00000000-0000-4000-8000-000000000006';
    const at='2026-12-20T12:00:00Z',line={printingId:L,oracleId:L,quantity:1,finish:'foil'};
    let account={state:'guest',subject:null,generation:0},active={access:'a'.repeat(43),device:'b'.repeat(43)},liked=false,saved=false,commentLiked=false,version=0,isPublic=false,thread=[],calls=[],shares=[],copies=[],signins=0,reportCount=0,delayNext=false,delayed=null,failFeed=false,failComments=false,failPost=false,failReport=false,paged=false,withdrawn=false;
    const commentReceipts=new Map(),reportReceipts=new Map(),P2='00000000-0000-4000-8000-000000000007';
    const publicDeck=()=>({id:P,revision:Math.max(version,1),format:'commander',creator:{id:A,name:'Fixture Creator'},title:'Fixture Commander Deck',description:'A public description',commanders:[line],colorIdentity:['W'],analysis:{policyVersion:'fixture-policy',bracket:3,strategyIds:['tokens']},updatedAt:at,publishedAt:at,counts:{likes:liked?1:0,comments:thread.length},viewer:{liked,saved},cards:[{...line,quantity:99,finish:'nonfoil'}]});
    const visibleComments=p=>thread.filter(c=>c.parentId===(p??null)&&!c.deleted).map(c=>({...c,likeCount:commentLiked?1:0,replyCount:thread.filter(z=>z.parentId===c.id&&!z.deleted).length,liked:commentLiked}));
    const transport=async(url,opt)=>{
      const body=JSON.parse(opt.body),action=body.action.split('.')[1];calls.push({body,auth:!!opt.headers.Authorization});
      let data;
      if(action==='feed'){
       if(failFeed){failFeed=false;return Response.json({error:'unavailable'},{status:503});}
       data=body.query==='nomatch'?{items:[],next:null}:paged?(body.cursor?{items:[{...publicDeck(),id:P2,title:'Second page deck'}],next:null}:{items:[publicDeck(),...Array.from({length:12},(_,i)=>({...publicDeck(),id:'00000000-0000-4000-9000-'+String(i+100).padStart(12,'0'),title:'Archive deck '+i}))],next:P2}):{items:[publicDeck()],next:null};
       if(delayNext){delayNext=false;const old={items:[{...publicDeck(),title:'OLD ACCOUNT CANARY'}],next:null};await new Promise(r=>delayed=r);return Response.json({data:old});}
      }else if(action==='detail'){if(withdrawn)return Response.json({error:'not_found'},{status:404});data=body.publicationId===P2?{...publicDeck(),id:P2,title:'Second page deck'}:publicDeck();}
      else if(action==='ownerState')data={revision:'a'.repeat(64),version,active:isPublic,publicationId:version?P:null};
      else if(action==='publish'){version++;isPublic=true;data={publicationId:P,version};}
      else if(action==='withdraw'){version++;isPublic=false;data={publicationId:P,version};}
      else if(action==='comments'){if(failComments){failComments=false;return Response.json({error:'unavailable'},{status:503});}data={items:visibleComments(body.parentId),next:null};}
      else if(action==='comment'){if(!commentReceipts.has(body.requestId)){const id=crypto.randomUUID();thread.push({id,parentId:body.parentId??null,creator:{id:A,name:'Fixture Creator'},text:body.text,createdAt:at,deckRevision:Math.max(version,1),isCreator:true});commentReceipts.set(body.requestId,id);}data={commentId:commentReceipts.get(body.requestId)};if(failPost){failPost=false;return Response.json({error:'unavailable'},{status:503});}}
      else if(action==='editComment'){thread.find(c=>c.id===body.commentId).text=body.text;data={commentId:body.commentId};}
      else if(action==='deleteComment'){thread.find(c=>c.id===body.commentId).deleted=true;data={commentId:body.commentId};}
      else if(action==='react'){if(withdrawn)return Response.json({error:'not_found'},{status:404});if(body.kind==='like')liked=body.enabled;else if(body.kind==='save')saved=body.enabled;else commentLiked=body.enabled;data={enabled:body.enabled};}
      else if(action==='report'){if(!reportReceipts.has(body.requestId)){reportCount++;reportReceipts.set(body.requestId,crypto.randomUUID());}data={reportId:reportReceipts.get(body.requestId)};if(failReport){failReport=false;return Response.json({error:'unavailable'},{status:503});}}
      else throw Error('Unexpected action '+action);
      return Response.json({data});
    };
    const client=createCommunityDeckClient({enabled:true,brokerURL:'https://api.invalid/',appOrigin:'https://app.invalid',currentContext:()=>account,verifiedSession:async()=>active,sameSession:s=>s===active,transport});
    if(mountCommunityDecks({enabled:false,root,client})!==null||root.textContent!=='Existing route')throw Error('Disabled mount touched host');
    const ui=mountCommunityDecks({enabled:true,root,client,currentContext:()=>account,accountEvents:window,cardName:()=> 'Fixture Plains',renderArtwork:(node,prints)=>{node.textContent=prints.length?'Reviewed art fixture':'';},sharePublication:d=>{shares.push(d.id)},copyPublicDeck:d=>{copies.push([d.id,d.cards.length])},signIn:()=>{signins++},strategies:[{id:'tokens',label:'Tokens'}]});
    window.fixture={ui,D,P,calls,shares,copies,get reportCount(){return reportCount},get signins(){return signins},pageMode(value){paged=value;void ui.openFeed();},failFeed(){failFeed=true;void ui.openFeed();},failComments(){failComments=true;},failPost(){failPost=true;},failReport(){failReport=true;},withdraw(){withdrawn=true;},setMember(){account={state:'member',subject:A,generation:account.generation+1};window.dispatchEvent(new Event('evercraft:account-changed'));},setGuest(){account={state:'guest',subject:null,generation:account.generation+1};window.dispatchEvent(new Event('evercraft:account-changed'));},delay(){delayNext=true;void ui.openFeed();},ready(){return !!delayed;},release(){delayed?.();}};
   });
   await page.getByRole('button',{name:'Fixture Commander Deck'}).waitFor();
   await page.evaluate(()=>fixture.failFeed());
   await page.getByRole('button',{name:'Retry decks',exact:true}).click();
   await page.getByRole('button',{name:'Fixture Commander Deck'}).waitFor();
   await page.evaluate(()=>fixture.pageMode(true));
   await page.getByRole('button',{name:'Load more',exact:true}).click();
   const second=page.getByRole('button',{name:'Second page deck',exact:true});
   await second.click();await page.getByRole('heading',{name:'Second page deck'}).waitFor();
   await page.getByRole('button',{name:'Back to community decks'}).click();
   await second.waitFor();await page.waitForFunction(()=>document.activeElement?.textContent==='Second page deck');
   await page.evaluate(()=>fixture.pageMode(false));await page.getByRole('button',{name:'Fixture Commander Deck'}).waitFor();
   await page.getByLabel('Search community decks').fill('nomatch');await page.getByRole('button',{name:'Search',exact:true}).click();await page.getByText('No published decks match these filters.').waitFor();
   await page.getByLabel('Search community decks').fill('');await page.getByRole('button',{name:'Search',exact:true}).click();
   await page.getByLabel('Bracket',{exact:true}).selectOption('3');await page.getByLabel('Color',{exact:true}).selectOption('W');await page.getByLabel('Strategy',{exact:true}).selectOption('tokens');await page.getByLabel('Sort',{exact:true}).selectOption('top');
   await page.getByRole('button',{name:'Fixture Commander Deck'}).click();await page.getByRole('heading',{name:'Fixture Commander Deck'}).waitFor();
   await page.getByText('99 × Fixture Plains').waitFor();assert.equal(await page.getByRole('button',{name:'Like',exact:true}).count(),0);
   await page.getByRole('button',{name:'Sign in to like, save or comment'}).click();assert.equal(await page.evaluate(()=>fixture.signins),1);
   assert.ok(await page.evaluate(()=>fixture.calls.every(x=>!x.auth)));
   await page.evaluate(()=>{fixture.setMember();fixture.failComments();});await page.getByRole('button',{name:'Fixture Commander Deck'}).click();
   await page.getByRole('button',{name:'Retry comments',exact:true}).click();await page.getByText('No comments yet.',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Like',exact:true}).click();await page.getByRole('button',{name:'Unlike',exact:true}).waitFor();
   await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('button',{name:'Unsave',exact:true}).waitFor();
   await page.getByRole('button',{name:'Share deck'}).click();await page.getByRole('button',{name:'Copy deck'}).click();assert.deepEqual(await page.evaluate(()=>[fixture.shares.length,fixture.copies.length]),[1,1]);
   await page.evaluate(()=>fixture.failPost());await page.getByRole('textbox',{name:'Comment',exact:true}).fill('First comment');await page.getByRole('button',{name:'Post comment'}).click();
   await page.getByText('Community decks are unavailable right now. Please try again.',{exact:true}).waitFor();
   assert.equal(await page.getByRole('textbox',{name:'Comment',exact:true}).inputValue(),'First comment');
   await page.getByRole('button',{name:'Post comment'}).click();await page.getByText('First comment',{exact:true}).waitFor();
   assert.equal(await page.getByText('First comment',{exact:true}).count(),1);
   assert.ok(await page.evaluate(()=>{const requests=fixture.calls.filter(c=>c.body.action==='communityDecks.comment');return requests.length===2&&requests[0].body.requestId===requests[1].body.requestId;}));
   await page.getByRole('button',{name:'Reply',exact:true}).click();await page.getByRole('textbox',{name:'Reply',exact:true}).fill('A reply');
   await page.getByRole('button',{name:'Reply',exact:true}).click();await page.getByRole('button',{name:'Reply',exact:true}).click();
   assert.equal(await page.getByRole('textbox',{name:'Reply',exact:true}).inputValue(),'A reply');
   await page.getByRole('button',{name:'Unlike',exact:true}).click();await page.getByRole('button',{name:'Like',exact:true}).waitFor();
   assert.equal(await page.getByRole('textbox',{name:'Reply',exact:true}).inputValue(),'A reply');
   await page.getByRole('button',{name:'Like (0)',exact:true}).first().click();await page.getByRole('button',{name:'Unlike (1)',exact:true}).first().waitFor();
   assert.equal(await page.getByRole('textbox',{name:'Reply',exact:true}).inputValue(),'A reply');
   await page.getByRole('button',{name:'Post reply'}).click();await page.getByText('A reply',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Edit',exact:true}).first().click();await page.getByRole('textbox',{name:'Edited comment'}).fill('Edited comment');await page.getByRole('button',{name:'Save changes'}).click();await page.getByText('Edited comment',{exact:true}).waitFor();
   await page.evaluate(()=>fixture.failReport());await page.getByRole('button',{name:'Report deck'}).click();await page.getByLabel('Reason').selectOption('spam');await page.getByRole('button',{name:'Submit report'}).click();
   await page.getByText('Community decks are unavailable right now. Please try again.',{exact:true}).waitFor();await page.getByRole('button',{name:'Submit report'}).click();
   await page.getByText('Report submitted.').waitFor();assert.equal(await page.evaluate(()=>fixture.reportCount),1);
   await page.evaluate(()=>fixture.ui.openPublication({deckId:fixture.D,title:'Selected saved deck'}));
   const publish=page.getByRole('button',{name:'Publish deck',exact:true});await publish.waitFor();assert.equal(await publish.isEnabled(),false);assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c.body.action==='communityDecks.publish').length),0);
   await page.getByRole('textbox',{name:'Public description'}).fill('Selected description');await page.getByRole('checkbox',{name:'Publish this exact saved version publicly.'}).check();await publish.click();await page.getByRole('heading',{name:'Fixture Commander Deck'}).waitFor();
   const publication=await page.evaluate(()=>fixture.calls.find(c=>c.body.action==='communityDecks.publish'));assert.equal(publication.body.confirmedRevision,'a'.repeat(64));assert.equal(publication.body.description,'Selected description');assert.equal(publication.auth,true);
   await page.evaluate(()=>fixture.ui.openPublication({deckId:fixture.D,title:'Selected saved deck'}));await page.getByRole('button',{name:'Withdraw public deck'}).click();assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c.body.action==='communityDecks.withdraw').length),0);await page.getByRole('button',{name:'Withdraw',exact:true}).click();await page.getByRole('heading',{name:'Community decks'}).waitFor();
   await page.evaluate(()=>fixture.delay());await page.waitForFunction(()=>fixture.ready());await page.evaluate(()=>{fixture.setGuest();fixture.release();});await page.getByRole('button',{name:'Fixture Commander Deck'}).waitFor();assert.equal(await page.getByText('OLD ACCOUNT CANARY',{exact:true}).count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   assert.equal(await page.getByRole('button',{name:'Search',exact:true}).evaluate(n=>n.getBoundingClientRect().height>=44),true);
   await page.evaluate(()=>fixture.setMember());await page.getByRole('button',{name:'Fixture Commander Deck'}).click();
   await page.getByRole('heading',{name:'Fixture Commander Deck'}).waitFor();await page.evaluate(()=>fixture.withdraw());
   await page.getByRole('button',{name:/(?:^Like$|^Unlike$)/}).click();await page.getByText('This deck is no longer available.',{exact:true}).waitFor();
   assert.equal(await page.getByRole('heading',{name:'Fixture Commander Deck'}).count(),0);
   assert.deepEqual(errors,[]);
   console.log(engine,width,'community UI fixture PASS');await ctx.close();
  }
 }finally{await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
