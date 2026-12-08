# ultraflow: design record

Status: built, not committed. The decisions below were made by the user on 2026-12-08. The longer research (screenshot check, tracker comparison, subagent frontmatter notes) stays in the emax repo under `docs/research/`.

## What it is

One Claude Code plugin that combines the parts of obra/superpowers and mattpocock/skills that are useful, and adds a GitHub Issues tracker, a workspace scaffold, fixed model routing, three execution modes, and a destructive-command guard.

## Decisions

| Topic | Decision |
|---|---|
| Name and location | `ultraflow`, in its own folder and repository, separate from emax |
| Licence | MIT. Both upstream sources are MIT, and MIT adds no copyleft obligations to the users of the plugin |
| Tracker | GitHub Issues through `gh`. `docs/backlog.md` when the folder is not a GitHub repo. ADRs in `docs/decisions/`. Required in standard and critical: one issue per approved spec, draft shown, created on the user's yes. Set to `ultraflow:in-progress` at start and `ultraflow:in-review` at ship |
| Projects board | Off. It needs the `project` token scope |
| Orchestrator | The main session, set in the project's `.claude/settings.json` (`sonnet`, `high`). A plugin cannot set it |
| Implementer, reviewer | Haiku 5.5, xhigh |
| Implementer in fast mode | Fast mode keeps the implementer dispatch. With no plan, the implementer takes one change and its check. The TDD rule still applies, except RED for docs and configuration |
| Commits | Standard and critical: the implementer commits each step after its check passes, one conventional commit per step on the current branch, so each review diffs `base..HEAD`. Fast: no implementer commit; the main session offers one. Nothing is pushed or opened as a PR without asking |
| Closing and cleanup | `Closes #n` in the PR closes the issue when it merges. At session start, cleanup removes the worktree under `.worktrees/` and its local branch once the PR is MERGED, with a clean tree and a local head equal to the PR head. It deletes the remote branch, closes a still-open issue, and removes `ultraflow:in-progress` and `ultraflow:in-review`. Never main or master. It runs at the next session start, not at the moment of merge. Standard mode works on the current branch, so cleanup does not touch it |
| PR review comments | Treated as findings from people or bots: each is checked against the code before anything changes. Injected at every session start, so auto-fix wake-ups carry the rule |
| Planner | Opus 5.5, medium |
| Branch reviewer | GPT-6.2 Sol, high, through codex in its read-only sandbox. Set by the user on 2026-12-08, after an earlier Opus 5.5 medium setting |
| Researcher, explorer | `commandcode/deepseek/deepseek-v4.1-flash`, fallback `opencode-go/deepseek-v4.1-flash`, both at `max` effort, through opencode in a read-only agent |
| Modes | fast, standard, critical. Not unified with the tiers in the global CLAUDE.md |
| Guard | PreToolUse on Bash and PowerShell, kept |
| Scaffold | Adapted from `bootstrap-claude-workspace`. Never overwrites. No project agents or commands |
| Skill researcher | `find-skills` (vercel-labs/skills). Installed project-scoped in this repository only, gitignored, not shipped in the plugin |

The first request listed a `1017` tag for DeepSeek. No such tag exists in the opencode list. The strings above are the ones the user gave, and they exist in `opencode models`.

## Modes

| Mode | Use it for | Flow |
|---|---|---|
| fast | docs, typos, config, a small isolated bug with an obvious cause | implement, verify, offer a commit |
| standard | features, multi-file changes, ordinary refactors | short brainstorm, tracker issue, short plan, TDD, implement, review per step, verify |
| critical | unsafe code, concurrency, security, auth, payments, architecture, migrations | brainstorm, tracker issue, planner, approval, worktree, TDD, one implementer per task, review per task, verify, branch review, offer a PR for a human (ask first) |

