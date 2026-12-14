const {browseSynergies,findSynergyOnPage}=require("./support/upgrades-ui.cjs");
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
const seed=require("./fixtures/viewer-printings.json")[0];
const id="790f9433-7565-4f7f-88e8-8af762ea0296";
function art(size,uuid){
  return "https://cards.scryfall.io/"+size+"/front/"+uuid[0]+"/"+uuid[1]+"/"+uuid+".jpg";
}
const hungry={...seed,id,name:"Hungry Ghoul",oracle_id:"4a7a55a3-568c-4c31-9460-5b94dc0121d8",
  set:"fdn",collector_number:"62",type_line:"Creature — Zombie",finishes:["nonfoil"],
  image_uris:Object.fromEntries(["small","normal","large"].map(size=>[size,art(size,id)]))};
const other=Array.from({length:46},(_,n)=>{
  const uuid="23d621d4-6668-4366-944c-"+String(n).padStart(12,"0");
  return {...seed,id:uuid,oracle_id:uuid,name:"Queue Fixture "+n,finishes:["nonfoil"],
    image_uris:Object.fromEntries(["small","normal","large"].map(size=>[size,art(size,uuid)]))};
});
const order=[...other.slice(0,38),hungry,...other.slice(38)];
const all=new Map(order.map(x=>[x.name,x]));
async function main(){
  const baseline=process.argv.includes("--baseline");
  const server=await serveHomeScreen(()=>process.cwd());
  const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await (web?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...devices[process.env.EVERCRAFT_TEST_DEVICE||(web?"iPhone 13":"Pixel 7")],serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Artwork fixture");
    const requests=[];
    let named=0,allowFull=false,releaseSlow;
    const slow=new Promise(resolve=>{releaseSlow=resolve});
    await context.route("**/*",async route=>{
      const u=new URL(route.request().url());
      if(u.origin===new URL(server.base).origin){
        if(u.pathname!=="/app.js")return route.continue();
        const r=await route.fetch(),source=await r.text();
        const mark="Gn(),markLocalShell()";
        assert.equal(source.split(mark).length,2);
        return route.fulfill({response:r,body:source.replace(mark,"window.artQueueQA={state:()=>h};"+mark)});
      }
      if(u.hostname==="api.scryfall.com"){
        if(u.pathname==="/cards/named"){
          const name=u.searchParams.get("exact");
          if(name===other[0].name)await slow;
          if(name===hungry.name&&++named===1)return route.fulfill({status:503,json:{}});
          const row=all.get(name);
          return route.fulfill({json:row||{data:[],status:404}});
        }
        if(u.pathname==="/cards/collection"){
          const identifiers=route.request().postDataJSON().identifiers;
          const data=identifiers.flatMap(item=>item.name!==other[0].name&&item.name!==hungry.name&&all.has(item.name)?[all.get(item.name)]:[]);
          return route.fulfill({json:{data,not_found:[]}});
        }
        if(u.pathname==="/cards/"+id)return route.fulfill({json:hungry});
        return route.fulfill({json:{data:[],status:404}});
      }
      if(u.hostname!=="cards.scryfall.io")return route.abort();
      requests.push(u.pathname);
      if(u.pathname.startsWith("/large/")&&u.pathname.includes("/23d621d4-")&&!allowFull)
        return route.fulfill({status:503,body:"Full images deliberately not ready"});
      return route.fulfill({path:"img/ghoulcaller-gisa-lg.webp",contentType:"image/webp"});
    });
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.goto(server.base+"#/analysis/gisa");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
    await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor({timeout:45000});
    await page.evaluate(order=>{
      const current=JSON.parse(localStorage.ec5),deck=current.decks.gisa,run=deck.runs.at(-1);
      run.engine.synergyEvidenceVersion=2;
      run.engine.synergyCandidates=[];
      run.engine.synergyFits=order.map(card=>({name:card.name,price:0.22,planFit:true,basis:"fixture",
        oracle:"Fixture: sacrifice outlet",card:{tl:card.type_line,mc:"{1}{B}",mv:2,ot:"Sacrifice a creature.",
          ci:["B"],oid:card.oracle_id,layout:"normal"}}));
      if(run.recommendations){run.recommendations={...run.recommendations,synergyFits:run.engine.synergyFits,synergyCandidates:[]}}
      localStorage.ec5=JSON.stringify(current);
    },order);
    await page.goto(server.base+"?art-queue=1#/upgrades/gisa");
    const section=page.locator(".synergy-candidates");
    if(baseline)await section.locator("summary").tap();
    else await section.getByRole("heading",{name:"Best Synergies"}).waitFor();
    try{
      const ready=page.locator('[data-synergy-name="Queue Fixture 2"] img');
      if(baseline){
        await page.waitForTimeout(1500);
        assert.equal(await ready.evaluate(im=>!im.hidden&&im.naturalWidth>0),false,
          "Baseline leaves successful rows waiting for another card's metadata");
        return;
      }
      await ready.waitFor();
      await page.waitForFunction(()=>document.querySelector('[data-synergy-name="Queue Fixture 2"] img')?.naturalWidth>0);
      assert((await ready.getAttribute("src")).includes("/small/"));
      assert.equal(requests.filter(path=>path.includes("/23d621d4-")&&path.startsWith("/large/")).length,0);
    }finally{releaseSlow()}
    const browse=await browseSynergies(page);
    // Enter one card before the reported card and swipe/navigate into the cold, missing-metadata slot.
    const prior=await findSynergyOnPage(browse,"Queue Fixture 37");
    await prior.scrollIntoViewIfNeeded();
    allowFull=true;
    await prior.tap();
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    await viewer.waitFor();
    const next=viewer.locator(".v-arrow.r");
    await next.tap();
    await viewer.getByRole("heading",{name:"Hungry Ghoul",exact:true}).waitFor();
    await page.waitForFunction(id=>{
      const image=document.querySelector(".viewer .slot:not(.side) .hi.on");
      return image?.naturalWidth>0&&image.src.includes(id);
    },id);
    assert(named>=2,"the current card recovered from its temporary metadata failure");
    await viewer.locator(".slot:not(.side) .slide").tap();
    const full=page.getByRole("dialog",{name:/Enlarged card: Hungry Ghoul/});
    await full.getByRole("img",{name:"Hungry Ghoul",exact:true}).waitFor();
    assert((await full.getByRole("img",{name:"Hungry Ghoul",exact:true}).getAttribute("src")).includes(id));
    await full.getByRole("button",{name:"Close enlarged card"}).tap();
    await viewer.getByRole("button",{name:"Close and return"}).tap();
    await prior.waitFor();
    assert.deepEqual(errors,[]);
    console.log("Successful list thumbnails paint without waiting on slow metadata or full-size art; Hungry Ghoul recovers after an exact lookup failure and opens enlarged.");
  }finally{await browser.close();await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
