// Deck visibility UI (#1125): Public / Friends only / Private sheet and Library
// multi-select. Presentation only. It never stores or infers visibility itself:
// every state shown comes from the account visibility port, and nothing renders
// unless that port exists, so no control claims a state that nothing enforces.
//
// Port (Codex, #1148):
//   prepareVisibility(deckId) -> {visibility, active, commit(choice)}
//   commit(choice) -> {visibility, version, currentVisibility, currentVersion, publication:{status, reason?}}
//   prepareVisibilityBulk(deckIds) -> {items:[{deckId, visibility, active, version}], commit(choice)}
//   bulk commit(choice) -> {choice, results:[{deckId, ok, currentVisibility?, status?, reason?, error?}]}

export const VISIBILITY_CHOICES = Object.freeze([
  Object.freeze({value:"public", label:"Public", icon:"eye",
    detail:"Anyone can find this deck in Discovery once a complete, legal 100-card version has been analyzed."}),
  Object.freeze({value:"friends", label:"Friends only", icon:"people",
    detail:"Only your accepted friends can view this deck. It never appears in Discovery."}),
  Object.freeze({value:"private", label:"Private", icon:"lock",
    detail:"Only you can view this deck."}),
]);
const VALUES = VISIBILITY_CHOICES.map(choice => choice.value);
const LABELS = Object.fromEntries(VISIBILITY_CHOICES.map(choice => [choice.value, choice.label]));

export function visibilityLabel(value) {
  return LABELS[value] || "Not set";
}

const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

export function deckCount(n) {
  return n + (n === 1 ? " deck" : " decks");
}

// Explains the current state without claiming more than the port reported.
export function currentStateCopy(state) {
  if (!state || !VALUES.includes(state.visibility)) {
    // Existing decks keep their old friend, pod and link sharing until an
    // explicit choice. Only a reported legacySharing of "none" proves Private.
    if (state?.legacySharing === "none" && state?.active !== true) return "Private. Only you can view this deck.";
    const earlier = state?.legacySharing === "shared"
      ? "It is still shared the old way with friends, a pod or a link until you choose."
      : "Any earlier sharing with friends, a pod or a link stays as it was until you choose.";
    return (state?.active ? "This deck has an earlier public version. " : "No visibility is set for this deck yet. ") + earlier;
  }
  if (state.visibility === "public") {
    return state.active
      ? "Public. The analyzed deck is available in Discovery."
      : "Public. It appears in Discovery after a successful analysis of a complete, legal 100-card version.";
  }
  return state.visibility === "friends" ? "Friends only. Only your accepted friends can view this deck." : "Private. Only you can view this deck.";
}

export function choiceListMarkup({selected = null, name = "visibility", icons = {}} = {}) {
  return '<div class="dmore ec-visibility-choices" role="radiogroup" aria-label="Who can view">' +
    VISIBILITY_CHOICES.map(choice => {
      const on = selected === choice.value;
      return '<button type="button" class="printbtn ec-visibility-choice" role="radio" aria-checked="' + on + '" tabindex="' +
        (on || (!VALUES.includes(selected) && choice.value === VALUES[0]) ? "0" : "-1") +
        '" data-visibility-choice="' + choice.value + '" data-visibility-group="' + escapeHTML(name) + '">' +
        (icons[choice.icon] || "") + "<span><b>" + choice.label + "</b><small>" + escapeHTML(choice.detail) + "</small></span>" +
        '<span class="ec-visibility-mark" aria-hidden="true">' + (icons.check || "") + "</span></button>";
    }).join("") + "</div>";
}

export function singleSheetMarkup({deckName, state, icons = {}, closeIcon = ""}) {
  return '<div class="pk-head"><div><h3 id="ec-visibility-title">Visibility</h3><small class="ec-visibility-deck">' + escapeHTML(deckName) + "</small></div>" +
    '<button type="button" class="ec-floating-control ib" data-visibility-close aria-label="Close">' + closeIcon + "</button></div>" +
    '<p class="ec-visibility-state" role="status" data-visibility-state>' + escapeHTML(currentStateCopy(state)) + "</p>" +
    choiceListMarkup({selected: state?.visibility, icons}) +
    '<p class="ec-visibility-note">New decks are public once analyzed. Choose Friends only or Private here to change that.</p>';
}

