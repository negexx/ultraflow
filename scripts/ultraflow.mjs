#!/usr/bin/env node
// ultraflow command line. Skills, commands and agents call it; its absolute path is in the session context.
//   ultraflow modes --text "..." [--path P]... [--override fast|standard|critical]
//   ultraflow tracker setup | kind | list | create --title T [--label L]... | comment N | close N [--comment C] | relabel N --add L --remove L
//   ultraflow scaffold [dir] [--typecheck C] [--test C] [--lint C] [--build C] [--dry-run]
//   ultraflow session                    the SessionStart context

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadModels } from "../lib/config.mjs";
import { discover } from "../lib/project.mjs";
import { hasGitHubRemote, detectTracker, ensureAndCreate } from "../lib/tracker.mjs";
import { change, changes, runCheck, verify } from "../lib/changes.mjs";
import { github } from "../lib/github.mjs";
import { dashboard } from "../lib/dashboard.mjs";
import { scaffold } from "../lib/scaffold.mjs";
import { sessionContext } from "../lib/session.mjs";

const readStdin = () => readFileSync(0, "utf8");

function modes(args, full=false) {
  const { values } = parseArgs({
    args,
    strict: true,
    options: {
      text: { type: "string", default: "" },
      path: { type: "string", multiple: true, default: [] },
      override: { type: "string" },
    },
  });
  const result=discover(process.cwd(),{text:values.text,paths:values.path,override:values.override},full?changes(process.cwd()):[]);
  if (full) return result;
  const {mode,advisory,reasons,use,flow}=result;
  return {mode,advisory,reasons,use,flow};
}

function tracker(args) {
  const [action, ...rest] = args;
  const { values, positionals } = parseArgs({
    args: rest,
    strict: true,
    allowPositionals: true,
    options: {
      title: { type: "string" },
      backend: { type: "string" },
      label: { type: "string", multiple: true, default: [] },
      add: { type: "string", multiple: true, default: [] },
      remove: { type: "string", multiple: true, default: [] },
      comment: { type: "string" },
    },
  });
  const numbered = ["comment","close","relabel"].includes(action);
  if (numbered && !["github","local"].includes(values.backend)) {
    if (values.backend !== undefined) throw Error("Use --backend github or --backend local");
    // If both stores are plausible, a number alone cannot select the intended issue.
    if (hasGitHubRemote(process.cwd())) {
      if (existsSync("docs/backlog.md")) throw Error("Two trackers possible. Specify --backend github or --backend local");
      values.backend = "github";
    }
  }
  const t = detectTracker(process.cwd(), undefined, values.backend);
  const number = Number(positionals[0]);
  if (numbered && (!Number.isSafeInteger(number) || number < 1)) throw Error("Positive issue number required");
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

// Replies that are read for their content. Every other change action only needs to say where things stand.
const FULL_REPLY = new Set(["status","batch","brief","impact","recover","worker"]);
const BLOCKERS = ["nextBatch","unmapped","waitingFor","waitingTasks","openDecisions"];

function changeCmd(args) {
  const meta = {};
  const result = change(args, process.cwd(), readStdin, meta);
  if (FULL_REPLY.has(meta.action) || meta.refill) return result;
  const {id,mode,stage,done,total} = result;
  const blockers = BLOCKERS.filter(k => Object.keys(result[k]).length).map(k => [k, result[k]]);
  return {id,mode,stage,done,total,...Object.fromEntries(blockers)};
}

const COMMANDS = {
  modes,
  project: args=>modes(args,true),
  tracker,
  change: changeCmd,
  check: runCheck,
  verify,
  "--help": () => readFileSync(new URL("../docs/cli.md", import.meta.url), "utf8"),
  github,
  dashboard,
  scaffold: scaffoldCmd,
  session: () => sessionContext(loadModels()),
};

try {
  const [command = "--help", ...rest] = process.argv.slice(2);
  if (!Object.hasOwn(COMMANDS, command)) {
    throw new Error("usage: ultraflow <project|modes|tracker|change|check|verify|dashboard|github|scaffold|session> ...");
  }
  const result = COMMANDS[command](rest);
  const text = typeof result === "string" ? result : `${JSON.stringify(result, null, 2)}\n`;
  process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
