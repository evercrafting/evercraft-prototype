import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityDeckClient} from '../installed-social/community-decks-client.mjs';
import {prepareInstalledVisibilitySelection} from '../account-sync/installed-shell-bootstrap.mjs';
import {currentStateCopy} from '../deck-visibility/visibility-ui.mjs';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',D='00000000-0000-4000-8000-000000000003',P='00000000-0000-4000-8000-000000000004',R='00000000-0000-4000-8000-000000000005';
const REV='a'.repeat(64),at='2026-12-20T12:00:00Z';
const line={printingId:B,oracleId:A,quantity:1,finish:'foil'};
const published={id:P,revision:1,format:'commander',creator:{id:A,name:'Test author',email:'private@invalid.test'},title:'Synthetic deck',description:'Public',commanders:[line],colorIdentity:['W'],analysis:null,updatedAt:at,publishedAt:at,counts:{likes:0,comments:0},viewer:{liked:false,saved:true},cards:[{...line,quantity:99}],privateNotes:'never display'};
const state={revision:REV,version:0,active:false,publicationId:null};
function make({enabled=true,guest=false,handler}={}){
 let context=guest?{state:'guest',subject:null,generation:0}:{state:'member',subject:A,generation:1};
 let active={access:'a'.repeat(43),device:'b'.repeat(43)},calls=[],renewals=0;
 const client=createCommunityDeckClient({enabled,brokerURL:'https://api.invalid/',appOrigin:'https://app.invalid',currentContext:()=>context,
   verifiedSession:async()=>{renewals++;return active;},sameSession:x=>x===active,newId:()=>R,
   transport:async(url,options)=>{const body=JSON.parse(options.body);calls.push({url:String(url),options,body});const out=handler?await handler(body,options):{data:body.action.endsWith('.feed')?{items:[published],next:null}:body.action.endsWith('.detail')?published:body.action.endsWith('.ownerState')?state:{publicationId:P,version:1}};return out instanceof Response?out:Response.json(out);}
 });
 return {client,calls,renewals:()=>renewals,setContext:x=>{context=x;},revoke:()=>{active={access:'c'.repeat(43),device:'d'.repeat(43)};}};
}
test('default-off client makes no request or session call',async()=>{
 const m=make({enabled:false});await assert.rejects(m.client.feed(),{status:503});assert.equal(m.calls.length,0);assert.equal(m.renewals(),0);
});
test('only admitted HTTPS service origin, no same-origin or path',()=>{
 for(const brokerURL of ['http://api.invalid/','https://app.invalid/','https://api.invalid/path']){
   assert.throws(()=>createCommunityDeckClient({brokerURL,appOrigin:'https://app.invalid'}),TypeError);
 }
});
test('genuine guest feed is credentialless, projects away private and member fields',async()=>{
 const m=make({guest:true});const out=await m.client.feed({colors:['W'],sort:'newest'});assert.equal(out.items[0].title,'Synthetic deck');
 assert.equal(out.items[0].viewer,undefined);assert.equal(out.items[0].cards,undefined);assert.equal(out.items[0].creator.email,undefined);assert.equal(out.items[0].privateNotes,undefined);
 const {url,options,body}=m.calls[0];assert.equal(url,'https://api.invalid/account/community/decks');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,undefined);assert.equal(m.renewals(),0);assert.equal(body.action,'communityDecks.feed');
});
test('guest cannot send mutations or owner state and unknown account never falls back',async()=>{
 const m=make({guest:true});await assert.rejects(m.client.preparePublication(D),{status:401});await assert.rejects(m.client.react({publicationId:P,kind:'like',enabled:true}),{status:401});m.setContext({state:'unknown',subject:null,generation:1});await assert.rejects(m.client.feed(),{status:401});assert.equal(m.calls.length,0);
});
test('member uses shared verified-device headers without identity/body credential leakage',async()=>{
 const m=make();const x=await m.client.detail(P);assert.equal(x.viewer.saved,true);assert.equal(x.cards[0].quantity,99);assert.equal(x.privateNotes,undefined);
 const {options,body}=m.calls[0];assert.match(options.headers.Authorization,/^Bearer a{43}$/);assert.equal(options.headers['X-EverCraft-Device'],'b'.repeat(43));
 assert.deepEqual(body,{action:'communityDecks.detail',publicationId:P});assert.equal(m.renewals(),1);
});
test('reject invalid caller identity, filters and action parameter injection before any transport',async()=>{
 const m=make();for(const params of [{ownerId:A},{colors:['W','W']},{cursor:'not-uuid'},{action:'communityDecks.publish'}])await assert.rejects(m.client.feed(params),{status:400});
 await assert.rejects(m.client.react({publicationId:P,kind:'comment-like',enabled:true}),{status:400});assert.equal(m.calls.length,0);
});
test('member response on previous generation is discarded before response consumption',async()=>{
 let resolve;const m=make({handler:()=>new Promise(r=>resolve=r)});const pending=m.client.feed();await Promise.resolve();assert.equal(m.calls.length,1);m.setContext({state:'member',subject:B,generation:2});resolve({data:{items:[published],next:null}});await assert.rejects(pending,{status:401});
});
test('guest response is discarded even if sign in then sign out returns to guest',async()=>{
 let resolve;const m=make({guest:true,handler:()=>new Promise(r=>resolve=r)});const pending=m.client.feed();m.setContext({state:'member',subject:A,generation:1});m.setContext({state:'guest',subject:null,generation:2});resolve({data:{items:[published],next:null}});await assert.rejects(pending,{status:401});
});
test('same account with revoked or replaced device cannot receive prior result',async()=>{
 let resolve;const m=make({handler:()=>new Promise(r=>resolve=r)});const pending=m.client.detail(P);await Promise.resolve();m.revoke();resolve({data:published});await assert.rejects(pending,{status:401});
});
test('explicit selected revision consent only; receipt validates exact version and opaque ID',async()=>{
 const m=make();const selection=await m.client.preparePublication(D);assert.deepEqual(selection,{deckId:D,...state});assert.equal(m.calls.length,1);
 await assert.rejects(m.client.confirmPublication(selection,{confirmed:false}),{status:400});await assert.rejects(m.client.confirmPublication({...selection},{confirmed:true}),{status:400});assert.equal(m.calls.length,1);
 const output=await m.client.confirmPublication(selection,{confirmed:true,description:'Public description'});
 assert.deepEqual(output,{publicationId:P,version:1});assert.deepEqual(m.calls[1].body,{action:'communityDecks.publish',deckId:D,confirmedRevision:REV,expectedVersion:0,requestId:R,visibility:'public',description:'Public description'});
 await assert.rejects(m.client.confirmPublication(selection,{confirmed:true}),{status:400});assert.equal(m.calls.length,2);
});
test('ambiguous network failure cannot silently retry or change immutable consent',async()=>{
 let count=0;const m=make({handler:body=>{if(body.action.endsWith('ownerState'))return {data:state};if(++count===1)throw Error('network');return {data:{publicationId:P,version:1}};}});
 const h=await m.client.preparePublication(D);
 await assert.rejects(m.client.confirmPublication(h,{confirmed:true,description:'First'}));assert.equal(count,1);
 await assert.rejects(m.client.confirmPublication(h,{confirmed:true,description:'Different'}),{status:409});assert.equal(count,1);
 await m.client.confirmPublication(h,{confirmed:true,description:'First'});assert.deepEqual(m.calls[1].body,m.calls[2].body);
});
test('stale confirmation requires new selected revision; account switch invalidates prior handle',async()=>{
 const m=make({handler:body=>body.action.endsWith('ownerState')?{data:state}:Response.json({error:'stale_or_unsupported'},{status:409})});
 const h=await m.client.preparePublication(D);await assert.rejects(m.client.confirmPublication(h,{confirmed:true}),{status:409,code:'stale_or_unsupported'});
 await assert.rejects(m.client.confirmPublication(h,{confirmed:true}),{status:400});const h2=await m.client.preparePublication(D);
 m.setContext({state:'member',subject:B,generation:2});await assert.rejects(m.client.confirmPublication(h2,{confirmed:true}),{status:401});assert.equal(m.calls.length,3);
});
test('withdraw requires an active owner-selected handle and exact version receipt',async()=>{
 const m=make({handler:body=>body.action.endsWith('ownerState')?{data:{revision:REV,version:3,active:true,publicationId:P}}:{data:{publicationId:P,version:4}}});
 const h=await m.client.preparePublication(D);await assert.rejects(m.client.confirmWithdrawal(h,{confirmed:false}),{status:400});
 assert.deepEqual(await m.client.confirmWithdrawal(h,{confirmed:true}),{publicationId:P,version:4});
 assert.deepEqual(m.calls[1].body,{action:'communityDecks.withdraw',publicationId:P,expectedVersion:3,requestId:R});
});
test('wrong identity or confirmation response fails closed, and backend error text is not leaked',async()=>{
 const m=make({handler:()=>({data:{...published,id:B}})});await assert.rejects(m.client.detail(P),{status:502});
 const n=make({handler:()=>Response.json({error:'internal private diagnostics'},{status:503})});await assert.rejects(n.client.feed(),{status:503,code:'unavailable'});
});
test('response read is bounded and malformed JSON is rejected',async()=>{
 const m=make({handler:()=>new Response('x'.repeat(2*1024*1024+1),{status:200})});await assert.rejects(m.client.feed(),{status:502});
 const n=make({handler:()=>new Response('{bad',{status:200})});await assert.rejects(n.client.feed(),{status:502});
});
test('discussion, reaction and report commands stay scoped to selected public ID',async()=>{
 const m=make({handler:body=>body.action.endsWith('.comments')?{data:{items:[{id:R,parentId:null,creator:{id:A,name:'Creator'},text:'Comment',createdAt:at,deckRevision:1,isCreator:true}],next:null}}:body.action.endsWith('.react')?{data:{enabled:body.enabled}}:body.action.endsWith('.report')?{data:{reportId:R}}:{data:{commentId:R}}});
 assert.equal((await m.client.comments(P)).items[0].text,'Comment');
 assert.deepEqual(await m.client.comment({publicationId:P,requestId:R,text:'Example'}),{commentId:R});
 assert.deepEqual(await m.client.editComment({publicationId:P,requestId:R,commentId:R,text:'Edit'}),{commentId:R});
 assert.deepEqual(await m.client.deleteComment({publicationId:P,requestId:R,commentId:R}),{commentId:R});
 assert.deepEqual(await m.client.react({publicationId:P,kind:'like',enabled:true}),{enabled:true});
 assert.deepEqual(await m.client.report({publicationId:P,reason:'spam',requestId:R}),{reportId:R});
 assert.ok(m.calls.every(c=>c.body.publicationId===P));
});

