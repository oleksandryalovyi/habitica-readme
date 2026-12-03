import * as core from "@actions/core";
import { exec } from "@actions/exec";
import fs from "fs";
import { renderAvatarSvg } from "./avatar.js";
import { createClient } from "./habitica.js";
import { calculateStats } from "./stats.js";
import { buildReadme, relativeSrc, renderContent } from "./readme.js";
import { commitAndPush, hasChanges } from "./git.js";

function readInputs() {
  const avatarSize = Number(core.getInput("AVATAR_SIZE") || 140);
  if (!Number.isFinite(avatarSize) || avatarSize <= 0) {
    throw new Error(
      `AVATAR_SIZE must be a positive number, got "${core.getInput("AVATAR_SIZE")}"`,
    );
  }
  return {
    userId: core.getInput("HABITICA_USER_ID", { required: true }),
    token: core.getInput("HABITICA_TOKEN", { required: true }),
    githubToken: core.getInput("GITHUB_TOKEN") || process.env.GITHUB_TOKEN,
    readmePath: core.getInput("README_PATH") || "./README.md",
    commitMessage:
      core.getInput("COMMIT_MESSAGE") ||
      "chore: update habitica stats in README",
    committerName: core.getInput("COMMITTER_NAME") || "github-actions[bot]",
    committerEmail:
      core.getInput("COMMITTER_EMAIL") ||
      "41898282+github-actions[bot]@users.noreply.github.com",
    showStats: core.getBooleanInput("SHOW_STATS"),
    showAvatar: core.getBooleanInput("SHOW_AVATAR"),
    avatarSize,
    avatarPath: core.getInput("AVATAR_PATH") || "./habitica-avatar.svg",
    avatarBackground: core.getBooleanInput("AVATAR_BACKGROUND"),
    avatarPetMount: core.getBooleanInput("AVATAR_PET_MOUNT"),
  };
}

async function main() {
  const cfg = readInputs();
  if (!cfg.showStats && !cfg.showAvatar) {
    core.info("Both SHOW_STATS and SHOW_AVATAR are false, nothing to do");
    return;
  }

  await exec("git", ["pull"]);

  const habitica = createClient({ userId: cfg.userId, token: cfg.token });
  const user = await habitica.getUser();

  let stats = null;
  if (cfg.showStats) {
    const dailies = await habitica.getDailies();
    const todos = await habitica.getCompletedTodos();

    stats = calculateStats(dailies, todos, user.preferences);
    core.info(
      `Habitica dailies: ${dailies.length}, completed todos: ${todos.length}`,
    );
    core.info(`Habitica stats: ${JSON.stringify(stats)}`);

    if (stats.todosTruncated) {
      core.warning(
        "Habitica returns only the 30 most recent completed to-dos, so the 30-day count may be too low.",
      );
    }
    core.info(JSON.stringify(stats));
  }

  let avatarSaved = false;
  if (cfg.showAvatar) {
    const svg = await renderAvatarSvg(user, {
      showBackground: cfg.avatarBackground,
      showPetMount: cfg.avatarPetMount,
    });
    if (svg) {
      fs.writeFileSync(cfg.avatarPath, svg);
      avatarSaved = true;
    } else {
      core.warning("Could not load any avatar sprites, skipping avatar");
    }
  }

  const prev = fs.readFileSync(cfg.readmePath, "utf8");
  const content = renderContent({
    stats,
    avatarSrc: avatarSaved ? relativeSrc(cfg.readmePath, cfg.avatarPath) : null,
    avatarSize: cfg.avatarSize,
  });
  const next = buildReadme(prev, content);
  if (next !== prev) fs.writeFileSync(cfg.readmePath, next);

  const files = [cfg.readmePath, ...(avatarSaved ? [cfg.avatarPath] : [])];
  if (!(await hasChanges(files))) {
    core.info("No change detected, skipping");
    return;
  }

  if (process.env.TEST_MODE) {
    core.info("TEST_MODE is set, not committing");
    return;
  }
  await commitAndPush({
    files,
    message: cfg.commitMessage,
    name: cfg.committerName,
    email: cfg.committerEmail,
    token: cfg.githubToken,
  });
  core.info("README updated successfully.");
}

main().catch((err) => core.setFailed(err.message));
