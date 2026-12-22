const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const text=fs.readFileSync('app.js','utf8');
const start=text.indexOf('function installEvercraftUpdateLifecycle(){');
const source=text.slice(start,text.indexOf('\nfunction bs(){',start));
async function fixture({route='deck',dirty=false,running=false,account=false,hidden=false,waiting=false,installing=false}={}){
 const version='ec5.0.release-old',next='ec5.0.release-new';
 const callbacks={},timers=new Map(),intervals=[],events={};
 let now=0,id=0,requests=0,reloads=0,proposals=0;
 class Channel{constructor(){this.port1={close(){}};this.port2={postMessage:d=>this.port1.onmessage?.({data:d})}}}
 const active={postMessage(m,[port]){port.postMessage(version)}};
 const pending={postMessage(m,[port]){if(m.type==='shell-version')port.postMessage(next);if(m.type==='shell-update-prepare')proposals++}};
 const reg={active,waiting:waiting?pending:null,installing:installing?{}:null,update:async()=>{requests++},addEventListener(){}};
 const service={controller:active,register:async()=>reg,addEventListener(){}};
 const document={hidden,visibilityState:hidden?'hidden':'visible',readyState:'complete',documentElement:{dataset:{}},activeElement:{matches:()=>false},querySelector:s=>s.includes('meta[')?{content:version}:s==='#app main'?{}:null,addEventListener(){}};
 const sandbox={navigator:{serviceWorker:service,onLine:true},document,sessionStorage:{getItem:()=>null,removeItem(){},setItem(){}},performance:{now:()=>now},Date:{now:()=>now},M:{base:route},b:{id:'test'},Dt:()=>dirty,ot:{running},accountShellDocument:account?{editor:{phase:'editing'}}:null,window:{addEventListener:(n,f)=>{events[n]=f}},location:{hash:'#/deck/test',reload:()=>reloads++},recordDiagnostic(){},MessageChannel:Channel,setTimeout:(f,t)=>{timers.set(++id,{f,t});return id},clearTimeout:i=>timers.delete(i),setInterval:(f,t)=>{intervals.push({f,t})}};
 vm.runInNewContext(source+';installEvercraftUpdateLifecycle();',sandbox);
 for(let i=0;i<10;i++)await Promise.resolve();
 return {intervals,timers,reg,document,sandbox,requests:()=>requests,proposals:()=>proposals,async advance(){now+=15000;await intervals[0].f();for(let i=0;i<10;i++)await Promise.resolve();const entries=[...timers.values()];timers.clear();for(const {f} of entries){await f();for(let i=0;i<10;i++)await Promise.resolve();}}};
}
(async()=>{
 let f=await fixture();assert.equal(f.intervals[0].t,15000);assert.equal(f.requests(),1);await f.advance();assert.equal(f.requests(),2);
 f=await fixture({hidden:true});assert.equal(f.requests(),0);await f.advance();assert.equal(f.requests(),0);
 f=await fixture({installing:true});await f.advance();assert.equal(f.requests(),0);
 for(const options of [{dirty:true},{running:true},{account:true},{route:'list'}]){f=await fixture({...options,waiting:true});await f.advance();assert.equal(f.proposals(),0,JSON.stringify(options))}
 f=await fixture({waiting:true});await f.advance();assert.equal(f.proposals(),1);
 console.log('PASS 15-second foreground check, background and active-download suppression, clean device deck handoff, dirty/analysis/account/edit route veto');
})().catch(e=>{console.error(e);process.exitCode=1});
