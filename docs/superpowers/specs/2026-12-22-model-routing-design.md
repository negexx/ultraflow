# Complexity and failure-cost model routing

Status: approved 2026-12-22

## Intent

Lower the total cost of delivering a correct change (implementation, verification,
review, retries and later corrections) by picking each worker's model from how hard
the task is and how costly a failure would be.

## Approaches

1. **Enforced in the CLI (chosen).** Tasks carry two ratings and the CLI computes the
   route. Testable, but touches the CLI, routing code, tests and docs.
2. **Skill guidance only.** The coordinator applies the matrix by judgment. Smaller,
   but nothing checks that it is followed.

## Design

### Matrix (implementation tasks)

| Complexity | Low failure cost | Medium | High |
| --- | --- | --- | --- |
| trivial | haiku | haiku | sonnet |
| easy | haiku | sonnet | sonnet |
| medium | sonnet | sonnet | opus |
| hard | sonnet | opus | opus |
| extreme | opus | opus | opus |

Effort follows the model: Haiku high, Sonnet medium, Opus medium. The matrix and
these efforts live in `config/models.json` and are validated on load.

### Task ratings

- `change task --complexity trivial|easy|medium|hard|extreme --failure-cost low|medium|high`
- A missing rating counts as medium, so an unrated task runs on Sonnet medium.
- Old records and commands still work: `normal` means medium and `high` means hard.
- The plan skill requires both ratings on every step, with one line on what each level means.
- `brief`, `batch` and the dashboard show the chosen route and why.

### Escalation

After `escalateAfter` failed checks (default 2), or `change escalate`, the task moves to
Opus medium.

### Roles

| Role | Now | New |
| --- | --- | --- |
| orchestrator | sonnet high | sonnet medium |
| planner | opus high | opus medium |
| implementer (default) | sonnet | sonnet medium |
| reviewer | sonnet | sonnet medium |
| branch-reviewer | opus medium | unchanged |
| researcher, explorer | haiku | haiku high |

Research that must reconcile conflicting sources or understand complex interactions is
dispatched on Sonnet medium. This is skill guidance, since research is not a CLI task.

## Behavior change to note

A task marked `high` today runs on Sonnet at high effort. As `hard` at medium failure
cost it will run on Opus medium.

## Non-goals

- The cost formula and dollar thresholds: they are benchmark-specific estimates.
- Deriving failure cost automatically from critical paths or mode.
- Changing existing projects' `.claude/settings.json`.

## Constraints and left to the builder

Model names stay unpinned aliases. Tests are written first. Exact function shapes,
wording in skills and docs, and whether to bump the version are the builder's calls.
