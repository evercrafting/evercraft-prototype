import {createWishlistAccount} from "./wishlist-account.mjs";
import {createWishlistViewSession,wishChoicesForPaperPrinting} from "./wishlist-view-session.mjs";

export function openViewerWishSession({account,client,catalog},selection,current,signal){
 const scoped={syncScope:()=>current()&&!signal.aborted?account.syncScope():null};
 const port=createWishlistAccount({account:scoped,client,signal});
 const session=createWishlistViewSession({account:scoped,port,signal,newMutationId:()=>crypto.randomUUID()});
 return {
  async save(exact){
   if(!current()||signal.aborted)return false;
   if(session.snapshot().canRetry)return session.retry();
   const row=await catalog.resolveExactPrinting(selection.printing,{signal});
   if(!current()||signal.aborted||row?.id!==selection.printing||row.oracle_id!==selection.oracle)return false;
   const choices=wishChoicesForPaperPrinting(row,selection.finish);
   if(!choices||!await session.refresh()||!current())return false;
   return session.change({...choices[exact?"exact":"any"],saved:true});
  },
  canRetry:()=>session.snapshot().canRetry,
  close:session.close
 };
}
