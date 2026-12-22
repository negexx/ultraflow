import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), "utf8").replaceAll("\r\n","\n");
const json = (file) => JSON.parse(read(file));

function frontmatter(file) {
  const match = read(file).match(/^---\n([\s\S]*?)\n---/);
  assert.ok(match, `${file} has no frontmatter`);
  for (const line of match[1].split("\n")) {
    const value = line.slice(line.indexOf(":") + 1).trim();
    if (value.includes(": ")) assert.doesNotThrow(() => JSON.parse(value), file + " needs quoted YAML");
  }
  return Object.fromEntries(
    match[1].split("\n").map((line) => {
      const i = line.indexOf(":");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  );
}

const dirs = (dir) => readdirSync(join(ROOT, dir)).filter((name) => statSync(join(ROOT, dir, name)).isDirectory());

test("plugin manifest names ultraflow and the marketplace points at it", () => {
  const plugin = json(".claude-plugin/plugin.json");
  assert.equal(plugin.name, "ultraflow");
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  const market = json(".claude-plugin/marketplace.json");
  const entry = market.plugins.find((p) => p.name === "ultraflow");
  assert.ok(entry, "marketplace lists ultraflow");
  assert.ok(existsSync(join(ROOT, entry.source, ".claude-plugin", "plugin.json")));
});

test("every hook command points at a script that exists", () => {
  const hooks = json("hooks/hooks.json").hooks;
  for (const groups of Object.values(hooks)) {
    for (const group of groups) {
      for (const hook of group.hooks) {
        const script = hook.command.match(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)"/)?.[1];
        assert.ok(script, `hook command has no plugin path: ${hook.command}`);
        assert.ok(existsSync(join(ROOT, script)), `${script} is missing`);
      }
    }
  }
});

test("the PreToolUse guard covers Bash and PowerShell", () => {
  const pre = json("hooks/hooks.json").hooks.PreToolUse;
  assert.equal(pre[0].matcher, "Bash|PowerShell");
});

test("every skill has a SKILL.md whose name matches its folder", () => {
  const skills = dirs("skills");
  for (const s of ["plan","execute","review","tdd","milestones","change","ship","verify"]) assert.ok(skills.includes(s));
  for (const name of skills) {
    const fm = frontmatter(`skills/${name}/SKILL.md`);
    assert.equal(fm.name, name);
    assert.ok(fm.description && fm.description.length > 20, `${name} needs a description`);
  }
});

test("every command has a description", () => {
  const commands = readdirSync(join(ROOT, "commands")).filter((f) => f.endsWith(".md"));
  for (const c of ["start","resume","dashboard","github","scaffold","issue"]) assert.ok(commands.includes(c+".md"));
  for (const file of commands) {
    assert.ok(!dirs('skills').includes(file.slice(0,-3)), 'duplicate slash command');
    assert.ok(frontmatter(`commands/${file}`).description, `${file} needs a description`);
  }
});

test("every agent is named after its file and has a model and tools", () => {
  const agents = readdirSync(join(ROOT, "agents")).filter((f) => f.endsWith(".md"));
  assert.equal(agents.length, 6);
  for (const file of agents) {
    const fm = frontmatter(`agents/${file}`);
    assert.equal(fm.name, file.replace(/\.md$/, ""));
    assert.ok(fm.model, `${file} needs a model`);
    assert.ok(fm.tools, `${file} needs tools`);
  }
});

test("the reviewer has no Edit tool", () => {
  assert.ok(!frontmatter("agents/reviewer.md").tools.split(/,\s*/).includes("Edit"));
});

test("the tdd skill applies in fast mode as well as standard and critical", () => {
  assert.match(frontmatter("skills/tdd/SKILL.md").description, /fast/);
});

test("the implementer is described for every mode, since fast mode dispatches it too", () => {
  assert.doesNotMatch(frontmatter("agents/implementer.md").description, /standard and critical modes/);
});

test("the implementer takes a one-line change in fast mode, not only a plan step", () => {
  assert.doesNotMatch(frontmatter("agents/implementer.md").description, /approved plan/);
  assert.match(read("agents/implementer.md"), /in fast mode/);
});

test("the implementer preloads the tdd skill it is told to follow", () => {
  // It has no Skill tool, so a skill it is not given at startup is one it never sees.
  assert.match(read("agents/implementer.md"), /^skills:\n  - ultraflow:tdd$/m);
  assert.ok(existsSync(join(ROOT, "skills/tdd/SKILL.md")));
});

test("the reviewer reports spec and standards apart, and its verdict counts majors", () => {
  const reviewer = read("agents/reviewer.md");
  assert.match(reviewer, /Spec findings/);
  assert.match(reviewer, /Standards findings/);
  assert.match(reviewer, /blockers and majors/);
});

test("the implementer commits its step outside fast mode, and never pushes", () => {
  const body = read("agents/implementer.md");
  assert.match(body, /commit its step/);
  assert.match(body, /fast mode[^\n]*do not commit/);
  assert.doesNotMatch(body, /\bpush\b/);
});

test("execute moves the issue to in-progress and ship moves it to in-review", () => {
  assert.match(read("skills/execute/SKILL.md"), /ultraflow:in-progress/);
  assert.match(read("skills/execute/SKILL.md"), /Issue: #/);
  assert.match(read("skills/ship/SKILL.md"), /ultraflow:in-review/);
  assert.match(read("skills/ship/SKILL.md"), /Closes #/);
});

test("the session context tells Claude to verify PR review comments before acting", async () => {
  const { sessionContext } = await import("../lib/session.mjs");
  assert.match(sessionContext(JSON.parse(read("config/models.json"))), /PR review comments/);
});

test("the tracker skill makes the issue required in standard and critical mode", () => {
  assert.match(read("skills/tracker/SKILL.md"), /required/);
});

test("brainstorm asks why first and plays its understanding back before the spec", () => {
  const skill = read("skills/brainstorm/SKILL.md");
  assert.ok(skill.indexOf("ask only why") > 0 && skill.indexOf("ask only why") < skill.indexOf("A round asks"));
  assert.ok(skill.indexOf("## 3. Play it back") > 0 && skill.indexOf("## 3. Play it back") < skill.indexOf("## 4. Write the spec"));
});

test("brainstorm marks assumptions, recommends an approach and sizes the spec", () => {
  const skill = read("skills/brainstorm/SKILL.md");
  assert.match(skill, /^Assumptions:/m);
  assert.match(skill, /Recommend one/);
  assert.doesNotMatch(skill, /no recommendation|unranked/);
  assert.match(skill, /A small change/);
});

test("the plan check asks what the spec left to guess", () => {
  assert.match(read("skills/plan/SKILL.md"), /\(6\)[^\n]*guess/);
});
