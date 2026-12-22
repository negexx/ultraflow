# Ultraflow command reference

Run from the root of the project being developed. Prefix every line below with `node "D:\ultraflow\scripts\ultraflow.mjs"`, or use the path shown by the plugin. Node 22+ is required. IDs start with a lower-case letter and use up to 63 letters, digits or hyphens.

## Project

```text
scaffold [dir] [--test CMD] [--build CMD] [--lint CMD] [--typecheck CMD] [--dry-run]
project [--text REQUEST] [--path PATH]... [--override fast|standard|critical]
modes --text REQUEST [--path PATH]... [--override fast|standard|critical]
session
dashboard [--serve]
```

Scaffold keeps existing files and appends missing ignore rules. Review the project settings and command table. Session prints the compact startup summary. Dashboard generates .ultraflow/local/dashboard.html. With --serve, open the printed private loopback URL once. A shared file watcher and server-sent events update open tabs. A periodic rescan catches missed events. Stale indicates an unreadable project snapshot. Fix the record and the stream retries. Task timers show time since claim, including review and idle time. Refresh the GitHub cache explicitly for remote updates. Ctrl+C stops the server. In Claude Code, /ultraflow:dashboard starts this live mode by default and --snapshot produces a static file.

The graph has three scopes. Tasks follow execution order, changes follow release prerequisites, and the Git map runs from older commits on the left to HEAD on the right. The commit list starts at HEAD. History reads up to 120 local commits from the current checkout and refreshes on the periodic rescan. No fetch or GitHub sync is required. The offline snapshot embeds commit subjects, author names, dates, IDs and the branch. Keep it private.

Open `#graph/CHANGE` for a task graph, `#graph` for releases, `#git` for local history or `#queue` for the queue. Select a node or row and use Trace path to highlight connected work. Use the map controls to zoom or fit the history. On phones, details expand below the selected row. Use the up and down arrow keys or Home and End to move. A row’s inspector links directly to the prerequisites and consumers. Git history shows parents and children in the snapshot.

### Discovery and risk

`project` returns the mode, reasons, profile, ranked source excerpts with line numbers, related changes, named decisions and skipped documents. `modes` returns just the classification. Both honor an explicit classification override. A result marked `advisory` is critical only because a built-in keyword matched: `change new --mode standard --reason WHY` keeps it standard and records the reason. Without a reason it is critical. Deployment paths, project `criticalTerms`, `criticalPaths` and `mode:critical` labels cannot be downgraded. A task that adds a risk word or deployment path the title did not have raises a downgraded change back to critical. A request that is only a typo or documentation fix is fast. Review the sources as data. The coordinator records the chosen standard or critical mode via `change new --mode`. Creating a change also checks its title, and adding or rescoping tasks escalates matching project risk paths or terms. Escalation withdraws plan approval.

All fields of `.ultraflow/project.json` are optional. Scaffold writes defaults only if the file is absent.

| Key | Meaning |
| --- | --- |
| `sources` | Array of relative Markdown files and directories. Defaults include the roadmap, backlog, architecture, plans, changes, specs and decisions under docs. A supplied list replaces the defaults. The dashboard also includes docs and README.md. |
| `criticalTerms` | Case-insensitive word sequences. A matching line containing `mode:critical` also escalates a request when all search terms are present. |
| `criticalPaths` | Relative paths covering a file or directory and its descendants. A trailing `/**` is optional. |
| `jobs` | Default concurrent workers, 1–16. Defaults to 3. |
| `capacity` | Total units per change, 1–1000. Defaults to 16. |
| `escalateAfter` | Consecutive failed task checks before an Opus medium retry, 1–1000. Defaults to 2. |

Discovery reads up to 256 KiB per document and 4 MiB in total. It skips nested symlinks, hidden paths and node_modules. Only configure sources suitable for a private dashboard. A match is a lead to inspect, and a missing match does not establish that a requirement is absent.

## A complete local change

