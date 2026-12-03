import * as core from "@actions/core";
import { exec } from "@actions/exec";
import fs from "fs";
import { renderAvatarSvg } from "./avatar.js";
import { createClient } from "./habitica.js";
import { needsDailies, parseStatNames, renderStats } from "./stats.js";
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
    stats: parseStatNames(core.getInput("STATS")),
    showAvatar: core.getBooleanInput("SHOW_AVATAR"),
    avatarSize,
    avatarPath: core.getInput("AVATAR_PATH") || "./habitica-avatar.svg",
    avatarBackground: core.getBooleanInput("AVATAR_BACKGROUND"),
    avatarPetMount: core.getBooleanInput("AVATAR_PET_MOUNT"),
  };
}

async function main() {
  const cfg = readInputs();
  if (cfg.stats.length === 0 && !cfg.showAvatar) {
    core.info("STATS is empty and SHOW_AVATAR is false, nothing to do");
    return;
  }

  await exec("git", ["pull"]);

  const habitica = createClient({ userId: cfg.userId, token: cfg.token });
  const user = await habitica.getUser();

  const dailies = needsDailies(cfg.stats) ? await habitica.getDailies() : [];
  const statLines = renderStats(cfg.stats, { user, dailies });
  core.info(statLines.join("\n"));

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
    statLines,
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
