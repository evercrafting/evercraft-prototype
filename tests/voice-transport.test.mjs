import assert from 'node:assert/strict';
import {test} from 'node:test';
import {encodeCanonicalVoice,PCM_RATE,PCM_TYPE} from '../installed-social/installed-ui/voice-canonical.mjs';
import {privateVoiceTransport} from '../installed-social/installed-ui/voice-transport.mjs';

const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const client='40000000-0000-4000-8000-000000000003';
const bytes=encodeCanonicalVoice(new Float32Array(PCM_RATE/4));
const clip=new Blob([bytes],{type:PCM_TYPE});
const noStore={'Content-Type':PCM_TYPE,'Content-Length':String(bytes.length),'Cache-Control':'private, no-store'};

test('stays unavailable until the paired protected capability is enabled',()=>{
  assert.equal(privateVoiceTransport(),null);
  assert.throws(()=>privateVoiceTransport({enabled:true,request(){},subtle:null}),/Verified/);
});

test('sends one immutable canonical clip and accepts only the narrow receipt',async()=>{
  const calls=[];
  const voice=privateVoiceTransport({enabled:true,request:async(path,options)=>{
    calls.push([path,options]);return Response.json({id:id(9),replay:false,lease:'not exposed'},{status:201});
  }});
  assert.deepEqual(await voice.send('direct',id(1),client,clip),{id:id(9),replay:false});
  assert.equal(calls[0][0],'/account/social/voice/send/direct/'+id(1)+'/'+client);
  assert.equal(calls[0][1].method,'POST');
  assert.equal(calls[0][1].headers['Content-Type'],PCM_TYPE);
  assert.match(calls[0][1].headers['X-Content-Sha256'],/^[0-9a-f]{64}$/);
  assert.equal(calls[0][1].headers['Content-Length'],undefined);
  assert.equal(calls[0][1].credentials,'omit');
  assert.equal(calls[0][1].redirect,'error');
  assert.equal((await calls[0][1].body.arrayBuffer()).byteLength,bytes.length);
});

test('metadata is bounded to the active thread and strips private server fields',async()=>{
  const calls=[];
  const voice=privateVoiceTransport({enabled:true,request:async(path,options)=>{
    calls.push([path,options]);
    return Response.json({data:[{target:id(4),id:id(9),durationMs:250,sha256:'private',lease:'private'}]});
  }});
  assert.deepEqual(await voice.metadata('direct',id(1),[id(4)]),[{target:id(4),id:id(9),durationMs:250}]);
  assert.equal(calls[0][0],'/account/social/voice/metadata');
  assert.deepEqual(JSON.parse(calls[0][1].body),{kind:'direct',thread:id(1),targets:[id(4)]});
  await assert.rejects(voice.metadata('direct',id(1),Array(41).fill(id(4))),{status:400});
  assert.equal(calls.length,1);
});

test('reads only exact private canonical PCM and never caches it',async()=>{
  const voice=privateVoiceTransport({enabled:true,request:async()=>new Response(bytes,{headers:noStore})});
  const result=await voice.read(id(9));
  assert.equal(result.mediaType,PCM_TYPE);
  assert.equal(result.sampleRate,PCM_RATE);
  assert.equal(result.durationMs,250);
  assert.deepEqual(result.bytes,bytes);
  for(const headers of [
    {...noStore,'Cache-Control':'public'},
    {...noStore,'Content-Type':'audio/webm'},
    {...noStore,'Content-Length':String(bytes.length+1)},
  ]){
    const bad=privateVoiceTransport({enabled:true,request:async()=>new Response(bytes,{headers})});
    await assert.rejects(bad.read(id(9)),{status:502});
  }
});

test('rejects malformed inputs before network and revokes only an opaque id',async()=>{
  const calls=[];
  const voice=privateVoiceTransport({enabled:true,request:async(path,options)=>{
    calls.push([path,options]);return new Response(null,{status:204});
  }});
  await assert.rejects(voice.send('direct','prefix',client,clip),{status:400});
  await assert.rejects(voice.send('direct',id(1),client,new Blob(['compressed'],{type:'audio/webm'})),{status:400});
  await assert.rejects(voice.read('https://outside.invalid/private'),{status:404});
  assert.equal(calls.length,0);
  await voice.revoke(id(9));
  assert.deepEqual(calls.map(([path,options])=>[path,options.method]),[['/account/social/voice/'+id(9),'DELETE']]);
});