test('analyzed completion is member-only, exact revision only, and rejects malformed receipts',async()=>{
  const guest=make({guest:true});
  await assert.rejects(guest.client.analyzeComplete(D,REV),{status:401});assert.equal(guest.calls.length,0);
  const m=make({handler:()=>({data:{status:'published'}})});
  await assert.rejects(m.client.analyzeComplete(D,'old'),{status:400});assert.equal(m.calls.length,0);
  assert.deepEqual(await m.client.analyzeComplete(D,REV),{status:'published'});
  assert.deepEqual(m.calls[0].body,{action:'communityDecks.analyzeComplete',deckId:D,confirmedRevision:REV});
  for(const data of [{status:'published',receiptId:P},{status:'not-published',reason:'raw private data'},{status:'success'}]){
    const n=make({handler:()=>({data})});await assert.rejects(n.client.analyzeComplete(D,REV),{status:502});
  }
  const n=make({handler:()=>({data:{status:'not-published',reason:'public-intent-absent'}})});
  assert.deepEqual(await n.client.analyzeComplete(D,REV),{status:'not-published',reason:'public-intent-absent'});
});

test('visibility uses explicit owner-selected CAS and only the three real choices',async()=>{
  const initial={revision:REV,visibility:'unknown',version:0,active:false};
  const saved={version:1,visibility:'friends',currentVersion:1,currentVisibility:'friends',publication:{status:'not-published',reason:'public-intent-absent'}};
  const m=make({handler:body=>({data:body.action.endsWith('visibilityState')?initial:saved})});
  const selected=await m.client.prepareVisibility(D);
  assert.deepEqual(selected,{deckId:D,...initial});
  await assert.rejects(m.client.confirmVisibility({...selected},{visibility:'friends'}),{status:400});
  await assert.rejects(m.client.confirmVisibility(selected,{visibility:'pod'}),{status:400});
  assert.equal(m.calls.length,1);
  assert.deepEqual(await m.client.confirmVisibility(selected,{visibility:'friends'}),saved);
  assert.deepEqual(m.calls[1].body,{action:'communityDecks.setVisibility',deckId:D,expectedVersion:0,visibility:'friends',requestId:R});
  await assert.rejects(m.client.confirmVisibility(selected,{visibility:'private'}),{status:400});
  const guest=make({guest:true});await assert.rejects(guest.client.prepareVisibility(D),{status:401});assert.equal(guest.calls.length,0);
});
test('visibility retry keeps the same request and returns newer observed setting without misreporting original',async()=>{
  let writes=0;
  const initial={revision:REV,visibility:'public',version:3,active:true};
  const receipt={version:4,visibility:'private',currentVersion:5,currentVisibility:'friends',publication:{status:'not-published',reason:'public-intent-absent'}};
  const m=make({handler:body=>{
    if(body.action.endsWith('visibilityState'))return {data:initial};
    if(++writes===1)throw Error('ambiguous');
    return {data:receipt};
  }});
  const selected=await m.client.prepareVisibility(D);
  await assert.rejects(m.client.confirmVisibility(selected,{visibility:'private'}));
  await assert.rejects(m.client.confirmVisibility(selected,{visibility:'public'}),{status:409});
  assert.deepEqual(await m.client.confirmVisibility(selected,{visibility:'private'}),receipt);
  assert.deepEqual(m.calls[1].body,m.calls[2].body);
  const next=await m.client.prepareVisibility(D);
  m.setContext({state:'member',subject:B,generation:2});
  await assert.rejects(m.client.confirmVisibility(next,{visibility:'private'}),{status:401});
});


