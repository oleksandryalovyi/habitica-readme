import * as core from "@actions/core";

// Habitica's third-party tool rules require X-Client to be
// "<tool author's Habitica User ID>-<tool name>". It identifies this tool, not
// the player using it, so it is a constant and not an input.
// https://habitica.fandom.com/wiki/Guidance_for_Comrades#X-Client_Header
const AUTHOR_USER_ID = "52aa5868-7dd0-430a-952f-5b6846e2fd7b";
const TOOL_NAME = "habitica-readme";

// Habitica asks background scripts to pause a few seconds between GET calls.
const REQUEST_DELAY_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createClient({ userId, token }) {
  core.setSecret(token);
  const headers = {
    "x-client": `${AUTHOR_USER_ID}-${TOOL_NAME}`,
    "x-api-user": userId,
    "x-api-key": token,
  };
  let first = true;

  async function get(path) {
    if (!first) await sleep(REQUEST_DELAY_MS);
    first = false;
    const res = await fetch(`https://habitica.com/api/v3${path}`, { headers });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.success) {
      const retry = res.headers.get("retry-after");
      throw new Error(
        `Habitica API ${path} failed: ${res.status} ${body.message || ""}` +
          (retry ? ` (retry after ${retry}s)` : ""),
      );
    }
    return body.data;
  }

  return {
    getUser: () => get("/user"),
    getDailies: () => get("/tasks/user?type=dailys"),
    // Habitica returns only the 30 most recently completed to-dos.
    getCompletedTodos: () => get("/tasks/user?type=completedTodos"),
  };
}
