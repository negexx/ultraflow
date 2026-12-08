// Cleans up ultraflow work once its pull request has merged, at session start.
// It touches only a worktree under .worktrees/ whose pull request is MERGED, and only when the
// tree is clean and the local branch still points at the merged head. Anything else is kept and reported.

import { spawnSync } from "node:child_process";

const PROTECTED = new Set(["main", "master"]);
const normal = (path) => path.replace(/\\/g, "/");

export function gitRunner(cwd) {
  return (args, dir = cwd) => {
    const r = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`git ${args.slice(0, 2).join(" ")} failed: ${r.stderr.trim()}`);
    return r.stdout;
  };
}

export function parseWorktrees(porcelain) {
  return porcelain
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const field = (key) => block.split("\n").find((line) => line.startsWith(`${key} `))?.slice(key.length + 1);
      return { path: field("worktree"), branch: field("branch")?.replace(/^refs\/heads\//, "") };
    })
    .filter((w) => w.path && w.branch);
}

export function reconcileMerged({ root, git, gh, tracker }) {
  const candidates = parseWorktrees(git(["worktree", "list", "--porcelain"], root)).filter(
    (w) => normal(w.path).includes("/.worktrees/") && !PROTECTED.has(w.branch),
  );
  const results = [];
  for (const { path, branch } of candidates) {
    try {
      const result = cleanOne({ root, path, branch, git, gh, tracker });
      if (result) results.push(result);
    } catch (error) {
      results.push({ branch, skipped: error.message });
    }
  }
  return results;
}

function cleanOne({ root, path, branch, git, gh, tracker }) {
  const [pr] = JSON.parse(
    gh(["pr", "list", "--head", branch, "--state", "all", "--json", "number,state,headRefOid,body", "--limit", "1"]) || "[]",
  );
  if (pr?.state !== "MERGED") return null;
  if (git(["rev-parse", `refs/heads/${branch}`], root).trim() !== pr.headRefOid) {
    return { branch, skipped: "local branch has commits the pull request does not contain" };
  }
  if (git(["status", "--porcelain"], path).trim() !== "") {
    return { branch, skipped: "worktree has uncommitted changes" };
  }
  try {
    git(["worktree", "remove", path], root);
  } catch (error) {
    return { branch, skipped: `worktree could not be removed: ${error.message}` };
  }
  git(["branch", "-D", branch], root);
  let remote = "deleted";
  try {
    git(["push", "origin", "--delete", branch], root);
  } catch {
    remote = "already gone or not deleted";
  }
  return { branch, pr: pr.number, remote, issue: closeLinked(pr, tracker, gh) };
}

function closeLinked(pr, tracker, gh) {
  const body = pr.body ?? "";
  if (tracker.kind === "local") {
    const ref = body.match(/\bRefs (\d+)\b/);
    if (!ref) return "no linked backlog item";
    tracker.close(Number(ref[1]));
    return `backlog #${ref[1]} checked off`;
  }
  const ref = body.match(/\bCloses #(\d+)/);
  if (!ref) return "no linked issue";
  const number = Number(ref[1]);
  const { state } = JSON.parse(gh(["issue", "view", String(number), "--json", "state"]));
  if (state !== "OPEN") return `#${number} already ${state.toLowerCase()}`;
  tracker.close(number, `Closed by merged pull request #${pr.number}.`);
  try {
    tracker.relabel(number, { remove: ["ultraflow:in-progress", "ultraflow:in-review"] });
  } catch {
    // A label that is not on the issue is not an error worth stopping the cleanup for.
  }
  return `#${number} closed`;
}

export function describeCleanup(results) {
  if (results.length === 0) return "";
  const lines = results.map((r) =>
    r.skipped
      ? `- ${r.branch}: kept, ${r.skipped}`
      : `- ${r.branch} (PR #${r.pr}): worktree and branch removed, remote ${r.remote}, issue ${r.issue}`,
  );
  return ["ultraflow cleanup at session start:", ...lines].join("\n");
}
