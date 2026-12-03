const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8323/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"]});
    await context.addInitScript(()=>{if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}})});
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
        window.testNotifications.push([title,options.tag,options.data.kind,options.renotify]);
      };
      ServiceWorkerRegistration.prototype.getNotifications=async ({tag}) =>
        window.testNotifications.filter(item=>item[1]===tag);
    });
    assert.equal(await page.evaluate(()=>window.permissionPrompts),0);
    await page.getByText("Phone notifications",{exact:true}).click();
    const button=page.getByRole("button",{name:"Send test notification"});
    await button.click();
    await page.getByText(/Test posted\. Check Notification Center/).waitFor().catch(async error=>{ throw Error(await page.locator("#phone-notification-status").innerText()+" "+await page.evaluate(()=>Notification.permission),{cause:error}) });
    assert.deepEqual(await page.evaluate(()=>window.testNotifications),
      [["Evercraft test","evercraft-device-test","evercraft-device-test",true]]);
    assert.equal(await page.evaluate(()=>window.permissionPrompts),1);
    await page.evaluate(()=>{
      Object.defineProperty(Notification,"permission",{configurable:true,value:"granted"});
      ServiceWorkerRegistration.prototype.getNotifications=async()=>[];
    });
    await button.click();
    await page.getByText(/couldn’t verify delivery/).waitFor();
    await page.evaluate(()=>Object.defineProperty(Notification,"permission",{configurable:true,value:"denied"}));
    await button.click();
    await page.getByText(/Notifications are blocked/).waitFor();
    await page.evaluate(()=>{
      Object.defineProperty(Notification,"permission",{configurable:true,value:"default"});
      Notification.requestPermission=async()=> "default";
    });
    await button.click();
    await page.getByText("Choose Allow to run the test.",{exact:true}).waitFor();
    console.log("390px: reminder persistence, active service worker and mocked browser notification delivery, denial and dismissal passed.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
