// Positive image-load smoke. The ordinary discovery journey retains its fully
// offline image-failure coverage. Here only exact real card image URLs may use
// the network; never substitute another illustration or a synthetic image.
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const mode=process.env.ENGINE==='webkit'?'webkit':'chromium';
(async()=>{
 const site=await serveHomeScreen(()=>process.cwd()),origin=new URL(site.base).origin;
 const b=await (mode==='webkit'?webkit:chromium).launch(mode==='chromium'?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}:{});
 try{
  const context=await b.newContext({...devices[mode==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(context,'Discovery Art QA',{prefs:{cxView:'discover'}});
  const imageRequests=[];
  await context.route(url=>url.origin!==origin,async route=>{
    const u=new URL(route.request().url());
    if(u.hostname==='cards.scryfall.io'&&route.request().resourceType()==='image'&&/^\/(?:art|art_crop|normal|large|small)\/front\/[a-f0-9]\/[a-f0-9]\/[a-f0-9-]{36}\.(?:webp|jpg|png)$/i.test(u.pathname)){imageRequests.push(u.href);return route.continue();}
    if(u.hostname==='api.scryfall.com'&&['/cards/search','/cards/autocomplete'].includes(u.pathname))return route.fulfill({json:{data:[],has_more:false}});
    return route.abort();
  });
  const page=await context.newPage();const errors=[],failed=[];page.on('pageerror',e=>errors.push(e.message));page.on("requestfailed",r=>{if(/cards\.scryfall\.io|commander-artwork/.test(r.url()))failed.push({url:r.url(),error:r.failure()?.errorText})});
  await page.goto(site.base+'#/cards/commanders');
  const feature=page.locator('.discovery-spotlight');await feature.waitFor({timeout:30000});
  try{await page.waitForFunction(()=>{const i=document.querySelector('.discovery-spotlight [data-editorial-kind=reviewed]');return i?.complete&&i.naturalWidth>0},null,{timeout:75000});}
  catch(error){console.error("art bootstrap diagnostics",JSON.stringify({state:await page.evaluate(()=>({bootstrap:document.documentElement.dataset.commanderArtworkBootstrap,feature:document.querySelector(".discovery-spotlight")?.innerHTML.slice(0,1500),reviewed:document.querySelectorAll("[data-editorial-kind=reviewed]").length})),requested:imageRequests.slice(0,15),failed:failed.slice(0,15),errors}));throw error;}
  const result=await feature.evaluate(el=>{const image=el.querySelector('[data-editorial-kind=reviewed]');return {url:image.src,width:image.naturalWidth,height:image.naturalHeight,credit:el.querySelector('.commander-editorial-credit')?.textContent,name:el.querySelector('h3')?.textContent}});
  assert.match(result.url,/^https:\/\/cards\.scryfall\.io\/(art|art_crop)\/front\//);assert(result.width>10&&result.height>10);assert.match(result.credit,/Art by .+ · .+/);assert(result.name);assert(imageRequests.includes(result.url));assert.deepEqual(errors,[]);
  if(process.env.EVERCRAFT_DISCOVERY_SHOTS){fs.mkdirSync(process.env.EVERCRAFT_DISCOVERY_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.EVERCRAFT_DISCOVERY_SHOTS,mode+'-390-real-reviewed-art.png')});}
  console.log(mode,'reviewed artwork image loaded at native dimensions with adjacent credit:',JSON.stringify(result));
 }finally{await b.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
