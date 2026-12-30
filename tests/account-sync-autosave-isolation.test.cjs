const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
test("ordinary autosave remains synchronous; account autosave queues without claiming success",()=>{
 const code=app.slice(app.indexOf("function autoSaveDeck("),app.indexOf("function flushPendingDeckChanges("));
 let calls=[],queued=0;const ctx=vm.createContext({accountShellDocument:null,Ql:o=>(calls.push(o),true),queueMountedAccountAutosave:()=>queued++});
 vm.runInContext(code,ctx);assert.equal(ctx.autoSaveDeck(),true);assert.equal(calls.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{silent:true,preserveHistory:true,skipRender:true});
 ctx.accountShellDocument={};assert.equal(ctx.autoSaveDeck(),false);assert.equal(calls.length,1);assert.equal(queued,1);
 assert.match(app,/function Ql\(options=\{\}\)\{\s*if\(accountShellDocument\)return saveMountedAccountDeck\(\);/);
});
test("protected candidate save controls cannot mount in the ordinary autosave dock",()=>{
 const code=app.slice(app.indexOf("function ensureMountedAccountSaveBar("),app.indexOf("function nc(){"));
 const ctx=vm.createContext({accountShellDocument:null,document:{createElement(){throw Error("ordinary dock must not create account toolbar")}}});
 vm.runInContext(code,ctx);assert.doesNotThrow(()=>ctx.ensureMountedAccountSaveBar({querySelector(){throw Error("ordinary dock must not inspect account toolbar")}}));
 assert.match(code,/if\(!accountShellDocument\|\|dock\.querySelector\("#ub"\)\)return;/);
});
test("account autosave coalesces changes and fences stale editor, failed write, and clean draft",async()=>{
 const code=app.slice(app.indexOf("function queueMountedAccountAutosave("),app.indexOf("async function saveMountedAccountDeck("));
 let queued=[],saves=0,dirty=1;
 const editor={id:"deck",phase:"editing"},mounted={editor,guard:()=>true};
 const ctx=vm.createContext({accountShellDocument:mounted,E:{id:"deck"},Dt:()=>dirty,
  accountEditorActive:(m,e)=>ctx.accountShellDocument===m&&m.editor===e&&m.guard(),
  queueMicrotask:fn=>queued.push(fn),saveMountedAccountDeck:()=>{saves++}});
 vm.runInContext(code,ctx);
 ctx.queueMountedAccountAutosave();ctx.queueMountedAccountAutosave();
 assert.equal(queued.length,1);assert.equal(saves,0);queued.shift()();assert.equal(saves,1);
 editor.autoSaveFailed=true;ctx.queueMountedAccountAutosave();assert.equal(queued.length,0);
 editor.autoSaveFailed=false;ctx.queueMountedAccountAutosave();dirty=0;queued.shift()();assert.equal(saves,1);
 dirty=1;ctx.queueMountedAccountAutosave();ctx.accountShellDocument={editor:{id:"deck"}};queued.shift()();assert.equal(saves,1);
});
test("deck route parsing never substitutes another account deck or permits legacy writes",()=>{
 const code=app.slice(app.indexOf("function deckWorkspaceRouteBase("),app.indexOf("function ju("))+app.slice(app.indexOf("function mountedAccountDeckRoute("),app.indexOf("function mountedAccountPath("));
 const id="00000000-0000-4000-8000-000000000001";
 const ctx=vm.createContext({location:{hash:"#/decks"},URLSearchParams});vm.runInContext(code,ctx);
 for(const base of ["deck","list","analysis","upgrades","synergy","play"]){
  assert.equal(ctx.mountedAccountDeckRoute("#/"+base+"/"+id).base,base==="deck"?"list":base);
  assert.equal(ctx.mountedAccountDeckRoute("#/"+base+"/"+id).id,id);
 }
 for(const [hash,base] of [["#/home","home"],["#/decks","decks"],["#/tools","tools"],["#/cards","cards"],["#/cards/commanders","cards"],["#/new","new"],["#/profile","profile"],["#/profile/edit","profileedit"],["#/profile/edit?from=settings-account","profileedit"]])assert.equal(ctx.mountedAccountPrimaryRoute(hash).base,base);
 for(const [hash,base] of [["#/tools/scan","scan"],["#/tools/ask","ask"],["#/tools/ask?card=sol-ring","ask"],["#/new/previews?release=abc","new"],["#/new/printings","new"],["#/guide/brackets","guide"],["#/help","help"]])assert.equal(ctx.mountedAccountPrimaryRoute(hash).base,base);
 for(const hash of ["#/new/previews?owner=foreign","#/new/previews?release=a&release=b","#/tools/scan?owner=foreign","#/tools/ask?card=../../x"])assert.equal(ctx.mountedAccountPrimaryRoute(hash),null);
 for(const hash of ["#/decks/commanders","#/profile/foreign","#/profile/edit?owner=foreign","#/cards?write=1"])assert.equal(ctx.mountedAccountPrimaryRoute(hash),null);
 for(const hash of ["#/deck/foreign","nope","#/play/foreign","#/analysis/"+id+"/foreign","#/list/"+id+"?write=1"])assert.equal(ctx.mountedAccountDeckRoute(hash),null);
});
test("clean account metadata writes share the canonical CAS and never persist guest state",async()=>{
 const code=app.slice(app.indexOf("async function saveMountedAccountMetadata("),app.indexOf("async function saveMountedAccountDeck("));
 const editor={id:"deck",phase:"editing",base:{id:"deck",name:"original",protect:["mana-vault"],notes:[{x:1}]},handle:{revision:"original"},pinned:true};
 let dirty=0,fail=false,retire=false,calls=[],completed=0;
 const mounted={editor,guard:()=>!retire,actions:{save:async(...args)=>{calls.push(args);if(fail)throw Error("quota");return {undo:"undo-token"};}}};
 const ctx=vm.createContext({accountShellDocument:mounted,E:{id:"deck"},Dt:()=>dirty,structuredClone,
  accountEditorActive:(m,e)=>ctx.accountShellDocument===m&&m.editor===e&&m.guard(),
  mountedAccountMessage:()=>{},restrictMountedAccountControls:()=>{},completeMountedAccountSave:async()=>{completed++;editor.phase="editing";return true;}});
 vm.runInContext(code,ctx);
 dirty=1;assert.equal(await ctx.saveMountedAccountMetadata("deck",b=>b),false);
 dirty=0;assert.equal(await ctx.saveMountedAccountMetadata("other",b=>b),false);
 assert.equal(calls.length,0);
 assert.equal(await ctx.saveMountedAccountMetadata("deck",b=>({...b,name:"renamed"})),true);
 assert.equal(editor.base.name,"original");assert.equal(calls[0][0],editor.handle);
 assert.deepEqual(calls[0][1],{...editor.base,name:"renamed"});
 assert.equal(calls[0][2].allowUndo,true);assert.equal(mounted.undo.token,"undo-token");
 fail=true;assert.equal(await ctx.saveMountedAccountMetadata("deck",b=>({...b,name:"failed"})),false);
 assert.equal(editor.phase,"editing");assert.equal(completed,1);
 retire=true;assert.equal(await ctx.saveMountedAccountMetadata("deck",b=>b),false);
});
test("only complete matching analysis can become active in the scoped editor",async()=>{
 const code=app.slice(app.indexOf("function commanderProfileComparable("),app.indexOf("function commanderReceiptRows("))+app.slice(app.indexOf("function commanderExactSavedList("),app.indexOf("function commanderSavedBracketSnapshot("))+app.slice(app.indexOf("function selectMountedAccountAnalysis("),app.indexOf("// Ordinary metadata actions use the same"));
 const deck={id:"deck",cards:{sol:1}},run={manual:true,from:"engine",incomplete:false,key:"deck-key",inputsKey:"input-key",at:5,score:70,engineCommit:"model-commit",list:{sol:1},evidence:{},recommendations:{},engine:{score:70,scoreEvidence:{version:"model"},upgrades:[],synergyCandidates:[],synergyFits:[]}};
 const editor={id:deck.id,phase:"editing"},mounted={editor,guard:()=>true};let dirty=false,calls=[];
 const ctx=vm.createContext({accountShellDocument:mounted,E:deck,ot:{running:true,deckId:deck.id},Dt:()=>dirty,
  it:()=>"deck-key",analysisInputsKey:()=>"input-key",Nl:()=>({}),currentScoreModel:"model",zt:"model-commit",
  deckSaveEqual:(a,b)=>JSON.stringify(a)===JSON.stringify(b),accountEditorActive:(m,e)=>m===mounted&&e===editor&&m.guard(),
  saveMountedAccountMetadata:async(id,update,options)=>{calls.push([id,update({id,notes:[1]}),options]);return true;}});
 vm.runInContext(code,ctx);
 assert.equal(ctx.selectMountedAccountAnalysis(deck,[{score:99},run]),run);
 for(const invalid of [{...run,key:"old"},{...run,inputsKey:"old"},{...run,incomplete:true},{...run,engineCommit:"old"},{...run,list:{sol:2}},{...run,engine:{score:70}}])
  assert.equal(ctx.selectMountedAccountAnalysis(deck,[invalid]),null);
 assert.equal((await ctx.saveMountedAccountAnalysis(deck,run)).score,70);
 assert.equal(calls.length,1);assert.equal(calls[0][1].notes[0],1);assert.equal(calls[0][1].runs[0].score,70);assert.equal(calls[0][2].analysisCompleted,true);
 dirty=true;await assert.rejects(ctx.saveMountedAccountAnalysis(deck,run),/changed/);assert.equal(calls.length,1);
});

test("account playtest note uses canonical writer, retains failures, and cannot cross subjects",async()=>{
 const code=app.slice(app.indexOf("I.ptsave=function()"),app.indexOf("function Bu()"));
 const editor={route:"play",id:"deck"},mounted={editor,guard:()=>true};let writes=[],guest=0,ok=true,notice="",render=0;
 const input={value:"Test note"},deck={id:"deck",ptnotes:[{text:"existing"}]},state={id:"deck",draft:"Test note",turn:2,mull:1};
 let resolveWrite;
 const ctx=vm.createContext({I:{},E:deck,S:state,accountShellDocument:mounted,document:{getElementById:()=>input},
 X:()=>1,P:()=>{guest++;return true;},A:()=>{},accountEditorActive:(m,e)=>m===ctx.accountShellDocument&&m.editor===e&&m.guard(),
 saveMountedAccountMetadata:(id,update)=>{writes.push(update({id,ptnotes:[{text:"canonical"}]}));return new Promise(r=>resolveWrite=r);},
 mountedAccountMessage:m=>notice=m,resolveFloatingNotice:()=>{},confirmSuccess:()=>{},me:()=>render++});
 vm.runInContext(code,ctx);
 ctx.I.ptsave();assert.equal(guest,0);assert.equal(writes.length,1);assert.equal(writes[0].ptnotes[0].text,"canonical");assert.equal(writes[0].ptnotes[1].text,"Test note");assert.equal(deck.ptnotes.length,1);
 resolveWrite(false);await Promise.resolve();assert.equal(state.draft,"Test note");assert.match(notice,/text is kept/);assert.equal(render,1);
 ctx.I.ptsave();ctx.accountShellDocument={editor,guard:()=>true};ctx.S={id:"deck",draft:"other subject"};
 resolveWrite(false);await Promise.resolve();assert.equal(ctx.S.draft,"other subject");assert.equal(render,1);assert.equal(guest,0);
});

test("independent Social event routing binds the exact registered dialog, live generation and route",()=>{
 const code=app.slice(app.indexOf("function mountedSocialSurface("),app.indexOf("function clearMountedAccountState("));
 class Node{}; class HTMLDialogElement extends Node{
  constructor(){super();this.id="staging-friends";this.open=true;this.children=new Set();}
  contains(node){return node===this||this.children.has(node);}
 }
 const document={body:{}},root=new HTMLDialogElement(),forged=new HTMLDialogElement(),inside=new Node(),outside=new Node();
 root.ownerDocument=forged.ownerDocument=document;root.parentNode=forged.parentNode=document.body;root.children.add(inside);
 let current=true,guard=true;
 const port={root,isCurrent:()=>current,withdraw(){}};
 const ctx=vm.createContext({Node,HTMLDialogElement,document,window:{EvercraftInstalledSocialSurface:port},location:{hash:"#/account-friends"},accountShellDocument:{state:"ready",guard:()=>guard}});
 vm.runInContext(code,ctx);
 for(const route of ["#/account-friends","#/account-messages","#/account-friends/sign-in-failed"])assert.equal(ctx.mountedAccountSocialRoute(route),true);
 for(const route of ["#/account-profile","#/account-friends?write=1","#/account-messages/foreign","#/decks"])assert.equal(ctx.mountedAccountSocialRoute(route),false);
 assert.equal(ctx.mountedSocialAllows(inside),true);
 assert.equal(ctx.mountedSocialAllows(forged),false);assert.equal(ctx.mountedSocialAllows(outside),false);
 current=false;assert.equal(ctx.mountedSocialAllows(inside),false);
 current=true;guard=false;assert.equal(ctx.mountedSocialAllows(inside),false);
 guard=true;ctx.accountShellDocument.state="retired";assert.equal(ctx.mountedSocialAllows(inside),false);
 ctx.accountShellDocument.state="ready";ctx.location.hash="#/decks";assert.equal(ctx.mountedSocialAllows(inside),false);
 ctx.location.hash="#/account-messages";root.open=false;assert.equal(ctx.mountedSocialAllows(inside),false);
 root.open=true;root.parentNode={};assert.equal(ctx.mountedSocialAllows(inside),false);
});

test("username onboarding admission is bound only to the exact current modal",()=>{
 const code=app.slice(app.indexOf("function mountedUsernameSurface("),app.indexOf("function mountedSettingsAllows("));
 class Node{};class HTMLDialogElement extends Node{matches(s){return s==='dialog.username-setup'}contains(n){return n===this||n===inside}}
 const document={body:{}},root=new HTMLDialogElement(),fake=new HTMLDialogElement(),inside=new Node();
 root.ownerDocument=fake.ownerDocument=document;root.parentNode=fake.parentNode=document.body;root.open=fake.open=true;
 let current=true,guard=true;
 const ctx=vm.createContext({Node,HTMLDialogElement,document,window:{EvercraftInstalledUsernameSurface:{root,isCurrent:()=>current,withdraw(){}}},accountShellDocument:{state:'checking',guard:()=>guard}});
 vm.runInContext(code,ctx);assert.equal(ctx.mountedUsernameAllows(inside),true);assert.equal(ctx.mountedUsernameAllows(fake),false);
 current=false;assert.equal(ctx.mountedUsernameAllows(inside),false);current=true;guard=false;assert.equal(ctx.mountedUsernameAllows(inside),false);
 guard=true;ctx.accountShellDocument.state='retired';assert.equal(ctx.mountedUsernameAllows(inside),false);
 ctx.accountShellDocument.state='ready';root.open=false;assert.equal(ctx.mountedUsernameAllows(inside),false);
});

test('verified settings events cannot escape the actual account settings route or scope',()=>{
 const code=app.slice(app.indexOf('function mountedSettingsAllows('),app.indexOf('function clearMountedAccountState('));
 const real={},fake={};let guard=true,active=true;
 const mounted={state:'ready',settings:'account',guard:()=>guard};
 const ctx=vm.createContext({accountShellDocument:mounted,location:{hash:'#/settings/account'},window:{EvercraftInstalledSettingsSurface:{allows:n=>active&&n===real}}});
 vm.runInContext(code,ctx);
 assert.equal(ctx.mountedSettingsAllows(real),true);assert.equal(ctx.mountedSettingsAllows(fake),false);
 for(const [route,mode] of [['#/settings','home'],['#/settings/account','account'],['#/settings/deck','deck'],['#/settings/notifications','notifications'],['#/settings/privacy','privacy'],['#/settings/experience','experience'],['#/settings/recovery','recovery'],['#/settings/resources','resources'],['#/settings/about','about']])assert.equal(ctx.mountedAccountSettingsRoute(route),mode);
 for(const route of ['#/settings/account?other=1','#/settings/notifications/foreign','#/settings/privacy/foreign'])assert.equal(ctx.mountedAccountSettingsRoute(route),null);
 ctx.location.hash='#/settings/deck';assert.equal(ctx.mountedSettingsAllows(real),false);
 ctx.location.hash='#/settings/account';guard=false;assert.equal(ctx.mountedSettingsAllows(real),false);
 guard=true;active=false;assert.equal(ctx.mountedSettingsAllows(real),false);
 active=true;mounted.state='retired';assert.equal(ctx.mountedSettingsAllows(real),false);
});

test("device-only UI state retains canonical data isolation and rejects stale or foreign writes",async()=>{
 const {createDeviceStateStore}=await import("../account-sync/device-state.mjs");
 const A="00000000-0000-4000-8000-000000000001",B="00000000-0000-4000-8000-000000000002";
 let scope={subject:A,generation:1};
 const rows=new Map([["ec5","guest untouched"]]);
 const storage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)};
 const store=createDeviceStateStore({storage,currentScope:()=>scope});
 assert.deepEqual(store.read(),{prefs:{},feed:{alerts:{}},priceChecks:[]});
 const value={prefs:{cxLayout:"list",target:5,budget:50},feed:{alerts:{release:true},tests:{private:true}},priceChecks:[],decks:{private:"forbidden"},profile:{secret:"forbidden"}};
 assert.deepEqual(store.save(value),{prefs:{cxLayout:"list"},feed:{alerts:{release:true}},priceChecks:[]});
 assert.equal(rows.get("ec5"),"guest untouched");
 const receipt={deckId:"hero",at:7,key:"exact",score:73.1,ordinal:4,artifactSha256:"a".repeat(64),lastVerifiedAt:"2026-12-23T02:00:00Z",playProfileKey:null};
 assert.deepEqual(store.save({...value,bracketReceipts:[receipt,{...receipt,ordinal:9}]}).bracketReceipts,[receipt]);
 assert.deepEqual(createDeviceStateStore({storage,currentScope:()=>scope}).read().bracketReceipts,[receipt]);
 const stale=createDeviceStateStore({storage,currentScope:()=>scope});stale.read();
 store.save({prefs:{cxLayout:"grid"}});
 assert.throws(()=>stale.save(value),/changed/);
 scope={subject:B,generation:2};assert.throws(()=>store.save(value),/changed/);
 assert.deepEqual(store.read(),{prefs:{},feed:{alerts:{}},priceChecks:[]});
 assert.equal(rows.size,2);scope=null;assert.throws(()=>store.read(),/unavailable/);
});

