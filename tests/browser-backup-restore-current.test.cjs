const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.env.EVERCRAFT_APP||require('node:path').resolve(__dirname,'../app.js'),'utf8');
const unit=source.slice(source.indexOf('function readBackupAnalysisHistory('),source.indexOf('I["choose-browser-backup"]'));
const card={id:"12345678-1234-1234-1234-123456789012",oracle_id:"correct",name:"Arcane Signet",set:"cmm",collector_number:"367",finishes:["nonfoil","foil"]};
const input=()=>({format:"evercraft-browser-backup",version:1,data:{decks:{old:{name:"Old",cmd:["arcane-signet"],cards:{"arcane-signet":1},pr:{"arcane-signet":{set:"CMM",collector_number:367,finish:"foil"}}}},cards:{}}});
const artUrl=(id,face="front")=>"https://cards.scryfall.io/art_crop/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const coverCode=source.slice(source.indexOf("function deckUsesAutomaticCover("),source.indexOf("// Reviewed renditions remain primary."))+
 source.slice(source.indexOf("function exactArtworkPrinting("),source.indexOf("function upgradeArtworkPrinting("));
const coverScope={window:{ECCommanderFraming:require("../commander-framing")},N:{cmdPrints:{}},
 Rt:deck=>({art:deck.pr?.[deck.cmd[0]]?.art}),We:id=>artUrl(id)};
function harness(result=[card]){
 const fetched=[];
 const vmctx={ URL,N:{cards:{"arcane-signet":{n:"Arcane Signet",oid:"correct"},plains:{n:"Plains"}}},h:{cardDB:{}}, nt:s=>s.toLowerCase().replaceAll(' ','-'), ce:{tokens:{},stax:{}}, ee:()=>({n:"Arcane Signet",oid:"correct"}),
  Ee:async(url,req)=>{assert.equal(url,"https://api.scryfall.com/cards/collection");fetched.push(JSON.parse(req.body));return {data:result}},
  Wr:(row,finish)=>({id:row.id,cn:row.collector_number,finish,...(row.art?{art:row.art}:{})})};
 const f=vm.runInNewContext(coverCode+unit+"\n({parseBackupDecks,prepareRestoredDeck})",{...coverScope,...vmctx});
 return {scan:f.parseBackupDecks,parse:obj=>f.parseBackupDecks(obj).decks[0],prepare:f.prepareRestoredDeck,fetched};
}
test('legacy exact position is verified and canonical ID is restored',async()=>{
 const {parse,prepare,fetched}=harness();
 const out=await prepare(parse(input()));
 assert.deepEqual(fetched,[{identifiers:[{set:"cmm",collector_number:"367"}]}]);
 assert.deepEqual(out.printings["arcane-signet"],{id:card.id,cn:"367",finish:"foil"});
});
test('account recovery archives cannot silently downgrade to device deck copies',()=>{
 const {scan,fetched}=harness();
 // The current account export retains the v1 browser envelope and adds this
 // own property. Neither its canonical history nor its scope can be restored
 // by the older device-only picker, even with otherwise valid legacy fields.
 const account={version:1,scope:'cached-account-decks',decks:[{deckId:'old',revision:'a'.repeat(64),history:[]}]};
 for(const extension of [account,null,{}, {version:99,scope:'unknown'}]){
  const archive={...input(),accountRecovery:extension};
  const before=JSON.stringify(archive);
  assert.throws(()=>scan(archive),/account recovery backup, not a device deck backup/);
  assert.equal(JSON.stringify(archive),before,'original archive remains unchanged');
 }
 assert.equal(fetched.length,0,'no card lookup or restore work starts');
 assert.equal(scan(input()).decks.length,1,'ordinary device backup remains supported');
});
test('canonical UUID is accepted without older coordinates',async()=>{
 const {parse,prepare,fetched}=harness(), obj=input();
 obj.data.decks.old.pr["arcane-signet"]={id:card.id,finish:"nonfoil"};
 assert.equal((await prepare(parse(obj))).printings["arcane-signet"].finish,"nonfoil");
 assert.deepEqual(fetched,[{identifiers:[{id:card.id}]}]);
});
test('mismatched finish, different card, or wrong collector fails closed',async()=>{
 for(const invalid of [{...card,finishes:["etched"]},{...card,oracle_id:"different"},{...card,collector_number:"267"}]){
   const {parse,prepare}=harness([invalid]); await assert.rejects(prepare(parse(input())),/could not be verified/);
 }
});
test('supplied UUID must match consistent coordinates and an invalid UUID is not silently ignored',async()=>{
 const {parse,prepare,scan}=harness(), obj=input();
 obj.data.decks.old.pr["arcane-signet"]={id:card.id,set:"cmm",cn:"101",finish:"foil"};
 await assert.rejects(prepare(parse(obj)),/could not be verified/);
 obj.data.decks.old.pr["arcane-signet"]={...obj.data.decks.old.pr["arcane-signet"],id:"wrong"};
 assert.equal(scan(obj).skipped,1);
 assert.equal(parse(obj),undefined);
});
test('known confirmed plans only; allow old decks without explicit printings',()=>{
 const {parse}=harness(), obj=input(), deck=obj.data.decks.old;
 delete deck.pr; deck.plan="tokens";
 assert.equal(parse(obj).plan,null);
 deck.planOk=true; assert.equal(parse(obj).plan,"tokens");
 deck.plan="constructor"; assert.equal(parse(obj).plan,null);
 assert.equal(Object.keys(parse(obj).printings).length,0);
});
test('playtest history is bounded and retains no private source fields',()=>{
 const {parse}=harness(), obj=input(), deck=obj.data.decks.old;
 const row={inn:"Arcane Signet",out:"",why:"Only a saved note",status:"testing",at:1700000000000,src:"omit"};
 deck.tests=Array.from({length:44},()=>row);
 const testHistory=parse(obj).playtestHistory;
 assert.equal(testHistory.length,40); assert.equal(testHistory[0].src,undefined);
});
test('legacy player-written follow-ups and observations are retained without generated review',()=>{
 const {parse}=harness(), obj=input(), deck=obj.data.decks.old;
 deck.notes=[{at:1700000000000,text:"Original",review:{omit:true},replies:[{at:1700000000001,text:"Follow-up",review:{omit:true}}]}];
 deck.ptnotes=[{at:1700000000002,text:"Observation",turn:4,mull:1,trial:"A for B",other:"omit"},{at:1700000000003,text:"Invalid",turn:"<text>",mull:1}];
 const result=parse(obj);
 assert.equal(result.notes[0].replies[0].text,"Follow-up");
 assert.equal(result.notes[0].review,undefined); assert.equal(result.notes[0].replies[0].review,undefined);
 assert.equal(result.playtestNotes.length,1); assert.equal(result.playtestNotes[0].trial,"A for B");
 assert.equal(result.playtestNotes[0].other,undefined);
});
test("a transient search result is materialized from a verified legacy printing",async()=>{
 const obj=input(), calls=[], memory={n:"Arcane Signet",oid:"correct"};
 const c=vm.createContext({N:{cards:{}},h:{cardDB:{}},nt:s=>s.toLowerCase().replaceAll(' ','-'),
  ee:()=>memory,ce:{},Wt:row=>({s:"arcane-signet",n:row.name,oid:row.oracle_id}),Wr:(row,finish)=>({id:row.id,finish}),
  Ee:async(url,req)=>{calls.push(JSON.parse(req.body));return {data:[card]}}});
 const f=vm.runInContext(unit+"\n({parseBackupDecks,prepareRestoredDeck})",c);
 const p=await f.prepareRestoredDeck(f.parseBackupDecks(obj).decks[0]);
 assert.equal(p.records[0].sid,card.id); assert.equal(p.records[0].oid,"correct");
 assert.deepEqual(calls,[{identifiers:[{set:"cmm",collector_number:"367"}]}]);
});
test("restore accepts only exact reviewed commander art, archives all other legacy cover references without network",async()=>{
 const rules=source.slice(source.indexOf("function reviewedCoverSource("),source.indexOf("function deckCommanderCoverPresentation("));
 const code=source.slice(source.indexOf("function backupCoverPrintingId("),source.indexOf("function parseBackupDecks("))+
   rules+source.slice(source.indexOf("function restoredCoverArchive("),source.indexOf("function restoreCopyContent("));
 const base={s:"arcane-signet",n:"Arcane Signet",sid:card.id,oid:"correct",set:"CMM"};
 const art={slug:base.s,oracleId:base.oid,sourcePrintId:card.id,sourceSet:"cmm",illustrationId:"verified",source:artUrl(card.id),artist:"Reviewed Artist"};
 const catalog={printings:new Map([[card.id,"approved"]]),assets:new Map([["approved",art]])};
 const deps={URL,persistedBackupCard:()=>base,ye:"#C9A45C",We:id=>artUrl(id),
   commanderArtworkUUID:/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,
   commanderArtworkSetCode:value=>typeof value==="string"&&/^[a-z0-9]{2,12}$/i.test(value)?value.toLowerCase():null,
   commanderArtworkCatalog:catalog,commanderArtworkRegistry:{heldSets:new Set()},
   Ee:async()=>assert.fail("No decorative-art network request is permitted")};
 const call=vm.runInNewContext(code+"\n({resolveRestoredCover,restoredCoverArchive})",deps);
 const backup={cmd:[base.s],cover:base.s,coverArt:artUrl(card.id),coverPrintingId:card.id,coverColor:"#AABBCC"};
 const prepared={records:[],printings:{[base.s]:{id:card.id,art:artUrl(card.id),finish:"foil"}}};
 const result=await call.resolveRestoredCover(backup,prepared);
 assert.equal(result.art,art.source);assert.equal(result.artist,"Reviewed Artist");
 assert.equal(result.col,"#AABBCC");assert.equal(result.printingId,card.id);
 for(const legacy of [
   {...backup,coverArt:artUrl(card.id,"back")},
   {...backup,coverArt:"https://example.invalid/custom.jpg"},
   {...backup,coverPrintingId:""},
   {...backup,coverPrintingId:"22345678-1234-1234-1234-123456789012"},
   {...backup,cmd:["other"]}
 ])assert.equal(await call.resolveRestoredCover(legacy,prepared),null);
 catalog.printings.clear();
 assert.equal(await call.resolveRestoredCover(backup,prepared),null);
 const archived=call.restoredCoverArchive(backup);
 assert.equal(archived.art,backup.coverArt);assert.equal(archived.printingId,card.id);
 assert.equal(prepared.printings[base.s].finish,"foil");
 const held={...backup,coverArt:artUrl(card.id,"back")};
 assert.equal(call.restoredCoverArchive(held).art,held.coverArt);
 assert.equal(call.restoredCoverArchive({...backup,coverArt:"https://example.invalid/custom.jpg"}).art,undefined);
});
const exportCode=source.slice(source.indexOf("const browserRestoreByteLimit="),source.indexOf("function saveBrowserBackup("));
const historyCode=source.slice(source.indexOf("function readBackupAnalysisHistory("),source.indexOf("function parseBackupDecks("));
const exportsApi=vm.runInNewContext(coverCode+exportCode+historyCode+"\n({makeBrowserBackup,makePortableDeckBackup,browserBackupBlob,canRestoreBrowserBackup,playtestOutcomeLabel,restoredBackupPlaytests,readBackupCommanderFraming})",{...coverScope,URL,Blob,Oe:()=>"time",o:s=>String(s)});
test("full and portable export share a strict byte budget with the restore picker",()=>{
 const cap=8*1024*1024,{makeBrowserBackup,makePortableDeckBackup,browserBackupBlob,canRestoreBrowserBackup}=exportsApi;
 assert.equal(canRestoreBrowserBackup(new Blob(["a".repeat(cap)])),true);
 assert.equal(canRestoreBrowserBackup(new Blob(["a".repeat(cap-1),"é"])),false);
 const state={decks:{own:{name:"Small",cmd:["arcane-signet"],cards:{"arcane-signet":1},pr:{"arcane-signet":{id:card.id,finish:"foil",art:"cached"}},
   tests:[{inn:"Arcane Signet",out:"Plains",why:"Keep",status:"helped",at:1}]},other:{name:"Not selected"}},
   cardDB:{"arcane-signet":{sid:card.id,remote:{art:"unneeded"}},other:{sid:"other"}},pins:["own","other"],profile:{bio:"🪄".repeat(2200000)},prefs:{},feed:{}};
 const full=makeBrowserBackup(state,"date");
 assert.equal(canRestoreBrowserBackup(browserBackupBlob(full,true)),false);
 assert.equal(full.data.profile.bio,state.profile.bio);
 const portable=makePortableDeckBackup(state,"own","date");
 assert.equal(canRestoreBrowserBackup(browserBackupBlob(portable)),true);
 assert.deepEqual(Object.keys(portable.data),["decks","pins","cards"]);
 assert.deepEqual(Object.keys(portable.data.decks),["own"]);
 assert.equal(portable.data.decks.own.pr["arcane-signet"].art,undefined);
 assert.equal(Object.keys(portable.data.cards).join(),"arcane-signet");
 assert.equal(portable.data.cards["arcane-signet"].sid,card.id);
 assert.equal(portable.data.cards["arcane-signet"].remote,undefined);
 assert.equal(harness().parse(JSON.parse(JSON.stringify(portable))).playtestHistory[0].status,"helped");
 assert.equal(makePortableDeckBackup(state,"missing","date"),null);
});
test("restored rows display all four outcomes without queue controls",()=>{
 const statuses=["testing","helped","nohelp","dismissed"];
 const deck={restoredPlaytestHistory:statuses.map((status,i)=>({inn:"Arcane Signet",out:"Plains",why:"Note "+i,status,at:1+i}))};
 const markup=exportsApi.restoredBackupPlaytests(deck);
 for(const label of ["Saved time · not applied","Tested · helped","Tested · didn’t help","Dismissed"])assert(markup.includes(label));
 assert(!markup.includes('data-a=')&&!markup.includes('<button'));
});

test('a valid saved deck survives unsupported siblings, in either order',()=>{
 const {scan}=harness();
 for(const reverse of [false,true]){
   const obj=input(), good=obj.data.decks.old;
   const invalid=[
     ['oversized',{...good,name:'Oversized draft',cards:{...good.cards,plains:1000}}],
     ['printing',{...good,pr:{'arcane-signet':{id:'wrong',finish:'foil'}}}],
     ['not-a-deck',null],
     ['missing-commander',{...good,cards:{plains:1}}]
   ];
   obj.data.decks=Object.fromEntries(reverse?[...invalid,['old',good]]:[['old',good],...invalid]);
   const report=scan(obj);
   assert.equal(report.skipped,4);
   assert.equal(report.decks.length,1);
   assert.equal(report.decks[0].name,'Old');
   assert.equal(report.decks[0].cards.plains,undefined);
 }
});
test('malformed envelopes are file-wide failures while all-invalid and empty archives are distinct',()=>{
 const {scan}=harness();
 assert.throws(()=>scan({...input(),version:2}),/version 1/);
 assert.throws(()=>scan({...input(),data:{decks:[],cards:{}}}),/version 1/);
 const obj=input();
 obj.data.decks.old.cover={s:"arcane-signet",col:{toString:null}};
 assert.equal(scan(obj).decks[0].coverColor,null);
 obj.data.decks={invalid:null}; assert.equal(scan(obj).skipped,1); assert.equal(scan(obj).decks.length,0);
 obj.data.decks={}; assert.equal(scan(obj).skipped,0); assert.equal(scan(obj).decks.length,0);
});
test('portable export has the same restore compatibility gate',()=>{
 const {scan}=harness(), {makePortableDeckBackup}=exportsApi;
 const state={decks:{old:input().data.decks.old},cardDB:{},pins:[]};
 assert.equal(scan(makePortableDeckBackup(state,'old','date')).skipped,0);
 state.decks.old.cards.plains=1000;
 assert.equal(scan(makePortableDeckBackup(state,'old','date')).skipped,1);
});
test("full and portable backups round-trip only the active exact commander's verified framing",async()=>{
 const key="front:"+card.id;
 const crop={key,x:.12,y:-.23,z:1.35};
 const nudge={key,x:-1,y:2};
 const otherId="92345678-1234-1234-1234-123456789012";
 const archive=input(), deck=archive.data.decks.old;
 deck.pr["arcane-signet"]={id:card.id,finish:"foil",art:artUrl(card.id)};
 const state={decks:{old:deck},cardDB:{},pins:[]};
 const {makeBrowserBackup,makePortableDeckBackup,readBackupCommanderFraming}=exportsApi;
 const {parse,prepare}=harness([{...card,art:artUrl(card.id)}]);
 async function restoreFraming(file){
  const backup=parse(JSON.parse(JSON.stringify(file)));
  const verified=await prepare(backup);
  assert.equal(verified.printings["arcane-signet"].id,card.id);
  assert.equal(verified.printings["arcane-signet"].finish,"foil");
  return JSON.parse(JSON.stringify(readBackupCommanderFraming({
   kind:"import",cmd:backup.cmd,pr:verified.printings,...backup.commanderFraming
  })));
 }
 for(const [source,expected] of [
  [{commanderArtNudge:{...nudge,cachedUrl:"drop"}},{commanderArtNudge:nudge}],
  [{commanderArtNudge:nudge,commanderArtCrops:[
   {...crop,key:"front:"+otherId},{...crop,key:"back:"+card.id},{...crop,z:3.1},{...crop,cachedUrl:"drop"}
  ]},{commanderArtCrops:[crop]}],
  [{commanderArtCrops:[{...crop,a:true}]},{commanderArtCrops:[{...crop,a:true}]}],
  [{commanderArtCrops:[{...crop,a:"true"}]},{commanderArtCrops:[crop]}],
  [{commanderArtNudge:{...nudge,x:1.2},commanderArtCrops:[{...crop,key:artUrl(card.id)},{...crop,key:"back:"+card.id},{...crop,y:"0.2"}]},{}]
 ]){
  delete deck.commanderArtNudge;
  delete deck.commanderArtCrops;
  Object.assign(deck,source);
  const portable=makePortableDeckBackup(state,"old","date");
  assert.deepEqual(await restoreFraming(makeBrowserBackup(state,"date")),expected);
  assert.deepEqual(await restoreFraming(portable),expected);
  assert.doesNotMatch(JSON.stringify(portable),/cachedUrl|scryfall\.io/);
 }
 deck.commanderArtCrops=[crop];
 deck.cover={s:"arcane-signet",art:"https://invalid.example/custom.webp"};
 assert.deepEqual(await restoreFraming(makeBrowserBackup(state,"date")),{});
 assert.deepEqual(await restoreFraming(makePortableDeckBackup(state,"old","date")),{});
 delete deck.cover;
 deck.coverPosition="center";
 assert.deepEqual(await restoreFraming(makeBrowserBackup(state,"date")),{});
 assert.deepEqual(await restoreFraming(makePortableDeckBackup(state,"old","date")),{});
});

test('restore guard tracks the actual packed library bytes and rejects a newer tab',()=>{
 const codec=require('../vendor/lz-string-1.5.0.min.js');
 const state={decks:{old:{runs:[{manual:true,engine:{summary:'kept',synergyFits:Array(100).fill('synthetic fit'),synergyCandidates:Array(100).fill('synthetic swap')}}]}}};
 let stored=JSON.stringify(state), quota=true;
 const localStorage={
  getItem:key=>key==='ec5'?stored:null,
  removeItem:key=>assert.notEqual(key,'ec5'),
  setItem:(key,value)=>{
   assert.equal(key,'ec5');
   if(quota&&!value.includes('recommendationArchiveLz1'))throw Object.assign(new Error('fixture quota'),{name:'QuotaExceededError'});
   stored=value;
  }
 };
 const storage=source.slice(source.indexOf('var $n="ec5";'),source.indexOf('function P(options){try{return xs(options)'));
 const verifier=source.slice(source.indexOf('function verifyRestoreDestination(){'),source.indexOf('I["restore-backup-deck"]='));
 assert(storage.includes('lastSavedLibrary')&&verifier.includes('throw new Error'));
 const cachedLibrary={EC5ReadInitialLibrary:bytes=>{
  assert.equal(bytes,stored);
  return JSON.parse(bytes);
 }};
 const diagnostics=[];
 const api=vm.runInNewContext(storage+verifier+'\n({xs,dl,verifyRestoreDestination})',{
  localStorage,LZString:codec,localQaHost:false,window:cachedLibrary,document:{getElementById:()=>null},
  recordDiagnostic:code=>diagnostics.push(code)
 });
 assert.equal(cachedLibrary.EC5ReadInitialLibrary,undefined);
 assert.doesNotThrow(()=>api.verifyRestoreDestination());
 api.xs();
 assert.match(stored,/recommendationArchiveLz1/);
 assert.doesNotThrow(()=>api.verifyRestoreDestination());
 const archive=JSON.parse(stored).decks.old.runs[0].engine.recommendationArchiveLz1;
 assert.deepEqual(JSON.parse(codec.decompressFromUTF16(archive)),[state.decks.old.runs[0].engine.synergyFits,state.decks.old.runs[0].engine.synergyCandidates]);
 stored=stored.replace('kept','updated elsewhere');
 assert.throws(()=>api.verifyRestoreDestination(),/another tab/);
 assert.throws(()=>api.xs(),/changed before this write/);
 assert.deepEqual(diagnostics,['storage.changed-in-another-tab']);
 assert.match(stored,/updated elsewhere/);
 assert.equal(api.dl().decks.old.runs[0].engine.synergyFits.length,100);
 assert.doesNotThrow(()=>api.verifyRestoreDestination());
});

test('restore identity follows the backed-up deck and its verified finish across exports',async()=>{
 const code=source.slice(source.indexOf('function restoreCopyContent('),source.indexOf('function verifyRestoreDestination('));
 const fingerprint=vm.runInNewContext(code+'\nrestoredDeckFingerprint',{TextEncoder,crypto:require('node:crypto').webcrypto});
 const {parse,prepare}=harness(), archive=input();
 archive.data.decks.old.cards.plains=10;
 const original=parse(archive);
 const prepared=await prepare(original);
 const expected=await fingerprint(original,prepared.printings);
 archive.createdAt='another export';
 archive.data.pins=['old'];
 archive.data.decks.old.cards={plains:10,'arcane-signet':1};
 archive.data.decks.old.pr['arcane-signet']={id:card.id,finish:'foil'};
 const same=parse(archive);
 assert.equal(await fingerprint(same,(await prepare(same)).printings),expected);
 archive.data.decks.old.pr['arcane-signet'].finish='nonfoil';
 const changed=parse(archive);
 assert.notEqual(await fingerprint(changed,(await prepare(changed)).printings),expected);
 assert.notEqual(await fingerprint({...original,sourceId:'other'},prepared.printings),expected);
 const crop={key:"front:"+card.id,x:.12,y:-.23,z:1.35};
 const legacy=await fingerprint(original,prepared.printings,{commanderArtCrops:[crop]});
 const adaptive=await fingerprint(original,prepared.printings,{commanderArtCrops:[{...crop,a:true}]});
 assert.notEqual(adaptive,legacy);
});

test('restore writes the copy and its verified missing cards together, and retries without a duplicate',async()=>{
 const start=source.indexOf('function restoreCopyContent(');
 const action=source.indexOf('I["restore-backup-deck"]=',start);
 const end=source.indexOf('\n};',action);
 assert(action>start&&end>action);
 const code=source.slice(source.indexOf("function backupCoverPrintingId("),source.indexOf("function parseBackupDecks("))+source.slice(source.indexOf("function captureDeviceRestoreScope("),source.indexOf('I["choose-portable-deck-backup"]'))+source.slice(start,end+3);
 const archive=input(), nudge={key:"front:"+card.id,x:1,y:0};
 archive.data.decks.old.commanderArtNudge=nudge;
 const {parse,prepare}=harness([{...card,art:artUrl(card.id)}]);
 const missing={s:"fixture-card",sid:"00000000-0000-0000-0000-000000000001",n:"Fixture Card"};
 archive.data.decks.old.cards[missing.s]=1;
 const backup=parse(archive);
 const initial={decks:{original:{name:'Existing',runs:[{score:65}]}},cardDB:{},pins:[],prefs:{target:4}};
 const messages=[];
 const storage={snapshot:JSON.stringify(initial),fail:true};
 let session={state:"signed-out",generation:1},admitted=true,retireOnLookup=false,writes=0;
 const account={snapshot:()=>session};
 const vmctx={accountShellDocument:null,window:{EvercraftAccount:account,EvercraftAccountLibraryAdmission:()=>admitted},backupPickerScopes:new WeakMap(),h:initial,backupDecks:[backup],backupRead:1,I:{},TextEncoder,crypto:require('node:crypto').webcrypto,
  $n:'ec5',lastSavedLibrary:storage.snapshot,localStorage:{getItem:()=>storage.snapshot},
  prepareRestoredDeck:async()=>{const result={...(await prepare(parse(input()))),records:[missing]};if(retireOnLookup)session={state:"signed-in",generation:2};return result;},resolveRestoredCover:async()=>null,
  readBackupCommanderFraming:exportsApi.readBackupCommanderFraming,
  X:()=>1700000000000,A:message=>messages.push(message),o:value=>value,K:()=>{},clearDeckRecoveryNotice:()=>{},location:{hash:"#/settings/recovery"},confirmSuccess:message=>messages.push(message),
  persistedBackupCard:slug=>vmctx.h.cardDB[slug],
  qt:(card,registry)=>{registry[card.s]=card},
  P:({expected,library})=>{
   writes++;
   assert.equal(expected,storage.snapshot);
   assert.equal(library.decks.original.name,"Existing");
   assert.deepEqual(initial.cardDB,{});
   assert.deepEqual(library.cardDB[missing.s],missing);
   if(storage.fail)return false;
   storage.snapshot=JSON.stringify(library);
   context.lastSavedLibrary=storage.snapshot;
   return true;
  }};
 const context=vm.createContext(vmctx);
 vm.runInContext(code,context);
 const restore=vmctx.I['restore-backup-deck'];
 const sheet={dataset:{backupRead:'1'},isConnected:true,hasAttribute:()=>false};
 vmctx.backupPickerScopes.set(sheet,{account,generation:1});
 const button={closest:()=>sheet,setAttribute(){},removeAttribute(){}};
 // The live restore action must never call its writer when a file picker
 // belongs to a retired sign-in generation, foreign route or sealed store.
 admitted=false;
 await restore({index:0},button);assert.equal(writes,0);
 admitted=true;vmctx.location.hash="#/home";
 await restore({index:0},button);assert.equal(writes,0);
 vmctx.location.hash="#/settings/recovery";
 vmctx.accountShellDocument={state:"checking"};
 await restore({index:0},button);assert.equal(writes,0);
 vmctx.accountShellDocument=null;
 retireOnLookup=true;
 await restore({index:0},button);assert.equal(writes,0);
 assert.equal(storage.snapshot,JSON.stringify(initial));
 session={state:"signed-out",generation:3};retireOnLookup=false;
 // An old picker remains retired even after signing back out.
 await restore({index:0},button);assert.equal(writes,0);
 vmctx.backupPickerScopes.set(sheet,{account,generation:3});
 await restore({index:0},button);
 assert.match(messages.at(-1).detail,/No deck was restored/);
 assert.equal(messages.at(-1).persistent,true);
 assert.deepEqual(Object.keys(initial.decks),['original']);
 storage.fail=false;
 await restore({index:0},button);
 assert.match(messages.at(-1),/Private deck copy restored/);
 const saved=JSON.parse(storage.snapshot);
 assert.equal(saved.decks.original.runs[0].score,65);
 assert.deepEqual(saved.cardDB[missing.s],missing);
 const restored=Object.values(saved.decks).find(deck=>deck.visibility==='private');
 assert.equal(restored.name,'Old');
 assert.deepEqual(restored.commanderArtNudge,nudge);
 vmctx.location.hash="#/settings/recovery";
 vmctx.h=saved;
 vmctx.backupDecks=[backup];
 await restore({index:0},button);
 assert.match(messages.at(-1).detail,/already in your saved decks/);
 assert.equal(Object.keys(JSON.parse(storage.snapshot).decks).length,2);
 const priorCopyId=Object.keys(saved.decks).find(id=>id!=="original");
 saved.decks[priorCopyId].cards["arcane-signet"]=2;
 storage.snapshot=JSON.stringify(saved);
 context.lastSavedLibrary=storage.snapshot;
 vmctx.backupDecks=[backup];
 vmctx.location.hash="#/settings/recovery";
 await restore({index:0},button);
 assert.match(messages.at(-1),/Private deck copy restored/);
 const editedAndFresh=JSON.parse(storage.snapshot).decks;
 assert.equal(Object.keys(editedAndFresh).length,3);
 assert.equal(editedAndFresh[priorCopyId].cards["arcane-signet"],2,"the edited copy is never overwritten");
 assert.equal(Object.values(editedAndFresh).find(d=>d.id!==priorCopyId&&d.visibility==="private").cards["arcane-signet"],1);

});

test("archived legacy cover metadata survives portable and full backup without becoming an active cover",()=>{
 const {makePortableDeckBackup,makeBrowserBackup}=exportsApi;
 const deck=input().data.decks.old;
 deck.cover=null;deck.restoredCoverMetadata={s:"arcane-signet",art:artUrl(card.id,"back"),printingId:card.id,col:"#AABBCC"};
 const state={decks:{old:deck},cardDB:{},pins:[]};
 const {parse}=harness();
 for(const out of [makePortableDeckBackup(state,"old","date"),makeBrowserBackup(state,"date")]){
  const roundTrip=parse(JSON.parse(JSON.stringify(out)));
  assert.equal(roundTrip.coverPrintingId,card.id);assert.equal(roundTrip.coverArt,artUrl(card.id,"back"));
 }
 assert.equal(deck.cover,null);
});
