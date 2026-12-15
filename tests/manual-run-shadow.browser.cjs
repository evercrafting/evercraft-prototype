const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const root = require('node:path').resolve(__dirname, '..');
const baseline = process.env.EVERCRAFT_BASE_REVISION;
if (!/^[a-f0-9]{40}$/.test(baseline || ''))
    throw Error('Set EVERCRAFT_BASE_REVISION to the verified Pages commit');
const sources = { baseline: execFileSync('git', ['show', baseline + ':app.js'], { cwd: root, maxBuffer: 8 * 1024 * 1024 }), candidate: readFileSync(root + '/app.js') };
const base = process.env.EVERCRAFT_TEST_URL || 'http://127.0.0.1:8304/';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ['--no-sandbox'] });
    try {
        for (const device of ['iPhone 13', 'Pixel 7']) {
            const outputs = [];
            for (const variant of ['baseline', 'candidate']) {
                const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block', reducedMotion: 'reduce' });
                await context.addInitScript(() => {
                    window.EvercraftAccount = { localAccess: () => true };
                    if (!localStorage.ec5)
                        localStorage.ec5 = JSON.stringify({ session: { name: "QA" }, profile: { name: "QA" } });
                    Math.random = () => 0.51;
                });
                const requests = [];
                const page = await context.newPage();
                await page.clock.setFixedTime(new Date('2026-12-08T12:00:00Z'));
                await context.route('**/*', route => {
                    const r = route.request(), u = new URL(r.url());
                    requests.push([r.method(), u.href, r.postData()]);
                    if (u.origin !== new URL(base).origin)
                        return route.abort();
                    if (u.pathname === '/app.js')
                        return route.fulfill({ body: sources[variant], contentType: 'application/javascript' });
                    return route.continue();
                });
                await page.goto(base + '#/home');
                await page.waitForTimeout(3500);
                await page.waitForLoadState('networkidle');
                await page.getByRole('link', { name: 'Open Gandalf: Kingmaking and Betrayal', exact: true }).click();
                await page.waitForTimeout(3500);
                await page.waitForLoadState('networkidle');
                await page.getByRole('button', { name: 'Analyze deck', exact: true }).click();
                await page.getByRole('status').filter({ hasText: 'Analysis ready' }).first().waitFor();
                await page.waitForTimeout(3500);
                await page.waitForLoadState('networkidle');
                const state = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
                assert(!requests.some(r => r[1].includes('manual-run-shadow')));
                outputs.push({ requests: requests.map(JSON.stringify).sort(), state });
                await context.close();
            }
            assert.deepEqual(outputs[0].requests, outputs[1].requests, 'request mismatch: ' + device);
            assert.deepEqual(outputs[0].state, outputs[1].state, 'storage mismatch: ' + device);
            console.log(device, outputs[0].requests.length, 'matching requests and equal local/session storage');
        }
    }
    finally {
        await browser.close();
    }
})().catch(e => { console.error(e.message.slice(0, 350)); process.exitCode = 1; });
