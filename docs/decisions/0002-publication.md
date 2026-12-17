# Keep publication explicit and resumable

Status: accepted

## Context

A session may begin for investigation, resume after a crash or operate without a network. Deleting a branch or publishing from a hook could affect a shared repository without a current request.

## Decision

SessionStart reads a bounded summary. GitHub writes for a change require an explicit repository and apply flag. A reviewed change, a named feature branch and a verified revision are required for an automated draft PR. Remote links are cached after each successful step. Keep existing PR descriptions intact.

## Consequences

The operator owns merge, branch cleanup and Project configuration. After pushing new commits to an existing PR, check whether its original description needs updating. If a remote call times out, inspect GitHub before retrying. Remote API writes and local cache saves cannot be one transaction.
