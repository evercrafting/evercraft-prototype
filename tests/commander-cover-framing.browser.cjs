const assert=require("node:assert/strict");
const {readFileSync,existsSync,mkdirSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const fixtures=[
  {key:"gisa",name:"Ghoulcaller Gisa",slug:"ghoulcaller-gisa",id:"909e62fa-4585-495e-812b-5df56af24610",artist:"Miguel Mercado",spec:"gisa-art_crop.jpg",head:[.28,.16,.56,.45]},
  {key:"gisa-karla",name:"Ghoulcaller Gisa (C14)",slug:"ghoulcaller-gisa-karla",id:"bbd9aba4-6db6-417b-8515-5617f0acdc9b",artist:"Karla Ortiz",spec:"gisa-karla-art_crop.jpg",head:[.49,.067,.66,.32]},
  {key:"kaalia",name:"Kaalia of the Vast",slug:"kaalia-of-the-vast",id:"20094a0c-ea67-4c62-811a-5225f70d41f4",artist:"Abigail Larson",local:"img/tiles/kaalia-larson-cover.webp",head:[.65,.22,.88,.56]},
  {key:"venom",name:"Venom, Evil Unleashed",slug:"venom-evil-unleashed",id:"ab3d51a4-40f0-4606-b5f9-2686c12fd54b",artist:"Jesper Ejsing",spec:"venom-art_crop.jpg"},
  {key:"doom",name:"Doctor Doom",slug:"doctor-doom",id:"08b2c1c8-52cd-4c7d-a15a-4703df31dd14",artist:"Leonardo Vincent (Levinky)",spec:"doom-art_crop.jpg"},
  {key:"dragon",name:"Miirym, Sentinel Wyrm",slug:"miirym-sentinel-wyrm",id:"a934590b-5c70-4f07-af67-fbe817a99531",artist:"Kekai Kotaki",spec:"dragon-art_crop.jpg"},
  {key:"nahiri",name:"Nahiri, Forged in Fury",slug:"nahiri-forged-in-fury",id:"90eb0859-d24e-4703-8930-1cd4ac1fb3b6",artist:"Marta Nael",spec:"nahiri-art_crop.jpg",head:[.46,.04,.65,.25]},
  {key:"doom-promo",name:"Doctor Doom, King of Latveria",slug:"doom-promo",id:"91a7f124-79af-45c2-a43d-7004bbda3045",artist:"Jorge Molina",spec:"doom-promo-art_crop.jpg",head:[.45,0,.71,.18]},
  {key:"venom-black",name:"Skithiryx, the Blight Dragon",slug:"venom-black",id:"c47d09a5-a6d2-4bc2-bf65-b32e3c897c49",artist:"Ryan Stegman & JP Mayer",spec:"venom-black-art_crop.jpg",head:[.25,.03,.46,.35]},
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
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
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
    page.setDefaultTimeout(24000);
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
        state.decks[key]={...seed,name:f.name,id:key,kind:"built",status:"draft",opened:now+90000-i,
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
    await page.goto(server.base+"?framing=1#/home");
    const home=page.locator("#dt-framing-gisa"+tileImage);
    await home.waitFor();
    await home.evaluate(img=>img.decode());
    assert.match(await home.getAttribute("src"),new RegExp(fixtures[0].id));
    await page.waitForFunction(selector=>!!document.querySelector(selector)?.style.left,"#dt-framing-gisa"+tileImage);
    const homePos=await home.evaluate(img=>img.style.left);
    assert(homePos,"the Home cover applies framing after image decode");
    const coverage=img=>{
      const p=img.getBoundingClientRect(),c=img.parentElement.getBoundingClientRect(),e=2;
      const crop=window.ECCommanderFraming.sourceWindow(img.dataset.commanderFrame,img.naturalWidth,img.naturalHeight)||[0,0,1,1];
      const rotated=window.ECCommanderFraming.rotation(img.dataset.commanderFrame);
      const aspect=rotated?img.naturalHeight/img.naturalWidth:img.naturalWidth/img.naturalHeight;
      const filled=p.left+p.width*crop[0]<=c.left+e&&p.left+p.width*crop[2]>=c.right-e&&
        p.top+p.height*crop[1]<=c.top+e&&p.top+p.height*crop[3]>=c.bottom-e;
      return filled&&Math.abs(p.width/p.height-aspect)<.03&&getComputedStyle(img).filter==="none";

    };
    assert(await home.evaluate(coverage));
    assert.equal(await page.locator(".commander-art-blend").count(),0,"the selected illustration is never cloned");
    const recent=page.locator("#recent-framing-nahiri img[data-commander-frame]");
    if(await recent.count()){
      await recent.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await page.waitForFunction(()=>!!document.querySelector("#recent-framing-nahiri img")?.style.objectFit);
      assert.match(await recent.getAttribute("src"),new RegExp(fixtures.find(f=>f.key==="nahiri").id));
    }
    await page.evaluate(()=>location.hash="#/decks");
    await page.locator("#dlist").waitFor();
    const geometry={};
    for(const f of fixtures.slice(0,-1).filter(f=>!viewportOnly||["gisa","gisa-karla","kaalia","gandalf","doom-promo","sephiroth","nahiri"].includes(f.key))){
      const tile=page.locator("#dt-framing-"+f.key);
      await tile.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      const pic=tile.locator(":scope"+tileImage);
      await page.waitForFunction(selector=>document.querySelector(selector)?.style.objectFit==="fill","#dt-framing-"+f.key+tileImage);
      assert.equal(await tile.locator(".chip.draft").count(),1);
      assert(await tile.locator(".dt-cr").isVisible(),"credit is visible");
      assert.match(await tile.locator(".dt-cr").textContent(),new RegExp(f.artist.replace(/[()]/g,"\\$&")));
      const image=await pic.getAttribute("src");
      const foreground=await tile.locator(".dt-card img").getAttribute("src");
      if(f.local)assert.equal(foreground,f.local.replace("-cover","-card"));
      else assert(foreground.includes(f.id),"the corner card also uses the selected printing: "+f.key+" "+foreground);
      assert.equal(image,coverUri(f));
      const fit=await pic.evaluate((img,head)=>{
        const frame=window.ECCommanderFraming.explicitFrame(img.dataset.commanderFrame);
        const p=img.getBoundingClientRect(),c=img.parentElement.getBoundingClientRect();
        const inside=!head||(p.x+head[0]*p.width>=c.left-1&&p.x+head[2]*p.width<=c.right+1&&
          p.y+head[1]*p.height>=c.top-1&&p.y+head[3]*p.height<=c.bottom+1);
        return {inside,topSafe:p.top>=c.top-1,x:(p.x+frame.x*p.width-c.x)/c.width,y:(p.y+frame.y*p.height-c.y)/c.height,
          covers:p.left<=c.left+2&&p.right>=c.right-2&&p.top<=c.top+2&&p.bottom>=c.bottom-2,
          width:img.style.width,top:img.style.top};
      },f.head);
      assert(await pic.evaluate(coverage));
      assert(fit.x>.06&&fit.x<.96&&fit.y>=0&&fit.y<.88,JSON.stringify([f.key,fit]));
      geometry[f.key]=fit;
      if(process.env.EVERCRAFT_FRAME_OUTPUT){
        mkdirSync(process.env.EVERCRAFT_FRAME_OUTPUT,{recursive:true});
        await capture(tile,f.key);
      }
    }
    async function inspectSurface(route,selector,f){
      await page.evaluate(hash=>location.hash=hash,route);
      const img=page.locator(selector);
      await img.waitFor({state:"attached"});
      await page.waitForFunction(selector=>document.querySelector(selector)?.style.objectFit==="fill",selector);
      assert.equal(await img.getAttribute("src"),coverUri(f),"full deck view uses the exact source");
      assert(await img.evaluate(coverage),"art must fill every viewport edge");
      const head=await img.evaluate((img,bounds)=>{
        bounds=window.ECCommanderFraming.explicitFrame(img.dataset.commanderFrame)?.head||bounds;
        const frame=img.getBoundingClientRect(),target=img.parentElement.getBoundingClientRect();
        return {top:frame.top+frame.height*bounds[1]-target.top,
          end:target.bottom-(frame.top+frame.height*bounds[3]),
          canFitX:(bounds[2]-bounds[0])*frame.width<=target.width,canFitY:(bounds[3]-bounds[1])*frame.height<=target.height,
          left:frame.left+frame.width*bounds[0]-target.left,
          right:target.right-(frame.left+frame.width*bounds[2]),
          transform:getComputedStyle(img).transform};
      },f.head);
      assert((!head.canFitY||head.top>=-2&&head.end>=-2)&&(!head.canFitX||head.left>=-2&&head.right>=-2),JSON.stringify({route,head}));
      if(f.key==="gitrog")assert.notEqual(head.transform,"none");else assert.equal(head.transform,"none");
      return img;
    }
    const keySet=["nahiri","doom-promo","gandalf","dragon-wide","gisa","gisa-karla","sephiroth","kaalia"];
    for(const f of fixtures.filter(f=>f.head&&(!viewportOnly||keySet.includes(f.key)))){
      await inspectSurface("#/deck/framing-"+f.key,"#heroart",f);
      if(!priorGeometry&&["nahiri","doom-promo","gandalf","gisa","gisa-karla","sephiroth","kaalia"].includes(f.key)){
        const metrics=await page.locator("#heroart").evaluate(img=>{
          const p=img.getBoundingClientRect(),a=img.parentElement.getBoundingClientRect();
          const fore=document.querySelector(".lay-in").getBoundingClientRect();
          return {widthPortion:a.width/p.width,heightPortion:a.height/p.height,overlay:fore.top-a.top,
            gradient:getComputedStyle(img.parentElement,"::after").backgroundImage,
            mask:getComputedStyle(img).maskImage};
        });
        assert(metrics.widthPortion>=.97&&metrics.heightPortion>=.97,
          f.key+" holds essentially the full source composition: "+JSON.stringify(metrics));
        assert(metrics.overlay>0&&metrics.mask==="none"&&metrics.gradient.includes("linear-gradient"),JSON.stringify(metrics));
      }
      if(process.env.EVERCRAFT_FRAME_OUTPUT&&["nahiri","doom-promo","gandalf","dragon-wide","gisa","gisa-karla","sephiroth","kaalia"].includes(f.key))
        await capture(page.locator(".deck-overview > .lay"),"overview-"+f.key);
      await inspectSurface("#/list/framing-"+f.key,".decklist-commander-art > img",f);
      if(process.env.EVERCRAFT_FRAME_OUTPUT&&["nahiri","doom-promo","gandalf","dragon-wide","gisa","gisa-karla","sephiroth","kaalia"].includes(f.key))
        await capture(page.locator("#listchrome"),"decklist-"+f.key);
    }
    if(viewportOnly){console.log("Exact-art visual matrix passed",JSON.stringify(geometry));return;}
    // A substitute rendition has different geometry. Never apply or overwrite
    // the composition saved for the clean painting, even if its URL fails.
    const gitrog=fixtures.find(f=>f.key==="gitrog");
    const storedCrop=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-gitrog"].commanderArtCrops);
    const openGitrogEditor=async()=>{
      await page.getByRole("button",{name:"Choose deck artwork"}).click();
      await page.getByRole("button",{name:"Adjust framing"}).click();
      await page.waitForFunction(()=>document.querySelector(".cover-framing-preview > img")?.dataset.commanderPainted==="1");
      return page.locator(".cover-framing-preview");
    };
    await inspectSurface("#/deck/framing-gitrog","#heroart",gitrog);
    const cleanEditor=await openGitrogEditor();
    await page.waitForFunction(()=>!document.querySelector("[data-frame-save]")?.disabled);
    await cleanEditor.press("+");
    await cleanEditor.press("+");
    await cleanEditor.press("End");
    await cleanEditor.press("ArrowLeft");
    await page.getByRole("button",{name:"Save",exact:true}).click();
    const cleanCrop=await storedCrop();
    assert(cleanCrop[0].z>1.2);
    await page.route(gitrogOriginal,route=>route.abort());
    await page.goto(server.base+"?offline-art=1#/deck/framing-gitrog");
    await page.waitForFunction(()=>document.querySelector("#heroart")?.dataset.commanderPainted==="1");
    const fallback=page.locator("#heroart");
    assert.equal(await fallback.getAttribute("src"),uri(gitrog.id));
    assert(await fallback.evaluate(coverage),"title-free catalog fallback still fills");
    const fallbackEditor=await openGitrogEditor();
    await fallbackEditor.press("+");
    await fallbackEditor.press("End");
    const fallbackReset=page.getByRole("button",{name:"Reset",exact:true});
    const resetEnabled=await fallbackReset.isEnabled();
    if(resetEnabled)await fallbackReset.click();
    else assert.match(await page.locator(".cover-framing-error").textContent(),/saved framing is unchanged/);
    const fallbackSave=page.getByRole("button",{name:"Save",exact:true});
    const fallbackFacts={cover:await fallback.getAttribute("data-commander-crop"),
      preview:await fallbackEditor.locator(":scope > img").getAttribute("data-commander-crop"),saveEnabled:await fallbackSave.isEnabled(),resetEnabled};
    if(fallbackFacts.saveEnabled)await fallbackSave.click();
    else await page.getByRole("button",{name:"Cancel",exact:true}).click();
    assert.deepEqual(await storedCrop(),cleanCrop,JSON.stringify(fallbackFacts));
    assert.deepEqual(fallbackFacts,{cover:null,preview:null,saveEnabled:false,resetEnabled:false});
    await page.unroute(gitrogOriginal);
    await page.goto(server.base+"?recovered-art=1#/deck/framing-gitrog");
    await page.waitForFunction(()=>document.querySelector("#heroart")?.dataset.commanderPainted==="1");
    assert.equal(await fallback.getAttribute("src"),gitrogOriginal);
    assert.equal(await fallback.getAttribute("data-commander-crop"),[cleanCrop[0].x,cleanCrop[0].y,cleanCrop[0].z,0].join(","));
    assert(await fallback.evaluate(coverage));
    assert.deepEqual(await storedCrop(),cleanCrop);
    const venom=fixtures.find(f=>f.key==="venom-black");
    await inspectSurface("#/deck/framing-venom-black","#heroart",venom);
    await page.getByRole("button",{name:"Choose deck artwork"}).click();
    const thumb=page.locator(".cover-choice-image > img");
    await page.waitForFunction(()=>document.querySelector(".cover-choice-image > img")?.dataset.commanderPainted==="1");
    assert(await thumb.evaluate(coverage));
    await page.getByRole("button",{name:"Adjust framing"}).click();
    const editor=page.locator(".cover-framing-preview"),venomImg=editor.locator(":scope > img");
    await page.waitForFunction(()=>!document.querySelector("[data-frame-save]")?.disabled);
    const readLimits=img=>{
      const p=img.getBoundingClientRect(),c=img.parentElement.getBoundingClientRect();
      const start=ECCommanderFraming.sourceWindow(img.dataset.commanderFrame,img.naturalWidth,img.naturalHeight)[1];
      return [p.top+p.height*start-c.top,p.bottom-c.bottom];
    };
    assert(await venomImg.evaluate(coverage));
    const p=await editor.boundingBox(),centerX=p.x+p.width/2,centerY=p.y+p.height/2;
    await editor.focus();
    for(let i=0;i<7;i++)await editor.press("+");
    await page.waitForFunction(()=>Number(document.querySelector(".cover-framing-preview > img")?.dataset.commanderCrop?.split(",")[2])>2);
    // Real touch pan in Chromium, pointer/mouse pan in WebKit; repeat in both
    // directions so endpoints remain reachable after hitting the opposite bound.
    const cdp=web?null:await context.newCDPSession(page);
    const pan=async(dy)=>{
      if(cdp){
        const send=(type,points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points});
        await send("touchStart",[{x:centerX,y:centerY-dy/2,id:11}]);
        await send("touchMove",[{x:centerX,y:centerY+dy/2,id:11}]);await send("touchEnd",[]);
      }else{
        await editor.evaluate((view,{x,y,d})=>{
          const fire=(type,clientY)=>view.dispatchEvent(new PointerEvent(type,{pointerId:11,pointerType:"touch",clientX:x,clientY,bubbles:true,cancelable:true}));
          fire("pointerdown",y-d/2);fire("pointermove",y+d/2);fire("pointerup",y+d/2);
        },{x:centerX,y:centerY,d:dy});
      }
    };
    async function atEdge(direction,delta){
      for(let i=0;i<6;i++)await pan(delta);
      await page.evaluate(()=>new Promise(requestAnimationFrame));
      const edges=await venomImg.evaluate(readLimits);
      assert(Math.abs(edges[direction])<2,JSON.stringify({direction,edges}));
      assert(await venomImg.evaluate(coverage));
      const r=await venomImg.boundingBox();
      assert(r.height>160);
    }
    await atEdge(0,120);await atEdge(1,-120);await atEdge(0,120);
    if(process.env.EVERCRAFT_FRAME_OUTPUT)await page.locator(".cover-framing-sheet").screenshot({path:join(process.env.EVERCRAFT_FRAME_OUTPUT,"editor-venom-real-top.png")});
    await page.getByRole("button",{name:"Reset",exact:true}).click();
    await page.waitForFunction(()=>!document.querySelector(".cover-framing-preview > img")?.dataset.commanderCrop);
    assert(await venomImg.evaluate(coverage));
    if(process.env.EVERCRAFT_FRAME_OUTPUT)await page.locator(".cover-framing-sheet").screenshot({path:join(process.env.EVERCRAFT_FRAME_OUTPUT,"editor-venom-reset.png")});
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    await page.locator(".cover-framing-sheet").waitFor({state:"detached"});
    const promo=fixtures.find(f=>f.key==="doom-promo");
    await inspectSurface("#/deck/framing-doom-promo","#heroart",promo);
    await page.getByRole("button",{name:"Choose deck artwork"}).click();
    await page.getByRole("button",{name:"Adjust framing"}).click();
    const doomPreview=page.locator(".cover-framing-preview > img");
    await page.waitForFunction(()=>!document.querySelector("[data-frame-save]")?.disabled);
    assert.equal(await doomPreview.getAttribute("src"),uri(promo.id),"editor loads exact original art-only bytes, not a tile or card scan");
    assert(await doomPreview.evaluate(coverage));
    assert(parseFloat(await doomPreview.evaluate(img=>img.style.top))>=-.01,"the available top of Doom’s hood is not additionally clipped");
    if(process.env.EVERCRAFT_FRAME_OUTPUT)await page.locator(".cover-framing-sheet").screenshot({path:join(process.env.EVERCRAFT_FRAME_OUTPUT,"editor-doom-original.png")});
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    await page.locator(".cover-framing-sheet").waitFor({state:"detached"});
    const nahiri=fixtures.find(f=>f.key==="nahiri");
    await inspectSurface("#/deck/framing-nahiri","#heroart",nahiri);
    await page.getByRole("button",{name:"Choose deck artwork"}).click();
    await page.getByRole("button",{name:"Adjust framing"}).click();
    const crop=page.getByRole("group",{name:"Cover crop preview"});
    const save=page.getByRole("button",{name:"Save",exact:true});
    await page.waitForFunction(()=>!document.querySelector("[data-frame-save]")?.disabled);
    assert.equal(await page.getByRole("slider").count(),0);
    const bounds=await crop.boundingBox(),x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
    assert(bounds.width>235&&bounds.height>140);
    assert(bounds.width/bounds.height>1&&bounds.width/bounds.height<2,"preview has phone tile proportions");
    if(process.env.EVERCRAFT_FRAME_OUTPUT)await page.locator(".cover-framing-sheet").screenshot({path:join(process.env.EVERCRAFT_FRAME_OUTPUT,"editor-nahiri-before.png")});
    const scrollBefore=await page.evaluate(()=>({page:scrollY,sheet:document.querySelector(".cover-framing-sheet .sheet-scroll").scrollTop}));
    if(!web){
      const cdp=await context.newCDPSession(page);
      const touch=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
      await touch("touchStart",[{x:x-28,y,id:1}]);
      await touch("touchStart",[{x:x-28,y,id:1},{x:x+28,y,id:2}]);
      await touch("touchMove",[{x:x-55,y,id:1},{x:x+55,y,id:2}]);
      await touch("touchEnd",[]);
      await touch("touchStart",[{x,y,id:3}]);
      await touch("touchMove",[{x:x+24,y:y+31,id:3}]);
      await touch("touchEnd",[]);
    } else {
      await crop.evaluate((view,{x,y})=>{
        const send=(type,id,ax,ay)=>view.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:"touch",clientX:ax,clientY:ay,bubbles:true,cancelable:true}));
        send("pointerdown",1,x-28,y);send("pointerdown",2,x+28,y);
        send("pointermove",1,x-55,y);send("pointermove",2,x+55,y);
        send("pointerup",2,x+55,y);send("pointerup",1,x-55,y);
        send("pointerdown",3,x,y);send("pointermove",3,x+24,y+31);send("pointerup",3,x+24,y+31);
      },{x,y});
    }
    const preview=page.locator(".cover-framing-preview > img");
    await page.waitForFunction(()=>Number(document.querySelector(".cover-framing-preview > img")?.dataset.commanderCrop?.split(",")[2])>1.65);
    assert.deepEqual(await page.evaluate(()=>({page:scrollY,sheet:document.querySelector(".cover-framing-sheet .sheet-scroll").scrollTop})),scrollBefore);
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert(await preview.evaluate(coverage));
    const coords=(await preview.getAttribute("data-commander-crop")).split(",").map(Number);
    assert(coords[2]>1.65&&coords[3]===0,JSON.stringify(coords));
    if(process.env.EVERCRAFT_FRAME_OUTPUT)await page.locator(".cover-framing-sheet").screenshot({path:join(process.env.EVERCRAFT_FRAME_OUTPUT,"editor-nahiri.png")});
    await save.click();
    const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-nahiri"].commanderArtCrops);
    assert.equal(saved[0].key,"front:"+nahiri.id);
    assert(saved[0].z>1.65);
    await page.reload();
    await page.waitForFunction(()=>document.querySelector("#heroart")?.dataset.commanderCrop);
    await page.getByRole("button",{name:"Choose deck artwork"}).click();
    assert(!((await page.locator(".cover-art-sheet").textContent()).includes("unofficial Fan Content")));
    await page.getByRole("button",{name:"Adjust framing"}).click();
    await page.waitForFunction(()=>!document.querySelector("[data-frame-save]")?.disabled);
    await crop.focus();await crop.press("-");
    for(let i=0;i<12;i++)await crop.press("-");
    for(const key of ["ArrowUp","ArrowLeft","ArrowDown","ArrowRight"])
      for(let i=0;i<6;i++)await crop.press(key);
    await page.waitForFunction(()=>Number(document.querySelector(".cover-framing-preview > img")?.dataset.commanderCrop?.split(",")[2])===1);
    assert(await preview.evaluate(coverage),"at minimum zoom after dragging in every direction, the preview stays completely filled");
    await page.waitForFunction(z=>Number(document.querySelector(".cover-framing-preview > img")?.dataset.commanderCrop?.split(",")[2])<z,saved[0].z);
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    await crop.waitFor({state:"detached"});
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-nahiri"].commanderArtCrops),saved);
    await page.getByRole("button",{name:"Choose deck artwork"}).click();
    await page.getByRole("button",{name:"Adjust framing"}).click();
    await page.waitForFunction(()=>!document.querySelector("[data-frame-save]")?.disabled);
    await crop.focus();
    for(let i=0;i<12;i++)await crop.press("-");
    for(let i=0;i<9;i++)await crop.press("ArrowDown");
    await page.waitForFunction(()=>Number(document.querySelector(".cover-framing-preview > img")?.dataset.commanderCrop?.split(",")[2])===1);
    assert(await preview.evaluate(coverage));
    const proportions=img=>[img.style.width,img.style.height,img.style.left,img.style.top].map(s=>parseFloat(s)/100);
    const previewBox=await preview.evaluate(proportions);
    await save.click();
    const minimum=(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-nahiri"].commanderArtCrops))[0];
    assert.equal(minimum.z,1);
    assert.equal(minimum.cinematic,true,"a new crop saves the same artwork-region geometry as its preview");
    await page.evaluate(()=>location.hash="#/decks");
    const savedTile=page.locator("#dt-framing-nahiri > .deck-tile-art > img.bg");
    await savedTile.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.waitForFunction(()=>document.querySelector("#dt-framing-nahiri > .deck-tile-art > img.bg")?.style.objectFit==="fill");
    assert(await savedTile.evaluate(coverage));
    const tileBox=await savedTile.evaluate(proportions);
    assert(tileBox.every((n,i)=>Math.abs(n-previewBox[i])<.025),JSON.stringify({previewBox,tileBox}));

    await page.evaluate(()=>location.hash="#/list/framing-nahiri");
    await page.locator(".decklist-commander-art > img").waitFor({state:"attached"});
    const swapA="bc3c9437-a7e3-4098-992c-ffc929ee0e6e",swapB=nahiri.id;
    await page.route(url=>url.href===uri(swapA),async route=>{
      await new Promise(resolve=>setTimeout(resolve,300));
      await route.fulfill({body:visuals?readFileSync(join(visuals,"nahiri-alt-art_crop.jpg")):vector,
        contentType:visuals?"image/jpeg":"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*"}}).catch(()=>{});
    });
    await page.evaluate(id=>{
      const row=window.framingQA.decks()["framing-nahiri"].pr["nahiri-forged-in-fury"];
      row.id=id; window.framingQA.refresh();
    },swapA);
    assert.equal(await page.locator(".decklist-commander-art > img").getAttribute("src"),uri(swapA));
    assert.equal(await page.locator(".decklist-commander-art > img").getAttribute("data-commander-crop"),null);
    await page.evaluate(id=>{
      const row=window.framingQA.decks()["framing-nahiri"].pr["nahiri-forged-in-fury"];
      row.id=id; window.framingQA.refresh();
    },swapB);
    await page.waitForFunction(id=>document.querySelector(".decklist-commander-art > img")?.src.includes(id)&&
      document.querySelector(".decklist-commander-art > img").style.objectFit==="fill",swapB);
    assert.equal(await page.locator(".decklist-commander-art > img").getAttribute("data-commander-crop"),[minimum.x,minimum.y,minimum.z,0].join(","));
    assert(await page.locator(".decklist-commander-art > img").evaluate(coverage));
    await page.evaluate(()=>location.hash="#/deck/framing-nahiri");
    await page.getByRole("button",{name:"Choose deck artwork"}).click();
    await page.getByRole("button",{name:"Adjust framing"}).click();
    await page.getByRole("button",{name:"Reset",exact:true}).click();
    await save.click();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-nahiri"].commanderArtCrops),undefined);
    await page.evaluate(()=>location.hash="#/list/framing-nahiri");
    await page.waitForTimeout(350);
    assert.equal(await page.locator(".decklist-commander-art > img").getAttribute("src"),uri(swapB));
    await page.evaluate(()=>location.hash="#/deck/framing-custom-auto");
    await page.waitForFunction(()=>document.querySelector("#heroart")?.dataset.commanderPainted==="1");
    assert(await page.locator("#heroart").evaluate(coverage));
    assert.equal(await page.locator("#heroart").getAttribute("src"),"img/ghoulcaller-gisa-art.webp");
    await page.getByRole("button",{name:"Cover: Custom selection"}).click();
    await page.getByRole("button",{name:"Adjust framing"}).click();
    await page.waitForFunction(()=>!document.querySelector("[data-frame-save]")?.disabled);
    await page.locator(".cover-framing-preview").press("+");
    await page.getByRole("button",{name:"Save",exact:true}).click();
    assert.match(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-custom-auto"].commanderArtCrops[0].key),/^cover:/);
    await page.evaluate(()=>location.hash="#/deck/framing-saved-legacy");
    await page.waitForFunction(()=>document.querySelector("#heroart")?.dataset.commanderPainted==="1");
    const legacyCrop=page.locator("#heroart");
    assert.equal(await legacyCrop.getAttribute("data-commander-cinematic"),null);
    assert.equal(await legacyCrop.getAttribute("data-commander-crop"),"0.12,-0.075,1.25,0");
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-saved-legacy"].commanderArtCrops),
      [{key:"front:"+fixtures[0].id,x:.12,y:-.075,z:1.25}]);
    await page.evaluate(()=>location.hash="#/deck/framing-manual");
    await page.locator("#heroart").waitFor({state:"attached"});
    assert.equal(await page.locator("#heroart").getAttribute("data-commander-frame"),null);
    assert.equal(await page.locator("#heroart").getAttribute("src"),"img/ghoulcaller-gisa-art.webp");
    await page.evaluate(()=>location.hash="#/list/framing-manual");
    assert.equal(await page.locator(".decklist-commander-art > img").getAttribute("data-commander-frame"),null);
    assert.equal(await page.locator(".decklist-commander-art > img").getAttribute("src"),"img/ghoulcaller-gisa-art.webp");
    await page.evaluate(()=>location.hash="#/decks");
    const generic=page.locator("#dt-framing-localtest > .deck-tile-art > img.bg");
    await generic.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.waitForFunction(id=>{
      const p=document.querySelector("#dt-framing-localtest > .deck-tile-art > img.bg");
      return p?.style.objectFit==="fill"&&JSON.parse(localStorage.getItem("evercraft.commander-framing.v7")||"[]").some(([key])=>key.includes(id));
    },fixtures.at(-1).id);
    const cached=await page.evaluate(()=>localStorage.getItem("evercraft.commander-framing.v7"));
    console.log("Automatic fallback snapshot:",cached);
    const manual=page.locator("#dt-framing-manual > .deck-tile-art > img.bg");
    await manual.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    assert.equal(await manual.getAttribute("data-commander-frame"),null);
    assert.equal(await manual.getAttribute("style"),null);
    assert(await page.locator("#dt-framing-manual .dt-cr").isVisible());
    assert.match(await page.locator("#dt-framing-manual .dt-cr").textContent(),/Custom credit/);
    assert.equal(await manual.getAttribute("src"),"img/ghoulcaller-gisa-art.webp");
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["framing-manual"].cover.zoom),1.17);
    await page.reload();
    await generic.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.waitForFunction(()=>document.querySelector("#dt-framing-localtest > .deck-tile-art > img.bg")?.style.objectFit==="fill");
    assert.equal(await page.evaluate(()=>localStorage.getItem("evercraft.commander-framing.v7")),cached);
    await page.evaluate(()=>location.hash="#/settings");
    await page.getByRole("link",{name:/Legal & artwork credits/}).click();
    assert(await page.getByRole("heading",{name:"Legal & artwork credits"}).isVisible());
    assert(await page.getByRole("link",{name:"Fan Content Policy"}).isVisible());
    assert.deepEqual(errors,[]);
    console.log("Exact selected printing throughout Home, Decks, Overview and Decklist; protected heads, fixed aspect, drag/pinch, reset/cancel, custom cover, drafts and cache reload passed.",JSON.stringify(geometry));
  }finally{await browser.close();await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
