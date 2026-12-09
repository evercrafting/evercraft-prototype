import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pagesClient} from '../installed-social/pages-client-messaging.mjs';
const appURL='https://phone.fixture.invalid/';
const brokerURL='https://broker.fixture.invalid/';
const peer='10000000-0000-4000-8000-000000000001';
const path='/account/social/wallpaper/'+peer;
test('private wallpaper uses the verified phone session and an explicit share on the configured broker',async()=>{
  let session=JSON.stringify({access:'a'.repeat(43),expires:Date.now()+60000});
  const calls=[];
  const options={appURL,brokerURL,keys:{},
    browser:{location:{href:appURL},localStorage:{getItem:()=>session}},
    transport:async(url,q)=>{calls.push([url,q]);return new Response(null,{status:204});}};
  assert.equal(pagesClient(options).wallpaperRequest,undefined);
  const {wallpaperRequest}=pagesClient({...options,enableSharedWallpaper:true});
  await assert.rejects(wallpaperRequest(path,{method:'DELETE'}),{status:400});
  await assert.rejects(wallpaperRequest('/account/social/group-wallpaper/'+peer,{method:'HEAD'}),{status:400});
  await wallpaperRequest(path,{method:'HEAD',headers:{Authorization:'spoof'}});
  const confirmation={'X-EverCraft-Share-Wallpaper':'yes'};
  await wallpaperRequest(path,{method:'PUT',headers:confirmation,body:new Blob(['fixture'],{type:'image/jpeg'})});
  await wallpaperRequest(path,{method:'DELETE',headers:confirmation});
  for(const [url,q] of calls){
    assert.equal(url.href,new URL(path,brokerURL).href);
    assert.equal(q.headers.Authorization,'Bearer '+'a'.repeat(43));
    assert.equal(q.cache,'no-store');
  }
  assert.equal(calls[0][1].headers['X-EverCraft-Share-Wallpaper'],undefined);
  assert.equal(calls[1][1].headers['Content-Type'],'image/jpeg');
  assert.equal(calls[2][1].headers['X-EverCraft-Share-Wallpaper'],'yes');
  session=null;
  await assert.rejects(wallpaperRequest(path,{method:'HEAD'}),{status:401});
  assert.equal(calls.length,3);
});
