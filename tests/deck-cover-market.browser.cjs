const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

const source=require("./fixtures/viewer-printings.json");
const rawRing=source.find(row=>row.name==="Sol Ring"&&row.set==="fic");
const ring={...rawRing,lang:"en",finishes:["nonfoil","foil"],prices:{usd:"112.00",usd_foil:"173.10"}};
function rawBase(name,id,set,cn,amount){
  return {...ring,id,oracle_id:null,name,set,collector_number:cn,finishes:["nonfoil"],prices:{usd:amount}};
}
const gisa=rawBase("Ghoulcaller Gisa","27d0aea0-a793-48ab-9954-01d8c1255841","c14","24","1.70");
const swamp=rawBase("Swamp","7ad2116a-1b40-4ebc-a817-709a5e82b6a4","mdd","296","14.00");
const alt={...ring,id:"5100970e-f6bf-4cda-9c23-b8f29691db38",set:"cmm",collector_number:"396",prices:{usd:"5.00",usd_foil:"10.00"}};
const unknown={...ring,id:"b698807f-802b-451d-bfeb-2f5c514a6f67",name:"Price fixture unknown",
  oracle_id:"17b03114-9655-4c28-898a-a2b57b9c90c5",type_line:"Artifact",prices:{usd:null,usd_foil:null}};
const asset="img/sol-ring.webp";

