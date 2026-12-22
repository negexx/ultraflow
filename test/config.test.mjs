import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { loadModels, validateModels, ROLE_NAMES } from "../lib/config.mjs";

import { routing } from "../lib/dependencies.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function frontmatter(file) {
  const text = readFileSync(join(ROOT, file), "utf8").replaceAll("\r\n","\n");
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

test("external providers are disabled", () => {
  const models = loadModels();
  models.roles.researcher.route = "external";
  assert.throws(() => validateModels(models), /unknown route/);
});

for (const role of ROLE_NAMES.slice(1)) {
  test(`agent ${role} matches models.json`, () => {
    const config = loadModels().roles[role];
    const file = `agents/${role}.md`;
    assert.ok(existsSync(join(ROOT, file)), `${file} is missing`);
    const fm = frontmatter(file);
    assert.equal(fm.model, config.model);
    assert.equal(fm.effort, config.effort);
  });
}

test("independent branch review uses Opus at medium effort",()=>{
  const models=loadModels();
  assert.deepEqual(models.roles["branch-reviewer"],{route:"native",model:"opus",effort:"medium"});
  models.roles["branch-reviewer"].effort="typo";
  assert.throws(()=>validateModels(models),/effort/);
});

const MATRIX = {
  trivial: ["haiku", "haiku", "sonnet"],
  easy:    ["haiku", "sonnet", "sonnet"],
  medium:  ["sonnet", "sonnet", "opus"],
  hard:    ["sonnet", "opus", "opus"],
  extreme: ["opus", "opus", "opus"],
};
const EFFORTS = { haiku: "high", sonnet: "medium", opus: "medium" };
const profile = { escalateAfter: 2 };

test("every complexity and failure cost routes to its model and effort", () => {
  const { routing: table } = loadModels();
  for (const [complexity, row] of Object.entries(MATRIX)) {
    ["low", "medium", "high"].forEach((failureCost, i) => {
      const route = routing({ complexity, failureCost }, profile, table);
      assert.deepEqual([route.model, route.effort], [row[i], EFFORTS[row[i]]], complexity + "/" + failureCost);
    });
  }
});

test("unrated and legacy tasks keep a route", () => {
  const { routing: table } = loadModels();
  assert.equal(routing({}, profile, table).model, "sonnet");
  assert.equal(routing({ complexity: "normal" }, profile, table).model, "sonnet");
  assert.equal(routing({ complexity: "high" }, profile, table).model, "opus");
});

test("repeated failures and manual escalation go to Opus medium", () => {
  const { routing: table } = loadModels();
  for (const task of [{ complexity: "trivial", failureCost: "low", failures: 2 }, { escalation: "stuck" }]) {
    const route = routing(task, profile, table);
    assert.deepEqual([route.model, route.effort], ["opus", "medium"]);
  }
});

test("validation rejects an incomplete matrix and a bad routing effort", () => {
  const cell = loadModels();
  delete cell.routing.matrix.hard.high;
  assert.throws(() => validateModels(cell), /matrix/);
  const effort = loadModels();
  effort.routing.efforts.opus = "typo";
  assert.throws(() => validateModels(effort), /effort/);
});

test("role defaults follow the routing policy", () => {
  const got = Object.fromEntries(Object.entries(loadModels().roles).map(([n, r]) => [n, r.model + " " + r.effort]));
  assert.deepEqual(got, {
    orchestrator: "sonnet medium", implementer: "sonnet medium", reviewer: "sonnet medium",
    planner: "opus medium", researcher: "haiku high", explorer: "haiku high",
    "branch-reviewer": "opus medium",
  });
});
