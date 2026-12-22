import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadModels } from "../lib/config.mjs";
import { CLI_PATH, sessionContext } from "../lib/session.mjs";

const CLI = fileURLToPath(new URL("../scripts/ultraflow.mjs", import.meta.url));

function cli(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", input: "" });
}

test("session context names the modes, the routing and the CLI path", () => {
  const text = sessionContext(loadModels());
  assert.match(text, /fast/);
  assert.match(text, /implementer: sonnet/);
  assert.doesNotMatch(text, /deepseek|opencode/i);
  assert.ok(text.includes(CLI_PATH));
});

test("modes prints the classification as JSON", () => {
  const r = cli(["modes", "--text", "fix typo in the README"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).mode, "fast");
});

test("external without a role prints usage and exits 1", () => {
  const r = cli(["external"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: ultraflow/);
});

test("an unknown subcommand prints usage and exits 1", () => {
  const r = cli(["constructor"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: ultraflow/);
});

test("plan edits reply with a short status, while status stays full", async (t) => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const root = mkdtempSync(join(tmpdir(), "uf-reply-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [CLI, "change", ...args], { cwd: root, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  assert.deepEqual(Object.keys(JSON.parse(cli("new", "x", "--title", "T"))), ["id", "mode", "stage", "done", "total"]);
  assert.deepEqual(JSON.parse(cli("criterion", "x", "c", "--title", "C")).unmapped, ["c"]);
  let reply;
  for (let i = 1; i <= 6; i++) reply = cli("task", "x", "t" + i, "--title", "T", "--check", "c", "--covers", "c", "--file", "f" + i);
  assert.ok(Buffer.byteLength(reply) < 600, reply);
  assert.ok(JSON.parse(cli("status", "x")).routes);
});

test("options may come before the action without changing the reply", async (t) => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const root = mkdtempSync(join(tmpdir(), "uf-order-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [CLI, "change", ...args], { cwd: root, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  cli("new", "x", "--title", "T");
  cli("criterion", "x", "c", "--title", "C");
  cli("task", "x", "one", "--title", "T", "--check", "c", "--covers", "c", "--file", "f");
  assert.equal(cli("--compact", "status", "x").criteriaCount, 1);
  assert.equal(cli("--compact", "status").length, 1);
  assert.deepEqual(cli("--apply", "batch", "x").selected, ["one"]);
});
