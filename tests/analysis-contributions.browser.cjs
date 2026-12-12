const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {execFileSync}=require("node:child_process");
const site="https://joinevercraft.com/";
const pages=new Map(["privacy/","analyze/"].map(path=>[site+path,
  execFileSync("unzip",["-p","_review/EverCraft-Public-Entry.zip",path+"index.html"])]));
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8177/";
const endpoint="https://test.supabase.co/functions/v1/analysis-contributions";
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    for(const enabled of [true,false]){
      const context=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
      await context.addInitScript(gpc=>{
        Object.defineProperty(navigator,'globalPrivacyControl',{value:gpc});
        window.EvercraftAccount={localAccess:()=>true};
        if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
      }, !enabled);
      const received=[];
      await context.route("**/*",route=>{
        const request=route.request(),url=new URL(request.url());
        if(pages.has(url.href))return route.fulfill({contentType:"text/html",body:pages.get(url.href)});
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
      const privacy=page.getByRole("link",{name:/Privacy.*How EverCraft handles data/});
      assert.equal(await privacy.getAttribute("href"),site+"privacy/");
      await privacy.click();
      const notice=page.getByRole("link",{name:"Read the full Analyze notice"});
      assert.equal(await notice.getAttribute("href"),"/analyze/");
      await notice.click();
      assert.equal(page.url(),site+"analyze/");
      await page.getByRole("heading",{name:"What Analyze shares",exact:true}).waitFor();
      assert.equal(received.length,0);
      await page.goto(base+"#/analysis/gandalf");
      await page.getByRole("button",{name:"Analyze deck",exact:true}).waitFor();
      assert.equal(received.length,0);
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
    console.log("A normal Analyze run shares coarse metrics only after a manual Analyze and respects browser privacy.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
