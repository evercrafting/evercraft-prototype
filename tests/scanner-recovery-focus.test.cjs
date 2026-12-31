const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const test=require("node:test");
const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
const extract=(from,to)=>{const a=app.indexOf(from),b=app.indexOf(to,a);assert(a>=0&&b>a);return app.slice(a,b)};
const block=selector=>{const a=css.indexOf(selector);assert(a>=0);return css.slice(a,css.indexOf("}",a)+1)};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 const document={activeElement:null};const node=()=>({focus(){document.activeElement=this},hidden:false});
 const status=node(),torch=node(),photo=node(),close=node(),search=node(),video=node();
 const candidates={retry:null,querySelector(selector){assert.equal(selector,'[data-a="scan-retry"]');return this.retry},
  replaceChildren(){if(document.activeElement===this.retry)document.activeElement=null;this.retry=null},
  set innerHTML(markup){this.markup=markup;this.retry=node()}};
 const fields={"#scst":status,"#sccand":candidates,"video":video,'[data-a="scan-torch"]':torch,".sc-native-photo":photo};
 const dialog={querySelector(selector){assert(fields[selector],selector);return fields[selector]},
  classList:{add(){}},isConnected:true};
 const session={el:dialog};let reject,requests=0;
 const context={document,j:session,navigator:{mediaDevices:{getUserMedia(){}}},setTimeout:()=>1,clearTimeout(){},os:async()=>{},cs:async()=>{},
  claimCardCamera(){requests++;return new Promise((_,fail)=>{reject=fail})},
  stopScanStream(s){s.cameraAttempt=null},recordDiagnostic(){},scanRecoveryMessage:()=>"Allow camera, then retry.",o:String,I:{}};
 runInNewContext(extract("function startCardScanner(session){","function scanPreviewCrop(")+extract("function showCameraRetry(session,","I[\"scan-torch\"]")+
  "\nthis.start=startCardScanner;this.recover=showCameraRetry;",context);
 const deny=async()=>{reject({name:"NotAllowedError"});await tick()};
 return {context,document,session,status,close,search,photo,candidates,deny,requests:()=>requests};
}
test("scanner permission explanation is a full-width native 44px disclosure",()=>{
 const rule=block(".scan-permission-help summary {");
 assert.match(rule,/inline-size:100%/);
 assert.match(rule,/min-block-size:var\(--ec-control-touch,44px\)/);
 assert.match(rule,/overflow-wrap:anywhere/);
 assert.match(app,/<p class="sc-st" id="scst" tabindex="-1" aria-live="polite">/);
});
test("repeated camera denial preserves retry focus without increasing request count",async()=>{
 const f=fixture();f.close.focus();f.context.start(f.session);await f.deny();
 assert.equal(f.document.activeElement,f.close,"first denial must not steal existing focus");
 assert.equal(f.requests(),1);assert.equal(f.photo.hidden,false);
 assert.match(f.candidates.markup,/<summary>How to allow camera access<\/summary>/);
 f.candidates.retry.focus();f.context.start(f.session);
 assert.equal(f.document.activeElement,f.status);assert.equal(f.status.textContent,"Opening camera…");
 assert.equal(f.candidates.retry,null);assert.equal(f.requests(),2);
 f.context.start(f.session);assert.equal(f.requests(),2,"pending attempt cannot duplicate permission request");
 await f.deny();assert.equal(f.document.activeElement,f.candidates.retry);assert.equal(f.status.textContent,"Camera access was blocked.");
});
test("moving to search while retry is pending does not have focus stolen on denial",async()=>{
 const f=fixture();f.context.recover(f.session,"Camera access was blocked.","permission-blocked",true);
 f.candidates.retry.focus();f.context.start(f.session);assert.equal(f.document.activeElement,f.status);
 f.search.focus();await f.deny();assert.equal(f.document.activeElement,f.search);
 assert(f.candidates.retry);assert.equal(f.photo.hidden,false);
});
test("retiring a pending scanner cannot restore the removed retry or create a new prompt",async()=>{
 const f=fixture();f.context.recover(f.session,"Camera access was blocked.","permission-blocked",true);
 f.candidates.retry.focus();f.context.start(f.session);
 f.context.j=null;f.close.focus();await f.deny();
 assert.equal(f.document.activeElement,f.close);assert.equal(f.candidates.retry,null);assert.equal(f.requests(),1);
});
