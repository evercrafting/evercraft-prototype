/*
 * Exact candidate integration, not a production test. Point MIRROR_GROUP_DRAFT
 * at an authorized checkout's experiments/installed-social-group-dm directory.
 */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {pagesClient} from '../installed-social/pages-client-messaging.mjs';
import {groupDmTransport} from '../installed-social/installed-ui/group-dm-transport.mjs';

const path=process.env.MIRROR_GROUP_DRAFT;
const integration=path?test:test.skip;
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const players=[{id:id(1),name:'Owner'},{id:id(2),name:'Member'},{id:id(3),name:'Outsider'}];
const rpcScalar=new Set(['group_dm_create','group_dm_invite','group_dm_accept','group_dm_send','group_dm_leave','group_dm_transfer','group_dm_mark','group_dm_report','group_dm_block']);
const rpcNames=new Set([...rpcScalar,'group_dm_list','group_dm_members','group_dm_pending','group_dm_read']);
const sessionKey='evercraft:installed-pilot:v1:session';
const fixtureApp='https://fixture.invalid/installed/', fixtureBroker='https://broker.invalid/';
integration('installed group client, Worker action adapter and actual group SQL agree for three actors',async()=>{
 const {PGlite}=await import(process.env.EVERCRAFT_PGLITE||'@electric-sql/pglite');
 const {groupDmWorkerAdapter}=await import(pathToFileURL(resolve(path,'group-dm-worker.mjs')).href);
 const db=new PGlite(), serverTokens=new Map();
 try{
  await db.exec(`
   create role authenticated; create role anon; create schema auth;
   create table public.profiles(id uuid primary key,display_name text);
   create table public.friend_requests(sender uuid,recipient uuid,accepted boolean);
   create function auth.uid() returns uuid language sql stable as
   $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function public.is_friend(peer uuid) returns boolean language sql stable security definer as $$
    select exists(select 1 from public.friend_requests f where accepted and
      ((sender=auth.uid() and recipient=peer) or (recipient=auth.uid() and sender=peer)))$$;
   create function public.social_display_name(p text) returns text language sql immutable as
   $$select coalesce(nullif(btrim(p),''),'Player')$$;
  `);
  await db.exec(await readFile(resolve(path,'group-dm.sql'),'utf8'));
  for(let i=0;i<players.length;i++){
   const p=players[i];p.appToken=['a','b','c'][i].repeat(43);p.feedbackAccess='dummy.token.p'+i;
   serverTokens.set(p.feedbackAccess,p);
   await db.query('insert into public.profiles values($1,$2)',[p.id,p.name]);
  }
  await db.query('insert into public.friend_requests values($1,$2,true)',[players[0].id,players[1].id]);
  const handle=groupDmWorkerAdapter({projectOrigin:'https://group-fixture.supabase.co',publishableKey:'sb_publishable_fixture',permit:()=>true,fetcher:async(url,options)=>{
   const viewer=serverTokens.get(options.headers.Authorization.slice(7));
   assert(viewer,'only a verified fixture viewer JWT reaches the SQL role');
   const rpc=new URL(url).pathname.split('/').at(-1);
   assert(rpcNames.has(rpc));
   const entries=Object.entries(JSON.parse(options.body));
   const args=entries.map(([,value])=>value);
   const sql=(rpcScalar.has(rpc)?'select public.':'select * from public.')+rpc+'('+entries.map(([key],i)=>key+' => $'+(i+1)).join(',')+')'+(rpcScalar.has(rpc)?' as result':'');
   await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[viewer.id]);await db.exec('set role authenticated');
   try{
    const {rows}=await db.query(sql,args);
    // PostgREST void RPCs are HTTP 204, unlike the raw SQL engine result.
    if(["group_dm_leave","group_dm_transfer","group_dm_mark","group_dm_block"].includes(rpc))return new Response(null,{status:204});
    return Response.json(rpcScalar.has(rpc)?rows[0].result??null:rows);
   }catch(e){return Response.json({code:e.code},{status:e.code==='42501'?403:400});}
  }});
  function client(viewer){
   const localStorage={getItem:key=>key===sessionKey?JSON.stringify({access:viewer.appToken,expires:Date.now()+3600000}):null};
   const broker=pagesClient({browser:{location:{href:fixtureApp},localStorage},appURL:fixtureApp,brokerURL:fixtureBroker,keys:{},enableGroupDm:true,transport:async(url,q)=>{
    assert.equal(url.href,fixtureBroker+'account/social/action');
    assert.equal(q.headers.Authorization,'Bearer '+viewer.appToken);
    const {action,...params}=JSON.parse(q.body);
    const r=await handle({viewer,action,params,signal:q.signal});
    return Response.json({data:r.data},{status:r.status});
   }});
   return groupDmTransport({enabled:true,action:broker.groupAction});
  }
  const [owner,member,outsider]=players.map(client);
  await assert.rejects(owner.create('Rejected',{peers:[players[1].id,players[2].id]}),{status:404});
  assert.deepEqual(await owner.list(),[]);
  const group=await owner.create('Friday', {peers:[players[1].id]});
  const [invite]=await member.pending();
  assert.equal(invite.group,group);assert.equal(invite.title,'Friday');assert.equal(invite.inviterName,'Owner');
  assert.deepEqual(await outsider.pending(),[]);
  await assert.rejects(outsider.accept(invite.id),{status:404});
  await assert.rejects(outsider.read(group),{status:404});
  await assert.rejects(member.read(group),{status:404});
  assert.equal(await member.accept(invite.id),group);
  assert.deepEqual((await member.read(group)).messages,[]);
  const seq=await owner.send(group,id(12),'Welcome!');
  assert.equal(await owner.send(group,id(12),'Welcome!'),seq);
  assert.deepEqual((await member.read(group)).messages.map(m=>m.body),['Welcome!']);
  assert.equal((await member.list())[0].unread,1);
  await member.mark(group,seq);
  assert.equal((await member.list())[0].unread,0);
  const report=await member.report(group,seq,'spam');
  assert.equal(await member.report(group,seq,'spam'),report);
  await assert.rejects(outsider.report(group,seq,'spam'),{status:404});
  for(let i=0;i<44;i++)await owner.send(group,id(100+i),'Backlog '+i);
  const [unread]=await member.list();
  assert.equal(unread.unread,44);
  assert.equal(unread.firstUnread,seq+1);
  const firstPage=await member.read(group,{from:unread.firstUnread});
  assert.equal(firstPage.messages.length,40);
  assert.equal(firstPage.messages[0].body,'Backlog 0');
  assert.equal(firstPage.messages.at(-1).body,'Backlog 39');
  assert.equal(firstPage.more,true);
  const lastPage=await member.read(group,{from:firstPage.messages.at(-1).seq+1});
  assert.equal(lastPage.messages.length,4);
  assert.equal(lastPage.more,false);
  await member.block(group,players[0].id);
  assert.deepEqual((await member.read(group)).messages,[]);
  await member.leave(group);
  await assert.rejects(member.read(group),{status:404});
  await owner.leave(group);
  assert.deepEqual(await owner.list(),[]);
 }finally{await db.close();}
});