export function loadingSheetMarkup({closeIcon = ""} = {}) {
  return '<div class="pk-head"><div><h3 id="ec-visibility-title">Visibility</h3></div>' +
    '<button type="button" class="ec-floating-control ib" data-visibility-close aria-label="Close">' + closeIcon + "</button></div>" +
    '<p class="ec-visibility-state" role="status">Checking saved visibility…</p>';
}

export function errorSheetMarkup({closeIcon = "", retry = "single"} = {}) {
  return '<div class="pk-head"><div><h3 id="ec-visibility-title">Visibility</h3></div>' +
    '<button type="button" class="ec-floating-control ib" data-visibility-close aria-label="Close">' + closeIcon + "</button></div>" +
    '<p class="ec-visibility-state" role="status">Visibility could not be checked. Nothing was changed.</p>' +
    '<div class="acts"><button type="button" class="btn ec-action ec-action--secondary" data-visibility-retry="' + retry + '">Try again</button></div>';
}

// Result copy after one deck changes. Uses only the confirmed current state.
export function singleResultCopy(choice, result) {
  const current = result?.currentVisibility;
  if (!VALUES.includes(current)) return {ok: false, text: "Visibility could not be confirmed. Check it again before relying on this change."};
  if (Number.isFinite(result.currentVersion) && Number.isFinite(result.version) && result.currentVersion !== result.version) {
    return {ok: current === choice, text: "Visibility changed elsewhere. It is now " + LABELS[current] + "."};
  }
  if (current !== choice) return {ok: false, text: "Visibility was not changed. It is still " + LABELS[current] + "."};
  let text = "Visibility set to " + LABELS[current] + ".";
  if (current === "public") {
    const publication = result.publication || {};
    text += ["published", "already-published"].includes(publication.status)
      ? " The analyzed deck is available in Discovery."
      : publication.status === "retry-required"
        ? " Discovery could not be confirmed yet. It will retry."
        : publication.reason === "profile-not-public"
          ? " It appears in Discovery once your profile is public."
          : " It appears in Discovery after a successful analysis of a complete, legal 100-card version.";
  } else {
    text += " It is removed from Discovery.";
  }
  return {ok: true, text};
}

// Bulk confirmation shown before applying. Says exactly how many decks and what becomes public.
export function bulkConfirmCopy(choice, items) {
  const total = items.length;
  const already = items.filter(item => item.visibility === choice).length;
  const changing = total - already;
  const head = "Set " + deckCount(total) + " to " + LABELS[choice] + ".";
  let effect;
  if (choice === "public") {
    const becomePublic = items.filter(item => item.visibility !== "public").length;
    effect = becomePublic
      ? deckCount(becomePublic) + " will become public. Each appears in Discovery after a successful analysis of its complete, legal 100-card version."
      : "All of them are already Public.";
  } else if (choice === "friends") {
    const withdrawn = items.filter(item => item.active || item.visibility === "public").length;
    effect = "Only your accepted friends will be able to view " + (total === 1 ? "it" : "them") + "." +
      (withdrawn ? " " + deckCount(withdrawn) + " will be removed from Discovery." : "");
  } else {
    const withdrawn = items.filter(item => item.active || item.visibility === "public" || item.visibility === "friends").length;
    effect = "Only you will be able to view " + (total === 1 ? "it" : "them") + "." +
      (withdrawn ? " " + deckCount(withdrawn) + " will be removed from Discovery or friends." : "");
  }
  const unchanged = already && changing ? " " + deckCount(already) + " already " + (already === 1 ? "has" : "have") + " this setting." : "";
  return head + " " + effect + unchanged;
}

