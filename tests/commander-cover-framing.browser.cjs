const assert=require("node:assert/strict");
const {readFileSync,existsSync,mkdirSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const fixtures=[
  {key:"gisa",name:"Ghoulcaller Gisa",slug:"ghoulcaller-gisa-other",id:"909e62fa-4585-495e-812b-5df56af24610",artist:"Miguel Mercado",spec:"gisa-art_crop.jpg",head:[.28,.16,.56,.45]},
  {key:"gisa-karla",name:"Ghoulcaller Gisa (C14)",slug:"ghoulcaller-gisa",id:"bbd9aba4-6db6-417b-8515-5617f0acdc9b",artist:"Karla Ortiz",spec:"gisa-karla-art_crop.jpg",head:[.49,.067,.66,.32]},
  {key:"kaalia",name:"Kaalia of the Vast",slug:"kaalia-of-the-vast",id:"20094a0c-ea67-4c62-811a-5225f70d41f4",artist:"Abigail Larson",spec:"kaalia-art_crop.jpg",local:"img/tiles/kaalia-larson-cover.webp",head:[.65,.22,.88,.56]},
  {key:"venom",name:"Venom, Evil Unleashed",slug:"venom-evil-unleashed",id:"ab3d51a4-40f0-4606-b5f9-2686c12fd54b",artist:"Jesper Ejsing",spec:"venom-art_crop.jpg",head:[.53,.15,.74,.47]},
  {key:"doom",name:"Doctor Doom",slug:"doctor-doom",id:"08b2c1c8-52cd-4c7d-a15a-4703df31dd14",artist:"Leonardo Vincent (Levinky)",spec:"doom-art_crop.jpg"},
  {key:"dragon",name:"Miirym, Sentinel Wyrm",slug:"miirym-sentinel-wyrm",id:"a934590b-5c70-4f07-af67-fbe817a99531",artist:"Kekai Kotaki",spec:"dragon-art_crop.jpg"},
  {key:"nahiri",name:"Nahiri, Forged in Fury",slug:"nahiri-forged-in-fury",id:"90eb0859-d24e-4703-8930-1cd4ac1fb3b6",artist:"Marta Nael",spec:"nahiri-art_crop.jpg",head:[.46,.04,.65,.25]},
  {key:"doom-promo",name:"Doctor Doom, King of Latveria",slug:"doom-promo",id:"91a7f124-79af-45c2-a43d-7004bbda3045",artist:"Jorge Molina",spec:"doom-promo-art_crop.jpg",head:[.45,0,.71,.18]},
  {key:"venom-black",name:"Skithiryx, the Blight Dragon",slug:"venom-black",id:"c47d09a5-a6d2-4bc2-bf65-b32e3c897c49",artist:"Ryan Stegman & JP Mayer",spec:"venom-black-art_crop.jpg",head:[.25,.075,.46,.35]},
  {key:"sephiroth",name:"Sephiroth, Fabled SOLDIER",slug:"sephiroth-fabled-soldier",id:"85eaf5e7-77dc-4842-a70c-ce4ac7f724df",artist:"Wisnu Tan",spec:"sephiroth-art_crop.jpg",head:[.55,.10,.72,.39]},
  {key:"gandalf",name:"Gandalf the White",slug:"gandalf-the-white",id:"61741337-1f9d-42f2-8e79-c7bae436ec59",artist:"Kieran Yanner",spec:"gandalf-art_crop.jpg",local:"img/tiles/gandalf-yanner-cover.webp",head:[.23,.02,.48,.43]},
  {key:"gitrog",name:"The Gitrog Monster",slug:"the-gitrog-monster",id:"b0a2f99c-3ea9-4fea-8524-389959cab4d2",artist:"Stephen Andrade",spec:"gitrog-art_crop.jpg",head:[.22,.14,.86,.59]},
  {key:"emrakul",name:"Emrakul, the Exigent Doom",slug:"emrakul-the-exigent-doom",id:"ee609b68-5c9c-43e0-aff4-eb1bbc8b2911",artist:"Princess Hidir",spec:"emrakul-art_crop.jpg",head:[.34,.11,.68,.53]},
  {key:"dragon-wide",name:"Miirym, Sentinel Wyrm (wide printing)",slug:"miirym-wide",id:"99ad63c7-0686-4f20-bc81-7b06df2bcb4a",artist:"Diego Andrade",spec:"dragon-wide-art_crop.jpg",head:[.64,.10,1,.74]},
  {key:"skith",name:"Skithiryx, the Blight Dragon (Scars of Mirrodin)",slug:"skithiryx-the-blight-dragon",id:"c930c9cc-1b64-4f36-afe2-6bf120a74ce2",artist:"Chippy",spec:"skith-art_crop.jpg",head:[.36,.045,.67,.56]},
  {key:"localtest",name:"Unreviewed monster fixture",slug:"unreviewed-monster",id:"f343da77-3a9a-4d07-bd09-1e217fdb84f3",artist:"Fixture",spec:"nahiri-alt-art_crop.jpg"}
];
const uri=id=>"https://cards.scryfall.io/art_crop/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const visuals=process.env.EVERCRAFT_FRAME_IMAGES;
const viewportOnly=process.env.EVERCRAFT_FRAME_VIEWPORT_ONLY==="1";
const priorGeometry=process.env.EVERCRAFT_FRAME_PREVIOUS==="1";
const tileImage=priorGeometry?" > img.bg":" > .deck-tile-art > img.bg";
const gitrogOriginal="https://cards.scryfall.io/art/front/f/3/f3a659f5-5d09-4095-9974-35277911f4ed.webp";
const coverUri=f=>f.key==="gitrog"?gitrogOriginal:f.local||uri(f.id);
const vector='<svg xmlns="http://www.w3.org/2000/svg" width="626" height="457"><rect width="626" height="457" fill="#202833"/><path d="M400 38L515 79 529 190 569 244 430 265 368 161Z" fill="#eeb32b"/><circle cx="443" cy="109" r="30" fill="#ececec"/><path d="M395 141L475 117 475 160Z" fill="#422444"/></svg>';
async function main(){
  const server=await serveHomeScreen(()=>process.cwd());
  const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await (web?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"]}));
  try{
    const context=await browser.newContext({...devices[process.env.EVERCRAFT_TEST_DEVICE||(web?"iPhone 13":"Pixel 7")],
      ...(viewportOnly?{deviceScaleFactor:1}:{}),serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Framing QA");
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin===new URL(server.base).origin){
        if(url.pathname==="/"||url.pathname==="/index.html"){
          const response=await route.fetch();
          // Prevent all non-local API calls at the document boundary. Only
          // the exact artwork fixtures intercepted below can supply images.
          return route.fulfill({response,headers:{...response.headers(),
            "content-security-policy":"connect-src 'self'; img-src 'self' data: blob: https://cards.scryfall.io; object-src 'none'"}});
        }
        if(url.pathname!=="/app.js")return route.continue();
        const r=await route.fetch(),source=await r.text(),mark="Gn(),markLocalShell()";
        assert.equal(source.split(mark).length,2);
        return route.fulfill({response:r,body:source.replace(mark,"window.framingQA={decks:()=>h.decks,refresh:()=>refreshDecklistCommanderArt()};"+mark)});
      }
      if(url.hostname==="cards.scryfall.io"){
        if(url.href===gitrogOriginal){
          const clean=visuals&&join(visuals,"gitrog-artseries-art.webp");
          if(clean&&existsSync(clean))return route.fulfill({body:readFileSync(clean),contentType:"image/webp",headers:{"Access-Control-Allow-Origin":"*"}});
          return route.fulfill({body:vector,contentType:"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*"}});
        }
        const match=fixtures.find(f=>url.pathname.includes(f.id));
        const spec=url.pathname.startsWith("/normal/")?match?.spec?.replace("-art_crop.jpg","-normal.jpg"):match?.spec;
        const file=spec&&visuals&&join(visuals,spec);
        if(file&&existsSync(file))return route.fulfill({body:readFileSync(file),contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*"}});
        // The default unreviewed fixture exceeds the old readback pixel cap.
        const fixture=match?.key==="localtest"?vector.replace('width="626" height="457"','width="1878" height="1371" viewBox="0 0 626 457"'):vector;
        return route.fulfill({body:fixture,contentType:"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*"}});
      }
      return route.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(45000);
    const capture=async(element,name)=>{
      const out=join(process.env.EVERCRAFT_FRAME_OUTPUT,name+".png");
      if(!viewportOnly)return element.screenshot({path:out});
      const rect=await element.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return {x:Math.max(0,Math.floor(r.left)),y:Math.max(0,Math.floor(r.top)),
          width:Math.min(Math.floor(r.width),innerWidth),height:Math.min(Math.floor(r.height),innerHeight)};
      });
      await page.screenshot({path:out,clip:rect,scale:"css"});
    };
    await page.goto(server.base+"#/help");
    await page.waitForFunction(()=>window.framingQA?.decks().gisa);
    await page.evaluate(rows=>{
      const state=JSON.parse(localStorage.ec5),seed=window.framingQA.decks().gisa,now=Date.now();
      state.decks={};
      rows.forEach((f,i)=>{
        const key="framing-"+f.key;
        // Include a stale art URL for Kaalia and no saved art URL for Gisa; both must use their exact selected printing.
        const stale="https://cards.scryfall.io/art_crop/front/9/0/909e62fa-4585-495e-812b-5df56af24610.jpg";
        const art=f.key==="gisa"?"https://cards.scryfall.io/art_crop/front/2/0/20094a0c-ea67-4c62-811a-5225f70d41f4.jpg":f.key==="kaalia"?stale:
          "https://cards.scryfall.io/art_crop/front/"+f.id[0]+"/"+f.id[1]+"/"+f.id+".jpg";
        state.decks[key]={...seed,name:f.name,id:key,kind:"built",status:"draft",opened:now+90000+(f.key==="gisa-karla"?1:-i),
          cmd:[f.slug],cards:{[f.slug]:1},pr:{[f.slug]:{id:f.id,set:"qa",cn:"1",finish:"nonfoil",artist:f.artist,art}},runs:[],cover:null};
        state.cardDB={...state.cardDB,[f.slug]:{s:f.slug,n:f.name,tl:"Legendary Creature",artist:f.artist,
          ci:["B"],legal:"legal",sid:f.id,set:"QA",cn:"1",usd:0}};
      });
      state.decks["framing-manual"]={...state.decks["framing-gisa"],name:"Manual fixture",id:"framing-manual",opened:now-7,
        cover:{art:"img/ghoulcaller-gisa-art.webp",n:"Manual selection",artist:"Custom credit",x:.18,y:.72,zoom:1.17}};
      state.decks["framing-custom-auto"]={...state.decks["framing-manual"],id:"framing-custom-auto",
        cover:{art:"img/ghoulcaller-gisa-art.webp",n:"Custom selection",artist:"Custom credit"}};
      state.decks["framing-saved-legacy"]={...state.decks["framing-gisa"],name:"Saved legacy crop",id:"framing-saved-legacy",opened:now-8,
        commanderArtCrops:[{key:"front:"+rows[0].id,x:.12,y:-.075,z:1.25}]};
      localStorage.ec5=JSON.stringify(state);
      localStorage.removeItem("evercraft.commander-framing.v7");
    },fixtures);
    const gisa=fixtures.find(f=>f.key==="gisa-karla");
    await page.goto(server.base+"?framing=1#/home");
    const home=page.locator("#dt-framing-gisa-karla > .deck-tile-art > img.bg");
    const credit=/Art by Karla Ortiz/;
    const readFrame=async node=>{
      await node.waitFor({state:"attached"});await node.evaluate(img=>img.decode());
      const image=await node.elementHandle();
      await page.waitForFunction(img=>img.dataset.commanderPainted==="1",image);
      await image.dispose();
      assert.equal(await node.getAttribute("src"),uri(gisa.id));
      const shape=await node.evaluate(img=>{
        const p=img.getBoundingClientRect(),c=img.parentElement.getBoundingClientRect(),eps=2;
        return {coverage:p.left<=c.left+eps&&p.right>=c.right-eps&&p.top<=c.top+eps&&p.bottom>=c.bottom-eps,
          noDistortion:Math.abs(p.width/p.height-img.naturalWidth/img.naturalHeight)<.03,
          filter:getComputedStyle(img).filter,frame:img.dataset.commanderFrame};
      });
      assert(shape.coverage&&shape.noDistortion&&shape.filter==="none",JSON.stringify(shape));
      assert.equal(shape.frame,"front:"+gisa.id);
    };
    await readFrame(home);
    assert.match(await page.locator("#dt-framing-gisa-karla .dt-cr").textContent(),credit);
    assert.equal(await page.locator("#dt-framing-gisa-karla [data-commander-rights]").getAttribute("data-full-attribution"),"Art by Karla Ortiz · © Wizards of the Coast LLC");
    assert.equal(await page.locator(".commander-art-blend").count(),0,"never clone reviewed art for fill");
    await page.goto(server.base+"#/decks");
    await page.locator("#dt-framing-gisa-karla").waitFor();
    await readFrame(page.locator("#dt-framing-gisa-karla > .deck-tile-art > img.bg"));
    // The former unrestricted visuals remain fixtures, but no longer qualify
    // for a visible decorative cover: verify the real tile stays navigable.
    const more=page.getByRole("button",{name:/Show more decks/});
    while(await more.isVisible())await more.click();
    for(const f of fixtures.filter(f=>f!==gisa)){
      const tile=page.locator("#dt-framing-"+f.key);
      assert.equal(await tile.locator(".deck-tile-art img,.dt-card img").count(),0,f.key+" must not show an unreviewed cover");
      assert.equal(await tile.getByRole("link",{name:"Open "+f.name,exact:true}).count(),1);
    }
    const overview=page.locator(".decklist-commander-art > img[data-deck-decoration]");
    await page.goto(server.base+"#/deck/framing-gisa-karla");
    await readFrame(overview);
    assert.match(await page.locator("#decklist-cover-rights").textContent(),credit);
    if(process.env.EVERCRAFT_FRAME_OUTPUT){
      mkdirSync(process.env.EVERCRAFT_FRAME_OUTPUT,{recursive:true});
      await capture(page.locator("#listchrome"),"overview-reviewed-gisa");
    }
    const art=page.locator(".decklist-commander-art > img");
    await page.goto(server.base+"#/list/framing-gisa-karla");
    await readFrame(art);
    assert.match(await page.locator("#decklist-cover-rights").textContent(),credit);
    if(process.env.EVERCRAFT_FRAME_OUTPUT)await capture(page.locator("#listchrome"),"decklist-reviewed-gisa");
    const prior=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
    await page.goto(server.base+"#/deck/framing-manual");
    await page.locator(".decklist-title-text").filter({hasText:"Manual fixture"}).waitFor();
    assert.equal(await overview.count(),0);
    await page.goto(server.base+"#/list/framing-saved-legacy");
    await page.locator(".decklist-title-text").filter({hasText:"Saved legacy crop"}).waitFor();
    assert.equal(await art.count(),0);
    const afterward=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
    assert.deepEqual(afterward["framing-manual"].cover,prior["framing-manual"].cover);
    assert.deepEqual(afterward["framing-saved-legacy"].commanderArtCrops,prior["framing-saved-legacy"].commanderArtCrops);
    assert.deepEqual(errors,[]);
    console.log("Reviewed exact artwork retains full source geometry and credits on all cover surfaces; legacy and unreviewed choices remain saved without rendering.");
  }finally{await browser.close();await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