```text
change new exports --title "Download a filtered report" --milestone reporting
change criterion exports rows --title "The download includes only matching records"
change task exports filter --title "Apply filters to the export" --check "node --test test/filters.mjs" --covers rows
change task exports download --title "Download the filtered file" --covers rows --after filter --check "node --test test/export.mjs"
change status exports
change start exports filter
check exports filter -- node --test test/filters.mjs
change done exports filter --evidence "Record actual test results and independent review here"
change start exports download
check exports download -- node --test test/export.mjs
change done exports download --evidence "Record actual test results and independent review here"
change decision exports --note "Stream rows to bound peak memory"
change review exports --evidence "Record integrated checks, reviewer, remaining risks and rollback"
change archive exports --note "Link updated canonical spec and accepted release"
```

To record a whole plan in one call, pipe JSON to `change apply ID`:

```sh
change apply exports <<'JSON'
{"title":"Download a filtered report",
 "criteria":[{"id":"rows","title":"Only matching records","check":"node --test test/integration.mjs"}],
 "tasks":[{"id":"filter","title":"Apply filters","check":"node --test test/filters.mjs","covers":["rows"],"files":["src/filter.mjs"]}]}
JSON
```

It takes `title`, `mode`, `reason`, `milestone` and `requires` for a new change, `criteria` (`id`, `title`, `check`, `cases`) and `tasks` (`id`, `title`, `check`, `covers`, `after`, `files`, `inputs`, `refs`, `resources`, `cost`, `units`, `complexity`, `failureCost`, `needs`, `decisions`). The same rules as the single commands apply. Unknown fields are refused, and a bad entry saves nothing. On an existing change it adds criteria and tasks.

Commands that edit a plan reply with the change's id, mode, stage and progress, plus whatever blocks it. `change status ID` returns the full record.

Use your own test runner and file paths. The review and archive lines show separate steps. Commit the work before `change review`. Publish a reviewed change before archiving it. Replace the example evidence with real results. Repeat --after or --covers for multiple edges. An omitted mode defaults to standard unless a critical signal applies. Every criterion must map to a task before execution. Use `change status` for all changes, or supply an ID to see the task graph and history.

- `change block ID TASK --note WHY` suspends an active task. Start it again when unblocked.
- `change reopen ID TASK --note WHY` resets completed work, descendants and the review while retaining history.
- `check` runs only the explicit executable and arguments after --, directly, and only when they match the task's declared check (quoting aside). Wrap a compound check in `bash -c "..."`, and a Windows batch tool in `cmd /c`, for example `check ID TASK -- cmd /c npm test` (`cmd //c` in Git Bash, which would otherwise turn /c into a path). Review the command first. No command from a file is executed automatically. Output is saved under `.ultraflow/local/logs/`. `check` and `verify` print the log path first, then the last 5 lines of a pass or the last 60 lines of a failure (at most 8 KB). A command that waits for input waits silently; read the log. A failed, interrupted or stale run blocks completion until a successful rerun. If the plan changes during a check, run the check again. `done` needs a passing run since the task last started. In a standard change, `change done ID TASK --evidence E --unchecked WHY` records that no command can prove the task, and the pull request says so. A critical change takes no unchecked task.
- `change scope ID TASK --check CMD` corrects the declared check of a pending or blocked task.
- A critical change needs `change approve ID --note WHO` before any task starts, a branch other than main, master or the remote default, and `--branch-review VERDICT` on its review. New critical records also require `--counterexamples EVIDENCE`. Changes to scope, named decisions, regression findings, tasks or criteria withdraw the approval.
- `change review` refuses uncommitted work and records the commit. Shipping refuses any later change outside .ultraflow/changes/.
- Approvals, reviews, waivers and evidence are attestations: the CLI records what it is told and cannot verify who said it.
- Archive only after delivery. Archived changes are immutable through the CLI. Keep each change under 1 MiB. Split longer efforts by milestone.
- If a writer crashes, confirm no job is using the reported .lock file before removing that lock alone. Check the record against Git before resuming.

## Integrated acceptance and decisions

This example assumes the project already has the named test commands. Replace them with commands that prove your own requirements.