// Truthful partial-failure summary. A deck counts as changed only when the port
// reports ok and the confirmed current visibility equals the requested choice.
export function bulkResultSummary(choice, deckIds, result) {
  const rows = Array.isArray(result?.results) ? result.results : [];
  const byId = new Map(rows.map(row => [row?.deckId, row]));
  const changed = [], failed = [];
  for (const deckId of deckIds) {
    const row = byId.get(deckId);
    if (row && row.ok === true && row.currentVisibility === choice) changed.push(deckId);
    else failed.push({deckId, currentVisibility: VALUES.includes(row?.currentVisibility) ? row.currentVisibility : null,
      reason: row?.reason || row?.error || (row ? "not-confirmed" : "no-result")});
  }
  let text;
  if (!failed.length) text = deckCount(changed.length) + " set to " + LABELS[choice] + ".";
  else if (!changed.length) text = "No decks were changed. " + deckCount(failed.length) + " could not be set to " + LABELS[choice] + ".";
  else text = deckCount(changed.length) + " set to " + LABELS[choice] + ". " + deckCount(failed.length) + " could not be changed.";
  return {changed, failed, complete: !failed.length, text};
}

export function bulkSheetMarkup({items, icons = {}, closeIcon = ""}) {
  const counts = {public: 0, friends: 0, private: 0, unknown: 0};
  for (const item of items) counts[VALUES.includes(item.visibility) ? item.visibility : "unknown"]++;
  const parts = VALUES.filter(value => counts[value]).map(value => counts[value] + " " + LABELS[value]);
  if (counts.unknown) parts.push(counts.unknown + " not set");
  return '<div class="pk-head"><div><h3 id="ec-visibility-title">Visibility</h3><small class="ec-visibility-deck">' + deckCount(items.length) + " selected</small></div>" +
    '<button type="button" class="ec-floating-control ib" data-visibility-close aria-label="Close">' + closeIcon + "</button></div>" +
    '<p class="ec-visibility-state">Currently: ' + escapeHTML(parts.join(", ")) + "</p>" +
    choiceListMarkup({selected: null, name: "bulk", icons}) +
    '<div class="ec-visibility-confirm" data-visibility-confirm hidden><p role="status" data-visibility-confirm-copy></p>' +
    '<div class="acts"><button type="button" class="btn ec-action ec-action--secondary" data-visibility-back>Back</button>' +
    '<button type="button" class="btn ec-action ec-action--primary" data-visibility-apply>Apply</button></div></div>';
}

export function selectionBarMarkup() {
  return '<div class="ec-library-selection-bar" data-library-selection-bar role="toolbar" aria-label="Deck selection">' +
    '<span class="ec-library-selection-count" role="status" aria-live="polite" data-library-selection-count>0 selected</span>' +
    '<button type="button" class="btn sm" data-library-select-all>Select all decks</button>' +
    '<button type="button" class="btn sm" data-library-select-clear>Clear</button>' +
    '<button type="button" class="btn sm ec-action ec-action--primary" data-library-selection-visibility disabled>Visibility</button>' +
    '<button type="button" class="btn sm" data-library-select-done>Done</button></div>';
}

