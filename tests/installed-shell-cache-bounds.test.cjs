const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");

const source=readFileSync("sw.js","utf8");
const start=source.indexOf("function controlledReleaseName");
const end=source.indexOf("async function installShell",start);
assert(start>=0&&end>start);
const candidate="ec5.0.release-candidate";
const scope="https://example.test/evercraft/";

function fixture(keys,{active=new Set(),handoff=new Set()}={}){
  const removed=[];
  const context=runInNewContext(source.slice(start,end)+
    ";({controlledReleaseName,storedShellName,activeStoredShell,pruneStoredShellsForInstall})",{
      V:candidate,
      URL,
      self:{registration:{scope}},
      caches:{
        keys:async()=>keys,
        open:async key=>({
          match:async url=>{
            if(url===scope+"__evercraft-shell-active"&&active.has(key))return {json:async()=>({version:key})};
            if(url===scope+"__evercraft-shell-handoff"&&handoff.has(key))return {json:async()=>({from:"ec5.0.release-prior"})};
            return null;
          },
        }),
        delete:async key=>{removed.push(key);return true},
      },
    });
  return {context,removed};
}

test("install cleanup preserves oldest active shell when newer unmarked waiting caches accumulate",async()=>{
  const active="ec5.0.release-active-732";
  const newer=[1,2,3,4,5].map(n=>`ec5.0.release-qaold0${n}`);
  const {context,removed}=fixture([
    "ec5-card-art-v1",active,"unrelated",...newer,candidate,
  ]);
  await context.pruneStoredShellsForInstall();
  assert.equal(removed.includes(active),false);
  assert.equal(removed.includes("ec5-card-art-v1"),false);
  assert.equal(removed.includes("unrelated"),false);
  assert.deepEqual(removed,newer.slice(0,4));
});

test("install cleanup preserves active-marked shell even between older rollback and newer waiting caches",async()=>{
  const rollback="ec5.0.release-rollback";
  const active="ec5.0.release-active";
  const waiting=[1,2,3].map(n=>`ec5.0.release-waiting-${n}`);
  const {context,removed}=fixture(
    ["ec5-card-art-v1",rollback,active,...waiting,candidate],
    {active:new Set([active])},
  );
  await context.pruneStoredShellsForInstall();
  assert.equal(removed.includes(active),false);
  assert.deepEqual(removed,[rollback,waiting[0],waiting[1]]);
});

test("install cleanup preserves handoff-activated shell when active marker is absent",async()=>{
  const rollback="ec5.0.release-rollback";
  const active="ec5.0.release-handoff-active";
  const waiting=[1,2,3].map(n=>`ec5.0.release-waiting-${n}`);
  const {context,removed}=fixture(
    [rollback,active,...waiting,candidate],
    {handoff:new Set([active])},
  );
  await context.pruneStoredShellsForInstall();
  assert.equal(removed.includes(active),false);
  assert.deepEqual(removed,[rollback,waiting[0],waiting[1]]);
});

test("install cleanup bounds prior shells to two when active shell is already newest",async()=>{
  const older=[1,2,3].map(n=>`ec5.0.release-old-${n}`);
  const active="ec5.0.release-active-newest";
  const {context,removed}=fixture(
    [...older,active,candidate],
    {active:new Set([active])},
  );
  await context.pruneStoredShellsForInstall();
  assert.equal(removed.includes(active),false);
  assert.deepEqual(removed,[older[0],older[1]]);
});

test("install cleanup recognizes release and legacy shell caches only",async()=>{
  const {context,removed}=fixture([
    "ec5.0.release-prior", "ec5-mobilepolish18", "ec5-card-art-v1", "ec5-launch-art-v1",
  ]);
  assert.equal(context.controlledReleaseName("ec5.0.release-prior"),true);
  assert.equal(context.controlledReleaseName("ec5-card-art-v1"),false);
  assert.equal(context.storedShellName("ec5-mobilepolish18"),true);
  assert.equal(context.storedShellName("ec5-launch-art-v1"),false);
  await context.pruneStoredShellsForInstall();
  assert.deepEqual(removed,[]);
});

test("activation marks active shell, keeps exact outgoing rollback shell, and removes every other shell",async()=>{
  const activateStart=source.indexOf("async function retirePreviousShells");
  const activateEnd=source.indexOf("self.addEventListener('activate'",activateStart);
  assert(activateStart>=0&&activateEnd>activateStart);
  const outgoing="ec5.0.release-outgoing",obsolete="ec5.0.release-obsolete";
  const removed=[];
  const written=[];
  const context=runInNewContext(source.slice(activateStart,activateEnd)+";retirePreviousShells",{
    V:candidate,
    URL,
    Response,
    self:{registration:{scope}},
    controlledReleaseName:value=>typeof value==="string"&&/^ec5\.0\.release-[a-z0-9.-]+$/i.test(value),
    storedShellName:value=>typeof value==="string"&&(/^ec5\.0\.release-[a-z0-9.-]+$/i.test(value)||/^ec5-mobilepolish/.test(value)),
    shellHandoffKey:()=>scope+"__evercraft-shell-handoff",
    caches:{
      keys:async()=>["ec5-card-art-v1",obsolete,outgoing,candidate,"ec5-mobilepolish18"],
      open:async key=>({
        match:async()=>key===candidate?{json:async()=>({from:outgoing})}:null,
        put:async(url,response)=>{written.push({key,url,body:await response.json()})},
      }),
      delete:async key=>{removed.push(key);return true},
    },
  });
  await context();
  assert.deepEqual(removed,[obsolete,"ec5-mobilepolish18"]);
  assert.deepEqual(written,[{
    key:candidate,
    url:scope+"__evercraft-shell-active",
    body:{version:candidate},
  }]);
});
