const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?
    bytes.toString().replace(/<link\b[^>]*rel="(?:preconnect|dns-prefetch)"[^>]*>/g,""):bytes});
  const proxy={server:"http://127.0.0.1:0",bypass:"127.0.0.1,localhost"};
  const browser=await (wk?webkit.launch({proxy,executablePath:process.env.EC_WEBKIT}):chromium.launch({
    proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:320,height:690},serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      await useLocalLibrary(ctx,"Deck notice QA");
      await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
      await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
      const page=await ctx.newPage();
      page.setDefaultTimeout(13000);
      const storage=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
      const toast=label=>page.locator(".toast.ec-notice-compact-success").getByText(label,{exact:true});
      await page.goto(host.base+"#/list/gandalf");
      const title=page.getByRole("button",{name:/^Rename deck:/});
      await title.tap();
      const editable=page.locator(".decklist-title-text[contenteditable]");
      await editable.fill("Notice QA — Local Gandalf");
      await editable.press("Enter");
      await toast("Deck renamed").waitFor();
      assert.equal((await storage()).gandalf.name,"Notice QA — Local Gandalf");
      await page.reload();
      await title.tap();
      await editable.press("Enter");
      assert.equal(await toast("Deck renamed").count(),0,"unchanged names are not successful writes");

      await page.goto(host.base+"#/home");
      await page.locator('[data-a="newdeck"]').first().click();
      await page.getByRole("button",{name:/Build from scratch/}).tap();
      const scratch=page.getByRole("dialog",{name:"Build from scratch"});
      await scratch.locator("#ndname").fill("Notice QA — New deck");
      await scratch.getByRole("button",{name:/^Ghoulcaller Gisa/}).tap();
      await scratch.locator("#ndgo").tap();
      await page.waitForURL(/#\/list\/d[a-z0-9]+$/);
      await toast("Deck created").waitFor();
      const id=page.url().split("/").at(-1);
      assert.equal((await storage())[id].name,"Notice QA — New deck");
      console.log((wk?"WebKit":"Chromium")+": verified rename feedback, no unchanged-name toast, scoped creation notice on destination and committed local deck.");
    }finally{await ctx.close()}
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
