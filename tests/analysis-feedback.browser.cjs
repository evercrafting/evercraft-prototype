const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

(async () => {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8175/";
  const browser = await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try {
    const context = await browser.newContext({
      ...devices[process.env.EVERCRAFT_ANALYSIS_DEVICE || "iPhone 13"],
      reducedMotion:"reduce", serviceWorkers:"block",
    });
    await context.addInitScript(() => {
      window.EvercraftAccount={localAccess:()=>true};
      localStorage.setItem("ec5",localStorage.getItem("ec5")||JSON.stringify({session:{name:"QA"}}));
      Object.defineProperty(navigator,"clipboard",{value:{async writeText(text){
        if(window.rejectTestClipboard)throw Error("Clipboard denied");
        window.copiedReport=text;
      }}});
    });
    const outbound=[];
    await context.route(url=>url.origin!==new URL(base).origin,route=>{
      const request=route.request();
      outbound.push({url:new URL(request.url()),method:request.method(),body:request.postData()});
      return route.abort();
    });
    const page=await context.newPage();
    await page.goto(base+"#/analysis/gandalf");
    assert.equal(await page.getByRole("button",{name:"Give analysis feedback"}).count(),0);
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.getByRole("button",{name:"Give analysis feedback"}).click();
    await page.getByRole("heading",{name:"Did the analysis fit your deck?"}).waitFor();
    await page.getByLabel("What stood out?").selectOption({label:"The game plan is wrong"});
    await page.getByLabel("What did you expect or see in play?").fill("I win by going wide.");
    const report=await page.getByLabel("Report preview").inputValue();
    assert.match(report,/The game plan is wrong/);
    assert.match(report,/Model: plan-3.0.0/);
    assert.match(report,/Components: /);
    assert.match(report,/I win by going wide/);
    assert.doesNotMatch(report,/Gandalf|galadriel|#\/|99 cards/);
    await page.getByRole("button",{name:"Copy report"}).click();
    await page.getByText("Report copied.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.copiedReport),report);
    await page.evaluate(()=>window.rejectTestClipboard=true);
    await page.getByRole("button",{name:"Copy report"}).click();
    await page.getByText("Select and copy the report from the preview.",{exact:true}).waitFor();
    assert.equal(await page.getByRole("link",{name:"Open account feedback"}).getAttribute("href"),
      "https://evercraft.evercraft-app.workers.dev/settings");
    assert(outbound.every(({url,method})=>method==="GET"||
      (url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection")),
      "apart from card lookup, the flow should never post");
    assert(outbound.every(({body})=>!body?.includes("I win by going wide.")),"player notes stay in the report preview");
    console.log("Analysis feedback preview, manual copy, clipboard denial and no automatic submission passed.");
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
