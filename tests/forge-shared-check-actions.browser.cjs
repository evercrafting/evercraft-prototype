const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const cases=[
 ["Will it pass the target check?","Check targets","target","CR 608.2b",[
  ["target-kind","selectOption","instant-sorcery-ability"],["target-total","fill","1"],["target-legal","fill","0"]]],
 ["Does an intervening “if” stop the trigger?","Check intervening if","if","CR 603.4",[
  ["if-event","selectOption","true"],["if-resolution","selectOption","false"]]],
 ["Does my activated ability use the stack?","Check activated ability","mana","CR 605.1a",[
  ["mana-add","selectOption","yes"],["mana-target","selectOption","no"],["mana-loyalty","selectOption","no"],["mana-library","selectOption","no"]]],
];

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,height,installed] of [[320,568,true],[412,840,false],[667,360,true],[1440,900,false]]){
   const ctx=await browser.newContext({...(width>1000?{}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
   try{
    await useLocalLibrary(ctx,"Forge shared checks fixture",{stack:{
     items:[{id:"local-fixture-spell",n:"Fixture spell",kind:"spell",txt:"A fixture spell",ctrl:"You",abilities:[],targets:[]}],
     log:[],ap:"You",players:["You","Opponent 1","Opponent 2","Opponent 3"],pend:null,
    }});
    if(installed)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
    await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    const page=await ctx.newPage();page.setDefaultTimeout(15000);
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(host.base+"#/utilities");
    for(const [label,ask] of [["Rules & Interactions",true],["Record the stack manually",false]]){
     if(!ask)await page.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
     await page.getByRole("link",{name:label,exact:true}).click();
     const rules=page.locator("#rule-interactions");
     await rules.waitFor();
     if(ask)await rules.getByText("Check a game situation",{exact:true}).click();
     const stack=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).stack??null);
     const original=await stack();
     assert.equal(original.items.length,1,"preserve a nonempty stack");
     for(const [prompt,action,id,citation,fields] of cases){
      await rules.getByText(prompt,{exact:true}).click();
      const ec=rules.getByRole("button",{name:action,exact:true});
      await ec.scrollIntoViewIfNeeded();
      const paint=await ec.evaluate(el=>{
       const s=getComputedStyle(el),r=el.getBoundingClientRect();
       return {className:el.className,bg:s.backgroundColor,color:s.color,border:s.borderTopColor,br:s.borderRadius,height:r.height,width:r.width,
        hit:el.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2))};
      });
      console.log(wk?"WebKit":"Chromium",width,ask?"Rules":"Stack",id,JSON.stringify(paint));
      assert.equal(paint.className,"btn ec-action ec-action--primary");
      assert.equal(paint.bg,"rgb(31, 31, 31)");
      assert.equal(paint.color,"rgb(243, 239, 231)");
      assert.equal(paint.border,"rgb(71, 71, 71)");
      assert(paint.width>=44&&paint.height>=44&&paint.hit);
      for(const [field,method,value] of fields)await page.locator("#ri-"+field)[method](value);
      await ec.click();
      const output=page.locator("#ri-"+id+"-answer");
      await output.getByText(citation,{exact:true}).waitFor();
      assert.match(await output.getByRole("link",{name:"Wizards Comprehensive Rules"}).getAttribute("href"),/^https:\/\/(?:magic\.wizards\.com|media\.wizards\.com)\//);
      if(id==="if"){
       await page.locator("#ri-if-resolution").selectOption("true");
       assert.equal(await output.innerText(),"","changed input invalidates the stale cited output");
      }
      await rules.getByText(prompt,{exact:true}).click();
     }
     assert.deepEqual(await stack(),original,"rules checks must not mutate the recorded stack");
     if(!ask)await page.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
     await page.getByRole("link",{name:"Tools",exact:true}).click();
    }
    assert.deepEqual(errors,[]);
    console.log(wk?"WebKit":"Chromium",width,height,"shared checks, official citations and unmodified stack PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
