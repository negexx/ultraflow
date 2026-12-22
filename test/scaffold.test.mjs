import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadModels } from "../lib/config.mjs";
import { scaffold } from "../lib/scaffold.mjs";

const models = loadModels();

function withRoot(fn) {
  const root = mkdtempSync(join(tmpdir(), "ultraflow-scaffold-"));
  try {
    return fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const actionFor = (report, path) => report.find((r) => r.path === path).action;

test("creates the workspace with routing from models.json and the given commands", () =>
  withRoot((root) => {
    const report = scaffold({ root, models, commands: { test: "node --test" }, tracker: "local" });
    assert.equal(actionFor(report, ".claude/CLAUDE.md"), "created");

    const md = readFileSync(join(root, ".claude", "CLAUDE.md"), "utf8");
    assert.match(md, /implementer .*sonnet/);
    assert.match(md, /node --test/);
    assert.match(md, /Tracker: local/);
    assert.ok(md.split("\n").length < 200, "CLAUDE.md must stay under 200 lines");

    const settings = JSON.parse(readFileSync(join(root, ".claude", "settings.json"), "utf8"));
    assert.equal(settings.model, "sonnet");
    assert.equal(settings.worktree.baseRef, "head");
    assert.equal(settings.effortLevel, "medium");

    assert.ok(existsSync(join(root, "docs", "decisions", "0001-template.md")));
    assert.ok(!existsSync(join(root, ".claude", "agents")), "no project agents are generated");
  }));

test("a second run never overwrites and does not repeat .gitignore lines", () =>
  withRoot((root) => {
    scaffold({ root, models, tracker: "local" });
    writeFileSync(join(root, ".claude", "CLAUDE.md"), "my own notes");

    const again = scaffold({ root, models, tracker: "local" });
    assert.equal(actionFor(again, ".claude/CLAUDE.md"), "kept");
    assert.equal(readFileSync(join(root, ".claude", "CLAUDE.md"), "utf8"), "my own notes");
    assert.equal(actionFor(again, ".gitignore"), "kept");

    const lines = readFileSync(join(root, ".gitignore"), "utf8").split("\n");
    assert.equal(lines.filter((line) => line === ".env").length, 1);
  }));

test("an existing .gitignore keeps its lines and gains only the missing ones", () =>
  withRoot((root) => {
    writeFileSync(join(root, ".gitignore"), "dist/\n.env");
    const report = scaffold({ root, models, tracker: "local" });
    assert.match(actionFor(report, ".gitignore"), /appended/);
    const text = readFileSync(join(root, ".gitignore"), "utf8");
    assert.ok(text.startsWith("dist/\n.env\n"));
    assert.ok(text.includes("node_modules/"));
    assert.ok(text.includes(".claude/worktrees/"));
  }));

test("a dry run writes nothing", () =>
  withRoot((root) => {
    const report = scaffold({ root, models, tracker: "local", dryRun: true });
    assert.equal(actionFor(report, ".claude/CLAUDE.md"), "would create");
    assert.ok(!existsSync(join(root, ".claude")));
    assert.ok(!existsSync(join(root, ".gitignore")));
  }));
