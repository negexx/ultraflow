---
name: ship
description: Use when work is verified and reviewed and the user asks for a commit, a push or a pull request. Checks the tree being shipped, writes a PR body that states the merge risk, and never merges.
---

# Ship

Only when the user asks, in this conversation, for a commit, a push or a PR.

## Before the commit

1. Run the verify skill on the tree you are about to commit. Stop on any failure.
2. Confirm the base branch, the one this work split from. If you are unsure, ask: "This branch split from <your guess>. Is that right?" Merging into the wrong base is expensive to undo.
3. Run `git status` and `git diff --stat`. No `.env` file, key, secret or generated artefact may be staged.
4. Commit with a conventional message (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). The body says why, and names each new dependency with its justification.

## Push

- Push the branch. Never force-push. Use `--force-with-lease` only when the user asks for it.
- A rejected push means the remote has moved. Investigate it. Do not overwrite the remote.
- Never push to the default branch.

## The PR body

```
## Summary
The smallest view that shows the change: a file tree, a call tree, or pseudocode.

## Evidence
Before: <failing output>
After: <passing output, copied from the verify run>

## Merge risk
Door: two-way (a revert restores the old state), or one-way (cannot be undone: a data migration, a removed public API, a destructive action).
Blast radius: one phrase on what could break, such as consumers, data, performance or layout.

## Read first
The files a reviewer should open first, and why.
```

Use the terms in `docs/domain.md` if it exists. Keep the prose short. Link the issue from the ledger's `Issue:` line: `Closes #<n>` on GitHub, so the merge closes it, or `Refs <item>` for the local backlog, where cleanup checks it off. Then relabel it: remove `ultraflow:in-progress`, add `ultraflow:in-review`. Standard and critical always have an issue: if the ledger has none, stop and ask. Fast mode has none: skip this.

## Rules

- Never merge, and never enable auto-merge unless the user asks.
- After the merge, the next session start in this repo cleans up: the worktree and its branch are removed, and the issue is closed if it is still open.
- Keep the worktree while the PR is open. Review feedback is fixed there.
- Critical mode: the branch review must have run before you push.
- Each caveat in the PR body names a decision a reader can make. Drop a caveat that names none. The Door line states a fact and is always written.
- Discarding work happens only when the user asks for it in those words. Then list the branch, the commits and the worktree, and wait for the user to type `discard`.
