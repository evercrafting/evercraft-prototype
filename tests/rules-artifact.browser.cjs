const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {tmpdir}=require("node:os");
const {createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const candidate=path.resolve(__dirname,"..");
const shell=process.env.EVERCRAFT_RULES_BASE_SHELL||candidate;
const {serveHomeScreen,useLocalLibrary}=require(path.join(shell,"tests/support/local-home-screen.cjs"));
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const target="704.5aa";

(async()=>{
 const bytes=await fs.readFile(path.join(candidate,"rules5.json"));
 const source=JSON.parse(bytes);
 const oldSameEdition={...source,rules:source.rules.filter(([number])=>number!==target)};
 assert.equal(oldSameEdition.rules.length,source.rules.length-1,"the bundled edition restores 704.5aa");
 const oldBytes=Buffer.from(JSON.stringify(oldSameEdition));
 const checkedAt="2026-12-14T08:57:48Z";
 const at=Date.parse(checkedAt)+60*60*1000;
 const fresh={sha256:source.sha256,effective:source.effective,artifactSha256:sha(bytes),checkedAt};
 const legacy={sha256:source.sha256,effective:source.effective,checkedAt};
 const stale={...fresh,checkedAt:"2026-12-10T00:00:00Z"};
 const badBytes=Buffer.from(JSON.stringify({...source,rules:source.rules.map(row=>row[0]===target?[target,"UNVERIFIED FIXTURE"]:row)}));
 const older=Buffer.from(JSON.stringify({...source,date:undefined,effective:"October 1, 2026",sha256:"a".repeat(64)}));
 const scenarios=[
  ["matching payload",bytes,fresh,bytes,0,/Wizards checked/],
  ["same version incomplete bundle",oldBytes,fresh,bytes,1,/Wizards checked/],
  ["unbound publication",oldBytes,legacy,bytes,1,/Current source check unavailable/],
  ["legacy status cannot downgrade trusted bundle",bytes,legacy,oldBytes,1,/Saved copy used/],
  ["missing status cannot downgrade trusted bundle",bytes,null,oldBytes,1,/Saved copy used/],
  ["malformed status is not legacy",bytes,{...legacy,artifactSha256:"not a digest"},badBytes,1,/Saved copy used/],
  ["overdue check",bytes,stale,bytes,0,/source check is overdue/],
  ["mismatched bytes",bytes,{...fresh,artifactSha256:"a".repeat(64)},badBytes,1,/Saved copy used/],
  ["older edition without ISO date",bytes,null,older,1,/Saved copy used/]
 ];
 let bundled=bytes;
 const server=await serveHomeScreen(()=>shell,{transform:async(name,original)=>
  name==="/rules5.json"?bundled:name==="/app.js"&&shell!==candidate?fs.readFile(path.join(candidate,"app.js")):original
 });
 const engine=process.argv[2]==="webkit"?webkit:chromium;
 const browser=engine===chromium?await engine.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--renderer-process-limit=1"]}):null;
 try{
  for(const [name,bundle,status,remote,requests,label] of scenarios){
   bundled=bundle;
   const options={...devices[engine===webkit?"iPhone 13":"Pixel 7"],timezoneId:"America/Chicago",serviceWorkers:"block"};
   // WPE's ephemeral test context drops CacheStorage on a top-level reload.
   const profile=engine===webkit?await fs.mkdtemp(path.join(tmpdir(),"ec-rules-wpe-")):null;
   const ctx=profile?await engine.launchPersistentContext(profile,{...options,executablePath:process.env.WEBKIT_BIN}):await browser.newContext(options);
   let downloads=0,metadata=status,artifact=remote;
   try{
    await useLocalLibrary(ctx,"Rules QA");
    await ctx.route(url=>url.origin!==new URL(server.base).origin,route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith("/rules-data/status.json"))return metadata?route.fulfill({json:metadata}):route.abort();
      if(path.endsWith("/rules-data/rules.json")){downloads++;return route.fulfill({body:artifact,contentType:"application/json"});}
      return route.abort();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(20000);
    await page.clock.setFixedTime(new Date(at));
    await page.goto(server.base+"#/tools/ask",{waitUntil:"commit"});
    const ask=async()=>{
      await page.locator("#rqq").fill("CR "+target);
      await page.getByRole("button",{name:"Ask",exact:true}).tap();
      const answer=page.locator("#rans");
      await answer.getByText("Official rule "+target,{exact:true}).waitFor();
      return answer.innerText();
    };
    const actual=await ask();
    assert.match(actual,label,name);
    assert.doesNotMatch(actual,/UNVERIFIED FIXTURE|Effective October/,name);
    assert.equal(downloads,requests,name);
    const verifiedCache=async()=>page.evaluate(async()=>{
      const cache=await caches.open("ec5-verified-rules-v2");
      const response=await cache.match("https://raw.githubusercontent.com/evercrafting/evercraft-prototype/rules-data/rules.json");
      return response?[response.headers.get("X-EverCraft-Rules-Artifact"),await response.text()]:null;
    });
    if(name==="same version incomplete bundle"){
      const initial=await verifiedCache();
      assert(initial);
      assert.equal(initial[0],fresh.artifactSha256);
      assert.equal(sha(initial[1]),fresh.artifactSha256);
      for(const badStatus of [legacy,null,{...fresh,artifactSha256:"a".repeat(64)}]){
        metadata=badStatus;artifact=oldBytes;
        await page.reload({waitUntil:"domcontentloaded"});
        try{
          assert.match(await ask(),/Saved copy used/,"the v2 artifact still supplies "+target);
        }catch(error){
          console.error("verified reload",engine.name(),badStatus?.artifactSha256||"unbound",
            await page.locator("#rans").innerText(),(await verifiedCache())?.[0]);
          throw error;
        }
        assert.deepEqual(await verifiedCache(),initial,"unbound or mismatched response cannot replace verified bytes");
      }
    }else assert.equal(await verifiedCache(),null,"this scenario never replaces or creates a verified cache");
    console.log("PASS "+engine.name()+" "+name);
   }finally{await ctx.close();if(profile)await fs.rm(profile,{recursive:true,force:true});}
  }
 }finally{await browser?.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
