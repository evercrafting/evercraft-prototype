const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const snapshot=require('../rules5.json');
const base=process.env.EVERCRAFT_TEST_URL;
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
 const b=await(wk?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const c=await b.newContext({...devices[wk?'iPhone 13':'Pixel 7'],serviceWorkers:'block'});
  await c.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
  await c.addInitScript(()=>{
    window.__EC5_LOCAL_DECK_MODE=true;
    localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
    if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Rules QA'}});
  });
  const p=await c.newPage();
  p.setDefaultTimeout(12000);
  await p.goto(base+'#/tools/ask');
  async function ask(q,answer){
    await p.locator('#rqq').fill(q);
    await p.getByRole('button',{name:'Ask',exact:true}).tap();
    const heading=p.locator('#rans .ans-k');
    await heading.getByText(answer,{exact:true}).waitFor();
    return p.locator('#rans');
  }
  let ans=await ask('CR 704.5aa','Official rule 704.5aa');
  const canon=snapshot.rules.find(([id])=>id==='704.5aa')[1];
  assert.equal((await ans.locator('.ans-s').innerText()).replace(/\s+/g,' ').trim(),canon.replace(/\s+/g,' ').trim());
  if(process.argv.includes('--baseline')){
    await ask('What does CR 704.5AA say?','Interaction not resolved');
    console.log('BASELINE reproduction: natural exact request loses exact result.');
    return;
  }
  for(const text of ['What does CR 704.5AA say?','Please show me rule 704.5aa.','Quote CR 704.5aa','What is CR 704.5aa?']){
    ans=await ask(text,'Official rule 704.5aa');
    assert.equal((await ans.locator('.ans-s').innerText()).replace(/\s+/g,' ').trim(),canon.replace(/\s+/g,' ').trim());
    assert.match(await ans.innerText(),/Saved copy used/);
    assert.equal(await ans.getByRole('link',{name:'Wizards Comprehensive Rules'}).getAttribute('href'),snapshot.source);
  }
  await ask('What does rule 999.99 say?','Rule 999.99 was not found in this edition.');
  await ask('What does CR 704.5aa say about this creature?','Interaction not resolved');
  await ask('Does CR 704.5aa apply before CR 117.5?','Interaction not resolved');
  await ask('What is deathtouch?','Official glossary · Deathtouch');
  console.log('PASS exact lookup, source/text parity, unavailable rule, mixed questions and glossary');
  await c.close();
 }finally{await b.close()}
})().catch(x=>{console.error(x);process.exitCode=1});
