const assert = require('node:assert/strict');
const { webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || 'playwright');

(async () => {
  const endpoint = process.env.EVERCRAFT_TEST_URL || 'http://127.0.0.1:8174/';
  assert(['localhost', '127.0.0.1'].includes(new URL(endpoint).hostname));
  const browser = await webkit.launch();
  try {
    const profile = process.env.EVERCRAFT_ANALYSIS_DEVICE || 'iPhone 13';
    const context = await browser.newContext({ ...devices[profile], serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.addInitScript(() => {
      window.EvercraftAccount = { localAccess: () => true };
      if (!localStorage.getItem('ec5')) {
        localStorage.setItem('ec5', JSON.stringify({ session: { name: 'QA' }, profile: { name: 'QA' } }));
      }
      window.ecLibraryQuotaFailures = 0;
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        try { return set.call(this, key, value); }
        catch (error) {
          if (key === 'ec5' && error.name === 'QuotaExceededError') window.ecLibraryQuotaFailures++;
          throw error;
        }
      };
    });
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(endpoint).origin ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    const ready = () => page.getByRole('status').filter({ hasText: 'Analysis ready' }).first().waitFor({ timeout: 35000 });

    // Seed real engine runs on 3 bundled decks.
    for (const id of ['gisa', 'kaalia', 'gandalf']) {
      await page.goto(endpoint + '#/analysis/' + id);
      await page.getByRole('button', { name: /^(Analyze deck|Reanalyze|Analyze again)$/ }).first().click();
      await ready();
    }

    // 1. Reproduce the real iPhone WebKit multi-deck quota failure (5 decks with packed UTF-16 runs +
    //    profile images + previously un-evicted price/GIPHY caches) and verify automatic recovery.
    const expected = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('ec5'));
      const packRun = (run) => {
        const copy = structuredClone(run);
        const { synergyFits: fits, synergyCandidates: swaps, ...summary } = copy.engine;
        copy.engine = { ...summary, recommendationArchiveLz1: LZString.compressToUTF16(JSON.stringify([fits, swaps])) };
        return copy;
      };
      const makeRuns = (base, n) => Array.from({ length: n }, (_, i) => {
        const r = packRun(base);
        r.at = base.at - (n - i) * 60000;
        r.score = Number((base.score - 0.1 * (n - i)).toFixed(1));
        return r;
      });
      const gisaRun = state.decks.gisa.runs.at(-1);
      const kaaliaRun = state.decks.kaalia.runs.at(-1);
      const gandalfRun = state.decks.gandalf.runs.at(-1);

      state.decks.gisa.runs = makeRuns(gisaRun, 5);
      state.decks.kaalia.runs = makeRuns(kaaliaRun, 5);
      state.decks.gandalf.runs = makeRuns(gandalfRun, 5);

      const hero = structuredClone(state.decks.gandalf);
      hero.id = 'hero-of-the-light';
      hero.name = 'Hero of the Light';
      hero.notes = [{ text: 'Keep Hero note', at: 1 }];
      hero.runs = makeRuns(gisaRun, 4);
      hero.runs.at(-1).key = 'stale-key';
      state.decks['hero-of-the-light'] = hero;

      const deck5 = structuredClone(state.decks.kaalia);
      deck5.id = 'user-deck-5';
      deck5.name = 'User Deck 5';
      deck5.runs = makeRuns(gisaRun, 1);
      state.decks['user-deck-5'] = deck5;

      state.profile.avatar = 'data:image/jpeg;base64,' + 'A'.repeat(45000);
      state.profile.banner = 'data:image/jpeg;base64,' + 'B'.repeat(135000);

      localStorage.setItem('ec5', JSON.stringify(state));
      localStorage.setItem('evercraft.public-price-quotes.v1', JSON.stringify(
        Array.from({ length: 700 }, (_, i) => ['00000000-0000-4000-8000-' + String(i).padStart(12, '0'), { usd: 1.23, at: Date.now() }])
      ));
      localStorage.setItem('evercraft.banner-first-frame.v1', JSON.stringify({ id: 'abc', data: 'data:image/jpeg;base64,' + 'C'.repeat(60000) }));

      return {
        heroCards: hero.cards,
        heroNotes: hero.notes,
        heroPr: hero.pr,
        heroPriorScores: hero.runs.map(r => r.score),
        gandalfFits: gandalfRun.engine.synergyFits.length,
        gandalfSwaps: gandalfRun.engine.synergyCandidates.length,
      };
    });

    await page.goto(endpoint + '#/analysis/hero-of-the-light');
    await page.reload();
    await page.getByRole('button', { name: /^(Analyze deck|Analyze again|Reanalyze)$/ }).first().click();
    await ready();

    const afterRecovery = await page.evaluate(() => {
      const raw = localStorage.getItem('ec5');
      const state = JSON.parse(raw);
      const hero = state.decks['hero-of-the-light'];
      const latest = hero.runs.at(-1);
      const older = hero.runs.slice(0, -1);
      const eng = latest.engine;
      let fitsCount = Array.isArray(eng.synergyFits) ? eng.synergyFits.length : 0;
      let swapsCount = Array.isArray(eng.synergyCandidates) ? eng.synergyCandidates.length : 0;
      if (typeof eng.recommendationArchiveLz2 === 'string') {
        const [f, s] = JSON.parse(LZString.decompressFromBase64(eng.recommendationArchiveLz2));
        fitsCount = f.length; swapsCount = s.length;
      } else if (typeof eng.recommendationArchiveLz1 === 'string') {
        const [f, s] = JSON.parse(LZString.decompressFromUTF16(eng.recommendationArchiveLz1));
        fitsCount = f.length; swapsCount = s.length;
      }
      return {
        quotaFailures: window.ecLibraryQuotaFailures,
        ec5Len: raw.length,
        priceEvicted: localStorage.getItem('evercraft.public-price-quotes.v1') === null,
        bannerFrameEvicted: localStorage.getItem('evercraft.banner-first-frame.v1') === null,
        runCount: hero.runs.length,
        olderCompacted: older.every(r => !r.evidence && !r.recommendations && !r.engine?.synergyFits && !r.engine?.recommendationArchiveLz1),
        olderScores: older.map(r => r.score),
        olderHaveMetadata: older.every(r => typeof r.at === 'number' && r.count === 100 && typeof r.bracket === 'number' && !!r.list && !!r.engine?.scoreEvidence?.version),
        heroCards: hero.cards,
        heroNotes: hero.notes,
        heroPr: hero.pr,
        fitsCount,
        swapsCount,
      };
    });

    assert(afterRecovery.quotaFailures > 0, 'Expected real WebKit QuotaExceededError before recovery');
    assert(afterRecovery.priceEvicted && afterRecovery.bannerFrameEvicted, 'Missing rebuildable caches must be evicted on quota');
    assert.equal(afterRecovery.runCount, 5);
    assert(afterRecovery.olderCompacted, 'Non-latest historical runs must be compacted on quota recovery');
    assert(afterRecovery.olderHaveMetadata, 'Compacted historical runs must retain score/date/count/bracket/list/version');
    assert.deepEqual(afterRecovery.olderScores, expected.heroPriorScores);
    assert.deepEqual(afterRecovery.heroCards, expected.heroCards);
    assert.deepEqual(afterRecovery.heroNotes, expected.heroNotes);
    assert.deepEqual(afterRecovery.heroPr, expected.heroPr);
    assert.equal(afterRecovery.fitsCount, expected.gandalfFits);
    assert.equal(afterRecovery.swapsCount, expected.gandalfSwaps);

    // Reload and verify Upgrades screen + Analysis History render cleanly from recovered state.
    await page.reload();
    await page.getByText('Analysis History', { exact: true }).waitFor();
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    await page.getByText('Best Synergies', { exact: true }).waitFor();

    // 2. Verify ASCII-safe Base64 (recommendationArchiveLz2) + Latin-1 JSON fallback when UTF-16 would exceed WebKit quota.
    await page.goto(endpoint + '#/analysis/hero-of-the-light');
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('ec5'));
      // Large ASCII payload in profile/cardDB so UTF-16 (2 bytes/char) exceeds 5.24 MB while Latin-1 (1 byte/char) fits easily.
      state.profile.banner = 'data:image/jpeg;base64,' + 'B'.repeat(2400000);
      state.decks['hero-of-the-light'].runs.at(-1).key = 'stale-ascii-fallback';
      const raw = JSON.stringify(state);
      // Force pure Latin-1 initial save using Base64 archive so initial state fits in WebKit.
      for (const d of Object.values(state.decks)) {
        const last = d.runs?.at(-1);
        if (last?.engine?.recommendationArchiveLz1) {
          const decoded = LZString.decompressFromUTF16(last.engine.recommendationArchiveLz1);
          delete last.engine.recommendationArchiveLz1;
          last.engine.recommendationArchiveLz2 = LZString.compressToBase64(decoded);
        }
      }
      let s = JSON.stringify(state);
      let out = '', prev = 0;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c > 127) { out += s.slice(prev, i) + '\\u' + c.toString(16).padStart(4, '0'); prev = i + 1; }
      }
      const ascii = prev === 0 ? s : out + s.slice(prev);
      localStorage.setItem('ec5', new TextDecoder('ascii').decode(new TextEncoder().encode(ascii)));
    });
    await page.reload();
    await page.getByRole('button', { name: /^(Analyze deck|Analyze again|Reanalyze)$/ }).first().click();
    await ready();

    const asciiCheck = await page.evaluate(() => {
      const raw = localStorage.getItem('ec5');
      let hasWide = false;
      for (let i = 0; i < raw.length; i++) { if (raw.charCodeAt(i) > 255) { hasWide = true; break; } }
      const state = JSON.parse(raw);
      const latest = state.decks['hero-of-the-light'].runs.at(-1);
      const arch = latest.engine.recommendationArchiveLz2;
      const [fits, swaps] = typeof arch === 'string' ? JSON.parse(LZString.decompressFromBase64(arch)) : [[], []];
      return { hasWide, hasLz2: typeof arch === 'string', fits: fits.length, swaps: swaps.length };
    });
    assert.equal(asciiCheck.hasWide, false, 'ASCII-safe WebKit fallback must emit pure Latin-1 JSON');
    assert.equal(asciiCheck.hasLz2, true, 'Expected recommendationArchiveLz2 on WebKit UTF-16 quota exhaustion');
    assert.equal(asciiCheck.fits, expected.gandalfFits);
    assert.equal(asciiCheck.swaps, expected.gandalfSwaps);

    // Reload once more to verify recommendationArchiveLz2 decodes losslessly.
    await page.reload();
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    await page.getByText('Best Synergies', { exact: true }).waitFor();

    // 3. Verify non-quota LibraryConflictError does NOT display the storage-full message.
    await page.goto(endpoint + '#/analysis/hero-of-the-light');
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('ec5'));
      state.profile.banner = null;
      state.decks['hero-of-the-light'].runs.at(-1).key = 'stale-conflict-test';
      localStorage.setItem('ec5', JSON.stringify(state));
    });
    await page.reload();
    // Simulate another tab modifying ec5 after this tab loaded.
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('ec5'));
      state.profile.name = 'Other Tab';
      localStorage.setItem('ec5', JSON.stringify(state));
    });
    await page.getByRole('button', { name: /^(Analyze deck|Analyze again|Reanalyze)$/ }).first().click();
    const conflictErr = page.locator('.deck-readiness-error');
    await conflictErr.waitFor({ timeout: 35000 });
    const conflictText = await conflictErr.textContent();
    assert.match(conflictText, /changed in another tab/i, 'Conflict error must not be mislabeled as storage full');
    assert.doesNotMatch(conflictText, /Free up browser storage/i);
    const preserved = await page.evaluate(() => JSON.parse(localStorage.getItem('ec5')).decks['hero-of-the-light'].runs.at(-1));
    assert.equal(preserved.key, 'stale-conflict-test', 'A conflicting analysis must preserve the previous saved run');
    assert(Number.isFinite(preserved.score));
    assert.equal(await page.locator('.deck-locked[data-state="failure"]').count(),1);

    console.log(profile + ' WebKit: multi-deck quota recovery, ASCII-safe fallback, lossless reload, and non-quota error distinction PASS');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
