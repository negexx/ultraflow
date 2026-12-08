// Runs the external model behind a route:"external" role. Every external call is read-only:
//   opencode (DeepSeek): a read-only agent defined here, passed through OPENCODE_CONFIG_CONTENT (needs --standalone).
//   codex (GPT-6.2 Sol): codex's read-only sandbox.
// The prompt goes in on stdin. The arguments are fixed strings plus a model id checked by MODEL_ID and an effort
// checked by EFFORTS, because on Windows the CLI shims need shell: true.

import { spawnSync } from "node:child_process";
import { loadModels } from "./config.mjs";

export const READONLY_AGENT = "ultraflow-readonly";
export const READONLY_CONFIG = JSON.stringify({
  agent: {
    [READONLY_AGENT]: {
      mode: "primary",
      permission: { "*": "deny", read: "allow", grep: "allow", glob: "allow", list: "allow" },
    },
  },
});

const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._\/-]*$/;
const EFFORTS = new Set(["low", "medium", "high", "xhigh", "max"]);
const TIMEOUT_MS = 15 * 60 * 1000;

export function buildInvocation(role, { models = loadModels(), model } = {}) {
  const config = models.roles[role];
  if (!config || config.route !== "external") throw new Error(`role "${role}" is not an external role`);
  const chosen = model ?? config.model;
  if (!MODEL_ID.test(chosen)) throw new Error(`refusing model id "${chosen}": use letters, digits, . _ / - only`);
  if (config.effort !== undefined && !EFFORTS.has(config.effort)) {
    throw new Error(`role "${role}" needs an effort of ${[...EFFORTS].join(", ")}`);
  }

  if (config.provider === "codex") {
    if (!EFFORTS.has(config.effort)) throw new Error(`role "${role}" needs an effort of ${[...EFFORTS].join(", ")}`);
    return {
      command: "codex",
      args: [
        "exec", "-m", chosen, "--sandbox", "read-only", "--ephemeral",
        "-c", `model_reasoning_effort=${config.effort}`, "-",
      ],
      env: process.env,
    };
  }

  // opencode takes the effort as a model variant: provider/model#variant
  const withVariant = config.effort ? `${chosen}#${config.effort}` : chosen;
  return {
    command: "opencode",
    args: ["run", "--standalone", "-m", withVariant, "--agent", READONLY_AGENT],
    env: { ...process.env, OPENCODE_CONFIG_CONTENT: READONLY_CONFIG },
  };
}

// Tries the primary model, then the fallback. Returns { model, stdout } from the first that succeeds.
export function runExternal(role, prompt, { models = loadModels(), spawn = spawnSync } = {}) {
  const { model: primary, fallback } = models.roles[role] ?? {};
  const candidates = [primary, fallback].filter(Boolean);
  if (candidates.length === 0) throw new Error(`role "${role}" has no model`);

  const failures = [];
  for (const model of candidates) {
    const { command, args, env } = buildInvocation(role, { models, model });
    const options = { input: prompt, encoding: "utf8", env, timeout: TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 };
    // On Windows the CLIs are .cmd shims, so they run through the shell. Every argument is a fixed
    // string or a validated value, so joining them into one command line is safe; the prompt is stdin.
    const r =
      process.platform === "win32"
        ? spawn([command, ...args].join(" "), { ...options, shell: true })
        : spawn(command, args, options);
    if (r.status === 0) return { model, stdout: r.stdout };
    failures.push(`${model}: ${r.error?.message ?? (r.stderr || `exit ${r.status}`).slice(0, 500)}`);
  }
  throw new Error(`external role "${role}" failed (${failures.join("; ")})`);
}
