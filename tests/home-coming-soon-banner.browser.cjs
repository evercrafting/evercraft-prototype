const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const engineName = process.env.EVERCRAFT_QA_ENGINE || "chromium";
const width = Number(process.env.EVERCRAFT_QA_WIDTH || 390);
const engine = engineName === "webkit" ? webkit : chromium;

async function measureBanner(page) {
  return page.locator(".home-coming .home-coming-banner").evaluate(card => {
    const box = el => el.getBoundingClientRect();
    const art = card.querySelector(".magic-expansion-hero img");
    const hero = card.querySelector(".magic-expansion-hero");
    const title = card.querySelector("h3");
    const date = card.querySelector(".magic-feature-date");
    const reminder = card.querySelector(".release-reminder");
    const cardBox = box(card), artBox = box(art), titleBox = box(title), dateBox = box(date), reminderBox = box(reminder);
    const titleStyle = getComputedStyle(title);
    return {
      id: card.getAttribute("data-release-id"),
      src: art.getAttribute("src"),
      naturalWidth: art.naturalWidth,
      naturalHeight: art.naturalHeight,
      fit: getComputedStyle(art).objectFit,
      crop: art.dataset.homeComingCrop || "",
      position: getComputedStyle(art).objectPosition,
      transform: getComputedStyle(art).transform,
      preferredHeight: Math.max(168, box(hero).width / 2.35),
      card: { w: cardBox.width, h: cardBox.height },
      art: { w: artBox.width, h: artBox.height },
      fillX: Math.abs(box(hero).width - cardBox.width) <= 2,
      fillY: Math.abs(box(hero).height - cardBox.height) <= 2,
      title: title.textContent.trim(),
      titleLines: titleBox.height / parseFloat(titleStyle.lineHeight),
      date: date.textContent.replace(/\s+/g, " ").trim(),
      dateTop: dateBox.top,
      reminderTop: reminderBox.top,
      reminderRight: cardBox.right - reminderBox.right,
      reminderHeight: reminderBox.height,
      aligned: Math.abs((dateBox.top + dateBox.bottom) / 2 - (reminderBox.top + reminderBox.bottom) / 2) <= 10,
      overflow: card.scrollWidth > card.clientWidth + 1
    };
  });
}

