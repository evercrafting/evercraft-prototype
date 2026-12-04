const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8332/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const width of [320, 390, 430]) {
      const context = await browser.newContext({
        ...devices["iPhone 13"], viewport: { width, height: 844 }, serviceWorkers: "block", timezoneId: "America/Chicago",
      });
      await context.addInitScript(() => { localStorage.ec5 ||= JSON.stringify({ session: { name: "QA" } }); });
      await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.clock.setFixedTime(new Date("2026-12-03T20:00:00Z"));
      await page.goto(base + "#/new/previews");

      const reminders = page.locator(".fitem-row > .release-reminder");
      await reminders.first().waitFor();
      const layouts = await reminders.evaluateAll(labels => labels.map(label => {
        const row = label.parentElement;
        const rect = node => node.getBoundingClientRect();
        const [tile, art, details, title, meta, badge, reminder, text, checkbox] = [
          row, row.querySelector(".fr-th"), row.querySelector(".frow"), row.querySelector(".fr-t b"),
          row.querySelector(".fr-t small"), row.querySelector(".preview-at-end"), label,
          label.querySelector("span"), label.querySelector("input"),
        ].map(rect);
        return {
          name: row.querySelector(".fr-t b").textContent,
          sectionsSeparate: reminder.top >= Math.max(art.bottom, details.bottom),
          textFits: title.top >= details.top - 1 && meta.bottom <= details.bottom + 1 &&
            Math.max(title.right, meta.right) <= badge.left,
          reminderFits: reminder.height >= 44 && text.bottom <= reminder.bottom &&
            reminder.right - checkbox.right <= 5 && reminder.right >= checkbox.right &&
            Math.abs((checkbox.top+checkbox.bottom)-(reminder.top+reminder.bottom)) <= 2 && reminder.bottom <= tile.bottom,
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
      await reminders.first().getByText("Remind me at release",{exact:true}).tap();
      assert.equal(await toggle.isChecked(),true);
      await reminders.first().getByText("Saved for this inbox",{exact:true}).waitFor();
      await page.reload();
      assert.equal(await toggle.isChecked(), true);
      await toggle.uncheck();
      await reminders.first().getByText("Notification inbox",{exact:true}).waitFor();
      assert.deepEqual(errors, []);
      console.log(width + "px: " + layouts.length + " preview rows fit, open, and retain their reminder controls.");
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
