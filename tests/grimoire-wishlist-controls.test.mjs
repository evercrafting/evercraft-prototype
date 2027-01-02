import test from 'node:test';
import assert from 'node:assert/strict';
import {mountGrimoireWishlist} from '../collections/grimoire-wishlist.mjs';

test('Grimoire controls save exact and any preferences, confirm reads, and remove independently',async()=>{
 const subject='10000000-0000-4000-8000-000000000001';
 const card={name:'Fixture card',id:'10000000-0000-4000-8000-000000000002',oracle_id:'10000000-0000-4000-8000-000000000003',games:['paper'],finishes:['foil']};
 const life=new AbortController();
 const root={children:[]};
 const add=(parent,tag,textContent='')=>{
  const node={tag,textContent,children:[],isConnected:true,value:'',setAttribute(){},addEventListener(){},replaceChildren(){this.children=[];}};
  parent.children.push(node);return node;
 };
 const button=(parent,text,click)=>Object.assign(add(parent,'button',text),{click});
 const find=(node,text)=>node.textContent===text?node:node.children.map(n=>find(n,text)).find(Boolean);
 let version=0,items=[],writes=[];
 const client={async action(action,body){
  if(action==='accountDecks.wishlistRead')return {subject,data:{version,items}};
  assert.equal(action,'accountDecks.wishlistMutate');assert.equal(body.baseVersion,version);
  writes.push(body);
  items=body.saved?[...items,body.target]:items.filter(x=>JSON.stringify(x)!==JSON.stringify(body.target));
  return {subject,data:{version:++version,status:'applied',mutationId:body.mutationId}};
 }};
 const view=mountGrimoireWishlist({account:{syncScope:()=>({subject,generation:1})},client,
  catalog:{},signal:life.signal,add,button});
 view.section(root);
 const picker=add(root,'div');view.card(picker,card,()=>'foil');
 const select=picker.children.find(x=>x.tag==='select');
 select.value='any';await find(picker,'Add to Wish List').click();
 assert.equal(writes[0].target.printing,null);assert.equal(writes[0].witness.printing,card.id);
 select.value='exact';await find(picker,'Add to Wish List').click();
 assert.equal(writes[1].target.printing,card.id);assert.equal(writes[1].target.finish,'foil');
 assert.equal(writes[1].witness,null);
 await find(root,'Remove').click();assert.equal(items.length,1);assert.equal(items[0].printing,card.id);
 life.abort();await find(picker,'Add to Wish List').click();assert.equal(writes.length,3);
});
