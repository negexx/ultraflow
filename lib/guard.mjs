// Blocks a short list of destructive shell commands. It is a convenience guard,
// not a sandbox: it matches command text, so a determined command can get past it.
import { parse } from "./shell.mjs";

const DANGEROUS_TARGETS = new Set([
  "/", "/*", "~", "~/", "~/*", "*", ".", "./", "./*", "..", "../", "$HOME", "$HOME/", "$HOME/*",
]);
const DOWNLOADS = new Set(["curl", "wget", "iwr", "irm", "invoke-webrequest", "invoke-restmethod"]);
const POSIX_SHELLS = new Set(["sh", "bash", "zsh", "dash", "cmd"]);
const POWERSHELLS = new Set(["pwsh", "powershell", "iex", "invoke-expression"]);
const EVALUATORS = new Set(["eval", "iex", "invoke-expression"]);
// Programs that run a command somewhere else.
const REMOTE_RUNNERS = new Set(["ssh", "docker", "podman", "kubectl", "wsl"]);
const DB_CLIENTS = new Set([
  "psql", "mysql", "mariadb", "sqlite3", "sqlcmd", "invoke-sqlcmd", "duckdb", "cockroach", "clickhouse", "clickhouse-client",
  "pgcli", "mycli", "litecli", "usql", "pg:psql", "wrangler", "turso", "bq", "snowsql", "prisma",
]);
const DESTRUCTIVE_SQL = /\b(DROP\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE\s+TABLE)\b/i;
const ENV_FILE = /\.env(\.[\w.-]+)?$/i;
const FILE_WRITERS = new Set(["tee", "set-content", "out-file", "add-content", "mv", "move", "move-item"]);
const FILE_COPIERS = new Set(["cp", "copy", "copy-item"]);
const TREE_REMOVERS = new Set(["remove-item", "ri", "rd", "rmdir", "del", "erase"]);
const KEYWORDS = new Set(["then", "do", "else", "elif", "if", "while", "until", "!", "{", "}"]);
// Commands that run another command, with the flags of theirs that take a separate value.
const WRAPPERS = {
  sudo: ["-u", "-g", "-h", "-p", "-C", "-r", "-t", "-U", "-D", "--user", "--group"],
  doas: ["-u", "-C"], env: ["-u", "-C"], nice: ["-n"], nohup: [], time: [], command: [], exec: [],
  timeout: ["-s", "-k"], xargs: ["-n", "-I", "-L", "-P", "-d", "-E", "-s"],
};
const GIT_VALUE_FLAGS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env"]);
const MAX_DEPTH = 20;

// "/usr/bin/git", "git.exe" and "\rm" name git, git and rm.
const nameOf = (word = "") => word.split(/[\\/]/).pop().replace(/\.(exe|cmd)$/i, "").toLowerCase();

// Returns a reason string when the command must be blocked, otherwise null.
export function checkCommand(command = "", { powershell = false } = {}) {
  try {
    return inspect(command, powershell, 0);
  } catch {
    // A command the guard cannot read is one it cannot vouch for.
    return "This command is too tangled for the guard to check. Split it into simpler commands.";
  }
}

function inspect(command, powershell, depth) {
  if (depth > MAX_DEPTH) throw Error("Nested too deeply");
  const pipelines = [];
  for (const part of parse(command, powershell)) {
    if (part.piped && pipelines.length) pipelines.at(-1).push(part);
    else pipelines.push([part]);
  }
  for (const pipeline of pipelines) {
    const reason = pipelineReason(pipeline, powershell, depth);
    if (reason) return reason;
  }
  return null;
}

// The dialect that a program reads its script in. Others keep the one they were called from.
const dialect = (name, current) => (POWERSHELLS.has(name) ? true : POSIX_SHELLS.has(name) ? false : current);
const isShell = (name) => POSIX_SHELLS.has(name) || POWERSHELLS.has(name);

function pipelineReason(pipeline, powershell, depth) {
  const commands = pipeline.map((part) => ({ ...part, words: unwrap(part.words) }));
  const names = commands.map((c) => nameOf(c.words[0]));
  const download = names.findIndex((n) => DOWNLOADS.has(n));
  if (download >= 0 && names.slice(download + 1).some(isShell)) {
    return "Piping a download into a shell is blocked. Download the script, read it, then run it yourself.";
  }
  // Joined, so SQL is still seen when a stray quote has split it into words.
  const text = pipeline.flatMap((c) => [c.words.join(" "), ...c.bodies]);
  if (pipeline.some((c) => c.words.some((w) => DB_CLIENTS.has(nameOf(w)))) && text.some((t) => DESTRUCTIVE_SQL.test(t))) {
    return "Destructive SQL is blocked. Run it yourself after reviewing it.";
  }
  // Text that reaches a shell is a script. So is any substitution.
  const scripts = commands.flatMap((c) => c.subs.map((script) => [script, powershell]));
  const shell = names.find(isShell);
  if (shell) scripts.push(...commands.flatMap((c) => c.bodies.map((script) => [script, dialect(shell, powershell)])));
  for (const part of commands) {
    const reason = commandReason(part.words, part.redirects, powershell, scripts);
    if (reason) return reason;
  }
  for (const [script, scriptIsPowerShell] of scripts) {
    const reason = inspect(script, scriptIsPowerShell, depth + 1);
    if (reason) return reason;
  }
  return null;
}

