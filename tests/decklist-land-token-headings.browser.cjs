const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:3000/";
const modalA="sejiri-shelter-sejiri-glacier";
const modalB="emeria-s-call-emeria-shattered-skyclave";
async function run(browser,device){
  const context=await browser.newContext({...devices[device],viewport:{width:320,height:780},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
    await context.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
    await context.addInitScript(({modalA,modalB})=>{
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.getItem("ec5")){
        const common={kind:"sample",cmd:["gandalf-the-white"],pr:{},newAt:{},status:"draft",notes:[],tests:[],runs:[],opened:1,created:1,edited:1,target:3};
        const onlymodal={...common,id:"onlymodal",name:"Only spell-faced lands",cards:{"gandalf-the-white":1,[modalA]:1,[modalB]:1}};
        const regular={...common,id:"regular",name:"Regular land",cards:{"gandalf-the-white":1,plains:36}};
        localStorage.ec5=JSON.stringify({decks:{onlymodal,regular}});
      }
    },{modalA,modalB});
    const page=await context.newPage();
    const land=page.locator("#sec-Land .dsec-h");
    const token=page.locator("#sec-Tokens");
    const heading=()=>land.locator(".land-mdfc-summary");
    const count=()=>land.locator(".c").innerText();
    async function check(ordinary,summary){
      await land.waitFor();
      assert.equal(await count(),ordinary);
      if(summary)assert.equal(await heading().innerText(),summary);
      else assert.equal(await heading().count(),0);
      assert.equal(await page.locator("#landnote,#sec-Land .snote,#sec-Tokens .snote").count(),0);
      await token.getByRole("heading",{name:"Tokens",exact:true}).waitFor();
      assert.equal(await token.getByText(/Tokens this deck can create|No card in this deck makes a token/).count(),0);
      assert.ok(await land.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"the count must fit at 320px");
    }
    async function remove(id,deck){
      await page.locator("#g-"+id+" button.open").tap();
      const viewer=page.getByRole("dialog",{name:"Card viewer"});
      await viewer.locator('button[data-a="remove"]').tap();
      await viewer.waitFor({state:"detached"});
      await page.waitForURL(new RegExp("#/list/"+deck+"$"));
    }
    await page.goto(base+"#/list/mdfc");
    await check("(36)","38 including MDFCs");
    if(process.env.EVERCRAFT_LAND_SHORT)return;
    await remove(modalA,"mdfc");
    await check("(36)","37 including MDFC");
    await page.locator("#ubundo").tap();
    await check("(36)","38 including MDFCs");
    await page.goto(base+"#/list/regular");
    await check("36",null);
    await page.goto(base+"#/list/onlymodal");
    await check("(0)","2 including MDFCs");
    assert.equal(await page.locator("#sec-Land button.dsec-h").count(),0);
    assert.equal(await page.locator("#sec-Land .gc").count(),0);
    await remove(modalA,"onlymodal");
    await check("(0)","1 including MDFC");
    await remove(modalB,"onlymodal");
    await land.waitFor({state:"detached"});
    await page.locator("#ubundo").tap();
    await check("(0)","1 including MDFC");
    console.log(device+": 36+2, ordinary only, MDFC only, remove/Undo, clean Tokens heading and 320px fit passed");
  }finally{await context.close()}
}
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{for(const d of wk||process.env.EVERCRAFT_LAND_SHORT?["iPhone 13"]:["iPhone 13","Pixel 7"])await run(browser,d);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
