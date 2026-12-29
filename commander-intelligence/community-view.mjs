// The Commander landing owns search and filters. This read-only shelf consumes
// their verified selection, then delegates explicit publication/discussion to
// the existing community client/UI. It is never itself a capability admission.
import {publicDeckBudget} from "./community-discovery.mjs";
import {createCommanderCommunityRoute} from "./community-route.mjs";

// The owner has explicitly chosen to publish complete saved versions.
// Reuse the per-deck verified publication handle, not a private-list projection.
export async function publishReadyCommanderDecks({candidates,prepare,current,onProgress=()=>{}}){
  const result={published:0,already:0,failed:0,stopped:false,profilePrivate:false};
  for(const [index,deck] of candidates.entries()){
    if(!current()){result.stopped=true;break;}
    onProgress(index+1,candidates.length);
    try{
      const selected=await prepare(deck.id);
      if(!current()){result.stopped=true;break;}
      if(selected.active){result.already++;continue;}
      await selected.publish({confirmed:true,description:""});
      if(!current()){result.stopped=true;break;}
      result.published++;
    }catch(error){
      if(!current()){result.stopped=true;break;}
      if(error?.code==="profile_not_public"){result.profilePrivate=true;break;}
      result.failed++;
    }
  }
  return result;
}

export function mountCommanderCommunityView({enabled=false,root,client,admission,currentContext,accountEvents,cardName,resolveCard,renderArtwork,openPublishedDeck,strategyLabel,styleChoices,readQuote,priceEvents,publicOnly=false,initialFeed="for-you",onStyleSelection,onObservedStyles,onSignIn}={}){
  if(enabled!==true)return null;
  if(!root?.ownerDocument||!client||typeof admission!=="function"||typeof currentContext!=="function")throw TypeError("Missing community host ports");
  const doc=root.ownerDocument;
  let renderCount=0;
  let disposed=false,route,selected=[],visible=publicOnly?6:4,lastFilter=null,shownConfiguration=null,budgetUpdate=null,feedMode=["for-you","trending","new","saved"].includes(initialFeed)?initialFeed:"for-you",parentFilters={},styleFilter=null,styleLimit=12,pagingObserver=null;
  const previews=new Map(),previewArts=new Map(),styleArts=new Map(),observedStyles=new Set();
  const clearPresentation=()=>{previews.clear();previewArts.clear();styleArts.clear();observedStyles.clear();};
  const remember=(cache,key,create,max)=>{
    let node=cache.get(key);if(node){cache.delete(key);cache.set(key,node);return node;}
    node=create();cache.set(key,node);if(cache.size>max)cache.delete(cache.keys().next().value);return node;
  };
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
    const fields=[deck.creator?.name,deck.budget?usd.format(deck.budget.cents/100)+" · "+deck.budget.asOf:null,deck.analysis?.bracket!=null?"Bracket floor "+deck.analysis.bracket:null,...strategies(deck)];
    return fields.filter(Boolean).join(" · ");
  };
  const art=(commanders,{eager=false}={})=>{
    const frame=el("div","journey-art");
    if(typeof renderArtwork==="function"){
      // Host's reviewed exact-print resolver owns the image source, crop,
      // resolution and attribution; no alternate printing or AI artwork.
      try{renderArtwork(frame,commanders.map(({printingId,oracleId,finish})=>({printingId,oracleId,finish})),{eager});}catch{}
    }
    const caption=el("div","journey-art-caption"),heading=el("strong","",names(commanders));caption.append(heading);frame.append(caption);
    if(typeof resolveCard==="function")void Promise.all(commanders.map(async card=>{try{return name(card,"")||(await resolveCard(card.printingId,card.oracleId))?.name||"Commander unavailable";}catch{return "Commander unavailable";}})).then(labels=>{if(!disposed)heading.textContent=labels.join(" + ");});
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
    section.append(list);
    section.addEventListener("toggle",()=>{if(!section.open||typeof resolveCard!=="function"||section.dataset.resolved)return;section.dataset.resolved="1";const rows=[...deck.commanders,...deck.cards];void(async()=>{for(let i=0;i<rows.length&&section.isConnected&&!disposed;i++){const card=rows[i];try{const label=name(card,"")||(await resolveCard(card.printingId,card.oracleId))?.name;if(label&&section.isConnected)list.children[i].textContent=card.quantity+" × "+label;}catch{}}})();});
    return section;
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
  const svg=(tag)=>doc.createElementNS("http://www.w3.org/2000/svg",tag);
  function mana(colors){
    const frame=el("div","community-deck-identity");
    const ordered=[..."WUBRG"].filter(c=>colors?.includes(c));
    frame.setAttribute("aria-label",ordered.length?ordered.join(" "):"Colorless");
    for(const color of ordered.length?ordered:["C"]){
      const icon=svg("svg"),use=svg("use");icon.setAttribute("viewBox","0 0 100 100");icon.setAttribute("aria-hidden","true");use.setAttribute("href","#mana-pip-"+color);icon.append(use);frame.append(icon);
    }
    return frame;
  }
  function bookmark(deck){
    if(typeof deck.viewer?.saved!=="boolean"&&!publicOnly)return null;
    const btn=action("",async()=>{
      if(typeof deck.viewer?.saved!=="boolean"){onSignIn?.();return;}
      btn.disabled=true;
      if(publicOnly)btn.setAttribute("aria-pressed",String(!deck.viewer?.saved));
      const ok=await route.toggleSaved(deck.id);
      btn.disabled=false;btn.setAttribute("aria-pressed",String(deck.viewer?.saved===true));if(!ok&&btn.isConnected)btn.setAttribute("title","Unable to update saved deck. Try again.");
    },"save:"+deck.id,"community-deck-bookmark");
    btn.setAttribute("aria-label",(deck.viewer?.saved?"Remove ":"Save ")+deck.title+(deck.viewer?.saved?" from Saved Decks":" to Saved Decks"));
    btn.setAttribute("aria-pressed",String(deck.viewer?.saved===true));
    const icon=svg("svg"),path=svg("path");
    icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");path.setAttribute("d","M6 3h12v18l-6-4-6 4z");path.setAttribute("stroke-linejoin","round");icon.append(path);btn.append(icon);
    return btn;
  }
  function publicationPreview(deck,featured,configuration){
    const signature=JSON.stringify([deck.id,deck.revision,deck.commanders,deck.title,deck.colorIdentity,deck.creator,deck.analysis,deck.budget,deck.viewer,deck.trendingThisWeek,featured,configuration]);
    const artKey=JSON.stringify([deck.id,deck.revision,deck.commanders]);
    const artLimit=publicOnly?250:28;
    if(previews.has(signature)){
      const cached=previews.get(signature),frame=remember(previewArts,artKey,()=>art(deck.commanders,{eager:featured||!publicOnly}),artLimit);
      if(frame.parentElement!==cached){cached.querySelector(":scope > .journey-art")?.remove();cached.prepend(frame);}
      return cached;
    }
    const card=el("article","community-deck-preview"+(featured?" is-featured":""));
    const frame=remember(previewArts,artKey,()=>art(deck.commanders,{eager:featured||!publicOnly}),artLimit);
    card.append(frame);
    const copy=el("div","community-deck-copy");
    const title=action(deck.title,()=>void route.inspect(deck.id),"detail:"+deck.id,"community-deck-title");
    const commander=el("span","community-deck-name",names(deck.commanders));
    if(typeof resolveCard==="function")void Promise.all(deck.commanders.map(async ref=>{try{return name(ref,"")||(await resolveCard(ref.printingId,ref.oracleId))?.name||"Commander unavailable";}catch{return "Commander unavailable";}})).then(labels=>{if(!disposed)commander.textContent=labels.join(" + ");});
    const stats=el("div","community-deck-stats");
    if(publicOnly){
      if(featured&&deck.trendingThisWeek===true)copy.append(el("span","community-trending-label","Trending this week"));
      const identity=mana(deck.colorIdentity),row=el("div","community-deck-commander-row");
      row.append(commander,identity);
      const creator=el("span","community-deck-creator",deck.creator?.username?"@"+deck.creator.username:deck.creator?.name||"");
      copy.append(title,row,creator);
      const style=strategies(deck)[0];
      if(style){const item=el("span","community-stat-style",style);item.title=style;(featured?copy:stats).append(item);}
      if(deck.analysis?.bracket!=null){const item=el("span","community-stat-bracket",(featured?"Bracket floor ":"B")+deck.analysis.bracket);item.title="Verified bracket floor "+deck.analysis.bracket;item.setAttribute("aria-label",item.title);stats.append(item);}
      if(Number.isFinite(deck.analysis?.score)&&deck.analysis.score>0&&deck.analysis.score<=100){const score=el("span","community-stat-score",deck.analysis.score.toFixed(1));score.title=deck.analysis.scoreSource==="saved-analysis"?"EverCraft Score · Saved analysis":"EverCraft Score";score.setAttribute("aria-label","EverCraft Score "+score.textContent);stats.append(score);}
      if(deck.budget){const amount=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(deck.budget.cents/100);const item=el("span","community-stat-price",amount);item.title=usd.format(deck.budget.cents/100)+" · "+deck.budget.asOf;stats.append(item);}
    }else{
      copy.append(title,commander,mana(deck.colorIdentity),el("span","community-deck-name",deck.creator?.name||""));
      for(const label of [...strategies(deck),deck.analysis?.bracket!=null?"Bracket floor "+deck.analysis.bracket:null,deck.budget?usd.format(deck.budget.cents/100):null].filter(Boolean))stats.append(el("span","",label));
    }
    if(stats.childElementCount)copy.append(stats);
    card.append(copy);
    if(configuration&&!publicOnly)card.append(action("Explore builds",()=>void route.openCommander(configuration),"commander:"+configuration,"community-explore-builds"));
    const saved=bookmark(deck);if(saved)card.append(saved);
    previews.set(signature,card);
    if(previews.size>artLimit)previews.delete(previews.keys().next().value);
    return card;
  }
  function feedSort(){
    if(!publicOnly)return feedMode==="trending"?{sort:"top"}:{};
    if(feedMode==="saved"&&currentContext?.()?.state==="member")return {sort:"saved"};
    return feedMode==="trending"?{sort:"weekly"}:feedMode==="for-you"?{sort:"top"}:{};
  }
  function applyFeed(){
    const next={...parentFilters,...feedSort(),...(styleFilter&&!parentFilters.strategy?{strategy:styleFilter}:{})};
    selected=[];visible=publicOnly?6:4;const before=renderCount;return route.apply(next).then(result=>{if(!disposed&&before===renderCount)render(route.snapshot());return result;});
  }
  function selectFeed(id){
    if(!["for-you","trending","new","saved"].includes(id)||disposed)return Promise.resolve(false);
    const snapshot=route.snapshot();
    if(feedMode===id&&snapshot.view==="feed"&&!snapshot.configuration)return Promise.resolve(true);
    feedMode=id;styleFilter=null;return applyFeed();
  }
  function feedTabs(snapshot){
    const rail=el("div","community-feed-tabs");rail.setAttribute("role","group");rail.setAttribute("aria-label","Community Decks feed");
    for(const [id,label] of [["for-you","For You"],["trending","Trending"],["new","New"],["saved","Saved"]]){
      const btn=action(label,()=>void selectFeed(id),"feed:"+id,"");
      btn.setAttribute("aria-pressed",String(feedMode===id));rail.append(btn);
    }return rail;
  }
  function styleRail(snapshot){
    for(const id of snapshot.facets.strategyIds)if(observedStyles.size<250)observedStyles.add(id);
    const tags=[...observedStyles];
    onObservedStyles?.(tags);
    const catalog=Array.isArray(styleChoices)?styleChoices.filter(row=>row&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(row.id)&&typeof row.label==="string").slice(0,200):[];
    if(snapshot.status==="unavailable"||parentFilters.strategy||parentFilters.unsupportedStrategy)return null;
    if(!tags.length&&!styleFilter&&!catalog.length)return null;
    const section=el("section","community-style-section");section.append(el("h2","","Browse by Style"));
    const rail=el("div","community-style-rail");
    const ids=[...new Set([...(styleFilter?[styleFilter]:[]),...(publicOnly?["aristocrats","tokens","artifacts","spellslinger"]:[]),...tags,...catalog.map(row=>row.id)])];
    for(const id of ids.slice(0,publicOnly?250:styleLimit)){
      let label=catalog.find(row=>row.id===id)?.label;try{label=label||strategyLabel?.(id)}catch{}
      if(!label)continue;
      const btn=action("",()=>{if(publicOnly&&onStyleSelection){onStyleSelection(id);return;}styleFilter=styleFilter===id?null:id;void applyFeed();},"style:"+id,"community-style-card");
      btn.setAttribute("aria-label",label);
      const sample=snapshot.publications.find(deck=>deck.analysis?.strategyIds?.includes(id));
      if(sample&&(publicOnly||rail.childElementCount<8)){
        const key=JSON.stringify([id,sample.commanders]);
        btn.append(remember(styleArts,key,()=>art(sample.commanders),24));
      }
      if(publicOnly&&!sample){
        // Every known style gets an image, even before its first publication.
        // New observed styles use the actual published commander's art above.
        const scene={aristocrats:1,tokens:0,artifacts:2,spellslinger:4,sacrifice:1,graveyard:3,spells:4,combat:5,"card-draw":6,ramp:7,interaction:8,protection:9,
          reanimator:3,recursion:3,combo:4,control:8,stax:8,voltron:5,aggro:5,tribal:0,counters:7,landfall:7,lands:7,blink:8,
          equipment:2,vehicles:2,enchantments:9,"life-gain":9,lifegain:9,"group-hug":6,treasure:2,mill:3,burn:4,infect:5}[id]??6;
        const tile=el("span","community-style-atlas");tile.style.setProperty("--tile-x",(36.65+(scene%2)*56.6)+"%");tile.style.setProperty("--tile-y",(3.33+Math.floor(scene/2)*21.67)+"%");btn.append(tile);
      }
      const styleLabel=el("span","community-style-label",label);
      styleLabel.replaceChildren(...String(label).split(/(\s+)/).filter(Boolean).map(part=>/^\s+$/.test(part)?doc.createTextNode(part):el("span","community-style-word",part)));
      btn.append(styleLabel);
      btn.setAttribute("aria-pressed",String(id===styleFilter||publicOnly&&id===parentFilters.strategy));rail.append(btn);
    }
    section.append(rail);
    if(!publicOnly&&ids.length>styleLimit)section.append(action("All Styles",()=>{styleLimit=Math.min(ids.length,styleLimit+24);render(route.snapshot());},"more-styles"));
    return section;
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
  const usd=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
  function budgetPanel(decks){
    if(typeof readQuote!=="function")return null;
    const section=el("section","journey-community-build");
    section.append(el("h3","","Deck market value"));
    const labels=decks.map(deck=>{
      const row=text(decks.length===2?deck.title+": not checked":"Not checked","journey-community-meta");
      row.setAttribute("role","status");section.append(row);return row;
    });
    const difference=decks.length===2?text("","journey-community-meta"):null;
    if(difference)section.append(difference);
    const hint=text("Current USD quotes for all 100 exact printings and finishes. Excludes shipping and fees.","journey-community-meta");
    let requested=false;
    const refresh=action("Check deck value",()=>update(true),"budget-check");
    section.append(refresh,hint);
    function update(request=false){
      if(disposed||!root.contains(section)||!requested&&!request)return;
      const snapshot=route.snapshot();
      const current=snapshot.detail?[snapshot.detail]:snapshot.comparison?.decks;
      if(snapshot.status!=="current"||!current||current.length!==decks.length||!current.every((deck,i)=>deck===decks[i])){
        render(snapshot);return;
      }
      requested=true;
      const values=decks.map(deck=>publicDeckBudget(deck,readQuote,{refresh:request}));
      values.forEach((value,i)=>{
        const amount=value.status==="current"?usd.format(value.cents/100):
          value.status==="pending"?"Checking exact prices…":"Value unavailable — "+value.priced+" of 100 cards priced";
        const label=(decks.length===2?decks[i].title+": ":"")+amount;
        if(labels[i].textContent!==label)labels[i].textContent=label;
      });
      if(difference){
        const label=values.every(v=>v.status==="current")?
          (values[0].cents===values[1].cents?"Same market value":usd.format(Math.abs(values[0].cents-values[1].cents)/100)+" difference in market value"):"";
        if(difference.textContent!==label)difference.textContent=label;
      }
      const waiting=values.some(v=>v.status==="pending");
      refresh.disabled=waiting;refresh.textContent=waiting?"Checking prices…":"Refresh deck value";
    }
    budgetUpdate=()=>update(false);
    return section;
  }
  const onPriceChange=()=>budgetUpdate?.();
  priceEvents?.addEventListener?.("evercraft:commander-public-price-changed",onPriceChange);
  doc.defaultView?.addEventListener?.("offline",onPriceChange);
  function render(snapshot){
    if(disposed)return;
    pagingObserver?.disconnect();pagingObserver=null;
    renderCount++;budgetUpdate=null;
    if(shownConfiguration!==snapshot.configuration){shownConfiguration=snapshot.configuration;visible=publicOnly?6:4;selected=[];}
    if(snapshot.status==="unavailable"){clearPresentation();styleLimit=12;}
    const valid=new Set(snapshot.groups.flatMap(group=>group.publications.map(row=>row.id)));
    selected=selected.filter(id=>valid.has(id));
    // Restore only the same action, never a different button, after an
    // asynchronous page change replaces the small contained shelf.
    const active=root.contains(doc.activeElement)?doc.activeElement.dataset?.communityAction:null;
    const styleScroll=root.querySelector(".community-style-rail")?.scrollLeft||0;
    const body=el("div","journey-community-browser");
    
    const state=el("p","journey-community-state");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    if(snapshot.status==="unavailable"){
      state.textContent=publicOnly?"Public decks couldn’t load.":"Public deck discovery is unavailable. Unpublished decks stay private.";
    }else if(publicOnly&&snapshot.status==="idle"){
      state.textContent="Loading public decks…";
    }else if(snapshot.status==="unsupported-strategy"){
      state.textContent="This strategy filter is not available for community decks yet.";
    }else if(snapshot.status==="waiting-catalog"){
      state.textContent="Waiting for verified commander search results.";
    }else if(snapshot.status==="loading"){
      state.textContent=snapshot.view==="comparison"?"Checking selected deck revisions…":"Loading public decks…";
    }else if(snapshot.searchStatus==="partial"){
      state.textContent="Showing matches from the available verified commander catalog.";
    }
    if(!publicOnly&&snapshot.view==="feed"&&!snapshot.configuration)body.append(feedTabs(snapshot));
    body.append(state);
    if(publicOnly&&snapshot.status==="unavailable")body.append(action("Retry",()=>void applyFeed(),"retry","btn sm ec-action ec-action--secondary"));
    if(snapshot.view!=="feed"){
      body.append(el("h2","","Community Decks"));
      body.append(action("Back to builds",()=>route.returnToFeed(),"return"));
      if(snapshot.detail){
        const deck=snapshot.detail;
        body.append(art(deck.commanders),deckCard(deck,{list:true}));
        const budget=budgetPanel([deck]);if(budget)body.append(budget);
        if(typeof openPublishedDeck==="function")body.append(action("Open deck discussion",()=>openPublishedDeck(deck.id),"discussion:"+deck.id));
      }else if(snapshot.comparison){
        const {decks,mainboard}=snapshot.comparison;
        const pane=el("div","journey-mini-grid");
        for(const deck of decks)pane.append(deckCard(deck,{list:true}));
        body.append(el("h3","","Compare builds"),pane,text(mainboard.shared+" shared mainboard cards · "+mainboard.left+" additional in first · "+mainboard.right+" additional in second"));
        const budget=budgetPanel(decks);if(budget)body.append(budget);
      }
    }else if(snapshot.configuration){
      body.append(el("h2","","Community Decks"));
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
      const rows=snapshot.publications||snapshot.groups.flatMap(group=>group.publications);
      const filtered=feedMode==="saved"?rows.filter(deck=>currentContext?.()?.state==="member"&&deck.viewer?.saved===true):rows;
      const featured=feedMode==="for-you"&&(!publicOnly||!parentFilters.query&&!parentFilters.strategy&&!parentFilters.identity&&!parentFilters.bracket&&!parentFilters.budgetMaxCents)?filtered[0]:null;
      const groupFirst=new Map(snapshot.groups.map(group=>[group.publications[0]?.id,group.configuration]));
      if(featured){
        body.append(el("h2","","Featured Deck"),publicationPreview(featured,true,groupFirst.get(featured.id)));
      }
      if(!publicOnly||filtered.length)body.append(el("h2","","Community Decks"));
      const grid=el("div","community-deck-grid");
      const cards=(featured?filtered.slice(1):filtered).slice(0,visible);
      for(const deck of (publicOnly?cards.slice(0,6):cards))grid.append(publicationPreview(deck,false,groupFirst.get(deck.id)));
      if(cards.length)body.append(grid);
      if(feedMode==="saved"&&snapshot.status==="current"){
        state.textContent=currentContext?.()?.state==="member"?
          (publicOnly?(filtered.length?"":"No saved public decks match these filters."):"Saved Decks in the available results."):"Sign in to save public decks.";
      }else if(!filtered.length&&snapshot.status==="current"&&snapshot.searchStatus!=="partial"){
        state.textContent=snapshot.hasMore?"No matching decks on this page.":
          publicOnly&&!parentFilters.query&&!parentFilters.strategy&&!parentFilters.identity&&!parentFilters.bracket&&!parentFilters.budgetMaxCents?"No public decks have been published yet.":"No published decks match these filters.";
      }
      const total=Math.max(0,filtered.length-(featured?1:0));
      const styles=styleRail(snapshot);if(publicOnly&&styles)body.append(styles);
      if(publicOnly&&cards.length>6){
        const continued=el("div","community-deck-grid");
        for(const deck of cards.slice(6))continued.append(publicationPreview(deck,false,groupFirst.get(deck.id)));
        body.append(continued);
      }
      if(publicOnly&&!(feedMode==="saved"&&currentContext?.()?.state!=="member")&&snapshot.status==="current"&&(total>visible||snapshot.hasMore)&&doc.defaultView?.IntersectionObserver){
        const marker=el("div","community-feed-next");marker.setAttribute("aria-hidden","true");body.append(marker);
        pagingObserver=new doc.defaultView.IntersectionObserver(entries=>{
          if(disposed||!marker.isConnected||!entries.some(entry=>entry.isIntersecting))return;
          pagingObserver?.disconnect();pagingObserver=null;
          if(total>visible){visible+=8;render(route.snapshot());}
          else void route.more();
        },{root:root.closest("main.screen")||null,rootMargin:"80px"});
        pagingObserver.observe(marker);
      }else if(!publicOnly){const more=showMore(snapshot,total);if(more)body.append(more);if(styles)body.append(styles);}
    }
    if(snapshot.limited)body.append(text("Refine the filters to see more public builds."));
    // Remove empty status text from layout, while retaining the region.
    state.hidden=!state.textContent;
    root.replaceChildren(body);updateCompareButtons();
    const styleRailNode=body.querySelector(".community-style-rail");if(styleRailNode&&styleScroll)styleRailNode.scrollLeft=styleScroll;
    if(active)for(const button of root.querySelectorAll("[data-community-action]"))if(button.dataset.communityAction===active&&!button.disabled){button.focus({preventScroll:true});break;}
  }
  route=createCommanderCommunityRoute({client,admission,currentContext,accountEvents,onChange:render});
  render(route.snapshot());
  return Object.freeze({
    update(filters={}){
      const signature=JSON.stringify(filters);
      if(signature!==lastFilter){lastFilter=signature;parentFilters=filters;styleFilter=null;selected=[];visible=publicOnly?6:4;}
      return route.apply({...filters,...feedSort()});
    },
    selectFeed,
    reload(){route.invalidate();return applyFeed();},
    hasVerifiedMatches(){const snapshot=route.snapshot();return snapshot.status==="current"&&(snapshot.publications.length>0||snapshot.hasMore);},
    invalidate(){selected=[];lastFilter=null;clearPresentation();route.invalidate();},
    dispose(){disposed=true;pagingObserver?.disconnect();pagingObserver=null;clearPresentation();budgetUpdate=null;priceEvents?.removeEventListener?.("evercraft:commander-public-price-changed",onPriceChange);doc.defaultView?.removeEventListener?.("offline",onPriceChange);route.dispose();root.replaceChildren();}
  });
}
