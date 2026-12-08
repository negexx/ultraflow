#!/usr/bin/env node
// SessionStart hook: injects the ultraflow modes, model routing and CLI path into the session.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadModels } from "../lib/config.mjs";
import { describeCleanup, gitRunner, reconcileMerged } from "../lib/cleanup.mjs";
import { sessionContext } from "../lib/session.mjs";
import { detectTracker, ghRunner } from "../lib/tracker.mjs";

try {
  const root = process.cwd();
  let additionalContext = sessionContext(loadModels());
  // Clean up merged ultraflow work. Only when there is a .worktrees folder, so most sessions make no gh calls.
  if (existsSync(join(root, ".worktrees"))) {
    try {
      const results = reconcileMerged({
        root,
        git: gitRunner(root),
        gh: ghRunner(root),
        tracker: detectTracker(root),
      });
      const summary = describeCleanup(results);
      if (summary) additionalContext += `\n${summary}`;
    } catch (error) {
      additionalContext += `\nultraflow cleanup skipped: ${error.message}`;
    }
  }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext } }));
} catch (error) {
  process.stderr.write(`ultraflow: session context not loaded: ${error.message}\n`);
}
