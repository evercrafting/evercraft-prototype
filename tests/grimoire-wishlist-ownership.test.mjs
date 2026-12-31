import test from "node:test";
import assert from "node:assert/strict";
import {createWishlistAccount,prepareWishMutation,validWishTarget,validateWishSnapshot} from "../collections/wishlist-account.mjs";
import {createRetainedDeckCoverageReader} from "../collections/retained-deck-coverage.mjs";
const owner="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002";
const oracle="00000000-0000-4000-8000-000000000003",printing="00000000-0000-4000-8000-000000000004",mutationId="00000000-0000-4000-8000-000000000005";
const target={oracle,printing,finish:"foil"},any={oracle,printing:null,finish:null};
const scope=()=>({subject:owner,generation:1});
const op=prepareWishMutation({mutationId,baseVersion:1,target,saved:true});
const reply=(data,subject=owner)=>({subject,data});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
test("Wish List differentiates any printing and exact finish, rejects duplicate and private extra fields",()=>{
 assert(validWishTarget(any));assert(validWishTarget(target));
 assert(!validWishTarget({...any,finish:"foil"}));assert(!validWishTarget({...target,owner}));
 assert(!validWishTarget({...target,printing:"fake"}));
 assert.equal(validateWishSnapshot({version:1,items:[any,target]}).items.length,2);
 assert.throws(()=>validateWishSnapshot({version:1,items:[target,target]}));
 assert.throws(()=>validateWishSnapshot({version:0,items:[target]}));
});
test("Wish List uses targeted membership and immutable retry; no inventory writes",async()=>{
 const calls=[];
 const client={action:async(name,body)=>{calls.push([name,body]);return reply({mutationId,status:"applied",version:2});}};
 const wishlist=createWishlistAccount({account:{syncScope:scope},client});
 assert.deepEqual(await wishlist.apply(op),{mutationId,status:"applied",version:2});
 assert.deepEqual(await wishlist.apply(op),{mutationId,status:"applied",version:2});
 assert.deepEqual(calls,[["accountDecks.wishlistMutate",op],["accountDecks.wishlistMutate",op]]);
 assert(Object.isFrozen(op.target));
});
test("Wish List rejects wrong actor and stale read; a conflict is not success",async()=>{
 let next=reply({version:2,items:[any]});
 const wishlist=createWishlistAccount({account:{syncScope:scope},client:{action:async()=>next}});
 await wishlist.read();
 next=reply({version:1,items:[]});await assert.rejects(wishlist.read(),{code:"wishlist-stale-read"});
 next=reply({version:5,items:[]},other);await assert.rejects(wishlist.read(),{code:"wishlist-unavailable"});
 next=reply({mutationId,status:"conflict",version:2});assert.equal((await wishlist.apply(op)).status,"conflict");
 next=reply({mutationId,status:"applied",version:5});await assert.rejects(wishlist.apply(op),{code:"wishlist-invalid-receipt"});
});
test("Wish List drops a response after account generation changes",async()=>{
 let generation=1;const wait=deferred();
 const wishlist=createWishlistAccount({account:{syncScope:()=>({subject:owner,generation})},client:{action:()=>wait.promise}});
 const pending=wishlist.read();generation++;wait.resolve(reply({version:1,items:[target]}));
 await assert.rejects(pending,{code:"wishlist-account-changed"});
});
function coverageFixture(options={}){
 let token={},active=true,invVersion=1,generation=1;
 let rows=[{board:"main",qty:2,name:"Test card",printing_id:printing,finish:"foil",set_code:"test",collector_number:"1"},
 {board:"maybe",qty:3,name:"Test card",printing_id:printing,finish:"foil",set_code:"test",collector_number:"1"}];
 const cards=[{printing,finish:"foil",binder:null,quantity:1,oracle,set:"test",collector:"1",language:"en"}];
 const identity={name:"Test card",oracle,paper:true,printingId:printing,finish:"foil",setCode:"test",collectorNumber:"1"};
 const reader=createRetainedDeckCoverageReader({account:{syncScope:()=>({subject:owner,generation})},
  readCurrentDeck:()=>active?{documentToken:token,rows}:null,isCurrentDeck:t=>active&&t===token,
  readInventory:async()=>({version:invVersion,cards}),resolveIdentity:async()=>identity,...options});
 return {reader,edit(){token={};},signOut(){generation++;},exit(){active=false;},setRows(v){rows=v;},cards,identity};
}
test("Retained deck counts same account physical copies read-only and ignores maybeboard",async()=>{
 const {reader,cards}=coverageFixture();
 const result=await reader.read();
 assert.equal(result.cardCoverage.required,2);assert.equal(result.printingCoverage.verifiedMissing,1);
 assert.equal(result.cardCoverage.verifiedCovered,1);assert.equal(cards[0].quantity,1);
});
test("Retained deck unknown identity never becomes a confirmed shortage",async()=>{
 const {reader}=coverageFixture({resolveIdentity:async()=>null});
 const result=await reader.read();
 assert.equal(result.cardCoverage.verifiedMissing,0);assert.equal(result.cardCoverage.unknownDemand,2);
 assert.equal(result.cardCoverage.complete,false);
});
test("Retained deck edit or sign-out during inventory read drops result",async()=>{
 for(const event of ["edit","signOut","exit"]){
  const wait=deferred(),fixture=coverageFixture({readInventory:()=>wait.promise});
  const pending=fixture.reader.read();fixture[event]();wait.resolve({version:1,cards:fixture.cards});
  await assert.rejects(pending,{code:"collection-deck-changed"});
 }
});
test("Retained deck edit or newer inventory during public catalog read drops result",async()=>{
 for(const invalidate of [f=>f.edit(),f=>f.reader.observeInventoryVersion(2)]){
  const entered=deferred(),wait=deferred();
  const fixture=coverageFixture({resolveIdentity:()=>{entered.resolve();return wait.promise;}});
  const pending=fixture.reader.read();await entered.promise;invalidate(fixture);wait.resolve(fixture.identity);
  await assert.rejects(pending,{code:"collection-deck-changed"});
 }
});
test("Retained deck passes only public identity to resolver and detached view is unavailable",async()=>{
 let observed;
 const fixture=coverageFixture({resolveIdentity:async request=>{observed=request;return null;}});
 fixture.setRows([{board:"main",qty:1,name:"Test card",printing_id:printing,finish:"foil",set_code:"test",collector_number:"1",privateNote:"never send"}]);
 await fixture.reader.read();
 assert.deepEqual(Object.keys(observed).sort(),["collectorNumber","finish","name","printingId","setCode"]);
 fixture.exit();assert.equal(await fixture.reader.read(),null);
});
test("Any-printing Wish List add requires a paper-print witness but does not change saved target",async()=>{
 const witness={printing,finish:"foil"};
 assert.throws(()=>prepareWishMutation({mutationId,baseVersion:1,target:any,saved:true}));
 assert.throws(()=>prepareWishMutation({mutationId,baseVersion:1,target:any,saved:true,witness:{...witness,owner}}));
 assert.throws(()=>prepareWishMutation({mutationId,baseVersion:1,target,saved:true,witness}));
 const prepared=prepareWishMutation({mutationId,baseVersion:1,target:any,saved:true,witness});
 let sent;
 const wishlist=createWishlistAccount({account:{syncScope:scope},client:{action:async(_,body)=>{sent=body;return reply({mutationId,status:"applied",version:2});}}});
 await wishlist.apply(prepared);
 assert.deepEqual(sent.target,any);assert.deepEqual(sent.witness,witness);assert(Object.isFrozen(sent.witness));
 assert.equal(prepareWishMutation({mutationId,baseVersion:1,target:any,saved:false}).witness,null);
});
