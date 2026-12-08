---
name: review
description: Use after each completed task (reviewer agent), before a critical branch ships (branch-reviewer agent, GPT-6.2 Sol), and whenever review feedback arrives. Reports spec and standards findings apart, and verifies feedback before acting on it.
---

# Review

## Asking for a review

- Give the reviewer a fresh context: the spec, the plan step and the diff as a file. Never your session history.
- Diff from the base commit you recorded before the work started (the merge-base for a branch). Never `HEAD~1`, which hides every commit but the last.
- Per task in standard and critical modes: the `reviewer` agent. Before a critical branch ships: the `branch-reviewer` agent on the whole branch diff.
- Ask for two separate parts in the findings:
  - **Spec:** first, two sentences on what the diff does. If the reviewer cannot write them, report that as a blocker. Then: does the diff do what the step and the spec say, and nothing else? Missing or partial requirements, behaviour nobody asked for, and requirements that look done but are wrong. Quote the spec line for each. List each changed file that is not in the step's file list.
  - **Standards:** the conventions in `.claude/CLAUDE.md`, security, error handling at the boundaries, and the smells below. Smells are judgement calls: name the smell, quote the hunk, say how to fix it.
- Do not merge the two parts. A change can pass one and fail the other.
- Never skip a review to save time.

## Smells to look for

These are judgement calls, not violations. A project rule that endorses the pattern overrides them.

- Mysterious name: rename it. If no honest name comes, the design is unclear.
- Duplicated code: the same logic in two places. Extract it and call it from both.
- Feature envy: a function uses another object's data more than its own. Move it there.
- Data clumps: the same fields travel together. Make a type for them.
- Primitive obsession: a string or number stands for a domain concept. Give the concept a small type.
- Repeated switches: the same switch on the same type in several places. Use one polymorphic place.
- Shotgun surgery: one change needs edits in many files. Gather what changes together.
- Divergent change: one module changes for unrelated reasons. Split it.
- Speculative generality: parameters or hooks for needs the spec does not have. Delete them.
- Message chains: `a.b().c().d()` in the caller. Hide the walk behind one method.
- Middle man: a function that only delegates. Call the target directly.
- Refused bequest: a subclass ignores most of what it inherits. Use composition.

## Acting on findings

- Check each finding against the code before you change anything. A reviewer can be wrong.
- No performative agreement. Do not open with "You're right" or thanks. Restate the requirement, or fix it and show the change.
- If any item is unclear, ask about all the unclear items before implementing any of them. Related items often change each other.
- Push back with evidence when a finding breaks working behaviour, relies on context the reviewer lacks, or asks for a feature nothing uses. Grep for callers before accepting a "make it robust" suggestion.
- A contest must cite a file or symbol you checked. A comprehension gap, meaning the reviewer could not follow the text or code, cannot be contested: fix the clarity. A finding that turns on a business or legal rule outside the repository and the spec goes to the user, unresolved.
- Grade by effect: what a person using the software gets if this ships. A reviewer's label can reflect a silent spec rather than a real risk.
- Fix in order: blockers (bugs, security, data loss), then majors (missing test, wrong behaviour at an edge), then minors. Test each fix on its own.
- Blockers and majors must be fixed, or accepted by the user in writing. Minors go to the tracker or the ledger.
- After fixes, re-review only the changed part, then run the verify skill.

Severity scale: blocker, major, minor.
