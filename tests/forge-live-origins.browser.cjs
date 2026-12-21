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
     // Check the exact URL actually referenced by the published shell.
     // Bare CDN URL aliases may remain cached although the versioned app
     // asset is already current. Index and service worker stay unversioned.
     const pinned=["app.js","styles.css","rules-interactions.js"].includes(asset)
       ?fs.readFileSync("index.html","utf8").match(new RegExp('["]'+asset.replace(".","\\.")+'([?]v=[^"]+)["]'))?.[1]:"";
     assert(pinned!==undefined,"missing actual published asset pin: "+asset);
     const response=await fetch(origin+asset+pinned,{cache:"no-store"});
     if(response.status===200 && hash(Buffer.from(await response.arrayBuffer()))===hash(fs.readFileSync(asset))){matched=true;break}
     if(attempt===0||attempt===19)console.log("Asset pin readback retry",origin,asset+pinned,response.status);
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
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Counterspell targets Sol Ring",{exact:true}).waitFor({timeout:35000});
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Counterspell","Sol Ring"]);
    assert.match(await p.locator(".forge-auto-stack").innerText(),/legal target that can be countered/);
    assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    for(const [question,answer] of [
     ["Can Negate counter a creature spell?","No — that spell type is not an eligible target"],
     ["Can I block and sac it before damage?","Yes — after blockers, before damage"]
    ]){
     await p.locator("#rqq").fill(question);
     await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
     await p.getByText(answer,{exact:true}).waitFor({timeout:35000});
     assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    }
    await p.locator("#rqq").fill("My trigger and my opponent's trigger happen at the same time. Which resolves first?");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Turn order determines which trigger resolves first",{exact:true}).waitFor();
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    await p.locator("#rqq").fill("my turn");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Your opponent's trigger is above yours",{exact:true}).waitFor();
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Opponent's triggered ability","Your triggered ability"]);
    assert.match(await p.locator("#rqq").inputValue(),/on my turn/);
    assert.equal(await p.locator("#fuin,#rule-interactions").count(),0);
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Your opponent's trigger is above yours",{exact:true}).waitFor();
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Opponent's triggered ability","Your triggered ability"]);
    assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    for(const [question,answer,sources] of [
      ["Can Negate counter Sol Ring?","Eligible target — if the spell can be countered",["Negate","Sol Ring"]],
      ["Does Anointed Procession double Adeline, Resplendent Cathar's tokens?","Two attacking tokens per opponent",["Anointed Procession","Adeline, Resplendent Cathar"]],
      ["How many tokens does Adeline make with Anointed Procession against three opponents?","Adeline creates 6 tokens with Anointed Procession",["Anointed Procession","Adeline, Resplendent Cathar"]]
    ]){
      await p.locator("#rqq").fill(question);
      await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
      await p.getByText(answer,{exact:true}).waitFor({timeout:35000});
      for(const card of sources)assert.equal(await p.getByRole("link",{name:"Current Oracle · "+card,exact:true}).count(),1);
      assert.equal(await p.locator(".forge-stack-steps").count(),0);
      assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    }
    await p.locator("#rqq").fill("How much commander tax do I pay?");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Add 2 generic mana for each previous command-zone cast",{exact:true}).waitFor();
    await p.locator("#rqq").fill("twice");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Add 4 generic mana",{exact:true}).waitFor();
    assert.match(await p.locator("#rqq").inputValue(),/from the command zone 2 times/);
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Add 4 generic mana",{exact:true}).waitFor();
    while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
    await p.locator("#rqq").fill("I have Adeline and Anointed Procession. If I attack, how many tokens do I get?");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Two attacking tokens per opponent",{exact:true}).waitFor({timeout:35000});
    while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
    await p.locator("#rqq").fill("");
    // Two unchanged, genuine full-card images already in the shipped
    // product. They remove an unrelated third-party image CDN dependency;
    // recognition and current public Oracle lookups remain genuine.
    await p.locator("#rup").setInputFiles("img/adeline-resplendent-cathar-lg.webp");
    await p.getByRole("button",{name:"Remove Adeline, Resplendent Cathar",exact:true}).waitFor({timeout:50000}).catch(async e=>{console.error(origin,"real first scan",await p.locator("#scst").allTextContents(),await p.locator("#sccand").allTextContents(),await p.locator("#rans").innerText());throw e});
    assert.equal(await p.locator("#rqq").inputValue(),"");
    await p.locator(".forge-card-explanation").waitFor().catch(async e=>{console.error(origin,"real first scan overview",await p.locator("#rans").innerText(),await p.locator("#rqq").inputValue(),await p.locator(".rchip-n").allTextContents());throw e});
    await p.locator("#rup").setInputFiles("img/anointed-procession-lg.webp");
    await p.getByText("Possible interaction: Two attacking tokens per opponent",{exact:true}).waitFor({timeout:60000}).catch(async e=>{console.error(origin,"sequential scan",await p.locator("#rans").innerText(),await p.locator(".rchip-n").allTextContents());throw e});
    assert.equal(await p.getByRole("button",{name:"Remove Anointed Procession",exact:true}).count(),1);
    assert.equal(await p.locator(".rchip").count(),2);
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Anointed Procession",exact:true}).count(),1);
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    console.log(origin,"two genuine printed card uploads automatically surfaced a conditional interaction without manual selection");
    while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
    await p.locator("#rqq").fill("I cast Sol Ring. My opponent responds with Counterspell targeting Sol Ring. What happens?");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Counterspell targets Sol Ring",{exact:true}).waitFor({timeout:35000});
    await p.locator("#rqq").fill("What if I respond with Negate targeting Counterspell?");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Negate targets Counterspell",{exact:true}).waitFor({timeout:35000});
    assert.match(await p.locator("#rqq").inputValue(),/I cast Sol Ring.*Negate targeting Counterspell.*What happens next/);
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Negate","Counterspell","Sol Ring"]);
    assert.deepEqual(await p.locator(".forge-resolution-steps strong").allTextContents(),["Negate","Sol Ring"]);
    assert.match(await p.locator(".forge-resolution-steps").innerText(),/counters Counterspell; that spell will not resolve/);
    assert.match(await p.locator(".forge-resolution-steps").innerText(),/Its effects and any new triggers are not predicted/);
    for(const name of ["Counterspell","Sol Ring"])assert.equal(await p.getByRole("link",{name:"Current Oracle · "+name,exact:true}).count(),1);
    await p.locator("#rqq").fill("How many tokens does Adeline make with Mondrak, Glory Dominus against three opponents?");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.getByText("Adeline creates 6 tokens with Mondrak, Glory Dominus",{exact:true}).waitFor({timeout:35000});
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Mondrak, Glory Dominus",exact:true}).count(),1);
    console.log(origin,"real current Oracle conditional three-spell counter chain and Mondrak interaction PASS");
    // Real catalog regression: valid blank Oracle, intrinsic basic-land
    // mana, exact complete title shared with a multi-face card, and current
    // Oracle companion/reminder instructions from ordinary public requests.
    while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
    const ask=async(question,answer)=>{
      await p.locator("#rqq").fill(question);
      await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
      await p.getByText(answer,{exact:true}).waitFor({timeout:35000}).catch(async e=>{console.error(origin,question,await p.locator("#rans").innerText());throw e});
    };
    await ask("I cast Grizzly Bears and my opponent casts Essence Scatter targeting Grizzly Bears in response. What happens?","Essence Scatter targets Grizzly Bears");
    assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Essence Scatter","Grizzly Bears"]);
    await ask("What does Grizzly Bears do?","No rules text on this card");
    assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Grizzly Bears"]);
    await p.locator("#rqq").fill("What does Sol Ring do?");
    await new Promise(resolve=>setTimeout(resolve,1000)); await p.getByRole("button",{name:"Ask",exact:true}).click();
    await p.locator(".forge-card-explanation").waitFor();
    assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Sol Ring"]);
    for(const [question,answer,card] of [
      ["Does tapping Forest for mana use the stack?","This mana ability resolves immediately","Forest"],
      ["Can Stifle counter a triggered ability?","Yes — it can target that kind of ability","Stifle"],
      ["Does Wrath of God work on an indestructible creature?","It cannot destroy an indestructible creature","Wrath of God"],
      ["Does Swords to Plowshares work on an indestructible creature?","Exile bypasses indestructible; it does not destroy","Swords to Plowshares"]
    ]){
      await ask(question,answer);
      assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
      assert.equal(await p.getByRole("link",{name:"Current Oracle · "+card,exact:true}).count(),1);
    }
    console.log(origin,"real Oracle blank, Forest, Stifle, Wrath, Swords exact identity and unrelated named overview PASS");
    await ask("I have Adeline and Anointed Procession","Possible interaction: Two attacking tokens per opponent");
    assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Adeline, Resplendent Cathar","Anointed Procession"]);
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Anointed Procession",exact:true}).count(),1);
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    await ask("Sol Ring + Counterspell + Negate","Possible interactions");
    assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Sol Ring","Counterspell","Negate"]);
    assert.equal(await p.locator(".forge-direct-ruling .forge-card-explanation").count(),2);
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    await ask("Grizzly Bears and Forest","Your cards");
    assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Grizzly Bears","Forest"]);
    assert.match(await p.locator("#rans").innerText(),/No reviewed interaction result/);
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    console.log(origin,"complete typed list, unique short title, exact current Oracle pair isolation, unmodeled result and no inferred stack PASS");
    await ask("How many tokens does Adeline make with Anointed Procession and Mondrak against three opponents?","Adeline creates 12 attacking tokens");
    for(const name of ["Adeline, Resplendent Cathar","Anointed Procession","Mondrak, Glory Dominus"])
      assert.equal(await p.getByRole("link",{name:"Current Oracle · "+name,exact:true}).count(),1);
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
    assert.equal(await p.locator("#rqq").count(),1);
    assert.match(await p.locator("#rqq").getAttribute("placeholder"),/Type card names/);
    for(const [question,answer] of [
      ["Can I tap a summoning sick creature for mana?","Normally, no — its own tap-symbol ability is restricted"],
      ["Can I respond to a replacement effect?","Replacement effects do not use the stack"],
      ["Who chooses the order of replacement effects?","The affected player or object's controller chooses"],
      ["Does exiling a creature trigger death triggers?","No — exile is not dying"],
      ["Can I sac my creature in response to removal?","Yes — with a legal sacrifice outlet and priority"]
    ]){await ask(question,answer);assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1)}
    console.log(origin,"real combined exact Oracle replacement count and five common follow-up rules PASS");


    for(const [question,answer] of [
      ["Can I cast an instant on my opponent's turn?","You can cast an instant whenever you have priority"],
      ["Can I cast a sorcery in response?","Normally, only during your main phase with an empty stack"],
      ["Does lifelink use the stack?","Lifelink is not a triggered ability"],
      ["Can I activate a planeswalker's loyalty ability at instant speed?","Ordinarily, loyalty abilities are main-phase actions"],
      ["Can I respond to the legend rule?","No — the legend rule does not use the stack"],
      ["Does the draw for turn use the stack?","The regular draw-step draw does not use the stack"],
      ["If I blink my commander, can I move it to the command zone?","It depends on whether it is still exiled at the next check"],
      ["If my spell is countered, do I get my mana back?","No — paid costs are not refunded"]
    ]){
      await ask(question,answer);
      assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
      assert.equal(await p.locator(".forge-stack-steps").count(),0);
    }
    await p.locator("#rqq").fill("My next unsent question");
    await p.getByRole("link",{name:"Forge",exact:true}).first().click();
    await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
    assert.equal(await p.locator("#rqq").inputValue(),"My next unsent question");
    await p.locator("#rqq").fill("");
    await p.getByRole("link",{name:"Forge",exact:true}).first().click();
    await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
    assert.equal(await p.locator("#rqq").inputValue(),"");
    console.log(origin,"eight reviewed everyday answers and one-box draft retention PASS");
    // Separate, actual current Oracle cases. The result must explicitly
    // respect uncounterability and stop before predicting unknown effects.
    await ask("I cast Supreme Verdict. They respond with Counterspell targeting Supreme Verdict. What happens?","Counterspell targets Supreme Verdict");
    assert.match(await p.locator(".forge-auto-stack").innerText(),/Supreme Verdict cannot be countered while its verified Oracle restriction applies/);
    assert.equal(await p.getByRole("link",{name:"Current Oracle · Supreme Verdict",exact:true}).count(),1);
    await ask("I cast Grizzly Bears. They respond with Essence Scatter targeting Grizzly Bears. I respond with Negate targeting Essence Scatter. What happens?","Negate targets Essence Scatter");
    assert.deepEqual(await p.locator(".forge-resolution-steps strong").allTextContents(),["Negate","Grizzly Bears"]);
    console.log(origin,"same-box explicit response follow-up, uncounterable Supreme Verdict and verified blank Oracle chain PASS");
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
