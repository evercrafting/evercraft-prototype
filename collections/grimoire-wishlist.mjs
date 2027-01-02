import {createWishlistAccount} from "./wishlist-account.mjs";
import {createWishlistViewSession,wishChoicesForPaperPrinting} from "./wishlist-view-session.mjs";

export function mountGrimoireWishlist({account,client,catalog,signal,add,button}){
 const port=createWishlistAccount({account,client,signal});
 const names=new Map();
 let panel=null,status=null,rows=null,limit=20,epoch=0;
 const session=createWishlistViewSession({account,port,signal,newMutationId:()=>crypto.randomUUID(),onChange:render});
 function render(state){
  if(!rows||!panel?.isConnected)return;
  const current=++epoch;
  rows.replaceChildren();
  status.textContent=({loading:"Loading Wish List…",saving:"Saving…","refresh-needed":"Wish List couldn’t load.","retry-needed":"Save could not be confirmed.",conflict:"Your list changed on another device. Review it before trying again.",unavailable:"Wish List unavailable."})[state.status]??"";
  if(state.canRetry)button(rows,"Retry save",()=>session.retry());
  if(state.status==="refresh-needed")button(rows,"Refresh",()=>session.refresh());
  if(!["ready","conflict"].includes(state.status))return;
  if(!state.items.length){status.textContent="Your Wish List is empty.";return;}
  const list=add(rows,"ul");
  for(const item of state.items.slice(0,limit)){
   const li=add(list,"li"),name=add(li,"strong",names.get(item.oracle)??"Loading card…");
   add(li,"span",item.printing?"Selected printing · "+item.finish:"Any printing");
   button(li,"Remove",()=>session.change({target:item,saved:false}));
   if(names.has(item.oracle))continue;
   const lookup=item.printing?catalog.resolveExactPrinting(item.printing,{signal}):catalog.printingsForCard(item.oracle,{signal}).then(found=>found.find(row=>row.oracle_id===item.oracle));
   Promise.resolve(lookup).then(card=>{
    if(signal.aborted||current!==epoch||!name.isConnected)return;
    if(card?.oracle_id!==item.oracle||typeof card.name!=="string"){name.textContent="Card details unavailable";return;}
    names.set(item.oracle,card.name);name.textContent=card.name;
   }).catch(()=>{if(!signal.aborted&&current===epoch)name.textContent="Card details unavailable";});
  }
  if(state.items.length>limit)button(rows,"Show more",()=>{limit+=20;render(session.snapshot());});
 }
 function section(parent){
  const details=panel=add(parent,"details");
  add(panel,"summary","Wish List");
  status=add(panel,"p");status.setAttribute("role","status");
  rows=add(panel,"div");
  panel.addEventListener("toggle",()=>{
   if(details===panel&&panel.open&&!signal.aborted){
    if(session.snapshot().canRetry)render(session.snapshot());else void session.refresh();
   }
  });
 }
 function card(parent,row,finish){
  const action=button(parent,"Add to Wish List",async()=>{
   if(signal.aborted)return;
   const choices=wishChoicesForPaperPrinting(row,finish());
   if(!choices){feedback.textContent="Choose a paper finish first.";return;}
   action.disabled=true;
   try{
    if(session.snapshot().canRetry){panel.open=true;render(session.snapshot());return;}
    if(!await session.refresh()){feedback.textContent="Wish List couldn’t load.";return;}
    const selection=mode.value==="exact"?choices.exact:choices.any;
    names.set(row.oracle_id,row.name);
    const saved=await session.change({...selection,saved:true});
    if(!signal.aborted)feedback.textContent=saved?"Saved to Wish List.":"Open Wish List to review the save.";
   }finally{if(!signal.aborted)action.disabled=false;}
  });
  const mode=add(parent,"select");mode.setAttribute("aria-label","Wish List printing preference");
  add(mode,"option","Any printing").value="any";
  add(mode,"option","This printing and finish").value="exact";
  const feedback=add(parent,"p");feedback.setAttribute("role","status");
 }
 return {section,card};
}
