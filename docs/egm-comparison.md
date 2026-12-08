# Skill comparison: google/elephant-goldfish-model (EGM) and ultraflow

Date: 2026-12-08. Scope: EGM's skills, personas and standards, compared with ultraflow's 11 skills. EGM is Apache-2.0. This document takes ideas only, and no EGM text is copied. If wording is copied later, add EGM to [NOTICE](../NOTICE), as the licence requires.

## Verdict

ultraflow is good for the build-and-ship loop. It is not yet enough as a complete process, for two reasons:

1. **Nothing checks the plan before the build.** In standard mode the plan is shown, and work continues unless the user objects. The plan's only check is its own self-check. EGM's main idea is a fresh reviewer who reads the document cold, paraphrases it, and reports where the paraphrase fails. That is the cheapest check that would catch a bad plan before any code exists.
2. **Nothing has measured the skills.** The benchmark is on hold. `claude plugin eval` now runs eval suites with a no-plugin baseline arm, so the benchmark is cheaper to set up than when it was put on hold (see Evaluation).

EGM does not replace ultraflow. It stops at a reviewed design and an implementation plan. ultraflow covers what EGM never reaches: TDD, debugging, verification, the execution ledger, shipping without merging, the tracker and the domain glossary.

## Method

**EGM**, read from `main` on 2026-12-08 through the GitHub API (310 files listed):

- Read in full: README, AGENTS.md, `skills/egm-review.md`, `egm-draft`, `egm-brainstorm`, `egm-lite`, `egm-review-loop`, `egm-resolve`, `egm-drift-report`, `egm-bootstrap`, `skills/egm-review.scenarios.yaml`.
- Personas: `synthesizer`, `comprehension`, `design_critic`, `zoom_out`, `inventive_catalyst`, `structural`, `style`, `implementation_readiness`, `codebase_details`, `bootstrap_orchestrator`.
- Standards: `execution_instructions`, `zoom-out`, `feature-spec`, `heilmeier`, `implementation-readiness`.
- Tests: `test_skill_load_limits.py`, `test_scenario_coverage.py`, `test_style_and_boundaries.py`.
- Not read: the re-implementation standard, the harness guides in `docs/`, and `references/templates.md`.

**ultraflow**, read in full: its 11 `SKILL.md` files, `agents/reviewer.md` and `test/plugin.test.mjs`.

**Tool check:** `claude plugin eval --help`, read only. No eval was run.

## Where they differ

| | EGM | ultraflow |
|---|---|---|
| What it covers | Design documents, before any code | Code changes, after the spec is approved |
| Reviewers | Fresh-context Goldfish personas. Up to seven lenses in parallel for an idea; five stages for a document | One fresh-context `reviewer` per task, reporting spec and standards apart |
| Who chooses trade-offs | The human. `egm-draft` lays out options and does not rank them | The agent recommends and the user approves. `brainstorm` asks in rounds of up to three |
| Ends at | A reviewed design and an implementation plan | A verified, reviewed branch, a PR body with merge risk, never merged |
| Tests its own rules | Structure tests, phrase tests, and per-skill scenario files with required and forbidden patterns | Structure tests only (`test/plugin.test.mjs`) |
| Tracking | None | GitHub Issues, or `docs/backlog.md` locally |
| Harnesses | Eight, with adapters | Claude Code only |

## Skill by skill

| EGM skill | What it does | ultraflow counterpart | What to take |
|---|---|---|---|
| `egm-brainstorm` | Open questioning, then seven parallel lenses, then `concepts_brief.md` | `brainstorm` | Find facts by reading the code, not by asking. Skip the seven-lens swarm: seven reviewer calls per brainstorm is too costly for ultraflow's scope. |
| `egm-draft` | Section-by-section drafting with approval after each section. Checks the draft against the brief for contradictions before writing | `brainstorm`, `plan` | Add a contradiction check: compare the approved spec with the plan before building. Ask before changing anything. |
| `egm-review` (stages 5 to 9) | Zoom-out, comprehension, critic, zoom-out, implementation readiness. Presets choose which stages run | `review`, which covers code only | Take the comprehension paraphrase and the readiness check, applied to the spec and the plan. Skip the nine-stage pipeline. |
| `egm-review-loop` | Auditors, then one resolver, repeated until two clean rounds, capped at five, with a churn check | `execute`'s one fix pass | Keep the single pass. Take the "not run" rule and the churn check as stop conditions. |
| `egm-resolve` | Four finding classes: CONTEST, ESCALATE, PROPOSE FIX, DECLINE | `review`, section "Acting on findings" | Take the CONTEST rule (a contest must cite a file or symbol the author checked), a comprehension gap cannot be contested, and ESCALATE as the user-decides case. Skip the four-class report format. |
| `egm-lite` | A five-state build-and-review machine with a review baseline and triage | `execute` | Mostly covered: the base commit is recorded before the first edit, a reviewer runs per step, and there is a ledger. Skip the state machine. |
| `egm-drift-report` | Compares design docs with the code and reports only the differences | none | Take later, as a separate skill over `docs/specs/` and `docs/domain.md`. |
| `egm-bootstrap` | Writes README contracts (Interface, Invariants, Side Effects) for every directory | `scaffold`, `domain` | Skip. It is a generator for a problem ultraflow does not have. |

