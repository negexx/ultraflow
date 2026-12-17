---
name: tdd
description: "Use when implementing a feature or fixing a bug in fast, standard or critical mode. Test-first, in vertical slices, through agreed seams: one failing test, the least code to pass it, then refactor while green."
---

# Test-driven development

Rule: no production code without a failing test you watched fail for the expected reason. Code written before its test is deleted and written again from the test.

## Seams first

- Before the first test, name the seams: the public functions or commands the tests call. For each, say what it would catch and what it would miss. In critical mode, the user confirms them. In standard mode, state them and continue unless the user objects.
- Tests go through seams only. Never test a private helper, or check the database behind an interface.
- Mock only at system boundaries: network, clock, filesystem, external CLIs. Before you mock something, learn what its real version does, and keep the parts your test depends on real.

## The loop: one slice per cycle

1. RED: write one test for one behaviour through a seam. Run it. It must fail, and fail for the reason you expect: a missing feature, not a typo or a broken import. A test that passes before its code exists is wrong. Fix the test first.
2. GREEN: write the least code that makes it pass. Do not add branches for cases no test covers.
3. REFACTOR: with the suite green, remove duplication and improve names. Run the whole project suite, not only your file.
4. Repeat for the next behaviour. Never write every test before any code: that tests what you imagined, not what the code does.

## Writing a test

- Name the break. Before the body, say which production change should make this test fail, and whether that change is a bug or a deliberate decision. If you cannot name one, drop the test.
- Derive expected values independently: a literal, or a worked example checked by hand. Never let the code under test, or a helper it uses, compute the expectation. Such an assertion passes whatever the code does.
- Assert behaviour, not wording or structure. "A failing call is retried five times and not a sixth" survives a redesign. "MAX_RETRIES is 5" does not.
- Fixtures mirror the whole real structure, not only the fields the test reads.
- A bug fix starts with a test that reproduces the bug and fails on the current code. To prove it, revert the fix once, watch the test fail, then restore the fix and watch it pass.

## Before you call a step done

Mentally break the production code in the realistic ways: a wrong constant or argument, a wrong branch, a missing side effect, an empty return, no check for zero, empty or malformed input. Some test must fail for each one. A break that nothing catches is unprotected.

## Rules

- Report every failing test you see by name, including any you did not cause.
- If a behaviour cannot be tested through a seam, the seam is in the wrong place or the design is wrong. Say so.
- Fast mode may skip RED for docs and configuration only.