```text
change new reports --title "Filter downloadable reports"
change decision reports ordering --status accepted --note "Keep the visible sort order, including ties"
change criterion reports parity --title "Exports match the displayed rows" --check "node test/parity.mjs" --cases 12
change task reports csv --title "Write the CSV" --covers parity --file src/csv --decision reports/ordering --check "node --test test/csv.mjs"
change start reports csv
check reports csv -- node --test test/csv.mjs
change done reports csv --evidence "Record the revision, result and reviewer"
```

After integrating and committing the code, verify the criterion separately.

```text
verify reports parity -- node test/parity.mjs
change status reports
change review reports --evidence "Record the independent review and rollback evidence"
```

Without `--cases`, exit zero passes. With `--cases 12`, stdout must contain a single JSON object such as `{"passed":12,"failed":0,"skipped":0}`. Send logs to stderr. Output is limited to 64 KiB. A count mismatch, skipped test, failed case, malformed report or nonzero exit blocks review. A project supplies its own test adapter. Check the runner with a negative control so that disabled checks cannot appear to pass.

The dashboard distinguishes **planned**, **implemented** (all mapped tasks completed), **verified** (independent command passed) and **reviewed** (verified and included in a recorded review). A manual criterion without a declared acceptance command stays implemented. Existing records keep working. Review evidence is an attestation. Ultraflow cannot establish who reviewed the change or what a test actually covers.

Verification requires all tasks done and current inputs. In a repository with a commit, it also requires clean code and records the commit. Later ledger-only commits preserve results. Code changes make results stale. Outside version control there is no revision binding. Rerunning verification clears the previous review. Inspect a pending run before retrying it. Reopening work clears integrated evidence.

Use `change contract ID CRITERION --check CMD [--cases N]` to add or correct a check on an existing criterion. It retains any existing case count unless replaced. This plan change clears integrated evidence, review and approval.

Record a decision with `change decision ID KEY --status open|accepted|deferred|superseded --note TEXT`. Update the same key to preserve the event history. Only accepted decisions satisfy `--decision ID/KEY`. Open decisions block plan approval and review. A plain `change decision ID --note TEXT` remains a history entry. Avoid secrets in tracked notes.

For critical work, have a fresh reviewer try to falsify each invariant. Reproduce candidates and link each confirmed counterexample to a new or reopened pending task.

```text
change challenge reports --regression csv --note "Rows with identical timestamps changed order"
change review reports --evidence "Integrated results and rollback" --branch-review "Independent verdict" --counterexamples "Cases attempted, outcomes and remaining limits"
```

These are separate steps. Reapprove critical plans after changes, implement and check each regression, rerun verification and obtain independent review before the second command. A waiver cannot satisfy a regression.

## Parallel execution

In Claude Code, /ultraflow:start and /ultraflow:resume coordinate the workers. The CLI handles selection and records. Running a batch command alone launches no agents or shell commands.

```text
change new reports --title "Read reports on web and mobile"
change criterion reports parity --title "Both clients show the same report totals"
change task reports web --title "Render web totals" --covers parity --file web --check "node --test web/test.mjs"
change task reports mobile --title "Render mobile totals" --covers parity --file mobile --check "node --test mobile/test.mjs"
change task reports compare --title "Compare both outputs" --covers parity --after web --after mobile --file test/parity.mjs --check "node --test test/parity.mjs"
change batch reports
change batch reports --jobs 2 --apply
```

The preview selects web and mobile together. With --apply the coordinator claims the current selection atomically in that checkout. Dispatch only the returned selected IDs. The active field lists previously active tasks. Compare becomes eligible once both clients have been integrated, checked, reviewed and marked done. A blocked task keeps its descendants waiting. Unrelated work can continue.

