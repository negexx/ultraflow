# Ultraflow command reference

Run from the root of the project being developed. Prefix every line below with `node "D:\ultraflow\scripts\ultraflow.mjs"`, or use the path shown by the plugin. Node 22+ is required. IDs start with a lower-case letter and use up to 63 letters, digits or hyphens.

## Project

```text
scaffold [dir] [--test CMD] [--build CMD] [--lint CMD] [--typecheck CMD] [--dry-run]
modes --text REQUEST [--path PATH]... [--override fast|standard|critical]
session
dashboard [--serve]
```

Scaffold keeps existing files and appends missing ignore rules. Review the project settings and command table. Session prints the compact startup summary. Dashboard generates .ultraflow/local/dashboard.html. With --serve, open the printed private loopback URL once. A shared file watcher and server-sent events update open tabs. A periodic rescan catches missed events. Stale indicates an unreadable project snapshot. Fix the record and the stream retries. Task timers show time since claim, including review and idle time. Refresh the GitHub cache explicitly for remote updates. Ctrl+C stops the server. In Claude Code, /ultraflow:dashboard starts this live mode by default and --snapshot produces a static file.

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

Use your own test runner and file paths. The review and archive lines show separate steps. Commit the work before `change review`. Publish a reviewed change before archiving it. Replace the example evidence with real results. Repeat --after or --covers for multiple edges. An omitted mode defaults to standard. Every criterion must map to a task before execution. Use `change status` for all changes, or supply an ID to see the task graph and history.

- `change block ID TASK --note WHY` suspends an active task. Start it again when unblocked.
- `change reopen ID TASK --note WHY` resets completed work, descendants and the review while retaining history.
- `check` runs only the explicit executable and arguments after --, directly with inherited output, and only when they match the task's declared check (quoting aside). Wrap a compound check in `bash -c "..."`, and a Windows batch tool in `cmd /c`, for example `check ID TASK -- cmd /c npm test` (`cmd //c` in Git Bash, which would otherwise turn /c into a path). Review the command first. No command from a file is executed automatically. A failed, interrupted or stale run blocks completion until a successful rerun. If the plan changes during a check, run the check again. `done` needs a passing run since the task last started. In a standard change, `change done ID TASK --evidence E --unchecked WHY` records that no command can prove the task, and the pull request says so. A critical change takes no unchecked task.
- `change scope ID TASK --check CMD` corrects the declared check of a pending or blocked task.
- A critical change needs `change approve ID --note WHO` before any task starts, a branch other than main, master or the remote default, and `--branch-review VERDICT` on its review. A new task, criterion or check withdraws the approval.
- `change review` refuses uncommitted work and records the commit. Shipping refuses any later change outside .ultraflow/changes/.
- Approvals, reviews, waivers and evidence are attestations: the CLI records what it is told and cannot verify who said it.
- Archive only after delivery. Archived changes are immutable through the CLI. Keep each change under 1 MiB. Split longer efforts by milestone.
- If a writer crashes, confirm no job is using the reported .lock file before removing that lock alone. Check the record against Git before resuming.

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
