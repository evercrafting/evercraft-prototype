import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createShellLibrary} from '../account-sync/shell-library.mjs';
import {createVerifiedDeckTransport} from '../account-sync/verified-transport.mjs';

test('binder-preview uses singular copy wording for 1 copy and plural for multiple copies',()=>{
  const src=fs.readFileSync(new URL('../collections/binder-preview.mjs',import.meta.url),'utf8');
  assert.match(src,/card\.quantity===1\?"Remove 1 copy":"Remove all "\+countText\(card\.quantity\)\+" copies"/);
  assert.doesNotMatch(src,/"Remove all "\+countText\(card\.quantity\)\+" copies in this location/);
});

test('account scratch deck carries entered name into Build from scratch and settles refresh after create',()=>{
  const src=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
  assert.match(src,/function openMountedScratchDeck\([\s\S]*?data-account-deck-name[\s\S]*?Fc\(scan,\{mounted,op,initialName\}\)/);
  assert.match(src,/function Fc\(scan=false,accountOperation=null\)\{[\s\S]*?accountOperation\?\.initialName/);
  assert.match(src,/mountedAccountPath\("#\/list\/"\+receipt\.deckId\);[\s\S]*?refresh\(\{settleLatest:true\}\)/);
});

test('shell-library snapshot prefetches mainboard rows across all decks before projecting',async()=>{
  const S='00000000-0000-4000-8000-000000000001';
  const D1='00000000-0000-4000-8000-000000000011';
  const D2='00000000-0000-4000-8000-000000000012';
  const P1='33333333-3333-4333-8333-333333333331';
  const P2='33333333-3333-4333-8333-333333333332';
  const rev='a'.repeat(64);
  const row=(deckId,name,pid)=>({
    subject:S,generation:1,deckId,state:'cached',revision:rev,
    summary:{name:'Deck '+name,cardCount:1,updatedAt:'2027-01-01T00:00:00Z'},
    content:{name:'Deck '+name,notes:'',prefs:{},organization:{},details:{version:1,native:{kind:'built'}},
      cards:[{deck_id:deckId,board:'main',name,qty:1,commander:true,printing_id:pid,finish:'nonfoil',set_code:'cmm',collector_number:'1',tags:[],role_add:[],role_remove:[],marks:[]}],
      versions:[]}
  });
  const prefetched=[];
  const lifecycle={
    currentScope:()=>({subject:S,generation:1}),
    listCached:async()=>({subject:S,generation:1,decks:[row(D1,'Sol Ring',P1),row(D2,'Arcane Signet',P2)]}),
  };
  const shell=createShellLibrary({
    lifecycle,
    prefetchRows:async rows=>{prefetched.push(rows);},
    resolveRow:async card=>({slug:card.name.toLowerCase().replace(/\s+/g,'-'),name:card.name,printingId:card.printing_id,setCode:card.set_code,collectorNumber:card.collector_number,finish:card.finish}),
    resolveCard:()=>{throw Error('unused');}
  });
  const snap=await shell.snapshot();
  assert.equal(snap.entries.length,2);
  assert.equal(prefetched.length,3);
  assert.equal(prefetched[0].length,2);
});

test('verified-transport sends exact creationVisibility envelope accepted by broker /account/decks/mutate',async()=>{
  const S='00000000-0000-4000-8000-000000000001';
  const D='00000000-0000-4000-8000-000000000002';
  const M='00000000-0000-4000-8000-000000000003';
  const R='b'.repeat(64);
  const scope={subject:S,generation:1},device={access:'a'.repeat(43),device:'b'.repeat(43)};
  let sentBody=null,sentUrl=null;
  const send=createVerifiedDeckTransport({
    enabled:true,
    brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev',
    appOrigin:'https://joinevercraft.com',
    verifiedSession:async()=>device,
    sameSession:s=>s===device,
    currentScope:()=>scope,
    transport:async(url,opts)=>{
      sentUrl=String(url);sentBody=JSON.parse(opts.body);
      return Response.json({subject:S,deckId:D,mutationId:M,status:'applied',revision:R});
    }
  });
  const snapshot={name:'QA Test',notes:'',prefs:{},organization:{},details:{},cards:[],versions:[]};
  const receipt=await send({
    session:scope,deckId:D,isCurrent:()=>true,
    mutation:{id:M,baseRevision:null,intent:{kind:'save',snapshot},creationVisibility:{visibility:'public',disclosure:'public-after-analysis-v1'}}
  });
  assert.equal(receipt.status,'applied');
  assert.match(sentUrl,/\/account\/decks\/mutate$/);
  assert.deepEqual(sentBody.intent.creationVisibility,{visibility:'public',disclosure:'public-after-analysis-v1'});
});
