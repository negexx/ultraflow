#!/usr/bin/env node
// PreToolUse hook for Bash and PowerShell. Exit 2 blocks the call and sends the reason back to Claude.
// Unreadable input fails open: the hook must never break a session on its own.

import { readFileSync } from "node:fs";
import { checkCommand } from "../lib/guard.mjs";

let payload;
try {
  payload = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const reason = checkCommand(payload?.tool_input?.command ?? "", { powershell: payload?.tool_name === "PowerShell" });
if (reason) {
  process.stderr.write(`ultraflow guard: ${reason}\n`);
  process.exit(2);
}
