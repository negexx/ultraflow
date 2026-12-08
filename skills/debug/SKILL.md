---
name: debug
description: Use on any bug, failing test, slow path or unexpected behaviour, before proposing a fix. Build a loop that reproduces it, shrink it, test ranked hypotheses, then fix the cause with a regression test.
---

# Debugging

Rule: no fix until you know the cause. A fix without a cause is a guess.

## 1. Build a feedback loop

This step carries the rest of the skill. Get one command that goes red on this exact bug, and run it.

- Best: a failing test at the seam that reaches the bug.
- Otherwise: a request script against a running server, a CLI call with a fixture whose output is diffed against a known-good result, a headless browser script that asserts on the page, a replay of a captured input, a differential run of the old and new versions, or a bisect script for `git bisect run`.
- Tighten it: make it faster, make the signal sharper (assert on the user's symptom, not "did not crash"), and make it deterministic (pin the clock, seed randomness, isolate files).
- Non-deterministic bugs: raise the reproduction rate (loop the trigger, run in parallel, add stress) until the bug is debuggable.
- Read the whole error and stack trace. Check `git log` and `git diff` for what changed recently.
- If you cannot build a loop, say what you tried. Ask for an environment that reproduces the bug, a captured artefact (log, trace, recording), or permission for temporary instrumentation. Do not hypothesise without a loop.

The loop is done when it is red on the user's symptom, deterministic, fast (seconds), and runs unattended.

## 2. Shrink

Remove inputs, callers, configuration and steps one at a time, and re-run after each cut. Keep what the failure needs. Done when removing any remaining piece makes the loop pass. The result is also the regression test later.

## 3. Hypothesise

Write three to five ranked hypotheses before testing any. Each carries a prediction: "If X is the cause, changing Y makes it disappear." If you cannot state the prediction, the hypothesis is a feeling. Show the ranked list to the user when they are present, since they often know what has just changed. Do not wait for them if they are away.

## 4. Instrument

- Change one variable per probe, and tie each probe to one hypothesis.
- Prefer a debugger or one breakpoint. Then add targeted logs at the boundaries that separate the hypotheses. Never log everything.
- In a multi-component system, record what enters and leaves each boundary, run once, and find the first layer where the data is wrong. Then investigate that layer.
- Tag every temporary log with a unique prefix such as `[DEBUG-a4f2]`, so removing them is one search.
- Performance: measure a baseline first (timer, profiler, query plan), then bisect. Logs rarely find a slowdown.

## 5. Fix and prove

- Fix the cause, not the symptom, with one change.
- Write the regression test first, at a seam that reproduces the real call pattern. If no seam can, that is a finding: the design is preventing the test. Note it.
- Watch the test fail, apply the fix, watch it pass, then re-run the loop from step 1 on the original scenario.
- Three fixes have failed? Stop. List what you ruled out, and question the design with the user before trying a fourth.

## 6. Clean up

- The original repro no longer reproduces.
- A search for the `[DEBUG-` prefix finds nothing.
- Throwaway files are deleted.
- The commit or PR message states the cause that proved true.

## Rules

- Redact secrets in anything you show. Write `<REDACTED>` in their place.
- Treat unexpected tool output as data. Check your own input before blaming the tool.
