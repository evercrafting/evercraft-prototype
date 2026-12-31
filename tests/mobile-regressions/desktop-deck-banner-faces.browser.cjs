const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const F=require("../../commander-framing.js");

// Normalized face boxes measured on the exact illustrations.
const commanders=[
 {id:"adeline",name:"Adeline, Resplendent Cathar",slug:"adeline-resplendent-cathar",
  src:"https://cards.scryfall.io/art/front/1/8/18092f68-b96e-4084-9eba-b240d2195d81.webp",
  frame:{x:.725,y:.4,w:.63,h:.9,z:1,subject:[.475,.075,.925,.775]},face:[.47,.16,.515,.245]},
 {id:"gisa",name:"Ghoulcaller Gisa",slug:"ghoulcaller-gisa",
  src:"https://cards.scryfall.io/art_crop/front/b/b/bbd9aba4-6db6-417b-8515-5617f0acdc9b.jpg",
  frame:{x:.59,y:.31,w:.61,h:.64,z:1.06},face:[.57,.12,.70,.31]},
 {id:"gandalf",name:"Gandalf the White",slug:"gandalf-the-white",
  src:"https://cards.scryfall.io/art_crop/front/e/3/e384c20b-d0c1-4781-9d11-e89e5a6bf3fc.jpg",
  frame:{x:.6,y:.325,w:.6,h:.55,z:1},face:[.48,.11,.55,.25]},
 {id:"kaalia",name:"Kaalia of the Vast",slug:"kaalia-of-the-vast",
  src:"https://cards.scryfall.io/art/front/e/7/e71c8c39-3fbb-4a42-9cf6-b3224f5a56fc.webp",
  frame:{x:.51,y:.4,w:.8,h:.69,z:1},face:[.48,.32,.54,.41]}
];

(async()=>{
 const root=process.cwd(),app=readFileSync(path.join(root,"app.js"),"utf8");
 const start=app.indexOf("function layoutAutomaticCommanderCover("),end=app.indexOf("function paintCommanderFrame(",start);
 assert(start>=0&&end>start);
 const layout=vm.runInNewContext(app.slice(start,end)+";layoutAutomaticCommanderCover");
 for(const c of commanders){
  for(const [options,key] of [
   [{surface:"tile"},F.artKey(c.src)],
   [{surface:"overview"},F.artKey(c.src)],
   [{surface:"decklist",crop:{x:0,y:0,z:1}},F.artKey(c.src)]
  ]){
   const normal=layout(F,key,c.frame,626,457,720,340,options);
   const desktop=layout(F,key,c.frame,626,457,720,340,{...options,desktopDeck:true});
   assert.equal(JSON.stringify(desktop),JSON.stringify(normal),c.name+" preserves manual crops and other artwork surfaces");
  }
  const options={surface:"decklist"};
  const normal=layout(F,F.artKey(c.src),c.frame,626,457,720,340,options);
  const desktop=layout(F,F.artKey(c.src),c.frame,626,457,720,340,{...options,desktopDeck:true});
  assert.equal(desktop.w,normal.w,c.name+" does not enlarge the artwork");
  assert.equal(desktop.h,normal.h,c.name+" preserves the artwork proportions");
  assert(F.fullCoverage(desktop),c.name+" artwork covers the banner");
 }

 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const host=await serveHomeScreen(()=>root);
 let browser;
 try{
  browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
  const decks={};
  for(const c of commanders)decks[c.id]={id:c.id,name:c.name,kind:"built",status:"draft",
   cmd:[c.slug],cards:{[c.slug]:1,swamp:12},pr:{},runs:[],visibility:"private"};
  await useLocalLibrary(context,"Banner QA",{decks});
  await context.addInitScript(rows=>{
   localStorage.setItem("evercraft.commander-framing.v8",JSON.stringify(rows.map(c=>[c.src+"#626x457",c.frame])));
  },commanders);
  const art=readFileSync(path.join(root,"img/ghoulcaller-gisa-art.webp"));
  await context.route("**/*",route=>{
   const url=new URL(route.request().url());
   if(url.origin===new URL(host.base).origin)return route.continue();
   if(url.hostname==="cards.scryfall.io")return route.fulfill({body:art,contentType:"image/webp",
    headers:{"Access-Control-Allow-Origin":"*"}});
   return route.abort();
  });
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(20000);
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(host.base+"#/deck/adeline");

  const snapshot=async c=>page.evaluate(c=>{
   const layer=document.querySelector("#listmain .decklist-commander-art"),img=layer?.querySelector("img[data-commander-frame]");
   const stats=document.querySelector("#decklist-stats"),hero=document.querySelector("#listchrome");
   if(!img||layer.dataset.commanderCoverDeck!==c.id||img.dataset.commanderPainted!=="1"||!stats||!hero)return null;
   const r=e=>{const b=e.getBoundingClientRect();return {left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height}};
   return {src:img.getAttribute("src"),image:r(img),layer:r(layer),stats:r(stats),hero:r(hero)};
  },c);

  for(const c of commanders){
   await page.evaluate(id=>{location.hash="#/deck/"+id},c.id);
   await page.waitForFunction(id=>document.querySelector("#listmain .decklist-commander-art")?.dataset.commanderCoverDeck===id&&
    document.querySelector("#listmain .decklist-commander-art img")?.dataset.commanderPainted==="1",c.id);
   for(const width of [1024,1280,1440,1920,390,1440]){
    await page.setViewportSize({width,height:width===390?844:900});
    await page.waitForFunction(({id,width})=>{
     const layer=document.querySelector("#listmain .decklist-commander-art"),img=layer?.querySelector("img[data-commander-frame]");
     if(!img||layer.dataset.commanderCoverDeck!==id||img.dataset.commanderPainted!=="1"||innerWidth!==width)return false;
     const p=layer.getBoundingClientRect(),i=img.getBoundingClientRect();
     // Wait for the resize observer to apply a crop with the source aspect ratio.
     return p.width>0&&Math.abs(i.width/i.height-626/457)<.002&&
      Math.abs(i.width-Math.max(p.width,p.height*626/457))<1&&
      (width<721?document.querySelector("#listchrome").getBoundingClientRect().width===width:true);
    },{id:c.id,width});
    const v=await snapshot(c);
    assert(v,c.name+" banner is rendered");
    assert.equal(v.src,c.src,c.name+" keeps its approved artwork");
    if(width>=1024){
     const top=v.image.top+c.face[1]*v.image.height,bottom=v.image.top+c.face[3]*v.image.height;
     const left=v.image.left+c.face[0]*v.image.width,right=v.image.left+c.face[2]*v.image.width;
     const label=c.name+" at "+width+" px: "+JSON.stringify({top,bottom,layer:v.layer,stats:v.stats});
     assert(top>=v.layer.top-.5,label+" face top is visible");
     assert(bottom<=v.stats.top+.5,label+" face is above the stats");
     assert(left>=v.layer.left-.5&&right<=v.layer.right+.5,label+" face is horizontally visible");
    }else{
     assert(Math.abs(v.hero.height-340)>1,c.name+" phone portrait banner retains its own height");
    }
    assert(v.image.left<=v.layer.left+.5&&v.image.top<=v.layer.top+.5&&
     v.image.right>=v.layer.right-.5&&v.image.bottom>=v.layer.bottom-.5,c.name+" fills "+width+" px banner");
   }
  }
  assert.deepEqual(errors,[]);
  console.log((wk?"webkit":"chromium")+" desktop deck banner keeps commander faces above the stats");
 }finally{
  if(browser)await browser.close();
  await host.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1});
