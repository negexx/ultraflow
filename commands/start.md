---
description: Classify a request as fast, standard or critical, then run that mode's flow
argument-hint: <what you want done>
---

Classify this request: $ARGUMENTS

1. Run `node "<CLI>" modes --text "<request>" --path <each path you expect to touch>`. The `<CLI>` path is on the `CLI:` line of the session context.
2. Tell the user the mode and its reasons in two lines. If they disagree, run again with `--override fast|standard|critical`.
3. Run that mode's flow with the matching skills. Do not skip steps for the mode:
   - fast: implementer agent, then verify. Ask before committing.
   - standard: brainstorm (short), tracker issue from the approved spec, plan, execute with TDD, review per step, verify.
   - critical: brainstorm (full, questions in rounds, saved spec with no open questions), tracker issue from the approved spec, planner agent, wait for approval, worktree, execute, review per task, verify, branch-reviewer, and offer a PR (ask first).