test('friends-only detail requires a verified member and the selected canonical deck, never a public feed fallback',async()=>{
  const data={deckId:D,title:'Friends deck',visibility:'friends',cards:[{...line,commander:true}]};
  const guest=make({guest:true});await assert.rejects(guest.client.friendsDetail(D),{status:401});assert.equal(guest.calls.length,0);
  const m=make({handler:()=>({data})});
  await assert.rejects(m.client.friendsDetail('not-a-deck'),{status:400});assert.equal(m.calls.length,0);
  assert.deepEqual(await m.client.friendsDetail(D),data);
  assert.deepEqual(m.calls[0].body,{action:'communityDecks.friendsDetail',deckId:D});
  assert.equal(m.calls[0].options.cache,'no-store');
  assert.equal(m.calls[0].options.headers.Authorization,'Bearer '+'a'.repeat(43));
  for(const malformed of [{...data,deckId:P},{...data,visibility:'public'},{...data,privateNotes:'not for friends'},
    {...data,cards:[{...line,commander:true,privateNotes:'not for friends'}]},{...data,cards:[line]}]){
    const n=make({handler:()=>({data:malformed})});
    await assert.rejects(n.client.friendsDetail(D),{status:502});
  }
});

test('friends-only read rejects revoked access and responses from a retired account',async()=>{
  const data={deckId:D,title:'Friends deck',visibility:'friends',cards:[{...line,commander:true}]};
  let allowed=true;
  const m=make({handler:()=>allowed?{data}:Response.json({error:'not_found'},{status:404})});
  await m.client.friendsDetail(D);allowed=false;
  await assert.rejects(m.client.friendsDetail(D),{status:404,code:'not_found'});
  assert.equal(m.calls.length,2);
  let release,started;
  const ready=new Promise(resolve=>{started=resolve;});
  const n=make({handler:async()=>{started();await new Promise(resolve=>{release=resolve;});return {data};}});
  const pending=n.client.friendsDetail(D);await ready;
  n.setContext({state:'member',subject:B,generation:2});release();
  await assert.rejects(pending,{status:401,code:'sign_in_required'});
});


