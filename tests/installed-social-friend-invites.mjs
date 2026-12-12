import test from 'node:test';
import assert from 'node:assert/strict';
import {formatFriendCode,friendInviteLink,parseFriendInvite,scanFriendCamera} from '../installed-social/installed-ui/friend-invite.mjs';
import createQr from '../installed-social/vendor/qrcode.mjs';
import decodeQr from '../installed-social/vendor/jsqr.mjs';
const code='AB12CD34EF56';
const link=friendInviteLink(code);
test('accepts only canonical Evercraft friend codes and exact owned invite paths',()=>{
  assert.equal(formatFriendCode(' ab12-cd34-ef56 '),code);
  assert.equal(link,'https://evercrafting.github.io/evercraft-prototype/#/account-friends?friend='+code);
  assert.equal(parseFriendInvite(link),code);
  assert.equal(parseFriendInvite('https://evercraft.evercraft-app.workers.dev/friends/add?friend='+code),code);
  for(const bad of [
    null,'AB12-CD34-EF5','https://evil.example/#/account-friends?friend='+code,
    'https://evercrafting.github.io/another/#/account-friends?friend='+code,
    link+'&friend='+code,link+'&peer=abc',link.replace('https:','http:'),
    link.replace('evercrafting.github.io','evercrafting.github.io:444'),
    link.replace('evercrafting.github.io','a@evercrafting.github.io'),
    link.replace('#/account-friends','?friend='+code+'#/account-friends'),
    'https://evercraft.evercraft-app.workers.dev/friends/add?friend='+code+'#foreign',
  ]) assert.equal(parseFriendInvite(bad),null,bad);
});
const branded='https://joinevercraft.com/invite/#/account-friends?friend='+code;
test('official links are receive-only and cannot smuggle another destination or parameter',()=>{
  for(const path of ['','join/','invite/'])assert.equal(parseFriendInvite(branded.replace('invite/',path)),code);
  for(const bad of [
    branded+'&friend='+code,branded+'&redirect=https://example.org/',branded+'#extra',
    branded.replace('/invite/', '/invite/?next=external'),branded.replace('/invite/','/other/'),
    branded.replace('https:', 'http:'),branded.replace('.com/', '.com:444/'),
    branded.replace('joinevercraft','user@joinevercraft'),branded.replace('.com/', '.com.example.org/'),
    branded.replace(code,'ABC123'),branded.replace(code,code.toLowerCase())
  ])assert.equal(parseFriendInvite(bad),null);
});
for(const url of [link,branded])test('offline QR round trip for '+new URL(url).hostname,()=>{
  const make=createQr(0,'M');make.addData(url);make.make();
  assert.match(make.createDataURL(5,20),/^data:image\/gif;base64,/);
  const count=make.getModuleCount(), scale=5, border=4, width=(count+border*2)*scale;
  const rgba=new Uint8ClampedArray(width*width*4).fill(255);
  for(let y=0;y<count;y++)for(let x=0;x<count;x++)if(make.isDark(y,x)){
    for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
      const pos=(((y+border)*scale+dy)*width+(x+border)*scale+dx)*4;
      rgba[pos]=rgba[pos+1]=rgba[pos+2]=0;
    }
  }
  const decoded=decodeQr(rgba,width,width,{inversionAttempts:'dontInvert'}).data;
  assert.equal(decoded,url);
  assert.equal(parseFriendInvite(decoded),code);
});
test('unavailable camera leaves the manual-code fallback',async()=>{
  const signal=new AbortController().signal,video={srcObject:null};
  let error;
  await scanFriendCamera({signal,video,media:{},found:()=>assert.fail('scanned unexpectedly'),failed:message=>error=message});
  assert.match(error,/Enter a friend code/);
  assert.equal(video.srcObject,null);
});
test('permission finishing after close immediately releases all camera tracks',async()=>{
  const controller=new AbortController(),video={srcObject:null};
  let finish,stopped=0,permissionCalls=0;
  const pending=new Promise(r=>{finish=r;});
  const media={getUserMedia(opts){permissionCalls++;assert.deepEqual(opts,{video:{facingMode:{ideal:'environment'}},audio:false});return pending;}};
  const result=scanFriendCamera({signal:controller.signal,video,media,found:()=>assert.fail('scanned unexpectedly'),failed:()=>assert.fail('unexpected error')});
  assert.equal(permissionCalls,1);
  controller.abort();
  finish({getTracks:()=>[{stop(){stopped++;}}]});
  await result;
  assert.equal(stopped,1);
  assert.equal(video.srcObject,null);
});
