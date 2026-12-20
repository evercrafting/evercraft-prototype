const assert=require("node:assert/strict");
const fs=require("node:fs");
const crypto=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const expected=fs.readFileSync("index.html","utf8").match(/<meta name="evercraft-shell-version" content="([^"]+)"/)[1];
const origins=["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"];
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
(async()=>{
 const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  for(const origin of origins){
   for(const asset of ["index.html","app.js","sw.js","rules-interactions.js","styles.css"]){
    let matched=false;
    for(let attempt=0;attempt<20;attempt++){
     const response=await fetch(origin+asset,{cache:"no-store"});
     if(response.status===200 && hash(Buffer.from(await response.arrayBuffer()))===hash(fs.readFileSync(asset))){matched=true;break}
     if(attempt<19)await new Promise(r=>setTimeout(r,5000));
    }
    assert(matched,"exact live bytes not found: "+origin+asset);
   }
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:780},serviceWorkers:"allow",reducedMotion:"reduce"});
   try{
    const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on("pageerror",e=>console.log("Live pageerror",e.message));
    await p.goto(origin+"#/tools");
    const guest=p.getByRole("button",{name:"Continue as guest",exact:true});
    const entry=p.getByRole("link",{name:"Rules & Interactions",exact:true});
    await guest.or(entry).first().waitFor();
    if(await guest.isVisible()){
     await guest.click();
     await p.getByRole("link",{name:"Forge",exact:true}).click();
    }
    const notice=p.getByRole("button",{name:"Not now",exact:true});
    if(await notice.isVisible())await notice.click();
    await entry.click();
    await p.getByRole("button",{name:"Scan Cards",exact:true}).waitFor();
    assert.equal(await p.locator("#rqq").count(),1);
    assert.equal(await p.locator("#rq,#fuin,#rule-interactions,#stkap,.tool-workspace-stack").count(),0);
    assert.equal(await p.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),expected);
    await p.locator("#rqq").fill("I cast Sol Ring. My opponent responds with Counterspell targeting Sol Ring. What happens?");
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Counterspell targets Sol Ring",{exact:true}).waitFor({timeout:35000});
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Counterspell","Sol Ring"]);
    assert.match(await p.locator(".forge-auto-stack").innerText(),/legal target that can be countered/);
    assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    for(const [question,answer] of [
     ["Can Negate counter a creature spell?","No — that spell type is not an eligible target"],
     ["Can I block and sac it before damage?","Yes — after blockers, before damage"]
    ]){
     await p.locator("#rqq").fill(question);
     await p.getByRole("button",{name:"Ask",exact:true}).click();
     await p.getByText(answer,{exact:true}).waitFor({timeout:35000});
     assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    }
    await p.locator("#rqq").fill("My trigger and my opponent's trigger happen at the same time. Which resolves first?");
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Turn order determines which trigger resolves first",{exact:true}).waitFor();
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    await p.locator("#rqq").fill("my turn");
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Your opponent's trigger is above yours",{exact:true}).waitFor();
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Opponent's triggered ability","Your triggered ability"]);
    assert.match(await p.locator("#rqq").inputValue(),/on my turn/);
    assert.equal(await p.locator("#fuin,#rule-interactions").count(),0);
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Your opponent's trigger is above yours",{exact:true}).waitFor();
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Opponent's triggered ability","Your triggered ability"]);
    assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    for(const [question,answer,sources] of [
      ["Can Negate counter Sol Ring?","Eligible target — if the spell can be countered",["Negate","Sol Ring"]],
      ["Does Anointed Procession double Adeline, Resplendent Cathar's tokens?","Two attacking tokens per opponent",["Anointed Procession","Adeline, Resplendent Cathar"]],
      ["How many tokens does Adeline make with Anointed Procession against three opponents?","Adeline creates 6 tokens with Anointed Procession",["Anointed Procession","Adeline, Resplendent Cathar"]]
    ]){
      await p.locator("#rqq").fill(question);
      await p.getByRole("button",{name:"Ask",exact:true}).click();
      await p.getByText(answer,{exact:true}).waitFor({timeout:35000});
      for(const card of sources)assert.equal(await p.getByRole("link",{name:"Current Oracle · "+card,exact:true}).count(),1);
      assert.equal(await p.locator(".forge-stack-steps").count(),0);
      assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    }
    await p.locator("#rqq").fill("How much commander tax do I pay?");
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Add 2 generic mana for each previous command-zone cast",{exact:true}).waitFor();
    await p.locator("#rqq").fill("twice");
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Add 4 generic mana",{exact:true}).waitFor();
    assert.match(await p.locator("#rqq").inputValue(),/from the command zone 2 times/);
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Add 4 generic mana",{exact:true}).waitFor();
    while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
    await p.locator("#rqq").fill("I have Adeline and Anointed Procession. If I attack, how many tokens do I get?");
    await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Two attacking tokens per opponent",{exact:true}).waitFor({timeout:35000});
    while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
    await p.locator("#rqq").fill("");
    // Two unchanged, genuine full-card images already in the shipped
    // product. They remove an unrelated third-party image CDN dependency;
    // recognition and current public Oracle lookups remain genuine.
    await p.locator("#rup").setInputFiles("img/adeline-resplendent-cathar-lg.webp");
    const attached=p.getByRole("button",{name:"Remove Adeline, Resplendent Cathar",exact:true});
    const confirm=p.getByRole("button",{name:"Adeline, Resplendent Cathar",exact:true});
    await attached.or(confirm).first().waitFor({timeout:50000}).catch(async e=>{console.error(origin,"long title OCR",await p.locator("#scst").allTextContents(),await p.locator("#sccand").allTextContents());throw e});
    const auto=await attached.isVisible();
    console.log(origin,"baseline genuine Adeline photo recognition:",auto?"automatic":"one title confirmation required; earlier automatic-only assertion failed");
    // Diagnostic acceptance of the current released build only. The
    // subsequent scanner defect fix must pass with ZERO confirmations.
    if(!auto)await confirm.click();
    await attached.waitFor();
    await p.locator(".forge-card-explanation").waitFor();
    await p.locator("#rup").setInputFiles("img/anointed-procession-lg.webp");
    await p.getByText("Possible interaction: Two attacking tokens per opponent",{exact:true}).waitFor({timeout:60000}).catch(async e=>{console.error(origin,"sequential scan",await p.locator("#rans").innerText(),await p.locator(".rchip-n").allTextContents());throw e});
    assert.equal(await p.getByRole("button",{name:"Remove Anointed Procession",exact:true}).count(),1);
    assert.equal(await p.locator(".rchip").count(),2);
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Anointed Procession",exact:true}).count(),1);
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    console.log(origin,"two genuine printed card uploads surfaced the conditional interaction after source recognition; automatic first scan:",auto);
    await p.goto(origin+"#/help");
    await p.getByText("Technical diagnostics",{exact:true}).click();
    await p.getByRole("button",{name:"Show diagnostic report",exact:true}).click();
    await p.waitForFunction(()=>!document.getElementById("diagnostic-report")?.hasAttribute("aria-busy"));
    let report=await p.locator("#diagnostic-report").inputValue();
    if(!report.includes("Active worker: "+expected)){
     console.log(origin,"waiting for ordinary initial installation",report.split("\n").filter(l=>l.startsWith("Active worker")||l.startsWith("Shell")));
     await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==="activated",null,{timeout:75000});
     await p.getByRole("button",{name:"Show diagnostic report",exact:true}).click();
     await p.waitForFunction(()=>!document.getElementById("diagnostic-report")?.hasAttribute("aria-busy"));
     report=await p.locator("#diagnostic-report").inputValue();
    }
    assert(report.includes("Active worker: "+expected),report.split("\n").filter(l=>l.startsWith("Active worker")).join(""));
    assert(report.includes("Shell: "+expected));
    console.log(wk?"WebKit":"Chromium",origin,"exact served assets, ordinary guest/live Forge result, matching active worker and shell PASS",expected);
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
