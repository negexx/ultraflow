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

export const COMPLEXITIES = ["trivial", "easy", "medium", "hard", "extreme"];
export const FAILURE_COSTS = ["low", "medium", "high"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const MODELS = ["haiku", "sonnet", "opus"];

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
    if (role.effort !== undefined && !EFFORTS.includes(role.effort)) throw Error("Invalid effort for " + name);
    if (![...MODELS,"inherit"].includes(role.model)) {
      throw new Error(`models.json: role "${name}" needs a model`);
    }
  }
  for (const complexity of COMPLEXITIES) for (const cost of FAILURE_COSTS) {
    if (!MODELS.includes(config.routing?.matrix?.[complexity]?.[cost])) throw new Error(`models.json: routing matrix needs a model for ${complexity}/${cost}`);
  }
  for (const model of MODELS) {
    if (!EFFORTS.includes(config.routing.efforts?.[model])) throw new Error(`models.json: invalid routing effort for ${model}`);
  }
  return config;
}
