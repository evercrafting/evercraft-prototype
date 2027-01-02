// Pop-ups, confirmations, toasts and notifications rendered by the application.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {rendererTransform}=require("../support/render-app-functions.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));
const longName="Gandalf, the White Rider and Guardian of the Fellowship";
fixture.decks.gandalf.kind="personal";
fixture.decks.kaalia.name=longName;
fixture.feed={inboxReleases:{
 "release:long":{id:"release:long",type:"Release",title:"Secrets of Strixhaven Mystical Archive Commander Collection",
   detail:"Scheduled release day is here. See every new card and the complete deck lists.",date:Date.now()-86400000*2}
}};

const profiles=engine==="webkit"?[
 {name:"iPhone SE",device:"iPhone SE",installed:true},
 {name:"375",device:"iPhone 13",width:375,height:812},
 {name:"390",device:"iPhone 13",width:390,height:844},
 {name:"iPhone 15",device:"iPhone 15",installed:true},
 {name:"iPhone 15 Pro Max",device:"iPhone 15 Pro Max"},
 {name:"iPhone landscape",device:"iPhone 15 landscape"},
 {name:"desktop",width:1280,height:900}
]:[
 {name:"small Android",device:"Galaxy S8",installed:true},
 {name:"Pixel 7",device:"Pixel 7",installed:true},
 {name:"320 Android",device:"Galaxy S8",width:320,height:640},
 {name:"375 Android",device:"Pixel 7",width:375,height:812},
 {name:"390 Android",device:"Pixel 7",width:390,height:844},
 {name:"430 Android",device:"Pixel 7",width:430,height:932},
 {name:"Android landscape",device:"Pixel 7 landscape"},
 {name:"desktop",width:1280,height:900}
];

async function inspect(page,selector){
 return page.locator(selector).last().evaluate(el=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
  const text=[];
  const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  let n;
  while((n=walk.nextNode())){
   const e=n.parentElement;
   if(!n.textContent.trim()||!e||e.closest('[hidden],[inert],.vh,.sr-only,.notify-unread-label,.notify-clear,svg,script,style,option'))continue;
   const s=getComputedStyle(e);
   if(s.display==="none"||s.visibility==="hidden"||!e.getClientRects().length)continue;
   const range=document.createRange();range.selectNodeContents(n);
   for(const r of range.getClientRects())if(r.width&&r.height)
    text.push({text:n.textContent.trim().slice(0,80),left:r.left,right:r.right,top:r.top,bottom:r.bottom,
      font:s.fontSize,family:s.fontFamily,tag:e.tagName,cls:String(e.className)});
  }
  return {box:rect(el),scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,text,
   paddingBottom:parseFloat(getComputedStyle(el).paddingBottom)};
 });
}

