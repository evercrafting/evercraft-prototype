const assert=require("node:assert/strict");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");

(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8325/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"],timezoneId:"America/Chicago",serviceWorkers:"block"});
    await useLocalLibrary(context,"Reminder QA",{
      feed:{
        alerts:{},inboxReleases:{past:{id:"release:past",type:"Release",title:"Earlier release",detail:"Historical alert",date:1796325000000}},
        inboxRead:{"release:past":true},
      },
    });
    await context.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
    const precon={
      id:"precon:qa:reminder",status:"list_pending",deck:"QA Merfolk Regiment",title:"QA Merfolk Regiment",
      set:{code:"qa",name:"QA Commander"},released:"2027-02-04",rel_state:"confirmed",
      source:"https://magic.wizards.com/en/news/announcements/qa-precon"
    };
    await context.route("**/feed5.json?*",route=>route.fulfill({json:{
      precons:[precon],previews:[],sl:[],prints:[],fitsG:[],printsG:[]
    }}));
    const page=await context.newPage();
    page.setDefaultTimeout(9000);
    const toggle=page.getByRole("checkbox",{name:"Magic release reminders"});
    const item=page.locator(".release-card").filter({hasText:"Merfolk Regiment"}).getByRole("checkbox");
    const inbox=page.getByRole("dialog",{name:"Notifications"});
    const release=inbox.getByRole("link",{name:/Merfolk Regiment/});
    const trigger=page.getByRole("button",{name:/^Notification Inbox/});
    const open=()=>trigger.click();
    const close=()=>inbox.getByRole("button",{name:"Close notifications"}).click();
    const feed=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).feed);
    await page.clock.setFixedTime(new Date("2026-12-03T19:00:00Z"));
    await page.goto(base+"#/new/precons");
    await item.check();
    const original=await feed();

    await page.goto(base+"#/settings");
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(),true);
    await toggle.uncheck();
    await page.clock.setFixedTime(new Date("2027-02-05T20:00:00Z"));
    await page.reload();
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(),false);
    await open();
    await inbox.getByText("Notification center is here").waitFor();
    await inbox.getByText("Earlier release",{exact:true}).waitFor();
    assert.equal(await release.count(),0);
    assert.deepEqual((await feed()).alerts,original.alerts);
    assert.deepEqual((await feed()).inboxReleases,original.inboxReleases);
    await close();

    await toggle.check();
    await open();
    await release.waitFor();
    assert.equal(await release.count(),1);
    await close();
    await page.reload();
    await open();
    await release.waitFor();
    assert.equal(await release.count(),1);
    assert.deepEqual((await feed()).alerts,original.alerts);
    assert.equal((await feed()).inboxRead["release:past"],true);
    assert.equal(await release.locator("..").evaluate(row=>row.classList.contains("unread")),true);
    await release.click();
    await page.waitForURL(/#\/new\/precons\?release=precon/);
    assert.equal((await feed()).inboxRead["release:"+precon.id],true);
    const destination=page.locator('[data-release-id="'+precon.id+'"]');
    const focused=()=>page.waitForFunction(id=>document.activeElement?.dataset.releaseId===id,precon.id,{timeout:3500});
    await destination.waitFor();
    await focused();
    const currentUrl=page.url();
    const documentTime=await page.evaluate(()=>{
      const setItem=Storage.prototype.setItem;
      window.repeatReminderWrites=0;
      Storage.prototype.setItem=function(key,value){
        if(key==="ec5")window.repeatReminderWrites++;
        return setItem.call(this,key,value);
      };
      return performance.timeOrigin;
    });
    await page.getByRole("button",{name:/^Notifications/}).click();
    await release.click();
    await inbox.waitFor({state:"detached"});
    await focused();
    assert.equal(page.url(),currentUrl,"reopening the current reminder preserves the route");
    assert.equal(await page.evaluate(()=>window.repeatReminderWrites),0,"reopening a read reminder does not rewrite the library");
    assert.equal(await page.evaluate(()=>performance.timeOrigin),documentTime,"refocusing a reminder does not reload the document");
    await page.goto(base+"#/settings");
    await page.reload();
    await trigger.focus();
    await trigger.press("Enter");
    await release.waitFor();
    assert.equal(await release.count(),1);
    assert.equal(await release.locator("..").evaluate(row=>row.classList.contains("unread")),false);
    await page.keyboard.press("Escape");
    await inbox.waitFor({state:"detached"});
    assert.equal(await trigger.evaluate(element=>element===document.activeElement),true);
    console.log("Mobile Chromium: defaults on, persists off, pauses new releases without deleting subscriptions/news/history, and resumes exactly once.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
