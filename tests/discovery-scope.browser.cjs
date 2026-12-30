const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs/promises");
const {execFile}=require('node:child_process'),{promisify}=require("node:util"),{createHash}=require("node:crypto");
const {webkit,chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require(path.join(process.cwd(),"tests/support/local-home-screen.cjs"));
const run=promisify(execFile),memo=new Map();
function realArt(url){
 if(!memo.has(url.href)){
  const file="/tmp/ec-discovery-tools/image-"+createHash("sha256").update(url.href).digest("hex");
  memo.set(url.href,fs.readFile(file).catch(async()=>{
    const {stdout}=await run('curl',['-fsSL','--max-time','8','--max-filesize','2600000',url.href],{encoding:"buffer",maxBuffer:2600000});
    if(stdout.length)await fs.writeFile(file,stdout);
    return stdout;
  }).catch(()=>null));
 }
 return memo.get(url.href);
}
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const server=await serveHomeScreen(()=>process.cwd()),base=new URL(server.base).origin;
 try{
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],reducedMotion:"reduce",serviceWorkers:"block"});
  await useLocalLibrary(context,"Discovery QA",{
    decks:{probe:{id:"probe",name:"Keep my saved deck",cmd:["gandalf-the-white"],cards:{plains:10,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}},
    feed:{alerts:{"precon:nac:merfolk-regiment":true},inboxRead:{"news:inbox":true}}
  });
  await context.route(/^https?:\/\//,async r=>{
   const url=new URL(r.request().url());if(url.origin===base)return r.continue();
   if(url.protocol==="https:"&&["cards.scryfall.io","media.wizards.com"].includes(url.hostname)&&r.request().resourceType()==="image"){
    const body=await realArt(url);if(body?.length)return r.fulfill({body,contentType:url.pathname.endsWith(".webp")?"image/webp":url.pathname.endsWith(".png")?"image/png":"image/jpeg"});
   }
   return r.abort();
  });
  const p=await context.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(30000);
  const shot=async(name)=>{if(process.env.EVERCRAFT_DISCOVERY_SHOTS){
   await fs.mkdir(process.env.EVERCRAFT_DISCOVERY_SHOTS,{recursive:true});
   await p.screenshot({path:path.join(process.env.EVERCRAFT_DISCOVERY_SHOTS,(wk?"webkit-":"chromium-")+name+".png"),timeout:45000});
  }};
  const go=route=>p.evaluate(route=>new Promise(resolve=>{
   const hash="#/"+route;if(location.hash===hash){resolve();return;}
   addEventListener("hashchange",()=>queueMicrotask(resolve),{once:true});location.hash=hash;
  }),route);
  async function check(title,route,wantsPrimary){
    await go(route);await p.getByRole("heading",{name:title,exact:true}).first().waitFor();
    const measure=await p.evaluate(()=>{
      const main=document.querySelector("#app>main.screen");
      const frost=document.querySelector("#app>.primary-header-frost");
      const css=frost&&getComputedStyle(frost);
      return {client:main.clientWidth,actual:main.scrollWidth,body:document.documentElement.scrollWidth,
        vw:window.innerWidth,old:getComputedStyle(document.getElementById("app"),"::before").content,frost:css?.backdropFilter,
        unsafe:[...main.querySelectorAll("h1,input[type=search]")].some(el=>getComputedStyle(el).filter!=="none")};
    });
    assert(measure.actual<=measure.client+2,JSON.stringify({route,...measure}));
    assert(measure.body<=measure.vw+2,JSON.stringify({route,...measure}));
    assert.equal(measure.unsafe,false,JSON.stringify({route,...measure}));
    assert.equal(measure.old,"none");
    if(wantsPrimary)assert.match(measure.frost??"",/blur\(10px\)/);
  }
  await p.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
  const saved=async()=>p.evaluate(()=>{
   const state=JSON.parse(localStorage.ec5);return {deck:state.decks.probe,reminder:state.feed?.alerts?.["precon:nac:merfolk-regiment"]};
  });
  const before=await saved();assert(before.deck);
  await check("Card Directory","cards",true);
  await p.locator('#cq').waitFor();
  await p.getByRole('tab',{name:"Recently Released",exact:true}).waitFor();
  await shot('directory');
  if(process.env.EVERCRAFT_DISCOVERY_CANDIDATE){
    const filters=p.getByRole('button',{name:/Advanced filters/});
    await filters.evaluate(el=>el.click());
    const filterDialog=p.getByRole('dialog',{name:'Advanced filters'});
    await filterDialog.waitFor();
    assert.equal(await p.locator('.primary-header-frost').count(),0);
    for(const label of [/Color identity/,/Card type/,/Mana value/,/Rarity/,/USD price/,/Set code/])
      await filterDialog.getByLabel(label).first().waitFor();
    await filterDialog.getByRole('button',{name:'Close',exact:true}).evaluate(el=>el.click());
    await filterDialog.waitFor({state:'detached'});
    await p.getByRole('tab',{name:'Upcoming Cards',exact:true}).evaluate(el=>el.click());
    const cards=p.locator('.directory-grid .directory-card');
    await cards.first().waitFor();
    assert((await cards.count())>=3);
    const shape=await cards.first().evaluate(el=>{
      const box=el.querySelector('.directory-card-art')?.getBoundingClientRect();
      const grid=el.closest('.directory-grid');
      return {columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,ratio:box?.width/box?.height};
    });
    assert.equal(shape.columns,3);
    assert(shape.ratio>.68&&shape.ratio<.75,JSON.stringify(shape));
    await shot('directory-art');
    const list=p.getByRole('button',{name:'List view',exact:true}),grid=p.getByRole('button',{name:'Grid view',exact:true});
    await list.evaluate(el=>el.click());
    await p.locator('.directory-list .directory-card').first().waitFor();
    await go('home');await go('cards');
    assert.equal(await list.getAttribute('aria-pressed'),'true');
    assert.equal(await p.getByRole('tab',{name:'Upcoming Cards',exact:true}).getAttribute('aria-selected'),'true');
    await grid.evaluate(el=>el.click());
  }
  for(const [route,title] of [["new","Upcoming Sets"],["new/revealed","Recently Revealed"],["new/precons","Commander Precons"],["new/sl","Secret Lair"]]){
    await check("New Releases",route,true);
    await p.getByRole('tab',{name:new RegExp(title,"i")}).first().waitFor();
    if(process.env.EVERCRAFT_DISCOVERY_CANDIDATE&&route==="new"){
      await p.locator(".magic-feature .magic-feature-date time").first().waitFor();
      const manager=p.getByLabel("Release reminders",{exact:true});
      await manager.first().evaluate(el=>el.click());
      await p.getByLabel("Magic release reminders",{exact:true}).waitFor();
      assert(await p.getByLabel("Magic release reminders",{exact:true}).isChecked());
      await manager.first().evaluate(el=>el.click());
    }
    await shot(route.replace("/", "-"));
  }
  await check("Forge","tools",true);
  await go("settings"); await p.waitForFunction(()=>!document.querySelector(".primary-header-frost"),undefined,{polling:32});
  await go("home"); await p.getByRole("heading",{name:"Home",exact:true}).waitFor();
  assert.deepEqual(await saved(),before);
  assert.deepEqual(errors,[]);
  console.log(wk?"WebKit":"Chromium","PASS: discovery entry points and tabs; screen fits mobile; original frost scope, Tools, deck and reminder intact.");
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