async function main(){
  const server=await serveHomeScreen(()=>process.cwd());
  const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await (web?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [device,width] of (web?[["iPhone 13",390]]:[["iPhone 13",320],["Pixel 7",412]])){
      const context=await browser.newContext({...devices[device],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(context,"Value QA");
      let latest="173.10",requestCount=0;
      await context.route("**/*",async route=>{
        const url=new URL(route.request().url());
        if(url.origin===new URL(server.base).origin){
          if(url.pathname==="/"||url.pathname==="/index.html"){
            const r=await route.fetch(),crypto=require("node:crypto");
            const app=require("node:fs").readFileSync(require("node:path").join(process.cwd(),"app.js"),"utf8");
            const injected=app.replace("Gn(),markLocalShell()","window.coverTest={decks:()=>h.decks};Gn(),markLocalShell()");
            const hash=crypto.createHash("sha256").update(injected).digest("hex");
            return route.fulfill({response:r,body:(await r.text()).replace(/(app\.js\?v=5\.0\.release-)[a-f0-9]{64}/g,"$1"+hash)});
          }
          if(url.pathname!=="/app.js")return route.continue();
          const r=await route.fetch(),source=await r.text(),mark="Gn(),markLocalShell()";
          assert.equal(source.split(mark).length,2);
          return route.fulfill({response:r,body:source.replace(mark,"window.coverTest={decks:()=>h.decks};"+mark)});
        }
        if(url.hostname==="cards.scryfall.io")return route.fulfill({path:asset,contentType:"image/webp"});
        if(url.hostname!=="api.scryfall.com")return route.abort();
        const current={...ring,prices:{usd:"112.00",usd_foil:latest}};
        if(url.pathname==="/cards/collection"){
          const ids=route.request().postDataJSON().identifiers.map(item=>item.id);
          if(ids.includes(ring.id))requestCount++;
          const data=[current,alt,gisa,swamp,unknown].filter(row=>ids.includes(row.id));
          return route.fulfill({json:{data,not_found:ids.filter(id=>!data.some(row=>row.id===id)).map(id=>({id}))}});
        }
        if(url.pathname==="/cards/search"&&url.searchParams.get("q")?.includes(ring.oracle_id))
          return route.fulfill({json:{data:[current,alt],has_more:false}});
        return route.fulfill({json:{data:[],not_found:[],status:404}});
      });
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      const errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      await page.goto(server.base+"#/decks");
      await page.waitForFunction(()=>window.coverTest?.decks().gisa);
      await page.evaluate(({ring,gisa,swamp,alt,unknown})=>{
        const state=JSON.parse(localStorage.ec5),seed=window.coverTest.decks().gisa;
        const printing=(row,finish="nonfoil",usd=null)=>({id:row.id,set:row.set,cn:row.collector_number,
          set_name:row.set_name,finish,usd,normal:row.image_uris?.normal,large:row.image_uris?.large});
        const cards={"ghoulcaller-gisa":1,swamp:98,"sol-ring":1};
        const common={"ghoulcaller-gisa":printing(gisa,"nonfoil",1.7),swamp:printing(swamp,"nonfoil",14)};
        const now=Date.now();
        state.decks={
          coverlive:{...seed,id:"coverlive",name:"Current Market Cover",kind:"built",status:"complete",cards,
            pr:{...common,"sol-ring":printing(ring,"nonfoil",112)},opened:now+60000,runs:[]},
          otherprint:{...seed,id:"otherprint",name:"Alternate Printing Cover",kind:"built",status:"complete",cards,
            pr:{...common,"sol-ring":printing(alt,"foil",10)},opened:now-10,runs:[]},
          partial:{...seed,id:"partial",name:"Partly Priced Cover",kind:"built",status:"complete",cards:{"ghoulcaller-gisa":1,swamp:98,"price-fixture-unknown":1},
            pr:{...common,"price-fixture-unknown":printing(unknown,"foil")},opened:now-20,runs:[]},
          unfinished:{...seed,id:"unfinished",name:"Unfinished Cover",kind:"built",status:"draft",cards:{...cards,swamp:97},
            pr:common,opened:now-30,runs:[]}
        };
        state.cardDB={...state.cardDB,"price-fixture-unknown":{s:"price-fixture-unknown",n:unknown.name,tl:unknown.type_line,
          ci:[],ot:"",legal:"legal",sid:unknown.id,oid:unknown.oracle_id,set:unknown.set,cn:unknown.collector_number,fin:["nonfoil","foil"]}};
        localStorage.ec5=JSON.stringify(state);
        localStorage.removeItem("evercraft.public-price-quotes.v1");
      },{ring,gisa,swamp,alt,unknown});
      const go=hash=>page.evaluate(hash=>location.hash=hash,hash);
      const amount=(id="coverlive")=>page.locator('#dt-'+id+' [data-deck-cover-value]');
      const value=page.locator("#decklist-stats div").filter({has:page.getByText("Est. deck value",{exact:true})});
      const expectText=async (locator,text)=>locator.filter({hasText:new RegExp("^"+text.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"$")}).waitFor();
      await page.goto(server.base+"?cover-prices=1#/home");
      await expectText(amount(),"$1,485.70");
      const coverHeight=(await page.locator("#dt-coverlive").boundingBox()).height;
      assert.equal(await page.locator("#dt-coverlive .dt-meta").textContent(),"$1,485.70");
      await go("#/decks");
      await expectText(amount(),"$1,485.70");
      await expectText(amount("otherprint"),"$1,383.70");
      await page.locator("#dt-unfinished .chip.draft").getByText(/99/).filter({visible:true}).waitFor();
      assert.equal(await amount("unfinished").count(),0);
      await go("#/list/partial");
      await expectText(value.locator("dd").first(),"$1,373.70");
      assert.equal(await value.locator("dd").count(),1,"only the estimated dollar value is shown");
      assert.equal(await value.getByText(/Partial total|unpriced/).count(),0);
      await go("#/deck/partial");
      await expectText(page.locator("#deck-workspace-price"),"$1,373.70");
      await page.locator('#deck-workspace-price[aria-label="Estimated USD deck value $1,373.70"]').waitFor();
      assert.equal(await page.locator("#deck-overview-price-note").count(),0);
      assert.equal(await page.locator("#listmain").getByText("Partial total",{exact:true}).count(),0);

      await go("#/list/coverlive");
      await expectText(value.locator("dd").first(),"$1,485.70");
      await page.locator("#g-sol-ring button.open").tap();
      const dialog=page.getByRole("dialog",{name:"Card viewer"});
      await dialog.getByRole("button",{name:/Change printing/}).tap();
      await page.locator('[data-pid="'+ring.id+'"]').tap();
      await page.locator('[data-fin="foil"]').tap();
      await page.getByRole("button",{name:"Use this printing",exact:true}).tap();
      await dialog.getByRole("button",{name:"Close and return"}).tap();
      await expectText(value.locator("dd").first(),"$1,546.80");
      await page.locator("#ubsave").tap();
      await go("#/deck/coverlive");
      await expectText(page.locator("#deck-workspace-price"),"$1,546.80");
      await go("#/home");
      await expectText(amount(),"$1,546.80");
      assert.equal((await page.locator("#dt-coverlive").boundingBox()).height,coverHeight);
      await go("#/decks");
      await expectText(amount("otherprint"),"$1,383.70");
      const calls=requestCount;
      latest="200.00";
      await page.clock.setFixedTime(new Date(Date.now()+7*3600000));
      await page.evaluate(()=>dispatchEvent(new Event("online")));
      await expectText(amount(),"$1,573.70");
      assert(requestCount>calls,"reconnect automatically fetches stale public quotes");
      await go("#/list/coverlive");
      await expectText(value.locator("dd").first(),"$1,573.70");
      latest=null;
      await page.clock.setFixedTime(new Date((await page.evaluate(()=>Date.now()))+7*3600000));
      await page.evaluate(()=>dispatchEvent(new Event("online")));
      await value.locator('dd[title*="estimated or last known"]').waitFor();
      assert.equal(await value.getByText(/estimated or last known/).count(),0,"estimated usage isn't a separate Decklist line");
      await expectText(value.locator("dd").first(),"$1,573.70");
      await go("#/deck/coverlive");
      await page.locator('#deck-workspace-price[aria-label*="estimated or last known"]').waitFor();
      assert.equal(await page.locator("#deck-overview-price-note").count(),0,"price coverage is accessible without a separate Overview line");
      await go("#/list/coverlive");
      await page.locator("#g-sol-ring button.open").tap();
      await dialog.getByRole("button",{name:/Change printing/}).tap();
      await page.locator('[data-pid="'+alt.id+'"]').tap();
      await page.locator('[data-fin="foil"]').tap();
      await page.getByRole("button",{name:"Use this printing",exact:true}).tap();
      await dialog.getByRole("button",{name:"Close and return"}).tap();
      await expectText(value.locator("dd").first(),"$1,383.70");
      await page.locator("#g-swamp button.open").tap();
      await dialog.getByRole("button",{name:"Remove a copy",exact:true}).tap();
      await dialog.getByRole("button",{name:"Close and return"}).tap();
      await expectText(value.locator("dd").first(),"$1,369.70");
      await go("#/decks");
      await page.locator("#dt-coverlive .chip.draft").getByText(/99/).waitFor();
      assert.equal(await amount().count(),0);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.coverlive.runs.length),0,"valuation does not require analysis");
      assert.deepEqual(errors,[]);
      console.log(device,width+": cover-only USD, matching details, partial disclosure, true per-deck finishes, online refresh, quantity and draft count passed");
      await context.close();
    }
  }finally{await browser.close();await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
