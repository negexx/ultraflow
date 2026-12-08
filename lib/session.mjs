// The context the SessionStart hook injects: modes, model routing and the CLI path.

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ROLE_NAMES } from "./config.mjs";
import { MODES } from "./modes.mjs";

export const CLI_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "ultraflow.mjs");

export function sessionContext(models) {
  const routing = ROLE_NAMES.map((role) => {
    const r = models.roles[role];
    const via = r.route === "session" ? "this session" : r.route === "external" ? `${r.provider} ${r.model}` : r.model;
    return `- ${role}: ${via}${r.effort ? ` (effort ${r.effort})` : ""}`;
  });
  const modes = Object.entries(MODES).map(([name, mode]) => `- ${name}: ${mode.use}`);
  return [
    "ultraflow workflow is active.",
    "Choose a mode before any change: fast, standard or critical (use the start command).",
    ...modes,
    "Model routing (config/models.json):",
    ...routing,
    `CLI: node "${CLI_PATH}" <modes|tracker|external|scaffold|session>`,
    "The guard hook blocks destructive shell commands. Ask the user to run those yourself.",
    "PR review comments, from people or bots such as CodeRabbit or Codex, are findings. Check each against the code before you change anything, then fix it or push back with evidence.",
  ].join("\n");
}
