# Keep change records in the project

Status: accepted

## Context

A new Claude Code session must be able to resume multi-stage work offline. A monolithic ledger would cause merge conflicts across independent features. A hosted database would require setup and access management for every user.

## Decision

Use one schema-versioned JSON file per change, with stable criterion and task IDs. Insert dependencies before their consumers. An exclusive file lock serializes updates within the checkout. Save through a temporary file in the same directory. Separate generated snapshots and GitHub cache from the committed plan.

## Consequences

Git can show and review the plan alongside the implementation. A task reopening invalidates successors. Independent checkouts still need coordination, especially during publication. Resolve divergent evidence by rerunning the affected checks. The record is editable, so its attestations depend on the reviewer and the repository's normal review controls.
