---
name: plan
description: Use after the brainstorm spec is agreed and before any code change in standard or critical mode. Produces a numbered plan of vertical slices, each with its files, its interface and a check that proves it.
---

# Plan

Output: a numbered plan of vertical slices, each runnable and checkable alone, one implementer pass each.

Plan with the read-only `ultraflow:planner` (Opus medium), given the agreed contract, paths and decisions. The coordinator persists the result.

## Shape the steps

- Slice vertically: every layer the behaviour needs, ending in something runnable. Never "all the models, then all the handlers".
- Prefactor first: if the change is hard, make it easy in its own green step, then make the easy change.
- Wide mechanical changes use expand, migrate, contract: add the new form beside the old, move callers in batches sized by blast radius, then delete the old form once unused.
- Expose parallel work. Record only true prerequisites (`after`), never list order. Stabilize shared contracts first, split independent consumers, join with an integration check.
- `files` lists every written path, including tests, lockfiles and generated outputs; `resources` names shared databases, ports and services; `inputs` and `refs` name read dependencies and ADRs or specs. Cross-change needs use `needs` (`CHANGE/TASK`, or `CHANGE` for a release); accepted decisions use `decisions` (`CHANGE/KEY`).
- Give each testable criterion an integrated acceptance command; for counted suites state the case count and how skips show.
- `units` reserves simultaneous capacity where workers vary; `cost` (1 to 1000, default 1) is relative duration, set only when it differs meaningfully.
- Rate every step, since the ratings pick its model. Complexity: trivial (mechanical edit, formatting, docs), easy (one obvious local change), medium (ordinary feature or bug fix), hard (cross-module or subtle logic), extreme (algorithms, concurrency, compiler or memory semantics). Failure cost: low (check catches it, retry cheap), medium (rework in review or dependent steps), high (data loss, security, many downstream tasks).

## Write each step

```
N. <change>
   Files: Create <path>, Modify <path>, or Delete <path>, one per file
   Interface: <names, parameters and return types added or used>
   Reuse: <existing helper found, or "none found after searching <terms>">
   Exclusive resources: <stable names or none>
   Blocked by: <step numbers, or none>
   Rating: <complexity> complexity, <cost> failure cost
   Check: <one runnable command; it becomes the task's check>
```

Give exact signatures and spec values. Code only where signature and test leave the algorithm open; one line for an open library choice.

## Review focus

List up to five likely failure inputs no step's test covers (empty, malformed, too large, concurrent, offline, unauthorised) and give each a test in the step that owns the code. Empty is fine once checked.

## Self-check before showing it

1. Every acceptance criterion maps to a step; list any that do not.
2. No "TBD" or "handle edge cases", and no type or function that no step defines. No step leaves the implementer a decision.
3. Names and signatures agree between steps.
4. The plan is not much longer than the spec or the code it describes.
5. Every path is Create, Modify or Delete; Modify and Delete paths exist, Create paths do not.

## Plan check (standard mode)

Dispatch `reviewer` once with spec path, plan and repository (no session history), saying the input is a plan, not a diff. Ask in order for: (1) paraphrase, two sentences on what it builds and two on how the code works today, where an unparaphrasable step is a blocker; (2) choices left to the implementer, each a blocker; (3) Modify or Delete paths that do not exist; (4) unmapped criteria; (5) new helpers that already exist; (6) what the spec leaves you to guess, or looks assumed rather than asked for. Report blockers and majors by step; empty is valid.

Take any (6) finding that only the user can answer to the user; do not settle it yourself. Fix every blocker. It runs once, so say which steps changed. No report: dispatch once more; still none, say the plan check did not run and ask before building.

## Where it goes

Standard: after the plan check show the plan with open majors and continue unless the user objects. Critical: wait for approval of the planner's result before implementing. Persist approved steps with `change apply` (change skill); interface details go in docs/plans/<id>.md.
