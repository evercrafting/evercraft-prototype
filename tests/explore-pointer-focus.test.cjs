const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');

test('Explore pointer focus cannot repaint the keyboard outline on either close or restored opener',()=>{
  const css=readFileSync(join(__dirname,'../styles.css'),'utf8');
  const app=readFileSync(join(__dirname,'../app.js'),'utf8');
  const section=css.slice(css.indexOf('/* Explore lives above the established dock'),css.indexOf('/* Upgrades: one quiet work surface'));
  // Both sides of the modal focus transfer use the same input-modality guard.
  // Do not remove the native keyboard ring or suppress high-contrast focus.
  assert.match(section,/#dock \.cap\.tabs \.explore-toggle:focus-visible,\.explore-layer :is\(a,button\):focus-visible\s*\{\s*outline:2px solid var\(--chrome-accent\);outline-offset:-2px;\s*\}/);
  assert.match(section,/@media not all and \(forced-colors:active\)\s*\{\s*:root\[data-ec-input-pointer\] #dock \.cap\.tabs \.explore-toggle:focus,\s*:root\[data-ec-input-pointer\] \.explore-layer :is\(a,button\):focus\{outline:none\}\s*\}/);
  // The approved matte one-pixel border is not the erroneous extra outline.
  assert.match(section,/\.explore-exit\{[^}]*border:1px solid rgba\(255,255,255,\.15\);/);
  assert.match(app,/document\.addEventListener\("pointerdown",rememberFieldPointer,\{capture:true,passive:true\}\)/);
  assert.match(app,/if\(event\.key==="Tab"\)document\.documentElement\.removeAttribute\("data-ec-input-pointer"\)/);
  assert.match(app,/activateCoreModal\(node,opener,exit\)/);
  assert.match(app,/if\(restore&&opener\?\.isConnected&&!opener\.closest\("\[inert\]"\)\)opener\.focus\(\{preventScroll:true\}\)/);
});
