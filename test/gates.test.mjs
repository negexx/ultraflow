// The ledger's gates: what it refuses to record as checked, approved or reviewed.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { change, matchesCheck, runCheck } from "../lib/changes.mjs";

function setup(t, { mode = "standard", branch, check = "node check.mjs" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "uf-gate-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true }).trim();
  const commit = () => {
    git("add", "-A");
    git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-qm", "step", "--allow-empty");
  };
  const script = (code) => writeFileSync(join(root, "check.mjs"), code);
  script("");
  if (branch) {
    git("init", "-q", "-b", branch);
    commit();
  }
  const run = (action, ...args) => change([action, "gate", ...args], root);
  run("new", "--title", "Gate", "--mode", mode);
  run("criterion", "a", "--title", "Works");
  run("task", "one", "--title", "One", "--check", check, "--covers", "a");
  const verify = (...argv) => runCheck(["gate", "one", "--", ...(argv.length ? argv : [process.execPath, "check.mjs"])], root);
  const finish = () => {
    run("start", "one");
    verify();
    run("done", "one", "--evidence", "reviewed");
  };
  return { root, run, verify, finish, git, commit, script };
}
const task = (run) => run("status").tasks[0];

test("check refuses a command other than the declared one", (t) => {
  const { run, verify } = setup(t);
  run("start", "one");
  assert.throws(() => verify(process.execPath, "-e", ""), /declared check: node check\.mjs/);
  assert.equal(task(run).lastCheck, undefined);
});

test("a declared check matches its own command, a full path and a shell or batch wrapper", () => {
  assert.ok(matchesCheck("node --test test/a.mjs", ["C:\\Program Files\\nodejs\\node.exe", "--test", "test/a.mjs"]));
  assert.ok(matchesCheck('node -e "process.exit(0)"', ["node", "-e", "process.exit(0)"]));
  assert.ok(matchesCheck("npm test && npm run lint", ["bash", "-c", "npm test && npm run lint"]));
  assert.ok(matchesCheck("npm test", ["cmd", "/d", "/s", "/c", "npm", "test"]));
  assert.ok(!matchesCheck("npm test", ["node", "-e", ""]));
  assert.ok(!matchesCheck("node --test", ["node", "--test", "one.mjs"]));
  assert.ok(!matchesCheck("npm test", ["bash", "-c", "true"]));
  assert.ok(!matchesCheck("./verify.sh", ["other/verify.sh"]));
});

test("a task is done only after its check passed", (t) => {
  const { run, verify } = setup(t);
  run("start", "one");
  assert.throws(() => run("done", "one", "--evidence", "looks fine"), /passing check/);
  verify();
  assert.equal(run("done", "one", "--evidence", "reviewed").done, 1);
});

test("a standard task may go unchecked only with a recorded reason", (t) => {
  const { run } = setup(t);
  run("start", "one");
  run("done", "one", "--evidence", "reviewed", "--unchecked", "visual layout only");
  assert.equal(task(run).unchecked, "visual layout only");
});

test("a failed check cannot be waived, even after a restart", (t) => {
  const { run, verify, script } = setup(t);
  run("start", "one");
  script("process.exit(1)");
  assert.throws(() => verify(), /failed/);
  run("block", "one", "--note", "later");
  run("start", "one");
  assert.throws(() => run("done", "one", "--evidence", "x", "--unchecked", "skip it"), /Failed check/);
});

test("restarting a task discards its earlier pass", (t) => {
  const { run, verify } = setup(t);
  run("start", "one");
  verify();
  run("block", "one", "--note", "more work");
  run("start", "one");
  assert.throws(() => run("done", "one", "--evidence", "old result"), /passing check/);
});

test("scope corrects a declared check that cannot run", (t) => {
  const { run } = setup(t, { check: "confirm by eye" });
  assert.throws(() => run("scope", "one"), /--file|--check/);
  run("scope", "one", "--check", "node check.mjs");
  assert.equal(task(run).check, "node check.mjs");
});

test("a review needs committed work and records its commit", (t) => {
  const { root, run, finish, git, commit } = setup(t, { branch: "feature/x" });
  finish();
  writeFileSync(join(root, "app.js"), "1");
  assert.throws(() => run("review", "--evidence", "ok"), /Commit the work/);
  commit();
  run("review", "--evidence", "ok");
  assert.equal(run("status").reviewedCommit, git("rev-parse", "HEAD"));
  run("reopen", "one", "--note", "again");
  assert.equal(run("status").reviewedCommit, undefined);
});

test("critical work starts only after approval, and a new task withdraws it", (t) => {
  const { run } = setup(t, { mode: "critical" });
  assert.throws(() => run("start", "one"), /approve/);
  assert.throws(() => run("batch", "--apply"), /approve/);
  run("approve", "--note", "the user approved the plan");
  run("task", "two", "--title", "Two", "--check", "node check.mjs", "--covers", "a");
  assert.throws(() => run("start", "one"), /approve/);
  run("approve", "--note", "approved again");
  assert.deepEqual(run("batch", "--apply").selected, ["one"]);
});

test("critical work cannot start on the main branch", (t) => {
  const { run } = setup(t, { mode: "critical", branch: "main" });
  run("approve", "--note", "approved");
  assert.throws(() => run("start", "one"), /worktree or feature branch/);
});

test("critical work takes no unchecked task and needs a branch review", (t) => {
  const { run, verify, commit } = setup(t, { mode: "critical", branch: "feature/x" });
  run("approve", "--note", "approved");
  run("start", "one");
  assert.throws(() => run("done", "one", "--evidence", "x", "--unchecked", "skip"), /[Cc]ritical/);
  verify();
  run("done", "one", "--evidence", "reviewed");
  commit();
  assert.throws(() => run("review", "--evidence", "ok"), /--branch-review/);
  assert.throws(()=>run("review", "--evidence", "ok", "--branch-review", "branch-reviewer: PASS"),/counterexamples/);
  run("review", "--evidence", "ok", "--branch-review", "branch-reviewer: PASS","--counterexamples","Independent boundary review passed");
  assert.equal(run("status").branchReview, "branch-reviewer: PASS");
});

test("correcting a check does not clear its failure", (t) => {
  const { run, verify, script } = setup(t);
  run("start", "one");
  script("process.exit(1)");
  assert.throws(() => verify(), /failed/);
  run("block", "one", "--note", "later");
  run("scope", "one", "--check", "node check.mjs");
  run("start", "one");
  assert.throws(() => run("done", "one", "--evidence", "x", "--unchecked", "skip it"), /Failed check/);
});

test("a shell flag that stops the command from running does not count as the check", () => {
  assert.ok(!matchesCheck("node check.mjs", ["bash", "-n", "-c", "node check.mjs"]));
  assert.ok(!matchesCheck("node check.mjs", ["bash", "--version", "-c", "node check.mjs"]));
  assert.ok(matchesCheck("node check.mjs", ["bash", "-e", "-o", "pipefail", "-c", "node check.mjs"]));
  assert.ok(matchesCheck("npm test", ["pwsh", "-NoProfile", "-Command", "npm test"]));
  assert.ok(matchesCheck("npm test", ["cmd", "//c", "npm", "test"]));
});

test("a critical review needs the approval too", (t) => {
  const { root, run, verify } = setup(t, { mode: "critical" });
  run("approve", "--note", "approved");
  run("start", "one");
  verify();
  run("done", "one", "--evidence", "reviewed");
  const file = join(root, ".ultraflow/changes/gate.json");
  const record = JSON.parse(readFileSync(file, "utf8"));
  delete record.approved;
  writeFileSync(file, JSON.stringify(record));
  assert.throws(() => run("review", "--evidence", "ok", "--branch-review", "PASS"), /approve/);
});

test("finishing a task records it even while a new task awaits approval", (t) => {
  const { run, verify } = setup(t, { mode: "critical" });
  run("approve", "--note", "approved");
  run("start", "one");
  verify();
  run("task", "two", "--title", "Two", "--check", "node check.mjs", "--covers", "a");
  const result = run("done", "one", "--evidence", "reviewed", "--refill");
  assert.deepEqual(result.selected, []);
  assert.equal(result.needsApproval, true);
  assert.equal(run("status").done, 1);
});

test("a refused review names the uncommitted files", (t) => {
  const { root, run, finish } = setup(t, { branch: "feature/x" });
  finish();
  writeFileSync(join(root, "stray.txt"), "1");
  assert.throws(() => run("review", "--evidence", "ok"), /stray\.txt/);
});