## Personas: which ideas transfer

| Persona | Idea | Where it lands | Take? |
|---|---|---|---|
| `comprehension` | Paraphrase the document first. A section that cannot be paraphrased is a blocker. A finding is an unstated assumption, not only a missing term. | `review` (spec axis), `plan` | **Yes.** The strongest idea in EGM. |
| `design_critic` | Asks for cost, quota and unmitigated risks | Spec template | **Partly.** Add a Risks line. Skip quota modelling. |
| `zoom_out` | Search for an existing helper before proposing a new one. Flag YAGNI | `plan` (none now), `review` (YAGNI by grep) | **Yes.** One line in each plan step: search for an existing helper first, and say what was found. |
| `codebase_details` | "Proposed files are not findings." Each path is marked Create, Modify or Delete. Every path the document says exists is checked | `plan` | **Yes.** Mark each path. |
| `implementation_readiness` | Zero-decision rule. Write-scope allowlist | `plan` (zero-decision is in the self-check), `review` (no scope check) | **Yes.** `review` reports changed files that are not in the plan's file list. |
| `style` | `DROP`, `CALIBRATE`, `RELOCATE`, `KEEP` for caveats. A caveat must name a decision a reader can make | `ship`, merge-risk section | **Yes.** Drop any merge-risk line that names no reader decision. |
| `structural` | Heading and layout checks | none | Skip. |
| `inventive_catalyst` | TRIZ contradictions. Early exit: "No false compromise detected" | none | Skip the lens. An empty review is already allowed (the `reviewer` agent may return no findings). |
| `synthesizer` | Merges findings from several reviewers | none | Skip. ultraflow runs one reviewer per task. |
| `bootstrap_orchestrator` | Partitions a tree and runs scouts per code chunk | none | Skip. |

## Standards

| Standard | Rule | ultraflow today | What to take |
|---|---|---|---|
| `feature-spec` | Alternatives rule: a spec that evaluates one path fails. Rejected options need concrete reasons. Risks and mitigations are required | `brainstorm` asks for alternatives only when there are real options. The spec template has no Risks line | Make the Approach line say "or why none was considered". Add a Risks line. |
| `implementation-readiness` | Zero-decision rule. Target scope and file boundary, with Create, Modify and Delete. Test plan with edge cases | `plan` has the zero-decision self-check, exact paths, and a check per step. It does not mark Create, Modify or Delete | Mark each path. |
| `zoom-out` | Anti-weeds, YAGNI, reuse | Partly, in `review` | The reuse search line (see `zoom_out`). |
| `heilmeier` | Proposal questions: state of the art, cost, timeline, impact | none | Skip. It is written for team proposals, not a change. Acceptance criteria cover "metrics". |
| `execution_instructions` | One question per gate. No `(Recommended)` labels | `brainstorm` puts a recommended answer on each question | A decision for the user (see Decisions). |

## What ultraflow has that EGM does not

- **TDD** with the iron law, seams agreed before the first test, and a mutation check (`tdd`).
- **Debugging** from a reproducible feedback loop, with ranked hypotheses and a three-failure stop (`debug`).
- **Verification** that maps each claim to evidence (`verify`).
- **Execution** with a ledger that survives compaction, one implementer per step, and a status line (`execute`).
- **Shipping** that never merges, with a PR body that states merge risk (`ship`).
- **Tracker** with blocked-by lists and a frontier order (`tracker`).
- **Domain** glossary, deep and shallow modules, and an ADR test (`domain`).
- **A guard hook** that blocks destructive commands.

EGM has none of these, because it stops before code.

## Gaps in ultraflow, ranked

