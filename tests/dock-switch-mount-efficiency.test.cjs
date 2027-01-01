const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const app = readFileSync("app.js", "utf8");
const start = app.indexOf("/* Unified segmented sub-navigation:");
assert(start >= 0);
const end = app.indexOf("\n})();", start) + 6;
assert(end > start);
const source = app.slice(start, end);

test("fresh segmented rail mount measures rail geometry once without forced offsetWidth reflow", () => {
  const rails = [];
  const micro = [];
  const frames = [];
  let mutation;
  let pillOffsetReads = 0;

  function makeRail() {
    let pill = null;
    const rail = {
      nodeType: 1,
      isConnected: true,
      clientLeft: 0,
      clientTop: 0,
      scrollLeft: 0,
      scrollTop: 0,
      rectReads: 0,
      classList: { contains: (s) => s === "library-layout-switch" },
      matches: (s) => s !== ".ec-seg-indicator",
      closest: () => null,
      getAttribute: () => null,
      getClientRects: () => [{}],
      getBoundingClientRect() {
        this.rectReads++;
        return { left: 0, top: 0, width: 200, height: 40 };
      },
      querySelector: () => pill,
      prepend(p) {
        pill = p;
      },
      children: [0, 1].map((i) => ({
        matches: () => true,
        classList: { contains: (s) => s === "on" && i === 0 },
        getAttribute: () => null,
        getBoundingClientRect: () => ({ left: i * 100, top: 0, width: 100, height: 40 }),
      })),
    };
    return rail;
  }

  runInNewContext(source, {
    document: {
      readyState: "complete",
      documentElement: {},
      querySelectorAll: () => rails,
      createElement: () => {
        const el = {
          dataset: {},
          style: {},
          isConnected: true,
          setAttribute() {},
          removeAttribute(k) { delete this.dataset[k.replace(/^data-/, "")]; },
          getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 40 }; },
        };
        Object.defineProperty(el, "offsetWidth", {
          get() { pillOffsetReads++; return 100; },
        });
        return el;
      },
      addEventListener() {},
      fonts: null,
    },
    addEventListener() {},
    performance: { now: () => 0 },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    cancelAnimationFrame: () => {},
    queueMicrotask: (fn) => micro.push(fn),
    MutationObserver: class { constructor(fn) { mutation = fn; } observe() {} },
    ResizeObserver: class { observe() {} unobserve() {} },
  });

  // Simulate mounting a new route containing a fresh segmented rail via childList.
  const rail = makeRail();
  rails.push(rail);
  const root = { nodeType: 1, matches: () => false, closest: () => null, querySelector: () => rail };
  mutation([{ type: "childList", target: root, addedNodes: [rail], removedNodes: [] }]);

  // childList mounts sync in the microtask, before the next paint.
  while (micro.length) micro.shift()();

  assert.equal(rail.rectReads, 1, "fresh rail mount reads rail layout geometry at most once");
  assert.equal(pillOffsetReads, 0, "fresh rail mount never forces a post-insert offsetWidth reflow");
  const pill = rail.querySelector();
  assert.ok(pill, "fresh pill was inserted");
  assert.equal(pill.dataset.ready, "1", "fresh pill is marked ready on first frame");
  assert.equal(pill.dataset.still, "1", "fresh pill keeps transitions disabled on first paint");
});

test("dock switches avoid rebuilding deck dock items and forced layout reads before paint", () => {
  assert.match(app, /const deckDockMarkup=/, "deck dock builds its markup once");
  assert.match(app, /if\(!updatePrimaryDockItems\(i,deckDockMarkup\)\)\{replaceDockItems\(i,deckDockMarkup\);bindDeckDockCover\(i\)\}/, "deck dock updates unchanged items in place and only binds a newly built cover");
  assert.match(app, /const sameCover=\(node,item\)=>/, "in-place deck dock update keeps the cover art in sync");
  const seg = app.slice(app.indexOf("/* Unified segmented sub-navigation:"), app.indexOf("/* Bottom dock:"));
  assert.doesNotMatch(seg, /rail\.getClientRects\(\)/, "segmented rail visibility check does not force layout");
  assert.match(seg, /freshRailGeometry/, "fresh segmented rails reuse measured geometry");
  assert.match(app, /const jumpGeometryCache=new Map\(\);/, "decklist jump underline reuses measured geometry");
  assert.match(app, /if\(!\(typeof decklistMountedAtTop!==\"undefined"&&decklistMountedAtTop\)&&main\.scrollTop>0\)sync\(\);/, "decklist return control skips its header measurement at the top");
});

test("returning to the deck list at the top skips the scroll and section layout reads", () => {
  assert.match(app, /decklistMountedAtTop=M\.base==="list"&&!\(e&&t>0\),Fu\(\)/);
  assert.match(app, /if\(!\(typeof decklistMountedAtTop!==\"undefined"&&decklistMountedAtTop\)&&main\.scrollTop>0\)sync\(\);/);
  assert.match(app, /if\(typeof decklistMountedAtTop!==\"undefined"&&decklistMountedAtTop&&!qn\.jump\)\{/);
});

test("an identical deck list is cloned from its parsed template instead of parsed again", () => {
  assert.match(app, /decklistParsedMarkup&&decklistParsedMarkup\.markup===markup\)return document\.importNode\(decklistParsedMarkup\.template\.content,true\)/);
  assert.match(app, /replaceClassicArtworkContent\(parseClassicScreenMarkup\(markup\),scope\)/);
});

test("deck dock highlight and fresh jump underline reuse measured boxes", () => {
  const cached = app.slice(app.indexOf("function cachedGeometry(rail,btn){"));
  assert.doesNotMatch(cached.slice(0, 400), /classList\.contains\("tabs"\)\)return geometry/);
  assert.match(app, /const placedJump=!fresh&&jumpPlaced&&jumpPlaced\.rail===rail&&jumpPlaced\.btn===btn/);
});
