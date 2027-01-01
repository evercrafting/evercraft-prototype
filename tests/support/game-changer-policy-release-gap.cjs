// After an app release the published Commander seal still names the previous Pages revision until renewal.
// Game Changer badges must keep showing from the policy verified before, unless the stored policy was tampered.
// Reuses the browser page and verified policy from the existing rate-limit check.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const GC=["drannith-magistrate","the-one-ring"];
const KEY="evercraft:commander-policy:last-verified:v1";

function previousShellIndex(){
 const html=readFileSync(join(__dirname,"../..","index.html"),"utf8");
 const shellVersion=html.match(/<meta name="evercraft-shell-version" content="([^"]+)">/)[1];
 const appPin=html.match(/app\.js\?v=(5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?)/)[1];
 return html.replaceAll(shellVersion,"ec5.0.release-previous-shell").replaceAll(appPin,appPin.replace(/release-[a-f0-9]{8}/,"release-00000000"));
}

// Observe completion only on the local test server; the production runtime is unchanged.
function observePolicy(name,bytes){
 if(name!=="/commander-policy/v1/pages-commander-runtime-v1.mjs")return bytes;
 const source=bytes.toString(),marker="export async function bootPagesCommanderPolicy(";
 assert.equal(source.split(marker).length,2,"Commander policy entry point");
 return source.replace(marker,"async function observedBootPagesCommanderPolicy(")+`
export async function bootPagesCommanderPolicy(options){
 const result=await observedBootPagesCommanderPolicy(options);
 setTimeout(()=>{globalThis.__commanderPolicyTestResult={status:result.status,reason:result.reason??null};},0);
 return result;
}
`;
}

async function settledPolicy(page){
 await page.waitForFunction(()=>!!window.__commanderPolicyTestResult,null,{timeout:20000});
 return page.evaluate(async()=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return window.__commanderPolicyTestResult;
 });
}

async function checkReleaseGap({page,host,verified,badged,setPendingSeal}){
 setPendingSeal(true);
 // The seal still names the previous shell: serve that older index as the sealed Pages revision.
 await page.evaluate(({k,verified})=>{const s=JSON.parse(verified);s.appBuild=s.appBuild.replace(/release-[a-f0-9]{8}/,"release-00000000");s.shellVersion="ec5.0.release-previous-shell";localStorage.setItem(k,JSON.stringify(s));},{k:KEY,verified});
 await page.reload({waitUntil:"domcontentloaded"});
 await page.locator("#decklist-results .gc .cardimg").first().waitFor({timeout:30000});
 await page.locator("#decklist-results .ec-card-grid-gc").first().waitFor({state:"attached",timeout:20000});
 assert.equal((await settledPolicy(page)).status,"current","unchanged verified policy on new build while seal pending");
 const list=await badged();
 for(const s of GC)assert.ok(list.includes(s),"badge kept on new build while seal pending: "+s+" "+JSON.stringify(list));
 await page.locator("#g-drannith-magistrate button.open").click();
 await page.waitForFunction(()=>/Game Changer/.test(document.querySelector(".viewer")?.innerText||""),null,{timeout:10000});
 const viewer=await page.evaluate(()=>document.querySelector(".viewer")?.innerText.replace(/\s+/g," ")||"");
 assert.match(viewer,/Game Changer/,"viewer Game Changer pill kept on new build while seal pending: "+viewer.slice(0,200));

 // A tampered stored policy must not carry badges into the new build.
 await page.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k));const b=atob(s.payload.commander);let i=b.indexOf("gameChanger");if(i<0)i=10;s.payload.commander=btoa(b.slice(0,i)+String.fromCharCode(b.charCodeAt(i)^1)+b.slice(i+1));localStorage.setItem(k,JSON.stringify(s));},KEY);
 await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
 await page.reload({waitUntil:"domcontentloaded"});
 await page.locator("#decklist-results .gc .cardimg").first().waitFor({timeout:30000});
 assert.deepEqual(await settledPolicy(page),{status:"unavailable",reason:"incompatible-running-pages-shell"},"tampered stored policy is refused");
 assert.equal(await page.locator("#decklist-results .ec-card-grid-gc").count(),0,"no badges from a tampered stored policy");
 console.log("PASS",process.env.EVERCRAFT_QA_ENGINE==="webkit"?"webkit":"chromium","Game Changer badges survive a release while the Commander seal renewal is pending");
}
module.exports={checkReleaseGap,previousShellIndex,observePolicy,settledPolicy};
