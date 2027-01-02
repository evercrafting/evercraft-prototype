const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const app=read("app.js"),css=read("styles.css");
const marker="/* Compact Back navigation.";
const start=css.indexOf(marker);
const back=css.slice(start);
const selector=':is(#app .bar-row>a[data-ec-context-back],.adder .ad-chrome .ad-back.ec-floating-control,#staging-friends .social-exit[data-social-exit])';
const rule=sel=>{
 const i=back.indexOf(sel+"{");assert(i>=0,"missing "+sel);
 return back.slice(i+sel.length+1,back.indexOf("}",i));
};
test("actual Back entry points narrowly share a transparent surface without changing navigation source",()=>{
 assert(start>=0);
 assert.match(app,/class="ib ec-floating-control" data-ec-context-back href=/);
 assert.match(app,/class="ib ad-back ec-floating-control" type="button" data-a="closeadder" aria-label="Back to decklist"/);
 const social=fs.readdirSync(path.join(__dirname,"../installed-social/installed-ui")).filter(f=>/^friends(?:-[a-z]+)?\.mjs$/.test(f)&&read("installed-social/installed-ui/"+f).includes('data-social-exit aria-label="Back to Evercraft"'));
 assert(social.length>=10,"versioned installed Social Back entries");
 const base=rule(selector);
 assert.match(base,/background:transparent;border:0;box-shadow:none/);
 assert.match(base,/backdrop-filter:none/);
 assert.match(base,/border-radius:0;/,"transparent Back target must retain its rectangular hit area");
 assert.doesNotMatch(base,/color:|(?:min-)?(?:inline-size|block-size|width|height):|padding:|margin:|position:/,"inherit the approved glyph, palette and 44px geometry");
 const selectors=back.replace(/\/\*[\s\S]*?\*\//g,"");
 assert.doesNotMatch(selectors,/\.v-arrow|\.decklist-return|\.ec-card-quick-trigger|\[aria-label=["']Close|\.social-threads-back|\.directory-set-back/);
});
test("overlay Back paints only the existing inset 30px contrast surface; no residual 44px Overview slab",()=>{
 const overlay=rule("#app .bar.over .bar-row>a[data-ec-context-back]::before");
 assert.match(overlay,/inset:7px;border-radius:50%/);
 assert.match(overlay,/background:var\(--ec-back-contrast,var\(--ec-floating-glass\)\);pointer-events:none/);
 assert.equal(44-7*2,30);
 const overview=css.slice(css.indexOf("/* Overview owns one compact Back"),css.indexOf(".deck-overview > .lay,"));
 assert.match(overview,/inline-size:44px;block-size:44px/);
 assert.match(overview,/background:transparent!important/);
 assert.match(overview,/--ec-back-contrast:var\(--overview-back-paint\)/);
 assert.doesNotMatch(overview,/background:var\(--overview-back-paint\)/);
 // Worst-case light artwork behind the existing smoked-glass material.
 const material=css.match(/--ec-floating-glass:rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)/);
 const ink=css.match(/--ec-floating-ink:#([0-9a-f]{6})/i);
 assert(material&&ink);
 const rgb=material.slice(1,4).map(Number),alpha=Number(material[4])/100;
 const fg=ink[1].match(/../g).map(x=>parseInt(x,16));
 const bg=rgb.map(c=>c*alpha+255*(1-alpha));
 const luminance=v=>v.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
 assert((luminance(fg)+.05)/(luminance(bg)+.05)>=4.5,"contrast remains readable on maximum-white artwork");
});
test("Back press retains the hit box and contrast; existing glyph tokens and reduced motion only",()=>{
 const active=selector+':active:not(:disabled):not([aria-disabled="true"])';
 assert.match(rule(active),/scale:none;transform:none;background:transparent/);
 assert.match(rule(active+">svg"),/scale:var\(--ec-tap-scale\);opacity:var\(--ec-tap-icon-opacity\)/);
 assert.match(rule(selector+">svg"),/transition:scale var\(--ec-motion-feedback\)/);
 const reduced=back.slice(back.indexOf("@media(prefers-reduced-motion:reduce)"),back.indexOf("@media(forced-colors:active)"));
 assert(reduced.includes(selector+">svg{transition:none}"));
 assert(reduced.includes(active+">svg{scale:none}"));
 assert.match(back,/@media\(forced-colors:active\)[\s\S]*border:1px solid ButtonText/);
 assert.match(css,/inline-size:44px;block-size:44px;min-inline-size:44px;min-block-size:44px/);
 assert.match(css,/inline-size:var\(--ec-floating-glyph,18px\);block-size:var\(--ec-floating-glyph,18px\)/);
});
test("Library departure retains the exact accepted link offset, not the later hash-render offset",()=>{
 const vm=require("node:vm");
 const start=app.indexOf('window.addEventListener("click",event=>{',app.indexOf("// Snapshot before ordinary hash navigation"));
 const end=app.indexOf('\ndocument.addEventListener("click",event=>{',start);
 assert(start>=0&&end>start);
 const readStart=app.indexOf("  const departure=old.libraryDeparture;");
 const readEnd=app.indexOf("  rememberRouteView(M,old,top);",readStart);
 const restoreSource=app.slice(readStart,readEnd);
 const visit={hash:"#/decks"},link={hash:"#/list/gisa",target:"",hasAttribute:()=>false};
 const context={M:{base:"decks"},routeVisit:visit,now:0,hash:visit.hash,old:visit,offset:866,
  visitHash:()=>context.hash,re:()=>context.offset,performance:{now:()=>context.now},
  queueMicrotask:fn=>context.cleanup=fn,window:{addEventListener:(name,fn,capture)=>{assert.equal(name,"click");assert.equal(capture,true);context.click=fn}}};
 vm.createContext(context);vm.runInContext(app.slice(start,end),context);
 const event={button:0,target:{closest:selector=>{assert.equal(selector,'main.decks-screen a[href^="#/list/"]');return link;}}};
 const depart=()=>context.click(event);
 const read=()=>vm.runInContext("(function(){"+restoreSource+"return top;})()",context);
 depart();context.hash=link.hash;context.offset=831;assert.equal(read(),866);
 assert.equal(visit.libraryDeparture,undefined);assert.equal(read(),831);
 context.hash=visit.hash;context.offset=866;depart();context.hash="#/list/another";context.offset=831;assert.equal(read(),831);
 context.hash=visit.hash;context.offset=866;depart();context.hash=link.hash;context.now=5001;context.offset=831;assert.equal(read(),831);
 context.hash=visit.hash;context.now=0;context.offset=866;depart();event.defaultPrevented=true;context.cleanup();assert.equal(visit.libraryDeparture,undefined);
});
test("Library return correction survives same-visit remount and short content, then immediately yields to input",()=>{
 const start=app.indexOf("function guardLibraryRouteReturn"),end=app.indexOf("let restoredRouteScreen",start);
 const vm=require("node:vm"),events=new Map(),timers=new Map();let nextTimer=0,observe,disconnected=false;
 const makeScreen=(top,max)=>({isConnected:true,scrollHeight:max+844,clientHeight:844,scrollTop:top,
  scrollTo:({top})=>{root.current.scrollTop=top},addEventListener:(name,fn)=>events.set(name,fn)});
 const root={isConnected:true,current:makeScreen(831,831),querySelector:()=>root.current};
 const screen=root.current;screen.parentElement=root;
 const context={screen,M:{base:"decks"},routeVisit:{key:1},location:{hash:"#/decks"},AbortController,
  document:{querySelector:()=>null,addEventListener:(name,fn)=>events.set(name,fn)},
  MutationObserver:class{constructor(fn){observe=fn}observe(target,options){assert.equal(target,root);assert.equal(options.childList,true)}disconnect(){disconnected=true}},
  setTimeout:(fn,ms)=>{assert([80,2500].includes(ms));const id=++nextTimer;timers.set(id,{fn,ms});return id},
  clearTimeout:id=>timers.delete(id),requestAnimationFrame:fn=>fn()};
 vm.createContext(context);vm.runInContext(app.slice(start,end)+'guardLibraryRouteReturn(screen,866,"#/decks");',context);
 assert.equal(screen.scrollTop,831,"short content cannot restore yet");
 const retry=()=>{const [id,timer]=[...timers].find(([,t])=>t.ms===80);timers.delete(id);timer.fn()};
 screen.scrollHeight=1710;retry();assert.equal(screen.scrollTop,866,"growth without a scroll event is corrected");
 // A new same-visit main may temporarily clamp the restored position.
 root.current=makeScreen(831,831);screen.isConnected=false;observe();assert.equal(root.current.scrollTop,831);
 root.current.scrollHeight=1710;retry();assert.equal(root.current.scrollTop,866,"same-route replacement is corrected");
 root.current.scrollTop=831;events.get("scroll")();assert.equal(root.current.scrollTop,866);
 events.get("wheel")();assert(disconnected);assert.equal(timers.size,0);
 root.current.scrollTop=770;events.get("scroll")();assert.equal(root.current.scrollTop,770,"real user input wins");
});
