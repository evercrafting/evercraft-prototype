// The Commander landing owns search and filters. This read-only shelf consumes
// their verified selection, then delegates explicit publication/discussion to
// the existing community client/UI. It is never itself a capability admission.
import {createCommanderCommunityRoute} from "./community-route.mjs";

export function mountCommanderCommunityView({enabled=false,root,client,admission,currentContext,accountEvents,cardName,renderArtwork,openPublishedDeck,strategyLabel}={}){
  if(enabled!==true)return null;
  if(!root?.ownerDocument||!client||typeof admission!=="function"||typeof currentContext!=="function")throw TypeError("Missing community host ports");
  const doc=root.ownerDocument;
  let disposed=false,route,selected=[],visible=4,lastFilter=null,shownConfiguration=null;
  const el=(tag,cls,text)=>{
    const node=doc.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=String(text);
    return node;
  };
  const action=(label,fn,id,cls="journey-wide")=>{
    const button=el("button",cls,label);button.type="button";button.dataset.communityAction=id;
    button.addEventListener("click",()=>{if(!disposed)fn();});return button;
  };
  const text=(value,cls)=>el("p",cls,value);
  const name=(card,fallback="Commander unavailable")=>{
    try{const value=cardName?.(card.printingId,card.oracleId);if(typeof value==="string"&&value.trim())return value;}catch{}
    return fallback;
  };
  const names=commanders=>commanders.map(card=>name(card)).join(" + ");
  const strategies=deck=>{
    const labels=[];
    for(const id of deck.analysis?.strategyIds||[]){
      try{const label=strategyLabel?.(id);if(typeof label==="string"&&label.trim())labels.push(label);}catch{}
    }
    return [...new Set(labels)];
  };
  const meta=deck=>{
    const fields=[deck.creator?.name,deck.analysis?.bracket!=null?"Bracket "+deck.analysis.bracket:null,...strategies(deck)];
    return fields.filter(Boolean).join(" · ");
  };
  const art=commanders=>{
    const frame=el("div","journey-art");
    if(typeof renderArtwork==="function"){
      // Host's reviewed exact-print resolver owns the image source, crop,
      // resolution and attribution; no alternate printing or AI artwork.
      try{renderArtwork(frame,commanders.map(({printingId,oracleId,finish})=>({printingId,oracleId,finish})));}catch{}
    }
    const caption=el("div","journey-art-caption");caption.append(el("strong","",names(commanders)));frame.append(caption);
    return frame;
  };
  function roster(deck){
    const section=el("details","journey-community-roster");
    section.append(el("summary","","Decklist"));
    const list=el("ul","");
    for(const card of [...deck.commanders,...deck.cards]){
      const label=el("li","",card.quantity+" × "+name(card,"Printing unavailable"));
      list.append(label);
    }
    section.append(list);return section;
  }
  function deckCard(deck,{compare=false,list=false}={}){
    const card=el("article","journey-community-build");
    card.append(el("h3","",deck.title),text(meta(deck),"journey-community-meta"));
    if(list)card.append(roster(deck));
    if(!list){
      card.append(action("View deck",()=>void route.inspect(deck.id),"detail:"+deck.id));
      if(compare){
        const compareButton=action(selected.includes(deck.id)?"Selected for comparison":"Compare this build",()=>{
          if(selected.includes(deck.id))selected=selected.filter(id=>id!==deck.id);
          else if(selected.length<2)selected=[...selected,deck.id];
          updateCompareButtons();
        },"choose:"+deck.id);
        compareButton.setAttribute("aria-pressed",String(selected.includes(deck.id)));card.append(compareButton);
      }
    }
    return card;
  }
  function updateCompareButtons(){
    for(const button of root.querySelectorAll("[data-community-action]")){
      const id=button.dataset.communityAction;
      if(id.startsWith("choose:")){
        const chosen=selected.includes(id.slice(7));
        button.setAttribute("aria-pressed",String(chosen));button.disabled=!chosen&&selected.length>=2;
        button.textContent=chosen?"Selected for comparison":"Compare this build";
      }else if(id==="compare")button.disabled=selected.length!==2;
    }
  }
  function showMore(snapshot,total){
    if(total>visible)return action("Show more",()=>{visible+=8;render(route.snapshot());},"show-more");
    if(snapshot.hasMore)return action("Load more",()=>void route.more(),"load-more");
    return null;
  }
  function render(snapshot){
    if(disposed)return;
    if(shownConfiguration!==snapshot.configuration){shownConfiguration=snapshot.configuration;visible=4;selected=[];}
    const valid=new Set(snapshot.groups.flatMap(group=>group.publications.map(row=>row.id)));
    selected=selected.filter(id=>valid.has(id));
    // Restore only the same action, never a different button, after an
    // asynchronous page change replaces the small contained shelf.
    const active=root.contains(doc.activeElement)?doc.activeElement.dataset?.communityAction:null;
    const body=el("div","journey-community-browser");
    body.append(el("h2","","Community decks"));
    const state=el("p","journey-community-state");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    if(snapshot.status==="unavailable"){
      state.textContent="Public deck discovery is unavailable. Unpublished decks stay private.";
    }else if(snapshot.status==="unsupported-strategy"){
      state.textContent="This strategy filter is not available for community decks yet.";
    }else if(snapshot.status==="waiting-catalog"){
      state.textContent="Waiting for verified commander search results.";
    }else if(snapshot.status==="loading"){
      state.textContent=snapshot.view==="comparison"?"Checking selected deck revisions…":"Loading public decks…";
    }else if(snapshot.searchStatus==="partial"){
      state.textContent="Showing matches from the available verified commander catalog.";
    }
    body.append(state);
    if(snapshot.view!=="feed"){
      body.append(action("Back to builds",()=>route.returnToFeed(),"return"));
      if(snapshot.detail){
        const deck=snapshot.detail;
        body.append(art(deck.commanders),deckCard(deck,{list:true}));
        if(typeof openPublishedDeck==="function")body.append(action("Open deck discussion",()=>openPublishedDeck(deck.id),"discussion:"+deck.id));
      }else if(snapshot.comparison){
        const {decks,mainboard}=snapshot.comparison;
        const pane=el("div","journey-mini-grid");
        for(const deck of decks)pane.append(deckCard(deck,{list:true}));
        body.append(el("h3","","Compare builds"),pane,text(mainboard.shared+" shared mainboard cards · "+mainboard.left+" additional in first · "+mainboard.right+" additional in second"));
      }
    }else if(snapshot.configuration){
      body.append(action("Back to commanders",()=>void route.back(),"back-commanders"));
      const group=snapshot.groups.find(g=>g.configuration===snapshot.configuration);
      if(group){
        body.append(art(group.commanders));
        const builds=el("div","journey-mini-grid");
        for(const deck of group.publications.slice(0,visible))builds.append(deckCard(deck,{compare:true}));
        body.append(builds,action("Compare selected builds",()=>void route.compare(selected),"compare"));
        const more=showMore(snapshot,group.publications.length);if(more)body.append(more);
      }else if(snapshot.status==="current"){
        state.textContent=snapshot.hasMore?"No matching builds on this page.":"No verified public builds match these filters.";
        const more=showMore(snapshot,0);if(more)body.append(more);
      }
    }else{
      const grid=el("div","journey-mini-grid");
      for(const group of snapshot.groups.slice(0,visible)){
        const entry=el("article","journey-community-group");
        entry.append(art(group.commanders),action("Explore builds",()=>void route.openCommander(group.configuration),"commander:"+group.configuration));
        grid.append(entry);
      }
      if(snapshot.groups.length)body.append(grid);
      else if(snapshot.status==="current"&&snapshot.searchStatus!=="partial")state.textContent=snapshot.hasMore?"No matching commanders on this page.":"No published decks match these filters.";
      const more=showMore(snapshot,snapshot.groups.length);if(more)body.append(more);
    }
    if(snapshot.limited)body.append(text("Refine the filters to see more public builds."));
    // Remove empty status text from layout, while retaining the region.
    state.hidden=!state.textContent;
    root.replaceChildren(body);updateCompareButtons();
    if(active)for(const button of root.querySelectorAll("[data-community-action]"))if(button.dataset.communityAction===active&&!button.disabled){button.focus({preventScroll:true});break;}
  }
  route=createCommanderCommunityRoute({client,admission,currentContext,accountEvents,onChange:render});
  render(route.snapshot());
  return Object.freeze({
    update(filters={}){
      const signature=JSON.stringify(filters);
      if(signature!==lastFilter){lastFilter=signature;selected=[];visible=4;}
      return route.apply(filters);
    },
    invalidate(){selected=[];lastFilter=null;route.invalidate();},
    dispose(){disposed=true;route.dispose();root.replaceChildren();}
  });
}
