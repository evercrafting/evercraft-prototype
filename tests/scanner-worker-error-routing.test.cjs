const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const app=readFileSync("app.js","utf8");
const from=app.indexOf("async function createScanWorker(");
const to=app.indexOf("function cs()",from);
assert(from>=0&&to>from);
function fixture(createWorker){
 return runInNewContext(app.slice(from,to)+"\ncreateScanWorker",{
  Tesseract:{createWorker},loadScanOcr:async()=>{},setTimeout,clearTimeout,Error
 });
}
test("OCR initialization failure rejects the existing scanner startup rather than throwing a page error",async()=>{
 let report,resolveWorker,terminated=0;
 const create=fixture((language,mode,options)=>{
  report=options.errorHandler;
  assert.equal(typeof report,"function");
  return new Promise(resolve=>{resolveWorker=resolve});
 });
 const startup=create("7");
 await new Promise(resolve=>setImmediate(resolve));
 report("WASM initialization error");
 await assert.rejects(startup,/WASM initialization error/);
 resolveWorker({terminate:async()=>{terminated++},setParameters(){assert.fail("late failed startup must not configure a worker")}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(terminated,1,"retire a worker that resolves after startup failure");
});
test("initialized worker returns normally and per-job errors are not thrown as global exceptions",async()=>{
 let report,parameters;
 const worker={setParameters:async value=>{parameters=value}};
 const create=fixture(async(language,mode,options)=>{report=options.errorHandler;return worker});
 assert.equal(await create("6"),worker);
 assert.equal(parameters.tessedit_pageseg_mode,"6");
 assert.doesNotThrow(()=>report("recognition error"));
});
