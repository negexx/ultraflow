// Writes the workflow scaffold into a project. It never overwrites: a file that already exists is reported as kept.
// Project agents and commands are not generated; the plugin supplies them.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { inside } from "./store.mjs";
import { defaults } from "./project.mjs";
import { ROLE_NAMES } from "./config.mjs";

const GITIGNORE_LINES = [".env", ".env.*", "!.env.example", ".claude/settings.local.json", "node_modules/", ".ultraflow/local/", ".worktrees/", ".claude/worktrees/", ".ultraflow/changes/*.json.lock", ".ultraflow/changes/*.json.*.tmp", "docs/backlog.md.lock", "docs/backlog.md.*.tmp"];

const ADR_TEMPLATE = `# NNNN. Title

- Status: proposed | accepted | superseded by NNNN
- Date: YYYY-MM-DD

## Context

The forces at play, in two or three sentences.

## Decision

What we will do.

## Consequences

What gets easier, what gets harder, and what we will revisit.
`;

export function scaffold({ root, models, commands = {}, tracker = "github", dryRun = false }) {
  const files = [
    [".ultraflow/project.json", JSON.stringify(defaults,null,2)+"\n"],
    [".claude/CLAUDE.md", claudeMd({ models, commands, tracker })],
    [".claude/settings.json", settingsJson(models)],
    ["docs/principles.md", "# Engineering principles\n\n- Define observable behavior and failure cases before implementation.\n- Record incompatible changes, migration and rollback in an ADR.\n- Verify each acceptance criterion against a reproducible check.\n"],
    ["docs/roadmap.md", "# Roadmap\n\n| Milestone | Outcome | Change IDs | Prerequisites | Exit check | Rollback |\n|---|---|---|---|---|---|\n"],
    ["docs/decisions/0001-template.md", ADR_TEMPLATE],
  ];
  const report = files.map(([path, content]) => {
    const full = inside(root, path);
    if (existsSync(full)) return { path, action: "kept" };
    if (!dryRun) write(full, content);
    return { path, action: dryRun ? "would create" : "created" };
  });
  report.push(gitignore(root, dryRun));
  return report;
}

function write(file, content) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, { flag: "wx" });
}

function claudeMd({ models, commands, tracker }) {
  const commandRows = Object.entries(commands).map(([name, cmd]) => `| ${name} | \`${cmd}\` |`);
  const routing = ROLE_NAMES.map((role) => {
    const r = models.roles[role];
    const model = r.route === "session" ? "this session" : r.model;
    return `| ${role} | ${model} | ${r.effort ?? "-"} |`;
  });
  return [
    "# Project memory",
    "",
    "Workflow: ultraflow. Choose a mode before any change:",
    "- fast: docs, typos, config, small isolated bug with an obvious cause",
    "- standard: features, multi-file changes, ordinary refactors",
    "- critical: auth, security, concurrency, unsafe code, payments, architecture, migrations",
    "",
    "Use .ultraflow/project.json for project risk rules, document sources, worker limits and escalation.",
    "Run the project command before planning and link relevant decisions and acceptance checks.",
    "",
    "## Commands",
    "",
    commandRows.length
      ? ["| Task | Command |", "|---|---|", ...commandRows].join("\n")
      : "No commands were given. Fill in the commands here. For a new workspace run `ultraflow scaffold --test ...` or edit this file.",
    "",
    "## Model routing",
    "",
    "Source: the ultraflow plugin's config/models.json.",
    "Implementation tasks are routed by their complexity and failure cost. The implementer row is the unrated default.",
    "",
    "| Role | Model | Effort |",
    "|---|---|---|",
    ...routing,
    "",
    "## Issue tracker",
    "",
    `Tracker: ${tracker}. GitHub Issues through gh when this is a GitHub repo, docs/backlog.md otherwise.`,
    "",
    "## Rules",
    "",
    "- Destructive shell commands are blocked by the guard hook; ask the user to run them.",
    "- Never commit or print .env files or secrets.",
    "- Every behaviour change gets a test first where the code allows it.",
    "- Use the milestones skill to define independently releasable outcomes and recovery steps.",
    "- For standard and critical work use the change skill. Read docs/principles.md and docs/roadmap.md.",
    "- Record architecture decisions as ADRs in docs/decisions/.",
    "- Keep this file under 200 lines.",
    "",
  ].join("\n");
}

function settingsJson(models) {
  const orchestrator = models.roles.orchestrator;
  return `${JSON.stringify(
    {
      model: orchestrator.model,
      effortLevel: orchestrator.effort,
        worktree: { baseRef: "head" },
      permissions: {
        allow: ["Bash(git status)"],
        deny: ["Read(./.env)", "Read(./.env.*)"],
      },
    },
    null,
    2,
  )}\n`;
}

function gitignore(root, dryRun) {
  const file = inside(root, ".gitignore");
  const current = existsSync(file) ? readFileSync(file, "utf8") : "";
  const have = new Set(current.split(/\r?\n/).map((line) => line.trim()));
  const missing = GITIGNORE_LINES.filter((line) => !have.has(line));
  if (missing.length === 0) return { path: ".gitignore", action: "kept" };
  if (!dryRun) {
    const base = current && !current.endsWith("\n") ? `${current}\n` : current;
    writeFileSync(file, `${base}${missing.join("\n")}\n`);
  }
  return { path: ".gitignore", action: dryRun ? `would append ${missing.length} line(s)` : `appended ${missing.length} line(s)` };
}
