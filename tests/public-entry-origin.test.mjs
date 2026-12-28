import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {test} from 'node:test';

const root=fileURLToPath(new URL('../',import.meta.url));
const origin='https://joinevercraft.com/';
const read=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8');
const cta=html=>html.match(/<a\s+class="join"\s+href="([^"]+)"/)?.[1];
const forbidden=/https?:\/\/[^\s"'<>]*(?:github\.io|workers\.dev)/i;

test('public acquisition stays on the branded origin, including friend invitations',()=>{
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'ec-public-origin-'));
  const output=path.join(parent,'site');
  try{
    execFileSync(process.execPath,[path.join(root,'scripts/build-public-entry.mjs'),output]);
    for(const route of ['', 'join/', 'invite/']){
      const html=read(output,route+'index.html');
      const expected=origin+(route==='invite/'?'#/signin':'#/signin?guest=1');
      assert.equal(cta(html),expected,route||'home');
      assert(!forbidden.test(html),route+' exposes a hosting-provider URL');
      if(route!=='invite/')assert(html.includes('class="signin-link" href="'+origin+'#/signin"'));
      const label={textContent:'Join EverCraft'},link={href:expected,querySelector:()=>label};
      const location={hash:'',search:''};
      let change;
      vm.runInNewContext(read(output,'entry.js'),{
        document:{querySelector:()=>link},location,addEventListener:(name,fn)=>{if(name==='hashchange')change=fn;}
      });
      assert.equal(link.href,expected);
      location.hash='#/account-friends?friend=AB12CD34EF56';change();
      assert.equal(link.href,origin+location.hash);
      for(const hash of ['#/account-friends?friend=BAD','#/account-friends?friend=AB12CD34EF56&next=https://evil.example','#access_token=fixture']){
        location.hash=hash;change();assert.equal(link.href,expected);
      }
      location.hash='#/account-friends?friend=AB12CD34EF56';location.search='?next=foreign';change();
      assert.equal(link.href,expected);
    }
    for(const route of ['join/','invite/']){
      const html=read(root,route+'index.html');
      assert.equal(cta(html),origin+'#/signin',route+' direct Pages entry');
      assert(!forbidden.test(html),route+' exposes a hosting-provider URL');
    }
  }finally{fs.rmSync(parent,{recursive:true,force:true});}
});
