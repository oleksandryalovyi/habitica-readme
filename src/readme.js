import path from "path";
import Humanize from "humanize-plus";

const OPEN = "<!-- HABITICA:START -->";
const CLOSE = "<!-- HABITICA:END -->";

export function renderContent({ stats, avatarSrc, avatarSize }) {
  const parts = [];

  if (avatarSrc) {
    parts.push(
      `<img src="${avatarSrc}" width="${avatarSize}" alt="My Habitica avatar" />`,
    );
  }

  if (stats) {
    parts.push(
      [
        `🎯  Completed **${stats.today}** tasks today`,
        `📅  Completed **${stats.week}** tasks in the last 7 days`,
        `⭐  Completed **${Humanize.intComma(stats.month)}** tasks in the last 30 days`,
      ].join("  \n"),
    );
  }

  return parts.join("\n\n");
}

export function buildReadme(prev, content) {
  const start = prev.indexOf(OPEN);
  const end = prev.indexOf(CLOSE, start + 1);
  if (start === -1 || end === -1) {
    throw new Error(`Cannot find the comment tags in the README:\n${OPEN}\n${CLOSE}`);
  }
  return `${prev.slice(0, start + OPEN.length)}\n${content}\n${prev.slice(end)}`;
}

/** Path of the avatar file as the README should reference it. */
export function relativeSrc(readmePath, avatarPath) {
  return path
    .relative(path.dirname(readmePath), avatarPath)
    .split(path.sep)
    .join("/");
}
