# Valuation of four Claude Code workflows

Date: 2026-12-08. Read-only review. No workflow was run against a model. Abbreviations: SP = superpowers 7.0.2, MP = mattpocock/skills, UF = ultraflow, EGM = google/elephant-goldfish-model. Paths are relative to each workflow's root. For EGM, `skills/<name>.md` is the flattened local copy.

## 1. Method

**SP**, installed copy. Read in full: `using-superpowers/SKILL.md` (65 lines), `brainstorming/SKILL.md` (316), `writing-plans/SKILL.md` (204), `subagent-driven-development/SKILL.md` (339) and its 7 `references/*.md` (200), `verification-before-completion/SKILL.md` (120), `finishing-a-development-branch/SKILL.md` (225), `docs/testing.md` (37), `tests/skill-size/test-skill-size.sh` (31). Read in part: the first 140 of 543 lines of `docs/superpowers/specs/2026-07-06-sdd-plan-scoped-workspace-eval-results.md`, the first 80 of 165 lines of `tests/claude-code/README.md`. Searched by grep only: TDD (330), systematic-debugging (283), receiving-code-review (205), requesting-code-review (95) with `code-reviewer.md` (198), `task-reviewer-prompt.md` (209), `implementer-prompt.md` (154), executing-plans (323), using-git-worktrees (167), dispatching-parallel-agents (167), and all specs. Not read: writing-skills, diagnosing-superpowers, the brainstorm server, the per-harness test bodies. The `evals/` lab that `docs/testing.md:25-27` describes is not in the installed copy.

**MP**, `main` at `9169c92`. Fetched with `gh api -H "Accept: application/vnd.github.raw" repos/mattpocock/skills/contents/<path>` into the scratchpad: 83 files (skills, README, CLAUDE.md, SCOPE.md, `.out-of-scope/`, scripts, workflows). Read in full: README (first 200 of ~300 lines), `CLAUDE.md` (33), `SCOPE.md` (35), `engineering/README.md` (34), ask-matt (97), grilling (30), grill-with-docs (7), grill-me (7), to-spec (75), to-tickets (105), implement (17), implement-spec (42), tdd (38), code-review (89), diagnosing-bugs (138), setup-matt-pocock-skills (122), issue-tracker-local (30), handoff (18), pr (60 of 170), `question-limits.md`, `check.yml`, `check-frontmatter.mjs`. Searched by grep only: wayfinder, triage. Not read: domain-modeling, codebase-design, prototype, research, retro, wizard, teach, to-questionnaire, the `docs/` pages, CHANGELOG.md (66,893 bytes).

**UF**: all 11 skills (506 lines; corrected from 527 after a recount), 6 agents (115), 6 commands (42), hooks (57), `config/models.json` (44), `lib/modes.mjs` (92), `lib/guard.mjs` (76), `lib/session.mjs` (26), README (147), `docs/design.md` (78), NOTICE (19), `test/plugin.test.mjs` (83), plus the test names in all 8 test files. Ran `npm test`: 75 pass. Ran the classifier on six sample requests (section 3, C). Read last, as claims to check: `docs/skills-comparison.md` (115) and `docs/egm-comparison.md` (150).

**EGM**, scratchpad copy. Read in full: README (176), AGENTS.md (58), `plugin.json` (37), egm-lite (437), egm-review (104), egm-review-loop (202), the 3 test files (142), 60 of 223 lines of `egm-review.scenarios.yaml`. Searched by grep only: egm-resolve, egm-bootstrap, egm-draft, egm-brainstorm. Fetched from upstream with `gh api`: the tree, `TESTING.md` (~230 lines) and `docs/verification/egm-in-chat-evaluation.md` (~70). Not read: the 10 agent personas, the standards, `docs/claude.md`, the upstream scenario files.

## 2. Rubric and weights

The anchors (1 to 5) and criteria A to J are as briefed. Four criteria need a fixed reading of the anchors, and I fixed these before scoring:

