// Points people to EverCraft's new address and to the deck move page. Never moves or deletes data itself.
(function(){
  "use strict";
  var OLD = "https://evercrafting.github.io", NEW = ["https://joinevercraft.com", "https://next.joinevercraft.com"];
  var KEY = "evercraft:move:v1:notice-dismissed", dismissed = false;
  var onOld = location.origin === OLD && location.pathname === "/evercraft-prototype/";
  var onNew = NEW.includes(location.origin) && location.pathname === "/";
  if (!onOld && !onNew) return;
  // Honor every existing dismissal receipt, even those written by the old
  // seven-day snooze. This is device/origin UI state, not deck/account state.
  function isDismissed(){
    if (dismissed) return true;
    try {
      var receipt = Number(localStorage.getItem(KEY));
      if (Number.isFinite(receipt) && receipt > 0) dismissed = true;
      return dismissed;
    } catch (e) { return true; }
  }
  if (isDismissed()) return;
  function removeIfDismissed(){
    if (!isDismissed()) return;
    var notice = document.getElementById("ec-move-notice");
    if (notice) notice.remove();
  }
  window.addEventListener("storage", function(event){
    if (event.key === KEY || event.key === null) removeIfDismissed();
  });
  window.addEventListener("pageshow", removeIfDismissed);
  function hasDecks(){
    try {
      var lib = JSON.parse(localStorage.getItem("ec5") || "{}"), decks = (lib && lib.decks) || {};
      return Object.keys(decks).some(function(id){ var d = decks[id]; return d && !["sample","showcase","test"].includes(d.kind); });
    } catch (e) { return true; }
  }
  function show(text, action, href){
    if (isDismissed() || document.getElementById("ec-move-notice")) return;
    var box = document.createElement("aside");
    box.id = "ec-move-notice";
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "EverCraft address");
    box.style.cssText = "position:fixed;left:12px;right:12px;bottom:var(--move-notice-bottom,calc(12px + env(safe-area-inset-bottom)));z-index:2147483000;max-width:28rem;margin:0 auto;padding:14px 14px 12px;border-radius:12px;background:var(--ec-tonal-popover,#27282a);border:1px solid transparent;border-left:3px solid transparent;color:var(--text,#f3efe7);font:15px/1.4 system-ui,-apple-system,'Segoe UI',sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.45)";
    var p = document.createElement("p"); p.style.cssText = "margin:0 0 10px"; p.textContent = text;
    var row = document.createElement("div"); row.style.cssText = "display:flex;gap:var(--ec-control-gap,8px)";
    var go = document.createElement("a"); go.href = href; go.textContent = action;
    go.style.cssText = "flex:1;min-height:var(--ec-control-touch,44px);display:flex;align-items:center;justify-content:center;border-radius:8px;background:var(--ec-tonal-control-active,#38393b);color:var(--text,#f3efe7);font-weight:600;text-decoration:none";
    var later = document.createElement("button"); later.type = "button"; later.textContent = "Not now";
    later.style.cssText = "min-height:var(--ec-control-touch,44px);padding:0 14px;border-radius:8px;border:1px solid transparent;background:var(--ec-tonal-control,#292a2c);color:var(--text,#f3efe7);font:inherit";
    later.onclick = function(){ dismissed = true; try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} box.remove(); };
    row.append(go, later); box.append(p, row); document.body.appendChild(box);
  }
  setTimeout(function(){
    if (isDismissed()) return;
    if (onOld) {
      // Only point people at the new address once it is actually serving EverCraft.
      fetch("https://joinevercraft.com/manifest.webmanifest", { mode: "cors", credentials: "omit", cache: "no-store" })
        .then(function(r){ return r.ok ? r.json() : null; })
        .then(function(m){ if (m && m.name === "EverCraft") show("EverCraft has moved to joinevercraft.com. Bring your decks with you.", "Move my decks", "move/"); })
        .catch(function(){});
    } else if (!hasDecks()) {
      var moved = false; try { moved = (JSON.parse(localStorage.getItem("evercraft:move:v1:imported")) || []).length > 0; } catch (e) {}
      if (!moved) show("Used EverCraft at its old address? Bring your decks here.", "Bring my decks", "move/");
    }
  }, 2500);
})();
