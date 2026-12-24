# Tic-tac-toe for two players

Two people share one terminal. They choose marks once and keep them. X opens the first round.

## A round

An empty square accepts one mark. After a valid move, the other player goes next unless the round ended. A taken square or malformed input leaves the board and turn unchanged.

Three in a row, column or diagonal wins. Check for a win before testing for a full board. A full board with no winner is a draw.

## A rematch

**Example house decision.** Give the loser the next opening move. After a draw, give the other player a chance to open. Clear all nine squares. Keep the marks and cumulative score.

The first argument is the player who opened the completed round. The second is the winner or `draw`. These six cases cover both possible openers and all outcomes.

```ts
nextStarter('X', 'X') // => O
nextStarter('X', 'O') // => X
nextStarter('X', 'draw') // => O
nextStarter('O', 'X') // => O
nextStarter('O', 'O') // => X
nextStarter('O', 'draw') // => X
```

## Session boundary

Quitting ends the session. The next session starts with an empty scoreboard. The saved house rules describe rematches only.

## Open question for a future change

If a player resigns, does that count as a loss for the purpose of the next opening move? This game has no resignation command. Quitting ends the session for both players.
