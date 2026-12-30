const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const sol=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
// Synthetic counterspell response; identity is unique within this disposable fixture.
const counter={...sol,id:"84bb21e3-261f-4d28-9941-ab0d21f9e407",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e408",name:"Counterspell",type_line:"Instant",oracle_text:"Counter target spell.",mana_cost:"{U}{U}",collector_number:"99999"};
const negate={...counter,id:"84bb21e3-261f-4d28-9941-ab0d21f9e409",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e410",name:"Negate",oracle_text:"Counter target noncreature spell.",collector_number:"99998"};
const gandalf={...counter,id:"84bb21e3-261f-4d28-9941-ab0d21f9e411",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e412",name:"Gandalf the White",type_line:"Legendary Creature — Avatar Wizard",oracle_text:"Flash\nIf a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.",collector_number:"99997"};
const adeline={...counter,id:"84bb21e3-261f-4d28-9941-ab0d21f9e413",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e414",name:"Adeline, Resplendent Cathar",type_line:"Legendary Creature — Human Knight",oracle_text:"Vigilance\nWhenever you attack, for each opponent, create a 1/1 white Human creature token that’s tapped and attacking that player or a planeswalker they control.",collector_number:"99996"};
const procession={...counter,id:"84bb21e3-261f-4d28-9941-ab0d21f9e415",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e416",name:"Anointed Procession",type_line:"Enchantment",oracle_text:"If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.",collector_number:"99995"};
const verdict={...counter,id:"84bb21e3-261f-4d28-9941-ab0d21f9e417",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e418",name:"Supreme Verdict",type_line:"Sorcery",oracle_text:"This spell can’t be countered.\nDestroy all creatures.",collector_number:"99994"};
const mondrak={...counter,id:"84bb21e3-261f-4d28-9941-ab0d21f9e419",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e420",name:"Mondrak, Glory Dominus",type_line:"Legendary Creature — Phyrexian Horror",oracle_text:"If one or more tokens would be created under your control, twice that many of those tokens are created instead.",collector_number:"99993"};
const fixture=(id,name,type_line,oracle_text)=>({...counter,id:"84bb21e3-261f-4d28-9941-ab0d21f9e"+id,oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e"+(Number(id)+100),name,type_line,oracle_text,collector_number:id});
const bears=fixture("421","Grizzly Bears","Creature — Bear","");
const scatter=fixture("422","Essence Scatter","Instant","Counter target creature spell.");
const forest=fixture("423","Forest","Basic Land — Forest","({T}: Add {G}.)");
const stifle=fixture("424","Stifle","Instant","Counter target activated or triggered ability. (Mana abilities can't be targeted.)");
const wrath=fixture("425","Wrath of God","Sorcery","Destroy all creatures. They can’t be regenerated.");
const swords=fixture("426","Swords to Plowshares","Instant","Exile target creature. Its controller gains life equal to its power.");
const cards=[sol,counter,negate,gandalf,adeline,procession,verdict,mondrak,bears,scatter,forest,stifle,wrath,swords];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
 for(const width of [320,390]){
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:760},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const stack={items:[{id:"old-saved-record",n:"Saved legacy stack",kind:"spell",ctrl:"You",txt:"Existing record"}],log:[],ap:"You",players:["You","Opponent 1","Opponent 2","Opponent 3"],pend:null};
   await useLocalLibrary(ctx,"Forge interaction fixture",{stack});
   await ctx.addInitScript(()=>{
    window.scanReads=[];
    window.Tesseract={createWorker:async()=>({
     setParameters:async()=>{},recognize:async()=>({data:window.scanReads.shift()||{text:"",confidence:0}}),terminate:async()=>{}
    })};
    const camera={enumerateDevices:async()=>[{kind:"videoinput",deviceId:"wide",label:"Back Camera"}]};
    camera.getUserMedia=async()=>{
     const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=720;
     const c=canvas.getContext("2d");let frame=0;const draw=()=>{c.fillStyle="#343434";c.fillRect(0,0,1280,720);c.fillStyle="#fff";c.fillText(String(++frame),40,40)};
     draw();const stream=canvas.captureStream(15),track=stream.getVideoTracks()[0];
     track.getSettings=()=>({deviceId:"wide"});window.testTrack=track;
     const timer=setInterval(()=>{if(track.readyState==="ended")clearInterval(timer);else draw()},50);
     return stream;
    };
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:camera});
   });
   let failOracle=false,namedReads=0,idReads=0,rulingReads=0;
   await ctx.route(u=>u.origin!==new URL(host.base).origin,route=>{
    const u=new URL(route.request().url());
    if(u.hostname!=="api.scryfall.com")return route.abort();
    if(u.pathname==="/cards/named"){
      namedReads++;if(failOracle)return route.abort();
      const card=cards.find(c=>u.searchParams.get("exact")?.toLowerCase()===c.name.toLowerCase());
      return card?route.fulfill({json:card}):route.abort();
    }
    if(u.pathname.endsWith("/rulings")){rulingReads++;return route.fulfill({json:{data:[]}})}
    const card=cards.find(c=>u.pathname==="/cards/"+c.id||u.pathname==="/cards/"+c.set+"/"+c.collector_number);
    if(card&&!failOracle){idReads++;return route.fulfill({json:card})}
    if(u.pathname==="/cards/search")return route.fulfill({json:{data:cards.filter(c=>u.searchParams.get("q")?.startsWith(c.name+" "))}});
    return route.abort();
   });
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
   await p.goto(host.base+"#/utilities");
   assert.equal(await p.getByRole("navigation",{name:"Tools utilities"}).getByRole("link").count(),2);
   await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   await p.getByRole("heading",{name:"Rules & Interactions",exact:true}).waitFor();
   await p.getByRole("button",{name:"Scan Cards",exact:true}).waitFor();
   assert(await p.locator("#raskb").evaluate(el=>el.getBoundingClientRect().top>=document.getElementById("rqq").getBoundingClientRect().bottom));
   assert.equal(await p.locator("#rqq").count(),1);assert.equal(await p.locator("#rq").count(),0);assert.equal(await p.locator("#rup").count(),1);
   const original=await p.evaluate(()=>JSON.parse(localStorage.ec5).stack);
   const ask=async q=>{await p.locator("#rqq").fill(q);await p.locator("#raskb").click()};
   const q="I cast Sol Ring and my opponent casts Counterspell in response. What resolves first?";
   await ask(q);
   await p.getByText("Counterspell is on top",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Counterspell","Sol Ring"]);
   assert.match(await p.locator(".forge-auto-stack").innerText(),/only if it remains on the stack/);
   await p.getByText("Official rules",{exact:true}).click();
   assert.equal(await p.locator(".forge-auto-stack summary").filter({hasText:"CR 405.5"}).count(),1);
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).stack),original);
   assert.equal(namedReads,2);assert.equal(idReads,0);assert.equal(rulingReads,0);
   await ask("What if I respond with Negate targeting Counterspell?");
   await p.getByText("Negate targets Counterspell",{exact:true}).waitFor();
   assert.match(await p.locator("#rqq").inputValue(),/I cast Sol Ring.*Negate targeting Counterspell.*What happens next/);
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Negate","Counterspell","Sol Ring"]);
   assert.match(await p.locator(".forge-auto-stack").innerText(),/legal target that can be countered/);
   assert.match(await p.locator(".forge-auto-stack").innerText(),/Current Oracle — Negate/);
   assert.deepEqual(await p.locator(".forge-resolution-steps strong").allTextContents(),["Negate","Sol Ring"]);
   assert.match(await p.locator(".forge-resolution-steps").innerText(),/counters Counterspell; that spell will not resolve/);
   assert.match(await p.locator(".forge-resolution-steps").innerText(),/Its effects and any new triggers are not predicted/);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Counterspell",exact:true}).count(),1);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Sol Ring",exact:true}).count(),1);
   assert.equal(namedReads,3);assert.equal(idReads,2);assert.equal(rulingReads,0);
   await ask("Who gets priority after a spell resolves?");
   await p.getByText("The active player gets priority",{exact:true}).waitFor();
   assert.equal(namedReads,3);assert.equal(idReads,2);assert.equal(rulingReads,0);
   assert.equal(await p.locator(".forge-auto-stack").count(),0);
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).stack),original);
   await p.locator("#rqq").fill("CR 405.5");
   assert.equal(await p.locator(".forge-auto-stack").count(),0);
   await p.locator("#raskb").click();
   await p.getByText("Official rule 405.5",{exact:true}).waitFor();
   // The owner's old manual route must resolve to the same easy mode,
   // never render the old forms, and never overwrite the stored stack.
   await p.evaluate(()=>{location.hash="#/tools/stack"});
   await p.waitForURL("**/#/tools/ask");
   await p.locator(".tool-workspace-ask").waitFor();
   assert.equal(await p.locator(".tool-workspace-stack,#rule-interactions,#stkap,[data-a='guide-toggle']").count(),0);
   assert.equal(await p.locator("#rqq").count(),1);
   assert.equal(await p.getByRole("link",{name:"Record the stack manually"}).count(),0);
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).stack),original);
   failOracle=true;await ask(q);
   await p.getByText(/Current (?:Oracle text|card information) was unavailable for/).waitFor();
   assert.equal(await p.locator(".forge-auto-stack").count(),0);
   assert.equal(await p.locator("#rqq").inputValue(),q);
   failOracle=false;
   await p.getByRole("button",{name:"Try again",exact:true}).click();
   await p.getByText("Counterspell is on top",{exact:true}).waitFor();
   // Clear the disposable typed context, then scan independently. No name
   // selection or printing selection for a verified exact rules-card scan.
   while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
   await p.locator("#rqq").fill("");
   await p.evaluate(()=>{window.scanReads=[{text:"Sol Ring",confidence:71}]});
   await p.getByRole("button",{name:"Scan Cards",exact:true}).click();
   await p.getByRole("dialog").getByRole("button",{name:"Sol Ring",exact:true}).waitFor();
   assert.equal(await p.locator(".rchip").count(),0);
   await p.evaluate(()=>{window.scanReads=[{text:"Sol Ring",confidence:98}]});
   await p.getByText(/Sol Ring attached to the question/).waitFor();
   assert.equal(await p.getByRole("dialog").getByRole("button",{name:"Sol Ring",exact:true}).count(),0);
   await p.evaluate(()=>{window.scanReads=[{text:"Counterspell",confidence:98}]});
   await p.getByText(/Counterspell attached to the question/).waitFor();
   await p.getByRole("button",{name:"Done",exact:true}).click();
   await p.getByText("Possible interaction: Eligible target — if the spell can be countered",{exact:true}).waitFor();
   assert.equal(await p.locator(".rchip").count(),2);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Sol Ring",exact:true}).count(),1);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Counterspell",exact:true}).count(),1);
   await ask("I cast the first card and my opponent responds with the second card targeting the first card. What happens?");
   await p.getByText("Counterspell targets Sol Ring",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Counterspell","Sol Ring"]);
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).stack),original);
   await ask("Can the second card counter the first card?");
   await p.getByText("Eligible target — if the spell can be countered",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Counterspell",exact:true}).count(),1);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Sol Ring",exact:true}).count(),1);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   // A high-confidence isolated card photo automatically joins context.
   await p.locator("#rqq").fill("");
   await p.evaluate(()=>{window.scanReads=[{text:"Negate",confidence:98}]});
   await p.locator("#rup").setInputFiles("img/sol-ring.webp");
   await p.getByText("Possible interactions",{exact:true}).waitFor();
   assert.equal(await p.locator(".rchip").count(),3);
   assert.equal(await p.locator(".forge-direct-ruling .forge-card-explanation").count(),2);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   // An uncertain photo requires only one name confirmation, never a printing picker.
   await p.getByRole("button",{name:"Remove Negate",exact:true}).click();
   await p.locator("#rqq").fill("");
   await p.evaluate(()=>{window.scanReads=[{text:"Negate",confidence:88}]});
   await p.locator("#rup").setInputFiles("img/sol-ring.webp");
   await p.getByRole("button",{name:"Negate",exact:true}).click();
   await p.getByText("Possible interactions",{exact:true}).waitFor();
   assert.equal(await p.locator(".rchip").count(),3);
   assert.equal(await p.locator(".scan-print-grid").count(),0);
   assert.equal(await p.getByText("Choose the artwork on your card").count(),0);
   assert.equal(await p.locator("#rqq").count(),1);
   assert.equal(await p.locator("#fuin").count(),0);
   // Reviewed direct card questions resolve a typed one-word card name,
   // or an explicit ordinal in the scanned context, without a rulings call.
   const beforeRulings=rulingReads;
   await ask("Can the second card counter a triggered ability?");
   await p.getByText("No — this card counters spells, not abilities",{exact:true}).waitFor();
   assert.equal(rulingReads,beforeRulings);
   while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
   await ask("Can Negate counter a creature spell?");
   await p.getByText("No — that spell type is not an eligible target",{exact:true}).waitFor();
   assert.equal(await p.locator(".rchip-n").allTextContents().then(names=>names.join(",")),"Negate");
   assert.equal(rulingReads,beforeRulings);
   await ask("Can I block and sac it before damage?");
   await p.getByText("Yes — after blockers, before damage",{exact:true}).waitFor();
   assert.equal(rulingReads,beforeRulings);
   await ask("Can I target my own creature with hexproof?");
   await p.getByText("Yes — your own spells can target it",{exact:true}).waitFor();
   assert.equal(rulingReads,beforeRulings);
   // Explicit natural-language APNAP and one missing fact in the same box.
   await ask("My trigger and my opponent's trigger happen at the same time on my turn. Which resolves first?");
   await p.getByText("Your opponent's trigger is above yours",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Opponent's triggered ability","Your triggered ability"]);
   await ask("My trigger and my opponent's trigger happen at the same time. Which resolves first?");
   await p.getByText("Turn order determines which trigger resolves first",{exact:true}).waitFor();
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   await ask("Opponent’s turn");
   await p.getByText("Your trigger is above your opponent's",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Your triggered ability","Opponent's triggered ability"]);
   assert.match(await p.locator("#rqq").inputValue(),/on my opponent's turn/);
   await p.locator("#raskb").click();
   await p.getByText("Your trigger is above your opponent's",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Your triggered ability","Opponent's triggered ability"]);
   await ask("My trigger and my opponent's trigger happen at the same time. Which resolves first?");
   await p.getByText("Turn order determines which trigger resolves first",{exact:true}).waitFor();
   await ask("Can I block and sac it before damage?");
   await p.getByText("Yes — after blockers, before damage",{exact:true}).waitFor();
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   assert.equal(await p.locator("textarea#rqq").count(),1);
   assert.equal(await p.locator("#fuin").count(),0);
   await ask("Does Gandalf the White double my triggers when an artifact enters?");
   await p.getByText("Gandalf adds one qualifying trigger",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Gandalf the White",exact:true}).count(),1);
   await ask("Do tokens from Adeline, Resplendent Cathar trigger attack triggers?");
   await p.getByText("No — those tokens entered attacking",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
   await ask("Does Anointed Procession double Adeline, Resplendent Cathar's tokens?");
   await p.getByText("Two attacking tokens per opponent",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Anointed Procession",exact:true}).count(),1);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
   await ask("How many tokens does Adeline make with Anointed Procession against three opponents?");
   await p.getByText("Adeline creates 6 tokens with Anointed Procession",{exact:true}).waitFor();
   await ask("Can Negate counter Supreme Verdict?");
   await p.getByText("No — it cannot be countered",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Supreme Verdict",exact:true}).count(),1);
   await ask("Does ward stop board wipes?");
   await p.getByText("Ward does not stop a nontargeting board wipe",{exact:true}).waitFor();
   await ask("How much commander tax do I pay?");
   await p.getByText("Add 2 generic mana for each previous command-zone cast",{exact:true}).waitFor();
   await ask("twice");
   await p.getByText("Add 4 generic mana",{exact:true}).waitFor();
   assert.match(await p.locator("#rqq").inputValue(),/from the command zone 2 times/);
   await p.locator("#raskb").click();
   await p.getByText("Add 4 generic mana",{exact:true}).waitFor();
   await ask("Can I tap a summoning sick creature for convoke?");
   await p.getByText("Yes — summoning-sick creatures can convoke",{exact:true}).waitFor();
   // No already attached source: a complete unique legendary prefix in a
   // reviewed two-card question resolves the exact current identity.
   while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
   await ask("I have Adeline and Anointed Procession. If I attack, how many tokens do I get?");
   await p.getByText("Two attacking tokens per opponent",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Anointed Procession",exact:true}).count(),1);
   await ask("How many tokens does Adeline make with Mondrak, Glory Dominus against three opponents?");
   await p.getByText("Adeline creates 6 tokens with Mondrak, Glory Dominus",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Mondrak, Glory Dominus",exact:true}).count(),1);
   assert.equal(rulingReads,beforeRulings);
   // Independent QA regression receipts: exact blank current Oracle is
   // valid, land intrinsic mana is not casting a spell, and full reviewed
   // companion/reminder text must not cause a false abstention.
   while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
   await ask("I cast Grizzly Bears and my opponent casts Essence Scatter targeting Grizzly Bears in response. What happens?");
   await p.getByText("Essence Scatter targets Grizzly Bears",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Essence Scatter","Grizzly Bears"]);
   await ask("What does Grizzly Bears do?");
   await p.getByText("No rules text on this card",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Grizzly Bears"]);
   await ask("What does Sol Ring do?");
   await p.getByText("Sol Ring",{exact:true}).last().waitFor();
   await p.locator(".forge-card-explanation").waitFor();
   assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Sol Ring"]);
   await ask("Does tapping Forest for mana use the stack?");
   await p.getByText("This mana ability resolves immediately",{exact:true}).waitFor();
   assert.match(await p.locator(".forge-direct-ruling").innerText(),/special action, not casting a spell/);
   await ask("Can Stifle counter a triggered ability?");
   await p.getByText("Yes — it can target that kind of ability",{exact:true}).waitFor();
   await ask("Does Wrath of God work on an indestructible creature?");
   await p.getByText("It cannot destroy an indestructible creature",{exact:true}).waitFor();
   await ask("Does Swords to Plowshares work on an indestructible creature?");
   await p.getByText("Exile bypasses indestructible; it does not destroy",{exact:true}).waitFor().catch(async e=>{console.error("SWORDS",await p.locator("#rans").innerText(),await p.locator(".rchip-n").allTextContents(),{namedReads,idReads,rulingReads});throw e});
   // Explicitly scanned card context survives an unrelated named overview.
   while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
   await p.locator("#rqq").fill("");
   await p.evaluate(()=>{window.scanReads=[{text:"Sol Ring",confidence:98}]});
   await p.locator("#rup").setInputFiles("img/sol-ring.webp");
   await p.getByRole("button",{name:"Remove Sol Ring",exact:true}).waitFor();
   await p.locator(".forge-card-explanation").waitFor();
   await ask("What does Negate do?");
   await p.locator(".forge-card-explanation").waitFor();
   assert.equal(await p.locator(".forge-card-explanation").count(),1);
   assert.match(await p.locator(".forge-card-explanation").innerText(),/Counter target noncreature spell/);
   assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Sol Ring","Negate"]);
   await ask("I cast Supreme Verdict. My opponent responds with Counterspell targeting Supreme Verdict. What happens?");
   await p.getByText("Counterspell targets Supreme Verdict",{exact:true}).waitFor();
   assert.match(await p.locator(".forge-auto-stack").innerText(),/Supreme Verdict cannot be countered while its verified Oracle restriction applies/);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Supreme Verdict",exact:true}).count(),1);
   await ask("I cast Grizzly Bears. They respond with Essence Scatter targeting Grizzly Bears. I respond with Negate targeting Essence Scatter. What happens?");
   await p.getByText("Negate targets Essence Scatter",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-resolution-steps strong").allTextContents(),["Negate","Grizzly Bears"]);
   // A complete typed list should analyze just those cards, even when
   // previous auto-attached context held several possible interactions.
   await ask("I have Adeline and Anointed Procession");
   await p.getByText("Possible interaction: Two attacking tokens per opponent",{exact:true}).waitFor();
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Anointed Procession",exact:true}).count(),1);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Sol Ring","Adeline, Resplendent Cathar","Anointed Procession"]);
   await ask("Sol Ring + Counterspell + Negate");
   await p.getByText("Possible interactions",{exact:true}).waitFor();
   assert.equal(await p.locator(".forge-direct-ruling .forge-card-explanation").count(),2);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   await ask("Grizzly Bears and Forest");
   await p.getByText("Your cards",{exact:true}).waitFor();
   assert.match(await p.locator("#rans").innerText(),/No reviewed interaction result/);
   assert.equal(await p.locator(".forge-card-explanation").count(),2);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Sol Ring","Grizzly Bears","Forest"]);
   await ask("Sol Ring and Counterspell and Unknown Solar Thing");
   await p.getByText("Interaction not resolved",{exact:true}).waitFor();
   assert.equal(await p.locator(".forge-direct-ruling").count(),0);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   while(await p.getByRole("button",{name:/^Remove /}).count())await p.getByRole("button",{name:/^Remove /}).first().click();
   await ask("How many tokens does Adeline make with Anointed Procession and Mondrak against three opponents?");
   await p.getByText("Adeline creates 12 attacking tokens",{exact:true}).waitFor();
   for(const card of ["Adeline, Resplendent Cathar","Anointed Procession","Mondrak, Glory Dominus"])
     assert.equal(await p.getByRole("link",{name:"Current Oracle · "+card,exact:true}).count(),1);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   assert.equal(await p.locator("#rqq").count(),1);
   const genericBefore={namedReads,idReads,rulingReads};
   for(const [q,title] of [
    ["Can I tap a summoning sick creature for mana?","Normally, no — its own tap-symbol ability is restricted"],
    ["Can I respond to a replacement effect?","Replacement effects do not use the stack"],
    ["Who chooses the order of replacement effects?","The affected player or object's controller chooses"],
    ["Does exiling a creature trigger death triggers?","No — exile is not dying"],
    ["Can I sac my creature in response to removal?","Yes — with a legal sacrifice outlet and priority"],
    ["Can I cast an instant on my opponent's turn?","You can cast an instant whenever you have priority"],
    ["Can I cast a sorcery in response?","Normally, only during your main phase with an empty stack"],
    ["Does lifelink use the stack?","Lifelink is not a triggered ability"],
    ["Can I activate a planeswalker's loyalty ability at instant speed?","Ordinarily, loyalty abilities are main-phase actions"],
    ["Can I respond to the legend rule?","No — the legend rule does not use the stack"],
    ["Does the draw for turn use the stack?","The regular draw-step draw does not use the stack"],
    ["If I blink my commander, can I move it to the command zone?","It depends on whether it is still exiled at the next check"],
    ["If my spell is countered, do I get my mana back?","No — paid costs are not refunded"]
   ]){
    await ask(q);await p.getByText(title,{exact:true}).waitFor();
    assert.equal(await p.getByRole("link",{name:"Wizards Comprehensive Rules"}).count(),1);
    assert.equal(await p.locator(".forge-stack-steps").count(),0);
   }
   assert.deepEqual({namedReads,idReads,rulingReads},genericBefore);
   // A shell rerender/navigation must preserve the actual current one-box
   // draft (including an intentionally cleared previous question).
   await p.locator("#rqq").fill("My next unsent question");
   await p.getByRole("link",{name:"Tools",exact:true}).first().click();
   await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   assert.equal(await p.locator("#rqq").inputValue(),"My next unsent question");
   await p.locator("#rqq").fill("");
   await p.getByRole("link",{name:"Tools",exact:true}).first().click();
   await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   assert.equal(await p.locator("#rqq").inputValue(),"");
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).stack),original);
   assert.equal(await p.locator("main").evaluate(el=>el.scrollWidth-el.clientWidth),0);
   assert.deepEqual(errors,[]);
   console.log(wk?"WebKit":"Chromium",width,"easy-mode-only route, automatic camera and photo context, natural response chain, exact Oracle counter condition, direct rules, retained saved stack and question PASS");
  }finally{await ctx.close()}
 }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
