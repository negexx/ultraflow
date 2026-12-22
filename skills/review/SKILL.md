---
name: review
description: Use after each completed task (reviewer agent), before a critical branch ships (branch-reviewer agent), and whenever review feedback arrives. Reports spec and standards findings apart, and verifies feedback before acting on it.
---

# Review

Never skip a review for speed.

## Asking

- Fresh context: spec, plan step and diff as a file, never session history.
- Diff from the base commit recorded before the work (merge-base for a branch), never `HEAD~1`.
- Standard and critical: `reviewer` per task. Critical branch before shipping: `branch-reviewer` on the whole diff.
- Ask for two parts, never merged, since a change can pass one and fail the other:
  - **Spec:** two sentences on what the diff does (inability is a blocker). Then does it do what step and spec say and nothing else: missing or partial requirements, unrequested behaviour, done-looking but wrong. Quote the spec line for each; list changed files outside the step's file list.
  - **Standards:** `.claude/CLAUDE.md` conventions, security, error handling at boundaries, and the smells below (name it, quote the hunk, say the fix).

## Independent counterexample review

Before final critical review, give a fresh branch-reviewer (counterexample mode) requirements, interfaces and evidence. Ask for the strongest plausible false acceptance and false rejection per invariant, including across task boundaries. Reproduce candidates on integrated code with concrete inputs, expected and actual; keep proposed tests apart from executed ones.

For each confirmed defect add or reopen a regression task and `change challenge ID --regression TASK --note "input, expected, actual"`, reconfirm plan approval, then require failing test, fix, passing regression and independent review. Challenge again after fixes. Report unresolved findings and missing coverage. Record `--counterexamples` only with real independent evidence.

## Smells (judgement calls; a project rule endorsing the pattern wins)

- Mysterious name: rename; if no honest name comes, the design is unclear.
- Duplicated code: extract and share it.
- Feature envy: move the function to the data it uses.
- Data clumps, primitive obsession: give the concept a type.
- Repeated switches on one type: one polymorphic place.
- Shotgun surgery or divergent change: gather what changes together, split what does not.
- Speculative generality: delete what the spec does not need.
- Message chains, middle man: hide the walk; call the target directly.
- Refused bequest: compose instead of inherit.

## Acting on findings

- Check each against the code first. No performative agreement or thanks: restate the requirement, or fix and show it.
- Ask about all unclear items before implementing any.
- Push back with evidence when a finding breaks working behaviour, lacks context or asks for something unused (grep callers before "make it robust"). A contest cites a file or symbol you checked. A comprehension gap cannot be contested: fix the clarity. A business or legal rule outside repo and spec goes to the user unresolved.
- Grade by effect on a person using the software, not by label: blocker, major, minor.
- Fix blockers (bugs, security, data loss), then majors (missing test, wrong edge behaviour), then minors, testing each. Blockers and majors are fixed or accepted by the user in writing; minors go to the tracker or ledger.
- Re-review only the changed part, then run verify.