// Judges one command, and adds to `scripts` any text it hands to a shell.
function commandReason([first, ...rest], redirects, powershell, scripts) {
  const name = nameOf(first);
  // PowerShell also accepts -Name:value.
  const args = name === "git" ? rest : rest.flatMap((a) => a.match(/^(-[a-z]+):(.*)$/is)?.slice(1) ?? a);
  if (isShell(name)) {
    const flag = args.findIndex((a) => /^(-[a-z]*c|-command|\/\/?[ck])$/i.test(a));
    const positional = /^(pwsh|powershell)$/.test(name) && args.findLast((a) => !a.startsWith("-") && /\s/.test(a));
    if (flag >= 0) scripts.push([args.slice(flag + 1).join(" "), dialect(name, powershell)]);
    else if (positional) scripts.push([positional, true]);
  }
  if (EVALUATORS.has(name)) scripts.push([args.join(" "), dialect(name, powershell)]);
  if (REMOTE_RUNNERS.has(name)) {
    scripts.push(...args.filter((a) => /\s/.test(a)).map((script) => [script, false]));
    const start = args.findIndex((a) => isShell(nameOf(a)) || /^(git|rm)$/.test(nameOf(a)));
    if (start >= 0) return commandReason(args.slice(start), redirects, false, scripts);
  }
  if (writtenFiles(name, args, redirects).some((file) => ENV_FILE.test(file))) {
    return "Writing a .env file is blocked. Edit it yourself.";
  }
  if (name === "git") return gitReason(args);
  if (name === "rm") return rmReason(args);
  if (TREE_REMOVERS.has(name)) return removeItemReason(args);
  return null;
}

// Drops shell keywords, assignments and wrappers such as sudo from the front.
function unwrap(words) {
  let i = 0;
  while (i < words.length) {
    const name = nameOf(words[i]);
    if (words[i].startsWith("$") && words[i + 1] === "=") i += 2;
    else if (KEYWORDS.has(words[i]) || /^\w+=/.test(words[i])) i++;
    else if (Object.hasOwn(WRAPPERS, name)) {
      i++;
      while (words[i]?.startsWith("-")) i += WRAPPERS[name].includes(words[i]) ? 2 : 1;
      if (name === "timeout") i++; // its duration
    } else break;
  }
  return words.slice(i);
}

function writtenFiles(name, args, redirects) {
  // Not a flag, and not a Windows switch such as /y.
  const plain = args.filter((a) => !a.startsWith("-") && !/^\/[a-z-]$/i.test(a));
  if (FILE_WRITERS.has(name)) return [...redirects, ...plain];
  if (!FILE_COPIERS.has(name)) return redirects;
  const destination = args.findIndex((a) => /^-dest/i.test(a));
  return [...redirects, (destination >= 0 ? args[destination + 1] : plain.at(-1)) ?? ""];
}

function gitReason(args) {
  let i = 0;
  while (args[i]?.startsWith("-")) i += GIT_VALUE_FLAGS.has(args[i]) ? 2 : 1;
  const [sub, ...rest] = args.slice(i);
  // A "+" before a refspec forces that ref, with or without --force-with-lease.
  if (sub === "push" && rest.some((a) => a === "--force" || /^-[a-zA-Z]*f/.test(a) || a.startsWith("+"))) {
    return "Force push is blocked. --force-with-lease is allowed; a plain force push needs you to run it yourself.";
  }
  if (sub === "reset" && rest.includes("--hard")) {
    return "git reset --hard discards uncommitted work. Check git status and run it yourself.";
  }
  if (sub === "clean" && rest.some((a) => /^-[a-z]*f/i.test(a) || a === "--force")) {
    return "git clean -f deletes untracked files. Check git status and run it yourself.";
  }
  return null;
}

function dangerous(target) {
  const path = target.replaceAll("\\", "/").replace(/^\$(home|\{home\})/i, "$HOME");
  return DANGEROUS_TARGETS.has(path) || /^[a-z]:\/*\*?$/i.test(path);
}

function rmReason(args) {
  const recursive = args.some((a) => /^-[a-zA-Z]*[rR]/.test(a) || a === "--recursive");
  if (recursive && args.filter((a) => !a.startsWith("-")).some(dangerous)) {
    return "Recursive delete of a root, home or wildcard path is blocked. Run it yourself after checking the path.";
  }
  return null;
}

function removeItemReason(args) {
  const recurse = args.some((a) => /^-recurse$/i.test(a));
  if (recurse && args.filter((a) => !a.startsWith("-")).some(dangerous)) {
    return "Remove-Item -Recurse on a root, home or wildcard path is blocked. Run it yourself after checking the path.";
  }
  return null;
}
