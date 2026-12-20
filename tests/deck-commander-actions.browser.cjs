const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(engine==="webkit"?webkit.launch({executablePath:process.env.WEBKIT_BIN}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage"]}));
  try{
    const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:engine==="webkit"?390:320,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    const primary="ghoulcaller-gisa",next="gandalf-the-white", deckId="qa-commander";
    const deck={id:deckId,name:"Commander change QA",kind:"built",cmd:[primary],cards:{[primary]:1,[next]:1,swamp:98},
      pr:{[next]:{id:"c44a5c71-91a3-4210-b0cb-6f085abf12cc",set:"ltr",cn:"442",finish:"foil"}},cover:{art:"img/ghoulcaller-gisa-art.webp",artist:"Karla Ortiz"},
      status:"draft",notes:[{at:1,text:"Keep draft notes"}],runs:[],tests:[],newAt:{},visibility:"private"};
    const unrelated={id:"untouched",name:"Untouched QA",kind:"built",cmd:[primary],cards:{[primary]:1,swamp:99},pr:{},runs:[],notes:[],tests:[],newAt:{},visibility:"private"};
    await useLocalLibrary(ctx,"Commander QA",{decks:{[deckId]:deck,untouched:unrelated}});
    await ctx.addInitScript(standalone=>{
      if(standalone)Object.defineProperty(navigator,"standalone",{value:true});
      window.EvercraftAccount={localAccess:()=>true,snapshot:()=>({active:true,generation:1})};
    },engine==="webkit");
    const accountDeckWrites=[];
    const rawId="822a0c59-a710-4a08-8070-515e9da078aa",alternateId="5e514268-5577-42d3-892f-605398ee4657";
    const oracle="94553ea1-ae95-4b5a-9dce-72d10bc1ff5f",fixtureName="Aether QA Commander",fixtureSlug="aether-qa-commander";
    const img=id=>"https://cards.scryfall.io/normal/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
    const fixture={object:"card",id:rawId,oracle_id:oracle,name:fixtureName,type_line:"Legendary Creature — Human",
      lang:"en",layout:"normal",set:"tqa",set_name:"Commander QA printing",collector_number:"71",
      mana_cost:"{1}{B}",cmc:2,color_identity:["B"],oracle_text:"Vigilance",keywords:["Vigilance"],games:["paper"],digital:false,
      legalities:{commander:"legal"},finishes:["nonfoil","foil"],prices:{usd:"1.00",usd_foil:"2.00"},released_at:"2026-12-01",
      image_uris:{normal:img(rawId),large:img(rawId),small:img(rawId)},power:"2",toughness:"2"};
    const alternate={...fixture,id:alternateId,collector_number:"72",image_uris:{normal:img(alternateId),large:img(alternateId),small:img(alternateId)}};
    await ctx.route(u=>u.origin!==new URL(server.base).origin,r=>{
      const url=new URL(r.request().url());
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
        const q=url.searchParams.get("q")||"",data=q.includes("oracleid:")?[fixture,alternate]:q.includes("aether")?[fixture]:[];
        return r.fulfill({json:{object:"list",data,has_more:false,total_cards:data.length},headers:{"access-control-allow-origin":"*"}});
      }
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection"){
        const headers={"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type"};
        if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
        const request=r.request().postDataJSON();
        const data=[fixture,alternate].filter(card=>request?.identifiers?.some(item=>item.id===card.id));
        return r.fulfill({json:{object:"list",data,has_more:false,not_found:[]},headers});
      }
      if(url.hostname==="cards.scryfall.io")return r.fulfill({path:process.cwd()+"/img/sol-ring-lg.webp",contentType:"image/webp"});
      if(r.request().method()!=="GET"&&/\/api\/.*decks?|\/rest\/.*decks?/i.test(r.request().url()))accountDeckWrites.push(r.request().url());
      return r.abort();
    });
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(server.base+"#/list/"+deckId);
    const saved=()=>page.evaluate(id=>{
      const s=JSON.parse(localStorage.ec5);return {deck:s.decks[id],unrelated:s.decks.untouched};
    },deckId);
    const initial=await saved();
    const commanders=page.locator("#sec-Commander");
    const more=page.locator("#g-"+next).getByRole("button",{name:/Card actions/});
    const save=page.locator("#ubsave"),undo=page.locator("#ubundo");
    const crown=async button=>{
      await button.locator('svg[aria-hidden="true"] [data-icon="crown"]').waitFor();
      await button.tap();
    };
    async function promote(fromCurrent=false){
      const opener=fromCurrent?page.locator("#g-"+primary).getByRole("button",{name:/Card actions/}):more;
      await opener.tap();
      const menu=page.locator(".deck-card-actions");
      await crown(menu.getByRole("button",{name:"Change commander",exact:true}));
      if(fromCurrent){
        await menu.getByText("Choose a replacement from this deck.").waitFor();
        assert.equal(await menu.getByRole("button",{name:"Swamp",exact:true}).count(),0);
        await crown(menu.getByRole("button",{name:"Gandalf the White",exact:true}));
      }
      await menu.getByText(/Outside the new color identity.*Ghoulcaller Gisa.*Swamp/i).waitFor();
      await menu.getByText(/Moves Ghoulcaller Gisa to the main deck. No cards are removed./).waitFor();
      await crown(menu.getByRole("button",{name:"Make commander",exact:true}));
      await commanders.locator("#g-"+next).waitFor();
      await save.waitFor();
      assert(await opener.evaluate(el=>el===document.activeElement), "Promoted card keeps its corresponding action focus");
    }
    await promote(true);
    assert.deepEqual((await saved()).deck,initial.deck,"review and confirmation must not silently save");
    await undo.tap();
    await commanders.locator("#g-"+primary).waitFor();
    assert.deepEqual((await saved()).deck,initial.deck);
    await promote();
    await save.tap();
    await page.waitForFunction(({deckId,next})=>JSON.parse(localStorage.ec5).decks[deckId].cmd[0]===next,{deckId,next});
    await page.reload({waitUntil:"domcontentloaded"});
    await commanders.locator("#g-"+next).waitFor();
    assert.equal(await page.locator("#g-"+primary).count(),1);
    assert.equal(await commanders.locator("#g-"+primary).count(),0);
    const result=await saved();
    assert.deepEqual(result.deck.cmd,[next]);
    for(const key of ["cards","pr","cover","notes","visibility","runs"])assert.deepEqual(result.deck[key],initial.deck[key]);
    assert.equal(result.deck.status,"draft","off-color cards are retained, and the saved deck is still an invalid draft");
    assert.deepEqual(result.unrelated,initial.unrelated);
    await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await page.getByRole("button",{name:"Advanced Search",exact:true}).tap();
    const adder=page.getByRole("dialog",{name:"Add cards"});
    await adder.getByRole("searchbox").fill("aether");
    await adder.getByRole("button",{name:"Choose a printing for "+fixtureName,exact:true}).tap();
    const picker=page.locator(".exact-printing-picker");
    await picker.locator('[data-pid="'+alternateId+'"]').tap();
    await picker.locator('[data-fin="foil"]').tap();
    await crown(picker.getByRole("button",{name:"Change commander",exact:true}));
    const review=page.locator(".deck-card-actions");
    await review.getByText(/#72.*Foil/).waitFor();
    await crown(review.getByRole("button",{name:"Make commander",exact:true}));
    assert.equal(await adder.locator("#adcount").textContent(),"101 / 100");
    assert.deepEqual((await saved()).deck,result.deck,"importing an exact commander is also draft-only");
    await adder.getByRole("button",{name:"Back to decklist"}).tap();
    await commanders.locator("#g-"+fixtureSlug).waitFor();
    await save.tap();
    await page.waitForFunction(({deckId,fixtureSlug})=>JSON.parse(localStorage.ec5).decks[deckId].cmd[0]===fixtureSlug,{deckId,fixtureSlug});
    await page.reload({waitUntil:"domcontentloaded"});
    await commanders.locator("#g-"+fixtureSlug).waitFor();
    const foilProof=await saved();
    assert.deepEqual(foilProof.deck.cards,{...result.deck.cards,[fixtureSlug]:1});
    assert.equal(foilProof.deck.pr[fixtureSlug].id,alternateId);
    assert.equal(foilProof.deck.pr[fixtureSlug].finish,"foil");
    assert.equal(foilProof.deck.status,"draft");
    assert.deepEqual(foilProof.unrelated,initial.unrelated);
    assert.deepEqual(accountDeckWrites,[],"there is no cross-device deck mutation in the installed shell");
    assert.deepEqual(errors,[]);
    console.log(engine+": real Decklist action, off-color review, Undo, local-only Save/reload, selected Adder alternate foil, deck/cover and unrelated deck retained");
  }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
