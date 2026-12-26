const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const classicOrder = [
  "data5.js", "owner5.js", "upgrade-thumbnails.js",
  "combo-snapshot.js", "rules-interactions.js",
  "vendor/lz-string-1.5.0.min.js", "commander-framing.js", "data/commander-artwork-entry.js", "app.js",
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
  const assets=workerAssets(worker);
  checkPins(html, assets);
  assert(!assets.some(asset=>/game-night-coach|ask-caesar/.test(asset)), "Dormant companion assets must not be cached");
});

test("the installed dock override follows the base stylesheet and is precached once", () => {
  const addons = [...html.matchAll(/href="(installed-dock-viewport\.css\?v=[1-9]\d*)"/g)];
  assert.equal(addons.length,1,"exactly one versioned installed dock stylesheet");
  const addon=addons[0][1];
  const base = html.indexOf('href="styles.css?v=');
  const overlay = html.indexOf('href="' + addon + '"');
  assert(base >= 0 && overlay > base, "load the override after the shared dock");
  assert.equal(html.split('href="' + addon + '"').length - 1, 1);
  assert.deepEqual(Array.from(workerAssets(worker).filter(asset => asset.split("?")[0] === addon.split("?")[0])), [addon]);
  assert(fs.statSync(path.join(root, addon.split("?")[0])).isFile());
});

test("the browser and worker both pin the exact Collections stylesheet bytes", () => {
  const asset = "collections/binder-preview.css";
  const links = [...html.matchAll(/<link rel="stylesheet" href="collections\/binder-preview\.css" integrity="([^"]+)">/g)];
  assert.equal(links.length, 1, "Keep exactly one integrity-protected Collections stylesheet");
  const expected = "sha256-" + createHash("sha256").update(fs.readFileSync(path.join(root, asset))).digest("base64");
  assert.equal(links[0][1], expected, "Browsers refuse a stale stylesheet integrity pin before rendering");
  const integrity = runInNewContext(worker + "\nSHELL_INTEGRITY", { self: { addEventListener() {} } });
  assert.equal(integrity[asset], expected, "The installed shell must pin the same bytes");
  assert.deepEqual(Array.from(workerAssets(worker).filter(v => v === asset)), [asset]);
});

test("only the public legal document is pinned in addition to the app shell", () => {
  const docs = Array.from(workerAssets(worker).filter(asset => /\.html(?:\?|$)/.test(asset)));
  assert.deepEqual(docs, ["index.html", "privacy.html"]);
  assert.match(worker, /"privacy\.html": "sha256-[A-Za-z0-9+/]+=*"/);
});

test("a stale worker app pin fails the release check", () => {
  const precache = Array.from(workerAssets(worker), asset =>
    asset.startsWith("app.js?") ? "app.js?v=stale-fixture" : asset);
  assert.throws(() => checkPins(html, precache), /app\.js must have exactly the shell's pin/);
});


test("release identifier fits old installed-client handoff and worker cache recognition", () => {
  const version=worker.match(/var V='([^']+)'/)[1];
  assert.match(version,/^ec5\.0\.release-[a-z0-9.-]+$/i);
  assert(version.length<=2050,"compact shell identifier before the installed adoption protocol ceiling");
  assert.equal(html.match(/<meta name="evercraft-shell-version" content="([^"]+)">/)[1],version);
  const from=worker.indexOf("function controlledReleaseName");
  const to=worker.indexOf("function storedShellName",from);
  const accepts=runInNewContext(worker.slice(from,to)+";controlledReleaseName");
  assert(accepts(version));
  const prefix="ec5.0.release-";
  assert(accepts(prefix+"x".repeat(2050-prefix.length)));
  assert(!accepts(prefix+"x".repeat(2051-prefix.length)));
});
test("the shell version and install integrity pins match the release bytes", () => {
  execFileSync(process.execPath, [path.join(root, "scripts/update-shell-integrity.cjs"), "--check"]);
});

