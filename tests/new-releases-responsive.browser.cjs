const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit',width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch():chromium.launch({args:['--no-sandbox'],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  const ctx=await browser.newContext({...width<1024?devices[wk?'iPhone 13':'Pixel 7']:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,serviceWorkers:'block',timezoneId:'America/Chicago',reducedMotion:'reduce'});
  if(process.env.EVERCRAFT_NAV_INSTALLED==='1')await ctx.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  await useLocalLibrary(ctx,'Release presentation QA');
  await ctx.addInitScript(()=>{const orig=window.fetch.bind(window);window.fetch=(input,options)=>{const url=new URL(input instanceof Request?input.url:String(input),location.href);return /^https?:$/.test(url.protocol)&&url.origin!==location.origin?Promise.resolve(new Response('{}',{status:503,headers:{'content-type':'application/json'}})):orig(input,options);};});
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
   const id=/([a-f0-9-]{36})\.[a-z]+(?:$|\?)/i.exec(r.request().url())?.[1],file=id&&path.join(process.cwd(),'img/upcoming',id+'.webp');
   return file&&fs.existsSync(file)?r.fulfill({path:file,contentType:'image/webp'}):r.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  await page.clock.setFixedTime(new Date('2026-12-15T18:00:00Z'));
  await page.goto(host.base+'#/new/previews');
  const screen=page.locator('.magic-release-workspace'),hero=screen.locator('.magic-expansion-feature'),banner=screen.locator('.primary-five-banner img');
  await hero.waitFor();await banner.evaluate(i=>i.decode());await hero.locator('.magic-expansion-hero img').evaluate(i=>i.decode());await page.evaluate(()=>document.fonts.ready);
  assert.match(await banner.getAttribute('src'),/voyager-888\.webp$/);
  const title=await hero.locator('h3').innerText();assert.match(title,/Nauctis: The Sunken Realm/);
  assert.equal(await hero.locator('time').getAttribute('datetime'),'2027-02-05');assert.equal(await hero.locator('[data-magic-countdown]').innerText(),'52 days away');
  assert.match(await hero.locator('figcaption').innerText(),/MAKORON/);
  const geometry=await screen.evaluate(root=>{const rect=e=>e.getBoundingClientRect(),banner=rect(root.querySelector('.primary-five-banner')),toolbar=rect(root.querySelector('.magic-toolbar')),hero=root.querySelector('.magic-expansion-feature'),art=rect(hero.querySelector('.magic-expansion-hero')),copy=rect(hero.querySelector('.magic-feature-copy'));return {width:root.clientWidth,overflow:root.scrollWidth>root.clientWidth+1,toolbarRight:toolbar.left>=banner.right-1,toolbarBelow:toolbar.top>=banner.bottom-1,artSeparate:copy.left>=art.right-1||copy.top>=art.bottom-1,targets:[...root.querySelectorAll('.magic-tabs a,.magic-toolbar input')].map(e=>rect(e).height)};});
  assert(!geometry.overflow&&geometry.artSeparate&&geometry.targets.every(n=>n>=44),JSON.stringify(geometry));
  if(width>=650)assert(geometry.toolbarRight&&geometry.width>=Math.min(width,1120)-3);else assert(geometry.toolbarBelow);
  if(process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN+'-hero.png',scale:'css'});
  const reminder=hero.getByRole('checkbox',{name:/Remind me at release/});await reminder.check();assert(await reminder.isChecked());await reminder.uncheck();assert(!await reminder.isChecked());
  const grid=screen.locator('.magic-preview-results.directory-grid').first();await grid.waitFor();
  const count=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);assert.equal(count,width<360?2:width<650?3:width<1000?4:5);
  const layout=screen.getByRole('button',{name:'Preview list view',exact:true}),history=await page.evaluate(()=>history.length);await layout.click();await screen.locator('.magic-preview-results.directory-list').first().waitFor();assert.equal(await page.evaluate(()=>history.length),history);await screen.getByRole('button',{name:'Preview grid view',exact:true}).click();await grid.waitFor();
  if(process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN){await grid.scrollIntoViewIfNeeded();await page.screenshot({path:process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN+'-grid.png',scale:'css'});}
  await screen.getByRole('tab',{name:'Commander Precons',exact:true}).click();await screen.locator('[data-release-id="precon:nac:blood-in-the-water"]').waitFor();await screen.getByRole('tab',{name:'Secret Lair',exact:true}).click();await screen.locator('[data-release-id="secret_lair:doomsdrop"]').waitFor();
  await screen.getByRole('tab',{name:'Card Previews',exact:true}).click();await hero.waitFor();assert.equal(await hero.locator('h3').innerText(),title);assert.deepEqual(errors,[]);
  console.log(wk?'webkit':'chromium',width,'PASS New Releases original artwork and credits, verified countdown, reminders, tabs and adaptive card grid');
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