Applied on 2026-12-08: gaps 1 to 7, in the `plan`, `review`, `execute`, `brainstorm` and `ship` skills. Not applied: gap 8 (no eval run, by instruction), gap 9 (drift check, later), gap 10 (the reviewer's `Bash`, open; its test is now named for what it checks), gap 11 (skipped).

1. **No pre-build check of the plan.** Standard mode continues without a second reader. Take EGM's comprehension paraphrase, zero-decision check, and path marking. Run one fresh reviewer, once. Lands in `plan` and `execute`. Cost: one reviewer call per plan.
2. **A reviewer that fails is not handled.** `execute` says a step is done when the check passes and the review has no blockers. It does not say what happens when no review comes back. Take EGM's rule: retry once, then record "review not run". A step with no review is not done. Lands in `execute`.
3. **Pushback has no checkability rule.** `review` says to push back with evidence. Take EGM's rule: a contest must cite a file or symbol the author checked. A comprehension gap cannot be contested. Lands in `review`.
4. **The spec template is thin.** Add a Risks line, and make the Approach line say why no alternative was considered when none was. Lands in `brainstorm`.
5. **Plan paths have no action.** Mark each path Create, Modify or Delete. Lands in `plan`.
6. **No scope check.** `review` should list changed files that are not in the plan's file list. Lands in `review`.
7. **Merge-risk lines are not checked.** Take the style rule: each line names a decision a reader can make, or it is dropped. Lands in `ship`.
8. **Skills are not evaluated.** See Evaluation. Lands in `evals/`, not in a skill.
9. **No drift check.** Take `egm-drift-report` later, as its own skill. Lands in a new skill.
10. **The reviewer is read-only in its prompt only.** See Evaluation.
11. **Churn check.** Take EGM's rule only if a branch ever needs more than one fix pass. The single pass limits churn already. Skip for now.

## Evaluation

**EGM's own checks.** Three tests:

- `test_skill_load_limits.py` keeps each skill body under 24,000 bytes, which is Antigravity's limit. ultraflow is Claude Code only, and its largest skill is 4.3 KB (`plan`). Skip.
- `test_scenario_coverage.py` requires each skill to have a scenario file with a matching `skill` name. The scenario files check model output against required and forbidden regular expressions. Example: `egm-review.scenarios.yaml` requires the preset modal to contain "Interactive review with all review rubrics" and forbids "(Recommended)".
- `test_style_and_boundaries.py` checks that required phrases exist in the persona and standard files.

ultraflow's `test/plugin.test.mjs` does the first kind of check. It has no equivalent of the third.

**`claude plugin eval`.** The Claude Code CLI runs eval cases from `evals/**/case.yaml`, or `prompt.md` with `graders/*.md`, against a plugin:

- `--ablation with-without` runs a no-plugin arm and reports the score difference. This is the comparison the on-hold benchmark needs.
- `--runs` defaults to 3 per case. `--max-cost-usd` sets a hard ceiling.
- `claude plugin eval init` writes an eval suite through an interview.
- **The default publishes the HTML report to claude.ai.** `--no-publish` keeps it local.
- It runs as the user's own account and spends credit. It runs the plugin's code on the user's machine, so only evaluate plugins you trust.

Candidate cases, each with a grader:

- `brainstorm` asks at most three questions per round, and does not ask what the code answers.
- `execute` stops and asks after a second failed check.
- `ship` never merges.
- `review` keeps the spec part and the standards part apart.
- `tdd` deletes code written before its test.

**EGM's own inconsistency.** `egm-bootstrap` offers a `(Recommended)` option in its drift gate. `execution_instructions` forbids `(Recommended)` in gates, and `egm-review.scenarios.yaml` tests for it. The source does not follow its own rule everywhere.

**ultraflow's reviewer test.** `test/plugin.test.mjs` now says "the reviewer has no Edit tool", and checks only that `Edit` is absent. `agents/reviewer.md` keeps `Bash`, and `Bash` can write files with a redirect. The read-only rule is in the prompt only. EGM's personas state that they have no tools that modify the workspace. ultraflow's reviewer does not meet that standard. The test is now named for what it checks. Removing `Bash` would stop the reviewer running its tests, so that choice is still open.

## Decisions

Resolved on 2026-12-08:

1. **Unranked options.** How-to-build questions list their alternatives with no recommendation. Yes-or-no questions keep a recommended answer.
2. **Plan check in standard mode.** Added. It uses the `reviewer` agent, once per plan.
3. **Eval runs.** Still open. No eval has been run. Approve the cost and the publish setting before any run.

## Not verified

- None of the take-list has been tested on Claude's behaviour.
- `claude plugin eval` has not been run against ultraflow. Only its help text was read.
- EGM was read on 2026-12-08. The re-implementation standard, the `docs/` harness guides and `references/templates.md` were not read. EGM may have changed since.
- EGM's claims about its own effect on output quality were not checked.
