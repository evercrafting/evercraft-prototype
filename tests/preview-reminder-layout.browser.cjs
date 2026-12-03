const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8327/";
  try{
    for(const width of [320,390]){
      const context=await browser.newContext({...devices["iPhone 13"],viewport:{width,height:844},serviceWorkers:"block"});
      await context.addInitScript(()=>{if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}})});
      const page=await context.newPage();
      page.setDefaultTimeout(8000);
      await page.clock.setFixedTime(new Date("2026-12-03T20:00:00Z"));
      await page.goto(base+"#/new/previews");
      const tiles=page.locator(".fitem-row:has(>.release-reminder)");
      await tiles.first().waitFor();
      for(let i=0;i<Math.min(4,await tiles.count());i++){
        const tile=tiles.nth(i);
        const [row,art,meta,reminder,outer]=await Promise.all([
          tile.locator(".frow").boundingBox(),tile.locator(".fr-th").boundingBox(),
          tile.locator(".fr-t").boundingBox(),tile.locator(".release-reminder").boundingBox(),tile.boundingBox()
        ]);
        for(const item of [row,art,meta]){
          assert.ok(item.y>=outer.y && item.y+item.height<reminder.y,"preview content stays above the reminder");
        }
        assert.ok(reminder.y+reminder.height<=outer.y+outer.height,"the complete reminder fits inside its tile");
      }
      const checkbox=tiles.first().getByRole("checkbox",{name:/Remind me at release/});
      await checkbox.check();
      await page.reload();
      await checkbox.waitFor();
      assert.equal(await checkbox.isChecked(),true);
      await context.close();
      console.log(width+"px: previews and reminders have separate rows and the reminder remains checked after reload.");
    }
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