(async () => {
  const server = await serveHomeScreen(() => process.cwd());
  const browser = await engine.launch(engineName === "chromium"
    ? { executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }
    : {});
  try {
    const context = await browser.newContext({
      ...(width >= 1024 ? {} : devices[engineName === "webkit" ? "iPhone 13" : "Pixel 7"]),
      viewport: { width, height: width >= 1024 ? 900 : 844 },
      serviceWorkers: "block",
      reducedMotion: "reduce"
    });
    await useLocalLibrary(context, "Coming Soon banner QA");
    await context.route(url => url.origin !== new URL(server.base).origin, route => {
      const host = new URL(route.request().url()).hostname;
      if (host === "raw.githubusercontent.com" || host === "images.ctfassets.net") return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-12-23T17:00:00Z"));
    await page.goto(server.base + "#/home", { waitUntil: "domcontentloaded" });
    const banner = page.locator(".home-coming .home-coming-banner");
    await banner.waitFor();
    await banner.locator("img").evaluate(img => img.decode());
    await page.locator(".home-coming").getByRole("heading", { name: "Coming Soon" }).waitFor();
    assert.equal(await page.locator(".home-coming > .vh2 a").innerText(), "View New Releases");
    const first = await measureBanner(page);
    assert.equal(first.id, "expansion:nau");
    assert.match(first.src, /nau-salinae-1920\.webp|NAU_Salinae|1920/);
    assert.ok(first.naturalWidth >= 1200, "Home banner must use high-resolution set art: " + JSON.stringify(first));
    assert.equal(first.fit, "cover");
    assert.ok(first.fillX && first.fillY, "artwork fills the rounded card: " + JSON.stringify(first));
    assert.ok(Math.abs(first.art.h-first.preferredHeight)<=2, "Home upcoming feature keeps its compact ratio and minimum content height: " + JSON.stringify(first));
    assert.equal(first.title, "Nauctis: The Sunken Realm");
    if (width >= 390) assert.ok(first.titleLines <= 1.35, "set name stays on one line when it fits: " + JSON.stringify(first));
    assert.match(first.date, /Feb 5, 2027/);
    assert.match(first.date, /days away/);
    assert.ok(first.aligned, "reminder aligns with the date row: " + JSON.stringify(first));
    assert.ok(first.dateTop + 8 < first.reminderTop + first.reminderHeight, "date and reminder share the lower banner row");
    assert.ok(first.reminderHeight >= 44 && first.reminderRight >= 6 && !first.overflow, JSON.stringify(first));
    if (process.env.EVERCRAFT_HOME_COMING_SHOT) {
      await page.locator(".home-coming").evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.screenshot({ path: process.env.EVERCRAFT_HOME_COMING_SHOT, scale: "css" });
    }
    const reminder = banner.getByRole("checkbox", { name: /Remind me at release/ });
    await reminder.check();
    assert.equal(await reminder.isChecked(), true);
    await reminder.uncheck();

    await page.clock.setFixedTime(new Date("2027-02-06T17:00:00Z"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator('.home-coming .home-coming-banner[data-release-id="expansion:mdd"]').waitFor();
    await page.waitForFunction(() => {
      const img = document.querySelector(".home-coming .home-coming-banner img");
      return img && img.naturalWidth >= 1200;
    });
    await page.locator(".home-coming .home-coming-banner img").evaluate(img => img.decode());
    const next = await measureBanner(page);
    assert.equal(next.id, "expansion:mdd");
    assert.match(next.title, /Darkhold Destiny/);
    assert.equal(await page.locator('.home-coming time[datetime="2027-02-05"]').count(), 0);
    assert.ok(next.naturalWidth >= 1200, "the next upcoming set keeps high-resolution art: " + JSON.stringify(next));
    assert.equal(next.fit, "cover");
    assert.ok(next.fillX && next.fillY, "the next upcoming set uses the same full-bleed banner: " + JSON.stringify(next));
    assert.doesNotMatch(next.src, /nau-salinae|upcoming\/|thumb|mdd-gargantos/i);
    if (/mdd-darkhold/.test(next.src)) {
      assert.match(next.crop, /^22,78,1\.72$/, "Darkhold fallback lifts the dragon above the title: " + JSON.stringify(next));
    } else {
      assert.match(next.src, /MDD-8007|images\.ctfassets\.net/, "next set prefers the official high-resolution illustration: " + JSON.stringify(next));
      assert.match(next.crop, /^50,37,1$/, "official Darkhold illustration keeps its reviewed focal crop: " + JSON.stringify(next));
    }
    if (process.env.EVERCRAFT_HOME_COMING_SHOT) {
      await page.locator(".home-coming").evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.screenshot({ path: process.env.EVERCRAFT_HOME_COMING_SHOT.replace(/\.png$/, "-next-set.png"), scale: "css" });
    }
    await page.clock.setFixedTime(new Date("2027-04-10T17:00:00Z"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator('.home-coming .home-coming-banner[data-release-id="expansion:kamigawa-titanbreach"]').waitFor();
    await page.locator(".home-coming .home-coming-banner img").evaluate(img => img.decode());
    const later = await measureBanner(page);
    assert.equal(later.id, "expansion:kamigawa-titanbreach");
    assert.ok(later.naturalWidth >= 1200, "later upcoming sets keep high-resolution art: " + JSON.stringify(later));
    assert.ok(later.fillX && later.fillY, "later upcoming sets keep the full-bleed banner: " + JSON.stringify(later));
    assert.match(later.crop, /^\d+,\d+,1/, "later sets receive a Home crop rather than a hardcoded Nauctis frame: " + JSON.stringify(later));
    assert.deepEqual(errors, []);
    console.log((engineName === "webkit" ? "WebKit" : "Chromium") + " " + width + "px Home Coming Soon full-bleed banner PASS");
    await context.close();
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
