const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8"),css=fs.readFileSync("styles.css","utf8");
const escape=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;");
test("Synergy retains all explicit distinct interactions without repeating identical selected rules",()=>{
 const start=app.indexOf("function synergyEvidenceMarkup("),end=app.indexOf("// Read-only matches",start);
 const ctx=vm.createContext({o:escape});
 vm.runInContext(app.slice(start,end)+";this.render=synergyEvidenceMarkup;",ctx);
 const row={evidence:[
  {explicit:true,direction:"provides",partner:"Partner A",source:"Emit a token",payoff:"Protect tokens",commander:true},
  {explicit:true,direction:"provides",partner:"Partner B",source:"Emit a token",payoff:"Count tokens"},
  {explicit:true,direction:"provides",partner:"Partner B",source:"Emit a token",payoff:"Count tokens"},
  {explicit:true,direction:"benefits",partner:"Partner C",source:"Another source",payoff:"Sacrifice a token"},
  {explicit:false,partner:"Unverified",source:"Not evidence",payoff:"Not evidence"}
 ]};
 const markup=ctx.render(row,"Candidate <card>");
 assert.equal((markup.match(/Emit a token/g)||[]).length,1);
 assert.equal((markup.match(/Count tokens/g)||[]).length,1);
 assert.match(markup,/<b>Candidate &lt;card><\/b><p>Emit a token<\/p>/);
 for(const content of ["Protect tokens","Count tokens","Sacrifice a token","Another source","Commander","Potential interactions"])assert(markup.includes(content),content);
 assert.doesNotMatch(markup,/Unverified|Not evidence/);
 const viewerStart=app.indexOf("function Xt(){"),browseStart=app.indexOf("function renderBrowseViewerPanel(",viewerStart);
 assert(viewerStart>=0&&browseStart>viewerStart,"deck and Synergy share Xt before the browse renderer");
 const viewer=app.slice(viewerStart,browseStart);
 assert.match(viewer,/panel\.append\(extra\);\s*(?:\/\/[^\n]*\n\s*)?panel\.append\(parts\.credit\.node\);/,"Synergy evidence precedes its actual attribution footer");
 assert.match(css,/\.viewer\.synergy-card-viewer \.card-panel-printing:empty,[\s\S]*?display:none/);
});
test("browse shortcut uses exact legal selection, existing chooser and authorized destination; editor is excluded",()=>{
 const start=app.indexOf("function browseDetailQuickAddSurface("),end=app.indexOf("function discoveryDeckAllowed(",start);
 const ctx=vm.createContext({M:{base:"cards"},h:{decks:{a:{id:"a"}}},accountShellDocument:null,
  discoverySelection:c=>c.selection,commanderLegalFor:c=>c.legal,Xl:c=>!!c.preview,discoveryIdentityKnown:c=>!!c.ci,
  discoveryDeckAllowed:d=>!d.kind,o:escape,m:{more:"<svg></svg>"}
 });
 vm.runInContext(app.slice(start,end)+";this.ready=browseDetailQuickAddReady;this.markup=browseDetailQuickAddMarkup;",ctx);
 const c={selection:{card:{legal:"legal",ci:[]},print:{id:"exact"}}};
 for(const base of ["home","cards","new"]){ctx.M.base=base;assert.equal(ctx.ready(c),true);}
 for(const base of ["list","deck","synergy","analysis","scan","collections"]){ctx.M.base=base;assert.equal(ctx.ready(c),false);}
 ctx.M.base="cards";
 for(const field of ["collectionInspect","cameraMatch","adderSource"])assert.equal(ctx.ready({...c,[field]:true}),false);
 assert.equal(ctx.ready({selection:{card:{legal:"unverified",ci:[]}}}),false);
 assert.equal(ctx.ready({selection:null}),false);
 ctx.accountShellDocument={guard:()=>true,state:"ready",primary:"cards",states:[{deckId:"a",editable:false}]};
 assert.equal(ctx.ready(c),false);ctx.accountShellDocument.states[0].editable=true;assert.equal(ctx.ready(c),true);
 ctx.accountShellDocument.editor={};assert.equal(ctx.ready(c),false);
 ctx.accountShellDocument=null;
 assert.match(ctx.markup({n:"Exact card"},c),/data-a="cdtargets" aria-haspopup="dialog"/);
 assert.match(ctx.markup({n:"Exact card"},{selection:null}),/hidden disabled/);
 assert.match(app,/if\(button\.matches\("\.browse-card-quick-add"\)&&!browseDetailQuickAddReady\(context\)\)return/);
});

