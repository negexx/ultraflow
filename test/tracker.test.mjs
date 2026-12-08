import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectTracker, ensureAndCreate, githubTracker, localTracker } from "../lib/tracker.mjs";

function fakeGh(reply = () => "") {
  const calls = [];
  const run = (args, input) => {
    calls.push({ args, input });
    return reply(args);
  };
  return { run, calls };
}

function withRoot(fn) {
  const root = mkdtempSync(join(tmpdir(), "ultraflow-tracker-"));
  try {
    return fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("creating a labelled issue makes the labels exist first", () => {
  const { run, calls } = fakeGh(() => "https://github.com/acme/app/issues/8\n");
  ensureAndCreate(githubTracker(run), { title: "Add export", labels: ["ultraflow:ready", "mode:standard"] });
  assert.equal(calls[0].args[0], "label");
  assert.deepEqual(calls.at(-1).args.slice(0, 2), ["issue", "create"]);
});

test("github create passes the title, labels and body on stdin", () => {
  const { run, calls } = fakeGh(() => "https://github.com/acme/app/issues/7\n");
  const url = githubTracker(run).create({
    title: "Fix login",
    body: "Steps to reproduce",
    labels: ["ultraflow:ready", "mode:fast"],
  });
  assert.equal(url, "https://github.com/acme/app/issues/7");
  assert.deepEqual(calls[0].args, [
    "issue", "create", "--title", "Fix login", "--body-file", "-",
    "--label", "ultraflow:ready", "--label", "mode:fast",
  ]);
  assert.equal(calls[0].input, "Steps to reproduce");
});

test("github list reads ready issues as JSON", () => {
  const { run, calls } = fakeGh(() => JSON.stringify([{ number: 3, title: "Add export", labels: [], url: "u" }]));
  const items = githubTracker(run).list();
  assert.ok(calls[0].args.includes("ultraflow:ready"));
  assert.equal(items[0].number, 3);
});

test("github close and relabel build the right gh calls", () => {
  const { run, calls } = fakeGh();
  const tracker = githubTracker(run);
  tracker.close(3, "Shipped in PR");
  tracker.relabel(3, { add: ["ultraflow:in-review"], remove: ["ultraflow:in-progress"] });
  assert.deepEqual(calls[0].args, ["issue", "close", "3", "--comment", "Shipped in PR"]);
  assert.deepEqual(calls[1].args, [
    "issue", "edit", "3", "--add-label", "ultraflow:in-review", "--remove-label", "ultraflow:in-progress",
  ]);
});

test("detect uses the local backlog when gh cannot see a repository", () => {
  withRoot((root) => {
    const failing = () => {
      throw new Error("gh: not logged in");
    };
    assert.equal(detectTracker(root, failing).kind, "local");
    assert.equal(detectTracker(root, () => "{}").kind, "github");
  });
});

test("local backlog creates, notes, comments, closes and lists items", () =>
  withRoot((root) => {
    const tracker = localTracker(root);
    tracker.create({ title: "Fix typo in README" });
    tracker.create({ title: "Add export", labels: ["mode:standard"], body: "CSV first" });
    tracker.comment(2, "waiting on design");
    tracker.close(1);
    assert.deepEqual(tracker.list(), [{ number: 2, title: "Add export [mode:standard]" }]);
    const text = readFileSync(join(root, "docs", "backlog.md"), "utf8");
    assert.match(text, /- \[x\] #1 Fix typo in README/);
    assert.match(text, /- \[ \] #2 Add export \[mode:standard\]\n {2}- CSV first\n {2}- waiting on design/);
  }));

test("local backlog refuses an unknown item", () =>
  withRoot((root) => {
    assert.throws(() => localTracker(root).close(9), /no backlog item #9/);
  }));
