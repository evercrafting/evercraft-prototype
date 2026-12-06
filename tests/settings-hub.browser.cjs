const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8174/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{for(const phone of ["iPhone 13","Pixel 7"]){
    const context=await browser.newContext({...devices[phone],serviceWorkers:"block"});
    await context.addInitScript(()=>{window.EvercraftAccount={localAccess:()=>true};if(!localStorage.getItem("ec5"))localStorage.setItem("ec5",JSON.stringify({session:{name:"QA"},profile:{name:"QA"}}));});
    const page=await context.newPage();
    await page.goto(base+"#/settings",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Deck Preferences",exact:true}).waitFor();
    const edit=page.getByRole("link",{name:/^Edit Profile/});
    assert.equal(await edit.getAttribute("href"),"#/profile/edit");
    await edit.click();
    await page.getByRole("textbox",{name:"Display name",exact:true}).waitFor();
    await page.goto(base+"#/settings");
    const budget=page.locator('select[data-pref="budget"]');
    await budget.selectOption("20");await page.reload({waitUntil:"domcontentloaded"});await budget.waitFor();assert.equal(await budget.inputValue(),"20");
    assert.equal(await page.getByText("Reset sample data",{exact:true}).count(),0);
    assert.equal(await page.locator('[data-a="reset"],[data-a="resetgo"]').count(),0);
    await page.getByRole("button",{name:/Download saved data/}).waitFor();
    await page.getByRole("heading",{name:"Account Management",exact:true}).waitFor();
    const deleteAccount=page.getByRole("link",{name:/Request account deletion/});
    assert.equal(await deleteAccount.getAttribute("href"),"https://evercraft.evercraft-app.workers.dev/settings");
    const saved=await page.evaluate(()=>localStorage.getItem("ec5"));
    await page.route("https://evercraft.evercraft-app.workers.dev/settings",route=>route.fulfill({status:200,body:"Verified account settings fixture"}));
    await deleteAccount.click();
    await page.getByText("Verified account settings fixture").waitFor();
    await page.goto(base+"#/settings");
    await budget.waitFor();
    assert.equal(await budget.inputValue(),"20");
    assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem("ec5"))).profile.name,JSON.parse(saved).profile.name);
    await page.getByRole("button",{name:/Notification Inbox/}).click();
    await page.getByRole("heading",{name:"Notifications",exact:true}).last().waitFor();
    console.log(phone,"Settings PASS");await context.close();
  }}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