- Repeat --file for every file or directory a task may change, including tests and build outputs. Use literal project-relative paths. Overlap checks ignore case and include descendants. Treat symlinks, generated aliases and shared side effects conservatively. These declarations guide scheduling and do not enforce filesystem permissions.
- Repeat --input PATH for files or directories read by a task. Overlapping readers may run together. An overlapping writer waits. Record actual producer dependencies with --after. Use --ref docs/decisions/NAME.md for relevant contracts and ADRs. Use optional --cost N (1 to 1000, default 1) to estimate relative work in a consistent unit. The priority score adds the task cost to the longest unfinished successor path. Larger scores go first. Ties favor fewer conflicts and then insertion order.
- Repeat --resource SLUG for exclusive resources such as a test database or browser session. For older plans, replace the entire scope of a pending or blocked task with `change scope ID TASK --file src/report --file test/report.mjs --resource report-db`. Include all inputs, resources and references again. A previously specified cost remains unless replaced. Undeclared write paths force solo execution.
- Use `--units N` on task or scope with file paths. Each worker reserves one unit by default. Capacity limits simultaneous load, while `--cost` estimates duration. A command-line job count overrides the default jobs and still respects capacity.
- Rate each task with `--complexity trivial|easy|medium|hard|extreme` and `--failure-cost low|medium|high` on `change task`. A missing rating counts as medium, and records that say `normal` or `high` complexity read as medium or hard. The matrix and the effort for each model are in [config/models.json](../config/models.json): Haiku at high effort, Sonnet and Opus at medium.

  | Complexity | Low failure cost | Medium | High |
  | --- | --- | --- | --- |
  | trivial | Haiku | Haiku | Sonnet |
  | easy | Haiku | Sonnet | Sonnet |
  | medium | Sonnet | Sonnet | Opus |
  | hard | Sonnet | Opus | Opus |
  | extreme | Opus | Opus | Opus |

