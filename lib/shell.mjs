// Splits Bash or PowerShell text into commands for the guard. It knows quotes, escapes, comments,
// line continuations, redirects, substitutions, heredocs and here-strings. It is not a shell: it
// expands nothing.

const HERE_STRING = /@(['"])\n([\s\S]*?)\n\1@/y;
const HEREDOC = /<<-?[ \t]*(?:\\|(['"]))?([^\s;&|<>()'"\\]+)\1?/y;
const at = (pattern, source, i) => {
  pattern.lastIndex = i;
  return pattern.exec(source);
};

// Each command is { words, redirects, bodies, subs, piped }: its arguments, the files its output
// goes to, the text fed to its input, the substitutions it runs, and whether a pipe feeds it.
// Throws on text so tangled that reading it would take too long.
export function parse(text, powershell = false) {
  // Both shells continue a line that ends in their escape character.
  const source = text.replace(/\r\n/g, "\n").replace(powershell ? /`\n/g : /\\\n/g, powershell ? " " : "");
  const context = {
    powershell,
    escape: powershell ? "`" : "\\",
    left: 40 * source.length + 1_000_000,
    spend() {
      if (--this.left < 0) throw Error("Too tangled to read");
    },
  };
  // An unterminated quote would hide everything after it, so read the text again with quotes ignored.
  return scan(source, context, true) ?? scan(source, context, false);
}

function scan(source, context, quoting) {
  const { powershell, escape } = context;
  const commands = [];
  const heredocs = [];
  const fresh = (piped) => ({ words: [], redirects: [], bodies: [], subs: [], piped });
  let command = fresh(false);
  let word = null;
  let target = "words";
  let i = 0;

  const add = (text) => (word = (word ?? "") + text);
  const endWord = () => {
    if (word === null) return;
    command[target].push(word);
    word = null;
    target = "words";
  };
  const endCommand = (piped) => {
    endWord();
    target = "words";
    const used = command.words.length || command.redirects.length || command.bodies.length || command.subs.length;
    if (used || heredocs.some((h) => h.command === command)) {
      commands.push(command);
      command = fresh(piped);
    } else command.piped ||= piped;
  };
  // Keeps text up to `end` inside the current word, so what follows stays with this command.
  const keep = (end) => {
    add(source.slice(i, end + 1));
    i = end;
  };

  for (; i < source.length; i++) {
    context.spend();
    const c = source[i];
    const next = source[i + 1] ?? "";
    let match;
    let end;

    if (powershell && c === "<" && next === "#") {
      endWord();
      end = source.indexOf("#>", i + 2);
      i = end < 0 ? source.length : end + 1;
    } else if (quoting && c === "@" && (word === null || word.endsWith("=")) && (match = at(HERE_STRING, source, i))) {
      add(match[2]);
      if (match[1] === '"') command.subs.push(...substitutions(match[2], context));
      i += match[0].length - 1;
    } else if (c === "\n") {
      endCommand(false);
      for (const heredoc of heredocs.splice(0)) i = readBody(source, i, heredoc, context);
    } else if (c === " " || c === "\t") endWord();
    else if (c === escape && (powershell || (quoting ? "'\"()`$;&|{}<>" : "()`$;&|{}<>").includes(next))) add(source[++i] ?? "");
    else if (c === "'" || c === '"') {
      add("");
      if (quoting) {
        end = closingQuote(source, i, context);
        if (end < 0) return null;
        const inner = source.slice(i + 1, end);
        if (c === '"') command.subs.push(...substitutions(inner, context));
        add(inner);
        i = end;
      }
    } else if (c === "#" && word === null) {
      while (i + 1 < source.length && source[i + 1] !== "\n") i++;
    } else if (!powershell && source.startsWith("<<<", i)) {
      endWord();
      target = "bodies";
      i += 2;
    } else if (!powershell && c === "<" && (match = at(HEREDOC, source, i))) {
      endWord();
      heredocs.push({ tag: match[2], literal: /^<<-?[ \t]*[\\'"]/.test(match[0]), command });
      i += match[0].length - 1;
    } else if (source.startsWith("$((", i) || (source.startsWith("((", i) && word === null && !command.words.length)) {
      // Arithmetic: a "<<" inside it shifts bits and opens no heredoc.
      end = source.indexOf("))", i + 2);
      if (end < 0) add(c);
      else keep(end + 1);
    } else if (source.startsWith("${", i) && (end = source.indexOf("}", i)) >= 0) {
      command.subs.push(...substitutions(source.slice(i, end), context));
      keep(end);
    } else if ((source.startsWith("$(", i) || (c === "(" && (word !== null || command.words.length))) &&
      (end = closingParen(source, c === "$" ? i + 1 : i, context)) >= 0) {
      // A substitution, or a parenthesised argument: it runs, and the command goes on after it.
      command.subs.push(source.slice(c === "$" ? i + 2 : i + 1, end));
      keep(end);
    } else if (!powershell && c === "`" && (end = source.indexOf("`", i + 1)) >= 0) {
      command.subs.push(source.slice(i + 1, end));
      keep(end);
    } else if (c === "(" || c === ")" || c === ";") endCommand(false);
    else if ((c === "{" || c === "}") && (powershell ? !/[$@]$/.test(word ?? "") : word === null && /^(\s|;|\||&|\)|)$/.test(next))) {
      endCommand(false);
    } else if (c === "<") endWord();
    else if (c === ">") {
      if (/^\d$/.test(word ?? "")) word = null;
      endWord();
      target = "redirects";
      if (next !== "" && ">|&".includes(next)) i++;
    } else if (c === "|") {
      endCommand(next !== "|");
      if (next === "|" || next === "&") i++;
    } else if (c === "&") {
      if (next !== ">") endCommand(false);
      if (next === "&") i++;
    } else add(c);
  }
  endCommand(false);
  return commands;
}

// Index of the quote that closes the one at `start`, or -1.
function closingQuote(source, start, context) {
  const quote = source[start];
  for (let i = start + 1; i < source.length; i++) {
    context.spend();
    if (quote === '"' && source.startsWith("$(", i)) {
      const end = closingParen(source, i + 1, context);
      if (end >= 0) i = end;
    } else if (quote === '"' && source[i] === context.escape && (context.powershell || '"\\`$'.includes(source[i + 1] ?? " "))) {
      i++;
    } else if (source[i] === quote) return i;
  }
  return -1;
}

// Index of the parenthesis that closes the one at `start`, or -1. Parentheses inside quotes or
// heredoc bodies do not count.
function closingParen(source, start, context) {
  const heredocs = [];
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    context.spend();
    const c = source[i];
    let match;
    if (c === context.escape) i++;
    else if (!context.powershell && c === "<" && source[i - 1] !== "<" && (match = at(HEREDOC, source, i))) {
      heredocs.push({ tag: match[2], literal: true, command: { bodies: [], subs: [] } });
      i += match[0].length - 1;
    } else if (c === "\n" && heredocs.length) {
      for (const heredoc of heredocs.splice(0)) i = readBody(source, i, heredoc, context);
    } else if (c === "'" || c === '"') {
      const end = closingQuote(source, i, context);
      if (end >= 0) i = end;
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i;
  }
  return -1;
}

// Reads a heredoc body that starts after the newline at `from`, and returns the index of the newline
// that ends it. Without a terminator it reads nothing, so the lines are still checked as commands.
function readBody(source, from, { tag, literal, command }, context) {
  const lines = [];
  for (let i = from + 1; i < source.length; ) {
    context.spend();
    let end = source.indexOf("\n", i);
    if (end < 0) end = source.length;
    const line = source.slice(i, end);
    if (line.trim() === tag) {
      const body = lines.join("\n");
      command.bodies.push(body);
      if (!literal) command.subs.push(...substitutions(body, context));
      return end - (end === source.length ? 1 : 0);
    }
    lines.push(line);
    i = end + 1;
  }
  return from;
}

// The commands inside $( ) and backticks. A shell runs them even within double quotes, unless
// escaped. In PowerShell a backtick is the escape and runs nothing.
function substitutions(text, context) {
  const found = [];
  for (let i = 0; i < text.length; i++) {
    context.spend();
    if (text[i] === context.escape) {
      i++;
      continue;
    }
    const open = text.startsWith("$(", i) ? i + 1 : !context.powershell && text[i] === "`" ? i : -1;
    if (open < 0) continue;
    const end = text[open] === "`" ? text.indexOf("`", open + 1) : closingParen(text, open, context);
    if (end < 0) continue;
    // Skipped as a whole: what it quotes is for the parse of the substitution to judge.
    found.push(text.slice(open + 1, end));
    i = end;
  }
  return found;
}
