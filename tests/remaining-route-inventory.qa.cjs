const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",width=+process.env.EVERCRAFT_QA_WIDTH||390;
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[width>=768?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Remaining UI inventory fixture");
   await ctx.route("**/*",r=>{
    const req=r.request(),u=new URL(req.url()),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    if(req.method()==="GET"&&u.origin===new URL(host.base).origin)return r.continue();
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")return r.fulfill({status:200,contentType:"application/json",headers:cors,path:path.join(process.cwd(),"data/commander-artwork.json")});
    if(req.method()==="POST"&&u.origin==="https://api.scryfall.com"&&u.pathname==="/cards/collection"){const v=req.postDataJSON();return r.fulfill({json:{object:"list",data:[],not_found:v?.identifiers||[]},headers:cors})}
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(12000);const errors=[];page.on("pageerror",e=>errors.push({route:page.url(),error:e.message}));
   const out=process.env.EC_REMAINING_AUDIT_SHOTS;const result=[];
   async function capture(name,root,requested){
    await root.waitFor({state:"visible"});await page.evaluate(()=>document.fonts.ready);
    const info=await root.evaluate(el=>{
     const selector='button,a[href],select,summary,input:not([type=hidden],[type=file]),textarea,label.btn,[role=button]';
     const controls=[...el.querySelectorAll(selector)].filter(n=>{
      if(n.closest(".cardimg,.gc,.dtile,.library-cover,.presence-indicator,#dock,[data-card-id]"))return false;
      const closed=n.closest('details:not([open])');if(closed&&!n.closest('summary'))return false;
      const r=n.getBoundingClientRect(),s=getComputedStyle(n);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";
     }).slice(0,110).map(n=>{
      const s=getComputedStyle(n),r=n.getBoundingClientRect(),i=n.querySelector("svg")?.getBoundingClientRect();
      return {label:(n.getAttribute("aria-label")||n.innerText||n.getAttribute("placeholder")||n.getAttribute("title")||"").trim().slice(0,100),hook:typeof n.className==="string"?n.className:"",action:n.getAttribute("data-a"),id:n.id,tag:n.tagName,pressed:n.getAttribute("aria-pressed"),disabled:n.matches(":disabled,[aria-disabled=true]"),bg:s.backgroundColor,border:[s.borderTopWidth,s.borderTopColor,s.borderBottomWidth,s.borderBottomColor],radius:s.borderTopLeftRadius,font:s.fontSize,w:Math.round(r.width),h:Math.round(r.height),icon:i?[Math.round(i.width),Math.round(i.height)]:null}
     });
     return {head:[...el.querySelectorAll("h1,h2,h3")].map(n=>n.innerText).filter(Boolean).slice(0,12),classes:el.className,controls,overflow:el.scrollWidth>el.clientWidth+1,scrollHeight:el.scrollHeight,height:el.clientHeight};
    });
    result.push({name,requested,actual:new URL(page.url()).hash,...info});
    if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,width+"-"+name+".png"),scale:"css",animations:"disabled"});
      const more=await root.evaluate(el=>{if(el.scrollHeight>el.clientHeight+70){el.scrollTop=Math.min(el.scrollHeight-el.clientHeight,el.clientHeight*.8);return true}return false});
      if(more){await page.screenshot({path:path.join(out,width+"-"+name+"-lower.png"),scale:"css",animations:"disabled"});await root.evaluate(el=>el.scrollTop=0)}
    }
   }
   const nav=async(hash,name)=>{try{await page.goto(host.base+hash);await capture(name,page.locator("#app > main.screen, #app > main").first(),hash)}catch(e){result.push({name,requested:hash,actual:new URL(page.url()).hash,unobserved:e.message.slice(0,300)})}};
   await nav("#/home","home-before-global-menus");
   const menu=page.getByRole("button",{name:"Open menu",exact:true});if(await menu.count()){await menu.click();const dialog=page.getByRole("dialog").filter({has:page.getByRole("button",{name:"Close menu"})});await capture("global-menu",dialog,locationSafe());await page.getByRole("button",{name:"Close menu",exact:true}).click()}
   function locationSafe(){return new URL(page.url()).hash}
   await nav("#/home","home-before-notifications");
   const bell=page.getByRole("button",{name:"Notifications",exact:true});if(await bell.count()){await bell.click();const panel=page.locator(".notification-sheet");try{await capture("notification-overlay-inventory",panel,locationSafe());await page.keyboard.press("Escape")}catch(e){result.push({name:"notification-overlay",unobserved:e.message.slice(0,300)})}}
   for(const [route,name] of [
     ["#/settings","settings"],["#/settings/account","settings-account"],["#/settings/privacy","settings-privacy"],
     ["#/settings/notifications","settings-notifications"],["#/settings/deck","settings-deck"],
     ["#/settings/experience","settings-experience"],["#/settings/recovery","settings-recovery"],
     ["#/settings/resources","settings-resources"],["#/settings/about","settings-about"],
     ["#/profile","profile-inventory-only"],["#/profile/edit","profile-editor-inventory-only"],
     ["#/analysis/gisa","analysis-inventory-only"],["#/upgrades/gisa","upgrades"],["#/play/gisa","playtest"],
     ["#/guide/brackets","brackets-guide-inventory-only"],["#/guide/score","score-guide"],
     ["#/tools/stack","forge-stack"],["#/new/printings","new-printings-inventory"],["#/new/precons","new-precons-inventory"],
     ["#/account-friends","protected-social-access-inventory"]
   ])await nav(route,name);
   console.log(JSON.stringify({engine:wk?"webkit":"chromium",width,result,errors},null,2));
   // This is an observation-only run, not a feature acceptance test.
   assert(result.length>=20);
  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
