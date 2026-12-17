# Ultraflow

**A development workflow for Claude Code.** Ultraflow turns a request into a plan, assigns implementation and review, and checks the result before you open a pull request. The amount of planning depends on the risk of the change.

> **[Preview v0.5.0](https://github.com/negexx/ultraflow/tree/feat/ultraflow-v0.5.0)** brings a live dashboard, dependency-aware parallel execution and resumable plans to Claude Code. The default branch currently ships **v0.1.0**. The installation instructions below use that version.

## Get started

Use Claude Code, Git and Node.js 22 or later. Run these commands inside Claude Code from the project you want to develop.

```text
/plugin marketplace add negexx/ultraflow
/plugin install ultraflow@ultraflow
```

Restart Claude Code after installation. Review the [runner configuration](config/models.json) before working with private code. In this version, exploration and research use the authenticated `opencode` CLI and branch review uses the authenticated `codex` CLI. GitHub issue tracking requires an authenticated `gh` CLI. A local Markdown backlog is available for offline work.

### Try a change

Start with a dry run. Replace the test command with the one your project uses.

```text
/ultraflow:scaffold --test "node --test" --dry-run
/ultraflow:scaffold --test "node --test"
/ultraflow:start Let users export their filtered orders as CSV
```

Scaffolding preserves existing files. Review the proposed project instructions, settings, ignore rules and decision template before committing them.

## Choose the right level of review

| Mode | Example | Workflow |
| --- | --- | --- |
| Fast | Fix a typo or an isolated bug | Implement, verify and offer a commit |
| Standard | Add CSV export | Agree on behavior, plan small steps, test and review each step |
| Critical | Change access control | Approve a written plan, isolate implementation and review the full branch |

Ultraflow selects a mode from your request and the affected paths. For the export example, adding a new permission boundary warrants critical review even if the change is small.

## Everyday commands

| Command | Use it to |
| --- | --- |
| `/ultraflow:start REQUEST` | Select a mode and start development |
| `/ultraflow:issue` | Check the issue tracker or local backlog |
| `/ultraflow:verify` | Run project checks and inspect the evidence |
| `/ultraflow:ship` | Request a commit, push and pull request |

## Before you ship

Review the diff, test output and destination branch. The command guard catches common destructive shell patterns. Keep Claude Code permissions and normal code review in place.

On session start, this version checks for merged work under `.worktrees/`. It can remove clean, merged worktrees and branches, including remote branches, and close linked issues. See the [cleanup implementation](lib/cleanup.mjs) before adopting it in a shared project.

## Develop Ultraflow

From a source checkout, run the tests and validate the plugin.

```sh
node --test
claude plugin validate . --strict
```

[MIT license](LICENSE)
