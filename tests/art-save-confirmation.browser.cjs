const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const server=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
    const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Printing save QA");
    await context.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(30000);
    await page.goto(server.base+"?test=1#/list/gandalf",{waitUntil:"domcontentloaded"});
    await page.locator("#listmain").waitFor();
    const printed=await page.evaluate(()=>{
      const b=window.__ec.st,card="sol-ring",next={set:"fic",cn:"359",finish:"foil"};
      const prev=b.pr[card]||null;
      // Queue the same isolated draft change as the exact-printing picker.
      b.hist.push({t:"pr",s:card,prev});
      b.pr[card]=next;
      const save=document.querySelector("#ubsave");save.disabled=false;save.click();
      const data=JSON.parse(localStorage.ec5).decks.gandalf.pr[card];
      const node=document.querySelector(".success-toast .ec-notice-copy");
      return {printing:data,content:node?.textContent,detail:node?.querySelector(".ec-notice-detail")?.textContent??null};
    });
    assert.equal(printed.content,"Saved");assert.equal(printed.detail,null);
    assert.match(String(printed.printing.cn),/^359$/);assert.equal(printed.printing.set,"fic");assert.equal(printed.printing.finish,"foil");
    console.log((wk?"iPhone WebKit":"Android Chromium")+": exact printing stored; one-line Saved and no dot PASS");
  }finally{await browser?.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