- Failed checks count toward `escalateAfter` until a check passes. To request an earlier escalation, stop the worker and run `change escalate ID TASK --note WHY` on a pending or blocked task. Read `routes` in the batch result or `route` in the brief. The coordinator uses the suggested alias and effort when starting the next worker. The CLI cannot change a running model.
- --jobs accepts 1 through 16, defaults to 3 and counts active workers. Use 1 for serial execution. Keep the same job limit on each refill. Only one coordinator should integrate changes. Reservations cover one change in one checkout. Coordinate other projects or changes separately.
- A worker uses an isolated Git worktree. On existing projects, merge `"worktree": {"baseRef": "head"}` into .claude/settings.json for [current-branch isolation](https://code.claude.com/docs/en/worktrees) and ignore .claude/worktrees/. Verify each base before editing. Run serially if the approved inputs cannot be reproduced.
- On interruption, compare active tasks to Git worktrees and running workers before resuming. Keep any unmerged patches. If a worker cannot finish, record a blocker with its path and next check. Do not mark a task done until its result is verified in the coordinator checkout.

## Continuous execution

Use the following after a successful integration of web while mobile is still running. Substitute real evidence. The last line handles a stopped worker in place of completing that worker.

```text
change status reports --compact
change brief reports web --budget 6000
change impact reports --file web/index.mjs --file web/test.mjs
change done reports web --evidence "revision, check result and reviewer" --refill --jobs 2 --compact
change block reports mobile --note "cause and next check" --refill --jobs 2 --compact
```

With --refill the completion or blocker and the next eligible claims share one lock and one state update. Dispatch only the returned selected IDs. Downstream work waits for every prerequisite. An empty selection with active workers means wait for a result. The CLI provides reservations. Claude Code runs the agents. When using foreground agents, refill as results become available.

Use --compact on status, batch or refill to limit coordinator output. A brief defaults to 6000 UTF-8 bytes including JSON formatting (1024 to 32768). It includes scoped criteria, dependencies, inputs and references. When complete is false inspect the missing information in change status ID before editing. The byte limit applies to the brief, not Claude’s full context.

For impact, include all affected paths, even untracked or removed files. The planner suggests matching task checks and dependent checks. Critical, unscoped, unknown or shared configuration changes can require a full run. Inspect suggestions before execution. Use the full suite when uncertain and for final verification. No test results are cached as proof of new work.

## Recovery

When a background agent starts, `change worker ID TASK --handle AGENT_ID --base FULL_SHA` records a private association for that claim. `change status ID --compact` reports current associations for reconciliation with Claude Code and Git. A retry ignores the old handle.

Every ledger save attempts an atomic private mirror under .ultraflow/local/checkpoints/. Keep the primary record in version control. The local mirror covers that checkout only and may belong to a different branch after switching. Check the branch, worktrees, actual diffs and running checks first.

```text
change recover reports
change recover reports --apply
```

The first command previews the local checkpoint. Use the second only for an unexpectedly missing or damaged record after confirming the ID and branch. A valid primary cannot be overwritten. Damaged text is preserved privately before replacement. Reconcile active workers and rerun interrupted checks. Recovery never starts a worker, runs a saved command or publishes anything.

## Milestones

Within a plan, repeat `--after TASK` for local dependencies. On a single task, repeat `--needs OTHER/TASK` to wait for checked completion or `--needs OTHER` to wait for an archived release. Create the producers first. A waived producer cannot satisfy a checked edge. Dependencies must be acyclic. Use `--requires` at change creation only when the whole change needs the release.

For example, `change task delivery send --title "Send report" --covers sent --needs reports/csv --decision reports/ordering --file src/send --check "node --test test/send.mjs"` leaves other delivery tasks independent. Inspect `waitingTasks` for blockers. When an upstream input changes, reopen affected completed tasks, or stop and block active workers before restarting. The CLI checks records in the same checkout. Confirm that the actual producer code has been integrated before dispatch.

Group deliverables at creation with --milestone SLUG. Add --requires CHANGE for each accepted release that must precede implementation. For example, `change new delivery --title "Schedule reports" --milestone reporting --requires exports` can be planned while exports is in progress. Start becomes available when exports is archived. Dependencies must already exist and cannot reference the new change. A missing dependency keeps the change waiting. Omit these flags for standalone work.

## GitHub

Use an authenticated GitHub CLI for github.com. Run `gh auth login` and `gh auth status`. Project writes may require `gh auth refresh -s project`. Use the exact repository name and an existing Project owned by the given user or organization.

```text
github sync exports --repo OWNER/REPO --project OWNER/7
github sync exports --repo OWNER/REPO --project OWNER/7 --apply
github ship exports --repo OWNER/REPO --project OWNER/7
github preflight exports --repo OWNER/REPO --project OWNER/7
github ship exports --repo OWNER/REPO --project OWNER/7 --verified FULL_HEAD_SHA --apply
github refresh --repo OWNER/REPO [--project OWNER/7]
dashboard
```

The first sync and ship above are offline previews. Preflight uses read-only Git and GitHub queries. It checks the feature branch, destination, committed change record, tracked private files, working tree and existing links. It can check a supplied --verified SHA. It never uses --apply. It cannot prove write permission or that tests passed. Omit --project for issue and PR tracking only. Sync creates or reuses the issue by its visible change marker. Ship also handles sync, pushes the verified commit to the current branch name on origin and creates a draft against the repository default. It requires a clean checkout, matching origin, a change reviewed at this commit and full SHA from `git rev-parse HEAD` after verification. Inspect the preview for confidential text. Existing issues and PR descriptions are preserved. Merging the PR can close its linked issue. Refresh caches the latest 100 issues and 100 PRs, and optional Project metadata.

Use a single publishing checkout. Search indexing and network interruptions can delay remote discovery. Check the destination after partial failures. Never reuse IDs. If a matching issue is closed or a branch has an unrelated PR, reconcile on GitHub before retrying. The cache holds one repository per checkout. A new clone can rediscover marked issues, but Project membership receipts are local.

## Standalone tracker

```text
tracker kind
tracker setup
tracker list [--label NAME]
tracker create --title TEXT [--label NAME]...
tracker comment NUMBER --backend github
tracker relabel NUMBER --backend github [--add NAME] [--remove NAME]
tracker close NUMBER --backend github [--comment TEXT]
```

Create and comment read the body from stdin. Standalone tracker commands act immediately. Setup creates or updates the Ultraflow labels. Check kind first. Pass --backend github to require GitHub, or --backend local to explicitly use docs/backlog.md offline. For numbered operations in a GitHub checkout with a local backlog, select the intended backend. A GitHub outage must never retarget a remote issue number. Local backlog entries and managed changes are separate. Avoid creating two issues for the same work.
