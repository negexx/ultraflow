# Ultraflow

**Plan, implement and review changes in Claude Code.** Ultraflow keeps the acceptance criteria, task dependencies and verification evidence alongside your code. Independent tasks can run in parallel. Open the live dashboard to see what is running, what is blocked and why.

[Quick start](#quick-start) · [Workflow](#how-a-change-moves-through-ultraflow) · [Dashboard](#live-dashboard) · [Recovery](#resume-interrupted-work) · [CLI reference](docs/cli.md)

## Quick start

You need Claude Code, Git and Node.js 22 or later. Ultraflow uses Node.js built-ins. There is no dependency installation step. GitHub CLI is optional for local work.

### Install

In Claude Code, add Ultraflow as a marketplace and install the plugin from the default branch.

```text
/plugin marketplace add negexx/ultraflow
/plugin install ultraflow@ultraflow
```

Restart Claude Code. To try the exact version in a pull request, check out its branch and launch Claude Code from your target project with the absolute path to that checkout.

```sh
claude --plugin-dir /absolute/path/to/ultraflow
```

### Run your first change

Start in the project you want to develop. Replace `node --test` with that project's test command. The first command previews what the scaffold would write.

```text
/ultraflow:scaffold --test "node --test" --dry-run
/ultraflow:scaffold --test "node --test"
/ultraflow:start Let users export their filtered orders as CSV and JSON
/ultraflow:dashboard
```

Scaffolding preserves existing files and adds missing ignore rules. Review the proposed settings, project profile, instructions, principles, roadmap and architecture decision template before committing them.

### Bring an existing project

Start with a milestone name or a short description. Ultraflow searches Markdown plans, backlog entries, specifications and decisions, then shows relevant changes before planning. It checks project risk terms, paths and matching `mode:critical` labels. Read the source before acting on a match.

The optional `.ultraflow/project.json` lets a project choose its own vocabulary and worker limits. For example, a reporting service might use this profile.

```json
{
  "sources": ["docs", "design/decisions"],
  "criticalTerms": ["retention policy", "account deletion"],
  "criticalPaths": ["src/audit", "src/retention"],
  "jobs": 3,
  "capacity": 4,
  "escalateAfter": 2
}
```

In this example, a worker reserving three units can run alongside one worker reserving a single unit. A task that fails its check twice gets an Opus medium recommendation on retry. The coordinator controls dispatch. Model aliases remain unpinned.

## How a change moves through Ultraflow

For the export request, first define what both formats must preserve. A useful acceptance criterion is that the exported order IDs match the filtered view, even when the result is empty.

```mermaid
flowchart LR
    A["Agree on export rules"] --> B["Verify shared filter"]
    B --> C["CSV writer"]
    B --> D["JSON writer"]
    C --> E["Compare exported IDs"]
    D --> E
    E --> F["Review and verify"]
```

The two writers can run in isolated worktrees once the filter passes. A reviewer checks each result against the same contract. The comparison waits for both writers. If CSV fails, JSON can still finish.

| Mode | When it fits | Review and verification |
| --- | --- | --- |
| **Fast** | Small, isolated fixes | Reproduce, implement and verify. No change record required. |
| **Standard** | Features and multi-file refactors | Agree on a spec, map criteria to tasks, test first and review each result. |
| **Critical** | Access control, migrations, deployment or breaking changes | Add independent design review, explicit plan approval, isolation, full branch review and rollback evidence. |

### What the CLI enforces

- A task is done only after its declared check passed. A standard change can waive that with a recorded reason; a critical one cannot.
- A review is bound to a commit. Code committed afterwards cannot be shipped without a new review.
- A critical change needs a recorded plan approval before work starts, a branch other than the default, and a branch-review verdict.
- A declared acceptance check must pass on the integrated code before review. A counted suite also needs the expected number of passes with zero failures and zero skips.
- New critical plans require an independent counterexample review record. Each confirmed finding links to a regression task whose check must pass.

The CLI cannot tell who approved or reviewed. Those entries are records, not proof.

### Command guard

A hook refuses some destructive Bash and PowerShell commands: force pushes, `git reset --hard`, `git clean -f`, recursive deletes of a root, home or wildcard path, downloads piped into a shell, destructive SQL given to a database client, and writes to `.env` files.

It is a safety net for mistakes, **not a sandbox**. It reads command text, so it misses anything hidden from that text: scripts and programs that do the damage themselves, variables and aliases that expand to a command, encoded PowerShell, SQL sent from code or from a file, other destructive commands such as `git checkout -- .` or deleting a remote branch, and file edits made with the Write or Edit tools. Keep your permission settings on.

For a larger initiative, use `/ultraflow:milestones` to identify independently useful releases. An accepted release unlocks dependent changes. Within a change, tasks unlock as their prerequisites are verified.

A single task can depend on a checked task in another change. For instance, an export writer can start when a filter contract passes, while rollout waits for the entire reporting release. Reopening the filter flags stale dependent work. A task can also reference an accepted decision from an earlier plan. See the [worked example](docs/cli.md#integrated-acceptance-and-decisions).

### Parallel execution

- **Priority** follows the longest remaining dependency path. Give expensive tasks a relative cost when equal estimates would be misleading.
- **Concurrency** defaults to three implementers per change. A finished task frees a slot immediately after review, integration and verification. Each worker needs reproducible inputs and an isolated checkout.
- **Conflicts** serialize overlapping writes, writes to another task's inputs and access to exclusive resources. Tasks with undeclared writes run alone. Reservations apply to one change in one checkout.
- **Overhead** stays low: `change apply` records a plan in one call, plan edits reply briefly, and check output is logged with only its tail shown.
- **Context** comes from a bounded task brief with the relevant criteria, paths, decisions and prerequisite evidence. The coordinator resolves omissions before dispatch.
- **Verification** follows affected paths and downstream tasks during implementation. Unknown impact calls for the full suite. Final verification runs the full project checks.

See [parallel execution](docs/cli.md#parallel-execution) for scope declarations, worktree settings and worker limits. The CLI reserves work. Claude Code dispatches the agents.

### Model routing

| Responsibility | Default |
| --- | --- |
| Architecture and planning | Opus, medium effort |
| Implementation | Haiku, Sonnet or Opus, by task complexity and failure cost ([matrix](docs/cli.md#parallel-execution)). Sonnet, medium effort, when unrated. |
| Task review | Sonnet, medium effort |
| Independent branch review | Opus, medium effort |
| Exploration and research | Haiku, high effort. Sonnet, medium effort, when sources conflict. |
| Coordination | Current Claude Code session. New scaffolds select Sonnet, medium effort. |

The [routing configuration](config/models.json) and [agent definitions](agents) are checked together by the test suite. Existing project settings are preserved.

## Live dashboard

Run `/ultraflow:dashboard` and open the private local URL once. Saved tasks, checks, documents and cached GitHub data update automatically while the server runs. A dropped connection reconnects automatically. A restarted server prints a new URL.

| View | What to look for |
| --- | --- |
| **Queue** | Suggested workers, blockers, elapsed time, acceptance stages, conformance counts and regression findings |
| **Graph** | Interactive branch map for task dependencies, release dependencies and local Git history |
| **Plans and Decisions** | Specifications, architecture records, decision status and the tasks using each decision |
| **Docs and GitHub** | Project documentation and the latest explicitly refreshed issues and pull requests |

The dashboard opens on active work or recent Git history. Select a node or row to inspect evidence and dependencies. Zoom in to read labels or fit the graph to see more branches. **Trace path** dims unrelated branches. The **to check** control cycles through blockers, failed checks and missing inputs. Use ↑ and ↓ to move between rows, Home and End to jump, or `/` to search commits, plans and documents. On phones, tap a row to expand its details in place. Use `/ultraflow:dashboard --snapshot` for a standalone HTML file.

**Keep dashboard files and URLs private.** They can contain documentation, check evidence, cached GitHub data and up to 120 commits reachable from HEAD, including author names, dates, subjects and IDs. The live server listens on loopback. Snapshot files stay under `.ultraflow/local/`.

## Resume interrupted work

Run `/ultraflow:resume` or `/ultraflow:resume ID`. The coordinator checks active workers, Git worktrees and pending verification before claiming more tasks.

| Location | Contents | Version control |
| --- | --- | --- |
| `.ultraflow/project.json` | Optional project risk rules, sources and capacity | Commit reviewed configuration |
| `.ultraflow/changes/` | Per-change tasks, decisions and evidence | Commit reviewed records |
| `docs/` | Roadmap, specifications, plans and decisions | Commit reviewed documents |
| `.ultraflow/local/` | Checkpoints, worker handles, snapshots and GitHub cache | Keep private and ignored |

Checkpoints preserve workflow state. Use Git to protect code. If a record is missing or damaged, [preview recovery](docs/cli.md#recovery) and check the branch before restoring. Recovery refuses to overwrite a valid plan.

## GitHub workflow

Authenticate with `gh auth login` and confirm the account with `gh auth status`. Replace `ID` with the change slug and `OWNER/REPO` with the intended destination.

```text
/ultraflow:github sync ID --repo OWNER/REPO
/ultraflow:github preflight ID --repo OWNER/REPO
/ultraflow:github refresh --repo OWNER/REPO
```

Sync previews an issue. Preflight checks the branch, reviewed change and destination. Refresh reads remote status. Use `/ultraflow:verify` before requesting `/ultraflow:ship`. The [publication commands](docs/cli.md#github) support a linked draft pull request and optional GitHub Project membership.

Review the destination, exact commit and public text before authorizing a write. Standalone issue commands can write immediately. Session startup never publishes or deletes branches.

## Develop Ultraflow

Run these checks from the plugin source root.

```sh
node --test
node --check dashboard/app.js
node --check dashboard/graph.js
node --check dashboard/live.js
claude plugin validate . --strict
```

The test matrix covers Node.js 22 and 24 on Windows and Linux. Tests use temporary repositories and simulated GitHub responses. Run `node scripts/package.mjs` to build a ZIP and SHA-256 checksum under `.ultraflow/local/` from committed files at `HEAD`.

### Exercise parallel execution

Run `npm run benchmark -- --runs 3` for repeated offline comparisons of one and two worker slots. Each run creates a temporary Git repository with two isolated worktrees, demonstrates two failing checks, integrates deterministic fixture edits, restores a missing ledger from its checkpoint, verifies both cases and builds a dashboard. The report includes raw end-to-end times in milliseconds, worker batches and case counts. Runs alternate order. Timings include Git and CLI startup and do not predict model throughput.

`npm run test:live` is an optional paid integration test requiring an authenticated Claude Code CLI with restricted mode. It starts two Claude Code implementer sessions in temporary worktrees using this plugin. Only the fixture JSON changes are accepted. The harness runs the trusted checks. It does not publish changes or exercise the interactive coordinator. CI uses the offline version.

[MIT license](LICENSE)
