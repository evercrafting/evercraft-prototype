const assert=require("node:assert/strict");
const {chromium}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:18543/";
  assert(["localhost","127.0.0.1"].includes(new URL(base).hostname));
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try {
    const context=await browser.newContext();
    const page=await context.newPage();
    // Install the real worker in a disposable origin without opening an account or deck.
    await page.goto(base+"privacy.html");
    await page.evaluate(async()=>{await navigator.serviceWorker.register("sw.js");await navigator.serviceWorker.ready;});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:60000});
    await context.setOffline(true);
    const exported=await page.evaluate(async()=>{
      const m=await import("./score-lab/analyzer-beta.mjs?v=plan-beta-1");
      return typeof m.mountAnalyzerBeta;
    });
    assert.equal(exported,"function");
    console.log("Fresh service worker served the beta module on first offline import");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
