const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const classicOrder = [
  "data5.js", "owner5.js", "printing-thumbnails.js", "upgrade-thumbnails.js",
  "combo-snapshot.js", "rules-interactions.js", "game-night-coach.js",
  "vendor/lz-string-1.5.0.min.js", "commander-framing.js", "app.js",
];

function classicScripts(source) {
  const manifest = source.match(/<script type="application\/json" id="ec5-classic-scripts">([\s\S]*?)<\/script>/);
  assert(manifest, "The shell must define one ordered classic script manifest");
  return JSON.parse(manifest[1]);
}

function workerAssets(source) {
  const sandbox = { self: { addEventListener() {} } };
  return runInNewContext(source + "\nArray.from(SHELL)", sandbox);
}

function checkPins(shell, precache) {
  const styles = shell.match(/href="(styles\.css\?v=[^"]+)"/);
  assert(styles, "The shell must pin the application stylesheet");
  for (const source of [...classicScripts(shell), styles[1]]) {
    const pathname = source.split("?")[0];
    assert.deepEqual(
      Array.from(precache.filter(asset => asset.split("?")[0] === pathname)),
      [source],
      pathname + " must have exactly the shell's pin in the worker precache",
    );
    assert(fs.statSync(path.join(root, pathname)).isFile(), pathname + " must exist");
  }
}

test("classic startup preserves dependency order and pins each script once", () => {
  const scripts = classicScripts(html);
  assert.deepEqual(scripts.map(url => url.split("?")[0]), classicOrder);
  for (const source of scripts) {
    assert.match(source, /\?v=[\w.-]+$/);
    assert.equal(html.split(source).length - 1, 1, source + " must have one HTML definition");
  }
});

test("the worker precaches the exact shell scripts and stylesheet", () => {
  checkPins(html, workerAssets(worker));
});

test("a stale worker app pin fails the release check", () => {
  const precache = Array.from(workerAssets(worker), asset =>
    asset.startsWith("app.js?") ? "app.js?v=stale-fixture" : asset);
  assert.throws(() => checkPins(html, precache), /app\.js must have exactly the shell's pin/);
});


test("the shell version and install integrity pins match the release bytes", () => {
  execFileSync(process.execPath, [path.join(root, "scripts/update-shell-integrity.cjs"), "--check"]);
});

test("only primary routes own the page backdrop, and overlays synchronously retire it", () => {
  const source=fs.readFileSync(path.join(root,"app.js"),"utf8");
  const start=source.indexOf("const primaryHeaderRoutes=");
  const end=source.indexOf("new MutationObserver(syncPrimaryHeaderFrost)",start);
  assert(start>=0&&end>start,"the header effect has one centrally managed lifecycle");
  const model={header:true,chrome:true,covered:false,node:null};
  const env={
    M:{base:"home"},
    Bt:{querySelector:()=>model.header,prepend(node){assert(!model.node);node.isConnected=true;model.node=node;}},
    document:{
      body:{classList:{contains:()=>model.chrome}},
      querySelector:()=>model.covered,
      createElement:()=>({
        setAttribute(){},
        remove(){this.isConnected=false;model.node=null;},
      }),
    },
  };
  const sync=runInNewContext(source.slice(start,end)+"\nsyncPrimaryHeaderFrost",env);
  for(const route of ["home","decks","tools","cards","new"]){
    env.M.base=route;sync();
    const layer=model.node;
    assert.equal(layer.className,"primary-header-frost");
    assert.equal(layer.inert,true);
    sync();assert.equal(model.node,layer,"no duplicate layer while still owned");
    model.covered=true;sync();assert.equal(model.node,null,"detach the app backdrop, not just its visual tint");
    model.covered=false;sync();assert.notEqual(model.node,layer,"restore a fresh layer after the overlay");
  }
  for(const route of ["profile","settings","help","ask","stack","scan","deck","list","analysis","upgrades","guide","signin"]){
    env.M.base=route;sync();assert.equal(model.node,null,route+" cannot own page frosting");
  }
  env.M.base="home";model.chrome=false;sync();assert.equal(model.node,null);
});

test("the bell keeps a blue keyboard indicator and no pointer outline", () => {
  const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");
  assert.match(css,/\.notify-bell:focus-visible\s*\{outline:2px solid #60a5fa/);
  assert.match(css,/html\[data-notification-pointer\] \.notify-bell:focus-visible\s*\{outline:none/);
});

test("worker identifier fits installed diagnostics", () => {
  const version = worker.match(/var V='([^']+)'/)[1];
  assert.match(version, /^ec[0-9][a-z0-9.-]{0,2047}$/i);
  assert(html.includes('<meta name="evercraft-shell-version" content="' + version + '">'));
});
