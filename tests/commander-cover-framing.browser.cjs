const assert=require("node:assert/strict");
const {readFileSync,existsSync,mkdirSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const fixtures=[
  {key:"gisa",name:"Ghoulcaller Gisa",slug:"ghoulcaller-gisa",id:"909e62fa-4585-495e-812b-5df56af24610",artist:"Miguel Mercado",spec:"gisa-0.jpg"},
  {key:"kaalia",name:"Kaalia of the Vast",slug:"kaalia-of-the-vast",id:"20094a0c-ea67-4c62-811a-5225f70d41f4",artist:"Abigail Larson",local:"img/tiles/kaalia-larson-cover.webp"},
  {key:"venom",name:"Venom, Evil Unleashed",slug:"venom-evil-unleashed",id:"ab3d51a4-40f0-4606-b5f9-2686c12fd54b",artist:"Jesper Ejsing",spec:"venom-3.jpg"},
  {key:"doom",name:"Doctor Doom",slug:"doctor-doom",id:"08b2c1c8-52cd-4c7d-a15a-4703df31dd14",artist:"Leonardo Vincent (Levinky)",spec:"doom-6.jpg"},
  {key:"dragon",name:"Miirym, Sentinel Wyrm",slug:"miirym-sentinel-wyrm",id:"a934590b-5c70-4f07-af67-fbe817a99531",artist:"Kekai Kotaki",spec:"dragon-2.jpg"},
  {key:"localtest",name:"Unreviewed monster fixture",slug:"unreviewed-monster",id:"f343da77-3a9a-4d07-bd09-1e217fdb84f3",artist:"Fixture",spec:"monster-0.jpg"}
];
const uri=id=>"https://cards.scryfall.io/art_crop/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const visuals=process.env.EVERCRAFT_FRAME_IMAGES;
const vector='<svg xmlns="http://www.w3.org/2000/svg" width="626" height="457"><rect width="626" height="457" fill="#202833"/><path d="M400 38L515 79 529 190 569 244 430 265 368 161Z" fill="#eeb32b"/><circle cx="443" cy="109" r="30" fill="#ececec"/><path d="M395 141L475 117 475 160Z" fill="#422444"/></svg>';
async function main(){
  const server=await serveHomeScreen(()=>process.cwd());
  const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await (web?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...devices[process.env.EVERCRAFT_TEST_DEVICE||(web?"iPhone 13":"Pixel 7")],serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Framing QA");
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin===new URL(server.base).origin){
        if(url.pathname!=="/app.js")return route.continue();
        const r=await route.fetch(),source=await r.text(),mark="Gn(),markLocalShell()";
        assert.equal(source.split(mark).length,2);
        return route.fulfill({response:r,body:source.replace(mark,"window.framingQA={decks:()=>h.decks};"+mark)});
      }
      if(url.hostname==="cards.scryfall.io"){
        const match=fixtures.find(f=>url.pathname.includes(f.id));
        const file=match?.spec&&visuals&&join(visuals,match.spec);
        if(file&&existsSync(file))return route.fulfill({body:readFileSync(file),contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*"}});
        return route.fulfill({body:vector,contentType:"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*"}});
      }
      return route.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.goto(server.base+"#/help");
    await page.waitForFunction(()=>window.framingQA?.decks().gisa);
    await page.evaluate(rows=>{
      const state=JSON.parse(localStorage.ec5),seed=window.framingQA.decks().gisa,now=Date.now();
      state.decks={};
      rows.forEach((f,i)=>{
        const key="framing-"+f.key;
        // Include a stale art URL for Kaalia and no saved art URL for Gisa; both must use their exact selected printing.
        const stale="https://cards.scryfall.io/art_crop/front/9/0/909e62fa-4585-495e-812b-5df56af24610.jpg";
        const art=f.key==="gisa"?undefined:f.key==="kaalia"?stale:
          "https://cards.scryfall.io/art_crop/front/"+f.id[0]+"/"+f.id[1]+"/"+f.id+".jpg";
        state.decks[key]={...seed,name:f.name,id:key,kind:"built",status:"draft",opened:now+90000-i,
          cmd:[f.slug],cards:{[f.slug]:1},pr:{[f.slug]:{id:f.id,set:"qa",cn:"1",finish:"nonfoil",artist:f.artist,art}},runs:[],cover:null};
        state.cardDB={...state.cardDB,[f.slug]:{s:f.slug,n:f.name,tl:"Legendary Creature",artist:f.artist,
          ci:["B"],legal:"legal",sid:f.id,set:"QA",cn:"1",usd:0}};
      });
      state.decks["framing-manual"]={...state.decks["framing-gisa"],name:"Manual fixture",id:"framing-manual",opened:now-7,
        cover:{art:"img/ghoulcaller-gisa-art.webp",n:"Manual selection",artist:"Custom credit",x:.18,y:.72,zoom:1.17}};
      localStorage.ec5=JSON.stringify(state);
      localStorage.removeItem("evercraft.commander-framing.v1");
    },fixtures);
    await page.goto(server.base+"?framing=1#/home");
    const home=page.locator("#dt-framing-gisa > img.bg");
    await home.waitFor();
    await home.evaluate(img=>img.decode());
    assert.match(await home.getAttribute("src"),new RegExp(fixtures[0].id));
    const homePos=await home.evaluate(img=>img.style.left);
    assert(homePos,"the Home cover applies framing after image decode");
    await page.evaluate(()=>location.hash="#/decks");
    await page.locator("#dlist").waitFor();
    const geometry={};
    for(const f of fixtures.slice(0,5)){
      const tile=page.locator("#dt-framing-"+f.key);
      await tile.scrollIntoViewIfNeeded();
      const pic=tile.locator(":scope > img.bg");
      await page.waitForFunction(id=>document.querySelector("#dt-framing-"+id+" > img.bg")?.style.objectFit==="fill",f.key);
      assert.equal(await tile.locator(".chip.draft").count(),1);
      assert.match(await tile.locator(".dt-cr").textContent(),new RegExp(f.artist.replace(/[()]/g,"\\$&")));
      const image=await pic.getAttribute("src");
      const foreground=await tile.locator(".dt-card img").getAttribute("src");
      if(f.key==="kaalia")assert.equal(foreground,"img/tiles/kaalia-larson-card.webp");
      else assert(foreground.includes(f.id),"the corner card also uses the selected printing");
      if(f.local)assert.equal(image,f.local);
      else assert.equal(image,uri(f.id));
      const fit=await pic.evaluate(img=>{
        const frame=window.ECCommanderFraming.explicitFrame(img.dataset.commanderFrame);
        const p=img.getBoundingClientRect(),c=img.parentElement.getBoundingClientRect();
        return {x:(p.x+frame.x*p.width-c.x)/c.width,y:(p.y+frame.y*p.height-c.y)/c.height,
          covers:p.left<=c.left+2&&p.right>=c.right-2&&p.top<=c.top+2&&p.bottom>=c.bottom-2,
          width:img.style.width,top:img.style.top};
      });
      assert(fit.covers&&fit.x>.14&&fit.x<.86&&fit.y>.07&&fit.y<.68,JSON.stringify([f.key,fit]));
      geometry[f.key]=fit;
      if(process.env.EVERCRAFT_FRAME_OUTPUT){
        mkdirSync(process.env.EVERCRAFT_FRAME_OUTPUT,{recursive:true});
        await tile.screenshot({path:join(process.env.EVERCRAFT_FRAME_OUTPUT,f.key+".png")});
      }
    }
    const generic=page.locator("#dt-framing-localtest > img.bg");
    await generic.scrollIntoViewIfNeeded();
    await page.waitForFunction(id=>{
      const p=document.querySelector("#dt-framing-localtest > img.bg");
      return p?.style.objectFit==="fill"&&JSON.parse(localStorage.getItem("evercraft.commander-framing.v1")||"[]").some(([key])=>key.includes(id));
    },fixtures.at(-1).id);
    const cached=await page.evaluate(()=>localStorage.getItem("evercraft.commander-framing.v1"));
    console.log("Automatic fallback snapshot:",cached);
    const manual=page.locator("#dt-framing-manual > img.bg");
    await manual.scrollIntoViewIfNeeded();
    assert.equal(await manual.getAttribute("data-commander-frame"),null);
    assert.equal(await manual.getAttribute("style"),null);
    assert.equal(await manual.getAttribute("src"),"img/ghoulcaller-gisa-art.webp");
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-manual"].cover.zoom),1.17);
    await page.reload();
    await generic.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector("#dt-framing-localtest > img.bg")?.style.objectFit==="fill");
    assert.equal(await page.evaluate(()=>localStorage.getItem("evercraft.commander-framing.v1")),cached);
    assert.deepEqual(errors,[]);
    console.log("Exact Gisa, Kaalia, Venom, Doctor Doom and Miirym covers; Home/Decks, drafts, manual covers, deterministic crop cache and reload passed.",JSON.stringify(geometry));
  }finally{await browser.close();await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
