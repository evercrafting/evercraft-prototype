// Exercise the real plain-text export and import path with synthetic decks only.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const cards=require("./fixtures/commander-export-printings.json");
const [gandalf,rograkh,ardenn,signet]=cards;
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const slug=n=>n.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/-$/,"");
const selection=(card,finish)=>({id:card.id,set:card.set,cn:card.collector_number,finish});
const localCards=Object.fromEntries(cards.map(c=>[slug(c.name),{s:slug(c.name),n:c.name,oid:c.oracle_id,sid:c.id,tl:c.type_line,mc:c.mana_cost,mv:c.cmc,ci:c.color_identity,legal:"legal",kw:c.keywords,ot:c.oracle_text,set:c.set,cn:c.collector_number}]));
const buildDeck=(name,commanders)=>({id:"qa-source",name,kind:"import",cmd:commanders.map(([c])=>slug(c.name)),
  cards:Object.fromEntries([...commanders.map(([c])=>[slug(c.name),1]),[slug(signet.name),1]]),
  pr:Object.fromEntries([...commanders.map(([c,finish])=>[slug(c.name),selection(c,finish)]),[slug(signet.name),selection(signet,"nonfoil")]]),
  status:"draft",notes:[],runs:[],tests:[],visibility:"private",audiences:{friends:false,pods:[],discover:false}});
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
    for(const deck of [
      buildDeck("Single foil commander",[[gandalf,"foil"]]),
      buildDeck("Paired etched and foil commanders",[[rograkh,"etched"],[ardenn,"foil"]])
    ]){
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(ctx,"Commander round trip QA",{decks:{[deck.id]:deck},cardDB:localCards,pins:[]});
      const requests=[];
      await ctx.route("**/*",async route=>{
        const url=new URL(route.request().url());
        if(url.origin===new URL(host.base).origin)return route.continue();
        if(url.origin==="https://api.scryfall.com"&&url.pathname==="/cards/collection"){
          const items=route.request().postDataJSON().identifiers;
          requests.push(...items);
          const data=items.map(i=>cards.find(c=>i.set===c.set&&i.collector_number===c.collector_number||i.name===c.name)).filter(Boolean);
          return route.fulfill({json:{data},headers:{"access-control-allow-origin":"*"}});
        }
        return route.abort();
      });
      const page=await ctx.newPage();page.setDefaultTimeout(12000);
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"More for "+deck.name}).click();
      await page.getByRole("button",{name:/Export decklist/}).click();
      const text=await page.locator("#extext").inputValue();
      const cmd=text.split("\n\nDeck")[0].split("\n");
      assert.equal(cmd.length,deck.cmd.length+1);
      for(let i=0;i<deck.cmd.length;i++){
        const printing=deck.pr[deck.cmd[i]],c=cards.find(c=>c.id===printing.id);
        assert.equal(cmd[i+1],"1 "+c.name+" ("+printing.set.toUpperCase()+") "+printing.cn+(printing.finish==="etched"?" *E*":" *F*"));
      }
      await page.getByRole("button",{name:"Close",exact:true}).click();
      await page.goto(host.base+"#/import");
      await page.locator("#ptext").fill(text);
      await page.locator("#import-check").click();
      const save=page.locator('[data-a="psave"]');
      await Promise.race([save.waitFor(),page.waitForURL(/#\/list\/i[a-z0-9]+/)]).catch(()=>{});
      if(await save.isVisible())await save.click();
      await page.waitForURL(/#\/list\/i[a-z0-9]+/);
      const {kept,imported}=await page.evaluate(source=>{
        const decks=Object.values(JSON.parse(localStorage.ec5).decks);
        return {kept:decks.find(d=>d.id===source),imported:decks.find(d=>d.id!==source&&d.kind==="import")};
      },deck.id);
      assert.ok(imported);
      assert.deepEqual(kept.pr,deck.pr);
      assert.deepEqual(imported.cmd,deck.cmd);
      for(const key of [...deck.cmd,slug(signet.name)]){
        for(const field of ["id","set","cn","finish"])assert.equal(imported.pr[key][field],deck.pr[key][field],key+": "+field);
        assert(requests.some(i=>i.set===deck.pr[key].set&&i.collector_number===deck.pr[key].cn));
      }
      assert.deepEqual(errors,[]);
      console.log(wk?"WebKit":"Chromium",deck.name,"export/import printed identity, finish and source preservation PASS");
      await ctx.close();
    }
  }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
