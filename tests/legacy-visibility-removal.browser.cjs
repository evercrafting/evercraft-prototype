// Legacy prototype Visibility sheet removal (Jonathan, Dec 30 2026):
// the guest/local deck menu no longer opens Friends/Pod checkboxes, sample names,
// audience copy, share-link status text or the simulated access check.
// The genuine Share deck link stays, and Revoke link keeps the revocation that
// the removed "Make private" button used to perform.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const legacy=["Alex Rivera","Sam Chen","Riley Cole","Pod A","Pod B","Simulated access check","Simulated Access Check","View as","You can choose more than one audience","Discover is not in this menu yet","share link is active","Make private"];
const deck=(id,name,cmd)=>({id,kind:"personal",name,cmd:[cmd],cards:{[cmd]:1,"sol-ring":1,swamp:20},pr:{},status:"draft",runs:[],notes:[],visibility:"private",audiences:{friends:true,pods:["pod-a"],discover:false}});
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
  try{
    for(const width of (process.env.EC_WIDTHS||"320,390").split(",").map(Number)){
      const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
      try{
        await useLocalLibrary(context,"Legacy visibility QA",{decks:{gisa:deck("gisa","Gisa Zombies","ghoulcaller-gisa"),gandalf:deck("gandalf","Gandalf Council","gandalf-the-white")}});
        await context.route("**/*",route=>route.request().method()==="GET"&&new URL(route.request().url()).origin===new URL(host.base).origin?route.continue():route.abort());
        const page=await context.newPage();const errors=[];
        page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(15000);
        const read=()=>page.evaluate(()=>JSON.parse(localStorage.ec5));
        for(const route of ["#/decks","#/home"]){
          await page.goto(host.base+route);
          await page.locator("main").first().waitFor();
          await page.waitForTimeout(1200);
          const more=page.locator('[data-dmore="gisa"]:visible').first();
          if(route==="#/home"&&!(await more.count())){console.log(route,"no deck menu on this route");continue;}
          await more.waitFor();
          await more.tap();
          const options=page.locator(".deck-options-sheet");await options.waitFor();
          assert.equal(await options.locator('[data-a="vis"]').count(),0,route+": legacy Visibility row removed");
          const menuText=await options.innerText();
          for(const text of legacy)assert(!menuText.includes(text),route+": menu shows "+text);
          for(const label of ["Share deck","Rename deck","Export decklist","Delete deck"])assert(menuText.includes(label),route+": menu keeps "+label);
          await options.getByRole("button",{name:/^Share deck/}).click();
          const share=page.locator(".sheet").filter({has:page.getByRole("heading",{name:"Share deck",exact:true})});
          await share.waitFor();
          assert(!(await share.innerText()).includes("Friends or Pods"),"share copy drops pods");
          await share.getByRole("button",{name:"Create a read-only link"}).click();
          const link=await share.locator("#shareurl").inputValue();
          assert.match(new URL(link).hash,/^#\/s\/[a-z0-9]+$/i);
          const revoke=share.getByRole("button",{name:"Revoke link",exact:true});
          await revoke.waitFor();
          const box=await revoke.boundingBox();assert(box.height>=44&&box.width>=44,"revoke target "+JSON.stringify(box));
          await revoke.click();
          await share.getByRole("button",{name:"Create a read-only link"}).waitFor();
          const shares=Object.values((await read()).shares||{});
          assert(shares.length===1&&shares.every(s=>s.revoked),"link revoked in saved data");
          await page.keyboard.press("Escape");await share.waitFor({state:"detached"});
          const viewer=await context.newPage();
          await viewer.goto(link);await viewer.getByRole("heading",{name:"This link is no longer active"}).waitFor();
          await viewer.close();
          console.log((wk?"webkit":"chromium"),width,route,"ok");
        }
        const saved=(await read()).decks.gisa;
        assert.deepEqual(saved.audiences,{friends:true,pods:["pod-a"],discover:false},"saved audience data untouched");
        assert.equal(saved.visibility,"private");
        assert.deepEqual(errors,[]);
      }finally{await context.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
