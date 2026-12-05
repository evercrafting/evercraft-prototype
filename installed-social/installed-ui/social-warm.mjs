// Short-lived, tab-local snapshots. Keys are chosen by the UI, never arbitrary URLs.
export function privateSocialWarm({now=Date.now,maxAge=90_000,limit=12}={}){
 const rows=new Map();
 let generation=null,denied=false;
 function sync(status){
   const next=Number.isSafeInteger(status?.generation)?status.generation:null;
   if(next===null){rows.clear();return false;}
   if(generation!==null&&next<generation)return false;
   if(next!==generation){rows.clear();generation=next;denied=false;}
   if(status.state!=='signed-in'){rows.clear();return false;}
   return !denied;
 }
 return {
   sync,
   get(status,key){if(!sync(status))return;const r=rows.get(key);if(r&&now()-r.at<maxAge)return r.data;if(r)rows.delete(key);},
   put(status,key,data){if(!sync(status))return;rows.delete(key);rows.set(key,{at:now(),data});while(rows.size>limit)rows.delete(rows.keys().next().value);},
   clear(){rows.clear();},
   deny(status){if(!sync(status))return false;rows.clear();denied=true;return true;},
 };
}
