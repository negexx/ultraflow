# Cut Ultraflow's context and turn overhead

Status: approved 2026-12-22

## Intent

Make Ultraflow cheaper and faster to use for software development, while keeping it
small and leaving every gate as it is.

Goals: less CLI output in Claude's context, fewer model turns to record a plan,
shorter skill text.
Non-goals: new workflow features, changes to model routing, lighter reviews.
Anti-goals: a gate that gets weaker, a failure whose cause is hidden, a new dependency.

## Approaches

1. **Overhead only (chosen).** Change what the CLI prints, add one bulk load command
   and tighten skill text.
2. Also skip per-task review for trivial, low-failure-cost tasks. Saves more, but lets
   more bad changes through. Rejected by the user.
3. Redesign. Rejected: the core is sound and 277 tests pass.

## Design

1. **Short replies to plan edits.** On the command line, `change new`, `criterion`,
   `contract`, `task`, `scope`, `decision`, `challenge`, `escalate`, `approve`, `start`,
   `done`, `block`, `reopen`, `review` and `archive` print only id, mode, stage,
   done/total, next batch and whatever blocks progress (unmapped criteria, waits, open
   decisions). Empty fields are left out. `status`, `batch`, `brief` and `--refill`
   replies stay as they are.
2. **`change apply ID`.** Reads one JSON document from stdin with `title`, `mode`,
   `milestone`, `requires`, `criteria[]` and `tasks[]`. It creates the change or adds to
   it through the same rules as the single commands. All of it is saved, or nothing is,
   and the error names the failing entry.
3. **Quiet `check` and `verify`.** Command output goes to
   `.ultraflow/local/logs/`. A pass prints the last 5 lines. A failure prints the last
   60 lines and the log path. Counted criteria still read their JSON from stdout.
4. **Tighter skill text.** `change`, `plan`, `execute` and `review` lose repetition,
   aiming for about 30% fewer bytes with every rule kept. `change` and `plan` point to
   `change apply`.

## Constraints

- Node.js built-ins only. Node 22 and 24, Windows and Linux.
- Existing records and single commands keep working.
- The model routing work already on this branch is left intact.

## Success

- A plan with 6 criteria and 6 tasks is recorded in one command with a reply under 600 bytes.
- A passing check adds at most 5 lines of command output.
- The four skills are at least 25% smaller in bytes.
- `node --test` and `claude plugin validate . --strict` pass, with new tests for items 1 to 3.

## Left to the builder

Function names, how the reply is shaped inside the CLI, and log file naming.
