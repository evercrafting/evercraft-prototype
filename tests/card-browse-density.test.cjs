const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8"),css=fs.readFileSync("styles.css","utf8");
function fixture(prefs={},saved=true){
 const select={isConnected:true,value:"3",dataset:{directoryGridDensity:"cards"},selectedOptions:[{textContent:"One column"}]};
 const screen={scrollTop:10,getBoundingClientRect:()=>({top:0,bottom:844})};
 const button={innerHTML:"",title:""};
 const image={decoded:true},tile={isConnected:true,image,getBoundingClientRect:()=>({top:root.dataset.directoryGridColumns==="1"?220:200,bottom:500})};
 let writes=0;
 const root={dataset:{},closest:()=>screen,querySelector:q=>q==="#directory-density-trigger"?button:select,querySelectorAll:()=>[tile]};
 const scope={h:{prefs},m:{grid:"grid",list:"list",down:"down"},persistDeviceLocalState:()=>{writes++;return saved},A:()=>{}};
 vm.createContext(scope);
 vm.runInContext(app.slice(app.indexOf("function directoryIcon("),app.indexOf("function normalizeDirectoryColors(")),scope);
 scope.syncDirectoryGridDensity(root);
 return {scope,root,select,screen,button,tile,image,writes:()=>writes};
}
test("density is device-only, defaults safely, changes in place and anchors the same card",()=>{
 const f=fixture({cxGridColumns:"invalid",commanderGridColumns:"2",cxLayout:"grid"});
 assert.equal(f.root.dataset.directoryGridColumns,"3");
 const before=f.scope.directoryBrowseLayout();
 assert.equal((before.match(/<button /g)||[]).length,2);
 f.root.directoryMarkup=before;
 f.select.value="1";f.select.onchange();
 assert.equal(f.root.dataset.directoryGridColumns,"1");
 assert.equal(f.scope.h.prefs.cxGridColumns,"1");assert.equal(f.scope.h.prefs.commanderGridColumns,"2");
 assert.equal(f.scope.h.prefs.cxLayout,"grid");assert.equal(f.writes(),1);
 assert.equal(f.tile.image,f.image);assert.equal(f.screen.scrollTop,30);
 assert.equal(f.root.directoryMarkup,f.scope.directoryBrowseLayout());
 assert.match(f.button.innerHTML,/<rect/);assert.equal(f.button.title,"One column");
 f.select.value="invalid";f.select.onchange();assert.equal(f.writes(),1);
 assert.match(css,/#cres\[data-directory-grid-columns="1"\] .directory-results\.directory-grid\{\s*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/#cres\[data-directory-grid-columns="2"\] .directory-results\.directory-grid\{\s*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
test("failed preference write keeps the previous density and does not change layout",()=>{
 const f=fixture({cxGridColumns:"2"},false);
 f.select.value="1";f.select.onchange();
 assert.equal(f.scope.h.prefs.cxGridColumns,"2");assert.equal(f.root.dataset.directoryGridColumns,"2");
 assert.equal(f.select.value,"2");assert.equal(f.screen.scrollTop,10);
});
test("mounted device state retains only scoped density preferences",async()=>{
 const {deviceState}=await import("../account-sync/device-state.mjs");
 assert.deepEqual(deviceState({prefs:{cxGridColumns:"1",commanderGridColumns:"2",secret:"no"},decks:{private:"no"}}).prefs,{cxGridColumns:"1",commanderGridColumns:"2"});
});

function releaseFixture(prefs={},saved=true){
 const scope={h:{prefs},m:{grid:"grid",list:"list",down:"down"},o:s=>s,persistDeviceLocalState:()=>{writes++;return saved},A:()=>{}};
 let writes=0;
 const screen={scrollTop:10,getBoundingClientRect:()=>({top:0,bottom:844})};
 const buttons={preview:{},printing:{}};
 const selects=Object.fromEntries(["preview","printing"].map(kind=>[kind,{
   isConnected:true,value:"3",get selectedOptions(){return [{textContent:{"1":"One column","2":"Two columns","3":"Compact grid"}[this.value]}]},
   closest:()=>({querySelector:()=>buttons[kind]})
 }]));
 const image={decoded:true},tile={isConnected:true,image,getBoundingClientRect:()=>({top:root.dataset.magicPreviewGridColumns==="1"?220:200,bottom:500})};
 const root={dataset:{},closest:()=>screen,querySelectorAll:q=>q.includes('magic-preview"]')?[selects.preview]:q.includes('magic-printing"]')?[selects.printing]:[tile]};
 vm.createContext(scope);
 vm.runInContext(app.slice(app.indexOf("function directoryIcon("),app.indexOf("function normalizeDirectoryColors(")),scope);
 vm.runInContext(app.slice(app.indexOf("function magicCardDensityKey("),app.indexOf("let magicPreviewSetTab=")),scope);
 scope.syncMagicCardDensity(root);
 return {scope,root,selects,screen,buttons,tile,image,writes:()=>writes};
}
test("New Releases resizes the mounted gallery and remembers independent density without changing layout or artwork",()=>{
 const f=releaseFixture({cxGridColumns:"2",commanderGridColumns:"1",magicPreviewGridColumns:"invalid",magicPrintingGridColumns:"2",cxLayout:"grid"});
 assert.deepEqual(f.root.dataset,{magicPreviewGridColumns:"3",magicPrintingGridColumns:"2"});
 for(const [label,kind] of [["Preview","preview"],["Matched card","preview"],["Printing","printing"]]){
  const html=f.scope.magicCardLayoutSwitch(false,label,kind);
  assert.equal((html.match(/<button /g)||[]).length,2);
  assert.match(html,/aria-haspopup="menu"/);
  assert.ok(html.includes('aria-label="'+label+' grid view"'));
  assert.ok(html.includes('data-directory-grid-density="magic-'+kind+'"'));
 }
 f.selects.preview.value="1";f.selects.preview.onchange();
 assert.equal(f.root.dataset.magicPreviewGridColumns,"1");assert.equal(f.root.dataset.magicPrintingGridColumns,"2");
 assert.equal(f.scope.h.prefs.cxGridColumns,"2");assert.equal(f.scope.h.prefs.commanderGridColumns,"1");assert.equal(f.scope.h.prefs.cxLayout,"grid");
 assert.equal(f.tile.image,f.image);assert.equal(f.screen.scrollTop,30);assert.equal(f.buttons.preview.title,"One column");
 f.selects.printing.value="3";f.selects.printing.onchange();
 assert.equal(f.root.dataset.magicPrintingGridColumns,"3");assert.equal(f.root.dataset.magicPreviewGridColumns,"1");
 assert.equal(f.writes(),2);
 f.selects.preview.value="bad";f.selects.preview.onchange();assert.equal(f.writes(),2);
 for(const kind of ["preview","printing"])for(const n of ["1","2"])assert.ok(css.includes('#cres[data-magic-'+kind+'-grid-columns="'+n+'"] .magic-'+kind+'-results.directory-grid'));
});
test("New Releases failed device write leaves layout, scroll and prior preference intact",()=>{
 const f=releaseFixture({magicPreviewGridColumns:"2"},false);
 f.selects.preview.value="1";f.selects.preview.onchange();
 assert.equal(f.selects.preview.value,"2");assert.equal(f.root.dataset.magicPreviewGridColumns,"2");
 assert.equal(f.scope.h.prefs.magicPreviewGridColumns,"2");assert.equal(f.screen.scrollTop,10);
});
test("New Releases density is a device preference, not account content",async()=>{
 const {deviceState}=await import("../account-sync/device-state.mjs");
 assert.deepEqual(deviceState({prefs:{magicPreviewGridColumns:"1",magicPrintingGridColumns:"2",cxGridColumns:"3",private:"no"}}).prefs,
  {magicPreviewGridColumns:"1",magicPrintingGridColumns:"2",cxGridColumns:"3"});
});
