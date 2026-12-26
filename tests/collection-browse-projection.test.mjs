import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectionBrowseRows,collectionOwnedPrintingMetadata} from '../collections/binder-preview.mjs';
const uuid=n=>'60000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const finishes=['nonfoil','foil','etched'];
const conditions=[null,'near-mint','lightly-played','moderately-played'];
function inventory(){
 const cards=[],metas=new Map(),oracleNames=new Map();
 for(let i=0;i<10000;i++){
  const p=i%2500,o=p%500,printing=uuid(p+1),oracle=uuid(o+10001),name='Card '+String(o).padStart(3,'0');
  const row={printing,oracle,set:'tst',collector:String(p+1),language:'en',finish:finishes[i%3],binder:'b'+(i%24),group:uuid(i+20000),quantity:(i%7)+1,condition:conditions[i%4]};
  cards.push(Object.freeze(row));oracleNames.set(oracle,name);
  if(p%17)metas.set(printing,{id:printing,oracle_id:oracle,set:row.set,collector_number:row.collector,lang:'en',games:['paper'],finishes,image:'https://example.invalid/'+p+'.png',name});
 }
 let seed=14141;
 for(let i=cards.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[cards[i],cards[j]]=[cards[j],cards[i]];}
 return {cards:Object.freeze(cards),metas,oracleNames};
}
// Reference the established identity and sorting policy independently of the
// optimized implementation. No real user inventory or provider requests.
function expected(cards,metas,{all=false,binder=null,query='',finish='',condition='',order='name',oracleNames=new Map()}={}){
 const selected=cards.filter(c=>(all||c.binder===binder)&&(!finish||c.finish===finish)&&(!condition||(condition==='unspecified'?c.condition==null:c.condition===condition)));
 const resolved=selected.map(c=>[c,collectionOwnedPrintingMetadata(c,metas.get(c.printing))]);
 const text=v=>typeof v==='string'?v.toLowerCase():'';
 const needle=query.trim().toLowerCase();
 const matched=resolved.filter(([c,m])=>!needle||[m?.name,oracleNames.get(c.oracle),c.set,c.collector,c.language,c.finish,c.printing,text(c.set)+' #'+text(c.collector)].some(v=>text(v).includes(needle)));
 const id=c=>JSON.stringify([c.printing,c.finish,c.binder,c.group??null]);
 return {rows:matched.sort(([a,m],[b,n])=>(order==='quantity'?b.quantity-a.quantity:0)||(m?.name??a.printing).localeCompare(n?.name??b.printing)||id(a).localeCompare(id(b))),
  missing:resolved.filter(([,m])=>!m).length,describes:new Set(selected.map(c=>c.printing)).size};
}
test('large collection browse preserves physical copy groups, exact metadata, filters and order',()=>{
 const {cards,metas,oracleNames}=inventory();
 const originals=new Set(cards);
 const cases=[{all:true},{all:true,order:'quantity'},{all:true,query:'card 00',oracleNames},{all:true,query:'tst #123'},{binder:'b4'},
  {all:true,finish:'foil',condition:'near-mint',order:'quantity'},{all:true,query:'missing',oracleNames},{binder:'invalid'},{all:true,condition:'unspecified'}];
 for(const opts of cases){
  let missing=0,describes=0;
  const actual=collectionBrowseRows(cards,id=>{describes++;return metas.get(id);},{...opts,onUnresolved:()=>missing++});
  const want=expected(cards,metas,opts);
  assert.deepEqual(actual,want.rows);assert.equal(missing,want.missing);assert.equal(describes,want.describes);
  for(const [card] of actual)assert.ok(originals.has(card),'must retain original physical row');
 }
});
test('large name sort serializes each exact identity at most once',()=>{
 const {cards,metas}=inventory();
 let identitySerializations=0;const stringify=JSON.stringify;
 try{
  JSON.stringify=function(value,...args){
   if(Array.isArray(value)&&value.length===4&&typeof value[0]==='string'&&finishes.includes(value[1]))identitySerializations++;
   return stringify.call(this,value,...args);
  };
  const sorted=collectionBrowseRows(cards,id=>metas.get(id),{all:true});
  assert.equal(sorted.length,cards.length);
 }finally{JSON.stringify=stringify;}
 assert.ok(identitySerializations<=cards.length,'repeated comparator serialization: '+identitySerializations);
});
