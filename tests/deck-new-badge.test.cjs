const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const helpers=app.slice(app.indexOf("const deckNewCardDuration"),app.indexOf("function deckNewCardBadge"));
const scanner=app.slice(app.indexOf("function persistScannedCard("),app.indexOf('I["scan-undo"]'));
const now=1750000000000;
const deck={id:"draft",cards:{old:1},pr:{},newAt:{old:now-3000},status:"draft"};
const scope={E:deck,b:{id:"draft",qty:{old:1},base:{old:1},basePr:{},pr:{}},h:{cardDB:{}},
  P:()=>true,Fe:()=>4,ke:()=>1,qt:()=>{},X:()=>now,de:()=>({ok:false}),Ga:()=>{},
  deckSaveValue:(record,key)=>record&&Object.hasOwn(record,key)?record[key]:undefined};
const api=vm.runInNewContext(helpers+scanner+"\n({deckNewCardTimes,deckNewCardState,persistScannedCard})",scope);
const json=value=>JSON.parse(JSON.stringify(value));

test("new card stays NEW for exactly 24 hours, pending edits do not start the clock",()=>{
  const until=now+24*60*60*1000;
  assert.deepEqual(json(api.deckNewCardState(1,0,undefined,now)),{pending:true});
  assert.deepEqual(json(api.deckNewCardState(1,1,now,until-1)),{expires:until});
  assert.equal(api.deckNewCardState(1,1,now,until),null);
  assert.equal(api.deckNewCardState(0,1,now,now),null);
  assert.equal(api.deckNewCardState(1,1,undefined,now),null);
});
test("only a new name starts a clock; removal and separate re-add work",()=>{
  const before={old:1,removed:1};
  assert.deepEqual(json(api.deckNewCardTimes(before,{old:2,new:1},{old:now-3000,removed:now-4000},now)),
    {old:now-3000,new:now});
  assert.deepEqual(json(api.deckNewCardTimes({old:2},{old:2,removed:1},{old:now-3000},now+5000)),
    {old:now-3000,removed:now+5000});
});
test("scan stamps only a successfully persisted card and undoes the same change",()=>{
  const session={deck,el:{querySelector:()=>({})}};
  const card={s:"scanned"};
  scope.P=()=>false;
  assert.match(api.persistScannedCard(session,card,1,null),/Couldn’t save/);
  assert.deepEqual(deck.cards,{old:1});
  assert.deepEqual(deck.newAt,{old:now-3000});
  scope.P=()=>true;
  assert.equal(api.persistScannedCard(session,card,1,null),undefined);
  assert.equal(deck.newAt.scanned,now);
  assert.equal(deck.newAt.old,now-3000);
  assert.equal(api.persistScannedCard(session,card,-1,null),undefined);
  assert.equal(Object.hasOwn(deck.newAt,"scanned"),false);
});
