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
const ROUTES = new Set(["session", "native", "external"]);
const PROVIDERS = new Set(["opencode", "codex"]);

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
    if (!ROUTES.has(role.route)) throw new Error(`models.json: role "${name}" has unknown route "${role.route}"`);
    if (typeof role.model !== "string" || role.model === "") {
      throw new Error(`models.json: role "${name}" needs a model`);
    }
    if (role.route === "external" && !PROVIDERS.has(role.provider)) {
      throw new Error(`models.json: external role "${name}" needs provider opencode or codex`);
    }
  }
  return config;
}

export const externalRoles = (models) =>
  ROLE_NAMES.filter((name) => models.roles[name].route === "external");
