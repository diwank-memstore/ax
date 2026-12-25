// Hand-selected challenge cases for jibe itself. These are never imported
// by the general-purpose differ or applied to upstream source.
export const faults = {
  'inputs.provenance': [
    'diff.ts',
    'if (!ambiguous) return true',
    'if (ambiguous) return true',
    'Share calls between namesake modules',
  ],
  'scope.checkout': ['git.ts', '[...tracked, ...others]', '[...tracked]', 'Omit new files'],
  'scope.callers': ['index.ts', 'path.length < 4', 'path.length < 1', 'Stop at the changed helper'],
  'scope.paths': [
    'paths.ts',
    '!testPath(p) &&',
    "!testPath(p) && !p.endsWith('/spec.ts') &&",
    'Misclassify a module named spec.ts',
  ],
  'inputs.literal': [
    'inputs.ts',
    'firstLine + src.getLineAndCharacterOfPosition',
    'firstLine - 1 + src.getLineAndCharacterOfPosition',
    'Return zero-based source lines',
  ],
  'inputs.binding': [
    'rules.ts',
    'm[2] === receiver',
    'm[2].startsWith(receiver)',
    'Match partial receiver names',
  ],
  'inputs.independence': [
    'rules.ts',
    "mode === 'full'",
    "mode !== 'literal'",
    'Leak candidate inputs into blind runs',
  ],
  'observe.effects': ['worker.cjs', 'before === after ?', 'true ?', 'Discard argument mutations'],
  'observe.repeat': [
    'worker.cjs',
    'x.ok === b[i].ok && x.text === b[i].text',
    'true',
    'Accept unstable results',
  ],
  'observe.comparable': [
    'rules.ts',
    '!before.ok || !after.ok',
    '!before.ok && !after.ok',
    'Accept a one-sided loader error',
  ],
  'observe.empty': [
    'rules.ts',
    "return 'unknown'",
    "return 'no difference found'",
    'Count empty comparisons as matches',
  ],
  'review.decisions': [
    'rules.ts',
    "'decision',\n      'Confirm",
    "'verification',\n      'Confirm",
    'Misroute a product decision',
  ],
  'review.size': [
    'rules.ts',
    "targets.filter((t) => t.status === 'changed').length",
    "rows.filter((r) => r.result === 'different').length",
    'Count changed inputs as changed exports',
  ],
  'review.intent': [
    'spec.ts',
    "if (!md.includes('<!-- spec:reviewed -->'))",
    'if (false)',
    'Ignore a missing review marker',
  ],
  'review.portable': [
    'render.ts',
    "JSON.stringify(reports).replaceAll('<', '\\\\u003c')",
    'JSON.stringify(reports)',
    'Insert raw script delimiters',
  ],
}
