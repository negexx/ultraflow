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

## Incremental checks during implementation

Use `change impact ID --file PATH ...` with the complete reviewed diff for this integration. The output suggests checks for written paths, declared inputs and downstream consumers. Inspect each command yourself. Run relevant runnable checks, including completed consumers. For a completed task run its check directly and reopen it if its evidence fails. Keep future integration checks pending until their prerequisites are available.

If full is true, the change is critical, or coverage is uncertain, run the full relevant suite. A shared environment, external API or undeclared input can affect work outside the listed paths. A partial result never certifies the whole change. Always run the full project checks at final verification and before publishing.

## Steps

1. Inspect commands for unsafe or unrelated actions before running them. Read the Commands table in `.claude/CLAUDE.md`. If missing, inspect the manifest, CI and project docs for the relevant commands.
2. Run each command the change affects: typecheck, tests, lint, build. A critical change runs the full suite. Check the milestone exit criteria, compatibility, monitoring signals and recovery plan at the affected boundary. Report rollout outcomes separately from local checks.
3. Read the output. A non-zero exit is a failure even when the last line looks fine.
4. Check each acceptance criterion against the output, and name any that no output covers.
5. Report each command with pass or fail. Quote failing lines verbatim.
6. A behaviour change without a test: say it is untested. Do not claim it is tested.

## Executable acceptance

Read full `change status ID`. Use a separate command for each testable criterion, declared with `change criterion ID KEY --title TEXT --check CMD`. Where the expected population is fixed, add `--cases N`. Its command must emit one JSON object with integer passed, failed and skipped counts on stdout. Inspect the runner to ensure it checks the intended behavior. Include both valid and invalid examples and a negative control that fails if the behavior is absent.

After integrating all tasks and committing code when authorized, run `verify ID KEY -- executable args` for each declared command. Inspect the result, counts and commit. Rerun stale or interrupted evidence. For manual criteria state exactly what was observed and what remains unverified. Keep observations separate from automated verification.

## Words that mean you have not verified

"should", "probably", "seems to", "looks correct", "done", "great". If you are about to write one before the output exists, run the command first.

## Rules

- A partial check proves only what it covers.
- When a subagent reports success, check the diff yourself.
