// Execution modes and the classifier that picks one. Pure functions, no I/O.

export const MODES = {
  fast: {
    use: "docs, typos, config, small isolated bug with an obvious cause",
    flow: ["implement (implementer)", "verify", "offer a commit (ask first)"],
  },
  standard: {
    use: "features, multi-file changes, ordinary refactors",
    flow: [
      "short brainstorm (spec in chat)",
      "tracker issue from the approved spec (required; draft shown, created on your yes)",
      "short plan in chat",
      "TDD at agreed seams",
      "implement (implementer; escalate to Sonnet for complex steps)",
      "review per slice (reviewer)",
      "verify",
    ],
  },
  critical: {
    use: "unsafe code, concurrency, security, architecture, money, auth, payments",
    flow: [
      "brainstorm (grill until resolved)",
      "tracker issue from the approved spec (required; draft shown, created on your yes)",
      "written plan (planner)",
      "approval from the user",
      "worktree",
      "TDD at agreed seams",
      "implement, one subagent per task",
      "review per task (reviewer)",
      "verify",
      "branch review (branch-reviewer, GPT-6.2 Sol)",
      "offer a PR for human review (ask first)",
    ],
  },
};

// Whole words only: "author" and "tokenizer" do not match the stems "auth" and "token".
const CRITICAL_PATTERNS = [
  /\bauth(enticat\w*|oriz\w*)?\b/i,
  /\blogins?\b/i,
  /\bcrypt(o|ography|ographic)?\b/i,
  /\bsecrets?\b/i,
  /\bpayments?\b/i,
  /\bbilling\b/i,
  /\bpermissions?\b/i,
  /\bsecurity\b/i,
  /\bmigrations?\b/i,
  /\bunsafe\b/i,
  /\bconcurren(t|cy|tly)\b/i,
  /\bmutex(es)?\b/i,
  /\bdeadlock(s|ed)?\b/i,
  /\brace conditions?\b/i,
  /\bpasswords?\b/i,
  /\bmoney\b/i,
];
// Also critical, but common in documentation. In a request's text they count only outside a documentation phrase.
// File paths always count.
const SOFT_PATTERNS = [/\bsessions?\b/i, /\btokens?\b/i];
// "session docs", "token documentation", "docs for the session": a documentation phrase, not a security change.
const DOC_PHRASE = /\b(sessions?|tokens?)\s+(docs?|documentation|readme)\b|\b(docs?|documentation|readme)\s+(for|on|about|of)\s+(the\s+)?(sessions?|tokens?)\b/gi;
// Splits camelCase, so "sessionStore" reads as two words and "tokenizer" stays one.
const words = (s) => s.replace(/([a-z])([A-Z])/g, "$1 $2");
const DOC_OR_CONFIG_PATH = [
  /\.(md|mdx|txt|rst)$/i,
  /(^|\/)docs\//i,
  /\.(json|ya?ml|toml|ini)$/i,
  /(^|\/)\.gitignore$/i,
];
const SMALL_TEXT = /\b(typo|spelling|readme|comments?|rename|documentation|docs?)\b/i;
const FIX_TEXT = /\b(bug|fix)\b/i;
const OBVIOUS_TEXT = /\b(one-line|obvious|small|minor|tiny)\b/i;

// Order matters: an explicit override wins, then Critical signals escalate,
// then Fast signals, and everything else is Standard.
export function classify({ text = "", paths = [], override } = {}) {
  if (override !== undefined) {
    if (!MODES[override]) throw new Error(`unknown mode: ${override}`);
    return result(override, [`override: ${override}`]);
  }

  const critical = [];
  const spoken = words(text);
  const codeText = spoken.replace(DOC_PHRASE, " ");
  for (const pattern of [...CRITICAL_PATTERNS, ...SOFT_PATTERNS]) {
    const said = SOFT_PATTERNS.includes(pattern) ? codeText : spoken;
    if (pattern.test(said)) critical.push(`request text matches ${pattern.source}`);
    const path = paths.find((p) => pattern.test(words(p)));
    if (path) critical.push(`path ${path} matches ${pattern.source}`);
  }
  if (critical.length > 0) return result("critical", critical);

  const docsOnly = paths.length > 0 && paths.every((p) => DOC_OR_CONFIG_PATH.some((re) => re.test(p)));
  if (docsOnly) return result("fast", ["every changed path is docs or config"]);

  const smallAndClear = paths.length <= 1 && (SMALL_TEXT.test(text) || (FIX_TEXT.test(text) && OBVIOUS_TEXT.test(text)));
  if (smallAndClear) return result("fast", ["one path or none, and the request is small and clear"]);

  return result("standard", ["default: feature or multi-file change"]);
}

function result(mode, reasons) {
  return { mode, reasons, use: MODES[mode].use, flow: MODES[mode].flow };
}