test("account visibility glass sheet shows exactly three choices and does not fake publication or overwrite newer state",async()=>{
 const code=app.slice(app.indexOf("const accountVisibilityChoices="),app.indexOf("async function prepareAccountCommunity("));
 const op={id:"deck",sheet:{isConnected:true}},mounted={operation:op,actions:{}},renders=[],statuses=[],calls=[];
 let result={version:1,visibility:"private",currentVersion:1,currentVisibility:"private",publication:{status:"not-published",reason:"public-intent-absent"}},fail=false;
 mounted.actions.prepareVisibility=async()=>({visibility:"unknown",active:true,commit:async choice=>{calls.push(choice);if(fail)throw Error("lost");return result;}});
 const ctx=vm.createContext({accountOperationActive:(m,o)=>m===mounted&&o===op&&m.operation===o,
  accountOperationSheet:(m,o,title,body)=>{renders.push({title,body});o.sheet={isConnected:true};},
  accountOperationStatus:(o,text)=>statuses.push(text),restrictMountedAccountControls:()=>{},m:{eye:"eye",people:"people",lock:"lock",check:"check"},o:x=>x});
 vm.runInContext(code,ctx);
 await ctx.prepareAccountVisibility(mounted,op);
 const html=renders.at(-1).body;
 assert.equal((html.match(/data-account-op="visibility-choice"/g)||[]).length,3);
 for(const label of ["Public","Friends only","Private"])assert(html.includes("<b>"+label+"</b>"));
 assert(html.includes("earlier public version"));assert(!/Pod A|Pod B|Alex Rivera|Publish deck|Public description/.test(html));
 fail=true;await ctx.commitAccountVisibility(mounted,op,"private");
 assert.match(statuses.at(-1),/could not be confirmed/);
 await ctx.commitAccountVisibility(mounted,op,"public");assert.deepEqual(calls,["private"]);
 fail=false;await ctx.commitAccountVisibility(mounted,op,"private");assert.deepEqual(calls,["private","private"]);
 assert.match(renders.at(-1).body,/Visibility set to Private/);
 await ctx.prepareAccountVisibility(mounted,op);
 result={version:2,visibility:"public",currentVersion:3,currentVisibility:"friends",publication:{status:"not-published",reason:"public-intent-absent"}};
 await ctx.commitAccountVisibility(mounted,op,"public");assert.match(renders.at(-1).body,/Current setting: Friends only/);assert(!renders.at(-1).body.includes("available in Discovery"));
});

