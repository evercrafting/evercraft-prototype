// Account-scoped adapter for the existing installed account broker. It owns
// no credentials, renewal keys, storage, or session lifecycle. The caller
// supplies the existing pages-client verifiedSession/current-device ports
// and a live app-account subject/generation fence.
import {validPreferences,validPreferenceReceipt} from './preference-contract.mjs';
import {validProfile,profileRevision,validProfileReceipt} from './profile-contract.mjs';
const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const token=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
const revision=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a,b)=>a&&b&&a.subject===b.subject&&a.generation===b.generation;
const requestError=(status)=>Object.assign(Error('Account sync unavailable; the local change is retained'),{status});
export function createVerifiedDeckTransport({enabled=false,brokerURL,appOrigin,verifiedSession,sameSession,currentScope,transport=fetch}){
  const api=new URL(brokerURL);
  if(api.protocol!=='https:'||api.href!==api.origin+'/'||api.origin===appOrigin||
     new URL(appOrigin).origin!==appOrigin||!appOrigin.startsWith('https://'))throw Error('Unexpected account sync origin');
  async function dispatch({session,mutation,isCurrent},makeBody){
    const fence=()=>enabled===true&&typeof isCurrent==='function'&&isCurrent()&&same(session,currentScope());
    if(!fence()||!id(session.subject)||!Number.isSafeInteger(session.generation)||session.generation<0||
      !id(mutation?.id)||!(mutation.baseRevision===null||revision(mutation.baseRevision)))throw requestError(401);
    // No new sign-in path and no access to localStorage. Existing session
    // validation/renewal must finish before capturing the headers.
    const active=await verifiedSession();
    if(!fence()||!sameSession(active)||!token(active?.access)||!token(active?.device))throw requestError(401);
    const body=JSON.stringify(makeBody());
    // Final fence immediately before dispatch. The broker independently
    // verifies the actual device grant subject against the request subject.
    if(!fence()||!sameSession(active))throw requestError(401);
    const response=await transport(new URL('/account/decks/mutate',api),{
      method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Authorization':'Bearer '+active.access,'X-EverCraft-Device':active.device,'Content-Type':'application/json'},body
    });
    if(!fence()||!sameSession(active))throw requestError(401);
    if(!response.ok){void response.body?.cancel();throw requestError(response.status);}
    const result=await response.json();
    if(!fence()||!sameSession(active))throw requestError(401);
    return {result,verified:()=>fence()&&sameSession(active)};
  }
  async function send(input){
    const {deckId,mutation}=input,session={...input.session};
    if(!id(deckId))throw requestError(401);
    // Capture immutable metadata before awaiting renewal, just as the
    // outbox captures its intent. No changes by a caller mid-flight.
    const intent=structuredClone(mutation?.intent),idempotency=mutation?.id,baseRevision=mutation?.baseRevision;
    const {result,verified}=await dispatch({...input,session,mutation:{id:idempotency,baseRevision}},()=>({subject:session.subject,deckId,mutationId:idempotency,baseRevision,intent}));
    if(!verified())throw requestError(401);
    if(!result||Object.keys(result).length!==5||result.subject!==session.subject||result.deckId!==deckId||
      result.mutationId!==idempotency||!revision(result.revision)||!['applied','conflict'].includes(result.status)||
      result.status==='applied'&&result.revision===baseRevision)throw requestError(502);
    // No implicit retries, logout or queue deletion. The durable outbox
    // owns retry/acknowledgement and keeps identical mutation IDs.
    return result;
  }
  // Separate strict envelope, same verified transport. It cannot be
  // mistaken for a deck or enter the deck outbox by reserving a fake ID.
  send.preferences=async input=>{
    const {mutation}=input,session={...input.session};
    const immutable=structuredClone(mutation);
    if(!validPreferences(immutable?.preferences))throw requestError(400);
    const {result,verified}=await dispatch({...input,session,mutation:immutable},()=>({subject:session.subject,mutationId:immutable.id,baseRevision:immutable.baseRevision,preferences:immutable.preferences}));
    if(!verified())throw requestError(401);
    if(!validPreferenceReceipt(result,session.subject,immutable))throw requestError(502);
    return result;
  };
  send.profile=async input=>{
    const {mutation}=input,session={...input.session};
    const immutable=structuredClone(mutation);
    if(!immutable||Object.keys(immutable).length!==3||!profileRevision(immutable.baseRevision)||!validProfile(immutable.profile,true))throw requestError(400);
    const {result,verified}=await dispatch({...input,session,mutation:immutable},()=>({subject:session.subject,mutationId:immutable.id,baseRevision:immutable.baseRevision,profile:immutable.profile}));
    if(!verified())throw requestError(401);
    if(!validProfileReceipt(result,session.subject,immutable))throw requestError(502);
    return result;
  };
  return send;
}
