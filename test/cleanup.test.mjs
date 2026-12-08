import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWorktrees, reconcileMerged } from "../lib/cleanup.mjs";

const ROOT = "C:/repo";
const WT = "C:/repo/.worktrees/feat-login";
const PORCELAIN = [
  "worktree C:/repo",
  "HEAD 1111111",
  "branch refs/heads/main",
  "",
  `worktree ${WT}`,
  "HEAD 2222222",
  "branch refs/heads/feat/login",
  "",
].join("\n");

const MERGED_PR = {
  number: 45,
  state: "MERGED",
  headRefOid: "2222222",
  body: "## Summary\nLogin fix.\n\nCloses #12",
};

function world({
  pr = null,
  localSha = "2222222",
  dirty = "",
  issueState = "OPEN",
  remoteGone = false,
  kind = "github",
  worktrees = PORCELAIN,
} = {}) {
  const log = [];
  const git = (args, cwd) => {
    const cmd = args.join(" ");
    log.push(`git ${cmd}`);
    if (cmd === "worktree list --porcelain") return worktrees;
    if (cmd === "rev-parse refs/heads/feat/login") return `${localSha}\n`;
    if (cmd === "status --porcelain") return dirty;
    if (cmd === "push origin --delete feat/login" && remoteGone) throw new Error("remote ref does not exist");
    return "";
  };
  const gh = (args) => {
    log.push(`gh ${args.join(" ")}`);
    if (args[0] === "pr") return JSON.stringify(pr ? [pr] : []);
    if (args[0] === "issue" && args[1] === "view") return JSON.stringify({ state: issueState });
    return "";
  };
  const closes = [];
  const labelled = [];
  const tracker = {
    kind,
    close: (number, comment) => closes.push({ number, comment }),
    relabel: (number, options) => labelled.push({ number, ...options }),
  };
  return {
    log,
    closes,
    labelled,
    run: () => reconcileMerged({ root: ROOT, git, gh, tracker }),
  };
}

test("parses worktrees with their branches", () => {
  assert.deepEqual(parseWorktrees(PORCELAIN), [
    { path: "C:/repo", branch: "main" },
    { path: WT, branch: "feat/login" },
  ]);
});

test("a merged, clean worktree is removed with its branch, and its issue is closed", () => {
  const w = world({ pr: MERGED_PR });
  const [result] = w.run();
  assert.equal(result.branch, "feat/login");
  assert.ok(w.log.includes(`git worktree remove ${WT}`));
  assert.ok(w.log.includes("git branch -D feat/login"));
  assert.ok(w.log.includes("git push origin --delete feat/login"));
  assert.deepEqual(w.closes, [{ number: 12, comment: "Closed by merged pull request #45." }]);
  assert.deepEqual(w.labelled, [{ number: 12, remove: ["ultraflow:in-progress", "ultraflow:in-review"] }]);
});

test("an open pull request is left alone", () => {
  const w = world({ pr: { ...MERGED_PR, state: "OPEN" } });
  assert.deepEqual(w.run(), []);
  assert.ok(!w.log.some((line) => line.includes("worktree remove")));
});

test("a worktree with uncommitted changes is kept and reported", () => {
  const w = world({ pr: MERGED_PR, dirty: " M src/a.ts\n" });
  const [result] = w.run();
  assert.match(result.skipped, /uncommitted changes/);
  assert.ok(!w.log.some((line) => line.includes("worktree remove")));
});

test("a local branch with commits the pull request lacks is kept", () => {
  const w = world({ pr: MERGED_PR, localSha: "3333333" });
  const [result] = w.run();
  assert.match(result.skipped, /commits the pull request does not contain/);
  assert.ok(!w.log.some((line) => line.includes("branch -D")));
});

test("an issue that is already closed is not closed again", () => {
  const w = world({ pr: MERGED_PR, issueState: "CLOSED" });
  const [result] = w.run();
  assert.equal(w.closes.length, 0);
  assert.match(result.issue, /already closed/);
});

test("a branch already gone from the remote still cleans up locally", () => {
  const w = world({ pr: MERGED_PR, remoteGone: true });
  const [result] = w.run();
  assert.ok(w.log.includes(`git worktree remove ${WT}`));
  assert.match(result.remote, /already gone/);
});

test("the local backlog checks off the item the pull request refers to", () => {
  const w = world({ pr: { ...MERGED_PR, body: "Refs 3" }, kind: "local" });
  w.run();
  assert.deepEqual(w.closes, [{ number: 3, comment: undefined }]);
});

test("worktrees outside .worktrees are never touched", () => {
  const w = world({ pr: MERGED_PR, worktrees: PORCELAIN.replace(WT, "C:/elsewhere/feat") });
  assert.deepEqual(w.run(), []);
  assert.ok(!w.log.some((line) => line.startsWith("gh pr list")));
});