(async()=>{
 const root=path.resolve(__dirname,"../..");
 const host=await serveHomeScreen(()=>root,{transform:rendererTransform(root)});
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const profile of profiles){
   if(process.env.EVERCRAFT_POPUP_PROFILE&&process.env.EVERCRAFT_POPUP_PROFILE!==profile.name)continue;
   const base=profile.device?{...devices[profile.device]}:{viewport:{width:profile.width,height:profile.height}};
   assert.ok(!profile.device||devices[profile.device],"available device "+profile.device);
   if(profile.width)base.viewport={width:profile.width,height:profile.height};
   const context=await browser.newContext({...base,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Notification QA",fixture);
    if(profile.installed)await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
    await context.route("**/*",r=>{
      const u=new URL(r.request().url());
      // Keep the offline fixture deterministic: a blocked Scryfall lookup that
      // is torn down by a later full navigation surfaces as a WebKit page error.
      if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/collection"){
        const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":r.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control"};
        if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
        let identifiers=[];
        try{identifiers=JSON.parse(r.request().postData()||"{}").identifiers||[]}catch{}
        return r.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify({object:"list",data:[],not_found:identifiers})});
      }
      return u.origin===new URL(host.base).origin||u.protocol==="data:"||u.protocol==="blob:"?r.continue():r.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on("pageerror",e=>errors.push(String(e.message||e)));
    await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
    await page.locator("#home-title").waitFor({state:"attached"});
    for(const n of ["Continue as guest","Not now"]){
      const b=page.getByRole("button",{name:n,exact:true});
      if(await b.isVisible().catch(()=>false))await b.click();
    }
    await page.evaluate(installed=>{
      document.documentElement.style.setProperty("--sat",installed?"20px":"0px");
      document.documentElement.style.setProperty("--sab",installed?"34px":"0px");
    },!!profile.installed);
    await page.evaluate(()=>document.fonts.ready);
    const {width,height}=base.viewport;
    const label=engine+" "+profile.name+": ";

    async function reset(){
      await page.evaluate(()=>__renderTest(a=>{
        a.close(false);
        for(const d of document.querySelectorAll("dialog.feedback-review[open]"))d.close();
        a.closeNotice();
      }));
      await page.waitForFunction(()=>!document.querySelector(".sheet:not([data-dismissing])"));
      await page.locator(".sheet").waitFor({state:"detached"}).catch(()=>{});
    }
    async function check(name,selector,expected){
      await page.locator(selector).last().waitFor({state:"visible"});
      await page.waitForTimeout(120);
      for(const [part,size] of Object.entries(expected)){
        const loc=page.locator(selector).last().locator(part);
        assert.ok(await loc.count(),label+name+" missing "+part);
        const fonts=await loc.evaluateAll(es=>es.map(e=>{
          const s=getComputedStyle(e);return {font:s.fontSize,family:s.fontFamily};
        }));
        for(const f of fonts){
          assert.equal(f.font,size+"px",label+name+" "+part+" "+JSON.stringify(f));
          assert.match(f.family,/Inter/,label+name+" uses Inter");
        }
      }
      const d=await inspect(page,selector);
      assert.ok(d.box.left>=-1&&d.box.right<=width+1&&d.box.top>=-1&&d.box.bottom<=height+1,
        label+name+" outside viewport "+JSON.stringify(d.box));
      assert.ok(Math.abs((d.box.left+d.box.right)/2-width/2)<=2,label+name+" not centered "+JSON.stringify(d.box));
      assert.ok(d.scrollWidth<=d.clientWidth+1,label+name+" horizontal overflow "+JSON.stringify(d));
      for(const t of d.text){
        assert.ok(parseFloat(t.font)>=13,label+name+" text below 13px "+JSON.stringify(t));
        assert.ok(t.left>=d.box.left-1&&t.right<=d.box.right+1,label+name+" clipped text "+JSON.stringify({t,box:d.box}));
      }
      if(process.env.EVERCRAFT_POPUP_SCREENSHOTS){
        fs.mkdirSync(process.env.EVERCRAFT_POPUP_SCREENSHOTS,{recursive:true});
        await page.screenshot({path:path.join(process.env.EVERCRAFT_POPUP_SCREENSHOTS,engine+"-"+profile.name.replace(/\W+/g,"-")+"-"+name+".png")});
      }
      return d;
    }

    const dialogs=[
      ["delete",'Delete ',".sheet",{h3:20,"> .sheet-scroll > p":17,".acts button":17}],
      ["rename","Rename deck",".sheet",{h3:20,".acts button":17}],
      ["share","Share deck",".sheet",{h3:20,"[data-share-id]>p.mut":17}],
      ["new","New Deck",".sheet.newdeck",{h3:20,".printbtn b":17,".printbtn small":15}],
      ["clear","Clear cached artwork?",".settings-cache-sheet",{h3:20,"p.prose":17,".settings-confirm-actions button":17}],
      ["feedback","Help & Feedback","dialog.feedback-review",{"h2":20,"> p.credit":17}]
    ];
    for(const [name,,selector,expected] of dialogs){
      await reset();
      await page.evaluate(name=>__renderTest(a=>{
        if(name==="delete")a.actions.deldeck({id:"kaalia"});
        if(name==="rename")a.rename("gandalf");
        if(name==="share")a.share("gandalf");
        if(name==="new")a.newDeck();
        if(name==="clear")a.actions["settings-clear-art"]({});
        if(name==="feedback")a.feedback("feedback","The printing picker needs another check.");
      }),name);
      const d=await check(name,selector,expected);
      if(profile.installed&&name!=="new"){
        const bottom=await page.locator(selector).last().evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom));
        assert.ok(bottom>=34,label+name+" bottom safe area "+bottom);
      }
      const actions=page.locator(selector).last().locator(":is(.acts,.settings-confirm-actions)>button");
      const count=await actions.count();
      for(let i=0;i<count;i++){
        const action=actions.nth(i);
        await action.scrollIntoViewIfNeeded();
        const b=await action.boundingBox();
        assert.ok(b&&b.height>=44,label+name+" action height");
        assert.ok(b.x>=d.box.left-1&&b.x+b.width<=d.box.right+1,label+name+" action inside dialog");
      }
      if(name==="feedback"){
        const gap=await page.locator("dialog.feedback-review").evaluate(e=>{
          const intro=e.querySelector(":scope > p.credit"),next=intro.nextElementSibling;
          return next.getBoundingClientRect().top-intro.getBoundingClientRect().bottom;
        });
        assert.ok(gap>=12,label+"feedback introduction separated from form "+gap);
      }
      if(name==="delete"){
        assert.ok(d.text.some(t=>t.text.includes("Guardian")),label+"long deck name retained");
        await page.locator(".sheet").getByRole("button",{name:"Cancel",exact:true}).click();
        await page.locator(".sheet").waitFor({state:"detached"});
      }
    }

    for(const [name,selector,expected] of [
      ["toast",".ec-notice",{".ec-notice-title":17}],
      ["detailed toast",".ec-notice",{".ec-notice-title":17,".ec-notice-detail":15}],
      ["retry toast",".ec-notice",{".ec-notice-title":17}]
    ]){
      await reset();
      await page.evaluate(name=>__renderTest(a=>{
        if(name==="toast")a.notice("Deck saved.",null,true);
        if(name==="detailed toast")a.notice({title:"Changes not saved",message:"Changes not saved",
          detail:"Your edits are still on this device. Reconnect and save the deck again.",persistent:true});
        if(name==="retry toast")a.notice("Could not sync "+ "CommanderCollection".repeat(4)+".","retry");
      }),name);
      await page.locator(selector+"[data-notice-positioned]").waitFor({state:"visible"});
      await check(name,selector,expected);
    }

    await reset();
    const bell=page.locator(".bar .notify-bell").first();
    const dot=bell.locator(".notify-dot");
    assert.ok(await dot.isVisible(),label+"unread bell dot");
    const br=await bell.boundingBox(),dr=await dot.boundingBox();
    assert.ok(dr.x>=br.x&&dr.y>=br.y&&dr.x+dr.width<=br.x+br.width&&dr.y+dr.height<=br.y+br.height,
      label+"bell dot remains within bell "+JSON.stringify({br,dr}));
    await bell.click();
    const inbox=await check("notifications",".notification-sheet",{
      ".notify-header h3":20,".notify-row-copy b":17,".notify-row-copy small":15,
      ".notify-row-meta":13,".notify-actions button":15
    });
    const rows=await page.locator(".notification-sheet .notify-row").evaluateAll(es=>es.map(e=>{
      const box=q=>{const r=q.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
      return {row:box(e),icon:box(e.querySelector(".notify-row-icon")),copy:box(e.querySelector(".notify-row-copy")),
        meta:box(e.querySelector(".notify-row-meta"))};
    }));
    assert.ok(rows.length>=2,label+"notification fixtures");
    for(const r of rows){
      assert.ok(r.icon.right<=r.copy.left+1&&r.copy.right<=r.meta.left+1&&r.meta.right<=inbox.box.right+1,
        label+"notification columns overlap "+JSON.stringify(r));
      assert.ok(Math.abs(r.icon.left-rows[0].icon.left)<=1&&Math.abs(r.copy.left-rows[0].copy.left)<=1,
        label+"notification rows align "+JSON.stringify(rows));
    }
    const header=await page.locator(".notification-sheet .notify-header").boundingBox();
    if(profile.installed)assert.ok(header.y>=20,label+"notification header clears top safe area");
    const contentPadding=await page.locator(".notify-content").evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom));
    assert.ok(contentPadding>=20+(profile.installed?34:0),label+"notification bottom safe area");

    await page.locator("[data-inbox-options]").click();
    const menu=await page.locator("#inbox-options").boundingBox();
    assert.ok(menu&&menu.x>=-1&&menu.x+menu.width<=width+1&&menu.y>=-1&&menu.y+menu.height<=height+1,
      label+"notification menu inside viewport "+JSON.stringify(menu));
    await page.locator('[data-a="read-all-inbox"]').click();
    assert.equal(await page.locator(".notification-sheet .notify-row.unread").count(),0,label+"all notifications marked read");
    await page.locator('[data-inbox-filter="unread"]').click();
    const empty=page.locator(".notify-empty");
    assert.ok(await empty.isVisible(),label+"empty unread notifications");
    assert.equal(await empty.evaluate(e=>getComputedStyle(e).fontSize),"15px");
    await page.getByRole("button",{name:"Close notifications",exact:true}).click();
    await page.locator(".notification-sheet").waitFor({state:"detached"});
    assert.equal(await bell.locator(".notify-dot").isVisible(),false,label+"bell dot clears after reading");

    // Anchored deck pop-up menu: larger rows without changing its controls.
    await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
    await page.locator("#listmain").waitFor({state:"attached"});
    const trigger=page.locator("#deck-search-mode-trigger");
    await trigger.waitFor({state:"visible"});
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const picker=page.locator("#ec-instant-picker-menu");
    await picker.waitFor({state:"visible"});
    await page.waitForTimeout(200);
    const options=await picker.locator(".ec-instant-picker-option").evaluateAll(es=>es.map(e=>{
      const r=e.getBoundingClientRect();
      return {text:e.querySelector("span:last-of-type")?.textContent,height:r.height,font:getComputedStyle(e).fontSize,
        hit:e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
    }));
    assert.equal(options.length,2,label+"deck search pop-up options");
    for(const o of options){
      assert.ok(o.height>=44,label+"deck pop-up option height "+JSON.stringify(o));
      assert.equal(o.font,"17px",label+"deck pop-up option font");
      assert.ok(o.hit,label+"deck pop-up option receives input "+JSON.stringify(o));
    }
    const pr=await picker.boundingBox();
    assert.ok(pr.x>=-1&&pr.y>=-1&&pr.x+pr.width<=width+1&&pr.y+pr.height<=height+1,label+"anchored pop-up inside viewport");
    await page.keyboard.press("Escape");
    await picker.waitFor({state:"hidden"});

    await page.goto(host.base+"#/synergy/gandalf",{waitUntil:"domcontentloaded"});
    await page.locator('.deck-locked[data-readiness-view="synergy"]').waitFor({state:"visible"});
    assert.equal(await page.locator(".infinite-combo-chip").count(),0,label+"locked Synergy hides combo results");
    // Use an incomplete deck to retain coverage of the legacy Upgrades combo chip.
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      const deck=state.decks.gandalf||{id:"gandalf",name:"Combo chip QA",cmd:["gandalf-the-white"],pr:{},runs:[]};
      state.decks["combo-chip-qa"]={...JSON.parse(JSON.stringify(deck)),id:"combo-chip-qa",kind:"custom",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,plains:1},runs:[]};
      localStorage.ec5=JSON.stringify(state);
    });
    await page.goto(host.base+"?combo-chip#/upgrades/combo-chip-qa",{waitUntil:"domcontentloaded"});
    const combo=page.locator(".infinite-combo-chip");
    await combo.waitFor({state:"visible"});
    const content=await combo.evaluate(e=>{
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      const parts=[...e.querySelectorAll(":scope>span,:scope>b")].map(c=>{
        const q=c.getBoundingClientRect();return {text:c.textContent,top:q.top,bottom:q.bottom,left:q.left,right:q.right};
      });
      return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,overflow:s.overflow,parts};
    });
    assert.ok(content.parts.length>=2,label+"infinite combos content");
    for(const part of content.parts)
      assert.ok(part.left>=content.left-1&&part.right<=content.right+1&&part.top>=content.top-2&&part.bottom<=content.bottom+2,
        label+"infinite combos text remains visible "+JSON.stringify(content));

    await page.goto(host.base+"#/settings/notifications",{waitUntil:"domcontentloaded"});
    await page.locator(".settings-hub").waitFor({state:"attached"});
    const switches=await page.locator(".settings-hub .ec-switch-row").evaluateAll(es=>es.filter(e=>e.getClientRects().length).map(e=>{
      const r=e.getBoundingClientRect();
      return {height:r.height,width:r.width,tag:e.tagName,control:!!e.querySelector("input[role=switch]")};
    }));
    assert.equal(switches.length,2,label+"both local notification switch rows are present");
    for(const sw of switches)assert.ok(sw.height>=44&&sw.tag==="LABEL"&&sw.control,label+"notification switch labeled target "+JSON.stringify(sw));

    const notificationSwitch=page.locator(".settings-hub .ec-switch-row").first();
    const notificationInput=notificationSwitch.locator("input[role=switch]");
    const initial=await notificationInput.isChecked();
    await notificationSwitch.locator("b").click();
    assert.equal(await page.locator(".settings-hub .ec-switch-row input[role=switch]").first().isChecked(),!initial,
      label+"notification label toggles its switch");
    await page.locator(".settings-hub .ec-switch-row").first().locator("b").click();
    assert.equal(await page.locator(".settings-hub .ec-switch-row input[role=switch]").first().isChecked(),initial,
      label+"notification switch restores its original state");

    assert.deepEqual(errors,[],label+"page errors");
    console.log(label+"pop-ups, toasts and notifications passed");
   }finally{await context.close();}
  }
 }finally{
  if(browser)await browser.close();
  await host.close();
 }
})().catch(e=>{console.error(e);process.exit(1);});
