const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8177/";
const endpoint="https://test.supabase.co/functions/v1/analysis-contributions";
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    for(const enabled of [true,false]){
      const context=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
      await context.addInitScript(()=>{
        window.EvercraftAccount={localAccess:()=>true};
        if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
      });
      const received=[];
      await context.route("**/*",route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.href===endpoint){
          if(request.method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":new URL(base).origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"apikey, content-type"}});
          received.push(request.postDataJSON());
          return route.fulfill({status:204,headers:{"access-control-allow-origin":"*"}});
        }
        if(url.pathname.endsWith("/analysis-contribution-config.json")){
          return route.fulfill({json:{key:"sb_publishable_test",url:endpoint}});
        }
        return url.origin===new URL(base).origin?route.continue():route.abort();
      });
      const page=await context.newPage();
      await page.goto(base+"#/settings");
      const setting=page.getByRole("checkbox",{name:/Share score stats/});
      assert(!(await setting.isChecked()));
      if(enabled)await setting.check();
      await page.goto(base+"#/analysis/gandalf");
      await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
      await page.getByRole("button",{name:"Give analysis feedback"}).waitFor();
      if(enabled){
        await page.waitForFunction(()=>performance.getEntriesByType("resource").some(item=>item.name.includes("test.supabase.co")));
        assert.equal(received.length,1);
        assert.equal(received[0].event,"deck-analysis");
        assert.equal(received[0].plan,"tokens");
        assert.deepEqual(Object.keys(received[0]).sort(),["event","outcome","plan","scoreBand"]);
      }else{
        assert.equal(received.length,0);
      }
      await context.close();
    }
    console.log("A normal Analyze run shares coarse metrics only after an explicit opt-in.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
