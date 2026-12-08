# Skill comparison: obra/superpowers and mattpocock/skills

Date: 2026-12-08. Scope: the 11 skills in `skills/`, rewritten from the practices of two MIT-licensed sources. The text is written for ultraflow. No upstream file is copied.

## Method

**superpowers 7.0.2**, installed locally, read in full: brainstorming, writing-plans, test-driven-development with its writing-good-tests.md, systematic-debugging, verification-before-completion, requesting-code-review, receiving-code-review, subagent-driven-development, executing-plans, using-git-worktrees, finishing-a-development-branch. About 2,800 lines.

**mattpocock/skills**, default branch, read on 2026-12-08 through the GitHub API: tdd, diagnosing-bugs, to-spec, to-tickets, triage, implement, implement-spec, code-review, pr, domain-modeling, codebase-design, improve-codebase-architecture, grilling, grill-me, grill-with-docs, research, wayfinder, setup-matt-pocock-skills. About 1,350 lines. The LICENSE was read: MIT, Copyright (c) 2026 Matt Pocock.

**Not read in full:** the superpowers reference files these skills link to (root-cause-tracing, defense-in-depth, condition-based-waiting, the subagent-driven-development references and scripts, the reviewer and implementer templates), dispatching-parallel-agents, writing-skills. The mattpocock files tests.md, mocking.md, DEEPENING.md, DESIGN-IT-TWICE.md, HTML-REPORT.md, AGENT-BRIEF.md, OUT-OF-SCOPE.md, GLOSSARY-FORMAT.md, ADR-FORMAT.md, the tracker docs, and the in-progress and misc folders. The conclusions rest on the SKILL.md files and the two linked reference files above.

## Where each source is stronger

- **superpowers** is stronger on process: gates before building, a ledger that survives compaction, status handling for subagents, rules for what to do when a step goes wrong. It is long: 1,912 lines for the eight skills that match ultraflow's, against 171 lines in ultraflow before this rewrite.
- **mattpocock** is stronger on precision: vertical slices, seams agreed before the first test, anti-patterns named in a line each (tautological tests, horizontal slicing), a feedback loop built before any hypothesis, two-axis review, an ADR test. Its skills are short (12 to 170 lines), and most rules can be checked.
- Neither fits a plugin unchanged. superpowers names its own skills and assumes subagents throughout. mattpocock assumes a per-repository setup step and its own tracker conventions.

## Skill by skill

### brainstorm (brainstorming; grilling, grill-me)

- **Taken:** look at the code before asking, and never ask what the project answers. Facts are found by an agent; decisions are asked of the user. Questions go in rounds of up to three independent ones. A yes-or-no question gets a recommended answer worded so that "yes" accepts it. A how-to-build question lists its alternatives unranked, with what each trades off and no recommendation. A hard gate before any build. Size the work. Test seams go into the spec.
- **Left out:** the visual companion (needs a local browser server), spike mode (not needed for text work), playback chunks (long), the builder-check subagent (a second agent per spec).

### plan (writing-plans; to-tickets, to-spec)

- **Taken:** a file list and an interface per step. Vertical slices. Prefactor first. Expand, migrate, contract for wide mechanical changes. Blockers, and parallel steps marked. A review focus: the five untested inputs a user is most likely to hit. A self-check. The rule that a plan longer than the code it describes has written the code.
- **Left out:** a commit step per task (the mode decides when to commit), the choice-of-execution menu (the mode decides), full code bodies (kept only where the signature does not decide the algorithm).

### tdd (test-driven-development with writing-good-tests.md; tdd)

- **Taken:** the iron law, with delete-and-restart. Watch the test fail for the expected reason. "A test that passes before its code exists is wrong." Name the break before writing the test. Derive expected values independently, never by the code under test. No change detectors. Mock only at the boundary, and never assert on a mock. A mutation check. Run the whole suite before reporting. Seams agreed before the first test. Vertical slices, and the horizontal-slicing anti-pattern. A bug fix starts with a red test, proven by reverting the fix once.
- **Left out:** the rationalization table, the worked examples, and the mock-setup tables. They repeat the rules.
- **Kept from ultraflow:** REFACTOR inside the loop, after green. mattpocock moves refactoring into review. See decision 2.

### debug (systematic-debugging; diagnosing-bugs)

