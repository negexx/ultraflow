import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, MODES } from "../lib/modes.mjs";

test("docs and config only changes are Fast", () => {
  assert.equal(classify({ paths: ["docs/a.md", "README.md"] }).mode, "fast");
});

test("a typo fix with no paths is Fast", () => {
  assert.equal(classify({ text: "fix typo in the README" }).mode, "fast");
});

test("a small bug with an obvious cause in one file is Fast", () => {
  assert.equal(classify({ text: "fix bug, obvious one-line fix", paths: ["src/parser.ts"] }).mode, "fast");
});

test("a multi-file feature is Standard", () => {
  assert.equal(classify({ text: "add dark mode", paths: ["src/ui/theme.ts", "src/ui/app.tsx"] }).mode, "standard");
});

test("auth, payment and security signals escalate to Critical", () => {
  assert.equal(classify({ text: "rework session handling" }).mode, "critical");
  assert.equal(classify({ paths: ["src/auth/login.ts"] }).mode, "critical");
  assert.equal(classify({ text: "add a payment retry" }).mode, "critical");
});

test("a word that merely contains a critical stem does not escalate", () => {
  assert.equal(classify({ text: "docs for the oauthless flow", paths: ["docs/x.md"] }).mode, "fast");
});

test("an explicit override wins, and an unknown override throws", () => {
  assert.equal(classify({ text: "fix typo", override: "critical" }).mode, "critical");
  assert.throws(() => classify({ override: "huge" }), /unknown mode/);
});

test("the result carries the flow for its mode", () => {
  const r = classify({ text: "add a helper", paths: ["src/a.ts", "src/b.ts"] });
  assert.deepEqual(r.flow, MODES.standard.flow);
});

test("reasons say why the mode was chosen", () => {
  assert.ok(classify({ paths: ["src/auth/login.ts"] }).reasons.some((reason) => /auth/.test(reason)));
});

test("a documentation request that names a session is not Critical", () => {
  assert.equal(classify({ text: "fix typo in the session docs" }).mode, "fast");
});

test("renaming a helper whose name contains a critical stem is Fast", () => {
  assert.equal(classify({ text: "rename the tokenizer helper", paths: ["src/tokenizer.ts"] }).mode, "fast");
});

test("a word that starts with a critical stem does not escalate", () => {
  assert.equal(classify({ text: "update the author name in the footer", paths: ["src/footer.tsx"] }).mode, "standard");
});

test("a token change that also mentions the docs is still Critical", () => {
  assert.equal(classify({ text: "fix the token refresh and update the docs" }).mode, "critical");
});

test("token and session words still escalate outside documentation, and in paths", () => {
  assert.equal(classify({ text: "rotate the API token" }).mode, "critical");
  assert.equal(classify({ text: "add login with password reset" }).mode, "critical");
  assert.equal(classify({ paths: ["src/token.ts"] }).mode, "critical");
  assert.equal(classify({ paths: ["src/sessionStore.ts"] }).mode, "critical");
});

test("standard mode starts with a short brainstorm, as the start command says", () => {
  assert.match(MODES.standard.flow[0], /brainstorm/);
});

test("fast mode offers a commit instead of making one", () => {
  assert.ok(MODES.fast.flow.some((step) => /offer a commit/.test(step)));
  assert.ok(!MODES.fast.flow.includes("commit"));
});

test("critical mode offers a PR and never opens one by itself", () => {
  const flow = MODES.critical.flow.join("\n");
  assert.match(flow, /offer a PR for human review \(ask first\)/);
  assert.doesNotMatch(flow, /open PR/);
});

test("standard and critical require a tracker issue, and fast mode does not", () => {
  assert.match(MODES.standard.flow.join("\n"), /tracker issue/);
  assert.match(MODES.critical.flow.join("\n"), /tracker issue/);
  assert.doesNotMatch(MODES.fast.flow.join("\n"), /tracker issue/);
});

test("classifies by risk across domains and deployment paths",()=>{
  assert.equal(classify({text:"Fix a typo in compiler docs"}).mode,"fast");
  assert.equal(classify({text:"Version a breaking change to our API"}).mode,"critical");
  assert.equal(classify({paths:[".github/workflows/release.yml"]}).mode,"critical");
  assert.equal(classify({text:"Implement multi-tenant routing"}).mode,"critical");
  assert.equal(classify({text:"Add report filters"}).mode,"standard");
});
