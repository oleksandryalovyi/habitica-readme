import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateStats } from "../src/stats.js";
import { buildReadme, relativeSrc, renderContent } from "../src/readme.js";
import { getLayers } from "../src/avatar.js";

const NOW = new Date("2026-12-03T10:00:00Z");
const daysAgo = (n) => new Date(NOW.getTime() - n * 86400000).toISOString();

test("calculateStats counts per window and ignores missed dailies", () => {
  const dailies = [
    {
      completed: true,
      history: [
        { date: daysAgo(1), completed: true },
        { date: daysAgo(2), completed: false },
        { date: daysAgo(20), completed: true },
        { date: daysAgo(40), completed: true },
      ],
    },
    { completed: false, history: [] },
  ];
  const todos = [{ dateCompleted: daysAgo(0.1) }, { dateCompleted: daysAgo(3) }];
  assert.deepEqual(calculateStats(dailies, todos, {}, NOW), {
    today: 2, // 1 completed daily + 1 to-do done today
    week: 3, // daily 1d ago + two to-dos
    month: 4, // + daily 20d ago
    todosTruncated: false,
  });
});

test("calculateStats respects the player's timezone for 'today'", () => {
  // 23:30 UTC on Dec 2 is already Dec 3 for a player at UTC+2 (offset -120).
  const todos = [{ dateCompleted: "2026-12-02T23:30:00Z" }];
  const now = new Date("2026-12-03T05:00:00Z");
  assert.equal(calculateStats([], todos, { timezoneOffset: -120 }, now).today, 1);
  assert.equal(calculateStats([], todos, { timezoneOffset: 0 }, now).today, 0);
});

test("calculateStats flags a possibly truncated to-do list", () => {
  const todos = Array.from({ length: 30 }, () => ({ dateCompleted: daysAgo(5) }));
  assert.equal(calculateStats([], todos, {}, NOW).todosTruncated, true);
});

test("buildReadme replaces only the marked block", () => {
  const prev = "a\n<!-- HABITICA:START -->\nold\n<!-- HABITICA:END -->\nb\n";
  assert.equal(
    buildReadme(prev, "new"),
    "a\n<!-- HABITICA:START -->\nnew\n<!-- HABITICA:END -->\nb\n",
  );
  assert.equal(buildReadme(buildReadme(prev, "new"), "new"), buildReadme(prev, "new"));
});

test("buildReadme throws when markers are missing", () => {
  assert.throws(() => buildReadme("no markers", "x"), /comment tags/);
});

test("renderContent and relativeSrc", () => {
  const out = renderContent({
    stats: { today: 1, week: 2, month: 1234 },
    avatarSrc: relativeSrc("./README.md", "./habitica-avatar.svg"),
    avatarSize: 120,
  });
  assert.match(out, /<img src="habitica-avatar\.svg" width="120"/);
  assert.match(out, /\*\*1,234\*\*/);
  assert.equal(relativeSrc("docs/README.md", "img/a.svg"), "../img/a.svg");
});

test("getLayers follows Habitica's order and hides the body under visual buffs", () => {
  const user = {
    stats: { class: "warrior", buffs: {} },
    preferences: { size: "slim", skin: "x", shirt: "black", chair: "none", hair: { color: "red", base: 1, flower: 0 } },
    items: { gear: { equipped: { armor: "armor_base_0", weapon: "weapon_warrior_1" } } },
  };
  const names = getLayers(user).map((l) => l.name);
  assert.ok(names.indexOf("skin_x") < names.indexOf("slim_armor_base_0"));
  assert.equal(names.at(-1), "weapon_warrior_1");

  user.stats.buffs.spookySparkles = true;
  const buffed = getLayers(user).map((l) => l.name);
  assert.ok(buffed.includes("ghost"));
  assert.ok(!buffed.includes("skin_x"));
});
