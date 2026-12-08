// Writes the workflow scaffold into a project. It never overwrites: a file that already exists is reported as kept.
// Project agents and commands are not generated; the plugin supplies them.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ROLE_NAMES } from "./config.mjs";

const GITIGNORE_LINES = [".env", ".env.*", "!.env.example", ".claude/settings.local.json", "node_modules/"];

const MEMORY_README = `# Project memory

Short notes the team wants Claude to keep between sessions: conventions, gotchas, decisions that are not in the code.
One fact per file. Link related files with [[name]].
`;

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
    [".claude/CLAUDE.md", claudeMd({ models, commands, tracker })],
    [".claude/settings.json", settingsJson(models)],
    [".claude/memory/README.md", MEMORY_README],
    ["docs/decisions/0001-template.md", ADR_TEMPLATE],
  ];
  const report = files.map(([path, content]) => {
    const full = join(root, path);
    if (existsSync(full)) return { path, action: "kept" };
    if (!dryRun) write(full, content);
    return { path, action: dryRun ? "would create" : "created" };
  });
  report.push(gitignore(root, dryRun));
  return report;
}

function write(file, content) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function claudeMd({ models, commands, tracker }) {
  const commandRows = Object.entries(commands).map(([name, cmd]) => `| ${name} | \`${cmd}\` |`);
  const routing = ROLE_NAMES.map((role) => {
    const r = models.roles[role];
    const model = r.route === "session" ? "this session" : r.route === "external" ? `${r.provider}: ${r.model}` : r.model;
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
    "## Commands",
    "",
    commandRows.length
      ? ["| Task | Command |", "|---|---|", ...commandRows].join("\n")
      : "No commands were given. Re-run `ultraflow scaffold --test ...` or edit this file.",
    "",
    "## Model routing",
    "",
    "Source: the ultraflow plugin's config/models.json.",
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
      permissions: {
        allow: ["Bash(git status)", "Bash(git diff *)", "Bash(git log *)", "Bash(node --test*)"],
        deny: ["Read(./.env)", "Read(./.env.*)"],
      },
    },
    null,
    2,
  )}\n`;
}

function gitignore(root, dryRun) {
  const file = join(root, ".gitignore");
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
