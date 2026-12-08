const assert=require('node:assert/strict'), path=require('node:path');
const {chromium,devices}=require('playwright');
const cards=require('./fixtures/viewer-printings.json');const card=cards.find(x=>x.set==='fic');
const base='http://127.0.0.1:8205/';
(async()=>{
const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
try{for(const device of ['iPhone 13','Pixel 7']){
const ctx=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
await ctx.addInitScript(()=>{window.EvercraftAccount={localAccess:()=>true};if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'QA'}})});
await ctx.route(u=>u.origin!==new URL(base).origin,route=>{
 const u=new URL(route.request().url());
 if(u.hostname==='cards.scryfall.io'||u.searchParams.get('format')==='image')return route.fulfill({path:path.resolve(__dirname,'../img/ghoulcaller-gisa-lg.webp'),contentType:'image/webp'});
 if(u.hostname==='api.scryfall.com'&&u.pathname.endsWith('/search'))return route.fulfill({json:{data:[card]}});
 if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/fic/359')return route.fulfill({json:card});
 return route.abort();
});
const page=await ctx.newPage();page.setDefaultTimeout(7000);
await page.goto(base+'#/list/gisa');
const viewer=page.getByRole('dialog',{name:'Card viewer'});
await page.getByRole('button',{name:/^Sol Ring.*open card detail/i}).tap({timeout:12000});
await viewer.getByRole('button',{name:/Change printing/i}).tap({timeout:10000});
const picker=page.locator('#pkprev');
await page.locator('#pkgrid [data-pid="'+card.id+'"]').tap();
const cart=picker.locator('.meta > .fin + .tcgi');
for(const [text,finish] of [[/^Non-foil/i,'Normal'],[/^Foil/i,'Foil']]){
 const button=picker.getByRole('radio',{name:text});
 await button.tap();assert.equal(await button.getAttribute('aria-checked'),'true');
 const link=new URL(await cart.getAttribute('href'));assert.match(link.pathname,new RegExp('/'+card.tcgplayer_id+'(?:/|$)'));assert.equal(link.searchParams.get('Printing'),finish);
 const dims=await cart.evaluate(node=>({margin:getComputedStyle(node).marginTop,gap:node.getBoundingClientRect().top-node.previousElementSibling.getBoundingClientRect().bottom}));
 assert.equal(dims.margin,'8px');assert(dims.gap>=7.9,JSON.stringify(dims));
}
await ctx.close();console.log(device+': 8px gap and exact printing link passed with both finishes');
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
