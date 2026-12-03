const DAY_MS = 24 * 60 * 60 * 1000;

// Habitica's "day" depends on the player's timezone and custom day start.
function dayKey(date, { timezoneOffset = 0, dayStart = 0 }) {
  // timezoneOffset is minutes behind UTC (JS getTimezoneOffset convention).
  const shifted = new Date(
    new Date(date).getTime() - timezoneOffset * 60000 - dayStart * 3600000,
  );
  return shifted.toISOString().slice(0, 10);
}

/**
 * @param dailies tasks from `type=dailys`
 * @param todos   tasks from `type=completedTodos` (capped at 30 by Habitica)
 * @param prefs   `user.preferences`
 */
export function calculateStats(dailies, todos, prefs = {}, now = new Date()) {
  const weekAgo = now.getTime() - 7 * DAY_MS;
  const monthAgo = now.getTime() - 30 * DAY_MS;
  const today = dayKey(now, prefs);

  // History entries are written when a Daily is scored or missed at cron;
  // misses are flagged `completed: false`.
  const dailyCompletions = (since) =>
    dailies.reduce(
      (sum, task) =>
        sum +
        (task.history || []).filter(
          (e) => e.completed !== false && new Date(e.date).getTime() >= since,
        ).length,
      0,
    );

  const todosSince = (since) =>
    todos.filter((t) => new Date(t.dateCompleted).getTime() >= since).length;

  const doneToday =
    dailies.filter((d) => d.completed).length +
    todos.filter((t) => dayKey(t.dateCompleted, prefs) === today).length;

  const oldestTodo = todos.reduce(
    (min, t) => Math.min(min, new Date(t.dateCompleted).getTime()),
    Infinity,
  );

  return {
    today: doneToday,
    week: dailyCompletions(weekAgo) + todosSince(weekAgo),
    month: dailyCompletions(monthAgo) + todosSince(monthAgo),
    // True when the 30-to-do cap may have hidden to-dos inside the 30-day window.
    todosTruncated: todos.length >= 30 && oldestTodo >= monthAgo,
  };
}
