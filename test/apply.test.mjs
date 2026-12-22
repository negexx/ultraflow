import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { change } from "../lib/changes.mjs";

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "uf-apply-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const apply = (doc, id = "exports") =>
    change(["apply", id], root, () => typeof doc === "string" ? doc : JSON.stringify(doc));
  const status = (id = "exports") => change(["status", id], root);
  return { root, apply, status, file: join(root, ".ultraflow/changes/exports.json") };
}
const plan = () => ({
  title: "Download a report",
  criteria: [{ id: "rows", title: "Only matching rows", check: "node check.mjs", cases: 2 }],
  tasks: [
    { id: "filter", title: "Filter", check: "node f.mjs", covers: ["rows"], files: ["src/f.mjs"], complexity: "easy", failureCost: "low" },
    { id: "download", title: "Download", check: "node d.mjs", covers: ["rows"], after: ["filter"], files: ["src/d.mjs"], cost: 2 },
  ],
});
const shape = c => ({ title: c.title, mode: c.mode, criteria: c.criteria, tasks: c.tasks });

test("apply records the same change as the single commands", t => {
  const { apply, status, root } = setup(t);
  apply(plan());
  const run = (action, ...args) => change([action, "single", ...args], root);
  run("new", "--title", "Download a report");
  run("criterion", "rows", "--title", "Only matching rows", "--check", "node check.mjs", "--cases", "2");
  run("task", "filter", "--title", "Filter", "--check", "node f.mjs", "--covers", "rows", "--file", "src/f.mjs", "--complexity", "easy", "--failure-cost", "low");
  run("task", "download", "--title", "Download", "--check", "node d.mjs", "--covers", "rows", "--after", "filter", "--file", "src/d.mjs", "--cost", "2");
  assert.deepEqual(shape(status()), shape(status("single")));
});

test("apply adds to an existing change and refuses new-change fields there", t => {
  const { apply, status } = setup(t);
  apply(plan());
  apply({ tasks: [{ id: "extra", title: "Extra", check: "node e.mjs", covers: ["rows"], files: ["src/e.mjs"] }] });
  assert.equal(status().total, 3);
  assert.throws(() => apply({ title: "Renamed" }), /new change/);
});

test("one bad entry saves nothing and is named", t => {
  const { apply, file } = setup(t);
  const doc = plan();
  doc.tasks[1].complexity = "esay";
  assert.throws(() => apply(doc), /tasks\[1\]/);
  assert.ok(!existsSync(file));
});

test("apply refuses unknown fields and wrong shapes", t => {
  const { apply, file } = setup(t);
  assert.throws(() => apply({ ...plan(), task: [] }), /Unknown field task/);
  const doc = plan();
  doc.tasks[0].cover = ["rows"];
  assert.throws(() => apply(doc), /tasks\[0\].*Unknown field cover/);
  const flat = plan();
  flat.tasks[0].files = "src/f.mjs";
  assert.throws(() => apply(flat), /tasks\[0\].*files.*array/);
  assert.ok(!existsSync(file));
});

test("apply accepts a byte order mark and refuses empty input", t => {
  const { apply, status } = setup(t);
  assert.throws(() => apply("  "), /JSON on stdin/);
  apply("\uFEFF" + JSON.stringify(plan()));
  assert.equal(status().total, 2);
});

test("apply refuses command line flags instead of ignoring them", t => {
  const { root, file } = setup(t);
  assert.throws(() => change(["apply", "exports", "--mode", "critical"], root, () => JSON.stringify(plan())), /takes no options/);
  assert.ok(!existsSync(file));
});

test("a suggested-critical title stays standard only with a recorded reason", t => {
  const { root } = setup(t);
  const run = (id, ...args) => change(["new", id, "--title", "Fix the login button alignment", ...args], root);
  assert.equal(run("a").mode, "critical");
  assert.throws(() => run("b", "--mode", "standard"), /--reason/);
  assert.equal(run("c", "--mode", "standard", "--reason", "CSS only").mode, "standard");
  const saved = change(["status", "c"], root);
  assert.equal(saved.downgrade, "CSS only");
  assert.equal(saved.events[0].note, "CSS only");
  change(["apply", "d"], root, () => JSON.stringify({ title: "Login page copy", mode: "standard", reason: "Copy only" }));
  assert.equal(change(["status", "d"], root).mode, "standard");
});

test("project risk rules cannot be downgraded, and a reason is refused where nothing was suggested", t => {
  const { root } = setup(t);
  mkdirSync(join(root, ".ultraflow"), { recursive: true });
  writeFileSync(join(root, ".ultraflow/project.json"), JSON.stringify({ criticalTerms: ["retention"] }));
  const run = (id, title) => change(["new", id, "--title", title, "--mode", "standard", "--reason", "harmless"], root);
  assert.throws(() => run("a", "Change the retention window"), /cannot be downgraded/);
  assert.throws(() => run("b", "Add report filters"), /only when/);
});

test("a mode:critical label naming the keyword blocks a reworded downgrade", t => {
  const { root } = setup(t);
  mkdirSync(join(root, "docs"), { recursive: true });
  writeFileSync(join(root, "docs/backlog.md"), "- Login rework mode:critical\n");
  assert.throws(() => change(["new", "a", "--title", "Rework login for mobile", "--mode", "standard", "--reason", "x"], root), /cannot be downgraded/);
});

test("a task that brings a new risk signal raises a downgraded change back to critical", t => {
  const { root } = setup(t);
  const run = (action, ...args) => change([action, "a", ...args], root);
  run("new", "--title", "Login button colour", "--mode", "standard", "--reason", "css");
  run("criterion", "c", "--title", "C");
  const task = (id, title, file) => run("task", id, "--title", title, "--check", "c", "--covers", "c", "--file", file);
  assert.equal(task("one", "Style the login button", "src/login.css").mode, "standard");
  assert.equal(task("two", "Replace password verification", "src/verify.ts").mode, "critical");
});

test("the task brief carries the downgrade reason", t => {
  const { root } = setup(t);
  const run = (action, ...args) => change([action, "a", ...args], root);
  run("new", "--title", "Login button colour", "--mode", "standard", "--reason", "css only");
  run("criterion", "c", "--title", "C");
  run("task", "one", "--title", "Style", "--check", "c", "--covers", "c", "--file", "a.css");
  assert.equal(run("brief", "one").downgrade, "css only");
});
