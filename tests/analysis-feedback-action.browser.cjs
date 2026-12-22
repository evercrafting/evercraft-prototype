const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:664},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(context,"Local analysis feedback fixture");
   await context.addInitScript(()=>{
     const fetchHere=window.fetch.bind(window);
     window.fetch=(resource,options)=>{
       const url=new URL(resource?.url||resource,location.href);
       if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/named")
         return Promise.resolve(new Response(JSON.stringify({object:"error",details:"Not found in local fixture"}),{
           status:404,headers:{"Content-Type":"application/json"}}));
       return fetchHere(resource,options);
     };
   });
   await context.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   const p=await context.newPage(),writes=[],errors=[];
   p.bringToFront();
   p.on("request",req=>{if(!["GET","HEAD","OPTIONS"].includes(req.method()))writes.push({path:new URL(req.url()).pathname,body:req.postData()});});
   p.on("pageerror",e=>errors.push(e.message));
   p.setDefaultTimeout(15000);
   const deck=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf);
   await p.goto(host.base+"#/analysis/gandalf",{waitUntil:"domcontentloaded"});
   await p.getByRole("button",{name:"Analyze deck",exact:true}).tap();
   await p.getByText("Analysis ready",{exact:true}).first().waitFor({timeout:65000});
   const feedback=p.getByRole("button",{name:"Give analysis feedback",exact:true});
   await feedback.tap();
   const sheet=p.getByRole("dialog",{name:"How did the analysis do?"});
   await sheet.waitFor();
   const submit=sheet.getByRole("button",{name:"Open feedback form",exact:true});
   const assessed=await deck();
   assert(assessed.runs.some(x=>x.manual===true&&x.engine?.scoreEvidence?.parts?.length));
   const paint=await submit.evaluate(el=>{
     const css=getComputedStyle(el),b=el.getBoundingClientRect();
     return {cls:el.className,bg:css.backgroundColor,border:css.borderTopColor,text:css.color,height:b.height,
       inBounds:b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight+1};
   });
   console.log(wk?"WebKit":"Chromium",JSON.stringify(paint));
   assert.deepEqual(paint,{cls:"btn ec-action ec-action--primary",bg:"rgb(31, 31, 31)",border:"rgb(71, 71, 71)",
     text:"rgb(243, 239, 231)",height:44,inBounds:true});
   await submit.tap();
   await sheet.getByText("Choose a topic or write a note.",{exact:true}).waitFor();
   const notes=sheet.getByLabel("Your feedback");
   await notes.fill("Fixture notes about going wide.");
   await notes.blur();
   await sheet.getByText("Review what you’ll share",{exact:true}).tap();
   const report=await sheet.getByLabel("Report preview").inputValue();
   assert.match(report,/Fixture notes about going wide\./);
   assert.match(report,/Score: \d+(?:\.\d+)?.*Bracket|Assessed bracket:/s);
   assert.doesNotMatch(report,/Gandalf|galadriel|#\//i);
   await sheet.getByText("Review what you’ll share",{exact:true}).tap();
   await submit.tap();
   const review=p.getByRole("dialog",{name:"Help & Feedback"});
   await review.waitFor();
   assert.equal(await review.getByLabel("What should change?").inputValue(),report);
   assert.equal(await review.getByLabel("Category").inputValue(),"data");
   assert.match(p.url(),/#\/analysis\/gandalf$/);
   const close=review.getByRole("button",{name:"Close",exact:true});
   assert(await review.evaluate(e=>document.activeElement===e.querySelector("h2")&&
     getComputedStyle(e.querySelector("h2")).outlineStyle==="none"));
   assert(await close.evaluate(e=>{
     const s=getComputedStyle(e);
     return !e.matches(":focus-visible")&&s.backgroundColor==="rgba(0, 0, 0, 0)"&&
       s.borderTopColor==="rgba(0, 0, 0, 0)"&&e.getBoundingClientRect().height>=44;
   }));
   await close.tap();
   await review.waitFor({state:"detached"});
   assert.equal(await notes.inputValue(),"Fixture notes about going wide.");
   await sheet.getByRole("button",{name:"Close",exact:true}).tap();
   await sheet.waitFor({state:"detached"});
   assert.deepEqual(await deck(),assessed,"feedback must not mutate the deck or a saved analysis");
   assert(writes.every(({path,body})=>!path.includes("/feedback/submit")&&!body?.includes("Fixture notes about going wide.")),
     "opening and closing the feedback form does not send the draft");
   assert.deepEqual(errors,[]);
   console.log(wk?"WebKit":"Chromium","local score feedback preview, in-app review, and no submission PASS");
  }finally{await context.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