- **G, overhead** (high means proportionate). 1: a small change runs the full process. 3: a light path exists, but it is unchecked or heavy in bytes. 5: a light path that is checkable and tested, with measured cost.
- **H, portability.** 2: needs several extra non-default tools or accounts. 3: works after a plain install on one harness. 4: several harnesses, with tests. 5: as 4, plus dated verification records.
- **I, maintenance.** 3: licence, documentation and some tests. 4: as 3, plus tests that check the rules and records of design decisions. 5: as 4, plus a release history that was checked.
- **J, effectiveness.** 1: none. 2: claims or anecdote. 3: one case study, or measured rule-following, or a measured result for a related variant. 4: measured quality or time against a baseline for the workflow itself, with small n. 5: replicated, held out, and checked independently.

**Main scheme:** equal weights (each criterion 1/10). **Alternative:** J counts double (11 units in all). Someone might choose it because A to I score text, which is cheap to write well. Only J says whether the text changes outcomes, and both comparison documents admit that UF is unmeasured.

## 3. Score table

| | SP | MP | UF | EGM |
|---|---|---|---|---|
| **A** Lifecycle | **4**: spec, plan, build, debug, review, verify, ship (`brainstorming:269-283`, `finishing:53-82`). No issue tracking | **3**: idea to PR, plus tracking (`ask-matt:15-34`, `to-tickets:58-65`). No verification gate. `pr` covers only the PR body | **4**: all 8 stages, one skill each (`README:57-61`). `test/modes.test.mjs` checks the flow for each mode | **2**: design and review only (`README:20`). The full flow ends at "ask your coding agent to implement it" (`README:122`). Build only in lite. No debug, ship or tracking |
| **B** Precision | **5**: named statuses, a 5-round cap, ledger line formats (`fix-loop.md:20-22`, `implementer-prompt:142`). Size test (`test-skill-size.sh:16`). No contradictions found in the files read | **3**: grilling frontier and "yes accepts" (`grilling:8,24`), debug checklists (`diagnosing-bugs:59-64`). `implement` is 5 sentences. 1 contradiction: `tdd:38` "Refactoring is not part of the loop" against "red-green-refactor" (`engineering/README.md:29`) | **3**: numbers and statuses (`execute:20-28`, `brainstorm:19`). 5 contradictions (section 7) | **4**: banned transitions and halts (`egm-lite:54-71`), convergence rules (`review-loop:162-180`). 2 contradictions: `egm-review:102-103` (max 1 re-audit) against `review-loop:176-178` (cap 5), and `egm-bootstrap:98` against `execution_instructions:83` |
| **C** Control | **4**: a hard gate before building, an opt-out, a quick-task exit (`brainstorming:22-23,88-95`). Four stop conditions (`SDD:27-31`). Discard needs a typed word (`finishing:219`) | **3**: most skills are user-invoked (`engineering/README.md:7`). Facts are the agent's, decisions the user's (`grilling:28`). No limit on grilling, by design (`question-limits.md:3`) | **3**: modes set the gates (`modes.mjs:67-88`), the mode is shown with an override (`start.md:9`), installs and issues need a yes (`skill-research:12`, `tracker:27`). Measured mis-routing: "fix typo in the session docs" → critical, "rename the tokenizer helper" → critical | **4**: every phase halts for the user (`egm-lite:133-136,183-188`). One question per gate (`egm-review:26`). Scenario tests assert the gates |
| **D** Evidence | **5**: gate function (`verification:24-36`), claim table (`:40-48`). Rules tested with `claude -p` and evals; measured changes in behaviour (worktree 2/6 → 50/50, `2026-04-06-worktree-rototill-design.md:100`) | **3**: the debug loop must show its output (`diagnosing-bugs:59`), full suite at the end (`implement:13`), before/after in the PR (`pr:158-164`). CI checks only frontmatter | **3**: claim table (`verify:10-17`); the orchestrator re-runs the check itself (`execute:22`). The 75 tests cover code (classifier, guard, tracker), not whether the model follows the skills | **4**: a reviewer that fails is never counted as clean (`review-loop:143-147`); "missing native evidence is not a pass" (`TESTING.md:133`); scenario assertions on model output. Lite's exec gives only a "test summary" (`egm-lite:277-280`) |
| **E** Review | **5**: fresh context; one reviewer, two verdicts (`SDD:255-259`); fix loop, breaker, scoped re-review (`fix-loop.md:23-77`); lost children are chased (`SDD:187-196`). Blind-judged against a baseline (`2026-06-09-sdd-task-scoped-review-dispatch-design.md:58-59`) | **3**: two axes in parallel fresh subagents, never merged (`code-review:11,78-80`). No rule for a disputed finding or for a reviewer that fails. "Commit any fixes on top" (`implement:17`) | **3**: fresh context, spec and standards apart (`review:10-16`), contest rules (`review:38-45`), retry once then "not run" (`execute:26`). Untested. The reviewer is Haiku and keeps Bash (`models.json:13-17`, `README:143`). The reviewer agent returns one merged list (`agents/reviewer.md:20`) | **5**: goldfish isolation is the core design (`README:137`); CONTEST/ESCALATE/PROPOSE FIX/DECLINE (`egm-resolve:61-82`); retry once then "not run" (`review-loop:143-147`); two clean rounds to converge. A live isolation probe (`TESTING.md:97-102`) |
| **F** Failure | **5**: handling of BLOCKED reports (`handling-reports.md:9-15`), ledger resume (`resuming.md:6-12`), rejected push (`finishing:225`), refused worktree removal (`:177-198`), sandbox fallback (`using-git-worktrees:100`). Resume measured: 25/25 reps (eval results) | **3**: "cannot build a loop" → stop and ask (`diagnosing-bugs:53-55`), a bad ref fails early (`code-review:23`). A failed implementer, a merge conflict and a rejected push are not covered (`implement-spec:29-36`) | **4**: four statuses, fail twice → ask (`execute:21-28`), three failed fixes → stop (`debug:44`), ledger after compaction (`execute:15`), rejected push (`ship:20`). The external-model fallback is tested (`external.test.mjs:68`) | **4**: escalate on a repeated error or a stall (`egm-lite:272-276`); stop on incomplete coverage (`:300-312`); pause and resume (`egm-review:100-104`). No VCS failures, because there is no shipping |
| **G** Overhead | **4**: quick-task exit; inline execution with one final reviewer (`writing-plans:191-192`); batching (`batching.md:5-11`); cost measured (−21 to −32% time). Loads 33 KB for a small task, 136 KB for a large one | **3**: small: `implement` + `tdd` + 2 review subagents, 15 KB. Large: 2N+3 dispatches (`implement-spec:25-38`), 53 KB. Grilling has no limit. Nothing measured | **4**: fast mode is 6.6 KB and 1 dispatch; standard 2N+1; critical 2N+3 and 31 KB. Lowest bytes of the four. Mis-routing (C) sends small edits to critical | **2**: lite loads 24.5 KB and needs 4 to 6 user commands for a one-file fix (critique → checklist → exec → review → resolve). A full review runs about 9 to 16 reviewers (`TESTING.md` harness table) plus 45 KB of personas |
| **H** Portability | **4**: 7 harness reference files (`using-superpowers:52-61`), tests per harness (`tests/opencode`, `codex`, `kimi`, `pi`, `hermes`, `antigravity`) | **3**: installs for 5 harnesses (`README:25-97`), none tested. Needs `/setup-matt-pocock-skills` and a tracker first (`to-spec:9`) | **2**: Claude Code only. Needs `gh`, `opencode` with named DeepSeek models, and `codex` with GPT-6.2 Sol (`README:15-18`). Critical mode cannot ship without codex (`ship:47`, `agents/branch-reviewer.md:20`) | **5**: 5 install paths (`README:37-63`); dated per-harness records with pass and partial results (`TESTING.md` harness table) |
| **I** Maintenance | **4**: MIT, design specs per change, version scripts, tests in many directories. Release history not checked | **3**: MIT, changesets, ADRs, `.out-of-scope/` records, consistency rules (`CLAUDE.md:9-27`), credits (`pr/CREDITS.md`). Tests check frontmatter only | **3**: MIT, NOTICE with attribution (`NOTICE:3-17`), design record, 75 tests pass. Uncommitted, no CI, placeholder author (`plugin.json:5-6`, `design.md:77`), 5 contradictions | **4**: Apache-2.0, a design doc per feature, CI on Ubuntu and Windows (`TESTING.md:56-57`), live probes, contribution rules (`AGENTS.md`) |
| **J** Effectiveness | **4**: blind-judged 9/10 against 7/10, and −32% time and −37% tokens against a baseline (`2026-06-09-sdd-task-scoped-review-dispatch-design.md:58-71`). Two projects, one internal judge | **2**: claims only ("my most popular skills", `README:128`). No measurement | **1**: none. The verification table covers plumbing. The quality of the skills "has not been tested" (`skills-comparison.md:112`) | **3**: a held-out evaluation against no skill (96% against 58% right decisions on Haiku, `egm-in-chat-evaluation.md:31-40`), but of the ChatGPT variant, and "not rerun". One case study (`README:26-31`) |

