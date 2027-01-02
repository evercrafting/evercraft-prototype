import test from 'node:test';
import assert from 'node:assert/strict';
import {openViewerWishSession} from '../collections/wishlist-viewer.mjs';

const subject='10000000-0000-4000-8000-000000000001';
const selection={printing:'10000000-0000-4000-8000-000000000002',oracle:'10000000-0000-4000-8000-000000000003',finish:'foil'};
const row={id:selection.printing,oracle_id:selection.oracle,games:['paper'],finishes:['foil']};
function fixture(resolve){
 let current=true,version=0,items=[],commands=[],loseReply=false;
 const ports={account:{syncScope:()=>({subject,generation:1})},catalog:{resolveExactPrinting:resolve},client:{async action(action,op){
  if(action==='accountDecks.wishlistRead')return {subject,data:{version,items}};
  commands.push(op);
  if(loseReply){loseReply=false;throw Error('Connection lost');}
  items=[op.target];version=op.baseVersion+1;
  return {subject,data:{status:'applied',version,mutationId:op.mutationId}};
 }}};
 const session=openViewerWishSession(ports,selection,()=>current,new AbortController().signal);
 return {session,commands,withdraw(){current=false;},lose(){loseReply=true;}};
}
test('viewer saves exact foil or any printing and retries the original command',async()=>{
 const exact=fixture(async()=>row);
 assert(await exact.session.save(true));assert.deepEqual(exact.commands[0].target,{...selection});
 const any=fixture(async()=>row);any.lose();
 assert.equal(await any.session.save(false),false);assert(any.session.canRetry());
 assert(await any.session.save(false));assert.deepEqual(any.commands[0],any.commands[1]);
 assert.equal(any.commands[0].target.printing,null);assert.equal(any.commands[0].witness.printing,selection.printing);
});
test('moving to another card during catalog resolution cancels the save',async()=>{
 let release;
 const f=fixture(()=>new Promise(resolve=>{release=resolve;}));
 const saving=f.session.save(true);f.withdraw();release(row);
 assert.equal(await saving,false);assert.equal(f.commands.length,0);
});
test('a different printing or unsupported finish cannot be saved',async()=>{
 for(const mismatch of [{...row,id:subject},{...row,oracle_id:subject},{...row,finishes:['nonfoil']}]){
  const f=fixture(async()=>mismatch);assert.equal(await f.session.save(true),false);assert.equal(f.commands.length,0);
 }
});
