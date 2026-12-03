import { test } from "node:test";
import assert from "node:assert/strict";
import { needsDailies, parseStatNames, renderStats } from "../src/stats.js";
import { buildReadme, relativeSrc, renderContent } from "../src/readme.js";
import { getLayers } from "../src/avatar.js";

const NOW = new Date("2026-12-03T10:00:00Z");
const user = {
  stats: { lvl: 28, class: "wizard" },
  flags: { classSelected: true },
  achievements: { perfect: 31 },
  auth: { timestamps: { created: "2026-11-03T10:00:00Z" } },
  loginIncentives: 190,
  items: { pets: { "Wolf-Base": 5, "Fox-Red": -1, "Bear-Base": 0 }, mounts: { "Wolf-Base": true, "Fox-Red": null } },
};
const dailies = [
  { isDue: true, completed: true, streak: 3 },
  { isDue: true, completed: false, streak: 42 },
  { isDue: false, completed: false, streak: 7 },
];
const render = (names, u = user, d = dailies) => renderStats(names, { user: u, dailies: d, now: NOW });

test("today counts only dailies that are due", () => {
  assert.deepEqual(render(["today"]), ["🎯  Today: **1** of **2** dailies done"]);
  assert.deepEqual(render(["today"], user, [{ isDue: false, completed: false }]), [
    "🎯  No dailies due today",
  ]);
});

test("streak, perfect, level, days, checkins, pets, mounts", () => {
  assert.deepEqual(render(["streak"]), ["🔥  Best daily streak: **42 days**"]);
  assert.deepEqual(render(["streak"], user, [{ streak: 1 }]), ["🔥  Best daily streak: **1 day**"]);
  assert.deepEqual(render(["perfect"]), ["🏆  Perfect days: **31**"]);
  assert.deepEqual(render(["level"]), ["⚔️  Level **28** Mage"]);
  assert.deepEqual(render(["days"]), ["📅  Playing for **30 days**"]);
  assert.deepEqual(render(["checkins"]), ["✅  Check-ins: **190**"]);
  assert.deepEqual(render(["pets"]), ["🐾  Pets collected: **2**"]);
  assert.deepEqual(render(["mounts"]), ["🐴  Mounts collected: **1**"]);
});

test("level omits the class until one is selected", () => {
  const noClass = { ...user, flags: { classSelected: false } };
  assert.deepEqual(render(["level"], noClass), ["⚔️  Level **28**"]);
});

test("missing data degrades gracefully", () => {
  assert.deepEqual(render(["perfect", "level", "checkins"], {}), [
    "🏆  Perfect days: **0**",
    "⚔️  Level **1**",
    "✅  Check-ins: **0**",
  ]);
  assert.deepEqual(render(["days"], {}), []);
});

test("parseStatNames normalises input and rejects unknown names", () => {
  assert.deepEqual(parseStatNames(" Today, streak ,today"), ["today", "streak"]);
  assert.deepEqual(parseStatNames(""), []);
  assert.throws(() => parseStatNames("today,bogus"), /bogus/);
  assert.equal(needsDailies(["level"]), false);
  assert.equal(needsDailies(["level", "streak"]), true);
});

test("buildReadme replaces only the marked block", () => {
  const prev = "a\n<!-- HABITICA:START -->\nold\n<!-- HABITICA:END -->\nb\n";
  const once = buildReadme(prev, "new");
  assert.equal(once, "a\n<!-- HABITICA:START -->\nnew\n<!-- HABITICA:END -->\nb\n");
  assert.equal(buildReadme(once, "new"), once);
  assert.throws(() => buildReadme("no markers", "x"), /comment tags/);
});

test("renderContent and relativeSrc", () => {
  const out = renderContent({
    statLines: ["a", "b"],
    avatarSrc: relativeSrc("./README.md", "./habitica-avatar.svg"),
    avatarSize: 120,
  });
  assert.match(out, /<img src="habitica-avatar\.svg" width="120"/);
  assert.match(out, /a {2}\nb$/);
  assert.equal(renderContent({ statLines: [] }), "");
  assert.equal(relativeSrc("docs/README.md", "img/a.svg"), "../img/a.svg");
});

test("getLayers follows Habitica's order and hides the body under visual buffs", () => {
  const u = {
    stats: { class: "warrior", buffs: {} },
    preferences: { size: "slim", skin: "x", shirt: "black", chair: "none", hair: { color: "red", base: 1, flower: 0 } },
    items: { gear: { equipped: { armor: "armor_base_0", weapon: "weapon_warrior_1" } } },
  };
  const names = getLayers(u).map((l) => l.name);
  assert.ok(names.indexOf("skin_x") < names.indexOf("slim_armor_base_0"));
  assert.equal(names.at(-1), "weapon_warrior_1");

  u.stats.buffs.spookySparkles = true;
  const buffed = getLayers(u).map((l) => l.name);
  assert.ok(buffed.includes("ghost"));
  assert.ok(!buffed.includes("skin_x"));
});
