const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const app=readFileSync('app.js','utf8');
const css=readFileSync('styles.css','utf8');

test('Synergy compact overlays retain glass only on their mounted deck route',()=>{
 const start=app.indexOf('const primaryHeaderRoutes='), end=app.indexOf('new MutationObserver(syncPrimaryHeaderFrost)',start);
 assert(start>=0&&end>start);
 const model={node:null,overlays:[],route:'cards',mounted:'cards',queries:[]};
 const primary=['home','decks','cards','new'];
 const query=selector=>{
  model.queries.push(selector);
  const exempt=selector.match(/:not\(\[hidden\],([^)]*)\)/)[1].split(",");
  return model.overlays.some(surface=>!exempt.includes(surface.selector));
 };
 const env={
  M:{base:'cards'},
  Bt:{
   querySelector(selector){
    if(selector.includes('[data-shell-chrome=primary]')&&primary.includes(model.mounted))return {};
    if(selector.includes('[data-shell-material=shared]')&&model.mounted==='synergy')return {};
    return null;
   },
   prepend(node){assert.equal(model.node,null);node.isConnected=true;model.node=node;}
  },
  document:{
   body:{classList:{contains:()=>true},append(...surfaces){model.overlays.push(...surfaces);}},
   querySelector:query,
   createElement:()=>({setAttribute(){},remove(){assert.equal(model.node,this);this.isConnected=false;model.node=null;}})
  }
 };
 const {syncPrimaryHeaderFrost:sync,mountShellOverlay:mount}=runInNewContext(app.slice(start,end)+'\n({syncPrimaryHeaderFrost,mountShellOverlay})',env);
 const surface=selector=>({selector,matches(list){return list.split(',').includes(selector)},setAttribute(){}});
 function change(route,mounted=route){model.overlays=[];env.M.base=route;model.mounted=mounted;sync();}
 sync();const cards=model.node;assert(cards);
 mount(surface('.cdsheet'),surface('.card-detail-motion-scrim'));sync();
 assert.equal(model.node,cards,'preserve exact Card Directory material during held card motion');
 assert(model.queries.every(selector=>!selector.includes('.synergy-picker-surface')),'primary-route paint query must remain unchanged');
 model.overlays=[];
 mount(surface('.synergy-picker-surface'));
 assert.equal(model.node,null,'Synergy exception must never apply to primary route');
 sync();assert.equal(model.node,null,'primary guard must still see unrelated overlay');
 change('analysis');assert.equal(model.node,null,'ordinary deck routes never acquire primary glass');
 change('synergy');const synergy=model.node;assert(synergy);
 for(const selector of ['.synergy-picker-surface','.synergy-card-viewer']){
  mount(surface(selector));sync();assert.equal(model.node,synergy,'preserve exact Synergy material while its own overlay is mounted');model.overlays=[];sync();assert.equal(model.node,synergy);
 }
 mount(surface('.sheet'));sync();assert.equal(model.node,null,'ordinary dialog still suppresses the material');
 change('synergy','analysis');assert.equal(model.node,null,'route intent alone never admits a stale deck header');
 change('cards');assert(model.node);
});

test('Primary route frost CSS is not broadened to Synergy overlay exceptions',()=>{
 const selectors=css.split('}').flatMap(chunk=>chunk.split('{').slice(0,-1)).filter(s=>s.includes('data-shell-chrome=primary')||s.includes('synergy-picker-surface'));
 for(const selector of selectors.filter(s=>s.includes('data-shell-chrome=primary')))assert(!selector.includes('data-shell-material=shared')&&!selector.includes('.synergy-picker-surface'),'primary and Synergy selectors must be separate');
 const synergyGuards=selectors.filter(s=>s.includes('.synergy-picker-surface'));
 assert(synergyGuards.length>=2);
 for(const guard of synergyGuards)assert(guard.includes('main.synergy-screen'),'extra overlay exceptions require the mounted Synergy workspace');
});
