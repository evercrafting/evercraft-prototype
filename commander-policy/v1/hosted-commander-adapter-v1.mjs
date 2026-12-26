// Hosted engine boundary. Read-only until the protected activation supplies a
// current consumer. Historical run objects never pass through this adapter.
import { prepareCommanderDeckPolicy } from './commander-deck-policy-v1.mjs';

const validIdentity=id=>typeof id==='string'&&
 /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)&&id!=='00000000-0000-0000-0000-000000000000';
const boards=new Set(['main','side','maybe']);
const toMainRole=entry=>entry.commander?'commander':'deck';
const identity=card=>validIdentity(card?.oracleId)?card.oracleId:null;

function hostedRoster({entries,missing,companion=null}={}) {
 if(!Array.isArray(entries)||!Array.isArray(missing)||entries.length+missing.length>999)
  throw new TypeError('Expected the complete normalized hosted deck and unresolved rows');
 function verify(rows){
  return Array.from(rows,row=>{
   if(!row||!boards.has(row.board)||typeof row.commander!=='boolean'||
      !Number.isSafeInteger(row.qty)||row.qty<1||row.qty>1000)
    throw new TypeError('Invalid normalized hosted deck entry');
   if(row.commander&&row.board!=='main')throw new TypeError('Commander must be in the main roster');
   return row;
  }).filter(row=>row.board==='main');
 }
 const roster=verify(entries).map(row=>({oracleId:identity(row.card),role:toMainRole(row)}));
 // A missing card is not an empty slot. The central consumer may prove a
 // conflict from known cards but cannot certify the count with unresolved rows.
 for(const row of verify(missing)) roster.push({oracleId:null,role:toMainRole(row)});
 if(companion!==null)roster.push({oracleId:identity(companion),role:'companion'});
 return roster;
}

export function prepareHostedCommanderAdapter(consumer, at) {
 const deckPolicy=prepareCommanderDeckPolicy(consumer,at);
 return Object.freeze({
  status:deckPolicy.status,
  brackets:deckPolicy.labels,
  policyHistory:()=>deckPolicy.status==='verified-current'?consumer.policyHistory():[],
  assessDeck:(deck, declared,intendedBracketId)=>deckPolicy.assessDeck({entries:hostedRoster(deck),declared,intendedBracketId}),
  evaluateReplacement:({before,after,bracketId,beforeDeclared,afterDeclared})=>
   deckPolicy.evaluateReplacement({before:hostedRoster(before),after:hostedRoster(after),bracketId,beforeDeclared,afterDeclared}),
  namedBan:(card,role,providerStatus)=>{
   const oracleId=identity(card);
   if(deckPolicy.status!=='verified-current'||!oracleId)return {disposition:'official-status-unverified',report:null};
   return consumer.catalogBanFilter({oracleId,role,providerStatus});
  },
 });
}
