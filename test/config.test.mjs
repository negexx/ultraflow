import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { loadModels, validateModels, ROLE_NAMES, externalRoles } from "../lib/config.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function frontmatter(file) {
  const text = readFileSync(join(ROOT, file), "utf8");
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(match, `${file} has no frontmatter`);
  return Object.fromEntries(
    match[1].split("\n").map((line) => {
      const i = line.indexOf(":");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  );
}

test("models.json loads and names every role", () => {
  const models = loadModels();
  assert.deepEqual(Object.keys(models.roles).sort(), [...ROLE_NAMES].sort());
});

test("validation rejects a missing role and an unknown route", () => {
  const models = loadModels();
  const missing = structuredClone(models);
  delete missing.roles.reviewer;
  assert.throws(() => validateModels(missing), /missing role "reviewer"/);

  const badRoute = structuredClone(models);
  badRoute.roles.planner.route = "magic";
  assert.throws(() => validateModels(badRoute), /unknown route/);
});

test("validation rejects an external role with a provider other than opencode or codex", () => {
  const models = structuredClone(loadModels());
  models.roles.researcher.provider = "openai";
  assert.throws(() => validateModels(models), /needs provider opencode or codex/);
});

test("external roles are the two DeepSeek roles and the Sol branch reviewer", () => {
  assert.deepEqual(externalRoles(loadModels()).sort(), ["branch-reviewer", "explorer", "researcher"]);
});

for (const role of ["implementer", "reviewer", "planner"]) {
  test(`agent ${role} matches models.json`, () => {
    const config = loadModels().roles[role];
    const file = `agents/${role}.md`;
    assert.ok(existsSync(join(ROOT, file)), `${file} is missing`);
    const fm = frontmatter(file);
    assert.equal(fm.model, config.model);
    assert.equal(fm.effort, config.effort);
  });
}

for (const role of ["researcher", "explorer", "branch-reviewer"]) {
  test(`external agent ${role} calls the ultraflow CLI for its role`, () => {
    const file = `agents/${role}.md`;
    assert.ok(existsSync(join(ROOT, file)), `${file} is missing`);
    assert.equal(frontmatter(file).model, "haiku");
    assert.match(readFileSync(join(ROOT, file), "utf8"), new RegExp(`external ${role}`));
  });
}
