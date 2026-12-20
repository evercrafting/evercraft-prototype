// Account-scoped adapter for the existing installed account broker. It owns
// no credentials, renewal keys, storage, or session lifecycle. The caller
// supplies the existing pages-client verifiedSession/current-device ports
// and a live app-account subject/generation fence.
const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const token=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
const revision=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a,b)=>a&&b&&a.subject===b.subject&&a.generation===b.generation;
const requestError=(status)=>Object.assign(Error('Account sync unavailable; the local change is retained'),{status});
export function createVerifiedDeckTransport({enabled=false,brokerURL,appOrigin,verifiedSession,sameSession,currentScope,transport=fetch}){
  const api=new URL(brokerURL);
  if(api.protocol!=='https:'||api.href!==api.origin+'/'||api.origin===appOrigin||
     new URL(appOrigin).origin!==appOrigin||!appOrigin.startsWith('https://'))throw Error('Unexpected account sync origin');
  return async function send({session,deckId,mutation,isCurrent}){
    const fence=()=>enabled===true&&typeof isCurrent==='function'&&isCurrent()&&same(session,currentScope());
    if(!fence()||!id(session.subject)||!Number.isSafeInteger(session.generation)||session.generation<0||
      !id(deckId)||!id(mutation?.id)||!(mutation.baseRevision===null||revision(mutation.baseRevision)))throw requestError(401);
    // No new sign-in path and no access to localStorage. Existing session
    // validation/renewal must finish before capturing the headers.
    const active=await verifiedSession();
    if(!fence()||!sameSession(active)||!token(active?.access)||!token(active?.device))throw requestError(401);
    const body=JSON.stringify({subject:session.subject,deckId,mutationId:mutation.id,baseRevision:mutation.baseRevision,intent:mutation.intent});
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
    if(!result||Object.keys(result).length!==5||result.subject!==session.subject||result.deckId!==deckId||
      result.mutationId!==mutation.id||!revision(result.revision)||!['applied','conflict'].includes(result.status)||
      result.status==='applied'&&result.revision===mutation.baseRevision)throw requestError(502);
    // No implicit retries, logout or queue deletion. The durable outbox
    // owns retry/acknowledgement and keeps identical mutation IDs.
    return result;
  };
}
