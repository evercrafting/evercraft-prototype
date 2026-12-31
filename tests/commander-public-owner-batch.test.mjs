import {test} from "node:test";
import assert from "node:assert/strict";
import {publishReadyCommanderDecks} from "../commander-intelligence/community-view.mjs";

const candidates=[{id:"one"},{id:"two"},{id:"three"}];
test("complete owner decks use verified per-deck publication and skip existing public versions",async()=>{
  const published=[],prepared=[];
  const result=await publishReadyCommanderDecks({candidates,current:()=>true,prepare:async id=>{
    prepared.push(id);
    return {active:id==="two",publish:async args=>{assert.deepEqual(args,{confirmed:true,description:""});published.push(id);}};
  }});
  assert.deepEqual(prepared,["one","two","three"]);
  assert.deepEqual(published,["one","three"]);
  assert.deepEqual(result,{published:2,already:1,failed:0,stopped:false,profilePrivate:false});
});
test("a failed validation cannot fabricate a publication or block other eligible saved decks",async()=>{
  const published=[];
  const result=await publishReadyCommanderDecks({candidates,current:()=>true,prepare:async id=>({active:false,publish:async()=>{
    if(id==="two")throw Object.assign(new Error("incomplete"),{code:"incomplete_deck"});published.push(id);
  }})});
  assert.deepEqual(published,["one","three"]);assert.equal(result.failed,1);
});
test("sign-out during verification stops every subsequent write",async()=>{
  let active=true,writes=0;
  const result=await publishReadyCommanderDecks({candidates,current:()=>active,prepare:async()=>{active=false;return {active:false,publish:async()=>writes++};}});
  assert.equal(writes,0);assert.equal(result.stopped,true);
});
test("private profile refusal stops without fabricating or publishing anything further",async()=>{
  let attempts=0;
  const result=await publishReadyCommanderDecks({candidates,current:()=>true,prepare:async()=>{attempts++;return {active:false,publish:async()=>{throw Object.assign(new Error("profile"),{code:"profile_not_public"});}};}});
  assert.equal(attempts,1);assert.equal(result.profilePrivate,true);assert.equal(result.published,0);
});
