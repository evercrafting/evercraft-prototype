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
      window.open=()=>({closed:false,opener:window,location:{replace(url){window.openedFeedback=url}},close(){
        this.closed=true;
        window.closedFeedback=true;
      }});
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
    const onScore=page.locator(".analysis-summary").getByRole("button",{name:"Give analysis feedback"});
    const prompt=page.getByRole("complementary",{name:"Analysis feedback invitation"});
    await prompt.waitFor();
    assert(await onScore.isEnabled());
    assert(await prompt.evaluate(el=>{
      const box=el.getBoundingClientRect();
      const dock=document.getElementById("dock").getBoundingClientRect();
      return box.top>=0&&box.bottom<=dock.top+1;
    }),"the invitation is above the dock and visible without scrolling");
    await prompt.getByRole("button",{name:/Give feedback/}).click();
    const sheet=page.getByRole("dialog",{name:"How did the analysis do?"});
    await sheet.waitFor();
    assert.equal(await prompt.count(),0);
    const previewSection=sheet.locator("details");
    assert.equal(await previewSection.getAttribute("open"),null);
    const submit=sheet.getByRole("button",{name:"Copy & open feedback"});
    await submit.click();
    await sheet.getByText("Choose a topic or write a note.",{exact:true}).waitFor();
    await page.getByLabel("What stood out?").selectOption({label:"The game plan is wrong"});
    await page.getByLabel("Your feedback").fill("I win by going wide.");
    await previewSection.locator("summary").click();
    const report=await page.getByLabel("Report preview").inputValue();
    await previewSection.locator("summary").click();
    const width=page.viewportSize().width;
    await page.setViewportSize({width,height:480});
    assert(await submit.evaluate(button=>{
      const box=button.getBoundingClientRect();
      return box.top>=0&&box.bottom<=innerHeight+1;
    }),"the primary action stays reachable in a short viewport");
    await page.setViewportSize({width,height:844});
    assert.match(report,/The game plan is wrong/);
    assert.match(report,/Model: plan-3.0.0/);
    assert.match(report,/Components: /);
    assert.match(report,/I win by going wide/);
    assert.doesNotMatch(report,/Gandalf|galadriel|#\/|99 cards/);
    await submit.click();
    await sheet.getByText(/Report copied/).waitFor();
    assert.equal(await page.evaluate(()=>window.openedFeedback),"https://evercraft.evercraft-app.workers.dev/settings");
    assert.equal(await page.evaluate(()=>window.copiedReport),report);
    await page.evaluate(()=>window.rejectTestClipboard=true);
    await submit.click();
    await sheet.getByText("Copy the report from the preview, then open account feedback.",{exact:true}).waitFor();
    assert(await page.evaluate(()=>window.closedFeedback));
    assert.equal(await page.getByRole("link",{name:"Open account feedback"}).getAttribute("href"),
      "https://evercraft.evercraft-app.workers.dev/settings");
    await sheet.getByRole("button",{name:"Close",exact:true}).click();
    await sheet.waitFor({state:"detached"});
    await onScore.click();
    await sheet.waitFor();
    assert.equal(await sheet.getByLabel("Your feedback").inputValue(),"I win by going wide.");
    await sheet.getByRole("button",{name:"Close",exact:true}).click();
    await sheet.waitFor({state:"detached"});
    await page.getByRole("button",{name:"Run again",exact:true}).click();
    await page.locator("#analysis-completion").getByText("Analysis ready",{exact:true}).waitFor();
    assert.equal(await prompt.count(),0,"an unchanged deck does not get the prompt twice");
    assert(outbound.every(({url,method})=>method==="GET"||
      (url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection")),
      "apart from card lookup, the flow should never post");
    assert(outbound.every(({body})=>!body?.includes("I win by going wide.")),"player notes stay in the report preview");
    console.log("Analysis feedback prompt, short sheet, draft restore, copy and handoff, and no automatic submission passed.");
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
