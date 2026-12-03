import * as core from "@actions/core";
import { exec } from "@actions/exec";

export async function hasChanges(files) {
  let out = "";
  await exec("git", ["status", "--porcelain", "--", ...files], {
    listeners: { stdout: (d) => (out += d.toString()) },
  });
  return out.trim().length > 0;
}

export async function commitAndPush({ files, message, name, email, token }) {
  if (!token) throw new Error("GITHUB_TOKEN is not set");

  // Local (not --global) identity, and the token goes in a one-off header
  // instead of a credentials file on disk.
  await exec("git", ["config", "user.name", name]);
  await exec("git", ["config", "user.email", email]);

  const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
  core.setSecret(basic);

  await exec("git", ["add", ...files]);
  await exec("git", ["commit", "-m", message]);
  // actions/checkout already stores its own Authorization header under this
  // key, and sending two makes GitHub answer 400. An empty value resets the
  // list, so ours is the only one sent.
  const header = "http.https://github.com/.extraheader";
  await exec("git", [
    "-c",
    `${header}=`,
    "-c",
    `${header}=AUTHORIZATION: basic ${basic}`,
    "push",
  ]);
}
