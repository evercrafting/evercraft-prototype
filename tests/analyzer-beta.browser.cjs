const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:18543/";
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try {
    for(const device of ["iPhone 13","Pixel 7"]) {
      const context=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"reduce"});
      await context.addInitScript(()=>{
        Object.defineProperty(navigator,"globalPrivacyControl",{value:true});
        window.EvercraftAccount={localAccess:()=>true};
        localStorage.ec5=JSON.stringify({session:{name:"QA"},profile:{name:"QA"}});
      });
      const writes=[];
      await context.route("**/*",route=>{
        const r=route.request();
        if(r.method()!=="GET")writes.push(new URL(r.url()).pathname);
        return new URL(r.url()).origin===new URL(base).origin?route.continue():route.abort();
      });
      const page=await context.newPage();
      await page.goto(base+"#/analysis/gandalf");
      await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
      await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor();
      await page.waitForTimeout(3500);
      await page.waitForLoadState("networkidle");
      const storage=()=>page.evaluate(()=>localStorage.ec5);
      const before=await storage(), beforeWrites=writes.length;
      const beta=page.locator("#analyzer-beta");
      assert.equal(await beta.count(),0,"experimental controls are not part of completed Analysis");
      await page.evaluate(()=>{
        const fixture=document.createElement("details");
        fixture.id="analyzer-beta";
        fixture.innerHTML='<summary>Internal calibration fixture</summary><div class="analyzer-beta-result"></div>';
        document.querySelector(".analysis-screen").append(fixture);
        fixture.open=true;
      });
      const plan=beta.getByLabel("Deck plan");
      await plan.selectOption("creature-tokens");
      const heading=beta.getByRole("heading",{name:/EverCraft Score beta/});
      const first=await heading.textContent();
      assert.match(first,/\d+\/100/);
      await beta.getByRole("heading",{name:"Power profile"}).waitFor();
      await beta.getByRole("heading",{name:"Commander Bracket"}).waitFor();
      await plan.selectOption("lifegain");
      await plan.selectOption("creature-tokens");
      assert.equal(await heading.textContent(),first);
      assert.equal(await storage(),before);
      assert.deepEqual(writes.slice(beforeWrites),[]);
      await context.close();
      console.log(device, first, "repeatable; saved state and outbound writes unchanged");
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
