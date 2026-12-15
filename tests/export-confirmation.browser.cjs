const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");

async function main(){
  const base = new URL(process.env.EVERCRAFT_TEST_URL);
  const browser = await (process.env.EVERCRAFT_QA_ENGINE === "webkit" ? webkit.launch() :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try{
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers:"block", reducedMotion:"reduce" });
    await useLocalLibrary(context);
    await context.addInitScript(()=>{
      Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{
        if(window.rejectCopy)throw new Error("Denied");
        window.copiedText=text;
      }}});
      Object.defineProperty(navigator,"share",{value:async data=>{window.sharedDeck=data}});
      document.execCommand=()=>{throw new Error("Denied")};
    });
    await context.route(url=>url.origin!==base.origin,route=>route.abort());
    const page=await context.newPage();
    await page.goto(base.href+"#/decks");
    await page.locator('[data-dmore="gandalf"]').click();
    const exportAction=page.getByRole("button",{name:/Export decklist/});
    assert.equal(await exportAction.locator("small").textContent(),"Export as plain text");
    await exportAction.click();
    const sheet=page.locator(".sheet").filter({has:page.getByRole("heading",{name:"Export decklist"})});
    assert.equal(await sheet.locator(".pk-head small").textContent(),"Export as plain text");
    const text=await sheet.locator("#extext").inputValue();
    assert.match(text,/^Commander\n.+\n\nDeck\n/);
    assert.match(text,/\([A-Z0-9]+\) [0-9]+/);
    await sheet.getByRole("button",{name:"Share",exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>window.sharedDeck),{title:"Decklist",text});
    await sheet.getByRole("button",{name:"Copy",exact:true}).press("Enter");
    const pill=page.locator(".toast.success-toast");
    await pill.waitFor();
    assert.equal(await page.evaluate(()=>window.copiedText),text);
    assert.equal(await pill.textContent(),"Decklist copied");
    assert.equal(await pill.evaluate(el=>getComputedStyle(el).animationName),"none");
    await page.waitForFunction(()=>document.querySelector("#success-announcement").textContent==="Decklist copied");
    const dock=await page.locator("#dock").boundingBox(),toast=await pill.boundingBox();
    assert(Math.abs(dock.y-(toast.y+toast.height)-14)<=1,"confirmation must sit 14 px above the dock");
    assert(Math.abs(toast.x+toast.width/2-(dock.x+dock.width/2))<=1);
    assert(toast.width<dock.width*.65);
    assert.equal(await sheet.getByRole("button",{name:"Copy",exact:true}).evaluate(button=>button===document.activeElement),true);
    await pill.waitFor({state:"detached",timeout:2800});
    await page.evaluate(()=>{window.rejectCopy=true});
    await sheet.getByRole("button",{name:"Copy",exact:true}).click();
    const notice=page.locator(".toast.hi.inv");
    assert.equal(await notice.textContent(),"Select the text and copy it.");
    assert.equal(await pill.count(),0);
  }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