test('candidate receipt has exact authenticated capability; guests and forged shapes cannot advertise it',async()=>{
 const admission={status:'admitted',generation:D,policyVersion:'fixture',capabilities:{analyzedPublication:true,disclosedCreation:true}};
 const member=make({handler:()=>({data:admission})});assert.deepEqual(await member.client.admission(),admission);
 const guest=make({guest:true,handler:()=>({data:admission})});await assert.rejects(guest.client.admission(),{status:502});
 const invalid=make({handler:()=>({data:{...admission,capabilities:{analyzedPublication:false,disclosedCreation:true}}})});
 await assert.rejects(invalid.client.admission(),{status:502});
});
test('friend shelf requests exact member creator and cursor; mismatched and private response fields fail closed',async()=>{
 const data={creatorId:B,items:[{deckId:D,title:'Friends deck',cardCount:100,commanders:[line]}],next:null};
 const m=make({handler:()=>({data})});assert.deepEqual(await m.client.friendsList(B),data);
 assert.deepEqual(m.calls[0].body,{action:'communityDecks.friendsList',creatorId:B});
 assert.equal(m.calls[0].options.cache,'no-store');
 await assert.rejects(m.client.friendsList(B,{cursor:D}),{status:502});
 const guest=make({guest:true});await assert.rejects(guest.client.friendsList(B),{status:401});assert.equal(guest.calls.length,0);
 for(const wrong of [{...data,creatorId:A},{...data,items:[{...data.items[0],privateNotes:'not for friends'}]},{...data,next:D}]){
   const n=make({handler:()=>({data:wrong})});await assert.rejects(n.client.friendsList(B),{status:502});
 }
});

