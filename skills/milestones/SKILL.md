---
name: milestones
description: Break a complex initiative into independently deliverable outcomes, sequence dependencies and define release checks and recovery.
---

# Milestones

Use when the project spans releases, teams or integration boundaries. A small isolated change goes directly to plan.

## Choose outcomes

Read the request, principles, architecture decisions, existing roadmap and `change status --compact`. Use `ultraflow:planner` (Opus medium) to plan releases and architecture boundaries. Name the consumer and the result they should observe. Map the shortest path from an input to a useful outcome, including a failure path. Find the biggest unproven assumption and design a cheap experiment with a stop condition if needed.

Write docs/roadmap.md. Each row has a milestone ID, outcome, change IDs, hard prerequisites, exit check and recovery plan. Aim for a thin end-to-end release first. If a partial rollout cannot serve a real user, pick a narrower audience, a read-only preview or a shadow run with measurable parity. A milestone should still be useful if later work is cancelled.

For example, a reporting service could first expose a single read-only report, then add exports, then deliver scheduled reports. A storage migration could introduce compatible readers, backfill with reconciliation, switch traffic by cohort, then retire the old path after the rollback window.

## Resolve dependencies

- Identify shared contracts, version skew, data ownership, external approvals, capacity limits and failure isolation. Separate hard prerequisites from preferred order. Mark the longest dependency chain and the work that can proceed independently.
- Assign an owner to each integration boundary. Record irreversible decisions in an ADR. Define compatibility during rollout and what must remain intact for rollback.
- Group changes with `change new ID --title "Outcome" --milestone NAME`. Use repeatable `--requires ID` only for releases that must already be accepted before implementation starts. Create predecessors first. Archive each after acceptance. Use `--after TASK` within a change. For just one dependent task, use `--needs CHANGE` for a release or `--needs CHANGE/TASK` for an integrated checked task. Verify the producer’s code is present. Avoid artificial barriers for independent work.
- Detail only the nearest deliverable through the change and plan skills. Every acceptance criterion gets an observable check. Avoid parallel edits to the same files or shared state.

## Release and learn

For each milestone, define the affected audience, expected behavior, baseline and failure threshold, observation window and the action to take if the threshold is crossed. Derive targets from requirements or measured baselines. Do not invent a service objective.

Use checks appropriate to the risk. Examples include accessibility and browser interaction, API contract tests, offline recovery, deterministic replay, load and failure injection, reconciliation counts and upgrade tests. For critical releases include restore or rollback evidence. Identify outcomes that need production observation.

Verify the integrated result. Record residual risks, acceptance evidence and outstanding operator actions. Update current specs and archive accepted changes. Revisit downstream assumptions before selecting the next milestone. On handoff give the next change ID, first open check and the few relevant paths.
