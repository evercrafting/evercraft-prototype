// One bounded cursor window at a time. Reject cycles before publishing rows;
// a failed request can retry its exact cursor without clearing prior pages.
export function createCommunityPageWindow(){
  let rows=new Map(),used=new Set(),next=null,hasPage=false;
  return Object.freeze({
    get next(){return next;},get size(){return rows.size;},get hasPage(){return hasPage;},
    get pages(){return used.size;},
    items:()=>[...rows.values()],
    append(cursor,page){
      if((!hasPage&&cursor!==null)||(hasPage&&(next===null||cursor!==next))||
          used.has(cursor)||!Array.isArray(page?.items)||page.items.length>50||
          (page.next!==null&&(typeof page.next!=='string'||!page.next||page.next===cursor||used.has(page.next))))
        throw Object.assign(Error('Community page sequence unavailable'),{status:502});
      const fresh=[];
      for(const row of page.items){
        if(!row||typeof row.id!=='string'||!row.id)
          throw Object.assign(Error('Community row unavailable'),{status:502});
        if(!rows.has(row.id)&&!fresh.some(old=>old.id===row.id))fresh.push(row);
      }
      for(const row of fresh)rows.set(row.id,row);
      used.add(cursor);hasPage=true;next=page.next;
      return fresh;
    }
  });
}

// Set-state actions and comment/report writes carry stable request payloads
// across ambiguous delivery. Never generate another key for a retry.
export function createCommunityMutation(newId=()=>crypto.randomUUID()){
  let pending=null,running=false;
  return Object.freeze({
    get busy(){return running;},
    async send(params,operation){
      if(running)throw Object.assign(Error('Request already running'),{status:409});
      const content=JSON.stringify(params);
      if(pending&&pending.content!==content)
        throw Object.assign(Error('Retry the previous action before changing it'),{status:409,code:'retry_previous'});
      if(!pending)pending={content,request:Object.freeze({...params,requestId:newId()})};
      running=true;
      try{const result=await operation(pending.request);pending=null;return result;}
      catch(error){
        // Only a definitively rejected request may be changed and submitted
        // again; transport failures and throttling keep the same idempotency key.
        if(error?.status>=400&&error.status<500&&![408,409,429].includes(error.status))pending=null;
        throw error;
      }finally{running=false;}
    }
  });
}