## 4. Totals

| | SP | EGM | UF | MP |
|---|---|---|---|---|
| Equal weights: total / 50 | **44** | **37** | **30** | **29** |
| Average | 4.4 | 3.7 | 3.0 | 2.9 |
| J double: total / 55 | 48 | 40 | 31 | 31 |

Under equal weights the ranking is SP, EGM, UF, MP. With J doubled the top two are unchanged, and UF and MP tie for third at 31. UF's 1-point lead over MP rests entirely on the text, and measurement erases it.

## 5. Per workflow

| | Strongest | Weakest | Best fit | Over-processes |
|---|---|---|---|---|
| SP | Failure and review machinery: ledger, fix-loop cap, breaker, and measured cost tuning | Size: 136 KB of instructions for a large run. The "1% chance… MUST" rule (`using-superpowers:11`) pulls skills into small work | Multi-task features over several sessions | Small edits that skip the quick-task exit |
| MP | Short, precise primitives (grilling frontier, debug loop, two-axis review) and tracker-native tickets | The thin middle: `implement` is 5 sentences; no verification gate; no handling of failures or disputed findings | One-session features driven by a hands-on user | Open-ended grilling on well-specified work |
| UF | Proportional modes plus a full lifecycle in 33 KB, and a tested command guard | Untested skill text, 5 contradictions, a keyword classifier that mis-routes, dependence on outside CLIs | Standard features in Claude Code with `gh`, `codex` and `opencode` set up | Docs or typo fixes that contain "session", "token" or "login" |
| EGM | Design review with isolation that is verified, convergence rules, and a finding taxonomy | No build, debug, ship or tracking in the main flow; heavy for small work | Design documents for features with real architectural risk | One-file fixes run through egm-lite's 5 phases |

