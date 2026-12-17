---
name: ship
description: Publish a verified feature branch as a linked draft pull request with optional GitHub Project membership.
---

# Ship

Honor the requested scope. For commit-only or push-only requests stop at that boundary. Inspect staged and unstaged files, secrets, generated files and the base branch. Stage only intended paths. Never publish local dashboard exports. Use a conventional commit when authorized.

For a standard or critical change require a complete change record and review, including independent branch review for critical work. Include merge risk and rollback in the review evidence. Commit the record before the final clean-tree check. Only files under .ultraflow/changes/ may differ from the reviewed commit; anything else needs a new review. Verify the exact commit using the verify skill and capture the full HEAD SHA. Do not reuse stale evidence.

1. Preview `node "<CLI>" github ship ID --repo OWNER/REPO [--project OWNER/NUMBER]`. Inspect the public fields. Run `github preflight ID --repo OWNER/REPO --verified SHA` with the same optional project to check the destination, clean commit and linked issue before publication. Resolve missing or conflicting records before applying. Remove sensitive content before publication.
2. If the user authorized publication, repeat with `--verified SHA --apply`. The CLI pushes the verified commit to the named feature branch and opens or reuses a draft PR. It links the managed issue using Closes #N. A retry should preserve human PR edits. Report partial failures and inspect remote state before retrying.
3. For an independently managed issue use the tracker skill and ultraflow:in-review when authorized. Avoid duplicate issues. For fast changes or manually linked issues without a managed record use gh pr create --draft on the verified feature branch with summary, evidence, risk, rollback and the correct issue reference.
4. Refresh GitHub data and dashboard. Report URLs and unresolved CI or review status. Keep the branch and checkout. Never force-push, merge, discard changes or delete branches as part of this flow.
