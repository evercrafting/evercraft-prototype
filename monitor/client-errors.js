// EverCraft anonymous client error reporter (allowlisted payload).
// Sends only fixed, structured fields, never free-form text:
//   v       schema version (1)
//   kind    "error" or "unhandledrejection"
//   type    error class from a fixed list (TypeError, ReferenceError, ...), else "Other"
//   route   route family from a fixed list (home, decks, cards, ...), else "other"
//   file    bundled script path from the app's own origin, else "unknown"
//   line    line number in that bundled script
//   col     column number
// No messages, stacks, user ids, emails, tokens, deck data or message contents are read or sent.
// Limits: 5 reports per page load, 20 per browser session, duplicates dropped. Skips automated browsers.
(function () {
  "use strict";
  var ENDPOINT = "https://joinevercraft.com/__ec/client-error";
  var ORIGINS = ["https://joinevercraft.com", "https://evercrafting.github.io"];
  if (ORIGINS.indexOf(location.origin) < 0) return;
  if (navigator.webdriver) return;
  var MAX_PER_LOAD = 5, MAX_PER_SESSION = 20, SESSION_KEY = "ec:monitor:sent:v1";
  var TYPES = ["Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError", "URIError", "EvalError", "AggregateError", "DOMException"];
  var ROUTES = ["home", "decks", "deck", "list", "cards", "tools", "profile", "settings", "new", "guide", "help", "analysis", "upgrades", "import", "play", "s", "account-friends", "signin", "social", "friends", "messages"];
  var sentThisLoad = 0, seen = {};

  function routeFamily() {
    var h = String(location.hash || "").replace(/^#\/?/, "").split(/[\/?]/)[0].toLowerCase();
    if (!h) return "home";
    return ROUTES.indexOf(h) >= 0 ? h : "other";
  }
  function errorType(err, message) {
    var name = err && typeof err === "object" && typeof err.name === "string" ? err.name : "";
    if (!name && typeof message === "string") {
      // Only read the leading class name of the message; the message text itself is never sent.
      var m = message.match(/(?:^|Uncaught\s+)([A-Za-z]+Error|DOMException)\b/);
      if (m) name = m[1];
    }
    return TYPES.indexOf(name) >= 0 ? name : (name ? "Other" : "Error");
  }
  function bundledLocation(filename, line, col, stack) {
    var file = "unknown", ln = 0, cl = 0;
    var candidate = typeof filename === "string" ? filename : "";
    if (!candidate && typeof stack === "string") {
      var m = stack.match(/(https?:\/\/[^\s)]+?\.(?:m?js))(?:\?[^\s):]*)?:(\d+):(\d+)/);
      if (m) { candidate = m[1]; line = Number(m[2]); col = Number(m[3]); }
    }
    try {
      if (candidate) {
        var u = new URL(candidate, location.href);
        if (u.origin === location.origin || u.origin === "https://joinevercraft.com") {
          var p = u.pathname.replace(/^\/evercraft-prototype\//, "/").replace(/^\//, "");
          if (/^[\w.-]+(?:\/[\w.-]+)*\.m?js$/.test(p) && p.length <= 120) file = p;
        }
      }
    } catch (e) {}
    ln = Number.isInteger(line) && line >= 0 && line < 1e7 ? line : 0;
    cl = Number.isInteger(col) && col >= 0 && col < 1e7 ? col : 0;
    return { file: file, line: ln, col: cl };
  }
  function sessionCount(add) {
    try {
      var n = Number(sessionStorage.getItem(SESSION_KEY) || 0);
      if (add) sessionStorage.setItem(SESSION_KEY, String(n + 1));
      return n;
    } catch (e) { return 0; }
  }
  function send(kind, type, loc) {
    try {
      var key = kind + "|" + type + "|" + loc.file + "|" + loc.line;
      if (seen[key]) return;
      if (sentThisLoad >= MAX_PER_LOAD || sessionCount(false) >= MAX_PER_SESSION) return;
      seen[key] = 1; sentThisLoad++; sessionCount(true);
      var body = JSON.stringify({ v: 1, kind: kind, type: type, route: routeFamily(), file: loc.file, line: loc.line, col: loc.col });
      if (window.fetch) fetch(ENDPOINT, { method: "POST", body: body, keepalive: true, credentials: "omit", headers: { "content-type": "text/plain;charset=UTF-8" } }).catch(function () {});
    } catch (e) { /* never interfere with the app */ }
  }

  window.addEventListener("error", function (event) {
    if (!event || (event.target && event.target !== window && !event.message)) return; // resource load failures
    if (/^(Script error\.?|ResizeObserver loop)/i.test(String(event.message || ""))) return;
    send("error", errorType(event.error, event.message), bundledLocation(event.filename, event.lineno, event.colno, event.error && event.error.stack));
  });
  window.addEventListener("unhandledrejection", function (event) {
    var reason = event && event.reason;
    var stack = reason && typeof reason === "object" && typeof reason.stack === "string" ? reason.stack : "";
    send("unhandledrejection", reason && typeof reason === "object" ? errorType(reason, "") : "Other", bundledLocation("", 0, 0, stack));
  });
})();
