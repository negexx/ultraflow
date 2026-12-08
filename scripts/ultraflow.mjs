#!/usr/bin/env node
// ultraflow command line. Skills, commands and agents call it; its absolute path is in the session context.
//   ultraflow modes --text "..." [--path P]... [--override fast|standard|critical]
//   ultraflow tracker setup | kind | list | create --title T [--label L]... | comment N | close N [--comment C] | relabel N --add L --remove L
//   ultraflow external <role>            prompt on stdin, answer on stdout
//   ultraflow scaffold [dir] [--typecheck C] [--test C] [--lint C] [--build C] [--dry-run]
//   ultraflow session                    the SessionStart context

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadModels } from "../lib/config.mjs";
import { classify } from "../lib/modes.mjs";
import { detectTracker, ensureAndCreate } from "../lib/tracker.mjs";
import { runExternal } from "../lib/external.mjs";
import { scaffold } from "../lib/scaffold.mjs";
import { sessionContext } from "../lib/session.mjs";

const readStdin = () => readFileSync(0, "utf8");

function modes(args) {
  const { values } = parseArgs({
    args,
    strict: true,
    options: {
      text: { type: "string", default: "" },
      path: { type: "string", multiple: true, default: [] },
      override: { type: "string" },
    },
  });
  return classify({ text: values.text, paths: values.path, override: values.override });
}

function tracker(args) {
  const [action, ...rest] = args;
  const { values, positionals } = parseArgs({
    args: rest,
    strict: true,
    allowPositionals: true,
    options: {
      title: { type: "string" },
      label: { type: "string", multiple: true, default: [] },
      add: { type: "string", multiple: true, default: [] },
      remove: { type: "string", multiple: true, default: [] },
      comment: { type: "string" },
    },
  });
  const t = detectTracker(process.cwd());
  const number = Number(positionals[0]);
  switch (action) {
    case "setup":
      if (!t.ensureLabels) return "local backlog: nothing to set up";
      t.ensureLabels();
      return "labels ready";
    case "kind":
      return t.kind;
    case "list":
      return t.list({ label: values.label[0] });
    case "create":
      if (!values.title) throw new Error("tracker create needs --title");
      return ensureAndCreate(t, { title: values.title, body: readStdin(), labels: values.label });
    case "comment":
      return t.comment(number, readStdin());
    case "close":
      return t.close(number, values.comment);
    case "relabel":
      if (!t.relabel) throw new Error("the local backlog does not track labels; edit docs/backlog.md");
      return t.relabel(number, { add: values.add, remove: values.remove });
    default:
      throw new Error("usage: ultraflow tracker setup|kind|list|create|comment|close|relabel ...");
  }
}

function external(args) {
  const [role] = args;
  if (!role) throw new Error("usage: ultraflow external <role>  (prompt on stdin)");
  const { model, stdout } = runExternal(role, readStdin());
  process.stderr.write(`[ultraflow] ${role} answered by ${model}\n`);
  return stdout;
}

function scaffoldCmd(args) {
  const { values, positionals } = parseArgs({
    args,
    strict: true,
    allowPositionals: true,
    options: {
      typecheck: { type: "string" },
      test: { type: "string" },
      lint: { type: "string" },
      build: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const root = resolve(positionals[0] ?? process.cwd());
  const commands = Object.fromEntries(
    ["typecheck", "test", "lint", "build"].filter((k) => values[k]).map((k) => [k, values[k]]),
  );
  const report = scaffold({
    root,
    models: loadModels(),
    commands,
    tracker: detectTracker(root).kind,
    dryRun: values["dry-run"],
  });
  return report.map((r) => `${r.action.padEnd(24)} ${r.path}`).join("\n");
}

const COMMANDS = {
  modes,
  tracker,
  external,
  scaffold: scaffoldCmd,
  session: () => sessionContext(loadModels()),
};

try {
  const [command, ...rest] = process.argv.slice(2);
  if (!Object.hasOwn(COMMANDS, command)) {
    throw new Error("usage: ultraflow <modes|tracker|external|scaffold|session> ...");
  }
  const result = COMMANDS[command](rest);
  const text = typeof result === "string" ? result : `${JSON.stringify(result, null, 2)}\n`;
  process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
