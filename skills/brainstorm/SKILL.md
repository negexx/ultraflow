---
name: brainstorm
description: Use before building a feature or changing behaviour in standard or critical mode. Reads the code first, asks the questions that change the build in rounds, and writes an approved spec before any code is written.
---

# Brainstorm

Goal: agree what done means, and why, before anything is built. Nothing is implemented, scaffolded or installed until the user approves the spec.

## 1. Look before you ask

- Use `project --text "request"` to locate accepted decisions, existing plans and remaining questions. Confirm the authoritative version in the project. Carry unresolved design choices forward as named open decisions. Collect related questions in a single round with a concrete example and tradeoffs for each.
- Read the code the request touches: Glob and Grep first, then Read. Note how it works today and what the change would touch.
- Never ask what the code, the docs or the request already answer. Never reopen a decision the user has made.
- Facts are yours to find; decisions are the user's. For a fact about a library or an external API, dispatch the `researcher` agent. If it must reconcile conflicting sources or understand complex interactions, dispatch it with model `sonnet` at medium effort. For a fact about this repository, search it. Do not ask the user for either.

## 2. Ask in rounds

- Why comes first. If the user has not said why they want this, ask only why, in their words, with no options attached, before any other question.
- Route architecture and cross-cutting design decisions to the read-only `ultraflow:planner` (Opus medium). Give it only the relevant constraints and interfaces. Keep independent design review separate.
- Map the open decisions. Some depend on others.
- A round asks the decisions whose prerequisites are settled, at most three. Number them. A yes-or-no question gets your recommended answer, worded so that a plain "yes" accepts it.
- Wait for the answers, then work out what is open next. A question that depends on an unanswered one waits for a later round.
- When there are real alternatives for how to build it, list two or three. For each, say what it trades off and the condition under which it would fail. Recommend one and say why, then let the user choose. If the user has handed you the how, take your pick and say so.
- Stop when no open question would change what gets built.

## 3. Play it back

Before writing the spec, restate in a few sentences what the user wants and why. Keep what they said apart from what you assumed, and ask what is wrong or missing. Skip this for a small change: its short spec is the playback.

## 4. Write the spec

Say how big the work is first. A small change (one slice, standard mode) gets Goal, Why, Approach, Assumptions and Acceptance criteria, a line or two each. Anything larger, and all critical work, gets every field.

```
Goal: one sentence
Why: the problem, and for whom
Non-goals: what this does not do
Constraints: from the code, .claude/CLAUDE.md and docs/decisions/
Approach: the chosen approach, and each rejected one with the reason. If none was rejected, say why no alternative was considered.
Assumptions: each point you filled in yourself, with the reason. None of these counts as the user's decision.
Risks: each failure mode, and its mitigation or why it is accepted
Test seams: the public functions or commands the tests will call
Acceptance criteria:
- [ ] each one checkable by a test or a command
Open questions: must be empty before planning in critical mode
```

## 5. Get approval

- Use the change skill to persist the agreed delta in docs/changes/<id>.md.
- Show the spec and wait for a yes. Changing the spec after approval means asking again.

## Rules

- Do not invent acceptance criteria the user did not agree to.
- Specs are often incomplete. Confirm the spec before building on it.
- If the request covers several independent projects, say so, agree an order, and write one spec per project.
