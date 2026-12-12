const assert=require('node:assert/strict');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]);
const base='https://joinevercraft.com/', app='https://evercrafting.github.io/evercraft-prototype/';
const headers=Object.fromEntries(fs.readFileSync(path.join(root,'_headers'),'utf8').trim().split('\n').slice(1).map(line=>{
  const i=line.indexOf(':');return [line.slice(0,i).trim(),line.slice(i+1).trim()];
}));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.jpg':'image/jpeg'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
 for(const device of ['iPhone 13','Pixel 7']){
  const ctx=await browser.newContext(devices[device]);
  const failures=[];
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
    if(u.origin+'/'!==base||!file.startsWith(root+path.sep)||!fs.existsSync(file)){
      failures.push(u.pathname);return route.abort();
    }
    await route.fulfill({path:file,headers,contentType:types[path.extname(file)]});
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>failures.push(e.message));
  for(const route of ['','invite/','join/']){
    await page.goto(base+route);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),base+route);
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'),base+route);
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),base+'invite/social-v2.jpg');
    const button=page.locator('a.join');
    assert.equal(await button.getAttribute('href'),app+'#/signin');
    const hash='#/account-friends?friend=AB12CD34EF56';
    await page.goto(base+route+hash);
    await page.getByRole('link',{name:'Open friend invitation'}).waitFor();
    assert.equal(await button.getAttribute('href'),app+hash);
    for(const bad of [hash+'&friend=AB12CD34EF56','#/account-friends?friend=BAD','#access_token=fixture','?next=foreign'+hash]){
      await page.goto(base+route+bad);
      await page.waitForFunction(expected=>document.querySelector('a.join')?.href===expected,app+'#/signin');
    }
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await page.getByRole('link',{name:'Privacy'}).click();
  await page.getByRole('heading',{level:1,name:'EverCraft privacy'}).waitFor();
  await page.goto(base+'terms/');
  assert.equal(await page.getByText('Read the current EverCraft terms of use').getAttribute('href'),'https://evercraft.evercraft-app.workers.dev/terms');
  assert.deepEqual(failures,[]);
  console.log(device,'entry, invite, hash changes, previews, legal and storage isolation passed');
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
