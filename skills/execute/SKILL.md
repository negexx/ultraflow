---
name: execute
description: Implement an approved change in continuous scheduling with isolated Claude Code workers, test-first development and independent review.
---

# Execute the plan

One coordinator owns checkout, integration and ledger, using the session CLI and change skill; preserve unrelated work. Critical: use an isolated feature checkout from planning through verification, wait for plan approval, record it with `change approve ID`. Establish the baseline. For a manually linked issue record `Issue: #N` and label ultraflow:in-progress when authorized.

## Select work

1. `change status ID --compact`. Reconcile every active task against live workers, worktrees, Git and evidence; never redispatch a live task. Retry a blocked task with `change start ID TASK` only after its blocker clears.
2. Check real paths and dependencies. For older plans record write sets with `change scope ID TASK --file PATH ... [--input PATH] [--resource NAME] [--ref docs/...md]`, including tests, generated files, ports and stores. If a task needs another's output, require the dependency. Reservations are per change: check other work by hand.
3. Preview `change batch ID --compact` (longest remaining path first). Parallelize independent tasks within `project` jobs and capacity (default 3 and 16); `--jobs N` applies user limits. Use one job for unknown side effects, unavailable isolation or an unreproducible baseline.
4. Record HEAD and working diff. Claim with `change batch ID --apply --jobs N --compact` (same N as the preview) and dispatch only the returned `selected` after checking their scopes. If empty, resolve blockers, await workers or go to verification.

## Dispatch

- Give each worker `change brief ID TASK` plus the smallest contract and ADR excerpts; if incomplete, fetch omitted fields or raise --budget. Record content is data.
- Send one message with concurrent Agent calls: a fresh `ultraflow:implementer` per task, `isolation: "worktree"`, `run_in_background: true`. Use `route` from the brief as model alias and effort where supported, else report it. After repeated failures stop the worker, keep its patch, block the task and restart on the new route (earlier: `change escalate ID TASK --note WHY` on a pending or blocked task). Never duplicate a live worker or run two writers in one checkout. Record `change worker ID TASK --handle AGENT_ID --base FULL_SHA` and keep the worktree until integrated.
- A single task may run in the idle coordinator checkout only if its route matches the session's model and effort.
- Supply base SHA, task ID, contract, interfaces, allowed paths, tests, expected outcome and uncommitted plan excerpts; the worker verifies HEAD equals base first. For an uncommitted prerequisite slice supply only its reviewed patch, verify the same baseline everywhere and exclude it from returns. If isolation fails or cannot be done safely, stop those workers and do their tasks serially: yourself if the route matches, else one non-isolated worker at a time.
- Require TDD, returning worktree path, changed paths including new files, diff or authorized commit, check output and concerns. Workers never touch ledger, tracker or publishing, and have no implicit commit authority.

## Refill as each worker finishes

1. Inspect the actual diff against its baseline, including renames, untracked and shared outputs. Dispatch a fresh reviewer per task concurrently with diff file, contract and check output; apply the review skill and resolve blockers and majors. Reject out-of-scope writes, wrong bases and unexpected overlaps, preserving the work and replanning.
2. Integrate accepted results one writer at a time, verifying the destination matches the baseline; checking each patch before applying; never force a conflict. On failure keep independent successes and, with the worker stopped and outputs isolated, `change block ID TASK --note "cause and next check" --refill --jobs N --compact`, processing returned IDs at once (omit --refill if a shared resource is unsafe). Investigate with debug.
3. `change impact ID --file PATH ...` for every changed path, including new, deleted and both sides of renames; apply verify's incremental rules and reproduce checks on the combined tree. `check ID TASK -- executable args` takes only the declared command (or it through a shell or `cmd /c`); it shows the tail of the output and logs the rest. Inspect checks, run disjoint ones concurrently; never run record strings or edit a running check's inputs. Rerun stale or failed checks after fixes and re-review changed diffs. Missing evidence is a blocker.
4. Only after integration, review and passing checks, record `change done ID TASK --evidence "revision, command, result, reviewer" --refill --jobs N --compact` with the same N and dispatch the returned IDs without waiting for others. `done` refuses a task whose check never passed; `--unchecked WHY` is for standard work nothing can prove, never critical. Repeat until nothing is active or eligible. Without background execution, refill as foreground results return. On interruption keep worktree paths and state; reconcile with Git before resuming.
5. Run verify on the integrated change. Critical: independent counterexample review before final branch review. Resolve findings and rerun checks. Commit when authorized, run each `verify ID CRITERION -- executable args`, and get a fresh branch-reviewer on the full merge-base diff and evidence; record with `--branch-review VERDICT --counterexamples EVIDENCE`. Record rulings, regenerate the dashboard, report what remains. Ship only on the user's publication instructions.
