# Working on `ax`

Use Node 24. Install with `npm ci --ignore-scripts`. Start with the relevant
rule in [AX.md](AX.md) and its linked check. For the rationale behind this
checklist, see [laws and maxims](docs/principles.md) and the
[principles of agent experience](docs/agent-experience.md).

## Specifications and abstractions

Scale the spec to the risk. For a small bug fix, a failing test can be the spec.

### Write the spec

- Read the affected callers and tests. State who needs the change, what they
  should observe, and which assumptions the guarantee depends on.
- Define what must change, what must stay true, and what must remain untouched.
  Include failure behavior and side effects where relevant.
- Pair examples with general laws. Stable deduplication keeps the first
  occurrence of each value in input order. `[b, a, b] → [b, a]` rules out
  sorting the result.
- Find the simplest wrong implementation that would pass. Add a check that
  rules it out. Remove constraints that exclude valid solutions without
  protecting a requirement.

### Design the abstraction

- Introduce a boundary to hide a decision likely to change or to enforce a
  shared invariant. Similar-looking code alone is a weak reason to generalize.
- Expose only what callers need. A caller should be able to use the interface
  correctly without reading its implementation.
- Encode invariants in types, constructors, or storage constraints where
  practical. Validate external inputs at the boundary.
- Try replacing the implementation. If callers or contract tests would need
  edits, identify the hidden dependency. If callers need it, make it an explicit
  guarantee. Otherwise, remove the dependency.

### Verify the change

- Derive checks from the spec. For a bug fix, show the regression test fails
  before the fix and passes afterward. For a refactor, compare observable
  behavior before and after.
- If a check fails, identify whether the code, test, or spec is wrong before
  changing it. Report what you verified and what remains uncertain.

### Design for the next worker

- Use familiar names and call out local exceptions beside the operation.
  Show scope, decisive evidence and missing checks before optional detail.
- Batch independent work. Keep results separate and pause at unresolved
  policy decisions. A reviewer should record their own finding before
  comparing verdicts.
- Turn a recurring mistake into a test, diagnostic or clearer contract that
  survives a fresh session. See the [UX comparison](docs/ux-to-ax.md).

## `ax` checks

- Run one test file with `node --test test/inputs.test.ts` (substitute the
  relevant file). Check the project with `npm run typecheck`, `npm test`
  and `npm run verify`. Use `npm run challenge` to check fault sensitivity.
- `bin/ax diff main` executes both revisions. Use trusted checkouts.
  Distinguish baseline, generated and candidate-only evidence. Preserve
  unknown outcomes when replay cannot decide.
- Treat generated specs as drafts. Review changes to promises and the set
  of IDs in `ax.lock` explicitly. An observed difference is a question
  about intent until a caller requirement settles it.
