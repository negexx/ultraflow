# ultraflow

A Claude Code plugin that combines the parts of obra/superpowers and mattpocock/skills I actually use, and adds:

- three execution modes (fast, standard, critical) chosen from the request,
- a GitHub Issues tracker with a local markdown fallback,
- a workspace scaffold for new projects,
- fixed model routing per role, with DeepSeek (opencode) and GPT-6.2 Sol (codex) called in read-only mode,
- a PreToolUse guard that blocks destructive shell commands.

Licence: MIT (see `LICENSE`).

## Requirements

- Node.js 22 or newer.
- `gh` installed and logged in (`gh auth login`), for GitHub Issues. Without it the tracker uses `docs/backlog.md`.
- `opencode` installed and logged in, with the DeepSeek V4.1 Flash models available, for the researcher and explorer.
- `codex` installed and logged in (`codex login`), with access to GPT-6.2 Sol, for the branch reviewer.

## Install

From Claude Code, add this folder as a marketplace and install the plugin:

```
/plugin marketplace add <path-to>/ultraflow
/plugin install ultraflow@ultraflow
```

The default scope is `user`, so the plugin is active in every repository on the machine. Use `--scope project` to enable it only for one repository.

## Use

| Command | What it does |
|---|---|
| `/ultraflow:scaffold [--test "..."] [--dry-run]` | Creates `.claude/CLAUDE.md`, `.claude/settings.json`, the ADR template and `.gitignore` lines. Never overwrites |
| `/ultraflow:start <request>` | Chooses fast, standard or critical, shows why, and runs that flow |
| `/ultraflow:issue [list \| create <title> \| close <n>]` | Works with the tracker |
| `/ultraflow:verify` | Runs the commands in `.claude/CLAUDE.md` and reports the real output |
| `/ultraflow:ship` | Commits, pushes and opens a PR, only when you ask. Never merges |
| `/ultraflow:research-skills` | Finds agent skills for the stack; installs only after you approve |

## After a merge

Ship opens the PR with `Closes #n`, so GitHub closes the issue when the PR merges. Nothing merges for you.

At the next Claude Code session start in that repository, ultraflow cleans up merged work: it removes the worktree under `.worktrees/` and its branch, deletes the remote branch, and closes the issue if it is still open. It keeps anything with uncommitted changes or commits the PR does not contain, and says what it kept. It runs at session start, not at the moment of the merge.

## First run in a new repository

1. Run `/ultraflow:scaffold` in the repository. It creates:
   - `.claude/CLAUDE.md`: the modes, the commands table, the model routing and the tracker in use,
   - `.claude/settings.json`: `"model": "sonnet"`, `"effortLevel": "high"`, and allow and deny rules,
   - `.claude/memory/README.md`,
   - `docs/decisions/0001-template.md`,
   - `.gitignore` lines for `.env`, `.env.*`, `.claude/settings.local.json` and `node_modules/`.
2. Existing files are kept. Nothing is committed.
3. Review `.claude/CLAUDE.md`, add any commands the scaffold could not detect, and commit when you are ready.

No agents or commands are written into the repository; the plugin supplies them.

## Modes

| Mode | Use it for | Flow |
|---|---|---|
| fast | docs, typos, config, a small isolated bug with an obvious cause | implement, verify, offer a commit |
| standard | features, multi-file changes, ordinary refactors | short brainstorm, tracker issue, short plan, TDD, implement, review per step, verify |
| critical | unsafe code, concurrency, security, auth, payments, architecture, migrations | full brainstorm, tracker issue, planner, your approval, worktree, TDD, one implementer per task, review per task, verify, branch review, offer a PR for you to review (ask first) |

The classifier (`lib/modes.mjs`) reads the request text and the paths you expect to touch. Critical words win over fast ones. Words match whole words only, so `author` and `tokenizer` do not match `auth` and `token`. `session` and `token` count as critical in the request text, except inside a documentation phrase such as "session docs"; file paths always count. Pass `--override` to pick a mode yourself.

## Model routing

Source of truth: `config/models.json`. The agents carry the same models in their frontmatter, and a test checks that they match.

