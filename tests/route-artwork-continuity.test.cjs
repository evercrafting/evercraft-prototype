const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const test=require("node:test"),vm=require("node:vm");
const source=readFileSync("app.js","utf8");
const section=source.slice(source.indexOf("const routeArtworkSelector="),source.indexOf("function mountClassicMarkup("));
const uri=id=>"https://cards.scryfall.io/large/front/a/a/aaaaaaaa-1111-4111-8111-"+String(id).padStart(12,"0")+".jpg";
function fixture(){
 let outgoing=[],replaced=false;
 const root={querySelectorAll:()=>outgoing,contains:n=>outgoing.includes(n),
  replaceChildren(content){for(const node of outgoing)node.isConnected=false;
   outgoing=content.nodes;for(const node of outgoing)node.isConnected=true;replaced=true;}};
 const context=vm.createContext({innerWidth:390,innerHeight:844,devicePixelRatio:3,
  document:{elementsFromPoint:()=>[]},Bt:root,boundCommanderFrames:new Set(),commanderFrameResize:null,
  retireCardArtTarget(){},cachedArtworkBitmap:()=>null,claimArtworkBitmap:()=>false});
 vm.runInContext(section+';globalThis.api={routeArtworkKey,keepRouteArtwork,replaceClassicArtworkContent,clearRouteArtwork,summary:()=>({size:routeArtworkPool.size,pixels:routeArtworkPixels}),setScope:s=>routeArtworkScope=s};',context);
 const image=(attrs={},ready=true)=>{
  const map=new Map(Object.entries({src:uri(1),class:"cardimg","data-im":"1",width:"488",height:"680",...attrs}));
  return {complete:ready,naturalWidth:ready?672:0,naturalHeight:ready?936:0,hidden:false,isConnected:false,dataset:{},
   getAttribute:k=>map.get(k)??null,hasAttribute:k=>map.has(k),setAttribute:(k,v)=>map.set(k,v),removeAttribute:k=>map.delete(k),
   get attributes(){return [...map].map(([name,value])=>({name,value}))},
   remove(){this.parentElement=null;this.isConnected=false;},
   replaceWith(next){const i=this.content.nodes.indexOf(this);assert(i>=0);this.content.nodes[i]=next;next.parentElement=null;}
  };
 };
 const content=(...nodes)=>{const out={nodes,querySelectorAll:()=>nodes.slice()};for(const n of nodes)n.content=out;return out};
 return {context,api:context.api,image,content,root,setOutgoing(nodes){outgoing=nodes;for(const n of nodes)n.isConnected=true},get outgoing(){return outgoing},get replaced(){return replaced}};
}
test("exact route, responsive density, print and face form the admission key; private art is never eligible",()=>{
 const {api,image,context}=fixture(),a=image(),key=api.routeArtworkKey(a,"list:gisa");
 assert.ok(key);
 for(const attrs of [{src:uri(2)},{src:uri(1).replace("/front/","/back/")},{"data-import-printing":"new-id"},{srcset:"candidate 488w"},{sizes:"100vw"},{crossorigin:"anonymous"}])
  assert.notEqual(api.routeArtworkKey(image(attrs),"list:gisa"),key);
 assert.notEqual(api.routeArtworkKey(a,"list:other"),key);
 context.devicePixelRatio=2;assert.notEqual(api.routeArtworkKey(a,"list:gisa"),key);
 for(const src of ["blob:private","data:image/png;base64,aaa","https://private.example/avatar.png","img/../private.png"])
  assert.equal(api.routeArtworkKey(image({src}),"list:gisa"),null);
});
test("decoded node survives a real replacement boundary, current metadata wins, and pool owns no old parent",()=>{
 const f=fixture(),{api,image,content}=f;
 const card=image({alt:"previous"}),other=image({src:uri(2)});
 card.parentElement={old:true,closest:()=>null};f.setOutgoing([card,other]);api.setScope("list:gisa");
 api.replaceClassicArtworkContent(content(),"home:");
 assert.equal(card.isConnected,false);assert.equal(card.parentElement,null);assert.equal(api.summary().size,2);
 const fresh=image({alt:"current"},false);
 api.replaceClassicArtworkContent(content(fresh),"list:gisa");
 assert.equal(f.outgoing[0],card);assert.equal(card.getAttribute("alt"),"current");
 assert.equal(card.naturalWidth,672);assert.equal(card.isConnected,true);assert.equal(api.summary().size,1);
 const changed=image({src:uri(3)},false);
 api.replaceClassicArtworkContent(content(changed),"list:gisa");
 assert.equal(f.outgoing[0],changed,"never reuse a previous printing on a changed selection");
 api.clearRouteArtwork();assert.equal(api.summary().size,0);
});
test("retention stays strictly bounded and cannot cache failed or undecoded art",()=>{
 const {api,image}=fixture();
 for(let i=0;i<100;i++)api.keepRouteArtwork(image({src:uri(i)}),"cards:");
 assert(api.summary().size<=48);assert(api.summary().pixels<=16000000);
 const before=api.summary().size;
 api.keepRouteArtwork(image({src:uri(500)},false),"cards:");
 assert.equal(api.summary().size,before);
});
