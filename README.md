# Who Wants to Win a Lot of Gelt?

A Chanukah quiz game for the classroom, run from one projected screen.

## How it plays

- Up to 2 teams take turns. Each turn is a new multiple-choice question with 4 answers.
- A correct answer is worth **100,000**. A wrong answer earns nothing, and play passes to the other team.
- **First team to 1,000,000 wins** (10 correct answers). If the questions run out first, the highest score wins.
- Each team has three lifelines, each usable once:
  - **50:50**: removes two wrong answers.
  - **Ask the class**: show of hands, with a 30-second timer on screen.
  - **Call the teacher**: a 30-second timer on screen.

The host clicks the answer the team calls out, then **Final answer**. Keyboard: A–D (or 1–4) to pick, Enter for final answer and next, Esc to close a lifeline timer.

## Questions

The setup screen comes with 30 Chanukah questions. Replace them with your own, one per line:

```
question | correct answer | wrong answer | wrong answer | wrong answer
```

The answers are shuffled when the game starts. A game is saved in the browser, so refreshing the page doesn't lose it.

## Music

The song in `music/song.m4a` (or `music/song.mp3`) loops for the whole game once you click anywhere, and gets quieter while a team is thinking. The 🔊 slider at the top sets its volume; click the speaker to mute everything.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `game.js` | Game rules and screens |
| `questions.js` | The starting 30 questions |
| `sound.js` | Thinking music and sound effects (made in the browser, no audio files) |
| `styles.css`, `favicon.svg` | Look and icon |

No server or database is needed: open `index.html` or host it on GitHub Pages.
