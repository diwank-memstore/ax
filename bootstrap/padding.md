# Candidate behaviors

Draft generated from repository evidence. Review each claim before adoption.

toss/es-toolkit · 91d463c4a → 66ef48a28

Each section is an export to inspect. Combine related observations under a caller-facing behavior during review.

## `src/compat/string/pad.ts#pad`

changed · 81 inputs tried

First generated difference from `src/compat/string/pad.spec.ts` at line 48.

    {"args":["abć",6],"before":"\" abć \"","after":"\" abć  \""}

First candidate difference from `src/compat/string/pad.spec.ts` at line 73.

    {"args":["👍🏽",3,"."],"before":"\"👍🏽.\"","after":"\".👍🏽.\""}

Which outcome should callers be able to rely on?

## `src/compat/string/padEnd.ts#padEnd`

changed · 85 inputs tried

First generated difference from `src/compat/string/padEnd.spec.ts` at line 10.

    {"args":["abć",6],"before":"\"abć  \"","after":"\"abć   \""}

First candidate difference from `src/compat/string/padEnd.spec.ts` at line 95.

    {"args":["👍🏽",3,"."],"before":"\"👍🏽.\"","after":"\"👍🏽..\""}

Which outcome should callers be able to rely on?

## `src/compat/string/padStart.ts#padStart`

changed · 84 inputs tried

First generated difference from `src/compat/string/padStart.spec.ts` at line 10.

    {"args":["abć",6],"before":"\"  abć\"","after":"\"   abć\""}

First candidate difference from `src/compat/string/padStart.spec.ts` at line 95.

    {"args":["👍🏽",3,"."],"before":"\".👍🏽\"","after":"\"..👍🏽\""}

Which outcome should callers be able to rely on?
