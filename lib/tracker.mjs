// Issue tracker behind the tracker skill and `ultraflow tracker`.
// GitHub Issues through gh when the folder is a GitHub repo; docs/backlog.md otherwise.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const LABELS = {
  "ultraflow:ready": "0E8A16",
  "ultraflow:in-progress": "FBCA04",
  "ultraflow:in-review": "1D76DB",
  "ultraflow:blocked": "B60205",
  "mode:fast": "C5DEF5",
  "mode:standard": "BFD4F2",
  "mode:critical": "D93F0B",
};

const ITEM = /^- \[( |x)\] #(\d+) (.*)$/;
const oneLine = (text) => text.trim().replace(/\s*\n\s*/g, " ");

// Runs gh with an argument array (no shell). Returns stdout, throws on failure.
export function ghRunner(cwd = process.cwd()) {
  return (args, input = "") => {
    const r = spawnSync("gh", args, { cwd, input, encoding: "utf8" });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${r.stderr.trim()}`);
    return r.stdout;
  };
}

export function githubTracker(run) {
  return {
    kind: "github",
    ensureLabels() {
      for (const [name, color] of Object.entries(LABELS)) {
        run(["label", "create", name, "--color", color, "--force"]);
      }
    },
    create({ title, body = "", labels = [] }) {
      const args = ["issue", "create", "--title", title, "--body-file", "-"];
      for (const label of labels) args.push("--label", label);
      return run(args, body).trim();
    },
    list({ label = "ultraflow:ready", limit = 30 } = {}) {
      const out = run([
        "issue", "list", "--state", "open", "--label", label,
        "--limit", String(limit), "--json", "number,title,labels,url",
      ]);
      return JSON.parse(out);
    },
    comment(number, body) {
      return run(["issue", "comment", String(number), "--body-file", "-"], body).trim();
    },
    close(number, comment = "") {
      const args = ["issue", "close", String(number)];
      if (comment) args.push("--comment", comment);
      return run(args).trim();
    },
    relabel(number, { add = [], remove = [] } = {}) {
      const args = ["issue", "edit", String(number)];
      for (const label of add) args.push("--add-label", label);
      for (const label of remove) args.push("--remove-label", label);
      return run(args).trim();
    },
  };
}

// Creates the labels first, so a labelled issue never fails on a label the repo does not have yet.
export function ensureAndCreate(tracker, input) {
  if (tracker.ensureLabels && input.labels?.length) tracker.ensureLabels();
  return tracker.create(input);
}

// Markdown backlog: one "- [ ] #n title" line per item, an optional indented note under it.
export function localTracker(root) {
  const file = join(root, "docs", "backlog.md");
  const read = () => (existsSync(file) ? readFileSync(file, "utf8") : "# Backlog\n");
  const write = (text) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const lines = () => read().split("\n");
  const indexOf = (ls, number) => {
    const i = ls.findIndex((line) => Number(line.match(ITEM)?.[2]) === number);
    if (i < 0) throw new Error(`no backlog item #${number} in docs/backlog.md`);
    return i;
  };

  return {
    kind: "local",
    create({ title, body = "", labels = [] }) {
      const ls = lines();
      const numbers = ls.map((line) => Number(line.match(ITEM)?.[2] ?? 0));
      const number = Math.max(0, ...numbers) + 1;
      const tags = labels.length ? ` [${labels.join(", ")}]` : "";
      const note = body.trim() ? `\n  - ${oneLine(body)}` : "";
      write(`${ls.join("\n").trimEnd()}\n- [ ] #${number} ${title}${tags}${note}\n`);
      return `docs/backlog.md#${number}`;
    },
    list() {
      return lines()
        .map((line) => line.match(ITEM))
        .filter((m) => m && m[1] === " ")
        .map((m) => ({ number: Number(m[2]), title: m[3] }));
    },
    comment(number, body) {
      const ls = lines();
      let at = indexOf(ls, number) + 1;
      while (at < ls.length && ls[at].startsWith("  ")) at++;
      ls.splice(at, 0, `  - ${oneLine(body)}`);
      write(ls.join("\n"));
    },
    close(number) {
      const ls = lines();
      const i = indexOf(ls, number);
      ls[i] = ls[i].replace("- [ ] ", "- [x] ");
      write(ls.join("\n"));
    },
  };
}

// GitHub when gh can see a repository, otherwise the local backlog.
export function detectTracker(root, run = ghRunner(root)) {
  try {
    run(["repo", "view", "--json", "nameWithOwner"]);
    return githubTracker(run);
  } catch {
    return localTracker(root);
  }
}
