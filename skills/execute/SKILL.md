---
name: execute
description: Use to carry out an approved plan. The orchestrator dispatches one implementer per step, keeps a ledger that survives compaction, checks each result itself and reviews it before the step counts as done.
---

# Execute

The main session is the orchestrator (Sonnet 5.5 at high effort, set in `.claude/settings.json`). It plans, dispatches, checks and records. It does not write large amounts of code itself.

## Before the first step

- If the current branch is the default branch, ask before changing any file.
- Steps commit on the current branch, one commit per step. Nothing is pushed and no PR is opened here; ship asks first.
- Standard mode: work in the current checkout. Critical mode: work in a git worktree. If you are already in a linked worktree, use it. Otherwise create one under `.worktrees/`, after `git check-ignore -q .worktrees` confirms the folder is ignored. If it is not ignored, add it to `.gitignore` and commit that first.
- Create the ledger at `docs/plans/<plan-slug>.progress.md`. Its first line is `# Ledger: plan <path to the plan>`. Its second line is `Issue: #<n>`, the number of the tracker issue from the tracker step (or the backlog item). Each ruling, completed step and blocker gets one line.
- Relabel that issue: remove `ultraflow:ready`, add `ultraflow:in-progress` (tracker skill), before the first step.
- After a compaction, read the ledger and `git log`, then resume at the first step that has no `complete` line. Do not redo finished steps.

## Each step

1. Record the base commit (`git rev-parse HEAD`). After the implementer commits the step, the review diff is `git diff <base>..HEAD`.
2. Dispatch the `implementer` agent with the step text, the files it names, the interfaces it uses, its check, and this closing instruction: "End your report with one line: Status: DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED." Pass facts by pointer (spec path, plan path, commit ids), not by pasting earlier history. For a step with real logic across several modules, set the model override to `sonnet`.
3. Read the status:
   - DONE: run the step's check yourself. Do not trust the report. Then confirm the commit with `git log --oneline <base>..HEAD`. No new commit means the step is not done.
   - DONE_WITH_CONCERNS: read the concerns. Resolve any that affect correctness before running the check.
   - NEEDS_CONTEXT: supply the missing fact and dispatch the same step again. Do not guess.
   - BLOCKED: find the cause. A plan defect gets a ruling (below). Anything beyond your authority: stop and ask.
4. Dispatch the `reviewer` agent for the step (review skill). The step counts as done only when the check passes and the review has no blockers. If the reviewer returns no report, dispatch it once more. If it still returns none, write `Step N: review not run` in the ledger. A step with no review is not done.
5. Append `Step N: complete (commits <base7>..<head7>, check: <command> -> pass)` to the ledger.
6. A step that fails its check twice: stop and ask the user. Do not try a third time without new information.

## Rulings, not stalls

Plans have gaps. When the spec and the plan do not settle a conflict or an ambiguity, decide it, write `Ruling: <what you decided> — <why> — <what it costs if wrong>` in the ledger, and continue.

Stop and ask only for these:
- an irreversible or destructive operation,
- anything security-sensitive,
- an outward action: a push to a shared branch, a merge, a publish, or a PR,
- a plan so broken that every path forward is a guess.

Do not deviate from the plan without a ledger ruling.

## Parallel work

Steps may run in parallel only when they have no blockers and share no files. Send their dispatches in one message. In critical mode, each parallel implementer works in its own worktree. Merge the branches yourself, in step order, and run the check again after each merge.

## Finish

1. Run the verify skill on the whole branch.
2. Critical mode: the `branch-reviewer` agent reviews the whole branch. Dispatch one implementer to fix its blockers and majors in a single pass, each fix with a failing test first. Minors go to the ledger.
3. Leave the ledger in place. It is the record of rulings.
4. Ship only when the user asks (ship skill).
