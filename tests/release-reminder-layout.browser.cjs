const assert = require("node:assert/strict");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8332/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const width of [320, 390, 430]) {
      const context = await browser.newContext({
        ...devices["iPhone 13"], viewport: { width, height: 844 }, serviceWorkers: "block", timezoneId: "America/Chicago",
      });
      await useLocalLibrary(context,"Reminder QA");
      await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.clock.setFixedTime(new Date("2026-12-13T20:00:00Z"));
      await page.goto(base + "#/new/previews");

      const reminders = page.locator(".fitem-row > .release-reminder");
      await reminders.first().waitFor();
      const layouts = await reminders.evaluateAll(labels => labels.map(label => {
        const row = label.parentElement;
        const rect = node => node.getBoundingClientRect();
        const [tile, art, details, title, meta, reminder, checkbox] = [
          row, row.querySelector(".fr-th"), row.querySelector(".frow"), row.querySelector(".fr-t b"), row.querySelector(".fr-t small"),
          label, label.querySelector("input"),
        ].map(rect);
        return {
          name: row.querySelector(".fr-t b").textContent,
          sectionsSeparate: art.right <= details.left && details.right <= reminder.left,
          textFits: title.top >= details.top-1 && meta.bottom <= details.bottom+1 &&
            Math.max(title.right,meta.right) <= reminder.left,
          reminderFits: reminder.width >=44 && reminder.height>=44 &&
            checkbox.width>=44 && checkbox.height>=44 && reminder.right <= tile.right,
        };
      }));
      assert.ok(layouts.length > 1);
      for (const layout of layouts) assert.ok(layout.sectionsSeparate && layout.textFits && layout.reminderFits, JSON.stringify(layout));

      const row = reminders.first().locator("..");
      const card = row.locator(".frow");
      await card.tap();
      await page.locator(".cdsheet").waitFor();
      await page.locator(".cdsheet").getByRole("button", { name: /Close/ }).first().tap();
      const toggle = reminders.first().getByRole("checkbox");
      await toggle.tap();
      assert.equal(await toggle.isChecked(),true);
      assert.match(await reminders.first().textContent(), /Saved for this inbox/);
      await page.reload();
      assert.equal(await toggle.isChecked(), true);
      await toggle.uncheck();
      assert.match(await reminders.first().textContent(), /Remind me/);
      assert.deepEqual(errors, []);
      console.log(width + "px: " + layouts.length + " preview rows fit, open, and retain their reminder controls.");
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
