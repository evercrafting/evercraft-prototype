const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const expected=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring"&&card.set==="fic"&&card.collector_number==="359");
const alternate={...expected,id:"fb34c7ed-88ec-4f9e-81d7-64d6384aa001",set:"tqa",collector_number:"44"};
const offColor={...expected,name:"Swords to Plowshares",id:"fb34c7ed-88ec-4f9e-81d7-64d6384aa002",
   oracle_id:"b1544f21-7e98-461b-aed5-e748b0168c52",set:"frc",collector_number:"37",color_identity:["W"],type_line:"Instant",mana_cost:"{W}"};
const future={...expected,name:"Skullclamp",id:"fb34c7ed-88ec-4f9e-81d7-64d6384aa004",
   oracle_id:"65986c1b-8e51-4604-b685-d82fa7d1263a",set:"moc",collector_number:"379",released_at:"2027-04-09",legalities:{commander:"not_legal"}};
const paper=[alternate,expected,offColor,future];
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    const commander="ghoulcaller-gisa";
    await useLocalLibrary(ctx,"Scanner QA",{
      decks:{scanfixture:{id:"scanfixture",name:"Existing Deck Scan QA",cmd:[commander],cards:{[commander]:1,swamp:98},pr:{},
        status:"draft",notes:[],runs:[],tests:[],newAt:{},visibility:"private"}}
    });
    await ctx.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      window.Tesseract={createWorker:async()=>{
        let mode;
        return {setParameters:async options=>{mode=options.tessedit_pageseg_mode},
          recognize:async()=>({data:{text:mode==="6"?window.scanQA?.footer||"":window.scanQA?.name||"",confidence:98}})};
      }};
      navigator.mediaDevices.enumerateDevices=async()=>[{kind:"videoinput",deviceId:"qa-back",label:"Fixture back camera"}];
      navigator.mediaDevices.getUserMedia=async()=>{
        const canvas=document.createElement("canvas");
        canvas.width=640;canvas.height=480;
        const rx=canvas.getContext("2d");
        rx.fillRect(0,0,640,480);
        if(typeof canvas.captureStream!=="function")throw new Error("Fixture canvas capture not supported by this browser build");
        const media=canvas.captureStream(12), track=media.getVideoTracks()[0];
        window.scanQATrack=track;
        const timer=setInterval(()=>{
          if(track.readyState==="ended")clearInterval(timer);
          else rx.fillText(String(Date.now()),12,20);
        },80);
        return media;
      };
    });
    await ctx.route(u=>u.origin!==new URL(host.base).origin,route=>{
      const url=new URL(route.request().url());
      const json=value=>route.fulfill({json:value,headers:{"access-control-allow-origin":"*"}});
      if(url.hostname==="api.scryfall.com"&&url.pathname.endsWith("/search")){
        const query=(url.searchParams.get("q")||"").toLowerCase(), oracle=query.match(/oracleid:([\w-]+)/)?.[1];
        return json({object:"list",data:paper.filter(card=>oracle?card.oracle_id===oracle:query.includes(card.name.toLowerCase())),has_more:false});
      }
      if(url.hostname==="api.scryfall.com"){
        const exact=url.searchParams.get("exact");
        const card=paper.find(row=>url.pathname==="/cards/"+row.set+"/"+row.collector_number||
          url.pathname==="/cards/"+row.id||(exact&&exact.toLowerCase()===row.name.toLowerCase()));
        if(card)return json(card);
      }
      if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"});
      return route.abort();
    });
    const events=[];
    const page=await ctx.newPage(), errors=[];
    page.on("request",request=>{if(new URL(request.url()).hostname==="api.scryfall.com")events.push(request.url())});
    page.on("pageerror",error=>errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-12-13T19:00:00Z"));
    page.setDefaultTimeout(24000);
    await page.goto(host.base+"#/list/scanfixture");
    assert(await page.evaluate(()=>typeof HTMLCanvasElement.prototype.captureStream==="function"),"virtual browser build needs canvas capture for this simulated scanner test");
    const save=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.scanfixture);
    const before=await save();
    await page.getByRole("button",{name:"Add Cards",exact:true}).tap();
    const add=page.getByRole("dialog",{name:"Add cards"}), scanner=page.getByRole("dialog",{name:"Scan a card"}), picker=page.locator(".sheet.picker");
    const query=add.getByRole("searchbox"), count=add.locator("#adcount");
    await query.fill("Sol");
    async function handoff(card){
      await page.evaluate(value=>{window.scanQA=value},{name:card.name,footer:card.collector_number+" "+card.set.toUpperCase()+" EN"});
      await add.getByRole("button",{name:"Scan into this deck"}).tap();
      await scanner.getByText("Matched printing",{exact:true}).waitFor().catch(async error=>{
        console.error("Scanner fixture",card.name,card.set,card.collector_number,await scanner.innerText().catch(()=>"Scanner detached"),events,await page.evaluate(()=>({track:window.scanQATrack?.readyState,capture:typeof HTMLCanvasElement.prototype.captureStream})));
        throw error;
      });
      await scanner.getByRole("button",{name:card.name,exact:true}).tap();
      await scanner.waitFor({state:"detached"});
      await picker.getByRole("heading",{name:"Choose a printing"}).waitFor();
      await page.locator('#pkgrid [data-pid="'+card.id+'"][aria-pressed=true]').waitFor();
      assert.equal(await page.evaluate(()=>window.scanQATrack.readyState),"ended");
      assert.equal(await count.textContent(),"99 / 100","recognition and handoff must not add");
      assert.deepEqual((await save()).cards,before.cards);
      assert.deepEqual((await save()).pr,before.pr);
    }
    await handoff(expected);
    await page.keyboard.press("Escape");
    await handoff(offColor);
    await page.locator("#pkuse").tap();
    await picker.getByText("Outside commander color identity",{exact:true}).waitFor();
    await page.keyboard.press("Escape");
    await handoff(future);
    await page.locator("#pkuse").tap();
    await picker.getByText(/^Not released yet\.?$/).waitFor();
    await page.keyboard.press("Escape");
    await handoff(expected);
    await page.locator('#pkprev [data-fin=foil]').tap();
    await page.locator('#pkprev [data-fin=foil][aria-checked=true]').waitFor();
    await page.locator("#pkuse").tap();
    await picker.waitFor({state:"detached"});
    await add.getByText("Sol Ring added",{exact:true}).waitFor();
    assert.equal(await count.textContent(),"100 / 100");
    assert.equal(await query.inputValue(),"Sol");
    await add.getByRole("button",{name:"Back to decklist"}).tap();
    await add.waitFor({state:"detached"});
    await page.locator("#g-sol-ring .open").tap();
    const detail=page.locator(".viewer #vprint");
    await detail.filter({hasText:/#359.*Foil/}).waitFor();
    assert.deepEqual((await save()).cards,before.cards);
    assert.deepEqual((await save()).pr,before.pr);
    assert.deepEqual(errors,[]);
    console.log(engine+": virtual scanned edition handed to exact finish picker; off-color/future refused, foil staged only, no saved-deck writes");
    await ctx.close();
  }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
