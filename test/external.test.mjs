import { test } from "node:test";
import assert from "node:assert/strict";
import { loadModels } from "../lib/config.mjs";
import { buildInvocation, READONLY_AGENT, runExternal } from "../lib/external.mjs";

const models = loadModels();

test("researcher runs DeepSeek V4.1 Flash at max effort through opencode, read-only, prompt on stdin", () => {
  const { command, args } = buildInvocation("researcher", { models });
  assert.equal(command, "opencode");
  assert.deepEqual(args, [
    "run", "--standalone", "-m", "commandcode/deepseek/deepseek-v4.1-flash#max", "--agent", READONLY_AGENT,
  ]);
});

test("the opencode read-only agent denies everything except reading, grep, glob and list", () => {
  const { env } = buildInvocation("explorer", { models });
  const permission = JSON.parse(env.OPENCODE_CONFIG_CONTENT).agent[READONLY_AGENT].permission;
  assert.equal(permission["*"], "deny");
  assert.deepEqual(Object.keys(permission).filter((k) => permission[k] === "allow").sort(), [
    "glob", "grep", "list", "read",
  ]);
});

test("branch-reviewer runs GPT-6.2 Sol at high effort through codex in its read-only sandbox", () => {
  const { command, args } = buildInvocation("branch-reviewer", { models });
  assert.equal(command, "codex");
  assert.deepEqual(args, [
    "exec", "-m", "gpt-6.2-sol", "--sandbox", "read-only", "--ephemeral",
    "-c", "model_reasoning_effort=high", "-",
  ]);
});

test("a codex role without an effort is refused", () => {
  const bad = structuredClone(models);
  delete bad.roles["branch-reviewer"].effort;
  assert.throws(() => buildInvocation("branch-reviewer", { models: bad }), /needs an effort/);
});

test("a model id that could inject shell syntax is refused", () => {
  assert.throws(() => buildInvocation("researcher", { models, model: "x; rm -rf /" }), /refusing model id/);
});

test("an effort outside the known levels is refused", () => {
  const bad = structuredClone(models);
  bad.roles.explorer.effort = "turbo";
  assert.throws(() => buildInvocation("explorer", { models: bad }), /needs an effort/);
});

test("a role that is not external is refused", () => {
  assert.throws(() => buildInvocation("planner", { models }), /not an external role/);
});

test("the fallback model uses the same max variant", () => {
  const calls = [];
  const spawn = (command, ...rest) => {
    const options = rest[rest.length - 1];
    calls.push({ command, input: options.input });
    return calls.length === 1 ? { status: 1, stderr: "quota exceeded" } : { status: 0, stdout: "findings" };
  };
  const result = runExternal("researcher", "where is the loader?", { models, spawn });
  assert.equal(result.model, "opencode-go/deepseek-v4.1-flash");
  assert.equal(result.stdout, "findings");
  assert.equal(calls[1].input, "where is the loader?");
  assert.match(calls[1].command, /opencode-go\/deepseek-v4\.1-flash#max/);
});

test("runExternal reports both models when every attempt fails", () => {
  const spawn = () => ({ status: 1, stderr: "down" });
  assert.throws(() => runExternal("explorer", "q", { models, spawn }), /commandcode.*opencode-go/s);
});
