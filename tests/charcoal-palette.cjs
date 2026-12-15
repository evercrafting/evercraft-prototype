const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const test=require('node:test');
const read=path=>readFileSync(path,'utf8');
const css=read('styles.css');
const index=read('index.html');
const sw=read('sw.js');
const cssVar=(name)=>css.match(new RegExp('--'+name+':(#[a-f0-9]{6})\\b','i'))?.[1];
const lum=hex=>{
 assert.match(hex,/^#[a-f0-9]{6}$/i);
 const r=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return r[0]*.2126+r[1]*.7152+r[2]*.0722;
};
const contrast=(a,b)=>{const l=[lum(a),lum(b)].sort((x,y)=>y-x);return (l[0]+.05)/(l[1]+.05);};
test('new neutral accent, text and muted labels stay readable on dark surfaces',()=>{
 for(const bg of ['bg','bg2','panel','raise']){
  for(const fg of ['text','muted','chrome-accent','chrome-accent-h'])
   assert(contrast(cssVar(bg),cssVar(fg))>=4.5,fg+' on '+bg);
 }
 assert(contrast(cssVar('ink'),cssVar('chrome-accent'))>=7);
 assert.equal(cssVar('score').toLowerCase(),'#f452a2');
});
test('cache versions and the installed theme agree without changing app identity',()=>{
 const manifest=JSON.parse(read('manifest.webmanifest'));
 assert.equal(manifest.theme_color.toLowerCase(),cssVar('bg').toLowerCase());
 assert.equal(manifest.background_color.toLowerCase(),cssVar('bg').toLowerCase());
 assert.equal(manifest.id,'./');
 assert.equal(manifest.scope,'./');
 assert.equal(manifest.start_url,'./#/home');
 assert.deepEqual(manifest.icons.map(icon=>icon.src),['icon-192.png','icon-512.png','icon-maskable-512.png']);
 assert.match(index,/<link rel="apple-touch-icon" href="apple-touch-icon.png">/);
 const appAsset=index.match(/app\.js\?v=[\w.-]+/)?.[0];
 const cssAsset=index.match(/styles\.css\?v=[\w.-]+/)?.[0];
 const friendsAsset=index.match(/installed-social\/installed-ui\/friends\.css\?v=[\w.-]+/)?.[0];
 for(const asset of [appAsset,cssAsset,friendsAsset,'brand/evercraft-logo-ivory.svg','brand/evercraft-icon-small-ivory.svg']){
  assert(asset,'missing release asset');
  assert(index.includes(asset),'`'+asset+'` missing in index');
  assert(sw.includes(asset),'`'+asset+'` missing in SW');
 }
 assert(sw.includes("var V='ec"+appAsset.split('=')[1]+"'"));
 assert(sw.includes('installed-social/auth/bootstrap.mjs?v=account-entry1'));
});


test('charcoal chrome does not override the existing art-derived deck title color',()=>{
 const app=read('app.js'),css=read('styles.css');
 assert.match(app,/function Ja\(e\)\{return"--deck:"\+e\.col/);
 assert.match(app,/function Rt\(e\).*col:t\.col/);
 assert.match(app,/function qs\(e\).*Ds\(deckTileImage/);
 assert.match(css,/\.eyebrow\.dc\{color:var\(--deck[-\w]*(?:,var\(--deck\))?\)/);
});
