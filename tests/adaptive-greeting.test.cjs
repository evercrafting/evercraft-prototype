const assert=require("node:assert/strict");
const test=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");

const app=readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("const homeGreetingGroups="),app.indexOf("function updateHomeGreeting"));
const adopted=app.slice(app.indexOf("function commanderAdoptedDeck("),app.indexOf("function commanderDeckContext("));
const key="evercraft:home-greeting:v1";
function fixture({local=new Map(),session=new Map(),hour=10,roll=.3,index=0,name="",stateName=name?"signed-in":"signed-out",existing=false,editedStarter=false,disabled=false}={}){
 const state={hour,roll,index,name,stateName,existing};
 const storage=map=>({
   getItem(k){if(disabled)throw Error("denied");return map.get(k)||null},
   setItem(k,v){if(disabled)throw Error("denied");map.set(k,v)}
 });
 const math=Object.create(Math);
 let pick=0; math.random=()=>pick++===0?state.roll:state.index;
 const ctx=vm.createContext({Math:math,Date:class{getHours(){return state.hour}},
  window:{localStorage:storage(local),sessionStorage:storage(session),EvercraftAccount:{snapshot:()=>({state:state.stateName,name:state.name})}},
  N:{sample:{plains:2}},deckSaveRecord:value=>!!value&&typeof value==="object"&&!Array.isArray(value),
  h:{decks:editedStarter?{gandalf:{id:"gandalf",kind:"sample",cards:{plains:3}}}:existing?{d:{kind:"personal"}}:{sample:{kind:"sample"}}}});
 const get=vm.runInContext(adopted+source+";({homeGreetingForSession,homeGreetingBand,homeGreetingGroups})",ctx);
 return {state,read:()=>JSON.parse(JSON.stringify(get.homeGreetingForSession())),band:get.homeGreetingBand,groups:get.homeGreetingGroups};
}
test("55 short composed greetings span all groups and device-time boundaries",()=>{
 const a=fixture();
 const rows=Object.values(a.groups).flat();
 assert.equal(rows.length,55);
 assert.equal(new Set(rows).size,55);
 assert(rows.every(r=>r.length<=23&&!/\p{Extended_Pictographic}/u.test(r)));
 assert.deepEqual([0,4,5,11,12,16,17,21,22,23].map(a.band),
  ["late","late","morning","morning","afternoon","afternoon","evening","evening","late","late"]);
});
test("first-time guest stays stable during a session; three recent phrases are avoided",()=>{
 const local=new Map(),session=new Map();
 const guest=fixture({local,session,hour:7});
 assert.deepEqual(guest.read(),{text:"Welcome to EverCraft",name:""});
 guest.state.hour=23;
 assert.deepEqual(guest.read(),{text:"Welcome to EverCraft",name:""});
 assert.equal(fixture({local,session,hour:23}).read().text,"Welcome to EverCraft");
 const results=Array.from({length:4},()=>fixture({local,hour:23}).read().text);
 assert.equal(new Set(results).size,4);
 assert.equal(JSON.parse(local.get(key)).length,3);
 assert.equal(fixture({local,hour:13}).read().text,"Good afternoon");
});
test("every verified daypart and returning variant names the signed-in user",()=>{
 for(const [hour,expected] of [[8,"Morning,"],[13,"Afternoon,"],[20,"Evening,"],[23,"Welcome back,"]]){
  assert.deepEqual(fixture({hour,roll:0,name:"Fëanor"}).read(),{text:expected,name:"Fëanor"});
  assert.deepEqual(fixture({hour,roll:.99,name:"Ada"}).read(),{text:"Good to see you,",name:"Ada"});
 }
 assert.deepEqual(fixture({hour:23,roll:.45,name:"Ada"}).read(),{text:"After hours,",name:"Ada"});
});
test("late verification, account changes and reload keep copy stable without retaining a name",()=>{
 const local=new Map(),session=new Map();
 const f=fixture({local,session,hour:20,roll:.35,index:.35,name:"Previous",stateName:"checking",existing:true});
 const guest=f.read();
 assert.equal(guest.name,"");
 f.state.stateName="signed-in"; f.state.name="Current";
 const signed=f.read();
 assert.equal(signed.name,"Current");
 f.state.hour=23;
 assert.deepEqual(f.read(),signed);
 f.state.name="New account";
 assert.deepEqual(f.read(),{text:signed.text,name:"New account"});
 f.state.stateName="signed-out";
 assert.deepEqual(f.read(),guest);
 f.state.stateName="signed-in"; f.state.name="Player";
 assert.deepEqual(f.read(),guest);
 f.state.name="𐐀".repeat(81);
 assert.equal([...f.read().name].length,80);
 assert.equal(fixture({local,session,hour:23,name:"Renamed"}).read().text,signed.text);
 assert(!JSON.stringify([...local,...session]).match(/Previous|Current|New account|Renamed/));
});
test("denied or invalid browser storage does not break the Home caption",()=>{
 const f=fixture({disabled:true,hour:18,existing:true});
 assert.equal(f.read().text,"Good evening");
 f.state.hour=3;
 assert.equal(f.read().text,"Good evening");
 const corrupt=new Map([[key,'{"__proto__":true}']]);
 assert.equal(fixture({local:corrupt,session:new Map(corrupt)}).read().text,"Welcome to EverCraft");
});

test("saved starter card edits use the returning guest greeting",()=>{
 assert.equal(fixture({hour:10,editedStarter:true}).read().text,"Good morning");
});