`lib/modes.mjs` classifies by text and paths. Critical signals win, then fast signals, and the default is standard. `--override` always wins. Critical patterns match whole words, and camelCase is split first. `session` and `token` count in request text only outside a documentation phrase, such as "session docs". File paths always count. This fixed two requests that were sent to critical mode, "fix typo in the session docs" and "rename the tokenizer helper".

## Routing

`config/models.json` is the single source. `agents/*.md` frontmatter must match it for the Claude agents, and `test/config.test.mjs` checks that.

External roles run through `scripts/ultraflow.mjs external <role>`. The prompt goes in on stdin. The model id and the effort are checked against patterns before they reach the shell.

- opencode: the effort becomes the model variant (`provider/model#max`). Every call uses the read-only agent from `lib/external.mjs`, defined through `OPENCODE_CONFIG_CONTENT` and requiring `--standalone`. Its permissions are `*: deny` with `read`, `grep`, `glob` and `list` allowed.
- codex: `codex exec --sandbox read-only --ephemeral -c model_reasoning_effort=<effort> -`.

Subagents accept Claude models only, so the researcher, explorer and branch reviewer are thin Haiku agents that call that CLI.

## Components

- Skills (11): brainstorm, plan, tdd, debug, verify, review, execute, ship, domain, tracker, skill-research. Rewritten on 2026-12-08 from the best practices of superpowers and mattpocock/skills. The comparison and each decision are in `docs/skills-comparison.md`.
- Commands (6): start, issue, verify, ship, scaffold, research-skills.
- Agents (6): implementer, reviewer, planner, branch-reviewer, researcher, explorer.
- Hooks: SessionStart injects the modes, the routing and the CLI path. PreToolUse runs the guard.
- CLI: `modes`, `tracker`, `external`, `scaffold`, `session`.

## Verified

- `npm test`: 102 tests pass.
- `claude plugin validate . --strict`: passes (exit 0); one directory-submission icon warning remains.
- opencode read-only agent, live: shell writes, edit-tool writes and execute-tool writes were all unavailable. Reads worked.
- opencode's built-in `plan` agent, live: it refused the edit tool but wrote a file through the shell. It is not used.
- codex `--sandbox read-only`, live: the file write was refused. A `workspace-write` control succeeded, so the test can detect writes.
- `#max` accepted by the DeepSeek researcher model and its fallback. An unknown variant is rejected, so the check is real.
- End-to-end calls through the CLI, live: the researcher answered `pong` and the branch reviewer answered `pong`.
- Guard: `rm -rf /` exits 2; the tests cover the other blocked cases.
- Docs (code.claude.com, fetched 2026-12-08): permission rule syntax (`Bash(git log *)`, exact `Bash(git status)`, `Read(./.env)`), deny evaluated before allow, `xhigh` supported for Haiku 5.5, `${CLAUDE_PLUGIN_ROOT}` substituted in agent and skill bodies.

## Still open

- Live check of `${CLAUDE_PLUGIN_ROOT}` inside an agent body. The Claude usage limit was reached during this session, so `claude -p` runs could not start. The docs confirm the behaviour; a live run is pending.
- Live check of the scaffold's permission rules (allowed `git status`, denied `Read(./.env)`). Blocked by the same limit. The syntax is documented.
- Live check that `effort: xhigh` takes effect on the Haiku agents. Documented as supported; not observed in a run.
- Free-text `init ultraflow` is not a defined entry point. Only `/ultraflow:scaffold` creates the workspace. A plain phrase may reach the user's own bootstrap skill instead; not tested, because `claude -p` is blocked by the usage limit.
- The Claude-native read-only agents (planner, reviewer) still have the Bash tool, so their read-only rule is an instruction, not an enforced permission.
- Author and owner are "negexx", matching `LICENSE`. Set on 2026-12-08 by the user.
- `find-skills` scored Medium risk in the installer's Snyk check. It is kept as a development tool only. Its SKILL.md suggests `-g -y`, which conflicts with this plugin's ask-first rule; the skill-research skill overrides that.