// Controller. `host` supplies the app's own sheet, icons and Library access:
//   openSheet(html, opener) -> sheet element; closeSheet(); icons; closeIcon
//   libraryDecks() -> [{id, name}] decks matching the current Library search, in order
//   deckName(id) -> string
export function createDeckVisibilityUI({port, host}) {
  const ownerCurrent = host.accountCurrent?.() || (() => true);
  let disposed = false, started = false;
  const current = () => !disposed && ownerCurrent();
  const canSingle = typeof port?.prepareVisibility === "function";
  // Bulk works through Codex's per-deck port (#1148 d1d2cb10 loops prepareVisibility
  // per selected deck). An optional prepareVisibilityBulk is used when present.
  const canBulk = (typeof port?.prepareVisibilityBulk === "function" || canSingle);
  async function prepareBulk(ids) {
    if (typeof port.prepareVisibilityBulk === "function") return port.prepareVisibilityBulk(ids);
    const items = [], handles = new Map();
    for (const deckId of ids) {
      if(!current())throw Error("account changed");
      try {
        const selection = await port.prepareVisibility(deckId);
        handles.set(deckId, selection);
        items.push({deckId, visibility: selection.visibility, active: selection.active === true, version: selection.version});
      } catch {
        items.push({deckId, visibility: "unknown", active: false, unavailable: true});
      }
    }
    let firstChoice=null, previous=new Map(), running=false;
    return {items, async commit(choice, retry=false) {
      if(running||(firstChoice!==null&&(!retry||choice!==firstChoice)))throw Error("bulk unavailable");
      firstChoice=choice;running=true;
      const owner=()=>current();
      try {
        for(const deckId of ids){
          if(retry&&previous.get(deckId)?.error!=="unconfirmed")continue;
          if(owner&&!owner()){previous.set(deckId,{deckId,ok:false,error:"account-changed"});continue;}
          const selection=handles.get(deckId);
          if(!selection){previous.set(deckId,{deckId,ok:false,error:"unavailable"});continue;}
          try {
            const r=await selection.commit(choice);
            const later=Number.isFinite(r?.currentVersion)&&Number.isFinite(r?.version)&&r.currentVersion!==r.version;
            previous.set(deckId,{deckId,ok:r?.currentVisibility===choice&&!later,currentVisibility:r?.currentVisibility,
              status:r?.publication?.status,reason:later?"changed-elsewhere":r?.publication?.reason});
          } catch(error) {
            previous.set(deckId,{deckId,ok:false,error:error?.status===409||error?.status===400?"changed-elsewhere":"unconfirmed"});
          }
        }
        const results=ids.map(id=>previous.get(id));
        return {choice,results,retryable:results.some(r=>r.error==="unconfirmed")&&(!owner||owner())};
      } finally {running=false;}
    }};
  }
  const icons = host.icons || {};
  const closeIcon = host.closeIcon || "";
  let selection = null; // null = not selecting; otherwise Set of deck ids
  let observer = null, ownedSheet = null, ownedToggle = null, ownedBar = null;
  const hits = new Map(), tiles = new Set(), libraries = new Set();
  const visibleSheet = () => document.querySelector(".sheet.ec-visibility-sheet:not([data-dismissing])");
  const sheetRoot = () => current() && ownedSheet === visibleSheet() ? ownedSheet : null;
  function show(html, opener) {
    if(!current())return null;
    const sheet = host.openSheet(html, opener);
    if(!sheet)return null;
    ownedSheet=sheet;
    sheet?.classList.add("ec-visibility-sheet");
    sheet?.setAttribute("aria-labelledby", "ec-visibility-title");
    return sheet;
  }
  function setChoicesEnabled(sheet, enabled) {
    for (const button of sheet.querySelectorAll("[data-visibility-choice]")) button.disabled = !enabled;
  }
  function markChoice(sheet, value) {
    for (const button of sheet.querySelectorAll("[data-visibility-choice]")) {
      const on = button.dataset.visibilityChoice === value;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on ? 0 : -1;
    }
  }

  async function openSingle(deckId, opener) {
    if (!canSingle || !current()) return false;
    let sheet = show(loadingSheetMarkup({closeIcon}), opener);
    if(!sheet)return false;
    let prepared;
    try {
      prepared = await port.prepareVisibility(deckId);
    } catch {
      if (sheetRoot() === sheet) show(errorSheetMarkup({closeIcon, retry: "single:" + deckId}), opener);
      return false;
    }
    if (sheetRoot() !== sheet) return false; // closed while checking
    sheet = show(singleSheetMarkup({deckName: host.deckName(deckId), state: prepared, icons, closeIcon}), opener);
    if(!sheet)return false;
    sheet.ecVisibility = {kind: "single", deckId, prepared, opener, busy: false};
    return true;
  }

  async function chooseSingle(sheet, choice) {
    const state = sheet.ecVisibility;
    if (!current() || sheetRoot()!==sheet || !state || state.busy || !VALUES.includes(choice)) return;
    if (state.prepared.visibility === choice) { markChoice(sheet, choice); return; }
    state.busy = true;
    setChoicesEnabled(sheet, false);
    const status = sheet.querySelector("[data-visibility-state]");
    if (status) status.textContent = "Updating visibility…";
    try {
      const result = await state.prepared.commit(choice);
      if (sheetRoot() !== sheet) return;
      const outcome = singleResultCopy(choice, result);
      state.prepared = {...state.prepared, visibility: VALUES.includes(result?.currentVisibility) ? result.currentVisibility : state.prepared.visibility,
        active: result?.currentVisibility === "public" ? ["published", "already-published"].includes(result?.publication?.status) : false};
      markChoice(sheet, state.prepared.visibility);
      if (status) status.textContent = outcome.text;
    } catch (error) {
      if (sheetRoot() !== sheet) return;
      if (error?.status === 409) {
        try {
          const latest = await port.prepareVisibility(state.deckId);
          if (sheetRoot() !== sheet) return;
          state.prepared = latest;
          if (VALUES.includes(latest?.visibility)) markChoice(sheet, latest.visibility);
          if (status) status.textContent = VALUES.includes(latest?.visibility)
            ? "This deck's visibility was changed elsewhere. It now shows the latest setting."
            : "This deck's visibility was changed elsewhere. The latest setting could not be loaded.";
        } catch {
          if (sheetRoot() !== sheet) return;
          if (status) status.textContent = "This deck's visibility was changed elsewhere. The latest setting could not be loaded.";
        }
      } else if (status) status.textContent = "Visibility could not be confirmed. Try the same choice again, or close and check the latest setting.";
    } finally {
      state.busy = false;
      if (sheetRoot() === sheet) setChoicesEnabled(sheet, true);
    }
  }

  // ---- Library multi-select ----
  const library = () => document.querySelector("main.decks-screen");
  const attributes = ["href","role","aria-checked","aria-label","tabindex"];
  function restoreHit(hit) {
    const snapshot=hits.get(hit);
    if(!snapshot)return;
    for(const [name,value] of snapshot) {
      if(value===null)hit.removeAttribute(name);else hit.setAttribute(name,value);
    }
    hits.delete(hit);
  }
  function restoreTile(tile) {
    tile.classList.remove("ec-library-selected");
    tile.removeAttribute("data-library-selectable");
    const hit=tile.querySelector(".dt-hit");
    if(hit)restoreHit(hit);
    tiles.delete(tile);
  }
  function clearDecoration(){
    for(const tile of tiles)restoreTile(tile);
    for(const hit of hits.keys())restoreHit(hit);
    for(const main of libraries)main.classList.remove("ec-library-selecting");
    libraries.clear();
    ownedToggle?.remove();ownedToggle=null;
    ownedBar?.remove();ownedBar=null;
  }
  function syncLibrary() {
    if(!current())return;
    const main = library();
    if (!main) { selection = null; clearDecoration(); return; }
    for(const tile of tiles)if(!main.contains(tile))restoreTile(tile);
    for(const hit of hits.keys())if(!main.contains(hit))restoreHit(hit);
    for(const prior of libraries)if(prior!==main){prior.classList.remove("ec-library-selecting");libraries.delete(prior);}
    libraries.add(main);
    if(ownedToggle&&!main.contains(ownedToggle)){ownedToggle.remove();ownedToggle=null;}
    if(ownedBar&&!main.contains(ownedBar)){ownedBar.remove();ownedBar=null;}
    const row = main.querySelector(".library-view-row");
    if (canBulk && row && !row.querySelector("[data-library-select]")) {
      row.insertAdjacentHTML("beforeend", '<button type="button" class="btn sm ec-library-select" data-library-select aria-pressed="false">Select</button>');
    }
    const toggle = row?.querySelector("[data-library-select]");
    if(toggle)ownedToggle=toggle;
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(!!selection));
      toggle.textContent = selection ? "Cancel" : "Select";
    }
    main.classList.toggle("ec-library-selecting", !!selection);
    let bar = main.querySelector("[data-library-selection-bar]");
    if (selection && !bar) {
      main.querySelector("#dlist")?.insertAdjacentHTML("beforebegin", selectionBarMarkup());
      bar = main.querySelector("[data-library-selection-bar]");
    }
    if(bar)ownedBar=bar;
    if (!selection && bar) {bar.remove();ownedBar=null;}
    const known = new Set(host.libraryDecks().map(deck => deck.id));
    if (selection) for (const id of [...selection]) if (!known.has(id)) selection.delete(id);
    for (const tile of main.querySelectorAll("#dlist .library-cover")) {
      const id = tile.id.replace(/^dt-/, "");
      const hit = tile.querySelector(".dt-hit");
      if (selection) {
        const on = selection.has(id);
        tile.classList.toggle("ec-library-selected", on);
        tile.setAttribute("data-library-selectable", "");
        tiles.add(tile);
        if (hit) {
          if(!hits.has(hit))hits.set(hit,attributes.map(name=>[name,hit.getAttribute(name)]));
          hit.setAttribute("role", "checkbox");
          hit.setAttribute("aria-checked", String(on));
          hit.setAttribute("aria-label", (on ? "Deselect " : "Select ") + host.deckName(id));
          if (hit.tagName === "A") { hit.removeAttribute("href"); hit.setAttribute("tabindex", "0"); }
        }
      } else if (tile.hasAttribute("data-library-selectable")) {
        restoreTile(tile);
      }
    }
    if (selection && bar) {
      const n = selection.size;
      bar.querySelector("[data-library-selection-count]").textContent = n + " selected";
      bar.querySelector("[data-library-selection-visibility]").disabled = n === 0;
      const all = host.libraryDecks();
      // Select all covers only the decks the current Library search shows.
      const searching = host.librarySearching?.() === true;
      const selectAll = bar.querySelector("[data-library-select-all]");
      selectAll.textContent = searching ? "Select all results" : "Select all decks";
      selectAll.disabled = all.length > 0 && all.every(deck => selection.has(deck.id));
      bar.querySelector("[data-library-selection-count]").textContent = n + " selected" +
        (searching ? " · " + all.length + (all.length === 1 ? " result" : " results") : "");
      bar.querySelector("[data-library-select-clear]").disabled = n === 0;
    }
    host.syncControls?.();
  }
  function setSelecting(on) {
    selection = on ? new Set() : null;
    syncLibrary();
  }
  function toggleDeck(id) {
    if (!selection) return;
    if (!host.libraryDecks().some(deck => deck.id === id)) return;
    if (selection.has(id)) selection.delete(id); else selection.add(id);
    syncLibrary();
  }

  async function openBulk(opener) {
    if (!current() || !canBulk || !selection?.size) return false;
    const ids = host.libraryDecks().map(deck => deck.id).filter(id => selection.has(id));
    let sheet = show(loadingSheetMarkup({closeIcon}), opener);
    if(!sheet)return false;
    let prepared;
    try {
      prepared = await prepareBulk(ids);
      if (!Array.isArray(prepared?.items) || typeof prepared.commit !== "function") throw Error("bulk unavailable");
    } catch {
      if (sheetRoot() === sheet) show(errorSheetMarkup({closeIcon, retry: "bulk"}), opener);
      return false;
    }
    if (sheetRoot() !== sheet) return false;
    const items = ids.map(id => prepared.items.find(item => item.deckId === id) || {deckId: id, visibility: "unknown", active: false});
    sheet = show(bulkSheetMarkup({items, icons, closeIcon}), opener);
    if(!sheet)return false;
    sheet.ecVisibility = {kind: "bulk", ids, items, prepared, choice: null, busy: false, opener};
    return true;
  }

  function previewBulk(sheet, choice) {
    const state = sheet.ecVisibility;
    if (!state || state.busy || !VALUES.includes(choice)) return;
    state.choice = choice;
    markChoice(sheet, choice);
    const confirm = sheet.querySelector("[data-visibility-confirm]");
    confirm.hidden = false;
    confirm.querySelector("[data-visibility-confirm-copy]").textContent = bulkConfirmCopy(choice, state.items);
    confirm.querySelector("[data-visibility-apply]").focus({preventScroll: true});
  }

  async function applyBulk(sheet) {
    const state = sheet.ecVisibility;
    if (!current() || sheetRoot()!==sheet || !state || state.busy || !state.choice) return;
    state.busy = true;
    const choice = state.choice;
    const apply = sheet.querySelector("[data-visibility-apply]");
    apply.disabled = true;
    setChoicesEnabled(sheet, false);
    sheet.querySelector("[data-visibility-confirm-copy]").textContent = "Updating " + deckCount(state.ids.length) + "…";
    let result = null;
    try { result = await state.prepared.commit(choice); } catch { result = null; }
    if (sheetRoot() !== sheet) return;
    result = await refreshFailedDecks(state.ids, choice, result);
    if (sheetRoot() !== sheet) return;
    showBulkResult(state, result);
  }

  async function refreshFailedDecks(ids, choice, result) {
    if (typeof port.prepareVisibility !== "function") return result;
    const summary = bulkResultSummary(choice, ids, result);
    if (!summary.failed.length) return result;
    const rows = Array.isArray(result?.results) ? result.results.map(row => ({...row})) : [];
    const byId = new Map(rows.map(row => [row?.deckId, row]));
    for (const item of summary.failed) {
      if(!current())return result;
      try {
        const latest = await port.prepareVisibility(item.deckId);
        const current = VALUES.includes(latest?.visibility) ? latest.visibility : null;
        const row = byId.get(item.deckId);
        if (row) {
          row.ok = false;
          if (current) row.currentVisibility = current;
        } else {
          const added = {deckId: item.deckId, ok: false, currentVisibility: current};
          rows.push(added);
          byId.set(item.deckId, added);
        }
      } catch {
        const row = byId.get(item.deckId);
        if (row) row.ok = false;
      }
    }
    return {...(result || {}), choice, results: rows};
  }

  function showBulkResult(state, result) {
    const choice=state.choice;
    const summary = bulkResultSummary(choice, state.ids, result);
    const failures = summary.failed.map(item => "<li>" + escapeHTML(host.deckName(item.deckId)) +
      (item.currentVisibility ? " — still " + LABELS[item.currentVisibility] : " — not confirmed") + "</li>").join("");
    const retryHint = summary.failed.length ? " The decks that did not change stay selected so you can try again." : "";
    const next=show('<div class="pk-head"><div><h3 id="ec-visibility-title">Visibility</h3></div>' +
      '<button type="button" class="ec-floating-control ib" data-visibility-close aria-label="Close">' + closeIcon + "</button></div>" +
      '<p class="ec-visibility-state" role="status" data-visibility-bulk-result>' + escapeHTML(summary.text) + "</p>" +
      (retryHint ? '<p class="ec-visibility-note" data-visibility-retry-hint>' + escapeHTML(retryHint.trim()) + "</p>" : "") +
      (failures ? '<ul class="ec-visibility-failures" aria-label="Decks not changed">' + failures + "</ul>" : "") +
      '<div class="acts">'+(result?.retryable?'<button type="button" class="btn ec-action ec-action--secondary" data-visibility-retry="unconfirmed">Retry unconfirmed</button>':"")+
      '<button type="button" class="btn ec-action ec-action--primary" data-visibility-close>Done</button></div>', state.opener);
    if(!next)return;
    if(result?.retryable)next.ecVisibility={...state,kind:"bulk-result",busy:false};
    if (summary.complete) setSelecting(false);
    else { selection = new Set(summary.failed.map(item => item.deckId)); syncLibrary(); }
  }

  async function retryBulk(sheet) {
    const state=sheet.ecVisibility;
    if(!current()||sheetRoot()!==sheet||!state||state.kind!=="bulk-result"||state.busy)return;
    state.busy=true;
    sheet.querySelector("[data-visibility-retry]").disabled=true;
    sheet.querySelector("[data-visibility-bulk-result]").textContent="Retrying unconfirmed decks…";
    let result=null;
    try{result=await state.prepared.commit(state.choice,true);}catch{result=null;}
    if(sheetRoot()!==sheet)return;
    showBulkResult(state,result);
  }

  function onClick(event) {
    if(!current())return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const sheet = target.closest(".sheet.ec-visibility-sheet");
    if (sheet) {
      if(sheetRoot()!==sheet)return;
      if (target.closest("[data-visibility-close]")) { event.preventDefault(); host.closeSheet(); return; }
      const retry = target.closest("[data-visibility-retry]");
      if (retry) {
        event.preventDefault();
        const value = retry.dataset.visibilityRetry;
        if(retry.disabled)return;
        if(value==="unconfirmed"){void retryBulk(sheet);return;}
        if (value === "bulk") void openBulk(null); else void openSingle(value.slice("single:".length), null);
        return;
      }
      const choice = target.closest("[data-visibility-choice]");
      if (choice && !choice.disabled) {
        event.preventDefault();
        if (sheet.ecVisibility?.kind === "bulk") previewBulk(sheet, choice.dataset.visibilityChoice);
        else void chooseSingle(sheet, choice.dataset.visibilityChoice);
        return;
      }
      if (target.closest("[data-visibility-back]")) {
        event.preventDefault();
        const state = sheet.ecVisibility;
        if (state?.busy) return;
        state.choice = null;
        sheet.querySelector("[data-visibility-confirm]").hidden = true;
        for (const button of sheet.querySelectorAll("[data-visibility-choice]")) { button.setAttribute("aria-checked", "false"); }
        sheet.querySelector("[data-visibility-choice]")?.focus({preventScroll: true});
        return;
      }
      if (target.closest("[data-visibility-apply]")) { event.preventDefault(); void applyBulk(sheet); return; }
      return;
    }
    const main = target.closest("main.decks-screen");
    if (!main) return;
    if (target.closest("[data-library-select]")) { event.preventDefault(); setSelecting(!selection); return; }
    if (!selection) return;
    if (target.closest("[data-library-select-done]")) { setSelecting(false); main.querySelector("[data-library-select]")?.focus({preventScroll: true}); return; }
    if (target.closest("[data-library-select-all]")) { for (const deck of host.libraryDecks()) selection.add(deck.id); syncLibrary(); return; }
    if (target.closest("[data-library-select-clear]")) { selection.clear(); syncLibrary(); return; }
    if (target.closest("[data-library-selection-visibility]")) { void openBulk(target.closest("button")); return; }
    const tile = target.closest("#dlist .library-cover");
    if (tile && !target.closest(".dt-more")) {
      event.preventDefault();
      event.stopPropagation();
      toggleDeck(tile.id.replace(/^dt-/, ""));
    }
  }
  function onKeydown(event) {
    if(!current())return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const choice = target.closest(".ec-visibility-sheet [data-visibility-choice]");
    if (choice && ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(event.key)) {
      const all = [...choice.closest("[role=radiogroup]").querySelectorAll("[data-visibility-choice]")].filter(button => !button.disabled);
      const index = all.indexOf(choice);
      const next = all[(index + (event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
      event.preventDefault();
      next?.focus();
      return;
    }
    if (selection && (event.key === " " || event.key === "Enter")) {
      const hit = target.closest("#dlist .library-cover .dt-hit");
      if (hit) { event.preventDefault(); toggleDeck(hit.closest(".library-cover").id.replace(/^dt-/, "")); }
    }
    if (selection && event.key === "Escape" && !document.querySelector(".sheet")) setSelecting(false);
  }

  function start() {
    if (!current() || !canSingle && !canBulk) return false;
    if(started)return true;
    started=true;
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeydown, true);
    let queued = false;
    observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        if(!current())return;
        observer.disconnect();
        try { syncLibrary(); }
        finally { if(current())observer.observe(document.getElementById("app") || document.body, {childList: true, subtree: true}); }
      });
    });
    observer.observe(document.getElementById("app") || document.body, {childList: true, subtree: true});
    syncLibrary();
    return true;
  }
  function dispose() {
    if(disposed)return;
    disposed=true;
    selection=null;
    observer?.disconnect();observer=null;
    document.removeEventListener("click",onClick,true);
    document.removeEventListener("keydown",onKeydown,true);
    clearDecoration();
    if(ownedSheet&&ownedSheet===visibleSheet())host.closeSheet();
    ownedSheet=null;
  }
  return {start, dispose, openSingle, openBulk, syncLibrary, isSelecting: () => current() && !!selection, selectedIds: () => current() ? [...(selection || [])] : [], canSingle, canBulk};
}
