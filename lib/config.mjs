// Loads and checks config/models.json, the single source of model routing.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_MODELS_PATH = join(ROOT, "config", "models.json");
export const ROLE_NAMES = [
  "orchestrator",
  "implementer",
  "reviewer",
  "planner",
  "researcher",
  "explorer",
  "branch-reviewer",
];

export function loadModels(path = DEFAULT_MODELS_PATH) {
  return validateModels(JSON.parse(readFileSync(path, "utf8")));
}

export function validateModels(config) {
  const roles = config?.roles ?? {};
  for (const name of Object.keys(roles)) {
    if (!ROLE_NAMES.includes(name)) throw new Error(`models.json: unknown role "${name}"`);
  }
  for (const name of ROLE_NAMES) {
    const role = roles[name];
    if (!role) throw new Error(`models.json: missing role "${name}"`);
    if (role.route !== (name === "orchestrator" ? "session" : "native")) throw new Error(`models.json: role "${name}" has unknown route "${role.route}"`);
    if (role.effort !== undefined && !["low","medium","high","xhigh","max"].includes(role.effort)) throw Error("Invalid effort for " + name);
    if (!["haiku","sonnet","opus","inherit"].includes(role.model)) {
      throw new Error(`models.json: role "${name}" needs a model`);
    }
  }
  return config;
}
