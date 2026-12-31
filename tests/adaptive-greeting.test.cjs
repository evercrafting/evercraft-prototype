const assert=require("node:assert/strict");
const test=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");

const app=readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("const homeGreetingGroups="),app.indexOf("function updateHomeGreeting"));
const adopted=app.slice(app.indexOf("function commanderAdoptedDeck("),app.indexOf("function commanderDeckContext("));
const key="evercraft:home-greeting:v2",old="evercraft:home-greeting:v1";
const allowed=["Good morning","Good afternoon","Good evening","Welcome back","Good to see you","Great to see you","Welcome to EverCraft"];
function fixture({local=new Map(),session=new Map(),hour=10,roll=0,name="",stateName=name?"signed-in":"signed-out",existing=false,editedStarter=false,disabled=false,localName="",localMode=false,canonical=false}={}){
 const state={hour,roll,name,stateName,localMode};
 if(localMode)local.set("evercraft:installed-pilot:v1:local-use","1");
 const storage=map=>({
   getItem(k){if(disabled)throw Error("denied");return map.get(k)||null},
   setItem(k,v){if(disabled)throw Error("denied");map.set(k,v)},
   removeItem(k){if(disabled)throw Error("denied");map.delete(k)}
 });
 const math=Object.create(Math);math.random=()=>state.roll;
 const ctx=vm.createContext({Math:math,Date:class{getHours(){return state.hour}},
  window:{localStorage:storage(local),sessionStorage:storage(session),EvercraftAccount:{snapshot:()=>({state:state.stateName,name:state.name}),localAccess:()=>state.localMode}},
  N:{sample:{plains:2}},deckSaveRecord:value=>!!value&&typeof value==="object"&&!Array.isArray(value),
  accountShellDocument:canonical?{}:null,h:{profile:{name:localName},decks:editedStarter?{gandalf:{id:"gandalf",kind:"sample",cards:{plains:3}}}:existing?{d:{kind:"personal"}}:{sample:{kind:"sample"}}}});
 const get=vm.runInContext(adopted+source+";({homeGreetingForSession,homeGreetingBand,homeGreetingGroups})",ctx);
 return {state,read:()=>JSON.parse(JSON.stringify(get.homeGreetingForSession())),band:get.homeGreetingBand,groups:get.homeGreetingGroups};
}
test("exact seven approved phrases and local-time boundaries",()=>{
 const a=fixture();
 assert.deepEqual(Array.from(Object.values(a.groups).flat()),allowed);
 assert.deepEqual([0,4,5,11,12,16,17,21,22,23].map(a.band),
  ["late","late","morning","morning","afternoon","afternoon","evening","evening","late","late"]);
});
test("first visit stays stable on reload, future visits use returning copy and bounded history",()=>{
 const local=new Map(),session=new Map();
 const guest=fixture({local,session,hour:7});
 assert.deepEqual(guest.read(),{text:"Welcome to EverCraft",name:""});
 guest.state.hour=23;
 assert.deepEqual(guest.read(),{text:"Welcome to EverCraft",name:""});
 assert.equal(fixture({local,session,hour:23}).read().text,"Welcome to EverCraft");
 const results=Array.from({length:3},()=>fixture({local,hour:23}).read().text);
 assert.deepEqual(results,allowed.slice(3,6));
 assert.equal(JSON.parse(local.get(key)).length,3);
 assert.equal(fixture({local,hour:13}).read().text,"Good afternoon");
});
test("dayparts and late night use only approved phrases for both verified users and guests",()=>{
 for(let hour=0;hour<24;hour++){
  for(const name of ["","Ada"]){
   const expected=hour<5||hour>=22?"Welcome back":hour<12?"Good morning":hour<17?"Good afternoon":"Good evening";
   assert.deepEqual(fixture({hour,name,existing:true}).read(),{text:expected+(name?",":""),name});
   for(const roll of [0,.25,.5,.75,.99]){
    const entry=fixture({hour,name,existing:true,roll}).read();
    assert(allowed.slice(0,6).includes(entry.text.replace(/,$/,"")));
    if(hour<5||hour>=22)assert(allowed.slice(3,6).includes(entry.text.replace(/,$/,"")));
   }
  }
 }
});
test("legacy guest and signed-in copy caches are removed, never redisplayed",()=>{
 const local=new Map([[old,JSON.stringify(["late:1","morning:4"])],[old+":signed-in",JSON.stringify(["namedLate:2"])],["unrelated","keep"]]);
 const session=new Map([[old,JSON.stringify("late:1")],[old+":signed-in",JSON.stringify("namedLate:2")]]);
 const f=fixture({local,session,hour:23});
 assert.deepEqual(f.read(),{text:"Welcome back",name:""});
 for(const map of [local,session])for(const k of [old,old+":signed-in"])assert(!map.has(k));
 assert.equal(local.get("unrelated"),"keep");
 assert.equal(fixture({local,session,hour:12,name:"Ada"}).read().text,"Welcome back,");
});
test("late verification, account switches and signout preserve one salutation and never retain names",()=>{
 const local=new Map(),session=new Map();
 const f=fixture({local,session,hour:20,name:"Previous",stateName:"checking",existing:true});
 const guest=f.read();
 assert.deepEqual(guest,{text:"Good evening",name:""});
 f.state.stateName="signed-in";f.state.name="Current";
 assert.deepEqual(f.read(),{text:guest.text+",",name:"Current"});
 f.state.hour=23;f.state.name="New account";
 assert.deepEqual(f.read(),{text:guest.text+",",name:"New account"});
 f.state.stateName="signed-out";
 assert.deepEqual(f.read(),guest);
 f.state.stateName="signed-in";f.state.name="Player";
 assert.deepEqual(f.read(),guest);
 f.state.name="𐐀".repeat(81);
 assert.equal([...f.read().name].length,80);
 assert.equal(fixture({local,session,hour:23,name:"Renamed"}).read().text,guest.text+",");
 assert(!JSON.stringify([...local,...session]).match(/Previous|Current|New account|Renamed/));
});
test("denied or invalid browser storage does not break the Home caption",()=>{
 const f=fixture({disabled:true,hour:18,existing:true});
 assert.equal(f.read().text,"Good evening");
 f.state.hour=3;
 assert.equal(f.read().text,"Good evening");
 for(const value of ['{"__proto__":true}',JSON.stringify("namedLate:2"),JSON.stringify("late:1"),JSON.stringify("After hours")]){
  const corrupt=new Map([[key,value]]);
  assert.equal(fixture({local:corrupt,session:new Map(corrupt)}).read().text,"Welcome to EverCraft");
 }
});
test("saved starter card edits use the returning guest greeting",()=>{
 assert.equal(fixture({hour:10,editedStarter:true}).read().text,"Good morning");
});

test("admitted device profile is available on first launch, but account identity wins and no inaccessible profile leaks",()=>{
 const f=fixture({localMode:true,localName:"Local owner",stateName:"checking",existing:true});
 assert.deepEqual(f.read(),{text:"Good morning,",name:"Local owner"});
 f.state.stateName="unavailable";
 assert.equal(f.read().name,"Local owner");
 f.state.stateName="signed-in"; f.state.name="Verified owner";
 assert.equal(f.read().name,"Verified owner");
 f.state.name="Player";
 assert.equal(f.read().name,"Local owner");
 f.state.stateName="signed-out";f.state.localMode=false;
 assert.equal(f.read().name,"");
 assert.equal(fixture({localName:"Stale profile",existing:true}).read().name,"");
 assert.equal(fixture({localMode:true,localName:"Stale profile",canonical:true,existing:true}).read().name,"");
 assert.equal(fixture({localMode:true,localName:"private@example.com",existing:true}).read().name,"");
});
