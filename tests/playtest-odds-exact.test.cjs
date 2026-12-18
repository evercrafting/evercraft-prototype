const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");
const source=readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const take=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const pool={land:{top:"Basic Land"},modal:{layout:"modal_dfc",back:"Land"},legacy:{mdfcLand:true},
  transform:{layout:"transform",back:"Land"},spell:{top:"Sorcery"}};
let supplied=[0xffffffff,1];
const env={bt:c=>/Land/.test(c.top||""),er:c=>c.back||"",Ce:()=>[],$:s=>pool[s],o:x=>String(x),
  Yo:()=>Object.keys(pool),S:{phase:"play",mdfc:true,expanded:new Set(),lib:["spell","land","land"],bottomed:2},
  crypto:{getRandomValues(array){array[0]=supplied.shift();}}};
vm.createContext(env);
vm.runInContext(take("function landOptionKind(","function tr(")+take("function Mu(range)","function Wo(")+take("function $o(card,countMdfcs)","function Xo("),env);

test("land options exclude transform backs and honor the MDFC preference",()=>{
  assert.equal(env.$o(pool.land,true),true);
  assert.equal(env.$o(pool.modal,true),true);
  assert.equal(env.$o(pool.legacy,true),true);
  assert.equal(env.$o(pool.modal,false),false);
  assert.equal(env.$o(pool.transform,true),false);
  assert.equal(env.$o(undefined,true),false);
  assert.match(env.Jo(),/1 land \+ 2 land-face MDFCs/);
});
test("next draw excludes known bottom until only the known order remains",()=>{
  assert.match(env.Jo(),/0\.0% next land/);
  env.S.lib.shift();
  assert.match(env.Jo(),/100\.0% next land/);
  env.S.lib=[];
  assert.doesNotMatch(env.Jo(),/% next land/);
});
test("hypergeometric familiar 99-card cases and zero library",()=>{
  assert.ok(Math.abs(env.cn(99,38,7,2)-env.cn(99,38,7,5)-.755102)<.000001);
  assert.ok(Math.abs(env.cn(99,36,10,3)-.780493)<.000001);
  assert.ok(Math.abs(env.cn(99,38,11,4)-.675696)<.000001);
  assert.equal(env.cn(0,0,0,1),0);
});
test("shuffle index rejects the overrepresented top uint32 word",()=>{
  assert.equal(env.Mu(3),1);
  assert.equal(supplied.length,0);
});