test("bulk account visibility selects saved cloud decks, reports partial outcomes and retries only unconfirmed writes",async()=>{
 const code=app.slice(app.indexOf("const accountVisibilityChoices="),app.indexOf("async function prepareAccountCommunity("));
 const op={id:"d0"},renders=[],statuses=[],calls=[],prepared=[];
 const rows=Array.from({length:7},(_,i)=>({deckId:"d"+i,state:"clean",summary:{name:i===6?"<unsafe>":"Deck "+i,updated_at:"known"}}));
 const mounted={operation:op,states:[...rows,{deckId:"local",state:"pending",summary:{name:"Local"}},{deckId:"deleted",state:"deleted",summary:{name:"Deleted",updated_at:"known"}},rows[0]],actions:{}};
 let lost=true;
 mounted.actions.prepareVisibility=async id=>{prepared.push(id);if(id==="d1")throw Error("unavailable");return {commit:async choice=>{
  calls.push([id,choice]);if(id==="d2"&&lost)throw Error("lost response");
  if(id==="d3")throw Object.assign(Error("conflict"),{status:409});
  return {version:1,currentVersion:id==="d4"?2:1,currentVisibility:id==="d4"?"private":choice,publication:{status:id==="d0"?"published":"not-published"}};
 }};};
 const ctx=vm.createContext({accountOperationActive:(m,o)=>m.operation===o,
  accountOperationSheet:(m,o,title,body)=>{renders.push(body);o.sheet={isConnected:true};},
  accountOperationStatus:(o,text)=>statuses.push(text),restrictMountedAccountControls:()=>{},m:{eye:"eye",people:"people",lock:"lock",check:"check"},o:x=>x.replace(/</g,"&lt;").replace(/>/g,"&gt;")});
 vm.runInContext(code,ctx);
 ctx.startAccountBulkVisibility(mounted,op);
 assert.match(renders.at(-1),/1 selected/);assert.match(renders.at(-1),/&lt;unsafe&gt;/);
 assert(!renders.at(-1).includes(">Local<"));assert(!renders.at(-1).includes(">Deleted<"));
 ctx.toggleAccountBulkSelection(mounted,op,null);assert.match(renders.at(-1),/7 selected/);
 await ctx.reviewAccountBulkVisibility(mounted,op);
 assert.deepEqual(prepared,rows.map(r=>r.deckId));assert.match(renders.at(-1),/6 of 7 selected decks verified/);
 assert.equal((renders.at(-1).match(/data-account-op="bulk-choice"/g)||[]).length,3);
 await ctx.commitAccountBulkVisibility(mounted,op,"public");
 assert.equal(calls.length,6);assert.match(statuses.at(-1),/6 of 6 verified/);
 assert.match(renders.at(-1),/3 of 7 decks confirmed Public/);assert.match(renders.at(-1),/1 available in Discovery; 2 publication not yet confirmed/);
 assert.match(renders.at(-1),/Unavailable/);assert.match(renders.at(-1),/Changed elsewhere/);assert.match(renders.at(-1),/Retry unconfirmed/);
 lost=false;await ctx.commitAccountBulkVisibility(mounted,op,"private");assert.equal(calls.length,6);
 await ctx.commitAccountBulkVisibility(mounted,op,"public");assert.deepEqual(calls.at(-1),["d2","public"]);
 assert.equal(calls.length,7);assert.match(renders.at(-1),/4 of 7 decks confirmed Public/);
 assert(!renders.at(-1).includes("Retry unconfirmed"));
});

