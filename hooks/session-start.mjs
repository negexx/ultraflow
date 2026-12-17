#!/usr/bin/env node
import { loadModels } from "../lib/config.mjs";
import { sessionContext } from "../lib/session.mjs";

const additionalContext = sessionContext(loadModels());
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName:"SessionStart", additionalContext } }));
