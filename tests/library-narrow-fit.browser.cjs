const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const hosted=process.env.EVERCRAFT_TEST_URL;
 if(hosted)assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(hosted));
 const server=hosted?null:await serveHomeScreen(()=>process.cwd()),origin=hosted||server.base;
 const wk=engine==="webkit",b=await (wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{for(const width of [320,340,390,920]){
 const ctx=await b.newContext({...devices[width>=920?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
 const decks=Object.fromEntries([["gandalf","Gandalf the White","gandalf-the-white"],["mdfc","MDFC sample","gandalf-the-white"],["kaalia","Kaalia of the Vast","kaalia-of-the-vast"],["gisa","Ghoulcaller Gisa","ghoulcaller-gisa"]].map(([id,name,cmd])=>[id,{id,name,kind:id==="mdfc"?"test":"sample",cmd:[cmd],cards:{[cmd]:1},pr:{},cover:null,runs:[],status:"draft",newAt:{},notes:[],tests:[],opened:1700000000000,created:1700000000000,edited:1700000000000}]));
 await useLocalLibrary(ctx,"Library narrow-fit QA",{decks});
 const rootUrl=new URL(origin),root=process.cwd();
 await ctx.route("**/*",r=>{const req=r.request(),u=new URL(req.url());
  if(u.hostname==="api.scryfall.com"&&u.pathname.startsWith("/cards/")){
   const headers={"access-control-allow-origin":rootUrl.origin,"access-control-allow-methods":"GET, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"accept, content-type","vary":"Origin"};
   if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
   if(req.method()==="GET")return r.fulfill({status:503,contentType:"application/json",headers,json:{object:"error",code:"service_unavailable",details:"Isolated narrow layout QA: external card service unavailable"}});
   return r.abort();
  }
  if(req.method()!=="GET")return r.abort();
  if(rootUrl.hostname==="evercrafting.github.io"&&u.href==="https://joinevercraft.com/manifest.webmanifest")return r.continue();
  if(u.origin!==rootUrl.origin||!u.pathname.startsWith(rootUrl.pathname))return r.abort();
  let name=u.pathname.slice(rootUrl.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";
  const file=path.resolve(root,name);return file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.continue():r.abort();
 });
 const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"#/decks",{waitUntil:"domcontentloaded"});
 const search=page.getByRole("searchbox",{name:"Search decks"});await search.waitFor();
 await page.evaluate(()=>document.fonts.ready);
 const sort=page.getByRole("combobox",{name:"Sort decks"});
 const measure=()=>search.evaluate(el=>{
  const wrapper=el.closest(".library-search"),sort=el.closest(".libtools").querySelector(".sortsel"),sel=sort.querySelector("select"),sc=getComputedStyle(el),ps=getComputedStyle(el,"::placeholder"),calc=document.createElement("canvas").getContext("2d");
  const font=[ps.fontStyle,ps.fontWeight,ps.fontSize,ps.fontFamily].join(" ");calc.font=font;
  const spacing=parseFloat(ps.letterSpacing)||0;
  const width=calc.measureText(el.placeholder).width+spacing*(el.placeholder.length-1);
  const r=el.getBoundingClientRect(),avail=r.width-parseFloat(sc.paddingInlineStart)-parseFloat(sc.paddingInlineEnd)-parseFloat(sc.borderInlineStartWidth)-parseFloat(sc.borderInlineEndWidth);
  const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
  return {text:el.placeholder,font,fontSize:sc.fontSize,letterSpacing:ps.letterSpacing,width,avail,shortfall:width-avail,search:rect(wrapper),sort:rect(sort),select:rect(sel),input:rect(el),data:sel.value,scroll:document.documentElement.scrollWidth>innerWidth};
 });
 const fit=await measure();console.log(engine,width,"SOURCE",JSON.stringify(fit));
 if(process.env.EVERCRAFT_QA_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_QA_SHOTS,engine+"-"+width+"-source.png")});
 assert.equal(fit.text,"Search decks");assert.equal(fit.fontSize,"16px");assert(!fit.scroll);
 assert(fit.search.h>=44&&fit.sort.h>=44);assert(fit.select.w>=44);
 // WebKit's native search decorations require additional room beyond canvas text width.
 assert(fit.avail-fit.width>=16,"Native placeholder fit reserve at "+width+"px");
 if(width<=340){
  const pads=await search.evaluate(el=>[getComputedStyle(el.closest(".library-search")).paddingInlineStart,getComputedStyle(el.closest(".libtools").querySelector(".sortsel")).paddingInlineStart]);
  assert.deepEqual(pads,["10px","6px"]);
 }
 await search.fill("Gandalf");assert(await page.locator("#dlist").getByText("Gandalf the White",{exact:false}).count()>0);await search.fill("");
 const old=await sort.inputValue(),opts=await sort.locator("option").evaluateAll(o=>o.map(x=>x.value));await sort.selectOption(opts.find(x=>x!==old));assert.notEqual(await sort.inputValue(),old);await sort.selectOption(old);assert.equal(await sort.inputValue(),old);
 assert.deepEqual(errors,[]);await ctx.close();
 }}finally{await b.close();if(server)await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
