const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
    for(const signedIn of [false,true]){
      const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
      try{
        await useLocalLibrary(context,"Scroll restoration fixture");
        await context.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
        const page=await context.newPage();page.setDefaultTimeout(25000);
        const errors=[];page.on("pageerror",e=>errors.push(e.message));
        const pane=page.locator("#app > main.screen");
        const top=()=>pane.evaluate(e=>e.scrollTop);
        const scroll=async(value)=>{
          const result=await pane.evaluate((e,v)=>{e.scrollTop=v;return e.scrollTop;},value);
          assert(result>40,"fixture must provide enough real scrollable content");
          return result;
        };
        const wait=async(hash,selector)=>{
          await page.waitForFunction(({hash,selector})=>location.hash===hash&&!!document.querySelector(selector),{hash,selector});
        };
        const dock=async(key,selector)=>{
          await page.locator('#capnav.tabs a[href="#/'+key+'"]').tap();
          await wait("#/"+key,selector);
        };
        const expectTop=async(value)=>{
          await page.waitForFunction(v=>Math.abs(document.querySelector("#app > main.screen").scrollTop-v)<2,value);
          assert(Math.abs(await top()-value)<2);
        };
        await page.goto(host.base+"#/home");await page.locator("#home-title").waitFor();
        if(signedIn){
          // Existing account renderer port, isolated synthetic library only;
          // no credentials, external requests, or production writes.
          await page.evaluate(()=>{
            const fixture={decks:{},pins:[],cardDB:{},prefs:{target:4,noInfinite:true,budget:null},
              profile:{name:"Private fixture"},feed:{alerts:{},tests:{}},shares:{},social:{}};
            for(let i=0;i<8;i++){
              const id="scroll-qa-"+i;
              fixture.decks[id]={id,kind:"personal",name:"Scroll QA deck "+i,cmd:["ghoulcaller-gisa"],
                cards:{"ghoulcaller-gisa":1,swamp:20},pr:{},status:"draft",runs:[],notes:[],tests:[],newAt:{},
                visibility:"private",opened:i+1,created:i+1,edited:i+1};
            }
            const view=window.EvercraftAccountSyncPorts.createView(()=>true,{
              readDeviceState:()=>null,refresh:async()=>true
            });
            view.seal();
            window.scrollFixturePublish=()=>view.publish(structuredClone(fixture),[]);
            if(!window.scrollFixturePublish())throw Error("Synthetic publication failed");
          });
          await page.locator("#home-title").waitFor();
        }
        const historyLength=await page.evaluate(()=>history.length);
        const home=await scroll(240);
        await dock("decks",".decks-screen");
        if(signedIn){
          await page.locator("#dq").fill("Scroll QA");
          assert.equal(await page.locator("#dq").inputValue(),"Scroll QA");
        }
        const library=await scroll(130);
        if(signedIn){
          await page.evaluate(()=>window.scrollFixturePublish());
          await expectTop(library);
        }
        await dock("home",".home-page");await expectTop(home);
        await dock("decks",".decks-screen");await expectTop(library);
        if(signedIn)assert.equal(await page.locator("#dq").inputValue(),"Scroll QA");
        await dock("decks",".decks-screen");await expectTop(0);
        const newer=await scroll(190);
        await dock("home",".home-page");await expectTop(home);
        await dock("decks",".decks-screen");await expectTop(newer);
        assert.equal(await page.evaluate(()=>history.length),historyLength,"dock switching must not grow browser history");
        // Selecting a destination from Explore must keep a native Back edge
        // while restoring that destination's independently remembered view.
        const explore=async(hash,selector,expected=hash)=>{
          await page.locator('#capnav button[data-a="explore"]').tap();
          await page.locator("#explore-layer").waitFor();
          await page.locator('#explore-layer a[href="'+hash+'"]').tap();
          await wait(expected,selector);
        };
        await explore("#/new",".magic-screen");
        const releases=await scroll(170);
        await dock("home",".home-page");await expectTop(home);
        await explore("#/new",".magic-screen");await expectTop(releases);
        await page.goBack();await wait("#/home",".home-page");await expectTop(home);
        assert.deepEqual(errors,[]);
        console.log((wk?"WebKit":"Chromium")+" "+(signedIn?"mounted account":"guest")+": independent tabs, active re-tap, Explore revisit and Back PASS");
      }finally{await context.close();}
    }
  }finally{await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
