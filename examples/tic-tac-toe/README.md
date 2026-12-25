# Tic-tac-toe

[Read the book](https://diwank-memstore.github.io/ax/tic-tac-toe/) or play a round with someone on the same terminal. The game needs Node 24 and has no dependencies.

```sh
node play.ts
```

Try `1 4 2 5 9 6`, pressing Enter after each number. X starts and O wins. Who starts the rematch?

Under the default rule, the loser starts, so X goes first again. If you alternate starters, O goes first. If X had won, both rules would give O the first move. That’s why the game asks about an O win when you run `node play.ts --choose`.

## Build the book

Install the dependencies once with `npm ci --ignore-scripts` in the root of the jibe checkout. From this directory, run

```sh
../../bin/jibe view --run --include-source
```

Open `.jibe/book/index.html`. The headings in [SPEC.mdx](SPEC.mdx) give the book its outline. The two boards replay calls to [game.ts](game.ts). The six rematch decisions in [rules.decisions.mdx](rules.decisions.mdx) check [rules.ts](rules.ts). The original [house rules](test/RULES.md) are an independent fixture for the game’s own tests.

## Try a change

In a disposable copy, change `nextStarter` in `rules.ts` to always return the opposite of `opener`. Rebuild in the same directory. Two decisions now fail, one for each case where the opening player lost.

The book reports five failed checks because the game also tests those same cases and plays through one of them in the terminal. Open **Map** to see where the failures occurred. **Changes** shows that the code and the results changed while the agreed rule stayed the same.

Run `node --test test/*.test.ts` to run the game tests on their own.
