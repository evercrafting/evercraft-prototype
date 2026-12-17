const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
const wk=process.argv[2]==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const closed=await localDenyProxy();
 const proxy={...closed.proxy,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-background-networking"]}));
 try {
  for(const [width,reduced] of wk?[[320,false],[390,true],[1200,false]]:[[360,false],[412,true],[1280,false]]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:width>=1000?700:690},
    reducedMotion:reduced?"reduce":"no-preference",serviceWorkers:"block"});
   try{
    await useLocalLibrary(ctx,"Test owner",{profile:{name:"Test owner",banner:"./img/profile/night.webp",avatar:"./img/profile/ember.webp"}});
    await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    await ctx.route("**/installed-social/auth/bootstrap.mjs?*",route=>route.fulfill({contentType:"text/javascript",body:`
     // Same active module and version used by friends-conversation.mjs.
     import {observeAccountProfile} from '../installed-ui/profile-account-avatar.mjs?v=profile-polish1-save-draft1-photo-editor2-privacy-rows1';
     let owner={relationship:'self',id:'45454545-4545-4545-8545-454545454545',display_name:'Test owner',bio:'',handle:'test_owner',discoverable:false,accepts_requests:true};
     window.profileQA={attempts:0,writes:0,reads:0,reject:false,owner};
     const state={state:'signed-in',generation:1,handle:owner.handle,discoverable:false};
     window.EvercraftAccount={snapshot:()=>state,localAccess:()=>true,getStatus:async()=>{state.discoverable=owner.discoverable;return state}};
     observeAccountProfile({snapshot:()=>state,api:async(url,data)=>{
       if(data){
        window.profileQA.attempts++;
        await new Promise(r=>setTimeout(r,80));
        if(window.profileQA.reject)throw Object.assign(Error('Fixture rejected'),{status:window.profileQA.reject});
        window.profileQA.writes++;
        owner.discoverable=data.discoverable;owner.accepts_requests=data.requests;owner.display_name=data.name;owner.bio=data.bio;
       }else window.profileQA.reads++;
       return {data:{...owner}};
     }});
    `}));
    const page=await ctx.newPage();
    const errors=[];page.on("pageerror",x=>errors.push(x.message));
    await page.goto(host.base+"#/profile",{waitUntil:"domcontentloaded"});
    await page.getByRole("link",{name:"Edit Profile"}).tap();
    const privateSwitch=page.getByRole("switch",{name:"Private profile",exact:true});
    const requests=page.getByRole("switch",{name:"Allow friend requests",exact:true});
    const save=page.locator("[data-a=pfsave]");
    await privateSwitch.waitFor();
    assert.equal(await page.getByRole("heading",{name:"Identity",exact:true}).count(),0);
    assert.equal(await page.getByText("You can change your username twice every 7 days.",{exact:true}).count(),1);
    for(const label of [/^Display name/,"Username",/^Bio/])assert.equal(await page.getByRole("textbox",{name:label}).count(),1);
    const hierarchy=await page.locator("main.profile-editor").evaluate(editor=>{
      const portrait=editor.querySelector(".profile-portrait").getBoundingClientRect();
      const field=editor.querySelector("#pfname").closest("label").getBoundingClientRect();
      const privacy=getComputedStyle(editor.querySelector(".profile-privacy-heading"));
      return {gap:field.top-portrait.bottom,privacySize:parseFloat(privacy.fontSize),privacyWeight:parseInt(privacy.fontWeight,10)};
    });
    assert(hierarchy.gap>=20&&hierarchy.gap<=24,JSON.stringify(hierarchy));
    assert(hierarchy.privacySize>=20&&hierarchy.privacySize<=22,JSON.stringify(hierarchy));
    assert.equal(hierarchy.privacyWeight,600);
    assert(!await save.isVisible());assert(await save.isDisabled());
    assert.equal(await page.locator("header [data-a=pfsave]").count(),0);
    const styles=()=>privateSwitch.evaluate(input=>{
     const row=input.closest("label"),r=row.getBoundingClientRect(),b=input.getBoundingClientRect(),s=getComputedStyle(input);
     return [s.appearance,s.backgroundColor,s.transitionDuration,r.height,b.width,b.height,b.right<=r.right+1,getComputedStyle(input,"::before").backgroundColor,getComputedStyle(input,"::before").boxShadow];
    });
    const on=await styles();assert.deepEqual(on.slice(4,7),[48,28,true]);assert.equal(on[1],"rgb(128, 179, 228)");assert.equal(on[7],"rgb(248, 244, 235)");assert.equal(on[8],"none");assert(on[3]>=48);assert.equal(on[0],"none");assert.equal(on[2].split(",")[0],reduced?"0s":"0.18s");
    const media=page.getByRole("button",{name:"Edit banner",exact:true});
    const dims=await media.boundingBox(),art=await page.locator(".profile-editor .profile-banner").boundingBox();
    assert(dims.width>=art.width-2&&dims.height>=art.height-2);
    await media.tap({position:{x:20,y:25}});
    await page.getByRole("dialog",{name:"Banner",exact:true}).waitFor();
    assert(await page.getByRole("button",{name:"Add from GIPHY",exact:true}).isVisible());
    await page.getByRole("button",{name:"Close",exact:true}).tap();
    const bio=page.locator("#pfbio"),collapsed=(await bio.boundingBox()).height;
    await bio.fill("Line one\nLine two\nLine three\nLine four\nLine five");
    assert((await bio.boundingBox()).height>collapsed);
    await page.getByRole("link",{name:"Profile",exact:true}).tap();
    await page.getByRole("dialog",{name:"Discard profile edits?"}).waitFor();
    await page.getByRole("button",{name:"Keep editing",exact:true}).tap();
    assert.equal(await bio.inputValue(),"Line one\nLine two\nLine three\nLine four\nLine five");
    await bio.fill("");
    // Use the entire row, not the thumb, and ensure a Cancel is not a write.
    const privateRow=page.locator("label").filter({has:privateSwitch});
    await privateRow.getByText("Private profile",{exact:true}).tap();
    await page.getByRole("dialog",{name:"Make your profile discoverable?"}).waitFor();
    await page.getByRole("button",{name:"Cancel",exact:true}).tap();
    assert(await privateSwitch.isChecked());
    assert.equal(await page.evaluate(()=>window.profileQA.attempts),0);
    // Rapid draft edits do not generate competing writes.
    for(let j=0;j<4;j++)await page.locator("label").filter({has:requests}).tap();
    assert(await requests.isChecked());
    await page.locator("label").filter({has:requests}).tap();
    await page.waitForTimeout(230);
    assert.equal(await requests.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(58, 62, 66)");
    assert.equal(await requests.evaluate(el=>getComputedStyle(el,"::before").backgroundColor),"rgb(248, 244, 235)");
    await page.locator("label").filter({has:requests}).tap();
    assert.equal(await page.evaluate(()=>window.profileQA.attempts),0);
    // Exercise all four separate preference combinations through the real
    // editor handler, intercepted auth write and authoritative readback.
    const headerGeom=()=>page.locator('header.bar').evaluate(header=>{
      const rect=el=>el.getBoundingClientRect();
      const back=rect(header.querySelector('[data-ec-context-back]')),title=rect(header.querySelector('.bar-title')),menu=rect(header.querySelector('[data-a=drawer]'));
      return {y:rect(header).top,back:back.right,label:title.left,labelRight:title.right,menu:menu.left};
    });
    const scroll=()=>page.evaluate(()=>[window.scrollY,document.querySelector('main.profile-editor').scrollTop,document.getElementById('app').scrollTop]);
    const geometry=await headerGeom();
    assert(geometry.back<=geometry.label&&geometry.labelRight<=geometry.menu);
    const bar=page.locator('.ec-context-save-bar');
    const status=page.locator('#profile-save-status');
    await bio.fill("A new draft");
    await bar.waitFor();
    await save.waitFor();
    assert.equal(await save.textContent(),'Save changes');
    assert.equal(await bar.getByText('Unsaved changes').count(),1);
    assert.equal(await bar.evaluate(el=>el.inert),false);
    const box=await bar.boundingBox(),buttonBox=await save.boundingBox();
    assert(buttonBox.height>=44&&box.x>=15&&box.x+box.width<=width-15);
    assert(box.y+box.height<=(await page.evaluate(()=>document.documentElement.clientHeight))-12,JSON.stringify(box));
    // Emulate the same visual-viewport resize a software keyboard dispatches.
    // No navigation or input replacement while the Save surface moves up.
    await page.evaluate(()=>{
      const v=window.visualViewport;
      const layout=document.documentElement.clientHeight;
      Object.defineProperty(v,'height',{configurable:true,value:layout-280});
      Object.defineProperty(v,'offsetTop',{configurable:true,value:20});
      Object.defineProperty(v,'scale',{configurable:true,value:1});
      v.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(()=>document.querySelector('[data-context-save]').style.getPropertyValue('--context-viewport-bottom')==='260px');
    const withKeyboard=await bar.boundingBox();
    assert(Math.abs(box.y-withKeyboard.y-260)<=2,'bar stays above keyboard without altering main scroll geometry');
    assert.deepEqual(await headerGeom(),geometry);
    assert.equal(await bio.inputValue(),"A new draft");
    await page.evaluate(()=>{
      const v=window.visualViewport;
      for(const p of ['height','offsetTop','scale'])delete v[p];
      v.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(()=>document.querySelector('[data-context-save]').style.getPropertyValue('--context-viewport-bottom')==='0px');
    await bio.fill("");
    await bar.waitFor({state:'hidden'});
    assert.equal(await bar.evaluate(el=>el.inert),true);
    assert.deepEqual(await headerGeom(),geometry);
    async function chooseTest(privateValue,requestValue){
      if(await privateSwitch.isChecked()!==privateValue){
       await privateRow.getByText("Private profile",{exact:true}).tap();
       if(!privateValue)await page.getByRole("button",{name:"Continue",exact:true}).tap();
      }
      if(await requests.isChecked()!==requestValue)await page.locator("label").filter({has:requests}).getByText("Allow friend requests",{exact:true}).tap();
      await bar.waitFor();
      await page.evaluate(()=>{document.querySelector('main.profile-editor').scrollTop+=20;});
      assert.deepEqual(await headerGeom(),geometry);
      const submitScroll=await scroll();
      await save.tap();
      await page.locator('#profile-save-status[data-tone=success]').getByText('All changes saved.').waitFor();
      await page.locator('.toast.ec-notice-compact-success').getByText('All changes saved.').waitFor();
      assert.equal(await status.evaluate(el=>getComputedStyle(el).clipPath),"inset(50%)");
      assert.equal(await page.locator('.toast.ec-notice-compact-success').count(),1);
      assert.match(page.url(),/#\/profile\/edit$/);
      assert.deepEqual(await scroll(),submitScroll);
      assert.deepEqual(await headerGeom(),geometry);
      await bar.waitFor({state:'hidden'});
      assert.equal(await save.textContent(),'Save changes');
      assert(await save.isDisabled());
      const persisted=await page.evaluate(()=>[window.profileQA.owner.discoverable,window.profileQA.owner.accepts_requests]);
      assert.deepEqual(persisted,[!privateValue,requestValue]);
    }
    await chooseTest(true,false);
    await chooseTest(false,false);
    await chooseTest(false,true);
    await chooseTest(true,true);
    await page.evaluate(()=>{window.profileQA.reject=true});
    await page.locator("label").filter({has:requests}).getByText("Allow friend requests",{exact:true}).tap();
    await save.tap();
    await page.getByRole("status").getByText(/Your edits are still here/).waitFor();
    assert.equal(await requests.isChecked(),false);assert(await privateSwitch.isChecked());assert(await save.isEnabled());
    assert.equal(await page.evaluate(()=>window.profileQA.writes),4);
    // An expired session must not persist edits or display a success toast.
    const beforeExpired=await page.evaluate(()=>JSON.parse(localStorage.ec5).profile);
    await page.evaluate(()=>{window.profileQA.reject=401;});
    await bio.fill("This draft must not persist after the server rejects the save.");
    await page.locator("label").filter({has:requests}).getByText("Allow friend requests",{exact:true}).tap();
    await save.tap();
    await page.getByRole("status").getByText(/sign-in expired/).waitFor();
    assert(await requests.isChecked());
    assert(await privateSwitch.isChecked());
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).profile),beforeExpired);
    assert.equal(await page.evaluate(()=>window.profileQA.writes),4);
    assert.equal(await page.getByText("All changes saved.",{exact:true}).count(),0);
    assert.deepEqual(errors,[]);
    if(process.env.EVERCRAFT_QA_PROFILE_SHOTS)await page.screenshot({path:"/tmp/ec-profile-editor-"+(wk?"wk":"ch")+"-"+width+".png"});
    console.log((wk?"iPhone-profile WebKit ":"Android-profile Chromium ")+width+"px: artwork hit target, expanding bio, confirm/cancel, 4 preference combinations, rejected Save rollback, switch geometry and reduced motion PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await host.close();await closed.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