- **Taken from mattpocock:** the feedback loop comes first, with its list of loop kinds condensed to one line. Tighten the loop. Raise the reproduction rate for flaky bugs. Shrink to a minimal repro. Three to five ranked hypotheses, each falsifiable, shown to the user. One variable per probe. Tagged debug logs, removed by one search. Measure a baseline before bisecting a slowdown. A regression test only at a seam that reproduces the real call pattern, or a finding if none exists. A clean-up checklist. Redact secrets.
- **Taken from superpowers:** read the whole error and check recent changes. In a multi-component system, record what enters and leaves each boundary. Fix at the source. After three failed fixes, stop and question the design.
- **Left out:** the four-phase ceremony with its reference files, and the rationalization table.

### verify (verification-before-completion)

- **Taken:** the claim-and-evidence table. The red-green proof for a regression test: revert the fix and watch the test fail. Check the diff when a subagent reports success. A partial check proves only what it covers. A short list of words that signal an unverified claim.
- **Left out:** the long red-flag lists.
- **mattpocock:** no counterpart.

### review (requesting-code-review, receiving-code-review; code-review)

- **Taken:** the reviewer gets a fresh context, never session history. The diff comes from the recorded base, never `HEAD~1`. Two axes, spec and standards, reported apart and never merged. The twelve smells as judgement calls, overridden by a project rule. Verify each finding before acting. No performative agreement or thanks. Clarify every unclear item before implementing any. Push back with evidence. A YAGNI check by grep. Grade by what a user gets, not by the reviewer's label.
- **Left out:** parallel reviewer subagents per axis (a second agent per task; the dispatch asks for two sections instead). The GitHub review-thread reply rule, since ultraflow does not reply to threads.

### execute (subagent-driven-development, executing-plans, using-git-worktrees; implement, implement-spec)

- **Taken:** a ledger file that survives compaction and says where to resume. One implementer per step, with a status line requested in the dispatch: DONE, DONE_WITH_CONCERNS, NEEDS_CONTEXT or BLOCKED. Pointers to files, not pasted history. Rulings recorded in the ledger, with four stop conditions. Ask before changing files on the default branch. Worktree detection: use the linked worktree, otherwise `.worktrees/` after confirming it is ignored. Parallel steps only on the frontier with no shared files, each in its own worktree, merged in step order. One fix pass for blockers and majors from the branch review, each fix with a failing test first.
- **Left out:** the merger subagent and background implementers (critical mode merges in the orchestrator). Deleting the workspace after the final review (the ledger is the record). The superpowers workspace directory (ultraflow uses `docs/plans/`).

### ship (finishing-a-development-branch; pr)

- **Taken:** test the tree that is being shipped. Confirm the base branch. Never force-push. Investigate a rejected push. Keep the worktree while the PR is open. Discard only on the typed word. The PR body from mattpocock's pr skill: summary, before and after evidence, and merge risk (door and blast radius).
- **Left out:** the local-merge option and the three-option menu (ultraflow ships only when asked). The detached-HEAD branch (rare here).

### domain (domain-modeling; codebase-design; improve-codebase-architecture)

- **Taken:** the glossary holds meanings only, and is updated the moment a term settles. Challenge conflicts with the glossary. Sharpen overloaded terms. Test relationships with a concrete scenario. Check the code against what the user says. The deep and shallow vocabulary. The deletion test. One adapter is a hypothetical seam. The interface is the test surface. The three-part ADR test. Start the architecture review at the files that changed most recently.
- **Left out:** the HTML report with diagrams (needs a browser, and a large skill), design-it-twice (parallel agents for each design), and the multi-context GLOSSARY-MAP layout (add it when a repository has several contexts).
- **Names kept:** `docs/domain.md` and `docs/decisions/`, not `GLOSSARY.md` and `docs/adr/`, to match the scaffold.

### tracker (to-tickets, triage; no superpowers counterpart)

