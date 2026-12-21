const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
test("ordinary editor autosave uses device save only; protected account save remains receipt-gated",()=>{
 const code=app.slice(app.indexOf("function autoSaveDeck("),app.indexOf("function flushPendingDeckChanges("));
 let calls=[];const ctx=vm.createContext({accountShellDocument:null,Ql:o=>(calls.push(o),true)});
 vm.runInContext(code,ctx);assert.equal(ctx.autoSaveDeck(),true);assert.equal(calls.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{silent:true,preserveHistory:true,skipRender:true});
 ctx.accountShellDocument={};assert.equal(ctx.autoSaveDeck(),false);assert.equal(calls.length,1);
 assert.match(app,/function Ql\(options=\{\}\)\{\s*if\(accountShellDocument\)return saveMountedAccountDeck\(\);/);
});
test("protected candidate save controls cannot mount in the ordinary autosave dock",()=>{
 const code=app.slice(app.indexOf("function ensureMountedAccountSaveBar("),app.indexOf("function nc(){"));
 const ctx=vm.createContext({accountShellDocument:null,document:{createElement(){throw Error("ordinary dock must not create account toolbar")}}});
 vm.runInContext(code,ctx);assert.doesNotThrow(()=>ctx.ensureMountedAccountSaveBar({querySelector(){throw Error("ordinary dock must not inspect account toolbar")}}));
 assert.match(code,/if\(!accountShellDocument\|\|dock\.querySelector\("#ub"\)\)return;/);
});