test("bulk visibility stops dispatching immediately after account scope retires",async()=>{
 const code=app.slice(app.indexOf("const accountVisibilityChoices="),app.indexOf("async function prepareAccountCommunity("));
 const op={id:"a"},calls=[];
 const mounted={operation:op,states:["a","b"].map(deckId=>({deckId,state:"clean",summary:{name:deckId,updated_at:"known"}})),actions:{}};
 mounted.actions.prepareVisibility=async id=>({commit:async()=>{calls.push(id);mounted.operation=null;return {version:1,currentVersion:1,currentVisibility:"private",publication:{status:"not-published"}};}});
 const ctx=vm.createContext({accountOperationActive:(m,o)=>m.operation===o,accountOperationSheet:(m,o)=>{o.sheet={isConnected:true};},accountOperationStatus:()=>{},restrictMountedAccountControls:()=>{},m:{},o:x=>x});
 vm.runInContext(code,ctx);
 ctx.startAccountBulkVisibility(mounted,op);ctx.toggleAccountBulkSelection(mounted,op,null);
 await ctx.reviewAccountBulkVisibility(mounted,op);await ctx.commitAccountBulkVisibility(mounted,op,"private");
 assert.deepEqual(calls,["a"]);
});

test("disclosed creation UI defaults Public only when enabled and honors a private opt-out",()=>{
 const code=app.slice(app.indexOf("function accountCreationDisclosure("),app.indexOf("function accountNameSheet("));
 const ctx=vm.createContext({});vm.runInContext(code,ctx);
 const field={isConnected:true,checked:false},op={sheet:{querySelector:()=>field}},mounted={actions:{disclosedCreationEnabled:false}};
 assert.equal(ctx.accountCreationDisclosure(mounted,op),"");
 assert.equal(JSON.stringify(ctx.accountCreationChoice(mounted,op)),"{}");
 mounted.actions.disclosedCreationEnabled=true;
 assert.match(ctx.accountCreationDisclosure(mounted,op),/Public.*verified, eligible 100-card/);
 assert.match(ctx.accountCreationDisclosure(mounted,op),/Keep this deck private/);
 assert.equal(ctx.accountCreationChoice(mounted,op).creationVisibility.visibility,"public");
 field.checked=true;assert.equal(ctx.accountCreationChoice(mounted,op).creationVisibility.visibility,"private");
 op.creationPrivate=true;assert.match(ctx.accountCreationDisclosure(mounted,op),/data-account-creation-private checked/);
 field.isConnected=false;assert.throws(()=>ctx.accountCreationChoice(mounted,op),/disclosure unavailable/);
});
