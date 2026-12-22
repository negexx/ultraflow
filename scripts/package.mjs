#!/usr/bin/env node
// Build from one commit. Never package the user's checkout, local dashboard or credentials.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { atomic, inside, protectLocal } from "../lib/store.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const git = (...args) => execFileSync("git", args, {cwd:root,windowsHide:true});
const head = git("rev-parse","HEAD").toString().trim();
const manifest = path => JSON.parse(git("show",head + ":" + path).toString());
const {version} = manifest(".claude-plugin/plugin.json");
if (!/^\d+\.\d+\.\d+$/.test(version) || version !== manifest("package.json").version) {
  throw Error("Commit matching plugin and package versions before packaging");
}

const paths = [
  ".claude-plugin/icon.png", ".claude-plugin/marketplace.json", ".claude-plugin/plugin.json",
  "agents/*.md", "commands/*.md", "skills/*/SKILL.md", "hooks/*.mjs", "hooks/hooks.json",
  "scripts/ultraflow.mjs", "lib/*.mjs", "config/models.json", "docs/cli.md",
  "dashboard/index.html", "dashboard/app.js", "dashboard/graph.js", "dashboard/live.js", "dashboard/style.css",
  "dashboard/font.css", "dashboard/OFL.txt", "README.md", "LICENSE", "NOTICE"
];
// Use the tree and a fixed timestamp so equivalent commits yield the same archive.
const tree = git("rev-parse",head + "^{tree}").toString().trim();
const zip = git("archive","--format=zip","--mtime=2000-01-01T00:00:00Z",tree,"--",...paths);
const digest = createHash("sha256").update(zip).digest("hex");
const name = "ultraflow-" + version + ".zip";
protectLocal(root);
const file = inside(root, ".ultraflow/local/" + name);
atomic(file,zip);
atomic(inside(root,".ultraflow/local/" + name + ".sha256"), digest + "  " + name + "\n");
console.log(JSON.stringify({head,file,bytes:zip.length,sha256:digest},null,2));
