const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");

const source=readFileSync("sw.js","utf8");
const start=source.indexOf("function controlledReleaseName");
const end=source.indexOf("async function installShell",start);
assert(start>=0&&end>start);
const candidate="ec5.0.release-candidate";

function fixture(keys){
  const removed=[];
  const context=runInNewContext(source.slice(start,end)+
    ";({controlledReleaseName,storedShellName,pruneStoredShellsForInstall})",{
      V:candidate,
      caches:{keys:async()=>keys,delete:async key=>{removed.push(key);return true}},
    });
  return {context,removed};
}

test("install cleanup keeps only two newest prior verified shell slots",async()=>{
  const releases=[1,2,3,4,5].map(n=>`ec5.0.release-old-${n}`);
  const {context,removed}=fixture([
    "ec5-card-art-v1",releases[0],"unrelated",releases[1],releases[2],releases[3],releases[4],candidate,
  ]);
  await context.pruneStoredShellsForInstall();
  assert.deepEqual(removed,releases.slice(0,3));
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

test("activation keeps the exact outgoing rollback shell and removes every other shell",async()=>{
  const activateStart=source.indexOf("async function retirePreviousShells");
  const activateEnd=source.indexOf("self.addEventListener('activate'",activateStart);
  assert(activateStart>=0&&activateEnd>activateStart);
  const outgoing="ec5.0.release-outgoing",obsolete="ec5.0.release-obsolete";
  const removed=[];
  const context=runInNewContext(source.slice(activateStart,activateEnd)+";retirePreviousShells",{
    V:candidate,
    controlledReleaseName:value=>typeof value==="string"&&/^ec5\.0\.release-[a-z0-9.-]+$/i.test(value),
    storedShellName:value=>typeof value==="string"&&(/^ec5\.0\.release-[a-z0-9.-]+$/i.test(value)||/^ec5-mobilepolish/.test(value)),
    shellHandoffKey:()=>"https://example.test/__evercraft-shell-handoff",
    caches:{
      keys:async()=>["ec5-card-art-v1",obsolete,outgoing,candidate,"ec5-mobilepolish18"],
      open:async key=>({match:async()=>key===candidate?{json:async()=>({from:outgoing})}:null}),
      delete:async key=>{removed.push(key);return true},
    },
  });
  await context();
  assert.deepEqual(removed,[obsolete,"ec5-mobilepolish18"]);
});
