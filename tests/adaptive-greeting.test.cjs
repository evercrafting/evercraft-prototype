const assert=require("node:assert/strict");
const test=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");

const app=readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("const homeGreetingGroups="),app.indexOf("function updateHomeGreeting"));
const key="evercraft:home-greeting:v1";
function fixture({local=new Map(),session=new Map(),hour=10,roll=.3,index=0,name="",existing=false,disabled=false}={}){
 const state={hour,roll,index,name,existing};
 const storage=map=>({
   getItem(k){if(disabled)throw Error("denied");return map.get(k)||null},
   setItem(k,v){if(disabled)throw Error("denied");map.set(k,v)}
 });
 const math=Object.create(Math);
 let pick=0; math.random=()=>pick++===0?state.roll:state.index;
 const ctx=vm.createContext({Math:math,Date:class{getHours(){return state.hour}},
  window:{localStorage:storage(local),sessionStorage:storage(session)},
  h:{decks:existing?{d:{kind:"personal"}}:{sample:{kind:"sample"}}},ni:()=>state.name});
 const get=vm.runInContext(source+";({homeGreetingForSession,homeGreetingBand,homeGreetingGroups})",ctx);
 return {state,read:()=>JSON.parse(JSON.stringify(get.homeGreetingForSession())),band:get.homeGreetingBand,groups:get.homeGreetingGroups};
}
test("54 short composed greetings span all groups and device-time boundaries",()=>{
 const a=fixture();
 const rows=Object.values(a.groups).flat();
 assert.equal(rows.length,54);
 assert.equal(new Set(rows).size,54);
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
test("existing users only sometimes get their chosen name and stale names disappear",()=>{
 const named=fixture({existing:true,hour:20,roll:.1,name:"Fëanor"});
 assert.deepEqual(named.read(),{text:"Evening,",name:"Fëanor"});
 named.state.name="";
 assert.deepEqual(named.read(),{text:"Evening",name:""});
 named.state.name="Player";
 assert.equal(named.read().name,"");
 named.state.name="𐐀".repeat(81);
 assert.equal([...named.read().name].length,80);
 assert.deepEqual(fixture({existing:true,name:"Ada",roll:.35}).read(),{text:"Good morning",name:""});
 assert.equal(fixture({existing:true,name:"Ada",roll:.9}).read().text,"Welcome back");
});
test("denied or invalid browser storage does not break the Home caption",()=>{
 const f=fixture({disabled:true,hour:18,existing:true});
 assert.equal(f.read().text,"Good evening");
 f.state.hour=3;
 assert.equal(f.read().text,"Good evening");
 const corrupt=new Map([[key,'{"__proto__":true}']]);
 assert.equal(fixture({local:corrupt,session:new Map(corrupt)}).read().text,"Welcome to EverCraft");
});
