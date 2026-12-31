import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('existing account browse guard admits only current Commander discussion outlet controls',()=>{
  const app=read('app.js'),start=app.indexOf('function mountedBrowseAllows(');
  const source=app.slice(start,app.indexOf('\nfunction ',start+1));
  const M={id:'commanders'},allows=runInNewContext(source+';mountedBrowseAllows',{M});
  let active=true,current=true;
  const slot={communityMounted:true,communityDiscussionAllows:node=>current&&node.allowed};
  const node={allowed:true,getAttribute:()=>null,closest(query){
    if(query==='[data-ec-community-discussion-outlet]')return {};
    if(query==='[data-commander-community-slot]')return active?slot:null;
    throw Error('Outlet must never use generic browse allowances');
  }};
  assert.equal(allows({primary:'cards'},node),true);
  node.allowed=false;assert.equal(allows({primary:'cards'},node),false);
  node.allowed=true;current=false;assert.equal(allows({primary:'cards'},node),false);
  current=true;slot.communityMounted=false;assert.equal(allows({primary:'cards'},node),false);
  slot.communityMounted=true;active=false;assert.equal(allows({primary:'cards'},node),false);
  active=true;M.id='cards';assert.equal(allows({primary:'cards'},node),false);
  M.id='commanders';assert.equal(allows({primary:'home'},node),false);
});

test('admitted installed route uses the canonical outlet and same scrollport, cache and invalidation',()=>{
  const host=read('commander-intelligence/community-installed-host.mjs');
  assert.match(host,/import \{connectCommunityDiscussionOutlet\} from "\.\.\/installed-social\/community-discussion-outlet\.mjs"/);
  assert.match(host,/owner\.closest\("main\.screen"\)\|\|doc\.scrollingElement/);
  assert.match(host,/openPublishedDeck:openPublishedDeck\|\|\(discussion\?\(id=>discussion\?\.open\(id\)\)/);
  assert.match(host,/discussion\?\.dispose\(\);discussion=null/);
  assert.match(host,/discussion\?\.close\(\);/);
  assert.match(host,/onInvalidate:.*view\.invalidate\(\).*apply\(true\)/);
  const sw=read('sw.js'),html=read('index.html');
  for(const asset of ['community-discussion-outlet.mjs','community-decks-ui.mjs','community-decks-state.mjs','community-decks.css?v=community-discussion1-silver-white1']){
    assert(sw.includes("'installed-social/"+asset+"'"),asset);
    assert(sw.includes('"installed-social/'+asset+'": "sha256-'),asset);
  }
  assert(html.includes('href="installed-social/community-decks.css?v=community-discussion1-silver-white1"'));
});