- **Taken:** vertical slices. Blocked-by lists in the issue body. Work the frontier. Show the breakdown before creating issues. Create blockers first. A needs-information state, as the blocked label with a comment. Close as won't-do or already-implemented. Check the claim before it becomes work: reproduce it, or search for the behaviour by its domain concept. The AI-generated disclaimer on every comment.
- **Left out:** mattpocock's five role labels (ultraflow's labels are in its code and tests). The `.out-of-scope/` folder (`docs/decisions/` covers it). Native blocking links (not every tracker has them). Local `.scratch/` files (`docs/backlog.md` is the local fallback). The ready-for-human state (critical mode's PR for a human covers it).

### skill-research (research; no superpowers counterpart)

- **Taken:** primary-source discipline. Read each candidate's own SKILL.md before deciding. A source for every claim.
- **Left out:** the background research agent for every topic. The researcher agent serves that role.

## Decisions where the sources disagree

1. **Questions: one at a time, or in rounds.** superpowers asks one question per message. mattpocock asks the open frontier in one numbered round. **Chosen:** rounds of up to three independent questions. Yes-or-no questions get a recommended answer. How-to-build questions list their alternatives unranked, with no recommendation. Dependent questions wait for their round. Why: fewer turns for the user, and the dependent case is still handled. To return to one at a time, set the cap to one in the brainstorm skill.
2. **Refactoring: inside the loop, or in review.** superpowers and ultraflow's earlier TDD skill refactor after each green step. mattpocock keeps refactoring out of the red-green loop and puts it in code review. **Chosen:** refactor inside the loop, only while green. Why: without it, duplication builds up slice by slice, and review still happens.
3. **Ask, or rule.** superpowers rules on ambiguities and keeps going. ultraflow asked before, when a step failed twice and before any critical plan. **Chosen:** rule on gaps in standard mode and record each ruling in the ledger. Ask only in the four cases superpowers also names: irreversible or destructive operations, security-sensitive actions, outward actions, and a plan that cannot be followed.
4. **Standalone plugin.** Both sources assume other skills are installed. superpowers names its own skills in its text. **Chosen:** no ultraflow skill names another plugin's skill. Only ideas were taken.
5. **Triage labels.** mattpocock uses five roles: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. ultraflow uses its four work labels and three mode labels, which the CLI and its tests depend on. **Chosen:** keep ultraflow's labels. Map needs-info to blocked with a comment, and wontfix to a closed issue with a comment. No code change.
6. **Review shape.** mattpocock runs one review subagent per axis, in parallel. **Chosen:** one reviewer, asked to report the two parts separately. Why: a second agent per task costs more, and the split holds within one report. Trade-off: one reviewer may blur the two parts. The skill tells it not to merge them.
7. **Status line.** The status protocol is requested in the dispatch prompt, so `agents/implementer.md` and `agents/reviewer.md` are unchanged.
8. **Paths.** Plans in `docs/plans/` (already in ultraflow). Specs in `docs/specs/`, created on demand. Glossary in `docs/domain.md`. Decisions in `docs/decisions/`. Worktrees in `.worktrees/`, checked as ignored. These match the scaffold, not the sources.

## Left out, and why

- **Visual companion, HTML architecture report, diagrams:** they need a browser or a large skill. The plugin is text.
- **Design subagents (design-it-twice), builder check, merger, background implementers:** each adds an agent dispatch. The cost is larger than the gain in these modes.
- **Spike mode and playback chunks (brainstorming):** they slow the conversation for little gain in one session.
- **Prototype and wayfinder (mattpocock):** wayfinder maps a large effort as tracker issues. It may be worth a skill once one effort outgrows one session. Not built now.
- **setup-matt-pocock-skills and the superpowers meta skills (using-superpowers, writing-skills):** the scaffold covers repository setup. The meta skills assume the superpowers plugin.
- **diagnosing-superpowers:** a bug-report tool for the superpowers maintainers.
- **git-guardrails:** the PreToolUse guard hook already blocks the destructive commands.

## Size

| | Before | After |
|---|---|---|
| Skill lines, 11 skills | 246 | 506 |
| Largest skill | 33 (tracker) | 63 (plan) |

A skill loads only when it is invoked. The session-start context, which lists the modes, the routing and the CLI path, does not change.

## Not verified

- **Quality is not measured.** The text is written. Its effect on what Claude does has not been tested. The benchmark proposal (superpowers, mattpocock and ultraflow on three small Rust projects) is on hold.
- The rules were derived from the sources as they were read on 2026-12-08. Upstream may have changed since.
- Still open, as in [design.md](design.md): the live check of `${CLAUDE_PLUGIN_ROOT}` in agent bodies, the scaffold's permission rules, and the effect of `xhigh` on Haiku.
- The pull request layout comes from mattpocock's `pr` skill, which credits show-me (Dex Horthy, Humanlayer). The show-me licence was not checked. [NOTICE](../NOTICE) records this.
