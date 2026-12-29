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
  const screen=page.locator('.magic-screen.primary-five'),hero=screen.locator('.magic-expansion-feature'),banner=screen.locator('.primary-five-banner img');
  await hero.waitFor();await banner.evaluate(i=>i.decode());await hero.locator('.magic-expansion-hero img').evaluate(i=>i.decode());await page.evaluate(()=>document.fonts.ready);
  assert.match(await banner.getAttribute('src'),/cosmic-vortex-painted-888\.webp$/);
  const title=await hero.locator('h3').innerText();assert.match(title,/Nauctis: The Sunken Realm/);
  assert.equal(await hero.locator('time').getAttribute('datetime'),'2027-02-05');assert.equal(await hero.locator('[data-magic-countdown]').innerText(),'52 days away');
  const releaseCredit=await hero.locator('figcaption').innerText();
  assert.match(releaseCredit,/Illustrated by MAKORON/);
  assert.doesNotMatch(releaseCredit,/©|Wizards of the Coast/);
  const geometry=await screen.evaluate(root=>{const rect=e=>e.getBoundingClientRect(),banner=rect(root.querySelector('.primary-five-banner')),toolbar=rect(root.querySelector('.magic-masthead')),hero=root.querySelector('.magic-expansion-feature'),art=rect(hero.querySelector('.magic-expansion-hero')),copy=rect(hero.querySelector('.magic-feature-copy'));return {width:root.clientWidth,overflow:root.scrollWidth>root.clientWidth+1,toolbarRight:toolbar.left>=banner.right-1,toolbarBelow:toolbar.top>=banner.bottom-1,artSeparate:hero.classList.contains('magic-expansion-cinematic')?(copy.top>=art.top&&copy.bottom<=art.bottom+1&&copy.left>=art.left-1):(copy.left>=art.right-1||copy.top>=art.bottom-1),targets:[...root.querySelectorAll('.magic-tabs a,.magic-masthead label')].map(e=>rect(e).height)};});
  assert(!geometry.overflow&&geometry.artSeparate&&geometry.targets.every(n=>n>=44),JSON.stringify(geometry));
  // Measure the actual in-flow edges (not just the CSS tokens). The carousel
  // and sticky rail have paint padding, and subgrid captions reserve a final
  // row track; these must not accidentally double the visible separation.
  const spacing=await screen.evaluate(root=>{
   const r=e=>e.getBoundingClientRect(),q=s=>root.querySelector(s),gap=(a,b)=>r(q(b)).top-r(q(a)).bottom;
   const grid=q(".magic-preview-results.directory-grid"),cards=[...grid.querySelectorAll(".directory-card")];
   const groups=[...root.querySelectorAll(".magic-preview-group")];
   const date=q(".magic-feature-date"),link=q(".magic-feature-product"),title=q(".magic-preview-heading>.magic-section-title");
   return {gutter:r(q(".magic-masthead")).left-r(root).left,headerSearch:gap(".primary-five-banner",".magic-masthead"),
    searchTabs:gap(".magic-masthead",".magic-tabs"),tabsHero:gap(".magic-tabs",".magic-expansion-feature"),
    heroSchedule:gap(".magic-expansion-feature",".magic-expansion-schedule"),
    scheduleTitleCard:gap(".magic-expansion-schedule>.magic-section-title",".magic-expansion-card"),
    cardHeading:gap(".magic-expansion-card",".magic-preview-heading"),
    headingChip:gap(".magic-preview-heading",".magic-preview-set-tab"),
    chipBanner:gap(".magic-preview-set-tab",".magic-preview-set-banner"),
    bannerCard:gap(".magic-preview-set-banner",".magic-preview-results.directory-grid"),
    upcomingGap:parseFloat(getComputedStyle(q(".magic-expansion-row")).columnGap),
    gridGap:r(cards[1]).left-r(cards[0]).right,
    gridRowGap:cards.length>3?r(cards[3]).top-Math.max(...cards.slice(0,3).map(e=>r(e).bottom)):null,
    groupVisualGap:groups.length>1?r(groups[1]).top-Math.max(...[...groups[0].querySelectorAll(".directory-card")].map(e=>r(e).bottom)):null,
    footerDateSafe:[...date.children].every(e=>r(e).bottom<=r(link).top+1||r(e).right<=r(link).left+1),
    headingSingleLine:r(title).height<=parseFloat(getComputedStyle(title).lineHeight)+1};
  });
  const close=(actual,expected,label)=>assert(Math.abs(actual-expected)<=1,label+": "+JSON.stringify(spacing));
  if(width<650)close(spacing.gutter,width<375?12:16,"page gutter");
  for(const [key,value] of Object.entries({headerSearch:20,searchTabs:12,tabsHero:20,heroSchedule:32,scheduleTitleCard:16,cardHeading:32,headingChip:16,chipBanner:16,bannerCard:12,upcomingGap:12,gridGap:12}))close(spacing[key],value,key);
  if(spacing.gridRowGap!==null)close(spacing.gridRowGap,20,"aligned grid row gap");
  if(spacing.groupVisualGap!==null)assert(spacing.groupVisualGap>=31,"groups require at least 32px visual separation: "+JSON.stringify(spacing));
  assert(spacing.footerDateSafe,"countdown text must not cross into neighboring footer controls");
  assert(spacing.headingSingleLine,"Recently Revealed must not wrap at normal text sizes");
  const heroText=await hero.evaluate(card=>{
   const h=card.querySelector('.magic-feature-copy h3').getBoundingClientRect(),credit=card.querySelector('.magic-expansion-hero figcaption'),art=card.querySelector('.magic-expansion-hero').getBoundingClientRect();
   const range=document.createRange();range.selectNodeContents(credit);const c=range.getBoundingClientRect();
   const foot=card.querySelector('.magic-expansion-foot'),f=foot.getBoundingClientRect();
   return {titleBottom:h.bottom,creditTop:c.top,titleTop:h.top,artTop:art.top,contained:[...foot.querySelectorAll('.magic-feature-date>*,.magic-feature-product,.release-product-actions')].every(e=>{const r=e.getBoundingClientRect();return r.left>=f.left-1&&r.right<=f.right+1&&r.top>=f.top-1&&r.bottom<=f.bottom+1;})};
  });
  assert(heroText.titleTop>=heroText.artTop-1&&heroText.titleBottom<=heroText.creditTop+1&&heroText.contained,"Release title, artwork credit and footer controls never overlap: "+JSON.stringify(heroText));
  const signature=async(root,selectors)=>root.evaluate((node,selectors)=>Object.fromEntries(selectors.map(sel=>{
   const e=node.querySelector(sel),s=getComputedStyle(e),b=e.getBoundingClientRect();
   return [sel,{style:Object.fromEntries(["display","gridTemplateColumns","gap","padding","borderTopWidth","borderTopStyle","borderTopLeftRadius","backgroundColor","color","fontSize","fontWeight","objectFit"].map(k=>[k,s[k]])),size:[Math.round(b.width*10)/10,Math.round(b.height*10)/10]}];
  })),selectors);
  const visual={hero:await signature(screen,[".primary-five-banner",".magic-masthead",".magic-tabs",".magic-expansion-feature",".magic-expansion-hero",".magic-feature-copy"]),placement:{toolbarRight:geometry.toolbarRight,toolbarBelow:geometry.toolbarBelow,artSeparate:geometry.artSeparate}};
  if(process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN+'-hero.png',scale:'css'});
  const footerGeometry=()=>hero.evaluate(card=>{
   const rect=s=>card.querySelector(s).getBoundingClientRect();
   const face=rect('.magic-bell-face'),foot=rect('.magic-expansion-foot'),link=rect('.magic-feature-product'),date=rect('.magic-feature-date'),target=rect('.release-reminder');
   return {inset:card.getBoundingClientRect().right-face.right,footerInset:foot.right-face.right,faceLeft:face.left,linkLeft:link.left,overlap:(date.right>link.left+1&&date.bottom>link.top+1)||link.right>face.left+1,target:target.height};
  });
  const reminder=hero.getByRole('checkbox',{name:/Remind me at release/});const unchecked=await footerGeometry();
  assert(Math.abs(unchecked.footerInset-10)<=1&&!unchecked.overlap&&unchecked.target>=44,JSON.stringify(unchecked));
  await reminder.check();assert(await reminder.isChecked());const checked=await footerGeometry();
  assert(Math.abs(checked.footerInset-10)<=1&&!checked.overlap&&Math.abs(checked.faceLeft-unchecked.faceLeft)<=1&&Math.abs(checked.linkLeft-unchecked.linkLeft)<=1,JSON.stringify(checked));
  await reminder.uncheck();assert(!await reminder.isChecked());
  const grid=screen.locator('.magic-preview-results.directory-grid').first();await grid.waitFor();
  const count=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);assert.equal(count,3);
  visual.grid=await signature(screen,[".magic-preview-results.directory-grid",".magic-preview-results .directory-card-art"]);
  if(process.env.EVERCRAFT_RELEASE_RECORD)fs.writeFileSync(process.env.EVERCRAFT_RELEASE_RECORD,JSON.stringify(visual,null,2));
  if(process.env.EVERCRAFT_RELEASE_REFERENCE)assert.deepEqual(visual,JSON.parse(fs.readFileSync(process.env.EVERCRAFT_RELEASE_REFERENCE,"utf8")),"New Releases must reproduce approved pre-#687 geometry and styling");
  const layout=screen.getByRole('button',{name:'Preview list view',exact:true}),history=await page.evaluate(()=>history.length);await layout.click();await screen.locator('.magic-preview-results.directory-list').first().waitFor();assert(await screen.locator('.magic-preview-results.directory-list>.fitem-row').first().evaluate(e=>e.getBoundingClientRect().height>=76));assert.equal(await page.evaluate(()=>history.length),history);await screen.getByRole('button',{name:'Preview grid view',exact:true}).click();await grid.waitFor();
  if(process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN){await grid.scrollIntoViewIfNeeded();await page.screenshot({path:process.env.EVERCRAFT_RELEASE_RESPONSIVE_SCREEN+'-grid.png',scale:'css'});}
  await screen.getByRole('tab',{name:'Commander Precons',exact:true}).click();const firstPrecon=screen.locator('[data-release-id="precon:nac:blood-in-the-water"]');await firstPrecon.waitFor();
  const productSpacing=async()=>screen.evaluate(root=>{const grid=root.querySelector(".magic-product-grid"),heading=grid.closest("section").querySelector("h2"),rect=e=>e.getBoundingClientRect();return {gap:parseFloat(getComputedStyle(grid).rowGap),headingGap:rect(grid).top-rect(heading).bottom,overflow:root.scrollWidth>root.clientWidth+1}});
  assert.deepEqual(await productSpacing(),{gap:16,headingGap:16,overflow:false});
  if(width>=375&&width<600){const inset=await firstPrecon.evaluate(c=>c.getBoundingClientRect().right-c.querySelector('.magic-bell-face').getBoundingClientRect().right);assert(Math.abs(inset-unchecked.inset)<=1.5,JSON.stringify({preconInset:inset,expansionInset:unchecked.inset}));}await screen.getByRole('tab',{name:'Secret Lair',exact:true}).click();await screen.locator('[data-release-id="secret_lair:doomsdrop"]').waitFor();
  const lairSpacing=await productSpacing();assert.equal(lairSpacing.gap,16);assert(!lairSpacing.overflow);
  await screen.getByRole('tab',{name:'Card Previews',exact:true}).click();await hero.waitFor();assert.equal(await hero.locator('h3').innerText(),title);assert.deepEqual(errors,[]);
  console.log(wk?'webkit':'chromium',width,'PASS New Releases original artwork and credits, verified countdown, reminders, tabs and adaptive card grid');
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
