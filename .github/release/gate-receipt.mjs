// Trusted release-sweep receipts. The base is the exact tested main, not
// the current main guessed after a failed run.
const SHA=/^[0-9a-f]{40}$/;
export function gateReceipt(base,reason){
  const tag=SHA.test(base||'')?' [base:'+base+']':'';
  return String(reason).slice(0,140-tag.length)+tag;
}
export function receiptBase(description){
  return / \[base:([0-9a-f]{40})\]$/.exec(description||'')?.[1]??null;
}
// A terminal evaluation is reusable only for its actual head/base pair.
// Legacy receipts without a base get at most one fresh evaluation on a
// behind-main candidate; its replacement receipt now carries the exact base.
export function sweepAction({status,opted,behind,main}){
  if(!status)return 'first-evaluation';
  if(!opted||status.state==='pending')return null;
  if(!['success','failure','error'].includes(status.state))throw Error('Unknown release gate status');
  if(!SHA.test(main||''))throw Error('Invalid main revision');
  if(receiptBase(status.description)===main)return null;
  return behind?'changed-base':null;
}
