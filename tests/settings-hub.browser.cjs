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
    const reset=page.getByRole("button",{name:/^Reset sample data/});
    assert.equal(await reset.isVisible(),false);
    await page.locator(".settings-advanced summary").click();await reset.click();await page.getByRole("heading",{name:"Reset sample data?"}).waitFor();
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    assert.equal(await budget.inputValue(),"20");
    await page.getByRole("button",{name:/Notification Inbox/}).click();
    await page.getByRole("heading",{name:"Notifications",exact:true}).last().waitFor();
    console.log(phone,"Settings PASS");await context.close();
  }}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
