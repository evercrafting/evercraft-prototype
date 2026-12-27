import test from 'node:test';
import assert from 'node:assert/strict';
import {installedVoiceReleased} from '../installed-social/installed-ui/group-dm-release.mjs';
import {pagesClient} from '../installed-social/pages-client-avatar.mjs';
import {privateVoiceTransport} from '../installed-social/installed-ui/voice-transport.mjs';
import {encodeCanonicalVoice,PCM_RATE,PCM_TYPE} from '../installed-social/installed-ui/voice-canonical.mjs';
import {createVoiceThread} from '../installed-social/installed-ui/voice-thread.mjs';
import {mountVoiceConversation} from '../installed-social/installed-ui/voice-conversation.mjs';

const group='40000000-0000-4000-8000-000000000001';
const client='40000000-0000-4000-8000-000000000002';
const clip='40000000-0000-4000-8000-000000000003';
test('voice release is admitted independently; default mount remains inactive without admission',()=>{
  assert.equal(installedVoiceReleased,true);
  assert.equal(mountVoiceConversation(),null);
});
test('group UUID is the upload destination while only message sequences identify group metadata',async()=>{
  const requests=[];
  const app='https://joinevercraft.com/';
  const broker=pagesClient({browser:{location:{href:app},localStorage:{getItem:()=>JSON.stringify({access:'a'.repeat(43),expires:Date.now()+60000})}},appURL:app,
    brokerURL:'https://evercraft-owner-social.evercraft-app.workers.dev/',keys:{},enableVoice:true,
    transport:async(url,options)=>{
      requests.push([url.pathname,options]);
      return url.pathname.endsWith('/metadata')?Response.json({data:[{target:'19',id:clip,durationMs:250}]}):Response.json({id:clip,replay:false},{status:201});
    }});
  const transport=privateVoiceTransport({enabled:true,request:broker.voiceRequest});
  const blob=new Blob([encodeCanonicalVoice(new Float32Array(PCM_RATE/4))],{type:PCM_TYPE});
  assert.deepEqual(await transport.send('group',group,client,blob),{id:clip,replay:false});
  await assert.rejects(transport.send('group','19',client,blob),{status:400});
  await assert.rejects(transport.metadata('group',group,[client]),{status:400});
  assert.deepEqual(await transport.metadata('group',group,['19']),[{target:'19',id:clip,durationMs:250}]);
  assert.equal(requests.length,2);
  assert.equal(requests[0][0],'/account/social/voice/send/group/'+group+'/'+client);
  assert.deepEqual(JSON.parse(requests[1][1].body),{kind:'group',thread:group,targets:['19']});
});
test('closing or changing history invalidates in-flight audio before it is delivered',async()=>{
  const lifetime=new AbortController();
  let finish;
  const pending=new Promise(resolve=>finish=resolve);
  const voice=createVoiceThread({enabled:true,kind:'group',thread:group,signal:lifetime.signal,transport:{
    async metadata(_kind,_thread,targets){return targets.map(target=>({target,id:clip,durationMs:250}));},
    async read(){return pending;},send(){},revoke(){}
  }});
  await voice.sync([{id:19,body:'Voice message'}]);
  const reading=voice.read('19');
  await voice.sync([{id:20,body:'Voice message'}]);
  finish({});
  await assert.rejects(reading,{status:404});
  lifetime.abort();assert.equal(voice.snapshot().size,0);
});
