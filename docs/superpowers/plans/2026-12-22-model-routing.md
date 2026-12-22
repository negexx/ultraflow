# Model Routing Implementation Plan

> Execution: native, in this session, test-first. Uncommitted until the user asks.

**Goal:** Route implementation tasks by complexity and failure cost.

**Spec:** `docs/superpowers/specs/2026-12-22-model-routing-design.md`

**Architecture:** `config/models.json` gains a `routing` block (matrix plus effort per model).
`routing(task, profile, table)` in `lib/dependencies.mjs` reads it. Tasks store `complexity`
and `failureCost`.

## Global Constraints

- Ratings: `trivial|easy|medium|hard|extreme` and `low|medium|high`. Missing means medium.
- `normal` means medium, `high` complexity means hard.
- Efforts: haiku high, sonnet medium, opus medium. Aliases stay unpinned.

## Review Focus

- A rating typo must be refused and nothing saved.
- Records written before this change must still load and route.
- A matrix with a missing cell must fail on load, not at dispatch.
- A one-task batch must not silently run an Opus task on the Sonnet coordinator.

## Task 1: Matrix, ratings and escalation

Files: `config/models.json`, `lib/config.mjs`, `lib/dependencies.mjs`, `lib/changes.mjs`,
`test/config.test.mjs`, `test/project.test.mjs`, `test/flow.test.mjs`, `test/scaffold.test.mjs`,
`agents/*.md`.

- [x] Failing tests: all 15 cells, missing cell and bad effort rejected, legacy values,
      rating typo refused, escalation gives opus medium, role defaults.
- [x] Implement; `npm test` passes.

## Task 2: Guidance and docs

Files: `skills/{plan,execute,brainstorm,milestones,change}/SKILL.md`, `commands/start.md`,
`lib/scaffold.mjs`, `docs/cli.md`, `README.md`.

- [x] Plan skill requires both ratings per step; execute skill passes them and dispatches
      a worker when the route differs from the session model; brainstorm skill sends
      conflicting-source research to Sonnet medium; "Opus high" references removed.
- [x] `npm test` passes and no stale "Opus high" text remains.
