const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const root=process.cwd(),origin=process.env.EVERCRAFT_TEST_URL,expectedDigest=process.env.EVERCRAFT_GENUINE_POLICY_DIGEST,githubToken=process.env.EVERCRAFT_GITHUB_TOKEN;
assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(origin));
assert(/^[a-f0-9]{64}$/.test(expectedDigest),"Require genuine independently retrieved protected seal");
assert(githubToken&&githubToken.length>20,"Require read-only CI credential so parallel visual proof cannot exhaust the public API quota");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",prefix=new URL(origin),width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
const rootPath="/repos/evercrafting/evercraft-prototype";
const hex="[a-f0-9]{40}";
const apiPath=new RegExp("^"+rootPath+"(?:/git/ref/heads/rules-data|/git/commits/"+hex+"|/git/trees/"+hex+"|/commits|/actions/runs/[0-9]+)$");
const rawPath=new RegExp("^/evercrafting/evercraft-prototype/"+hex+"/(?:commander/(?:seal|registry|comprehensive)\\.json|format-observation\\.json|status\\.json|index\\.html)$");
(async()=>{
 const browser=await (wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
 const profile=width>=920?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7");
 const context=await browser.newContext({...devices[profile],viewport:{width,height:width>=920?900:844},serviceWorkers:"block",reducedMotion:"reduce"});
 await useLocalLibrary(context,"Upgrades QA",{prefs:{noInfinite:true,budget:20}});
 await context.route("**/*",r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()==="GET"&&u.origin===prefix.origin&&u.pathname.startsWith(prefix.pathname)){
     let name=u.pathname.slice(prefix.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";
     const file=path.resolve(root,name);return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.continue():r.abort();
   }
   if(req.method()==="GET"&&u.hostname==="api.github.com"&&apiPath.test(u.pathname)){
     if(u.pathname.endsWith("/commits")&&(!u.searchParams.has("sha")||u.searchParams.get("path")!=="commander/seal.json"||u.searchParams.get("per_page")!=="1"))return r.abort();
     if(u.pathname.includes("/git/trees/")&&u.searchParams.get("recursive")!=="1")return r.abort();
     return r.continue({headers:{...req.headers(),authorization:"Bearer "+githubToken,"x-github-api-version":"2022-11-28"}});
   }
   if(req.method()==="GET"&&u.hostname==="raw.githubusercontent.com"&&rawPath.test(u.pathname))return r.continue();
   if(req.method()==="GET"&&u.hostname==="cards.scryfall.io")return r.continue();
   if(req.method()==="POST"&&u.hostname==="api.scryfall.com"&&u.pathname==="/cards/collection")return r.continue(); // read-only card lookup, no member/backend writes
   return r.abort();
 });
 const page=await context.newPage(),errors=[],requests=[];
 page.on("pageerror",e=>errors.push(e.message));page.on("response",r=>{if(/api.github.com|raw.githubusercontent.com/.test(r.url()))requests.push([r.status(),r.url()])});
 page.setDefaultTimeout(60000);
 const shot=async tag=>{if(process.env.EVERCRAFT_UPGRADES_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_UPGRADES_SHOTS,(wk?"webkit":"chromium")+"-"+width+"-"+tag+".png")})};
 const paint=loc=>loc.evaluateAll(els=>els.map(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {text:el.innerText,pressed:el.getAttribute("aria-pressed"),width:r.width,height:r.height,background:s.backgroundColor,edge:s.borderColor,radius:s.borderRadius,color:s.color,focus:s.outlineStyle,overflow:el.scrollWidth>el.clientWidth+1}}));
 const report=async(tag,loc)=>{const m=await paint(loc);console.log(tag,JSON.stringify(m));assert(m.length&&m.every(x=>x.width>0&&x.height>=44&&!x.overflow),tag+" stable inclusive touch targets");return m};
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
 const press=async loc=>{
   if(width>=920)return loc.click();
   await loc.waitFor({state:"visible"});await loc.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest"}));await page.waitForTimeout(350);
   const a=await loc.boundingBox();await page.waitForTimeout(300);const b=await loc.boundingBox();
   assert(a&&b&&Math.abs(a.x-b.x)<1&&Math.abs(a.y-b.y)<1&&Math.abs(a.width-b.width)<1&&Math.abs(a.height-b.height)<1,"Control must settle before a real touch gesture");
   assert(await loc.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit===el||el.contains(hit)}),"Control center must not be covered before touch");
   await loc.tap({force:true});
 };
 const dismiss=async()=>{const notice=page.getByRole("region",{name:"EverCraft address"});if(await notice.isVisible()){await press(notice.getByRole("button",{name:"Not now",exact:true}));await notice.waitFor({state:"detached"});assert(await page.evaluate(()=>Date.now()-Number(localStorage.getItem("evercraft:move:v1:notice-dismissed"))<60000))}};
 try{
  await page.goto(origin+"#/analysis/gisa",{waitUntil:"domcontentloaded"});
  await dismiss();
  const target=page.locator("select[data-commander-target]");
  await target.waitFor({timeout:90000});
  const options=await target.locator("option").evaluateAll(os=>os.map(o=>[o.value,o.textContent]));
  console.log("Current policy bracket targets",JSON.stringify(options));assert.equal(options.length,7);
  assert(options.some(o=>o[0]==="high-power"),"Genuine current high-power bracket");
  await target.selectOption("high-power");await press(page.getByRole("button",{name:"Confirm target",exact:true}));
  await press(page.getByRole("button",{name:"Analyze deck",exact:true}));
  await page.locator("#analysis-completion").getByText("Analysis ready").waitFor({timeout:120000});
  const before=await state(),run=before.runs.filter(r=>r.manual).at(-1);
  assert.equal(run.engine.commanderPolicy.policy.artifactSha256,expectedDigest,"Actual analysis must be attributed to the independently verified current seal");
  assert(run.commanderRecommendationTargetKey,"Target must be applied to recommendation run");
  await press(page.getByRole("link",{name:"Find Upgrades",exact:true}));
  const up=page.locator(".upgrades-screen");await up.locator(".up-filter-row").waitFor();
  assert(await up.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await report("focus/budget controls",up.locator(".up-filter-row>button"));await shot("workspace");
  for(const [kind,id,label,value] of [["focus","upgoal","Upgrade focus","interact"],["budget","upbudget","Card budget","5"],["focus","upgoal","Upgrade focus","all"],["budget","upbudget","Card budget","20"]]){
    await press(up.locator("#"+id));const sheet=page.getByRole("dialog",{name:label,exact:true});await sheet.waitFor();
    const choices=sheet.locator(".up-choices>button");const m=await report(label,choices);assert.equal(m.filter(x=>x.pressed==="true").length,1);
    await shot(kind+"-"+value);await press(sheet.locator('[data-a="upgrade-filter-value"][data-value="'+value+'"]'));await sheet.waitFor({state:"detached"});
  }
  assert.match(await up.locator("#upbudget b").innerText(),/\$20/);
  await press(up.getByRole("button",{name:/Browse all synergies/}));const browse=page.getByRole("dialog",{name:"Browse all synergies",exact:true});await browse.waitFor();
  await report("Browse native options",browse.locator(".up-browse-controls select"));
  const views=browse.getByRole("group",{name:"Synergy layout"});await report("Browse layout",views.getByRole("button"));
  for(const view of ["List view","Grid view"]){await press(views.getByRole("button",{name:view,exact:true}));assert.equal(await views.getByRole("button",{name:view,exact:true}).getAttribute("aria-pressed"),"true");await shot(view.toLowerCase().replace(" ","-"))}
  await press(browse.getByRole("button",{name:"Close",exact:true}));await browse.waitFor({state:"detached"});
  const after=await state();assert.deepEqual(after.cards,before.cards);assert.deepEqual(after.runs,before.runs);assert.deepEqual(errors,[]);
  console.log("Genuine policy-attested Upgrades focus/budget/synergy visual and nonmutation journey PASS",expectedDigest,requests);
 }catch(e){console.error("Genuine policy fetches",JSON.stringify(requests));console.error("Page errors",JSON.stringify(errors));await shot("failure");throw e}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
