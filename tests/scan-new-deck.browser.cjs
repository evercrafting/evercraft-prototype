const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const cards=require("./fixtures/viewer-printings.json");
const ring=cards.find(card=>card.name==="Sol Ring");
const pouncer={...ring,name:"Adorned Pouncer",id:"20747f4a-d564-450e-a48f-000000000001",oracle_id:"20747f4a-d564-450e-a48f-000000000002",
  set:"hou",set_name:"Hour of Devastation",collector_number:"2",type_line:"Creature — Cat",mana_cost:"{1}{W}"};
const token={...pouncer,id:"20747f4a-d564-450e-a48f-000000000003",layout:"token",set:"thou",collector_number:"1",
  type_line:"Token Creature — Zombie Cat",legalities:{commander:"not_legal"}};
cards.push(pouncer);

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices[process.env.EVERCRAFT_SCANNER_PROFILE||"iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
    await context.addInitScript(()=>{
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.getItem("ec5"))localStorage.setItem("ec5",JSON.stringify({session:{name:"QA"}}));
      window.EvercraftAccount={localAccess:()=>true};
      window.Tesseract={createWorker:async()=>{
        let mode;
        return {
          setParameters:async params=>{mode=params.tessedit_pageseg_mode},
          recognize:async()=>{
            if(mode==="6")return {data:{text:window.visibleFooter||"",confidence:98}};
            if(!window.visibleCard)window.blankReads=(window.blankReads||0)+1;
            return {data:window.oneScanRead?.shift()||{text:window.visibleCard||"",confidence:98}};
          }
        };
      }};
      navigator.mediaDevices.enumerateDevices=async()=>[
        {kind:"videoinput",deviceId:"main",label:"Back Camera"}
      ];
      navigator.mediaDevices.getUserMedia=async()=>{
        if(window.denyDeckCamera)throw new DOMException("No access","NotAllowedError");
        const canvas=document.createElement("canvas");
        canvas.width=640;
        canvas.height=480;
        const context=canvas.getContext("2d");
        context.fillRect(0,0,640,480);
        const stream=canvas.captureStream(12);
        window.lastScanTrack=stream.getVideoTracks()[0];
        const track=window.lastScanTrack;
        window.cameraStarts=(window.cameraStarts||0)+1;
        const timer=setInterval(()=>{
          if(track.readyState==="ended")clearInterval(timer);
          else context.fillText(String(Date.now()),12,20);
        },80);
        return stream;
      };
    });
    await context.route(u=>u.hostname!=="127.0.0.1",route=>{
      const url=new URL(route.request().url());
      if(url.pathname==="/cards/hou/2")return route.fulfill({json:pouncer});
      if(url.pathname==="/cards/thou/1")return route.fulfill({json:token});
      const name=url.searchParams.get("exact");
      const card=cards.find(entry=>entry.name===name);
      return card?route.fulfill({json:card}):route.abort();
    });
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/";
    const dialog=page.getByRole("dialog",{name:"Scan a card"});
    async function assertViewport(){
      const bounds=await dialog.locator(".sc-surface").evaluate(video=>{
        const {x,y,width,height}=video.getBoundingClientRect();
        return {actual:[x,y,width,height],expected:[0,0,innerWidth,innerHeight]};
      });
      assert.deepEqual(bounds.actual,bounds.expected,"commander and deck camera fill the viewport on open");
    }
    const present=(name,footer="")=>page.evaluate(({name,footer})=>{
      window.visibleCard=name;
      window.visibleFooter=footer;
    },{name,footer});
    async function confirm(name){
      await dialog.getByRole("button",{name,exact:true}).tap();
    }
    async function clearFrame(){
      const earlier=await page.evaluate(()=>window.blankReads||0);
      await present("");
      await page.waitForFunction(previous=>window.blankReads>=previous+12,earlier);
    }
    async function next(name){
      await present(name);
      await confirm(name);
    }
    await page.goto(base+"#/decks");
    await page.getByRole("button",{name:"New Deck",exact:true}).tap();
    await page.getByRole("button",{name:/Scan a deck/}).tap();
    const setup=page.getByRole("dialog",{name:"Scan a deck"});
    assert.equal(await setup.locator("#ndname,#ndgo").count(),0);
    const numDecks=()=>page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks||{}).length);
    const starting=await numDecks();
    await present("Cat Soldier");
    await page.getByRole("button",{name:"Scan commander"}).tap();
    await assertViewport();
    await dialog.getByText("Tokens can only be scanned in Price Scanner.",{exact:true}).waitFor();
    assert.equal(await dialog.getByRole("button",{name:"Cat Soldier",exact:true}).count(),0);
    await present("Gandalf the White");
    await page.evaluate(()=>window.denyDeckCamera=true);
    await confirm("Gandalf the White");
    await page.waitForURL(/#\/list\/d/);
    await setup.waitFor({state:"detached"});
    await dialog.getByText("Camera access was blocked.",{exact:true}).waitFor();
    assert.equal(await numDecks(),starting+1,"commander confirmation creates exactly one draft");
    await present("Sol Ring");
    await dialog.getByText("1 / 100 cards saved").waitFor();
    await page.evaluate(()=>window.denyDeckCamera=false);
    await dialog.getByRole("button",{name:"Retry camera"}).tap();
    await assertViewport();
    await dialog.getByText("1 / 100 cards saved").waitFor();
    const draftId=page.url().split("/").at(-1);
    const saved=()=>page.evaluate(id=>JSON.parse(localStorage.getItem("ec5")).decks[id],draftId);
    assert.equal((await saved()).name,"Gandalf the White Deck");
    assert.equal((await saved()).cards["sol-ring"],undefined);
    const ringMatch=dialog.getByRole("button",{name:"Sol Ring",exact:true});
    await ringMatch.waitFor();
    const replacement=dialog.getByRole("button",{name:"Plains",exact:true});
    await page.evaluate(()=>window.oneScanRead=[{text:"Plains",confidence:76}]);
    await page.waitForFunction(()=>window.oneScanRead.length===0);
    await page.waitForTimeout(250);
    assert.equal(await replacement.count(),0,"one uncertain frame does not replace the current match");
    await ringMatch.waitFor();
    await present("Plains");
    await replacement.waitFor();
    assert.equal(await ringMatch.count(),0,"a different card replaces an unconfirmed match");
    assert.equal((await saved()).cards.plains,undefined,"recognition does not save the replacement");
    await replacement.tap();
    await dialog.getByText("2 / 100 cards saved").waitFor();
    await dialog.getByRole("button",{name:"Undo last add"}).tap();
    await dialog.getByText("1 / 100 cards saved").waitFor();
    await next("Sol Ring");
    await dialog.getByText("2 / 100 cards saved").waitFor();
    await page.waitForTimeout(650);
    assert.equal(await dialog.getByRole("button",{name:"Sol Ring",exact:true}).count(),0);
    assert.equal(await dialog.getByRole("button",{name:"Scan next card"}).count(),0);
    await clearFrame();
    await next("Sol Ring");
    await dialog.getByText(/Sol Ring is already in this deck/).waitFor();
    await next("Plains");
    await dialog.getByText("3 / 100 cards saved").waitFor();
    await clearFrame();
    await next("Plains");
    await dialog.getByText("4 / 100 cards saved").waitFor();
    await dialog.getByRole("button",{name:"Undo last add"}).tap();
    await dialog.getByText("3 / 100 cards saved").waitFor();
    assert.equal(await page.evaluate(()=>window.cameraStarts),2);
    assert.equal((await saved()).cards.plains,1);
    await dialog.getByRole("button",{name:"Review deck"}).tap();
    await dialog.waitFor({state:"detached"});
    assert.equal(await page.evaluate(()=>window.lastScanTrack.readyState),"ended");
    await page.reload();
    const camera=page.getByRole("button",{name:"Scan cards",exact:true});
    const search=page.locator(".decklist-unified-search");
    await camera.waitFor();
    assert.equal(await camera.innerText(),"");
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      const cameraBounds=await camera.boundingBox(), searchBounds=await search.boundingBox();
      assert.equal(cameraBounds.width,44);
      assert.equal(cameraBounds.height,44);
      assert.equal(cameraBounds.y,searchBounds.y);
      assert.ok(cameraBounds.x-searchBounds.x-searchBounds.width>=5);
      assert.ok(cameraBounds.x+cameraBounds.width<=width);
    }
    await page.setViewportSize({width:390,height:844});
    await camera.tap();
    await dialog.getByText("3 / 100 cards saved").waitFor();
    await dialog.getByRole("button",{name:"Search by name instead"}).tap();
    await page.getByRole("searchbox",{name:/search/i}).last().waitFor();
    assert.deepEqual((await saved()).cards,{"gandalf-the-white":1,"sol-ring":1,plains:1});
    if(process.env.EVERCRAFT_FULL_DECK_SCAN==="1"){
      await dialog.waitFor({state:"detached"});
      await page.reload();
      await page.getByRole("button",{name:"Scan cards",exact:true}).tap();
      await present("Plains");
      await confirm("Plains");
      for(let count=5;count<=100;count++){
        await clearFrame();
        await next("Plains");
      }
      await dialog.getByText("100 / 100 cards saved").waitFor();
      assert.equal(await dialog.getByRole("button",{name:"Scan next card"}).count(),0);
      assert.equal((await saved()).cards.plains,98);
      assert.equal((await saved()).status,"complete");
      await dialog.getByRole("button",{name:"Review deck"}).tap();
      await page.reload();
      assert.deepEqual((await saved()).cards,{"gandalf-the-white":1,"sol-ring":1,plains:98});
      console.log("100 confirmed cards saved and reloaded as a complete Commander deck.");
    }
    await page.goto(base+"#/decks");
    await page.getByRole("button",{name:"New Deck",exact:true}).tap();
    await page.getByRole("button",{name:/Build from scratch/}).tap();
    const builder=page.getByRole("dialog",{name:"Build from scratch"});
    await builder.getByRole("searchbox").fill("Gandalf");
    await builder.getByRole("button",{name:/Gandalf the White/}).tap();
    await builder.getByRole("button",{name:"Create deck"}).tap();
    await page.waitForURL(/#\/list\/d/);
    await present("Sol Ring");
    await page.getByRole("button",{name:"Scan cards",exact:true}).tap();
    await confirm("Sol Ring");
    await dialog.getByText("2 / 100 cards saved").waitFor();
    const fromScratch=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks[location.hash.split("/")[2]]);
    assert.equal(fromScratch.scanBuild,undefined);
    assert.equal(fromScratch.cards["sol-ring"],1);
    await present("Adorned Pouncer");
    await confirm("Adorned Pouncer");
    await dialog.getByText(/A token shares this name/).waitFor();
    await dialog.getByText("2 / 100 cards saved").waitFor();
    await clearFrame();
    await present("Adorned Pouncer","001 THOU EN");
    await dialog.getByText("Tokens can only be scanned in Price Scanner.",{exact:true}).waitFor();
    await dialog.getByText("2 / 100 cards saved").waitFor();
    await clearFrame();
    await present("Adorned Pouncer","T 002 HOU EN");
    await dialog.getByText("Tokens can only be scanned in Price Scanner.",{exact:true}).waitFor();
    await dialog.getByText("2 / 100 cards saved").waitFor();
    await clearFrame();
    await present("Adorned Pouncer","002 HOU EN");
    await dialog.getByText("Matched printing",{exact:true}).waitFor();
    await confirm("Adorned Pouncer");
    await dialog.getByText("3 / 100 cards saved").waitFor();
    const updated=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks[location.hash.split("/")[2]]);
    assert.equal(updated.cards["adorned-pouncer"],1);
    assert.deepEqual(
      [updated.pr["adorned-pouncer"].id,updated.pr["adorned-pouncer"].set,updated.pr["adorned-pouncer"].cn,updated.pr["adorned-pouncer"].finish],
      [pouncer.id,"hou","2","nonfoil"],
    );
    await dialog.getByRole("button",{name:"Review deck"}).tap();
    await dialog.waitFor({state:"detached"});
    assert.equal(await page.locator("#ubsave").isVisible(),false,"an exact printing already saved by the scanner is not a manual edit");
    const documentTime=await page.evaluate(()=>performance.timeOrigin);
    await page.locator("#g-adorned-pouncer button.open").tap();
    await page.locator("#vprint").getByText(/Hour of Devastation · #2/).waitFor();
    await page.getByRole("button",{name:"Close and return"}).tap();
    await page.locator(".viewer").waitFor({state:"detached"});
    await page.getByRole("button",{name:"Scan cards",exact:true}).tap();
    await dialog.getByText("3 / 100 cards saved").waitFor();
    assert.equal(await page.evaluate(()=>performance.timeOrigin),documentTime,"scanner handoff needs no document reload");
    await dialog.getByRole("button",{name:"Review deck"}).tap();
    await dialog.waitFor({state:"detached"});
    await page.goto(base+"#/list/gandalf");
    const original=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.cards);
    await page.getByRole("button",{name:"Scan cards",exact:true}).tap();
    await dialog.getByText("100 / 100 cards saved").waitFor();
    await present("Crowded Crypt");
    const identified=dialog.getByRole("button",{name:"Crowded Crypt",exact:true});
    await identified.waitFor();
    assert.equal(await identified.isDisabled(),true);
    await dialog.getByText(/Deck full/).waitFor();
    await present("An Offer You Can't Refuse");
    const offer=dialog.getByRole("button",{name:"An Offer You Can't Refuse",exact:true});
    await offer.waitFor();
    assert.equal(await offer.isDisabled(),true);
    assert.equal(await identified.count(),0);
    await dialog.getByRole("button",{name:"Review deck"}).tap();
    await dialog.waitFor({state:"detached"});
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.cards),original);
    assert.deepEqual(errors,[]);
    console.log("New Deck camera entry, commander, continuous camera, duplicates, undo, reload and manual fallback passed.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
