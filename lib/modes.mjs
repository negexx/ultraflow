// Execution modes and the classifier that picks one. Pure functions, no I/O.

export const MODES = {
  fast: {
    use: "docs, typos, config, small isolated bug with an obvious cause",
    flow: ["implement (implementer)", "verify", "offer a commit (ask first)"],
  },
  standard: {
    use: "features, multi-file changes, ordinary refactors",
    flow: [
      "short brainstorm (save spec delta)",
      "tracker issue from the approved spec (local or authorized GitHub)",
      "dependency plan",
      "TDD at agreed seams",
      "implement independent tasks in parallel (one isolated implementer per task)",
      "review per slice (reviewer)",
      "verify",
    ],
  },
  critical: {
    use: "unsafe code, concurrency, security, architecture, money, auth, payments",
    flow: [
      "clarify success, failure and rollback conditions",
      "tracker issue from the approved spec (local or authorized GitHub)",
      "written plan (planner)",
      "approval from the user",
      "worktree",
      "TDD at agreed seams",
      "implement independent tasks in parallel (one isolated implementer per task)",
      "review per task (reviewer)",
      "verify",
      "branch review (branch-reviewer)",
      "offer a PR for human review (ask first)",
    ],
  },
};

// Whole words only: "author" and "tokenizer" do not match the stems "auth" and "token".
const CRITICAL_PATTERNS = [
  /\b(architecture|breaking changes?|data loss|data retention|irreversible|multi[- ]tenant|access control|production rollout|distributed transactions?|schema changes?|backward incompatibility|disaster recovery|public api removal|privilege escalation)\b/i,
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
const words = (s) => s.replaceAll("_"," ").replace(/([a-z])([A-Z])/g, "$1 $2");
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
    if (!Object.hasOwn(MODES, override)) throw new Error(`unknown mode: ${override}`);
    return result(override, [`override: ${override}`]);
  }

  const critical = [];
  const spoken = words(text);
  const codeText = spoken.replace(DOC_PHRASE, " ");
  for (const pattern of [...CRITICAL_PATTERNS, ...SOFT_PATTERNS]) {
    const said = SOFT_PATTERNS.includes(pattern) ? codeText : spoken;
    const hit = said.match(pattern);
    if (hit) critical.push("risk signal: " + hit[0]);
    const path = paths.find((p) => pattern.test(words(p)));
    if (path) critical.push("risk-sensitive path: " + path);
  }
  if (critical.length > 0) return result("critical", critical);

  if (paths.some(p => /(^|[\\/])(\.github[\\/]workflows|infra|deploy|terraform|k8s)[\\/]/i.test(p))) return result("critical", ["deployment or automation configuration"]);
  const docsOnly = paths.length > 0 && paths.every((p) => DOC_OR_CONFIG_PATH.some((re) => re.test(p)));
  if (docsOnly) return result("fast", ["every changed path is docs or config"]);

  const smallAndClear = paths.length <= 1 && (SMALL_TEXT.test(text) || (FIX_TEXT.test(text) && OBVIOUS_TEXT.test(text)));
  if (smallAndClear) return result("fast", ["one path or none, and the request is small and clear"]);

  return result("standard", ["default: feature or multi-file change"]);
}

function result(mode, reasons) {
  return { mode, reasons, use: MODES[mode].use, flow: MODES[mode].flow };
}
