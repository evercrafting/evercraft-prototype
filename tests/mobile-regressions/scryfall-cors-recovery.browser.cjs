// Native cross-origin failures must remain visible, retryable provider failures.
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const root=path.resolve(__dirname,"../..");
const fixture=require("../fixtures/mme221-library-state.json");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["webkit","chromium"].includes(engine));

(async()=>{
 const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const kind of ["collection","search"]){
   for(const mode of ["cors","abort"]){
    let failing=true,failed=0,successful=0;
    const remote=http.createServer((req,res)=>{
      const u=new URL(req.url,"http://localhost");
      const target=kind==="collection"?u.pathname==="/cards/collection":
        u.pathname==="/cards/search"&&(u.searchParams.get("q")||"").startsWith("t:token");
      req.resume();
      req.on("end",()=>{
        if(target&&failing){
          failed++;
          if(mode==="abort"){req.socket.destroy();return;}
          res.writeHead(429,{"Content-Type":"application/json"});
          res.end("{}");return;
        }
        if(target)successful++;
        res.writeHead(200,{"Cache-Control":"no-store","Content-Type":"application/json","Access-Control-Allow-Origin":"*",
          "Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS"});
        res.end(JSON.stringify({object:"list",data:[],has_more:false,total_cards:0,not_found:[]}));
      });
    });
    await new Promise(resolve=>remote.listen(0,"127.0.0.1",resolve));
    const provider="http://127.0.0.1:"+remote.address().port;
    const original=fs.readFileSync(path.join(root,"app.js"),"utf8");
    const app=original.replaceAll("https://api.scryfall.com/",provider+"/");
    const oldPin=createHash("sha256").update(original).digest("hex");
    const newPin=createHash("sha256").update(app).digest("hex");
    const host=await serveHomeScreen(()=>root,{transform:(name,bytes)=>{
      if(name==="/app.js")return Buffer.from(app);
      if(name==="/index.html")return Buffer.from(bytes.toString().replaceAll(oldPin,newPin));
      return bytes;
    }});
    const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],
      viewport:{width:320,height:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
    const label=engine+" 320 "+kind+" "+mode;
    try{
      await useLocalLibrary(context,"Scryfall QA",fixture);
      await context.route(url=>url.hostname==="api.scryfall.com",route=>route.abort());
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      const errors=[];
      page.on("pageerror",error=>errors.push(String(error.message||error)));
      await page.goto(host.base+"#/deck/gisa",{waitUntil:"domcontentloaded"});
      await page.locator("#decklist-results").waitFor({state:"attached"});
      await page.getByRole("navigation",{name:"Jump to section"}).getByRole("button",{name:/Tokens/}).click();
      const retry=page.locator("[data-a=tkretry]").first();
      const failure=page.locator(".tk-wait.err");
      await retry.waitFor({state:"visible"});
      assert.match(await failure.innerText(),engine==="webkit"?/Load failed/:/Failed to fetch/);
      assert(await failure.isVisible(),label+" failure visible");
      assert(failed>0,label+" provider failed");
      const previous=failed;
      await retry.click();
      for(let i=0;i<100&&failed===previous;i++)await page.waitForTimeout(50);
      await page.waitForTimeout(500);
      await retry.waitFor({state:"visible"});
      assert(failed>previous,label+" Retry requests again");
      assert(await failure.isVisible(),label+" repeated failure remains visible");
      failing=false;
      await retry.click();
      for(let i=0;i<200&&successful===0;i++)await page.waitForTimeout(50);
      await retry.waitFor({state:"detached"});
      await page.waitForTimeout(300);
      assert(successful>0,label+" successful Retry");
      assert.equal(await failure.count(),0);
      assert.deepEqual(errors,[],label+" page errors");
      console.log(label+" failure, Retry and recovery PASS");
    }finally{
      await context.close();await host.close();
      remote.closeAllConnections();
      await new Promise(resolve=>remote.close(resolve));
    }
   }
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
