import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { change } from "../lib/changes.mjs";
import { CLI_PATH } from "../lib/session.mjs";

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "uf-out-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cli = (...args) => spawnSync(process.execPath, [CLI_PATH, ...args], { cwd: root, encoding: "utf8" });
  const script = code => writeFileSync(join(root, "check.mjs"), code);
  const check = () => cli("check", "out", "one", "--", process.execPath, "check.mjs");
  change(["new", "out", "--title", "Output"], root);
  change(["criterion", "out", "a", "--title", "A"], root);
  change(["task", "out", "one", "--title", "One", "--check", process.execPath + " check.mjs", "--covers", "a", "--file", "one"], root);
  change(["start", "out", "one"], root);
  const log = () => readFileSync(join(root, ".ultraflow/local/logs/out.one.log"), "utf8");
  return { root, cli, script, check, log };
}
const lines = n => "for (let i=1;i<=" + n + ";i++) console.log('line '+i);";

test("a passing check prints only the last five lines and keeps the rest in the log", t => {
  const { script, check, log } = setup(t);
  script(lines(100));
  const r = check();
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout + r.stderr, /line 95\n/);
  assert.match(r.stderr, /line 96\n[\s\S]*line 100/);
  assert.match(log(), /line 1\n/);
});

test("a failing check prints the last sixty lines and the log path", t => {
  const { script, check } = setup(t);
  script(lines(100) + "process.exit(1)");
  const r = check();
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stderr, /line 40\n/);
  assert.match(r.stderr, /line 41\n/);
  assert.match(r.stderr, /\.ultraflow\/local\/logs\/out\.one\.log/);
});

test("one enormous line stays bounded", t => {
  const { script, check, log } = setup(t);
  script("process.stdout.write('x'.repeat(1<<20))");
  const r = check();
  assert.equal(r.status, 0, r.stderr);
  assert.ok(Buffer.byteLength(r.stderr) < 9 * 1024);
  assert.equal(log().length, 1 << 20);
});

test("a missing check program still says why", t => {
  const { root, cli } = setup(t);
  change(["block", "out", "one", "--note", "retarget"], root);
  change(["scope", "out", "one", "--check", "no-such-program-uf"], root);
  change(["start", "out", "one"], root);
  const r = cli("check", "out", "one", "--", "no-such-program-uf");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /ENOENT/);
});

test("the log path is announced even when the check passes", t => {
  const { script, check } = setup(t);
  script(lines(2));
  assert.match(check().stderr, /^Log: \.ultraflow\/local\/logs\/out\.one\.log\n/);
});
