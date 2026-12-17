// Blocks a short list of destructive shell commands. It is a convenience guard,
// not a sandbox: it matches command text, so a determined command can get past it.

const SEGMENT_SPLIT = /\s*(?:&&|\|\||;|\|)\s*/;
const DANGEROUS_TARGETS = new Set([
  "/", "/*", "~", "~/", "*", ".", "./", "./*", "..", "../",
  "$HOME", "${HOME}", "\\", "C:\\", "C:/", "c:\\",
]);

// Returns a reason string when the command must be blocked, otherwise null.
export function checkCommand(command = "") {
  if (/\b(curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^|]*\|\s*(sudo\s+)?(sh|bash|zsh|pwsh|powershell|iex|Invoke-Expression)\b/i.test(command)) {
    return "Piping a download into a shell is blocked. Download the script, read it, then run it yourself.";
  }
  if (/\b(DROP\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE\s+TABLE)\b/i.test(command)) {
    return "Destructive SQL is blocked. Run it yourself after reviewing it.";
  }
  if (/(>>?|\b(tee|Set-Content|Out-File|Add-Content|cp|mv|copy|move)\b)[^\n]*\.env(\.[\w.-]+)?(?=\s|$|["'])/i.test(command)) {
    return "Writing a .env file is blocked. Edit it yourself.";
  }
  for (const segment of command.split(SEGMENT_SPLIT)) {
    const reason = segmentReason(segment.trim());
    if (reason) return reason;
  }
  return null;
}

function segmentReason(segment) {
  const tokens = segment.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  const [cmd, ...args] = tokens;
  switch (cmd.toLowerCase()) {
    case "git":
      return gitReason(args);
    case "rm":
      return rmReason(args);
    case "remove-item":
      return removeItemReason(args);
    default:
      return null;
  }
}

function gitReason(args) {
  const [sub] = args;
  if (sub === "push" && (args.includes("--force") || args.includes("-f"))) {
    return "Force push is blocked. --force-with-lease is allowed; a plain force push needs you to run it yourself.";
  }
  if (sub === "reset" && args.includes("--hard")) {
    return "git reset --hard discards uncommitted work. Check git status and run it yourself.";
  }
  if (sub === "clean" && args.some((a) => /^-[a-z]*f/i.test(a) || a === "--force")) {
    return "git clean -f deletes untracked files. Check git status and run it yourself.";
  }
  return null;
}

function rmReason(args) {
  const recursive = args.some((a) => /^-[a-zA-Z]*[rR]/.test(a) || a === "--recursive");
  const targets = args.filter((a) => !a.startsWith("-")).map(unquote);
  if (recursive && targets.some((t) => DANGEROUS_TARGETS.has(t) || /^[a-z]:[\\/]*\*?$/i.test(t))) {
    return "Recursive delete of a root, home or wildcard path is blocked. Run it yourself after checking the path.";
  }
  return null;
}

function removeItemReason(args) {
  const recurse = args.some((a) => /^-recurse$/i.test(a));
  const targets = args.filter((a) => !a.startsWith("-")).map(unquote);
  if (recurse && targets.some((t) => DANGEROUS_TARGETS.has(t) || /^[a-z]:[\\/]*\*?$/i.test(t))) {
    return "Remove-Item -Recurse on a root, home or wildcard path is blocked. Run it yourself after checking the path.";
  }
  return null;
}

const unquote = (token) => token.replace(/^["']|["']$/g, "");