| Role | Route | Model | Effort |
|---|---|---|---|
| orchestrator | this session | Sonnet 5.5 (`sonnet`) | high |
| implementer | Claude subagent | `claude-haiku-5-5` | xhigh |
| reviewer | Claude subagent | `claude-haiku-5-5` | xhigh |
| planner | Claude subagent | `claude-opus-5-5` | medium |
| researcher | opencode, read-only agent | `commandcode/deepseek/deepseek-v4.1-flash` (fallback `opencode-go/deepseek-v4.1-flash`) | max |
| explorer | opencode, read-only agent | same as researcher | max |
| branch-reviewer | codex, read-only sandbox | `gpt-6.2-sol` | high |

Subagents accept Claude models only, so the researcher, explorer and branch-reviewer are thin Haiku agents that call `scripts/ultraflow.mjs external <role>` with the prompt on stdin.

The external calls are read-only:
- opencode runs a read-only agent defined in `lib/external.mjs` and passed through `OPENCODE_CONFIG_CONTENT`. It can read, grep, glob and list. It has no shell, edit or execute tool. Effort is the model variant (`provider/model#max`).
- codex runs with `--sandbox read-only`.

The orchestrator cannot be set by a plugin. Set it in the project's `.claude/settings.json`. `/ultraflow:scaffold` writes `"model": "sonnet"` and `"effortLevel": "high"` for you.

## Guard

The guard (`hooks/guard.mjs`, PreToolUse on Bash and PowerShell) exits with code 2 and gives Claude the reason. It blocks:

- force pushes (`--force-with-lease` is allowed),
- `git reset --hard` and `git clean -f`,
- recursive deletes of a root, home or wildcard path,
- piping a download into a shell,
- destructive SQL (`DROP TABLE`, `DROP DATABASE`, `TRUNCATE TABLE`),
- writing a `.env` file.

It matches command text. It is a guard against mistakes, not a sandbox.

## Tracker

`ultraflow tracker kind` says which backend is active. Run `ultraflow tracker setup` once per GitHub repository to create the labels (`ultraflow:ready`, `ultraflow:in-progress`, `ultraflow:in-review`, `ultraflow:blocked`, `mode:*`).

The CLI path is printed on the `CLI:` line of the session context.

## Layout

```
.claude-plugin/   plugin and marketplace manifests
config/           models.json, the single source of routing
hooks/            SessionStart context and the PreToolUse guard
lib/              modes, guard, tracker, external model runner, scaffold, session context
scripts/          ultraflow.mjs, the command line used by skills, commands and agents
skills/           11 skills
commands/         6 slash commands
agents/           6 agents
docs/design.md    the design record
test/             node:test suite
```

## Development

```
npm test
claude plugin validate . --strict
```

`claude plugin validate . --strict` passes. It still reports one directory-submission warning (no icon), which is not part of the result.

## Verification status

| Claim | Status |
|---|---|
| Read-only opencode agent blocks shell, edit and execute writes; reads still work | Verified live (opencode 2.4.5) |
| opencode's built-in `plan` agent is read-only | **False**: it refused the edit tool but wrote a file through the shell. Not used |
| codex `--sandbox read-only` blocks file writes; `workspace-write` allows them | Verified live (codex 0.173.0, gpt-6.2-sol, high) |
| DeepSeek V4.1 Flash `#max` and fallback `#max` are accepted | Verified live |
| Researcher and branch reviewer calls work end to end through the CLI | Verified live with one-word prompts |
| `${CLAUDE_PLUGIN_ROOT}` is substituted in agent bodies | Documented (code.claude.com plugin components). A live agent run is still to do |
| Scaffold permission rule syntax (`Bash(git status)`, `Bash(git log *)`, `Read(./.env)`) | Documented: exact and prefix-wildcard forms, deny evaluated first. A live check is still to do |
| `effort: xhigh` on Haiku 5.5 | Documented as supported. A live run is still to do |

Claude-native read-only agents (planner, reviewer) keep the Bash tool. Their read-only rule is an instruction, not an enforced permission.

## Licence

MIT. See `LICENSE`. `NOTICE` lists the projects whose ideas this plugin adapts.