test("browse details route through unified deck edit viewer with quiet Scryfall footer",()=>{
 const start=app.indexOf("function ut("),end=app.indexOf("function priceHistoryMarkup(",start),source=app.slice(start,end);
 assert.match(source,/Ji\("browse",n\.s\)/);
 const panelStart=app.indexOf("function renderBrowseViewerPanel("),panelEnd=app.indexOf("function freezeViewerArtwork(",panelStart),panel=app.slice(panelStart,panelEnd);
 assert.match(panel,/id="cd-scryfall"[\s\S]*?>Scryfall<\/a>/);
 assert.match(panel,/panel\.append\(extra\);\s*panel\.append\(parts\.credit\.node\);/,"browse source credit remains after actions and context");
 assert.match(panel,/card-panel-identity[\s\S]*viewerAddToDeckButtonMarkup\(/,"browse header keeps the add-to-deck button");
 assert.doesNotMatch(panel,/Ask about this card|Why It Fits/);
});

test("seven verified Game Changers survive missing labels, unavailable policy, and exact saved recovery",()=>{
 const membership=app.slice(app.indexOf("function verifiedGameChangerMembership("),app.indexOf("function commanderReportSnapshot("));
 const start=app.indexOf("function savedGameChangerFact("),end=app.indexOf("function cardGridFinishMarkup(",start);
 const ids=Array.from({length:7},(_,i)=>"00000000-0000-4000-8000-"+String(i+1).padStart(12,"0"));
 const report={status:"verified-current",unresolvedIdentityCount:0,policy:{lastVerifiedAt:"2026-12-28T12:00:00Z"},membership:{count:7,confirmedOracleIds:ids}};
 let state={},displayed=report,assessment=null,receipts=[];
 const deck={id:"qa",cards:{a:1},runs:[]},run={manual:true,key:"exact",engine:{gameChangers:[],commanderPolicy:report},list:{a:1}};
 deck.runs=[run];
 const ctx=vm.createContext({queueMicrotask,ue:d=>d.runs.at(-1),currentCommanderRuntime:()=>state,
  commanderDisplayReport:()=>displayed,commanderRuntimeModule:{assessPagesDeck:()=>assessment},ee:()=>null,
  commanderExactSavedList:(d,r)=>!!r&&r.key==="exact"&&JSON.stringify(d.cards)===JSON.stringify(r.list),
  commanderValidBracketSnapshot:r=>!!r,commanderStoredProfileMatches:()=>true,commanderReceiptRows:()=>receipts,
  commanderReceiptMatches:(d,r,x)=>d.id===x.deckId&&r.key===x.key});
 vm.runInContext(membership+app.slice(start,end)+";this.fact=deckGameChangerFact;this.badge=isDeckGameChanger",ctx);
 assert.equal(ctx.fact(deck).count,7);
 state=null;assert.equal(ctx.fact(deck).count,7);assert.equal(ctx.fact(deck).status,"last-verified");
 assert.equal(ctx.badge({oracle_id:ids[0]},deck),true);
 deck.cards.b=1;assert.equal(ctx.fact(deck).count,null,"edited roster cannot reuse old count");
 delete deck.cards.b;
 run.engine.commanderPolicy=null;assert.equal(ctx.fact(deck).count,null,"no evidence is not zero");
 receipts=[{deckId:"qa",key:"exact",lastVerifiedAt:report.policy.lastVerifiedAt,gameChangerCount:7,gameChangerIds:ids}];
 assert.equal(ctx.fact(deck).count,7);
 state={};displayed=null;assessment={...report,membership:{count:0,confirmedOracleIds:[]}};
 assert.equal(ctx.fact(deck).count,0,"an actual verified zero supersedes older evidence");
 assessment={...report,unresolvedIdentityCount:1,membership:{count:null,confirmedOracleIds:[]}};
 assert.equal(ctx.fact(deck).count,7,"partial verification does not erase exact historical evidence");
 assert.match(app,/gameChangers\.count\?\?"—"/);
});

test("account device receipt retains bounded exact membership without changing legacy receipts",async()=>{
 const {deviceState}=await import("../account-sync/device-state.mjs");
 const old={deckId:"qa",at:7,key:"exact",score:73.1,ordinal:5,artifactSha256:"a".repeat(64),lastVerifiedAt:"2026-12-28T12:00:00Z",playProfileKey:null};
 const ids=Array.from({length:7},(_,i)=>"00000000-0000-4000-8000-"+String(i+1).padStart(12,"0"));
 const receipt={...old,gameChangerCount:7,gameChangerIds:ids};
 assert.deepEqual(deviceState({bracketReceipts:[old,receipt]}).bracketReceipts,[old,receipt]);
 assert.deepEqual(deviceState({bracketReceipts:[{...receipt,gameChangerCount:-1}]}).bracketReceipts,[old]);
 assert.deepEqual(deviceState({bracketReceipts:[{...receipt,gameChangerIds:["invalid"]}]}).bracketReceipts,[{...old,gameChangerCount:7}]);
});

test("every shared more glyph is opted into stationary SVG feedback and compact menus retain header material",()=>{
 assert.match(app,/more:D\.replace\("<svg","<svg data-ec-ellipsis"\)/);
 assert.match(app,/const glyphOnly=face\.matches\([^\n]+\)\|\|!!sharedEllipsisGlyph\(face\)/);
 assert.match(app,/if\(!modal&&!button\.closest\("\.sheet"\)\)\{[\s\S]*?panel\.classList\.add\("ec-header-paint-preserving"\)/);
 assert.match(css,/#app>\.bar\.over:has\(\+main\.deck-overview\)\s*\{[\s\S]*?inline-size:44px;block-size:44px;padding:0;margin:0;border:0;[\s\S]*?backdrop-filter:none!important/);
 assert.match(css,/\.ec-header-paint-preserving\),dialog\[open\]\)/);
 assert.match(css,/\[data-ec-ellipsis\]\{scale:var\(--ec-dot-press-scale,1\)\}/);
});
