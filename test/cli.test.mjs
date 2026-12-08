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
  assert.match(text, /claude-haiku-5-5/);
  assert.match(text, /commandcode\/deepseek/);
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
  assert.match(r.stderr, /usage: ultraflow external/);
});

test("an unknown subcommand prints usage and exits 1", () => {
  const r = cli(["constructor"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /usage: ultraflow/);
});
