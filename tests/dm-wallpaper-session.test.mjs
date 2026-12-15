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
test('group wallpaper paths open only when group DMs and shared wallpaper are both enabled',async()=>{
  const group='30000000-0000-4000-8000-000000000003';
  const groupPath='/account/social/group-wallpaper/'+group;
  const session=JSON.stringify({access:'b'.repeat(43),expires:Date.now()+60000});
  const calls=[];
  const options={appURL,brokerURL,keys:{},
    browser:{location:{href:appURL},localStorage:{getItem:()=>session}},
    transport:async(url,q)=>{calls.push([url,q]);return new Response(null,{status:204});}};
  // Group DMs alone never expose a wallpaper request; shared wallpaper alone refuses group paths.
  assert.equal(pagesClient({...options,enableGroupDm:true}).wallpaperRequest,undefined);
  await assert.rejects(pagesClient({...options,enableSharedWallpaper:true}).wallpaperRequest(groupPath,{method:'HEAD'}),{status:400});
  const {wallpaperRequest}=pagesClient({...options,enableSharedWallpaper:true,enableGroupDm:true});
  for(const bad of [groupPath.toUpperCase(),groupPath+'/','/account/social/group-wallpaper/'+group+'/../'+group,
    '/account/social/group-wallpaper/not-a-group','/account/social/group-wallpaper/'+group+'?peer=1']){
    await assert.rejects(wallpaperRequest(bad,{method:'HEAD'}),{status:400},bad);
  }
  const confirmation={'X-EverCraft-Share-Wallpaper':'yes'};
  await assert.rejects(wallpaperRequest(groupPath,{method:'PUT',body:new Blob(['x'],{type:'image/jpeg'})}),{status:400});
  await assert.rejects(wallpaperRequest(groupPath,{method:'GET',headers:confirmation}),{status:400});
  assert.equal(calls.length,0);
  await wallpaperRequest(groupPath,{method:'HEAD'});
  await wallpaperRequest(groupPath,{method:'PUT',headers:confirmation,body:new Blob(['fixture'],{type:'image/jpeg'})});
  await wallpaperRequest(groupPath,{method:'DELETE',headers:confirmation});
  await wallpaperRequest(path,{method:'HEAD'});
  assert.deepEqual(calls.map(([url,q])=>[url.pathname,q.method]),[[groupPath,'HEAD'],[groupPath,'PUT'],[groupPath,'DELETE'],[path,'HEAD']]);
  for(const [,q] of calls){assert.equal(q.headers.Authorization,'Bearer '+'b'.repeat(43));assert.equal(q.cache,'no-store');assert.equal(q.credentials,'omit');}
  assert.equal(calls[1][1].headers['Content-Type'],'image/jpeg');
  assert.equal(calls[0][1].headers['X-EverCraft-Share-Wallpaper'],undefined);
});