## 6. Ultraflow head to head

**Against SP.** UF is better on proportion (fast mode is 6.6 KB against SP's 33 KB for a small task), on tracking (`tracker` skill, tested backend), on the mode override, and on handling a reviewer that returns nothing (`execute:26`, which SP only partly covers at `SDD:257`). UF is worse on everything that needs evidence. SP tests its rules against models (D 5 against 3) and measures cost and quality (J 4 against 1). SP's fix loop has a 5-round cap and a breaker, where UF has "fails twice → ask". SP runs on 7 harnesses; UF runs on one. SP has fewer contradictions (0 found against 5). Most of UF's execution rules are condensed from SP (`NOTICE:6`).

**Against MP.** UF is better on lifecycle completeness (verify, ship, a ledger), on failure handling (F 4 against 3), on review disputes (`review:38-45` against nothing), and on gates matched to risk. UF is worse on portability (MP needs no outside model CLIs), on maintenance discipline (MP has CI, changesets and consistency rules in `CLAUDE.md`; UF is uncommitted), and on internal consistency (1 contradiction against 5). The two are equal on effectiveness evidence: neither has any.

**Against EGM.** UF is better on lifecycle (A 4 against 2) and overhead (G 4 against 2). It also covers TDD, debugging and shipping, which EGM does not. UF is worse on review design: EGM probes reviewer isolation live, has four finding classes, and has convergence and churn rules, where UF's reviewer is Haiku with Bash and returns one merged list. UF is also worse on testing skill behaviour (EGM has scenario assertions; UF has none), on portability, and on evidence (J 3 against 1).

## 7. Adversarial check

**SP: score too high?** Most of the evidence lives in SP's own specs and was judged by its maintainers. The `evals/` lab is not in the install. The two baseline projects are toy repositories. The "0 contradictions" finding comes from partial reading. A fair J might be 3.

**MP: score too low?** MP deliberately composes small primitives and leaves the process to the user (`README:17-19`). A rubric that rewards explicit failure handling penalises that choice. Its domain and architecture skills, which I did not read, could raise A and B.

**EGM: score too high?** Its effectiveness data is for a different artifact (EGM in Chat), and A = 2 already concedes its scope. Its review strength (E 5) comes partly from cost: about 15 reviewers for one document. **Too low?** Judged within its stated scope (design review), A and G understate it, and its evaluation is the most rigorous of the four. J could be 4.

**UF: three arguments that its scores are too high.**
1. Nothing in UF tests the skill text against a model. A 3 on B, D and E credits rules that may never fire. The rubric's anchor 3 requires only checkability, not tests, and that is generous.
2. The classifier test suite passes, yet it misses the obvious edge cases I probed in one run (`"fix typo in the session docs"` → critical). That suggests the tests are tuned to the examples. On that basis C and G at 3 and 4 are lenient.
3. The rules are largely condensed from SP and MP (`NOTICE:6-9`). Credit for their quality partly belongs upstream, and the condensing introduced 5 contradictions: (a) standard mode with or without brainstorm (`README:60`, `modes.mjs:8-16` against `start.md:12`, `brainstorm:3`); (b) fast mode commits, against asking first (`README:59` against `start.md:11`, `ship:8`); (c) `tdd` described for standard and critical only (`tdd:3`), yet used in fast mode (`tdd:39`, `agents/implementer.md:12`); (d) the reviewer's verdict ignores majors (`agents/reviewer.md:20` against `review:45`); (e) two separate parts against one merged list (`review:16` against `agents/reviewer.md:20`). The claim in `egm-comparison.md:111` that the largest skill is 3.6 KB is also stale: `plan` is 4.3 KB.

**UF: three arguments that its scores are too low.**
1. It is the only workflow with a full lifecycle, issue tracking and gates matched to risk in 33 KB. G and A could fairly be 5 and 4.
2. Its failure rules (ledger, statuses, reviewer "not run", rejected push) match SP's in substance at a tenth of the size. F and E are held down only because nothing tests them, and the same is true of MP, which scores the same.
3. Its tested code (guard, external read-only routing verified live, `README:134-138`) provides enforcement that the other three, being text only, lack. H = 2 penalises outside dependencies that are optional for fast and standard modes.

## 8. Confidence

No workflow was run. Every score is therefore at most **medium**.

| Criterion | SP | MP | UF | EGM | Why some are low |
|---|---|---|---|---|---|
| A | M | L | M | M | MP: the domain and architecture skills were not read |
| B | L | M | M | M | SP: 0 contradictions from partial reading; long files read by grep |
| C | M | M | M | M | UF: the classifier was probed by running its code |
| D | M | M | M | M | |
| E | M | M | M | M | |
| F | M | L | M | M | MP: wayfinder and triage read by grep only |
| G | M | M | M | L | Bytes are measured, dispatch counts come from the text; EGM reviewer counts come from records |
| H | M | M | M | M | |
| I | L | M | M | L | Release histories and CI runs not checked |
| J | L | M | M | L | SP and EGM evidence is self-reported and was not reproduced |

## 9. Verdict

1. **superpowers (44).** The deepest process, with model-tested rules and measured cost and quality. **Change:** ship `evals/` with the plugin and publish the raw judged runs, so that J can be checked independently.
2. **EGM (37).** The best review design and the best verification records, but it covers design, not delivery. **Change:** add a build-and-ship path, or route explicitly to one, and cut egm-lite's halts for changes that do not meet its own spec-gating criteria.
3. **ultraflow (30).** Wide and cheap, but unmeasured and internally inconsistent. **Change:** add scenario tests that check model output for the key skills (verify, review, execute) against a no-plugin baseline. Fix the 5 contradictions and the classifier's prefix matching (`\btoken`, `\bsession`, `\blogin` escalate docs and renames).
4. **mattpocock/skills (29).** Sharp primitives with a thin middle. **Change:** give `implement` and `implement-spec` rules for a blocked subagent, a merge conflict and a disputed review finding, and add a verification gate.

With J doubled, ultraflow and mattpocock tie at 31.

**Unverified:** every behavioural claim (no workflow was run); SP's eval numbers and EGM's evaluation (self-reported, different artifact for EGM); the MP and EGM files listed as unread in section 1; release and CI histories; whether UF's `${CLAUDE_PLUGIN_ROOT}` and `effort: xhigh` work in a live agent (`design.md:72-74`).
