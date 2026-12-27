const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const code=app.slice(app.indexOf('function reconcileMountedLibrary('),app.indexOf('function mountClassicMarkup('));

test('verified Library refresh preserves the physical New Deck and layout controls while updating their derived state',()=>{
  const replacements=[],removals=[];
  function node(name,children={},attrs={}){
    return {name,children:[],childNodes:[],dataset:{},textContent:'',value:'',
      querySelector:selector=>children[selector]??null,
      getAttribute:key=>attrs[key]??null,setAttribute:(key,value)=>{attrs[key]=value},
      matches:selector=>selector.split(',').includes(name),
      replaceWith(next){replacements.push([this,next]);},remove(){removals.push(this)}};
  }
  const count=node('count'),nextCount=node('next count');count.textContent='5';nextCount.textContent='4';
  const create=node('New Deck'),nextCreate=node('next New Deck');
  const list=node('List',{}, {'aria-pressed':'false'}),gallery=node('Gallery',{}, {'aria-pressed':'true'});
  const nextList=node('next List',{}, {'aria-pressed':'true'}),nextGallery=node('next Gallery',{}, {'aria-pressed':'false'});
  const rowChildren=(c,button,l,g)=>({'.deck-library-count .cnt':c,'button[data-a=newdeck]':button,
    'button[data-a="deck-library-layout"][data-v="list"]':l,'button[data-a="deck-library-layout"][data-v="gallery"]':g});
  const row=node('.deck-masthead-row',rowChildren(count,create,list,gallery));
  const nextRow=node('.deck-masthead-row',rowChildren(nextCount,nextCreate,nextList,nextGallery));
  const mast=node('.deck-masthead'),tools=node('.libtools'),staleAction=node('stale action');
  const field=node('#dq');field.value='query';
  const selectors=['.sortsel','.library-view-row','#dlist','#deck-library-more'];
  const oldResults=Object.fromEntries(selectors.map(s=>[s,node(s)]));
  const newResults=Object.fromEntries(selectors.map(s=>[s,node('next '+s)]));
  const screen=node('main',{'.deck-masthead':mast,'#dq':field,'.deck-masthead-row':row,...oldResults});
  const nextScreen=node('next main',{'.deck-masthead-row':nextRow,...newResults});
  nextScreen.dataset.libraryLayout='list';
  mast.children=[row,tools,oldResults['.library-view-row'],staleAction];
  const banner=node('.primary-five-banner'),staleStatus=node('old status');
  screen.children=[banner,mast,oldResults['#dlist'],oldResults['#deck-library-more'],staleStatus];
  const oldHeader=node('old header'),nextHeader=node('next header');
  const content={childNodes:[nextScreen]};
  const Bt={childNodes:[screen],append(){throw Error('unexpected append')},insertBefore(){throw Error('unexpected insertion')}};
  const ctx=vm.createContext({Bt,wt:{q:'query'}});vm.runInContext(code,ctx);
  assert.equal(ctx.reconcileMountedLibrary(content,screen,nextScreen,oldHeader,nextHeader,true),true);
  assert(!replacements.some(([old])=>[row,create,list,gallery,field].includes(old)),'a publish cannot detach controls between pointer-down and click');
  assert.deepEqual(replacements,selectors.map(s=>[oldResults[s],newResults[s]]),'replace only derived result branches');
  assert.equal(count.textContent,'4');assert.equal(list.getAttribute('aria-pressed'),'true');assert.equal(gallery.getAttribute('aria-pressed'),'false');
  assert.equal(field.value,'query');assert.equal(screen.dataset.libraryLayout,'list');
  assert.deepEqual(removals,[staleAction,staleStatus],'stale account-only controls are still discarded');
  // Actual account permission decisions remain outside this presentation-only reconciliation.
  assert.equal(row.querySelector('button[data-a=newdeck]'),create);
});
