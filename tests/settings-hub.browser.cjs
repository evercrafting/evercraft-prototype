const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8174/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{for(const phone of ["iPhone 13","Pixel 7"]){
    const context=await browser.newContext({...devices[phone],serviceWorkers:"block"});
    await context.addInitScript(()=>{window.EvercraftAccount={localAccess:()=>true};if(!localStorage.getItem("ec5"))localStorage.setItem("ec5",JSON.stringify({session:{name:"QA"},profile:{name:"QA"}}));});
    const page=await context.newPage();
    const ops=[];
    await page.route("**/installed-social/auth/bootstrap.mjs?*",route=>route.fulfill({contentType:"text/javascript",body:`
      import {createInstalledSettings,addAccountSettingsUI} from './settings.mjs?v=inline-account1';
      const state={state:'signed-in',generation:1};
      const account={snapshot:()=>state};
      const client={async action(action,params){return fetch('/fixture/account',{method:'POST',body:JSON.stringify({action,params})}).then(r=>r.json())}};
      addAccountSettingsUI({window,account,settings:createInstalledSettings(client)});
    `}));
    await page.route("**/fixture/account",route=>{
      const req=JSON.parse(route.request().postData());ops.push(req);
      const json={"settings.read":{providers:["google","discord"],friendRequests:true,directMessages:false,canRequestDeletion:true},
        "settings.saveAlerts":{saved:true},"settings.requestDeletion":{requested:true}}[req.action];
      return route.fulfill({json});
    });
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
    await page.getByText("Google, Discord",{exact:true}).waitFor();
    await page.getByRole("checkbox",{name:/Friend request alerts/}).uncheck();
    await page.getByRole("button",{name:"Save notification preferences"}).click();
    await page.getByText("Saved notification preferences.").waitFor();
    assert.deepEqual(ops.find(x=>x.action==="settings.saveAlerts").params,{friendRequests:false,directMessages:false});
    const deleteAccount=page.getByRole("button",{name:/Request account deletion/});
    const saved=await page.evaluate(()=>localStorage.getItem("ec5"));
    await deleteAccount.click();
    const submit=page.getByRole("button",{name:"Submit deletion request"});
    assert.equal(await submit.isDisabled(),true);
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    assert.equal(await submit.isVisible(),false);
    assert.equal(ops.filter(x=>x.action==="settings.requestDeletion").length,0);
    await deleteAccount.click();
    await page.getByRole("checkbox",{name:/I want to request deletion/}).check();
    await submit.click();
    await page.getByText("Deletion request submitted. No account or device data was erased.").waitFor();
    assert.equal(ops.filter(x=>x.action==="settings.requestDeletion").length,1);
    assert.equal(new URL(page.url()).hash,"#/settings");
    assert.equal(await page.evaluate(()=>localStorage.getItem("ec5")),saved);
    await page.goto(base+"#/settings");
    await budget.waitFor();
    assert.equal(await budget.inputValue(),"20");
    assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem("ec5"))).profile.name,JSON.parse(saved).profile.name);
    await page.getByRole("button",{name:/Notification Inbox/}).click();
    await page.getByRole("heading",{name:"Notifications",exact:true}).last().waitFor();
    console.log(phone,"Settings PASS");await context.close();
  }}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
