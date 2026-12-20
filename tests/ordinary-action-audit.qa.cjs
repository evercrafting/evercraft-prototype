const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
  const width=+process.env.EVERCRAFT_QA_WIDTH||390;
  const ctx=await browser.newContext({...devices[width>=768?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Local visual inventory");
   await ctx.route("**/*",r=>{
    const req=r.request(),u=new URL(req.url()),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    if(req.method()==="GET"&&u.origin===new URL(host.base).origin)return r.continue();
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")return r.fulfill({status:200,contentType:"application/json",headers:cors,path:path.join(process.cwd(),"data/commander-artwork.json")});
    if(req.method()==="POST"&&u.origin==="https://api.scryfall.com"&&u.pathname==="/cards/collection"){
      const v=req.postDataJSON();return r.fulfill({json:{object:"list",data:[],not_found:v?.identifiers||[]},headers:cors});
    }
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(18000);
   const results=[];
   async function capture(name,root){
    await root.waitFor({state:"visible"});
    const controls=await root.evaluate(el=>{
     const sel='button,select,summary,[role=button],a.ec-action,label.btn';
     return [...el.querySelectorAll(sel)].filter(n=>{
       if(n.closest('.dtile,.row-deck,.recent-deck,.library-cover,.card-art,.directory-card,.cardimg,.presence-indicator,[data-card-id],#dock'))return false;
       const r=n.getBoundingClientRect(),s=getComputedStyle(n);
       return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";
     }).map(n=>{
       const s=getComputedStyle(n),r=n.getBoundingClientRect(),i=n.querySelector("svg"),iRect=i?.getBoundingClientRect();
       return {label:(n.getAttribute("aria-label")||n.innerText||n.getAttribute("title")||"").trim().slice(0,100),cls:typeof n.className==="string"?n.className:"",action:n.getAttribute("data-a"),pressed:n.getAttribute("aria-pressed"),disabled:n.matches(":disabled,[aria-disabled=true]"),bg:s.backgroundColor,stroke:s.borderTopColor,border:s.borderTopWidth,radius:s.borderTopLeftRadius,font:s.fontSize,w:Math.round(r.width),h:Math.round(r.height),icon:iRect?[Math.round(iRect.width),Math.round(iRect.height)]:null}
     });
    });
    const bars=await root.evaluate(el=>[...el.querySelectorAll("hr,[class*=divider],[class*=sep],.library-masthead,.deck-masthead,.dsec-h,.tools,.sheet-chrome")].filter(n=>n.getBoundingClientRect().height>0&&!n.closest('.dtile,.row-deck,.recent-deck,.library-cover,#dock')).map(n=>({cls:n.className,borderTop:getComputedStyle(n).borderTopColor,borderBottom:getComputedStyle(n).borderBottomColor,background:getComputedStyle(n).backgroundColor})).slice(0,40));
    results.push({name,route:page.url().split("#")[1],controls,bars});console.log('AUDIT',JSON.stringify(results.at(-1)));
    const out=process.env.EC_ACTION_AUDIT_SHOTS;if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,width+"-"+name+".png"),scale:"css",animations:"disabled"})}
   }
   const visit=async(hash,selector,name)=>{await page.goto(host.base+hash);await capture(name,page.locator(selector).first())};
   await visit("#/home","main.home-page","home");
   await visit("#/decks","main.decks-screen","library");
   await page.getByRole("button",{name:"New Deck",exact:true}).click();await capture("new-deck",page.locator(".sheet.newdeck"));
   await page.getByRole("button",{name:/^Build from scratch/}).click();await capture("scratch",page.getByRole("dialog",{name:"Build from scratch"}));
   await page.getByRole("dialog",{name:"Build from scratch"}).getByRole("button",{name:"Close",exact:true}).click();
   await page.locator(".sheet.scratch-builder").waitFor({state:"detached"});
   await page.getByRole("button",{name:"New Deck",exact:true}).click();await page.getByRole("button",{name:/^Import Deck/}).click();await capture("import",page.locator(".sheet.import-route-sheet"));
   await page.getByRole("button",{name:"Close Import Deck"}).click();await page.locator(".sheet.import-route-sheet").waitFor({state:"detached"});
   await page.locator('[data-dmore="gisa"]').first().click();await capture("deck-options",page.locator(".deck-options-sheet"));
   await page.keyboard.press("Escape");await page.locator(".deck-options-sheet").waitFor({state:"detached"});
   await visit("#/deck/gisa","main.deck-overview","deck-overview");
   await visit("#/list/gisa","#listmain","decklist");
   await page.getByRole("button",{name:"Decklist options",exact:true}).click();await capture("decklist-options",page.locator(".decklist-option-sheet"));
   await page.keyboard.press("Escape");await page.locator(".decklist-option-sheet").waitFor({state:"detached"});
   await visit("#/tools","main.tools-hub","forge");
   await page.getByRole("link",{name:/Ask a Rules Question/}).click();await capture("rules",page.locator(".tool-workspace-ask"));
   await page.getByText("Check a game situation",{exact:true}).click();await page.getByText("Which trigger resolves first?",{exact:true}).click();await capture("rules-controls",page.locator("#rule-interactions"));
   await visit("#/help","main.help-feedback","help-feedback");
   await visit("#/cards","main.directory-archive","directory-inventory-only");
   await visit("#/cards/commanders","main.directory-archive","discovery-inventory-only");
   await visit("#/new/previews","main.magic-screen","releases-inventory");
   console.log(JSON.stringify({engine:wk?"webkit":"chromium",width,results},null,2));
  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
