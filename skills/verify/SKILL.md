---
name: verify
description: Use before claiming work is complete, fixed or passing, and before any commit or PR. Runs the project's checks in this turn and reports the real output with evidence for each claim.
---

# Verify

No success claim without output from a command run in this turn.

| Claim | Evidence needed | Not enough |
|---|---|---|
| Tests pass | full suite output, exit code 0 | an earlier run, "should pass" |
| Bug fixed | the original symptom's check now passes | the code changed |
| Regression test works | run it, revert the fix, see it fail, restore, see it pass | "I wrote a test" |
| Build succeeds | build command, exit code 0 | a passing linter |
| Requirements met | each acceptance criterion checked against output | the tests pass |
| Subagent finished | `git diff` shows the change | the agent's summary |

## Steps

1. Read the Commands table in `.claude/CLAUDE.md`. If it is empty, ask which commands prove the work, then add them there.
2. Run each command the change affects: typecheck, tests, lint, build. A critical change runs the full suite.
3. Read the output. A non-zero exit is a failure even when the last line looks fine.
4. Check each acceptance criterion against the output, and name any that no output covers.
5. Report each command with pass or fail. Quote failing lines verbatim.
6. A behaviour change without a test: say it is untested. Do not claim it is tested.

## Words that mean you have not verified

"should", "probably", "seems to", "looks correct", "done", "great". If you are about to write one before the output exists, run the command first.

## Rules

- A linter is not a compiler. A partial check proves only what it covers.
- When a subagent reports success, check the diff yourself.
