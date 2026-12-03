const DAY_MS = 24 * 60 * 60 * 1000;

const CLASS_NAMES = {
  warrior: "Warrior",
  rogue: "Rogue",
  wizard: "Mage", // Habitica's key is "wizard", the in-game name is "Mage"
  healer: "Healer",
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const countTruthy = (obj) => Object.values(obj || {}).filter(Boolean).length;

/**
 * Every stat is a function of the `GET /user` response and the user's dailies.
 * `needsDailies` tells the caller whether the dailies request can be skipped.
 */
export const STATS = {
  today: {
    emoji: "🎯",
    needsDailies: true,
    render({ dailies }) {
      const due = dailies.filter((d) => d.isDue);
      if (due.length === 0) return "No dailies due today";
      const done = due.filter((d) => d.completed).length;
      return `Today: **${done}** of **${due.length}** dailies done`;
    },
  },
  streak: {
    emoji: "🔥",
    needsDailies: true,
    render({ dailies }) {
      const best = Math.max(0, ...dailies.map((d) => d.streak || 0));
      return `Best daily streak: **${plural(best, "day")}**`;
    },
  },
  perfect: {
    emoji: "🏆",
    render({ user }) {
      return `Perfect days: **${user.achievements?.perfect ?? 0}**`;
    },
  },
  level: {
    emoji: "⚔️",
    render({ user }) {
      const lvl = user.stats?.lvl ?? 1;
      const klass = user.flags?.classSelected && CLASS_NAMES[user.stats?.class];
      return `Level **${lvl}**${klass ? ` ${klass}` : ""}`;
    },
  },
  days: {
    emoji: "📅",
    render({ user, now }) {
      const created = new Date(user.auth?.timestamps?.created);
      const days = Math.max(0, Math.floor((now - created) / DAY_MS));
      return Number.isNaN(days) ? null : `Playing for **${plural(days, "day")}**`;
    },
  },
  checkins: {
    emoji: "✅",
    render({ user }) {
      return `Check-ins: **${user.loginIncentives ?? 0}**`;
    },
  },
  pets: {
    emoji: "🐾",
    render({ user }) {
      return `Pets collected: **${countTruthy(user.items?.pets)}**`;
    },
  },
  mounts: {
    emoji: "🐴",
    render({ user }) {
      return `Mounts collected: **${countTruthy(user.items?.mounts)}**`;
    },
  },
};

/** Parses "today, streak" into ["today", "streak"]; throws on unknown names. */
export function parseStatNames(input) {
  const names = input
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const unknown = names.filter((n) => !STATS[n]);
  if (unknown.length > 0) {
    throw new Error(
      `Unknown STATS value(s): ${unknown.join(", ")}. Available: ${Object.keys(STATS).join(", ")}`,
    );
  }
  return [...new Set(names)];
}

export const needsDailies = (names) => names.some((n) => STATS[n].needsDailies);

/** Returns the rendered lines (emoji + text) for the chosen stats. */
export function renderStats(names, { user, dailies = [], now = new Date() }) {
  return names
    .map((name) => {
      const text = STATS[name].render({ user, dailies, now });
      return text && `${STATS[name].emoji}  ${text}`;
    })
    .filter(Boolean);
}
