// EverCraft address move: hands this browser's EverCraft data from the old address
// (evercrafting.github.io/evercraft-prototype) to joinevercraft.com.
// - Never deletes or changes data on the old address.
// - Never copies sign-in sessions, pending sign-ins or device keys (people sign in once on the new address).
// - Imports are checksummed, confirmed by a tap, never overwrite existing decks, and repeat imports are no-ops.
(function(){
  "use strict";
  var OLD_ORIGIN = "https://evercrafting.github.io", OLD_PATH = "/evercraft-prototype/move/";
  var TARGETS = ["https://joinevercraft.com", "https://next.joinevercraft.com"];
  var FORMAT = "evercraft-origin-move", VERSION = 1, PREFIX = "EVERCRAFT-MOVE-1:";
  var IMPORTED = "evercraft:move:v1:imported", PREVIOUS = "evercraft:move:v1:previous-ec5";
  var MAX_URL = 1500000;
  var $ = function(id){ return document.getElementById(id); };
  var status = function(text){ $("status").textContent = text || ""; };

  function movable(key){
    if (typeof key !== "string" || !/^(ec5|evercraft)/.test(key)) return false;
    if (/^evercraft:move:/.test(key)) return false;
    return !/(session|pending|renewal|device|account-settings-return|auth|release-check|signin)/i.test(key);
  }
  function hex(buf){ return Array.prototype.map.call(new Uint8Array(buf), function(b){ return b.toString(16).padStart(2,"0"); }).join(""); }
  function sha256(text){ return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(hex); }
  function parseLibrary(raw){
    try { var v = JSON.parse(raw); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch (e) { return null; }
  }
  function userDecks(lib){
    var decks = lib && lib.decks && typeof lib.decks === "object" ? lib.decks : {};
    return Object.keys(decks).filter(function(id){ var d = decks[id]; return d && !["sample","showcase","test"].includes(d.kind); });
  }
  function describe(keys){
    var lib = keys.ec5 ? parseLibrary(keys.ec5) : null;
    var decks = lib ? userDecks(lib).length : 0;
    var other = Object.keys(keys).filter(function(k){ return k !== "ec5"; }).length;
    return { decks: decks, other: other, text: decks + (decks === 1 ? " saved deck" : " saved decks") + " and " + other + (other === 1 ? " setting" : " settings") };
  }

  // ---------- old address: export ----------
  function collect(){
    var keys = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (movable(k)) keys[k] = localStorage.getItem(k);
    }
    return keys;
  }
  async function buildPackage(){
    var keys = collect();
    var body = JSON.stringify({ format: FORMAT, version: VERSION, from: location.origin, createdAt: new Date().toISOString(), keys: keys });
    var envelope = JSON.stringify({ body: body, sha256: await sha256(body) });
    return { keys: keys, envelope: envelope, code: LZString.compressToEncodedURIComponent(envelope) };
  }
  function target(){
    var asked = new URLSearchParams(location.search).get("to");
    return TARGETS.includes(asked) ? asked : TARGETS[0];
  }
  async function startExport(){
    $("export").hidden = false;
    var pkg = await buildPackage();
    var info = describe(pkg.keys);
    $("lead").textContent = "EverCraft now lives at joinevercraft.com. Bring what this browser has saved:";
    $("summary").hidden = false;
    $("summary").textContent = "Found " + info.text + " on this device.";
    var standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    $("ios").hidden = !(ios && standalone);
    var url = target() + "/move/#d=" + pkg.code;
    if (url.length > MAX_URL) { $("go").disabled = true; status("Your library is large, so use the transfer code or backup file."); }
    $("go").onclick = function(){ location.assign(url); };
    $("copy").onclick = async function(){
      try { await navigator.clipboard.writeText(PREFIX + pkg.code); status("Transfer code copied. Paste it in EverCraft at joinevercraft.com."); }
      catch (e) { status("Copying was blocked. Use Download a backup file instead."); }
    };
    $("download").onclick = function(){
      var blob = new Blob([pkg.envelope], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "evercraft-move-" + new Date().toISOString().slice(0,10) + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 60000);
      status("Backup file saved. Choose it in EverCraft at joinevercraft.com.");
    };
  }

  // ---------- new address: import ----------
  async function open(envelopeText){
    var env = JSON.parse(envelopeText);
    if (!env || typeof env.body !== "string" || typeof env.sha256 !== "string") throw Error("format");
    if (await sha256(env.body) !== env.sha256) throw Error("checksum");
    var data = JSON.parse(env.body);
    if (data.format !== FORMAT || data.version !== VERSION || data.from !== OLD_ORIGIN || !data.keys || typeof data.keys !== "object") throw Error("format");
    var keys = {};
    Object.keys(data.keys).sort().forEach(function(k){ if (movable(k) && typeof data.keys[k] === "string") keys[k] = data.keys[k]; });
    // Identify the content, not the moment it was exported, so moving the same data twice changes nothing.
    return { keys: keys, hash: await sha256(JSON.stringify(keys)) };
  }
  function decode(code){
    code = String(code || "").trim();
    if (code.indexOf(PREFIX) === 0) code = code.slice(PREFIX.length);
    var text = LZString.decompressFromEncodedURIComponent(code);
    if (!text) throw Error("format");
    return text;
  }
  function imported(){ try { return JSON.parse(localStorage.getItem(IMPORTED)) || []; } catch (e) { return []; } }

  function mergeLibrary(localRaw, incomingRaw, hash){
    if (localRaw === null) return { raw: incomingRaw, added: userDecks(parseLibrary(incomingRaw)).length, replacedPristine: false };
    var local = parseLibrary(localRaw), incoming = parseLibrary(incomingRaw);
    if (!local || !incoming) throw Error("library");
    if (!userDecks(local).length) return { raw: incomingRaw, added: userDecks(incoming).length, replacedPristine: true };
    local.decks = local.decks || {}; local.pins = Array.isArray(local.pins) ? local.pins : [];
    var added = 0;
    userDecks(incoming).forEach(function(id){
      var deck = incoming.decks[id];
      if (!Object.prototype.hasOwnProperty.call(local.decks, id)) { local.decks[id] = deck; added++; return; }
      if (JSON.stringify(local.decks[id]) === JSON.stringify(deck)) return;
      var copyId = id + "-moved-" + hash.slice(0, 8);
      if (Object.prototype.hasOwnProperty.call(local.decks, copyId)) return;
      var copy = JSON.parse(JSON.stringify(deck));
      if (typeof copy.name === "string") copy.name = copy.name + " (from old address)";
      if ("id" in copy) copy.id = copyId;
      local.decks[copyId] = copy; added++;
    });
    (Array.isArray(incoming.pins) ? incoming.pins : []).forEach(function(id){
      if (local.decks[id] && !local.pins.includes(id)) local.pins.push(id);
    });
    if (incoming.cardDB && typeof incoming.cardDB === "object") {
      local.cardDB = local.cardDB && typeof local.cardDB === "object" ? local.cardDB : {};
      Object.keys(incoming.cardDB).forEach(function(k){ if (!(k in local.cardDB)) local.cardDB[k] = incoming.cardDB[k]; });
    }
    return { raw: JSON.stringify(local), added: added, replacedPristine: false };
  }

  function apply(pkg){
    if (imported().includes(pkg.hash)) return { already: true };
    var plan = [], skipped = 0, libraryResult = null;
    Object.keys(pkg.keys).forEach(function(k){
      if (k === "ec5") return;
      if (localStorage.getItem(k) === null) plan.push([k, pkg.keys[k]]); else skipped++;
    });
    if (typeof pkg.keys.ec5 === "string") {
      var localRaw = localStorage.getItem("ec5");
      libraryResult = mergeLibrary(localRaw, pkg.keys.ec5, pkg.hash);
      if (libraryResult.replacedPristine && localRaw !== null) plan.unshift([PREVIOUS, localRaw]);
      if (libraryResult.raw !== localRaw) plan.unshift(["ec5", libraryResult.raw]);
    }
    var written = [];
    try {
      plan.forEach(function(entry){
        var before = localStorage.getItem(entry[0]);
        localStorage.setItem(entry[0], entry[1]);
        written.push([entry[0], before]);
        if (localStorage.getItem(entry[0]) !== entry[1]) throw Error("verify");
      });
      localStorage.setItem(IMPORTED, JSON.stringify(imported().concat([pkg.hash]).slice(-20)));
    } catch (error) {
      // Put this device back exactly as it was before the attempt.
      written.reverse().forEach(function(w){ try { if (w[1] === null) localStorage.removeItem(w[0]); else localStorage.setItem(w[0], w[1]); } catch (e) {} });
      throw error;
    }
    return { already: false, decks: libraryResult ? libraryResult.added : 0, settings: plan.filter(function(e){ return e[0] !== "ec5" && e[0] !== PREVIOUS; }).length, skipped: skipped };
  }

  function finish(result){
    $("confirm").hidden = true;
    $("open").hidden = false;
    $("open").classList.add("primary");
    if (result.already) { status("These decks were already moved to this device. Nothing changed."); return; }
    status("Done. " + result.decks + (result.decks === 1 ? " deck" : " decks") + " added" +
      (result.skipped ? ". " + result.skipped + (result.skipped === 1 ? " setting" : " settings") + " you already had here stayed as they were." : "."));
    window.__evercraftMoveResult = result;
  }
  async function stage(envelopeText){
    var pkg;
    try { pkg = await open(envelopeText); }
    catch (e) { status(e.message === "checksum" ? "That transfer code is incomplete. Copy it again from the old address." : "That isn't an EverCraft transfer code."); return; }
    var info = describe(pkg.keys);
    $("summary").hidden = false;
    $("summary").textContent = "Ready to bring in " + info.text + " from the old address.";
    $("confirm").hidden = false;
    $("confirm").onclick = function(){
      try { finish(apply(pkg)); }
      catch (e) { status("This device couldn't save the decks (storage may be full). Nothing was changed. Try the backup file on a computer."); }
    };
    $("confirm").focus();
  }
  function startImport(){
    $("import").hidden = false;
    $("title").textContent = "Bring my decks";
    $("lead").textContent = "Bring decks and settings from EverCraft's old address into this one.";
    var hash = location.hash;
    if (hash.indexOf("#d=") === 0) {
      history.replaceState(null, "", location.pathname);
      try { stage(decode(hash.slice(3))); } catch (e) { status("That link was cut short. Use the transfer code instead."); }
    }
    $("paste").onclick = async function(){
      try { var text = await navigator.clipboard.readText(); $("code").value = text; stage(decode(text)); }
      catch (e) { status("Paste the code into the box below, then tap Use this code."); $("code").focus(); }
    };
    $("usecode").onclick = function(){ try { stage(decode($("code").value)); } catch (e) { status("That isn't an EverCraft transfer code."); } };
    $("file").onchange = async function(){
      var f = this.files && this.files[0]; if (!f) return;
      if (f.size > 20 * 1024 * 1024) { status("That file is too large to be an EverCraft move file."); return; }
      stage(await f.text());
    };
  }

  if (location.origin === OLD_ORIGIN && location.pathname === OLD_PATH) startExport().catch(function(){ status("This browser blocked access to saved decks."); });
  else if (TARGETS.includes(location.origin) && location.pathname === "/move/") startImport();
  else { $("lead").textContent = "Open this page from EverCraft."; }
})();
