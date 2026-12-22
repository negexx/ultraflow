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

// A request that is only about visible text: a typo on a page, label or document, or a docs edit.
// The target must end the request, so anything added after it is judged as usual.
const TEXT_ONLY = /^\s*(?:(?:fix\s+)?(?:a\s+|the\s+)?(?:typo|spelling(?:\s+mistake)?)(?:\s+(?:in|on)\s+(?:the\s+)?(?:[\w-]+\s+){0,3}?(?:page|copy|label|docs?|documentation|readme|comments?|message|footer|header|title|text|button))?|(?:fix|improve|update|rewrite|edit|reword|clarify)\s+(?:the\s+)?(?:\w+\s+)?(?:docs?|documentation|readme))\s*\.?\s*$/i;
const SECOND_CHANGE = /\b(and|then|also|plus|while)\b|[&\n]/i;
const DOCUMENT_PATH = /\.(md|mdx|txt|rst)$/i;
const DEPLOYMENT_PATH = /(^|[\\/])(\.github[\\/]workflows|infra|deploy|terraform|k8s)[\\/]/i;

// Every built-in risk word in the request and paths, as [reason, word] pairs.
function riskHits(text, paths) {
  const hits = [];
  const spoken = words(text);
  const codeText = spoken.replace(DOC_PHRASE, " ");
  for (const pattern of [...CRITICAL_PATTERNS, ...SOFT_PATTERNS]) {
    const hit = (SOFT_PATTERNS.includes(pattern) ? codeText : spoken).match(pattern);
    if (hit) hits.push(["risk signal: " + hit[0], hit[0].toLowerCase()]);
    for (const p of paths) {
      const found = words(p).match(pattern);
      if (found) hits.push(["risk-sensitive path: " + p, found[0].toLowerCase()]);
    }
  }
  return hits;
}

// True when a task adds risk that the change's title did not already name.
export function addsRisk(title, task, paths = []) {
  if (paths.some((p) => DEPLOYMENT_PATH.test(p))) return true;
  const known = new Set(riskHits(title, []).map(([, word]) => word));
  return riskHits(task, paths).some(([, word]) => !known.has(word));
}

// Order matters: an explicit override wins, then a typo or docs request is Fast, then deployment paths
// and keywords, then other Fast signals, and everything else is Standard. A keyword result is advisory:
// the caller may keep Standard with a recorded reason. Deployment paths and project rules are not.
export function classify({ text = "", paths = [], override } = {}) {
  if (override !== undefined) {
    if (!Object.hasOwn(MODES, override)) throw new Error(`unknown mode: ${override}`);
    return result(override, [`override: ${override}`]);
  }

  if (TEXT_ONLY.test(text) && !SECOND_CHANGE.test(text) && paths.every((p) => DOCUMENT_PATH.test(p)))
    return result("fast", ["only a typo or documentation"]);

  const keywords = [...new Set(riskHits(text, paths).map(([reason]) => reason))];
  if (paths.some((p) => DEPLOYMENT_PATH.test(p))) return result("critical", ["deployment or automation configuration", ...keywords]);
  if (keywords.length > 0) return { ...result("critical", keywords), advisory: true };

  const docsOnly = paths.length > 0 && paths.every((p) => DOC_OR_CONFIG_PATH.some((re) => re.test(p)));
  if (docsOnly) return result("fast", ["every changed path is docs or config"]);

  const smallAndClear = paths.length <= 1 && (SMALL_TEXT.test(text) || (FIX_TEXT.test(text) && OBVIOUS_TEXT.test(text)));
  if (smallAndClear) return result("fast", ["one path or none, and the request is small and clear"]);

  return result("standard", ["default: feature or multi-file change"]);
}

function result(mode, reasons) {
  return { mode, reasons, use: MODES[mode].use, flow: MODES[mode].flow };
}
