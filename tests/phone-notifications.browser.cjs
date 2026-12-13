const assert = require("node:assert/strict");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8323/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"]});
    await useLocalLibrary(context,"Phone notification QA");
    await context.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(7000);
    page.on("pageerror",error=>console.error(error));
    await page.clock.setFixedTime(new Date("2026-12-03T18:00:00Z"));
    await page.goto(base+"#/new/precons");
    await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.active);
    const reminder=page.getByRole("checkbox",{name:/Remind me at release/}).first();
    await reminder.check();
    await page.reload();
    await reminder.waitFor();
    assert.equal(await reminder.isChecked(),true);
    await page.evaluate(()=>{
      window.testNotifications=[];
      window.permissionPrompts=0;
      Object.defineProperty(Notification,"permission",{configurable:true,value:"default"});
      Notification.requestPermission=async()=>{
        window.permissionPrompts++;
        if(!navigator.userActivation.isActive)throw Error("Missing user gesture");
        return "granted";
      };
      ServiceWorkerRegistration.prototype.showNotification=async function(title,options){
        window.testNotifications.push({title,...options});
      };
      ServiceWorkerRegistration.prototype.getNotifications=async ({tag}) =>
        window.testNotifications.filter(item=>item.tag===tag);
    });
    assert.equal(await page.evaluate(()=>window.permissionPrompts),0);
    await page.getByLabel("Release reminders",{exact:true}).click();
    await page.getByText("Phone notifications",{exact:true}).click();
    const button=page.getByRole("button",{name:"Send test notification"});
    await button.click();
    await page.getByText(/Home Screen icon to test alerts/).waitFor();
    assert.equal(await page.evaluate(()=>window.permissionPrompts),0);
    await page.evaluate(()=>Object.defineProperty(navigator,"standalone",{value:true}));
    await button.click();
    await page.getByText(/The browser lists this test alert/).waitFor();
    const first=await page.evaluate(()=>window.testNotifications[0]);
    assert.equal(first.title,"Evercraft test");
    assert.equal(first.tag,"evercraft-device-test");
    assert.equal(first.renotify,true);
    assert.ok(first.data.attempt);
    assert.equal(await page.evaluate(()=>window.permissionPrompts),1);
    await page.evaluate(()=>{
      Object.defineProperty(Notification,"permission",{configurable:true,value:"granted"});
      ServiceWorkerRegistration.prototype.getNotifications=async()=>[window.testNotifications[0]];
    });
    await button.click();
    await page.getByText(/did not confirm a new alert/).waitFor();
    const second=await page.evaluate(()=>window.testNotifications[1]);
    assert.notEqual(second.data.attempt,first.data.attempt);
    await page.evaluate(()=>Object.defineProperty(Notification,"permission",{configurable:true,value:"denied"}));
    await button.click();
    await page.getByText(/Notifications are blocked/).waitFor();
    await page.evaluate(()=>{
      Object.defineProperty(Notification,"permission",{configurable:true,value:"default"});
      Notification.requestPermission=async()=> "default";
    });
    await button.click();
    await page.getByText("Choose Allow to run the test.",{exact:true}).waitFor();
    await page.evaluate(()=>{
      Object.defineProperty(Notification,"permission",{configurable:true,value:"granted"});
      ServiceWorkerRegistration.prototype.showNotification=async()=>{throw new DOMException("Mock OS refusal","NotAllowedError")};
    });
    await button.click();
    await page.getByText(/rejected the alert test \(NotAllowedError\)/).waitFor();
    await page.goto(base+"#/new?notification-test=opened");
    await page.getByText("You opened Evercraft from the test alert.",{exact:true}).waitFor();
    console.log("390px: reminder persistence, active service worker and mocked browser notification delivery, denial and dismissal passed.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
