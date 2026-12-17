---
name: domain
description: "Use to keep domain language consistent and to review architecture: the glossary, names, deep and shallow modules, the deletion test, and ADRs for decisions that are costly to reverse."
---

# Domain and architecture

## Glossary: docs/domain.md

- One line per term: the term, its meaning in this project, and what it is not when that matters.
- Write a term down the moment it is settled, not in a batch later.
- The glossary holds meanings only. No implementation details, no decisions, no plans.
- Challenge conflicts: "the glossary defines X as Y; you seem to mean Z. Which is it?" When a word is overloaded, propose a precise term: "account: the Customer or the User?"
- Test a relationship with a concrete scenario that hits an edge. Check what the code does against what the user says it does, and report any contradiction.
- Use glossary terms in names, tests and commit messages. When the code and the glossary disagree, show both and ask which is right, then fix the other.

## Vocabulary for designing modules

- **Module**: anything with an interface and an implementation.
- **Interface**: everything a caller must know to use it correctly: types, invariants, ordering, error modes, configuration, performance. Not only the signature.
- **Depth**: a lot of behaviour behind a small interface. A shallow module's interface is nearly as complex as its body.
- **Seam**: where the interface lives, and where behaviour can change without editing the caller.
- **Leverage** is what callers get from depth. **Locality** is what maintainers get: a change or a bug is fixed in one place.
- Use these terms exactly. Say "module" or "seam", not "component", "service" or "boundary".

## Review checks

- The deletion test: imagine deleting the module. If complexity vanishes, it was a pass-through. If it reappears across callers, the module earns its keep.
- Shallow modules: merge them into a caller, or deepen them.
- The same rule written in two places: keep one.
- A dependency pointing the wrong way: a low-level module importing a feature.
- One adapter means a hypothetical seam; two adapters mean a real one. Do not add a seam for something that does not vary.
- The interface is the test surface. If a test has to reach past it, the module has the wrong shape.

Where to look: start with the files that changed most recently (`git log --name-only`). Deepening pays off where change happens. Report each finding with the effort it would take. Do not refactor without an agreed spec and plan.

## Decisions: docs/decisions/NNNN-slug.md

Write an ADR only when all three are true:
1. It is hard to reverse: storage, a public API, a module boundary, a third-party dependency.
2. A future reader would ask why it was done this way.
3. It came from a real trade-off, and you chose one alternative for stated reasons.

Critical mode always records its hard-to-reverse decisions. Use the template in that folder. If the user rejects a candidate for a reason a future reviewer would re-suggest, offer an ADR for that reason. Skip reasons that are only about timing.
