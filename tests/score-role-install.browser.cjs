const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8177/";
const origin=new URL(base).origin;
const endpoint="https://test.supabase.co/functions/v1/score-role-stage";
const fixture=`(() => {
  const seed=JSON.parse(localStorage.ec5||"{}");
  const ec=window.EC5;
  const cards={...ec.sample};
  for(const [i,key] of Object.keys(cards).entries()){
    const card=ec.cards[key];
    if(!card)continue;
    ec.cards[key]={...card,oid:"00000000-0000-4000-a000-"+String(i+1).padStart(12,"0"),
      oracle_id:undefined,jobs:["draw"]};
  }
  seed.decks={"qa-role-deck":{id:"qa-role-deck",name:"Synthetic role deck",kind:"personal",
    cmd:["gandalf-the-white"],cards,pr:{},cover:null,runs:[],notes:[],tests:[],status:"complete",target:4,
    newAt:{},plan:null,tag:"",created:1,opened:1,edited:1}};
  localStorage.ec5=JSON.stringify(seed);
})();\n`;
// The simulated card fixture changes app bytes. Pin that exact test-only
// response in the isolated test shell instead of bypassing script integrity.
const appFixture=fixture+require("node:fs").readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const fixtureSha=require("node:crypto").createHash("sha256").update(appFixture).digest("hex");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    let baseline;
    for(const mode of ["disabled","enabled","gpc"]){
      const context=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
      await context.addInitScript(mode=>{
        Object.defineProperty(navigator,"globalPrivacyControl",{value:mode==="gpc"});
        // Keep the actual Web Lock API; count callback invocations for the repeat check.
        if(navigator.locks){
          const request=navigator.locks.request.bind(navigator.locks);
          navigator.locks.request=(name,...args)=>{if(name==="evercraft.score-role-stage.v1")
            window.roleLocks=(window.roleLocks||0)+1;return request(name,...args)};
        }
        window.EvercraftAccount={localAccess:()=>true};
        localStorage.ec5=JSON.stringify({session:{name:"QA"}});
      },mode);
      const received=[];
      let configReads=0;
      await context.route("**/*",async route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.href===endpoint){
          const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS",
            "access-control-allow-headers":"apikey, content-type"};
          if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
          received.push({body:request.postDataJSON(),headers:await request.allHeaders()});
          return route.fulfill({status:204,headers});
        }
        if(url.origin!==origin)return route.abort();
        if(url.pathname===new URL(base).pathname||url.pathname.endsWith("/index.html")){
          const fetched=await route.fetch(),html=await fetched.text();
          const pinned=html.replace(/(app\.js\?v=5\.0\.release-)[a-f0-9]{64}(-diagnostics1)/g,(_,left,right)=>left+fixtureSha+right);
          assert.notEqual(pinned,html,"fixture must use its exact app pin");
          return route.fulfill({response:fetched,body:pinned});
        }
        if(url.pathname.endsWith("/app.js")){
          const fetched=await route.fetch();
          return route.fulfill({response:fetched,body:appFixture});
        }
        if(url.pathname.endsWith("/analysis-contribution-config.json"))return route.fulfill({json:{}});
        if(url.pathname.endsWith("/score-role-stage-config.json")){
          configReads++;
          if(mode!=="disabled")return route.fulfill({json:{mode:"synthetic-local-qa",url:endpoint,key:"sb_publishable_test"}});
        }
        return route.continue();
      });
      const page=await context.newPage();
      await page.goto(base+"#/analysis/qa-role-deck");
      const analyze=page.getByRole("button",{name:"Analyze deck",exact:true});
      await analyze.waitFor();
      assert.equal(configReads,0);
      if(!(await analyze.isEnabled())) throw Error(await page.locator('#anfix').innerText());
      await analyze.click();
      await page.getByRole("button",{name:"Give analysis feedback"}).waitFor();
      const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["qa-role-deck"].runs[0]);
      assert.ok(Number.isFinite(saved.score));
      baseline??=[saved.score,saved.bracket];
      assert.deepEqual([saved.score,saved.bracket],baseline);
      if(mode==="enabled"){
        await page.waitForFunction(()=>performance.getEntriesByType("resource").some(x=>x.name.endsWith("/score-role-stage")));
        assert.equal(received.length,1);
        assert.deepEqual(Object.keys(received[0].body).sort(),["card","model","plan","role"]);
        assert.match(received[0].body.card,/^00000000-0000-4000-a000-/);
        assert.equal(received[0].body.role,"draw");
        for(const header of ["authorization","cookie","referer"])assert.equal(received[0].headers[header],undefined);
        await page.getByRole("button",{name:/^(Run again|Re-?analyze|Analyze deck)$/i}).first().click();
        await page.waitForFunction(()=>window.roleLocks>=2);
        assert.equal(received.length,1);
      }else{
        assert.equal(received.length,0);
        if(mode==="gpc")assert.equal(configReads,0);
        else {
          await page.waitForFunction(()=>performance.getEntriesByType("resource").some(x=>x.name.endsWith("/score-role-stage-config.json")));
          assert.equal(configReads,1);
        }
      }
      await context.close();
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
