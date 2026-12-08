const assert = require("node:assert/strict");
const {chromium,devices} = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const oracle = "If a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.";
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8260/";

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block"});
    await context.addInitScript(()=>{window.EvercraftAccount={localAccess:()=>true}; localStorage.ec5=JSON.stringify({session:{name:"Rules QA"}});});
    let oracleText=oracle;
    await context.route(url=>url.origin!==new URL(base).origin,route=>{
      if(new URL(route.request().url()).searchParams.get("exact")==="Gandalf the White"){
        return route.fulfill({json:{name:"Gandalf the White",oracle_text:oracleText}});
      }
      return route.abort();
    });
    const page=await context.newPage();
    await page.goto(base+"#/tools");
    await page.getByRole("link",{name:/Ask a Rules Question/}).click();
    await page.getByText("Check a game situation",{exact:true}).tap();
    await page.getByText("Which trigger resolves first?",{exact:true}).tap();
    await page.getByRole("button",{name:"Check trigger order"}).tap();
    await page.getByText("Choose both controllers and both trigger conditions.",{exact:true}).waitFor();
    for(const [id,value] of [["seat-a","0"],["group-a","triggering"],["seat-b","3"],["group-b","ordinary"]]){
      await page.locator("#ri-"+id).selectOption(value);
    }
    await page.getByRole("button",{name:"Check trigger order"}).tap();
    await page.getByText("Trigger A resolves ahead of trigger B",{exact:true}).waitFor();
    await page.locator("#ri-order-answer").getByText("CR 603.3b",{exact:true}).waitFor();
    await page.locator("#ri-seat-a").selectOption("2");
    assert.equal((await page.locator("#ri-order-answer").innerText()).trim(),"");
    await page.getByText("Does Gandalf double this trigger?",{exact:true}).tap();
    for(const [id,value] of [["event","leave"],["qualifying","yes"],["controls","yes"]]){
      await page.locator("#ri-"+id).selectOption(value);
    }
    await page.getByRole("button",{name:"Check Gandalf trigger"}).tap();
    await page.getByText("The ability triggers twice",{exact:true}).waitFor();
    await page.locator("#ri-gandalf-answer").getByText("CR 603.10a",{exact:true}).waitFor();
    oracleText="Conflicting Oracle text";
    await page.getByRole("button",{name:"Check Gandalf trigger"}).tap();
    await page.getByText(/Gandalf’s current Oracle ability could not be verified/).waitFor();
    await page.getByText("Does an intervening “if” stop the trigger?",{exact:true}).tap();
    await page.locator("#ri-if-event").selectOption("true");
    await page.locator("#ri-if-resolution").selectOption("false");
    await page.getByRole("button",{name:"Check intervening if"}).tap();
    await page.getByText("The ability is removed without effect",{exact:true}).waitFor();
    await page.locator("#ri-if-answer").getByText("CR 608.2a",{exact:true}).waitFor();
    await page.locator("#ri-if-resolution").selectOption("true");
    assert.equal(await page.locator("#ri-if-answer").innerText(),"");
    await page.locator("#rqq").fill("CR 603.4");
    await page.getByRole("button",{name:"Ask",exact:true}).tap();
    await page.getByText("Official rule 603.4",{exact:true}).waitFor();
    await page.locator("#rqq").fill("CR 608.2a");
    assert.equal(await page.locator("#rans").innerText(),"");
    await page.locator("#rqq").fill("Can I respond to an activated mana ability?");
    await page.getByRole("button",{name:"Ask",exact:true}).tap();
    await page.getByRole("button",{name:"Check an activated mana ability"}).tap();
    for(const [field,value] of Object.entries({add:"yes",target:"no",loyalty:"no",library:"no"}))
      await page.locator("#ri-mana-"+field).selectOption(value);
    const check=page.getByRole("button",{name:"Check activated ability",exact:true});
    await check.tap();
    await page.getByText("This activated mana ability resolves immediately",{exact:true}).waitFor();
    await page.locator("#ri-mana-library").selectOption("yes");
    assert.equal(await page.locator("#ri-mana-answer").innerText(),"");
    await check.tap();
    await page.getByText("This activated ability uses the stack",{exact:true}).waitFor();
    await page.locator("#rqq").fill("CR 999.99");
    await page.getByRole("button",{name:"Ask",exact:true}).tap();
    await page.getByText("Rule 999.99 was not found in this edition.",{exact:true}).waitFor();
    console.log("Interaction checks passed on the iPhone-sized Rules screen.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
