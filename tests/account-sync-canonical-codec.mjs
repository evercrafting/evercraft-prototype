import test from 'node:test';
import assert from 'node:assert/strict';
import {contentFromAccountSnapshot,projectAccountDeck,contentFromNativeDeck} from '../account-sync/canonical-codec.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const deckId=id(3),printingA=id(10),printingB=id(11),printingC=id(12);
const date='2026-12-20T07:00:00Z';
const card=(name,board,printing,extra={})=>({deck_id:deckId,board,name,qty:1,commander:false,printing_id:printing,
  finish:'foil',set_code:'abc',collector_number:'1',tags:['saved'],role_add:['ramp'],role_remove:['draw'],marks:['core'],...extra});
const version={id:id(20),deck_id:deckId,version:1,created_at:date,payload:{analysis:'preserved'},bracket:3,score:55,tier:3,tier_label:'three',craft_score:55,craft_label:'good'};
const snapshot=()=>({revision:'a'.repeat(64),deck:{id:deckId,name:'Test deck',updated_at:date,created_at:date,notes:'Hosted plain notes',
  prefs:{protected:['Sol Ring','Sideboard card'],budget:50},organization:{folder:'Test',tags:['x'],favorite:true},visibility:'link',friends:true,discover:false,
  account_sync_details:{version:1,native:{commanderOrder:['gandalf'],kind:'built',cover:{s:'gandalf',printingId:printingA,col:'#111111'},
    notes:[{text:'native threaded note',at:3,replies:[{text:'reply',at:4}]}],ptnotes:[{text:'trial',turn:2}],runs:[{score:60,at:5}],
    tests:[{inn:'Plains',status:'testing',at:6}],plan:'tokens',planOk:true,protect:['sol-ring'],pinned:true}}},
  cards:[card('Gandalf','main',printingA,{commander:true,marks:[]}),card('Sol Ring','main',printingB),card('Sideboard card','side',printingC,{marks:['side-protected']})],
  versions:[version]});