test("only primary routes own the page backdrop; stationary overlays retire it and card motion retains it", () => {
  const source=fs.readFileSync(path.join(root,"app.js"),"utf8");
  const start=source.indexOf("const primaryHeaderRoutes=");
  const end=source.indexOf("new MutationObserver(syncPrimaryHeaderFrost)",start);
  assert(start>=0&&end>start,"the header effect has one centrally managed lifecycle");
  const model={header:true,chrome:true,covered:false,node:null};
  const env={
    M:{base:"home"},
    Bt:{querySelector:()=>model.header&&["home","decks","cards","new"].includes(env.M.base),prepend(node){assert(!model.node);node.isConnected=true;model.node=node;}},
    document:{
      body:{classList:{contains:()=>model.chrome},append(...surfaces){const covering=surfaces.some(surface=>!surface.matches("#explore-layer,.cdsheet,.card-detail-motion-scrim,.decklist-card-viewer"));if(covering)assert.equal(model.node,null,"stationary foreground retires frost before mount");else assert(model.node,"a moving card must retain the underlying header paint");model.covered=covering;model.surfaces=surfaces;}},
      querySelector:()=>model.covered,
      createElement:()=>({
        setAttribute(){},
        remove(){this.isConnected=false;model.node=null;},
      }),
    },
  };
  const {syncPrimaryHeaderFrost:sync,mountShellOverlay:mount}=runInNewContext(source.slice(start,end)+"\n({syncPrimaryHeaderFrost,mountShellOverlay})",env);
  for(const route of ["home","decks","cards","new"]){
    env.M.base=route;sync();
    const layer=model.node;
    assert.equal(layer.className,"primary-header-frost");
    assert.equal(layer.inert,true);
    sync();assert.equal(model.node,layer,"no duplicate layer while still owned");
    model.covered=true;sync();assert.equal(model.node,null,"detach the app backdrop, not just its visual tint");
    model.covered=false;sync();assert.notEqual(model.node,layer,"restore a fresh layer after the overlay");
  }
  for(const route of ["tools","profile","settings","help","ask","stack","scan","deck","list","analysis","upgrades","play","guide","signin"]){
    env.M.base=route;sync();assert.equal(model.node,null,route+" cannot own page frosting");
  }
  env.M.base="home";sync();
  const surface=exempt=>({matches(){return exempt;},setAttribute(k){this.marker=k;}});
  const retained=model.node;
  const motion=[surface(true),surface(true)];mount(...motion);sync();
  assert.equal(model.node,retained,"card backdrop and viewer carry the exact existing header paint");
  const mounted=[surface(false),surface(false)];
  mount(...mounted);
  assert.deepEqual(model.surfaces,mounted,"backdrop and sheet keep their body sibling order");
  assert(mounted.every(x=>x.marker==="data-shell-overlay"));
  model.covered=false;model.chrome=false;sync();assert.equal(model.node,null);
});

test("the bell keeps a blue keyboard indicator and no pointer outline", () => {
  const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");
  assert.match(css,/\.notify-bell:focus-visible\s*\{outline:2px solid var\(--ec-state-info\)/);
  assert.match(css,/html\[data-notification-pointer\] \.notify-bell:focus-visible\s*\{outline:none/);
});

test("worker identifier fits installed diagnostics", () => {
  const version = worker.match(/var V='([^']+)'/)[1];
  assert.match(version, /^ec[0-9][a-z0-9.-]{0,2047}$/i);
  assert(html.includes('<meta name="evercraft-shell-version" content="' + version + '">'));
});

test("app identifier fits installed diagnostics and a compact pin identifies the exact runtime", () => {
  const [app] = classicScripts(html).filter(asset => asset.startsWith("app.js?v="));
  const id = new URL(app, "https://example.invalid/").searchParams.get("v");
  assert.match(id, /^[a-z0-9.-]{1,2048}$/i, "the Help report must be able to show the installed app build");
  if (id.startsWith("5.0.release-")) {
    const digest = createHash("sha256").update(fs.readFileSync(path.join(root, "app.js"))).digest("hex");
    assert(id === "5.0.release-" + digest + "-diagnostics1" ||
      id.startsWith("5.0.release-" + digest + "-diagnostics1-"),
    "a compact app pin must identify its exact runtime and retain diagnostics coverage");
  }
});

test("commander artwork registry and bootstrap are exact, versioned shell assets", () => {
  const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
  const integrity=runInNewContext(worker+"\nSHELL_INTEGRITY",{self:{addEventListener(){}}});
  for(const file of ["data/commander-artwork-rights.json","data/commander-artwork.json"]){
    const bytes=fs.readFileSync(path.join(root,file));
    const pin=file+"?v=commander-art-v1-"+createHash("sha256").update(bytes).digest("hex").slice(0,24);
    const digest=createHash("sha256").update(bytes).digest("base64");
    const hash="sha256-"+digest;
    assert.deepEqual(Array.from(workerAssets(worker).filter(v=>v.split("?")[0]===file)),[pin]);
    assert.equal(integrity[pin],hash);
    assert(app.includes('"'+pin+'"')&&app.includes('"'+digest+'"'),
      "the app independently pins the same authority even before a worker controls startup");
  }
  assert.match(worker,/const executable=pinnedCommanderArtwork\|\|/,"warm clients keep data policy in their exact shell");
});
