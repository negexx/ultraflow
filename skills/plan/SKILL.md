---
name: plan
description: Use after the brainstorm spec is agreed and before any code change in standard or critical mode. Produces a numbered plan of vertical slices, each with its files, its interface and a check that proves it.
---

# Plan

Output: a numbered plan. Each step is one vertical slice of behaviour that you can run and check on its own.

## Shape the steps

- Slice vertically. A step cuts through every layer it needs (data, logic, interface, test) and ends in something you can run. Do not write "all the models, then all the handlers".
- Prefactor first. If the change is hard to make in place, make it easy in its own step with the tests green, then make the easy change in the next step.
- Wide mechanical changes (a rename, or a retyped shared value used across the codebase) use expand, migrate, contract. Expand adds the new form beside the old. Each migrate step moves one batch of callers, sized by blast radius. The contract step deletes the old form once no caller remains.
- Mark blockers. A step lists the steps that must finish before it. Steps with no blockers and no shared files may run in parallel; say so.
- Keep each step small enough that one implementer finishes it in one pass.

## Write each step

```
N. <change>
   Files: Create <path>, Modify <path>, or Delete <path>, one per file
   Interface: <names, parameters and return types this step adds or uses>
   Reuse: <the existing helper you searched for and what you found, or "none found after searching <terms>">
   Blocked by: <step numbers, or none>
   Check: <command, and the output that means pass>
```

Give the exact signature and the values the spec fixes. Write a code body only where the signature and the test do not decide the algorithm. Where a library choice is open, one line on the approach.

## Review focus

Before you finish, list the up to five inputs or failure modes that a reasonable user is most likely to hit and that no step's test covers yet: empty, malformed, too large, concurrent, offline, unauthorised, whichever apply. Give each one a test in the step that owns the code. An empty list is fine once you have checked.

## Self-check, before you show the plan

1. Every acceptance criterion in the spec maps to a step. List any that do not.
2. Every step is a decision the implementer cannot make alone. Remove "TBD", "handle edge cases", and any type or function that no step defines.
3. Names and signatures agree between steps.
4. The plan is not much longer than the spec. A plan longer than the code it describes has written the code.
5. Every path is marked Create, Modify or Delete. Every path marked Modify or Delete exists now. Every path marked Create does not.

## Plan check (standard mode)

Dispatch the `reviewer` agent once, before you show the plan. Give it a fresh context: the spec path, the plan, and the repository, never your session history. Its input is a plan, not a diff, so say so in the dispatch prompt. Ask for these, in order:

1. **Paraphrase.** Two sentences on what the plan builds. Two sentences on how the existing code works, as the plan describes it. A step you cannot paraphrase is a blocker.
2. **Open decisions.** Each choice the implementer would have to make alone is a blocker.
3. **Paths.** Each path is marked Create, Modify or Delete. Search for each Modify and Delete path, and report any that does not exist.
4. **Criteria.** Each acceptance criterion maps to a step. List any that do not.
5. **Reuse.** Each new helper has no existing equivalent. Name any that exists.

Report blockers and majors by step number. An empty list is a valid answer.

- Fix every blocker in the plan. Then show the plan with any majors still open.
- The check runs once. Fixes are not re-checked, so say which steps changed.
- If the reviewer returns no report, dispatch it once more. If it still returns none, say in the chat that the plan check did not run, and ask before building.

## Where it goes

- Standard mode: run the plan check (above), fix the blockers, show the plan with any majors, and continue unless the user objects.
- Critical mode: dispatch the `planner` agent (Opus 5.5) to write it, show the result, and wait for approval before any implementation.
- Save it to `docs/plans/<yyyy-mm-dd>-<slug>.md` when the work spans sessions.
