import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promoteGroupPendingRow} from '../installed-social/installed-ui/group-hub.mjs';

function fixture(){
  const label={textContent:'You'},bubble={textContent:'Game night?'};
  const delivery={removed:false,remove(){this.removed=true;}};
  const row={
    isConnected:true,dataset:{mine:'true',pending:'sent',arrival:'true'},
    querySelector(selector){return {':scope > strong':label,':scope > p':bubble,':scope > .hub-delivery':delivery}[selector];}
  };
  const pending={node:row,seq:42,body:'Game night?',state:'sent',quoteContext:'Original reply'};
  const entry={seq:42,author:'owner',body:'Game night?'};
  return {pending,entry,row,label,bubble,delivery};
}
test('exact group acknowledgement preserves the existing animated bubble and clears only pending UI',()=>{
  const {pending,entry,row,label,bubble,delivery}=fixture();
  assert.equal(promoteGroupPendingRow(pending,entry,'owner','Mira'),row);
  assert.equal(row.querySelector(':scope > p'),bubble);
  assert.equal(row.dataset.arrival,'true');
  assert.equal(row.dataset.pending,undefined);
  assert.equal(label.textContent,'Mira');
  assert.equal(row.renderedBody,entry.body);
  assert.equal(row.quoteContext,'Original reply');
  assert.equal(pending.node,null);
  assert(delivery.removed);
});
test('unverified, changed, detached and wrong-author echoes cannot adopt the optimistic row',()=>{
  for(const mutate of [
    f=>f.pending.state='pending',f=>f.entry.seq++,f=>f.entry.author='another',
    f=>f.entry.body='Changed',f=>f.row.isConnected=false
  ]){
    const f=fixture();mutate(f);
    assert.equal(promoteGroupPendingRow(f.pending,f.entry,'owner','Mira'),null);
    assert.equal(f.pending.node,f.row);
    assert.equal(f.row.dataset.pending,'sent');
    assert(!f.delivery.removed);
    assert.equal(f.label.textContent,'You');
  }
});
