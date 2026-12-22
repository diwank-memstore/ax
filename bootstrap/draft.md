# Candidate behaviors

Draft generated from repository evidence. Review each claim before adoption.

## inputs

### `inputs.mine`

Mine plain data calls and leave callbacks and executable fixture expressions alone.

Review whether this holds for every supported use of mine.

- Anchor `src/inputs.ts#mine`
- Check `test/inputs.test.ts` · `Mine plain data calls and leave callbacks and executable fixture expressions alone`

### `inputs.receiverMatches`

An imported receiver alias must match completely.

Review whether this holds for every supported use of receiverMatches.

- Anchor `src/rules.ts#receiverMatches`
- Check `test/inputs.test.ts` · `An imported receiver alias must match completely`

### `inputs.plan`

Candidate examples cannot seed generated inputs or evict baseline calls.

Review whether this holds for every supported use of plan.

- Anchor `src/rules.ts#plan`
- Check `test/inputs.test.ts` · `Candidate examples cannot seed generated inputs or evict baseline calls`

### `inputs.mine-2`

Unchanged namesakes in other modules do not supply literal examples.

Review whether this holds for every supported use of mine.

- Anchor `src/inputs.ts#mine`
- Check `test/inputs.test.ts` · `Unchanged namesakes in other modules do not supply literal examples`

## replay

### `replay.replay`

Returns, thrown messages and argument mutations are observable.

Review whether this holds for every supported use of replay.

- Anchor `src/replay.ts#replay`
- Check `test/replay.test.ts` · `Returns, thrown messages and argument mutations are observable`

### `replay.replay-2`

Order-dependent and unsupported executions remain inconclusive.

Review whether this holds for every supported use of replay.

- Anchor `src/replay.ts#replay`
- Check `test/replay.test.ts` · `Order-dependent and unsupported executions remain inconclusive`

### `replay.classify`

Both outcomes must be comparable before a change can be counted.

Review whether this holds for every supported use of classify.

- Anchor `src/rules.ts#classify`
- Check `test/replay.test.ts` · `Both outcomes must be comparable before a change can be counted`

### `replay.statusOf`

An empty comparison has a different status from a sampled match.

Review whether this holds for every supported use of statusOf.

- Anchor `src/rules.ts#statusOf`
- Check `test/replay.test.ts` · `An empty comparison has a different status from a sampled match`

## review

### `review.holesFor`

A differing export opens one decision and an untested export opens verification work.

Review whether this holds for every supported use of holesFor.

- Anchor `src/rules.ts#holesFor`
- Check `test/review.test.ts` · `A differing export opens one decision and an untested export opens verification work`

### `review.summarize`

Count exports separately from inputs and retain unknowns.

Review whether this holds for every supported use of summarize.

- Anchor `src/rules.ts#summarize`
- Check `test/review.test.ts` · `Count exports separately from inputs and retain unknowns`

### `review.fromReport`

Evidence alone cannot approve an inferred contract.

Review whether this holds for every supported use of fromReport.

- Anchor `src/spec.ts#fromReport`
- Check `test/review.test.ts` · `Evidence alone cannot approve an inferred contract`

### `review.render`

Embedded source strings stay data in offline reports.

Review whether this holds for every supported use of render.

- Anchor `src/render.ts#render`
- Check `test/review.test.ts` · `Embedded source strings stay data in offline reports`

## source

### `source.snapshot`

Local edits and untracked files appear without checkout changes.

Review whether this holds for every supported use of snapshot.

- Anchor `src/git.ts#snapshot`
- Check `test/source.test.ts` · `Local edits and untracked files appear without checkout changes`

### `source.affected`

A private helper change reaches its exported caller across an import alias.

Review whether this holds for every supported use of affected.

- Anchor `src/index.ts#affected`
- Check `test/source.test.ts` · `A private helper change reaches its exported caller across an import alias`

### `source.production`

A module called spec.ts remains visible beside its own spec file.

Review whether this holds for every supported use of production.

- Anchor `src/paths.ts#production`
- Check `test/source.test.ts` · `A module called spec.ts remains visible beside its own spec file`