test('visibility state passes through only legacySharing none or shared on an unset deck',async()=>{
  const base={revision:REV,visibility:'unknown',version:0,active:false};
  for(const legacySharing of ['none','shared']){
    const m=make({handler:()=>({data:{...base,legacySharing}})});
    assert.deepEqual(await m.client.prepareVisibility(D),{deckId:D,...base,legacySharing});
  }
  const plain=make({handler:()=>({data:base})});
  assert.deepEqual(await plain.client.prepareVisibility(D),{deckId:D,...base});
  for(const legacySharing of ['public','friends','private','',true,null,1,{}]){
    const m=make({handler:()=>({data:{...base,legacySharing}})});
    await assert.rejects(m.client.prepareVisibility(D),{status:502});
  }
  for(const visibility of ['public','friends','private']){
    const m=make({handler:()=>({data:{revision:REV,visibility,version:2,active:false,legacySharing:'none'}})});
    await assert.rejects(m.client.prepareVisibility(D),{status:502});
  }

  const contradictory=make({handler:()=>({data:{...base,active:true,legacySharing:'none'}})});
  assert.deepEqual(await contradictory.client.prepareVisibility(D),{deckId:D,...base,active:true});
  const publicLegacy=make({handler:()=>({data:{...base,active:true,legacySharing:'shared'}})});
  assert.deepEqual(await publicLegacy.client.prepareVisibility(D),{deckId:D,...base,active:true,legacySharing:'shared'});
  const extra=make({handler:()=>({data:{...base,legacySharing:'none',podShares:1}})});
  await assert.rejects(extra.client.prepareVisibility(D),{status:502});
});


test('installed Library port preserves validated unset sharing evidence and exact CAS without exposing deck identity',async()=>{
  const base={revision:REV,visibility:'unknown',version:0,active:false};
  const saved={version:1,visibility:'friends',currentVersion:1,currentVisibility:'friends',publication:{status:'not-published',reason:'public-intent-absent'}};
  const cases=[
    [base,undefined,/No visibility is set for this deck yet/],
    [{...base,legacySharing:'none'},'none',/^Private\. Only you can view this deck\.$/],
    [{...base,legacySharing:'shared'},'shared',/still shared the old way/],
    [{...base,legacySharing:'none',active:true},undefined,/earlier public version/],
    [{...base,legacySharing:'shared',active:true},'shared',/earlier public version.*still shared the old way/],
    [{revision:REV,visibility:'friends',version:7,active:false},undefined,/^Friends only/]
  ];
  for(const [state,legacySharing,copy] of cases){
    const m=make({handler:body=>({data:body.action.endsWith('visibilityState')?state:saved})});
    let scope={subject:A,generation:1};
    const client={communityDeckClient:async({enabled,currentContext})=>{
      assert.equal(enabled,true);assert.deepEqual(currentContext(),{state:'member',...scope});return m.client;
    }};
    const projection=await prepareInstalledVisibilitySelection({enabled:true,currentScope:()=>scope,client,deckId:D});
    assert.equal(Object.isFrozen(projection),true);
    assert.equal(projection.visibility,state.visibility);assert.equal(projection.active,state.active);assert.equal(projection.version,state.version);
    assert.equal(Object.hasOwn(projection,'legacySharing'),legacySharing!==undefined);
    assert.equal(projection.legacySharing,legacySharing);
    assert.equal(Object.hasOwn(projection,'deckId'),false);assert.equal(Object.hasOwn(projection,'revision'),false);
    assert.match(currentStateCopy(projection),copy);
    // The original protected selection, including the exact expected version,
    // is retained inside commit, not sent back by the displayed sheet.
    if(state.version===0){
      const result=await projection.commit('friends');
      assert.equal(result.currentVisibility,'friends');
      assert.deepEqual(m.calls[1].body,{action:'communityDecks.setVisibility',deckId:D,expectedVersion:0,visibility:'friends',requestId:R});
    }else{
      scope={subject:B,generation:2};
      await assert.rejects(projection.commit('private'),/Account changed/);
      assert.equal(m.calls.length,1);
    }
  }
});

test('installed Library visibility port refuses disabled or retired scope before any write',async()=>{
  const m=make({handler:()=>({data:{revision:REV,visibility:'unknown',version:0,active:false}})});
  let scope={subject:A,generation:1};
  const client={communityDeckClient:async()=>m.client};
  const options={currentScope:()=>scope,client,deckId:D};
  await assert.rejects(prepareInstalledVisibilitySelection({...options,enabled:false}),/Visibility unavailable/);
  assert.equal(m.calls.length,0);
  const handle=await prepareInstalledVisibilitySelection({...options,enabled:true});
  scope=null;
  await assert.rejects(handle.commit('private'),/Account changed/);
  assert.equal(m.calls.length,1);
});

