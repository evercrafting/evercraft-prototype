const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT);
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const prints=[{"n":"Druid's Call","oid":"e71f4fe8-2ecd-450b-8c41-5e38d749f59d","s":"artwork-perf-qa-00","uuid":"d9e74d56-a285-42d0-9c56-b136ad28a3bb","set":"sld","cn":"2583","finish":"foil"},{"n":"Honored Dreyleader","oid":"44bffa3e-4d31-4f9b-829c-e2066ab2f641","s":"artwork-perf-qa-01","uuid":"4603aa75-3055-4e62-b205-a0ecf8461196","set":"sld","cn":"2584","finish":"foil"},{"n":"Scurry of Squirrels","oid":"3beed054-a099-4887-b1bd-39cf9e514e94","s":"artwork-perf-qa-02","uuid":"19cd0c16-ade9-4d13-be15-678d24ee45c0","set":"sld","cn":"2585","finish":"foil"},{"n":"Squirrel Nest","oid":"2d584333-b25e-4291-a2c9-80c6d9f8732a","s":"artwork-perf-qa-03","uuid":"2199881a-e3b2-4a98-8ef0-749d9ce8204e","set":"sld","cn":"2586","finish":"foil"},{"n":"Sol Ring","oid":"6ad8011d-3471-4369-9d68-b264cc027487","s":"artwork-perf-qa-04","uuid":"a582a225-07f9-4770-885b-bfa99290c049","set":"sld","cn":"2587","finish":"foil"},{"n":"Swarmyard","oid":"4b508087-99da-4eb1-8b12-29162f2ec85d","s":"artwork-perf-qa-05","uuid":"ac677309-846e-4bd8-8263-5d5bcf130083","set":"sld","cn":"2588","finish":"foil"},{"n":"Wrath of God","oid":"34515b16-c9a4-4f98-8c77-416a7a523407","s":"artwork-perf-qa-06","uuid":"5658704b-0155-4058-83e7-73d77dc245fa","set":"sld","cn":"2600","finish":"foil"},{"n":"Bolt Bend","oid":"c20a96f7-aa5a-4c15-b8b1-806685c99b27","s":"artwork-perf-qa-07","uuid":"aa9e7450-d3ca-4289-ad5f-857e74acc0d5","set":"sld","cn":"2601","finish":"foil"},{"n":"Whir of Invention","oid":"152b91c9-cc07-4ca8-944f-9bc2242a2283","s":"artwork-perf-qa-08","uuid":"83cb66df-44c8-4d4d-9625-d958811412d1","set":"sld","cn":"2602","finish":"foil"},{"n":"Decree of Pain","oid":"932668fa-d6e3-41c0-ad0c-8e0a00e68d11","s":"artwork-perf-qa-09","uuid":"8e652422-c97f-4b5d-95cc-b84c330da09e","set":"sld","cn":"2603","finish":"foil"},{"n":"Red Elemental Blast","oid":"bb329a5c-b9f9-4973-a53f-090024146325","s":"artwork-perf-qa-10","uuid":"caf0ac88-425b-4a3a-ab7e-13394345005a","set":"sld","cn":"2604","finish":"foil"},{"n":"Blue Elemental Blast","oid":"65e1558c-6b09-4ddc-b520-f19f4fb972af","s":"artwork-perf-qa-11","uuid":"0f9fef7d-7e55-4f94-a5e0-6707ab26835e","set":"sld","cn":"2605","finish":"foil"},{"n":"Praetor's Grasp","oid":"6d56aeb1-0a50-46b6-abdb-cd6575a98dc3","s":"artwork-perf-qa-12","uuid":"c89ac5e4-8b53-45f3-9b2d-9a3751e07e48","set":"sld","cn":"2606","finish":"foil"},{"n":"Court of Ambition","oid":"652e71a9-e46f-41b3-8695-76b3606b1955","s":"artwork-perf-qa-13","uuid":"dc4b4ac5-aad4-488e-b5e1-7ccc52a936c9","set":"sld","cn":"2607","finish":"foil"},{"n":"Infernal Grasp","oid":"94f0a572-e91c-4b56-a5d1-6cbbeabd210d","s":"artwork-perf-qa-14","uuid":"7fd28504-916f-4b9e-8f44-124e3579ee68","set":"sld","cn":"2608","finish":"foil"},{"n":"Necropotence","oid":"94a844d2-0574-45a7-b347-e0e329767c42","s":"artwork-perf-qa-15","uuid":"d50d9897-b741-4ac9-ad87-1777ec194260","set":"sld","cn":"2609","finish":"foil"},{"n":"Command Tower","oid":"0895c9b7-ae7d-4bb3-af17-3b75deb50a25","s":"artwork-perf-qa-16","uuid":"c83d68e4-0437-4708-af34-cac961e8266d","set":"sld","cn":"2610","finish":"foil"},{"n":"Weathered Wayfarer","oid":"1093fdb6-bd4f-46a8-92e3-5aa46b52bb4f","s":"artwork-perf-qa-17","uuid":"36ec445a-62ba-40dc-8793-547dc11110bb","set":"sld","cn":"2921","finish":"foil"},{"n":"Sandwurm Convergence","oid":"429eff2b-635b-43f6-b20f-82e25992c0b9","s":"artwork-perf-qa-18","uuid":"d846ccfe-e4d3-48cb-b334-76e1880636d5","set":"sld","cn":"2922","finish":"foil"},{"n":"Blackblade Reforged","oid":"dca51281-fb21-45b6-beb4-1f13397caee2","s":"artwork-perf-qa-19","uuid":"d2a55e37-02bc-4436-8439-113dac3a9894","set":"sld","cn":"2923","finish":"foil"},{"n":"Quicksilver Amulet","oid":"e1096a98-a631-43f5-97d8-325001d608b3","s":"artwork-perf-qa-20","uuid":"a4ee9949-b9dc-465e-aa68-aae5df3d296b","set":"sld","cn":"2924","finish":"foil"},{"n":"Halo Fountain","oid":"36a9de4c-8073-475d-8679-e50844eef09e","s":"artwork-perf-qa-21","uuid":"e881bf86-4e57-4995-a498-261ad0addc10","set":"sld","cn":"2926","finish":"foil"}];
const ids=new Set(prints.map(x=>x.uuid));
const uri=(kind,id)=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const cards={},pr={},cardDB={};
for(const x of prints){
 cards[x.s]=1;
 pr[x.s]={id:x.uuid,set:x.set,cn:x.cn,lang:"en",normal:uri("normal",x.uuid),large:uri("large",x.uuid),finish:x.finish};
 cardDB[x.s]={n:x.n,s:x.s,sid:x.uuid,oid:x.oid,set:x.set,cn:x.cn,lang:"en",tl:"Creature",sec:"Creature",legal:"legal",ci:[],kw:[],fin:[x.finish],mv:2,mc:"{2}",remote:pr[x.s]};
}
const deckId="qa-cold-image-queue";
const state={cardDB,decks:{[deckId]:{id:deckId,kind:"import",name:"Disposable artwork observer QA",cmd:["ghoulcaller-gisa"],cards:{...cards,"ghoulcaller-gisa":1,swamp:77},pr,runs:[],notes:[],tests:[],opened:1,created:1,edited:1,status:"complete",newAt:{}}}};
const snapshot=(rows,phase)=>{const a=rows.filter(x=>x.phase===phase);return {normal:new Set(a.filter(x=>x.kind==="normal").map(x=>x.url)).size,large:new Set(a.filter(x=>x.kind==="large").map(x=>x.url)).size,totalRequests:a.length}};
async function main(){
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const site=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({
   executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--disk-cache-size=1048576"]
 }));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await ctx.addInitScript(()=>{const real=matchMedia.bind(window);window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:real(q);});
  await useLocalLibrary(ctx,"Disposable queue QA",state);
  const testImage=/^https:\/\/cards\.scryfall\.io\/(normal|large)\/front\/[a-f0-9]\/[^/]+\/([a-f0-9-]{36})\.jpg$/;
  const rows=[]; let phase="cold";
  await ctx.route(u=>u.origin!==new URL(site.base).origin,r=>{
    const url=r.request().url(),m=url.match(testImage);
    if(!m||!ids.has(m[2]))return r.abort();
    rows.push({phase,url,kind:m[1]});
    return r.fulfill({contentType:"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"},body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#222"/></svg>'});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  await p.goto(site.base+"#/list/"+deckId,{waitUntil:"domcontentloaded"});
  const grid=p.locator("#sec-Creature .grid");
  await grid.waitFor();
  await p.waitForFunction(()=>[...document.querySelectorAll("#sec-Creature img.cardimg")].some(i=>i.naturalWidth));
  assert.equal(await grid.locator("button.open").count(),prints.length);
  await p.waitForTimeout(2400);
  const cold=snapshot(rows,"cold");
  const visible=await grid.locator("img.cardimg").evaluateAll(xs=>xs.filter(x=>{const r=x.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0}).length);
  console.log(JSON.stringify({stage:"cold",engine:wk?"WebKit":"Chromium",visible,deckTiles:prints.length,cold}));
  phase="scroll";
  const target=p.locator("#g-"+prints[15].s+" button.open");
  await target.scrollIntoViewIfNeeded();
  await p.waitForTimeout(2400);
  const scroll=snapshot(rows,"scroll");
  console.log(JSON.stringify({stage:"scroll",scroll}));
  const before=await target.boundingBox();
  assert(before);
  phase="intent";
  await target.tap();
  const viewer=p.getByRole("dialog",{name:"Card viewer",exact:true});
  await viewer.waitFor();
  const candidate=prints[15];
  await p.waitForFunction(id=>[...document.querySelectorAll(".viewer img")].some(i=>i.naturalWidth&&i.src.includes(id)&&/\/large\/front\//.test(i.src)),candidate.uuid);
  await p.keyboard.press("Escape");
  await viewer.waitFor({state:"hidden"});
  const after=await target.boundingBox();
  const intent=snapshot(rows,"intent");
  assert(after);
  assert(Math.abs(after.y-before.y)<=3,"viewer close retained the card's scroll location");
  assert(await p.evaluate(({deckId,pr})=>JSON.stringify(JSON.parse(localStorage.ec5).decks[deckId].pr)===JSON.stringify(pr),{deckId,pr}));
  console.log(JSON.stringify({stage:"viewer",verified:candidate.cn,finish:candidate.finish,intent,scrollDelta:after.y-before.y}));
  assert(cold.normal>0,"visible thumbnails still load");
  assert.equal(cold.large,0,"no unrelated speculative full artwork on cold Decklist");
  assert.equal(scroll.large,0,"no full artwork until actual Viewer intent");
  assert(intent.large>0,"the full-resolution image still loads on intent");
 } finally{await browser.close();await site.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1});
