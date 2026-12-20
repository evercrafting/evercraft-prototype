import test from "node:test";
import assert from "node:assert/strict";
import { screenProblems } from "../scripts/live-monitor/visual.mjs";

const profile = { id: "profile", hash: "#/profile", expect: /Edit Profile/i };
const rendered = { len: 29, text: "Profile Player Edit Profile", overflow: 0, broken: [], hash: "#/profile", profileRendered: true };
test("a correctly rendered 29-character guest profile is not blank", () => {
  assert.deepEqual(screenProblems(profile, rendered), []);
});
test("text without visible Profile controls cannot pass regardless of length", () => {
  assert.match(screenProblems(profile, { ...rendered, len: 200, profileRendered: false }).join(), /not visible/);
  const blank = screenProblems(profile, { ...rendered, len: 7, text: "Profile", profileRendered: false });
  assert(blank.some(problem => problem.includes("expected content")));
  assert(blank.some(problem => problem.includes("nearly blank")));
});
test("Profile edit, horizontal overflow and broken artwork still fail", () => {
  const issues = screenProblems(profile, { ...rendered, hash: "#/profile/edit", overflow: 8, broken: ["/avatar.webp"] });
  assert.equal(issues.length, 3);
  assert(issues.some(problem => problem.includes("route is")));
  assert(issues.some(problem => problem.includes("overflow")));
  assert(issues.some(problem => problem.includes("broken visible")));
});
test("other routes still require adequate content even with Profile controls", () => {
  const home = { id: "home", hash: "#/home", expect: /Home/i };
  assert.deepEqual(screenProblems(home, { ...rendered, len: 4, text: "Home", hash: "#/home" }), ["screen nearly blank (4 chars)"]);
});
