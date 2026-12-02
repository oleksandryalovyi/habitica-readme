import * as core from "@actions/core";
import { exec } from "@actions/exec";
import Humanize from "humanize-plus";
import fs from "fs";
import os from "os";
import path from "path";
import { renderAvatarSvg } from "./avatar.js";

const HABITICA_USER_ID = core.getInput("HABITICA_USER_ID", { required: true });
const HABITICA_TOKEN = core.getInput("HABITICA_TOKEN", { required: true });
const GITHUB_TOKEN = core.getInput("GITHUB_TOKEN") || process.env.GITHUB_TOKEN;
const README_PATH = core.getInput("README_PATH") || "./README.md";
const COMMIT_MESSAGE =
  core.getInput("COMMIT_MESSAGE") || "chore: update habitica stats in README";
const COMMITTER_NAME = core.getInput("COMMITTER_NAME") || "github-actions[bot]";
const COMMITTER_EMAIL =
  core.getInput("COMMITTER_EMAIL") ||
  "41898282+github-actions[bot]@users.noreply.github.com";
const SHOW_STATS = core.getBooleanInput("SHOW_STATS");
const SHOW_AVATAR = core.getBooleanInput("SHOW_AVATAR");
const AVATAR_SIZE = Number(core.getInput("AVATAR_SIZE")) || 140;
const AVATAR_PATH = core.getInput("AVATAR_PATH") || "./habitica-avatar.svg";
const AVATAR_BACKGROUND = core.getBooleanInput("AVATAR_BACKGROUND");
const AVATAR_PET_MOUNT = core.getBooleanInput("AVATAR_PET_MOUNT");

core.setSecret(HABITICA_TOKEN);

const habiticaHeaders = {
  "x-client": `${HABITICA_USER_ID}-habitica-readme`,
  "x-api-key": HABITICA_TOKEN,
  "x-api-user": HABITICA_USER_ID,
};

async function habiticaGet(path) {
  const res = await fetch(`https://habitica.com/api/v3${path}`, {
    headers: habiticaHeaders,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.success) {
    throw new Error(
      `Habitica API ${path} failed: ${res.status} ${body.message || ""}`.trim(),
    );
  }
  return body.data;
}

async function fetchHabiticaData() {
  const [dailies, todos] = await Promise.all([
    habiticaGet("/tasks/user?type=dailys"),
    habiticaGet("/tasks/user?type=completedTodos"),
  ]);
  return { dailies, todos };
}

function calculateStats(dailies, todos) {
  const now = new Date();
  const weekAgo = new Date(now);
  const monthAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);
  monthAgo.setDate(now.getDate() - 30);

  const countHistory = (since) =>
    dailies.reduce(
      (sum, task) =>
        sum +
        (task.history || []).filter(
          (entry) => new Date(entry.date) >= since && entry.value > 0,
        ).length,
      0,
    );

  const completedDailiesToday = dailies.filter((d) => d.completed).length;
  const todayStr = now.toDateString();
  const todosToday = todos.filter(
    (t) => new Date(t.dateCompleted).toDateString() === todayStr,
  ).length;
  const todosWeek = todos.filter(
    (t) => new Date(t.dateCompleted) >= weekAgo,
  ).length;

  return {
    today: completedDailiesToday + todosToday,
    week: countHistory(weekAgo) + todosWeek,
    // Habitica returns only the most recent completed todos (last 30 days)
    month: countHistory(monthAgo) + todos.length,
  };
}

function renderContent(stats, avatarSaved) {
  const parts = [];

  if (avatarSaved) {
    const src = path
      .relative(path.dirname(README_PATH), AVATAR_PATH)
      .split(path.sep)
      .join("/");
    parts.push(
      `<p align="center"><img src="${src}" width="${AVATAR_SIZE}" alt="Habitica avatar" /></p>`,
    );
  }

  if (SHOW_STATS) {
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

function buildReadme(prev, content) {
  const open = "<!-- HABITICA:START -->";
  const close = "<!-- HABITICA:END -->";
  const start = prev.indexOf(open);
  const end = prev.indexOf(close, start + 1);
  if (start === -1 || end === -1) {
    throw new Error(
      `Cannot find the comment tags in ${README_PATH}:\n${open}\n${close}`,
    );
  }
  return `${prev.slice(0, start + open.length)}\n${content}\n${prev.slice(end)}`;
}

async function buildAvatar() {
  const user = await habiticaGet("/user");
  const svg = await renderAvatarSvg(user, {
    showBackground: AVATAR_BACKGROUND,
    showPetMount: AVATAR_PET_MOUNT,
  });
  if (!svg) {
    core.warning("Could not load any avatar sprites, skipping avatar");
    return false;
  }
  fs.writeFileSync(AVATAR_PATH, svg);
  return true;
}

async function commitReadme(files) {
  if (!GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN is not set");
  }
  await exec("git", ["config", "--global", "user.email", COMMITTER_EMAIL]);
  await exec("git", ["config", "--global", "user.name", COMMITTER_NAME]);
  await exec("git", ["config", "--global", "credential.helper", "store"]);

  const credentialsFile = `${os.homedir()}/.git-credentials`;
  fs.writeFileSync(
    credentialsFile,
    `https://x-access-token:${GITHUB_TOKEN}@github.com\n`,
    { mode: 0o600 },
  );
  try {
    await exec("git", ["add", ...files]);
    await exec("git", ["commit", "-m", COMMIT_MESSAGE]);
    await exec("git", ["push"]);
  } finally {
    fs.unlinkSync(credentialsFile);
  }
}

async function main() {
  if (!SHOW_STATS && !SHOW_AVATAR) {
    core.info("Both SHOW_STATS and SHOW_AVATAR are false, nothing to do");
    return;
  }

  await exec("git", ["pull"]);

  let stats = null;
  if (SHOW_STATS) {
    const { dailies, todos } = await fetchHabiticaData();
    stats = calculateStats(dailies, todos);
    core.info(JSON.stringify(stats));
  }

  const avatarSaved = SHOW_AVATAR ? await buildAvatar() : false;

  const prev = fs.readFileSync(README_PATH, "utf8");
  const next = buildReadme(prev, renderContent(stats, avatarSaved));
  if (next !== prev) {
    fs.writeFileSync(README_PATH, next);
    core.info(`Writing to ${README_PATH}`);
  }

  // `git status` covers both the README and a regenerated avatar file.
  let porcelain = "";
  const files = [README_PATH, ...(avatarSaved ? [AVATAR_PATH] : [])];
  await exec("git", ["status", "--porcelain", "--", ...files], {
    listeners: { stdout: (d) => (porcelain += d.toString()) },
  });
  if (!porcelain.trim()) {
    core.info("No change detected, skipping");
    return;
  }

  if (!process.env.TEST_MODE) {
    await commitReadme(files);
    core.info("Readme updated successfully.");
  }
}

main().catch((err) => {
  core.setFailed(err.message);
});