const catalog=(s,chosen)=>{
  const names={gandalf:'Gandalf','sol-ring':'Sol Ring',plains:'Plains'};
  const ids={gandalf:printingA,'sol-ring':printingB,plains:printingC};
  return names[s]?{name:names[s],printingId:chosen?.id??ids[s],setCode:chosen?.set??'abc',collectorNumber:chosen?.cn??'1',finish:chosen?.finish??'foil'}:null;
};
const slug=row=>({'Gandalf':'gandalf','Sol Ring':'sol-ring'})[row.name];
test('canonical to installed projection preserves printings, commander, native metadata, and archives past runs',()=>{
  const original=snapshot();
  const p=projectAccountDeck(original,deckId,slug);
  assert.deepEqual(p.deck.cmd,['gandalf']);
  assert.equal(p.deck.pr['sol-ring'].id,printingB);
  assert.equal(p.deck.pr['sol-ring'].finish,'foil');
  assert.deepEqual(p.deck.protect,['sol-ring']);
  assert.equal(p.deck.notes[0].replies[0].text,'reply');
  assert.equal(p.deck.cover.printingId,printingA);
  assert.equal(p.deck.planOk,true);
  assert.equal(p.hiddenBoardCount,1);
  assert.equal(p.pinned,true);
  assert.equal(Object.hasOwn(p.deck,'runs'),false);
  assert.equal(Object.hasOwn(p.deck,'tests'),false);
  assert.deepEqual(p.archived.runs,[{score:60,at:5}]);
  assert.deepEqual(p.content.versions,[version]);
});
test('native edit preserves hosted notes, organization, sideboard, canonical history, printings, roles and tags',()=>{
  const orig=snapshot();
  const {deck}=projectAccountDeck(orig,deckId,slug);
  deck.name='Edited';deck.cards['sol-ring']=2;deck.cards.plains=30;deck.runs=[{score:62,at:8}];deck.tests=[];
  const c=contentFromNativeDeck({deckId,deck,priorSnapshot:orig,resolveCard:catalog,pinned:true});
  assert.equal(c.name,'Edited');
  assert.equal(c.notes,'Hosted plain notes');
  assert.deepEqual(c.organization,orig.deck.organization);
  assert.deepEqual(c.versions,orig.versions);
  assert.deepEqual(c.cards.find(c=>c.board==='side'),orig.cards[2]);
  assert.deepEqual(c.cards.find(c=>c.name==='Sol Ring'),{...orig.cards[1],qty:2});
  assert.deepEqual(c.details.native.runs,[{score:60,at:5},{score:62,at:8}]);
  assert.deepEqual(c.details.native.tests,orig.deck.account_sync_details.native.tests);
  assert.deepEqual(c.details.native.notes,orig.deck.account_sync_details.native.notes);
  assert.deepEqual(c.prefs.protected,['Sideboard card','Sol Ring']);
  assert.equal(c.prefs.budget,50);
  assert.equal(c.cards.find(c=>c.name==='Plains').qty,30);
  assert.equal(Object.hasOwn(c,'visibility'),false);
  assert.equal(Object.hasOwn(c,'owner_id'),false);
  assert.equal(Object.hasOwn(c,'share_token'),false);
  assert.equal(orig.deck.name,'Test deck');
});
test('selected printing must be exact; unknown or colliding card identities fail closed',()=>{
  const {deck}=projectAccountDeck(snapshot(),deckId,slug);
  assert.throws(()=>contentFromNativeDeck({deckId,deck,priorSnapshot:snapshot(),resolveCard:()=>({name:'x',printingId:id(99),setCode:'abc',collectorNumber:'1',finish:'foil'})}),/printing/);
  assert.throws(()=>contentFromNativeDeck({deckId,deck,priorSnapshot:snapshot(),resolveCard:()=>null}),/identity/);
  assert.throws(()=>projectAccountDeck(snapshot(),deckId,()=> 'same-card'),/identity/);
});
test('account snapshot rejects wrong deck and raw authorization/storage fields',()=>{
  assert.throws(()=>contentFromAccountSnapshot(snapshot(),id(4)),/scope/);
  const foreign=snapshot();foreign.cards[0].deck_id=id(4);
  assert.throws(()=>contentFromAccountSnapshot(foreign,deckId),/card/);
  const contaminated=snapshot();contaminated.deck.account_sync_details.native.refresh_token='not-a-deck-field';
  assert.throws(()=>contentFromAccountSnapshot(contaminated,deckId),/details version/);
});
test('new empty or incomplete decks and exact card quantities can be represented without default invention',()=>{
  const empty=contentFromNativeDeck({deckId,deck:{name:'New deck',cmd:[],cards:{},pr:{},notes:[]},resolveCard:catalog});
  assert.deepEqual(empty.cards,[]);assert.deepEqual(empty.versions,[]);
  const deck={name:'Incomplete',cmd:[],cards:{plains:8},pr:{},protect:[]};
  assert.equal(contentFromNativeDeck({deckId,deck,resolveCard:catalog}).cards[0].qty,8);
});
test('unsupported covers and excessively sized data fail rather than drop private metadata',()=>{
  const x=snapshot();x.deck.account_sync_details.native.cover.art='https://example.com/not-verified.png';
  assert.throws(()=>contentFromAccountSnapshot(x,deckId),/cover/);
  const y=snapshot();y.deck.notes='x'.repeat(2*1024*1024);
  assert.throws(()=>contentFromAccountSnapshot(y,deckId),/transfer size/);
});
test('quantity-only edit retains verified legacy partial printing metadata rather than filling canonical nulls',()=>{
  const orig=snapshot();
  orig.cards[1].printing_id=null;
  const {deck}=projectAccountDeck(orig,deckId,slug);
  assert.equal(deck.pr['sol-ring'].id,null);
  deck.cards['sol-ring']=2;
  const result=contentFromNativeDeck({deckId,deck,priorSnapshot:orig,resolveCard:catalog});
  assert.deepEqual(result.cards.find(c=>c.name==='Sol Ring'),{...orig.cards[1],qty:2});
  // A deliberate different selection still records the exact selected UUID.
  deck.pr['sol-ring'].id=printingC;
  const changed=contentFromNativeDeck({deckId,deck,priorSnapshot:orig,resolveCard:catalog});
  assert.equal(changed.cards.find(c=>c.name==='Sol Ring').printing_id,printingC);
});
test('Commander policy declarations retain exact private metadata with no invented current verdict',()=>{
 const orig=snapshot(),native=orig.deck.account_sync_details.native;
 const target={versionId:'commander-2026-12-14',bracketId:'clash'};
 const profile={versionId:target.versionId,rosterKey:'[["deck:00000000-0000-4000-8000-000000000777",30]]',intendedBracketId:null,declared:{massLandDenial:false}};
 native.commanderBracketTarget=target;native.commanderPlayProfile=profile;
 const {deck}=projectAccountDeck(orig,deckId,slug);
 assert.deepEqual(deck.commanderBracketTarget,target);assert.deepEqual(deck.commanderPlayProfile,profile);
 const edited=contentFromNativeDeck({deckId,deck,priorSnapshot:orig,resolveCard:catalog});
 assert.deepEqual(edited.details.native.commanderPlayProfile,profile);
 assert.deepEqual(edited.details.native.commanderBracketTarget,target);
 assert.deepEqual(edited.cards.find(c=>c.board==='side'),orig.cards[2]);
 const empty=contentFromNativeDeck({deckId,deck:{name:'New deck',cmd:[],cards:{},pr:{},commanderBracketTarget:null},resolveCard:catalog});
 assert.equal(empty.details.native.commanderBracketTarget,null);
 for(const bad of [{versionId:target.versionId,bracketId:5},{...target,privateUnknown:true},{...target,versionId:''}]){
  const x=snapshot();x.deck.account_sync_details.native.commanderBracketTarget=bad;
  assert.throws(()=>contentFromAccountSnapshot(x,deckId),/Commander bracket target/);
 }
 for(const bad of [{...profile,declared:{massLandDenial:'true'}},{...profile,declared:{privateUnknown:true}},{...profile,rosterKey:''}]){
  const x=snapshot();x.deck.account_sync_details.native.commanderPlayProfile=bad;
  assert.throws(()=>contentFromAccountSnapshot(x,deckId),/Commander play profile/);
 }
});
