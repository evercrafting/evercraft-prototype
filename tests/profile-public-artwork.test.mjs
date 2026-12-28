import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareProfileCommanderPresentation} from '../installed-social/installed-ui/profile-public-artwork.mjs';
const id=n=>'45000000-0000-4000-8000-'+String(n).padStart(12,'0');
const refs=[{printingId:id(1),oracleId:id(2),finish:'foil'},{printingId:id(3),oracleId:id(4),finish:'nonfoil'}];
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(){
  const doc={createElement:tag=>new E(tag)};
  class E{
    constructor(tag){this.tagName=tag;this.ownerDocument=doc;this.parent=null;this.children=[];this.attrs={};}
    get isConnected(){return this===frame||!!this.parent?.isConnected;}
    append(node){node.parent=this;this.children.push(node);}
    remove(){if(this.parent){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;}}
    setAttribute(k,v){this.attrs[k]=v;}
    removeAttribute(k){delete this.attrs[k];}
    querySelectorAll(tag){return this.children.flatMap(c=>[...(c.tagName===tag?[c]:[]),...c.querySelectorAll(tag)]);}
  }
  const frame=new E('span'),controller=new AbortController(),resolves=[],renders=[],names=[];
  let current=true;
  const resolveCard=async(printingId,oracleId,{signal})=>{resolves.push({printingId,oracleId,signal});return {name:'Printing '+printingId,printingId,oracleId};};
  const renderArtwork=(stage,selected,{signal})=>{
    assert.equal(stage.isConnected,true);renders.push({stage,selected,signal});
    for(const ref of selected){const img=doc.createElement('img');img.decode=async()=>{};stage.append(img);}
  };
  return {frame,controller,resolves,renders,names,retire(){current=false;},options:{refs,frame,signal:controller.signal,isCurrent:()=>current,resolveCard,renderArtwork,onNames:value=>names.push(value)}};
}
test('verified exact pair uses existing resolver and renderer, never a partial or wrong identity',async()=>{
 const f=fixture();
 assert.equal(await prepareProfileCommanderPresentation(f.options),true);
 assert.deepEqual(f.resolves.map(({printingId,oracleId})=>({printingId,oracleId})),refs.map(({printingId,oracleId})=>({printingId,oracleId})));
 assert.deepEqual(f.renders[0].selected,refs);
 assert.equal(f.renders[0].signal,f.controller.signal);
 assert.equal(f.names.length,1);assert.equal(f.names[0].length,2);
 const stage=f.frame.children[0];assert.equal(stage.attrs['data-ec-profile-art-count'],'2');
 assert.equal(stage.attrs['data-ec-profile-art-pending'],undefined);assert.equal(stage.children.length,2);
});
test('both images decode before revealing the bounded pair, without touching existing caller geometry',async()=>{
 const f=fixture(),a=deferred(),b=deferred();
 const result=prepareProfileCommanderPresentation({...f.options,renderArtwork(stage){
   for(const d of [a,b]){const img=stage.ownerDocument.createElement('img');img.decode=()=>d.promise;stage.append(img);}
 }});
 await tick();const stage=f.frame.children[0];assert.equal(stage.attrs['data-ec-profile-art-pending'],'');
 a.resolve();await tick();assert.equal(stage.attrs['data-ec-profile-art-pending'],'');
 b.resolve();assert.equal(await result,true);assert.equal(stage.attrs['data-ec-profile-art-pending'],undefined);
});
test('mismatched paper identity or missing partner never calls the renderer or publishes names',async()=>{
 for(const resolveCard of [
  async(printingId,oracleId)=>({name:'Wrong',printingId:id(999),oracleId}),
  async(printingId,oracleId)=>printingId===refs[1].printingId?null:{name:'Verified'},
  async()=>({name:' '})
 ]){
  const f=fixture();assert.equal(await prepareProfileCommanderPresentation({...f.options,resolveCard}),false);
  assert.equal(f.frame.children.length,0);assert.equal(f.renders.length,0);assert.equal(f.names.length,0);
 }
});
test('retired or aborted resolution cannot paint another profile, including a late resolver response',async()=>{
 const f=fixture(),d=deferred();
 const result=prepareProfileCommanderPresentation({...f.options,resolveCard:()=>d.promise});
 f.retire();d.resolve({name:'Resolved'});assert.equal(await result,false);
 assert.equal(f.frame.children.length,0);assert.equal(f.renders.length,0);assert.equal(f.names.length,0);
 const g=fixture(),wait=deferred();
 const pending=prepareProfileCommanderPresentation({...g.options,renderArtwork(stage){
  for(const ref of refs){const img=stage.ownerDocument.createElement('img');img.decode=()=>wait.promise;stage.append(img);}
 }});
 await tick();assert.equal(g.frame.children.length,1);g.controller.abort();assert.equal(g.frame.children.length,0);
 wait.resolve();assert.equal(await pending,false);assert.equal(g.frame.children.length,0);
});
test('failed decode, incomplete renderer or absent approved resolver leaves honest neutral artwork',async()=>{
 const f=fixture();
 assert.equal(await prepareProfileCommanderPresentation({...f.options,renderArtwork(stage){
  const img=stage.ownerDocument.createElement('img');img.decode=async()=>{};stage.append(img);
 }}),false);assert.equal(f.frame.children.length,0);
 const g=fixture();assert.equal(await prepareProfileCommanderPresentation({...g.options,renderArtwork(stage){
  for(const ref of refs){const img=stage.ownerDocument.createElement('img');img.decode=async()=>{throw Error('Unavailable')};stage.append(img);}
 }}),false);assert.equal(g.frame.children.length,0);
 const h=fixture();assert.equal(await prepareProfileCommanderPresentation({...h.options,resolveCard:undefined}),false);
 assert.equal(h.renders.length,0);assert.equal(h.frame.children.length,0);
});
