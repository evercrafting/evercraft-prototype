// Both normal startup and ?test startup must finish without page errors or undefined references.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engines=process.env.EVERCRAFT_QA_ENGINE?[process.env.EVERCRAFT_QA_ENGINE]:["webkit","chromium"];

(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const failures=[];
  try{
    for(const engine of engines){
      assert(["webkit","chromium"].includes(engine),"unknown engine "+engine);
      const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
      try{
        const modes=["normal","test"],routes=["#/decks","#/home","#/list/gisa"];
        const resultsByMode={normal:[],test:[]};
        async function runStartup(mode,selectedRoute){
          const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],reducedMotion:"reduce",serviceWorkers:"block"});
          const errors=[];
          try{
            await useLocalLibrary(context,"Startup QA");
            await context.addInitScript(()=>{
              window.__startupErrors=[];
              window.addEventListener("error",event=>window.__startupErrors.push(String(event.error?.stack||event.message||"error")));
              window.addEventListener("unhandledrejection",event=>window.__startupErrors.push(String(event.reason?.stack||event.reason||"unhandled rejection")));
            });
            await context.route("**/*",route=>{
              const u=new URL(route.request().url());
              return u.origin===new URL(host.base).origin?route.continue():route.abort();
            });
            for(const route of [selectedRoute]){
              // A fresh page for each route exercises startup itself.
              const page=await context.newPage();
              page.setDefaultTimeout(15000);
              page.on("pageerror",error=>errors.push(error.stack||error.message));
              page.on("console",message=>{
                const text=message.text();
                if(/ReferenceError|is not defined|Can't find variable/.test(text))errors.push(text);
              });
              try{
                await page.goto(host.base+(mode==="test"?"?test=1":"")+route);
                await page.locator("#app main").first().waitFor();
                await page.waitForTimeout(1200);
                const state=await page.evaluate(()=>({
                  errors:window.__startupErrors||[],
                  testHooks:typeof window.__ec,
                  shares:typeof window.__ec?.createShare
                }));
                errors.push(...state.errors);
                if(mode==="test"){
                  if(state.testHooks!=="object")errors.push(route+": test hooks did not initialize");
                  else if(state.shares!=="function")errors.push(route+": sharing test hook is missing");
                }else if(state.testHooks!=="undefined")errors.push(route+": normal startup exposed test hooks");
                if(route==="#/decks")await page.locator("[data-dmore]").first().waitFor();
              }catch(error){errors.push(route+": "+error.message);}
              finally{await page.close();}
            }
            resultsByMode[mode].push(...errors);
          }finally{await context.close();}
        }
        // Each startup is isolated; retain every fresh page and the full observation window.
        const results=await Promise.allSettled(modes.flatMap(mode=>routes.map(route=>runStartup(mode,route))));
        for(const result of results)if(result.status==="rejected")throw result.reason;
        for(const mode of modes){
          const unique=[...new Set(resultsByMode[mode])];
          if(unique.length)failures.push(engine+" "+mode+":\n"+unique.join("\n"));
          else console.log("PASS",engine,mode,"Library, Home and deck startup");
        }
      }finally{await browser.close();}
    }
  }finally{await host.close();}
  assert.deepEqual(failures,[],"startup must not produce page errors or undefined references");
})().catch(error=>{console.error(error);process.exitCode=1;});
