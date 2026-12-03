const assert=require('node:assert/strict');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const fs=require('node:fs');
const root=require("node:path").resolve(__dirname,"..");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8213/";
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block',reducedMotion:'reduce'});
  await context.addInitScript(()=>{if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'QA'}})});
  await context.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  const card={s:'grand-arbiter-augustin-iv',n:'Grand Arbiter Augustin IV',tl:'Legendary Creature — Human Advisor',ot:'Spells your opponents cast cost {1} more to cast.',ci:['W','U'],legal:'legal',sec:'Creature',mc:'{2}{W}{U}',mv:4};
  await context.route('**/owner5.js*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(root+'/owner5.js','utf8')+';window.EC5_OWNER.cards['+JSON.stringify(card.s)+']='+JSON.stringify(card)+';'}));
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(base+'#/list/gisa');
  const tomb=page.getByRole('button',{name:/Ancient Tomb.*Game Changer.*open card detail/});
  await tomb.click();
  assert.match(await page.locator('#vinfo').innerText(),/Game Changer/);
  await page.getByRole('button',{name:'Close and return'}).click();
  await page.evaluate(slug=>{
    const state=JSON.parse(localStorage.ec5);
    const deck=state.decks.gandalf;
    delete deck.cards[deck.cmd[0]];
    deck.cmd=[slug]; deck.cards[slug]=1;
    localStorage.ec5=JSON.stringify(state);
  },card.s);
  await page.goto(base+'?gc-audit=1#/list/gandalf');
  await page.reload();
  await page.getByRole('button',{name:/Grand Arbiter Augustin IV.*Game Changer.*open card detail/}).click();
  assert.match(await page.locator('#vinfo').innerText(),/Game Changer/);
  console.log('Ancient Tomb and Grand Arbiter badges passed in decklist and viewer.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
