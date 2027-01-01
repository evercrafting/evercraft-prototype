
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("function syncAnalysisPillWrap("),app.indexOf("const analysisPillWrapObserver="));

test("Analysis strategy and bracket pill measures wrapping with its divider present",()=>{
 const ctx={};vm.createContext(ctx);vm.runInContext(source,ctx);
 let wrapped=false,width=335;
 const divider={};
 const wraps=()=>width<(wrapped?330:340);
 const strategy={offsetTop:10};
 const bracket={get offsetTop(){return wraps()?32:10;}};
 const pill={
  querySelector:s=>s.includes("first-child")?strategy:s.includes("analysis-pill-bracket")?bracket:divider,
  classList:{contains:()=>wrapped,remove:()=>{wrapped=false;},toggle:(name,value)=>{wrapped=value;}}
 };
 for(const [w,expected] of [[360,false],[335,true],[335,true],[290,true],[335,true],[360,false],[335,true]]){
  width=w;ctx.syncAnalysisPillWrap(pill);
  assert.equal(wrapped,expected,"pill width "+w);
 }
});
