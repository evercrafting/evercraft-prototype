// Adapts the Pages saved/draft roster shape without modifying card storage.
// The caller resolves card identities via the existing catalog, not by name.
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const canonical=card=>typeof card?.oid==='string'&&uuid.test(card.oid)
  &&card.oid!=='00000000-0000-0000-0000-000000000000'?card.oid:null;
export function readPagesCommanderRoster(deck, resolveCard){
 if(!deck||!deck.cards||Array.isArray(deck.cards)||typeof deck.cards!=='object'
   ||!Array.isArray(deck.cmd)||deck.cmd.length>2||new Set(deck.cmd).size!==deck.cmd.length
   ||typeof resolveCard!=='function')throw new TypeError('Invalid Pages deck roster');
 const rows=Object.entries(deck.cards);
 const validKey=key=>typeof key==='string'&&key.length>0&&key.length<=256;
 if(rows.length>999||rows.some(([k,n])=>!validKey(k)||!Number.isSafeInteger(n)||n<0||n>1000)
   ||deck.cmd.some(k=>!validKey(k)))throw new TypeError('Invalid Pages deck card');
 const commanders=new Set(deck.cmd);
 const included=rows.filter(([,qty])=>qty>0);
 const result=included.map(([key])=>({oracleId:canonical(resolveCard(key)),
   role:commanders.has(key)?'commander':'deck'}));
 const seen=new Set(included.map(([key])=>key));
 // A missing commander entry indicates an incomplete roster. Never claim a
 // complete count or an unban purely from a command-zone slug.
 for(const key of commanders)if(!seen.has(key))result.push({oracleId:null,role:'commander'});
 if(result.length>999)throw new TypeError('Pages deck roster exceeds the policy limit');
 return result;
}
