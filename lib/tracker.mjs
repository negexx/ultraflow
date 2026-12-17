// Issue tracker behind the tracker skill and `ultraflow tracker`.
// GitHub Issues through gh when the folder is a GitHub repo; docs/backlog.md otherwise.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { atomic, inside, locked, read } from "./store.mjs";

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
    const r = spawnSync("gh", args, { cwd, input, encoding: "utf8", timeout: 30000, windowsHide: true, env: { ...process.env, GH_PROMPT_DISABLED: "1" } });
    if (r.error?.code === "ENOENT") throw Error("GitHub CLI (gh) missing from PATH. Install gh and sign in with gh auth login.");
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
  const file = inside(root, "docs/backlog.md");
  const lines = () => (existsSync(file) ? read(file) : "# Backlog\n").split(/\r?\n/);
  function update(edit) {
    return locked(file, () => {
      const ls = lines();
      const number = edit(ls);
      const text = ls.join("\n").trimEnd() + "\n";
      if (Buffer.byteLength(text) > 2 ** 20) throw Error("Backlog exceeds 1 MiB. Archive closed items first");
      atomic(file, text);
      return "docs/backlog.md#" + number;
    });
  }
  const indexOf = (ls, number) => {
    const i = ls.findIndex((line) => Number(line.match(ITEM)?.[2]) === number);
    if (i < 0) throw new Error(`no backlog item #${number} in docs/backlog.md`);
    return i;
  };

  return {
    kind: "local",
    create({ title, body = "", labels = [] }) {
      return update(ls => {
        const number = ls.reduce((max,line) => Math.max(max,Number(line.match(ITEM)?.[2] ?? 0)),0) + 1;
        if (!Number.isSafeInteger(number)) throw Error("Invalid backlog number");
        const tags = labels.length ? " [" + oneLine(labels.join(", ")) + "]" : "";
        while (ls.length && !ls.at(-1).trim()) ls.pop();
        ls.push("- [ ] #" + number + " " + oneLine(title) + tags);
        if (body.trim()) ls.push("  - " + oneLine(body));
        return number;
      });
    },
    list() {
      return lines()
        .map((line) => line.match(ITEM))
        .filter((m) => m && m[1] === " ")
        .map((m) => ({ number: Number(m[2]), title: m[3] }));
    },
    comment(number, body) {
      return update(ls => {
        let at = indexOf(ls, number) + 1;
        while (at < ls.length && ls[at].startsWith("  ")) at++;
        ls.splice(at, 0, "  - " + oneLine(body));
        return number;
      });
    },
    close(number, comment = "") {
      return update(ls => {
        const i = indexOf(ls, number);
        ls[i] = ls[i].replace("- [ ] ", "- [x] ");
        if (comment.trim()) ls.splice(i+1, 0, "  - " + oneLine(comment));
        return number;
      });
    },
  };
}

export function hasGitHubRemote(root) {
  const result = spawnSync("git", ["remote","-v"], {cwd:root,encoding:"utf8",windowsHide:true});
  return Boolean(process.env.GH_REPO) || /(?:^|[@/])github\.com[:/]/im.test(result.stdout ?? "");
}

// GitHub when gh can see a repository, otherwise the local backlog.
export function detectTracker(root, run = ghRunner(root), backend = "auto") {
  if (backend === "local") return localTracker(root);
  if (!["github","auto"].includes(backend)) throw Error("Use --backend github or local");
  try {
    run(["repo", "view", "--json", "nameWithOwner"]);
    return githubTracker(run);
  } catch (error) {
    if (backend === "github") throw error;
    return localTracker(root);
  }
}
