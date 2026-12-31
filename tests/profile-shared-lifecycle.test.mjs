import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {connectInstalledCommunityLifecycle} from '../commander-intelligence/community-installed-host.mjs';
const id=n=>'41000000-0000-4000-8000-'+String(n).padStart(12,'0');
const settle=()=>new Promise(r=>setImmediate(r));
function fixture({member=true,startDemand=false,presentation=true,admitted=true}={}){
 const window=new EventTarget(),doc=new EventTarget(),app=new EventTarget();
 window.location={hash:'#/home'};window.document=doc;doc.hidden=false;
 doc.getElementById=k=>k==='app'?app:null;app.querySelector=()=>null;
 let observations=0,retired=0,calls=0,admissions=0,disconnect=0,scopeGeneration=1,demand=startDemand,observer,policy='fixture-policy',pending=null,subject=id(1),capabilities;
 const records=[],clients=[];
 window.MutationObserver=class{observe(){observations++;}disconnect(){retired++;}};
 const account={snapshot:()=>({state:member?'signed-in':'signed-out',generation:scopeGeneration}),syncScope:()=>member?{subject,generation:scopeGeneration}:null,localAccess:()=>!member};
 const profile={
  hasDemand:()=>demand,observeDemand(fn){observer=fn;fn(demand);return ()=>{observer=null;disconnect++;};},
  presentation:()=>presentation?{mountCommon:()=>{},resolveCard:()=>{},renderArtwork:()=>{},cardName:()=>''}:null,
  connect(ports){assert.equal(ports.enabled,true);assert.equal(ports.currentContext().state,'member');assert.equal(ports.admission().status,'admitted');const record={ports,disposed:false};records.push(record);return {dispose(){record.disposed=true;}};}
 };
 const pagesClient={async communityDeckClient({enabled,currentContext}){
  assert.equal(enabled,true);calls++;const client={async admission({signal}){admissions++;if(pending)await pending; if(signal.aborted)throw Error('aborted');return admitted?{status:'admitted',generation:id(99),policyVersion:policy,...capabilities&&{capabilities}}:{status:'unavailable'};}};
  clients.push({client,currentContext});return client;
 }};
 const lifecycle=connectInstalledCommunityLifecycle({window,account,pagesClient,profile});
 return {window,doc,lifecycle,records,clients,calls:()=>calls,admissions:()=>admissions,observations:()=>observations,retired:()=>retired,disconnect:()=>disconnect,
  changeDemand(v){demand=v;observer?.(v);},present(){presentation=true;window.dispatchEvent(new Event('evercraft:community-presentation-ready'));},
  route(hash){window.location.hash=hash;window.dispatchEvent(new Event('hashchange'));},
  switchMember(){scopeGeneration++;subject=id(2);window.dispatchEvent(new Event('evercraft:account-changed'));},
  signOut(){member=false;scopeGeneration++;window.dispatchEvent(new Event('evercraft:account-changed'));},
  revoke(){admitted=false;window.dispatchEvent(new Event('online'));},rotate(){policy='new-policy';window.dispatchEvent(new Event('online'));},capability(v){capabilities=v;window.dispatchEvent(new Event('online'));},hold(){let resolve;pending=new Promise(r=>resolve=r);return ()=>{pending=null;resolve();};}};
}
test('ordinary home/private/guest profile does not probe shared admission',async()=>{
 const f=fixture();const g=fixture({member:false,startDemand:true});try{await settle();assert.equal(f.calls(),0);assert.equal(g.calls(),0);assert.equal(f.records.length+g.records.length,0);}finally{f.lifecycle.dispose();g.lifecycle.dispose();}
});
test('admitted profile mounts without a Commander observer and shares the actual existing client across routes',async()=>{
 const f=fixture();try{
  f.changeDemand(true);await settle();
  assert.equal(f.calls(),1);assert.equal(f.records.length,1);assert.equal(f.observations(),0);
  assert.equal(f.records[0].ports.client,f.clients[0].client);
  f.route('#/cards/commanders');await settle();
  assert.equal(f.calls(),1);assert.equal(f.observations(),1);assert.equal(f.records.length,1);
  f.changeDemand(false);assert.equal(f.records[0].disposed,true);await settle();assert.equal(f.calls(),1);
  f.changeDemand(true);await settle();assert.equal(f.records.length,2);assert.equal(f.records[1].ports.client,f.clients[0].client);
  f.route('#/home');assert.equal(f.retired(),1);await settle();assert.equal(f.calls(),1);
  f.changeDemand(false);assert.equal(f.records[1].disposed,true);assert.equal(f.records[1].ports.admission(),null);
 }finally{f.lifecycle.dispose();assert.equal(f.disconnect(),1);}
});
test('delayed presentation cannot bypass admission and resumes the same verified service',async()=>{
 const f=fixture({startDemand:true,presentation:false});try{await settle();assert.equal(f.calls(),1);assert.equal(f.records.length,0);f.present();await settle();assert.equal(f.calls(),1);assert.equal(f.records.length,1);assert.equal(f.records[0].ports.client,f.clients[0].client);}finally{f.lifecycle.dispose();}
});
test('revoked admission, changed receipt, and account switch retire previous profile authority',async()=>{
 const f=fixture({startDemand:true});try{
  await settle();const old=f.records[0];f.rotate();await settle();assert(old.disposed);assert.equal(f.records[1].ports.admission().policyVersion,'new-policy');assert.equal(f.calls(),1);
  const rotated=f.records[1];f.switchMember();assert(rotated.disposed);await settle();assert.equal(f.records[2].ports.currentContext().subject,id(2));assert.equal(f.calls(),2);
  f.revoke();await settle();assert(f.records[2].disposed);assert.equal(f.records[2].ports.admission(),null);
  f.signOut();await settle();assert.equal(f.records.length,3);
 }finally{f.lifecycle.dispose();}
});
test('candidate capability withdrawal retires shared profile even with unchanged generation and policy',async()=>{
 const f=fixture({startDemand:true});try{
  await settle();const base=f.records[0];
  f.capability({analyzedPublication:true,disclosedCreation:false});await settle();assert(base.disposed);
  assert.deepEqual(f.records[1].ports.admission().capabilities,{analyzedPublication:true,disclosedCreation:false});
  const friend=f.records[1];f.capability(undefined);await settle();assert(friend.disposed);
  assert.equal(f.records[2].ports.admission().capabilities,undefined);assert.equal(f.calls(),1);
 }finally{f.lifecycle.dispose();}
});
test('dismissed profile aborts pending admission and cannot revive later',async()=>{
 const f=fixture();const release=f.hold();try{f.changeDemand(true);await settle();assert.equal(f.admissions(),1);f.changeDemand(false);release();await settle();assert.equal(f.records.length,0);}finally{f.lifecycle.dispose();}
});
test('classic exact-print resolver is a single bounded shared public presentation port',async()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const block=app.slice(app.indexOf('var communityPublicDeckPresentation;'),app.indexOf('function exactArtworkPrinting(id){'));
 const calls=[],images=[];const ctx=vm.createContext({exactArtworkPrinting:v=>/^[a-f0-9-]{36}$/.test(v),isPaperPrinting:r=>r.games.includes('paper'),
  Ee:async url=>{calls.push(url);const printing=url.split('/').at(-1);return {id:printing,oracle_id:id(9),games:['paper'],name:'Verified '+printing};},
  We:(printing,type)=>printing+':'+type,document:{createElement:()=>({})}});
 vm.runInContext(block,ctx);
 const p=ctx.sharedPublicDeckPresentation();assert.equal(p,ctx.sharedPublicDeckPresentation());
 const [a,b]=await Promise.all([p.resolveCard(id(8),id(9)),p.resolveCard(id(8),id(9))]);
 assert.equal(a,b);assert.equal(calls.length,1);assert.equal(p.cardName(id(8),id(9)),a.name);
 assert.equal(await p.resolveCard(id(8),id(19)),null);assert.equal(p.cardName(id(8),id(19)),'');
 assert.equal(await p.resolveCard('bad',id(9)),null);assert.equal(calls.length,2);
 const classes=[];p.renderArtwork({append:v=>images.push(v),classList:{add:v=>classes.push(v)}},[{printingId:id(8),oracleId:id(9)},{printingId:id(18),oracleId:id(19)}]);
 assert.deepEqual(images.map(x=>x.src),[id(8)+':art_crop',id(18)+':art_crop']);assert.deepEqual(classes,['journey-community-pair-art']);
 assert.match(app,/communitySlot\.resolvePublicCard=presentation\.resolveCard/);
 assert.match(app,/EvercraftCommunityPresentation.*sharedPublicDeckPresentation\(\)/);
 const bootstrap=readFileSync(new URL('../installed-social/auth/bootstrap.mjs',import.meta.url),'utf8');
 assert.match(bootstrap,/profile:\{\s*hasDemand:hasInstalledProfileCommunityDemand/);
 assert.match(bootstrap,/connect:connectProfileCommunityFromSharedLifecycle/);assert.match(bootstrap,/mountCommon:mountCommunityDecks/);
});
