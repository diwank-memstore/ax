# Candidate behaviors

Draft generated from repository evidence. Review each claim before adoption.

sindresorhus/is · 3b40955b0 → 47415dc46

Each section is an export to inspect. Combine related observations under a caller-facing behavior during review.

## `source/index.ts#isNumericString`

changed · 22 inputs tried

First generated difference from `test/test.ts` at line 589.

    {"args":[" 1"],"before":"true","after":"false"}

First candidate difference from `test/test.ts` at line 590.

    {"args":[" 5"],"before":"true","after":"false"}

Which outcome should callers be able to rely on?

## `source/index.ts#assertNumericString`

changed · 10 inputs tried

First generated difference from `test/test.ts` at line 594.

    {"args":[" 1"],"before":"undefined","after":"throws TypeError(\"Expected value which is `string with a number`, received value of type `string`.\")"}

Which outcome should callers be able to rely on?
